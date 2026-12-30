/* The one code generator of the API Tools: a RequestSpec (core/request.ts) becomes idiomatic, injection-safe code for every supported target.
 * Every user value goes through a per-language string escaper; secrets become placeholders unless `redact` is false.
 * Pure text in, text out: nothing here executes or sends anything. */
import type { ApiCodeLang } from "./spec";
import { fail } from "./spec";
import { getHeader, isSecretHeader, type FormField, type HeaderPair, type RequestBody, type RequestSpec } from "./request";

export interface CodeLang {
  id: string;
  label: string;
  /** File extension without the dot. */
  ext: string;
  /** Syntax tint of the output editor. */
  highlight: ApiCodeLang;
  family: "language" | "framework" | "cli" | "document";
}

export const CODE_LANGS: readonly CodeLang[] = [
  { id: "java", label: "Java (java.net.http.HttpClient)", ext: "java", highlight: "code", family: "language" },
  { id: "spring-restclient", label: "Spring RestClient", ext: "java", highlight: "code", family: "framework" },
  { id: "spring-webclient", label: "Spring WebClient", ext: "java", highlight: "code", family: "framework" },
  { id: "spring-resttemplate", label: "Spring RestTemplate", ext: "java", highlight: "code", family: "framework" },
  { id: "javascript-fetch", label: "JavaScript (fetch)", ext: "mjs", highlight: "code", family: "language" },
  { id: "axios", label: "JavaScript (Axios)", ext: "mjs", highlight: "code", family: "framework" },
  { id: "typescript", label: "TypeScript (fetch)", ext: "ts", highlight: "typescript", family: "language" },
  { id: "nodejs", label: "Node.js (https / fetch)", ext: "mjs", highlight: "code", family: "language" },
  { id: "python-requests", label: "Python (requests)", ext: "py", highlight: "code", family: "framework" },
  { id: "python-httpx", label: "Python (HTTPX)", ext: "py", highlight: "code", family: "framework" },
  { id: "php", label: "PHP (cURL extension)", ext: "php", highlight: "code", family: "language" },
  { id: "csharp", label: "C# (HttpClient)", ext: "cs", highlight: "code", family: "language" },
  { id: "go", label: "Go (net/http)", ext: "go", highlight: "code", family: "language" },
  { id: "kotlin", label: "Kotlin (OkHttp)", ext: "kt", highlight: "code", family: "language" },
  { id: "ruby", label: "Ruby (Net::HTTP)", ext: "rb", highlight: "code", family: "language" },
  { id: "rust", label: "Rust (reqwest)", ext: "rs", highlight: "code", family: "language" },
  { id: "swift", label: "Swift (URLSession)", ext: "swift", highlight: "code", family: "language" },
  { id: "dart", label: "Dart (http)", ext: "dart", highlight: "code", family: "language" },
  { id: "powershell", label: "PowerShell (Invoke-RestMethod)", ext: "ps1", highlight: "code", family: "cli" },
  { id: "httpie", label: "HTTPie", ext: "sh", highlight: "bash", family: "cli" },
  { id: "wget", label: "Wget", ext: "sh", highlight: "bash", family: "cli" },
  { id: "postman", label: "Postman Collection v2.1", ext: "json", highlight: "json", family: "document" },
  { id: "openapi", label: "OpenAPI 3.0.3", ext: "json", highlight: "json", family: "document" },
];

export interface CodeOptions {
  /** Replace secrets with placeholders (default true). */
  redact?: boolean;
  /** Same switch as `redact` (kept for callers that name it explicitly); either one set to false keeps real values. */
  placeholdersForSecrets?: boolean;
  /** Spaces per indentation level (Go always uses tabs). */
  indent?: number;
  /** Name of the response variable in the generated code (a valid identifier is enforced). */
  variableName?: string;
}

// ------------------------------------------------------------------ string escapers

/** Replaces lone surrogates (they cannot be encoded in UTF-8 source files) with U+FFFD. */
export function wellFormed(s: string): string {
  return s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD");
}

interface LitSpec {
  /** Escapes for \n \r \t \b \f (undefined: use ctrl). */
  named?: Partial<Record<"\n" | "\r" | "\t" | "\b" | "\f" | "\0", string>>;
  ctrl: (code: number) => string;
  /** Extra single-character escapes (for example `$` in Kotlin, `#` in Ruby). */
  extra?: Record<string, string>;
  /** Non-ASCII escaper (Java needs \u escapes because of the source encoding). */
  nonAscii?: (unit: number) => string;
}
const hex = (n: number, w: number): string => n.toString(16).padStart(w, "0");
const NAMED_STD = { "\n": "\\n", "\r": "\\r", "\t": "\\t" } as const;

function literal(s: string, spec: LitSpec): string {
  let r = "";
  for (const ch of wellFormed(s)) {
    const c = ch.codePointAt(0)!;
    if (ch === "\\") r += "\\\\";
    else if (ch === '"') r += '\\"';
    else if (spec.extra && ch in spec.extra) r += spec.extra[ch];
    else if (c < 0x20 || c === 0x7f) r += spec.named?.[ch as "\n"] ?? spec.ctrl(c);
    else if (c > 0x7e && spec.nonAscii) {
      for (let i = 0; i < ch.length; i++) r += spec.nonAscii(ch.charCodeAt(i));
    } else r += ch;
  }
  return `"${r}"`;
}

const u4 = (c: number): string => `\\u${hex(c, 4)}`;
const x2 = (c: number): string => `\\x${hex(c, 2)}`;
const ub = (c: number): string => `\\u{${hex(c, 1)}}`;

