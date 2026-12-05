"""Font & Typography Tools - group "type math" (6 tools): typography-scale-generator, fluid-typography-clamp-calculator, line-height-measure-calculator,
variable-font-css-previewer, font-size-contrast-readability-checker, kerning-tracking-letter-spacing-calculator.

Pure calculators: no files, no network. Formulas are written out in the results so they can be checked by hand."""
from __future__ import annotations

import re

from .font_common import (
    choice, contrast, engine, err, flag, fval, hex_of, ival, lines_in, parse_color, pretty, report, text,
)

RATIOS = {
    "minor-second": (1.067, "Minor second (1.067)"), "major-second": (1.125, "Major second (1.125)"), "minor-third": (1.2, "Minor third (1.2)"),
    "major-third": (1.25, "Major third (1.25)"), "perfect-fourth": (1.333, "Perfect fourth (1.333)"), "augmented-fourth": (1.414, "Augmented fourth (1.414)"),
    "perfect-fifth": (1.5, "Perfect fifth (1.5)"), "golden-ratio": (1.618, "Golden ratio (1.618)"), "octave": (2.0, "Octave (2)"), "custom": (0.0, "Custom"),
}
UP_NAMES = ["base", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl", "8xl", "9xl"]
DOWN_NAMES = ["base", "sm", "xs", "2xs", "3xs", "4xs"]


def suggest_line_height(size: float, kind: str = "body", measure: float = 66.0, family: str = "sans") -> float:
    """Line height as a unitless number. Body text gets tighter as it gets bigger; long lines need more leading; headings are set tight."""
    if kind == "heading":
        lh = 1.3 - size * 0.003
        lo, hi = 1.05, 1.25
    else:
        lh = 1.75 - size * 0.0125
        lo, hi = 1.1, 1.7
        if kind == "caption":
            lh += 0.05
        lh += max(-0.08, min(0.08, (measure - 66.0) / 66.0 * 0.1))
        if family == "mono":
            lh += 0.05
    return round(max(lo, min(hi, lh)), 2)


# ---------------------------------------------------------------------------------------------------------------------------- typography scale
@engine
def typography_scale_generator(o, limits):
    base = fval(o, "base", "base size (px)", 16, 8, 48)
    key = choice(o, "ratio", list(RATIOS), "major-third")
    ratio = RATIOS[key][0]
    if key == "custom":
        ratio = fval(o, "custom_ratio", "custom ratio", 1.25, 1.01, 3)
    up = ival(o, "steps_up", "steps up", 6, 0, 10)
    down = ival(o, "steps_down", "steps down", 2, 0, 5)
    root = fval(o, "root", "root font size (px)", 16, 8, 32)
    digits = ival(o, "decimals", "decimal places", 2, 0, 4)
    prefix = text(o, "prefix", "text", 30) or "text"
    if not re.fullmatch(r"[A-Za-z][A-Za-z0-9-]{0,29}", prefix):
        raise err("INVALID_OPTION", "The variable prefix must start with a letter and use letters, numbers and dashes only.")
    rows = []
    for step in range(-down, up + 1):
        size = base * ratio ** step
        name = DOWN_NAMES[-step] if step < 0 else UP_NAMES[step]
        rows.append({"step": step, "name": name, "px": round(size, digits), "rem": round(size / root, 4), "lineHeight": suggest_line_height(size, "heading" if step >= 3 else "body")})
    css = ":root {\n" + "\n".join(f"  --{prefix}-{r['name']}: {pretty(r['rem'])}rem; /* {pretty(r['px'], digits)}px */" for r in rows) + "\n}"
    tw = "fontSize: {\n" + "\n".join(f"  '{r['name']}': ['{pretty(r['rem'])}rem', {{ lineHeight: '{r['lineHeight']}' }}]," for r in rows) + "\n}"
    scss = "\n".join(f"${prefix}-{r['name']}: {pretty(r['rem'])}rem;" for r in rows)
    small, large = rows[0], rows[-1]
    return report("typography-scale-generator", {
        "answer": f"{pretty(base)}px x {pretty(ratio)} scale: {pretty(small['px'], digits)}px to {pretty(large['px'], digits)}px",
        "base": f"{pretty(base)}px", "ratio": ratio, "ratioName": RATIOS[key][1], "steps": len(rows), "rootFontSize": f"{pretty(root)}px",
        "formula": "size = base x ratio ^ step (rem = size / root font size)",
        "scale": rows, "cssVariables": css, "tailwindConfig": tw, "scssVariables": scss,
    }, limits)


# ---------------------------------------------------------------------------------------------------------------------------- fluid clamp
@engine
def fluid_typography_clamp_calculator(o, limits):
    min_vw = fval(o, "min_viewport", "minimum viewport (px)", 320, 200, 4000)
    max_vw = fval(o, "max_viewport", "maximum viewport (px)", 1280, 300, 8000)
    root = fval(o, "root", "root font size (px)", 16, 8, 32)
    if max_vw <= min_vw:
        raise err("INVALID_RANGE", "The maximum viewport must be wider than the minimum viewport.")
    prop = choice(o, "property", ["font-size", "line-height", "margin", "padding", "gap", "width"], "font-size")
    raw = lines_in(o, "sizes", "size", min_n=1, max_n=12)
    rows, css = [], []
    for ln in raw:
        m = re.fullmatch(r"(?:([A-Za-z][A-Za-z0-9_-]{0,23})\s*[:\s]\s*)?(\d+(?:\.\d+)?)(?:px)?\s*[,\s-]+\s*(\d+(?:\.\d+)?)(?:px)?", ln)
        if not m:
            raise err("INVALID_RANGE", f"'{ln[:40]}' is not a size line. Write a name, then the smallest and largest size in px, for example: h1 32 56")
        name = m.group(1) or f"size-{len(rows) + 1}"
        lo, hi = float(m.group(2)), float(m.group(3))
        if lo <= 0 or hi <= 0 or lo > 1000 or hi > 1000:
            raise err("INVALID_RANGE", "Sizes must be between 0 and 1,000 px.")
        if hi < lo:
            raise err("INVALID_RANGE", f"On '{name}' the largest size ({pretty(hi)}px) is smaller than the smallest ({pretty(lo)}px).")
        slope = (hi - lo) / (max_vw - min_vw)
        intercept = lo - slope * min_vw
        pref = f"{pretty(intercept / root)}rem + {pretty(slope * 100)}vw" if intercept >= 0 else f"{pretty(slope * 100)}vw - {pretty(-intercept / root)}rem"
        clamp = f"clamp({pretty(lo / root)}rem, {pref}, {pretty(hi / root)}rem)"
        mid = (min_vw + max_vw) / 2
        rows.append({"name": name, "minPx": lo, "maxPx": hi, "clamp": clamp, "slopeVw": round(slope * 100, 4), "interceptRem": round(intercept / root, 4),
                     "at320": round(max(lo, min(hi, intercept + slope * 320)), 2), "atMiddle": round(max(lo, min(hi, intercept + slope * mid)), 2), "at1920": round(max(lo, min(hi, intercept + slope * 1920)), 2)})
        css.append(f"  {prop}: {clamp};")
    return report("fluid-typography-clamp-calculator", {
        "answer": rows[0]["clamp"], "property": prop, "viewportRange": f"{pretty(min_vw)}px to {pretty(max_vw)}px", "rootFontSize": f"{pretty(root)}px",
        "formula": "slope = (max - min) / (max viewport - min viewport); preferred = (min - slope x min viewport) + slope x 100vw; clamp(min, preferred, max)",
        "note": "The size grows smoothly between the two viewports and stays at the minimum below and at the maximum above. Using rem keeps it respecting the user's browser font size.",
        "sizes": rows, "css": ".fluid {\n" + "\n".join(css) + "\n}",
    }, limits)


# ---------------------------------------------------------------------------------------------------------------------------- line height and measure
AVG_CHAR_EM = {"sans": 0.50, "serif": 0.48, "mono": 0.60}


def _band(v: float, ideal: tuple[float, float], ok: tuple[float, float], low: float = 45) -> float:
    if ideal[0] <= v <= ideal[1]:
        return 100.0
    if ok[0] <= v <= ok[1]:
        return 75.0
    return low


@engine
def line_height_measure_calculator(o, limits):
    size = fval(o, "font_size", "font size (px)", 16, 8, 120)
    kind = choice(o, "content", ["body", "heading", "caption"], "body")
    family = choice(o, "family", list(AVG_CHAR_EM), "sans")
    measure = fval(o, "measure", "line length (characters)", 66, 20, 120)
    given_lh = fval(o, "line_height", "your line height (0 = suggest one)", 0, 0, 4)
    width = fval(o, "column_width", "column width (px, 0 = not set)", 0, 0, 4000)
    ideal_lh = suggest_line_height(size, kind, measure, family)
    lh = given_lh or ideal_lh
    em_per_char = AVG_CHAR_EM[family]
    cpl = width / (size * em_per_char) if width else measure
    size_score = 100.0 if 16 <= size <= 20 else 80.0 if 14 <= size < 16 or 20 < size <= 24 else 55.0 if 12 <= size < 14 else 30.0 if size < 12 else 70.0
    if kind == "heading":
        size_score = 100.0
    measure_score = _band(cpl, (45, 75), (35, 85), 20 if cpl < 25 or cpl > 100 else 45) if kind != "heading" else 100.0
    lh_score = 100.0 if abs(lh - ideal_lh) <= 0.1 else 80.0 if abs(lh - ideal_lh) <= 0.2 else 50.0
    score = round(0.35 * size_score + 0.40 * measure_score + 0.25 * lh_score)
    grade = "Excellent" if score >= 85 else "Good" if score >= 70 else "Fair" if score >= 50 else "Poor"
    tips = []
    if size < 16 and kind == "body":
        tips.append({"check": "Font size", "result": f"{pretty(size)}px is small for body text", "tip": "Use 16px or more for paragraphs."})
    if cpl > 75:
        tips.append({"check": "Line length", "result": f"about {round(cpl)} characters per line", "tip": "Lines over 75 characters are tiring to read. Narrow the column to about 66ch."})
    elif cpl < 45 and kind != "heading":
        tips.append({"check": "Line length", "result": f"about {round(cpl)} characters per line", "tip": "Very short lines break reading rhythm. Widen the column to 45 to 75 characters."})
    if given_lh and abs(lh - ideal_lh) > 0.2:
        tips.append({"check": "Line height", "result": f"{pretty(lh)} instead of about {pretty(ideal_lh)}", "tip": "Move the line height closer to the suggestion."})
    if not tips:
        tips.append({"check": "All checks", "result": "No problems found", "tip": "Size, line length and line height are in the comfortable range."})
    px_width = round(measure * size * em_per_char)
    css = f"font-size: {pretty(size / 16)}rem; /* {pretty(size)}px */\nline-height: {pretty(lh)};\nmax-width: {round(measure)}ch; /* about {px_width}px */"
    return report("line-height-measure-calculator", {
        "answer": f"line-height: {pretty(ideal_lh)}; max-width: {round(measure)}ch", "recommendedLineHeight": ideal_lh, "lineHeightPx": round(ideal_lh * size, 2),
        "recommendedMeasureCh": round(measure), "approxColumnWidthPx": px_width, "charactersPerLine": round(cpl, 1), "readabilityScore": score, "grade": grade,
        "formula": "line height = 1.75 - 0.0125 x size (body), longer lines get a little more; average character width = 0.5em (sans), 0.48em (serif), 0.6em (mono)",
        "scoreParts": [{"part": "Font size", "score": size_score, "weight": "35%"}, {"part": "Line length", "score": measure_score, "weight": "40%"}, {"part": "Line height", "score": lh_score, "weight": "25%"}],
        "checks": tips, "css": css,
    }, limits)


# ---------------------------------------------------------------------------------------------------------------------------- variable font axes
AXES = {"wght": ("Weight", 1, 1000, "font-weight"), "wdth": ("Width", 1, 1000, "font-stretch"), "slnt": ("Slant", -90, 90, "font-style"),
        "opsz": ("Optical size", 1, 1200, "font-optical-sizing"), "ital": ("Italic", 0, 1, "font-style")}


@engine
def variable_font_css_previewer(o, limits):
    lines = lines_in(o, "axes", "axis", min_n=1, max_n=16)
    seen: dict[str, float] = {}
    rows = []
    for ln in lines:
        m = re.fullmatch(r"[\"']?([A-Za-z0-9]{4})[\"']?\s*[:=\s]\s*(-?\d+(?:\.\d+)?)", ln)
        if not m:
            raise err("INVALID_OPTION", f"'{ln[:40]}' is not an axis line. Write a 4-letter axis tag and a number, for example: wght 650")
        tag, val = m.group(1), float(m.group(2))
        if tag in seen:
            raise err("INVALID_OPTION", f"The axis '{tag}' is listed twice.")
        if tag in AXES:
            name, lo, hi, _ = AXES[tag]
            if not lo <= val <= hi:
                raise err("INVALID_RANGE", f"The {name.lower()} axis '{tag}' must be between {lo:g} and {hi:g}.")
        elif tag != tag.upper():
            raise err("INVALID_OPTION", f"'{tag}' is not a registered axis. Custom axes use 4 UPPERCASE letters, for example GRAD.")
        elif abs(val) > 100000:
            raise err("INVALID_RANGE", "Axis values must be between -100,000 and 100,000.")
        seen[tag] = val
        rows.append({"axis": tag, "meaning": AXES[tag][0] if tag in AXES else "Custom axis", "value": val, "registered": "Yes" if tag in AXES else "No"})
    fvs = "font-variation-settings: " + ", ".join(f'"{t}" {pretty(v)}' for t, v in seen.items()) + ";"
    hi_css = []
    if "wght" in seen:
        hi_css.append(f"font-weight: {pretty(seen['wght'])};")
    if "wdth" in seen:
        hi_css.append(f"font-stretch: {pretty(seen['wdth'])}%;")
    if seen.get("ital", 0) >= 1:
        hi_css.append("font-style: italic;")
    elif "slnt" in seen and seen["slnt"] != 0:
        hi_css.append(f"font-style: oblique {pretty(-seen['slnt'])}deg;")
    if "opsz" in seen:
        hi_css.append(f"font-optical-sizing: auto; /* or font-variation-settings \"opsz\" {pretty(seen['opsz'])} */")
    face = []
    if "wght" in seen:
        face.append("  font-weight: 100 900; /* the range your font file supports */")
    if "wdth" in seen:
        face.append("  font-stretch: 75% 125%; /* the range your font file supports */")
    return report("variable-font-css-previewer", {
        "answer": fvs, "axes": len(rows), "axisTable": rows, "fontVariationSettings": fvs, "highLevelCss": "\n".join(hi_css) or "No high-level property exists for these axes. Use font-variation-settings.",
        "fontFaceRanges": "@font-face {\n  font-family: \"My Variable Font\";\n  src: url(\"/fonts/MyFont-VF.woff\") format(\"woff\");\n" + "\n".join(face) + "\n}" if face else "Add a wght or wdth axis to see the @font-face ranges.",
        "note": "Prefer the high-level properties (font-weight, font-stretch, font-style) when they exist: they cascade and inherit. Use font-variation-settings for custom axes only, because it replaces every axis it does not mention.",
    }, limits)


# ---------------------------------------------------------------------------------------------------------------------------- readability
@engine
def font_size_contrast_readability_checker(o, limits):
    size = fval(o, "font_size", "font size (px)", 16, 4, 300)
    weight = ival(o, "weight", "font weight", 400, 100, 900)
    fg = parse_color(o.raw.get("text_color") or "#595959", "text color")
    bg = parse_color(o.raw.get("background") or "#FFFFFF", "background color")
    if bg.a < 1:
        raise err("INVALID_COLOR", "The background must be a solid colour (no transparency).")
    if fg.a < 1:
        fg = type(fg)(fg.r * fg.a + bg.r * (1 - fg.a), fg.g * fg.a + bg.g * (1 - fg.a), fg.b * fg.a + bg.b * (1 - fg.a), 1.0)
    ratio = contrast(fg, bg)
    large = size >= 24 or (size >= 18.66 and weight >= 700)
    need_aa, need_aaa = (3.0, 4.5) if large else (4.5, 7.0)
    aa, aaa = ratio >= need_aa, ratio >= need_aaa
    rows = [
        {"level": "AA", "required": f"{need_aa:g}:1", "yourRatio": f"{ratio:.2f}:1", "result": "Pass" if aa else "Fail"},
        {"level": "AAA", "required": f"{need_aaa:g}:1", "yourRatio": f"{ratio:.2f}:1", "result": "Pass" if aaa else "Fail"},
        {"level": "AA non-text (icons, borders)", "required": "3:1", "yourRatio": f"{ratio:.2f}:1", "result": "Pass" if ratio >= 3 else "Fail"},
    ]
    advice = "Passes AAA." if aaa else "Passes AA but not AAA." if aa else f"Fails AA. Make the text darker or the background lighter until the ratio reaches {need_aa:g}:1."
    return report("font-size-contrast-readability-checker", {
        "answer": f"{ratio:.2f}:1 - {'AAA' if aaa else 'AA' if aa else 'Fails WCAG'}", "contrastRatio": round(ratio, 2), "textClass": "Large text" if large else "Normal text",
        "textColor": hex_of(fg), "background": hex_of(bg), "fontSize": f"{pretty(size)}px ({pretty(size * 0.75)}pt)", "fontWeight": weight, "advice": advice,
        "rule": "WCAG 2.x: large text is 24px (18pt) or bigger, or 18.66px (14pt) or bigger in bold (700+). Large text needs 3:1 (AA) and 4.5:1 (AAA); normal text needs 4.5:1 and 7:1.",
        "checks": rows,
    }, limits)


# ---------------------------------------------------------------------------------------------------------------------------- tracking
@engine
def kerning_tracking_letter_spacing_calculator(o, limits):
    mode = choice(o, "from", ["tracking", "em", "px", "percent"], "tracking")
    size = fval(o, "font_size", "font size (px)", 16, 1, 1000)
    value = fval(o, "value", "value", 50, -1000, 1000)
    if mode == "tracking":
        em = value / 1000
    elif mode == "em":
        em = value
    elif mode == "px":
        em = value / size
    else:
        em = value / 100
    if abs(em) > 5:
        raise err("INVALID_RANGE", "That letter-spacing is larger than 5em, which is beyond a sensible value.")
    px = em * size
    sizes = [12, 14, 16, 18, 24, 32, 48, 64, 96]
    rows = [{"fontSizePx": s, "letterSpacingPx": round(em * s, 3), "letterSpacingEm": round(em, 4)} for s in sizes]
    return report("kerning-tracking-letter-spacing-calculator", {
        "answer": f"letter-spacing: {pretty(em)}em", "cssEm": f"letter-spacing: {pretty(em)}em;", "cssPx": f"letter-spacing: {pretty(px, 3)}px; /* at {pretty(size)}px */",
        "trackingUnits": round(em * 1000, 2), "figmaPercent": f"{pretty(em * 100, 2)}%", "em": round(em, 5), "pixelsAtThisSize": round(px, 3),
        "formula": "1 em = the font size. Tracking units (Adobe, Sketch) are 1/1000 em, so 50 = 0.05em. Figma uses a percent of the font size.",
        "advice": "Use em, not px, so spacing scales with the text. Tighten large headings (about -10 to -30) and loosen small capitals (about +50 to +100).",
        "bySize": rows,
    }, limits)
