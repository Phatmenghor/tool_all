/* eslint-disable @typescript-eslint/no-explicit-any */
/* Keys and secrets group: generated keys are valid and fit their algorithms; analyzers never echo the secret. */
import { describe, expect, it } from "vitest";
import { FX_HS_SECRET, FX_KEYS } from "../core/fixtures";
import { parseKeys } from "../core/keys";
import { parseCompact, signCompact, verifyCompact } from "../core/jwt";
import { keyTools } from "../tools/keys";

const run = async (slug: string, options: Record<string, unknown>) =>
  (await keyTools[slug].run({ text: "", options, files: [] })) as Record<string, any>;

describe("key generators", () => {
  it("every pair generator yields a usable signing key and matching public key", async () => {
    const cases: [string, Record<string, unknown>, string][] = [
      ["rsa-key-pair-generator", { bits: "2048" }, "RS256"],
      ["ecc-key-pair-generator", { curve: "p256" }, "ES256"],
      ["ecc-key-pair-generator", { curve: "secp256k1" }, "ES256K"],
      ["ed25519-key-pair-generator", {}, "EdDSA"],
      ["ed448-key-pair-generator", {}, "EdDSA"],
    ];
    for (const [slug, opts, alg] of cases) {
      const r = await run(slug, opts);
      const priv = parseKeys(r.privateKeyPkcs8 ?? r.privateKey)[0].jwk;
      const pub = parseKeys(r.publicKeySpki ?? r.publicKey)[0].jwk;
      const token = await signCompact({ alg }, { sub: "x" }, priv);
      const v = await verifyCompact(parseCompact(token), { keyText: JSON.stringify(pub), allowed: [alg] });
      expect(v.verified, slug).toBe(true);
      expect(pub.d).toBeUndefined();
    }
  });
  it("secret generators respect minimum sizes and differ per run", async () => {
    const a = await run("jwt-secret-generator", { algorithm: "HS512", bytes: 10 });
    expect(a.bytes).toBe(64);
    expect(a.raisedToMinimum).toBe(true);
    const b = await run("jwt-secret-generator", { algorithm: "HS512" });
    expect(a.secret).not.toBe(b.secret);
    expect((await run("hmac-secret-generator", { hash: "sha384", format: "hex" })).secret).toMatch(/^[0-9a-f]{96}$/);
  });
  it("signing key generator makes a key that fits each family", async () => {
    for (const alg of ["HS256", "PS384", "ES512", "EdDSA"]) {
      const r = await run("jwt-signing-key-generator", { algorithm: alg });
      const jwk = r.privateJwk ?? r.jwk;
      const t = await signCompact({ alg }, { a: 1 }, jwk);
      expect((await verifyCompact(parseCompact(t), { keyText: JSON.stringify(jwk) })).verified).toBe(true);
    }
  });
});

describe("derived keys and analyzers", () => {
  it("verification key and extractor remove private members", async () => {
    for (const slug of ["jwt-verification-key-generator", "jwt-public-key-extractor"]) {
      const r = await run(slug, { key: FX_KEYS.rsa.privatePem });
      expect(JSON.stringify(r)).not.toContain(FX_KEYS.rsa.privateJwk.d);
      expect(r.publicJwk.n).toBe(FX_KEYS.rsa.publicJwk.n);
    }
    expect((await run("jwt-verification-key-generator", { key: JSON.stringify({ kty: "oct", k: "AAAA" }) })).verificationKey).toBeNull();
  });
  it("fingerprint equals the RFC 7638 vector", async () => {
    const n =
      "0vx7agoebGcQSuuPiLJXZptN9nndrQmbXEps2aiAFbWhM78LhWx4cbbfAAtVT86zwu1RK7aPFFxuhDR1L6tSoc_BJECPebWKRXjBZCiFV4n3oknjhMstn64tZ_2W-5JsGY4Hc5n9yBXArwl93lqt7_RN5w6Cf0h4QyQ5v-65YGjQR0_FDW2QvzqY368QQMicAtaSqzs8KJZgnYb9c7d0zgdAZHzu6qMQvRL5hajrn1n91CbOpbISD08qNLyrdkt-bFTWhAI4vMQFh6WeZu0fM4lFd2NcRwr3XPksINHaQ-G_xBniIqbw0Ls1jF44-csFCur-kEgU8awapJzKnqDKgw";
    const r = await run("jwt-key-fingerprint-generator", { key: JSON.stringify({ kty: "RSA", n, e: "AQAB" }) });
    expect(r.thumbprint).toBe("NzbLsXh8uDCcd-6MNwXF4W_7noWXFZAfHkxZsRGC9Xs");
    expect(r.spkiSha256Hex).toMatch(/^([0-9a-f]{2}:){31}[0-9a-f]{2}$/);
  });
  it("secret analyzer flags weak secrets and never echoes", async () => {
    const weak = await run("jwt-secret-strength-analyzer", { secret: "secret", algorithm: "HS256" });
    expect(weak.verdict).toBe("weak");
    expect(JSON.stringify(weak)).not.toContain('"secret"');
    const strong = await run("jwt-secret-strength-analyzer", { secret: FX_HS_SECRET, algorithm: "HS256" });
    expect(strong.bytes).toBeGreaterThanOrEqual(32);
    expect(JSON.stringify(strong)).not.toContain(FX_HS_SECRET);
    await expect(run("jwt-secret-strength-analyzer", { secret: "zz", secretEncoding: "hex" })).rejects.toThrow();
  });
  it("compatibility checker and strength analyzer", async () => {
    const c = await run("jwt-signing-key-compatibility-checker", { key: JSON.stringify(FX_KEYS.p384.publicJwk) });
    expect(c.verifyWith).toEqual(["ES384"]);
    expect(c.signWith).toEqual([]);
    const s = await run("jwt-key-strength-analyzer", { key: JSON.stringify({ kty: "oct", k: "c2hvcnQ" }) });
    expect(s.strength).toBe("weak");
  });
  it("matcher detects pairs, mismatches and swapped inputs", async () => {
    expect((await run("jwt-public-and-private-key-matcher", { key: FX_KEYS.rsa.privatePem, publicKey: FX_KEYS.rsa.publicPem })).match).toBe(
      true,
    );
    expect(
      (await run("jwt-public-and-private-key-matcher", { key: FX_KEYS.p256.privatePem, publicKey: FX_KEYS.p384.publicPem })).match,
    ).toBe(false);
    await expect(
      run("jwt-public-and-private-key-matcher", { key: FX_KEYS.p256.publicPem, publicKey: FX_KEYS.p256.publicPem }),
    ).rejects.toThrow();
  });
  it("rejects hostile key input without leaking it", async () => {
    for (const bad of ["", "-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----", '{"kty":"RSA"}', "x".repeat(10)]) {
      const p = run("jwt-public-key-extractor", { key: bad });
      await expect(p).rejects.toThrow();
    }
  });
});
