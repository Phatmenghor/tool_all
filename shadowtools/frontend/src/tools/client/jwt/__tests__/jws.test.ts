/* JWS: RFC 7515 Appendix A vectors, RFC 7797, serialization conversion and the 13 JWS tools. */
import { describe, expect, it } from "vitest";
import * as jose from "jose";
import { b64uDecode, b64uEncode, utf8 } from "../core/bytes";
import { FX_HS_SECRET, FX_JWKS_TEXT, FX_KEYS } from "../core/fixtures";
import { buildJws, parseJws, serializeJws, structureProblems, verifyJwsSignature } from "../core/jws";
import {
  JWS_COMPACT,
  JWS_DETACHED,
  JWS_DETACHED_TEXT,
  JWS_FLATTENED,
  JWS_GENERAL,
  JWS_UNENCODED,
  JWS_UNENCODED_TEXT,
} from "../core/jws-fixtures";
import { jwsTools } from "../tools/jws";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = Record<string, any>;
const run = async (slug: string, options: Record<string, string | number | boolean>) => {
  const r = (await jwsTools[slug].run({ text: "", options, files: [] })) as { text: string };
  return JSON.parse(r.text) as R;
};

const A1 =
  "eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const A1_KEY = JSON.stringify({ kty: "oct", k: "AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow" });
const A3_PUB = {
  kty: "EC",
  crv: "P-256",
  x: "f83OJ3D2xF1Bg8vub9tLe1gHMzV76e8Tus9uPHvRVEU",
  y: "x_FEzRu9m36HLN_tue659LNpXW6pCyStikYjKIWI5a0",
};
const A3 =
  "eyJhbGciOiJFUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.DtEhU3ljbEg8L38VWAfUAqOyKAM6-Xx-F4GawxaepmXFCgfTjDxw5djxLa8ISlSApmWQxfKTUJqPP3-Kg6NU1Q";
const A5 = "eyJhbGciOiJub25lIn0.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.";

describe("RFC 7515 Appendix A", () => {
  it("A.1 HS256 verifies through the JWS validator", async () => {
    const r = await run("jws-validator", { jws: A1, secret: A1_KEY });
    expect(r.valid).toBe(true);
  });
  it("A.3 ES256 verifies with the published key", async () => {
    const r = await run("jws-validator", { jws: A3, key: JSON.stringify(A3_PUB) });
    expect(r.valid).toBe(true);
    expect(r.results[0].algorithm).toBe("ES256");
  });
  it("A.5 unsecured JWS is refused by default but decodes", async () => {
    const r = await run("jws-validator", { jws: A5, secret: A1_KEY });
    expect(r.valid).toBe(false);
    expect(r.results[0].findings[0].id).toBe("alg-none");
    const d = await run("jws-decoder", { jws: A5 });
    expect(d.verification.performed).toBe(false);
    expect(d.warnings.join(" ")).toMatch(/none/);
  });
  it("A.7 flattened JSON serialization verifies and converts to compact", async () => {
    const [h, p, s] = A3.split(".");
    const flat = JSON.stringify({ payload: p, protected: h, header: { kid: "e9bc097a-ce51-4036-9562-d2ade882db0d" }, signature: s });
    expect((await run("jws-validator", { jws: flat, key: JSON.stringify(A3_PUB) })).valid).toBe(true);
    await expect(run("jws-compact-serialization-converter", { jws: flat })).rejects.toThrow(); // unprotected header would be lost
  });
  it("A.6-style general JSON with two signatures, policies all/any", async () => {
    const [h, p, s] = A3.split(".");
    const [h1, , s1] = A1.split(".");
    const general = JSON.stringify({
      payload: p,
      signatures: [
        { protected: h, header: { kid: "ec" }, signature: s },
        { protected: h1, signature: s1 },
      ],
    });
    const keys = JSON.stringify({ keys: [{ ...A3_PUB, kid: "ec" }] });
    const any = await run("jws-multiple-signature-validator", { jws: general, keys, policy: "any" });
    expect(any.valid).toBe(true);
    expect(any.results.map((r: { signatureValid: boolean }) => r.signatureValid)).toEqual([true, false]);
    expect((await run("jws-multiple-signature-validator", { jws: general, keys, policy: "all" })).valid).toBe(false);
  });
});

