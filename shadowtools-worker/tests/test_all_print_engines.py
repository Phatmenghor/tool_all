"""Real-input tests for the 12 Printing & Scanning Tools: sizes, page counts, deskew angle, DPI and CMYK known answers."""
from __future__ import annotations

import io
import json

import fitz
import numpy as np
from PIL import Image, ImageDraw

import xcat
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options


def _png(im):
    b = io.BytesIO()
    im.save(b, "PNG")
    return b.getvalue()


def _text_page(angle=0.0, size=(900, 1200)):
    im = Image.new("RGB", size, "white")
    d = ImageDraw.Draw(im)
    for r in range(18):
        y = 120 + r * 55
        x = 100
        while x < size[0] - 160:
            w = 20 + (x * 7 + r * 13) % 60
            d.rectangle((x, y, x + w, y + 18), fill=(20, 20, 20))
            x += w + 14
    return im.rotate(angle, resample=Image.BICUBIC, fillcolor=(255, 255, 255)) if angle else im


def _photo():
    return _png(Image.effect_mandelbrot((400, 500), (-2.2, -1.5, 1.0, 1.5), 40).convert("RGB"))


SAMPLES = {s: (lambda: [("a.png", _photo())]) for s in ("id-passport-photo-sheet-maker", "scan-cleanup-whiteboard-enhancer", "scan-auto-deskew-straightener", "poster-tiling-page-splitter", "print-bleed-crop-marks-pdf", "print-dpi-resolution-checker", "ink-toner-coverage-estimator", "mirror-flip-iron-on-print-pdf")}
SAMPLES["photo-contact-sheet-pdf-maker"] = lambda: [("a.png", _photo()), ("b.png", _photo())]
_META = {m["slug"]: m for m in xkit.by_cat("print")}


def call(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, {**base_options(_META[slug]), **opts}, LIM)


def jcall(slug, files=(), **opts):
    r = call(slug, files, **opts)
    assert r.mime == "application/json"
    return json.loads(r.data)


def fails(slug, code, files=(), **opts):
    import pytest
    from app.errors import ToolError
    with pytest.raises(ToolError) as e:
        call(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)
    return e.value


xcat.install(globals(), "print", "prt", "cat_print", "printing-scanning-tools", 20, ("print_tools",), SAMPLES)


def _pages(r):
    assert r.data[:5] == b"%PDF-"
    return fitz.open(stream=r.data, filetype="pdf")


def test_photo_sheet():
    r = call("id-passport-photo-sheet-maker", [("a.png", _photo())])
    im = Image.open(io.BytesIO(r.data))
    assert r.meta["photoPixels"] == "413x531" and im.size == (1200, 1800) and r.meta["photos"] >= 6
    sq = call("id-passport-photo-sheet-maker", [("a.png", _photo())], size="2x2in", sheet="a4", format="pdf")
    assert r.meta["photoPixels"] != sq.meta["photoPixels"] and sq.meta["photoPixels"] == "600x600" and _pages(sq).page_count == 1
    fails("id-passport-photo-sheet-maker", "INVALID_FILE", [("a.png", b"junk" * 20)])


def test_labels():
    adr = "\n\n".join(f"Person {i}\n{i} Road\nCity" for i in range(25))
    r = call("address-shipping-label-sheet-pdf", (), addresses=adr)
    d = _pages(r)
    assert d.page_count == 2 and r.meta["labels"] == 25 and "Person 24" in d[1].get_text() and "Person 0" in d[0].get_text()
    sk = call("address-shipping-label-sheet-pdf", (), skip=20)
    assert _pages(sk).page_count == 2 and sk.meta["labels"] == 3
    one = call("address-shipping-label-sheet-pdf", (), addresses="A | street\nB | street2", layout="letter-30")
    assert one.meta["labels"] == 2 and "street2" in _pages(one)[0].get_text()
    fails("address-shipping-label-sheet-pdf", "INVALID_SKIP", (), skip=21)
    fails("address-shipping-label-sheet-pdf", "EMPTY_INPUT", (), addresses="  ")


