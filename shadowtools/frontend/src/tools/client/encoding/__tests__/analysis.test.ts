/* Detection, validation and analysis tools: samples, spec vectors, golden values and hostile inputs. */
import pako from "pako";
import { describe, expect, it, vi } from "vitest";
import { encodeBase } from "../core/base-codecs";
import { TextOut } from "../../shared/report";
import { ANALYSIS_TOOLS } from "../tools/analysis";
import { detectEncodings, parseChain, peel } from "../tools/analysis-lib";
import { checkUtf8 } from "../tools/analysis-validate";
import { repairMojibake } from "../tools/analysis-checks";
import { manifest } from "./manifest";

type Row = Record<string, unknown>;
const run = async (slug: string, text: string, options: Record<string, unknown> = {}): Promise<Row> => {
  const r = await ANALYSIS_TOOLS[slug].run({ text, options: { input: text, ...options } });
  return (r instanceof TextOut ? { text: r.text, ...r.meta } : r) as Row;
};
const pctAll = (s: string): string => Array.from(s, (c) => `%${c.charCodeAt(0).toString(16)}`).join("");
const rows = (r: Row, key: string): Row[] => r[key] as Row[];

describe("analysis group coverage", () => {
  const slugs = (manifest as { tools: { slug: string; groupSlug: string }[] }).tools
    .filter((t) => t.groupSlug === "detection-validation-and-analysis")
    .map((t) => t.slug);
  it("implements exactly the manifest slugs", () => {
    expect(Object.keys(ANALYSIS_TOOLS).sort()).toEqual([...slugs].sort());
    expect(slugs).toHaveLength(30);
  });
  for (const slug of slugs) {
    it(`${slug}: metadata and both samples run`, async () => {
      const t = ANALYSIS_TOOLS[slug];
      expect(t.nameKh.length).toBeGreaterThan(3);
      expect(t.desc[0]).not.toEqual(t.desc[1]);
      expect(t.use[0].length).toBeGreaterThan(20);
      for (const o of t.options) if (o.name !== "input" && o.name !== "mode") expect(o.desc, `${slug}.${o.name}`).toBeTruthy();
      for (const s of t.samples) {
        const r = await t.run({ text: s.input ?? "", options: { input: s.input, ...s.options } });
        expect(r).toBeTruthy();
        expect(JSON.stringify(r instanceof TextOut ? r.text : r)).not.toMatch(/NaN|Infinity/);
      }
    });
  }
});

describe("detector", () => {
  it("ranks by evidence", () => {
    expect(detectEncodings("SGVsbG8sIFdvcmxkIQ==")[0].id).toBe("base64");
    expect(detectEncodings("%48%65%6c%6c%6f")[0].id).toBe("percent");
    expect(detectEncodings("JBSWY3DPEBLW64TMMQ======")[0].id).toBe("base32");
    expect(detectEncodings("1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2")[0].id).toBe("base58check");
    expect(detectEncodings('<~87cURD]i,"Ebo80~>')[0].id).toBe("ascii85");
    expect(
      detectEncodings("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")[0].id,
    ).toBe("jwt");
    expect(detectEncodings("data:text/plain;base64,SGVsbG8=")[0].id).toBe("data-uri");
    expect(detectEncodings("48 65 6c 6c 6f")[0].id).toBe("hex");
    expect(detectEncodings("01001000 01101001")[0].id).toBe("binary");
    expect(detectEncodings("\\u0048\\u0069")[0].id).toBe("unicode-escape");
    expect(detectEncodings("Uryyb jbeyq, guvf vf n grfg bs gur ebg guvegrra")[0].id).toBe("rot13");
    expect(detectEncodings("")).toEqual([]);
    expect(detectEncodings("plain words here")).toEqual([]);
  });
  it("finds gzip inside Base64", () => {
    const b = encodeBase("base64", pako.gzip("hello hello hello hello"));
    const c = detectEncodings(b)[0];
    expect(c.id).toBe("base64");
    expect(Array.from(c.bytes!.subarray(0, 2))).toEqual([0x1f, 0x8b]);
  });
});

