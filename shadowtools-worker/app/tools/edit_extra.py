"""Additional Edit PDF engines: text replacement, images, shapes, markup annotations, sticky notes, backgrounds, links, metadata, stamps."""
from __future__ import annotations

import io
import json

import pymupdf
from PIL import Image

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages
from ..runner import Result
from ..validation import Limits, check_upload
from ._common import pdf_in, pdf_result, save_pdf, stem


def edit_pdf_text(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    find_text = o.str("find_text", required=True, max_len=500)
    replace_text = o.str("replace_text", max_len=500)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    replacements = 0
    for pno in pages:
        page = doc[pno]
        rects = page.search_for(find_text)
        if not rects:
            continue
        for r in rects:
            page.add_redact_annot(r, text=replace_text, fill=(1, 1, 1), fontsize=max(8, min(24, r.height * 0.8)))
            replacements += 1
        page.apply_redactions()
    if replacements == 0:
        doc.close()
        raise ToolError("TEXT_NOT_FOUND", f"'{find_text}' was not found in the selected pages.")
    out = save_pdf(doc, garbage=4)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_edited_text.pdf", limits, {"replacements": replacements})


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


def add_shapes_to_pdf(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    shape_type = o.str("shape", "rect", choices=("rect", "circle", "line"))
    x = (o.num("x", 15, 0, 95) or 15) / 100
    y = (o.num("y", 15, 0, 95) or 15) / 100
    w = (o.num("width", 30, 1, 95) or 30) / 100
    h = (o.num("height", 15, 1, 95) or 15) / 100
    stroke = o.color("color", "#2563eb")
    stroke_w = o.num("stroke_width", 2, 0.5, 20) or 2
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages", "1"), doc.page_count)
    for pno in pages:
        page = doc[pno]
        r = page.rect
        rect = pymupdf.Rect(r.width * x, r.height * y, min(r.width, r.width * (x + w)), min(r.height, r.height * (y + h)))
        sh = page.new_shape()
        if shape_type == "rect":
            sh.draw_rect(rect)
        elif shape_type == "circle":
            sh.draw_oval(rect)
        else:
            sh.draw_line(rect.tl, rect.br)
        sh.finish(color=stroke, width=stroke_w)
        sh.commit()
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_shapes.pdf", limits, {"pages": len(pages)})


def draw_on_pdf(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    strokes_raw = o.str("strokes", "[[10,10],[40,20],[70,15]]", max_len=50_000)
    try:
        pts_norm = json.loads(strokes_raw)
        if not isinstance(pts_norm, list) or len(pts_norm) < 2:
            raise ValueError()
    except Exception:
        raise ToolError("INVALID_STROKES", "Strokes must be a JSON list of [x, y] percentage points.") from None
    color = o.color("color", "#ef4444")
    width = o.num("stroke_width", 2.5, 0.5, 20) or 2.5
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages", "1"), doc.page_count)
    for pno in pages:
        page = doc[pno]
        r = page.rect
        pts = [pymupdf.Point(r.width * (float(p[0]) / 100), r.height * (float(p[1]) / 100)) for p in pts_norm]
        sh = page.new_shape()
        sh.draw_polyline(pts)
        sh.finish(color=color, width=width)
        sh.commit()
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_drawn.pdf", limits, {"pages": len(pages)})


def _markup_text(files, options, limits: Limits, kind: str) -> Result:
    o = Opts(options)
    query = o.str("query", required=True, max_len=500)
    color = o.color("color", "#fef08a" if kind == "highlight" else "#ef4444")
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    matches = 0
    for pno in pages:
        page = doc[pno]
        rects = page.search_for(query)
        for r in rects:
            if kind == "highlight":
                annot = page.add_highlight_annot(r)
            elif kind == "underline":
                annot = page.add_underline_annot(r)
            else:
                annot = page.add_strikeout_annot(r)
            annot.set_colors(stroke=color)
            annot.update()
            matches += 1
    if matches == 0:
        doc.close()
        raise ToolError("TEXT_NOT_FOUND", f"'{query}' was not found in the selected pages.")
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_{kind}.pdf", limits, {"matches": matches})


def highlight_pdf(files, extra, options, limits): return _markup_text(files, options, limits, "highlight")
def underline_pdf_text(files, extra, options, limits): return _markup_text(files, options, limits, "underline")
def strikethrough_pdf_text(files, extra, options, limits): return _markup_text(files, options, limits, "strikethrough")


def add_comments_to_pdf(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    comment = o.str("comment", required=True, max_len=2000)
    x = (o.num("x", 15, 0, 95) or 15) / 100
    y = (o.num("y", 15, 0, 95) or 15) / 100
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages", "1"), doc.page_count)
    for pno in pages:
        page = doc[pno]
        r = page.rect
        page.add_text_annot(pymupdf.Point(r.width * x, r.height * y), comment)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_commented.pdf", limits, {"pages": len(pages)})


def add_sticky_notes(files, extra, options, limits: Limits) -> Result:
    return add_comments_to_pdf(files, extra, options, limits)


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


def change_pdf_background_color(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    color = o.color("color", "#fef9c3")
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    for pno in pages:
        page = doc[pno]
        sh = page.new_shape()
        sh.draw_rect(page.rect)
        sh.finish(color=None, fill=color)
        sh.commit(overlay=False)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_background.pdf", limits, {"pages": len(pages)})


def add_pdf_background(files, extra, options, limits: Limits) -> Result:
    img_part = (extra or {}).get("image") or (next(iter(extra.values())) if extra else None)
    if img_part:
        check_upload(img_part[0], img_part[1], [".png", ".jpg", ".jpeg", ".webp"], limits)
        im = Image.open(io.BytesIO(img_part[1])).convert("RGBA")
        buf = io.BytesIO()
        im.save(buf, format="PNG")
        doc = pdf_in(files, limits)
        pages = parse_pages(Opts(options).str("pages"), doc.page_count)
        for pno in pages:
            doc[pno].insert_image(doc[pno].rect, stream=buf.getvalue(), overlay=False, keep_proportion=True)
        out = save_pdf(doc)
        doc.close()
        return pdf_result(out, f"{stem(files[0][0])}_background.pdf", limits, {"pages": len(pages)})
    return change_pdf_background_color(files, extra, options, limits)


def add_links_to_pdf(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    url = o.str("url", required=True, max_len=1000)
    if not (url.startswith("https://") or url.startswith("http://")):
        raise ToolError("INVALID_URL", "URL must start with http:// or https://")
    x = (o.num("x", 10, 0, 95) or 10) / 100
    y = (o.num("y", 10, 0, 95) or 10) / 100
    w = (o.num("width", 30, 1, 95) or 30) / 100
    h = (o.num("height", 6, 1, 50) or 6) / 100
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages", "1"), doc.page_count)
    for pno in pages:
        page = doc[pno]
        r = page.rect
        rect = pymupdf.Rect(r.width * x, r.height * y, min(r.width, r.width * (x + w)), min(r.height, r.height * (y + h)))
        page.insert_link({"kind": pymupdf.LINK_URI, "from": rect, "uri": url})
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_linked.pdf", limits, {"pages": len(pages)})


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


def add_stamps_to_pdf(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    label = o.str("stamp", "APPROVED", max_len=60).upper()
    color = o.color("color", "#16a34a")
    x = (o.num("x", 65, 0, 90) or 65) / 100
    y = (o.num("y", 10, 0, 90) or 10) / 100
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages", "1"), doc.page_count)
    for pno in pages:
        page = doc[pno]
        r = page.rect
        rect = pymupdf.Rect(r.width * x, r.height * y, min(r.width - 12, r.width * x + 150), min(r.height - 12, r.height * y + 38))
        sh = page.new_shape()
        sh.draw_rect(rect)
        sh.finish(color=color, width=2.2)
        sh.commit()
        page.insert_textbox(rect, label, fontsize=14, color=color, align=pymupdf.TEXT_ALIGN_CENTER)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_stamped.pdf", limits, {"pages": len(pages), "stamp": label})
