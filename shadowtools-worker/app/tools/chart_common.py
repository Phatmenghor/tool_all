"""Shared pieces for the Data Visualization & Chart Tools (category 18): table parsing, themes, an SVG builder and the SVG -> PNG step (CairoSVG)."""
from __future__ import annotations

import csv
import io
import json
import math
import re
from xml.sax.saxutils import escape

from reportlab.pdfbase.pdfmetrics import stringWidth

from . import xkit
from .xkit import err, num, sel, text, boolean

MAX_ROWS, MAX_COLS, MAX_PX = 500, 12, 4000
FONT = "DejaVu Sans, Arial, Helvetica, sans-serif"
THEMES = {"light": {"bg": "#FFFFFF", "fg": "#1F2937", "grid": "#E5E7EB", "muted": "#6B7280", "axis": "#9CA3AF"},
          "dark": {"bg": "#111827", "fg": "#F3F4F6", "grid": "#374151", "muted": "#9CA3AF", "axis": "#6B7280"}}
PALETTES = {
    "default": ["#2563EB", "#F59E0B", "#10B981", "#EF4444", "#8B5CF6", "#06B6D4", "#EC4899", "#84CC16", "#F97316", "#14B8A6", "#6366F1", "#A16207"],
    "colorblind": ["#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7", "#56B4E9", "#F0E442", "#999999", "#332288", "#44AA99", "#882255", "#117733"],
    "pastel": ["#93C5FD", "#FCD34D", "#6EE7B7", "#FCA5A5", "#C4B5FD", "#67E8F9", "#F9A8D4", "#BEF264", "#FDBA74", "#5EEAD4", "#A5B4FC", "#FDE68A"],
    "blues": ["#1E3A8A", "#1D4ED8", "#3B82F6", "#60A5FA", "#93C5FD", "#BFDBFE", "#2563EB", "#1E40AF", "#3730A3", "#4F46E5", "#6366F1", "#818CF8"],
}


def look_opts(w=800, h=500):
    return [text("title", "Title", "", "Chart title", ""), num("width", "Width (px)", w, 240, 2000), num("height", "Height (px)", h, 120, 1500),
            sel("theme", "Theme", "light", [("light", "Light"), ("dark", "Dark")]), sel("palette", "Colours", "default", [("default", "Default"), ("colorblind", "Colour-blind safe"), ("pastel", "Pastel"), ("blues", "Blues")]),
            sel("format", "Picture type", "svg", [("svg", "SVG (sharp, scalable)"), ("png", "PNG (picture)")]), num("scale", "PNG sharpness (1 to 3)", 2, 1, 3)]


def w_(s: str, size: float) -> float:
    return sum(stringWidth(c, "Helvetica", size) if ord(c) < 256 else size for c in s) * 1.08


def clip(s: str, size: float, maxw: float) -> str:
    if w_(s, size) <= maxw:
        return s
    while s and w_(s + "...", size) > maxw:
        s = s[:-1]
    return s.rstrip() + "..."


def fnum(v: float) -> str:
    if v == 0:
        return "0"
    a = abs(v)
    if a >= 1e9:
        return f"{v / 1e9:.3g}B"
    if a >= 1e6:
        return f"{v / 1e6:.3g}M"
    if a >= 1e4:
        return f"{v / 1e3:.3g}k"
    if a >= 100:
        return f"{v:.0f}"
    if a >= 1:
        return f"{v:.3g}"
    return f"{v:.2g}"


def nice_ticks(lo: float, hi: float, n: int = 5):
    if lo == hi:
        lo, hi = lo - 1, hi + 1
    span = hi - lo
    raw = span / max(1, n)
    mag = 10 ** math.floor(math.log10(raw))
    step = next(m * mag for m in (1, 2, 2.5, 5, 10) if m * mag >= raw)
    start = math.floor(lo / step) * step
    ticks, v = [], start
    while v <= hi + step * 0.999 and len(ticks) < 40:
        ticks.append(round(v, 10))
        v += step
        if v - step >= hi:
            break
    return ticks


