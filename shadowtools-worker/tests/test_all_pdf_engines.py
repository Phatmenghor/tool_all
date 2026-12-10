"""Real-input tests for the curated PDF worker engines (the 61 server-side flagship PDF tools)."""
from __future__ import annotations

import io
import json
import re
import zipfile

import pymupdf
import pytest
from PIL import Image, ImageDraw

from app.tools import REGISTRY


def _pdf_bytes(pages: list[str] | None = None, *, blank_last: bool = False) -> bytes:
    doc = pymupdf.open()
    for i, text in enumerate(pages or ["Hello ShadowTools Page 1\nKey: Value1\nEmail: test@example.com"]):
        p = doc.new_page(width=595, height=842)
        if text:
            p.insert_text(pymupdf.Point(72, 90), text, fontsize=14)
    if blank_last:
        doc.new_page(width=595, height=842)
    data = doc.tobytes()
    doc.close()
    return data


def _scanned_pdf_bytes(text: str = "INVOICE 12345 Total $99.50 Date 2026-12-01") -> bytes:
    img = Image.new("RGB", (900, 260), "white")
    draw = ImageDraw.Draw(img)
    draw.text((40, 80), text, fill="black")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    doc = pymupdf.open()
    p = doc.new_page(width=595, height=200)
    p.insert_image(p.rect, stream=buf.getvalue())
    data = doc.tobytes()
    doc.close()
    return data


def _png_bytes(w: int = 80, h: int = 80, color=(20, 120, 220)) -> bytes:
    im = Image.new("RGB", (w, h), color)
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return buf.getvalue()


KEPT_PDF_SERVER_TOOLS = frozenset("""
pdf-to-word pdf-to-excel pdf-to-powerpoint pdf-to-jpg pdf-to-png pdf-to-webp pdf-to-txt pdf-to-csv pdf-to-html pdf-to-markdown pdf-to-json pdf-to-pdfa
word-to-pdf excel-to-pdf powerpoint-to-pdf jpg-to-pdf png-to-pdf webp-to-pdf tiff-to-pdf svg-to-pdf html-to-pdf markdown-to-pdf text-to-pdf
merge-pdf split-pdf split-pdf-by-page-count split-pdf-by-file-size extract-pdf-pages delete-pdf-pages rearrange-pdf-pages rotate-pdf reverse-pdf-pages crop-pdf resize-pdf-pages
add-page-numbers add-headers-and-footers watermark-pdf remove-watermark add-text-to-pdf add-images-to-pdf n-up-pdf pdf-booklet-maker
compress-pdf flatten-pdf repair-pdf convert-pdf-to-grayscale protect-pdf unlock-pdf redact-pdf remove-pdf-metadata
ocr-pdf sign-pdf verify-pdf-signature fill-pdf-forms flatten-pdf-forms extract-pdf-text extract-pdf-images extract-pdf-tables pdf-comparison pdf-metadata-viewer pdf-metadata-editor
""".split())


def test_registry_holds_exactly_the_61_curated_pdf_tools():
    from pathlib import Path

    from app.tools import REGISTRY

    pdf_registered = {s for s, t in REGISTRY.items() if not t.fn.__module__.rsplit(".", 1)[-1].startswith(("dev_", "image_", "text_", "file_", "office_", "data_", "qr_", "barcode_", "calc_", "time_", "unit_", "random_", "color_", "font_", "gif_tools", "seo_tools", "security_tools", "chart_tools", "social_tools", "acct_tools", "biz_tools", "print_tools", "proj_tools", "edu_tools", "geo_tools", "est_tools", "sci_tools", "hlth_tools", "cook_tools", "audio_tools", "video_tools", "db_tools", "sysadmin_tools", "api_tools", "email_tools", "home_tools", "prompt_tools", "legal_tools"))}
    assert len(KEPT_PDF_SERVER_TOOLS) == 61
    assert pdf_registered == KEPT_PDF_SERVER_TOOLS
    # every curated tool is exercised by name somewhere in the worker test-suite
    tests = "\n".join(p.read_text(encoding="utf-8") for p in Path(__file__).parent.glob("test_*.py"))
    untested = sorted(s for s in KEPT_PDF_SERVER_TOOLS if f'"{s}"' not in tests)
    assert not untested, f"no test mentions: {untested}"


def test_removed_pdf_tools_are_really_gone(call):
    for slug in ("pdf-to-tiff", "pdf-to-epub", "rtf-to-pdf", "csv-to-pdf", "edit-pdf", "organize-pdf-pages", "highlight-pdf", "ocr-to-txt", "create-pdf-forms", "pdf-structure-analyzer"):
        r = call(slug, [("a.pdf", _pdf_bytes())])
        assert r.status_code == 404 or r.json()["data"]["errorCode"] == "UNKNOWN_TOOL", slug


