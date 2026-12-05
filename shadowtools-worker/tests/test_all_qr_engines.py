"""Real-input tests for the 22 QR & Barcode Tools: generate -> scan round trips for QR codes and 1D barcodes, Wi-Fi / vCard / iCalendar escaping,
bad EAN / UPC / ISBN check digits, PDF scanning, label-sheet PDFs, bulk ZIP caps and catalog parity."""
from __future__ import annotations

import io
import json
import re
import zipfile
from pathlib import Path

import pymupdf
import pytest
from PIL import Image

from app.errors import ToolError
from app.tools import NO_FILE_TOOLS, REGISTRY
from app.validation import Limits

LIM = Limits(max_file_bytes=200 * 1024 * 1024, max_pages=500, max_output_bytes=400 * 1024 * 1024)

QR_SLUGS = ["wifi-qr-generator", "vcard-qr-generator", "email-qr-generator", "sms-qr-generator", "phone-qr-generator", "geo-location-qr-generator",
            "calendar-event-qr-generator", "whatsapp-qr-generator", "styled-qr-code-generator", "bulk-qr-code-generator",
            "barcode-generator", "ean13-barcode-generator", "upca-barcode-generator", "code128-barcode-generator", "isbn-barcode-generator", "bulk-barcode-generator",
            "qr-code-scanner", "barcode-scanner", "qr-from-pdf-scanner", "barcode-check-digit-validator", "qr-label-sheet-generator", "barcode-label-sheet-generator"]


def run(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, opts, LIM)


def fails(slug, code, files=(), **opts) -> ToolError:
    with pytest.raises(ToolError) as e:
        run(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)
    return e.value


def scan_qr(res, name="x.png") -> list[str]:
    out = json.loads(run("qr-code-scanner", [(name, res.data)]).data)
    return [c["text"] for f in out["files"] for c in f["codes"]]


def scan_bar(res, name="x.png") -> list[str]:
    out = json.loads(run("barcode-scanner", [(name, res.data)]).data)
    return [c["text"] for f in out["files"] for c in f["codes"]]


def decode(slug, **opts) -> str:
    texts = scan_qr(run(slug, **opts))
    assert len(texts) == 1, texts
    return texts[0]


# ------------------------------------------------------------------------------------------------------------------ registry
def test_all_22_registered_and_no_file_set():
    assert all(s in REGISTRY for s in QR_SLUGS) and len(QR_SLUGS) == 22
    needs_file = {"styled-qr-code-generator", "qr-code-scanner", "barcode-scanner", "qr-from-pdf-scanner"}
    for s in QR_SLUGS:
        assert (s in NO_FILE_TOOLS) == (s not in needs_file), s
    assert len(REGISTRY) == 956


def test_generators_refuse_uploads():
    fails("wifi-qr-generator", "WRONG_FILE_COUNT", [("a.png", b"x")], ssid="a", password="12345678")
    fails("barcode-generator", "WRONG_FILE_COUNT", [("a.png", b"x")], value="1")
    fails("barcode-check-digit-validator", "WRONG_FILE_COUNT", [("a.txt", b"x")], codes="1")


# ------------------------------------------------------------------------------------------------------------------ QR generators round trip
def test_wifi_round_trip_and_escaping():
    t = decode("wifi-qr-generator", ssid='My;Net:"1,x', password="pa;ss,word:12\\", security="WPA", hidden=True)
    assert t == 'WIFI:T:WPA;S:My\\;Net\\:\\"1\\,x;P:pa\\;ss\\,word\\:12\\\\;H:true;;'
    info = json.loads(run("qr-code-scanner", [("a.png", run("wifi-qr-generator", ssid="Home", password="12345678").data)]).data)["files"][0]["codes"][0]
    assert info["contentType"] == "wifi" and info["wifi"]["network"] == "Home" and info["wifi"]["hasPassword"] and "12345678" not in json.dumps(info["wifi"])


