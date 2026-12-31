import { afterEach, describe, expect, vi } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const mockScanHttp = vi.fn();
const mockScanTls = vi.fn();
const mockScanDns = vi.fn();
const mockAxiosGet = vi.fn();
const mockAxiosPost = vi.fn();
const mockAxiosDelete = vi.fn();

vi.mock("@/features/scanner", async (importActual) => {
  const actual = await importActual<typeof import("@/features/scanner")>();
  return {
    ...actual,
    scanHttp: (...args: unknown[]) => mockScanHttp(...args),
    scanTls: (...args: unknown[]) => mockScanTls(...args),
    scanDns: (...args: unknown[]) => mockScanDns(...args),
  };
});

vi.mock("@/utils/axios", () => ({
  axiosClient: {
    get: (...args: unknown[]) => mockAxiosGet(...args),
    post: (...args: unknown[]) => mockAxiosPost(...args),
    delete: (...args: unknown[]) => mockAxiosDelete(...args),
  },
}));

const CAT = "url-tools";

async function runObj(slug: string, options: Record<string, unknown>, text?: string): Promise<Record<string, unknown>> {
  const res = await run(CAT, slug, options, text);
  expect(typeof res).toBe("object");
  return res as Record<string, unknown>;
}

function makeHttpResult(overrides: Record<string, unknown> = {}) {
  return {
    outcome: "OK",
    status: 200,
    statusText: "OK",
    finalUrl: "https://example.com/",
    redirectCount: 0,
    totalMs: 42,
    remoteAddress: "93.184.216.34",
    tlsProtocol: "TLSv1.3",
    protocol: "HTTP/2",
    http2Supported: true,
    contentType: "text/html; charset=utf-8",
    contentLength: 1256,
    contentEncoding: "gzip",
    bodyBytes: 1256,
    bodyTruncated: false,
    bodySample: "<!doctype html><html><head></head><body>ok</body></html>",
    headers: [
      { name: "content-type", value: "text/html; charset=utf-8" },
      { name: "strict-transport-security", value: "max-age=31536000; includeSubDomains" },
      { name: "x-content-type-options", value: "nosniff" },
      { name: "cache-control", value: "max-age=600" },
    ],
    hops: [
      {
        index: 0,
        url: "https://example.com/",
        status: 200,
        location: null,
        remoteAddress: "93.184.216.34",
        timing: { totalMs: 42 },
      },
    ],
    timing: { dnsMs: 5, connectMs: 10, tlsMs: 12, ttfbMs: 15, totalMs: 42 },
    ...overrides,
  };
}

function makeRdap(overrides: Record<string, unknown> = {}) {
  return {
    outcome: "OK",
    status: "REGISTERED",
    domain: "example.com",
    unicodeName: null,
    registrar: "Example Registrar LLC",
    statuses: ["clientTransferProhibited", "active"],
    created: "2020-01-01T00:00:00Z",
    updated: "2025-01-01T00:00:00Z",
    expires: "2030-01-01T00:00:00Z",
    nameServers: ["ns1.example.com", "ns2.example.com"],
    dnssec: true,
    note: null,
    source: "rdap.verisign.com",
    redirects: 1,
    totalMs: 85,
    ...overrides,
  };
}

afterEach(() => {
  mockScanHttp.mockReset();
  mockScanTls.mockReset();
  mockScanDns.mockReset();
  mockAxiosGet.mockReset();
  mockAxiosPost.mockReset();
  mockAxiosDelete.mockReset();
});

