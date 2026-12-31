/* Per-algorithm generator/validator, comparison and compatibility tools. */
import { describe, expect, it } from "vitest";
import * as jose from "jose";
import { FX_HS_SECRET, FX_KEYS, FX_NOW, FX_PAYLOAD, FX_TOKENS } from "../core/fixtures";
import { b64uEncode, utf8 } from "../core/bytes";
import { signCompact } from "../core/jwt";
import { algorithmTools } from "../tools/algorithms";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = Record<string, any>;
const run = async (slug: string, options: Record<string, string | number | boolean>) => {
  const r = (await algorithmTools[slug].run({ text: "", options, files: [] })) as { text: string };
  return JSON.parse(r.text) as R;
};
const NOW = String(FX_NOW + 600);
const ALGS = [
  "HS256",
  "HS384",
  "HS512",
  "RS256",
  "RS384",
  "RS512",
  "PS256",
  "PS384",
  "PS512",
  "ES256",
  "ES384",
  "ES512",
  "ES256K",
  "EdDSA",
] as const;
const keyOf: Record<string, keyof typeof FX_KEYS | "hs"> = {
  HS: "hs",
  RS: "rsa",
  PS: "rsa",
  ES2: "p256",
  ES3: "p384",
  ES5: "p521",
  ES256K: "k1",
  EdDSA: "ed25519",
};
const pick = (alg: string) =>
  alg === "ES256K" ? keyOf.ES256K : alg === "EdDSA" ? keyOf.EdDSA : alg.startsWith("ES") ? keyOf["ES" + alg[2]] : keyOf[alg.slice(0, 2)];

describe("per-algorithm tools", () => {
  for (const alg of ALGS) {
    it(`${alg}: generate then validate round trip`, async () => {
      const slug = `jwt-${alg.toLowerCase()}-generator-validator`;
      const k = pick(alg);
      const hs = k === "hs";
      const priv = hs ? FX_HS_SECRET : JSON.stringify(FX_KEYS[k as keyof typeof FX_KEYS].privateJwk);
      const pub = hs ? FX_HS_SECRET : JSON.stringify(FX_KEYS[k as keyof typeof FX_KEYS].publicJwk);
      const name = hs ? "secret" : "key";
      const g = await run(slug, { mode: "generate", payload: JSON.stringify(FX_PAYLOAD), [name]: priv, now: NOW });
      expect(g.selfVerification.signatureValid).toBe(true);
      expect(g.header.alg).toBe(alg);
      const v = await run(slug, { mode: "validate", token: g.token, [name]: pub, now: NOW });
      expect(v.valid).toBe(true);
      expect(v.verification.signatureValid).toBe(true);
    });
    it(`${alg}: fixture token validates and a tampered one fails`, async () => {
      const slug = `jwt-${alg.toLowerCase()}-generator-validator`;
      const k = pick(alg);
      const hs = k === "hs";
      const pub = hs ? FX_HS_SECRET : JSON.stringify(FX_KEYS[k as keyof typeof FX_KEYS].publicJwk);
      const name = hs ? "secret" : "key";
      const tok = FX_TOKENS[alg];
      expect((await run(slug, { mode: "validate", token: tok, [name]: pub, now: NOW })).valid).toBe(true);
      const [h, , s] = tok.split(".");
      const forged = `${h}.${btoa(JSON.stringify({ sub: "admin", exp: FX_NOW + 9999 })).replace(/=/g, "")}.${s}`;
      const bad = await run(slug, { mode: "validate", token: forged, [name]: pub, now: NOW });
      expect(bad.valid).toBe(false);
      expect(bad.payload).toMatch(/withheld/);
    });
  }
  it("rejects a token of another algorithm and alg none", async () => {
    const r = await run("jwt-hs256-generator-validator", { mode: "validate", token: FX_TOKENS.HS512, secret: FX_HS_SECRET, now: NOW });
    expect(r.valid).toBe(false);
    const n = await run("jwt-hs256-generator-validator", { mode: "validate", token: FX_TOKENS.none, secret: FX_HS_SECRET, now: NOW });
    expect(n.valid).toBe(false);
  });
  it("flags expired tokens after a valid signature", async () => {
    const r = await run("jwt-hs256-generator-validator", { mode: "validate", token: FX_TOKENS.expired, secret: FX_HS_SECRET, now: NOW });
    expect(r.verification.signatureValid).toBe(true);
    expect(r.valid).toBe(false);
  });
  it("blocks algorithm confusion: RS256 tool, HS256 token signed with the public PEM", async () => {
    const token = await signCompact({ alg: "HS256" }, { sub: "admin" }, { kty: "oct", k: b64uEncode(utf8(FX_KEYS.rsa.publicPem)) });
    const r = await run("jwt-rs256-generator-validator", { mode: "validate", token, key: FX_KEYS.rsa.publicPem, now: NOW });
    expect(r.valid).toBe(false);
    expect(r.findings.some((f: { id: string }) => f.id === "alg-confusion")).toBe(true);
  });
  it("refuses a wrong key type and a short HS secret warns", async () => {
    await expect(
      run("jwt-es256-generator-validator", { mode: "generate", payload: "{}", key: JSON.stringify(FX_KEYS.p384.privateJwk) }),
    ).rejects.toThrow();
    const g = await run("jwt-hs512-generator-validator", { mode: "generate", payload: '{"sub":"a"}', secret: "short" });
    expect(g.warnings.join(" ")).toMatch(/512 bits/);
  });
  it("cross-checks generated tokens with jose", async () => {
    const g = await run("jwt-rs256-generator-validator", {
      mode: "generate",
      payload: JSON.stringify(FX_PAYLOAD),
      key: JSON.stringify(FX_KEYS.rsa.privateJwk),
    });
    const key = await jose.importJWK(FX_KEYS.rsa.publicJwk as never, "RS256");
    await expect(jose.jwtVerify(g.token, key, { currentDate: new Date((FX_NOW + 5) * 1000) })).resolves.toBeTruthy();
    const ed = await run("jwt-eddsa-generator-validator", {
      mode: "generate",
      payload: JSON.stringify(FX_PAYLOAD),
      key: JSON.stringify(FX_KEYS.ed448.privateJwk),
    });
    expect(ed.header.alg).toBe("EdDSA");
    const v = await run("jwt-eddsa-generator-validator", {
      mode: "validate",
      token: ed.token,
      key: JSON.stringify(FX_KEYS.ed448.publicJwk),
      now: NOW,
    });
    expect(v.valid).toBe(true);
  });
  it("deterministic algorithms give identical signatures; PS and ES do not", async () => {
    const opts = (k: string, j: unknown) => ({ mode: "generate", payload: '{"a":1}', key: JSON.stringify(j) });
    const a = await run("jwt-rs256-generator-validator", opts("rsa", FX_KEYS.rsa.privateJwk));
    const b = await run("jwt-rs256-generator-validator", opts("rsa", FX_KEYS.rsa.privateJwk));
    expect(a.token).toBe(b.token);
    const p1 = await run("jwt-ps256-generator-validator", opts("rsa", FX_KEYS.rsa.privateJwk));
    const p2 = await run("jwt-ps256-generator-validator", opts("rsa", FX_KEYS.rsa.privateJwk));
    expect(p1.token).not.toBe(p2.token);
  });
  it("output never contains the secret", async () => {
    const g = await run("jwt-hs256-generator-validator", { mode: "generate", payload: '{"a":1}', secret: FX_HS_SECRET });
    expect(JSON.stringify(g)).not.toContain(FX_HS_SECRET);
  });
});

