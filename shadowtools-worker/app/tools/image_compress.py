"""Compress & optimise (5 tools). Output is re-encoded without EXIF; ICC colour profiles are kept so colours stay correct."""
from __future__ import annotations

import io

from PIL import Image

from ..options import Opts
from ..validation import Limits
from ._common import need_files
from .image_common import (
    JPEG, PNG, RASTER, WEB, WEBP, MIME, _decode, encode, finish, has_alpha, out_name, rgb255, target_format,
)

MAX_FILES = 20


def _icc(img: Image.Image):
    v = img.info.get("icc_profile")
    return v if isinstance(v, bytes) else None


def _shrink(img: Image.Image, max_width: int | None) -> Image.Image:
    if max_width and img.width > max_width:
        h = max(1, round(img.height * max_width / img.width))
        return img.resize((max_width, h), Image.Resampling.LANCZOS)
    return img


def _quantize(img: Image.Image, colors: int) -> Image.Image:
    if has_alpha(img):
        return img.convert("RGBA").quantize(colors=colors, method=Image.Quantize.FASTOCTREE)
    return img.convert("RGB").quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)


def _png_bytes(img: Image.Image, colors: int | None, icc) -> bytes:
    im = _quantize(img, colors) if colors else img
    return encode(im, "PNG", icc=None if colors else icc)


def _jpeg_for_target(img: Image.Image, target_kb: int, progressive: bool, bg, icc) -> tuple[bytes, int]:
    lo, hi, best = 5, 95, None
    for _ in range(7):
        q = (lo + hi) // 2
        data = encode(img, "JPEG", quality=q, progressive=progressive, bg=bg, icc=icc)
        if len(data) <= target_kb * 1024:
            best, lo = (data, q), q + 1
        else:
            hi = q - 1
        if lo > hi:
            break
    if best is None:
        q = 5
        return encode(img, "JPEG", quality=q, progressive=progressive, bg=bg, icc=icc), q
    return best


def _run(files, options, limits: Limits, accept, *, force_fmt: str | None = None, mode: str = "generic") -> "object":
    o = Opts(options)
    need_files(files, 1, MAX_FILES, accept, limits)
    quality = o.int("quality", 75, 1, 100) or 75
    max_width = o.int("max_width", None, 16, 20000)
    bg = rgb255(o, "background", "#ffffff")
    progressive = o.bool("progressive", True)
    entries = []
    before = after = 0
    for name, data in files:
        img, src_fmt = _decode(data)
        icc = _icc(img)
        img = _shrink(img, max_width)
        if mode == "web":
            choice = o.str("format", "webp", choices=("webp", "jpg", "png", "keep")) or "webp"
            fmt = target_format(src_fmt, o, "keep") if choice == "keep" else {"webp": "WEBP", "jpg": "JPEG", "png": "PNG"}[choice]
        else:
            fmt = force_fmt or target_format(src_fmt, o, "keep")
            if fmt not in ("JPEG", "PNG", "WEBP"):
                fmt = "PNG"
        if fmt == "JPEG":
            target_kb = o.int("target_kb", None, 5, 50_000)
            if target_kb:
                out, used = _jpeg_for_target(img, target_kb, progressive, bg, icc)
            else:
                out = encode(img, "JPEG", quality=quality, progressive=progressive, bg=bg, icc=icc)
        elif fmt == "PNG":
            colors = o.str("colors", None, choices=("lossless", "256", "128", "64", "32"))
            if colors is None:
                colors = "lossless" if quality >= 85 else "256" if quality >= 50 else "128"
            out = _png_bytes(img, None if colors == "lossless" else int(colors), icc)
        else:
            out = encode(img, "WEBP", quality=quality, lossless=o.bool("lossless", False), webp_method=o.int("method", 4, 0, 6) or 4, icc=icc)
        before += len(data)
        after += len(out)
        entries.append((out_name(name, "-compressed", fmt), out, fmt))
    saved = max(0, round(100 * (before - after) / before)) if before else 0
    return finish(entries, limits, "compressed-images.zip", {"originalBytes": before, "newBytes": after, "savedPercent": saved})


def compress_image(files, extra, options, limits): return _run(files, options, limits, WEB)
def compress_jpg(files, extra, options, limits): return _run(files, options, limits, JPEG, force_fmt="JPEG")
def compress_png(files, extra, options, limits): return _run(files, options, limits, PNG, force_fmt="PNG")
def compress_webp(files, extra, options, limits): return _run(files, options, limits, WEBP, force_fmt="WEBP")
def optimize_image_for_web(files, extra, options, limits): return _run(files, options, limits, RASTER, mode="web")
