/* Displays text and reports directly and inspects binary spreadsheet examples as cell data. */
import { FileOut, TextOut, type EngineResult } from "@/tools/client/shared/report";

export async function yamlExampleOutput(result: EngineResult): Promise<string> {
  if (result instanceof TextOut) return result.text;
  if (!(result instanceof FileOut)) return JSON.stringify(result, null, 2);
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await result.blob.arrayBuffer());
  const sheets = workbook.worksheets.map((sheet) => ({
    name: sheet.name,
    rows: Array.from({ length: sheet.rowCount }, (_, index) => {
      const row = sheet.getRow(index + 1);
      return Array.from({ length: sheet.columnCount }, (_, col) => row.getCell(col + 1).text);
    }),
  }));
  return JSON.stringify({ file: result.filename, sheets }, null, 2);
}
