"""Combine, split & export (7 tools)."""
from __future__ import annotations

import io
import json

import numpy as np
from PIL import Image, ImageDraw

from ..errors import ToolError
from ..options import Opts
from ..validation import Limits
from ._common import need_files
from .image_common import (
    ICO, RASTER, WEB, MAX_SIDE, _decode, check_canvas, encode, finish, flatten, has_alpha, out_name, rgb255, split_alpha,
    merge_alpha, target_format, text_result,
)

LANCZOS = Image.Resampling.LANCZOS


def _decode_all(files, n_min, n_max, limits):
    need_files(files, n_min, n_max, RASTER, limits)
    return [(name, *_decode(data)) for name, data in files]


def _canvas_fill(o: Opts, transparent: bool):
    c = rgb255(o, "background", "#ffffff")
    return c + (0,) if transparent else c + (255,)


def _final(img: Image.Image, o: Opts, name: str, limits: Limits, suffix: str, default="png"):
    choice = o.str("format", default, choices=("png", "jpg", "webp")) or default
    fmt = {"png": "PNG", "jpg": "JPEG", "webp": "WEBP"}[choice]
    data = encode(img, fmt, quality=o.int("quality", 92, 1, 100) or 92, bg=rgb255(o, "background", "#ffffff"))
    return finish([(out_name(name, suffix, fmt), data, fmt)], limits)


