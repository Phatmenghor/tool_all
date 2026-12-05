"""Palettes and accessibility (7 tools): harmony, tints and shades, colour-vision simulation, readable text colour, CSS names, brand export, contrast matrix."""
from __future__ import annotations

import json
import re

from . import color_common as cm
from .color_common import (Color, engine, err, ival, fval, choice, flag, text, report, parse_color, color_opt, colors_list, hex_of, rgb_str, rgb_to_hsl, hsl_to_color,
                           contrast, mix_srgb, nearest_name, lin_of, from_lin)
from . import color_data as D


def _hsl_str(c: Color) -> str:
    h, s, l = rgb_to_hsl(c)
    return f"hsl({round(h)}, {round(s * 100)}%, {round(l * 100)}%)"


def _row(role: str, c: Color) -> dict:
    return {"role": role, "hex": hex_of(c), "rgb": rgb_str(c), "hsl": _hsl_str(c), "nearestName": nearest_name(c)[0][0]}


SCHEMES = {
    "complementary": [("Base", 0), ("Complement", 180)],
    "analogous": [("Left", -1), ("Base", 0), ("Right", 1)],
    "triadic": [("Base", 0), ("Triad 2", 120), ("Triad 3", 240)],
    "tetradic": [("Base", 0), ("Rectangle 2", 60), ("Rectangle 3", 180), ("Rectangle 4", 240)],
    "square": [("Base", 0), ("Square 2", 90), ("Square 3", 180), ("Square 4", 270)],
    "split-complementary": [("Base", 0), ("Split 1", 150), ("Split 2", 210)],
    "monochromatic": [],
}


@engine
def color_harmony_generator(o, limits):
    base = color_opt(o, "color", None, "base colour")
    scheme = choice(o, "scheme", tuple(SCHEMES), "triadic")
    angle = fval(o, "angle", "angle (degrees)", 30, 5, 90)
    h, s, l = rgb_to_hsl(base)
    rows = []
    if scheme == "monochromatic":
        for i, lv in enumerate((0.2, 0.35, 0.5, 0.65, 0.8)):
            rows.append(_row(f"Lightness {round(lv * 100)}%", hsl_to_color(h, s, lv)))
    elif scheme == "analogous":
        for role, k in SCHEMES[scheme]:
            rows.append(_row(role, hsl_to_color(h + k * angle, s, l)))
    else:
        for role, deg in SCHEMES[scheme]:
            rows.append(_row(role, hsl_to_color(h + deg, s, l)))
    return report("color-harmony-generator", {"answer": " ".join(r["hex"] for r in rows), "scheme": scheme, "base": hex_of(base), "baseHue": round(h, 1), "colors": len(rows), "palette": rows}, limits)


@engine
def tints_and_shades_generator(o, limits):
    base = color_opt(o, "color", None, "base colour")
    steps = ival(o, "steps", "steps on each side", 5, 1, 12)
    mode = choice(o, "mode", ("both", "tints", "shades"), "both")
    white, black = Color(255, 255, 255), Color(0, 0, 0)
    rows = []
    if mode in ("both", "shades"):
        for i in range(steps, 0, -1):
            t = i / (steps + 1)
            rows.append({"step": f"Shade {i}", "mixPercent": round(t * 100, 1), "hex": hex_of(mix_srgb(base, black, t)), "rgb": rgb_str(mix_srgb(base, black, t))})
    rows.append({"step": "Base", "mixPercent": 0.0, "hex": hex_of(base), "rgb": rgb_str(base)})
    if mode in ("both", "tints"):
        for i in range(1, steps + 1):
            t = i / (steps + 1)
            rows.append({"step": f"Tint {i}", "mixPercent": round(t * 100, 1), "hex": hex_of(mix_srgb(base, white, t)), "rgb": rgb_str(mix_srgb(base, white, t))})
    return report("tints-and-shades-generator", {"answer": " ".join(r["hex"] for r in rows), "base": hex_of(base), "steps": steps, "mode": mode,
                  "note": "A tint mixes the colour with white and a shade mixes it with black.", "scale": rows}, limits)


# Machado, Oliveira & Fernandes (2009), severity 1.0, applied in linear sRGB
_CVD = {
    "protanopia": ((0.152286, 1.052583, -0.204868), (0.114503, 0.786281, 0.099216), (-0.003882, -0.048116, 1.051998)),
    "deuteranopia": ((0.367322, 0.860646, -0.227968), (0.280085, 0.672501, 0.047413), (-0.011820, 0.042940, 0.968881)),
    "tritanopia": ((1.255528, -0.076749, -0.178779), (-0.078411, 0.930809, 0.147602), (0.004733, 0.691367, 0.303900)),
}
_CVD_LABEL = {"protanopia": "Protanopia (no red cones)", "deuteranopia": "Deuteranopia (no green cones)", "tritanopia": "Tritanopia (no blue cones)",
              "protanomaly": "Protanomaly (weak red)", "deuteranomaly": "Deuteranomaly (weak green)", "tritanomaly": "Tritanomaly (weak blue)", "achromatopsia": "Achromatopsia (no colour)"}


