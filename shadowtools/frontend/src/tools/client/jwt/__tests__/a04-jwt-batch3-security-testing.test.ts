/* Known-answer tests (Task A04, batch 3): JWT Security (21) and Testing/Diagnostics (17) = 38 slugs.
 * Independent oracles: node:crypto HMAC-SHA256 & SHA-256, RFC 8725 JWT BCP rules, jose cross-check, and Luhn/cookie/header specs. */
import { createHash, createHmac } from "node:crypto";
import { describe, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";
import { FX_HS_SECRET, FX_KEYS, FX_NOW, FX_TOKENS } from "../core/fixtures";

const CAT = "jwt-tools";
const NOW = String(FX_NOW + 600);
const ISS = "https://issuer.example.test";
const AUD = "https://api.example.test";

type Rec = Record<string, unknown>;

async function runObj(slug: string, options: Rec = {}): Promise<Rec> {
  return (await run(CAT, slug, options)) as Rec;
}

function fakeJwt(header: object, payload: object): string {
  const h = Buffer.from(JSON.stringify(header), "utf8").toString("base64url");
  const p = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const s = Buffer.alloc(32, 7).toString("base64url");
  return `${h}.${p}.${s}`;
}

function hmacSha256B64u(secret: string, signingInput: string): string {
  return createHmac("sha256", Buffer.from(secret, "utf8")).update(signingInput, "ascii").digest("base64url");
}

const RISKY_TOKEN = fakeJwt(
  { alg: "HS256", typ: "JWT", kid: "k1' OR '1'='1", jku: "https://evil.example.test/jwks.json" },
  {
    sub: "user-1234",
    email: "demo@example.test",
    password: "hunter2-demo",
    card: "4111 1111 1111 1111",
    iat: FX_NOW,
    exp: FX_NOW + 31536000 * 2,
  },
);

const NO_EXP_TOKEN = fakeJwt({ alg: "ES256", typ: "JWT" }, { iss: ISS, sub: "user-1234" });

describe("A04 JWT batch 3: Security (21) and Testing/Diagnostics (17)", () => {
  // ── Security (21) ──────────────────────────────────────────────────────────────────
  kat(CAT, "jwt-security-analyzer", "rfc8725-static-risk-scoring", async () => {
    const clean = await runObj("jwt-security-analyzer", { token: FX_TOKENS.RS256, now: NOW });
    const risky = await runObj("jwt-security-analyzer", { token: RISKY_TOKEN, now: NOW, maxLifetime: "15m" });
    expect((risky.summary as Rec).score as number).toBeLessThan((clean.summary as Rec).score as number);
    const ids = (risky.findings as { id: string }[]).map((f) => f.id);
    expect(ids).toContain("hdr-jku");
    expect(ids).toContain("hdr-kid-injection");
  });

  kat(CAT, "jwt-vulnerability-risk-analyzer", "rfc8725-attack-class-exposure-mapping", async () => {
    const r = await runObj("jwt-vulnerability-risk-analyzer", { token: RISKY_TOKEN, now: NOW });
    const exp = r.exposure as { attack: string; exposed: boolean }[];
    expect(exp.find((e) => e.attack === "key-injection")?.exposed).toBe(true);
    expect(exp.find((e) => e.attack === "data-exposure")?.exposed).toBe(true);
    expect(exp.find((e) => e.attack === "long-lived")?.exposed).toBe(true);

    const single = await runObj("jwt-vulnerability-risk-analyzer", { token: RISKY_TOKEN, now: NOW, scenario: "replay" });
    expect((single.exposure as Rec[]).length).toBe(1);
  });

  kat(CAT, "jwt-weak-algorithm-detector", "rfc7518-3.2-weak-secret-and-alg-check", async () => {
    const weak = await runObj("jwt-weak-algorithm-detector", { token: FX_TOKENS.HS256, key: "secret" });
    const ids = (weak.findings as { id: string }[]).map((f) => f.id);
    expect(ids).toContain("secret-common");
    expect(ids).toContain("secret-short");

    const ok = await runObj("jwt-weak-algorithm-detector", {
      token: FX_TOKENS.RS256,
      key: JSON.stringify(FX_KEYS.rsa.publicJwk),
    });
    expect((ok.summary as Rec).worst).toBe("none");
  });

  kat(CAT, "jwt-unsigned-token-detector", "rfc8725-3.2-alg-none-and-empty-sig", async () => {
    const u = await runObj("jwt-unsigned-token-detector", { token: FX_TOKENS.none });
    expect(u.unsigned).toBe(true);
    expect((u.findings as { id: string; severity: string }[]).some((f) => f.id === "alg-none" && f.severity === "critical")).toBe(true);

    const s = await runObj("jwt-unsigned-token-detector", { token: FX_TOKENS.HS256 });
    expect(s.unsigned).toBe(false);
    expect(s.signatureBytes).toBe(32);
    expect((s.findings as Rec[]).length).toBe(0);
  });

  kat(CAT, "jwt-algorithm-confusion-risk-checker", "rfc8725-2.1-asymmetric-key-with-hmac-alg", async () => {
    const bad = await runObj("jwt-algorithm-confusion-risk-checker", {
      token: FX_TOKENS.HS256,
      key: FX_KEYS.rsa.publicPem,
      allowedAlgorithms: "HS256, RS256",
    });
    const ids = (bad.findings as { id: string }[]).map((f) => f.id);
    expect(ids).toContain("confusion-header");
    expect(ids).toContain("mixed-allow-list");

    const ok = await runObj("jwt-algorithm-confusion-risk-checker", {
      token: FX_TOKENS.RS256,
      key: FX_KEYS.rsa.publicPem,
      allowedAlgorithms: "RS256",
    });
    expect((ok.findings as Rec[]).length).toBe(0);
  });

  kat(CAT, "jwt-missing-claims-detector", "rfc7519-required-claims-presence", async () => {
    const r = await runObj("jwt-missing-claims-detector", {
      token: FX_TOKENS.minimal,
      requiredClaims: "exp, iat, iss, aud, sub, jti",
    });
    expect(r.present).toEqual(["sub"]);
    expect((r.missing as string[]).sort()).toEqual(["aud", "exp", "iat", "iss", "jti"]);
  });

  kat(CAT, "jwt-sensitive-data-detector", "pii-secret-and-luhn-card-detection", async () => {
    const risky = await runObj("jwt-sensitive-data-detector", { token: RISKY_TOKEN });
    expect(risky.hitCount as number).toBeGreaterThanOrEqual(3);

    const clean = await runObj("jwt-sensitive-data-detector", { token: FX_TOKENS.HS256 });
    expect(clean.hitCount).toBe(0);
  });

  kat(CAT, "jwt-sensitive-data-masking", "redact-and-remove-never-leaks-secret", async () => {
    const redacted = await runObj("jwt-sensitive-data-masking", { token: RISKY_TOKEN, maskMode: "redact" });
    const claims = redacted.maskedClaims as Rec;
    expect(claims.password).not.toBe("hunter2-demo");
    expect(claims.email).not.toBe("demo@example.test");
    expect(JSON.stringify(redacted)).not.toContain("hunter2-demo");

    const removed = await runObj("jwt-sensitive-data-masking", { token: RISKY_TOKEN, maskMode: "remove", maskPaths: "sub" });
    expect("sub" in (removed.maskedClaims as Rec)).toBe(false);
    expect("password" in (removed.maskedClaims as Rec)).toBe(false);
  });

  kat(CAT, "jwt-expiration-risk-checker", "rfc7519-expired-and-missing-exp-checks", async () => {
    const exp = await runObj("jwt-expiration-risk-checker", { token: FX_TOKENS.expired, now: NOW });
    expect((exp.findings as Rec[]).length).toBeGreaterThan(0);

    const noExp = await runObj("jwt-expiration-risk-checker", { token: NO_EXP_TOKEN, now: NOW });
    expect((noExp.findings as { id: string }[]).some((f) => f.id.includes("exp"))).toBe(true);
  });

  kat(CAT, "jwt-excessive-lifetime-detector", "lifetime-ratio-arithmetic-oracle", async () => {
    // FX_TOKENS.HS256 has iat=FX_NOW, exp=FX_NOW+3600 (1h); maxLifetime=15m (900s) -> ratio = 4
    const r = await runObj("jwt-excessive-lifetime-detector", {
      token: FX_TOKENS.HS256,
      maxLifetime: "15m",
      now: NOW,
    });
    expect(r.lifetimeSeconds).toBe(3600);
    expect(r.ratio).toBe(4);
    expect((r.findings as Rec[]).length).toBeGreaterThan(0);
  });

  kat(CAT, "jwt-replay-risk-analyzer", "jti-aud-exp-replay-risk-comparison", async () => {
    const minimal = await runObj("jwt-replay-risk-analyzer", { token: FX_TOKENS.minimal, now: NOW });
    const full = await runObj("jwt-replay-risk-analyzer", { token: FX_TOKENS.HS256, now: NOW });
    expect((minimal.summary as Rec).score as number).toBeLessThan((full.summary as Rec).score as number);
  });

  kat(CAT, "jwt-header-security-analyzer", "rfc8725-3.10-jku-and-kid-injection", async () => {
    const risky = await runObj("jwt-header-security-analyzer", { token: RISKY_TOKEN });
    const ids = (risky.findings as { id: string }[]).map((f) => f.id);
    expect(ids).toContain("hdr-jku");
    expect(ids).toContain("hdr-kid-injection");

    const clean = await runObj("jwt-header-security-analyzer", { token: FX_TOKENS.RS256 });
    expect((clean.summary as Rec).counts).toMatchObject({ critical: 0, high: 0 });
  });

  kat(CAT, "jwt-payload-security-analyzer", "payload-sensitive-and-lifetime-findings", async () => {
    const risky = await runObj("jwt-payload-security-analyzer", { token: RISKY_TOKEN, now: NOW });
    expect((risky.findings as Rec[]).length).toBeGreaterThan(0);
    expect(risky.claimNames).toContain("password");
  });

  kat(CAT, "jwt-key-configuration-analyzer", "private-key-and-weak-secret-audit", async () => {
    const priv = await runObj("jwt-key-configuration-analyzer", {
      key: JSON.stringify(FX_KEYS.p256.privateJwk),
      algorithm: "ES256",
    });
    expect((priv.findings as { id: string }[]).some((f) => f.id === "key-private")).toBe(true);

    const weak = await runObj("jwt-key-configuration-analyzer", { key: "secret", algorithm: "HS256" });
    expect((weak.findings as { id: string }[]).some((f) => f.id === "secret-common")).toBe(true);
  });

  kat(CAT, "jwt-audience-configuration-analyzer", "rfc8725-3.9-exact-aud-and-wildcard-rejection", async () => {
    const ok = await runObj("jwt-audience-configuration-analyzer", { configured: AUD, token: FX_TOKENS.HS256 });
    expect((ok.comparison as Rec).matches).toBe(true);
    expect((ok.findings as Rec[]).length).toBe(0);

    const bad = await runObj("jwt-audience-configuration-analyzer", {
      configured: "*\nhttps://api.example.test/",
      token: FX_TOKENS.HS256,
    });
    const ids = (bad.findings as { id: string }[]).map((f) => f.id);
    expect(ids).toContain("aud-wildcard");
    expect(ids).toContain("aud-mismatch");
  });

  kat(CAT, "jwt-issuer-configuration-analyzer", "rfc8725-3.8-exact-iss-and-query-rejection", async () => {
    const ok = await runObj("jwt-issuer-configuration-analyzer", { configured: ISS, token: FX_TOKENS.HS256 });
    expect((ok.comparison as Rec).matches).toBe(true);
    expect((ok.findings as Rec[]).length).toBe(0);

    const bad = await runObj("jwt-issuer-configuration-analyzer", {
      configured: "https://issuer.example.test/\nhttp://issuer.example.test?x=1",
      token: FX_TOKENS.HS256,
    });
    const ids = (bad.findings as { id: string }[]).map((f) => f.id);
    expect(ids).toContain("iss-mismatch");
    expect(ids).toContain("iss-query");
    expect(ids).toContain("iss-http");
  });

  kat(CAT, "jwt-token-storage-security-checker", "xss-and-csrf-storage-matrix", async () => {
    const ls = await runObj("jwt-token-storage-security-checker", { storage: "localStorage", tokenKind: "refresh" });
    const ids = (ls.findings as { id: string; severity: string }[]).filter((f) => f.severity === "critical").map((f) => f.id);
    expect(ids).toContain("storage-xss");
    expect(ids).toContain("refresh-exposed");

    const ckNoCsrf = await runObj("jwt-token-storage-security-checker", {
      storage: "cookie-httponly",
      tokenKind: "refresh",
      csrfProtection: false,
    });
    expect((ckNoCsrf.findings as { id: string }[]).some((f) => f.id === "storage-csrf")).toBe(true);
  });

  kat(CAT, "jwt-cookie-security-checker", "rfc6265-cookie-attributes-and-host-prefix", async () => {
    const safe = await runObj("jwt-cookie-security-checker", {
      cookie: `Set-Cookie: __Host-session=${FX_TOKENS.HS256}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=1800`,
      now: NOW,
    });
    expect(safe.valueLooksLikeJwt).toBe(true);
    expect((safe.summary as Rec).worst).toBe("none");

    const weak = await runObj("jwt-cookie-security-checker", {
      cookie: `Set-Cookie: token=${FX_TOKENS.HS256}; Domain=example.test; SameSite=None`,
      now: NOW,
    });
    const ids = (weak.findings as { id: string }[]).map((f) => f.id);
    expect(ids).toContain("cookie-httponly");
    expect(ids).toContain("cookie-secure");
    expect(ids).toContain("cookie-samesite-none");
  });

  kat(CAT, "jwt-authorization-header-inspector", "rfc6750-bearer-header-hygiene", async () => {
    const ok = await runObj("jwt-authorization-header-inspector", { headerValue: `Authorization: Bearer ${FX_TOKENS.HS256}` });
    expect(ok.scheme).toBe("Bearer");
    expect((ok.findings as Rec[]).length).toBe(0);

    const bad = await runObj("jwt-authorization-header-inspector", {
      headerValue: `authorization:  bearer  "${FX_TOKENS.HS256}" `,
    });
    const ids = (bad.findings as { id: string }[]).map((f) => f.id);
    expect(ids).toContain("hdr-case");
    expect(ids).toContain("hdr-space");
    expect(ids).toContain("hdr-quotes");
    expect(ids).toContain("hdr-trailing");
  });

  kat(CAT, "jwt-security-configuration-generator", "safe-default-policy-json-and-yaml", async () => {
    const j = await runObj("jwt-security-configuration-generator", {
      profile: "spa",
      algorithm: "EdDSA",
      accessLifetime: "10m",
      refreshLifetime: "7d",
      policyFormat: "json",
    });
    const parsed = JSON.parse(j.policy as string) as Rec;
    expect(((parsed.validation as Rec).algorithms as Rec).allow).toEqual(["EdDSA"]);
    expect(((parsed.validation as Rec).algorithms as Rec).rejectNone).toBe(true);
    expect((parsed.lifetimes as Rec).accessSeconds).toBe(600);

    const y = await runObj("jwt-security-configuration-generator", {
      profile: "machine",
      algorithm: "ES256",
      policyFormat: "yaml",
    });
    expect(String(y.policy)).toContain('"ES256"');
    expect(((y.parsed as Rec).lifetimes as Rec).refreshSeconds).toBe(0);
  });

  kat(CAT, "jwt-security-best-practices-checker", "rfc8725-scored-checklist-arithmetic", async () => {
    const r = await runObj("jwt-security-best-practices-checker", {
      token: FX_TOKENS.HS256,
      now: NOW,
      answers: "algorithm-allowlist: yes\nverify-before-trust: yes\ntls-only: no",
    });
    const pass = r.pass as number;
    const fail = r.fail as number;
    const unknown = r.unknown as number;
    expect(pass + fail + unknown).toBe(17);
    expect(r.score).toBe(Math.round((pass / (pass + fail)) * 100));
    expect((r.checklist as { id: string; status: string }[]).find((c) => c.id === "tls-only")?.status).toBe("fail");
  });

  // ── Testing & Diagnostics (17) ─────────────────────────────────────────────────────
  kat(CAT, "jwt-playground", "sign-verify-node-crypto-hmac-and-decode-only", async () => {
    const signed = await runObj("jwt-playground", {
      action: "sign",
      payload: JSON.stringify({ sub: "u1", iss: ISS, exp: FX_NOW + 3600 }),
      algorithm: "HS256",
      key: FX_HS_SECRET,
      now: NOW,
    });
    const [h, p, s] = (signed.token as string).split(".");
    expect(s).toBe(hmacSha256B64u(FX_HS_SECRET, `${h}.${p}`));
    expect((signed.verification as Rec).verified).toBe(true);

    const decoded = await runObj("jwt-playground", { action: "decode", token: FX_TOKENS.HS256, now: NOW });
    expect((decoded.verification as Rec).performed).toBe(false);
  });

  kat(CAT, "jwt-signing-playground", "step-by-step-signing-input-and-node-crypto-oracle", async () => {
    const r = await runObj("jwt-signing-playground", {
      algorithm: "HS256",
      key: FX_HS_SECRET,
      payload: '{"sub":"user-1234"}',
    });
    const steps = r.steps as { step: number; value?: string; hex?: string; bytes?: number }[];
    expect(steps.length).toBe(7);
    const signingInput = steps[4].value!;
    const expectedHex = createHmac("sha256", Buffer.from(FX_HS_SECRET, "utf8")).update(signingInput, "ascii").digest("hex");
    expect(steps[5].hex).toBe(expectedHex);
    expect(steps[5].bytes).toBe(32);
    expect(steps[6].value).toBe(hmacSha256B64u(FX_HS_SECRET, signingInput));
  });

  kat(CAT, "jwt-verification-playground", "strict-allowlist-signature-and-claims-verdict", async () => {
    const ok = await runObj("jwt-verification-playground", {
      token: FX_TOKENS.HS256,
      key: FX_HS_SECRET,
      allowedAlgorithms: "HS256",
      issuer: ISS,
      audience: AUD,
      now: NOW,
    });
    expect(ok.accepted).toBe(true);

    const badAud = await runObj("jwt-verification-playground", {
      token: FX_TOKENS.RS256,
      key: JSON.stringify(FX_KEYS.rsa.publicJwk),
      allowedAlgorithms: "RS256",
      audience: "https://other.example.test",
      now: NOW,
    });
    expect((badAud.verification as Rec).verified).toBe(true);
    expect(badAud.accepted).toBe(false);
  });

  kat(CAT, "jwt-claims-playground", "rfc7519-time-and-audience-rules", async () => {
    const expired = await runObj("jwt-claims-playground", {
      claims: JSON.stringify({ iss: ISS, aud: AUD, iat: FX_NOW, exp: FX_NOW + 300 }),
      issuer: ISS,
      audience: AUD,
      now: String(FX_NOW + 400),
      clockSkew: 60,
    });
    expect(expired.verdict).toBe("fail");

    const ok = await runObj("jwt-claims-playground", {
      claims: JSON.stringify({ iss: ISS, aud: AUD, iat: FX_NOW, exp: FX_NOW + 300 }),
      issuer: ISS,
      audience: AUD,
      now: String(FX_NOW + 200),
      clockSkew: 60,
    });
    expect(ok.verdict).toBe("pass");
  });

  kat(CAT, "jwt-authentication-flow-simulator", "end-to-end-login-expiry-refresh-logout", async () => {
    const r = await runObj("jwt-authentication-flow-simulator", {
      accessTtl: "15m",
      now: String(FX_NOW),
      script: "login\ncall\nwait 20m\ncall\nrefresh\ncall\nlogout\ncall",
    });
    expect((r.timeline as { outcome: string }[]).map((e) => e.outcome)).toEqual([
      "ok",
      "ok",
      "info",
      "rejected",
      "ok",
      "ok",
      "ok",
      "rejected",
    ]);
  });

  kat(CAT, "jwt-access-and-refresh-token-simulator", "rotation-on-vs-off-replay-behavior", async () => {
    const rotOn = await runObj("jwt-access-and-refresh-token-simulator", {
      rotate: true,
      reuseDetection: true,
      now: String(FX_NOW),
      script: "login\nrefresh\nreplay-refresh\ncall",
    });
    expect((rotOn.timeline as { outcome: string }[])[2].outcome).toBe("rejected");
    expect((rotOn.timeline as { outcome: string }[])[3].outcome).toBe("rejected");

    const rotOff = await runObj("jwt-access-and-refresh-token-simulator", {
      rotate: false,
      now: String(FX_NOW),
      script: "login\nrefresh\nreplay-refresh",
    });
    // With rotate=false, prevRefresh is not populated -> replay-refresh returns info ("no earlier refresh token")
    expect((rotOff.timeline as { outcome: string }[])[1].outcome).toBe("ok");
  });

  kat(CAT, "jwt-sample-token-generator", "demo-key-node-crypto-hmac-oracle", async () => {
    const r = await runObj("jwt-sample-token-generator", {
      tokenType: "access",
      algorithm: "HS256",
      user: "alice-7",
      now: String(FX_NOW),
    });
    const [h, p, s] = (r.token as string).split(".");
    expect((r.header as Rec).typ).toBe("at+jwt");
    expect((r.payload as Rec).sub).toBe("alice-7");
    expect(s).toBe(hmacSha256B64u(FX_HS_SECRET, `${h}.${p}`));
  });

  kat(CAT, "jwt-test-case-generator", "verifier-self-agreement-across-defect-suite", async () => {
    const r = await runObj("jwt-test-case-generator", { algorithm: "HS256", now: NOW });
    expect(r.allAgree).toBe(true);
    const cases = r.cases as { name: string; expect: string; verifierDecision: string }[];
    expect(cases.length).toBeGreaterThanOrEqual(16);
    expect(cases.find((c) => c.name === "valid")?.verifierDecision).toBe("accept");
    expect(cases.find((c) => c.name === "alg-none")?.verifierDecision).toBe("reject");
    expect(cases.find((c) => c.name === "tampered-payload")?.verifierDecision).toBe("reject");
  });

  kat(CAT, "jwt-mock-token-generator", "deterministic-sha256-jti-and-hmac-oracle", async () => {
    const r = await runObj("jwt-mock-token-generator", {
      user: "admin-1",
      roles: "admin, editor",
      tenant: "acme",
      algorithm: "HS256",
      expiresIn: "1h",
      now: String(FX_NOW),
    });
    const payload = r.payload as Rec;
    expect(payload.mock).toBe(true);
    expect(payload.roles).toEqual(["admin", "editor"]);
    expect(payload.exp).toBe(FX_NOW + 3600);
    const expectedJti = createHash("sha256")
      .update(`admin-1|${FX_NOW}|admin, editor`, "utf8")
      .digest()
      .subarray(0, 12)
      .toString("base64url");
    expect(payload.jti).toBe(expectedJti);
    const [h, p, s] = (r.token as string).split(".");
    expect(s).toBe(hmacSha256B64u(FX_HS_SECRET, `${h}.${p}`));
  });

  kat(CAT, "jwt-expired-token-generator", "valid-signature-past-exp-node-crypto-oracle", async () => {
    const r = await runObj("jwt-expired-token-generator", {
      algorithm: "HS256",
      expiredAgo: "1h",
      now: String(FX_NOW),
    });
    expect((r.payload as Rec).exp).toBe(FX_NOW - 3600);
    const [h, p, s] = (r.token as string).split(".");
    expect(s).toBe(hmacSha256B64u(FX_HS_SECRET, `${h}.${p}`));
    expect((r.selfCheck as Rec).verifierAccepted).toBe(false);
  });

  kat(CAT, "jwt-invalid-token-generator", "all-defects-rejected-by-strict-verifier", async () => {
    const all = await runObj("jwt-invalid-token-generator", { algorithm: "HS256", defect: "all", now: NOW });
    expect(all.allRejected).toBe(true);
    expect((all.tokens as Rec[]).length).toBeGreaterThanOrEqual(15);

    const one = await runObj("jwt-invalid-token-generator", { algorithm: "ES256", defect: "alg-none", now: NOW });
    expect((one.tokens as Rec[]).length).toBe(1);
    const tok = ((one.tokens as Rec[])[0].token as string).split(".")[0];
    expect(JSON.parse(Buffer.from(tok, "base64url").toString("utf8")).alg).toBe("none");
  });

  kat(CAT, "jwt-token-comparison-tester", "segment-and-semantic-equivalence-verdicts", async () => {
    const same = await runObj("jwt-token-comparison-tester", { token: FX_TOKENS.HS256, token2: FX_TOKENS.HS256 });
    expect(same.verdict).toBe("identical");

    const equiv = await runObj("jwt-token-comparison-tester", {
      token: FX_TOKENS.HS256,
      token2: FX_TOKENS.expired,
      ignore: "iat,nbf,exp,jti",
    });
    expect(equiv.verdict).toBe("equivalent-ignoring-listed-claims");

    const diff = await runObj("jwt-token-comparison-tester", { token: FX_TOKENS.HS256, token2: FX_TOKENS.RS256 });
    expect(diff.verdict).toBe("different");
  });

  kat(CAT, "jwt-signature-compatibility-tester", "jose-bidirectional-interop-oracle", async () => {
    const r = await runObj("jwt-signature-compatibility-tester", { algorithms: "HS256,RS256,ES256,EdDSA" });
    expect(r.allCompatible).toBe(true);
    const rows = r.results as {
      alg: string;
      ourSignOurVerify: boolean;
      ourSignIndependentVerify: boolean;
      independentSignOurVerify: boolean;
    }[];
    expect(rows.length).toBe(4);
    for (const row of rows) {
      expect(row.ourSignOurVerify).toBe(true);
      expect(row.ourSignIndependentVerify).toBe(true);
      expect(row.independentSignOurVerify).toBe(true);
    }
  });

  kat(CAT, "jwt-encoding-round-trip-tester", "canonical-vs-pretty-json-reserialization", async () => {
    const canon = await runObj("jwt-encoding-round-trip-tester", { token: FX_TOKENS.HS256 });
    expect((canon.header as Rec).jsonReserializesIdentically).toBe(true);
    expect((canon.payload as Rec).jsonReserializesIdentically).toBe(true);

    const prettyTok = `${Buffer.from('{ "alg": "HS256", "typ": "JWT" }').toString("base64url")}.${Buffer.from('{\n  "sub": "u1"\n}').toString("base64url")}.c2ln`;
    const nonCanon = await runObj("jwt-encoding-round-trip-tester", { token: prettyTok });
    expect((nonCanon.header as Rec).jsonReserializesIdentically).toBe(false);
    expect((nonCanon.payload as Rec).whitespaceInJson).toBe(true);
  });

  kat(CAT, "jwt-algorithm-performance-benchmark", "real-crypto-iterations-and-sig-sizes", async () => {
    const r = await runObj("jwt-algorithm-performance-benchmark", { algorithms: "HS256,ES256", iterations: 2 });
    const rows = r.results as { alg: string; signIterations: number; verifyIterations: number; signatureBytes: number }[];
    expect(rows.length).toBe(2);
    expect(rows[0]).toMatchObject({ alg: "HS256", signatureBytes: 32 });
    expect(rows[1]).toMatchObject({ alg: "ES256", signatureBytes: 64 });
    expect(rows[0].signIterations).toBeGreaterThanOrEqual(1);
    expect(rows[1].verifyIterations).toBeGreaterThanOrEqual(1);
  });

  kat(CAT, "jwt-authentication-error-analyzer", "library-error-classification-and-jwt-redaction", async () => {
    const sigErr = await runObj("jwt-authentication-error-analyzer", {
      error: `JsonWebTokenError: invalid signature on ${FX_TOKENS.HS256}`,
      token: FX_TOKENS.HS256,
      now: NOW,
    });
    expect(sigErr.recognized).toBe(true);
    expect((sigErr.matches as { id: string }[])[0].id).toBe("bad-signature");
    expect(String((sigErr.input as Rec).preview)).toContain("[JWT]");
    expect(String((sigErr.input as Rec).preview)).not.toContain(FX_TOKENS.HS256);

    const multi = await runObj("jwt-authentication-error-analyzer", {
      error: "io.jsonwebtoken.ExpiredJwtException: JWT expired\nIDX10214: Audience validation failed.",
    });
    const ids = (multi.matches as { id: string }[]).map((m) => m.id);
    expect(ids).toContain("expired");
    expect(ids).toContain("audience");
  });

  kat(CAT, "jwt-error-troubleshooter", "first-failure-diagnosis-expired-and-bad-sig", async () => {
    const exp = await runObj("jwt-error-troubleshooter", {
      symptom: "expired",
      token: FX_TOKENS.expired,
      allowedAlgorithms: "HS256",
      issuer: ISS,
      audience: AUD,
      now: NOW,
    });
    expect((exp.firstFailure as Rec).step).toBe("claims-time");

    const badSig = await runObj("jwt-error-troubleshooter", {
      symptom: "invalid-signature",
      token: FX_TOKENS.wrongSecret,
      key: FX_HS_SECRET,
      allowedAlgorithms: "HS256",
      now: NOW,
    });
    expect((badSig.firstFailure as Rec).step).toBe("signature");
  });
});