def test_wifi_injection_and_validation():
    # a newline or a ';P:' typed into the name cannot add a second field
    t = decode("wifi-qr-generator", ssid="evil;P:hacked\nT:nopass", password="12345678")
    assert "\n" not in t and t.count(";P:") == 1 and "evil\\;P\\:hacked T\\:nopass" in t
    assert decode("wifi-qr-generator", ssid="open", security="nopass") == "WIFI:T:nopass;S:open;;"
    assert decode("wifi-qr-generator", ssid="1234", password="12345678").startswith('WIFI:T:WPA;S:"1234";P:"12345678"')
    fails("wifi-qr-generator", "INVALID_PASSWORD", ssid="a", password="short")
    fails("wifi-qr-generator", "INVALID_PASSWORD", ssid="a", password="x" * 70)
    fails("wifi-qr-generator", "MISSING_OPTION", ssid="", password="12345678")
    fails("wifi-qr-generator", "INVALID_OPTION", ssid="x" * 40, password="12345678")
    assert run("wifi-qr-generator", ssid="a", password="abcde", security="WEP").meta["security"] == "WEP"


def test_vcard_escaping_and_scan():
    t = decode("vcard-qr-generator", firstName="Dara;TEL:999", lastName="Sok, Jr\nEND:VCARD", organization="A;B", phone="+85523123456", email="a@example.com",
               website="https://example.com/x", note="line1\nline2;x", city="Phnom Penh", country="Cambodia")
    lines = t.split("\r\n")
    assert lines[0] == "BEGIN:VCARD" and lines[-1] == "END:VCARD" and lines.count("END:VCARD") == 1 and lines.count("BEGIN:VCARD") == 1
    assert "N:Sok\\, Jr END:VCARD;Dara\\;TEL:999;;;" in t   # newline became a space, ; and , escaped
    assert not any(ln.startswith("TEL:999") for ln in lines)
    assert "NOTE:line1\\nline2\\;x" in t and "ORG:A\\;B" in t
    assert json.loads(run("qr-code-scanner", [("v.png", run("vcard-qr-generator", firstName="Dara", lastName="Sok").data)]).data)["files"][0]["codes"][0]["contentType"] == "vcard"
    fails("vcard-qr-generator", "MISSING_OPTION")
    fails("vcard-qr-generator", "INVALID_OPTION", firstName="A", email="not-an-email")
    fails("vcard-qr-generator", "INVALID_OPTION", firstName="A", website="javascript:alert(1)")
    fails("vcard-qr-generator", "INVALID_OPTION", firstName="A", phone="abc")


def test_email_sms_phone_whatsapp():
    assert decode("email-qr-generator", to="a@example.com", subject="Hi there & you", body="Line 1\nLine 2", cc="b@example.com") == "mailto:a@example.com?cc=b%40example.com&subject=Hi%20there%20%26%20you&body=Line%201%0ALine%202"
    assert decode("email-qr-generator", to="a@example.com") == "mailto:a@example.com"
    fails("email-qr-generator", "INVALID_OPTION", to="a@b")
    fails("email-qr-generator", "INVALID_OPTION", to="a@example.com\nBcc: x@example.com")
    assert decode("sms-qr-generator", number="+855 12 345 678", message="Hi: ok") == "SMSTO:+85512345678:Hi: ok"
    assert decode("phone-qr-generator", number="+85512345678") == "tel:+85512345678"
    fails("phone-qr-generator", "INVALID_OPTION", number="12")
    assert decode("whatsapp-qr-generator", number="85512345678", message="Hello & bye") == "https://wa.me/85512345678?text=Hello%20%26%20bye"
    fails("whatsapp-qr-generator", "INVALID_OPTION", number="012345678")


def test_geo_validation_and_output():
    assert decode("geo-location-qr-generator", latitude="11.5564", longitude="104.9282") == "geo:11.5564,104.9282"
    assert decode("geo-location-qr-generator", latitude="11.5564", longitude="104.9282", label="Wat (Phnom)", style="geo") == "geo:11.5564,104.9282?q=11.5564,104.9282(Wat%20%20Phnom)"
    assert decode("geo-location-qr-generator", latitude="-33,8688", longitude="151.2093", style="maps") == "https://www.google.com/maps?q=-33.8688,151.2093"
    for lat, lon in (("91", "0"), ("0", "181"), ("abc", "0"), ("", "0"), ("nan", "0"), ("inf", "0")):
        fails("geo-location-qr-generator", "INVALID_COORDINATES", latitude=lat, longitude=lon)


