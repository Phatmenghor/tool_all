/* compress-pdf in the browser: nothing is uploaded.
 *  - light:    lossless. Deflates streams stored uncompressed and re-saves with packed object streams.
 *  - balanced: also re-encodes large embedded photos (JPEG or raw RGB) at 1600 px / quality 75.
 *  - strong:   same at 1100 px / quality 55 (smallest, visibly softer photos).
 * Text, fonts, links and vector graphics are never touched. If the result is not smaller, the original file is returned unchanged. */
import pako from "pako";
import { PDFArray, PDFName, PDFNumber, PDFRawStream, PDFRef } from "@cantoo/pdf-lib";
import { loadPdfLibDocument, pdfBlob, stemOf } from "./pdf-shared";
import type { GeneratedPdfOutput } from "./organize-engines";

export type CompressLevel = "light" | "balanced" | "strong";
export const COMPRESS_LEVELS: Record<CompressLevel, { maxSide: number; quality: number } | null> = {
  light: null,
  balanced: { maxSide: 1600, quality: 0.75 },
  strong: { maxSide: 1100, quality: 0.55 },
};

const formatBytes = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

type Obj = any; // eslint-disable-line @typescript-eslint/no-explicit-any

function nameOf(o: Obj): string | null {
  return o instanceof PDFName ? o.decodeText() : null;
}

/** "DCTDecode" when the image is a single plain JPEG stream. */
function isPlainJpeg(dict: Obj): boolean {
  const f = dict.lookup(PDFName.of("Filter"));
  if (f instanceof PDFName) return f.decodeText() === "DCTDecode";
  if (f instanceof PDFArray && f.size() === 1) return nameOf(dict.context.lookup(f.get(0))) === "DCTDecode";
  return false;
}

/** DeviceRGB (or an ICC profile with 3 components) is the only colour space re-encoded; gray / CMYK / indexed are left alone. */
function isRgb(dict: Obj): boolean {
  const cs = dict.lookup(PDFName.of("ColorSpace"));
  if (cs instanceof PDFName) return cs.decodeText() === "DeviceRGB";
  if (cs instanceof PDFArray && cs.size() === 2 && nameOf(cs.get(0)) === "ICCBased") {
    const prof = dict.context.lookup(cs.get(1)) as Obj;
    const n = prof?.dict?.lookup(PDFName.of("N"));
    return n instanceof PDFNumber && n.asNumber() === 3;
  }
  return false;
}

const canRecode = () =>
  typeof createImageBitmap === "function" && (typeof OffscreenCanvas !== "undefined" || typeof document !== "undefined");

type Drawn = { data: Uint8Array; width: number; height: number };

/** Draws a source onto a (possibly smaller) canvas and returns it as a JPEG. */
async function toJpeg(
  src: {
    width: number;
    height: number;
    draw: (ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number) => void;
  },
  maxSide: number,
  quality: number,
): Promise<Drawn | null> {
  const scale = Math.min(1, maxSide / Math.max(src.width, src.height));
  const w = Math.max(1, Math.round(src.width * scale));
  const h = Math.max(1, Math.round(src.height * scale));
  let blob: Blob | null;
  if (typeof OffscreenCanvas !== "undefined") {
    const c = new OffscreenCanvas(w, h);
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    src.draw(ctx, w, h);
    blob = await c.convertToBlob({ type: "image/jpeg", quality });
  } else {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    src.draw(ctx, w, h);
    blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", quality));
  }
  return blob ? { data: new Uint8Array(await blob.arrayBuffer()), width: w, height: h } : null;
}

async function recodeJpeg(bytes: Uint8Array, maxSide: number, quality: number): Promise<Drawn | null> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const bmp = await createImageBitmap(new Blob([copy], { type: "image/jpeg" }));
  try {
    return await toJpeg({ width: bmp.width, height: bmp.height, draw: (ctx, w, h) => ctx.drawImage(bmp, 0, 0, w, h) }, maxSide, quality);
  } finally {
    bmp.close?.();
  }
}

/** Uncompressed 8-bit RGB pixels -> JPEG. */
async function recodeRawRgb(raw: Uint8Array, width: number, height: number, maxSide: number, quality: number): Promise<Drawn | null> {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0, j = 0; i < width * height; i++, j += 3) {
    rgba[i * 4] = raw[j];
    rgba[i * 4 + 1] = raw[j + 1];
    rgba[i * 4 + 2] = raw[j + 2];
    rgba[i * 4 + 3] = 255;
  }
  const bmp = await createImageBitmap(new ImageData(rgba, width, height));
  try {
    return await toJpeg({ width, height, draw: (ctx, w, h) => ctx.drawImage(bmp, 0, 0, w, h) }, maxSide, quality);
  } finally {
    bmp.close?.();
  }
}

