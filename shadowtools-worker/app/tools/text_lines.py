"""Text Tools - group 2: line operations, lists and tables (8 tools)."""
from __future__ import annotations

import csv
import io
import random
import re

from ..errors import ToolError
from ..options import Opts
from .text_common import (MAX_INPUT_CHARS, R, Budget, check_regex_subject, choice, compile_user_regex, devtool, graphemes, norm_nl, raise_too_slow,
                          split_lines, text_in)


# ----------------------------------------------------------------------------------------------------------------- reverse text
@devtool
def reverse_text(o: Opts) -> R:
    s = norm_nl(text_in(o))
    mode = choice(o, "mode", ("characters", "words", "lines", "letters-in-words"), "characters")
    if mode == "characters":
        result = "".join(reversed(graphemes(s)))
    elif mode == "words":
        result = "\n".join(" ".join(reversed(ln.split())) for ln in s.split("\n"))
    elif mode == "lines":
        result = "\n".join(reversed(split_lines(s)))
    else:
        result = re.sub(r"\S+", lambda m: "".join(reversed(graphemes(m.group()))), s)
    return R(result, "result.txt", {"mode": mode})


# ----------------------------------------------------------------------------------------------------------------- shuffle lines
@devtool
def shuffle_lines(o: Opts) -> R:
    lines = split_lines(text_in(o))
    if o.bool("removeEmpty", False):
        lines = [ln for ln in lines if ln.strip()]
    seed = o.str("seed", None, max_len=200)
    rng = random.Random(seed) if seed else random.SystemRandom()      # SystemRandom = os.urandom (same source as `secrets`)
    head: list[str] = []
    if o.bool("keepFirst", False) and lines:
        head, lines = lines[:1], lines[1:]
    rng.shuffle(lines)
    return R("\n".join(head + lines), "result.txt", {"lines": len(lines) + len(head), "seeded": bool(seed)})


# ----------------------------------------------------------------------------------------------------------------- add line numbers
_NUM_STYLES = {"dot": ". ", "paren": ") ", "colon": ": ", "tab": "\t", "space": " ", "dash": " - "}


@devtool
def add_line_numbers(o: Opts) -> R:
    lines = split_lines(text_in(o))
    start = o.int("start", 1, 0, 1_000_000_000)
    start = 1 if start is None else start
    step = o.int("step", 1, 1, 1000) or 1
    style = choice(o, "style", tuple(_NUM_STYLES) + ("custom",), "dot")
    sep = (o.str("custom", ". ", max_len=20) or ". ") if style == "custom" else _NUM_STYLES[style]
    pad = choice(o, "pad", ("none", "spaces", "zeros"), "none")
    skip_empty = o.bool("skipEmpty", False)
    numbered = sum(1 for ln in lines if not (skip_empty and not ln.strip()))
    last = start + max(numbered - 1, 0) * step
    width = len(str(last))
    out = []
    n = start
    for ln in lines:
        if skip_empty and not ln.strip():
            out.append(ln)
            continue
        label = str(n)
        if pad == "zeros":
            label = label.zfill(width)
        elif pad == "spaces":
            label = label.rjust(width)
        out.append(label + sep + ln)
        n += step
    return R("\n".join(out), "result.txt", {"numbered": numbered})


# ----------------------------------------------------------------------------------------------------------------- add prefix / suffix
@devtool
def add_prefix_suffix_lines(o: Opts) -> R:
    lines = split_lines(text_in(o))
    prefix = o.str("prefix", "", max_len=1000) or ""
    suffix = o.str("suffix", "", max_len=1000) or ""
    if not prefix and not suffix:
        raise ToolError("MISSING_OPTION", "Type a prefix, a suffix or both.")
    skip_empty = o.bool("skipEmpty", True)
    trim = o.bool("trim", False)
    out = []
    for ln in lines:
        if trim:
            ln = ln.strip()
        out.append(ln if skip_empty and not ln.strip() else prefix + ln + suffix)
    return R("\n".join(out), "result.txt", {"lines": len(out)})


