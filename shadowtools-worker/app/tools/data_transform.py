"""Data & CSV Tools - reshaping, joins and aggregation (5): transpose-csv, pivot-csv-table, unpivot-csv-table, join-csv-files, group-aggregate-csv."""
from __future__ import annotations

import re

from ..errors import ToolError
from ..options import Opts
from . import data_common as dc
from . import file_tabular as ft

MAX_PIVOT_COLS = 500


def _load(files, options, limits, header=None):
    dc.need_csv(files, limits)
    o = Opts(options)
    return o, dc.load_table(files, o, limits, header=header)


def transpose_csv(files, extra, options, limits):
    o, t = _load(files, options, limits, header=False)        # every row, header included, is data here
    rows = t.rows
    if len(rows) > ft.MAX_COLS:
        raise ToolError("TOO_MANY_COLUMNS", f"Transposing would make {len(rows):,} columns. A spreadsheet holds at most {ft.MAX_COLS:,}.", 413)
    flipped = [list(c) for c in zip(*rows)]
    return dc.csv_result(t.name, [f"column_{i}" for i in range(1, len(rows) + 1)], flipped, False, o, limits, t.delim, "transposed",
                         {"rowsBefore": len(rows), "columnsBefore": len(rows[0]) if rows else 0})


def pivot_csv_table(files, extra, options, limits):
    o, t = _load(files, options, limits)
    idx = dc.resolve_cols(o.str("rows", "", max_len=2000), t.header, required=True, label="row column(s)")
    pc = dc.resolve_one(o.str("pivotColumn", "", max_len=200), t.header, "column to spread")
    vc = dc.resolve_one(o.str("valueColumn", "", max_len=200), t.header, "value column") if o.str("valueColumn", "", max_len=200) else None
    func = o.str("aggregate", "sum", choices=dc.AGG_FUNCS)
    if pc in idx or vc in idx and vc is not None:
        raise ToolError("INVALID_OPTION", "The column to spread and the value column must differ from the row columns.", 422)
    if vc is None and func != "count":
        raise ToolError("MISSING_OPTION", "Choose the value column (or use 'count' to count rows).")
    cols: dict[str, None] = {}
    cells: dict[tuple, dict[str, list[str]]] = {}
    for r in t.rows:
        label = r[pc].strip() or "(empty)"
        if label not in cols:
            cols[label] = None
            if len(cols) > MAX_PIVOT_COLS:
                raise ToolError("TOO_MANY_COLUMNS", f"The column to spread has more than {MAX_PIVOT_COLS} different values.", 413)
        key = tuple(r[i] for i in idx)
        cells.setdefault(key, {}).setdefault(label, []).append(r[vc] if vc is not None else "x")
    if o.bool("sortColumns", False):
        cols = dict.fromkeys(sorted(cols, key=str.casefold))
    blank = "0" if func in ("count", "distinct") else (o.str("fillValue", "", max_len=100) or "")
    header = [t.header[i] for i in idx] + list(cols)
    out = [list(k) + [dc.aggregate(func, g[c]) if c in g else blank for c in cols] for k, g in cells.items()]
    return dc.csv_result(t.name, dc.unique_headers(header), out, True, o, limits, t.delim, "pivot", {"pivotColumns": len(cols), "groups": len(out)})


def unpivot_csv_table(files, extra, options, limits):
    o, t = _load(files, options, limits)
    ids = dc.resolve_cols(o.str("idColumns", "", max_len=2000), t.header, label="columns to keep")
    vals = dc.resolve_cols(o.str("valueColumns", "", max_len=4000), t.header, label="columns to unpivot") or [i for i in range(len(t.header)) if i not in ids]
    vals = [v for v in vals if v not in ids]
    if not vals:
        raise ToolError("MISSING_OPTION", "There are no columns left to unpivot.", 422)
    var, val = o.str("variableName", "variable", max_len=100) or "variable", o.str("valueName", "value", max_len=100) or "value"
    skip = o.bool("skipEmpty", True)
    if len(t.rows) * len(vals) > dc.MAX_ROWS * 2:
        raise ToolError("TOO_MANY_ROWS", "Unpivoting would make too many rows.", 413)
    out = []
    for r in t.rows:
        base = [r[i] for i in ids]
        for v in vals:
            if skip and r[v].strip() == "":
                continue
            out.append(base + [t.header[v], r[v]])
        dc.check_size(out, len(ids) + 2)
    return dc.csv_result(t.name, dc.unique_headers([t.header[i] for i in ids] + [var, val]), out, True, o, limits, t.delim, "long", {"columnsUnpivoted": len(vals)})