/** String-literal escapers per target, exported so other generators (test generators, docs) reuse the same safe code. */
export const STRING_LITERALS = {
  js: (s: string): string => literal(s, { named: { ...NAMED_STD, "\b": "\\b", "\f": "\\f" }, ctrl: u4 }),
  java: (s: string): string =>
    literal(s, { named: { ...NAMED_STD, "\b": "\\b", "\f": "\\f" }, ctrl: (c) => `\\${c.toString(8).padStart(3, "0")}`, nonAscii: u4 }),
  kotlin: (s: string): string => literal(s, { named: { ...NAMED_STD, "\b": "\\b" }, ctrl: u4, extra: { $: "\\$" } }),
  csharp: (s: string): string => literal(s, { named: { ...NAMED_STD, "\b": "\\b", "\f": "\\f" }, ctrl: u4 }),
  go: (s: string): string => literal(s, { named: { ...NAMED_STD, "\b": "\\b", "\f": "\\f" }, ctrl: u4 }),
  python: (s: string): string => literal(s, { named: { ...NAMED_STD, "\b": "\\b", "\f": "\\f" }, ctrl: x2 }),
  rust: (s: string): string => literal(s, { named: { ...NAMED_STD, "\0": "\\0" }, ctrl: ub }),
  swift: (s: string): string => literal(s, { named: { ...NAMED_STD, "\0": "\\0" }, ctrl: ub }),
  dart: (s: string): string => literal(s, { named: { ...NAMED_STD, "\b": "\\b", "\f": "\\f" }, ctrl: x2, extra: { $: "\\$" } }),
  php: (s: string): string => literal(s, { named: { ...NAMED_STD }, ctrl: x2, extra: { $: "\\$" } }),
  ruby: (s: string): string => literal(s, { named: { ...NAMED_STD, "\b": "\\b" }, ctrl: x2, extra: { "#": "\\#" } }),
  /** PowerShell: single-quoted (no expansion) when possible, else a double-quoted string with backtick escapes. */
  powershell: (s: string): string => {
    const w = wellFormed(s);
    if (!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(w)) return `'${w.replace(/['\u2018\u2019\u201a\u201b]/g, (m) => m + m)}'`;
    let r = "";
    for (const ch of w) {
      const c = ch.codePointAt(0)!;
      if (ch === "`" || ch === "$" || ch === '"' || ch === "\u201c" || ch === "\u201d" || ch === "\u201e") r += "`" + ch;
      else if (ch === "\n") r += "`n";
      else if (ch === "\r") r += "`r";
      else if (ch === "\t") r += "`t";
      else if (c === 0) r += "`0";
      else if (c < 0x20 || c === 0x7f) r += `$([char]0x${hex(c, 2)})`;
      else r += ch;
    }
    return `"${r}"`;
  },
  /** POSIX shell: single quotes; NUL cannot exist in a shell word and is dropped. */
  shell: (s: string): string => {
    const w = wellFormed(s).replace(/\u0000/g, "");
    if (w === "") return "''";
    if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(w)) return w;
    return `'${w.replace(/'/g, `'\\''`)}'`;
  },
} as const;

// ------------------------------------------------------------------ preparation (one normalised view shared by every target)

interface Prep {
  method: string;
  url: string;
  headers: HeaderPair[];
  kind: RequestBody["kind"];
  /** Body text for json / raw / form. */
  text: string;
  /** File path for binary / `-d @file` bodies. */
  file?: string;
  parts: FormField[];
  opts: RequestSpec["opts"];
  notes: string[];
  ind: string;
  unit: number;
  varName: string;
  contentType?: string;
  redacted: string[];
}

const SECRET_KEY =
  "pass(?:word|wd)?|secret|client[_-]?secret|(?:access|refresh|id|auth)[_-]?token|token|api[_-]?key|apikey|private[_-]?key|signature";
const JSON_SECRET = new RegExp(`("(?:${SECRET_KEY})"\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"`, "gi");
const FORM_SECRET = new RegExp(`(^|&)((?:${SECRET_KEY}))=([^&]*)`, "gi");
const QUERY_SECRET = new RegExp(`([?&](?:${SECRET_KEY}|key|sig|auth))=([^&#]*)`, "gi");
const SECRET_NAME = new RegExp(`^(?:${SECRET_KEY})$`, "i");

const PLACEHOLDER_FOR: [RegExp, string][] = [
  [/^proxy-authorization$/i, "<PROXY_AUTHORIZATION>"],
  [/^(?:set-)?cookie$/i, "<COOKIE>"],
  [/^x-csrf-token$/i, "<CSRF_TOKEN>"],
  [/^x-amz-security-token$/i, "<SESSION_TOKEN>"],
  [/^(?:x-)?api-?key$/i, "<API_KEY>"],
  [/^x-(?:auth|access)-token$/i, "<TOKEN>"],
];

function b64utf8(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function secretHeaderValue(name: string, value: string): string | null {
  if (/^authorization$/i.test(name)) {
    if (/^bearer\s/i.test(value)) return "Bearer <TOKEN>";
    if (/^basic\s/i.test(value)) return "Basic <BASE64_CREDENTIALS>";
    return "<AUTHORIZATION>";
  }
  for (const [re, ph] of PLACEHOLDER_FOR) if (re.test(name)) return ph;
  if (isSecretHeader(name) || /token|secret|api[-_]?key|password/i.test(name)) return "<SECRET>";
  return null;
}

/** Body that curl treats as a file reference (`-d @file`, one line starting with @). */
const fileRef = (t: string): string | null => (/^@[^\n\r]+$/.test(t) ? t.slice(1) : null);

function prepare(spec: RequestSpec, o: CodeOptions, defaultIndent: number): Prep {
  const redact = o.redact !== false && o.placeholdersForSecrets !== false;
  const notes: string[] = [];
  const redacted: string[] = [];
  const clean = (s: string): string => wellFormed(s);
  const method = (spec.method || "GET").toUpperCase();
  let url = clean(spec.url);
  let host = "";
  try {
    host = new URL(url).host.toLowerCase();
  } catch {
    /* relative or templated URL */
  }
  if (redact) {
    url = url.replace(QUERY_SECRET, (_m, k: string) => {
      redacted.push(`query parameter "${k.slice(1)}"`);
      return `${k}=<REDACTED>`;
    });
    url = url.replace(/^([a-z][a-z0-9+.-]*:\/\/)([^/?#@]*):([^/?#@]*)@/i, (_m, a: string, u: string) => {
      redacted.push("password in the URL");
      return `${a}${u}:<PASSWORD>@`;
    });
  }
  const headers: HeaderPair[] = [];
  for (const h of spec.headers) {
    const name = clean(h.name);
    const lower = name.toLowerCase();
    if (["content-length", "transfer-encoding", "connection", "expect"].includes(lower)) continue;
    if (lower === "host" && h.value.toLowerCase() === host) continue;
    let value = clean(h.value);
    if (redact) {
      const ph = secretHeaderValue(name, value);
      if (ph && value !== "") {
        redacted.push(`header "${name}"`);
        value = ph;
      }
    }
    headers.push({ name, value });
  }
  const has = (n: string): boolean => headers.some((h) => h.name.toLowerCase() === n);
  if (spec.auth && !has("authorization")) {
    if (spec.auth.type === "bearer") {
      headers.push({ name: "Authorization", value: redact ? "Bearer <TOKEN>" : `Bearer ${clean(spec.auth.token)}` });
      if (redact) redacted.push("bearer token");
    } else {
      headers.push({
        name: "Authorization",
        value: redact ? "Basic <BASE64_CREDENTIALS>" : `Basic ${b64utf8(clean(`${spec.auth.user}:${spec.auth.pass}`))}`,
      });
      if (redact) redacted.push("basic-auth credentials");
    }
  }
  if (spec.opts.cookie && !has("cookie")) {
    headers.push({ name: "Cookie", value: redact ? "<COOKIE>" : clean(spec.opts.cookie) });
    if (redact) redacted.push("cookie");
  }

  let kind = spec.body.kind;
  let text = clean(spec.body.text ?? "");
  let file: string | undefined;
  let parts: FormField[] = [];
  if (kind === "binary") {
    file = text.startsWith("@") ? text.slice(1) : text;
  } else if (kind === "json" || kind === "raw" || kind === "form") {
    const ref = fileRef(text);
    if (ref !== null) {
      kind = "binary";
      file = ref;
    }
  }
  if (kind === "multipart") {
    parts = (spec.body.fields ?? []).map((f) => ({
      ...f,
      name: clean(f.name),
      value: clean(f.value),
      ...(f.file ? { file: clean(f.file) } : {}),
    }));
    if (redact)
      parts = parts.map((f) => {
        if (!f.file && SECRET_NAME.test(f.name)) {
          redacted.push(`form field "${f.name}"`);
          return { ...f, value: "<REDACTED>" };
        }
        return f;
      });
  }
  if (redact && (kind === "json" || kind === "raw")) {
    const next = text.replace(JSON_SECRET, (_m, k: string) => {
      redacted.push(`body field ${k.replace(/\s*:\s*$/, "")}`);
      return `${k}"<REDACTED>"`;
    });
    text = next;
  }
  if (redact && (kind === "form" || (kind === "raw" && getHeader(spec, "content-type")?.includes("x-www-form-urlencoded")))) {
    text = text.replace(FORM_SECRET, (_m, a: string, k: string) => {
      redacted.push(`form field "${k}"`);
      return `${a}${k}=<REDACTED>`;
    });
  }
  // implied and automatic content types
  let contentType = headers.find((h) => h.name.toLowerCase() === "content-type")?.value;
  if (kind === "multipart") {
    const i = headers.findIndex((h) => h.name.toLowerCase() === "content-type");
    if (i >= 0) headers.splice(i, 1);
    contentType = undefined;
  } else if (!contentType) {
    if (kind === "json") contentType = "application/json";
    else if (kind === "form") contentType = "application/x-www-form-urlencoded";
    if (contentType) headers.push({ name: "Content-Type", value: contentType });
  }
  if (redacted.length)
    notes.push(`Secrets replaced with placeholders: ${[...new Set(redacted)].join(", ")}. Set redact to false to keep the real values.`);
  if (spec.opts.insecure)
    notes.push("-k/--insecure was NOT applied: generated code keeps TLS verification on. Trust your CA instead of disabling checks.");
  if (spec.opts.proxy) notes.push(`Proxy ${clean(spec.opts.proxy)} was not applied; configure it in your HTTP client or environment.`);
  for (const w of spec.warnings.slice(0, 5)) notes.push(`cURL parser: ${clean(w)}`);
  const unit = Math.min(Math.max(Math.trunc(o.indent ?? defaultIndent) || defaultIndent, 1), 8);
  const rawName = o.variableName ?? "response";
  const varName =
    /^[A-Za-z_][A-Za-z0-9_]{0,40}$/.test(rawName) &&
    ![
      "class",
      "new",
      "if",
      "for",
      "def",
      "end",
      "fn",
      "let",
      "var",
      "val",
      "func",
      "do",
      "in",
      "is",
      "as",
      "int",
      "long",
      "string",
      "type",
      "match",
      "return",
    ].includes(rawName)
      ? rawName
      : "response";
  return {
    method,
    url,
    headers,
    kind,
    text,
    file,
    parts,
    opts: spec.opts,
    notes,
    ind: " ".repeat(unit),
    unit,
    varName,
    contentType,
    redacted,
  };
}

/** Same-named headers merged (object-style targets); Cookie joins with "; ". */
function mergedHeaders(p: Prep): HeaderPair[] {
  const map = new Map<string, HeaderPair>();
  for (const h of p.headers) {
    const k = h.name.toLowerCase();
    const prev = map.get(k);
    if (prev) prev.value += (k === "cookie" ? "; " : ", ") + h.value;
    else map.set(k, { name: h.name, value: h.value });
  }
  return [...map.values()];
}

const comment = (prefix: string, notes: string[]): string[] => notes.map((n) => `${prefix} ${n.replace(/[\r\n]+/g, " ")}`);
const baseName = (path: string): string => {
  const seg = path.split(/[\\/]/).filter(Boolean);
  return seg.length ? seg[seg.length - 1] : "file";
};
const dispName = (s: string): string => s.replace(/"/g, "%22").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const STD = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "TRACE"]);
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
const lower = (s: string): string => s.toLowerCase();
const jsKey = (name: string): string => (name === "__proto__" ? `["__proto__"]` : STRING_LITERALS.js(name));
const nameOfUrl = (url: string): string => {
  try {
    const u = new URL(url);
    return `${u.host}${u.pathname}`;
  } catch {
    return url;
  }
};

// ------------------------------------------------------------------ JSON inference (OpenAPI schema and TypeScript types)

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
const MAX_DEPTH = 12;

export function inferSchema(v: Json, depth = 0): Record<string, unknown> {
  if (depth > MAX_DEPTH) return {};
  if (v === null) return { nullable: true };
  if (Array.isArray(v)) return { type: "array", items: v.length ? inferSchema(v[0], depth + 1) : {} };
  if (typeof v === "string") {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return { type: "string", format: "date-time" };
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return { type: "string", format: "date" };
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) return { type: "string", format: "uuid" };
    return { type: "string" };
  }
  if (typeof v === "number") return { type: Number.isInteger(v) ? "integer" : "number" };
  if (typeof v === "boolean") return { type: "boolean" };
  const entries = Object.entries(v);
  const schema: Record<string, unknown> = {
    type: "object",
    properties: Object.fromEntries(entries.map(([k, x]) => [k, inferSchema(x, depth + 1)])),
  };
  if (entries.length) schema.required = entries.map(([k]) => k);
  return schema;
}

function inferTs(v: Json, depth = 0): string {
  if (depth > MAX_DEPTH) return "unknown";
  if (v === null) return "null";
  if (Array.isArray(v))
    return v.length
      ? `${inferTs(v[0], depth + 1).includes(" ") ? `(${inferTs(v[0], depth + 1)})` : inferTs(v[0], depth + 1)}[]`
      : "unknown[]";
  if (typeof v === "object") {
    const e = Object.entries(v);
    return e.length
      ? `{ ${e.map(([k, x]) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : STRING_LITERALS.js(k)}: ${inferTs(x, depth + 1)}`).join("; ")} }`
      : "Record<string, unknown>";
  }
  return typeof v;
}

/** Parses JSON when it can be re-serialised without losing information (big numbers, `__proto__`). */
function safeJson(text: string): Json | undefined {
  if (text.length > 200_000 || /\d{16,}|__proto__|[eE][+-]?\d/.test(text)) return undefined;
  try {
    const v = JSON.parse(text) as Json;
    return v !== null && typeof v === "object" ? v : undefined;
  } catch {
    return undefined;
  }
}

// ------------------------------------------------------------------ the targets

const JAVA_RESTRICTED = new Set(["host", "content-length", "connection", "expect", "upgrade"]);

function genJava(p: Prep): string {
  const S = STRING_LITERALS.java;
  const I = p.ind;
  const imports = new Set(["java.net.URI", "java.net.http.HttpClient", "java.net.http.HttpRequest", "java.net.http.HttpResponse"]);
  const pre: string[] = [];
  const notes = [...p.notes];
  let publisher = "HttpRequest.BodyPublishers.noBody()";
  let hasBody = true;
  const headers = p.headers.filter((h) => {
    const bad = JAVA_RESTRICTED.has(lower(h.name));
    if (bad) notes.push(`Header "${h.name}" is restricted by java.net.http and was left out.`);
    return !bad;
  });
  const extra: string[] = [];
  if (p.kind === "json" || p.kind === "raw" || p.kind === "form") publisher = `HttpRequest.BodyPublishers.ofString(${S(p.text)})`;
  else if (p.kind === "binary") {
    imports.add("java.nio.file.Path");
    publisher = `HttpRequest.BodyPublishers.ofFile(Path.of(${S(p.file ?? "")}))`;
  } else if (p.kind === "multipart") {
    for (const i of [
      "java.io.ByteArrayOutputStream",
      "java.nio.charset.StandardCharsets",
      "java.nio.file.Files",
      "java.nio.file.Path",
      "java.util.UUID",
    ])
      imports.add(i);
    pre.push(`String boundary = "----JavaBoundary" + UUID.randomUUID();`, "ByteArrayOutputStream multipart = new ByteArrayOutputStream();");
    for (const f of p.parts) {
      const head = f.file
        ? `\r\nContent-Disposition: form-data; name="${dispName(f.name)}"; filename="${dispName(baseName(f.file))}"\r\nContent-Type: ${f.contentType ?? "application/octet-stream"}\r\n\r\n`
        : `\r\nContent-Disposition: form-data; name="${dispName(f.name)}"\r\n${f.contentType ? `Content-Type: ${f.contentType}\r\n` : ""}\r\n`;
      pre.push(`multipart.write(("--" + boundary + ${S(head)}).getBytes(StandardCharsets.UTF_8));`);
      pre.push(
        f.file
          ? `multipart.write(Files.readAllBytes(Path.of(${S(f.file)})));`
          : `multipart.write(${S(f.value)}.getBytes(StandardCharsets.UTF_8));`,
      );
      pre.push(`multipart.write("\\r\\n".getBytes(StandardCharsets.UTF_8));`);
    }
    pre.push(`multipart.write(("--" + boundary + "--\\r\\n").getBytes(StandardCharsets.UTF_8));`);
    publisher = "HttpRequest.BodyPublishers.ofByteArray(multipart.toByteArray())";
    extra.push(`.header("Content-Type", "multipart/form-data; boundary=" + boundary)`);
  } else hasBody = false;
  const client = ["HttpClient client = HttpClient.newBuilder()"];
  if (p.opts.followRedirects) client.push(`${I}.followRedirects(HttpClient.Redirect.NORMAL)`);
  if (p.opts.http === "2") client.push(`${I}.version(HttpClient.Version.HTTP_2)`);
  else if (p.opts.http === "1.1") client.push(`${I}.version(HttpClient.Version.HTTP_1_1)`);
  if (p.opts.connectTimeoutSec) {
    imports.add("java.time.Duration");
    client.push(`${I}.connectTimeout(Duration.ofSeconds(${Math.trunc(p.opts.connectTimeoutSec)}))`);
  }
  client.push(`${I}.build();`);
  const req = ["HttpRequest request = HttpRequest.newBuilder()", `${I}.uri(URI.create(${S(p.url)}))`];
  if (p.opts.timeoutSec) {
    imports.add("java.time.Duration");
    req.push(`${I}.timeout(Duration.ofSeconds(${Math.trunc(p.opts.timeoutSec)}))`);
  }
  for (const h of headers) req.push(`${I}.header(${S(h.name)}, ${S(h.value)})`);
  for (const e of extra) req.push(`${I}${e}`);
  if (!hasBody && p.method === "GET") req.push(`${I}.GET()`);
  else if (!hasBody && p.method === "DELETE") req.push(`${I}.DELETE()`);
  else if (p.method === "POST" || p.method === "PUT") req.push(`${I}.${p.method}(${publisher})`);
  else req.push(`${I}.method(${S(p.method)}, ${publisher})`);
  req.push(`${I}.build();`);
  const body = [
    ...pre,
    ...client,
    "",
    ...req,
    "",
    `HttpResponse<String> ${p.varName} = client.send(request, HttpResponse.BodyHandlers.ofString());`,
    `System.out.println(${p.varName}.statusCode());`,
    `System.out.println(${p.varName}.body());`,
  ];
  return [
    ...comment("//", notes),
    ...[...imports].sort().map((i) => `import ${i};`),
    "",
    "public class Main {",
    `${I}public static void main(String[] args) throws Exception {`,
    ...body.map((l) => (l ? I + I + l : l)),
    `${I}}`,
    "}",
    "",
  ].join("\n");
}

function springHeaderLines(p: Prep, I: string, call: string): string[] {
  return p.headers.map((h) => `${I}${call}(${STRING_LITERALS.java(h.name)}, ${STRING_LITERALS.java(h.value)})`);
}

const httpMethodExpr = (m: string): string =>
  STD.has(m) && m !== "OPTIONS" ? `HttpMethod.${m}` : `HttpMethod.valueOf(${STRING_LITERALS.java(m)})`;

function springMultipart(p: Prep, builder: "map" | "builder", imports: Set<string>): string[] {
  const S = STRING_LITERALS.java;
  const out: string[] = [];
  if (builder === "map") {
    imports.add("org.springframework.util.LinkedMultiValueMap");
    imports.add("org.springframework.util.MultiValueMap");
    out.push("MultiValueMap<String, Object> form = new LinkedMultiValueMap<>();");
    for (const f of p.parts) {
      if (f.file) {
        imports.add("org.springframework.core.io.FileSystemResource");
        out.push(`form.add(${S(f.name)}, new FileSystemResource(${S(f.file)}));`);
      } else out.push(`form.add(${S(f.name)}, ${S(f.value)});`);
    }
  } else {
    imports.add("org.springframework.http.client.MultipartBodyBuilder");
    out.push("MultipartBodyBuilder form = new MultipartBodyBuilder();");
    for (const f of p.parts) {
      if (f.file) {
        imports.add("org.springframework.core.io.FileSystemResource");
        out.push(`form.part(${S(f.name)}, new FileSystemResource(${S(f.file)}));`);
      } else out.push(`form.part(${S(f.name)}, ${S(f.value)});`);
    }
  }
  return out;
}

function springWrap(p: Prep, imports: Set<string>, body: string[], notes: string[]): string {
  const I = p.ind;
  return [
    ...comment("//", notes),
    ...[...imports].sort().map((i) => `import ${i};`),
    "",
    "public class Example {",
    `${I}public static void main(String[] args) {`,
    ...body.map((l) => (l ? I + I + l : l)),
    `${I}}`,
    "}",
    "",
  ].join("\n");
}

function genSpringRestClient(p: Prep): string {
  const S = STRING_LITERALS.java;
  const I = p.ind;
  const imports = new Set(["java.net.URI", "org.springframework.http.HttpMethod", "org.springframework.web.client.RestClient"]);
  const lines: string[] = ["RestClient client = RestClient.create();"];
  const chain = [
    `String ${p.varName} = client.method(${httpMethodExpr(p.method)})`,
    `${I}.uri(URI.create(${S(p.url)}))`,
    ...springHeaderLines(p, I, ".header"),
  ];
  if (p.kind === "multipart") {
    lines.push(...springMultipart(p, "map", imports));
    imports.add("org.springframework.http.MediaType");
    chain.push(`${I}.contentType(MediaType.MULTIPART_FORM_DATA)`, `${I}.body(form)`);
  } else if (p.kind === "binary") {
    imports.add("org.springframework.core.io.FileSystemResource");
    chain.push(`${I}.body(new FileSystemResource(${S(p.file ?? "")}))`);
  } else if (p.kind !== "none") chain.push(`${I}.body(${S(p.text)})`);
  chain.push(`${I}.retrieve()`, `${I}.body(String.class);`);
  lines.push(...chain, "", `System.out.println(${p.varName});`);
  return springWrap(p, imports, lines, p.notes);
}

function genSpringWebClient(p: Prep): string {
  const S = STRING_LITERALS.java;
  const I = p.ind;
  const imports = new Set([
    "java.net.URI",
    "org.springframework.http.HttpMethod",
    "org.springframework.web.reactive.function.client.WebClient",
  ]);
  const lines: string[] = ["WebClient client = WebClient.create();"];
  const chain = [
    `String ${p.varName} = client.method(${httpMethodExpr(p.method)})`,
    `${I}.uri(URI.create(${S(p.url)}))`,
    ...springHeaderLines(p, I, ".header"),
  ];
  if (p.kind === "multipart") {
    imports.add("org.springframework.web.reactive.function.BodyInserters");
    lines.push(...springMultipart(p, "builder", imports));
    chain.push(`${I}.body(BodyInserters.fromMultipartData(form.build()))`);
  } else if (p.kind === "binary") {
    imports.add("org.springframework.core.io.FileSystemResource");
    chain.push(`${I}.bodyValue(new FileSystemResource(${S(p.file ?? "")}))`);
  } else if (p.kind !== "none") chain.push(`${I}.bodyValue(${S(p.text)})`);
  chain.push(`${I}.retrieve()`, `${I}.bodyToMono(String.class)`, `${I}.block();`);
  lines.push(...chain, "", `System.out.println(${p.varName});`);
  return springWrap(p, imports, lines, p.notes);
}

function genSpringRestTemplate(p: Prep): string {
  const S = STRING_LITERALS.java;
  const imports = new Set([
    "java.net.URI",
    "org.springframework.http.HttpEntity",
    "org.springframework.http.HttpHeaders",
    "org.springframework.http.HttpMethod",
    "org.springframework.http.ResponseEntity",
    "org.springframework.web.client.RestTemplate",
  ]);
  const lines: string[] = ["RestTemplate restTemplate = new RestTemplate();", "HttpHeaders headers = new HttpHeaders();"];
  for (const h of p.headers) lines.push(`headers.add(${S(h.name)}, ${S(h.value)});`);
  let entity: string;
  if (p.kind === "multipart") {
    lines.push(...springMultipart(p, "map", imports));
    imports.add("org.springframework.http.MediaType");
    lines.push("headers.setContentType(MediaType.MULTIPART_FORM_DATA);");
    lines.push("HttpEntity<MultiValueMap<String, Object>> entity = new HttpEntity<>(form, headers);");
    entity = "entity";
  } else if (p.kind === "binary") {
    imports.add("org.springframework.core.io.FileSystemResource");
    lines.push(`HttpEntity<FileSystemResource> entity = new HttpEntity<>(new FileSystemResource(${S(p.file ?? "")}), headers);`);
    entity = "entity";
  } else if (p.kind !== "none") {
    lines.push(`HttpEntity<String> entity = new HttpEntity<>(${S(p.text)}, headers);`);
    entity = "entity";
  } else {
    lines.push("HttpEntity<Void> entity = new HttpEntity<>(headers);");
    entity = "entity";
  }
  lines.push(
    `ResponseEntity<String> ${p.varName} = restTemplate.exchange(URI.create(${S(p.url)}), ${httpMethodExpr(p.method)}, ${entity}, String.class);`,
  );
  lines.push(`System.out.println(${p.varName}.getStatusCode());`, `System.out.println(${p.varName}.getBody());`);
  return springWrap(p, imports, lines, p.notes);
}

function jsHeadersObject(hs: HeaderPair[], I: string, depth: number): string {
  if (!hs.length) return "{}";
  const pad = I.repeat(depth + 1);
  return `{\n${hs.map((h) => `${pad}${jsKey(h.name)}: ${STRING_LITERALS.js(h.value)},`).join("\n")}\n${I.repeat(depth)}}`;
}

function jsMultipart(p: Prep, mode: "node" | "browser" | "plain"): string[] {
  const S = STRING_LITERALS.js;
  const out = ["const form = new FormData();"];
  for (const f of p.parts) {
    if (f.file) {
      const type = f.contentType ? `, { type: ${S(f.contentType)} }` : "";
      const blob =
        mode === "node"
          ? `await openAsBlob(${S(f.file)}${type})`
          : `new Blob([${mode === "browser" ? `/* contents of ${baseName(f.file).replace(/\*\//g, "")} */` : ""}]${type})`;
      out.push(`form.append(${S(f.name)}, ${blob}, ${S(baseName(f.file))});`);
    } else out.push(`form.append(${S(f.name)}, ${S(f.value)});`);
  }
  return out;
}

function genFetch(p: Prep, node = false): string {
  const S = STRING_LITERALS.js;
  const I = p.ind;
  const lines: string[] = [];
  const notes = [...p.notes];
  const hs = mergedHeaders(p);
  if (node && (p.kind === "multipart" || p.kind === "binary")) lines.push(`import { openAsBlob } from "node:fs";`, "");
  const opts: string[] = [];
  if (p.method !== "GET") opts.push(`${I}method: ${S(p.method)},`);
  if (hs.length) opts.push(`${I}headers: ${jsHeadersObject(hs, I, 1)},`);
  if (p.kind === "multipart") {
    lines.push(...jsMultipart(p, node ? "node" : "browser"), "");
    opts.push(`${I}body: form,`);
  } else if (p.kind === "binary") {
    if (node) opts.push(`${I}body: await openAsBlob(${S(p.file ?? "")}),`);
    else {
      lines.push(
        `// Load the file ${JSON.stringify(p.file ?? "").replace(/\*\//g, "")} yourself (for example from an <input type="file">).`,
        "const payload = new Blob([]);",
        "",
      );
      opts.push(`${I}body: payload,`);
    }
  } else if (p.kind !== "none") opts.push(`${I}body: ${S(p.text)},`);
  if (p.opts.timeoutSec) opts.push(`${I}signal: AbortSignal.timeout(${Math.trunc(p.opts.timeoutSec * 1000)}),`);
  lines.push(`const ${p.varName} = await fetch(${S(p.url)}${opts.length ? `, {\n${opts.join("\n")}\n}` : ""});`);
  lines.push(`console.log(${p.varName}.status);`, `console.log(await ${p.varName}.text());`);
  return [...comment("//", notes), ...lines, ""].join("\n");
}

