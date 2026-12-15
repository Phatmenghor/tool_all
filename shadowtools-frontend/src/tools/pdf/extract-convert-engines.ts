import { PDFDocument, StandardFonts, rgb } from "@cantoo/pdf-lib";
import { UnicodeInk, loadFontsFor, measureUnicode, needsUnicode, wrapMeasured } from "./unicode-text";
import {
  extractTablesFromPdf,
  tableToCsv,
  tablesToJson,
  type ExtractedPdfTable,
} from "@/tools/engines/extract-pdf-tables";
import { orientationFor, paperSize,
  PAPER_SIZES,
  embedRasterImage,
  extractPdfPagesText,
  inspectPdfSummary,
  parsePageSelection,
  pdfBlob,
  renderPdfPagesToImages,
  stemOf,
  type PaperSizePreset,
  type RenderedPageImage,
} from "./pdf-shared";
import type { GeneratedPdfOutput } from "./organize-engines";

export async function viewPdfMetadataReport(file: File, password?: string) {
  const summary = await inspectPdfSummary(file, password);
  return {
    filename: `${stemOf(file.name)}_metadata.json`,
    json: {
      fileName: file.name,
      fileSizeBytes: file.size,
      pages: summary.pageCount,
      dimensions: summary.dimensionsLabel,
      encrypted: summary.isEncrypted,
      formFieldCount: summary.formFields.length,
      ...summary.metadata,
    },
  };
}

export async function extractPdfTextResult(
  file: File,
  options: { pages?: string; password?: string },
  onProgress?: (pct: number) => void,
) {
  const res = await extractPdfPagesText(file, { pages: options.pages, password: options.password, ignoreWhitespace: true }, onProgress);
  const fullText = res.pages.map((p) => `--- Page ${p.page} ---\n${p.text}`).join("\n\n");
  return {
    filename: `${stemOf(file.name)}.txt`,
    pageCount: res.pageCount,
    pages: res.pages,
    text: fullText,
  };
}

export async function pdfToMarkdownResult(
  file: File,
  options: { pages?: string; password?: string },
  onProgress?: (pct: number) => void,
) {
  const res = await extractPdfPagesText(file, { pages: options.pages, password: options.password, ignoreWhitespace: true }, onProgress);
  const sections = res.pages.map((p) => {
    const headingSet = new Set(p.headings);
    const body = p.lines
      .map((line) => (headingSet.has(line) ? `## ${line}` : line))
      .join("\n\n");
    return `<!-- Page ${p.page} -->\n\n${body}`;
  });
  return {
    filename: `${stemOf(file.name)}.md`,
    pageCount: res.pageCount,
    markdown: sections.join("\n\n---\n\n"),
  };
}

export async function pdfToJsonResult(
  file: File,
  options: { pages?: string; password?: string },
  onProgress?: (pct: number) => void,
) {
  const meta = await inspectPdfSummary(file, options.password);
  const res = await extractPdfPagesText(file, { pages: options.pages, password: options.password, ignoreWhitespace: true }, onProgress);
  const payload = {
    fileName: file.name,
    pageCount: res.pageCount,
    dimensions: meta.dimensionsLabel,
    metadata: meta.metadata,
    pages: res.pages.map((p) => ({ page: p.page, headings: p.headings, lines: p.lines, text: p.text })),
  };
  return {
    filename: `${stemOf(file.name)}.json`,
    pageCount: res.pageCount,
    json: payload,
  };
}

export async function pdfToCsvTablesResult(
  file: File,
  options: { pages?: string; password?: string },
  onProgress?: (pct: number) => void,
): Promise<{ filename: string; tables: ExtractedPdfTable[]; csvText: string }> {
  const extracted = await extractTablesFromPdf(
    file,
    { pages: options.pages ?? "", detectionMode: "auto", trimMode: "clean", exportFormat: "both" },
    options.password,
    onProgress,
  );
  let tables = extracted.tables;
  if (tables.length === 0) {
    const txt = await extractPdfPagesText(file, { pages: options.pages, password: options.password, ignoreWhitespace: true });
    tables = txt.pages
      .filter((p) => p.lines.length > 0)
      .map((p, idx) => ({
        id: `p${p.page}-t${idx + 1}`,
        page: p.page,
        table: 1,
        rows: p.lines.map((line) => line.split(/\s{2,}|\t/).map((c) => c.trim())),
      }));
  }
  const csvText = tables.map((tbl) => tableToCsv(tbl.rows)).join("\n\n");
  return {
    filename: `${stemOf(file.name)}.csv`,
    tables,
    csvText,
  };
}

export async function pdfToImagesResult(
  file: File,
  format: "jpeg" | "png" | "webp",
  options: { pages?: string; dpi?: number; quality?: number; password?: string },
  onProgress?: (pct: number) => void,
): Promise<RenderedPageImage[]> {
  return renderPdfPagesToImages(file, stemOf(file.name), { ...options, format }, onProgress);
}

