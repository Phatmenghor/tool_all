import { afterEach, describe, expect, it, vi } from "vitest";
import { parse as parseYaml } from "yaml";
import forge from "node-forge";
import { SECURITY_TOOLS } from "../tools/security";
import { OWASP_2023 } from "../tools/security-2";
import { expectToolsComplete, runSample } from "./helpers";
import { hmacBytes, toHex, utf8 } from "../core/authlib";
import { analyzeCors, detect, luhn, parseHeaderBlock } from "../core/seclib";

const SLUGS = [
  "api-security-header-checker",
  "api-authentication-configuration-checker",
  "api-authorization-configuration-checker",
  "api-cors-configuration-generator",
  "api-cors-tester",
  "api-cors-preflight-tester",
  "api-rate-limit-configuration-generator",
  "api-rate-limit-header-inspector",
  "api-rate-limit-calculator",
  "api-rate-limit-simulator",
  "api-security-configuration-analyzer",
  "api-sensitive-header-detector",
  "api-sensitive-response-detector",
  "api-secret-masking-tool",
  "api-tls-certificate-inspector",
  "api-https-configuration-checker",
  "api-request-signing-tester",
  "api-signature-verification-tester",
  "api-timestamp-validation-tester",
  "api-replay-protection-configuration-generator",
  "api-input-validation-tester",
  "api-error-information-disclosure-checker",
  "api-security-checklist-generator",
  "owasp-api-security-checklist",
  "api-gateway-security-configuration-generator",
];
const run = async (slug: string, input = "", options: Record<string, unknown> = {}): Promise<string> =>
  (await runSample(SECURITY_TOOLS[slug], { input, options })).text;
const runErr = async (slug: string, input = "", options: Record<string, unknown> = {}): Promise<string> => {
  try {
    await run(slug, input, options);
  } catch (e) {
    return (e as Error).message;
  }
  return "";
};
afterEach(() => vi.unstubAllGlobals());

