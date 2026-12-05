"""Unit Conversion Tools, part 3 - computing, digital and print (4): data-storage-converter, data-transfer-rate-converter, css-typography-unit-converter,
resolution-dpi-ppi-converter. Standard library only (Decimal). SI units (kB, MB, GB = powers of 1,000) and IEC units (KiB, MiB, GiB = powers of 1,024) are kept apart."""
from __future__ import annotations

from decimal import Decimal

from . import calc_common as cc
from . import unit_common as uc
from . import unit_data as D


def _standard(u) -> str:
    if u.key in ("bit", "nibble", "byte", "bps", "Bps"):
        return "Basic unit"
    return "IEC binary (powers of 1,024)" if "i" in u.key and u.key.endswith(("iB", "iBps")) else "SI decimal (powers of 1,000)"


def _storage_extra(v, f, t, base, out, sig):
    return {"fromStandard": _standard(f), "toStandard": _standard(t), "bits": uc.fmt(base * 8, sig)}


@uc.engine
def data_storage_converter(o, limits):
    return uc.linear("data-storage-converter", o, limits, extra=_storage_extra,
                     notes={"Data size": "Decimal (SI) units: 1 GB = 1,000,000,000 bytes. Binary (IEC) units: 1 GiB = 1,073,741,824 bytes (1,024³). Drives are sold in GB, operating systems often show GiB."})


def _rate_extra(v, f, t, base, out, sig):
    return {"bytesPerSecond": uc.fmt(base / 8, sig), "megabytesPerMinute": uc.fmt(base / 8 * 60 / uc.ev("1000000"), sig)}


@uc.engine
def data_transfer_rate_converter(o, limits):
    return uc.linear("data-transfer-rate-converter", o, limits, extra=_rate_extra,
                     notes={"Transfer rate": "Internet speeds are in bits per second (Mbit/s); download tools show bytes per second (MB/s). 8 bits = 1 byte, so 100 Mbit/s = 12.5 MB/s."})


# ------------------------------------------------------------------------------------------------------------ CSS units
def _css_px(o) -> dict:
    root = uc.positive(o, "base_font_px", "the root font size (rem)", default=16, hi=10000)
    parent = uc.positive(o, "parent_font_px", "the parent font size (em and %)", default=16, hi=10000)
    vw = uc.positive(o, "viewport_width_px", "the viewport width", default=1920, hi=100000)
    vh = uc.positive(o, "viewport_height_px", "the viewport height", default=1080, hi=100000)
    inch = Decimal(96)
    return {"px": Decimal(1), "pt": inch / 72, "pc": inch / 6, "in": inch, "cm": inch / Decimal("2.54"), "mm": inch / Decimal("25.4"), "q": inch / Decimal("101.6"),
            "em": parent, "rem": root, "pct": parent / 100, "vw": vw / 100, "vh": vh / 100, "vmin": min(vw, vh) / 100, "vmax": max(vw, vh) / 100}, (root, parent, vw, vh)


@uc.engine
def css_typography_unit_converter(o, limits):
    slug = "css-typography-unit-converter"
    sig = uc.digits(o)
    f, t = uc.unit_opts(o, slug)
    v = uc.num(o, "value", "the value")
    per, (root, parent, vw, vh) = _css_px(o)
    px = v * per[f.key]
    out = px / per[t.key]
    ratio = per[f.key] / per[t.key]
    data = {"answer": f"{uc.fmt(out, sig)} {t.symbol}", "summary": f"{uc.fmt(v, sig)} {f.symbol} = {uc.fmt(out, sig)} {t.symbol}", "quantity": "CSS length", "value": uc.fmt(v, sig),
            "from": f.name, "to": t.name, "converted": uc.fmt(out, sig), "factor": f"1 {f.symbol} = {uc.fmt(ratio, 15)} {t.symbol}",
            "formula": f"{uc.fmt(v, sig)} {f.symbol} × {uc.fmt(ratio, 15)} = {uc.fmt(out, sig)} {t.symbol}", "baseUnit": "pixel (px)", "inBaseUnit": f"{uc.fmt(px, sig)} px",
            "context": f"rem = {uc.fmt(root)} px, em and % = {uc.fmt(parent)} px, viewport = {uc.fmt(vw)} × {uc.fmt(vh)} px",
            "note": "Absolute CSS units follow the web standard (1 in = 96 px = 72 pt), so cm, mm and in are not guaranteed to match a physical ruler on screen."}
    if o.bool("all_units", True):
        data["allUnits"] = [{"unit": u.label, "symbol": u.symbol, "value": uc.fmt(px / per[u.key], sig)} for u in uc.units(slug)]
    return cc.report(slug, data, limits)


