/* RFC 3986 generic URI syntax: parser (Appendix B), strict validator, reference resolution (section 5), normalization (section 6.2.2 and 6.2.3)
 * and percent-encoding helpers. Pure functions without I/O, safe for hostile input (no backtracking regexes on the whole input). */

export interface UriParts {
  scheme?: string;
  /** Raw authority text (userinfo@host:port) when `//` is present. */
  authority?: string;
  userinfo?: string;
  host?: string;
  port?: string;
  path: string;
  query?: string;
  fragment?: string;
}

/** Appendix B of RFC 3986: splits any string; it never fails (each part is a plain greedy class so it is linear). */
const APPENDIX_B = /^(?:([^:/?#]+):)?(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/s;

export function splitAuthority(authority: string): { userinfo?: string; host: string; port?: string } {
  const at = authority.lastIndexOf("@");
  const userinfo = at >= 0 ? authority.slice(0, at) : undefined;
  const hostport = at >= 0 ? authority.slice(at + 1) : authority;
  let host = hostport;
  let port: string | undefined;
  if (hostport.startsWith("[")) {
    const close = hostport.indexOf("]");
    if (close >= 0) {
      host = hostport.slice(0, close + 1);
      const rest = hostport.slice(close + 1);
      if (rest.startsWith(":")) port = rest.slice(1);
    }
  } else {
    const colon = hostport.lastIndexOf(":");
    if (colon >= 0) {
      host = hostport.slice(0, colon);
      port = hostport.slice(colon + 1);
    }
  }
  return { userinfo, host, port };
}

/** Splits a URI reference into its five components and the authority sub-parts. Always succeeds. */
export function parseUri(input: string): UriParts {
  const m = APPENDIX_B.exec(input) as RegExpExecArray;
  const parts: UriParts = { path: m[3] ?? "" };
  if (m[1] !== undefined) parts.scheme = m[1];
  if (m[2] !== undefined) {
    parts.authority = m[2];
    const a = splitAuthority(m[2]);
    if (a.userinfo !== undefined) parts.userinfo = a.userinfo;
    parts.host = a.host;
    if (a.port !== undefined) parts.port = a.port;
  }
  if (m[4] !== undefined) parts.query = m[4];
  if (m[5] !== undefined) parts.fragment = m[5];
  return parts;
}

/** Section 5.3 component recomposition. */
export function recomposeUri(p: UriParts): string {
  let s = "";
  if (p.scheme !== undefined) s += `${p.scheme}:`;
  if (p.authority !== undefined) s += `//${p.authority}`;
  s += p.path;
  if (p.query !== undefined) s += `?${p.query}`;
  if (p.fragment !== undefined) s += `#${p.fragment}`;
  return s;
}

/** Rebuilds the authority from parts (userinfo@host:port). */
export function buildAuthority(p: Pick<UriParts, "userinfo" | "host" | "port">): string | undefined {
  if (p.host === undefined) return undefined;
  return `${p.userinfo !== undefined ? `${p.userinfo}@` : ""}${p.host}${p.port !== undefined ? `:${p.port}` : ""}`;
}

/** Section 5.2.4. When `trace` is given every step is appended to it as "input buffer | output buffer". */
export function removeDotSegments(path: string, trace?: string[]): string {
  let input = path;
  const out: string[] = [];
  const log = (rule: string): void => {
    if (trace && trace.length < 500) trace.push(`${rule}: input="${input}" output="${out.join("")}"`);
  };
  while (input.length > 0) {
    if (input.startsWith("../")) {
      input = input.slice(3);
      log("A");
    } else if (input.startsWith("./")) {
      input = input.slice(2);
      log("A");
    } else if (input.startsWith("/./")) {
      input = input.slice(2);
      log("B");
    } else if (input === "/.") {
      input = "/";
      log("B");
    } else if (input.startsWith("/../")) {
      input = input.slice(3);
      out.pop();
      log("C");
    } else if (input === "/..") {
      input = "/";
      out.pop();
      log("C");
    } else if (input === "." || input === "..") {
      input = "";
      log("D");
    } else {
      const next = input.indexOf("/", input.startsWith("/") ? 1 : 0);
      const seg = next < 0 ? input : input.slice(0, next);
      out.push(seg);
      input = input.slice(seg.length);
      log("E");
    }
  }
  return out.join("");
}

function mergePaths(base: UriParts, refPath: string): string {
  if (base.authority !== undefined && base.path === "") return `/${refPath}`;
  const i = base.path.lastIndexOf("/");
  return (i >= 0 ? base.path.slice(0, i + 1) : "") + refPath;
}

/** Section 5.2.2 reference resolution. `strict` false lets `http:g` be treated as relative (backward-compatible parsers). */
export function resolveReference(base: string, reference: string, strict = true): string {
  const B = parseUri(base);
  const R = parseUri(reference);
  const T: UriParts = { path: "" };
  const rs = !strict && R.scheme !== undefined && R.scheme === B.scheme ? undefined : R.scheme;
  if (rs !== undefined) {
    T.scheme = rs;
    if (R.authority !== undefined) T.authority = R.authority;
    T.path = removeDotSegments(R.path);
    if (R.query !== undefined) T.query = R.query;
  } else {
    if (R.authority !== undefined) {
      T.authority = R.authority;
      T.path = removeDotSegments(R.path);
      if (R.query !== undefined) T.query = R.query;
    } else {
      if (R.path === "") {
        T.path = B.path;
        T.query = R.query !== undefined ? R.query : B.query;
      } else {
        T.path = R.path.startsWith("/") ? removeDotSegments(R.path) : removeDotSegments(mergePaths(B, R.path));
        if (R.query !== undefined) T.query = R.query;
      }
      if (B.authority !== undefined) T.authority = B.authority;
    }
    if (B.scheme !== undefined) T.scheme = B.scheme;
  }
  if (R.fragment !== undefined) T.fragment = R.fragment;
  return recomposeUri(T);
}

// ------------------------------------------------------------------------------------------------- character classes
export const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export const DIGIT = "0123456789";
export const UNRESERVED = `${ALPHA}${DIGIT}-._~`;
export const GEN_DELIMS = ":/?#[]@";
export const SUB_DELIMS = "!$&'()*+,;=";
export const RESERVED = GEN_DELIMS + SUB_DELIMS;

const set = (s: string): Set<number> => new Set(Array.from(s, (c) => c.charCodeAt(0)));
const UNRES = set(UNRESERVED);

/** Characters allowed unescaped in each component (RFC 3986 section 3). */
export const ALLOWED = {
  userinfo: set(`${UNRESERVED}${SUB_DELIMS}:`),
  regName: set(`${UNRESERVED}${SUB_DELIMS}`),
  segment: set(`${UNRESERVED}${SUB_DELIMS}:@`),
  path: set(`${UNRESERVED}${SUB_DELIMS}:@/`),
  query: set(`${UNRESERVED}${SUB_DELIMS}:@/?`),
  fragment: set(`${UNRESERVED}${SUB_DELIMS}:@/?`),
} as const;

export type Component = keyof typeof ALLOWED;

const HEX = "0123456789ABCDEF";
const enc = new TextEncoder();

/** Percent-encodes every UTF-8 byte of `text` that is not in `keep` (ASCII set). Lone surrogates become U+FFFD like WHATWG. */
export function pctEncode(text: string, keep: ReadonlySet<number>, lower = false): string {
  let out = "";
  for (const ch of text) {
    const c = ch.codePointAt(0) as number;
    if (c < 128 && keep.has(c)) {
      out += ch;
      continue;
    }
    const safe = c >= 0xd800 && c <= 0xdfff ? "\uFFFD" : ch;
    for (const b of enc.encode(safe)) {
      const h = `%${HEX[b >> 4]}${HEX[b & 15]}`;
      out += lower ? h.toLowerCase() : h;
    }
  }
  return out;
}

/** Encodes for one component, leaving valid `%XX` escapes untouched (idempotent). */
export function encodeComponent(text: string, comp: Component, keepEscapes = true): string {
  const keep = ALLOWED[comp];
  let out = "";
  for (let i = 0; i < text.length;) {
    if (keepEscapes && text[i] === "%" && /^[0-9a-fA-F]{2}$/.test(text.slice(i + 1, i + 3))) {
      out += text.slice(i, i + 3);
      i += 3;
      continue;
    }
    const cp = text.codePointAt(i) as number;
    const ch = String.fromCodePoint(cp);
    out += pctEncode(ch, keep);
    i += ch.length;
  }
  return out;
}

const HEXRE = /^[0-9a-fA-F]{2}$/;

/** Upper-cases the hex of every valid escape (section 6.2.2.1). */
export function upperEscapes(s: string): string {
  return s.replace(/%[0-9a-fA-F]{2}/g, (m) => m.toUpperCase());
}

/** Decodes escapes that stand for unreserved characters (section 6.2.2.2) and upper-cases the rest. */
export function decodeUnreservedEscapes(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === "%" && HEXRE.test(s.slice(i + 1, i + 3))) {
      const code = parseInt(s.slice(i + 1, i + 3), 16);
      out += UNRES.has(code) ? String.fromCharCode(code) : `%${s.slice(i + 1, i + 3).toUpperCase()}`;
      i += 2;
    } else out += s[i];
  }
  return out;
}

/** Result of decoding all escapes as UTF-8; `valid` false when a malformed escape or invalid UTF-8 was found (text keeps those literal). */
export function pctDecode(s: string): { text: string; valid: boolean } {
  const bytes: number[] = [];
  let valid = true;
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === "%" && HEXRE.test(s.slice(i + 1, i + 3))) {
      bytes.push(parseInt(s.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      if (s[i] === "%") valid = false;
      bytes.push(...enc.encode(String.fromCodePoint(s.codePointAt(i) as number)));
      if ((s.codePointAt(i) as number) > 0xffff) i += 1;
    }
  }
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bytes)), valid };
  } catch {
    return { text: new TextDecoder("utf-8").decode(Uint8Array.from(bytes)), valid: false };
  }
}

