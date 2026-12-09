import { PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { markdownToPdf } from "@/tools/pdf/convert-extra-engines";
import { textToPdf } from "@/tools/pdf/extract-convert-engines";
import { MIGRATED_PDF_TOOLS } from "@/tools/pdf/catalog";
import { PAGE_SIZE_OPTIONS, isPaperKey, paperSize } from "@/tools/pdf/pdf-shared";

const sizeOf = async (b: Blob) => (await PDFDocument.load(new Uint8Array(await b.arrayBuffer()))).getPage(0).getSize();

describe("shared page sizes", () => {
  it("knows every listed size, any case, and turns them for landscape", () => {
    const distinct = new Set(PAGE_SIZE_OPTIONS.map((o) => paperSize(o.value).join("x")));
    expect(distinct.size).toBe(PAGE_SIZE_OPTIONS.length);  // every listed size is its own real size, none falls back to A4
    expect(paperSize("tabloid")).toEqual([792, 1224]);
    expect(paperSize("A3", "landscape")).toEqual([1190.55, 841.89]);
    expect(paperSize("nope")).toEqual([595.28, 841.89]);
    expect(isPaperKey("halfletter")).toBe(true);
    expect(isPaperKey("poster")).toBe(false);
  });

  it("markdown and text engines honour size + orientation", async () => {
    const md = await markdownToPdf({ name: "a.md", content: "# Hi" }, { pageSize: "A3", orientation: "landscape", fontSize: 11 });
    expect(await sizeOf(md.blob)).toMatchObject({ width: 1190.55, height: 841.89 });
    const txt = await textToPdf({ name: "a.txt", content: "hello" }, { pageSize: "A5", fontSize: 11 });
    expect(await sizeOf(txt.blob)).toMatchObject({ width: 419.53, height: 595.28 });
  });
});

describe("paste + files", () => {
  it("text-to-pdf converts the uploaded files and the pasted text", async () => {
    const out = await MIGRATED_PDF_TOOLS["text-to-pdf"].runBatch({
      items: [{ file: new File(["from a file"], "a.txt", { type: "text/plain" }) }],
      values: { pageSize: "A4" },
      pastedText: "from the paste box",
    });
    expect(out.map((o) => o.outputName)).toEqual(["a.pdf", "pasted-text.pdf"]);
  });

  it("still errors when there is nothing to convert", async () => {
    await expect(MIGRATED_PDF_TOOLS["markdown-to-pdf"].runBatch({ items: [], values: {}, pastedText: "   " })).rejects.toThrow(/paste Markdown/);
  });
});

describe("image tools share the same page options", () => {
  it("svg-to-pdf offers the same options as tiff-to-pdf", () => {
    const keys = (slug: string) => MIGRATED_PDF_TOOLS[slug].options.map((o) => o.key);
    expect(keys("svg-to-pdf")).toEqual(keys("tiff-to-pdf"));
    expect(MIGRATED_PDF_TOOLS["svg-to-pdf"].options.find((o) => o.key === "orientation")?.default).toBe("auto");
  });

  it("auto orientation follows each picture's shape", async () => {
    const { orientationFor } = await import("@/tools/pdf/pdf-shared");
    expect(orientationFor("auto", 800, 400)).toBe("landscape");
    expect(orientationFor("auto", 400, 800)).toBe("portrait");
    expect(orientationFor("portrait", 800, 400)).toBe("portrait");
  });
});
