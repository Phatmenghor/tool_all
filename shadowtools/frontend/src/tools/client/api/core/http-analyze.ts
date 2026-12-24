/* Analyzers for PASTED raw HTTP data: redirect chains, compression, protocol version and status/header consistency.
 * A browser cannot observe redirect hops, the negotiated protocol of a cross-origin response or the raw Content-Encoding of a
 * decoded body, so these functions work on `curl -sIL` style output the user pastes and the tools print the exact curl command. */
import { issue, parseHttpDate, type Issue } from "./http-base";
import {
  firstHeader,
  headerValues,
  isCompressibleType,
  parseCacheControl,
  parseHeaderBlock,
  parseMediaType,
  parseEtag,
  splitList,
  STATUS_BY_CODE,
  type HeaderLine,
} from "./http";

// ------------------------------------------------------------------ redirects

export interface Hop {
  index: number;
  url: string | null;
  status: number | null;
  location: string | null;
  /** Absolute next URL when it could be resolved. */
  next: string | null;
  headers: HeaderLine[];
}

const MAX_HOPS = 200;

function resolveUrl(loc: string, base: string | null): string | null {
  try {
    return new URL(loc, base ?? undefined).toString();
  } catch {
    return null;
  }
}

/** Reads a redirect chain from `curl -sIL` output (several HTTP blocks) or a hop list (`301 http://a/ -> https://a/`, `http://a/ 301`). */
export function parseChain(text: string, startUrl?: string): { hops: Hop[]; issues: Issue[]; format: "curl" | "list" } {
  const issues: Issue[] = [];
  const norm = text.replace(/\r\n?/g, "\n").trim();
  const hops: Hop[] = [];
  if (/^HTTP\/\d/im.test(norm) && /^HTTP\/\d(?:\.\d)?\s+\d{3}/im.test(norm)) {
    const blocks = norm.split(/\n\s*\n(?=HTTP\/\d)/i).filter((b) => b.trim());
    let url: string | null = startUrl ?? null;
    for (const b of blocks.slice(0, MAX_HOPS)) {
      const hb = parseHeaderBlock(b);
      const st = hb.start ? /\s(\d{3})\b/.exec(hb.start) : null;
      const status = st ? Number(st[1]) : null;
      const location = firstHeader(hb.headers, "location") ?? null;
      const next = location ? resolveUrl(location, url) : null;
      hops.push({ index: hops.length, url, status, location, next, headers: hb.headers });
      url = next;
    }
    if (blocks.length > MAX_HOPS) issues.push(issue("warn", "CHAIN_CAP", `Only the first ${MAX_HOPS} hops were read.`));
    if (!startUrl)
      issues.push(
        issue(
          "info",
          "NO_START_URL",
          "curl -I does not print the request URL: set the start URL to see absolute URLs, loops and scheme changes from the first hop.",
        ),
      );
    return { hops, issues, format: "curl" };
  }
  const re = /^(?:(\d{3})\s+)?(https?:\/\/\S+)(?:\s*(?:->|→|=>)\s*(https?:\/\/\S+|\S+))?(?:\s+(\d{3}))?$/;
  const rows: { url: string; status: number | null; target: string | null }[] = [];
  for (const line of norm.split("\n").slice(0, MAX_HOPS)) {
    const l = line.trim();
    if (!l || l.startsWith("#")) continue;
    const m = re.exec(l);
    if (!m) {
      issues.push(
        issue(
          "warn",
          "LINE_IGNORED",
          `Line "${l.slice(0, 60)}" is not a hop (expected "301 https://a/ -> https://b/" or "https://a/ 301").`,
        ),
      );
      continue;
    }
    rows.push({ url: m[2], status: m[1] ? Number(m[1]) : m[4] ? Number(m[4]) : null, target: m[3] ?? null });
  }
  rows.forEach((r, i) => {
    const target = r.target ?? (i + 1 < rows.length ? rows[i + 1].url : null);
    const location = target;
    hops.push({ index: i, url: r.url, status: r.status, location, next: location ? resolveUrl(location, r.url) : null, headers: [] });
  });
  return { hops, issues, format: "list" };
}

export interface ChainReport {
  redirects: number;
  finalUrl: string | null;
  finalStatus: number | null;
  rows: { index: number; url: string; status: string; kind: string; method: string; cache: string; note: string }[];
  issues: Issue[];
}

