"""Edit PDF: overlay text / highlight / white-out and TRUE redaction (text under the box is removed from the file)."""
from __future__ import annotations

import html

import pymupdf

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages
from ..validation import Limits
from ._common import pdf_in, pdf_result, save_pdf, stem


def edit(files, extra, options, limits: Limits):
    o = Opts(options)
    kind = o.str("edit_type", "text", choices=("text", "highlight", "whiteout", "redact"))
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages", required=True), doc.page_count, default_all=False)
    px = (o.num("x", 10, 0, 100) or 0) / 100
    py = (o.num("y", 10, 0, 100) or 0) / 100
    pw = (o.num("width", 40, 1, 100) or 40) / 100
    ph = (o.num("height", 5, 1, 100) or 5) / 100
    color = o.color("color", "#000000")
    text = o.str("text", max_len=5000)
    if kind == "text" and not text:
        raise ToolError("MISSING_OPTION", "Enter the text to add.")
    size = o.num("font_size", 12, 6, 96) or 12
    for pno in pages:
        page = doc[pno]
        r = page.rect
        rect = pymupdf.Rect(r.width * px, r.height * py, min(r.width, r.width * (px + pw)), min(r.height, r.height * (py + ph)))
        if kind == "text":
            hexc = "#%02x%02x%02x" % tuple(int(c * 255) for c in color)
            body = html.escape(text).replace("\n", "<br>")
            rc = page.insert_htmlbox(rect, f'<div style="font-size:{size}pt;color:{hexc};">{body}</div>')
            if rc[0] < 0:
                raise ToolError("TEXT_DOES_NOT_FIT", "The text does not fit in that box. Make the box larger or the text smaller.")
        elif kind == "highlight":
            shape = page.new_shape()
            shape.draw_rect(rect)
            shape.finish(color=None, fill=color if color != (0.0, 0.0, 0.0) else (1, 0.92, 0.2), fill_opacity=0.4)
            shape.commit()
        elif kind == "whiteout":
            shape = page.new_shape()
            shape.draw_rect(rect)
            shape.finish(color=None, fill=(1, 1, 1))
            shape.commit()
        else:
            page.add_redact_annot(rect, fill=(0, 0, 0))
            page.apply_redactions()
    out = save_pdf(doc, garbage=4)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_edited.pdf", limits, {"pages": len(pages), "edit": kind})
