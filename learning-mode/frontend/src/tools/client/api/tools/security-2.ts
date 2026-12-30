/* API Tools: security, part 2 (detectors, TLS, HTTPS, signing and replay, input validation, disclosure, checklists, gateway). */
import { fail, fromBoth, fromForm, out, type ApiToolMap } from "../core/spec";
import {
  A,
  B,
  N,
  P,
  S,
  T,
  b64,
  bullets,
  ctEqual,
  hmacBytes,
  humanDuration,
  isoOf,
  maskSecret,
  need,
  prng,
  report,
  toHex,
  utf8,
  type Section,
} from "../core/authlib";
import {
  DETECTORS,
  DISCLOSURE,
  detect,
  hall,
  hget,
  maskHit,
  parseHeaderBlock,
  scoreSections,
  sens,
  summarizeHits,
  type Finding,
  type Severity,
} from "../core/seclib";
import {
  CANON_PRESETS,
  ENCODINGS,
  HMAC_ALGS,
  decodeSig,
  encodeSig,
  hmacSign,
  renderCanonical,
  type HmacAlg,
  type SigEnc,
} from "../core/signing";
import { describeCertificate, pemOrDer } from "../../crypto/algos/pki";
import { shq } from "../core/request";

// ---------------------------------------------------------------- 13 sensitive response detector
const SEV_RANK: Record<string, number> = { low: 1, medium: 2, high: 3 };
const SENSITIVE_KEYS =
  /^(password|passwd|pwd|secret|client_?secret|api_?key|access_?token|refresh_?token|id_?token|private_?key|ssn|social_?security\w*|card_?number|credit_?card\w*|cvv|cvc|pin|iban|account_?number|dob|date_?of_?birth|passport\w*|national_?id|salary|token|auth\w*token)$/i;
function sensitiveJsonKeys(v: unknown, path: string, acc: string[], depth = 0): void {
  if (depth > 12 || acc.length > 100 || !v || typeof v !== "object") return;
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    const p = Array.isArray(v) ? `${path}[${k}]` : path ? `${path}.${k}` : k;
    if (SENSITIVE_KEYS.test(k) && val !== null && val !== "" && typeof val !== "object") acc.push(`${p} (${typeof val})`);
    else sensitiveJsonKeys(val, p, acc, depth + 1);
  }
}
const responseDetector = sens({
  nameKh: "កម្មវិធីរក API Sensitive Response",
  desc: [
    "Scans a response body for secrets and personal data: JWTs, cloud keys, private keys, tokens, card numbers (Luhn checked), e-mails, IBANs and sensitive JSON fields. Values are masked.",
    "ស្កេនខ្លឹមសារឆ្លើយតបរកសម្ងាត់ និងទិន្នន័យផ្ទាល់ខ្លួន៖ JWT, key cloud, private key, token, លេខកាត (ពិនិត្យ Luhn) អ៊ីមែល IBAN និង field JSON រសើប ដោយតម្លៃត្រូវបានបិទបាំង។",
  ],
  use: [
    "Use it to check that an endpoint does not over-share data (excessive data exposure) before release.",
    "ប្រើដើម្បីពិនិត្យថា endpoint មិនចែករំលែកទិន្នន័យហួសហេតុ (excessive data exposure) មុនចេញផ្សាយ។",
  ],
  kind: "analyzer",
  options: [
    {
      name: "input",
      type: "textarea",
      required: true,
      desc: ["The response body (JSON, text or HTML).", "ខ្លឹមសារឆ្លើយតប (JSON អត្ថបទ ឬ HTML)។"],
    },
    S(
      "minSeverity",
      ["low", "medium", "high"],
      "low",
      "Hide findings below this severity (e-mail is low).",
      "លាក់ការរកឃើញក្រោមកម្រិតនេះ (អ៊ីមែលជា low)។",
    ),
  ],
  samples: [
    {
      input:
        '{"id":7,"email":"jane.doe@example.com","card":"4111 1111 1111 1111","token":"eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl","password":"hunter2"}',
    },
    {
      input: "order 8842 shipped\nawsKey=AKIAIOSFODNN7EXAMPLE\nnot a card: 4111 1111 1111 1112\nssn 123-45-6789",
      options: { minSeverity: "medium" },
    },
  ],
  limits: [
    "Pattern based: Luhn-valid numbers can be order ids, and some secrets have no recognisable shape. Findings are masked and never leave this tab.",
    "ផ្អែកលើលំនាំ៖ លេខដែលត្រូវ Luhn អាចជាលេខ order ហើយសម្ងាត់ខ្លះគ្មានរូបរាងអាចស្គាល់។ ការរកឃើញត្រូវបានបិទបាំង ហើយមិនចាកចេញពីផ្ទាំងនេះទេ។",
  ],
  related: ["api-secret-masking-tool", "api-sensitive-header-detector", "api-error-information-disclosure-checker"],
  run: fromBoth((text, o) => {
    const min = SEV_RANK[o.str("minSeverity", "low") ?? "low"];
    const hits = detect(text).filter((h) => (SEV_RANK[h.severity] ?? 0) >= min);
    const keys: string[] = [];
    try {
      sensitiveJsonKeys(JSON.parse(text), "", keys);
    } catch {
      /* not JSON */
    }
    const counts = new Map<string, number>();
    for (const h of hits) counts.set(h.label, (counts.get(h.label) ?? 0) + 1);
    return out(
      report([
        ["Summary", counts.size ? [...counts].map(([l, c]) => `${c} x ${l}`).join("\n") : "nothing found"],
        ["Findings (masked)", summarizeHits(hits)],
        keys.length ? ["Sensitive JSON fields with values", bullets(keys)] : null,
        hits.length || keys.length
          ? [
              "Advice",
              "Return only the fields the client needs, never secrets, and mask personal data (for example the last 4 card digits).",
            ]
          : null,
      ]),
      "sensitive-response.txt",
      "text/plain",
      { findings: hits.length + keys.length },
    );
  }),
});

// ---------------------------------------------------------------- 14 masking
const maskingTool = sens({
  nameKh: "កម្មវិធីបិទបាំងសម្ងាត់ API",
  desc: [
    "Masks secrets in logs, requests and responses: tokens, keys, private keys, card numbers, e-mails and secret-looking key=value pairs, in partial, full or placeholder mode.",
    "បិទបាំងសម្ងាត់ក្នុង log សំណើ និងឆ្លើយតប៖ token, key, private key, លេខកាត អ៊ីមែល និងគូ key=value ដែលដូចសម្ងាត់ ក្នុងរបៀបផ្នែក ពេញ ឬ placeholder ។",
  ],
  use: [
    "Use it to make a log or bug report safe to share. The original secrets are not in the output.",
    "ប្រើដើម្បីធ្វើឱ្យ log ឬរបាយការណ៍បញ្ហាមានសុវត្ថិភាពក្នុងការចែករំលែក។ សម្ងាត់ដើមមិនមានក្នុងលទ្ធផលទេ។",
  ],
  kind: "converter",
  options: [
    { name: "input", type: "textarea", required: true, desc: ["The text to mask.", "អត្ថបទដែលត្រូវបិទបាំង។"] },
    S(
      "mode",
      ["partial", "full", "placeholder"],
      "partial",
      "partial keeps the last characters, full uses asterisks, placeholder writes <TYPE>.",
      "partial រក្សាតួអក្សរចុងក្រោយ full ប្រើផ្កាយ placeholder សរសេរ <TYPE> ។",
    ),
    N("keepEnd", 4, 0, 8, "Characters kept at the end in partial mode.", "តួអក្សរដែលរក្សាទុកនៅចុងក្នុងរបៀប partial ។"),
    B("maskEmails", true, "Also mask e-mail addresses.", "បិទបាំងអាសយដ្ឋានអ៊ីមែលផងដែរ។"),
  ],
  samples: [
    {
      input: "Authorization: Bearer abcdefghijklmnop1234567890\npassword=hunter2hunter2\nuser jane@example.com paid with 4111111111111111",
    },
    {
      input: '{"api_key":"sk_live_abcdefghijklmnop1234","note":"AKIAIOSFODNN7EXAMPLE leaked"}',
      options: { mode: "placeholder", maskEmails: false },
    },
  ],
  limits: [
    "Masks what the patterns recognise; always read the result before sharing. A secret in an unusual format may remain.",
    "បិទបាំងអ្វីដែលលំនាំស្គាល់៖ ត្រូវអានលទ្ធផលមុនចែករំលែក។ សម្ងាត់ក្នុងទម្រង់មិនធម្មតាអាចនៅសល់។",
  ],
  related: ["api-sensitive-response-detector", "api-sensitive-header-detector", "api-error-information-disclosure-checker"],
  run: fromBoth((text, o) => {
    const mode = o.choice("mode", ["partial", "full", "placeholder"] as const, "partial");
    const keep = o.int("keepEnd", 4, 0, 8);
    const hits = detect(text, o.bool("maskEmails", true) ? undefined : DETECTORS.filter((d) => d.id !== "email").map((d) => d.id));
    let result = "";
    let pos = 0;
    for (const h of hits) {
      if (h.start < pos) continue;
      result += text.slice(pos, h.start);
      result +=
        mode === "placeholder"
          ? `<${h.id.toUpperCase()}>`
          : mode === "full"
            ? h.id === "private-key"
              ? "<PRIVATE-KEY>"
              : "*".repeat(Math.min(h.value.length, 12))
            : maskHit(h, keep);
      pos = h.end;
    }
    result += text.slice(pos);
    return out(result, "masked.txt", "text/plain", { masked: hits.length });
  }),
});

// ---------------------------------------------------------------- 15 TLS certificate inspector
const SAMPLE_CERT_A =
  "-----BEGIN CERTIFICATE-----\r\nMIIDODCCAiCgAwIBAgICAaIwDQYJKoZIhvcNAQELBQAwMTEYMBYGA1UEAxMPYXBp\r\nLmV4YW1wbGUuY29tMRUwEwYDVQQKEwxFeGFtcGxlIFRlc3QwHhcNMjUwMTAxMDAw\r\nMDAwWhcNMjYwMTAxMDAwMDAwWjAxMRgwFgYDVQQDEw9hcGkuZXhhbXBsZS5jb20x\r\nFTATBgNVBAoTDEV4YW1wbGUgVGVzdDCCASIwDQYJKoZIhvcNAQEBBQADggEPADCC\r\nAQoCggEBAMhdgd9h9+XIJFWt4HqZPx65KeMg6pK11wJ6F05d8MvtCYDnp+li6TrI\r\ndlAJZIeOwmuyDUJZ+Lb0OQDKXbHWoJnBug/fy9UV4yK6ZoJlbzxWJaCVLp7+ykTP\r\n3AuXd1HnsC5TBumCpF2s1fF1s7b1SAICPXZRhEtu2Y3LUD3sKMW9KFiBD2z7zNWp\r\nluuGkSSHOaOx9XYETHKy80ij/y6+5oqSs/jtOum3Jg/aGpOsUynmgFXQUtu3Bmfo\r\nzAdslIVcFJ2ulDtkrSiW/cVrN/po3+4SDZXAO61dekauQRFuAUZMATNDJW3CwcVM\r\nCtGebX2IJdwfpExTmgfEUdcjsw3nieUCAwEAAaNaMFgwCQYDVR0TBAIwADALBgNV\r\nHQ8EBAMCBaAwEwYDVR0lBAwwCgYIKwYBBQUHAwEwKQYDVR0RBCIwIIIPYXBpLmV4\r\nYW1wbGUuY29tgg0qLmV4YW1wbGUuY29tMA0GCSqGSIb3DQEBCwUAA4IBAQAEx3cQ\r\naxzpsYrR0C4OuFoy2eIDMRFd/M/iklRvMkcvGtdho3K8zkY01t9a8kqAdNiY8K/T\r\ndSzvH7KJnEThSweUIqCJcZ1mbcEqCyMm5Th+9f3XPRf0EvISomCtHY2Ipt12UiK2\r\n4nzmo6at/gL0456hzXm4tp6gTVAIMIshdqRQTlok0MMRMq8EwN64khLuBCVJy88m\r\nFRcyuOI5TiDrvbyQlFIGdF42LgL7YhLUGI18eRcaGB3IFblFGKu2LYaFF5C8HgNF\r\nVniX3+eup0C8kPLPb6AjQAIhEaziSVwnXhGWTC5JBuaYu8w14FZpd2v6LvUyRrJY\r\nFBxTMB7FE07FNJfe\r\n-----END CERTIFICATE-----\r\n";
