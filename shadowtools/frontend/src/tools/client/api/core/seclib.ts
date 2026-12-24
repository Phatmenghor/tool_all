/* Shared helpers of the API security tools: pasted-header parsing, scored findings, CORS analysis and secret / PII / error-disclosure detectors. Pure and local. */
import { defineTool, fail, type ApiTool } from "./spec";
import { bullets, maskSecret, type Section } from "./authlib";

export interface HeaderBlock {
  statusLine?: string;
  status?: number;
  headers: [string, string][];
}
/** Parses pasted response/request headers (an optional status or request line first; folded lines are joined). */
export function parseHeaderBlock(text: string): HeaderBlock {
  const lines = text.split(/\r?\n/);
  const out: HeaderBlock = { headers: [] };
  for (const raw of lines) {
    if (!raw.trim()) {
      if (out.headers.length) break;
      continue;
    }
    if (/^[ \t]/.test(raw) && out.headers.length) {
      out.headers[out.headers.length - 1][1] += " " + raw.trim();
      continue;
    }
    const sl = /^HTTP\/[\d.]+\s+(\d{3})/i.exec(raw) ?? /^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+\S+\s+HTTP\/[\d.]+/i.exec(raw);
    if (sl && !out.headers.length && !out.statusLine) {
      out.statusLine = raw.trim();
      if (sl[1]) out.status = Number(sl[1]);
      continue;
    }
    const i = raw.indexOf(":");
    if (i < 1) fail("BAD_HEADER", ["Not a header line: {line}", "មិនមែនជាបន្ទាត់ header ទេ៖ {line}"], { line: raw.slice(0, 60) });
    out.headers.push([raw.slice(0, i).trim(), raw.slice(i + 1).trim()]);
    if (out.headers.length > 500) fail("TOO_LARGE", ["At most 500 headers.", "អតិបរមា 500 header ។"]);
  }
  if (!out.headers.length && !out.statusLine) fail("MISSING_INPUT", ["Paste the response headers first.", "សូមបិទភ្ជាប់ header ឆ្លើយតបជាមុន។"]);
  return out;
}
export const hget = (h: HeaderBlock, name: string): string | undefined =>
  h.headers.find(([n]) => n.toLowerCase() === name.toLowerCase())?.[1];
export const hall = (h: HeaderBlock, name: string): string[] =>
  h.headers.filter(([n]) => n.toLowerCase() === name.toLowerCase()).map(([, v]) => v);

export type Severity = "high" | "medium" | "low" | "info" | "pass";
export interface Finding {
  severity: Severity;
  id: string;
  title: string;
  fix?: string;
}
const WEIGHT: Record<Severity, number> = { high: 25, medium: 12, low: 5, info: 0, pass: 0 };
export const score = (fs: readonly Finding[]): number => Math.max(0, 100 - fs.reduce((a, f) => a + WEIGHT[f.severity], 0));
export const grade = (n: number): string => (n >= 90 ? "A" : n >= 80 ? "B" : n >= 65 ? "C" : n >= 50 ? "D" : "F");
const ORDER: Severity[] = ["high", "medium", "low", "info", "pass"];
export function findingsText(fs: readonly Finding[]): string {
  return [...fs]
    .sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity))
    .map((f) => `[${f.severity.toUpperCase()}] ${f.id}: ${f.title}${f.fix ? `\n    Fix: ${f.fix}` : ""}`)
    .join("\n");
}
export function scoreSections(fs: readonly Finding[]): Section[] {
  const s = score(fs);
  return [
    [
      "Score",
      `${s}/100 (grade ${grade(s)}): ${fs.filter((f) => f.severity === "high").length} high, ${fs.filter((f) => f.severity === "medium").length} medium, ${fs.filter((f) => f.severity === "low").length} low`,
    ],
    ["Findings", findingsText(fs) || "none"],
  ];
}

