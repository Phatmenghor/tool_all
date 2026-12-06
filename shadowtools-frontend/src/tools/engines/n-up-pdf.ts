import JSZip from "jszip";
import { PDFDocument, rgb, type PDFEmbeddedPage, type PDFPage } from "@cantoo/pdf-lib";
import { clampPercent } from "@/lib/progress";
import { PdfPasswordRequiredError } from "@/tools/engines/pdf-metadata-editor";
import type { ClientTool } from "@/tools/types";

export type NUpCount = 1 | 2 | 3 | 4 | 6 | 9 | 16;
export type NUpPageSize = "a4" | "letter" | "legal" | "source";
export type NUpOrientation = "auto" | "match" | "portrait" | "landscape";
export type NUpOrder = "ltr" | "ttb" | "rtl";
export type NUpMargin = "none" | "small" | "medium" | "large";
export type NUpBorder = "none" | "thin";

export interface NUpOptions {
  pagesPerSheet: NUpCount;
  pageSize: NUpPageSize;
  orientation: NUpOrientation;
  order: NUpOrder;
  margin: NUpMargin;
  border: NUpBorder;
}

export interface InspectedNUpPdf {
  pageCount: number;
  firstWidth: number;
  firstHeight: number;
}

export interface ProcessedNUpItem {
  id: string;
  originalName: string;
  outputName: string;
  blob: Blob;
  sizeBytes: number;
  inputPages: number;
  outputSheets: number;
  pagesPerSheet: NUpCount;
}

export interface NUpSheetPreview {
  blob: Blob;
  sheetIndex: number;
  totalSheets: number;
  sheetWidth: number;
  sheetHeight: number;
  isLandscape: boolean;
  cols: number;
  rows: number;
}

export const DEFAULT_NUP_OPTIONS: NUpOptions = {
  pagesPerSheet: 2,
  pageSize: "a4",
  orientation: "auto",
  order: "ltr",
  margin: "small",
  border: "none",
};

const VALID_NUP_COUNTS: NUpCount[] = [1, 2, 3, 4, 6, 9, 16];

const MARGIN_PT: Record<NUpMargin, number> = {
  none: 0,
  small: 12,
  medium: 24,
  large: 36,
};

const PAPER_PT: Record<Exclude<NUpPageSize, "source">, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  legal: [612, 1008],
};

const stemOf = (name: string) => name.replace(/\.pdf$/i, "").trim() || "document";

export function normalizeNUpCount(raw: unknown): NUpCount {
  const num = Number(raw);
  return VALID_NUP_COUNTS.includes(num as NUpCount) ? (num as NUpCount) : 2;
}

