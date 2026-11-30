import json

import pymupdf
from conftest import make_image, make_pdf, pdf_page_count, pdf_text


def ok(r):
    assert r.status_code == 200, r.text
    return r


def test_protect_then_unlock_roundtrip(call):
    pdf = make_pdf(2, "Secret")
    prot = ok(call("protect-pdf", [("d.pdf", pdf)], {"password": "pa55word", "allow_copy": False}))
    doc = pymupdf.open(stream=prot.content, filetype="pdf")
    assert doc.needs_pass and doc.is_encrypted
    assert doc.authenticate("pa55word") and "Secret page 1" in doc[0].get_text()
    un = ok(call("unlock-pdf", [("d.pdf", prot.content)], {"password": "pa55word", "authorized": True}))
    assert not pymupdf.open(stream=un.content, filetype="pdf").needs_pass
    assert "Secret page 2" in pdf_text(un.content)


def test_unlock_rules(call):
    prot = ok(call("protect-pdf", [("d.pdf", make_pdf(1))], {"password": "pa55word"})).content
    r = call("unlock-pdf", [("d.pdf", prot)], {"password": "pa55word"})
    assert r.status_code == 403 and r.json()["data"]["errorCode"] == "AUTHORIZATION_REQUIRED"
    r = call("unlock-pdf", [("d.pdf", prot)], {"password": "nope-nope", "authorized": True})
    assert r.status_code == 403 and r.json()["data"]["errorCode"] == "WRONG_PASSWORD"
    r = call("unlock-pdf", [("d.pdf", make_pdf(1))], {"password": "x", "authorized": True})
    assert r.json()["data"]["errorCode"] == "NOT_ENCRYPTED"


def test_protect_rejects_short_password(call):
    assert call("protect-pdf", [("d.pdf", make_pdf(1))], {"password": "abc"}).json()["data"]["errorCode"] == "WEAK_PASSWORD"


def test_password_never_appears_in_response(call):
    r = ok(call("protect-pdf", [("d.pdf", make_pdf(1))], {"password": "Sup3rSecretPw"}))
    assert b"Sup3rSecretPw" not in r.content and "Sup3rSecretPw" not in json.dumps(dict(r.headers))


def test_watermark_text_all_and_selected_pages(call):
    pdf = make_pdf(3)
    r = ok(call("watermark-pdf", [("d.pdf", pdf)], {"mode": "text", "text": "DRAFT", "pages": "1,3"}))
    doc = pymupdf.open(stream=r.content, filetype="pdf")
    assert "DRAFT" in doc[0].get_text() and "DRAFT" not in doc[1].get_text() and "DRAFT" in doc[2].get_text()


def test_watermark_unicode_text_is_refused_cleanly_and_image_works(call):
    pdf = make_pdf(1)
    r = call("watermark-pdf", [("d.pdf", pdf)], {"mode": "text", "text": "សម្ងាត់"})
    assert r.json()["data"]["errorCode"] == "UNSUPPORTED_CHARACTERS"
    r = ok(call("watermark-pdf", [("d.pdf", pdf)], {"mode": "image", "opacity": 40}, extra=("watermark", "w.png", make_image("PNG"))))
    assert pymupdf.open(stream=r.content, filetype="pdf")[0].get_images()
    assert call("watermark-pdf", [("d.pdf", pdf)], {"mode": "image"}).json()["data"]["errorCode"] == "MISSING_FILE"


def test_page_numbers_formats_and_start(call):
    pdf = make_pdf(3)
    t = pdf_text(ok(call("add-page-numbers", [("d.pdf", pdf)], {"format": "n_of_total", "start": 1})).content)
    assert "1 of 3" in t and "3 of 3" in t
    t = pdf_text(ok(call("add-page-numbers", [("d.pdf", pdf)], {"format": "page_n", "start": 5, "pages": "2-"})).content)
    assert "Page 5" in t and "Page 6" in t and "Page 4" not in t


def test_sign_with_text_and_image(call):
    pdf = make_pdf(2)
    r = ok(call("sign-pdf", [("d.pdf", pdf)], {"mode": "text", "text": "Jane Doe", "page": 2}))
    assert "Jane Doe" in pymupdf.open(stream=r.content, filetype="pdf")[1].get_text()
    r = ok(call("sign-pdf", [("d.pdf", pdf)], {"mode": "image", "page": 1}, extra=("signature", "s.png", make_image("PNG", (200, 80)))))
    assert pymupdf.open(stream=r.content, filetype="pdf")[0].get_images()
    assert call("sign-pdf", [("d.pdf", pdf)], {"mode": "text", "text": "x", "page": 9}).status_code == 400


def test_edit_add_text_and_redaction_really_removes_text(call):
    pdf = make_pdf(1, "TOPSECRET")
    r = ok(call("edit-pdf", [("d.pdf", pdf)], {"edit_type": "text", "pages": "1", "text": "Added note", "x": 20, "y": 50, "width": 50, "height": 10}))
    assert "Added note" in pdf_text(r.content)
    # the inserted text sits at (72,72)pt on a 595x842 page => ~12%x8.5%
    red = ok(call("edit-pdf", [("d.pdf", pdf)], {"edit_type": "redact", "pages": "1", "x": 5, "y": 5, "width": 60, "height": 8}))
    assert "TOPSECRET" not in pdf_text(red.content), "redacted text must be gone from the file, not just covered"
    for kind in ("highlight", "whiteout"):
        ok(call("edit-pdf", [("d.pdf", pdf)], {"edit_type": kind, "pages": "1"}))
    assert call("edit-pdf", [("d.pdf", pdf)], {"edit_type": "text", "pages": "1"}).json()["data"]["errorCode"] == "MISSING_OPTION"
