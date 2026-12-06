import JSZip from "jszip";
import { PDFDocument } from "@cantoo/pdf-lib";
import { clampPercent } from "@/lib/progress";
import type { ClientTool } from "@/tools/types";

export class PdfPasswordRequiredError extends Error {
  constructor(message = "This PDF requires a password to open.") {
    super(message);
    this.name = "PdfPasswordRequiredError";
  }
}

export interface PdfMetadataFields {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
}

export type EmptyFieldMode = "merge" | "replace";

export interface InspectedPdfInfo {
  pageCount: number;
  current: PdfMetadataFields;
}

export interface ProcessedPdfItem {
  id: string;
  originalName: string;
  outputName: string;
  blob: Blob;
  sizeBytes: number;
  pageCount: number;
  metadata: PdfMetadataFields;
}

export const EMPTY_METADATA: PdfMetadataFields = {
  title: "",
  author: "",
  subject: "",
  keywords: "",
  creator: "",
  producer: "",
};

const stemOf = (name: string) => name.replace(/\.pdf$/i, "").trim() || "document";

function readDocFields(doc: PDFDocument): PdfMetadataFields {
  return {
    title: doc.getTitle() ?? "",
    author: doc.getAuthor() ?? "",
    subject: doc.getSubject() ?? "",
    keywords: doc.getKeywords() ?? "",
    creator: doc.getCreator() ?? "",
    producer: doc.getProducer() ?? "",
  };
}

function parseKeywords(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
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

/** Reads page count and current Info-dictionary properties directly in the browser (no server upload). */
export async function inspectPdfMetadata(file: File, password?: string): Promise<InspectedPdfInfo> {
  const doc = await loadPdfDocument(file, password);
  return {
    pageCount: doc.getPageCount(),
    current: readDocFields(doc),
  };
}

/**
 * Updates Title, Author, Subject, Keywords, Creator, and Producer directly on-device via @cantoo/pdf-lib.
 * - Handles unencrypted and owner-encrypted PDFs automatically, plus password-locked PDFs when unlocked.
 * - "merge": only overwrites fields with non-empty values (keeps existing properties for blank fields).
 * - "replace": writes all 6 fields, clearing any field left blank.
 */
export async function updatePdfMetadata(
  file: File,
  patch: PdfMetadataFields,
  mode: EmptyFieldMode = "merge",
  password?: string,
): Promise<Omit<ProcessedPdfItem, "id">> {
  const doc = await loadPdfDocument(file, password);
  const replace = mode === "replace";

  const title = patch.title.trim();
  const author = patch.author.trim();
  const subject = patch.subject.trim();
  const keywords = patch.keywords.trim();
  const creator = patch.creator.trim();
  const producer = patch.producer.trim();

  if (title || replace) doc.setTitle(title);
  if (author || replace) doc.setAuthor(author);
  if (subject || replace) doc.setSubject(subject);
  if (keywords || replace) doc.setKeywords(keywords ? parseKeywords(keywords) : []);
  if (creator || replace) doc.setCreator(creator);
  if (producer || replace) doc.setProducer(producer);

  doc.setModificationDate(new Date());

  // Disable object streams so Info-dictionary entries remain universally readable (Chrome, macOS Preview, Acrobat, PyMuPDF).
  const outBytes = await doc.save({ useObjectStreams: false });
  const blob = new Blob([outBytes.slice()], { type: "application/pdf" });
  const metadata = readDocFields(doc);

  return {
    originalName: file.name,
    outputName: `${stemOf(file.name)}_metadata.pdf`,
    blob,
    sizeBytes: blob.size,
    pageCount: doc.getPageCount(),
    metadata,
  };
}

/** Packages all processed PDFs into one downloadable ZIP archive, deduplicating colliding output filenames. */
export async function buildMetadataZip(items: ProcessedPdfItem[], onProgress?: (pct: number) => void): Promise<Blob> {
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

export const pdfMetadataEditor: ClientTool = {
  engineCode: "pdf-metadata-editor",
  hideTextInput: true,
  fileAccept: ".pdf",
  async run({ options, files }) {
    if (!files || files.length === 0) {
      throw new Error("Select at least one PDF file.");
    }
    const patch: PdfMetadataFields = {
      title: String(options.title ?? ""),
      author: String(options.author ?? ""),
      subject: String(options.subject ?? ""),
      keywords: String(options.keywords ?? ""),
      creator: String(options.creator ?? ""),
      producer: String(options.producer ?? ""),
    };
    const mode: EmptyFieldMode = options.mode === "replace" ? "replace" : "merge";
    const first = await updatePdfMetadata(files[0], patch, mode);
    if (files.length === 1) {
      return {
        text: `Updated ${first.outputName} (${first.pageCount} pages)`,
        file: { name: first.outputName, content: first.blob, mime: "application/pdf" },
        meta: first.metadata as unknown as Record<string, unknown>,
      };
    }
    const processed: ProcessedPdfItem[] = [{ id: "0", ...first }];
    for (let i = 1; i < files.length; i++) {
      processed.push({ id: String(i), ...(await updatePdfMetadata(files[i], patch, mode)) });
    }
    const zipBlob = await buildMetadataZip(processed);
    return {
      text: `Updated ${processed.length} PDF files.`,
      file: { name: "pdf-metadata-updated.zip", content: zipBlob, mime: "application/zip" },
    };
  },
};