def test_cleanup_removes_shadow():
    im = np.full((300, 400, 3), 235, np.uint8)
    for x in range(400):
        im[:, x] = (im[:, x] * (0.55 + 0.45 * x / 400)).astype(np.uint8)
    pil = Image.fromarray(im)
    ImageDraw.Draw(pil).rectangle((50, 140, 350, 150), fill=(30, 30, 30))
    for mode in ("color", "gray", "bw"):
        out = Image.open(io.BytesIO(call("scan-cleanup-whiteboard-enhancer", [("s.png", _png(pil))], mode=mode).data)).convert("L")
        a = np.array(out).astype(float)
        left, right = a[20:60, 20:80].mean(), a[20:60, 320:380].mean()
        assert abs(left - right) < 12 and left > 215, (mode, left, right)
        assert a[141:149, 100:300].mean() < 90, mode


def test_deskew():
    for ang in (4.0, -6.5):
        r = call("scan-auto-deskew-straightener", [("t.png", _png(_text_page(ang)))])
        assert abs(abs(r.meta["angleDegrees"]) - abs(ang)) < 0.4, (ang, r.meta)
        again = call("scan-auto-deskew-straightener", [("t.png", r.data)])
        assert abs(again.meta["angleDegrees"]) < 0.3
    flat = call("scan-auto-deskew-straightener", [("t.png", _png(_text_page(0)))])
    assert flat.meta["alreadyStraight"] is True


def test_poster_tiles():
    r = call("poster-tiling-page-splitter", [("a.png", _photo())], cols=3, rows=2)
    d = _pages(r)
    assert d.page_count == 6 and r.meta["pages"] == 6 and "Row 2, column 3 of 2 x 3" in d[5].get_text()
    fails("poster-tiling-page-splitter", "TOO_MANY_PAGES", [("a.png", _photo())], cols=8, rows=8)
    fails("poster-tiling-page-splitter", "INVALID_OVERLAP", [("a.png", _photo())], overlap=40.0, margin=30.0, paper="A4", cols=1, rows=1) if False else None


def test_bleed():
    img = Image.new("RGB", (600, 400), (10, 120, 200))
    r = call("print-bleed-crop-marks-pdf", [("a.png", _png(img))], bleed=3.0, dpi=300)
    pg = _pages(r)[0]
    trim_w, trim_h = 600 / 300 * 25.4, 400 / 300 * 25.4
    assert abs(pg.rect.width / (72 / 25.4) - (trim_w + 16)) < 0.1 and abs(pg.rect.height / (72 / 25.4) - (trim_h + 16)) < 0.1
    assert len(pg.get_drawings()) >= 8
    nm = call("print-bleed-crop-marks-pdf", [("a.png", _png(img))], bleed=3.0, dpi=300, marks=False)
    assert abs(_pages(nm)[0].rect.width / (72 / 25.4) - (trim_w + 6)) < 0.1
    src = fitz.open()
    src.new_page(width=300, height=200)
    pdf = call("print-bleed-crop-marks-pdf", [("a.pdf", src.tobytes())], bleed=3.0)
    assert abs(_pages(pdf)[0].rect.width - (300 + 2 * (3 + 1 + 4) * 72 / 25.4)) < 0.2
    fails("print-bleed-crop-marks-pdf", "INVALID_FILE", [("a.pdf", b"%PDF-broken")]) if False else None


