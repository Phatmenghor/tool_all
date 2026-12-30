/* Shared plumbing of the request-sending tools: option set, request assembly (text + form fields + variables), the one report
 * format (request, redacted cURL, target notice, response, timing, CORS explanation) and body-injection wrappers for multipart and downloads. */
import { Opts } from "../../shared/opts";
import { ERR, LIMITS, fail, pick, textOf, type ApiOption, type Pair } from "./spec";
import {
  emptyRequest,
  getHeader,
  isSecretHeader,
  METHODS,
  parseAnyRequest,
  parseHttpUrl,
  setHeader,
  toCurl,
  type FormField,
  type RequestSpec,
} from "./request";
import { CORS_NOTE, classifyTarget, isFailure, sendRequest, type SendFailure, type SendOptions, type SendResult } from "./send";
import { parseVars, substituteSpec } from "./vars";
import { byteLength, formatBytes, prettyBody } from "./http-assert";

/** Test hook: the fetch used by every request-testing tool (production code leaves it undefined: the browser fetch). */
export const netHooks: { fetchImpl?: typeof fetch } = {};

export const D = {
  input: [
    "Optional: a pasted request (cURL command, raw HTTP request or JSON request spec). The form fields below override it.",
    "ជម្រើស៖ សំណើដែលបិទភ្ជាប់ (ពាក្យបញ្ជា cURL សំណើ HTTP ឆៅ ឬ JSON spec)។ វាលក្នុងទម្រង់ខាងក្រោមត្រួតលើវា។",
  ],
  method: [
    "HTTP method. `auto` keeps the method of the pasted request (GET when nothing is pasted).",
    "វិធីសាស្ត្រ HTTP។ `auto` រក្សាវិធីសាស្ត្រនៃសំណើដែលបិទភ្ជាប់ (GET បើគ្មាន)។",
  ],
  url: [
    "Target URL (http or https). Overrides the URL of the pasted request. Supports {{variables}}.",
    "URL គោលដៅ (http ឬ https)។ ត្រួតលើ URL នៃសំណើដែលបិទភ្ជាប់។ គាំទ្រ {{អថេរ}}។",
  ],
  query: [
    "Extra query parameters, one `name=value` per line (percent-encoded for you).",
    "ប៉ារ៉ាម៉ែត្រ query បន្ថែម មួយបន្ទាត់ក្នុងមួយ `ឈ្មោះ=តម្លៃ` (បំប្លែង percent ឲ្យអ្នក)។",
  ],
  headers: [
    "Request headers, one `Name: value` per line. They replace headers of the same name from the pasted request.",
    "ក្បាលសំណើ មួយបន្ទាត់ក្នុងមួយ `ឈ្មោះ: តម្លៃ`។ ពួកវាជំនួសក្បាលដែលមានឈ្មោះដូចគ្នាពីសំណើដែលបិទភ្ជាប់។",
  ],
  body: ["Request body text. Overrides the body of the pasted request.", "អត្ថបទខ្លឹមសារសំណើ។ ត្រួតលើខ្លឹមសារនៃសំណើដែលបិទភ្ជាប់។"],
  bodyType: [
    "How the body is sent: `auto` detects JSON, `json` adds Content-Type: application/json, `form` url-encodes `name=value` lines, `raw` sends the text as is.",
    "របៀបផ្ញើខ្លឹមសារ៖ `auto` រកឃើញ JSON, `json` បន្ថែម Content-Type: application/json, `form` អ៊ិនកូដ URL ជួរ `name=value`, `raw` ផ្ញើអត្ថបទដូចដើម។",
  ],
  token: [
    "Bearer token (kept only in this tab; shown redacted in the cURL output).",
    "Bearer token (រក្សាតែក្នុងផ្ទាំងនេះ បង្ហាញជាសម្ងាត់ក្នុងលទ្ធផល cURL)។",
  ],
  username: ["Basic auth user name.", "ឈ្មោះអ្នកប្រើសម្រាប់ Basic auth។"],
  password: ["Basic auth password (use a throw-away value; never stored).", "ពាក្យសម្ងាត់ Basic auth (ប្រើតម្លៃសាកល្បង មិនរក្សាទុកទេ)។"],
  vars: [
    "Variables for {{name}} placeholders, `name=value` per line or a JSON object. Names containing token/secret/password are masked in the report.",
    "អថេរសម្រាប់ {{name}} មួយបន្ទាត់ក្នុងមួយ `name=value` ឬ JSON។ ឈ្មោះដែលមាន token/secret/password ត្រូវបានលាក់ក្នុងរបាយការណ៍។",
  ],
  timeoutMs: [
    "Maximum time to wait for the response in milliseconds (100 to 30000).",
    "រយៈពេលអតិបរមាសម្រាប់រង់ចាំការឆ្លើយតប គិតជាមិល្លីវិនាទី (100 ដល់ 30000)។",
  ],
  followRedirects: [
    "Follow redirects automatically. When off, the browser hides the redirect target (opaque redirect).",
    "តាមការបញ្ជូនបន្តដោយស្វ័យប្រវត្តិ។ ពេលបិទ កម្មវិធីរុករកលាក់គោលដៅបញ្ជូនបន្ត។",
  ],
  maxBodyKb: [
    "Maximum response body kept for display in KiB; the rest is counted but dropped.",
    "ទំហំអតិបរមានៃខ្លឹមសារឆ្លើយតបសម្រាប់បង្ហាញ (KiB) ផ្នែកដែលនៅសល់ត្រូវបានរាប់ តែលុបចោល។",
  ],
  redact: [
    "Hide secrets (Authorization, API keys, cookies, passwords, secret variables) in the output.",
    "លាក់សម្ងាត់ (Authorization សោ API cookie ពាក្យសម្ងាត់ អថេរសម្ងាត់) ក្នុងលទ្ធផល។",
  ],
  dryRun: [
    "Only build the request and show its cURL equivalent; nothing is sent.",
    "គ្រាន់តែបង្កើតសំណើ និងបង្ហាញ cURL ស្មើគ្នា គ្មានអ្វីត្រូវបានផ្ញើទេ។",
  ],
} as const satisfies Record<string, Pair>;

