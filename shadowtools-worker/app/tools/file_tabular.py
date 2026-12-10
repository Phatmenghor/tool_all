"""File & Archive Tools - group 2: spreadsheets and tabular files (6 tools).

csv-to-excel, excel-to-csv, excel-to-json, json-file-to-excel, csv-delimiter-converter, merge-csv-files.

* .xlsx files are read with openpyxl `read_only=True, data_only=True` (cached values, never formulas), after the ZIP container
  passed the archive bomb checks, and with row / cell ceilings so a hostile sheet cannot exhaust memory;
* .xlsx files are written with typed cells: text that starts with `=` is stored as TEXT, never as a formula;
* CSV output can neutralise spreadsheet formula injection (`=`, `+`, `-`, `@` at the start of a text cell get a leading `'`)."""
from __future__ import annotations

import csv
import datetime as dt
import decimal
import io
import json
import math
import re
import time

from openpyxl import Workbook, load_workbook
from openpyxl.cell import WriteOnlyCell
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.utils import get_column_letter

from ..errors import ToolError
from ..options import Opts
from .xlsx_style import MAX_STYLED_ROWS, filter_ref, style_body_cell, style_header_cell
from .file_common import (
    build_zip, check_zip_headers, decode_text, ascii_name, ascii_stem, looks_binary, need_inputs, open_zip, result, Member, unique_name,
)

MAX_ROWS = 1_048_576          # the Excel row limit
MAX_COLS = 16_384             # the Excel column limit
MAX_CELLS = 10_000_000
MAX_CELL_CHARS = 32_767       # the Excel cell limit
MAX_SHEETS = 50
READ_TIME_BUDGET_S = 40.0

XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
DELIMS = {"comma": ",", "semicolon": ";", "tab": "\t", "pipe": "|"}
DELIM_CHOICES = ("auto",) + tuple(DELIMS)
OUT_DELIM_CHOICES = tuple(DELIMS)
ENCODINGS = {"auto": "auto", "utf-8": "utf-8", "windows-1252": "cp1252", "iso-8859-1": "latin-1", "utf-16": "utf-16"}
_NUMBER = re.compile(r"^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$")
_INT = re.compile(r"^-?(0|[1-9]\d{0,14})$")
_FLOAT = re.compile(r"^-?(0|[1-9]\d{0,14})\.\d{1,14}$")


# ---------------------------------------------------------------------------------------------------------------- csv
def detect_delimiter(text: str) -> str:
    sample = text[:65536]
    lines = [ln for ln in sample.splitlines() if ln.strip()][:30]
    if len(sample) == 65536 and len(lines) > 1:
        lines = lines[:-1]  # the last line is probably cut off
    best, best_key = ",", (0.0, 0)
    for d in (",", ";", "\t", "|"):
        counts = []
        for ln in lines:
            try:
                counts.append(len(next(csv.reader([ln], delimiter=d))))
            except (csv.Error, StopIteration):
                counts.append(1)
        if not counts:
            continue
        mode = max(set(counts), key=counts.count)
        if mode < 2:
            continue
        key = (round(counts.count(mode) / len(counts), 2), mode)
        if key > best_key:
            best, best_key = d, key
    return best


def parse_csv(text: str, delimiter: str = "auto") -> tuple[list[list[str]], str]:
    if "\x00" in text:
        raise ToolError("BINARY_FILE", "This does not look like a text CSV file (it contains binary data).", 415)
    d = DELIMS.get(delimiter) or detect_delimiter(text)
    try:
        csv.field_size_limit(1_000_000)
    except Exception:  # pragma: no cover
        pass
    rows: list[list[str]] = []
    cells = 0
    try:
        for row in csv.reader(io.StringIO(text, newline=""), delimiter=d):
            if not row:
                continue
            rows.append(row)
            cells += len(row)
            if len(rows) > MAX_ROWS or cells > MAX_CELLS:
                raise ToolError("TOO_MANY_ROWS", f"This file has more than {MAX_ROWS:,} rows or {MAX_CELLS:,} cells, which is beyond what a spreadsheet can hold.", 413)
    except csv.Error as e:
        raise ToolError("CSV_INVALID", f"The CSV could not be read: {e}.", 422) from None
    return rows, d


