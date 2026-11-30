"""Page expressions: '1-3,5,8-' (open end), '-4' (first 4), '4-1' (reverse). 1-based in, 0-based out."""
from __future__ import annotations

import re

from .errors import ToolError

_TOKEN = re.compile(r"^\s*(\d*)\s*(-)?\s*(\d*)\s*$")


def parse_pages(expr: str | None, total: int, *, allow_reverse: bool = False, allow_duplicates: bool = False, default_all: bool = True) -> list[int]:
    if expr is None or not str(expr).strip():
        if default_all:
            return list(range(total))
        raise ToolError("INVALID_PAGES", "Enter the pages to use, for example 1-3,5.")
    out: list[int] = []
    for part in str(expr).split(","):
        m = _TOKEN.match(part)
        if not part.strip() or not m or (not m.group(1) and not m.group(3)):
            raise ToolError("INVALID_PAGES", f"Could not understand '{part.strip()}'. Use numbers and ranges like 1-3,5,8-.")
        a, dash, b = m.groups()
        if not dash:
            start = end = int(a)
        else:
            start = int(a) if a else 1
            end = int(b) if b else total
        for v in (start, end):
            if v < 1 or v > total:
                raise ToolError("PAGE_OUT_OF_RANGE", f"Page {v} is outside the document (1-{total}).")
        if start > end:
            if not allow_reverse:
                raise ToolError("INVALID_PAGES", f"Range {start}-{end} runs backwards.")
            out.extend(range(start - 1, end - 2, -1))
        else:
            out.extend(range(start - 1, end))
    if not allow_duplicates:
        seen, uniq = set(), []
        for p in out:
            if p not in seen:
                seen.add(p)
                uniq.append(p)
        out = uniq
    return out


def parse_ranges(expr: str, total: int) -> list[list[int]]:
    """Comma separated ranges -> one group per range (used by Split)."""
    if not expr or not expr.strip():
        raise ToolError("INVALID_PAGES", "Enter at least one range, for example 1-3,4-6.")
    return [parse_pages(part, total) for part in expr.split(",")]
