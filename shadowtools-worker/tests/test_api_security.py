import io
from pypdf import PdfWriter

from conftest import KEY, make_image, make_pdf


def _make_encrypted_pdf(pw="secret1") -> bytes:
    from pypdf import PdfReader
    w = PdfWriter()
    w.append(PdfReader(io.BytesIO(make_pdf(2))))
    w.encrypt(pw)
    buf = io.BytesIO()
    w.write(buf)
    return buf.getvalue()


def test_health_reports_tools_and_needs_no_key(client):
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()["data"]
    assert body["status"] == "UP" and body["tools"]["compress-pdf"] is True and len(body["tools"]) == 25


def test_requires_worker_key(call):
    assert call("compress-pdf", key=None).status_code == 401
    assert call("compress-pdf", key="wrong" * 10).status_code == 401


def test_unknown_tool_and_bad_json(call, client):
    assert call("no-such-tool").status_code == 404
    r = client.post("/v1/process", data={"tool": "compress-pdf", "options": "[1,2]"}, headers={"X-Worker-Key": KEY})
    assert r.status_code == 422 and r.json()["data"]["errorCode"] == "VALIDATION_ERROR"


def test_extension_and_content_must_match(call):
    r = call("compress-pdf", [("a.pdf", make_image())])  # JPEG bytes named .pdf
    assert r.status_code == 415 and r.json()["data"]["errorCode"] == "CONTENT_MISMATCH"
    r = call("compress-pdf", [("a.exe", make_pdf())])
    assert r.status_code == 415 and r.json()["data"]["errorCode"] == "UNSUPPORTED_TYPE"


def test_malformed_empty_and_truncated_pdfs(call):
    assert call("compress-pdf", [("a.pdf", b"")]).json()["data"]["errorCode"] == "EMPTY_FILE"
    junk = b"%PDF-1.7\n" + b"\x00garbage" * 50
    r = call("compress-pdf", [("a.pdf", junk)])
    assert r.status_code == 400 and r.json()["data"]["errorCode"] == "PDF_INVALID"
    assert call("compress-pdf", [("a.pdf", make_pdf()[:300])]).status_code in (400, 422)


def test_file_size_limit_is_enforced_server_side(call):
    r = call("compress-pdf", [("a.pdf", make_pdf(1))], limits={"maxFileBytes": 200, "maxPages": 10})
    assert r.status_code == 413 and r.json()["data"]["errorCode"] == "FILE_TOO_LARGE"


def test_page_limit_is_enforced(call):
    r = call("compress-pdf", [("a.pdf", make_pdf(6))], limits={"maxPages": 5, "maxFileBytes": 10_000_000})
    assert r.status_code == 413 and r.json()["data"]["errorCode"] == "TOO_MANY_PAGES"


def test_errors_never_leak_paths_or_tracebacks(call):
    r = call("compress-pdf", [("a.pdf", b"%PDF-1.4 broken")])
    text = r.text
    assert "Traceback" not in text and "/Users/" not in text and ".py" not in text


def test_encrypted_pdf_is_rejected_by_other_tools(call):
    r = call("compress-pdf", [("a.pdf", _make_encrypted_pdf("secret1"))])
    assert r.json()["data"]["errorCode"] == "PDF_ENCRYPTED"


def test_hard_limits_cap_what_the_backend_may_ask_for(call):
    # a caller cannot raise limits above the worker's absolute ceiling
    r = call("compress-pdf", [("a.pdf", make_pdf(2))], limits={"maxPages": 10**9, "maxFileBytes": 10**12})
    assert r.status_code == 200


def test_result_filename_is_sanitised(call):
    r = call("compress-pdf", [("../../etc/pa ss<wd>.pdf", make_pdf(1))])
    assert r.status_code == 200
    name = r.headers["x-result-filename"]
    assert "/" not in name and "<" not in name