def simulate(c: Color, kind: str, severity: float = 1.0) -> Color:
    lin = lin_of(c)
    if kind == "achromatopsia":
        y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
        return from_lin(y, y, y, c.a)
    base = kind.replace("anomaly", "anopia")
    m = _CVD[base]
    out = []
    for i in range(3):
        full = sum(m[i][j] * lin[j] for j in range(3))
        out.append(lin[i] + (full - lin[i]) * severity)
    return from_lin(*[min(max(v, 0.0), 1.0) for v in out], c.a)


@engine
def color_blindness_simulator(o, limits):
    c = color_opt(o, "color", None, "colour")
    sev = fval(o, "severity", "severity (%) for the weak-cone types", 60, 10, 100) / 100
    rows = [{"type": "Normal vision", "hex": hex_of(c), "rgb": rgb_str(c), "changePercent": 0.0}]
    for kind in ("protanopia", "deuteranopia", "tritanopia", "protanomaly", "deuteranomaly", "tritanomaly", "achromatopsia"):
        s = simulate(c, kind, sev if kind.endswith("anomaly") else 1.0)
        d = cm.delta_e76(cm.rgb_to_lab(c), cm.rgb_to_lab(s))
        rows.append({"type": _CVD_LABEL[kind], "hex": hex_of(s), "rgb": rgb_str(s), "changePercent": round(min(d, 100), 1)})
    return report("color-blindness-simulator", {"answer": f"{hex_of(c)} as seen with protanopia: {rows[1]['hex']}, deuteranopia: {rows[2]['hex']}, tritanopia: {rows[3]['hex']}", "original": hex_of(c),
                  "severityForWeakTypes": f"{round(sev * 100)}%", "method": "Machado et al. (2009) matrices in linear RGB. A simulation is a guide, not a medical test.", "simulations": rows}, limits)


LEVELS = {"aa": ("AA normal text", 4.5), "aa-large": ("AA large text", 3.0), "aaa": ("AAA normal text", 7.0), "aaa-large": ("AAA large text", 4.5)}


@engine
def accessible_text_color_finder(o, limits):
    bg = color_opt(o, "background", None, "background colour")
    level = choice(o, "level", tuple(LEVELS), "aa")
    need = LEVELS[level][1]
    white, black = Color(255, 255, 255), Color(0, 0, 0)
    cw, cb = contrast(white, bg), contrast(black, bg)
    best = (white, cw) if cw >= cb else (black, cb)
    rows = [{"candidate": "White", "hex": "#FFFFFF", "ratio": round(cw, 2), "passes": "Yes" if cw >= need else "No"}, {"candidate": "Black", "hex": "#000000", "ratio": round(cb, 2), "passes": "Yes" if cb >= need else "No"}]
    data = {"answer": hex_of(best[0]), "background": hex_of(bg), "level": LEVELS[level][0], "requiredRatio": need, "bestRatio": round(best[1], 2), "bestPasses": "Yes" if best[1] >= need else "No"}
    raw = o.raw.get("text_color")
    if raw is not None and str(raw).strip() != "":
        tc = parse_color(raw, "text colour")
        h, s, l = rgb_to_hsl(tc)
        cur = contrast(tc, bg)
        direction = -1 if cb >= cw else 1
        adj, steps = tc, 0
        while contrast(adj, bg) < need and steps < 200:
            steps += 1
            l2 = min(max(l + direction * steps * 0.005, 0.0), 1.0)
            adj = hsl_to_color(h, s, l2)
            if l2 in (0.0, 1.0):
                break
        ok = contrast(adj, bg) >= need
        data.update({"yourTextColor": hex_of(tc), "yourRatio": round(cur, 2), "yourPasses": "Yes" if cur >= need else "No", "suggestedTextColor": hex_of(adj), "suggestedRatio": round(contrast(adj, bg), 2),
                     "suggestionNote": "Same hue and saturation, only the lightness changed." if ok else "Even the lightest or darkest version of this hue cannot reach the target. Use black or white."})
        data["answer"] = hex_of(adj) if cur < need and ok else hex_of(tc) if cur >= need else hex_of(best[0])
        rows.append({"candidate": "Your colour", "hex": hex_of(tc), "ratio": round(cur, 2), "passes": "Yes" if cur >= need else "No"})
        if hex_of(adj) != hex_of(tc):
            rows.append({"candidate": "Adjusted", "hex": hex_of(adj), "ratio": round(contrast(adj, bg), 2), "passes": "Yes" if ok else "No"})
    data["candidates"] = rows
    return report("accessible-text-color-finder", data, limits)


