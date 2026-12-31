/* TLS and DNS diagnostics: protocol and cipher support, certificate chain, DNS records. */
import type { DnsType } from "@/features/scanner";
import { ClientToolError } from "../../shared/report";
import { certTable, chainLinks, expiryFindings, type CertView } from "../analyze/cert";
import { add, finish, newReport } from "../analyze/report-model";
import { defineScanTool } from "../scan";
import { txt } from "../tools/common";
import { dnsCommands, tlsCommands } from "./commands";
import { collectDns } from "./dns-evidence";
import { netOpts, readNet, targetOpt, MODE_OPT, pasteOpt } from "./kit";
import { collectTls } from "./tls-evidence";

const MOZILLA_INTERMEDIATE = `ssl_protocols TLSv1.2 TLSv1.3;
ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305;
ssl_prefer_server_ciphers off;`;

export const SAMPLE_S_CLIENT = `CONNECTED(00000003)
depth=0 CN = example.com
verify error:num=20:unable to get local issuer certificate
---
Certificate chain
 0 s:CN = example.com
   i:C = US, O = Let's Encrypt, CN = R3
   a:PKEY: rsaEncryption, 2048 (bit); sigalg: RSA-SHA256
   v:NotBefore: Oct  1 00:00:00 2026 GMT; NotAfter: Dec 30 23:59:59 2026 GMT
---
SSL handshake has read 1802 bytes and written 392 bytes
New, TLSv1.2, Cipher is ECDHE-RSA-AES128-GCM-SHA256
Protocol  : TLSv1.2
Cipher    : ECDHE-RSA-AES128-GCM-SHA256
Verify return code: 21 (unable to verify the first certificate)
notAfter=Dec 30 23:59:59 2026 GMT
`;

