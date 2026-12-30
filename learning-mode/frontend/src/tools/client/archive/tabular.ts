import type { ToolParams } from "../shared/params";
/* Spreadsheet & CSV conversion tools (port of file_tabular.py). */
import ExcelJS from "exceljs";
import { styleTableSheet } from "@/lib/excel-style";
import { FileOut, TextOut } from "../shared/report";
import { csvRead } from "../shared/pytext";
import {
  asciiName,
  asciiStem,
  decodeText,
  DELIMS,
  detectDelimiter,
  looksBinary,
  MAX_COLS,
  MAX_ROWS,
  needInputs,
  parseCsv,
  protectCell,
  toCsvText,
  uniqueHeaders,
} from "../shared/tabular";
import { xErr } from "../shared/xkit";
import { buildZipBytes, crc32, isZipBytes, uniqueMemberName, type ArchiveMember } from "./common";
import { archiveLabel } from "./kh";
import { runtimeT } from "@/i18n/runtime";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const ZIP_MIME = "application/zip";
const CSV_EXT = [".csv", ".tsv", ".txt"];
const DELIM_NAMES: Record<string, string> = { ",": "comma", ";": "semicolon", "\t": "tab", "|": "pipe" };
const OUT_DELIMS: Record<string, string> = { comma: ",", semicolon: ";", tab: "\t", pipe: "|" };
const MAX_SHEETS = 30;
const MAX_CELLS = 1_500_000;

function coerceCell(s: string): unknown {
  const t = s.trim();
  if (!t) return null;
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === "true";
  if (/^[+-]?0\d/.test(t)) return s;
  if (/^[+-]?\d{1,14}$/.test(t)) {
    const n = Number(t);
    if (Number.isSafeInteger(n)) return n;
  }
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(t)) {
    const n = Number(t);
    if (Number.isFinite(n) && Math.abs(n) < 1e15) return n;
  }
  return s;
}

function sanitizeSheetTitle(raw: string, used: Set<string>): string {
  const cleaned =
    raw
      .replace(/[[\]*?:/\\]/g, "_")
      .trim()
      .slice(0, 31) || "Sheet";
  let cand = cleaned;
  let n = 1;
  while (used.has(cand.toLowerCase())) {
    n++;
    const suf = `_${n}`;
    cand = cleaned.slice(0, 31 - suf.length) + suf;
  }
  used.add(cand.toLowerCase());
  return cand;
}

async function makeXlsxBytes(sheets: Array<[string, unknown[][]]>, header = true, freeze = true): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const used = new Set<string>();
  for (const [title, rows] of sheets) {
    const ws = wb.addWorksheet(sanitizeSheetTitle(title, used));
    for (let r = 0; r < rows.length; r++) ws.addRow(rows[r] as ExcelJS.CellValue[]);
    if (header && rows.length > 0) {
      styleTableSheet(ws);
      if (!freeze) ws.views = [];
    }
  }
  const ab = await wb.xlsx.writeBuffer();
  return new Uint8Array(ab);
}

async function openWorkbook(data: Uint8Array): Promise<ExcelJS.Workbook> {
  if (!isZipBytes(data)) throw xErr("NOT_XLSX", runtimeT("engineErrors.archive.thisIsNotAnXlsx"));
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(data.slice().buffer);
  } catch {
    throw xErr("XLSX_INVALID", runtimeT("engineErrors.archive.thisWorkbookIsDamagedOr"));
  }
  if (!wb.worksheets.length) throw xErr("EMPTY_TABLE", runtimeT("engineErrors.archive.thisWorkbookHasNoSheets"));
  return wb;
}

function pickSheets(wb: ExcelJS.Workbook, p: Record<string, unknown>): ExcelJS.Worksheet[] {
  const sheets = wb.worksheets;
  if (!sheets.length) throw xErr("EMPTY_TABLE", runtimeT("engineErrors.archive.thisWorkbookHasNoSheets"));
  if (p.allSheets) return sheets.slice(0, MAX_SHEETS);
  const want = String(p.sheet ?? "").trim();
  if (!want) return [sheets[0]];
  if (/^\d+$/.test(want)) {
    const idx = Number(want);
    if (idx >= 1 && idx <= sheets.length) return [sheets[idx - 1]];
  }
  const found = sheets.find((s) => s.name.toLowerCase() === want.toLowerCase());
  if (found) return [found];
  const avail = sheets
    .slice(0, 10)
    .map((s) => s.name)
    .join(", ");
  throw xErr("SHEET_NOT_FOUND", runtimeT("engineErrors.archive.noSheetCalledThisWorkbook", { want: want.slice(0, 40), avail }));
}

