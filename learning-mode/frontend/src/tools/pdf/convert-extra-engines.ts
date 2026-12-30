/**
 * Browser-side converters for the remaining PDF category tools: TIFF -> PDF, Markdown -> PDF, PDF -> HTML,
 * PDF -> Excel, PDF -> PowerPoint. Heavy libraries (utif2, marked, exceljs, pptxgenjs, pako) are imported lazily
 * inside each function so they never reach the initial page bundle.
 */
import { UnicodeInk, loadFontsFor, measureUnicode, needsUnicode, wrapMeasured } from "./unicode-text";
import { styleTableSheet } from "@/lib/excel-style";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "@cantoo/pdf-lib";
import { encodePng, extractImagesFromPdf } from "./extract-images-engine";
import { extractTablesFromPdf, DEFAULT_EXTRACT_TABLES_OPTIONS, type ExtractedPdfTable } from "@/tools/engines/extract-pdf-tables";
import {
  orientationFor,
  paperSize,
  extractPdfPagesText,
  pdfBlob,
  renderPdfPagesToImages,
  stemOf,
  type PaperSizePreset,
  type RenderedPageImage,
} from "./pdf-shared";
import type { GeneratedPdfOutput } from "./organize-engines";
import { runtimeT } from "@/i18n/runtime";

const readBytes = async (b: Blob): Promise<Uint8Array> => {
  if (typeof b.arrayBuffer === "function") return new Uint8Array(await b.arrayBuffer());
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(new Uint8Array(r.result as ArrayBuffer));
    r.onerror = () => rej(r.error);
    r.readAsArrayBuffer(b);
  });
};
const readText = async (b: Blob): Promise<string> => new TextDecoder("utf-8").decode(await readBytes(b));

// ───────────────────────── TIFF -> PDF ─────────────────────────

export interface TiffFrame {
  width: number;
  height: number;
  png: Uint8Array;
}

/** Every frame (page) of a TIFF as a PNG. Multi-page TIFFs yield several frames. */
export async function decodeTiffFrames(file: Blob): Promise<TiffFrame[]> {
  const UTIF = (await import("utif2")).default as unknown as {
    decode: (b: ArrayBuffer | Uint8Array) => { width: number; height: number; t256?: number[]; t257?: number[] }[];
    decodeImage: (b: ArrayBuffer | Uint8Array, ifd: unknown) => void;
    toRGBA8: (ifd: unknown) => Uint8Array;
  };
  const bytes = await readBytes(file);
  let ifds: ReturnType<typeof UTIF.decode>;
  try {
    ifds = UTIF.decode(bytes);
  } catch {
    throw new Error(runtimeT("engineErrors.pdf.thisFileIsNotA"));
  }
  const frames: TiffFrame[] = [];
  for (const ifd of ifds) {
    if (!ifd || !(ifd.t256 || ifd.width)) continue;
    UTIF.decodeImage(bytes, ifd);
    const width = ifd.width,
      height = ifd.height;
    if (!width || !height) continue;
    const rgba = UTIF.toRGBA8(ifd);
    frames.push({ width, height, png: await encodePng({ width, height, colorType: 6, bitDepth: 8, data: rgba }) });
  }
  if (frames.length === 0) throw new Error(runtimeT("engineErrors.pdf.noReadablePagesWereFound"));
  return frames;
}

