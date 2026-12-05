"""Data & CSV Tools - profiling, validation, comparison and privacy (4): csv-profiler-summary, validate-csv-structure, compare-csv-files, anonymize-csv-columns."""
from __future__ import annotations

import csv
import hashlib
import io
import re
import statistics
from collections import Counter

from ..errors import ToolError
from ..options import Opts
from . import data_common as dc
from . import file_common as fc
from . import file_tabular as ft


def _decode(data: bytes, o: Opts) -> tuple[str, str]:
    if fc.looks_binary(data):
        raise ToolError("BINARY_FILE", "This does not look like a text CSV file (it contains binary data).", 415)
    return fc.decode_text(data, ft.ENCODINGS[o.str("encoding", "auto", choices=tuple(ft.ENCODINGS)) or "auto"])


# ---------------------------------------------------------------------------------------------------------------- profiler
def csv_profiler_summary(files, extra, options, limits):
    dc.need_csv(files, limits)
    o = Opts(options)
    name, data = files[0]
    _, enc = _decode(data, o)
    t = dc.load_table(files, o, limits)
    top_n = o.int("topValues", 5, 0, 20) or 0
    cols = []
    for i, h in enumerate(t.header[:dc.MAX_COLS]):
        vals = [r[i] for r in t.rows]
        filled = [v for v in vals if v.strip() != ""]
        kind = dc.column_type(vals)
        counts = Counter(v.strip() for v in filled)
        prof: dict = {"name": h, "type": kind, "filled": len(filled), "empty": len(vals) - len(filled),
                      "emptyPercent": round(100 * (len(vals) - len(filled)) / len(vals), 1) if vals else 0,
                      "distinct": len(counts), "unique": bool(filled) and len(counts) == len(filled)}
        if filled:
            lens = [len(v) for v in filled]
            prof["length"] = {"min": min(lens), "max": max(lens), "avg": round(statistics.fmean(lens), 1)}
            if top_n:
                prof["topValues"] = [{"value": v[:80], "count": c} for v, c in counts.most_common(top_n)]
        if kind in ("integer", "number"):
            prof["numbers"] = dc.describe_numbers([n for n in (dc.to_num(v) for v in filled) if n is not None])
        elif kind == "date":
            ds = sorted(d for d in (dc.to_date(v) for v in filled) if d)
            prof["dates"] = {"earliest": ds[0].isoformat(sep=" "), "latest": ds[-1].isoformat(sep=" ")}
        if filled and (any(v != v.strip() for v in filled)):
            prof["hasPaddingSpaces"] = True
        cols.append(prof)
    dup = len(t.rows) - len({tuple(r) for r in t.rows})
    report = {"file": fc.ascii_name(name), "rows": len(t.rows), "columns": len(t.header), "delimiter": {",": "comma", ";": "semicolon", "\t": "tab", "|": "pipe"}.get(t.delim, t.delim),
              "encoding": enc, "hasHeader": t.has_header, "duplicateRows": dup, "emptyCells": sum(c["empty"] for c in cols), "columnProfiles": cols}
    return fc.json_result(report, f"{fc.ascii_stem(name, 'data')}-profile.json", limits, {"rows": len(t.rows), "columns": len(t.header), "duplicateRows": dup})


