"""Builds the reusable sample inputs in test-suite/fixtures/ (idempotent: existing files are kept).

Every file is generated locally (no downloads). The per-tool PDFs from test-pdfs/ are copied in so the suite is self-contained.
Run directly to (re)build:  python test-suite/lib/fixtures.py [--force]
"""
from __future__ import annotations

import base64
import datetime as dt
import gzip
import io
import json
import shutil
import sqlite3
import sys
import tarfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FIX = ROOT / "test-suite" / "fixtures"
TEST_PDFS = ROOT / "test-pdfs"

WATERMARK_TEXT = "CONFIDENTIAL-WATERMARK"
PDF_TEXT = ["ShadowTools sample page one", "ShadowTools sample page two", "ShadowTools sample page three"]
SECRET_TEXT = "SECRET-ACCOUNT-12345"
PDF_PASSWORD = "Test#Pass123"
QR_TEXT = "https://shadowtools.example/qr-check"


def _w(name: str, data: bytes | str, force: bool) -> Path:
    p = FIX / name
    p.parent.mkdir(parents=True, exist_ok=True)
    if force or not p.exists():
        p.write_bytes(data.encode("utf-8") if isinstance(data, str) else data)
    return p


# ------------------------------------------------------------------------------------------------ PDFs
def _pdf(pages: list[str], extra=None) -> bytes:
    import pymupdf
    doc = pymupdf.open()
    for i, t in enumerate(pages):
        pg = doc.new_page(width=595, height=842)
        pg.insert_text((72, 100), t, fontsize=18)
        pg.insert_text((72, 140), f"Line A{i} alpha beta gamma", fontsize=12)
        pg.insert_text((72, 160), f"Line B{i} 2026-12-08 total 1,234.50", fontsize=12)
        if extra:
            extra(pg, i)
    out = doc.tobytes(garbage=3, deflate=True)
    doc.close()
    return out


def _pdf_with_table() -> bytes:
    import pymupdf
    doc = pymupdf.open()
    pg = doc.new_page(width=595, height=842)
    pg.insert_text((72, 80), "Quarterly sales table", fontsize=16)
    rows = [["Region", "Q1", "Q2", "Q3"], ["North", "120", "135", "150"], ["South", "98", "110", "121"], ["East", "143", "150", "162"]]
    x0, y0, cw, rh = 72, 110, 110, 24
    for r, row in enumerate(rows):
        for c, cell in enumerate(row):
            rect = pymupdf.Rect(x0 + c * cw, y0 + r * rh, x0 + (c + 1) * cw, y0 + (r + 1) * rh)
            pg.draw_rect(rect, color=(0, 0, 0), width=0.8)
            pg.insert_text((rect.x0 + 6, rect.y0 + 16), cell, fontsize=11)
    out = doc.tobytes()
    doc.close()
    return out


def _pdf_with_image(png: bytes) -> bytes:
    import pymupdf
    doc = pymupdf.open()
    pg = doc.new_page(width=595, height=842)
    pg.insert_text((72, 80), "Page with an embedded image", fontsize=14)
    pg.insert_image(pymupdf.Rect(72, 100, 272, 250), stream=png)
    out = doc.tobytes()
    doc.close()
    return out


def _pdf_watermarked() -> bytes:
    import pymupdf

    def wm(pg, _i):
        pg.insert_text((60, 500), WATERMARK_TEXT, fontsize=28, color=(0.75, 0.75, 0.75), rotate=0)
    return _pdf(PDF_TEXT[:2], wm)


def _pdf_secret() -> bytes:
    return _pdf([f"Invoice for {SECRET_TEXT}", "Second page mentions " + SECRET_TEXT])


def _pdf_encrypted() -> bytes:
    import pymupdf
    doc = pymupdf.open("pdf", _pdf(PDF_TEXT[:2]))
    out = doc.tobytes(encryption=pymupdf.PDF_ENCRYPT_AES_256, owner_pw=PDF_PASSWORD, user_pw=PDF_PASSWORD)
    doc.close()
    return out