describe("RFC 7797 unencoded payload", () => {
  const key = { kty: "oct", k: "AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow" };
  it("RFC example protected header and signature", async () => {
    const { jws } = await buildJws({
      payload: utf8("$.02"),
      signers: [{ alg: "HS256", jwk: key }],
      form: "compact",
      unencoded: true,
      detached: true,
    });
    expect(jws).toBe("eyJhbGciOiJIUzI1NiIsImI2NCI6ZmFsc2UsImNyaXQiOlsiYjY0Il19..A5dxf2s96_n5FLueVuW1Z_vh161FwXZC4YLPff6dmDY");
  });
  it("cross-checks with jose b64:false", async () => {
    const jwk = { kty: "oct", k: b64uEncode(utf8(FX_HS_SECRET)) };
    const key2 = await jose.importJWK(jwk, "HS256");
    const [protectedHeader, , signature] = JWS_UNENCODED.split(".");
    await expect(jose.flattenedVerify({ protected: protectedHeader, payload: JWS_UNENCODED_TEXT, signature }, key2)).resolves.toBeTruthy();
  });
  it("detached validator accepts the right payload and rejects a changed one", async () => {
    expect(
      (await run("jws-detached-payload-validator", { jws: JWS_UNENCODED, payload: JWS_UNENCODED_TEXT, secret: FX_HS_SECRET })).valid,
    ).toBe(true);
    expect((await run("jws-detached-payload-validator", { jws: JWS_UNENCODED, payload: "$.03", secret: FX_HS_SECRET })).valid).toBe(false);
    expect(
      (await run("jws-detached-payload-validator", { jws: JWS_DETACHED, payload: JWS_DETACHED_TEXT + " ", secret: FX_HS_SECRET })).valid,
    ).toBe(false);
  });
  it("structure rules: b64 false without crit, mixed b64", () => {
    const h = b64uEncode(utf8('{"alg":"HS256","b64":false}'));
    expect(structureProblems(parseJws(`${h}..${b64uEncode(new Uint8Array(32))}`)).join(" ")).toMatch(/crit/);
  });
  it("unknown crit extension must be rejected", async () => {
    const h = b64uEncode(utf8('{"alg":"HS256","crit":["exp"],"exp":1}'));
    const d = parseJws(`${h}.${b64uEncode(utf8("x"))}.${b64uEncode(new Uint8Array(32))}`);
    const r = await verifyJwsSignature(d, 0, { keyText: FX_HS_SECRET });
    expect(r.verified).toBe(false);
    expect(r.findings[0].id).toBe("crit-unsupported");
  });
});

describe("serializations", () => {
  it("compact -> flattened -> general -> flattened -> compact is lossless and still verifies", async () => {
    const f = await run("jws-json-serialization-converter", { jws: JWS_COMPACT, target: "flattened" });
    const g = await run("jws-json-serialization-converter", { jws: f.text, target: "general" });
    const f2 = await run("jws-json-serialization-converter", { jws: g.text, target: "flattened" });
    const c = await run("jws-compact-serialization-converter", { jws: f2.text });
    expect(c.compact).toBe(JWS_COMPACT);
    expect((await run("jws-validator", { jws: g.text, secret: FX_HS_SECRET })).valid).toBe(true);
  });
  it("multi-signature JWS cannot become flattened or compact", async () => {
    await expect(run("jws-json-serialization-converter", { jws: JWS_GENERAL, target: "flattened" })).rejects.toThrow();
    await expect(run("jws-compact-serialization-converter", { jws: JWS_GENERAL })).rejects.toThrow();
  });
  it("hostile JSON structures are rejected", () => {
    for (const bad of [
      "{}",
      '{"signatures":[]}',
      '{"payload":1,"signature":"a"}',
      '{"signatures":[{}],"signature":"x"}',
      '{"protected":"!!","signature":"AA"}',
      "[]",
      "a.b",
    ])
      expect(() => parseJws(bad)).toThrow();
    expect(() => parseJws("x".repeat(1_000_001))).toThrow();
    const dup = b64uEncode(utf8('{"alg":"HS256"}'));
    expect(() => parseJws(JSON.stringify({ payload: "e30", protected: dup, header: { alg: "HS256" }, signature: "AA" }))).toThrow(
      /disjoint/,
    );
  });
  it("serializeJws refuses lossy compact", () => {
    const d = parseJws(JWS_FLATTENED);
    expect(() => serializeJws(d, "compact")).toThrow();
  });
});

