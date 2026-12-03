"""Additional PDF <-> format conversions (WebP, TIFF, BMP, GIF, HEIC, SVG, HTML, TXT, CSV, MD, EPUB, RTF, JSON, XML, PDF/A)."""
from __future__ import annotations

import csv
import html
import io
import json
import os
import subprocess
import tempfile
import xml.etree.ElementTree as ET

import pymupdf
from PIL import Image, ImageOps

from ..errors import ToolError
from ..options import Opts
from ..pageranges import parse_pages
from ..runner import Result
from ..validation import Limits, open_pdf
from ._common import need_files, pdf_in, pdf_result, stem, zip_result

MAX_PIXELS = 60_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


def _render_page_pil(page: pymupdf.Page, dpi: int) -> Image.Image:
    pix = page.get_pixmap(dpi=dpi)
    if pix.width * pix.height > MAX_PIXELS:
        raise ToolError("IMAGE_TOO_LARGE", "Rendered page exceeds maximum pixel limit.", 413)
    mode = "RGBA" if pix.alpha else "RGB"
    return Image.frombytes(mode, (pix.width, pix.height), pix.samples)


def _pdf_to_raster(files, options, limits: Limits, fmt: str, ext: str, mime: str) -> Result:
    o = Opts(options)
    dpi = o.int("dpi", 150, 72, limits.max_dpi) or 150
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    base = stem(files[0][0])
    if fmt == "TIFF" and len(pages) > 1 and o.bool("multipage", True):
        imgs = [_render_page_pil(doc[pno], dpi).convert("RGB") for pno in pages]
        doc.close()
        buf = io.BytesIO()
        imgs[0].save(buf, format="TIFF", save_all=True, append_images=imgs[1:], compression="tiff_deflate")
        return Result(buf.getvalue(), f"{base}.tiff", mime, {"pages": len(pages)})
    if fmt == "GIF" and len(pages) > 1 and o.bool("animated", False):
        imgs = [_render_page_pil(doc[pno], dpi).convert("RGB") for pno in pages]
        doc.close()
        buf = io.BytesIO()
        imgs[0].save(buf, format="GIF", save_all=True, append_images=imgs[1:], duration=1000, loop=0)
        return Result(buf.getvalue(), f"{base}.gif", mime, {"pages": len(pages)})
    entries: list[tuple[str, bytes]] = []
    for pno in pages:
        img = _render_page_pil(doc[pno], dpi)
        if fmt in ("BMP", "GIF"):
            img = img.convert("RGB")
        buf = io.BytesIO()
        save_kw = {"quality": o.int("quality", 85, 10, 100) or 85} if fmt == "WEBP" else {}
        img.save(buf, format=fmt, **save_kw)
        entries.append((f"{base}_page_{pno + 1}.{ext}", buf.getvalue()))
    doc.close()
    if len(entries) == 1:
        return Result(entries[0][1], entries[0][0], mime, {"pages": 1})
    return zip_result(entries, f"{base}_{ext}.zip", limits)


def pdf_to_webp(files, extra, options, limits): return _pdf_to_raster(files, options, limits, "WEBP", "webp", "image/webp")
def pdf_to_tiff(files, extra, options, limits): return _pdf_to_raster(files, options, limits, "TIFF", "tiff", "image/tiff")
def pdf_to_bmp(files, extra, options, limits): return _pdf_to_raster(files, options, limits, "BMP", "bmp", "image/bmp")
def pdf_to_gif(files, extra, options, limits): return _pdf_to_raster(files, options, limits, "GIF", "gif", "image/gif")


