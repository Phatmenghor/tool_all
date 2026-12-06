"""Multi-file batches for the single-input PDF tools: one file keeps its native output, several files return ONE zip
(or one combined JSON report) with collision-free names and rich per-file meta."""
import io
import json
import os
import zipfile

import pymupdf
import pytest
from conftest import make_image, make_pdf, pdf_page_count

from app.errors import ToolError
from app.runner import Result
from app.tools import REGISTRY
from app.tools._common import multi_file, safe_entry_name, unique_name
from app.validation import Limits

FIX = os.path.join(os.path.dirname(__file__), "..", "..", "test-pdfs")


def fixture_pdf(name: str) -> bytes:
    with open(os.path.join(FIX, name), "rb") as f:
        return f.read()


def pdf_with_image(text="img") -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    page.insert_image(pymupdf.Rect(72, 100, 272, 250), stream=make_image("PNG", (200, 150), (10, 120, 200)))
    out = doc.tobytes()
    doc.close()
    return out


def meta(r):
    import json as _j
    return _j.loads(r.headers["x-result-meta"])


def ok(r):
    assert r.status_code == 200, r.text
    return r


# ── compress-pdf: single stays native, batch becomes a zip with unique names ─────────────────────────────────────────

def test_single_file_keeps_native_output(call):
    r = ok(call("compress-pdf", [("report.pdf", make_pdf(2))]))
    assert r.headers["content-type"] == "application/pdf"
    assert r.headers["x-result-filename"] == "report_compressed.pdf"
    assert "items" not in meta(r)


def test_batch_returns_one_zip_with_per_file_meta(call):
    r = ok(call("compress-pdf", [("a.pdf", make_pdf(1, "AAA")), ("b.pdf", make_pdf(2, "BBB")), ("c.pdf", make_pdf(3, "CCC"))]))
    assert r.headers["content-type"] == "application/zip"
    z = zipfile.ZipFile(io.BytesIO(r.content))
    assert sorted(z.namelist()) == ["a_compressed.pdf", "b_compressed.pdf", "c_compressed.pdf"]
    assert [pdf_page_count(z.read(n)) for n in sorted(z.namelist())] == [1, 2, 3]
    m = meta(r)
    assert m["filesCount"] == 3 and m["succeeded"] == 3 and m["failed"] == 0 and m["files"] == 3
    assert [i["input"] for i in m["items"]] == ["a.pdf", "b.pdf", "c.pdf"]
    assert all(i["status"] == "ok" and i["sizeBytes"] > 0 and i["output"].endswith("_compressed.pdf") for i in m["items"])
    assert m["sizeBefore"] > 0 and "savedPercent" in m


def test_duplicate_filenames_never_collide_inside_the_zip(call):
    r = ok(call("compress-pdf", [("doc.pdf", make_pdf(1, "ONE")), ("doc.pdf", make_pdf(2, "TWO")), ("DOC.pdf", make_pdf(3, "THREE"))]))
    z = zipfile.ZipFile(io.BytesIO(r.content))
    names = z.namelist()
    assert len(names) == len(set(n.lower() for n in names)) == 3
    assert sorted(pdf_page_count(z.read(n)) for n in names) == [1, 2, 3]


def test_batch_with_real_fixture_pdfs(call):
    r = ok(call("compress-pdf", [("compress-pdf.pdf", fixture_pdf("compress-pdf.pdf")), ("flatten.pdf", fixture_pdf("flatten-pdf.pdf"))]))
    assert len(zipfile.ZipFile(io.BytesIO(r.content)).namelist()) == 2


# ── error resilience ─────────────────────────────────────────────────────────────────────────────────────────────────

def test_corrupt_file_is_reported_and_the_rest_still_processed(call):
    r = ok(call("compress-pdf", [("good.pdf", make_pdf(1)), ("bad.pdf", b"%PDF-1.4 this is not a pdf at all"), ("good2.pdf", make_pdf(1))]))
    m = meta(r)
    assert m["succeeded"] == 2 and m["failed"] == 1
    bad = next(i for i in m["items"] if i["input"] == "bad.pdf")
    assert bad["status"] == "failed" and bad["errorCode"] == "PDF_INVALID"
    assert len(zipfile.ZipFile(io.BytesIO(r.content)).namelist()) == 2


