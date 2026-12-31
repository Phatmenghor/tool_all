import { describe, expect, it } from "vitest";
import { formatClock, hasToolAssist, parseClock } from "@/components/tools/tool-assist";

describe("tool assist helpers", () => {
  it("formats and parses clock values", () => {
    expect(formatClock(75.4)).toBe("1:15");
    expect(formatClock(3725)).toBe("1:02:05");
    expect(parseClock("1:15")).toBe(75);
    expect(parseClock("0:01:15")).toBe(75);
    expect(parseClock("45")).toBe(45);
    expect(parseClock("")).toBeNaN();
    expect(parseClock("abc")).toBeNaN();
  });
  it("covers the trim and crop tools", () => {
    for (const s of [
      "video-trimmer-cutter",
      "audio-trimmer-cutter",
      "audio-ringtone-maker",
      "video-to-gif-converter",
      "crop-image",
      "resize-image",
      "image-editor",
      "watermark-image",
    ])
      expect(hasToolAssist(s)).toBe(true);
    expect(hasToolAssist("merge-pdf")).toBe(false);
  });
});

import { detectDelimiter, parseCsvPreview } from "@/components/tools/tool-assist";
describe("csv preview", () => {
  it("parses quotes and detects the delimiter", () => {
    expect(parseCsvPreview('a,b\n"x, y","he said ""hi"""\r\n1,2', ",")).toEqual([
      ["a", "b"],
      ["x, y", 'he said "hi"'],
      ["1", "2"],
    ]);
    expect(detectDelimiter("a;b;c\n1;2;3")).toBe(";");
    expect(detectDelimiter("name\tage")).toBe("\t");
    expect(hasToolAssist("sort-csv-rows")).toBe(true);
  });
});
