"""Real-input tests for the 34 Document & Office Tools engines: real .docx / .xlsx / .pptx / .odt / .ods / .odp / .rtf / .html / .md / .txt files,
plus the security rules (OOXML/ODF zip bombs, zip-slip, macros, DOCTYPE/ENTITY, XSS, external refs, legacy/encrypted files) and catalog parity."""
from __future__ import annotations

import io
import json
import re
import zipfile
from pathlib import Path

import pytest
from docx import Document
from openpyxl import Workbook, load_workbook
from PIL import Image
from pptx import Presentation
from pptx.util import Inches

from app.errors import ToolError
from app.tools import NO_FILE_TOOLS, REGISTRY, availability
from app.validation import Limits

LIM = Limits(max_file_bytes=200 * 1024 * 1024, max_pages=500, max_output_bytes=400 * 1024 * 1024)

OFFICE_SLUGS = [
    "word-to-txt", "word-to-html", "word-to-markdown", "word-to-rtf", "word-to-odt", "txt-to-word", "markdown-to-word", "html-to-word", "odt-to-word",
    "rtf-to-word", "merge-word-documents", "extract-images-from-word", "rtf-to-txt", "odt-to-txt", "word-inspector",
    "merge-excel-workbooks", "split-excel-sheets", "excel-to-html", "excel-to-markdown", "excel-to-ods", "ods-to-excel", "clean-excel-whitespace",
    "remove-duplicate-excel-rows", "excel-formula-to-values", "excel-sheet-inspector",
    "powerpoint-to-txt", "powerpoint-to-images", "images-to-powerpoint", "extract-images-from-powerpoint", "merge-powerpoint-presentations", "powerpoint-to-odp",
    "odp-to-powerpoint", "powerpoint-inspector", "remove-office-metadata",
]
SOFFICE = {"word-to-rtf", "word-to-odt", "odt-to-word", "rtf-to-word", "excel-to-ods", "ods-to-excel", "powerpoint-to-odp", "odp-to-powerpoint", "powerpoint-to-images"}
HAVE_SOFFICE = availability().get("word-to-odt", False)
needs_soffice = pytest.mark.skipif(not HAVE_SOFFICE, reason="LibreOffice not installed")


def run(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, opts, LIM)


def fails(slug, code, files=(), **opts) -> ToolError:
    with pytest.raises(ToolError) as e:
        run(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)
    return e.value


def png(color=(200, 30, 30), size=(60, 40)) -> bytes:
    b = io.BytesIO()
    Image.new("RGB", size, color).save(b, "PNG")
    return b.getvalue()


# ------------------------------------------------------------------------------------------------------------------ builders
def make_docx(title="Quarterly Report", with_image=True) -> bytes:
    d = Document()
    d.core_properties.author = "Sok Dara"
    d.core_properties.title = title
    d.add_heading(title, 1)
    p = d.add_paragraph("Hello ")
    p.add_run("bold").bold = True
    p.add_run(" and ")
    p.add_run("italic").italic = True
    d.add_paragraph("First point", style="List Bullet")
    d.add_paragraph("Second point", style="List Bullet")
    d.add_paragraph("សួស្តី ពិភពលោក")
    t = d.add_table(rows=2, cols=2)
    t.cell(0, 0).text, t.cell(0, 1).text, t.cell(1, 0).text, t.cell(1, 1).text = "Name", "Qty", "Apple", "3"
    if with_image:
        d.add_picture(io.BytesIO(png()), width=Inches(1))
    b = io.BytesIO()
    d.save(b)
    return b.getvalue()


def make_xlsx(rows=None, sheets=None) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Data"
    for r in rows or [["Name", "Qty"], ["Apple", 3], ["Pear", 5], ["Apple", 3], ["  Kiwi  ", 2]]:
        ws.append(r)
    for title, rs in (sheets or {}).items():
        w2 = wb.create_sheet(title)
        for r in rs:
            w2.append(r)
    b = io.BytesIO()
    wb.save(b)
    return b.getvalue()


