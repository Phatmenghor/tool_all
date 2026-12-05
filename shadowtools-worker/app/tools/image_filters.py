"""Colour, filters & effects (12 tools). Transparency is preserved: effects run on RGB and the alpha channel is re-attached."""
from __future__ import annotations


import numpy as np
from PIL import Image, ImageEnhance, ImageFilter, ImageOps

from ..options import Opts
from ..validation import Limits
from .image_common import RASTER, merge_alpha, per_image, rgb255, split_alpha


def _fx(fn):
    """Wrap an RGB->RGB effect so alpha survives."""
    def op(img: Image.Image, o: Opts) -> Image.Image:
        rgb, a = split_alpha(img)
        return merge_alpha(fn(rgb, o), a)
    return op


def _run(files, options, limits, fn, suffix, zip_name):
    return per_image(files, options, limits, accept=RASTER, op=_fx(fn), suffix=suffix, n_max=20, zip_name=zip_name)


def _mix(orig: Image.Image, fx: Image.Image, o: Opts) -> Image.Image:
    s = (o.num("strength", 100, 0, 100) if o.num("strength", 100, 0, 100) is not None else 100) / 100
    return fx if s >= 1 else Image.blend(orig, fx, s)


def _gray(img, o):
    return _mix(img, ImageOps.grayscale(img).convert("RGB"), o)


def _bw(img, o):
    t = o.int("threshold", 128, 0, 255)
    g = ImageOps.grayscale(img)
    if (o.str("dither", "none", choices=("none", "dither")) or "none") == "dither":
        return g.convert("1").convert("RGB")
    return g.point(lambda v: 255 if v >= t else 0).convert("RGB")


def _invert(img, o):
    return _mix(img, ImageOps.invert(img), o)


def _sepia(img, o):
    a = np.asarray(img, dtype=np.float32)
    m = np.array([[0.393, 0.769, 0.189], [0.349, 0.686, 0.168], [0.272, 0.534, 0.131]], dtype=np.float32)
    out = np.clip(a @ m.T, 0, 255).astype(np.uint8)
    return _mix(img, Image.fromarray(out, "RGB"), o)


def _blur(img, o):
    r = o.num("radius", 5, 0, 100) or 0
    kind = o.str("kind", "gaussian", choices=("gaussian", "box")) or "gaussian"
    return img.filter(ImageFilter.BoxBlur(r) if kind == "box" else ImageFilter.GaussianBlur(r))


def _sharpen(img, o):
    amount = o.num("amount", 150, 0, 500) or 0
    radius = o.num("radius", 2, 0.1, 50) or 2
    return img.filter(ImageFilter.UnsharpMask(radius=radius, percent=int(amount), threshold=o.int("threshold", 3, 0, 255) or 0))


def _bc(img, o):
    b = 1 + (o.num("brightness", 0, -100, 100) or 0) / 100
    c = 1 + (o.num("contrast", 0, -100, 100) or 0) / 100
    return ImageEnhance.Contrast(ImageEnhance.Brightness(img).enhance(b)).enhance(c)


def _sathue(img, o):
    s = 1 + (o.num("saturation", 0, -100, 100) or 0) / 100
    shift = (o.num("hue", 0, -180, 180) or 0) / 360
    out = ImageEnhance.Color(img).enhance(s)
    if shift:
        hsv = np.asarray(out.convert("HSV")).copy()
        hsv[..., 0] = (hsv[..., 0].astype(np.int16) + round(shift * 255)) % 256
        out = Image.fromarray(hsv, "HSV").convert("RGB")
    return out


def _gamma(img, o):
    g = o.num("gamma", 1.0, 0.1, 5) or 1.0
    lut = [round(255 * ((i / 255) ** (1 / g))) for i in range(256)]
    return img.point(lut * 3)


def _pixelate(img, o):
    block = o.int("block", 12, 2, 500) or 12
    w, h = img.size
    small = img.resize((max(1, w // block), max(1, h // block)), Image.Resampling.BILINEAR)
    return small.resize((w, h), Image.Resampling.NEAREST)


def _vignette(img, o):
    strength = (o.num("strength", 60, 0, 100) or 0) / 100
    size = (o.num("size", 50, 10, 100) or 50) / 100
    w, h = img.size
    y, x = np.ogrid[:h, :w]
    d = np.sqrt(((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2) / np.sqrt(2)
    mask = np.clip((d - size * 0.6) / max(1e-6, 1 - size * 0.6), 0, 1) ** 1.5
    factor = 1 - strength * mask
    out = np.asarray(img, dtype=np.float32) * factor[..., None]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")


def _duotone(img, o):
    dark = np.array(rgb255(o, "dark", "#1b1464"), dtype=np.float32)
    light = np.array(rgb255(o, "light", "#fbc531"), dtype=np.float32)
    g = np.asarray(ImageOps.grayscale(img), dtype=np.float32)[..., None] / 255
    return Image.fromarray(np.clip(dark + (light - dark) * g, 0, 255).astype(np.uint8), "RGB")


def grayscale_image(files, extra, options, limits: Limits): return _run(files, options, limits, _gray, "-gray", "grayscale-images.zip")
def black_and_white_image(files, extra, options, limits: Limits): return _run(files, options, limits, _bw, "-bw", "black-white-images.zip")
def invert_image_colors(files, extra, options, limits: Limits): return _run(files, options, limits, _invert, "-inverted", "inverted-images.zip")
def sepia_filter(files, extra, options, limits: Limits): return _run(files, options, limits, _sepia, "-sepia", "sepia-images.zip")
def blur_image(files, extra, options, limits: Limits): return _run(files, options, limits, _blur, "-blurred", "blurred-images.zip")
def sharpen_image(files, extra, options, limits: Limits): return _run(files, options, limits, _sharpen, "-sharpened", "sharpened-images.zip")
def adjust_brightness_contrast(files, extra, options, limits: Limits): return _run(files, options, limits, _bc, "-adjusted", "adjusted-images.zip")
def adjust_saturation_hue(files, extra, options, limits: Limits): return _run(files, options, limits, _sathue, "-colors", "adjusted-images.zip")
def gamma_correction(files, extra, options, limits: Limits): return _run(files, options, limits, _gamma, "-gamma", "gamma-images.zip")
def pixelate_image(files, extra, options, limits: Limits): return _run(files, options, limits, _pixelate, "-pixelated", "pixelated-images.zip")
def vignette_filter(files, extra, options, limits: Limits): return _run(files, options, limits, _vignette, "-vignette", "vignette-images.zip")
def duotone_filter(files, extra, options, limits: Limits): return _run(files, options, limits, _duotone, "-duotone", "duotone-images.zip")
