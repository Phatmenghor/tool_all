/* Known-answer tests (Task A04, batch 2): JWK/JWKS (16), Keys (7), and OAuth/OIDC (24) = 47 slugs.
 * Independent oracles: node:crypto (SHA-256, createPublicKey, X509 DER), RFC 7638 thumbprints, RFC 7636 Appendix B PKCE, OIDC Core 3.1.3.7. */
import { createHash, createPublicKey } from "node:crypto";
import { describe, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";
import { FX_CERT_PEM, FX_HS_SECRET, FX_JWKS_TEXT, FX_KEYS, FX_NOW } from "../core/fixtures";
import {
  FX_ACCESS_JWT,
  FX_ACCESS_TOKEN_VALUE,
  FX_ID_TOKEN,
  FX_ID_TOKEN_BAD,
  FX_OPAQUE_TOKEN,
} from "../core/oauth-fixtures";

const CAT = "jwt-tools";
const NOW = String(FX_NOW + 100);
const AUTH_EP = "https://issuer.example.test/authorize";
const TOKEN_EP = "https://issuer.example.test/token";
const REDIRECT = "https://app.example.test/callback";
// RFC 7636 Appendix B known-answer vector
const RFC7636_VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const RFC7636_S256_CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

type Rec = Record<string, unknown>;

async function runObj(slug: string, options: Rec = {}): Promise<Rec> {
  return (await run(CAT, slug, options)) as Rec;
}

function rfc7638ThumbprintSha256(jwk: Rec): string {
  let canonical: string;
  if (jwk.kty === "RSA") canonical = JSON.stringify({ e: jwk.e, kty: "RSA", n: jwk.n });
  else if (jwk.kty === "EC") canonical = JSON.stringify({ crv: jwk.crv, kty: "EC", x: jwk.x, y: jwk.y });
  else if (jwk.kty === "OKP") canonical = JSON.stringify({ crv: jwk.crv, kty: "OKP", x: jwk.x });
  else canonical = JSON.stringify({ k: jwk.k, kty: "oct" });
  return createHash("sha256").update(canonical, "utf8").digest("base64url");
}

describe("A04 JWT batch 2: JWK/JWKS (16), Keys (7), OAuth/OIDC (24)", () => {
  // ── JWK / JWKS (16) ────────────────────────────────────────────────────────────────
  kat(CAT, "jwk-generator", "rfc7517-rfc7638-thumbprint-and-node-crypto-oracle", async () => {
    const ec = await runObj("jwk-generator", { kty: "EC", curve: "P-256", use: "sig", alg: "ES256", kidMode: "thumbprint" });
    const pub = ec.publicJwk as Rec;
    expect(pub.kty).toBe("EC");
    expect(pub.crv).toBe("P-256");
    expect("d" in pub).toBe(false);
    const expectedTp = rfc7638ThumbprintSha256(pub);
    expect(ec.thumbprintSha256).toBe(expectedTp);
    expect(pub.kid).toBe(expectedTp);
    expect(createPublicKey(ec.publicPem as string).asymmetricKeyType).toBe("ec");
  });

  kat(CAT, "jwk-viewer", "rfc7638-thumbprint-and-private-redaction", async () => {
    const r = await runObj("jwk-viewer", { jwk: JSON.stringify(FX_KEYS.rsa.privateJwk) });
    const pub = r.publicJwk as Rec;
    expect("d" in pub).toBe(false);
    expect(r.thumbprintSha256).toBe(rfc7638ThumbprintSha256(FX_KEYS.rsa.publicJwk));
    expect((r.suggestions as string[]).some((s) => s.includes("private"))).toBe(true);
  });

  kat(CAT, "jwk-editor", "metadata-edit-and-strip-private", async () => {
    const r = await runObj("jwk-editor", {
      jwk: JSON.stringify(FX_KEYS.p256.privateJwk),
      kid: "p256-2030",
      use: "sig",
      alg: "ES256",
      stripPrivate: true,
    });
    const jwk = r.jwk as Rec;
    expect(jwk.kid).toBe("p256-2030");
    expect(jwk.use).toBe("sig");
    expect(jwk.alg).toBe("ES256");
    expect("d" in jwk).toBe(false);
    expect((r.validation as Rec).verdict).toBe("pass");
  });

  kat(CAT, "jwk-validator", "rfc7517-public-only-enforcement", async () => {
    const ok = await runObj("jwk-validator", { jwk: JSON.stringify(FX_KEYS.p256.publicJwk), publicOnly: true });
    expect(ok.verdict).toBe("pass");

    const bad = await runObj("jwk-validator", { jwk: JSON.stringify(FX_KEYS.rsa.privateJwk), publicOnly: true });
    expect(bad.verdict).toBe("fail");
  });

  kat(CAT, "jwks-generator", "rfc7517-jwks-public-private-split-and-thumbprint", async () => {
    const r = await runObj("jwks-generator", { algorithms: "ES256\nEdDSA", kidPrefix: "v1-" });
    expect(r.count).toBe(2);
    const pubKeys = (r.publicJwks as { keys: Rec[] }).keys;
    const privKeys = (r.privateJwks as { keys: Rec[] }).keys;
    expect(pubKeys.length).toBe(2);
    for (let i = 0; i < 2; i++) {
      expect("d" in pubKeys[i]).toBe(false);
      expect(typeof privKeys[i].d).toBe("string");
      expect(pubKeys[i].kid).toBe("v1-" + rfc7638ThumbprintSha256(pubKeys[i]));
    }
  });

  kat(CAT, "jwks-viewer", "jwks-inventory-and-private-detection", async () => {
    const r = await runObj("jwks-viewer", { jwks: FX_JWKS_TEXT });
    expect(r.keyCount).toBe(7);
    expect(r.privateKeys).toBe(0);

    const leaked = await runObj("jwks-viewer", {
      jwks: JSON.stringify({ keys: [FX_KEYS.p256.publicJwk, FX_KEYS.ed25519.privateJwk] }),
    });
    expect(leaked.privateKeys).toBe(1);
  });

  kat(CAT, "jwks-validator", "rfc7517-public-set-and-duplicate-kid-checks", async () => {
    const ok = await runObj("jwks-validator", { jwks: FX_JWKS_TEXT, publicOnly: true, requireKid: true });
    expect(ok.verdict).toBe("pass");

    const dup = await runObj("jwks-validator", {
      jwks: JSON.stringify({ keys: [FX_KEYS.rsa.privateJwk, { ...FX_KEYS.p256.publicJwk, kid: "demo-rsa" }] }),
      publicOnly: true,
      requireKid: true,
    });
    expect(dup.verdict).toBe("fail");
  });

  kat(CAT, "jwks-key-finder", "kid-and-token-header-matching", async () => {
    const byKid = await runObj("jwks-key-finder", { jwks: FX_JWKS_TEXT, kid: "demo-p256" });
    expect(byKid.matchCount).toBe(1);
    expect(byKid.ambiguous).toBe(false);
    expect((byKid.matches as Rec[])[0].kty).toBe("EC");

    const byTok = await runObj("jwks-key-finder", {
      jwks: FX_JWKS_TEXT,
      token: `${Buffer.from('{"alg":"EdDSA","kid":"demo-ed25519"}').toString("base64url")}.e30.`,
    });
    expect(byTok.matchCount).toBe(1);
    expect((byTok.matches as Rec[])[0].kid).toBe("demo-ed25519");

    const none = await runObj("jwks-key-finder", { jwks: FX_JWKS_TEXT, kid: "missing-kid" });
    expect(none.matchCount).toBe(0);
  });

  kat(CAT, "jwks-key-rotation-simulator", "publish-lead-vs-cache-ttl-rule", async () => {
    const safe = await runObj("jwks-key-rotation-simulator", {
      start: "2030-01-01T00:00:00Z",
      rotationDays: 30,
      publishLeadHours: 48,
      cacheTtlHours: 24,
      maxTokenLifetimeHours: 24,
      cycles: 3,
    });
    expect((safe.findings as { id: string; status: string }[]).find((f) => f.id === "publish-lead")?.status).toBe("pass");

    const unsafe = await runObj("jwks-key-rotation-simulator", {
      start: "2030-01-01T00:00:00Z",
      rotationDays: 7,
      publishLeadHours: 6,
      cacheTtlHours: 24,
      maxTokenLifetimeHours: 1,
      cycles: 2,
    });
    expect((unsafe.findings as { id: string; status: string }[]).find((f) => f.id === "publish-lead")?.status).toBe("fail");
  });

  kat(CAT, "jwk-key-id-generator", "rfc7638-thumbprint-and-date-kid-oracle", async () => {
    const tp = await runObj("jwk-key-id-generator", {
      method: "thumbprint-sha256",
      jwk: JSON.stringify(FX_KEYS.ed25519.publicJwk),
      prefix: "k-",
    });
    expect(tp.kid).toBe("k-" + rfc7638ThumbprintSha256(FX_KEYS.ed25519.publicJwk));

    const dt = await runObj("jwk-key-id-generator", { method: "date", prefix: "prod-", now: "2030-03-17T00:00:00Z" });
    expect(dt.kid).toBe("prod-2030-03-17");
  });

  kat(CAT, "x509-to-jwk-converter", "rfc7517-x5t-s256-and-spki-node-crypto-oracle", async () => {
    const r = await runObj("x509-to-jwk-converter", { certificate: FX_CERT_PEM, includeX5c: true });
    expect(r.count).toBe(1);
    const cert = (r.certificates as Rec[])[0];
    const jwk = cert.jwk as Rec;
    expect(jwk.kty).toBe("RSA");
    expect(jwk.n).toBe(FX_KEYS.rsa.publicJwk.n);
    // Independent x5t#S256 from certificate DER bytes
    const derB64 = FX_CERT_PEM.replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, "");
    const expectedX5tS256 = createHash("sha256").update(Buffer.from(derB64, "base64")).digest("base64url");
    expect(jwk["x5t#S256"]).toBe(expectedX5tS256);
    expect((jwk.x5c as string[])[0]).toBe(derB64);
  });

  kat(CAT, "jwk-key-comparison", "key-pair-vs-different-keys-oracle", async () => {
    const pair = await runObj("jwk-key-comparison", {
      jwk: JSON.stringify(FX_KEYS.p256.privateJwk),
      key2: JSON.stringify(FX_KEYS.p256.publicJwk),
    });
    expect(pair.sameKeyType).toBe(true);
    expect(pair.sameKeyMaterial).toBe(true);
    expect(pair.thumbprintsEqual).toBe(true);
    expect(String(pair.relationship)).toContain("key pair");

    const diff = await runObj("jwk-key-comparison", {
      jwk: JSON.stringify(FX_KEYS.rsa.publicJwk),
      key2: JSON.stringify(FX_KEYS.p256.publicJwk),
    });
    expect(diff.sameKeyMaterial).toBe(false);
    expect(diff.relationship).toBe("different keys");
  });

  kat(CAT, "rsa-jwk-generator", "node-crypto-rsa-2048-pem-and-thumbprint", async () => {
    const r = await runObj("rsa-jwk-generator", { bits: "2048", use: "sig", alg: "RS256" });
    const pub = r.publicJwk as Rec;
    expect(pub.kty).toBe("RSA");
    expect(r.thumbprintSha256).toBe(rfc7638ThumbprintSha256(pub));
    const keyObj = createPublicKey(r.publicPem as string);
    expect(keyObj.asymmetricKeyType).toBe("rsa");
    expect(keyObj.asymmetricKeyDetails?.modulusLength).toBe(2048);
  });

  kat(CAT, "ec-jwk-generator", "node-crypto-ec-p256-pem-and-thumbprint", async () => {
    const r = await runObj("ec-jwk-generator", { curve: "P-256", use: "sig", alg: "ES256" });
    const pub = r.publicJwk as Rec;
    expect(pub.kty).toBe("EC");
    expect(pub.crv).toBe("P-256");
    expect(r.thumbprintSha256).toBe(rfc7638ThumbprintSha256(pub));
    expect(createPublicKey(r.publicPem as string).asymmetricKeyType).toBe("ec");
  });

  kat(CAT, "okp-jwk-generator", "node-crypto-ed25519-pem-and-thumbprint", async () => {
    const r = await runObj("okp-jwk-generator", { curve: "Ed25519", use: "sig", alg: "EdDSA" });
    const pub = r.publicJwk as Rec;
    expect(pub.kty).toBe("OKP");
    expect(pub.crv).toBe("Ed25519");
    expect(r.thumbprintSha256).toBe(rfc7638ThumbprintSha256(pub));
    expect(createPublicKey(r.publicPem as string).asymmetricKeyType).toBe("ed25519");
  });

  kat(CAT, "symmetric-jwk-generator", "rfc7518-oct-key-length-and-thumbprint", async () => {
    const r = await runObj("symmetric-jwk-generator", { bits: 256, alg: "HS256" });
    const priv = r.privateJwk as Rec;
    expect(priv.kty).toBe("oct");
    expect(Buffer.from(priv.k as string, "base64url").length).toBe(32);
    expect(r.thumbprintSha256).toBe(rfc7638ThumbprintSha256(priv));
  });

  // ── Keys (7) ───────────────────────────────────────────────────────────────────────
  kat(CAT, "jwt-signing-key-generator", "alg-matched-key-generation-oracle", async () => {
    const es = await runObj("jwt-signing-key-generator", { algorithm: "ES256", kid: "sig-1" });
    expect((es.publicJwk as Rec).crv).toBe("P-256");
    expect(es.kid).toBe("sig-1");
    expect(createPublicKey(es.publicPem as string).asymmetricKeyType).toBe("ec");

    const hs = await runObj("jwt-signing-key-generator", { algorithm: "HS384" });
    expect(hs.bits).toBe(384);
    expect(Buffer.from((hs.jwk as Rec).k as string, "base64url").length).toBe(48);
  });

  kat(CAT, "jwt-verification-key-generator", "node-crypto-derived-public-pem-oracle", async () => {
    const r = await runObj("jwt-verification-key-generator", { key: FX_KEYS.p256.privatePem });
    expect(r.sourceHadPrivatePart).toBe(true);
    expect("d" in (r.publicJwk as Rec)).toBe(false);
    const expectedDer = createPublicKey(FX_KEYS.p256.privatePem).export({ type: "spki", format: "der" });
    const gotDer = createPublicKey(r.publicPem as string).export({ type: "spki", format: "der" });
    expect(Buffer.compare(gotDer, expectedDer)).toBe(0);
  });

  kat(CAT, "jwt-key-fingerprint-generator", "rfc7638-and-spki-sha256-node-crypto-oracle", async () => {
    const r = await runObj("jwt-key-fingerprint-generator", { key: FX_KEYS.rsa.publicPem, hash: "SHA-256" });
    expect(r.thumbprint).toBe(rfc7638ThumbprintSha256(FX_KEYS.rsa.publicJwk));
    const spkiDer = createPublicKey(FX_KEYS.rsa.publicPem).export({ type: "spki", format: "der" });
    const expectedHex = createHash("sha256")
      .update(spkiDer)
      .digest("hex")
      .replace(/(..)(?!$)/g, "$1:");
    expect(r.spkiSha256Hex).toBe(expectedHex);
  });

  kat(CAT, "jwt-key-strength-analyzer", "rfc7518-rsa-and-short-oct-strength", async () => {
    const rsa = await runObj("jwt-key-strength-analyzer", { key: JSON.stringify(FX_KEYS.rsa.publicJwk) });
    expect(rsa.bits).toBe(2048);
    expect(rsa.algorithms).toContain("RS256");

    const weak = await runObj("jwt-key-strength-analyzer", {
      key: JSON.stringify({ kty: "oct", k: Buffer.from("01234567").toString("base64url") }), // 64 bits: under every JOSE minimum
    });
    expect(weak.strength).toBe("weak");
  });

  kat(CAT, "jwt-secret-strength-analyzer", "rfc7518-3.2-hmac-secret-strength", async () => {
    const weak = await runObj("jwt-secret-strength-analyzer", { secret: "secret", algorithm: "HS256" });
    expect(weak.verdict).toBe("weak");
    expect(weak.secretShown).toBe(false);
    expect((weak.problems as string[]).length).toBeGreaterThanOrEqual(2);

    const strong = await runObj("jwt-secret-strength-analyzer", { secret: FX_HS_SECRET, algorithm: "HS256" });
    expect(strong.verdict).toBe("strong");
    expect(strong.bytes).toBe(Buffer.byteLength(FX_HS_SECRET, "utf8"));
  });

  kat(CAT, "jwt-signing-key-compatibility-checker", "curve-and-private-part-filtering", async () => {
    const p384Pub = await runObj("jwt-signing-key-compatibility-checker", { key: JSON.stringify(FX_KEYS.p384.publicJwk) });
    expect(p384Pub.verifyWith).toEqual(["ES384"]);
    expect(p384Pub.signWith).toEqual([]);

    const rsaPriv = await runObj("jwt-signing-key-compatibility-checker", { key: FX_KEYS.rsa.privatePem });
    expect(rsaPriv.signWith).toEqual(["RS256", "RS384", "RS512", "PS256", "PS384", "PS512"]);
  });

  kat(CAT, "jwt-public-and-private-key-matcher", "rfc7638-pair-match-and-mismatch", async () => {
    const ok = await runObj("jwt-public-and-private-key-matcher", {
      key: FX_KEYS.p256.privatePem,
      publicKey: FX_KEYS.p256.publicPem,
    });
    expect(ok.match).toBe(true);
    expect(ok.derivedThumbprint).toBe(rfc7638ThumbprintSha256(FX_KEYS.p256.publicJwk));

    const bad = await runObj("jwt-public-and-private-key-matcher", {
      key: JSON.stringify(FX_KEYS.ed25519.privateJwk),
      publicKey: JSON.stringify(FX_KEYS.ed448.publicJwk),
    });
    expect(bad.match).toBe(false);
  });

  // ── OAuth & OIDC (24) ──────────────────────────────────────────────────────────────
  kat(CAT, "oauth-access-token-inspector", "rfc9068-jwt-and-opaque-classification", async () => {
    const jwtAt = await runObj("oauth-access-token-inspector", { token: FX_ACCESS_JWT, now: NOW });
    expect(jwtAt.kind).toBe("jwt");
    expect(jwtAt.scopes).toEqual(["read:profile", "openid"]);
    expect((jwtAt.checks as { id: string; status: string }[]).find((c) => c.id === "typ")?.status).toBe("pass");

    const op = await runObj("oauth-access-token-inspector", { token: FX_OPAQUE_TOKEN, now: NOW });
    expect(op.kind).toBe("opaque");
    expect(op.length).toBe(FX_OPAQUE_TOKEN.length);
  });

  kat(CAT, "oauth-refresh-token-inspector", "opaque-recommended-vs-jwt-warning", async () => {
    const op = await runObj("oauth-refresh-token-inspector", { token: FX_OPAQUE_TOKEN, now: NOW });
    expect(op.kind).toBe("opaque");
    expect(op.length).toBe(FX_OPAQUE_TOKEN.length);

    const jwtRt = await runObj("oauth-refresh-token-inspector", { token: FX_ACCESS_JWT, now: NOW });
    expect(jwtRt.kind).toBe("jwt");
    expect((jwtRt.checks as { id: string; status: string }[]).find((c) => c.id === "refresh-jwt")?.status).toBe("warn");
  });

  kat(CAT, "oauth-token-response-viewer", "rfc6749-section-5-response-and-error", async () => {
    const ok = await runObj("oauth-token-response-viewer", {
      response: JSON.stringify({
        access_token: FX_ACCESS_JWT,
        token_type: "Bearer",
        expires_in: 900,
        id_token: FX_ID_TOKEN,
        scope: "openid read:profile",
      }),
      now: NOW,
    });
    expect(ok.isError).toBe(false);
    expect(ok.verdict).toBe("pass");
    expect(((ok.tokens as Rec).access_token as Rec).kind).toBe("jwt");

    const err = await runObj("oauth-token-response-viewer", {
      response: JSON.stringify({ error: "invalid_grant", error_description: "expired" }),
    });
    expect(err.isError).toBe(true);
  });

  kat(CAT, "oauth-scope-inspector", "rfc6749-3.3-scope-parsing-and-comparison", async () => {
    const r = await runObj("oauth-scope-inspector", {
      scope: "openid profile admin read:profile read:profile",
      granted: "openid read:profile",
    });
    expect(r.count).toBe(5);
    expect(r.unique).toBe(4);
    expect(r.openid).toBe(true);
    expect(((r.comparison as Rec).requestedOnly as string[]).sort()).toEqual(["admin", "profile"]);
    expect((r.comparison as Rec).grantedOnly).toEqual([]);
  });

  kat(CAT, "oauth-authorization-url-generator", "rfc7636-appendix-b-pkce-and-rfc3986-url", async () => {
    const r = await runObj("oauth-authorization-url-generator", {
      authEndpoint: AUTH_EP,
      clientId: "demo-client",
      redirectUri: REDIRECT,
      scope: "openid profile",
      state: "af0ifjsldkj",
      nonce: "n-0S6_WzA2Mj",
      codeVerifier: RFC7636_VERIFIER,
      codeMethod: "S256",
    });
    const u = new URL(r.url as string);
    expect(u.origin + u.pathname).toBe(AUTH_EP);
    expect(u.searchParams.get("code_challenge")).toBe(RFC7636_S256_CHALLENGE);
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("state")).toBe("af0ifjsldkj");
    expect(u.searchParams.get("redirect_uri")).toBe(REDIRECT);
  });

  kat(CAT, "oauth-authorization-request-builder", "rfc9126-par-and-rfc7636-checks", async () => {
    const r = await runObj("oauth-authorization-request-builder", {
      authEndpoint: AUTH_EP,
      clientId: "demo-client",
      redirectUri: REDIRECT,
      scope: "openid profile",
      state: "st-1",
      codeVerifier: RFC7636_VERIFIER,
      codeMethod: "S256",
    });
    expect(r.verdict).toBe("pass");
    expect((r.parameters as Rec).code_challenge).toBe(RFC7636_S256_CHALLENGE);
    expect(String(r.http)).toContain("GET /authorize?");
    expect(String((r.pushedAuthorizationRequest as Rec).body)).toContain(`code_challenge=${RFC7636_S256_CHALLENGE}`);
  });

  kat(CAT, "oauth-token-request-builder", "rfc6749-token-endpoint-requests", async () => {
    const ac = await runObj("oauth-token-request-builder", {
      tokenEndpoint: TOKEN_EP,
      grantType: "authorization_code",
      code: "auth-code-1",
      redirectUri: REDIRECT,
      codeVerifier: RFC7636_VERIFIER,
      clientAuth: "none",
    });
    expect(ac.grantType).toBe("authorization_code");
    expect(String(ac.http)).toContain("grant_type=authorization_code");
    expect(String(ac.http)).toContain(`code_verifier=${RFC7636_VERIFIER}`);

    const rf = await runObj("oauth-token-request-builder", {
      tokenEndpoint: TOKEN_EP,
      grantType: "refresh_token",
      refreshToken: "rt-123",
      clientAuth: "client_secret_basic",
    });
    expect(String(rf.curl)).toContain('-u "$CLIENT_ID:$CLIENT_SECRET"');
  });

  kat(CAT, "oauth-state-generator", "csprng-base64url-byte-length", async () => {
    const r = await runObj("oauth-state-generator", { bytes: 32, count: 3 });
    expect(r.bits).toBe(256);
    const vals = r.values as string[];
    expect(vals.length).toBe(3);
    expect(new Set(vals).size).toBe(3);
    for (const v of vals) expect(Buffer.from(v, "base64url").length).toBe(32);
  });

  kat(CAT, "oauth-nonce-generator", "csprng-base64url-byte-length", async () => {
    const r = await runObj("oauth-nonce-generator", { bytes: 16, count: 2 });
    expect(r.bits).toBe(128);
    const vals = r.values as string[];
    expect(vals.length).toBe(2);
    expect(new Set(vals).size).toBe(2);
    for (const v of vals) expect(Buffer.from(v, "base64url").length).toBe(16);
  });

  kat(CAT, "oauth-token-introspection-request-generator", "rfc7662-introspection-form-body", async () => {
    const r = await runObj("oauth-token-introspection-request-generator", {
      introspectionEndpoint: "https://issuer.example.test/introspect",
      token: FX_OPAQUE_TOKEN,
      tokenTypeHint: "access_token",
      clientAuth: "client_secret_basic",
    });
    expect(String(r.http)).toContain("POST /introspect HTTP/1.1");
    expect(String(r.http)).toContain(`token=${FX_OPAQUE_TOKEN}`);
    expect(String(r.http)).toContain("token_type_hint=access_token");
  });

  kat(CAT, "oauth-token-revocation-request-generator", "rfc7009-revocation-form-body", async () => {
    const r = await runObj("oauth-token-revocation-request-generator", {
      revocationEndpoint: "https://issuer.example.test/revoke",
      token: FX_OPAQUE_TOKEN,
      tokenTypeHint: "refresh_token",
      clientAuth: "client_secret_post",
    });
    expect(String(r.http)).toContain("POST /revoke HTTP/1.1");
    expect(String(r.http)).toContain(`token=${FX_OPAQUE_TOKEN}`);
    expect(String(r.http)).toContain("token_type_hint=refresh_token");
    expect(String(r.http)).toContain("client_secret=$CLIENT_SECRET");
  });

  kat(CAT, "oauth-client-credentials-request-generator", "rfc6749-4.4-and-rfc7523-private-key-jwt", async () => {
    const r = await runObj("oauth-client-credentials-request-generator", {
      tokenEndpoint: TOKEN_EP,
      clientAuth: "private_key_jwt",
      scope: "read:data write:data",
      audience: "https://api.example.test",
    });
    expect(String(r.http)).toContain("grant_type=client_credentials");
    expect(String(r.http)).toContain("client_assertion_type=urn%3Aietf%3Aparams%3Aoauth%3Aclient-assertion-type%3Ajwt-bearer");
    expect(String(r.http)).toContain("scope=read%3Adata%20write%3Adata");
  });

  kat(CAT, "oauth-authorization-code-flow-simulator", "rfc6749-pkce-and-replay-code-rejection", async () => {
    const ok = await runObj("oauth-authorization-code-flow-simulator", { seed: "demo", attack: "none" });
    expect(ok.verdict).toBe("success");
    expect((ok.summary as Rec).pkce).toBe(true);

    const replay = await runObj("oauth-authorization-code-flow-simulator", { seed: "demo", attack: "replay-code" });
    expect(replay.verdict).toBe("rejected as expected");
    expect((replay.summary as Rec).reason).toBe("code replay");
  });

  kat(CAT, "oauth-client-credentials-flow-simulator", "rfc6749-4.4-no-refresh-and-bad-secret", async () => {
    const ok = await runObj("oauth-client-credentials-flow-simulator", { seed: "demo", attack: "none" });
    expect(ok.verdict).toBe("success");
    expect((ok.summary as Rec).refreshToken).toBe(false);

    const bad = await runObj("oauth-client-credentials-flow-simulator", { seed: "demo", attack: "bad-secret" });
    expect(bad.verdict).toBe("rejected as expected");
  });

  kat(CAT, "oauth-refresh-token-flow-simulator", "rfc9700-rotation-and-reuse-revocation", async () => {
    const ok = await runObj("oauth-refresh-token-flow-simulator", { seed: "demo", attack: "none", rotate: true });
    expect(ok.verdict).toBe("success");

    const reuse = await runObj("oauth-refresh-token-flow-simulator", { seed: "demo", attack: "reuse", rotate: true });
    expect(reuse.verdict).toBe("rejected as expected");
    expect((reuse.summary as Rec).familyRevoked).toBe(true);
  });

  kat(CAT, "oauth-device-authorization-flow-simulator", "rfc8628-polling-slow-down-and-denied", async () => {
    const slow = await runObj("oauth-device-authorization-flow-simulator", { seed: "demo", attack: "poll-too-fast" });
    expect(slow.verdict).toBe("success");
    expect((slow.timeline as { action: string }[]).some((e) => e.action === "400 slow_down")).toBe(true);

    const denied = await runObj("oauth-device-authorization-flow-simulator", { seed: "demo", attack: "denied" });
    expect(denied.verdict).toBe("rejected as expected");
    expect((denied.summary as Rec).reason).toBe("access_denied");
  });

  kat(CAT, "openid-connect-id-token-decoder", "oidc-core-required-claims-decode", async () => {
    const r = await runObj("openid-connect-id-token-decoder", { token: FX_ID_TOKEN, now: NOW });
    expect((r.verification as Rec).performed).toBe(false);
    expect(r.missingRequiredClaims).toEqual([]);
    expect((r.claims as { claim: string; value: unknown }[]).find((c) => c.claim === "sub")?.value).toBe("user-1234");
  });

  kat(CAT, "openid-connect-id-token-validator", "oidc-core-3.1.3.7-sig-nonce-at-hash-oracle", async () => {
    const pass = await runObj("openid-connect-id-token-validator", {
      token: FX_ID_TOKEN,
      expectedIssuer: "https://issuer.example.test",
      clientId: "demo-client",
      nonce: "n-0S6_WzA2Mj",
      key: FX_HS_SECRET,
      accessToken: FX_ACCESS_TOKEN_VALUE,
      now: NOW,
    });
    expect(pass.verdict).toBe("pass");
    expect((pass.signature as Rec).verified).toBe(true);
    expect((pass.checks as { id: string; status: string }[]).find((c) => c.id === "at_hash")?.status).toBe("pass");

    const noKey = await runObj("openid-connect-id-token-validator", {
      token: FX_ID_TOKEN,
      expectedIssuer: "https://issuer.example.test",
      clientId: "demo-client",
      nonce: "n-0S6_WzA2Mj",
      now: NOW,
    });
    expect(noKey.verdict).toBe("incomplete");

    const bad = await runObj("openid-connect-id-token-validator", {
      token: FX_ID_TOKEN_BAD,
      expectedIssuer: "https://issuer.example.test",
      clientId: "demo-client",
      nonce: "n-0S6_WzA2Mj",
      key: FX_HS_SECRET,
      now: NOW,
    });
    expect(bad.verdict).toBe("fail");
  });

  kat(CAT, "openid-connect-discovery-document-viewer", "oidc-discovery-endpoint-and-capability-extraction", async () => {
    const doc = {
      issuer: "https://issuer.example.test",
      authorization_endpoint: AUTH_EP,
      token_endpoint: TOKEN_EP,
      jwks_uri: "https://issuer.example.test/jwks.json",
      end_session_endpoint: "https://issuer.example.test/logout",
      code_challenge_methods_supported: ["S256"],
    };
    const r = await runObj("openid-connect-discovery-document-viewer", { document: JSON.stringify(doc) });
    expect(r.issuer).toBe("https://issuer.example.test");
    expect((r.capabilities as Rec).pkceS256).toBe(true);
    expect((r.capabilities as Rec).logout).toBe(true);
    expect((r.endpoints as Rec).jwks_uri).toBe(doc.jwks_uri);
  });

  kat(CAT, "openid-connect-discovery-document-validator", "oidc-discovery-1.0-section-3-validation", async () => {
    const goodDoc = {
      issuer: "https://issuer.example.test",
      authorization_endpoint: AUTH_EP,
      token_endpoint: TOKEN_EP,
      jwks_uri: "https://issuer.example.test/jwks.json",
      response_types_supported: ["code"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256", "ES256"],
      code_challenge_methods_supported: ["S256"],
    };
    const ok = await runObj("openid-connect-discovery-document-validator", {
      document: JSON.stringify(goodDoc),
      expectedIssuer: "https://issuer.example.test",
    });
    expect(ok.verdict).toBe("pass");

    const bad = await runObj("openid-connect-discovery-document-validator", {
      document: JSON.stringify({ issuer: "http://issuer.example.test/?x=1", response_types_supported: ["code"] }),
      expectedIssuer: "https://issuer.example.test",
    });
    expect(bad.verdict).toBe("fail");
  });

  kat(CAT, "openid-connect-userinfo-response-viewer", "oidc-core-5.3.2-sub-match-and-type-checks", async () => {
    const r = await runObj("openid-connect-userinfo-response-viewer", {
      response: JSON.stringify({
        sub: "user-1234",
        name: "Demo",
        email: "demo@example.test",
        email_verified: "true",
      }),
      userinfoSub: "user-1234",
    });
    const checks = r.checks as { id: string; status: string }[];
    expect(checks.find((c) => c.id === "sub-match")?.status).toBe("pass");
    expect(checks.find((c) => c.id === "type-email_verified")?.status).toBe("warn");
    expect((r.claimsByScope as Rec).email).toEqual(["email", "email_verified"]);

    const mismatch = await runObj("openid-connect-userinfo-response-viewer", {
      response: JSON.stringify({ sub: "other-user" }),
      userinfoSub: "user-1234",
    });
    expect((mismatch.checks as { id: string; status: string }[]).find((c) => c.id === "sub-match")?.status).toBe("fail");
  });

  kat(CAT, "openid-connect-claims-inspector", "oidc-standard-vs-custom-and-pii-classification", async () => {
    const r = await runObj("openid-connect-claims-inspector", {
      claimsInput: JSON.stringify({
        sub: "u1",
        email: "a@example.test",
        email_verified: "yes",
        "https://example.test/roles": ["admin"],
      }),
    });
    expect(r.standard).toEqual(["sub", "email", "email_verified"]);
    expect(r.custom).toEqual(["https://example.test/roles"]);
    expect(r.personalData).toEqual(["email"]);
    expect((r.typeWarnings as string[]).length).toBe(1);
  });

  kat(CAT, "openid-connect-logout-url-generator", "oidc-rp-initiated-logout-url-encoding", async () => {
    const r = await runObj("openid-connect-logout-url-generator", {
      endSessionEndpoint: "https://issuer.example.test/logout",
      idTokenHint: FX_ID_TOKEN,
      postLogoutRedirectUri: "https://app.example.test/signed-out",
      state: "st-logout-1",
    });
    const u = new URL(r.url as string);
    expect(u.origin + u.pathname).toBe("https://issuer.example.test/logout");
    expect(u.searchParams.get("id_token_hint")).toBe(FX_ID_TOKEN);
    expect(u.searchParams.get("post_logout_redirect_uri")).toBe("https://app.example.test/signed-out");
    expect(u.searchParams.get("state")).toBe("st-logout-1");
    // Parameter summary must mask the raw token
    expect((r.parameters as Rec).id_token_hint).not.toBe(FX_ID_TOKEN);
  });

  kat(CAT, "openid-connect-authentication-flow-simulator", "oidc-code-pkce-and-nonce-mismatch", async () => {
    const ok = await runObj("openid-connect-authentication-flow-simulator", { seed: "demo", attack: "none" });
    expect(ok.verdict).toBe("success");
    expect((ok.summary as Rec).oidc).toBe(true);

    const badNonce = await runObj("openid-connect-authentication-flow-simulator", { seed: "demo", attack: "nonce-mismatch" });
    expect(badNonce.verdict).toBe("rejected as expected");
    expect((badNonce.summary as Rec).reason).toBe("nonce mismatch");
  });
});