const area = (name: string, desc: Pair, def = ""): ApiOption => ({ name, type: "textarea", default: def, required: false, desc });
const txt = (name: string, desc: Pair, def = ""): ApiOption => ({ name, type: "text", default: def, desc });

/** The shared option block of every request-sending tool (without `input`). */
export function netOptions(
  o: { method?: "auto" | "none"; methodDefault?: string; extras?: ApiOption[]; omit?: string[] } = {},
): ApiOption[] {
  const list: ApiOption[] = [];
  if (o.method !== "none")
    list.push({
      name: "method",
      type: "select",
      default: o.methodDefault ?? "auto",
      options: ["auto", ...METHODS].map((value) => ({ value })),
      desc: D.method,
    });
  list.push(
    txt("url", D.url),
    area("query", D.query),
    area("headers", D.headers),
    area("body", D.body),
    {
      name: "bodyType",
      type: "select",
      default: "auto",
      options: ["auto", "json", "form", "raw"].map((value) => ({ value })),
      desc: D.bodyType,
    },
    { name: "token", type: "password", default: "", desc: D.token },
    txt("username", D.username),
    { name: "password", type: "password", default: "", desc: D.password },
    area("vars", D.vars),
    ...(o.extras ?? []),
    { name: "timeoutMs", type: "number", default: 15000, min: 100, max: LIMITS.timeoutMs, desc: D.timeoutMs },
    { name: "followRedirects", type: "boolean", default: true, desc: D.followRedirects },
    { name: "maxBodyKb", type: "number", default: 256, min: 1, max: 5000, desc: D.maxBodyKb },
    { name: "redact", type: "boolean", default: true, desc: D.redact },
    { name: "dryRun", type: "boolean", default: false, desc: D.dryRun },
  );
  return o.omit ? list.filter((x) => !o.omit!.includes(x.name)) : list;
}

