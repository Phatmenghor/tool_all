import { excelToPdf, pptxToPdf, wordToPdf } from "./office-to-pdf";
import type { ClientTool } from "@/tools/types";
import type { ExtractedPdfTable } from "@/tools/engines/extract-pdf-tables";

export interface PdfToolOptionField {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "select" | "checkbox" | "color";
  default?: string | number | boolean;
  placeholder?: string;
  /** Small grey help line under the field. */
  help?: string;
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
}
import { compressPdf, type CompressLevel } from "./compress-engine";
import { COMMON_WATERMARK_STYLE_OPTIONS, PAGE_NUMBER_FORMATS, WATERMARK_FONT_OPTIONS, type WatermarkFont } from "./watermark-styles";
import {
  addHeadersAndFootersToPdf,
  HEADER_FOOTER_SLOTS,
  addImageOverlayToPdf,
  addPageNumbersToPdf,
  addTextOverlayToPdf,
  addWatermarkToPdf,
  removePdfMetadata,
  signPdfDocument, signPdfWithStamps,
} from "./annotate-engines";
import {
  compareTwoPdfs,
  extractPdfTextResult,
  imagesToPdf,
  pdfToCsvTablesResult,
  pdfToImagesResult,
  pdfToJsonResult,
  pdfToMarkdownResult,
  textToPdf,
  viewPdfMetadataReport,
} from "./extract-convert-engines";
import { markdownToPdf, pdfToDocxResult, pdfToHtmlResult, pdfToPptxResult, pdfToXlsxResult, tiffToPdf } from "./convert-extra-engines";
import {
  cropPdfPages,
  deletePdfPages,
  extractPdfPages,
  mergePdfs,
  rearrangePdfPages,
  resizePdfPages,
  reversePdfPages,
  rotatePdfPages,
  splitPdf,
  splitPdfByFileSize,
  splitPdfByPageCount,
  splitPdfIntoParts,
  type GeneratedPdfOutput,
} from "./organize-engines";
import {
  IMAGE_ORIENTATION_OPTIONS,
  ORIENTATION_OPTIONS,
  PAGE_SIZE_OPTIONS,
  buildZipArchive,
  inspectPdfSummary,
  roundImageCorners,
  stemOf,
  type PaperSizePreset,
  type RenderedPageImage,
} from "./pdf-shared";
import {
  fillPdfAcroForms,
  flattenPdfAcroForms,
  protectPdfWithPassword,
  unlockProtectedPdf,
} from "./security-forms-engines";

export type PdfInputKind = "pdf" | "images" | "text" | "compare";

export type BatchResultItem =
  | {
      id: string;
      kind: "pdf";
      sourceName: string;
      outputName: string;
      blob: Blob;
      pageCount: number;
      sizeBytes: number;
      summary?: string;
    }
  | {
      id: string;
      kind: "images";
      sourceName: string;
      outputName: string;
      images: RenderedPageImage[];
      zipBlob: Blob;
      sizeBytes: number;
      /** Noun shown after the count, e.g. "image(s) found". Defaults to "rendered page(s)". */
      unitLabel?: string;
    }
  | {
      id: string;
      kind: "text";
      sourceName: string;
      outputName: string;
      text: string;
      blob: Blob;
      mimeLabel: string;
      sizeBytes: number;
    }
  | {
      id: string;
      kind: "file";
      sourceName: string;
      outputName: string;
      blob: Blob;
      /** Short type label, e.g. "Excel" or "PowerPoint". */
      mimeLabel: string;
      sizeBytes: number;
      summary?: string;
    }
  | {
      id: string;
      kind: "json";
      sourceName: string;
      outputName: string;
      json: Record<string, unknown>;
      text: string;
      blob: Blob;
      sizeBytes: number;
    }
    | {
      id: string;
      kind: "tables";
      sourceName: string;
      outputName: string;
      tables: ExtractedPdfTable[];
      baseName: string;
    }
  | {
      id: string;
      kind: "comparison";
      sourceName: string;
      outputName: string;
      comparison: Awaited<ReturnType<typeof compareTwoPdfs>>;
      blob: Blob;
      sizeBytes: number;
    };

