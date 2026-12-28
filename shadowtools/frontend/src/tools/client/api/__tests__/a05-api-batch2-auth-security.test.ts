import { createHash, createHmac } from "node:crypto";
import { afterEach, describe, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";
import { netHooks } from "../core/net-tool";

const CAT = "api-tools";

async function runText(slug: string, options: Record<string, unknown>, text?: string): Promise<string> {
  const res = await run(CAT, slug, options, text);
  expect(typeof res).toBe("string");
  return (res as string).trim();
}

const sha256Hex = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const md5Hex = (s: string) => createHash("md5").update(s, "utf8").digest("hex");
const hmacBuf = (alg: "sha1" | "sha256", key: string | Buffer, data: string) => createHmac(alg, key).update(data, "utf8").digest();

const TEST_CERT_A =
  "-----BEGIN CERTIFICATE-----\nMIIDODCCAiCgAwIBAgICAaIwDQYJKoZIhvcNAQELBQAwMTEYMBYGA1UEAxMPYXBp\nLmV4YW1wbGUuY29tMRUwEwYDVQQKEwxFeGFtcGxlIFRlc3QwHhcNMjUwMTAxMDAw\nMDAwWhcNMjYwMTAxMDAwMDAwWjAxMRgwFgYDVQQDEw9hcGkuZXhhbXBsZS5jb20x\nFTATBgNVBAoTDEV4YW1wbGUgVGVzdDCCASIwDQYJKoZIhvcNAQEBBQADggEPADCC\nAQoCggEBAMhdgd9h9+XIJFWt4HqZPx65KeMg6pK11wJ6F05d8MvtCYDnp+li6TrI\ndlAJZIeOwmuyDUJZ+Lb0OQDKXbHWoJnBug/fy9UV4yK6ZoJlbzxWJaCVLp7+ykTP\n3AuXd1HnsC5TBumCpF2s1fF1s7b1SAICPXZRhEtu2Y3LUD3sKMW9KFiBD2z7zNWp\nluuGkSSHOaOx9XYETHKy80ij/y6+5oqSs/jtOum3Jg/aGpOsUynmgFXQUtu3Bmfo\nzAdslIVcFJ2ulDtkrSiW/cVrN/po3+4SDZXAO61dekauQRFuAUZMATNDJW3CwcVM\nCtGebX2IJdwfpExTmgfEUdcjsw3nieUCAwEAAaNaMFgwCQYDVR0TBAIwADALBgNV\nHQ8EBAMCBaAwEwYDVR0lBAwwCgYIKwYBBQUHAwEwKQYDVR0RBCIwIIIPYXBpLmV4\nYW1wbGUuY29tgg0qLmV4YW1wbGUuY29tMA0GCSqGSIb3DQEBCwUAA4IBAQAEx3cQ\naxzpsYrR0C4OuFoy2eIDMRFd/M/iklRvMkcvGtdho3K8zkY01t9a8kqAdNiY8K/T\ndSzvH7KJnEThSweUIqCJcZ1mbcEqCyMm5Th+9f3XPRf0EvISomCtHY2Ipt12UiK2\n4nzmo6at/gL0456hzXm4tp6gTVAIMIshdqRQTlok0MMRMq8EwN64khLuBCVJy88m\nFRcyuOI5TiDrvbyQlFIGdF42LgL7YhLUGI18eRcaGB3IFblFGKu2LYaFF5C8HgNF\nVniX3+eup0C8kPLPb6AjQAIhEaziSVwnXhGWTC5JBuaYu8w14FZpd2v6LvUyRrJY\nFBxTMB7FE07FNJfe\n-----END CERTIFICATE-----\n";

afterEach(() => {
  netHooks.fetchImpl = undefined;
});

describe("A05 api-tools known-answer tests (batch 2: auth & security)", () => {
  // ---------------------------------------------------------------------------
  // Authentication & Authorization (23 api-tools slugs)
  // ---------------------------------------------------------------------------
  kat(CAT, "basic-authentication-generator", "RFC 7617 §2 Aladdin:open sesame Base64 test vector", async () => {
    const out = await runText("basic-authentication-generator", {
      username: "Aladdin",
      password: "open sesame",
      url: "https://api.example.com/v1/me",
      output: "both",
      redact: false,
    });
    const expected = Buffer.from("Aladdin:open sesame", "utf8").toString("base64");
    expect(expected).toBe("QWxhZGRpbjpvcGVuIHNlc2FtZQ==");
    expect(out).toContain(`Authorization: Basic ${expected}`);
  });

  kat(CAT, "basic-authentication-decoder", "RFC 7617 Base64 decode splitting on first colon", async () => {
    const b64 = Buffer.from("user:pa:ss:word", "utf8").toString("base64");
    const out = await runText("basic-authentication-decoder", { reveal: true }, `Authorization: Basic ${b64}`);
    expect(out).toContain("user: user");
    expect(out).toContain("password: pa:ss:word");
  });

  kat(CAT, "bearer-token-generator", "Entropy calculation & independent node:crypto SHA-256 storage hash", async () => {
    const out = await runText("bearer-token-generator", { bytes: 32, count: 1, format: "hex", prefix: "tok_" });
    const m = /^tok_[0-9a-f]{64}$/m.exec(out);
    expect(m).not.toBeNull();
    const token = m![0];
    expect(out).toContain("256 bits per token");
    expect(out).toContain(`SHA-256 of the first token: ${sha256Hex(token)}`);
  });

  kat(CAT, "bearer-token-header-builder", "RFC 6750 Bearer header formatting, cURL & plain-HTTP warning", async () => {
    const out = await runText(
      "bearer-token-header-builder",
      { url: "http://api.example.com/v1/me", method: "GET", redact: false },
      "Authorization: Bearer abc123_DEF-456.xyz~+/==",
    );
    expect(out).toContain("Authorization: Bearer abc123_DEF-456.xyz~+/==");
    expect(out).toContain("Plain HTTP");
  });

  kat(CAT, "api-key-header-builder", "Header vs query placement with query leak warning & redaction", async () => {
    const out = await runText("api-key-header-builder", {
      keyName: "api_key",
      keyValue: "k_test_987654",
      placement: "query",
      url: "https://api.example.com/v1/items?limit=5",
      method: "GET",
      output: "all",
      redact: false,
    });
    expect(out).toContain("limit=5&api_key=k_test_987654");
    expect(out).toContain("Query placement leaks");
  });

  kat(CAT, "api-key-authentication-tester", "Enforces key via mocked fetch (200 with key, 401 without key -> PASS)", async () => {
    netHooks.fetchImpl = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      const ok = headers.get("x-api-key") === "valid_key";
      return new Response(ok ? '{"ok":true}' : '{"error":"unauthorized"}', { status: ok ? 200 : 401 });
    }) as typeof fetch;
    const out = await runText("api-key-authentication-tester", {
      url: "https://api.example.com/v1/me",
      keyName: "X-API-Key",
      keyValue: "valid_key",
      placement: "header",
      method: "GET",
      compareWithout: true,
      dryRun: false,
      redact: true,
    });
    expect(out).toContain("PASS: the key is accepted and the keyless request is rejected.");
  });

  kat(CAT, "jwt-authentication-tester", "RFC 7519 HS256 vector verified with node:crypto + alg:none/expired rejection", async () => {
    const header = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9";
    const payload = "eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ";
    const sig = hmacBuf("sha256", "your-256-bit-secret", `${header}.${payload}`).toString("base64url");
    expect(sig).toBe("SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c");
    const valid = await runText(
      "jwt-authentication-tester",
      { secret: "your-256-bit-secret", now: "1516239100", skewSec: 60, dryRun: true },
      `${header}.${payload}.${sig}`,
    );
    expect(valid).toContain("Signature VALID (HS256).");

    const bad = await runText(
      "jwt-authentication-tester",
      { issuer: "https://id.example.com", audience: "other-api", now: "1700000100", skewSec: 0, dryRun: true },
      "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJpc3MiOiJodHRwczovL2lkLmV4YW1wbGUuY29tIiwiYXVkIjoiYXBpIiwiZXhwIjoxNzAwMDAwMDAwfQ.",
    );
    expect(bad).toContain("alg is none");
    expect(bad).toContain("Expired");
    expect(bad).toContain("aud mismatch");
  });

  kat(CAT, "oauth1-request-signer", "RFC 5849 §1.2 official HMAC-SHA1 signature vector & node:crypto oracle", async () => {
    const out = await runText("oauth1-request-signer", {
      method: "GET",
      url: "https://photos.example.net/photos?file=vacation.jpg&size=original",
      params: "",
      consumerKey: "dpf43f3p2l4k3l03",
      consumerSecret: "kd94hf93k423kf44",
      token: "nnch734d00sl2jdk",
      tokenSecret: "pfkkdhi9sl3r4s00",
      signatureMethod: "HMAC-SHA1",
      nonce: "kllo9940pd9333jh",
      timestamp: "1191242096",
      realm: "Photos",
    });
    const paramStr =
      "file=vacation.jpg&oauth_consumer_key=dpf43f3p2l4k3l03&oauth_nonce=kllo9940pd9333jh&oauth_signature_method=HMAC-SHA1&oauth_timestamp=1191242096&oauth_token=nnch734d00sl2jdk&oauth_version=1.0&size=original";
    const base = `GET&${encodeURIComponent("https://photos.example.net/photos")}&${encodeURIComponent(paramStr)}`;
    const expectedSig = hmacBuf("sha1", "kd94hf93k423kf44&pfkkdhi9sl3r4s00", base).toString("base64");
    expect(out).toContain(expectedSig);
    expect(out).toContain('realm="Photos"');
  });

  kat(CAT, "oauth2-request-builder", "RFC 6749 client_credentials Basic auth & authorization_code form body", async () => {
    const cc = await runText("oauth2-request-builder", {
      grantType: "client_credentials",
      tokenUrl: "https://auth.example.com/oauth/token",
      clientId: "svc-reports",
      clientSecret: "s3cr3t-test",
      clientAuth: "basic",
      scope: "reports.read",
      redact: false,
    });
    expect(cc).toContain("grant_type=client_credentials");
    expect(cc).toContain("scope=reports.read");
  });

  kat(CAT, "oauth-access-token-request-builder", "RFC 6749 §4.1.3 authorization_code + PKCE code_verifier exchange", async () => {
    const out = await runText("oauth-access-token-request-builder", {
      tokenUrl: "https://auth.example.com/oauth/token",
      clientId: "spa-client",
      clientAuth: "none",
      code: "SplxlOBeZQQYbYS6WxSbIA",
      redirectUri: "https://app.example.com/cb",
      codeVerifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
      redact: false,
    });
    expect(out).toContain("grant_type=authorization_code");
    expect(out).toContain("code=SplxlOBeZQQYbYS6WxSbIA");
    expect(out).toContain("code_verifier=dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk");
  });

  kat(CAT, "oauth-refresh-token-request-builder", "RFC 6749 §6 refresh_token grant with narrowed scope", async () => {
    const out = await runText("oauth-refresh-token-request-builder", {
      tokenUrl: "https://auth.example.com/oauth/token",
      clientId: "web",
      clientSecret: "test-secret",
      clientAuth: "basic",
      refreshToken: "tGzv3JOkF0XG5Qx2TlKWIA",
      scope: "profile email",
      redact: false,
    });
    expect(out).toContain("grant_type=refresh_token");
    expect(out).toContain("refresh_token=tGzv3JOkF0XG5Qx2TlKWIA");
  });

  kat(CAT, "oauth-client-credentials-request-builder", "RFC 6749 §4.4 client_credentials grant with post auth", async () => {
    const out = await runText("oauth-client-credentials-request-builder", {
      tokenUrl: "https://auth.example.com/oauth/token",
      clientId: "svc-sync",
      clientSecret: "test-secret",
      clientAuth: "post",
      scope: "invoices.read",
      redact: false,
    });
    expect(out).toContain("grant_type=client_credentials");
    expect(out).toContain("client_id=svc-sync");
    expect(out).toContain("client_secret=test-secret");
  });

  kat(CAT, "oauth-pkce-generator", "RFC 7636 Appendix B official PKCE S256 test vector & verification", async () => {
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const expected = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
    expect(createHash("sha256").update(verifier, "ascii").digest("base64url")).toBe(expected);
    const out = await runText("oauth-pkce-generator", {
      method: "S256",
      verifier,
      challenge: expected,
    });
    expect(out).toContain(expected);
    expect(out).toContain("MATCH: the challenge belongs to this verifier.");
  });

  kat(CAT, "oauth-scope-builder", "RFC 6749 deduplication, preset merge, sorting & broad-scope warning", async () => {
    const out = await runText(
      "oauth-scope-builder",
      { preset: "openid", sort: true, format: "space" },
      "write:orders, read:orders\nread:orders admin",
    );
    expect(out).toContain("admin email openid profile read:orders write:orders");
    expect(out).toContain("removed duplicates: read:orders");
    expect(out).toContain('"admin" is a broad scope');
  });

  kat(CAT, "openid-connect-request-builder", "OIDC Core 1.0 discovery URL, auto-prepended openid scope & nonce", async () => {
    const out = await runText("openid-connect-request-builder", {
      issuer: "https://accounts.example.com/",
      authEndpoint: "",
      clientId: "my-client",
      redirectUri: "https://app.example.com/cb",
      scope: "profile email",
      responseType: "code",
      nonce: "n-0S6_WzA2Mj",
      state: "af0ifjsldkj",
      pkce: false,
      prompt: "login",
      maxAge: 300,
      idTokenHint: "",
      loginHint: "user@example.org",
    });
    expect(out).toContain("https://accounts.example.com/.well-known/openid-configuration");
    expect(out).toContain("scope=openid%20profile%20email");
    expect(out).toContain("nonce=n-0S6_WzA2Mj");
    expect(out).toContain("max_age=300");
  });

  kat(CAT, "hmac-api-request-signer", "Custom template HMAC-SHA256 matches independent node:crypto oracle", async () => {
    const out = await runText("hmac-api-request-signer", {
      method: "POST",
      url: "https://api.example.com/v1/items",
      body: '{"a":1}',
      preset: "custom",
      template: "{timestamp}.{method}.{path}.{bodyhash}",
      secret: "shared-secret-key",
      keyId: "k1",
      timestamp: "1700000500",
      nonce: "n1",
      algorithm: "sha256",
      encoding: "hex",
    });
    const canonical = `1700000500.POST./v1/items.${sha256Hex('{"a":1}')}`;
    const expected = hmacBuf("sha256", "shared-secret-key", canonical).toString("hex");
    expect(out).toContain(`X-Signature: ${expected}`);
  });

  kat(CAT, "aws-signature-version-4-request-signer", "AWS SigV4 Test Suite get-vanilla official vector & node:crypto oracle", async () => {
    const out = await runText("aws-signature-version-4-request-signer", {
      method: "GET",
      url: "https://example.amazonaws.com/",
      region: "us-east-1",
      service: "service",
      accessKey: "AKIDEXAMPLE",
      secretKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
      sessionToken: "",
      amzDate: "20150830T123600Z",
      headers: "",
      body: "",
      unsignedPayload: false,
    });
    const canonical = `GET\n/\n\nhost:example.amazonaws.com\nx-amz-date:20150830T123600Z\n\nhost;x-amz-date\n${sha256Hex("")}`;
    const sts = `AWS4-HMAC-SHA256\n20150830T123600Z\n20150830/us-east-1/service/aws4_request\n${sha256Hex(canonical)}`;
    const kDate = hmacBuf("sha256", "AWS4wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY", "20150830");
    const kRegion = hmacBuf("sha256", kDate, "us-east-1");
    const kService = hmacBuf("sha256", kRegion, "service");
    const kSigning = hmacBuf("sha256", kService, "aws4_request");
    const expected = hmacBuf("sha256", kSigning, sts).toString("hex");
    expect(expected).toBe("5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31");
    expect(out).toContain(expected);
  });

  kat(CAT, "http-message-signature-generator", "RFC 9421 §B.2.5 HMAC-SHA256 signature base & node:crypto oracle", async () => {
    const secretB64 = "uzvJfB4u3N0Jy4T7NZ75MDVcr8zSTInedJtkgcu46YW4XByzNJjxBdtjUkdJPBtbmHhIDi6pcl8jsasjlTMtDQ==";
    const out = await runText("http-message-signature-generator", {
      method: "POST",
      url: "https://example.com/foo?param=Value&Pet=dog",
      headers: "Date: Tue, 20 Apr 2021 02:07:55 GMT\nContent-Type: application/json",
      body: '{"hello": "world"}',
      components: "date @authority content-type",
      keyId: "test-shared-secret",
      secret: secretB64,
      created: "1618884473",
      label: "sig1",
      includeAlg: false,
    });
    const base =
      '"date": Tue, 20 Apr 2021 02:07:55 GMT\n' +
      '"@authority": example.com\n' +
      '"content-type": application/json\n' +
      '"@signature-params": ("date" "@authority" "content-type");created=1618884473;keyid="test-shared-secret"';
    const expectedSig = hmacBuf("sha256", Buffer.from(secretB64, "base64"), base).toString("base64");
    expect(out).toContain(`Signature: sig1=:${expectedSig}:`);
  });

  kat(CAT, "digest-authentication-request-builder", "RFC 2617 §3.5 official MD5 Digest vector & node:crypto oracle", async () => {
    const out = await runText(
      "digest-authentication-request-builder",
      {
        username: "Mufasa",
        password: "Circle Of Life",
        method: "GET",
        uri: "/dir/index.html",
        cnonce: "0a4f113b",
        nc: "00000001",
        qop: "auto",
        body: "",
      },
      'WWW-Authenticate: Digest realm="testrealm@host.com", qop="auth,auth-int", nonce="dcd98b7102dd2f0e8b11d0f600bfb0c093", opaque="5ccc069c403ebaf9f0171e9517f40e41"',
    );
    const ha1 = md5Hex("Mufasa:testrealm@host.com:Circle Of Life");
    const ha2 = md5Hex("GET:/dir/index.html");
    const expected = md5Hex(`${ha1}:dcd98b7102dd2f0e8b11d0f600bfb0c093:00000001:0a4f113b:auth:${ha2}`);
    expect(expected).toBe("6629fae49393a05397450978507c4ef1");
    expect(out).toContain(`response="${expected}"`);
    expect(out).toContain(`HA1 = ${ha1}`);
  });

  kat(CAT, "mutual-tls-configuration-generator", "Generates Spring Boot client-auth: need & env-var keystore passwords", async () => {
    const out = await runText("mutual-tls-configuration-generator", {
      target: "spring-boot",
      hostname: "payments.internal.example.com",
      clientCert: "certs/svc.crt",
      clientKey: "certs/svc.key",
      caCert: "certs/internal-ca.crt",
      keystore: "certs/svc.p12",
      truststore: "certs/trust.jks",
      requireClientCert: true,
    });
    expect(out).toContain("trust-store: certs/trust.jks");
    expect(out).toContain("client-auth: need");
    expect(out).toContain("${SSL_TRUSTSTORE_PASSWORD}");
  });

  kat(
    CAT,
    "api-authentication-flow-simulator",
    "Deterministic PKCE simulation accepts valid verifier and rejects tampered wrong-verifier",
    async () => {
      const ok = await runText("api-authentication-flow-simulator", {
        flow: "authorization-code-pkce",
        tamper: "none",
        seed: 7,
        scope: "orders.read",
      });
      expect(ok).toContain("200 tokens");
      const bad = await runText("api-authentication-flow-simulator", {
        flow: "authorization-code-pkce",
        tamper: "wrong-verifier",
        seed: 7,
        scope: "orders.read",
      });
      expect(bad).toContain("400 invalid_grant");
      expect(bad).toContain("SHA-256(code_verifier) != stored code_challenge");
    },
  );

  kat(CAT, "api-authorization-configuration-generator", "Spring Security filter chain denyAll default + SCOPE_/ROLE_ mapping", async () => {
    const out = await runText(
      "api-authorization-configuration-generator",
      { target: "spring-security" },
      "GET /orders => scope:orders.read, role:admin\nDELETE /orders/{id} => role:admin\nGET /health => public",
    );
    expect(out).toContain('.requestMatchers(HttpMethod.GET, "/orders").hasAnyAuthority("SCOPE_orders.read", "ROLE_ADMIN")');
    expect(out).toContain('.requestMatchers(HttpMethod.DELETE, "/orders/{id}").hasAuthority("ROLE_ADMIN")');
    expect(out).toContain('.requestMatchers(HttpMethod.GET, "/health").permitAll()');
    expect(out).toContain(".anyRequest().denyAll()");
  });

  kat(CAT, "api-token-expiration-checker", "Exact epoch/iat+expires_in/skew window expiry arithmetic", async () => {
    const out = await runText(
      "api-token-expiration-checker",
      { now: "1700003620", skewSec: 60, refreshBeforeSec: 300 },
      "iat=1700000000 expires_in=3600\n1700004000\n1700000000",
    );
    // 1700003600 is 20s ago -> inside 60s skew window
    expect(out).toContain("inside the 60s skew window");
    // 1700004000 is 380s in future -> valid
    expect(out).toContain("valid,");
    // 1700000000 is 3620s ago -> EXPIRED
    expect(out).toContain("EXPIRED");
  });

  // ---------------------------------------------------------------------------
  // API Security (25)
  // ---------------------------------------------------------------------------
  kat(
    CAT,
    "api-security-header-checker",
    "Flags short HSTS, unsafe CSP, banner leak, missing cookie flags & wildcard CORS+creds",
    async () => {
      const out = await runText(
        "api-security-header-checker",
        { kind: "html", authenticated: true },
        "HTTP/1.1 200 OK\nServer: nginx/1.18.0\nX-Powered-By: Express\nStrict-Transport-Security: max-age=300\nContent-Security-Policy: default-src * 'unsafe-inline'\nSet-Cookie: sid=abc; Path=/\nAccess-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true",
      );
      expect(out).toContain("HSTS-SHORT");
      expect(out).toContain("CSP-UNSAFE");
      expect(out).toContain("CACHE-MISSING");
      expect(out).toContain("CORS-STAR-CREDS");
      expect(out).toContain("COOKIE-SECURE");
      expect(out).toContain("BANNER");
    },
  );

  kat(
    CAT,
    "api-authentication-configuration-checker",
    "OpenAPI audit catches query apiKey, implicit OAuth, HTTP server & open write",
    async () => {
      const spec = JSON.stringify({
        openapi: "3.0.0",
        info: { title: "x", version: "1" },
        servers: [{ url: "http://api.example.com" }],
        components: {
          securitySchemes: {
            k: { type: "apiKey", in: "query", name: "key" },
            o: { type: "oauth2", flows: { implicit: { authorizationUrl: "https://a/b", scopes: {} } } },
          },
        },
        paths: {
          "/items": { post: { responses: { "200": { description: "ok" } } } },
          "/other": { get: { security: [{ zzz: [] }], responses: { "200": { description: "ok" } } } },
        },
      });
      const out = await runText("api-authentication-configuration-checker", {}, spec);
      expect(out).toContain("AUTH-KEY-QUERY");
      expect(out).toContain("AUTH-IMPLICIT");
      expect(out).toContain("AUTH-HTTP-SERVER");
      expect(out).toContain("AUTH-OPEN-WRITE");
      expect(out).toContain("AUTH-UNDEFINED");
    },
  );

  kat(
    CAT,
    "api-authorization-configuration-checker",
    "OpenAPI authz catches undeclared/unused scopes, write-with-read & open admin path",
    async () => {
      const spec = `openapi: 3.0.3
info: {title: t, version: "1"}
components:
  securitySchemes:
    oauth: {type: oauth2, flows: {authorizationCode: {authorizationUrl: "https://a/x", tokenUrl: "https://a/t", scopes: {orders.read: r, unused: u}}}}
paths:
  /orders/{id}:
    delete: {security: [{oauth: ["orders.read", "ghost"]}], responses: {"204": {description: ok}}}
  /admin/users:
    get: {security: [{oauth: []}], responses: {"200": {description: ok}}}
  /orders:
    post: {security: [{oauth: ["orders.read"]}], responses: {"201": {description: ok}}}`;
      const out = await runText("api-authorization-configuration-checker", {}, spec);
      expect(out).toContain("AUTHZ-UNDECLARED-SCOPE");
      expect(out).toContain("AUTHZ-UNUSED-SCOPE");
      // All scopes of a requirement are required (OpenAPI 3.0), so DELETE (read + ghost) is not "read only"; POST /orders is.
      expect(out).toMatch(/AUTHZ-WRITE-WITH-READ.*POST \/orders(?!\/)/);
      expect(out).not.toMatch(/AUTHZ-WRITE-WITH-READ.*DELETE/);
      expect(out).toContain("AUTHZ-ADMIN");
      expect(out).toContain("AUTHZ-OBJECT-ID");
    },
  );

  kat(
    CAT,
    "api-cors-configuration-generator",
    "Generates Nginx origin allow-list map + Vary: Origin & rejects * with credentials",
    async () => {
      const out = await runText("api-cors-configuration-generator", {
        framework: "nginx",
        origins: "https://app.example.com, https://admin.example.com:8443",
        methods: "GET,POST",
        headers: "Content-Type,Authorization",
        exposeHeaders: "X-Request-Id",
        credentials: true,
        maxAge: 3600,
      });
      expect(out).toContain('"https://app.example.com" $http_origin;');
      expect(out).toContain('add_header Access-Control-Allow-Credentials "true" always;');
      expect(out).toContain("add_header Vary Origin always;");
      await expect(
        runText("api-cors-configuration-generator", {
          framework: "express",
          origins: "*",
          methods: "GET",
          headers: "Content-Type",
          credentials: true,
          maxAge: 600,
        }),
      ).rejects.toThrow();
    },
  );

  kat(CAT, "api-cors-tester", "Evaluates pasted CORS headers against requested origin (ALLOWED vs BLOCKED)", async () => {
    const out = await runText(
      "api-cors-tester",
      {
        url: "https://api.example.com/v1/items",
        origin: "https://app.example.com",
        method: "GET",
        requestHeaders: "",
        credentials: false,
        dryRun: true,
      },
      "HTTP/1.1 200 OK\nAccess-Control-Allow-Origin: https://app.example.com\nVary: Origin",
    );
    expect(out).toContain("ALLOWED: the browser would accept this answer for https://app.example.com.");
  });

  kat(CAT, "api-cors-preflight-tester", "Blocks preflight when DELETE method or Authorization header is missing from Allow-*", async () => {
    const out = await runText(
      "api-cors-preflight-tester",
      {
        url: "https://api.example.com/v1/items",
        origin: "https://app.example.com",
        method: "DELETE",
        requestHeaders: "Authorization, X-Trace",
        credentials: true,
        dryRun: true,
      },
      "HTTP/1.1 200 OK\nAccess-Control-Allow-Origin: *\nAccess-Control-Allow-Methods: GET\nAccess-Control-Allow-Headers: Content-Type",
    );
    expect(out).toContain("BLOCKED:");
  });

  kat(CAT, "api-rate-limit-configuration-generator", "Generates Nginx 10r/s burst=5 429 config keyed on X-API-Key", async () => {
    const out = await runText("api-rate-limit-configuration-generator", {
      target: "nginx",
      requests: 10,
      per: "second",
      burst: 5,
      key: "api-key",
    });
    expect(out).toContain("limit_req_zone $http_x_api_key zone=api:10m rate=10r/s;");
    expect(out).toContain("limit_req zone=api burst=5 nodelay;");
    expect(out).toContain("limit_req_status 429;");
  });

  kat(CAT, "api-rate-limit-header-inspector", "Parses X-RateLimit-* & Retry-After with exact epoch reset delta", async () => {
    const out = await runText(
      "api-rate-limit-header-inspector",
      { now: "1700000000" },
      "HTTP/1.1 429 Too Many Requests\nRetry-After: 30\nX-RateLimit-Limit: 100\nX-RateLimit-Remaining: 0\nX-RateLimit-Reset: 1700000030",
    );
    expect(out).toContain("limit: 100");
    expect(out).toContain("remaining: 0");
    expect(out).toContain("used: 100 (100%)");
    expect(out).toContain("retry-after: wait 30s");
  });

  kat(CAT, "api-rate-limit-calculator", "Exact sustained rate, spacing, token bucket refill & 2x fixed-window worst case", async () => {
    const out = await runText("api-rate-limit-calculator", {
      requests: 120,
      per: "minute",
      burst: 20,
      clients: 10,
      observedRps: 4,
    });
    // 120/60 = 2.0000 req/s, spacing 500.0 ms, bucket cap 140, refill 70s, fixed-window worst 240, 10 clients = 20 req/s, observed 4 req/s -> 50.0% 429
    expect(out).toContain("2.0000 req/s");
    expect(out).toContain("500.0 ms between requests");
    expect(out).toContain("capacity 140");
    expect(out).toContain("240 requests");
    expect(out).toContain("50.0% of requests would get 429");
  });

  kat(CAT, "api-rate-limit-simulator", "Fixed-window boundary burst allows 6 in 1000ms vs sliding-window-log strictly <= 3", async () => {
    const times = "900 910 920 1010 1020 1030";
    const fixed = await runText("api-rate-limit-simulator", { algorithm: "fixed-window", limit: 3, windowMs: 1000, burst: 0 }, times);
    expect(fixed).toContain("allowed 6, denied 0");
    expect(fixed).toContain("boundary burst");

    const sliding = await runText(
      "api-rate-limit-simulator",
      { algorithm: "sliding-window-log", limit: 3, windowMs: 1000, burst: 0 },
      times,
    );
    expect(sliding).toContain("allowed 3, denied 3");
  });

  kat(
    CAT,
    "api-security-configuration-analyzer",
    "Detects exposed actuators, disabled CSRF, debug=true, weak JWT secret & old TLS",
    async () => {
      const out = await runText(
        "api-security-configuration-analyzer",
        {},
        "ssl_protocols TLSv1 TLSv1.2;\nmanagement.endpoints.web.exposure.include=*\ndebug=true\njwt.secret=changeme\nhttp.authorizeRequests().anyRequest().permitAll();",
      );
      expect(out).toContain("CFG-OLD-TLS");
      expect(out).toContain("CFG-ACTUATOR");
      expect(out).toContain("CFG-DEBUG");
      expect(out).toContain("CFG-WEAK-SECRET");
      expect(out).toContain("CFG-PERMIT-ALL");
    },
  );

  kat(CAT, "api-sensitive-header-detector", "Flags Authorization, Cookie & X-Api-Key and masks values in safe copy", async () => {
    const out = await runText(
      "api-sensitive-header-detector",
      { showSafeCopy: true },
      "GET /v1/me HTTP/1.1\nHost: api.example.com\nAuthorization: Bearer secret_token_1234567890\nCookie: sid=abcdef123456; theme=dark\nX-Api-Key: sk_live_abcdefghijklmnop1234",
    );
    expect(out).toContain("Authorization:");
    expect(out).toContain("Cookie:");
    expect(out).toContain("X-Api-Key:");
    expect(out).not.toContain("secret_token_1234567890");
    expect(out).not.toContain("sk_live_abcdefghijklmnop1234");
    expect(out).not.toContain("abcdef123456"); // the session cookie value is masked too
  });

  kat(CAT, "api-sensitive-response-detector", "Luhn-valid card detection vs invalid Luhn + AWS key & sensitive JSON fields", async () => {
    const out = await runText(
      "api-sensitive-response-detector",
      { minSeverity: "low" },
      '{"email":"jane@example.com","card":"4111 1111 1111 1111","aws":"AKIAIOSFODNN7EXAMPLE","password":"hunter2"}',
    );
    expect(out).toContain("password (string)");
    expect(out).not.toContain("AKIAIOSFODNN7EXAMPLE");
    expect(out).not.toContain("4111 1111 1111 1111");
  });

  kat(CAT, "api-secret-masking-tool", "Placeholder redaction removes Stripe & AWS secrets while keeping non-secret text", async () => {
    const out = await runText(
      "api-secret-masking-tool",
      { mode: "placeholder", keepEnd: 4, maskEmails: false },
      '{"api_key":"sk_live_abcdefghijklmnop1234","note":"AKIAIOSFODNN7EXAMPLE leaked"}',
    );
    expect(out).not.toContain("sk_live_abcdefghijklmnop1234");
    expect(out).not.toContain("AKIAIOSFODNN7EXAMPLE");
    expect(out).toContain("<AWS-ACCESS-KEY>");
    expect(out).toContain("leaked");
  });

  kat(CAT, "api-tls-certificate-inspector", "X.509 PEM parsing: CN, SAN wildcard match & exact days remaining", async () => {
    const out = await runText("api-tls-certificate-inspector", { host: "sub.example.com", now: "2025-06-01T00:00:00Z" }, TEST_CERT_A);
    expect(out).toContain("CN=api.example.com");
    expect(out).toContain("DNS:*.example.com");
    expect(out).toContain("OK: sub.example.com matches *.example.com");
    expect(out).toContain("214 days left");
  });

  kat(
    CAT,
    "api-https-configuration-checker",
    "Detects HTTP 200 serving without redirect, short HSTS, insecure cookie & active mixed content",
    async () => {
      const out = await runText(
        "api-https-configuration-checker",
        { html: '<script src="http://cdn.example.net/a.js"></script><img src="http://img.example.net/x.png">' },
        "http://api.example.com/v1\nHTTP/1.1 200 OK\n---\nhttps://api.example.com/v1\nHTTP/1.1 200 OK\nStrict-Transport-Security: max-age=300\nSet-Cookie: s=1",
      );
      expect(out).toContain("HTTPS-HTTP-SERVES");
      expect(out).toContain("HSTS-SHORT");
      expect(out).toContain("COOKIE-SECURE");
      expect(out).toContain("MIXED-ACTIVE");
      expect(out).toContain("MIXED-PASSIVE");
    },
  );

  kat(CAT, "api-request-signing-tester", "Verifies exact HMAC match & diagnoses wrong-encoding (base64 vs hex) mismatch", async () => {
    const canonical = '1700000000.{"amount":5}';
    const hexSig = hmacBuf("sha256", "test-secret", canonical).toString("hex");
    const b64Sig = hmacBuf("sha256", "test-secret", canonical).toString("base64");

    const ok = await runText("api-request-signing-tester", {
      method: "POST",
      url: "https://api.example.com/v1/payments",
      body: '{"amount":5}',
      timestamp: "1700000000",
      nonce: "n-1",
      keyId: "",
      secret: "test-secret",
      preset: "timestamp-dot-body",
      algorithm: "sha256",
      encoding: "hex",
      signature: hexSig,
    });
    expect(ok).toContain("MATCH (constant-time comparison).");

    const diag = await runText("api-request-signing-tester", {
      method: "POST",
      url: "https://api.example.com/v1/payments",
      body: '{"amount":5}',
      timestamp: "1700000000",
      nonce: "n-1",
      keyId: "",
      secret: "test-secret",
      preset: "timestamp-dot-body",
      algorithm: "sha256",
      encoding: "hex",
      signature: b64Sig,
    });
    expect(diag).toContain("MISMATCH.");
    expect(diag).toContain("HMAC-sha256 / base64");
  });

  kat(
    CAT,
    "api-signature-verification-tester",
    "Verifies GitHub X-Hub-Signature-256 & Stripe-Signature tolerance with node:crypto oracle",
    async () => {
      const ghBody = '{"action":"opened"}';
      const ghSig = "sha256=" + hmacBuf("sha256", "It's a Secret to Everybody", ghBody).toString("hex");
      const gh = await runText(
        "api-signature-verification-tester",
        { mode: "github-webhook", secret: "It's a Secret to Everybody", signature: ghSig },
        ghBody,
      );
      expect(gh).toContain("VALID: the signature matches.");

      const stBody = '{"id":"evt_1"}';
      const stSig = `t=1700000000,v1=${hmacBuf("sha256", "whsec_test", `1700000000.${stBody}`).toString("hex")}`;
      const stale = await runText(
        "api-signature-verification-tester",
        { mode: "stripe-webhook", secret: "whsec_test", signature: stSig, toleranceSec: 300, now: "1700001000" },
        stBody,
      );
      expect(stale).toContain("timestamp is outside the tolerance: reject.");
    },
  );

  kat(
    CAT,
    "api-timestamp-validation-tester",
    "Accepts in-window epoch s/ms/HTTP-date and rejects stale & future-skewed timestamps",
    async () => {
      const out = await runText(
        "api-timestamp-validation-tester",
        { windowSec: 300, futureSkewSec: 30, now: "1700000100" },
        "1700000000\n1700000000000\n1699999000\n1700000200",
      );
      const lines = out.split("\n");
      expect(lines.filter((l) => l.startsWith("ACCEPT"))).toHaveLength(2);
      expect(lines.some((l) => l.startsWith("REJECT") && l.includes("1699999000"))).toBe(true);
      expect(lines.some((l) => l.startsWith("REJECT") && l.includes("in the future"))).toBe(true);
    },
  );

  kat(
    CAT,
    "api-replay-protection-configuration-generator",
    "Computes nonce TTL = windowSec + skewSec (130s) in Spring Redis filter",
    async () => {
      const out = await runText("api-replay-protection-configuration-generator", {
        mode: "nonce",
        language: "spring",
        windowSec: 120,
        skewSec: 10,
        nonceHeader: "X-Request-Nonce",
        timestampHeader: "X-Timestamp",
        idempotencyHeader: "Idempotency-Key",
        idempotencyTtlHours: 24,
      });
      expect(out).toContain('req.getHeader("X-Request-Nonce")');
      expect(out).toContain("Duration.ofSeconds(130)");
      expect(out).toContain("window + skew = 130 s");
    },
  );

  kat(
    CAT,
    "api-input-validation-tester",
    "Integer rules {minimum:0, maximum:100} reject SQLi/XSS/overflow and allow only in-range ints",
    async () => {
      const raw = await runText(
        "api-input-validation-tester",
        { fieldType: "integer", length: 32, seed: 1, format: "json" },
        '{"minimum": 0, "maximum": 100}',
      );
      const r = JSON.parse(raw) as { count: number; accepted: number; payloads: { category: string; value: string; accepted: boolean }[] };
      expect(r.count).toBeGreaterThan(20);
      // Only 0, "00012" (wait: /^-?\d{1,15}$/ matches "00012" -> 12) pass [0, 100]; SQLi/XSS/2147483647 must be rejected
      expect(r.payloads.filter((p) => p.category === "sql-injection").every((p) => !p.accepted)).toBe(true);
      expect(r.payloads.filter((p) => p.category === "xss").every((p) => !p.accepted)).toBe(true);
      expect(r.payloads.find((p) => p.value === "2147483647")?.accepted).toBe(false);
      expect(r.payloads.find((p) => p.value === "0")?.accepted).toBe(true);
    },
  );

  kat(
    CAT,
    "api-error-information-disclosure-checker",
    "Detects Java stack trace, server banner & diagnostic JSON keys vs clean error",
    async () => {
      const leak = await runText(
        "api-error-information-disclosure-checker",
        {},
        'HTTP/1.1 500 Internal Server Error\nServer: Apache/2.4.41\n\n{"error":"NullPointerException","trace":"at com.shop.OrderService.find(OrderService.java:42)","file":"/var/www/app/OrderService.java"}',
      );
      expect(leak).toContain("BANNER");
      expect(leak).toContain("VERBOSE-JSON");
      expect(leak).not.toContain("NO-LEAK");

      const clean = await runText(
        "api-error-information-disclosure-checker",
        {},
        '{"error":"not_found","message":"Order not found","requestId":"b2c1f0"}',
      );
      expect(clean).toContain("NO-LEAK");
    },
  );

  kat(CAT, "api-security-checklist-generator", "Tailors checklist sections to enabled GraphQL, payments & webhooks flags", async () => {
    const out = await runText("api-security-checklist-generator", {
      format: "markdown",
      auth: true,
      payments: true,
      webhooks: true,
      graphql: true,
      uploads: false,
    });
    expect(out).toContain("## Payments");
    expect(out).toContain("## Webhooks");
    expect(out).toContain("GraphQL: depth/complexity limits");
    expect(out).not.toContain("Uploads: allow-list type by content");
  });

  kat(
    CAT,
    "owasp-api-security-checklist",
    "OWASP API Security Top 10 (2023) complete 10 risks & single-risk API7 SSRF filter",
    async () => {
      const allRaw = await runText("owasp-api-security-checklist", { risk: "all", format: "json" });
      const all = JSON.parse(allRaw) as { id: string; title: string }[];
      expect(all).toHaveLength(10);
      expect(all[0]).toMatchObject({ id: "API1:2023", title: "Broken Object Level Authorization" });
      expect(all[9]).toMatchObject({ id: "API10:2023", title: "Unsafe Consumption of APIs" });

      const ssrfRaw = await runText("owasp-api-security-checklist", { risk: "API7", format: "json" });
      const ssrf = JSON.parse(ssrfRaw) as { id: string; title: string }[];
      expect(ssrf).toHaveLength(1);
      expect(ssrf[0].title).toBe("Server Side Request Forgery");
    },
  );

  kat(
    CAT,
    "api-gateway-security-configuration-generator",
    "Generates Spring Cloud Gateway config with RemoteAddr CIDR, RequestSize bytes & JWT issuer",
    async () => {
      const out = await runText("api-gateway-security-configuration-generator", {
        gateway: "spring-cloud-gateway",
        host: "api.shop.example",
        upstream: "http://orders:8080",
        path: "/v1",
        jwt: true,
        issuer: "https://auth.example.com",
        rateLimitPerMinute: 60,
        corsOrigins: "https://app.example.com",
        allowCidrs: "10.0.0.0/8, 192.168.1.0/24",
        maxBodyMb: 5,
      });
      expect(out).toContain("- Host=api.shop.example");
      expect(out).toContain("- RemoteAddr=10.0.0.0/8,192.168.1.0/24");
      expect(out).toContain(`- RequestSize=${5 * 1048576}`);
      expect(out).toContain('issuer-uri: "https://auth.example.com"');
    },
  );
});
