import { describe, expect, it } from "vitest";
import { PDFDocument } from "@cantoo/pdf-lib";
import { addWatermarkToPdf } from "../annotate-engines";
import { WATERMARK_STYLES, layoutPageNumber, layoutWatermark } from "../watermark-styles";

async function pdf(pages = 2) {
  const d = await PDFDocument.create();
  for (let i = 0; i < pages; i++) d.addPage([595, 842]);
  return new File([(await d.save()) as BlobPart], "a.pdf", { type: "application/pdf" });
}

describe("watermark styles", () => {
  it("every style lays out ops on the page and the engine writes a valid pdf", async () => {
    const f = await pdf();
    for (const s of WATERMARK_STYLES) {
      const ops = layoutWatermark({
        text: "DRAFT",
        style: s,
        baseSize: 44,
        opacity: 0.3,
        angle: s.rotation,
        color: "#ff0000",
        font: "sans",
        pageW: 595,
        pageH: 842,
        measure: (z) => z * 3,
      });
      expect(ops.length, s.id).toBeGreaterThan(0);
      const out = await addWatermarkToPdf(f, { text: "DRAFT", style: s.id, opacity: 0.3, fontSize: 44, colorHex: "#ff0000" });
      expect((await PDFDocument.load(await out.blob.arrayBuffer())).getPageCount()).toBe(2);
    }
  });
  it("drag offset moves the overlay", () => {
    const base = {
      text: "X",
      style: WATERMARK_STYLES[0],
      baseSize: 40,
      opacity: 0.3,
      angle: 0,
      color: "#000",
      font: "sans" as const,
      pageW: 600,
      pageH: 800,
      measure: () => 50,
    };
    const a = layoutWatermark({ ...base })[0] as { x: number; y: number };
    const b = layoutWatermark({ ...base, offsetX: 10, offsetY: 10 })[0] as { x: number; y: number };
    expect(b.x - a.x).toBeCloseTo(60);
    expect(a.y - b.y).toBeCloseTo(80);
    const n = layoutPageNumber({
      text: "1",
      position: "bottom-center",
      size: 11,
      margin: 24,
      color: "#000",
      offsetX: 5,
      pageW: 600,
      pageH: 800,
      measure: () => 10,
    });
    expect((n[0] as { x: number }).x).toBeCloseTo(295 + 30);
  });
});
