"""Auth, limits, options, settings and error handlers: no LibreOffice or network needed."""
import io
import zipfile

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.config import Settings, load_settings
from app.errors import ToolError
from app.main import create_app, register_error_handlers
from app.options import Opts
from app.tools import REGISTRY, availability
from app.tools.office_common import open_office_zip, strip_external_refs
from app.validation import limits_from_request
from conftest import KEY

CFG = Settings(api_key=KEY, hard_max_file_bytes=1000, hard_max_pages=20, hard_max_dpi=200, hard_max_pixels=1_000_000)


def test_limits_are_clamped_to_hard_ceilings_and_floored():
    lim = limits_from_request({"maxFileBytes": 10**12, "maxPages": 9999, "maxDpi": 600, "maxPixels": 10**10, "maxOutputBytes": 10**12}, CFG)
    assert (lim.max_file_bytes, lim.max_pages, lim.max_dpi, lim.max_pixels, lim.max_output_bytes) == (1000, 20, 200, 1_000_000, 1000)
    assert limits_from_request({"maxPages": -5}, CFG).max_pages == 1
    assert limits_from_request({}, CFG).max_pages == 20  # default 50 is clamped to the ceiling


@pytest.mark.parametrize("bad", ["abc", None, [1], True, {"a": 1}])
def test_limits_reject_non_numbers(bad):
    with pytest.raises(ToolError) as e:
        limits_from_request({"maxPages": bad}, CFG)
    assert e.value.code == "VALIDATION_ERROR" and e.value.status == 422


def test_bad_limits_json_value_is_422_not_500(call, monkeypatch):
    monkeypatch.setattr("app.main.availability", lambda: {"powerpoint-to-images": True})
    r = call("powerpoint-to-images", [("a.pptx", b"x")], limits={"maxPages": "abc"})
    assert r.status_code == 422 and r.json()["data"]["errorCode"] == "VALIDATION_ERROR"


def test_options_parsing():
    o = Opts({"s": "png", "n": "12", "f": 3.9, "bad": "x", "inf": "inf", "empty": ""})
    assert o.str("s", choices=("png", "jpg")) == "png"
    assert o.str("missing", "dflt") == "dflt"
    assert o.int("n", lo=1, hi=20) == 12 and o.int("f") == 3
    assert o.int("missing", 7) == 7
    for call_ in (lambda: o.int("n", hi=5), lambda: o.num("bad"), lambda: o.num("inf"), lambda: o.str("s", choices=("jpg",)),
                  lambda: o.str("s", max_len=1)):
        with pytest.raises(ToolError) as e:
            call_()
        assert e.value.code == "INVALID_OPTION"
    with pytest.raises(ToolError) as e:
        o.str("empty", required=True)
    assert e.value.code == "MISSING_OPTION"


def test_load_settings_reads_environment(monkeypatch):
    monkeypatch.setenv("WORKER_API_KEY", "z" * 40)
    monkeypatch.setenv("WORKER_HARD_MAX_FILE_MB", "5")
    monkeypatch.setenv("WORKER_MAX_CONCURRENT_JOBS", "0")
    cfg = load_settings()
    assert cfg.hard_max_file_bytes == 5 * 1024 * 1024 and cfg.max_concurrent_jobs == 1
    monkeypatch.setenv("WORKER_TIMEOUT_SECONDS", "soon")
    with pytest.raises(RuntimeError):
        load_settings()


def test_registry_and_availability_agree():
    assert set(availability()) == set(REGISTRY)


def test_error_handlers_hide_internals():
    app = FastAPI()
    register_error_handlers(app)

    @app.get("/boom")
    async def boom():
        raise RuntimeError("secret /etc/path details")

    @app.get("/tool")
    async def tool():
        raise ToolError("X_CODE", "Nice message", 418)

    client = TestClient(app, raise_server_exceptions=False)
    r = client.get("/boom")
    assert r.status_code == 500 and "secret" not in r.text and r.json()["data"]["errorCode"] == "INTERNAL_ERROR"
    r = client.get("/tool")
    assert r.status_code == 418 and r.json() == {"success": False, "message": "Nice message", "data": {"errorCode": "X_CODE"}}


def test_health_is_public_and_docs_are_disabled(client):
    assert client.get("/health").status_code == 200
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(path).status_code == 404


def test_auth_failure_has_envelope_and_no_work_done(call):
    r = call("powerpoint-to-images", key="x" * 40)
    assert r.status_code == 401 and r.json()["data"]["errorCode"] == "UNAUTHORIZED"


def test_wrong_file_count_is_400(call, monkeypatch):
    monkeypatch.setattr("app.main.availability", lambda: {"powerpoint-to-images": True})
    r = call("powerpoint-to-images", [("a.pptx", b"x"), ("b.pptx", b"y")])
    assert r.status_code == 400 and r.json()["data"]["errorCode"] == "WRONG_FILE_COUNT"


def test_unavailable_converter_is_503(call, monkeypatch):
    monkeypatch.setattr("app.main.availability", lambda: {"powerpoint-to-images": False})
    assert call("powerpoint-to-images", [("a.pptx", b"x")]).status_code == 503


def test_office_validation_rejects_bad_containers():
    def zip_of(entries):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            for n, d in entries.items():
                z.writestr(n, d)
        return buf.getvalue()

    cases = [
        (b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"0" * 20, "LEGACY_OR_ENCRYPTED"),
        (b"not a zip", "NOT_OFFICE_FILE"),
        (zip_of({"a.txt": b"x"}), "NOT_OFFICE_FILE"),
        (zip_of({"ppt/presentation.xml": b"<p/>", "ppt/vbaProject.bin": b"x"}), "MACROS_NOT_SUPPORTED"),
        (zip_of({"ppt/presentation.xml": b'<!DOCTYPE x [<!ENTITY a "b">]><p/>'}), "UNSAFE_DOCUMENT"),
        (zip_of({"ppt/presentation.xml": b"<p/>", "../evil.xml": b"<p/>"}), "UNSAFE_ARCHIVE"),
    ]
    for data, code in cases:
        with pytest.raises(ToolError) as e:
            open_office_zip(data)
        assert e.value.code == code, code


def test_strip_external_refs_drops_links_but_keeps_hyperlinks():
    rels = (b'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            b'<Relationship Id="1" Type="x/image" Target="http://evil/a.png" TargetMode="External"/>'
            b'<Relationship Id="2" Type="x/hyperlink" Target="http://ok" TargetMode="External"/>'
            b'<Relationship Id="3" Type="x/slide" Target="s.xml"/></Relationships>')
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("ppt/presentation.xml", b"<p/>")
        z.writestr("ppt/_rels/presentation.xml.rels", rels)
    out = strip_external_refs(buf.getvalue())
    with zipfile.ZipFile(io.BytesIO(out)) as z:
        cleaned = z.read("ppt/_rels/presentation.xml.rels").decode()
    assert "evil" not in cleaned and "http://ok" in cleaned and "s.xml" in cleaned
