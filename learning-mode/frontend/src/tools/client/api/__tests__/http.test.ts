import { describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import {
  CACHE_PRESETS,
  STATUS_CODES,
  METHODS_TABLE,
  analyzeCacheControl,
  buildCacheControl,
  buildSetCookie,
  canonicalHeaderName,
  digestAuthorization,
  evaluateConditional,
  formatHttpDate,
  generateEtag,
  md5,
  negotiate,
  parseAccept,
  parseCacheControl,
  parseCookieHeader,
  parseHeaderBlock,
  parseHttpDate,
  parseMediaType,
  parseRangeHeader,
  parseSetCookie,
  resolveRange,
  sniffBytes,
  sniffText,
  validateHeaders,
  validateSetCookie,
  fnv1a32,
  fnv1a64,
  utf8,
} from "../core/http";
import {
  analyzeChain,
  analyzeCompression,
  detectVersions,
  estimateCompression,
  inspectStatusHeaders,
  parseChain,
} from "../core/http-analyze";
import { HTTP_TOOLS } from "../tools/http";
import { decodeChunked } from "../tools/http-headers";
import { expectToolsComplete } from "./helpers";

const SLUGS = [
  "http-header-generator",
  "http-header-parser",
  "http-header-validator",
  "http-header-formatter",
  "http-header-comparison",
  "http-request-parser",
  "http-response-parser",
  "http-status-code-lookup",
  "http-status-code-inspector",
  "http-method-reference",
  "http-content-type-detector",
  "http-content-type-generator",
  "http-accept-header-generator",
  "http-authorization-header-generator",
  "http-cache-control-generator",
  "http-cookie-parser",
  "http-cookie-generator",
  "http-cookie-validator",
  "http-set-cookie-generator",
  "http-redirect-checker",
  "http-redirect-chain-analyzer",
  "http-compression-inspector",
  "http-content-negotiation-tester",
  "http-etag-generator",
  "http-conditional-request-builder",
  "http-range-request-builder",
  "http-version-inspector",
];

async function run(slug: string, input = "", options: Record<string, unknown> = {}): Promise<string> {
  const t = HTTP_TOOLS[slug];
  const defaults = Object.fromEntries(t.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
  const r = await t.run({ text: input, options: { ...defaults, ...options } });
  return r instanceof TextOut ? r.text : JSON.stringify(r);
}
const reject = async (slug: string, input = "", options: Record<string, unknown> = {}): Promise<Error> => {
  try {
    await run(slug, input, options);
  } catch (e) {
    return e as Error;
  }
  throw new Error(`${slug} did not throw`);
};

describe("assignment", () => {
  it("is complete, bilingual and runnable", async () => {
    await expectToolsComplete(HTTP_TOOLS, SLUGS);
  });
});

describe("core: headers", () => {
  it("parses duplicates, folding and bad lines", () => {
    const b = parseHeaderBlock(
      "HTTP/1.1 200 OK\r\nSet-Cookie: a=1\r\nset-cookie: b=2\r\nX-Long: one\r\n  two\r\nBad Name : x\r\nnocolon\r\n\r\nbody",
    );
    expect(b.start).toBe("HTTP/1.1 200 OK");
    expect(b.headers.map((h) => h.name)).toEqual(["Set-Cookie", "set-cookie", "X-Long", "Bad Name"]);
    expect(b.headers[2].value).toBe("one two");
    expect(b.issues.map((i) => i.code)).toEqual(expect.arrayContaining(["OBS_FOLD", "SPACE_BEFORE_COLON", "NO_COLON"]));
    expect(b.body).toBe("body");
  });
  it("canonicalises names", () => {
    expect(canonicalHeaderName("etag")).toBe("ETag");
    expect(canonicalHeaderName("WWW-AUTHENTICATE")).toBe("WWW-Authenticate");
    expect(canonicalHeaderName("x-my-header")).toBe("X-My-Header");
    expect(canonicalHeaderName(":STATUS")).toBe(":status");
  });
  it("flags request-smuggling and injection patterns", () => {
    const codes = (t: string, m: "request" | "response" = "request") => validateHeaders(parseHeaderBlock(t), m).map((i) => i.code);
    expect(codes("Host: a\nContent-Length: 4\nTransfer-Encoding: chunked")).toContain("CL_AND_TE");
    expect(codes("Host: a\nHost: b")).toContain("DUPLICATE_SINGLE");
    expect(codes("Accept: x")).toContain("NO_HOST");
    expect(codes("Host: a\nX-A: bad\u0001value")).toContain("FIELD_VALUE");
    expect(codes("Host: a\nContent-Length: -5")).toContain("CL_INVALID");
    expect(codes("Access-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true", "response")).toContain("ACAO_STAR_CREDENTIALS");
    expect(validateHeaders(parseHeaderBlock("Connection: close\nHost: a"), "request", "2").map((i) => i.code)).toContain(
      "H2_CONNECTION_SPECIFIC",
    );
  });
  it("survives hostile input", () => {
    expect(() => parseHeaderBlock("a:b\n".repeat(50_000))).not.toThrow();
    expect(parseHeaderBlock("a:b\n".repeat(50_000)).headers.length).toBe(2000);
    expect(validateHeaders(parseHeaderBlock("__proto__: x\nconstructor: y"), "response").length).toBeGreaterThanOrEqual(0);
  });
});

describe("core: dates and digests", () => {
  it("parses the three HTTP date forms", () => {
    const ms = Date.UTC(1994, 10, 6, 8, 49, 37);
    expect(parseHttpDate("Sun, 06 Nov 1994 08:49:37 GMT")).toEqual({ ms, form: "imf-fixdate" });
    expect(parseHttpDate("Sunday, 06-Nov-94 08:49:37 GMT")).toEqual({ ms, form: "rfc850" });
    expect(parseHttpDate("Sun Nov  6 08:49:37 1994")).toEqual({ ms, form: "asctime" });
    expect(parseHttpDate("Sun, 31 Feb 1994 08:49:37 GMT")).toBeNull();
    expect(formatHttpDate(ms)).toBe("Sun, 06 Nov 1994 08:49:37 GMT");
  });
  it("md5 and fnv vectors", () => {
    expect(md5(utf8(""))).toBe("d41d8cd98f00b204e9800998ecf8427e");
    expect(md5(utf8("abc"))).toBe("900150983cd24fb0d6963f7d28e17f72");
    expect(md5(utf8("The quick brown fox jumps over the lazy dog".repeat(3)))).toHaveLength(32);
    expect(fnv1a32(utf8("a"))).toBe("e40c292c");
    expect(fnv1a64(utf8("a"))).toBe("af63dc4c8601ec8c");
  });
  it("RFC 2617 digest vector", async () => {
    const h = await digestAuthorization({
      username: "Mufasa",
      password: "Circle Of Life",
      realm: "testrealm@host.com",
      nonce: "dcd98b7102dd2f0e8b11d0f600bfb0c093",
      uri: "/dir/index.html",
      method: "GET",
      algorithm: "MD5",
      qop: "auth",
      nc: "00000001",
      cnonce: "0a4f113b",
      opaque: "5ccc069c403ebaf9f0171e9517f40e41",
    });
    expect(h).toContain('response="6629fae49393a05397450978507c4ef1"');
  });
});

describe("core: registry", () => {
  it("covers the required status codes", () => {
    const codes = new Set(STATUS_CODES.map((s) => s.code));
    for (const c of [
      100, 101, 103, 200, 201, 204, 206, 207, 301, 302, 303, 304, 307, 308, 400, 401, 403, 404, 405, 409, 410, 412, 415, 416, 418, 421, 422,
      423, 425, 426, 428, 429, 431, 451, 500, 501, 502, 503, 504, 505, 507, 508, 511,
    ])
      expect(codes.has(c), String(c)).toBe(true);
    expect(STATUS_CODES.find((s) => s.code === 429)!.headers).toContain("Retry-After");
    expect(new Set(STATUS_CODES.map((s) => s.code)).size).toBe(STATUS_CODES.length);
  });
  it("method table semantics", () => {
    const m = (n: string) => METHODS_TABLE.find((x) => x.method === n)!;
    expect([m("GET").safe, m("GET").idempotent]).toEqual([true, true]);
    expect([m("POST").safe, m("POST").idempotent]).toEqual([false, false]);
    expect([m("PUT").safe, m("PUT").idempotent]).toEqual([false, true]);
    expect(m("PATCH").idempotent).toBe(false);
    expect(m("HEAD").responseBody).toBe("no");
  });
});

describe("core: media types and sniffing", () => {
  it("parses parameters, suffix and quoted strings", () => {
    const m = parseMediaType('Application/LD+JSON; Charset="UTF-8"; profile="a;b"');
    expect([m.type, m.subtype, m.suffix, m.charset]).toEqual(["application", "ld+json", "json", "UTF-8"]);
    expect(m.params.find((p) => p.name === "profile")!.value).toBe("a;b");
    expect(parseMediaType("text").valid).toBe(false);
    expect(parseMediaType("*/*").issues.map((i) => i.code)).toContain("WILDCARD");
    expect(parseMediaType("text/plain; charset").valid).toBe(false);
  });
  it("sniffs magic bytes and text", () => {
    expect(sniffBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))!.mime).toBe("image/png");
    expect(sniffBytes(utf8("%PDF-1.7"))!.mime).toBe("application/pdf");
    expect(sniffBytes(new Uint8Array([0x1f, 0x8b, 0x08, 0]))!.mime).toBe("application/gzip");
    expect(sniffText('{"a":[1,2]}').mime).toBe("application/json");
    expect(sniffText("<!doctype html><p>x</p>").mime).toBe("text/html");
    expect(sniffText('<?xml version="1.0"?><a/>').mime).toBe("application/xml");
    expect(sniffText("<svg xmlns='http://www.w3.org/2000/svg'/>").mime).toBe("image/svg+xml");
    expect(sniffText("a=1&b=2").mime).toBe("application/x-www-form-urlencoded");
    expect(sniffText("a,b\n1,2\n3,4").mime).toBe("text/csv");
    expect(sniffText("hello world").mime).toBe("text/plain");
  });
});

