"""Real-input tests for all Phase 3 PDF worker engines (Convert, Organize, Edit, Security, Optimize, OCR, Forms, Signatures, Extract, Compare, Advanced, Info, AI)."""
from __future__ import annotations

import io
import json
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


def test_convert_pdf_extra_formats(call):
    pdf = _pdf_bytes(["Hello World\nName: Alice"])
    for slug in ("pdf-to-webp", "pdf-to-tiff", "pdf-to-bmp", "pdf-to-gif", "pdf-to-svg", "pdf-to-html", "pdf-to-txt", "pdf-to-markdown", "pdf-to-epub", "pdf-to-rtf", "pdf-to-json", "pdf-to-xml", "pdf-to-pdfa"):
        r = call(slug, [("a.pdf", pdf)])
        assert r.status_code == 200, f"{slug} failed: {r.text}"
        assert len(r.content) > 20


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


def test_convert_to_pdf_extra_formats(call):
    for fmt, ext, slug in [("WEBP", "webp", "webp-to-pdf"), ("TIFF", "tiff", "tiff-to-pdf"), ("BMP", "bmp", "bmp-to-pdf"), ("GIF", "gif", "gif-to-pdf")]:
        buf = io.BytesIO()
        Image.new("RGB", (40, 40), (200, 40, 40)).save(buf, format=fmt)
        r = call(slug, [(f"img.{ext}", buf.getvalue())])
        assert r.status_code == 200 and r.content.startswith(b"%PDF-")

    svg = b'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><rect width="100" height="50" fill="blue"/></svg>'
    assert call("svg-to-pdf", [("a.svg", svg)]).status_code == 200
    assert call("csv-to-pdf", [("a.csv", b"col1,col2\n1,2\n")]).status_code == 200
    assert call("markdown-to-pdf", [("a.md", b"# Heading\n\nParagraph text")]).status_code == 200

    # EPUB -> PDF
    from ebooklib import epub
    import tempfile
    book = epub.EpubBook()
    book.set_identifier("t1")
    book.set_title("Test")
    c = epub.EpubHtml(title="Ch1", file_name="ch1.xhtml", lang="en")
    c.content = "<h1>Hello EPUB</h1><p>Content</p>"
    book.add_item(c)
    book.spine = [c]
    with tempfile.NamedTemporaryFile(suffix=".epub") as tf:
        epub.write_epub(tf.name, book)
        tf.seek(0)
        assert call("epub-to-pdf", [("book.epub", tf.read())]).status_code == 200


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

    rtf = b"{\\rtf1\\ansi Hello RTF World}"
    assert call("rtf-to-pdf", [("a.rtf", rtf)]).status_code == 200


def test_organize_extra_engines(call):
    pdf2 = _pdf_bytes(["Page 1", "Chapter 1\nPage 2", "Chapter 2\nPage 3"])
    assert call("organize-pdf-pages", [("a.pdf", pdf2)], {"order": "3,1,2", "rotate": 90}).status_code == 200
    assert call("add-blank-pages", [("a.pdf", pdf2)], {"count": 1, "position": "end"}).status_code == 200
    assert call("duplicate-pdf-pages", [("a.pdf", pdf2)], {"pages": "1", "copies": 2}).status_code == 200
    assert call("sort-pdf-pages", [("a.pdf", pdf2)], {"mode": "odd_first"}).status_code == 200
    assert call("crop-pdf", [("a.pdf", pdf2)], {"left": 5, "right": 5, "top": 5, "bottom": 5}).status_code == 200
    assert call("resize-pdf-pages", [("a.pdf", pdf2)], {"page_size": "Letter"}).status_code == 200
    assert call("change-pdf-page-size", [("a.pdf", pdf2)], {"page_size": "A5"}).status_code == 200
    assert call("add-headers-and-footers", [("a.pdf", pdf2)], {"header": "Top", "footer": "Page {page}"}).status_code == 200

    pdf_blank = _pdf_bytes(["Content"], blank_last=True)
    r_nb = call("remove-blank-pages", [("b.pdf", pdf_blank)])
    assert r_nb.status_code == 200
    assert pymupdf.open(stream=r_nb.content, filetype="pdf").page_count == 1

    assert call("interleave-pdf-pages", [("a.pdf", pdf2), ("b.pdf", pdf2)]).status_code == 200
    assert call("split-pdf-by-page-count", [("a.pdf", pdf2)], {"every": 2}).status_code == 200
    assert call("split-pdf-by-file-size", [("a.pdf", pdf2)], {"max_mb": 0.1}).status_code == 200
    assert call("split-pdf-by-text", [("a.pdf", pdf2)], {"delimiter": "Chapter"}).status_code == 200

    # Bookmark split
    d = pymupdf.open(stream=pdf2, filetype="pdf")
    d.set_toc([[1, "Intro", 1], [1, "Next", 2]])
    r_bm = call("split-pdf-by-bookmarks", [("bm.pdf", d.tobytes())])
    d.close()
    assert r_bm.status_code == 200


