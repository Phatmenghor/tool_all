"""Mixing and adjustments (5 tools): mixer / blend modes, invert and complement, brightness and saturation, Kelvin, rgba flattening."""
from __future__ import annotations

import math

from . import color_common as cm
from .color_common import (Color, engine, err, ival, fval, choice, flag, text, report, parse_color, color_opt, hex_of, rgb_str, rgb_to_hsl, hsl_to_color, mix_in, SPACES, mk, rgb01, from01,
                           clamp, byte, nearest_name)


def _hsl_str(c: Color) -> str:
    h, s, l = rgb_to_hsl(c)
    return f"hsl({round(h)}, {round(s * 100)}%, {round(l * 100)}%)"


def _blend(mode: str, cb: float, cs: float) -> float:
    if mode == "multiply":
        return cb * cs
    if mode == "screen":
        return cb + cs - cb * cs
    if mode == "overlay":
        return 2 * cb * cs if cb <= 0.5 else 1 - 2 * (1 - cb) * (1 - cs)
    if mode == "darken":
        return min(cb, cs)
    if mode == "lighten":
        return max(cb, cs)
    if mode == "difference":
        return abs(cb - cs)
    return cs


@engine
def color_mixer_blender(o, limits):
    a = color_opt(o, "color_a", None, "first colour")
    b = color_opt(o, "color_b", None, "second colour")
    mode = choice(o, "mode", ("mix", "multiply", "screen", "overlay", "darken", "lighten", "difference"), "mix")
    space = choice(o, "space", SPACES, "srgb")
    pct = fval(o, "amount", "amount of the second colour (%)", 50, 0, 100)
    steps = ival(o, "steps", "steps in the table", 5, 2, 25)
    t = pct / 100
    if mode == "mix":
        res = mix_in(space, a, b, t)
        rows = [{"step": i + 1, "secondColorPercent": round(i / (steps - 1) * 100, 1), "hex": hex_of(mix_in(space, a, b, i / (steps - 1)))} for i in range(steps)]
        how = f"Mixed in {space}: {round((1 - t) * 100, 1)}% first colour and {pct:g}% second colour."
    else:
        ra, rb = rgb01(a), rgb01(b)
        blended = [_blend(mode, x, y) for x, y in zip(ra, rb)]
        res = from01(*[x + (m - x) * t for x, m in zip(ra, blended)])
        rows = [{"step": 1, "secondColorPercent": 100.0, "hex": hex_of(from01(*blended))}]
        how = f"Blend mode {mode} with the first colour as the backdrop and the second as the top layer, at {pct:g}% strength."
    return report("color-mixer-blender", {"answer": hex_of(res), "firstColor": hex_of(a), "secondColor": hex_of(b), "mode": mode, "rgb": rgb_str(res), "hsl": _hsl_str(res), "explanation": how, "steps": rows}, limits)


@engine
def color_inverter_complement(o, limits):
    c = color_opt(o, "color", None, "colour")
    h, s, l = rgb_to_hsl(c)
    inv = mk(255 - c.r, 255 - c.g, 255 - c.b)
    comp = hsl_to_color(h + 180, s, l)
    inv_l = hsl_to_color(h, s, 1 - l)
    y = int(round(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b))
    gray = mk(y, y, y)
    rows = [{"kind": "Original", "hex": hex_of(c)}, {"kind": "Inverted (255 - each channel)", "hex": hex_of(inv)}, {"kind": "Complement (opposite hue)", "hex": hex_of(comp)},
            {"kind": "Inverted lightness (same hue)", "hex": hex_of(inv_l)}, {"kind": "Grayscale", "hex": hex_of(gray)}]
    return report("color-inverter-complement", {"answer": hex_of(inv), "original": hex_of(c), "inverted": hex_of(inv), "complement": hex_of(comp), "complementHue": round((h + 180) % 360, 1), "results": rows}, limits)