// ---------------------------------------------------------------- CORS analysis of pasted response headers
export interface CorsIn {
  origin: string;
  method: string;
  requestHeaders: string[];
  credentials: boolean;
  preflight: boolean;
}
export function analyzeCors(h: HeaderBlock, i: CorsIn): { verdict: "allowed" | "blocked"; findings: Finding[]; reasons: string[] } {
  const f: Finding[] = [];
  const reasons: string[] = [];
  const acao = hget(h, "access-control-allow-origin");
  const acac = hget(h, "access-control-allow-credentials");
  const acam = hget(h, "access-control-allow-methods");
  const acah = hget(h, "access-control-allow-headers");
  const maxAge = hget(h, "access-control-max-age");
  const vary = (hget(h, "vary") ?? "").toLowerCase();
  const add = (severity: Severity, id: string, title: string, fix?: string) => f.push({ severity, id, title, fix });
  if (i.preflight && h.status !== undefined && (h.status < 200 || h.status > 299))
    reasons.push(`The preflight answered ${h.status}: it must be a 2xx (usually 200 or 204).`);
  if (acao === undefined) reasons.push("Access-Control-Allow-Origin is missing: the browser blocks the response.");
  else if (acao === "*") {
    if (i.credentials) reasons.push("`*` is not allowed for credentialed requests: name the exact origin.");
    add("info", "CORS-WILDCARD", "Any origin may read this response (`*`).", "Fine for public data; never for authenticated responses.");
  } else if (acao !== i.origin) reasons.push(`Access-Control-Allow-Origin is "${acao}" but the request origin is "${i.origin}".`);
  else if (!/\borigin\b/.test(vary))
    add(
      "medium",
      "CORS-VARY",
      "The origin is reflected but `Vary: Origin` is missing, so caches may serve one origin's answer to another.",
      "Add `Vary: Origin`.",
    );
  if (acao === "null")
    add("high", "CORS-NULL", "Allowing the `null` origin is exploitable (sandboxed iframes, file:// pages).", "Never allow `null`.");
  if (i.credentials) {
    if (acac !== "true") reasons.push("Access-Control-Allow-Credentials: true is missing but the request sends credentials.");
    else if (acao && acao !== "*" && acao === i.origin)
      add("low", "CORS-CREDS", "Credentials are allowed for this origin: make sure it is a trusted first-party origin.");
  } else if (acac === "true" && acao === "*")
    add("high", "CORS-STAR-CREDS", "`*` together with credentials is invalid and browsers reject it.", "List explicit origins.");
  if (i.preflight) {
    const m = i.method.toUpperCase();
    const simple = ["GET", "HEAD", "POST"];
    const allowedM = (acam ?? "")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (!simple.includes(m) && !allowedM.includes(m) && !(allowedM.includes("*") && !i.credentials))
      reasons.push(`Access-Control-Allow-Methods ("${acam ?? ""}") does not include ${m}.`);
    const allowedH = (acah ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    for (const rh of i.requestHeaders) {
      const n = rh.toLowerCase();
      if (["accept", "accept-language", "content-language"].includes(n)) continue;
      if (!allowedH.includes(n) && !(allowedH.includes("*") && !i.credentials && n !== "authorization"))
        reasons.push(
          `Access-Control-Allow-Headers ("${acah ?? ""}") does not include ${rh}${n === "authorization" ? " (the wildcard never covers Authorization)" : ""}.`,
        );
    }
    if (!maxAge)
      add(
        "low",
        "CORS-MAXAGE",
        "No Access-Control-Max-Age: every request repeats the preflight.",
        "Add e.g. `Access-Control-Max-Age: 600` (browsers cap it: Chrome 7200 s, Firefox 86400 s).",
      );
    else if (Number(maxAge) > 86400) add("low", "CORS-MAXAGE-HIGH", `Access-Control-Max-Age ${maxAge} is above what browsers honour.`);
    if (acam && /\b(TRACE|CONNECT)\b/i.test(acam)) add("medium", "CORS-METHODS", "TRACE/CONNECT should never be allowed cross-origin.");
  }
  return { verdict: reasons.length ? "blocked" : "allowed", findings: f, reasons };
}
export const preflightCurl = (url: string, origin: string, method: string, headers: string[]): string =>
  `curl -i -X OPTIONS ${shq1(url)} -H ${shq1(`Origin: ${origin}`)} -H ${shq1(`Access-Control-Request-Method: ${method}`)}${headers.length ? ` -H ${shq1(`Access-Control-Request-Headers: ${headers.join(", ")}`)}` : ""}`;
const shq1 = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;

// ---------------------------------------------------------------- secret / PII detectors
export interface Detector {
  id: string;
  label: string;
  re: RegExp;
  severity: Severity;
  /** Extra validation of the match (Luhn ...). */
  check?: (m: string) => boolean;
}
export function luhn(digits: string): boolean {
  const d = digits.replace(/\D/g, "");
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}
export const DETECTORS: readonly Detector[] = [
  {
    id: "private-key",
    label: "Private key block",
    re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY(?: BLOCK)?-----|$)/g,
    severity: "high",
  },
  { id: "jwt", label: "JSON Web Token", re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]*/g, severity: "high" },
  { id: "aws-access-key", label: "AWS access key id", re: /\b(?:AKIA|ASIA|AGPA|AIDA|AROA)[A-Z0-9]{16}\b/g, severity: "high" },
  {
    id: "aws-secret",
    label: "AWS secret access key",
    re: /(?<=aws_?secret_?access_?key["'\s:=]{1,4})[A-Za-z0-9/+=]{40}\b/gi,
    severity: "high",
  },
  {
    id: "github-token",
    label: "GitHub token",
    re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{50,}\b/g,
    severity: "high",
  },
  { id: "slack-token", label: "Slack token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g, severity: "high" },
  { id: "stripe-key", label: "Stripe secret key", re: /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}\b/g, severity: "high" },
  { id: "google-api-key", label: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/g, severity: "medium" },
  { id: "basic-auth-url", label: "Credentials in a URL", re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:[^\s/@]+@[^\s/]+/gi, severity: "high" },
  { id: "bearer", label: "Bearer / Basic credential", re: /\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{16,}/g, severity: "high" },
  { id: "credit-card", label: "Payment card number (Luhn valid)", re: /\b(?:\d[ -]?){13,19}\b/g, severity: "high", check: luhn },
  {
    id: "iban",
    label: "IBAN",
    re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g,
    severity: "medium",
    check: (m) =>
      /^[A-Z]{2}\d{2}/.test(m) && m.replace(/\s/g, "").length >= 15 && m.replace(/\s/g, "").length <= 34 && /\d/.test(m.slice(4)),
  },
  { id: "ssn", label: "US social security number", re: /\b\d{3}-\d{2}-\d{4}\b/g, severity: "medium" },
  { id: "email", label: "E-mail address", re: /\b[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,255}\.[A-Za-z]{2,}\b/g, severity: "low" },
  {
    id: "kv-secret",
    label: "Secret-looking key/value",
    re: /(?<=\b(?:password|passwd|pwd|secret|api[_-]?key|apikey|access[_-]?token|auth[_-]?token|client[_-]?secret)["']?\s*[:=]\s*["']?)[^\s"',;&]{6,}/gi,
    severity: "high",
  },
];
export interface Hit {
  id: string;
  label: string;
  severity: Severity;
  line: number;
  start: number;
  end: number;
  value: string;
}
/** Finds secrets and PII; the scan is linear per detector and capped, so hostile input cannot hang it. */
export function detect(text: string, only?: readonly string[], cap = 2000): Hit[] {
  const hits: Hit[] = [];
  const lineStarts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") lineStarts.push(i + 1);
  const lineOf = (pos: number): number => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  for (const d of DETECTORS) {
    if (only && !only.includes(d.id)) continue;
    const re = new RegExp(d.re.source, d.re.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) && hits.length < cap) {
      if (m[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      if (d.check && !d.check(m[0])) continue;
      hits.push({
        id: d.id,
        label: d.label,
        severity: d.severity,
        line: lineOf(m.index),
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
      });
    }
  }
  // drop hits fully inside a stronger earlier hit (a JWT inside a Bearer value is reported once)
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: Hit[] = [];
  for (const h of hits) {
    const prev = kept[kept.length - 1];
    if (prev && h.start >= prev.start && h.end <= prev.end) continue;
    kept.push(h);
  }
  return kept;
}
export function maskHit(h: Hit, keepEnd = 4): string {
  if (h.id === "private-key") return "<private key removed>";
  if (h.id === "credit-card") return maskSecret(h.value.replace(/\D/g, ""), 0, 4);
  if (h.id === "email") return h.value.replace(/^(.).*(@.*)$/, "$1***$2");
  return maskSecret(h.value, 0, keepEnd);
}
export function summarizeHits(hits: Hit[]): string {
  if (!hits.length) return "No secrets or personal data patterns found.";
  return hits.map((h) => `line ${h.line}: [${h.severity}] ${h.label}: ${maskHit(h)}`).join("\n");
}

// ---------------------------------------------------------------- error disclosure
export const DISCLOSURE: readonly { id: string; label: string; re: RegExp; severity: Severity }[] = [
  {
    id: "java-stack",
    label: "Java stack trace",
    re: /\bat [\w$.]+\([\w$]+\.java:\d+\)|Exception in thread|\bcaused by: [\w.$]+(?:Exception|Error)/gi,
    severity: "high",
  },
  { id: "python-stack", label: "Python traceback", re: /Traceback \(most recent call last\)|File "[^"]+", line \d+/g, severity: "high" },
  {
    id: "node-stack",
    label: "Node.js stack trace",
    re: /\bat (?:[\w$.<>]+ )?\(?(?:\/|[A-Z]:\\|file:\/\/|node:)[^\s)]+:\d+:\d+\)?/g,
    severity: "high",
  },
  {
    id: "dotnet-stack",
    label: ".NET stack trace",
    re: /\bat [\w.`<>+]+\([^)]*\) in [^\s]+:line \d+|System\.\w+Exception/g,
    severity: "high",
  },
  {
    id: "php-error",
    label: "PHP error",
    re: /\b(?:Fatal error|Warning|Notice|Parse error)<\/b>:|on line <b>\d+<\/b>|Stack trace:\s*#0/g,
    severity: "high",
  },
  {
    id: "sql-error",
    label: "SQL error",
    re: /You have an error in your SQL syntax|SQLSTATE\[\w+\]|ORA-\d{5}|PG::\w+Error|org\.postgresql\.util\.PSQLException|SQLite3?::\w+|near ".*": syntax error|Unclosed quotation mark|MySQLSyntaxErrorException|ERROR:\s+(?:relation|column) ".*" does not exist/gi,
    severity: "high",
  },
  {
    id: "file-path",
    label: "Server file path",
    re: /(?:\/(?:var|usr|home|opt|srv|etc|app|root)\/[\w./-]{3,}|[A-Z]:\\(?:[\w.-]+\\){1,}[\w.-]+)/g,
    severity: "medium",
  },
  {
    id: "internal-ip",
    label: "Internal IP address",
    re: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/g,
    severity: "medium",
  },
  {
    id: "connection-string",
    label: "Connection string",
    re: /\b(?:jdbc:[a-z]+:|mongodb(?:\+srv)?:\/\/|postgres(?:ql)?:\/\/|mysql:\/\/|redis:\/\/|amqp:\/\/)[^\s"'<]+/gi,
    severity: "high",
  },
  {
    id: "debug-flag",
    label: "Debug mode output",
    re: /\b(?:DEBUG\s*=\s*True|Whitelabel Error Page|Werkzeug Debugger|Django Version|APP_DEBUG|laravel\/framework|Stack trace:|X-Debug-Token)\b/g,
    severity: "medium",
  },
  {
    id: "version-banner",
    label: "Software version banner",
    re: /\b(?:Apache|nginx|Tomcat|Jetty|PHP|Express|IIS|OpenSSL|Spring Boot)[/ ]\d+(?:\.\d+)+/gi,
    severity: "low",
  },
];
export const bulletList = bullets;

/** Every tool of the security group handles secrets, headers or request data: always sensitive. */
export const sens = (t: Omit<ApiTool, "sensitive">): ApiTool => defineTool({ ...t, sensitive: true });
