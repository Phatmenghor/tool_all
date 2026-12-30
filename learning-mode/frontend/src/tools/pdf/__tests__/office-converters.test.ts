import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MIGRATED_PDF_TOOLS } from "../operations";
import { formatNumberValue } from "@/tools/office/office-preview";
import { PDFDocument } from "@cantoo/pdf-lib";
import JSZip from "jszip";
import { excelToPdf, pptxToPdf, wordToPdf } from "../office-to-pdf";
import { joinLines, pdfToWord } from "../pdf-to-word";

const dir = path.resolve(__dirname, "../../../../../testing/pdfs");
const read = (n: string) => new File([fs.readFileSync(path.join(dir, n))], n);

describe("Office converters in the browser", () => {
  it("registers word, excel and powerpoint to pdf as browser tools", () => {
    expect(MIGRATED_PDF_TOOLS["powerpoint-to-pdf"]).toBeTruthy();
    expect(MIGRATED_PDF_TOOLS["word-to-pdf"]).toBeTruthy();
    expect(MIGRATED_PDF_TOOLS["excel-to-pdf"]).toBeTruthy();
  });

  it("formats numbers like Excel", () => {
    expect(formatNumberValue(7180.14, "#,##0.00")).toBe("7,180.14");
    expect(formatNumberValue(0.256, "0.0%")).toBe("25.6%");
    expect(formatNumberValue(1234.5, "$#,##0.00")).toBe("$1,234.50");
    expect(formatNumberValue(5, "General")).toBe("5");
  });

  it("rejects a file that is not a .pptx", async () => {
    await expect(pptxToPdf(new File([new Uint8Array([1, 2, 3])], "x.pptx"), "x.pptx")).rejects.toThrow(/PowerPoint/);
  });

  it("rejects a non-zip Excel file", async () => {
    await expect(excelToPdf(new File([new Uint8Array([1, 2, 3])], "x.xlsx"), "x.xlsx")).rejects.toThrow(/Excel/);
  });

  it("converts the sample Excel file to a PDF", async () => {
    const f = read("excel-to-pdf.xlsx");
    const out = await excelToPdf(f, f.name);
    expect((await PDFDocument.load(await out.blob.arrayBuffer())).getPageCount()).toBeGreaterThanOrEqual(1);
  }, 30000);

  it("turns the sample PDF into a valid .docx with its text", async () => {
    const f = read("pdf-to-word.pdf");
    const out = await pdfToWord(f, f.name);
    expect(out.filename).toBe("pdf-to-word.docx");
    const zip = await JSZip.loadAsync(await out.blob.arrayBuffer());
    const xml = await zip.files["word/document.xml"].async("string");
    expect(xml).toContain("<w:t");
    expect(out.paragraphs).toBeGreaterThan(0);
  });

  it("joins wrapped lines into paragraphs and keeps headings apart", () => {
    const r = joinLines(["Heading", "This is a sentence that", "continues here.", "Next one."], new Set(["Heading"]));
    expect(r).toEqual([
      { text: "Heading", heading: true },
      { text: "This is a sentence that continues here.", heading: false },
      { text: "Next one.", heading: false },
    ]);
  });

  it("rejects files of the wrong type", async () => {
    await expect(wordToPdf(new File([new Uint8Array([1, 2])], "x.docx"), "x.docx")).rejects.toBeTruthy();
  });
});