const SAMPLE_CERT_B =
  "-----BEGIN CERTIFICATE-----\r\nMIICJDCCAY2gAwIBAgICAaIwDQYJKoZIhvcNAQELBQAwMTEYMBYGA1UEAxMPb2xk\r\nLmV4YW1wbGUubmV0MRUwEwYDVQQKEwxFeGFtcGxlIFRlc3QwHhcNMjMwMTAxMDAw\r\nMDAwWhcNMjQwMTAxMDAwMDAwWjAxMRgwFgYDVQQDEw9vbGQuZXhhbXBsZS5uZXQx\r\nFTATBgNVBAoTDEV4YW1wbGUgVGVzdDCBnzANBgkqhkiG9w0BAQEFAAOBjQAwgYkC\r\ngYEA1NNsbiDvkY1sxST9tEh++hKwN2KahA+fPpj2TdISNArlGXCNkyC+B4CdcXx5\r\ne88qpT7cgjj2RTyZx0DhHNr2I0UJ6/dnUlpDEvvTmc8pz186bYlBd1e+yArrCIYn\r\nSfrV7y3+zYbYBCRcE0dlHm3I3ACD4PYb4SXrmVWOLE7CkCsCAwEAAaNLMEkwCQYD\r\nVR0TBAIwADALBgNVHQ8EBAMCBaAwEwYDVR0lBAwwCgYIKwYBBQUHAwEwGgYDVR0R\r\nBBMwEYIPb2xkLmV4YW1wbGUubmV0MA0GCSqGSIb3DQEBCwUAA4GBAG2Fcppl7j7m\r\nc00V+lFuU65PSS5i8odlYdWUoOY50YuSwsjiHEfQjpdwBROG+3R1msqR2CazARde\r\nI8ZzTMpG9VwTS6GzvhCp2LdDRoL8kvsMxRAyrQtdBaHlH0nvA2pdJ+r+SBhg+4nj\r\nIPKhl1R4YOVjoF2uUX2gxZs9H87qI9bq\r\n-----END CERTIFICATE-----\r\n";

function hostMatches(pattern: string, host: string): boolean {
  const p = pattern.toLowerCase();
  const h = host.toLowerCase();
  if (p === h) return true;
  if (p.startsWith("*.")) {
    const rest = h.split(".").slice(1).join(".");
    return h.includes(".") && rest === p.slice(2);
  }
  return false;
}
const tlsInspector = sens({
  nameKh: "កម្មវិធីពិនិត្យ API TLS Certificate",
  desc: [
    "Parses a pasted PEM certificate: subject, issuer, validity, days left, SAN names, key type and size, signature algorithm, fingerprints and host-name match, with warnings.",
    "វិភាគវិញ្ញាបនបត្រ PEM ដែលបិទភ្ជាប់៖ subject, issuer, សុពលភាព ថ្ងៃដែលនៅសល់ ឈ្មោះ SAN ប្រភេទ និងទំហំ key ក្បួនហត្ថលេខា fingerprint និងការត្រូវនឹងឈ្មោះម៉ាស៊ីន ព្រមទាំងការព្រមាន។",
  ],
  use: [
    "Use it to check a server certificate you exported, before it expires or when a client reports a name mismatch.",
    "ប្រើដើម្បីពិនិត្យវិញ្ញាបនបត្រម៉ាស៊ីនមេដែលអ្នកបាននាំចេញ មុនវាផុតកំណត់ ឬពេល client រាយការណ៍ថាឈ្មោះមិនត្រូវគ្នា។",
  ],
  kind: "inspector",
  options: [
    {
      name: "input",
      type: "textarea",
      required: true,
      desc: [
        "A PEM certificate (-----BEGIN CERTIFICATE-----). Never paste a private key.",
        "វិញ្ញាបនបត្រ PEM (-----BEGIN CERTIFICATE-----)។ កុំបិទភ្ជាប់ private key ។",
      ],
    },
    T("host", "", "Host name the certificate must match (optional).", "ឈ្មោះម៉ាស៊ីនដែលវិញ្ញាបនបត្រត្រូវត្រូវគ្នា (ជាជម្រើស)។"),
    T("now", "", "Evaluate at this ISO date; empty uses the clock.", "វាយតម្លៃនៅកាលបរិច្ឆេទ ISO នេះ ទទេប្រើនាឡិកា។"),
  ],
  samples: [
    { input: SAMPLE_CERT_A, options: { host: "api.example.com", now: "2025-06-01T00:00:00Z" } },
    { input: SAMPLE_CERT_B, options: { host: "api.example.com", now: "2025-06-01T00:00:00Z" } },
  ],
  limits: [
    "A browser cannot open a raw TLS connection, so this tool cannot fetch a server's certificate: run `openssl s_client -connect host:443 -servername host </dev/null | openssl x509 -noout -text` (or export the PEM) and paste it. Revocation (OCSP/CRL) and chain building are not checked.",
    "កម្មវិធីរុករកមិនអាចបើកការតភ្ជាប់ TLS ដើមបានទេ ដូច្នេះឧបករណ៍នេះមិនអាចទាញវិញ្ញាបនបត្រម៉ាស៊ីនមេបានទេ៖ ដំណើរការ `openssl s_client -connect host:443 -servername host </dev/null | openssl x509 -noout -text` (ឬនាំចេញ PEM) ហើយបិទភ្ជាប់។ មិនពិនិត្យ revocation (OCSP/CRL) ឬ chain ទេ។",
  ],
  related: ["api-https-configuration-checker", "mutual-tls-configuration-generator", "api-security-header-checker"],
  run: fromBoth((text, o) => {
    if (/PRIVATE KEY/.test(text))
      fail("PRIVATE_KEY", [
        "That looks like a private key. Never paste private keys into a web page; paste the certificate only.",
        "នេះដូចជា private key ។ កុំបិទភ្ជាប់ private key ទៅក្នុងគេហទំព័រ ប្រើតែវិញ្ញាបនបត្រ។",
      ]);
    const host = (o.str("host", "") ?? "").trim();
    const nowRaw = (o.str("now", "") ?? "").trim();
    const now = nowRaw ? new Date(nowRaw) : new Date();
    if (Number.isNaN(now.getTime())) fail("BAD_TIME", ["`now` is not a valid date.", "`now` មិនមែនជាកាលបរិច្ឆេទត្រឹមត្រូវទេ។"]);
    const ders = pemOrDer(text, /CERTIFICATE/);
    if (ders.length > 10) fail("TOO_MANY", ["At most 10 certificates.", "អតិបរមា 10 វិញ្ញាបនបត្រ។"]);
    const parts: Section[] = ders.map((der, i) => {
      const c = describeCertificate(der, now);
      const warns = [...c.warnings];
      if (host) {
        const names = c.subjectAltNames.filter((s) => s.startsWith("DNS:")).map((s) => s.slice(4));
        const cn = c.subjectFields.CN?.[0];
        const names2 = names.length ? names : cn ? [cn] : [];
        warns.push(
          names2.some((n) => hostMatches(n, host))
            ? `OK: ${host} matches ${names2.filter((n) => hostMatches(n, host)).join(", ")}`
            : `HOST MISMATCH: ${host} is not covered by ${names2.join(", ") || "any name"}`,
        );
        if (!names.length && cn) warns.push("No SAN extension: modern clients ignore the common name.");
      }
      if (c.selfIssued) warns.push("Self-signed: clients will not trust it unless it is pinned or added to a trust store.");
      if (
        c.notAfter &&
        (new Date(c.notAfter).getTime() - new Date(c.notBefore).getTime()) / 86400000 > 398 &&
        c.basicConstraintsCA !== true
      )
        warns.push("Validity above 398 days: publicly trusted server certificates are limited to 398 days (and shrinking).");
      if (c.extendedKeyUsage.length && !c.extendedKeyUsage.includes("serverAuth") && c.basicConstraintsCA !== true)
        warns.push("No serverAuth extended key usage.");
      const body = [
        `subject: ${c.subject}`,
        `issuer: ${c.issuer}`,
        `valid: ${c.notBefore} to ${c.notAfter} (${c.daysRemaining} days left)`,
        `serial: ${c.serialNumberHex}`,
        `signature: ${c.signatureAlgorithm}`,
        `public key: ${JSON.stringify(c.publicKey)}`,
        `SAN: ${c.subjectAltNames.join(", ") || "none"}`,
        `CA: ${c.basicConstraintsCA}`,
        `key usage: ${c.keyUsage.join(", ") || "none"}; EKU: ${c.extendedKeyUsage.join(", ") || "none"}`,
        `SHA-256: ${c.fingerprints.sha256}`,
        `SHA-1: ${c.fingerprints.sha1}`,
        `warnings:\n${warns.length ? bullets(warns) : "  none"}`,
      ].join("\n");
      return [`Certificate ${i + 1}`, body] as Section;
    });
    parts.push([
      "Get a server certificate (a browser cannot open raw TLS)",
      `openssl s_client -connect ${host ? shq(host + ":443") : "host:443"} -servername ${host ? shq(host) : "host"} </dev/null | openssl x509 -noout -text`,
    ]);
    return out(report(parts), "tls-certificate.txt");
  }),
});

