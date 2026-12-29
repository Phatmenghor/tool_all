import { afterEach, describe, expect, it, vi } from "vitest";
import { unicodeDetectTools } from "../tools/unicode-detect";

describe("Khmer Unicode detector guidance", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("localizes the replacement explanation and each run-length diagnosis", () => {
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    const tool = unicodeDetectTools["unicode-replacement-character-detector"];
    const text = "a\uFFFDb\uFFFD\uFFFDc\uFFFD\uFFFD\uFFFD";

    expect(tool.run({ text, options: { input: text } })).toMatchObject({
      replacementCharacters: 6,
      explanation: expect.stringContaining("បៃដើមត្រូវបានជំនួស"),
      findings: [
        expect.objectContaining({ run: 1, likelyCause: expect.stringContaining("បៃមិនត្រឹមត្រូវមួយ") }),
        expect.objectContaining({ run: 2, likelyCause: expect.stringContaining("តួអក្សរពីរបៃ") }),
        expect.objectContaining({ run: 3, likelyCause: expect.stringContaining("បៃមិនត្រឹមត្រូវជាប់គ្នាច្រើន") }),
      ],
    });
    expect(tool.run({ text: "abc", options: { input: "abc" } })).toMatchObject({
      found: false,
      explanation: "រកមិនឃើញ U+FFFD ទេ។",
    });
  });

  it("localizes the warning when bidirectional controls are present", () => {
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    const tool = unicodeDetectTools["unicode-invisible-character-detector"];
    const text = "a\u202Eb";

    expect(tool.run({ text, options: { input: text } })).toMatchObject({
      bidiWarning: expect.stringContaining("តួបញ្ជាទិសដៅអាចធ្វើឱ្យកូដប្រភព"),
    });
  });
});

describe("Khmer Zstandard frame summary", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("labels the frame summary in Khmer and keeps English unchanged", async () => {
    const { ENCODING_TOOLS } = await import("../index");
    const tool = ENCODING_TOOLS["zstandard-compressor-decompressor"];
    const outs: string[] = [];
    for (const sample of tool.samples) {
      const opts = { ...(sample.options ?? {}), input: sample.input ?? "" };
      const r = (await tool.run({ text: sample.input ?? "", options: opts })) as { text?: string };
      outs.push(r.text ?? "");
    }
    const { VEC } = await import("../tools/compress-vectors");
    const inspect = { text: VEC.zstdCheck, options: { input: VEC.zstdCheck } };
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    const km = ((await tool.run(inspect)) as { text?: string }).text ?? "";
    expect(km).toContain("ស៊ុម Zstandard");
    expect(km).not.toContain("Zstandard frame(s)");
    vi.stubGlobal("document", { documentElement: { lang: "en" } });
    expect(((await tool.run(inspect)) as { text?: string }).text ?? "").toContain("Zstandard frame(s): ");
    expect(outs.length).toBe(2);
  });
});
