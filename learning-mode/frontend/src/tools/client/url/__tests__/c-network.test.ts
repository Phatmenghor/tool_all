/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Opts } from "../../shared/opts";

const scan = vi.hoisted(() => ({ scanHttp: vi.fn(), scanTls: vi.fn(), scanDns: vi.fn() }));
const post = vi.hoisted(() => vi.fn());
vi.mock("@/features/scanner", async (orig) => ({ ...(await orig<typeof import("@/features/scanner")>()), ...scan }));
vi.mock("@/utils/axios", () => ({ axiosClient: { post, get: vi.fn(), delete: vi.fn() } }));

import { ScanError } from "@/features/scanner";
import { networkTools } from "../tools/network";

const hop = (index: number, url: string, status: number, location: string | null = null) => ({
  index,
  url,
  method: "GET",
  status,
  location,
  remoteAddress: "93.184.216.34",
  tlsProtocol: null,
  blocked: false,
  blockReason: null,
  timing: { dnsMs: 1, connectMs: 2, tlsMs: 3, totalMs: 10 },
});
const http = (o: Record<string, unknown> = {}) => ({
  outcome: "OK",
  finalUrl: "https://example.com/",
  status: 200,
  statusText: "OK",
  protocol: "h2",
  http2Supported: true,
  http3Advertised: false,
  altSvc: null,
  remoteAddress: "93.184.216.34",
  tlsProtocol: "TLSv1.3",
  headers: [],
  contentType: "text/html",
  contentEncoding: null,
  contentLength: null,
  bodyBytes: 0,
  bodyTruncated: false,
  bodySample: null,
  timing: { dnsMs: 1, connectMs: 2, tlsMs: 3, ttfbMs: 20, totalMs: 40 },
  redirectCount: 0,
  hops: [hop(0, "https://example.com/", 200)],
  totalMs: 40,
  ...o,
});
const run = async (slug: string, options: Record<string, unknown>, input: string) =>
  (await networkTools[slug].run(new Opts(options), input)) as unknown as Record<string, any>;
const blocked = () => new ScanError({ code: "TARGET_NOT_ALLOWED", status: 403, reason: "ADDRESS_BLOCKED", message: "blocked" });

beforeEach(() => {
  scan.scanHttp.mockReset();
  scan.scanTls.mockReset();
  scan.scanDns.mockReset();
  post.mockReset();
});