def protect_cell(v):
    """OWASP CSV-injection guard: a text cell that a spreadsheet could read as a formula gets a leading apostrophe."""
    if isinstance(v, str) and v[:1] in ("=", "+", "-", "@", "\t", "\r") and not _NUMBER.match(v):
        return "'" + v
    return v


def to_csv_text(rows, delimiter: str, *, quote_all: bool = False, crlf: bool = False, protect: bool = False) -> str:
    buf = io.StringIO(newline="")
    w = csv.writer(buf, delimiter=delimiter, quoting=csv.QUOTE_ALL if quote_all else csv.QUOTE_MINIMAL, lineterminator="\r\n" if crlf else "\n")
    for r in rows:
        w.writerow([protect_cell(c) for c in r] if protect else r)
    return buf.getvalue()


def _csv_input(files, o: Opts, limits) -> tuple[str, list[list[str]], str, str]:
    need_inputs(files, 1, 1, [".csv", ".tsv", ".txt"], limits)
    name, data = files[0]
    if looks_binary(data):
        raise ToolError("BINARY_FILE", "This does not look like a text CSV file (it contains binary data).", 415)
    text, enc = decode_text(data, ENCODINGS[o.str("encoding", "auto", choices=tuple(ENCODINGS)) or "auto"])
    rows, d = parse_csv(text, o.str("delimiter", "auto", choices=DELIM_CHOICES) or "auto")
    if not rows:
        raise ToolError("EMPTY_TABLE", "This file has no rows in it.", 422)
    return name, rows, d, enc


def _out_text(text: str, bom: bool) -> bytes:
    return text.encode("utf-8-sig" if bom else "utf-8")


def _delim_name(d: str) -> str:
    return next((k for k, v in DELIMS.items() if v == d), "comma")


# ---------------------------------------------------------------------------------------------------------------- xlsx writing
def _sheet_title(raw: str | None, taken: set[str], default: str = "Sheet1") -> str:
    t = re.sub(r"[\[\]:*?/\\]", "", raw or "").strip().strip("'")[:31].strip() or default
    if t.lower() == "history":
        t = default
    base, n = t, 1
    while t.lower() in taken:
        n += 1
        suffix = f" ({n})"
        t = base[: 31 - len(suffix)] + suffix
    taken.add(t.lower())
    return t


def _cell(ws, v, header: bool, row_number: int = 0, banded: bool = False):
    if isinstance(v, str):
        c = WriteOnlyCell(ws, value=ILLEGAL_CHARACTERS_RE.sub("", v)[:MAX_CELL_CHARS])
        c.data_type = "s"  # text, even when it starts with '=': never a formula
    elif isinstance(v, float) and not math.isfinite(v):
        c = WriteOnlyCell(ws, value=None)
    else:
        c = WriteOnlyCell(ws, value=v)
    if header:
        style_header_cell(c)
    elif banded:
        style_body_cell(c, row_number)
    return c


def make_xlsx(sheets: list[tuple[str, list[list]]], *, header: bool = True, freeze: bool = True) -> bytes:
    wb = Workbook(write_only=True)
    taken: set[str] = set()
    for title, rows in sheets:
        if len(rows) > MAX_ROWS:
            raise ToolError("TOO_MANY_ROWS", f"A sheet can hold at most {MAX_ROWS:,} rows.", 413)
        ncols = max((len(r) for r in rows), default=0)
        if ncols > MAX_COLS:
            raise ToolError("TOO_MANY_COLUMNS", f"A sheet can hold at most {MAX_COLS:,} columns.", 413)
        ws = wb.create_sheet(title=_sheet_title(title, taken))
        widths = [8] * ncols
        for r in rows[:200]:
            for i, v in enumerate(r):
                widths[i] = min(max(widths[i], len("" if v is None else str(v)) + 2), 60)
        for i, w in enumerate(widths, 1):
            ws.column_dimensions[get_column_letter(i)].width = w
        if freeze and header and rows:
            ws.freeze_panes = "A2"
        # a header row gets the shared table look: coloured header, filter on every column, light banding
        if header and len(rows) > 1 and ncols:
            ws.auto_filter.ref = filter_ref(ncols, len(rows))
        banded = header and len(rows) <= MAX_STYLED_ROWS
        for idx, r in enumerate(rows):
            is_header = header and idx == 0
            cells = [_cell(ws, v, is_header, idx + 1, banded) for v in r]
            if (is_header or banded) and len(r) < ncols:  # short rows: still fill the styled box
                cells += [_cell(ws, None, is_header, idx + 1, banded) for _ in range(ncols - len(r))]
            ws.append(cells)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def coerce(s: str):
    """Numbers become numbers; everything else (leading zeros, phone numbers, long ids, dates) stays text so nothing is altered."""
    if _INT.match(s):
        return int(s)
    if _FLOAT.match(s):
        return float(s)
    return s