export const inputBox = (desc: Pair = D.input): ApiOption => ({ name: "input", type: "textarea", default: "", required: false, desc });

const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

/** `Name: value` lines to headers (invalid lines fail with the line shown). */
export function parseHeaderLines(raw: string): { name: string; value: string }[] {
  const out: { name: string; value: string }[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const l = line.trim();
    if (!l || l.startsWith("#")) continue;
    const c = l.indexOf(":");
    const name = c > 0 ? l.slice(0, c).trim() : "";
    if (!HEADER_NAME.test(name))
      fail("BAD_HEADER", ["Header line is not `Name: value`: {line}.", "បន្ទាត់ក្បាលមិនមែន `Name: value` ទេ៖ {line}។"], {
        line: l.slice(0, 60),
      });
    out.push({ name, value: l.slice(c + 1).trim() });
  }
  return out;
}

/** `name=value` lines (first `=` splits). */
export function parsePairLines(raw: string): { name: string; value: string }[] {
  const out: { name: string; value: string }[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const l = line.trim();
    if (!l || l.startsWith("#")) continue;
    const c = l.indexOf("=");
    if (c < 1) fail("BAD_PAIR", ["Line is not `name=value`: {line}.", "បន្ទាត់មិនមែន `name=value` ទេ៖ {line}។"], { line: l.slice(0, 60) });
    out.push({ name: l.slice(0, c).trim(), value: l.slice(c + 1) });
  }
  return out;
}

export function encodeForm(pairs: { name: string; value: string }[]): string {
  const p = new URLSearchParams();
  for (const x of pairs) p.append(x.name, x.value);
  return p.toString();
}

export interface BuiltRequest {
  spec: RequestSpec;
  /** Variable names used and the ones left undefined. */
  used: string[];
  undefinedNames: string[];
  vars: Map<string, string>;
}