// ---------------------------------------------------------------- 16 HTTPS configuration checker
function parseBlocks(text: string): { url: string; block: ReturnType<typeof parseHeaderBlock> }[] {
  return text
    .split(/^\s*---+\s*$/m)
    .map((b) => b.trim())
    .filter(Boolean)
    .slice(0, 50)
    .map((b) => {
      const lines = b.split(/\r?\n/);
      const first = lines[0].trim();
      if (!/^https?:\/\/\S+$/i.test(first.split(/\s+/).slice(-1)[0] ?? ""))
        fail(
          "BAD_BLOCK",
          [
            "Each block starts with the requested URL (http://... or https://...), then the response status line and headers. Offending line: {l}",
            "រាល់ block ចាប់ផ្តើមដោយ URL ដែលបានស្នើ (http://... ឬ https://...) បន្ទាប់មកបន្ទាត់ status និង header ។ បន្ទាត់ខុស៖ {l}",
          ],
          { l: first.slice(0, 50) },
        );
      const url = first.split(/\s+/).slice(-1)[0];
      return { url, block: parseHeaderBlock(lines.slice(1).join("\n") || "HTTP/1.1 000") };
    });
}
const MIXED_TAG = /<(script|iframe|link|img|audio|video|source|form|object|embed|input)\b[^>]*>/gi;
const httpsChecker = sens({
  nameKh: "កម្មវិធីពិនិត្យ API HTTPS Configuration",
  desc: [
    "Checks pasted responses for HTTPS hygiene: HTTP to HTTPS redirect (permanent, same host), HSTS strength, insecure cookies and mixed content references in pasted HTML.",
    "ពិនិត្យការឆ្លើយតបដែលបិទភ្ជាប់រកអនាម័យ HTTPS ៖ ការប្តូរទិសពី HTTP ទៅ HTTPS (អចិន្ត្រៃយ៍ ម៉ាស៊ីនដូចគ្នា) កម្លាំង HSTS cookie មិនសុវត្ថិភាព និងសេចក្តីយោង mixed content ក្នុង HTML ។",
  ],
  use: [
    "Use it to confirm that plain HTTP never serves content and that HSTS is strong enough to preload.",
    "ប្រើដើម្បីបញ្ជាក់ថា HTTP ធម្មតាមិនបម្រើខ្លឹមសារ ហើយ HSTS រឹងមាំគ្រប់គ្រាន់សម្រាប់ preload ។",
  ],
  kind: "analyzer",
  options: [
    {
      name: "input",
      type: "textarea",
      required: true,
      desc: [
        "Blocks separated by `---`: the requested URL on the first line, then the status line and response headers.",
        "block បំបែកដោយ `---`៖ URL ដែលបានស្នើនៅបន្ទាត់ទីមួយ បន្ទាប់មកបន្ទាត់ status និង header ឆ្លើយតប។",
      ],
    },
    A("html", "", "Optional HTML of an HTTPS page to scan for mixed content.", "HTML នៃទំព័រ HTTPS ជាជម្រើស ដើម្បីស្កេនរក mixed content ។"),
  ],
  samples: [
    {
      input:
        "http://example.com/\nHTTP/1.1 301 Moved Permanently\nLocation: https://example.com/\n---\nhttps://example.com/\nHTTP/1.1 200 OK\nStrict-Transport-Security: max-age=63072000; includeSubDomains; preload\nSet-Cookie: sid=1; Secure; HttpOnly; SameSite=Lax",
    },
    {
      input:
        "http://api.example.com/v1\nHTTP/1.1 200 OK\nContent-Type: application/json\n---\nhttps://api.example.com/v1\nHTTP/1.1 200 OK\nStrict-Transport-Security: max-age=300\nSet-Cookie: s=1",
      options: {
        html: '<script src="http://cdn.example.net/a.js"></script><img src="http://img.example.net/x.png"><a href="http://example.org">link</a><link rel="stylesheet" href="https://ok.example/x.css">',
      },
    },
  ],
  limits: [
    "Works on pasted responses: a browser cannot see a redirect hop by hop or open the HTTP port itself. Use `curl -sI http://host/` to get the response to paste.",
    "ធ្វើការលើការឆ្លើយតបដែលបិទភ្ជាប់៖ កម្មវិធីរុករកមិនអាចឃើញ redirect ម្តងមួយ hop ឬបើកច្រក HTTP បានទេ។ ប្រើ `curl -sI http://host/` ដើម្បីទទួលការឆ្លើយតបសម្រាប់បិទភ្ជាប់។",
  ],
  related: ["api-security-header-checker", "api-tls-certificate-inspector", "api-security-configuration-analyzer"],
  run: fromBoth((text, o) => {
    const f: Finding[] = [];
    const add = (severity: Severity, id: string, title: string, fix?: string) => f.push({ severity, id, title, fix });
    const blocks = parseBlocks(text);
    let sawHttp = false;
    for (const { url, block } of blocks) {
      const u = new URL(url);
      if (u.protocol === "http:") {
        sawHttp = true;
        const loc = hget(block, "location");
        const st = block.status ?? 0;
        if ([301, 308].includes(st) && loc) {
          const t = new URL(loc, url);
          if (t.protocol !== "https:") add("high", "HTTPS-REDIRECT-HTTP", `${url} redirects to ${t.href}, still not HTTPS.`);
          else if (t.hostname !== u.hostname)
            add("low", "HTTPS-REDIRECT-HOST", `${url} redirects to another host (${t.hostname}): HSTS then protects the target only.`);
          else add("pass", "HTTPS-REDIRECT-OK", `${url} -> ${t.href} (${st}).`);
        } else if ([302, 303, 307].includes(st) && loc)
          add("low", "HTTPS-REDIRECT-TEMP", `${url} uses a temporary ${st} redirect; browsers do not cache it.`, "Use 301 or 308.");
        else if (st >= 200 && st < 300)
          add(
            "high",
            "HTTPS-HTTP-SERVES",
            `${url} serves content over plain HTTP (${st}) instead of redirecting.`,
            "Redirect everything to HTTPS (301/308); for APIs return an error rather than answering.",
          );
        else add("info", "HTTPS-HTTP-OTHER", `${url} answered ${st || "?"}.`);
        if (hget(block, "strict-transport-security"))
          add("low", "HSTS-OVER-HTTP", `${url} sends HSTS over HTTP: browsers ignore it there.`);
      } else {
        const hsts = hget(block, "strict-transport-security");
        if (!hsts)
          add(
            "high",
            "HSTS-MISSING",
            `${url} has no Strict-Transport-Security.`,
            "Strict-Transport-Security: max-age=63072000; includeSubDomains; preload",
          );
        else {
          const age = Number(/max-age=(\d+)/i.exec(hsts)?.[1] ?? 0);
          if (age < 31536000)
            add(
              "medium",
              "HSTS-SHORT",
              `${url}: max-age ${age} s (${humanDuration(age)}) is below the 1 year needed for preload.`,
              "max-age=31536000 or more",
            );
          if (!/includesubdomains/i.test(hsts)) add("low", "HSTS-SUBDOMAINS", `${url}: no includeSubDomains.`);
          if (!/preload/i.test(hsts)) add("info", "HSTS-PRELOAD", `${url}: not marked preload.`);
          if (age >= 31536000 && /includesubdomains/i.test(hsts) && /preload/i.test(hsts))
            add("pass", "HSTS-OK", `${url}: HSTS is preload-ready.`);
        }
        for (const c of hall(block, "set-cookie"))
          if (!/;\s*secure/i.test(c))
            add("medium", "COOKIE-SECURE", `${url}: cookie ${c.split("=")[0]} lacks Secure and can be sent over HTTP.`);
      }
    }
    if (!sawHttp)
      add(
        "info",
        "HTTPS-NO-HTTP-BLOCK",
        "No http:// block was pasted, so the redirect was not checked.",
        "Add `curl -sI http://host/` output.",
      );
    const html = (o.str("html", "") ?? "").slice(0, 1_000_000);
    if (html) {
      const active: string[] = [];
      const passive: string[] = [];
      let m: RegExpExecArray | null;
      const re = new RegExp(MIXED_TAG.source, "gi");
      while ((m = re.exec(html))) {
        const tag = m[0];
        const attr = /\b(?:src|href|action|data)\s*=\s*["']?(http:\/\/[^"'\s>]+)/i.exec(tag);
        if (!attr || /localhost|127\.0\.0\.1/.test(attr[1])) continue;
        const kind = m[1].toLowerCase();
        const isActive =
          kind === "script" ||
          kind === "iframe" ||
          kind === "form" ||
          kind === "object" ||
          kind === "embed" ||
          (kind === "link" && /stylesheet|preload/i.test(tag));
        (isActive ? active : passive).push(`<${kind}> ${attr[1].slice(0, 80)}`);
      }
      const css = [...html.matchAll(/url\(\s*["']?(http:\/\/[^"')\s]+)/gi)].map((x) => `css url ${x[1].slice(0, 80)}`);
      if (active.length)
        add(
          "high",
          "MIXED-ACTIVE",
          `${active.length} ACTIVE mixed-content reference(s) (blocked by browsers, breaks the page): ${active.slice(0, 5).join("; ")}`,
          "Load them over https://.",
        );
      if (passive.length || css.length)
        add(
          "medium",
          "MIXED-PASSIVE",
          `${passive.length + css.length} passive mixed-content reference(s) (images, media, css urls): ${[...passive, ...css].slice(0, 5).join("; ")}`,
          "Use https:// or protocol-relative-free absolute HTTPS URLs; add Content-Security-Policy: upgrade-insecure-requests.",
        );
      if (!active.length && !passive.length && !css.length) add("pass", "MIXED-OK", "No mixed content found in the pasted HTML.");
    }
    return out(report(scoreSections(f)), "https-check.txt");
  }),
});

// ---------------------------------------------------------------- 17 request signing tester
const SIGN_COMMON = [
  T("method", "POST", "HTTP method.", "វិធីសាស្ត្រ HTTP។"),
  T("url", "https://api.example.com/v1/payments?b=2&a=1", "Request URL.", "URL នៃសំណើ។"),
  A("body", "", "Request body exactly as sent.", "ខ្លឹមសារសំណើដូចពេលផ្ញើ។"),
  T("timestamp", "1700000000", "Timestamp used in the signature.", "timestamp ដែលប្រើក្នុងហត្ថលេខា។"),
  T("nonce", "n-1", "Nonce used in the signature.", "nonce ដែលប្រើក្នុងហត្ថលេខា។"),
  T("keyId", "", "Key id used in the canonical string.", "key id ដែលប្រើក្នុង canonical string ។"),
  P("secret", "", "Shared secret (never stored).", "សម្ងាត់ចែករំលែក (មិនរក្សាទុកទេ)។"),
];
const signingTester = sens({
  nameKh: "កម្មវិធីសាកល្បង API Request Signing",
  desc: [
    "Recomputes the HMAC signature of a request and, when your signature differs, tries common mistakes (other encoding or hash, CRLF, trailing newline, lower-case method) to tell you which one explains it.",
    "គណនា HMAC នៃសំណើឡើងវិញ ហើយបើហត្ថលេខារបស់អ្នកខុស វាសាកល្បងកំហុសទូទៅ (encoding ឬ hash ផ្សេង CRLF ចុះបន្ទាត់ចុង method អក្សរតូច) ដើម្បីប្រាប់ថាមួយណាពន្យល់បាន។",
  ],
  use: [
    "Use it when a partner API answers 401 invalid signature and you need to find the byte that differs.",
    "ប្រើនៅពេល partner API ឆ្លើយ 401 invalid signature ហើយអ្នកត្រូវរក byte ដែលខុស។",
  ],
  kind: "validator",
  options: [
    ...SIGN_COMMON,
    S(
      "preset",
      Object.keys(CANON_PRESETS).concat("custom"),
      "method-path-query-timestamp-nonce-bodyhash",
      "Canonical string layout.",
      "ទម្រង់ canonical string ។",
    ),
    T(
      "template",
      "",
      "Custom template ({method} {path} {query} {timestamp} {nonce} {body} {bodyhash} {host} {keyid}).",
      "template ផ្ទាល់ខ្លួន ({method} {path} {query} {timestamp} {nonce} {body} {bodyhash} {host} {keyid})។",
    ),
    S("algorithm", HMAC_ALGS, "sha256", "HMAC hash.", "hash របស់ HMAC ។"),
    S("encoding", ENCODINGS, "hex", "Signature encoding.", "ការ encode ហត្ថលេខា។"),
    T("signature", "", "The signature your client produced (to compare).", "ហត្ថលេខាដែល client របស់អ្នកបង្កើត (សម្រាប់ប្រៀបធៀប)។"),
  ],
  samples: [
    { options: { secret: "test-secret", body: '{"amount":5}' } },
    {
      options: {
        secret: "test-secret",
        body: '{"amount":5}',
        preset: "timestamp-dot-body",
        algorithm: "sha256",
        encoding: "base64",
        signature: "AAAA",
      },
    },
  ],
  limits: [
    "Only HMAC schemes with a canonical string you describe. The tool cannot see how the server builds its string.",
    "ផ្តោតលើ scheme HMAC ដែលមាន canonical string ដែលអ្នកពណ៌នា។ ឧបករណ៍មិនអាចឃើញរបៀបដែលម៉ាស៊ីនមេបង្កើត string របស់វាទេ។",
  ],
  related: ["hmac-api-request-signer", "api-signature-verification-tester", "api-timestamp-validation-tester"],
  run: fromForm((o) => {
    const u = new URL(need(o.str("url", "") ?? "", "url"));
    const secret = need(o.str("secret", "") ?? "", "secret");
    const preset = o.str("preset", "") ?? "";
    const tpl = preset === "custom" ? need(o.str("template", "") ?? "", "template") : CANON_PRESETS[preset];
    if (!tpl) fail("BAD_PRESET", ["Unknown preset.", "preset មិនស្គាល់។"]);
    const vars = {
      method: o.str("method", "GET") ?? "GET",
      path: u.pathname,
      query: u.search,
      timestamp: o.str("timestamp", "") ?? "",
      nonce: o.str("nonce", "") ?? "",
      body: o.str("body", "") ?? "",
      host: u.host,
      keyid: o.str("keyId", "") ?? "",
    };
    const alg = o.choice("algorithm", HMAC_ALGS, "sha256") as HmacAlg;
    const enc = o.choice("encoding", ENCODINGS, "hex") as SigEnc;
    const canonical = renderCanonical(tpl, vars);
    const expected = hmacSign(alg, secret, canonical, enc);
    const given = (o.str("signature", "") ?? "").trim();
    const parts: Section[] = [
      ["Canonical string", `<<<\n${canonical}\n>>>`],
      ["Expected signature", `HMAC-${alg} (${enc}): ${expected}`],
    ];
    if (given) {
      const gb = decodeSig(given, enc);
      const ok = gb !== null && ctEqual(gb, hmacBytes(alg, utf8(secret), utf8(canonical)));
      parts.push(["Comparison", ok ? "MATCH (constant-time comparison)." : "MISMATCH."]);
      if (!ok) {
        const variants: [string, string][] = [
          ["canonical string ends with a newline", canonical + "\n"],
          ["canonical string without trailing whitespace", canonical.trimEnd()],
          ["CRLF line endings", canonical.replace(/\n/g, "\r\n")],
          [
            "lower-case method",
            renderCanonical(tpl, { ...vars, method: vars.method.toLowerCase() }).replace(
              vars.method.toUpperCase(),
              vars.method.toLowerCase(),
            ),
          ],
          [
            "raw (unsorted) query string",
            tpl.includes("{query}")
              ? tpl
                  .split("{query}")
                  .map((part) => renderCanonical(part, vars))
                  .join(vars.query.replace(/^\?/, ""))
              : canonical,
          ],
        ].filter(([, c]) => c !== canonical) as [string, string][];
        const found: string[] = [];
        for (const a of HMAC_ALGS)
          for (const e of ENCODINGS) {
            const sigBytes = decodeSig(given, e);
            if (!sigBytes) continue;
            for (const [label, c] of [["same canonical string", canonical] as [string, string], ...variants])
              if (ctEqual(sigBytes, hmacBytes(a, utf8(secret), utf8(c)))) found.push(`${label} with HMAC-${a} / ${e}`);
          }
        for (const [name, t] of Object.entries(CANON_PRESETS)) {
          const c = renderCanonical(t, vars);
          const sigBytes = decodeSig(given, enc);
          if (sigBytes && ctEqual(sigBytes, hmacBytes(alg, utf8(secret), utf8(c)))) found.push(`preset "${name}"`);
        }
        parts.push([
          "Why it differs",
          found.length
            ? `Your signature is reproduced by: ${[...new Set(found)].join("; ")}.`
            : "No common variation reproduces it: check the secret (encoding of the key: raw text vs base64), the body bytes and the timestamp/nonce values.",
        ]);
      }
    }
    return out(report(parts), "signing-test.txt", "text/plain", { signature: expected });
  }),
});

// ---------------------------------------------------------------- 18 signature verification tester
const MODES = ["generic-hmac", "github-webhook", "stripe-webhook", "slack-request"] as const;
const verifyTester = sens({
  nameKh: "កម្មវិធីសាកល្បង API Signature Verification",
  desc: [
    "Verifies a webhook or request signature with a constant-time comparison: generic HMAC, GitHub X-Hub-Signature-256, Stripe-Signature (with tolerance) and Slack v0 signatures.",
    "ផ្ទៀងផ្ទាត់ហត្ថលេខា webhook ឬសំណើដោយការប្រៀបធៀបពេលវេលាថេរ៖ HMAC ទូទៅ GitHub X-Hub-Signature-256, Stripe-Signature (មាន tolerance) និងហត្ថលេខា Slack v0 ។",
  ],
  use: [
    "Use it to find out why your webhook handler rejects genuine events: raw body, wrong secret or an expired timestamp.",
    "ប្រើដើម្បីរកមូលហេតុដែល webhook handler បដិសេធព្រឹត្តិការណ៍ពិត៖ raw body, secret ខុស ឬ timestamp ផុតកំណត់។",
  ],
  kind: "validator",
  options: [
    {
      name: "input",
      type: "textarea",
      required: true,
      desc: ["The RAW request body exactly as received (do not re-serialise JSON).", "ខ្លឹមសារសំណើ RAW ដូចដែលបានទទួល (កុំ serialise JSON ឡើងវិញ)។"],
    },
    S("mode", MODES, "github-webhook", "Signature scheme.", "scheme ហត្ថលេខា។"),
    P("secret", "", "Signing secret (never stored).", "signing secret (មិនរក្សាទុកទេ)។"),
    T(
      "signature",
      "",
      "The signature header value (`sha256=...`, `t=...,v1=...`, `v0=...` or a bare value).",
      "តម្លៃ header ហត្ថលេខា (`sha256=...`, `t=...,v1=...`, `v0=...` ឬតម្លៃទទេ)។",
    ),
    T("timestamp", "", "Request timestamp (Slack X-Slack-Request-Timestamp).", "timestamp នៃសំណើ (Slack X-Slack-Request-Timestamp)។"),
    S("algorithm", HMAC_ALGS, "sha256", "Hash (generic mode).", "hash (របៀបទូទៅ)។"),
    S("encoding", ENCODINGS, "hex", "Signature encoding (generic mode).", "ការ encode ហត្ថលេខា (របៀបទូទៅ)។"),
    N("toleranceSec", 300, 0, 86400, "Allowed age of the timestamp in seconds.", "អាយុ timestamp ដែលអនុញ្ញាតគិតជាវិនាទី។"),
    T("now", "", "Reference epoch seconds; empty uses the clock.", "epoch វិនាទីយោង ទទេប្រើនាឡិកា។"),
  ],
  samples: [
    {
      input: '{"action":"opened"}',
      options: {
        mode: "github-webhook",
        secret: "It's a Secret to Everybody",
        signature: "sha256=" + toHex(hmacBytes("sha256", utf8("It's a Secret to Everybody"), utf8('{"action":"opened"}'))),
      },
    },
    {
      input: '{"id":"evt_1"}',
      options: {
        mode: "stripe-webhook",
        secret: "whsec_test",
        signature: "t=1700000000,v1=" + toHex(hmacBytes("sha256", utf8("whsec_test"), utf8('1700000000.{"id":"evt_1"}'))),
        now: "1700000100",
      },
    },
  ],
  limits: [
    "Checks a signature you paste; it cannot receive webhooks. Verify against the RAW bytes your server received, before any JSON parsing.",
    "ពិនិត្យហត្ថលេខាដែលអ្នកបិទភ្ជាប់ មិនអាចទទួល webhook បានទេ។ ផ្ទៀងផ្ទាត់លើ byte RAW ដែលម៉ាស៊ីនមេទទួល មុនការ parse JSON ។",
  ],
  related: ["api-request-signing-tester", "api-timestamp-validation-tester", "api-replay-protection-configuration-generator"],
  run: fromBoth((text, o) => {
    const mode = o.choice("mode", MODES, "github-webhook");
    const secret = need(o.str("secret", "") ?? "", "secret");
    const sig = need((o.str("signature", "") ?? "").trim(), "signature");
    const now = Number(o.str("now", "") || Math.floor(Date.now() / 1000));
    const tol = o.int("toleranceSec", 300, 0, 86400);
    const notes: string[] = [];
    let ok = false;
    let message = text;
    let alg: HmacAlg = "sha256";
    let enc: SigEnc = "hex";
    let candidates: string[] = [sig];
    if (mode === "github-webhook") candidates = [sig.replace(/^sha256=/i, "")];
    else if (mode === "stripe-webhook") {
      const kv = [...sig.matchAll(/(\w+)=([^,\s]+)/g)];
      const t = kv.find((x) => x[1] === "t")?.[2];
      if (!t) fail("BAD_SIGNATURE", ["Stripe-Signature needs `t=`.", "Stripe-Signature ត្រូវការ `t=` ។"]);
      candidates = kv.filter((x) => x[1] === "v1").map((x) => x[2]);
      if (!candidates.length) fail("BAD_SIGNATURE", ["Stripe-Signature needs a `v1=` value.", "Stripe-Signature ត្រូវការតម្លៃ `v1=` ។"]);
      message = `${t}.${text}`;
      const age = now - Number(t);
      notes.push(
        Math.abs(age) <= tol
          ? `timestamp age ${humanDuration(age)} is within the ${tol}s tolerance`
          : `TIMESTAMP OUTSIDE TOLERANCE: ${humanDuration(age)} ${age > 0 ? "old" : "in the future"} (tolerance ${tol}s): reject as a possible replay`,
      );
    } else if (mode === "slack-request") {
      const ts = need(o.str("timestamp", "") ?? "", "timestamp");
      candidates = [sig.replace(/^v0=/i, "")];
      message = `v0:${ts}:${text}`;
      const age = now - Number(ts);
      notes.push(
        Math.abs(age) <= tol
          ? `timestamp age ${humanDuration(age)} is within the ${tol}s tolerance`
          : `TIMESTAMP OUTSIDE TOLERANCE: ${humanDuration(age)}`,
      );
    } else {
      alg = o.choice("algorithm", HMAC_ALGS, "sha256") as HmacAlg;
      enc = o.choice("encoding", ENCODINGS, "hex") as SigEnc;
      candidates = [sig.replace(/^(sha\d+|hmac-sha\d+)=/i, "")];
    }
    const want = hmacBytes(alg, utf8(secret), utf8(message));
    for (const c of candidates) {
      const got = decodeSig(c, mode === "generic-hmac" ? enc : "hex");
      if (got && ctEqual(got, want)) ok = true;
    }
    const tsBad = notes.some((n) => n.startsWith("TIMESTAMP"));
    const verdict =
      ok && !tsBad
        ? "VALID: the signature matches."
        : ok
          ? "SIGNATURE MATCHES but the timestamp is outside the tolerance: reject."
          : "INVALID: the signature does not match.";
    const hints = ok
      ? []
      : [
          "Use the raw bytes of the body: a re-serialised JSON body changes the signature.",
          "Check the secret (Stripe whsec_ prefix is part of the secret, Slack uses the signing secret not the token).",
          "Check the encoding (hex vs base64) and that no trailing newline was added when pasting.",
        ];
    return out(
      report([
        ["Verdict", verdict],
        ["Expected (this secret)", `${encodeSig(want, mode === "generic-hmac" ? enc : "hex").slice(0, 12)}... (shortened)`],
        notes.length ? ["Timestamp", bullets(notes)] : null,
        hints.length ? ["Hints", bullets(hints)] : null,
      ]),
      "signature-verification.txt",
      "text/plain",
      { valid: ok && !tsBad },
    );
  }),
});

// ---------------------------------------------------------------- 19 timestamp validation
function parseAnyTime(raw: string): { sec: number; unit: string } | null {
  const s = raw.trim();
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (Math.abs(n) >= 1e17) return { sec: n / 1e9, unit: "nanoseconds" };
    if (Math.abs(n) >= 1e14) return { sec: n / 1e6, unit: "microseconds" };
    if (Math.abs(n) >= 1e11) return { sec: n / 1e3, unit: "milliseconds" };
    return { sec: n, unit: "seconds" };
  }
  const d = Date.parse(s);
  return Number.isFinite(d) ? { sec: d / 1000, unit: /GMT|UTC/.test(s) && /,/.test(s) ? "HTTP date" : "date string" } : null;
}
const timestampTester = sens({
  nameKh: "កម្មវិធីសាកល្បង API Timestamp Validation",
  desc: [
    "Checks request timestamps (epoch in s/ms/us/ns, ISO 8601, HTTP dates) against a replay window and a future-skew allowance and reports the age of each.",
    "ពិនិត្យ timestamp នៃសំណើ (epoch ជា s/ms/us/ns, ISO 8601, កាលបរិច្ឆេទ HTTP) ធៀបនឹងចន្លោះ replay និងការអនុញ្ញាតអនាគត ហើយរាយការណ៍អាយុនីមួយៗ។",
  ],
  use: [
    "Use it to pick a replay window and to see whether a client clock drift would be rejected.",
    "ប្រើដើម្បីជ្រើសចន្លោះ replay និងមើលថាតើ clock drift របស់ client នឹងត្រូវបានបដិសេធឬអត់។",
  ],
  kind: "validator",
  options: [
    { name: "input", type: "textarea", required: true, desc: ["One timestamp per line.", "មួយ timestamp ក្នុងមួយបន្ទាត់។"] },
    N("windowSec", 300, 1, 86400, "Maximum accepted age in seconds.", "អាយុអតិបរមាដែលទទួលយក គិតជាវិនាទី។"),
    N("futureSkewSec", 30, 0, 3600, "Accepted clock skew into the future in seconds.", "ភាពខុសគ្នានាឡិកាទៅអនាគតដែលទទួលយក គិតជាវិនាទី។"),
    T("now", "", "Server time (epoch or ISO); empty uses the clock.", "ពេលម៉ាស៊ីនមេ (epoch ឬ ISO) ទទេប្រើនាឡិកា។"),
  ],
  samples: [
    { input: "1700000000\n1699999000\n1700000200", options: { now: "1700000100" } },
    {
      input: "2023-11-14T22:13:20Z\n1700000000000\nTue, 14 Nov 2023 22:13:20 GMT\nyesterday",
      options: { now: "2023-11-14T22:15:00Z", windowSec: 60, futureSkewSec: 5 },
    },
  ],
  limits: [
    "Local arithmetic on the pasted values. The server must use its own trusted clock (NTP) and also store nonces: a window alone allows replays inside it.",
    "ការគណនាក្នុងម៉ាស៊ីនលើតម្លៃដែលបិទភ្ជាប់។ ម៉ាស៊ីនមេត្រូវប្រើនាឡិកាដែលទុកចិត្តបាន (NTP) និងរក្សា nonce ផង៖ ចន្លោះតែឯងអនុញ្ញាត replay ក្នុងចន្លោះ។",
  ],
  related: ["api-replay-protection-configuration-generator", "api-token-expiration-checker", "api-signature-verification-tester"],
  run: fromBoth((text, o) => {
    const win = o.int("windowSec", 300, 1, 86400);
    const skew = o.int("futureSkewSec", 30, 0, 3600);
    const nowRaw = (o.str("now", "") ?? "").trim();
    const nowP = nowRaw ? parseAnyTime(nowRaw) : { sec: Date.now() / 1000, unit: "clock" };
    if (!nowP) fail("BAD_TIME", ["`now` is not a time.", "`now` មិនមែនជាពេលវេលាទេ។"]);
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length > 500) fail("TOO_LARGE", ["At most 500 timestamps.", "អតិបរមា 500 timestamp ។"]);
    const rows = lines.map((l) => {
      const t = parseAnyTime(l);
      if (!t) return `REJECT  ${l.slice(0, 40)}: not a recognisable timestamp`;
      const age = nowP.sec - t.sec;
      const verdict =
        age > win
          ? `REJECT  too old by ${humanDuration(age - win)}`
          : age < -skew
            ? `REJECT  ${humanDuration(-age)} in the future (allowed ${skew}s)`
            : "ACCEPT";
      return `${verdict.length >= 8 ? verdict + "  " : verdict.padEnd(8)}${l.slice(0, 40)} -> ${isoOf(t.sec)} read as ${t.unit}, age ${age >= 0 ? humanDuration(age) : "-" + humanDuration(-age)}`;
    });
    return out(
      report(
        [
          ["Server time", `${isoOf(nowP.sec)}, window ${humanDuration(win)}, future skew ${skew}s`],
          ["Result", rows.join("\n")],
          [
            "Advice",
            bullets([
              "Reject anything outside the window AND remember the nonce/signature until the window ends.",
              "Keep the window short (30 s - 5 min) and tell clients to sync with NTP.",
              "Compare in UTC epoch seconds, never local time strings.",
            ]),
          ],
        ],
        false,
      ),
      "timestamp-validation.txt",
    );
  }),
});

// ---------------------------------------------------------------- 20 replay protection config
const replayGenerator = sens({
  nameKh: "កម្មវិធីបង្កើត API Replay Protection Configuration",
  desc: [
    "Generates a replay-protection design: signed timestamp + nonce headers, the server check with an atomic Redis SET NX, and Idempotency-Key handling for unsafe retries, in Node.js or Spring.",
    "បង្កើតការរចនាការពារ replay ៖ header timestamp + nonce ដែលបានចុះហត្ថលេខា ការពិនិត្យម៉ាស៊ីនមេដោយ Redis SET NX អាតូមិក និងការគ្រប់គ្រង Idempotency-Key សម្រាប់ការ retry ដែលមិនសុវត្ថិភាព ជា Node.js ឬ Spring ។",
  ],
  use: [
    "Use it when a stolen or repeated signed request must not be accepted twice (payments, webhooks).",
    "ប្រើនៅពេលសំណើដែលបានចុះហត្ថលេខាត្រូវបានលួច ឬធ្វើម្តងទៀត មិនត្រូវទទួលយកពីរដងទេ (ការទូទាត់ webhook)។",
  ],
  kind: "generator",
  options: [
    S("mode", ["both", "nonce", "idempotency"], "both", "Which protection to generate.", "ការការពារណាដែលត្រូវបង្កើត។"),
    S("language", ["node", "spring"], "node", "Code language.", "ភាសាកូដ។"),
    N(
      "windowSec",
      300,
      10,
      86400,
      "Accepted timestamp window; nonces are kept for window + skew.",
      "ចន្លោះ timestamp ដែលទទួលយក nonce ត្រូវបានរក្សាសម្រាប់ window + skew ។",
    ),
    N("skewSec", 30, 0, 600, "Future clock skew allowed.", "ភាពខុសគ្នានាឡិកាអនាគតដែលអនុញ្ញាត។"),
    T("nonceHeader", "X-Nonce", "Nonce header name.", "ឈ្មោះ header nonce ។"),
    T("timestampHeader", "X-Timestamp", "Timestamp header name.", "ឈ្មោះ header timestamp ។"),
    T("idempotencyHeader", "Idempotency-Key", "Idempotency header name.", "ឈ្មោះ header idempotency ។"),
    N("idempotencyTtlHours", 24, 1, 720, "How long idempotent results are kept.", "រយៈពេលរក្សាលទ្ធផល idempotent ។"),
  ],
  samples: [
    { options: {} },
    { options: { language: "spring", mode: "nonce", windowSec: 120, skewSec: 10, nonceHeader: "X-Request-Nonce" } },
  ],
  limits: [
    "The replay store must be shared by all instances (Redis, database); an in-memory map only works for one process. Code is a starting point and omits authentication and error handling.",
    "ឃ្លាំងរក្សា replay ត្រូវចែករំលែករវាង instance ទាំងអស់ (Redis ឬមូលដ្ឋានទិន្នន័យ)។ map ក្នុងអង្គចងចាំដំណើរការសម្រាប់ process តែមួយប៉ុណ្ណោះ។ កូដជាចំណុចចាប់ផ្តើម ហើយមិនមាន authentication និងការគ្រប់គ្រងកំហុសទេ។",
  ],
  related: ["api-timestamp-validation-tester", "api-signature-verification-tester", "hmac-api-request-signer"],
  run: fromForm((o) => {
    const win = o.int("windowSec", 300, 10, 86400);
    const skew = o.int("skewSec", 30, 0, 600);
    const hdr = (n: string): string => {
      const v = o.str(n, "") ?? "";
      if (!/^[A-Za-z][A-Za-z0-9-]{0,40}$/.test(v))
        fail("BAD_HEADER", ["Invalid header name `{h}`.", "ឈ្មោះ header `{h}` មិនត្រឹមត្រូវ។"], { h: v.slice(0, 30) });
      return v;
    };
    const nh = hdr("nonceHeader");
    const th = hdr("timestampHeader");
    const ih = hdr("idempotencyHeader");
    const ttl = o.int("idempotencyTtlHours", 24, 1, 720) * 3600;
    const mode = o.choice("mode", ["both", "nonce", "idempotency"] as const, "both");
    const lang = o.choice("language", ["node", "spring"] as const, "node");
    const keep = win + skew;
    const parts: Section[] = [];
    if (mode !== "idempotency")
      parts.push([
        "Client signs",
        bullets([
          `Send ${th}: <epoch seconds> and ${nh}: <random 128-bit value>.`,
          "Include both (and method, path, body hash) in the signed canonical string so they cannot be swapped.",
          "Never reuse a nonce.",
        ]),
      ]);
    if (mode !== "idempotency")
      parts.push(
        lang === "node"
          ? [
              "Server check (Node.js, Redis)",
              `async function rejectReplay(req, res, next) {\n  const ts = Number(req.get(${JSON.stringify(th)}));\n  const nonce = req.get(${JSON.stringify(nh)});\n  const now = Math.floor(Date.now() / 1000);\n  if (!Number.isInteger(ts) || ts < now - ${win} || ts > now + ${skew}) return res.status(401).json({ error: "stale_timestamp" });\n  if (!nonce || !/^[A-Za-z0-9_-]{16,64}$/.test(nonce)) return res.status(401).json({ error: "bad_nonce" });\n  // verify the HMAC signature BEFORE storing the nonce so attackers cannot fill Redis\n  const fresh = await redis.set("nonce:" + req.auth.keyId + ":" + nonce, "1", { NX: true, EX: ${keep} });\n  if (fresh === null) return res.status(409).json({ error: "replayed_request" });\n  next();\n}`,
            ]
          : [
              "Server check (Spring, Redis)",
              `@Component\nclass ReplayFilter extends OncePerRequestFilter {\n    private final StringRedisTemplate redis;\n    ReplayFilter(StringRedisTemplate redis) { this.redis = redis; }\n\n    @Override\n    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws IOException, ServletException {\n        String nonce = req.getHeader(${JSON.stringify(nh)});\n        long ts;\n        try { ts = Long.parseLong(req.getHeader(${JSON.stringify(th)})); } catch (NumberFormatException e) { res.sendError(401); return; }\n        long now = Instant.now().getEpochSecond();\n        if (ts < now - ${win} || ts > now + ${skew} || nonce == null || !nonce.matches("[A-Za-z0-9_-]{16,64}")) { res.sendError(401); return; }\n        // verify the signature first, then store the nonce\n        Boolean fresh = redis.opsForValue().setIfAbsent("nonce:" + nonce, "1", Duration.ofSeconds(${keep}));\n        if (!Boolean.TRUE.equals(fresh)) { res.sendError(409, "replayed_request"); return; }\n        chain.doFilter(req, res);\n    }\n}`,
            ],
      );
    if (mode !== "nonce")
      parts.push([
        "Idempotency-Key (safe retries of POST)",
        `Client: send ${ih}: <uuid v4> on every POST that creates something; reuse the SAME key when retrying.\nServer (pseudo):\n  1. key = hash(userId + ${ih} + method + path)\n  2. SET idem:key "in-progress" NX EX ${ttl}   -> if it already exists:\n       - same request body hash and finished: return the stored response (same status and body)\n       - still in progress: 409 Conflict\n       - different body hash: 422 (key reused with a different payload)\n  3. run the operation, store status + body (+ body hash) under idem:key for ${ttl} s`,
      ]);
    parts.push([
      "Rules",
      bullets([
        `Keep nonces for at least window + skew = ${keep} s (they are stored for exactly that long above).`,
        "Store the nonce only after the signature is valid.",
        "Use one atomic operation (SET NX / INSERT with unique key): check-then-set races allow replays.",
        "Return 401/409 without revealing which check failed in production logs of clients.",
      ]),
    ]);
    return out(report(parts, false), "replay-protection.txt");
  }),
});

// ---------------------------------------------------------------- 21 input validation corpus
const FIELD_TYPES = ["string", "email", "integer", "url", "uuid", "date", "filename", "json"] as const;
type FieldType = (typeof FIELD_TYPES)[number];
interface Payload {
  cat: string;
  value: string | number;
}
function corpus(type: FieldType, len: number, seed: number): Payload[] {
  const p: Payload[] = [];
  const add = (cat: string, ...v: (string | number)[]) => v.forEach((x) => p.push({ cat, value: x }));
  add("empty", "", " ", "\t\n", "null", "undefined", "NaN");
  add(
    "sql-injection",
    "' OR '1'='1",
    "'; DROP TABLE users;--",
    '" OR ""="',
    "1; SELECT pg_sleep(5)",
    "1 UNION SELECT NULL,NULL--",
    "admin'--",
  );
  add("xss", "<script>alert(1)</script>", '"><img src=x onerror=alert(1)>', "javascript:alert(1)", "<svg/onload=alert(1)>", "'-alert(1)-'");
  add("command-injection", "; ls -la", "$(id)", "`id`", "| cat /etc/passwd", "&& whoami");
  add("path-traversal", "../../../etc/passwd", "..\\..\\windows\\win.ini", "%2e%2e%2f%2e%2e%2fetc%2fpasswd", "....//....//etc/passwd");
  add("template-injection", "{{7*7}}", "${7*7}", "#{7*7}", "<%= 7*7 %>", "${jndi:ldap://127.0.0.1/a}");
  add("control-characters", "a\u0000b", "line1\r\nSet-Cookie: x=1", "tab\there", "\u001b[31mred", "\u200bzero-width", "\u202eRTL-override");
  add("unicode", "\ud800", "é (e + combining) = e\u0301", "𝕬𝖉𝖒𝖎𝖓", "ＡＤＭＩＮ", "İstanbul", "😀".repeat(5), "Ａ".repeat(3));
  add("format-string", "%s%s%s%n", "%x%x%x%x", "{0}{1}{2}");
  add("prototype-pollution", "__proto__", "constructor", '{"__proto__":{"admin":true}}');
  const rnd = prng(seed);
  add(
    "length",
    "A".repeat(Math.min(len, 100000)),
    "A".repeat(Math.min(len + 1, 100000)),
    Array.from({ length: Math.min(200, len) }, () => String.fromCharCode(97 + Math.floor(rnd() * 26))).join(""),
  );
  if (type === "integer") {
    add(
      "numeric-boundary",
      0,
      -1,
      2147483647,
      2147483648,
      -2147483649,
      9007199254740993,
      "1e309",
      "0x10",
      "1e3",
      "1.5",
      "00012",
      "+5",
      "١٢٣",
      "9".repeat(40),
    );
  }
  if (type === "email")
    add(
      "email-format",
      "a@b@c.com",
      '"a b"@x.com',
      "a@",
      "@x.com",
      "a@x",
      "a".repeat(65) + "@x.com",
      "a@" + "b".repeat(250) + ".com",
      "a@[127.0.0.1]",
      "a+tag@x.com\nBcc: evil@x.com",
      "user@exаmple.com",
    );
  if (type === "url")
    add(
      "ssrf-url",
      "http://169.254.169.254/latest/meta-data/",
      "http://127.0.0.1:22",
      "http://[::1]/",
      "http://0x7f.1/",
      "http://2130706433/",
      "file:///etc/passwd",
      "gopher://127.0.0.1:6379/_PING",
      "http://evil.example@good.example/",
      "//evil.example",
      "javascript:alert(1)",
      "http://good.example#@evil.example",
    );
  if (type === "uuid")
    add(
      "uuid-format",
      "00000000-0000-0000-0000-000000000000",
      "not-a-uuid",
      "123e4567-e89b-12d3-a456-42661417400",
      "123E4567-E89B-12D3-A456-426614174000",
      "{123e4567-e89b-12d3-a456-426614174000}",
    );
  if (type === "date")
    add(
      "date-format",
      "2023-02-30",
      "0000-00-00",
      "9999-12-31T23:59:60Z",
      "2023-13-01",
      "1970-01-01T00:00:00+99:99",
      "31/12/2023",
      "-0001-01-01",
    );
  if (type === "filename")
    add(
      "filename",
      "con",
      "NUL",
      "aux.txt",
      "file.php.jpg",
      "file.jpg\u0000.php",
      ".htaccess",
      "a/b",
      "file.",
      " leading",
      "x".repeat(300),
      "~root",
    );
  if (type === "json")
    add(
      "json-structure",
      "{",
      '{"a":',
      "[".repeat(200) + "]".repeat(200),
      '{"a":1,"a":2}',
      '{"a":NaN}',
      "[" + "1,".repeat(1000) + "1]",
      '{"__proto__":{"x":1}}',
    );
  return p;
}
interface Rules {
  type?: string;
  minLength?: number;
  maxLength?: number;
  enum?: unknown[];
  minimum?: number;
  maximum?: number;
}
function accepts(type: FieldType, rules: Rules, v: string | number): boolean {
  const s = String(v);
  if (rules.enum && !rules.enum.map(String).includes(s)) return false;
  if (rules.minLength !== undefined && s.length < rules.minLength) return false;
  if (rules.maxLength !== undefined && s.length > rules.maxLength) return false;
  const num = typeof v === "number" ? v : /^[+-]?\d+(\.\d+)?$/.test(s.trim()) ? Number(s) : NaN;
  if (rules.type === "integer" || type === "integer") {
    if (!(typeof v === "number" ? Number.isSafeInteger(v) : /^-?\d{1,15}$/.test(s))) return false;
  }
  if (rules.minimum !== undefined && !(num >= rules.minimum)) return false;
  if (rules.maximum !== undefined && !(num <= rules.maximum)) return false;
  if (type === "email" && !/^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(\.[A-Za-z0-9-]{1,63})+$/.test(s)) return false;
  if (type === "uuid" && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s)) return false;
  if (type === "date" && !(/^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + "T00:00:00Z").toISOString().startsWith(s))) return false;
  if (type === "url") {
    try {
      const u = new URL(s);
      if (!/^https?:$/.test(u.protocol) || u.username || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[::1\])/.test(u.hostname))
        return false;
    } catch {
      return false;
    }
  }
  if (type === "filename" && !/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(s)) return false;
  if (type === "json") {
    try {
      JSON.parse(s);
    } catch {
      return false;
    }
  }
  return true;
}
const validationTester = sens({
  nameKh: "កម្មវិធីសាកល្បង API Input Validation",
  desc: [
    "Generates a corpus of hostile values for a field type (SQL/XSS/command/path injection, control and Unicode tricks, boundaries, SSRF URLs) and shows which ones your stated validation rules would let through. Local only.",
    "បង្កើតបណ្តុំតម្លៃអាក្រក់សម្រាប់ប្រភេទ field (SQL/XSS/command/path injection ល្បិច control និង Unicode ព្រំដែន URL SSRF) ហើយបង្ហាញថាតម្លៃណាដែលច្បាប់ validation របស់អ្នកអនុញ្ញាត។ ក្នុងម៉ាស៊ីនតែប៉ុណ្ណោះ។",
  ],
  use: [
    "Use it to build a negative test list for an input and to see which hostile values slip past your length, range or format rules.",
    "ប្រើដើម្បីបង្កើតបញ្ជីសាកល្បងអវិជ្ជមានសម្រាប់ input ហើយមើលតម្លៃអាក្រក់ណាដែលរួចពីច្បាប់ប្រវែង ជួរ ឬទម្រង់របស់អ្នក។",
  ],
  kind: "generator",
  options: [
    {
      name: "input",
      type: "textarea",
      required: false,
      desc: [
        'Optional validation rules as JSON, e.g. {"maxLength":50,"minimum":0,"enum":[...]}.',
        'ច្បាប់ validation ជាជម្រើសជា JSON ឧ. {"maxLength":50,"minimum":0,"enum":[...]}។',
      ],
    },
    S("fieldType", FIELD_TYPES, "string", "Type of the field to attack.", "ប្រភេទ field ដែលត្រូវវាយប្រហារ។"),
    N("length", 256, 1, 100000, "Length used for the long-value payloads.", "ប្រវែងសម្រាប់តម្លៃវែង។"),
    N("seed", 1, 0, 1000000, "Seed of the random payloads.", "seed នៃតម្លៃចៃដន្យ។"),
    S("format", ["text", "json"], "text", "Output format.", "ទម្រង់លទ្ធផល។"),
  ],
  samples: [
    { options: { fieldType: "string", length: 64 } },
    { input: '{"maxLength": 20, "minimum": 0}', options: { fieldType: "integer", format: "json", length: 32 } },
  ],
  limits: [
    "Values are only generated and tested against the simple rules you give (length, range, enum, built-in type format); nothing is sent anywhere. Passing a rule does not mean the value is safe: output encoding and parameterised queries still decide.",
    "តម្លៃត្រូវបានបង្កើត និងសាកល្បងធៀបនឹងច្បាប់សាមញ្ញដែលអ្នកផ្តល់ប៉ុណ្ណោះ (ប្រវែង ជួរ enum ទម្រង់ប្រភេទ) គ្មានអ្វីត្រូវបានផ្ញើទៅកន្លែងណាទេ។ ការឆ្លងច្បាប់មិនមានន័យថាតម្លៃមានសុវត្ថិភាពទេ៖ output encoding និង parameterised query នៅតែសម្រេច។",
  ],
  related: ["api-security-checklist-generator", "owasp-api-security-checklist", "api-error-information-disclosure-checker"],
  run: fromBoth((text, o) => {
    const type = o.choice("fieldType", FIELD_TYPES, "string");
    let rules: Rules = {};
    if (text.trim()) {
      try {
        const v = JSON.parse(text) as unknown;
        if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("not an object");
        const r = v as Record<string, unknown>;
        rules = {
          type: typeof r.type === "string" ? r.type : undefined,
          minLength: typeof r.minLength === "number" ? r.minLength : undefined,
          maxLength: typeof r.maxLength === "number" ? r.maxLength : undefined,
          enum: Array.isArray(r.enum) ? r.enum : undefined,
          minimum: typeof r.minimum === "number" ? r.minimum : undefined,
          maximum: typeof r.maximum === "number" ? r.maximum : undefined,
        };
      } catch (e) {
        fail("BAD_RULES", ["The rules are not a JSON object: {d}", "ច្បាប់មិនមែនជា JSON object ទេ៖ {d}"], {
          d: e instanceof Error ? e.message : "error",
        });
      }
    }
    const items = corpus(type, o.int("length", 256, 1, 100000), o.int("seed", 1, 0, 1_000_000)).map((p, i) => ({
      id: i + 1,
      category: p.cat,
      display: JSON.stringify(p.value).slice(0, 90) + (JSON.stringify(p.value).length > 90 ? ` ... (${String(p.value).length} chars)` : ""),
      accepted: text.trim() ? accepts(type, rules, p.value) : null,
    }));
    const accepted = items.filter((x) => x.accepted);
    if (o.str("format", "text") === "json")
      return out(
        JSON.stringify(
          {
            fieldType: type,
            count: items.length,
            accepted: text.trim() ? accepted.length : null,
            payloads: items.map((x) => ({ id: x.id, category: x.category, value: x.display, accepted: x.accepted })),
          },
          null,
          2,
        ) + "\n",
        "validation-corpus.json",
        "application/json",
      );
    const lines = items.map(
      (x) =>
        `#${String(x.id).padStart(3, "0")} ${x.accepted === null ? "      " : x.accepted ? "PASSES" : "reject"} [${x.category}] ${x.display}`,
    );
    return out(
      report(
        [
          ["Corpus", `${items.length} hostile values for field type ${type}`],
          ["Payloads (shown as JSON strings, never executed)", lines.join("\n")],
          text.trim()
            ? [
                "Rule check",
                `${accepted.length} of ${items.length} hostile values pass your rules${accepted.length ? `:\n${bullets([...new Set(accepted.map((x) => x.category))])}\nPassing values must still be safe through parameterised queries, output encoding and strict parsing.` : ": none."}`,
              ]
            : [
                "Next",
                "Paste validation rules as JSON to see which payloads pass them. Send these values to YOUR OWN test environment only.",
              ],
        ],
        false,
      ),
      "validation-corpus.txt",
      "text/plain",
      { count: items.length },
    );
  }),
});

