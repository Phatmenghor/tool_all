import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import {
  decodeTiffFrames,
  markdownToPdf,
  pdfToDocxResult,
  pdfToHtmlResult,
  pdfToPptxResult,
  pdfToXlsxResult,
  tiffToPdf,
} from "@/tools/pdf/convert-extra-engines";
import { encodePng } from "@/tools/pdf/extract-images-engine";

const FIX = path.resolve(__dirname, "../../../../../testing/pdfs");
const file = (n: string, type = "") => new File([fs.readFileSync(path.join(FIX, n))], n, { type });
const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
const ascii = (u: Uint8Array, n: number) => String.fromCharCode(...u.subarray(0, n));

describe("tiff-to-pdf (client)", () => {
  it("decodes the real TIFF fixture and builds a valid PDF", async () => {
    const f = file("tiff-to-pdf.tiff", "image/tiff");
    const frames = await decodeTiffFrames(f);
    expect(frames.length).toBeGreaterThanOrEqual(1);
    expect(frames[0].width).toBeGreaterThan(0);
    const [out] = await tiffToPdf([f], { pageSize: "A4", margin: 16, combine: true });
    const u = await bytesOf(out.blob);
    expect(ascii(u, 5)).toBe("%PDF-");
    expect(out.filename).toBe("tiff-to-pdf.pdf");
    expect((await PDFDocument.load(u)).getPageCount()).toBe(frames.length);
  });
  it("rejects a non-TIFF file with a clear message", async () => {
    await expect(decodeTiffFrames(new File(["nope"], "x.tiff"))).rejects.toThrow(/TIFF/);
  });
});

describe("markdown-to-pdf (client)", () => {
  it("renders the real Markdown fixture into a multi-element PDF", async () => {
    const content = fs.readFileSync(path.join(FIX, "markdown-to-pdf.md"), "utf8");
    const out = await markdownToPdf({ name: "markdown-to-pdf.md", content }, { pageSize: "A4", fontSize: 11 });
    const u = await bytesOf(out.blob);
    expect(ascii(u, 5)).toBe("%PDF-");
    expect(out.pageCount).toBeGreaterThanOrEqual(1);
  });
  it("handles headings, lists, code, tables and long text across pages", async () => {
    const md =
      "# T\n\n" +
      "para **bold** _it_ `code` [l](http://x.y)\n\n".repeat(80) +
      "- a\n- b\n  - c\n\n1. one\n2. two\n\n```\ncode block\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n> quote\n\n---\n";
    const out = await markdownToPdf({ name: "long.md", content: md }, { pageSize: "Letter", fontSize: 11 });
    expect(out.pageCount).toBeGreaterThan(1);
  });
});

describe("pdf-to-html (client)", () => {
  it("produces a standalone, escaped HTML document with the page text", async () => {
    const r = await pdfToHtmlResult(file("pdf-to-html.pdf", "application/pdf"), {});
    expect(r.html.startsWith("<!doctype html>")).toBe(true);
    expect(r.html).toContain("<title>pdf-to-html</title>");
    expect(r.html).toMatch(/<section id="page-1"/);
    expect(r.html).not.toMatch(/<script/i);
    expect(r.pageCount).toBeGreaterThan(0);
  });
  it("inlines the embedded pictures of an image PDF as data URIs", async () => {
    const r = await pdfToHtmlResult(file("extract-pdf-images.pdf", "application/pdf"), {});
    expect(r.images).toBe(3);
    expect(r.html).toContain("data:image/jpeg;base64,");
    expect(r.html).toContain("data:image/png;base64,");
  });
});

describe("pdf-to-excel (client)", () => {
  it("writes a real .xlsx whose package contains workbook + sheet XML", async () => {
    const r = await pdfToXlsxResult(file("pdf-to-excel.pdf", "application/pdf"), {});
    expect(r.filename).toBe("pdf-to-excel.xlsx");
    const zip = await JSZip.loadAsync(await bytesOf(r.blob));
    expect(Object.keys(zip.files)).toEqual(expect.arrayContaining(["xl/workbook.xml", "xl/worksheets/sheet1.xml", "[Content_Types].xml"]));
    expect(r.sheets).toBeGreaterThan(0);
    const sheet = await zip.file("xl/worksheets/sheet1.xml")!.async("string");
    expect(sheet).toContain("<sheetData>");
    // header row: frozen, with a filter over the table; sheets named by page and table
    expect(sheet).toContain('ySplit="1"');
    expect(sheet).toMatch(/<autoFilter ref="A1:[A-Z]+\d+"/);
    const styles = await zip.file("xl/styles.xml")!.async("string");
    expect(styles).toContain("FF1F4E79");
    const workbook = await zip.file("xl/workbook.xml")!.async("string");
    expect(workbook).toMatch(/name="Page \d+ - Table \d+"/);
  }, 30_000);
});

describe("pdf-to-powerpoint (client)", () => {
  it("writes a real .pptx with one slide per page (renderer injected: canvas is browser-only)", async () => {
    const png = await encodePng({ width: 4, height: 6, colorType: 2, bitDepth: 8, data: new Uint8Array(4 * 6 * 3).fill(200) });
    const render = async () =>
      [1, 2, 3].map((n) => ({
        pageNumber: n,
        filename: `p${n}.png`,
        blob: new Blob([png as BlobPart], { type: "image/png" }),
        width: 1240,
        height: 1754,
      }));
    const r = await pdfToPptxResult(file("pdf-to-powerpoint.pdf", "application/pdf"), { render, dpi: 150 });
    expect(r.slides).toBe(3);
    const zip = await JSZip.loadAsync(await bytesOf(r.blob));
    const names = Object.keys(zip.files);
    expect(names).toEqual(expect.arrayContaining(["ppt/presentation.xml", "ppt/slides/slide1.xml", "ppt/slides/slide3.xml"]));
    expect(names.some((n) => n.startsWith("ppt/media/"))).toBe(true);
  });
});

describe("pdf-to-word (client)", () => {
  it("writes a valid .docx package containing extracted text and XML parts", async () => {
    const r = await pdfToDocxResult(file("pdf-to-word.pdf", "application/pdf"), {});
    expect(r.filename).toBe("pdf-to-word.docx");
    expect(r.pages).toBeGreaterThan(0);
    const zip = await JSZip.loadAsync(await bytesOf(r.blob));
    const names = Object.keys(zip.files);
    expect(names).toEqual(
      expect.arrayContaining([
        "[Content_Types].xml",
        "_rels/.rels",
        "word/document.xml",
        "word/styles.xml",
        "word/_rels/document.xml.rels",
      ]),
    );
    const docXml = await zip.file("word/document.xml")!.async("string");
    expect(docXml).toContain("<w:document");
    expect(docXml).toContain("<w:t");
  });
});
