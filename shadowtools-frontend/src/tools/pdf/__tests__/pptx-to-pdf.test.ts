import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "@cantoo/pdf-lib";
import JSZip from "jszip";
import { pptxToPdf } from "../pptx-to-pdf";

const SAMPLE = path.resolve(__dirname, "../../../../../test-pdfs/powerpoint-to-pdf.pptx");

describe("PowerPoint to PDF in the browser", () => {
  it("converts the sample deck, one page per slide at the slide size", async () => {
    const bytes = fs.readFileSync(SAMPLE);
    const file = new File([bytes], "deck.pptx");
    const out = await pptxToPdf(file, file.name);
    const pdf = await PDFDocument.load(await out.blob.arrayBuffer());
    const slides = Object.keys((await JSZip.loadAsync(bytes)).files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).length;
    expect(out.filename).toBe("deck.pdf");
    expect(pdf.getPageCount()).toBe(slides);
    expect(pdf.getPage(0).getWidth()).toBeGreaterThan(300);
  });

  it("rejects a file that is not a pptx", async () => {
    await expect(pptxToPdf(new File([new Uint8Array([1, 2, 3])], "x.pptx"), "x.pptx")).rejects.toBeTruthy();
  });

  it("draws text from a hand-built slide", async () => {
    const zip = new JSZip();
    zip.file("ppt/presentation.xml", `<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/></p:presentation>`);
    zip.file("ppt/_rels/presentation.xml.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="slides/slide1.xml"/></Relationships>`);
    zip.file("ppt/slides/slide1.xml", `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:cNvPr id="1" name="t"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="4572000" cy="914400"/></a:xfrm><a:prstGeom prst="rect"/><a:solidFill><a:srgbClr val="1F4E79"/></a:solidFill></p:spPr><p:txBody><a:bodyPr/><a:p><a:r><a:rPr sz="2400" b="1"/><a:t>Hello deck</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`);
    const out = await pptxToPdf(new File([await zip.generateAsync({ type: "arraybuffer" })], "mini.pptx"), "mini.pptx");
    const pdf = await PDFDocument.load(await out.blob.arrayBuffer());
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getPage(0).getWidth()).toBeCloseTo(720, 0);
    expect(out.blob.size).toBeGreaterThan(900);
  });
});