# ---------------------------------------------------------------------------------------------------------------- xlsx reading
def open_workbook(data: bytes):
    if data[:4] != b"PK\x03\x04":
        raise ToolError("XLSX_INVALID", "This is not an .xlsx workbook. Older .xls files must be re-saved as .xlsx first.", 415)
    zf = open_zip(data)
    with zf:
        check_zip_headers(zf, len(data))
        if "xl/workbook.xml" not in set(zf.namelist()):
            raise ToolError("XLSX_INVALID", "This ZIP is not an Excel workbook (.xlsx).", 415)
    try:
        return load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    except ToolError:
        raise
    except Exception:
        raise ToolError("XLSX_INVALID", "This workbook is damaged or uses features that could not be read.", 422) from None


def sheet_rows(ws) -> list[list]:
    """All rows of a read-only sheet, trailing empty cells / rows trimmed, under the row, cell and time ceilings."""
    try:
        ws.reset_dimensions()  # never trust the <dimension> tag: it could claim a million empty columns
    except Exception:
        pass
    rows: list[list] = []
    cells, n = 0, 0
    started = time.monotonic()
    try:
        for row in ws.iter_rows(values_only=True):
            n += 1
            if n > MAX_ROWS:
                raise ToolError("TOO_MANY_ROWS", f"This sheet has more than {MAX_ROWS:,} rows.", 413)
            r = list(row)
            while r and (r[-1] is None or r[-1] == ""):
                r.pop()
            cells += len(r)
            if cells > MAX_CELLS:
                raise ToolError("TOO_MANY_ROWS", f"This sheet has more than {MAX_CELLS:,} cells.", 413)
            rows.append(r)
            if n % 20000 == 0 and time.monotonic() - started > READ_TIME_BUDGET_S:
                raise ToolError("TOO_SLOW", "This workbook is too large to read in time. Try a smaller file.", 413)
    except ToolError:
        raise
    except Exception:
        raise ToolError("XLSX_INVALID", "This workbook is damaged or uses features that could not be read.", 422) from None
    while rows and not rows[-1]:
        rows.pop()
    return rows


def pick_sheets(wb, o: Opts) -> list:
    sheets = list(wb.worksheets)
    if not sheets:
        raise ToolError("EMPTY_TABLE", "This workbook has no sheets.", 422)
    if o.bool("allSheets", False):
        return sheets[:MAX_SHEETS]
    want = (o.str("sheet", None, max_len=100) or "").strip()
    if not want:
        return [sheets[0]]
    if want.isdigit() and 1 <= int(want) <= len(sheets):
        return [sheets[int(want) - 1]]
    for s in sheets:
        if s.title.lower() == want.lower():
            return [s]
    raise ToolError("SHEET_NOT_FOUND", f"No sheet called '{want[:40]}'. This workbook has: {', '.join(s.title for s in sheets[:10])}.", 422)