# ---------------------------------------------------------------- merge
def merge_images(files, extra, options, limits: Limits):
    o = Opts(options)
    items = _decode_all(files, 2, 30, limits)
    direction = o.str("direction", "vertical", choices=("vertical", "horizontal")) or "vertical"
    gap = o.int("gap", 0, 0, 500) or 0
    align_fit = o.str("fit", "fit", choices=("fit", "original")) or "fit"
    imgs = [i for _, i, _ in items]
    if align_fit == "fit":
        if direction == "vertical":
            w = max(i.width for i in imgs)
            imgs = [i if i.width == w else i.resize((w, max(1, round(i.height * w / i.width))), LANCZOS) for i in imgs]
        else:
            h = max(i.height for i in imgs)
            imgs = [i if i.height == h else i.resize((max(1, round(i.width * h / i.height)), h), LANCZOS) for i in imgs]
    if direction == "vertical":
        W, H = max(i.width for i in imgs), sum(i.height for i in imgs) + gap * (len(imgs) - 1)
    else:
        W, H = sum(i.width for i in imgs) + gap * (len(imgs) - 1), max(i.height for i in imgs)
    check_canvas(W, H)
    transparent = o.bool("transparent", False)
    canvas = Image.new("RGBA", (W, H), _canvas_fill(o, transparent))
    pos = 0
    for im in imgs:
        rgba = im.convert("RGBA")
        if direction == "vertical":
            canvas.alpha_composite(rgba, ((W - im.width) // 2, pos)); pos += im.height + gap
        else:
            canvas.alpha_composite(rgba, (pos, (H - im.height) // 2)); pos += im.width + gap
    return _final(canvas, o, "merged.png", limits, "")


# ---------------------------------------------------------------- collage
def image_collage_maker(files, extra, options, limits: Limits):
    o = Opts(options)
    items = _decode_all(files, 2, 30, limits)
    n = len(items)
    cols = o.int("columns", 0, 0, 10) or 0
    if cols == 0:
        cols = max(1, round(n ** 0.5 + 0.3))
    cols = min(cols, n)
    rows = -(-n // cols)
    cell = o.int("cell_size", 400, 50, 2000) or 400
    gap = o.int("gap", 10, 0, 200) or 0
    W, H = cols * cell + (cols + 1) * gap, rows * cell + (rows + 1) * gap
    check_canvas(W, H)
    canvas = Image.new("RGBA", (W, H), _canvas_fill(o, o.bool("transparent", False)))
    for idx, (_, im, _) in enumerate(items):
        r, c = divmod(idx, cols)
        fitted = im.convert("RGBA")
        if (o.str("mode", "fill", choices=("fill", "fit")) or "fill") == "fill":
            scale = max(cell / fitted.width, cell / fitted.height)
            fitted = fitted.resize((max(cell, round(fitted.width * scale)), max(cell, round(fitted.height * scale))), LANCZOS)
            l, t = (fitted.width - cell) // 2, (fitted.height - cell) // 2
            fitted = fitted.crop((l, t, l + cell, t + cell))
        else:
            fitted.thumbnail((cell, cell), LANCZOS)
        x = gap + c * (cell + gap) + (cell - fitted.width) // 2
        y = gap + r * (cell + gap) + (cell - fitted.height) // 2
        canvas.alpha_composite(fitted, (x, y))
    return _final(canvas, o, "collage.png", limits, "")


# ---------------------------------------------------------------- split grid
def split_image_grid(files, extra, options, limits: Limits):
    o = Opts(options)
    items = _decode_all(files, 1, 1, limits)
    name, img, src_fmt = items[0]
    cols, rows = o.int("columns", 3, 1, 20) or 3, o.int("rows", 3, 1, 20) or 3
    if cols * rows > 100:
        raise ToolError("INVALID_OPTION", "Choose at most 100 pieces.")
    if img.width < cols or img.height < rows:
        raise ToolError("INVALID_OPTION", "The image is too small for that many pieces.")
    fmt = target_format(src_fmt, o, "keep")
    entries = []
    for r in range(rows):
        for c in range(cols):
            box = (c * img.width // cols, r * img.height // rows, (c + 1) * img.width // cols, (r + 1) * img.height // rows)
            piece = img.crop(box)
            entries.append((out_name(name, f"-r{r + 1}-c{c + 1}", fmt), encode(piece, fmt, quality=o.int("quality", 92, 1, 100) or 92), fmt))
    return finish(entries, limits, "image-pieces.zip", {"pieces": len(entries)}, always_zip=True)


# ---------------------------------------------------------------- round corners
def round_image_corners(files, extra, options, limits: Limits):
    o = Opts(options)
    items = _decode_all(files, 1, 20, limits)
    radius_pct = o.num("radius", 20, 0, 50) or 0
    circle = (o.str("shape", "rounded", choices=("rounded", "circle")) or "rounded") == "circle"
    entries = []
    for name, img, _ in items:
        rgba = img.convert("RGBA")
        w, h = rgba.size
        if circle:
            side = min(w, h)
            rgba = rgba.crop(((w - side) // 2, (h - side) // 2, (w - side) // 2 + side, (h - side) // 2 + side))
            w = h = side
        r = round(min(w, h) * (50 if circle else radius_pct) / 100)
        scale = 4
        mask = Image.new("L", (w * scale, h * scale), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, w * scale - 1, h * scale - 1), radius=r * scale, fill=255)
        mask = mask.resize((w, h), LANCZOS)
        alpha = rgba.getchannel("A")
        out = rgba.copy()
        out.putalpha(Image.fromarray((np.asarray(alpha, dtype=np.uint16) * np.asarray(mask, dtype=np.uint16) // 255).astype(np.uint8), "L"))
        entries.append((out_name(name, "-rounded", "PNG"), encode(out, "PNG"), "PNG"))
    return finish(entries, limits, "rounded-images.zip")


# ---------------------------------------------------------------- dpi
def change_image_dpi(files, extra, options, limits: Limits):
    o = Opts(options)
    need_files(files, 1, 20, RASTER, limits)
    dpi = o.int("dpi", 300, 36, 1200) or 300
    entries = []
    for name, data in files:
        img, fmt = _decode(data)
        fmt = target_format(fmt, o, "keep")
        if fmt not in ("JPEG", "PNG", "TIFF", "WEBP"):
            fmt = "PNG"
        entries.append((out_name(name, f"-{dpi}dpi", fmt), encode(img, fmt, quality=95, dpi=dpi), fmt))
    return finish(entries, limits, "dpi-images.zip", {"dpi": dpi})


# ---------------------------------------------------------------- favicon
FAVICON_PNGS = (("favicon-16x16.png", 16), ("favicon-32x32.png", 32), ("favicon-48x48.png", 48), ("apple-touch-icon.png", 180),
                ("android-chrome-192x192.png", 192), ("android-chrome-512x512.png", 512))


def favicon_generator(files, extra, options, limits: Limits):
    import zipfile
    o = Opts(options)
    items = _decode_all(files, 1, 1, limits)
    _, img, _ = items[0]
    rgba = img.convert("RGBA")
    side = max(rgba.size)
    sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    sq.alpha_composite(rgba, ((side - rgba.width) // 2, (side - rgba.height) // 2))
    if o.bool("rounded", False):
        mask = Image.new("L", (512, 512), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, 511, 511), radius=100, fill=255)
        sq = sq.resize((512, 512), LANCZOS)
        sq.putalpha(Image.fromarray((np.asarray(sq.getchannel("A"), dtype=np.uint16) * np.asarray(mask, dtype=np.uint16) // 255).astype(np.uint8), "L"))
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for fname, s in FAVICON_PNGS:
            z.writestr(fname, encode(sq.resize((s, s), LANCZOS), "PNG"))
        ico = io.BytesIO()
        sq.resize((256, 256), LANCZOS).save(ico, format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])
        z.writestr("favicon.ico", ico.getvalue())
        z.writestr("site.webmanifest", json.dumps({"name": "", "short_name": "", "icons": [
            {"src": "/android-chrome-192x192.png", "sizes": "192x192", "type": "image/png"},
            {"src": "/android-chrome-512x512.png", "sizes": "512x512", "type": "image/png"}], "display": "standalone"}, indent=2))
        z.writestr("README.txt", "Put these files in your website's root folder, then add to <head>:\n"
                   '<link rel="icon" href="/favicon.ico" sizes="any">\n'
                   '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n'
                   '<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n'
                   '<link rel="manifest" href="/site.webmanifest">\n')
    data = buf.getvalue()
    return _zip_result(data, limits)


def _zip_result(data: bytes, limits: Limits):
    from ..runner import Result
    from .image_common import _check_size
    _check_size(len(data), limits)
    return Result(data, "favicons.zip", "application/zip", {"files": len(FAVICON_PNGS) + 3})


# ---------------------------------------------------------------- palette
def _hex(c) -> str:
    return "#%02x%02x%02x" % tuple(int(v) for v in c)


def color_palette_extractor(files, extra, options, limits: Limits):
    o = Opts(options)
    items = _decode_all(files, 1, 1, limits)
    name, img, _ = items[0]
    count = o.int("colors", 6, 2, 16) or 6
    small = flatten(img, (255, 255, 255))
    small.thumbnail((200, 200), Image.Resampling.BILINEAR)
    q = small.quantize(colors=count, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette() or []
    counts = sorted(q.getcolors() or [], reverse=True)
    total = sum(c for c, _ in counts) or 1
    colors = [{"hex": _hex(pal[i * 3:i * 3 + 3]), "rgb": pal[i * 3:i * 3 + 3], "percent": round(100 * c / total, 1)} for c, i in counts]
    report = {"file": name, "colors": colors}
    if (o.str("output", "json", choices=("json", "png")) or "json") == "png":
        sw = 160
        sheet = Image.new("RGB", (sw * len(colors), 200), (255, 255, 255))
        d = ImageDraw.Draw(sheet)
        for i, c in enumerate(colors):
            d.rectangle((i * sw, 0, (i + 1) * sw, 160), fill=tuple(c["rgb"]))
            d.text((i * sw + 12, 172), c["hex"], fill=(0, 0, 0))
        return finish([("palette.png", encode(sheet, "PNG"), "PNG")], limits, meta={"colors": [c["hex"] for c in colors]})
    return text_result(json.dumps(report, indent=2), "color-palette.json", "application/json", limits, {"colors": [c["hex"] for c in colors]})
