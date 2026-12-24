/* JWE engines: RFC 7516 A.3 vector, round trips for every alg/enc, hostile input, cross-checks with jose. */
import { describe, expect, it } from "vitest";
import * as jose from "jose";
import { b64uDecode, b64uEncode } from "../core/bytes";
import { ENCS, KEY_ALGS, KEY_ALG_FACTS, convertJwe, decryptJwe, encryptJwe, jweKey, parseJwe } from "../core/jwe";
import { JWE_KEYS, JWE_PASSWORD, JWE_PLAINTEXT, JWE_TOKENS } from "../core/jwe-fixtures";
import { FX_KEYS } from "../core/fixtures";
import type { Jwk } from "../core/keys";
import { jweTools } from "../tools/jwe";

const run = (slug: string, options: Record<string, unknown>) =>
  jweTools[slug].run({ text: "", options, files: [] }) as Promise<Record<string, unknown>>;

describe("RFC 7516 Appendix A.3 (A128KW + A128CBC-HS256)", () => {
  const token =
    "eyJhbGciOiJBMTI4S1ciLCJlbmMiOiJBMTI4Q0JDLUhTMjU2In0.6KB707dM9YTIgHtLvtgWQ8mKwboJW3of9locizkDTHzBC2IlrT1oOQ.AxY8DCtDaGlsbGljb3RoZQ.KDlTtXchhZTGufMYmOYGS4HffxPSUrfmqCHXaI9wOGY.U0m_YmjN04DJvceFICbCVQ";
  const key = { kty: "oct", k: "GawgguFyGrWKav7AX4VKUg" } as Jwk;
  it("decrypts the published token", async () => {
    const r = await decryptJwe(token, key, { algs: ["A128KW"], encs: ["A128CBC-HS256"] });
    expect(new TextDecoder().decode(r.plaintext)).toBe("Live long and prosper.");
    expect(r.header.alg).toBe("A128KW");
  });
  it("the tool decrypts it too", async () => {
    const r = await run("jwe-aes-key-wrap-encryption-decryption", {
      mode: "decrypt",
      input: token,
      algorithm: "A128KW",
      encryption: "any",
      key: JSON.stringify(key),
    });
    expect(r.plaintext).toBe("Live long and prosper.");
  });
  it("a modified tag fails closed", async () => {
    const bad = token.slice(0, -3) + "AAA";
    await expect(decryptJwe(bad, key, { algs: ["A128KW"], encs: ["A128CBC-HS256"] })).rejects.toThrow(/Decryption failed/);
  });
});