// ---------------------------------------------------------------- 22 error information disclosure
const disclosureChecker = sens({
  nameKh: "កម្មវិធីពិនិត្យ API Error Information Disclosure",
  desc: [
    "Scans a pasted error response for leaked internals: stack traces (Java, Python, Node, .NET, PHP), SQL errors, file paths, internal IPs, connection strings, debug pages and version banners.",
    "ស្កេនការឆ្លើយតបកំហុសដែលបិទភ្ជាប់រកព័ត៌មានខាងក្នុងដែលលេចធ្លាយ៖ stack trace (Java, Python, Node, .NET, PHP) កំហុស SQL ផ្លូវឯកសារ IP ខាងក្នុង connection string ទំព័រ debug និង banner កំណែ។",
  ],
  use: [
    "Use it on 4xx/5xx bodies to make sure attackers learn nothing about your stack, database or file layout.",
    "ប្រើលើ body 4xx/5xx ដើម្បីប្រាកដថាអ្នកវាយប្រហារមិនដឹងអ្វីអំពី stack មូលដ្ឋានទិន្នន័យ ឬរចនាសម្ព័ន្ធឯកសាររបស់អ្នក។",
  ],
  kind: "analyzer",
  options: [
    { name: "input", type: "textarea", required: true, desc: ["The error response (headers and body).", "ការឆ្លើយតបកំហុស (header និង body)។"] },
  ],
  samples: [
    {
      input:
        'HTTP/1.1 500 Internal Server Error\nServer: Apache/2.4.41 (Ubuntu)\nX-Powered-By: PHP/7.4.3\n\n{"error":"java.lang.NullPointerException","trace":"at com.shop.OrderService.find(OrderService.java:42)\\n at org.springframework.web.servlet.FrameworkServlet.service(FrameworkServlet.java:883)","path":"/var/www/app/src/OrderService.java"}',
    },
    { input: '{"error":"invalid_request","message":"Order not found","requestId":"b2c1f0"}' },
  ],
  limits: [
    "Pattern based: it finds well-known leak shapes. A clean result does not prove the API is safe; also test with malformed input and unusual methods.",
    "ផ្អែកលើលំនាំ៖ រកឃើញរូបរាងលេចធ្លាយដែលស្គាល់។ លទ្ធផលស្អាតមិនបញ្ជាក់ថា API មានសុវត្ថិភាពទេ ត្រូវសាកល្បងជាមួយ input ខូច និង method ចម្លែកផងដែរ។",
  ],
  related: ["api-security-header-checker", "api-sensitive-response-detector", "api-secret-masking-tool"],
  run: fromBoth((text) => {
    const f: Finding[] = [];
    const body = text.slice(0, 1_000_000);
    for (const d of DISCLOSURE) {
      const re = new RegExp(d.re.source, d.re.flags);
      const m = re.exec(body);
      if (!m) continue;
      const count = body.match(new RegExp(d.re.source, d.re.flags))?.length ?? 1;
      const line = body.slice(0, m.index).split("\n").length;
      f.push({
        severity: d.severity,
        id: d.id.toUpperCase(),
        title: `${d.label}: ${count} occurrence(s), first at line ${line}: "${m[0].replace(/\s+/g, " ").slice(0, 70)}"`,
        fix: "Return a generic message and a correlation id; log the details server-side only.",
      });
    }
    for (const m of body.matchAll(/^(Server|X-Powered-By|X-AspNet-Version|X-AspNetMvc-Version):\s*(.+)$/gim))
      f.push({
        severity: "low",
        id: "BANNER",
        title: `${m[1]} header reveals "${m[2].trim().slice(0, 50)}".`,
        fix: "Remove or genericise it.",
      });
    try {
      const j = JSON.parse(body.slice(body.indexOf("{") >= 0 ? body.indexOf("{") : 0)) as unknown;
      const keys: string[] = [];
      const walk = (v: unknown, d = 0): void => {
        if (d > 8 || !v || typeof v !== "object") return;
        for (const [k, x] of Object.entries(v)) {
          if (/^(stack|stacktrace|trace|exception|sql|query|debug|cause|file|line)$/i.test(k)) keys.push(k);
          walk(x, d + 1);
        }
      };
      walk(j);
      if (keys.length)
        f.push({
          severity: "medium",
          id: "VERBOSE-JSON",
          title: `The JSON error contains diagnostic field(s): ${[...new Set(keys)].join(", ")}.`,
          fix: "Keep only code, message and requestId in production errors.",
        });
    } catch {
      /* body is not JSON */
    }
    if (!f.length) f.push({ severity: "pass", id: "NO-LEAK", title: "No information disclosure pattern found." });
    return out(report(scoreSections(f)), "error-disclosure.txt");
  }),
});

