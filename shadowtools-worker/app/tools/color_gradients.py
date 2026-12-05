"""Gradients and swatches (5 tools): CSS gradients (CSS or PNG), gradient steps, mesh gradients (CSS or PNG), swatch cards (PNG or table), colour inspector."""
from __future__ import annotations

import math
import random
import re

from PIL import Image, ImageDraw, ImageFont

from . import color_common as cm
from .color_common import (Color, engine, err, ival, fval, choice, flag, text, report, parse_color, color_opt, colors_list, hex_of, rgb_str, rgb_to_hsl, rgb_to_hsv, rgb_to_cmyk,
                           mix_srgb, mix_in, SPACES, MAX_PIXELS, png_result, contrast, nearest_name, byte)


def _stops(o, name="stops", min_n=2, max_n=12):
    lines = cm.lines_in(o, name, "colour stop", min_n=min_n, max_n=max_n)
    out = []
    for ln in lines:
        m = re.match(r"^(.*?)(?:\s+(-?\d+(?:\.\d+)?)\s*%)?$", ln.strip())
        c = parse_color(m.group(1).strip(), "colour stop")
        out.append([c, float(m.group(2)) if m.group(2) is not None else None])
    n = len(out)
    if out[0][1] is None:
        out[0][1] = 0.0
    if out[-1][1] is None:
        out[-1][1] = 100.0
    i = 0
    while i < n:
        if out[i][1] is None:
            j = i
            while out[j][1] is None:
                j += 1
            lo, hi = out[i - 1][1], out[j][1]
            for k in range(i, j):
                out[k][1] = lo + (hi - lo) * (k - i + 1) / (j - i + 1)
            i = j
        i += 1
    prev = -1.0
    for c, p in out:
        if not 0 <= p <= 100:
            raise err("INVALID_RANGE", "Stop positions must be between 0% and 100%.")
        if p < prev:
            raise err("INVALID_RANGE", "Stop positions must go up from top to bottom (each one at least as big as the one before).")
        prev = p
    return [(c, p) for c, p in out]


def _at(stops, t: float) -> Color:
    t = min(max(t, 0.0), 1.0) * 100
    if t <= stops[0][1]:
        return stops[0][0]
    for (c1, p1), (c2, p2) in zip(stops, stops[1:]):
        if t <= p2:
            return c1 if p2 == p1 else mix_srgb(c1, c2, (t - p1) / (p2 - p1))
    return stops[-1][0]


def _size(o, w_def=800, h_def=400):
    w = ival(o, "width", "width (pixels)", w_def, 16, 2000)
    h = ival(o, "height", "height (pixels)", h_def, 16, 2000)
    if w * h > MAX_PIXELS:
        raise err("INVALID_RANGE", f"The picture can have at most {MAX_PIXELS:,} pixels (for example 1000 x 1000). You asked for {w * h:,}.")
    return w, h


def _fmt(c: Color) -> str:
    return hex_of(c)


@engine
def css_gradient_generator(o, limits):
    kind = choice(o, "type", ("linear", "radial", "conic"), "linear")
    angle = fval(o, "angle", "angle (degrees)", 90, 0, 360)
    shape = choice(o, "shape", ("ellipse", "circle"), "ellipse")
    repeating = flag(o, "repeating", False)
    fmt = choice(o, "format", ("css", "png"), "css")
    stops = _stops(o)
    parts = ", ".join(f"{_fmt(c)} {p:g}%" for c, p in stops)
    pre = "repeating-" if repeating else ""
    if kind == "linear":
        func = f"{pre}linear-gradient({angle:g}deg, {parts})"
    elif kind == "radial":
        func = f"{pre}radial-gradient({shape}, {parts})"
    else:
        func = f"{pre}conic-gradient(from {angle:g}deg, {parts})"
    if fmt == "png":
        w, h = _size(o)
        ramp = [_at(stops, i / 1023) for i in range(1024)]
        ramp = [(byte(c.r), byte(c.g), byte(c.b)) for c in ramp]
        px = []
        cx, cy = w / 2, h / 2
        th = math.radians(angle)
        sx, sy = math.sin(th), -math.cos(th)
        L = abs(w * math.sin(th)) + abs(h * math.cos(th)) or 1
        rad = math.hypot(cx, cy)
        rx, ry = cx * math.sqrt(2), cy * math.sqrt(2)
        for y in range(h):
            dy = y + 0.5 - cy
            for x in range(w):
                dx = x + 0.5 - cx
                if kind == "linear":
                    t = 0.5 + (dx * sx + dy * sy) / L
                elif kind == "radial":
                    t = math.hypot(dx, dy) / rad if shape == "circle" else math.hypot(dx / rx, dy / ry)
                else:
                    t = ((math.degrees(math.atan2(dx, -dy)) - angle) % 360) / 360
                if repeating:
                    t = t % 1.0 if kind != "conic" else t
                px.append(ramp[min(max(int(t * 1023), 0), 1023)])
        img = Image.new("RGB", (w, h))
        img.putdata(px)
        return png_result(img, "gradient.png", limits, {"widthPx": w, "heightPx": h, "css": f"background: {func};"})
    rows = [{"stop": i + 1, "position": f"{p:g}%", "hex": hex_of(c)} for i, (c, p) in enumerate(stops)]
    return report("css-gradient-generator", {"answer": f"background: {func};", "type": kind, "stops": len(stops), "cssCode": f"background: {func};", "fallback": f"background-color: {hex_of(stops[0][0])};", "colorStops": rows}, limits)


