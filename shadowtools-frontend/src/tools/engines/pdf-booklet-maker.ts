import JSZip from "jszip";
import { PDFDocument, rgb, type PDFEmbeddedPage, type PDFPage } from "@cantoo/pdf-lib";
import { clampPercent } from "@/lib/progress";
import { PdfPasswordRequiredError } from "@/tools/engines/pdf-metadata-editor";
import type { ClientTool } from "@/tools/types";

export type BookletPageSize = "a4" | "letter" | "legal" | "source";
export type BookletBinding = "ltr" | "rtl";
export type BookletPadding = "end" | "beforeBackCover";
export type BookletMargin = "none" | "small" | "medium" | "large";
export type BookletGuides = "none" | "fold" | "both";

export interface BookletOptions {
  pageSize: BookletPageSize;
  binding: BookletBinding;
  padding: BookletPadding;
  margin: BookletMargin;
  guides: BookletGuides;
}

export interface BookletSpreadPair {
  /** 0-based page index in the source PDF, or `null` for a padded blank slot. */
  leftPage: number | null;
  /** 0-based page index in the source PDF, or `null` for a padded blank slot. */
  rightPage: number | null;
  sheetNumber: number;
  side: "front" | "back";
}

export interface InspectedBookletPdf {
  pageCount: number;
  firstWidth: number;
  firstHeight: number;
}

export interface ProcessedBookletItem {
  id: string;
  originalName: string;
  outputName: string;
  blob: Blob;
  sizeBytes: number;
  inputPages: number;
  spreadCount: number;
  sheetCount: number;
}

export interface BookletSpreadPreview {
  blob: Blob;
  spreadIndex: number;
  totalSpreads: number;
  sheetNumber: number;
  side: "front" | "back";
}

export const DEFAULT_BOOKLET_OPTIONS: BookletOptions = {
  pageSize: "a4",
  binding: "ltr",
  padding: "end",
  margin: "small",
  guides: "none",
};

const MARGIN_PT: Record<BookletMargin, number> = {
  none: 0,
  small: 12,
  medium: 24,
  large: 36,
};

const LANDSCAPE_PAPER_PT: Record<Exclude<BookletPageSize, "source">, [number, number]> = {
  a4: [841.89, 595.28],
  letter: [792, 612],
  legal: [1008, 612],
};

const stemOf = (name: string) => name.replace(/\.pdf$/i, "").trim() || "document";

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

/**
 * Computes 2-up saddle-stitch booklet spreads (Front & Back pairs for duplex printing).
 * Pads the logical page count up to a multiple of 4 (minimum 4).
 */
export function computeBookletSpreads(
  inputPages: number,
  binding: BookletBinding = "ltr",
  padding: BookletPadding = "end",
): BookletSpreadPair[] {
  if (inputPages <= 0) return [];
  const padded = Math.max(4, inputPages + ((4 - (inputPages % 4)) % 4));
  const slots: Array<number | null> = new Array(padded).fill(null);

  if (padding === "beforeBackCover" && padded > inputPages && inputPages >= 2) {
    for (let i = 0; i < inputPages - 1; i++) {
      slots[i] = i;
    }
    slots[padded - 1] = inputPages - 1;
  } else {
    for (let i = 0; i < inputPages; i++) {
      slots[i] = i;
    }
  }

  const spreads: BookletSpreadPair[] = [];
  let lo = 0;
  let hi = padded - 1;
  let sheetNumber = 1;

  while (lo < hi) {
    const frontLeft = binding === "rtl" ? slots[lo] : slots[hi];
    const frontRight = binding === "rtl" ? slots[hi] : slots[lo];
    spreads.push({
      leftPage: frontLeft,
      rightPage: frontRight,
      sheetNumber,
      side: "front",
    });

    const backLeft = binding === "rtl" ? slots[hi - 1] : slots[lo + 1];
    const backRight = binding === "rtl" ? slots[lo + 1] : slots[hi - 1];
    spreads.push({
      leftPage: backLeft,
      rightPage: backRight,
      sheetNumber,
      side: "back",
    });

    lo += 2;
    hi -= 2;
    sheetNumber += 1;
  }

  return spreads;
}

