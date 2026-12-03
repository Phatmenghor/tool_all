"""Word / Excel / PowerPoint -> PDF through headless LibreOffice. If LibreOffice is not installed the tool reports
CONVERTER_UNAVAILABLE (HTTP 503) instead of pretending: it is never silently faked."""
from __future__ import annotations

import os
import shutil
import subprocess
import tempfile

from ..errors import ToolError
from ..runner import Result
from ..validation import Limits, open_pdf
from ._common import need_files, stem


def soffice_path() -> str | None:
    found = shutil.which("soffice") or shutil.which("libreoffice")
    if found:
        return found
    mac_app = "/Applications/LibreOffice.app/Contents/MacOS/soffice"
    return mac_app if os.path.isfile(mac_app) and os.access(mac_app, os.X_OK) else None


def _convert(files, limits: Limits, accept: list[str]) -> Result:
    exe = soffice_path()
    if not exe:
        raise ToolError("CONVERTER_UNAVAILABLE", "This conversion is temporarily unavailable on this server.", 503)
    need_files(files, 1, 1, accept, limits)
    name, data = files[0]
    ext = os.path.splitext(name)[1].lower()
    with tempfile.TemporaryDirectory(prefix="st_office_") as tmp:
        src = os.path.join(tmp, f"input{ext}")
        with open(src, "wb") as fh:
            fh.write(data)
        profile = os.path.join(tmp, "profile")
        cmd = [exe, f"-env:UserInstallation=file://{profile}", "--headless", "--norestore", "--nolockcheck", "--convert-to", "pdf", "--outdir", tmp, src]
        try:
            subprocess.run(cmd, cwd=tmp, timeout=100, check=True, capture_output=True, env={"HOME": tmp, "PATH": os.environ.get("PATH", "")})
        except subprocess.TimeoutExpired:
            raise ToolError("TIMEOUT", "The conversion took too long and was stopped.", 504) from None
        except subprocess.CalledProcessError:
            raise ToolError("CONVERSION_FAILED", "The document could not be converted. It may be damaged or password protected.", 422) from None
        out = os.path.join(tmp, "input.pdf")
        if not os.path.exists(out):
            raise ToolError("CONVERSION_FAILED", "The document could not be converted.", 422)
        with open(out, "rb") as fh:
            result = fh.read()
    open_pdf(result, limits).close()
    return Result(result, f"{stem(name)}.pdf", "application/pdf", {})


def word_to_pdf(files, extra, options, limits): return _convert(files, limits, [".docx", ".doc"])
def excel_to_pdf(files, extra, options, limits): return _convert(files, limits, [".xlsx", ".xls"])
def powerpoint_to_pdf(files, extra, options, limits): return _convert(files, limits, [".pptx", ".ppt"])
def odt_to_pdf(files, extra, options, limits): return _convert(files, limits, [".odt"])
def ods_to_pdf(files, extra, options, limits): return _convert(files, limits, [".ods"])
def odp_to_pdf(files, extra, options, limits): return _convert(files, limits, [".odp"])
def rtf_to_pdf(files, extra, options, limits): return _convert(files, limits, [".rtf"])