# ---------------------------------------------------------------------------------------------------------------- validator
_TYPE_CHECK = {"integer": lambda v: re.fullmatch(r"[+-]?\d+", v) is not None, "number": lambda v: dc.to_num(v) is not None,
               "date": lambda v: dc.to_date(v) is not None, "boolean": lambda v: v.lower() in ("true", "false", "yes", "no", "y", "n", "0", "1"),
               "email": lambda v: re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", v) is not None, "text": lambda v: True}


def validate_csv_structure(files, extra, options, limits):
    dc.need_csv(files, limits)
    o = Opts(options)
    name, data = files[0]
    text, enc = _decode(data, o)
    d = ft.DELIMS.get(o.str("delimiter", "auto", choices=ft.DELIM_CHOICES) or "auto") or ft.detect_delimiter(text)
    max_issues = o.int("maxIssues", 100, 1, 1000) or 100
    expected = o.int("expectedColumns", 0, 0, dc.MAX_COLS) or 0
    required = [p.strip() for p in re.split(r"[,\n]", o.str("requiredColumns", "", max_len=2000) or "") if p.strip()][:200]
    type_rules = {}
    for item in [p for p in re.split(r"[,\n]", o.str("columnTypes", "", max_len=2000) or "") if ":" in p][:100]:
        col, kind = (s.strip() for s in item.split(":", 1))
        if kind.lower() not in _TYPE_CHECK:
            raise ToolError("INVALID_OPTION", f"Unknown type '{kind[:20]}'. Use: {', '.join(_TYPE_CHECK)}.", 422)
        type_rules[col] = kind.lower()
    issues: list[dict] = []
    counts: Counter = Counter()

    def add(line: int, kind: str, msg: str) -> None:
        counts[kind] += 1
        if len(issues) < max_issues:
            issues.append({"line": line, "type": kind, "message": msg})

    csv.field_size_limit(1_000_000)
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=d, strict=True)
    header: list[str] | None = None
    rule_cols: dict[int, str] = {}
    rows = blank = 0
    seen: set[tuple] = set()
    dup = 0
    padded = 0
    try:
        for row in reader:
            line = reader.line_num
            if not row:
                blank += 1
                add(line, "blank_line", "Blank line.")
                continue
            if header is None:
                header = row
                names = [h.strip() for h in header]
                for i, h in enumerate(names, 1):
                    if h == "":
                        add(line, "empty_header", f"Column {i} has no name.")
                for h, c in Counter(h.casefold() for h in names if h).items():
                    if c > 1:
                        add(line, "duplicate_header", f"The column name '{h[:40]}' appears {c} times.")
                for r in required:
                    if r.casefold() not in {h.casefold() for h in names}:
                        add(line, "missing_column", f"Required column '{r[:40]}' is missing.")
                for col, kind in type_rules.items():
                    try:
                        rule_cols[dc.col_index(col, names)] = kind
                    except ToolError:
                        add(line, "missing_column", f"Column '{col[:40]}' (type rule) was not found.")
                if expected and len(header) != expected:
                    add(line, "column_count", f"The header has {len(header)} columns but {expected} were expected.")
                continue
            rows += 1
            if len(row) != len(header):
                add(line, "ragged_row", f"This row has {len(row)} values but the header has {len(header)}.")
            if any(c != c.strip() for c in row):
                padded += 1
            for i, kind in rule_cols.items():
                v = row[i].strip() if i < len(row) else ""
                if v and not _TYPE_CHECK[kind](v):
                    add(line, "wrong_type", f"'{v[:30]}' in column '{header[i].strip()[:30]}' is not {kind}.")
            if o.bool("checkDuplicates", False):
                key = tuple(row)
                if key in seen:
                    dup += 1
                    add(line, "duplicate_row", "This row repeats an earlier row.")
                else:
                    seen.add(key)
            if rows > dc.MAX_ROWS:
                raise ToolError("TOO_MANY_ROWS", f"This file has more than {dc.MAX_ROWS:,} rows.", 413)
    except csv.Error as e:
        add(reader.line_num, "bad_quoting", f"The file could not be read past this point: {e}.")
    if header is None:
        raise ToolError("EMPTY_TABLE", "This file has no rows in it.", 422)
    eol = "CRLF" if "\r\n" in text[:100000] else ("LF" if "\n" in text[:100000] else "none")
    summary = {"rows": rows, "columns": len(header), "delimiter": {",": "comma", ";": "semicolon", "\t": "tab", "|": "pipe"}.get(d, d), "encoding": enc,
               "byteOrderMark": data.startswith((b"\xef\xbb\xbf", b"\xff\xfe", b"\xfe\xff")), "lineEndings": eol, "rowsWithPaddingSpaces": padded}
    report = {"file": fc.ascii_name(name), "valid": not counts, "issueCount": sum(counts.values()), "issuesByType": dict(counts), "summary": summary,
              "issues": issues, **({"issuesShown": len(issues)} if sum(counts.values()) > len(issues) else {})}
    return fc.json_result(report, f"{fc.ascii_stem(name, 'data')}-validation.json", limits, {"valid": not counts, "issues": sum(counts.values()), "rows": rows, "columns": len(header)})


