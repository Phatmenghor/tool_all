"""Resize, crop & geometry (11 tools)."""
from __future__ import annotations

import math

from PIL import Image, ImageChops, ImageOps

from ..errors import ToolError
from ..options import Opts
from ..validation import Limits
from .image_common import (
    RASTER, MAX_SIDE, _decode, check_canvas, encode, finish, has_alpha, out_name, per_image, rgb255, target_format,
)

LANCZOS = Image.Resampling.LANCZOS


def _fill(o: Opts, img: Image.Image, name: str = "background", default: str = "#ffffff"):
    rgb = rgb255(o, name, default)
    return rgb + (0,) if (has_alpha(img) or o.bool("transparent", False)) else rgb


# ------------------------------------------------------------------ resize
def _resize_op(img: Image.Image, o: Opts) -> Image.Image:
    mode = o.str("mode", "pixels", choices=("pixels", "percent")) or "pixels"
    w0, h0 = img.size
    if mode == "percent":
        pct = o.num("percent", 50, 1, 1000) or 50
        w, h = max(1, round(w0 * pct / 100)), max(1, round(h0 * pct / 100))
    else:
        w, h = o.int("width", None, 1, MAX_SIDE), o.int("height", None, 1, MAX_SIDE)
        if w is None and h is None:
            raise ToolError("MISSING_OPTION", "Enter a width, a height, or both.")
        keep = o.bool("keep_aspect", True)
        if w is None:
            w = max(1, round(w0 * h / h0))
        elif h is None:
            h = max(1, round(h0 * w / w0))
        elif keep:
            scale = min(w / w0, h / h0)
            w, h = max(1, round(w0 * scale)), max(1, round(h0 * scale))
    if o.bool("no_upscale", False) and (w > w0 or h > h0):
        return img
    check_canvas(w, h)
    return img.resize((w, h), LANCZOS)


def resize_image(files, extra, options, limits: Limits):
    return per_image(files, options, limits, accept=RASTER, op=_resize_op, suffix="-resized", n_max=1)


def bulk_resize_images(files, extra, options, limits: Limits):
    return per_image(files, options, limits, accept=RASTER, op=_resize_op, suffix="-resized", n_max=50, zip_name="resized-images.zip", always_zip=True)


# ------------------------------------------------------------------ crop
def _crop_op(img: Image.Image, o: Opts) -> Image.Image:
    unit = o.str("unit", "percent", choices=("percent", "pixels")) or "percent"
    W, H = img.size
    x, y = o.num("x", 10, 0), o.num("y", 10, 0)
    w, h = o.num("width", 80, 0.0001), o.num("height", 80, 0.0001)
    if unit == "percent":
        x, y, w, h = W * x / 100, H * y / 100, W * w / 100, H * h / 100
    left, top = round(x), round(y)
    right, bottom = round(x + w), round(y + h)
    if left >= W or top >= H or right <= 0 or bottom <= 0 or left < 0 or top < 0 or right > W or bottom > H:
        raise ToolError("INVALID_OPTION", f"The crop area must fit inside the image ({W}x{H} pixels).")
    if right - left < 1 or bottom - top < 1:
        raise ToolError("INVALID_OPTION", "The crop area is too small.")
    return img.crop((left, top, right, bottom))


def crop_image(files, extra, options, limits: Limits):
    return per_image(files, options, limits, accept=RASTER, op=_crop_op, suffix="-cropped", n_max=1)


RATIOS = {"1:1": (1, 1), "4:3": (4, 3), "3:4": (3, 4), "16:9": (16, 9), "9:16": (9, 16), "4:5": (4, 5), "5:4": (5, 4), "3:2": (3, 2), "2:3": (2, 3)}


def _ratio_op(img: Image.Image, o: Opts) -> Image.Image:
    rw, rh = RATIOS[o.str("ratio", "1:1", choices=tuple(RATIOS)) or "1:1"]
    anchor = o.str("anchor", "center", choices=("center", "top", "bottom", "left", "right")) or "center"
    W, H = img.size
    target = rw / rh
    if W / H > target:  # too wide -> trim the sides
        cw, ch = max(1, round(H * target)), H
    else:
        cw, ch = W, max(1, round(W / target))
    left, top = (W - cw) // 2, (H - ch) // 2
    if anchor == "top":
        top = 0
    elif anchor == "bottom":
        top = H - ch
    elif anchor == "left":
        left = 0
    elif anchor == "right":
        left = W - cw
    return img.crop((left, top, left + cw, top + ch))


