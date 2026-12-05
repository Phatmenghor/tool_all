"""Shared helpers for the 22 Font & Typography Tools (font_preview, font_css, font_files, font_math).

Rules every font tool follows:
* local and deterministic: Python standard library, fontTools and Pillow only. No network (Google Fonts snippets are only TEXT, nothing is fetched), no AI, nothing is stored;
* an uploaded font is untrusted data: the extension must be .ttf, .otf or .woff AND the first bytes must look like that kind of font, so a renamed file fails with a clear
  message instead of an exception. WOFF2 needs the optional brotli library and is refused with a clear message. A font that fontTools cannot read is refused with INVALID_FONT;
* fonts are only ever PARSED: nothing in them is executed, installed or loaded by an operating system;
* output file names are ASCII-only (built from a sanitised stem plus a fixed extension).
Error codes (all HTTP 422 unless noted): INVALID_FONT, INVALID_FONT_NAME, INVALID_URL, INVALID_COLOR, INVALID_RANGE, INVALID_NUMBER, INVALID_OPTION, EMPTY_LIST, INVALID_SELECTION,
UNSUPPORTED_TYPE (415), WRONG_FILE_COUNT, FILE_TOO_LARGE (413)."""
from __future__ import annotations

import functools
import io
import re

from fontTools.ttLib import TTFont, TTLibError

from ..errors import ToolError
from ..options import Opts
from . import calc_common as cc
from . import file_common as fc
from .random_common import ival, fval, choice, flag, text, lines_in  # noqa: F401  (shared option readers)
from .color_common import parse_color, hex_of, contrast, luminance  # noqa: F401

FONT_EXTS = (".ttf", ".otf", ".woff")
MAX_FONT_BYTES = 20 * 1024 * 1024
MAX_GLYPHS = 70000
MAX_PIXELS = 4_000_000


def err(code: str, message: str, status: int = 422) -> ToolError:
    return ToolError(code, message, status)


def engine(fn):
    """Wrap `fn(o: Opts, limits)` as a worker tool that takes no files."""
    @functools.wraps(fn)
    def wrapper(files, extra, options, limits):
        cc.no_files(files)
        return fn(Opts(options), limits)
    return wrapper


def font_engine(fn):
    """Wrap `fn(name, data, o: Opts, limits)` as a worker tool that takes exactly one font file."""
    @functools.wraps(fn)
    def wrapper(files, extra, options, limits):
        fc.need_inputs(files, 1, 1, list(FONT_EXTS) + [".woff2", ".ttc", ".eot", ".otc"], limits, label="font file")
        name, data = files[0]
        check_signature(name, data)
        return fn(name, data, Opts(options), limits)
    return wrapper


def report(slug: str, data: dict, limits):
    return cc.report(slug, data, limits)


def text_file(content: str, filename: str, mime: str, limits, meta: dict | None = None):
    return fc.result(content.encode("utf-8"), filename, mime, meta or {}, limits)


# ---------------------------------------------------------------------------------------------------------------------------- font files
SIGNATURES = {b"\x00\x01\x00\x00": "ttf", b"true": "ttf", b"OTTO": "otf", b"wOFF": "woff", b"wOF2": "woff2", b"ttcf": "ttc"}


def check_signature(name: str, data: bytes) -> str:
    """The kind of font ('ttf', 'otf' or 'woff') from the first bytes, after checking that the file name and the content agree. Raises a clear 422 / 415 otherwise."""
    ext = fc.ext_of(name)
    kind = SIGNATURES.get(data[:4])
    if ext == ".woff2" or kind == "woff2":
        raise err("UNSUPPORTED_TYPE", "WOFF2 fonts are not supported here (they need the Brotli library). Convert the font to WOFF or TTF first, or upload the TTF or OTF file.", 415)
    if ext in (".ttc", ".otc") or kind == "ttc":
        raise err("UNSUPPORTED_TYPE", "Font collections (.ttc / .otc) are not supported. Upload a single .ttf, .otf or .woff file.", 415)
    if ext not in FONT_EXTS:
        raise err("UNSUPPORTED_TYPE", f"Unsupported file type '{ext or 'unknown'}'. Upload a .ttf, .otf or .woff font.", 415)
    if kind is None:
        raise err("INVALID_FONT", "This file does not look like a TrueType, OpenType or WOFF font (its first bytes are wrong), so it was not opened.")
    return kind


