/* Shared building blocks of the API authentication and security tools: byte/hash/HMAC helpers (synchronous, @noble/hashes), random
 * token generation (crypto.getRandomValues, rejection sampling), form encoding, JWT decoding, OAuth token requests, redaction and
 * the common network runner. Nothing here stores anything or talks to a Learning Mode server. */
import { reportTitle } from "@/i18n/report-words";
import { hmac } from "@noble/hashes/hmac.js";
import { md5, sha1 } from "@noble/hashes/legacy.js";
import { sha256, sha384, sha512 } from "@noble/hashes/sha2.js";
import { Opts } from "../../shared/opts";
import { effectiveHeaders, isSecretHeader, parseHttpUrl, toCurl, toRawHttp, type RequestSpec } from "./request";
import { netHooks } from "./net-tool";
import { CORS_NOTE, isFailure, previewOf, sendRequest } from "./send";
import { ERR, fail, pick, textOpt, boolOpt, numOpt, selectOpt, areaOpt, type ApiOption, type Pair } from "./spec";

export type Bytes = Uint8Array;

export const utf8 = (s: string): Bytes => new TextEncoder().encode(s);
export const fromUtf8 = (b: Bytes): string => new TextDecoder().decode(b);
export const toHex = (b: Bytes): string => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export function fromHex(s: string): Bytes {
  const t = s.replace(/\s+/g, "");
  if (!/^([0-9a-fA-F]{2})*$/.test(t)) return fail("BAD_HEX", ["Not valid hexadecimal.", "មិនមែនជាលេខ hexadecimal ត្រឹមត្រូវទេ។"]);
  return Uint8Array.from(t.match(/../g) ?? [], (h) => parseInt(h, 16));
}
export const b64 = (b: Bytes): string => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
export const b64url = (b: Bytes): string => b64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** Decodes base64 or base64url (padding optional). Returns null when it is not base64. */
export function b64decode(s: string): Bytes | null {
  const t = s.trim().replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(t) || t.length % 4 === 1) return null;
  try {
    const bin = atob(t + "=".repeat((4 - (t.length % 4)) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

export type HashName = "md5" | "sha1" | "sha256" | "sha384" | "sha512";
const HASHES = { md5, sha1, sha256, sha384, sha512 } as const;
export const hashBytes = (alg: HashName, data: Bytes): Bytes => HASHES[alg](data);
export const hmacBytes = (alg: Exclude<HashName, "md5">, key: Bytes, data: Bytes): Bytes => hmac(HASHES[alg], key, data);
export const sha256Hex = (s: string | Bytes): string => toHex(sha256(typeof s === "string" ? utf8(s) : s));

/** Constant-time comparison of two byte strings. */
export function ctEqual(a: Bytes, b: Bytes): boolean {
  let d = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) d |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return d === 0;
}

export function randomBytes(n: number): Bytes {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) crypto.getRandomValues(out.subarray(i, Math.min(n, i + 65536)));
  return out;
}
export const UNRESERVED = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
export const BASE62 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
/** Uniform random string from an alphabet (rejection sampling, no modulo bias). */
export function randomFrom(alphabet: string, n: number): string {
  const limit = 256 - (256 % alphabet.length);
  let s = "";
  while (s.length < n) {
    for (const x of randomBytes(Math.max(16, n * 2))) {
      if (x < limit) {
        s += alphabet[x % alphabet.length];
        if (s.length === n) break;
      }
    }
  }
  return s;
}
/** Deterministic PRNG (mulberry32) for simulators. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** RFC 3986 percent-encoding (also encodes ! ' ( ) *), as OAuth 1.0 requires. */
export const rfc3986 = (s: string): string =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
/** application/x-www-form-urlencoded value encoding. */
export const formEnc = (s: string): string =>
  encodeURIComponent(s)
    .replace(/%20/g, "+")
    .replace(/[!'()~*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
export const formBody = (pairs: readonly (readonly [string, string])[]): string =>
  pairs.map(([k, v]) => `${formEnc(k)}=${formEnc(v)}`).join("&");

/** Lines `name=value` or `name: value` into pairs. */
export function parsePairs(text: string, sep: RegExp = /[=:]/): [string, string][] {
  const out: [string, string][] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = sep.exec(line);
    if (!m)
      fail("BAD_LINE", ["Line is not `name{sep}value`: {line}", "បន្ទាត់មិនមែនជា `ឈ្មោះ{sep}តម្លៃ`៖ {line}"], {
        sep: m ? m[0] : "=",
        line: line.slice(0, 60),
      });
    out.push([line.slice(0, m.index).trim(), line.slice(m.index + m[0].length).trim()]);
  }
  return out;
}

export const NOTICE: Pair = [
  "Notice: everything was computed in this browser tab. Nothing you entered is stored, logged, put in history or sent to Learning Mode. Use test credentials and rotate any real secret you pasted anywhere.",
  "ចំណាំ៖ អ្វីៗត្រូវបានគណនាក្នុងផ្ទាំងកម្មវិធីរុករកនេះ។ គ្មានអ្វីដែលអ្នកបញ្ចូលត្រូវបានរក្សាទុក កត់ត្រា ដាក់ក្នុងប្រវត្តិ ឬផ្ញើទៅ Learning Mode ទេ។ ប្រើព័ត៌មានសម្ងាត់សម្រាប់សាកល្បង ហើយប្តូរសម្ងាត់ពិតដែលបានបិទភ្ជាប់។",
];

export type Section = [title: string, body: string];
/** Titled plain-text sections followed by the no-storage notice. */
export function report(parts: readonly (Section | null | undefined | false)[], notice = true): string {
  const text = parts
    .filter((p): p is Section => !!p && p[1] !== "")
    .map(([t, b]) => `## ${reportTitle(t)}\n${b}`)
    .join("\n\n");
  return notice ? `${text}\n\n${pick(NOTICE)}\n` : `${text}\n`;
}
export const bullets = (xs: readonly string[]): string => xs.map((x) => `- ${x}`).join("\n");

/** Keeps the first/last characters of a secret. */
export function maskSecret(s: string, keepStart = 0, keepEnd = 4): string {
  if (s.length <= keepStart + keepEnd + 2) return "*".repeat(Math.max(s.length, 4));
  return s.slice(0, keepStart) + "*".repeat(Math.min(s.length - keepStart - keepEnd, 24)) + s.slice(s.length - keepEnd);
}

// ---------------------------------------------------------------- option helpers (every option carries its own bilingual description)
export const T = (name: string, def: string, en: string, kh: string): ApiOption => textOpt(name, def, [en, kh]);
export const P = (name: string, def: string, en: string, kh: string): ApiOption => ({
  name,
  type: "password",
  default: def,
  desc: [en, kh],
});
export const S = (name: string, values: readonly string[], def: string, en: string, kh: string): ApiOption =>
  selectOpt(name, values, def, [en, kh]);
export const B = (name: string, def: boolean, en: string, kh: string): ApiOption => boolOpt(name, def, [en, kh]);
export const N = (name: string, def: number, min: number, max: number, en: string, kh: string): ApiOption =>
  numOpt(name, def, min, max, [en, kh]);
export const A = (name: string, def: string, en: string, kh: string): ApiOption => areaOpt(name, def, [en, kh]);
export const REDACT = B("redact", false, "Replace secrets in the output with placeholders.", "ជំនួសសម្ងាត់ក្នុងលទ្ធផលដោយ placeholder។");
export const REDACT_ON = B("redact", true, "Replace secrets in the output with placeholders.", "ជំនួសសម្ងាត់ក្នុងលទ្ធផលដោយ placeholder។");

// ---------------------------------------------------------------- JWT (decode only, verification is explicit)
export interface JwtParts {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signingInput: string;
  signature: Bytes;
  raw: [string, string, string];
}
export function decodeJwt(token: string): JwtParts {
  const t = token.trim().replace(/^Bearer\s+/i, "");
  const parts = t.split(".");
  if (parts.length !== 3)
    return fail(
      "BAD_JWT",
      [
        "A JWT has exactly three dot-separated parts (found {n}). Encrypted JWE tokens (five parts) cannot be inspected.",
        "JWT មាន ៣ ផ្នែកដែលបំបែកដោយចុច (រកឃើញ {n})។ JWE (៥ ផ្នែក) មិនអាចពិនិត្យបានទេ។",
      ],
      { n: parts.length },
    );
  const dec = (s: string, what: string): Record<string, unknown> => {
    const bytes = b64decode(s);
    if (!bytes) return fail("BAD_JWT", ["The {what} is not valid base64url.", "{what} មិនមែនជា base64url ត្រឹមត្រូវទេ។"], { what });
    try {
      const v = JSON.parse(fromUtf8(bytes)) as unknown;
      if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("not an object");
      return Object.assign(Object.create(null) as Record<string, unknown>, v);
    } catch {
      return fail("BAD_JWT", ["The {what} is not a JSON object.", "{what} មិនមែនជា JSON object ទេ។"], { what });
    }
  };
  return {
    header: dec(parts[0], "header"),
    payload: dec(parts[1], "payload"),
    signingInput: `${parts[0]}.${parts[1]}`,
    signature: b64decode(parts[2]) ?? new Uint8Array(),
    raw: [parts[0], parts[1], parts[2]],
  };
}
export const isoOf = (sec: number): string => {
  const d = new Date(sec * 1000);
  return Number.isFinite(d.getTime()) ? d.toISOString() : "invalid";
};
export function humanDuration(totalSec: number): string {
  let s = Math.abs(Math.round(totalSec));
  const units: [string, number][] = [
    ["d", 86400],
    ["h", 3600],
    ["m", 60],
    ["s", 1],
  ];
  const out: string[] = [];
  for (const [u, n] of units) {
    const q = Math.floor(s / n);
    if (q || (u === "s" && !out.length)) out.push(`${q}${u}`);
    s -= q * n;
  }
  return out.join(" ");
}

// ---------------------------------------------------------------- redaction and rendering of a request
const SECRET_FORM_KEYS =
  /^(client_secret|password|code_verifier|refresh_token|assertion|code|subject_token|device_code|access_token|api_key|apikey|token|secret)$/i;
/** Copy of the spec with every secret replaced (headers, basic auth, secret form fields, secret query values). */
export function redactSpec(spec: RequestSpec): RequestSpec {
  const headers = effectiveHeaders(spec).map((h) =>
    isSecretHeader(h.name)
      ? { name: h.name, value: h.value.replace(/^(\S+\s+)?.*$/s, (_m, scheme: string | undefined) => `${scheme ?? ""}<redacted>`) }
      : h,
  );
  let body = spec.body;
  if (body.kind === "form" && body.text)
    body = {
      ...body,
      text: body.text
        .split("&")
        .map((kv) => (SECRET_FORM_KEYS.test(kv.split("=")[0] ?? "") ? `${kv.split("=")[0]}=<redacted>` : kv))
        .join("&"),
    };
  let url = spec.url;
  try {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()])
      if (SECRET_FORM_KEYS.test(k) || /key|token|secret|sig/i.test(k)) u.searchParams.set(k, "<redacted>");
    url = u.toString().replace(/%3Credacted%3E/g, "<redacted>");
  } catch {
    /* keep */
  }
  const { auth: _auth, ...rest } = spec;
  void _auth;
  return { ...rest, url, headers, body, opts: { ...spec.opts, cookie: spec.opts.cookie ? "<redacted>" : undefined } };
}
const jsStr = (s: string): string => JSON.stringify(s);
/** Same request as cURL, raw HTTP and a JavaScript fetch snippet. */
export function renderRequest(spec: RequestSpec, redact: boolean): { curl: string; http: string; fetch: string; shown: RequestSpec } {
  const shown = redact ? redactSpec(spec) : { ...spec, headers: effectiveHeaders(spec), auth: undefined };
  const headers = Object.fromEntries(shown.headers.map((h) => [h.name, h.value]));
  const hasBody = shown.body.kind !== "none" && shown.method !== "GET" && shown.method !== "HEAD";
  const fetchSrc =
    `const res = await fetch(${jsStr(shown.url)}, {\n  method: ${jsStr(shown.method)},\n  headers: ${JSON.stringify(headers, null, 2).replace(/\n/g, "\n  ")},` +
    (hasBody ? `\n  body: ${jsStr(shown.body.text ?? "")},` : "") +
    `\n});\nconsole.log(res.status, await res.text());`;
  return { curl: toCurl(shown, { multiline: true }), http: toRawHttp(shown).replace(/\r\n/g, "\n"), fetch: fetchSrc, shown };
}

