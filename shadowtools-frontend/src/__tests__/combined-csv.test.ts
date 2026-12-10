import { describe, expect, it } from "vitest";
import { tablesToCombinedCsv } from "@/tools/engines/extract-pdf-tables";

describe("tablesToCombinedCsv (one CSV per PDF)", () => {
  it("puts every table in one CSV with a blank line between tables", () => {
    const csv = tablesToCombinedCsv([
      { rows: [["Item", "Qty"], ["Pen", "2"]] },
      { rows: [["Month", "Revenue"], ["Jan", "1,200"]] },
    ]);
    expect(csv).toBe('Item,Qty\r\nPen,2\r\n\r\nMonth,Revenue\r\nJan,"1,200"');
  });

  it("skips empty tables", () => {
    expect(tablesToCombinedCsv([{ rows: [] }, { rows: [["A"]] }])).toBe("A");
  });
});
