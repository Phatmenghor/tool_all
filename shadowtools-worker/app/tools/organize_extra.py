"""Additional Organize PDF engines: blank pages, duplicate, sort, crop, resize, headers/footers, remove blank, interleave, and smart splits."""
from __future__ import annotations

import pymupdf

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages
from ..runner import Result
from ..validation import Limits, open_pdf
from ._common import need_files, pdf_in, pdf_result, save_pdf, stem, zip_result

PAGE_SIZES = {
    "A4": (595.28, 841.89),
    "Letter": (612.0, 792.0),
    "Legal": (612.0, 1008.0),
    "A3": (841.89, 1190.55),
    "A5": (419.53, 595.28),
}


def organize_pdf_pages(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    n = doc.page_count
    order_str = o.str("order")
    pages = [p - 1 for p in _parse_order(order_str, n)] if order_str else list(range(n))
    rot_angle = o.int("rotate", 0, 0, 270) or 0
    out = pymupdf.open()
    for pno in pages:
        out.insert_pdf(doc, from_page=pno, to_page=pno)
        if rot_angle in (90, 180, 270):
            out[-1].set_rotation((out[-1].rotation + rot_angle) % 360)
    data = save_pdf(out)
    out.close()
    doc.close()
    return pdf_result(data, f"{stem(files[0][0])}_organized.pdf", limits, {"pages": len(pages)})


def _parse_order(order_str: str, n: int) -> list[int]:
    out = []
    for part in order_str.split(","):
        part = part.strip()
        if not part:
            continue
        try:
            v = int(part)
        except ValueError:
            raise ToolError("INVALID_ORDER", f"Invalid page number '{part}'.") from None
        if v < 1 or v > n:
            raise ToolError("INVALID_ORDER", f"Page {v} is out of range (1-{n}).")
        out.append(v)
    if not out:
        raise ToolError("INVALID_ORDER", "Provide at least one page number.")
    return out


def add_blank_pages(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    count = o.int("count", 1, 1, 20) or 1
    position = o.str("position", "end", choices=("start", "end", "after_each"))
    w, h = doc[0].rect.width, doc[0].rect.height
    if doc.page_count + count > limits.max_pages:
        doc.close()
        raise ToolError("TOO_MANY_PAGES", f"Result would exceed the {limits.max_pages} page limit.", 413)
    if position == "start":
        for _ in range(count):
            doc.new_page(pno=0, width=w, height=h)
    elif position == "end":
        for _ in range(count):
            doc.new_page(width=w, height=h)
    else:
        for i in range(doc.page_count - 1, -1, -1):
            pw, ph = doc[i].rect.width, doc[i].rect.height
            for _ in range(count):
                doc.new_page(pno=i + 1, width=pw, height=ph)
    out = save_pdf(doc)
    total = doc.page_count
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}_blank_pages.pdf", limits, {"pages": total})


def duplicate_pdf_pages(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = set(parse_pages(o.str("pages", "1"), doc.page_count))
    copies = o.int("copies", 2, 2, 10) or 2
    out = pymupdf.open()
    for pno in range(doc.page_count):
        repeat = copies if pno in pages else 1
        for _ in range(repeat):
            if out.page_count >= limits.max_pages:
                out.close()
                doc.close()
                raise ToolError("TOO_MANY_PAGES", f"Result exceeds the {limits.max_pages} page limit.", 413)
            out.insert_pdf(doc, from_page=pno, to_page=pno)
    data = save_pdf(out)
    total = out.page_count
    out.close()
    doc.close()
    return pdf_result(data, f"{stem(files[0][0])}_duplicated.pdf", limits, {"pages": total})


def sort_pdf_pages(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    mode = o.str("mode", "reverse", choices=("reverse", "odd_first", "even_first", "custom"))
    doc = pdf_in(files, limits)
    n = doc.page_count
    if mode == "reverse":
        order = list(range(n - 1, -1, -1))
    elif mode == "odd_first":
        order = [i for i in range(n) if i % 2 == 0] + [i for i in range(n) if i % 2 == 1]
    elif mode == "even_first":
        order = [i for i in range(n) if i % 2 == 1] + [i for i in range(n) if i % 2 == 0]
    else:
        order = [p - 1 for p in _parse_order(o.str("order", required=True), n)]
    out = pymupdf.open()
    for pno in order:
        out.insert_pdf(doc, from_page=pno, to_page=pno)
    data = save_pdf(out)
    out.close()
    doc.close()
    return pdf_result(data, f"{stem(files[0][0])}_sorted.pdf", limits, {"pages": len(order)})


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


def change_pdf_page_size(files, extra, options, limits: Limits) -> Result:
    return resize_pdf_pages(files, extra, options, limits)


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


def remove_blank_pages(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    keep = []
    for pno in range(doc.page_count):
        page = doc[pno]
        if page.get_text("text").strip() or page.get_images(full=True) or page.get_drawings():
            keep.append(pno)
    if not keep:
        doc.close()
        raise ToolError("ALL_BLANK", "All pages appear blank; at least one page must remain.")
    out = pymupdf.open()
    for pno in keep:
        out.insert_pdf(doc, from_page=pno, to_page=pno)
    removed = doc.page_count - len(keep)
    data = save_pdf(out)
    out.close()
    doc.close()
    return pdf_result(data, f"{stem(files[0][0])}_no_blanks.pdf", limits, {"kept": len(keep), "removed": removed})


def interleave_pdf_pages(files, extra, options, limits: Limits) -> Result:
    need_files(files, 2, 2, [".pdf"], limits)
    o = Opts(options)
    reverse_second = o.bool("reverse_second", False)
    d1 = open_pdf(files[0][1], limits)
    d2 = open_pdf(files[1][1], limits)
    if d1.page_count + d2.page_count > limits.max_pages:
        d1.close()
        d2.close()
        raise ToolError("TOO_MANY_PAGES", f"Combined pages exceed the {limits.max_pages} page limit.", 413)
    p2_order = list(range(d2.page_count - 1, -1, -1)) if reverse_second else list(range(d2.page_count))
    out = pymupdf.open()
    for i in range(max(d1.page_count, len(p2_order))):
        if i < d1.page_count:
            out.insert_pdf(d1, from_page=i, to_page=i)
        if i < len(p2_order):
            out.insert_pdf(d2, from_page=p2_order[i], to_page=p2_order[i])
    data = save_pdf(out)
    total = out.page_count
    out.close()
    d1.close()
    d2.close()
    return pdf_result(data, f"{stem(files[0][0])}_interleaved.pdf", limits, {"pages": total})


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


def split_pdf_by_bookmarks(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    toc = [item for item in doc.get_toc() if item[0] == 1]
    if not toc:
        doc.close()
        raise ToolError("NO_BOOKMARKS", "This PDF has no top-level bookmarks to split by.")
    starts = sorted({max(0, min(doc.page_count - 1, item[2] - 1)) for item in toc})
    if starts[0] != 0:
        starts.insert(0, 0)
    base = stem(files[0][0])
    entries = []
    for idx, start in enumerate(starts):
        end = (starts[idx + 1] - 1) if idx + 1 < len(starts) else (doc.page_count - 1)
        if end < start:
            continue
        part = pymupdf.open()
        part.insert_pdf(doc, from_page=start, to_page=end)
        entries.append((f"{base}_section_{idx + 1}.pdf", save_pdf(part)))
        part.close()
    doc.close()
    return zip_result(entries, f"{base}_bookmarks_split.zip", limits)


def split_pdf_by_text(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    needle = o.str("delimiter", required=True, max_len=200)
    doc = pdf_in(files, limits)
    starts = [pno for pno in range(doc.page_count) if needle.lower() in doc[pno].get_text("text").lower()]
    if not starts:
        doc.close()
        raise ToolError("TEXT_NOT_FOUND", f"No pages contained '{needle}'.")
    if starts[0] != 0:
        starts.insert(0, 0)
    base = stem(files[0][0])
    entries = []
    for idx, start in enumerate(starts):
        end = (starts[idx + 1] - 1) if idx + 1 < len(starts) else (doc.page_count - 1)
        part = pymupdf.open()
        part.insert_pdf(doc, from_page=start, to_page=end)
        entries.append((f"{base}_split_{idx + 1}.pdf", save_pdf(part)))
        part.close()
    doc.close()
    return zip_result(entries, f"{base}_text_split.zip", limits)
