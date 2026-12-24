/* Tests for the binary, hexadecimal and number conversion tools: samples, spec vectors, real xxd/hexdump/python comparison, hostile input. */
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { FileOut, TextOut } from "../../shared/report";
import { RADIX_LIMITS, formatCustom, parseCustom, checkAlphabet } from "../core/radix";
import { NUMBER_TOOLS } from "../tools/numbers";
import { hexDump, parseHexDump, type DumpOptions } from "../tools/numbers-dump";
import { pythonBytes } from "../tools/numbers-bytes";
import manifest from "../../../../../../../docs/encoding-tools-manifest.json";

type Run = Awaited<ReturnType<(typeof NUMBER_TOOLS)[string]["run"]>>;

async function run(slug: string, input: string, options: Record<string, unknown> = {}): Promise<Run> {
  return NUMBER_TOOLS[slug].run({ text: input, options: { input, ...options } } as never);
}
const text = async (slug: string, input: string, options: Record<string, unknown> = {}): Promise<string> => {
  const r = await run(slug, input, options);
  if (!(r instanceof TextOut)) throw new Error(`${slug} did not return text`);
  return r.text;
};
const obj = async (slug: string, input: string, options: Record<string, unknown> = {}): Promise<Record<string, unknown>> => {
  const r = await run(slug, input, options);
  if (r instanceof TextOut || r instanceof FileOut) throw new Error(`${slug} did not return an object`);
  return r as Record<string, unknown>;
};

const slugs = (manifest as { tools: { slug: string; groupSlug: string }[] }).tools
  .filter((t) => t.groupSlug === "binary-hexadecimal-and-number-conversion")
  .map((t) => t.slug);

describe("registry and samples", () => {
  it("implements every slug of the group and nothing else", () => {
    expect(slugs).toHaveLength(36);
    expect(Object.keys(NUMBER_TOOLS).sort()).toEqual([...slugs].sort());
  });

  it("documents every tool with unique bilingual desc/use and described options", () => {
    const seen = new Set<string>();
    for (const [slug, t] of Object.entries(NUMBER_TOOLS)) {
      expect(t.desc[0] && t.desc[1] && t.use[0] && t.use[1] && t.nameKh, slug).toBeTruthy();
      expect(seen.has(t.desc[0]) || seen.has(t.use[0]), slug).toBe(false);
      seen.add(t.desc[0]);
      seen.add(t.use[0]);
      for (const opt of t.options) if (opt.name !== "input" && opt.name !== "mode") expect(opt.desc, `${slug}.${opt.name}`).toBeDefined();
      expect(t.samples).toHaveLength(2);
      expect(JSON.stringify(t.samples[1].options ?? {}), slug).not.toBe("{}");
    }
  });

  for (const slug of slugs) {
    it(`runs both samples of ${slug}`, async () => {
      for (const s of NUMBER_TOOLS[slug].samples) {
        const r = await run(slug, s.input ?? "", s.options);
        expect(r).toBeDefined();
        if (r instanceof TextOut) expect(r.text.length).toBeGreaterThan(0);
      }
    });
  }
});