async function loadPdfDocument(file: File, password?: string): Promise<PDFDocument> {
  const buf = await file.arrayBuffer();
  try {
    return await PDFDocument.load(buf, { updateMetadata: false, password: password ?? "" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/needs password|password incorrect|encrypted|password/i.test(msg)) {
      throw new PdfPasswordRequiredError();
    }
    throw new Error("Could not read this file as a valid PDF.");
  }
}

/** Resolves output sheet width, height, and orientation from user options + first source page dimensions. */
export function resolveSheetDimensions(
  pageSize: NUpPageSize,
  orientation: NUpOrientation,
  pagesPerSheet: NUpCount,
  firstWidth: number,
  firstHeight: number,
): { width: number; height: number; isLandscape: boolean } {
  const [shortSide, longSide] =
    pageSize === "source"
      ? [Math.max(72, Math.min(firstWidth, firstHeight)), Math.max(72, Math.max(firstWidth, firstHeight))]
      : PAPER_PT[pageSize];

  let isLandscape: boolean;
  if (orientation === "landscape") {
    isLandscape = true;
  } else if (orientation === "portrait") {
    isLandscape = false;
  } else if (orientation === "match") {
    isLandscape = firstWidth > firstHeight;
  } else {
    isLandscape = pagesPerSheet === 2 || pagesPerSheet === 3 || pagesPerSheet === 6;
  }

  return {
    width: isLandscape ? longSide : shortSide,
    height: isLandscape ? shortSide : longSide,
    isLandscape,
  };
}

/** Resolves grid columns & rows for 1, 2, 3, 4, 6, 9, and 16 pages per sheet. */
export function resolveGrid(pagesPerSheet: NUpCount, isLandscape: boolean): { cols: number; rows: number } {
  switch (pagesPerSheet) {
    case 1:
      return { cols: 1, rows: 1 };
    case 2:
      return isLandscape ? { cols: 2, rows: 1 } : { cols: 1, rows: 2 };
    case 3:
      return isLandscape ? { cols: 3, rows: 1 } : { cols: 1, rows: 3 };
    case 4:
      return { cols: 2, rows: 2 };
    case 6:
      return isLandscape ? { cols: 3, rows: 2 } : { cols: 2, rows: 3 };
    case 9:
      return { cols: 3, rows: 3 };
    case 16:
      return { cols: 4, rows: 4 };
  }
}

/** Reads page count and first page dimensions on-device without uploading the file. */
export async function inspectPdfForNUp(file: File, password?: string): Promise<InspectedNUpPdf> {
  const doc = await loadPdfDocument(file, password);
  const pageCount = doc.getPageCount();
  if (pageCount === 0) {
    throw new Error("This PDF has no pages.");
  }
  const first = doc.getPage(0).getSize();
  return {
    pageCount,
    firstWidth: first.width,
    firstHeight: first.height,
  };
}

interface SheetDrawLayout {
  sheetW: number;
  sheetH: number;
  cols: number;
  rows: number;
  margin: number;
  gap: number;
  cellW: number;
  cellH: number;
  order: NUpOrder;
  border: NUpBorder;
}

function drawSheetPages(outPage: PDFPage, embeddedSlice: PDFEmbeddedPage[], layout: SheetDrawLayout) {
  const { sheetH, cols, rows, margin, gap, cellW, cellH, order, border } = layout;

  for (let slot = 0; slot < embeddedSlice.length; slot++) {
    const embedded = embeddedSlice[slot];
    let col: number;
    let row: number;
    if (order === "ttb") {
      col = Math.floor(slot / rows);
      row = slot % rows;
    } else if (order === "rtl") {
      row = Math.floor(slot / cols);
      col = cols - 1 - (slot % cols);
    } else {
      row = Math.floor(slot / cols);
      col = slot % cols;
    }

    const cellX = margin + col * (cellW + gap);
    const cellY = sheetH - margin - (row + 1) * cellH - row * gap;

    const srcW = Math.max(1, embedded.width);
    const srcH = Math.max(1, embedded.height);
    const scale = Math.min(cellW / srcW, cellH / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const drawX = cellX + (cellW - drawW) / 2;
    const drawY = cellY + (cellH - drawH) / 2;

    outPage.drawPage(embedded, {
      x: drawX,
      y: drawY,
      width: drawW,
      height: drawH,
    });

    if (border === "thin") {
      outPage.drawRectangle({
        x: drawX,
        y: drawY,
        width: drawW,
        height: drawH,
        borderColor: rgb(0.72, 0.72, 0.72),
        borderWidth: 0.6,
      });
    }
  }
}

function computeSheetLayout(options: NUpOptions, firstWidth: number, firstHeight: number) {
  const pagesPerSheet = normalizeNUpCount(options.pagesPerSheet);
  const { width: sheetW, height: sheetH, isLandscape } = resolveSheetDimensions(
    options.pageSize,
    options.orientation,
    pagesPerSheet,
    firstWidth,
    firstHeight,
  );
  const { cols, rows } = resolveGrid(pagesPerSheet, isLandscape);
  const margin = MARGIN_PT[options.margin] ?? MARGIN_PT.small;
  const gap = margin > 0 ? Math.max(8, Math.round(margin * 0.75)) : 0;
  const cellW = Math.max(10, (sheetW - margin * 2 - gap * (cols - 1)) / cols);
  const cellH = Math.max(10, (sheetH - margin * 2 - gap * (rows - 1)) / rows);

  return {
    pagesPerSheet,
    isLandscape,
    layout: {
      sheetW,
      sheetH,
      cols,
      rows,
      margin,
      gap,
      cellW,
      cellH,
      order: options.order,
      border: options.border,
    } satisfies SheetDrawLayout,
  };
}

/**
 * Generates a single-sheet PDF preview (embedding only the pages visible on `sheetIndex`)
 * so users get instant visual feedback before running a multi-page or multi-file batch.
 */
export async function createNUpSheetPreview(
  file: File,
  options: NUpOptions = DEFAULT_NUP_OPTIONS,
  sheetIndex = 0,
  password?: string,
): Promise<NUpSheetPreview> {
  const srcDoc = await loadPdfDocument(file, password);
  const srcPages = srcDoc.getPages();
  if (srcPages.length === 0) {
    throw new Error("This PDF has no pages.");
  }

  const firstSize = srcPages[0].getSize();
  const { pagesPerSheet, isLandscape, layout } = computeSheetLayout(options, firstSize.width, firstSize.height);
  const totalSheets = Math.ceil(srcPages.length / pagesPerSheet);
  const safeSheet = Math.max(0, Math.min(sheetIndex, totalSheets - 1));
  const slice = srcPages.slice(safeSheet * pagesPerSheet, (safeSheet + 1) * pagesPerSheet);

  const outDoc = await PDFDocument.create();
  const embeddedSlice = await outDoc.embedPages(slice);
  const outPage = outDoc.addPage([layout.sheetW, layout.sheetH]);
  drawSheetPages(outPage, embeddedSlice, layout);

  const outBytes = await outDoc.save({ useObjectStreams: false });
  return {
    blob: new Blob([outBytes.slice()], { type: "application/pdf" }),
    sheetIndex: safeSheet,
    totalSheets,
    sheetWidth: layout.sheetW,
    sheetHeight: layout.sheetH,
    isLandscape,
    cols: layout.cols,
    rows: layout.rows,
  };
}

/**
 * Arranges 1, 2, 3, 4, 6, 9, or 16 PDF pages per sheet completely in the browser using @cantoo/pdf-lib.
 */
export async function createNUpPdf(
  file: File,
  options: NUpOptions = DEFAULT_NUP_OPTIONS,
  password?: string,
): Promise<Omit<ProcessedNUpItem, "id">> {
  const srcDoc = await loadPdfDocument(file, password);
  const srcPages = srcDoc.getPages();
  const inputPages = srcPages.length;
  if (inputPages === 0) {
    throw new Error("This PDF has no pages.");
  }

  const firstSize = srcPages[0].getSize();
  const { pagesPerSheet, layout } = computeSheetLayout(options, firstSize.width, firstSize.height);

  const outDoc = await PDFDocument.create();
  const embeddedPages = await outDoc.embedPages(srcPages);

  for (let start = 0; start < embeddedPages.length; start += pagesPerSheet) {
    const outPage = outDoc.addPage([layout.sheetW, layout.sheetH]);
    drawSheetPages(outPage, embeddedPages.slice(start, start + pagesPerSheet), layout);
  }

  const outBytes = await outDoc.save({ useObjectStreams: false });
  const blob = new Blob([outBytes.slice()], { type: "application/pdf" });

  return {
    originalName: file.name,
    outputName: `${stemOf(file.name)}_${pagesPerSheet}up.pdf`,
    blob,
    sizeBytes: blob.size,
    inputPages,
    outputSheets: outDoc.getPageCount(),
    pagesPerSheet,
  };
}

/** Packages multiple processed N-up PDFs into one ZIP archive, deduplicating colliding names. */
export async function buildNUpZip(items: ProcessedNUpItem[], onProgress?: (pct: number) => void): Promise<Blob> {
  const zip = new JSZip();
  const seen = new Map<string, number>();

  for (const item of items) {
    const base = item.outputName;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    const entryName = count === 0 ? base : base.replace(/\.pdf$/i, ` (${count + 1}).pdf`);
    zip.file(entryName, item.blob);
  }

  onProgress?.(1);
  const out = await zip.generateAsync({ type: "blob" }, (meta) => {
    onProgress?.(clampPercent(Math.round(meta.percent), 1, 99));
  });
  onProgress?.(100);
  return out;
}

export const nUpPdfTool: ClientTool = {
  engineCode: "n-up-pdf",
  hideTextInput: true,
  fileAccept: ".pdf",
  async run({ options, files }) {
    if (!files || files.length === 0) {
      throw new Error("Select at least one PDF file.");
    }
    const resolved: NUpOptions = {
      pagesPerSheet: normalizeNUpCount(options.n ?? options.pagesPerSheet),
      pageSize: (["a4", "letter", "legal", "source"].includes(String(options.pageSize)) ? options.pageSize : "a4") as NUpPageSize,
      orientation: (["auto", "match", "portrait", "landscape"].includes(String(options.orientation)) ? options.orientation : "auto") as NUpOrientation,
      order: (["ltr", "ttb", "rtl"].includes(String(options.order)) ? options.order : "ltr") as NUpOrder,
      margin: (["none", "small", "medium", "large"].includes(String(options.margin)) ? options.margin : "small") as NUpMargin,
      border: (options.border === "thin" ? "thin" : "none") as NUpBorder,
    };

    const first = await createNUpPdf(files[0], resolved);
    if (files.length === 1) {
      return {
        text: `Created ${first.outputName} (${first.outputSheets} sheet(s) from ${first.inputPages} pages)`,
        file: { name: first.outputName, content: first.blob, mime: "application/pdf" },
      };
    }

    const processed: ProcessedNUpItem[] = [{ id: "0", ...first }];
    for (let i = 1; i < files.length; i++) {
      processed.push({ id: String(i), ...(await createNUpPdf(files[i], resolved)) });
    }
    const zipBlob = await buildNUpZip(processed);
    return {
      text: `Created N-up PDFs for ${processed.length} files.`,
      file: { name: "n-up-pdfs.zip", content: zipBlob, mime: "application/zip" },
    };
  },
};