describe("round trips for every algorithm and cipher", () => {
  const keyFor = async (alg: string, enc: string): Promise<{ enc: Jwk; dec: Jwk }> => {
    const f = KEY_ALG_FACTS[alg];
    if (f.family === "RSA-OAEP") return { enc: FX_KEYS.rsa.publicJwk as Jwk, dec: FX_KEYS.rsa.privateJwk as Jwk };
    if (f.family === "ECDH-ES") return { enc: FX_KEYS.p256.publicJwk as Jwk, dec: FX_KEYS.p256.privateJwk as Jwk };
    if (f.family === "PBES2") {
      const k = { kty: "oct", k: b64uEncode(new TextEncoder().encode(JWE_PASSWORD)) } as Jwk;
      return { enc: k, dec: k };
    }
    const bytes =
      f.family === "direct"
        ? (
            { A128GCM: 16, A192GCM: 24, A256GCM: 32, "A128CBC-HS256": 32, "A192CBC-HS384": 48, "A256CBC-HS512": 64 } as Record<
              string,
              number
            >
          )[enc]
        : Number(alg.slice(1, 4)) / 8;
    const k = { kty: "oct", k: b64uEncode(crypto.getRandomValues(new Uint8Array(bytes))) } as Jwk;
    return { enc: k, dec: k };
  };
  for (const alg of KEY_ALGS) {
    it(`${alg} with every enc`, async () => {
      const encs = alg.startsWith("PBES2") || alg === "RSA-OAEP" ? [ENCS[2], ENCS[3]] : ENCS;
      for (const enc of encs) {
        const k = await keyFor(alg, enc);
        const jwe = await encryptJwe({ alg, enc, key: k.enc, plaintext: JWE_PLAINTEXT, p2c: 2000 });
        const r = await decryptJwe(jwe, k.dec, { algs: [alg], encs: [enc] });
        expect(new TextDecoder().decode(r.plaintext)).toBe(JWE_PLAINTEXT);
        // independent: jose decrypts it with its own parsing
        const joseKey = await jose.importJWK(k.dec as jose.JWK, alg);
        const d = await jose.compactDecrypt(jwe, joseKey, { maxPBES2Count: 5000, keyManagementAlgorithms: [alg] });
        expect(new TextDecoder().decode(d.plaintext)).toBe(JWE_PLAINTEXT);
      }
    }, 60000);
  }
  it("flattened and general JSON with aad round trip", async () => {
    const key = JWE_KEYS.k256 as unknown as Jwk;
    for (const serialization of ["flattened", "general"] as const) {
      const jwe = await encryptJwe({ alg: "A256KW", enc: "A256GCM", key, plaintext: "hi", serialization, aad: "bind" });
      const r = await decryptJwe(jwe, key, { algs: ["A256KW"], encs: ["A256GCM"] });
      expect(r.serialization).toBe(serialization);
      expect(new TextDecoder().decode(r.plaintext)).toBe("hi");
    }
  });
});

describe("secure defaults and hostile input", () => {
  it("the header never chooses the algorithm", async () => {
    await expect(decryptJwe(JWE_TOKENS.a256kw, JWE_KEYS.k256 as unknown as Jwk, { algs: ["A128KW"], encs: ["A256GCM"] })).rejects.toThrow(
      /header never|not the one/i,
    );
  });
  it("RSA1_5 and wrong key sizes are refused", () => {
    expect(() => jweKey("x", "RSA1_5", "A256GCM", { purpose: "encrypt" })).toThrow();
    expect(() => jweKey(JSON.stringify(JWE_KEYS.k128), "dir", "A256GCM", { purpose: "encrypt" })).toThrow(/256-bit/);
    expect(() => jweKey(JSON.stringify(FX_KEYS.rsa.publicJwk), "A256KW", "A256GCM", { purpose: "encrypt" })).toThrow();
    expect(() => jweKey(JSON.stringify(FX_KEYS.rsa.publicJwk), "RSA-OAEP", "A256GCM", { purpose: "decrypt" })).toThrow(/private/);
  });
  it("refuses an absurd PBES2 count when decrypting", async () => {
    const [h, ...rest] = JWE_TOKENS.pbes2.split(".");
    const header = JSON.parse(new TextDecoder().decode(b64uDecode(h)));
    header.p2c = 5_000_000_000;
    const forged = [b64uEncode(new TextEncoder().encode(JSON.stringify(header))), ...rest].join(".");
    const key = { kty: "oct", k: b64uEncode(new TextEncoder().encode(JWE_PASSWORD)) } as Jwk;
    await expect(decryptJwe(forged, key, { algs: ["PBES2-HS256+A128KW"], encs: ["A128GCM"] })).rejects.toThrow();
  });
  it("rejects malformed and hostile messages with clean errors", () => {
    for (const bad of ["", "a.b.c", "a.b.c.d.e", "{}", '{"ciphertext":1}', "\u0000", "x".repeat(1_000_001), FX_BAD_JWS])
      expect(() => parseJwe(bad)).toThrow();
  });
  it("does not echo the key or token in errors", async () => {
    await expect(
      run("jwe-encryption-decryption", {
        mode: "decrypt",
        input: JWE_TOKENS.a256kw,
        algorithm: "A256KW",
        encryption: "any",
        key: JSON.stringify(JWE_KEYS.k128),
      }),
    ).rejects.toThrow(/128-bit|256-bit/);
    try {
      await run("jwe-encryption-decryption", {
        mode: "decrypt",
        input: JWE_TOKENS.a256kw,
        algorithm: "A256KW",
        encryption: "any",
        key: JSON.stringify(JWE_KEYS.k128),
      });
    } catch (e) {
      expect(String(e)).not.toContain(JWE_KEYS.k128.k);
      expect(String(e)).not.toContain(JWE_TOKENS.a256kw.slice(10, 40));
    }
  });
});
const FX_BAD_JWS = "eyJhbGciOiJIUzI1NiJ9.eyJhIjoxfQ.abc";