describe("text <-> binary / hex / octal / decimal", () => {
  it("encodes Hi! in every radix", async () => {
    expect(await text("text-to-binary", "Hi!")).toBe("01001000 01101001 00100001");
    expect(await text("text-to-hexadecimal", "Hi!")).toBe("48 69 21");
    expect(await text("text-to-octal", "Hi!")).toBe("110 151 041");
    expect(await text("text-to-decimal-ascii", "Hi!")).toBe("72 105 33");
  });

  it("supports separators, prefixes, grouping and case", async () => {
    expect(await text("text-to-hexadecimal", "Hi!", { prefix: "0x", separator: "comma-space", uppercase: true })).toBe("0x48, 0x69, 0x21");
    expect(await text("text-to-hexadecimal", "Hi!", { prefix: "\\x", separator: "none" })).toBe("\\x48\\x69\\x21");
    expect(await text("text-to-hexadecimal", "Hello", { groupBytes: 2, separator: "none" })).toBe("48656c6c6f");
    expect(await text("text-to-binary", "A", { padTo8: false })).toBe("1000001");
    expect(await text("text-to-binary", "é", { charset: "latin1" })).toBe("11101001");
    expect(await text("text-to-decimal-ascii", "A", { padTo3: true })).toBe("065");
  });

  it("round trips UTF-8 (Khmer, emoji) through every radix", async () => {
    const sample = "សួស្ដី 😀 é";
    for (const [a, b] of [
      ["text-to-binary", "binary-to-text"],
      ["text-to-hexadecimal", "hexadecimal-to-text"],
      ["text-to-octal", "octal-to-text"],
      ["text-to-decimal-ascii", "decimal-ascii-to-text"],
    ]) {
      expect(await text(b, await text(a, sample))).toBe(sample);
      expect(await text(b, await text(a, sample, { separator: "comma" }))).toBe(sample);
    }
    expect(await text("text-to-hexadecimal", "é😀", { charset: "utf16le" })).toBe("e9 00 3d d8 00 de");
    expect(await text("hexadecimal-to-text", "e9 00 3d d8 00 de", { charset: "utf16le" })).toBe("é😀");
  });

  it("parses prefixes, contiguous groups and escapes", async () => {
    expect(await text("hexadecimal-to-text", "0x48,0x65 \\x6c\\x6c 6f")).toBe("Hello");
    expect(await text("hexadecimal-to-text", "48656C6C6F")).toBe("Hello");
    expect(await text("binary-to-text", "0b01001000 0b01101001")).toBe("Hi");
    expect(await text("binary-to-text", "0100100001101001")).toBe("Hi");
    expect(await text("binary-to-text", "1000001")).toBe("A");
    expect(await text("octal-to-text", "\\110\\151")).toBe("Hi");
  });

  it("gives friendly strict errors", async () => {
    await expect(run("binary-to-text", "0100x000")).rejects.toThrow(/Group 1/);
    await expect(run("binary-to-text", "012")).rejects.toThrow(/not a binary digit/);
    await expect(run("binary-to-text", "010010000")).rejects.toThrow(/whole number of bytes/);
    await expect(run("hexadecimal-to-text", "4")).rejects.toThrow(/even/);
    await expect(run("hexadecimal-to-text", "zz")).rejects.toThrow(/not a hexadecimal digit/);
    await expect(run("octal-to-text", "400")).rejects.toThrow(/greater than 255/);
    await expect(run("decimal-ascii-to-text", "72 256")).rejects.toThrow(/greater than 255/);
    await expect(run("decimal-ascii-to-text", "72101")).rejects.toThrow(/separate/);
    await expect(run("hexadecimal-to-text", "ff fe")).rejects.toThrow(/UTF-8/);
    expect(await text("hexadecimal-to-text", "ff", { lossy: true })).toBe("\uFFFD");
  });

  it("refuses unrepresentable characters and lone surrogates instead of replacing them", async () => {
    await expect(run("text-to-hexadecimal", "é", { charset: "ascii" })).rejects.toThrow(/cannot be written/);
    await expect(run("text-to-hexadecimal", "a\ud800b")).rejects.toThrow(/unpaired surrogate/);
    await expect(run("hexadecimal-to-text", "c3", { charset: "ascii" })).rejects.toThrow();
  });
});

describe("integer radix pairs", () => {
  it("converts every pair (spec examples)", async () => {
    expect(await text("binary-to-decimal", "1010")).toBe("10");
    expect(await text("decimal-to-binary", "10")).toBe("1010");
    expect(await text("binary-to-hexadecimal", "11111111")).toBe("ff");
    expect(await text("hexadecimal-to-binary", "ff")).toBe("11111111");
    expect(await text("binary-to-octal", "1000001")).toBe("101");
    expect(await text("octal-to-binary", "101")).toBe("1000001");
    expect(await text("decimal-to-hexadecimal", "255")).toBe("ff");
    expect(await text("hexadecimal-to-decimal", "ff")).toBe("255");
    expect(await text("decimal-to-octal", "493")).toBe("755");
    expect(await text("octal-to-decimal", "755")).toBe("493");
    expect(await text("hexadecimal-to-octal", "1ff")).toBe("777");
    expect(await text("octal-to-hexadecimal", "777")).toBe("1ff");
  });

  it("is BigInt-safe, handles negatives, prefixes, grouping, padding and multiple lines", async () => {
    expect(await text("hexadecimal-to-decimal", "0xFFFFFFFFFFFFFFFFFFFF")).toBe("1208925819614629174706175");
    expect(await text("decimal-to-hexadecimal", "-255", { prefix: true, uppercase: true })).toBe("-0xFF");
    expect(await text("decimal-to-binary", "5", { minDigits: 8, group: 4 })).toBe("0000 0101");
    expect(await text("binary-to-decimal", "0b1111_0000\n-1")).toBe("240\n-1");
    expect(await text("decimal-to-hexadecimal", "-0")).toBe("0");
    const big = "9".repeat(300_000);
    const hex = await text("decimal-to-hexadecimal", big);
    expect(await text("hexadecimal-to-decimal", hex)).toBe(big);
  });

  it("rejects bad digits with the line number and enforces caps", async () => {
    await expect(run("binary-to-decimal", "101\n102")).rejects.toThrow(/Line 2.*not a valid base-2 digit/);
    await expect(run("decimal-to-binary", "1.5")).rejects.toThrow(/not a valid base-10 digit/);
    await expect(run("hexadecimal-to-decimal", "")).rejects.toThrow();
    await expect(run("decimal-to-binary", "9".repeat(RADIX_LIMITS.maxDigitChars + 1))).rejects.toThrow();
    await expect(run("hexadecimal-to-binary", "f".repeat(250_001))).rejects.toThrow(/limit/);
  });
});

