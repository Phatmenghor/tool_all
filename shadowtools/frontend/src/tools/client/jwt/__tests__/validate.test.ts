/* Validation group: every verdict is checked against known-good and known-bad fixtures. */
import { describe, expect, it } from "vitest";
import { b64uEncode, utf8 } from "../core/bytes";
import { FX_HS_SECRET, FX_JWKS_TEXT, FX_KEYS, FX_NOW, FX_OTHER_SECRET, FX_TOKENS } from "../core/fixtures";
import { signCompact } from "../core/jwt";
import { validateTools } from "../tools/validate";

type R = {
  verdict: string;
  checks: { id: string; status: string; message: string }[];
  verification: Record<string, unknown>;
  [k: string]: unknown;
};
const NOW = String(FX_NOW + 600);
const rep = async (slug: string, o: Record<string, string | number | boolean>) =>
  (await validateTools[slug].run({ text: "", options: o, files: [] })) as unknown as R;
const ids = (r: R, status: string) => r.checks.filter((c) => c.status === status).map((c) => c.id);

describe("jwt-validator", () => {
  it("accepts a good HS256 token and reports verification performed", async () => {
    const r = await rep("jwt-validator", { token: FX_TOKENS.HS256, key: FX_HS_SECRET, now: NOW });
    expect(r.verdict).not.toBe("fail");
    expect(r.verification).toMatchObject({ performed: true, verified: true, algorithm: "HS256" });
  });
  it("accepts every algorithm family from a JWKS", async () => {
    for (const alg of ["RS256", "PS384", "ES512", "ES256K", "EdDSA"] as const) {
      const r = await rep("jwt-validator", { token: FX_TOKENS[alg], key: FX_JWKS_TEXT, now: NOW });
      expect(r.verification.verified, alg).toBe(true);
    }
  });
  it("rejects a wrong secret, expired token, wrong audience, tampering and alg none", async () => {
    expect((await rep("jwt-validator", { token: FX_TOKENS.wrongSecret, key: FX_HS_SECRET, now: NOW })).verdict).toBe("fail");
    expect(ids(await rep("jwt-validator", { token: FX_TOKENS.expired, key: FX_HS_SECRET, now: NOW }), "fail")).toContain("exp");
    expect(ids(await rep("jwt-validator", { token: FX_TOKENS.HS256, key: FX_HS_SECRET, now: NOW, audience: "x" }), "fail")).toContain(
      "aud",
    );
    const [h, , s] = FX_TOKENS.HS256.split(".");
    const forged = `${h}.${b64uEncode(utf8('{"sub":"admin"}'))}.${s}`;
    expect((await rep("jwt-validator", { token: forged, key: FX_HS_SECRET, now: NOW })).verification.verified).toBe(false);
    const none = await rep("jwt-validator", { token: FX_TOKENS.none, key: FX_HS_SECRET, now: NOW });
    expect(none.verdict).toBe("fail");
    expect(none.verification.verified).toBe(false);
  });
  it("blocks algorithm confusion and header-chosen algorithms", async () => {
    const forged = await signCompact(
      { alg: "HS256", typ: "JWT" },
      { sub: "admin" },
      { kty: "oct", k: b64uEncode(utf8(FX_KEYS.rsa.publicPem)) },
    );
    const r = await rep("jwt-validator", { token: forged, key: FX_KEYS.rsa.publicPem, now: NOW });
    expect(r.verification.verified).toBe(false);
    expect(ids(r, "fail")).toContain("alg-confusion");
    const pinned = await rep("jwt-validator", { token: FX_TOKENS.HS256, key: FX_HS_SECRET, allowedAlgorithms: "HS512", now: NOW });
    expect(pinned.verification.verified).toBe(false);
  });
  it("malformed tokens give a report, not an exception", async () => {
    const r = await rep("jwt-validator", { token: "a.b", key: FX_HS_SECRET });
    expect(r.verdict).toBe("fail");
    expect(r.verification.performed).toBe(false);
  });
  it("rejects unknown allowed algorithms (none)", async () => {
    await expect(
      validateTools["jwt-validator"].run({
        text: "",
        options: { token: FX_TOKENS.HS256, key: FX_HS_SECRET, allowedAlgorithms: "none" },
        files: [],
      }),
    ).rejects.toThrow();
  });
});