// ------------------------------------------------------------------------------------------------- validation
export interface UriIssue {
  /** Stable code, for example `badScheme`. */
  code: string;
  detail: string;
}

const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*$/;
const IPV4 = /^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

/** Strict IPv6 text check (RFC 4291 / RFC 3986 IPv6address), with an optional embedded IPv4 tail. */
export function isIPv6(s: string): boolean {
  if (!/^[0-9a-fA-F:.]+$/.test(s) || s.includes(":::")) return false;
  const dbl = s.split("::");
  if (dbl.length > 2) return false;
  const groups = (part: string): string[] => (part === "" ? [] : part.split(":"));
  const head = groups(dbl[0]);
  const tail = dbl.length === 2 ? groups(dbl[1]) : [];
  const all = [...head, ...tail];
  let count = 0;
  for (let i = 0; i < all.length; i += 1) {
    const g = all[i];
    if (g.includes(".")) {
      if (i !== all.length - 1 || !IPV4.test(g)) return false;
      count += 2;
    } else if (/^[0-9a-fA-F]{1,4}$/.test(g)) count += 1;
    else return false;
  }
  return dbl.length === 2 ? count <= 7 : count === 8;
}

export function isIPv4(s: string): boolean {
  return IPV4.test(s);
}

function checkEscapes(part: string, name: string, issues: UriIssue[]): void {
  for (let i = 0; i < part.length; i += 1) {
    if (part[i] === "%" && !HEXRE.test(part.slice(i + 1, i + 3))) {
      issues.push({ code: "badEscape", detail: `${name}: "${part.slice(i, i + 3)}" at ${i + 1}` });
      return;
    }
  }
}

