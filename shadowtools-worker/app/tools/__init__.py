from __future__ import annotations

import importlib as _importlib
from dataclasses import dataclass
from typing import Callable

from ._common import multi_file
from . import (
    av_common,
    convert,
    image_common,
    image_convert as icv,
    office,
    office_pptx as opp,
    pages,
    xkit,
)


@dataclass(frozen=True)
class Tool:
    fn: Callable
    needs: str | None = None  # "libreoffice" | "heif" | "ffmpeg"


REGISTRY: dict[str, Tool] = {
    # PDF (5 server tools)
    "pdf-to-word": Tool(multi_file(convert.pdf_to_word, accept=[".pdf"])),
    "word-to-pdf": Tool(multi_file(office.word_to_pdf, accept=[".docx", ".doc"]), "libreoffice"),
    "excel-to-pdf": Tool(multi_file(office.excel_to_pdf, accept=[".xlsx", ".xls"]), "libreoffice"),
    "powerpoint-to-pdf": Tool(multi_file(office.powerpoint_to_pdf, accept=[".pptx", ".ppt"]), "libreoffice"),
    "compress-pdf": Tool(multi_file(pages.compress, accept=[".pdf"])),
    # Image (1 server tool)
    "heic-to-jpg": Tool(icv.heic_to_jpg, "heif"),
    # Document & Office (1 server tool)
    "powerpoint-to-images": Tool(opp.powerpoint_to_images, "libreoffice"),
}

KEEP_SERVER_XK = frozenset({
    # Audio (8 server tools)
    "audio-format-converter",
    "audio-trimmer-cutter",
    "audio-merger-joiner",
    "audio-compressor-size-reducer",
    "audio-volume-normalizer-booster",
    "audio-speed-pitch-changer",
    "audio-ringtone-maker",
    "audio-noise-reduction-highpass-filter",
    # Video (10 server tools)
    "video-format-converter",
    "video-compressor-target-size",
    "video-trimmer-cutter",
    "video-merger-concatenator",
    "video-resizer-aspect-ratio-cropper",
    "video-to-audio-extractor",
    "video-mute-remove-audio",
    "video-to-gif-converter",
    "video-speed-changer",
    "video-rotate-flip-editor",
})

XK_MODULES = ("audio_tools", "video_tools")
for _m in XK_MODULES:
    _importlib.import_module(f"{__name__}.{_m}")

for _slug in sorted(list(xkit.TOOLS)):
    if _slug not in KEEP_SERVER_XK:
        del xkit.TOOLS[_slug]
        continue
    _meta = xkit.TOOLS[_slug]
    REGISTRY[_slug] = Tool(xkit.calc_common.to_422(_meta["run"]) if hasattr(xkit, "calc_common") else xkit.cc.to_422(_meta["run"]), "ffmpeg")

NO_FILE_TOOLS: frozenset[str] = frozenset()


def availability() -> dict[str, bool]:
    soffice = office.soffice_path() is not None
    out: dict[str, bool] = {}
    for slug, t in REGISTRY.items():
        if t.needs == "libreoffice":
            out[slug] = soffice
        elif t.needs == "heif":
            out[slug] = image_common.HEIF_OK
        elif t.needs == "ffmpeg":
            out[slug] = av_common.available()
        else:
            out[slug] = True
    return out