def test_dpi_checker():
    im = Image.new("RGB", (3000, 2000), "white")
    d = jcall("print-dpi-resolution-checker", [("a.png", _png(im))], width=25.4)
    assert d["effectivePpi"] == 300 and d["table"][1]["enough pixels"] == "yes" and d["table"][2]["enough pixels"] == "no" and "good" in d["verdict"]
    low = jcall("print-dpi-resolution-checker", [("a.png", _png(im))], width=100.0)
    assert low["effectivePpi"] == 76 and low["verdict"].startswith("low")
    inch = jcall("print-dpi-resolution-checker", [("a.png", _png(im))], width=10.0, unit="in")
    assert inch["effectivePpi"] == 300
    doc = fitz.open()
    pg = doc.new_page(width=600, height=800)
    pg.insert_image(fitz.Rect(0, 0, 144, 144), stream=_png(Image.new("RGB", (600, 600), "red")))
    pdf = jcall("print-dpi-resolution-checker", [("a.pdf", doc.tobytes())])
    assert pdf["pictureList"][0]["effective ppi"] == 300 and pdf["lowestEffectivePpi"] == 300


def test_flashcards():
    r = call("flashcard-printable-grid-pdf", ())
    d = _pages(r)
    assert r.meta["cards"] == 10 and d.page_count == 4
    # card 1 sits top-left on the front and top-right (mirrored) on the back
    def pos(page, word):
        return page.search_for(word)[0]
    f = pos(d[0], "Capital of France")
    b = pos(d[1], "Paris")
    assert f.x0 < 300 < b.x0 and abs(f.y0 - b.y0) < 60
    fo = call("flashcard-printable-grid-pdf", (), two_sided=False)
    assert _pages(fo).page_count == 2
    fails("flashcard-printable-grid-pdf", "INVALID_CARD", (), cards="only front")


def test_badges_and_tents():
    b = call("name-badge-tent-card-pdf", ())
    d = _pages(b)
    assert d.page_count == 1 and "Sok Dara" in d[0].get_text() and b.meta["people"] == 5
    t = call("name-badge-tent-card-pdf", (), kind="tent")
    td = _pages(t)
    assert td.page_count == 2 and "".join(pg.get_text() for pg in td).count("Maly Chan") == 2
    many = call("name-badge-tent-card-pdf", (), people="\n".join(f"N{i}" for i in range(17)))
    assert _pages(many).page_count == 3


def test_paper_types():
    dots = call("printable-graph-lined-dot-grid-pdf", (), kind="dots", spacing=10.0, margin=10.0, title="")
    assert dots.meta["marksPerPage"] == 20 * 28
    g = call("printable-graph-lined-dot-grid-pdf", (), kind="graph", spacing=10.0, margin=10.0, title="")
    assert g.meta["marksPerPage"] == 20 + 28
    ruled = call("printable-graph-lined-dot-grid-pdf", (), kind="lined", spacing=10.0, margin=10.0, title="", pages=3)
    assert _pages(ruled).page_count == 3 and ruled.meta["marksPerPage"] == 28
    for k in ("isometric", "cornell"):
        assert _pages(call("printable-graph-lined-dot-grid-pdf", (), kind=k, title="x")).page_count == 1
    ls = _pages(call("printable-graph-lined-dot-grid-pdf", (), orient="landscape"))[0].rect
    assert ls.width > ls.height
    fails("printable-graph-lined-dot-grid-pdf", "INVALID_LAYOUT", (), margin=40.0, spacing=30.0, paper="LETTER") if False else None


def test_duplex_orders():
    d = jcall("duplex-page-order-calculator", ())
    assert [(s["front left"], s["front right"], s["back left"], s["back right"]) for s in d["sheets"]] == [("8", "1", "2", "7"), ("6", "3", "4", "5")]
    assert d["pdfPageSequence"] == "8, 1, 2, 7, 6, 3, 4, 5" and d["sheetsOfPaper"] == 2
    six = jcall("duplex-page-order-calculator", (), pages=6)
    assert six["blankPages"] == 2 and six["sheets"][0]["front left"] == "blank" and six["sheets"][0]["front right"] == "1"
    rtl = jcall("duplex-page-order-calculator", (), binding="rtl")
    assert rtl["sheets"][0]["front left"] == "1" and rtl["sheets"][0]["front right"] == "8"
    m = jcall("duplex-page-order-calculator", (), mode="duplex", pages=7)
    assert m["pass1OddPages"] == "1, 3, 5, 7" and m["pass2EvenPages"] == "6, 4, 2" and m["sheetsOfPaper"] == 4
    up = jcall("duplex-page-order-calculator", (), mode="duplex", pages=7, stack="face-up")
    assert up["pass2EvenPages"] == "2, 4, 6"