def test_edit_security_optimize_extra(call):
    pdf = _pdf_bytes(["Confidential email: secret@example.com\nHello World"])
    png = _png_bytes()

    assert call("edit-pdf-text", [("a.pdf", pdf)], {"find_text": "Hello", "replace_text": "Hi"}).status_code == 200
    assert call("add-text-to-pdf", [("a.pdf", pdf)], {"text": "Added Note"}).status_code == 200
    assert call("add-images-to-pdf", [("a.pdf", pdf)], {}, extra=("image", "img.png", png)).status_code == 200
    assert call("add-shapes-to-pdf", [("a.pdf", pdf)], {"shape": "rect"}).status_code == 200
    assert call("draw-on-pdf", [("a.pdf", pdf)], {"strokes": "[[10,10],[50,50]]"}).status_code == 200
    assert call("highlight-pdf", [("a.pdf", pdf)], {"query": "Hello"}).status_code == 200
    assert call("underline-pdf-text", [("a.pdf", pdf)], {"query": "Hello"}).status_code == 200
    assert call("strikethrough-pdf-text", [("a.pdf", pdf)], {"query": "Hello"}).status_code == 200
    assert call("add-comments-to-pdf", [("a.pdf", pdf)], {"comment": "Review this"}).status_code == 200
    assert call("add-sticky-notes", [("a.pdf", pdf)], {"comment": "Sticky"}).status_code == 200
    assert call("remove-watermark", [("a.pdf", pdf)]).status_code == 200
    assert call("change-pdf-background-color", [("a.pdf", pdf)], {"color": "#fef9c3"}).status_code == 200
    assert call("add-pdf-background", [("a.pdf", pdf)], {}, extra=("image", "bg.png", png)).status_code == 200
    assert call("add-links-to-pdf", [("a.pdf", pdf)], {"url": "https://example.com"}).status_code == 200
    assert call("edit-pdf-metadata", [("a.pdf", pdf)], {"title": "Updated Title", "author": "Shadow"}).status_code == 200
    assert call("add-stamps-to-pdf", [("a.pdf", pdf)], {"stamp": "APPROVED"}).status_code == 200

    assert call("set-pdf-permissions", [("a.pdf", pdf)], {"owner_password": "secret123", "allow_print": True}).status_code == 200
    r_red = call("redact-pdf", [("a.pdf", pdf)], {"pattern": "emails"})
    assert r_red.status_code == 200
    red_txt = pymupdf.open(stream=r_red.content, filetype="pdf")[0].get_text("text")
    assert "secret@example.com" not in red_txt

    assert call("permanently-remove-sensitive-information", [("a.pdf", pdf)], {"terms": "Confidential"}).status_code == 200
    assert call("remove-hidden-information", [("a.pdf", pdf)]).status_code == 200
    assert call("verify-pdf-integrity", [("a.pdf", pdf)]).json()["valid_pdf"] is True
    assert call("convert-pdf-to-black-and-white", [("a.pdf", pdf)]).status_code == 200
    assert call("flatten-pdf", [("a.pdf", pdf)]).status_code == 200
    assert call("linearize-pdf", [("a.pdf", pdf)]).status_code == 200
    assert call("repair-pdf", [("a.pdf", pdf)]).status_code == 200
    assert call("remove-duplicate-pdf-objects", [("a.pdf", pdf)]).status_code == 200
    assert call("remove-embedded-images", [("a.pdf", pdf)]).status_code == 200
    assert call("remove-embedded-fonts", [("a.pdf", pdf)]).status_code == 200