function genAxios(p: Prep): string {
  const S = STRING_LITERALS.js;
  const I = p.ind;
  const hs = mergedHeaders(p);
  const lines = [...comment("//", p.notes), `import axios from "axios";`];
  if (p.kind === "binary") lines.push(`import { createReadStream } from "node:fs";`);
  lines.push("");
  const opts = [`${I}method: ${S(lower(p.method))},`, `${I}url: ${S(p.url)},`];
  if (hs.length) opts.push(`${I}headers: ${jsHeadersObject(hs, I, 1)},`);
  if (p.kind === "multipart") {
    lines.push(...jsMultipart(p, "plain"), "");
    opts.push(`${I}data: form,`);
  } else if (p.kind === "binary") opts.push(`${I}data: createReadStream(${S(p.file ?? "")}),`);
  else if (p.kind !== "none") opts.push(`${I}data: ${S(p.text)},`);
  if (p.opts.timeoutSec) opts.push(`${I}timeout: ${Math.trunc(p.opts.timeoutSec * 1000)},`);
  lines.push(
    `const ${p.varName} = await axios.request({\n${opts.join("\n")}\n});`,
    `console.log(${p.varName}.status);`,
    `console.log(${p.varName}.data);`,
    "",
  );
  return lines.join("\n");
}