describe("layer decoder and chains", () => {
  it("peels percent > base64 > gzip with every layer", async () => {
    const gz = encodeBase("base64", pako.gzip('{"a":1,"b":[1,2,3]}'));
    const r = await run("automatic-encoding-decoder", pctAll(gz));
    expect(rows(r, "layers").map((l) => l.encoding)).toEqual(["percent", "base64", "gzip"]);
    expect(r.finalText).toBe('{"a":1,"b":[1,2,3]}');
    const a = await run("multiple-encoding-layer-analyzer", pctAll(gz));
    expect(a.stack).toBe("percent > base64 > gzip");
    expect(a.finalKind).toBe("json");
  });
  it("stops at binary and at the depth cap", async () => {
    const r = await run("automatic-encoding-decoder", "H4sIAAAAAAAAA/NIzcnJ11EIzy/KSVEEANDDSuwNAAAA", { maxDepth: 1 });
    expect(r.layerCount).toBeGreaterThanOrEqual(1);
    const bin = encodeBase("base64", Uint8Array.from([0xff, 0xfe, 0x00, 0x80, 0x81, 0x90, 0xab, 0xcd, 0xef]));
    expect(String((await run("automatic-encoding-decoder", bin, { minConfidence: 0.2 })).stoppedBecause)).toMatch(/binary/);
  });
  it("is safe against decompression bombs", () => {
    const bomb = encodeBase("base64", pako.gzip(new Uint8Array(40 * 1024 * 1024)));
    const r = peel(bomb, 5, 0.5);
    expect(r.stopReason[0]).toMatch(/could not be inflated/);
  });
  it("builds and reverses a chain", async () => {
    const built = await run("encoding-chain-builder", "Hello, World!", { chain: "utf8,gzip,base64,urlencode" });
    expect(String(built.output)).toMatch(/^H4sI/);
    const back = await run("encoding-chain-decoder", String(built.output), { chain: "utf8, gzip, base64, percent" });
    expect(back.output).toBe("Hello, World!");
    const auto = await run("encoding-chain-decoder", String(built.output), { chain: "" });
    expect(auto.output).toBe("Hello, World!");
    expect(parseChain("utf8\nb64 -> url")).toEqual(["utf8", "base64", "percent"]);
    await expect(run("encoding-chain-builder", "x", { chain: "base64,nope" })).rejects.toThrow(/Unknown step/);
    await expect(run("encoding-chain-decoder", "!!!!", { chain: "base64" })).rejects.toThrow(/Step 1/);
  });
});

