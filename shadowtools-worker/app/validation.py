"""Input hygiene: every upload is untrusted. Extension AND magic bytes must agree; PDFs are opened defensively."""
from __future__ import annotations

import os
from dataclasses import dataclass

import pymupdf

from .errors import ToolError


@dataclass(frozen=True)
class Limits:
    max_file_bytes: int
    max_pages: int
    max_dpi: int = 300
    max_output_bytes: int = 300 * 1024 * 1024
    max_batch_bytes: int = 500 * 1024 * 1024  # total of all files in one multi-file job


def sniff(data: bytes) -> str | None:
    head = data[:2048]
    if b"%PDF-" in head[:1024]:
        return "pdf"
    if head.startswith(b"PK\x03\x04"):
        return "zip"  # docx / xlsx / pptx / odt / ods / odp / epub
    if head.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
        return "ole"  # legacy doc / xls / ppt
    if head.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "webp"
    if head[:4] in (b"II*\x00", b"MM\x00*"):
        return "tiff"
    if head[:4] == b"\x00\x00\x01\x00" and len(head) >= 22:
        return "ico"
    if head[:2] == b"BM":
        return "bmp"
    if head[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    if len(head) >= 12 and head[4:8] == b"ftyp" and head[8:12] in (b"heic", b"heix", b"hevc", b"hevx", b"mif1", b"msf1"):
        return "heic"
    if head.lstrip().startswith((b"{\\rtf", b"{\\RTF")):
        return "rtf"
    stripped = head.lstrip()
    if b"<svg" in stripped[:512].lower():
        return "svg"
    if b"<html" in stripped[:512].lower() or b"<!doctype html" in stripped[:512].lower():
        return "html"
    if b"\x00" not in head:
        return "text"
    return None


EXT_KIND = {
    ".pdf": {"pdf"},
    ".docx": {"zip"}, ".xlsx": {"zip"}, ".pptx": {"zip"},
    ".odt": {"zip"}, ".ods": {"zip"}, ".odp": {"zip"}, ".epub": {"zip"},
    ".doc": {"ole"}, ".xls": {"ole"}, ".ppt": {"ole"},
    ".jpg": {"jpeg"}, ".jpeg": {"jpeg"},
    ".png": {"png"},
    ".webp": {"webp"},
    ".tiff": {"tiff"}, ".tif": {"tiff"},
    ".bmp": {"bmp"},
    ".ico": {"ico"},
    ".gif": {"gif"},
    ".heic": {"heic"}, ".heif": {"heic"},
    ".rtf": {"rtf"},
    ".svg": {"svg", "text"},
    ".html": {"html", "text"}, ".htm": {"html", "text"},
    ".txt": {"text"}, ".csv": {"text"}, ".md": {"text"}, ".markdown": {"text"},
}


def check_upload(name: str, data: bytes, accept: list[str], limits: Limits) -> None:
    ext = os.path.splitext(name or "")[1].lower()
    if ext not in accept:
        raise ToolError("UNSUPPORTED_TYPE", f"Unsupported file type '{ext or 'unknown'}'. Accepted: {', '.join(accept)}.", 415)
    if not data:
        raise ToolError("EMPTY_FILE", "The uploaded file is empty.")
    if len(data) > limits.max_file_bytes:
        raise ToolError("FILE_TOO_LARGE", f"File is larger than the {limits.max_file_bytes // (1024 * 1024)} MB limit.", 413)
    kind = sniff(data)
    if kind not in EXT_KIND.get(ext, set()):
        raise ToolError("CONTENT_MISMATCH", "The file content does not match its extension.", 415)


def open_pdf(data: bytes, limits: Limits, password: str | None = None, allow_encrypted: bool = False) -> pymupdf.Document:
    """Open defensively: malformed -> PDF_INVALID, encrypted -> PDF_ENCRYPTED, too many pages -> TOO_MANY_PAGES."""
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception:
        raise ToolError("PDF_INVALID", "This file is not a valid PDF or is damaged.") from None
    if doc.needs_pass:
        if password is not None and doc.authenticate(password):
            pass
        elif allow_encrypted:
            return doc
        else:
            doc.close()
            raise ToolError("PDF_ENCRYPTED", "This PDF is password protected. Unlock it first with the Unlock PDF tool.")
    if doc.page_count == 0:
        doc.close()
        raise ToolError("PDF_INVALID", "This PDF has no pages.")
    if doc.page_count > limits.max_pages:
        n = doc.page_count
        doc.close()
        raise ToolError("TOO_MANY_PAGES", f"This PDF has {n} pages; your plan allows up to {limits.max_pages}.", 413)
    return doc