export async function tiffToPdf(
  files: File[],
  options: { pageSize: PaperSizePreset; orientation?: string; margin: number; combine: boolean },
  onProgress?: (pct: number) => void,
): Promise<GeneratedPdfOutput[]> {
  const out: GeneratedPdfOutput[] = [];
  const build = async (sources: { name: string; frames: TiffFrame[] }[], outName: string) => {
    const doc = await PDFDocument.create();
    const margin = Math.max(0, Math.min(72, options.margin ?? 16));
    for (const src of sources) {
      for (const f of src.frames) {
        const img = await doc.embedPng(f.png);
        const [pw, ph] =
          options.pageSize === "fit"
            ? [f.width + margin * 2, f.height + margin * 2]
            : paperSize(options.pageSize, orientationFor(options.orientation, f.width, f.height));
        const page = doc.addPage([pw, ph]);
        const scale = Math.min(Math.max(20, pw - margin * 2) / f.width, Math.max(20, ph - margin * 2) / f.height);
        page.drawImage(img, {
          x: (pw - f.width * scale) / 2,
          y: (ph - f.height * scale) / 2,
          width: f.width * scale,
          height: f.height * scale,
        });
      }
    }
    return { filename: outName, blob: pdfBlob(await doc.save()), pageCount: doc.getPageCount() } as GeneratedPdfOutput;
  };
  const decoded: { name: string; frames: TiffFrame[] }[] = [];
  for (let i = 0; i < files.length; i++) {
    decoded.push({ name: files[i].name, frames: await decodeTiffFrames(files[i]) });
    onProgress?.(Math.round(((i + 1) / files.length) * 60));
  }
  if (options.combine) out.push(await build(decoded, decoded.length === 1 ? `${stemOf(decoded[0].name)}.pdf` : "tiff_combined.pdf"));
  else for (const d of decoded) out.push(await build([d], `${stemOf(d.name)}.pdf`));
  onProgress?.(100);
  return out;
}

// ───────────────────────── Markdown -> PDF ─────────────────────────

type MdToken = {
  type: string;
  raw?: string;
  text?: string;
  depth?: number;
  tokens?: MdToken[];
  items?: MdToken[];
  ordered?: boolean;
  start?: number | "";
  lang?: string;
  href?: string;
  header?: { text: string }[];
  rows?: { text: string }[][];
};
interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
}