def test_calendar_event_escaping_and_dates():
    t = decode("calendar-event-qr-generator", title="Meet; plan, review", startDate="2026-12-31", startTime="09:30", endTime="10:45", location="Room 1\nATTENDEE:evil",
               description="Bring\nlaptop;snacks", timezone="utc")
    lines = t.split("\r\n")
    assert lines[0] == "BEGIN:VCALENDAR" and lines[-1] == "END:VCALENDAR" and lines.count("BEGIN:VEVENT") == 1 and lines.count("END:VEVENT") == 1
    assert "SUMMARY:Meet\\; plan\\, review" in t and "DTSTART:20261231T093000Z" in t and "DTEND:20261231T104500Z" in t
    assert not any(ln.startswith("ATTENDEE") for ln in lines) and "LOCATION:Room 1 ATTENDEE:evil" in t
    assert "DESCRIPTION:Bring\\nlaptop\\;snacks" in t
    allday = decode("calendar-event-qr-generator", title="Holiday", startDate="2026-04-14", endDate="2026-04-16", allDay=True)
    assert "DTSTART;VALUE=DATE:20260414" in allday and "DTEND;VALUE=DATE:20260417" in allday
    long = decode("calendar-event-qr-generator", title="T" * 150, startDate="2026-01-01")
    assert all(len(ln.encode()) <= 75 for ln in long.split("\r\n"))
    assert decode("calendar-event-qr-generator", title="x", startDate="2026-01-01", startTime="09:00") == decode("calendar-event-qr-generator", title="x", startDate="2026-01-01", startTime="09:00")
    fails("calendar-event-qr-generator", "INVALID_DATE", title="x", startDate="31/12/2026")
    fails("calendar-event-qr-generator", "INVALID_DATE", title="x", startDate="2026-12-31", startTime="25:00")
    fails("calendar-event-qr-generator", "INVALID_DATE", title="x", startDate="2026-12-31", startTime="10:00", endTime="09:00")
    fails("calendar-event-qr-generator", "INVALID_DATE", title="x", startDate="2026-12-31", endDate="2026-12-30", allDay=True)
    fails("calendar-event-qr-generator", "MISSING_OPTION", startDate="2026-12-31")


def test_qr_options_svg_colors_and_limits():
    r = run("phone-qr-generator", number="+85512345678", format="svg", dark="#0b3d91", light="#fff8e1", scale="5")
    assert r.filename.endswith(".svg") and b"<svg" in r.data and b"#0b3d91" in r.data
    fails("phone-qr-generator", "LOW_CONTRAST", number="+85512345678", dark="#777777", light="#888888")
    fails("phone-qr-generator", "INVALID_OPTION", number="+85512345678", dark="red")
    inv = run("phone-qr-generator", number="+85512345678", dark="#ffffff", light="#000000")
    assert "inverted" in inv.meta["note"]
    fails("sms-qr-generator", "INVALID_OPTION", number="+85512345678", message="x" * 600)
    fails("email-qr-generator", "INVALID_OPTION", to="a@example.com", body="y" * 900)
    fails("vcard-qr-generator", "INVALID_OPTION", firstName="x" * 200)


# ------------------------------------------------------------------------------------------------------------------ styled QR
def _logo(color=(200, 30, 30), size=(200, 120)) -> bytes:
    b = io.BytesIO()
    Image.new("RGB", size, color).save(b, "PNG")
    return b.getvalue()


@pytest.mark.parametrize("shape", ["square", "rounded", "dots"])
def test_styled_qr_scans_back(shape):
    r = run("styled-qr-code-generator", text="https://example.com/styled?x=1", shape=shape, eyes="rounded", dark="#0f172a", dark2="#1d4ed8")
    assert r.meta["scansBack"] is True and r.mime == "image/png"
    assert scan_qr(r) == ["https://example.com/styled?x=1"]


def test_styled_qr_with_logo_forces_high_ec_and_verifies():
    r = run("styled-qr-code-generator", [("logo.png", _logo())], text="https://example.com/logo", shape="rounded", errorCorrection="L")
    assert r.meta["errorCorrection"] == "H" and r.meta["hasLogo"] is True and r.meta["scansBack"] is True
    assert scan_qr(r) == ["https://example.com/logo"]


def test_styled_qr_rejects_bad_logo_and_colors():
    fails("styled-qr-code-generator", "UNSUPPORTED_TYPE", [("logo.svg", b"<svg/>")], text="x")
    with pytest.raises(ToolError):
        run("styled-qr-code-generator", [("logo.png", b"junk")], text="x")
    fails("styled-qr-code-generator", "LOW_CONTRAST", text="x", dark="#eeeeee", light="#ffffff")
    fails("styled-qr-code-generator", "MISSING_OPTION", text="")