# ----------------------------------------------------------------------------------------------------------------- filter lines
@devtool
def filter_lines(o: Opts) -> R:
    s = text_in(o)
    pattern = o.str("pattern", None, required=True, max_len=1001) or ""
    if len(pattern) > 1000:
        raise ToolError("PATTERN_TOO_LONG", "The text to look for is longer than 1,000 characters.")
    mode = choice(o, "mode", ("contains", "starts", "ends", "equals", "regex"), "contains")
    keep = choice(o, "action", ("keep", "remove"), "keep") == "keep"
    cs = o.bool("caseSensitive", False)
    lines = split_lines(s)
    if mode == "regex":
        check_regex_subject(s)
        import regex as rx
        comp = compile_user_regex(pattern, 0 if cs else rx.IGNORECASE)
        budget = Budget()
        try:
            hit = [comp.search(ln, timeout=budget.next_timeout()) is not None for ln in lines]
        except TimeoutError:
            raise_too_slow()
    else:
        p = pattern if cs else pattern.casefold()
        test = {"contains": lambda x: p in x, "starts": lambda x: x.startswith(p), "ends": lambda x: x.endswith(p), "equals": lambda x: x == p}[mode]
        hit = [test(ln if cs else ln.casefold()) for ln in lines]
    out = [ln for ln, h in zip(lines, hit) if h == keep]
    return R("\n".join(out), "result.txt", {"matched": sum(hit), "kept": len(out), "total": len(lines)})


# ----------------------------------------------------------------------------------------------------------------- extract column
_DELIMS = {"comma": ",", "semicolon": ";", "tab": "\t", "pipe": "|"}
_OUT_SEP = {"same": None, "comma": ",", "tab": "\t", "semicolon": ";", "pipe": "|", "space": " "}


def parse_columns(spec: str) -> list[int | str]:
    """'1,3-5,last' -> [0, 2, 3, 4, 'last']  (1-based in, 0-based out)."""
    out: list[int | str] = []
    for part in re.split(r"[,\s]+", spec.strip()):
        if not part:
            continue
        if part.lower() == "last":
            out.append("last")
            continue
        m = re.fullmatch(r"(\d{1,5})(?:-(\d{1,5}))?", part)
        if not m:
            raise ToolError("INVALID_OPTION", f"'{part}' is not a column number. Use numbers like 1, 3 or 2-4.")
        a = int(m.group(1))
        b = int(m.group(2) or a)
        if a < 1 or b < a or b - a > 1000:
            raise ToolError("INVALID_OPTION", f"'{part}' is not a valid column range.")
        out.extend(range(a - 1, b))
    if not out:
        raise ToolError("MISSING_OPTION", "Type the column number(s) to extract, for example 2 or 1,3.")
    if len(out) > 1000:
        raise ToolError("INVALID_OPTION", "Too many columns selected.")
    return out


@devtool
def extract_column_from_text(o: Opts) -> R:
    s = norm_nl(text_in(o))
    cols = parse_columns(o.str("columns", None, required=True, max_len=200) or "")
    delim = choice(o, "delimiter", ("comma", "semicolon", "tab", "pipe", "space", "whitespace", "custom"), "comma")
    if delim in _DELIMS:
        try:
            rows = list(csv.reader(io.StringIO(s), delimiter=_DELIMS[delim]))
        except csv.Error as e:
            raise ToolError("INVALID_INPUT", f"The text cannot be read as columns: {e}.") from None
    elif delim == "space":
        rows = [ln.split(" ") for ln in s.split("\n")]
    elif delim == "whitespace":
        rows = [ln.split() for ln in s.split("\n")]
    else:
        c = o.str("custom", None, required=True, max_len=50) or ""
        rows = [ln.split(c) for ln in s.split("\n")]
    if o.bool("skipHeader", False):
        rows = rows[1:]
    sep_name = choice(o, "outputSeparator", tuple(_OUT_SEP), "same")
    out_sep = _OUT_SEP[sep_name] if sep_name != "same" else (_DELIMS.get(delim) or (" " if delim in ("space", "whitespace") else None))
    buf = io.StringIO()
    out_lines = []
    for row in rows:
        if not row:
            out_lines.append("")
            continue
        picked = []
        for c in cols:
            idx = len(row) - 1 if c == "last" else c
            picked.append(row[idx] if 0 <= idx < len(row) else "")
        if len(picked) == 1:
            out_lines.append(picked[0])
        elif out_sep and len(out_sep) == 1 and out_sep not in " ":
            buf.seek(0)
            buf.truncate()
            csv.writer(buf, delimiter=out_sep, lineterminator="").writerow(picked)
            out_lines.append(buf.getvalue())
        else:
            out_lines.append((out_sep or ", ").join(picked))
    return R("\n".join(out_lines), "result.txt", {"rows": len(rows), "columns": len(cols)})


