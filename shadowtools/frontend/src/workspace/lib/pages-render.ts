/* Renders PDF pages to images for the page grid and the big preview. One pdf.js document per file is opened and kept while the file is on screen. */
import { loadPdfJsDocument } from "@/tools/pdf/pdf-shared";

type PdfDoc = Awaited<ReturnType<typeof loadPdfJsDocument>>;

const DOCS = new WeakMap<Blob, Map<string, Promise<PdfDoc>>>();

/** The shared pdf.js document of a file (opened once per file and password). */
export function openPdf(file: Blob, password?: string): Promise<PdfDoc> {
  let byPw = DOCS.get(file);
  if (!byPw) {
    byPw = new Map();
    DOCS.set(file, byPw);
  }
  const key = password ?? "";
  let doc = byPw.get(key);
  if (!doc) {
    doc = loadPdfJsDocument(file, password);
    doc.catch(() => byPw!.delete(key));
    byPw.set(key, doc);
  }
  return doc;
}

/** Frees the memory of a file's pdf.js documents (call when the file leaves the workspace). */
export function closePdf(file: Blob): void {
  const byPw = DOCS.get(file);
  if (!byPw) return;
  DOCS.delete(file);
  for (const p of byPw.values()) void p.then((d) => (d as unknown as { destroy?: () => Promise<void> }).destroy?.()).catch(() => undefined);
}

export interface RenderedPage {
  url: string;
  width: number;
  height: number;
}

/** Renders one page (1-based) so it is `width` CSS pixels wide (times the device pixel ratio). The caller revokes the url. */
export async function renderPage(
  file: Blob,
  page: number,
  width: number,
  opts: { password?: string; rotation?: number; format?: "jpeg" | "png" } = {},
): Promise<RenderedPage> {
  const doc = await openPdf(file, opts.password);
  const p = await doc.getPage(page);
  // `rotation` is added to the turn the page already has (a Rotate preview, not a replacement).
  const rotation = (((((p as unknown as { rotate?: number }).rotate ?? 0) + (opts.rotation ?? 0)) % 360) + 360) % 360;
  const base = p.getViewport({ scale: 1, rotation });
  const dpr = typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1;
  const scale = (width * dpr) / base.width;
  const viewport = p.getViewport({ scale, rotation });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is unavailable.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await p.render({ canvasContext: ctx, viewport, canvas } as Parameters<typeof p.render>[0]).promise;
  const mime = opts.format === "png" ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not draw the page."))), mime, 0.82),
  );
  return { url: URL.createObjectURL(blob), width: canvas.width, height: canvas.height };
}
