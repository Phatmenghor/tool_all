"""Extract (images, tables), PDF comparison and print-layout (n-up, booklet) engines."""
from __future__ import annotations

import io
import json

import pymupdf

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages
from ..runner import Result
from ..validation import Limits
from ._common import pdf_in, pdf_result, save_pdf, stem, zip_result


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


# ── PDF Comparison ────────────────────────────────────────────────────────────


# ── Productivity (Server) ─────────────────────────────────────────────────────


# ── Advanced PDF Tools ────────────────────────────────────────────────────────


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


# ── PDF Info & Validation ─────────────────────────────────────────────────────