// ------------------------------------------------------------------------------------------------ TLS protocols
defineScanTool({
  slug: "nginx-tls-protocol-checker",
  name: "TLS Protocol Checker",
  group: "Testing & Diagnostics",
  kind: "checker",
  options: netOpts(SAMPLE_S_CLIENT, "openssl s_client output (local mode)", "example.com"),
  inline: ["mode", "target"],
  async run(input) {
    const n = readNet(input);
    const title = "TLS protocols and ciphers";
    const c = await collectTls({ mode: n.mode, target: n.target, pasted: n.pasted, title, commands: tlsCommands(n.target) });
    if (c.stop) return c.stop;
    const ev = c.ev;
    const r = newReport(title, ev.mode);
    if (ev.scan) {
      const s = ev.scan;
      const p = s.protocols;
      const rows = (["TLSv1.0", "TLSv1.1", "TLSv1.2", "TLSv1.3"] as const).map((v) => [
        v,
        p[v] === true ? "accepted" : p[v] === false ? "refused" : "not tested",
      ]);
      r.tables.push({ title: "Protocol versions (real handshakes)", columns: ["Protocol", "Result"], rows });
      for (const v of ["TLSv1.0", "TLSv1.1"] as const) {
        if (p[v] === true)
          add(r, {
            id: `${v}_ON`,
            severity: "high",
            title: `${v} is accepted`,
            detail: "TLS 1.0 and 1.1 are deprecated (RFC 8996), have known attacks and fail PCI DSS.",
            fix: "ssl_protocols TLSv1.2 TLSv1.3;",
          });
        else if (p[v] === false) add(r, { id: `${v}_OFF`, severity: "pass", title: `${v} is refused`, detail: "Good." });
      }
      if (p["TLSv1.3"] === true)
        add(r, { id: "TLS13_ON", severity: "pass", title: "TLS 1.3 is supported", detail: "Faster handshake and only strong ciphers." });
      else if (p["TLSv1.3"] === false)
        add(r, {
          id: "TLS13_OFF",
          severity: "medium",
          title: "TLS 1.3 is not supported",
          detail: "Clients lose the 1-RTT handshake and modern ciphers.",
          fix: "ssl_protocols TLSv1.2 TLSv1.3;  (needs nginx built with OpenSSL 1.1.1+)",
        });
      if (p["TLSv1.2"] === false)
        add(r, {
          id: "TLS12_OFF",
          severity: p["TLSv1.3"] === true ? "low" : "high",
          title: "TLS 1.2 is refused",
          detail: "Older clients (Android < 10, Java 8 before 8u261) cannot connect.",
          fix: "ssl_protocols TLSv1.2 TLSv1.3;",
        });
      const rowsC: (string | number)[][] = [];
      for (const [proto, list] of Object.entries(s.ciphers)) {
        for (const ci of list) {
          rowsC.push([proto, ci.name, ci.forwardSecrecy ? "yes" : "no"]);
          if (!ci.forwardSecrecy && proto === "TLSv1.2")
            add(r, {
              id: "NO_FS",
              severity: "medium",
              title: `${ci.name} has no forward secrecy`,
              detail: "A stolen server key decrypts recorded traffic.",
              fix: `Restrict ssl_ciphers to ECDHE suites:\n${MOZILLA_INTERMEDIATE}`,
            });
          if (/CBC|RC4|3DES|MD5|NULL|EXPORT/i.test(ci.name))
            add(r, {
              id: "WEAK_CIPHER",
              severity: "medium",
              title: `${ci.name} is a weak or legacy cipher`,
              detail: "CBC suites are exposed to padding-oracle attacks; RC4/3DES are broken.",
              fix: `Use the Mozilla intermediate list:\n${MOZILLA_INTERMEDIATE}`,
            });
        }
      }
      if (rowsC.length) {
        r.tables.push({ title: "Accepted cipher suites", columns: ["Protocol", "Cipher suite", "Forward secrecy"], rows: rowsC });
        r.charts.push({
          title: "Accepted ciphers per protocol",
          items: Object.entries(s.ciphers).map(([k, v]) => ({ label: k, value: v.length })),
        });
      }
      if (s.negotiated)
        r.tables.push({
          title: "Negotiated by default",
          columns: ["Field", "Value"],
          rows: [
            ["Protocol", s.negotiated.protocol],
            ["Cipher", s.negotiated.cipherSuite],
            ["ALPN", s.negotiated.alpn],
          ],
        });
      if (s.alpn)
        add(r, {
          id: s.alpn.http2 ? "ALPN_H2" : "ALPN_H1",
          severity: s.alpn.http2 ? "pass" : "low",
          title: s.alpn.http2 ? "HTTP/2 negotiated through ALPN" : "HTTP/2 not negotiated",
          detail: `Server offered ${s.alpn.negotiated ?? "no ALPN"}.`,
          ...(s.alpn.http2 ? {} : { fix: "listen 443 ssl; http2 on;  (nginx 1.25.1+)" }),
        });
      if (s.hsts?.checked) {
        if (s.hsts.present) add(r, { id: "HSTS_ON", severity: "pass", title: "HSTS is enabled", detail: s.hsts.header ?? "" });
        else
          add(r, {
            id: "HSTS_OFF",
            severity: "medium",
            title: "HSTS is not sent",
            detail: "Browsers can be downgraded to HTTP.",
            fix: 'add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;',
          });
      }
      if (s.trust && !s.trust.trusted)
        add(r, {
          id: `TRUST_${s.trust.errorCode}`,
          severity: "high",
          title: `Certificate not trusted (${s.trust.errorCode})`,
          detail: "TLS clients will refuse the connection.",
          fix: "See the SSL Certificate Checker.",
        });
      r.summary = {
        host: ev.host,
        port: ev.port,
        negotiated: s.negotiated?.protocol ?? null,
        cipher: s.negotiated?.cipherSuite ?? null,
        partial: s.partial,
      };
      r.notes.push(
        "Ciphers the Java scanner cannot offer (3DES, RC4) are not probed, so absence from the list does not prove they are disabled.",
      );
    } else {
      const f = ev.facts!;
      if (!f.protocol)
        add(r, {
          id: "NO_PROTOCOL",
          severity: "info",
          title: "No negotiated protocol in the pasted text",
          detail: "Paste the full openssl s_client output (it ends with Protocol and Cipher lines).",
        });
      else if (/TLSv1(\.[01])?$|SSLv/.test(f.protocol))
        add(r, {
          id: "OLD_PROTOCOL",
          severity: "high",
          title: `Negotiated ${f.protocol}`,
          detail: "Deprecated protocol.",
          fix: "ssl_protocols TLSv1.2 TLSv1.3;",
        });
      else add(r, { id: "PROTOCOL_OK", severity: "pass", title: `Negotiated ${f.protocol}`, detail: "Modern protocol." });
      if (f.cipher && /CBC|RC4|3DES|MD5|NULL|EXPORT|^AES\d+-/.test(f.cipher))
        add(r, {
          id: "WEAK_CIPHER",
          severity: "medium",
          title: `${f.cipher} is a weak or non-forward-secret cipher`,
          detail: "Prefer ECDHE with GCM or ChaCha20.",
          fix: MOZILLA_INTERMEDIATE,
        });
      else if (f.cipher) add(r, { id: "CIPHER_OK", severity: "pass", title: `Cipher ${f.cipher}`, detail: "Acceptable." });
      if (f.verifyCode && !/^0\b/.test(f.verifyCode))
        add(r, {
          id: "VERIFY",
          severity: "high",
          title: `Verify: ${f.verifyCode}`,
          detail: "openssl could not validate the certificate chain.",
          fix: "Check ssl_certificate (use fullchain.pem).",
        });
      r.tables.push({
        title: "From the pasted output",
        columns: ["Field", "Value"],
        rows: [
          ["Protocol", f.protocol],
          ["Cipher", f.cipher],
          ["ALPN", f.alpn],
          ["Verify", f.verifyCode],
        ],
      });
      r.summary = { protocol: f.protocol, cipher: f.cipher };
      r.notes.push(
        "One s_client run shows only the negotiated protocol. To test each version run: openssl s_client -connect host:443 -tls1_2 (then -tls1_3, -tls1_1).",
      );
      r.commands = tlsCommands(ev.host ?? "localhost");
    }
    r.notes.push(...ev.notes);
    return finish(r, "TLS configuration is strong", "TLS configuration needs work");
  },
});