# ---------------------------------------------------------------------------------------------------------------- compare
def compare_csv_files(files, extra, options, limits):
    dc.need_csv(files, limits, 2, 2, "CSV file")
    o = Opts(options)
    a, b = dc.load_table(files, o, limits, index=0), dc.load_table(files, o, limits, index=1)
    case, trim = o.bool("ignoreCase", False), o.bool("trimSpaces", True)
    cap = o.int("maxExamples", 200, 10, 1000) or 200
    common = [(i, j) for i, h in enumerate(a.header) for j, g in enumerate(b.header) if h.casefold() == g.casefold()]
    seen_a: set[int] = set()
    common = [(i, j) for i, j in common if not (i in seen_a or seen_a.add(i))]
    only_a = [h for i, h in enumerate(a.header) if i not in {c[0] for c in common}]
    only_b = [h for j, h in enumerate(b.header) if j not in {c[1] for c in common}]
    if not common:
        raise ToolError("NO_COMMON_COLUMNS", "The two files have no column names in common, so there is nothing to compare.", 422)

    def norm(v: str) -> str:
        v = v.strip() if trim else v
        return v if not case else v.casefold()

    ra = [tuple(norm(r[i]) for i, _ in common) for r in a.rows]
    rb = [tuple(norm(r[j]) for _, j in common) for r in b.rows]
    names = [a.header[i] for i, _ in common]
    key_spec = o.str("key", "", max_len=2000)
    report: dict = {"fileA": fc.ascii_name(a.name), "fileB": fc.ascii_name(b.name), "rowsA": len(a.rows), "rowsB": len(b.rows), "columnsCompared": names,
                    "columnsOnlyInA": only_a, "columnsOnlyInB": only_b}
    if key_spec:
        kcols = dc.resolve_cols(key_spec, a.header, required=True)
        kpos = []
        for k in kcols:
            m = next((n for n, (i, _) in enumerate(common) if i == k), None)
            if m is None:
                raise ToolError("COLUMN_NOT_FOUND", f"The key column '{a.header[k][:40]}' must exist in both files.", 422)
            kpos.append(m)

        def index(rows):
            idx: dict[tuple, tuple] = {}
            dups = 0
            for r in rows:
                k = tuple(r[p] for p in kpos)
                if k in idx:
                    dups += 1
                else:
                    idx[k] = r
            return idx, dups
        ia, da = index(ra)
        ib, db = index(rb)
        added = [k for k in ib if k not in ia]
        removed = [k for k in ia if k not in ib]
        changed = []
        same = 0
        for k, r in ia.items():
            if k in ib:
                diff = [{"column": names[n], "from": r[n][:100], "to": ib[k][n][:100]} for n in range(len(names)) if r[n] != ib[k][n]]
                if diff:
                    changed.append({"key": list(k), "changes": diff})
                else:
                    same += 1
        report.update({"mode": "by key", "key": [a.header[k] for k in kcols], "identicalRows": same, "addedCount": len(added), "removedCount": len(removed), "changedCount": len(changed),
                       "duplicateKeysInA": da, "duplicateKeysInB": db, "added": [list(k) for k in added[:cap]], "removed": [list(k) for k in removed[:cap]], "changed": changed[:cap]})
        meta = {"added": len(added), "removed": len(removed), "changed": len(changed), "identical": not (added or removed or changed or only_a or only_b)}
    else:
        ca, cb = Counter(ra), Counter(rb)
        removed = list((ca - cb).elements())
        added = list((cb - ca).elements())
        report.update({"mode": "whole rows", "identicalRows": sum((ca & cb).values()), "addedCount": len(added), "removedCount": len(removed),
                       "added": [list(r) for r in added[:cap]], "removed": [list(r) for r in removed[:cap]]})
        meta = {"added": len(added), "removed": len(removed), "identical": not (added or removed or only_a or only_b)}
    report["identical"] = meta["identical"]
    return fc.json_result(report, "csv-comparison.json", limits, meta)


# ---------------------------------------------------------------------------------------------------------------- anonymize
def _mask(v: str, keep_start: int, keep_end: int, ch: str) -> str:
    if len(v) <= keep_start + keep_end:
        return ch * len(v)
    return v[:keep_start] + ch * (len(v) - keep_start - keep_end) + (v[-keep_end:] if keep_end else "")


def anonymize_csv_columns(files, extra, options, limits):
    dc.need_csv(files, limits)
    o = Opts(options)
    t = dc.load_table(files, o, limits)
    cols = dc.resolve_cols(o.str("columns", "", max_len=2000), t.header, required=True, label="columns to anonymize")
    method = o.str("method", "hash", choices=("hash", "mask", "maskEmail", "redact", "pseudonym", "remove"))
    salt = o.str("salt", "", max_len=200) or ""
    hlen = o.int("hashLength", 12, 6, 64) or 12
    ks, ke = o.int("keepStart", 1, 0, 10) or 0, o.int("keepEnd", 0, 0, 10) or 0
    ch = (o.str("maskChar", "*", max_len=1) or "*")[:1]
    prefix = o.str("prefix", "ID-", max_len=20) or "ID-"
    label = o.str("redactText", "[REDACTED]", max_len=40) or "[REDACTED]"
    header = list(t.header)
    rows = [list(r) for r in t.rows]
    changed = 0
    pseudo: dict[str, str] = {}
    if method == "remove":
        gone = set(cols)
        keep = [i for i in range(len(header)) if i not in gone]
        if not keep:
            raise ToolError("EMPTY_TABLE", "That would remove every column.", 422)
        return dc.csv_result_t(t, [[r[i] for i in keep] for r in rows], o, limits, "anonymized", {"columnsAnonymized": len(cols), "method": method}, header=[header[i] for i in keep])
    for r in rows:
        for ci in cols:
            v = r[ci]
            if v.strip() == "":
                continue
            if method == "hash":
                n = hashlib.sha256((salt + v.strip()).encode("utf-8")).hexdigest()[:hlen]
            elif method == "mask":
                n = _mask(v, ks, ke, ch)
            elif method == "maskEmail":
                local, at, domain = v.partition("@")
                n = (_mask(local, min(ks or 1, 3), 0, ch) + at + domain) if at else _mask(v, ks, ke, ch)
            elif method == "redact":
                n = label
            else:
                n = pseudo.setdefault(f"{ci}\x00{v.strip().casefold()}", f"{prefix}{len(pseudo) + 1:04d}")
            r[ci] = n
            changed += 1
    meta = {"columnsAnonymized": len(cols), "cellsChanged": changed, "method": method}
    if method == "hash" and not salt:
        meta["note"] = "No salt was set. Short or guessable values (such as phone numbers) can be recovered by trying every possibility. Add a secret salt for stronger protection."
    return dc.csv_result_t(t, rows, o, limits, "anonymized", meta)