// ---------------------------------------------------------------- OAuth 2.0 token requests
export const GRANTS = [
  "authorization_code",
  "client_credentials",
  "refresh_token",
  "password",
  "device_code",
  "jwt-bearer",
  "token-exchange",
] as const;
export type Grant = (typeof GRANTS)[number];
const GRANT_URN: Record<Grant, string> = {
  authorization_code: "authorization_code",
  client_credentials: "client_credentials",
  refresh_token: "refresh_token",
  password: "password",
  device_code: "urn:ietf:params:oauth:grant-type:device_code",
  "jwt-bearer": "urn:ietf:params:oauth:grant-type:jwt-bearer",
  "token-exchange": "urn:ietf:params:oauth:grant-type:token-exchange",
};
export interface TokenReq {
  grant: Grant;
  tokenUrl: string;
  clientId: string;
  clientSecret: string;
  clientAuth: "basic" | "post" | "none";
  scope: string;
  code: string;
  redirectUri: string;
  codeVerifier: string;
  refreshToken: string;
  username: string;
  password: string;
  assertion: string;
  deviceCode: string;
  subjectToken: string;
  audience: string;
}
export const need = (v: string, name: string): string =>
  v.trim() ? v : fail("MISSING_FIELD", ["`{name}` is required for this request.", "ត្រូវការ `{name}` សម្រាប់សំណើនេះ។"], { name });