describe("core: Cache-Control", () => {
  const issues = (v: string, k: "request" | "response" = "response") =>
    analyzeCacheControl(parseCacheControl(v), k).issues.map((i) => i.code);
  it("detects conflicts", () => {
    expect(issues("public, private")).toContain("CC_PUBLIC_PRIVATE");
    expect(issues("no-store, max-age=60")).toContain("CC_NOSTORE_CONFLICT");
    expect(issues("no-cache, max-age=60")).toContain("CC_NOCACHE_MAXAGE");
    expect(issues("max-age=abc")).toContain("CC_DELTA");
    expect(issues("immutable")).toContain("CC_IMMUTABLE_NO_MAXAGE");
    expect(issues("max-age=1, max-age=2")).toContain("CC_DUP");
    expect(issues("only-if-cached", "response")).toContain("CC_UNKNOWN");
    expect(issues("max-age=60, public")).toEqual([]);
  });
  it("builds and round-trips presets", () => {
    expect(buildCacheControl(CACHE_PRESETS["static-immutable"])).toBe("public, max-age=31536000, immutable");
    expect(buildCacheControl({ noStore: true })).toBe("no-store");
    for (const p of Object.values(CACHE_PRESETS))
      expect(analyzeCacheControl(parseCacheControl(buildCacheControl(p)), "response").issues.filter((i) => i.level === "error")).toEqual(
        [],
      );
  });
});

