"""Render a validated PowerPoint presentation to a ZIP of slide images."""
from __future__ import annotations
import io
from pptx import Presentation
from ..errors import ToolError
from ..options import Opts
from . import file_common as fc
from . import office_common as oc
MAX_SLIDES = 500
MAX_RENDER_PIXELS = 40_000_000
def _one(files, limits):
    return fc.need_inputs(files, 1, 1, [".pptx"], limits, label="PowerPoint presentation")[0]


def _open(data: bytes) -> Presentation:
    oc.check_office(data, "pptx")
    try:
        prs = Presentation(io.BytesIO(data))
    except Exception:
        raise ToolError("PPTX_INVALID", "This PowerPoint file is damaged or uses features that could not be read.", 422) from None
    if len(prs.slides) > MAX_SLIDES:
        raise ToolError("TOO_MANY_SLIDES", f"This presentation has more than {MAX_SLIDES} slides.", 413)
    return prs


def powerpoint_to_images(files, extra, options, limits):
    import pymupdf
    o = Opts(options)
    name, data = _one(files, limits)
    prs = _open(data)
    fmt = o.str("format", "png", choices=("png", "jpg"))
    dpi = o.int("dpi", 110, 50, 200)
    first = o.int("firstSlide", 1, 1, MAX_SLIDES)
    last = o.int("lastSlide", 0, 0, MAX_SLIDES)
    total = len(prs.slides)
    last = min(last or total, total)
    if first > last:
        raise ToolError("BAD_RANGE", f"This presentation has {total} slides; the first slide must not come after the last.", 422)
    if last - first + 1 > 100:
        raise ToolError("TOO_MANY_SLIDES", "Convert at most 100 slides at a time. Use the first / last slide options for the rest.", 413)
    clean = oc.strip_external_refs(data, "pptx")
    pdf = oc.run_soffice(clean, ".pptx", "pdf", limits=limits)
    members, used = [], set()
    try:
        doc = pymupdf.open(stream=pdf, filetype="pdf")
    except Exception:
        raise ToolError("CONVERSION_FAILED", "The slides could not be drawn.", 422) from None
    try:
        for i in range(first - 1, min(last, doc.page_count)):
            page = doc[i]
            w, h = page.rect.width * dpi / 72, page.rect.height * dpi / 72
            if w * h > MAX_RENDER_PIXELS:
                raise ToolError("IMAGE_TOO_LARGE", "These slides are too large to draw at this resolution. Lower the DPI.", 413)
            pix = page.get_pixmap(matrix=pymupdf.Matrix(dpi / 72, dpi / 72), alpha=False)
            blob = pix.tobytes("png") if fmt == "png" else pix.tobytes("jpeg", jpg_quality=88)
            members.append(fc.Member(fc.unique_name(f"slide-{i + 1:03d}.{fmt}", used), blob))
    finally:
        doc.close()
    if not members:
        raise ToolError("CONVERSION_FAILED", "No slides could be drawn.", 422)
    meta = {"slides": len(members), "dpi": dpi, "format": fmt, "preview": [m.name for m in members[:12]]}
    return fc.result(fc.build_zip(members), f"{oc.stem_of(name)}-slides.zip", "application/zip", meta, limits)