describe("validators", () => {
  it("Base64", async () => {
    expect((await run("base64-validator", "Zm9v")).valid).toBe(true);
    const nopad = await run("base64-validator", "Zg");
    expect(nopad.valid).toBe(false);
    expect(nopad.normalized).toBe("Zg==");
    const url = await run("base64-validator", "a-b_");
    expect(url.valid).toBe(false);
    expect(url.firstErrorPosition).toBe(2);
    expect(JSON.stringify(url.suggestions)).toMatch(/Base64URL/);
    expect((await run("base64-validator", "a-b_", { variant: "url" })).valid).toBe(true);
    expect((await run("base64-validator", "Zm9 v\nYg==")).valid).toBe(true);
    expect((await run("base64-validator", "Zm9 v", { allowWhitespace: false })).firstErrorPosition).toBe(4);
    expect((await run("base64-validator", "Zh==")).valid).toBe(false);
    expect((await run("base64-validator", "Zm9vY")).reason).toMatch(/4n\+1/);
    expect((await run("base64-validator", "Zm9v=")).valid).toBe(false);
  });
  it("Base32", async () => {
    expect((await run("base32-validator", "MZXW6===")).decodedBytes).toBe(3);
    const lower = await run("base32-validator", "mzxw6===");
    expect(lower.valid).toBe(false);
    expect(lower.normalized).toBe("MZXW6===");
    expect((await run("base32-validator", "MZXW6===", { variant: "base32hex" })).valid).toBe(false);
    expect((await run("base32-validator", "CPNMU===", { variant: "base32hex" })).valid).toBe(true);
    expect((await run("base32-validator", "MZXW1===")).firstErrorPosition).toBe(5);
    expect((await run("base32-validator", "MZX")).valid).toBe(false);
  });
  it("Base58 and Base58Check", async () => {
    expect((await run("base58-validator", "2NEpo7TZRRrLZSi2U")).valid).toBe(true);
    const bad = await run("base58-validator", "2NEpo0TZ");
    expect(bad.firstErrorPosition).toBe(6);
    expect(bad.reason).toMatch(/excluded/);
    expect((await run("base58-validator", "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2", { checksum: true })).checksumValid).toBe(true);
    expect((await run("base58-validator", "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN3", { checksum: true })).valid).toBe(false);
  });
  it("hex, binary, ASCII", async () => {
    expect((await run("hexadecimal-validator", "0xDE 0xAD be:ef")).normalized).toBe("deadbeef");
    expect((await run("hexadecimal-validator", "abc")).normalized).toBe("0abc");
    expect((await run("hexadecimal-validator", "12zz")).firstErrorPosition).toBe(3);
    expect((await run("binary-validator", "1010")).normalized).toBe("00001010");
    expect((await run("binary-validator", "10102")).firstErrorPosition).toBe(5);
    expect((await run("ascii-validator", "ab\u00e9")).firstErrorPosition).toBe(3);
    expect((await run("ascii-validator", "a\u0001", { printableOnly: true })).valid).toBe(false);
    expect((await run("ascii-validator", "a\u0001")).valid).toBe(true);
  });
  it("UTF-8 byte level (Unicode Table 3-7)", () => {
    const bad = (hex: string) => checkUtf8(Uint8Array.from(hex.split(" ").map((x) => parseInt(x, 16)))).err;
    expect(bad("48 65")).toBeUndefined();
    expect(bad("e2 82 ac")).toBeUndefined();
    expect(bad("f0 9f 98 80")).toBeUndefined();
    expect(bad("c0 af")?.at).toBe(0);
    expect(bad("e0 80 80")?.at).toBe(1);
    expect(bad("ed a0 80")?.at).toBe(1);
    expect(bad("f4 90 80 80")?.at).toBe(1);
    expect(bad("f5 80 80 80")?.at).toBe(0);
    expect(bad("80")?.at).toBe(0);
    expect(bad("e2 82")?.why).toMatch(/truncated/);
    expect(bad("c3 28")?.at).toBe(1);
  });
  it("UTF-8 validator tool", async () => {
    const r = await run("utf-8-validator", "ef bb bf 41", { inputFormat: "hex" });
    expect(r.valid).toBe(true);
    expect(r.hasBom).toBe(true);
    expect((await run("utf-8-validator", "41 c3", { inputFormat: "hex" })).valid).toBe(false);
    expect((await run("utf-8-validator", "a\ud800", { inputFormat: "text" })).valid).toBe(false);
  });
  it("Unicode and percent", async () => {
    const u = await run("unicode-validator", "a\ud800b\ufffe\ue000");
    expect(u.valid).toBe(false);
    expect(u.firstErrorPosition).toBe(2);
    expect(u.loneSurrogates).toBe(1);
    expect(u.noncharacters).toBe(1);
    expect(u.privateUse).toBe(1);
    expect((await run("unicode-validator", "\ud83d\ude00 ok")).valid).toBe(true);
    expect((await run("percent-encoding-validator", "%41%4a")).suggestions).toHaveLength(1);
    expect((await run("percent-encoding-validator", "100%")).firstErrorPosition).toBe(4);
    expect((await run("percent-encoding-validator", "%C3%28")).decodedIsUtf8).toBe(false);
    expect(JSON.stringify((await run("percent-encoding-validator", "a%2541")).suggestions)).toMatch(/double-encoded/);
  });
});

describe("size, overhead and comparison", () => {
  it("matches real encoders", async () => {
    const text = "Many hands make light work.";
    const sizes = Object.fromEntries(rows(await run("encoded-data-size-calculator", text), "sizes").map((r) => [r.encoding, r]));
    expect(sizes.base64.length).toBe(encodeBase("base64", new TextEncoder().encode(text)).length);
    expect(sizes.base32.length).toBe(encodeBase("base32", new TextEncoder().encode(text)).length);
    expect(sizes.base45.length).toBe(encodeBase("base45", new TextEncoder().encode(text)).length);
    const n = rows(await run("encoded-data-size-calculator", "", { bytes: 1000 }), "sizes");
    expect(n.find((r) => r.encoding === "base64")!.length).toBe(1336);
    expect(n.find((r) => r.encoding === "base16")!.length).toBe(2000);
    expect(n.find((r) => String(r.encoding).startsWith("base64url"))!.length).toBe(1334);
    expect(n.find((r) => r.encoding === "base58")!.exact).toBe(false);
  });
  it("overhead", async () => {
    const r = await run("encoding-overhead-calculator", "", { bytes: 3 });
    const b64 = rows(r, "encodings").find((e) => e.encoding === "base64")!;
    expect(b64.overheadPercent).toBeCloseTo(33.33, 1);
    const t = await run("encoding-overhead-calculator", "\u1781\u17d2\u1798\u17c2\u179a");
    expect(rows(t, "unicodeFormats")[0].bytes).toBe(15);
  });
  it("comparison", async () => {
    const r = await run("encoding-comparison-tool", "Hello");
    const e = Object.fromEntries(rows(r, "encodings").map((x) => [x.encoding, x.output]));
    expect(e.base64).toBe("SGVsbG8=");
    expect(e.base16).toBe("48656C6C6F");
    expect(e.hex).toBe("48656c6c6f");
    expect(e.base32).toBe("JBSWY3DP");
  });
});