describe("Number Base Converter", () => {
  it("detects prefixes, shows every base and converts fractions exactly", async () => {
    const r = await obj("number-base-converter", "0xFF");
    expect(r).toMatchObject({
      inputBase: 16,
      result: "ff",
      binary: "11111111",
      octal: "377",
      decimal: "255",
      base32: "7v",
      base36: "73",
      exact: true,
    });
    expect((await obj("number-base-converter", "ff", { fromBase: "16", toBase: 2 })).result).toBe("11111111");
    expect((await obj("number-base-converter", "-0b1011.101", { toBase: 10 })).result).toBe("-11.625");
    expect(await obj("number-base-converter", "0.1", { fromBase: "10", toBase: 2, precision: 8 })).toMatchObject({
      result: "0.0001101",
      exact: false,
    });
    expect((await obj("number-base-converter", "0.1", { fromBase: "10", toBase: 2, precision: 3 })).result).toBe("0.001");
    expect((await obj("number-base-converter", "0.9999", { fromBase: "10", toBase: 10, precision: 2 })).result).toBe("1");
    expect((await obj("number-base-converter", "1.8", { fromBase: "16", toBase: 10 })).result).toBe("1.5");
    expect((await obj("number-base-converter", "zz", { fromBase: "36", toBase: 10 })).result).toBe("1295");
  });

  it("asks for a base when letters appear without a prefix and rejects garbage", async () => {
    await expect(run("number-base-converter", "ff")).rejects.toThrow(/Choose the input base/);
    await expect(run("number-base-converter", "12", { fromBase: "2" })).rejects.toThrow(/not a valid base-2 digit/);
    await expect(run("number-base-converter", ".")).rejects.toThrow();
  });
});

describe("Custom Radix Converter", () => {
  it("converts between alphabets, positional and bijective", async () => {
    expect(await text("custom-radix-converter", "255", { fromAlphabet: "0123456789", toAlphabet: "01234567" })).toBe("377");
    expect(
      await text("custom-radix-converter", "AA", {
        fromAlphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
        fromSystem: "bijective",
        toAlphabet: "0123456789",
      }),
    ).toBe("27");
    expect(
      await text("custom-radix-converter", "703", {
        fromAlphabet: "0123456789",
        toAlphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
        toSystem: "bijective",
      }),
    ).toBe("AAA");
    expect(await text("custom-radix-converter", "-5", { toAlphabet: "ab" })).toBe("-baba".replace("baba", "bab"));
  });

  it("round trips random numbers through random alphabets", () => {
    const alphabets = ["01", "0123456789abcdef", Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).join(""), "xyz"];
    for (const a of alphabets) {
      const chars = checkAlphabet(a, "t");
      for (const bij of [false, true]) {
        for (const n of [0n, 1n, 2n, 93n, 94n, 95n, 12345678901234567890123456789n, (1n << 5000n) + 17n]) {
          expect(parseCustom(formatCustom(n, chars, bij), chars, bij)).toBe(n);
        }
      }
    }
  });

  it("validates alphabets", async () => {
    await expect(run("custom-radix-converter", "1", { fromAlphabet: "0", toAlphabet: "01" })).rejects.toThrow(/2 to 94/);
    await expect(run("custom-radix-converter", "1", { fromAlphabet: "0112", toAlphabet: "01" })).rejects.toThrow(/repeats/);
    await expect(run("custom-radix-converter", "1", { fromAlphabet: "0 1", toAlphabet: "01" })).rejects.toThrow(/whitespace/);
    await expect(
      run("custom-radix-converter", "1", {
        fromAlphabet: "0".repeat(1) + "x".repeat(0) + Array.from({ length: 95 }, (_, i) => String.fromCharCode(0x4e00 + i)).join(""),
      }),
    ).rejects.toThrow();
    await expect(run("custom-radix-converter", "9", { fromAlphabet: "01", toAlphabet: "ab" })).rejects.toThrow(/not in the alphabet/);
  });
});

