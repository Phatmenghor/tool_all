"""Render a PowerPoint presentation to a ZIP of slide images."""

from __future__ import annotations

import io
from collections.abc import Generator
from contextlib import closing

from pptx import Presentation
from pptx.presentation import Presentation as PptxPresentation

from ..errors import ToolError
from ..options import Opts
from ..runner import Extras, Options, Result, Uploads
from ..validation import Limits
from . import file_common as fc
from . import office_common as oc

MAX_SLIDES = 500            # slides in the whole presentation
MAX_SLIDES_PER_JOB = 100    # slides rendered in one conversion
DEFAULT_DPI, MIN_DPI, MAX_DPI = 110, 50, 200
JPEG_QUALITY = 88
PREVIEW_COUNT = 12
PDF_POINTS_PER_INCH = 72
# output format -> (pymupdf encoder name, content type of each image inside the ZIP)
IMAGE_FORMATS = {"png": ("png", "image/png"), "jpg": ("jpeg", "image/jpeg")}


def _open(data: bytes) -> PptxPresentation:
    """Validate the container, then parse it with python-pptx."""
    oc.check_office(data)
    try:
        prs = Presentation(io.BytesIO(data))
    except Exception:
        raise ToolError(
            "PPTX_INVALID",
            "This PowerPoint file is damaged or uses features that could not be read.",
            422,
        ) from None
    if len(prs.slides) > MAX_SLIDES:
        raise ToolError(
            "TOO_MANY_SLIDES",
            f"This presentation has more than {MAX_SLIDES} slides.",
            413,
        )
    return prs


def _slide_range(o: Opts, total: int, limits: Limits) -> tuple[int, int]:
    """1-based inclusive (first, last) slide numbers, validated against the per-job caps."""
    first = o.int("firstSlide", 1, 1, MAX_SLIDES)
    last = min(o.int("lastSlide", 0, 0, MAX_SLIDES) or total, total)
    assert first is not None
    if first > last:
        raise ToolError(
            "BAD_RANGE",
            f"This presentation has {total} slides; "
            "the first slide must not come after the last.",
            422,
        )
    max_slides = min(MAX_SLIDES_PER_JOB, limits.max_pages)
    if last - first + 1 > max_slides:
        raise ToolError(
            "TOO_MANY_SLIDES",
            f"Convert at most {max_slides} slides at a time. "
            "Use the first / last slide options for the rest.",
            413,
        )
    return first, last


def _slide_name(number: int, fmt: str) -> str:
    """Name an archive member by its original slide number."""
    return f"slide-{number:03d}.{fmt}"


def _render(
    pdf: bytes,
    total: int,
    first: int,
    last: int,
    fmt: str,
    dpi: int,
    limits: Limits,
) -> Generator[fc.Member]:
    """Validate the PDF mapping and render the requested slides one at a time."""
    import pymupdf

    encoder = IMAGE_FORMATS[fmt][0]
    try:
        doc = pymupdf.open(stream=pdf, filetype="pdf")
    except Exception:
        raise ToolError("CONVERSION_FAILED", "The slides could not be drawn.", 422) from None
    scale = dpi / PDF_POINTS_PER_INCH
    try:
        if doc.page_count != total:
            raise ToolError(
                "CONVERSION_FAILED",
                "The converted document does not match the presentation's slide count.",
                422,
            )
        for i in range(first - 1, last):
            page = doc[i]
            if page.rect.width * scale * page.rect.height * scale > limits.max_pixels:
                raise ToolError(
                    "IMAGE_TOO_LARGE",
                    "These slides are too large to draw at this resolution. "
                    "Lower the DPI.",
                    413,
                )
            pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
            if fmt == "jpg":
                blob = pix.tobytes(encoder, jpg_quality=JPEG_QUALITY)
            else:
                blob = pix.tobytes(encoder)
            del pix
            yield fc.Member(_slide_name(i + 1, fmt), blob)
            del blob
    finally:
        doc.close()


def powerpoint_to_images(
    files: Uploads, extra: Extras, options: Options, limits: Limits,
) -> Result:
    """Tool entry point: .pptx in, ZIP of slide-NNN.png|jpg out."""
    o = Opts(options)
    name, data = fc.need_inputs(
        files, 1, 1, [".pptx"], limits, label="PowerPoint presentation",
    )[0]
    prs = _open(data)
    fmt = o.str("format", "png", choices=tuple(IMAGE_FORMATS))
    ceiling = min(MAX_DPI, limits.max_dpi)
    if ceiling < MIN_DPI:
        raise ToolError(
            "VALIDATION_ERROR", f"The DPI limit must allow at least {MIN_DPI} DPI.", 422,
        )
    dpi = o.int("dpi", min(DEFAULT_DPI, ceiling), MIN_DPI, ceiling)
    assert fmt is not None and dpi is not None
    total = len(prs.slides)
    first, last = _slide_range(o, total, limits)
    pdf = oc.run_soffice(oc.strip_external_refs(data))
    with closing(_render(pdf, total, first, last, fmt, dpi, limits)) as members:
        archive = fc.build_zip(members, max_bytes=limits.max_output_bytes)
    meta = {
        "slides": last - first + 1,
        "dpi": dpi,
        "format": fmt,
        "imageContentType": IMAGE_FORMATS[fmt][1],
        "preview": [
            _slide_name(number, fmt)
            for number in range(first, min(last + 1, first + PREVIEW_COUNT))
        ],
    }
    filename = f"{fc.ascii_stem(name, 'document')}-slides.zip"
    return fc.result(archive, filename, "application/zip", meta, limits)
