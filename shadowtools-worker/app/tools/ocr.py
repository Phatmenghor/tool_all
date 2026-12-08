"""OCR engine powered by OCRmyPDF and Tesseract."""
from __future__ import annotations

import os
import subprocess
import sys
import tempfile

from ..errors import ToolError
from ..options import Opts
from ..runner import Result
from ..validation import Limits
from ._common import pdf_in, pdf_result, stem


def tesseract_available() -> bool:
    """OCRmyPDF is a Python package, but it drives the Tesseract binary; without it every run fails."""
    import shutil
    try:
        import ocrmypdf  # noqa: F401
    except Exception:
        return False
    return shutil.which("tesseract") is not None


def ocr_pdf(files, extra, options, limits: Limits) -> Result:
    o = Opts(options)
    lang = o.str("lang", "eng", max_len=20)
    doc = pdf_in(files, limits)
    doc.close()
    if not tesseract_available():
        raise ToolError("OCR_UNAVAILABLE", "ocrmypdf / Tesseract is not installed on this server.", 503)
    with tempfile.TemporaryDirectory(prefix="st_ocr_") as tmp:
        src, dst = os.path.join(tmp, "in.pdf"), os.path.join(tmp, "ocr.pdf")
        with open(src, "wb") as fh:
            fh.write(files[0][1])
        cmd = [sys.executable, "-m", "ocrmypdf", "--force-ocr", "-l", lang, "--optimize", "1", src, dst]
        try:
            subprocess.run(cmd, check=True, capture_output=True, timeout=110)
        except FileNotFoundError:
            raise ToolError("OCR_UNAVAILABLE", "ocrmypdf / Tesseract is not installed on this server.", 503) from None
        except subprocess.CalledProcessError:
            raise ToolError("OCR_FAILED", "Could not run OCR on this PDF.", 422) from None
        with open(dst, "rb") as fh:
            out = fh.read()
    return pdf_result(out, f"{stem(files[0][0])}_ocr.pdf", limits, {"lang": lang})