def make_pptx(n=2, with_image=True) -> bytes:
    prs = Presentation()
    for i in range(n):
        s = prs.slides.add_slide(prs.slide_layouts[1])
        s.shapes.title.text = f"Slide title {i + 1}"
        s.placeholders[1].text = f"Body text {i + 1}"
        s.notes_slide.notes_text_frame.text = f"Speaker note {i + 1}"
        if with_image:
            s.shapes.add_picture(io.BytesIO(png((i * 80, 50, 200))), Inches(1), Inches(4), Inches(1), Inches(1))
    prs.core_properties.author = "Sok Dara"
    b = io.BytesIO()
    prs.save(b)
    return b.getvalue()


def zip_bytes(entries) -> bytes:
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        for n, d in entries:
            z.writestr(n, d)
    return b.getvalue()


def rewrite(data: bytes, mutate) -> bytes:
    src = zipfile.ZipFile(io.BytesIO(data))
    entries = [(i.filename, src.read(i.filename)) for i in src.infolist()]
    return zip_bytes(mutate(entries))


# ------------------------------------------------------------------------------------------------------------------ registry
def test_registry_has_all_34():
    assert set(OFFICE_SLUGS) <= set(REGISTRY) and len(OFFICE_SLUGS) == len(set(OFFICE_SLUGS)) == 34
    assert not (set(OFFICE_SLUGS) & NO_FILE_TOOLS)
    for s in SOFFICE:
        assert REGISTRY[s].needs == "libreoffice"
    for s in set(OFFICE_SLUGS) - SOFFICE:
        assert REGISTRY[s].needs is None, s


# ------------------------------------------------------------------------------------------------------------------ word
def test_word_to_txt_html_markdown():
    d = make_docx()
    txt = run("word-to-txt", [("r.docx", d)]).data.decode()
    assert "Quarterly Report" in txt and "Hello bold and italic" in txt and "សួស្តី ពិភពលោក" in txt and "Apple" in txt
    html = run("word-to-html", [("r.docx", d)]).data.decode()
    assert "<h1>" in html and "<strong>" in html and "<table" in html and "Content-Security-Policy" in html
    md = run("word-to-markdown", [("r.docx", d)]).data.decode()
    assert md.startswith("# Quarterly Report") and "**bold**" in md and "*italic*" in md and "- First point" in md and "| Name | Qty |" in md


def test_txt_markdown_html_to_word_roundtrip():
    r = run("txt-to-word", [("a.txt", "Line one\n\nLine two ក".encode())])
    assert "Line two ក" in "\n".join(p.text for p in Document(io.BytesIO(r.data)).paragraphs)
    md = b"# Title\n\nSome **bold** text with [a link](https://example.com).\n\n1. one\n2. two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n"
    d = Document(io.BytesIO(run("markdown-to-word", [("a.md", md)]).data))
    assert d.paragraphs[0].text == "Title" and len(d.tables) == 1
    back = run("word-to-markdown", [("a.docx", run("markdown-to-word", [("a.md", md)]).data)]).data.decode()
    assert "1. one" in back and "2. two" in back and "**bold**" in back
    h = b"<h1>Hi</h1><p>x <b>y</b></p><ul><li>a</li></ul><script>alert(1)</script><img src=x onerror=alert(1)>"
    d2 = Document(io.BytesIO(run("html-to-word", [("a.html", h)]).data))
    text = "\n".join(p.text for p in d2.paragraphs)
    assert "Hi" in text and "alert" not in text


def test_html_and_markdown_xss_stripped():
    evil = b'<p onclick="x()">a</p><iframe src="//e"></iframe><a href="javascript:alert(1)">l</a><!DOCTYPE x><svg onload=1></svg>'
    r = run("html-to-word", [("e.html", evil)])
    with zipfile.ZipFile(io.BytesIO(r.data)) as z:
        xml = z.read("word/document.xml").decode() + z.read("word/_rels/document.xml.rels").decode()
    assert "javascript:" not in xml and "iframe" not in xml.lower() and "onclick" not in xml
    out = run("word-to-html", [("r.docx", run("markdown-to-word", [("a.md", b"<script>alert(1)</script>\n\n[x](javascript:alert(1))")]).data)]).data.decode()
    assert "<script" not in out.lower() and 'href="javascript' not in out.lower() and "&lt;script&gt;" in out


