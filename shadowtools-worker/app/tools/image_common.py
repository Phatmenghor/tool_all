"""Shared helpers for the Image Tools engines (convert / compress / transform / filters / privacy / compose).

Rules every image engine follows:
* the upload is untrusted: extension AND magic bytes must agree (check_upload), then Pillow must really decode it;
* decompression bombs are refused by pixel count BEFORE the pixels are decoded (MAX_PIXELS);
* output file names are built from a sanitised stem + a fixed extension, never from user text;
* JPEG output is always flattened onto an opaque background (no RGBA -> JPEG crash, no black boxes);
* EXIF metadata is dropped on re-encode unless a tool says otherwise, and EXIF orientation is applied first."""
from __future__ import annotations

import io
import zipfile
from typing import Callable

from PIL import Image, ImageOps, UnidentifiedImageError

from ..errors import ToolError
from ..options import Opts
from ..runner import Result
from ..validation import Limits
from ._common import need_files, stem

MAX_PIXELS = 60_000_000
MAX_SIDE = 20_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS

try:  # HEIC / HEIF support is optional at runtime; the tools report themselves unavailable without it
    import pillow_heif

    pillow_heif.register_heif_opener()
    HEIF_OK = True
except Exception:  # pragma: no cover - depends on the environment
    HEIF_OK = False


def cairo_available() -> bool:
    try:
        import cairosvg  # noqa: F401
        return True
    except Exception:  # pragma: no cover - missing python package or missing libcairo
        return False


def svg_to_png_bytes(svg: bytes, *, width: int | None = None, scale: float | None = None) -> bytes:
    """Rasterise a (caller-vetted, entity-free) SVG to PNG.

    CairoSVG is used when libcairo is installed (external resources disabled); otherwise PyMuPDF's
    built-in SVG renderer, so SVG output never depends on a host binary. Raises ValueError when the
    SVG cannot be drawn by either renderer.
    """
    if cairo_available():
        import cairosvg
        try:
            if width:
                return cairosvg.svg2png(bytestring=svg, output_width=width, unsafe=False)
            return cairosvg.svg2png(bytestring=svg, scale=scale or 1, unsafe=False)
        except Exception as e:
            raise ValueError("svg render failed") from e
    import pymupdf
    try:
        with pymupdf.open(stream=svg, filetype="svg") as doc:
            page = doc[0]
            zoom = (width / page.rect.width) if width and page.rect.width else (scale or 1)
            zoom = max(min(zoom, 64.0), 0.01)
            return page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=True).tobytes("png")
    except Exception as e:
        raise ValueError("svg render failed") from e


# ---- accepted input extensions (shared by the engines and mirrored in catalog/image-tools.json) ----
JPEG = [".jpg", ".jpeg"]
PNG = [".png"]
WEBP = [".webp"]
BMP = [".bmp"]
TIFF = [".tif", ".tiff"]
GIF = [".gif"]
HEIC = [".heic", ".heif"]
SVG = [".svg"]
ICO = [".ico"]
RASTER = JPEG + PNG + WEBP + BMP + TIFF + GIF  # everyday photo / graphic formats
WEB = JPEG + PNG + WEBP

EXT = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp", "BMP": ".bmp", "TIFF": ".tiff", "GIF": ".gif", "ICO": ".ico"}
MIME = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp", "BMP": "image/bmp", "TIFF": "image/tiff", "GIF": "image/gif", "ICO": "image/x-icon"}
FORMAT_CHOICES = ("keep", "jpg", "png", "webp")
_FMT_OF_CHOICE = {"jpg": "JPEG", "png": "PNG", "webp": "WEBP"}

Loaded = tuple[str, Image.Image, str]  # (source file name, image, source format)