const WIN_ANSI = /[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g;
const clean = (s: string) =>
  needsUnicode(s)
    ? s
    : s.replace(/‘|’/g, "'").replace(/“|”/g, '"').replace(/–|—/g, "-").replace(/•/g, "*").replace(/…/g, "...").replace(WIN_ANSI, "?");
const decodeEntities = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

function inlineRuns(tokens: MdToken[] | undefined, base: Omit<Run, "text"> = {}): Run[] {
  const runs: Run[] = [];
  for (const t of tokens ?? []) {
    switch (t.type) {
      case "strong":
        runs.push(...inlineRuns(t.tokens, { ...base, bold: true }));
        break;
      case "em":
        runs.push(...inlineRuns(t.tokens, { ...base, italic: true }));
        break;
      case "codespan":
        runs.push({ text: decodeEntities(t.text ?? ""), ...base, code: true });
        break;
      case "link":
        runs.push(...inlineRuns(t.tokens, base), { text: ` (${t.href})`, ...base });
        break;
      case "br":
        runs.push({ text: "\n", ...base });
        break;
      case "image":
        runs.push({ text: `[image: ${t.text ?? ""}]`, ...base, italic: true });
        break;
      case "del":
        runs.push(...inlineRuns(t.tokens, base));
        break;
      default:
        runs.push({ text: decodeEntities(t.text ?? t.raw ?? ""), ...base });
    }
  }
  return runs;
}

export async function markdownToPdf(
  source: { name: string; content: string },
  options: { pageSize: Exclude<PaperSizePreset, "fit">; orientation?: string; fontSize: number },
): Promise<GeneratedPdfOutput> {
  const { marked } = await import("marked");
  const tokens = marked.lexer(source.content) as unknown as MdToken[];
  await loadFontsFor(source.content);
  const doc = await PDFDocument.create();
  const fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
    boldItalic: await doc.embedFont(StandardFonts.HelveticaBoldOblique),
    mono: await doc.embedFont(StandardFonts.Courier),
  };
  const [pw, ph] = paperSize(options.pageSize, options.orientation);
  const margin = 54,
    maxW = pw - margin * 2;
  const body = Math.max(8, Math.min(20, options.fontSize || 11));
  let page = doc.addPage([pw, ph]);
  let y = ph - margin;
  const ink = rgb(0.1, 0.1, 0.14);
  const uink = new UnicodeInk(doc);
  const ensure = (h: number) => {
    if (y - h < margin) {
      page = doc.addPage([pw, ph]);
      y = ph - margin;
    }
  };
  const fontOf = (r: Run): PDFFont =>
    r.code ? fonts.mono : r.bold && r.italic ? fonts.boldItalic : r.bold ? fonts.bold : r.italic ? fonts.italic : fonts.regular;

  /** Word-wraps styled runs and draws them. `indent` shifts the left edge; returns nothing, moves `y`. */
  const paragraph = (runs: Run[], size: number, indent = 0, color = ink, bullet?: string) => {
    const width = maxW - indent;
    type Word = { text: string; font: PDFFont; w: number; uni?: boolean; bold?: boolean; italic?: boolean };
    const words: Word[] = [];
    const pushWord = (r: Run, part: string) => {
      const f = fontOf(r);
      if (needsUnicode(part)) {
        // languages written without spaces (Khmer, Thai, Chinese…) are cut between letters so they can wrap
        const pieces =
          measureUnicode(part, size, { bold: r.bold, italic: r.italic }) > width
            ? wrapMeasured(part, width, (t) => measureUnicode(t, size, { bold: r.bold, italic: r.italic }))
            : [part];
        pieces.forEach((pc, k) => {
          if (k) words.push({ text: "\n", font: f, w: 0 });
          words.push({
            text: pc,
            font: f,
            uni: true,
            bold: r.bold,
            italic: r.italic,
            w: measureUnicode(pc, size, { bold: r.bold, italic: r.italic }),
          });
        });
      } else words.push({ text: part, font: f, w: f.widthOfTextAtSize(part, size) });
    };
    for (const r of runs)
      for (const part of clean(r.text).split(/(\s+)/)) {
        if (!part) continue;
        if (part.includes("\n")) {
          words.push({ text: "\n", font: fontOf(r), w: 0 });
          continue;
        }
        pushWord(r, part);
      }
    const lines: Word[][] = [[]];
    let cur = 0;
    for (const w of words) {
      if (w.text === "\n") {
        lines.push([]);
        cur = 0;
        continue;
      }
      if (/^\s+$/.test(w.text) && cur === 0) continue;
      if (cur + w.w > width && lines[lines.length - 1].length && !/^\s+$/.test(w.text)) {
        lines.push([]);
        cur = 0;
      }
      lines[lines.length - 1].push(w);
      cur += w.w;
    }
    const lh = size * 1.4;
    lines.forEach((ln, i) => {
      ensure(lh);
      y -= lh;
      let x = margin + indent;
      if (i === 0 && bullet) page.drawText(clean(bullet), { x: x - size * 1.4, y, size, font: fonts.regular, color });
      for (const w of ln) {
        if (w.uni) uink.draw(page, w.text, { x, y, size, color, bold: w.bold, italic: w.italic });
        else page.drawText(w.text, { x, y, size, font: w.font, color });
        x += w.w;
      }
    });
  };
  const gap = (h: number) => {
    y -= h;
  };

  const block = (list: MdToken[], indent = 0) => {
    for (const t of list) {
      switch (t.type) {
        case "heading": {
          const size = [0, 22, 18, 15, 13, 12, 11][t.depth ?? 1] ?? 12;
          ensure(size * 2);
          gap(size * 0.6);
          paragraph(inlineRuns(t.tokens, { bold: true }), size, indent);
          if ((t.depth ?? 1) <= 2) {
            page.drawLine({
              start: { x: margin, y: y - 3 },
              end: { x: pw - margin, y: y - 3 },
              thickness: 0.5,
              color: rgb(0.8, 0.8, 0.84),
            });
            gap(4);
          }
          gap(size * 0.3);
          break;
        }
        case "paragraph":
          paragraph(inlineRuns(t.tokens), body, indent);
          gap(body * 0.6);
          break;
        case "text":
          paragraph(inlineRuns(t.tokens ?? [{ type: "text", text: t.text }]), body, indent);
          break;
        case "space":
          gap(body * 0.4);
          break;
        case "hr":
          ensure(12);
          gap(6);
          page.drawLine({ start: { x: margin, y }, end: { x: pw - margin, y }, thickness: 0.8, color: rgb(0.7, 0.7, 0.75) });
          gap(8);
          break;
        case "code": {
          const lines = clean(t.text ?? "").split("\n");
          const size = body - 1,
            lh = size * 1.35;
          gap(2);
          for (const l of lines) {
            ensure(lh);
            y -= lh;
            page.drawRectangle({ x: margin + indent, y: y - 2.5, width: maxW - indent, height: lh, color: rgb(0.95, 0.95, 0.97) });
            page.drawText(l.slice(0, Math.floor((maxW - indent - 8) / (size * 0.6))), {
              x: margin + indent + 4,
              y,
              size,
              font: fonts.mono,
              color: ink,
            });
          }
          gap(body * 0.7);
          break;
        }
        case "blockquote":
          block(t.tokens ?? [], indent + 14);
          break;
        case "list": {
          let n = typeof t.start === "number" ? t.start : 1;
          for (const item of t.items ?? []) {
            const label = t.ordered ? `${n++}.` : "-";
            const inner = (item.tokens ?? []).filter((x) => x.type !== "space");
            const first = inner[0] && (inner[0].type === "text" || inner[0].type === "paragraph") ? inner[0] : null;
            paragraph(
              first ? inlineRuns(first.tokens ?? [{ type: "text", text: first.text }]) : [{ text: "" }],
              body,
              indent + 18,
              ink,
              label,
            );
            block(inner.slice(first ? 1 : 0), indent + 18);
          }
          gap(body * 0.4);
          break;
        }
        case "table": {
          const header = (t.header ?? []).map((c) => c.text),
            rows = (t.rows ?? []).map((r) => r.map((c) => c.text));
          const cols = Math.max(header.length, ...rows.map((r) => r.length), 1),
            cw = (maxW - indent) / cols,
            size = body - 1,
            lh = size * 1.5;
          const row = (cells: string[], bold: boolean) => {
            ensure(lh);
            y -= lh;
            cells.forEach((c, i) =>
              page.drawText(clean(decodeEntities(c)).slice(0, Math.max(1, Math.floor(cw / (size * 0.5)))), {
                x: margin + indent + i * cw + 2,
                y,
                size,
                font: bold ? fonts.bold : fonts.regular,
                color: ink,
              }),
            );
            page.drawLine({
              start: { x: margin + indent, y: y - 3 },
              end: { x: pw - margin, y: y - 3 },
              thickness: 0.4,
              color: rgb(0.8, 0.8, 0.84),
            });
          };
          row(header, true);
          rows.forEach((r) => row(r, false));
          gap(body * 0.6);
          break;
        }
        case "html":
          break;
        default:
          if (t.raw?.trim()) paragraph([{ text: t.raw }], body, indent);
      }
    }
  };
  block(tokens);
  await uink.flush();
  return { filename: `${stemOf(source.name)}.pdf`, blob: pdfBlob(await doc.save()), pageCount: doc.getPageCount() };
}