export async function imagesToPdf(
  files: File[],
  options: { pageSize: PaperSizePreset; orientation?: string; margin: number; combine: boolean },
  onProgress?: (pct: number) => void,
): Promise<GeneratedPdfOutput[]> {
  const buildFromSubset = async (subset: File[], outName: string): Promise<GeneratedPdfOutput> => {
    const doc = await PDFDocument.create();
    const margin = Math.max(0, Math.min(72, options.margin ?? 16));
    for (const imgFile of subset) {
      const embedded = await embedRasterImage(doc, imgFile, imgFile.name);
      const iw = embedded.width;
      const ih = embedded.height;
      const [pw, ph] =
        options.pageSize === "fit"
          ? [iw + margin * 2, ih + margin * 2]
          : paperSize(options.pageSize, orientationFor(options.orientation, iw, ih));
      const page = doc.addPage([pw, ph]);
      const maxW = Math.max(20, pw - margin * 2);
      const maxH = Math.max(20, ph - margin * 2);
      const scale = Math.min(maxW / iw, maxH / ih);
      const drawW = iw * scale;
      const drawH = ih * scale;
      page.drawImage(embedded, {
        x: (pw - drawW) / 2,
        y: (ph - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
    const saved = await doc.save();
    return { filename: outName, blob: pdfBlob(saved), pageCount: doc.getPageCount() };
  };

  if (options.combine) {
    const out = await buildFromSubset(files, files.length === 1 ? `${stemOf(files[0].name)}.pdf` : "images_combined.pdf");
    onProgress?.(100);
    return [out];
  }

  const out: GeneratedPdfOutput[] = [];
  for (let i = 0; i < files.length; i++) {
    out.push(await buildFromSubset([files[i]], `${stemOf(files[i].name)}.pdf`));
    onProgress?.(Math.round(((i + 1) / files.length) * 100));
  }
  return out;
}

export async function textToPdf(
  source: { name: string; content: string },
  options: { pageSize: Exclude<PaperSizePreset, "fit">; orientation?: string; fontSize: number; monospace?: boolean },
): Promise<GeneratedPdfOutput> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(options.monospace ? StandardFonts.Courier : StandardFonts.Helvetica);
  const [pw, ph] = paperSize(options.pageSize, options.orientation);
  const size = Math.max(8, Math.min(24, options.fontSize || 11));
  const margin = 48;
  const maxWidth = pw - margin * 2;
  const lineHeight = size * 1.45;

  const ink = new UnicodeInk(doc);
  await loadFontsFor(source.content);
  const wrappedLines: { text: string; uni: boolean }[] = [];
  for (const para of source.content.replace(/\t/g, "    ").split(/\r?\n/)) {
    if (!para) {
      wrappedLines.push({ text: "", uni: false });
      continue;
    }
    const uni = needsUnicode(para);
    const measure = uni ? (t: string) => measureUnicode(t, size, { }) : (t: string) => font.widthOfTextAtSize(t, size);
    for (const text of wrapMeasured(para, maxWidth, measure)) wrappedLines.push({ text, uni });
  }
  if (wrappedLines.length === 0) wrappedLines.push({ text: "", uni: false });

  let page = doc.addPage([pw, ph]);
  let y = ph - margin - size;
  for (const line of wrappedLines) {
    if (y < margin) {
      page = doc.addPage([pw, ph]);
      y = ph - margin - size;
    }
    if (line.text) {
      if (line.uni) ink.draw(page, line.text, { x: margin, y, size, color: rgb(0.1, 0.1, 0.14) });
      else page.drawText(line.text, { x: margin, y, size, font, color: rgb(0.1, 0.1, 0.14) });
    }
    y -= lineHeight;
  }

  await ink.flush();
  const saved = await doc.save();
  return { filename: `${stemOf(source.name)}.pdf`, blob: pdfBlob(saved), pageCount: doc.getPageCount() };
}

/** Simple Myers-style line diff matching worker's `ComparisonReport` payload cleanly. */
export async function compareTwoPdfs(
  fileA: File,
  fileB: File,
  options: { ignoreWhitespace?: boolean; passwordA?: string; passwordB?: string },
) {
  const [a, b] = await Promise.all([
    extractPdfPagesText(fileA, { password: options.passwordA, ignoreWhitespace: options.ignoreWhitespace ?? true }),
    extractPdfPagesText(fileB, { password: options.passwordB, ignoreWhitespace: options.ignoreWhitespace ?? true }),
  ]);

  const scannedA = a.pages.every((p) => p.lines.length === 0);
  const scannedB = b.pages.every((p) => p.lines.length === 0);
  const totalPages = Math.max(a.pageCount, b.pageCount);
  const pages: { page: number; changes: { type: "added" | "removed" | "changed"; before: string[]; after: string[] }[] }[] = [];
  let linesAdded = 0;
  let linesRemoved = 0;

  for (let i = 0; i < totalPages; i++) {
    const la = a.pages[i]?.lines ?? [];
    const lb = b.pages[i]?.lines ?? [];
    const setB = new Set(lb);
    const setA = new Set(la);
    const removed = la.filter((l) => !setB.has(l));
    const added = lb.filter((l) => !setA.has(l));
    if (removed.length > 0 || added.length > 0) {
      const type = removed.length > 0 && added.length > 0 ? "changed" : removed.length > 0 ? "removed" : "added";
      pages.push({ page: i + 1, changes: [{ type, before: removed.slice(0, 40), after: added.slice(0, 40) }] });
      linesRemoved += removed.length;
      linesAdded += added.length;
    }
  }

  return {
    pagesA: a.pageCount,
    pagesB: b.pageCount,
    pagesWithChanges: pages.length,
    linesAdded,
    linesRemoved,
    identicalText: pages.length === 0,
    warnings: [
      ...(scannedA ? ["The first PDF has no text layer (scanned?). Text comparison is not possible."] : []),
      ...(scannedB ? ["The second PDF has no text layer (scanned?). Text comparison is not possible."] : []),
    ],
    pages,
  };
}

export { tablesToJson, parsePageSelection };
