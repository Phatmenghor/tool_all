/* CSV, Excel, Markdown and PostgreSQL conversions share one bounded record projection. */
import { guess } from "../../../json/formats";
import { FileOut } from "../../../shared/report";
import { DELIMS, parseCsv, protectCell, toCsvText } from "../../../shared/tabular";
import { boundedWorkbook } from "../../../xml/core/xlsx";
import { YAML_LIMITS } from "../../core";
import { fromText, type YamlTool } from "../spec";
import { checkSource, converted, invalid, isMapping, message, single, versionOption, writeYaml } from "./shared";

type Cell = string | number | boolean | bigint | Date | null | undefined;
const maxRows = YAML_LIMITS.collection;
const maxColumns = 128;
const workbookMime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const delimiters = ["comma", "semicolon", "tab", "pipe"] as const;
const delimiterOption = { name: "delimiter", type: "select", values: delimiters, default: "comma" } as const;
const headerOption = { name: "header", type: "boolean", default: true } as const;
const autoTypesOption = { name: "autoTypes", type: "boolean", default: false } as const;

function projection(value: unknown): { columns: string[]; rows: Cell[][] } {
  const records = Array.isArray(value) ? value : [value];
  if (!records.length || records.length > maxRows) invalid("tableShape");
  const columns = new Set<string>();
  for (const row of records) {
    if (!isMapping(row)) invalid("tableShape");
    for (const key of Object.keys(row)) columns.add(key);
  }
  if (!columns.size || columns.size > maxColumns) invalid("tableShape");
  const names = [...columns];
  const rows = records.map((row: Record<string, unknown>) =>
    names.map((column): Cell => {
      const cell = Object.hasOwn(row, column) ? row[column] : undefined;
      if (cell == null || ["string", "number", "boolean", "bigint"].includes(typeof cell) || cell instanceof Date) return cell as Cell;
      return invalid("tableShape");
    }),
  );
  return { columns: names, rows };
}

function records<T>(rows: T[][], header: boolean, heading: (value: T) => string) {
  const width = rows[0]?.length ?? 0;
  if (!width || width > maxColumns || rows.length > maxRows + 1 || rows.some((row) => row.length !== width)) invalid("tableShape");
  const fields = header ? rows[0].map(heading) : Array.from({ length: width }, (_, index) => `column_${index + 1}`);
  if (fields.some((key) => !key.trim()) || new Set(fields).size !== fields.length) invalid("duplicateKey");
  return rows.slice(header ? 1 : 0).map((row) => Object.fromEntries(fields.map((field, index) => [field, row[index]])));
}

const cellText = (value: Cell): string => (value instanceof Date ? value.toISOString() : String(value ?? ""));

