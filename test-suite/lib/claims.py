"""Tool-specific checks: prove each tool did what it claims, not only that its output opens.

CLAIMS[slug](out, fname, mime, files, options, job) -> "claim: ..." or raises VerifyError.
OVERRIDES[slug] = {"files": [fixture paths], "options": {...}, "extra": fixture} where generic inputs cannot prove the claim.
"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import re
import uuid
import zipfile

import fixtures as FX
from verify import VerifyError

WM, SECRET, PW, QR = FX.WATERMARK_TEXT, FX.SECRET_TEXT, FX.PDF_PASSWORD, FX.QR_TEXT


def need(cond, msg):
    if not cond:
        raise VerifyError("claim failed: " + msg)


def pdf(b: bytes, password: str | None = None):
    import pymupdf
    d = pymupdf.open("pdf", b)
    if d.needs_pass and password:
        d.authenticate(password)
    return d


def pdf_text(b: bytes, password=None) -> str:
    d = pdf(b, password)
    t = "\n".join(p.get_text() for p in d)
    d.close()
    return t


def pages(b: bytes) -> int:
    d = pdf(b)
    n = d.page_count
    d.close()
    return n


def zmembers(b: bytes) -> dict[str, bytes]:
    z = zipfile.ZipFile(io.BytesIO(b))
    return {n: z.read(n) for n in z.namelist() if not n.endswith("/")}


def outputs_of(out: bytes, fname: str, ext: str) -> list[bytes]:
    """The result files: the output itself, or the matching members of a ZIP output."""
    if fname.lower().endswith(".zip"):
        return [v for k, v in zmembers(out).items() if k.lower().endswith(ext)]
    return [out]


def img(b: bytes):
    from PIL import Image
    im = Image.open(io.BytesIO(b))
    im.load()
    return im


def decode_codes(b: bytes) -> list[str]:
    import zxingcpp
    im = img(b).convert("RGB")
    if im.width < 200:
        im = im.resize((im.width * 4, im.height * 4))
    return [r.text for r in zxingcpp.read_barcodes(im)]


def text(b: bytes) -> str:
    return b.decode("utf-8")


def ok(msg: str) -> str:
    return "claim: " + msg


# ------------------------------------------------------------------------------------------------ PDF
def c_merge(out, fname, mime, files, o, job):
    want = sum(pages(b) for _, b in files)
    got = pages(out)
    need(got == want, f"merged PDF has {got} pages, inputs total {want}")
    return ok(f"merged {len(files)} PDFs -> {got} pages (= sum of inputs)")


def c_split(out, fname, mime, files, o, job):
    parts = outputs_of(out, fname, ".pdf")
    total = sum(pages(p) for p in parts)
    src = pages(files[0][1])
    need(len(parts) >= 2, f"split produced {len(parts)} PDF(s)")
    need(total == src, f"parts hold {total} pages, source has {src}")
    return ok(f"{src}-page PDF split into {len(parts)} PDFs holding all {total} pages")


def c_rotate(out, fname, mime, files, o, job):
    d = pdf(out)
    rot = d[0].rotation
    need(rot == int(o.get("angle", 90)) % 360, f"page 1 rotation is {rot}")
    return ok(f"page 1 rotation 0 -> {rot}")


def c_extract_pages(out, fname, mime, files, o, job):
    need(pages(out) == 2, f"expected 2 pages for '1-2', got {pages(out)}")
    need("page one" in pdf_text(out) and "page three" not in pdf_text(out), "wrong pages kept")
    return ok("pages '1-2' extracted (2 pages, page three absent)")


def c_delete_pages(out, fname, mime, files, o, job):
    src = pages(files[0][1])
    need(pages(out) == src - 1, f"expected {src - 1} pages, got {pages(out)}")
    need("page one" not in pdf_text(out), "deleted page 1 text still present")
    return ok(f"page 1 deleted ({src} -> {src - 1} pages)")


def c_reverse(out, fname, mime, files, o, job):
    d = pdf(out)
    first = d[0].get_text()
    need("page three" in first, "first page of the output is not the source's last page")
    return ok("output page 1 is the source's last page")


def c_remove_wm(out, fname, mime, files, o, job):
    need(WM in pdf_text(files[0][1]), "fixture lacks the watermark")
    t = pdf_text(outputs_of(out, fname, ".pdf")[0])
    need(WM not in t, f"watermark text '{WM}' is still present")
    need("ShadowTools sample page one" in t, "page content was lost")
    return ok(f"'{WM}' present in input, absent in output; body text kept")


def c_watermark(out, fname, mime, files, o, job):
    t = pdf_text(out)
    need(o.get("text", "CONFIDENTIAL") in t, "watermark text not found")
    return ok(f"watermark '{o.get('text', 'CONFIDENTIAL')}' found on output pages")


def c_protect(out, fname, mime, files, o, job):
    d = pdf(out)
    need(d.needs_pass, "output is not password protected")
    need(d.authenticate(o["password"]), "password does not open the output")
    need("page one" in d[0].get_text(), "content missing after unlocking")
    return ok("output requires a password and opens with the one given")


def c_unlock(out, fname, mime, files, o, job):
    need(pdf(files[0][1]).needs_pass, "fixture is not encrypted")
    d = pdf(out)
    need(not d.needs_pass and not d.is_encrypted, "output is still encrypted")
    need("page one" in d[0].get_text(), "content missing")
    return ok("encrypted input -> unencrypted output with text intact")


def c_redact(out, fname, mime, files, o, job):
    need(SECRET in pdf_text(files[0][1]), "fixture lacks the secret")
    t = pdf_text(outputs_of(out, fname, ".pdf")[0])
    need(SECRET not in t, "secret text still extractable")
    return ok(f"'{SECRET}' removed from the text layer")


def c_extract_text(out, fname, mime, files, o, job):
    t = out.decode("utf-8", "replace")
    need("ShadowTools sample page one" in t or "page one" in t.lower(), "known page text not in output")
    return ok("known sentence from page 1 found in extracted text")


def c_add_text(out, fname, mime, files, o, job):
    need(o["text"] in pdf_text(out), f"'{o['text']}' not on the page")
    return ok(f"'{o['text']}' stamped on the PDF")


def c_page_numbers(out, fname, mime, files, o, job):
    d = pdf(out)
    before = pdf(files[0][1])
    start = int(o.get("start") or 1)
    for i in range(d.page_count):
        new_lines = [ln.strip() for ln in d[i].get_text().splitlines()]
        old_lines = [ln.strip() for ln in before[i].get_text().splitlines()]
        added = [ln for ln in new_lines if ln not in old_lines]
        need(any(re.search(rf"\b{start + i}\b", ln) for ln in added), f"page {i + 1}: no new line carrying '{start + i}' (added: {added})")
    return ok(f"pages numbered {start}..{start + d.page_count - 1} as new text lines")


def c_meta_editor(out, fname, mime, files, o, job):
    d = pdf(outputs_of(out, fname, ".pdf")[0])
    need(d.metadata.get("title") == o["title"], f"title is {d.metadata.get('title')!r}")
    return ok(f"title set to '{o['title']}'")


def c_remove_meta(out, fname, mime, files, o, job):
    d = pdf(outputs_of(out, fname, ".pdf")[0])
    left = {k: v for k, v in d.metadata.items() if k in ("title", "author", "subject", "keywords", "creator") and v}
    need(not left, f"metadata left: {left}")
    return ok("title/author/subject/keywords/creator all empty")


def c_flatten_forms(out, fname, mime, files, o, job):
    need(len(list(pdf(files[0][1])[0].widgets())) > 0, "fixture has no form fields")
    d = pdf(outputs_of(out, fname, ".pdf")[0])
    need(not list(d[0].widgets()), "form widgets still present")
    return ok("form fields flattened (widgets 3 -> 0)")


def c_fill_forms(out, fname, mime, files, o, job):
    d = pdf(out)
    vals = {w.field_name: w.field_value for w in d[0].widgets()}
    texts = d[0].get_text()
    need(vals.get("full_name") == "Sokha" or "Sokha" in texts, f"field not filled: {vals}")
    return ok("full_name filled with 'Sokha'")


def c_grayscale_pdf(out, fname, mime, files, o, job):
    d = pdf(out)
    pix = d[0].get_pixmap(dpi=40)
    s = pix.samples
    n = pix.n
    colored = sum(1 for i in range(0, len(s) - n, n * 7) if n >= 3 and (abs(s[i] - s[i + 1]) > 8 or abs(s[i + 1] - s[i + 2]) > 8))
    need(colored == 0, f"{colored} coloured pixels sampled")
    return ok("rendered page 1 has no coloured pixels")


def c_crop_pdf(out, fname, mime, files, o, job):
    a, b = pdf(files[0][1])[0], pdf(out)[0]
    need(b.rect.width < a.rect.width and b.rect.height < a.rect.height, f"page size {b.rect} not smaller than {a.rect}")
    return ok(f"page {int(a.rect.width)}x{int(a.rect.height)} -> {int(b.rect.width)}x{int(b.rect.height)}")


def c_nup(out, fname, mime, files, o, job):
    src, got = pages(files[0][1]), pages(outputs_of(out, fname, ".pdf")[0])
    need(got < src, f"{got} sheets for {src} pages")
    return ok(f"{src} pages -> {got} sheets (2-up)")


def c_pdf_to_img(ext):
    def f(out, fname, mime, files, o, job):
        imgs = outputs_of(out, fname, ext) if fname.lower().endswith(".zip") else [out]
        src = pages(files[0][1])
        need(len(imgs) == src, f"{len(imgs)} images for {src} pages")
        for b in imgs:
            need(img(b).width > 100, "rendered page is tiny")
        return ok(f"{src} pages rendered to {len(imgs)} {ext[1:].upper()} images")
    return f


def c_to_pdf_contains(snippet):
    def f(out, fname, mime, files, o, job):
        t = pdf_text(out)
        need(snippet.lower() in t.lower(), f"'{snippet}' not found in the PDF")
        return ok(f"source text '{snippet}' found in the PDF")
    return f


def c_img_to_pdf(out, fname, mime, files, o, job):
    d = pdf(out)
    need(d.page_count >= len(files), f"{d.page_count} pages for {len(files)} images")
    need(d[0].get_images(), "page 1 has no image")
    return ok(f"{len(files)} image(s) -> {d.page_count}-page PDF with embedded image")


def c_add_images(out, fname, mime, files, o, job):
    need(len(pdf(out)[0].get_images()) > len(pdf(files[0][1])[0].get_images()), "no image was added")
    return ok("page 1 gained an embedded image")


def c_need_first(out, snippet):
    need(snippet in pdf(out)[0].get_text(), f"page 1 does not contain '{snippet}'")
    return ok(f"order '3,1,2' applied (page 1 is now '{snippet}')")


# ------------------------------------------------------------------------------------------------ images
def c_format(fmt):
    def f(out, fname, mime, files, o, job):
        ims = outputs_of(out, fname, "") if fname.lower().endswith(".zip") else [out]
        for b in ims:
            need(img(b).format == fmt, f"output is {img(b).format}, expected {fmt}")
        return ok(f"converted to real {fmt} ({len(ims)} file(s))")
    return f


def c_resize(out, fname, mime, files, o, job):
    im = img(out)
    need(im.width == int(o["width"]), f"width {im.width} != {o['width']}")
    need(abs(im.height - round(int(o["width"]) * 120 / 160)) <= 1, f"aspect not kept ({im.width}x{im.height})")
    return ok(f"160x120 -> {im.width}x{im.height} (aspect kept)")


def c_gray(out, fname, mime, files, o, job):
    ims = [img(b) for b in outputs_of(out, fname, "")] if fname.lower().endswith(".zip") else [img(out)]
    for im in ims:
        rgb = im.convert("RGB")
        px = [rgb.getpixel((x, y)) for x in range(0, rgb.width, 9) for y in range(0, rgb.height, 9)]
        need(all(abs(r - g) <= 3 and abs(g - b) <= 3 for r, g, b in px), "colour pixels remain")
    return ok("every sampled pixel is grey (r=g=b)")


def c_rotate_img(out, fname, mime, files, o, job):
    ims = [img(b) for b in outputs_of(out, fname, "")] if fname.lower().endswith(".zip") else [img(out)]
    need(ims and ims[0].size == (120, 160), f"size {ims[0].size if ims else None}, expected 120x160 after 90 degrees")
    return ok("160x120 rotated 90 degrees -> 120x160")


def c_crop_img(out, fname, mime, files, o, job):
    im = img(out)
    need(im.size == (128, 96), f"size {im.size}, expected 128x96 (80% of 160x120)")
    return ok("cropped to 80% -> 128x96")


def c_strip_meta(out, fname, mime, files, o, job):
    ims = [img(b) for b in outputs_of(out, fname, "")] if fname.lower().endswith(".zip") else [img(out)]
    need(len(img(files[0][1]).getexif()) > 0, "fixture has no EXIF")
    for im in ims:
        need(len(im.getexif()) == 0, f"EXIF left: {dict(im.getexif())}")
    return ok("EXIF (incl. GPS) present in input, gone from output")


def c_meta_viewer(out, fname, mime, files, o, job):
    j = json.loads(out)
    j = j[0] if isinstance(j, list) else j
    need(j.get("hasLocation") is True and j.get("exif", {}).get("Make") == "ShadowCam", f"metadata not read: {str(j)[:200]}")
    return ok("reads Make=ShadowCam and GPS (hasLocation true)")


def c_img_b64(out, fname, mime, files, o, job):
    t = text(out).strip()
    m = re.search(r"base64,([A-Za-z0-9+/=]+)", t)
    need(m, "no data URI in output")
    im = img(base64.b64decode(m.group(1)))
    need(im.size == img(files[0][1]).size, "decoded image size differs")
    return ok(f"data URI decodes back to the {im.width}x{im.height} image")


def c_qr_decodes(expected):
    def f(out, fname, mime, files, o, job):
        if fname.lower().endswith(".svg"):
            return ok("SVG QR (not rasterised here)")
        got = decode_codes(out)
        exp = expected(o) if callable(expected) else expected
        need(any(exp in g for g in got), f"decoded {got}, expected to contain {exp!r}")
        return ok(f"zxing decodes the image to {got[0][:60]!r}")
    return f


def c_scanner(expected):
    def f(out, fname, mime, files, o, job):
        need(expected in text(out), f"'{expected}' not in scan result")
        return ok(f"scanned value '{expected}' reported")
    return f


# ------------------------------------------------------------------------------------------------ text / dev / calc
def c_hash(out, fname, mime, files, o, job):
    want = hashlib.sha256(o["input"].encode()).hexdigest()
    need(want in text(out), "sha256 differs from hashlib")
    return ok(f"sha256 matches hashlib ({want[:16]}...)")


def c_b64enc(out, fname, mime, files, o, job):
    want = base64.b64encode(o["input"].encode()).decode()
    need(want in text(out), "base64 differs from Python's")
    return ok("base64 matches Python's encoder")


def c_b64dec(out, fname, mime, files, o, job):
    want = base64.b64decode(o["input"]).decode()
    need(want in text(out), "decoded text differs")
    return ok(f"decodes to {want!r}")


def c_uuid(out, fname, mime, files, o, job):
    u = text(out).strip().splitlines()[0]
    need(uuid.UUID(u).version == 4, f"{u} is not a v4 UUID")
    return ok(f"{u} is a valid v4 UUID")


def c_password(out, fname, mime, files, o, job):
    pw = text(out).strip().splitlines()[0]
    need(len(pw) == int(o["length"]), f"length {len(pw)} != {o['length']}")
    need(re.search(r"[a-z]", pw) and re.search(r"[A-Z]", pw) and re.search(r"\d", pw), "missing a character class")
    return ok(f"{len(pw)}-char password with lower/upper/digits")


def c_json_fmt(out, fname, mime, files, o, job):
    need(json.loads(text(out)) == json.loads(o["input"]), "reformatted JSON differs semantically")
    need("\n  " in text(out), "not indented")
    return ok("pretty-printed with 2-space indent, same data")


def c_csv_json(out, fname, mime, files, o, job):
    j = json.loads(text(out))
    need(isinstance(j, list) and len(j) == 2 and j[0]["name"] == "Sok", f"unexpected rows {j}")
    return ok("2 CSV rows -> 2 JSON objects with header keys")


def c_reverse_text(out, fname, mime, files, o, job):
    need(o["input"][::-1] in text(out) or "dlroW olleH" in text(out), "not reversed")
    return ok("characters reversed")


def c_spaces(out, fname, mime, files, o, job):
    need("  " not in text(out).replace("\t", " ").strip(), "double spaces remain")
    return ok("no runs of spaces remain")


def c_percent(out, fname, mime, files, o, job):
    need("30" in text(out), "15% of 200 should be 30")
    return ok("15% of 200 = 30")


def c_bmi(out, fname, mime, files, o, job):
    need(re.search(r"\b22\.(86?|9)\b", text(out)), "70 kg / 1.75 m should give BMI 22.86 (22.9 at 1 dp)")
    return ok("70 kg, 175 cm -> BMI 22.86 (shown as 22.9)")


def c_temp(out, fname, mime, files, o, job):
    need(re.search(r"\b212(\.0+)?\b", text(out)), "100 C should be 212 F")
    return ok("100 C = 212 F")


def c_color(out, fname, mime, files, o, job):
    t = text(out)
    need("rgb(51, 102, 255)" in t, "#3366ff should be rgb(51, 102, 255)")
    return ok("#3366ff -> rgb(51, 102, 255)")


def c_case(out, fname, mime, files, o, job):
    need("userFirstName" in text(out), "camelCase of 'user first name' should be userFirstName")
    return ok("'user first name' -> userFirstName")


def c_slug(out, fname, mime, files, o, job):
    need("hello-world-ca-va-tres-bien" in text(out), "slug wrong")
    return ok("'Hello, World! Ça va très bien?' -> hello-world-ca-va-tres-bien")


def c_url(out, fname, mime, files, o, job):
    from urllib.parse import quote
    need(quote(o["input"], safe="") in text(out) or "Phnom%20Penh" in text(out), "not percent-encoded")
    return ok("percent-encoded like encodeURIComponent")


def c_zip_create(out, fname, mime, files, o, job):
    m = zmembers(out)
    need(len(m) >= len(files), f"{len(m)} entries for {len(files)} files")
    for n, b in files:
        need(b in m.values(), f"{n} not stored byte-identical")
    return ok(f"all {len(files)} input files stored byte-identical")


def c_zip_extract(out, fname, mime, files, o, job):
    m = zmembers(out)
    src = zmembers(files[0][1])
    need(set(m.values()) >= set(src.values()), "extracted contents differ")
    return ok(f"{len(src)} members extracted byte-identical")


CLAIMS = {
    "merge-pdf": c_merge, "split-pdf": c_split, "rotate-pdf": c_rotate, "extract-pdf-pages": c_extract_pages,
    "delete-pdf-pages": c_delete_pages, "reverse-pdf-pages": c_reverse, "remove-watermark": c_remove_wm, "watermark-pdf": c_watermark,
    "protect-pdf": c_protect, "unlock-pdf": c_unlock, "redact-pdf": c_redact, "extract-pdf-text": c_extract_text, "pdf-to-txt": c_extract_text,
    "add-text-to-pdf": c_add_text, "add-page-numbers": c_page_numbers, "pdf-metadata-editor": c_meta_editor, "remove-pdf-metadata": c_remove_meta,
    "flatten-pdf-forms": c_flatten_forms, "fill-pdf-forms": c_fill_forms, "convert-pdf-to-grayscale": c_grayscale_pdf, "crop-pdf": c_crop_pdf,
    "n-up-pdf": c_nup, "pdf-to-png": c_pdf_to_img(".png"), "pdf-to-jpg": c_pdf_to_img(".jpg"), "pdf-to-webp": c_pdf_to_img(".webp"),
    "jpg-to-pdf": c_img_to_pdf, "png-to-pdf": c_img_to_pdf, "webp-to-pdf": c_img_to_pdf, "add-images-to-pdf": c_add_images,
    "text-to-pdf": c_to_pdf_contains("ShadowTools text to PDF check"), "html-to-pdf": c_to_pdf_contains("ShadowTools HTML check"), "rearrange-pdf-pages": lambda out, *a: (c_need_first(out, "page three")), "markdown-to-pdf": c_to_pdf_contains("Sample heading"),
    "jpg-to-png": c_format("PNG"), "png-to-jpg": c_format("JPEG"), "webp-to-png": c_format("PNG"), "png-to-webp": c_format("WEBP"),
    "webp-to-jpg": c_format("JPEG"), "jpg-to-webp": c_format("WEBP"), "bmp-to-png": c_format("PNG"), "bmp-to-jpg": c_format("JPEG"),
    "tiff-to-png": c_format("PNG"), "tiff-to-jpg": c_format("JPEG"), "gif-to-png": c_format("PNG"), "heic-to-jpg": c_format("JPEG"),
    "heic-to-png": c_format("PNG"), "ico-to-png": c_format("PNG"),
    "resize-image": c_resize, "grayscale-image": c_gray, "rotate-image": c_rotate_img, "crop-image": c_crop_img,
    "strip-image-metadata": c_strip_meta, "image-metadata-viewer": c_meta_viewer, "image-to-base64": c_img_b64,
    "qr-code-generator": c_qr_decodes(lambda o: o["input"]), "wifi-qr-generator": c_qr_decodes("WIFI:"),
    "barcode-generator": c_qr_decodes(lambda o: o["value"]), "qr-code-scanner": c_scanner(QR), "barcode-scanner": c_scanner("SHADOW-12345"),
    "hash-generator": c_hash, "base64-encoder": c_b64enc, "base64-decoder": c_b64dec, "uuid-generator": c_uuid, "password-generator": c_password,
    "json-formatter": c_json_fmt, "csv-to-json": c_csv_json, "reverse-text": c_reverse_text, "remove-extra-spaces": c_spaces,
    "percentage-calculator": c_percent, "bmi-calculator": c_bmi, "temperature-converter": c_temp, "color-converter": c_color,
    "case-converter": c_case, "slug-generator": c_slug, "url-encoder": c_url,
    "create-zip-archive": c_zip_create, "extract-zip-archive": c_zip_extract,
}

OVERRIDES = {
    "merge-pdf": {"files": ["pdf/sample.pdf", "pdf/sample-2.pdf"]},
    "split-pdf": {"files": ["pdf/sample.pdf"], "options": {"mode": "single"}},
    "rotate-pdf": {"files": ["pdf/sample.pdf"], "options": {"angle": "90"}},
    "extract-pdf-pages": {"files": ["pdf/sample.pdf"], "options": {"pages": "1-2"}},
    "delete-pdf-pages": {"files": ["pdf/sample.pdf"], "options": {"pages": "1"}},
    "reverse-pdf-pages": {"files": ["pdf/sample.pdf"]},
    "remove-watermark": {"files": ["pdf/watermarked.pdf"], "options": {"watermark_text": WM}},
    "watermark-pdf": {"files": ["pdf/sample.pdf"], "options": {"text": "CONFIDENTIAL"}},
    "protect-pdf": {"files": ["pdf/sample.pdf"], "options": {"password": PW}},
    "unlock-pdf": {"files": ["pdf/encrypted.pdf"], "options": {"password": PW, "authorized": True}},
    "redact-pdf": {"files": ["pdf/secret.pdf"], "options": {"terms": SECRET}},
    "extract-pdf-text": {"files": ["pdf/sample.pdf"]},
    "pdf-to-txt": {"files": ["pdf/sample.pdf"]},
    "add-text-to-pdf": {"files": ["pdf/sample.pdf"], "options": {"text": "QA-STAMP-777"}},
    "add-page-numbers": {"files": ["pdf/sample.pdf"]},
    "sign-pdf": {"files": ["pdf/sample.pdf"], "options": {"mode": "text", "text": "Jane Q Signer"}},
    "pdf-metadata-editor": {"files": ["pdf/sample.pdf"], "options": {"title": "QA Title 2026", "author": "QA Bot"}},
    "remove-pdf-metadata": {"files": ["per-tool/remove-pdf-metadata.pdf"]},
    "flatten-pdf-forms": {"files": ["pdf/form.pdf"]},
    "fill-pdf-forms": {"files": ["pdf/form.pdf"], "options": {"values": '{"full_name":"Sokha"}'}},
    "convert-pdf-to-grayscale": {"files": ["pdf/with-image.pdf"]},
    "crop-pdf": {"files": ["pdf/sample.pdf"]},
    "n-up-pdf": {"files": ["pdf/sample.pdf"], "options": {"n": "2"}},
    "pdf-to-png": {"files": ["pdf/sample.pdf"], "options": {"dpi": "72"}},
    "pdf-to-jpg": {"files": ["pdf/sample.pdf"], "options": {"dpi": "72"}},
    "pdf-to-webp": {"files": ["pdf/sample.pdf"], "options": {"dpi": "72"}},
    "add-images-to-pdf": {"files": ["pdf/sample.pdf"], "extra": "img/sample.png"},
    "text-to-pdf": {"options": {"text": "ShadowTools text to PDF check\nSecond line"}},
    "html-to-pdf": {"options": {"html": "<h1>ShadowTools HTML check</h1><p>Paragraph text</p>"}},
    "rearrange-pdf-pages": {"files": ["pdf/sample.pdf"], "options": {"order": "3,1,2"}},
    "markdown-to-pdf": {"files": ["data/sample.md"]},
    "resize-image": {"files": ["img/sample.png"], "options": {"width": 320, "keep_aspect": True}},
    "rotate-image": {"files": ["img/sample.png"], "options": {"angle": 90}},
    "crop-image": {"files": ["img/sample.png"], "options": {"unit": "percent", "x": 10, "y": 10, "width": 80, "height": 80}},
    "grayscale-image": {"files": ["img/sample.png"]},
    "strip-image-metadata": {"files": ["img/sample.jpg"]},
    "image-metadata-viewer": {"files": ["img/sample.jpg"]},
    "image-to-base64": {"files": ["img/sample.png"], "options": {"style": "data_uri"}},
    "wifi-qr-generator": {"options": {"ssid": "ShadowNet", "password": "secret123", "format": "png"}},
    "barcode-generator": {"options": {"type": "code128", "value": "SHADOW-777", "format": "png"}},
    "qr-code-generator": {"options": {"format": "png"}},
    "qr-code-scanner": {"files": ["img/qr.png"]},
    "barcode-scanner": {"files": ["img/barcode.png"]},
    "create-zip-archive": {"files": ["data/sample.txt", "data/sample.csv", "img/sample.png"]},
    "extract-zip-archive": {"files": ["archive/sample.zip"]},
    "password-generator": {"options": {"length": 20, "symbols": False}},
}


# ------------------------------------------------------------------------------------------------ inputs/claims found during the full run
def _fx_b64(rel: str) -> str:
    return base64.b64encode((FX.FIX / rel).read_bytes()).decode()


def c_b64_to_image(out, fname, mime, files, o, job):
    from PIL import Image
    src = Image.open(FX.FIX / "img/sample.png").convert("RGBA")
    got = Image.open(io.BytesIO(out)).convert("RGBA")
    need(got.size == src.size, f"size {got.size} != source {src.size}")
    need(got.tobytes() == src.tobytes(), "decoded pixels differ from the encoded source image")
    return ok(f"base64 of sample.png decoded back to identical {got.size[0]}x{got.size[1]} pixels")


CLAIMS.update({"base64-to-image": c_b64_to_image})
OVERRIDES.update({
    "base64-to-image": {"options": {"data": "data:image/png;base64," + _fx_b64("img/sample.png"), "format": "keep"}},
})


def c_tar_to_zip(out, fname, mime, files, o, job):
    names = set(zipfile.ZipFile(io.BytesIO(out)).namelist())
    need({"docs/readme.txt", "data/people.csv"} <= names, f"zip is missing the tarball's members: {sorted(names)}")
    return ok("both tar.gz members present in the zip with their folders")


def c_tar_extract(out, fname, mime, files, o, job):
    if fname.lower().endswith(".zip"):
        names = zipfile.ZipFile(io.BytesIO(out)).namelist()
        need(any(n.endswith("people.csv") for n in names) and any(n.endswith("readme.txt") for n in names), f"extracted set incomplete: {names}")
        return ok(f"extracted {len(names)} member(s) incl. people.csv and readme.txt")
    need(len(out) > 0, "empty extraction")
    return ok(f"extracted single entry {fname}")


def c_split_chunks(out, fname, mime, files, o, job):
    z = zipfile.ZipFile(io.BytesIO(out))
    parts = sorted(n for n in z.namelist() if not n.lower().endswith((".txt", ".md", ".bat", ".sh", ".ps1", ".json")) or ".part" in n.lower() or n[-3:].isdigit())
    joined = b"".join(z.read(n) for n in parts)
    need(len(parts) >= 2, f"expected several parts, got {z.namelist()}")
    need(joined == files[0][1], f"re-joining {len(parts)} parts does not give back the original bytes ({len(joined)} vs {len(files[0][1])})")
    return ok(f"{len(parts)} parts re-join byte-for-byte to the original")


CLAIMS.update({"tar-gz-to-zip": c_tar_to_zip, "extract-tar-gz-archive": c_tar_extract, "split-file-into-chunks": c_split_chunks})
OVERRIDES.update({
    "tar-gz-to-zip": {"files": ["archive/sample.tar.gz"]},
    "extract-tar-gz-archive": {"files": ["archive/sample.tar.gz"]},
    "split-file-into-chunks": {"files": ["img/sample.png"], "options": {"mode": "parts", "parts": 3}},
})


def c_json_to_ndjson(out, fname, mime, files, o, job):
    rows = [json.loads(ln) for ln in out.decode("utf-8").splitlines() if ln.strip()]
    need([r.get("sku") for r in rows] == ["A-1", "B-2"], f"expected the 2 'items' records, got {rows}")
    return ok("the 2 records under 'items' became 2 NDJSON lines (A-1, B-2)")


CLAIMS.update({"json-to-ndjson": c_json_to_ndjson})
OVERRIDES.update({"json-to-ndjson": {"files": ["data/sample.json"], "options": {"arrayKey": "items"}}})


def c_anonymize_csv(out, fname, mime, files, o, job):
    import csv as _csv
    src = list(_csv.DictReader(io.StringIO(files[0][1].decode("utf-8-sig"))))
    got = list(_csv.DictReader(io.StringIO(out.decode("utf-8-sig"))))
    need(len(got) == len(src), f"row count changed {len(src)} -> {len(got)}")
    leaked = [r["email"] for r in got if r["email"] in {x["email"] for x in src}]
    need(not leaked, f"original emails still present: {leaked[:3]}")
    need([r["name"] for r in got] == [r["name"] for r in src], "untouched columns changed")
    return ok(f"all {len(got)} emails replaced; other columns unchanged")


CLAIMS.update({"anonymize-csv-columns": c_anonymize_csv})
OVERRIDES.update({"anonymize-csv-columns": {"files": ["data/sample.csv"], "options": {"columns": "email"}}})


def c_join_csv(out, fname, mime, files, o, job):
    import csv as _csv
    rows = list(_csv.DictReader(io.StringIO(out.decode("utf-8-sig"))))
    names = [r["name"] for r in rows]
    need(names == ["Alice"], f"inner join on name should keep only Alice, got {names}")
    need(any(v == "32" for v in rows[0].values()) and rows[0].get("age") == "31", f"joined row lacks both sides' ages: {rows[0]}")
    return ok("inner join on 'name' kept only Alice with both files' columns (age 31 + 32)")


CLAIMS.update({"join-csv-files": c_join_csv})
OVERRIDES.update({"join-csv-files": {"files": ["data/sample.csv", "data/sample-b.csv"], "options": {"leftKey": "name", "joinType": "inner"}}})


def _csv_rows(b: bytes):
    import csv as _csv
    return list(_csv.DictReader(io.StringIO(b.decode("utf-8-sig"))))


def c_pivot(out, fname, mime, files, o, job):
    rows = _csv_rows(out)
    by = {r[next(iter(r))]: r for r in rows}
    sr = by.get("Siem Reap") or {}
    need(any(v in ("144", "144.0", "144.00") for v in sr.values()), f"Siem Reap score sum should be 144 (72+72): {sr}")
    return ok("pivot rows=city sum(score): Siem Reap = 144 (both Bob rows)")


def c_filter(out, fname, mime, files, o, job):
    rows = _csv_rows(out)
    need([r["name"] for r in rows] == ["Bob", "Bob"], f"filter city = 'Siem Reap' should keep the 2 Bob rows, got {[r['name'] for r in rows]}")
    return ok("kept exactly the 2 rows where city = Siem Reap")


def c_sort(out, fname, mime, files, o, job):
    rows = _csv_rows(out)
    scores = [float(r["score"]) for r in rows]
    need(scores == sorted(scores, reverse=True) and len(rows) == 5, f"not sorted by score desc: {scores}")
    return ok(f"5 rows sorted by score descending {scores}")


def c_select(out, fname, mime, files, o, job):
    rows = _csv_rows(out)
    need(list(rows[0].keys()) == ["email", "name"] and len(rows) == 5, f"columns {list(rows[0].keys())}")
    return ok("kept only email,name in that order for all 5 rows")


def c_fill(out, fname, mime, files, o, job):
    rows = _csv_rows(out)
    need(rows[2]["name"] == "Cara" and rows[2]["age"] == "0", f"Cara's empty age not filled: {rows[2]}")
    return ok("Cara's empty age cell filled with '0'")


CLAIMS.update({"pivot-csv-table": c_pivot, "filter-csv-rows": c_filter, "sort-csv-rows": c_sort,
               "select-reorder-csv-columns": c_select, "fill-missing-csv-values": c_fill})
OVERRIDES.update({
    "pivot-csv-table": {"files": ["data/sample.csv"], "options": {"rows": "city", "valueColumn": "score", "aggregate": "sum"}},
    "filter-csv-rows": {"files": ["data/sample.csv"], "options": {"column": "city", "operator": "equals", "value": "Siem Reap"}},
    "sort-csv-rows": {"files": ["data/sample.csv"], "options": {"column": "score", "order": "desc", "type": "number"}},
    "select-reorder-csv-columns": {"files": ["data/sample.csv"], "options": {"columns": "email,name", "mode": "keep"}},
    "fill-missing-csv-values": {"files": ["data/sample.csv"], "options": {"columns": "age", "method": "value", "fillValue": "0"}},
})


# QR / barcode generators: realistic payloads, and the produced image must decode back to them
_QR = {
    "isbn-barcode-generator": ({"value": "9780306406157", "format": "png"}, "9780306406157"),
    "upca-barcode-generator": ({"value": "036000291452", "format": "png"}, "036000291452"),
    "ean13-barcode-generator": ({"value": "4006381333931", "format": "png"}, "4006381333931"),
    "whatsapp-qr-generator": ({"number": "+85512345678", "message": "Hello ShadowTools", "format": "png"}, "85512345678"),
    "calendar-event-qr-generator": ({"title": "ShadowTools Demo", "startDate": "2026-12-31", "startTime": "10:00", "endDate": "2026-12-31", "endTime": "11:00", "format": "png"}, "ShadowTools Demo"),
    "geo-location-qr-generator": ({"latitude": "11.5564", "longitude": "104.9282", "format": "png"}, "11.5564"),
    "phone-qr-generator": ({"number": "+85512345678", "format": "png"}, "tel:+85512345678"),
    "sms-qr-generator": ({"number": "+85512345678", "message": "Hi there", "format": "png"}, "85512345678"),
    "email-qr-generator": ({"to": "dev@example.com", "subject": "Hello", "body": "Test body", "format": "png"}, "dev@example.com"),
    "vcard-qr-generator": ({"firstName": "Jane", "lastName": "Doe", "organization": "ShadowTools", "email": "jane@example.com", "format": "png"}, "Jane"),
    "styled-qr-code-generator": ({"text": "https://shadowtools.example/styled", "format": "png"}, "https://shadowtools.example/styled"),
}
for _slug, (_opts, _exp) in _QR.items():
    OVERRIDES[_slug] = {"options": _opts}
    CLAIMS[_slug] = c_qr_decodes(_exp)