// ───────────────────────── PDF -> HTML ─────────────────────────

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function pdfToHtmlResult(
  file: File,
  options: { pages?: string; password?: string; includeImages?: boolean },
  onProgress?: (pct: number) => void,
): Promise<{ filename: string; html: string; pageCount: number; images: number }> {
  const res = await extractPdfPagesText(file, { pages: options.pages, password: options.password, ignoreWhitespace: true }, (p) =>
    onProgress?.(Math.round(p * 0.7)),
  );
  const byPage = new Map<number, string[]>();
  let imageCount = 0;
  if (options.includeImages !== false) {
    try {
      const ex = await extractImagesFromPdf(file, { password: options.password, minSize: 24 });
      let total = 0;
      for (const im of ex.images) {
        total += im.blob.size;
        if (total > 20 * 1024 * 1024) break;
        const bytes = await readBytes(im.blob);
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        const mime = im.format === "jpg" ? "image/jpeg" : "image/png";
        if (im.format === "jp2") continue;
        const arr = byPage.get(im.pageNumber) ?? [];
        arr.push(
          `<figure><img alt="${esc(im.filename)}" width="${im.width}" height="${im.height}" src="data:${mime};base64,${btoa(bin)}"></figure>`,
        );
        byPage.set(im.pageNumber, arr);
        imageCount++;
      }
    } catch {
      /* pictures are optional */
    }
  }
  const title = stemOf(file.name);
  const sections = res.pages
    .map((p) => {
      const heads = new Set(p.headings ?? []);
      const body = p.lines.map((l) => (heads.has(l) ? `<h2>${esc(l)}</h2>` : `<p>${esc(l)}</p>`)).join("\n    ");
      return `  <section id="page-${p.page}" aria-label="Page ${p.page}">\n    <h3 class="pg">Page ${p.page}</h3>\n    ${body}\n    ${(byPage.get(p.page) ?? []).join("\n    ")}\n  </section>`;
    })
    .join("\n");
  const html = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(title)}</title>\n<style>body{font:16px/1.6 system-ui,sans-serif;max-width:780px;margin:2rem auto;padding:0 1rem;color:#1a1a22}section{border-top:1px solid #ddd;padding:1rem 0}.pg{color:#777;font-size:.8rem;text-transform:uppercase;letter-spacing:.06em}img{max-width:100%;height:auto}figure{margin:1rem 0}</style>\n</head>\n<body>\n  <h1>${esc(title)}</h1>\n${sections}\n</body>\n</html>\n`;
  onProgress?.(100);
  return { filename: `${title}.html`, html, pageCount: res.pageCount, images: imageCount };
}

