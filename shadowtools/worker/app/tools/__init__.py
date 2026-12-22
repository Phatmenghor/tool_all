"""Tool registry: slug -> implementation. Add a tool here and its availability check in one place."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

from ..runner import Extras, Options, Result, Uploads
from ..validation import Limits
from .office import soffice_path
from .office_pptx import powerpoint_to_images


@dataclass(frozen=True)
class Tool:
    fn: Callable[[Uploads, Extras, Options, Limits], Result]
    available: Callable[[], bool]


REGISTRY: dict[str, Tool] = {
    "powerpoint-to-images": Tool(powerpoint_to_images, lambda: soffice_path() is not None),
}


def availability() -> dict[str, bool]:
    """Which registered tools can run on this server right now (LibreOffice present, ...)."""
    return {slug: tool.available() for slug, tool in REGISTRY.items()}