def pdf_to_svg(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    base = stem(files[0][0])
    entries = [(f"{base}_page_{pno + 1}.svg", doc[pno].get_svg_image(text_as_path=False).encode("utf-8")) for pno in pages]
    doc.close()
    if len(entries) == 1:
        return Result(entries[0][1], entries[0][0], "image/svg+xml", {"pages": 1})
    return zip_result(entries, f"{base}_svg.zip", limits)


def pdf_to_html(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    parts = [f'<section data-page="{pno + 1}">{doc[pno].get_text("html")}</section>' for pno in pages]
    doc.close()
    body = "\n".join(parts)
    doc_html = f"<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>{html.escape(stem(files[0][0]))}</title></head><body>{body}</body></html>"
    return Result(doc_html.encode("utf-8"), f"{stem(files[0][0])}.html", "text/html; charset=utf-8", {"pages": len(pages)})


def pdf_to_txt(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    txt = "\n\n".join(doc[pno].get_text("text") for pno in pages)
    doc.close()
    return Result(txt.encode("utf-8"), f"{stem(files[0][0])}.txt", "text/plain; charset=utf-8", {"pages": len(pages)})


def pdf_to_csv(files, extra, options, limits: Limits) -> Result:
    import pdfplumber
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    doc.close()
    base = stem(files[0][0])
    entries: list[tuple[str, bytes]] = []
    with pdfplumber.open(io.BytesIO(files[0][1])) as pdf:
        for pno in pages:
            tables = pdf.pages[pno].extract_tables() or []
            for ti, table in enumerate(tables, 1):
                sbuf = io.StringIO()
                writer = csv.writer(sbuf)
                for row in table:
                    writer.writerow(["" if c is None else str(c) for c in row])
                entries.append((f"{base}_p{pno + 1}_t{ti}.csv", sbuf.getvalue().encode("utf-8")))
    if not entries:
        raise ToolError("NO_TABLES_FOUND", "No structured tables were found in the selected pages.")
    if len(entries) == 1:
        return Result(entries[0][1], entries[0][0], "text/csv; charset=utf-8", {"tables": 1})
    return zip_result(entries, f"{base}_tables.zip", limits)


def pdf_to_markdown(files, extra, options, limits: Limits) -> Result:
    import pymupdf4llm
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    md = pymupdf4llm.to_markdown(doc, pages=pages)
    doc.close()
    return Result(md.encode("utf-8"), f"{stem(files[0][0])}.md", "text/markdown; charset=utf-8", {"pages": len(pages)})


def pdf_to_epub(files, extra, options, limits: Limits) -> Result:
    from ebooklib import epub
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    title = (doc.metadata or {}).get("title") or stem(files[0][0])
    book = epub.EpubBook()
    book.set_identifier(f"shadowtools-{stem(files[0][0])}")
    book.set_title(title)
    book.set_language("en")
    chapters = []
    for pno in pages:
        c = epub.EpubHtml(title=f"Page {pno + 1}", file_name=f"page_{pno + 1}.xhtml", lang="en")
        paragraphs = "".join(f"<p>{html.escape(line)}</p>" for line in doc[pno].get_text("text").splitlines() if line.strip())
        c.content = f"<h1>Page {pno + 1}</h1>{paragraphs or '<p>(Empty page)</p>'}"
        book.add_item(c)
        chapters.append(c)
    doc.close()
    book.toc = tuple(chapters)
    book.add_item(epub.EpubNcx())
    book.add_item(epub.EpubNav())
    book.spine = ["nav", *chapters]
    with tempfile.NamedTemporaryFile(suffix=".epub") as tf:
        epub.write_epub(tf.name, book)
        tf.seek(0)
        data = tf.read()
    return Result(data, f"{stem(files[0][0])}.epub", "application/epub+zip", {"pages": len(pages)})


def _rtf_escape(s: str) -> str:
    out = []
    for ch in s:
        code = ord(ch)
        if ch in ("\\", "{", "}"):
            out.append("\\" + ch)
        elif code > 127:
            out.append(f"\\u{code}?")
        else:
            out.append(ch)
    return "".join(out)


def pdf_to_rtf(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    body = []
    for pno in pages:
        for line in doc[pno].get_text("text").splitlines():
            body.append(_rtf_escape(line) + "\\par")
        if pno != pages[-1]:
            body.append("\\page")
    doc.close()
    rtf = "{\\rtf1\\ansi\\deff0\n" + "\n".join(body) + "\n}"
    return Result(rtf.encode("utf-8"), f"{stem(files[0][0])}.rtf", "application/rtf", {"pages": len(pages)})


def pdf_to_json(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    payload = {
        "page_count": doc.page_count,
        "metadata": doc.metadata or {},
        "pages": [
            {
                "page": pno + 1,
                "width": round(doc[pno].rect.width, 2),
                "height": round(doc[pno].rect.height, 2),
                "text": doc[pno].get_text("text"),
                "links": [l.get("uri") for l in doc[pno].get_links() if l.get("uri")],
            }
            for pno in pages
        ],
    }
    doc.close()
    return Result(json.dumps(payload, indent=2, ensure_ascii=False).encode("utf-8"), f"{stem(files[0][0])}.json", "application/json", {"pages": len(pages)})


def pdf_to_xml(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    doc = pdf_in(files, limits)
    pages = parse_pages(o.str("pages"), doc.page_count)
    root = ET.Element("document", {"page_count": str(doc.page_count)})
    meta_el = ET.SubElement(root, "metadata")
    for k, v in (doc.metadata or {}).items():
        if v:
            el = ET.SubElement(meta_el, k.lower())
            el.text = str(v)
    pages_el = ET.SubElement(root, "pages")
    for pno in pages:
        p_el = ET.SubElement(pages_el, "page", {"number": str(pno + 1), "width": str(round(doc[pno].rect.width, 2)), "height": str(round(doc[pno].rect.height, 2))})
        p_el.text = doc[pno].get_text("text")
    doc.close()
    xml_bytes = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    return Result(xml_bytes, f"{stem(files[0][0])}.xml", "application/xml", {"pages": len(pages)})


def pdf_to_pdfa(files, extra, options, limits: Limits) -> Result:
    doc = pdf_in(files, limits)
    doc.close()
    with tempfile.TemporaryDirectory(prefix="st_pdfa_") as tmp:
        src = os.path.join(tmp, "in.pdf")
        dst = os.path.join(tmp, "out_pdfa.pdf")
        with open(src, "wb") as fh:
            fh.write(files[0][1])
        cmd = [
            "gs", "-dPDFA=2", "-dBATCH", "-dNOPAUSE", "-dNOOUTERSAVE",
            "-sColorConversionStrategy=RGB", "-sDEVICE=pdfwrite",
            "-dPDFACompatibilityPolicy=1", f"-sOutputFile={dst}", src,
        ]
        try:
            subprocess.run(cmd, cwd=tmp, timeout=90, check=True, capture_output=True)
        except FileNotFoundError:
            raise ToolError("CONVERTER_UNAVAILABLE", "Ghostscript is not installed on this server.", 503) from None
        except subprocess.CalledProcessError:
            raise ToolError("CONVERSION_FAILED", "Could not convert this PDF to PDF/A.", 422) from None
        with open(dst, "rb") as fh:
            out = fh.read()
    open_pdf(out, limits).close()
    return pdf_result(out, f"{stem(files[0][0])}_pdfa.pdf", limits, {"conformance": "PDF/A-2b"})


def _images_to_pdf(files, options, limits: Limits, accept: list[str]) -> Result:
    if any(ext in (".heic", ".heif") for ext in accept):
        import pillow_heif
        pillow_heif.register_heif_opener()
    need_files(files, 1, 50, accept, limits)
    o = Opts(options)
    page_size = o.str("page_size", "A4", choices=("A4", "Letter", "fit"))
    sizes = {"A4": (595.28, 841.89), "Letter": (612.0, 792.0)}
    doc = pymupdf.open()
    for _, data in files:
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
        if im.width * im.height > MAX_PIXELS:
            raise ToolError("IMAGE_TOO_LARGE", "Image exceeds maximum pixel limit.", 413)
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=92)
        w, h = sizes[page_size] if page_size in sizes else (im.width * 72 / 96, im.height * 72 / 96)
        page = doc.new_page(width=w, height=h)
        page.insert_image(pymupdf.Rect(0, 0, w, h), stream=buf.getvalue(), keep_proportion=True)
    out = doc.tobytes(deflate=True)
    doc.close()
    return pdf_result(out, f"{stem(files[0][0])}.pdf", limits, {"images": len(files)})


def webp_to_pdf(files, extra, options, limits): return _images_to_pdf(files, options, limits, [".webp"])
def tiff_to_pdf(files, extra, options, limits): return _images_to_pdf(files, options, limits, [".tiff", ".tif"])
def bmp_to_pdf(files, extra, options, limits): return _images_to_pdf(files, options, limits, [".bmp"])
def gif_to_pdf(files, extra, options, limits): return _images_to_pdf(files, options, limits, [".gif"])
def heic_to_pdf(files, extra, options, limits): return _images_to_pdf(files, options, limits, [".heic", ".heif"])


def svg_to_pdf(files, extra, options, limits: Limits) -> Result:
    import cairosvg
    need_files(files, 1, 1, [".svg"], limits)
    out = cairosvg.svg2pdf(bytestring=files[0][1])
    open_pdf(out, limits).close()
    return pdf_result(out, f"{stem(files[0][0])}.pdf", limits)


def csv_to_pdf(files, extra, options, limits: Limits) -> Result:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle
    need_files(files, 1, 1, [".csv"], limits)
    text = files[0][1].decode("utf-8", errors="replace")
    rows = list(csv.reader(io.StringIO(text)))[:500]
    if not rows:
        raise ToolError("EMPTY_CSV", "The CSV file has no rows.")
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4))
    tbl = Table(rows)
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e2e8f0")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
    ]))
    doc.build([tbl])
    return pdf_result(buf.getvalue(), f"{stem(files[0][0])}.pdf", limits, {"rows": len(rows)})


