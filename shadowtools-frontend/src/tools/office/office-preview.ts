/**
 * Read the *content* of Office files (Excel / PowerPoint / Word) in the browser, for a preview.
 * These are all ZIP-of-XML (OOXML), so no server and no new dependency: exceljs reads workbooks,
 * JSZip reads the slide / document XML. Legacy binary .xls / .doc / .ppt are NOT OOXML and are not handled here.
 *
 * This is a read-only preview of the text/tables, not a pixel-perfect render (images, fonts and exact
 * layout are not shown). For PowerPoint and Word that is the realistic limit without converting the file.
 */
import JSZip from "jszip";

export const XLSX_RE = /\.(xlsx|xlsm|xltx)$/i;
export const DOCX_RE = /\.(docx|docm|dotx)$/i;
export const PPTX_RE = /\.(pptx|pptm|potx)$/i;

const XML_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeXml(s: string): string {
  return s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return XML_ENTITIES[e] ?? m;
  });
}

// ─────────────────────────────── Excel ───────────────────────────────

export interface SheetPreview {
  name: string;
  rows: string[][];
  truncatedRows: boolean;
  truncatedCols: boolean;
}

function cellText(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as { text?: unknown; result?: unknown; richText?: { text?: string }[]; hyperlink?: string; formula?: string };
    if (Array.isArray(o.richText)) return o.richText.map((t) => t.text ?? "").join("");
    if (o.text != null) return String(o.text);
    if (o.result != null) return String(o.result);
    if (o.hyperlink != null) return String(o.hyperlink);
    if (o.formula != null) return "";
    return "";
  }
  return String(v);
}

export async function readXlsxSheets(file: Blob, maxRows = 200, maxCols = 30): Promise<SheetPreview[]> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const out: SheetPreview[] = [];
  wb.eachSheet((ws) => {
    const totalRows = ws.actualRowCount || ws.rowCount || 0;
    const totalCols = ws.actualColumnCount || ws.columnCount || 0;
    const rowCount = Math.min(totalRows, maxRows);
    const colCount = Math.min(totalCols, maxCols);
    const rows: string[][] = [];
    for (let r = 1; r <= rowCount; r++) {
      const row = ws.getRow(r);
      const cells: string[] = [];
      for (let c = 1; c <= colCount; c++) cells.push(cellText(row.getCell(c).value));
      rows.push(cells);
    }
    out.push({ name: ws.name, rows, truncatedRows: totalRows > maxRows, truncatedCols: totalCols > maxCols });
  });
  return out;
}

// ─────────────────────────────── PowerPoint ───────────────────────────────

export interface SlidePreview {
  lines: string[];
}

export async function readPptxSlides(file: Blob): Promise<SlidePreview[]> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const names = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/(\d+)/)![1]) - Number(b.match(/(\d+)/)![1]));
  const slides: SlidePreview[] = [];
  for (const name of names) {
    const xml = await zip.files[name].async("string");
    const lines: string[] = [];
    for (const para of xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)) {
      const runs = [...para[1].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((m) => decodeXml(m[1]));
      const line = runs.join("").trim();
      if (line) lines.push(line);
    }
    slides.push({ lines });
  }
  return slides;
}

// ─────────────────────────────── Word ───────────────────────────────

export async function readDocxText(file: Blob): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const doc = zip.files["word/document.xml"];
  if (!doc) return "";
  const xml = await doc.async("string");
  const paras = [...xml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)].map((m) => m[0]);
  const blocks = paras.length
    ? paras.map((p) =>
        [...p.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => decodeXml(m[1])).join("").replace(/<w:tab\b[^>]*\/>/g, "\t"),
      )
    : [...xml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => decodeXml(m[1]));
  return blocks.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