def _pdf_form() -> bytes:
    import pymupdf
    doc = pymupdf.open()
    pg = doc.new_page(width=595, height=842)
    pg.insert_text((72, 80), "Application form", fontsize=16)
    for i, name in enumerate(["full_name", "email", "city"]):
        w = pymupdf.Widget()
        w.field_name = name
        w.field_type = pymupdf.PDF_WIDGET_TYPE_TEXT
        w.rect = pymupdf.Rect(150, 110 + i * 40, 450, 135 + i * 40)
        w.field_value = ""
        pg.insert_text((72, 128 + i * 40), name, fontsize=11)
        pg.add_widget(w)
    out = doc.tobytes()
    doc.close()
    return out


# ------------------------------------------------------------------------------------------------ images
def _img(mode="RGB", size=(160, 120)):
    from PIL import Image, ImageDraw
    im = Image.new(mode, size, (240, 240, 240, 255) if mode == "RGBA" else (240, 240, 240))
    d = ImageDraw.Draw(im)
    d.rectangle([10, 10, 70, 60], fill=(220, 40, 40, 255) if mode == "RGBA" else (220, 40, 40))
    d.ellipse([80, 30, 150, 100], fill=(40, 90, 220, 255) if mode == "RGBA" else (40, 90, 220))
    d.line([0, 119, 159, 0], fill=(20, 160, 60, 255) if mode == "RGBA" else (20, 160, 60), width=3)
    d.text((12, 90), "Shadow", fill=(0, 0, 0, 255) if mode == "RGBA" else (0, 0, 0))
    if mode == "RGBA":
        for x in range(0, 30):
            for y in range(90, 120):
                im.putpixel((x, y), (0, 0, 0, 0))
    return im


def _save(im, fmt, **kw) -> bytes:
    b = io.BytesIO()
    im.save(b, fmt, **kw)
    return b.getvalue()


def _jpg_with_exif() -> bytes:
    from PIL import Image
    from PIL.TiffImagePlugin import IFDRational
    im = _img()
    ex = Image.Exif()
    ex[271], ex[272], ex[274], ex[306] = "ShadowCam", "Model X", 1, "2026:12:08 10:11:12"
    gps = ex.get_ifd(0x8825)
    gps[1], gps[2] = "N", (IFDRational(11, 1), IFDRational(33, 1), IFDRational(1234, 100))
    gps[3], gps[4] = "E", (IFDRational(104, 1), IFDRational(55, 1), IFDRational(0, 1))
    return _save(im, "JPEG", exif=ex, quality=90)


def _gif_animated() -> bytes:
    frames = []
    for i in range(4):
        im = _img().convert("P", palette=1)
        frames.append(im.rotate(i * 15))
    b = io.BytesIO()
    frames[0].save(b, "GIF", save_all=True, append_images=frames[1:], duration=120, loop=0)
    return b.getvalue()


def _webp_animated() -> bytes:
    frames = [_img().rotate(i * 20) for i in range(3)]
    b = io.BytesIO()
    frames[0].save(b, "WEBP", save_all=True, append_images=frames[1:], duration=150, loop=0)
    return b.getvalue()


def _apng() -> bytes:
    frames = [_img("RGBA").rotate(i * 20) for i in range(3)]
    b = io.BytesIO()
    frames[0].save(b, "PNG", save_all=True, append_images=frames[1:], duration=150, loop=0)
    return b.getvalue()


def _qr_png(text: str) -> bytes:
    import segno
    b = io.BytesIO()
    segno.make(text, error="m").save(b, kind="png", scale=8, border=4)
    return b.getvalue()


def _barcode_png() -> bytes:
    import zxingcpp
    from PIL import Image
    img = zxingcpp.write_barcode(zxingcpp.BarcodeFormat.Code128, "SHADOW-12345", width=400, height=120)
    return _save(Image.fromarray(img), "PNG")