// ---------------------------------------------------------------- 23 checklist generator
interface Item {
  group: string;
  text: string;
  when?: string;
}
const CHECKLIST: Item[] = [
  { group: "Transport", text: "HTTPS only, TLS 1.2+ (1.3 preferred), HTTP redirects with HSTS (max-age >= 1 year)." },
  {
    group: "Transport",
    text: "Certificates monitored for expiry; internal service traffic uses TLS (mTLS for service-to-service).",
    when: "internal",
  },
  {
    group: "Authentication",
    text: "Use a standard (OAuth 2.0 / OIDC) instead of home-made tokens; short-lived access tokens, rotated refresh tokens.",
    when: "auth",
  },
  {
    group: "Authentication",
    text: "Rate-limit and lock out credential endpoints (login, token, password reset); no credentials or tokens in URLs.",
    when: "auth",
  },
  { group: "Authentication", text: "JWTs: allow-list the algorithm, validate iss, aud, exp; never accept alg none.", when: "auth" },
  { group: "Authentication", text: "API keys are random, hashed at rest, rotatable and scoped; never logged.", when: "apikeys" },
  { group: "Authorization", text: "Check object-level access on EVERY request that takes an id (BOLA); deny by default.", when: "auth" },
  { group: "Authorization", text: "Check function-level access for admin and write operations; scopes/roles per endpoint.", when: "auth" },
  {
    group: "Authorization",
    text: "Enforce tenant isolation in every query (tenant id from the token, not the request).",
    when: "multitenant",
  },
  {
    group: "Input",
    text: "Validate type, length, range and format of every field with an allow-list schema; reject unknown fields (mass assignment).",
  },
  { group: "Input", text: "Use parameterised queries / ORMs; never build SQL, shell or NoSQL queries from strings." },
  { group: "Input", text: "Limit body size, nesting depth, array length and page size; set request timeouts." },
  {
    group: "Input",
    text: "Uploads: allow-list type by content, cap size, random server-side names, store outside the web root, scan for malware.",
    when: "uploads",
  },
  {
    group: "Input",
    text: "Block SSRF: allow-list outbound hosts, resolve and re-check IPs, deny link-local/metadata ranges.",
    when: "outbound",
  },
  { group: "Output", text: "Return only the fields the client needs (no excessive data exposure); mask personal data.", when: "pii" },
  { group: "Output", text: "Generic error messages with a correlation id; no stack traces, SQL or paths." },
  { group: "Output", text: "Security headers: nosniff, no-store for private data, CSP default-src 'none' for JSON." },
  {
    group: "Abuse protection",
    text: "Rate limiting and quotas per client; 429 with Retry-After; cost limits on expensive queries.",
    when: "public",
  },
  { group: "Abuse protection", text: "Protect sensitive business flows (checkout, signup, voucher) against automation.", when: "business" },
  {
    group: "Abuse protection",
    text: "GraphQL: depth/complexity limits, disable introspection in production, batching limits.",
    when: "graphql",
  },
  {
    group: "Payments",
    text: "Idempotency keys for payment creation; verify webhook signatures; amounts computed server-side.",
    when: "payments",
  },
  {
    group: "Webhooks",
    text: "Verify signatures on the raw body with a constant-time compare; reject stale timestamps; dedupe event ids.",
    when: "webhooks",
  },
  { group: "Third parties", text: "Validate responses of upstream APIs like user input; timeouts; pin or verify TLS.", when: "outbound" },
  { group: "Operations", text: "Inventory every API and version; retire old versions and debug endpoints; no test hosts in production." },
  { group: "Operations", text: "Centralised logging of auth failures and authorization denials without secrets; alerting on spikes." },
  { group: "Operations", text: "Secrets in a manager, not in code or images; rotate on a schedule and after any leak." },
  {
    group: "Operations",
    text: "Dependency and container scanning in CI; patch policy; security tests (authz tests with two users) in the pipeline.",
  },
  { group: "Configuration", text: "CORS: exact origins, never `*` with credentials; disable unused HTTP methods; no directory listing." },
];
const FEATURES = [
  "auth",
  "apikeys",
  "uploads",
  "pii",
  "public",
  "payments",
  "webhooks",
  "multitenant",
  "graphql",
  "outbound",
  "business",
  "internal",
] as const;
const checklistGenerator = sens({
  nameKh: "កម្មវិធីបង្កើត API Security Checklist",
  desc: [
    "Builds a tailored API security checklist from the features your API has (authentication, uploads, payments, webhooks, multi-tenancy, GraphQL ...), grouped and ready to paste into an issue.",
    "បង្កើតបញ្ជីត្រួតពិនិត្យសុវត្ថិភាព API តាមលក្ខណៈពិសេសរបស់ API អ្នក (authentication, uploads, payments, webhooks, multi-tenancy, GraphQL ...) ដែលបានដាក់ជាក្រុម ហើយត្រៀមបិទភ្ជាប់ក្នុង issue ។",
  ],
  use: [
    "Use it at design review or before launch so that nothing obvious is forgotten.",
    "ប្រើក្នុងការពិនិត្យការរចនា ឬមុនចាប់ផ្តើម ដើម្បីកុំឱ្យភ្លេចអ្វីដែលច្បាស់។",
  ],
  kind: "generator",
  options: [
    S("format", ["markdown", "text"], "markdown", "Output format.", "ទម្រង់លទ្ធផល។"),
    B("auth", true, "The API authenticates users or clients.", "API ផ្ទៀងផ្ទាត់អ្នកប្រើ ឬ client ។"),
    B("apikeys", false, "Clients use API keys.", "client ប្រើ API key ។"),
    B("uploads", false, "Accepts file uploads.", "ទទួលការ upload ឯកសារ។"),
    B("pii", true, "Returns personal data.", "ត្រឡប់ទិន្នន័យផ្ទាល់ខ្លួន។"),
    B("public", true, "Reachable from the public internet.", "អាចចូលដល់ពីអ៊ីនធឺណិតសាធារណៈ។"),
    B("payments", false, "Handles payments.", "គ្រប់គ្រងការទូទាត់។"),
    B("webhooks", false, "Sends or receives webhooks.", "ផ្ញើ ឬទទួល webhook ។"),
    B("multitenant", false, "Serves several tenants / customers.", "បម្រើ tenant / អតិថិជនច្រើន។"),
    B("graphql", false, "Exposes GraphQL.", "បើក GraphQL ។"),
    B("outbound", false, "Calls other URLs or services on behalf of users.", "ហៅ URL ឬសេវាផ្សេងជំនួសអ្នកប្រើ។"),
    B("business", false, "Has sensitive business flows (checkout, signup, vouchers).", "មានលំហូរអាជីវកម្មរសើប (checkout, signup, voucher)។"),
    B("internal", false, "Part of a service mesh / internal services.", "ជាផ្នែកនៃ service mesh / សេវាខាងក្នុង។"),
  ],
  samples: [
    { options: {} },
    {
      options: {
        format: "text",
        uploads: true,
        payments: true,
        webhooks: true,
        multitenant: true,
        graphql: true,
        apikeys: true,
        outbound: true,
      },
    },
  ],
  limits: [
    "A generic starting list, not a compliance audit. Add items for your regulations (PCI DSS, GDPR, HIPAA).",
    "បញ្ជីចាប់ផ្តើមទូទៅ មិនមែនការសវនកម្មតាមបទប្បញ្ញត្តិទេ។ បន្ថែមធាតុតាមបទប្បញ្ញត្តិរបស់អ្នក (PCI DSS, GDPR, HIPAA)។",
  ],
  related: ["owasp-api-security-checklist", "api-input-validation-tester", "api-gateway-security-configuration-generator"],
  run: fromForm((o) => {
    const active = new Set(FEATURES.filter((f) => o.bool(f, ["auth", "pii", "public"].includes(f))));
    const items = CHECKLIST.filter((i) => !i.when || active.has(i.when as (typeof FEATURES)[number]));
    const groups = [...new Set(items.map((i) => i.group))];
    const md = o.str("format", "markdown") === "markdown";
    const text = groups
      .map(
        (g) =>
          `${md ? "## " : ""}${g}\n${items
            .filter((i) => i.group === g)
            .map((i) => `${md ? "- [ ] " : "[ ] "}${i.text}`)
            .join("\n")}`,
      )
      .join("\n\n");
    return out(
      `${md ? "# API security checklist\n\n" : ""}${text}\n`,
      md ? "api-security-checklist.md" : "api-security-checklist.txt",
      md ? "text/markdown" : "text/plain",
      { items: items.length },
    );
  }),
});

