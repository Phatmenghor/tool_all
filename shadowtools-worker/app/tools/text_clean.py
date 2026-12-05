"""Text Tools - group 1: clean, format and whitespace (8 tools)."""
from __future__ import annotations

import re
import textwrap
import unicodedata

from ..errors import ToolError
from ..options import Opts
from .text_common import (MAX_REGEX_SUBJECT, MAX_RESULT_CHARS, R, Budget, check_regex_subject, choice, compile_user_regex, devtool, norm_nl,
                          raise_too_slow, split_lines, text_in)

# every kind of "odd" space: no-break, ogham, en/em/thin/hair..., narrow no-break, medium math, ideographic
_SPECIAL_SPACES = re.compile("[   -   　]")


# ----------------------------------------------------------------------------------------------------------------- remove extra spaces
@devtool
def remove_extra_spaces(o: Opts) -> R:
    s = text_in(o)
    trim = o.bool("trimLines", True)
    keep_indent = o.bool("keepIndent", False)
    if o.bool("fixSpecial", True):
        s = _SPECIAL_SPACES.sub(" ", s)
    out = []
    for line in split_lines(s):
        indent = ""
        if keep_indent:
            body = line.lstrip(" \t")
            indent = line[: len(line) - len(body)]
            line = body
        line = re.sub(r"[ \t]+", " ", line)
        if trim:
            line = line.strip(" ")
        out.append(indent + line)
    result = "\n".join(out)
    return R(result, "result.txt", {"charsRemoved": len(s) - len(result)})


# ----------------------------------------------------------------------------------------------------------------- remove line breaks
@devtool
def remove_line_breaks(o: Opts) -> R:
    s = norm_nl(text_in(o))
    kind = choice(o, "replaceWith", ("space", "nothing", "comma", "custom"), "space")
    rep = {"space": " ", "nothing": "", "comma": ", "}.get(kind)
    if rep is None:
        rep = o.str("custom", "", max_len=100) or ""
    trim = o.bool("trim", True)

    def one(block: str) -> str:
        parts = [p.strip() if trim else p for p in block.split("\n")]
        return rep.join(p for p in parts if p.strip())

    if o.bool("keepParagraphs", False):
        blocks = [one(b) for b in re.split(r"\n[ \t]*\n+", s)]
        result = "\n\n".join(b for b in blocks if b)
    else:
        result = one(s)
    return R(result, "result.txt", {"lineBreaksRemoved": s.count("\n") - result.count("\n")})


# ----------------------------------------------------------------------------------------------------------------- add line breaks
@devtool
def add_line_breaks(o: Opts) -> R:
    s = norm_nl(text_in(o))
    mode = choice(o, "mode", ("width", "sentence", "words", "delimiter"), "width")
    if mode == "width":
        width = o.int("width", 80, 10, 500) or 80
        out = []
        for line in s.split("\n"):
            out.extend(textwrap.wrap(line, width=width, break_long_words=True, break_on_hyphens=False, drop_whitespace=True) or [""])
        result = "\n".join(out)
    elif mode == "sentence":
        # Latin sentence ends need a following space; the Khmer full stops (U+17D4, U+17D5) end a sentence on their own
        result = re.sub(r"([.!?…]+[\"'”’)\]]*)[ \t]+", r"\1\n", s)
        result = re.sub(r"([។៕]+)[ \t]*(?=[^\s])", r"\1\n", result)
    elif mode == "words":
        n = o.int("words", 10, 1, 200) or 10
        out = []
        for line in s.split("\n"):
            w = line.split()
            out.extend(" ".join(w[i:i + n]) for i in range(0, len(w), n)) if w else out.append("")
        result = "\n".join(out)
    else:
        delim = o.str("delimiter", None, required=True, max_len=100) or ""
        keep = o.bool("keepDelimiter", True)
        result = s.replace(delim, (delim if keep else "") + "\n")
        result = "\n".join(ln.lstrip(" \t") for ln in result.split("\n"))
    return R(result, "result.txt", {"lines": result.count("\n") + 1})


# ----------------------------------------------------------------------------------------------------------------- remove empty lines
@devtool
def remove_empty_lines(o: Opts) -> R:
    lines = split_lines(text_in(o))
    ws = o.bool("whitespaceOnly", True)
    mode = choice(o, "mode", ("all", "collapse"), "all")

    def empty(ln: str) -> bool:
        return not ln.strip() if ws else ln == ""

    out: list[str] = []
    if mode == "all":
        out = [ln for ln in lines if not empty(ln)]
    else:
        prev_empty = True if o.bool("trimEnds", True) else False
        for ln in lines:
            if empty(ln):
                if prev_empty:
                    continue
                prev_empty = True
                out.append("" if ws else ln)
            else:
                prev_empty = False
                out.append(ln)
        if o.bool("trimEnds", True):
            while out and empty(out[-1]):
                out.pop()
    return R("\n".join(out), "result.txt", {"linesRemoved": len(lines) - len(out)})


# ----------------------------------------------------------------------------------------------------------------- strip punctuation & symbols
@devtool
def strip_punctuation_symbols(o: Opts) -> R:
    s = text_in(o)
    what = choice(o, "remove", ("both", "punctuation", "symbols"), "both")
    keep = set(o.str("keep", "", max_len=200) or "")
    cats = {"both": "PS", "punctuation": "P", "symbols": "S"}[what]
    rep = " " if choice(o, "replaceWith", ("nothing", "space"), "nothing") == "space" else ""
    out: list[str] = []
    removed = 0
    for ch in s:
        if ch not in keep and unicodedata.category(ch)[0] in cats:
            removed += 1
            out.append(rep)
        else:
            out.append(ch)
    result = "".join(out)
    if rep:
        result = "\n".join(re.sub(r"[ \t]{2,}", " ", ln).strip(" ") for ln in norm_nl(result).split("\n"))
    return R(result, "result.txt", {"removed": removed})


