"""Text, watermark & privacy (5 tools). Text uses a bundled-system DejaVu font (Latin, Greek, Cyrillic); other scripts may show as boxes."""
from __future__ import annotations

import io
import json
import os

from PIL import Image, ImageDraw, ImageFont, ExifTags

from ..errors import ToolError
from ..options import Opts
from ..validation import Limits
from ._common import need_files
from .image_common import (
    RASTER, _decode, encode, finish, has_alpha, merge_alpha, out_name, per_image, rgb255, split_alpha, target_format, text_result,
)

_FONTS = (
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
)


def _font(size: int, bold: bool = True) -> ImageFont.ImageFont:
    order = _FONTS if bold else _FONTS[1:] + _FONTS[:1]
    for p in order:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except OSError:
                continue
    return ImageFont.load_default(size)


def _text(o: Opts) -> str:
    t = (o.str("text", None, required=True, max_len=500) or "").strip()
    if not t:
        raise ToolError("MISSING_OPTION", "Type the text first.")
    return t


def _layer_text(size, text, font, fill, angle=0):
    d = ImageDraw.Draw(Image.new("L", (1, 1)))
    box = d.multiline_textbbox((0, 0), text, font=font, stroke_width=0)
    w, h = box[2] - box[0] + 8, box[3] - box[1] + 8
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(layer).multiline_text((4 - box[0], 4 - box[1]), text, font=font, fill=fill)
    return layer.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC) if angle else layer