export interface BatchQueueEntry {
  file: File;
  password?: string;
}

export interface BatchExecutionContext {
  items: BatchQueueEntry[];
  values: Record<string, unknown>;
  overlayFile?: File | null;
  signatureBlob?: Blob | null;
  pastedText?: string;
  formValues?: Record<string, string | boolean>;
  onProgress?: (pct: number) => void;
}

export interface MigratedPdfToolConfig {
  slug: string;
  inputKind: PdfInputKind;
  accept: string;
  dropPrompt: string;
  dropHint: string;
  submitLabel: string;
  minFiles?: number;
  maxFiles?: number;
  reorderable?: boolean;
  needsOverlayImage?: boolean;
  /** Shows the on-page text placer (drag to position, corner to size) for the text / xPercent / yPercent / fontSize options. */
  needsTextPlacer?: boolean;
  /** Shows the header / footer page preview with draggable top / bottom / left / right margin guides. */
  needsHeaderFooterPlacer?: boolean;
  /** Shows the crop page preview (top / right / bottom / left keys) with draggable edges. */
  needsCropPlacer?: boolean;
  /** Shows the watermark style gallery (mini pages) above the options. */
  needsWatermarkStyles?: boolean;
  /** Shows the split planner (mode cards, one focused input, live "will create" summary). */
  needsSplitPlanner?: boolean;
  /** Visual page chooser. `key` is the value it fills; select = click pages, order = drag pages. */
  pagePicker?: { mode: "select" | "order"; key: string; verb: string; blankMeansAll?: boolean };
  /** Shows the real-page live preview with the page number (drag to place, any page). */
  needsPageNumberPreview?: boolean;
  needsSignature?: boolean;
  needsFormFields?: boolean;
  allowsPastedText?: boolean;
  options: PdfToolOptionField[];
  runBatch: (ctx: BatchExecutionContext) => Promise<BatchResultItem[]>;
}

/** Text-style tools: convert every uploaded file AND the pasted text (as its own output), in that order. */
async function filesAndPasted(
  items: unknown[],
  pastedText: string | undefined,
  onProgress: ((pct: number) => void) | undefined,
  emptyMessage: string,
  fromPasted: (body: string) => Promise<BatchResultItem>,
  fromFiles: () => Promise<BatchResultItem[]>,
): Promise<BatchResultItem[]> {
  const body = (pastedText ?? "").trim();
  if (items.length === 0 && !body) throw new Error(emptyMessage);
  const out = items.length > 0 ? await fromFiles() : [];
  if (body) {
    onProgress?.(items.length > 0 ? 95 : 60);
    out.push(await fromPasted(body));
  }
  onProgress?.(100);
  return out;
}

const str = (v: unknown, fb = "") => (typeof v === "string" ? v : v == null ? fb : String(v));
const num = (v: unknown, fb: number) => {
  if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) return fb; // empty field = default
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fb;
};
const bool = (v: unknown, fb = false) =>
  typeof v === "boolean" ? v : v === "true" ? true : v === "false" ? false : fb;

function pdfOut(id: string, sourceName: string, out: GeneratedPdfOutput): BatchResultItem {
  return {
    id,
    kind: "pdf",
    sourceName,
    outputName: out.filename,
    blob: out.blob,
    pageCount: out.pageCount,
    sizeBytes: out.blob.size,
    summary: out.summary,
  };
}

/**
 * Helper to execute per-item PDF batch loops cleanly with 1-100% progress.
 */
