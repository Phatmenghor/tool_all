"""Shared helpers for the 22 Color Tools (color_palettes, color_mixing, color_gradients, color_spaces).

Rules every colour tool follows:
* pure Python standard library (math, colorsys, re, json) plus Pillow for the PNG previews: no network, no AI, nothing is stored;
* colours are read by `parse_color()`: #RGB, #RGBA, #RRGGBB, #RRGGBBAA, rgb()/rgba(), hsl()/hsla(), hsv()/hsb(), cmyk(), lab(), lch(), oklab(), oklch() and the 148 CSS colour names.
  Anything else is refused with INVALID_COLOR, never guessed;
* colour maths uses the published formulas (WCAG 2.x contrast, CIE Lab with D50 or D65, OKLab by Bjorn Ottosson, CIEDE2000, Machado 2009 colour-vision matrices);
* every colour in a result is also given as `#RRGGBB`, so the result panel can show a swatch next to it.
Error codes: INVALID_COLOR, INVALID_RANGE, INVALID_NUMBER, INVALID_OPTION, EMPTY_LIST (all HTTP 422)."""
from __future__ import annotations

import functools
import io
import math
import re
from dataclasses import dataclass

from ..errors import ToolError
from ..options import Opts
from . import calc_common as cc
from . import file_common as fc
from . import color_data as D
from .random_common import ival, fval, choice, flag, text, lines_in  # noqa: F401  (shared option readers)

MAX_PIXELS = 1_000_000


def err(code: str, message: str) -> ToolError:
    return ToolError(code, message, 422)


def engine(fn):
    """Wrap `fn(o: Opts, limits)` as a worker tool that takes no files."""
    @functools.wraps(fn)
    def wrapper(files, extra, options, limits):
        cc.no_files(files)
        return fn(Opts(options), limits)
    return wrapper


def report(slug: str, data: dict, limits):
    return cc.report(slug, data, limits)


def png_result(img, filename: str, limits, meta: dict | None = None):
    buf = io.BytesIO()
    img.save(buf, "PNG", optimize=True)
    return fc.result(buf.getvalue(), filename, "image/png", meta or {}, limits)


# ---------------------------------------------------------------------------------------------------------------------------- colour value
@dataclass(frozen=True)
class Color:
    r: float          # 0..255
    g: float
    b: float
    a: float = 1.0    # 0..1
    clipped: bool = False

    def tup(self):
        return (self.r, self.g, self.b)


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else hi if v > hi else v


def byte(v: float) -> int:
    return int(math.floor(clamp(v, 0, 255) + 0.5))


def hex_of(c) -> str:
    r, g, b = (c.r, c.g, c.b) if isinstance(c, Color) else c
    return f"#{byte(r):02X}{byte(g):02X}{byte(b):02X}"


def hex8_of(c: Color) -> str:
    return hex_of(c) + f"{byte(c.a * 255):02X}"


def rgb_str(c) -> str:
    r, g, b = (c.r, c.g, c.b) if isinstance(c, Color) else c
    return f"rgb({byte(r)}, {byte(g)}, {byte(b)})"


def mk(r, g, b, a=1.0, clipped=False) -> Color:
    cl = clipped or not (-0.0005 <= r <= 255.0005 and -0.0005 <= g <= 255.0005 and -0.0005 <= b <= 255.0005)
    return Color(clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255), clamp(a), cl)


def rgb01(c: Color):
    return (c.r / 255, c.g / 255, c.b / 255)


def from01(r, g, b, a=1.0) -> Color:
    return mk(r * 255, g * 255, b * 255, a)


# ---------------------------------------------------------------------------------------------------------------------------- parsing
_NUM = re.compile(r"^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?")


def _num(tok: str, what: str, *, pct_scale: float | None = None, hue: bool = False, src: str = "") -> float:
    t = tok.strip().lower()
    if t == "none":
        return 0.0
    m = _NUM.match(t)
    if not m:
        raise err("INVALID_COLOR", f"'{src[:40]}' is not a valid colour: {what} '{tok[:20]}' is not a number.")
    v = float(m.group(0))
    unit = t[m.end():]
    if not math.isfinite(v):
        raise err("INVALID_COLOR", f"'{src[:40]}' is not a valid colour.")
    if hue:
        if unit in ("", "deg"):
            return v
        if unit == "turn":
            return v * 360
        if unit == "rad":
            return math.degrees(v)
        if unit == "grad":
            return v * 0.9
        raise err("INVALID_COLOR", f"'{src[:40]}' is not a valid colour: unknown hue unit '{unit}'.")
    if unit == "%":
        if pct_scale is None:
            raise err("INVALID_COLOR", f"'{src[:40]}' is not a valid colour: a % is not allowed for {what}.")
        return v / 100 * pct_scale
    if unit:
        raise err("INVALID_COLOR", f"'{src[:40]}' is not a valid colour: unexpected '{unit}' after {what}.")
    return v


