/* Reads pasted datasets (CSV, TSV, JSON array, JSON Lines) into rows, so the dataset tools accept whatever the other tools export. */
import type { Row } from "./format";
import { fail } from "./spec";

export function parseDelimited(src: string, sep: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (quoted) fail("invalidCsv", { detail: "unterminated quote" });
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}

const coerce = (v: string): unknown =>
  /^-?\d+(\.\d+)?$/.test(v) && !/^0\d/.test(v) ? Number(v) : v === "true" ? true : v === "false" ? false : v;

/** Detects JSON array, JSON Lines, TSV or CSV and returns objects keyed by the header. */
export function parseRows(input: string): Row[] {
  const src = input.replace(/^\uFEFF/, "").trim();
  if (!src) fail("inputRequired");
  if (src.startsWith("[")) {
    try {
      const v = JSON.parse(src) as unknown;
      if (Array.isArray(v) && v.every((x) => typeof x === "object" && x !== null && !Array.isArray(x))) return v as Row[];
    } catch {
      fail("invalidJson");
    }
    fail("invalidJson");
  }
  if (src.startsWith("{")) {
    try {
      return src
        .split(/\r?\n/)
        .filter(Boolean)
        .map((l) => JSON.parse(l) as Row);
    } catch {
      fail("invalidJson");
    }
  }
  const first = src.split(/\r?\n/, 1)[0];
  const sep = first.includes("\t") ? "\t" : ";" === first.replace(/[^;,]/g, "")[0] && !first.includes(",") ? ";" : ",";
  const table = parseDelimited(src, sep);
  if (table.length < 1) fail("inputRequired");
  const header = table[0];
  if (new Set(header).size !== header.length) fail("invalidCsv", { detail: "duplicate column names" });
  return table.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, coerce(r[i] ?? "")])));
}
