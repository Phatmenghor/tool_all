"""Unit tests for slide resolution, PDF page mapping, and bounded ZIP output."""

import io
import json
import random
import zipfile
from pathlib import Path
from types import SimpleNamespace

import pymupdf
import pytest

from app.errors import ToolError
from app.tools import file_common as fc
from app.tools import office_pptx as pptx
from app.tools import office_common as oc
from app.validation import Limits


class FakePdf:
    """Record page access and allow each page to emit a known image payload."""

    def __init__(self, page_count: int, image: bytes = b"image") -> None:
        self.page_count = page_count
        self.image = image
        self.accessed: list[int] = []
        self.closed = False

    def __getitem__(self, index: int) -> SimpleNamespace:
        self.accessed.append(index)
        pixmap = SimpleNamespace(tobytes=lambda *_: self.image + bytes([index]))
        return SimpleNamespace(
            rect=SimpleNamespace(width=72, height=72),
            get_pixmap=lambda **_: pixmap,
        )

    def close(self) -> None:
        self.closed = True


@pytest.fixture
def fake_conversion(monkeypatch: pytest.MonkeyPatch) -> FakePdf:
    """Supply a three-slide deck and a matching fake PDF."""
    doc = FakePdf(3)
    monkeypatch.setattr(pptx, "_open", lambda _: SimpleNamespace(slides=range(3)))
    monkeypatch.setattr(pptx.oc, "strip_external_refs", lambda data: data)
    monkeypatch.setattr(pptx.oc, "run_soffice", lambda _: b"pdf")
    monkeypatch.setattr(pymupdf, "open", lambda **_: doc)
    return doc


def test_soffice_requests_hidden_slides(monkeypatch: pytest.MonkeyPatch) -> None:
    def convert(command: list[str], **kwargs: str) -> None:
        """Check the Impress filter and write the result expected from soffice."""
        filter_arg = command[command.index("--convert-to") + 1]
        extension, filter_name, properties = filter_arg.split(":", 2)
        assert (extension, filter_name) == ("pdf", "impress_pdf_Export")
        assert json.loads(properties)["ExportHiddenSlides"] == {
            "type": "boolean", "value": "true",
        }
        (Path(kwargs["cwd"]) / "out" / "input.pdf").write_bytes(b"pdf")

    monkeypatch.setattr(oc, "soffice_path", lambda: "/test/soffice")
    monkeypatch.setattr(oc.subprocess, "run", convert)
    assert oc.run_soffice(b"deck") == b"pdf"


@pytest.mark.parametrize(("ceiling", "expected"), [(50, 50), (75, 75), (300, 110)])
def test_default_dpi_respects_ceiling(
    fake_conversion: FakePdf, ceiling: int, expected: int,
) -> None:
    result = pptx.powerpoint_to_images(
        [("deck.pptx", b"x")], {}, {}, Limits(100, 3, max_dpi=ceiling),
    )
    assert result.meta["dpi"] == expected


@pytest.mark.parametrize("options", [{}, {"dpi": 50}])
def test_dpi_ceiling_below_minimum_fails(
    fake_conversion: FakePdf, options: dict[str, int],
) -> None:
    with pytest.raises(ToolError) as error:
        pptx.powerpoint_to_images(
            [("deck.pptx", b"x")], {}, options, Limits(100, 3, max_dpi=49),
        )
    assert (error.value.code, error.value.status) == ("VALIDATION_ERROR", 422)
    assert fake_conversion.accessed == []


@pytest.mark.parametrize("pdf_pages", [2, 4])
def test_pdf_page_count_must_match_even_for_subset(
    fake_conversion: FakePdf, pdf_pages: int,
) -> None:
    fake_conversion.page_count = pdf_pages
    with pytest.raises(ToolError) as error:
        pptx.powerpoint_to_images(
            [("deck.pptx", b"x")], {}, {"lastSlide": 1}, Limits(100, 3),
        )
    assert (error.value.code, error.value.status) == ("CONVERSION_FAILED", 422)
    assert fake_conversion.accessed == []
    assert fake_conversion.closed


def test_subset_maps_to_original_page_numbers(fake_conversion: FakePdf) -> None:
    result = pptx.powerpoint_to_images(
        [("deck.pptx", b"x")], {}, {"firstSlide": 2}, Limits(100, 3),
    )
    assert fake_conversion.accessed == [1, 2]
    assert fake_conversion.closed
    assert result.meta["preview"] == ["slide-002.png", "slide-003.png"]
    with zipfile.ZipFile(io.BytesIO(result.data)) as archive:
        assert archive.namelist() == result.meta["preview"]
        assert archive.read("slide-002.png") == b"image\x01"


def test_zip_limit_stops_rendering_after_first_oversized_slide(
    fake_conversion: FakePdf,
) -> None:
    fake_conversion.image = random.Random(0).randbytes(128 * 1024)
    with pytest.raises(ToolError) as error:
        pptx.powerpoint_to_images(
            [("deck.pptx", b"x")], {}, {}, Limits(100, 3, max_output_bytes=1024),
        )
    assert (error.value.code, error.value.status) == ("RESULT_TOO_LARGE", 413)
    assert fake_conversion.accessed == [0]
    assert fake_conversion.closed


def test_zip_limit_includes_central_directory_and_end_record() -> None:
    members = [fc.Member("slide-001.png", b"x" * 10_000)]
    expected = fc.build_zip(members)
    assert fc.build_zip(members, max_bytes=len(expected)) == expected
    with pytest.raises(ToolError) as error:
        fc.build_zip(members, max_bytes=len(expected) - 1)
    assert (error.value.code, error.value.status) == ("RESULT_TOO_LARGE", 413)
