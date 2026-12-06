import { PDFDocument } from "@cantoo/pdf-lib";
import { PdfPasswordRequiredError } from "@/tools/engines/pdf-metadata-editor";
import type { ClientTool } from "@/tools/types";

export type ReaderViewMode = "FitH" | "Fit" | "FitV" | "75" | "100" | "125" | "150";
export type ReaderHeight = "compact" | "standard" | "tall";
export type ReaderToolbarMode = "show" | "hide";

export interface PdfReaderOptions {
  viewMode: ReaderViewMode;
  startPage: number;
  showToolbar: ReaderToolbarMode;
  viewerHeight: ReaderHeight;
}

export const DEFAULT_READER_OPTIONS: PdfReaderOptions = {
  viewMode: "FitH",
  startPage: 1,
  showToolbar: "show",
  viewerHeight: "standard",
};

export interface ReaderDocumentInfo {
  pageCount: number;
  firstWidth: number;
  firstHeight: number;
  paperLabel: string;
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  creationDate?: string;
  modificationDate?: string;
  unlocked: boolean;
}

export interface InspectedReaderPdf {
  info: ReaderDocumentInfo;
  viewBlob: Blob;
}

const KNOWN_PAPER_MM: Array<{ name: string; w: number; h: number }> = [
  { name: "A4", w: 210, h: 297 },
  { name: "Letter", w: 216, h: 279 },
  { name: "Legal", w: 216, h: 356 },
  { name: "A5", w: 148, h: 210 },
  { name: "A3", w: 297, h: 420 },
];

const PT_TO_MM = 25.4 / 72;

export function formatPaperSize(widthPt: number, heightPt: number): string {
  const wMm = Math.round(Math.max(0, widthPt) * PT_TO_MM);
  const hMm = Math.round(Math.max(0, heightPt) * PT_TO_MM);
  if (wMm === 0 || hMm === 0) return "0 × 0 mm";

  const minDim = Math.min(wMm, hMm);
  const maxDim = Math.max(wMm, hMm);
  const match = KNOWN_PAPER_MM.find(
    (p) => Math.abs(p.w - minDim) <= 3 && Math.abs(p.h - maxDim) <= 3,
  );
  const orient = wMm > hMm ? "Landscape" : "Portrait";
  if (match) {
    return `${match.name} ${orient} (${wMm} × ${hMm} mm)`;
  }
  return `${wMm} × ${hMm} mm`;
}

export function clampPageNumber(page: number, pageCount: number): number {
  const maxPage = Math.max(1, Math.floor(Number.isFinite(pageCount) ? pageCount : 1));
  const raw = Math.floor(Number.isFinite(page) ? page : 1);
  return Math.min(Math.max(1, raw), maxPage);
}

export function buildPdfViewerUrl(
  blobUrl: string,
  page: number,
  viewMode: ReaderViewMode,
  showToolbar: ReaderToolbarMode,
): string {
  const safePage = Math.max(1, Math.floor(Number.isFinite(page) ? page : 1));
  const toolbar = showToolbar === "hide" ? 0 : 1;
  const viewOrZoom =
    viewMode === "FitH" || viewMode === "Fit" || viewMode === "FitV"
      ? `view=${viewMode}`
      : `zoom=${viewMode}`;
  return `${blobUrl}#page=${safePage}&${viewOrZoom}&toolbar=${toolbar}`;
}

function safeFormatDate(reader: () => Date | undefined): string | undefined {
  try {
    const d = reader();
    if (!d || Number.isNaN(d.getTime())) return undefined;
    return d.toISOString().slice(0, 10);
  } catch {
    return undefined;
  }
}

export async function inspectPdfForReader(file: File, password?: string): Promise<InspectedReaderPdf> {
  const buf = await file.arrayBuffer();
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(buf, { updateMetadata: false, password: password ?? "" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/needs password|password incorrect|encrypted|password/i.test(msg)) {
      throw new PdfPasswordRequiredError();
    }
    throw new Error("Could not read this file as a valid PDF.");
  }

  const pageCount = doc.getPageCount();
  const firstPage = pageCount > 0 ? doc.getPage(0) : null;
  const size = firstPage ? firstPage.getSize() : { width: 595.28, height: 841.89 };
  const unlocked = Boolean(password && password.length > 0);

  let viewBlob: Blob = file;
  if (unlocked) {
    const bytes = await doc.save({ useObjectStreams: false });
    viewBlob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
  }

  return {
    info: {
      pageCount,
      firstWidth: size.width,
      firstHeight: size.height,
      paperLabel: formatPaperSize(size.width, size.height),
      title: doc.getTitle() ?? "",
      author: doc.getAuthor() ?? "",
      subject: doc.getSubject() ?? "",
      keywords: doc.getKeywords() ?? "",
      creator: doc.getCreator() ?? "",
      producer: doc.getProducer() ?? "",
      creationDate: safeFormatDate(() => doc.getCreationDate()),
      modificationDate: safeFormatDate(() => doc.getModificationDate()),
      unlocked,
    },
    viewBlob,
  };
}

export const pdfReaderTool: ClientTool = {
  engineCode: "pdf-reader",
  hideTextInput: true,
  fileAccept: ".pdf",
  outputLabel: "PDF Reader Info",
  async run({ files }) {
    const f = files?.[0];
    if (!f) {
      return { text: "Select a local PDF file to open it directly in your browser (zero upload)." };
    }
    const kb = (f.size / 1024).toFixed(1);
    try {
      const { info } = await inspectPdfForReader(f);
      const lines = [
        `Opened locally: ${f.name} (${kb} KB)`,
        `Pages: ${info.pageCount}`,
        `Page size: ${info.paperLabel}`,
        ...(info.title ? [`Title: ${info.title}`] : []),
        ...(info.author ? [`Author: ${info.author}`] : []),
      ];
      return {
        text: lines.join("\n"),
        stats: [
          { label: "File", value: f.name },
          { label: "Size", value: `${kb} KB` },
          { label: "Pages", value: String(info.pageCount) },
          { label: "Page size", value: info.paperLabel },
        ],
      };
    } catch {
      return {
        text: `Opened locally: ${f.name} (${kb} KB)\nMode: PDF Reader`,
        stats: [
          { label: "File", value: f.name },
          { label: "Size", value: `${kb} KB` },
          { label: "Mode", value: "PDF Reader" },
        ],
      };
    }
  },
};
