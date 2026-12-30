/* Shared HTTP core: header parsing / formatting / validation, media types and sniffing, Cache-Control, Accept* parsing and the
 * negotiation algorithm, ETags, conditional requests (RFC 9110 13.2.2), byte ranges and Authorization headers.
 * Cookies live in http-cookie.ts, status codes and methods in http-status.ts, primitives in http-base.ts; all are re-exported here so
 * other API families import everything HTTP from "../core/http". Pure functions: nothing here sends a request. */
import {
  fieldValueProblem,
  fnv1a32,
  fnv1a64,
  fromBase64,
  fromHex,
  isToken,
  issue,
  md5,
  parseHttpDate,
  shaDigest,
  toBase64,
  toHex,
  utf8,
  type Issue,
} from "./http-base";
import { parseSetCookie, validateSetCookie } from "./http-cookie";

export * from "./http-base";
export * from "./http-cookie";
export * from "./http-status";

// ------------------------------------------------------------------ headers

export interface HeaderLine {
  name: string;
  value: string;
  /** 1-based line number in the pasted text. */
  line: number;
}

export interface HeaderBlock {
  /** Request line or status line when the pasted text had one. */
  start?: string;
  headers: HeaderLine[];
  issues: Issue[];
  /** Text after the blank line, if any. */
  body: string;
}

export const MAX_HEADER_LINES = 2000;

const START_LINE = /^(HTTP\/\d(?:\.\d)?\s+\d{3}\b.*|[A-Za-z]+\s+\S+\s+HTTP\/\d(?:\.\d)?\s*|HTTP\/[23]\s+\d{3}.*)$/i;

/** Parses a block of header lines (optionally preceded by a request/status line). Folded lines are joined, duplicates are kept in order. */
export function parseHeaderBlock(text: string): HeaderBlock {
  const norm = text.replace(/\r\n?/g, "\n").replace(/^\n+/, "");
  const issues: Issue[] = [];
  const lines = norm.split("\n");
  const headers: HeaderLine[] = [];
  let start: string | undefined;
  let i = 0;
  if (lines.length && START_LINE.test(lines[0].trim()) && !/^[\w-]+:\s/.test(lines[0])) start = lines[i++].trim();
  let bodyAt = -1;
  for (; i < lines.length; i++) {
    const l = lines[i];
    if (headers.length >= MAX_HEADER_LINES) {
      issues.push(issue("error", "TOO_MANY", `More than ${MAX_HEADER_LINES} header lines: the rest was ignored.`));
      break;
    }
    if (l.trim() === "") {
      if (headers.length) {
        bodyAt = i + 1;
        break;
      }
      continue;
    }
    if (/^[ \t]/.test(l)) {
      const last = headers[headers.length - 1];
      if (last) {
        last.value += " " + l.trim();
        issues.push(
          issue(
            "warn",
            "OBS_FOLD",
            `Line ${i + 1}: obsolete line folding (obs-fold) was joined to the previous header; senders must not generate it (RFC 9112 5.2).`,
          ),
        );
      } else issues.push(issue("error", "ORPHAN_CONTINUATION", `Line ${i + 1}: continuation line without a header.`));
      continue;
    }
    const c = l.indexOf(":");
    if (c < 0) {
      issues.push(issue("error", "NO_COLON", `Line ${i + 1}: "${l.slice(0, 60)}" has no colon.`));
      continue;
    }
    // HTTP/2 pseudo-headers such as ":status: 200" start with a colon.
    const pseudo = l.startsWith(":");
    const cc = pseudo ? l.indexOf(":", 1) : c;
    if (cc < 0) {
      issues.push(issue("error", "NO_COLON", `Line ${i + 1}: "${l.slice(0, 60)}" has no colon.`));
      continue;
    }
    const rawName = l.slice(0, cc);
    const name = rawName.trim();
    if (rawName !== name && /\s$/.test(rawName))
      issues.push(
        issue(
          "error",
          "SPACE_BEFORE_COLON",
          `Line ${i + 1}: whitespace between the header name and the colon is invalid (RFC 9110 5.1) and a request-smuggling vector.`,
        ),
      );
    if (!name) {
      issues.push(issue("error", "EMPTY_NAME", `Line ${i + 1}: empty header name.`));
      continue;
    }
    headers.push({ name, value: l.slice(cc + 1).replace(/^[ \t]+|[ \t]+$/g, ""), line: i + 1 });
  }
  return { start, headers, issues, body: bodyAt >= 0 ? lines.slice(bodyAt).join("\n") : "" };
}

export interface KnownHeader {
  name: string;
  scope: "request" | "response" | "both";
  /** Only one value is allowed: duplicates are invalid. */
  single?: boolean;
  /** Comma-separated list: duplicates can be combined. */
  list?: boolean;
  /** Never combine (Set-Cookie). */
  noCombine?: boolean;
  deprecated?: boolean;
  desc: string;
}

const H = (name: string, scope: KnownHeader["scope"], flags: string, desc: string): KnownHeader => ({
  name,
  scope,
  desc,
  ...(flags.includes("s") ? { single: true } : {}),
  ...(flags.includes("l") ? { list: true } : {}),
  ...(flags.includes("n") ? { noCombine: true } : {}),
  ...(flags.includes("d") ? { deprecated: true } : {}),
});

/** Registry of the headers this toolkit knows (canonical casing, cardinality, direction). Reused by the HTTP Headers Reference. */
export const KNOWN_HEADERS: readonly KnownHeader[] = [
  H("Accept", "request", "l", "Media types the client can handle, with q-values."),
  H("Accept-Charset", "request", "ld", "Character sets the client accepts (obsolete: always UTF-8)."),
  H("Accept-Encoding", "request", "l", "Content codings the client can decode (gzip, br, zstd)."),
  H("Accept-Language", "request", "l", "Preferred natural languages."),
  H("Accept-Ranges", "response", "l", "Whether the server supports range requests (bytes or none)."),
  H("Access-Control-Allow-Credentials", "response", "s", "CORS: allow credentials (only the value true)."),
  H("Access-Control-Allow-Headers", "response", "l", "CORS: request headers allowed in the actual request."),
  H("Access-Control-Allow-Methods", "response", "l", "CORS: methods allowed in the actual request."),
  H("Access-Control-Allow-Origin", "response", "s", "CORS: the origin allowed to read the response (or *)."),
  H("Access-Control-Expose-Headers", "response", "l", "CORS: response headers scripts may read."),
  H("Access-Control-Max-Age", "response", "s", "CORS: seconds a preflight result may be cached."),
  H("Access-Control-Request-Headers", "request", "l", "CORS preflight: headers the actual request will use."),
  H("Access-Control-Request-Method", "request", "s", "CORS preflight: method the actual request will use."),
  H("Age", "response", "s", "Seconds the response spent in caches."),
  H("Allow", "response", "l", "Methods supported by the resource."),
  H("Alt-Svc", "response", "l", 'Alternative services (for example HTTP/3 on h3=":443").'),
  H("Authorization", "request", "s", "Credentials for the origin server."),
  H("Cache-Control", "both", "l", "Caching directives."),
  H("Clear-Site-Data", "response", "l", "Ask the browser to clear stored data."),
  H("Connection", "both", "l", "Connection options (hop-by-hop; forbidden in HTTP/2 and HTTP/3)."),
  H("Content-Disposition", "both", "s", "inline, attachment or form-data with a file name."),
  H("Content-Encoding", "both", "l", "Content codings applied to the body (gzip, br, zstd)."),
  H("Content-Language", "both", "l", "Natural language of the content."),
  H("Content-Length", "both", "s", "Body size in bytes."),
  H("Content-Location", "both", "s", "URL of the returned representation."),
  H("Content-MD5", "both", "sd", "Obsolete MD5 body digest (use Repr-Digest / Content-Digest)."),
  H("Content-Range", "response", "s", "Which part of the resource this body is (206 and 416)."),
  H("Content-Security-Policy", "response", "l", "Controls which resources the page may load and run."),
  H("Content-Security-Policy-Report-Only", "response", "l", "CSP in monitoring mode."),
  H("Content-Type", "both", "s", "Media type of the body."),
  H("Cookie", "request", "s", "Cookies stored for this request URL."),
  H("Cross-Origin-Embedder-Policy", "response", "s", "COEP: embedding rules (cross-origin isolation)."),
  H("Cross-Origin-Opener-Policy", "response", "s", "COOP: browsing-context group isolation."),
  H("Cross-Origin-Resource-Policy", "response", "s", "CORP: who may load this resource."),
  H("Date", "both", "s", "When the message was generated (IMF-fixdate)."),
  H("DNT", "request", "sd", "Obsolete Do Not Track signal."),
  H("ETag", "response", "s", "Validator of the current representation."),
  H("Expect", "request", "l", "Expectation, for example 100-continue."),
  H("Expect-CT", "response", "sd", "Obsolete Certificate Transparency policy."),
  H("Expires", "response", "s", "Date after which the response is stale."),
  H("Forwarded", "request", "l", "Standard proxy information (RFC 7239)."),
  H("From", "request", "s", "E-mail of the user or robot operator."),
  H("Host", "request", "s", "Authority (host and port) of the target URL."),
  H("If-Match", "request", "l", "Proceed only when the ETag matches (strong comparison)."),
  H("If-Modified-Since", "request", "s", "Send the body only if modified after this date."),
  H("If-None-Match", "request", "l", "Send the body only if no ETag matches (weak comparison)."),
  H("If-Range", "request", "s", "Send the range only if the validator still matches."),
  H("If-Unmodified-Since", "request", "s", "Proceed only if not modified after this date."),
  H("Keep-Alive", "both", "l", "Hop-by-hop connection keep-alive parameters."),
  H("Last-Modified", "response", "s", "When the representation last changed."),
  H("Link", "both", "l", "Typed links (preload, next, prev, canonical)."),
  H("Location", "response", "s", "Redirect target or the URL of a created resource."),
  H("Max-Forwards", "request", "s", "Hop limit for TRACE and OPTIONS."),
  H("Origin", "request", "s", "Origin that initiated the request (CORS, CSRF checks)."),
  H("Permissions-Policy", "response", "s", "Enables or disables browser features."),
  H("Pragma", "both", "ld", "Legacy HTTP/1.0 cache control (Pragma: no-cache)."),
  H("Prefer", "request", "l", "Preferences such as return=minimal (RFC 7240)."),
  H("Proxy-Authenticate", "response", "l", "Challenge for proxy authentication."),
  H("Proxy-Authorization", "request", "s", "Credentials for the proxy."),
  H("Range", "request", "s", "Request only a part of the resource (bytes=0-99)."),
  H("Referer", "request", "s", "URL of the page that linked here (historical misspelling)."),
  H("Referrer-Policy", "response", "l", "How much referrer information to send."),
  H("Refresh", "response", "s", "Non-standard redirect/reload after N seconds."),
  H("Retry-After", "response", "s", "Seconds or date after which to retry (429, 503, 3xx)."),
  H("Sec-Fetch-Dest", "request", "s", "Fetch metadata: destination."),
  H("Sec-Fetch-Mode", "request", "s", "Fetch metadata: request mode."),
  H("Sec-Fetch-Site", "request", "s", "Fetch metadata: relationship between initiator and target."),
  H("Sec-WebSocket-Accept", "response", "s", "WebSocket handshake answer."),
  H("Sec-WebSocket-Key", "request", "s", "WebSocket handshake nonce."),
  H("Server", "response", "s", "Server software (information disclosure risk)."),
  H("Server-Timing", "response", "l", "Server-side timing metrics."),
  H("Set-Cookie", "response", "n", "Stores a cookie in the client. Each cookie needs its own header."),
  H("SourceMap", "response", "s", "Location of the source map."),
  H("Strict-Transport-Security", "response", "s", "HSTS: always use HTTPS for this host."),
  H("TE", "request", "l", "Transfer codings the client accepts (trailers)."),
  H("Timing-Allow-Origin", "response", "l", "Origins allowed to read Resource Timing details."),
  H("Trailer", "both", "l", "Fields sent after the body."),
  H("Transfer-Encoding", "both", "l", "Message framing (chunked); HTTP/1.1 only."),
  H("Upgrade", "both", "l", "Protocols to switch to (websocket, h2c)."),
  H("Upgrade-Insecure-Requests", "request", "s", "Client prefers HTTPS (1)."),
  H("User-Agent", "request", "s", "Client software identification."),
  H("Vary", "response", "l", "Request headers that selected this representation (cache key)."),
  H("Via", "both", "l", "Proxies the message passed through."),
  H("Warning", "response", "ld", "Obsolete cache warnings."),
  H("WWW-Authenticate", "response", "l", "Challenge for authentication (401)."),
  H("X-Content-Type-Options", "response", "s", "nosniff: do not guess the media type."),
  H("X-Forwarded-For", "request", "l", "De-facto client IP chain added by proxies (spoofable)."),
  H("X-Forwarded-Host", "request", "s", "De-facto original Host."),
  H("X-Forwarded-Proto", "request", "s", "De-facto original scheme."),
  H("X-Frame-Options", "response", "s", "Clickjacking protection (prefer CSP frame-ancestors)."),
  H("X-Powered-By", "response", "sd", "Technology disclosure; remove it."),
  H("X-Request-ID", "both", "s", "Correlation id for tracing."),
  H("X-Requested-With", "request", "s", "Marks XMLHttpRequest (legacy CSRF hint)."),
  H("X-XSS-Protection", "response", "sd", "Obsolete XSS auditor switch; send 0 or nothing."),
  H("Digest", "both", "ld", "Obsolete body digest (RFC 3230); see Content-Digest / Repr-Digest."),
  H("Content-Digest", "both", "s", "Digest of the content as sent (RFC 9530)."),
  H("Repr-Digest", "both", "s", "Digest of the representation (RFC 9530)."),
  H("Idempotency-Key", "request", "s", "Client key that makes a POST safely retryable."),
  H("RateLimit", "response", "l", "Remaining quota (IETF draft)."),
  H("RateLimit-Policy", "response", "l", "Quota policy (IETF draft)."),
  H("Public-Key-Pins", "response", "sd", "Removed HPKP."),
  H("Feature-Policy", "response", "sd", "Replaced by Permissions-Policy."),
];

