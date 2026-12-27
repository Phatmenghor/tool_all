/* Shared URL helpers: hostile-input-safe line reading (100,000 line cap), WHATWG parsing, masking of credentials and sensitive
 * query parameters, and a tolerant query-string codec that keeps order, duplicates and empty values. */
import { LIMITS, fail } from "./errors";
import { decodeUnreservedEscapes, parseUri, pctDecode, pctEncode, recomposeUri, splitAuthority, ALPHA, DIGIT, UNRESERVED } from "./rfc3986";

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** Rejects NUL bytes and replaces lone surrogates so later JSON, CSV and URL writers never see invalid text. */
export function cleanText(text: string): string {
  if (text.includes("\0")) fail("invalidCharacter", { char: "NUL" });
  return text.replace(LONE_SURROGATE, "\uFFFD");
}

/** Reads one value per line: blank lines are dropped, every line is capped at LIMITS.maxLine, the list at LIMITS.maxItems. */
export function readLines(text: string, trim = true, required = true): string[] {
  const out: string[] = [];
  const all = cleanText(text).split(/\r\n|\r|\n/);
  for (let i = 0; i < all.length; i += 1) {
    const s = trim ? all[i].trim() : all[i];
    if (s === "") continue;
    if (s.length > LIMITS.maxLine) fail("lineTooLong", { line: i + 1, max: LIMITS.maxLine });
    out.push(s);
    if (out.length > LIMITS.maxItems) fail("tooManyLines", { max: LIMITS.maxItems });
  }
  if (required && out.length === 0) fail("emptyList");
  return out;
}

/** One non-empty value (a single URL): trims, rejects NUL, caps the length. */
export function readOne(text: string, name = "url"): string {
  const s = cleanText(text).trim();
  if (s === "") fail("emptyInput", { name });
  if (s.length > LIMITS.maxLine * 8) fail("lineTooLong", { line: 1, max: LIMITS.maxLine * 8 });
  return s;
}

/** Caps long result lists so a report with 100,000 rows stays readable. */
export const RESULT_CAP = 1000;
export function capRows<T>(rows: readonly T[]): { results: T[]; truncated: boolean } {
  return { results: rows.slice(0, RESULT_CAP), truncated: rows.length > RESULT_CAP };
}

// ------------------------------------------------------------------------------------------------- WHATWG
/** Parses with the WHATWG URL class; null when the browser engine rejects the input. */
export function parseWhatwg(input: string, base?: string): URL | null {
  try {
    return new URL(input, base);
  } catch {
    return null;
  }
}