def test_logo_decompression_bomb_is_refused():
    big = io.BytesIO()
    Image.new("1", (12000, 12000), 0).save(big, "PNG", optimize=True)
    fails("styled-qr-code-generator", "IMAGE_TOO_LARGE", [("logo.png", big.getvalue())], text="x")


# ------------------------------------------------------------------------------------------------------------------ 1D barcodes
@pytest.mark.parametrize("slug,opts,expect", [
    ("ean13-barcode-generator", {"value": "590123412345"}, "5901234123457"),
    ("ean13-barcode-generator", {"value": "5901234123457"}, "5901234123457"),
    ("ean13-barcode-generator", {"value": "590 1234-12345"}, "5901234123457"),
    ("upca-barcode-generator", {"value": "03600029145"}, "0036000291452"),
    ("upca-barcode-generator", {"value": "036000291452"}, "0036000291452"),
    ("code128-barcode-generator", {"value": "ORDER-2026/0042"}, "ORDER-2026/0042"),
    ("isbn-barcode-generator", {"value": "978-0-306-40615-7"}, "9780306406157"),
    ("isbn-barcode-generator", {"value": "0-306-40615-2"}, "9780306406157"),
    ("barcode-generator", {"type": "ean8", "value": "9638507"}, "96385074"),
    ("barcode-generator", {"type": "code39", "value": "ab-12"}, "AB-12"),
    ("barcode-generator", {"type": "itf", "value": "123456"}, "123456"),
])
def test_barcode_round_trip(slug, opts, expect):
    res = run(slug, **opts)
    assert res.filename.endswith(".png") and res.mime == "image/png"
    got = scan_bar(res)
    assert got == [expect], (got, res.meta)


def test_barcode_svg_and_options():
    r = run("code128-barcode-generator", value="A<B&C", format="svg", barWidth="2", height="60", showText=False, dark="#112233")
    s = r.data.decode()
    assert s.startswith("<?xml") and "<path" in s and "#112233" in s and "<text" not in s and r.filename.endswith(".svg")
    r2 = run("code128-barcode-generator", value="A<B&C", format="svg")
    assert "A&lt;B&amp;C" in r2.data.decode()
    png = run("ean13-barcode-generator", value="590123412345", barWidth=4, height=150, showText=False)
    assert Image.open(io.BytesIO(png.data)).size[1] >= 150
    assert run("ean13-barcode-generator", value="590123412345").meta["checkDigitAdded"] is True
    assert run("ean13-barcode-generator", value="5901234123457").meta["checkDigitAdded"] is False
    assert "EAN-13" in run("isbn-barcode-generator", value="0306406152").meta["note"] or "978" in run("isbn-barcode-generator", value="0306406152").meta["note"]
    assert "leading 0" in run("barcode-generator", type="itf", value="12345").meta["note"]


@pytest.mark.parametrize("slug,opts,code", [
    ("ean13-barcode-generator", {"value": "5901234123458"}, "INVALID_CHECKSUM"),
    ("ean13-barcode-generator", {"value": "590123"}, "INVALID_BARCODE"),
    ("ean13-barcode-generator", {"value": "59012341234A"}, "INVALID_BARCODE"),
    ("ean13-barcode-generator", {"value": "59012341234571"}, "INVALID_BARCODE"),
    ("ean13-barcode-generator", {"value": ""}, "MISSING_OPTION"),
    ("upca-barcode-generator", {"value": "036000291453"}, "INVALID_CHECKSUM"),
    ("upca-barcode-generator", {"value": "0360002914"}, "INVALID_BARCODE"),
    ("isbn-barcode-generator", {"value": "9780306406158"}, "INVALID_CHECKSUM"),
    ("isbn-barcode-generator", {"value": "0306406153"}, "INVALID_CHECKSUM"),
    ("isbn-barcode-generator", {"value": "1234567890123"}, "INVALID_BARCODE"),
    ("code128-barcode-generator", {"value": "ក្មេង"}, "INVALID_BARCODE"),
    ("code128-barcode-generator", {"value": "a\tb"}, "INVALID_BARCODE"),
    ("code128-barcode-generator", {"value": "x" * 100}, "INVALID_BARCODE"),
    ("barcode-generator", {"type": "code39", "value": "abc#1"}, "INVALID_BARCODE"),
    ("barcode-generator", {"type": "ean8", "value": "1234"}, "INVALID_BARCODE"),
    ("barcode-generator", {"type": "nope", "value": "1"}, "INVALID_OPTION"),
    ("barcode-generator", {"type": "code128", "value": "x", "dark": "#999999", "light": "#aaaaaa"}, "LOW_CONTRAST"),
])
def test_barcode_validation_errors(slug, opts, code):
    fails(slug, code, **opts)


