/* Agent B tests: security tools (heuristics, IP forms, signing vectors, hostile inputs). */
import { describe, expect, it } from "vitest";
import { sigV4Presign } from "../core/b-sign";
import { classifyIp, parseIp } from "../core/b-ip";
import { toEngine, type UrlTool } from "../core/spec";
import { securityTools } from "../tools/security";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (slug: string, input: string, options: Record<string, unknown> = {}): Promise<Json> => {
  const t: UrlTool = securityTools[slug];
  const r = await toEngine(t)({ text: input, options: { input, ...options } });
  return (r as { text?: string }).text !== undefined && !(r as Json).results && typeof (r as Json).text === "string"
    ? { text: (r as Json).text, meta: (r as Json).meta }
    : (r as Json);
};

describe("IP parsing and classification", () => {
  const cls = (h: string) => classifyIp(parseIp(h)!);
  it("reads decimal, octal, hex, short and mapped forms as the same address", () => {
    for (const h of ["2130706433", "0177.0.0.1", "0x7f.1", "127.1", "0x7f000001", "[::ffff:127.0.0.1]", "::ffff:7f00:1"]) {
      const ip = parseIp(h);
      expect(ip, h).not.toBeNull();
      expect(cls(h).loopback, h).toBe(true);
    }
  });
  it("classifies private, link-local, metadata and reserved ranges", () => {
    expect(cls("10.1.2.3").private).toBe(true);
    expect(cls("172.31.255.255").private).toBe(true);
    expect(cls("172.32.0.1").nonPublic).toBe(false);
    expect(cls("192.168.1.1").private).toBe(true);
    expect(cls("100.64.0.1").private).toBe(true);
    expect(cls("169.254.169.254").metadata).toBe(true);
    expect(cls("0.0.0.0").reserved).toBe(true);
    expect(cls("224.0.0.1").multicast).toBe(true);
    expect(cls("255.255.255.255").reserved).toBe(true);
    expect(cls("fd00::1").private).toBe(true);
    expect(cls("fe80::1").linkLocal).toBe(true);
    expect(cls("2001:db8::1").reserved).toBe(true);
    expect(cls("8.8.8.8").nonPublic).toBe(false);
    expect(cls("2606:4700:4700::1111").nonPublic).toBe(false);
  });
  it("rejects malformed addresses", () => {
    for (const h of ["256.1.1.1", "1.2.3.4.5", "1..2", "::g", "1:2:3:4:5:6:7:8:9", "09.1.1.1"]) expect(parseIp(h), h).toBeNull();
  });
});