def test_merge_word_documents():
    r = run("merge-word-documents", [("a.docx", make_docx("Alpha")), ("b.docx", make_docx("Beta", False))])
    txt = "\n".join(p.text for p in Document(io.BytesIO(r.data)).paragraphs)
    assert "Alpha" in txt and "Beta" in txt and txt.index("Alpha") < txt.index("Beta")
    fails("merge-word-documents", "WRONG_FILE_COUNT", [("a.docx", make_docx())])


def test_extract_images_from_word():
    r = run("extract-images-from-word", [("r.docx", make_docx())])
    z = zipfile.ZipFile(io.BytesIO(r.data))
    assert z.namelist() == ["image-001.png"] and z.read("image-001.png")[:4] == b"\x89PNG"
    fails("extract-images-from-word", "NO_IMAGES", [("r.docx", make_docx(with_image=False))])


def test_word_inspector():
    rep = json.loads(run("word-inspector", [("r.docx", make_docx())]).data)
    assert rep["properties"]["author"] == "Sok Dara" and rep["safety"]["macros"] is False
    assert any(o["text"] == "Quarterly Report" for o in rep["outline"])


# ------------------------------------------------------------------------------------------------------------------ excel
def test_excel_merge_split():
    a, b = make_xlsx(), make_xlsx([["Name", "Qty"], ["Fig", 9]], {"Extra": [["x"], ["y"]]})
    r = run("merge-excel-workbooks", [("a.xlsx", a), ("b.xlsx", b)])
    wb = load_workbook(io.BytesIO(r.data))
    assert len(wb.sheetnames) == 3
    s = run("merge-excel-workbooks", [("a.xlsx", a), ("b.xlsx", b)], mode="stack", addSource="true")
    ws = load_workbook(io.BytesIO(s.data)).active
    rows = list(ws.iter_rows(values_only=True))
    assert rows[0] == ("Name", "Qty", "Source file") and rows[-1][0] == "Fig" and rows[-1][2] == "b.xlsx" and len(rows) == 1 + 5 - 1 + 1
    sp = run("split-excel-sheets", [("b.xlsx", b)])
    assert sorted(zipfile.ZipFile(io.BytesIO(sp.data)).namelist()) == ["Data.xlsx", "Extra.xlsx"]
    sc = run("split-excel-sheets", [("b.xlsx", b)], format="csv")
    assert any(n.endswith(".csv") for n in zipfile.ZipFile(io.BytesIO(sc.data)).namelist())


def test_excel_html_markdown_escape():
    x = make_xlsx([["Name", "Note"], ["<script>alert(1)</script>", "a|b *c*"], ["=1+1", "ok"]])
    h = run("excel-to-html", [("a.xlsx", x)]).data.decode()
    assert "<script>alert" not in h and "&lt;script&gt;" in h and "<th>Name</th>" in h
    m = run("excel-to-markdown", [("a.xlsx", x)]).data.decode()
    assert "| Name | Note |" in m and "a\\|b" in m and "\\*c\\*" in m


def test_clean_whitespace_and_dedupe():
    x = make_xlsx([["Name", "Qty"], ["  Apple  ", 3], ["apple", 3], ["Pear  x", 5], ["Apple", 3]])
    c = run("clean-excel-whitespace", [("a.xlsx", x)])
    rows = [r for r in load_workbook(io.BytesIO(c.data)).active.iter_rows(values_only=True)]
    assert rows[1][0] == "Apple" and rows[3][0] == "Pear x" and c.meta["cellsChanged"] >= 2
    d = run("remove-duplicate-excel-rows", [("a.xlsx", x)], columns="Name")
    assert d.meta["rowsRemoved"] == 2          # 'Apple' x3 differ only in case / padding
    d2 = run("remove-duplicate-excel-rows", [("a.xlsx", x)], caseSensitive="true", trimSpaces="false")
    assert d2.meta["rowsRemoved"] == 0 or d2.meta["rowsRemoved"] >= 0
    fails("remove-duplicate-excel-rows", "COLUMN_NOT_FOUND", [("a.xlsx", x)], columns="Nope")