function unwrapCellValue(v: unknown): unknown {
  if (v === null || v === undefined) return null;
  if (typeof v === "object") {
    if (v instanceof Date) return v;
    const o = v as Record<string, unknown>;
    if ("result" in o) return unwrapCellValue(o.result);
    if (Array.isArray(o.richText)) {
      return (o.richText as Array<{ text?: string }>).map((r) => r.text ?? "").join("");
    }
    if ("text" in o && typeof o.text === "string") return o.text;
    if ("error" in o) return String(o.error);
  }
  return v;
}

function sheetRows(ws: ExcelJS.Worksheet): unknown[][] {
  const rows: unknown[][] = [];
  let cells = 0;
  const maxR = Math.min(ws.actualRowCount || ws.rowCount, MAX_ROWS + 5);
  for (let r = 1; r <= maxR; r++) {
    if (rows.length >= MAX_ROWS)
      throw xErr("TOO_MANY_ROWS", runtimeT("engineErrors.archive.thisSheetHasMoreThan", { US: MAX_ROWS.toLocaleString("en-US") }));
    const row = ws.getRow(r);
    const vals: unknown[] = [];
    const colCnt = row.actualCellCount ? Math.max(row.cellCount, row.actualCellCount) : 0;
    for (let c = 1; c <= colCnt; c++) {
      vals.push(unwrapCellValue(row.getCell(c).value));
    }
    while (vals.length && (vals[vals.length - 1] === null || vals[vals.length - 1] === "")) vals.pop();
    cells += vals.length;
    if (cells > MAX_CELLS)
      throw xErr("TOO_MANY_ROWS", runtimeT("engineErrors.archive.thisSheetHasMoreThan2", { US: MAX_CELLS.toLocaleString("en-US") }));
    rows.push(vals);
  }
  while (rows.length && rows[rows.length - 1].length === 0) rows.pop();
  return rows;
}

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "";
    if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
    return v.toPrecision(15).replace(/(?:\.0+|(\.\d+?)0+)$/, "$1");
  }
  if (v instanceof Date) {
    const isoStr = v.toISOString();
    return isoStr.endsWith("T00:00:00.000Z") ? isoStr.slice(0, 10) : isoStr.slice(0, 19).replace("T", " ");
  }
  return String(v);
}

function jsonValue(v: unknown): unknown {
  if (v === null || v === undefined) return null;
  if (typeof v === "boolean" || typeof v === "string") return v;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (v instanceof Date) {
    const isoStr = v.toISOString();
    return isoStr.endsWith("T00:00:00.000Z") ? isoStr.slice(0, 10) : isoStr.slice(0, 19);
  }
  return String(v);
}

function flattenJson(val: unknown, prefix: string, out: Record<string, unknown>, depth = 0): void {
  if (val && typeof val === "object" && !Array.isArray(val) && Object.keys(val).length && depth < 8) {
    for (const [k, v] of Object.entries(val)) {
      flattenJson(v, prefix ? `${prefix}.${k}` : k, out, depth + 1);
    }
  } else {
    out[prefix || "value"] = val;
  }
}

function sheetVal(v: unknown): unknown {
  if (v !== null && typeof v === "object") return JSON.stringify(v);
  if (typeof v === "number" && !Number.isFinite(v)) return null;
  return v;
}

function tableFromJson(items: unknown[], flatten: boolean): unknown[][] {
  if (!items.length) return [];
  if (items.every((x) => x !== null && typeof x === "object" && !Array.isArray(x))) {
    const recs: Record<string, unknown>[] = [];
    const cols: string[] = [];
    const colSet = new Set<string>();
    for (const it of items) {
      const rec: Record<string, unknown> = {};
      if (flatten) flattenJson(it, "", rec);
      else Object.assign(rec, it);
      recs.push(rec);
      for (const k of Object.keys(rec)) {
        if (!colSet.has(k)) {
          colSet.add(k);
          cols.push(k);
        }
      }
      if (cols.length > MAX_COLS)
        throw xErr("TOO_MANY_COLUMNS", runtimeT("engineErrors.archive.thisJsonHasMoreThan", { US: MAX_COLS.toLocaleString("en-US") }));
    }
    return [cols, ...recs.map((r) => cols.map((k) => sheetVal(r[k] ?? null)))];
  }
  if (items.every((x) => Array.isArray(x))) {
    return (items as unknown[][]).map((r) => r.map(sheetVal));
  }
  return [["value"], ...items.map((x) => [sheetVal(x)])];
}

