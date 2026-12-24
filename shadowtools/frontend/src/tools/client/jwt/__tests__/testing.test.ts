/* Testing and diagnostics tools. */
import { describe, expect, it } from "vitest";
import { b64uEncodeText } from "../core/bytes";
import { FX_HS_SECRET, FX_KEYS, FX_NOW, FX_TOKENS } from "../core/fixtures";
import { ERROR_RULES, buildDefects, evaluateToken, testingTools } from "../tools/testing";

const NOW = FX_NOW + 600;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function run(slug: string, options: Record<string, unknown>): Promise<any> {
  return testingTools[slug].run({ text: "", options, files: [] });
}
const keyFor = (alg: string) =>
  alg.startsWith("HS")
    ? FX_HS_SECRET
    : JSON.stringify(
        { RS256: FX_KEYS.rsa.publicJwk, ES256: FX_KEYS.p256.publicJwk, EdDSA: FX_KEYS.ed25519.publicJwk, ES256K: FX_KEYS.k1.publicJwk }[
          alg
        ],
      );

describe("defect builder: every defect is rejected by the strict verifier", () => {
  for (const alg of ["HS256", "RS256", "ES256", "EdDSA", "ES256K"]) {
    it(alg, async () => {
      const d = await buildDefects(alg, NOW);
      const valid = await evaluateToken(d.valid.token, keyFor(alg), alg, NOW);
      expect(valid, JSON.stringify(valid)).toEqual({ accepted: true, firstFailure: null });
      for (const [name, def] of Object.entries(d)) {
        if (name === "valid") continue;
        const e = await evaluateToken(def.token, keyFor(alg), alg, NOW);
        expect(e.accepted, `${name}: ${def.reason}`).toBe(false);
      }
    });
  }
  it("RS256 header swapped to HS256 is the algorithm confusion case and is rejected", async () => {
    const d = await buildDefects("RS256", NOW, "alg-swapped");
    const e = await evaluateToken(d["alg-swapped"].token, keyFor("RS256"), "RS256", NOW);
    expect(e.accepted).toBe(false);
    expect(e.firstFailure).toMatch(/not in the allowed list|confusion/);
  });
  it("oversized token is only built on request and rejected", async () => {
    const d = await buildDefects("HS256", NOW, "oversized");
    expect(d.oversized.token.length).toBeGreaterThan(8192);
    expect((await evaluateToken(d.oversized.token, keyFor("HS256"), "HS256", NOW)).accepted).toBe(false);
  });
});

describe("generators", () => {
  it("test-case generator: verifier agrees with every label", async () => {
    const r = await run("jwt-test-case-generator", { algorithm: "HS256", now: String(NOW) });
    expect(r.allAgree).toBe(true);
    expect(r.cases.length).toBeGreaterThan(15);
    expect(r.cases.filter((c: { expect: string }) => c.expect === "accept")).toHaveLength(1);
  });
  it("invalid generator: single defect and all", async () => {
    const all = await run("jwt-invalid-token-generator", { now: String(NOW) });
    expect(all.allRejected).toBe(true);
    expect(all.tokens.map((t: { defect: string }) => t.defect)).not.toContain("oversized");
    const one = await run("jwt-invalid-token-generator", { defect: "alg-none", now: String(NOW) });
    expect(one.tokens).toHaveLength(1);
    expect(one.tokens[0].token.endsWith(".")).toBe(true);
  });
  it("expired generator: exp in the past and self-check rejects", async () => {
    const r = await run("jwt-expired-token-generator", { expiredAgo: "2h", now: String(NOW) });
    expect(r.payload.exp).toBe(NOW - 7200);
    expect(r.selfCheck.verifierAccepted).toBe(false);
    expect(r.selfCheck.firstFailure).toContain("Expired");
    await expect(run("jwt-expired-token-generator", { expiredAgo: "0s" })).rejects.toThrow();
  });
  it("mock token is repeatable for the same inputs and carries mock:true", async () => {
    const a = await run("jwt-mock-token-generator", { user: "u1", now: String(FX_NOW) });
    const b = await run("jwt-mock-token-generator", { user: "u1", now: String(FX_NOW) });
    expect(a.payload.jti).toBe(b.payload.jti);
    expect(a.payload.mock).toBe(true);
    expect(a.payload.roles).toEqual(["user"]);
  });
  it("sample token generator includes the way to verify it", async () => {
    const r = await run("jwt-sample-token-generator", { tokenType: "id", algorithm: "ES256", now: String(FX_NOW) });
    expect(r.verifyWith.publicKey.kty).toBe("EC");
    expect(r.verifyWith.publicKey.d).toBeUndefined();
  });
});