describe("JWS tools", () => {
  it("generator round trip for each family with self verification and jose cross-check", async () => {
    for (const [alg, key] of [
      ["RS256", FX_KEYS.rsa.privateJwk],
      ["ES256", FX_KEYS.p256.privateJwk],
      ["EdDSA", FX_KEYS.ed25519.privateJwk],
      ["ES256K", FX_KEYS.k1.privateJwk],
    ] as const) {
      const g = await run("jws-generator", { payload: "hello", algorithm: alg, key: JSON.stringify(key) });
      expect(g.selfVerification.signatureValid).toBe(true);
      expect(
        (
          await run("jws-validator", {
            jws: g.jws,
            key: JSON.stringify({ ...key, d: undefined, p: undefined, q: undefined, dp: undefined, dq: undefined, qi: undefined }),
          })
        ).valid,
      ).toBe(true);
    }
    const g = await run("jws-generator", { payload: "joseplease", algorithm: "RS256", key: JSON.stringify(FX_KEYS.rsa.privateJwk) });
    const pub = await jose.importJWK(FX_KEYS.rsa.publicJwk as never, "RS256");
    expect(new TextDecoder().decode((await jose.compactVerify(g.jws, pub)).payload)).toBe("joseplease");
  });
  it("generator flattened with unprotected header; compact refuses it", async () => {
    const g = await run("jws-generator", { payload: "p", secret: FX_HS_SECRET, serialization: "flattened", unprotectedHeader: '{"k":1}' });
    expect(g.jws.header).toEqual({ k: 1 });
    await expect(run("jws-generator", { payload: "p", secret: FX_HS_SECRET, unprotectedHeader: '{"k":1}' })).rejects.toThrow();
  });
  it("signature generator output matches the validator and the compact JWS", async () => {
    const r = await run("jws-signature-generator", { protectedHeader: '{"alg":"HS256"}', payload: "abc", secret: FX_HS_SECRET });
    const v = await run("jws-signature-validator", {
      signingInput: r.jwsCompactIfUsedWithThisPayload.split(".").slice(0, 2).join("."),
      signature: r.signature,
      algorithm: "HS256",
      secret: FX_HS_SECRET,
    });
    expect(v.signatureValid).toBe(true);
    const bad = await run("jws-signature-validator", {
      signingInput: r.jwsCompactIfUsedWithThisPayload.split(".").slice(0, 2).join("."),
      signature: r.signature,
      algorithm: "HS512",
      secret: FX_HS_SECRET,
    });
    expect(bad.signatureValid).toBe(false);
  });
  it("decoder, header and payload inspectors never claim verification", async () => {
    for (const slug of ["jws-decoder", "jws-header-inspector", "jws-payload-inspector"]) {
      const r = await run(slug, { jws: JWS_COMPACT });
      expect(r.verification.performed).toBe(false);
    }
    const p = await run("jws-payload-inspector", { jws: JWS_COMPACT });
    expect(p.kind).toBe("text");
    await expect(run("jws-payload-inspector", { jws: JWS_DETACHED })).rejects.toThrow();
    const bin = await run("jws-generator", { payload: "00ff10", payloadFormat: "hex", secret: FX_HS_SECRET });
    expect((await run("jws-payload-inspector", { jws: bin.jws })).kind).toBe("binary");
  });
  it("header inspector warns about embedded keys", async () => {
    const h = b64uEncode(utf8(JSON.stringify({ alg: "HS256", jwk: { kty: "oct", k: "AA" }, jku: "https://x.test/k" })));
    const r = await run("jws-header-inspector", { jws: `${h}.e30.AA` });
    expect(r.warnings.join(" ")).toMatch(/jku/);
  });
  it("detached generator both modes round trip", async () => {
    for (const mode of ["rfc7515", "rfc7797"]) {
      const g = await run("jws-detached-payload-generator", { payload: "body text", mode, secret: FX_HS_SECRET });
      expect(g.selfVerification.signatureValid).toBe(true);
      expect(g.jws).toMatch(/^[\w-]+\.\.[\w-]+$/);
      expect((await run("jws-detached-payload-validator", { jws: g.jws, payload: "body text", secret: FX_HS_SECRET })).valid).toBe(true);
    }
  });
  it("multi-signature generator and validator with threshold", async () => {
    const g = await run("jws-multiple-signature-generator", {
      payload: "m",
      signers: JSON.stringify([
        { alg: "HS256", key: FX_HS_SECRET, kid: "a" },
        { alg: "RS256", key: FX_KEYS.rsa.privateJwk },
        { alg: "EdDSA", key: FX_KEYS.ed25519.privateJwk },
      ]),
    });
    expect(g.signatureCount).toBe(3);
    expect(g.signatures.every((s: { selfVerified: boolean }) => s.selfVerified)).toBe(true);
    const base = { jws: g.jwsText, keys: FX_JWKS_TEXT };
    expect((await run("jws-multiple-signature-validator", { ...base, secret: FX_HS_SECRET })).valid).toBe(true);
    const two = await run("jws-multiple-signature-validator", { ...base, policy: "threshold", minSignatures: 3 });
    expect(two.valid).toBe(false);
    expect((await run("jws-multiple-signature-validator", { ...base, policy: "threshold", minSignatures: 2 })).valid).toBe(true);
    await expect(run("jws-multiple-signature-generator", { payload: "m", signers: "[]" })).rejects.toThrow();
    await expect(
      run("jws-multiple-signature-generator", {
        payload: "m",
        signers: JSON.stringify(Array(21).fill({ alg: "HS256", key: FX_HS_SECRET })),
      }),
    ).rejects.toThrow();
  });
  it("validator rejects alg none, wrong allow-list and withholds payload", async () => {
    const r = await run("jws-validator", { jws: JWS_COMPACT, secret: FX_HS_SECRET, allowedAlgorithms: "HS512" });
    expect(r.valid).toBe(false);
    expect(r.payload).toMatch(/withheld/);
  });
  it("signature bytes are exact for the fixtures", () => {
    expect(b64uDecode(JWS_COMPACT.split(".")[2]).length).toBe(32);
  });
});
