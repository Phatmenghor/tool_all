/* Known-answer tests (Task A04, batch 1): JWT decode/validate/algorithm, claims/lifecycle, JWS, and JWE tools (40 slugs).
 * Independent oracles: node:crypto HMAC/RSA/SHA-256 primitives, jose independent decrypt/verify, and RFC 7515/7516/7518/7519/7797/9068 rules. */
import { createHash, createHmac, verify as cryptoVerify, createPublicKey } from "node:crypto";
import * as jose from "jose";
import { describe, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";
import { FX_HS_SECRET, FX_JWKS_TEXT, FX_KEYS, FX_NOW, FX_PAYLOAD, FX_TOKENS } from "../core/fixtures";
import { JWE_KEYS, JWE_PASSWORD, JWE_PLAINTEXT, JWE_TOKENS } from "../core/jwe-fixtures";
import {
  JWS_COMPACT,
  JWS_DETACHED,
  JWS_DETACHED_TEXT,
  JWS_GENERAL,
  JWS_TEXT,
  JWS_UNENCODED,
  JWS_UNENCODED_TEXT,
} from "../core/jws-fixtures";

const CAT = "jwt-tools";
const NOW = String(FX_NOW + 600);
const ISS = "https://issuer.example.test";
const AUD = "https://api.example.test";

type Rec = Record<string, unknown>;

async function runObj(slug: string, options: Rec = {}): Promise<Rec> {
  const out = await run(CAT, slug, options);
  if (typeof out === "string") return JSON.parse(out) as Rec;
  return out as Rec;
}

function hmacSha256B64u(secret: string, signingInput: string): string {
  return createHmac("sha256", Buffer.from(secret, "utf8")).update(signingInput, "ascii").digest("base64url");
}

function oidcHalfHashSha256(value: string): string {
  const digest = createHash("sha256").update(value, "ascii").digest();
  return digest.subarray(0, digest.length / 2).toString("base64url");
}

describe("A04 JWT batch 1: decode/validate/alg (6), claims/lifecycle (14), JWS (7), JWE (13)", () => {
  // ── Decode / Validate / Algorithm (6) ──────────────────────────────────────────────
  kat(CAT, "jwt-token-formatter", "rfc7519-json-format-and-sort", async () => {
    const out = (await run(CAT, "jwt-token-formatter", {
      token: FX_TOKENS.HS256,
      indent: 2,
      sortKeys: true,
      reencode: true,
    })) as string;
    expect(out).toContain("// header");
    expect(out).toContain("// payload");
    expect(out).toContain("// signature (not verified)");
    // With sortKeys: true, "aud" must appear before "exp" and "iss" in formatted payload
    const audIdx = out.indexOf('"aud"');
    const expIdx = out.indexOf('"exp"');
    const issIdx = out.indexOf('"iss"');
    expect(audIdx).toBeGreaterThan(0);
    expect(audIdx).toBeLessThan(expIdx);
    expect(expIdx).toBeLessThan(issIdx);
    // Re-encoded token must carry 3 dot-separated parts with original signature preserved
    const reencodedLine = out.trim().split("\n").pop()!;
    const parts = reencodedLine.split(".");
    expect(parts.length).toBe(3);
    expect(parts[2]).toBe(FX_TOKENS.HS256.split(".")[2]);
    const decodedPayload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as Rec;
    expect(Object.keys(decodedPayload)).toEqual([...Object.keys(FX_PAYLOAD)].sort());
  });

  kat(CAT, "jwt-header-validator", "rfc7515-header-checks", async () => {
    const ok = await runObj("jwt-header-validator", { token: FX_TOKENS.RS256, allowedAlgorithms: "RS256,ES256" });
    expect(ok.verdict).toBe("pass");
    expect((ok.header as Rec).alg).toBe("RS256");

    const bad = await runObj("jwt-header-validator", { token: FX_TOKENS.none, allowedAlgorithms: "HS256,RS256" });
    expect(bad.verdict).toBe("fail");
    const ids = (bad.checks as { id: string; status: string }[]).filter((c) => c.status === "fail").map((c) => c.id);
    expect(ids.length).toBeGreaterThan(0);
  });

  kat(CAT, "jwt-payload-validator", "rfc7519-payload-type-checks", async () => {
    const ok = await runObj("jwt-payload-validator", { token: FX_TOKENS.HS256 });
    expect(ok.verdict).toBe("pass");
    expect(ok.claimNames).toEqual(Object.keys(FX_PAYLOAD));

    // Millisecond exp must be flagged
    const msTok = `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(
      JSON.stringify({ sub: "u1", exp: (FX_NOW + 3600) * 1000 }),
    ).toString("base64url")}.${Buffer.alloc(32, 1).toString("base64url")}`;
    const bad = await runObj("jwt-payload-validator", { token: msTok });
    expect(["fail", "warn"]).toContain(bad.verdict);
  });

  kat(CAT, "jwt-clock-skew-validator", "rfc7519-skew-boundary-arithmetic", async () => {
    // FX_TOKENS.HS256 has nbf=1900000000, exp=1900003600. At now=FX_NOW-12, nbf needs 12s skew.
    const r = await runObj("jwt-clock-skew-validator", {
      token: FX_TOKENS.HS256,
      now: String(FX_NOW - 12),
      clockSkew: 30,
    });
    const claims = r.claims as { claim: string; atZeroSkew: string; atYourSkew: string; skewNeeded: number }[];
    const nbfRow = claims.find((c) => c.claim === "nbf")!;
    expect(nbfRow.atZeroSkew).toBe("fail");
    expect(nbfRow.atYourSkew).toBe("pass");
    expect(nbfRow.skewNeeded).toBe(12);

    // At clockSkew=5 (< 12), nbf must still fail
    const rFail = await runObj("jwt-clock-skew-validator", {
      token: FX_TOKENS.HS256,
      now: String(FX_NOW - 12),
      clockSkew: 5,
    });
    expect(rFail.verdict).toBe("fail");
  });

  kat(CAT, "jwt-signing-algorithm-comparison", "rfc7518-8037-algorithm-table", async () => {
    const all = await runObj("jwt-signing-algorithm-comparison", { rsaBits: 3072 });
    expect(all.count).toBe(14);
    const algs = all.algorithms as Rec[];
    const es256 = algs.find((a) => a.algorithm === "ES256")!;
    const rs256 = algs.find((a) => a.algorithm === "RS256")!;
    const hs512 = algs.find((a) => a.algorithm === "HS512")!;
    expect(es256.signatureBytes).toBe(64);
    expect(rs256.signatureBytes).toBe(384); // 3072 / 8
    expect(hs512.signatureBytes).toBe(64);

    const subset = await runObj("jwt-signing-algorithm-comparison", { algorithms: "ES256,EdDSA" });
    expect(subset.count).toBe(2);
  });

  kat(CAT, "jwt-algorithm-compatibility-checker", "rfc7518-key-algorithm-matrix", async () => {
    const p256 = await runObj("jwt-algorithm-compatibility-checker", { key: JSON.stringify(FX_KEYS.p256.publicJwk) });
    expect(p256.keys).toBe(1);
    const first = (p256.results as Rec[])[0];
    expect(first.compatibleAlgorithms).toEqual(["ES256"]);

    // Algorithm confusion check: HS256 token against RSA key must not fit and must warn
    const conf = await runObj("jwt-algorithm-compatibility-checker", {
      key: JSON.stringify(FX_KEYS.rsa.publicJwk),
      token: FX_TOKENS.HS256,
      algorithms: "RS256,PS256,HS256",
    });
    const tok = conf.token as Rec;
    expect(tok.headerAlg).toBe("HS256");
    expect(tok.fitsFirstKey).toBe(false);
    expect(String(tok.warning)).toContain("algorithm-confusion");
  });

  // ── Claims & Lifecycle (14) ────────────────────────────────────────────────────────
  kat(CAT, "jwt-claims-generator", "rfc7519-registered-claims-arithmetic", async () => {
    const r = await runObj("jwt-claims-generator", {
      issuer: ISS,
      subject: "alice",
      audience: "https://a.example.test, https://b.example.test",
      scope: "read write",
      expiresIn: "15m",
      notBefore: "30s",
      addJti: true,
      now: String(FX_NOW),
    });
    const c = r.claims as Rec;
    expect(c.iss).toBe(ISS);
    expect(c.sub).toBe("alice");
    expect(c.aud).toEqual(["https://a.example.test", "https://b.example.test"]);
    expect(c.iat).toBe(FX_NOW);
    expect(c.nbf).toBe(FX_NOW + 30);
    expect(c.exp).toBe(FX_NOW + 900);
    expect(typeof c.jti).toBe("string");
    expect(JSON.parse(r.json as string)).toEqual(c);
  });

  kat(CAT, "jwt-claims-editor", "claim-add-change-remove-diff", async () => {
    const r = await runObj("jwt-claims-editor", {
      claims: FX_TOKENS.HS256,
      set: JSON.stringify({ sub: "bob", role: "editor" }),
      remove: "scope, jti",
      now: NOW,
    });
    const after = r.after as Rec;
    const changes = r.changes as { added: string[]; changed: string[]; removed: string[] };
    expect(after.sub).toBe("bob");
    expect(after.role).toBe("editor");
    expect("scope" in after).toBe(false);
    expect("jti" in after).toBe(false);
    expect(changes.added).toEqual(["role"]);
    expect(changes.changed).toEqual(["sub"]);
    expect(changes.removed.sort()).toEqual(["jti", "scope"]);
  });

  kat(CAT, "jwt-custom-claims-generator", "rfc7519-private-namespacing-and-guard", async () => {
    const r = await runObj("jwt-custom-claims-generator", {
      claimLines: 'tenant=acme\nroles=["admin"]\niss=evil\nemail=a@example.test',
      namespace: "https://example.test/claims/",
      namespaceMode: "auto",
    });
    const c = r.claims as Rec;
    // Private non-IANA claim gets namespaced; IANA public claims (roles, email) stay bare; registered iss is rejected
    expect(c["https://example.test/claims/tenant"]).toBe("acme");
    expect(c.roles).toEqual(["admin"]);
    expect(c.email).toBe("a@example.test");
    expect("iss" in c).toBe(false);
    expect((r.rejected as Rec[]).some((x) => x.line === "iss")).toBe(true);
  });

  kat(CAT, "jwt-registered-claims-inspector", "rfc7519-seven-registered-claims", async () => {
    const r = await runObj("jwt-registered-claims-inspector", { token: FX_TOKENS.HS256, now: NOW });
    expect(r.missing).toEqual([]);
    expect(r.typeProblems).toEqual([]);
    expect(r.customClaims).toEqual(["scope"]);

    const bad = await runObj("jwt-registered-claims-inspector", {
      token: JSON.stringify({ iss: 123, sub: "u", exp: 1900003600000 }),
      now: NOW,
    });
    expect(bad.typeProblems).toEqual(["iss", "exp"]);
    expect(bad.missing).toEqual(["aud", "nbf", "iat", "jti"]);
  });

  kat(CAT, "jwt-claims-comparison", "claim-diff-and-ignore-list", async () => {
    const diff = await runObj("jwt-claims-comparison", { token: FX_TOKENS.HS256, token2: FX_TOKENS.expired });
    expect(diff.identical).toBe(false);
    const changedNames = ((diff.claims as Rec).changed as { claim: string }[]).map((x) => x.claim).sort();
    expect(changedNames).toEqual(["exp", "iat", "nbf"]);

    const ignored = await runObj("jwt-claims-comparison", {
      token: FX_TOKENS.HS256,
      token2: FX_TOKENS.expired,
      ignore: "iat,nbf,exp",
    });
    expect(ignored.identical).toBe(true);
  });

  kat(CAT, "jwt-claims-extractor", "nested-path-extraction-and-proto-guard", async () => {
    const r = await runObj("jwt-claims-extractor", {
      token: JSON.stringify({ sub: "u1", realm_access: { roles: ["admin", "user"] }, aud: ["api-a", "api-b"] }),
      paths: "sub\nrealm_access.roles[0]\naud[1]\nmissing.key\n__proto__.polluted",
    });
    expect(r.values).toEqual({
      sub: "u1",
      "realm_access.roles[0]": "admin",
      "aud[1]": "api-b",
    });
    expect(r.missing).toEqual(["missing.key", "__proto__.polluted"]);
  });

  kat(CAT, "jwt-access-token-generator", "rfc9068-and-node-crypto-hmac-oracle", async () => {
    const r = await runObj("jwt-access-token-generator", {
      algorithm: "HS256",
      key: FX_HS_SECRET,
      issuer: ISS,
      subject: "user-42",
      audience: AUD,
      scope: "read:orders",
      clientId: "web-app",
      expiresIn: "15m",
      jti: "at-42",
      typ: "at+jwt",
      now: String(FX_NOW),
    });
    const token = r.token as string;
    const [h, p, s] = token.split(".");
    expect(JSON.parse(Buffer.from(h, "base64url").toString("utf8"))).toEqual({ alg: "HS256", typ: "at+jwt" });
    const payload = JSON.parse(Buffer.from(p, "base64url").toString("utf8")) as Rec;
    expect(payload).toMatchObject({
      iss: ISS,
      sub: "user-42",
      aud: AUD,
      client_id: "web-app",
      scope: "read:orders",
      iat: FX_NOW,
      exp: FX_NOW + 900,
      jti: "at-42",
    });
    expect(s).toBe(hmacSha256B64u(FX_HS_SECRET, `${h}.${p}`));
  });

  kat(CAT, "jwt-refresh-token-generator", "node-crypto-sha256-and-hmac-oracle", async () => {
    const opaque = await runObj("jwt-refresh-token-generator", {
      refreshKind: "opaque",
      family: "fam-1",
      refreshExpiresIn: "7d",
      now: String(FX_NOW),
    });
    const rawToken = opaque.token as string;
    expect(Buffer.from(rawToken, "base64url").length).toBe(32);
    const expectedHash = createHash("sha256").update(rawToken, "utf8").digest("base64url");
    expect((opaque.storeOnServer as Rec).sha256Base64url).toBe(expectedHash);

    const jwtRef = await runObj("jwt-refresh-token-generator", {
      refreshKind: "jwt",
      algorithm: "HS256",
      key: FX_HS_SECRET,
      family: "fam-2",
      jti: "ref-1",
      refreshExpiresIn: "1d",
      now: String(FX_NOW),
    });
    const [h, p, s] = (jwtRef.token as string).split(".");
    expect(s).toBe(hmacSha256B64u(FX_HS_SECRET, `${h}.${p}`));
    expect(JSON.parse(Buffer.from(p, "base64url").toString("utf8"))).toMatchObject({ fam: "fam-2", use: "refresh", exp: FX_NOW + 86400 });
  });

  kat(CAT, "jwt-id-token-generator", "oidc-core-3.1.3.6-at-hash-c-hash-and-sig-oracle", async () => {
    const accessToken = "jHkWEdUXMU1BwAsC4vtUsZwnNvTIxEl0z9K3vx5KF0Y";
    const authCode = "Qcb0Orv1zh30vL1MPRsbm-diHiMwcLyZvn1arpZv-Jxf_11jnpEX3Tgfvk";
    const r = await runObj("jwt-id-token-generator", {
      algorithm: "RS256",
      key: FX_KEYS.rsa.privatePem,
      issuer: ISS,
      subject: "user-1234",
      audience: "s6BhdRkqt3",
      nonce: "n-0S6_WzA2Mj",
      accessToken,
      authCode,
      expiresIn: "10m",
      now: String(FX_NOW),
    });
    expect(r.requiredClaimsPresent).toBe(true);
    const token = r.token as string;
    const [h, p, s] = token.split(".");
    const payload = JSON.parse(Buffer.from(p, "base64url").toString("utf8")) as Rec;
    // Independent OIDC Core 3.1.3.6 left-half SHA-256 hash oracle
    expect(payload.at_hash).toBe(oidcHalfHashSha256(accessToken));
    expect(payload.c_hash).toBe(oidcHalfHashSha256(authCode));
    // Independent Node RSA-SHA256 verification oracle
    const ok = cryptoVerify(
      "RSA-SHA256",
      Buffer.from(`${h}.${p}`, "ascii"),
      createPublicKey(FX_KEYS.rsa.publicPem),
      Buffer.from(s, "base64url"),
    );
    expect(ok).toBe(true);
  });

  kat(CAT, "jwt-token-pair-generator", "oauth2-response-and-node-crypto-hmac-oracle", async () => {
    const r = await runObj("jwt-token-pair-generator", {
      algorithm: "HS256",
      key: FX_HS_SECRET,
      issuer: ISS,
      subject: "user-1234",
      audience: AUD,
      scope: "read:profile",
      accessExpiresIn: "15m",
      refreshExpiresIn: "7d",
      refreshKind: "opaque",
      family: "fam-pair",
      jti: "pair-1",
      now: String(FX_NOW),
    });
    const resp = r.response as Rec;
    expect(resp.token_type).toBe("Bearer");
    expect(resp.expires_in).toBe(900);
    expect(r.refreshExpiresIn).toBe(7 * 86400);
    const [h, p, s] = (resp.access_token as string).split(".");
    expect(s).toBe(hmacSha256B64u(FX_HS_SECRET, `${h}.${p}`));
    expect(Buffer.from(resp.refresh_token as string, "base64url").length).toBe(32);
  });

  kat(CAT, "jwt-token-refresh-simulator", "lifecycle-expiry-and-refresh-state-machine", async () => {
    const r = await runObj("jwt-token-refresh-simulator", {
      accessTtl: "10m",
      refreshTtl: "7d",
      rotate: true,
      reuseDetection: true,
      now: String(FX_NOW),
      script: "login\ncall\nwait 11m\ncall\nrefresh\ncall",
    });
    const tl = r.timeline as { command: string; outcome: string }[];
    expect(tl.map((e) => e.outcome)).toEqual(["ok", "ok", "info", "rejected", "ok", "ok"]);
  });

  kat(CAT, "jwt-token-revocation-simulator", "jti-denylist-and-session-logout-oracle", async () => {
    const r = await runObj("jwt-token-revocation-simulator", {
      now: String(FX_NOW),
      script: "login\ncall\nrevoke-access\ncall\nrefresh\ncall\nlogout\ncall\nrefresh",
    });
    const tl = r.timeline as { command: string; outcome: string }[];
    // call ok -> revoke ok -> call rejected -> refresh ok -> call ok -> logout ok -> call rejected -> refresh rejected
    expect(tl.map((e) => e.outcome)).toEqual(["ok", "ok", "ok", "rejected", "ok", "ok", "ok", "rejected", "rejected"]);
  });

  kat(CAT, "jwt-token-rotation-simulator", "rfc9700-reuse-detection-revokes-family", async () => {
    const withReuse = await runObj("jwt-token-rotation-simulator", {
      rotate: true,
      reuseDetection: true,
      now: String(FX_NOW),
      script: "login\nrefresh\nreplay-refresh\ncall\nrefresh",
    });
    const tl1 = withReuse.timeline as { outcome: string; detail: string }[];
    expect(tl1[2].outcome).toBe("rejected");
    expect(tl1[2].detail).toContain("reuse detected");
    expect(tl1[3].outcome).toBe("rejected");
    expect(tl1[4].outcome).toBe("rejected");

    const noReuse = await runObj("jwt-token-rotation-simulator", {
      rotate: true,
      reuseDetection: false,
      now: String(FX_NOW),
      script: "login\nrefresh\nreplay-refresh",
    });
    expect((noReuse.timeline as { outcome: string }[])[2].outcome).toBe("ok");
  });

  kat(CAT, "jwt-session-lifecycle-simulator", "refresh-ttl-expiry-forces-relogin", async () => {
    const r = await runObj("jwt-session-lifecycle-simulator", {
      accessTtl: "15m",
      refreshTtl: "1d",
      now: String(FX_NOW),
      script: "login\nwait 2d\nrefresh\ncall\nlogin\ncall",
    });
    const tl = r.timeline as { outcome: string }[];
    expect(tl.map((e) => e.outcome)).toEqual(["ok", "info", "rejected", "rejected", "ok", "ok"]);
  });

  // ── JWS (7) ────────────────────────────────────────────────────────────────────────
  kat(CAT, "jws-decoder", "rfc7515-compact-and-general-json-decode", async () => {
    const c = await runObj("jws-decoder", { jws: JWS_COMPACT });
    expect(c.serialization).toBe("compact");
    expect(c.signatureCount).toBe(1);
    expect((c.payload as Rec).text).toBe(JWS_TEXT);
    expect((c.verification as Rec).performed).toBe(false);

    const g = await runObj("jws-decoder", { jws: JWS_GENERAL });
    expect(g.serialization).toBe("general");
    expect(g.signatureCount).toBe(3);
  });

  kat(CAT, "jws-signature-generator", "rfc7515-node-crypto-hmac-oracle", async () => {
    const hdr = '{"alg":"HS256","typ":"JWT"}';
    const r = await runObj("jws-signature-generator", {
      protectedHeader: hdr,
      payload: JWS_TEXT,
      secret: FX_HS_SECRET,
    });
    const hB64 = Buffer.from(hdr, "utf8").toString("base64url");
    const pB64 = Buffer.from(JWS_TEXT, "utf8").toString("base64url");
    expect(r.protectedHeaderBase64url).toBe(hB64);
    expect(r.signature).toBe(hmacSha256B64u(FX_HS_SECRET, `${hB64}.${pB64}`));
    expect(r.signatureBytes).toBe(32);
  });

  kat(CAT, "jws-signature-validator", "rfc7515-valid-and-alg-mismatch-rejection", async () => {
    const [h, p, s] = JWS_COMPACT.split(".");
    const ok = await runObj("jws-signature-validator", {
      signingInput: `${h}.${p}`,
      signature: s,
      algorithm: "HS256",
      secret: FX_HS_SECRET,
    });
    expect(ok.signatureValid).toBe(true);

    const wrongAlg = await runObj("jws-signature-validator", {
      signingInput: `${h}.${p}`,
      signature: s,
      algorithm: "HS384",
      secret: FX_HS_SECRET,
    });
    expect(wrongAlg.signatureValid).toBe(false);
  });

  kat(CAT, "jws-detached-payload-generator", "rfc7515-appendix-f-and-rfc7797-node-crypto-oracle", async () => {
    const r1 = await runObj("jws-detached-payload-generator", {
      payload: JWS_DETACHED_TEXT,
      algorithm: "HS256",
      mode: "rfc7515",
      secret: FX_HS_SECRET,
    });
    const [h1, empty1, s1] = (r1.jws as string).split(".");
    expect(empty1).toBe("");
    expect(s1).toBe(hmacSha256B64u(FX_HS_SECRET, `${h1}.${Buffer.from(JWS_DETACHED_TEXT, "utf8").toString("base64url")}`));

    const r2 = await runObj("jws-detached-payload-generator", {
      payload: JWS_UNENCODED_TEXT,
      algorithm: "HS256",
      mode: "rfc7797",
      secret: FX_HS_SECRET,
    });
    const [h2, empty2, s2] = (r2.jws as string).split(".");
    expect(empty2).toBe("");
    expect(r2.protectedHeader).toMatchObject({ alg: "HS256", b64: false, crit: ["b64"] });
    // RFC 7797 signs raw unencoded payload directly after '.'
    expect(s2).toBe(hmacSha256B64u(FX_HS_SECRET, `${h2}.${JWS_UNENCODED_TEXT}`));
  });

  kat(CAT, "jws-detached-payload-validator", "rfc7515-and-rfc7797-detached-verification", async () => {
    const ok1 = await runObj("jws-detached-payload-validator", {
      jws: JWS_DETACHED,
      payload: JWS_DETACHED_TEXT,
      secret: FX_HS_SECRET,
      allowedAlgorithms: "HS256",
    });
    expect(ok1.valid).toBe(true);

    const ok2 = await runObj("jws-detached-payload-validator", {
      jws: JWS_UNENCODED,
      payload: JWS_UNENCODED_TEXT,
      secret: FX_HS_SECRET,
      allowedAlgorithms: "HS256",
    });
    expect(ok2.valid).toBe(true);

    const tampered = await runObj("jws-detached-payload-validator", {
      jws: JWS_DETACHED,
      payload: JWS_DETACHED_TEXT + " ",
      secret: FX_HS_SECRET,
    });
    expect(tampered.valid).toBe(false);
  });

  kat(CAT, "jws-multiple-signature-generator", "rfc7515-general-json-node-crypto-oracle", async () => {
    const r = await runObj("jws-multiple-signature-generator", {
      payload: JWS_TEXT,
      signers: JSON.stringify([
        { alg: "HS256", key: FX_HS_SECRET, kid: "demo-hs" },
        { alg: "EdDSA", key: FX_KEYS.ed25519.privateJwk },
      ]),
    });
    expect(r.signatureCount).toBe(2);
    const jws = r.jws as { payload: string; signatures: { protected: string; signature: string }[] };
    expect(jws.signatures[0].signature).toBe(hmacSha256B64u(FX_HS_SECRET, `${jws.signatures[0].protected}.${jws.payload}`));
    // Independent Ed25519 verification via node:crypto
    const edOk = cryptoVerify(
      null,
      Buffer.from(`${jws.signatures[1].protected}.${jws.payload}`, "ascii"),
      createPublicKey(FX_KEYS.ed25519.publicPem),
      Buffer.from(jws.signatures[1].signature, "base64url"),
    );
    expect(edOk).toBe(true);
  });

  kat(CAT, "jws-multiple-signature-validator", "rfc7515-all-any-threshold-policies", async () => {
    const all = await runObj("jws-multiple-signature-validator", {
      jws: JWS_GENERAL,
      keys: FX_JWKS_TEXT,
      secret: FX_HS_SECRET,
      policy: "all",
    });
    expect(all.valid).toBe(true);
    expect((all.verification as Rec).validSignatures).toBe(3);

    const onlyEd = await runObj("jws-multiple-signature-validator", {
      jws: JWS_GENERAL,
      keys: JSON.stringify({ keys: [FX_KEYS.ed25519.publicJwk] }),
      policy: "any",
    });
    expect(onlyEd.valid).toBe(true);
    expect((onlyEd.verification as Rec).validSignatures).toBe(1);

    const threshFail = await runObj("jws-multiple-signature-validator", {
      jws: JWS_GENERAL,
      keys: JSON.stringify({ keys: [FX_KEYS.ed25519.publicJwk] }),
      policy: "threshold",
      minSignatures: 2,
    });
    expect(threshFail.valid).toBe(false);
  });

  // ── JWE (13) ───────────────────────────────────────────────────────────────────────
  kat(CAT, "jwe-encryption-decryption", "rfc7516-jose-independent-decrypt-oracle", async () => {
    const dec = await runObj("jwe-encryption-decryption", {
      mode: "decrypt",
      input: JWE_TOKENS.a256kw,
      algorithm: "A256KW",
      encryption: "any",
      key: JSON.stringify(JWE_KEYS.k256),
    });
    expect(dec.plaintext).toBe(JWE_PLAINTEXT);

    const enc = await runObj("jwe-encryption-decryption", {
      mode: "encrypt",
      input: "secret-payload-a04",
      algorithm: "A256KW",
      encryption: "A256GCM",
      key: JSON.stringify(JWE_KEYS.k256),
    });
    const k = await jose.importJWK(JWE_KEYS.k256 as jose.JWK, "A256KW");
    const { plaintext } = await jose.compactDecrypt(enc.jwe as string, k);
    expect(new TextDecoder().decode(plaintext)).toBe("secret-payload-a04");
  });

  kat(CAT, "jwe-generator", "rfc7516-autogenerated-key-jose-decrypt-oracle", async () => {
    const gen = await runObj("jwe-generator", {
      input: "generated-jwe-msg",
      algorithm: "A256KW",
      encryption: "A256GCM",
    });
    const recKey = (gen.generatedForThisRun as Rec).recipientKey as jose.JWK;
    const k = await jose.importJWK(recKey, "A256KW");
    const { plaintext } = await jose.compactDecrypt(gen.jwe as string, k);
    expect(new TextDecoder().decode(plaintext)).toBe("generated-jwe-msg");
  });

  kat(CAT, "jwe-structure-inspector", "rfc7516-part-sizes-and-hazard-warnings", async () => {
    const r = await runObj("jwe-structure-inspector", { token: JWE_TOKENS.rsaOaep });
    expect(r.serialization).toBe("compact");
    expect(r.algorithm).toBe("RSA-OAEP");
    expect(r.encryption).toBe("A256GCM");
    expect((r.parts as Rec).ivBytes).toBe(12);
    expect((r.parts as Rec).tagBytes).toBe(16);
    expect(r.warnings).toEqual([]);

    const flat = await runObj("jwe-structure-inspector", { token: JWE_TOKENS.flat });
    expect(flat.serialization).toBe("flattened");
    expect((flat.parts as Rec).aadBytes).toBe(8); // "demo-aad"
  });

  kat(CAT, "jwe-header-decoder", "rfc7516-protected-header-summary", async () => {
    const r = await runObj("jwe-header-decoder", { token: JWE_TOKENS.ecdh });
    expect(r.summary).toMatchObject({ alg: "ECDH-ES+A256KW", enc: "A256GCM" });
    expect((r.protectedHeader as Rec).epk).toBeTruthy();
    expect((r.decryption as Rec).performed).toBe(false);
  });

  kat(CAT, "jwe-algorithm-inspector", "rfc7518-jwe-alg-and-cek-sizes", async () => {
    const r = await runObj("jwe-algorithm-inspector", { algorithm: "dir", encryption: "A128CBC-HS256" });
    expect((r.keyManagement as Rec).family).toBe("direct");
    expect((r.contentEncryption as Rec).cekBits).toBe(256);
    expect(r.compatibleCombination).toBe(true);

    const fromTok = await runObj("jwe-algorithm-inspector", { token: JWE_TOKENS.ecdh });
    expect((fromTok.keyManagement as Rec).alg).toBe("ECDH-ES+A256KW");
    expect((fromTok.keyManagement as Rec).extraHeaderMembers).toContain("epk");
  });

  kat(CAT, "jwe-compact-serialization-converter", "rfc7516-general-to-compact-jose-decrypt-oracle", async () => {
    const r = await runObj("jwe-compact-serialization-converter", { token: JWE_TOKENS.general, target: "compact" });
    expect(r.from).toBe("general");
    expect(r.to).toBe("compact");
    expect(r.lossless).toBe(true);
    const compact = r.jwe as string;
    expect(compact.split(".").length).toBe(5);
    const k = await jose.importJWK(JWE_KEYS.k256 as jose.JWK, "A256KW");
    const { plaintext } = await jose.compactDecrypt(compact, k);
    expect(new TextDecoder().decode(plaintext)).toBe(JWE_PLAINTEXT);
  });

  kat(CAT, "jwe-json-serialization-converter", "rfc7516-compact-to-flattened-and-general-jose-oracle", async () => {
    const flat = await runObj("jwe-json-serialization-converter", { token: JWE_TOKENS.a256kw, target: "flattened" });
    expect(flat.from).toBe("compact");
    expect(flat.to).toBe("flattened");
    const parsed = JSON.parse(flat.jwe as string) as jose.FlattenedJWE;
    const k = await jose.importJWK(JWE_KEYS.k256 as jose.JWK, "A256KW");
    const { plaintext } = await jose.flattenedDecrypt(parsed, k);
    expect(new TextDecoder().decode(plaintext)).toBe(JWE_PLAINTEXT);
  });

  kat(CAT, "jwe-rsa-oaep-encryption-decryption", "rfc7518-rsa-oaep-jose-oracle", async () => {
    const dec = await runObj("jwe-rsa-oaep-encryption-decryption", {
      mode: "decrypt",
      input: JWE_TOKENS.rsaOaep,
      encryption: "any",
      key: JSON.stringify(FX_KEYS.rsa.privateJwk),
    });
    expect(dec.plaintext).toBe(JWE_PLAINTEXT);

    const enc = await runObj("jwe-rsa-oaep-encryption-decryption", {
      mode: "encrypt",
      input: "rsa-oaep-check",
      encryption: "A256GCM",
      key: JSON.stringify(FX_KEYS.rsa.publicJwk),
    });
    const priv = await jose.importJWK(FX_KEYS.rsa.privateJwk as jose.JWK, "RSA-OAEP");
    const { plaintext } = await jose.compactDecrypt(enc.jwe as string, priv);
    expect(new TextDecoder().decode(plaintext)).toBe("rsa-oaep-check");
  });

  kat(CAT, "jwe-rsa-oaep-256-encryption-decryption", "rfc7518-rsa-oaep-256-jose-oracle", async () => {
    const dec = await runObj("jwe-rsa-oaep-256-encryption-decryption", {
      mode: "decrypt",
      input: JWE_TOKENS.rsaOaep256,
      encryption: "any",
      key: JSON.stringify(FX_KEYS.rsa.privateJwk),
    });
    expect(dec.plaintext).toBe(JWE_PLAINTEXT);

    const enc = await runObj("jwe-rsa-oaep-256-encryption-decryption", {
      mode: "encrypt",
      input: "rsa-oaep-256-check",
      encryption: "A128CBC-HS256",
      key: JSON.stringify(FX_KEYS.rsa.publicJwk),
    });
    const priv = await jose.importJWK(FX_KEYS.rsa.privateJwk as jose.JWK, "RSA-OAEP-256");
    const { plaintext } = await jose.compactDecrypt(enc.jwe as string, priv);
    expect(new TextDecoder().decode(plaintext)).toBe("rsa-oaep-256-check");
  });

  kat(CAT, "jwe-ecdh-es-encryption-decryption", "rfc7518-ecdh-es-jose-oracle", async () => {
    const dec = await runObj("jwe-ecdh-es-encryption-decryption", {
      mode: "decrypt",
      input: JWE_TOKENS.ecdh,
      algorithm: "ECDH-ES+A256KW",
      encryption: "any",
      key: JSON.stringify(FX_KEYS.p256.privateJwk),
    });
    expect(dec.plaintext).toBe(JWE_PLAINTEXT);

    const enc = await runObj("jwe-ecdh-es-encryption-decryption", {
      mode: "encrypt",
      input: "ecdh-es-check",
      algorithm: "ECDH-ES+A256KW",
      encryption: "A256GCM",
      key: JSON.stringify(FX_KEYS.p256.publicJwk),
    });
    const priv = await jose.importJWK(FX_KEYS.p256.privateJwk as jose.JWK, "ECDH-ES+A256KW");
    const { plaintext } = await jose.compactDecrypt(enc.jwe as string, priv);
    expect(new TextDecoder().decode(plaintext)).toBe("ecdh-es-check");
  });

  kat(CAT, "jwe-pbes2-encryption-decryption", "rfc7518-pbes2-jose-oracle", async () => {
    const dec = await runObj("jwe-pbes2-encryption-decryption", {
      mode: "decrypt",
      input: JWE_TOKENS.pbes2,
      algorithm: "PBES2-HS256+A128KW",
      encryption: "any",
      password: JWE_PASSWORD,
    });
    expect(dec.plaintext).toBe(JWE_PLAINTEXT);

    const enc = await runObj("jwe-pbes2-encryption-decryption", {
      mode: "encrypt",
      input: "pbes2-check",
      algorithm: "PBES2-HS256+A128KW",
      encryption: "A128GCM",
      password: JWE_PASSWORD,
      iterations: 1000,
    });
    const { plaintext } = await jose.compactDecrypt(
      enc.jwe as string,
      await jose.importJWK({ kty: "oct", k: Buffer.from(JWE_PASSWORD).toString("base64url") }, "PBES2-HS256+A128KW"),
      {
        keyManagementAlgorithms: ["PBES2-HS256+A128KW"], // jose refuses PBES2 unless it is asked for
      },
    );
    expect(new TextDecoder().decode(plaintext)).toBe("pbes2-check");
  });

  kat(CAT, "jwe-nested-jwt-generator", "rfc7519-11.2-sign-then-encrypt-jose-oracle", async () => {
    const r = await runObj("jwe-nested-jwt-generator", {
      payload: JSON.stringify({ iss: ISS, sub: "user-99", exp: FX_NOW + 3600 }),
      signingKey: JSON.stringify(FX_KEYS.p256.privateJwk),
      signAlgorithm: "ES256",
      algorithm: "A256KW",
      encryption: "A256GCM",
      key: JSON.stringify(JWE_KEYS.k256),
    });
    expect((r.outerHeader as Rec).cty).toBe("JWT");
    const k = await jose.importJWK(JWE_KEYS.k256 as jose.JWK, "A256KW");
    const { plaintext } = await jose.compactDecrypt(r.jwe as string, k);
    const innerJwt = new TextDecoder().decode(plaintext);
    const pub = await jose.importJWK(FX_KEYS.p256.publicJwk as jose.JWK, "ES256");
    const { payload } = await jose.jwtVerify(innerJwt, pub, { algorithms: ["ES256"], currentDate: new Date(FX_NOW * 1000) });
    expect(payload.sub).toBe("user-99");
  });

  kat(CAT, "jwe-nested-jwt-decoder", "rfc7519-decrypt-then-verify-nested-jwt", async () => {
    const noVerify = await runObj("jwe-nested-jwt-decoder", {
      token: JWE_TOKENS.nested,
      algorithm: "RSA-OAEP-256",
      encryption: "any",
      key: JSON.stringify(FX_KEYS.rsa.privateJwk),
      now: String(FX_NOW + 10),
    });
    expect((noVerify.step1_decrypt as Rec).performed).toBe(true);
    expect((noVerify.step3_innerVerification as Rec).performed).toBe(false);

    const verified = await runObj("jwe-nested-jwt-decoder", {
      token: JWE_TOKENS.nested,
      algorithm: "RSA-OAEP-256",
      encryption: "any",
      key: JSON.stringify(FX_KEYS.rsa.privateJwk),
      verificationKey: JSON.stringify(FX_KEYS.rsa.publicJwk),
      allowedAlgorithms: "RS256",
      now: String(FX_NOW + 10),
    });
    expect((verified.step3_innerVerification as Rec).verified).toBe(true);
    expect(((verified.step2_innerToken as Rec).payload as Rec).sub).toBe("user-1234");
  });
});
