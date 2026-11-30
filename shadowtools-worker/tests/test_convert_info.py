import io
import json
import zipfile

import pymupdf
from conftest import make_image, make_pdf, pdf_page_count, pdf_text


def ok(r):
    assert r.status_code == 200, r.text
    return r


def test_pdf_to_jpg_single_and_zip(call):
    one = ok(call("pdf-to-jpg", [("d.pdf", make_pdf(1))], {"dpi": "72"}))
    assert one.headers["content-type"] == "image/jpeg" and one.content[:3] == b"\xff\xd8\xff"
    z = zipfile.ZipFile(io.BytesIO(ok(call("pdf-to-jpg", [("d.pdf", make_pdf(3))], {"dpi": "72", "pages": "1-2"})).content))
    assert len(z.namelist()) == 2 and all(z.read(n)[:3] == b"\xff\xd8\xff" for n in z.namelist())


def test_jpg_to_pdf_page_sizes_and_exif(call):
    imgs = [("a.jpg", make_image("JPEG")), ("b.png", make_image("PNG", (100, 300))), ("c.webp", make_image("WEBP"))]
    r = ok(call("jpg-to-pdf", imgs, {"page_size": "A4", "margin": 10}))
    doc = pymupdf.open(stream=r.content, filetype="pdf")
    assert doc.page_count == 3
    assert round(doc[0].rect.width) == 842 and round(doc[1].rect.width) == 595  # landscape image -> landscape page (auto)
    fit = pymupdf.open(stream=ok(call("jpg-to-pdf", imgs[:1], {"page_size": "fit", "margin": 0})).content, filetype="pdf")
    assert round(fit[0].rect.width) == 225
    assert call("jpg-to-pdf", [("x.jpg", b"\xff\xd8\xff" + b"notanimage")]).json()["data"]["errorCode"] == "IMAGE_INVALID"


def test_pdf_to_word_produces_docx_with_text(call):
    r = ok(call("pdf-to-word", [("d.pdf", make_pdf(2, "WordText"))]))
    z = zipfile.ZipFile(io.BytesIO(r.content))
    assert b"WordText page 1" in z.read("word/document.xml")


def test_pdf_to_excel_extracts_tables_and_errors_without(call):
    r = ok(call("pdf-to-excel", [("d.pdf", make_pdf(1, table=True))]))
    from openpyxl import load_workbook
    wb = load_workbook(io.BytesIO(r.content))
    vals = [c.value for row in wb.worksheets[0].iter_rows() for c in row]
    assert "r0c0" in vals and "r3c2" in vals
    e = call("pdf-to-excel", [("d.pdf", make_pdf(1))])
    assert e.status_code == 422 and e.json()["data"]["errorCode"] == "NO_TABLES_FOUND"


def test_pdf_to_powerpoint_one_slide_per_page_with_notes(call):
    r = ok(call("pdf-to-powerpoint", [("d.pdf", make_pdf(3, "Slide"))], {"dpi": "100"}))
    from pptx import Presentation
    prs = Presentation(io.BytesIO(r.content))
    assert len(prs.slides) == 3 and "Slide page 2" in prs.slides[1].notes_slide.notes_text_frame.text


def test_text_to_pdf_paginates_and_keeps_text(call):
    text = "\n".join(f"Line {i} of the document" for i in range(200))
    r = ok(call("text-to-pdf", [], {"text": text, "font_size": 11}))
    assert pdf_page_count(r.content) >= 3 and "Line 199 of the document" in pdf_text(r.content)
    assert call("text-to-pdf", [], {"text": ""}).json()["data"]["errorCode"] == "MISSING_OPTION"
    assert call("text-to-pdf", [("a.pdf", make_pdf(1))], {"text": "x"}).json()["data"]["errorCode"] == "WRONG_FILE_COUNT"


def test_html_to_pdf_renders_and_sanitises(call):
    html = "<h1>Invoice</h1><table><tr><td>Total</td><td>42</td></tr></table><script>alert(1)</script><img src='file:///etc/passwd'><iframe src='http://x'></iframe><p style=\"background:url(http://evil/x)\">ok</p>"
    r = ok(call("html-to-pdf", [], {"html": html}))
    t = pdf_text(r.content)
    assert "Invoice" in t and "Total" in t and "alert" not in t and "passwd" not in t and "ok" in t