def _heic() -> bytes:
    import pillow_heif
    pillow_heif.register_heif_opener()
    return _save(_img(), "HEIF")


SVG = """<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120">
  <!-- sample comment -->
  <metadata>editor data</metadata>
  <rect x="10" y="10" width="80" height="60" fill="#dc2828"/>
  <circle cx="140.123456" cy="60.987654" r="40" fill="#285adc"/>
  <text x="12" y="105" font-family="Arial" font-size="14">ShadowTools</text>
</svg>
"""


# ------------------------------------------------------------------------------------------------ office / data
def _docx() -> bytes:
    import docx
    d = docx.Document()
    d.add_heading("ShadowTools sample document", 1)
    d.add_paragraph("This is the first paragraph with some sample text for conversion.")
    d.add_paragraph("Second paragraph: alpha beta gamma delta.")
    t = d.add_table(rows=3, cols=3)
    for r in range(3):
        for c in range(3):
            t.cell(r, c).text = f"R{r}C{c}"
    d.core_properties.author = "Sample Author"
    d.add_picture(io.BytesIO(_save(_img(), "PNG")))
    b = io.BytesIO()
    d.save(b)
    return b.getvalue()


def _xlsx(sheets=2) -> bytes:
    import openpyxl
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Sales"
    ws.append(["Region", "Q1", "Q2", "Total"])
    for i, r in enumerate([("North", 120, 135), ("South", 98, 110), ("North", 120, 135), (" East ", 143, 150)], start=2):
        ws.append([r[0], r[1], r[2], f"=B{i}+C{i}"])
    if sheets > 1:
        ws2 = wb.create_sheet("People")
        ws2.append(["Name", "Age", "City"])
        ws2.append(["Alice", 31, "Phnom Penh"])
        ws2.append(["Bob", 45, "Siem Reap"])
    wb.properties.creator = "Sample Author"
    b = io.BytesIO()
    wb.save(b)
    return b.getvalue()


def _pptx() -> bytes:
    from pptx import Presentation
    from pptx.util import Inches
    p = Presentation()
    for i in range(2):
        s = p.slides.add_slide(p.slide_layouts[1])
        s.shapes.title.text = f"Slide {i + 1} title"
        s.placeholders[1].text = f"Bullet text for slide {i + 1}"
    p.slides[0].shapes.add_picture(io.BytesIO(_save(_img(), "PNG")), Inches(1), Inches(4), Inches(2))
    p.core_properties.author = "Sample Author"
    b = io.BytesIO()
    p.save(b)
    return b.getvalue()


def _odf(kind: str) -> bytes:
    mimes = {"odt": "application/vnd.oasis.opendocument.text", "ods": "application/vnd.oasis.opendocument.spreadsheet",
             "odp": "application/vnd.oasis.opendocument.presentation"}
    body = {
        "odt": "<office:text><text:p>ShadowTools sample ODT paragraph.</text:p><text:p>Second line alpha beta.</text:p></office:text>",
        "ods": "<office:spreadsheet><table:table table:name=\"Sheet1\"><table:table-row><table:table-cell office:value-type=\"string\"><text:p>Name</text:p></table:table-cell>"
               "<table:table-cell office:value-type=\"string\"><text:p>Qty</text:p></table:table-cell></table:table-row><table:table-row>"
               "<table:table-cell office:value-type=\"string\"><text:p>Apple</text:p></table:table-cell><table:table-cell office:value-type=\"float\" office:value=\"3\"><text:p>3</text:p></table:table-cell>"
               "</table:table-row></table:table></office:spreadsheet>",
        "odp": "<office:presentation><draw:page draw:name=\"p1\"><draw:frame><draw:text-box><text:p>Slide one text</text:p></draw:text-box></draw:frame></draw:page></office:presentation>",
    }[kind]
    content = ('<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" '
               'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" '
               'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" office:version="1.2"><office:body>' + body + "</office:body></office:document-content>")
    manifest = ('<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">'
                f'<manifest:file-entry manifest:full-path="/" manifest:media-type="{mimes[kind]}"/>'
                '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>')
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr(zipfile.ZipInfo("mimetype"), mimes[kind], compress_type=zipfile.ZIP_STORED)
        z.writestr("content.xml", content, compress_type=zipfile.ZIP_DEFLATED)
        z.writestr("META-INF/manifest.xml", manifest, compress_type=zipfile.ZIP_DEFLATED)
    return b.getvalue()


