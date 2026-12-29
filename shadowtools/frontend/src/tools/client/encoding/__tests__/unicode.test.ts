/* Tests for the Unicode & character encoding group: samples, spec vectors, legacy charset vectors, round trips and hostile input. */
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ClientToolError, FileOut, TextOut } from "../../shared/report";
import { CONFUSABLES, skeleton } from "../core/unicode-props";
import { ESCAPE_FORMATS, escapeUnicode, unescapeUnicode } from "../core/unicode-escape";
import { decodeBytes, encodeText, getCharset } from "../core/legacy-charsets";
import { scanUtf } from "../core/utf";
import { UNICODE_TOOLS } from "../tools/unicode";

type Opts = Record<string, unknown>;

function run(slug: string, input: string, options: Opts = {}) {
  const tool = UNICODE_TOOLS[slug];
  return tool.run({ text: input, options: { input, ...options } }) as unknown;
}
const text = (slug: string, input: string, options: Opts = {}): string => (run(slug, input, options) as TextOut).text;
const meta = (slug: string, input: string, options: Opts = {}): Record<string, unknown> => (run(slug, input, options) as TextOut).meta;
const report = (slug: string, input: string, options: Opts = {}): Record<string, any> => run(slug, input, options) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const err = (slug: string, input: string, options: Opts = {}): string => {
  try {
    run(slug, input, options);
  } catch (e) {
    expect(e).toBeInstanceOf(ClientToolError);
    return (e as Error).message;
  }
  throw new Error(`${slug} did not fail`);
};

const manifest = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "../../../../../../../docs/encoding-tools-manifest.json"), "utf8"),
) as { tools: { slug: string; groupSlug: string }[] };
const GROUP = manifest.tools.filter((t) => t.groupSlug === "unicode-and-character-encoding");

describe("registry and samples", () => {
  it("implements every manifest slug of the group", () => {
    expect(GROUP).toHaveLength(35);
    for (const t of GROUP) expect(UNICODE_TOOLS[t.slug], t.slug).toBeDefined();
    expect(Object.keys(UNICODE_TOOLS).sort()).toEqual(GROUP.map((t) => t.slug).sort());
  });

  it("documents every option and both samples and runs them", () => {
    for (const t of GROUP) {
      const tool = UNICODE_TOOLS[t.slug];
      expect(tool.nameKh.length, t.slug).toBeGreaterThan(2);
      expect(tool.desc[0] && tool.desc[1] && tool.use[0] && tool.use[1], t.slug).toBeTruthy();
      for (const o of tool.options) if (o.name !== "input" && o.name !== "mode") expect(o.desc, `${t.slug}.${o.name}`).toBeDefined();
      expect(tool.samples).toHaveLength(2);
      for (const s of tool.samples) {
        const out = tool.run({ text: s.input ?? "", options: { input: s.input, ...s.options } }) as unknown;
        expect(out instanceof TextOut || out instanceof FileOut || typeof out === "object", t.slug).toBe(true);
        expect(JSON.stringify(out instanceof TextOut ? out.meta : out)).not.toMatch(/NaN|Infinity/);
      }
    }
  });
});

