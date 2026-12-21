import io
import zipfile

import pymupdf
import pytest
from pptx import Presentation
from pptx.dml.color import RGBColor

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


@pytest.mark.parametrize("field, option", [("options", "dpi"), ("limits", "maxPages")])
@pytest.mark.parametrize("number", ["1e999", "-Infinity", "NaN", "9" * 400])
def test_out_of_range_json_numbers_are_validation_errors(
    client, monkeypatch, field: str, option: str, number: str,
) -> None:
    """Reject non-finite and overflowing numbers before entering the runner."""
    monkeypatch.setattr("app.main.availability", lambda: {"powerpoint-to-images": True})
    response = client.post(
        "/v1/process",
        data={"tool": "powerpoint-to-images", field: f'{{"{option}":{number}}}'},
        files={"files": ("slides.pptx", b"placeholder")},
        headers={"X-Worker-Key": KEY},
    )
    assert response.status_code == 422
    assert response.json()["data"]["errorCode"] == "VALIDATION_ERROR"


@pytest.mark.skipif(not soffice_path(), reason="requires LibreOffice Impress")
def test_powerpoint_to_images(call):
    response = call("powerpoint-to-images", [("../slide deck.pptx", make_deck())])
    assert response.status_code == 200
    assert response.headers["x-result-filename"] == "slide_deck-slides.zip"
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        assert archive.namelist() == ["slide-001.png"]
        assert archive.read("slide-001.png").startswith(b"\x89PNG")


@pytest.mark.skipif(not soffice_path(), reason="requires LibreOffice Impress")
def test_selected_hidden_slide_keeps_its_original_number(call) -> None:
    """Export the hidden middle slide and verify the image belongs to it."""
    deck = Presentation()
    for color in [(255, 0, 0), (0, 255, 0), (0, 0, 255)]:
        slide = deck.slides.add_slide(deck.slide_layouts[6])
        slide.background.fill.solid()
        slide.background.fill.fore_color.rgb = RGBColor(*color)
    deck.slides[1]._element.set("show", "0")
    output = io.BytesIO()
    deck.save(output)

    response = call(
        "powerpoint-to-images", [("slides.pptx", output.getvalue())],
        options={"firstSlide": 2, "lastSlide": 2},
    )
    assert response.status_code == 200, response.text
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        assert archive.namelist() == ["slide-002.png"]
        pixels = pymupdf.Pixmap(archive.read("slide-002.png"))
        assert pixels.pixel(pixels.width // 2, pixels.height // 2) == (0, 255, 0)
