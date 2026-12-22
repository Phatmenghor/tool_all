"""Per-job resource limits: backend-supplied values clamped to the worker's hard ceilings."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from typing import Any

from .config import MB, Settings
from .errors import ToolError


@dataclass(frozen=True)
class Limits:
    max_file_bytes: int
    max_pages: int
    max_dpi: int = 300
    max_output_bytes: int = 300 * MB
    max_batch_bytes: int = 500 * MB  # total of all files in one multi-file job
    max_pixels: int = 40_000_000  # per rendered image


# Defaults used when the backend does not send a value.
DEFAULT_FILE_BYTES = 15 * MB
DEFAULT_PAGES = 50
DEFAULT_DPI = 150
DEFAULT_OUTPUT_BYTES = 100 * MB
DEFAULT_BATCH_BYTES = 500 * MB
DEFAULT_PIXELS = 40_000_000


def _finite_int(value: int | float | str) -> int:
    """Convert an integer input within the finite float range."""
    number = int(value)
    # isfinite also raises OverflowError if the integer cannot fit in a float.
    if not math.isfinite(number):
        raise ValueError("Non-finite number")
    return number


def _finite_float(value: str) -> float:
    """Reject JSON numbers and constants that decode to infinity or NaN."""
    number = float(value)
    if not math.isfinite(number):
        raise ValueError("Non-finite JSON number")
    return number


def parse_json_object(text: str | None) -> dict[str, Any]:
    """Parse an options or limits object containing representable JSON numbers."""
    try:
        value = json.loads(
            text or "{}",
            parse_int=_finite_int,
            parse_float=_finite_float,
            parse_constant=_finite_float,
        )
    except (ValueError, OverflowError, RecursionError):
        raise ToolError(
            "VALIDATION_ERROR", "options and limits must be JSON objects.", 422,
        ) from None
    if not isinstance(value, dict):
        raise ToolError(
            "VALIDATION_ERROR", "options and limits must be JSON objects.", 422,
        )
    return value


def _positive_int(raw: dict[str, Any], key: str, default: int) -> int:
    """A positive integer from the request, or ToolError. Booleans and non-numbers are rejected."""
    value = raw.get(key, default)
    if isinstance(value, bool) or not isinstance(value, (int, float, str)):
        raise ToolError("VALIDATION_ERROR", f"limits.{key} must be a number.", 422)
    try:
        number = _finite_int(value)
    except (TypeError, ValueError, OverflowError):
        raise ToolError("VALIDATION_ERROR", f"limits.{key} must be a number.", 422) from None
    return max(1, number)


def limits_from_request(raw: dict[str, Any], cfg: Settings) -> Limits:
    """Clamp requested limits to the hard ceilings; a client can lower limits but never raise them."""
    return Limits(
        max_file_bytes=min(_positive_int(raw, "maxFileBytes", DEFAULT_FILE_BYTES), cfg.hard_max_file_bytes),
        max_pages=min(_positive_int(raw, "maxPages", DEFAULT_PAGES), cfg.hard_max_pages),
        max_dpi=min(_positive_int(raw, "maxDpi", DEFAULT_DPI), cfg.hard_max_dpi),
        max_output_bytes=min(_positive_int(raw, "maxOutputBytes", DEFAULT_OUTPUT_BYTES), cfg.hard_max_file_bytes),
        max_batch_bytes=_positive_int(raw, "maxBatchBytes", DEFAULT_BATCH_BYTES),
        max_pixels=min(_positive_int(raw, "maxPixels", DEFAULT_PIXELS), cfg.hard_max_pixels),
    )
