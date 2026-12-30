import { afterEach, describe, expect, it, vi } from "vitest";
import { AUTH_TOOLS } from "../tools/auth";
import { expectToolsComplete, runSample } from "./helpers";
import { sigv4, msgSigBase, digestResponse, parseChallenge, hmacSign, renderCanonical } from "../core/signing";
import { oauth1Sign } from "../tools/auth";
import { b64, hmacBytes, utf8, toHex } from "../core/authlib";
import { pkceChallenge } from "../tools/auth-2";

const SLUGS = [
  "basic-authentication-generator",
  "basic-authentication-decoder",
  "bearer-token-generator",
  "bearer-token-header-builder",
  "api-key-generator",
  "api-key-header-builder",
  "api-key-authentication-tester",
  "jwt-authentication-tester",
  "oauth1-request-signer",
  "oauth2-request-builder",
  "oauth-authorization-url-generator",
  "oauth-access-token-request-builder",
  "oauth-refresh-token-request-builder",
  "oauth-client-credentials-request-builder",
  "oauth-pkce-generator",
  "oauth-scope-builder",
  "openid-connect-request-builder",
  "hmac-api-request-signer",
  "aws-signature-version-4-request-signer",
  "http-message-signature-generator",
  "digest-authentication-request-builder",
  "mutual-tls-configuration-generator",
  "api-authentication-flow-simulator",
  "api-authorization-configuration-generator",
  "api-token-expiration-checker",
];
const run = async (slug: string, input = "", options: Record<string, unknown> = {}): Promise<string> =>
  (await runSample(AUTH_TOOLS[slug], { input, options })).text;
const runErr = async (slug: string, input = "", options: Record<string, unknown> = {}): Promise<string> => {
  try {
    await run(slug, input, options);
  } catch (e) {
    return (e as Error).message;
  }
  return "";
};

afterEach(() => vi.unstubAllGlobals());

