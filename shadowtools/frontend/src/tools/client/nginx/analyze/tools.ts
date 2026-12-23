/* Security and performance analyzers: security headers, CSP, cookies, certificates, nginx config analyzers. Each tool is a thin wrapper over the shared rule engines. */
import { ClientToolError } from "../../shared/report";
import { defineScanTool } from "../scan";
import { sel, txt, num } from "../tools/common";
import { httpCommands, tlsCommands } from "../diagnose/commands";
import { collectHttp, type HttpEvidence } from "../diagnose/evidence";
import { netOpts, readNet, MODE_OPT, targetOpt, pasteOpt } from "../diagnose/kit";
import { collectTls, hostPort } from "../diagnose/tls-evidence";
import { SAMPLE_S_CLIENT } from "../diagnose/net-tools";
import { certTable, daysUntil, expiryFindings, hostMatches, strengthFindings, type CertView } from "./cert";
import { cookieFindings, parseSetCookie, type Cookie } from "./cookies";
import { extractPolicy, parseCsp, splitPolicies, validateCsp } from "./csp";
import { add, finish, newReport, type ScanReport } from "./report-model";
import { runHeaderRules } from "./security-headers";

const SAMPLE_CURL = `HTTP/2 200
server: nginx/1.18.0
date: Tue, 23 Dec 2026 02:10:11 GMT
content-type: text/html; charset=UTF-8
x-powered-by: PHP/7.4.3
strict-transport-security: max-age=300
content-security-policy: default-src * 'unsafe-inline' 'unsafe-eval'
x-content-type-options: nosniff
set-cookie: PHPSESSID=3f9a1c; path=/
`;

/** Common summary lines of an HTTP evidence. */
export function httpSummary(ev: HttpEvidence): Record<string, string | number | null> {
  return {
    status: ev.status ? `${ev.status}${ev.statusText ? ` ${ev.statusText}` : ""}` : null,
    protocol: ev.protocol,
    finalUrl: ev.finalUrl,
    remoteAddress: ev.remoteAddress,
    tlsProtocol: ev.tlsProtocol,
    totalMs: ev.totalMs,
  };
}

const isHttps = (ev: HttpEvidence): boolean =>
  (ev.finalUrl ?? ev.url ?? "").startsWith("https:") || !!ev.tlsProtocol || ev.mode === "local";

// ------------------------------------------------------------------------------------------------ security headers scanner
defineScanTool({
  slug: "nginx-security-headers-scanner",
  name: "Security Headers Scanner",
  group: "Security",
  kind: "checker",
  options: netOpts(SAMPLE_CURL, "Pasted curl -I output or response headers (local mode)"),
  inline: ["mode", "target"],
  sample: { label: "Weak headers sample (local)", options: { mode: "local", input: SAMPLE_CURL } },
  async run(input) {
    const n = readNet(input);
    const title = "Security headers";
    const c = await collectHttp({
      mode: n.mode,
      target: n.target,
      pasted: n.pasted,
      title,
      commands: httpCommands(n.target),
      method: "GET",
    });
    if (c.stop) return c.stop;
    const ev = c.ev;
    const r = newReport(title, ev.mode);
    r.findings.push(...runHeaderRules({ headers: ev.headers, https: isHttps(ev) }));
    const names = [
      "Strict-Transport-Security",
      "Content-Security-Policy",
      "X-Content-Type-Options",
      "X-Frame-Options",
      "Referrer-Policy",
      "Permissions-Policy",
      "Cross-Origin-Opener-Policy",
      "Cross-Origin-Resource-Policy",
      "Server",
      "X-Powered-By",
    ];
    r.tables.push({ title: "Header values", columns: ["Header", "Value"], rows: names.map((h) => [h, ev.headers.get(h) ?? "(missing)"]) });
    r.summary = httpSummary(ev);
    r.notes.push(...ev.notes);
    if (ev.mode === "local") r.commands = httpCommands("https://localhost/");
    return finish(r, "Good security header coverage", "Security header problems found");
  },
});

