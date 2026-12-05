"""Shared helpers for the Text Tools engines (text_clean / text_lines / text_extract / text_transform).

Rules every text engine follows (same as the Developer Tools):
* local and deterministic: no network, no AI, no shell, no eval/exec of user text; only the Python standard library
  (plus the `regex` module, which is used ONLY for user-supplied patterns because it supports a hard time limit);
* the text arrives as the `input` option and is bounded by MAX_INPUT_CHARS (1,000,000) / rejects null bytes (see dev_common.text_in);
* user-supplied regular expressions are never run without a time limit: pattern <= 1,000 characters, subject <= 200,000 characters,
  <= 50 capture groups, a per-call timeout and a total time budget;
* anything that can multiply the size of the text (repeater, replace) is size-checked BEFORE the result is built."""
from __future__ import annotations

import re
import time
import unicodedata
from typing import Iterable

import regex as rx

from ..errors import ToolError
from .dev_common import MAX_INPUT_CHARS, MAX_SMALL_CHARS, R, choice, devtool, dump_json, text_in  # noqa: F401  (re-exported for the text modules)

MAX_REGEX_PATTERN = 1000
MAX_REGEX_SUBJECT = 200_000
REGEX_TIMEOUT_S = 2.0
REGEX_BUDGET_S = 5.0
MAX_RESULT_CHARS = 4_000_000          # growth guard for tools that can make text longer (find & replace)
MAX_LIST_ITEMS = 100_000              # extractors stop collecting after this many matches

_NL = re.compile(r"\r\n|\r|\n")


# ----------------------------------------------------------------------------------------------------------------- lines
def norm_nl(s: str) -> str:
    return _NL.sub("\n", s)


def split_lines(s: str) -> list[str]:
    """Split on \\r\\n, \\r or \\n. One trailing line break does not create an extra empty line."""
    parts = _NL.split(s)
    if len(parts) > 1 and parts[-1] == "":
        parts.pop()
    return parts


# ----------------------------------------------------------------------------------------------------------------- characters
def graphemes(s: str) -> list[str]:
    """Split into user-perceived characters so that reversing text never detaches accents, Khmer vowel signs, subscript
    consonants (coeng U+17D2 + consonant), emoji modifiers, ZWJ sequences or flag pairs."""
    out: list[str] = []
    join_next = False
    for ch in s:
        cp = ord(ch)
        cat = unicodedata.category(ch)
        attach = bool(out) and (
            cat in ("Mn", "Me", "Mc") or ch in ("‍", "︎", "️") or join_next or 0x1F3FB <= cp <= 0x1F3FF
            or (0x1F1E6 <= cp <= 0x1F1FF and len(out[-1]) == 1 and 0x1F1E6 <= ord(out[-1]) <= 0x1F1FF)
        )
        if attach:
            out[-1] += ch
        else:
            out.append(ch)
        join_next = ch in ("‍", "្")
    return out


# ----------------------------------------------------------------------------------------------------------------- regex safety
class Budget:
    """Total wall-clock budget for a loop of regex calls (one call per line)."""

    def __init__(self, total: float = REGEX_BUDGET_S):
        self.end = time.monotonic() + total

    def next_timeout(self) -> float:
        left = self.end - time.monotonic()
        if left <= 0:
            raise_too_slow()
        return min(left, REGEX_TIMEOUT_S)


def raise_too_slow():
    raise ToolError("REGEX_TOO_SLOW", "This pattern takes too long on your text (it may cause catastrophic backtracking). Try a simpler pattern.", 422)


def compile_user_regex(pattern: str, flags: int = 0):
    if len(pattern) > MAX_REGEX_PATTERN:
        raise ToolError("PATTERN_TOO_LONG", f"The pattern is longer than {MAX_REGEX_PATTERN} characters.")
    try:
        comp = rx.compile(pattern, flags | rx.VERSION0)
    except rx.error as e:
        pos = getattr(e, "pos", None)
        raise ToolError("INVALID_REGEX", f"Invalid regular expression: {getattr(e, 'msg', str(e))}" + (f" (at position {pos})" if pos is not None else "") + ".") from None
    except (RecursionError, OverflowError, ValueError):
        raise ToolError("INVALID_REGEX", "This regular expression is too complex to compile.") from None
    if comp.groups > 50:
        raise ToolError("PATTERN_TOO_COMPLEX", "The pattern has more than 50 capture groups.")
    return comp


def check_regex_subject(s: str) -> None:
    if len(s) > MAX_REGEX_SUBJECT:
        raise ToolError("REGEX_INPUT_TOO_LONG", f"Regular-expression mode accepts up to {MAX_REGEX_SUBJECT:,} characters of text. Use plain text mode for longer text.", 413)


# ----------------------------------------------------------------------------------------------------------------- list results
def _clean_items(items: Iterable[str], unique: bool, sort: str) -> list[str]:
    out = list(dict.fromkeys(items)) if unique else list(items)
    if sort == "az":
        out.sort(key=lambda x: (x.casefold(), x))
    elif sort == "za":
        out.sort(key=lambda x: (x.casefold(), x), reverse=True)
    return out


def list_result(items: Iterable[str], *, unique: bool, sort: str, fmt: str, empty_message: str, meta: dict | None = None) -> R:
    """Shared output for the extractors: lines / comma separated / JSON array, with an honest message when nothing was found."""
    found = list(items)
    total = len(found)
    out = _clean_items(found, unique, sort)
    m = {"found": total, "listed": len(out)}
    if meta:
        m.update(meta)
    if not out:
        return R(empty_message, "result.txt", m)
    if fmt == "json":
        return R(dump_json(out, 2), "result.json", m)
    if fmt == "comma":
        return R(", ".join(out), "result.txt", m)
    return R("\n".join(out), "result.txt", m)