def test_ocr_and_scanning_engines(call):
    scan = _scanned_pdf_bytes()
    assert call("ocr-pdf", [("scan.pdf", scan)]).status_code == 200
    assert call("ocr-selected-pages", [("scan.pdf", scan)], {"pages": "1"}).status_code == 200
    assert call("ocr-selected-region", [("scan.pdf", scan)], {"page": 1}).status_code == 200
    assert call("scan-to-pdf", [("img.png", _png_bytes(300, 120, (255, 255, 255)))]).status_code == 200
    assert call("detect-pdf-document-language", [("scan.pdf", scan)]).status_code == 200
    assert call("auto-rotate-scanned-pages", [("scan.pdf", scan)]).status_code == 200
    assert call("deskew-scanned-pdf", [("scan.pdf", scan)]).status_code == 200
    assert call("remove-scan-noise", [("scan.pdf", scan)]).status_code == 200
    assert call("enhance-scanned-pdf", [("scan.pdf", scan)]).status_code == 200
    assert call("ocr-to-txt", [("scan.pdf", scan)]).status_code == 200
    assert call("ocr-to-word", [("scan.pdf", scan)]).status_code == 200
    assert call("ocr-to-excel", [("scan.pdf", scan)]).status_code == 200
    assert call("ocr-to-csv", [("scan.pdf", scan)]).status_code == 200
    assert call("ocr-to-json", [("scan.pdf", scan)]).status_code == 200
    assert call("ocr-handwriting", [("scan.pdf", scan)]).status_code == 200
    assert call("ocr-receipt", [("scan.pdf", scan)]).status_code == 200
    assert call("ocr-invoice", [("scan.pdf", scan)]).status_code == 200
    assert call("ocr-id-card", [("scan.pdf", scan)]).status_code == 200
    assert call("ocr-passport", [("scan.pdf", scan)]).status_code == 200