describe("frequency, length and entropy", () => {
  it("frequency", async () => {
    const r = await run("character-frequency-analyzer", "aAbb", { caseFold: true });
    expect(rows(r, "top")[0]).toMatchObject({ character: "a", count: 2, percent: 50 });
    const g = await run("character-frequency-analyzer", "\ud83d\udc68\u200d\ud83d\udcbb", { byGrapheme: true });
    expect(g.totalUnits).toBe(1);
    const b = await run("byte-frequency-analyzer", "00 00 ff", { inputFormat: "hex", includeHistogram: true });
    expect((b.histogram as number[])[0]).toBe(2);
    expect(b.totalBytes).toBe(3);
  });
  it("uniform bytes give chi-square 0 and 8 bits", async () => {
    const all = Array.from({ length: 1280 }, (_, i) => (i % 256).toString(16).padStart(2, "0")).join("");
    const b = await run("byte-frequency-analyzer", all, { inputFormat: "hex" });
    expect(b.chiSquare).toBe(0);
    expect(b.entropyBitsPerByte).toBe(8);
    const e = await run("binary-entropy-calculator", all, { inputFormat: "hex" });
    expect(e.entropyBitsPerByte).toBe(8);
    expect(String(e.verdict)).toMatch(/high entropy/);
  });
  it("byte length", async () => {
    const r = await run("byte-length-calculator", "A\u00e9\u3042\ud83d\ude00");
    const by = Object.fromEntries(rows(r, "charsets").map((c) => [c.charset, c]));
    expect(r.utf8Bytes).toBe(1 + 2 + 3 + 4);
    expect(by["UTF-16LE"].bytes).toBe(2 + 2 + 2 + 4);
    expect(by["UTF-32"].bytes).toBe(16);
    expect(by["Shift_JIS (Japanese)"].unencodableCharacters).toBe(2);
    const sj = await run("byte-length-calculator", "A\u3042\uff71");
    expect(Object.fromEntries(rows(sj, "charsets").map((c) => [c.charset, c]))["Shift_JIS (Japanese)"].bytes).toBe(1 + 2 + 1);
    const gb = await run("byte-length-calculator", "\u554a\ud83d\ude00");
    expect(Object.fromEntries(rows(gb, "charsets").map((c) => [c.charset, c]))["GBK (Simplified Chinese)"].unencodableCharacters).toBe(1);
  });
  it("text entropy", async () => {
    expect((await run("text-entropy-calculator", "abab")).entropyBitsPerCodePoint).toBe(1);
    expect((await run("text-entropy-calculator", "aaaa")).entropyBitsPerCodePoint).toBe(0);
    expect(String((await run("text-entropy-calculator", "abc")).note)).toMatch(/not.*guessab|rate passwords/i);
  });
});

describe("printable and control characters", () => {
  it("detects and removes", async () => {
    const d = await run("printable-character-detector", "a\u200bb\u0007");
    expect(d.nonPrintable).toBe(2);
    expect(rows(d, "findings")[0]).toMatchObject({ position: 2, codePoint: "U+200B" });
    expect((await run("non-printable-character-remover", "a\u200bb\u0007c\ufeff")).text).toBe("abc");
    expect((await run("non-printable-character-remover", "a\u0007", { mode: "visualize" })).text).toBe("a\u2407");
    const emoji = "\ud83d\udc68\u200d\ud83d\udcbb";
    expect((await run("non-printable-character-remover", emoji)).text).toBe(emoji);
    expect((await run("non-printable-character-remover", emoji, { keepJoiners: false })).text).toBe("\ud83d\udc68\ud83d\udcbb");
    expect((await run("non-printable-character-remover", "a\nb\tc")).text).toBe("a\nb\tc");
    const c = await run("control-character-detector", "x\u0000y\u007fz\u0085\r\n");
    expect(c).toMatchObject({ c0: 1, delete: 1, c1: 1, hasNul: true });
    expect((await run("control-character-remover", "a\u0000b\u001bc\u0085d\n")).text).toBe("abcd\n");
    expect((await run("control-character-remover", "a\u0000b", { mode: "space" })).text).toBe("a b");
  });
});

