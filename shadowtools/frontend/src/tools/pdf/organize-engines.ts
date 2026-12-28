import { PDFDocument, degrees } from "@cantoo/pdf-lib";
import { loadPdfLibDocument, parseExplicitOrder, parsePageSelection, pdfBlob, stemOf } from "./pdf-shared";
import { runtimeT } from "@/i18n/runtime";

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

  if (options.mode === "ranges") {
    const raw = options.ranges?.trim() ?? "";
    const groups = raw
      .split(";")
      .map((g) => g.trim())
      .filter(Boolean);
    if (groups.length === 0) {
      throw new Error(runtimeT("engineErrors.pdf.pickAtLeastOnePage"));
    }
    for (let i = 0; i < groups.length; i++) {
      const indices = parsePageSelection(groups[i], total);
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

export async function splitPdfByPageCount(file: File, pagesPerFile: number, password?: string): Promise<GeneratedPdfOutput[]> {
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

/** 0-based inclusive [start, end] page ranges that split `total` pages into `parts` balanced files (sizes differ by at most 1). */
export function balancedPartRanges(total: number, parts: number): [number, number][] {
  if (total <= 0) return [];
  const n = Math.max(1, Math.min(total, Math.floor(parts) || 2));
  const base = Math.floor(total / n);
  const rem = total % n;
  const out: [number, number][] = [];
  let start = 0;
  for (let i = 0; i < n; i++) {
    const size = base + (i < rem ? 1 : 0);
    out.push([start, start + size - 1]);
    start += size;
  }
  return out;
}

/** Split into N files of (nearly) equal page count. */
export async function splitPdfIntoParts(file: File, parts: number, password?: string): Promise<GeneratedPdfOutput[]> {
  const src = await loadPdfLibDocument(file, password);
  const total = src.getPageCount();
  const ranges = balancedPartRanges(total, parts);
  const base = stemOf(file.name);
  const out: GeneratedPdfOutput[] = [];
  for (let i = 0; i < ranges.length; i++) {
    const [start, end] = ranges[i];
    const indices = Array.from({ length: end - start + 1 }, (_, k) => start + k);
    const saved = await saveIndices(src, indices);
    out.push({
      filename: `${base}_part-${i + 1}.pdf`,
      blob: pdfBlob(saved),
      pageCount: indices.length,
    });
  }
  return out;
}

export async function splitPdfByFileSize(file: File, maxMb: number, password?: string): Promise<GeneratedPdfOutput[]> {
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

export async function deletePdfPages(file: File, pagesToDelete: string, password?: string): Promise<GeneratedPdfOutput> {
  const src = await loadPdfLibDocument(file, password);
  const total = src.getPageCount();
  const toDelete = new Set(parsePageSelection(pagesToDelete, total));
  const keep = Array.from({ length: total }, (_, i) => i).filter((i) => !toDelete.has(i));
  if (keep.length === 0) {
    throw new Error(runtimeT("engineErrors.pdf.cannotDeleteEveryPageOf"));
  }
  const saved = await saveIndices(src, keep);
  return { filename: `${stemOf(file.name)}_trimmed.pdf`, blob: pdfBlob(saved), pageCount: keep.length };
}

export async function extractPdfPages(file: File, pagesToKeep: string, password?: string): Promise<GeneratedPdfOutput> {
  const src = await loadPdfLibDocument(file, password);
  const indices = parsePageSelection(pagesToKeep, src.getPageCount());
  const saved = await saveIndices(src, indices);
  return { filename: `${stemOf(file.name)}_extracted.pdf`, blob: pdfBlob(saved), pageCount: indices.length };
}

export async function rearrangePdfPages(file: File, orderSpec: string, password?: string): Promise<GeneratedPdfOutput> {
  const src = await loadPdfLibDocument(file, password);
  const order = parseExplicitOrder(orderSpec, src.getPageCount());
  const saved = await saveIndices(src, order);
  return { filename: `${stemOf(file.name)}_rearranged.pdf`, blob: pdfBlob(saved), pageCount: order.length };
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
