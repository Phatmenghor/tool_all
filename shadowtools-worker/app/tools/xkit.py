"""Shared kit for the spec-driven categories 15-31 (GIF, SEO, Security, Charts, Social, Accounting, Business, Printing, Project, Education, Location, Real Estate,
Engineering & Science, Health, Cooking, Audio, Video).

One declaration per tool (`@tool(...)`) holds the catalog metadata (names, Khmer names, descriptions, options, files, output) AND drives the engine's input checks,
so the catalog JSON (see backend scripts/gen_*_catalog.py) and the worker can never disagree about option names, ranges or choices.

Rules every kit tool follows:
* local and deterministic: no network, no AI, nothing stored; temporary files only in a TemporaryDirectory under /tmp (the worker runs read-only with a tmpfs /tmp);
* options are validated from their declaration: numbers (range, whole-number), selects (must be a listed value), booleans, text length. Problems are clear 422 errors
  (INVALID_NUMBER, INVALID_RANGE, INVALID_OPTION, TEXT_TOO_LONG, EMPTY_INPUT);
* uploaded files are checked by extension AND by their first bytes (`sniff`), counted, size-capped, and pictures by pixel count.
"""
from __future__ import annotations

import io
import json
from decimal import Decimal, InvalidOperation

from ..errors import ToolError
from . import calc_common as cc
from . import file_common as fc

TOOLS: dict[str, dict] = {}
GROUP_LIMITS: dict[str, dict[str, str]] = {}
MAX_TEXT = 2_000
MAX_AREA = 200_000
MAX_PIXELS = 16_000_000


def err(code: str, message: str) -> ToolError:
    return ToolError(code, message, 422)


# ------------------------------------------------------------------ option declarations (same JSON the catalog stores)
def sel(name, label, default, choices, help=None):
    o = {"name": name, "label": label, "type": "select", "default": default, "options": [{"value": v, "label": l} for v, l in choices]}
    if help:
        o["help"] = help
    return o


def num(name, label, default, lo, hi, help=None):
    o = {"name": name, "label": label, "type": "number", "min": lo, "max": hi, "default": default}
    if help:
        o["help"] = help
    return o


def boolean(name, label, default=True, help=None):
    o = {"name": name, "label": label, "type": "boolean", "default": default}
    if help:
        o["help"] = help
    return o


def text(name, label, default="", placeholder=None, example=None, help=None):
    o = {"name": name, "label": label, "type": "text", "required": False, "default": default}
    if placeholder:
        o["placeholder"] = placeholder
    if example is not None:
        o["example"] = example
    if help:
        o["help"] = help
    return o


def area(name, label, example, placeholder=None, help=None, required=True):
    o = {"name": name, "label": label, "type": "textarea", "required": required, "placeholder": placeholder or example.split("\n")[0][:80], "example": example}
    if help:
        o["help"] = help
    return o


def group_limits(cat: str, mapping: dict[str, str]) -> None:
    GROUP_LIMITS[cat] = mapping


# ------------------------------------------------------------------ option parsing
def _cap(s: str) -> str:
    return s[:1].upper() + s[1:]


