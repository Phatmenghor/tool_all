/** Renders PDF pages to raw RGBA pixels with pdf.js. The canvas factory is injectable so the same engines run in the browser and in Node tests. */
import { loadPdfJsDocument, parsePageSelection } from "./pdf-shared";
import { runtimeT } from "@/i18n/runtime";

export interface CanvasLike {
  width: number;
  height: number;
  getContext: (type: "2d") => unknown;
}
export type CanvasFactory = (width: number, height: number) => CanvasLike;

export const browserCanvas: CanvasFactory = (width, height) => {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
};

export interface PageRaster {
  pageNumber: number;
  /** pixel size */
  width: number;
  height: number;
  /** RGBA, row-major */
  data: Uint8ClampedArray;
  /** page size in PDF points */
  pointsWidth: number;
  pointsHeight: number;
}

export interface RasterOptions {
  dpi?: number;
  pages?: string;
  password?: string;
  canvas?: CanvasFactory;
  onProgress?: (pct: number) => void;
}

/** Calls `fn` once per selected page with its pixels (one page in memory at a time). */
export async function forEachPageRaster(
  file: Blob,
  options: RasterOptions,
  fn: (raster: PageRaster, index: number, total: number) => Promise<void>,
): Promise<number> {
  const doc = await loadPdfJsDocument(file, options.password);
  try {
    const indices = parsePageSelection(options.pages, doc.numPages);
    const scale = Math.max(0.5, Math.min(4.2, (options.dpi ?? 150) / 72));
    const make = options.canvas ?? browserCanvas;
    for (let i = 0; i < indices.length; i++) {
      const page = await doc.getPage(indices[i] + 1);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale });
      const w = Math.max(1, Math.round(viewport.width)),
        h = Math.max(1, Math.round(viewport.height));
      if (w * h > 90_000_000) throw new Error(runtimeT("engineErrors.pdf.aPageIsTooLarge"));
      const canvas = make(w, h);
      const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      await page.render({ canvasContext: ctx, viewport, canvas } as unknown as Parameters<typeof page.render>[0]).promise;
      const img = ctx.getImageData(0, 0, w, h);
      await fn(
        { pageNumber: indices[i] + 1, width: w, height: h, data: img.data, pointsWidth: base.width, pointsHeight: base.height },
        i,
        indices.length,
      );
      options.onProgress?.(Math.round(((i + 1) / indices.length) * 100));
    }
    return indices.length;
  } finally {
    await (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
  }
}
