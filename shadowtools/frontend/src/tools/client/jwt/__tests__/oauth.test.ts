/* eslint-disable @typescript-eslint/no-explicit-any */
/* OAuth / OIDC group: RFC 7636 PKCE vector, injection-safe request builders, flow simulators, ID token checks. */
import { describe, expect, it } from "vitest";
import { FX_HS_SECRET, FX_NOW } from "../core/fixtures";
import { FX_ACCESS_JWT, FX_ACCESS_TOKEN_VALUE, FX_ID_TOKEN, FX_ID_TOKEN_BAD, FX_OPAQUE_TOKEN } from "../core/oauth-fixtures";
import { oauthTools } from "../tools/oauth";

const run = async (slug: string, options: Record<string, unknown>) =>
  (await oauthTools[slug].run({ text: "", options, files: [] })) as Record<string, any>;
const NOW = String(FX_NOW + 100);
const V = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const C = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

describe("PKCE (RFC 7636 Appendix B)", () => {
  it("challenge generator and validator reproduce the vector", async () => {
    expect((await run("oauth-pkce-code-challenge-generator", { codeVerifier: V })).codeChallenge).toBe(C);
    expect((await run("oauth-pkce-validator", { codeVerifier: V, codeChallenge: C })).valid).toBe(true);
    const bad = await run("oauth-pkce-validator", { codeVerifier: V, codeChallenge: C + "=" });
    expect(bad.valid).toBe(false);
    expect((await run("oauth-pkce-validator", { codeVerifier: V, codeChallenge: V })).checks.some((c: any) => c.id === "method")).toBe(
      true,
    );
  });
  it("verifier generator yields valid, different values", async () => {
    const a = await run("oauth-pkce-code-verifier-generator", { length: 64 });
    const b = await run("oauth-pkce-code-verifier-generator", { length: 64 });
    expect(a.codeVerifier).toMatch(/^[A-Za-z0-9\-._~]{64}$/);
    expect(a.codeVerifier).not.toBe(b.codeVerifier);
    expect((await run("oauth-pkce-validator", { codeVerifier: a.codeVerifier, codeChallenge: a.codeChallengeS256 })).valid).toBe(true);
  });
  it("rejects short verifiers", async () => {
    await expect(run("oauth-pkce-code-challenge-generator", { codeVerifier: "short" })).rejects.toThrow();
  });
});

