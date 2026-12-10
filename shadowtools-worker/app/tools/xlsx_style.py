"""One look for every .xlsx the worker builds (same as the browser's lib/excel-style.ts): a coloured header row,
a filter on every column, a frozen header, fitted column widths and light row banding."""
from __future__ import annotations

from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

HEADER_FONT = Font(bold=True, color="FFFFFFFF")
HEADER_FILL = PatternFill("solid", fgColor="FF1F4E79")  # white bold text on it: 9.4:1 contrast
HEADER_ALIGN = Alignment(vertical="center", wrap_text=True)
BAND_FILL = PatternFill("solid", fgColor="FFF3F6FA")
_SIDE = Side(style="thin", color="FFD0D7E2")
BOX = Border(left=_SIDE, right=_SIDE, top=_SIDE, bottom=_SIDE)
MAX_STYLED_ROWS = 5000  # above this only header, filter, freeze and widths (per-cell styling gets slow)


def style_header_cell(cell) -> None:
    cell.font = HEADER_FONT
    cell.fill = HEADER_FILL
    cell.alignment = HEADER_ALIGN
    cell.border = BOX


def style_body_cell(cell, row_number: int) -> None:
    """row_number is 1-based like Excel; the header is row 1."""
    cell.border = BOX
    if row_number % 2 == 1:
        cell.fill = BAND_FILL


def filter_ref(cols: int, rows: int) -> str:
    return f"A1:{get_column_letter(max(1, cols))}{max(1, rows)}"


def style_table_sheet(ws, rows: int | None = None) -> None:
    """Style a normal (not write-only) worksheet whose first row is the header. `rows` limits the filtered/styled
    range (e.g. to leave a totals row out of the filter)."""
    rows = ws.max_row if rows is None else rows
    cols = ws.max_column
    if rows < 1 or cols < 1:
        return
    ws.freeze_panes = "A2"
    ws.row_dimensions[1].height = 22
    for cell in ws[1][:cols]:
        style_header_cell(cell)
    if rows <= MAX_STYLED_ROWS:
        for r in range(2, rows + 1):
            for c in range(1, cols + 1):
                style_body_cell(ws.cell(row=r, column=c), r)
    for c in range(1, cols + 1):
        width = 8
        for r in range(1, min(rows, 500) + 1):
            v = ws.cell(row=r, column=c).value
            width = max(width, min(60, len("" if v is None else str(v)) + 2))
        ws.column_dimensions[get_column_letter(c)].width = width
    if rows > 1:
        ws.auto_filter.ref = filter_ref(cols, rows)