function genTypeScript(p: Prep): string {
  const S = STRING_LITERALS.js;
  const I = p.ind;
  const hs = mergedHeaders(p);
  const lines = [...comment("//", p.notes)];
  const json = p.kind === "json" ? safeJson(p.text) : undefined;
  if (p.kind === "multipart" || p.kind === "binary") lines.push(`import { openAsBlob } from "node:fs";`);
  if (lines.length) lines.push("");
  if (json !== undefined) {
    lines.push(`type Payload = ${inferTs(json)};`, `const payload: Payload = ${JSON.stringify(json, null, p.unit)};`, "");
  }
  lines.push(`const url: string = ${S(p.url)};`);
  if (hs.length) lines.push(`const headers: Record<string, string> = ${jsHeadersObject(hs, I, 0)};`);
  const init = [`${I}method: ${S(p.method)},`];
  if (hs.length) init.push(`${I}headers,`);
  if (p.kind === "multipart") {
    lines.push(...jsMultipart(p, "node").map((l) => l.replace("const form = new FormData();", "const form: FormData = new FormData();")));
    init.push(`${I}body: form,`);
  } else if (p.kind === "binary") init.push(`${I}body: await openAsBlob(${S(p.file ?? "")}),`);
  else if (json !== undefined) init.push(`${I}body: JSON.stringify(payload),`);
  else if (p.kind !== "none") init.push(`${I}body: ${S(p.text)},`);
  if (p.opts.timeoutSec) init.push(`${I}signal: AbortSignal.timeout(${Math.trunc(p.opts.timeoutSec * 1000)}),`);
  lines.push(
    `const init: RequestInit = {\n${init.join("\n")}\n};`,
    "",
    `const ${p.varName}: Response = await fetch(url, init);`,
    `const text: string = await ${p.varName}.text();`,
    `console.log(${p.varName}.status, text);`,
    "",
  );
  return lines.join("\n");
}