def test_all_files_failing_raises_the_first_error(call):
    r = call("compress-pdf", [("x.pdf", b"%PDF-1.4 junk"), ("y.pdf", b"%PDF-1.4 more junk")])
    assert r.status_code == 422 or r.status_code == 400
    assert r.json()["data"]["errorCode"] == "PDF_INVALID"


def test_wrong_type_in_batch_is_rejected_up_front(call):
    r = call("compress-pdf", [("a.pdf", make_pdf(1)), ("note.txt", b"hello")])
    assert r.json()["data"]["errorCode"] == "UNSUPPORTED_TYPE"


def test_oversize_file_and_oversize_batch_are_rejected(call):
    big = make_pdf(1) + b"0" * 400_000
    r = call("compress-pdf", [("a.pdf", make_pdf(1)), ("big.pdf", big)], limits={"maxFileBytes": 300_000, "maxPages": 50})
    assert r.status_code == 413 and r.json()["data"]["errorCode"] == "FILE_TOO_LARGE"
    r = call("compress-pdf", [("a.pdf", make_pdf(1) + b"0" * 150_000), ("b.pdf", make_pdf(1) + b"0" * 150_000)],
             limits={"maxFileBytes": 300_000, "maxPages": 50, "maxBatchBytes": 250_000})
    assert r.status_code == 413 and r.json()["data"]["errorCode"] == "BATCH_TOO_LARGE"


def test_page_limit_applies_per_pdf_in_a_batch(call):
    r = ok(call("compress-pdf", [("small.pdf", make_pdf(1)), ("long.pdf", make_pdf(5))], limits={"maxPages": 3, "maxFileBytes": 5_000_000}))
    m = meta(r)
    assert m["failed"] == 1 and next(i for i in m["items"] if i["input"] == "long.pdf")["errorCode"] == "TOO_MANY_PAGES"


def test_result_ceiling_is_enforced_for_batches(call):
    r = call("compress-pdf", [("a.pdf", make_pdf(3)), ("b.pdf", make_pdf(3))], limits={"maxPages": 50, "maxFileBytes": 5_000_000, "maxOutputBytes": 500})
    assert r.status_code == 413


# ── extract-pdf-images: per-input folders, single image vs zip ───────────────────────────────────────────────────────

def test_extract_images_single_pdf_single_image_stays_an_image(call):
    r = ok(call("extract-pdf-images", [("one.pdf", pdf_with_image())]))
    assert r.headers["content-type"].startswith("image/")


def test_extract_images_batch_uses_a_folder_per_pdf(call):
    r = ok(call("extract-pdf-images", [("same.pdf", pdf_with_image("A")), ("same.pdf", pdf_with_image("B"))]))
    assert r.headers["content-type"] == "application/zip" and r.headers["x-result-filename"] == "extracted_images.zip"
    z = zipfile.ZipFile(io.BytesIO(r.content))
    names = z.namelist()
    assert len(names) == 2 and all("/" in n for n in names)
    assert {n.split("/")[0] for n in names} == {"same", "same_2"}
    m = meta(r)
    assert [i["count"] for i in m["items"]] == [1, 1] and [i["output"] for i in m["items"]] == ["same/", "same_2/"]


def test_extract_images_batch_with_the_repo_fixture_plus_a_second_pdf(call):
    r = ok(call("extract-pdf-images", [("extract-pdf-images.pdf", fixture_pdf("extract-pdf-images.pdf")), ("second.pdf", pdf_with_image("2"))]))
    z = zipfile.ZipFile(io.BytesIO(r.content))
    assert any(n.startswith("second/") for n in z.namelist()) and any(n.startswith("extract-pdf-images/") for n in z.namelist())


# ── verify-pdf-signature: combined JSON ──────────────────────────────────────────────────────────────────────────────

