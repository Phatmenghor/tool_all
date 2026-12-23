/**
 * Read the *content* of Office files (Excel / PowerPoint / Word) in the browser, for a preview.
 * These are all ZIP-of-XML (OOXML), so no server and no new dependency: exceljs reads workbooks,
 * JSZip reads the slide / document XML. Legacy binary .xls / .doc / .ppt are NOT OOXML and are not handled here.
 *
 * This is a read-only preview of the text, tables and embedded pictures, not a pixel-perfect render (fonts and
 * exact layout are not reproduced). For PowerPoint and Word that is the realistic limit without converting the file.
 */
import JSZip from "jszip";

export const XLSX_RE = /\.(xlsx|xlsm|xltx)$/i;
export const DOCX_RE = /\.(docx|docm|dotx)$/i;
export const PPTX_RE = /\.(pptx|pptm|potx)$/i;

const XML_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function decodeXml(s: string): string {
  return s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return XML_ENTITIES[e] ?? m;
  });
}

// ─────────────────────────────── Excel ───────────────────────────────

/** One cell as Excel shows it: text plus the look (font, fill, alignment). Colours are CSS hex. */
export interface CellPreview {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  bg?: string;
  align?: "left" | "center" | "right";
  wrap?: boolean;
  /** Numbers and dates are right-aligned by default, as in Excel. */
  numeric?: boolean;
}

export interface MergePreview {
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
}

export interface SheetPreview {
  name: string;
  /** Plain text of each cell (rows × columns). */
  rows: string[][];
  /** Same grid with formatting. */
  cells: CellPreview[][];
  /** Column widths in CSS pixels. */
  colWidths: number[];
  /** Merged ranges, 0-based, clipped to the previewed area. */
  merges: MergePreview[];
  truncatedRows: boolean;
  truncatedCols: boolean;
}

function cellText(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as {
      text?: unknown;
      result?: unknown;
      richText?: { text?: string }[];
      hyperlink?: string;
      formula?: string;
      error?: string;
    };
    if (Array.isArray(o.richText)) return o.richText.map((t) => t.text ?? "").join("");
    if (o.text != null) return String(o.text);
    if (o.result != null) return o.result instanceof Date ? o.result.toISOString().slice(0, 10) : String(o.result);
    if (o.error != null) return String(o.error);
    if (o.hyperlink != null) return String(o.hyperlink);
    if (o.formula != null) return "";
    return "";
  }
  return String(v);
}

/** ARGB ("FF1F4E79") -> "#1f4e79"; theme / indexed colours are not resolved (undefined). */
function argbToCss(c?: { argb?: string }): string | undefined {
  const argb = c?.argb;
  if (!argb || !/^[0-9a-f]{6,8}$/i.test(argb)) return undefined;
  return `#${argb.slice(-6).toLowerCase()}`;
}

function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function parseRef(ref: string): { row: number; col: number } | null {
  const m = ref.replace(/\$/g, "").match(/^([A-Z]+)(\d+)$/i);
  return m ? { row: Number(m[2]) - 1, col: colIndex(m[1]) } : null;
}