function genNodeHttps(p: Prep): string {
  if (p.kind === "multipart" || p.kind === "binary")
    return genFetch(
      { ...p, notes: [...p.notes, "Multipart and file bodies use Node's built-in fetch (Node 20+); plain bodies use node:https."] },
      true,
    );
  const S = STRING_LITERALS.js;
  const I = p.ind;
  const https = /^http:/i.test(p.url);
  const mod = https ? "http" : "https";
  const hs = mergedHeaders(p);
  const lines = [...comment("//", p.notes), `import ${mod} from "node:${mod}";`, ""];
  const hasBody = p.kind !== "none";
  if (hasBody) lines.push(`const body = ${S(p.text)};`, "");
  const headerLines = hs.map((h) => `${I}${I}${jsKey(h.name)}: ${S(h.value)},`);
  if (hasBody) headerLines.push(`${I}${I}"Content-Length": Buffer.byteLength(body),`);
  const optLines = [`${I}method: ${S(p.method)},`];
  if (headerLines.length) optLines.push(`${I}headers: {\n${headerLines.join("\n")}\n${I}},`);
  if (p.opts.timeoutSec) optLines.push(`${I}timeout: ${Math.trunc(p.opts.timeoutSec * 1000)},`);
  lines.push(
    `const req = ${mod}.request(${S(p.url)}, {\n${optLines.join("\n")}\n}, (res) => {`,
    `${I}const chunks = [];`,
    `${I}res.on("data", (chunk) => chunks.push(chunk));`,
    `${I}res.on("end", () => {`,
    `${I}${I}console.log(res.statusCode);`,
    `${I}${I}console.log(Buffer.concat(chunks).toString("utf8"));`,
    `${I}});`,
    "});",
    `req.on("error", (err) => {`,
    `${I}console.error(err);`,
    "});",
  );
  if (p.opts.timeoutSec) lines.push(`req.on("timeout", () => req.destroy(new Error("request timed out")));`);
  if (hasBody) lines.push("req.write(body);");
  lines.push("req.end();", "");
  return lines.join("\n");
}

function pyFiles(p: Prep, S: (s: string) => string): string {
  const items = p.parts.map((f) => {
    if (f.file) return `(${S(f.name)}, (${S(baseName(f.file))}, open(${S(f.file)}, "rb")${f.contentType ? `, ${S(f.contentType)}` : ""}))`;
    return `(${S(f.name)}, (None, ${S(f.value)}${f.contentType ? `, ${S(f.contentType)}` : ""}))`;
  });
  return `[\n${items.map((i) => `${p.ind}${i},`).join("\n")}\n]`;
}

function pyHeaders(p: Prep, S: (s: string) => string): string {
  const hs = mergedHeaders(p);
  return `{\n${hs.map((h) => `${p.ind}${S(h.name)}: ${S(h.value)},`).join("\n")}\n}`;
}

function genPython(p: Prep, lib: "requests" | "httpx"): string {
  const S = STRING_LITERALS.python;
  const lines = [...comment("#", p.notes), `import ${lib}`, "", `url = ${S(p.url)}`];
  const hs = mergedHeaders(p);
  if (hs.length) lines.push(`headers = ${pyHeaders(p, S)}`);
  const args = ["url"];
  if (hs.length) args.push("headers=headers");
  if (p.kind === "multipart") {
    lines.push(`files = ${pyFiles(p, S)}`);
    args.push("files=files");
  } else if (p.kind === "binary") {
    lines.push(`payload = open(${S(p.file ?? "")}, "rb")`);
    args.push(lib === "requests" ? "data=payload" : "content=payload");
  } else if (p.kind !== "none") {
    lines.push(`payload = ${S(p.text)}`);
    args.push(lib === "requests" ? 'data=payload.encode("utf-8")' : 'content=payload.encode("utf-8")');
  }
  if (p.opts.timeoutSec) args.push(`timeout=${p.opts.timeoutSec}`);
  if (p.opts.followRedirects) args.push(lib === "requests" ? "allow_redirects=True" : "follow_redirects=True");
  else if (lib === "requests") args.push("allow_redirects=False");
  const fn = STD.has(p.method) ? `${lib}.${lower(p.method)}` : `${lib}.request(${S(p.method)}, `;
  const call = STD.has(p.method) ? `${fn}(${args.join(", ")})` : `${fn}${args.join(", ")})`;
  lines.push("", `${p.varName} = ${call}`, `print(${p.varName}.status_code)`, `print(${p.varName}.text)`, "");
  return lines.join("\n");
}

function genPhp(p: Prep): string {
  const S = STRING_LITERALS.php;
  const I = p.ind;
  const opts = [`${I}CURLOPT_URL => ${S(p.url)},`, `${I}CURLOPT_RETURNTRANSFER => true,`];
  if (p.method === "HEAD") opts.push(`${I}CURLOPT_NOBODY => true,`);
  else if (p.method !== "GET" && !(p.method === "POST" && p.kind !== "none")) opts.push(`${I}CURLOPT_CUSTOMREQUEST => ${S(p.method)},`);
  else if (p.method === "POST") opts.push(`${I}CURLOPT_POST => true,`);
  if (p.headers.length)
    opts.push(`${I}CURLOPT_HTTPHEADER => [\n${p.headers.map((h) => `${I}${I}${S(`${h.name}: ${h.value}`)},`).join("\n")}\n${I}],`);
  if (p.kind === "multipart") {
    const items = p.parts.map((f) =>
      f.file
        ? `${I}${I}${S(f.name)} => new CURLFile(${S(f.file)}${f.contentType ? `, ${S(f.contentType)}` : ", null"}, ${S(baseName(f.file))}),`
        : `${I}${I}${S(f.name)} => ${S(f.value)},`,
    );
    opts.push(`${I}CURLOPT_POSTFIELDS => [\n${items.join("\n")}\n${I}],`);
  } else if (p.kind === "binary") opts.push(`${I}CURLOPT_POSTFIELDS => file_get_contents(${S(p.file ?? "")}),`);
  else if (p.kind !== "none") opts.push(`${I}CURLOPT_POSTFIELDS => ${S(p.text)},`);
  if (p.opts.followRedirects) opts.push(`${I}CURLOPT_FOLLOWLOCATION => true,`);
  if (p.opts.timeoutSec) opts.push(`${I}CURLOPT_TIMEOUT => ${Math.trunc(p.opts.timeoutSec)},`);
  if (p.opts.connectTimeoutSec) opts.push(`${I}CURLOPT_CONNECTTIMEOUT => ${Math.trunc(p.opts.connectTimeoutSec)},`);
  if (p.opts.compressed) opts.push(`${I}CURLOPT_ENCODING => "",`);
  const v = `$${p.varName}`;
  return [
    "<?php",
    ...comment("//", p.notes),
    "",
    "$ch = curl_init();",
    `curl_setopt_array($ch, [\n${opts.join("\n")}\n]);`,
    `${v} = curl_exec($ch);`,
    `if (${v} === false) {`,
    `${I}throw new RuntimeException(curl_error($ch));`,
    "}",
    "$status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);",
    "curl_close($ch);",
    "",
    `echo $status, "\\n", ${v}, "\\n";`,
    "",
  ].join("\n");
}

const CS_CONTENT_HEADERS = new Set([
  "content-type",
  "content-language",
  "content-encoding",
  "content-disposition",
  "content-location",
  "content-md5",
  "content-range",
  "allow",
  "expires",
  "last-modified",
]);

function genCSharp(p: Prep): string {
  const S = STRING_LITERALS.csharp;
  const lines = [
    ...comment("//", p.notes),
    "using System;",
    "using System.IO;",
    "using System.Net.Http;",
    "using System.Net.Http.Headers;",
    "using System.Text;",
    "",
  ];
  if (p.opts.timeoutSec)
    lines.push(`using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(${Math.trunc(p.opts.timeoutSec)}) };`);
  else lines.push("using var client = new HttpClient();");
  lines.push(
    `using var request = new HttpRequestMessage(${STD.has(p.method) && p.method !== "TRACE" ? `HttpMethod.${cap(p.method)}` : `new HttpMethod(${S(p.method)})`}, ${S(p.url)});`,
  );
  if (p.kind === "multipart") {
    lines.push("var form = new MultipartFormDataContent();");
    for (const f of p.parts) {
      if (f.file) {
        lines.push(`var file${p.parts.indexOf(f)} = new StreamContent(File.OpenRead(${S(f.file)}));`);
        if (f.contentType) lines.push(`file${p.parts.indexOf(f)}.Headers.ContentType = MediaTypeHeaderValue.Parse(${S(f.contentType)});`);
        lines.push(`form.Add(file${p.parts.indexOf(f)}, ${S(f.name)}, ${S(baseName(f.file))});`);
      } else lines.push(`form.Add(new StringContent(${S(f.value)}, Encoding.UTF8), ${S(f.name)});`);
    }
    lines.push("request.Content = form;");
  } else if (p.kind === "binary") lines.push(`request.Content = new StreamContent(File.OpenRead(${S(p.file ?? "")}));`);
  else if (p.kind !== "none") lines.push(`request.Content = new StringContent(${S(p.text)}, Encoding.UTF8);`);
  const hasContent = p.kind !== "none";
  for (const h of p.headers) {
    const isContent = CS_CONTENT_HEADERS.has(lower(h.name));
    if (isContent && !hasContent) continue;
    if (lower(h.name) === "content-type") lines.push(`request.Content!.Headers.ContentType = MediaTypeHeaderValue.Parse(${S(h.value)});`);
    else if (isContent) lines.push(`request.Content!.Headers.TryAddWithoutValidation(${S(h.name)}, ${S(h.value)});`);
    else lines.push(`request.Headers.TryAddWithoutValidation(${S(h.name)}, ${S(h.value)});`);
  }
  lines.push(
    "",
    `using var ${p.varName} = await client.SendAsync(request);`,
    `Console.WriteLine((int)${p.varName}.StatusCode);`,
    `Console.WriteLine(await ${p.varName}.Content.ReadAsStringAsync());`,
    "",
  );
  return lines.join("\n");
}