describe("focused validators", () => {
  it("signature validator says claims were not checked", async () => {
    const r = await rep("jwt-signature-validator", { token: FX_TOKENS.expired, key: FX_HS_SECRET });
    expect(r.verdict).toBe("pass");
    expect(r.claimsChecked).toBe(false);
  });
  it("header validator flags none, jku and crit", async () => {
    expect(ids(await rep("jwt-header-validator", { token: FX_TOKENS.none }), "fail")).toContain("alg");
    const h = b64uEncode(utf8('{"alg":"HS256","jku":"https://evil.test/k","crit":["exp"]}'));
    const r = await rep("jwt-header-validator", { token: `${h}.e30.AAAA` });
    expect(ids(r, "warn")).toContain("jku");
    expect(ids(r, "fail")).toContain("crit");
  });
  it("payload validator catches millisecond exp and wrong types", async () => {
    const p = b64uEncode(utf8('{"exp":1900000000000,"aud":5,"sub":""}'));
    const h = b64uEncode(utf8('{"alg":"HS256"}'));
    const r = await rep("jwt-payload-validator", { token: `${h}.${p}.AAAA` });
    expect(ids(r, "warn")).toContain("exp-millis");
    expect(ids(r, "fail")).toEqual(expect.arrayContaining(["aud-type", "sub-type"]));
  });
  it("algorithm validator reports confusion and allow-list failures", async () => {
    const r = await rep("jwt-algorithm-validator", { token: FX_TOKENS.HS256, allowedAlgorithms: "RS256", key: FX_KEYS.rsa.publicPem });
    expect(ids(r, "fail")).toEqual(expect.arrayContaining(["allowed", "key-fit"]));
    expect(
      (await rep("jwt-algorithm-validator", { token: FX_TOKENS.RS256, allowedAlgorithms: "RS256", key: FX_KEYS.rsa.publicPem })).verdict,
    ).not.toBe("fail");
  });
  it("expiration, not-before, issued-at and clock-skew behave at the boundaries", async () => {
    expect(
      ids(await rep("jwt-expiration-validator", { token: FX_TOKENS.HS256, now: String(FX_NOW + 3600 + 59), clockSkew: 60 }), "fail"),
    ).toEqual([]);
    expect(
      ids(await rep("jwt-expiration-validator", { token: FX_TOKENS.HS256, now: String(FX_NOW + 3600 + 60), clockSkew: 60 }), "fail"),
    ).toContain("exp");
    expect(ids(await rep("jwt-expiration-validator", { token: FX_TOKENS.HS256, now: NOW, maxLifetime: "15m" }), "fail")).toContain(
      "lifetime",
    );
    expect(
      ids(await rep("jwt-not-before-validator", { token: FX_TOKENS.HS256, now: String(FX_NOW - 30), clockSkew: 0 }), "fail"),
    ).toContain("nbf");
    expect(ids(await rep("jwt-not-before-validator", { token: FX_TOKENS.HS256, now: String(FX_NOW - 30), clockSkew: 60 }), "fail")).toEqual(
      [],
    );
    expect(ids(await rep("jwt-issued-at-validator", { token: FX_TOKENS.HS256, now: NOW, maxAge: "5m" }), "fail")).toContain("max-age");
    const c = await rep("jwt-clock-skew-validator", { token: FX_TOKENS.HS256, now: String(FX_NOW - 12), clockSkew: 30 });
    expect(c.claims).toBeTruthy();
    expect((c.claims as { claim: string; atZeroSkew: string; atYourSkew: string }[]).find((x) => x.claim === "iat")).toMatchObject({
      atZeroSkew: "fail",
      atYourSkew: "pass",
    });
    expect(c.recommendedSkewSeconds).toBe(30);
  });
  it("issuer, audience and subject validators compare exact strings and warn without expectations", async () => {
    expect((await rep("jwt-issuer-validator", { token: FX_TOKENS.HS256, issuer: "https://issuer.example.test/" })).verdict).toBe("fail");
    expect(ids(await rep("jwt-issuer-validator", { token: FX_TOKENS.HS256 }), "warn")).toContain("issuer-config");
    expect((await rep("jwt-audience-validator", { token: FX_TOKENS.HS256, audience: "https://api.example.test" })).verdict).toBe("pass");
    expect((await rep("jwt-subject-validator", { token: FX_TOKENS.HS256, subject: "other" })).verdict).toBe("fail");
    expect((await rep("jwt-subject-validator", { token: FX_TOKENS.HS256, subject: "user-1234" })).verdict).toBe("pass");
  });
  it("claims validator with a key adds the signature result", async () => {
    const r = await rep("jwt-claims-validator", { token: FX_TOKENS.HS256, key: FX_OTHER_SECRET, now: NOW });
    expect(r.verification.verified).toBe(false);
    expect(ids(r, "fail")).toContain("signature");
  });
});

describe("structure validator and verification tester", () => {
  it("explains padding, whitespace, JWE and wrong part counts", async () => {
    expect(ids(await rep("jwt-token-structure-validator", { token: FX_TOKENS.HS256 + "=" }), "fail")).toContain("signature-base64url");
    expect(ids(await rep("jwt-token-structure-validator", { token: FX_TOKENS.HS256.replace(".", " .") }), "fail").length).toBeGreaterThan(
      0,
    );
    expect(ids(await rep("jwt-token-structure-validator", { token: "a.b.c.d.e" }), "fail")).toContain("parts");
    expect((await rep("jwt-token-structure-validator", { token: FX_TOKENS.HS256 })).verdict).toBe("pass");
    expect((await rep("jwt-token-structure-validator", { token: "\u0000" })).verdict).toBe("fail");
    await expect(rep("jwt-token-structure-validator", { token: "x".repeat(1_000_001) })).rejects.toThrow();
  });
  it("tester finds a secret that only works as base64 and diagnoses failures", async () => {
    const b64secret = b64uEncode(utf8("the-real-bytes-0123456789-abcdefghijklmnop"));
    const token = await signCompact({ alg: "HS256", typ: "JWT" }, { sub: "x" }, { kty: "oct", k: b64secret });
    const r = await rep("jwt-token-verification-tester", { token, key: b64secret });
    expect(r.verified).toBe(true);
    expect((r.diagnosis as string[]).join(" ")).toMatch(/base64url/);
    const bad = await rep("jwt-token-verification-tester", { token: FX_TOKENS.RS256, key: FX_HS_SECRET });
    expect(bad.verified).toBe(false);
    expect((bad.diagnosis as string[]).join(" ")).toMatch(/Wrong key type/);
    const alg = await rep("jwt-token-verification-tester", { token: FX_TOKENS.HS256, key: FX_HS_SECRET, allowedAlgorithms: "HS512" });
    expect((alg.diagnosis as string[]).join(" ")).toMatch(/Wrong algorithm/);
    const none = await rep("jwt-token-verification-tester", { token: FX_TOKENS.none, key: FX_HS_SECRET });
    expect((none.diagnosis as string[]).join(" ")).toMatch(/unsecured/);
  });
});