describe("playgrounds", () => {
  it("signing playground steps match the token", async () => {
    const r = await run("jwt-signing-playground", { algorithm: "HS256", payload: '{"sub":"user-1234"}' });
    const [h, p] = r.token.split(".");
    expect(r.steps[2].value).toBe(h);
    expect(r.steps[3].value).toBe(p);
    expect(r.steps[4].value).toBe(`${h}.${p}`);
    expect(r.steps[5].bytes).toBe(32);
  });
  it("playground: sign then verify, decode-only is labelled not verified", async () => {
    const s = await run("jwt-playground", { action: "sign", payload: '{"sub":"a"}', algorithm: "ES256", now: String(NOW) });
    expect(s.verification.verified).toBe(true);
    const d = await run("jwt-playground", { token: FX_TOKENS.HS256, now: String(NOW) });
    expect(d.verification.performed).toBe(false);
    expect(d.decoded.verification.performed).toBe(false);
    const bad = await run("jwt-playground", { token: FX_TOKENS.HS256, key: "wrong-secret-wrong-secret-wrong-secret", now: String(NOW) });
    expect(bad.verification.verified).toBe(false);
  });
  it("verification playground enforces allow-list, audience and time", async () => {
    const ok = await run("jwt-verification-playground", {
      token: FX_TOKENS.HS256,
      key: FX_HS_SECRET,
      audience: "https://api.example.test",
      now: String(NOW),
    });
    expect(ok.accepted).toBe(true);
    expect(
      (
        await run("jwt-verification-playground", {
          token: FX_TOKENS.HS256,
          key: FX_HS_SECRET,
          allowedAlgorithms: "HS512",
          now: String(NOW),
        })
      ).accepted,
    ).toBe(false);
    expect(
      (await run("jwt-verification-playground", { token: FX_TOKENS.HS256, key: FX_HS_SECRET, audience: "other", now: String(NOW) }))
        .accepted,
    ).toBe(false);
    expect(
      (await run("jwt-verification-playground", { token: FX_TOKENS.HS256, key: FX_HS_SECRET, now: String(FX_NOW + 99999) })).accepted,
    ).toBe(false);
    expect(
      (await run("jwt-verification-playground", { token: FX_TOKENS.none, key: FX_HS_SECRET, now: String(NOW) })).verification.findings[0]
        .id,
    ).toBe("alg-none");
  });
  it("claims playground says it checked claims only", async () => {
    const r = await run("jwt-claims-playground", { claims: '{"exp":1900000300}', now: String(FX_NOW + 360), clockSkew: 60 });
    expect(r.verdict).toBe("fail");
    expect(r.notice).toContain("No signature");
  });
});

describe("comparison, round trip, compatibility, benchmark", () => {
  it("token comparison verdicts", async () => {
    expect((await run("jwt-token-comparison-tester", { token: FX_TOKENS.HS256, token2: FX_TOKENS.HS256 })).verdict).toBe("identical");
    expect((await run("jwt-token-comparison-tester", { token: FX_TOKENS.HS256, token2: FX_TOKENS.expired })).verdict).toBe(
      "equivalent-ignoring-listed-claims",
    );
    expect((await run("jwt-token-comparison-tester", { token: FX_TOKENS.HS256, token2: FX_TOKENS.minimal })).verdict).toBe("different");
  });
  it("round trip: canonical tokens are stable, pretty-printed JSON is detected", async () => {
    expect((await run("jwt-encoding-round-trip-tester", { token: FX_TOKENS.HS256 })).conclusion).toContain("identical bytes");
    const pretty = `${b64uEncodeText('{ "alg": "HS256" }')}.${b64uEncodeText('{\n "sub": "x"\n}')}.c2ln`;
    const r = await run("jwt-encoding-round-trip-tester", { token: pretty });
    expect(r.conclusion).toContain("would NOT verify");
    expect(r.payload.whitespaceInJson).toBe(true);
  });
  it("signature compatibility: every algorithm agrees with an independent implementation", async () => {
    const r = await run("jwt-signature-compatibility-tester", { algorithms: "all" });
    expect(r.results).toHaveLength(14);
    expect(r.allCompatible, JSON.stringify(r.results.filter((x: { ourSignOurVerify: boolean }) => !x.ourSignOurVerify))).toBe(true);
    const k1 = r.results.find((x: { alg: string }) => x.alg === "ES256K");
    expect(k1.ourSignIndependentVerify).toBe("n/a");
    await expect(run("jwt-signature-compatibility-tester", { algorithms: "HS1" })).rejects.toThrow();
  });
  it("benchmark returns real numbers and enforces limits", async () => {
    const r = await run("jwt-algorithm-performance-benchmark", { algorithms: "HS256,ES256", iterations: 3 });
    expect(r.results).toHaveLength(2);
    expect(r.results[0].signIterations).toBe(3);
    expect(r.results[0].signPerSecond).toBeGreaterThan(0);
    expect(r.device).toContain("depend on this device");
    await expect(run("jwt-algorithm-performance-benchmark", { iterations: 201 })).rejects.toThrow();
    await expect(run("jwt-algorithm-performance-benchmark", { algorithms: "NOPE" })).rejects.toThrow();
  });
});