def cell_text(v) -> str:
    if v is None:
        return ""
    if isinstance(v, bool):
        return "TRUE" if v else "FALSE"
    if isinstance(v, int):
        return str(v)
    if isinstance(v, float):
        if not math.isfinite(v):
            return ""
        return str(int(v)) if v.is_integer() and abs(v) < 1e15 else format(v, ".15g")
    if isinstance(v, dt.datetime):
        return v.date().isoformat() if v.time() == dt.time(0) else v.isoformat(sep=" ", timespec="seconds")
    if isinstance(v, (dt.date, dt.time)):
        return v.isoformat()
    if isinstance(v, decimal.Decimal):
        return format(v, "f")
    return str(v)


def json_value(v):
    if v is None or isinstance(v, (bool, int, str)):
        return v
    if isinstance(v, float):
        return v if math.isfinite(v) else None
    if isinstance(v, dt.datetime):
        return v.date().isoformat() if v.time() == dt.time(0) else v.isoformat(sep="T", timespec="seconds")
    if isinstance(v, (dt.date, dt.time)):
        return v.isoformat()
    if isinstance(v, decimal.Decimal):
        return float(v)
    return str(v)


def _headers(first: list) -> list[str]:
    out, seen = [], set()
    for i, h in enumerate(first, 1):
        name = (cell_text(h).strip() or f"column_{i}")
        base, n = name, 1
        while name in seen:
            n += 1
            name = f"{base}_{n}"
        seen.add(name)
        out.append(name)
    return out


# ================================================================================================================ tools
def csv_to_excel(files, extra, options, limits):
    o = Opts(options)
    name, rows, d, enc = _csv_input(files, o, limits)
    header = o.bool("header", True)
    if o.bool("numbers", True):
        rows = [r if (header and i == 0) else [coerce(c) for c in r] for i, r in enumerate(rows)]
    title = o.str("sheetName", "Sheet1", max_len=60) or "Sheet1"
    out = make_xlsx([(title, rows)], header=header, freeze=o.bool("freeze", True))
    meta = {"rows": len(rows), "columns": max(len(r) for r in rows), "delimiter": _delim_name(d), "encoding": enc, "sizeAfter": len(out)}
    return result(out, f"{ascii_stem(name, 'spreadsheet')}.xlsx", XLSX_MIME, meta, limits)


def excel_to_csv(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, [".xlsx"], limits)
    name, data = files[0]
    wb = open_workbook(data)
    try:
        chosen = pick_sheets(wb, o)
        delim = DELIMS[o.str("delimiter", "comma", choices=OUT_DELIM_CHOICES) or "comma"]
        opts = dict(quote_all=o.bool("quoteAll", False), crlf=o.str("lineEnding", "lf", choices=("lf", "crlf")) == "crlf", protect=o.bool("protect", True))
        bom = o.bool("bom", True)
        ext = ".tsv" if delim == "\t" else ".csv"
        outputs: list[tuple[str, str, int]] = []
        for ws in chosen:
            rows = [[cell_text(v) for v in r] for r in sheet_rows(ws)]
            outputs.append((ws.title, to_csv_text(rows, delim, **opts), len(rows)))
    finally:
        wb.close()
    base = ascii_stem(name, "spreadsheet")
    if len(outputs) == 1:
        title, text, n = outputs[0]
        return result(_out_text(text, bom), f"{base}{ext}", "text/csv", {"rows": n, "sheet": title[:40]}, limits)
    used: set[str] = set()
    members = [Member(unique_name(f"{ascii_name(t, 'sheet')}{ext}", used), _out_text(text, bom)) for t, text, _ in outputs]
    return result(build_zip(members), f"{base}-sheets.zip", "application/zip", {"sheets": len(outputs), "rows": sum(n for _, _, n in outputs)}, limits)


def excel_to_json(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, [".xlsx"], limits)
    name, data = files[0]
    wb = open_workbook(data)
    use_header = o.bool("header", True)
    try:
        chosen = pick_sheets(wb, o)
        tables = {}
        for ws in chosen:
            rows = sheet_rows(ws)
            if use_header and rows:
                keys = _headers(rows[0])
                body = [{k: json_value(r[i]) if i < len(r) else None for i, k in enumerate(keys)} for r in rows[1:]]
            else:
                body = [[json_value(v) for v in r] for r in rows]
            tables[ws.title] = body
    finally:
        wb.close()
    payload = tables if len(chosen) > 1 else next(iter(tables.values()))
    text = json.dumps(payload, indent=2 if o.bool("pretty", True) else None, ensure_ascii=False, separators=None if o.bool("pretty", True) else (",", ":"))
    count = sum(len(v) for v in tables.values())
    return result(text.encode("utf-8"), f"{ascii_stem(name, 'spreadsheet')}.json", "application/json", {"records": count, "sheets": len(tables)}, limits)