RTF = r"{\rtf1\ansi\deff0{\fonttbl{\f0 Arial;}}\f0\fs24 ShadowTools sample RTF document.\par Second paragraph alpha beta gamma.\par}"


def _font(flavor: str | None = None, cff: bool = False) -> bytes:
    from fontTools.fontBuilder import FontBuilder
    from fontTools.pens.t2CharStringPen import T2CharStringPen
    from fontTools.pens.ttGlyphPen import TTGlyphPen
    names = [".notdef", "space", "A", "B", "a", "b", "zero", "one"]
    cmap = {32: "space", 65: "A", 66: "B", 97: "a", 98: "b", 48: "zero", 49: "one"}
    fb = FontBuilder(1000, isTTF=not cff)
    fb.setupGlyphOrder(names)
    fb.setupCharacterMap(cmap)
    adv = {n: (250 if n == "space" else 600) for n in names}

    def box(pen, w=500, h=700):
        pen.moveTo((50, 0)); pen.lineTo((50, h)); pen.lineTo((w, h)); pen.lineTo((w, 0)); pen.closePath()
    if cff:
        cs = {}
        for n in names:
            pen = T2CharStringPen(adv[n], None)
            if n != "space":
                box(pen)
            cs[n] = pen.getCharString()
        fb.setupCFF("ShadowSample-Regular", {"FullName": "Shadow Sample"}, cs, {})
    else:
        glyphs = {}
        for n in names:
            pen = TTGlyphPen(None)
            if n != "space":
                box(pen)
            glyphs[n] = pen.glyph()
        fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics({n: (adv[n], 50) for n in names})
    fb.setupHorizontalHeader(ascent=800, descent=-200)
    fb.setupNameTable({"familyName": "Shadow Sample", "styleName": "Regular", "copyright": "Sample font, public domain test fixture",
                       "licenseDescription": "SIL Open Font License 1.1 (test fixture)"})
    fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=800, usWinDescent=200, achVendID="SHDW")
    fb.setupPost()
    if flavor:
        fb.font.flavor = flavor
    b = io.BytesIO()
    fb.save(b)
    return b.getvalue()


CSV = "name,age,city,email,score\nAlice,31,Phnom Penh,alice@example.com,88.5\nBob,45,Siem Reap,bob@example.com,72\nCara,,Battambang,cara@example.com,91\nBob,45,Siem Reap,bob@example.com,72\nDan,29, Kampot ,dan@example.com,65.25\n"
CSV_B = "name,age,city,email,score\nAlice,32,Phnom Penh,alice@example.com,90\nEve,38,Takeo,eve@example.com,77\n"
JSON_DOC = {"name": "ShadowTools", "version": 2, "tags": ["pdf", "image"], "active": True, "owner": {"id": 7, "email": "dev@example.com"},
            "items": [{"sku": "A-1", "qty": 3, "price": 9.99}, {"sku": "B-2", "qty": 1, "price": 24.5}]}
MD = "# Sample heading\n\nSome **bold** text and a [link](https://example.com).\n\n- item one\n- item two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```\ncode block\n```\n"
HTML = ("<!DOCTYPE html><html><head><title>Sample page</title><meta name=\"description\" content=\"A sample page for tests\"></head><body>"
        "<h1>Main heading</h1><h2>Sub heading</h2><p>Paragraph with <a href=\"https://example.com/a\">a link</a> and <a href=\"/rel\">relative</a>.</p>"
        "<img src=\"/x.png\"><img src=\"/y.png\" alt=\"why\"><script>var a = 1; // comment\n console.log(a);</script>"
        "<style> body { color : red ; } </style><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table></body></html>\n")