// ------------------------------------------------------------------------------------------------ CSP validator
defineScanTool({
  slug: "nginx-content-security-policy-validator",
  name: "Content Security Policy Validator",
  group: "Security",
  kind: "checker",
  options: [
    sel("mode", "Source of the policy", "local", [
      ["local", "Paste a policy, header line, add_header or <meta> tag"],
      ["public", "Fetch from a public website (real request)"],
    ]),
    targetOpt(),
    pasteOpt(
      `Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.example.com *; style-src 'self' 'unsafe-inline'; img-src * data:; frame-ancestors 'self'`,
      "Policy to validate",
    ),
  ],
  inline: ["mode", "target"],
  sample: { label: "Weak policy", options: { mode: "local" } },
  async run(input) {
    const n = readNet(input);
    const title = "Content Security Policy";
    let policies: { policy: string; reportOnly: boolean }[] = [];
    const r = newReport(title, n.mode);
    if (n.mode === "public") {
      const c = await collectHttp({ mode: "public", target: n.target, pasted: "", title, commands: httpCommands(n.target) });
      if (c.stop) return c.stop;
      const h = c.ev.headers;
      for (const v of h.all("content-security-policy")) policies.push(...splitPolicies(v).map((p) => ({ policy: p, reportOnly: false })));
      for (const v of h.all("content-security-policy-report-only"))
        policies.push(...splitPolicies(v).map((p) => ({ policy: p, reportOnly: true })));
      if (!policies.length) {
        add(r, {
          id: "CSP_MISSING",
          severity: "high",
          title: "No Content-Security-Policy header",
          detail:
            "The response carries neither Content-Security-Policy nor Content-Security-Policy-Report-Only. A policy in a <meta> tag is not visible to this check.",
          fix: `add_header Content-Security-Policy "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'" always;`,
        });
      }
      r.summary = httpSummary(c.ev);
    } else {
      const text = n.pasted;
      if (!text.trim()) throw new ClientToolError("MISSING_OPTION", "Paste a Content-Security-Policy first.");
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      const headerLines = lines.filter((l) => /content-security-policy/i.test(l));
      policies = (headerLines.length > 1 ? headerLines : [text]).map((t) => extractPolicy(t));
    }
    const rows: (string | number)[][] = [];
    for (const { policy, reportOnly } of policies) {
      const p = parseCsp(policy, reportOnly);
      r.findings.push(...validateCsp(p));
      for (const [d, s] of p.directives) rows.push([d, s.join(" ") || "(no value)"]);
    }
    if (rows.length) r.tables.push({ title: "Parsed directives", columns: ["Directive", "Sources"], rows });
    r.summary = { ...r.summary, policies: policies.length, directives: rows.length };
    if (policies.length > 1) r.notes.push("Several policies are enforced together: a resource must satisfy every one of them.");
    return finish(r, "Policy looks sound", "Policy has weaknesses");
  },
});

// ------------------------------------------------------------------------------------------------ cookie checker
const cookiesFromText = (text: string): string[] => {
  const hdr = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^[<>]\s*/, "").trim())
    .filter((l) => /^set-cookie\s*:/i.test(l))
    .map((l) => l.replace(/^set-cookie\s*:\s*/i, ""));
  if (hdr.length) return hdr;
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^[^\s=;]+=/.test(l) && !/^[\w-]+:\s/.test(l));
};

