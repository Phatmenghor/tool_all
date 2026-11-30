from __future__ import annotations

import io
import os
import zipfile

from ..errors import ToolError
from ..runner import Result
from ..validation import Limits, check_upload, open_pdf

PDF_MIME = "application/pdf"


def stem(name: str) -> str:
    base = os.path.splitext(os.path.basename(name or "file"))[0]
    safe = "".join(c if c.isalnum() or c in "-_ ." else "_" for c in base).strip(" ._") or "file"
    return safe[:80]


def need_files(files, n_min: int, n_max: int, accept: list[str], limits: Limits):
    if not (n_min <= len(files) <= n_max):
        raise ToolError("WRONG_FILE_COUNT", f"Upload {n_min} file(s)." if n_min == n_max else f"Upload between {n_min} and {n_max} files.")
    total = 0
    for name, data in files:
        check_upload(name, data, accept, limits)
        total += len(data)
    if total > limits.max_file_bytes * max(1, n_max):
        raise ToolError("FILE_TOO_LARGE", "The files are too large.", 413)
    return files


def pdf_in(files, limits: Limits, password: str | None = None):
    need_files(files, 1, 1, [".pdf"], limits)
    return open_pdf(files[0][1], limits, password)


def save_pdf(doc, *, garbage: int = 3) -> bytes:
    return doc.tobytes(garbage=garbage, deflate=True)


def pdf_result(data: bytes, filename: str, limits: Limits, meta: dict | None = None) -> Result:
    if len(data) > limits.max_output_bytes:
        raise ToolError("RESULT_TOO_LARGE", "The result is larger than allowed.", 413)
    return Result(data, filename, PDF_MIME, meta or {})


def zip_result(entries: list[tuple[str, bytes]], filename: str, limits: Limits) -> Result:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for n, d in entries:
            z.writestr(n, d)
    data = buf.getvalue()
    if len(data) > limits.max_output_bytes:
        raise ToolError("RESULT_TOO_LARGE", "The result is larger than allowed.", 413)
    return Result(data, filename, "application/zip", {"files": len(entries)})