// ───────────────────────── PDF -> Excel ─────────────────────────

const CURRENCY: Record<string, string> = { $: '"$"', "€": '"€"', "£": '"£"', "¥": '"¥"', "៛": '"៛"' };

/** A table cell as Excel should store it: real numbers for amounts, money and percentages (with a matching format),
 *  text for everything else, including ids with leading zeros ("00123") and phone numbers ("+855..."). */
export function toExcelCell(raw: string): { value: string | number; numFmt?: string } {
  const c = raw.trim();
  const m = /^(\()?(-)?([$€£¥៛])?\s?(-)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(%)?(\))?$/.exec(c);
  if (!m || (m[1] && !m[8]) || (!m[1] && m[8])) return { value: raw };
  const [, open, neg1, cur, neg2, int, frac = "", pct] = m;
  if (/^0\d/.test(int.replace(/,/g, ""))) return { value: raw }; // leading zero: an id, keep as text
  let n = Number(int.replace(/,/g, "") + frac);
  if (open || neg1 || neg2) n = -n;
  const decimals = frac ? "." + "0".repeat(frac.length - 1) : "";
  const grouped = int.includes(",") || !!cur ? "#,##0" : "0";
  if (pct) return { value: n / 100, numFmt: `0${decimals}%` };
  if (cur) {
    const f = `${CURRENCY[cur]}${grouped}${decimals}`;
    return { value: n, numFmt: open ? `${f};(${f})` : `${f};-${f}` };
  }
  return { value: n, numFmt: int.includes(",") ? `#,##0${decimals}` : undefined };
}

/** Styled workbook: one sheet per table ("Page 1 - Table 2"), coloured header, filter, frozen header, banding.
 *  Numbers like "1,200" become real numbers; "$49.00", ids with leading zeros etc. stay text. */