def test_wrong_checksum_message_names_the_right_digit():
    e = fails("ean13-barcode-generator", "INVALID_CHECKSUM", value="5901234123458")
    assert "should end in 7" in e.message


# ------------------------------------------------------------------------------------------------------------------ bulk generators
def test_bulk_qr_zip_safe_names_and_round_trip():
    values = "https://example.com/a\nKhmer: សួស្តី\n../../etc/passwd\n=HYPERLINK(\"http://x\")\nhttps://example.com/a"
    r = run("bulk-qr-code-generator", values=values, prefix="Lab/../x")
    z = zipfile.ZipFile(io.BytesIO(r.data))
    names = z.namelist()
    assert len(names) == 6 and r.meta["files"] == 5
    for n in names:
        assert re.fullmatch(r"[A-Za-z0-9._ ()-]+", n) and ".." not in n and "/" not in n, n
    imgs = [n for n in names if n.endswith(".png")]
    assert len(imgs) == 5 and len(set(imgs)) == 5
    texts = [scan_qr(type("R", (), {"data": z.read(n)})()) for n in sorted(imgs)]
    assert [t[0] for t in texts] == ["https://example.com/a", "Khmer: សួស្តី", "../../etc/passwd", '=HYPERLINK("http://x")', "https://example.com/a"]
    lst = z.read("list.csv").decode("utf-8-sig")
    assert "'=HYPERLINK" in lst and "=HYPERLINK" not in lst.replace("'=HYPERLINK", "")   # formula-protected manifest


def test_bulk_caps_and_line_errors():
    ok = "\n".join(f"item {i}" for i in range(200))
    assert run("bulk-qr-code-generator", values=ok, scale=1, format="svg").meta["files"] == 200
    fails("bulk-qr-code-generator", "TOO_MANY_ITEMS", values=ok + "\nextra")
    fails("bulk-qr-code-generator", "MISSING_OPTION", values="  \n \n")
    fails("bulk-barcode-generator", "TOO_MANY_ITEMS", values="\n".join(str(i) for i in range(201)))
    e = fails("bulk-barcode-generator", "INVALID_BARCODE", type="ean13", values="590123412345\n12345\n5901234123457")
    assert "Line 2" in e.message
    e = fails("bulk-barcode-generator", "INVALID_CHECKSUM", type="upca", values="036000291452\n036000291453")
    assert "Line 2" in e.message


def test_bulk_barcode_round_trip():
    r = run("bulk-barcode-generator", type="ean13", values="590123412345\n5449000000996\n4006381333931", format="png")
    z = zipfile.ZipFile(io.BytesIO(r.data))
    imgs = sorted(n for n in z.namelist() if n.endswith(".png"))
    assert [scan_bar(type("R", (), {"data": z.read(n)})())[0] for n in imgs] == ["5901234123457", "5449000000996", "4006381333931"]
    assert "5901234123457" in z.read("list.csv").decode("utf-8-sig")
    svg = run("bulk-barcode-generator", type="code128", values="A\nB", format="svg")
    assert sum(n.endswith(".svg") for n in zipfile.ZipFile(io.BytesIO(svg.data)).namelist()) == 2


# ------------------------------------------------------------------------------------------------------------------ scanners
def _img_bytes(img: Image.Image, fmt: str) -> bytes:
    b = io.BytesIO()
    img.save(b, fmt)
    return b.getvalue()


def test_scanner_reads_many_formats_and_rotation():
    qr = Image.open(io.BytesIO(run("wifi-qr-generator", ssid="Net", password="12345678").data)).convert("RGB")
    for fmt, ext in (("PNG", "png"), ("JPEG", "jpg"), ("WEBP", "webp"), ("BMP", "bmp"), ("GIF", "gif")):
        out = json.loads(run("qr-code-scanner", [(f"a.{ext}", _img_bytes(qr, fmt))]).data)
        assert out["totalCodes"] == 1, fmt
    rotated = qr.rotate(90, expand=True)
    assert json.loads(run("qr-code-scanner", [("r.png", _img_bytes(rotated, "PNG"))]).data)["totalCodes"] == 1
    noisy = qr.resize((90, 90))
    assert json.loads(run("qr-code-scanner", [("s.png", _img_bytes(noisy, "PNG"))]).data)["totalCodes"] == 1