def test_html_sanitiser_unit():
    from app.tools.html_text import sanitize_html
    out = sanitize_html('<a href="javascript:alert(1)" onclick="x()">l</a><p style="color:red" onmouseover="y()">t</p><svg><script>z</script></svg>')
    assert "onclick" not in out and "onmouseover" not in out and "javascript" not in out and "<svg" not in out and "color:red" in out


def test_metadata_viewer(call):
    doc = pymupdf.open(); doc.new_page(); doc.set_metadata({"title": "My Title", "author": "Ann"})
    r = ok(call("pdf-metadata-viewer", [("d.pdf", doc.tobytes())]))
    info = r.json()
    assert info["title"] == "My Title" and info["author"] == "Ann" and info["pageCount"] == 1 and info["encrypted"] is False
    enc = ok(call("protect-pdf", [("d.pdf", make_pdf(1))], {"password": "pa55word"})).content
    assert ok(call("pdf-metadata-viewer", [("d.pdf", enc)])).json()["encrypted"] is True


def test_comparison_detects_changes(call):
    a, b = make_pdf(2, "Alpha"), make_pdf(3, "Alpha")
    same = ok(call("pdf-comparison", [("a.pdf", a), ("b.pdf", a)])).json()
    assert same["identicalText"] is True and same["pagesWithChanges"] == 0
    diff = ok(call("pdf-comparison", [("a.pdf", a), ("b.pdf", b)])).json()
    assert diff["pagesA"] == 2 and diff["pagesB"] == 3 and diff["linesAdded"] >= 1 and diff["identicalText"] is False
    changed = ok(call("pdf-comparison", [("a.pdf", make_pdf(1, "Alpha")), ("b.pdf", make_pdf(1, "Beta"))])).json()
    assert changed["pages"][0]["changes"][0]["type"] == "changed"
    assert call("pdf-comparison", [("a.pdf", a)]).json()["data"]["errorCode"] == "WRONG_FILE_COUNT"


def test_office_tools_report_unavailable_honestly_when_libreoffice_is_missing(call):
    import shutil
    if shutil.which("soffice") or shutil.which("libreoffice"):
        import pytest; pytest.skip("LibreOffice present: covered by the converter test below")
    for slug, name in [("word-to-pdf", "a.docx"), ("excel-to-pdf", "a.xlsx"), ("powerpoint-to-pdf", "a.pptx")]:
        r = call(slug, [(name, b"PK\x03\x04junk")])
        assert r.status_code == 503 and r.json()["data"]["errorCode"] == "CONVERTER_UNAVAILABLE"


def test_office_tools_with_libreoffice_if_installed(call):
    import shutil, pytest
    if not (shutil.which("soffice") or shutil.which("libreoffice")):
        pytest.skip("LibreOffice not installed on this machine")
    from docx import Document
    from openpyxl import Workbook
    from pptx import Presentation

    d = Document(); d.add_paragraph("Hello from Word"); buf = io.BytesIO(); d.save(buf)
    r_doc = ok(call("word-to-pdf", [("a.docx", buf.getvalue())]))
    assert "Hello from Word" in pdf_text(r_doc.content)

    wb = Workbook(); ws = wb.active; ws["A1"] = "Hello from Excel"; xbuf = io.BytesIO(); wb.save(xbuf)
    r_xls = ok(call("excel-to-pdf", [("a.xlsx", xbuf.getvalue())]))
    assert "Hello from Excel" in pdf_text(r_xls.content)

    prs = Presentation(); slide = prs.slides.add_slide(prs.slide_layouts[1])
    slide.shapes.title.text = "Hello from PowerPoint"; pbuf = io.BytesIO(); prs.save(pbuf)
    r_ppt = ok(call("powerpoint-to-pdf", [("a.pptx", pbuf.getvalue())]))
    assert "Hello from PowerPoint" in pdf_text(r_ppt.content)