/** zlib / "FlateDecode" compression (lossless). */
async function deflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  return pako.deflate(bytes, { level: 9 });
}

const numberOf = (dict: Obj, key: string) => (dict.lookup(PDFName.of(key)) as Obj)?.asNumber?.() ?? 0;

export async function compressPdf(
  file: File,
  options: { level: CompressLevel; password?: string; onProgress?: (pct: number) => void },
): Promise<GeneratedPdfOutput> {
  const params = options.level in COMPRESS_LEVELS ? COMPRESS_LEVELS[options.level] : COMPRESS_LEVELS.balanced;
  const before = file.size;
  const doc = await loadPdfLibDocument(file, options.password);
  let recoded = 0;

  const canvas = canRecode();
  let flated = 0;
  const entries = doc.context.enumerateIndirectObjects() as [PDFRef, Obj][];
  for (let i = 0; i < entries.length; i++) {
    const [ref, obj] = entries[i];
    options.onProgress?.(Math.round((i / entries.length) * 80));
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict as Obj;
    const isImage = nameOf(dict.lookup(PDFName.of("Subtype"))) === "Image";
    const filtered = dict.has(PDFName.of("Filter"));
    const w0 = numberOf(dict, "Width");
    const h0 = numberOf(dict, "Height");
    const big = Math.max(w0, h0) >= 400;
    const plainImage = isImage && !dict.has(PDFName.of("Mask")) && !dict.lookup(PDFName.of("ImageMask"));

    try {
      // 1. lossy: large JPEG photos, or raw RGB photos, at the chosen level
      if (params && canvas && plainImage && big && isRgb(dict)) {
        let out: Drawn | null = null;
        if (!filtered && numberOf(dict, "BitsPerComponent") === 8 && obj.contents.byteLength === w0 * h0 * 3) {
          out = await recodeRawRgb(obj.contents, w0, h0, params.maxSide, params.quality);
        } else if (isPlainJpeg(dict)) {
          out = await recodeJpeg(obj.contents, params.maxSide, params.quality);
        }
        // lossy must beat the best lossless result, otherwise keep the picture pixel-exact
        let bestLossless = obj.contents.byteLength;
        if (!filtered) {
          const z = await deflate(obj.contents);
          if (z) bestLossless = Math.min(bestLossless, z.byteLength);
        }
        if (out && out.data.byteLength < bestLossless * 0.9) {
          dict.set(PDFName.of("Width"), PDFNumber.of(out.width));
          dict.set(PDFName.of("Height"), PDFNumber.of(out.height));
          dict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceRGB"));
          dict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
          dict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
          dict.set(PDFName.of("Length"), PDFNumber.of(out.data.byteLength));
          dict.delete(PDFName.of("Decode"));
          dict.delete(PDFName.of("DecodeParms"));
          doc.context.assign(ref, PDFRawStream.of(dict, out.data));
          recoded++;
          continue;
        }
      }
      // 2. lossless: any stream stored without a filter is deflated
      if (!filtered && obj.contents.byteLength > 512) {
        const z = await deflate(obj.contents);
        if (z && z.byteLength < obj.contents.byteLength * 0.95) {
          dict.set(PDFName.of("Filter"), PDFName.of("FlateDecode"));
          dict.set(PDFName.of("Length"), PDFNumber.of(z.byteLength));
          doc.context.assign(ref, PDFRawStream.of(dict, z));
          flated++;
        }
      }
    } catch {
      /* a stream that cannot be re-encoded is simply kept as it is */
    }
  }

  options.onProgress?.(90);
  const saved = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  const pageCount = doc.getPageCount();
  const base = stemOf(file.name);

  if (saved.byteLength >= before) {
    return {
      filename: `${base}.pdf`,
      blob: pdfBlob(new Uint8Array(await file.arrayBuffer())),
      pageCount,
      summary: "Already well optimised, so the original was kept",
    };
  }
  const pct = Math.round((100 * (before - saved.byteLength)) / before);
  const imgs =
    recoded > 0
      ? ` · ${recoded} image${recoded === 1 ? "" : "s"} recompressed`
      : flated > 0
        ? ` · ${flated} stream${flated === 1 ? "" : "s"} packed`
        : "";
  return {
    filename: `${base}_compressed.pdf`,
    blob: pdfBlob(saved),
    pageCount,
    summary: `${formatBytes(before)} → ${formatBytes(saved.byteLength)} (−${pct}%)${imgs}`,
  };
}