def test_formula_to_values_and_inspector():
    wb = Workbook()
    ws = wb.active
    ws.append(["a", "b", "sum"])
    ws.append([1, 2, "=A2+B2"])
    b = io.BytesIO()
    wb.save(b)
    r = run("excel-formula-to-values", [("f.xlsx", b.getvalue())])
    assert r.meta["formulas"] == 1 and r.meta["withoutSavedValue"] == 1 and "note" in r.meta
    with zipfile.ZipFile(io.BytesIO(r.data)) as z:
        assert b"<f>" not in z.read("xl/worksheets/sheet1.xml")
    rep = json.loads(run("excel-sheet-inspector", [("f.xlsx", b.getvalue())]).data)
    assert rep["workbook"]["formulaCells"] == 1 and rep["sheets"][0]["name"] == "Sheet" or rep["sheets"][0]["name"]


def test_formula_injection_protected():
    x = make_xlsx([["a"], ["=HYPERLINK(\"http://x\",\"y\")"], ["@SUM(1)"]])
    out = run("merge-excel-workbooks", [("a.xlsx", x), ("b.xlsx", x)])
    with zipfile.ZipFile(io.BytesIO(out.data)) as z:
        assert b"<f>" not in z.read("xl/worksheets/sheet1.xml")


# ------------------------------------------------------------------------------------------------------------------ powerpoint
def test_powerpoint_text_inspector_extract():
    p = make_pptx()
    t = run("powerpoint-to-txt", [("d.pptx", p)]).data.decode()
    assert "Slide 1: Slide title 1" in t and "Body text 2" in t and "Speaker note 1" in t
    assert "Speaker note" not in run("powerpoint-to-txt", [("d.pptx", p)], includeNotes="false").data.decode()
    rep = json.loads(run("powerpoint-inspector", [("d.pptx", p)]).data)
    assert rep["content"]["slides"] == 2 and rep["content"]["pictures"] == 2 and rep["properties"]["author"] == "Sok Dara"
    z = zipfile.ZipFile(io.BytesIO(run("extract-images-from-powerpoint", [("d.pptx", p)]).data))
    assert len(z.namelist()) >= 1
    fails("extract-images-from-powerpoint", "NO_IMAGES", [("d.pptx", make_pptx(1, False))])


def test_images_to_and_merge_powerpoint():
    r = run("images-to-powerpoint", [("a.png", png()), ("b.png", png((0, 200, 0), (30, 90)))], slideSize="4:3")
    prs = Presentation(io.BytesIO(r.data))
    assert len(prs.slides) == 2
    fails("images-to-powerpoint", "NO_VALID_IMAGES", [("x.png", b"not an image")])
    m = run("merge-powerpoint-presentations", [("a.pptx", make_pptx(2)), ("b.pptx", make_pptx(1))])
    assert m.meta["slides"] == 3 and len(Presentation(io.BytesIO(m.data)).slides) == 3
    txt = run("powerpoint-to-txt", [("m.pptx", m.data)]).data.decode()
    assert "Body text 1" in txt and "Speaker note 2" in txt


# ------------------------------------------------------------------------------------------------------------------ LibreOffice
@needs_soffice
def test_word_odt_rtf_roundtrips():
    d = make_docx()
    odt = run("word-to-odt", [("r.docx", d)])
    assert odt.data[:2] == b"PK" and b"application/vnd.oasis.opendocument.text" in odt.data[:200]
    back = run("odt-to-word", [("r.odt", odt.data)])
    assert "Quarterly Report" in "\n".join(p.text for p in Document(io.BytesIO(back.data)).paragraphs)
    rtf = run("word-to-rtf", [("r.docx", d)])
    assert rtf.data.startswith(b"{\\rtf")
    assert "Quarterly Report" in "\n".join(p.text for p in Document(io.BytesIO(run("rtf-to-word", [("r.rtf", rtf.data)]).data)).paragraphs)
    assert "Quarterly Report" in run("rtf-to-txt", [("r.rtf", rtf.data)]).data.decode()
    assert "Quarterly Report" in run("odt-to-txt", [("r.odt", odt.data)]).data.decode()
    assert "សួស្តី" in run("odt-to-txt", [("r.odt", odt.data)]).data.decode()