class Svg:
    def __init__(self, w: int, h: int, theme: str, title: str = "", palette: str = "default", desc: str = ""):
        self.w, self.h, self.t, self.pal, self.parts = w, h, THEMES[theme], PALETTES[palette], []
        self.title, self.desc = title, desc

    def color(self, i: int) -> str:
        return self.pal[i % len(self.pal)]

    def add(self, s: str):
        self.parts.append(s)

    def rect(self, x, y, w, h, fill, rx=0, stroke=None, opacity=None):
        self.add(f'<rect x="{x:.2f}" y="{y:.2f}" width="{max(w, 0):.2f}" height="{max(h, 0):.2f}" fill="{fill}"' + (f' rx="{rx}"' if rx else "") + (f' stroke="{stroke}"' if stroke else "") + (f' opacity="{opacity}"' if opacity else "") + "/>")

    def line(self, x1, y1, x2, y2, stroke, width=1, dash=None):
        self.add(f'<line x1="{x1:.2f}" y1="{y1:.2f}" x2="{x2:.2f}" y2="{y2:.2f}" stroke="{stroke}" stroke-width="{width}"' + (f' stroke-dasharray="{dash}"' if dash else "") + "/>")

    def circle(self, x, y, r, fill, stroke=None, opacity=None):
        self.add(f'<circle cx="{x:.2f}" cy="{y:.2f}" r="{max(r, 0):.2f}" fill="{fill}"' + (f' stroke="{stroke}"' if stroke else "") + (f' fill-opacity="{opacity}"' if opacity else "") + "/>")

    def path(self, d, fill="none", stroke=None, width=1, opacity=None, join=True):
        self.add(f'<path d="{d}" fill="{fill}"' + (f' stroke="{stroke}" stroke-width="{width}"' + (' stroke-linejoin="round" stroke-linecap="round"' if join else "") if stroke else "") + (f' fill-opacity="{opacity}"' if opacity else "") + "/>")

    def text(self, x, y, s, size=12, anchor="start", fill=None, weight="normal", rotate=None):
        tr = f' transform="rotate({rotate} {x:.2f} {y:.2f})"' if rotate else ""
        self.add(f'<text x="{x:.2f}" y="{y:.2f}" font-size="{size}" text-anchor="{anchor}" fill="{fill or self.t["fg"]}" font-weight="{weight}"{tr}>{escape(str(s))}</text>')

    def head(self, top: int = 0) -> int:
        """Draws the title; returns the y where the chart area may start."""
        if self.title:
            self.text(self.w / 2, 28, clip(self.title, 18, self.w - 40), 18, "middle", weight="bold")
            return 44
        return top + 12

    def legend(self, names, y, x0=None, colors=None):
        if len(names) < 2 and not x0:
            return
        items = [(clip(n, 12, 140), self.color(i)) for i, n in enumerate(names)]
        total = sum(w_(n, 12) + 30 for n, _ in items)
        x = (self.w - total) / 2 if x0 is None else x0
        if colors:
            items = [(n, colors[i]) for i, (n, _) in enumerate(items)]
        for n, c in items:
            self.rect(x, y - 9, 12, 12, c, 2)
            self.text(x + 17, y + 2, n, 12, fill=self.t["muted"])
            x += w_(n, 12) + 30

    def render(self) -> str:
        return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{self.h}" viewBox="0 0 {self.w} {self.h}" role="img" font-family="{FONT}">'
                f'<title>{escape(self.title or "Chart")}</title>' + (f"<desc>{escape(self.desc)}</desc>" if self.desc else "") + f'<rect width="100%" height="100%" fill="{self.t["bg"]}"/>' + "".join(self.parts) + "</svg>")


def out_picture(p, svg: str, name: str, limits, meta=None):
    if p["format"] == "png":
        if p["width"] * p["scale"] > MAX_PX or p["height"] * p["scale"] > MAX_PX:
            raise err("PICTURE_TOO_LARGE", f"The PNG would be larger than {MAX_PX} pixels on a side. Lower the size or the sharpness.")
        from .image_common import svg_to_png_bytes
        try:
            data = svg_to_png_bytes(svg.encode("utf-8"), scale=p["scale"])
        except ValueError:
            raise err("RENDER_FAILED", "The chart could not be drawn as a PNG. Try SVG.") from None
        return xkit.binary(p, data, f"{name}.png", "image/png", limits, meta)
    return xkit.binary(p, svg.encode("utf-8"), f"{name}.svg", "image/svg+xml", limits, meta)


# ------------------------------------------------------------------ data
def to_num(s, where: str = "") -> float:
    t = str(s).strip().replace(" ", " ").replace(" ", "")
    t = t.replace("$", "").replace("€", "").replace("£", "").replace("%", "")
    if t.count(",") and t.count(".") == 0 and re.fullmatch(r"-?\d{1,3}(,\d{3})+", t):
        t = t.replace(",", "")
    try:
        v = float(t)
    except ValueError:
        raise err("INVALID_NUMBER", f"'{str(s)[:30]}'{where} is not a number.") from None
    if not math.isfinite(v):
        raise err("INVALID_NUMBER", f"'{str(s)[:30]}'{where} is not a usable number.")
    return v


def _is_num(s) -> bool:
    try:
        to_num(s)
        return True
    except Exception:
        return False


