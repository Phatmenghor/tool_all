"""Additional Edit PDF engines: add text, add images and remove watermark."""
from __future__ import annotations

import io

import pymupdf
from PIL import Image

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages
from ..runner import Result
from ..validation import Limits, check_upload
from ._common import pdf_in, pdf_result, save_pdf, stem


def add_text_to_pdf(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    text = o.str("text", required=True, max_len=5000)
    x = (o.num("x", 10, 0, 95) or 10) / 100
    y = (o.num("y", 10, 0, 95) or 10) / 100
    size = o.num("font_size", 14, 6, 96) or 14
    color = o.color("color", "#000000")
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages", "1"), doc.page_count)
    for pno in pages:
        page = doc[pno]
        r = page.rect
        page.insert_text(pymupdf.Point(r.width * x, r.height * y + size), text, fontsize=size, color=color)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_text_added.pdf", limits, {"pages": len(pages)})


def add_images_to_pdf(files, extra, options, limits: Limits) -> Result:
    img_part = (extra or {}).get("image") or (next(iter(extra.values())) if extra else None)
    if not img_part:
        raise ToolError("MISSING_IMAGE", "Upload an image (PNG, JPG, or WebP) to place onto the PDF.")
    check_upload(img_part[0], img_part[1], [".png", ".jpg", ".jpeg", ".webp"], limits)
    im = Image.open(io.BytesIO(img_part[1])).convert("RGBA")
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    o = Opts(options)
    x = (o.num("x", 10, 0, 95) or 10) / 100
    y = (o.num("y", 10, 0, 95) or 10) / 100
    w_pct = (o.num("width", 25, 2, 100) or 25) / 100
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages", "1"), doc.page_count)
    for pno in pages:
        page = doc[pno]
        r = page.rect
        w = r.width * w_pct
        h = w * (im.height / max(1, im.width))
        rect = pymupdf.Rect(r.width * x, r.height * y, min(r.width, r.width * x + w), min(r.height, r.height * y + h))
        page.insert_image(rect, stream=buf.getvalue(), keep_proportion=True)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_image_added.pdf", limits, {"pages": len(pages)})


def remove_watermark(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    wm_text = o.str("watermark_text", max_len=200)
    doc = pdf_in(files, limits)
    removed = 0
    for pno in range(doc.page_count):
        page = doc[pno]
        for annot in list(page.annots() or []):
            if annot.type[0] in (pymupdf.PDF_ANNOT_STAMP, pymupdf.PDF_ANNOT_WATERMARK):
                page.delete_annot(annot)
                removed += 1
        if wm_text:
            for r in page.search_for(wm_text):
                page.add_redact_annot(r, fill=(1, 1, 1))
                removed += 1
            page.apply_redactions()
    out = save_pdf(doc, garbage=4)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_no_watermark.pdf", limits, {"removed": removed})


def edit_pdf_metadata(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    meta = dict(doc.metadata or {})
    for key in ("title", "author", "subject", "keywords", "creator"):
        val = o.str(key, max_len=500)
        if val:
            meta[key] = val
    doc.set_metadata(meta)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_metadata.pdf", limits, {"updated": True})


