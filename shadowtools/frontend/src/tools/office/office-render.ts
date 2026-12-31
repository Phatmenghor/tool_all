import { runtimeT } from "@/i18n/runtime";
/**
 * True-to-look previews that the browser cannot draw by itself: Office files (as PDF pages) and HEIC/HEIF photos
 * (as JPEG). Everything runs in the browser, so no file leaves the device. Results are cached per Blob, so reopening
 * a preview does not convert again. Callers fall back to the content preview (office-preview.ts) when this fails.
 */
const RENDER_TOOL: [RegExp, string][] = [
  [/\.(pptx|ppt)$/i, "powerpoint-to-pdf"],
  [/\.(docx|doc)$/i, "word-to-pdf"],
  [/\.(xlsx|xls)$/i, "excel-to-pdf"],
];

/** The in-browser conversion that can render this file as PDF pages, if any. */
export function officeRenderTool(filename: string): string | null {
  return RENDER_TOOL.find(([re]) => re.test(filename.trim()))?.[1] ?? null;
}

const cache = new WeakMap<Blob, Promise<Blob>>();
const heicCache = new WeakMap<Blob, Promise<Blob>>();

async function convertOffice(file: Blob, filename: string, tool: string): Promise<Blob> {
  const { wordToPdf, pptxToPdf, excelToPdf } = await import("@/tools/pdf/office-to-pdf");
  const out =
    tool === "word-to-pdf"
      ? await wordToPdf(file, filename)
      : tool === "powerpoint-to-pdf"
        ? await pptxToPdf(file, filename)
        : await excelToPdf(file, filename);
  return out.blob.type === "application/pdf" ? out.blob : new Blob([out.blob], { type: "application/pdf" });
}

/** PDF rendering of an Office file (PowerPoint, Word, Excel), done in the browser. */
export function renderOfficeAsPdf(file: Blob, filename: string): Promise<Blob> {
  const tool = officeRenderTool(filename);
  if (!tool) return Promise.reject(new Error(runtimeT("engineErrors.officeRender.noRendererForThisFile")));
  let pending = cache.get(file);
  if (!pending) {
    pending = convertOffice(file, filename, tool);
    cache.set(file, pending);
    pending.catch(() => cache.delete(file)); // a failed attempt may succeed later
  }
  return pending;
}

async function heicToJpeg(file: Blob, filename: string): Promise<Blob> {
  const { decodeImageEx, encodeImageEx } = await import("@/tools/client/image/common");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const dec = await decodeImageEx(bytes, filename, false);
  const enc = await encodeImageEx(dec.frames[0], "jpg", { quality: 82, bg: [255, 255, 255, 255] });
  return new Blob([enc.bytes as BlobPart], { type: "image/jpeg" });
}

/** JPEG preview of a HEIC/HEIF image, decoded in the browser (cached per Blob). */
export function renderHeicAsJpg(file: Blob, filename: string): Promise<Blob> {
  let pending = heicCache.get(file);
  if (!pending) {
    pending = heicToJpeg(file, filename);
    heicCache.set(file, pending);
    pending.catch(() => heicCache.delete(file));
  }
  return pending;
}