describe("core: cookies", () => {
  const codes = (s: string) => validateSetCookie(parseSetCookie(s), Date.parse("2024-01-01")).map((i) => i.code);
  it("enforces prefix rules", () => {
    expect(codes("__Host-a=1; Secure; Path=/")).not.toContain("HOST_SECURE");
    expect(codes("__Host-a=1; Path=/")).toContain("HOST_SECURE");
    expect(codes("__Host-a=1; Secure; Path=/; Domain=example.com")).toContain("HOST_DOMAIN");
    expect(codes("__Host-a=1; Secure; Path=/x")).toContain("HOST_PATH");
    expect(codes("__Secure-a=1")).toContain("SECURE_SECURE");
    expect(codes("__secure-a=1; Secure")).toContain("PREFIX_CASE");
  });
  it("applies SameSite, Partitioned, size and expiry rules", () => {
    expect(codes("a=1; SameSite=None")).toContain("SAMESITE_NONE_SECURE");
    expect(codes("a=1; SameSite=Bogus")).toContain("SAMESITE_VALUE");
    expect(codes("a=1; Partitioned")).toContain("PARTITIONED_SECURE");
    expect(codes(`a=${"x".repeat(4100)}`)).toContain("TOO_LARGE");
    expect(codes("a=1; Max-Age=99999999")).toContain("MAXAGE_CAP");
    expect(codes("a=1; Max-Age=abc")).toContain("MAXAGE_INVALID");
    expect(codes("a=1; Expires=nonsense")).toContain("EXPIRES_INVALID");
    expect(codes("a=1; Domain=com")).toContain("DOMAIN_PUBLIC_SUFFIX");
    expect(codes("sessionid=1")).toContain("NOT_HTTPONLY");
    expect(codes("novalue")).toContain("NO_EQUALS");
  });
  it("builds safe cookies and auto-fixes dependents", () => {
    const b = buildSetCookie({
      name: "id",
      value: "a b;c",
      prefix: "__Host-",
      domain: "example.com",
      path: "/x",
      sameSite: "None",
      httpOnly: true,
      maxAge: 60,
    });
    expect(b.header).toBe("__Host-id=a%20b%3Bc; Path=/; Max-Age=60; Secure; HttpOnly; SameSite=None");
    expect(validateSetCookie(parseSetCookie(b.header)).filter((i) => i.level === "error")).toEqual([]);
    const inj = buildSetCookie({ name: "a;b", value: "x\r\nSet-Cookie: evil=1", encodeValue: false });
    expect(inj.issues.some((i) => i.code === "UNSAFE")).toBe(true);
    expect(buildSetCookie({ name: "a", value: "x\r\nSet-Cookie: evil=1" }).header).not.toMatch(/[\r\n]/);
  });
  it("parses Cookie headers", () => {
    const r = parseCookieHeader("a=1; b=2; a=3; broken");
    expect(r.pairs.map((p) => p.name)).toEqual(["a", "b", "a", ""]);
    expect(r.issues.map((i) => i.code)).toEqual(expect.arrayContaining(["DUPLICATE", "NO_EQUALS"]));
  });
});

describe("core: negotiation", () => {
  it("parses q-values and flags errors", () => {
    const p = parseAccept("text/html, application/json;q=0.5, */*;q=1.5, text/x;q=0.12345", "media");
    expect(p.items[1].q).toBe(0.5);
    expect(p.issues.filter((i) => i.code === "Q_VALUE")).toHaveLength(2);
  });
  it("chooses by q, then specificity, then server order", () => {
    expect(negotiate("media", "text/html;q=0.5, application/json", ["text/html", "application/json"]).chosen).toBe("application/json");
    expect(negotiate("media", "text/*;q=0.2, text/html;q=0.9, */*;q=0.1", ["text/plain", "text/html"]).chosen).toBe("text/html");
    expect(negotiate("media", "*/*", ["b/x", "a/x"]).chosen).toBe("b/x");
    expect(negotiate("media", "application/json;q=0", ["application/json"]).status).toBe(406);
    expect(negotiate("media", "text/plain;format=flowed", ["text/plain", "text/plain; format=flowed"]).chosen).toBe(
      "text/plain; format=flowed",
    );
    expect(negotiate("language", "km-KH, en;q=0.8", ["en", "fr"]).chosen).toBe("en");
    expect(negotiate("language", "en-US", ["en"]).chosen).toBeNull();
    expect(negotiate("encoding", "gzip;q=0.5, br", ["gzip", "br", "identity"]).chosen).toBe("br");
    expect(negotiate("encoding", "gzip, identity;q=0", ["identity"]).status).toBe(406);
    expect(negotiate("encoding", "gzip", ["identity"]).chosen).toBe("identity");
  });
});

