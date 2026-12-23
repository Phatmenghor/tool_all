import JSZip from "jszip";
import UPNG from "upng-js";
import { PDFDocument, rgb } from "@cantoo/pdf-lib";
import { clampPercent } from "@/lib/progress";
import { runtimeT } from "@/i18n/runtime";

export class PdfPasswordRequiredError extends Error {
  constructor(message = "This PDF requires a password to open.") {
    super(message);
    this.name = "PdfPasswordRequiredError";
  }
}

export type PaperSizePreset = "A4" | "Letter" | "Legal" | "A3" | "A5" | "A6" | "B4" | "B5" | "Tabloid" | "Executive" | "HalfLetter" | "fit";

export const PAPER_SIZES: Record<Exclude<PaperSizePreset, "fit">, [number, number]> = {
  A4: [595.28, 841.89],
  Letter: [612, 792],
  Legal: [612, 1008],
  A3: [841.89, 1190.55],
  A5: [419.53, 595.28],
  A6: [297.64, 419.53],
  B4: [708.66, 1000.63],
  B5: [498.9, 708.66],
  Tabloid: [792, 1224],
  Executive: [521.86, 756],
  HalfLetter: [396, 612],
};

export type PageOrientation = "portrait" | "landscape";

/** Page width / height in points for a preset (unknown → A4), turned for landscape. */
export function paperSize(preset: string | undefined, orientation?: string): [number, number] {
  const key = (Object.keys(PAPER_SIZES) as Exclude<PaperSizePreset, "fit">[]).find(
    (k) => k.toLowerCase() === String(preset ?? "").toLowerCase(),
  );
  const [w, h] = key ? PAPER_SIZES[key] : PAPER_SIZES.A4;
  return orientation === "landscape" ? [Math.max(w, h), Math.min(w, h)] : [Math.min(w, h), Math.max(w, h)];
}

/** Shared "Page size" choices for every tool that creates pages (real sizes in the label). */
export const PAGE_SIZE_OPTIONS: { value: Exclude<PaperSizePreset, "fit">; label: string }[] = [
  { value: "A4", label: "A4 · 210 × 297 mm" },
  { value: "Letter", label: "US Letter · 8.5 × 11 in" },
  { value: "Legal", label: "US Legal · 8.5 × 14 in" },
  { value: "A3", label: "A3 · 297 × 420 mm" },
  { value: "A5", label: "A5 · 148 × 210 mm" },
  { value: "A6", label: "A6 · 105 × 148 mm" },
  { value: "B4", label: "B4 · 250 × 353 mm" },
  { value: "B5", label: "B5 · 176 × 250 mm" },
  { value: "Tabloid", label: "Tabloid · 11 × 17 in" },
  { value: "Executive", label: "Executive · 7.25 × 10.5 in" },
  { value: "HalfLetter", label: "Half Letter · 5.5 × 8.5 in" },
];

/** Lower-case size keys ("a4", "tabloid", …) used by tools that also offer "source". */
export type PaperKey = Lowercase<Exclude<PaperSizePreset, "fit">>;
export const isPaperKey = (v: unknown): v is PaperKey => Object.keys(PAPER_SIZES).some((k) => k.toLowerCase() === String(v).toLowerCase());
/** PAGE_SIZE_OPTIONS with lower-case values. */
export const PAGE_SIZE_OPTIONS_LOWER = PAGE_SIZE_OPTIONS.map((o) => ({ value: o.value.toLowerCase() as PaperKey, label: o.label }));

/** For pictures: "auto" turns each page to match the picture's own shape. */
export const IMAGE_ORIENTATION_OPTIONS: { value: PageOrientation | "auto"; label: string }[] = [
  { value: "auto", label: "Auto (match each image)" },
  { value: "portrait", label: "Portrait (tall)" },
  { value: "landscape", label: "Landscape (wide)" },
];
/** The orientation to use for one picture: "auto" follows its width / height. */
export const orientationFor = (orientation: string | undefined, width: number, height: number) =>
  orientation === "auto" ? (width > height ? "landscape" : "portrait") : orientation;

export const ORIENTATION_OPTIONS: { value: PageOrientation; label: string }[] = [
  { value: "portrait", label: "Portrait (tall)" },
  { value: "landscape", label: "Landscape (wide)" },
];