describe("network tools", () => {
  it("has 37 tools, all volatile", () => {
    expect(Object.keys(networkTools)).toHaveLength(37);
    expect(Object.values(networkTools).every((t) => t.volatile)).toBe(true);
  });

  it("http to https: passes only for a permanent redirect to the same host", async () => {
    scan.scanHttp.mockResolvedValue(
      http({
        finalUrl: "https://example.com/",
        redirectCount: 1,
        hops: [hop(0, "http://example.com/", 301, "https://example.com/"), hop(1, "https://example.com/", 200)],
      }),
    );
    const ok = await run("http-to-https-redirect-checker", {}, "example.com");
    expect(scan.scanHttp.mock.calls[0][0].url).toBe("http://example.com/");
    expect(ok.pass).toBe(true);
    scan.scanHttp.mockResolvedValue(
      http({ finalUrl: "http://example.com/", redirectCount: 0, hops: [hop(0, "http://example.com/", 200)] }),
    );
    expect((await run("http-to-https-redirect-checker", {}, "example.com")).pass).toBe(false);
  });

  it("redirect loop and https downgrade are reported", async () => {
    scan.scanHttp.mockResolvedValue(
      http({
        outcome: "TOO_MANY_REDIRECTS",
        status: 301,
        hops: [hop(0, "https://a.test/", 301, "https://a.test/b"), hop(1, "https://a.test/b", 301, "https://a.test/")],
      }),
    );
    expect((await run("url-redirect-loop-detector", {}, "https://a.test/")).loopDetected).toBe(true);
    scan.scanHttp.mockResolvedValue(
      http({ redirectCount: 1, hops: [hop(0, "https://a.test/", 302, "http://a.test/x"), hop(1, "http://a.test/x", 200)] }),
    );
    const r = await run("url-redirect-chain-analyzer", {}, "https://a.test/");
    expect(r.httpsDowngrades).toHaveLength(1);
    expect(r.temporaryOnly).toBe(true);
  });

  it("www checkers request the opposite host", async () => {
    scan.scanHttp.mockResolvedValue(
      http({
        finalUrl: "https://www.a.test/",
        redirectCount: 1,
        hops: [hop(0, "https://a.test/", 301, "https://www.a.test/"), hop(1, "https://www.a.test/", 200)],
      }),
    );
    const r = await run("www-redirect-checker", {}, "https://www.a.test/");
    expect(scan.scanHttp.mock.calls[0][0].url).toBe("https://a.test/");
    expect(r.pass).toBe(true);
    scan.scanHttp.mockClear();
    await run("non-www-redirect-checker", {}, "https://a.test/x");
    expect(scan.scanHttp.mock.calls[0][0].url).toBe("https://www.a.test/x");
  });

  it("canonical: reads the head sample, flags another host, says when not found", async () => {
    scan.scanHttp.mockResolvedValue(
      http({ bodySample: '<html><head><link rel="canonical" href="https://other.test/p"></head>', headers: [] }),
    );
    const r = await run("canonical-url-checker", {}, "https://a.test/p");
    expect(r.canonicalInHtml).toEqual(["https://other.test/p"]);
    expect(r.issues.join()).toContain("another host");
    scan.scanHttp.mockResolvedValue(http({ bodySample: "<html><head><title>x</title>", bodyTruncated: true }));
    const none = await run("canonical-url-checker", {}, "https://a.test/p");
    expect(none.found).toBe(false);
    expect(none.note).toContain("4 KB");
    expect(none.notSeen.join()).toContain("4096");
  });

  it("mixed content: active versus passive, and the sample limit is stated", async () => {
    scan.scanHttp.mockResolvedValue(
      http({
        bodySample:
          '<script src="http://x.test/a.js"></script><img src="http://x.test/i.png"><link rel="stylesheet" href="http://x.test/s.css">',
        bodyTruncated: true,
      }),
    );
    const r = await run("url-mixed-content-checker", {}, "https://a.test/");
    expect(r.activeMixedContent).toHaveLength(2);
    expect(r.passiveMixedContent).toHaveLength(1);
    expect(r.bodyTruncated).toBe(true);
  });

  it("cors: wildcard with credentials is flagged, absence says the Origin header was not sent", async () => {
    scan.scanHttp.mockResolvedValue(
      http({
        headers: [
          { name: "Access-Control-Allow-Origin", value: "*" },
          { name: "Access-Control-Allow-Credentials", value: "true" },
        ],
      }),
    );
    expect((await run("url-cors-header-checker", {}, "https://a.test/")).issues.join()).toContain("invalid");
    scan.scanHttp.mockResolvedValue(http());
    expect((await run("url-cors-header-checker", {}, "https://a.test/")).note).toContain("Origin");
  });

  it("private target: refused by the server, browser probe only on request", async () => {
    scan.scanHttp.mockRejectedValue(blocked());
    const off = await run("url-reachability-checker", {}, "http://localhost:8080/");
    expect(off.checked).toContain("not checked");
    expect(String(off.browserProbe)).toContain("check from this browser");
    const fetchMock = vi.fn().mockResolvedValue({});
    vi.stubGlobal("fetch", fetchMock);
    const on = await run("url-reachability-checker", { browserProbe: true }, "http://localhost:8080/");
    expect(fetchMock.mock.calls[0][1].mode).toBe("no-cors");
    expect(on.browserProbe.reachable).toBe(true);
    expect(on.browserProbe.note).toContain("opaque");
    fetchMock.mockRejectedValue(new Error("x"));
    expect((await run("url-reachability-checker", { browserProbe: true }, "http://localhost:8080/")).browserProbe.reachable).toBe(false);
    vi.unstubAllGlobals();
  });

  it("rejects credentials, other schemes and spaces", async () => {
    for (const bad of ["https://u:p@a.test/", "ftp://a.test/", "https://a b.test/", ""])
      await expect(run("url-reachability-checker", {}, bad)).rejects.toThrow();
    expect(scan.scanHttp).not.toHaveBeenCalled();
  });

  it("bulk: at most 25 URLs, sequential, stoppable, progress reported", async () => {
    const many = Array.from({ length: 26 }, (_, i) => `https://a${i}.test/`).join("\n");
    await expect(run("bulk-url-status-code-checker", {}, many)).rejects.toThrow();
    let running = 0;
    let peak = 0;
    scan.scanHttp.mockImplementation(async () => {
      running++;
      peak = Math.max(peak, running);
      await Promise.resolve();
      running--;
      return http();
    });
    const progress = vi.fn();
    const ok = await run("bulk-url-status-code-checker", { _progress: progress }, "https://a.test/\nhttps://b.test/\nnot a url");
    expect(peak).toBe(1);
    expect(progress).toHaveBeenCalledTimes(3);
    expect(ok.rows).toHaveLength(3);
    expect(ok.rows[2].result).toBe("invalid URL");
    const ctl = new AbortController();
    scan.scanHttp.mockImplementation(async () => {
      ctl.abort();
      return http();
    });
    const stopped = await run(
      "bulk-url-availability-checker",
      { _signal: ctl.signal },
      "https://a.test/\nhttps://b.test/\nhttps://c.test/",
    );
    expect(stopped.stopped).toBe(true);
    expect(stopped.rows).toHaveLength(1);
  });

  it("internal and external link checkers split by the site host", async () => {
    scan.scanHttp.mockImplementation(async ({ url }: { url: string }) =>
      url.endsWith("/gone") ? http({ status: 404, outcome: "OK", finalUrl: url }) : http(),
    );
    const i = await run("broken-internal-link-checker", { site: "https://example.com" }, "/ok\n/gone\nhttps://other.test/x");
    expect(i.checked).toBe(2);
    expect(i.broken).toBe(1);
    expect(i.skipped).toHaveLength(1);
    const e = await run("broken-external-link-checker", { site: "https://example.com" }, "/ok\nhttps://other.test/x");
    expect(e.checked).toBe(1);
  });

  it("response time: median of several runs", async () => {
    let n = 0;
    scan.scanHttp.mockImplementation(async () => http({ totalMs: [30, 10, 20][n++] }));
    const r = await run("url-response-time-checker", { runs: 3 }, "https://a.test/");
    expect([r.fastestMs, r.medianMs, r.slowestMs]).toEqual([10, 20, 30]);
  });

  it("tls: weak protocols, expiry and host mismatch become issues", async () => {
    scan.scanTls.mockResolvedValue({
      outcome: "OK",
      host: "a.test",
      port: 443,
      remoteAddress: "1.2.3.4",
      negotiated: { protocol: "TLSv1.3", cipherSuite: "X", alpn: "h2" },
      alpn: { offered: [], negotiated: "h2", http2: true },
      certificates: [
        {
          index: 0,
          role: "leaf",
          subject: "CN=a.test",
          issuer: "CN=CA",
          serialNumber: "1",
          notBefore: "",
          notAfter: "",
          daysToExpiry: 5,
          expired: false,
          selfSigned: false,
          isCa: false,
          sans: [{ type: "DNS", value: "a.test" }],
          keyAlgorithm: "RSA",
          keySize: 2048,
          signatureAlgorithm: "SHA256",
          sha256Fingerprint: "",
          ocspUrls: [],
          crlUrls: [],
          caIssuerUrls: [],
        },
      ],
      daysToExpiry: 5,
      chainComplete: true,
      trust: { trusted: true, errorCode: null, hostnameMatches: false },
      protocols: { "TLSv1.0": true, "TLSv1.3": true },
      ciphers: {},
      hsts: { checked: true, present: false, header: null, maxAgeSeconds: null, includeSubDomains: false, preload: false },
      partial: false,
      timing: null,
    });
    const r = await run("url-tls-configuration-checker", {}, "https://a.test/");
    expect(scan.scanTls.mock.calls[0][0]).toMatchObject({ host: "a.test", port: 443 });
    expect(r.issues.join()).toContain("TLSv1.0");
    expect(r.issues.join()).toContain("does not match");
    expect(r.issues.join()).toContain("expires in 5 days");
    expect(r.issues.join()).toContain("HSTS");
  });

  it("dns and reverse dns", async () => {
    scan.scanDns.mockResolvedValue({
      name: "a.test",
      totalMs: 5,
      results: [
        { type: "A", status: "OK", records: [{ name: "a.test", ttl: 60, data: "1.2.3.4", fields: {} }] },
        { type: "AAAA", status: "NODATA", records: [] },
      ],
    });
    const r = await run("domain-ip-lookup", {}, "https://a.test/x");
    expect(r.ipv4).toEqual(["1.2.3.4"]);
    expect(r.ipv6).toEqual([]);
    await expect(run("domain-dns-lookup", { types: "BOGUS" }, "a.test")).rejects.toThrow();
    scan.scanDns.mockResolvedValue({
      name: "8.8.8.8",
      totalMs: 5,
      results: [{ type: "PTR", status: "OK", records: [{ name: "x", ttl: 1, data: "dns.google", fields: {} }] }],
    });
    expect((await run("reverse-dns-lookup", {}, "8.8.8.8")).names).toEqual(["dns.google"]);
    expect(scan.scanDns.mock.calls[1][0]).toEqual({ name: "8.8.8.8", types: ["PTR"] });
    await expect(run("reverse-dns-lookup", {}, "example.com")).rejects.toThrow();
  });

  it("rdap: not found is a hint, expiry bands, IPs and URLs with ports are handled", async () => {
    const base = {
      outcome: "OK",
      status: "REGISTERED",
      domain: "example.com",
      unicodeName: null,
      registrar: "Registrar",
      statuses: ["clientTransferProhibited"],
      created: "1995-08-14T00:00:00Z",
      updated: null,
      expires: new Date(Date.now() + 10 * 86_400_000).toISOString(),
      nameServers: ["a.iana-servers.net"],
      dnssec: true,
      note: null,
      source: "rdap.org",
      redirects: 0,
      totalMs: 100,
    };
    post.mockResolvedValue({ data: { data: base } });
    const exp = await run("domain-expiration-checker", {}, "example.com");
    expect(exp.band).toBe("under 30 days");
    expect(post.mock.calls[0][1]).toEqual({ domain: "example.com" });
    const reg = await run("domain-registration-information-checker", {}, "https://example.com:8443/x");
    expect(post.mock.calls[1][1]).toEqual({ domain: "example.com" });
    expect(reg.statusMeaning[0].meaning).toContain("transfers");
    post.mockResolvedValue({
      data: {
        data: {
          ...base,
          outcome: "NOT_FOUND",
          status: "NOT_FOUND",
          expires: null,
          note: "Not found in RDAP (likely unregistered; not a guarantee).",
        },
      },
    });
    const av = await run("domain-availability-checker", {}, "free-name.test");
    expect(av.verdict).toContain("hint, not a guarantee");
    expect(av.hint).toContain("not a guarantee");
    expect(av.outcomeText).toContain("not a guarantee");
    await expect(run("domain-rdap-lookup", {}, "8.8.8.8")).rejects.toThrow();
  });
});