function computeSpreadLayout(options: BookletOptions, firstWidth: number, firstHeight: number) {
  const [sheetW, sheetH] =
    options.pageSize === "source"
      ? [Math.max(144, firstWidth * 2), Math.max(72, firstHeight)]
      : LANDSCAPE_PAPER_PT[options.pageSize];

  const margin = MARGIN_PT[options.margin] ?? MARGIN_PT.small;
  const gutter = margin > 0 ? Math.max(10, Math.round(margin * 0.9)) : 0;
  const cellW = Math.max(10, (sheetW - margin * 2 - gutter) / 2);
  const cellH = Math.max(10, sheetH - margin * 2);

  return { sheetW, sheetH, margin, gutter, cellW, cellH, guides: options.guides };
}

function drawSpreadHalf(
  outPage: PDFPage,
  embedded: PDFEmbeddedPage | undefined,
  cellX: number,
  cellY: number,
  cellW: number,
  cellH: number,
  drawBorder: boolean,
) {
  if (!embedded) return;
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

  if (drawBorder) {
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

function drawBookletSpread(
  outPage: PDFPage,
  leftEmbedded: PDFEmbeddedPage | undefined,
  rightEmbedded: PDFEmbeddedPage | undefined,
  layout: ReturnType<typeof computeSpreadLayout>,
) {
  const { sheetW, sheetH, margin, gutter, cellW, cellH, guides } = layout;
  const drawBorder = guides === "both";

  drawSpreadHalf(outPage, leftEmbedded, margin, margin, cellW, cellH, drawBorder);
  drawSpreadHalf(outPage, rightEmbedded, margin + cellW + gutter, margin, cellW, cellH, drawBorder);

  if (guides === "fold" || guides === "both") {
    const foldX = sheetW / 2;
    outPage.drawLine({
      start: { x: foldX, y: margin },
      end: { x: foldX, y: sheetH - margin },
      thickness: 0.6,
      color: rgb(0.66, 0.66, 0.66),
      dashArray: [4, 4],
    });
  }
}

/** Reads page count and first page dimensions on-device without uploading the file. */
export async function inspectPdfForBooklet(file: File, password?: string): Promise<InspectedBookletPdf> {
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

/** Generates a single-spread booklet PDF preview on click (embeds only 1–2 pages). */
export async function createBookletSpreadPreview(
  file: File,
  options: BookletOptions = DEFAULT_BOOKLET_OPTIONS,
  spreadIndex = 0,
  password?: string,
): Promise<BookletSpreadPreview> {
  const srcDoc = await loadPdfDocument(file, password);
  const srcPages = srcDoc.getPages();
  if (srcPages.length === 0) {
    throw new Error("This PDF has no pages.");
  }

  const spreads = computeBookletSpreads(srcPages.length, options.binding, options.padding);
  const safeIndex = Math.max(0, Math.min(spreadIndex, spreads.length - 1));
  const spread = spreads[safeIndex];
  const firstSize = srcPages[0].getSize();
  const layout = computeSpreadLayout(options, firstSize.width, firstSize.height);

  const neededIndices = [spread.leftPage, spread.rightPage].filter((idx): idx is number => idx !== null);
  const outDoc = await PDFDocument.create();
  const embeddedList = neededIndices.length > 0 ? await outDoc.embedPages(neededIndices.map((idx) => srcPages[idx])) : [];
  const embeddedBySrcIndex = new Map<number, PDFEmbeddedPage>();
  neededIndices.forEach((srcIdx, i) => embeddedBySrcIndex.set(srcIdx, embeddedList[i]));

  const outPage = outDoc.addPage([layout.sheetW, layout.sheetH]);
  drawBookletSpread(
    outPage,
    spread.leftPage !== null ? embeddedBySrcIndex.get(spread.leftPage) : undefined,
    spread.rightPage !== null ? embeddedBySrcIndex.get(spread.rightPage) : undefined,
    layout,
  );

  const outBytes = await outDoc.save({ useObjectStreams: false });
  return {
    blob: new Blob([outBytes.slice()], { type: "application/pdf" }),
    spreadIndex: safeIndex,
    totalSpreads: spreads.length,
    sheetNumber: spread.sheetNumber,
    side: spread.side,
  };
}

/**
 * Imposes a PDF into a 2-up saddle-stitch booklet directly in the browser using @cantoo/pdf-lib.
 */
export async function createBookletPdf(
  file: File,
  options: BookletOptions = DEFAULT_BOOKLET_OPTIONS,
  password?: string,
): Promise<Omit<ProcessedBookletItem, "id">> {
  const srcDoc = await loadPdfDocument(file, password);
  const srcPages = srcDoc.getPages();
  const inputPages = srcPages.length;
  if (inputPages === 0) {
    throw new Error("This PDF has no pages.");
  }

  const spreads = computeBookletSpreads(inputPages, options.binding, options.padding);
  const firstSize = srcPages[0].getSize();
  const layout = computeSpreadLayout(options, firstSize.width, firstSize.height);

  const outDoc = await PDFDocument.create();
  const embeddedPages = await outDoc.embedPages(srcPages);

  for (const spread of spreads) {
    const outPage = outDoc.addPage([layout.sheetW, layout.sheetH]);
    drawBookletSpread(
      outPage,
      spread.leftPage !== null ? embeddedPages[spread.leftPage] : undefined,
      spread.rightPage !== null ? embeddedPages[spread.rightPage] : undefined,
      layout,
    );
  }

  const outBytes = await outDoc.save({ useObjectStreams: false });
  const blob = new Blob([outBytes.slice()], { type: "application/pdf" });

  return {
    originalName: file.name,
    outputName: `${stemOf(file.name)}_booklet.pdf`,
    blob,
    sizeBytes: blob.size,
    inputPages,
    spreadCount: spreads.length,
    sheetCount: Math.ceil(spreads.length / 2),
  };
}

/** Packages multiple booklet PDFs into one ZIP archive, deduplicating colliding names. */
export async function buildBookletZip(items: ProcessedBookletItem[], onProgress?: (pct: number) => void): Promise<Blob> {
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

export const pdfBookletMakerTool: ClientTool = {
  engineCode: "pdf-booklet-maker",
  hideTextInput: true,
  fileAccept: ".pdf",
  async run({ options, files }) {
    if (!files || files.length === 0) {
      throw new Error("Select at least one PDF file.");
    }
    const resolved: BookletOptions = {
      pageSize: (["a4", "letter", "legal", "source"].includes(String(options.pageSize)) ? options.pageSize : "a4") as BookletPageSize,
      binding: options.binding === "rtl" ? "rtl" : "ltr",
      padding: options.padding === "beforeBackCover" ? "beforeBackCover" : "end",
      margin: (["none", "small", "medium", "large"].includes(String(options.margin)) ? options.margin : "small") as BookletMargin,
      guides: (["none", "fold", "both"].includes(String(options.guides)) ? options.guides : "none") as BookletGuides,
    };

    const first = await createBookletPdf(files[0], resolved);
    if (files.length === 1) {
      return {
        text: `Created ${first.outputName} (${first.spreadCount} spreads across ${first.sheetCount} sheet(s))`,
        file: { name: first.outputName, content: first.blob, mime: "application/pdf" },
      };
    }

    const processed: ProcessedBookletItem[] = [{ id: "0", ...first }];
    for (let i = 1; i < files.length; i++) {
      processed.push({ id: String(i), ...(await createBookletPdf(files[i], resolved)) });
    }
    const zipBlob = await buildBookletZip(processed);
    return {
      text: `Created booklet PDFs for ${processed.length} files.`,
      file: { name: "pdf-booklets.zip", content: zipBlob, mime: "application/zip" },
    };
  },
};