# ---------------------------------------------------------------- opening
def _decode(data: bytes, *, upright: bool = True) -> tuple[Image.Image, str]:
    try:
        img = Image.open(io.BytesIO(data))
        fmt = (img.format or "PNG").upper()
        w, h = img.size
        if w < 1 or h < 1:
            raise ToolError("IMAGE_INVALID", "This file is not a valid image or is damaged.", 422)
        if w * h > MAX_PIXELS or max(w, h) > MAX_SIDE * 2:
            raise ToolError("IMAGE_TOO_LARGE", f"This image is {w}x{h} pixels. The limit is {MAX_PIXELS // 1_000_000} megapixels.", 413)
        img.load()
    except ToolError:
        raise
    except Image.DecompressionBombError:
        raise ToolError("IMAGE_TOO_LARGE", f"This image has too many pixels (limit {MAX_PIXELS // 1_000_000} megapixels).", 413) from None
    except MemoryError:
        raise
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError, EOFError, TypeError, AttributeError, KeyError, IndexError, OverflowError):
        raise ToolError("IMAGE_INVALID", "This file is not a valid image or is damaged.", 422) from None
    if upright:
        try:
            img = ImageOps.exif_transpose(img)
        except Exception:
            pass
    return img, fmt


def open_image(name: str, data: bytes, *, upright: bool = True) -> tuple[Image.Image, str]:
    return _decode(data, upright=upright)


def load_all(files, accept: list[str], limits: Limits, n_min: int, n_max: int, *, upright: bool = True) -> list[Loaded]:
    need_files(files, n_min, n_max, accept, limits)
    total = 0
    out: list[Loaded] = []
    for name, data in files:
        img, fmt = _decode(data, upright=upright)
        total += img.width * img.height
        if total > MAX_PIXELS * 2:
            raise ToolError("IMAGE_TOO_LARGE", "These images together have too many pixels. Try fewer or smaller images.", 413)
        out.append((name, img, fmt))
    return out


# ---------------------------------------------------------------- colours / alpha
def rgb255(o: Opts, name: str, default: str) -> tuple[int, int, int]:
    r, g, b = o.color(name, default)
    return round(r * 255), round(g * 255), round(b * 255)


def has_alpha(img: Image.Image) -> bool:
    return img.mode in ("RGBA", "LA", "PA") or (img.mode == "P" and "transparency" in img.info)


def flatten(img: Image.Image, bg: tuple[int, int, int] = (255, 255, 255)) -> Image.Image:
    """Opaque RGB copy: transparency is composited onto `bg`."""
    if has_alpha(img):
        rgba = img.convert("RGBA")
        base = Image.new("RGB", rgba.size, bg)
        base.paste(rgba, mask=rgba.getchannel("A"))
        return base
    return img.convert("RGB")


def split_alpha(img: Image.Image) -> tuple[Image.Image, Image.Image | None]:
    if has_alpha(img):
        rgba = img.convert("RGBA")
        return rgba.convert("RGB"), rgba.getchannel("A")
    return img.convert("RGB"), None


def merge_alpha(rgb: Image.Image, alpha: Image.Image | None) -> Image.Image:
    if alpha is None:
        return rgb
    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    return out


# ---------------------------------------------------------------- output format
def target_format(src_fmt: str, o: Opts, default: str = "keep") -> str:
    """`format` option -> PIL format name. 'keep' stays in the source format (GIF/ICO/HEIC sources become PNG)."""
    choice = o.str("format", default, choices=FORMAT_CHOICES) or default
    if choice != "keep":
        return _FMT_OF_CHOICE[choice]
    return src_fmt if src_fmt in ("JPEG", "PNG", "WEBP", "BMP", "TIFF") else "PNG"


def encode(img: Image.Image, fmt: str, *, quality: int = 90, bg: tuple[int, int, int] = (255, 255, 255), dpi: int | None = None,
           lossless: bool = False, progressive: bool = False, icc: bytes | None = None, exif: bytes | None = None,
           optimize: bool = True, webp_method: int = 4) -> bytes:
    buf = io.BytesIO()
    extra: dict = {}
    if icc:
        extra["icc_profile"] = icc
    if exif:
        extra["exif"] = exif
    if dpi:
        extra["dpi"] = (dpi, dpi)
    if fmt == "JPEG":
        im = flatten(img, bg) if img.mode not in ("RGB", "L") else img
        if im.mode == "L" and img.mode != "L":
            im = im.convert("RGB")
        im.save(buf, "JPEG", quality=quality, optimize=optimize, progressive=progressive, **extra)
    elif fmt == "PNG":
        im = img if img.mode in ("1", "L", "LA", "P", "RGB", "RGBA") else img.convert("RGBA" if has_alpha(img) else "RGB")
        im.save(buf, "PNG", optimize=optimize, **extra)
    elif fmt == "WEBP":
        im = img if img.mode in ("RGB", "RGBA") else img.convert("RGBA" if has_alpha(img) else "RGB")
        extra.pop("dpi", None)
        im.save(buf, "WEBP", quality=quality, lossless=lossless, method=webp_method, **extra)
    elif fmt == "BMP":
        extra.pop("icc_profile", None)
        extra.pop("exif", None)
        flatten(img, bg).save(buf, "BMP", **extra)
    elif fmt == "TIFF":
        im = img if img.mode in ("1", "L", "RGB", "RGBA", "LA") else img.convert("RGBA" if has_alpha(img) else "RGB")
        im.save(buf, "TIFF", compression="tiff_lzw", **extra)
    elif fmt == "GIF":
        img.convert("P", palette=Image.Palette.ADAPTIVE).save(buf, "GIF")
    elif fmt == "ICO":
        raise ToolError("INTERNAL_ERROR", "ICO is written by the ICO tools only.", 500)
    else:
        raise ToolError("INVALID_OPTION", f"Unsupported output format {fmt}.")
    return buf.getvalue()


