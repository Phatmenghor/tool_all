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
import {
  addHeadersAndFootersToPdf,
  HEADER_FOOTER_SLOTS,
  addImageOverlayToPdf,
  addPageNumbersToPdf,
  addTextOverlayToPdf,
  addWatermarkToPdf,
  removePdfMetadata,
  signPdfDocument,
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
import type { SvgPageMode } from "./svg-engine";
import { markdownToPdf, pdfToHtmlResult, pdfToPptxResult, pdfToXlsxResult, tiffToPdf } from "./convert-extra-engines";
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
    dropHint: "Split each PDF into pages or custom page ranges",
    submitLabel: "Split PDF",
    options: [
      {
        key: "mode",
        label: "Split mode",
        type: "select",
        default: "every-page",
        options: [
          { value: "every-page", label: "Every page (1 PDF per page)" },
          { value: "ranges", label: "By semicolon ranges (e.g. 1-2; 3-4)" },
        ],
      },
      { key: "ranges", label: "Page ranges", type: "text", default: "", placeholder: "1-2; 3-4" },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const parts = await splitPdf(entry.file, {
          mode: str(values.mode, "every-page") === "ranges" ? "ranges" : "every-page",
          ranges: str(values.ranges),
          password: entry.password,
        });
        return parts.map((p, k) => pdfOut(`split-${idx}-${k}`, entry.file.name, p));
      }),
  },

  "split-pdf-by-page-count": {
    slug: "split-pdf-by-page-count",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to split by page count",
    dropHint: "Creates chunks of N pages each — multi-PDF supported",
    submitLabel: "Split by pages",
    options: [{ key: "pagesPerFile", label: "Pages per file", type: "number", default: 2, min: 1, max: 500 }],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const parts = await splitPdfByPageCount(entry.file, num(values.pagesPerFile, 2), entry.password);
        return parts.map((p, k) => pdfOut(`split-cnt-${idx}-${k}`, entry.file.name, p));
      }),
  },

  "split-pdf-by-file-size": {
    slug: "split-pdf-by-file-size",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to split by size",
    dropHint: "Each output chunk stays under your target MB limit",
    submitLabel: "Split by size",
    options: [{ key: "maxMb", label: "Max size per file (MB)", type: "number", default: 2, min: 0.1, max: 200, step: 0.5 }],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const parts = await splitPdfByFileSize(entry.file, num(values.maxMb, 2), entry.password);
        return parts.map((p, k) => pdfOut(`split-sz-${idx}-${k}`, entry.file.name, p));
      }),
  },

  "delete-pdf-pages": {
    slug: "delete-pdf-pages",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to remove pages from",
    dropHint: "Remove several pages at once, e.g. 1, 2, 3 or 2, 4-6",
    submitLabel: "Remove pages",
    options: [{ key: "pages", label: "Pages to remove", type: "text", default: "1", placeholder: "e.g. 1, 2, 3 or 2, 4-6", help: "Type several pages separated by commas (1, 2, 3), a dash for a range (4-6), and \"last\" for the final page. Example: 1, 3, 5-7, last" }],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(`del-${idx}`, entry.file.name, await deletePdfPages(entry.file, str(values.pages, "1"), entry.password)),
      ),
  },

  "extract-pdf-pages": {
    slug: "extract-pdf-pages",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to extract pages from",
    dropHint: "Keep several pages at once, e.g. 1, 2, 3 or 1-3, 5",
    submitLabel: "Extract pages",
    options: [{ key: "pages", label: "Pages to extract", type: "text", default: "1", placeholder: "e.g. 1, 2, 3 or 1-3, 5", help: "Type several pages separated by commas (1, 2, 3), a dash for a range (1-3), and \"last\" for the final page. Example: 1, 3, 5-7, last" }],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(`ext-${idx}`, entry.file.name, await extractPdfPages(entry.file, str(values.pages, "1"), entry.password)),
      ),
  },

  "rearrange-pdf-pages": {
    slug: "rearrange-pdf-pages",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to reorder pages",
    dropHint: "Enter new page order (blank reverses all pages)",
    submitLabel: "Rearrange pages",
    options: [{ key: "order", label: "Page order (e.g. 4, 2, 1, 3)", type: "text", default: "", placeholder: "Leave blank to reverse" }],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(`rearr-${idx}`, entry.file.name, await rearrangePdfPages(entry.file, str(values.order), entry.password)),
      ),
  },

  "reverse-pdf-pages": {
    slug: "reverse-pdf-pages",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to reverse page order",
    dropHint: "Batch reverse pages locally with zero server upload",
    submitLabel: "Reverse pages",
    options: [],
    runBatch: async ({ items, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(`rev-${idx}`, entry.file.name, await reversePdfPages(entry.file, entry.password)),
      ),
  },

  "rotate-pdf": {
    slug: "rotate-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to rotate",
    dropHint: "Lossless rotation for all pages or specific page ranges",
    submitLabel: "Rotate PDF",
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
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1, 3-5" },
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

  "crop-pdf": {
    slug: "crop-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to trim margins",
    dropHint: "Drag the edges on the page preview to choose what to keep",
    submitLabel: "Crop PDF",
    needsCropPlacer: true,
    options: [
      { key: "top", label: "Top trim (pt)", type: "number", default: 24, min: 0, max: 300 },
      { key: "right", label: "Right trim (pt)", type: "number", default: 24, min: 0, max: 300 },
      { key: "bottom", label: "Bottom trim (pt)", type: "number", default: 24, min: 0, max: 300 },
      { key: "left", label: "Left trim (pt)", type: "number", default: 24, min: 0, max: 300 },
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "All pages, or 1 / 1-3 / 2,5" },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(
          `crop-${idx}`,
          entry.file.name,
          await cropPdfPages(entry.file, {
            top: num(values.top, 24),
            right: num(values.right, 24),
            bottom: num(values.bottom, 24),
            left: num(values.left, 24),
            pages: str(values.pages),
            password: entry.password,
          }),
        ),
      ),
  },

  "resize-pdf-pages": {
    slug: "resize-pdf-pages",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to resize pages",
    dropHint: "Scale pages proportionally onto A4, Letter, Legal, A3, or A5",
    submitLabel: "Resize pages",
    options: [
      {
        key: "targetSize",
        label: "Paper size",
        type: "select",
        default: "A4",
        options: PAGE_SIZE_OPTIONS,
      },
      {
        key: "orientation",
        label: "Orientation",
        type: "select",
        default: "auto",
        options: [
          { value: "auto", label: "Auto (match source)" },
          { value: "portrait", label: "Portrait" },
          { value: "landscape", label: "Landscape" },
        ],
      },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(
          `resize-${idx}`,
          entry.file.name,
          await resizePdfPages(entry.file, {
            targetSize: str(values.targetSize, "A4") as Exclude<PaperSizePreset, "fit">,
            orientation: str(values.orientation, "auto") as "auto" | "portrait" | "landscape",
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
        options: [
          { value: "n", label: "1, 2, 3" },
          { value: "n-of-total", label: "1 / 10" },
          { value: "page-n", label: "Page 1" },
        ],
      },
      { key: "startNumber", label: "Start from", type: "number", default: 1, min: 1, max: 9999 },
      { key: "fontSize", label: "Font size (pt)", type: "number", default: 11, min: 6, max: 36 },
      { key: "margin", label: "Edge margin (pt)", type: "number", default: 24, min: 8, max: 100 },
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
            format: str(values.format, "n-of-total") as "n" | "n-of-total" | "page-n",
            startNumber: num(values.startNumber, 1),
            fontSize: num(values.fontSize, 11),
            colorHex: str(values.colorHex, "#2e2e38"),
            margin: num(values.margin, 24),
            pages: str(values.pages),
            password: entry.password,
          }),
        ),
      ),
  },

  "add-headers-and-footers": {
    slug: "add-headers-and-footers",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to stamp headers & footers",
    dropHint: "Supports {page}, {pages}, and {filename} placeholders",
    submitLabel: "Apply headers & footers",
    needsHeaderFooterPlacer: true,
    options: [
      { key: "headerLeft", label: "Header left", type: "text", default: "", placeholder: "{filename}" },
      { key: "headerCenter", label: "Header center", type: "text", default: "", placeholder: "Document title" },
      { key: "headerRight", label: "Header right", type: "text", default: "", placeholder: "Draft" },
      { key: "footerLeft", label: "Footer left", type: "text", default: "", placeholder: "Company Name" },
      { key: "footerCenter", label: "Footer center", type: "text", default: "Page {page} of {pages}", placeholder: "Page {page} of {pages}" },
      { key: "footerRight", label: "Footer right", type: "text", default: "", placeholder: "2026" },
      { key: "fontSize", label: "Font size (pt)", type: "number", default: 10, min: 6, max: 32 },
      { key: "colorHex", label: "Text color", type: "color", default: "#3f3f46" },
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "All pages, or 1 / 1-3 / 2,5" },
      { key: "marginTop", label: "Top margin (pt)", type: "number", default: 24, min: 0, max: 200 },
      { key: "marginBottom", label: "Bottom margin (pt)", type: "number", default: 24, min: 0, max: 200 },
      { key: "marginLeft", label: "Left margin (pt)", type: "number", default: 36, min: 0, max: 200 },
      { key: "marginRight", label: "Right margin (pt)", type: "number", default: 36, min: 0, max: 200 },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(
          `hf-${idx}`,
          entry.file.name,
          await addHeadersAndFootersToPdf(entry.file, {
            headerLeft: str(values.headerLeft),
            headerCenter: str(values.headerCenter),
            headerRight: str(values.headerRight),
            footerLeft: str(values.footerLeft),
            footerCenter: str(values.footerCenter),
            footerRight: str(values.footerRight),
            fontSize: num(values.fontSize, 10),
            marginTop: num(values.marginTop, 24),
            marginBottom: num(values.marginBottom, 24),
            marginLeft: num(values.marginLeft, 36),
            marginRight: num(values.marginRight, 36),
            colorHex: str(values.colorHex, "#3f3f46"),
            slotStyles: Object.fromEntries(HEADER_FOOTER_SLOTS.map((k) => [k, { fontSize: num(values[`${k}Size`], 0) || undefined, colorHex: str(values[`${k}Color`], "") || undefined, bold: typeof values[`${k}Bold`] === "boolean" ? (values[`${k}Bold`] as boolean) : undefined }])),
            bold: values.bold === true,
            pages: str(values.pages, ""),
            opacity: 0.9,
            password: entry.password,
          }),
        ),
      ),
  },

  "watermark-pdf": {
    slug: "watermark-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to add a watermark",
    dropHint: "Crisp vector watermark locally — multi-PDF supported",
    submitLabel: "Add watermark",
    options: [
      { key: "text", label: "Watermark text", type: "text", default: "CONFIDENTIAL", placeholder: "CONFIDENTIAL" },
      {
        key: "layout",
        label: "Layout",
        type: "select",
        default: "diagonal",
        options: [
          { value: "diagonal", label: "Diagonal center" },
          { value: "center", label: "Horizontal center" },
          { value: "tiled", label: "Tiled grid" },
        ],
      },
      { key: "fontSize", label: "Font size (pt)", type: "number", default: 44, min: 12, max: 120 },
      { key: "opacity", label: "Opacity (0.05 – 1.0)", type: "number", default: 0.25, min: 0.05, max: 1, step: 0.05 },
      { key: "colorHex", label: "Color", type: "color", default: "#64748b" },
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-3" },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(
          `wm-${idx}`,
          entry.file.name,
          await addWatermarkToPdf(entry.file, {
            text: str(values.text, "CONFIDENTIAL"),
            layout: str(values.layout, "diagonal") as "diagonal" | "center" | "tiled",
            fontSize: num(values.fontSize, 44),
            opacity: num(values.opacity, 0.25),
            rotation: 45,
            colorHex: str(values.colorHex, "#64748b"),
            pages: str(values.pages),
            password: entry.password,
          }),
        ),
      ),
  },

  "add-text-to-pdf": {
    slug: "add-text-to-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to stamp custom text",
    dropHint: "Drag the text into place on the page preview",
    submitLabel: "Add text to PDF",
    needsTextPlacer: true,
    options: [
      { key: "text", label: "Text to insert", type: "textarea", default: "Reviewed & Approved", placeholder: "Enter text..." },
      { key: "xPercent", label: "Horizontal X (%)", type: "number", default: 62, min: 0, max: 95 },
      { key: "yPercent", label: "Top Y (%)", type: "number", default: 92, min: 0, max: 95 },
      { key: "fontSize", label: "Font size (pt)", type: "number", default: 16, min: 8, max: 72 },
      { key: "colorHex", label: "Text color", type: "color", default: "#1d4ed8" },
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "All pages, or 1 / 1-3 / 2,5" },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(
          `txt-${idx}`,
          entry.file.name,
          await addTextOverlayToPdf(entry.file, {
            text: str(values.text, "Reviewed & Approved"),
            xPercent: num(values.xPercent, 62),
            yPercent: num(values.yPercent, 92),
            fontSize: num(values.fontSize, 16),
            colorHex: str(values.colorHex, "#1d4ed8"),
            opacity: 1,
            pages: str(values.pages),
            password: entry.password,
          }),
        ),
      ),
  },

  "add-images-to-pdf": {
    slug: "add-images-to-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs, then choose a PNG/JPG/WebP stamp",
    dropHint: "Places your logo or stamp image onto chosen pages",
    submitLabel: "Add image to PDF",
    needsOverlayImage: true,
    options: [
      { key: "xPercent", label: "Horizontal X (%)", type: "number", default: 70, min: 0, max: 95 },
      { key: "yPercent", label: "Top Y (%)", type: "number", default: 80, min: 0, max: 95 },
      { key: "widthPercent", label: "Image width (%)", type: "number", default: 25, min: 5, max: 100 },
      { key: "opacity", label: "Opacity (0.1 – 1.0)", type: "number", default: 1, min: 0.1, max: 1, step: 0.1 },
      { key: "cornerRadius", label: "Corner radius (%)", type: "number", default: 0, min: 0, max: 50 },
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "All pages, or 1 / 1-3 / 2,5" },
    ],
    runBatch: async ({ items, values, overlayFile, onProgress }) => {
      if (!overlayFile) throw new Error("Please select an overlay image (PNG, JPG, or WebP) first.");
      const stamp = await roundImageCorners(overlayFile, num(values.cornerRadius, 0));
      return mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(
          `img-${idx}`,
          entry.file.name,
          await addImageOverlayToPdf(entry.file, stamp, {
            xPercent: num(values.xPercent, 70),
            yPercent: num(values.yPercent, 80),
            widthPercent: num(values.widthPercent, 25),
            opacity: num(values.opacity, 1),
            pages: str(values.pages, ""),
            password: entry.password,
            nameHint: overlayFile.name,
          }),
        ),
      );
    },
  },

  "sign-pdf": {
    slug: "sign-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to sign",
    dropHint: "Draw your signature, upload a signature image, or type your name",
    submitLabel: "Sign PDF",
    needsSignature: true,
    options: [
      { key: "signerName", label: "Typed signature (used if canvas blank)", type: "text", default: "Authorized Signatory", placeholder: "Your full name" },
      { key: "xPercent", label: "Horizontal X (%)", type: "number", default: 60, min: 0, max: 90 },
      { key: "yPercent", label: "Top Y (%)", type: "number", default: 80, min: 0, max: 95 },
      { key: "widthPercent", label: "Signature width (%)", type: "number", default: 26, min: 8, max: 80 },
      { key: "pages", label: "Pages (default last)", type: "text", default: "last", placeholder: "last or 1, 2" },
    ],
    runBatch: async ({ items, values, signatureBlob, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(
          `sign-${idx}`,
          entry.file.name,
          await signPdfDocument(entry.file, {
            signatureImage: signatureBlob,
            signerName: str(values.signerName, "Authorized Signatory"),
            xPercent: num(values.xPercent, 60),
            yPercent: num(values.yPercent, 80),
            widthPercent: num(values.widthPercent, 26),
            pages: str(values.pages, "last"),
            password: entry.password,
          }),
        ),
      ),
  },

  "remove-pdf-metadata": {
    slug: "remove-pdf-metadata",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to scrub metadata",
    dropHint: "Removes title, author, subject, keywords, creator, and producer",
    submitLabel: "Remove metadata",
    options: [],
    runBatch: async ({ items, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(`rmeta-${idx}`, entry.file.name, await removePdfMetadata(entry.file, entry.password)),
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

  "fill-pdf-forms": {
    slug: "fill-pdf-forms",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop a fillable AcroForm PDF to edit fields",
    dropHint: "Detects text fields, checkboxes, and dropdowns live in your browser",
    submitLabel: "Save filled PDF",
    needsFormFields: true,
    options: [{ key: "flattenAfterFill", label: "Flatten fields after filling", type: "checkbox", default: false }],
    runBatch: async ({ items, values, formValues, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(
          `fill-${idx}`,
          entry.file.name,
          await fillPdfAcroForms(entry.file, {
            fieldValues: formValues ?? {},
            flattenAfterFill: bool(values.flattenAfterFill, false),
            password: entry.password,
          }),
        ),
      ),
  },

  "flatten-pdf-forms": {
    slug: "flatten-pdf-forms",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more fillable PDFs to flatten forms",
    dropHint: "Bakes interactive form widgets into static page content",
    submitLabel: "Flatten forms",
    options: [],
    runBatch: async ({ items, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) =>
        pdfOut(`fflat-${idx}`, entry.file.name, await flattenPdfAcroForms(entry.file, entry.password)),
      ),
  },

  "pdf-metadata-viewer": {
    slug: "pdf-metadata-viewer",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to inspect metadata",
    dropHint: "Reads title, author, dimensions, page count, encryption & form counts",
    submitLabel: "Inspect metadata",
    options: [],
    runBatch: async ({ items, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await viewPdfMetadataReport(entry.file, entry.password);
        const text = JSON.stringify(res.json, null, 2);
        const blob = new Blob([text], { type: "application/json;charset=utf-8" });
        return { id: `mv-${idx}`, kind: "json", sourceName: entry.file.name, outputName: res.filename, json: res.json, text, blob, sizeBytes: blob.size };
      }),
  },

  "extract-pdf-text": {
    slug: "extract-pdf-text",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to extract text",
    dropHint: "Extracts readable text page-by-page with Copy & TXT/ZIP export",
    submitLabel: "Extract text",
    options: [{ key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-3" }],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await extractPdfTextResult(entry.file, { pages: str(values.pages), password: entry.password });
        const blob = new Blob([res.text], { type: "text/plain;charset=utf-8" });
        return { id: `etxt-${idx}`, kind: "text", sourceName: entry.file.name, outputName: res.filename, text: res.text, blob, mimeLabel: "TXT", sizeBytes: blob.size };
      }),
  },

  "pdf-to-txt": {
    slug: "pdf-to-txt",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to convert to TXT",
    dropHint: "Instant browser text conversion with ZIP export",
    submitLabel: "Convert to TXT",
    options: [{ key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-3" }],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await extractPdfTextResult(entry.file, { pages: str(values.pages), password: entry.password });
        const blob = new Blob([res.text], { type: "text/plain;charset=utf-8" });
        return { id: `txtc-${idx}`, kind: "text", sourceName: entry.file.name, outputName: res.filename, text: res.text, blob, mimeLabel: "TXT", sizeBytes: blob.size };
      }),
  },

  "pdf-to-markdown": {
    slug: "pdf-to-markdown",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to convert to Markdown",
    dropHint: "Detects headings & paragraphs locally into .md",
    submitLabel: "Convert to Markdown",
    options: [{ key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-5" }],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await pdfToMarkdownResult(entry.file, { pages: str(values.pages), password: entry.password });
        const blob = new Blob([res.markdown], { type: "text/markdown;charset=utf-8" });
        return { id: `md-${idx}`, kind: "text", sourceName: entry.file.name, outputName: res.filename, text: res.markdown, blob, mimeLabel: "Markdown", sizeBytes: blob.size };
      }),
  },

  "pdf-to-json": {
    slug: "pdf-to-json",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to export as JSON",
    dropHint: "Outputs structured pages, headings, lines, and metadata",
    submitLabel: "Convert to JSON",
    options: [{ key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-5" }],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await pdfToJsonResult(entry.file, { pages: str(values.pages), password: entry.password });
        const text = JSON.stringify(res.json, null, 2);
        const blob = new Blob([text], { type: "application/json;charset=utf-8" });
        return { id: `json-${idx}`, kind: "json", sourceName: entry.file.name, outputName: res.filename, json: res.json, text, blob, sizeBytes: blob.size };
      }),
  },

  "pdf-to-csv": {
    slug: "pdf-to-csv",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to extract as CSV tables",
    dropHint: "Each PDF becomes one CSV with all its tables; one PDF opens in an editor first",
    submitLabel: "Convert to CSV",
    options: [{ key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-2" }],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await pdfToCsvTablesResult(entry.file, { pages: str(values.pages), password: entry.password });
        return { id: `csv-${idx}`, kind: "tables", sourceName: entry.file.name, outputName: res.filename, tables: res.tables, baseName: stemOf(entry.file.name) };
      }),
  },

  "pdf-comparison": {
    slug: "pdf-comparison",
    inputKind: "compare",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop 2 PDFs (Original then Revised) to compare",
    dropHint: "Compares text line-by-line per page directly in your browser",
    submitLabel: "Compare PDFs",
    minFiles: 2,
    maxFiles: 2,
    reorderable: true,
    options: [{ key: "ignoreWhitespace", label: "Ignore extra whitespace", type: "checkbox", default: true }],
    runBatch: async ({ items, values, onProgress }) => {
      if (items.length < 2) throw new Error("Please select two PDF files to compare.");
      onProgress?.(20);
      const comparison = await compareTwoPdfs(items[0].file, items[1].file, {
        ignoreWhitespace: bool(values.ignoreWhitespace, true),
        passwordA: items[0].password,
        passwordB: items[1].password,
      });
      onProgress?.(100);
      const blob = new Blob([JSON.stringify(comparison, null, 2)], { type: "application/json;charset=utf-8" });
      return [{ id: "cmp-1", kind: "comparison", sourceName: `${items[0].file.name} vs ${items[1].file.name}`, outputName: "pdf_comparison.json", comparison, blob, sizeBytes: blob.size }];
    },
  },

  "pdf-to-jpg": {
    slug: "pdf-to-jpg",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to render as JPG images",
    dropHint: "Renders pages cleanly in your browser and packages a ZIP",
    submitLabel: "Convert to JPG",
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
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-4" },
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
    options: [
      {
        key: "dpi",
        label: "Resolution",
        type: "select",
        default: "150",
        options: [
          { value: "72", label: "72 DPI" },
          { value: "150", label: "150 DPI" },
          { value: "300", label: "300 DPI" },
        ],
      },
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-4" },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const imgs = await pdfToImagesResult(entry.file, "png", { dpi: num(values.dpi, 150), pages: str(values.pages), password: entry.password });
        const zipBlob = await buildZipArchive(imgs.map((im) => ({ name: im.filename, data: im.blob })));
        return { id: `png-${idx}`, kind: "images", sourceName: entry.file.name, outputName: `${stemOf(entry.file.name)}_png.zip`, images: imgs, zipBlob, sizeBytes: zipBlob.size };
      }),
  },

  "extract-pdf-images": {
    slug: "extract-pdf-images",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to extract their pictures",
    dropHint: "Original images (JPEG kept as-is, others as PNG) packed into a ZIP, all in your browser",
    submitLabel: "Extract images",
    maxFiles: 50,
    options: [
      { key: "minSize", label: "Ignore pictures smaller than (px, 0 = keep all)", type: "number", default: 0, min: 0, max: 4000, step: 10 },
    ],
    runBatch: async ({ items, values, onProgress }) => {
      const { extractImagesFromPdf } = await import("./extract-images-engine");
      const produced = await mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await extractImagesFromPdf(entry.file, { password: entry.password, minSize: num(values.minSize, 0) });
        if (res.images.length === 0) return [];
        const imgs: RenderedPageImage[] = res.images.map((im) => ({ pageNumber: im.pageNumber, filename: im.filename, blob: im.blob, width: im.width, height: im.height }));
        const zipBlob = await buildZipArchive(imgs.map((im) => ({ name: items.length > 1 ? `${stemOf(entry.file.name)}/${im.filename}` : im.filename, data: im.blob })));
        return { id: `eximg-${idx}`, kind: "images", sourceName: entry.file.name, outputName: `${stemOf(entry.file.name)}_images.zip`, images: imgs, zipBlob, sizeBytes: zipBlob.size, unitLabel: "image(s) found" } as BatchResultItem;
      });
      if (produced.length === 0) throw new Error(items.length > 1 ? "No embedded images were found in these PDFs." : "No embedded images were found in this PDF.");
      return produced;
    },
  },

  "pdf-to-webp": {
    slug: "pdf-to-webp",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to render as WebP images",
    dropHint: "Compact modern WebP page images packaged into a ZIP",
    submitLabel: "Convert to WebP",
    options: [
      {
        key: "dpi",
        label: "Resolution",
        type: "select",
        default: "150",
        options: [
          { value: "72", label: "72 DPI" },
          { value: "150", label: "150 DPI" },
          { value: "300", label: "300 DPI" },
        ],
      },
      { key: "quality", label: "WebP quality (%)", type: "number", default: 88, min: 20, max: 100 },
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-4" },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const imgs = await pdfToImagesResult(entry.file, "webp", {
          dpi: num(values.dpi, 150),
          quality: num(values.quality, 88),
          pages: str(values.pages),
          password: entry.password,
        });
        const zipBlob = await buildZipArchive(imgs.map((im) => ({ name: im.filename, data: im.blob })));
        return { id: `webp-${idx}`, kind: "images", sourceName: entry.file.name, outputName: `${stemOf(entry.file.name)}_webp.zip`, images: imgs, zipBlob, sizeBytes: zipBlob.size };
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

  "webp-to-pdf": {
    slug: "webp-to-pdf",
    inputKind: "images",
    accept: ".webp,image/webp",
    dropPrompt: "Drop one or more WebP images",
    dropHint: "Combine into one PDF or create individual PDFs locally",
    submitLabel: "Create PDF from WebPs",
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
      return outs.map((o, idx) => pdfOut(`w2p-${idx}`, items[idx]?.file.name ?? "images", o));
    },
  },

  "text-to-pdf": {
    slug: "text-to-pdf",
    inputKind: "text",
    accept: ".txt,.log,text/plain",
    dropPrompt: "Drop .txt files or paste plain text below",
    dropHint: "Supports batch conversion of multiple .txt files locally",
    submitLabel: "Convert TXT to PDF",
    minFiles: 0,
    allowsPastedText: true,
    options: [
      {
        key: "pageSize",
        label: "Page size",
        type: "select",
        default: "A4",
        options: PAGE_SIZE_OPTIONS,
      },
      { key: "orientation", label: "Orientation", type: "select", default: "portrait", options: ORIENTATION_OPTIONS },
      { key: "fontSize", label: "Font size (pt)", type: "number", default: 11, min: 8, max: 24 },
      { key: "monospace", label: "Use monospace font (Courier)", type: "checkbox", default: false },
    ],
    runBatch: async ({ items, values, pastedText, onProgress }) => {
      const opts = {
        pageSize: str(values.pageSize, "A4") as Exclude<PaperSizePreset, "fit">,
        orientation: str(values.orientation, "portrait"),
        fontSize: num(values.fontSize, 11),
        monospace: bool(values.monospace, false),
      };
      return filesAndPasted(items, pastedText, onProgress, "Upload one or more .txt files or paste text to convert.",
        async (body) => pdfOut("txt-pasted", "pasted-text.txt", await textToPdf({ name: "pasted-text.txt", content: body }, opts)),
        () => mapPdfBatch(items, onProgress, async (entry, idx) =>
          pdfOut(`t2p-${idx}`, entry.file.name, await textToPdf({ name: entry.file.name, content: await entry.file.text() }, opts))));
    },
  },

  "tiff-to-pdf": {
    slug: "tiff-to-pdf",
    inputKind: "images",
    accept: ".tif,.tiff,image/tiff",
    dropPrompt: "Drop one or more TIFF images",
    dropHint: "Multi-page TIFFs keep every page. Decoded locally, nothing is uploaded",
    submitLabel: "Create PDF from TIFFs",
    maxFiles: 50,
    reorderable: true,
    options: [
      { key: "pageSize", label: "Page size", type: "select", default: "A4", options: [...PAGE_SIZE_OPTIONS, { value: "fit", label: "Fit to each image" }] },
      { key: "orientation", label: "Orientation", type: "select", default: "auto", options: IMAGE_ORIENTATION_OPTIONS },
      { key: "margin", label: "Margin (pt)", type: "number", default: 16, min: 0, max: 72 },
      { key: "combine", label: "Combine all TIFFs into one PDF", type: "checkbox", default: true },
    ],
    runBatch: async ({ items, values, onProgress }) => {
      const outs = await tiffToPdf(items.map((x) => x.file), { pageSize: str(values.pageSize, "A4") as PaperSizePreset, orientation: str(values.orientation, "auto"), margin: num(values.margin, 16), combine: bool(values.combine, true) }, onProgress);
      return outs.map((o, idx) => pdfOut(`tif2p-${idx}`, items[idx]?.file.name ?? "tiff", o));
    },
  },

  "markdown-to-pdf": {
    slug: "markdown-to-pdf",
    inputKind: "text",
    accept: ".md,.markdown,.txt,text/markdown,text/plain",
    dropPrompt: "Drop .md files or paste Markdown below",
    dropHint: "Headings, lists, tables, code and links become a clean multi-page PDF locally",
    submitLabel: "Convert Markdown to PDF",
    minFiles: 0,
    maxFiles: 50,
    allowsPastedText: true,
    options: [
      { key: "pageSize", label: "Page size", type: "select", default: "A4", options: PAGE_SIZE_OPTIONS },
      { key: "orientation", label: "Orientation", type: "select", default: "portrait", options: ORIENTATION_OPTIONS },
      { key: "fontSize", label: "Font size (pt)", type: "number", default: 11, min: 8, max: 20 },
    ],
    runBatch: async ({ items, values, pastedText, onProgress }) => {
      const opts = { pageSize: str(values.pageSize, "A4") as Exclude<PaperSizePreset, "fit">, orientation: str(values.orientation, "portrait"), fontSize: num(values.fontSize, 11) };
      return filesAndPasted(items, pastedText, onProgress, "Upload one or more Markdown files or paste Markdown to convert.",
        async (body) => pdfOut("md2p-pasted", "pasted-markdown.md", await markdownToPdf({ name: "pasted-markdown.md", content: body }, opts)),
        () => mapPdfBatch(items, onProgress, async (entry, idx) => pdfOut(`md2p-${idx}`, entry.file.name, await markdownToPdf({ name: entry.file.name, content: await entry.file.text() }, opts))));
    },
  },

  "convert-pdf-to-grayscale": {
    slug: "convert-pdf-to-grayscale",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to convert to grayscale",
    dropHint: "Pages are re-rendered in true grayscale on your device. Nothing is uploaded",
    submitLabel: "Convert to grayscale",
    maxFiles: 50,
    options: [
      { key: "dpi", label: "Quality", type: "select", default: "150", options: [{ value: "72", label: "Draft - 72 dpi" }, { value: "150", label: "Standard - 150 dpi" }, { value: "300", label: "High - 300 dpi" }] },
    ],
    runBatch: async ({ items, values, onProgress }) => {
      const { pdfToGrayscale } = await import("./grayscale-engine");
      return mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await pdfToGrayscale(entry.file, { dpi: num(values.dpi, 150), password: entry.password });
        return { id: `gray-${idx}`, kind: "pdf", sourceName: entry.file.name, outputName: res.filename, blob: res.blob, pageCount: res.pageCount, sizeBytes: res.blob.size, summary: "Grayscale" };
      });
    },
  },

  "ocr-pdf": {
    slug: "ocr-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop scanned PDFs to make them searchable",
    dropHint: "OCR runs in your browser with a bundled engine. Files never leave your device",
    submitLabel: "Run OCR",
    maxFiles: 10,
    options: [
      { key: "language", label: "Language", type: "select", default: "eng", options: [{ value: "eng", label: "English" }, { value: "khm", label: "Khmer" }, { value: "eng+khm", label: "English + Khmer" }] },
      { key: "dpi", label: "Scan quality", type: "select", default: "200", options: [{ value: "150", label: "Fast - 150 dpi" }, { value: "200", label: "Balanced - 200 dpi" }, { value: "300", label: "Accurate - 300 dpi" }] },
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-3" },
    ],
    runBatch: async ({ items, values, onProgress }) => {
      const { ocrPdf } = await import("./ocr-engine");
      const results: BatchResultItem[] = [];
      for (let i = 0; i < items.length; i++) {
        const entry = items[i];
        const res = await ocrPdf(entry.file, {
          language: str(values.language, "eng"), dpi: num(values.dpi, 200), pages: str(values.pages), password: entry.password,
          onPage: ({ page, total, pct }) => onProgress?.(Math.max(1, Math.min(99, Math.round(((i + (page - 1 + pct / 100) / total) / items.length) * 100)))),
        });
        const words = res.pages.reduce((n, pg) => n + pg.words, 0);
        results.push({ id: `ocr-${i}`, kind: "pdf", sourceName: entry.file.name, outputName: res.filename, blob: res.blob, pageCount: res.pages.length, sizeBytes: res.blob.size, summary: `${words} word(s) recognised${res.warnings.length ? ` - ${res.warnings[0]}` : ""}` });
      }
      onProgress?.(100);
      return results;
    },
  },

  "svg-to-pdf": {
    slug: "svg-to-pdf",
    inputKind: "images",
    accept: ".svg,image/svg+xml",
    dropPrompt: "Drop one or more SVG files",
    dropHint: "Vector artwork stays sharp: paths and text are not rasterised. Nothing is uploaded",
    submitLabel: "Convert SVG to PDF",
    maxFiles: 50,
    reorderable: true,
    options: [
      { key: "pageSize", label: "Page size", type: "select", default: "fit", options: [...PAGE_SIZE_OPTIONS, { value: "fit", label: "Fit to each image" }] },
      { key: "orientation", label: "Orientation", type: "select", default: "auto", options: IMAGE_ORIENTATION_OPTIONS },
      { key: "margin", label: "Margin (pt)", type: "number", default: 0, min: 0, max: 144 },
      { key: "combine", label: "Combine all SVGs into one PDF", type: "checkbox", default: true },
    ],
    runBatch: async ({ items, values, onProgress }) => {
      const { svgsToPdf, svgOutputName } = await import("./svg-engine");
      const size = str(values.pageSize ?? values.pageMode, "fit");
      const orient = str(values.orientation, "auto");
      const common = { pageMode: (size === "fit" ? "fit" : size.toLowerCase()) as SvgPageMode, landscape: orient === "auto" ? ("auto" as const) : orient === "landscape", marginPt: num(values.margin, 0) };
      const read = async (e: BatchQueueEntry) => ({ name: e.file.name, text: await e.file.text() });
      if (bool(values.combine, true)) {
        onProgress?.(30);
        const res = await svgsToPdf(await Promise.all(items.map(read)), common);
        onProgress?.(100);
        return [{ id: "svg-all", kind: "pdf", sourceName: items.length === 1 ? items[0].file.name : `${items.length} SVG files`, outputName: svgOutputName(items.map((i) => i.file.name)), blob: res.blob, pageCount: res.pageCount, sizeBytes: res.blob.size, summary: "Vector PDF" }];
      }
      return mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await svgsToPdf([await read(entry)], common);
        return { id: `svg-${idx}`, kind: "pdf", sourceName: entry.file.name, outputName: svgOutputName([entry.file.name]), blob: res.blob, pageCount: res.pageCount, sizeBytes: res.blob.size, summary: "Vector PDF" };
      });
    },
  },

  "verify-pdf-signature": {
    slug: "verify-pdf-signature",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop signed PDFs to verify",
    dropHint: "Integrity is checked locally. Trust needs a CA certificate you provide - browsers cannot read your OS trust store",
    submitLabel: "Verify signatures",
    maxFiles: 50,
    options: [
      { key: "trustPem", label: "Trusted CA certificates (PEM, optional)", type: "textarea", default: "", placeholder: "-----BEGIN CERTIFICATE-----" },
    ],
    runBatch: async ({ items, values, onProgress }) => {
      const { verifyPdfSignatures } = await import("./signature-engine");
      return mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await verifyPdfSignatures(entry.file, { trustPem: str(values.trustPem) });
        return { id: `sig-${idx}`, kind: "json", sourceName: entry.file.name, outputName: res.filename, json: res.report as unknown as Record<string, unknown>, text: JSON.stringify(res.report, null, 2), blob: res.blob, sizeBytes: res.blob.size };
      });
    },
  },

  "flatten-pdf": {
    slug: "flatten-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop PDFs with forms or annotations to flatten",
    dropHint: "Form fields, stamps, notes, highlights and ink become permanent page content. Nothing is uploaded",
    submitLabel: "Flatten PDFs",
    maxFiles: 50,
    options: [],
    runBatch: async ({ items, onProgress }) => {
      const { flattenPdf } = await import("./flatten-engine");
      return mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await flattenPdf(entry.file, { password: entry.password });
        const { PDFDocument } = await import("@cantoo/pdf-lib");
        const pageCount = (await PDFDocument.load(new Uint8Array(await res.blob.arrayBuffer()), { updateMetadata: false })).getPageCount();
        return { id: `flat-${idx}`, kind: "pdf", sourceName: entry.file.name, outputName: res.filename, blob: res.blob, pageCount, sizeBytes: res.blob.size, summary: `${res.report.fieldsFlattened} field(s), ${res.report.annotationsBaked} annotation(s) flattened` };
      });
    },
  },

  "html-to-pdf": {
    slug: "html-to-pdf",
    inputKind: "text",
    accept: ".html,.htm,text/html",
    dropPrompt: "Drop .html files or paste HTML below",
    dropHint: "Scripts, remote images and external resources are stripped. Text stays selectable. Nothing is uploaded",
    submitLabel: "Convert HTML to PDF",
    minFiles: 0,
    maxFiles: 50,
    allowsPastedText: true,
    options: [
      { key: "pageSize", label: "Page size", type: "select", default: "A4", options: PAGE_SIZE_OPTIONS },
      { key: "orientation", label: "Orientation", type: "select", default: "portrait", options: ORIENTATION_OPTIONS },
      { key: "margin", label: "Margin (mm)", type: "number", default: 15, min: 0, max: 50 },
      { key: "fontSize", label: "Font size (pt)", type: "number", default: 11, min: 8, max: 24 },
    ],
    runBatch: async ({ items, values, pastedText, onProgress }) => {
      const { htmlToPdf } = await import("./html-engine");
      const opts = { pageSize: str(values.pageSize, "A4"), orientation: str(values.orientation, "portrait"), marginMm: num(values.margin, 15), fontSize: num(values.fontSize, 11) };
      const toItem = (id: string, source: string, r: Awaited<ReturnType<typeof htmlToPdf>>): BatchResultItem => ({ id, kind: "pdf", sourceName: source, outputName: r.filename, blob: r.blob, pageCount: r.pageCount, sizeBytes: r.blob.size, summary: "Sanitised" });
      return filesAndPasted(items, pastedText, onProgress, "Upload one or more HTML files or paste HTML to convert.",
        async (body) => toItem("html2p-pasted", "pasted-html.html", await htmlToPdf(body, "pasted-html.html", opts)),
        () => mapPdfBatch(items, onProgress, async (entry, idx) => toItem(`html2p-${idx}`, entry.file.name, await htmlToPdf(await entry.file.text(), entry.file.name, opts))));
    },
  },

  "redact-pdf": {
    slug: "redact-pdf",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop PDFs to redact",
    dropHint: "Matching text is removed from the file itself, then re-checked. If anything remains, no file is produced",
    submitLabel: "Redact PDFs",
    maxFiles: 20,
    options: [
      { key: "terms", label: "Text to redact (comma separated)", type: "text", default: "", placeholder: "e.g. Alice Johnson, 123-45-6789" },
      { key: "pattern", label: "Detect personal data", type: "select", default: "none", options: [{ value: "none", label: "Only my terms" }, { value: "emails", label: "Email addresses" }, { value: "phones", label: "Phone numbers" }, { value: "all_pii", label: "Emails and phone numbers" }] },
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-3" },
    ],
    runBatch: async ({ items, values, onProgress }) => {
      const { redactPdf } = await import("./redact-engine");
      return mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await redactPdf(entry.file, { terms: str(values.terms), pattern: str(values.pattern, "none") as "none" | "emails" | "phones" | "all_pii", pages: str(values.pages), password: entry.password });
        const { PDFDocument } = await import("@cantoo/pdf-lib");
        const pageCount = (await PDFDocument.load(new Uint8Array(await res.blob.arrayBuffer()), { updateMetadata: false })).getPageCount();
        return { id: `red-${idx}`, kind: "pdf", sourceName: entry.file.name, outputName: res.filename, blob: res.blob, pageCount, sizeBytes: res.blob.size, summary: `${res.redactions} redaction(s) - text removed and verified` };
      });
    },
  },

  "pdf-to-html": {
    slug: "pdf-to-html",
    inputKind: "pdf",
    accept: ".pdf,application/pdf",
    dropPrompt: "Drop one or more PDFs to convert to HTML",
    dropHint: "Standalone .html with headings, text and embedded pictures. Nothing is uploaded",
    submitLabel: "Convert to HTML",
    maxFiles: 50,
    options: [
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-3" },
      { key: "includeImages", label: "Include embedded pictures", type: "checkbox", default: true },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await pdfToHtmlResult(entry.file, { pages: str(values.pages), password: entry.password, includeImages: bool(values.includeImages, true) });
        const blob = new Blob([res.html], { type: "text/html;charset=utf-8" });
        return { id: `html-${idx}`, kind: "text", sourceName: entry.file.name, outputName: res.filename, text: res.html, blob, mimeLabel: "HTML", sizeBytes: blob.size };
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
    options: [{ key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-3" }],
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
    options: [
      { key: "dpi", label: "Quality", type: "select", default: "150", options: [{ value: "100", label: "100 DPI (small)" }, { value: "150", label: "150 DPI" }, { value: "200", label: "200 DPI (sharp)" }] },
      { key: "pages", label: "Pages (blank = all)", type: "text", default: "", placeholder: "e.g. 1-5" },
    ],
    runBatch: async ({ items, values, onProgress }) =>
      mapPdfBatch(items, onProgress, async (entry, idx) => {
        const res = await pdfToPptxResult(entry.file, { dpi: num(values.dpi, 150), pages: str(values.pages), password: entry.password });
        return { id: `pptx-${idx}`, kind: "file", sourceName: entry.file.name, outputName: res.filename, blob: res.blob, mimeLabel: "PowerPoint", sizeBytes: res.blob.size, summary: `${res.slides} slide(s)` } as BatchResultItem;
      }),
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