const meaning = (s: number | null): string => (s === null ? "unknown" : (STATUS_BY_CODE.get(s)?.reason ?? String(s)));

/** Analyses a chain: loops, downgrades, method rewrites, caching, length. */
export function analyzeChain(hops: Hop[], startMethod = "GET"): ChainReport {
  const issues: Issue[] = [];
  const rows: ChainReport["rows"] = [];
  const seen = new Map<string, number>();
  let method = startMethod.toUpperCase();
  let redirects = 0;
  for (const h of hops) {
    const is3xx = h.status !== null && h.status >= 300 && h.status < 400 && h.status !== 304;
    const cc = parseCacheControl(headerValues(h.headers, "cache-control").join(", ")).directives;
    const fresh =
      cc.some((d) => ["max-age", "s-maxage"].includes(d.name) && Number(d.value) > 0) ||
      h.headers.some((x) => x.name.toLowerCase() === "expires");
    let kind = "";
    let cache = "";
    let note = "";
    const before = method;
    if (is3xx) {
      redirects++;
      const s = h.status!;
      kind = s === 301 || s === 308 ? "permanent" : "temporary";
      if (s === 303) method = method === "HEAD" ? "HEAD" : "GET";
      else if ((s === 301 || s === 302) && method === "POST") method = "GET";
      cache =
        s === 301 || s === 308
          ? "cacheable by default"
          : fresh
            ? "cacheable (explicit freshness)"
            : "not cached unless Cache-Control/Expires allow it";
      if (s === 300) cache = "depends on negotiation";
      if (s === 305 || s === 306)
        issues.push(issue("warn", "HOP_DEPRECATED", `Hop ${h.index + 1}: ${s} is deprecated or unused; clients do not follow it.`));
      if (!h.location)
        issues.push(issue("error", "NO_LOCATION", `Hop ${h.index + 1}: ${s} without a Location header: the client cannot follow it.`));
      else if (!h.next)
        issues.push(
          issue("error", "BAD_LOCATION", `Hop ${h.index + 1}: Location "${h.location.slice(0, 80)}" cannot be resolved to a URL.`),
        );
      if (before !== method) {
        note = `${before} becomes ${method}${before === "POST" && (s === 301 || s === 302) ? " (historic browser behaviour; use 307/308 to keep POST)" : ""}`;
        issues.push(
          issue("warn", "METHOD_REWRITE", `Hop ${h.index + 1}: ${s} turns ${before} into ${method}; the request body is dropped.`),
        );
      } else if (s === 307 || s === 308) note = "method and body preserved";
      if (h.url && h.next) {
        const a = safeUrl(h.url);
        const b = safeUrl(h.next);
        if (a && b) {
          if (a.protocol === "https:" && b.protocol === "http:")
            issues.push(
              issue(
                "error",
                "DOWNGRADE",
                `Hop ${h.index + 1}: https to http downgrade (${a.host} -> ${b.host}); credentials and cookies would travel in clear text.`,
              ),
            );
          if (a.protocol === "http:" && b.protocol === "https:") note += (note ? "; " : "") + "upgrade to HTTPS";
          if (a.host !== b.host) {
            note += (note ? "; " : "") + "different host";
            issues.push(
              issue(
                "info",
                "CROSS_HOST",
                `Hop ${h.index + 1}: leaves ${a.host} for ${b.host}: Authorization and cookies are not forwarded to a different origin.`,
              ),
            );
          }
          if (a.origin === b.origin && a.pathname === b.pathname && a.search === b.search)
            issues.push(issue("error", "SELF_REDIRECT", `Hop ${h.index + 1}: redirects to the same URL (${h.url}).`));
          else if (a.origin === b.origin && a.pathname.replace(/\/$/, "") === b.pathname.replace(/\/$/, "") && a.search === b.search)
            note += (note ? "; " : "") + "only the trailing slash changes";
          if (a.search && !b.search)
            issues.push(issue("info", "QUERY_DROPPED", `Hop ${h.index + 1}: the query string is dropped by the redirect.`));
          if (a.hostname.replace(/^www\./, "") === b.hostname.replace(/^www\./, "") && a.hostname !== b.hostname)
            note += (note ? "; " : "") + "www toggle";
        }
      }
    } else if (h.status !== null && h.status >= 200 && h.status < 300) kind = "final";
    else if (h.status !== null) kind = "final (error)";
    if (h.url) {
      const key = h.url.replace(/#.*$/, "");
      if (seen.has(key))
        issues.push(
          issue(
            "error",
            "LOOP",
            `Hop ${h.index + 1}: ${h.url} was already visited at hop ${seen.get(key)! + 1}: redirect loop (browsers stop with ERR_TOO_MANY_REDIRECTS).`,
          ),
        );
      else seen.set(key, h.index);
    }
    rows.push({
      index: h.index + 1,
      url: h.url ?? "(not printed by curl -I)",
      status: h.status === null ? "?" : `${h.status} ${meaning(h.status)}`,
      kind,
      method: before,
      cache,
      note,
    });
  }
  const last = hops[hops.length - 1];
  if (!hops.length) issues.push(issue("error", "EMPTY", "No hops found."));
  if (last && last.status !== null && last.status >= 300 && last.status < 400 && last.status !== 304)
    issues.push(issue("warn", "CHAIN_OPEN", "The last hop is still a redirect: the chain was cut or the redirect loop continues."));
  if (last && last.status !== null && last.status >= 400)
    issues.push(issue("error", "FINAL_ERROR", `The chain ends with ${last.status} ${meaning(last.status)}.`));
  if (redirects >= 20) issues.push(issue("error", "TOO_MANY", `${redirects} redirects: fetch and Chrome stop at 20.`));
  else if (redirects > 5)
    issues.push(
      issue("warn", "LONG", `${redirects} redirects: every hop costs a round trip (and often a DNS + TLS setup); collapse the chain.`),
    );
  else if (redirects > 2)
    issues.push(issue("info", "LONG", `${redirects} redirects: consider pointing the first URL straight at the final one.`));
  if (redirects === 0 && hops.length) issues.push(issue("info", "NO_REDIRECT", "No redirect in this chain."));
  return { redirects, finalUrl: last?.url ?? last?.next ?? null, finalStatus: last?.status ?? null, rows, issues };
}

function safeUrl(u: string): URL | null {
  try {
    return new URL(u);
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ compression

export interface CompressionReport {
  encodings: string[];
  compressed: boolean;
  issues: Issue[];
  facts: [string, string][];
}

export function analyzeCompression(headersText: string, bodyBytes?: number): CompressionReport {
  const hb = parseHeaderBlock(headersText);
  const h = hb.headers;
  const issues: Issue[] = [];
  const facts: [string, string][] = [];
  const ce = splitList(firstHeader(h, "content-encoding") ?? "").map((x) => x.toLowerCase());
  const compressed = ce.some((c) => c !== "identity");
  const ct = firstHeader(h, "content-type");
  const mt = ct ? parseMediaType(ct) : null;
  const cl = firstHeader(h, "content-length");
  const vary = splitList(headerValues(h, "vary").join(", ")).map((x) => x.toLowerCase());
  const te = firstHeader(h, "transfer-encoding");
  const etag = firstHeader(h, "etag");
  const cc = parseCacheControl(headerValues(h, "cache-control").join(", ")).directives.map((d) => d.name);
  const ae = firstHeader(h, "accept-encoding");
  facts.push(["Content-Encoding", ce.length ? ce.join(", ") : "(none: identity)"]);
  if (ct) facts.push(["Content-Type", ct]);
  if (cl) facts.push(["Content-Length", `${cl} bytes${compressed ? " (compressed size on the wire)" : ""}`]);
  if (te) facts.push(["Transfer-Encoding", te]);
  if (ae) facts.push(["Accept-Encoding (request)", ae]);
  facts.push(["Vary", vary.length ? vary.join(", ") : "(none)"]);
  const size = bodyBytes ?? (cl && /^\d+$/.test(cl) ? Number(cl) : undefined);

  const known = new Set(["gzip", "x-gzip", "br", "deflate", "zstd", "compress", "identity", "dcb", "dcz"]);
  for (const c of ce)
    if (!known.has(c)) issues.push(issue("warn", "UNKNOWN_CODING", `Content-Encoding "${c}" is not a registered coding.`));
  if (ce.length > 1)
    issues.push(
      issue(
        "warn",
        "MULTIPLE",
        `Several content codings (${ce.join(", ")}): the body is compressed more than once, which wastes CPU and rarely shrinks it.`,
      ),
    );
  if (ce.includes("compress")) issues.push(issue("warn", "COMPRESS", "compress (LZW) is obsolete and unsupported by browsers."));
  if (ce.includes("deflate"))
    issues.push(
      issue("info", "DEFLATE", "deflate is ambiguous (zlib vs raw deflate) and some clients mishandle it; prefer gzip, br or zstd."),
    );
  if (compressed) {
    if (!vary.includes("accept-encoding") && !vary.includes("*"))
      issues.push(
        issue(
          "warn",
          "NO_VARY",
          "Compressed response without Vary: Accept-Encoding: a shared cache or CDN may hand the compressed body to a client that cannot decode it.",
        ),
      );
    if (mt?.valid && !isCompressibleType(`${mt.type}/${mt.subtype}`))
      issues.push(
        issue(
          "info",
          "ALREADY_COMPRESSED",
          `${mt.type}/${mt.subtype} is normally already compressed; compressing it again costs CPU for almost no saving (and can enable BREACH-style attacks on secrets in HTML).`,
        ),
      );
    if (etag && !parseEtag(etag).weak)
      issues.push(
        issue(
          "info",
          "STRONG_ETAG",
          "A strong ETag on an on-the-fly compressed response must differ per coding (many servers switch to a weak W/ ETag or append -gzip).",
        ),
      );
    if (cc.includes("no-transform"))
      issues.push(
        issue("info", "NO_TRANSFORM", "Cache-Control: no-transform forbids intermediaries (not the origin) to recompress the body."),
      );
    if (te && /chunked/i.test(te))
      issues.push(issue("info", "CHUNKED", "Chunked transfer: the compressed size is not known up front (no Content-Length)."));
  } else {
    if (mt?.valid && isCompressibleType(`${mt.type}/${mt.subtype}`)) {
      if (size === undefined || size >= 1024)
        issues.push(
          issue(
            "warn",
            "NOT_COMPRESSED",
            `${mt.type}/${mt.subtype}${size !== undefined ? ` (${size} bytes)` : ""} is compressible but not compressed: gzip typically saves 60 to 80 percent of text, brotli a little more.`,
          ),
        );
      else
        issues.push(
          issue("info", "TOO_SMALL", `The body is small (${size} bytes): compression overhead can outweigh the saving below about 1 KB.`),
        );
    } else if (!mt) issues.push(issue("info", "NO_CT", "No Content-Type: cannot tell whether the body is worth compressing."));
    if (ae && !/(gzip|br|zstd|deflate|\*)/i.test(ae))
      issues.push(issue("info", "CLIENT_NO_CODING", "The request did not offer gzip, br or zstd; an uncompressed answer is correct."));
  }
  if (compressed && !ae && hb.start && /^HTTP\//i.test(hb.start))
    issues.push(
      issue(
        "info",
        "ENCODING_NOT_VISIBLE",
        "Whether the request asked for this coding is unknown: paste the request headers (or the curl -v output) too.",
      ),
    );
  return { encodings: ce, compressed, issues, facts };
}

/** Real compressed-size estimate of a text with the browser/Node CompressionStream (gzip, deflate, deflate-raw). Brotli and zstd are not available there. */
export async function estimateCompression(text: string): Promise<{ format: string; bytes: number }[]> {
  const data = new TextEncoder().encode(text);
  const out: { format: string; bytes: number }[] = [{ format: "identity", bytes: data.length }];
  const CS = (globalThis as { CompressionStream?: new (f: string) => { writable: WritableStream; readable: ReadableStream } })
    .CompressionStream;
  if (!CS) return out;
  for (const f of ["gzip", "deflate", "deflate-raw"]) {
    try {
      const cs = new CS(f);
      const w = cs.writable.getWriter();
      void w.write(data).then(() => w.close());
      const buf = await new Response(cs.readable as ReadableStream<Uint8Array>).arrayBuffer();
      out.push({ format: f === "deflate" ? "deflate (zlib)" : f, bytes: buf.byteLength });
    } catch {
      /* format unsupported in this runtime */
    }
  }
  return out;
}

// ------------------------------------------------------------------ protocol version

export interface VersionFinding {
  source: string;
  version: string;
  evidence: string;
  kind: "negotiated" | "advertised" | "hop";
}

const norm = (v: string): string => {
  const x = v.toLowerCase().replace(/^http\//, "");
  if (x === "h2" || x === "2" || x === "2.0" || x === "h2c") return x === "h2c" ? "2 (cleartext, h2c)" : "2";
  if (x === "h3" || x === "3" || /^h3-\d+$/.test(x)) return "3";
  if (x === "http/1.1") return "1.1";
  return x === "spdy/3.1" ? "SPDY/3.1 (obsolete)" : x;
};

/** Finds protocol evidence in a status line, curl -v/-w output, Alt-Svc, Upgrade, Via or a nextHopProtocol value. */
export function detectVersions(text: string): VersionFinding[] {
  const out: VersionFinding[] = [];
  const add = (source: string, version: string, evidence: string, kind: VersionFinding["kind"]) => {
    if (!out.some((o) => o.source === source && o.version === version && o.kind === kind))
      out.push({ source, version, evidence: evidence.trim().slice(0, 120), kind });
  };
  const lines = text.replace(/\r\n?/g, "\n").split("\n").slice(0, 2000);
  if (lines.length === 1 && /^\s*(h2c?|h3(-\d+)?|http\/[\d.]+|spdy\/[\d.]+|1\.[01]|[23](\.0)?)\s*$/i.test(lines[0]))
    add("single token (curl %{http_version} or nextHopProtocol)", norm(lines[0].trim()), lines[0], "negotiated");
  for (const raw of lines) {
    const l = raw.replace(/^[<>*]\s?/, "").trim();
    const isRequest = raw.startsWith(">");
    let m = /^HTTP\/(\d(?:\.\d)?)\s+\d{3}/i.exec(l);
    if (m && !isRequest) add("response status line", norm(m[1]), l, "negotiated");
    m = /^[A-Z]+\s+\S+\s+HTTP\/(\d(?:\.\d)?)$/.exec(l);
    if (m) add(isRequest ? "request line sent by curl" : "request line", norm(m[1]), l, "negotiated");
    m = /(?:using|via)\s+HTTP\/(\d(?:\.\d)?)/i.exec(l);
    if (m) add("curl -v connection note", norm(m[1]), l, "negotiated");
    m = /ALPN[^a-z0-9]*(?:server )?(?:accepted(?: to use)?|selected)[: ]+\s*(h2|h3|http\/1\.1)/i.exec(l);
    if (m) add("TLS ALPN", norm(m[1]), l, "negotiated");
    m = /^alt-svc\s*:\s*(.*)$/i.exec(l);
    if (m) {
      if (/^\s*clear\b/i.test(m[1])) add("Alt-Svc", "alternatives cleared", l, "advertised");
      for (const proto of m[1].matchAll(/(h3(?:-\d+)?|h2)=/g)) add("Alt-Svc header", norm(proto[1]), l, "advertised");
    }
    m = /^upgrade\s*:\s*(.*)$/i.exec(l);
    if (m && /h2c/i.test(m[1])) add("Upgrade header", "2 (cleartext, h2c)", l, "advertised");
    if (m && /websocket/i.test(m[1])) add("Upgrade header", "WebSocket upgrade (HTTP/1.1 only)", l, "advertised");
    m = /^via\s*:\s*(.*)$/i.exec(l);
    if (m)
      for (const hop of splitList(m[1])) {
        const v = /^(?:HTTP\/)?(\d(?:\.\d)?)\s+(\S+)/.exec(hop);
        if (v) add(`Via hop ${v[2]}`, norm(v[1]), l, "hop");
      }
    if (/^http2-settings\s*:/i.test(l)) add("HTTP2-Settings header", "2 (cleartext, h2c)", l, "advertised");
  }
  return out;
}

export const VERSION_FACTS: { version: string; transport: string; framing: string; notes: string; rfc: string }[] = [
  {
    version: "1.0",
    transport: "TCP",
    framing: "text, one request per connection",
    notes: "No Host header requirement, no persistent connections by default.",
    rfc: "RFC 1945",
  },
  {
    version: "1.1",
    transport: "TCP (+TLS)",
    framing: "text, persistent connections, chunked",
    notes: "Host header mandatory; head-of-line blocking per connection.",
    rfc: "RFC 9112",
  },
  {
    version: "2",
    transport: "TCP + TLS (ALPN h2)",
    framing: "binary frames, multiplexed streams, HPACK",
    notes: "Lowercase header names, no Connection/Upgrade headers, TCP-level head-of-line blocking.",
    rfc: "RFC 9113",
  },
  {
    version: "3",
    transport: "QUIC over UDP (ALPN h3)",
    framing: "binary frames over QUIC streams, QPACK",
    notes: "Discovered through Alt-Svc or HTTPS DNS records; needs UDP 443 reachable.",
    rfc: "RFC 9114",
  },
];

// ------------------------------------------------------------------ status vs headers

/** Checks that a status line and its headers agree with the HTTP semantics of that status. */
export function inspectStatusHeaders(code: number, headers: HeaderLine[], bodyLength?: number): Issue[] {
  const out: Issue[] = [];
  const info = STATUS_BY_CODE.get(code);
  const has = (n: string) => firstHeader(headers, n) !== undefined;
  if (!info)
    out.push(
      issue(
        "info",
        "UNREGISTERED",
        `${code} is not in the IANA registry: clients treat it as the x00 code of its class (${Math.floor(code / 100)}00).`,
      ),
    );
  if (code < 100 || code > 599) out.push(issue("error", "RANGE", `${code} is outside 100-599.`));
  if (info?.headers && headers.length) {
    for (const hn of info.headers) {
      const needed =
        ["Location", "WWW-Authenticate", "Allow", "Content-Range", "Proxy-Authenticate", "Upgrade"].includes(hn) ||
        (code === 301 && hn === "Location");
      if (!has(hn))
        out.push(
          issue(needed ? "error" : "info", "MISSING_HEADER", `${code} ${info.reason}: ${needed ? "must carry" : "should carry"} ${hn}.`),
        );
    }
  }
  if (info?.noBody && bodyLength && bodyLength > 0)
    out.push(issue("error", "BODY_NOT_ALLOWED", `${code} must not have a body but ${bodyLength} bytes follow.`));
  if (code === 204 || code === 304 || code < 200) {
    const cl = firstHeader(headers, "content-length");
    if (cl && cl !== "0" && code !== 304) out.push(issue("error", "CL_ON_NOBODY", `${code} must not send Content-Length (${cl}).`));
    if (has("transfer-encoding") && (code === 204 || code < 200))
      out.push(issue("error", "TE_ON_NOBODY", `${code} must not send Transfer-Encoding.`));
  }
  if (code === 206 && !has("content-range") && !(firstHeader(headers, "content-type") ?? "").includes("multipart/byteranges"))
    out.push(issue("error", "206_NO_RANGE", "206 needs Content-Range or a multipart/byteranges Content-Type."));
  if (code === 304 && (has("content-type") || has("content-encoding")))
    out.push(
      issue(
        "info",
        "304_REPR",
        "304 should not repeat representation headers such as Content-Type; send ETag, Cache-Control, Date, Expires, Vary.",
      ),
    );
  if (code === 401 && !has("www-authenticate") && headers.length)
    out.push(issue("error", "401_CHALLENGE", "401 must include WWW-Authenticate (RFC 9110 11.6.1)."));
  if (code === 429 || code === 503)
    if (!has("retry-after") && headers.length)
      out.push(issue("info", "RETRY_AFTER", `${code} should say when to retry with Retry-After (seconds or HTTP-date).`));
  if (code === 201 && !has("location") && headers.length)
    out.push(issue("info", "201_LOCATION", "201 Created should send Location with the URL of the new resource."));
  if (code >= 300 && code < 400 && code !== 304 && has("location")) {
    const loc = firstHeader(headers, "location")!;
    if (!loc.trim()) out.push(issue("error", "LOCATION_EMPTY", "Location is empty."));
  }
  if (code === 405 && has("allow")) {
    const a = splitList(firstHeader(headers, "allow") ?? "");
    if (!a.length)
      out.push(
        issue(
          "error",
          "ALLOW_EMPTY",
          "405 with an empty Allow list says no method works; that is only valid when the resource accepts nothing.",
        ),
      );
  }
  if (code >= 500 && has("retry-after")) {
    const v = firstHeader(headers, "retry-after")!;
    if (!/^\d+$/.test(v) && !parseHttpDate(v))
      out.push(issue("error", "RETRY_AFTER_FORMAT", `Retry-After "${v}" must be seconds or an HTTP-date.`));
  }
  return out;
}