function genGo(p: Prep): string {
  const S = STRING_LITERALS.go;
  const T = "\t";
  const imports = new Set(["fmt", "io", "net/http"]);
  const body: string[] = [];
  let reader = "nil";
  const errCheck = (): string[] => ["if err != nil {", `${T}panic(err)`, "}"];
  if (p.kind === "json" || p.kind === "raw" || p.kind === "form") {
    imports.add("strings");
    body.push(`payload := strings.NewReader(${S(p.text)})`);
    reader = "payload";
  } else if (p.kind === "binary") {
    imports.add("os");
    body.push(`payload, err := os.Open(${S(p.file ?? "")})`, "if err != nil {", `${T}panic(err)`, "}", "defer payload.Close()");
    reader = "payload";
  } else if (p.kind === "multipart") {
    imports.add("bytes");
    imports.add("mime/multipart");
    body.push("var buf bytes.Buffer", "writer := multipart.NewWriter(&buf)");
    p.parts.forEach((f, i) => {
      if (f.file) {
        imports.add("os");
        body.push(`file${i}, err := os.Open(${S(f.file)})`, "if err != nil {", `${T}panic(err)`, "}", `defer file${i}.Close()`);
        body.push(`part${i}, err := writer.CreateFormFile(${S(f.name)}, ${S(baseName(f.file))})`, "if err != nil {", `${T}panic(err)`, "}");
        body.push(`if _, err := io.Copy(part${i}, file${i}); err != nil {`, `${T}panic(err)`, "}");
        if (f.contentType)
          body.push(`// Note: the part type ${f.contentType.replace(/[\r\n]/g, " ")} needs writer.CreatePart with a custom header.`);
      } else body.push(`if err := writer.WriteField(${S(f.name)}, ${S(f.value)}); err != nil {`, `${T}panic(err)`, "}");
    });
    body.push("if err := writer.Close(); err != nil {", `${T}panic(err)`, "}");
    reader = "&buf";
  }
  body.push(`req, err := http.NewRequest(${S(p.method)}, ${S(p.url)}, ${reader})`, ...errCheck());
  if (p.kind === "multipart") body.push('req.Header.Set("Content-Type", writer.FormDataContentType())');
  for (const h of p.headers) {
    if (lower(h.name) === "host") body.push(`req.Host = ${S(h.value)}`);
    else body.push(`req.Header.Add(${S(h.name)}, ${S(h.value)})`);
  }
  if (p.opts.timeoutSec) {
    imports.add("time");
    body.push(`client := &http.Client{Timeout: ${Math.trunc(p.opts.timeoutSec)} * time.Second}`);
  } else body.push("client := &http.Client{}");
  body.push(
    `${p.varName}, err := client.Do(req)`,
    ...errCheck(),
    `defer ${p.varName}.Body.Close()`,
    "",
    `data, err := io.ReadAll(${p.varName}.Body)`,
    ...errCheck(),
    `fmt.Println(${p.varName}.Status)`,
    "fmt.Println(string(data))",
  );
  return [
    ...comment("//", p.notes),
    "package main",
    "",
    "import (",
    ...[...imports].sort().map((i) => `${T}"${i}"`),
    ")",
    "",
    "func main() {",
    ...body.map((l) => (l ? T + l : l)),
    "}",
    "",
  ].join("\n");
}

function genKotlin(p: Prep): string {
  const S = STRING_LITERALS.kotlin;
  const I = p.ind;
  const imports = new Set(["okhttp3.OkHttpClient", "okhttp3.Request"]);
  const pre: string[] = [];
  const ct = p.contentType;
  let bodyExpr: string | null = null;
  if (p.kind === "multipart") {
    imports.add("okhttp3.MultipartBody");
    pre.push("val body = MultipartBody.Builder()", `${I}.setType(MultipartBody.FORM)`);
    for (const f of p.parts) {
      if (f.file) {
        imports.add("java.io.File");
        imports.add("okhttp3.MediaType.Companion.toMediaType");
        imports.add("okhttp3.RequestBody.Companion.asRequestBody");
        pre.push(
          `${I}.addFormDataPart(${S(f.name)}, ${S(baseName(f.file))}, File(${S(f.file)}).asRequestBody(${S(f.contentType ?? "application/octet-stream")}.toMediaType()))`,
        );
      } else pre.push(`${I}.addFormDataPart(${S(f.name)}, ${S(f.value)})`);
    }
    pre.push(`${I}.build()`);
    bodyExpr = "body";
  } else if (p.kind === "binary") {
    imports.add("java.io.File");
    imports.add("okhttp3.RequestBody.Companion.asRequestBody");
    if (ct) imports.add("okhttp3.MediaType.Companion.toMediaType");
    pre.push(`val body = File(${S(p.file ?? "")}).asRequestBody(${ct ? `${S(ct)}.toMediaType()` : "null"})`);
    bodyExpr = "body";
  } else if (p.kind !== "none") {
    imports.add("okhttp3.RequestBody.Companion.toRequestBody");
    if (ct) imports.add("okhttp3.MediaType.Companion.toMediaType");
    pre.push(`val body = ${S(p.text)}.toRequestBody(${ct ? `${S(ct)}.toMediaType()` : "null"})`);
    bodyExpr = "body";
  } else if (["POST", "PUT", "PATCH"].includes(p.method)) {
    imports.add("okhttp3.RequestBody.Companion.toRequestBody");
    pre.push(`val body = "".toRequestBody(null)`);
    bodyExpr = "body";
  }
  const req = ["val request = Request.Builder()", `${I}.url(${S(p.url)})`];
  for (const h of p.headers)
    if (lower(h.name) !== "content-type" || bodyExpr === null) req.push(`${I}.addHeader(${S(h.name)}, ${S(h.value)})`);
  if (p.method === "GET" && !bodyExpr) req.push(`${I}.get()`);
  else if (p.method === "HEAD") req.push(`${I}.head()`);
  else req.push(`${I}.method(${S(p.method)}, ${bodyExpr ?? "null"})`);
  req.push(`${I}.build()`);
  let clientExpr = "val client = OkHttpClient()";
  if (p.opts.timeoutSec) {
    imports.add("java.util.concurrent.TimeUnit");
    const b = ["val client = OkHttpClient.Builder()"];
    if (p.opts.timeoutSec) b.push(`${I}.callTimeout(${Math.trunc(p.opts.timeoutSec)}, TimeUnit.SECONDS)`);
    b.push(`${I}.build()`);
    clientExpr = b.join("\n");
  }
  const body = [
    clientExpr,
    ...pre,
    ...req,
    "",
    `client.newCall(request).execute().use { ${p.varName} ->`,
    `${I}println(${p.varName}.code)`,
    `${I}println(${p.varName}.body?.string())`,
    "}",
  ];
  return [
    ...comment("//", p.notes),
    ...[...imports].sort().map((i) => `import ${i}`),
    "",
    "fun main() {",
    ...body
      .join("\n")
      .split("\n")
      .map((l) => (l ? I + l : l)),
    "}",
    "",
  ].join("\n");
}

const RUBY_CLASS: Record<string, string> = {
  GET: "Get",
  POST: "Post",
  PUT: "Put",
  PATCH: "Patch",
  DELETE: "Delete",
  HEAD: "Head",
  OPTIONS: "Options",
  TRACE: "Trace",
};

function genRuby(p: Prep): string {
  const S = STRING_LITERALS.ruby;
  const lines = [
    ...comment("#", p.notes),
    'require "net/http"',
    'require "uri"',
    "",
    `uri = URI.parse(${S(p.url)})`,
    "http = Net::HTTP.new(uri.host, uri.port)",
    'http.use_ssl = (uri.scheme == "https")',
  ];
  if (p.opts.timeoutSec)
    lines.push(
      `http.read_timeout = ${Math.trunc(p.opts.timeoutSec)}`,
      `http.open_timeout = ${Math.trunc(p.opts.connectTimeoutSec ?? p.opts.timeoutSec)}`,
    );
  const klass = RUBY_CLASS[p.method];
  lines.push(
    "",
    klass
      ? `request = Net::HTTP::${klass}.new(uri.request_uri)`
      : `request = Net::HTTPGenericRequest.new(${S(p.method)}, ${p.kind !== "none"}, true, uri.request_uri)`,
  );
  for (const h of p.headers) lines.push(`request.add_field(${S(h.name)}, ${S(h.value)})`);
  if (p.kind === "multipart") {
    const items = p.parts.map((f) =>
      f.file
        ? `[${S(f.name)}, File.open(${S(f.file)}), { filename: ${S(baseName(f.file))}, content_type: ${S(f.contentType ?? "application/octet-stream")} }]`
        : `[${S(f.name)}, ${S(f.value)}]`,
    );
    lines.push(`request.set_form([\n${items.map((i) => `${p.ind}${i},`).join("\n")}\n], "multipart/form-data")`);
  } else if (p.kind === "binary") lines.push(`request.body = File.binread(${S(p.file ?? "")})`);
  else if (p.kind !== "none") lines.push(`request.body = ${S(p.text)}`);
  lines.push("", `${p.varName} = http.request(request)`, `puts ${p.varName}.code`, `puts ${p.varName}.body`, "");
  return lines.join("\n");
}

function genRust(p: Prep): string {
  const S = STRING_LITERALS.rust;
  const I = p.ind;
  const features = p.kind === "multipart" ? `["blocking", "multipart"]` : `["blocking"]`;
  const method = STD.has(p.method) ? `reqwest::Method::${p.method}` : `reqwest::Method::from_bytes(${S(p.method)}.as_bytes())?`;
  const lines = [
    ...comment("//", p.notes),
    `// Cargo.toml: reqwest = { version = "0.12", features = ${features} }`,
    "",
    "fn main() -> Result<(), Box<dyn std::error::Error>> {",
  ];
  const body: string[] = [];
  if (p.opts.timeoutSec)
    body.push(
      `let client = reqwest::blocking::Client::builder()`,
      `${I}.timeout(std::time::Duration::from_secs(${Math.trunc(p.opts.timeoutSec)}))`,
      `${I}.build()?;`,
    );
  else body.push("let client = reqwest::blocking::Client::new();");
  if (p.kind === "multipart") {
    body.push("let form = reqwest::blocking::multipart::Form::new()");
    for (const f of p.parts) body.push(f.file ? `${I}.file(${S(f.name)}, ${S(f.file)})?` : `${I}.text(${S(f.name)}, ${S(f.value)})`);
    body[body.length - 1] += ";";
  }
  body.push("", `let ${p.varName} = client`, `${I}.request(${method}, ${S(p.url)})`);
  for (const h of p.headers) body.push(`${I}.header(${S(h.name)}, ${S(h.value)})`);
  if (p.kind === "multipart") body.push(`${I}.multipart(form)`);
  else if (p.kind === "binary") body.push(`${I}.body(std::fs::read(${S(p.file ?? "")})?)`);
  else if (p.kind !== "none") body.push(`${I}.body(${S(p.text)})`);
  body.push(`${I}.send()?;`, "", `println!("{}", ${p.varName}.status());`, `println!("{}", ${p.varName}.text()?);`, "Ok(())");
  return [...lines, ...body.map((l) => (l ? I + l : l)), "}", ""].join("\n");
}

