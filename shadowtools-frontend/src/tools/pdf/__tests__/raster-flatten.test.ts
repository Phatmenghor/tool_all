import path from "node:path";
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { PDFDocument, PDFName, PDFArray, rgb, StandardFonts } from "@cantoo/pdf-lib";
import { pdfToGrayscale, toGrayPlane } from "../grayscale-engine";
import { flattenPdf } from "../flatten-engine";
import { forEachPageRaster } from "../raster-shared";

const canvas = (w: number, h: number) => createCanvas(w, h) as never;
const FIX = path.resolve(__dirname, "../../../../../test-pdfs");

async function colourPdf(): Promise<File> {
  const d = await PDFDocument.create();
  for (let i = 0; i < 2; i++) {
    const p = d.addPage([200, 200]);
    p.drawRectangle({ x: 10, y: 10, width: 80, height: 80, color: rgb(1, 0, 0) });
    p.drawRectangle({ x: 100, y: 100, width: 80, height: 80, color: rgb(0, 0.4, 1) });
  }
  return new File([await d.save()], "colour.pdf", { type: "application/pdf" });
}

describe("grayscale engine", () => {
  it("luminance maths", () => {
    const g = toGrayPlane(new Uint8ClampedArray([255, 0, 0, 255]), 1, 1);
    expect(g[0]).toBe(76);
  });
  it("outputs a multi-page PDF whose pixels are R===G===B", async () => {
    const out = await pdfToGrayscale(await colourPdf(), { dpi: 72, canvas });
    expect(out.pageCount).toBe(2);
    const f = new File([await out.blob.arrayBuffer()], "g.pdf");
    let seen = 0, coloured = 0;
    await forEachPageRaster(f, { dpi: 72, canvas }, async (r) => {
      seen++;
      for (let p = 0; p < r.data.length; p += 4) if (r.data[p] !== r.data[p + 1] || r.data[p + 1] !== r.data[p + 2]) coloured++;
    });
    expect(seen).toBe(2);
    expect(coloured).toBe(0);
  });
});

async function annotPdf(): Promise<File> {
  const d = await PDFDocument.create();
  const font = await d.embedFont(StandardFonts.Helvetica);
  const page = d.addPage([300, 300]);
  const form = d.getForm();
  const tf = form.createTextField("name");
  tf.setText("Alice");
  tf.addToPage(page, { x: 20, y: 240, width: 150, height: 24 });
  const cb = form.createCheckBox("agree"); cb.check(); cb.addToPage(page, { x: 20, y: 200, width: 18, height: 18 });
  // Stamp + FreeText annotations with appearance streams
  const ctx = d.context;
  const mk = (subtype: string, rect: number[], text: string) => {
    const ap = ctx.stream(`BT /F1 12 Tf 2 4 Td (${text}) Tj ET`, { Type: "XObject", Subtype: "Form", BBox: [0, 0, rect[2] - rect[0], rect[3] - rect[1]], Resources: { Font: { F1: font.ref } } });
    const apRef = ctx.register(ap);
    return ctx.register(ctx.obj({ Type: "Annot", Subtype: subtype, Rect: rect, F: 4, AP: { N: apRef }, Contents: text }));
  };
  const annots = page.node.lookup(PDFName.of("Annots")) as PDFArray;
  annots.push(mk("Stamp", [20, 100, 150, 130], "APPROVED"));
  annots.push(mk("FreeText", [20, 60, 150, 90], "NOTE"));
  return new File([await d.save()], "annots.pdf", { type: "application/pdf" });
}

describe("flatten engine", () => {
  it("removes every widget and annotation but keeps their appearance", async () => {
    const src = await annotPdf();
    const before = await PDFDocument.load(new Uint8Array(await src.arrayBuffer()));
    expect((before.getPage(0).node.lookup(PDFName.of("Annots")) as PDFArray).size()).toBe(4);
    const out = await flattenPdf(src);
    const after = await PDFDocument.load(new Uint8Array(await out.blob.arrayBuffer()));
    expect(after.getPage(0).node.lookup(PDFName.of("Annots"))).toBeUndefined();
    expect(after.catalog.lookup(PDFName.of("AcroForm"))).toBeUndefined();
    expect(out.report.annotationsBaked).toBe(2);
    expect(out.report.fieldsFlattened).toBe(2);
    // appearance is still painted
    const f = new File([await out.blob.arrayBuffer()], "f.pdf");
    let dark = 0;
    await forEachPageRaster(f, { dpi: 72, canvas }, async (r) => { for (let p = 0; p < r.data.length; p += 4) if (r.data[p] < 100) dark++; });
    expect(dark).toBeGreaterThan(50);
  });
  it.skipIf(!existsSync(`${FIX}/flatten-pdf.pdf`))("handles repo fixture", async () => {
    const f = new File([readFileSync(`${FIX}/flatten-pdf.pdf`)], "flatten-pdf.pdf");
    const out = await flattenPdf(f);
    expect(out.blob.size).toBeGreaterThan(100);
  });
});