def aspect_ratio_cropper(files, extra, options, limits: Limits):
    return per_image(files, options, limits, accept=RASTER, op=_ratio_op, suffix="-cropped", n_max=20, zip_name="cropped-images.zip")


# ------------------------------------------------------------------ rotate / flip / orient / straighten
def _rotate_op(img: Image.Image, o: Opts) -> Image.Image:
    angle = o.num("angle", 90, -360, 360) or 0
    expand = o.bool("expand", True)
    fill = _fill(o, img)
    rgba = img.convert("RGBA") if len(fill) == 4 else img.convert("RGB")
    if angle % 90 == 0:
        return rgba.rotate(-angle, expand=True)  # PIL rotates counter-clockwise; users expect clockwise
    out = rgba.rotate(-angle, expand=expand, resample=Image.Resampling.BICUBIC, fillcolor=fill)
    check_canvas(*out.size)
    return out


def rotate_image(files, extra, options, limits: Limits):
    return per_image(files, options, limits, accept=RASTER, op=_rotate_op, suffix="-rotated", n_max=20, zip_name="rotated-images.zip")


def _flip_op(img: Image.Image, o: Opts) -> Image.Image:
    d = o.str("direction", "horizontal", choices=("horizontal", "vertical", "both")) or "horizontal"
    if d in ("horizontal", "both"):
        img = ImageOps.mirror(img)
    if d in ("vertical", "both"):
        img = ImageOps.flip(img)
    return img


def flip_image(files, extra, options, limits: Limits):
    return per_image(files, options, limits, accept=RASTER, op=_flip_op, suffix="-flipped", n_max=20, zip_name="flipped-images.zip")


def auto_orient_image(files, extra, options, limits: Limits):
    """Decoding already applies the EXIF orientation (upright=True); the tag is dropped when re-encoding."""
    meta_changed = []

    def op(img: Image.Image, o: Opts) -> Image.Image:
        return img

    result = per_image(files, options, limits, accept=RASTER, op=op, suffix="-upright", n_max=20, zip_name="upright-images.zip", quality_default=95)
    for _, data in files:
        try:
            probe, _ = _decode(data, upright=False)
            meta_changed.append(int(probe.getexif().get(274, 1)) not in (0, 1))
        except ToolError:
            meta_changed.append(False)
    result.meta["rotated"] = sum(1 for c in meta_changed if c)
    return result


def _inscribed(w: int, h: int, angle_deg: float) -> tuple[int, int]:
    """Largest axis-aligned rectangle (w x h image rotated by angle) that contains no empty corner."""
    a = math.radians(abs(angle_deg) % 180)
    if a > math.pi / 2:
        a = math.pi - a
    if w <= 0 or h <= 0:
        return w, h
    side_long, side_short = (w, h) if w >= h else (h, w)
    sin_a, cos_a = abs(math.sin(a)), abs(math.cos(a))
    if side_short <= 2.0 * sin_a * cos_a * side_long or abs(sin_a - cos_a) < 1e-10:
        x = 0.5 * side_short
        wr, hr = (x / sin_a, x / cos_a) if w >= h else (x / cos_a, x / sin_a)
    else:
        cos_2a = cos_a * cos_a - sin_a * sin_a
        wr, hr = (w * cos_a - h * sin_a) / cos_2a, (h * cos_a - w * sin_a) / cos_2a
    return max(1, int(wr)), max(1, int(hr))


