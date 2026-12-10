"""Conversions that run on PyMuPDF / Pillow / ReportLab / pdf2docx / openpyxl / python-pptx."""
from __future__ import annotations

import io
import os
import tempfile

import pymupdf
from PIL import Image, ImageOps

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages
from ..runner import Result
from ..validation import Limits
from ._common import need_files, pdf_in, pdf_result, stem, zip_result

DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
MAX_PIXELS = 60_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


def pdf_to_word(files, extra, options, limits: Limits) -> Result:
    from pdf2docx import Converter
    o = Opts(options)
    doc = pdf_in(files, limits)
    n = doc.page_count
    doc.close()
    start = (o.int("start_page", 1, 1, n) or 1) - 1
    end = o.int("end_page", None, 1, n)
    if end is not None and end - 1 < start:
        raise ToolError("INVALID_PAGES", "The last page is before the first page.")
    with tempfile.TemporaryDirectory(prefix="st_") as tmp:
        src, dst = os.path.join(tmp, "in.pdf"), os.path.join(tmp, "out.docx")
        with open(src, "wb") as fh:
            fh.write(files[0][1])
        cv = Converter(src)
        try:
            cv.convert(dst, start=start, end=end)
        finally:
            cv.close()
        with open(dst, "rb") as fh:
            data = fh.read()
    return Result(data, f"{stem(files[0][0])}.docx", DOCX, {"pages": (end or n) - start})


def pdf_to_excel(files, extra, options, limits: Limits) -> Result:
    from openpyxl import Workbook
    from .xlsx_style import style_table_sheet
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    wb = Workbook()
    wb.remove(wb.active)
    tables = 0
    for pno in pages:
        for ti, tab in enumerate(doc[pno].find_tables().tables, 1):
            rows = tab.extract()
            if not rows:
                continue
            ws = wb.create_sheet(f"Page {pno + 1} - Table {ti}"[:31])
            for r in rows:
                ws.append([("" if c is None else str(c).replace("\n", " ").strip()) for c in r])
            style_table_sheet(ws)
            tables += 1
    doc.close()
    if not tables:
        raise ToolError("NO_TABLES_FOUND", "No tables were found. This tool needs text-based PDFs with visible tables; scanned pages are not supported.", 422)
    buf = io.BytesIO()
    wb.save(buf)
    return Result(buf.getvalue(), f"{stem(files[0][0])}.xlsx", XLSX, {"tables": tables})


def pdf_to_powerpoint(files, extra, options, limits: Limits) -> Result:
    from pptx import Presentation
    from pptx.util import Emu
    o = Opts(options)
    dpi = int(o.str("dpi", "150", choices=("100", "150", "200")) or 150)
    doc = pdf_in(files, limits)
    first = doc[0].rect
    prs = Presentation()
    prs.slide_width, prs.slide_height = Emu(int(first.width * 12700)), Emu(int(first.height * 12700))
    blank = prs.slide_layouts[6]
    for page in doc:
        w, h = page.rect.width, page.rect.height
        if (w / 72 * dpi) * (h / 72 * dpi) > MAX_PIXELS:
            raise ToolError("PAGE_TOO_LARGE", "A page is too large to render at this quality.", 413)
        png = page.get_pixmap(dpi=dpi).tobytes("png")
        slide = prs.slides.add_slide(blank)
        slide.shapes.add_picture(io.BytesIO(png), 0, 0, prs.slide_width, prs.slide_height)
        text = page.get_text().strip()
        if text:
            slide.notes_slide.notes_text_frame.text = text[:20000]
    doc.close()
    buf = io.BytesIO()
    prs.save(buf)
    return Result(buf.getvalue(), f"{stem(files[0][0])}.pptx", PPTX, {"slides": len(prs.slides)})


def _pdf_to_images(files, options, limits: Limits, fmt: str, ext: str, mime: str) -> Result:
    o = Opts(options)
    dpi = min(int(o.str("dpi", "150", choices=("72", "150", "300")) or 150), limits.max_dpi)
    quality = o.int("quality", 85, 30, 100) or 85
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    base = stem(files[0][0])
    out: list[tuple[str, bytes]] = []
    for pno in pages:
        r = doc[pno].rect
        if (r.width / 72 * dpi) * (r.height / 72 * dpi) > MAX_PIXELS:
            raise ToolError("PAGE_TOO_LARGE", f"Page {pno + 1} is too large to render at {dpi} dpi.", 413)
        pix = doc[pno].get_pixmap(dpi=dpi, alpha=(fmt == "png"))
        raw = pix.tobytes("png") if fmt == "png" else pix.tobytes("jpg", jpg_quality=quality)
        out.append((f"{base}_page{pno + 1}.{ext}", raw))
    doc.close()
    if len(out) == 1:
        return Result(out[0][1], out[0][0], mime, {"pages": 1})
    return zip_result(out, f"{base}_{ext}.zip", limits)


def pdf_to_jpg(files, extra, options, limits: Limits) -> Result:
    return _pdf_to_images(files, options, limits, "jpg", "jpg", "image/jpeg")


def pdf_to_png(files, extra, options, limits: Limits) -> Result:
    return _pdf_to_images(files, options, limits, "png", "png", "image/png")


_SIZES = {"A4": (595.2756, 841.8898), "Letter": (612.0, 792.0)}


def jpg_to_pdf(files, extra, options, limits: Limits) -> Result:
    from reportlab.lib.utils import ImageReader
    from reportlab.pdfgen import canvas
    o = Opts(options)
    need_files(files, 1, 50, [".jpg", ".jpeg", ".png", ".webp"], limits)
    size = o.str("page_size", "A4", choices=("A4", "Letter", "fit"))
    margin = (o.num("margin", 10, 0, 50) or 0) * 72 / 25.4
    orient = o.str("orientation", "auto", choices=("auto", "portrait", "landscape"))
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    for name, data in files:
        try:
            im = Image.open(io.BytesIO(data))
            im = ImageOps.exif_transpose(im)
            if im.mode in ("RGBA", "LA", "P"):
                im = im.convert("RGBA")
                bg = Image.new("RGB", im.size, "white")
                bg.paste(im, mask=im.split()[-1])
                im = bg
            else:
                im = im.convert("RGB")
        except (Image.DecompressionBombError, Image.DecompressionBombWarning):
            raise ToolError("IMAGE_TOO_LARGE", "An image has too many pixels.", 413) from None
        except Exception:
            raise ToolError("IMAGE_INVALID", f"'{name}' could not be read as an image.") from None
        iw, ih = im.size
        if size == "fit":
            pw, ph = iw * 0.75 + 2 * margin, ih * 0.75 + 2 * margin
        else:
            pw, ph = _SIZES[size]
            landscape = (iw > ih) if orient == "auto" else orient == "landscape"
            if landscape:
                pw, ph = ph, pw
        c.setPageSize((pw, ph))
        aw, ah = pw - 2 * margin, ph - 2 * margin
        scale = min(aw / iw, ah / ih)
        w, h = iw * scale, ih * scale
        jb = io.BytesIO()
        im.save(jb, "JPEG", quality=92)
        jb.seek(0)
        c.drawImage(ImageReader(jb), (pw - w) / 2, (ph - h) / 2, w, h)
        c.showPage()
    c.save()
    return pdf_result(buf.getvalue(), "images.pdf", limits, {"pages": len(files)})


def png_to_pdf(files, extra, options, limits: Limits) -> Result:
    return jpg_to_pdf(files, extra, options, limits)