// ------------------------------------------------------------------------------------------------ chain
defineScanTool({
  slug: "nginx-ssl-chain-checker",
  name: "SSL Chain Checker",
  group: "Testing & Diagnostics",
  kind: "checker",
  options: netOpts(SAMPLE_S_CLIENT, "PEM chain or openssl s_client -showcerts output (local mode)", "example.com"),
  inline: ["mode", "target"],
  async run(input) {
    const n = readNet(input);
    const title = "SSL certificate chain";
    const c = await collectTls({
      mode: n.mode,
      target: n.target,
      pasted: n.pasted,
      title,
      commands: tlsCommands(n.target),
      protocols: false,
      ciphers: false,
      hsts: false,
    });
    if (c.stop) return c.stop;
    const ev = c.ev;
    const r = newReport(title, ev.mode);
    const views: CertView[] = ev.views;
    if (views.length) r.tables.push(certTable(views));
    else if (ev.facts?.chain.length)
      r.tables.push({
        title: "Chain from s_client text",
        columns: ["#", "Subject", "Issuer", "Key", "Signature", "Valid until"],
        rows: ev.facts.chain.map((x, i) => [i, x.subject, x.issuer, x.keyInfo, x.sigAlg, x.notAfter]),
      });
    if (ev.scan) {
      const s = ev.scan;
      if (s.chainComplete)
        add(r, {
          id: "CHAIN_COMPLETE",
          severity: "pass",
          title: "The chain is complete",
          detail: "Every certificate is signed by the next and reaches a trusted root.",
        });
      else
        add(r, {
          id: "CHAIN_INCOMPLETE",
          severity: "critical",
          title: "The chain is incomplete",
          detail:
            "The server does not send the intermediate certificate(s). Desktop Chrome may still work (it fetches missing intermediates), but curl, Java, Android, mail clients and API clients fail.",
          fix: "Point ssl_certificate at fullchain.pem (leaf followed by intermediates), not cert.pem; then nginx -t && nginx -s reload.",
        });
      if (s.trust && !s.trust.trusted)
        add(r, {
          id: `TRUST_${s.trust.errorCode}`,
          severity: "high",
          title: `Trust error: ${s.trust.errorCode}`,
          detail: "The chain does not validate against the public CA store.",
          fix: "Install the CA's current intermediate certificates.",
        });
      if (s.trust && !s.trust.hostnameMatches)
        add(r, {
          id: "HOST_MISMATCH",
          severity: "critical",
          title: "The certificate does not match the host name",
          detail: "Browsers show a name mismatch error.",
          fix: "Issue a certificate that covers this name.",
        });
    } else if (views.length) {
      if (views.length === 1 && !views[0]!.selfSigned)
        add(r, {
          id: "ONLY_LEAF",
          severity: "high",
          title: "Only the server certificate is present",
          detail: `Its issuer is "${views[0]!.issuer}". Without the intermediate certificate many clients cannot build a path to a trusted root.`,
          fix: "Append the intermediate certificate(s) to the file: cat cert.pem intermediate.pem > fullchain.pem",
        });
      const links = chainLinks(views);
      for (const p of links.problems)
        add(r, {
          id: "CHAIN_ORDER",
          severity: "high",
          title: "Chain order or link is wrong",
          detail: p,
          fix: "Order the file leaf first, then each issuer in turn (root last, optional).",
        });
      if (views.length > 1 && links.ok)
        add(r, {
          id: "CHAIN_LINKED",
          severity: "pass",
          title: "Each certificate is issued by the next",
          detail: "The links between the pasted certificates are consistent (signatures are not verified here).",
        });
      if (views.some((v) => v.role === "ROOT") && views.length > 1)
        add(r, {
          id: "ROOT_SENT",
          severity: "info",
          title: "The root certificate is included",
          detail: "Clients ignore it (they have their own); omitting it saves bytes.",
          fix: "Remove the root from fullchain.pem.",
        });
      const fps = views.map((v) => v.sha256Fingerprint);
      if (new Set(fps).size < fps.length)
        add(r, {
          id: "CHAIN_DUP",
          severity: "medium",
          title: "The same certificate appears twice",
          detail: "Duplicates waste handshake bytes.",
          fix: "Remove the duplicate.",
        });
      for (const v of views) if (v.role !== "ROOT") expiryFindings(r, v, v.index === 0 ? "Server certificate" : `Certificate ${v.index}`);
      r.notes.push(
        "Signatures are not cryptographically verified in local mode; only names, order and dates are checked. Use `openssl verify -untrusted chain.pem cert.pem` for a full check.",
      );
    } else if (ev.facts) {
      const f = ev.facts;
      if (f.chain.length === 1)
        add(r, {
          id: "ONLY_LEAF",
          severity: "high",
          title: "Only one certificate is sent",
          detail: "No intermediate in the s_client chain section.",
          fix: "Use fullchain.pem as ssl_certificate.",
        });
      if (f.verifyCode && !/^0\b/.test(f.verifyCode))
        add(r, {
          id: "VERIFY",
          severity: "high",
          title: `Verify: ${f.verifyCode}`,
          detail: "openssl could not build a trusted path.",
          fix: "Serve the full chain.",
        });
      else if (f.verifyCode) add(r, { id: "VERIFY_OK", severity: "pass", title: "openssl verified the chain", detail: f.verifyCode });
    }
    r.summary = {
      certificates: views.length || ev.facts?.chain.length || 0,
      complete: ev.scan ? ev.scan.chainComplete : null,
      host: ev.host,
    };
    if (ev.mode === "local") r.commands = tlsCommands(ev.host ?? "localhost");
    r.notes.push(...ev.notes);
    return finish(r, "The certificate chain is correct", "The certificate chain has problems");
  },
});

