"""Merge, split, extract, delete, rearrange, rotate, compress (page-structure tools)."""
from __future__ import annotations

import io

import pymupdf
from pypdf import PdfReader, PdfWriter

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages, parse_ranges
from ..runner import Result
from ..validation import Limits, open_pdf
from ._common import need_files, pdf_in, pdf_result, save_pdf, stem, zip_result


def _writer_from(data: bytes, indices: list[int]) -> bytes:
    reader = PdfReader(io.BytesIO(data))
    w = PdfWriter()
    for i in indices:
        w.add_page(reader.pages[i])
    out = io.BytesIO()
    w.write(out)
    return out.getvalue()


def merge(files, extra, options, limits: Limits) -> Result:
    need_files(files, 2, 20, [".pdf"], limits)
    total_pages = 0
    w = PdfWriter()
    for name, data in files:
        doc = open_pdf(data, limits)  # rejects encrypted / invalid / too many pages
        total_pages += doc.page_count
        doc.close()
        if total_pages > limits.max_pages:
            raise ToolError("TOO_MANY_PAGES", f"The merged document would exceed {limits.max_pages} pages.", 413)
        w.append(PdfReader(io.BytesIO(data)))
    out = io.BytesIO()
    w.write(out)
    return pdf_result(out.getvalue(), "merged.pdf", limits, {"pages": total_pages})


def split(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    n, data, base = doc.page_count, files[0][1], stem(files[0][0])
    doc.close()
    mode = o.str("mode", "ranges", choices=("ranges", "every", "single"))
    if mode == "ranges":
        groups = parse_ranges(o.str("ranges", required=True) or "", n)
    elif mode == "every":
        step = o.int("every", 1, 1, n) or 1
        groups = [list(range(i, min(i + step, n))) for i in range(0, n, step)]
    else:
        groups = [[i] for i in range(n)]
    if len(groups) > 500:
        raise ToolError("TOO_MANY_OUTPUTS", "This would create more than 500 files.")
    parts = [(f"{base}_part{i + 1}.pdf", _writer_from(data, g)) for i, g in enumerate(groups)]
    if len(parts) == 1:
        return pdf_result(parts[0][1], parts[0][0], limits, {"pages": len(groups[0])})
    return zip_result(parts, f"{base}_split.zip", limits)


def extract(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    n, data = doc.page_count, files[0][1]
    doc.close()
    idx = parse_pages(o.str("pages", required=True), n, default_all=False)
    return pdf_result(_writer_from(data, idx), f"{stem(files[0][0])}_extract.pdf", limits, {"pages": len(idx)})


def delete(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    n, data = doc.page_count, files[0][1]
    doc.close()
    gone = set(parse_pages(o.str("pages", required=True), n, default_all=False))
    keep = [i for i in range(n) if i not in gone]
    if not keep:
        raise ToolError("CANNOT_DELETE_ALL", "You cannot delete every page. At least one page must remain.")
    return pdf_result(_writer_from(data, keep), f"{stem(files[0][0])}_edited.pdf", limits, {"pages": len(keep), "removed": len(gone)})


def rearrange(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    n, data = doc.page_count, files[0][1]
    doc.close()
    order = parse_pages(o.str("order", required=True), n, allow_reverse=True, allow_duplicates=True, default_all=False)
    if len(order) > limits.max_pages:
        raise ToolError("TOO_MANY_PAGES", f"The result would exceed {limits.max_pages} pages.", 413)
    return pdf_result(_writer_from(data, order), f"{stem(files[0][0])}_reordered.pdf", limits, {"pages": len(order)})


def rotate(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    angle = int(o.str("angle", "90", choices=("90", "180", "270")) or 90)
    doc = pdf_in(files, limits)
    n = doc.page_count
    doc.close()
    targets = set(parse_pages(o.str("pages"), n))
    reader = PdfReader(io.BytesIO(files[0][1]))
    w = PdfWriter()
    for i, page in enumerate(reader.pages):
        if i in targets:
            page.rotate(angle)
        w.add_page(page)
    out = io.BytesIO()
    w.write(out)
    return pdf_result(out.getvalue(), f"{stem(files[0][0])}_rotated.pdf", limits, {"rotated": len(targets)})


_LEVELS = {"light": None, "balanced": (200, 150, 75), "strong": (150, 96, 50)}


def compress(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    level = o.str("level", "balanced", choices=tuple(_LEVELS))
    doc = pdf_in(files, limits)
    before = len(files[0][1])
    params = _LEVELS[level]
    if params and hasattr(doc, "rewrite_images"):
        threshold, target, quality = params
        doc.rewrite_images(dpi_threshold=threshold, dpi_target=target, quality=quality)
    data = doc.tobytes(garbage=4, deflate=True, clean=True, use_objstms=True)
    doc.close()
    note = None
    if len(data) >= before:
        data, note = files[0][1], "The file is already well optimised, so the original was kept."
    return pdf_result(data, f"{stem(files[0][0])}_compressed.pdf", limits,
                      {"sizeBefore": before, "sizeAfter": len(data), "savedPercent": round(100 * (before - len(data)) / before, 1), "note": note})


def reverse(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    n = doc.page_count
    doc.close()
    order = list(range(n - 1, -1, -1))
    return pdf_result(_writer_from(files[0][1], order), f"{stem(files[0][0])}_reversed.pdf", limits, {"pages": n})


def grayscale(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    dpi = min(int(o.str("dpi", "150", choices=("72", "150", "300")) or 150), limits.max_dpi)
    src = pdf_in(files, limits)
    out = pymupdf.open()
    for page in src:
        pix = page.get_pixmap(dpi=dpi, colorspace=pymupdf.csGRAY, alpha=False)
        dst = out.new_page(width=page.rect.width, height=page.rect.height)
        dst.insert_image(dst.rect, stream=pix.tobytes("png"))
    pages_count = src.page_count
    src.close()
    data = save_pdf(out)
    out.close()
    return pdf_result(data, f"{stem(files[0][0])}_grayscale.pdf", limits, {"pages": pages_count})