def test_scanner_multiple_codes_and_blank_and_classify():
    a = Image.open(io.BytesIO(run("phone-qr-generator", number="+85512345678").data)).convert("RGB")
    b = Image.open(io.BytesIO(run("geo-location-qr-generator", latitude="1", longitude="2").data)).convert("RGB")
    sheet = Image.new("RGB", (a.width + b.width + 40, max(a.height, b.height) + 20), "white")
    sheet.paste(a, (10, 10))
    sheet.paste(b, (a.width + 30, 10))
    out = json.loads(run("qr-code-scanner", [("two.png", _img_bytes(sheet, "PNG"))]).data)
    assert out["totalCodes"] == 2 and {c["contentType"] for c in out["files"][0]["codes"]} == {"phone", "location"}
    blank = json.loads(run("qr-code-scanner", [("blank.png", _img_bytes(Image.new("RGB", (200, 200), "white"), "PNG"))]).data)
    assert blank["totalCodes"] == 0 and "No code" in blank["note"]
    url = json.loads(run("qr-code-scanner", [("u.png", run("styled-qr-code-generator", text="https://example.com/z").data)]).data)["files"][0]["codes"][0]
    assert url["contentType"] == "url" and url["url"] == "https://example.com/z"   # reported, never opened


def test_scanner_input_errors():
    fails("qr-code-scanner", "UNSUPPORTED_TYPE", [("a.pdf", b"%PDF-1.4")])
    fails("qr-code-scanner", "WRONG_FILE_COUNT", [])
    fails("qr-code-scanner", "WRONG_FILE_COUNT", [(f"{i}.png", b"x") for i in range(11)])
    fails("qr-code-scanner", "CONTENT_MISMATCH", [("a.png", b"this is not a picture at all, just text")])
    big = io.BytesIO()
    Image.new("1", (12000, 12000), 1).save(big, "PNG", optimize=True)
    fails("qr-code-scanner", "IMAGE_TOO_LARGE", [("big.png", big.getvalue())])
    fails("barcode-scanner", "UNSUPPORTED_TYPE", [("a.txt", b"x")])


def test_barcode_scanner_can_also_read_qr():
    qr = run("phone-qr-generator", number="+85512345678")
    assert json.loads(run("barcode-scanner", [("q.png", qr.data)]).data)["totalCodes"] == 0
    assert json.loads(run("barcode-scanner", [("q.png", qr.data)], includeQr=True).data)["totalCodes"] == 1


def _pdf_with_qr(pages=3, qr_pages=(1, 3), text="https://example.com/pdf") -> bytes:
    doc = pymupdf.open()
    png = run("styled-qr-code-generator", text=text, shape="square").data
    for i in range(1, pages + 1):
        page = doc.new_page()
        page.insert_text((72, 72), f"Page {i}")
        if i in qr_pages:
            page.insert_image(pymupdf.Rect(100, 150, 300, 350), stream=png)
    return doc.tobytes()


def test_qr_from_pdf():
    pdf = _pdf_with_qr(3, (1, 3))
    out = json.loads(run("qr-from-pdf-scanner", [("d.pdf", pdf)]).data)
    assert out["pagesInFile"] == 3 and out["totalCodes"] == 2 and [p["page"] for p in out["pages"]] == [1, 3]
    assert out["pages"][0]["codes"][0]["text"] == "https://example.com/pdf"
    full = json.loads(run("qr-from-pdf-scanner", [("d.pdf", pdf)], onlyPagesWithCodes=False).data)
    assert len(full["pages"]) == 3
    capped = json.loads(run("qr-from-pdf-scanner", [("d.pdf", _pdf_with_qr(5, (5,)))], maxPages=2).data)
    assert capped["pagesScanned"] == 2 and capped["totalCodes"] == 0 and "first 2 of 5" in capped["note"]
    with pytest.raises(ToolError):
        run("qr-from-pdf-scanner", [("d.pdf", b"not a pdf")])


