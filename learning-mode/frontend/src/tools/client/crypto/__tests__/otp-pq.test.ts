import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, buildUri, hotp, parseUri, totp } from "../algos/otp";
import { utf8 } from "../core/bytes";
import { PQ_TOOLS } from "../tools/otp-pq";

describe("OTP vectors", () => {
  const key = utf8("12345678901234567890");
  it("RFC 4226 HOTP", async () => {
    const want = ["755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489"];
    for (let i = 0; i < 10; i++) expect(await hotp(key, BigInt(i))).toBe(want[i]);
  });
  it("RFC 6238 TOTP SHA1 / SHA256 / SHA512", async () => {
    expect(await totp(key, 59, 8)).toBe("94287082");
    expect(await totp(key, 1111111109, 8)).toBe("07081804");
    expect(await totp(utf8("12345678901234567890123456789012"), 59, 8, 30, "sha256")).toBe("46119246");
    expect(await totp(utf8("1234567890123456789012345678901234567890123456789012345678901234"), 59, 8, 30, "sha512")).toBe("90693936");
  });
  it("Base32 and URIs", () => {
    expect(base32Encode(utf8("foobar"))).toBe("MZXW6YTBOI");
    expect(new TextDecoder().decode(base32Decode("MZXW6YTBOI======"))).toBe("foobar");
    const u = buildUri({
      type: "totp",
      label: "alice@example.com",
      issuer: "Example",
      secret: "JBSWY3DPEHPK3PXP",
      algorithm: "sha1",
      digits: 6,
      period: 30,
    });
    expect(u).toBe("otpauth://totp/Example:alice%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Example&algorithm=SHA1&digits=6&period=30");
    expect(parseUri(u).secret).toBe("JBSWY3DPEHPK3PXP");
    expect(() => base32Decode("!!!")).toThrow();
  });
});

describe("post-quantum round trips", () => {
  const run = (slug: string, options: Record<string, unknown>) =>
    PQ_TOOLS[slug].run({ text: "", options }) as Promise<Record<string, string | boolean>> | Record<string, string | boolean>;
  it("ML-KEM encapsulate/decapsulate agree", async () => {
    const kp = (await run("ml-kem-key-pair-generator", { parameterSet: "ml-kem-768" })) as Record<string, string>;
    const enc = (await run("ml-kem-encapsulation-decapsulation", {
      operation: "encapsulate",
      parameterSet: "ml-kem-768",
      publicKey: kp.publicKey,
    })) as Record<string, string>;
    const dec = (await run("ml-kem-encapsulation-decapsulation", {
      operation: "decapsulate",
      parameterSet: "ml-kem-768",
      secretKey: kp.secretKey,
      cipherText: enc.cipherText,
    })) as Record<string, string>;
    expect(dec.sharedSecret).toBe(enc.sharedSecret);
  });
  it("ML-DSA and SLH-DSA sign/verify and detect tampering", async () => {
    for (const [gen, sign, val, set] of [
      ["ml-dsa-key-pair-generator", "ml-dsa-signature-generator", "ml-dsa-signature-validator", "ml-dsa-44"],
      ["slh-dsa-key-pair-generator", "slh-dsa-signature-generator", "slh-dsa-signature-validator", "slh-dsa-sha2-128f"],
    ]) {
      const kp = (await run(gen, { parameterSet: set })) as Record<string, string>;
      const s = (await run(sign, { input: "hello", parameterSet: set, secretKey: kp.secretKey })) as Record<string, string>;
      expect(
        (
          (await run(val, { input: "hello", parameterSet: set, publicKey: kp.publicKey, signature: s.signature })) as Record<
            string,
            boolean
          >
        ).valid,
      ).toBe(true);
      expect(
        (
          (await run(val, { input: "hellO", parameterSet: set, publicKey: kp.publicKey, signature: s.signature })) as Record<
            string,
            boolean
          >
        ).valid,
      ).toBe(false);
    }
  }, 120000);
});