export const KNOWN_HEADER_BY_LOWER: ReadonlyMap<string, KnownHeader> = new Map(KNOWN_HEADERS.map((h) => [h.name.toLowerCase(), h]));

/** Canonical casing: the registered spelling, else Title-Case per hyphen segment. */
export function canonicalHeaderName(name: string): string {
  const k = KNOWN_HEADER_BY_LOWER.get(name.toLowerCase());
  if (k) return k.name;
  if (name.startsWith(":")) return name.toLowerCase();
  return name
    .split("-")
    .map((p) => (p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p))
    .join("-");
}

export const SECRET_HEADER_RE =
  /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|api-key|x-auth-token|x-csrf-token|x-xsrf-token|x-amz-security-token|x-access-token|x-gitlab-token)$/i;

/** Hides secrets of one header value but keeps the scheme / cookie names visible. */
export function redactHeaderValue(name: string, value: string): string {
  if (!SECRET_HEADER_RE.test(name)) return value;
  if (/^(proxy-)?authorization$/i.test(name)) {
    const m = /^(\S+)\s+/.exec(value);
    return m ? `${m[1]} <redacted>` : "<redacted>";
  }
  if (/^cookie$/i.test(name)) return value.replace(/=([^;]*)/g, "=<redacted>");
  if (/^set-cookie$/i.test(name)) return value.replace(/^([^=;]*)=([^;]*)/, "$1=<redacted>");
  return "<redacted>";
}

/** Case-insensitive lookup of all values of a header. */
export const headerValues = (h: readonly { name: string; value: string }[], name: string): string[] =>
  h.filter((x) => x.name.toLowerCase() === name.toLowerCase()).map((x) => x.value);
export const firstHeader = (h: readonly { name: string; value: string }[], name: string): string | undefined => headerValues(h, name)[0];

/** Splits a list-based field value on commas that are outside quoted strings. */
export function splitList(value: string, sep = ","): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (q) {
      cur += ch;
      if (ch === "\\" && i + 1 < value.length) cur += value[++i];
      else if (ch === '"') q = false;
    } else if (ch === '"') {
      q = true;
      cur += ch;
    } else if (ch === sep) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out.filter((x) => x !== "");
}

export function unquote(s: string): string {
  const t = s.trim();
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) return t.slice(1, -1).replace(/\\(.)/g, "$1");
  return t;
}
export const quoteString = (s: string): string => `"${s.replace(/[\\"]/g, "\\$&")}"`;

/** Merges duplicate list-based headers into one comma separated line; Set-Cookie and unknown headers stay separate. */
export function mergeDuplicates(h: readonly HeaderLine[]): HeaderLine[] {
  const out: HeaderLine[] = [];
  for (const x of h) {
    const k = KNOWN_HEADER_BY_LOWER.get(x.name.toLowerCase());
    const prev = out.find((p) => p.name.toLowerCase() === x.name.toLowerCase());
    if (prev && k?.list && !k.noCombine) prev.value += ", " + x.value;
    else out.push({ ...x });
  }
  return out;
}

export type HeaderMode = "request" | "response" | "auto";

/** Guesses whether a header list is a request or a response. */
export function guessMode(block: Pick<HeaderBlock, "start" | "headers">): "request" | "response" {
  if (block.start) return /^HTTP\//i.test(block.start) ? "response" : "request";
  let req = 0;
  let res = 0;
  for (const h of block.headers) {
    const k = KNOWN_HEADER_BY_LOWER.get(h.name.toLowerCase());
    if (!k) continue;
    if (k.scope === "request") req++;
    else if (k.scope === "response") res++;
  }
  return req > res ? "request" : "response";
}

const CONTENT_CODINGS = new Set(["gzip", "x-gzip", "br", "deflate", "zstd", "compress", "x-compress", "identity", "dcb", "dcz"]);

