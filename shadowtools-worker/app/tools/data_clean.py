"""Data & CSV Tools - cleaning and preparation (7): clean-csv-data, deduplicate-csv-rows, fill-missing-csv-values, filter-csv-rows, sort-csv-rows,
select-reorder-csv-columns, split-csv-file."""
from __future__ import annotations

import re
import statistics
import time
from collections import Counter

from ..errors import ToolError
from ..options import Opts
from . import data_common as dc
from . import file_common as fc
from . import text_common as tcm


def _load(files, options, limits) -> tuple[Opts, dc.Table]:
    dc.need_csv(files, limits)
    o = Opts(options)
    return o, dc.load_table(files, o, limits)


def _tokens(spec: str | None) -> set[str]:
    return {p.strip().casefold() for p in re.split(r"[,\n]", spec or "") if p.strip()}


# ---------------------------------------------------------------------------------------------------------------- clean
def clean_csv_data(files, extra, options, limits):
    o, t = _load(files, options, limits)
    trim, collapse, invisible = o.bool("trim", True), o.bool("collapse", True), o.bool("removeInvisible", True)
    drop_rows, drop_cols = o.bool("removeEmptyRows", True), o.bool("removeEmptyColumns", False)
    nulls = _tokens(o.str("nullTokens", "", max_len=500))
    changed = 0
    rows = []
    for r in t.rows:
        nr = []
        for c in r:
            n = dc.clean_cell(c, trim=trim, collapse=collapse, invisible=invisible)
            if n.casefold() in nulls and n != "":
                n = ""
            if n != c:
                changed += 1
            nr.append(n)
        rows.append(nr)
    removed_rows = 0
    if drop_rows:
        kept = [r for r in rows if any(c != "" for c in r)]
        removed_rows, rows = len(rows) - len(kept), kept
    header = t.header
    removed_cols = 0
    if drop_cols and rows:
        keep = [i for i in range(len(header)) if any(r[i] != "" for r in rows)]
        removed_cols = len(header) - len(keep)
        header, rows = [header[i] for i in keep], [[r[i] for i in keep] for r in rows]
    return dc.csv_result(t.name, header, rows, t.has_header, o, limits, t.delim, "clean",
                         {"cellsChanged": changed, "rowsRemoved": removed_rows, "columnsRemoved": removed_cols, **({"rowsPadded": t.padded} if t.padded else {})})


# ---------------------------------------------------------------------------------------------------------------- dedupe
def deduplicate_csv_rows(files, extra, options, limits):
    o, t = _load(files, options, limits)
    cols = dc.resolve_cols(o.str("columns", "", max_len=2000), t.header, label="columns") or list(range(len(t.header)))
    case, trim = o.bool("caseSensitive", False), o.bool("trimSpaces", True)
    keep = o.str("keep", "first", choices=("first", "last"))

    def key(r):
        out = []
        for i in cols:
            v = r[i]
            if trim:
                v = v.strip()
            if not case:
                v = v.casefold()
            out.append(v)
        return tuple(out)

    seq = list(enumerate(t.rows))
    seen, keep_idx = set(), set()
    for idx, r in (seq if keep == "first" else reversed(seq)):
        k = key(r)
        if k in seen:
            continue
        seen.add(k)
        keep_idx.add(idx)
    rows = [r for idx, r in seq if idx in keep_idx]
    return dc.csv_result_t(t, rows, o, limits, "unique", {"rowsRemoved": len(t.rows) - len(rows), "rowsBefore": len(t.rows)})


# ---------------------------------------------------------------------------------------------------------------- fill missing
def fill_missing_csv_values(files, extra, options, limits):
    o, t = _load(files, options, limits)
    cols = dc.resolve_cols(o.str("columns", "", max_len=2000), t.header, label="columns") or list(range(len(t.header)))
    method = o.str("method", "value", choices=("value", "previous", "next", "mean", "median", "mode", "zero"))
    fill = o.str("fillValue", "", max_len=1000) or ""
    tokens = _tokens(o.str("missingTokens", "", max_len=500))
    if method == "value" and fill == "":
        raise ToolError("MISSING_OPTION", "Type the value to put in empty cells.")

    def missing(c: str) -> bool:
        s = c.strip()
        return s == "" or s.casefold() in tokens

    rows = [list(r) for r in t.rows]
    filled = 0
    skipped: list[str] = []
    for ci in cols:
        col = [r[ci] for r in rows]
        gaps = [i for i, c in enumerate(col) if missing(c)]
        if not gaps:
            continue
        if method in ("mean", "median"):
            nums = [n for n in (dc.to_num(c) for c in col if not missing(c)) if n is not None]
            if not nums:
                skipped.append(t.header[ci])
                continue
            val = dc.fmt_num(statistics.fmean(nums) if method == "mean" else statistics.median(nums))
            for i in gaps:
                rows[i][ci] = val
                filled += 1
        elif method == "mode":
            present = [c.strip() for c in col if not missing(c)]
            if not present:
                skipped.append(t.header[ci])
                continue
            val = Counter(present).most_common(1)[0][0]
            for i in gaps:
                rows[i][ci] = val
                filled += 1
        elif method in ("previous", "next"):
            order = range(len(rows)) if method == "previous" else range(len(rows) - 1, -1, -1)
            last = None
            for i in order:
                if missing(rows[i][ci]):
                    if last is not None:
                        rows[i][ci] = last
                        filled += 1
                else:
                    last = rows[i][ci]
        else:
            val = "0" if method == "zero" else fill
            for i in gaps:
                rows[i][ci] = val
                filled += 1
    return dc.csv_result_t(t, rows, o, limits, "filled", {"cellsFilled": filled, **({"skipped": ", ".join(skipped[:10])} if skipped else {})})


