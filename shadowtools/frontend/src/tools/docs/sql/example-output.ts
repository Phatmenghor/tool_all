/* Deterministic serializer turning any SQL EngineResult into its documented example output string. */
import { FileOut, TextOut, type EngineResult } from "@/tools/client/shared/report";

/** Converts a SQL engine result (TextOut, FileOut, or ReportData) into stable string output for guide examples and tests. */
export async function sqlExampleOutput(result: EngineResult): Promise<string> {
  if (result instanceof TextOut) {
    return result.text.trimEnd();
  }
  if (result instanceof FileOut) {
    return JSON.stringify(
      {
        filename: result.filename,
        mime: result.blob.type || "application/octet-stream",
        ...(result.summary ?? {}),
      },
      null,
      2,
    );
  }
  return JSON.stringify(result, null, 2);
}

/** Builds a small valid .xlsx File fixture for excel-to-sql example capture and verification. */
export async function buildSampleExcelFile(advanced = false): Promise<File> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(advanced ? "products" : "customers");
  if (advanced) {
    ws.addRow(["sku", "name", "price", "in_stock"]);
    ws.addRow(["KB-01", "Mechanical Keyboard", 89.5, true]);
    ws.addRow(["DK-02", "USB-C Dock", 65, false]);
  } else {
    ws.addRow(["id", "email", "full_name"]);
    ws.addRow([1, "sokha@example.com", "Sokha Chan"]);
    ws.addRow([2, "dara@example.com", "Dara Ly"]);
  }
  const buf = await wb.xlsx.writeBuffer();
  return new File([buf], advanced ? "products.xlsx" : "customers.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