// ------------------------------------------------------------------------------------------------ DNS
const ALL: DnsType[] = ["A", "AAAA", "CNAME", "MX", "TXT", "NS", "SOA", "CAA"];

defineScanTool({
  slug: "nginx-dns-lookup",
  name: "DNS Lookup",
  group: "Testing & Diagnostics",
  kind: "checker",
  options: [
    MODE_OPT,
    targetOpt("example.com", "Host name (public mode)"),
    txt("types", "Record types", "A AAAA CNAME MX TXT NS SOA CAA", { help: "Space separated: A AAAA CNAME MX TXT NS SOA CAA PTR." }),
    pasteOpt(
      `example.com. 300 IN A 93.184.216.34\nexample.com. 300 IN MX 10 mail.example.com.\nexample.com. 300 IN TXT "v=spf1 -all"\nexample.com. 86400 IN NS a.iana-servers.net.\n`,
      "dig +noall +answer output (local mode)",
    ),
  ],
  inline: ["mode", "target", "types"],
  async run(input) {
    const n = readNet(input);
    const title = "DNS records";
    const wanted = (n.o.str("types", "") ?? "")
      .toUpperCase()
      .split(/[\s,]+/)
      .filter(Boolean);
    const bad = wanted.filter((t) => !([...ALL, "PTR"] as string[]).includes(t));
    if (bad.length) throw new ClientToolError("INVALID_OPTION", `Unknown record type: ${bad.join(", ")}.`);
    const types = (wanted.length ? wanted : ALL) as DnsType[];
    const c = await collectDns({ mode: n.mode, target: n.target, pasted: n.pasted, types, title, commands: dnsCommands(n.target) });
    if (c.stop) return c.stop;
    const ev = c.ev;
    const r = newReport(title, ev.mode);
    const rows: (string | number)[][] = [];
    for (const res of ev.results) {
      if (!res.records.length) rows.push([res.type, res.status, "", "", ""]);
      for (const rec of res.records) rows.push([res.type, res.status, rec.name, rec.ttl, rec.data]);
    }
    r.tables.push({ title: `Records for ${ev.name}`, columns: ["Type", "Status", "Name", "TTL", "Data"], rows });
    const by = (t: DnsType) => ev.results.find((x) => x.type === t);
    const had = (t: DnsType) => (by(t)?.records.length ?? 0) > 0;
    const local = ev.mode === "local";
    const asked = (t: DnsType) => types.includes(t) || ev.results.some((x) => x.type === t);
    const absentNote = local ? " (Not in your pasted output: run the command for this type to be sure.)" : "";
    for (const res of ev.results) {
      if (res.status === "NXDOMAIN")
        add(r, {
          id: "NXDOMAIN",
          severity: "critical",
          title: `${ev.name} does not exist (NXDOMAIN)`,
          detail: "The name has no DNS entry at all.",
          fix: "Create the record at your DNS provider or fix the spelling.",
        });
      else if (["SERVFAIL", "REFUSED", "TIMEOUT", "ERROR"].includes(res.status))
        add(r, {
          id: `${res.type}_${res.status}`,
          severity: "high",
          title: `${res.type} lookup: ${res.status}`,
          detail: "The resolver could not get an answer, often a broken delegation or DNSSEC problem.",
          fix: "Check the NS records and DNSSEC at the registrar.",
        });
    }
    if (ev.results.some((x) => x.status === "NXDOMAIN")) return finish(r, "", "The name does not exist");
    if (asked("A") && !had("A") && !had("CNAME"))
      add(r, {
        id: "NO_A",
        severity: "high",
        title: "No A record",
        detail: `IPv4 visitors cannot reach the site.${absentNote}`,
        fix: "Add an A record pointing to the server's IPv4 address.",
      });
    if (asked("AAAA") && !had("AAAA") && had("A"))
      add(r, {
        id: "NO_AAAA",
        severity: "info",
        title: "No AAAA record",
        detail: `The site is IPv4-only. If you add AAAA, make sure nginx listens on [::]:443.${absentNote}`,
        fix: "listen [::]:443 ssl;",
      });
    if (had("AAAA"))
      add(r, { id: "AAAA_OK", severity: "pass", title: "IPv6 is published", detail: "Remember: listen [::]:80; listen [::]:443 ssl;" });
    const cname = by("CNAME")?.records[0];
    if (cname && ev.name.split(".").length === 2)
      add(r, {
        id: "APEX_CNAME",
        severity: "medium",
        title: "CNAME at the zone apex",
        detail: "A CNAME cannot coexist with SOA/NS records at the apex; some providers flatten it (ALIAS/ANAME), others break mail.",
        fix: "Use A/AAAA or your provider's ALIAS record.",
      });
    if (asked("NS") && had("NS") && (by("NS")?.records.length ?? 0) < 2)
      add(r, {
        id: "ONE_NS",
        severity: "medium",
        title: "Only one name server",
        detail: "A single name server is a single point of failure (RFC 2182 asks for at least two).",
        fix: "Add a second name server on a different network.",
      });
    if (asked("CAA") && !had("CAA"))
      add(r, {
        id: "NO_CAA",
        severity: "low",
        title: "No CAA record",
        detail: `Any CA may issue certificates for the domain.${absentNote}`,
        fix: `${ev.name}. CAA 0 issue "letsencrypt.org"`,
      });
    else if (had("CAA"))
      add(r, {
        id: "CAA_OK",
        severity: "pass",
        title: "CAA restricts certificate issuance",
        detail: "Only the listed CAs may issue certificates.",
      });
    const txts = by("TXT")?.records ?? [];
    if (asked("TXT") && had("MX") && !txts.some((t) => /v=spf1/i.test(t.data)))
      add(r, {
        id: "NO_SPF",
        severity: "medium",
        title: "Mail is configured but there is no SPF record",
        detail: `Receivers may treat your mail as spam or spoofed.${absentNote}`,
        fix: `${ev.name}. TXT "v=spf1 mx -all"`,
      });
    if (txts.filter((t) => /v=spf1/i.test(t.data)).length > 1)
      add(r, {
        id: "MULTI_SPF",
        severity: "high",
        title: "More than one SPF record",
        detail: "SPF permits exactly one; multiple records cause a permanent error.",
        fix: "Merge them into one.",
      });
    for (const mx of by("MX")?.records ?? [])
      if (mx.fields.exchange === "" || mx.data === ".")
        add(r, { id: "NULL_MX", severity: "info", title: "Null MX (domain accepts no mail)", detail: "RFC 7505." });
    const low = ev.results.flatMap((x) => x.records).filter((x) => x.ttl > 0 && x.ttl < 60);
    if (low.length)
      add(r, {
        id: "LOW_TTL",
        severity: "low",
        title: `${low.length} record(s) with a TTL under 60 s`,
        detail: "Very low TTLs raise resolver load and slow lookups. Fine briefly before a migration.",
        fix: "Use 300 s or more in normal operation.",
      });
    r.summary = { name: ev.name, records: rows.filter((x) => x[2] !== "").length, totalMs: ev.totalMs };
    r.notes.push(...ev.notes);
    if (ev.mode === "local") r.commands = dnsCommands(ev.name);
    return finish(r, "DNS looks healthy", "DNS issues found");
  },
});