export async function tablesToXlsxBlob(tables: Pick<ExtractedPdfTable, "page" | "table" | "rows">[]): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Learning Mode";
  const used = new Set<string>();
  for (const t of tables) {
    let name = `Page ${t.page} - Table ${t.table}`.slice(0, 31);
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${name.slice(0, 26)} (${n})`;
    used.add(name.toLowerCase());
    const ws = wb.addWorksheet(name);
    t.rows.forEach((r, ri) => {
      const row = ws.addRow(r.map((c) => (ri === 0 ? c : toExcelCell(c).value)));
      if (ri > 0)
        r.forEach((c, ci) => {
          const f = toExcelCell(c).numFmt;
          if (f) row.getCell(ci + 1).numFmt = f;
        });
    });
    styleTableSheet(ws);
  }
  if (tables.length === 0) wb.addWorksheet("Sheet1");
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export async function pdfToXlsxResult(
  file: File,
  options: { pages?: string; password?: string },
  onProgress?: (pct: number) => void,
): Promise<{ filename: string; blob: Blob; sheets: number; tables: number }> {
  const extracted = await extractTablesFromPdf(
    file,
    { ...DEFAULT_EXTRACT_TABLES_OPTIONS, pages: options.pages ?? "" },
    options.password,
    (p) => onProgress?.(Math.round(p * 0.7)),
  );
  let tables: ExtractedPdfTable[] = extracted.tables;
  let fromText = false;
  if (tables.length === 0) {
    fromText = true;
    const txt = await extractPdfPagesText(file, { pages: options.pages, password: options.password, ignoreWhitespace: true });
    tables = txt.pages
      .filter((p) => p.lines.length)
      .map((p, i) => ({
        id: `p${p.page}-t${i + 1}`,
        page: p.page,
        table: 1,
        rows: p.lines.map((l) => l.split(/\s{2,}|\t/).map((c) => c.trim())),
      }));
  }
  if (tables.length === 0) throw new Error(runtimeT("engineErrors.pdf.noTablesOrTextWere"));
  const blob = await tablesToXlsxBlob(tables);
  onProgress?.(100);
  return { filename: `${stemOf(file.name)}.xlsx`, blob, sheets: tables.length, tables: fromText ? 0 : tables.length };
}

// ───────────────────────── PDF -> PowerPoint ─────────────────────────

const toDataUrl = (blob: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });

/** One slide per page, sized like the page, each showing the page as a crisp image (same approach as the server engine). */
export async function pdfToPptxResult(
  file: File,
  options: {
    dpi?: number;
    pages?: string;
    password?: string;
    render?: (file: File, o: { dpi: number; pages?: string; password?: string }) => Promise<RenderedPageImage[]>;
  },
  onProgress?: (pct: number) => void,
): Promise<{ filename: string; blob: Blob; slides: number }> {
  const dpi = options.dpi ?? 150;
  const render =
    options.render ??
    ((f, o) =>
      renderPdfPagesToImages(f, stemOf(f.name), { format: "png", dpi: o.dpi, pages: o.pages, password: o.password }, (p) =>
        onProgress?.(Math.round(p * 0.8)),
      ));
  const imgs = await render(file, { dpi, pages: options.pages, password: options.password });
  if (imgs.length === 0) throw new Error(runtimeT("engineErrors.pdf.thisPdfHasNoPages"));
  const PptxGen = (await import("pptxgenjs")).default;
  const pptx = new PptxGen();
  const wIn = imgs[0].width / dpi,
    hIn = imgs[0].height / dpi;
  pptx.defineLayout({ name: "PDFPAGE", width: wIn, height: hIn });
  pptx.layout = "PDFPAGE";
  for (const im of imgs) {
    const slide = pptx.addSlide();
    slide.addImage({ data: await toDataUrl(im.blob), x: 0, y: 0, w: wIn, h: hIn });
  }
  const out = (await pptx.write({ outputType: "arraybuffer" })) as ArrayBuffer;
  onProgress?.(100);
  return {
    filename: `${stemOf(file.name)}.pptx`,
    blob: new Blob([out], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }),
    slides: imgs.length,
  };
}

// ───────────────────────── PDF -> Word (.docx) ─────────────────────────

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const CTRL_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f]/g;
const escXml = (s: string) =>
  s.replace(CTRL_RE, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function docxParagraph(text: string, style?: "Heading2"): string {
  const pPr = style
    ? `<w:pPr><w:pStyle w:val="${style}"/><w:spacing w:before="160" w:after="80"/></w:pPr>`
    : `<w:pPr><w:spacing w:after="100"/></w:pPr>`;
  const rPr = style ? `<w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="1E293B"/></w:rPr>` : "";
  return `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${escXml(text)}</w:t></w:r></w:p>`;
}

function docxTable(rows: string[][]): string {
  const cols = Math.max(1, ...rows.map((r) => r.length));
  const cellW = Math.floor(9360 / cols); // 6.5 in content width in dxa
  const grid = `<w:tblGrid>${Array.from({ length: cols }, () => `<w:gridCol w:w="${cellW}"/>`).join("")}</w:tblGrid>`;
  const trs = rows
    .map((row, ri) => {
      const cells = Array.from({ length: cols }, (_, ci) => {
        const val = escXml(row[ci] ?? "");
        const shd = ri === 0 ? `<w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>` : "";
        const rPr = ri === 0 ? `<w:rPr><w:b/></w:rPr>` : "";
        return `<w:tc><w:tcPr><w:tcW w:w="${cellW}" w:type="dxa"/>${shd}<w:tcMar><w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar></w:tcPr><w:p><w:pPr><w:spacing w:after="40"/></w:pPr><w:r>${rPr}<w:t xml:space="preserve">${val}</w:t></w:r></w:p></w:tc>`;
      }).join("");
      return `<w:tr>${cells}</w:tr>`;
    })
    .join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/></w:tblBorders></w:tblPr>${grid}${trs}</w:tbl>`;
}