export interface InspectedFormField {
  name: string;
  kind: "text" | "checkbox" | "dropdown" | "radio";
  value: string | boolean;
  options?: string[];
}

export interface InspectedPdfSummary {
  pageCount: number;
  dimensionsLabel: string;
  isEncrypted: boolean;
  metadata: {
    title: string;
    author: string;
    subject: string;
    keywords: string;
    creator: string;
    producer: string;
    creationDate?: string;
    modificationDate?: string;
  };
  formFields: InspectedFormField[];
}

type PdfJsModule = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let cachedPdfJs: PdfJsModule | null = null;

export async function loadPdfJs(): Promise<PdfJsModule> {
  if (cachedPdfJs) return cachedPdfJs;
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const isVitest = typeof process !== "undefined" && Boolean(process.env?.VITEST);
  if (typeof window !== "undefined" && !isVitest) {
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  }
  cachedPdfJs = pdfjs;
  return pdfjs;
}

export const stemOf = (name: string) => name.replace(/\.[^.]+$/, "").trim() || "document";

export function isPdfPasswordError(err: unknown): boolean {
  const msg = String((err as { message?: string; name?: string } | null)?.message ?? err ?? "").toLowerCase();
  const name = String((err as { name?: string } | null)?.name ?? "").toLowerCase();
  return name.includes("password") || msg.includes("encrypted") || msg.includes("password");
}

export async function loadPdfLibDocument(file: Blob | ArrayBuffer, password?: string): Promise<PDFDocument> {
  const buf = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
  try {
    return await PDFDocument.load(buf, {
      password: password || undefined,
      ignoreEncryption: false,
      updateMetadata: false,
    });
  } catch (err) {
    if (isPdfPasswordError(err)) {
      throw new PdfPasswordRequiredError(password ? "Incorrect password. Please try again." : "This PDF is password protected.");
    }
    throw err;
  }
}

export async function loadPdfJsDocument(file: Blob | ArrayBuffer, password?: string) {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(file instanceof ArrayBuffer ? file : await file.arrayBuffer());
  const task = pdfjs.getDocument({
    data,
    password: password || undefined,
    useWorkerFetch: false,
    verbosity: 0,
  });
  try {
    return await task.promise;
  } catch (err) {
    if (isPdfPasswordError(err)) {
      throw new PdfPasswordRequiredError(password ? "Incorrect password. Please try again." : "This PDF is password protected.");
    }
    throw err;
  }
}

