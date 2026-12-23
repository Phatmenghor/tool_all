import { describe, expect, it } from "vitest";
import { MIGRATED_PDF_TOOLS } from "@/tools/pdf/operations";
import { PAGE_SIZE_OPTIONS, isPaperKey, orientationFor, paperSize } from "@/tools/pdf/pdf-shared";

describe("shared page sizes", () => {
  it("knows every listed size, any case, and turns them for landscape", () => {
    const distinct = new Set(PAGE_SIZE_OPTIONS.map((o) => paperSize(o.value).join("x")));
    expect(distinct.size).toBe(PAGE_SIZE_OPTIONS.length);
    expect(paperSize("tabloid")).toEqual([792, 1224]);
    expect(paperSize("A3", "landscape")).toEqual([1190.55, 841.89]);
    expect(paperSize("nope")).toEqual([595.28, 841.89]);
    expect(isPaperKey("halfletter")).toBe(true);
    expect(isPaperKey("poster")).toBe(false);
  });
});

describe("image tools share the same page options", () => {
  it("jpg-to-pdf offers the same options as png-to-pdf", () => {
    const keys = (slug: string) => MIGRATED_PDF_TOOLS[slug].options.map((o) => o.key);
    expect(keys("jpg-to-pdf")).toEqual(keys("png-to-pdf"));
    expect(MIGRATED_PDF_TOOLS["jpg-to-pdf"].options.find((o) => o.key === "orientation")?.default).toBe("auto");
  });

  it("auto orientation follows each picture's shape", () => {
    expect(orientationFor("auto", 800, 400)).toBe("landscape");
    expect(orientationFor("auto", 400, 800)).toBe("portrait");
    expect(orientationFor("portrait", 800, 400)).toBe("portrait");
  });
});