def _straighten_op(img: Image.Image, o: Opts) -> Image.Image:
    angle = o.num("angle", 0, -45, 45) or 0
    if angle == 0:
        return img
    fill = _fill(o, img)
    base = img.convert("RGBA") if len(fill) == 4 else img.convert("RGB")
    w, h = base.size
    rotated = base.rotate(-angle, expand=True, resample=Image.Resampling.BICUBIC, fillcolor=fill)
    if not o.bool("crop", True):
        return rotated
    cw, ch = _inscribed(w, h, angle)
    rw, rh = rotated.size
    left, top = (rw - cw) // 2, (rh - ch) // 2
    return rotated.crop((left, top, left + cw, top + ch))


def straighten_image(files, extra, options, limits: Limits):
    return per_image(files, options, limits, accept=RASTER, op=_straighten_op, suffix="-straightened", n_max=20, zip_name="straightened-images.zip")


# ------------------------------------------------------------------ border / square / trim
def _border_op(img: Image.Image, o: Opts) -> Image.Image:
    width = o.int("width", 20, 1, 1000) or 20
    color = rgb255(o, "color", "#000000")
    keep_alpha = has_alpha(img)
    fill = color + ((255,) if keep_alpha else ())
    base = img.convert("RGBA") if keep_alpha else img.convert("RGB")
    if (o.str("style", "outside", choices=("outside", "inside")) or "outside") == "inside":
        out = base.copy()
        w = min(width, out.width // 2, out.height // 2)
        for box in ((0, 0, out.width, w), (0, out.height - w, out.width, out.height), (0, 0, w, out.height), (out.width - w, 0, out.width, out.height)):
            out.paste(Image.new(base.mode, (box[2] - box[0], box[3] - box[1]), fill), box[:2])
        return out
    check_canvas(base.width + 2 * width, base.height + 2 * width)
    return ImageOps.expand(base, border=width, fill=fill)


def add_image_border(files, extra, options, limits: Limits):
    return per_image(files, options, limits, accept=RASTER, op=_border_op, suffix="-border", n_max=20, zip_name="bordered-images.zip")


def _square_op(img: Image.Image, o: Opts) -> Image.Image:
    side = o.int("size", 0, 0, MAX_SIDE) or max(img.size)
    check_canvas(side, side)
    transparent = o.bool("transparent", False)
    fit = img.copy()
    fit.thumbnail((side, side), LANCZOS)
    fill = rgb255(o, "background", "#ffffff")
    if transparent or has_alpha(img):
        canvas = Image.new("RGBA", (side, side), fill + (0,) if transparent else fill + (255,))
        src = fit.convert("RGBA")
        canvas.paste(src, ((side - src.width) // 2, (side - src.height) // 2), src)
        return canvas
    canvas = Image.new("RGB", (side, side), fill)
    canvas.paste(fit.convert("RGB"), ((side - fit.width) // 2, (side - fit.height) // 2))
    return canvas


def pad_image_to_square(files, extra, options, limits: Limits):
    return per_image(files, options, limits, accept=RASTER, op=_square_op, suffix="-square", n_max=20, zip_name="square-images.zip")


def _trim_box(img: Image.Image, tolerance: int):
    if has_alpha(img):
        alpha = img.convert("RGBA").getchannel("A")
        return alpha.point(lambda v: 255 if v > tolerance else 0).getbbox()
    rgb = img.convert("RGB")
    bg = Image.new("RGB", rgb.size, rgb.getpixel((0, 0)))
    diff = ImageChops.difference(rgb, bg).convert("L")
    return diff.point(lambda v: 255 if v > tolerance else 0).getbbox()


def _trim_op(img: Image.Image, o: Opts) -> Image.Image:
    tolerance = round((o.num("tolerance", 10, 0, 100) or 0) * 2.55)
    padding = o.int("padding", 0, 0, 1000) or 0
    box = _trim_box(img, tolerance)
    if not box:
        raise ToolError("NOTHING_TO_TRIM", "The whole image looks like background, so there is nothing to keep.", 422)
    left, top, right, bottom = box
    left, top = max(0, left - padding), max(0, top - padding)
    right, bottom = min(img.width, right + padding), min(img.height, bottom + padding)
    return img.crop((left, top, right, bottom))


def trim_image_whitespace(files, extra, options, limits: Limits):
    return per_image(files, options, limits, accept=RASTER, op=_trim_op, suffix="-trimmed", n_max=20, zip_name="trimmed-images.zip")
