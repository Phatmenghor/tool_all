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