/** Assembles the request: pasted text (any format) as the base, form options override, then `{{variables}}` are substituted. */
export function buildRequest(text: string, opts: Opts, o: { method?: string; allowNoUrl?: boolean } = {}): BuiltRequest {
  let spec = text.trim() ? parseAnyRequest(text) : emptyRequest();
  const method = o.method ?? opts.str("method", "auto", false, null, 12) ?? "auto";
  if (method !== "auto") spec.method = method.toUpperCase();
  const url = opts.str("url", "", false, null, 8000);
  if (url) spec.url = url.trim();
  for (const h of parseHeaderLines(opts.str("headers", "", false, null, 100_000) ?? "")) setHeader(spec, h.name, h.value);
  const bodyText = opts.str("body", "", false, null, LIMITS.inputChars);
  if (bodyText) {
    const bt = opts.choice("bodyType", ["auto", "json", "form", "raw"] as const, "auto");
    const looksJson = /^\s*[[{]/.test(bodyText);
    if (
      bt === "form" ||
      (bt === "auto" && /^content-type:\s*application\/x-www-form-urlencoded/im.test(opts.str("headers", "", false, null, 100_000) ?? ""))
    )
      spec.body = {
        kind: "form",
        text: /=/.test(bodyText) && !/\n/.test(bodyText.trim()) ? bodyText.trim() : encodeForm(parsePairLines(bodyText)),
      };
    else spec.body = { kind: bt === "json" || (bt === "auto" && looksJson) ? "json" : "raw", text: bodyText };
  }
  const token = opts.str("token", "", false, null, 20_000);
  const user = opts.str("username", "", false, null, 2000);
  if (token) spec.auth = { type: "bearer", token };
  else if (user) spec.auth = { type: "basic", user, pass: opts.str("password", "", false, null, 2000) ?? "" };
  if (opts.raw.followRedirects !== undefined) spec.opts = { ...spec.opts, followRedirects: opts.bool("followRedirects", true) };
  const sub = substituteSpec(spec, parseVars(opts.str("vars", "", false, null, 200_000) ?? ""));
  spec = sub.spec;
  const query = parsePairLines(opts.str("query", "", false, null, 100_000) ?? "");
  if (query.length && spec.url) {
    const [base, frag] = spec.url.split("#", 2);
    const sep = base.includes("?") ? (/[?&]$/.test(base) ? "" : "&") : "?";
    spec.url = `${base}${sep}${encodeForm(query)}${frag !== undefined ? `#${frag}` : ""}`;
  }
  if (!spec.url && !o.allowNoUrl)
    fail("NO_URL", ["Enter a URL (or paste a request that contains one).", "សូមបញ្ចូល URL (ឬបិទភ្ជាប់សំណើដែលមាន URL)។"]);
  if (!METHODS.includes(spec.method as (typeof METHODS)[number]))
    fail("BAD_METHOD", ["Unknown HTTP method: {m}.", "វិធីសាស្ត្រ HTTP មិនស្គាល់៖ {m}។"], { m: spec.method.slice(0, 20) });
  return { spec, used: sub.used, undefinedNames: sub.undefinedNames, vars: parseVars(opts.str("vars", "", false, null, 200_000) ?? "") };
}

export function sendOptionsOf(opts: Opts): SendOptions {
  return {
    timeoutMs: opts.int("timeoutMs", 15000, 100, LIMITS.timeoutMs),
    maxBodyBytes: opts.int("maxBodyKb", 256, 1, 5000) * 1024,
    followRedirects: opts.bool("followRedirects", true),
    ...(netHooks.fetchImpl ? { fetchImpl: netHooks.fetchImpl } : {}),
  };
}

// ------------------------------------------------------------------ report

export interface Target {
  kind: string;
  host: string;
  notice: string | null;
}

/** Classification of the target plus the plain notice shown when it is not a public host. Never throws on unparsable URLs. */
export function targetOf(url: string): Target | null {
  try {
    const t = classifyTarget(url);
    return {
      ...t,
      notice:
        t.kind === "public"
          ? null
          : `Target host ${t.host} is ${t.kind} (not a public address). The request leaves YOUR browser and goes straight to it; Learning Mode servers never see it. Only test systems you own.`,
    };
  } catch {
    return null;
  }
}

export function curlOf(spec: RequestSpec, redact: boolean): string {
  return toCurl(spec, { multiline: true, redact, flags: "long" });
}

const SECRET_RESPONSE = /^(set-cookie|authorization|x-api-key|x-auth-token|www-authenticate)$/i;

export function requestLines(spec: RequestSpec, redact: boolean): string[] {
  const lines = [`${spec.method} ${spec.url}`];
  for (const h of spec.headers) lines.push(`  ${h.name}: ${redact && isSecretHeader(h.name) ? "<redacted>" : h.value}`);
  if (spec.auth) lines.push(`  (auth: ${spec.auth.type}${redact ? ", value hidden" : ""})`);
  if (spec.body.kind !== "none") {
    const b =
      spec.body.kind === "multipart"
        ? `multipart, ${(spec.body.fields ?? []).length} part(s)`
        : `${spec.body.kind}, ${formatBytes(byteLength(spec.body.text ?? ""))}`;
    lines.push(`  body: ${b}`);
  }
  return lines;
}

export function responseLines(r: SendResult, redact: boolean, bodyView = true): string[] {
  const lines = [
    `Status: ${r.status} ${r.statusText}`.trim() + (r.ok ? "" : "   (not 2xx)"),
    `Time: ${r.timeMs} ms (measured in the browser: includes network, DNS/TLS and body download; it is not server processing time)`,
    `Size: ${formatBytes(r.bodyBytes)} (${r.bodyBytes} bytes)${r.truncated ? `, display truncated at ${formatBytes(byteLength(r.bodyText))}` : ""}`,
    `Redirected: ${r.redirected ? `yes, final URL ${r.url}` : "no"}   Response type: ${r.type}`,
    "",
    "Response headers:",
  ];
  if (!r.headers.length)
    lines.push(
      "  (none readable: cross-origin responses only expose CORS-safelisted headers unless Access-Control-Expose-Headers lists more)",
    );
  for (const h of r.headers) lines.push(`  ${h.name}: ${redact && SECRET_RESPONSE.test(h.name) ? "<redacted>" : h.value}`);
  if (bodyView) {
    const ct = r.headers.find((h) => h.name.toLowerCase() === "content-type")?.value;
    const p = prettyBody(r.bodyText, ct);
    lines.push("", `Body${p.isJson ? " (JSON, pretty-printed)" : ""}:`, r.bodyText ? p.text : "(empty)");
  }
  for (const n of r.notes) lines.push("", `Note: ${n}`);
  return lines;
}

export function failureLines(f: SendFailure): string[] {
  return [
    `FAILED (${f.kind}) after ${f.timeMs} ms: ${f.message}`,
    "",
    ...(f.kind === "timeout" ? [] : [pick(CORS_NOTE)]),
    ...f.notes.map((n) => `Note: ${n}`),
  ];
}

/** Title, request summary, variable report, target notice and the equivalent cURL: the top of every report. */
export function preamble(title: string, built: BuiltRequest, opts: Opts, before: string[] = []): string[] {
  const { spec } = built;
  const redact = opts.bool("redact", true);
  const lines: string[] = [
    title,
    "",
    ...before,
    pick(["Request:", "សំណើ៖"]),
    ...requestLines(spec, redact).map((l) => (l.startsWith("  ") ? l : `  ${l}`)),
  ];
  for (const w of spec.warnings) lines.push(`  warning: ${w}`);
  if (built.used.length) lines.push(`  variables used: ${built.used.join(", ")}`);
  if (built.undefinedNames.length) lines.push(`  UNDEFINED variables: ${built.undefinedNames.join(", ")}`);
  const target = built.undefinedNames.length ? null : targetOf(spec.url);
  if (target?.notice) lines.push("", `Notice: ${target.notice}`);
  lines.push(
    "",
    pick(
      redact
        ? ["Equivalent cURL (secrets redacted):", "cURL ស្មើគ្នា (បានបិទបាំងសម្ងាត់)៖"]
        : ["Equivalent cURL (SECRETS VISIBLE: do not share):", "cURL ស្មើគ្នា (សម្ងាត់មើលឃើញ៖ កុំចែករំលែក)៖"],
    ),
    curlOf(spec, redact),
    "",
  );
  return lines;
}

export interface Executed {
  text: string;
  spec: RequestSpec;
  result?: SendResult | SendFailure;
  dryRun: boolean;
}

/** The single "send (or dry-run) and report" path. `inject` may replace the outgoing body / tap the response (multipart, download). */
export async function executeRequest(
  title: string,
  built: BuiltRequest,
  opts: Opts,
  extra: {
    fetchImpl?: typeof fetch;
    bodyView?: boolean;
    after?: (r: SendResult | SendFailure, spec: RequestSpec) => string[];
    before?: string[];
  } = {},
): Promise<Executed> {
  const { spec } = built;
  const redact = opts.bool("redact", true);
  const dryRun = opts.bool("dryRun", false);
  const lines = preamble(title, built, opts, extra.before ?? []);
  if (built.undefinedNames.length && !dryRun)
    fail(
      "UNDEFINED_VARIABLE",
      [
        "Undefined variables: {names}. Define them in the variables field or remove the placeholders.",
        "អថេរមិនបានកំណត់៖ {names}។ សូមកំណត់ក្នុងវាលអថេរ ឬលុប placeholder។",
      ],
      { names: built.undefinedNames.join(", ") },
    );
  if (dryRun) {
    lines.push(
      pick([
        "DRY RUN: nothing was sent. Turn off dryRun to send this request from your browser.",
        "ដំណើរការសាកល្បង (DRY RUN)៖ គ្មានអ្វីត្រូវបានផ្ញើទេ។ បិទ dryRun ដើម្បីផ្ញើសំណើនេះពីកម្មវិធីរុករករបស់អ្នក។",
      ]),
    );
    return { text: lines.join("\n") + "\n", spec, dryRun: true };
  }
  parseHttpUrl(spec.url);
  const so = sendOptionsOf(opts);
  if (extra.fetchImpl) so.fetchImpl = extra.fetchImpl;
  const result = await sendRequest(spec, so);
  if (isFailure(result)) lines.push(...failureLines(result));
  else lines.push(...responseLines(result, redact, extra.bodyView ?? true));
  if (extra.after) lines.push("", ...extra.after(result, spec));
  return { text: lines.join("\n") + "\n", spec, result, dryRun: false };
}

/** Wraps a fetch so the outgoing body is replaced (send.ts only builds empty file parts for multipart). */
export function withBody(body: BodyInit, base: typeof fetch | undefined = netHooks.fetchImpl ?? globalThis.fetch): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => base(input, { ...init, body })) as typeof fetch;
}

