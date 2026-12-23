/* Shared tabular / file validation helpers (port of file_common.py, file_tabular.py, data_common.py). */
import { commaNum } from "./py";
import { csvRead, csvRow, pyRegex } from "./pytext";
import { TextOut } from "./report";
import { xErr } from "./xkit";
import { runtimeT } from "@/i18n/runtime";

export const DELIMS: Record<string, string> = { comma: ",", semicolon: ";", tab: "\t", pipe: "|" };
export const MAX_ROWS = 1_000_000;
export const MAX_COLS = 5_000;
export const MAX_CELLS = 10_000_000;
export const MAX_PARTS = 200;
export const MAX_OUT_COLS = 2_000;

const NUM_RX = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
const NUM_THOUSANDS_RX = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/;
const INVISIBLE_RX = /[\u200b\u200c\u200d\u2060\ufeff\u00ad]/g;
const CONTROL_RX = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g;

export interface UploadedFile {
  name: string;
  bytes: Uint8Array;
}

export interface Table {
  name: string;
  header: string[];
  rows: string[][];
  delim: string;
  hasHeader: boolean;
  padded: number;
  widened: number;
}

export function extOf(name: string): string {
  const m = /\.[^.]+$/.exec(name || "");
  return m ? m[0].toLowerCase() : "";
}

export function asciiName(name: string, fallback = "file", maxLen = 100): string {
  const base = (name || "").replace(/\\/g, "/").split("/").pop() ?? "";
  const folded = base.normalize("NFKD").replace(/[^\x00-\x7f]/g, "");
  let cleaned = folded
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/\.{2,}/g, ".")
    .replace(/^[._-]+|[._-]+$/g, "");
  cleaned = cleaned.slice(0, maxLen).replace(/^[._-]+|[._-]+$/g, "");
  return cleaned || fallback;
}

export function asciiStem(name: string, fallback = "file"): string {
  const base = (name || "").replace(/\\/g, "/").split("/").pop() ?? "";
  const stem = base.replace(/\.[^.]+$/, "");
  return asciiName(stem, fallback, 80);
}

export async function needInputs(
  files: File[],
  nMin: number,
  nMax: number,
  accept: string[] | "*",
  label = "file",
): Promise<UploadedFile[]> {
  if (files.length < nMin || files.length > nMax) {
    throw xErr(
      "WRONG_FILE_COUNT",
      nMin === nMax
        ? runtimeT("engineErrors.shared.uploadExactly", { nMin, label })
        : runtimeT("engineErrors.shared.uploadBetween", { nMin, nMax, label }),
    );
  }
  const out: UploadedFile[] = [];
  for (const f of files) {
    const ext = extOf(f.name);
    if (accept !== "*" && !accept.includes(ext)) {
      throw xErr(
        "UNSUPPORTED_TYPE",
        runtimeT("engineErrors.shared.unsupportedFileTypeAccepted", { unknown: ext || "unknown", accept: accept.join(", ") }),
      );
    }
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (!bytes.length) throw xErr("EMPTY_FILE", runtimeT("engineErrors.shared.theUploadedFileIsEmpty"));
    out.push({ name: f.name, bytes });
  }
  return out;
}

export function looksBinary(data: Uint8Array): boolean {
  const head = data.subarray(0, 8192);
  if (
    (head[0] === 0xff && head[1] === 0xfe) ||
    (head[0] === 0xfe && head[1] === 0xff) ||
    (head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf)
  ) {
    return false;
  }
  return head.includes(0);
}