function genSwift(p: Prep): string {
  const S = STRING_LITERALS.swift;
  const lines = [
    ...comment("//", p.notes),
    "import Foundation",
    "#if canImport(FoundationNetworking)",
    "import FoundationNetworking",
    "#endif",
    "",
  ];
  lines.push(
    `guard let url = URL(string: ${S(p.url)}) else {`,
    `${p.ind}fatalError("Invalid URL")`,
    "}",
    "var request = URLRequest(url: url)",
    `request.httpMethod = ${S(p.method)}`,
  );
  if (p.opts.timeoutSec) lines.push(`request.timeoutInterval = ${p.opts.timeoutSec}`);
  for (const h of p.headers) lines.push(`request.addValue(${S(h.value)}, forHTTPHeaderField: ${S(h.name)})`);
  if (p.kind === "multipart") {
    lines.push(
      "",
      `let boundary = "Boundary-\\(UUID().uuidString)"`,
      `request.setValue("multipart/form-data; boundary=\\(boundary)", forHTTPHeaderField: "Content-Type")`,
      "var body = Data()",
    );
    for (const f of p.parts) {
      const head = f.file
        ? `Content-Disposition: form-data; name="${dispName(f.name)}"; filename="${dispName(baseName(f.file))}"\r\nContent-Type: ${f.contentType ?? "application/octet-stream"}\r\n\r\n`
        : `Content-Disposition: form-data; name="${dispName(f.name)}"\r\n${f.contentType ? `Content-Type: ${f.contentType}\r\n` : ""}\r\n`;
      lines.push(`body.append(Data("--\\(boundary)\\r\\n".utf8))`, `body.append(Data(${S(head)}.utf8))`);
      lines.push(
        f.file ? `body.append(try Data(contentsOf: URL(fileURLWithPath: ${S(f.file)})))` : `body.append(Data(${S(f.value)}.utf8))`,
        `body.append(Data("\\r\\n".utf8))`,
      );
    }
    lines.push(`body.append(Data("--\\(boundary)--\\r\\n".utf8))`, "request.httpBody = body");
  } else if (p.kind === "binary") lines.push(`request.httpBody = try Data(contentsOf: URL(fileURLWithPath: ${S(p.file ?? "")}))`);
  else if (p.kind !== "none") lines.push(`request.httpBody = Data(${S(p.text)}.utf8)`);
  lines.push(
    "",
    "let (data, urlResponse) = try await URLSession.shared.data(for: request)",
    "if let http = urlResponse as? HTTPURLResponse {",
    `${p.ind}print(http.statusCode)`,
    "}",
    'print(String(data: data, encoding: .utf8) ?? "")',
    "",
  );
  return lines.join("\n");
}

function genDart(p: Prep): string {
  const S = STRING_LITERALS.dart;
  const I = p.ind;
  const hs = mergedHeaders(p);
  const lines = [...comment("//", p.notes)];
  if (p.kind === "binary") lines.push("import 'dart:io';");
  lines.push("import 'package:http/http.dart' as http;", "", "Future<void> main() async {", `${I}final uri = Uri.parse(${S(p.url)});`);
  const body: string[] = [];
  if (p.kind === "multipart") {
    body.push(`final request = http.MultipartRequest(${S(p.method)}, uri);`);
    if (p.parts.some((f) => !f.file))
      body.push(
        `request.fields.addAll(<String, String>{`,
        ...p.parts.filter((f) => !f.file).map((f) => `${I}${S(f.name)}: ${S(f.value)},`),
        "});",
      );
    for (const f of p.parts.filter((x) => x.file))
      body.push(
        `request.files.add(await http.MultipartFile.fromPath(${S(f.name)}, ${S(f.file ?? "")}, filename: ${S(baseName(f.file ?? ""))}));`,
      );
  } else {
    body.push(`final request = http.Request(${S(p.method)}, uri);`);
    if (p.kind === "binary") body.push(`request.bodyBytes = await File(${S(p.file ?? "")}).readAsBytes();`);
    else if (p.kind !== "none") body.push(`request.body = ${S(p.text)};`);
  }
  if (hs.length) body.push("request.headers.addAll(<String, String>{", ...hs.map((h) => `${I}${S(h.name)}: ${S(h.value)},`), "});");
  body.push(
    "",
    "final streamed = await request.send();",
    `final ${p.varName} = await http.Response.fromStream(streamed);`,
    `print(${p.varName}.statusCode);`,
    `print(${p.varName}.body);`,
  );
  return [...lines, ...body.map((l) => (l ? I + l : l)), "}", ""].join("\n");
}

const PS_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "DELETE", "TRACE", "OPTIONS", "PATCH"]);

function genPowerShell(p: Prep): string {
  const S = STRING_LITERALS.powershell;
  const I = p.ind;
  const hs = mergedHeaders(p).filter((h) => lower(h.name) !== "content-type");
  const lines = [...comment("#", p.notes)];
  const args = [`-Uri ${S(p.url)}`, PS_METHODS.has(p.method) ? `-Method ${cap(p.method)}` : `-CustomMethod ${S(p.method)}`];
  if (hs.length) {
    lines.push("$headers = @{", ...hs.map((h) => `${I}${S(h.name)} = ${S(h.value)}`), "}");
    args.push("-Headers $headers");
  }
  if (p.contentType && p.kind !== "multipart") args.push(`-ContentType ${S(p.contentType)}`);
  if (p.kind === "multipart") {
    lines.push("$form = @{", ...p.parts.map((f) => `${I}${S(f.name)} = ${f.file ? `Get-Item -Path ${S(f.file)}` : S(f.value)}`), "}");
    args.push("-Form $form");
  } else if (p.kind === "binary") args.push(`-InFile ${S(p.file ?? "")}`);
  else if (p.kind !== "none") {
    lines.push(`$body = ${S(p.text)}`);
    args.push("-Body $body");
  }
  if (p.opts.timeoutSec) args.push(`-TimeoutSec ${Math.trunc(p.opts.timeoutSec)}`);
  lines.push(`$${p.varName} = Invoke-RestMethod ${args.join(" ")}`, `$${p.varName} | ConvertTo-Json -Depth 10`, "");
  return lines.join("\n");
}

function genHttpie(p: Prep): string {
  const Q = STRING_LITERALS.shell;
  const args = ["http"];
  if (p.kind !== "binary") args.push("--ignore-stdin");
  if (p.opts.followRedirects) args.push("--follow");
  if (p.opts.timeoutSec) args.push(`--timeout=${p.opts.timeoutSec}`);
  if (p.opts.includeHeaders || p.opts.verbose) args.push("--print=hb");
  if (p.kind === "multipart") args.push("--multipart");
  if (p.kind === "json" || p.kind === "raw" || p.kind === "form") args.push(`--raw=${Q(p.text)}`);
  args.push(p.method, Q(p.url));
  for (const h of p.headers) {
    if (p.kind === "multipart" && lower(h.name) === "content-type") continue;
    args.push(h.value === "" ? Q(`${h.name};`) : Q(`${h.name}:${h.value}`));
  }
  const esc = (n: string): string => n.replace(/[\\=@:;,]/g, (m) => `\\${m}`);
  if (p.kind === "multipart") {
    for (const f of p.parts)
      args.push(f.file ? Q(`${esc(f.name)}@${f.file}${f.contentType ? `;type=${f.contentType}` : ""}`) : Q(`${esc(f.name)}=${f.value}`));
  }
  const tail = p.kind === "binary" ? ` < ${Q(p.file ?? "")}` : "";
  return [...comment("#", p.notes), args.join(" ") + tail, ""].join("\n");
}

function genWget(p: Prep): string {
  const Q = STRING_LITERALS.shell;
  const notes = [...p.notes];
  const args = ["wget", "--quiet", "--server-response", "--output-document=-"];
  if (p.method !== "GET" || p.kind !== "none") args.push(`--method=${p.method}`);
  if (p.opts.timeoutSec) args.push(`--timeout=${Math.trunc(p.opts.timeoutSec)}`);
  for (const h of p.headers) args.push(`--header=${Q(`${h.name}: ${h.value}`)}`);
  if (p.kind === "multipart")
    notes.push(
      "wget cannot send multipart/form-data; use the cURL, HTTPie or a code target for this request. The form parts were not included.",
    );
  else if (p.kind === "binary") args.push(`--body-file=${Q(p.file ?? "")}`);
  else if (p.kind !== "none") args.push(`--body-data=${Q(p.text)}`);
  args.push(Q(p.url));
  return [...comment("#", notes), args.join(" "), ""].join("\n");
}

// ------------------------------------------------------------------ document targets