describe("UTF-8/16/32 spec vectors", () => {
  it("encodes the classic examples", () => {
    expect(text("utf-8-encoder-decoder", "A\u00e9\u20ac\u{1F600}")).toBe("41 C3 A9 E2 82 AC F0 9F 98 80");
    expect(text("utf-16le-encoder-decoder", "A\u{1F600}")).toBe("41 00 3D D8 00 DE");
    expect(text("utf-16be-encoder-decoder", "A\u{1F600}")).toBe("00 41 D8 3D DE 00");
    expect(text("utf-16-encoder-decoder", "A")).toBe("FE FF 00 41");
    expect(text("utf-16-encoder-decoder", "A", { endian: "le", bom: true })).toBe("FF FE 41 00");
    expect(text("utf-32-encoder-decoder", "\u{1F600}", { bom: false })).toBe("00 01 F6 00");
    expect(text("utf-8-encoder-decoder", "\u20ac", { format: "base64" })).toBe("4oKs");
    expect(text("utf-8-encoder-decoder", "\u20ac", { format: "binary", separator: "space" })).toBe("11100010 10000010 10101100");
  });

  it("decodes strictly and reports the byte offset and reason of every error class", () => {
    expect(text("utf-8-encoder-decoder", "e2 82 ac", { mode: "decode" })).toBe("\u20ac");
    expect(err("utf-8-encoder-decoder", "41 c0 80", { mode: "decode" })).toMatch(/offset 1.*overlong/);
    expect(err("utf-8-encoder-decoder", "ed a0 80", { mode: "decode" })).toMatch(/surrogate/);
    expect(err("utf-8-encoder-decoder", "f4 90 80 80", { mode: "decode" })).toMatch(/above U\+10FFFF/);
    expect(err("utf-8-encoder-decoder", "41 e2 82", { mode: "decode" })).toMatch(/offset 1.*cut off/);
    expect(err("utf-8-encoder-decoder", "80", { mode: "decode" })).toMatch(/continuation/);
    expect(err("utf-8-encoder-decoder", "ff", { mode: "decode" })).toMatch(/never occurs/);
    expect(err("utf-16le-encoder-decoder", "41 00 00", { mode: "decode" })).toMatch(/odd number/);
    expect(err("utf-16le-encoder-decoder", "3d d8 41 00", { mode: "decode" })).toMatch(/high surrogate/);
    expect(err("utf-16be-encoder-decoder", "de 00", { mode: "decode" })).toMatch(/low surrogate/);
    expect(err("utf-32-encoder-decoder", "00 11 00 00", { mode: "decode" })).toMatch(/U\+10FFFF/);
    expect(err("utf-32-encoder-decoder", "00 00 d8 00", { mode: "decode" })).toMatch(/surrogate/);
  });

  it("lenient decoding replaces each invalid span once and counts it", () => {
    const m = meta("utf-8-encoder-decoder", "41 e2 82 42 ff 43", { mode: "decode", lenient: true });
    expect(m.invalidSequences).toBe(2);
    expect(text("utf-8-encoder-decoder", "41 e2 82 42 ff 43", { mode: "decode", lenient: true })).toBe("A\uFFFDB\uFFFDC");
    // maximal subpart rule: F0 9F is one error
    expect(scanUtf("utf-8", Uint8Array.of(0xf0, 0x9f, 0x41)).issues).toEqual([{ offset: 0, length: 2, reason: "bad-continuation" }]);
  });

  it("honours and strips byte order marks", () => {
    expect(text("utf-8-encoder-decoder", "ef bb bf 68 69", { mode: "decode" })).toBe("hi");
    expect(text("utf-8-encoder-decoder", "ef bb bf 68 69", { mode: "decode", stripBom: false })).toBe("\uFEFFhi");
    expect(text("utf-16-encoder-decoder", "ff fe 68 00", { mode: "decode" })).toBe("h");
    expect(text("utf-16-encoder-decoder", "fe ff 00 68", { mode: "decode", endian: "le" })).toBe("h");
    expect(text("utf-16le-encoder-decoder", "ff fe 68 00", { mode: "decode" })).toBe("\uFEFFh");
    expect(text("utf-16le-encoder-decoder", "h", { bom: true })).toBe("FF FE 68 00");
  });

  it("round-trips every UTF through every byte format", () => {
    const sample = "Aé€😀\u0000កម្ពុជា";
    for (const slug of ["utf-8", "utf-16", "utf-16le", "utf-16be", "utf-32"].map((s) => `${s}-encoder-decoder`)) {
      for (const format of ["hex", "binary", "base64", "decimal", "octal"]) {
        const enc = text(slug, sample, { format });
        expect(text(slug, enc, { mode: "decode", format }), `${slug} ${format}`).toBe(sample);
      }
    }
  });

  it("rejects lone surrogates when encoding unless asked to replace", () => {
    expect(err("utf-8-encoder-decoder", "a\uD800b")).toMatch(/lone surrogate U\+D800 at position 1/);
    expect(text("utf-8-encoder-decoder", "a\uD800b", { lone: "replace" })).toBe("61 EF BF BD 62");
    expect(err("utf-16le-encoder-decoder", "\uDC00")).toMatch(/lone surrogate/);
  });
});