# ----------------------------------------------------------------------------------------------------------------- normalize unicode text
_INVISIBLE_SAFE = re.compile("[﻿⁠­‎‏‪-‮⁦-⁩]")
_INVISIBLE_ALL = re.compile("[﻿⁠­​‌‍‎‏‪-‮⁦-⁩]")
_SIMPLIFY = {
    "‘": "'", "’": "'", "‚": "'", "‛": "'", "′": "'",
    "“": '"', "”": '"', "„": '"', "‟": '"', "″": '"',
    "–": "-", "—": "-", "−": "-", "‐": "-", "‑": "-", "‒": "-", "―": "-",
    "…": "...",
}
_SIMPLIFY_TABLE = {ord(k): v for k, v in _SIMPLIFY.items()}


@devtool
def normalize_unicode_text(o: Opts) -> R:
    s = text_in(o)
    original = s
    form = choice(o, "form", ("NFC", "NFD", "NFKC", "NFKD"), "NFC")
    inv = choice(o, "invisible", ("safe", "none", "all"), "safe")
    if inv == "safe":
        s = _INVISIBLE_SAFE.sub("", s)
    elif inv == "all":
        s = _INVISIBLE_ALL.sub("", s)
    if o.bool("fixSpaces", True):
        s = _SPECIAL_SPACES.sub(" ", s)
    if o.bool("simplifyPunctuation", False):
        s = s.translate(_SIMPLIFY_TABLE)
    s = unicodedata.normalize(form, s)
    if o.bool("stripAccents", False):
        # only the Latin "Combining Diacritical Marks" block: Khmer / Thai / Indic vowel signs and marks are never touched
        s = unicodedata.normalize("NFD", s)
        s = re.sub("[̀-ͯ]", "", s)
        s = unicodedata.normalize(form if form in ("NFC", "NFKC") else "NFC", s)
    return R(s, "result.txt", {"charsBefore": len(original), "charsAfter": len(s), "changed": s != original})


# ----------------------------------------------------------------------------------------------------------------- find and replace
@devtool
def find_and_replace_text(o: Opts) -> R:
    s = text_in(o)
    find = o.str("find", None, required=True, max_len=1001) or ""
    if len(find) > 1000:
        raise ToolError("PATTERN_TOO_LONG", "The text to find is longer than 1,000 characters.")
    repl = o.str("replace", "", max_len=5000) or ""
    mode = choice(o, "mode", ("plain", "word", "regex"), "plain")
    flags = 0 if o.bool("caseSensitive", True) else re.IGNORECASE
    limit = o.int("maxReplacements", 0, 0, 1_000_000) or 0
    if mode == "regex":
        check_regex_subject(s)
        import regex as rx
        comp = compile_user_regex(find, (rx.IGNORECASE if flags else 0) | (rx.MULTILINE if o.bool("multiline", True) else 0))
        budget = Budget()
        it = comp.finditer(s, timeout=budget.next_timeout())

        def piece(m):
            try:
                return m.expand(repl)
            except (rx.error, IndexError):
                raise ToolError("INVALID_REPLACEMENT", "The replacement refers to a group that does not exist (use \\1 or \\g<name>).") from None
    else:
        pat = re.escape(find)
        if mode == "word":
            pat = r"(?<!\w)" + pat + r"(?!\w)"
        it = re.compile(pat, flags).finditer(s)

        def piece(m):
            return repl

    out: list[str] = []
    pos = 0
    size = 0
    count = 0
    try:
        for m in it:
            if m.end() == m.start():       # an empty match (regex such as x*) never replaces anything
                continue
            out.append(s[pos:m.start()])
            p = piece(m)
            out.append(p)
            size += (m.start() - pos) + len(p)
            if size > MAX_RESULT_CHARS:
                raise ToolError("RESULT_TOO_LARGE", "The result would be too large. Use a shorter replacement or fewer matches.", 413)
            pos = m.end()
            count += 1
            if limit and count >= limit:
                break
    except TimeoutError:
        raise_too_slow()
    out.append(s[pos:])
    return R("".join(out), "result.txt", {"replacements": count})


# ----------------------------------------------------------------------------------------------------------------- indent / unindent
@devtool
def indent_unindent_text(o: Opts) -> R:
    lines = split_lines(text_in(o))
    action = choice(o, "action", ("indent", "unindent"), "indent")
    size = o.int("size", 4, 1, 16) or 4
    style = choice(o, "style", ("spaces", "tabs"), "spaces")
    skip_empty = o.bool("skipEmpty", True)
    pad = (" " * size) if style == "spaces" else ("\t" * size)
    out: list[str] = []
    changed = 0
    for ln in lines:
        if action == "indent":
            if skip_empty and not ln.strip():
                out.append(ln)
            else:
                out.append(pad + ln)
                changed += 1
        else:
            cols = 0
            i = 0
            while i < len(ln) and cols < size and ln[i] in " \t":
                if ln[i] == "\t":
                    i += 1
                    break                      # one tab is always one level
                cols += 1
                i += 1
            out.append(ln[i:])
            changed += 1 if i else 0
    return R("\n".join(out), "result.txt", {"linesChanged": changed})
