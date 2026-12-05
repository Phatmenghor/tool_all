"""Document & Office Tools - group 2: Excel (7 tools).

merge-excel-workbooks, split-excel-sheets, excel-to-html, excel-to-markdown, clean-excel-whitespace, remove-duplicate-excel-rows,
excel-formula-to-values, excel-sheet-inspector. (excel-to-ods and ods-to-excel live in office_convert: they need LibreOffice.)

Workbooks are read like the File & Archive Tools do: ZIP bomb checks first, openpyxl `read_only=True, data_only=True` (the last saved VALUE
of every cell, never a formula and never a macro), row / column / cell ceilings and a time budget. Results are written as plain typed cells:
text that starts with `=` is stored as text, never as a formula. Styles, charts, pictures and pivot tables of the original are not carried over."""
from __future__ import annotations

import re
import zipfile

from openpyxl import load_workbook
from openpyxl.utils import column_index_from_string, get_column_letter

from ..errors import ToolError
from ..options import Opts
from . import file_common as fc
from . import file_tabular as ft
from . import office_common as oc

MAX_TOTAL_CELLS = ft.MAX_CELLS
MAX_SHEETS = 50
MAX_BOOKS = 20
MAX_HTML_ROWS = 50_000
_WS = re.compile(r"[ \t\u00a0\u2000-\u200a\u202f\u205f\u3000]+")
_INVISIBLE = re.compile("[\u200b\u200c\u200d\u2060\ufeff\u00ad]")
_CONTROL = re.compile("[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def _book(name: str, data: bytes) -> list[tuple[str, list[list]]]:
    """All sheets of a workbook as (title, rows of values), under the cell ceiling for the whole workbook."""
    oc.check_office(data, "xlsx")
    wb = ft.open_workbook(data)
    try:
        sheets = list(wb.worksheets)
        if not sheets:
            raise ToolError("EMPTY_TABLE", "This workbook has no sheets.", 422)
        if len(sheets) > MAX_SHEETS:
            raise ToolError("TOO_MANY_SHEETS", f"This workbook has more than {MAX_SHEETS} sheets.", 413)
        out, cells = [], 0
        for ws in sheets:
            rows = ft.sheet_rows(ws)
            cells += sum(len(r) for r in rows)
            if cells > MAX_TOTAL_CELLS:
                raise ToolError("TOO_MANY_ROWS", f"This workbook has more than {MAX_TOTAL_CELLS:,} cells.", 413)
            out.append((ws.title, rows))
        return out
    finally:
        wb.close()


def _pick(book: list[tuple[str, list[list]]], o: Opts, default_all: bool = False) -> list[int]:
    """Indexes of the sheets chosen by the `sheet` / `allSheets` options."""
    if o.bool("allSheets", default_all):
        return list(range(len(book)))
    want = (o.str("sheet", None, max_len=100) or "").strip()
    if not want:
        return [0]
    if want.isdigit() and 1 <= int(want) <= len(book):
        return [int(want) - 1]
    for i, (t, _) in enumerate(book):
        if t.lower() == want.lower():
            return [i]
    raise ToolError("SHEET_NOT_FOUND", f"No sheet called '{want[:40]}'. This workbook has: {', '.join(t for t, _ in book[:10])}.", 422)


def _xlsx(sheets: list[tuple[str, list[list]]]) -> bytes:
    return ft.make_xlsx(sheets, header=False, freeze=False)


def _one(files, limits):
    return fc.need_inputs(files, 1, 1, [".xlsx"], limits, label="Excel workbook")[0]


def _stem(name: str) -> str:
    return oc.stem_of(name, "workbook")


# ---------------------------------------------------------------------------------------------------------------- merge / split
def merge_excel_workbooks(files, extra, options, limits):
    o = Opts(options)
    items = fc.need_inputs(files, 2, MAX_BOOKS, [".xlsx"], limits, label="Excel workbook")
    mode = o.str("mode", "sheets", choices=("sheets", "stack"))
    books = [(n, _book(n, d)) for n, d in items]
    if mode == "stack":
        header = o.bool("header", True)
        add_source = o.bool("addSource", False)
        out_rows: list[list] = []
        head: list = []
        for i, (n, book) in enumerate(books):
            rows = book[0][1]
            if not rows:
                continue
            if header:
                if not head:
                    head = list(rows[0]) + (["Source file"] if add_source else [])
                    out_rows.append(head)
                body = rows[1:]
            else:
                body = rows
            for r in body:
                out_rows.append(list(r) + ([fc.ascii_name(n)] if add_source else []) if (not add_source or not header) else list(r) + [""] * max(0, len(head) - 1 - len(r)) + [fc.ascii_name(n)])
            if len(out_rows) > ft.MAX_ROWS:
                raise ToolError("TOO_MANY_ROWS", f"The merged sheet would have more than {ft.MAX_ROWS:,} rows.", 413)
        if not out_rows:
            raise ToolError("EMPTY_TABLE", "These workbooks have no data to merge.", 422)
        data = ft.make_xlsx([("Merged", out_rows)], header=header, freeze=header)
        return fc.result(data, "merged-workbook.xlsx", oc.XLSX_MIME, {"workbooks": len(books), "rows": len(out_rows), "sheets": 1}, limits)
    sheets: list[tuple[str, list[list]]] = []
    for n, book in books:
        stem = _stem(n)[:20]
        for title, rows in book:
            sheets.append((stem if len(book) == 1 else f"{stem} - {title}", rows))
    if len(sheets) > 100:
        raise ToolError("TOO_MANY_SHEETS", "The merged workbook would have more than 100 sheets.", 413)
    return fc.result(_xlsx(sheets), "merged-workbook.xlsx", oc.XLSX_MIME, {"workbooks": len(books), "sheets": len(sheets)}, limits)


def split_excel_sheets(files, extra, options, limits):
    o = Opts(options)
    name, data = _one(files, limits)
    book = _book(name, data)
    fmt = o.str("format", "xlsx", choices=("xlsx", "csv"))
    members, used = [], set()
    for title, rows in book:
        base = fc.ascii_stem(title, "sheet")
        if fmt == "csv":
            blob = ("\ufeff" + ft.to_csv_text(rows, ",", protect=True)).encode("utf-8")
            members.append(fc.Member(fc.unique_name(f"{base}.csv", used), blob))
        else:
            members.append(fc.Member(fc.unique_name(f"{base}.xlsx", used), _xlsx([(title, rows)])))
    meta = {"files": len(members), "preview": [m.name for m in members[:20]]}
    return fc.result(fc.build_zip(members), f"{_stem(name)}-sheets.zip", "application/zip", meta, limits)


# ---------------------------------------------------------------------------------------------------------------- html / markdown
def _header_names(rows: list[list], header: bool) -> tuple[list[str], list[list]]:
    ncols = max((len(r) for r in rows), default=0)
    if header and rows:
        first = [ft.cell_text(c) for c in rows[0]] + [""] * (ncols - len(rows[0]))
        return [c or get_column_letter(i + 1) for i, c in enumerate(first)], rows[1:]
    return [get_column_letter(i + 1) for i in range(ncols)], rows


def excel_to_html(files, extra, options, limits):
    o = Opts(options)
    name, data = _one(files, limits)
    book = _book(name, data)
    header = o.bool("header", True)
    parts, shown, truncated = [], 0, False
    for i in _pick(book, o):
        title, rows = book[i]
        names, body = _header_names(rows, header)
        if not names:
            continue
        if len(body) > MAX_HTML_ROWS:
            body, truncated = body[:MAX_HTML_ROWS], True
        html = [f"<h2>{oc.esc(title)}</h2>", "<table>", "<thead><tr>" + "".join(f"<th>{oc.esc(n)}</th>" for n in names) + "</tr></thead>", "<tbody>"]
        for r in body:
            cells = [oc.esc(ft.cell_text(c)) for c in r] + [""] * (len(names) - len(r))
            html.append("<tr>" + "".join(f"<td>{c}</td>" for c in cells) + "</tr>")
        html += ["</tbody>", "</table>"]
        parts.append("\n".join(html))
        shown += len(body)
    if not parts:
        raise ToolError("EMPTY_TABLE", "There is no data in the chosen sheet.", 422)
    body_html = "\n".join(parts)
    if o.bool("fullPage", True):
        page = ("<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
                "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'\">\n"
                f"<title>{oc.esc(_stem(name))}</title>\n<style>body{{font-family:system-ui,'Noto Sans','Noto Sans Khmer',sans-serif;margin:1.5rem}}"
                "table{border-collapse:collapse;margin:.5rem 0 2rem}td,th{border:1px solid #bbb;padding:.3rem .6rem;text-align:left;vertical-align:top}th{background:#f2f2f2}</style>\n"
                f"</head>\n<body>\n{body_html}\n</body>\n</html>\n")
    else:
        page = body_html + "\n"
    meta = {"sheets": len(parts), "rows": shown, **({"truncated": True} if truncated else {})}
    return fc.result(page.encode("utf-8"), f"{_stem(name)}.html", fc.safe_mime("x.html"), meta, limits)


def _md_cell(v) -> str:
    s = ft.cell_text(v).replace("\\", "\\\\").replace("|", "\\|").replace("\r", "")
    s = re.sub(r"[`*_\[\]<>~]", lambda m: "\\" + m.group(0), s)
    return s.replace("\n", "<br>")


def excel_to_markdown(files, extra, options, limits):
    o = Opts(options)
    name, data = _one(files, limits)
    book = _book(name, data)
    header = o.bool("header", True)
    parts, shown, truncated = [], 0, False
    multi = o.bool("allSheets", False)
    for i in _pick(book, o):
        title, rows = book[i]
        names, body = _header_names(rows, header)
        if not names:
            continue
        if len(body) > MAX_HTML_ROWS:
            body, truncated = body[:MAX_HTML_ROWS], True
        lines = ([f"## {_md_cell(title)}", ""] if multi else [])
        lines.append("| " + " | ".join(_md_cell(n) for n in names) + " |")
        lines.append("| " + " | ".join("---" for _ in names) + " |")
        for r in body:
            cells = [_md_cell(c) for c in r] + [""] * (len(names) - len(r))
            lines.append("| " + " | ".join(cells) + " |")
        parts.append("\n".join(lines))
        shown += len(body)
    if not parts:
        raise ToolError("EMPTY_TABLE", "There is no data in the chosen sheet.", 422)
    text = "\n\n".join(parts) + "\n"
    return fc.text_result(text, f"{_stem(name)}.md", limits, {"sheets": len(parts), "rows": shown, **({"truncated": True} if truncated else {})}, "text/markdown")


# ---------------------------------------------------------------------------------------------------------------- clean / dedupe / formulas
def _clean_text(s: str, trim: bool, collapse: bool, strip_invisible: bool, line_breaks: bool) -> str:
    if strip_invisible:
        s = _CONTROL.sub("", _INVISIBLE.sub("", s)) if not line_breaks else _CONTROL.sub("", _INVISIBLE.sub("", s))
    if line_breaks:
        s = re.sub(r"\s*[\r\n]+\s*", " ", s)
    if collapse:
        s = _WS.sub(" ", s)
        s = re.sub(r" *\n *", "\n", s)
    elif strip_invisible:
        s = s.replace("\u00a0", " ")
    if trim:
        s = s.strip(" \t\r\n\u00a0")
    return s


def clean_excel_whitespace(files, extra, options, limits):
    o = Opts(options)
    name, data = _one(files, limits)
    book = _book(name, data)
    trim, collapse = o.bool("trim", True), o.bool("collapse", True)
    invisible, breaks = o.bool("removeInvisible", True), o.bool("removeLineBreaks", False)
    selected = set(_pick(book, o, default_all=True))
    changed, out = 0, []
    for i, (title, rows) in enumerate(book):
        if i not in selected:
            out.append((title, rows))
            continue
        new_rows = []
        for r in rows:
            nr = []
            for v in r:
                if isinstance(v, str):
                    c = _clean_text(v, trim, collapse, invisible, breaks)
                    if c != v:
                        changed += 1
                    nr.append(c)
                else:
                    nr.append(v)
            while nr and (nr[-1] is None or nr[-1] == ""):
                nr.pop()
            new_rows.append(nr)
        out.append((title, new_rows))
    return fc.result(_xlsx(out), f"{_stem(name)}-clean.xlsx", oc.XLSX_MIME, {"cellsChanged": changed, "sheets": len(selected)}, limits)


def _col_indexes(spec: str, names: list[str]) -> list[int]:
    out: list[int] = []
    for part in [p.strip() for p in spec.split(",") if p.strip()][:200]:
        if part.isdigit():
            idx = int(part) - 1
        elif re.fullmatch(r"[A-Za-z]{1,3}", part):
            try:
                idx = column_index_from_string(part.upper()) - 1
            except ValueError:
                idx = -1
        else:
            idx = next((k for k, n in enumerate(names) if n.strip().lower() == part.lower()), -1)
        if idx < 0 or idx >= max(len(names), 1) and not part.isdigit() and not re.fullmatch(r"[A-Za-z]{1,3}", part):
            raise ToolError("COLUMN_NOT_FOUND", f"There is no column '{part[:40]}'. Use a column letter (A), a number (1) or a header name.", 422)
        if idx < 0:
            raise ToolError("COLUMN_NOT_FOUND", f"There is no column '{part[:40]}'.", 422)
        out.append(idx)
    return out


def remove_duplicate_excel_rows(files, extra, options, limits):
    o = Opts(options)
    name, data = _one(files, limits)
    book = _book(name, data)
    header = o.bool("header", True)
    case_sensitive, trim = o.bool("caseSensitive", False), o.bool("trimSpaces", True)
    keep = o.str("keep", "first", choices=("first", "last"))
    spec = o.str("columns", "", max_len=500) or ""
    selected = set(_pick(book, o))
    removed_total, out = 0, []
    for i, (title, rows) in enumerate(book):
        if i not in selected or not rows:
            out.append((title, rows))
            continue
        head = rows[:1] if header else []
        body = rows[1:] if header else rows
        names = [ft.cell_text(c) for c in rows[0]] if header else []
        cols = _col_indexes(spec, names or [""] * max((len(r) for r in rows), default=0)) if spec else []

        def key(r):
            vals = [r[c] if c < len(r) else None for c in cols] if cols else list(r)
            if not cols:
                while vals and (vals[-1] is None or vals[-1] == ""):
                    vals.pop()
            k = []
            for v in vals:
                t = ft.cell_text(v)
                if trim:
                    t = t.strip()
                if not case_sensitive:
                    t = t.casefold()
                k.append((type(v).__name__ if isinstance(v, (int, float)) and not isinstance(v, bool) else "s", t) if False else t)
            return tuple(k)

        seq = list(enumerate(body))
        seen, keep_idx = set(), set()
        for idx, r in (seq if keep == "first" else reversed(seq)):
            k = key(r)
            if k in seen and any(k):
                continue
            seen.add(k)
            keep_idx.add(idx)
        kept = [r for idx, r in seq if idx in keep_idx]
        removed_total += len(body) - len(kept)
        out.append((title, head + kept))
    return fc.result(_xlsx(out), f"{_stem(name)}-unique.xlsx", oc.XLSX_MIME, {"rowsRemoved": removed_total, "sheets": len(selected)}, limits)


def _formula_stats(data: bytes) -> tuple[int, int]:
    """(formula cells, formula cells that have no saved value) - read in lock-step, one row at a time."""
    wf = ft.open_workbook(data)
    wv = ft.open_workbook(data)
    formulas = missing = 0
    try:
        wf.close()
        wf = load_workbook(__import__("io").BytesIO(data), read_only=True, data_only=False)
        for sf, sv in zip(wf.worksheets, wv.worksheets):
            for sheet in (sf, sv):
                try:
                    sheet.reset_dimensions()
                except Exception:
                    pass
            n = 0
            for rf, rv in zip(sf.iter_rows(values_only=True), sv.iter_rows(values_only=True)):
                n += 1
                if n > ft.MAX_ROWS:
                    break
                for a, b in zip(rf, rv):
                    if isinstance(a, str) and a.startswith("=") and len(a) > 1:
                        formulas += 1
                        if b is None:
                            missing += 1
    except ToolError:
        raise
    except Exception:
        raise ToolError("XLSX_INVALID", "This workbook is damaged or uses features that could not be read.", 422) from None
    finally:
        for w in (wf, wv):
            try:
                w.close()
            except Exception:
                pass
    return formulas, missing


def excel_formula_to_values(files, extra, options, limits):
    name, data = _one(files, limits)
    book = _book(name, data)
    formulas, missing = _formula_stats(data)
    meta = {"formulas": formulas, "sheets": len(book), **({"withoutSavedValue": missing} if missing else {})}
    if missing:
        meta["note"] = (f"{missing} formula cell(s) had no saved result, because the workbook was never calculated and saved in Excel. Those cells are empty. "
                        "Open the file in Excel, save it once, and run this tool again.")
    return fc.result(_xlsx(book), f"{_stem(name)}-values.xlsx", oc.XLSX_MIME, meta, limits)


# ---------------------------------------------------------------------------------------------------------------- inspector
def _kind(v) -> str:
    import datetime as dt
    if isinstance(v, bool):
        return "boolean"
    if isinstance(v, (int, float)):
        return "number"
    if isinstance(v, (dt.datetime, dt.date, dt.time)):
        return "date"
    if isinstance(v, str):
        return "error" if re.fullmatch(r"#(DIV/0!|N/A|NAME\?|NULL!|NUM!|REF!|VALUE!)", v) else "text"
    return "other"


def excel_sheet_inspector(files, extra, options, limits):
    o = Opts(options)
    name, data = _one(files, limits)
    zf = oc.open_office_zip(data, "xlsx")
    try:
        names = [i.filename for i in zf.infolist() if not i.is_dir()]
        formulas = 0
        for n in names:
            if re.match(r"xl/worksheets/[^/]+\.xml$", n):
                with zf.open(n) as fp:
                    tail = b""
                    while True:
                        chunk = fp.read(1024 * 1024)
                        if not chunk:
                            break
                        buf = tail + chunk
                        formulas += len(re.findall(rb"<f[ >/]", buf))
                        tail = buf[-3:]
    finally:
        zf.close()
    wb = ft.open_workbook(data)
    preview_rows = o.int("previewRows", 5, 0, 20) or 0
    try:
        props = wb.properties
        report_props = {k: (v.isoformat(sep=" ", timespec="seconds") if hasattr(v, "isoformat") else v) for k, v in
                        (("title", props.title), ("creator", props.creator), ("lastModifiedBy", props.lastModifiedBy), ("created", props.created), ("modified", props.modified),
                         ("company", None)) if v not in (None, "")}
        sheets, cells_total = [], 0
        for ws in list(wb.worksheets)[:MAX_SHEETS]:
            rows = ft.sheet_rows(ws)
            ncols = max((len(r) for r in rows), default=0)
            filled = sum(1 for r in rows for v in r if v not in (None, ""))
            cells_total += filled
            cols = []
            for ci in range(min(ncols, 50)):
                kinds: dict[str, int] = {}
                for r in rows[1:2001] if len(rows) > 1 else rows:
                    v = r[ci] if ci < len(r) else None
                    if v not in (None, ""):
                        k = _kind(v)
                        kinds[k] = kinds.get(k, 0) + 1
                head = ft.cell_text(rows[0][ci]) if rows and ci < len(rows[0]) else ""
                cols.append({"column": get_column_letter(ci + 1), "firstRow": head[:60], "types": kinds})
            sheets.append({"name": ws.title, "state": getattr(ws, "sheet_state", "visible"), "rows": len(rows), "columns": ncols, "filledCells": filled,
                           "emptyCells": max(0, len(rows) * ncols - filled), "columnInfo": cols,
                           "preview": [[ft.cell_text(v)[:60] for v in r[:30]] for r in rows[:preview_rows]]})
    finally:
        wb.close()
    report = {
        "file": fc.ascii_name(name), "kind": "Excel workbook (.xlsx)", "properties": report_props, "sheets": sheets,
        "workbook": {"sheetCount": len(sheets), "filledCells": cells_total, "formulaCells": formulas},
        "safety": {"macros": False, "externalLinks": sum(1 for n in names if n.startswith("xl/externalLinks/")), "embeddedObjects": sum(1 for n in names if n.startswith("xl/embeddings/")),
                   "pictures": sum(1 for n in names if n.startswith("xl/media/")), "charts": sum(1 for n in names if n.startswith("xl/charts/chart")),
                   "comments": sum(1 for n in names if re.match(r"xl/(comments|threadedComments/)", n)), "pivotTables": sum(1 for n in names if n.startswith("xl/pivotTables/pivotTable")),
                   "hiddenSheets": sum(1 for s in sheets if s["state"] != "visible")},
    }
    return fc.json_result(report, f"{_stem(name)}-inspection.json", limits, {"sheets": len(sheets), "cells": cells_total, "formulas": formulas})
