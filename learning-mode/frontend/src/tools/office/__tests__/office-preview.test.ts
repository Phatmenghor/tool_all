/**
 * The upload preview reads Word / PowerPoint / Excel content in the browser. These tests run the real readers on
 * the repo's sample Office files and on small hand-built files that exercise slide order, pictures, headings,
 * formatting and tables.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";

import { isPreviewableFile } from "@/components/tools/file-preview-modal";
import { readDocxHtml, readPptxSlides, readXlsxSheets } from "@/tools/office/office-preview";

const fixture = (name: string) => new Blob([readFileSync(resolve(process.cwd(), "../testing/pdfs", name))]);

// 1×1 transparent PNG
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="), (c) =>
  c.charCodeAt(0),
);

const rel = (id: string, target: string, type = "image") =>
  `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`;
const rels = (...items: string[]) =>
  `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.join("")}</Relationships>`;

async function zipBlob(files: Record<string, string | Uint8Array>): Promise<Blob> {
  const zip = new JSZip();
  for (const [name, data] of Object.entries(files)) zip.file(name, data);
  return new Blob([(await zip.generateAsync({ type: "uint8array" })) as BlobPart]);
}

describe("isPreviewableFile", () => {
  it("lets every named file open the preview", () => {
    for (const n of ["deck.pptx", "a.docx", "b.xlsx", "clip.mp4", "song.mp3", "app.exe", "photo.heic", "x.ts"])
      expect(isPreviewableFile(n)).toBe(true);
    expect(isPreviewableFile("")).toBe(false);
    expect(isPreviewableFile(null)).toBe(false);
  });
});

describe("PowerPoint preview", () => {
  it("reads the sample deck", async () => {
    const slides = await readPptxSlides(fixture("powerpoint-to-pdf.pptx"));
    expect(slides.length).toBeGreaterThan(0);
    expect(slides[0].lines.join(" ")).toContain("PowerPoint to PDF Sample");
  });

  it("follows presentation order and extracts each slide's pictures once", async () => {
    const slide = (text: string, embeds: string[]) =>
      `<p:sld xmlns:a="a" xmlns:p="p" xmlns:r="r"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>${text}</a:t></a:r></a:p><a:p><a:r><a:t>Tom &amp; Jerry</a:t></a:r></a:p></p:txBody></p:sp>${embeds
        .map((e) => `<p:pic><p:blipFill><a:blip r:embed="${e}"/></p:blipFill></p:pic>`)
        .join("")}</p:spTree></p:cSld></p:sld>`;
    const deck = await zipBlob({
      // slide2.xml is shown first: order comes from presentation.xml, not the file number
      "ppt/presentation.xml": `<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId id="256" r:id="rId8"/><p:sldId id="257" r:id="rId7"/></p:sldIdLst></p:presentation>`,
      "ppt/_rels/presentation.xml.rels": rels(rel("rId7", "slides/slide1.xml", "slide"), rel("rId8", "slides/slide2.xml", "slide")),
      "ppt/slides/slide1.xml": slide("Second", ["rId2", "rId2", "rId3"]),
      "ppt/slides/_rels/slide1.xml.rels": rels(rel("rId2", "../media/image1.png"), rel("rId3", "../media/image2.emf")),
      "ppt/slides/slide2.xml": slide("First", []),
      "ppt/media/image1.png": PNG,
      "ppt/media/image2.emf": new Uint8Array([1, 2, 3]),
    });
    const slides = await readPptxSlides(deck);
    expect(slides.map((s) => s.lines[0])).toEqual(["First", "Second"]);
    expect(slides[1].lines[1]).toBe("Tom & Jerry");
    expect(slides[0].images).toHaveLength(0);
    // the PNG once (duplicate reference dropped), the EMF skipped because browsers cannot draw it
    expect(slides[1].images).toHaveLength(1);
    expect(slides[1].images[0].type).toBe("image/png");
  });
});

describe("Word preview", () => {
  it("reads the sample document", async () => {
    const { html, text } = await readDocxHtml(fixture("word-to-pdf.docx"));
    expect(text).toContain("Word to PDF Sample");
    expect(html).toContain("Generated DOCX document for PDF conversion verification.");
  });

  it("keeps headings, formatting, lists, tables and pictures, and escapes text", async () => {
    const body = [
      `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Report</w:t></w:r></w:p>`,
      `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Bold</w:t></w:r><w:r><w:rPr><w:i w:val="0"/></w:rPr><w:t xml:space="preserve"> plain &lt;tag&gt;</w:t></w:r></w:p>`,
      `<w:p/>`,
      `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t>One</w:t></w:r></w:p>`,
      `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t>Two</w:t></w:r></w:p>`,
      `<w:tbl><w:tr><w:tc><w:p><w:r><w:t>A1</w:t></w:r></w:p></w:tc><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:t>B1</w:t></w:r></w:p></w:tc></w:tr></w:tbl>`,
      `<w:p><w:r><w:drawing><a:blip r:embed="rId5"/></w:drawing></w:r></w:p>`,
    ].join("");
    const docx = await zipBlob({
      "word/document.xml": `<w:document xmlns:w="w" xmlns:a="a" xmlns:r="r"><w:body>${body}</w:body></w:document>`,
      "word/_rels/document.xml.rels": rels(rel("rId5", "media/image1.png")),
      "word/media/image1.png": PNG,
    });
    const { html, text } = await readDocxHtml(docx);
    expect(html).toContain("<h1>Report</h1>");
    expect(html).toContain("<strong>Bold</strong>");
    expect(html).toContain(" plain &lt;tag&gt;");
    expect(html).not.toContain("<em>");
    expect(html).toContain("<ul><li>One</li>\n<li>Two</li></ul>");
    expect(html).toContain('<td>A1</td><td colspan="2">B1</td>');
    expect(html).toMatch(/<img src="data:image\/png;base64,[A-Za-z0-9+/=]+" alt="">/);
    // table text is not repeated as loose paragraphs
    expect(html.match(/A1/g)).toHaveLength(1);
    expect(text).toContain("Report");
  });
});

describe("Excel preview", () => {
  it("reads the sample workbook", async () => {
    const sheets = await readXlsxSheets(fixture("excel-to-pdf.xlsx"));
    expect(sheets.length).toBeGreaterThan(0);
    expect(sheets[0].rows.length).toBeGreaterThan(0);
    expect(sheets[0].rows.flat().join(" ").trim()).not.toBe("");
  });
});

describe("Excel preview keeps the look of the sheet", () => {
  it("reads styles, column widths, merged cells and every sheet", async () => {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Sales");
    ws.getCell("A1").value = "Quarterly report";
    ws.mergeCells("A1:C1");
    ws.getCell("A1").font = { bold: true, color: { argb: "FF1F4E79" } };
    ws.getCell("A1").alignment = { horizontal: "center" };
    ws.getCell("A2").value = "Region";
    ws.getCell("A2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFF00" } };
    ws.getCell("B2").value = 1234567;
    ws.getCell("C2").value = { formula: "B2*2", result: 2469134 };
    ws.getColumn(1).width = 30;
    ws.getColumn(2).width = 3; // too narrow for the number: must still grow to fit it
    wb.addWorksheet("Empty");
    const buf = await wb.xlsx.writeBuffer();

    const [sales, empty] = await readXlsxSheets(new Blob([buf as BlobPart]));
    expect(sales.name).toBe("Sales");
    expect(empty.name).toBe("Empty");
    expect(empty.cells).toHaveLength(0);

    const title = sales.cells[0][0];
    expect(title).toMatchObject({ text: "Quarterly report", bold: true, color: "#1f4e79", align: "center" });
    expect(sales.merges).toEqual([{ row: 0, col: 0, rowSpan: 1, colSpan: 3 }]);
    expect(sales.cells[1][0].bg).toBe("#ffff00");
    expect(sales.cells[1][1]).toMatchObject({ text: "1234567", numeric: true });
    expect(sales.cells[1][2]).toMatchObject({ text: "2469134", numeric: true });
    expect(sales.colWidths[0]).toBe(Math.round(30 * 7 + 5));
    expect(sales.colWidths[1]).toBeGreaterThanOrEqual(7 * 7.5);
    expect(sales.rows[1]).toEqual(["Region", "1234567", "2469134"]);
  });
});
