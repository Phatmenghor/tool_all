import { execFileSync } from "node:child_process";
import ExcelJS from "exceljs";
import { expect, it } from "vitest";
import { parse as parseYaml } from "yaml";
import { DG_ENGINES } from "..";
import { FileOut, TextOut } from "../../shared/report";
import { recordCases } from "./wave3-record-cases";

async function outputColumns(result: TextOut | FileOut, format: string, table: string, column: string) {
  if (format === "xlsx") {
    expect(result).toBeInstanceOf(FileOut);
    const workbook = new ExcelJS.Workbook();
    const bytes = await (result as FileOut).blob.arrayBuffer();
    await workbook.xlsx.load(bytes);
    const sheet = workbook.worksheets[0];
    expect(sheet.getCell("A1").value).toBe(column);
    expect(sheet.columnCount).toBe(1);
    return Array.from({ length: sheet.rowCount - 1 }, (_, i) => sheet.getCell(i + 2, 1).value);
  }
  expect(result).toBeInstanceOf(TextOut);
  const { text } = result as TextOut;
  const lines = text.trimEnd().split(/\r?\n/);
  switch (format) {
    case "json":
      return JSON.parse(text).map((row: Record<string, unknown>) => row[column]);
    case "jsonl":
      return lines.map((line) => JSON.parse(line)[column]);
    case "yaml":
      return parseYaml(text).map((row: Record<string, unknown>) => row[column]);
    case "csv":
    case "tsv":
      expect(lines[0]).toBe(column);
      return lines.slice(1).map(Number);
    case "markdown":
      expect(lines.slice(0, 2)).toEqual([`| ${column} |`, "| --- |"]);
      return lines.slice(2).map((line) => Number(line.split("|")[1]));
    case "html":
    case "xml": {
      const xml = new DOMParser().parseFromString(text, "application/xml");
      const tags = xml.getElementsByTagName(format === "html" ? "td" : column);
      return Array.from({ length: tags.length }, (_, i) => Number(tags.item(i)?.textContent));
    }
    case "sql":
      return execFileSync("sqlite3", [":memory:"], {
        encoding: "utf8",
        input: `CREATE TABLE "${table}" ("${column}" INTEGER);\n${text}\nSELECT "${column}" FROM "${table}" ORDER BY rowid;`,
      })
        .trim()
        .split("\n")
        .map(Number);
    case "toml":
      return text
        .trim()
        .split(/\n\n/)
        .map((block) => {
          const match = new RegExp(`^\\[\\[${table}\\]\\]\\n${column} = (-?\\d+)$`).exec(block);
          expect(match).not.toBeNull();
          return Number(match?.[1]);
        });
    default:
      throw Error(`Missing parser for ${format}`);
  }
}

for (const [i, [slug, format]] of Object.entries(recordCases).entries()) {
  it(`[${slug}] encodes custom sequence values in ${format}`, async () => {
    const start = 700 + i;
    const column = `check_${i}`;
    const table = `fixture_${i}`;
    const result = await DG_ENGINES[slug]({
      text: "",
      options: { count: 3, seed: slug, fields: `${column}:seq(${start};-7)`, table, format, nullPercent: 0 },
    });
    expect(await outputColumns(result as TextOut | FileOut, format, table, column)).toEqual([start, start - 7, start - 14]);
  });
}

it("[large-dataset-generator] preserves all 50,000 values through CSV", async () => {
  const result = await DG_ENGINES["large-dataset-generator"]({
    text: "",
    options: { count: 50_000, seed: "large", fields: "index:seq(8;3)", format: "csv" },
  });
  const output = await outputColumns(result as TextOut, "csv", "", "index");
  expect(output).toEqual(Array.from({ length: 50_000 }, (_, i) => 8 + 3 * i));
});

it("[custom-dataset-builder] rejects an unknown field and empty field list", async () => {
  const run = async (fields: string) => DG_ENGINES["custom-dataset-builder"]({ text: "", options: { fields, count: 1, seed: "invalid" } });
  await expect(run("value:noSuchType")).rejects.toMatchObject({ code: "UNKNOWN_FIELD" });
  await expect(run(" , ")).rejects.toMatchObject({ code: "NO_FIELDS" });
});
