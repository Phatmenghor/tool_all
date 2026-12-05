"""Image format conversion (20 tools): JPG/PNG/WebP/BMP/TIFF/GIF/HEIC/SVG/ICO <-> each other, plus Base64."""
from __future__ import annotations

import base64
import binascii
import io

from PIL import Image, ImageSequence

from ..errors import ToolError
from ..options import Opts
from ..runner import Result
from ..validation import Limits
from ._common import need_files, stem
from .image_common import (
    BMP, EXT, GIF, HEIC, HEIF_OK, ICO, JPEG, MIME, PNG, RASTER, SVG, TIFF, WEBP,
    _decode, check_canvas, encode, finish, flatten, has_alpha, load_all, out_name, rgb255, text_result,
)

MAX_FILES = 20


# ------------------------------------------------------------------ generic raster -> raster
def _convert(files, options, limits: Limits, accept: list[str], target: str, *, frames_option: bool = False) -> Result:
    o = Opts(options)
    need_files(files, 1, MAX_FILES, accept, limits)
    quality = o.int("quality", 90, 1, 100) or 90
    lossless = o.bool("lossless", False)
    bg = rgb255(o, "background", "#ffffff")
    all_frames = frames_option and o.str("frames", "first", choices=("first", "all")) == "all"
    entries: list[tuple[str, bytes, str]] = []
    for name, data in files:
        img, src_fmt = _decode(data, upright=False)
        n_frames = getattr(img, "n_frames", 1)
        if all_frames and n_frames > 1:
            if n_frames > 200:
                raise ToolError("TOO_MANY_FRAMES", "This file has more than 200 frames.", 413)
            for i, frame in enumerate(ImageSequence.Iterator(img), 1):
                f = frame.copy()
                entries.append((out_name(name, f"_{i:03d}", target), encode(f, target, quality=quality, bg=bg, lossless=lossless), target))
        else:
            img.seek(0)
            from PIL import ImageOps
            try:
                img = ImageOps.exif_transpose(img)
            except Exception:
                pass
            entries.append((out_name(name, "", target), encode(img, target, quality=quality, bg=bg, lossless=lossless), target))
    return finish(entries, limits, "converted-images.zip")


def jpg_to_png(files, extra, options, limits): return _convert(files, options, limits, JPEG, "PNG")
def png_to_jpg(files, extra, options, limits): return _convert(files, options, limits, PNG, "JPEG")
def webp_to_png(files, extra, options, limits): return _convert(files, options, limits, WEBP, "PNG", frames_option=True)
def png_to_webp(files, extra, options, limits): return _convert(files, options, limits, PNG, "WEBP")
def webp_to_jpg(files, extra, options, limits): return _convert(files, options, limits, WEBP, "JPEG", frames_option=True)
def jpg_to_webp(files, extra, options, limits): return _convert(files, options, limits, JPEG, "WEBP")
def bmp_to_png(files, extra, options, limits): return _convert(files, options, limits, BMP, "PNG")
def bmp_to_jpg(files, extra, options, limits): return _convert(files, options, limits, BMP, "JPEG")
def tiff_to_png(files, extra, options, limits): return _convert(files, options, limits, TIFF, "PNG", frames_option=True)
def tiff_to_jpg(files, extra, options, limits): return _convert(files, options, limits, TIFF, "JPEG", frames_option=True)
def gif_to_png(files, extra, options, limits): return _convert(files, options, limits, GIF, "PNG", frames_option=True)
def gif_to_jpg(files, extra, options, limits): return _convert(files, options, limits, GIF, "JPEG", frames_option=True)


def _need_heif() -> None:
    if not HEIF_OK:
        raise ToolError("CONVERTER_UNAVAILABLE", "HEIC support is not installed on this server.", 503)


def heic_to_jpg(files, extra, options, limits):
    _need_heif()
    return _convert(files, options, limits, HEIC, "JPEG")


def heic_to_png(files, extra, options, limits):
    _need_heif()
    return _convert(files, options, limits, HEIC, "PNG")


# ------------------------------------------------------------------ SVG (CairoSVG, external resources disabled)
def _svg_to_raster(files, options, limits: Limits, target: str) -> Result:
    try:
        import cairosvg
    except Exception:
        raise ToolError("CONVERTER_UNAVAILABLE", "SVG rendering is not available on this server.", 503) from None
    o = Opts(options)
    need_files(files, 1, MAX_FILES, SVG, limits)
    width = o.int("width", 1024, 16, 4096) or 1024
    quality = o.int("quality", 92, 1, 100) or 92
    bg = rgb255(o, "background", "#ffffff")
    entries: list[tuple[str, bytes, str]] = []
    for name, data in files:
        upper = data[:200_000].upper()
        if len(data) > 5 * 1024 * 1024 or b"<!ENTITY" in upper or b"<!DOCTYPE" in upper:
            raise ToolError("SVG_NOT_ALLOWED", "This SVG is too large or uses features that are not allowed (DOCTYPE / entities).", 422)
        try:
            png = cairosvg.svg2png(bytestring=data, output_width=width, unsafe=False)
        except Exception:
            raise ToolError("IMAGE_INVALID", "This SVG could not be rendered. It may be damaged or use unsupported features.", 422) from None
        img, _ = _decode(png, upright=False)
        check_canvas(img.width, img.height)
        entries.append((out_name(name, "", target), encode(img, target, quality=quality, bg=bg), target))
    return finish(entries, limits, "converted-images.zip")