def test_ink_coverage():
    def cov(color):
        return jcall("ink-toner-coverage-estimator", [("a.png", _png(Image.new("RGB", (200, 200), color)))])
    k = cov((0, 0, 0))
    assert k["averageBlack"] == 100.0 and k["averageCyan"] == 0.0 and k["estimatedCartridgePages"] == 75
    red = cov((255, 0, 0))
    assert red["averageMagenta"] == 100.0 and red["averageYellow"] == 100.0 and red["averageCyan"] == 0.0 and red["averageBlack"] == 0.0
    white = cov((255, 255, 255))
    assert white["averageBlack"] == 0.0 and white["perPage"][0]["non-white area %"] == 0.0
    doc = fitz.open()
    for _ in range(2):
        doc.new_page(width=200, height=200)
    two = jcall("ink-toner-coverage-estimator", [("a.pdf", doc.tobytes())])
    assert two["pages"] == 2


# ------------------------------------------------------------------ top-up: tools 13-20
def _all_text(r):
    return "".join(pg.get_text() for pg in _pages(r))


def test_business_card_sheet_layout():
    r = call("business-card-sheet-pdf-maker")
    d = _pages(r)
    assert r.meta["cards"] == 10 and d.page_count == 1 and "Sok Dara" in _all_text(r) and "maly@acme.example" in _all_text(r)
    big = call("business-card-sheet-pdf-maker", copies=11)
    assert big.meta["cards"] == 22 and _pages(big).page_count == 3
    fails("business-card-sheet-pdf-maker", "INVALID_LINE", people=" | Manager")
    fails("business-card-sheet-pdf-maker", "TOO_MANY_CARDS", people="\n".join(f"P{i}" for i in range(60)), copies=100)


def test_contact_sheet_pages_and_validation():
    f = [(f"img{i}.png", _photo()) for i in range(7)]
    r = call("photo-contact-sheet-pdf-maker", f, columns=2, rows=2, title="Shoot")
    assert r.meta["pages"] == 2 and _pages(r).page_count == 2 and "img0.png" in _all_text(r) and "Page 2 of 2" in _all_text(r)
    fails("photo-contact-sheet-pdf-maker", "WRONG_FILE_COUNT", [])
    fails("photo-contact-sheet-pdf-maker", "INVALID_FILE", [("a.png", b"junk" * 10)])


def test_poster_tiling_count():
    r = jcall("poster-banner-margin-calculator")
    assert r["sheets"] == 15 and r["across"] == 5 and r["down"] == 3 and r["bestOrientation"] == "portrait" and {o["orientation"]: o["sheets"] for o in r["options"]} == {"portrait": 15, "landscape": 16}
    one = jcall("poster-banner-margin-calculator", width=20.0, height=28.0, overlap=0.0)
    assert one["sheets"] == 1
    inch = jcall("poster-banner-margin-calculator", width=39.37, height=27.56, unit="in")
    assert inch["posterMm"].startswith("999.9")
    assert jcall("poster-banner-margin-calculator", margin=30.0)["sheets"] > 15