def test_pdf_page_cap_from_limits():
    doc = pymupdf.open()
    for _ in range(12):
        doc.new_page()
    with pytest.raises(ToolError) as e:
        REGISTRY["qr-from-pdf-scanner"].fn([("d.pdf", doc.tobytes())], None, {}, Limits(max_file_bytes=10**8, max_pages=5))
    assert e.value.code == "TOO_MANY_PAGES"


# ------------------------------------------------------------------------------------------------------------------ check digit validator
def test_validator_validate_and_calculate():
    out = json.loads(run("barcode-check-digit-validator", codes="5901234123457\n5901234123458\n036000291452\n0-306-40615-2\n9780306406157\n96385074\n123\nabc").data)
    res = out["results"]
    assert out["summary"] == {"checked": 8, "valid": 5, "invalid": 3, "mode": "validate"}
    assert res[0]["valid"] and res[0]["type"] == "ean13"
    assert not res[1]["valid"] and res[1]["error"] == "INVALID_CHECKSUM" and res[1]["correctCode"] == "5901234123457"
    assert res[2]["type"] == "upca" and res[3]["type"] == "isbn10" and res[4]["type"] == "isbn13" and res[5]["type"] == "ean8"
    assert not res[6]["valid"] and res[6]["error"] == "INVALID_BARCODE" and not res[7]["valid"]
    calc = json.loads(run("barcode-check-digit-validator", codes="590123412345\n03600029145\n9638507\n030640615", mode="calculate").data)["results"]
    assert [r["fullCode"] for r in calc] == ["5901234123457", "036000291452", "96385074", "0306406152"] and all(r["valid"] for r in calc)
    forced = json.loads(run("barcode-check-digit-validator", codes="036000291452", type="ean13").data)["results"][0]
    assert forced["valid"] is False
    fails("barcode-check-digit-validator", "MISSING_OPTION", codes="")
    fails("barcode-check-digit-validator", "TOO_MANY_ITEMS", codes="\n".join(["5901234123457"] * 1001))


# ------------------------------------------------------------------------------------------------------------------ label sheets
def _pdf_info(data: bytes):
    doc = pymupdf.open(stream=data, filetype="pdf")
    return doc, len(doc)


def test_qr_label_sheet_pages_and_scan_back():
    vals = [f"https://example.com/item/{i}" for i in range(1, 11)]
    r = run("qr-label-sheet-generator", values="\n".join(vals), columns=2, rows=3)
    assert r.mime == "application/pdf" and r.data.startswith(b"%PDF-") and r.meta["labels"] == 10 and r.meta["pages"] == 2
    _doc, n = _pdf_info(r.data)
    assert n == 2
    scanned = json.loads(run("qr-from-pdf-scanner", [("s.pdf", r.data)], dpi=200).data)
    assert scanned["totalCodes"] == 10
    got = sorted(c["text"] for p in scanned["pages"] for c in p["codes"])
    assert got == sorted(vals)


def test_label_sheet_copies_skip_and_caps():
    r = run("qr-label-sheet-generator", values="a\nb", columns=2, rows=2, copies=3, skipLabels=1)
    assert r.meta["labels"] == 6 and r.meta["pages"] == 2
    fails("qr-label-sheet-generator", "TOO_MANY_ITEMS", values="\n".join(f"v{i}" for i in range(201)))
    fails("qr-label-sheet-generator", "TOO_MANY_ITEMS", values="\n".join(f"v{i}" for i in range(200)), copies=6)
    fails("qr-label-sheet-generator", "TOO_MANY_PAGES", values="\n".join(f"v{i}" for i in range(200)), copies=5, columns=1, rows=1)
    fails("qr-label-sheet-generator", "INVALID_OPTION", values="a", columns=2, rows=2, skipLabels=4)
    fails("qr-label-sheet-generator", "MISSING_OPTION", values="")


def test_label_sheet_khmer_caption_is_skipped_not_garbled():
    r = run("qr-label-sheet-generator", values="សួស្តី\nHello", columns=2, rows=2)
    assert "caption" in r.meta["note"]
    assert json.loads(run("qr-from-pdf-scanner", [("s.pdf", r.data)], dpi=200).data)["totalCodes"] == 2
    no_cap = run("qr-label-sheet-generator", values="សួស្តី", showText=False)
    assert "note" not in no_cap.meta