def _alpha(tok: str, src: str) -> float:
    a = _num(tok, "alpha", pct_scale=1.0, src=src)
    if not 0 <= a <= 1:
        raise err("INVALID_COLOR", f"'{src[:40]}' is not a valid colour: alpha must be between 0 and 1 (or 0% to 100%).")
    return a


def _rng(v: float, lo: float, hi: float, what: str, src: str) -> float:
    if not lo <= v <= hi:
        raise err("INVALID_COLOR", f"'{src[:40]}' is not a valid colour: {what} must be between {lo:g} and {hi:g}.")
    return v


def parse_color(raw, label: str = "color") -> Color:
    if raw is None or str(raw).strip() == "":
        raise err("INVALID_COLOR", f"Please enter a {label}, for example #1E90FF, rgb(30, 144, 255) or dodgerblue.")
    s = str(raw).strip()
    if len(s) > 80:
        raise err("INVALID_COLOR", f"That {label} is too long to be a colour.")
    low = s.lower()
    if low == "transparent":
        return Color(0, 0, 0, 0.0)
    if low in D.NAMED:
        return Color(*D.NAMED[low], 1.0)
    h = low[1:] if low.startswith("#") else low
    if re.fullmatch(r"[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8}", h) and (low.startswith("#") or len(h) in (3, 6, 8)):
        if len(h) in (3, 4):
            h = "".join(ch * 2 for ch in h)
        v = [int(h[i:i + 2], 16) for i in range(0, len(h), 2)]
        return Color(v[0], v[1], v[2], (v[3] / 255) if len(v) == 4 else 1.0)
    m = re.fullmatch(r"([a-z]+)\(\s*(.*?)\s*\)", low)
    if not m:
        raise err("INVALID_COLOR", f"'{s[:40]}' is not a colour I can read. Use #RRGGBB, rgb(), hsl(), a CSS name such as dodgerblue, or oklch().")
    fn, args = m.group(1), re.split(r"[\s,/]+", m.group(2).strip())
    args = [a for a in args if a != ""]
    src = s
    n = len(args)
    if fn in ("rgb", "rgba"):
        if n not in (3, 4):
            raise err("INVALID_COLOR", f"'{s[:40]}' needs 3 colour values and an optional alpha.")
        ch = [_rng(_num(a, "a channel", pct_scale=255, src=src), 0, 255, "each RGB channel", src) for a in args[:3]]
        return Color(*ch, _alpha(args[3], src) if n == 4 else 1.0)
    if fn in ("hsl", "hsla", "hsv", "hsb", "hsva"):
        if n not in (3, 4):
            raise err("INVALID_COLOR", f"'{s[:40]}' needs 3 values and an optional alpha.")
        hh = _num(args[0], "hue", hue=True, src=src) % 360
        sa = _rng(_num(args[1], "saturation", pct_scale=100, src=src), 0, 100, "saturation", src) / 100
        li = _rng(_num(args[2], "lightness", pct_scale=100, src=src), 0, 100, "lightness or value", src) / 100
        a = _alpha(args[3], src) if n == 4 else 1.0
        return hsl_to_color(hh, sa, li, a) if fn.startswith("hsl") else hsv_to_color(hh, sa, li, a)
    if fn == "cmyk":
        if n != 4:
            raise err("INVALID_COLOR", f"'{s[:40]}' needs 4 values: cmyk(cyan, magenta, yellow, black), each 0-100%.")
        c, mg, y, k = (_rng(_num(a, "an ink value", pct_scale=100, src=src), 0, 100, "each CMYK value", src) / 100 for a in args)
        return from01((1 - c) * (1 - k), (1 - mg) * (1 - k), (1 - y) * (1 - k))
    if fn in ("lab", "lch", "oklab", "oklch"):
        if n not in (3, 4):
            raise err("INVALID_COLOR", f"'{s[:40]}' needs 3 values and an optional alpha.")
        ok = fn.startswith("ok")
        lscale = 1.0 if ok else 100.0
        L = _num(args[0], "lightness", pct_scale=lscale, src=src)
        _rng(L, 0, lscale, "lightness", src)
        a_ = _alpha(args[3], src) if n == 4 else 1.0
        if fn.endswith("lab"):
            ab = 0.4 if ok else 125.0
            x = _num(args[1], "a", pct_scale=ab, src=src)
            y = _num(args[2], "b", pct_scale=ab, src=src)
        else:
            cmax = 0.4 if ok else 150.0
            cc_ = _num(args[1], "chroma", pct_scale=cmax, src=src)
            if cc_ < 0:
                raise err("INVALID_COLOR", f"'{s[:40]}' is not a valid colour: chroma cannot be negative.")
            hh = math.radians(_num(args[2], "hue", hue=True, src=src))
            x, y = cc_ * math.cos(hh), cc_ * math.sin(hh)
        if ok:
            r, g, b = oklab_to_lin(L, x, y)
        else:
            r, g, b = lab_to_lin(L, x, y, "d50")
        rgb = [lin_to_srgb(clamp(v, -1, 2)) if v >= 0 else -lin_to_srgb(-clamp(v, -1, 2)) for v in (r, g, b)]
        return mk(rgb[0] * 255, rgb[1] * 255, rgb[2] * 255, a_)
    raise err("INVALID_COLOR", f"'{s[:40]}' uses '{fn}()', which is not supported. Use rgb, hsl, hsv, cmyk, lab, lch, oklab or oklch.")