defineScanTool({
  slug: "nginx-cookie-security-checker",
  name: "Cookie Security Checker",
  group: "Security",
  kind: "checker",
  options: netOpts(
    "Set-Cookie: PHPSESSID=3f9a1c; path=/\nSet-Cookie: __Host-sid=abc; Secure; HttpOnly; Path=/; SameSite=Lax\nSet-Cookie: theme=dark; Max-Age=31536000; SameSite=None",
    "Set-Cookie headers or curl -I output (local mode)",
  ),
  inline: ["mode", "target"],
  sample: { label: "Three cookies", options: { mode: "local" } },
  async run(input) {
    const n = readNet(input);
    const title = "Cookie security";
    let raws: string[];
    let https = true;
    let ev: HttpEvidence | null = null;
    if (n.mode === "public") {
      const c = await collectHttp({ mode: "public", target: n.target, pasted: "", title, commands: httpCommands(n.target) });
      if (c.stop) return c.stop;
      ev = c.ev;
      https = isHttps(ev);
      raws = ev.headers.all("set-cookie");
    } else {
      if (!n.pasted.trim()) throw new ClientToolError("MISSING_OPTION", "Paste Set-Cookie headers or curl -I output first.");
      raws = cookiesFromText(n.pasted);
    }
    const r = newReport(title, n.mode);
    const cookies = raws.map(parseSetCookie).filter((c): c is Cookie => c !== null);
    if (!cookies.length) {
      add(r, {
        id: "COOKIE_NONE",
        severity: "info",
        title: "No cookies are set by this response",
        detail:
          n.mode === "public"
            ? "The first page request sets no cookie. Cookies set after login or by other pages are not seen here."
            : "No Set-Cookie header was found in the pasted text.",
      });
    }
    for (const c of cookies) r.findings.push(...cookieFindings(c, https));
    if (cookies.length)
      r.tables.push({
        title: "Cookies",
        columns: ["Name", "Secure", "HttpOnly", "SameSite", "Domain", "Path", "Lifetime (days)"],
        rows: cookies.map((c) => [
          c.name,
          c.secure ? "yes" : "no",
          c.httpOnly ? "yes" : "no",
          c.sameSite ?? "(not set)",
          c.domain ?? "",
          c.path ?? "",
          c.maxAge !== null ? Math.round(c.maxAge / 86400) : c.expires ? c.expires : "session",
        ]),
      });
    r.summary = { cookies: cookies.length, ...(ev ? httpSummary(ev) : {}) };
    r.notes.push(
      "To force flags on cookies from an upstream app: proxy_cookie_flags ~ secure httponly samesite=lax; (nginx 1.19.3+).",
      ...(ev?.notes ?? []),
    );
    if (n.mode === "local") r.commands = httpCommands("https://localhost/");
    return finish(r, "Cookie flags look good", "Cookie problems found");
  },
});

// ------------------------------------------------------------------------------------------------ certificates
const SAMPLE_PEM_HELP = SAMPLE_S_CLIENT;

function certReport(
  title: string,
  views: CertView[],
  host: string | null,
  mode: ScanReport["mode"],
  facts?: { notAfter: string | null } | null,
): ScanReport {
  const r = newReport(title, mode);
  const leaf = views[0];
  if (leaf) {
    expiryFindings(r, leaf, "Server certificate");
    strengthFindings(r, leaf);
    if (host) {
      if (hostMatches(leaf, host))
        add(r, {
          id: "CERT_HOST_OK",
          severity: "pass",
          title: `Certificate matches ${host}`,
          detail: "The host name is covered by the certificate names.",
        });
      else
        add(r, {
          id: "CERT_HOST_MISMATCH",
          severity: "critical",
          title: `Certificate does not cover ${host}`,
          detail: `Names in the certificate: ${leaf.sans.map((s) => s.value).join(", ") || leaf.subject}. Browsers show a name mismatch error.`,
          fix: "Issue a certificate that includes this host name (certbot --nginx -d host) and point ssl_certificate at it.",
        });
    }
    for (const v of views.slice(1)) {
      if (v.role !== "ROOT" && v.daysToExpiry !== null && v.daysToExpiry < 30) expiryFindings(r, v, `Intermediate ${v.subject}`);
      if (/sha1|md5/i.test(v.signatureAlgorithm ?? "") && !v.selfSigned)
        add(r, {
          id: "CERT_CHAIN_WEAK_SIG",
          severity: "medium",
          title: `Intermediate uses ${v.signatureAlgorithm}`,
          detail: "A weak signature inside the chain can cause validation failures.",
          fix: "Install the current intermediate from your CA.",
        });
    }
    if (leaf.ocspUrls.length === 0 && leaf.crlUrls.length === 0)
      add(r, {
        id: "CERT_NO_REVOCATION",
        severity: "low",
        title: "No OCSP or CRL address in the certificate",
        detail: "Clients cannot check revocation.",
        fix: "Use a certificate from a public CA.",
      });
  } else if (facts?.notAfter) {
    const d = daysUntil(new Date(facts.notAfter));
    if (d !== null)
      expiryFindings(
        r,
        { ...({} as CertView), subject: host ?? "server", notAfter: new Date(facts.notAfter).toISOString(), daysToExpiry: d } as CertView,
        "Server certificate",
      );
  }
  if (views.length) r.tables.push(certTable(views));
  return r;
}