def test_convert_pdf_formats(call):
    pdf = _pdf_bytes(["Hello World\nName: Alice"])
    for slug in ("pdf-to-webp", "pdf-to-html", "pdf-to-txt", "pdf-to-markdown", "pdf-to-json", "pdf-to-pdfa"):
        r = call(slug, [("a.pdf", pdf)])
        assert r.status_code == 200, f"{slug} failed: {r.text}"
        assert len(r.content) > 20


def test_pdf_to_excel_one_styled_sheet_per_table(call):
    from openpyxl import load_workbook
    from reportlab.platypus import PageBreak, SimpleDocTemplate, Table, TableStyle
    from reportlab.lib import colors
    buf = io.BytesIO()
    grid = TableStyle([("GRID", (0, 0), (-1, -1), 1, colors.black)])
    t1 = Table([["Name", "Score"], ["Alice", "95"], ["Bob", "88"]]); t1.setStyle(grid)
    t2 = Table([["Month", "Revenue", "Cost"], ["Jan", "1200", "800"], ["Feb", "1300", "900"], ["Mar", "1250", "850"]]); t2.setStyle(grid)
    SimpleDocTemplate(buf).build([t1, PageBreak(), t2])
    r = call("pdf-to-excel", [("two.pdf", buf.getvalue())])
    assert r.status_code == 200, r.text
    wb = load_workbook(io.BytesIO(r.content))
    assert len(wb.worksheets) == 2 and wb.sheetnames[0].startswith("Page 1 - Table")
    for ws in wb.worksheets:
        assert ws["A1"].fill.fgColor.rgb == "FF1F4E79" and ws["A1"].font.bold
        assert ws.freeze_panes == "A2" and ws.auto_filter.ref and ws.auto_filter.ref.startswith("A1:")


def test_pdf_to_pdfa_is_real_pdfa(call):
    """The output must carry what PDF/A-2b requires: the sRGB OutputIntent, the PDF/A XMP id and embedded fonts."""
    r = call("pdf-to-pdfa", [("a.pdf", _pdf_bytes(["Archive me\nPage text"]))])
    assert r.status_code == 200, r.text
    doc = pymupdf.open(stream=r.content, filetype="pdf")
    kind, value = doc.xref_get_key(doc.pdf_catalog(), "OutputIntents")
    assert kind == "array" and value != "[]"
    xmp = doc.get_xml_metadata()
    assert re.search(r"pdfaid:part\W{1,2}2", xmp) and re.search(r"pdfaid:conformance\W{1,2}B", xmp)
    assert all(f[1] not in ("", "n/a") for page in doc for f in page.get_fonts())
    doc.close()


def test_pdf_to_csv_and_extract_tables(call):
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle
    from reportlab.lib import colors
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf)
    t = Table([["Name", "Score"], ["Alice", "95"], ["Bob", "88"]])
    t.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 1, colors.black)]))
    doc.build([t])
    pdf = buf.getvalue()

    r_csv = call("pdf-to-csv", [("tbl.pdf", pdf)])
    assert r_csv.status_code == 200 and b"Alice" in r_csv.content

    r_tab = call("extract-pdf-tables", [("tbl.pdf", pdf)])
    assert r_tab.status_code == 200 and len(r_tab.json()["tables"]) >= 1


def test_convert_to_pdf_formats(call):
    for fmt, ext, slug in [("WEBP", "webp", "webp-to-pdf"), ("TIFF", "tiff", "tiff-to-pdf")]:
        buf = io.BytesIO()
        Image.new("RGB", (40, 40), (200, 40, 40)).save(buf, format=fmt)
        r = call(slug, [(f"img.{ext}", buf.getvalue())])
        assert r.status_code == 200 and r.content.startswith(b"%PDF-")

    svg = b'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><rect width="100" height="50" fill="blue"/></svg>'
    assert call("svg-to-pdf", [("a.svg", svg)]).status_code == 200
    assert call("markdown-to-pdf", [("a.md", b"# Heading\n\nParagraph text")]).status_code == 200


def test_libreoffice_conversions_with_real_files(call):
    from docx import Document
    from openpyxl import Workbook
    from pptx import Presentation

    dbuf = io.BytesIO()
    d = Document(); d.add_paragraph("Hello LibreOffice DOCX")
    d.save(dbuf)
    assert call("word-to-pdf", [("a.docx", dbuf.getvalue())]).status_code == 200

    xbuf = io.BytesIO()
    wb = Workbook(); wb.active.append(["A", "B"]); wb.save(xbuf)
    assert call("excel-to-pdf", [("a.xlsx", xbuf.getvalue())]).status_code == 200

    pbuf = io.BytesIO()
    prs = Presentation(); prs.slides.add_slide(prs.slide_layouts[0]).shapes.title.text = "Hello PPTX"; prs.save(pbuf)
    assert call("powerpoint-to-pdf", [("a.pptx", pbuf.getvalue())]).status_code == 200


