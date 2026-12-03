"""Extract PDF Data, PDF Comparison, Server Productivity, Advanced PDF, and PDF Info & Validation engines."""
from __future__ import annotations

import io
import json
import re

import cv2
import numpy as np
import pymupdf
from PIL import Image, ImageChops

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages
from ..runner import Result
from ..validation import Limits, open_pdf
from ._common import need_files, pdf_in, pdf_result, save_pdf, stem, zip_result
from .convert_extra import pdf_to_pdfa


# ── Extract PDF Data ──────────────────────────────────────────────────────────

def extract_pdf_images(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    base = stem(files[0][0])
    seen = set()
    entries = []
    for pno in range(doc.page_count):
        for idx, img in enumerate(doc[pno].get_images(full=True), 1):
            xref = img[0]
            if xref in seen:
                continue
            seen.add(xref)
            info = doc.extract_image(xref)
            ext = info.get("ext", "png")
            entries.append((f"{base}_p{pno + 1}_{idx}.{ext}", info["image"]))
    doc.close()
    if not entries:
        raise ToolError("NO_IMAGES_FOUND", "No embedded images were found in this PDF.")
    if len(entries) == 1:
        ext = entries[0][0].rsplit(".", 1)[-1]
        return Result(entries[0][1], entries[0][0], f"image/{'jpeg' if ext == 'jpg' else ext}", {"images": 1})
    return zip_result(entries, f"{base}_images.zip", limits)


def extract_pdf_tables(files, extra, options, limits: Limits) -> Result:
    import pdfplumber
    doc = pdf_in(files, limits)
    pages = parse_pages(Opts(options).str("pages"), doc.page_count)
    doc.close()
    out = []
    with pdfplumber.open(io.BytesIO(files[0][1])) as pdf:
        for pno in pages:
            for ti, t in enumerate(pdf.pages[pno].extract_tables() or [], 1):
                out.append({"page": pno + 1, "table": ti, "rows": t})
    return Result(json.dumps({"tables": out}, indent=2, ensure_ascii=False).encode("utf-8"),
                  f"{stem(files[0][0])}_tables.json", "application/json", {"tables": len(out)})


def extract_pdf_links(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    links = []
    for pno in range(doc.page_count):
        for l in doc[pno].get_links():
            links.append({"page": pno + 1, "uri": l.get("uri"), "target_page": (l["page"] + 1) if "page" in l else None})
    doc.close()
    return Result(json.dumps({"count": len(links), "links": links}, indent=2).encode("utf-8"),
                  f"{stem(files[0][0])}_links.json", "application/json", {"count": len(links)})


def extract_pdf_annotations(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    annots = []
    for pno in range(doc.page_count):
        for a in doc[pno].annots() or []:
            info = a.info or {}
            annots.append({"page": pno + 1, "type": a.type[1], "content": info.get("content", ""), "author": info.get("title", "")})
    doc.close()
    return Result(json.dumps({"count": len(annots), "annotations": annots}, indent=2, ensure_ascii=False).encode("utf-8"),
                  f"{stem(files[0][0])}_annotations.json", "application/json", {"count": len(annots)})


def extract_pdf_attachments(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    names = list(doc.embfile_names())
    if not names:
        doc.close()
        raise ToolError("NO_ATTACHMENTS", "This PDF has no embedded file attachments.")
    entries = [(n, doc.embfile_get(n)) for n in names]
    doc.close()
    return zip_result(entries, f"{stem(files[0][0])}_attachments.zip", limits)


def extract_pdf_bookmarks(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    toc = [{"level": item[0], "title": item[1], "page": item[2]} for item in doc.get_toc()]
    doc.close()
    return Result(json.dumps({"count": len(toc), "bookmarks": toc}, indent=2, ensure_ascii=False).encode("utf-8"),
                  f"{stem(files[0][0])}_bookmarks.json", "application/json", {"count": len(toc)})


def extract_pdf_fonts(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    fonts = {}
    for pno in range(doc.page_count):
        for f in doc[pno].get_fonts(full=True):
            xref, ext, ftype, basefont, name, encoding, *_ = f
            fonts[basefont or name] = {"xref": xref, "ext": ext, "type": ftype, "name": basefont or name, "encoding": encoding}
    doc.close()
    items = list(fonts.values())
    return Result(json.dumps({"count": len(items), "fonts": items}, indent=2).encode("utf-8"),
                  f"{stem(files[0][0])}_fonts.json", "application/json", {"count": len(items)})


def extract_pdf_page_dimensions(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    dims = [{"page": p + 1, "width_pt": round(doc[p].rect.width, 2), "height_pt": round(doc[p].rect.height, 2),
             "width_in": round(doc[p].rect.width / 72, 2), "height_in": round(doc[p].rect.height / 72, 2)} for p in range(doc.page_count)]
    doc.close()
    return Result(json.dumps({"pages": dims}, indent=2).encode("utf-8"), f"{stem(files[0][0])}_dimensions.json", "application/json")


def extract_pdf_colors(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    colors = set()
    for pno in range(min(5, doc.page_count)):
        pix = doc[pno].get_pixmap(dpi=72)
        im = Image.frombytes("RGB" if not pix.alpha else "RGBA", (pix.width, pix.height), pix.samples).convert("RGB")
        quant = im.quantize(colors=8).convert("RGB")
        for count, rgb in quant.getcolors(maxcolors=256) or []:
            colors.add("#%02x%02x%02x" % rgb)
    doc.close()
    palette = sorted(colors)
    return Result(json.dumps({"palette": palette}, indent=2).encode("utf-8"), f"{stem(files[0][0])}_colors.json", "application/json")


def extract_pdf_structured_data(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    blocks = []
    for pno in range(doc.page_count):
        for b in doc[pno].get_text("blocks"):
            blocks.append({"page": pno + 1, "bbox": [round(x, 2) for x in b[:4]], "text": b[4].strip()})
    doc.close()
    return Result(json.dumps({"blocks": blocks}, indent=2, ensure_ascii=False).encode("utf-8"),
                  f"{stem(files[0][0])}_structured.json", "application/json", {"blocks": len(blocks)})


def extract_pdf_key_value_pairs(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    pairs = []
    for pno in range(doc.page_count):
        for line in doc[pno].get_text("text").splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                if 1 <= len(k.strip()) <= 60 and v.strip():
                    pairs.append({"page": pno + 1, "key": k.strip(), "value": v.strip()})
    doc.close()
    return Result(json.dumps({"pairs": pairs}, indent=2, ensure_ascii=False).encode("utf-8"),
                  f"{stem(files[0][0])}_kv.json", "application/json", {"pairs": len(pairs)})


# ── PDF Comparison ────────────────────────────────────────────────────────────

def compare_pdf_metadata(files, extra, options, limits: Limits) -> Result:
    need_files(files, 2, 2, [".pdf"], limits)
    d1, d2 = open_pdf(files[0][1], limits), open_pdf(files[1][1], limits)
    m1, m2 = dict(d1.metadata or {}), dict(d2.metadata or {})
    keys = sorted(set(m1) | set(m2))
    diffs = {k: {"first": m1.get(k), "second": m2.get(k)} for k in keys if m1.get(k) != m2.get(k)}
    payload = {"identical": len(diffs) == 0 and d1.page_count == d2.page_count,
               "page_count_diff": {"first": d1.page_count, "second": d2.page_count}, "metadata_diffs": diffs}
    d1.close(); d2.close()
    return Result(json.dumps(payload, indent=2).encode("utf-8"), "metadata_diff.json", "application/json", payload)


def visual_pdf_comparison(files, extra, options, limits: Limits) -> Result:
    need_files(files, 2, 2, [".pdf"], limits)
    d1, d2 = open_pdf(files[0][1], limits), open_pdf(files[1][1], limits)
    out = pymupdf.open()
    for pno in range(min(d1.page_count, d2.page_count)):
        p1 = d1[pno].get_pixmap(dpi=120)
        p2 = d2[pno].get_pixmap(dpi=120)
        im1 = Image.frombytes("RGB", (p1.width, p1.height), p1.samples)
        im2 = Image.frombytes("RGB", (p2.width, p2.height), p2.samples).resize(im1.size)
        diff = ImageChops.difference(im1, im2)
        mask = diff.convert("L").point(lambda x: 255 if x > 20 else 0)
        highlight = Image.new("RGB", im1.size, (239, 68, 68))
        blended = Image.composite(highlight, Image.blend(im1, im2, 0.5), mask)
        buf = io.BytesIO()
        blended.save(buf, format="PNG")
        np_page = out.new_page(width=d1[pno].rect.width, height=d1[pno].rect.height)
        np_page.insert_image(np_page.rect, stream=buf.getvalue())
    data = save_pdf(out)
    n = out.page_count
    out.close(); d1.close(); d2.close()
    return pdf_result(data, "visual_diff.pdf", limits, {"pages_compared": n})


def compare_pdf_page_images(files, extra, options, limits): return visual_pdf_comparison(files, extra, options, limits)


# ── Productivity (Server) ─────────────────────────────────────────────────────

def pdf_full_text_search(files, extra, options, limits: Limits) -> Result:
    query = Opts(options).str("query", required=True, max_len=200)
    doc = pdf_in(files, limits)
    hits = []
    for pno in range(doc.page_count):
        rects = doc[pno].search_for(query)
        if rects:
            hits.append({"page": pno + 1, "matches": len(rects)})
    doc.close()
    return Result(json.dumps({"query": query, "total_matches": sum(h["matches"] for h in hits), "pages": hits}, indent=2).encode("utf-8"),
                  f"{stem(files[0][0])}_search.json", "application/json")


def pdf_bookmark_manager(files, extra, options, limits: Limits) -> Result:
    raw = Opts(options).str("bookmarks", required=True, max_len=30_000)
    try:
        items = json.loads(raw)
        toc = [[int(x.get("level", 1)), str(x["title"]), int(x["page"])] for x in items]
    except Exception:
        raise ToolError("INVALID_BOOKMARKS", "Bookmarks must be JSON array of {level, title, page}.") from None
    doc = pdf_in(files, limits)
    doc.set_toc(toc)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_bookmarked.pdf", limits, {"bookmarks": len(toc)})


def pdf_table_of_contents_generator(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    toc = doc.get_toc()
    if not toc:
        toc = [[1, f"Page {p + 1}", p + 1] for p in range(doc.page_count)]
    toc_page = doc.new_page(pno=0, width=595, height=842)
    toc_page.insert_text(pymupdf.Point(50, 56), "Table of Contents", fontsize=18)
    y = 90
    for lvl, title, p in toc[:35]:
        toc_page.insert_text(pymupdf.Point(50 + (lvl - 1) * 16, y), f"{title} .... {p + 1}", fontsize=11)
        y += 18
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_with_toc.pdf", limits)


# ── Advanced PDF Tools ────────────────────────────────────────────────────────

def pdfa_validator(files, extra, options, limits: Limits) -> Result:
    need_files(files, 1, 1, [".pdf"], limits)
    data = files[0][1]
    doc = open_pdf(data, limits, allow_encrypted=True)
    xmp = doc.get_xml_metadata() or ""
    has_pdfaid = "pdfaid:part" in xmp
    doc.close()
    res = {"is_pdfa_marked": has_pdfaid, "xmp_present": bool(xmp)}
    return Result(json.dumps(res, indent=2).encode("utf-8"), f"{stem(files[0][0])}_pdfa_check.json", "application/json", res)


def pdf_portfolio_creator(files, extra, options, limits: Limits) -> Result:
    need_files(files, 2, 20, [".pdf"], limits)
    doc = pymupdf.open()
    cover = doc.new_page(width=595, height=842)
    cover.insert_text(pymupdf.Point(50, 70), "PDF Portfolio", fontsize=22)
    y = 110
    for name, data in files:
        doc.embfile_add(name, data)
        cover.insert_text(pymupdf.Point(50, y), f"- {name} ({len(data)} bytes)", fontsize=11)
        y += 18
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, "portfolio.pdf", limits, {"attachments": len(files)})


def n_up_pdf(files, extra, options, limits: Limits) -> Result:
    n_up = Opts(options).int("n", 2, 2, 4) or 2
    cols = 2
    rows = 1 if n_up == 2 else 2
    doc = pdf_in(files, limits)
    out = pymupdf.open()
    w, h = (841.89, 595.28) if n_up == 2 else (595.28, 841.89)
    cw, ch = w / cols, h / rows
    for start in range(0, doc.page_count, n_up):
        page = out.new_page(width=w, height=h)
        for idx in range(n_up):
            pno = start + idx
            if pno >= doc.page_count:
                break
            r_idx, c_idx = divmod(idx, cols)
            cell = pymupdf.Rect(c_idx * cw + 8, r_idx * ch + 8, (c_idx + 1) * cw - 8, (r_idx + 1) * ch - 8)
            page.show_pdf_page(cell, doc, pno, keep_proportion=True)
    data = save_pdf(out)
    n = out.page_count
    out.close(); doc.close()
    return pdf_result(data, f"{stem(files[0][0])}_{n_up}up.pdf", limits, {"pages": n})


def pdf_booklet_maker(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    n = doc.page_count
    padded = n + ((4 - n % 4) % 4)
    order = []
    left, right = 0, padded - 1
    while left < right:
        order.extend([(right, left), (left + 1, right - 1)])
        left += 2
        right -= 2
    out = pymupdf.open()
    w, h = 841.89, 595.28
    for a, b in order:
        p = out.new_page(width=w, height=h)
        if a < n:
            p.show_pdf_page(pymupdf.Rect(0, 0, w / 2, h), doc, a, keep_proportion=True)
        if b < n:
            p.show_pdf_page(pymupdf.Rect(w / 2, 0, w, h), doc, b, keep_proportion=True)
    data = save_pdf(out)
    out.close(); doc.close()
    return pdf_result(data, f"{stem(files[0][0])}_booklet.pdf", limits)


def pdf_imposition_tool(files, extra, options, limits): return n_up_pdf(files, extra, options, limits)
def pdf_print_ready_converter(files, extra, options, limits): return pdf_to_pdfa(files, extra, options, limits)


def add_margins_to_pdf(files, extra, options, limits: Limits) -> Result:
    margin = Opts(options).num("margin_pt", 36, 4, 200) or 36
    doc = pdf_in(files, limits)
    out = pymupdf.open()
    for pno in range(doc.page_count):
        r = doc[pno].rect
        np_page = out.new_page(width=r.width + 2 * margin, height=r.height + 2 * margin)
        np_page.show_pdf_page(pymupdf.Rect(margin, margin, r.width + margin, r.height + margin), doc, pno)
    data = save_pdf(out)
    out.close(); doc.close()
    return pdf_result(data, f"{stem(files[0][0])}_margins.pdf", limits)


def add_bleed_to_pdf(files, extra, options, limits): return add_margins_to_pdf(files, extra, {"margin_pt": 9}, limits)


def qr_code_generator_for_pdf(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    data_str = o.str("content", required=True, max_len=1000)
    import cairosvg
    from reportlab.graphics.barcode import qr
    from reportlab.graphics.shapes import Drawing
    from reportlab.graphics import renderSVG
    widget = qr.QrCodeWidget(data_str)
    bounds = widget.getBounds()
    w, h = bounds[2] - bounds[0], bounds[3] - bounds[1]
    d = Drawing(120, 120, transform=[120.0 / w, 0, 0, 120.0 / h, 0, 0])
    d.add(widget)
    svg_str = renderSVG.drawToString(d)
    png_bytes = cairosvg.svg2png(bytestring=svg_str.encode("utf-8"))
    doc = pdf_in(files, limits)
    page = doc[0]
    r = page.rect
    page.insert_image(pymupdf.Rect(r.width - 110, 24, r.width - 24, 110), stream=png_bytes)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_qr.pdf", limits)


# ── PDF Info & Validation ─────────────────────────────────────────────────────

def pdf_structure_analyzer(files, extra, options, limits: Limits) -> Result:
    need_files(files, 1, 1, [".pdf"], limits)
    data = files[0][1]
    doc = open_pdf(data, limits, allow_encrypted=True)
    meta = doc.metadata or {}
    payload = {
        "page_count": doc.page_count,
        "encrypted": bool(doc.needs_pass),
        "pdf_version": meta.get("format", "PDF"),
        "xref_length": doc.xref_length(),
        "attachments": len(doc.embfile_names()),
        "bookmarks": len(doc.get_toc()),
        "has_forms": any(bool(list(doc[p].widgets() or [])) for p in range(doc.page_count)),
        "size_bytes": len(data),
    }
    doc.close()
    return Result(json.dumps(payload, indent=2).encode("utf-8"), f"{stem(files[0][0])}_structure.json", "application/json", payload)


def pdf_encryption_inspector(files, extra, options, limits: Limits) -> Result:
    need_files(files, 1, 1, [".pdf"], limits)
    doc = open_pdf(files[0][1], limits, allow_encrypted=True)
    payload = {"encrypted": bool(doc.needs_pass), "is_encrypted": bool(doc.is_encrypted), "permissions": doc.permissions}
    doc.close()
    return Result(json.dumps(payload, indent=2).encode("utf-8"), f"{stem(files[0][0])}_encryption.json", "application/json", payload)