export function extractFormFields(doc: PDFDocument): InspectedFormField[] {
  try {
    const form = doc.getForm();
    const fields = form.getFields();
    const out: InspectedFormField[] = [];
    for (const f of fields) {
      const name = f.getName();
      const ctor = f.constructor?.name ?? "";
      const unknownField = f as unknown as {
        isChecked?: () => boolean;
        getOptions?: () => string[];
        getSelected?: () => string[] | string | undefined;
        getText?: () => string | undefined;
      };
      if (ctor.includes("CheckBox") || typeof unknownField.isChecked === "function") {
        const checked = typeof unknownField.isChecked === "function" ? unknownField.isChecked() : false;
        out.push({ name, kind: "checkbox", value: checked });
      } else if (ctor.includes("Dropdown") || ctor.includes("OptionList")) {
        const opts = typeof unknownField.getOptions === "function" ? unknownField.getOptions() : [];
        const rawSel = typeof unknownField.getSelected === "function" ? unknownField.getSelected() : [];
        const sel = Array.isArray(rawSel) ? rawSel : rawSel ? [rawSel] : [];
        out.push({ name, kind: "dropdown", value: sel[0] ?? "", options: opts });
      } else if (ctor.includes("RadioGroup")) {
        const opts = typeof unknownField.getOptions === "function" ? unknownField.getOptions() : [];
        const rawSel = typeof unknownField.getSelected === "function" ? unknownField.getSelected() : undefined;
        const sel = Array.isArray(rawSel) ? rawSel[0] : rawSel;
        out.push({ name, kind: "radio", value: sel ?? "", options: opts });
      } else {
        const txt = typeof unknownField.getText === "function" ? (unknownField.getText() ?? "") : "";
        out.push({ name, kind: "text", value: txt });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function inspectPdfSummary(file: File, password?: string): Promise<InspectedPdfSummary> {
  const doc = await loadPdfLibDocument(file, password);
  const pageCount = doc.getPageCount();
  const first = pageCount > 0 ? doc.getPage(0).getSize() : { width: 595, height: 842 };
  return {
    pageCount,
    dimensionsLabel: `${Math.round(first.width)}×${Math.round(first.height)} pt`,
    isEncrypted: doc.isEncrypted,
    metadata: {
      title: doc.getTitle() ?? "",
      author: doc.getAuthor() ?? "",
      subject: doc.getSubject() ?? "",
      keywords: doc.getKeywords() ?? "",
      creator: doc.getCreator() ?? "",
      producer: doc.getProducer() ?? "",
      creationDate: doc.getCreationDate()?.toISOString(),
      modificationDate: doc.getModificationDate()?.toISOString(),
    },
    formFields: extractFormFields(doc),
  };
}

/** Parses 1-based page selection strings like "1, 3-5, last". Blank selects all pages. */
export function parsePageSelection(spec: string | undefined, totalPages: number): number[] {
  const trimmed = (spec ?? "").trim();
  if (!trimmed) {
    return Array.from({ length: totalPages }, (_, i) => i);
  }
  const seen = new Set<number>();
  const out: number[] = [];
  for (const rawPart of trimmed.split(",")) {
    const part = rawPart.trim().toLowerCase();
    if (!part) continue;
    const norm = (token: string): number => {
      if (token === "last" || token === "end") return totalPages;
      if (token === "first" || token === "start") return 1;
      const n = Number.parseInt(token, 10);
      return Number.isFinite(n) ? n : NaN;
    };
    if (part.includes("-")) {
      const [aRaw, bRaw] = part.split("-", 2);
      const a = norm(aRaw.trim());
      const b = norm(bRaw.trim());
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      const step = a <= b ? 1 : -1;
      for (let p = a; step > 0 ? p <= b : p >= b; p += step) {
        if (p >= 1 && p <= totalPages && !seen.has(p - 1)) {
          seen.add(p - 1);
          out.push(p - 1);
        }
      }
    } else {
      const p = norm(part);
      if (Number.isFinite(p) && p >= 1 && p <= totalPages && !seen.has(p - 1)) {
        seen.add(p - 1);
        out.push(p - 1);
      }
    }
  }
  if (out.length === 0) {
    throw new Error(runtimeT("engineErrors.pdf.noValidPagesMatchedDocument", { spec, totalPages }));
  }
  return out;
}

/** Parses an explicit page order (duplicates allowed) like "3, 1, 2". */
export function parseExplicitOrder(spec: string | undefined, totalPages: number): number[] {
  const trimmed = (spec ?? "").trim();
  if (!trimmed) {
    return Array.from({ length: totalPages }, (_, i) => totalPages - 1 - i);
  }
  const out: number[] = [];
  for (const rawPart of trimmed.split(",")) {
    const part = rawPart.trim();
    if (!part) continue;
    if (part.includes("-")) {
      const [aRaw, bRaw] = part.split("-", 2);
      const a = Number.parseInt(aRaw.trim(), 10);
      const b = Number.parseInt(bRaw.trim(), 10);
      if (Number.isFinite(a) && Number.isFinite(b)) {
        const step = a <= b ? 1 : -1;
        for (let p = a; step > 0 ? p <= b : p >= b; p += step) {
          if (p >= 1 && p <= totalPages) out.push(p - 1);
        }
      }
    } else {
      const p = Number.parseInt(part, 10);
      if (Number.isFinite(p) && p >= 1 && p <= totalPages) out.push(p - 1);
    }
  }
  if (out.length === 0) {
    throw new Error(runtimeT("engineErrors.pdf.noValidPageIndicesIn", { spec }));
  }
  return out;
}

export function parseHexColor(hex?: string, fallback: [number, number, number] = [0.1, 0.1, 0.1]) {
  const m = (hex ?? "").trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return rgb(fallback[0], fallback[1], fallback[2]);
  const v = m[1];
  const r = Number.parseInt(v.slice(0, 2), 16) / 255;
  const g = Number.parseInt(v.slice(2, 4), 16) / 255;
  const b = Number.parseInt(v.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

/** Decodes PNG/JPEG directly or converts WebP via HTML Canvas to PNG for lossless embedding in @cantoo/pdf-lib. */
export async function embedRasterImage(doc: PDFDocument, file: Blob, nameHint = "") {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (isPng) return doc.embedPng(bytes);

  const isJpg = bytes[0] === 0xff && bytes[1] === 0xd8;
  if (isJpg) return doc.embedJpg(bytes);

  // Convert WebP or other browser-decodable formats via offscreen Canvas
  if (typeof document !== "undefined") {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error(runtimeT("engineErrors.pdf.unableToDecodeImage", { file: nameHint || "file" })));
        el.src = url;
      });
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || img.width || 1;
      canvas.height = img.naturalHeight || img.height || 1;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error(runtimeT("engineErrors.pdf.canvas2dContextIsUnavailable"));
      ctx.drawImage(img, 0, 0);
      const pngBlob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(runtimeT("engineErrors.pdf.canvasImageEncodingFailed")))), "image/png"),
      );
      return doc.embedPng(new Uint8Array(await pngBlob.arrayBuffer()));
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  throw new Error(runtimeT("engineErrors.pdf.unsupportedImageFormat", { unknown: nameHint || file.type || "unknown" }));
}