describe("error analysis", () => {
  const cases: [string, string][] = [
    ["JsonWebTokenError: invalid signature", "bad-signature"],
    ["TokenExpiredError: jwt expired", "expired"],
    ["io.jsonwebtoken.ExpiredJwtException: JWT expired at", "expired"],
    ["jwt.exceptions.InvalidAudienceError: Audience doesn't match", "audience"],
    ["IDX10214: Audience validation failed", "audience"],
    ["jose errors JWKSNoMatchingKey: no applicable key found", "kid"],
    ["Error: secretOrPublicKey must be provided", "no-key"],
    ["io.jsonwebtoken.security.WeakKeyException: The signing key's size is 80 bits", "weak-key"],
    ["NotBeforeError: jwt not active", "not-yet-valid"],
    ["jwt malformed", "malformed"],
    ["ImmatureSignatureError: The token is not yet valid (nbf)", "not-yet-valid"],
    ["JWTClaimValidationFailed: unexpected iss claim value", "issuer"],
    ["unexpected signing method: RS256", "alg-not-allowed"],
  ];
  for (const [msg, id] of cases)
    it(`recognizes ${id}: ${msg.slice(0, 40)}`, async () => {
      const r = await run("jwt-authentication-error-analyzer", { error: msg });
      expect(
        r.matches.map((m: { id: string }) => m.id),
        msg,
      ).toContain(id);
    });
  it("every rule has causes, fixes and checks", () => {
    for (const r of ERROR_RULES) expect(r.causes.length && r.fixes.length && r.checks.length && r.patterns.length, r.id).toBeTruthy();
  });
  it("redacts tokens, rejects huge input and reports unknown messages", async () => {
    const r = await run("jwt-authentication-error-analyzer", { error: `weird failure with ${FX_TOKENS.HS256}` });
    expect(r.input.preview).toContain("[JWT]");
    expect(r.input.preview).not.toContain(FX_TOKENS.HS256.slice(10, 40));
    expect(r.recognized).toBe(false);
    await expect(run("jwt-authentication-error-analyzer", { error: "x".repeat(20001) })).rejects.toThrow();
  });
  it("with a token it runs real checks", async () => {
    const r = await run("jwt-authentication-error-analyzer", { error: "jwt expired", token: FX_TOKENS.expired, now: String(NOW) });
    expect(r.tokenChecks.claimChecks.find((c: { id: string }) => c.id === "exp").status).toBe("fail");
    expect(r.tokenChecks.verification.performed).toBe(false);
  });
  it("troubleshooter finds the first real failure", async () => {
    const e = await run("jwt-error-troubleshooter", { symptom: "expired", token: FX_TOKENS.expired, now: String(NOW) });
    expect(e.firstFailure.step).toBe("claims-time");
    const sig = await run("jwt-error-troubleshooter", {
      symptom: "invalid-signature",
      token: FX_TOKENS.RS256,
      key: JSON.stringify(FX_KEYS.p256.publicJwk),
      now: String(NOW),
    });
    expect(sig.steps.find((s: { step: string }) => s.step === "signature").result).toBe("fail");
    const kid = await run("jwt-error-troubleshooter", {
      symptom: "kid-not-found",
      token: FX_TOKENS.RS256,
      key: JSON.stringify({ keys: [FX_KEYS.p256.publicJwk, FX_KEYS.p384.publicJwk] }),
      now: String(NOW),
    });
    expect(kid.steps.find((s: { step: string }) => s.step === "kid").result).toBe("fail");
    expect((await run("jwt-error-troubleshooter", { symptom: "malformed", token: "abc" })).firstFailure.step).toBe("structure");
    expect((await run("jwt-error-troubleshooter", { symptom: "expired" })).generalChecklist.length).toBeGreaterThan(3);
  });
});
