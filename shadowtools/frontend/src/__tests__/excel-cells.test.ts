import { describe, expect, it } from "vitest";
import { toExcelCell } from "@/tools/pdf/convert-extra-engines";

describe("toExcelCell: PDF table text to Excel values", () => {
  it.each([
    ["2", 2, undefined],
    ["1,200", 1200, "#,##0"],
    ["$49.00", 49, '"$"#,##0.00;-"$"#,##0.00'],
    ["$240,000", 240000, '"$"#,##0;-"$"#,##0'],
    ["($3,400)", -3400, '"$"#,##0;("$"#,##0)'],
    ["-4.5", -4.5, undefined],
    ["12.5%", 0.125, "0.0%"],
  ])("%s becomes a number", (raw, value, numFmt) => {
    expect(toExcelCell(raw)).toEqual({ value, numFmt });
  });

  it.each(["00123", "+85512345678", "Cloud Storage Pro", "1.2.3", "$", "(12", "2026-12-10", ""])("%s stays text", (raw) => {
    expect(toExcelCell(raw)).toEqual({ value: raw });
  });
});

describe("tablesToXlsxBlob: the PDF to CSV Excel download", () => {
  it("puts each table on its own styled sheet with real numbers", async () => {
    const ExcelJS = (await import("exceljs")).default;
    const { tablesToXlsxBlob } = await import("@/tools/pdf/convert-extra-engines");
    const blob = await tablesToXlsxBlob([
      {
        page: 1,
        table: 1,
        rows: [
          ["Item", "Category", "Qty", "Unit Price", "Total"],
          ["Cloud Storage Pro", "SaaS", "2", "$49.00", "$98.00"],
          ["PDF OCR Engine Pack", "API", "1", "$120.00", "$120.00"],
        ],
      },
      {
        page: 1,
        table: 2,
        rows: [
          ["Department", "Headcount", "Budget", "Actual", "Variance"],
          ["Engineering", "18", "$240,000", "$231,500", "$8,500"],
          ["Marketing", "6", "$80,000", "$83,400", "($3,400)"],
        ],
      },
    ]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await blob.arrayBuffer());
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Page 1 - Table 1", "Page 1 - Table 2"]);
    for (const ws of wb.worksheets) {
      const head = ws.getCell("A1");
      expect(head.font?.bold).toBe(true);
      expect((head.fill as { fgColor?: { argb?: string } }).fgColor?.argb).toBe("FF1F4E79");
      expect(ws.autoFilter).toBeTruthy();
      expect(ws.views[0]).toMatchObject({ state: "frozen", ySplit: 1 });
    }
    const t1 = wb.getWorksheet("Page 1 - Table 1")!;
    expect(t1.getCell("C2").value).toBe(2);
    expect(t1.getCell("D2").value).toBe(49);
    expect(t1.getCell("D2").numFmt).toContain('"$"');
    expect(t1.getCell("A1").value).toBe("Item");
    const t2 = wb.getWorksheet("Page 1 - Table 2")!;
    expect(t2.getCell("C2").value).toBe(240000);
    expect(t2.getCell("E3").value).toBe(-3400);
  }, 30_000); // loads the Excel library: slow when the whole suite runs at once
});