@engine
def color_brightness_saturation_adjuster(o, limits):
    c = color_opt(o, "color", None, "colour")
    br = fval(o, "brightness", "brightness change (%)", 0, -100, 100)
    sa = fval(o, "saturation", "saturation change (%)", 0, -100, 100)
    hu = fval(o, "hue_shift", "hue shift (degrees)", 0, -180, 180)
    h, s, l = rgb_to_hsl(c)
    nl = clamp(l + br / 100 * (1 - l if br > 0 else l))
    ns = clamp(s + sa / 100 * (1 - s if sa > 0 else s))
    out = hsl_to_color(h + hu, ns, nl, c.a)
    rows = [{"version": "Before", "hex": hex_of(c), "hsl": _hsl_str(c)}, {"version": "After", "hex": hex_of(out), "hsl": _hsl_str(out)}]
    return report("color-brightness-saturation-adjuster", {"answer": hex_of(out), "original": hex_of(c), "adjusted": hex_of(out), "brightnessChange": f"{br:g}%", "saturationChange": f"{sa:g}%", "hueShift": f"{hu:g} degrees",
                  "note": "Brightness and saturation move the colour that percent of the way towards full (or none) in HSL.", "comparison": rows}, limits)


def kelvin_to_color(k: float) -> Color:
    """Tanner Helland's approximation of a black-body colour (good from about 1,000 K to 40,000 K)."""
    t = k / 100
    r = 255 if t <= 66 else 329.698727446 * (t - 60) ** -0.1332047592
    g = 99.4708025861 * math.log(t) - 161.1195681661 if t <= 66 else 288.1221695283 * (t - 60) ** -0.0755148492
    b = 255 if t >= 66 else 0 if t <= 19 else 138.5177312231 * math.log(t - 10) - 305.0447927307
    return mk(clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255))


def color_to_cct(c: Color) -> float:
    x, y, z = cm.xyz_of(c)
    tot = x + y + z
    if tot <= 0:
        raise err("INVALID_COLOR", "Black has no colour temperature. Pick a lighter colour.")
    xc, yc = x / tot, y / tot
    n = (xc - 0.3320) / (0.1858 - yc)
    return 449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33


@engine
def color_temperature_kelvin_converter(o, limits):
    mode = choice(o, "mode", ("kelvin_to_color", "color_to_kelvin"), "kelvin_to_color")
    if mode == "kelvin_to_color":
        k = fval(o, "kelvin", "colour temperature (Kelvin)", 6500, 1000, 40000)
        c = kelvin_to_color(k)
        feel = "Very warm (candle or fire)" if k < 2500 else "Warm white (incandescent)" if k < 3500 else "Neutral white" if k < 5000 else "Daylight" if k < 7000 else "Cool daylight / overcast sky" if k < 10000 else "Blue sky"
        ref = [{"kelvin": kk, "source": nm, "hex": hex_of(kelvin_to_color(kk))} for kk, nm in ((1900, "Candle flame"), (2700, "Warm white bulb"), (4000, "Cool white bulb"), (5000, "Horizon daylight"), (6500, "Noon daylight"), (9000, "Overcast sky"))]
        return report("color-temperature-kelvin-converter", {"answer": hex_of(c), "kelvin": round(k), "rgb": rgb_str(c), "feeling": feel, "method": "Black-body approximation (Tanner Helland), accurate for 1,000 to 40,000 K.", "reference": ref}, limits)
    c = color_opt(o, "color", None, "colour")
    k = color_to_cct(c)
    note = "Close to a black-body colour." if 1000 <= k <= 40000 else "This colour is far from the white-light curve, so the temperature is only a rough guide."
    return report("color-temperature-kelvin-converter", {"answer": f"{round(k):,} K", "color": hex_of(c), "kelvin": round(k), "method": "McCamy's formula on the CIE xy chromaticity (D65).", "note": note}, limits)


@engine
def alpha_rgba_to_hex_flattener(o, limits):
    fg = color_opt(o, "color", None, "colour with alpha")
    bg = color_opt(o, "background", "#FFFFFF", "background colour")
    if bg.a < 1:
        bg = Color(bg.r * bg.a + 255 * (1 - bg.a), bg.g * bg.a + 255 * (1 - bg.a), bg.b * bg.a + 255 * (1 - bg.a))
    a = fg.a
    flat = mk(fg.r * a + bg.r * (1 - a), fg.g * a + bg.g * (1 - a), fg.b * a + bg.b * (1 - a))
    return report("alpha-rgba-to-hex-flattener", {"answer": hex_of(flat), "foreground": hex_of(fg), "alphaPercent": round(a * 100, 2), "background": hex_of(bg), "hex8": cm.hex8_of(fg), "rgba": f"rgba({byte(fg.r)}, {byte(fg.g)}, {byte(fg.b)}, {round(a, 3):g})",
                  "flattened": hex_of(flat), "rgb": rgb_str(flat), "note": "The flattened colour looks the same as the transparent one when it is placed over that background."}, limits)
