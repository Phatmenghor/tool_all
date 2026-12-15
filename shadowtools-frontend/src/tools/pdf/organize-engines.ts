import { PDFDocument, degrees } from "@cantoo/pdf-lib";
import {
  PAPER_SIZES,
  loadPdfLibDocument,
  parseExplicitOrder,
  parsePageSelection,
  pdfBlob,
  stemOf,
  type PaperSizePreset,
} from "./pdf-shared";

export interface GeneratedPdfOutput {
  filename: string;
  blob: Blob;
  pageCount: number;
  summary?: string;
}

export async function mergePdfs(
  items: { file: File; password?: string }[],
  outputName = "merged.pdf",
  onProgress?: (pct: number) => void,
): Promise<GeneratedPdfOutput> {
  const out = await PDFDocument.create();
  for (let i = 0; i < items.length; i++) {
    const src = await loadPdfLibDocument(items[i].file, items[i].password);
    const indices = src.getPageIndices();
    const copied = await out.copyPages(src, indices);
    for (const p of copied) out.addPage(p);
    onProgress?.(Math.min(99, Math.round(((i + 1) / items.length) * 95)));
  }
  const saved = await out.save();
  onProgress?.(100);
  const name = outputName.toLowerCase().endsWith(".pdf") ? outputName : `${outputName}.pdf`;
  return { filename: name, blob: pdfBlob(saved), pageCount: out.getPageCount() };
}

export async function splitPdf(
  file: File,
  options: { mode: "every-page" | "ranges"; ranges?: string; password?: string },
): Promise<GeneratedPdfOutput[]> {
  const src = await loadPdfLibDocument(file, options.password);
  const total = src.getPageCount();
  const base = stemOf(file.name);
  const out: GeneratedPdfOutput[] = [];

  if (options.mode === "ranges" && options.ranges?.trim()) {
    const groups = options.ranges
      .split(";")
      .map((g) => g.trim())
      .filter(Boolean);
    const chunks = groups.length > 0 ? groups : [options.ranges.trim()];
    for (let i = 0; i < chunks.length; i++) {
      const indices = parsePageSelection(chunks[i], total);
      const next = await PDFDocument.create();
      const copied = await next.copyPages(src, indices);
      for (const p of copied) next.addPage(p);
      const saved = await next.save();
      out.push({
        filename: `${base}_part-${i + 1}.pdf`,
        blob: pdfBlob(saved),
        pageCount: indices.length,
      });
    }
    return out;
  }

  for (let i = 0; i < total; i++) {
    const next = await PDFDocument.create();
    const [copied] = await next.copyPages(src, [i]);
    next.addPage(copied);
    const saved = await next.save();
    out.push({
      filename: `${base}_page-${String(i + 1).padStart(3, "0")}.pdf`,
      blob: pdfBlob(saved),
      pageCount: 1,
    });
  }
  return out;
}

export async function splitPdfByPageCount(
  file: File,
  pagesPerFile: number,
  password?: string,
): Promise<GeneratedPdfOutput[]> {
  const src = await loadPdfLibDocument(file, password);
  const total = src.getPageCount();
  const step = Math.max(1, Math.min(total, Math.floor(pagesPerFile) || 1));
  const base = stemOf(file.name);
  const out: GeneratedPdfOutput[] = [];

  for (let start = 0, part = 1; start < total; start += step, part++) {
    const end = Math.min(total, start + step);
    const indices = Array.from({ length: end - start }, (_, k) => start + k);
    const next = await PDFDocument.create();
    const copied = await next.copyPages(src, indices);
    for (const p of copied) next.addPage(p);
    const saved = await next.save();
    out.push({
      filename: `${base}_part-${part}.pdf`,
      blob: pdfBlob(saved),
      pageCount: indices.length,
    });
  }
  return out;
}

/** Split into N files of (nearly) equal page count. */
export async function splitPdfIntoParts(file: File, parts: number, password?: string): Promise<GeneratedPdfOutput[]> {
  const src = await loadPdfLibDocument(file, password);
  const total = src.getPageCount();
  const n = Math.max(1, Math.min(total, Math.floor(parts) || 2));
  return splitPdfByPageCount(file, Math.ceil(total / n), password);
}

export async function splitPdfByFileSize(
  file: File,
  maxMb: number,
  password?: string,
): Promise<GeneratedPdfOutput[]> {
  const src = await loadPdfLibDocument(file, password);
  const total = src.getPageCount();
  const limitBytes = Math.max(32 * 1024, Math.round((maxMb || 2) * 1024 * 1024));
  const base = stemOf(file.name);
  const out: GeneratedPdfOutput[] = [];

  let cursor = 0;
  let part = 1;
  while (cursor < total) {
    let chunk: number[] = [cursor];
    let lastBytes = await saveIndices(src, chunk);
    cursor++;
    while (cursor < total) {
      const candidate = [...chunk, cursor];
      const nextBytes = await saveIndices(src, candidate);
      if (nextBytes.byteLength > limitBytes) break;
      chunk = candidate;
      lastBytes = nextBytes;
      cursor++;
    }
    out.push({
      filename: `${base}_part-${part}.pdf`,
      blob: pdfBlob(lastBytes),
      pageCount: chunk.length,
    });
    part++;
  }
  return out;
}