describe("auth tools", () => {
  it("are complete", async () => {
    await expectToolsComplete(AUTH_TOOLS, SLUGS);
    for (const s of SLUGS) expect(AUTH_TOOLS[s].sensitive, s).toBe(true);
  });

  it("basic: RFC 7617 vector, UTF-8, colon in password, colon in user rejected", async () => {
    expect(await run("basic-authentication-generator", "", { username: "Aladdin", password: "open sesame" })).toContain(
      "Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==",
    );
    const t = await run("basic-authentication-generator", "", { username: "test", password: "123£" });
    expect(t).toContain("Basic dGVzdDoxMjPCow==");
    expect(await run("basic-authentication-generator", "", { username: "a", password: "b:c" })).toContain(b64(utf8("a:b:c")));
    expect(await runErr("basic-authentication-generator", "", { username: "a:b", password: "x" })).toContain("colon");
    expect(await run("basic-authentication-generator", "", { username: "a", password: "b", redact: true })).not.toContain("YTpi");
  });
  it("basic decoder splits at the first colon and masks", async () => {
    const t = await run("basic-authentication-decoder", "Basic dXNlcjpwYTpzczp3b3Jk");
    expect(t).toContain("user: user");
    expect(t).not.toContain("pa:ss:word");
    expect(await run("basic-authentication-decoder", "dXNlcjpwYTpzczp3b3Jk", { reveal: true })).toContain("password: pa:ss:word");
    expect(await runErr("basic-authentication-decoder", "!!!")).toBeTruthy();
    expect(await runErr("basic-authentication-decoder", btoa("nocolon"))).toContain("colon");
  });
  it("bearer generator: entropy, uniqueness, formats", async () => {
    const a = await run("bearer-token-generator", "", { bytes: 32, count: 2 });
    const toks = a.split("\n").slice(1, 3);
    expect(toks[0]).not.toBe(toks[1]);
    expect(toks[0]).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).toContain("256 bits");
    expect(await run("bearer-token-generator", "", { format: "hex", bytes: 16 })).toMatch(/[0-9a-f]{32}/);
    expect(await runErr("bearer-token-generator", "", { prefix: "a b" })).toBeTruthy();
  });
  it("bearer header builder validates", async () => {
    expect(await run("bearer-token-header-builder", "Authorization: Bearer abc.def.ghi")).toContain("Authorization: Bearer abc.def.ghi");
    expect(await runErr("bearer-token-header-builder", "a b")).toContain("whitespace");
    expect(await run("bearer-token-header-builder", "abcdefghijklmnopqrstuvwxyz", { url: "http://x.test/", redact: true })).toContain(
      "Plain HTTP",
    );
  });
  it("api key generator and header builder", async () => {
    const k = await run("api-key-generator", "", { prefix: "sk_", bytes: 32 });
    expect(k).toMatch(/key:\s+sk_[A-Za-z0-9]{43}/);
    expect(k).toContain("sha256=");
    const q = await run("api-key-header-builder", "", { keyName: "api_key", keyValue: "k&1", placement: "query", url: "https://a.test/x" });
    expect(q).toContain("api_key=k%261");
    expect(q).toContain("Query placement leaks");
    expect(await run("api-key-header-builder", "", { keyValue: "abc", placement: "cookie" })).toContain("CSRF");
    expect(await runErr("api-key-header-builder", "", { keyName: "bad name", keyValue: "x" })).toBeTruthy();
  });
  it("api key tester with a fake fetch", async () => {
    const calls: Array<{ h: string | null }> = [];
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
      const h = new Headers(init.headers).get("x-api-key");
      calls.push({ h });
      return new Response("{}", { status: h ? 200 : 401 });
    });
    const t = await run("api-key-authentication-tester", "", { keyValue: "k1", dryRun: false });
    expect(t).toContain("PASS");
    expect(calls.map((c) => c.h)).toEqual(["k1", null]);
    expect(t).not.toContain("k1\n");
    const dry = await run("api-key-authentication-tester", "", { keyValue: "k1", dryRun: true });
    expect(dry).toContain("Nothing was sent");
  });
  it("jwt tester: HS256 vector, expiry, none, mismatch", async () => {
    const jwt =
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
    expect(await run("jwt-authentication-tester", jwt, { secret: "your-256-bit-secret", now: "1516239100", dryRun: true })).toContain(
      "Signature VALID",
    );
    expect(await run("jwt-authentication-tester", jwt, { secret: "wrong", dryRun: true })).toContain("Signature INVALID");
    const none = "eyJhbGciOiJub25lIn0.eyJleHAiOjF9.";
    const t = await run("jwt-authentication-tester", none, { now: "100", audience: "x", dryRun: true });
    expect(t).toContain("alg is none");
    expect(t).toContain("Expired");
    expect(t).toContain("aud mismatch");
    expect(await runErr("jwt-authentication-tester", "a.b")).toContain("three");
  });
  it("oauth1: Twitter documented vector", () => {
    const r = oauth1Sign({
      method: "POST",
      url: "https://api.twitter.com/1.1/statuses/update.json?include_entities=true",
      consumerKey: "xvz1evFS4wEEPTGEFPHBog",
      consumerSecret: "kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw",
      token: "370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb",
      tokenSecret: "LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE",
      signatureMethod: "HMAC-SHA1",
      nonce: "kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg",
      timestamp: "1318622958",
      params: [["status", "Hello Ladies + Gentlemen, a signed OAuth request!"]],
      realm: "",
    });
    expect(r.base).toBe(
      "POST&https%3A%2F%2Fapi.twitter.com%2F1.1%2Fstatuses%2Fupdate.json&include_entities%3Dtrue%26oauth_consumer_key%3Dxvz1evFS4wEEPTGEFPHBog%26oauth_nonce%3DkYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg%26oauth_signature_method%3DHMAC-SHA1%26oauth_timestamp%3D1318622958%26oauth_token%3D370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb%26oauth_version%3D1.0%26status%3DHello%2520Ladies%2520%252B%2520Gentlemen%252C%2520a%2520signed%2520OAuth%2520request%2521",
    );
    expect(r.signature).toBe("hCtSmYh+iHYCEqBWrE7C7hYmtUk=");
  });
  it("oauth1 tool runs RFC 5849 example without error", async () => {
    expect(await run("oauth1-request-signer", "", { consumerKey: "k", consumerSecret: "s", nonce: "n", timestamp: "1" })).toContain(
      "oauth_signature",
    );
  });
  it("oauth token request builders", async () => {
    const t = await run("oauth-client-credentials-request-builder", "", {
      tokenUrl: "https://a.test/t",
      clientId: "id:x",
      clientSecret: "se cret",
      clientAuth: "basic",
      scope: "a b",
    });
    expect(t).toContain("grant_type=client_credentials");
    expect(t).toContain("scope=a+b");
    expect(t).toContain(b64(utf8("id%3Ax:se+cret")));
    const r = await run("oauth-refresh-token-request-builder", "", {
      tokenUrl: "https://a.test/t",
      clientId: "c",
      clientAuth: "none",
      refreshToken: "R1",
      redact: true,
    });
    expect(r).toContain("refresh_token=<redacted>");
    expect(await runErr("oauth-refresh-token-request-builder", "", { tokenUrl: "https://a.test/t", clientId: "c" })).toContain(
      "refreshToken",
    );
    const p = await run("oauth2-request-builder", "", {
      grantType: "password",
      tokenUrl: "http://a.test/t",
      clientId: "c",
      clientAuth: "none",
      username: "u",
      password: "p",
    });
    expect(p).toContain("removed from OAuth 2.1");
    expect(p).toContain("not HTTPS");
    expect(
      await run("oauth-access-token-request-builder", "", {
        tokenUrl: "https://a.test/t",
        clientId: "c",
        clientAuth: "none",
        code: "x",
        redirectUri: "https://r.test/cb",
        output: "curl",
      }),
    ).toContain("PKCE");
  });
  it("PKCE RFC 7636 appendix B", async () => {
    expect(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    expect(
      await run("oauth-pkce-generator", "", {
        verifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
        challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
      }),
    ).toContain("MATCH");
    expect(await run("oauth-pkce-generator", "", { verifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk", challenge: "nope" })).toContain(
      "MISMATCH",
    );
    expect(await runErr("oauth-pkce-generator", "", { verifier: "short" })).toContain("43-128");
    expect(await run("oauth-pkce-generator", "", { length: 128 })).toMatch(/code_verifier\n[A-Za-z0-9\-._~]{128}\n/);
  });
  it("authorization url encodes, keeps state and warns", async () => {
    const t = await run("oauth-authorization-url-generator", "", {
      clientId: "a b",
      redirectUri: "https://x.test/cb?a=1",
      scope: "x y",
      state: "S1",
      pkce: false,
      responseType: "token",
    });
    expect(t).toContain("client_id=a%20b");
    expect(t).toContain("redirect_uri=https%3A%2F%2Fx.test%2Fcb%3Fa%3D1");
    expect(t).toContain("implicit");
    expect(
      await runErr("oauth-authorization-url-generator", "", { authEndpoint: "https://a.test/a?state=1", clientId: "c", pkce: false }),
    ).toContain("state");
  });
  it("scope builder", async () => {
    const t = await run("oauth-scope-builder", "b, a\na admin", { format: "json" });
    expect(t).toContain('["a","admin","b"]');
    expect(t).toContain("broad scope");
    expect(await runErr("oauth-scope-builder", 'a"b')).toContain("Invalid scope");
  });
  it("oidc request adds openid and nonce", async () => {
    const t = await run("openid-connect-request-builder", "", {
      clientId: "c",
      scope: "profile",
      nonce: "N1",
      state: "S1",
      pkce: false,
      redirectUri: "https://a.test/cb",
    });
    expect(t).toContain("scope=openid%20profile");
    expect(t).toContain("nonce=N1");
    expect(t).toContain("/.well-known/openid-configuration");
  });
  it("hmac signer matches RFC 4231 test case 2", async () => {
    expect(toHex(hmacBytes("sha256", utf8("Jefe"), utf8("what do ya want for nothing?")))).toBe(
      "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
    );
    expect(
      hmacSign(
        "sha256",
        "Jefe",
        renderCanonical("{body}", {
          method: "x",
          path: "",
          query: "",
          timestamp: "",
          nonce: "",
          body: "what do ya want for nothing?",
          host: "",
          keyid: "",
        }),
        "hex",
      ),
    ).toBe("5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843");
    const t = await run("hmac-api-request-signer", "", {
      secret: "s",
      url: "https://a.test/p?b=2&a=1",
      method: "get",
      timestamp: "5",
      nonce: "n",
      keyId: "k",
    });
    expect(t).toContain("GET\n/p\na=1&b=2\n5\nn\n");
    expect(await runErr("hmac-api-request-signer", "", { secret: "s", preset: "custom", template: "{evil}" })).toContain(
      "Unknown placeholder",
    );
  });
  it("AWS SigV4 vectors (get-vanilla and IAM ListUsers)", () => {
    const base = {
      secretKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
      accessKey: "AKIDEXAMPLE",
      amzDate: "20150830T123600Z",
      region: "us-east-1",
      body: "",
    };
    const v = sigv4({ ...base, method: "GET", url: "https://example.amazonaws.com/", service: "service", headers: [] });
    expect(v.signature).toBe("5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31");
    expect(v.authorization).toBe(
      "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31",
    );
    const iam = sigv4({
      ...base,
      method: "GET",
      url: "https://iam.amazonaws.com/?Action=ListUsers&Version=2010-05-08",
      service: "iam",
      headers: [["Content-Type", "application/x-www-form-urlencoded; charset=utf-8"]],
    });
    expect(iam.signature).toBe("5d672d79c15b13162d9279b0855cfba6789a8edb4c82c400e06b5924a6f2b5d7");
  });
  it("RFC 9421 B.2.5 signature", async () => {
    const r = msgSigBase({
      components: ["date", "@authority", "content-type"],
      method: "POST",
      url: "https://example.com/foo?param=Value&Pet=dog",
      headers: [
        ["Date", "Tue, 20 Apr 2021 02:07:55 GMT"],
        ["Content-Type", "application/json"],
      ],
      body: "",
      keyId: "test-shared-secret",
      created: 1618884473,
      label: "sig-b25",
    });
    expect(r.base).toBe(
      `"date": Tue, 20 Apr 2021 02:07:55 GMT\n"@authority": example.com\n"content-type": application/json\n"@signature-params": ("date" "@authority" "content-type");created=1618884473;keyid="test-shared-secret"`,
    );
    const key = Uint8Array.from(atob("uzvJfB4u3N0Jy4T7NZ75MDVcr8zSTInedJtkgcu46YW4XByzNJjxBdtjUkdJPBtbmHhIDi6pcl8jsasjlTMtDQ=="), (c) =>
      c.charCodeAt(0),
    );
    expect(b64(hmacBytes("sha256", key, utf8(r.base)))).toBe("pxcQw6G3AjtMBQjwo8XzkZf/bws5LelbaMk5rGIGtE8=");
    const t = await run("http-message-signature-generator", "", {
      secret: "dGVzdA==",
      components: "@method content-digest",
      body: "{}",
      created: "1",
    });
    expect(t).toContain("Content-Digest: sha-256=:");
    expect(t).toContain("Signature-Input: sig1=(");
  });
  it("message signature missing component fails", async () => {
    expect(await runErr("http-message-signature-generator", "", { secret: "dGVzdA==", components: "x-missing" })).toContain("missing");
  });
  it("Digest RFC 2617 example", async () => {
    const c = parseChallenge(
      'Digest realm="testrealm@host.com", qop="auth,auth-int", nonce="dcd98b7102dd2f0e8b11d0f600bfb0c093", opaque="5ccc069c403ebaf9f0171e9517f40e41"',
    );
    expect(
      digestResponse(c, {
        user: "Mufasa",
        pass: "Circle Of Life",
        method: "GET",
        uri: "/dir/index.html",
        cnonce: "0a4f113b",
        nc: "00000001",
        qop: "auth",
      }).response,
    ).toBe("6629fae49393a05397450978507c4ef1");
    expect(await run("digest-authentication-request-builder", 'Digest realm="r", nonce="n"', { username: "u", password: "p" })).toContain(
      "response=",
    );
    expect(await runErr("digest-authentication-request-builder", "Digest foo=bar", { username: "u" })).toContain("realm");
  });
  it("mTLS refuses key material and escapes paths", async () => {
    expect(await runErr("mutual-tls-configuration-generator", "", { clientKey: "-----BEGIN PRIVATE KEY-----" })).toContain("path");
    expect(await runErr("mutual-tls-configuration-generator", "", { clientCert: "a; rm -rf /" })).toContain("plain file path");
    const t = await run("mutual-tls-configuration-generator", "", { target: "nginx", requireClientCert: false });
    expect(t).toContain("ssl_verify_client optional");
  });
  it("flow simulator is deterministic and rejects tampering", async () => {
    const a = await run("api-authentication-flow-simulator", "", { seed: 5 });
    expect(a).toBe(await run("api-authentication-flow-simulator", "", { seed: 5 }));
    expect(a).toContain("SIMULATION");
    expect(await run("api-authentication-flow-simulator", "", { tamper: "wrong-verifier" })).toContain("invalid_grant");
    expect(await run("api-authentication-flow-simulator", "", { tamper: "wrong-state" })).toContain("CSRF");
    expect(await run("api-authentication-flow-simulator", "", { flow: "implicit" })).toContain("deprecated");
    expect(await run("api-authentication-flow-simulator", "", { tamper: "expired-code" })).toContain("expired");
  });
  it("authorization config generator escapes and denies by default", async () => {
    const rules = 'GET /orders => scope:orders.read, role:admin\nGET /x"y => public';
    const s = await run("api-authorization-configuration-generator", rules);
    expect(s).toContain('hasAnyAuthority("SCOPE_orders.read", "ROLE_ADMIN")');
    expect(s).toContain('"/x\\"y"');
    expect(s).toContain("denyAll");
    expect(await run("api-authorization-configuration-generator", rules, { target: "express" })).toContain("deny by default");
    expect(await run("api-authorization-configuration-generator", rules, { target: "matrix" })).toContain("| GET |");
    expect(await runErr("api-authorization-configuration-generator", "GET /a => magic")).toContain("magic");
  });
  it("token expiration", async () => {
    expect(await run("api-token-expiration-checker", "1700003600", { now: "1700000000" })).toContain("valid, 1h left");
    expect(await run("api-token-expiration-checker", "1700003600000", { now: "1700003700" })).toContain("EXPIRED 1m 40s ago");
    expect(await run("api-token-expiration-checker", "iat=100 expires_in=60", { now: "170", skewSec: 5 })).toContain("EXPIRED");
    expect(await runErr("api-token-expiration-checker", "garbage")).toBeTruthy();
  });
});