/** Applies the common Excel number formats (decimals, thousands, %, currency); anything else shows the plain value. */
export function formatNumberValue(n: number, fmt?: string): string {
  if (!fmt || fmt === "General") return String(n);
  const sect = fmt.split(";")[0];
  if (/[ymdhs]/i.test(sect.replace(/"[^"]*"|\[[^\]]*\]/g, "")) && !/0|#/.test(sect)) return String(n);
  const pct = sect.includes("%");
  const v = pct ? n * 100 : n;
  const dec = (sect.match(/\.([0#]+)/)?.[1] ?? "").length;
  const grouped = /#,##|0,0/.test(sect);
  let out = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: grouped });
  const lit =
    sect
      .match(/"([^"]*)"/g)
      ?.map((x) => x.slice(1, -1))
      .join("") ?? "";
  const cur = sect.match(/[$€£¥]|\[\$([^\]-]*)/);
  const sym = cur ? (cur[1] ?? cur[0]) : "";
  const idx = sect.search(/[0#]/);
  const prefixSym = sym && sect.slice(0, idx).includes(cur![0]);
  out = (prefixSym ? sym : "") + out + (!prefixSym && sym ? sym : "") + (pct ? "%" : "") + (lit && !sym ? lit : "");
  return (v < 0 ? "-" : "") + out;
}

interface ExcelCellLike {
  numFmt?: string;
  value: unknown;
  type?: number;
  font?: { bold?: boolean; italic?: boolean; underline?: unknown; strike?: boolean; color?: { argb?: string } };
  fill?: { type?: string; pattern?: string; fgColor?: { argb?: string } };
  alignment?: { horizontal?: string; wrapText?: boolean };
}

function cellPreview(cell: ExcelCellLike): CellPreview {
  let text = cellText(cell.value);
  const v = cell.value as { result?: unknown } | null;
  const raw = v && typeof v === "object" && "result" in v ? v.result : cell.value;
  if (typeof raw === "number" && cell.numFmt) text = formatNumberValue(raw, cell.numFmt);
  const out: CellPreview = { text };
  if (typeof raw === "number" || raw instanceof Date) out.numeric = true;
  const f = cell.font;
  if (f?.bold) out.bold = true;
  if (f?.italic) out.italic = true;
  if (f?.underline && f.underline !== "none") out.underline = true;
  if (f?.strike) out.strike = true;
  const color = argbToCss(f?.color);
  if (color && color !== "#000000") out.color = color;
  if (cell.fill?.type === "pattern" && cell.fill.pattern === "solid") {
    const bg = argbToCss(cell.fill.fgColor);
    if (bg && bg !== "#ffffff") out.bg = bg;
  }
  const h = cell.alignment?.horizontal;
  if (h === "center" || h === "centerContinuous") out.align = "center";
  else if (h === "right") out.align = "right";
  else if (h === "left") out.align = "left";
  if (cell.alignment?.wrapText) out.wrap = true;
  return out;
}

export async function readXlsxSheets(file: Blob, maxRows = 200, maxCols = 30): Promise<SheetPreview[]> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const out: SheetPreview[] = [];
  wb.eachSheet((ws) => {
    const totalRows = ws.actualRowCount ? ws.rowCount : 0;
    const totalCols = ws.actualColumnCount ? ws.columnCount : 0;
    const rowCount = Math.min(totalRows, maxRows);
    const colCount = Math.min(totalCols, maxCols);
    const rows: string[][] = [];
    const cells: CellPreview[][] = [];
    for (let r = 1; r <= rowCount; r++) {
      const row = ws.getRow(r);
      const texts: string[] = [];
      const styled: CellPreview[] = [];
      for (let c = 1; c <= colCount; c++) {
        const p = cellPreview(row.getCell(c) as unknown as ExcelCellLike);
        texts.push(p.text);
        styled.push(p);
      }
      rows.push(texts);
      cells.push(styled);
    }
    // Excel width unit ≈ one "0" of the default font: ~7 px each plus padding; 8.43 (default) ≈ 64 px
    // A column without a saved width is sized to its longest value (as if double-clicked in Excel), within limits.
    const colWidths = Array.from({ length: colCount }, (_, i) => {
      const w = ws.getColumn(i + 1).width;
      // numbers are never cut off in Excel, so a saved width still grows to fit them
      const numbers = cells.reduce((m, row) => Math.max(m, row[i]?.numeric ? row[i].text.length * 7.5 + 14 : 0), 0);
      if (w != null) return Math.round(Math.min(480, Math.max(24, w * 7 + 5, numbers)));
      const longest = cells.reduce((m, row) => Math.max(m, row[i]?.wrap ? 0 : (row[i]?.text.length ?? 0) * (row[i]?.bold ? 8 : 7.5)), 0);
      return Math.round(Math.min(320, Math.max(64, longest + 14)));
    });
    const merges: MergePreview[] = [];
    const model = (ws as unknown as { model?: { merges?: string[] } }).model;
    for (const range of model?.merges ?? []) {
      const [a, b] = range.split(":");
      const tl = parseRef(a);
      const br = parseRef(b ?? a);
      if (!tl || !br || tl.row >= rowCount || tl.col >= colCount) continue;
      merges.push({
        row: tl.row,
        col: tl.col,
        rowSpan: Math.min(br.row, rowCount - 1) - tl.row + 1,
        colSpan: Math.min(br.col, colCount - 1) - tl.col + 1,
      });
    }
    out.push({ name: ws.name, rows, cells, colWidths, merges, truncatedRows: totalRows > maxRows, truncatedCols: totalCols > maxCols });
  });
  return out;
}

// ─────────────────────────────── shared: relationships + pictures ───────────────────────────────

/** Picture formats a browser can show; EMF/WMF/TIFF drawings inside Office files are skipped. */
const WEB_IMAGE_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  bmp: "image/bmp",
  webp: "image/webp",
  svg: "image/svg+xml",
};

export function attr(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
}

/** Resolve "../media/image1.png" against the folder of the part that references it. */
export function resolvePath(baseDir: string, target: string): string {
  const parts = (target.startsWith("/") ? target.slice(1) : `${baseDir}/${target}`).split("/");
  const out: string[] = [];
  for (const p of parts) {
    if (p === "..") out.pop();
    else if (p && p !== ".") out.push(p);
  }
  return out.join("/");
}

/** rId -> zip path of every relationship of one part (e.g. ppt/slides/_rels/slide1.xml.rels). */
export async function readRels(zip: JSZip, relsPath: string, baseDir: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const rels = zip.files[relsPath];
  if (!rels) return map;
  const xml = await rels.async("string");
  for (const m of xml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(m[0], "Id");
    const target = attr(m[0], "Target");
    if (id && target && attr(m[0], "TargetMode") !== "External") map.set(id, resolvePath(baseDir, target));
  }
  return map;
}

export async function readPicture(zip: JSZip, path: string | undefined): Promise<Blob | null> {
  if (!path || !zip.files[path]) return null;
  const mime = WEB_IMAGE_MIME[path.split(".").pop()?.toLowerCase() ?? ""];
  if (!mime) return null;
  return new Blob([(await zip.files[path].async("uint8array")) as BlobPart], { type: mime });
}

// ─────────────────────────────── PowerPoint ───────────────────────────────

export interface SlidePreview {
  lines: string[];
  /** Pictures placed on the slide, in the order they appear. */
  images: Blob[];
}

/** Slide part names in presentation order (presentation.xml's slide list), falling back to slide number order. */
export async function slideOrder(zip: JSZip): Promise<string[]> {
  const numbered = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/(\d+)/)![1]) - Number(b.match(/(\d+)/)![1]));
  const pres = zip.files["ppt/presentation.xml"];
  if (!pres) return numbered;
  const rels = await readRels(zip, "ppt/_rels/presentation.xml.rels", "ppt");
  const ordered = [...(await pres.async("string")).matchAll(/<p:sldId\b[^>]*>/g)]
    .map((m) => rels.get(attr(m[0], "r:id") ?? ""))
    .filter((n): n is string => !!n && !!zip.files[n]);
  return ordered.length ? ordered : numbered;
}