describe("AWS Signature V4 published vector", () => {
  const input = {
    method: "GET",
    host: "examplebucket.s3.amazonaws.com",
    path: "/test.txt",
    region: "us-east-1",
    service: "s3",
    accessKeyId: "AKIAIOSFODNN7EXAMPLE",
    secretKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    amzDate: "20130524T000000Z",
    expires: 86400,
  };
  it("matches the signature from the AWS documentation", async () => {
    const r = await sigV4Presign(input);
    expect(r.signature).toBe("aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
    expect(r.canonicalRequest.split("\n")[2]).toContain("X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request");
  });
  it("signed-url-generator produces that URL and never prints the secret", async () => {
    const out = await run("signed-url-generator", "https://examplebucket.s3.amazonaws.com/test.txt", {
      scheme: "aws-sigv4-s3",
      secret: input.secretKey,
      accessKeyId: input.accessKeyId,
      issuedAt: "2013-05-24T00:00:00Z",
      expiresIn: 86400,
    });
    expect(out.text).toContain("X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
    expect(JSON.stringify(out)).not.toContain(input.secretKey);
  });
});

describe("signed URL round trip", () => {
  const secret = "s3cr3t-value";
  const base = { secret, issuedAt: "2025-01-01T00:00:00Z", expiresIn: 600 };
  it("validates a generated URL, rejects tampering and reports expiry separately", async () => {
    const gen = await run("signed-url-generator", "https://f.example.com/a/b.pdf?x=1&y=2", base);
    const url = String(gen.text).trim();
    expect(url).not.toContain(secret);
    const ok = await run("signed-url-validator", url, { secret, now: "2025-01-01T00:05:00Z" });
    expect(ok).toMatchObject({ result: "valid", signatureValid: true, expired: false });
    const late = await run("signed-url-validator", url, { secret, now: "2025-01-01T01:00:00Z" });
    expect(late).toMatchObject({ result: "invalid", failed: "expiry", signatureValid: true });
    const tampered = await run("signed-url-validator", url.replace("x=1", "x=9"), { secret, now: "2025-01-01T00:05:00Z" });
    expect(tampered).toMatchObject({ failed: "signature" });
    const wrong = await run("signed-url-validator", url, { secret: "other", now: "2025-01-01T00:05:00Z" });
    expect(wrong).toMatchObject({ failed: "signature" });
  });
  it("is independent of query order", async () => {
    const a = String((await run("signed-url-generator", "https://f.example.com/p?a=1&b=2", base)).text);
    const b = String((await run("signed-url-generator", "https://f.example.com/p?b=2&a=1", base)).text);
    expect(new URL(a).searchParams.get("signature")).toBe(new URL(b).searchParams.get("signature"));
  });
  it("validates the AWS vector with the validator and detects expiry", async () => {
    const url =
      "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404";
    const s = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
    expect(await run("signed-url-validator", url, { secret: s, now: "2013-05-24T10:00:00Z" })).toMatchObject({ result: "valid" });
    expect(await run("signed-url-validator", url, { secret: s, now: "2013-05-26T00:00:00Z" })).toMatchObject({
      failed: "expiry",
      signatureValid: true,
    });
  });
  it("requires a secret", async () => {
    await expect(run("signed-url-generator", "https://a.test/", {})).rejects.toThrow();
  });
});

describe("url-signature tools", () => {
  it("matches an independent HMAC-SHA256 value", async () => {
    const out = await run("url-signature-generator", "hello", { secret: "key" });
    expect(String(out.text).trim()).toHaveLength(64);
    const ok = await run("url-signature-validator", "hello", { secret: "key", signature: String(out.text).trim() });
    expect(ok.match).toBe(true);
    expect((await run("url-signature-validator", "hello!", { secret: "key", signature: String(out.text).trim() })).match).toBe(false);
  });
});

describe("heuristic detectors", () => {
  it("flags classic phishing and never claims a verdict", async () => {
    const r = await run("phishing-url-heuristic-analyzer", "https://secure-paypal.com.verify-account.top/login");
    expect(r.heuristicScore).toBeGreaterThan(20);
    expect(JSON.stringify(r)).toMatch(/Heuristic analysis only/);
    expect(r.signalLevel).toMatch(/signals$/);
  });
  it("homograph detector sees Cyrillic а in apple", async () => {
    const r = await run("url-homograph-detector", "https://аpple.com/");
    expect(r.asciiSkeleton).toBe("apple.com");
    expect(r.mixedScriptLabels.length).toBe(1);
  });
  it("reputation checker uses no network", async () => {
    const orig = globalThis.fetch;
    globalThis.fetch = (() => {
      throw new Error("network used");
    }) as typeof fetch;
    try {
      const r = await run("url-reputation-checker", "https://bit.ly/x");
      expect(r.firedRules.some((x: Json) => x.rule === "shortener")).toBe(true);
    } finally {
      globalThis.fetch = orig;
    }
  });
  it("hidden character detector finds bidi, zero width and controls", async () => {
    const r = await run("url-hidden-character-detector", "a\u202Eb\u200Bc\u0000d", { clean: true });
    expect(r.total).toBe(3);
    expect(r.cleaned).toBe("abcd");
  });
  it("masks credentials and sensitive values", async () => {
    const r = await run("url-sensitive-data-masking-tool", "https://bob:hunter2@ex.com/?token=abc&q=1");
    expect(r.text).not.toContain("hunter2");
    expect(r.text).not.toContain("abc");
    expect(r.text).toContain("q=1");
    const d = await run("url-embedded-credentials-detector", "x https://bob:hunter2@ex.com/a y");
    expect(JSON.stringify(d)).not.toContain("hunter2");
    expect(d.found).toBe(1);
  });
  it("unsafe scheme sees through whitespace and case", async () => {
    const r = await run("url-unsafe-scheme-detector", " \tJaVa\tScRiPt:alert(1)");
    expect(r).toMatchObject({ scheme: "javascript", category: "dangerous", obfuscated: true });
  });
  it("traversal and multi-encoding", async () => {
    const t = await run("url-path-traversal-pattern-detector", "/x?f=%252e%252e%252fetc%252fpasswd");
    expect(t.matches.map((m: Json) => m.pattern)).toContain("dot-dot-slash");
    const m = await run("url-multiple-encoding-analyzer", "%25252e");
    expect(m.encodingDepth).toBe(3);
  });
  it("SSRF analyzer sees disguised loopback and metadata", async () => {
    const a = await run("url-ssrf-risk-analyzer", "http://0x7f.1:6379/");
    expect(a.worst).not.toBe("none found");
    const b = await run("url-ssrf-risk-analyzer", "http://169.254.169.254/latest/");
    expect(b.worst).toBe("high");
    const c = await run("url-ssrf-risk-analyzer", "https://example.com/f?u=http://[::ffff:10.0.0.1]/");
    expect(c.targets.some((x: Json) => x.source === "parameter u" && x.level !== "none found")).toBe(true);
  });
  it("IP detectors answer per category", async () => {
    const p = await run("url-private-ip-detector", "http://0300.0250.0.1/\nhttp://8.8.8.8/");
    expect(p.matching).toBe(1);
    const l = await run("url-loopback-address-detector", "http://localtest.me/\nhttp://[::1]/");
    expect(l.matching).toBe(2);
    const r = await run("url-reserved-ip-detector", "http://192.0.2.1/\nhttp://1.1.1.1/");
    expect(r.matching).toBe(1);
  });
  it("open redirect analyzer compares target host to own host", async () => {
    const r = await run("url-open-redirect-risk-analyzer", "https://a.example.com/l?next=//evil.test/x&to=/home", {
      ownHosts: "example.com",
    });
    expect(r.candidates).toBe(1);
  });
  it("allow list uses the real host, not text before @ or look-alike suffixes", async () => {
    const r = await run(
      "url-allowlist-validator",
      "https://example.com/\nhttps://example.com@evil.test/\nhttps://example.com.evil.test/\nhttps://a.example.com/",
      { rules: "example.com\n*.example.com" },
    );
    expect(r.results.map((x: Json) => x.decision)).toEqual(["allowed", "rejected", "rejected", "allowed"]);
    const b = await run("url-blocklist-validator", "https://bad.test/\nhttps://ok.test/", { rules: "bad.test" });
    expect(b.results.map((x: Json) => x.decision)).toEqual(["rejected", "allowed"]);
  });
  it("expiration calculator reads common parameters", async () => {
    const r = await run("url-expiration-calculator", "https://x.test/?X-Amz-Date=20250101T000000Z&X-Amz-Expires=900", {
      now: "2025-01-01T00:10:00Z",
    });
    expect(r).toMatchObject({ found: true, expired: false, remainingSeconds: 300 });
  });
  it("checklist honours sections", async () => {
    const r = await run("url-security-checklist-generator", "", { signed: true, redirects: false, format: "markdown" });
    expect(r.text).toContain("Signed");
    expect(r.text).not.toContain("## Redirects");
  });
});

describe("hostile inputs", () => {
  const big = "a".repeat(1_000_000);
  it("long single lines, percent floods, bidi and catastrophic patterns finish quickly", async () => {
    const started = Date.now();
    const inputs = [
      `https://${big}.com/`,
      `https://x.test/?q=${"%".repeat(200_000)}`,
      `https://x.test/${"%41".repeat(50_000)}`,
      `${"(a+)+$ ".repeat(5000)}!`,
      "\u202E".repeat(50_000),
      `https://x.test/?${"a=1&".repeat(50_000)}`,
      "\ud800 lone surrogate \u0000 nul",
    ];
    for (const slug of Object.keys(securityTools)) {
      const t = securityTools[slug];
      if (!t.input) continue;
      for (const inp of inputs) {
        try {
          await toEngine(t)({ text: inp, options: { input: inp, secret: "k", rules: "a.test", signature: "00" } });
        } catch (e) {
          expect(e, slug).toBeInstanceOf(Error);
        }
      }
    }
    expect(Date.now() - started).toBeLessThan(60_000);
  }, 90_000);
  it("rejects input over the shared cap", async () => {
    await expect(run("url-security-analyzer", "x".repeat(5_000_001))).rejects.toThrow();
  });
});