describe("Signed / unsigned and two's complement", () => {
  it("reinterprets signed and unsigned values", async () => {
    const r = await obj("signed-and-unsigned-integer-converter", "-1", { bits: "8" });
    expect((r.rows as Record<string, unknown>[])[0]).toMatchObject({ signed: "-1", unsigned: "255", hex: "0xFF", binary: "11111111" });
    const r2 = await obj("signed-and-unsigned-integer-converter", "0xFFFFFFFFFFFFFFFF", { bits: "64" });
    expect((r2.rows as Record<string, unknown>[])[0]).toMatchObject({ signed: "-1", unsigned: "18446744073709551615" });
    await expect(run("signed-and-unsigned-integer-converter", "256", { bits: "8" })).rejects.toThrow(/outside/);
    await expect(run("signed-and-unsigned-integer-converter", "-1", { bits: "8", inputType: "unsigned" })).rejects.toThrow(/outside/);
  });

  it("encodes and decodes two's complement with steps and overflow errors", async () => {
    const e = await obj("twos-complement-converter", "-5", { bits: 8 });
    expect(e).toMatchObject({ binary: "11111011", hex: "0xFB", unsigned: "251" });
    expect((e.steps as string[]).join(" ")).toContain("Invert every bit");
    expect(await obj("twos-complement-converter", "11111011", { mode: "decode", bits: 8 })).toMatchObject({ decimal: "-5" });
    expect(await obj("twos-complement-converter", "0x80", { mode: "decode", bits: 8, inputFormat: "hex" })).toMatchObject({
      decimal: "-128",
    });
    expect(await obj("twos-complement-converter", "101", { mode: "decode", bits: 8, shortInput: "sign" })).toMatchObject({ decimal: "-3" });
    expect(await obj("twos-complement-converter", "-128", { bits: 8 })).toMatchObject({ binary: "10000000" });
    await expect(run("twos-complement-converter", "128", { bits: 8 })).rejects.toThrow(/needs at least 9 bits/);
    await expect(run("twos-complement-converter", "-129", { bits: 8 })).rejects.toThrow(/needs at least 9 bits/);
    await expect(run("twos-complement-converter", "111111111", { bits: 8, mode: "decode" })).rejects.toThrow(/significant bits/);
  });
});

describe("Endianness", () => {
  it("swaps 16/32/64-bit words and shows both interpretations", async () => {
    const r = await obj("endianness-converter", "12345678");
    expect(r).toMatchObject({ width: 32, swappedHex: "78563412" });
    expect((r.rows as Record<string, unknown>[])[0]).toMatchObject({
      valueAsBigEndian: "305419896",
      valueAsLittleEndian: "2018915346",
      littleEndianBytes: "78 56 34 12",
    });
    expect((await obj("endianness-converter", "0102030405060708", { width: "64" })).swappedHex).toBe("0807060504030201");
    expect((await obj("endianness-converter", "1122 3344", { width: "16" })).swappedHex).toBe("2211 4433");
    expect((await obj("endianness-converter", "11223344", { width: "16" })).swappedHex).toBe("2211 4433");
    expect((await obj("endianness-converter", "-2", { inputFormat: "decimal", width: "16" })).swappedHex).toBe("feff");
    await expect(run("endianness-converter", "123456", { width: "16" })).rejects.toThrow(/whole number of words/);
    await expect(run("endianness-converter", "70000", { inputFormat: "decimal", width: "16" })).rejects.toThrow(/does not fit/);
  });
});

describe("BCD", () => {
  it("encodes packed, unpacked, zoned, Excess-3 and Aiken with sign nibbles", async () => {
    expect(await text("binary-coded-decimal-encoder-decoder", "1234")).toBe("12 34");
    expect(await text("binary-coded-decimal-encoder-decoder", "123")).toBe("01 23");
    expect(await text("binary-coded-decimal-encoder-decoder", "123", { padToByte: false, separator: "none" })).toBe("123");
    expect(await text("binary-coded-decimal-encoder-decoder", "-123", { sign: "ibm" })).toBe("12 3D");
    expect(await text("binary-coded-decimal-encoder-decoder", "123", { sign: "ibm" })).toBe("12 3C");
    expect(await text("binary-coded-decimal-encoder-decoder", "12", { format: "unpacked" })).toBe("01 02");
    expect(await text("binary-coded-decimal-encoder-decoder", "-12", { format: "zoned", sign: "ibm" })).toBe("F1 D2");
    expect(await text("binary-coded-decimal-encoder-decoder", "09", { code: "excess3" })).toBe("3C");
    expect(await text("binary-coded-decimal-encoder-decoder", "59", { code: "aiken", output: "binary" })).toBe("10111111");
    expect(await text("binary-coded-decimal-encoder-decoder", "-4096", { sign: "ibm", output: "binary" })).toBe(
      "00000100 00001001 01101101",
    );
  });

  it("decodes and detects invalid nibbles", async () => {
    const dec = (input: string, o: Record<string, unknown> = {}): Promise<string> =>
      text("binary-coded-decimal-encoder-decoder", input, { mode: "decode", ...o });
    expect(await dec("12 34")).toBe("1234");
    expect(await dec("12 3D", { sign: "ibm" })).toBe("-123");
    expect(await dec("F1 D2", { format: "zoned", sign: "ibm" })).toBe("-12");
    expect(await dec("3C", { code: "excess3" })).toBe("9");
    expect(await dec("01 02", { format: "unpacked" })).toBe("12");
    expect(await dec("0001 0010", { output: "binary" })).toBe("12");
    await expect(dec("1A")).rejects.toThrow(/not a valid 8421 BCD digit/);
    await expect(dec("11 02", { format: "unpacked" })).rejects.toThrow(/zone nibble/);
    await expect(dec("12 34", { sign: "ibm" })).rejects.toThrow();
    await expect(text("binary-coded-decimal-encoder-decoder", "-5")).rejects.toThrow(/sign/);
    await expect(text("binary-coded-decimal-encoder-decoder", "12a")).rejects.toThrow();
    for (const s of ["0", "7", "98765432109876543210"]) {
      for (const code of ["8421", "excess3", "aiken"]) {
        expect(await dec(await text("binary-coded-decimal-encoder-decoder", s, { code }), { code })).toBe(s);
      }
    }
  });
});

