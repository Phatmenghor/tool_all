/* Query sources: a line that is either a full URL / reference or a bare query string, parsed into editable pairs and rendered back
 * without touching anything outside the query (scheme, host, path and fragment stay byte for byte). */
import { parseUri, recomposeUri, type UriParts } from "./rfc3986";
import { parseQuery, queryEncode, queryOf, type QueryStyle } from "./url-common";

/** One parameter: decoded key/value plus the exact serialized text (`raw`). */
export interface RP {
  key: string;
  value: string;
  raw: string;
  hasEquals: boolean;
}

export interface Src {
  /** Parsed URL parts when the line is a URL or reference; null for a bare query string. */
  parts: UriParts | null;
  /** Bare query started with ?. */
  leadingQ: boolean;
  pairs: RP[];
}

const looksLikeUrl = (s: string): boolean =>
  /^[A-Za-z][A-Za-z0-9+.-]*:/.test(s) ||
  s.startsWith("/") ||
  s.startsWith("//") ||
  s.includes("?") ||
  s.includes("#") ||
  /^[^=&?#/]+\.[A-Za-z]{2,}(\/|$)/.test(s);

export function readSrc(line: string, plus = true): Src {
  const s = line.trim();
  const isUrl = looksLikeUrl(s) && !s.startsWith("?");
  const q = isUrl ? (parseUri(s).query ?? "") : s.replace(/^\?/, "");
  return {
    parts: isUrl ? parseUri(s) : null,
    leadingQ: !isUrl && s.startsWith("?"),
    pairs: parseQuery(q, plus).map((p) => ({
      key: p.key,
      value: p.value,
      hasEquals: p.hasEquals,
      raw: p.hasEquals ? `${p.rawKey}=${p.rawValue}` : p.rawKey,
    })),
  };
}

/** Creates a new pair with the chosen encoding style. */
export const newPair = (key: string, value: string, style: QueryStyle = "rfc3986", hasEquals = true): RP => ({
  key,
  value,
  hasEquals,
  raw: hasEquals || value !== "" ? `${queryEncode(key, style)}=${queryEncode(value, style)}` : queryEncode(key, style),
});

export const queryText = (pairs: readonly RP[]): string => pairs.map((p) => p.raw).join("&");

/** Renders the source with new pairs. */
export function renderSrc(src: Src, pairs: readonly RP[]): string {
  const q = queryText(pairs);
  if (!src.parts) return `${src.leadingQ ? "?" : ""}${q}`;
  const p = { ...src.parts };
  if (q === "") delete p.query;
  else p.query = q;
  return recomposeUri(p);
}

/** Re-creates pairs from decoded values with a style (normalizes the encoding of everything). */
export const reencode = (pairs: readonly RP[], style: QueryStyle): RP[] => pairs.map((p) => newPair(p.key, p.value, style, p.hasEquals));

/** Query text of an option or input (URL, ?query or bare). */
export const queryFrom = (s: string): string => queryOf(s);

/** Matches a name against patterns: exact or trailing-* prefix. */
export function nameMatcher(patterns: readonly string[], caseSensitive = true): (name: string) => boolean {
  const norm = (s: string): string => (caseSensitive ? s : s.toLowerCase());
  const pats = patterns.map(norm);
  return (name) => {
    const n = norm(name);
    return pats.some((p) => (p.endsWith("*") ? n.startsWith(p.slice(0, -1)) : n === p));
  };
}
