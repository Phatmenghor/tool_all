from dataclasses import dataclass
from typing import Callable

from .office import soffice_path
from .office_pptx import powerpoint_to_images


@dataclass(frozen=True)
class Tool:
    fn: Callable


REGISTRY = {"powerpoint-to-images": Tool(powerpoint_to_images)}


def availability() -> dict[str, bool]:
    return {"powerpoint-to-images": soffice_path() is not None}