function docxDrawing(rId: string, docPrId: number, pxW: number, pxH: number, name: string): string {
  const maxEmuW = 5943600; // 6.5 in
  const maxEmuH = 7772400; // 8.5 in
  const rawW = Math.max(1, pxW) * 9525;
  const rawH = Math.max(1, pxH) * 9525;
  const scale = Math.min(1, maxEmuW / rawW, maxEmuH / rawH);
  const cx = Math.max(9525, Math.round(rawW * scale));
  const cy = Math.max(9525, Math.round(rawH * scale));
  const safeName = escXml(name);
  return `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${docPrId}" name="${safeName}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${safeName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

export async function pdfToDocxResult(
  file: File,
  options: { pages?: string; includeImages?: boolean; pageBreaks?: boolean; password?: string },
  onProgress?: (pct: number) => void,
): Promise<{ filename: string; blob: Blob; pages: number; tables: number; images: number }> {
  const res = await extractPdfPagesText(file, { pages: options.pages, password: options.password, ignoreWhitespace: true }, (p) =>
    onProgress?.(Math.round(p * 0.4)),
  );
  if (res.pages.length === 0) throw new Error(runtimeT("engineErrors.pdf.thisPdfHasNoPages"));

  const selectedSet = new Set(res.pages.map((p) => p.page));
  const tablesByPage = new Map<number, ExtractedPdfTable[]>();
  let tableCount = 0;
  try {
    const extTables = await extractTablesFromPdf(
      file,
      { ...DEFAULT_EXTRACT_TABLES_OPTIONS, pages: options.pages ?? "" },
      options.password,
      (p) => onProgress?.(40 + Math.round(p * 0.2)),
    );
    for (const t of extTables.tables) {
      if (!selectedSet.has(t.page) || t.rows.length === 0) continue;
      const arr = tablesByPage.get(t.page) ?? [];
      arr.push(t);
      tablesByPage.set(t.page, arr);
      tableCount++;
    }
  } catch {
    /* tables are optional */
  }

  interface ImgSlot {
    ext: "png" | "jpg";
    bytes: Uint8Array;
    width: number;
    height: number;
    name: string;
  }
  const imgsByPage = new Map<number, ImgSlot[]>();
  if (options.includeImages !== false) {
    try {
      const ex = await extractImagesFromPdf(file, { password: options.password, minSize: 24 });
      let totalImgBytes = 0;
      for (const im of ex.images) {
        if (!selectedSet.has(im.pageNumber) || im.format === "jp2") continue;
        if (totalImgBytes + im.blob.size > 25 * 1024 * 1024) break;
        totalImgBytes += im.blob.size;
        const arr = imgsByPage.get(im.pageNumber) ?? [];
        arr.push({
          ext: im.format === "jpg" ? "jpg" : "png",
          bytes: await readBytes(im.blob),
          width: im.width,
          height: im.height,
          name: im.filename,
        });
        imgsByPage.set(im.pageNumber, arr);
      }
    } catch {
      /* pictures are optional */
    }
  }

  // Scanned PDF fallback: render empty pages as crisp page images so nothing is lost.
  if (typeof document !== "undefined") {
    for (const p of res.pages) {
      const hasContent = p.lines.length > 0 || (tablesByPage.get(p.page)?.length ?? 0) > 0 || (imgsByPage.get(p.page)?.length ?? 0) > 0;
      if (!hasContent) {
        try {
          const [rendered] = await renderPdfPagesToImages(file, stemOf(file.name), {
            pages: String(p.page),
            dpi: 150,
            format: "png",
            password: options.password,
          });
          if (rendered) {
            imgsByPage.set(p.page, [
              {
                ext: "png",
                bytes: await readBytes(rendered.blob),
                width: rendered.width,
                height: rendered.height,
                name: rendered.filename,
              },
            ]);
          }
        } catch {
          /* ignore fallback failure on headless canvas */
        }
      }
    }
  }

  onProgress?.(75);
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  const title = stemOf(file.name);
  const mediaRels: { id: string; target: string; ext: "png" | "jpg"; bytes: Uint8Array }[] = [];
  const usedExts = new Set<"png" | "jpg">();
  let imgCounter = 0;
  let relNum = 2; // rId1 = styles.xml

  const bodyParts: string[] = [];
  res.pages.forEach((p, idx) => {
    const heads = new Set(p.headings ?? []);
    for (const line of p.lines) {
      bodyParts.push(docxParagraph(line, heads.has(line) ? "Heading2" : undefined));
    }
    for (const tbl of tablesByPage.get(p.page) ?? []) {
      bodyParts.push(docxTable(tbl.rows));
    }
    for (const im of imgsByPage.get(p.page) ?? []) {
      const n = ++imgCounter;
      const rId = `rId${relNum++}`;
      const target = `media/image${n}.${im.ext}`;
      usedExts.add(im.ext);
      mediaRels.push({ id: rId, target, ext: im.ext, bytes: im.bytes });
      zip.file(`word/${target}`, im.bytes);
      bodyParts.push(docxDrawing(rId, n, im.width, im.height, im.name));
    }
    if (options.pageBreaks !== false && idx < res.pages.length - 1) {
      bodyParts.push(`<w:p><w:r><w:br w:type="page"/></w:r></w:p>`);
    }
  });
  if (bodyParts.length === 0) bodyParts.push(docxParagraph(""));

  const extDefaults = [
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`,
    `<Default Extension="xml" ContentType="application/xml"/>`,
    usedExts.has("png") ? `<Default Extension="png" ContentType="image/png"/>` : "",
    usedExts.has("jpg") ? `<Default Extension="jpg" ContentType="image/jpeg"/>` : "",
  ].join("");

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${extDefaults}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
  );
  zip.file(
    "docProps/core.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escXml(title.slice(0, 200))}</dc:title></cp:coreProperties>`,
  );
  zip.file(
    "word/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="1E293B"/></w:rPr></w:style></w:styles>`,
  );
  const relItems = [
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
    ...mediaRels.map(
      (m) =>
        `<Relationship Id="${m.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${m.target}"/>`,
    ),
  ].join("");
  zip.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relItems}</Relationships>`,
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${bodyParts.join("")}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`,
  );

  const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  onProgress?.(100);
  return {
    filename: `${title}.docx`,
    blob: new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: DOCX_MIME }),
    pages: res.pages.length,
    tables: tableCount,
    images: imgCounter,
  };
}

export { readText as readTextFile };