def _html_story_to_pdf(body_html: str, filename: str, limits: Limits) -> Result:
    story = pymupdf.Story(html=f"<html><body>{body_html}</body></html>")
    writer_buf = io.BytesIO()
    writer = pymupdf.DocumentWriter(writer_buf)
    rect = pymupdf.Rect(36, 36, 559, 806)
    more = True
    pages = 0
    while more and pages < limits.max_pages:
        dev = writer.begin_page(pymupdf.Rect(0, 0, 595, 842))
        more, _ = story.place(rect)
        story.draw(dev, None)
        writer.end_page()
        pages += 1
    writer.close()
    return pdf_result(writer_buf.getvalue(), filename, limits, {"pages": pages})


def markdown_to_pdf(files, extra, options, limits: Limits) -> Result:
    import markdown as md_lib
    o = Opts(options)
    if files:
        need_files(files, 1, 1, [".md", ".markdown", ".txt"], limits)
        raw = files[0][1].decode("utf-8", errors="replace")
        name = f"{stem(files[0][0])}.pdf"
    else:
        raw = o.str("markdown", required=True, max_len=200_000)
        name = "markdown.pdf"
    rendered = md_lib.markdown(raw, extensions=["tables", "fenced_code"])
    return _html_story_to_pdf(rendered, name, limits)


def epub_to_pdf(files, extra, options, limits: Limits) -> Result:
    import re
    import zipfile
    need_files(files, 1, 1, [".epub"], limits)
    chunks = []
    with zipfile.ZipFile(io.BytesIO(files[0][1]), "r") as zf:
        for name in sorted(zf.namelist()):
            if name.lower().endswith((".xhtml", ".html", ".htm")) and "nav" not in name.lower():
                raw = zf.read(name).decode("utf-8", errors="replace")
                m = re.search(r"<body[^>]*>([\s\S]*?)</body>", raw, re.IGNORECASE)
                chunks.append(m.group(1) if m else raw)
    if not chunks:
        raise ToolError("EMPTY_EPUB", "No readable chapters were found in this EPUB.")
    return _html_story_to_pdf("\n".join(chunks), f"{stem(files[0][0])}.pdf", limits)
