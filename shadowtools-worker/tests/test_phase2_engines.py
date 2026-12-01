"""Real-file tests for Phase-2 PDF engines."""
from __future__ import annotations

import io
import zipfile

import pymupdf
from conftest import make_image, make_pdf


def ok(r):
    assert r.status_code == 200, r.text
    return r


def test_pdf_to_png_single_and_zip(call):
    r1 = ok(call("pdf-to-png", [("one.pdf", make_pdf(1, "Hello"))]))
    assert r1.headers["content-type"] == "image/png"
    assert r1.content.startswith(b"\x89PNG")

    r2 = ok(call("pdf-to-png", [("two.pdf", make_pdf(2, "Multi"))]))
    assert r2.headers["content-type"] == "application/zip"
    with zipfile.ZipFile(io.BytesIO(r2.content)) as zf:
        assert len(zf.namelist()) == 2
        assert all(name.endswith(".png") for name in zf.namelist())


def test_png_to_pdf_creates_valid_pdf(call):
    png = make_image("PNG", (120, 90))
    r = ok(call("png-to-pdf", [("a.png", png), ("b.png", png)], {"page_size": "A4"}))
    assert r.headers["content-type"] == "application/pdf"
    doc = pymupdf.open(stream=r.content, filetype="pdf")
    assert doc.page_count == 2
    doc.close()


def test_extract_pdf_text_returns_real_text(call):
    pdf = make_pdf(2, "ShadowTools Extract")
    r = ok(call("extract-pdf-text", [("sample.pdf", pdf)]))
    data = r.json()
    assert data["totalPages"] == 2
    assert "ShadowTools Extract" in data["fullText"]


def test_remove_pdf_metadata_strips_author_and_title(call):
    doc = pymupdf.open()
    p = doc.new_page()
    p.insert_text((72, 72), "Metadata test")
    doc.set_metadata({"title": "Secret Title", "author": "Secret Author"})
    raw = doc.tobytes()
    doc.close()

    r = ok(call("remove-pdf-metadata", [("secret.pdf", raw)]))
    cleaned = pymupdf.open(stream=r.content, filetype="pdf")
    assert not cleaned.metadata.get("title")
    assert not cleaned.metadata.get("author")
    cleaned.close()


def test_reverse_pdf_pages_reverses_order(call):
    pdf = make_pdf(3, "Rev")
    r = ok(call("reverse-pdf-pages", [("three.pdf", pdf)]))
    doc = pymupdf.open(stream=r.content, filetype="pdf")
    assert doc.page_count == 3
    assert "Rev page 3" in doc[0].get_text()
    assert "Rev page 1" in doc[2].get_text()
    doc.close()


def test_convert_pdf_to_grayscale_produces_valid_pdf(call):
    pdf = make_pdf(2, "Color Page")
    r = ok(call("convert-pdf-to-grayscale", [("color.pdf", pdf)], {"dpi": "72"}))
    assert r.headers["content-type"] == "application/pdf"
    doc = pymupdf.open(stream=r.content, filetype="pdf")
    assert doc.page_count == 2
    doc.close()