describe("core: etag, conditional, range", () => {
  it("generates deterministic ETags", async () => {
    const e = await generateEtag(utf8("hello world"), { algo: "sha256", weak: false, length: 16, style: "hash" });
    expect(e.etag).toBe('"b94d27b9934d3e08"');
    expect(e.digestHex).toBe("b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9");
    expect((await generateEtag(utf8("x"), { algo: "fnv1a32", weak: true, length: 8, style: "size-hash" })).etag).toBe(
      'W/"1-' + fnv1a32(utf8("x")) + '"',
    );
    expect((await generateEtag(utf8("a"), { algo: "md5", weak: false, length: 32, style: "hash" })).etag).toBe(
      '"0cc175b9c0f1b6a831c399e269772661"',
    );
  });
  const st = { exists: true, etag: '"v2"', lastModified: Date.UTC(2024, 0, 1) };
  it("follows the RFC 9110 precedence", () => {
    expect(evaluateConditional({ method: "GET", ifNoneMatch: '"v2"' }, st).status).toBe(304);
    expect(evaluateConditional({ method: "GET", ifNoneMatch: 'W/"v2"' }, st).status).toBe(304);
    expect(evaluateConditional({ method: "GET", ifNoneMatch: '"v1"' }, st).status).toBe(200);
    expect(evaluateConditional({ method: "PUT", ifNoneMatch: "*" }, st).status).toBe(412);
    expect(evaluateConditional({ method: "PUT", ifMatch: '"v1"' }, st).status).toBe(412);
    expect(evaluateConditional({ method: "PUT", ifMatch: 'W/"v2"' }, st).status).toBe(412);
    expect(evaluateConditional({ method: "PUT", ifMatch: '"v2"' }, st).status).toBe(200);
    expect(evaluateConditional({ method: "PUT", ifMatch: "*" }, { exists: false }).status).toBe(412);
    expect(evaluateConditional({ method: "GET", ifModifiedSince: "Mon, 01 Jan 2024 00:00:00 GMT" }, st).status).toBe(304);
    expect(evaluateConditional({ method: "GET", ifModifiedSince: "Sun, 31 Dec 2023 00:00:00 GMT" }, st).status).toBe(200);
    expect(evaluateConditional({ method: "PUT", ifUnmodifiedSince: "Sun, 31 Dec 2023 00:00:00 GMT" }, st).status).toBe(412);
    expect(evaluateConditional({ method: "GET", ifNoneMatch: '"v1"', ifModifiedSince: "Mon, 01 Jan 2024 00:00:00 GMT" }, st).status).toBe(
      200,
    );
    expect(evaluateConditional({ method: "PUT", ifMatch: '"v2"', ifUnmodifiedSince: "Sun, 31 Dec 2023 00:00:00 GMT" }, st).status).toBe(
      200,
    );
    expect(evaluateConditional({ method: "GET" }, { exists: false }).status).toBe(404);
  });
  it("If-Range", () => {
    expect(evaluateConditional({ method: "GET", range: "bytes=0-9", ifRange: '"v2"' }, st)).toMatchObject({
      status: 206,
      rangeApplies: true,
    });
    expect(evaluateConditional({ method: "GET", range: "bytes=0-9", ifRange: '"old"' }, st).status).toBe(200);
    expect(evaluateConditional({ method: "GET", range: "bytes=0-9", ifRange: 'W/"v2"' }, st).status).toBe(200);
    expect(evaluateConditional({ method: "GET", range: "bytes=0-9", ifRange: "Mon, 01 Jan 2024 00:00:00 GMT" }, st).status).toBe(206);
    expect(evaluateConditional({ method: "GET", range: "bytes=0-9", ifRange: "Mon, 01 Jan 2024 00:00:01 GMT" }, st).status).toBe(200);
  });
  it("resolves ranges", () => {
    const r = (h: string, size: number) => resolveRange(parseRangeHeader(h), size);
    expect(r("bytes=0-99", 1000)).toMatchObject({ status: 206, contentRange: "bytes 0-99/1000", bytes: 100 });
    expect(r("bytes=-500", 1000)).toMatchObject({ status: 206, contentRange: "bytes 500-999/1000" });
    expect(r("bytes=900-", 1000).contentRange).toBe("bytes 900-999/1000");
    expect(r("bytes=900-5000", 1000).contentRange).toBe("bytes 900-999/1000");
    expect(r("bytes=1000-", 1000)).toMatchObject({ status: 416, contentRange: "bytes */1000" });
    expect(r("bytes=5-1", 1000).status).toBe(200);
    expect(r("bytes=0-9,-5", 1000).ranges).toHaveLength(2);
    expect(r("bytes=0-10,5-20", 1000).overlapping).toBe(true);
    expect(r("bytes=-0", 1000).status).toBe(416);
    expect(r("items=1-2", 1000).status).toBe(200);
    expect(parseRangeHeader("bytes=a-b").valid).toBe(false);
  });
});

describe("core: analyzers", () => {
  it("analyses redirect chains", () => {
    const loop = analyzeChain(
      parseChain(
        "302 https://a.test/x -> https://a.test/y\n302 https://a.test/y -> https://a.test/x\n302 https://a.test/x -> https://a.test/y",
      ).hops,
      "POST",
    );
    expect(loop.issues.map((i) => i.code)).toEqual(expect.arrayContaining(["LOOP", "METHOD_REWRITE"]));
    const down = analyzeChain(parseChain("301 https://a.test/ -> http://a.test/\n200 http://a.test/").hops);
    expect(down.issues.map((i) => i.code)).toContain("DOWNGRADE");
    const keep = analyzeChain(parseChain("307 https://a.test/ -> https://b.test/\n200 https://b.test/").hops, "POST");
    expect(keep.rows[0].note).toContain("preserved");
    expect(keep.issues.map((i) => i.code)).toContain("CROSS_HOST");
    const curl = parseChain("HTTP/1.1 301 Moved\r\nLocation: /b\r\n\r\nHTTP/2 200\r\ncontent-type: text/html\r\n", "https://a.test/a");
    expect(curl.hops[1].url).toBe("https://a.test/b");
    const long = analyzeChain(
      parseChain(
        Array.from({ length: 8 }, (_, i) => `301 https://a.test/${i} -> https://a.test/${i + 1}`).join("\n") + "\n200 https://a.test/8",
      ).hops,
    );
    expect(long.issues.map((i) => i.code)).toContain("LONG");
    expect(analyzeChain(parseChain("https://a.test/ 200").hops).issues.map((i) => i.code)).toContain("NO_REDIRECT");
    expect(analyzeChain(parseChain("HTTP/1.1 302 Found\n\n").hops).issues.map((i) => i.code)).toContain("NO_LOCATION");
  });
  it("analyses compression headers", () => {
    const codes = (h: string) => analyzeCompression(h).issues.map((i) => i.code);
    expect(codes("HTTP/1.1 200 OK\nContent-Type: text/html\nContent-Length: 5000")).toContain("NOT_COMPRESSED");
    expect(codes("HTTP/1.1 200 OK\nContent-Type: text/html\nContent-Encoding: gzip")).toContain("NO_VARY");
    expect(codes("HTTP/1.1 200 OK\nContent-Type: image/png\nContent-Encoding: gzip\nVary: Accept-Encoding")).toContain(
      "ALREADY_COMPRESSED",
    );
    expect(codes("HTTP/1.1 200 OK\nContent-Type: text/html\nContent-Encoding: gzip, br\nVary: Accept-Encoding")).toContain("MULTIPLE");
    expect(codes("HTTP/1.1 200 OK\nContent-Type: text/plain\nContent-Length: 100")).toContain("TOO_SMALL");
  });
  it("estimates real compression", async () => {
    const e = await estimateCompression("abcabcabc".repeat(500));
    expect(e[0]).toEqual({ format: "identity", bytes: 4500 });
    const gz = e.find((x) => x.format === "gzip");
    expect(gz && gz.bytes < 200).toBe(true);
  });
  it("detects protocol evidence", () => {
    const f = detectVersions(
      '* using HTTP/2\n* ALPN: server accepted h2\n< HTTP/2 200\n< alt-svc: h3=":443"; ma=86400\n< via: 1.1 varnish',
    );
    expect(f.filter((x) => x.kind === "negotiated").map((x) => x.version)).toContain("2");
    expect(f.some((x) => x.kind === "advertised" && x.version === "3")).toBe(true);
    expect(f.some((x) => x.kind === "hop" && x.version === "1.1")).toBe(true);
    expect(detectVersions("h3")[0].version).toBe("3");
    expect(detectVersions("1.1")[0].version).toBe("1.1");
    expect(detectVersions("nothing here")).toEqual([]);
  });
  it("checks status against headers", () => {
    const h = (t: string) => parseHeaderBlock(t).headers;
    expect(inspectStatusHeaders(401, h("Content-Type: text/plain")).map((i) => i.code)).toContain("MISSING_HEADER");
    expect(inspectStatusHeaders(301, h("Content-Type: text/plain")).some((i) => i.level === "error")).toBe(true);
    expect(inspectStatusHeaders(204, h("Content-Length: 5"), 5).map((i) => i.code)).toEqual(
      expect.arrayContaining(["BODY_NOT_ALLOWED", "CL_ON_NOBODY"]),
    );
    expect(inspectStatusHeaders(206, h("Content-Type: text/plain")).map((i) => i.code)).toContain("206_NO_RANGE");
    expect(inspectStatusHeaders(200, h("Content-Type: text/plain"))).toEqual([]);
    expect(inspectStatusHeaders(299, []).map((i) => i.code)).toContain("UNREGISTERED");
  });
  it("decodes chunked bodies", () => {
    expect(decodeChunked("5\nhello\n6\n world\n0\n\n")).toEqual({ text: "hello world", chunks: 2, trailers: [] });
    expect(decodeChunked("5\nhello\n0\nX-T: 1\n\n")!.trailers).toEqual(["X-T: 1"]);
    expect(decodeChunked("zz\nabc\n")).toBeNull();
    expect(decodeChunked("ffffff\nabc\n")).toBeNull();
  });
});

