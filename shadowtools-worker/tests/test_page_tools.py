import io
import json
import zipfile

import pytest
from conftest import make_pdf, pdf_page_count, pdf_text


def ok(r):
    assert r.status_code == 200, r.text
    return r


def test_merge_orders_and_counts(call):
    a, b = make_pdf(2, "AAA"), make_pdf(3, "BBB")
    r = ok(call("merge-pdf", [("a.pdf", a), ("b.pdf", b)]))
    assert pdf_page_count(r.content) == 5
    t = pdf_text(r.content)
    assert t.index("AAA page 1") < t.index("BBB page 1")


def test_merge_needs_two_and_respects_total_page_limit(call):
    assert call("merge-pdf", [("a.pdf", make_pdf(1))]).json()["data"]["errorCode"] == "WRONG_FILE_COUNT"
    r = call("merge-pdf", [("a.pdf", make_pdf(3)), ("b.pdf", make_pdf(3))], limits={"maxPages": 5, "maxFileBytes": 10_000_000})
    assert r.json()["data"]["errorCode"] == "TOO_MANY_PAGES"


def test_split_modes(call):
    pdf = make_pdf(6)
    z = zipfile.ZipFile(io.BytesIO(ok(call("split-pdf", [("d.pdf", pdf)], {"mode": "ranges", "ranges": "1-2,3,4-6"})).content))
    assert sorted(z.namelist()) == ["d_part1.pdf", "d_part2.pdf", "d_part3.pdf"]
    assert [pdf_page_count(z.read(n)) for n in sorted(z.namelist())] == [2, 1, 3]
    z = zipfile.ZipFile(io.BytesIO(ok(call("split-pdf", [("d.pdf", pdf)], {"mode": "every", "every": 4})).content))
    assert [pdf_page_count(z.read(n)) for n in sorted(z.namelist())] == [4, 2]
    z = zipfile.ZipFile(io.BytesIO(ok(call("split-pdf", [("d.pdf", pdf)], {"mode": "single"})).content))
    assert len(z.namelist()) == 6
    one = ok(call("split-pdf", [("d.pdf", pdf)], {"mode": "ranges", "ranges": "2-3"}))
    assert one.headers["content-type"] == "application/pdf" and pdf_page_count(one.content) == 2


@pytest.mark.parametrize("expr,expected", [("2", [2]), ("1,3", [1, 3]), ("2-", [2, 3, 4, 5]), ("-2", [1, 2])])
def test_extract_expressions(call, expr, expected):
    r = call("extract-pdf-pages", [("d.pdf", make_pdf(5, "P"))], {"pages": expr})
    ok(r)
    t = pdf_text(r.content)
    assert [n for n in range(1, 6) if f"P page {n}" in t] == expected


def test_bad_page_expressions(call):
    pdf = make_pdf(3)
    for expr, code in [("9", "PAGE_OUT_OF_RANGE"), ("0", "PAGE_OUT_OF_RANGE"), ("a-b", "INVALID_PAGES"), ("3-1", "INVALID_PAGES"), (",", "INVALID_PAGES")]:
        r = call("extract-pdf-pages", [("d.pdf", pdf)], {"pages": expr})
        assert r.json()["data"]["errorCode"] == code, expr


def test_delete_pages_and_cannot_delete_all(call):
    r = ok(call("delete-pdf-pages", [("d.pdf", make_pdf(4, "P"))], {"pages": "2,4"}))
    t = pdf_text(r.content)
    assert pdf_page_count(r.content) == 2 and "P page 1" in t and "P page 3" in t and "P page 2" not in t
    assert call("delete-pdf-pages", [("d.pdf", make_pdf(2))], {"pages": "1-2"}).json()["data"]["errorCode"] == "CANNOT_DELETE_ALL"


def test_rearrange_reverse_and_duplicate(call):
    pdf = make_pdf(3, "P")
    t = pdf_text(ok(call("rearrange-pdf-pages", [("d.pdf", pdf)], {"order": "3-1"})).content)
    assert t.index("P page 3") < t.index("P page 2") < t.index("P page 1")
    r = ok(call("rearrange-pdf-pages", [("d.pdf", pdf)], {"order": "1,1,2"}))
    assert pdf_page_count(r.content) == 3


def test_rotate_selected_pages(call):
    import pymupdf
    r = ok(call("rotate-pdf", [("d.pdf", make_pdf(3))], {"angle": "90", "pages": "2"}))
    doc = pymupdf.open(stream=r.content, filetype="pdf")
    assert [p.rotation for p in doc] == [0, 90, 0]
    r2 = ok(call("rotate-pdf", [("d.pdf", r.content)], {"angle": "270"}))
    doc = pymupdf.open(stream=r2.content, filetype="pdf")
    assert [p.rotation for p in doc] == [270, 0, 270]  # 0+270, 90+270=360->0, 0+270
    assert call("rotate-pdf", [("d.pdf", make_pdf(1))], {"angle": "45"}).status_code == 400


def test_compress_reports_sizes_and_never_grows(call):
    pdf = make_pdf(3)
    r = ok(call("compress-pdf", [("d.pdf", pdf)], {"level": "strong"}))
    meta = json.loads(r.headers["x-result-meta"])
    assert meta["sizeBefore"] == len(pdf) and meta["sizeAfter"] <= meta["sizeBefore"]
    assert len(r.content) <= len(pdf)
    assert pdf_page_count(r.content) == 3


def test_compress_shrinks_a_pdf_with_a_large_image(call):
    import io as _io, pymupdf
    from PIL import Image
    import random
    rnd = random.Random(1)
    im = Image.frombytes("RGB", (1800, 1200), bytes(rnd.getrandbits(8) for _ in range(1800 * 1200 * 3)))
    buf = _io.BytesIO(); im.save(buf, "PNG")
    doc = pymupdf.open(); page = doc.new_page(); page.insert_image(page.rect, stream=buf.getvalue())
    big = doc.tobytes()
    r = ok(call("compress-pdf", [("big.pdf", big)], {"level": "strong"}, limits={"maxPages": 10, "maxFileBytes": 50_000_000}))
    meta = json.loads(r.headers["x-result-meta"])
    assert meta["sizeAfter"] < meta["sizeBefore"] * 0.8, meta