function checkChars(part: string, allowed: ReadonlySet<number>, name: string, issues: UriIssue[]): void {
  for (let i = 0; i < part.length;) {
    const cp = part.codePointAt(i) as number;
    const ch = String.fromCodePoint(cp);
    if (ch === "%") {
      i += 1;
      continue;
    }
    if (cp >= 128 || !allowed.has(cp)) {
      const label = cp < 32 || cp === 127 ? `U+${cp.toString(16).toUpperCase().padStart(4, "0")}` : `"${ch}"`;
      issues.push({ code: cp >= 128 ? "nonAscii" : "badChar", detail: `${name}: ${label} at ${i + 1}` });
      return;
    }
    i += ch.length;
  }
}

/** Validates a URI reference (or a full URI when `requireScheme`) against the RFC 3986 grammar. Never throws. */
export function validateUri(input: string, requireScheme = false): { issues: UriIssue[]; parts: UriParts } {
  const issues: UriIssue[] = [];
  const parts = parseUri(input);
  if (input === "") issues.push({ code: "empty", detail: "" });
  if (requireScheme && parts.scheme === undefined) issues.push({ code: "noScheme", detail: "" });
  if (parts.scheme !== undefined && !SCHEME.test(parts.scheme)) issues.push({ code: "badScheme", detail: parts.scheme });
  if (parts.scheme === undefined && /^[^/?#]*:/.test(input)) issues.push({ code: "badScheme", detail: input.slice(0, input.indexOf(":")) });
  if (parts.authority !== undefined) {
    if (parts.userinfo !== undefined) {
      checkChars(parts.userinfo, ALLOWED.userinfo, "userinfo", issues);
      checkEscapes(parts.userinfo, "userinfo", issues);
    }
    const host = parts.host ?? "";
    if (host.startsWith("[")) {
      if (!host.endsWith("]")) issues.push({ code: "badHost", detail: host });
      else {
        const inner = host.slice(1, -1);
        if (!isIPv6(inner) && !/^[vV][0-9a-fA-F]+\.[A-Za-z0-9\-._~!$&'()*+,;=:]+$/.test(inner))
          issues.push({ code: "badIpLiteral", detail: inner });
      }
    } else {
      checkChars(host, ALLOWED.regName, "host", issues);
      checkEscapes(host, "host", issues);
    }
    if (parts.port !== undefined && parts.port !== "") {
      if (!/^\d+$/.test(parts.port)) issues.push({ code: "badPort", detail: parts.port });
      else if (Number(parts.port) > 65535) issues.push({ code: "portRange", detail: parts.port });
    }
    if (parts.path !== "" && !parts.path.startsWith("/")) issues.push({ code: "pathAfterAuthority", detail: parts.path });
  } else if (parts.path.startsWith("//")) issues.push({ code: "pathStartsWithSlashes", detail: parts.path });
  if (parts.scheme === undefined && parts.authority === undefined) {
    const first = parts.path.split("/")[0];
    if (first.includes(":")) issues.push({ code: "colonInFirstSegment", detail: first });
  }
  checkChars(parts.path, ALLOWED.path, "path", issues);
  checkEscapes(parts.path, "path", issues);
  if (parts.query !== undefined) {
    checkChars(parts.query, ALLOWED.query, "query", issues);
    checkEscapes(parts.query, "query", issues);
  }
  if (parts.fragment !== undefined) {
    checkChars(parts.fragment, ALLOWED.fragment, "fragment", issues);
    checkEscapes(parts.fragment, "fragment", issues);
  }
  return { issues, parts };
}

// ------------------------------------------------------------------------------------------------- normalization
export const DEFAULT_PORTS: Record<string, string> = {
  http: "80",
  https: "443",
  ftp: "21",
  ws: "80",
  wss: "443",
  ssh: "22",
  telnet: "23",
  ldap: "389",
  ldaps: "636",
  imap: "143",
  imaps: "993",
  pop3: "110",
  smtp: "25",
  rtsp: "554",
  redis: "6379",
  postgresql: "5432",
  mysql: "3306",
  mongodb: "27017",
  amqp: "5672",
  mqtt: "1883",
};

export interface NormalizeOptions {
  /** Section 6.2.3: drop default port, empty path becomes "/" for hierarchical schemes. */
  schemeBased?: boolean;
  /** Remove dot segments from the path. */
  dotSegments?: boolean;
  /** Decode escapes of unreserved characters. */
  decodeUnreserved?: boolean;
}

/** Normalization per RFC 3986 section 6.2.2 (syntax-based) and optionally 6.2.3 (scheme-based). */
export function normalizeUri(input: string, o: NormalizeOptions = {}): string {
  const { schemeBased = true, dotSegments = true, decodeUnreserved = true } = o;
  const p = parseUri(input);
  const n: UriParts = { path: p.path };
  const fix = (s: string): string => (decodeUnreserved ? decodeUnreservedEscapes(s) : upperEscapes(s));
  if (p.scheme !== undefined) n.scheme = p.scheme.toLowerCase();
  if (p.authority !== undefined) {
    const host = p.host === undefined ? "" : p.host.startsWith("[") ? p.host.toLowerCase() : fix(p.host).toLowerCase();
    let port = p.port;
    if (schemeBased && port !== undefined && (port === "" || DEFAULT_PORTS[n.scheme ?? ""] === String(Number(port)))) port = undefined;
    n.authority = buildAuthority({ userinfo: p.userinfo === undefined ? undefined : fix(p.userinfo), host, port });
  }
  let path = fix(p.path);
  if (dotSegments) path = removeDotSegments(path);
  if (
    schemeBased &&
    path === "" &&
    n.authority !== undefined &&
    (n.scheme === "http" || n.scheme === "https" || n.scheme === "ftp" || n.scheme === "ws" || n.scheme === "wss")
  )
    path = "/";
  n.path = path;
  if (p.query !== undefined) n.query = fix(p.query);
  if (p.fragment !== undefined) n.fragment = fix(p.fragment);
  return recomposeUri(n);
}

export type ReferenceKind = "absolute-uri" | "network-path" | "absolute-path" | "relative-path" | "query-only" | "fragment-only" | "empty";

/** Classifies a URI reference (RFC 3986 section 4). */
export function referenceKind(p: UriParts): ReferenceKind {
  if (p.scheme !== undefined) return "absolute-uri";
  if (p.authority !== undefined) return "network-path";
  if (p.path.startsWith("/")) return "absolute-path";
  if (p.path !== "") return "relative-path";
  if (p.query !== undefined) return "query-only";
  if (p.fragment !== undefined) return "fragment-only";
  return "empty";
}