export function decodeText(data: Uint8Array, encoding = "auto"): [string, string] {
  if (encoding === "auto") {
    if (data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf) {
      return [new TextDecoder("utf-8").decode(data.subarray(3)), "utf-8-sig"];
    }
    if ((data[0] === 0xff && data[1] === 0xfe) || (data[0] === 0xfe && data[1] === 0xff)) {
      const le = data[0] === 0xff;
      return [new TextDecoder(le ? "utf-16le" : "utf-16be").decode(data.subarray(2)), "utf-16"];
    }
    try {
      return [new TextDecoder("utf-8", { fatal: true }).decode(data), "utf-8"];
    } catch {
      return [new TextDecoder("windows-1252").decode(data), "cp1252"];
    }
  }
  const map: Record<string, string> = {
    "utf-8": "utf-8",
    "windows-1252": "windows-1252",
    "iso-8859-1": "iso-8859-1",
    "utf-16": "utf-16le",
  };
  const label = map[encoding] ?? "utf-8";
  let text = new TextDecoder(label).decode(data);
  if (text.startsWith("\ufeff")) text = text.slice(1);
  return [
    text,
    encoding === "utf-16" ? "utf-16" : encoding === "windows-1252" ? "cp1252" : encoding === "iso-8859-1" ? "latin-1" : encoding,
  ];
}

export function detectDelimiter(text: string): string {
  const sample = text.slice(0, 65536);
  let lines = sample
    .split(/\r?\n|\r/)
    .filter((ln) => ln.trim())
    .slice(0, 30);
  if (sample.length === 65536 && lines.length > 1) lines = lines.slice(0, -1);
  let best = ",";
  let bestRatio = 0.0;
  let bestMode = 0;
  for (const d of [",", ";", "\t", "|"]) {
    const counts = lines.map((ln) => {
      try {
        const parsed = csvRead(ln, d);
        return parsed[0]?.length ?? 1;
      } catch {
        return 1;
      }
    });
    if (!counts.length) continue;
    const freq = new Map<number, number>();
    for (const c of counts) freq.set(c, (freq.get(c) ?? 0) + 1);
    let mode = counts[0];
    let modeCount = 0;
    for (const [k, v] of freq) {
      if (v > modeCount || (v === modeCount && k > mode)) {
        mode = k;
        modeCount = v;
      }
    }
    if (mode < 2) continue;
    const ratio = Number((modeCount / counts.length).toFixed(2));
    if (ratio > bestRatio || (ratio === bestRatio && mode > bestMode)) {
      best = d;
      bestRatio = ratio;
      bestMode = mode;
    }
  }
  return best;
}

export function parseCsv(text: string, delimiter = "auto"): [string[][], string] {
  if (text.includes("\0")) {
    throw xErr("BINARY_FILE", runtimeT("engineErrors.shared.thisDoesNotLookLike"));
  }
  const d = DELIMS[delimiter] ?? detectDelimiter(text);
  let rawRows: string[][];
  try {
    rawRows = csvRead(text, d);
  } catch (e) {
    throw xErr("CSV_INVALID", runtimeT("engineErrors.shared.theCsvCouldNotBe", { message: (e as Error).message }));
  }
  const rows = rawRows.filter((r) => r.length > 0);
  return [rows, d];
}

export function protectCell(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  if (s.length && "=+-@\t\r".includes(s[0]) && !NUM_RX.test(s)) {
    return "'" + s;
  }
  return s;
}

export function toCsvText(rows: unknown[][], delimiter: string, protect = true, crlf = false): string {
  const lt = crlf ? "\r\n" : "\n";
  return rows.map((r) => csvRow(protect ? r.map(protectCell) : r, delimiter, lt)).join(lt) + lt;
}

export function uniqueHeaders(cells: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  cells.forEach((h, idx) => {
    const base = (h || "").trim() || `column_${idx + 1}`;
    let name = base;
    let n = 1;
    while (seen.has(name)) {
      n++;
      name = `${base}_${n}`;
    }
    seen.add(name);
    out.push(name);
  });
  return out;
}

