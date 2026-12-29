/* CSV download and Excel conversion of the server's export (one source of truth for both). */
import { saveBlobAs } from "@/lib/download";
import { styleTableSheet } from "@/lib/excel-style";
import { COUNTERS } from "./testing-summary";
import type { TestingStats } from "./testing.model";

/** RFC 4180 parser: quoted fields, doubled quotes, newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (s[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Completion statistics of the exported set, as labelled rows. */
export function statsRows(stats: TestingStats, t: (key: string) => string): [string, number][] {
  return [
    ...COUNTERS.map(([key]): [string, number] => [t(`admin.testing.counter.${key}`), stats[key]]),
    ...(["automatedPercent", "manualPercent", "overallPercent"] as const).map((key): [string, number] => [
      `${t(`admin.testing.progress.${key}`)} (%)`,
      stats[key],
    ]),
  ];
}

const quote = (cell: string | number) => {
  const text = String(cell);
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

/** The server's table, then the statistics (if any) after one empty line. */
export function withSummary(csv: string, summary: [string, number][]): string {
  if (!summary.length) return `\uFEFF${csv.replace(/^\uFEFF/, "")}`;
  const table = `\uFEFF${csv.replace(/^\uFEFF/, "").replace(/[\r\n]*$/, "")}`;
  return `${table}\r\n\r\n${summary.map((r) => r.map(quote).join(",")).join("\r\n")}\r\n`;
}

export async function downloadTestingExport(
  csv: string,
  format: "csv" | "xlsx",
  summary: [string, number][] = [],
  name = "tool-testing",
): Promise<void> {
  if (format === "csv") {
    saveBlobAs(new Blob([withSummary(csv, summary)], { type: "text/csv;charset=utf-8" }), `${name}.csv`);
    return;
  }
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  const sheets: [string, (string | number)[][]][] = [["Tool testing", parseCsv(csv)]];
  if (summary.length) sheets.push(["Statistics", [["Statistic", "Value"], ...summary]]);
  for (const [title, rows] of sheets) {
    const sheet = workbook.addWorksheet(title);
    // cells are plain strings and numbers, so nothing can be read as a formula
    sheet.addRows(rows);
    styleTableSheet(sheet);
  }
  const buffer = await workbook.xlsx.writeBuffer();
  saveBlobAs(new Blob([buffer as ArrayBuffer]), `${name}.xlsx`);
}