async function saveIndices(src: PDFDocument, indices: number[]): Promise<Uint8Array> {
  const next = await PDFDocument.create();
  const copied = await next.copyPages(src, indices);
  for (const p of copied) next.addPage(p);
  return next.save();
}

export async function deletePdfPages(
  file: File,
  pagesToDelete: string,
  password?: string,
): Promise<GeneratedPdfOutput> {
  const src = await loadPdfLibDocument(file, password);
  const total = src.getPageCount();
  const toDelete = new Set(parsePageSelection(pagesToDelete, total));
  const keep = Array.from({ length: total }, (_, i) => i).filter((i) => !toDelete.has(i));
  if (keep.length === 0) {
    throw new Error("Cannot delete every page of the PDF; at least 1 page must remain.");
  }
  const saved = await saveIndices(src, keep);
  return { filename: `${stemOf(file.name)}_trimmed.pdf`, blob: pdfBlob(saved), pageCount: keep.length };
}

export async function extractPdfPages(
  file: File,
  pagesToKeep: string,
  password?: string,
): Promise<GeneratedPdfOutput> {
  const src = await loadPdfLibDocument(file, password);
  const indices = parsePageSelection(pagesToKeep, src.getPageCount());
  const saved = await saveIndices(src, indices);
  return { filename: `${stemOf(file.name)}_extracted.pdf`, blob: pdfBlob(saved), pageCount: indices.length };
}

export async function rearrangePdfPages(
  file: File,
  orderSpec: string,
  password?: string,
): Promise<GeneratedPdfOutput> {
  const src = await loadPdfLibDocument(file, password);
  const order = parseExplicitOrder(orderSpec, src.getPageCount());
  const saved = await saveIndices(src, order);
  return { filename: `${stemOf(file.name)}_rearranged.pdf`, blob: pdfBlob(saved), pageCount: order.length };
}

export async function reversePdfPages(file: File, password?: string): Promise<GeneratedPdfOutput> {
  const src = await loadPdfLibDocument(file, password);
  const indices = Array.from({ length: src.getPageCount() }, (_, i) => src.getPageCount() - 1 - i);
  const saved = await saveIndices(src, indices);
  return { filename: `${stemOf(file.name)}_reversed.pdf`, blob: pdfBlob(saved), pageCount: indices.length };
}

export async function rotatePdfPages(
  file: File,
  options: { angle: 90 | 180 | 270; pages?: string; password?: string },
): Promise<GeneratedPdfOutput> {
  const doc = await loadPdfLibDocument(file, options.password);
  const indices = parsePageSelection(options.pages, doc.getPageCount());
  for (const idx of indices) {
    const page = doc.getPage(idx);
    const cur = page.getRotation().angle;
    page.setRotation(degrees((cur + options.angle) % 360));
  }
  const saved = await doc.save();
  return { filename: `${stemOf(file.name)}_rotated.pdf`, blob: pdfBlob(saved), pageCount: doc.getPageCount() };
}

export async function cropPdfPages(
  file: File,
  options: { top: number; right: number; bottom: number; left: number; pages?: string; password?: string },
): Promise<GeneratedPdfOutput> {
  const doc = await loadPdfLibDocument(file, options.password);
  const indices = parsePageSelection(options.pages, doc.getPageCount());
  for (const idx of indices) {
    const page = doc.getPage(idx);
    const { width, height } = page.getSize();
    const x = Math.max(0, Math.min(width - 20, options.left || 0));
    const y = Math.max(0, Math.min(height - 20, options.bottom || 0));
    const newW = Math.max(20, width - x - Math.max(0, options.right || 0));
    const newH = Math.max(20, height - y - Math.max(0, options.top || 0));
    page.setCropBox(x, y, newW, newH);
    page.setMediaBox(x, y, newW, newH);
  }
  const saved = await doc.save();
  return { filename: `${stemOf(file.name)}_cropped.pdf`, blob: pdfBlob(saved), pageCount: doc.getPageCount() };
}

export async function resizePdfPages(
  file: File,
  options: { targetSize: Exclude<PaperSizePreset, "fit">; orientation: "auto" | "portrait" | "landscape"; password?: string },
): Promise<GeneratedPdfOutput> {
  const src = await loadPdfLibDocument(file, options.password);
  const out = await PDFDocument.create();
  const [baseW, baseH] = PAPER_SIZES[options.targetSize] ?? PAPER_SIZES.A4;
  const pages = src.getPages();

  for (const srcPage of pages) {
    const { width: srcW, height: srcH } = srcPage.getSize();
    const isLandscape =
      options.orientation === "landscape" ||
      (options.orientation === "auto" && srcW > srcH);
    const targetW = isLandscape ? Math.max(baseW, baseH) : Math.min(baseW, baseH);
    const targetH = isLandscape ? Math.min(baseW, baseH) : Math.max(baseW, baseH);

    const embedded = await out.embedPage(srcPage);
    const page = out.addPage([targetW, targetH]);
    const scale = Math.min(targetW / srcW, targetH / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    page.drawPage(embedded, {
      x: (targetW - drawW) / 2,
      y: (targetH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }
  const saved = await out.save();
  return { filename: `${stemOf(file.name)}_${options.targetSize.toLowerCase()}.pdf`, blob: pdfBlob(saved), pageCount: out.getPageCount() };
}
