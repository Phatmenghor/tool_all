/** Convert PDF -> true grayscale PDF in the browser: render with pdf.js, luminance-convert (0.299R + 0.587G + 0.114B), rebuild with pdf-lib. */
import { PDFDocument } from "@cantoo/pdf-lib";
import { encodePng } from "./extract-images-engine";
import { forEachPageRaster, type CanvasFactory } from "./raster-shared";
import { pdfBlob, stemOf } from "./pdf-shared";

/** In-place: R = G = B = round(0.299R + 0.587G + 0.114B). Alpha is flattened onto white first. Returns the gray plane (1 byte/pixel). */
export function toGrayPlane(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    const a = rgba[p + 3] / 255;
    const r = rgba[p] * a + 255 * (1 - a), g = rgba[p + 1] * a + 255 * (1 - a), b = rgba[p + 2] * a + 255 * (1 - a);
    out[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }
  return out;
}

export async function pdfToGrayscale(
  file: File,
  options: { dpi?: number; password?: string; canvas?: CanvasFactory },
  onProgress?: (pct: number) => void,
): Promise<{ filename: string; blob: Blob; pageCount: number }> {
  const out = await PDFDocument.create();
  const count = await forEachPageRaster(file, { dpi: options.dpi ?? 150, password: options.password, canvas: options.canvas, onProgress }, async (r) => {
    const gray = toGrayPlane(r.data, r.width, r.height);
    const png = await encodePng({ width: r.width, height: r.height, colorType: 0, bitDepth: 8, data: gray });
    const img = await out.embedPng(png);
    const page = out.addPage([r.pointsWidth, r.pointsHeight]);
    page.drawImage(img, { x: 0, y: 0, width: r.pointsWidth, height: r.pointsHeight });
  });
  if (count === 0) throw new Error("This PDF has no pages to convert.");
  return { filename: `${stemOf(file.name)}_grayscale.pdf`, blob: pdfBlob(await out.save()), pageCount: count };
}