def parse_table(raw: str, *, header: bool | None = None, min_cols: int = 1, label: str = "data"):
    """Returns (headers, rows) from CSV, tab, semicolon or JSON text."""
    raw = raw.strip()
    if not raw:
        raise err("EMPTY_INPUT", f"Please paste your {label}.")
    rows: list[list] = []
    heads: list[str] | None = None
    if raw[0] in "[{":
        try:
            obj = json.loads(raw)
        except ValueError:
            raise err("INVALID_JSON", "The data looks like JSON but cannot be read. Check the brackets and quotes.") from None
        if isinstance(obj, dict):
            if all(isinstance(v, (int, float)) for v in obj.values()):
                heads, rows = ["label", "value"], [[k, v] for k, v in obj.items()]
            elif all(isinstance(v, list) for v in obj.values()):
                heads = list(obj)
                rows = [[obj[k][i] if i < len(obj[k]) else "" for k in heads] for i in range(max(len(v) for v in obj.values()))]
            else:
                raise err("INVALID_JSON", "A JSON object must map names to numbers, or names to lists.")
        elif isinstance(obj, list) and obj and all(isinstance(r, dict) for r in obj):
            heads = list(obj[0])
            rows = [[r.get(k, "") for k in heads] for r in obj]
        elif isinstance(obj, list) and obj and all(isinstance(r, list) for r in obj):
            rows = obj
        elif isinstance(obj, list) and obj and all(isinstance(r, (int, float)) for r in obj):
            heads, rows = ["index", "value"], [[str(i + 1), v] for i, v in enumerate(obj)]
        else:
            raise err("INVALID_JSON", "Use a list of rows, a list of objects, or an object of lists.")
    else:
        first = raw.splitlines()[0]
        delim = max([",", "\t", ";", "|"], key=lambda d: first.count(d))
        if first.count(delim) == 0:
            delim = ","
        rows = [r for r in csv.reader(io.StringIO(raw), delimiter=delim) if any(c.strip() for c in r)]
    if not rows:
        raise err("EMPTY_INPUT", f"No rows were found in your {label}.")
    rows = [[("" if c is None else c) for c in r] for r in rows]
    if heads is None:
        r0 = rows[0]
        auto = header if header is not None else (not all(_is_num(c) for c in r0[1:] if str(c).strip() != "") or not any(_is_num(c) for c in r0[1:]) and len(rows) > 1 and any(_is_num(c) for c in rows[1][1:]))
        if len(r0) == 1 and header is None:
            auto = False
        if auto:
            heads, rows = [str(c).strip() or f"Column {i + 1}" for i, c in enumerate(r0)], rows[1:]
        else:
            heads = [f"Series {i}" if i else "Label" for i in range(len(r0))]
    n = max(len(r) for r in rows) if rows else len(heads)
    n = max(n, len(heads))
    heads = list(heads) + [f"Series {i}" for i in range(len(heads), n)]
    rows = [list(r) + [""] * (n - len(r)) for r in rows]
    if len(rows) > MAX_ROWS:
        raise err("TOO_MANY_ROWS", f"Too many rows ({len(rows)}). The limit is {MAX_ROWS}.")
    if n > MAX_COLS + 1:
        raise err("TOO_MANY_COLUMNS", f"Too many columns ({n}). The limit is {MAX_COLS + 1}.")
    if n < min_cols or not rows:
        raise err("NOT_ENOUGH_DATA", f"The {label} needs at least {min_cols} columns and one row.")
    return [str(h) for h in heads], rows


def series_table(raw: str, label="data", need_series=1):
    """First column = category labels, the other columns = numbers. Returns (cats, names, matrix[series][row])."""
    heads, rows = parse_table(raw, min_cols=2, label=label)
    cats = [str(r[0]).strip() or str(i + 1) for i, r in enumerate(rows)]
    names = heads[1:]
    mat = [[to_num(r[j + 1], f" in row {i + 1}") for i, r in enumerate(rows)] for j in range(len(names))]
    if len(names) < need_series:
        raise err("NOT_ENOUGH_DATA", f"Add at least {need_series} number column(s) after the labels.")
    return cats, names, mat


def numbers_from(raw: str, label="numbers", min_n=1):
    toks = [t for t in re.split(r"[\s,;]+", raw.strip()) if t]
    vals = [to_num(t) for t in toks]
    if len(vals) < min_n:
        raise err("NOT_ENOUGH_DATA", f"Please give at least {min_n} {label}.")
    if len(vals) > 5000:
        raise err("TOO_MANY_ROWS", "Too many numbers (the limit is 5,000).")
    return vals