def color_opt(o: Opts, name: str, default: str | None, label: str) -> Color:
    v = o.raw.get(name)
    if v is None or str(v).strip() == "":
        v = default
    return parse_color(v, label)


def colors_list(o: Opts, name: str, label: str, *, min_n: int = 1, max_n: int = 50):
    """Lines like `#FF0000` or `Brand red, #FF0000` -> [(name or None, Color)]."""
    out = []
    for ln in lines_in(o, name, label, min_n=min_n, max_n=max_n):
        nm, val = None, ln
        m = re.match(r"^(.*?)\s*[:=;]\s*(.+)$", ln) or re.match(r"^([^,()]+?)\s*,\s*([^,]+(?:\([^)]*\))?)$", ln)
        if m and not re.match(r"^\s*(rgb|hsl|hsv|hsb|cmyk|lab|lch|oklab|oklch)a?\(", ln.lower()):
            try:
                parse_color(m.group(2))
                nm, val = m.group(1).strip(), m.group(2).strip()
            except ToolError:
                pass
        out.append((nm, parse_color(val, label)))
    return out


# ---------------------------------------------------------------------------------------------------------------------------- spaces
def srgb_to_lin(v: float) -> float:
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def lin_to_srgb(v: float) -> float:
    v = max(v, 0.0)
    return 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055


def lin_of(c: Color):
    return tuple(srgb_to_lin(v) for v in rgb01(c))


def from_lin(r, g, b, a=1.0) -> Color:
    return from01(lin_to_srgb(r), lin_to_srgb(g), lin_to_srgb(b), a)


def _mul(m, v):
    return tuple(sum(m[i][j] * v[j] for j in range(3)) for i in range(3))


M_RGB_XYZ = ((0.4124564, 0.3575761, 0.1804375), (0.2126729, 0.7151522, 0.0721750), (0.0193339, 0.1191920, 0.9503041))
M_XYZ_RGB = ((3.2404542, -1.5371385, -0.4985314), (-0.9692660, 1.8760108, 0.0415560), (0.0556434, -0.2040259, 1.0572252))
M_D65_D50 = ((1.0478112, 0.0228866, -0.0501270), (0.0295424, 0.9904844, -0.0170491), (-0.0092345, 0.0150436, 0.7521316))
M_D50_D65 = ((0.9555766, -0.0230393, 0.0631636), (-0.0282895, 1.0099416, 0.0210077), (0.0122982, -0.0204830, 1.3299098))
WHITE = {"d65": (0.95047, 1.0, 1.08883), "d50": (0.96422, 1.0, 0.82521)}
_EPS, _KAPPA = 216 / 24389, 24389 / 27


def xyz_of(c: Color):
    return _mul(M_RGB_XYZ, lin_of(c))


def rgb_to_lab(c: Color, wp: str = "d65"):
    xyz = xyz_of(c)
    if wp == "d50":
        xyz = _mul(M_D65_D50, xyz)
    w = WHITE[wp]
    f = [(t ** (1 / 3)) if t > _EPS else (_KAPPA * t + 16) / 116 for t in (xyz[0] / w[0], xyz[1] / w[1], xyz[2] / w[2])]
    return (116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2]))