def svg_to_png(files, extra, options, limits): return _svg_to_raster(files, options, limits, "PNG")
def svg_to_jpg(files, extra, options, limits): return _svg_to_raster(files, options, limits, "JPEG")


# ------------------------------------------------------------------ ICO
ICO_SIZE_SETS = {"web": (16, 32, 48), "classic": (16, 32, 48, 64, 128, 256), "small": (16, 32), "large": (256,)}


def ico_converter(files, extra, options, limits):
    o = Opts(options)
    need_files(files, 1, MAX_FILES, RASTER, limits)
    sizes = ICO_SIZE_SETS[o.str("sizes", "web", choices=tuple(ICO_SIZE_SETS)) or "web"]
    entries = []
    for name, data in files:
        img, _ = _decode(data)
        rgba = img.convert("RGBA")
        side = 256
        rgba.thumbnail((side, side), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        canvas.paste(rgba, ((side - rgba.width) // 2, (side - rgba.height) // 2))
        buf = io.BytesIO()
        canvas.save(buf, "ICO", sizes=[(s, s) for s in sizes])
        entries.append((f"{stem(name)}.ico", buf.getvalue(), "ICO"))
    return finish(entries, limits, "icons.zip", meta={"sizes": list(sizes)})


def ico_to_png(files, extra, options, limits):
    o = Opts(options)
    need_files(files, 1, MAX_FILES, ICO, limits)
    which = o.str("size", "largest") or "largest"
    all_sizes = o.bool("all_sizes", False)
    entries = []
    for name, data in files:
        img, _ = _decode(data, upright=False)
        ico = getattr(img, "ico", None)
        sizes = sorted(ico.sizes()) if ico is not None else [img.size]
        if all_sizes:
            chosen = sizes
        elif which == "largest":
            chosen = [sizes[-1]]
        else:
            try:
                want = int(which)
            except ValueError:
                raise ToolError("INVALID_OPTION", "'size' must be 'largest' or a number like 32.") from None
            chosen = [s for s in sizes if s[0] == want]
            if not chosen:
                raise ToolError("INVALID_OPTION", f"This icon has no {want}px image. Available: {', '.join(str(s[0]) for s in sizes)}.")
        for s in chosen:
            frame = ico.getimage(s) if ico is not None else img
            suffix = f"_{s[0]}" if (all_sizes or which != "largest") else ""
            entries.append((out_name(name, suffix, "PNG"), encode(frame.convert("RGBA"), "PNG"), "PNG"))
    return finish(entries, limits, "icon-pngs.zip")


# ------------------------------------------------------------------ Base64
def image_to_base64(files, extra, options, limits):
    o = Opts(options)
    need_files(files, 1, 1, RASTER + ICO + (HEIC if HEIF_OK else []), limits)
    name, data = files[0]
    img, fmt = _decode(data, upright=False)
    mime = MIME.get(fmt, "application/octet-stream") if fmt in MIME else ("image/heic" if fmt in ("HEIF", "HEIC") else "application/octet-stream")
    raw = base64.b64encode(data).decode("ascii")
    style = o.str("style", "data_uri", choices=("data_uri", "raw", "css", "html")) or "data_uri"
    uri = f"data:{mime};base64,{raw}"
    text = {"data_uri": uri, "raw": raw, "css": f"background-image: url('{uri}');", "html": f'<img alt="" src="{uri}">'}[style]
    return text_result(text, f"{stem(name)}-base64.txt", "text/plain", limits, {"chars": len(text), "mime": mime})


def base64_to_image(files, extra, options, limits):
    o = Opts(options)
    raw = (o.str("data", required=True, max_len=2_100_000) or "").strip()
    if raw.lower().startswith("data:"):
        head, _, raw = raw.partition(",")
        if ";base64" not in head.lower():
            raise ToolError("INVALID_OPTION", "Only base64 data URIs are supported.")
    cleaned = "".join(raw.split()).replace("-", "+").replace("_", "/")
    cleaned += "=" * (-len(cleaned) % 4)
    if len(cleaned) * 3 // 4 > limits.max_file_bytes:
        raise ToolError("FILE_TOO_LARGE", f"The decoded image would be larger than the {limits.max_file_bytes // (1024 * 1024)} MB limit.", 413)
    try:
        data = base64.b64decode(cleaned, validate=True)
    except (binascii.Error, ValueError):
        raise ToolError("INVALID_BASE64", "That text is not valid Base64.", 422) from None
    img, fmt = _decode(data, upright=False)
    if fmt not in ("JPEG", "PNG", "WEBP", "BMP", "TIFF", "GIF", "ICO"):
        raise ToolError("IMAGE_INVALID", "The decoded data is not a supported image type.", 422)
    choice = o.str("format", "keep", choices=("keep", "jpg", "png", "webp")) or "keep"
    if choice == "keep":
        return Result(data, "decoded-image" + EXT[fmt], MIME[fmt], {"format": fmt})
    target = {"jpg": "JPEG", "png": "PNG", "webp": "WEBP"}[choice]
    return finish([("decoded-image" + EXT[target], encode(img, target, quality=o.int("quality", 90, 1, 100) or 90), target)], limits)