const HAS_SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
/** Adds `https://` when the text has no scheme and does not start with a slash (so "example.com/a" works). */
export function withScheme(input: string, scheme = "https"): string {
  if (HAS_SCHEME.test(input) && !/^[A-Za-z0-9.-]+:\d+(?:[/?#]|$)/.test(input)) return input;
  if (input.startsWith("//")) return `${scheme}:${input}`;
  return `${scheme}://${input}`;
}

/** WHATWG parse for a line that may lack a scheme. */
export function parseLoose(input: string, scheme = "https"): URL | null {
  return parseWhatwg(withScheme(input.trim(), scheme));
}

export const SPECIAL_SCHEMES = ["http", "https", "ftp", "ws", "wss", "file"] as const;
export const isSpecialScheme = (s: string): boolean => (SPECIAL_SCHEMES as readonly string[]).includes(s.replace(/:$/, "").toLowerCase());

// ------------------------------------------------------------------------------------------------- masking
const SENSITIVE_CONTAINS = [
  "password",
  "passwd",
  "passphrase",
  "pwd",
  "secret",
  "token",
  "apikey",
  "accesskey",
  "privatekey",
  "auth",
  "signature",
  "session",
  "credential",
  "jwt",
  "otp",
  "bearer",
  "cookie",
  "xamzsignature",
  "xamzcredential",
  "xamzsecuritytoken",
];
const SENSITIVE_EXACT = new Set(["sig", "key", "sid", "code", "pass", "pw", "ticket", "hmac", "hash"]);

/** True for parameter names that usually carry a credential, token, signature or secret (heuristic by name only). */
export function isSensitiveParam(name: string): boolean {
  const n = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  return SENSITIVE_EXACT.has(n) || SENSITIVE_CONTAINS.some((s) => n.includes(s));
}

export const MASK = "***";

/** Masks the password of `user:pass@` and the value of every sensitive query/fragment parameter in a URL string. Works on raw text. */
export function maskUrl(url: string, opts: { credentials?: boolean; params?: boolean } = {}): string {
  const { credentials = true, params = true } = opts;
  const p = parseUri(url);
  if (credentials && p.userinfo !== undefined) {
    const colon = p.userinfo.indexOf(":");
    const user = colon >= 0 ? p.userinfo.slice(0, colon) : p.userinfo;
    const a = splitAuthority(p.authority ?? "");
    p.userinfo = colon >= 0 ? `${user}:${MASK}` : user;
    p.authority = `${p.userinfo}@${a.host}${a.port !== undefined ? `:${a.port}` : ""}`;
  }
  if (params) {
    if (p.query !== undefined) p.query = maskQueryText(p.query);
    if (p.fragment !== undefined && p.fragment.includes("=")) p.fragment = maskQueryText(p.fragment);
  }
  return recomposeUri(p);
}

/** Masks sensitive values inside a raw `a=1&b=2` text. */
export function maskQueryText(qs: string): string {
  return qs
    .split("&")
    .map((seg) => {
      const eq = seg.indexOf("=");
      if (eq < 0) return seg;
      const key = seg.slice(0, eq);
      return isSensitiveParam(queryDecode(key, true)) ? `${key}=${MASK}` : seg;
    })
    .join("&");
}

/** Masks a free-form text: every URL-looking token has its credentials and sensitive parameters hidden. */
export function maskInText(text: string): string {
  return text.replace(/[A-Za-z][A-Za-z0-9+.-]*:\/\/[^\s"'<>]+/g, (m) => maskUrl(m));
}

// ------------------------------------------------------------------------------------------------- query codec
export interface QueryPair {
  /** Decoded name and value. */
  key: string;
  value: string;
  /** Original undecoded text. */
  rawKey: string;
  rawValue: string;
  /** False for `?flag` (no equals sign). */
  hasEquals: boolean;
}

/** Percent-decodes query text; malformed escapes stay literal. `plus` turns "+" into a space (form encoding). */
export function queryDecode(s: string, plus = true): string {
  return pctDecode(plus ? s.replace(/\+/g, " ") : s).text;
}

/** Parses a query string (without the leading `?`), keeping order, duplicates, empty names and values. */
export function parseQuery(qs: string, plus = true): QueryPair[] {
  const q = qs.startsWith("?") ? qs.slice(1) : qs;
  if (q === "") return [];
  const out: QueryPair[] = [];
  for (const seg of q.split("&")) {
    if (seg === "") continue;
    const eq = seg.indexOf("=");
    const rawKey = eq < 0 ? seg : seg.slice(0, eq);
    const rawValue = eq < 0 ? "" : seg.slice(eq + 1);
    out.push({ key: queryDecode(rawKey, plus), value: queryDecode(rawValue, plus), rawKey, rawValue, hasEquals: eq >= 0 });
  }
  return out;
}

export type QueryStyle = "rfc3986" | "form";
const UNRES_SET = new Set(Array.from(UNRESERVED, (c) => c.charCodeAt(0)));
const FORM_SET = new Set(Array.from(`${ALPHA}${DIGIT}*-._`, (c) => c.charCodeAt(0)));

/** Encodes one query name or value: `rfc3986` keeps unreserved only (space is %20), `form` keeps `*-._` and writes a space as "+". */
export function queryEncode(s: string, style: QueryStyle = "rfc3986"): string {
  if (style === "form")
    return s
      .split(" ")
      .map((x) => pctEncode(x, FORM_SET))
      .join("+");
  return pctEncode(s, UNRES_SET);
}

/** Serializes decoded pairs. Pairs without `=` stay flags when `hasEquals` is false. */
export function serializeQuery(
  pairs: readonly { key: string; value: string; hasEquals?: boolean }[],
  style: QueryStyle = "rfc3986",
): string {
  return pairs
    .map((p) =>
      p.hasEquals === false && p.value === "" ? queryEncode(p.key, style) : `${queryEncode(p.key, style)}=${queryEncode(p.value, style)}`,
    )
    .join("&");
}

/** Query text from a URL or query string input: a full URL gives its query, otherwise the text is the query itself. */
export function queryOf(input: string): string {
  const s = input.trim();
  if (s.startsWith("?")) return s.slice(1);
  if (HAS_SCHEME.test(s) || s.includes("://") || s.startsWith("/") || s.includes("?")) {
    const p = parseUri(s);
    if (p.query !== undefined) return p.query;
    if (!s.includes("=")) return "";
  }
  return s.split("#")[0];
}

/** Replaces the query of a URL string (keeps everything else byte for byte). */
export function withQuery(url: string, query: string | undefined): string {
  const p = parseUri(url);
  if (query === undefined || query === "") delete p.query;
  else p.query = query;
  return recomposeUri(p);
}

/** Cheap structural summary of a URL string used by many tools (RFC 3986 view, never throws). */
export function describeUri(url: string): {
  scheme: string;
  host: string;
  port: string;
  path: string;
  query: string;
  fragment: string;
  userinfo: string;
} {
  const p = parseUri(url);
  return {
    scheme: p.scheme ?? "",
    host: p.host ?? "",
    port: p.port ?? "",
    path: p.path,
    query: p.query ?? "",
    fragment: p.fragment ?? "",
    userinfo: p.userinfo ?? "",
  };
}

/** Normalizes escapes of unreserved characters (re-export for tools that only need that). */
export const tidyEscapes = decodeUnreservedEscapes;

const NOT_PRETTY = /[\p{C}\p{Z}\u200e\u200f\u202a-\u202e\u2066-\u2069]/u;
/** Decodes runs of %XX that form valid UTF-8 non-ASCII text (for reading); control, space and bidi characters stay encoded. */
export function prettifyEscapes(s: string): string {
  return s.replace(/(?:%[89A-Fa-f][0-9A-Fa-f])+/g, (run) => {
    try {
      const bytes = Uint8Array.from(run.match(/%../g) as string[], (h) => parseInt(h.slice(1), 16));
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return NOT_PRETTY.test(text) ? run : text;
    } catch {
      return run;
    }
  });
}