async function mapPdfBatch(
  items: BatchQueueEntry[],
  onProgress: ((pct: number) => void) | undefined,
  fn: (entry: BatchQueueEntry, index: number) => Promise<BatchResultItem | BatchResultItem[]>,
): Promise<BatchResultItem[]> {
  const results: BatchResultItem[] = [];
  for (let i = 0; i < items.length; i++) {
    onProgress?.(Math.max(1, Math.round((i / items.length) * 95)));
    const produced = await fn(items[i], i);
    if (Array.isArray(produced)) results.push(...produced);
    else results.push(produced);
    onProgress?.(Math.min(99, Math.round(((i + 1) / items.length) * 98)));
  }
  onProgress?.(100);
  return results;
}

function requirePages(v: unknown): string {
  const s = str(v).trim();
  if (!s) throw new Error("Pick at least one page first.");
  return s;
}

export const MIGRATED_PDF_TOOLS: Record<string, MigratedPdfToolConfig> = {
  "merge-pdf": {
    slug: "merge-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop multiple PDF files to merge in order",
    dropHint: "Upload 2 or more PDF files — runs locally on your device",
    submitLabel: "Merge PDFs",
    minFiles: 2,
    maxFiles: 100,
    reorderable: true,
    options: [
      { key: "outputName", label: "Output filename", type: "text", default: "merged.pdf", placeholder: "merged.pdf" },
    ],
    runBatch: async ({ items, values, onProgress }) => {
      const out = await mergePdfs(items, str(values.outputName, "merged.pdf"), onProgress);
      return [pdfOut("merged", items.map((x) => x.file.name).join(" + "), out)];
    },
  },

  "split-pdf": {
    slug: "split-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDF files to split",
    dropHint: "Split by page, groups, equal parts, custom ranges or file size",
    submitLabel: "Split PDF",
    needsSplitPlanner: true,
    options: [],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const mode = str(values.mode, "every-page");
        let parts: Awaited<ReturnType<typeof splitPdf>>;
        if (mode === "every-n") parts = await splitPdfByPageCount(entry.file, num(values.every, 2), entry.password);
        else if (mode === "parts") parts = await splitPdfIntoParts(entry.file, num(values.parts, 2), entry.password);
        else if (mode === "size") parts = await splitPdfByFileSize(entry.file, num(values.maxMb, 2), entry.password);
        else if (mode === "ranges") parts = await splitPdf(entry.file, { mode: "ranges", ranges: str(values.ranges), password: entry.password });
        else parts = await splitPdf(entry.file, { mode: "every-page", password: entry.password });
        return parts.map((p, k) => pdfOut(`split-${idx}-${k}`, entry.file.name, p));
      }),
  },

  "word-to-pdf": {
    slug: "word-to-pdf",
    inputKind: "images",
    accept: ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    dropPrompt: "Drop one or more Word (.docx) files",
    dropHint: "Converted in your browser. Older .doc files are not supported",
    submitLabel: "Convert to PDF",
    maxFiles: 50,
    options: [],
    runBatch: async ({ items, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => pdfOut(`word2pdf-${idx}`, entry.file.name, await wordToPdf(entry.file, entry.file.name))),
  },

  "powerpoint-to-pdf": {
    slug: "powerpoint-to-pdf",
    inputKind: "images",
    accept: ".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation",
    dropPrompt: "Drop one or more PowerPoint (.pptx) files",
    dropHint: "Converted in your browser. Older .ppt files are not supported",
    submitLabel: "Convert to PDF",
    maxFiles: 50,
    options: [],
    runBatch: async ({ items, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => pdfOut(`ppt2pdf-${idx}`, entry.file.name, await pptxToPdf(entry.file, entry.file.name))),
  },

  "excel-to-pdf": {
    slug: "excel-to-pdf",
    inputKind: "images",
    accept: ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    dropPrompt: "Drop one or more Excel (.xlsx) files",
    dropHint: "Converted in your browser. Every sheet becomes pages; wide sheets turn landscape",
    submitLabel: "Convert to PDF",
    maxFiles: 50,
    options: [],
    runBatch: async ({ items, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => pdfOut(`excel2pdf-${idx}`, entry.file.name, await excelToPdf(entry.file, entry.file.name))),
  },

  "pdf-to-word": {
    slug: "pdf-to-word",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to convert to Word (.docx)",
    dropHint: "Extracts text, tables and images cleanly into an editable .docx in your browser",
    submitLabel: "Convert to Word",
    maxFiles: 50,
    pagePicker: { mode: "select", key: "pages", verb: "convert", blankMeansAll: true },
    options: [
      { key: "includeImages", label: "Include images", type: "checkbox", default: true },
      { key: "pageBreaks", label: "Keep page breaks", type: "checkbox", default: true },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await pdfToDocxResult(entry.file, {
          pages: str(values.pages),
          includeImages: bool(values.includeImages, true),
          pageBreaks: bool(values.pageBreaks, true),
          password: entry.password,
        });
        return {
          id: `docx-${idx}`,
          kind: "file",
          sourceName: entry.file.name,
          outputName: res.filename,
          blob: res.blob,
          sizeBytes: res.blob.size,
          mimeLabel: "DOCX",
          summary: `${res.pages} page${res.pages === 1 ? "" : "s"}${res.tables > 0 ? ` · ${res.tables} table${res.tables === 1 ? "" : "s"}` : ""}${res.images > 0 ? ` · ${res.images} image${res.images === 1 ? "" : "s"}` : ""}`,
        };
      }),
  },

  "pdf-to-excel": {
    slug: "pdf-to-excel",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to convert to Excel",
    dropHint: "Each detected table becomes a worksheet in a real .xlsx file",
    submitLabel: "Convert to Excel",
    maxFiles: 50,
    pagePicker: { mode: "select", key: "pages", verb: "convert", blankMeansAll: true },
    options: [],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await pdfToXlsxResult(entry.file, { pages: str(values.pages), password: entry.password });
        return { id: `xlsx-${idx}`, kind: "file", sourceName: entry.file.name, outputName: res.filename, blob: res.blob, mimeLabel: "Excel", sizeBytes: res.blob.size, summary: `${res.sheets} sheet(s)` } as BatchResultItem;
      }),
  },

  "pdf-to-powerpoint": {
    slug: "pdf-to-powerpoint",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to convert to PowerPoint",
    dropHint: "One slide per page, sized like the page, built in your browser",
    submitLabel: "Convert to PowerPoint",
    maxFiles: 50,
    pagePicker: { mode: "select", key: "pages", verb: "convert", blankMeansAll: true },
    options: [
      { key: "dpi", label: "Quality", type: "select", default: "150", options: [{ value: "100", label: "100 DPI (small)" }, { value: "150", label: "150 DPI" }, { value: "200", label: "200 DPI (sharp)" }] },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await pdfToPptxResult(entry.file, { dpi: num(values.dpi, 150), pages: str(values.pages), password: entry.password });
        return { id: `pptx-${idx}`, kind: "file", sourceName: entry.file.name, outputName: res.filename, blob: res.blob, mimeLabel: "PowerPoint", sizeBytes: res.blob.size, summary: `${res.slides} slide(s)` } as BatchResultItem;
      }),
  },

  "pdf-to-jpg": {
    slug: "pdf-to-jpg",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to render as JPG images",
    dropHint: "Renders pages cleanly in your browser and packages a ZIP",
    submitLabel: "Convert to JPG",
    pagePicker: { mode: "select", key: "pages", verb: "convert", blankMeansAll: true },
    options: [
      {
        key: "dpi",
        label: "Resolution",
        type: "select",
        default: "150",
        options: [
          { value: "72", label: "72 DPI (Screen)" },
          { value: "150", label: "150 DPI (Standard)" },
          { value: "300", label: "300 DPI (High quality)" },
        ],
      },
      { key: "quality", label: "JPEG quality (%)", type: "number", default: 90, min: 20, max: 100 },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const imgs = await pdfToImagesResult(entry.file, "jpeg", {
          dpi: num(values.dpi, 150),
          quality: num(values.quality, 90),
          pages: str(values.pages),
          password: entry.password,
        });
        const zipBlob = await buildZipArchive(imgs.map((im) => ({ name: im.filename, data: im.blob })));
        return { id: `jpg-${idx}`, kind: "images", sourceName: entry.file.name, outputName: `${stemOf(entry.file.name)}_jpg.zip`, images: imgs, zipBlob, sizeBytes: zipBlob.size };
      }),
  },

  "pdf-to-png": {
    slug: "pdf-to-png",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to render as PNG images",
    dropHint: "Lossless PNG page renders packaged into a ZIP",
    submitLabel: "Convert to PNG",
    pagePicker: { mode: "select", key: "pages", verb: "convert", blankMeansAll: true },
    options: [
      {
        key: "dpi",
        label: "Resolution",
        type: "select",
        default: "150",
        options: [
          { value: "72", label: "72 DPI (Screen)" },
          { value: "150", label: "150 DPI (Standard)" },
          { value: "300", label: "300 DPI (High quality)" },
        ],
      },
      { key: "quality", label: "PNG quality (%)", type: "number", default: 90, min: 20, max: 100 },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const imgs = await pdfToImagesResult(entry.file, "png", {
          dpi: num(values.dpi, 150),
          quality: num(values.quality, 90),
          pages: str(values.pages),
          password: entry.password,
        });
        const zipBlob = await buildZipArchive(imgs.map((im) => ({ name: im.filename, data: im.blob })));
        return { id: `png-${idx}`, kind: "images", sourceName: entry.file.name, outputName: `${stemOf(entry.file.name)}_png.zip`, images: imgs, zipBlob, sizeBytes: zipBlob.size };
      }),
  },

  "jpg-to-pdf": {
    slug: "jpg-to-pdf",
    inputKind: "images",
    accept: ".jpg,.jpeg,image/jpeg",
    dropPrompt: "Drop one or more JPG images",
    dropHint: "Combine into one PDF or save individual PDFs locally",
    submitLabel: "Create PDF from JPGs",
    reorderable: true,
    options: [
      {
        key: "pageSize",
        label: "Page size",
        type: "select",
        default: "A4",
        options: [...PAGE_SIZE_OPTIONS, { value: "fit", label: "Fit to each image" }],
      },
      { key: "orientation", label: "Orientation", type: "select", default: "auto", options: IMAGE_ORIENTATION_OPTIONS },
      { key: "margin", label: "Margin (pt)", type: "number", default: 16, min: 0, max: 72 },
      { key: "combine", label: "Combine all images into one PDF", type: "checkbox", default: true },
    ],
    runBatch: async ({ items, values, onProgress }) => {
      const outs = await imagesToPdf(
        items.map((x) => x.file),
        { pageSize: str(values.pageSize, "A4") as PaperSizePreset, orientation: str(values.orientation, "auto"), margin: num(values.margin, 16), combine: bool(values.combine, true) },
        onProgress,
      );
      return outs.map((o, idx) => pdfOut(`j2p-${idx}`, items[idx]?.file.name ?? "images", o));
    },
  },

  "png-to-pdf": {
    slug: "png-to-pdf",
    inputKind: "images",
    accept: ".png,image/png",
    dropPrompt: "Drop one or more PNG images",
    dropHint: "Combine into one PDF or export one PDF per PNG locally",
    submitLabel: "Create PDF from PNGs",
    reorderable: true,
    options: [
      {
        key: "pageSize",
        label: "Page size",
        type: "select",
        default: "A4",
        options: [...PAGE_SIZE_OPTIONS, { value: "fit", label: "Fit to each image" }],
      },
      { key: "orientation", label: "Orientation", type: "select", default: "auto", options: IMAGE_ORIENTATION_OPTIONS },
      { key: "margin", label: "Margin (pt)", type: "number", default: 16, min: 0, max: 72 },
      { key: "combine", label: "Combine all images into one PDF", type: "checkbox", default: true },
    ],
    runBatch: async ({ items, values, onProgress }) => {
      const outs = await imagesToPdf(
        items.map((x) => x.file),
        { pageSize: str(values.pageSize, "A4") as PaperSizePreset, orientation: str(values.orientation, "auto"), margin: num(values.margin, 16), combine: bool(values.combine, true) },
        onProgress,
      );
      return outs.map((o, idx) => pdfOut(`p2p-${idx}`, items[idx]?.file.name ?? "images", o));
    },
  },

  "rotate-pdf": {
    slug: "rotate-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to rotate",
    dropHint: "Lossless rotation for all pages or specific page ranges",
    submitLabel: "Rotate PDF",
    pagePicker: { mode: "select", key: "pages", verb: "rotate", blankMeansAll: true },
    options: [
      {
        key: "angle",
        label: "Rotation angle",
        type: "select",
        default: "90",
        options: [
          { value: "90", label: "90° clockwise" },
          { value: "180", label: "180° flip" },
          { value: "270", label: "90° counter-clockwise (270°)" },
        ],
      },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const ang = num(values.angle, 90);
        const angle = (ang === 180 ? 180 : ang === 270 ? 270 : 90) as 90 | 180 | 270;
        return pdfOut(
          `rot-${idx}`,
          entry.file.name,
          await rotatePdfPages(entry.file, { angle, pages: str(values.pages), password: entry.password }),
        );
      }),
  },

  "delete-pdf-pages": {
    slug: "delete-pdf-pages",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to remove pages from",
    dropHint: "Remove several pages at once, e.g. 1, 2, 3 or 2, 4-6",
    submitLabel: "Remove pages",
    pagePicker: { mode: "select", key: "pages", verb: "remove" },
    options: [],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(`del-${idx}`, entry.file.name, await deletePdfPages(entry.file, requirePages(values.pages), entry.password)),
      ),
  },

  "extract-pdf-pages": {
    slug: "extract-pdf-pages",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to extract pages from",
    dropHint: "Keep several pages at once, e.g. 1, 2, 3 or 1-3, 5",
    submitLabel: "Extract pages",
    pagePicker: { mode: "select", key: "pages", verb: "extract" },
    options: [],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(`ext-${idx}`, entry.file.name, await extractPdfPages(entry.file, requirePages(values.pages), entry.password)),
      ),
  },

  "rearrange-pdf-pages": {
    slug: "rearrange-pdf-pages",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to reorder pages",
    dropHint: "Enter new page order (blank reverses all pages)",
    submitLabel: "Rearrange pages",
    pagePicker: { mode: "order", key: "order", verb: "move" },
    options: [],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(`rearr-${idx}`, entry.file.name, await rearrangePdfPages(entry.file, str(values.order), entry.password)),
      ),
  },

  "watermark-pdf": {
    slug: "watermark-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to add a watermark",
    dropHint: "Crisp vector watermark locally. Multi-PDF supported",
    submitLabel: "Add watermark",
    needsWatermarkStyles: true,
    options: [
      { key: "text", label: "Watermark text", type: "text", default: "CONFIDENTIAL", placeholder: "CONFIDENTIAL" },
      {
        key: "style",
        label: "Watermark style",
        type: "select",
        default: "diagonal",
        options: COMMON_WATERMARK_STYLE_OPTIONS,
      },
      {
        key: "font",
        label: "Font",
        type: "select",
        default: "sans",
        options: WATERMARK_FONT_OPTIONS,
      },
      { key: "fontSize", label: "Text size (pt)", type: "number", default: 44, min: 12, max: 120 },
      { key: "opacity", label: "Opacity (%)", type: "number", default: 35, min: 5, max: 100, step: 1 },
      { key: "colorHex", label: "Colour", type: "color", default: "#64748b" },
      { key: "rotation", label: "Angle (degrees)", type: "number", default: 45, min: -180, max: 180, step: 1 },
      { key: "shadow", label: "Drop shadow", type: "checkbox", default: true },
      { key: "outline", label: "Text outline", type: "checkbox", default: false },
      { key: "outlineColor", label: "Outline colour", type: "color", default: "#000000" },
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-3" },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(
          `wm-${idx}`,
          entry.file.name,
          await addWatermarkToPdf(entry.file, {
            text: str(values.text, "CONFIDENTIAL"),
            style: typeof values.style === "string" ? values.style : undefined,
            styles: typeof values.styles === "string" && values.styles ? values.styles.split(",") : undefined,
            layout: str(values.layout, "diagonal") as "diagonal" | "center" | "tiled",
            font: str(values.font, "sans") as WatermarkFont,
            fontSize: num(values.fontSize, 44),
            opacity: num(values.opacity, 35),
            rotation: values.rotation === undefined || values.rotation === "" ? undefined : num(values.rotation, 45),
            colorHex: str(values.colorHex, "#64748b"),
            shadow: values.shadow !== false,
            outline: values.outline === true,
            outlineColor: str(values.outlineColor, "#000000"),
            offsetX: num(values.offsetX, 0),
            offsetY: num(values.offsetY, 0),
            pages: str(values.pages),
            password: entry.password,
          }),
        ),
      ),
  },

  "add-page-numbers": {
    slug: "add-page-numbers",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to add page numbers",
    dropHint: "Multi-PDF batch numbering on device",
    submitLabel: "Add page numbers",
    needsPageNumberPreview: true,
    options: [
      {
        key: "position",
        label: "Position",
        type: "select",
        default: "bottom-center",
        options: [
          { value: "bottom-center", label: "Bottom center" },
          { value: "bottom-right", label: "Bottom right" },
          { value: "bottom-left", label: "Bottom left" },
          { value: "top-center", label: "Top center" },
          { value: "top-right", label: "Top right" },
          { value: "top-left", label: "Top left" },
        ],
      },
      {
        key: "format",
        label: "Number format",
        type: "select",
        default: "n-of-total",
        options: PAGE_NUMBER_FORMATS,
      },
      { key: "fontSize", label: "Font size (pt)", type: "number", default: 11, min: 6, max: 36 },
      { key: "colorHex", label: "Color", type: "color", default: "#2e2e38" },
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 2-last" },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(
          `num-${idx}`,
          entry.file.name,
          await addPageNumbersToPdf(entry.file, {
            position: str(values.position, "bottom-center") as Parameters<typeof addPageNumbersToPdf>[1]["position"],
            format: str(values.format, "n-of-total"),
            startNumber: num(values.startNumber, 1),
            fontSize: num(values.fontSize, 11),
            colorHex: str(values.colorHex, "#2e2e38"),
            margin: num(values.margin, 24),
            offsetX: num(values.offsetX, 0),
            offsetY: num(values.offsetY, 0),
            pages: str(values.pages),
            password: entry.password,
          }),
        ),
      ),
  },

  "protect-pdf": {
    slug: "protect-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to lock with a password",
    dropHint: "Encrypted directly in your browser — your password never leaves your device",
    submitLabel: "Protect PDF",
    options: [
      { key: "userPassword", label: "Open password", type: "text", default: "", placeholder: "Enter password", required: true },
      { key: "ownerPassword", label: "Owner password (optional)", type: "text", default: "", placeholder: "Optional permissions password" },
      { key: "allowPrinting", label: "Allow printing", type: "checkbox", default: true },
      { key: "allowCopying", label: "Allow copying text", type: "checkbox", default: false },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(
          `prot-${idx}`,
          entry.file.name,
          await protectPdfWithPassword(entry.file, {
            userPassword: str(values.userPassword),
            ownerPassword: str(values.ownerPassword),
            allowPrinting: bool(values.allowPrinting, true),
            allowCopying: bool(values.allowCopying, false),
            sourcePassword: entry.password,
          }),
        ),
      ),
  },

  "unlock-pdf": {
    slug: "unlock-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop a password-protected PDF",
    dropHint: "Enter its password once and get a copy that opens without one. Runs in your browser; the password never leaves your device.",
    submitLabel: "Remove password",
    options: [],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(
          `unlock-${idx}`,
          entry.file.name,
          await unlockProtectedPdf(entry.file, entry.password ?? ""),
        ),
      ),
  },

  "compress-pdf": {
    slug: "compress-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to make smaller",
    dropHint: "Runs on your device. Nothing is uploaded",
    submitLabel: "Compress PDF",
    maxFiles: 50,
    options: [
      {
        key: "level",
        label: "Compression level",
        type: "select",
        default: "balanced",
        options: [
          { value: "light", label: "Light: lossless, same quality" },
          { value: "balanced", label: "Balanced: smaller, photos stay sharp" },
          { value: "strong", label: "Strong: smallest file, softer photos" },
        ],
        help: "Text, fonts and links are never changed. Only large embedded photos are recompressed.",
      },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(
          `compress-${idx}`,
          entry.file.name,
          await compressPdf(entry.file, { level: (str(values.level, "balanced") as CompressLevel), password: entry.password }),
        ),
      ),
  },

  "sign-pdf": {
    slug: "sign-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to sign",
    dropHint: "Draw, type or upload your signature, then drag it onto any page",
    submitLabel: "Sign PDF",
    needsSignature: true,
    options: [],
    runBatch: async ({ items, values, onProgress }) => {
      const perFile = Array.isArray(values.signStamps) ? (values.signStamps as { page: number; x: number; y: number; w: number; ratio?: number; file: Blob }[][]) : [];
      return mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(
          `sign-${idx}`,
          entry.file.name,
          await signPdfWithStamps(entry.file, (perFile[idx] ?? []).map((s) => ({ page: s.page, x: s.x, y: s.y, w: s.w, ratio: s.ratio, image: s.file })), entry.password),
        ),
      );
    },
  },
};

