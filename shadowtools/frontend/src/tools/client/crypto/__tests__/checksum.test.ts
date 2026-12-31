import { describe, expect, it } from "vitest";
import { CRC_MODELS, adler32, crc, fletcher, fnv, murmur3_32, murmur3_x64_128, siphash, xxhash } from "../algos/checksum";
import { utf8 } from "../core/bytes";
import { HASH_TOOLS } from "../tools/hash";

describe("checksum catalogue vectors", () => {
  it("localizes the CRC report note while keeping the check value", async () => {
    const root = document.documentElement;
    const previousLanguage = root.lang;
    const run = HASH_TOOLS["crc32-calculator"].run;
    const input = { text: "123456789", options: { variant: "crc32" }, files: [] };
    try {
      root.lang = "en";
      expect(await run(input)).toMatchObject({
        value: "cbf43926",
        note: "Non-cryptographic: detects accidents, not tampering.",
      });
      root.lang = "km";
      expect(await run(input)).toMatchObject({
        value: "cbf43926",
        note: expect.stringMatching(/[ក-៿]/),
      });
    } finally {
      root.lang = previousLanguage;
    }
  });

  it.each(Object.entries(CRC_MODELS))("%s check value", (name, m) => {
    expect(crc(name, utf8("123456789"))).toBe(m.check);
  });
  it("adler32 / fletcher", () => {
    expect(adler32(utf8("Wikipedia"))).toBe("11e60398");
    expect(fletcher(16, utf8("abcde"))).toBe("c8f0");
    expect(fletcher(32, utf8("abcde"))).toBe("f04fc729");
    expect(fletcher(64, utf8("abcde"))).toBe("c8c6c527646362c6");
  });
  it("fnv", () => {
    expect(fnv(32, "1a", utf8(""))).toBe("811c9dc5");
    expect(fnv(32, "1a", utf8("a"))).toBe("e40c292c");
    expect(fnv(32, "1", utf8("a"))).toBe("050c5d7e");
    expect(fnv(64, "1a", utf8("a"))).toBe("af63dc4c8601ec8c");
    expect(fnv(64, "1", utf8("a"))).toBe("af63bd4c8601b7be");
  });
  it("murmur3", () => {
    expect(murmur3_32(utf8("test"), 0)).toBe("ba6bd213");
    expect(murmur3_32(utf8("Hello, world!"), 1234)).toBe("faf6cdb3");
    expect(murmur3_32(utf8("The quick brown fox jumps over the lazy dog"), 0)).toBe("2e4ff723");
    expect(murmur3_x64_128(utf8("The quick brown fox jumps over the lazy dog"), 0)).toBe("e34bbc7bbc071b6c7a433ca9c49a9347");
    expect(murmur3_x64_128(new Uint8Array(), 0)).toBe("0".repeat(32));
  });
  it("siphash-2-4 reference vectors", () => {
    const key = Uint8Array.from({ length: 16 }, (_, i) => i);
    expect(siphash(key, new Uint8Array())).toBe("310e0edd47db6f72");
    expect(
      siphash(
        key,
        Uint8Array.from({ length: 15 }, (_, i) => i),
      ),
    ).toBe("e545be4961ca29a1");
  });
  it("xxhash empty vectors", async () => {
    expect(await xxhash("xxh32", new Uint8Array())).toBe("02cc5d05");
    expect(await xxhash("xxh64", new Uint8Array())).toBe("ef46db3751d8e999");
    expect(await xxhash("xxh3", new Uint8Array())).toBe("2d06800538d394c2");
    expect(await xxhash("xxh128", new Uint8Array())).toBe("99aa06d3014798d86001c324468d497f");
  });
});