# ---------------------------------------------------------------------------------------------------------------- filter
OPERATORS = ("equals", "notEquals", "contains", "notContains", "startsWith", "endsWith", "regex", "empty", "notEmpty", "gt", "gte", "lt", "lte", "between")


def _condition(o: Opts, header: list[str], suffix: str, budget):
    col_spec = o.str("column" + suffix, "", max_len=200)
    if not col_spec:
        return None
    ci = dc.resolve_one(col_spec, header)
    op = o.str("operator" + suffix, "equals", choices=OPERATORS)
    value = o.str("value" + suffix, "", max_len=4000) or ""
    to = o.str("valueTo" + suffix, "", max_len=1000) or ""
    case = o.bool("caseSensitive", False)
    if op in ("gt", "gte", "lt", "lte", "between"):
        num = dc.to_num(value)
        if num is None:
            raise ToolError("INVALID_OPTION", "Type a number in the value box for this comparison.", 422)
        num2 = dc.to_num(to) if op == "between" else None
        if op == "between" and num2 is None:
            raise ToolError("INVALID_OPTION", "Type the upper number in 'and up to'.", 422)
        lo, hi = (min(num, num2), max(num, num2)) if op == "between" else (num, num2)

        def test(c):
            n = dc.to_num(c)
            if n is None:
                return False
            return {"gt": n > num, "gte": n >= num, "lt": n < num, "lte": n <= num, "between": lo <= n <= hi if op == "between" else False}[op]
    elif op == "regex":
        if value == "":
            raise ToolError("MISSING_OPTION", "Type the pattern to look for.")
        comp = tcm.compile_user_regex(value, 0 if case else tcm.rx.IGNORECASE)

        def test(c):
            try:
                return comp.search(c[:20000], timeout=budget.next_timeout()) is not None
            except TimeoutError:
                tcm.raise_too_slow()
    elif op in ("empty", "notEmpty"):
        def test(c):
            return (c.strip() == "") == (op == "empty")
    else:
        v = value if case else value.casefold()

        def test(c):
            s = c if case else c.casefold()
            return {"equals": s == v, "notEquals": s != v, "contains": v in s, "notContains": v not in s, "startsWith": s.startswith(v), "endsWith": s.endswith(v)}[op]
    return ci, test


def filter_csv_rows(files, extra, options, limits):
    o, t = _load(files, options, limits)
    budget = tcm.Budget(10.0)
    conds = [c for c in (_condition(o, t.header, "", budget), _condition(o, t.header, "2", budget)) if c]
    if not conds:
        raise ToolError("MISSING_OPTION", "Choose a column to filter on.")
    mode = o.str("match", "all", choices=("all", "any"))
    pick = (all if mode == "all" else any)
    keep_matches = o.str("action", "keep", choices=("keep", "remove")) == "keep"
    rows = [r for r in t.rows if pick(test(r[ci]) for ci, test in conds) == keep_matches]
    return dc.csv_result_t(t, rows, o, limits, "filtered", {"rowsKept": len(rows), "rowsBefore": len(t.rows)})


# ---------------------------------------------------------------------------------------------------------------- sort
def _sort_key(kind: str, case: bool):
    if kind == "number":
        return lambda c: dc.to_num(c)
    if kind == "date":
        return lambda c: dc.to_date(c)
    return lambda c: (c.strip() if case else c.strip().casefold()) or None


def _auto_kind(values: list[str]) -> str:
    kind = dc.column_type(values)
    return {"integer": "number", "number": "number", "date": "date"}.get(kind, "text")