function readCsvInput(
  data: Uint8Array,
  p: Record<string, unknown>,
): {
  rows: string[][];
  delim: string;
  encoding: string;
} {
  if (looksBinary(data)) throw xErr("BINARY_FILE", runtimeT("engineErrors.archive.thisFileLooksLikeA"));
  const [text, enc] = decodeText(data, String(p.encoding ?? "auto"));
  const delimPref = String(p.delimiter ?? "auto");
  const d = delimPref === "auto" ? detectDelimiter(text) : (DELIMS[delimPref] ?? ",");
  let rows: string[][];
  try {
    rows = csvRead(text, d);
  } catch (e) {
    throw xErr("CSV_INVALID", runtimeT("engineErrors.archive.thisCsvCouldNotBe", { message: (e as Error).message }));
  }
  if (!rows.length) throw xErr("EMPTY_TABLE", runtimeT("engineErrors.archive.thisCsvFileIsEmpty"));
  if (rows.length > MAX_ROWS)
    throw xErr("TOO_MANY_ROWS", runtimeT("engineErrors.archive.thisCsvHasMoreThan", { US: MAX_ROWS.toLocaleString("en-US") }));
  const cols = Math.max(...rows.map((r) => r.length));
  if (cols > MAX_COLS)
    throw xErr("TOO_MANY_COLUMNS", runtimeT("engineErrors.archive.thisCsvHasMoreThan2", { US: MAX_COLS.toLocaleString("en-US") }));
  return { rows, delim: d, encoding: enc };
}