def out_name(src: str, suffix: str, fmt: str) -> str:
    return f"{stem(src)}{suffix}{EXT[fmt]}"


# ---------------------------------------------------------------- results
def _unique(names: list[str]) -> list[str]:
    seen: dict[str, int] = {}
    out = []
    for n in names:
        if n in seen:
            seen[n] += 1
            base, dot, ext = n.rpartition(".")
            out.append(f"{base}-{seen[n]}.{ext}" if dot else f"{n}-{seen[n]}")
        else:
            seen[n] = 1
            out.append(n)
    return out


def _check_size(n: int, limits: Limits) -> None:
    if n > limits.max_output_bytes:
        raise ToolError("RESULT_TOO_LARGE", "The result is larger than allowed.", 413)


def finish(entries: list[tuple[str, bytes, str]], limits: Limits, zip_name: str = "images.zip", meta: dict | None = None, *, always_zip: bool = False) -> Result:
    """entries = [(filename, data, PIL format)] -> one file, or a ZIP when there are several."""
    meta = dict(meta or {})
    if len(entries) == 1 and not always_zip:
        name, data, fmt = entries[0]
        _check_size(len(data), limits)
        return Result(data, name, MIME[fmt], meta)
    names = _unique([e[0] for e in entries])
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for n, (_, data, _) in zip(names, entries):
            z.writestr(n, data)
    data = buf.getvalue()
    _check_size(len(data), limits)
    meta["files"] = len(entries)
    return Result(data, zip_name, "application/zip", meta)


def text_result(text: str, filename: str, mime: str, limits: Limits, meta: dict | None = None) -> Result:
    data = text.encode("utf-8")
    _check_size(len(data), limits)
    return Result(data, filename, mime, meta or {})


def check_canvas(w: int, h: int) -> None:
    if w < 1 or h < 1 or w > MAX_SIDE or h > MAX_SIDE or w * h > MAX_PIXELS:
        raise ToolError("IMAGE_TOO_LARGE", f"The result would be {w}x{h} pixels, which is more than the {MAX_PIXELS // 1_000_000} megapixel limit.", 413)


# ---------------------------------------------------------------- generic "one image in -> one image out" driver
def per_image(files, options, limits: Limits, *, accept: list[str], op: Callable[[Image.Image, Opts], Image.Image], suffix: str,
              n_max: int = 20, default_format: str = "keep", zip_name: str = "images.zip", always_zip: bool = False,
              quality_default: int = 92, upright: bool = True) -> Result:
    """Open each upload, run `op(img, opts)`, encode in the chosen format. Several files come back as one ZIP."""
    o = Opts(options)
    need_files(files, 1, n_max, accept, limits)
    quality = o.int("quality", quality_default, 1, 100) or quality_default
    bg = rgb255(o, "background", "#ffffff")
    entries: list[tuple[str, bytes, str]] = []
    for name, data in files:
        img, src_fmt = _decode(data, upright=upright)
        fmt = target_format(src_fmt, o, default_format)
        result = op(img, o)
        icc = img.info.get("icc_profile") if isinstance(img.info.get("icc_profile"), bytes) else None
        entries.append((out_name(name, suffix, fmt), encode(result, fmt, quality=quality, bg=bg, icc=icc), fmt))
    return finish(entries, limits, zip_name, always_zip=always_zip)