def test_forms_signatures_extract_compare_advanced_info(call):
    r_form = call("create-pdf-forms", [], {"fields": "full_name,email"})
    assert r_form.status_code == 200
    form_pdf = r_form.content

    assert call("extract-pdf-form-fields", [("f.pdf", form_pdf)]).json()["count"] == 2
    r_fill = call("fill-pdf-forms", [("f.pdf", form_pdf)], {"values": '{"full_name":"Sokha","email":"s@example.com"}'})
    assert r_fill.status_code == 200
    assert call("validate-pdf-form-fields", [("filled.pdf", r_fill.content)]).json()["valid"] is True
    assert call("flatten-pdf-forms", [("filled.pdf", r_fill.content)]).status_code == 200
    assert call("pdf-form-templates", [], {"template": "contact"}).status_code == 200
    assert call("edit-pdf-form-fields", [("f.pdf", form_pdf)], {"rename": '{"email":"work_email"}'}).status_code == 200

    r_sig = call("request-electronic-signature", [("f.pdf", form_pdf)], {"signer_name": "Sokha"})
    assert r_sig.status_code == 200
    sig_check = call("verify-pdf-signature", [("s.pdf", r_sig.content)]).json()
    assert sig_check["signature_fields_count"] == 1 and sig_check["cryptographically_verified"] is False
    assert call("add-multiple-signature-fields", [("f.pdf", form_pdf)], {"count": 2}).status_code == 200
    assert call("signature-placement-tool", [("f.pdf", form_pdf)]).status_code == 200

    rich_pdf = _scanned_pdf_bytes("Title: Report\nAuthor: Sokha")
    d = pymupdf.open(stream=rich_pdf, filetype="pdf")
    d[0].insert_text(pymupdf.Point(20, 40), "Key: Value\nHello Link", fontsize=12)
    d[0].insert_link({"kind": pymupdf.LINK_URI, "from": pymupdf.Rect(20, 20, 120, 50), "uri": "https://example.com"})
    d[0].add_text_annot(pymupdf.Point(50, 50), "Note")
    d.set_toc([[1, "Start", 1]])
    d.embfile_add("hello.txt", b"hello")
    rich = d.tobytes()
    d.close()

    assert call("extract-pdf-images", [("r.pdf", rich)]).status_code == 200
    assert call("extract-pdf-links", [("r.pdf", rich)]).json()["count"] == 1
    assert call("extract-pdf-annotations", [("r.pdf", rich)]).json()["count"] == 1
    assert call("extract-pdf-attachments", [("r.pdf", rich)]).status_code == 200
    assert call("extract-pdf-bookmarks", [("r.pdf", rich)]).json()["count"] == 1
    assert call("extract-pdf-fonts", [("r.pdf", rich)]).json()["count"] >= 1
    assert call("extract-pdf-page-dimensions", [("r.pdf", rich)]).status_code == 200
    assert call("extract-pdf-colors", [("r.pdf", rich)]).status_code == 200
    assert call("extract-pdf-structured-data", [("r.pdf", rich)]).status_code == 200
    assert call("extract-pdf-key-value-pairs", [("r.pdf", rich)]).status_code == 200

    assert call("compare-pdf-metadata", [("a.pdf", rich), ("b.pdf", rich)]).json()["identical"] is True
    assert call("visual-pdf-comparison", [("a.pdf", rich), ("b.pdf", rich)]).status_code == 200
    assert call("pdf-full-text-search", [("r.pdf", rich)], {"query": "Hello"}).json()["total_matches"] >= 1
    assert call("pdf-bookmark-manager", [("r.pdf", rich)], {"bookmarks": '[{"level":1,"title":"Ch 1","page":1}]'}).status_code == 200
    assert call("pdf-table-of-contents-generator", [("r.pdf", rich)]).status_code == 200

    assert call("pdfa-validator", [("r.pdf", rich)]).status_code == 200
    assert call("pdf-portfolio-creator", [("a.pdf", rich), ("b.pdf", rich)]).status_code == 200
    assert call("n-up-pdf", [("r.pdf", rich)], {"n": 2}).status_code == 200
    assert call("pdf-booklet-maker", [("r.pdf", rich)]).status_code == 200
    assert call("add-margins-to-pdf", [("r.pdf", rich)], {"margin_pt": 20}).status_code == 200
    assert call("qr-code-generator-for-pdf", [("r.pdf", rich)], {"content": "https://example.com"}).status_code == 200
    assert call("pdf-structure-analyzer", [("r.pdf", rich)]).json()["page_count"] == 1
    assert call("pdf-encryption-inspector", [("r.pdf", rich)]).json()["encrypted"] is False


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

    r_txt = call("ocr-to-txt", [("khmer_scan.pdf", kh_scan)], {"lang": "khm"})
    assert r_txt.status_code == 200
    text = r_txt.content.decode("utf-8", errors="replace")
    assert any("\u1780" <= ch <= "\u17ff" for ch in text), f"Expected Khmer Unicode in OCR output, got: {text!r}"

    r_pdf = call("ocr-pdf", [("khmer_scan.pdf", kh_scan)], {"lang": "khm"})
    assert r_pdf.status_code == 200
    assert r_pdf.content.startswith(b"%PDF")