describe("security tools", () => {
  it("are complete and sensitive", async () => {
    await expectToolsComplete(SECURITY_TOOLS, SLUGS);
    for (const s of SLUGS) expect(SECURITY_TOOLS[s].sensitive, s).toBe(true);
  });

  it("security headers: good vs bad", async () => {
    const good = await run(
      "api-security-header-checker",
      "Strict-Transport-Security: max-age=63072000; includeSubDomains\nX-Content-Type-Options: nosniff\nCache-Control: no-store\nContent-Security-Policy: default-src 'none'; frame-ancestors 'none'\nReferrer-Policy: no-referrer\nPermissions-Policy: camera=()",
    );
    expect(good).toContain("grade A");
    const bad = await run("api-security-header-checker", "Server: nginx/1.18.0\nCache-Control: public, max-age=60\nSet-Cookie: a=1", {
      kind: "html",
    });
    expect(bad).toContain("HSTS-MISSING");
    expect(bad).toContain("CACHE-PUBLIC");
    expect(bad).toContain("COOKIE-SECURE");
    expect(bad).toContain("BANNER");
    expect(bad).toContain("grade F");
    expect(await runErr("api-security-header-checker", "not a header")).toBeTruthy();
  });

  const OAS = (extra: string) => `openapi: 3.0.3\ninfo: {title: t, version: "1"}\n${extra}`;
  it("auth checker finds open writes, query keys, basic over http, undefined schemes", async () => {
    const t = await run(
      "api-authentication-configuration-checker",
      OAS(
        'servers: [{url: "http://api.example.com"}]\ncomponents: {securitySchemes: {k: {type: apiKey, in: query, name: key}, b: {type: http, scheme: basic}}}\npaths:\n  /a: {post: {responses: {"200": {description: ok}}}}\n  /b: {get: {security: [{zzz: []}], responses: {}}}',
      ),
    );
    expect(t).toContain("AUTH-KEY-QUERY");
    expect(t).toContain("AUTH-BASIC");
    expect(t).toContain("AUTH-HTTP-SERVER");
    expect(t).toContain("AUTH-OPEN-WRITE");
    expect(t).toContain("AUTH-UNDEFINED");
    expect(
      await run(
        "api-authentication-configuration-checker",
        OAS(
          'components: {securitySchemes: {b: {type: http, scheme: bearer, bearerFormat: JWT}}}\nsecurity: [{b: []}]\npaths:\n  /a: {get: {responses: {"200": {description: ok}}}}',
        ),
      ),
    ).toContain("AUTH-OK");
    expect(await runErr("api-authentication-configuration-checker", "foo: bar")).toContain("OpenAPI");
    expect(await runErr("api-authentication-configuration-checker", "a: [")).toContain("not valid");
  });
  it("authz checker", async () => {
    const t = await run(
      "api-authorization-configuration-checker",
      OAS(
        'components: {securitySchemes: {o: {type: oauth2, flows: {implicit: {authorizationUrl: "https://a/x", scopes: {r.read: r, unused: u}}}}}}\npaths:\n  /orders/{id}:\n    delete: {security: [{o: [r.read]}], responses: {"204": {description: ok}}}\n  /admin/x: {get: {security: [{o: []}], responses: {"200": {description: ok}}}}',
      ),
    );
    expect(t).toContain("AUTHZ-WRITE-WITH-READ");
    expect(t).toContain("AUTHZ-ADMIN");
    expect(t).toContain("AUTHZ-NO-403");
    expect(t).toContain("AUTHZ-UNUSED-SCOPE");
    expect(t).toContain("AUTHZ-OBJECT-ID");
  });

  it("CORS generator refuses wildcard with credentials and validates origins", async () => {
    expect(await runErr("api-cors-configuration-generator", "", { origins: "*", credentials: true })).toContain("Refused");
    expect(await runErr("api-cors-configuration-generator", "", { origins: "https://a.example.com/path" })).toContain("Invalid origin");
    expect(await runErr("api-cors-configuration-generator", "", { origins: "null" })).toContain("Invalid origin");
    expect(await runErr("api-cors-configuration-generator", "", { origins: 'https://a.test"; evil' })).toContain("Invalid origin");
    const all = await run("api-cors-configuration-generator", "", {
      origins: "https://a.example.com, https://b.example.com:8443",
      credentials: true,
    });
    expect(all).toContain('origin: ["https://a.example.com","https://b.example.com:8443"]');
    expect(all).toContain("setAllowCredentials(true)");
    expect(all).toContain("AllowCredentials()");
    expect(all).toContain("Access-Control-Allow-Credentials");
    expect(await run("api-cors-configuration-generator", "", { origins: "*", framework: "express" })).toContain("origin: true");
  });

  it("CORS analysis of pasted headers", () => {
    const base = {
      origin: "https://app.example.com",
      method: "PUT",
      requestHeaders: ["Authorization", "Content-Type"],
      credentials: false,
      preflight: true,
    };
    const ok = analyzeCors(
      parseHeaderBlock(
        "HTTP/1.1 204\nAccess-Control-Allow-Origin: https://app.example.com\nAccess-Control-Allow-Methods: GET, PUT\nAccess-Control-Allow-Headers: authorization, content-type\nVary: Origin\nAccess-Control-Max-Age: 600",
      ),
      base,
    );
    expect(ok.verdict).toBe("allowed");
    const star = analyzeCors(
      parseHeaderBlock("HTTP/1.1 200\nAccess-Control-Allow-Origin: *\nAccess-Control-Allow-Methods: *\nAccess-Control-Allow-Headers: *"),
      base,
    );
    expect(star.verdict).toBe("blocked");
    expect(star.reasons.join(" ")).toContain("Authorization");
    const cred = analyzeCors(parseHeaderBlock("HTTP/1.1 200\nAccess-Control-Allow-Origin: *"), {
      ...base,
      credentials: true,
      preflight: false,
    });
    expect(cred.reasons.join(" ")).toContain("credentialed");
    expect(analyzeCors(parseHeaderBlock("HTTP/1.1 403\nAccess-Control-Allow-Origin: https://other"), base).reasons.length).toBeGreaterThan(
      1,
    );
  });
  it("CORS tester and preflight tester: dry run and fake fetch", async () => {
    const t = await run(
      "api-cors-preflight-tester",
      "HTTP/1.1 200\nAccess-Control-Allow-Origin: https://app.example.com\nAccess-Control-Allow-Methods: GET",
      { dryRun: true },
    );
    expect(t).toContain("BLOCKED");
    expect(t).toContain("curl -i -X OPTIONS");
    expect(t).toContain("Nothing was sent");
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 200 }));
    expect(await run("api-cors-tester", "", { dryRun: false, method: "GET", requestHeaders: "" })).toContain("PASSED");
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    const f = await run("api-cors-tester", "", { dryRun: false });
    expect(f).toContain("FAILED");
    expect(f).toContain("CORS");
    expect(await runErr("api-cors-tester", "", { origin: "not an origin", dryRun: true })).toContain("origin");
  });

  it("rate limit config generator", async () => {
    const t = await run("api-rate-limit-configuration-generator", "", { requests: 1000, per: "hour", target: "nginx" });
    expect(t).toContain("rate=17r/m");
    expect(t).toContain("converted");
    expect(await run("api-rate-limit-configuration-generator", "", { target: "express", requests: 10, per: "second", burst: 5 })).toContain(
      "limit: 15",
    );
    expect(await run("api-rate-limit-configuration-generator", "", { target: "spring" })).toContain("capacity(120)");
  });
  it("rate limit header inspector", async () => {
    const t = await run(
      "api-rate-limit-header-inspector",
      "HTTP/1.1 429\nRetry-After: 30\nX-RateLimit-Limit: 100\nX-RateLimit-Remaining: 0\nX-RateLimit-Reset: 1700000030",
      { now: "1700000000" },
    );
    expect(t).toContain("wait 30s");
    expect(t).toContain("used: 100 (100%)");
    expect(t).toContain("in 30s");
    expect(
      await run("api-rate-limit-header-inspector", "RateLimit-Policy: 100;w=60\nRateLimit: limit=100, remaining=12, reset=45"),
    ).toContain("per 1m (policy)");
    expect(await run("api-rate-limit-header-inspector", "Content-Type: x")).toContain("No rate-limit headers");
    expect(await run("api-rate-limit-header-inspector", "HTTP/1.1 429\nContent-Type: x")).toContain("without Retry-After");
  });
  it("rate limit calculator", async () => {
    const t = await run("api-rate-limit-calculator", "", { requests: 60, per: "minute", burst: 0, clients: 2, observedRps: 2 });
    expect(t).toContain("1.0000 req/s");
    expect(t).toContain("1000.0 ms");
    expect(t).toContain("EXCEEDS");
    expect(t).toContain("120 requests inside");
  });
  it("rate limit simulator: algorithms behave as defined", async () => {
    const times = "0 100 200 300 1000 1100";
    const fixed = await run("api-rate-limit-simulator", times, { algorithm: "fixed-window", limit: 2, windowMs: 1000 });
    expect(fixed).toContain("allowed 4, denied 2");
    const slid = await run("api-rate-limit-simulator", "0 500 900 1100 1600", {
      algorithm: "sliding-window-log",
      limit: 2,
      windowMs: 1000,
    });
    expect(slid).toContain("allowed 4, denied 1");
    const tb = await run("api-rate-limit-simulator", "0 0 0 0 0 0 1000", { algorithm: "token-bucket", limit: 3, windowMs: 1000 });
    expect(tb).toContain("allowed 4, denied 3");
    expect(await run("api-rate-limit-simulator", "0 0 0", { algorithm: "leaky-bucket", limit: 2, windowMs: 1000 })).toContain(
      "allowed 2, denied 1",
    );
    expect(await run("api-rate-limit-simulator", "", { pattern: "random", seed: 3 })).toBe(
      await run("api-rate-limit-simulator", "", { pattern: "random", seed: 3 }),
    );
    expect(
      await run("api-rate-limit-simulator", "0 500 900 1100", { algorithm: "sliding-window-counter", limit: 2, windowMs: 1000 }),
    ).toContain("weighted estimate");
    expect(await runErr("api-rate-limit-simulator", "a b")).toContain("non-negative");
  });

  it("configuration analyzer reports lines and masks secrets", async () => {
    const t = await run(
      "api-security-configuration-analyzer",
      "a: 1\nssl_protocols TLSv1 TLSv1.2;\nspring.security.csrf.enabled=false\nsecret=changeme\napi_key=AKIAIOSFODNN7EXAMPLE",
    );
    expect(t).toContain("CFG-OLD-TLS");
    expect(t).toContain("(line 2)");
    expect(t).toContain("CFG-WEAK-SECRET");
    expect(t).not.toContain("AKIAIOSFODNN7EXAMPLE");
    expect(await run("api-security-configuration-analyzer", "port: 8080\nname: x\nlimit_req zone=a;\nlog: info")).toContain("CFG-OK");
  });
  it("sensitive header detector masks values", async () => {
    const t = await run(
      "api-sensitive-header-detector",
      "Authorization: Bearer abcdefghijklmnopqrstuvwxyz\nCookie: sid=abcdef123456; theme=dark\nAccept: */*",
    );
    expect(t).toContain("Authorization: credential");
    expect(t).not.toContain("abcdefghijklmnopqrstuvwxyz");
    expect(t).not.toContain("abcdef123456");
    expect(t).toContain("Accept: */*");
  });

  it("sensitive response detector: Luhn, JWT, AWS, keys", async () => {
    expect(luhn("4111111111111111")).toBe(true);
    expect(luhn("4111111111111112")).toBe(false);
    const t = await run(
      "api-sensitive-response-detector",
      '{"card":"4111 1111 1111 1111","other":"4111 1111 1111 1112","k":"AKIAIOSFODNN7EXAMPLE","e":"a.b@example.com","password":"x1"}',
    );
    expect(t).toContain("Payment card");
    expect(t).toContain("AWS access key");
    expect(t).toContain("E-mail");
    expect(t).toContain("password (string)");
    expect(t.match(/Payment card number/g)?.length).toBe(2);
    expect(t).not.toContain("4111 1111 1111 1111");
    expect(detect("-----BEGIN PRIVATE KEY-----\nabc").some((h) => h.id === "private-key")).toBe(true);
    expect(await run("api-sensitive-response-detector", "hello world")).toContain("nothing found");
  });
  it("secret masking removes the originals", async () => {
    const input =
      "Authorization: Bearer abcdefghijklmnop1234567890\npassword=hunter2hunter2\nuser jane@example.com card 4111111111111111 key AKIAIOSFODNN7EXAMPLE";
    for (const mode of ["partial", "full", "placeholder"]) {
      const t = await run("api-secret-masking-tool", input, { mode });
      for (const s of ["abcdefghijklmnop1234567890", "hunter2hunter2", "jane@example.com", "4111111111111111", "AKIAIOSFODNN7EXAMPLE"])
        expect(t, `${mode} ${s}`).not.toContain(s);
    }
    expect(await run("api-secret-masking-tool", input, { mode: "placeholder" })).toContain("<BEARER>");
    expect(await run("api-secret-masking-tool", "just text")).toBe("just text");
    expect(await run("api-secret-masking-tool", "a@b.example", { maskEmails: false })).toBe("a@b.example");
  });

  it("TLS inspector parses a generated certificate", async () => {
    const keys = forge.pki.rsa.generateKeyPair(1024);
    const c = forge.pki.createCertificate();
    c.publicKey = keys.publicKey;
    c.serialNumber = "05";
    c.validity.notBefore = new Date("2025-01-01T00:00:00Z");
    c.validity.notAfter = new Date("2025-03-01T00:00:00Z");
    c.setSubject([{ name: "commonName", value: "svc.example.org" }]);
    c.setIssuer([{ name: "commonName", value: "svc.example.org" }]);
    c.setExtensions([
      {
        name: "subjectAltName",
        altNames: [
          { type: 2, value: "svc.example.org" },
          { type: 2, value: "*.api.example.org" },
        ],
      },
    ]);
    c.sign(keys.privateKey, forge.md.sha256.create());
    const pem = forge.pki.certificateToPem(c);
    const t = await run("api-tls-certificate-inspector", pem, { host: "x.api.example.org", now: "2025-02-01T00:00:00Z" });
    expect(t).toContain("DNS:svc.example.org");
    expect(t).toContain("(28 days left)");
    expect(t).toContain("OK: x.api.example.org matches *.api.example.org");
    expect(t).toContain("Self-signed");
    expect(t).toContain("RSA key shorter than 2048");
    expect(t).toContain("openssl s_client");
    expect(
      (await run("api-tls-certificate-inspector", pem, { host: "a.b.api.example.org", now: "2025-02-01T00:00:00Z" })).includes(
        "HOST MISMATCH",
      ),
    ).toBe(true);
    expect(await runErr("api-tls-certificate-inspector", "-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----")).toContain(
      "private key",
    );
    expect(await runErr("api-tls-certificate-inspector", "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----")).toBeTruthy();
  });

  it("HTTPS checker", async () => {
    const t = await run(
      "api-https-configuration-checker",
      "http://a.example/\nHTTP/1.1 200 OK\n---\nhttps://a.example/\nHTTP/1.1 200 OK\nStrict-Transport-Security: max-age=300\nSet-Cookie: s=1",
      {
        html: '<script src="http://x.example/a.js"></script><img src="http://x.example/i.png"><a href="http://n.example/">n</a><div style="background:url(http://c.example/b.png)"></div>',
      },
    );
    expect(t).toContain("HTTPS-HTTP-SERVES");
    expect(t).toContain("HSTS-SHORT");
    expect(t).toContain("COOKIE-SECURE");
    expect(t).toContain("1 ACTIVE mixed-content");
    expect(t).toContain("2 passive");
    expect(t).not.toContain("n.example");
    expect(
      await run(
        "api-https-configuration-checker",
        "http://a.example/\nHTTP/1.1 301 Moved\nLocation: https://a.example/\n---\nhttps://a.example/\nHTTP/1.1 200\nStrict-Transport-Security: max-age=63072000; includeSubDomains; preload",
      ),
    ).toContain("grade A");
    expect(await runErr("api-https-configuration-checker", "GET nothing\nHTTP/1.1 200")).toContain("requested URL");
  });

  it("signing tester finds the mistake that explains a signature", async () => {
    const opts = {
      secret: "s3",
      url: "https://a.test/p?b=2&a=1",
      method: "POST",
      body: "{}",
      timestamp: "1",
      nonce: "n",
      preset: "method-path-query-timestamp-nonce-bodyhash",
    };
    const canon = `POST\n/p\na=1&b=2\n1\nn\n44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a`;
    const good = toHex(hmacBytes("sha256", utf8("s3"), utf8(canon)));
    expect(await run("api-request-signing-tester", "", { ...opts, signature: good })).toContain("MATCH");
    const crlf = toHex(hmacBytes("sha256", utf8("s3"), utf8(canon.replace(/\n/g, "\r\n"))));
    expect(await run("api-request-signing-tester", "", { ...opts, signature: crlf })).toContain("CRLF line endings");
    const sha512 = toHex(hmacBytes("sha512", utf8("s3"), utf8(canon)));
    expect(await run("api-request-signing-tester", "", { ...opts, signature: sha512 })).toContain("HMAC-sha512 / hex");
    expect(await run("api-request-signing-tester", "", { ...opts, signature: "00".repeat(32) })).toContain("No common variation");
  });
  it("signature verification: GitHub documented vector, Stripe, Slack, tampering", async () => {
    const gh = await run("api-signature-verification-tester", "Hello, World!", {
      mode: "github-webhook",
      secret: "It's a Secret to Everybody",
      signature: "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17",
    });
    expect(gh).toContain("VALID");
    expect(
      await run("api-signature-verification-tester", "Hello, World?", {
        mode: "github-webhook",
        secret: "It's a Secret to Everybody",
        signature: "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17",
      }),
    ).toContain("INVALID");
    const body = '{"id":"evt"}';
    const sig = toHex(hmacBytes("sha256", utf8("whsec"), utf8(`1700000000.${body}`)));
    expect(
      await run("api-signature-verification-tester", body, {
        mode: "stripe-webhook",
        secret: "whsec",
        signature: `t=1700000000,v1=${sig}`,
        now: "1700000100",
      }),
    ).toContain("VALID");
    expect(
      await run("api-signature-verification-tester", body, {
        mode: "stripe-webhook",
        secret: "whsec",
        signature: `t=1700000000,v1=${sig}`,
        now: "1700009999",
      }),
    ).toContain("outside the tolerance");
    const slack = toHex(hmacBytes("sha256", utf8("sec"), utf8(`v0:1700000000:${body}`)));
    expect(
      await run("api-signature-verification-tester", body, {
        mode: "slack-request",
        secret: "sec",
        signature: `v0=${slack}`,
        timestamp: "1700000000",
        now: "1700000010",
      }),
    ).toContain("VALID");
    expect(
      await run("api-signature-verification-tester", body, {
        mode: "generic-hmac",
        secret: "k",
        signature: Buffer.from(hmacBytes("sha256", utf8("k"), utf8(body))).toString("base64"),
        encoding: "base64",
      }),
    ).toContain("VALID");
    expect(await runErr("api-signature-verification-tester", body, { mode: "stripe-webhook", secret: "x", signature: "v1=ab" })).toContain(
      "t=",
    );
  });
  it("timestamp validation", async () => {
    const t = await run("api-timestamp-validation-tester", "1700000000\n1699999000\n1700000200\n1700000000000\nbogus", {
      now: "1700000100",
      windowSec: 300,
      futureSkewSec: 30,
    });
    expect(t).toContain("ACCEPT  1700000000 -> 2023-11-14T22:13:20.000Z read as seconds");
    expect(t).toContain("too old by 13m 20s");
    expect(t).toContain("in the future");
    expect(t).toContain("read as milliseconds");
    expect(t).toContain("not a recognisable timestamp");
  });
  it("replay protection config", async () => {
    const t = await run("api-replay-protection-configuration-generator", "", { windowSec: 120, skewSec: 10, nonceHeader: "X-N" });
    expect(t).toContain("NX: true, EX: 130");
    expect(t).toContain("Idempotency-Key");
    expect(await run("api-replay-protection-configuration-generator", "", { language: "spring", mode: "nonce" })).toContain("setIfAbsent");
    expect(await runErr("api-replay-protection-configuration-generator", "", { nonceHeader: "X N;" })).toContain("Invalid header");
  });
  it("input validation corpus", async () => {
    const t = await run("api-input-validation-tester", "", { fieldType: "url", length: 10 });
    expect(t).toContain("[ssrf-url]");
    expect(t).toContain("[sql-injection]");
    expect(t).toContain('"\\u0000'.slice(0, 2));
    const j = JSON.parse(
      await run("api-input-validation-tester", '{"maxLength":20,"minimum":0}', { fieldType: "integer", format: "json", length: 30 }),
    );
    expect(j.payloads.length).toBeGreaterThan(40);
    expect(j.accepted).toBeGreaterThanOrEqual(0);
    const r = await run("api-input-validation-tester", '{"maxLength":100}', { fieldType: "string" });
    expect(r).toContain("PASSES");
    expect(r).toContain("hostile values pass your rules");
    expect(await runErr("api-input-validation-tester", "[1]")).toContain("not a JSON object");
    const big = await run("api-input-validation-tester", "", { length: 100000 });
    expect(big.length).toBeLessThan(2_000_000);
  });
  it("error disclosure", async () => {
    const t = await run(
      "api-error-information-disclosure-checker",
      'Server: Apache/2.4.41\n\n{"stack":"at com.x.Y.z(Y.java:42)","sql":"ORA-00942: table or view does not exist","path":"/var/www/app/x.php","db":"postgres://u:p@10.0.0.5/db"}',
    );
    for (const id of ["JAVA-STACK", "SQL-ERROR", "FILE-PATH", "INTERNAL-IP", "CONNECTION-STRING", "BANNER", "VERBOSE-JSON"])
      expect(t, id).toContain(id);
    expect(await run("api-error-information-disclosure-checker", '{"error":"not_found","requestId":"x"}')).toContain("NO-LEAK");
    expect((await run("api-error-information-disclosure-checker", "a".repeat(500000))).length).toBeGreaterThan(0);
  });
  it("checklists", async () => {
    const t = await run("api-security-checklist-generator", "", { uploads: true, payments: true });
    expect(t).toContain("- [ ] Uploads");
    expect(t).toContain("Idempotency keys");
    expect(await run("api-security-checklist-generator", "", { auth: false, uploads: false })).not.toContain("Uploads:");
    expect(OWASP_2023.map((r) => `${r.id} ${r.title}`)).toEqual([
      "API1:2023 Broken Object Level Authorization",
      "API2:2023 Broken Authentication",
      "API3:2023 Broken Object Property Level Authorization",
      "API4:2023 Unrestricted Resource Consumption",
      "API5:2023 Broken Function Level Authorization",
      "API6:2023 Unrestricted Access to Sensitive Business Flows",
      "API7:2023 Server Side Request Forgery",
      "API8:2023 Security Misconfiguration",
      "API9:2023 Improper Inventory Management",
      "API10:2023 Unsafe Consumption of APIs",
    ]);
    expect((await run("owasp-api-security-checklist")).match(/^## API\d+:2023/gm)?.length).toBe(10);
    expect(
      JSON.parse(await run("owasp-api-security-checklist", "", { risk: "API7", format: "json" })).map((r: { id: string }) => r.id),
    ).toEqual(["API7:2023"]);
    expect(JSON.parse(await run("owasp-api-security-checklist", "", { risk: "API1", format: "json" })).length).toBe(1);
  });
  it("gateway configs parse as YAML and reject bad values", async () => {
    for (const gateway of ["kong", "apisix", "traefik", "spring-cloud-gateway"]) {
      const t = await run("api-gateway-security-configuration-generator", "", {
        gateway,
        allowCidrs: "10.0.0.0/8",
        corsOrigins: "https://app.example.com",
      });
      const yaml = t
        .split("## Notes")[0]
        .replace(/^## .*\n/, "")
        .replace(/#END/, "");
      expect(() => parseYaml(yaml), gateway).not.toThrow();
      expect(t).toContain("10.0.0.0/8");
    }
    const n = await run("api-gateway-security-configuration-generator", "", { gateway: "nginx", jwt: false });
    expect(n).toContain("client_max_body_size 1m");
    expect(n).toContain("server_tokens off");
    expect(await runErr("api-gateway-security-configuration-generator", "", { host: "a b; evil" })).toContain("host");
    expect(await runErr("api-gateway-security-configuration-generator", "", { upstream: "ftp://x" })).toContain("upstream");
    expect(await runErr("api-gateway-security-configuration-generator", "", { allowCidrs: "1.2.3.4; rm" })).toContain("CIDR");
    expect(await runErr("api-gateway-security-configuration-generator", "", { corsOrigins: "*" })).toContain("origin");
  });
});
