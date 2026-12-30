/* Minimal RFC 4180 CSV reader and writer (quotes, doubled quotes, CRLF) with spreadsheet formula guarding on output. */
import { LIMITS, fail } from "./errors";

export function parseCsv(text: string, delimiter = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let i = 0;
  const push = (): void => {
    row.push(cell);
    cell = "";
  };
  while (i < text.length) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) push();
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      push();
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
      if (rows.length > LIMITS.maxItems) fail("tooManyLines", { max: LIMITS.maxItems });
    } else cell += ch;
    i += 1;
  }
  if (quoted) fail("badCsv");
  push();
  if (row.length > 1 || row[0] !== "") rows.push(row);
  return rows;
}

const FORMULA = /^[=+\-@\t\r]/;

/** One CSV cell: quoted when needed, and prefixed with ' when a spreadsheet would run it as a formula. */
export function csvCell(value: string, delimiter = ",", guard = true): string {
  const v = guard && FORMULA.test(value) ? `'${value}` : value;
  return /["\r\n]/.test(v) || v.includes(delimiter) || v !== v.trim() ? `"${v.replace(/"/g, '""')}"` : v;
}
