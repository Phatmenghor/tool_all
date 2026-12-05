"""Colour spaces and print (5 tools): OKLCH / OKLab, Lab / LCH, HSV / HSB, CMYK ink coverage, Delta E."""
from __future__ import annotations

from . import color_common as cm
from .color_common import Color, engine, err, ival, fval, choice, flag, text, report, color_opt, hex_of, rgb_str, rgb_to_hsl, rgb_to_hsv, rgb_to_cmyk, hsl_to_color


def _f(v, n=4):
    return f"{v:.{n}f}".rstrip("0").rstrip(".") if "." in f"{v:.{n}f}" else f"{v:.{n}f}"


def _gamut(c: Color) -> dict:
    return {"gamutNote": "The input was outside the sRGB range, so it was moved to the nearest sRGB colour. The values below are for that colour."} if c.clipped else {}


@engine
def oklch_oklab_color_converter(o, limits):
    c = color_opt(o, "color", None, "colour")
    L, a, b = cm.rgb_to_oklab(c)
    _, ch, hh = cm.lab_to_lch(L, a, b)
    digits = ival(o, "digits", "decimal places", 4, 1, 8)
    rows = [{"format": "OKLCH", "css": f"oklch({L:.{digits}f} {ch:.{digits}f} {hh:.2f})", "l": round(L, digits), "c": round(ch, digits), "h": round(hh, 2)},
            {"format": "OKLab", "css": f"oklab({L:.{digits}f} {a:.{digits}f} {b:.{digits}f})", "l": round(L, digits), "c": round(a, digits), "h": round(b, digits)}]
    data = {"answer": rows[0]["css"], "color": hex_of(c), "oklch": rows[0]["css"], "oklab": rows[1]["css"], "lightness": round(L * 100, 2), "chroma": round(ch, digits), "hue": round(hh, 2), "rgb": rgb_str(c), **_gamut(c),
            "note": "OKLCH and OKLab are perceptual spaces: equal changes in lightness look equal. In the table the columns are L, a and b for OKLab, and L, chroma and hue for OKLCH.", "formats": [{"format": r["format"], "css": r["css"]} for r in rows]}
    return report("oklch-oklab-color-converter", data, limits)


@engine
def lab_lch_color_converter(o, limits):
    c = color_opt(o, "color", None, "colour")
    wp = choice(o, "white_point", ("d50", "d65"), "d50")
    digits = ival(o, "digits", "decimal places", 2, 0, 6)
    L, a, b = cm.rgb_to_lab(c, wp)
    _, ch, hh = cm.lab_to_lch(L, a, b)
    data = {"answer": f"lab({L:.{digits}f} {a:.{digits}f} {b:.{digits}f})", "color": hex_of(c), "whitePoint": wp.upper() + (" (used by CSS lab())" if wp == "d50" else " (used by most online calculators)"), "lab": f"lab({L:.{digits}f} {a:.{digits}f} {b:.{digits}f})",
            "lch": f"lch({L:.{digits}f} {ch:.{digits}f} {hh:.{digits}f})", "L": round(L, digits), "a": round(a, digits), "b": round(b, digits), "chroma": round(ch, digits), "hue": round(hh, digits), "rgb": rgb_str(c), **_gamut(c)}
    return report("lab-lch-color-converter", data, limits)


@engine
def hsv_hsb_color_converter(o, limits):
    c = color_opt(o, "color", None, "colour")
    hv, sv, v = rgb_to_hsv(c)
    hl, sl, ll = rgb_to_hsl(c)
    hw = (1 - sv) * v
    bk = 1 - v
    t = lambda x: f"{x:.1f}".rstrip("0").rstrip(".")
    data = {"answer": f"hsv({t(hv)}, {t(sv * 100)}%, {t(v * 100)}%)", "color": hex_of(c), "hsv": f"hsv({t(hv)}, {t(sv * 100)}%, {t(v * 100)}%)", "hsb": f"hsb({t(hv)}, {t(sv * 100)}%, {t(v * 100)}%)",
            "hsl": f"hsl({t(hl)}, {t(sl * 100)}%, {t(ll * 100)}%)", "hwb": f"hwb({t(hv)} {t(hw * 100)}% {t(bk * 100)}%)", "hue": round(hv, 1), "saturationHsv": round(sv * 100, 1), "valueBrightness": round(v * 100, 1),
            "rgb": rgb_str(c), **_gamut(c), "note": "HSV and HSB are the same thing: Photoshop and Figma call the third value Brightness, others call it Value."}
    return report("hsv-hsb-color-converter", data, limits)


@engine
def cmyk_ink_coverage_calculator(o, limits):
    c = color_opt(o, "color", None, "colour")
    limit = ival(o, "max_coverage", "ink limit (%)", 300, 100, 400)
    cy, ma, ye, k = rgb_to_cmyk(c)
    total = (cy + ma + ye + k) * 100
    ok = total <= limit
    rows = [{"ink": n, "percent": round(v * 100, 1)} for n, v in (("Cyan", cy), ("Magenta", ma), ("Yellow", ye), ("Black", k))]
    data = {"answer": f"cmyk({cy * 100:.0f}%, {ma * 100:.0f}%, {ye * 100:.0f}%, {k * 100:.0f}%)", "color": hex_of(c), "totalInkCoverage": round(total, 1), "inkLimit": limit, "withinLimit": "Yes" if ok else "No",
            "richBlack": "Yes" if k > 0.9 and (cy + ma + ye) > 0.3 else "No", **_gamut(c),
            "note": "This is the simple RGB-to-CMYK formula, so it is a quick guide. Real print colour depends on the paper, the ink and the printer profile. Ask your printer for their total ink limit (often 240% to 320%).", "inks": rows}
    return report("cmyk-ink-coverage-calculator", data, limits)


def _category(d: float) -> str:
    return "Not noticeable" if d < 1 else "Noticeable only at a close look" if d < 2 else "Noticeable at a glance" if d < 10 else "Clearly different" if d < 50 else "Almost opposite colours"


@engine
def color_difference_delta_e_calculator(o, limits):
    a = color_opt(o, "color_a", None, "first colour")
    b = color_opt(o, "color_b", None, "second colour")
    main = choice(o, "formula", ("ciede2000", "cie94", "cie76"), "ciede2000")
    la, lb = cm.rgb_to_lab(a), cm.rgb_to_lab(b)
    vals = {"cie76": cm.delta_e76(la, lb), "cie94": cm.delta_e94(la, lb), "ciede2000": cm.delta_e2000(la, lb)}
    names = {"cie76": "CIE76 (Delta E*ab)", "cie94": "CIE94 (graphic arts)", "ciede2000": "CIEDE2000"}
    rows = [{"formula": names[k], "deltaE": round(v, 3), "meaning": _category(v)} for k, v in vals.items()]
    return report("color-difference-delta-e-calculator", {"answer": f"{vals[main]:.2f} ({names[main]})", "firstColor": hex_of(a), "secondColor": hex_of(b), "deltaE": round(vals[main], 3), "formula": names[main],
                  "meaning": _category(vals[main]), "whitePoint": "D65", "labFirst": f"lab({la[0]:.2f} {la[1]:.2f} {la[2]:.2f})", "labSecond": f"lab({lb[0]:.2f} {lb[1]:.2f} {lb[2]:.2f})",
                  "note": "Below 1 most people cannot see a difference. Around 2 you notice it when the colours sit side by side. CIEDE2000 matches human vision best.", "allFormulas": rows}, limits)