defineScanTool({
  slug: "nginx-ssl-certificate-checker",
  name: "SSL Certificate Checker",
  group: "Security",
  kind: "checker",
  options: netOpts(SAMPLE_PEM_HELP, "PEM certificates or openssl s_client output (local mode)", "example.com"),
  inline: ["mode", "target"],
  async run(input) {
    const n = readNet(input);
    const title = "SSL certificate";
    const c = await collectTls({ mode: n.mode, target: n.target, pasted: n.pasted, title, commands: tlsCommands(n.target) });
    if (c.stop) return c.stop;
    const ev = c.ev;
    const r = certReport(title, ev.views, ev.host, ev.mode, ev.facts);
    if (ev.scan) {
      const t = ev.scan.trust;
      if (t && !t.trusted)
        add(r, {
          id: `TRUST_${t.errorCode ?? "INVALID"}`,
          severity: "critical",
          title: `Certificate is not trusted (${t.errorCode ?? "invalid"})`,
          detail: "The chain does not validate against the public CA store, so browsers will warn.",
          fix:
            t.errorCode === "INCOMPLETE_CHAIN"
              ? "Serve the full chain: ssl_certificate must point to fullchain.pem (leaf + intermediates)."
              : "Install a valid certificate from a public CA.",
        });
      else if (t)
        add(r, {
          id: "TRUST_OK",
          severity: "pass",
          title: "Certificate chain is trusted",
          detail: "It validates against the public CA store.",
        });
      r.summary = {
        host: ev.host,
        port: ev.port,
        protocol: ev.scan.negotiated?.protocol ?? null,
        cipher: ev.scan.negotiated?.cipherSuite ?? null,
        daysToExpiry: ev.scan.daysToExpiry,
        remoteAddress: ev.scan.remoteAddress,
      };
    } else {
      r.summary = {
        host: ev.host,
        protocol: ev.facts?.protocol ?? null,
        cipher: ev.facts?.cipher ?? null,
        verify: ev.facts?.verifyCode ?? null,
      };
      if (ev.facts?.verifyCode && !/^0\b/.test(ev.facts.verifyCode))
        add(r, {
          id: "VERIFY_FAILED",
          severity: "high",
          title: `openssl verification: ${ev.facts.verifyCode}`,
          detail: "openssl could not validate the chain with the local CA store.",
          fix: "Check the intermediate certificates and the system CA bundle.",
        });
      r.commands = tlsCommands(ev.host ?? "localhost");
    }
    if (ev.pemFailed) r.notes.push(`${ev.pemFailed} certificate block(s) could not be read.`);
    r.notes.push(...ev.notes);
    return finish(r, "Certificate looks healthy", "Certificate problems found");
  },
});