describe("comparison and compatibility", () => {
  it("compares all 14 algorithms with real sizes", async () => {
    const r = await run("jwt-signing-algorithm-comparison", {});
    expect(r.count).toBe(14);
    const es = r.algorithms.find((a: { algorithm: string }) => a.algorithm === "ES512");
    expect(es.signatureBytes).toBe(132);
    const rs = (await run("jwt-signing-algorithm-comparison", { algorithms: "RS256", rsaBits: 3072 })).algorithms[0];
    expect(rs.signatureBytes).toBe(384);
    await expect(run("jwt-signing-algorithm-comparison", { algorithms: "XX1" })).rejects.toThrow();
  });
  it("lists compatible algorithms per key type", async () => {
    const r = await run("jwt-algorithm-compatibility-checker", { key: JSON.stringify(FX_KEYS.p384.publicJwk) });
    expect(r.results[0].compatibleAlgorithms).toEqual(["ES384"]);
    const rsa = await run("jwt-algorithm-compatibility-checker", { key: FX_KEYS.rsa.privatePem });
    expect(rsa.results[0].compatibleAlgorithms).toContain("PS512");
    const hs = await run("jwt-algorithm-compatibility-checker", { key: FX_HS_SECRET, token: FX_TOKENS.HS256 });
    expect(hs.token.fitsFirstKey).toBe(true);
    expect(hs.token.verification.performed).toBe(false);
    const conf = await run("jwt-algorithm-compatibility-checker", { key: FX_KEYS.rsa.publicPem, token: FX_TOKENS.HS256 });
    expect(conf.token.fitsFirstKey).toBe(false);
    expect(conf.token.warning).toMatch(/confusion/);
  });
});