export const ARCHIVE_TABULAR_HANDLERS: Record<string, (p: ToolParams, files: File[]) => Promise<FileOut | TextOut>> = {
  "csv-to-excel": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, archiveLabel("CSV file"));
    const { rows, delim, encoding } = readCsvInput(up[0].bytes, p);
    const header = p.header !== false;
    const finalRows: unknown[][] = p.numbers !== false ? rows.map((r, i) => (header && i === 0 ? r : r.map(coerceCell))) : rows;
    const title = String(p.sheetName ?? "Sheet1").trim() || "Sheet1";
    const out = await makeXlsxBytes([[title, finalRows]], header, p.freeze !== false);
    const maxCols = Math.max(...rows.map((r) => r.length));
    return new FileOut(new Blob([out.slice().buffer], { type: XLSX_MIME }), `${asciiStem(up[0].name, "spreadsheet")}.xlsx`, {
      rows: rows.length,
      columns: maxCols,
      delimiter: DELIM_NAMES[delim] ?? delim,
      encoding,
      sizeAfter: out.length,
    });
  },

  "excel-to-csv": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".xlsx"], archiveLabel("Excel workbook"));
    const wb = await openWorkbook(up[0].bytes);
    const chosen = pickSheets(wb, p);
    const delim = OUT_DELIMS[String(p.delimiter ?? "comma")] ?? ",";
    const crlf = p.lineEnding === "crlf";
    const quoteAll = Boolean(p.quoteAll);
    const protect = p.protect !== false;
    const bom = p.bom !== false;
    const ext = delim === "\t" ? ".tsv" : ".csv";
    const outputs: Array<{ title: string; text: string; rows: number }> = [];
    for (const ws of chosen) {
      const rows = sheetRows(ws);
      const columns = rows.reduce((max, row) => Math.max(max, row.length), 0);
      if (rows.length * columns > MAX_CELLS)
        throw xErr("TOO_MANY_ROWS", runtimeT("engineErrors.archive.thisSheetHasMoreThan2", { US: MAX_CELLS.toLocaleString("en-US") }));
      const rws = rows.map((row) => Array.from({ length: columns }, (_, index) => cellText(row[index])));
      const text = quoteAll
        ? rws.map((r) => r.map((c) => `"${(protect ? protectCell(c) : c).replace(/"/g, '""')}"`).join(delim)).join(crlf ? "\r\n" : "\n") +
          (crlf ? "\r\n" : "\n")
        : toCsvText(rws, delim, protect, crlf);
      outputs.push({ title: ws.name, text: bom ? `\ufeff${text}` : text, rows: rws.length });
    }
    const base = asciiStem(up[0].name, "spreadsheet");
    if (outputs.length === 1) {
      const o1 = outputs[0];
      return new TextOut(o1.text, `${base}${ext}`, "text/csv", { rows: o1.rows, sheet: o1.title.slice(0, 40) });
    }
    const used = new Set<string>();
    const te = new TextEncoder();
    const members: ArchiveMember[] = outputs.map((o) => ({
      name: uniqueMemberName(`${asciiName(o.title, "sheet")}${ext}`, used),
      data: te.encode(o.text),
    }));
    const zip = await buildZipBytes(members);
    return new FileOut(new Blob([zip.slice().buffer], { type: ZIP_MIME }), `${base}-sheets.zip`, {
      sheets: outputs.length,
      rows: outputs.reduce((s, o) => s + o.rows, 0),
    });
  },

  "excel-to-json": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".xlsx"], archiveLabel("Excel workbook"));
    const wb = await openWorkbook(up[0].bytes);
    const chosen = pickSheets(wb, p);
    const useHeader = p.header !== false;
    const tables: Record<string, unknown[]> = {};
    for (const ws of chosen) {
      const rows = sheetRows(ws);
      let body: unknown[];
      if (useHeader && rows.length) {
        const keys = uniqueHeaders(rows[0].map((v, i) => cellText(v).trim() || `column_${i + 1}`));
        body = rows.slice(1).map((r) => {
          const obj: Record<string, unknown> = {};
          keys.forEach((k, i) => {
            obj[k] = i < r.length ? jsonValue(r[i]) : null;
          });
          return obj;
        });
      } else {
        body = rows.map((r) => r.map(jsonValue));
      }
      tables[ws.name] = body;
    }
    const payload = chosen.length > 1 ? tables : tables[chosen[0].name];
    const pretty = p.pretty !== false;
    const text = pretty ? JSON.stringify(payload, null, 2) : JSON.stringify(payload);
    const count = Object.values(tables).reduce((s, v) => s + v.length, 0);
    return new TextOut(text, `${asciiStem(up[0].name, "spreadsheet")}.json`, "application/json", {
      records: count,
      sheets: Object.keys(tables).length,
    });
  },

  "json-file-to-excel": async (p, files) => {
    const up = await needInputs(files, 1, 1, [".json"], archiveLabel("JSON file"));
    const [text] = decodeText(up[0].bytes, "auto");
    let doc: unknown;
    try {
      doc = JSON.parse(text);
    } catch {
      throw xErr("INVALID_JSON", runtimeT("engineErrors.archive.thisFileIsNotValid"));
    }
    const flatten = p.flatten !== false;
    const sheets: Array<[string, unknown[][]]> = [];
    const defName = String(p.sheetName ?? "Sheet1").trim() || "Sheet1";
    if (doc && typeof doc === "object" && !Array.isArray(doc) && Object.keys(doc).length && Object.values(doc).every(Array.isArray)) {
      for (const [k, v] of Object.entries(doc).slice(0, MAX_SHEETS)) {
        sheets.push([k, tableFromJson(v as unknown[], flatten)]);
      }
    } else if (Array.isArray(doc)) {
      sheets.push([defName, tableFromJson(doc, flatten)]);
    } else if (doc && typeof doc === "object") {
      sheets.push([defName, tableFromJson([doc], flatten)]);
    } else {
      throw xErr("JSON_NOT_TABULAR", runtimeT("engineErrors.archive.theJsonNeedsToBe"));
    }
    if (!sheets.some(([, r]) => r.length > 0)) throw xErr("EMPTY_TABLE", runtimeT("engineErrors.archive.theJsonHasNoRecords"));
    const out = await makeXlsxBytes(sheets, true, true);
    const totalRows = sheets.reduce((s, [, r]) => s + Math.max(r.length - 1, 0), 0);
    return new FileOut(new Blob([out.slice().buffer], { type: XLSX_MIME }), `${asciiStem(up[0].name, "data")}.xlsx`, {
      sheets: sheets.length,
      rows: totalRows,
      sizeAfter: out.length,
    });
  },

  "csv-delimiter-converter": async (p, files) => {
    const up = await needInputs(files, 1, 1, CSV_EXT, archiveLabel("CSV file"));
    const { rows, delim, encoding } = readCsvInput(up[0].bytes, p);
    const target = OUT_DELIMS[String(p.to ?? "semicolon")] ?? ";";
    const crlf = p.lineEnding === "crlf";
    const rawText = Boolean(p.quoteAll)
      ? rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(target)).join(crlf ? "\r\n" : "\n") + (crlf ? "\r\n" : "\n")
      : toCsvText(rows, target, Boolean(p.protect), crlf);
    const text = p.bom ? `\ufeff${rawText}` : rawText;
    const ext = target === "\t" ? ".tsv" : ".csv";
    return new TextOut(text, `${asciiStem(up[0].name, "data")}${ext}`, "text/csv", {
      rows: rows.length,
      columns: Math.max(...rows.map((r) => r.length)),
      from: DELIM_NAMES[delim] ?? delim,
      to: DELIM_NAMES[target] ?? target,
      encoding,
    });
  },

  "merge-csv-files": async (p, files) => {
    const up = await needInputs(files, 2, 20, CSV_EXT, archiveLabel("CSV files"));
    const mode = String(p.headers ?? "match");
    const delimPref = String(p.delimiter ?? "auto");
    const parsed: Array<[string, string[][]]> = [];
    for (const f of up) {
      if (looksBinary(f.bytes)) throw xErr("BINARY_FILE", runtimeT("engineErrors.archive.doesNotLookLikeA", { f: asciiName(f.name) }));
      const [text] = decodeText(f.bytes, "auto");
      const [rows] = parseCsv(text, delimPref);
      if (rows.length) parsed.push([asciiName(f.name), rows]);
    }
    if (parsed.length < 2) throw xErr("EMPTY_TABLE", runtimeT("engineErrors.archive.atLeastTwoOfThe"));
    const addSource = Boolean(p.addSource);
    let merged: string[][];
    if (mode === "none") {
      merged = parsed.flatMap(([fn, rows]) => rows.map((r) => (addSource ? [...r, fn] : r)));
    } else if (mode === "same") {
      const first = parsed[0][1][0];
      merged = [addSource ? [...first, "source_file"] : first];
      for (const [fn, rows] of parsed) {
        if (JSON.stringify(rows[0].map((h) => h.trim())) !== JSON.stringify(first.map((h) => h.trim()))) {
          throw xErr("HEADER_MISMATCH", runtimeT("engineErrors.archive.theHeaderRowOfIs", { fn }));
        }
        for (const r of rows.slice(1)) merged.push(addSource ? [...r, fn] : r);
      }
    } else {
      const cols: string[] = [];
      const colSet = new Set<string>();
      const perFile: Array<[string, string[], string[][]]> = [];
      for (const [fn, rows] of parsed) {
        const names = uniqueHeaders(rows[0].map((h, i) => h.trim() || `column_${i + 1}`));
        for (const h of names) {
          if (!colSet.has(h)) {
            colSet.add(h);
            cols.push(h);
          }
        }
        perFile.push([fn, names, rows.slice(1)]);
      }
      if (cols.length > MAX_COLS)
        throw xErr("TOO_MANY_COLUMNS", runtimeT("engineErrors.archive.theMergedFileWouldHave", { US: MAX_COLS.toLocaleString("en-US") }));
      const idxMap = new Map(cols.map((c, i) => [c, i]));
      merged = [addSource ? [...cols, "source_file"] : cols];
      for (const [fn, names, body] of perFile) {
        for (const r of body) {
          const row = new Array<string>(cols.length).fill("");
          for (let i = 0; i < Math.min(r.length, names.length); i++) {
            row[idxMap.get(names[i])!] = r[i];
          }
          merged.push(addSource ? [...row, fn] : row);
        }
      }
    }
    if (merged.length > MAX_ROWS)
      throw xErr("TOO_MANY_ROWS", runtimeT("engineErrors.archive.theMergedFileWouldHave2", { US: MAX_ROWS.toLocaleString("en-US") }));
    const target = OUT_DELIMS[String(p.to ?? "comma")] ?? ",";
    const rawText = toCsvText(merged, target, Boolean(p.protect));
    const text = p.bom ? `\ufeff${rawText}` : rawText;
    const ext = target === "\t" ? ".tsv" : ".csv";
    return new TextOut(text, `merged${ext}`, "text/csv", {
      files: parsed.length,
      rows: merged.length - (mode === "none" ? 0 : 1),
      columns: Math.max(...merged.map((r) => r.length)),
    });
  },
};

void crc32;
