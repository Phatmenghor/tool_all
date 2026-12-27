/* Published known-answer vectors, run through the same engines the tool pages load: RFC 4648 §10 (Base16/32/64),
 * FIPS 180 / FIPS 202 examples (SHA-1, SHA-2, SHA-3), RFC 2202 / RFC 4231 test case 2 (HMAC) and the CRC-32 check value. */
import { describe, expect, it } from "vitest";
import { loadClientTool } from "../registry";

const run = async (slug: string, input: string, options: Record<string, unknown> = {}, files: File[] = []) => {
  const engine = (await loadClientTool(slug))!;
  return engine.run({ text: "", options: { input, ...options }, files });
};
const textOf = async (slug: string, input: string, options: Record<string, unknown> = {}) =>
  ((await run(slug, input, options)).text ?? "").trim();

// RFC 4648 section 10. The empty-string row is left out: these tools ask for input instead of returning nothing.
const PLAIN = ["f", "fo", "foo", "foob", "fooba", "foobar"];
const RFC4648: Record<string, string[]> = {
  "base64-encoder-decoder": ["Zg==", "Zm8=", "Zm9v", "Zm9vYg==", "Zm9vYmE=", "Zm9vYmFy"],
  "base64url-encoder-decoder": ["Zg", "Zm8", "Zm9v", "Zm9vYg", "Zm9vYmE", "Zm9vYmFy"],
  "base32-encoder-decoder": ["MY======", "MZXQ====", "MZXW6===", "MZXW6YQ=", "MZXW6YTB", "MZXW6YTBOI======"],
  "base32hex-encoder-decoder": ["CO======", "CPNG====", "CPNMU===", "CPNMUOG=", "CPNMUOJ1", "CPNMUOJ1E8======"],
  "base16-encoder-decoder": ["66", "666F", "666F6F", "666F6F62", "666F6F6261", "666F6F626172"],
};

describe("RFC 4648 test vectors", () => {
  for (const [slug, encoded] of Object.entries(RFC4648)) {
    it(`${slug} encodes and decodes`, async () => {
      for (const [i, plain] of PLAIN.entries()) {
        expect(await textOf(slug, plain), plain).toBe(encoded[i]);
        expect(await textOf(slug, encoded[i], { mode: "decode" }), encoded[i]).toBe(plain);
      }
    });
  }
  it.each(["base64-encoder", "base64-decoder"])("%s (developer tool)", async (slug) => {
    for (const [i, plain] of PLAIN.entries()) {
      const b64 = RFC4648["base64-encoder-decoder"][i];
      const [from, to] = slug === "base64-encoder" ? [plain, b64] : [b64, plain];
      expect(await textOf(slug, from), from).toBe(to);
    }
  });
});

const TWO_BLOCK = "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq";
const TWO_BLOCK_1024 = "abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu";

/** [slug, message, digest] */
const DIGESTS: [string, string, string][] = [
  ["sha-1-hash-generator", "abc", "a9993e364706816aba3e25717850c26c9cd0d89d"],
  ["sha-1-hash-generator", TWO_BLOCK, "84983e441c3bd26ebaae4aa1f95129e5e54670f1"],
  ["sha-224-hash-generator", "abc", "23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7"],
  ["sha-224-hash-generator", TWO_BLOCK, "75388b16512776cc5dba5da1fd890150b0c6455cb4f58b1952522525"],
  ["sha-256-hash-generator", "abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"],
  ["sha-256-hash-generator", TWO_BLOCK, "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"],
  [
    "sha-384-hash-generator",
    TWO_BLOCK_1024,
    "09330c33f71147e83d192fc782cd1b4753111b173b3b05d22fa08086e3b0f712fcc7c71a557e2db966c3e9fa91746039",
  ],
  [
    "sha-512-hash-generator",
    TWO_BLOCK_1024,
    "8e959b75dae313da8cf4f72814fc143f8f7779c6eb9f7fa17299aeadb6889018501d289e4900f7e4331b99dec4b5433ac7d329eeb6dd26545e96e55b874be909",
  ],
  ["sha-512-224-hash-generator", TWO_BLOCK_1024, "23fec5bb94d60b23308192640b0c453335d664734fe40e7268674af9"],
  ["sha-512-256-hash-generator", TWO_BLOCK_1024, "3928e184fb8690f840da3988121d31be65cb9d3ef83ee6146feac861e19b563a"],
  ["sha3-256-hash-generator", "abc", "3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532"],
];

/** Digests of one million "a" (FIPS 180 long-message example): too long for the text box, so hashed as a file. */
const MILLION: [string, string][] = [
  ["file-sha-1-calculator", "34aa973cd4c4daa4f61eeb2bdbad27316534016f"],
  ["file-sha-256-calculator", "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0"],
  [
    "file-sha-512-calculator",
    "e718483d0ce769644e2e42c7bc15b4638e1f98b13b2044285632a803afa973ebde0ff244877ea60a4cb0432ce577c31beb009c5c2c49aa2e4eadb217ad8cc09b",
  ],
];

const hex = async (slug: string, input: string, options: Record<string, unknown> = {}, files: File[] = []) => {
  const out = await run(slug, input, options, files);
  return JSON.stringify(out);
};

describe("FIPS 180 / 202 digests through the hash tools", () => {
  it.each(DIGESTS)("%s of %s", async (slug, message, digest) => {
    expect(await hex(slug, message)).toContain(digest);
  });
  it.each(MILLION)("%s of a million 'a'", async (slug, digest) => {
    expect(await hex(slug, "", {}, [new File(["a".repeat(1_000_000)], "million-a.txt")])).toContain(digest);
  });
  it.each([
    ["file-sha-1-calculator", "a9993e364706816aba3e25717850c26c9cd0d89d"],
    ["file-sha-256-calculator", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"],
  ])("%s hashes a file holding 'abc'", async (slug, digest) => {
    expect(await hex(slug, "", {}, [new File(["abc"], "abc.txt")])).toContain(digest);
  });
});

/** RFC 2202 (MD5, SHA-1) and RFC 4231 (SHA-2) test case 2: key "Jefe". */
const HMAC: [string, string][] = [
  ["hmac-md5-generator", "750c783e6ab0b503eaa86e310a5db738"],
  ["hmac-sha1-generator", "effcdf6ae5eb2fa2d27416d5f184df9c259a7c79"],
  ["hmac-sha224-generator", "a30e01098bc6dbbf45690f3a7e9e6d0f8bbea2a39e6148008fd05e44"],
  ["hmac-sha256-generator", "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843"],
  ["hmac-sha384-generator", "af45d2e376484031617f78d2b58a6b1b9c7ef464f5a01b47e42ec3736322445e8e2240ca5e69e2c78b3239ecfab21649"],
  [
    "hmac-sha512-generator",
    "164b7a7bfcf819e2e395fbe73b56e0a387bd64222e831fd610270cd7ea2505549758bf75c05a994a6d034f65f8f0e6fdcaeab1a34d4a6b4b636e070a38bce737",
  ],
];

describe("HMAC and CRC-32 vectors through the tools", () => {
  it.each(HMAC)("%s", async (slug, tag) => {
    expect(await hex(slug, "what do ya want for nothing?", { key: "Jefe", keyEncoding: "utf8" })).toContain(tag);
  });
  it("crc32-calculator returns the catalogue check value", async () => {
    expect(await hex("crc32-calculator", "123456789")).toContain("cbf43926");
  });
});