def _parse_one(spec: dict, raw):
    t, name, label = spec["type"], spec["name"], spec["label"]
    blank = raw is None or (isinstance(raw, str) and raw.strip() == "")
    if t == "number":
        if blank:
            return spec["default"]
        if isinstance(raw, bool):
            raise err("INVALID_NUMBER", f"{_cap(label)} must be a number.")
        try:
            d = Decimal(str(raw).strip().replace(",", ""))
        except InvalidOperation:
            raise err("INVALID_NUMBER", f"{_cap(label)} must be a number, not '{str(raw)[:20]}'.") from None
        if not d.is_finite():
            raise err("INVALID_NUMBER", f"{_cap(label)} must be a finite number.")
        if d < Decimal(str(spec["min"])) or d > Decimal(str(spec["max"])):
            raise err("INVALID_RANGE", f"{_cap(label)} must be between {spec['min']:g} and {spec['max']:g}.")
        if isinstance(spec["default"], int) and not isinstance(spec["default"], bool):
            if d != d.to_integral_value():
                raise err("INVALID_NUMBER", f"{_cap(label)} must be a whole number.")
            return int(d)
        return float(d)
    if t == "select":
        if blank:
            return spec["default"]
        v = str(raw)
        if v not in [c["value"] for c in spec["options"]]:
            raise err("INVALID_OPTION", f"{_cap(label)} must be one of: {', '.join(c['value'] for c in spec['options'])}.")
        return v
    if t == "boolean":
        if raw is None:
            return spec["default"]
        if isinstance(raw, str):
            return raw.strip().lower() in ("1", "true", "yes", "on")
        return bool(raw)
    # text / textarea
    if raw is None:
        return spec.get("default", "")
    v = str(raw)
    cap = MAX_AREA if t == "textarea" else MAX_TEXT
    if len(v) > cap:
        raise err("TEXT_TOO_LONG", f"{_cap(label)} is too long (at most {cap:,} characters).")
    if t == "textarea" and spec.get("required") and v.strip() == "":
        raise err("EMPTY_INPUT", f"Please fill in: {label}.")
    return v


class Params(dict):
    slug = ""


def parse(meta: dict, options) -> Params:
    options = options if isinstance(options, dict) else {}
    p = Params({s["name"]: _parse_one(s, options.get(s["name"])) for s in meta["options"]})
    p.slug = meta["slug"]
    return p


# ------------------------------------------------------------------ files
SIGS = [
    ("png", lambda b: b[:8] == b"\x89PNG\r\n\x1a\n"), ("jpg", lambda b: b[:3] == b"\xff\xd8\xff"), ("gif", lambda b: b[:6] in (b"GIF87a", b"GIF89a")),
    ("webp", lambda b: b[:4] == b"RIFF" and b[8:12] == b"WEBP"), ("pdf", lambda b: b[:5] == b"%PDF-"), ("zip", lambda b: b[:4] in (b"PK\x03\x04", b"PK\x05\x06")),
    ("wav", lambda b: b[:4] == b"RIFF" and b[8:12] == b"WAVE"), ("mp3", lambda b: b[:3] == b"ID3" or (len(b) > 1 and b[0] == 0xFF and (b[1] & 0xE0) == 0xE0)),
    ("flac", lambda b: b[:4] == b"fLaC"), ("ogg", lambda b: b[:4] == b"OggS"), ("mp4", lambda b: b[4:8] == b"ftyp"), ("mkv", lambda b: b[:4] == b"\x1aE\xdf\xa3"),
    ("avi", lambda b: b[:4] == b"RIFF" and b[8:12] == b"AVI "), ("wma", lambda b: b[:4] == b"0&\xb2u"), ("aac", lambda b: len(b) > 1 and b[0] == 0xFF and (b[1] & 0xF6) == 0xF0),
    ("bmp", lambda b: b[:2] == b"BM"), ("tiff", lambda b: b[:4] in (b"II*\x00", b"MM\x00*")), ("docx", lambda b: b[:4] == b"PK\x03\x04"),
]


def sniff(data: bytes) -> str | None:
    for kind, fn in SIGS:
        try:
            if fn(data):
                return kind
        except Exception:
            continue
    return None


def check_kinds(name: str, data: bytes, kinds) -> str:
    if not kinds:
        return ""
    k = sniff(data)
    if k is None or k not in kinds:
        raise ToolError("INVALID_FILE", f"'{fc.ascii_name(name)}' does not look like a supported file (expected {', '.join(sorted(set(kinds)))}). A renamed file is refused.", 422)
    return k