export function buildTokenRequest(r: TokenReq): { spec: RequestSpec; warnings: string[] } {
  const warnings: string[] = [];
  const u = parseHttpUrl(need(r.tokenUrl, "tokenUrl"));
  if (u.protocol !== "https:" && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname))
    warnings.push("The token endpoint is not HTTPS: OAuth 2.0 requires TLS (RFC 6749 section 3.2).");
  const p: [string, string][] = [["grant_type", GRANT_URN[r.grant]]];
  switch (r.grant) {
    case "authorization_code":
      p.push(["code", need(r.code, "code")], ["redirect_uri", need(r.redirectUri, "redirectUri")]);
      if (r.codeVerifier) p.push(["code_verifier", r.codeVerifier]);
      else warnings.push("No code_verifier: public clients must use PKCE (RFC 7636, required by OAuth 2.1).");
      break;
    case "client_credentials":
      if (r.scope) p.push(["scope", r.scope]);
      if (r.clientAuth === "none")
        warnings.push("The client credentials grant needs a confidential client: use basic or post authentication.");
      break;
    case "refresh_token":
      p.push(["refresh_token", need(r.refreshToken, "refreshToken")]);
      if (r.scope) p.push(["scope", r.scope]);
      break;
    case "password":
      p.push(["username", need(r.username, "username")], ["password", need(r.password, "password")]);
      if (r.scope) p.push(["scope", r.scope]);
      warnings.push("The resource owner password grant is removed from OAuth 2.1 (RFC 9700): prefer authorization code with PKCE.");
      break;
    case "device_code":
      p.push(["device_code", need(r.deviceCode, "deviceCode")]);
      break;
    case "jwt-bearer":
      p.push(["assertion", need(r.assertion, "assertion")]);
      if (r.scope) p.push(["scope", r.scope]);
      break;
    case "token-exchange":
      p.push(
        ["subject_token", need(r.subjectToken, "subjectToken")],
        ["subject_token_type", "urn:ietf:params:oauth:token-type:access_token"],
      );
      if (r.audience) p.push(["audience", r.audience]);
      if (r.scope) p.push(["scope", r.scope]);
      break;
  }
  const spec: RequestSpec = {
    method: "POST",
    url: u.toString(),
    headers: [{ name: "Accept", value: "application/json" }],
    body: { kind: "form", text: "" },
    opts: {},
    warnings: [],
  };
  if (r.clientAuth === "basic") {
    // RFC 6749 section 2.3.1: id and secret are form-urlencoded before the Basic encoding.
    spec.auth = { type: "basic", user: formEnc(need(r.clientId, "clientId")), pass: formEnc(r.clientSecret) };
    if (!r.clientSecret) warnings.push("Basic client authentication without a client secret: use `none` for public clients.");
  } else {
    p.push(["client_id", need(r.clientId, "clientId")]);
    if (r.clientAuth === "post") p.push(["client_secret", need(r.clientSecret, "clientSecret")]);
  }
  spec.body = { kind: "form", text: formBody(p) };
  return { spec, warnings };
}
export const TOKEN_OPTS: ApiOption[] = [
  T("tokenUrl", "", "Token endpoint URL (HTTPS).", "URL នៃ token endpoint (HTTPS)។"),
  T("clientId", "", "OAuth client identifier.", "លេខសម្គាល់ OAuth client។"),
  P("clientSecret", "", "OAuth client secret (use a test value; never stored).", "OAuth client secret (ប្រើតម្លៃសាកល្បង មិនរក្សាទុកទេ)។"),
  S(
    "clientAuth",
    ["basic", "post", "none"],
    "basic",
    "How the client authenticates: HTTP Basic header, secret in the form body, or none (public client).",
    "របៀប client បញ្ជាក់ខ្លួន៖ Basic header, secret ក្នុង form body ឬគ្មាន (public client)។",
  ),
  T("scope", "", "Space-separated scopes.", "scope បំបែកដោយដកឃ្លា។"),
  S("output", ["all", "curl", "http", "fetch"], "all", "Which rendering to print.", "ទម្រង់ដែលត្រូវបង្ហាញ។"),
  REDACT,
];
export const tokenOptsFrom = (o: Opts, grant: Grant): TokenReq => ({
  grant,
  tokenUrl: o.str("tokenUrl", "") ?? "",
  clientId: o.str("clientId", "") ?? "",
  clientSecret: o.str("clientSecret", "") ?? "",
  clientAuth: o.choice("clientAuth", ["basic", "post", "none"] as const, "basic"),
  scope: (o.str("scope", "") ?? "").trim(),
  code: o.str("code", "") ?? "",
  redirectUri: o.str("redirectUri", "") ?? "",
  codeVerifier: o.str("codeVerifier", "") ?? "",
  refreshToken: o.str("refreshToken", "") ?? "",
  username: o.str("username", "") ?? "",
  password: o.str("password", "") ?? "",
  assertion: o.str("assertion", "") ?? "",
  deviceCode: o.str("deviceCode", "") ?? "",
  subjectToken: o.str("subjectToken", "") ?? "",
  audience: o.str("audience", "") ?? "",
});
export function tokenReport(r: TokenReq, o: Opts, extra: Section[] = []): string {
  const { spec, warnings } = buildTokenRequest(r);
  const redact = o.bool("redact", false);
  const view = renderRequest(spec, redact);
  const which = o.choice("output", ["all", "curl", "http", "fetch"] as const, "all");
  return report([
    ...extra,
    (which === "all" || which === "curl") && ["cURL", view.curl],
    (which === "all" || which === "http") && ["HTTP request", view.http],
    (which === "all" || which === "fetch") && ["JavaScript fetch", view.fetch],
    warnings.length ? ["Warnings", bullets(warnings)] : null,
    [
      "Next",
      "Send this from a trusted backend (confidential clients) and never put client_secret in browser code. The response contains access_token, token_type, expires_in and optionally refresh_token and id_token.",
    ],
  ]);
}