/** Semantic validation of a parsed header list. */
export function validateHeaders(block: HeaderBlock, modeIn: HeaderMode = "auto", httpVersion = "1.1"): Issue[] {
  const out: Issue[] = [...block.issues];
  const mode = modeIn === "auto" ? guessMode(block) : modeIn;
  const hs = block.headers;
  const h2 = httpVersion === "2" || httpVersion === "3";
  const names = new Map<string, number>();
  const at = (n: string): string | undefined => firstHeader(hs, n);
  const add = (l: Issue["level"], code: string, msg: string) => out.push(issue(l, code, msg));

  for (const x of hs) {
    const lower = x.name.toLowerCase();
    names.set(lower, (names.get(lower) ?? 0) + 1);
    if (!x.name.startsWith(":") && !isToken(x.name)) add("error", "NAME_TOKEN", `"${x.name}" is not a valid header name (RFC 9110 token).`);
    const bad = fieldValueProblem(x.value);
    if (bad) add("error", "FIELD_VALUE", `${x.name}: value ${bad}.`);
    const k = KNOWN_HEADER_BY_LOWER.get(lower);
    if (k?.deprecated) add("warn", "DEPRECATED", `${k.name} is obsolete or deprecated. ${k.desc}`);
    if (k && k.scope !== "both" && k.scope !== mode)
      add("warn", "WRONG_DIRECTION", `${k.name} is a ${k.scope} header but this looks like a ${mode}.`);
    if (!k && lower.startsWith("x-"))
      add("info", "X_PREFIX", `${x.name}: custom header. The X- prefix is deprecated (RFC 6648); use a plain, descriptive name.`);
    if (h2 && /^(connection|keep-alive|proxy-connection|transfer-encoding|upgrade)$/.test(lower))
      add("error", "H2_CONNECTION_SPECIFIC", `${x.name} is a connection-specific header and is forbidden in HTTP/${httpVersion}.`);
    if (h2 && x.name !== lower && !x.name.startsWith(":"))
      add("warn", "H2_LOWERCASE", `${x.name}: header names must be lowercase in HTTP/${httpVersion}.`);
  }
  for (const [lower, n] of names) {
    if (n < 2) continue;
    const k = KNOWN_HEADER_BY_LOWER.get(lower);
    if (k?.single) add("error", "DUPLICATE_SINGLE", `${k.name} appears ${n} times but only one value is allowed (RFC 9110 5.3).`);
    else if (k?.noCombine) add("info", "DUPLICATE_OK", `${k.name} appears ${n} times: allowed, each cookie needs its own line.`);
    else if (k?.list) add("info", "DUPLICATE_LIST", `${k.name} appears ${n} times: equivalent to one comma separated line.`);
    else add("warn", "DUPLICATE_UNKNOWN", `${canonicalHeaderName(lower)} appears ${n} times; intermediaries may merge or drop duplicates.`);
  }
  if (mode === "request" && !h2 && !at("host") && !hs.some((x) => x.name === ":authority"))
    add("error", "NO_HOST", "A request must have exactly one Host header (RFC 9112 3.2).");

  const cl = at("content-length");
  if (cl !== undefined) {
    if (!/^\d+$/.test(cl.trim())) add("error", "CL_INVALID", `Content-Length "${cl}" is not a non-negative integer.`);
    if (at("transfer-encoding") !== undefined)
      add("error", "CL_AND_TE", "Content-Length together with Transfer-Encoding is invalid and a request-smuggling vector (RFC 9112 6.2).");
  }
  const te = at("transfer-encoding");
  if (te !== undefined && !/chunked\s*$/i.test(te.trim())) add("warn", "TE_CHUNKED", "Transfer-Encoding should end with chunked.");

  const ct = at("content-type");
  if (ct !== undefined) {
    const m = parseMediaType(ct);
    for (const i of m.issues) out.push(i);
    if (m.valid && /^multipart\//.test(`${m.type}/${m.subtype}`) && !m.params.some((p) => p.name === "boundary"))
      add("error", "CT_BOUNDARY", "multipart types require a boundary parameter.");
    if (m.valid && m.type === "text" && !m.charset && mode === "response")
      add("info", "CT_CHARSET", "text/* without charset: clients guess the encoding; add charset=utf-8.");
    if (m.charset && !/^utf-8$/i.test(m.charset) && m.subtype === "json")
      add("warn", "CT_JSON_CHARSET", "JSON is always UTF-8; the charset parameter is not defined for application/json.");
  } else if (mode === "response" && cl !== undefined && cl !== "0")
    add("info", "CT_MISSING", "A body is announced but there is no Content-Type: clients will sniff.");

  for (const n of ["date", "expires", "last-modified", "if-modified-since", "if-unmodified-since"]) {
    const v = at(n);
    if (v === undefined) continue;
    const d = parseHttpDate(v);
    if (!d)
      add(
        n === "expires" ? "info" : "error",
        "DATE_INVALID",
        `${canonicalHeaderName(n)} "${v}" is not an HTTP-date${n === "expires" ? " (clients treat it as already expired)" : ""}. Use Sun, 06 Nov 1994 08:49:37 GMT.`,
      );
    else if (d.form !== "imf-fixdate")
      add("warn", "DATE_FORM", `${canonicalHeaderName(n)} uses an obsolete date form (${d.form}); send IMF-fixdate.`);
  }

  for (const v of headerValues(hs, "cache-control"))
    for (const i of analyzeCacheControl(parseCacheControl(v), mode === "request" ? "request" : "response").issues) out.push(i);
  if (at("pragma") !== undefined && at("cache-control") === undefined)
    add("info", "PRAGMA_ALONE", "Pragma: no-cache is only a request hint; send Cache-Control: no-cache.");
  if (at("expires") !== undefined && at("cache-control")?.match(/max-age|s-maxage/i))
    add("info", "EXPIRES_IGNORED", "Expires is ignored because Cache-Control has max-age.");

  for (const v of headerValues(hs, "set-cookie")) {
    const c = parseSetCookie(v);
    for (const i of validateSetCookie(c).filter((x) => x.level !== "info"))
      out.push({ ...i, message: `Set-Cookie ${c.name || "(no name)"}: ${i.message}` });
  }

  const loc = at("location");
  if (loc !== undefined && !loc.trim()) add("error", "LOCATION_EMPTY", "Location is empty.");
  const host = at("host");
  if (host !== undefined && !/^(\[[0-9a-fA-F:.]+\]|[A-Za-z0-9._~%!$&'()*+,;=-]+)(:\d{1,5})?$/.test(host.trim()))
    add("error", "HOST_FORMAT", `Host "${host}" is not host[:port].`);

  const auth = at("authorization");
  if (auth !== undefined) {
    const m = /^([^\s]+)(?:\s+(.*))?$/.exec(auth.trim());
    if (!m || !isToken(m[1])) add("error", "AUTH_SCHEME", "Authorization must be `<scheme> <credentials>`.");
    else {
      if (!m[2]) add("error", "AUTH_EMPTY", `Authorization scheme ${m[1]} has no credentials.`);
      else if (/^basic$/i.test(m[1])) {
        const dec = fromBase64(m[2]);
        if (!dec) add("error", "AUTH_BASIC_B64", "Basic credentials are not valid Base64.");
        else if (!new TextDecoder().decode(dec).includes(":"))
          add("error", "AUTH_BASIC_COLON", "Decoded Basic credentials must be user:password.");
        add("warn", "AUTH_BASIC_WEAK", "Basic authentication sends the password in every request (only Base64): use it over HTTPS only.");
      } else if (/^bearer$/i.test(m[1]) && !/^[A-Za-z0-9\-._~+/]+=*$/.test(m[2]))
        add("error", "AUTH_BEARER_TOKEN68", "Bearer token contains characters outside token68 (A-Z a-z 0-9 - . _ ~ + /).");
    }
  }
  for (const n of ["accept", "accept-language", "accept-encoding", "accept-charset"]) {
    const v = at(n);
    if (v === undefined) continue;
    for (const i of parseAccept(v, n === "accept" ? "media" : n === "accept-language" ? "language" : "token").issues)
      out.push({ ...i, message: `${canonicalHeaderName(n)}: ${i.message}` });
  }
  const ce = at("content-encoding");
  if (ce !== undefined)
    for (const c of splitList(ce)) {
      if (!CONTENT_CODINGS.has(c.toLowerCase())) add("warn", "CE_UNKNOWN", `Content-Encoding "${c}" is not a registered content coding.`);
      if (c.toLowerCase() === "identity") add("warn", "CE_IDENTITY", "Do not send Content-Encoding: identity; omit the header.");
    }
  if (
    ce !== undefined &&
    ce.toLowerCase() !== "identity" &&
    mode === "response" &&
    !splitList(at("vary") ?? "").some((x) => /^(accept-encoding|\*)$/i.test(x))
  )
    add(
      "warn",
      "VARY_ENCODING",
      "The body is compressed but Vary does not list Accept-Encoding: shared caches may serve it to clients that cannot decode it.",
    );

  const hsts = at("strict-transport-security");
  if (hsts !== undefined) {
    const d = splitList(hsts, ";").map((x) => x.trim().toLowerCase());
    const ma = d.find((x) => x.startsWith("max-age="));
    if (!ma || !/^max-age=\d+$/.test(ma)) add("error", "HSTS_MAXAGE", "Strict-Transport-Security needs max-age=<seconds>.");
    else if (Number(ma.slice(8)) < 31536000) add("info", "HSTS_SHORT", "max-age below one year (31536000): too short for HSTS preload.");
    if (d.includes("preload") && !d.includes("includesubdomains"))
      add("error", "HSTS_PRELOAD", "preload requires includeSubDomains and max-age >= 31536000.");
  }
  const xfo = at("x-frame-options");
  if (xfo !== undefined && !/^(deny|sameorigin)$/i.test(xfo.trim()))
    add("warn", "XFO_VALUE", "X-Frame-Options must be DENY or SAMEORIGIN (ALLOW-FROM is obsolete); use CSP frame-ancestors.");
  const xcto = at("x-content-type-options");
  if (xcto !== undefined && xcto.trim().toLowerCase() !== "nosniff") add("error", "XCTO_VALUE", "X-Content-Type-Options must be nosniff.");
  const rp = at("referrer-policy");
  if (rp !== undefined) {
    const ok = new Set([
      "no-referrer",
      "no-referrer-when-downgrade",
      "origin",
      "origin-when-cross-origin",
      "same-origin",
      "strict-origin",
      "strict-origin-when-cross-origin",
      "unsafe-url",
    ]);
    for (const t of splitList(rp)) if (!ok.has(t.toLowerCase())) add("warn", "RP_VALUE", `Referrer-Policy value "${t}" is not defined.`);
    if (/unsafe-url/i.test(rp)) add("warn", "RP_UNSAFE", "unsafe-url leaks full URLs (with paths and queries) to other origins.");
  }
  const acao = at("access-control-allow-origin");
  if (acao !== undefined) {
    if (acao.trim() !== "*" && acao.trim() !== "null" && !/^https?:\/\/[^\s/]+$/i.test(acao.trim()))
      add(
        "error",
        "ACAO_FORMAT",
        "Access-Control-Allow-Origin must be *, null or a single origin (scheme://host[:port], no path or trailing slash).",
      );
    if (acao.trim() === "*" && at("access-control-allow-credentials")?.trim().toLowerCase() === "true")
      add(
        "error",
        "ACAO_STAR_CREDENTIALS",
        "Access-Control-Allow-Origin: * cannot be combined with Allow-Credentials: true; browsers reject it.",
      );
    if (acao.trim() !== "*" && !splitList(at("vary") ?? "").some((x) => /^(origin|\*)$/i.test(x)))
      add("info", "ACAO_VARY", "A dynamic Access-Control-Allow-Origin needs Vary: Origin to keep caches correct.");
  }
  const acac = at("access-control-allow-credentials");
  if (acac !== undefined && acac.trim() !== "true")
    add("error", "ACAC_VALUE", "Access-Control-Allow-Credentials may only be true (omit it otherwise).");
  const etag = at("etag");
  if (etag !== undefined && !parseEtag(etag).valid)
    add("error", "ETAG_FORMAT", `ETag "${etag}" must be a quoted string, optionally prefixed with W/.`);
  const ra = at("retry-after");
  if (ra !== undefined && !/^\d+$/.test(ra.trim()) && !parseHttpDate(ra))
    add("error", "RETRY_AFTER", "Retry-After must be delay-seconds or an HTTP-date.");
  const age = at("age");
  if (age !== undefined && !/^\d+$/.test(age.trim())) add("error", "AGE", "Age must be a non-negative integer.");
  const vary = at("vary");
  if (vary !== undefined && /(^|,)\s*\*\s*(,|$)/.test(vary) && splitList(vary).length > 1)
    add("warn", "VARY_STAR", "Vary: * cannot be combined with other names and disables caching.");
  const cd = at("content-disposition");
  if (cd !== undefined && !/^(inline|attachment|form-data)\b/i.test(cd.trim()))
    add("warn", "CD_TYPE", "Content-Disposition must start with inline, attachment or form-data.");
  if (at("server") && /\d+\.\d+/.test(at("server")!))
    add("info", "SERVER_VERSION", "Server reveals a version number; remove the version to reduce fingerprinting.");
  if (at("x-powered-by") !== undefined) add("info", "X_POWERED_BY", "X-Powered-By discloses the technology stack; remove it.");
  const upg = at("upgrade-insecure-requests");
  if (upg !== undefined && upg.trim() !== "1") add("warn", "UIR", "Upgrade-Insecure-Requests must be 1.");
  return out;
}

// ------------------------------------------------------------------ media types

export interface MediaParam {
  name: string;
  value: string;
}
export interface MediaType {
  raw: string;
  type: string;
  subtype: string;
  /** Structured syntax suffix: json for application/ld+json. */
  suffix?: string;
  params: MediaParam[];
  charset?: string;
  boundary?: string;
  valid: boolean;
  issues: Issue[];
}

/** Splits `a; b="c;d"; e=f` on `;` outside quotes. */
export const splitParams = (s: string): string[] => splitList(s, ";");

export function parseMediaType(raw: string): MediaType {
  const issues: Issue[] = [];
  const parts = splitParams(raw);
  const main = (parts.shift() ?? "").trim();
  const m = /^([^/\s]+)\/([^/\s;]+)$/.exec(main);
  const mt: MediaType = { raw, type: "", subtype: "", params: [], valid: false, issues };
  if (!m || !isToken(m[1]) || !isToken(m[2])) {
    issues.push(issue("error", "MEDIA_SYNTAX", `"${main.slice(0, 80)}" is not type/subtype (both RFC 9110 tokens).`));
    return mt;
  }
  mt.type = m[1].toLowerCase();
  mt.subtype = m[2].toLowerCase();
  mt.valid = true;
  const plus = mt.subtype.lastIndexOf("+");
  if (plus > 0) mt.suffix = mt.subtype.slice(plus + 1);
  for (const p of parts) {
    const i = p.indexOf("=");
    if (i < 1) {
      issues.push(issue("error", "PARAM_SYNTAX", `Parameter "${p.slice(0, 40)}" must be name=value.`));
      mt.valid = false;
      continue;
    }
    const name = p.slice(0, i).trim().toLowerCase();
    const val = p.slice(i + 1).trim();
    if (!isToken(name)) issues.push(issue("error", "PARAM_NAME", `Parameter name "${name}" is not a token.`));
    if (val.startsWith('"') && !/^"(?:[^"\\]|\\.)*"$/.test(val))
      issues.push(issue("error", "PARAM_QUOTE", `Parameter ${name} has an unterminated quoted string.`));
    else if (!val.startsWith('"') && !isToken(val))
      issues.push(issue("error", "PARAM_VALUE", `Parameter ${name}=${val.slice(0, 30)} must be a token or a quoted string.`));
    mt.params.push({ name, value: unquote(val) });
  }
  mt.charset = mt.params.find((p) => p.name === "charset")?.value;
  mt.boundary = mt.params.find((p) => p.name === "boundary")?.value;
  if (mt.boundary !== undefined && (mt.boundary.length < 1 || mt.boundary.length > 70))
    issues.push(issue("error", "BOUNDARY_LENGTH", "The boundary must be 1 to 70 characters (RFC 2046)."));
  if (mt.params.some((p) => p.name === "charset") && mt.params.filter((p) => p.name === "charset").length > 1)
    issues.push(issue("warn", "PARAM_DUP", "charset appears more than once."));
  if (mt.type === "*" || mt.subtype === "*") issues.push(issue("error", "WILDCARD", "Wildcards belong in Accept, never in Content-Type."));
  if (mt.valid && !KNOWN_TYPES.has(mt.type) && !mt.type.startsWith("x-"))
    issues.push(
      issue(
        "warn",
        "TYPE_UNKNOWN",
        `Top-level type "${mt.type}" is not registered (application, audio, font, example, haptics, image, message, model, multipart, text, video).`,
      ),
    );
  return mt;
}

const KNOWN_TYPES = new Set([
  "application",
  "audio",
  "font",
  "example",
  "haptics",
  "image",
  "message",
  "model",
  "multipart",
  "text",
  "video",
  "*",
]);

export function formatMediaType(m: { type: string; subtype: string; params?: MediaParam[] }): string {
  const ps = (m.params ?? []).map((p) => `${p.name}=${isToken(p.value) && p.value !== "" ? p.value : quoteString(p.value)}`);
  return [`${m.type}/${m.subtype}`, ...ps].join("; ");
}

/** Extension -> media type table (also used by the Content Types Reference). */
export const MIME_TABLE: readonly { ext: string; mime: string; compressible: boolean; note?: string }[] = (
  [
    ["html", "text/html", 1],
    ["htm", "text/html", 1],
    ["css", "text/css", 1],
    ["js", "text/javascript", 1],
    ["mjs", "text/javascript", 1],
    ["txt", "text/plain", 1],
    ["csv", "text/csv", 1],
    ["md", "text/markdown", 1],
    ["ics", "text/calendar", 1],
    ["json", "application/json", 1],
    ["jsonld", "application/ld+json", 1],
    ["ndjson", "application/x-ndjson", 1],
    ["xml", "application/xml", 1],
    ["yaml", "application/yaml", 1],
    ["yml", "application/yaml", 1],
    ["toml", "application/toml", 1],
    ["pdf", "application/pdf", 0],
    ["zip", "application/zip", 0],
    ["gz", "application/gzip", 0],
    ["tar", "application/x-tar", 1],
    ["7z", "application/x-7z-compressed", 0],
    ["rar", "application/vnd.rar", 0],
    ["bz2", "application/x-bzip2", 0],
    ["xz", "application/x-xz", 0],
    ["zst", "application/zstd", 0],
    ["wasm", "application/wasm", 1],
    ["bin", "application/octet-stream", 1],
    ["exe", "application/vnd.microsoft.portable-executable", 1],
    ["rtf", "application/rtf", 1],
    ["sql", "application/sql", 1],
    ["graphql", "application/graphql", 1],
    ["rss", "application/rss+xml", 1],
    ["atom", "application/atom+xml", 1],
    ["xhtml", "application/xhtml+xml", 1],
    ["xsl", "application/xslt+xml", 1],
    ["soap", "application/soap+xml", 1],
    ["webmanifest", "application/manifest+json", 1],
    ["map", "application/json", 1],
    ["doc", "application/msword", 0],
    ["docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", 0],
    ["xls", "application/vnd.ms-excel", 0],
    ["xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", 0],
    ["pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation", 0],
    ["png", "image/png", 0],
    ["jpg", "image/jpeg", 0],
    ["jpeg", "image/jpeg", 0],
    ["gif", "image/gif", 0],
    ["webp", "image/webp", 0],
    ["avif", "image/avif", 0],
    ["svg", "image/svg+xml", 1],
    ["ico", "image/vnd.microsoft.icon", 1],
    ["bmp", "image/bmp", 1],
    ["tif", "image/tiff", 1],
    ["tiff", "image/tiff", 1],
    ["heic", "image/heic", 0],
    ["mp3", "audio/mpeg", 0],
    ["wav", "audio/wav", 1],
    ["ogg", "audio/ogg", 0],
    ["flac", "audio/flac", 0],
    ["m4a", "audio/mp4", 0],
    ["opus", "audio/opus", 0],
    ["mp4", "video/mp4", 0],
    ["webm", "video/webm", 0],
    ["mov", "video/quicktime", 0],
    ["mkv", "video/x-matroska", 0],
    ["avi", "video/x-msvideo", 0],
    ["woff", "font/woff", 0],
    ["woff2", "font/woff2", 0],
    ["ttf", "font/ttf", 1],
    ["otf", "font/otf", 1],
    ["glb", "model/gltf-binary", 0],
    ["gltf", "model/gltf+json", 1],
    ["eml", "message/rfc822", 1],
  ] as const
).map(([ext, mime, c]) => ({ ext, mime, compressible: !!c }));

export const MIME_BY_EXT: ReadonlyMap<string, string> = new Map(MIME_TABLE.map((m) => [m.ext, m.mime]));

/** Whether on-the-wire compression of this media type is worthwhile. */
export function isCompressibleType(mime: string): boolean {
  const m = parseMediaType(mime);
  if (!m.valid) return false;
  const full = `${m.type}/${m.subtype}`;
  if (m.type === "text") return true;
  if (m.suffix === "json" || m.suffix === "xml") return true;
  if (
    /^application\/(json|xml|javascript|x-ndjson|yaml|graphql|wasm|sql|rtf|x-tar|x-www-form-urlencoded|soap\+xml|x-javascript)$/.test(full)
  )
    return true;
  return MIME_TABLE.find((t) => t.mime === full)?.compressible ?? false;
}

export interface Sniffed {
  mime: string;
  label: string;
  /** How it was recognised. */
  via: "magic-bytes" | "text-structure";
  confidence: "high" | "medium" | "low";
}

const SIGS: { mime: string; label: string; at?: number; bytes: (number | null)[] }[] = [
  { mime: "image/png", label: "PNG image", bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: "image/jpeg", label: "JPEG image", bytes: [0xff, 0xd8, 0xff] },
  { mime: "image/gif", label: "GIF image", bytes: [0x47, 0x49, 0x46, 0x38, null, 0x61] },
  { mime: "image/webp", label: "WebP image", bytes: [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50] },
  { mime: "image/bmp", label: "BMP image", bytes: [0x42, 0x4d] },
  { mime: "image/vnd.microsoft.icon", label: "ICO icon", bytes: [0, 0, 1, 0] },
  { mime: "image/tiff", label: "TIFF image (little endian)", bytes: [0x49, 0x49, 0x2a, 0] },
  { mime: "image/tiff", label: "TIFF image (big endian)", bytes: [0x4d, 0x4d, 0, 0x2a] },
  { mime: "image/avif", label: "AVIF image", bytes: [null, null, null, null, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66] },
  { mime: "video/mp4", label: "MP4 / ISO base media", bytes: [null, null, null, null, 0x66, 0x74, 0x79, 0x70] },
  { mime: "application/pdf", label: "PDF document", bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  { mime: "application/postscript", label: "PostScript", bytes: [0x25, 0x21, 0x50, 0x53] },
  { mime: "application/zip", label: "ZIP archive (also docx, xlsx, jar, apk)", bytes: [0x50, 0x4b, 0x03, 0x04] },
  { mime: "application/gzip", label: "gzip stream", bytes: [0x1f, 0x8b, 0x08] },
  { mime: "application/x-bzip2", label: "bzip2 stream", bytes: [0x42, 0x5a, 0x68] },
  { mime: "application/x-xz", label: "xz stream", bytes: [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00] },
  { mime: "application/zstd", label: "Zstandard stream", bytes: [0x28, 0xb5, 0x2f, 0xfd] },
  { mime: "application/x-7z-compressed", label: "7-Zip archive", bytes: [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c] },
  { mime: "application/vnd.rar", label: "RAR archive", bytes: [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07] },
  { mime: "application/wasm", label: "WebAssembly module", bytes: [0x00, 0x61, 0x73, 0x6d] },
  { mime: "application/x-sqlite3", label: "SQLite database", bytes: [0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66] },
  { mime: "application/x-elf", label: "ELF executable", bytes: [0x7f, 0x45, 0x4c, 0x46] },
  { mime: "application/vnd.microsoft.portable-executable", label: "Windows executable (MZ)", bytes: [0x4d, 0x5a] },
  { mime: "application/java-archive", label: "Java class file", bytes: [0xca, 0xfe, 0xba, 0xbe] },
  { mime: "audio/mpeg", label: "MP3 with ID3 tag", bytes: [0x49, 0x44, 0x33] },
  { mime: "audio/mpeg", label: "MP3 frame", bytes: [0xff, 0xfb] },
  { mime: "audio/ogg", label: "Ogg container", bytes: [0x4f, 0x67, 0x67, 0x53] },
  { mime: "audio/flac", label: "FLAC audio", bytes: [0x66, 0x4c, 0x61, 0x43] },
  { mime: "audio/wav", label: "WAV audio", bytes: [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x41, 0x56, 0x45] },
  { mime: "video/webm", label: "WebM / Matroska", bytes: [0x1a, 0x45, 0xdf, 0xa3] },
  { mime: "font/woff", label: "WOFF font", bytes: [0x77, 0x4f, 0x46, 0x46] },
  { mime: "font/woff2", label: "WOFF2 font", bytes: [0x77, 0x4f, 0x46, 0x32] },
  { mime: "font/ttf", label: "TrueType font", bytes: [0x00, 0x01, 0x00, 0x00] },
  { mime: "font/otf", label: "OpenType font", bytes: [0x4f, 0x54, 0x54, 0x4f] },
  { mime: "application/x-tar", label: "tar archive", at: 257, bytes: [0x75, 0x73, 0x74, 0x61, 0x72] },
];

export function sniffBytes(b: Uint8Array): Sniffed | null {
  for (const s of SIGS) {
    const at = s.at ?? 0;
    if (b.length < at + s.bytes.length) continue;
    if (s.bytes.every((x, i) => x === null || b[at + i] === x))
      return { mime: s.mime, label: s.label, via: "magic-bytes", confidence: s.bytes.length >= 4 ? "high" : "medium" };
  }
  return null;
}

/** Structural detection of text content. Never throws; JSON is detected by a real parse. */
export function sniffText(text: string): Sniffed {
  const t = text.replace(/^\uFEFF/, "").trim();
  const mk = (mime: string, label: string, confidence: Sniffed["confidence"] = "high"): Sniffed => ({
    mime,
    label,
    via: "text-structure",
    confidence,
  });
  if (!t) return mk("application/octet-stream", "empty body", "low");
  if (/^[[{]/.test(t) || /^"/.test(t)) {
    try {
      JSON.parse(t);
      return mk("application/json", "valid JSON document");
    } catch {
      const lines = t.split("\n").filter((l) => l.trim());
      if (lines.length > 1 && lines.every((l) => /^[[{]/.test(l.trim()) && safeJson(l)))
        return mk("application/x-ndjson", "newline-delimited JSON");
      if (/^[[{]/.test(t)) return mk("application/json", "looks like JSON but does not parse", "low");
    }
  }
  if (/^<svg[\s>]/i.test(t) || (/^<\?xml/i.test(t) && /<svg[\s>]/i.test(t))) return mk("image/svg+xml", "SVG image");
  if (/^<!doctype html|^<html[\s>]/i.test(t) || /<(head|body|div|script|p)[\s>]/i.test(t.slice(0, 2000)))
    return mk("text/html", "HTML document", /^<!doctype html/i.test(t) ? "high" : "medium");
  if (/^<\?xml/i.test(t))
    return /<(rss|feed)[\s>]/i.test(t)
      ? mk(/<feed/i.test(t) ? "application/atom+xml" : "application/rss+xml", "XML feed")
      : /<(soap|Envelope)[:\s>]/i.test(t)
        ? mk("application/soap+xml", "SOAP envelope")
        : mk("application/xml", "XML document");
  if (/^<[A-Za-z][\w:.-]*[\s/>]/.test(t) && /<\/[A-Za-z][\w:.-]*>\s*$/.test(t)) return mk("application/xml", "XML-like markup", "medium");
  if (
    /^(query|mutation|subscription|fragment)\b[^{]*\{/.test(t) ||
    (/^\{\s*[A-Za-z_]\w*[\s({]/.test(t) === false && /^(query|mutation)\s/.test(t))
  )
    return mk("application/graphql", "GraphQL document", "medium");
  if (/^[\w.%~+-]+=[^&\s]*(&[\w.%~+-]+=[^&\s]*)*$/.test(t)) return mk("application/x-www-form-urlencoded", "URL-encoded form data");
  if (/^--[\w'()+_,./:=?-]{1,70}\r?\n(Content-Disposition|Content-Type):/i.test(t))
    return mk("multipart/form-data", "multipart body", "medium");
  if (/^%PDF-/.test(t)) return mk("application/pdf", "PDF document");
  if (
    /^(---\s*\n|[A-Za-z_][\w -]*:\s)/m.test(t) &&
    !/[{};]\s*$/m.test(t) &&
    t.split("\n").filter((l) => /^[\w "'-]+:(\s|$)|^\s*- /.test(l)).length >= Math.max(2, t.split("\n").length * 0.6)
  )
    return mk("application/yaml", "YAML document", "medium");
  const rows = t.split("\n").filter((l) => l.trim());
  if (rows.length > 1) {
    const sep = [",", "\t", ";"].find(
      (s) => rows.length > 1 && rows.every((r) => r.split(s).length === rows[0].split(s).length && r.split(s).length > 1),
    );
    if (sep) return mk(sep === "\t" ? "text/tab-separated-values" : "text/csv", "delimited table (CSV / TSV)", "medium");
  }
  if (/^(function|const|let|var|import|export|class)\s|=>\s*[{(]|\bdocument\.|\bconsole\./.test(t) && /[;{}]/.test(t))
    return mk("text/javascript", "JavaScript source", "low");
  if (/^[^{}]+\{[^{}]*:[^{}]*\}/.test(t) && /[.#@a-z][\w-]*\s*\{[^}]*;/i.test(t)) return mk("text/css", "CSS stylesheet", "low");
  if (/[\u0000-\u0008\u000e-\u001f]/.test(t)) return mk("application/octet-stream", "binary data (control characters)", "medium");
  return mk("text/plain", "plain text", "medium");
}

function safeJson(s: string): boolean {
  try {
    JSON.parse(s);
    return true;
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ Cache-Control

export interface CcDirective {
  name: string;
  value?: string;
}
export interface CacheControl {
  directives: CcDirective[];
  issues: Issue[];
}

export function parseCacheControl(raw: string): CacheControl {
  const issues: Issue[] = [];
  const directives: CcDirective[] = [];
  for (const part of splitList(raw)) {
    const i = part.indexOf("=");
    const name = (i < 0 ? part : part.slice(0, i)).trim().toLowerCase();
    const value = i < 0 ? undefined : unquote(part.slice(i + 1));
    if (!isToken(name)) {
      issues.push(issue("error", "CC_SYNTAX", `"${part.slice(0, 40)}" is not a valid directive.`));
      continue;
    }
    directives.push({ name, value });
  }
  return { directives, issues };
}

const CC_RESPONSE = new Set([
  "max-age",
  "s-maxage",
  "no-cache",
  "no-store",
  "no-transform",
  "must-revalidate",
  "proxy-revalidate",
  "must-understand",
  "private",
  "public",
  "immutable",
  "stale-while-revalidate",
  "stale-if-error",
]);
const CC_REQUEST = new Set([
  "max-age",
  "max-stale",
  "min-fresh",
  "no-cache",
  "no-store",
  "no-transform",
  "only-if-cached",
  "stale-if-error",
]);
const CC_NUMERIC = new Set(["max-age", "s-maxage", "stale-while-revalidate", "stale-if-error", "min-fresh"]);

export function humanDuration(sec: number): string {
  if (sec === 0) return "0 seconds";
  const units: [string, number][] = [
    ["year", 31536000],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
    ["second", 1],
  ];
  const parts: string[] = [];
  let rest = sec;
  for (const [n, s] of units) {
    const q = Math.floor(rest / s);
    if (q > 0) {
      parts.push(`${q} ${n}${q > 1 ? "s" : ""}`);
      rest -= q * s;
    }
    if (parts.length === 2) break;
  }
  return parts.join(" ");
}

/** Validates directives and reports contradictions. */
export function analyzeCacheControl(cc: CacheControl, kind: "request" | "response"): CacheControl & { summary: string[] } {
  const issues = [...cc.issues];
  const d = new Map<string, CcDirective>();
  const summary: string[] = [];
  const known = kind === "request" ? CC_REQUEST : CC_RESPONSE;
  for (const x of cc.directives) {
    if (d.has(x.name))
      issues.push(
        issue(
          "warn",
          "CC_DUP",
          `Directive ${x.name} appears more than once; caches may treat conflicting duplicates as stale (RFC 9111 4.2.1).`,
        ),
      );
    else d.set(x.name, x);
    if (!known.has(x.name))
      issues.push(
        issue(
          CC_RESPONSE.has(x.name) || CC_REQUEST.has(x.name) ? "warn" : "info",
          "CC_UNKNOWN",
          `${x.name} is ${CC_RESPONSE.has(x.name) || CC_REQUEST.has(x.name) ? `a ${kind === "request" ? "response" : "request"} directive and has no effect here` : "not a registered directive and is ignored by caches that do not know it"}.`,
        ),
      );
    if (CC_NUMERIC.has(x.name) && !(x.value !== undefined && /^\d+$/.test(x.value)))
      issues.push(
        issue(
          "error",
          "CC_DELTA",
          `${x.name} needs a non-negative integer number of seconds (found ${x.value === undefined ? "nothing" : `"${x.value}"`}).`,
        ),
      );
    if (x.name === "max-stale" && x.value !== undefined && !/^\d+$/.test(x.value))
      issues.push(issue("error", "CC_DELTA", "max-stale takes an optional non-negative integer."));
    if (
      [
        "no-store",
        "no-transform",
        "must-revalidate",
        "proxy-revalidate",
        "public",
        "immutable",
        "only-if-cached",
        "must-understand",
      ].includes(x.name) &&
      x.value !== undefined
    )
      issues.push(issue("warn", "CC_NO_ARG", `${x.name} takes no argument; "=${x.value}" is ignored.`));
    if (x.value !== undefined && /^\d+$/.test(x.value) && Number(x.value) > 2 ** 31)
      issues.push(issue("info", "CC_OVERFLOW", `${x.name}=${x.value} exceeds 2^31; caches clamp it to 2147483648.`));
  }
  const num = (n: string): number | null => (d.has(n) && /^\d+$/.test(d.get(n)!.value ?? "") ? Number(d.get(n)!.value) : null);
  const maxAge = num("max-age");
  const smax = num("s-maxage");
  if (kind === "response") {
    if (d.has("public") && d.has("private")) issues.push(issue("error", "CC_PUBLIC_PRIVATE", "public and private contradict each other."));
    if (d.has("no-store") && (maxAge !== null || smax !== null || d.has("public") || d.has("immutable") || d.has("stale-while-revalidate")))
      issues.push(
        issue(
          "warn",
          "CC_NOSTORE_CONFLICT",
          "no-store forbids storing the response, so max-age / public / immutable / stale-* have no effect.",
        ),
      );
    if (d.has("no-cache") && maxAge !== null && maxAge > 0)
      issues.push(
        issue(
          "warn",
          "CC_NOCACHE_MAXAGE",
          "no-cache forces revalidation on every use, which makes max-age pointless (it only keeps the stored copy for revalidation).",
        ),
      );
    if (d.has("immutable") && maxAge === null && smax === null)
      issues.push(issue("warn", "CC_IMMUTABLE_NO_MAXAGE", "immutable only helps together with a long max-age."));
    if (d.has("immutable") && maxAge !== null && maxAge < 86400)
      issues.push(issue("info", "CC_IMMUTABLE_SHORT", "immutable is meant for fingerprinted assets with a max-age of a year (31536000)."));
    if (d.has("private") && smax !== null)
      issues.push(
        issue("info", "CC_PRIVATE_SMAXAGE", "s-maxage applies to shared caches, which must not store private responses: it has no effect."),
      );
    if (d.has("must-revalidate") && maxAge === null && smax === null)
      issues.push(
        issue(
          "info",
          "CC_MUSTREVAL_NO_FRESH",
          "must-revalidate only matters once the response has gone stale; without max-age it is stale at once.",
        ),
      );
    if (d.has("must-revalidate") && d.has("stale-while-revalidate"))
      issues.push(
        issue(
          "info",
          "CC_MUSTREVAL_SWR",
          "must-revalidate forbids serving stale responses; stale-while-revalidate asks to serve them. Browsers follow must-revalidate.",
        ),
      );
    if (maxAge === 0 && !d.has("must-revalidate") && !d.has("no-cache") && !d.has("no-store"))
      issues.push(
        issue(
          "info",
          "CC_MAXAGE_ZERO",
          "max-age=0 without must-revalidate or no-cache: caches may still serve it stale when disconnected.",
        ),
      );
    if (maxAge !== null && maxAge > 31536000)
      issues.push(issue("warn", "CC_MAXAGE_LONG", "max-age above one year is clamped by browsers and has no extra effect."));
    if (smax !== null && maxAge !== null && smax < maxAge)
      issues.push(
        issue("info", "CC_SMAXAGE_SHORTER", "s-maxage is shorter than max-age: shared caches (CDN) revalidate more often than browsers."),
      );
    if (d.has("no-cache") && d.get("no-cache")?.value)
      issues.push(issue("info", "CC_FIELD_LIST", "no-cache with a field list only forces revalidation of the named headers."));
    if (!d.size) issues.push(issue("info", "CC_EMPTY", "No directives: caches may apply heuristic freshness (10% of Last-Modified age)."));
    if (d.has("no-store")) summary.push("Not stored by any cache (browser or CDN).");
    else {
      if (d.has("no-cache")) summary.push("Stored, but must be revalidated before every reuse.");
      else if (maxAge !== null)
        summary.push(`Fresh for ${humanDuration(maxAge)} in browsers${smax !== null ? `, ${humanDuration(smax)} in shared caches` : ""}.`);
      else if (smax !== null) summary.push(`Fresh for ${humanDuration(smax)} in shared caches only.`);
      summary.push(
        d.has("private")
          ? "Browser (private) cache only."
          : d.has("public")
            ? "Any cache may store it, even for authenticated requests."
            : "Shared caches may store it unless the request was authenticated.",
      );
      if (d.has("immutable")) summary.push("The browser will not revalidate during the freshness lifetime, even on reload.");
      if (d.has("stale-while-revalidate"))
        summary.push(
          `After expiry a stale copy may be served for ${humanDuration(num("stale-while-revalidate") ?? 0)} while it revalidates in the background.`,
        );
      if (d.has("stale-if-error"))
        summary.push(`A stale copy may be served for ${humanDuration(num("stale-if-error") ?? 0)} when the origin fails.`);
      if (d.has("must-revalidate")) summary.push("Once stale, it must be revalidated (never served stale).");
    }
  } else {
    if (d.has("only-if-cached") && (d.has("no-cache") || (d.has("max-age") && maxAge === 0)))
      issues.push(issue("warn", "CC_REQ_CONFLICT", "only-if-cached cannot be combined with forced revalidation."));
    if (d.has("no-store")) summary.push("Asks caches not to store the request or its response.");
    if (d.has("no-cache")) summary.push("Asks caches to revalidate before answering.");
    if (maxAge !== null) summary.push(`Accepts a stored response no older than ${humanDuration(maxAge)}.`);
    if (d.has("max-stale"))
      summary.push(
        "Accepts stale responses" +
          (d.get("max-stale")?.value ? ` up to ${humanDuration(Number(d.get("max-stale")!.value))} past expiry.` : " of any age."),
      );
    if (d.has("min-fresh")) summary.push(`Wants a response that stays fresh for at least ${humanDuration(num("min-fresh") ?? 0)}.`);
    if (d.has("only-if-cached")) summary.push("Only a cached answer is acceptable (504 if none).");
  }
  return { directives: cc.directives, issues, summary };
}

export interface CacheControlSpec {
  public?: boolean;
  private?: boolean;
  noCache?: boolean;
  noStore?: boolean;
  noTransform?: boolean;
  mustRevalidate?: boolean;
  proxyRevalidate?: boolean;
  mustUnderstand?: boolean;
  immutable?: boolean;
  maxAge?: number | null;
  sMaxAge?: number | null;
  staleWhileRevalidate?: number | null;
  staleIfError?: number | null;
}

export function buildCacheControl(s: CacheControlSpec): string {
  const out: string[] = [];
  if (s.noStore) out.push("no-store");
  if (s.noCache) out.push("no-cache");
  if (s.public) out.push("public");
  if (s.private) out.push("private");
  const n = (k: string, v: number | null | undefined) => {
    if (v !== undefined && v !== null && Number.isFinite(v) && v >= 0) out.push(`${k}=${Math.trunc(v)}`);
  };
  n("max-age", s.maxAge);
  n("s-maxage", s.sMaxAge);
  if (s.mustRevalidate) out.push("must-revalidate");
  if (s.proxyRevalidate) out.push("proxy-revalidate");
  if (s.mustUnderstand) out.push("must-understand");
  if (s.noTransform) out.push("no-transform");
  if (s.immutable) out.push("immutable");
  n("stale-while-revalidate", s.staleWhileRevalidate);
  n("stale-if-error", s.staleIfError);
  return out.join(", ");
}

export const CACHE_PRESETS: Record<string, CacheControlSpec> = {
  "static-immutable": { public: true, maxAge: 31536000, immutable: true },
  "static-revalidate": { public: true, maxAge: 3600, mustRevalidate: true },
  "html-revalidate": { noCache: true },
  "api-private": { private: true, maxAge: 60, mustRevalidate: true },
  "cdn-short": { public: true, maxAge: 0, sMaxAge: 300, staleWhileRevalidate: 60, staleIfError: 600 },
  "no-store": { noStore: true },
};

// ------------------------------------------------------------------ Accept*

export type AcceptKind = "media" | "language" | "token";
export interface AcceptItem {
  value: string;
  q: number;
  /** Media type parameters (without q). */
  params: MediaParam[];
  /** Position in the header. */
  index: number;
  raw: string;
}

const Q_RE = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/;

export function parseAccept(header: string, kind: AcceptKind): { items: AcceptItem[]; issues: Issue[] } {
  const issues: Issue[] = [];
  const items: AcceptItem[] = [];
  splitList(header).forEach((part, index) => {
    const ps = splitParams(part);
    const value = (ps.shift() ?? "").trim();
    let q = 1;
    let afterQ = false;
    const params: MediaParam[] = [];
    for (const p of ps) {
      const i = p.indexOf("=");
      const n = (i < 0 ? p : p.slice(0, i)).trim().toLowerCase();
      const v = i < 0 ? "" : unquote(p.slice(i + 1));
      if (n === "q" && !afterQ) {
        afterQ = true;
        if (!Q_RE.test(v)) {
          issues.push(issue("error", "Q_VALUE", `"${value}": q=${v} is invalid; use 0 to 1 with at most three decimals.`));
          q = Number.isFinite(Number(v)) ? Math.min(1, Math.max(0, Number(v))) : 1;
        } else q = Number(v);
      } else if (!afterQ) params.push({ name: n, value: v });
    }
    if (kind === "media") {
      if (!/^(\*\/\*|[^/\s]+\/\*|[^/\s*]+\/[^/\s*]+)$/.test(value) || value === "*/")
        issues.push(issue("error", "MEDIA_RANGE", `"${value}" is not a media range (type/subtype, type/* or */*).`));
      else if (/^\*\/[^*]/.test(value)) issues.push(issue("error", "MEDIA_RANGE", `"${value}" is invalid: */subtype is not allowed.`));
    } else if (kind === "language") {
      if (!/^(\*|[A-Za-z]{1,8}(-[A-Za-z0-9]{1,8})*)$/.test(value))
        issues.push(issue("error", "LANG_TAG", `"${value}" is not a language range (for example en, en-US, *).`));
    } else if (!(value === "*" || isToken(value))) issues.push(issue("error", "TOKEN", `"${value}" is not a token or *.`));
    items.push({ value: kind === "media" || kind === "language" ? value.toLowerCase() : value.toLowerCase(), q, params, index, raw: part });
  });
  if (!items.length) issues.push(issue("info", "ACCEPT_EMPTY", "Empty list."));
  const seen = new Set<string>();
  for (const it of items) {
    const k = it.value + JSON.stringify(it.params);
    if (seen.has(k)) issues.push(issue("warn", "ACCEPT_DUP", `"${it.value}" is listed twice.`));
    seen.add(k);
  }
  return { items, issues };
}

const specificity = (it: AcceptItem): number =>
  it.value === "*/*" || it.value === "*" ? 0 : it.value.endsWith("/*") ? 1 : 2 + it.params.length;

/** Items sorted by q desc, then specificity, then header order. */
export const sortAccept = (items: AcceptItem[]): AcceptItem[] =>
  [...items].sort((a, b) => b.q - a.q || specificity(b) - specificity(a) || a.index - b.index);

export function formatQ(q: number): string {
  return q >= 1 ? "1" : String(Math.round(q * 1000) / 1000);
}

/** Builds an Accept-style header; `auto` assigns descending q-values (1, 0.9, 0.8 ...) to items without one. */
export function buildAccept(values: { value: string; q?: number | null }[], auto: boolean): string {
  return values
    .map((v, i) => {
      const q = v.q ?? (auto ? Math.max(0.1, Math.round((1 - i * 0.1) * 10) / 10) : null);
      return q === null || q >= 1 ? v.value : `${v.value};q=${formatQ(q)}`;
    })
    .join(", ");
}

export interface NegotiationRow {
  offer: string;
  q: number;
  matchedRange: string | null;
  note: string;
}
export interface NegotiationResult {
  chosen: string | null;
  status: 200 | 406;
  rows: NegotiationRow[];
  notes: string[];
}

/** Proactive content negotiation (RFC 9110 12.5): the most specific matching range gives each offer its q; highest q wins, server order breaks ties. */
export function negotiate(kind: "media" | "language" | "encoding" | "charset", header: string | null, offers: string[]): NegotiationResult {
  const notes: string[] = [];
  const rows: NegotiationRow[] = [];
  const parsed =
    header !== null && header.trim() !== ""
      ? parseAccept(header, kind === "media" ? "media" : kind === "language" ? "language" : "token")
      : null;
  if (!parsed) {
    if (kind === "media" || kind === "language") notes.push("No header: every offer is acceptable; the server chooses (first offer).");
    else if (kind === "encoding")
      notes.push("No Accept-Encoding: any coding is acceptable per RFC 9110, but servers should send identity.");
    return {
      chosen: offers[0] ?? null,
      status: offers.length ? 200 : 406,
      rows: offers.map((o, i) => ({ offer: o, q: 1, matchedRange: null, note: i === 0 ? "first offer" : "acceptable" })),
      notes,
    };
  }
  const items = parsed.items;
  for (const offer of offers) {
    let best: AcceptItem | null = null;
    let bestSpec = -1;
    const o = kind === "media" ? parseMediaType(offer) : null;
    for (const it of items) {
      let spec = -1;
      if (kind === "media" && o) {
        const [rt, rs] = it.value.split("/");
        if (!o.valid || (rt !== "*" && rt !== o.type) || (rs !== "*" && rs !== o.subtype)) continue;
        const need = it.params.every((p) => o.params.some((q) => q.name === p.name && q.value.toLowerCase() === p.value.toLowerCase()));
        if (!need) continue;
        spec = it.value === "*/*" ? 0 : rs === "*" ? 1 : 2 + it.params.length;
      } else if (kind === "language") {
        const tag = offer.toLowerCase();
        if (it.value === "*") spec = 0;
        else if (tag === it.value || tag.startsWith(it.value + "-")) spec = it.value.length + 1;
      } else {
        const v = offer.toLowerCase().replace(/^x-/, "");
        if (it.value === "*") spec = 0;
        else if (it.value.replace(/^x-/, "") === v) spec = 1 + it.value.length;
      }
      if (spec > bestSpec) {
        best = it;
        bestSpec = spec;
      }
    }
    let q = best ? best.q : 0;
    let note = best ? (q === 0 ? "explicitly refused (q=0)" : "acceptable") : "no matching range";
    if (kind === "encoding" && offer.toLowerCase() === "identity" && !best) {
      q = 1;
      note = "identity is always acceptable unless refused with identity;q=0 or *;q=0";
    }
    rows.push({ offer, q, matchedRange: best ? best.raw.trim() : null, note });
  }
  let chosen: NegotiationRow | null = null;
  for (const r of rows) if (r.q > 0 && (!chosen || r.q > chosen.q)) chosen = r;
  if (chosen) rows.find((r) => r === chosen)!.note += " (chosen)";
  else
    notes.push(
      kind === "media"
        ? "Nothing acceptable: the server may answer 406 Not Acceptable (or ignore Accept and send its default)."
        : "Nothing acceptable.",
    );
  if (kind === "language") notes.push("Language matching here is RFC 4647 basic filtering (prefix match on whole subtags).");
  return { chosen: chosen?.offer ?? null, status: chosen ? 200 : 406, rows, notes };
}

// ------------------------------------------------------------------ ETags

export interface ParsedEtag {
  weak: boolean;
  opaque: string;
  valid: boolean;
  raw: string;
}
export function parseEtag(raw: string): ParsedEtag {
  const t = raw.trim();
  const m = /^(W\/)?"([\x21\x23-\x7e\x80-\xff]*)"$/.exec(t);
  return m ? { weak: !!m[1], opaque: m[2], valid: true, raw: t } : { weak: false, opaque: t, valid: false, raw: t };
}
export const strongMatch = (a: ParsedEtag, b: ParsedEtag): boolean => a.valid && b.valid && !a.weak && !b.weak && a.opaque === b.opaque;
export const weakMatch = (a: ParsedEtag, b: ParsedEtag): boolean => a.valid && b.valid && a.opaque === b.opaque;

export type EtagAlgo = "sha256" | "sha1" | "sha512" | "md5" | "fnv1a32" | "fnv1a64";
export interface EtagOptions {
  algo: EtagAlgo;
  weak: boolean;
  /** Hex characters kept from the digest (8 to 64). */
  length: number;
  /** hash: "abcd"; size-hash: "1f4-abcd" (hex length prefix, nginx / Apache style); base64: base64url digest. */
  style: "hash" | "size-hash" | "base64";
}

export async function hashBytes(algo: EtagAlgo, data: Uint8Array): Promise<Uint8Array> {
  if (algo === "sha256") return shaDigest("SHA-256", data);
  if (algo === "sha1") return shaDigest("SHA-1", data);
  if (algo === "sha512") return shaDigest("SHA-512", data);
  if (algo === "md5") return fromHex(md5(data))!;
  return fromHex(algo === "fnv1a32" ? fnv1a32(data) : fnv1a64(data))!;
}

export async function generateEtag(data: Uint8Array, o: EtagOptions): Promise<{ etag: string; digestHex: string }> {
  const digest = await hashBytes(o.algo, data);
  const hex = toHex(digest);
  const len = Math.min(Math.max(o.length, 8), hex.length);
  const core =
    o.style === "base64"
      ? toBase64(digest)
          .replace(/=+$/, "")
          .slice(0, Math.ceil((len * 4) / 6))
      : hex.slice(0, len);
  const opaque = o.style === "size-hash" ? `${data.length.toString(16)}-${core}` : core;
  return { etag: `${o.weak ? "W/" : ""}"${opaque}"`, digestHex: hex };
}

// ------------------------------------------------------------------ conditional requests (RFC 9110 13.2)

export interface ConditionalInput {
  method: string;
  ifMatch?: string;
  ifNoneMatch?: string;
  ifModifiedSince?: string;
  ifUnmodifiedSince?: string;
  ifRange?: string;
  range?: string;
}
export interface ResourceState {
  exists: boolean;
  etag?: string;
  /** ms since epoch. */
  lastModified?: number | null;
}
export interface CondStep {
  step: number;
  header: string;
  evaluated: boolean;
  result: string;
}
export interface CondOutcome {
  status: number;
  reason: string;
  steps: CondStep[];
  rangeApplies: boolean;
}

function etagList(v: string): { star: boolean; tags: ParsedEtag[] } {
  const parts = splitList(v);
  return { star: parts.includes("*"), tags: parts.filter((x) => x !== "*").map(parseEtag) };
}

/** Evaluates the precondition headers in the order of RFC 9110 13.2.2 against a resource state. */
export function evaluateConditional(inp: ConditionalInput, st: ResourceState): CondOutcome {
  const method = inp.method.toUpperCase();
  const steps: CondStep[] = [];
  const cur = st.etag ? parseEtag(st.etag) : null;
  const ret = (status: number, reason: string, rangeApplies = false): CondOutcome => ({ status, reason, steps, rangeApplies });
  const safe = method === "GET" || method === "HEAD";

  const im = inp.ifMatch?.trim();
  if (im) {
    const l = etagList(im);
    const ok = l.star ? st.exists : !!cur && st.exists && l.tags.some((t) => strongMatch(t, cur));
    steps.push({
      step: 1,
      header: "If-Match",
      evaluated: true,
      result: ok ? "true (strong comparison matched): continue" : l.star ? "false (no current representation)" : "false (no strong match)",
    });
    if (!ok) return ret(412, "If-Match failed: the stored representation is not the one the client edited (lost-update protection).");
  } else steps.push({ step: 1, header: "If-Match", evaluated: false, result: "absent" });

  const ius = inp.ifUnmodifiedSince?.trim();
  if (!im && ius) {
    const d = parseHttpDate(ius);
    if (!d) steps.push({ step: 2, header: "If-Unmodified-Since", evaluated: false, result: "invalid date: ignored" });
    else if (st.lastModified == null)
      steps.push({
        step: 2,
        header: "If-Unmodified-Since",
        evaluated: true,
        result: "no Last-Modified: condition cannot be evaluated, ignored",
      });
    else {
      const ok = Math.floor(st.lastModified / 1000) * 1000 <= d.ms;
      steps.push({
        step: 2,
        header: "If-Unmodified-Since",
        evaluated: true,
        result: ok ? "true (not modified since): continue" : "false (modified since)",
      });
      if (!ok) return ret(412, "If-Unmodified-Since failed: the resource changed after that date.");
    }
  } else
    steps.push({ step: 2, header: "If-Unmodified-Since", evaluated: false, result: im ? "skipped because If-Match is present" : "absent" });

  const inm = inp.ifNoneMatch?.trim();
  if (inm) {
    const l = etagList(inm);
    const hit = l.star ? st.exists : !!cur && l.tags.some((t) => weakMatch(t, cur));
    steps.push({
      step: 3,
      header: "If-None-Match",
      evaluated: true,
      result: hit ? "false (a validator matches, weak comparison)" : "true (no match): continue",
    });
    if (hit)
      return safe
        ? ret(304, "If-None-Match matched: the client's copy is current (304 Not Modified).")
        : ret(412, "If-None-Match matched for an unsafe method: for example `If-None-Match: *` on PUT means create only if absent.");
  } else steps.push({ step: 3, header: "If-None-Match", evaluated: false, result: "absent" });

  const ims = inp.ifModifiedSince?.trim();
  if (!inm && ims && safe) {
    const d = parseHttpDate(ims);
    if (!d) steps.push({ step: 4, header: "If-Modified-Since", evaluated: false, result: "invalid date: ignored" });
    else if (st.lastModified == null)
      steps.push({ step: 4, header: "If-Modified-Since", evaluated: true, result: "no Last-Modified: ignored" });
    else {
      const notModified = Math.floor(st.lastModified / 1000) * 1000 <= d.ms;
      steps.push({
        step: 4,
        header: "If-Modified-Since",
        evaluated: true,
        result: notModified ? "false (not modified since)" : "true (modified since): continue",
      });
      if (notModified) return ret(304, "If-Modified-Since: the resource has not changed since that date (304 Not Modified).");
    }
  } else
    steps.push({
      step: 4,
      header: "If-Modified-Since",
      evaluated: false,
      result: inm ? "skipped because If-None-Match is present" : !safe && ims ? "only evaluated for GET and HEAD" : "absent",
    });

  let rangeApplies = false;
  const rng = inp.range?.trim();
  const ir = inp.ifRange?.trim();
  if (rng && method === "GET") {
    if (ir) {
      const et = parseEtag(ir);
      let ok = false;
      let why: string;
      if (et.valid) {
        ok = !!cur && strongMatch(et, cur);
        why = et.weak ? "false (a weak ETag never matches If-Range)" : ok ? "true (strong ETag equal)" : "false (ETag differs)";
      } else {
        const d = parseHttpDate(ir);
        if (!d) why = "false (neither an entity-tag nor an HTTP-date): Range ignored";
        else {
          ok = st.lastModified != null && Math.floor(st.lastModified / 1000) * 1000 === d.ms;
          why = ok ? "true (date equals Last-Modified exactly)" : "false (date differs: a date comparison must be exact)";
        }
      }
      steps.push({ step: 5, header: "If-Range", evaluated: true, result: why });
      if (!ok) return ret(200, "If-Range failed: the Range header is ignored and the full representation is sent (200 OK).");
    } else steps.push({ step: 5, header: "If-Range", evaluated: false, result: "absent" });
    rangeApplies = true;
  } else steps.push({ step: 5, header: "If-Range", evaluated: false, result: rng ? "Range only applies to GET" : "no Range header" });

  if (!st.exists) return ret(404, "All preconditions passed (or none was sent) but the resource does not exist.");
  return rangeApplies
    ? ret(206, "All preconditions passed: the server evaluates Range (206 Partial Content, or 416 when unsatisfiable).", true)
    : ret(200, "All preconditions passed: the method is performed normally.");
}

// ------------------------------------------------------------------ ranges

export interface RangeSpec {
  start: number | null;
  end: number | null;
  raw: string;
}
export interface ParsedRange {
  unit: string;
  specs: RangeSpec[];
  valid: boolean;
  issues: Issue[];
}

export function parseRangeHeader(raw: string): ParsedRange {
  const issues: Issue[] = [];
  const m = /^\s*([A-Za-z][\w-]*)\s*=\s*(.*)$/.exec(raw);
  if (!m) return { unit: "", specs: [], valid: false, issues: [issue("error", "RANGE_SYNTAX", "Range must look like bytes=0-99.")] };
  const unit = m[1].toLowerCase();
  const specs: RangeSpec[] = [];
  let valid = true;
  for (const part of m[2]
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)) {
    const s = /^(\d*)-(\d*)$/.exec(part);
    if (!s || (!s[1] && !s[2])) {
      issues.push(issue("error", "RANGE_SPEC", `"${part}" is not a range (first-last, first- or -suffix).`));
      valid = false;
      continue;
    }
    const start = s[1] ? Number(s[1]) : null;
    const end = s[2] ? Number(s[2]) : null;
    if (start !== null && end !== null && start > end) {
      issues.push(
        issue(
          "error",
          "RANGE_ORDER",
          `"${part}": first byte is greater than the last byte, so the whole header is invalid and ignored by servers.`,
        ),
      );
      valid = false;
    }
    if ((start !== null && !Number.isSafeInteger(start)) || (end !== null && !Number.isSafeInteger(end))) {
      issues.push(issue("error", "RANGE_BIG", `"${part}" is beyond 2^53.`));
      valid = false;
    }
    specs.push({ start, end, raw: part });
  }
  if (!specs.length && valid) {
    issues.push(issue("error", "RANGE_EMPTY", "No range specified."));
    valid = false;
  }
  if (unit !== "bytes") issues.push(issue("warn", "RANGE_UNIT", `Unit "${unit}" is not bytes: most servers only support bytes.`));
  if (specs.length > 5)
    issues.push(
      issue(
        "warn",
        "RANGE_MANY",
        "Many ranges: servers may answer 416 or 200 to limit abuse (RFC 9110 14.2 warns about overlapping range DoS).",
      ),
    );
  return { unit, specs, valid, issues };
}

export interface RangeResolution {
  status: 200 | 206 | 416;
  /** Satisfiable absolute ranges (inclusive). */
  ranges: { start: number; end: number }[];
  contentRange?: string;
  bytes: number;
  overlapping: boolean;
  notes: string[];
}

/** What a server answers for a Range header against a representation of `size` bytes. */
export function resolveRange(r: ParsedRange, size: number): RangeResolution {
  const notes: string[] = [];
  if (!r.valid || r.unit !== "bytes")
    return {
      status: 200,
      ranges: [],
      bytes: size,
      overlapping: false,
      notes: ["Invalid or unsupported Range: the server ignores it and sends the full representation (200)."],
    };
  const ranges: { start: number; end: number }[] = [];
  for (const s of r.specs) {
    if (s.start === null) {
      const n = s.end ?? 0;
      if (n === 0 || size === 0) {
        notes.push(`${s.raw}: empty suffix range is unsatisfiable.`);
        continue;
      }
      ranges.push({ start: Math.max(0, size - n), end: size - 1 });
    } else if (s.start >= size) {
      notes.push(`${s.raw}: first byte ${s.start} is at or beyond the end (${size} bytes): unsatisfiable.`);
    } else ranges.push({ start: s.start, end: s.end === null ? size - 1 : Math.min(s.end, size - 1) });
  }
  if (!ranges.length) return { status: 416, ranges, contentRange: `bytes */${size}`, bytes: 0, overlapping: false, notes };
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const overlapping = sorted.some((x, i) => i > 0 && x.start <= sorted[i - 1].end + 1);
  if (overlapping) notes.push("Ranges overlap or touch: a server should coalesce them into fewer ranges.");
  const bytes = ranges.reduce((n, x) => n + (x.end - x.start + 1), 0);
  if (ranges.length === 1)
    return { status: 206, ranges, contentRange: `bytes ${ranges[0].start}-${ranges[0].end}/${size}`, bytes, overlapping, notes };
  notes.push("Several ranges: the answer is multipart/byteranges, each part with its own Content-Range.");
  return { status: 206, ranges, bytes, overlapping, notes };
}

export function parseContentRange(raw: string): {
  unit: string;
  start: number | null;
  end: number | null;
  size: number | null;
  valid: boolean;
} {
  const m = /^\s*(\w+)\s+(?:(\d+)-(\d+)|\*)\/(\d+|\*)\s*$/.exec(raw);
  if (!m) return { unit: "", start: null, end: null, size: null, valid: false };
  const start = m[2] === undefined ? null : Number(m[2]);
  const end = m[3] === undefined ? null : Number(m[3]);
  const size = m[4] === "*" ? null : Number(m[4]);
  const valid = (start === null || (end !== null && start <= end && (size === null || end < size))) && !(start === null && size === null);
  return { unit: m[1].toLowerCase(), start, end, size, valid };
}

// ------------------------------------------------------------------ Authorization

export const basicAuthValue = (user: string, pass: string): string => `Basic ${toBase64(utf8(`${user}:${pass}`))}`;
export const TOKEN68_RE = /^[A-Za-z0-9\-._~+/]+=*$/;

export interface DigestParams {
  username: string;
  password: string;
  realm: string;
  nonce: string;
  uri: string;
  method: string;
  algorithm: "MD5" | "SHA-256";
  qop: "" | "auth";
  nc: string;
  cnonce: string;
  opaque?: string;
}

/** HTTP Digest (RFC 7616) Authorization header computed from the challenge fields. */
export async function digestAuthorization(p: DigestParams): Promise<string> {
  const H = async (s: string): Promise<string> => (p.algorithm === "MD5" ? md5(utf8(s)) : toHex(await shaDigest("SHA-256", utf8(s))));
  const ha1 = await H(`${p.username}:${p.realm}:${p.password}`);
  const ha2 = await H(`${p.method.toUpperCase()}:${p.uri}`);
  const response = p.qop ? await H(`${ha1}:${p.nonce}:${p.nc}:${p.cnonce}:${p.qop}:${ha2}`) : await H(`${ha1}:${p.nonce}:${ha2}`);
  const q = (s: string) => quoteString(s);
  const parts = [
    `username=${q(p.username)}`,
    `realm=${q(p.realm)}`,
    `nonce=${q(p.nonce)}`,
    `uri=${q(p.uri)}`,
    `algorithm=${p.algorithm}`,
    `response=${q(response)}`,
  ];
  if (p.qop) parts.push(`qop=${p.qop}`, `nc=${p.nc}`, `cnonce=${q(p.cnonce)}`);
  if (p.opaque) parts.push(`opaque=${q(p.opaque)}`);
  return `Digest ${parts.join(", ")}`;
}

/** Parses a WWW-Authenticate challenge list into schemes with parameters. */
export function parseChallenges(raw: string): { scheme: string; params: Record<string, string> }[] {
  const out: { scheme: string; params: Record<string, string> }[] = [];
  for (const part of splitList(raw)) {
    const m = /^([A-Za-z][\w-]*)\s+(.*)$/.exec(part);
    const kv = /^([A-Za-z][\w-]*)\s*=\s*(.*)$/.exec(part);
    if (m && !/^[A-Za-z][\w-]*\s*=/.test(part)) out.push({ scheme: m[1], params: parseKv(m[2]) });
    else if (kv && out.length) out[out.length - 1].params[kv[1].toLowerCase()] = unquote(kv[2]);
    else if (/^[A-Za-z][\w-]*$/.test(part)) out.push({ scheme: part, params: {} });
  }
  return out;
}
function parseKv(s: string): Record<string, string> {
  const r: Record<string, string> = {};
  const m = /^([A-Za-z][\w-]*)\s*=\s*(.*)$/.exec(s);
  if (m) r[m[1].toLowerCase()] = unquote(m[2]);
  else if (s.trim()) r["token68"] = s.trim();
  return r;
}