export function loadTable(file: UploadedFile, p: Record<string, unknown>, headerOverride?: boolean): Table {
  if (looksBinary(file.bytes)) {
    throw xErr("BINARY_FILE", runtimeT("engineErrors.shared.thisDoesNotLookLike"));
  }
  const [text] = decodeText(file.bytes, String(p.encoding ?? "auto"));
  const [rows, d] = parseCsv(text, String(p.delimiter ?? "auto"));
  if (!rows.length) throw xErr("EMPTY_TABLE", runtimeT("engineErrors.shared.hasNoRowsInIt", { file: asciiName(file.name) }));
  const hasHeader = headerOverride !== undefined ? headerOverride : p.header !== false;
  const width = Math.max(...rows.map((r) => r.length));
  if (width > MAX_COLS)
    throw xErr("TOO_MANY_COLUMNS", runtimeT("engineErrors.shared.thisFileHasMoreThan", { MAX_COLS: commaNum(MAX_COLS) }));
  let padded = 0;
  let widened = 0;
  let head: string[];
  let body: string[][];
  if (hasHeader) {
    head = [...rows[0]];
    body = rows.slice(1);
    if (width > head.length) {
      widened = body.filter((r) => r.length > rows[0].length).length;
      while (head.length < width) head.push("");
    }
    head = uniqueHeaders(head);
  } else {
    head = Array.from({ length: width }, (_, i) => `column_${i + 1}`);
    body = rows;
  }
  const fixed = body.map((r) => {
    if (r.length < width) {
      padded++;
      return [...r, ...Array<string>(width - r.length).fill("")];
    }
    return r;
  });
  return { name: file.name, header: head, rows: fixed, delim: d, hasHeader, padded, widened };
}

export function colIndex(ref: string, header: string[]): number {
  const exact = header.indexOf(ref);
  if (exact !== -1) return exact;
  const low = header.map((h) => h.toLowerCase());
  const ci = low.indexOf(ref.toLowerCase());
  if (ci !== -1) return ci;
  if (/^\d+$/.test(ref)) {
    const n = Number(ref);
    if (n >= 1 && n <= header.length) return n - 1;
  }
  if (/^[A-Za-z]{1,3}$/.test(ref)) {
    let n = 0;
    for (const ch of ref.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64;
    if (n >= 1 && n <= header.length) return n - 1;
  }
  const preview = header.slice(0, 12).join(", ") + (header.length > 12 ? " ..." : "");
  throw xErr(
    "COLUMN_NOT_FOUND",
    `There is no column '${ref.slice(0, 40)}'. Use a header name, a number (1) or a letter (A). Columns here: ${preview}.`,
  );
}

export function resolveCols(spec: unknown, header: string[], required = false, label = "columns"): number[] {
  const items = String(spec ?? "")
    .split(/[,\n;]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 500);
  if (!items.length) {
    if (required) throw xErr("MISSING_OPTION", runtimeT("engineErrors.shared.chooseThe", { label }));
    return [];
  }
  return items.map((i) => colIndex(i, header));
}

export function toNum(s: unknown): number | null {
  if (typeof s !== "string") return null;
  const t = s.trim();
  let v: number;
  if (NUM_RX.test(t)) v = Number(t);
  else if (NUM_THOUSANDS_RX.test(t)) v = Number(t.replace(/,/g, ""));
  else return null;
  return Number.isFinite(v) ? v : null;
}

export function toDateMs(s: string): number | null {
  const t = (s || "").trim();
  if (!t) return null;
  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})[-/](\d{2})[-/](\d{2})$/.exec(t))) {
    return validateDt(Number(m[1]), Number(m[2]), Number(m[3]), 0, 0, 0);
  }
  if ((m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t))) {
    const a = Number(m[1]),
      b = Number(m[2]),
      y = Number(m[3]);
    if (b >= 1 && b <= 12) return validateDt(y, b, a, 0, 0, 0); // %d/%m/%Y
    if (a >= 1 && a <= 12) return validateDt(y, a, b, 0, 0, 0); // %m/%d/%Y
  }
  if ((m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(t))) {
    return validateDt(Number(m[3]), Number(m[2]), Number(m[1]), 0, 0, 0);
  }
  if ((m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:Z|[+-]\d{2}:\d{2})?$/.exec(t))) {
    return validateDt(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  }
  const ms = Date.parse(t);
  return Number.isNaN(ms) ? null : ms;
}

function validateDt(y: number, m: number, d: number, hh: number, mm: number, ss: number): number | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || hh > 23 || mm > 59 || ss > 59) return null;
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mm, ss));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.getTime();
}

export function fmtNum(v: number): string {
  if (!Number.isFinite(v)) return "";
  if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
  return Number(v.toPrecision(10)).toString();
}

