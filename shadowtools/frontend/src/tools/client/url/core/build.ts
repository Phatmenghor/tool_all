/* Builders shared by the generator and formatting tools: URL assembly with per-component encoding, relative reference generation,
 * slugs and canonical URL selection. */
import { toAsciiHost } from "./info";
import { fail } from "./errors";
import { NORM_OFF, transform, type Norm } from "./normalize";
import { ALLOWED, encodeComponent, isIPv6, parseUri, recomposeUri, resolveReference, type UriParts } from "./rfc3986";
import { MASK, parseQuery, queryEncode, serializeQuery, type QueryStyle } from "./url-common";

const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*$/;

export interface BuildParts {
  scheme: string;
  username?: string;
  password?: string;
  host?: string;
  port?: string;
  path?: string;
  /** Already decoded key/value pairs. */
  params?: readonly { key: string; value: string; hasEquals?: boolean }[];
  /** Raw query text, used when `params` is absent. */
  rawQuery?: string;
  fragment?: string;
  queryStyle?: QueryStyle;
  /** Hide the password in the output. */
  maskPassword?: boolean;
  /** Convert Unicode hosts to Punycode. */
  idn?: boolean;
}

/** Assembles a URI from parts, percent-encoding each component for its own character set. Throws bilingual errors on bad parts. */
export function buildUri(b: BuildParts): string {
  const scheme = b.scheme.trim().replace(/:$/, "").toLowerCase();
  if (!SCHEME.test(scheme)) fail("badScheme", { scheme: b.scheme });
  const p: UriParts = { scheme, path: "" };
  const host = b.host?.trim() ?? "";
  if (host !== "") {
    let h = host;
    if (h.includes(":") && !h.startsWith("[")) {
      if (!isIPv6(h)) fail("badHost", { host });
      h = `[${h}]`;
    } else if (b.idn !== false && !h.startsWith("[") && /[^\x00-\x7f]/.test(h)) h = toAsciiHost(h);
    if (/[\s/?#@\\]/.test(h)) fail("badHost", { host });
    const port = b.port?.trim() ?? "";
    if (port !== "" && (!/^\d{1,5}$/.test(port) || Number(port) > 65535)) fail("badPort", { port });
    p.host = h;
    if (port !== "") p.port = port;
    const user = b.username ?? "";
    const pass = b.password ?? "";
    if (user !== "" || pass !== "") {
      const u = encodeComponent(user, "userinfo", false).replace(/:/g, "%3A");
      p.userinfo = pass !== "" ? `${u}:${b.maskPassword ? MASK : encodeComponent(pass, "userinfo", false)}` : u;
    }
    p.authority = `${p.userinfo !== undefined ? `${p.userinfo}@` : ""}${h}${p.port !== undefined ? `:${p.port}` : ""}`;
  }
  let path = b.path ?? "";
  path = path
    .split("/")
    .map((s) => encodeComponent(s, "segment"))
    .join("/");
  if (p.authority !== undefined && path !== "" && !path.startsWith("/")) path = `/${path}`;
  p.path = path;
  const q = b.params ? serializeQuery(b.params, b.queryStyle ?? "rfc3986") : encodeComponent(b.rawQuery ?? "", "query");
  if (q !== "") p.query = q;
  if (b.fragment !== undefined && b.fragment !== "") p.fragment = encodeComponent(b.fragment, "fragment");
  return recomposeUri(p);
}

/** Relative reference that resolves to `target` against `base` (RFC 3986 section 5). Falls back to the absolute URI when the origins differ. */
export function relativize(base: string, target: string, style: "relative" | "absolutePath" | "networkPath" = "relative"): string {
  const B = parseUri(base);
  const T = parseUri(target);
  const tail = (t: UriParts): string => `${t.query !== undefined ? `?${t.query}` : ""}${t.fragment !== undefined ? `#${t.fragment}` : ""}`;
  if (T.scheme === undefined || B.scheme === undefined || T.scheme.toLowerCase() !== B.scheme.toLowerCase()) return target;
  if ((T.authority ?? "").toLowerCase() !== (B.authority ?? "").toLowerCase())
    return style === "networkPath" ? `//${T.authority ?? ""}${T.path}${tail(T)}` : target;
  if (style === "networkPath") return `//${T.authority ?? ""}${T.path}${tail(T)}`;
  if (style === "absolutePath") return `${T.path === "" ? "/" : T.path}${tail(T)}`;
  if (T.path === B.path) {
    if (T.query === B.query)
      return T.fragment !== undefined ? `#${T.fragment}` : T.query !== undefined ? `?${T.query}` : lastSegment(B.path) || "./";
    if (T.query !== undefined) return `?${T.query}${T.fragment !== undefined ? `#${T.fragment}` : ""}`;
    return (lastSegment(T.path) || "./") + tail(T);
  }
  const bDir = B.path
    .slice(0, B.path.lastIndexOf("/") + 1)
    .split("/")
    .slice(1, -1);
  const tAll = T.path.split("/").slice(1);
  const tFile = tAll.pop() ?? "";
  let i = 0;
  while (i < bDir.length && i < tAll.length && bDir[i] === tAll[i]) i += 1;
  let rel = "../".repeat(bDir.length - i) + [...tAll.slice(i), tFile].join("/");
  if (rel === "") rel = "./";
  if (/^[^/]*:/.test(rel)) rel = `./${rel}`;
  if (!T.path.startsWith("/") || rel.startsWith("//")) return target;
  return rel + tail(T);
}

const lastSegment = (path: string): string => path.slice(path.lastIndexOf("/") + 1);

/** Resolves a reference; invalid bases throw a bilingual error. */
export function absolutize(base: string, ref: string, strict = true): string {
  if (parseUri(base).scheme === undefined) fail("baseNeedsScheme");
  return resolveReference(base, ref, strict);
}

// ------------------------------------------------------------------------------------------------- slugs
const STOP = new Set(
  "a an and are as at be but by for from if in into is it of on or so that the their then there these they this to was will with".split(
    " ",
  ),
);
const MAP: Record<string, string> = { ß: "ss", æ: "ae", œ: "oe", ø: "o", đ: "d", ð: "d", þ: "th", ł: "l", ı: "i", ŋ: "ng", ħ: "h" };

export interface SlugOpts {
  separator: string;
  lowercase: boolean;
  maxLength: number;
  stopWords: boolean;
  /** Strip accents (NFKD) and map special letters to ASCII. */
  transliterate: boolean;
  /** Keep letters and digits of any script (Khmer, Cyrillic, CJK). When false only ASCII remains. */
  unicode: boolean;
}

export function slugify(text: string, o: SlugOpts): string {
  let s = text.normalize("NFKC");
  if (o.transliterate) {
    s = s.normalize("NFKD").replace(/\p{M}/gu, "");
    s = Array.from(s, (c) => MAP[c.toLowerCase()] ?? c).join("");
  }
  if (o.lowercase) s = s.toLowerCase();
  const re = o.unicode ? /[^\p{L}\p{N}\p{M}]+/gu : /[^A-Za-z0-9]+/g;
  let words = s.replace(re, " ").trim().split(/\s+/).filter(Boolean);
  if (o.stopWords && words.length > 1) {
    const kept = words.filter((w) => !STOP.has(w.toLowerCase()));
    if (kept.length) words = kept;
  }
  let slug = words.join(o.separator);
  if (o.maxLength > 0 && slug.length > o.maxLength) {
    slug = slug.slice(0, o.maxLength);
    const cut = slug.lastIndexOf(o.separator);
    if (cut > o.maxLength / 2 && o.separator !== "") slug = slug.slice(0, cut);
    slug = slug.replace(new RegExp(`(${o.separator.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})+$`), "");
  }
  return slug;
}

// ------------------------------------------------------------------------------------------------- canonical
export interface CanonicalOpts {
  https: boolean;
  www: "keep" | "add" | "remove";
  trailingSlash: "keep" | "add" | "remove";
  stripTracking: boolean;
  sortQuery: boolean;
  stripFragment: boolean;
  removeIndex: boolean;
  lowercasePath: boolean;
  /** When not empty only these parameters are kept. */
  allowParams: readonly string[];
}

const INDEX = /\/(index|default)\.(html?|php[0-9]?|aspx?|jsp|cfm)$/i;

export function canonicalize(raw: string, c: CanonicalOpts): { url: string; changes: string[] } {
  let text = raw.trim();
  const changes: string[] = [];
  const p = parseUri(text);
  if (c.allowParams.length && p.query !== undefined) {
    const keep = new Set(c.allowParams);
    const kept = parseQuery(p.query, false).filter((q) => keep.has(q.key));
    const next = kept.map((q) => `${q.rawKey}${q.hasEquals ? `=${q.rawValue}` : ""}`).join("&");
    if (next !== p.query) changes.push("keptAllowedParams");
    if (next === "") delete p.query;
    else p.query = next;
  }
  if (c.removeIndex && INDEX.test(p.path)) {
    p.path = p.path.replace(INDEX, "/");
    changes.push("removedIndexFile");
  }
  if (c.lowercasePath && p.path !== p.path.toLowerCase()) {
    p.path = p.path.toLowerCase();
    changes.push("lowercasedPath");
  }
  text = recomposeUri(p);
  const n: Norm = {
    ...NORM_OFF,
    lowerScheme: true,
    lowerHost: true,
    removeDefaultPort: true,
    decodeUnreserved: true,
    upperEscapes: true,
    dotSegments: true,
    dupSlashes: true,
    emptyPath: true,
    protocol: c.https ? "https" : "keep",
    www: c.www,
    trailingSlash: c.trailingSlash,
    removeTracking: c.stripTracking,
    sortQuery: c.sortQuery,
    fragment: c.stripFragment ? "remove" : "keep",
  };
  const r = transform(text, n);
  return { url: r.url, changes: [...changes, ...r.changes] };
}

export { ALLOWED, queryEncode };
