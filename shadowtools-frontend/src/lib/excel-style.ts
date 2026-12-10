/* One look for every .xlsx the site builds: a coloured header row, a filter on every column, a frozen header,
   fitted column widths and light row banding. */
import type { Worksheet } from "exceljs";

const HEADER_FILL = "FF1F4E79"; // dark blue; white bold text on it is 9.4:1 contrast
const BAND_FILL = "FFF3F6FA";
const BORDER = { style: "thin" as const, color: { argb: "FFD0D7E2" } };
const BOX = { top: BORDER, left: BORDER, bottom: BORDER, right: BORDER };
/** Above this many rows only the header, filter, freeze and widths are applied (per-cell styling gets slow). */
const MAX_STYLED_ROWS = 5000;

export function styleTableSheet(ws: Worksheet): void {
  const rows = ws.rowCount;
  const cols = ws.actualColumnCount || ws.columnCount;
  if (rows === 0 || cols === 0) return;

  ws.views = [{ state: "frozen", ySplit: 1 }];
  const header = ws.getRow(1);
  header.height = 22;
  for (let c = 1; c <= cols; c++) {
    const cell = header.getCell(c);
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.border = BOX;
  }

  if (rows <= MAX_STYLED_ROWS) {
    for (let r = 2; r <= rows; r++) {
      const row = ws.getRow(r);
      for (let c = 1; c <= cols; c++) {
        const cell = row.getCell(c);
        cell.border = BOX;
        if (r % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BAND_FILL } };
      }
    }
  }

  for (let c = 1; c <= cols; c++) {
    const col = ws.getColumn(c);
    let width = 8;
    col.eachCell({ includeEmpty: false }, (cell, rowNumber) => {
      if (rowNumber > 500) return;
      width = Math.max(width, Math.min(60, String(cell.value ?? "").length + 2));
    });
    col.width = width;
  }

  if (rows > 1) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows, column: cols } };
}