def sort_csv_rows(files, extra, options, limits):
    o, t = _load(files, options, limits)
    case = o.bool("caseSensitive", False)
    specs = []
    for suffix in ("", "2"):
        spec = o.str("column" + suffix, "", max_len=200)
        if not spec:
            continue
        ci = dc.resolve_one(spec, t.header)
        want = o.str("type" + suffix, "auto", choices=("auto", "text", "number", "date"))
        kind = _auto_kind([r[ci] for r in t.rows]) if want == "auto" else want
        specs.append((ci, kind, o.str("order" + suffix, "asc", choices=("asc", "desc")) == "desc"))
    if not specs:
        raise ToolError("MISSING_OPTION", "Choose a column to sort by.")
    rows = list(t.rows)
    for ci, kind, desc in reversed(specs):          # stable sorts, least important key first
        key = _sort_key(kind, case)
        present = [(key(r[ci]), r) for r in rows]
        have = [p for p in present if p[0] is not None]
        gone = [p[1] for p in present if p[0] is None]   # empty / unreadable values always go last
        have.sort(key=lambda p: p[0], reverse=desc)
        rows = [p[1] for p in have] + gone
    return dc.csv_result_t(t, rows, o, limits, "sorted", {"sortedBy": ", ".join(t.header[s[0]] for s in specs)})


# ---------------------------------------------------------------------------------------------------------------- select / reorder
def select_reorder_csv_columns(files, extra, options, limits):
    o, t = _load(files, options, limits)
    picked = dc.resolve_cols(o.str("columns", "", max_len=4000), t.header, required=True, label="columns")
    mode = o.str("mode", "keep", choices=("keep", "remove"))
    if mode == "remove":
        gone = set(picked)
        order = [i for i in range(len(t.header)) if i not in gone]
    else:
        order = []
        for i in picked:
            if i not in order:
                order.append(i)
        if o.bool("appendRest", False):
            order += [i for i in range(len(t.header)) if i not in order]
    if not order:
        raise ToolError("EMPTY_TABLE", "That would remove every column.", 422)
    header = [t.header[i] for i in order]
    for pair in [p for p in re.split(r"[,\n]", o.str("rename", "", max_len=2000) or "") if "=" in p][:200]:
        old, new = (s.strip() for s in pair.split("=", 1))
        if new:
            header[dc.col_index(old, header)] = new
    rows = [[r[i] for i in order] for r in t.rows]
    return dc.csv_result_t(t, rows, o, limits, "columns", {"columnsKept": len(order), "columnsBefore": len(t.header)}, header=dc.unique_headers(header))


# ---------------------------------------------------------------------------------------------------------------- split
def split_csv_file(files, extra, options, limits):
    o, t = _load(files, options, limits)
    mode = o.str("mode", "rows", choices=("rows", "parts", "column"))
    repeat = o.bool("repeatHeader", True)
    groups: list[tuple[str, list[list[str]]]] = []
    if mode == "rows":
        n = o.int("rowsPerFile", 1000, 1, 1_000_000)
        groups = [(f"part-{k + 1:03d}", t.rows[i:i + n]) for k, i in enumerate(range(0, len(t.rows), n))]
    elif mode == "parts":
        n = o.int("parts", 4, 2, dc.MAX_PARTS)
        size, extra_rows = divmod(len(t.rows), n)
        i = 0
        for k in range(n):
            take = size + (1 if k < extra_rows else 0)
            if take:
                groups.append((f"part-{k + 1:03d}", t.rows[i:i + take]))
            i += take
    else:
        ci = dc.resolve_one(o.str("column", "", max_len=200), t.header)
        buckets: dict[str, list[list[str]]] = {}
        for r in t.rows:
            buckets.setdefault(r[ci].strip() or "(empty)", []).append(r)
            if len(buckets) > dc.MAX_PARTS:
                raise ToolError("TOO_MANY_PARTS", f"That column has more than {dc.MAX_PARTS} different values, so it would make too many files.", 413)
        groups = list(buckets.items())
    if len(groups) > dc.MAX_PARTS:
        raise ToolError("TOO_MANY_PARTS", f"This would make {len(groups)} files. The most allowed is {dc.MAX_PARTS}. Use more rows per file.", 413)
    if not groups:
        raise ToolError("EMPTY_TABLE", "There are no data rows to split.", 422)
    ext = ".tsv" if t.delim == "\t" else ".csv"
    used: set[str] = set()
    members = []
    for label, rows in groups:
        base = fc.ascii_stem(label, "part") if mode == "column" else label
        members.append(fc.Member(fc.unique_name(f"{base}{ext}", used), dc.csv_bytes(t.header if (repeat and t.has_header) else None, rows, o, t.delim)))
    meta = {"files": len(members), "rows": len(t.rows), "preview": [m.name for m in members[:20]]}
    return fc.result(fc.build_zip(members), f"{fc.ascii_stem(t.name, 'data')}-split.zip", "application/zip", meta, limits)