def _flatten(value, prefix: str, out: dict, depth: int = 0) -> None:
    if isinstance(value, dict) and value and depth < 8:
        for k, v in value.items():
            _flatten(v, f"{prefix}.{k}" if prefix else str(k), out, depth + 1)
    else:
        out[prefix or "value"] = value


def _sheet_value(v):
    if isinstance(v, (dict, list)):
        return json.dumps(v, ensure_ascii=False, separators=(",", ":"))
    if isinstance(v, int) and not isinstance(v, bool) and abs(v) >= 10 ** 15:
        return str(v)
    if isinstance(v, float) and not math.isfinite(v):
        return None
    return v


def _table_from_json(items: list, flatten: bool) -> list[list]:
    if not items:
        return []
    if all(isinstance(i, dict) for i in items):
        records, keys = [], {}
        for it in items:
            rec: dict = {}
            if flatten:
                _flatten(it, "", rec)
            else:
                rec = dict(it)
            records.append(rec)
            for k in rec:
                keys.setdefault(k, None)
            if len(keys) > MAX_COLS:
                raise ToolError("TOO_MANY_COLUMNS", f"This JSON has more than {MAX_COLS:,} different keys.", 413)
        cols = list(keys)
        return [cols] + [[_sheet_value(r.get(k)) for k in cols] for r in records]
    if all(isinstance(i, list) for i in items):
        return [[_sheet_value(v) for v in r] for r in items]
    return [["value"]] + [[_sheet_value(i)] for i in items]


def _check_json_depth(doc, max_depth: int = 200) -> None:
    stack: list[tuple[object, int]] = [(doc, 1)]
    while stack:
        node, depth = stack.pop()
        if depth > max_depth:
            raise ToolError("INVALID_JSON", "This JSON is nested too deeply.", 422)
        if isinstance(node, dict):
            for v in node.values():
                if isinstance(v, (dict, list)):
                    stack.append((v, depth + 1))
        elif isinstance(node, list):
            for item in node:
                if isinstance(item, (dict, list)):
                    stack.append((item, depth + 1))


def json_file_to_excel(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 1, 1, [".json"], limits)
    name, data = files[0]
    try:
        text, _ = decode_text(data, "auto")
        doc = json.loads(text, parse_constant=lambda c: (_ for _ in ()).throw(ValueError(c)))
    except RecursionError:
        raise ToolError("INVALID_JSON", "This JSON is nested too deeply.", 422) from None
    except (ValueError, ToolError):
        raise ToolError("INVALID_JSON", "This file is not valid JSON.", 422) from None
    _check_json_depth(doc)
    flatten = o.bool("flatten", True)
    sheets: list[tuple[str, list[list]]] = []
    if isinstance(doc, dict) and doc and all(isinstance(v, list) for v in doc.values()):
        for k, v in list(doc.items())[:MAX_SHEETS]:
            sheets.append((str(k), _table_from_json(v, flatten)))
    elif isinstance(doc, list):
        sheets.append((o.str("sheetName", "Sheet1", max_len=60) or "Sheet1", _table_from_json(doc, flatten)))
    elif isinstance(doc, dict):
        sheets.append((o.str("sheetName", "Sheet1", max_len=60) or "Sheet1", _table_from_json([doc], flatten)))
    else:
        raise ToolError("JSON_NOT_TABULAR", "The JSON needs to be a list of records (or an object of lists) to become a spreadsheet.", 422)
    if not any(rows for _, rows in sheets):
        raise ToolError("EMPTY_TABLE", "The JSON has no records in it.", 422)
    out = make_xlsx(sheets, header=True, freeze=True)
    meta = {"sheets": len(sheets), "rows": sum(max(len(r) - 1, 0) for _, r in sheets), "sizeAfter": len(out)}
    return result(out, f"{ascii_stem(name, 'data')}.xlsx", XLSX_MIME, meta, limits)