export function cleanCell(s: string, trim = true, collapse = true, invisible = true): string {
  let out = s;
  if (invisible)
    out = out
      .replace(INVISIBLE_RX, "")
      .replace(CONTROL_RX, "")
      .replace(/\u00a0/g, " ");
  if (collapse) out = out.replace(/[ \t\u2000-\u200a\u202f\u205f\u3000]+/g, " ");
  if (trim) out = out.trim();
  return out;
}

export function columnType(values: string[]): "empty" | "integer" | "number" | "boolean" | "date" | "text" {
  const vals = values.map((v) => v.trim()).filter(Boolean);
  if (!vals.length) return "empty";
  if (vals.every((v) => /^[+-]?(0|[1-9]\d{0,17})$/.test(v))) return "integer";
  if (vals.every((v) => toNum(v) !== null && !/^[+-]?0\d/.test(v))) return "number";
  if (vals.every((v) => ["true", "false", "yes", "no", "y", "n"].includes(v.toLowerCase()))) return "boolean";
  if (vals.slice(0, 2000).every((v) => toDateMs(v) !== null)) return "date";
  return "text";
}

export function checkSize(rows: unknown[][], cols: number) {
  if (rows.length > MAX_ROWS || rows.length * Math.max(cols, 1) > MAX_CELLS) {
    throw xErr(
      "TOO_MANY_ROWS",
      runtimeT("engineErrors.shared.theResultWouldHaveMore", { MAX_ROWS: commaNum(MAX_ROWS), MAX_CELLS: commaNum(MAX_CELLS) }),
    );
  }
}

export function csvBytesText(header: string[] | null, rows: unknown[][], p: Record<string, unknown>, delim: string): string {
  const all = header ? [header, ...rows] : rows;
  const text = toCsvText(all, delim, p.protect !== false);
  return p.bom !== false ? "\ufeff" + text : text;
}

export function csvResult(
  tName: string,
  header: string[],
  rows: unknown[][],
  hasHeader: boolean,
  p: Record<string, unknown>,
  delim: string,
  suffix: string,
  meta: Record<string, unknown>,
): TextOut {
  checkSize(rows, header.length);
  const choice = String(p.outDelimiter ?? "same");
  const d = choice === "same" ? delim : (DELIMS[choice] ?? delim);
  const ext = d === "\t" ? ".tsv" : ".csv";
  const text = csvBytesText(hasHeader ? header : null, rows, p, d);
  return new TextOut(text, `${asciiStem(tName, "data")}-${suffix}${ext}`, "text/csv", {
    rows: rows.length,
    columns: header.length,
    ...meta,
  });
}

export function mean(nums: number[]): number {
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export function median(nums: number[]): number {
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function stdev(nums: number[]): number {
  const mu = mean(nums);
  const sq = nums.reduce((acc, x) => acc + (x - mu) ** 2, 0);
  return Math.sqrt(sq / (nums.length - 1));
}

export function aggregate(func: string, cells: string[]): string {
  const nonEmpty = cells.filter((c) => c.trim() !== "");
  if (func === "count") return String(nonEmpty.length);
  if (func === "distinct") return String(new Set(nonEmpty).size);
  if (func === "first") return nonEmpty[0] ?? "";
  if (func === "last") return nonEmpty[nonEmpty.length - 1] ?? "";
  const nums = cells.map(toNum).filter((n): n is number => n !== null);
  if (!nums.length) return "";
  if (func === "sum") return fmtNum(nums.reduce((a, b) => a + b, 0));
  if (func === "avg") return fmtNum(mean(nums));
  if (func === "min") return fmtNum(Math.min(...nums));
  if (func === "max") return fmtNum(Math.max(...nums));
  if (func === "median") return fmtNum(median(nums));
  throw xErr("INVALID_OPTION", runtimeT("engineErrors.shared.unknownFunction", { func }));
}

export function compileUserRx(pattern: string, ignoreCase: boolean): RegExp {
  try {
    return pyRegex(pattern, { ignoreCase, global: false });
  } catch {
    throw xErr("INVALID_REGEX", runtimeT("engineErrors.shared.theRegularExpressionPatternCould"));
  }
}