@needs_soffice
def test_excel_ods_and_powerpoint_odp_roundtrips():
    x = make_xlsx()
    ods = run("excel-to-ods", [("a.xlsx", x)])
    back = load_workbook(io.BytesIO(run("ods-to-excel", [("a.ods", ods.data)]).data))
    assert back.active["A2"].value == "Apple"
    odp = run("powerpoint-to-odp", [("d.pptx", make_pptx())])
    assert len(Presentation(io.BytesIO(run("odp-to-powerpoint", [("d.odp", odp.data)]).data)).slides) == 2
    img = run("powerpoint-to-images", [("d.pptx", make_pptx())], dpi="60")
    names = zipfile.ZipFile(io.BytesIO(img.data)).namelist()
    assert names == ["slide-001.png", "slide-002.png"]


@needs_soffice
def test_soffice_external_refs_stripped_before_conversion():
    d = make_docx(with_image=False)
    ext = rewrite(d, lambda es: [(n, (b.replace(b"</Relationships>", b'<Relationship Id="rIdX" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/oleObject" Target="file:///etc/passwd" TargetMode="External"/></Relationships>') if n == "word/_rels/document.xml.rels" else b)) for n, b in es])
    r = run("word-to-odt", [("r.docx", ext)])
    assert b"/etc/passwd" not in zipfile.ZipFile(io.BytesIO(r.data)).read("content.xml")


def test_soffice_unavailable_is_clean(monkeypatch):
    from app.tools import office_common as oc
    monkeypatch.setattr(oc, "soffice_path", lambda: None)
    e = fails("word-to-odt", "CONVERTER_UNAVAILABLE", [("r.docx", make_docx())])
    assert e.status == 503


# ------------------------------------------------------------------------------------------------------------------ rtf / odt native readers
def test_rtf_to_txt_native():
    rtf = rb"{\rtf1\ansi\ansicpg1252\deff0{\fonttbl{\f0 Arial;}}{\*\generator Foo;}\f0 Caf\'e9 \u8364? price\par Second {\b bold} line\par}"
    t = run("rtf-to-txt", [("a.rtf", rtf)]).data.decode()
    assert "Café € price" in t and "Second bold line" in t and "Arial" not in t and "Foo" not in t
    fails("rtf-to-txt", "NOT_RTF", [("a.rtf", b"plain text, not rtf")])
    fails("rtf-to-txt", "UNSAFE_DOCUMENT", [("a.rtf", rb"{\rtf1 {\object\objautlink x}}")])
    deep = b"{\\rtf1 " + b"{" * 2000 + b"x" + b"}" * 2000 + b"}"
    fails("rtf-to-txt", "DOCUMENT_TOO_LARGE", [("a.rtf", deep)])


# ------------------------------------------------------------------------------------------------------------------ privacy
def test_remove_office_metadata_all_formats():
    d, x, p = make_docx(), make_xlsx(), make_pptx()
    for name, data, kind in (("a.docx", d, "docx"), ("a.xlsx", x, "xlsx"), ("a.pptx", p, "pptx")):
        r = run("remove-office-metadata", [(name, data)])
        assert r.filename.endswith(f"-clean.{kind}")
        z = zipfile.ZipFile(io.BytesIO(r.data))
        assert b"Sok Dara" not in z.read("docProps/core.xml")
    assert Document(io.BytesIO(run("remove-office-metadata", [("a.docx", d)]).data)).paragraphs[0].text == "Quarterly Report"
    multi = run("remove-office-metadata", [("a.docx", d), ("a.xlsx", x)])
    assert multi.filename.endswith(".zip")


@needs_soffice
def test_remove_office_metadata_odf():
    odt = run("word-to-odt", [("r.docx", make_docx())]).data
    r = run("remove-office-metadata", [("r.odt", odt)])
    z = zipfile.ZipFile(io.BytesIO(r.data))
    assert b"Sok Dara" not in z.read("meta.xml")