@engine
def gradient_midpoint_steps_generator(o, limits):
    items = colors_list(o, "colors", "colour", min_n=2, max_n=8)
    steps = ival(o, "steps", "number of colours", 7, 2, 100)
    space = choice(o, "space", SPACES, "oklab")
    cols = [c for _, c in items]
    rows = []
    for i in range(steps):
        p = i / (steps - 1)
        seg = min(int(p * (len(cols) - 1)), len(cols) - 2)
        t = p * (len(cols) - 1) - seg
        rows.append({"step": i + 1, "position": f"{p * 100:.1f}%", "hex": hex_of(mix_in(space, cols[seg], cols[seg + 1], t))})
    return report("gradient-midpoint-steps-generator", {"answer": " ".join(r["hex"] for r in rows), "space": space, "colors": len(cols), "steps": steps,
                  "note": "OKLab gives the most even-looking steps; sRGB can look muddy in the middle; HSL and OKLCH go around the colour wheel.", "stepsTable": rows}, limits)


def _mesh_points(n: int, layout: str, seed: str):
    if layout == "diagonal":
        return [(8 + 84 * i / max(n - 1, 1), 10 + 80 * i / max(n - 1, 1)) for i in range(n)]
    cols = math.ceil(math.sqrt(n))
    rows_ = math.ceil(n / cols)
    rnd = random.Random(seed)
    pts = []
    for i in range(n):
        gx, gy = (i % cols + 0.5) / cols * 100, (i // cols + 0.5) / rows_ * 100
        if layout == "scatter":
            gx = min(max(gx + rnd.uniform(-14, 14), 4), 96)
            gy = min(max(gy + rnd.uniform(-14, 14), 4), 96)
        pts.append((gx, gy))
    return pts


@engine
def css_mesh_gradient_generator(o, limits):
    items = colors_list(o, "colors", "colour", min_n=2, max_n=8)
    layout = choice(o, "layout", ("grid", "scatter", "diagonal"), "scatter")
    seed = text(o, "layout_seed", "shadow", 40) or "shadow"
    fmt = choice(o, "format", ("css", "png"), "css")
    spread = ival(o, "spread", "spread (%)", 55, 20, 90)
    cols = [c for _, c in items]
    pts = _mesh_points(len(cols), layout, seed)
    layers = [f"radial-gradient(at {x:.0f}% {y:.0f}%, {hex_of(c)} 0px, transparent {spread}%)" for (x, y), c in zip(pts, cols)]
    css = f"background-color: {hex_of(cols[0])};\nbackground-image:\n  " + ",\n  ".join(layers) + ";"
    if fmt == "png":
        w, h = _size(o, 800, 500)
        gw = 160
        gh = max(2, round(gw * h / w))
        data = []
        for gy in range(gh):
            for gx in range(gw):
                px, py = (gx + 0.5) / gw * 100, (gy + 0.5) / gh * 100
                ws, tot = [], 0.0
                for (x, y) in pts:
                    d2 = ((px - x) / 100) ** 2 + ((py - y) / 100) ** 2
                    wv = 1.0 / (d2 + 0.004) ** 1.5
                    ws.append(wv)
                    tot += wv
                r = sum(wv * c.r for wv, c in zip(ws, cols)) / tot
                g = sum(wv * c.g for wv, c in zip(ws, cols)) / tot
                b = sum(wv * c.b for wv, c in zip(ws, cols)) / tot
                data.append((byte(r), byte(g), byte(b)))
        small = Image.new("RGB", (gw, gh))
        small.putdata(data)
        img = small.resize((w, h), Image.BICUBIC)
        return png_result(img, "mesh-gradient.png", limits, {"widthPx": w, "heightPx": h, "css": css})
    rows = [{"point": i + 1, "x": f"{x:.0f}%", "y": f"{y:.0f}%", "hex": hex_of(c)} for i, ((x, y), c) in enumerate(zip(pts, cols))]
    return report("css-mesh-gradient-generator", {"answer": css.split("\n")[0], "layout": layout, "colors": len(cols), "cssCode": css, "note": "A mesh gradient is several soft radial gradients layered on top of each other. The same layout seed always gives the same layout.", "points": rows}, limits)


def _font(size: int):
    try:
        return ImageFont.load_default(size=size)
    except Exception:  # noqa: BLE001
        return ImageFont.load_default()


@engine
def color_swatch_card_generator(o, limits):
    items = colors_list(o, "colors", "colour", min_n=1, max_n=24)
    fmt = choice(o, "format", ("png", "table"), "png")
    cols_n = ival(o, "columns", "columns", 4, 1, 8)
    size = ival(o, "tile_size", "tile size (pixels)", 160, 60, 400)
    labels = flag(o, "show_labels", True)
    rows_data = []
    for i, (nm, c) in enumerate(items, 1):
        rows_data.append({"no": i, "name": nm or f"Color {i}", "hex": hex_of(c), "rgb": rgb_str(c), "textOnIt": "Black" if contrast(Color(0, 0, 0), c) >= contrast(Color(255, 255, 255), c) else "White"})
    if fmt == "table":
        return report("color-swatch-card-generator", {"answer": f"{len(items)} swatches", "count": len(items), "swatches": rows_data}, limits)
    cols_n = min(cols_n, len(items))
    rows_n = math.ceil(len(items) / cols_n)
    pad = 12
    label_h = 44 if labels else 0
    tile_h = size
    W = pad + cols_n * (size + pad)
    H = pad + rows_n * (tile_h + label_h + pad)
    if W * H > MAX_PIXELS * 4:
        raise err("INVALID_RANGE", "That card sheet would be too large. Use fewer colours or smaller tiles.")
    img = Image.new("RGB", (W, H), (255, 255, 255))
    d = ImageDraw.Draw(img)
    f1, f2 = _font(15), _font(12)
    for i, (nm, c) in enumerate(items):
        x = pad + (i % cols_n) * (size + pad)
        y = pad + (i // cols_n) * (tile_h + label_h + pad)
        d.rounded_rectangle([x, y, x + size - 1, y + tile_h - 1 + (0 if labels else 0)], radius=10, fill=(byte(c.r), byte(c.g), byte(c.b)), outline=(220, 220, 220))
        if labels:
            d.text((x + 2, y + tile_h + 6), rows_data[i]["name"][:22], fill=(30, 30, 30), font=f1)
            d.text((x + 2, y + tile_h + 25), rows_data[i]["hex"], fill=(90, 90, 90), font=f2)
    return png_result(img, "swatch-card.png", limits, {"widthPx": W, "heightPx": H, "colors": len(items)})


def _fmt_deg(v):
    return f"{v:.1f}".rstrip("0").rstrip(".")


@engine
def color_picker_inspector(o, limits):
    c = color_opt(o, "color", None, "colour")
    h, s, l = rgb_to_hsl(c)
    hv, sv, v = rgb_to_hsv(c)
    cy, ma, ye, k = rgb_to_cmyk(c)
    L, a, b = cm.rgb_to_oklab(c)
    _, ch, hh = cm.lab_to_lch(L, a, b)
    lab = cm.rgb_to_lab(c, "d50")
    lum = cm.luminance(c)
    cw, cb = contrast(c, Color(255, 255, 255)), contrast(c, Color(0, 0, 0))
    name = nearest_name(c)[0]
    exact = name[1] == hex_of(c)
    data = {"answer": hex_of(c), "hex": hex_of(c), "hex8": cm.hex8_of(c), "rgb": rgb_str(c), "alphaPercent": round(c.a * 100, 2), "hsl": f"hsl({_fmt_deg(h)}, {s * 100:.1f}%, {l * 100:.1f}%)",
            "hsv": f"hsv({_fmt_deg(hv)}, {sv * 100:.1f}%, {v * 100:.1f}%)", "cmyk": f"cmyk({cy * 100:.1f}%, {ma * 100:.1f}%, {ye * 100:.1f}%, {k * 100:.1f}%)",
            "lab": f"lab({lab[0]:.2f} {lab[1]:.2f} {lab[2]:.2f})", "oklch": f"oklch({L:.4f} {ch:.4f} {hh:.2f})",
            "cssName": f"{name[0]}" if exact else f"closest: {name[0]} ({name[1]})", "relativeLuminance": round(lum, 4), "contrastWithWhite": round(cw, 2), "contrastWithBlack": round(cb, 2),
            "bestTextColor": "Black" if cb >= cw else "White", "isLight": "Yes" if lum > 0.179 else "No"}
    if c.clipped:
        data["gamutNote"] = "The colour was outside the sRGB range and was moved to the nearest sRGB colour."
    return report("color-picker-inspector", data, limits)