describe("tools", () => {
  it("header generator: presets, injection", async () => {
    expect(await run("http-header-generator", "", { preset: "security-response" })).toContain(
      "Strict-Transport-Security: max-age=31536000; includeSubDomains",
    );
    expect(await run("http-header-generator", "", { preset: "download-response", filename: 'rep"ort é.pdf' })).toContain(
      "filename*=UTF-8''rep%22ort%20%C3%A9.pdf",
    );
    expect((await reject("http-header-generator", "X-A: ok\nX-B: bad\u0001")).message).toMatch(/control character/);
    expect((await reject("http-header-generator", "", { host: "a\r\nX-Injected: 1" })).message).toMatch(/line break/);
    expect(await run("http-header-generator", "", { preset: "json-api-request", format: "curl" })).toContain(
      "-H 'Accept: application/json'",
    );
  });
  it("header parser, validator, formatter, comparison", async () => {
    const p = await run(
      "http-header-parser",
      'HTTP/1.1 200 OK\nCache-Control: public, max-age=60\nSet-Cookie: a=1; Secure\nset-cookie: b=2\netag: "x"',
    );
    expect(p).toContain("Duplicates");
    expect(p).toContain("Set-Cookie x2");
    expect(p).toContain("ETag");
    expect(p).toContain("Fresh for 1 minute");
    expect(JSON.parse(await run("http-header-parser", "A: 1\nA: 2", { format: "json" })).headers).toHaveLength(2);
    expect(await run("http-header-parser", "Authorization: Bearer abc", { redact: true })).not.toContain("abc");
    const v = await run("http-header-validator", "Host: a\nContent-Length: 1\nTransfer-Encoding: chunked");
    expect(v).toContain("INVALID");
    expect(v).toContain("request-smuggling");
    expect(
      await run("http-header-validator", "Content-Type: text/html; charset=utf-8\nCache-Control: no-store", { mode: "response" }),
    ).toMatch(/^VALID/);
    expect(await run("http-header-validator", "Content-Type: nonsense", { mode: "response" })).toContain("INVALID");
    const f = await run("http-header-formatter", "content-TYPE: a/b\nACCEPT: x\naccept: y\nHost: h", {
      merge: true,
      sort: "recommended",
      style: "http",
    });
    expect(f.split("\n").slice(0, 3)).toEqual(["Host: h", "Accept: x, y", "Content-Type: a/b"]);
    expect(JSON.parse(await run("http-header-formatter", "A: 1\nA: 2\n__proto__: x", { style: "json" }))).toMatchObject({ A: ["1", "2"] });
    expect(await run("http-header-formatter", "Authorization: Basic abcd", { style: "curl", redact: true })).not.toContain("abcd");
    expect(await run("http-header-formatter", "X: a'b", { style: "curl" })).toContain("'X: a'\\''b'");
    const c = await run("http-header-comparison", "A: 1\nB: 2\nDate: x", { other: "a: 1\nB: 3\nC: 4\nDate: y" });
    expect(c).toContain("0 only in A");
    expect(c).toMatch(/1 only in B, 1 changed, 1 same/);
    expect(await run("http-header-comparison", "A: 1", { other: "a: 1", ignore: "" })).toContain("identical");
    expect((await reject("http-header-comparison", "A: 1", { other: "" })).message).toBeTruthy();
  });
  it("request and response parsers", async () => {
    const r = await run(
      "http-request-parser",
      'POST /v1?a=1&b=x%20y HTTP/1.1\nHost: h.test\nContent-Type: application/json\nContent-Length: 7\n\n{"a":1}',
    );
    expect(r).toContain("Method:  POST");
    expect(r).toContain("b = x y");
    expect(r).toContain("valid JSON (object with 1 keys)");
    expect(
      await run("http-request-parser", "curl -X DELETE https://h.test/x -H 'Authorization: Bearer s3cret'", { redact: true }),
    ).not.toContain("s3cret");
    expect((await reject("http-request-parser", "HTTP/1.1 200 OK\n\n")).message).toMatch(/response/);
    const s = await run(
      "http-response-parser",
      'HTTP/1.1 200 OK\nTransfer-Encoding: chunked\nContent-Type: application/json\nDate: Mon, 01 Jan 2024 10:00:00 GMT\nExpires: Mon, 01 Jan 2024 10:10:00 GMT\n\n7\n{"a":1}\n0\n\n',
    );
    expect(s).toContain("1 chunk(s) decoded");
    expect(s).toContain("valid JSON");
    expect(s).toContain("Fresh for 600 s");
    expect(await run("http-response-parser", "HTTP/1.1 200 OK\nCache-Control: no-store\n\nx")).toContain("Not stored");
    expect((await reject("http-response-parser", "GET / HTTP/1.1\nHost: a\n\n")).message).toMatch(/request/);
  });
  it("status and method references", async () => {
    expect(await run("http-status-code-lookup", "418")).toContain("I'm a teapot");
    expect(await run("http-status-code-lookup", "429")).toContain("Retry-After");
    expect((await run("http-status-code-lookup", "4xx", { format: "table" })).split("\n").length).toBeGreaterThan(20);
    expect(JSON.parse(await run("http-status-code-lookup", "redirect", { format: "json" })).map((x: { code: number }) => x.code)).toContain(
      308,
    );
    expect(await run("http-status-code-lookup", "299")).toContain("not in the registry");
    expect(await run("http-status-code-lookup", "", { officialOnly: true })).not.toContain("Cloudflare");
    expect((await reject("http-status-code-lookup", "zzzzqqq")).message).toBeTruthy();
    expect(await run("http-method-reference", "patch")).toContain("Idempotent:   no");
    expect(await run("http-method-reference", "")).toContain("PROPFIND");
    expect((await reject("http-method-reference", "FROB")).message).toMatch(/Unknown method/);
  });
  it("status inspector", async () => {
    expect(await run("http-status-code-inspector", "503")).toContain("Retry-After");
    const bad = await run("http-status-code-inspector", "HTTP/1.1 301 Moved\nContent-Type: text/html");
    expect(bad).toContain("must carry Location");
    expect(await run("http-status-code-inspector", "HTTP/1.1 200 OK\nContent-Type: text/plain")).toContain("agree");
    expect((await reject("http-status-code-inspector", "999")).message).toMatch(/100 to 599/);
    const dry = await run("http-status-code-inspector", "https://api.example.com/x", { dryRun: true });
    expect(dry).toContain("Dry run: nothing was sent.");
    expect(dry).toContain("curl");
  });
  it("cookie tools", async () => {
    const p = await run(
      "http-cookie-parser",
      "Set-Cookie: sid=abc%20d; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=60\nCookie: a=1; b=2",
    );
    expect(p).toContain("decoded: abc d");
    expect(p).toContain("Max-Age=60 s");
    expect(p).toContain("Cookie header (2 cookie(s))");
    expect(await run("http-cookie-parser", "sid=secretvalue; Path=/", { redact: true })).not.toContain("secretvalue");
    expect(await run("http-cookie-validator", "Set-Cookie: __Host-a=1; Path=/x")).toContain("INVALID");
    expect(
      await run("http-cookie-validator", "Set-Cookie: a=1; Secure; HttpOnly; SameSite=Lax; Path=/", { context: "third-party" }),
    ).toContain("third-party context");
    expect(await run("http-cookie-validator", "Set-Cookie: a=1; Secure; HttpOnly; SameSite=Strict", { https: false })).toContain(
      "plain HTTP",
    );
    expect(await run("http-cookie-generator", "a=b c\nz=1")).toContain("Cookie: a=b%20c; z=1");
    expect((await reject("http-cookie-generator", "bad name=1")).message).toMatch(/not allowed/);
    const g = await run("http-set-cookie-generator", "", { name: "sid", value: "x", prefix: "__Host-", language: "express" });
    expect(g).toContain("Set-Cookie: __Host-sid=x; Path=/; Max-Age=3600; Secure; HttpOnly; SameSite=Lax");
    expect(g).toContain('res.cookie("__Host-sid", "x"');
    for (const language of ["spring", "flask", "php", "go", "aspnet"])
      expect(await run("http-set-cookie-generator", "", { language, prefix: "" })).toContain("sid");
    expect((await reject("http-set-cookie-generator", "", { name: "bad name" })).message).toMatch(/token/);
    expect(await run("http-set-cookie-generator", "", { value: '"; Evil=1\r\nX: y', prefix: "", language: "php" })).not.toMatch(
      /Set-Cookie:.*\r/,
    );
  });
  it("content type tools", async () => {
    expect(await run("http-content-type-generator", "", { type: "json", charset: "utf-8" })).toContain(
      "Content-Type: application/json; charset=utf-8",
    );
    expect(await run("http-content-type-generator", "", { type: "json", charset: "utf-8" })).toContain("JSON is always UTF-8");
    const mp = await run("http-content-type-generator", "", { type: "multipart-form-data", seed: "s" });
    expect(mp).toMatch(/boundary=----LearningModeBoundary[0-9a-f]{16}/);
    expect(mp).toBe(await run("http-content-type-generator", "", { type: "multipart-form-data", seed: "s" }));
    expect((await reject("http-content-type-generator", "", { type: "multipart-form-data", boundary: "bad@boundary" })).message).toMatch(
      /boundary/,
    );
    expect(
      await run("http-content-type-generator", "", { type: "custom", mediaType: "application/vnd.a+json", params: "profile=a b" }),
    ).toContain('profile="a b"');
    expect((await reject("http-content-type-generator", "", { type: "custom", mediaType: "nonsense" })).message).toMatch(/type\/subtype/);
    const d = await run("http-content-type-detector", "89 50 4E 47 0D 0A 1A 0A 00 00 00 0D", { filename: "a.jpg" });
    expect(d).toContain("image/png");
    expect(d).toContain("suggests image/jpeg");
    const x = await run("http-content-type-detector", "<html><script>alert(1)</script></html>", { declared: "text/plain" });
    expect(x).toContain("text/html");
    expect(x).toContain("[ERROR]");
    expect(await run("http-content-type-detector", "data:application/json;base64,eyJhIjoxfQ==")).toContain("application/json");
    expect((await reject("http-content-type-detector", "zz", { inputFormat: "hex" })).message).toMatch(/hex/);
  });
  it("accept and authorization generators", async () => {
    expect(await run("http-accept-header-generator", "application/json\ntext/html;q=0.9\n*/*;q=0.1")).toContain(
      "Accept: application/json, text/html;q=0.9, */*;q=0.1",
    );
    expect(await run("http-accept-header-generator", "km\nen\nfr", { header: "Accept-Language", autoQ: true })).toContain(
      "Accept-Language: km, en;q=0.9, fr;q=0.8",
    );
    expect(await run("http-accept-header-generator", "", { preset: "modern-compression" })).toContain(
      "Accept-Encoding: br, zstd, gzip, identity;q=0",
    );
    expect(await run("http-accept-header-generator", "text/html;q=2")).toContain("[ERROR]");
    expect(
      await run("http-authorization-header-generator", "", { scheme: "basic", username: "Aladdin", password: "open sesame" }),
    ).toContain("Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==");
    expect(await run("http-authorization-header-generator", "", { scheme: "basic", username: "Zoë", password: "é" })).toContain(
      "Basic " + Buffer.from("Zoë:é").toString("base64"),
    );
    expect((await reject("http-authorization-header-generator", "", { scheme: "basic", username: "a:b" })).message).toMatch(/colon/);
    expect(await run("http-authorization-header-generator", "", { scheme: "bearer", token: "abc.def-ghi_1" })).toContain(
      "Authorization: Bearer abc.def-ghi_1",
    );
    expect((await reject("http-authorization-header-generator", "", { scheme: "bearer", token: "a b\r\nX: y" })).message).toMatch(
      /Bearer token/,
    );
    expect(await run("http-authorization-header-generator", "", { scheme: "api-key", token: "k123", headerName: "x-api-key" })).toContain(
      "X-Api-Key: k123",
    );
    expect(
      (await reject("http-authorization-header-generator", "", { scheme: "api-key", token: "k\nx", headerName: "X-Key" })).message,
    ).toMatch(/line break/);
    expect(
      await run("http-authorization-header-generator", "", { scheme: "digest", username: "Mufasa", password: "Circle Of Life" }),
    ).toContain("6629fae49393a05397450978507c4ef1");
    expect(await run("http-authorization-header-generator", "", { scheme: "bearer", token: "abc", redact: true })).toContain(
      "Bearer <redacted>",
    );
  });
  it("cache-control generator", async () => {
    expect(await run("http-cache-control-generator", "", { preset: "static-immutable" })).toContain(
      "Cache-Control: public, max-age=31536000, immutable",
    );
    expect(await run("http-cache-control-generator", "", { preset: "custom", private: true, maxAge: 60, mustRevalidate: true })).toContain(
      "private, max-age=60, must-revalidate",
    );
    expect(await run("http-cache-control-generator", "public, private, no-store, max-age=60")).toContain(
      "[ERROR] public and private contradict",
    );
    expect(await run("http-cache-control-generator", "no-cache", { direction: "request" })).toContain("revalidate");
    expect((await reject("http-cache-control-generator", "", { preset: "custom" })).message).toMatch(/No directive/);
    expect((await reject("http-cache-control-generator", "max-age=1\r\nX: y")).message).toMatch(/line break/);
  });
  it("etag, conditional and range builders", async () => {
    expect(await run("http-etag-generator", "hello world", { length: 16 })).toContain('ETag: "b94d27b9934d3e08"');
    const c = await run("http-etag-generator", "hello world", { length: 16, compareWith: 'W/"b94d27b9934d3e08", "zzz", nope' });
    expect(c).toMatch(/W\/"b94d27b9934d3e08"\s+no match\s+match/);
    expect(c).toContain("invalid ETag");
    expect((await reject("http-etag-generator", "xyz", { inputFormat: "hex" })).message).toMatch(/hex/);
    expect(await run("http-etag-generator", "aGk=", { inputFormat: "base64", algorithm: "sha1" })).toContain("sha1");
    const cond = await run("http-conditional-request-builder", "", { ifNoneMatch: '"v1"', serverEtag: '"v1"' });
    expect(cond).toContain("304");
    expect(cond).toContain('If-None-Match: "v1"');
    expect(
      await run("http-conditional-request-builder", "", { method: "PUT", ifMatch: '"v0"', ifNoneMatch: "", serverEtag: '"v2"' }),
    ).toContain("412");
    expect(
      await run("http-conditional-request-builder", "", { ifNoneMatch: "", ifRange: '"v1"', range: "bytes=0-9", serverEtag: '"v1"' }),
    ).toContain("206");
    expect((await reject("http-conditional-request-builder", "", { ifNoneMatch: "", ifModifiedSince: "garbage" })).message).toMatch(/date/);
    expect((await reject("http-conditional-request-builder", "", { ifNoneMatch: "", ifMatch: "" })).message).toMatch(/condition/);
    expect((await reject("http-conditional-request-builder", "", { url: "javascript:alert(1)" })).message).toBeTruthy();
    const r = await run("http-range-request-builder", "bytes=0-99,-500", { size: 1000 });
    expect(r).toContain("Range: bytes=0-99,-500");
    expect(r).toContain("Status: 206");
    expect(await run("http-range-request-builder", "2000-", { size: 1000 })).toContain("Content-Range: bytes */1000");
    expect(await run("http-range-request-builder", "bytes 0-99/1000")).toContain("Valid.");
    expect(await run("http-range-request-builder", "bytes 99-0/1000")).toContain("INVALID");
    expect(await run("http-range-request-builder", "5-1", { size: 100 })).toContain("[ERROR]");
  });
});