/** Deterministic xorshift for reproducible random bit patterns. */
function rng(seed: number): () => number {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x;
  };
}

describe("IEEE 754", () => {
  it("matches known binary32/binary64/binary16 encodings", async () => {
    expect(await obj("ieee-754-floating-point-converter", "1", { format: "binary32" })).toMatchObject({
      hex: "0x3F800000",
      binary: "0 01111111 00000000000000000000000",
    });
    expect(await obj("ieee-754-floating-point-converter", "0.1", { format: "binary32" })).toMatchObject({
      hex: "0x3DCCCCCD",
      exactDecimal: "0.100000001490116119384765625",
      inputWasExact: false,
    });
    expect(await obj("ieee-754-floating-point-converter", "0.1")).toMatchObject({
      hex: "0x3FB999999999999A",
      exactDecimal: "0.1000000000000000055511151231257827021181583404541015625",
      value: "0.1",
    });
    expect(await obj("ieee-754-floating-point-converter", "-0")).toMatchObject({ hex: "0x8000000000000000", class: "zero", value: "-0" });
    expect(await obj("ieee-754-floating-point-converter", "1", { format: "binary16" })).toMatchObject({ hex: "0x3C00" });
    expect(await obj("ieee-754-floating-point-converter", "65504", { format: "binary16" })).toMatchObject({ hex: "0x7BFF" });
    expect(await obj("ieee-754-floating-point-converter", "65520", { format: "binary16" })).toMatchObject({
      hex: "0x7C00",
      class: "infinity",
    });
    expect(await obj("ieee-754-floating-point-converter", "5.960464477539063e-8", { format: "binary16" })).toMatchObject({
      hex: "0x0001",
      class: "subnormal",
    });
    expect(await obj("ieee-754-floating-point-converter", "0xC0490FDB", { format: "binary32", inputType: "hex" })).toMatchObject({
      value: "-3.1415927",
      sign: 1,
    });
    expect(await obj("ieee-754-floating-point-converter", "NaN", { format: "binary32" })).toMatchObject({
      hex: "0x7FC00000",
      class: "nan (quiet)",
      value: "NaN",
    });
    expect(await obj("ieee-754-floating-point-converter", "-Infinity", { format: "binary32" })).toMatchObject({ hex: "0xFF800000" });
    expect(await obj("ieee-754-floating-point-converter", "1e999999999999")).toMatchObject({ class: "infinity" });
    expect(await obj("ieee-754-floating-point-converter", "1e-999999999999")).toMatchObject({ class: "zero" });
  });

  it("is exact on subnormals, ties and neighbours", async () => {
    const min = await obj("ieee-754-floating-point-converter", "4.9406564584124654e-324");
    expect(min).toMatchObject({
      hex: "0x0000000000000001",
      class: "subnormal",
      ulpPower: "2^-1074",
      nextUpHex: "0x0000000000000002",
      nextDownHex: "0x0000000000000000",
    });
    expect((min.exactDecimal as string).length).toBeGreaterThan(700);
    // 2^53 + 1 is a tie: rounds to even (2^53)
    expect((await obj("ieee-754-floating-point-converter", "9007199254740993")).hex).toBe("0x4340000000000000");
    expect((await obj("ieee-754-floating-point-converter", "9007199254740995")).hex).toBe("0x4340000000000002");
    expect(await obj("ieee-754-floating-point-converter", "0x7F7FFFFF", { format: "binary32", inputType: "hex" })).toMatchObject({
      nextUpHex: "0x7F800000",
      value: "3.4028235e+38",
    });
    expect(await obj("ieee-754-floating-point-converter", "0x00000000", { format: "binary32", inputType: "hex" })).toMatchObject({
      nextUpHex: "0x00000001",
      nextDownHex: "0x80000001",
    });
    expect(await obj("ieee-754-floating-point-converter", "0x7F800000", { format: "binary32", inputType: "hex" })).toMatchObject({
      nextUpHex: "n/a",
      nextDownHex: "0x7F7FFFFF",
    });
  });

  it("agrees with the JS engine on random binary64 and binary32 values", async () => {
    const next = rng(12345);
    const f64 = new Float64Array(1);
    const u64 = new BigUint64Array(f64.buffer);
    const f32 = new Float32Array(1);
    const u32 = new Uint32Array(f32.buffer);
    for (let i = 0; i < 300; i++) {
      u64[0] = (BigInt(next()) << 32n) | BigInt(next());
      if (Number.isNaN(f64[0])) continue;
      const r = await obj("ieee-754-floating-point-converter", String(f64[0]));
      expect(r.hex).toBe(`0x${u64[0].toString(16).padStart(16, "0").toUpperCase()}`);
      const dec = String(f64[0]);
      f32[0] = Number(dec);
      if (!Number.isNaN(f32[0])) {
        const r32 = await obj("ieee-754-floating-point-converter", dec, { format: "binary32" });
        expect(r32.hex, dec).toBe(`0x${u32[0].toString(16).padStart(8, "0").toUpperCase()}`);
      }
    }
    for (let i = 0; i < 300; i++) {
      u32[0] = next();
      if (Number.isNaN(f32[0])) continue;
      const r = await obj("ieee-754-floating-point-converter", `0x${u32[0].toString(16).padStart(8, "0")}`, {
        format: "binary32",
        inputType: "hex",
      });
      const shortest = r.value as string;
      f32[0] = Number(shortest === "-0" ? "-0" : shortest);
      expect(f32[0]).toBe(new Float32Array(u32.buffer)[0]);
      expect(Number(r.exactDecimal)).toBe(new Float32Array(u32.buffer)[0]);
    }
  });

  it("rejects malformed input", async () => {
    await expect(run("ieee-754-floating-point-converter", "abc")).rejects.toThrow(/not a decimal number/);
    await expect(run("ieee-754-floating-point-converter", "3f80", { format: "binary32", inputType: "hex" })).rejects.toThrow(
      /exactly 8 hex digits/,
    );
    await expect(run("ieee-754-floating-point-converter", "1".repeat(50), { inputType: "binary" })).rejects.toThrow(/exactly 64 bits/);
    await expect(run("ieee-754-floating-point-converter", "1".repeat(5000))).rejects.toThrow(/limit/);
  });
});