defineScanTool({
  slug: "nginx-ssl-certificate-expiry-checker",
  name: "SSL Certificate Expiry Checker",
  group: "Security",
  kind: "checker",
  options: [
    MODE_OPT,
    txt("target", "Host names (public mode, one per line, up to 10)", "example.com", {
      help: "Each host is scanned for its certificate dates.",
    }),
    pasteOpt(SAMPLE_PEM_HELP, "PEM certificates or openssl x509 -dates output (local mode)"),
    num("warnDays", "Warn when fewer days remain", 30, 1, 365),
  ],
  inline: ["mode", "target"],
  async run(input) {
    const n = readNet(input);
    const title = "Certificate expiry";
    const warn = n.o.int("warnDays", 30, 1, 365) ?? 30;
    const r = newReport(title, n.mode);
    const rows: (string | number | null)[][] = [];
    if (n.mode === "local") {
      const c = await collectTls({ mode: "local", target: n.target, pasted: n.pasted, title, commands: tlsCommands(n.target) });
      if (c.stop) return c.stop;
      const ev = c.ev;
      if (ev.views.length)
        for (const v of ev.views) {
          expiryFindings(r, v, v.index === 0 ? "Server certificate" : `Certificate ${v.index}`);
          rows.push([
            v.subject,
            v.notAfter?.slice(0, 10) ?? "",
            v.daysToExpiry,
            v.daysToExpiry === null ? "unknown" : v.daysToExpiry < 0 ? "expired" : v.daysToExpiry <= warn ? "renew" : "ok",
          ]);
        }
      else if (ev.facts?.notAfter) {
        const d = daysUntil(new Date(ev.facts.notAfter));
        if (d !== null) {
          expiryFindings(
            r,
            {
              subject: ev.facts.subject ?? "certificate",
              notAfter: new Date(ev.facts.notAfter).toISOString(),
              daysToExpiry: d,
            } as CertView,
            "Certificate",
          );
          rows.push([ev.facts.subject ?? "certificate", ev.facts.notAfter, d, d < 0 ? "expired" : d <= warn ? "renew" : "ok"]);
        }
      }
      r.commands = tlsCommands("localhost");
    } else {
      const hosts = (n.target || "")
        .split(/[\s,]+/)
        .filter(Boolean)
        .slice(0, 10);
      if (!hosts.length) throw new ClientToolError("MISSING_OPTION", "Enter at least one host name.");
      for (const h of hosts) {
        hostPort(h);
        const c = await collectTls({
          mode: "public",
          target: h,
          pasted: "",
          title,
          commands: tlsCommands(h),
          protocols: false,
          ciphers: false,
          hsts: false,
        });
        if (c.stop) {
          for (const f of c.stop.findings) add(r, { ...f, title: `${h}: ${f.title}` });
          rows.push([h, "", null, "scan failed"]);
          continue;
        }
        const leaf = c.ev.views[0];
        if (!leaf) continue;
        expiryFindings(r, leaf, h);
        rows.push([
          h,
          leaf.notAfter?.slice(0, 10) ?? "",
          leaf.daysToExpiry,
          leaf.daysToExpiry === null ? "unknown" : leaf.daysToExpiry < 0 ? "expired" : leaf.daysToExpiry <= warn ? "renew" : "ok",
        ]);
      }
    }
    r.tables.push({ title: "Expiry", columns: ["Certificate", "Valid until", "Days left", "State"], rows });
    r.charts.push({
      title: "Days until expiry",
      unit: "days",
      items: rows
        .filter((x) => typeof x[2] === "number")
        .map((x) => ({ label: String(x[0]).slice(0, 40), value: Math.max(0, x[2] as number) })),
    });
    r.summary = {
      checked: rows.length,
      expiringSoon: rows.filter((x) => x[3] === "renew").length,
      expired: rows.filter((x) => x[3] === "expired").length,
    };
    r.notes.push("Let's Encrypt certificates last 90 days; certbot renews them at 30 days left (systemctl list-timers | grep certbot).");
    return finish(r, "No certificate is close to expiry", "A certificate needs attention");
  },
});