function parseQuery(url: string): { key: string; value: string }[] {
  const q = url.indexOf("?");
  if (q < 0) return [];
  const raw = url.slice(q + 1).split("#")[0];
  return raw
    .split("&")
    .filter(Boolean)
    .map((kv) => {
      const eq = kv.indexOf("=");
      const dec = (s: string): string => {
        try {
          return decodeURIComponent(s.replace(/\+/g, " "));
        } catch {
          return s;
        }
      };
      return { key: dec(eq < 0 ? kv : kv.slice(0, eq)), value: eq < 0 ? "" : dec(kv.slice(eq + 1)) };
    });
}

/** Postman Collection v2.1 object for one request (also used by the collection tools). */
export function postmanCollection(spec: RequestSpec, o: CodeOptions = {}): Record<string, unknown> {
  const p = prepare(spec, o, 2);
  let urlObj: Record<string, unknown> = { raw: p.url };
  try {
    const u = new URL(p.url);
    urlObj = {
      raw: p.url,
      protocol: u.protocol.replace(":", ""),
      host: u.hostname.split("."),
      ...(u.port ? { port: u.port } : {}),
      path: u.pathname.split("/").filter(Boolean),
      ...(parseQuery(p.url).length ? { query: parseQuery(p.url) } : {}),
    };
  } catch {
    /* templated URL stays raw */
  }
  const request: Record<string, unknown> = {
    method: p.method,
    header: p.headers
      .filter((h) => !(p.kind === "multipart" && lower(h.name) === "content-type"))
      .map((h) => ({ key: h.name, value: h.value, type: "text" })),
  };
  if (p.kind === "json" || p.kind === "raw")
    request.body = { mode: "raw", raw: p.text, options: { raw: { language: p.kind === "json" ? "json" : "text" } } };
  else if (p.kind === "form")
    request.body = { mode: "urlencoded", urlencoded: parseQuery(`?${p.text}`).map((x) => ({ key: x.key, value: x.value, type: "text" })) };
  else if (p.kind === "multipart")
    request.body = {
      mode: "formdata",
      formdata: p.parts.map((f) =>
        f.file
          ? { key: f.name, type: "file", src: f.file, ...(f.contentType ? { contentType: f.contentType } : {}) }
          : { key: f.name, value: f.value, type: "text", ...(f.contentType ? { contentType: f.contentType } : {}) },
      ),
    };
  else if (p.kind === "binary") request.body = { mode: "file", file: { src: p.file } };
  request.url = urlObj;
  return {
    info: {
      name: `${p.method} ${nameOfUrl(p.url)}`.slice(0, 120),
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    item: [{ name: `${p.method} ${nameOfUrl(p.url)}`.slice(0, 120), request, response: [] }],
  };
}

/** Minimal OpenAPI 3.0.3 document inferred from one request (also used by the OpenAPI tools). */
export function openApiDocument(spec: RequestSpec, o: CodeOptions = {}): Record<string, unknown> {
  const p = prepare(spec, o, 2);
  let origin = "";
  let path = "/";
  try {
    const u = new URL(p.url);
    origin = u.origin;
    path = u.pathname || "/";
  } catch {
    path = p.url.split("?")[0] || "/";
  }
  const op: Record<string, unknown> = {
    summary: `${p.method} ${path}`,
    operationId: `${lower(p.method)}${
      path
        .split("/")
        .filter(Boolean)
        .map((s) => cap(s.replace(/[^A-Za-z0-9]+(.)?/g, (_m, c: string | undefined) => (c ?? "").toUpperCase())))
        .join("") || "Root"
    }`,
  };
  const parameters: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (const q of parseQuery(p.url)) {
    if (seen.has(`q:${q.key}`)) continue;
    seen.add(`q:${q.key}`);
    parameters.push({ name: q.key, in: "query", schema: { type: "string" }, example: q.value });
  }
  const security: Record<string, string[]>[] = [];
  const schemes: Record<string, unknown> = {};
  let accept: string | undefined;
  for (const h of p.headers) {
    const n = lower(h.name);
    if (n === "authorization") {
      if (/^bearer/i.test(h.value)) {
        schemes.bearerAuth = { type: "http", scheme: "bearer" };
        security.push({ bearerAuth: [] });
      } else if (/^basic/i.test(h.value)) {
        schemes.basicAuth = { type: "http", scheme: "basic" };
        security.push({ basicAuth: [] });
      } else {
        schemes.authorizationHeader = { type: "apiKey", in: "header", name: h.name };
        security.push({ authorizationHeader: [] });
      }
    } else if (n === "content-type" || n === "cookie" || n === "user-agent") continue;
    else if (n === "accept") accept = h.value.split(",")[0].split(";")[0].trim();
    else if (secretHeaderValue(h.name, "x") !== null && !/^proxy-/i.test(h.name)) {
      const key = `${h.name.replace(/[^A-Za-z0-9]+/g, "")}Auth`;
      schemes[key] = { type: "apiKey", in: "header", name: h.name };
      security.push({ [key]: [] });
    } else if (!seen.has(`h:${n}`)) {
      seen.add(`h:${n}`);
      parameters.push({ name: h.name, in: "header", schema: { type: "string" }, example: h.value });
    }
  }
  if (parameters.length) op.parameters = parameters;
  const ctMain = (p.contentType ?? "").split(";")[0].trim().toLowerCase();
  if (p.kind === "json" || (p.kind === "raw" && ctMain.includes("json"))) {
    let schema: Record<string, unknown> = { type: "string" };
    let example: unknown = p.text;
    try {
      const v = JSON.parse(p.text) as Json;
      schema = inferSchema(v);
      example = v;
    } catch {
      /* not JSON: stays a string */
    }
    op.requestBody = { required: true, content: { [ctMain || "application/json"]: { schema, example } } };
  } else if (p.kind === "form") {
    const q = parseQuery(`?${p.text}`);
    op.requestBody = {
      required: true,
      content: {
        "application/x-www-form-urlencoded": {
          schema: { type: "object", properties: Object.fromEntries(q.map((x) => [x.key, { type: "string", example: x.value }])) },
        },
      },
    };
  } else if (p.kind === "multipart") {
    op.requestBody = {
      required: true,
      content: {
        "multipart/form-data": {
          schema: {
            type: "object",
            properties: Object.fromEntries(
              p.parts.map((f) => [f.name, f.file ? { type: "string", format: "binary" } : { type: "string", example: f.value }]),
            ),
          },
        },
      },
    };
  } else if (p.kind === "binary")
    op.requestBody = {
      required: true,
      content: { [ctMain || "application/octet-stream"]: { schema: { type: "string", format: "binary" } } },
    };
  else if (p.kind === "raw")
    op.requestBody = { required: true, content: { [ctMain || "text/plain"]: { schema: { type: "string" }, example: p.text } } };
  op.responses = {
    "200": accept ? { description: "Successful response", content: { [accept]: {} } } : { description: "Successful response" },
  };
  if (security.length) op.security = security;
  const method = lower(p.method);
  const allowed = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];
  if (!allowed.includes(method))
    fail("BAD_METHOD", ["OpenAPI 3.0 does not support the {m} method.", "OpenAPI 3.0 មិនគាំទ្រវិធីសាស្ត្រ {m} ទេ។"], { m: p.method });
  const doc: Record<string, unknown> = {
    openapi: "3.0.3",
    info: {
      title: `API for ${origin || path}`,
      version: "1.0.0",
      description: "Inferred from a single request: add path parameters, schemas and responses before publishing.",
    },
    ...(origin ? { servers: [{ url: origin }] } : {}),
    paths: { [path]: { [method]: op } },
  };
  if (Object.keys(schemes).length) doc.components = { securitySchemes: schemes };
  return doc;
}

// ------------------------------------------------------------------ entry point

const INDENT_DEFAULT: Record<string, number> = {
  java: 4,
  "spring-restclient": 4,
  "spring-webclient": 4,
  "spring-resttemplate": 4,
  csharp: 4,
  kotlin: 4,
  "python-requests": 4,
  "python-httpx": 4,
  php: 4,
  rust: 4,
  swift: 4,
  dart: 2,
  powershell: 4,
};

export function generateCode(spec: RequestSpec, lang: string, o: CodeOptions = {}): string {
  if (!CODE_LANGS.some((l) => l.id === lang))
    return fail("BAD_LANG", ["Unknown target language {lang}.", "មិនស្គាល់ភាសាគោលដៅ {lang} ទេ។"], { lang });
  if (!spec.url) return fail("NO_URL", ["The request has no URL.", "សំណើមិនមាន URL ទេ។"]);
  if (lang === "postman") return JSON.stringify(postmanCollection(spec, o), null, Math.min(Math.max(o.indent ?? 2, 1), 8)) + "\n";
  if (lang === "openapi") return JSON.stringify(openApiDocument(spec, o), null, Math.min(Math.max(o.indent ?? 2, 1), 8)) + "\n";
  const p = prepare(spec, o, INDENT_DEFAULT[lang] ?? 2);
  switch (lang) {
    case "java":
      return genJava(p);
    case "spring-restclient":
      return genSpringRestClient(p);
    case "spring-webclient":
      return genSpringWebClient(p);
    case "spring-resttemplate":
      return genSpringRestTemplate(p);
    case "javascript-fetch":
      return genFetch(p);
    case "axios":
      return genAxios(p);
    case "typescript":
      return genTypeScript(p);
    case "nodejs":
      return genNodeHttps(p);
    case "python-requests":
      return genPython(p, "requests");
    case "python-httpx":
      return genPython(p, "httpx");
    case "php":
      return genPhp(p);
    case "csharp":
      return genCSharp(p);
    case "go":
      return genGo(p);
    case "kotlin":
      return genKotlin(p);
    case "ruby":
      return genRuby(p);
    case "rust":
      return genRust(p);
    case "swift":
      return genSwift(p);
    case "dart":
      return genDart(p);
    case "powershell":
      return genPowerShell(p);
    case "httpie":
      return genHttpie(p);
    default:
      return genWget(p);
  }
}