describe("Byte arrays", () => {
  it("converts between notations", async () => {
    expect(await text("byte-array-converter", "[72, 101, 255]", { to: "hex" })).toBe("48 65 ff");
    expect(await text("byte-array-converter", "[72, 101, 255]", { to: "java" })).toBe("new byte[] {72, 101, -1}");
    expect(await text("byte-array-converter", "{(byte)0x48, (byte)0xFF}", { to: "json", signed: true })).toBe("[72, -1]");
    expect(await text("byte-array-converter", "new byte[]{72, -1, 0x7f}", { to: "c" })).toBe("{0x48, 0xff, 0x7f}");
    expect(await text("byte-array-converter", "{0x48,0x65}", { to: "base64" })).toBe("SGU=");
    expect(await text("byte-array-converter", "b'He\\x00\\xff'", { to: "decimal" })).toBe("72 101 0 255");
    expect(await text("byte-array-converter", "48 65", { from: "hex", to: "python" })).toBe("b'He'");
    expect(await text("byte-array-converter", "SGVsbG8=", { from: "base64", to: "text" })).toBe("Hello");
    expect(await text("byte-array-converter", "01001000 01100101", { from: "binary", to: "octal" })).toBe("110 145");
    expect(await text("byte-array-converter", "Hi", { from: "text", to: "c", declaration: true, cStyle: "decimal" })).toBe(
      "const unsigned char data[] = {72, 105};\nconst size_t data_len = 2;",
    );
    expect(await text("byte-array-converter", "[1,2,3,4,5]", { to: "json", perLine: 2 })).toBe("[\n  1, 2,\n  3, 4,\n  5\n]");
  });

  it("matches Python's bytes repr", () => {
    const all = Uint8Array.from({ length: 256 }, (_, i) => i);
    const py = spawnSync("python3", [
      "-I",
      "-c",
      "import sys;sys.stdout.write(repr(bytes(range(256)))+'\\n'+repr(b\"it's\")+'\\n'+repr(b'a\"b\\'c'))",
    ]);
    if (py.status !== 0) return;
    const [full, quote, both] = py.stdout.toString().split("\n");
    expect(pythonBytes(all)).toBe(full);
    expect(pythonBytes(Uint8Array.from([105, 116, 39, 115]))).toBe(quote);
    expect(pythonBytes(Uint8Array.from([97, 34, 98, 39, 99]))).toBe(both);
    for (const lit of [full, quote, both]) {
      const bytes = (
        NUMBER_TOOLS["byte-array-converter"].run({ text: lit, options: { input: lit, to: "hex", from: "python" } }) as unknown as TextOut
      ).text;
      expect(bytes.length).toBeGreaterThan(0);
    }
  });

  it("round trips through the python literal parser", async () => {
    const all = Array.from({ length: 256 }, (_, i) => i).join(" ");
    const lit = await text("byte-array-converter", all, { from: "decimal", to: "python" });
    expect(await text("byte-array-converter", lit, { to: "decimal" })).toBe(all);
  });

  it("rejects bad bytes and cannot-detect formats", async () => {
    await expect(run("byte-array-converter", "[1, 256]")).rejects.toThrow(/outside the byte range/);
    await expect(run("byte-array-converter", "[1, -129]")).rejects.toThrow(/outside the byte range/);
    await expect(run("byte-array-converter", "[1, x]")).rejects.toThrow(/not a byte value/);
    await expect(run("byte-array-converter", "48 65")).rejects.toThrow(/Cannot detect/);
    await expect(run("byte-array-converter", "b'abc")).rejects.toThrow(/not closed/);
    await expect(run("byte-array-converter", "b'\\xzz'")).rejects.toThrow(/two hex digits/);
    await expect(run("byte-array-converter", "b'é'")).rejects.toThrow(/non-ASCII/);
  });

  it("covers the four focused byte array tools", async () => {
    expect(await text("byte-array-to-text", "[72, 101, 108, 108, 111, 32, -30, -100, -109]")).toBe("Hello ✓");
    expect(await text("byte-array-to-text", "{0xEF, 0xBB, 0xBF, 0x41}", { from: "c" })).toBe("A");
    expect(await text("byte-array-to-text", "{0xEF, 0xBB, 0xBF, 0x41}", { from: "c", stripBom: false })).toBe("\uFEFFA");
    await expect(run("byte-array-to-text", "[255]")).rejects.toThrow(/UTF-8/);
    expect(await text("text-to-byte-array", "Hi\nthere", { lineEndings: "crlf" })).toBe("[72, 105, 13, 10, 116, 104, 101, 114, 101]");
    expect(await text("text-to-byte-array", "é", { to: "java" })).toBe("new byte[] {-61, -87}");
    expect(await text("byte-array-to-hexadecimal", "[222, 173, 190, 239]", { style: "backslashx" })).toBe("\\xde\\xad\\xbe\\xef");
    expect(await text("byte-array-to-hexadecimal", "[1,2,3,4]", { style: "colon", uppercase: true, group: 2 })).toBe("0102:0304");
    expect(await text("byte-array-to-hexadecimal", "[1,2,3]", { style: "comma0x", perLine: 2 })).toBe("0x01, 0x02,\n0x03");
    expect(await text("hexadecimal-to-byte-array", "0xDE,0xAD", { to: "decimal" })).toBe("222 173");
    expect(await text("hexadecimal-to-byte-array", "de:ad:be:ef", { to: "java" })).toBe("new byte[] {-34, -83, -66, -17}");
    await expect(run("hexadecimal-to-byte-array", "dead", { expectedBytes: 4 })).rejects.toThrow(/Expected 4 bytes/);
  });
});