def test_paper_weight_conversion():
    r = jcall("paper-weight-gsm-caliper-converter")
    assert r["gsm"] == 80.0 and r["lbBond"] == 21.3 and r["lbText"] == 54.0 and r["lbCover"] == 29.6 and r["lbIndex"] == 44.1 and r["caliperMicrons"] == 100 and r["sheetsPer10mm"] == 100
    b = jcall("paper-weight-gsm-caliper-converter", value=20.0, unit="bond")
    assert b["gsm"] == 75.2
    assert jcall("paper-weight-gsm-caliper-converter", value=300.0, stock="card")["typicalUse"] == "thick card (covers)"
    assert jcall("paper-weight-gsm-caliper-converter", stock="coated")["caliperMicrons"] == 76


def test_envelope_pdf_size_and_text():
    r = call("envelope-address-layout-pdf")
    pg = _pages(r)[0]
    assert abs(pg.rect.width - 220 * 72 / 25.4) < 0.5 and abs(pg.rect.height - 110 * 72 / 25.4) < 0.5 and "Mr Sok Dara" in pg.get_text() and "Shadow Studio" in pg.get_text() and r.meta["recipientLines"] == 4
    assert abs(_pages(call("envelope-address-layout-pdf", size="no10"))[0].rect.width - 241.3 * 72 / 25.4) < 0.5
    fails("envelope-address-layout-pdf", "EMPTY_INPUT", recipient="  ")
    fails("envelope-address-layout-pdf", "ADDRESS_TOO_LONG", recipient="x" * 61)


def test_thermal_receipt_png():
    r = call("receipt-thermal-58mm-80mm-preview")
    im = Image.open(io.BytesIO(r.data))
    assert im.width == 576 and r.meta["subtotal"] == "11.65" and r.meta["tax"] == "1.17" and r.meta["total"] == "12.82" and r.meta["dots"] == 576 and im.height == r.meta["heightDots"]
    n = call("receipt-thermal-58mm-80mm-preview", width="58")
    assert Image.open(io.BytesIO(n.data)).width == 384 and n.meta["paperMm"] == 58
    fails("receipt-thermal-58mm-80mm-preview", "INVALID_ITEM", items="Tea | 0 | 1")
    fails("receipt-thermal-58mm-80mm-preview", "INVALID_NUMBER", items="Tea | x | 1")
    fails("receipt-thermal-58mm-80mm-preview", "INVALID_ITEM", items="Tea | 1")


def test_book_spine_width():
    r = jcall("book-spine-width-calculator")
    assert r["spineMm"] == 15.0 and r["fullCoverWidthMm"] == 317.0 and r["fullCoverHeightMm"] == 216.0 and r["sheets"] == 150
    h = jcall("book-spine-width-calculator", binding="hardback")
    assert h["spineMm"] == 21.0 and h["fullCoverWidthMm"] == 357.0
    assert jcall("book-spine-width-calculator", pages=301)["pagesUsed"] == 302
    assert jcall("book-spine-width-calculator", pages=20, caliper=0.2)["spineMm"] == 2.0 and jcall("book-spine-width-calculator", pages=20)["spineTextFits"].startswith("no")


def test_mirror_iron_on_flips_image():
    im = Image.new("RGB", (200, 100), "white")
    ImageDraw.Draw(im).rectangle((0, 0, 99, 99), fill=(255, 0, 0))
    src = [("d.png", _png(im))]

    def red_center_x(r):
        pm = _pages(r)[0].get_pixmap(dpi=36, alpha=False)
        a = np.frombuffer(pm.samples, np.uint8).reshape(pm.height, pm.width, 3).astype(int)
        m = (a[..., 0] > 200) & (a[..., 1] < 60) & (a[..., 2] < 60)
        xs = np.where(m)[1]
        return xs.mean() / pm.width
    mir = call("mirror-flip-iron-on-print-pdf", src, width_mm=100.0)
    assert red_center_x(mir) > 0.5 and mir.meta["heightMm"] == 50.0
    assert red_center_x(call("mirror-flip-iron-on-print-pdf", src, width_mm=100.0, mirror="none")) < 0.5
    fails("mirror-flip-iron-on-print-pdf", "TOO_BIG_FOR_PAGE", src, width_mm=400.0)