def lab_to_lin(L, a, b, wp="d65"):
    fy = (L + 16) / 116
    fx, fz = fy + a / 500, fy - b / 200
    inv = lambda t: t ** 3 if t ** 3 > _EPS else (116 * t - 16) / _KAPPA
    xr, zr = inv(fx), inv(fz)
    yr = ((L + 16) / 116) ** 3 if L > _KAPPA * _EPS else L / _KAPPA
    w = WHITE[wp]
    xyz = (xr * w[0], yr * w[1], zr * w[2])
    if wp == "d50":
        xyz = _mul(M_D50_D65, xyz)
    return _mul(M_XYZ_RGB, xyz)


def lab_to_color(L, a, b, wp="d65") -> Color:
    r, g, bb = lab_to_lin(L, a, b, wp)
    return mk(*(lin_to_srgb(v) * 255 for v in (r, g, bb)))


def lab_to_lch(L, a, b):
    c = math.hypot(a, b)
    h = math.degrees(math.atan2(b, a)) % 360 if c > 1e-4 else 0.0
    return L, c, h


def lch_to_lab(L, c, h):
    return L, c * math.cos(math.radians(h)), c * math.sin(math.radians(h))


def rgb_to_oklab(c: Color):
    r, g, b = lin_of(c)
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l_, m_, s_ = (math.copysign(abs(v) ** (1 / 3), v) for v in (l, m, s))
    return (0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
            1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
            0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_)


def oklab_to_lin(L, a, b):
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_ ** 3, m_ ** 3, s_ ** 3
    return (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)


def oklab_to_color(L, a, b, alpha=1.0) -> Color:
    r, g, bb = oklab_to_lin(L, a, b)
    return mk(*(lin_to_srgb(v) * 255 for v in (r, g, bb)), alpha)


def rgb_to_hsl(c: Color):
    r, g, b = rgb01(c)
    mx, mn = max(r, g, b), min(r, g, b)
    l = (mx + mn) / 2
    d = mx - mn
    if d == 0:
        return 0.0, 0.0, l
    s = d / (1 - abs(2 * l - 1)) if 0 < l < 1 else 0.0
    h = ((g - b) / d) % 6 if mx == r else (b - r) / d + 2 if mx == g else (r - g) / d + 4
    return h * 60 % 360, s, l