export const MIGRATED_PDF_SLUGS = Object.keys(MIGRATED_PDF_TOOLS).sort();

/** Builds ClientTool descriptor for CLIENT_TOOL_REGISTRY + client-manifest generation. */
export function buildMigratedClientTool(slug: string): ClientTool {
  const cfg = MIGRATED_PDF_TOOLS[slug];
  return {
    engineCode: slug,
    fileAccept: cfg.accept,
    hideTextInput: !cfg.allowsPastedText,
    run: async ({ files, text, options }) => {
      const list = files ?? [];
      if (list.length === 0 && !cfg.allowsPastedText) {
        throw new Error("Please choose a file first.");
      }
      const out = await cfg.runBatch({
        items: list.map((file) => ({ file })),
        values: options ?? {},
        pastedText: text,
      });
      const first = out[0];
      if (!first) return { text: "" };
      if (first.kind === "pdf") {
        return {
          file: { name: first.outputName, content: first.blob, mime: "application/pdf" },
          text: `${first.outputName} (${first.pageCount} pages)`,
        };
      }
      if (first.kind === "text") {
        return { file: { name: first.outputName, content: first.blob, mime: "text/plain" }, text: first.text };
      }
      if (first.kind === "json") {
        return { file: { name: first.outputName, content: first.blob, mime: "application/json" }, text: first.text };
      }
      if (first.kind === "file") {
        return { file: { name: first.outputName, content: first.blob, mime: first.blob.type || "application/octet-stream" }, text: `${first.outputName}${first.summary ? ` (${first.summary})` : ""}` };
      }
      if (first.kind === "images") {
        return { file: { name: first.outputName, content: first.zipBlob, mime: "application/zip" }, text: `${first.images.length} image(s)` };
      }
      if (first.kind === "comparison") {
        return {
          file: { name: first.outputName, content: first.blob, mime: "application/json" },
          text: JSON.stringify(first.comparison, null, 2),
        };
      }
      return { text: JSON.stringify(first.tables, null, 2) };
    },
  };
}