def join_csv_files(files, extra, options, limits):
    dc.need_csv(files, limits, 2, 2, "CSV file")
    o = Opts(options)
    left, right = dc.load_table(files, o, limits, index=0), dc.load_table(files, o, limits, index=1)
    lk_spec = o.str("leftKey", "", max_len=2000)
    lk = dc.resolve_cols(lk_spec, left.header, required=True, label="key column(s) of file 1")
    rk_spec = o.str("rightKey", "", max_len=2000) or lk_spec
    rk = dc.resolve_cols(rk_spec, right.header, required=True, label="key column(s) of file 2")
    if len(lk) != len(rk):
        raise ToolError("INVALID_OPTION", "Both files need the same number of key columns.", 422)
    kind = o.str("joinType", "inner", choices=("inner", "left", "right", "full"))
    case, trim = o.bool("caseSensitive", True), o.bool("trimSpaces", True)
    suffix = o.str("suffix", "_2", max_len=20) or "_2"

    def norm(r, cols):
        k = []
        for i in cols:
            v = r[i]
            v = v.strip() if trim else v
            k.append(v if case else v.casefold())
        return tuple(k)

    index: dict[tuple, list[int]] = {}
    for n, r in enumerate(right.rows):
        index.setdefault(norm(r, rk), []).append(n)
    r_keep = [i for i in range(len(right.header)) if i not in rk]
    r_names = []
    taken = {h.casefold() for h in left.header}
    for i in r_keep:
        n = right.header[i]
        while n.casefold() in taken:
            n += suffix
        taken.add(n.casefold())
        r_names.append(n)
    header = left.header + r_names
    blank_r, blank_l = [""] * len(r_keep), [""] * len(left.header)
    out, used = [], set()
    for lrow in left.rows:
        matches = index.get(norm(lrow, lk))
        if matches:
            for n in matches:
                used.add(n)
                out.append(lrow + [right.rows[n][i] for i in r_keep])
        elif kind in ("left", "full"):
            out.append(lrow + blank_r)
        if len(out) > dc.MAX_ROWS:
            raise ToolError("TOO_MANY_ROWS", f"The join would make more than {dc.MAX_ROWS:,} rows. Check that the key columns are really unique keys.", 413)
    unmatched_right = 0
    if kind in ("right", "full"):
        for n, rrow in enumerate(right.rows):
            if n in used:
                continue
            row = list(blank_l)
            for a, b in zip(lk, rk):
                row[a] = rrow[b]
            out.append(row + [rrow[i] for i in r_keep])
            unmatched_right += 1
    meta = {"leftRows": len(left.rows), "rightRows": len(right.rows), "joinType": kind, "matchedRightRows": len(used), "unmatchedRightRows": len(right.rows) - len(used)}
    return dc.csv_result(left.name, header, out, True, o, limits, left.delim, "joined", meta)


_AGG_ITEM = re.compile(r"^\s*(?:(?P<col>.+?)\s*:\s*)?(?P<fn>[A-Za-z]+)\s*$")


def group_aggregate_csv(files, extra, options, limits):
    o, t = _load(files, options, limits)
    by = dc.resolve_cols(o.str("groupBy", "", max_len=2000), t.header, label="group-by columns")
    specs: list[tuple[int | None, str, str]] = []
    raw = o.str("aggregations", "count", max_len=4000) or "count"
    for item in [p for p in re.split(r"[,\n;]", raw) if p.strip()][:100]:
        m = _AGG_ITEM.match(item)
        fn = (m.group("fn") if m else "").lower()
        if not m or fn not in dc.AGG_FUNCS:
            raise ToolError("INVALID_OPTION", f"Could not read '{item.strip()[:40]}'. Write it like Amount:sum or count. Functions: {', '.join(dc.AGG_FUNCS)}.", 422)
        col = m.group("col")
        if col in (None, "*"):
            if fn != "count":
                raise ToolError("INVALID_OPTION", f"'{fn}' needs a column, for example Amount:{fn}.", 422)
            specs.append((None, fn, "count"))
        else:
            ci = dc.col_index(col.strip(), t.header)
            specs.append((ci, fn, f"{t.header[ci]} ({fn})"))
    groups: dict[tuple, list[list[str]]] = {}
    for r in t.rows:
        groups.setdefault(tuple(r[i] for i in by), []).append(r)
    items = list(groups.items())
    if o.bool("sortGroups", True) and by:
        items.sort(key=lambda kv: tuple(x.casefold() for x in kv[0]))
    out = []
    for key, rows in items:
        row = list(key)
        for ci, fn, _ in specs:
            row.append(str(len(rows)) if ci is None else dc.aggregate(fn, [r[ci] for r in rows]))
        out.append(row)
    header = dc.unique_headers([t.header[i] for i in by] + [s[2] for s in specs])
    return dc.csv_result(t.name, header, out, True, o, limits, t.delim, "grouped", {"groups": len(out), "rowsBefore": len(t.rows)})