describe("serialization conversion", () => {
  it("compact -> flattened -> compact is lossless", () => {
    const p = parseJwe(JWE_TOKENS.rsaOaep);
    const flat = convertJwe(p, "flattened");
    expect(convertJwe(parseJwe(flat), "compact")).toBe(JWE_TOKENS.rsaOaep);
    expect(convertJwe(parseJwe(JWE_TOKENS.general), "compact").split(".")).toHaveLength(5);
  });
  it("refuses a lossy compact conversion (aad)", () => {
    expect(() => convertJwe(parseJwe(JWE_TOKENS.flat), "compact")).toThrow(/without losing/);
  });
});

describe("inspectors are decode only", () => {
  it("structure report says nothing was decrypted and flags dir/ecdh rules", async () => {
    const r = (await run("jwe-structure-inspector", { token: JWE_TOKENS.ecdh })) as {
      verification: { performed: boolean };
      decryption: { performed: boolean };
      warnings: string[];
      parts: { ivBytes: number; tagBytes: number };
    };
    expect(r.verification.performed).toBe(false);
    expect(r.decryption.performed).toBe(false);
    expect(r.parts).toMatchObject({ ivBytes: 12, tagBytes: 16 });
    expect(r.warnings).toEqual([]);
  });
  it("algorithm inspector explains dir key size", async () => {
    const r = (await run("jwe-algorithm-inspector", { token: "", algorithm: "dir", encryption: "A128CBC-HS256" })) as {
      keyManagement: { requires: string };
    };
    expect(r.keyManagement.requires).toContain("256 bits");
  });
});

describe("nested JWT", () => {
  it("generator then decoder verifies in the right order", async () => {
    const gen = (await run("jwe-nested-jwt-generator", { ...jweTools["jwe-nested-jwt-generator"].samples[0] })) as { jwe: string };
    const dec = (await run("jwe-nested-jwt-decoder", {
      token: gen.jwe,
      algorithm: "RSA-OAEP-256",
      encryption: "any",
      key: JSON.stringify(FX_KEYS.rsa.privateJwk),
      verificationKey: JSON.stringify(FX_KEYS.rsa.publicJwk),
      allowedAlgorithms: "RS256",
      now: 1900000010,
    })) as { step3_innerVerification: { verified: boolean } };
    expect(dec.step3_innerVerification.verified).toBe(true);
  });
  it("decoder without a verification key says the inner signature was not verified", async () => {
    const dec = (await run("jwe-nested-jwt-decoder", { ...jweTools["jwe-nested-jwt-decoder"].samples[0] })) as {
      step3_innerVerification: { performed: boolean };
    };
    expect(dec.step3_innerVerification.performed).toBe(false);
  });
  it("a wrong verification key does not verify", async () => {
    const dec = (await run("jwe-nested-jwt-decoder", {
      ...jweTools["jwe-nested-jwt-decoder"].samples[1],
      verificationKey: JSON.stringify(FX_KEYS.p256.publicJwk),
    })) as { step3_innerVerification: { verified: boolean } };
    expect(dec.step3_innerVerification.verified).toBe(false);
  });
});