// ---------------------------------------------------------------- 24 OWASP API Top 10 2023
export const OWASP_2023: { id: string; title: string; summary: string; checks: string[] }[] = [
  {
    id: "API1:2023",
    title: "Broken Object Level Authorization",
    summary:
      "APIs expose endpoints that take an object id; without a per-object check an attacker swaps ids to read or change other users' data.",
    checks: [
      "Check that the caller owns or may access the object in every handler.",
      "Use unpredictable ids (UUIDv4) as defence in depth, not as the control.",
      "Write tests that call each endpoint with another user's id.",
    ],
  },
  {
    id: "API2:2023",
    title: "Broken Authentication",
    summary:
      "Weak or wrongly implemented authentication (credential stuffing, weak tokens, missing expiry) lets attackers assume other identities.",
    checks: [
      "Rate-limit and monitor login, token and reset endpoints; support MFA.",
      "Validate JWT signature, algorithm, iss, aud and exp; short-lived tokens.",
      "Never accept credentials in URLs; protect password reset flows.",
    ],
  },
  {
    id: "API3:2023",
    title: "Broken Object Property Level Authorization",
    summary: "Combines excessive data exposure and mass assignment: users read or write object properties they must not.",
    checks: [
      "Return explicit response DTOs, never whole entities.",
      "Allow-list writable fields; reject unknown properties.",
      "Check property-level permissions (for example role, isAdmin, price).",
    ],
  },
  {
    id: "API4:2023",
    title: "Unrestricted Resource Consumption",
    summary: "Requests consume CPU, memory, bandwidth or paid services without limits, enabling denial of service and cost abuse.",
    checks: [
      "Rate limits, quotas, timeouts, payload and page-size caps.",
      "Limit expensive operations (batching, GraphQL depth, file processing).",
      "Budget alerts for third-party paid services (SMS, e-mail).",
    ],
  },
  {
    id: "API5:2023",
    title: "Broken Function Level Authorization",
    summary: "Complex access policies hide administrative functions behind guessable paths and methods that regular users can call.",
    checks: [
      "Deny by default; require explicit roles for admin functions.",
      "Review every method on every path (PUT/DELETE on read endpoints).",
      "Separate admin APIs from public APIs.",
    ],
  },
  {
    id: "API6:2023",
    title: "Unrestricted Access to Sensitive Business Flows",
    summary: "Legitimate flows (purchase, booking, comments) are abused at scale by automation, harming the business.",
    checks: [
      "Identify flows with business value and cap their volume per user/device.",
      "Add friction (CAPTCHA, step-up, delays) where abuse is likely.",
      "Detect and block automated usage patterns.",
    ],
  },
  {
    id: "API7:2023",
    title: "Server Side Request Forgery",
    summary: "The API fetches a user-supplied URL without validation, letting attackers reach internal services and cloud metadata.",
    checks: [
      "Allow-list schemes, hosts and ports; resolve DNS and block private ranges.",
      "Disable redirects or re-validate each hop.",
      "Isolate fetchers in a network segment without internal access.",
    ],
  },
  {
    id: "API8:2023",
    title: "Security Misconfiguration",
    summary: "Missing hardening, permissive CORS, verbose errors, unpatched systems or default settings across the stack.",
    checks: [
      "Repeatable hardening and patching; remove default accounts and debug features.",
      "Strict CORS, security headers, TLS everywhere.",
      "Generic error messages; review configuration in CI.",
    ],
  },
  {
    id: "API9:2023",
    title: "Improper Inventory Management",
    summary: "Old API versions, forgotten hosts and undocumented endpoints stay exposed with weaker protection.",
    checks: [
      "Keep an inventory of hosts, versions, environments and data flows.",
      "Retire deprecated versions; keep non-production data out of test hosts.",
      "Generate and review OpenAPI documentation automatically.",
    ],
  },
  {
    id: "API10:2023",
    title: "Unsafe Consumption of APIs",
    summary: "Developers trust data from third-party APIs more than user input, so a compromised upstream attacks your service.",
    checks: [
      "Validate and sanitise upstream responses like any untrusted input.",
      "Use TLS, timeouts and size limits; do not follow redirects blindly.",
      "Limit what upstream data may influence (queries, files, URLs).",
    ],
  },
];
const owaspTool = sens({
  nameKh: "បញ្ជីត្រួតពិនិត្យ OWASP API Security Top 10",
  desc: [
    "The OWASP API Security Top 10 (2023) with API1 to API10, a short explanation and a ready checklist for each risk, filterable and exportable.",
    "OWASP API Security Top 10 (2023) ពី API1 ដល់ API10 ជាមួយការពន្យល់ខ្លី និងបញ្ជីត្រួតពិនិត្យសម្រាប់ហានិភ័យនីមួយៗ ដែលអាចត្រងនិងនាំចេញបាន។",
  ],
  use: [
    "Use it as the review template of a security assessment or pull-request checklist.",
    "ប្រើជាគំរូពិនិត្យនៃការវាយតម្លៃសុវត្ថិភាព ឬបញ្ជីត្រួតពិនិត្យ pull request ។",
  ],
  kind: "reference",
  options: [
    S("risk", ["all", ...OWASP_2023.map((r) => r.id.slice(0, 4))], "all", "Show one risk or all ten.", "បង្ហាញហានិភ័យមួយ ឬទាំងដប់។"),
    S("format", ["markdown", "text", "json"], "markdown", "Output format.", "ទម្រង់លទ្ធផល។"),
  ],
  samples: [{ options: {} }, { options: { risk: "API7", format: "json" } }],
  limits: [
    "A summary of the 2023 edition of the OWASP project (owasp.org/API-Security); read the official text for examples and scenarios.",
    "សេចក្តីសង្ខេបនៃកំណែ 2023 របស់គម្រោង OWASP (owasp.org/API-Security)។ សូមអានអត្ថបទផ្លូវការសម្រាប់ឧទាហរណ៍និងសេណារីយ៉ូ។",
  ],
  related: ["api-security-checklist-generator", "api-authorization-configuration-checker", "api-input-validation-tester"],
  links: [
    {
      label: ["OWASP API Security Top 10 2023", "OWASP API Security Top 10 2023"],
      url: "https://owasp.org/API-Security/editions/2023/en/0x11-t10/",
    },
  ],
  run: fromForm((o) => {
    const sel = o.str("risk", "all") ?? "all";
    const list = OWASP_2023.filter((r) => sel === "all" || r.id.startsWith(sel + ":"));
    const f = o.str("format", "markdown") ?? "markdown";
    if (f === "json") return out(JSON.stringify(list, null, 2) + "\n", "owasp-api-top10-2023.json", "application/json");
    const md = f === "markdown";
    const text = list
      .map((r) => `${md ? "## " : ""}${r.id} ${r.title}\n${r.summary}\n${r.checks.map((c) => `${md ? "- [ ] " : "[ ] "}${c}`).join("\n")}`)
      .join("\n\n");
    return out(
      `${md ? "# OWASP API Security Top 10 (2023)\n\n" : ""}${text}\n`,
      md ? "owasp-api-top10-2023.md" : "owasp-api-top10-2023.txt",
      md ? "text/markdown" : "text/plain",
      { risks: list.length },
    );
  }),
});