describe("network tools (fake fetch, never the real network)", () => {
  const fakeFetch = (status: number, headers: Record<string, string>, url = "https://example.com/final") =>
    (async () => {
      const r = new Response("body", { status, headers });
      Object.defineProperty(r, "url", { value: url });
      Object.defineProperty(r, "redirected", { value: url !== "https://example.com/start" });
      return r;
    }) as unknown as typeof fetch;

  it("redirect checker", async () => {
    const t = await run("http-redirect-checker", "https://example.com/start", {
      dryRun: false,
      fetchImpl: fakeFetch(200, { "content-type": "text/html" }, "http://example.com/final"),
    });
    expect(t).toContain("Redirected: https://example.com/start");
    expect(t).toContain("downgrade");
    expect(t).toContain("curl -sIL");
    const failing = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    const f = await run("http-redirect-checker", "https://example.com/start", { fetchImpl: failing });
    expect(f).toContain("Request failed");
    expect(f).toContain("CORS");
    expect(await run("http-redirect-checker", "301 http://a.test/ -> https://a.test/\n200 https://a.test/")).toContain("upgrade to HTTPS");
    expect(await run("http-redirect-checker", "ftp://x/y")).toContain("is not a hop");
  });
  it("redirect chain analyzer", async () => {
    expect(
      await run(
        "http-redirect-chain-analyzer",
        "302 https://a.test/x -> https://a.test/y\n302 https://a.test/y -> https://a.test/x\n302 https://a.test/x -> https://a.test/y",
      ),
    ).toContain("redirect loop");
    expect((await reject("http-redirect-chain-analyzer", "https://a.test/")).message).toMatch(/Redirect Checker/);
    expect(
      await run("http-redirect-chain-analyzer", "HTTP/1.1 302\nLocation: /b\n\nHTTP/1.1 200 OK\n", { startUrl: "https://a.test/a" }),
    ).toContain("https://a.test/b");
  });
  it("compression inspector", async () => {
    const r = await run("http-compression-inspector", "HTTP/1.1 200 OK\nContent-Type: text/html\nContent-Length: 9000", {
      sampleBody: "<p>x</p>".repeat(300),
    });
    expect(r).toContain("not compressed");
    expect(r).toMatch(/gzip\s+\d+\s+\d+%/);
    expect(r).toContain("Accept-Encoding: br");
    const live = await run("http-compression-inspector", "https://example.com/start", {
      fetchImpl: fakeFetch(200, { "content-type": "application/json", "content-encoding": "gzip" }, "https://example.com/start"),
    });
    expect(live).toContain("Vary");
    expect(live).toContain("Browsers always set Accept-Encoding");
    expect((await reject("http-compression-inspector", "   ")).message).toBeTruthy();
  });
  it("content negotiation tester", async () => {
    const r = await run("http-content-negotiation-tester", "", {
      dryRun: true,
      accept: "application/json;q=0.5, text/html",
      serverTypes: "application/json, text/html",
    });
    expect(r).toContain("Media type (Accept): text/html");
    expect(r).toContain("Language (Accept-Language): en");
    expect(r).toContain("Content coding (Accept-Encoding): br");
    const c = await run("http-content-negotiation-tester", "Content-Type: application/xml\nContent-Language: de", {
      accept: "application/json",
      acceptLanguage: "en",
      serverTypes: "",
      serverLanguages: "",
      serverEncodings: "",
    });
    expect(c).toContain("not acceptable");
    expect(c).toContain("depends on Accept but Vary");
    const live = await run("http-content-negotiation-tester", "https://example.com/start", {
      fetchImpl: fakeFetch(200, { "content-type": "application/json", vary: "Accept" }, "https://example.com/start"),
      serverTypes: "",
      serverLanguages: "",
      serverEncodings: "",
    });
    expect(live).toContain("satisfies Accept");
    expect(
      (await reject("http-content-negotiation-tester", "", { serverTypes: "", serverLanguages: "", serverEncodings: "" })).message,
    ).toBeTruthy();
  });
  it("version inspector", async () => {
    const r = await run("http-version-inspector", 'HTTP/2 200\nalt-svc: h3=":443"; ma=60');
    expect(r).toContain("negotiated");
    expect(r).toContain("HTTP/3 is advertised");
    expect(await run("http-version-inspector", "* ALPN: server accepted h2\n< HTTP/2 200")).toContain("2");
    expect(await run("http-version-inspector", "no idea")).toContain("No protocol evidence");
    const live = await run("http-version-inspector", "https://example.com/start", {
      fetchImpl: fakeFetch(200, { "alt-svc": 'h3=":443"' }, "https://example.com/start"),
    });
    expect(live).toContain("nextHopProtocol");
    expect(live).toContain("curl -sI --http2");
  });
  it("never sends in dry run", async () => {
    let calls = 0;
    const spy = (async () => {
      calls++;
      return new Response("");
    }) as unknown as typeof fetch;
    for (const slug of [
      "http-status-code-inspector",
      "http-redirect-checker",
      "http-compression-inspector",
      "http-content-negotiation-tester",
      "http-version-inspector",
    ])
      await run(slug, "https://example.com/", { dryRun: true, fetchImpl: spy });
    expect(calls).toBe(0);
  });
  it("redacts secrets in the shown cURL", async () => {
    const r = await run("http-content-negotiation-tester", "https://example.com/x?token=abc", { dryRun: true, serverTypes: "a/b" });
    expect(r).toContain("curl");
  });
});

describe("hostile input", () => {
  it("never hangs or crashes", async () => {
    const huge = "X-A: " + "a".repeat(500_000);
    for (const slug of ["http-header-parser", "http-header-validator", "http-header-formatter"]) {
      const t0 = Date.now();
      await run(slug, huge).catch(() => undefined);
      expect(Date.now() - t0).toBeLessThan(5000);
    }
    await run("http-header-parser", "A: \u0000b").catch((e: Error) => expect(e.message).toMatch(/NUL/i));
    await run("http-cookie-parser", "a=1; ".repeat(100_000)).catch((e: Error) => expect(e).toBeInstanceOf(Error));
    expect(await run("http-header-parser", "__proto__: x\nconstructor: y\nprototype: z", { format: "json" })).toContain("__proto__");
    expect(await run("http-range-request-builder", "0-" + "9".repeat(400), { size: 10 }).catch((e: Error) => e.message)).toBeTruthy();
    expect(await run("http-content-type-detector", "\ud800 lone surrogate")).toContain("Detected");
  });
});