describe("Unicode escape / unescape", () => {
  const tricky = "A\u00e9 \u20ac \u{1F600} \\ \n\t\u0000\u001f\u007f\u2028";
  it("round-trips every format with backslashes, controls and astral characters", () => {
    for (const fmt of ESCAPE_FORMATS) {
      for (const scope of ["non-ascii", "all", "non-printable"] as const) {
        const esc = escapeUnicode(tricky, fmt, scope, true);
        expect(unescapeUnicode(esc, fmt, { strict: true, allowLone: false }), `${fmt}/${scope}`).toBe(tricky);
      }
    }
  });

  it("produces the documented forms", () => {
    expect(text("unicode-escape-unescape", "\u00e9\u{1F600}")).toBe("\\u00E9\\uD83D\\uDE00");
    expect(text("unicode-escape-unescape", "\u00e9\u{1F600}", { format: "es6", uppercase: false })).toBe("\\u{e9}\\u{1f600}");
    expect(text("unicode-escape-unescape", "\u00e9\u{1F600}", { format: "python" })).toBe("\\u00E9\\U0001F600");
    expect(text("unicode-escape-unescape", "\u00e9", { format: "hex" })).toBe("\\xC3\\xA9");
    expect(text("unicode-escape-unescape", "\u00e9a", { format: "css" })).toBe("\\E9 a");
    expect(text("unicode-escape-unescape", "a\u00e9", { format: "json", scope: "all" })).toBe("\\u0061\\u00E9");
  });

  it("is strict about malformed escapes and tells where", () => {
    const bad = (s: string, o: Opts = {}) => err("unicode-escape-unescape", s, { mode: "decode", ...o });
    expect(bad("ab\\u12")).toMatch(/position 3.*exactly 4/);
    expect(bad("\\u{110000}")).toMatch(/U\+10FFFF/);
    expect(bad("\\u{}", { format: "es6" })).toMatch(/\\u\{/);
    expect(bad("\\uD83D")).toMatch(/lone surrogate/);
    expect(bad("\\q")).toMatch(/unknown escape/);
    expect(bad("abc\\")).toMatch(/end of the text/);
    expect(bad("\\U0001F600", { format: "json" })).toMatch(/unknown escape/);
    expect(bad("\\xC3", { format: "hex" })).toMatch(/not valid UTF-8/);
    expect(bad("\\012")).toMatch(/octal/);
    expect(text("unicode-escape-unescape", "\\q\\u0041", { mode: "decode", strict: false })).toBe("\\qA");
    expect(text("unicode-escape-unescape", "\\uD83D", { mode: "decode", allowLoneSurrogates: true })).toBe("\uD83D");
  });
});

describe("code points, surrogates and inspection", () => {
  it("converts characters and numbers in all bases, astral-safe", () => {
    expect(text("unicode-code-point-converter", "A\u{1F600}", { to: "decimal" })).toBe("65 128512");
    expect(text("unicode-code-point-converter", "65 128512", { from: "decimal", to: "text" })).toBe("A\u{1F600}");
    expect(text("unicode-code-point-converter", "U+1F600", { from: "u+", to: "binary", prefix: false })).toBe("11111011000000000");
    expect(text("unicode-code-point-converter", "0x41 U+42", { from: "hex", to: "octal", prefix: false })).toBe("101 102");
    expect(err("unicode-code-point-converter", "110000", { from: "hex", to: "text" })).toMatch(/U\+10FFFF/);
    expect(err("unicode-code-point-converter", "D800", { from: "hex", to: "text" })).toMatch(/surrogate/);
    expect(err("unicode-code-point-converter", "12 zz", { from: "decimal" })).toMatch(/item 2/);
  });

  it("converts surrogate pairs both ways and flags lone surrogates", () => {
    expect(text("unicode-surrogate-pair-converter", "\u{1F600}")).toBe("D83D DE00");
    expect(text("unicode-surrogate-pair-converter", "1F600 41", { source: "code-points", style: "js" })).toBe("\\uD83D\\uDE00\\u0041");
    expect(text("unicode-surrogate-pair-converter", "D83D DE00", { mode: "from-pair" })).toBe("\u{1F600}");
    expect(text("unicode-surrogate-pair-converter", "\\uD83D\\uDE00", { mode: "from-pair" })).toBe("\u{1F600}");
    expect(err("unicode-surrogate-pair-converter", "D83D 0041", { mode: "from-pair" })).toMatch(/high surrogate without its partner/);
    const scan = report("unicode-surrogate-pair-converter", "a\u{1F600}\uDC00b", { mode: "scan" });
    expect(scan.surrogatePairs).toBe(1);
    expect(scan.loneSurrogates).toBe(1);
    expect(scan.wellFormed).toBe(false);
    expect(scan.findings[0].formula).toContain("D83D");
  });

  it("inspects characters with names, categories, scripts and bytes", () => {
    const r = report("unicode-character-inspector", "A\u00e9\u20ac\u{1F600}\u1780");
    const [a, e, euro, face, ka] = r.characters;
    expect(a).toMatchObject({
      codePoint: "U+0041",
      name: "LATIN CAPITAL LETTER A",
      category: "Lu",
      script: "Latin",
      block: "Basic Latin",
      utf8: "41",
    });
    expect(e).toMatchObject({ name: "LATIN SMALL LETTER E WITH ACUTE", nameSource: "derived", utf8: "C3 A9", nfd: "U+0065 U+0301" });
    expect(euro).toMatchObject({ name: "EURO SIGN", category: "Sc", block: "Currency Symbols", utf8: "E2 82 AC" });
    expect(face).toMatchObject({ name: "GRINNING FACE", utf16: "D83D DE00", plane: 1, emoji: true });
    expect(ka).toMatchObject({ name: "KHMER LETTER KA", script: "Khmer" });
    const unknown = report("unicode-character-inspector", "\u0F40").characters[0];
    expect(unknown.name).toMatch(/not in the bundled/);
    expect(unknown.nameSource).toBe("unavailable");
    expect(report("unicode-character-inspector", "abc", { maxChars: 2 }).truncated).toBe(true);
  });

  it("normalizes with counts and per-character changes", () => {
    const m = meta("unicode-normalizer", "Cafe\u0301");
    expect(m).toMatchObject({ changed: true, codePointsBefore: 5, codePointsAfter: 4 });
    expect(text("unicode-normalizer", "\u00e9", { form: "NFD" })).toBe("e\u0301");
    expect(text("unicode-normalizer", "\uFB01\u00b2", { form: "NFKC" })).toBe("fi2");
    const c = report("unicode-normalizer", "a\u0065\u0301b", { output: "changes" });
    expect(c.changedClusters).toBe(1);
    expect(c.changes[0].afterCodePoints).toBe("U+00E9");
    expect(err("unicode-normalizer", "a\uD800")).toMatch(/lone surrogate/);
  });
});

describe("finder and counter", () => {
  it("localizes finder and inspector coverage notes in Khmer", () => {
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    try {
      expect(report("unicode-character-finder", "snowman")).toMatchObject({
        note: expect.stringContaining("ឈ្មោះមកពីតារាង"),
        results: [expect.objectContaining({ codePoint: "U+2603", name: "SNOWMAN" })],
      });
      expect(report("unicode-character-finder", "U+2603").note).toBe("លទ្ធផលបានមកពីទិន្នន័យ Unicode របស់កម្មវិធីរុករក។");
      expect(report("unicode-character-inspector", "A").nameCoverage).toBe(
        "តួអក្សរ 1 ក្នុងចំណោម 1 ដែលបានរាយ មានឈ្មោះក្នុងតារាងភ្ជាប់មកជាមួយ។",
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("finds by name, code, range, script, category and block", () => {
    expect(report("unicode-character-finder", "snowman").results[0]).toMatchObject({ codePoint: "U+2603" });
    expect(report("unicode-character-finder", "U+2603").results[0].name).toBe("SNOWMAN");
    expect(report("unicode-character-finder", "range:2600-2603").matches).toBe(4);
    const kh = report("unicode-character-finder", "script:Khmer", { limit: 5 });
    expect(kh.capped).toBe(true);
    expect(kh.results[0].codePoint).toBe("U+1780");
    expect(report("unicode-character-finder", "cat:Sc", { limit: 50 }).results.map((r: { codePoint: string }) => r.codePoint)).toContain(
      "U+20AC",
    );
    expect(report("unicode-character-finder", "block:Currency").results.some((r: { name: string }) => r.name === "EURO SIGN")).toBe(true);
    expect(report("unicode-character-finder", "hiragana letter ka").results.map((r: { name: string }) => r.name)).toContain(
      "HIRAGANA LETTER KA",
    );
    expect(err("unicode-character-finder", "x")).toMatch(/at least 2/);
    expect(err("unicode-character-finder", "script:Nonsense")).toMatch(/unknown script/);
  });

  it("counts code points, UTF-16 units, graphemes and bytes", () => {
    const r = report("unicode-character-counter", "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}e\u0301");
    expect(r).toMatchObject({ characters: 2, codePoints: 7, utf16Units: 10, utf8Bytes: 21, astral: 3, combiningMarks: 1 });
    expect(report("unicode-character-counter", "a\nb\r\nc")).toMatchObject({ lines: 3 });
    const s = report("unicode-character-counter", "ab \u1780\u1781");
    expect(s.scripts[0]).toMatchObject({ script: "Latin", count: 2 });
    expect(s.scripts.some((x: { script: string }) => x.script === "Khmer")).toBe(true);
  });
});

describe("invisible, confusable and replacement detectors", () => {
  it("finds, removes and marks invisible characters", () => {
    const s = "a\u200Bb\u00A0c\u202Ed\uFEFF";
    const r = report("unicode-invisible-character-detector", s);
    expect(r.total).toBe(4);
    expect(r.findings[0]).toMatchObject({ position: 2, codePoint: "U+200B", kind: "zero-width" });
    expect(r.bidiWarning).toMatch(/Trojan Source/);
    expect(text("unicode-invisible-character-detector", s, { mode: "remove" })).toBe("ab cd");
    expect(text("unicode-invisible-character-detector", s, { mode: "remove", keep: "200B" })).toBe("a\u200Bb cd");
    expect(text("unicode-invisible-character-detector", "a\u200Bb", { mode: "mark" })).toBe("a\u2039U+200B\u203Ab");
    expect(report("unicode-invisible-character-detector", "plain text").found).toBe(false);
    expect(report("unicode-invisible-character-detector", "a\u0001", { includeControls: false }).found).toBe(false);
    expect(
      report("unicode-invisible-character-detector", "x\u{E0041}\uFE0F")
        .byKind.map((k: { kind: string }) => k.kind)
        .sort(),
    ).toEqual(["tag", "variation-selector"]);
  });

  it("has a curated confusables table of at least 150 entries and a TR39-style skeleton", () => {
    expect(CONFUSABLES.size).toBeGreaterThanOrEqual(150);
    expect(skeleton("p\u0430yp\u0430l")).toBe(skeleton("paypal"));
    expect(skeleton("\uFF21\uFF22\uFF23")).toBe("ABC");
    const r = report("unicode-confusable-character-detector", "p\u0430ypal \u{1D41A}");
    expect(r.mixedScript).toBe(true);
    expect(r.findings[0]).toMatchObject({ char: "\u0430", looksLike: "a", script: "Cyrillic" });
    expect(r.findings[1]).toMatchObject({ looksLike: "a", source: "NFKC compatibility" });
    expect(report("unicode-confusable-character-detector", "\u0430\u0440\u0440\u0435").wholeScriptLookalike).toBe(true);
    expect(report("unicode-confusable-character-detector", "paypal").confusableCount).toBe(0);
    const cmp = report("unicode-confusable-character-detector", "paypal\np\u0430ypal", { mode: "compare" });
    expect(cmp).toMatchObject({ identical: false, skeletonsMatch: true });
    expect(report("unicode-confusable-character-detector", "Il1\nIl1", { mode: "compare" }).identical).toBe(true);
    expect(report("unicode-confusable-character-detector", "l\nI", { mode: "compare" }).skeletonsMatch).toBe(true);
    expect(err("unicode-confusable-character-detector", "one", { mode: "compare" })).toMatch(/two/);
  });

  it("explains replacement characters in text and in bytes", () => {
    const t = report("unicode-replacement-character-detector", "caf\uFFFD x\uFFFD\uFFFDy");
    expect(t).toMatchObject({ found: true, replacementCharacters: 3 });
    expect(t.findings[0].likelyCause).toMatch(/one bad byte/);
    expect(t.findings[1]).toMatchObject({ run: 2 });
    const b = report("unicode-replacement-character-detector", "63 61 66 e9 20 41", { inputFormat: "hex" });
    expect(b).toMatchObject({ valid: false, invalidSequences: 1 });
    expect(b.likelyCause).toMatch(/legacy 8-bit/);
    expect(b.charsetsThatDecodeCleanly).toContain("windows-1252");
    const trunc = report("unicode-replacement-character-detector", "w6k=", { inputFormat: "base64" });
    expect(trunc.valid).toBe(true);
    expect(report("unicode-replacement-character-detector", "e282", { inputFormat: "hex" }).likelyCause).toMatch(/middle of a character/);
  });
});

describe("ASCII tools", () => {
  it("encodes and decodes strictly with control names", () => {
    expect(text("ascii-encoder-decoder", "Hi\n")).toBe("72 105 10");
    expect(text("ascii-encoder-decoder", "Hi\n", { format: "hex", controlNames: true })).toBe("48 69 <LF>");
    expect(text("ascii-encoder-decoder", "A", { format: "binary", width: "7" })).toBe("1000001");
    expect(text("ascii-encoder-decoder", "48 69 <LF>", { mode: "decode", format: "hex", controlNames: true })).toBe("Hi\n");
    expect(text("ascii-encoder-decoder", "72 105", { mode: "decode" })).toBe("Hi");
    expect(err("ascii-encoder-decoder", "a\u00e9b\u20ac")).toMatch(/2 character\(s\) are not ASCII, first at position 2/);
    expect(err("ascii-encoder-decoder", "72 200", { mode: "decode" })).toMatch(/above 127.*item 2/);
    expect(err("ascii-encoder-decoder", "<XX>", { mode: "decode", controlNames: true })).toMatch(/unknown control/);
    expect(text("ascii-encoder-decoder", "a\u00e9b", { nonAscii: "replace" })).toBe("97 63 98");
    expect(text("ascii-encoder-decoder", "a\u00e9b", { nonAscii: "skip" })).toBe("97 98");
  });

  it("prints the full table with filters", () => {
    const t = report("ascii-character-table", "");
    expect(t.rows).toBe(128);
    expect(t.characters[10]).toMatchObject({ dec: 10, hex: "0A", oct: "012", bin: "00001010", abbreviation: "LF", name: "LINE FEED" });
    expect(t.characters[65]).toMatchObject({ char: "A", name: "LATIN CAPITAL LETTER A", type: "printable" });
    expect(report("ascii-character-table", "", { view: "control" }).rows).toBe(33);
    expect(report("ascii-character-table", "", { view: "printable" }).rows).toBe(95);
    expect(report("ascii-character-table", "0x41").characters[0].dec).toBe(65);
    expect(report("ascii-character-table", "escape").characters.map((c: { dec: number }) => c.dec)).toContain(27);
    const ext = report("ascii-character-table", "", { view: "extended", extendedCharset: "windows-1252" });
    expect(ext.rows).toBe(256);
    expect(ext.characters[128]).toMatchObject({ dec: 128, char: "\u20ac", type: "extended" });
  });
});

/* real vectors checked with Python's codecs (cp932, euc_jp, cp949, gbk, gb18030, big5, cp1251, cp1252, cp874) */
const VECTORS: [string, string, string][] = [
  ["iso-8859-1-converter", "caf\u00e9 \u00f1 \u00fc", "63 61 66 E9 20 F1 20 FC"],
  ["windows-1252-converter", "\u20ac \u201cq\u201d \u0153", "80 20 93 71 94 20 9C"],
  ["windows-1251-converter", "\u041f\u0440\u0438\u0432\u0435\u0442", "CF F0 E8 E2 E5 F2"],
  ["shift-jis-converter", "\u65e5\u672c\u8a9e \u30ab\u30ca \uff76\uff85", "93 FA 96 7B 8C EA 20 83 4A 83 69 20 B6 C5"],
  ["euc-jp-converter", "\u65e5\u672c\u8a9e", "C6 FC CB DC B8 EC"],
  ["euc-kr-converter", "\ud55c\uad6d\uc5b4", "C7 D1 B1 B9 BE EE"],
  ["gbk-converter", "\u4e2d\u6587 \u6d4b\u8bd5", "D6 D0 CE C4 20 B2 E2 CA D4"],
  ["gb18030-converter", "\u4e2d\u6587\u{1F600}", "D6 D0 CE C4 94 39 FC 36"],
  ["big5-converter", "\u4e2d\u6587 \u6e2c\u8a66", "A4 A4 A4 E5 20 B4 FA B8 D5"],
  ["tis-620-converter", "\u0e2a\u0e27\u0e31\u0e2a\u0e14\u0e35", "CA C7 D1 CA B4 D5"],
];

describe("legacy charset converters", () => {
  it("match real encoder output in both directions", () => {
    for (const [slug, str, hex] of VECTORS) {
      expect(text(slug, str), slug).toBe(hex);
      expect(text(slug, hex, { mode: "decode" }), slug).toBe(str);
    }
  });

  it("treats ISO-8859-1 as the true identity mapping, not Windows-1252", () => {
    const all = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0")).join(" ");
    const s = text("iso-8859-1-converter", all, { mode: "decode" });
    expect(Array.from(s, (c) => c.charCodeAt(0))).toEqual(Array.from({ length: 256 }, (_, i) => i));
    expect(text("iso-8859-1-converter", s)).toBe(all.toUpperCase());
    expect(text("windows-1252-converter", "80", { mode: "decode" })).toBe("\u20ac");
    expect(text("iso-8859-1-converter", "80", { mode: "decode" })).toBe("\u0080");
    expect(err("iso-8859-1-converter", "\u20ac")).toMatch(/cannot be written in ISO-8859-1/);
  });

  it("round-trips every byte of the single-byte charsets that browsers decode", () => {
    for (const id of ["windows-1252", "windows-1251", "koi8-r", "iso-8859-2", "iso-8859-15", "tis-620"]) {
      const cs = getCharset(id);
      const bad = new Set(cs.undefinedBytes ?? []);
      const bytes = Array.from({ length: 256 }, (_, i) => i).filter((i) => !bad.has(i));
      const dec = decodeBytes(cs, Uint8Array.from(bytes));
      expect(dec.invalidCount, id).toBe(0);
      expect(Array.from(encodeText(cs, dec.text).bytes), id).toEqual(bytes);
    }
  });

  it("handles unmappable characters with every policy", () => {
    const slug = "windows-1251-converter";
    expect(err(slug, "a\u20ac\u00e9")).toMatch(/\u20ac.*cannot be written in Windows-1251|U\+00E9/);
    expect(text(slug, "a\u00e9b", { onUnmappable: "replace" })).toBe("61 3F 62");
    expect(text(slug, "a\u00e9b", { onUnmappable: "replace", replacement: "_" })).toBe("61 5F 62");
    expect(text(slug, "a\u00e9b", { onUnmappable: "skip" })).toBe("61 62");
    expect(text(slug, "a\u00e9b", { onUnmappable: "numeric" })).toBe("61 26 23 32 33 33 3B 62");
    expect(meta(slug, "a\u00e9b", { onUnmappable: "skip" }).unmappableCharacters).toBe(1);
    const num = encodeText(getCharset("windows-1251"), "\u00e9", "numeric");
    expect(new TextDecoder().decode(num.bytes)).toBe("&#233;");
  });

  it("is strict about invalid input bytes and can be lenient", () => {
    expect(err("windows-1252-converter", "81", { mode: "decode" })).toMatch(/unassigned/);
    expect(text("windows-1252-converter", "81", { mode: "decode", strict: false })).toBe("\u0081");
    expect(err("shift-jis-converter", "93 fa 81", { mode: "decode" })).toMatch(/Invalid Shift_JIS at byte offset/);
    expect(text("shift-jis-converter", "93 fa ff", { mode: "decode", strict: false })).toContain("\uFFFD");
    expect(err("tis-620-converter", "80", { mode: "decode" })).toMatch(/unassigned/);
    expect(text("tis-620-converter", "80", { mode: "decode", strict: false })).toBe("\u20ac");
    expect(err("gbk-converter", "zz", { mode: "decode" })).toMatch(/hex|Invalid character/i);
  });

  it("GB18030 encodes every scalar through four-byte forms and GBK refuses them", () => {
    const gb = getCharset("gb18030");
    for (const cp of [0x80, 0x1780, 0xffff, 0x10000, 0x1f600, 0x10ffff]) {
      const bytes = encodeText(gb, String.fromCodePoint(cp)).bytes;
      expect(decodeBytes(gb, bytes).text, cp.toString(16)).toBe(String.fromCodePoint(cp));
    }
    expect(err("gbk-converter", "\u{1F600}")).toMatch(/cannot be written in GBK/);
    expect(text("gbk-converter", "\u20ac")).toBe("80");
  });
});

describe("converter, validator and detector", () => {
  it("converts between charsets in all combinations of text and bytes", () => {
    expect(text("character-encoding-converter", "\u65e5\u672c\u8a9e", { target: "shift_jis" })).toBe("93 FA 96 7B 8C EA");
    expect(text("character-encoding-converter", "93 fa 96 7b 8c ea", { source: "shift_jis", target: "utf-8" })).toBe(
      "E6 97 A5 E6 9C AC E8 AA 9E",
    );
    expect(text("character-encoding-converter", "93fa967b8cea", { source: "shift_jis", target: "text" })).toBe("\u65e5\u672c\u8a9e");
    expect(text("character-encoding-converter", "c6 fc", { source: "euc-jp", target: "shift_jis" })).toBe("93 FA");
    expect(text("character-encoding-converter", "caf\u00e9", { target: "utf-16le", outputFormat: "base64" })).toBe("YwBhAGYA6QA=");
    expect(text("character-encoding-converter", "x\u20acy", { target: "iso-8859-1", onUnmappable: "numeric", outputFormat: "hex" })).toBe(
      "78 26 23 38 33 36 34 3B 79",
    );
    expect(meta("character-encoding-converter", "x\u20acy", { target: "iso-8859-1", onUnmappable: "skip" }).unmappableCharacters).toBe(1);
    expect(err("character-encoding-converter", "ff", { source: "utf-8", target: "text" })).toMatch(/Invalid UTF-8/);
    expect(text("character-encoding-converter", "e9 ff", { source: "utf-8", target: "text", strictDecode: false })).toBe("\uFFFD\uFFFD");
  });

  it("validates with offsets", () => {
    expect(report("character-encoding-validator", "63 61 66 c3 a9").valid).toBe(true);
    const bad = report("character-encoding-validator", "63 61 66 e9", { charset: "utf-8" });
    expect(bad).toMatchObject({ valid: false, firstInvalidOffset: 3, firstInvalidOffsetHex: "0x3" });
    expect(bad.bytesAroundIt).toBe("63 61 66 E9");
    expect(report("character-encoding-validator", "93 fa 96", { charset: "shift_jis" })).toMatchObject({
      valid: false,
      firstInvalidOffset: 2,
    });
    expect(report("character-encoding-validator", "93 fa 41 b1", { charset: "shift_jis" }).valid).toBe(true);
    expect(report("character-encoding-validator", "81", { charset: "windows-1252" }).valid).toBe(false);
    expect(report("character-encoding-validator", "e9", { charset: "ascii" })).toMatchObject({ valid: false, firstInvalidOffset: 0 });
    expect(report("character-encoding-validator", "41 00", { charset: "utf-16le" }).valid).toBe(true);
    expect(report("character-encoding-validator", "41", { charset: "utf-16le" }).valid).toBe(false);
  });

  it("ranks real samples sensibly and says it is heuristic", () => {
    const best = (hex: string) => report("character-encoding-detector", hex).best;
    expect(best("63 61 66 c3 a9 20 c3 a9 c3 a8")).toBe("UTF-8");
    expect(best("41 42 43")).toBe("US-ASCII");
    expect(best("ef bb bf 41")).toBe("UTF-8");
    expect(best("ff fe 41 00")).toBe("UTF-16LE");
    expect(best("48 00 65 00 6c 00 6c 00 6f 00")).toBe("UTF-16LE");
    expect(best("00 48 00 65 00 6c 00 6c 00 6f")).toBe("UTF-16BE");
    expect(best("82 b1 82 f1 82 c9 82 bf 82 cd 81 41 90 a2 8a 45 81 42 82 b1 82 ea 82 cd 83 65 83 58 83 67 82 c5 82 b7 81 42")).toBe(
      "Shift_JIS",
    );
    expect(best("a4 b3 a4 f3 a4 cb a4 c1 a4 cf a1 a2 c0 a4 b3 a6 a1 a3 a4 b3 a4 ec a4 cf a5 c6 a5 b9 a5 c8 a4 c7 a4 b9 a1 a3")).toBe(
      "EUC-JP",
    );
    expect(
      best(
        "bc f2 cc e5 d6 d0 ce c4 b2 e2 ca d4 ce c4 b1 be a1 a3 ce d2 c3 c7 d5 fd d4 da b2 e2 ca d4 d7 d6 b7 fb b1 e0 c2 eb bc ec b2 e2 a1 a3",
      ),
    ).toBe("GBK");
    expect(best("cf f0 e8 e2 e5 f2 2c 20 FD F2 EE 20 F2 E5 F1 F2")).toBe("Windows-1251");
    expect(best("ca c7 d1 ca b4 d5 a4 d3 b9 b5 d5 c3 d1 ba")).toBe("TIS-620");
    expect(best("56 6f 69 6c e0 20 75 6e 20 e9 74 e9 20 74 72 e8 73 20 63 68 61 75 64")).toBe("Windows-1252");
    const r = report("character-encoding-detector", "82 b1 82 f1");
    expect(r.note).toMatch(/Heuristic/);
    expect(r.candidates.some((c: { status: string }) => c.status === "excluded")).toBe(true);
    for (const c of r.candidates) expect(c.confidence).toBeLessThan(1);
    expect(err("character-encoding-detector", "")).toMatch(/Enter some input/);
  });

  it("localizes the confidence guidance without changing the ranked candidates", () => {
    const input = "63 61 66 c3 a9";
    const english = report("character-encoding-detector", input);
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    try {
      const khmer = report("character-encoding-detector", input);
      expect(khmer).toMatchObject({ best: "UTF-8", candidates: english.candidates });
      expect(khmer.note).toContain("លទ្ធផលនេះជាការប៉ាន់ស្មាន");
      expect(khmer.note).toContain("មិនមែនជាប្រូបាប៊ីលីតេទេ");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("byte order marks", () => {
  const sigs: [string, string][] = [
    ["ef bb bf 41", "UTF-8"],
    ["fe ff 00 41", "UTF-16BE"],
    ["ff fe 41 00", "UTF-16LE"],
    ["ff fe 00 00 41 00 00 00", "UTF-32LE"],
    ["00 00 fe ff 00 00 00 41", "UTF-32BE"],
    ["2b 2f 76 38 41", "UTF-7"],
    ["f7 64 4c 41", "UTF-1"],
    ["dd 73 66 73 41", "UTF-EBCDIC"],
    ["84 31 95 33 41", "GB18030"],
    ["0e fe ff 41", "SCSU"],
    ["fb ee 28 41", "BOCU-1"],
  ];
  it("detects every signature and the none case", () => {
    for (const [hex, name] of sigs) expect(report("byte-order-mark-detector", hex).encoding, name).toBe(name);
    expect(report("byte-order-mark-detector", "41 42")).toMatchObject({ found: false, encoding: "none" });
    expect(report("byte-order-mark-detector", "ff fe 00 00 41").ambiguity).toMatch(/UTF-16LE/);
    expect(report("byte-order-mark-detector", "77u/QQ==", { inputFormat: "base64" }).encoding).toBe("UTF-8");
    expect(report("byte-order-mark-detector", "\u00EF\u00BB\u00BFhi", { inputFormat: "text" })).toMatchObject({
      found: true,
      leadingFeff: false,
    });
    expect(report("byte-order-mark-detector", "\uFFFEx", { inputFormat: "text" }).reversedBom).toBe(true);
  });

  it("removes BOMs from text and bytes", () => {
    expect(text("byte-order-mark-remover", "\uFEFFa\uFEFFb")).toBe("a\uFEFFb");
    expect(text("byte-order-mark-remover", "\uFEFFa\uFEFFb", { scope: "all" })).toBe("ab");
    expect(text("byte-order-mark-remover", "\u00EF\u00BB\u00BFhi")).toBe("hi");
    expect(text("byte-order-mark-remover", "\u00EF\u00BB\u00BFhi", { includeGarbled: false })).toBe("\u00EF\u00BB\u00BFhi");
    expect(text("byte-order-mark-remover", "ef bb bf 68 69", { inputFormat: "hex" })).toBe("68 69");
    expect(text("byte-order-mark-remover", "ef bb bf 68 ef bb bf 69", { inputFormat: "hex", scope: "all" })).toBe("68 69");
    const m = meta("byte-order-mark-remover", "ff fe 68 00", { inputFormat: "hex" });
    expect(m.warning).toMatch(/UTF-16LE byte order is no longer recorded/);
    expect(text("byte-order-mark-remover", "68 69", { inputFormat: "hex" })).toBe("68 69");
  });
});

describe("mojibake", () => {
  it("localizes the diagnosis and repair instructions for Khmer", () => {
    const input = "CafÃ©";
    expect(report("mojibake-detector", input)).toMatchObject({
      verdict: "very likely mojibake",
      suggestedFix: "encode as windows-1252, decode as UTF-8",
      repairedPreview: "Café",
    });
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    try {
      expect(report("mojibake-detector", input)).toMatchObject({
        verdict: "ទំនងខ្លាំងថាជាអត្ថបទខូចដោយសារការឌីកូដខុស",
        suggestedFix: "អ៊ិនកូដជា windows-1252 រួចឌីកូដជា UTF-8",
        repairedPreview: "Café",
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("detects the classic patterns", () => {
    expect(report("mojibake-detector", "caf\u00c3\u00a9").suspected).toBe(true);
    expect(report("mojibake-detector", "It\u00e2\u20ac\u2122s").patterns[0].pattern).toMatch(/UTF-8 bytes shown as Latin-1/);
    expect(
      report("mojibake-detector", "\u0420\u045f\u0421\u0402\u0420\u0451\u0420\u0406\u0420\u00b5\u0421\u201a").patterns[0].pattern,
    ).toMatch(/Windows-1251/);
    expect(report("mojibake-detector", "\u00cf\u00f0\u00e8\u00e2\u00e5\u00f2").suggestedFix).toMatch(/Windows-1251/);
    expect(report("mojibake-detector", "plain text, caf\u00e9, \u65e5\u672c\u8a9e").suspected).toBe(false);
    expect(report("mojibake-detector", "a\uFFFDb").patterns[0].pattern).toMatch(/Replacement/);
  });

  it("repairs, including double encoding and Khmer, and reports each pass", () => {
    expect(text("mojibake-repair-tool", "caf\u00c3\u00a9")).toBe("caf\u00e9");
    const dbl = "\u00c3\u00a2\u00e2\u201a\u00ac\u00e2\u201e\u00a2";
    expect(text("mojibake-repair-tool", dbl)).toBe("\u2019");
    expect(meta("mojibake-repair-tool", dbl).passes).toBe(2);
    expect(text("mojibake-repair-tool", dbl, { maxPasses: 1 })).toBe("\u00e2\u20ac\u2122");
    const khmer = "\u1780\u1798\u17d2\u1796\u17bb\u1787\u17b6";
    const garbled = new TextDecoder("windows-1252").decode(new TextEncoder().encode(khmer));
    expect(text("mojibake-repair-tool", garbled)).toBe(khmer);
    const ru = new TextDecoder("windows-1251").decode(new TextEncoder().encode("\u041f\u0440\u0438\u0432\u0435\u0442"));
    expect(text("mojibake-repair-tool", ru, { assumed: "windows-1251" })).toBe("\u041f\u0440\u0438\u0432\u0435\u0442");
    const cp1251 = new TextDecoder("iso-8859-1").decode(Uint8Array.of(0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2));
    expect(text("mojibake-repair-tool", cp1251, { actual: "windows-1251", assumed: "iso-8859-1" })).toBe(
      "\u041f\u0440\u0438\u0432\u0435\u0442",
    );
  });

  it("repairs only the damaged part when asked and refuses unsafe repairs", () => {
    expect(text("mojibake-repair-tool", "caf\u00e9 and caf\u00c3\u00a9")).toBe("caf\u00e9 and caf\u00e9");
    expect(err("mojibake-repair-tool", "caf\u00e9 and caf\u00c3\u00a9", { partial: false })).toMatch(/No safe repair/);
    expect(err("mojibake-repair-tool", "caf\u00e9")).toMatch(/No safe repair/);
    expect(err("mojibake-repair-tool", "plain ascii")).toMatch(/plain ASCII/);
    expect(err("mojibake-repair-tool", "\u65e5\u672c\u8a9e")).toMatch(/No safe repair/);
    expect(err("mojibake-repair-tool", "caf\u00e9", { actual: "windows-1251", assumed: "windows-1252" })).toMatch(/No safe repair/);
  });
});

describe("hostile input", () => {
  const WEIRD = [
    "",
    "\u0000",
    "\uD800",
    "\uDC00x",
    "\u{1F600}".repeat(500),
    "\\u12 \\",
    "%%",
    "\uFEFF\uFFFD\u200B",
    "a".repeat(5000),
    "\u0301\u0301",
    "00 11 zz",
    "\u{10FFFF}",
  ];

  it("never throws anything but a friendly bilingual ClientToolError", () => {
    for (const t of GROUP) {
      const tool = UNICODE_TOOLS[t.slug];
      const modes = tool.options.find((o) => o.name === "mode")?.options?.map((o) => o.value) ?? [undefined];
      for (const mode of modes) {
        for (const w of WEIRD) {
          try {
            const out = tool.run({ text: w, options: { input: w, ...(mode ? { mode } : {}) } }) as unknown;
            expect(JSON.stringify(out instanceof TextOut ? out.meta : out) ?? "").not.toMatch(/NaN|Infinity/);
          } catch (e) {
            expect(e, `${t.slug} ${JSON.stringify(w.slice(0, 8))}`).toBeInstanceOf(ClientToolError);
            expect((e as Error).message).not.toMatch(/undefined|\{[a-z]+\}/);
          }
        }
      }
    }
  });

  it("enforces size limits with a friendly error", () => {
    const big = "a".repeat(2_000_001);
    expect(err("utf-8-encoder-decoder", big)).toMatch(/safe limit/);
    expect(err("unicode-character-counter", big)).toMatch(/safe limit/);
    expect(err("character-encoding-validator", "41 ".repeat(700_000))).toMatch(/safe limit/);
  });

  it("keeps unescape output bounded and rejects NUL-ish tricks without crashing", () => {
    expect(text("unicode-escape-unescape", "\\u0000\\0", { mode: "decode" })).toBe("\u0000\u0000");
    expect(() => unescapeUnicode("\\u{FFFFFFFFFF}", "es6", { strict: true, allowLone: false })).toThrow(/expected/);
  });
});
