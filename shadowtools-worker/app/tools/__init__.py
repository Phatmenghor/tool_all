from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

from . import convert, edit, html_text, info, office, pages, security, stamp


@dataclass(frozen=True)
class Tool:
    fn: Callable
    needs: str | None = None  # external binary required, e.g. "libreoffice"


REGISTRY: dict[str, Tool] = {
    "pdf-to-word": Tool(convert.pdf_to_word),
    "word-to-pdf": Tool(office.word_to_pdf, "libreoffice"),
    "pdf-to-excel": Tool(convert.pdf_to_excel),
    "excel-to-pdf": Tool(office.excel_to_pdf, "libreoffice"),
    "pdf-to-powerpoint": Tool(convert.pdf_to_powerpoint),
    "powerpoint-to-pdf": Tool(office.powerpoint_to_pdf, "libreoffice"),
    "pdf-to-jpg": Tool(convert.pdf_to_jpg),
    "jpg-to-pdf": Tool(convert.jpg_to_pdf),
    "merge-pdf": Tool(pages.merge),
    "split-pdf": Tool(pages.split),
    "compress-pdf": Tool(pages.compress),
    "rotate-pdf": Tool(pages.rotate),
    "unlock-pdf": Tool(security.unlock),
    "protect-pdf": Tool(security.protect),
    "edit-pdf": Tool(edit.edit),
    "sign-pdf": Tool(stamp.sign),
    "watermark-pdf": Tool(stamp.watermark),
    "add-page-numbers": Tool(stamp.page_numbers),
    "extract-pdf-pages": Tool(pages.extract),
    "delete-pdf-pages": Tool(pages.delete),
    "rearrange-pdf-pages": Tool(pages.rearrange),
    "html-to-pdf": Tool(html_text.html_to_pdf),
    "text-to-pdf": Tool(html_text.text_to_pdf),
    "pdf-metadata-viewer": Tool(info.metadata),
    "pdf-comparison": Tool(info.compare),
    "pdf-to-png": Tool(convert.pdf_to_png),
    "png-to-pdf": Tool(convert.png_to_pdf),
    "extract-pdf-text": Tool(info.extract_text),
    "remove-pdf-metadata": Tool(info.remove_metadata),
    "reverse-pdf-pages": Tool(pages.reverse),
    "convert-pdf-to-grayscale": Tool(pages.grayscale),
}

#: tools that take no uploaded file (content comes from options)
NO_FILE_TOOLS = {"html-to-pdf", "text-to-pdf"}


def availability() -> dict[str, bool]:
    soffice = office.soffice_path() is not None
    return {slug: (t.needs != "libreoffice" or soffice) for slug, t in REGISTRY.items()}