describe("round trip, compatibility and troubleshooter", () => {
  it("round trips every codec", async () => {
    const r = await run("encoding-round-trip-tester", "Hello, World! \u1781\u17d2\u1798\u17c2\u179a \ud83d\ude00");
    expect(r.failed).toBe(0);
    expect(r.tested).toBe(21);
    const z = await run("encoding-round-trip-tester", "abc", { codecs: "z85,base64" });
    expect(z.skipped).toBe(1);
    await expect(run("encoding-round-trip-tester", "abc", { codecs: "nope" })).rejects.toThrow(/Unknown codec/);
    await expect(run("encoding-round-trip-tester", "x".repeat(70_000))).rejects.toThrow(/64 KiB/);
  });
  it("explains a skipped Z85 round trip in Khmer", async () => {
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    try {
      const result = await run("encoding-round-trip-tester", "abc", { codecs: "z85,base64" });
      expect(result).toMatchObject({ inputBytes: 3, passed: 1, skipped: 1 });
      expect(rows(result, "results")).toMatchObject([
        { codec: "z85", status: "skipped", note: expect.stringContaining("ពហុគុណនៃ 4") },
        { codec: "base64", status: "ok", encodedBytes: Buffer.from("abc").toString("base64").length, note: null },
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("compatibility", async () => {
    const r = await run("encoding-compatibility-checker", "Caf\u00e9 \u20ac \u65e5");
    const by = Object.fromEntries(rows(r, "charsets").map((c) => [c.charset, c]));
    expect(by["US-ASCII"].compatible).toBe(false);
    expect(by["ISO-8859-1 (Latin-1)"].unencodableCharacters).toBe(2);
    expect(by["Windows-1252"].unencodableCharacters).toBe(1);
    expect(by["Shift_JIS (Japanese)"].unencodableCharacters).toBe(2);
    expect(by["UTF-8"].compatible).toBe(true);
    expect(by["GBK (Simplified Chinese)"].compatible).toBe(true);
    const f = rows(r, "contexts").find((c) => String(c.context).startsWith("File name"))!;
    expect(f.compatible).toBe(true);
    const bad = await run("encoding-compatibility-checker", "CON");
    expect(rows(bad, "contexts").find((c) => String(c.context).startsWith("File name"))!.compatible).toBe(false);
  });
  it("repairs mojibake", () => {
    expect(repairMojibake("CafÃ©")?.text).toBe("Café");
    expect(repairMojibake("Ð\u009fÑ\u0080Ð¸Ð²ÐµÑ\u0082")?.text).toBe("Привет");
    expect(repairMojibake("CafÃ©".replace("Ã©", "\u00c3\u00a9"))?.passes).toBe(1);
    const twice = new TextDecoder("windows-1252").decode(new TextEncoder().encode("CafÃ©"));
    expect(repairMojibake(twice)?.text).toBe("Café");
    expect(repairMojibake("plain text")).toBeNull();
    expect(repairMojibake("Café")).toBeNull();
  });
  it("diagnoses deterministic patterns", async () => {
    const id = async (s: string, o: Record<string, unknown> = {}) => (await run("encoding-error-troubleshooter", s, o)).topCause;
    expect(await id("CafÃ©")).toBe("mojibake");
    expect(await id("a%2520b")).toBe("double-percent");
    expect(await id("SGVsbG8gV29ybGQ")).toBe("base64-no-padding");
    expect(await id("a-b_cd-ef_gh")).toBe("base64url-vs-standard");
    expect(await id("&amp;lt;p&amp;gt;")).toBe("double-escaped-html");
    expect(await id("\ufeffhello")).toBe("bom");
    expect(await id("a\r\nb\nc")).toBe("mixed-eol");
    expect(await id("caf\ufffd")).toBe("truncated-utf8");
    expect(await id("hello world")).toBe("none");
  });
});

describe("hostile input", () => {
  it("handles NUL, lone surrogates and huge strings", async () => {
    for (const slug of Object.keys(ANALYSIS_TOOLS)) {
      if (["encoding-round-trip-tester"].includes(slug)) continue;
      const t = ANALYSIS_TOOLS[slug];
      if (t.options.some((o) => o.name === "inputFormat" || o.name === "chain")) continue;
      expect(await t.run({ text: "a\u0000b\ud800c", options: { input: "a\u0000b\ud800c" } })).toBeTruthy();
    }
    await expect(run("automatic-encoding-detector", "A".repeat(2_100_000))).rejects.toThrow();
    const big = "QUJD".repeat(200_000);
    const r = await run("encoded-text-analyzer", big);
    expect(r.length).toBe(800_000);
  });
  it("reports friendly errors, never raw ones", async () => {
    await expect(run("byte-frequency-analyzer", "zz", { inputFormat: "hex" })).rejects.toThrow(/not|Invalid/i);
    await expect(run("binary-entropy-calculator", "", { inputFormat: "hex" })).rejects.toThrow();
  });
});