TEXT = ("ShadowTools sample text file.\nIt has several lines, some  extra   spaces and emails like alice@example.com.\n\n"
        "Visit https://example.com/page?x=1 or call +855 12 345 678. #tools @shadow\nThe quick brown fox jumps over the lazy dog 42 times.\n")
LOG = ("2026-12-08 10:00:01 INFO Server started on port 8080\n2026-12-08 10:00:05 WARN Slow request /api/x 1200ms\n"
       "2026-12-08 10:00:09 ERROR Database timeout\nTraceback (most recent call last):\n  File \"app.py\", line 3, in <module>\nValueError: boom\n"
       '127.0.0.1 - - [08/Dec/2026:10:00:10 +0700] "GET /index.html HTTP/1.1" 200 512 "-" "Mozilla/5.0"\n')
JS = "/* header comment */\nfunction add(a, b) {\n  // add two numbers\n  return a + b;\n}\nconsole.log(add(1, 2));\n"
CSS = "/* main */\nbody {\n  color: #ff0000;\n  margin: 0px;\n}\n.btn { padding : 4px 8px ; }\n"
NDJSON = '{"id": 1, "name": "Alice"}\n{"id": 2, "name": "Bob"}\n{"id": 3, "name": "Cara"}\n'


def _cert_pem() -> bytes:
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "shadowtools.test"), x509.NameAttribute(NameOID.ORGANIZATION_NAME, "ShadowTools QA")])
    now = dt.datetime(2026, 1, 1, tzinfo=dt.timezone.utc)
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(424242)
            .not_valid_before(now).not_valid_after(now + dt.timedelta(days=3650))
            .add_extension(x509.SubjectAlternativeName([x509.DNSName("shadowtools.test")]), critical=False).sign(key, hashes.SHA256()))
    return cert.public_bytes(serialization.Encoding.PEM)


def _sqlite() -> bytes:
    p = FIX / "_tmp.sqlite"
    if p.exists():
        p.unlink()
    con = sqlite3.connect(p)
    con.executescript("CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT);"
                      "INSERT INTO users(name,email) VALUES('Alice','alice@example.com'),('Bob','bob@example.com');"
                      "CREATE TABLE orders(id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id), total REAL);"
                      "INSERT INTO orders(user_id,total) VALUES(1,9.5),(2,20.0);")
    con.commit()
    con.close()
    data = p.read_bytes()
    p.unlink()
    return data


def _zip() -> bytes:
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("docs/readme.txt", TEXT)
        z.writestr("data/people.csv", CSV)
        z.writestr("data/doc.json", json.dumps(JSON_DOC))
        z.writestr("img/pic.png", _save(_img(), "PNG"))
    return b.getvalue()


def _tar_gz() -> bytes:
    b = io.BytesIO()
    with tarfile.open(fileobj=b, mode="w:gz") as t:
        for n, d in (("docs/readme.txt", TEXT.encode()), ("data/people.csv", CSV.encode())):
            ti = tarfile.TarInfo(n)
            ti.size = len(d)
            ti.mtime = 1765150000
            t.addfile(ti, io.BytesIO(d))
    return b.getvalue()


