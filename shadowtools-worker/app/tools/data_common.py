"""Shared helpers for the 24 Data & CSV Tools (data_clean, data_transform, data_analyze, data_convert).

Everything is stdlib: a CSV is parsed with the hardened `file_tabular.parse_csv` (binary check, row / cell ceilings), kept as strings and written back
the same way, so IDs with leading zeros, phone numbers and long numbers are never altered. CSV output is formula-protected by default (OWASP)."""
from __future__ import annotations

import csv
import io
import math
import re
import statistics
from dataclasses import dataclass
from datetime import datetime

from ..errors import ToolError
from ..options import Opts
from . import file_common as fc
from . import file_tabular as ft

CSV_EXT = [".csv", ".tsv", ".txt"]
ND_EXT = [".ndjson", ".jsonl", ".json", ".txt"]
MAX_ROWS = 1_000_000          # processing ceiling (the spreadsheet limit is 1,048,576)
MAX_COLS = 5_000
MAX_CELLS = ft.MAX_CELLS
MAX_PARTS = 200               # split-csv-file ZIP entries
MAX_OUT_COLS = 2_000
_NUM = re.compile(r"^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$")
_NUM_THOUSANDS = re.compile(r"^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$")
_INVISIBLE = re.compile("[​‌‍⁠﻿­]")
_CONTROL = re.compile("[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_DATE_FORMATS = ("%Y-%m-%d", "%Y/%m/%d", "%d/%m/%Y", "%m/%d/%Y", "%d-%m-%Y", "%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%d %b %Y", "%b %d, %Y")


@dataclass
class Table:
    name: str
    header: list[str]
    rows: list[list[str]]
    delim: str
    has_header: bool = True
    padded: int = 0           # short rows that were padded
    widened: int = 0          # long rows that widened the header


# ---------------------------------------------------------------------------------------------------------------- reading
def unique_headers(cells: list[str]) -> list[str]:
    out, seen = [], set()
    for i, h in enumerate(cells, 1):
        name = (h or "").strip() or f"column_{i}"
        base, n = name, 1
        while name in seen:
            n += 1
            name = f"{base}_{n}"
        seen.add(name)
        out.append(name)
    return out


def parse_text(data: bytes, o: Opts, *, name: str = "file") -> tuple[list[list[str]], str]:
    if fc.looks_binary(data):
        raise ToolError("BINARY_FILE", "This does not look like a text CSV file (it contains binary data).", 415)
    text, _ = fc.decode_text(data, ft.ENCODINGS[o.str("encoding", "auto", choices=tuple(ft.ENCODINGS)) or "auto"])
    rows, d = ft.parse_csv(text, o.str("delimiter", "auto", choices=ft.DELIM_CHOICES) or "auto")
    if not rows:
        raise ToolError("EMPTY_TABLE", f"{fc.ascii_name(name)} has no rows in it.", 422)
    return rows, d


def load_table(files, o: Opts, limits, *, index: int = 0, header: bool | None = None) -> Table:
    name, data = files[index]
    rows, d = parse_text(data, o, name=name)
    has_header = o.bool("header", True) if header is None else header
    width = max(len(r) for r in rows)
    if width > MAX_COLS:
        raise ToolError("TOO_MANY_COLUMNS", f"This file has more than {MAX_COLS:,} columns.", 413)
    padded = widened = 0
    if has_header:
        head, body = rows[0], rows[1:]
        if width > len(head):
            head = head + [""] * (width - len(head))
            widened = sum(1 for r in body if len(r) > len(rows[0]))
        head = unique_headers(head)
    else:
        head, body = [f"column_{i}" for i in range(1, width + 1)], rows
    fixed = []
    for r in body:
        if len(r) < width:
            padded += 1
            r = r + [""] * (width - len(r))
        fixed.append(r)
    return Table(name, head, fixed, d, has_header, padded, widened)


def tables(files, o: Opts, limits) -> list[Table]:
    return [load_table(files, o, limits, index=i) for i in range(len(files))]


# ---------------------------------------------------------------------------------------------------------------- columns
def _split_spec(spec: str | None) -> list[str]:
    return [p.strip() for p in re.split(r"[,\n;]", spec or "") if p.strip()][:500]


def col_index(ref: str, header: list[str]) -> int:
    """A header name (exact, then case-insensitive), a 1-based number, or a spreadsheet letter (A, B ... AA)."""
    if ref in header:
        return header.index(ref)
    low = [h.casefold() for h in header]
    if ref.casefold() in low:
        return low.index(ref.casefold())
    if ref.isdigit() and 1 <= int(ref) <= len(header):
        return int(ref) - 1
    if re.fullmatch(r"[A-Za-z]{1,3}", ref):
        n = 0
        for ch in ref.upper():
            n = n * 26 + ord(ch) - 64
        if 1 <= n <= len(header):
            return n - 1
    raise ToolError("COLUMN_NOT_FOUND", f"There is no column '{ref[:40]}'. Use a header name, a number (1) or a letter (A). Columns here: {', '.join(header[:12])}{' ...' if len(header) > 12 else ''}.", 422)


def resolve_cols(spec: str | None, header: list[str], *, required: bool = False, label: str = "columns") -> list[int]:
    items = _split_spec(spec)
    if not items:
        if required:
            raise ToolError("MISSING_OPTION", f"Choose the {label}.")
        return []
    return [col_index(i, header) for i in items]


def resolve_one(spec: str | None, header: list[str], label: str = "column") -> int:
    cols = resolve_cols(spec, header, required=True, label=label)
    return cols[0]


# ---------------------------------------------------------------------------------------------------------------- values
def to_num(s) -> float | None:
    if not isinstance(s, str):
        return None
    t = s.strip()
    if _NUM.match(t):
        v = float(t)
    elif _NUM_THOUSANDS.match(t):
        v = float(t.replace(",", ""))
    else:
        return None
    return v if math.isfinite(v) else None


def to_date(s: str):
    t = (s or "").strip()
    if not t:
        return None
    for f in _DATE_FORMATS:
        try:
            return datetime.strptime(t, f)
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(t.replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        return None


def fmt_num(v: float) -> str:
    if v != v or v in (math.inf, -math.inf):
        return ""
    if float(v).is_integer() and abs(v) < 1e15:
        return str(int(v))
    return format(v, ".10g")


def clean_cell(s: str, *, trim=True, collapse=True, invisible=True) -> str:
    if invisible:
        s = _CONTROL.sub("", _INVISIBLE.sub("", s)).replace(" ", " ")
    if collapse:
        s = re.sub(r"[ \t -   　]+", " ", s)
    if trim:
        s = s.strip()
    return s


def column_type(values: list[str]) -> str:
    """integer / number / boolean / date / text for a column, from its non-empty values (empty column -> text)."""
    vals = [v.strip() for v in values if v.strip()]
    if not vals:
        return "empty"
    if all(re.fullmatch(r"[+-]?(0|[1-9]\d{0,17})", v) for v in vals):
        return "integer"
    if all(to_num(v) is not None and not re.match(r"[+-]?0\d", v) for v in vals):
        return "number"      # codes with leading zeros (001, 0123) are text, never numbers
    if all(v.lower() in ("true", "false", "yes", "no", "y", "n") for v in vals):
        return "boolean"
    if all(to_date(v) is not None for v in vals[:2000]):
        return "date"
    return "text"


# ---------------------------------------------------------------------------------------------------------------- writing
def check_size(rows: list, cols: int) -> None:
    if len(rows) > MAX_ROWS or len(rows) * max(cols, 1) > MAX_CELLS:
        raise ToolError("TOO_MANY_ROWS", f"The result would have more than {MAX_ROWS:,} rows or {MAX_CELLS:,} cells.", 413)


def out_delim(o: Opts, default: str) -> str:
    choice = o.str("outDelimiter", "same", choices=("same",) + tuple(ft.DELIMS)) or "same"
    return default if choice == "same" else ft.DELIMS[choice]


def csv_bytes(header: list[str] | None, rows: list[list], o: Opts, delim: str) -> bytes:
    all_rows = ([header] if header else []) + rows
    text = ft.to_csv_text(all_rows, delim, protect=o.bool("protect", True))
    return text.encode("utf-8-sig" if o.bool("bom", True) else "utf-8")


def csv_result(t_name: str, header: list[str], rows: list[list], has_header: bool, o: Opts, limits, delim: str, suffix: str, meta: dict) -> fc.Result:
    check_size(rows, len(header))
    d = out_delim(o, delim)
    ext = ".tsv" if d == "\t" else ".csv"
    data = csv_bytes(header if has_header else None, rows, o, d)
    return fc.result(data, f"{fc.ascii_stem(t_name, 'data')}-{suffix}{ext}", "text/csv", {"rows": len(rows), "columns": len(header), **meta}, limits)


def csv_result_t(t: Table, rows: list[list], o: Opts, limits, suffix: str, meta: dict, header: list[str] | None = None) -> fc.Result:
    return csv_result(t.name, header if header is not None else t.header, rows, t.has_header, o, limits, t.delim, suffix, meta)


# ---------------------------------------------------------------------------------------------------------------- statistics
def describe_numbers(nums: list[float]) -> dict:
    out = {"count": len(nums), "min": fmt_num(min(nums)), "max": fmt_num(max(nums)), "sum": fmt_num(math.fsum(nums)), "mean": fmt_num(statistics.fmean(nums)), "median": fmt_num(statistics.median(nums))}
    if len(nums) > 1:
        out["stdev"] = fmt_num(statistics.stdev(nums))
    return out


def aggregate(func: str, cells: list[str]) -> str:
    """count counts non-empty cells; the numeric functions use only the cells that are numbers; distinct counts different non-empty values."""
    non_empty = [c for c in cells if c.strip() != ""]
    if func == "count":
        return str(len(non_empty))
    if func == "distinct":
        return str(len(set(non_empty)))
    if func in ("first", "last"):
        return (non_empty[0] if func == "first" else non_empty[-1]) if non_empty else ""
    nums = [n for n in (to_num(c) for c in cells) if n is not None]
    if not nums:
        return ""
    if func == "sum":
        return fmt_num(math.fsum(nums))
    if func == "avg":
        return fmt_num(statistics.fmean(nums))
    if func == "min":
        return fmt_num(min(nums))
    if func == "max":
        return fmt_num(max(nums))
    if func == "median":
        return fmt_num(statistics.median(nums))
    raise ToolError("INVALID_OPTION", f"Unknown function '{func}'.")


AGG_FUNCS = ("count", "sum", "avg", "min", "max", "median", "distinct", "first", "last")


def need_csv(files, limits, n_min: int = 1, n_max: int = 1, label: str = "CSV file"):
    return fc.need_inputs(files, n_min, n_max, CSV_EXT, limits, label=label)