export interface RenderedPageImage {
  pageNumber: number;
  filename: string;
  blob: Blob;
  width: number;
  height: number;
}

export async function renderPdfPagesToImages(
  file: Blob,
  baseName: string,
  options: {
    pages?: string;
    dpi?: number;
    format: "jpeg" | "png" | "webp";
    quality?: number;
    password?: string;
  },
  onProgress?: (pct: number) => void,
): Promise<RenderedPageImage[]> {
  if (typeof document === "undefined") {
    throw new Error(runtimeT("engineErrors.pdf.imageRenderingRequiresABrowser"));
  }
  const doc = await loadPdfJsDocument(file, options.password);
  try {
    const total = doc.numPages;
    const indices = parsePageSelection(options.pages, total);
    const scale = Math.max(0.5, Math.min(4.2, (options.dpi ?? 150) / 72));
    const mime = options.format === "png" ? "image/png" : options.format === "webp" ? "image/webp" : "image/jpeg";
    const ext = options.format === "jpeg" ? "jpg" : options.format;
    const quality = Math.max(0.1, Math.min(1, (options.quality ?? 90) / 100));
    const out: RenderedPageImage[] = [];

    for (let i = 0; i < indices.length; i++) {
      const pageNum = indices[i] + 1;
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error(runtimeT("engineErrors.pdf.canvas2dContextIsUnavailable"));
      if (options.format === "jpeg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      await page.render({ canvasContext: ctx, viewport, canvas } as Parameters<typeof page.render>[0]).promise;
      let blob: Blob | null = null;
      if (options.format === "png" && options.quality !== undefined && options.quality < 100) {
        try {
          const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          const colors = Math.max(16, Math.min(256, Math.round((Math.max(20, Math.min(100, options.quality)) / 100) * 256)));
          const encoded = UPNG.encode(
            [rgba.buffer.slice(rgba.byteOffset, rgba.byteOffset + rgba.byteLength)],
            canvas.width,
            canvas.height,
            colors,
          );
          blob = new Blob([encoded], { type: "image/png" });
        } catch {
          blob = null;
        }
      }
      if (!blob) {
        blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error(runtimeT("engineErrors.pdf.failedEncodingPage", { pageNum })))),
            mime,
            options.format === "png" ? undefined : quality,
          ),
        );
      }
      out.push({
        pageNumber: pageNum,
        filename: `${baseName}_page-${String(pageNum).padStart(3, "0")}.${ext}`,
        blob,
        width: canvas.width,
        height: canvas.height,
      });
      onProgress?.(clampPercent(Math.round(((i + 1) / indices.length) * 100)));
    }
    return out;
  } finally {
    await (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
  }
}

export interface ExtractedPageLines {
  page: number;
  lines: string[];
  headings: string[];
  text: string;
}