def csv_delimiter_converter(files, extra, options, limits):
    o = Opts(options)
    name, rows, d, enc = _csv_input(files, o, limits)
    target = DELIMS[o.str("to", "semicolon", choices=OUT_DELIM_CHOICES) or "semicolon"]
    text = to_csv_text(rows, target, quote_all=o.bool("quoteAll", False), crlf=o.str("lineEnding", "lf", choices=("lf", "crlf")) == "crlf", protect=o.bool("protect", False))
    ext = ".tsv" if target == "\t" else ".csv"
    meta = {"rows": len(rows), "columns": max(len(r) for r in rows), "from": _delim_name(d), "to": _delim_name(target), "encoding": enc}
    return result(_out_text(text, o.bool("bom", False)), f"{ascii_stem(name, 'data')}{ext}", "text/csv", meta, limits)


def merge_csv_files(files, extra, options, limits):
    o = Opts(options)
    need_inputs(files, 2, 20, [".csv", ".tsv", ".txt"], limits)
    mode = o.str("headers", "match", choices=("match", "same", "none")) or "match"
    delim_pref = o.str("delimiter", "auto", choices=DELIM_CHOICES) or "auto"
    parsed: list[tuple[str, list[list[str]]]] = []
    for fname, data in files:
        if looks_binary(data):
            raise ToolError("BINARY_FILE", f"'{ascii_name(fname)}' does not look like a text CSV file.", 415)
        text, _ = decode_text(data, "auto")
        rows, _ = parse_csv(text, delim_pref)
        if rows:
            parsed.append((ascii_name(fname), rows))
    if len(parsed) < 2:
        raise ToolError("EMPTY_TABLE", "At least two of the files need to have rows in them.", 422)
    add_source = o.bool("addSource", False)
    merged: list[list[str]]
    if mode == "none":
        merged = [r + ([fn] if add_source else []) for fn, rows in parsed for r in rows]
    elif mode == "same":
        first = parsed[0][1][0]
        merged = [first + (["source_file"] if add_source else [])]
        for fn, rows in parsed:
            if [h.strip() for h in rows[0]] != [h.strip() for h in first]:
                raise ToolError("HEADER_MISMATCH", f"The header row of '{fn}' is different from the first file's. Use 'Match columns by name' to merge files with different columns.", 422)
            merged += [r + ([fn] if add_source else []) for r in rows[1:]]
    else:  # match columns by header name
        columns: dict[str, None] = {}
        per_file = []
        for fn, rows in parsed:
            names = _headers(rows[0])
            for h in names:
                columns.setdefault(h, None)
            per_file.append((fn, names, rows[1:]))
        cols = list(columns)
        if len(cols) > MAX_COLS:
            raise ToolError("TOO_MANY_COLUMNS", f"The merged file would have more than {MAX_COLS:,} columns.", 413)
        index = {c: i for i, c in enumerate(cols)}
        merged = [cols + (["source_file"] if add_source else [])]
        for fn, names, body in per_file:
            for r in body:
                row = [""] * len(cols)
                for i, v in enumerate(r[: len(names)]):
                    row[index[names[i]]] = v
                merged.append(row + ([fn] if add_source else []))
    if len(merged) > MAX_ROWS:
        raise ToolError("TOO_MANY_ROWS", f"The merged file would have more than {MAX_ROWS:,} rows.", 413)
    target = DELIMS[o.str("to", "comma", choices=OUT_DELIM_CHOICES) or "comma"]
    text = to_csv_text(merged, target, protect=o.bool("protect", False))
    ext = ".tsv" if target == "\t" else ".csv"
    meta = {"files": len(parsed), "rows": len(merged) - (0 if mode == "none" else 1), "columns": max(len(r) for r in merged)}
    return result(_out_text(text, o.bool("bom", False)), f"merged{ext}", "text/csv", meta, limits)