// ---------------------------------------------------------------- network runner shared by the testers
export const NET_OPTS: ApiOption[] = [
  B("dryRun", false, "Only build the request and show its cURL; nothing is sent.", "គ្រាន់តែបង្កើតសំណើ និងបង្ហាញ cURL គ្មានអ្វីត្រូវបានផ្ញើទេ។"),
  REDACT_ON,
  N("timeoutMs", 10000, 500, 30000, "Maximum wait for the response in milliseconds.", "រយៈពេលអតិបរមារង់ចាំការឆ្លើយតប គិតជាមិល្លីវិនាទី។"),
];
export interface NetStep {
  label: string;
  spec: RequestSpec;
}
export interface NetOutcome {
  label: string;
  status?: number;
  failed?: string;
  headers: Record<string, string>;
  bodyText: string;
  timeMs: number;
}
/** Previews (always) and sends (unless dryRun) up to a handful of requests sequentially. */
export async function runNetwork(steps: NetStep[], o: Opts): Promise<{ text: string; outcomes: NetOutcome[] }> {
  const dry = o.bool("dryRun", false);
  const redact = o.bool("redact", true);
  const parts: Section[] = [];
  const outcomes: NetOutcome[] = [];
  for (const s of steps) {
    const pv = previewOf(s.spec);
    const view = renderRequest(s.spec, redact);
    parts.push([
      `${s.label}: request`,
      `${view.curl}\n\nTarget: ${pv.target.host} (${pv.target.kind})${pv.notes.length ? "\n" + bullets(pv.notes) : ""}`,
    ]);
    if (dry) continue;
    const r = await sendRequest(s.spec, {
      timeoutMs: o.int("timeoutMs", 10000, 500, 30000),
      maxBodyBytes: 200_000,
      ...(netHooks.fetchImpl ? { fetchImpl: netHooks.fetchImpl } : {}),
    });
    if (isFailure(r)) {
      outcomes.push({ label: s.label, failed: r.kind, headers: {}, bodyText: "", timeMs: r.timeMs });
      parts.push([`${s.label}: failed (${r.kind})`, `${r.message}\n\n${pick(CORS_NOTE)}`]);
    } else {
      const headers = Object.fromEntries(r.headers.map((h) => [h.name.toLowerCase(), h.value]));
      outcomes.push({ label: s.label, status: r.status, headers, bodyText: r.bodyText, timeMs: r.timeMs });
      const shownHeaders = r.headers.map((h) => `${h.name}: ${isSecretHeader(h.name) ? "<redacted>" : h.value}`).join("\n");
      parts.push([
        `${s.label}: response`,
        `HTTP ${r.status} ${r.statusText} in ${r.timeMs} ms (${r.bodyBytes} bytes${r.truncated ? ", truncated" : ""})\n${shownHeaders}${r.notes.length ? "\n" + bullets(r.notes) : ""}`,
      ]);
    }
  }
  if (dry)
    parts.push([
      "Dry run",
      pick([
        "Nothing was sent. Turn off dryRun to send the request from your browser (the target must allow CORS).",
        "គ្មានអ្វីត្រូវបានផ្ញើទេ។ បិទ dryRun ដើម្បីផ្ញើសំណើពីកម្មវិធីរុករករបស់អ្នក (គោលដៅត្រូវអនុញ្ញាត CORS)។",
      ]),
    ]);
  return { text: report(parts), outcomes };
}

export const need2 = (cond: boolean, en: string, kh: string): void => {
  if (!cond) fail("INVALID_INPUT", ERR.badInput, { detail: pick([en, kh]) });
};