def _place(base_size, layer_size, position, margin):
    W, H = base_size
    w, h = layer_size
    xs = {"left": margin, "center": (W - w) // 2, "right": W - w - margin}
    ys = {"top": margin, "middle": (H - h) // 2, "bottom": H - h - margin}
    vert, _, horiz = position.partition("-")
    if not horiz:
        horiz, vert = ("center", "middle") if position == "center" else (position, "middle")
    return xs.get(horiz, xs["center"]), ys.get(vert, ys["middle"])


POSITIONS = ("center", "top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right")


def _watermark_op(img: Image.Image, o: Opts) -> Image.Image:
    text = _text(o)
    opacity = round(255 * (o.num("opacity", 50, 5, 100) or 50) / 100)
    size = max(8, round(min(img.size) * (o.num("size", 8, 1, 50) or 8) / 100))
    r, g, b = rgb255(o, "color", "#ffffff")
    font = _font(size)
    rgba = img.convert("RGBA")
    layer = _layer_text(img.size, text, font, (r, g, b, opacity), o.num("angle", 0, -180, 180) or 0)
    if (o.str("layout", "single", choices=("single", "tile")) or "single") == "tile":
        gap = round(size * 3)
        tile = Image.new("RGBA", rgba.size, (0, 0, 0, 0))
        step_x, step_y = layer.width + gap, layer.height + gap
        for row, yy in enumerate(range(-layer.height, rgba.height + step_y, step_y)):
            shift = step_x // 2 if row % 2 else 0
            for xx in range(-layer.width, rgba.width + step_x, step_x):
                tile.paste(layer, (xx + shift, yy), layer)
        rgba = Image.alpha_composite(rgba, tile)
    else:
        margin = round(min(img.size) * 0.03)
        pos = o.str("position", "bottom-right", choices=POSITIONS) or "bottom-right"
        x, y = _place(rgba.size, layer.size, pos, margin)
        base = Image.new("RGBA", rgba.size, (0, 0, 0, 0))
        base.alpha_composite(layer, (max(0, x), max(0, y)))
        rgba = Image.alpha_composite(rgba, base)
    return rgba if has_alpha(img) else rgba.convert("RGB")


def watermark_image(files, extra, options, limits: Limits):
    return per_image(files, options, limits, accept=RASTER, op=_watermark_op, suffix="-watermarked", n_max=20, zip_name="watermarked-images.zip")


def _addtext_op(img: Image.Image, o: Opts) -> Image.Image:
    text = _text(o)
    size = max(8, round(img.height * (o.num("size", 6, 1, 60) or 6) / 100))
    font = _font(size)
    rgba = img.convert("RGBA")
    fill = rgb255(o, "color", "#ffffff") + (255,)
    layer = Image.new("RGBA", rgba.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    max_w = int(rgba.width * 0.92)
    words, lines, cur = text.replace("\n", " \n ").split(" "), [], ""
    for w in words:
        if w == "\n":
            lines.append(cur); cur = ""; continue
        trial = (cur + " " + w).strip()
        if d.textlength(trial, font=font) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur); cur = w
    lines.append(cur)
    wrapped = "\n".join(lines)
    align = o.str("align", "center", choices=("left", "center", "right")) or "center"
    box = d.multiline_textbbox((0, 0), wrapped, font=font, align=align, stroke_width=0)
    tw, th = box[2] - box[0], box[3] - box[1]
    pos = o.str("position", "bottom-center", choices=POSITIONS) or "bottom-center"
    x, y = _place(rgba.size, (tw, th), pos, round(min(rgba.size) * 0.04))
    if o.bool("outline", True):
        sw = max(1, size // 14)
        d.multiline_text((x - box[0], y - box[1]), wrapped, font=font, fill=fill, align=align,
                         stroke_width=sw, stroke_fill=rgb255(o, "outline_color", "#000000") + (255,))
    else:
        d.multiline_text((x - box[0], y - box[1]), wrapped, font=font, fill=fill, align=align)
    out = Image.alpha_composite(rgba, layer)
    return out if has_alpha(img) else out.convert("RGB")


def add_text_to_image(files, extra, options, limits: Limits):
    return per_image(files, options, limits, accept=RASTER, op=_addtext_op, suffix="-text", n_max=20, zip_name="text-images.zip")


def _region(img: Image.Image, o: Opts) -> tuple[int, int, int, int]:
    W, H = img.size
    x, y = o.num("x", 25, 0, 100) or 0, o.num("y", 25, 0, 100) or 0
    w, h = o.num("width", 50, 0.1, 100) or 50, o.num("height", 30, 0.1, 100) or 30
    l, t = round(W * x / 100), round(H * y / 100)
    r, b = min(W, round(W * (x + w) / 100)), min(H, round(H * (y + h) / 100))
    if r - l < 1 or b - t < 1:
        raise ToolError("INVALID_OPTION", "The selected area is outside the image.")
    return l, t, r, b


def _region_op(img: Image.Image, o: Opts) -> Image.Image:
    from PIL import ImageFilter
    box = _region(img, o)
    rgb, a = split_alpha(img)
    part = rgb.crop(box)
    mode = o.str("style", "blur", choices=("blur", "pixelate", "black")) or "blur"
    if mode == "blur":
        part = part.filter(ImageFilter.GaussianBlur(max(2.0, (o.num("strength", 30, 1, 100) or 30) * min(part.size) / 100 / 2)))
    elif mode == "pixelate":
        n = max(2, o.int("strength", 30, 1, 100) or 30)
        small = part.resize((max(1, part.width // n), max(1, part.height // n)), Image.Resampling.BILINEAR)
        part = small.resize(part.size, Image.Resampling.NEAREST)
    else:
        part = Image.new("RGB", part.size, (0, 0, 0))
    rgb.paste(part, box[:2])
    return merge_alpha(rgb, a)


def blur_image_region(files, extra, options, limits: Limits):
    return per_image(files, options, limits, accept=RASTER, op=_region_op, suffix="-redacted", n_max=1)


def strip_image_metadata(files, extra, options, limits: Limits):
    """Pixels are decoded and re-encoded, so EXIF (GPS, camera, dates), XMP and comments are not carried over. ICC is dropped too."""
    o = Opts(options)
    need_files(files, 1, 20, RASTER, limits)
    quality = o.int("quality", 95, 1, 100) or 95
    entries, removed = [], 0
    for name, data in files:
        img, fmt = _decode(data)
        fmt = target_format(fmt, o, "keep")
        if len(img.getexif()) or img.info.get("icc_profile") or img.info.get("xmp") or img.info.get("comment"):
            removed += 1
        entries.append((out_name(name, "-clean", fmt), encode(img, fmt, quality=quality), fmt))
    return finish(entries, limits, "clean-images.zip", {"withMetadata": removed})


def _plain(v):
    if isinstance(v, bytes):
        return v.decode("utf-8", "replace")[:200] if len(v) <= 200 else f"<{len(v)} bytes>"
    if isinstance(v, (int, str)) or v is None:
        return v
    if isinstance(v, float):
        return round(v, 6)
    if isinstance(v, (tuple, list)):
        return [_plain(x) for x in v][:20]
    try:
        return float(v)
    except Exception:
        return str(v)[:200]


def image_metadata_viewer(files, extra, options, limits: Limits):
    need_files(files, 1, 10, RASTER, limits)
    report = []
    for name, data in files:
        img, fmt = _decode(data, upright=False)
        exif = img.getexif()
        tags = {ExifTags.TAGS.get(k, str(k)): _plain(v) for k, v in exif.items()}
        for ifd_id in (ExifTags.IFD.Exif,):
            try:
                tags.update({ExifTags.TAGS.get(k, str(k)): _plain(v) for k, v in exif.get_ifd(ifd_id).items()})
            except Exception:
                pass
        try:
            gps = {ExifTags.GPSTAGS.get(k, str(k)): _plain(v) for k, v in exif.get_ifd(ExifTags.IFD.GPSInfo).items()}
        except Exception:
            gps = {}
        tags.pop("MakerNote", None)
        report.append({
            "file": os.path.basename(name), "format": fmt, "width": img.width, "height": img.height, "mode": img.mode,
            "bytes": len(data), "hasTransparency": has_alpha(img), "frames": getattr(img, "n_frames", 1),
            "dpi": [round(float(x)) for x in img.info["dpi"]] if "dpi" in img.info else None,
            "hasColourProfile": bool(img.info.get("icc_profile")), "hasLocation": bool(gps), "exif": tags, "gps": gps,
        })
    return text_result(json.dumps(report if len(report) > 1 else report[0], indent=2, ensure_ascii=False), "image-metadata.json", "application/json", limits,
                       {"images": len(report), "hasLocation": any(r["hasLocation"] for r in report)})