# ------------------------------------------------------------------------------------------------ build
def build(force: bool = False) -> Path:
    FIX.mkdir(parents=True, exist_ok=True)
    png = _save(_img("RGBA"), "PNG")
    files = {
        "pdf/sample.pdf": lambda: _pdf(PDF_TEXT),
        "pdf/sample-2.pdf": lambda: _pdf(["Second document page one", "Second document page two"]),
        "pdf/table.pdf": _pdf_with_table,
        "pdf/with-image.pdf": lambda: _pdf_with_image(png),
        "pdf/watermarked.pdf": _pdf_watermarked,
        "pdf/secret.pdf": _pdf_secret,
        "pdf/encrypted.pdf": _pdf_encrypted,
        "pdf/form.pdf": _pdf_form,
        "img/sample.png": lambda: png,
        "img/sample.jpg": _jpg_with_exif,
        "img/sample.webp": lambda: _save(_img(), "WEBP", quality=90),
        "img/sample.bmp": lambda: _save(_img(), "BMP"),
        "img/sample.tiff": lambda: _save(_img(), "TIFF"),
        "img/sample.gif": _gif_animated,
        "img/animated.webp": _webp_animated,
        "img/animated.png": _apng,
        "img/sample.ico": lambda: _save(_img("RGBA"), "ICO", sizes=[(32, 32), (16, 16)]),
        "img/sample.svg": lambda: SVG,
        "img/sample.heic": _heic,
        "img/qr.png": lambda: _qr_png(QR_TEXT),
        "img/barcode.png": _barcode_png,
        "img/sprite-sheet.png": lambda: _save(_img("RGBA", (320, 120)), "PNG"),
        "office/sample.docx": _docx,
        "office/sample.xlsx": _xlsx,
        "office/sample-2.xlsx": lambda: _xlsx(1),
        "office/sample.pptx": _pptx,
        "office/sample.odt": lambda: _odf("odt"),
        "office/sample.ods": lambda: _odf("ods"),
        "office/sample.odp": lambda: _odf("odp"),
        "office/sample.rtf": lambda: RTF,
        "font/sample.ttf": _font,
        "font/sample.otf": lambda: _font(cff=True),
        "font/sample.woff": lambda: _font("woff"),
        "data/sample.csv": lambda: CSV,
        "data/sample-b.csv": lambda: CSV_B,
        "data/sample.tsv": lambda: CSV.replace(",", "\t"),
        "data/sample.json": lambda: json.dumps(JSON_DOC, indent=2),
        "data/sample.ndjson": lambda: NDJSON,
        "data/sample.md": lambda: MD,
        "data/sample.html": lambda: HTML,
        "data/sample.txt": lambda: TEXT,
        "data/sample-b.txt": lambda: TEXT.replace("quick", "slow") + "An extra line.\n",
        "data/sample.log": lambda: LOG,
        "data/sample.js": lambda: JS,
        "data/sample.css": lambda: CSS,
        "data/cert.pem": _cert_pem,
        "data/sample.sqlite": _sqlite,
        "archive/sample.zip": _zip,
        "archive/sample.tar.gz": _tar_gz,
        "archive/sample.txt.gz": lambda: gzip.compress(TEXT.encode(), mtime=0),
    }
    for name, make in files.items():
        p = FIX / name
        if force or not p.exists():
            _w(name, make(), True)
    # per-tool PDFs and office samples already curated for the platform
    if TEST_PDFS.exists():
        for f in TEST_PDFS.iterdir():
            dst = FIX / "per-tool" / f.name
            if force or not dst.exists():
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(f, dst)
    (FIX / "README.md").write_text(
        "# Test fixtures\n\nGenerated by `test-suite/lib/fixtures.py` (run it with `--force` to rebuild).\n\n"
        f"- `pdf/watermarked.pdf` carries the text `{WATERMARK_TEXT}`\n- `pdf/secret.pdf` contains `{SECRET_TEXT}` (for redaction)\n"
        f"- `pdf/encrypted.pdf` password: `{PDF_PASSWORD}`\n- `img/qr.png` encodes `{QR_TEXT}`; `img/barcode.png` is Code128 `SHADOW-12345`\n"
        "- `per-tool/` is a copy of `test-pdfs/` (one curated input per PDF tool)\n", encoding="utf-8")
    return FIX


if __name__ == "__main__":
    print(build("--force" in sys.argv))