describe("hex dumps against the real tools", () => {
  const base: DumpOptions = { style: "xxd", width: 16, group: 2, upper: false, start: 0, ascii: true, squeeze: true, odOffset: "hex" };
  const sample = Uint8Array.from(
    "Hello world, this is a hex dump test.\n\u0000\u0001\u00ff\u007f~ end".split("").map((c) => c.charCodeAt(0) & 255),
  );
  const repeated = Uint8Array.from([...sample.subarray(0, 5), ...new Array(80).fill(0x41), ...sample.subarray(0, 7)]);
  const real = (cmd: string, args: string[], data: Uint8Array): string | null => {
    const r = spawnSync(cmd, args, { input: Buffer.from(data) });
    return r.status === 0 ? r.stdout.toString().replace(/\n$/, "") : null;
  };

  it("matches xxd for every grouping, width and case", () => {
    for (const data of [
      sample,
      repeated,
      Uint8Array.from([1]),
      Uint8Array.from([0, 255, 128, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29]),
    ]) {
      for (const g of [1, 2, 3, 4, 8, 0]) {
        for (const c of [16, 8, 20, 4, 1]) {
          const want = real("xxd", ["-g", String(g), "-c", String(c)], data);
          if (want === null) return;
          expect(hexDump(data, { ...base, group: g, width: c }), `g${g} c${c}`).toBe(want);
        }
      }
      const up = real("xxd", ["-u"], data);
      if (up !== null) expect(hexDump(data, { ...base, upper: true })).toBe(up);
      const plain = real("xxd", ["-p", "-c", "30"], data);
      if (plain !== null) expect(hexDump(data, { ...base, style: "xxd-plain", width: 30 })).toBe(plain);
      const off = real("xxd", ["-o", "256"], data);
      if (off !== null) expect(hexDump(data, { ...base, start: 256 })).toBe(off);
    }
  });

  it("matches hexdump -C including * squeezing and the final offset", () => {
    for (const data of [sample, repeated, Uint8Array.from([65]), new Uint8Array(64)]) {
      const want = real("hexdump", ["-C"], data);
      if (want === null) return;
      expect(hexDump(data, { ...base, style: "hexdump", group: 1 })).toBe(want);
    }
  });

  it("emits GNU od -A x -t x1z layout (golden)", () => {
    const hello = Uint8Array.from("Hello world\n".split("").map((c) => c.charCodeAt(0)));
    expect(hexDump(hello, { ...base, style: "od", group: 1 })).toBe(
      "000000 48 65 6c 6c 6f 20 77 6f 72 6c 64 0a              >Hello world.<\n00000c",
    );
    expect(hexDump(new Uint8Array(48), { ...base, style: "od", group: 1 })).toBe(
      "000000 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00  >................<\n*\n000030",
    );
    const bsd = real("od", ["-A", "x", "-t", "x1", "-v"], hello);
    if (bsd)
      expect(
        bsd
          .split("\n")[0]
          .trim()
          .split(/\s+/)
          .slice(1)
          .map((h) => parseInt(h, 16)),
      ).toEqual(Array.from(hello));
  });

  it("generator and decoder round trip every style, including random data", async () => {
    const next = rng(99);
    const rand = Uint8Array.from({ length: 1000 }, () => next() & 255);
    for (const data of [sample, repeated, rand, new Uint8Array(100)]) {
      for (const style of ["xxd", "hexdump", "od", "xxd-plain"] as const) {
        for (const width of [16, 8, 7]) {
          const dump = hexDump(data, { ...base, style, width, group: style === "xxd" ? 2 : 1 });
          const back = parseHexDump(dump, "auto", 16, true);
          expect(Array.from(back.bytes), `${style} w${width}`).toEqual(Array.from(data));
        }
      }
    }
  });

  it("tools produce the dump and decode it back to the file bytes", async () => {
    const dump = await text("hex-dump-generator", "Hello world\n");
    expect(dump).toBe("00000000: 4865 6c6c 6f20 776f 726c 640a            Hello world.");
    expect(await text("hex-dump-decoder", dump, { output: "text" })).toBe("Hello world\n");
    const r = await run("hex-dump-decoder", dump, { output: "file" });
    expect(r).toBeInstanceOf(FileOut);
    expect(await text("hex-dump-decoder", "48 65 6c", { output: "base64" })).toBe("SGVs");
    expect(await text("hex-dump-decoder", "00000000  41 42 43  |ABC|\n00000003", { output: "text" })).toBe("ABC");
  });

  it("decoder is strict about malformed lines and offsets", async () => {
    await expect(run("hex-dump-decoder", "00000000: 4865 6c6c\n00000010: 4865")).rejects.toThrow(/offset 10 does not match/);
    await expect(run("hex-dump-decoder", "00000000: 4865 zz6c", { format: "xxd" })).rejects.toThrow(/Line 1/);
    await expect(run("hex-dump-decoder", "00000000  41 4  |A|", { format: "hexdump" })).rejects.toThrow(/not a hex byte/);
    await expect(run("hex-dump-decoder", "hello there", { format: "xxd" })).rejects.toThrow(/not a valid xxd/);
    await expect(run("hex-dump-decoder", "00000000  41  |A|\n*", { format: "hexdump" })).rejects.toThrow(/ends right after/);
    await expect(run("hex-dump-decoder", "*", { format: "hexdump" })).rejects.toThrow(/no previous line/);
    await expect(run("hex-dump-decoder", "")).rejects.toThrow();
    expect(await text("hex-dump-decoder", "00000000: 4865\n00000010: 4865", { output: "hex", checkOffsets: false })).toBe("48 65 48 65");
  });
});