// ------------------------------------------------------------------ multipart parts

export interface PartDef {
  name: string;
  value: string;
  file?: string;
  contentType?: string;
  bytes?: Uint8Array;
}

export const MAX_PART_BYTES = 5 * 1024 * 1024;

export function fromBase64(b64: string): Uint8Array {
  const clean = b64.replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(clean)) fail("BAD_BASE64", ERR.badInput, { detail: "base64" });
  if (clean.length * 0.75 > MAX_PART_BYTES) fail("TOO_LARGE", ERR.tooLarge, { limit: formatBytes(MAX_PART_BYTES) });
  try {
    const bin = atob(clean.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return fail("BAD_BASE64", ERR.badInput, { detail: "base64" });
  }
}

/** Deterministic printable test bytes of the requested size (no randomness: the same size gives the same bytes and hash). */
export function testBytes(size: number): Uint8Array {
  if (size > MAX_PART_BYTES) fail("TOO_LARGE", ERR.tooLarge, { limit: formatBytes(MAX_PART_BYTES) });
  const b = new Uint8Array(size);
  const pat = "Learning Mode test file line.\n";
  for (let i = 0; i < size; i++) b[i] = pat.charCodeAt(i % pat.length);
  return b;
}

export function safeFileName(n: string): string {
  const base = n
    .replace(/[\\/]+/g, "_")
    .replace(/[^\w.\- ]/g, "_")
    .replace(/^\.+/, "_")
    .slice(0, 120);
  return base || "file.bin";
}

/** Builds the real FormData for the parts and the spec fields used for the cURL output. */
export function formDataOf(parts: PartDef[]): { fd: FormData; fields: FormField[]; total: number } {
  const fd = new FormData();
  const fields: FormField[] = [];
  let total = 0;
  for (const p of parts) {
    if (p.file !== undefined) {
      const bytes = p.bytes ?? new TextEncoder().encode(p.value);
      total += bytes.length;
      if (total > MAX_PART_BYTES) fail("TOO_LARGE", ERR.tooLarge, { limit: formatBytes(MAX_PART_BYTES) });
      fd.append(p.name, new Blob([bytes as BlobPart], { type: p.contentType ?? "application/octet-stream" }), p.file);
      fields.push({ name: p.name, value: "", file: p.file, ...(p.contentType ? { contentType: p.contentType } : {}) });
    } else {
      total += byteLength(p.value);
      fd.append(p.name, p.value);
      fields.push({ name: p.name, value: p.value });
    }
  }
  return { fd, fields, total };
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export const methodLabel = (m: string): string => m.toUpperCase();
export { textOf, getHeader };