@engine
def css_named_color_lookup(o, limits):
    q = text(o, "query", "", 80)
    n = ival(o, "matches", "number of matches", 5, 1, 20)
    if not q.strip():
        if flag(o, "list_all", False):
            rows = [{"name": k, "hex": hex_of(Color(*v)), "rgb": rgb_str(Color(*v))} for k, v in sorted(D.NAMED.items())]
            return report("css-named-color-lookup", {"answer": f"{len(rows)} CSS colour names", "count": len(rows), "names": rows}, limits)
        raise err("INVALID_COLOR", "Type a CSS colour name (like tomato) or any colour (like #FF6347) to look up.")
    low = q.strip().lower()
    if low in D.NAMED:
        c = Color(*D.NAMED[low])
        same = sorted(k for k, v in D.NAMED.items() if v == D.NAMED[low])
        rows = [{"name": k, "hex": hex_of(c), "rgb": rgb_str(c), "distance": 0.0} for k in same]
        return report("css-named-color-lookup", {"answer": hex_of(c), "query": low, "kind": "CSS name", "hex": hex_of(c), "rgb": rgb_str(c), "hsl": _hsl_str(c), "sameColorNames": ", ".join(same), "matches": rows}, limits)
    c = parse_color(q, "colour or CSS name")
    lab = cm.rgb_to_lab(c)
    ranked = sorted(D.UNIQUE.items(), key=lambda kv: cm.delta_e76(cm.rgb_to_lab(Color(*kv[1])), lab))[:n]
    rows = [{"name": k, "hex": hex_of(Color(*v)), "rgb": rgb_str(Color(*v)), "distance": round(cm.delta_e76(cm.rgb_to_lab(Color(*v)), lab), 2)} for k, v in ranked]
    return report("css-named-color-lookup", {"answer": rows[0]["name"], "query": hex_of(c), "kind": "Closest CSS names", "exactMatch": "Yes" if rows[0]["distance"] == 0 else "No", "matches": rows}, limits)


def _slug(name: str, i: int) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return s or f"color-{i}"


@engine
def brand_palette_export_generator(o, limits):
    items = colors_list(o, "colors", "colour", min_n=1, max_n=24)
    fmt = choice(o, "format", ("css", "scss", "tailwind", "json", "android"), "css")
    prefix = re.sub(r"[^a-z0-9-]", "", text(o, "prefix", "brand", 20).lower()) or "brand"
    used, entries = set(), []
    for i, (nm, c) in enumerate(items, 1):
        slug = _slug(nm or f"color-{i}", i)
        base, k = slug, 2
        while slug in used:
            slug, k = f"{base}-{k}", k + 1
        used.add(slug)
        entries.append((slug, c))
    if fmt == "css":
        code = ":root {\n" + "\n".join(f"  --{prefix}-{s}: {hex_of(c)};" for s, c in entries) + "\n}"
    elif fmt == "scss":
        code = "\n".join(f"${prefix}-{s}: {hex_of(c)};" for s, c in entries)
    elif fmt == "tailwind":
        code = "// tailwind.config.js\nmodule.exports = {\n  theme: {\n    extend: {\n      colors: {\n        " + f"{prefix}: " + "{\n" + "\n".join(f"          '{s}': '{hex_of(c)}'," for s, c in entries) + "\n        },\n      },\n    },\n  },\n};"
    elif fmt == "json":
        code = json.dumps({prefix: {s: {"value": hex_of(c), "type": "color"} for s, c in entries}}, indent=2)
    else:
        code = '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n' + "\n".join(f'    <color name="{prefix}_{s.replace("-", "_")}">{hex_of(c)}</color>' for s, c in entries) + "\n</resources>"
    rows = [{"name": s, "hex": hex_of(c), "rgb": rgb_str(c), "hsl": _hsl_str(c), "textOnIt": "Black" if contrast(Color(0, 0, 0), c) >= contrast(Color(255, 255, 255), c) else "White"} for s, c in entries]
    return report("brand-palette-export-generator", {"answer": f"{len(entries)} colours exported as {fmt}", "format": fmt, "prefix": prefix, "exportCode": code, "palette": rows}, limits)


@engine
def color_contrast_matrix_checker(o, limits):
    items = colors_list(o, "colors", "colour", min_n=2, max_n=12)
    rows, ok_aa, ok_aaa = [], 0, 0
    for i, (n1, fg) in enumerate(items):
        for j, (n2, bg) in enumerate(items):
            if i == j:
                continue
            r = contrast(fg, bg)
            aa, aaa = r >= 4.5, r >= 7
            ok_aa += aa
            ok_aaa += aaa
            rows.append({"text": hex_of(fg), "background": hex_of(bg), "ratio": round(r, 2), "aaNormal": "Pass" if aa else "Fail", "aaLarge": "Pass" if r >= 3 else "Fail", "aaaNormal": "Pass" if aaa else "Fail", "aaaLarge": "Pass" if r >= 4.5 else "Fail"})
    best = max(rows, key=lambda r: r["ratio"])
    return report("color-contrast-matrix-checker", {"answer": f"{ok_aa} of {len(rows)} pairs pass AA", "colors": len(items), "pairs": len(rows), "aaPairs": ok_aa, "aaaPairs": ok_aaa,
                  "bestPair": f"{best['text']} on {best['background']} ({best['ratio']}:1)", "matrix": rows}, limits)