export async function extractPdfPagesText(
  file: Blob,
  options: { pages?: string; password?: string; ignoreWhitespace?: boolean },
  onProgress?: (pct: number) => void,
): Promise<{ pageCount: number; pages: ExtractedPageLines[] }> {
  const doc = await loadPdfJsDocument(file, options.password);
  try {
    const total = doc.numPages;
    const indices = parsePageSelection(options.pages, total);
    const out: ExtractedPageLines[] = [];

    for (let idx = 0; idx < indices.length; idx++) {
      const pageNum = indices[idx] + 1;
      const page = await doc.getPage(pageNum);
      const content = await page.getTextContent();
      type Tok = { text: string; x: number; y: number; h: number };
      const tokens: Tok[] = [];
      for (const raw of content.items) {
        if (!("str" in raw)) continue;
        const s = raw.str;
        if (!s || !s.trim()) continue;
        const tr = raw.transform as number[];
        const x = tr[4] ?? 0;
        const y = tr[5] ?? 0;
        const h = Math.max(Math.abs(raw.height || tr[3] || 11), 6);
        tokens.push({ text: s, x, y, h });
      }
      tokens.sort((a, b) => b.y - a.y || a.x - b.x);
      const linesRaw: { y: number; maxH: number; items: Tok[] }[] = [];
      for (const t of tokens) {
        const last = linesRaw[linesRaw.length - 1];
        if (last && Math.abs(last.y - t.y) <= Math.max(3, t.h * 0.45)) {
          last.items.push(t);
          if (t.h > last.maxH) last.maxH = t.h;
        } else {
          linesRaw.push({ y: t.y, maxH: t.h, items: [t] });
        }
      }

      const heights = linesRaw.map((l) => l.maxH).sort((a, b) => a - b);
      const medianH = heights[Math.floor(heights.length / 2)] || 11;
      const lines: string[] = [];
      const headings: string[] = [];

      for (const l of linesRaw) {
        l.items.sort((a, b) => a.x - b.x);
        const joined = l.items
          .map((t) => t.text.trim())
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        const line = options.ignoreWhitespace ? joined : l.items.map((t) => t.text).join(" ");
        if (!line) continue;
        lines.push(line);
        if (l.maxH >= medianH * 1.28) {
          headings.push(line);
        }
      }
      out.push({
        page: pageNum,
        lines,
        headings,
        text: lines.join("\n"),
      });
      onProgress?.(clampPercent(Math.round(((idx + 1) / indices.length) * 100)));
    }
    return { pageCount: total, pages: out };
  } finally {
    await (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
  }
}

export async function buildZipArchive(
  entries: { name: string; data: Blob | Uint8Array | string }[],
  onProgress?: (pct: number) => void,
): Promise<Blob> {
  const zip = new JSZip();
  const seen = new Set<string>();
  for (const entry of entries) {
    let target = entry.name;
    let suffix = 2;
    while (seen.has(target.toLowerCase())) {
      const dot = entry.name.lastIndexOf(".");
      target = dot > 0 ? `${entry.name.slice(0, dot)}-${suffix}${entry.name.slice(dot)}` : `${entry.name}-${suffix}`;
      suffix++;
    }
    seen.add(target.toLowerCase());
    zip.file(target, entry.data);
  }
  const blob = await zip.generateAsync({ type: "blob" }, (meta) => {
    onProgress?.(clampPercent(Math.round(meta.percent)));
  });
  onProgress?.(100);
  return blob;
}

export function pdfBlob(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: "application/pdf" });
}

/**
 * Returns the image as a PNG with rounded (transparent) corners. radiusPercent is a share of the shorter side:
 * 0 keeps the image as it is, 50 makes a square image a circle. Used both for the on-page preview and for the
 * PDF output, so the two always match.
 */
export async function roundImageCorners(image: Blob, radiusPercent: number): Promise<Blob> {
  const pct = Math.max(0, Math.min(50, radiusPercent || 0));
  if (pct === 0 || typeof document === "undefined") return image;
  const url = URL.createObjectURL(image);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(runtimeT("engineErrors.pdf.theImageCouldNotBe")));
      el.src = url;
    });
    const w = img.naturalWidth,
      h = img.naturalHeight;
    const r = (Math.min(w, h) * pct) / 100;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return image;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.arcTo(w, 0, w, h, r);
    ctx.arcTo(w, h, 0, h, r);
    ctx.arcTo(0, h, 0, 0, r);
    ctx.arcTo(0, 0, w, 0, r);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(runtimeT("engineErrors.pdf.theImageCouldNotBe2")))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
