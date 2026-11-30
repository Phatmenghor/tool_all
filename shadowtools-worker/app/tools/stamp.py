"""Watermark, page numbers, visual signature."""
from __future__ import annotations

import io
import math

import pymupdf
from PIL import Image

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages
from ..validation import Limits, check_upload
from ._common import pdf_in, pdf_result, save_pdf, stem

Image.MAX_IMAGE_PIXELS = 40_000_000


def _latin1(text: str, what: str) -> str:
    try:
        text.encode("latin-1")
    except UnicodeEncodeError:
        raise ToolError("UNSUPPORTED_CHARACTERS", f"{what} supports Latin characters only. Use an image instead for other scripts.") from None
    return text


def _prepare_image(data: bytes, opacity: float, rotation: float) -> bytes:
    try:
        im = Image.open(io.BytesIO(data)).convert("RGBA")
    except Exception:
        raise ToolError("IMAGE_INVALID", "The image could not be read.") from None
    if opacity < 1:
        alpha = im.split()[-1].point(lambda v: int(v * opacity))
        im.putalpha(alpha)
    if rotation % 360:
        im = im.rotate(-rotation, expand=True, resample=Image.BICUBIC)
    out = io.BytesIO()
    im.save(out, "PNG")
    return out.getvalue()


def watermark(files, extra, options, limits: Limits):
    o = Opts(options)
    mode = o.str("mode", "text", choices=("text", "image"))
    opacity = (o.num("opacity", 25, 5, 100) or 25) / 100
    rotation = o.num("rotation", 45, 0, 360) or 0
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    if mode == "text":
        text = _latin1(o.str("text", required=True, max_len=200) or "", "Text watermark")
        size = o.num("font_size", 56, 8, 200) or 56
        color = o.color("color", "#888888")
        length = pymupdf.get_text_length(text, fontname="helv", fontsize=size)
        for pno in pages:
            page = doc[pno]
            r = page.rect
            cx, cy = r.width / 2, r.height / 2
            rad = math.radians(rotation)
            # start point so that the text is centred on the page after rotating around the centre
            sx = cx - (length / 2) * math.cos(rad) - (size / 3) * math.sin(rad)
            sy = cy + (length / 2) * math.sin(rad) - (size / 3) * math.cos(rad)
            page.insert_text(pymupdf.Point(sx, sy), text, fontsize=size, fontname="helv", color=color, fill_opacity=opacity,
                             morph=(pymupdf.Point(sx, sy), pymupdf.Matrix(-rotation)), overlay=True)
    else:
        if "watermark" not in extra:
            raise ToolError("MISSING_FILE", "Upload the watermark image.")
        name, data = extra["watermark"]
        check_upload(name, data, [".png", ".jpg", ".jpeg"], limits)
        png = _prepare_image(data, opacity, rotation)
        for pno in pages:
            page = doc[pno]
            r = page.rect
            box = pymupdf.Rect(r.width * 0.15, r.height * 0.3, r.width * 0.85, r.height * 0.7)
            page.insert_image(box, stream=png, keep_proportion=True, overlay=True)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_watermarked.pdf", limits, {"pages": len(pages)})


_POS = {"bottom-center": (0.5, 1), "bottom-right": (1, 1), "bottom-left": (0, 1), "top-center": (0.5, 0), "top-right": (1, 0), "top-left": (0, 0)}


def page_numbers(files, extra, options, limits: Limits):
    o = Opts(options)
    pos = o.str("position", "bottom-center", choices=tuple(_POS))
    fmt = o.str("format", "n", choices=("n", "page_n", "n_of_total"))
    start = o.int("start", 1, 0, 100000) or 0
    size = o.num("font_size", 11, 6, 36) or 11
    doc = pdf_in(files, limits)
    total = doc.page_count
    targets = parse_pages(o.str("pages"), total)
    fx, fy = _POS[pos]
    margin = 28
    for k, pno in enumerate(targets):
        page = doc[pno]
        num = start + k
        label = {"n": f"{num}", "page_n": f"Page {num}", "n_of_total": f"{num} of {start + len(targets) - 1}"}[fmt]
        w = pymupdf.get_text_length(label, fontname="helv", fontsize=size)
        r = page.rect
        x = margin + fx * (r.width - 2 * margin) - fx * w
        y = margin + size if fy == 0 else r.height - margin
        page.insert_text(pymupdf.Point(x, y), label, fontsize=size, fontname="helv", color=(0.15, 0.15, 0.15), overlay=True)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_numbered.pdf", limits, {"pages": len(targets)})


def sign(files, extra, options, limits: Limits):
    o = Opts(options)
    mode = o.str("mode", "text", choices=("text", "image"))
    doc = pdf_in(files, limits)
    pno = (o.int("page", 1, 1, doc.page_count) or 1) - 1
    page = doc[pno]
    r = page.rect
    x = r.width * (o.num("x", 60, 0, 100) or 0) / 100
    y = r.height * (o.num("y", 85, 0, 100) or 0) / 100
    width = r.width * (o.num("width", 30, 5, 100) or 30) / 100
    if mode == "text":
        text = _latin1(o.str("text", required=True, max_len=80) or "", "Typed signature")
        size = 22
        while size > 8 and pymupdf.get_text_length(text, fontname="tiit", fontsize=size) > width:
            size -= 1
        page.insert_text(pymupdf.Point(x, y), text, fontsize=size, fontname="tiit", color=(0.05, 0.1, 0.45))
        page.draw_line(pymupdf.Point(x, y + 4), pymupdf.Point(x + width, y + 4), color=(0.4, 0.4, 0.4), width=0.5)
    else:
        if "signature" not in extra:
            raise ToolError("MISSING_FILE", "Upload your signature image.")
        name, data = extra["signature"]
        check_upload(name, data, [".png", ".jpg", ".jpeg"], limits)
        try:
            im = Image.open(io.BytesIO(data))
            ratio = im.height / im.width
        except Exception:
            raise ToolError("IMAGE_INVALID", "The signature image could not be read.") from None
        box = pymupdf.Rect(x, y, min(x + width, r.width), min(y + width * ratio, r.height))
        page.insert_image(box, stream=data, keep_proportion=True, overlay=True)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_signed.pdf", limits, {"page": pno + 1})
