import { File as NodeFile } from "node:buffer";
import { execFileSync } from "node:child_process";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "json-tools";
const bytes = (blob: Blob) =>
  new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });

kat(category, "json-to-excel", "Hand-mapped values in decoded OOXML cells", async () => {
  const input = '[{"order":{"id":4},"flag":false,"label":"café"},{"order":{"id":9},"flag":true,"label":"demo"}]';
  const output = await run(category, "json-to-excel", { input });
  const zip = await JSZip.loadAsync(await bytes(output.blob));
  const parse = async (name: string) => new DOMParser().parseFromString(await zip.file(name)!.async("text"), "application/xml");
  const sheet = await parse("xl/worksheets/sheet1.xml");
  const strings = await parse("xl/sharedStrings.xml");
  const parsedRows = Array.from(sheet.getElementsByTagName("row"), (row) =>
    Array.from(row.getElementsByTagName("c"), (cell) => {
      const value = cell.getElementsByTagName("v")[0].textContent;
      return cell.getAttribute("t") === "s" ? strings.getElementsByTagName("si")[Number(value)].textContent : value;
    }),
  );
  expect(parsedRows).toEqual([
    ["order.id", "flag", "label"],
    ["4", "0", "café"],
    ["9", "1", "demo"],
  ]);
});

kat(category, "excel-to-json", "Hand-mapped typed spreadsheet cells and cached formula result", async () => {
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Other").addRow(["Wrong"]);
  book.addWorksheet("Fixture").addRows([
    ["id", "active", "total"],
    [2, false, { formula: "2+3", result: 5 }],
    [3, true, null],
  ]);
  const file = new NodeFile([new Uint8Array(await book.xlsx.writeBuffer())], "fixture.xlsx") as unknown as File;
  const output = await run(category, "excel-to-json", { sheet: "Fixture" }, "", [file]);
  expect(JSON.parse(output)).toEqual([
    { id: 2, active: false, total: 5 },
    { id: 3, active: true, total: null },
  ]);
});

kat(category, "json-to-pdf", "Poppler text extraction and native JSON.parse", async () => {
  const input = '{"name":"café","count":5,"values":[false,null]}';
  const output = await run(category, "json-to-pdf", { input });
  const text = execFileSync("pdftotext", ["-enc", "UTF-8", "-", "-"], { input: Buffer.from(await bytes(output.blob)), encoding: "utf8" });
  expect(JSON.parse(text.replace(/\f/g, ""))).toEqual(JSON.parse(input));
});
