"""PDF to Word conversion using pdf2docx."""
from __future__ import annotations

import os
import tempfile

from ..errors import ToolError
from ..options import Opts
from ..runner import Result
from ..validation import Limits
from ._common import pdf_in, stem

DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def pdf_to_word(files, extra, options, limits: Limits) -> Result:
    from pdf2docx import Converter
    o = Opts(options)
    doc = pdf_in(files, limits)
    n = doc.page_count
    doc.close()
    start = (o.int("start_page", 1, 1, n) or 1) - 1
    end = o.int("end_page", None, 1, n)
    if end is not None and end - 1 < start:
        raise ToolError("INVALID_PAGES", "The last page is before the first page.")
    with tempfile.TemporaryDirectory(prefix="st_") as tmp:
        src, dst = os.path.join(tmp, "in.pdf"), os.path.join(tmp, "out.docx")
        with open(src, "wb") as fh:
            fh.write(files[0][1])
        cv = Converter(src)
        try:
            cv.convert(dst, start=start, end=end)
        finally:
            cv.close()
        with open(dst, "rb") as fh:
            data = fh.read()
    return Result(data, f"{stem(files[0][0])}.docx", DOCX, {"pages": (end or n) - start})