describe("known scanner responses", () => {
  const start = "https://example.net/start";
  const end = "https://example.org/docs?utm_source=letter&edition=2";
  const redirected = (code: number, from = start, to = end) =>
    http({
      finalUrl: to,
      redirectCount: 1,
      hops: [hop(0, from, code, to), hop(1, to, 200)],
    });

  it.each([
    ["url-redirect-checker", 301, { redirects: 1, finalUrl: end, finalStatus: 200 }],
    ["url-final-destination-checker", 302, { finalUrl: end, redirects: 1 }],
    ["http-status-code-checker", 303, { firstStatus: 303, finalStatus: 200 }],
    ["permanent-redirect-checker", 308, { pass: true, redirects: 1 }],
    ["temporary-redirect-checker", 307, { pass: true, redirects: 1 }],
    ["short-url-expander", 302, { shortUrl: start, destination: end, destinationStatus: 200 }],
    [
      "short-url-destination-inspector",
      307,
      { host: "example.org", path: "/docs", trackingParameters: ["utm_source"], parameters: ["utm_source", "edition"] },
    ],
    ["short-url-redirect-analyzer", 308, { finalUrl: end, redirects: 1, permanentOnly: true, temporaryOnly: false }],
  ] as const)("%s computes the report for HTTP %i", async (slug, code, expected) => {
    const from = `${start}-${code}-${slug}`;
    scan.scanHttp.mockResolvedValue(redirected(code, from, end));
    const output = { ...expected, ...("shortUrl" in expected ? { shortUrl: from } : {}) };
    expect(await run(slug, {}, from)).toMatchObject(output);
    expect(scan.scanHttp.mock.calls[0][0].url).toBe(from);
  });

  it("url-availability-checker requires a successful final response", async () => {
    scan.scanHttp.mockResolvedValue(redirected(301));
    expect(await run("url-availability-checker", {}, start)).toMatchObject({ available: true, redirects: 1, finalUrl: end });
    scan.scanHttp.mockResolvedValue(http({ status: 302, finalUrl: start, hops: [hop(0, start, 302)] }));
    expect(await run("url-availability-checker", {}, start)).toMatchObject({ available: false, redirects: 0 });
    scan.scanHttp.mockResolvedValue(http({ status: 103, finalUrl: start, hops: [hop(0, start, 103)] }));
    expect((await run("url-availability-checker", {}, start)).available).toBe(false);
  });

  it.each([
    ["www-redirect-checker", "https://example.net/start", "https://www.example.net/start", "https://www.example.org/start"],
    ["non-www-redirect-checker", "https://www.example.org/start", "https://example.org/start", "https://example.net/start"],
  ] as const)("%s recognizes the matching host in either direction", async (slug, source, canonical, unrelated) => {
    scan.scanHttp.mockResolvedValue(redirected(301, source, canonical));
    expect(await run(slug, {}, source)).toMatchObject({ pass: true, finalHost: new URL(canonical).hostname });
    scan.scanHttp.mockResolvedValue(redirected(301, source, unrelated));
    expect(await run(slug, {}, source)).toMatchObject({ pass: false, finalHost: new URL(unrelated).hostname });
  });

  it("url-response-size-checker treats an absent size as unknown and identity as uncompressed", async () => {
    scan.scanHttp.mockResolvedValue(http({ contentLength: null, contentEncoding: "Identity", bodyBytes: 5 }));
    expect(await run("url-response-size-checker", {}, "https://example.net/size")).toMatchObject({
      contentLength: null,
      sizeKnown: false,
      compressed: false,
      bytesRead: 5,
    });
  });

  it("http-response-header-checker filters case-insensitively and hides cookie values", async () => {
    scan.scanHttp.mockResolvedValue(
      http({
        headers: [
          { name: "Set-Cookie", value: "sid=test-value" },
          { name: "Cache-Control", value: "no-cache" },
        ],
      }),
    );
    expect(await run("http-response-header-checker", { filter: "COOKIE" }, "https://example.net/headers")).toMatchObject({
      headerCount: 2,
      shown: 1,
      headers: ["Set-Cookie: (value hidden)"],
    });
  });

  it("url-cors-header-checker recognizes Origin in a comma-separated Vary header", async () => {
    scan.scanHttp.mockResolvedValue(
      http({
        headers: [
          { name: "Access-Control-Allow-Origin", value: "https://example.org" },
          { name: "Vary", value: "Accept-Encoding, origin" },
        ],
      }),
    );
    expect(await run("url-cors-header-checker", {}, "https://example.net/cors")).toMatchObject({ issues: [] });
  });
});