export async function readPptxSlides(file: Blob): Promise<SlidePreview[]> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slides: SlidePreview[] = [];
  for (const name of await slideOrder(zip)) {
    const xml = await zip.files[name].async("string");
    const lines: string[] = [];
    for (const para of xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)) {
      const runs = [...para[1].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((m) => decodeXml(m[1]));
      const line = runs.join("").trim();
      if (line) lines.push(line);
    }
    const file = name.split("/").pop()!;
    const rels = await readRels(zip, `ppt/slides/_rels/${file}.rels`, "ppt/slides");
    const images: Blob[] = [];
    const seen = new Set<string>();
    for (const m of xml.matchAll(/<a:blip\b[^>]*>/g)) {
      const path = rels.get(attr(m[0], "r:embed") ?? "");
      if (!path || seen.has(path)) continue;
      seen.add(path);
      const pic = await readPicture(zip, path);
      if (pic) images.push(pic);
    }
    slides.push({ lines, images });
  }
  return slides;
}

// ─────────────────────────────── Word ───────────────────────────────

const PARA_RE = /<w:p\b[^>]*\/>|<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;

export async function readDocxText(file: Blob): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const doc = zip.files["word/document.xml"];
  if (!doc) return "";
  const xml = await doc.async("string");
  const paras = [...xml.matchAll(PARA_RE)].map((m) => m[0]);
  const blocks = paras.length
    ? paras.map((p) =>
        [...p.replace(/<w:tab\b[^>]*\/>/g, "<w:t>\t</w:t>").matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)]
          .map((m) => decodeXml(m[1]))
          .join(""),
      )
    : [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((m) => decodeXml(m[1]));
  return blocks
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A run property is on when present and not switched off (w:val="0" / "false" / "none"). */
function isOn(rPr: string, tag: string): boolean {
  const m = rPr.match(new RegExp(`<w:${tag}\\b([^>]*)\\/?>`));
  if (!m) return false;
  const v = attr(m[1], "w:val");
  return v == null || !/^(0|false|none)$/i.test(v);
}

async function blobToDataUrl(b: Blob): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${b.type};base64,${btoa(bin)}`;
}

/**
 * Word body as simple HTML: headings, bold / italic / underline, line breaks, bullet and numbered items (shown as
 * bullets), tables and embedded pictures (as data: URLs so a sandboxed frame can show them). The caller sanitises it.
 */
export async function readDocxHtml(file: Blob): Promise<{ html: string; text: string }> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const doc = zip.files["word/document.xml"];
  if (!doc) return { html: "", text: "" };
  const xml = await doc.async("string");
  const rels = await readRels(zip, "word/_rels/document.xml.rels", "word");
  const pictures = new Map<string, string>();

  const runHtml = async (run: string): Promise<string> => {
    const rPr = run.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/)?.[1] ?? "";
    let out = "";
    for (const m of run.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:(?:br|cr)\b[^>]*\/>|<a:blip\b[^>]*>/g)) {
      if (m[1] != null) out += esc(decodeXml(m[1]));
      else if (m[0].startsWith("<w:tab")) out += "&emsp;";
      else if (m[0].startsWith("<a:blip")) {
        const path = rels.get(attr(m[0], "r:embed") ?? "");
        if (!path) continue;
        if (!pictures.has(path)) {
          const pic = await readPicture(zip, path);
          pictures.set(path, pic ? await blobToDataUrl(pic) : "");
        }
        const src = pictures.get(path);
        if (src) out += `<img src="${src}" alt="">`;
      } else out += "<br>";
    }
    if (!out) return "";
    if (isOn(rPr, "b")) out = `<strong>${out}</strong>`;
    if (isOn(rPr, "i")) out = `<em>${out}</em>`;
    if (isOn(rPr, "u")) out = `<u>${out}</u>`;
    if (isOn(rPr, "strike")) out = `<s>${out}</s>`;
    return out;
  };

  const paraHtml = async (p: string, inCell = false): Promise<string> => {
    let body = "";
    for (const r of p.matchAll(/<w:r\b[^>]*>[\s\S]*?<\/w:r>/g)) body += await runHtml(r[0]);
    if (inCell) return body;
    const style = p.match(/<w:pStyle\b[^>]*w:val="([^"]*)"/)?.[1] ?? "";
    const level = /^title$/i.test(style) ? 1 : Number(style.match(/^heading\s*([1-6])$/i)?.[1] ?? 0);
    if (level && body) return `<h${level}>${body}</h${level}>`;
    if (/<w:numPr>/.test(p) && body) return `<ul><li>${body}</li></ul>`;
    const align = p.match(/<w:jc\b[^>]*w:val="(center|right|both)"/)?.[1];
    const css = align === "center" || align === "right" ? ` style="text-align:${align}"` : "";
    return `<p${css}>${body || "&nbsp;"}</p>`;
  };

  const parts: string[] = [];
  for (const m of xml.matchAll(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>|<w:p\b[^>]*\/>|<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)) {
    const block = m[0];
    if (!block.startsWith("<w:tbl")) {
      parts.push(await paraHtml(block));
      continue;
    }
    const rows: string[] = [];
    for (const tr of block.matchAll(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g)) {
      const cells: string[] = [];
      for (const tc of tr[0].matchAll(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g)) {
        const span = Number(tc[0].match(/<w:gridSpan\b[^>]*w:val="(\d+)"/)?.[1] ?? 1);
        const paras: string[] = [];
        for (const pm of tc[0].matchAll(PARA_RE)) paras.push(await paraHtml(pm[0], true));
        cells.push(`<td${span > 1 ? ` colspan="${span}"` : ""}>${paras.join("<br>")}</td>`);
      }
      rows.push(`<tr>${cells.join("")}</tr>`);
    }
    parts.push(`<table>${rows.join("")}</table>`);
  }
  // consecutive list items share one list
  const html = parts.join("\n").replace(/<\/ul>\n<ul>/g, "\n");
  return { html, text: await readDocxText(file) };
}