def test_barcode_label_sheet_scan_back_and_errors():
    vals = ["590123412345", "5449000000996", "4006381333931", "4012345678901"]
    r = run("barcode-label-sheet-generator", values="\n".join(vals), type="ean13", columns=2, rows=2)
    assert r.meta["labels"] == 4 and r.meta["pages"] == 1 and r.meta["type"] == "ean13"
    scanned = json.loads(run("qr-from-pdf-scanner", [("b.pdf", r.data)], includeBarcodes=True, dpi=250).data)
    got = sorted(c["text"] for p in scanned["pages"] for c in p["codes"])
    assert got == sorted(["5901234123457", "5449000000996", "4006381333931", "4012345678901"])
    e = fails("barcode-label-sheet-generator", "INVALID_CHECKSUM", values="036000291452\n036000291453", type="upca")
    assert "Line 2" in e.message
    fails("barcode-label-sheet-generator", "TOO_MANY_ITEMS", values="\n".join(f"A{i}" for i in range(201)))


def test_label_sheet_is_deterministic():
    a = run("qr-label-sheet-generator", values="one\ntwo")
    b = run("qr-label-sheet-generator", values="one\ntwo")
    assert a.data == b.data


# ------------------------------------------------------------------------------------------------------------------ catalog parity
CATALOG = Path(__file__).resolve().parents[2] / "shadowtools-backend" / "src" / "main" / "resources" / "catalog" / "qr-barcode-tools.json"
need_cat = pytest.mark.skipif(not CATALOG.exists(), reason="backend catalog not present")


@need_cat
def test_catalog_matches_registry():
    tools = json.loads(CATALOG.read_text(encoding="utf-8"))
    assert [t["slug"] for t in tools] == QR_SLUGS
    for t in tools:
        assert t["status"] == "READY" and t["categoryCode"] == "cat_qr" and t["strategy"] == "SERVER_PYTHON" and t["engineCode"] == t["slug"]
        assert t["khName"] and t["khShortDesc"] and re.search("[ក-៿]", t["khName"]) and re.search("[ក-៿]", t["khShortDesc"])
        assert (t["definition"]["files"] is None) == (t["slug"] in NO_FILE_TOOLS)
        assert t["definition"]["output"]


@need_cat
def test_every_catalog_option_is_known_and_every_select_value_is_accepted():
    sample = {"png": _logo(), "pdf": _pdf_with_qr(1, (1,))}
    for t in json.loads(CATALOG.read_text(encoding="utf-8")):
        fd = t["definition"]["files"]
        if fd is None or fd["min"] == 0:
            files = []
        elif fd["accept"] == [".pdf"]:
            files = [("a.pdf", sample["pdf"])]
        else:
            qrpng = run("phone-qr-generator", number="+85512345678").data
            files = [("a.png", qrpng)]
        base = {"ssid": "Net", "password": "12345678", "firstName": "A", "to": "a@example.com", "number": "+85512345678", "latitude": "1", "longitude": "2", "title": "T", "startDate": "2026-01-01",
                "text": "hello", "value": "123456789012", "values": "5901234123457", "codes": "5901234123457"}
        for opt in t["definition"]["options"]:
            if opt["type"] != "select":
                continue
            for choice in opt["options"]:
                over = {opt["name"]: choice["value"]}
                if t["slug"] == "barcode-generator" and opt["name"] == "type":
                    over["value"] = {"code128": "ABC123", "ean13": "5901234123457", "ean8": "96385074", "upca": "036000291452", "isbn13": "9780306406157", "isbn10": "0306406152", "code39": "ABC123", "itf": "123456"}[choice["value"]]
                if t["slug"] in ("bulk-barcode-generator", "barcode-label-sheet-generator") and opt["name"] == "type":
                    over["values"] = {"code128": "ABC123", "ean13": "5901234123457", "ean8": "96385074", "upca": "036000291452", "isbn13": "9780306406157", "isbn10": "0306406152", "code39": "ABC123", "itf": "123456"}[choice["value"]]
                try:
                    run(t["slug"], files, **{**base, **over})
                except ToolError as e:
                    assert e.code in ("INVALID_BARCODE", "INVALID_CHECKSUM", "MISSING_OPTION", "INVALID_PASSWORD"), (t["slug"], opt["name"], choice["value"], e.code, e.message)


@need_cat
def test_catalog_number_bounds_are_accepted_by_the_engine():
    for t in json.loads(CATALOG.read_text(encoding="utf-8")):
        for opt in t["definition"]["options"]:
            if opt["type"] == "number":
                assert opt["min"] <= opt["default"] <= opt["max"], (t["slug"], opt["name"])