def open_img(data: bytes, max_px: int = MAX_PIXELS):
    from PIL import Image, UnidentifiedImageError
    try:
        im = Image.open(io.BytesIO(data))
        w, h = im.size
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError):
        raise ToolError("INVALID_IMAGE", "The picture could not be read.", 422) from None
    if w * h > max_px or w < 1 or h < 1:
        raise ToolError("IMAGE_TOO_LARGE", f"The picture is too large ({w}x{h}). The limit is {max_px // 1_000_000} million pixels.", 422)
    try:
        im.load()
    except Exception:
        raise ToolError("INVALID_IMAGE", "The picture is damaged.", 422) from None
    return im


def files_spec(label: str, accept: list[str], mn: int = 1, mx: int = 1, kinds=None) -> dict:
    return {"label": label, "accept": accept, "min": mn, "max": mx, "kinds": list(kinds) if kinds else None}


# ------------------------------------------------------------------ the tool decorator
def tool(cat: str, slug: str, group: str, en: str, kh: str, den: str, dkh: str, opts=(), files: dict | None = None, output: str = "json", limits: str | None = None):
    def deco(fn):
        meta = {"cat": cat, "slug": slug, "group": group, "en": en, "kh": kh, "den": den, "dkh": dkh, "options": list(opts), "files": files, "output": output, "limits": limits}
        names = [o["name"] for o in meta["options"]]
        assert len(names) == len(set(names)), slug

        def run(files_in, extra, options, limits_):
            if files is None:
                cc.no_files(files_in)
            else:
                fc.need_inputs(files_in, files["min"], files["max"], list(files["accept"]), limits_, label=files["label"].lower())
                for nm, data in files_in:
                    check_kinds(nm, data, files.get("kinds"))
            p = parse(meta, options)
            return fn(p, files_in, limits_)

        run.__name__ = fn.__name__
        run.__qualname__ = fn.__qualname__
        run.__module__ = fn.__module__
        run.__doc__ = fn.__doc__
        meta["run"] = run
        assert slug not in TOOLS, f"duplicate slug {slug}"
        TOOLS[slug] = meta
        return fn
    return deco


def by_cat(cat: str) -> list[dict]:
    return [m for m in TOOLS.values() if m["cat"] == cat]


def catalog(cat: str, prefix: str, category_code: str) -> list[dict]:
    out = []
    for i, m in enumerate(by_cat(cat), 1):
        f = m["files"]
        out.append({
            "code": f"{prefix}_{i:03d}", "slug": m["slug"], "categoryCode": category_code, "name": m["en"], "khName": m["kh"], "shortDescription": m["den"], "khShortDesc": m["dkh"],
            "limitations": m["limits"] or GROUP_LIMITS.get(cat, {}).get(m["group"]) or "Everything runs on our server. Bad input is refused with a clear message.", "group": m["group"],
            "strategy": "SERVER_PYTHON", "engineCode": m["slug"], "status": "READY", "sortOrder": i,
            "definition": {"files": None if f is None else {"label": f["label"], "accept": f["accept"], "min": f["min"], "max": f["max"]}, "options": m["options"], "output": m["output"]},
        })
    return out


# ------------------------------------------------------------------ result helpers
def rep(p: Params, data: dict, limits, meta: dict | None = None):
    """JSON report: flat summary values first, then tables (lists of flat dicts), then multi-line text blocks."""
    return cc.report(p.slug, data, limits, meta)


def binary(p: Params, data: bytes, filename: str, mime: str, limits, meta: dict | None = None):
    return fc.result(data, filename, mime, meta, limits)


def stem_of(files_in, default="file") -> str:
    return fc.ascii_stem(files_in[0][0], default) if files_in else default


def lines_of(s: str, *, cap: int = 5000, keep_blank: bool = False) -> list[str]:
    out = [ln.rstrip("\r") for ln in str(s).split("\n")]
    out = out if keep_blank else [ln.strip() for ln in out if ln.strip()]
    if len(out) > cap:
        raise err("TOO_MANY_LINES", f"Too many lines (at most {cap:,}).")
    return out


def dump(cat: str, prefix: str, category_code: str, dest: str) -> int:
    data = catalog(cat, prefix, category_code)
    with open(dest, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    return len(data)