def test_organize_extra_engines(call):
    pdf2 = _pdf_bytes(["Page 1", "Chapter 1\nPage 2", "Chapter 2\nPage 3"])
    assert call("crop-pdf", [("a.pdf", pdf2)], {"left": 5, "right": 5, "top": 5, "bottom": 5}).status_code == 200
    assert call("resize-pdf-pages", [("a.pdf", pdf2)], {"page_size": "Letter"}).status_code == 200
    assert call("add-headers-and-footers", [("a.pdf", pdf2)], {"header": "Top", "footer": "Page {page}"}).status_code == 200
    assert call("split-pdf-by-page-count", [("a.pdf", pdf2)], {"every": 2}).status_code == 200
    assert call("split-pdf-by-file-size", [("a.pdf", pdf2)], {"max_mb": 0.1}).status_code == 200


def test_edit_security_optimize_extra(call):
    pdf = _pdf_bytes(["Confidential email: secret@example.com\nHello World"])
    png = _png_bytes()

    assert call("add-text-to-pdf", [("a.pdf", pdf)], {"text": "Added Note"}).status_code == 200
    assert call("add-images-to-pdf", [("a.pdf", pdf)], {}, extra=("image", "img.png", png)).status_code == 200
    assert call("remove-watermark", [("a.pdf", pdf)]).status_code == 200
    r_meta = call("pdf-metadata-editor", [("a.pdf", pdf)], {"title": "Updated Title", "author": "Shadow"})
    assert r_meta.status_code == 200
    assert pymupdf.open(stream=r_meta.content, filetype="pdf").metadata["title"] == "Updated Title"

    r_red = call("redact-pdf", [("a.pdf", pdf)], {"pattern": "emails"})
    assert r_red.status_code == 200
    red_txt = pymupdf.open(stream=r_red.content, filetype="pdf")[0].get_text("text")
    assert "secret@example.com" not in red_txt

    assert call("flatten-pdf", [("a.pdf", pdf)]).status_code == 200
    assert call("repair-pdf", [("a.pdf", pdf)]).status_code == 200


def test_ocr_engine(call):
    scan = _scanned_pdf_bytes()
    assert call("ocr-pdf", [("scan.pdf", scan)]).status_code == 200


def _form_pdf(*fields: str, signature: bool = False) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    for i, name in enumerate(fields):
        w = pymupdf.Widget()
        w.field_name = name
        w.field_type = pymupdf.PDF_WIDGET_TYPE_TEXT
        w.rect = pymupdf.Rect(72, 100 + i * 40, 300, 125 + i * 40)
        page.add_widget(w)
    if signature:
        w = pymupdf.Widget()
        w.field_name = "Signature1"
        w.field_type = pymupdf.PDF_WIDGET_TYPE_SIGNATURE
        w.rect = pymupdf.Rect(72, 400, 300, 450)
        page.add_widget(w)
    data = doc.tobytes()
    doc.close()
    return data


def test_forms_signatures_extract_compare_advanced_info(call):
    form_pdf = _form_pdf("full_name", "email")
    r_fill = call("fill-pdf-forms", [("f.pdf", form_pdf)], {"values": '{"full_name":"Sokha","email":"s@example.com"}'})
    assert r_fill.status_code == 200
    assert call("flatten-pdf-forms", [("filled.pdf", r_fill.content)]).status_code == 200

    sig_check = call("verify-pdf-signature", [("s.pdf", _form_pdf(signature=True))]).json()
    assert sig_check["signature_fields_count"] == 1 and sig_check["cryptographically_verified"] is False

    rich_pdf = _scanned_pdf_bytes("Title: Report\nAuthor: Sokha")
    d = pymupdf.open(stream=rich_pdf, filetype="pdf")
    d[0].insert_text(pymupdf.Point(20, 40), "Key: Value\nHello Link", fontsize=12)
    rich = d.tobytes()
    d.close()

    assert call("extract-pdf-images", [("r.pdf", rich)]).status_code == 200
    assert call("n-up-pdf", [("r.pdf", rich)], {"n": 2}).status_code == 200
    assert call("pdf-booklet-maker", [("r.pdf", rich)]).status_code == 200


def test_khmer_ocr_with_khm_lang(call):
    import fitz

    src = fitz.open()
    page = src.new_page(width=640, height=220)
    page.insert_htmlbox(
        fitz.Rect(30, 40, 610, 180),
        '<p style="font-family: \'Khmer Sangam MN\', \'Khmer MN\', sans-serif; font-size: 32px;">សួស្តី កម្ពុជា ២០២៦</p>',
    )
    pix = page.get_pixmap(dpi=250)
    src.close()

    scan_doc = fitz.open()
    scan_page = scan_doc.new_page(width=pix.width, height=pix.height)
    scan_page.insert_image(fitz.Rect(0, 0, pix.width, pix.height), stream=pix.tobytes("png"))
    kh_scan = scan_doc.tobytes()
    scan_doc.close()

    r_pdf = call("ocr-pdf", [("khmer_scan.pdf", kh_scan)], {"lang": "khm"})
    assert r_pdf.status_code == 200
    assert r_pdf.content.startswith(b"%PDF")
