import { describe, expect, it } from "vitest";
import {
  dhShared,
  dsaSign,
  dsaVerify,
  eciesDecrypt,
  eciesEncrypt,
  elgamalDecrypt,
  elgamalEncrypt,
  elgamalKeyPair,
  ffKeyPair,
  modPow,
  modpPrime,
} from "../algos/asym";
import { generate } from "../algos/keys";
import { generateRsa, inspectRsa, rsaDecrypt, rsaEncrypt, rsaSign, rsaVerify } from "../algos/rsa";
import { utf8 } from "../core/bytes";

describe("MODP groups", () => {
  it("RFC 3526 prime 2048 is derived exactly (prefix, suffix, Fermat on p and (p-1)/2)", () => {
    const p = modpPrime(2048);
    const hex = p.toString(16).toUpperCase();
    expect(hex.startsWith("FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD1")).toBe(true);
    expect(hex.endsWith("FFFFFFFFFFFFFFFF")).toBe(true);
    expect(hex.length).toBe(512);
    expect(modPow(2n, p - 1n, p)).toBe(1n);
    const q = (p - 1n) / 2n;
    expect(modPow(2n, q - 1n, q)).toBe(1n);
  });
  it("DH agrees, ElGamal and DSA round trip, tamper fails", async () => {
    const a = ffKeyPair(2048);
    const b = ffKeyPair(2048);
    expect(dhShared(2048, a.x, b.y)).toBe(dhShared(2048, b.x, a.y));
    expect(() => dhShared(2048, a.x, 1n)).toThrow();
    const k = elgamalKeyPair(2048);
    const ct = elgamalEncrypt(2048, k.y, utf8("hi elgamal"));
    expect(new TextDecoder().decode(elgamalDecrypt(2048, k.x, ct.c1, ct.c2))).toBe("hi elgamal");
    const m = utf8("0123456789abcdef0123456789abcdef");
    const sig = await dsaSign(2048, k.x, m);
    expect(dsaVerify(2048, k.y, m, sig.r, sig.s)).toBe(true);
    expect(dsaVerify(2048, k.y, utf8("0123456789abcdef0123456789abcdeX"), sig.r, sig.s)).toBe(false);
  }, 60000);
});

describe("ECIES envelope", () => {
  it.each(["x25519", "p256"] as const)("%s round trip and tamper", (c) => {
    const k = generate(c);
    const blob = eciesEncrypt(c, k.pub, utf8("secret"));
    expect(new TextDecoder().decode(eciesDecrypt(c, k.priv!, blob))).toBe("secret");
    blob[blob.length - 1] ^= 1;
    expect(() => eciesDecrypt(c, k.priv!, blob)).toThrow();
  });
});

describe("RSA", () => {
  it("generates, encrypts (OAEP / PKCS1), signs (PKCS1 / PSS) and validates", async () => {
    const pair = await generateRsa(2048);
    for (const scheme of ["oaep", "pkcs1"] as const) {
      const ct = await rsaEncrypt(pair.publicSpki, utf8("rsa message"), scheme, "sha256");
      expect(new TextDecoder().decode(await rsaDecrypt(pair.privatePkcs8, "", ct, scheme, "sha256"))).toBe("rsa message");
    }
    for (const scheme of ["pkcs1", "pss"] as const) {
      const sig = await rsaSign(pair.privatePkcs8, "", utf8("msg"), scheme, "sha256");
      expect(await rsaVerify(pair.publicSpki, utf8("msg"), sig, scheme, "sha256")).toBe(true);
      expect(await rsaVerify(pair.publicSpki, utf8("msG"), sig, scheme, "sha256")).toBe(false);
    }
    const info = await inspectRsa(pair.privatePkcs1);
    expect(info.valid).toBe(true);
  }, 120000);
});
