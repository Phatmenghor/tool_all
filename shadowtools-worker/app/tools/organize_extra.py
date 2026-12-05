"""Additional Organize PDF engines: crop, resize, headers/footers and splitting by size or page count."""
from __future__ import annotations

import pymupdf

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages
from ..runner import Result
from ..validation import Limits
from ._common import pdf_in, pdf_result, save_pdf, stem, zip_result

PAGE_SIZES = {
    "A4": (595.28, 841.89),
    "Letter": (612.0, 792.0),
    "Legal": (612.0, 1008.0),
    "A3": (841.89, 1190.55),
    "A5": (419.53, 595.28),
}


def crop_pdf(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    left = (o.num("left", 5, 0, 45) or 0) / 100
    right = (o.num("right", 5, 0, 45) or 0) / 100
    top = (o.num("top", 5, 0, 45) or 0) / 100
    bottom = (o.num("bottom", 5, 0, 45) or 0) / 100
    if left + right >= 0.95 or top + bottom >= 0.95:
        doc.close()
        raise ToolError("INVALID_CROP", "Crop margins are too large.")
    for pno in pages:
        page = doc[pno]
        r = page.rect
        crop = pymupdf.Rect(
            r.x0 + r.width * left,
            r.y0 + r.height * top,
            r.x1 - r.width * right,
            r.y1 - r.height * bottom,
        )
        page.set_cropbox(crop)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_cropped.pdf", limits, {"pages": len(pages)})


def resize_pdf_pages(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    target = o.str("page_size", "A4", choices=tuple(PAGE_SIZES.keys()))
    orientation = o.str("orientation", "auto", choices=("auto", "portrait", "landscape"))
    doc = pdf_in(files, limits)
    out = pymupdf.open()
    tw, th = PAGE_SIZES[target]
    for pno in range(doc.page_count):
        src_r = doc[pno].rect
        is_land = (src_r.width > src_r.height) if orientation == "auto" else (orientation == "landscape")
        w, h = (max(tw, th), min(tw, th)) if is_land else (min(tw, th), max(tw, th))
        np = out.new_page(width=w, height=h)
        np.show_pdf_page(np.rect, doc, pno, keep_proportion=True)
    data = save_pdf(out)
    n = out.page_count
    out.close()
    doc.close()
    return pdf_result(data, f"{stem(files[0][0])}_{target.lower()}.pdf", limits, {"pages": n, "page_size": target})


def add_headers_and_footers(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    header = o.str("header", max_len=200)
    footer = o.str("footer", "Page {page} of {total}", max_len=200)
    if not header and not footer:
        raise ToolError("MISSING_OPTION", "Provide a header or footer text.")
    size = o.num("font_size", 10, 6, 36) or 10
    color = o.color("color", "#333333")
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    total = doc.page_count
    for pno in pages:
        page = doc[pno]
        r = page.rect
        if header:
            txt = header.replace("{page}", str(pno + 1)).replace("{total}", str(total))
            page.insert_text(pymupdf.Point(36, 28), txt, fontsize=size, color=color)
        if footer:
            txt = footer.replace("{page}", str(pno + 1)).replace("{total}", str(total))
            page.insert_text(pymupdf.Point(36, r.height - 20), txt, fontsize=size, color=color)
    out = save_pdf(doc)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_headers_footers.pdf", limits, {"pages": len(pages)})


def split_pdf_by_page_count(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    every = o.int("every", 2, 1, 500) or 2
    doc = pdf_in(files, limits)
    base = stem(files[0][0])
    entries = []
    for idx, start in enumerate(range(0, doc.page_count, every), 1):
        end = min(start + every - 1, doc.page_count - 1)
        part = pymupdf.open()
        part.insert_pdf(doc, from_page=start, to_page=end)
        entries.append((f"{base}_part_{idx}.pdf", save_pdf(part)))
        part.close()
    doc.close()
    if len(entries) == 1:
        return pdf_result(entries[0][1], entries[0][0], limits)
    return zip_result(entries, f"{base}_split.zip", limits)


def split_pdf_by_file_size(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    max_mb = o.num("max_mb", 1.0, 0.1, 100.0) or 1.0
    max_bytes = int(max_mb * 1024 * 1024)
    doc = pdf_in(files, limits)
    base = stem(files[0][0])
    entries = []
    cur = pymupdf.open()
    part_idx = 1
    for pno in range(doc.page_count):
        cur.insert_pdf(doc, from_page=pno, to_page=pno)
        if cur.page_count > 1 and len(save_pdf(cur)) > max_bytes:
            cur.delete_page(cur.page_count - 1)
            entries.append((f"{base}_part_{part_idx}.pdf", save_pdf(cur)))
            cur.close()
            part_idx += 1
            cur = pymupdf.open()
            cur.insert_pdf(doc, from_page=pno, to_page=pno)
    if cur.page_count > 0:
        entries.append((f"{base}_part_{part_idx}.pdf", save_pdf(cur)))
    cur.close()
    doc.close()
    if len(entries) == 1:
        return pdf_result(entries[0][1], entries[0][0], limits)
    return zip_result(entries, f"{base}_size_split.zip", limits)


