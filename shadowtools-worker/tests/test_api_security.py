import io
import zipfile

import pytest
from conftest import KEY, make_deck
from app.tools.office import soffice_path


def test_health_reports_tools_and_needs_no_key(client):
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()["data"]
    assert body["status"] == "UP" and set(body["tools"]) == {"powerpoint-to-images"}


def test_requires_worker_key(call):
    assert call("powerpoint-to-images", key=None).status_code == 401
    assert call("powerpoint-to-images", key="wrong" * 10).status_code == 401


def test_unknown_tool_and_bad_json(call, client, monkeypatch):
    monkeypatch.setattr("app.main.availability", lambda: {"powerpoint-to-images": True})
    assert call("no-such-tool").status_code == 404
    r = client.post("/v1/process", data={"tool": "powerpoint-to-images", "options": "[1,2]"}, headers={"X-Worker-Key": KEY})
    assert r.status_code == 422 and r.json()["data"]["errorCode"] == "VALIDATION_ERROR"


def test_file_size_limit_is_enforced_server_side(call, monkeypatch):
    monkeypatch.setattr("app.main.availability", lambda: {"powerpoint-to-images": True})
    response = call("powerpoint-to-images", [("a.pptx", b"123")], limits={"maxFileBytes": 2})
    assert response.status_code == 413
    assert response.json()["data"]["errorCode"] == "FILE_TOO_LARGE"


@pytest.mark.skipif(not soffice_path(), reason="requires LibreOffice Impress")
def test_powerpoint_to_images(call):
    response = call("powerpoint-to-images", [("../slide deck.pptx", make_deck())])
    assert response.status_code == 200
    assert response.headers["x-result-filename"] == "slide_deck-slides.zip"
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        assert archive.namelist() == ["slide-001.png"]
        assert archive.read("slide-001.png").startswith(b"\x89PNG")