function markdown(value: string): string {
  return value
    .replace(/[&<>]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char]!)
    .replace(/[\\|`*_~!\[\]]/g, "\\$&")
    .replace(/\r\n?|\n/g, "<br>");
}

function sqlName(value: string): string {
  if (!value || value.includes("\0") || new TextEncoder().encode(value).length > 63) invalid("sqlName");
  return '"' + value.replaceAll('"', '""') + '"';
}

function sqlCell(value: Cell): string {
  if (value == null) return "NULL";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "bigint") return String(value);
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  const text = cellText(value);
  if (text.includes("\0")) invalid("sqlValue");
  return "E'" + text.replaceAll("\\", "\\\\").replaceAll("'", "''") + "'";
}

const csvIn = fromText(
  (source, opts) => {
    const delimiter = opts.choice("delimiter", delimiters, "comma");
    const [rows] = parseCsv(checkSource(source).replace(/^\uFEFF/, ""), delimiter);
    const header = opts.bool("header", true);
    const auto = opts.bool("autoTypes");
    const mapped = records(rows, header, (value) => value);
    return writeYaml(
      mapped.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, guess(value, auto)]))),
      [auto ? "inferredTypes" : "csvText"],
    );
  },
  [delimiterOption, headerOption, autoTypesOption],
);

const csvOut = fromText(
  (source, opts) => {
    const { value, changes } = single(source, opts);
    const { columns, rows } = projection(value);
    const raw = [...(opts.bool("header", true) ? [columns] : []), ...rows.map((row) => row.map(cellText))];
    const protectedRows = opts.bool("protect", true)
      ? raw.map((row) =>
          row.map((cell) => {
            const guarded = /^\s+[=+\-@]/.test(cell) ? "'" + cell : protectCell(cell);
            if (guarded !== cell) changes.add("spreadsheetGuard");
            return guarded;
          }),
        )
      : raw;
    changes.add("tabularTypes");
    return converted(
      toCsvText(protectedRows, DELIMS[opts.choice("delimiter", delimiters, "comma")], false, true),
      "records.csv",
      "text/csv",
      changes,
      {
        rows: protectedRows,
      },
    );
  },
  [versionOption(), delimiterOption, headerOption, { name: "protect", type: "boolean", default: true }],
);

const excelOut = fromText(
  async (source, opts) => {
    const { value, changes } = single(source, opts);
    const { rows, columns } = projection(value);
    const ExcelJS = (await import("exceljs")).default;
    const book = new ExcelJS.Workbook();
    const data = rows.map((row) =>
      row.map((cell) => {
        if (typeof cell === "bigint" || (typeof cell === "number" && !Number.isFinite(cell))) {
          changes.add("excelNumber");
          return String(cell);
        }
        return cell ?? null;
      }),
    );
    book.addWorksheet("YAML").addRows([columns, ...data]);
    const bytes = new Uint8Array(await book.xlsx.writeBuffer());
    changes.add("workbookShapes");
    return new FileOut(new Blob([bytes], { type: workbookMime }), "records.xlsx", {
      rows: [columns, ...data].map((row) => row.map(cellText)),
      notes: [...changes].map(message),
    });
  },
  [versionOption()],
);

const excelIn: YamlTool = {
  files: { label: "Excel workbook (.xlsx)", accept: [".xlsx"], min: 1, max: 1 },
  options: [{ name: "sheet", type: "number", default: 1, min: 1, max: 100 }, headerOption],
  async run({ files, options }) {
    if (files?.length !== 1) invalid("workbook");
    const index = Number(options.sheet ?? 1);
    if (!Number.isInteger(index) || index < 1 || index > 100) invalid("workbook");
    let worksheet;
    try {
      const bytes = await boundedWorkbook(files[0]);
      const ExcelJS = (await import("exceljs")).default;
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(bytes.buffer);
      worksheet = book.worksheets[index - 1];
    } catch {
      invalid("workbook");
    }
    if (!worksheet || worksheet.rowCount > maxRows + 1 || worksheet.columnCount > maxColumns) invalid("workbook");
    const rows: Cell[][] = [];
    for (let i = 1; i <= worksheet.rowCount; i++) {
      const row = worksheet.getRow(i);
      const line: Cell[] = [];
      for (let j = 1; j <= worksheet.columnCount; j++) {
        const { value } = row.getCell(j);
        if (value !== null && !(value instanceof Date) && !["number", "string", "boolean"].includes(typeof value)) invalid("workbookCell");
        line.push(value instanceof Date ? value.toISOString() : (value as Cell));
      }
      rows.push(line);
    }
    return writeYaml(records(rows, options.header !== false, cellText), ["firstSheet", "workbookShapes"]);
  },
};

const markdownOut = fromText(
  (source, opts) => {
    const { value, changes } = single(source, opts);
    const { columns, rows } = projection(value);
    const lines = [columns, columns.map(() => "---"), ...rows.map((row) => row.map(cellText))];
    changes.add("tabularTypes");
    return converted(lines.map((row) => `| ${row.map(markdown).join(" | ")} |`).join("\n") + "\n", "records.md", "text/markdown", changes);
  },
  [versionOption()],
);

const sqlOut = fromText(
  (source, opts) => {
    const { value, changes } = single(source, opts);
    const { columns, rows } = projection(value);
    const table = sqlName(opts.str("table", "records")!);
    const sql = `INSERT INTO ${table} (${columns.map(sqlName).join(", ")}) VALUES\n`;
    changes.add("sqlMapping");
    return converted(
      sql + rows.map((row) => `  (${row.map(sqlCell).join(", ")})`).join(",\n") + ";\n",
      "records.sql",
      "application/sql",
      changes,
    );
  },
  [versionOption(), { name: "table", type: "text", default: "records" }],
);

export const tabularConversions = {
  "yaml-to-csv": csvOut,
  "csv-to-yaml": csvIn,
  "yaml-to-excel": excelOut,
  "excel-to-yaml": excelIn,
  "yaml-to-markdown": markdownOut,
  "yaml-to-sql": sqlOut,
} satisfies Record<string, YamlTool>;