describe("A05 url-tools known-answer tests (batch 5: mocked network, DNS, RDAP & shortlink tools)", () => {
  // ---------------------------------------------------------------------------
  // Single-target HTTP & redirect network tools (21)
  // ---------------------------------------------------------------------------
  kat(CAT, "url-reachability-checker", "Reachable on 404 vs unreachable on DNS_FAILED", async () => {
    mockScanHttp.mockResolvedValueOnce(makeHttpResult({ status: 404, statusText: "Not Found" }));
    const ok = await runObj("url-reachability-checker", {}, "https://example.com/missing");
    expect(ok.reachable).toBe(true);
    expect(ok.failedAt).toBeNull();

    mockScanHttp.mockResolvedValueOnce(makeHttpResult({ outcome: "DNS_FAILED", status: null, remoteAddress: null }));
    const fail = await runObj("url-reachability-checker", {}, "https://nx.example.invalid/");
    expect(fail.reachable).toBe(false);
    expect(fail.failedAt).toBe("DNS_FAILED");
  });

  kat(CAT, "url-availability-checker", "2xx available vs 503 unavailable", async () => {
    mockScanHttp.mockResolvedValueOnce(makeHttpResult({ status: 200 }));
    const up = await runObj("url-availability-checker", { method: "GET" }, "https://example.com/");
    expect(up.available).toBe(true);

    mockScanHttp.mockResolvedValueOnce(makeHttpResult({ status: 503, statusText: "Service Unavailable" }));
    const down = await runObj("url-availability-checker", { method: "GET" }, "https://example.com/");
    expect(down.available).toBe(false);
    expect(String(down.verdict)).toContain("Service Unavailable");
  });

  kat(CAT, "http-status-code-checker", "RFC 9110 first vs final status code and meaning", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        status: 410,
        statusText: "Gone",
        redirectCount: 1,
        finalUrl: "https://example.com/gone",
        hops: [
          {
            index: 0,
            url: "http://example.com/old",
            status: 301,
            location: "https://example.com/gone",
            remoteAddress: "93.184.216.34",
            timing: { totalMs: 12 },
          },
          {
            index: 1,
            url: "https://example.com/gone",
            status: 410,
            location: null,
            remoteAddress: "93.184.216.34",
            timing: { totalMs: 18 },
          },
        ],
      }),
    );
    const r = await runObj("http-status-code-checker", { method: "GET" }, "http://example.com/old");
    expect(r.firstStatus).toBe(301);
    expect(r.finalStatus).toBe(410);
    expect(r.meaning).toBe("Gone (removed for good)");
    expect(r.redirects).toBe(1);
  });

  kat(CAT, "http-response-header-checker", "Header filtering, Set-Cookie redaction & 6 security headers matrix", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        headers: [
          { name: "Set-Cookie", value: "sid=secret123; HttpOnly" },
          { name: "Strict-Transport-Security", value: "max-age=31536000" },
          { name: "Cache-Control", value: "no-store" },
        ],
      }),
    );
    const r = await runObj("http-response-header-checker", { method: "GET", filter: "" }, "https://example.com/");
    expect(r.headerCount).toBe(3);
    expect((r.headers as string[]).some((h) => h.includes("(value hidden)"))).toBe(true);
    expect((r.headers as string[]).some((h) => h.includes("secret123"))).toBe(false);
    const sec = r.securityHeaders as Record<string, boolean>;
    expect(sec["strict-transport-security"]).toBe(true);
    expect(sec["content-security-policy"]).toBe(false);
  });

  kat(CAT, "url-redirect-checker", "Multi-hop redirect chain extraction and final URL", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        status: 200,
        redirectCount: 2,
        finalUrl: "https://www.example.com/home",
        hops: [
          {
            index: 0,
            url: "http://example.com/",
            status: 301,
            location: "https://example.com/",
            remoteAddress: "93.184.216.34",
            timing: { totalMs: 10 },
          },
          {
            index: 1,
            url: "https://example.com/",
            status: 302,
            location: "https://www.example.com/home",
            remoteAddress: "93.184.216.34",
            timing: { totalMs: 15 },
          },
          {
            index: 2,
            url: "https://www.example.com/home",
            status: 200,
            location: null,
            remoteAddress: "93.184.216.34",
            timing: { totalMs: 17 },
          },
        ],
      }),
    );
    const r = await runObj("url-redirect-checker", { method: "GET" }, "http://example.com/");
    expect(r.redirects).toBe(2);
    expect(r.finalUrl).toBe("https://www.example.com/home");
    expect((r.chain as unknown[]).length).toBe(3);
  });

  kat(CAT, "url-redirect-chain-analyzer", "HTTPS-to-HTTP downgrade, cross-host hop & permanent/temporary flags", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        status: 200,
        redirectCount: 1,
        finalUrl: "http://other.example.org/landing",
        hops: [
          {
            index: 0,
            url: "https://example.com/start",
            status: 302,
            location: "http://other.example.org/landing",
            remoteAddress: "93.184.216.34",
            timing: { totalMs: 10 },
          },
          {
            index: 1,
            url: "http://other.example.org/landing",
            status: 200,
            location: null,
            remoteAddress: "93.184.216.35",
            timing: { totalMs: 20 },
          },
        ],
      }),
    );
    const r = await runObj("url-redirect-chain-analyzer", {}, "https://example.com/start");
    expect(r.permanentOnly).toBe(false);
    expect(r.temporaryOnly).toBe(true);
    expect(r.httpsDowngrades).toEqual(["https://example.com/start -> http://other.example.org/landing"]);
    expect(r.hostChanges).toEqual(["example.com -> other.example.org"]);
  });

  kat(CAT, "url-redirect-loop-detector", "Cycle detection when Location returns to a visited URL", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        outcome: "TOO_MANY_REDIRECTS",
        status: 302,
        redirectCount: 2,
        finalUrl: "https://example.com/a",
        hops: [
          {
            index: 0,
            url: "https://example.com/a",
            status: 302,
            location: "https://example.com/b",
            remoteAddress: "93.184.216.34",
            timing: { totalMs: 5 },
          },
          {
            index: 1,
            url: "https://example.com/b",
            status: 302,
            location: "https://example.com/a",
            remoteAddress: "93.184.216.34",
            timing: { totalMs: 5 },
          },
        ],
      }),
    );
    const r = await runObj("url-redirect-loop-detector", {}, "https://example.com/a");
    expect(r.loopDetected).toBe(true);
  });

  kat(CAT, "url-final-destination-checker", "Final destination host change detection after redirects", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        status: 200,
        redirectCount: 1,
        finalUrl: "https://target.example.org/page",
        hops: [
          {
            index: 0,
            url: "https://short.example.com/x",
            status: 301,
            location: "https://target.example.org/page",
            remoteAddress: "1.2.3.4",
            timing: { totalMs: 10 },
          },
          {
            index: 1,
            url: "https://target.example.org/page",
            status: 200,
            location: null,
            remoteAddress: "5.6.7.8",
            timing: { totalMs: 10 },
          },
        ],
      }),
    );
    const r = await runObj("url-final-destination-checker", {}, "https://short.example.com/x");
    expect(r.finalHost).toBe("target.example.org");
    expect(r.hostChanged).toBe(true);
    expect(r.redirects).toBe(1);
  });

  kat(CAT, "http-to-https-redirect-checker", "Permanent 301 same-host HTTP->HTTPS redirect + HSTS check", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        status: 200,
        redirectCount: 1,
        finalUrl: "https://example.com/",
        hops: [
          {
            index: 0,
            url: "http://example.com/",
            status: 301,
            location: "https://example.com/",
            remoteAddress: "93.184.216.34",
            timing: { totalMs: 10 },
          },
          { index: 1, url: "https://example.com/", status: 200, location: null, remoteAddress: "93.184.216.34", timing: { totalMs: 12 } },
        ],
      }),
    );
    const r = await runObj("http-to-https-redirect-checker", {}, "https://example.com/");
    expect(r.target).toBe("http://example.com/");
    expect(r.redirectsToHttps).toBe(true);
    expect(r.permanent).toBe(true);
    expect(r.sameHost).toBe(true);
    expect(r.pass).toBe(true);
    expect(r.hsts).toBe("max-age=31536000; includeSubDomains");
  });

  kat(CAT, "www-redirect-checker", "Bare domain redirecting to www canonical host", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        status: 200,
        redirectCount: 1,
        finalUrl: "https://www.example.com/",
        hops: [
          {
            index: 0,
            url: "https://example.com/",
            status: 301,
            location: "https://www.example.com/",
            remoteAddress: "93.184.216.34",
            timing: { totalMs: 10 },
          },
          {
            index: 1,
            url: "https://www.example.com/",
            status: 200,
            location: null,
            remoteAddress: "93.184.216.34",
            timing: { totalMs: 10 },
          },
        ],
      }),
    );
    const r = await runObj("www-redirect-checker", {}, "https://www.example.com/");
    expect(r.requestedHost).toBe("example.com");
    expect(r.finalHost).toBe("www.example.com");
    expect(r.pass).toBe(true);
  });

  kat(CAT, "non-www-redirect-checker", "www host redirecting to bare canonical domain", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        status: 200,
        redirectCount: 1,
        finalUrl: "https://example.com/",
        hops: [
          {
            index: 0,
            url: "https://www.example.com/",
            status: 308,
            location: "https://example.com/",
            remoteAddress: "93.184.216.34",
            timing: { totalMs: 10 },
          },
          { index: 1, url: "https://example.com/", status: 200, location: null, remoteAddress: "93.184.216.34", timing: { totalMs: 10 } },
        ],
      }),
    );
    const r = await runObj("non-www-redirect-checker", {}, "https://example.com/");
    expect(r.requestedHost).toBe("www.example.com");
    expect(r.finalHost).toBe("example.com");
    expect(r.pass).toBe(true);
  });

  kat(CAT, "permanent-redirect-checker", "RFC 9110 permanent status codes (301/308 only)", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        redirectCount: 1,
        hops: [
          {
            index: 0,
            url: "https://example.com/old",
            status: 308,
            location: "https://example.com/new",
            remoteAddress: "93.184.216.34",
            timing: { totalMs: 5 },
          },
          { index: 1, url: "https://example.com/new", status: 200, location: null, remoteAddress: "93.184.216.34", timing: { totalMs: 5 } },
        ],
      }),
    );
    const r = await runObj("permanent-redirect-checker", {}, "https://example.com/old");
    expect(r.pass).toBe(true);
    expect(r.codes).toEqual([308]);
  });

  kat(CAT, "temporary-redirect-checker", "RFC 9110 temporary status codes (302/303/307 only)", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        redirectCount: 1,
        hops: [
          {
            index: 0,
            url: "https://example.com/a",
            status: 307,
            location: "https://example.com/b",
            remoteAddress: "93.184.216.34",
            timing: { totalMs: 5 },
          },
          { index: 1, url: "https://example.com/b", status: 200, location: null, remoteAddress: "93.184.216.34", timing: { totalMs: 5 } },
        ],
      }),
    );
    const r = await runObj("temporary-redirect-checker", {}, "https://example.com/a");
    expect(r.pass).toBe(true);
    expect(r.codes).toEqual([307]);
  });

  kat(CAT, "url-response-size-checker", "Content-Length, Content-Encoding gzip compression & chunked Transfer-Encoding", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        contentLength: null,
        contentEncoding: "br",
        bodyBytes: 4096,
        bodyTruncated: true,
        headers: [{ name: "transfer-encoding", value: "chunked" }],
      }),
    );
    const r = await runObj("url-response-size-checker", {}, "https://example.com/");
    expect(r.sizeKnown).toBe(false);
    expect(r.compressed).toBe(true);
    expect(r.transferEncoding).toBe("chunked");
    expect(r.bodyTruncated).toBe(true);
  });

  kat(CAT, "url-content-type-checker", "MIME vs body mismatch detection (application/json serving HTML)", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        contentType: "application/json; charset=utf-8",
        bodySample: "<!DOCTYPE html><html><body>Error 500</body></html>",
        headers: [
          { name: "content-type", value: "application/json; charset=utf-8" },
          { name: "x-content-type-options", value: "nosniff" },
        ],
      }),
    );
    const r = await runObj("url-content-type-checker", {}, "https://example.com/api");
    expect(r.mimeType).toBe("application/json");
    expect(r.charset).toBe("utf-8");
    expect(r.nosniff).toBe(true);
    expect(r.bodyLooksLike).toBe("html");
    expect(r.mismatch).toBe(true);
  });

  kat(CAT, "url-cors-header-checker", "Fetch CORS invalid wildcard+credentials & missing Vary: Origin", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        headers: [
          { name: "Access-Control-Allow-Origin", value: "*" },
          { name: "Access-Control-Allow-Credentials", value: "true" },
        ],
      }),
    );
    const r = await runObj("url-cors-header-checker", {}, "https://api.example.com/data");
    expect(r.corsHeadersPresent).toBe(true);
    expect((r.issues as string[]).some((i) => i.includes("Allow-Origin * with Allow-Credentials true"))).toBe(true);
  });

  kat(CAT, "url-mixed-content-checker", "W3C Mixed Content active (<script>) vs passive (<img>) classification", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        bodySample:
          '<html><head><script src="http://cdn.example.com/a.js"></script></head><body><img src="http://cdn.example.com/b.png"></body></html>',
      }),
    );
    const r = await runObj("url-mixed-content-checker", {}, "https://example.com/");
    expect(r.pageIsHttps).toBe(true);
    expect(r.activeMixedContent).toEqual(["<script> http://cdn.example.com/a.js"]);
    expect(r.passiveMixedContent).toEqual(["<img> http://cdn.example.com/b.png"]);
    expect(r.verdict).toBe("active mixed content found (blocked by browsers)");
  });

  kat(CAT, "canonical-url-checker", "HTML rel=canonical + RFC 8288 Link header disagreement detection", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        finalUrl: "https://example.com/post?utm_source=x",
        bodySample: '<html><head><link rel="canonical" href="https://example.com/post"></head></html>',
        headers: [{ name: "Link", value: '<https://other.example.org/post>; rel="canonical"' }],
      }),
    );
    const r = await runObj("canonical-url-checker", {}, "https://example.com/post?utm_source=x");
    expect(r.canonicalInHtml).toEqual(["https://example.com/post"]);
    expect(r.canonicalInLinkHeader).toBe("https://other.example.org/post");
    expect(r.selfReferencing).toBe(false);
    expect((r.issues as string[]).some((i) => i.includes("disagree"))).toBe(true);
  });

  kat(CAT, "short-url-expander", "Short link redirect expansion to final destination", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        status: 200,
        redirectCount: 1,
        finalUrl: "https://destination.example.org/article?id=9",
        hops: [
          {
            index: 0,
            url: "https://sho.rt/abc",
            status: 302,
            location: "https://destination.example.org/article?id=9",
            remoteAddress: "1.1.1.1",
            timing: { totalMs: 8 },
          },
          {
            index: 1,
            url: "https://destination.example.org/article?id=9",
            status: 200,
            location: null,
            remoteAddress: "2.2.2.2",
            timing: { totalMs: 12 },
          },
        ],
      }),
    );
    const r = await runObj("short-url-expander", {}, "https://sho.rt/abc");
    expect(r.destination).toBe("https://destination.example.org/article?id=9");
    expect(r.redirects).toBe(1);
    expect(r.hostChanges).toEqual(["sho.rt -> destination.example.org"]);
  });

  kat(CAT, "short-url-destination-inspector", "Expanded destination tracking params & punycode/http risk signs", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        status: 200,
        redirectCount: 1,
        finalUrl: "http://xn--bcher-kva.example/deal?utm_source=news&fbclid=123&id=5",
        hops: [
          {
            index: 0,
            url: "https://sho.rt/x",
            status: 302,
            location: "http://xn--bcher-kva.example/deal?utm_source=news&fbclid=123&id=5",
            remoteAddress: "1.1.1.1",
            timing: { totalMs: 8 },
          },
          {
            index: 1,
            url: "http://xn--bcher-kva.example/deal?utm_source=news&fbclid=123&id=5",
            status: 200,
            location: null,
            remoteAddress: "2.2.2.2",
            timing: { totalMs: 12 },
          },
        ],
      }),
    );
    const r = await runObj("short-url-destination-inspector", {}, "https://sho.rt/x");
    expect(r.trackingParameters).toEqual(["utm_source", "fbclid"]);
    expect((r.signsToLookAt as string[]).some((s) => s.includes("punycode"))).toBe(true);
    expect((r.signsToLookAt as string[]).some((s) => s.includes("not https"))).toBe(true);
  });

  kat(CAT, "short-url-redirect-analyzer", "Short link step timing & permanent vs temporary status classification", async () => {
    mockScanHttp.mockResolvedValueOnce(
      makeHttpResult({
        status: 200,
        redirectCount: 1,
        totalMs: 35,
        finalUrl: "https://dest.example.org/",
        hops: [
          {
            index: 0,
            url: "https://sho.rt/x",
            status: 302,
            location: "https://dest.example.org/",
            remoteAddress: "1.1.1.1",
            timing: { totalMs: 15 },
          },
          { index: 1, url: "https://dest.example.org/", status: 200, location: null, remoteAddress: "2.2.2.2", timing: { totalMs: 20 } },
        ],
      }),
    );
    const r = await runObj("short-url-redirect-analyzer", {}, "https://sho.rt/x");
    expect(r.temporaryOnly).toBe(true);
    expect(r.permanentOnly).toBe(false);
    expect(r.totalMs).toBe(35);
    expect((r.steps as unknown[]).length).toBe(2);
  });

  // ---------------------------------------------------------------------------
  // Bulk & timing HTTP tools (7)
  // ---------------------------------------------------------------------------
  kat(CAT, "url-response-time-checker", "Exact fastest, median & slowest across 3 sequential runs", async () => {
    mockScanHttp
      .mockResolvedValueOnce(makeHttpResult({ totalMs: 90 }))
      .mockResolvedValueOnce(makeHttpResult({ totalMs: 30 }))
      .mockResolvedValueOnce(makeHttpResult({ totalMs: 50 }));
    const r = await runObj("url-response-time-checker", { runs: 3, method: "GET" }, "https://example.com/");
    expect(r.runs).toBe(3);
    expect(r.totalMsEachRun).toEqual([90, 30, 50]);
    expect(r.fastestMs).toBe(30);
    expect(r.medianMs).toBe(50);
    expect(r.slowestMs).toBe(90);
  });

  kat(CAT, "broken-link-checker", "200 ok vs 404 broken + HEAD->GET retry on 405", async () => {
    mockScanHttp
      .mockResolvedValueOnce(makeHttpResult({ status: 405 }))
      .mockResolvedValueOnce(makeHttpResult({ status: 200 }))
      .mockResolvedValueOnce(makeHttpResult({ status: 404 }));
    const r = await runObj("broken-link-checker", {}, "https://example.com/ok\nhttps://example.com/gone");
    expect(r.checked).toBe(2);
    expect(r.ok).toBe(1);
    expect(r.broken).toBe(1);
    expect(mockScanHttp).toHaveBeenCalledTimes(3);
  });

  kat(CAT, "broken-internal-link-checker", "Resolves relative paths against site, ignores www, skips external", async () => {
    mockScanHttp.mockResolvedValueOnce(makeHttpResult({ status: 200 })).mockResolvedValueOnce(makeHttpResult({ status: 404 }));
    const r = await runObj(
      "broken-internal-link-checker",
      { site: "https://example.com" },
      "/about\nhttps://www.example.com/missing\nhttps://other.org/ext",
    );
    expect(r.checked).toBe(2);
    expect(r.ok).toBe(1);
    expect(r.broken).toBe(1);
    expect((r.skipped as string[]).some((s) => s.includes("other.org"))).toBe(true);
  });

  kat(CAT, "broken-external-link-checker", "Skips same-site links and checks only external hosts", async () => {
    mockScanHttp.mockResolvedValueOnce(makeHttpResult({ status: 502 }));
    const r = await runObj(
      "broken-external-link-checker",
      { site: "https://example.com" },
      "https://www.example.com/internal\nhttps://partner.example.org/dead",
    );
    expect(r.checked).toBe(1);
    expect(r.broken).toBe(1);
    expect((r.skipped as string[]).length).toBe(1);
  });

  kat(CAT, "bulk-url-availability-checker", "Counts available (<400) vs unavailable (>=400) URLs", async () => {
    mockScanHttp.mockResolvedValueOnce(makeHttpResult({ status: 200 })).mockResolvedValueOnce(makeHttpResult({ status: 500 }));
    const r = await runObj("bulk-url-availability-checker", {}, "https://example.com/a\nhttps://example.com/b");
    expect(r.available).toBe(1);
    expect(r.notAvailable).toBe(1);
  });

  kat(CAT, "bulk-url-redirect-checker", "Batch redirect count & final URL tracking", async () => {
    mockScanHttp
      .mockResolvedValueOnce(makeHttpResult({ status: 200, redirectCount: 0, finalUrl: "https://example.com/a" }))
      .mockResolvedValueOnce(
        makeHttpResult({
          status: 200,
          redirectCount: 1,
          finalUrl: "https://example.com/new",
          hops: [
            {
              index: 0,
              url: "http://example.com/old",
              status: 301,
              location: "https://example.com/new",
              remoteAddress: "1.1.1.1",
              timing: { totalMs: 5 },
            },
            { index: 1, url: "https://example.com/new", status: 200, location: null, remoteAddress: "1.1.1.1", timing: { totalMs: 5 } },
          ],
        }),
      );
    const r = await runObj("bulk-url-redirect-checker", {}, "https://example.com/a\nhttp://example.com/old");
    const rows = r.rows as { redirects: number; firstStatus: number | null; finalUrl: string }[];
    expect(rows[0].redirects).toBe(0);
    expect(rows[1].redirects).toBe(1);
    expect(rows[1].firstStatus).toBe(301);
    expect(rows[1].finalUrl).toBe("https://example.com/new");
  });

  kat(CAT, "bulk-url-status-code-checker", "Groups final HTTP status codes by RFC 9110 status class", async () => {
    mockScanHttp
      .mockResolvedValueOnce(makeHttpResult({ status: 200 }))
      .mockResolvedValueOnce(makeHttpResult({ status: 404 }))
      .mockResolvedValueOnce(makeHttpResult({ status: 503 }));
    const r = await runObj("bulk-url-status-code-checker", {}, "https://example.com/1\nhttps://example.com/2\nhttps://example.com/3");
    expect(r.byClass).toEqual({ success: 1, "client error": 1, "server error": 1 });
  });

  // ---------------------------------------------------------------------------
  // DNS, TLS & RDAP tools (9)
  // ---------------------------------------------------------------------------
  kat(CAT, "domain-dns-lookup", "Structured A/MX/TXT DNS lookup records from scanner", async () => {
    mockScanDns.mockResolvedValueOnce({
      name: "example.com",
      totalMs: 14,
      results: [
        { type: "A", status: "NOERROR", records: [{ name: "example.com", ttl: 300, data: "93.184.216.34" }] },
        { type: "MX", status: "NOERROR", records: [{ name: "example.com", ttl: 3600, data: "10 mail.example.com." }] },
      ],
    });
    const r = await runObj("domain-dns-lookup", { types: "A,MX" }, "https://example.com/path");
    expect(r.name).toBe("example.com");
    expect(mockScanDns).toHaveBeenCalledWith({ name: "example.com", types: ["A", "MX"] });
    const rows = r.results as { type: string; records: { data: string }[] }[];
    expect(rows[0].records[0].data).toBe("93.184.216.34");
    expect(rows[1].records[0].data).toBe("10 mail.example.com.");
  });

  kat(CAT, "domain-ip-lookup", "Extracts IPv4 (A) and IPv6 (AAAA) addresses & totals", async () => {
    mockScanDns.mockResolvedValueOnce({
      name: "example.com",
      totalMs: 11,
      results: [
        { type: "A", status: "NOERROR", records: [{ name: "example.com", ttl: 300, data: "93.184.216.34" }] },
        { type: "AAAA", status: "NOERROR", records: [{ name: "example.com", ttl: 300, data: "2606:2800:220:1:248:1893:25c8:1946" }] },
      ],
    });
    const r = await runObj("domain-ip-lookup", {}, "example.com");
    expect(r.ipv4).toEqual(["93.184.216.34"]);
    expect(r.ipv6).toEqual(["2606:2800:220:1:248:1893:25c8:1946"]);
    expect(r.total).toBe(2);
  });

  kat(CAT, "reverse-dns-lookup", "PTR record lookup for IPv4 address", async () => {
    mockScanDns.mockResolvedValueOnce({
      name: "8.8.8.8",
      totalMs: 9,
      results: [{ type: "PTR", status: "NOERROR", records: [{ name: "8.8.8.8.in-addr.arpa", ttl: 600, data: "dns.google." }] }],
    });
    const r = await runObj("reverse-dns-lookup", {}, "8.8.8.8");
    expect(r.address).toBe("8.8.8.8");
    expect(r.names).toEqual(["dns.google."]);
    expect(r.ttl).toBe(600);
  });

  kat(CAT, "url-tls-configuration-checker", "TLS weak protocol, expiring cert, incomplete chain & missing HSTS audit", async () => {
    mockScanTls.mockResolvedValueOnce({
      outcome: "OK",
      host: "example.com",
      port: 443,
      remoteAddress: "93.184.216.34",
      negotiated: { protocol: "TLSv1.3", cipher: "TLS_AES_256_GCM_SHA384" },
      alpn: { http2: true },
      protocols: { TLSv1: true, "TLSv1.2": true, "TLSv1.3": true },
      certificates: [
        {
          subject: "CN=example.com",
          issuer: "CN=Example CA",
          notBefore: "2026-01-01T00:00:00Z",
          notAfter: "2026-01-10T00:00:00Z",
          daysToExpiry: 5,
          sans: [{ value: "example.com" }],
          keyAlgorithm: "EC",
          keySize: 256,
          signatureAlgorithm: "ecdsa-with-SHA256",
          selfSigned: false,
        },
      ],
      chainComplete: false,
      daysToExpiry: 5,
      trust: { trusted: true, hostnameMatches: true, errorCode: null },
      hsts: { checked: true, present: false, maxAge: null },
      partial: false,
    });
    const r = await runObj("url-tls-configuration-checker", {}, "https://example.com/");
    const issues = r.issues as string[];
    expect(issues.some((i) => i.includes("TLSv1"))).toBe(true);
    expect(issues.some((i) => i.includes("incomplete"))).toBe(true);
    expect(issues.some((i) => i.includes("5 days"))).toBe(true);
    expect(issues.some((i) => i.includes("HSTS"))).toBe(true);
  });

  kat(CAT, "domain-rdap-lookup", "RFC 7480 RDAP registration fields & DNSSEC flag", async () => {
    mockAxiosPost.mockResolvedValueOnce({ data: { data: makeRdap() } });
    const r = await runObj("domain-rdap-lookup", {}, "https://example.com/page");
    expect(r.domain).toBe("example.com");
    expect(r.registrar).toBe("Example Registrar LLC");
    expect(r.dnssecSigned).toBe(true);
    expect(r.nameServers).toEqual(["ns1.example.com", "ns2.example.com"]);
  });

  kat(CAT, "domain-whois-lookup", "Modern RDAP-backed WHOIS report & protocol disclosure", async () => {
    mockAxiosPost.mockResolvedValueOnce({ data: { data: makeRdap() } });
    const r = await runObj("domain-whois-lookup", {}, "example.com");
    expect(r.registrar).toBe("Example Registrar LLC");
    expect(r.protocol).toBe("RDAP (not port-43 WHOIS)");
  });

  kat(CAT, "domain-registration-information-checker", "EPP status explanations & clientHold non-resolving detection", async () => {
    mockAxiosPost.mockResolvedValueOnce({ data: { data: makeRdap({ statuses: ["clientHold", "clientTransferProhibited"] }) } });
    const r = await runObj("domain-registration-information-checker", {}, "example.com");
    expect(r.resolves).toBe(false);
    const meanings = r.statusMeaning as { status: string; meaning: string }[];
    expect(meanings[0].meaning).toContain("does not resolve");
    expect(meanings[1].meaning).toContain("blocks transfers");
  });

  kat(CAT, "domain-expiration-checker", "Expiry band classification (expired vs under 30 days vs ok)", async () => {
    const in10Days = new Date(Date.now() + 10.5 * 86_400_000).toISOString();
    mockAxiosPost.mockResolvedValueOnce({ data: { data: makeRdap({ expires: in10Days }) } });
    const soon = await runObj("domain-expiration-checker", {}, "example.com");
    expect(soon.band).toBe("under 30 days");
    expect(soon.daysLeft).toBe(10);

    mockAxiosPost.mockResolvedValueOnce({ data: { data: makeRdap({ expires: "2020-01-01T00:00:00Z" }) } });
    const exp = await runObj("domain-expiration-checker", {}, "example.com");
    expect(exp.band).toBe("expired");
  });

  kat(CAT, "domain-availability-checker", "RDAP REGISTERED vs NOT_FOUND availability mapping", async () => {
    mockAxiosPost.mockResolvedValueOnce({ data: { data: makeRdap({ outcome: "NOT_FOUND", status: "NOT_FOUND" }) } });
    const free = await runObj("domain-availability-checker", {}, "available-name.example");
    expect(free.registered).toBe(false);
    expect(String(free.verdict)).toContain("probably not registered");
  });

  // ---------------------------------------------------------------------------
  // Short-link API tools (10)
  // ---------------------------------------------------------------------------
  kat(CAT, "url-shortener", "Creates short link via POST /api/v1/public/short-links", async () => {
    mockAxiosPost.mockResolvedValueOnce({
      data: {
        data: {
          created: 1,
          failed: 0,
          links: [
            {
              url: "https://example.com/long",
              ok: true,
              code: "aB3xY9",
              shortUrl: "https://shadowtools.example/s/aB3xY9",
              expiresAt: null,
              passwordProtected: false,
              manageToken: "tok_123",
              error: null,
            },
          ],
        },
      },
    });
    const r = await runObj("url-shortener", {}, "https://example.com/long");
    expect(mockAxiosPost).toHaveBeenCalledWith("/api/v1/public/short-links", { url: "https://example.com/long" });
    expect(r.created).toBe(1);
    expect((r.links as { code: string }[])[0].code).toBe("aB3xY9");
  });

  kat(CAT, "custom-short-url-generator", "Expands {rand} placeholder and submits custom alias", async () => {
    mockAxiosPost.mockResolvedValueOnce({
      data: {
        data: {
          created: 1,
          failed: 0,
          links: [
            {
              url: "https://example.com/sale",
              ok: true,
              code: "promo-12345",
              shortUrl: "https://s.test/s/promo-12345",
              expiresAt: null,
              passwordProtected: false,
              manageToken: "tok",
              error: null,
            },
          ],
        },
      },
    });
    const r = await runObj("custom-short-url-generator", { alias: "promo-{rand}" }, "https://example.com/sale");
    const sent = mockAxiosPost.mock.calls[0][1] as { url: string; alias: string };
    expect(sent.url).toBe("https://example.com/sale");
    expect(sent.alias).toMatch(/^promo-[a-z0-9]{5}$/);
    expect(r.created).toBe(1);
  });

  kat(CAT, "temporary-short-url-generator", "Forwards expiresInMinutes to short-link creation API", async () => {
    mockAxiosPost.mockResolvedValueOnce({
      data: {
        data: {
          created: 1,
          failed: 0,
          links: [
            {
              url: "https://example.com/tmp",
              ok: true,
              code: "tmp001",
              shortUrl: "https://s.test/s/tmp001",
              expiresAt: "2026-12-28T09:00:00Z",
              passwordProtected: false,
              manageToken: "tok",
              error: null,
            },
          ],
        },
      },
    });
    const r = await runObj("temporary-short-url-generator", { expiresInMinutes: 90 }, "https://example.com/tmp");
    expect(mockAxiosPost).toHaveBeenCalledWith("/api/v1/public/short-links", { url: "https://example.com/tmp", expiresInMinutes: 90 });
    expect(r.created).toBe(1);
  });

  kat(CAT, "expiring-short-url-generator", "Converts +30d relative date to exact minutes (30 * 1440 = 43200)", async () => {
    mockAxiosPost.mockResolvedValueOnce({
      data: {
        data: {
          created: 1,
          failed: 0,
          links: [
            {
              url: "https://example.com/ev",
              ok: true,
              code: "ev0001",
              shortUrl: "https://s.test/s/ev0001",
              expiresAt: "2027-01-27T00:00:00Z",
              passwordProtected: false,
              manageToken: "tok",
              error: null,
            },
          ],
        },
      },
    });
    const r = await runObj("expiring-short-url-generator", { expiresAt: "+30d" }, "https://example.com/ev");
    const sent = mockAxiosPost.mock.calls[0][1] as { expiresInMinutes: number };
    expect(sent.expiresInMinutes).toBeGreaterThanOrEqual(43199);
    expect(sent.expiresInMinutes).toBeLessThanOrEqual(43201);
    expect(r.created).toBe(1);
  });

  kat(CAT, "password-protected-short-url-generator", "Sends password payload and flags passwordProtected", async () => {
    mockAxiosPost.mockResolvedValueOnce({
      data: {
        data: {
          created: 1,
          failed: 0,
          links: [
            {
              url: "https://example.com/priv",
              ok: true,
              code: "prv001",
              shortUrl: "https://s.test/s/prv001",
              expiresAt: null,
              passwordProtected: true,
              manageToken: "tok",
              error: null,
            },
          ],
        },
      },
    });
    const r = await runObj("password-protected-short-url-generator", { password: "correct-horse-battery" }, "https://example.com/priv");
    expect(mockAxiosPost).toHaveBeenCalledWith("/api/v1/public/short-links", {
      url: "https://example.com/priv",
      password: "correct-horse-battery",
    });
    expect((r.links as { passwordProtected: boolean }[])[0].passwordProtected).toBe(true);
  });

  kat(CAT, "bulk-url-shortener", "Sends batch urls array and optional expiresInMinutes", async () => {
    mockAxiosPost.mockResolvedValueOnce({
      data: { data: { created: 2, failed: 0, links: [] } },
    });
    const r = await runObj("bulk-url-shortener", { expiresInMinutes: 60 }, "https://example.com/a\nhttps://example.org/b");
    expect(mockAxiosPost).toHaveBeenCalledWith("/api/v1/public/short-links", {
      urls: ["https://example.com/a", "https://example.org/b"],
      expiresInMinutes: 60,
    });
    expect(r.created).toBe(2);
  });

  kat(CAT, "short-url-alias-validator", "Local wellFormed check + server RESERVED/available meaning", async () => {
    mockAxiosGet.mockResolvedValueOnce({ data: { data: { alias: "admin", available: false, reason: "RESERVED" } } });
    const r = await runObj("short-url-alias-validator", {}, "admin");
    expect(r.wellFormed).toBe(true);
    expect(r.available).toBe(false);
    expect(r.meaning).toBe("reserved by the service");
  });

  kat(CAT, "short-url-management", "Extracts code from /s/<code> URL, passes X-Manage-Token header & handles delete", async () => {
    mockAxiosGet.mockResolvedValueOnce({
      data: {
        data: {
          code: "aB3xY9",
          shortUrl: "https://s.test/s/aB3xY9",
          url: "https://example.com/dest",
          createdAt: "2026-01-01T00:00:00Z",
          expiresAt: null,
          expired: false,
          passwordProtected: false,
          totalClicks: 17,
          clicksLast30Days: 12,
          daily: [],
        },
      },
    });
    const info = await runObj(
      "short-url-management",
      { manageToken: "secret-tok", delete: false, confirmDelete: false },
      "https://s.test/s/aB3xY9?x=1",
    );
    expect(mockAxiosGet).toHaveBeenCalledWith("/api/v1/public/short-links/aB3xY9/manage", {
      headers: { "X-Manage-Token": "secret-tok" },
    });
    expect(info.destination).toBe("https://example.com/dest");
    expect(info.totalClicks).toBe(17);

    mockAxiosDelete.mockResolvedValueOnce({ data: { data: { code: "aB3xY9", deleted: true } } });
    const del = await runObj("short-url-management", { manageToken: "secret-tok", delete: true, confirmDelete: true }, "aB3xY9");
    expect(del.deleted).toBe(true);
  });

  kat(CAT, "short-url-click-analytics", "Computes busiestDay maximum and formats daily click series", async () => {
    mockAxiosGet.mockResolvedValueOnce({
      data: {
        data: {
          code: "aB3xY9",
          shortUrl: "https://s.test/s/aB3xY9",
          url: "https://example.com/",
          createdAt: "2026-01-01T00:00:00Z",
          expiresAt: null,
          expired: false,
          passwordProtected: false,
          totalClicks: 45,
          clicksLast30Days: 45,
          daily: [
            { day: "2026-12-25", count: 10 },
            { day: "2026-12-26", count: 25 },
            { day: "2026-12-27", count: 10 },
          ],
        },
      },
    });
    const r = await runObj("short-url-click-analytics", { manageToken: "tok" }, "aB3xY9");
    expect(r.totalClicks).toBe(45);
    expect(r.busiestDay).toEqual({ day: "2026-12-26", count: 25 });
    expect(r.daily).toEqual(["2026-12-25: 10", "2026-12-26: 25", "2026-12-27: 10"]);
  });

  kat(CAT, "short-url-expiration-checker", "Computes exact days/hours/minutes timeLeft and neverExpires flag", async () => {
    const in2Days3Hours = new Date(Date.now() + (2 * 24 * 60 + 3 * 60 + 15) * 60_000 + 30_000).toISOString();
    mockAxiosGet.mockResolvedValueOnce({
      data: {
        data: {
          code: "aB3xY9",
          shortUrl: "https://s.test/s/aB3xY9",
          url: "https://example.com/",
          createdAt: "2026-01-01T00:00:00Z",
          expiresAt: in2Days3Hours,
          expired: false,
          passwordProtected: true,
          totalClicks: 0,
          clicksLast30Days: 0,
          daily: [],
        },
      },
    });
    const r = await runObj("short-url-expiration-checker", { manageToken: "tok" }, "aB3xY9");
    expect(r.neverExpires).toBe(false);
    expect(r.expired).toBe(false);
    expect(r.timeLeft).toBe("2 days 3 hours 15 minutes");
  });
});