# ----------------------------------------------------------------------------------------------------------------- join / split
_JOIN_DELIMS = {"comma": ",", "semicolon": ";", "space": " ", "tab": "\t", "pipe": "|", "newline": "\n"}
_QUOTES = {"none": "", "single": "'", "double": '"', "backtick": "`"}


@devtool
def join_split_text(o: Opts) -> R:
    s = norm_nl(text_in(o))
    action = choice(o, "action", ("join", "split"), "join")
    d = choice(o, "delimiter", tuple(_JOIN_DELIMS) + ("custom",), "comma")
    delim = (o.str("custom", None, required=True, max_len=50) or "") if d == "custom" else _JOIN_DELIMS[d]
    trim = o.bool("trim", True)
    skip_empty = o.bool("skipEmpty", True)
    if action == "join":
        items = s.split("\n")
        if trim:
            items = [i.strip() for i in items]
        if skip_empty:
            items = [i for i in items if i.strip()]
        q = _QUOTES[choice(o, "quote", tuple(_QUOTES), "none")]
        items = [q + i + q for i in items]
        glue = delim + (" " if o.bool("addSpace", False) and delim in (",", ";", "|") else "")
        result = glue.join(items)
    else:
        items = s.split(delim)
        if trim:
            items = [i.strip() for i in items]
        if skip_empty:
            items = [i for i in items if i.strip()]
        result = "\n".join(items)
    return R(result, "result.txt", {"items": len(items)})


# ----------------------------------------------------------------------------------------------------------------- compare lists
@devtool
def compare_lists(o: Opts) -> R:
    a_text = text_in(o, "input", label="List A")
    b_text = text_in(o, "listB", label="List B")
    if len(a_text) + len(b_text) > MAX_INPUT_CHARS:
        raise ToolError("INVALID_OPTION", "The two lists together are too long.", 413)
    trim = o.bool("trim", True)
    cs = o.bool("caseSensitive", False)
    skip_empty = o.bool("skipEmpty", True)
    mode = choice(o, "mode", ("summary", "only-a", "only-b", "common", "union", "different"), "summary")

    def prep(t: str) -> dict[str, str]:
        items: dict[str, str] = {}
        for ln in split_lines(t):
            v = ln.strip() if trim else ln
            if skip_empty and not v.strip():
                continue
            items.setdefault(v if cs else v.casefold(), v)
        return items

    a, b = prep(a_text), prep(b_text)
    only_a = [v for k, v in a.items() if k not in b]
    only_b = [v for k, v in b.items() if k not in a]
    common = [v for k, v in a.items() if k in b]
    union = list(a.values()) + only_b
    meta = {"onlyA": len(only_a), "onlyB": len(only_b), "common": len(common), "union": len(union)}
    if mode == "summary":
        def block(title: str, items: list[str]) -> str:
            return f"{title} ({len(items)}):\n" + ("\n".join(items) if items else "(none)")
        result = "\n\n".join([block("Only in list A", only_a), block("Only in list B", only_b), block("In both lists", common)])
    else:
        chosen = {"only-a": only_a, "only-b": only_b, "common": common, "union": union, "different": only_a + only_b}[mode]
        result = "\n".join(chosen)
    return R(result, "result.txt", meta)