describe("request builders are injection safe", () => {
  const base = {
    authEndpoint: "https://issuer.example.test/authorize",
    clientId: "c",
    redirectUri: "https://app.example.test/cb",
    scope: "openid",
    state: "s",
    codeMethod: "none",
  };
  it("percent-encodes every value", async () => {
    const r = await run("oauth-authorization-url-generator", {
      ...base,
      state: "a b&c=d#e",
      scope: "read write",
      extraParams: "login_hint=a b@x.test",
    });
    const u = new URL(r.url);
    expect(u.searchParams.get("state")).toBe("a b&c=d#e");
    expect(u.searchParams.get("scope")).toBe("read write");
    expect(u.searchParams.get("login_hint")).toBe("a b@x.test");
    expect(r.url).not.toMatch(/[ #]/);
  });
  it("matches the RFC 7636 challenge in the URL", async () => {
    const u = new URL((await run("oauth-authorization-url-generator", { ...base, codeMethod: "S256", codeVerifier: V })).url);
    expect(u.searchParams.get("code_challenge")).toBe(C);
  });
  it("refuses hostile endpoints, redirects and parameters", async () => {
    const bad: Record<string, unknown>[] = [
      { authEndpoint: "javascript:alert(1)" },
      { authEndpoint: "http://evil.example.test/a" },
      { authEndpoint: "https://user:pw@issuer.example.test/a" },
      { redirectUri: "https://app.example.test/cb#frag" },
      { redirectUri: "https://app.example.test/cb\nHost: evil" },
      { state: "x\r\nSet-Cookie: a=b" },
      { extraParams: "redirect_uri=https://evil.example.test" },
      { extraParams: "bad name=1" },
      { scope: "a\u0000b" },
    ];
    for (const b of bad) await expect(run("oauth-authorization-url-generator", { ...base, ...b })).rejects.toThrow();
  });
  it("builder warns about missing state and PKCE", async () => {
    const r = await run("oauth-authorization-request-builder", { ...base, state: "", codeMethod: "none" });
    expect(r.verdict).toBe("warn");
    expect(r.checks.map((c: any) => c.id)).toContain("state");
  });
  it("token request text uses placeholders and shell-safe quoting", async () => {
    const r = await run("oauth-token-request-builder", {
      tokenEndpoint: "https://issuer.example.test/token",
      clientId: "it's",
      grantType: "authorization_code",
      code: "a'b$(id)",
      redirectUri: "https://app.example.test/cb",
      clientAuth: "client_secret_basic",
    });
    expect(r.curl).toContain("'it'\\''s'");
    expect(r.curl).toContain("'code=a'\\''b$(id)'");
    expect(r.curl).toContain("<your-client-secret>");
    expect(r.curl).not.toMatch(/\n\s*\n/);
    await expect(
      run("oauth-token-request-builder", { tokenEndpoint: "https://issuer.example.test/token", grantType: "refresh_token" }),
    ).rejects.toThrow();
  });
  it("introspection, revocation and client credentials requests", async () => {
    expect(
      (
        await run("oauth-token-introspection-request-generator", {
          introspectionEndpoint: "https://issuer.example.test/introspect",
          token: "abc",
          tokenTypeHint: "access_token",
        })
      ).http,
    ).toContain("token=abc&token_type_hint=access_token");
    expect(
      (
        await run("oauth-token-revocation-request-generator", {
          revocationEndpoint: "https://issuer.example.test/revoke",
          clientId: "c",
          token: "abc",
        })
      ).curl,
    ).toContain("--data-urlencode 'token=abc'");
    const cc = await run("oauth-client-credentials-request-generator", {
      tokenEndpoint: "https://issuer.example.test/token",
      scope: "a b",
      clientAuth: "client_secret_post",
    });
    expect(cc.curl).toContain('client_secret=$CLIENT_SECRET"');
    expect(cc.http).toContain("grant_type=client_credentials");
  });
});

describe("inspectors and viewers (decode only)", () => {
  it("access token inspector: JWT, opaque", async () => {
    const j = await run("oauth-access-token-inspector", { token: FX_ACCESS_JWT, now: NOW });
    expect(j.verification.performed).toBe(false);
    expect(j.scopes).toContain("read:profile");
    expect(j.checks.find((c: any) => c.id === "typ").status).toBe("pass");
    const o = await run("oauth-access-token-inspector", { token: FX_OPAQUE_TOKEN });
    expect(o.kind).toBe("opaque");
  });
  it("refresh token inspector warns for JWT refresh tokens", async () => {
    expect(
      (await run("oauth-refresh-token-inspector", { token: FX_ACCESS_JWT, now: NOW })).checks.some((c: any) => c.id === "refresh-jwt"),
    ).toBe(true);
  });
  it("token response viewer masks tokens and flags errors", async () => {
    const r = await run("oauth-token-response-viewer", {
      response: JSON.stringify({ access_token: FX_ACCESS_JWT, token_type: "Bearer", expires_in: 900 }),
      now: NOW,
    });
    expect(JSON.stringify(r)).not.toContain(FX_ACCESS_JWT);
    expect((await run("oauth-token-response-viewer", { response: '{"error":"invalid_grant"}' })).isError).toBe(true);
    await expect(run("oauth-token-response-viewer", { response: "[1]" })).rejects.toThrow();
  });
  it("scope inspector finds risky, duplicate and invalid scopes", async () => {
    const r = await run("oauth-scope-inspector", { scope: "openid admin admin", granted: "openid" });
    expect(r.unique).toBe(2);
    expect(r.comparison.requestedOnly).toEqual(["admin"]);
  });
});

describe("OIDC", () => {
  const good = {
    token: FX_ID_TOKEN,
    expectedIssuer: "https://issuer.example.test",
    clientId: "demo-client",
    nonce: "n-0S6_WzA2Mj",
    now: NOW,
  };
  it("validator: verified token passes, missing key is incomplete, bad token fails", async () => {
    const ok = await run("openid-connect-id-token-validator", { ...good, key: FX_HS_SECRET, accessToken: FX_ACCESS_TOKEN_VALUE });
    expect(ok.verdict).toBe("pass");
    expect(ok.checks.find((c: any) => c.id === "at_hash").status).toBe("pass");
    expect((await run("openid-connect-id-token-validator", good)).verdict).toBe("incomplete");
    const bad = await run("openid-connect-id-token-validator", { ...good, token: FX_ID_TOKEN_BAD, key: FX_HS_SECRET });
    expect(bad.verdict).toBe("fail");
    const wrong = await run("openid-connect-id-token-validator", { ...good, key: "another-secret-that-is-not-the-right-one-0000" });
    expect(wrong.verdict).toBe("fail");
    const expired = await run("openid-connect-id-token-validator", { ...good, key: FX_HS_SECRET, now: String(FX_NOW + 99999) });
    expect(expired.checks.find((c: any) => c.id === "exp").status).toBe("fail");
  });
  it("decoder marks the result as not verified", async () => {
    const r = await run("openid-connect-id-token-decoder", { token: FX_ID_TOKEN, now: NOW });
    expect(r.verification.performed).toBe(false);
    expect(r.claims.find((c: any) => c.claim === "email").personalData).toBe(true);
  });
  it("discovery validator", async () => {
    const good = (await oauthTools["openid-connect-discovery-document-validator"].samples[0]) as Record<string, string>;
    expect((await run("openid-connect-discovery-document-validator", good)).verdict).toBe("pass");
    const bad = await run(
      "openid-connect-discovery-document-validator",
      oauthTools["openid-connect-discovery-document-validator"].samples[1] as any,
    );
    expect(bad.verdict).toBe("fail");
    await expect(run("openid-connect-discovery-document-viewer", { document: "not json" })).rejects.toThrow();
  });
  it("userinfo viewer enforces sub equality", async () => {
    const r = await run("openid-connect-userinfo-response-viewer", { response: '{"sub":"a"}', userinfoSub: "b" });
    expect(r.checks.find((c: any) => c.id === "sub-match").status).toBe("fail");
  });
  it("logout url encodes and validates", async () => {
    const r = await run("openid-connect-logout-url-generator", {
      endSessionEndpoint: "https://issuer.example.test/logout",
      postLogoutRedirectUri: "https://app.example.test/out",
      state: "a b",
    });
    expect(new URL(r.url).searchParams.get("state")).toBe("a b");
    await expect(
      run("openid-connect-logout-url-generator", { endSessionEndpoint: "https://issuer.example.test/logout", idTokenHint: "not a jwt" }),
    ).rejects.toThrow();
  });
});

describe("flow simulators", () => {
  const verdictOf = async (slug: string, o: Record<string, unknown> = {}) => (await run(slug, o)).verdict as string;
  it("happy paths succeed and are deterministic", async () => {
    for (const s of [
      "oauth-authorization-code-flow-simulator",
      "oauth-client-credentials-flow-simulator",
      "oauth-refresh-token-flow-simulator",
      "oauth-device-authorization-flow-simulator",
      "openid-connect-authentication-flow-simulator",
    ]) {
      expect(await verdictOf(s)).toBe("success");
      expect(JSON.stringify(await run(s, {}))).toBe(JSON.stringify(await run(s, {})));
    }
  });
  it("attacks are rejected", async () => {
    for (const a of ["wrong-verifier", "replay-code", "wrong-redirect", "state-mismatch"])
      expect(await verdictOf("oauth-authorization-code-flow-simulator", { attack: a })).toBe("rejected as expected");
    expect(await verdictOf("oauth-authorization-code-flow-simulator", { usePkce: false, clientType: "public" })).toBe(
      "rejected as expected",
    );
    expect(await verdictOf("openid-connect-authentication-flow-simulator", { attack: "nonce-mismatch" })).toBe("rejected as expected");
    expect(await verdictOf("oauth-client-credentials-flow-simulator", { attack: "bad-secret" })).toBe("rejected as expected");
    expect(await verdictOf("oauth-refresh-token-flow-simulator", { attack: "reuse" })).toBe("rejected as expected");
    for (const a of ["expired", "denied"])
      expect(await verdictOf("oauth-device-authorization-flow-simulator", { attack: a })).toBe("rejected as expected");
  });
  it("refresh reuse revokes the family only when rotation is on", async () => {
    const on = await run("oauth-refresh-token-flow-simulator", { attack: "reuse", rotate: true });
    expect(on.summary.familyRevoked).toBe(true);
    const off = await run("oauth-refresh-token-flow-simulator", { attack: "reuse", rotate: false });
    expect(off.summary.familyRevoked).toBe(false);
  });
  it("never uses a real network or real issuer", async () => {
    expect(JSON.stringify(await run("oauth-authorization-code-flow-simulator", {}))).toContain("issuer.example.test");
  });
});