# ------------------------------------------------------------------------------------------------------------ DPI / PPI
_INCH_PER = {"px": None, "in": Decimal(1), "cm": 1 / Decimal("2.54"), "mm": 1 / Decimal("25.4"), "pt": Decimal(1) / 72}
MAX_DPI = Decimal(100000)


def _gcd(a: int, b: int) -> int:
    while b:
        a, b = b, a % b
    return a


@uc.engine
def resolution_dpi_ppi_converter(o, limits):
    slug = "resolution-dpi-ppi-converter"
    sig = uc.digits(o)
    mode = o.str("mode", "convert")
    if mode not in ("convert", "screen_ppi"):
        raise uc.err("INVALID_UNIT", "Unknown mode. Choose 'convert' (pixels, inches, cm at a DPI) or 'screen_ppi' (pixel density of a screen).")
    if mode == "screen_ppi":
        w = uc.positive(o, "width_px", "the screen width in pixels", hi=100000)
        h = uc.positive(o, "height_px", "the screen height in pixels", hi=100000)
        d = uc.positive(o, "diagonal_in", "the screen diagonal in inches", hi=1000)
        diag_px = (w * w + h * h).sqrt()
        ppi = diag_px / d
        width_in = w / ppi
        height_in = h / ppi
        ratio = ""
        if w == w.to_integral_value() and h == h.to_integral_value():
            g = _gcd(int(w), int(h))
            ratio = f"{int(w) // g}:{int(h) // g}"
        data = {"answer": f"{uc.fmt(ppi, sig)} PPI", "summary": f"{uc.fmt(w)} × {uc.fmt(h)} px on a {uc.fmt(d)} in screen = {uc.fmt(ppi, sig)} PPI", "mode": "Screen pixel density (PPI)",
                "ppi": uc.fmt(ppi, sig), "megapixels": uc.fmt(w * h / uc.ev("1000000"), sig), "aspectRatio": ratio or "-", "physicalWidthInches": uc.fmt(width_in, sig),
                "physicalHeightInches": uc.fmt(height_in, sig), "physicalWidthCm": uc.fmt(width_in * uc.ev("2.54"), sig), "physicalHeightCm": uc.fmt(height_in * uc.ev("2.54"), sig),
                "pixelPitchMm": uc.fmt(uc.ev("25.4") / ppi, sig), "formula": "PPI = √(width² + height²) ÷ diagonal"}
        return cc.report(slug, data, limits)
    dpi = uc.positive(o, "dpi", "the resolution (DPI or PPI)", default=300, hi=MAX_DPI)
    f, t = uc.unit_opts(o, slug)
    v = uc.num(o, "value", "the value")
    if v < 0:
        raise uc.err("INVALID_RANGE", "A length cannot be negative.")
    per = dict(_INCH_PER)
    per["px"] = 1 / dpi
    inches = v * per[f.key]
    out = inches / per[t.key]
    ratio = per[f.key] / per[t.key]
    data = {"answer": f"{uc.fmt(out, sig)} {t.symbol}", "summary": f"{uc.fmt(v, sig)} {f.symbol} at {uc.fmt(dpi)} DPI = {uc.fmt(out, sig)} {t.symbol}", "quantity": "Print length", "mode": "Convert at a DPI",
            "value": uc.fmt(v, sig), "from": f.name, "to": t.name, "converted": uc.fmt(out, sig), "dpi": uc.fmt(dpi), "factor": f"1 {f.symbol} = {uc.fmt(ratio, 15)} {t.symbol} at {uc.fmt(dpi)} DPI",
            "formula": f"{uc.fmt(v, sig)} {f.symbol} × {uc.fmt(ratio, 15)} = {uc.fmt(out, sig)} {t.symbol}", "baseUnit": "inch (in)", "inBaseUnit": f"{uc.fmt(inches, sig)} in",
            "note": "Pixels = inches × DPI. Print at 300 DPI for sharp photos; 72 or 96 PPI is typical for screens."}
    if o.bool("all_units", True):
        data["allUnits"] = [{"unit": u.label, "symbol": u.symbol, "value": uc.fmt(inches / per[u.key], sig)} for u in uc.units(slug)]
    return cc.report(slug, data, limits)