def test_verify_signature_batch_returns_combined_json(call):
    r = ok(call("verify-pdf-signature", [("a.pdf", make_pdf(1)), ("b.pdf", make_pdf(1))]))
    assert r.headers["content-type"] == "application/json"
    doc = r.json()
    assert doc["summary"] == {"total": 2, "succeeded": 2, "failed": 0}
    assert [f["filename"] for f in doc["files"]] == ["a.pdf", "b.pdf"] and all("result" in f for f in doc["files"])


def test_verify_signature_single_keeps_the_existing_schema(call):
    r = ok(call("verify-pdf-signature", [("a.pdf", make_pdf(1))]))
    assert "files" not in r.json() and "summary" not in r.json()


# ── helper unit tests (no process isolation) ─────────────────────────────────────────────────────────────────────────

LIM = Limits(max_file_bytes=10_000_000, max_pages=50)


def _fake(files, extra, options, limits):
    name, data = files[0]
    if data == b"boom":
        raise ToolError("PDF_INVALID", "bad")
    return Result(b"OUT" + data, "out.txt", "text/plain", {"sizeBefore": len(data), "sizeAfter": 3})


def test_helper_unique_names_and_zip_slip():
    used: set[str] = set()
    assert [unique_name("a.pdf", used), unique_name("a.pdf", used), unique_name("A.PDF", used)] == ["a.pdf", "a_2.pdf", "A_3.PDF"]
    assert safe_entry_name("../../etc/passwd") == "etc/passwd"
    assert safe_entry_name("/abs/x.png") == "abs/x.png" and safe_entry_name("C:\\evil\\x.png") == "evil/x.png"
    assert ".." not in safe_entry_name("a/../../b")


def test_helper_single_passthrough_and_batch_zip():
    fn = multi_file(_fake, accept=[".pdf"], zip_name="x.zip")
    single = fn([("a.pdf", b"%PDF-1")], {}, {}, LIM)
    assert single.filename == "out.txt" and "items" not in single.meta
    res = fn([("a.pdf", b"%PDF-1"), ("b.pdf", b"%PDF-2")], {}, {}, LIM)
    assert res.mime == "application/zip" and res.filename == "x.zip"
    assert sorted(zipfile.ZipFile(io.BytesIO(res.data)).namelist()) == ["out.txt", "out_2.txt"]
    assert res.meta["filesCount"] == 2 and res.meta["savedPercent"] is not None


def test_helper_batch_cap():
    fn = multi_file(_fake)
    with pytest.raises(ToolError) as e:
        fn([(f"{i}.pdf", b"x") for i in range(101)], {}, {}, LIM)
    assert e.value.code == "WRONG_FILE_COUNT"


def test_helper_meta_stays_small_enough_for_a_response_header():
    fn = multi_file(_fake)
    res = fn([(f"f{i}.pdf", b"%PDF-1") for i in range(100)], {}, {}, LIM)
    assert len(json.dumps(res.meta, separators=(",", ":"))) < 30_000


def test_registry_wires_the_multi_file_tools():
    for slug in ("compress-pdf", "ocr-pdf", "pdf-to-word", "word-to-pdf", "extract-pdf-images", "verify-pdf-signature", "markdown-to-pdf"):
        assert REGISTRY[slug].fn.__name__ != "<lambda>"


@pytest.mark.parametrize("slug,suffix", [("pdf-to-word", ".docx"), ("convert-pdf-to-grayscale", ".pdf"), ("repair-pdf", ".pdf"), ("flatten-pdf", ".pdf"), ("pdf-to-html", ".html")])
def test_other_pdf_tools_accept_batches(call, slug, suffix):
    r = ok(call(slug, [("one.pdf", make_pdf(1, "ONE")), ("two.pdf", make_pdf(1, "TWO"))]))
    assert r.headers["content-type"] == "application/zip"
    m = meta(r)
    assert m["filesCount"] == 2 and m["failed"] == 0
    assert all(i["output"].endswith(suffix) or i["output"].endswith("/") for i in m["items"])