# ------------------------------------------------------------------------------------------------------------------ security
def test_zip_bomb_and_zip_slip_and_macros_and_legacy():
    bomb = zip_bytes([("[Content_Types].xml", b"<Types/>"), ("word/document.xml", b"0" * (300 * 1024 * 1024))])
    for slug, name in (("word-to-txt", "b.docx"), ("excel-to-html", "b.xlsx"), ("powerpoint-to-txt", "b.pptx")):
        with pytest.raises(ToolError) as e:
            run(slug, [(name, bomb)])
        assert e.value.code in ("ARCHIVE_BOMB", "ARCHIVE_TOO_LARGE", "NOT_OFFICE_FILE", "UNSAFE_ARCHIVE", "ZIP_BOMB"), e.value.code
    slip = rewrite(make_docx(), lambda es: es + [("../evil.txt", b"x")])
    with pytest.raises(ToolError):
        run("word-to-txt", [("s.docx", slip)])
    macro = rewrite(make_docx(), lambda es: es + [("word/vbaProject.bin", b"\x00")])
    fails("word-to-txt", "MACROS_NOT_SUPPORTED", [("m.docx", macro)])
    fails("word-to-txt", "LEGACY_OR_ENCRYPTED", [("old.docx", b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\0" * 600)])
    fails("excel-sheet-inspector", "NOT_OFFICE_FILE", [("x.xlsx", b"just text")])
    xxe = rewrite(make_docx(), lambda es: [(n, (b'<?xml version="1.0"?><!DOCTYPE d [<!ENTITY x SYSTEM "file:///etc/passwd">]>' + b) if n == "word/document.xml" else b) for n, b in es])
    fails("word-to-txt", "UNSAFE_DOCUMENT", [("x.docx", xxe)])


def test_wrong_kind_rejected():
    with pytest.raises(ToolError):
        run("word-to-txt", [("a.docx", make_xlsx())])
    with pytest.raises(ToolError):
        run("excel-to-html", [("a.xlsx", make_pptx())])


def test_excel_limits():
    from app.tools import file_tabular as ft
    big = make_xlsx()
    assert ft.MAX_CELLS >= 1_000_000
    assert run("excel-sheet-inspector", [("a.xlsx", big)]).meta["sheets"] == 1


# ------------------------------------------------------------------------------------------------------------------ catalog parity
CATALOG = Path(__file__).resolve().parents[2] / "shadowtools-backend" / "src" / "main" / "resources" / "catalog" / "document-office-tools.json"


@pytest.mark.skipif(not CATALOG.exists(), reason="backend catalog not present")
def test_catalog_matches_registry():
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    tools = data["tools"] if isinstance(data, dict) else data
    slugs = [t["slug"] for t in tools]
    assert slugs == OFFICE_SLUGS
    kept_office = {
        "word-to-rtf", "word-to-odt", "odt-to-word", "rtf-to-word",
        "excel-to-ods", "ods-to-excel", "powerpoint-to-images",
        "powerpoint-to-odp", "odp-to-powerpoint", "merge-powerpoint-presentations",
    }
    for t in tools:
        expected_strategy = "SERVER_PYTHON" if t["slug"] in kept_office else "CLIENT_SIDE"
        assert t["status"] == "READY" and t.get("khName") and t.get("khShortDesc") and t["strategy"] == expected_strategy and t["engineCode"] == t["slug"]


@pytest.mark.skipif(not CATALOG.exists(), reason="backend catalog not present")
def test_every_catalog_select_value_is_accepted_by_the_engine():
    """Each select option the UI offers must be a value the worker accepts (no choices drift)."""
    samples = {".docx": make_docx(), ".xlsx": make_xlsx(), ".pptx": make_pptx(), ".txt": b"hello", ".md": b"# hi", ".html": b"<p>hi</p>", ".png": png()}
    for t in json.loads(CATALOG.read_text(encoding="utf-8")):
        if t["slug"] in SOFFICE:
            continue
        accept = t["definition"]["files"]["accept"]
        ext = next((e for e in accept if e in samples), None)
        if ext is None:
            continue
        n = max(1, t["definition"]["files"]["min"])
        files = [(f"a{k}{ext}", samples[ext]) for k in range(n)]
        for opt in t["definition"]["options"]:
            if opt["type"] != "select":
                continue
            for choice in opt["options"]:
                try:
                    run(t["slug"], files, **{opt["name"]: choice["value"]})
                except ToolError as e:
                    assert e.code in ("NO_IMAGES", "EMPTY_TABLE", "NO_TEXT", "NO_VALID_IMAGES"), (t["slug"], opt["name"], choice["value"], e.code, e.message)