def open_font(data: bytes, *, lazy: bool = True) -> TTFont:
    try:
        font = TTFont(io.BytesIO(data), lazy=lazy)
        if "head" not in font or "maxp" not in font:
            raise err("INVALID_FONT", "This font is missing its required 'head' or 'maxp' table, so it cannot be used.")
        if font["maxp"].numGlyphs > MAX_GLYPHS:
            raise err("INVALID_FONT", f"This font has more than {MAX_GLYPHS:,} glyphs, which is beyond the safe limit.")
        return font
    except ToolError:
        raise
    except (TTLibError, struct_error, AssertionError, KeyError, IndexError, ValueError, OverflowError, EOFError, AttributeError, TypeError, RecursionError, MemoryError):
        raise err("INVALID_FONT", "This font file is damaged or incomplete and could not be read.") from None


import struct  # noqa: E402
struct_error = struct.error


def safe_table(font: TTFont, tag: str):
    """A table, or None when it is missing or cannot be decoded (damaged tables must not crash a report)."""
    try:
        return font[tag] if tag in font else None
    except Exception:  # noqa: BLE001 - any decoding failure just means "not available"
        return None


def outline_kind(font: TTFont) -> str:
    if "CFF " in font or "CFF2" in font:
        return "CFF (PostScript outlines)"
    if "glyf" in font:
        return "TrueType (glyf outlines)"
    return "no outlines"


def cmap_of(font: TTFont) -> dict[int, str]:
    try:
        cm = font.getBestCmap()
    except Exception:  # noqa: BLE001
        cm = None
    return dict(cm or {})


def name_of(font: TTFont, *ids: int) -> str:
    t = safe_table(font, "name")
    if t is None:
        return ""
    for i in ids:
        try:
            rec = t.getName(i, 3, 1, 0x409) or t.getName(i, 1, 0, 0) or t.getDebugName(i)
        except Exception:  # noqa: BLE001
            rec = None
        if rec:
            s = rec if isinstance(rec, str) else rec.toUnicode()
            s = "".join(ch for ch in s if ch >= " " and ch != "\x7f").strip()
            if s:
                return s
    return ""


def family_of(font: TTFont, fallback: str = "Font") -> str:
    return name_of(font, 16, 1) or fallback


def sniff_ext(kind: str) -> str:
    return {"ttf": ".ttf", "otf": ".otf", "woff": ".woff"}[kind]


def plain_name(s: str, default: str = "font") -> str:
    return fc.ascii_name(s, default, 60)


# ---------------------------------------------------------------------------------------------------------------------------- validated text
_FAMILY = re.compile(r"^[^\x00-\x1f\x7f\"'`;{}<>\\()]{1,80}$")


def family_name(o: Opts, name: str, label: str = "font family", default: str | None = None) -> str:
    s = str(o.raw.get(name) if o.raw.get(name) is not None else (default or "")).strip()
    if not s:
        raise err("INVALID_FONT_NAME", f"Please enter a {label}.")
    if not _FAMILY.match(s):
        raise err("INVALID_FONT_NAME", f"The {label} can use letters, numbers, spaces and dashes only: no quotes, brackets, semicolons or slashes.")
    return s


def css_family(s: str) -> str:
    return f'"{s}"'


def pretty(n: float, digits: int = 4) -> str:
    s = f"{n:.{digits}f}".rstrip("0").rstrip(".")
    return "0" if s in ("", "-0") else s