// ---------------------------------------------------------------- 25 gateway security config
const GATEWAYS = ["kong", "apisix", "traefik", "nginx", "spring-cloud-gateway"] as const;
const CIDR = /^(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?$|^[0-9a-fA-F:]+(?:\/\d{1,3})?$/;
const gatewayGenerator = sens({
  nameKh: "កម្មវិធីបង្កើត API Gateway Security Configuration",
  desc: [
    "Generates a hardened gateway configuration for Kong, APISIX, Traefik, Nginx or Spring Cloud Gateway: JWT, rate limit, CORS, IP allow-list, body size limit and security headers.",
    "បង្កើតការកំណត់ gateway ដែលរឹងមាំសម្រាប់ Kong, APISIX, Traefik, Nginx ឬ Spring Cloud Gateway ៖ JWT, rate limit, CORS, IP allow-list ដែនកំណត់ទំហំ body និង security header ។",
  ],
  use: [
    "Use it to put authentication, throttling and basic hardening in front of an upstream service in one step.",
    "ប្រើដើម្បីដាក់ authentication, throttling និងការពង្រឹងមូលដ្ឋាននៅមុខសេវា upstream ក្នុងជំហានតែមួយ។",
  ],
  kind: "generator",
  options: [
    S("gateway", GATEWAYS, "kong", "Gateway to generate for.", "gateway ដែលត្រូវបង្កើត។"),
    T("host", "api.example.com", "Public host name.", "ឈ្មោះម៉ាស៊ីនសាធារណៈ។"),
    T("upstream", "http://orders:8080", "Upstream service URL.", "URL នៃសេវា upstream ។"),
    T("path", "/v1", "Public path prefix.", "បុព្វបទផ្លូវសាធារណៈ។"),
    B("jwt", true, "Require a JWT (authentication).", "តម្រូវ JWT (authentication)។"),
    T("issuer", "https://auth.example.com", "JWT issuer (used by Spring and documentation).", "issuer នៃ JWT (ប្រើដោយ Spring និងឯកសារ)។"),
    N("rateLimitPerMinute", 100, 0, 1000000, "Requests per minute per client (0 disables).", "សំណើក្នុងមួយនាទីក្នុងមួយ client (0 បិទ)។"),
    T(
      "corsOrigins",
      "https://app.example.com",
      "Allowed CORS origins, comma separated (empty disables CORS).",
      "origin CORS ដែលអនុញ្ញាត បំបែកដោយក្បៀស (ទទេបិទ CORS)។",
    ),
    T("allowCidrs", "", "IP allow-list, comma separated CIDRs (empty allows all).", "IP allow-list CIDR បំបែកដោយក្បៀស (ទទេអនុញ្ញាតទាំងអស់)។"),
    N("maxBodyMb", 1, 1, 1024, "Maximum request body size in MB.", "ទំហំ body សំណើអតិបរមា គិតជា MB ។"),
  ],
  samples: [
    { options: { gateway: "kong" } },
    {
      options: {
        gateway: "spring-cloud-gateway",
        host: "api.shop.example",
        upstream: "http://orders:8080",
        allowCidrs: "10.0.0.0/8, 192.168.1.0/24",
        rateLimitPerMinute: 60,
        maxBodyMb: 5,
      },
    },
  ],
  limits: [
    "A hardened starting point: Kong's open-source jwt plugin needs consumers and keys, Spring's rate limiter needs Redis, Traefik JWT needs a forward-auth service. Review plugin versions before deploying.",
    "ចំណុចចាប់ផ្តើមដែលរឹងមាំ៖ plugin jwt ប្រភពបើកចំហរបស់ Kong ត្រូវការ consumer និង key, rate limiter របស់ Spring ត្រូវការ Redis, Traefik JWT ត្រូវការសេវា forward-auth ។ ពិនិត្យកំណែ plugin មុនដាក់ដំណើរការ។",
  ],
  related: ["api-rate-limit-configuration-generator", "api-cors-configuration-generator", "mutual-tls-configuration-generator"],
  run: fromForm((o) => {
    const gw = o.choice("gateway", GATEWAYS, "kong");
    const host = o.str("host", "") ?? "";
    if (!/^[A-Za-z0-9.-]{1,253}$/.test(host)) fail("BAD_HOST", ["Invalid host name.", "ឈ្មោះម៉ាស៊ីនមិនត្រឹមត្រូវ។"]);
    const upstream = o.str("upstream", "") ?? "";
    let up: URL;
    try {
      up = new URL(upstream);
      if (!/^https?:$/.test(up.protocol)) throw new Error("scheme");
    } catch {
      return fail("BAD_UPSTREAM", ["The upstream must be an http(s) URL.", "upstream ត្រូវតែជា URL http(s) ។"]);
    }
    const path = o.str("path", "/") ?? "/";
    if (!/^\/[A-Za-z0-9/_.-]{0,100}$/.test(path)) fail("BAD_PATH", ["The path prefix must look like /v1.", "បុព្វបទផ្លូវត្រូវមានទម្រង់ដូច /v1 ។"]);
    const origins = (o.str("corsOrigins", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const x of origins)
      if (!/^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/.test(x))
        fail(
          "BAD_ORIGIN",
          ["Invalid origin `{x}` (a `*` wildcard is not generated).", "origin `{x}` មិនត្រឹមត្រូវ (មិនបង្កើត wildcard `*` ទេ)។"],
          { x: x.slice(0, 50) },
        );
    const cidrs = (o.str("allowCidrs", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const c of cidrs) if (!CIDR.test(c)) fail("BAD_CIDR", ["Invalid CIDR `{c}`.", "CIDR `{c}` មិនត្រឹមត្រូវ។"], { c });
    const rl = o.int("rateLimitPerMinute", 100, 0, 1_000_000);
    const jwt = o.bool("jwt", true);
    const mb = o.int("maxBodyMb", 1, 1, 1024);
    const issuer = o.str("issuer", "") ?? "";
    if (jwt && issuer) parseIssuer(issuer);
    const y = (s: string): string => JSON.stringify(s);
    const hdrs = [
      "X-Content-Type-Options: nosniff",
      "Referrer-Policy: no-referrer",
      "Cache-Control: no-store",
      "Content-Security-Policy: default-src 'none'; frame-ancestors 'none'",
      "Strict-Transport-Security: max-age=63072000; includeSubDomains",
    ];
    let cfg = "";
    if (gw === "kong") {
      cfg = `_format_version: "3.0"\nservices:\n  - name: api\n    url: ${y(upstream)}\n    routes:\n      - name: api-route\n        hosts: [${y(host)}]\n        paths: [${y(path)}]\n        protocols: [https]\n    plugins:\n${jwt ? "      - name: jwt\n        config:\n          claims_to_verify: [exp]\n" : ""}${rl ? `      - name: rate-limiting\n        config:\n          minute: ${rl}\n          policy: local\n          limit_by: ip\n` : ""}${origins.length ? `      - name: cors\n        config:\n          origins: [${origins.map(y).join(", ")}]\n          methods: [GET, POST, PUT, PATCH, DELETE, OPTIONS]\n          headers: [Authorization, Content-Type]\n          credentials: false\n          max_age: 600\n` : ""}${cidrs.length ? `      - name: ip-restriction\n        config:\n          allow: [${cidrs.map(y).join(", ")}]\n` : ""}      - name: request-size-limiting\n        config:\n          allowed_payload_size: ${mb}\n          size_unit: megabytes\n      - name: response-transformer\n        config:\n          add:\n            headers: [${hdrs.map((h) => y(h.replace(": ", ":"))).join(", ")}]\n${jwt ? "consumers:\n  - username: client-a\njwt_secrets:\n  - consumer: client-a\n    algorithm: RS256\n    rsa_public_key: <PEM public key placeholder>\n    key: <issuer claim value>\n" : ""}`;
    } else if (gw === "apisix") {
      cfg = `routes:\n  - id: api\n    uri: ${y(path + "/*")}\n    host: ${y(host)}\n    upstream:\n      type: roundrobin\n      scheme: ${up.protocol.replace(":", "")}\n      nodes:\n        ${y(up.host + (up.port ? "" : up.protocol === "https:" ? ":443" : ":80"))}: 1\n    plugins:\n${jwt ? "      jwt-auth: {}\n" : ""}${rl ? `      limit-count:\n        count: ${rl}\n        time_window: 60\n        key_type: var\n        key: remote_addr\n        rejected_code: 429\n` : ""}${origins.length ? `      cors:\n        allow_origins: ${y(origins.join(","))}\n        allow_methods: "GET,POST,PUT,PATCH,DELETE,OPTIONS"\n        allow_headers: "Authorization,Content-Type"\n        max_age: 600\n        allow_credential: false\n` : ""}${cidrs.length ? `      ip-restriction:\n        whitelist: [${cidrs.map(y).join(", ")}]\n` : ""}      client-control:\n        max_body_size: ${mb * 1048576}\n      response-rewrite:\n        headers:\n          set:\n${hdrs.map((h) => `            ${h.split(": ")[0]}: ${y(h.split(": ").slice(1).join(": "))}`).join("\n")}\n#END\n`;
    } else if (gw === "traefik") {
      cfg = `http:\n  routers:\n    api:\n      rule: ${y(`Host(\`${host}\`) && PathPrefix(\`${path}\`)`)}\n      entryPoints: [websecure]\n      service: api\n      tls: {}\n      middlewares: [${[jwt ? "jwt-forward-auth" : "", rl ? "rate-limit" : "", cidrs.length ? "ip-allow" : "", "body-limit", "secure-headers"].filter(Boolean).join(", ")}]\n  services:\n    api:\n      loadBalancer:\n        servers:\n          - url: ${y(upstream)}\n  middlewares:\n${jwt ? `    jwt-forward-auth:\n      forwardAuth:\n        address: "http://auth-service:8080/verify" # validates the JWT (issuer ${issuer || "?"})\n        trustForwardHeader: false\n` : ""}${rl ? `    rate-limit:\n      rateLimit:\n        average: ${rl}\n        period: 1m\n        burst: ${Math.max(1, Math.round(rl / 5))}\n` : ""}${cidrs.length ? `    ip-allow:\n      ipAllowList:\n        sourceRange: [${cidrs.map(y).join(", ")}]\n` : ""}    body-limit:\n      buffering:\n        maxRequestBodyBytes: ${mb * 1048576}\n    secure-headers:\n      headers:\n        stsSeconds: 63072000\n        stsIncludeSubdomains: true\n        contentTypeNosniff: true\n        referrerPolicy: "no-referrer"\n        contentSecurityPolicy: "default-src 'none'; frame-ancestors 'none'"\n        customResponseHeaders:\n          Cache-Control: "no-store"\n${origins.length ? `        accessControlAllowOriginList: [${origins.map(y).join(", ")}]\n        accessControlAllowMethods: [GET, POST, PUT, PATCH, DELETE, OPTIONS]\n        accessControlAllowHeaders: [Authorization, Content-Type]\n        accessControlMaxAge: 600\n        addVaryHeader: true\n` : ""}`;
    } else if (gw === "nginx") {
      cfg = `${rl ? `limit_req_zone $binary_remote_addr zone=api:10m rate=${Math.max(1, rl)}r/m;\n` : ""}server {\n    listen 443 ssl;\n    server_name ${host};\n    ssl_protocols TLSv1.2 TLSv1.3;\n    client_max_body_size ${mb}m;\n    server_tokens off;\n${hdrs.map((h) => `    add_header ${h.split(": ")[0]} ${y(h.split(": ").slice(1).join(": "))} always;`).join("\n")}\n\n    location ${path}/ {\n${cidrs.map((c) => `        allow ${c};`).join("\n")}${cidrs.length ? "\n        deny all;\n" : ""}${rl ? `        limit_req zone=api burst=${Math.max(1, Math.round(rl / 5))} nodelay;\n        limit_req_status 429;\n` : ""}${jwt ? `        auth_request /_verify;   # your JWT verification service (issuer ${issuer || "?"})\n` : ""}        proxy_set_header Host $host;\n        proxy_pass ${upstream};\n    }\n${jwt ? '    location = /_verify {\n        internal;\n        proxy_pass http://auth-service:8080/verify;\n        proxy_pass_request_body off;\n        proxy_set_header Content-Length "";\n        proxy_set_header Authorization $http_authorization;\n    }\n' : ""}}\n`;
    } else {
      cfg = `spring:\n  cloud:\n    gateway:\n      default-filters:\n        - SecureHeaders\n        - AddResponseHeader=Cache-Control, no-store\n      routes:\n        - id: api\n          uri: ${upstream}\n          predicates:\n            - Host=${host}\n            - Path=${path}/**${cidrs.length ? `\n            - RemoteAddr=${cidrs.join(",")}` : ""}\n          filters:\n            - RequestSize=${mb * 1048576}${rl ? `\n            - name: RequestRateLimiter\n              args:\n                redis-rate-limiter.replenishRate: ${Math.max(1, Math.round(rl / 60))}\n                redis-rate-limiter.burstCapacity: ${rl}\n                key-resolver: "#{@ipKeyResolver}"` : ""}${origins.length ? `\n      globalcors:\n        cors-configurations:\n          "[/**]":\n            allowedOrigins: [${origins.map(y).join(", ")}]\n            allowedMethods: [GET, POST, PUT, PATCH, DELETE, OPTIONS]\n            allowedHeaders: [Authorization, Content-Type]\n            maxAge: 600` : ""}${jwt ? `\n  security:\n    oauth2:\n      resourceserver:\n        jwt:\n          issuer-uri: ${y(issuer)}` : ""}\n`;
    }
    const notes = [
      "Terminate TLS at the gateway and restrict direct access to the upstream (network policy).",
      "Do not trust X-Forwarded-* headers from the internet: strip them at the edge.",
      ...(gw === "kong"
        ? ["Kong's jwt plugin verifies tokens of consumers you register; for OIDC discovery use the enterprise openid-connect plugin."]
        : []),
      ...(gw === "spring-cloud-gateway" && rl ? ["Define an `ipKeyResolver` bean and add spring-boot-starter-data-redis-reactive."] : []),
    ];
    return out(
      report(
        [
          [`${gw} configuration`, cfg],
          ["Notes", bullets(notes)],
        ],
        false,
      ),
      gw === "nginx" ? "gateway-nginx.conf" : "gateway.yaml",
      "text/plain",
    );
  }),
});
function parseIssuer(s: string): void {
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && !/localhost|127\.0\.0\.1/.test(u.hostname))
      fail("BAD_ISSUER", ["The issuer must be an https URL.", "issuer ត្រូវតែជា URL https ។"]);
  } catch (e) {
    if (e instanceof Error && e.name === "ClientToolError") throw e;
    fail("BAD_ISSUER", ["The issuer is not a URL.", "issuer មិនមែនជា URL ទេ។"]);
  }
}

export const SECURITY_TOOLS_2: ApiToolMap = {
  "api-sensitive-response-detector": responseDetector,
  "api-secret-masking-tool": maskingTool,
  "api-tls-certificate-inspector": tlsInspector,
  "api-https-configuration-checker": httpsChecker,
  "api-request-signing-tester": signingTester,
  "api-signature-verification-tester": verifyTester,
  "api-timestamp-validation-tester": timestampTester,
  "api-replay-protection-configuration-generator": replayGenerator,
  "api-input-validation-tester": validationTester,
  "api-error-information-disclosure-checker": disclosureChecker,
  "api-security-checklist-generator": checklistGenerator,
  "owasp-api-security-checklist": owaspTool,
  "api-gateway-security-configuration-generator": gatewayGenerator,
};
void b64;
void maskSecret;
void hget;