describe("viewers", () => {
  it("Binary Data Viewer reports endian values, statistics and rows", async () => {
    const r = await obj("binary-data-viewer", "01 02 03 04 05 06 07 08");
    expect(r).toMatchObject({
      byteCount: 8,
      uint16BE: "258",
      uint16LE: "513",
      uint32BE: "16909060",
      uint32LE: "67305985",
      uint64BE: "72623859790382856",
      uint64LE: "578437695752307201",
      distinctBytes: 8,
    });
    const rows = r.rows as Record<string, string>[];
    expect(rows[0]).toMatchObject({
      offset: "00000000",
      hex: "01 02 03 04 05 06 07 08",
      binary: "00000001 00000010 00000011 00000100 00000101 00000110 00000111 00001000",
    });
    const f = await obj("binary-data-viewer", "3f800000");
    expect(f).toMatchObject({ float32BE: "1" });
    const limited = await obj("binary-data-viewer", "SGVsbG8gd29ybGQh", { inputFormat: "base64", rowWidth: 4, maxRows: 2 });
    expect(limited).toMatchObject({ rowsShown: 2, truncated: true, byteCount: 12 });
    expect(JSON.stringify(await obj("binary-data-viewer", "ffffffff"))).not.toContain("null");
  });

  it("Hexadecimal Viewer highlights non-printable bytes", async () => {
    const r = await obj("hexadecimal-viewer", "Hi\u0000\tZ", { inputFormat: "utf8", marker: "#" });
    expect(r).toMatchObject({ byteCount: 5, nonPrintableCount: 2, nonPrintableOffsets: ["00000002:00", "00000003:09"] });
    expect((r.rows as Record<string, string>[])[0].ascii).toBe("Hi##Z");
  });

  it("caps hostile sizes", async () => {
    await expect(run("hexadecimal-viewer", "ab".repeat(8 * 1024 * 1024 + 1))).rejects.toThrow();
    const r = await obj("hexadecimal-viewer", "00".repeat(100_000), { maxRows: 5 });
    expect(r).toMatchObject({ rowsShown: 5, truncated: true });
  });
});