def hsl_to_color(h, s, l, a=1.0) -> Color:
    h = h % 360
    c = (1 - abs(2 * l - 1)) * s
    x = c * (1 - abs((h / 60) % 2 - 1))
    m = l - c / 2
    r, g, b = ((c, x, 0), (x, c, 0), (0, c, x), (0, x, c), (x, 0, c), (c, 0, x))[int(h // 60) % 6]
    return from01(r + m, g + m, b + m, a)


def rgb_to_hsv(c: Color):
    r, g, b = rgb01(c)
    mx, mn = max(r, g, b), min(r, g, b)
    d = mx - mn
    if d == 0:
        h = 0.0
    else:
        h = (((g - b) / d) % 6 if mx == r else (b - r) / d + 2 if mx == g else (r - g) / d + 4) * 60 % 360
    return h, (0.0 if mx == 0 else d / mx), mx


def hsv_to_color(h, s, v, a=1.0) -> Color:
    h = h % 360
    c = v * s
    x = c * (1 - abs((h / 60) % 2 - 1))
    m = v - c
    r, g, b = ((c, x, 0), (x, c, 0), (0, c, x), (0, x, c), (x, 0, c), (c, 0, x))[int(h // 60) % 6]
    return from01(r + m, g + m, b + m, a)


def rgb_to_cmyk(c: Color):
    r, g, b = rgb01(c)
    k = 1 - max(r, g, b)
    if k >= 1:
        return 0.0, 0.0, 0.0, 1.0
    return (1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k


def luminance(c: Color) -> float:
    r, g, b = lin_of(c)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a: Color, b: Color) -> float:
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def nearest_name(c: Color, n: int = 1):
    lab = rgb_to_lab(c)
    ranked = sorted(D.UNIQUE.items(), key=lambda kv: sum((x - y) ** 2 for x, y in zip(rgb_to_lab(Color(*kv[1])), lab)))
    return [(name, hex_of(rgb)) for name, rgb in ranked[:n]]


def mix_srgb(a: Color, b: Color, t: float) -> Color:
    return mk(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, a.a + (b.a - a.a) * t)


def mix_in(space: str, a: Color, b: Color, t: float) -> Color:
    if space == "srgb":
        return mix_srgb(a, b, t)
    if space == "linear":
        la, lb = lin_of(a), lin_of(b)
        return from_lin(*(x + (y - x) * t for x, y in zip(la, lb)), a.a + (b.a - a.a) * t)
    if space == "oklab":
        la, lb = rgb_to_oklab(a), rgb_to_oklab(b)
        return oklab_to_color(*(x + (y - x) * t for x, y in zip(la, lb)), alpha=a.a + (b.a - a.a) * t)
    if space in ("hsl", "oklch"):
        if space == "hsl":
            ha, sa, la_ = rgb_to_hsl(a)
            hb, sb, lb_ = rgb_to_hsl(b)
            if sa < 1e-6:
                ha = hb
            if sb < 1e-6:
                hb = ha
        else:
            L1, a1, b1 = rgb_to_oklab(a)
            L2, a2, b2 = rgb_to_oklab(b)
            _, c1, ha = lab_to_lch(L1, a1, b1)
            _, c2, hb = lab_to_lch(L2, a2, b2)
            if c1 < 1e-4:
                ha = hb
            if c2 < 1e-4:
                hb = ha
            sa, sb, la_, lb_ = c1, c2, L1, L2
        d = ((hb - ha + 180) % 360) - 180
        h = (ha + d * t) % 360
        s, l = sa + (sb - sa) * t, la_ + (lb_ - la_) * t
        al = a.a + (b.a - a.a) * t
        if space == "hsl":
            return hsl_to_color(h, s, l, al)
        return oklab_to_color(l, s * math.cos(math.radians(h)), s * math.sin(math.radians(h)), al)
    raise err("INVALID_OPTION", f"Unknown colour space '{space}'.")


SPACES = ("srgb", "linear", "oklab", "hsl", "oklch")


def swatch(c: Color) -> dict:
    return {"hex": hex_of(c)}


def delta_e76(l1, l2) -> float:
    return math.dist(l1, l2)


def delta_e94(l1, l2) -> float:
    dL = l1[0] - l2[0]
    c1, c2 = math.hypot(l1[1], l1[2]), math.hypot(l2[1], l2[2])
    dC = c1 - c2
    dH2 = (l1[1] - l2[1]) ** 2 + (l1[2] - l2[2]) ** 2 - dC ** 2
    sc, sh = 1 + 0.045 * c1, 1 + 0.015 * c1
    return math.sqrt(dL ** 2 + (dC / sc) ** 2 + max(dH2, 0) / sh ** 2)


def delta_e2000(l1, l2) -> float:
    L1, a1, b1 = l1
    L2, a2, b2 = l2
    C1, C2 = math.hypot(a1, b1), math.hypot(a2, b2)
    Cb = (C1 + C2) / 2
    G = 0.5 * (1 - math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)))
    a1p, a2p = (1 + G) * a1, (1 + G) * a2
    C1p, C2p = math.hypot(a1p, b1), math.hypot(a2p, b2)
    h1p = math.degrees(math.atan2(b1, a1p)) % 360 if (b1 or a1p) else 0.0
    h2p = math.degrees(math.atan2(b2, a2p)) % 360 if (b2 or a2p) else 0.0
    dLp, dCp = L2 - L1, C2p - C1p
    if C1p * C2p == 0:
        dhp = 0.0
    else:
        dh = h2p - h1p
        dhp = dh - 360 if dh > 180 else dh + 360 if dh < -180 else dh
    dHp = 2 * math.sqrt(C1p * C2p) * math.sin(math.radians(dhp / 2))
    Lbp, Cbp = (L1 + L2) / 2, (C1p + C2p) / 2
    if C1p * C2p == 0:
        hbp = h1p + h2p
    elif abs(h1p - h2p) <= 180:
        hbp = (h1p + h2p) / 2
    else:
        hbp = (h1p + h2p + 360) / 2 if h1p + h2p < 360 else (h1p + h2p - 360) / 2
    T = (1 - 0.17 * math.cos(math.radians(hbp - 30)) + 0.24 * math.cos(math.radians(2 * hbp))
         + 0.32 * math.cos(math.radians(3 * hbp + 6)) - 0.20 * math.cos(math.radians(4 * hbp - 63)))
    dTheta = 30 * math.exp(-(((hbp - 275) / 25) ** 2))
    Rc = 2 * math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7))
    Sl = 1 + 0.015 * (Lbp - 50) ** 2 / math.sqrt(20 + (Lbp - 50) ** 2)
    Sc, Sh = 1 + 0.045 * Cbp, 1 + 0.015 * Cbp * T
    Rt = -math.sin(math.radians(2 * dTheta)) * Rc
    return math.sqrt((dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * (dCp / Sc) * (dHp / Sh))
