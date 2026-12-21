import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PDF_FONT_FACES } from "../pdf-font-manifest";
import { loadFontsFor, needsUnicode, wrapMeasured } from "../unicode-text";
import { textToPdf } from "../extract-convert-engines";
import { addWatermarkToPdf } from "../annotate-engines";
import { PDFDocument } from "@cantoo/pdf-lib";

describe("text in any language", () => {
  it("tells Latin from other scripts", () => {
    expect(needsUnicode("Hello café")).toBe(false);
    expect(needsUnicode("សួស្តី")).toBe(true);
    expect(needsUnicode("Hello 你好")).toBe(true);
  });

  it("wraps long text without spaces between letters", () => {
    const lines = wrapMeasured("ក".repeat(50), 100, (s) => s.length * 10);
    expect(lines.length).toBeGreaterThan(3);
    expect(lines.every((l) => l.length <= 10)).toBe(true);
  });

  it("wraps normal text at spaces", () => {
    expect(wrapMeasured("aaa bbb ccc", 70, (s) => s.length * 10)).toEqual(["aaa bbb", "ccc"]);
  });

  it("makes a PDF from Khmer and English text without failing", async () => {
    const out = await textToPdf({ name: "k.txt", content: "Hello world\nសួស្តី ពិភពលោក\nMixed សួស្តី English" }, { pageSize: "A4", fontSize: 12 });
    expect((await PDFDocument.load(await out.blob.arrayBuffer())).getPageCount()).toBe(1);
  });

  it("stamps a Khmer watermark without failing", async () => {
    const base = await PDFDocument.create();
    base.addPage([300, 300]);
    const file = new File([await base.save()], "a.pdf", { type: "application/pdf" });
    const out = await addWatermarkToPdf(file, { text: "សម្ងាត់", fontSize: 40, opacity: 0.3, colorHex: "#cc0000" } as never);
    expect(out.pageCount).toBe(1);
  });

  it("ships a font file for every script it lists", () => {
    const dir = path.resolve(__dirname, "../../../../public/fonts/pdf");
    for (const f of PDF_FONT_FACES) expect(fs.existsSync(path.join(dir, f.file)), f.file).toBe(true);
    const families = new Set(PDF_FONT_FACES.map((f) => f.family));
    for (const need of ["SP Khmer", "SP Thai", "SP Arabic", "SP Devanagari", "SP Hebrew", "SP Sans"]) expect(families.has(need)).toBe(true);
  });

  it("loading fonts is harmless where fonts cannot be loaded", async () => {
    await expect(loadFontsFor("សួស្តី Привет")).resolves.toBeUndefined();
  });
});
