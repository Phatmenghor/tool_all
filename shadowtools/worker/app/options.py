"""Read and validate typed conversion options from JSON."""

from __future__ import annotations

from typing import Any

from .errors import ToolError

MAX_STRING_LENGTH = 200_000


def _missing(name: str) -> ToolError:
    return ToolError("MISSING_OPTION", f"'{name}' is required.")


class Opts:
    """Read-only view over the `options` JSON object."""

    def __init__(self, raw: dict[str, Any] | None) -> None:
        self.raw = raw or {}

    def str(
        self,
        name: str,
        default: str | None = None,
        required: bool = False,
        choices: tuple[str, ...] | None = None,
        max_len: int = MAX_STRING_LENGTH,
    ) -> str | None:
        """A string option, optionally restricted to `choices`."""
        value = self.raw.get(name)
        if value is None or value == "":
            if required:
                raise _missing(name)
            return default
        value = str(value)
        if len(value) > max_len:
            raise ToolError("INVALID_OPTION", f"'{name}' is too long.")
        if choices and value not in choices:
            raise ToolError("INVALID_OPTION", f"'{name}' must be one of: {', '.join(choices)}.")
        return value

    def num(
        self,
        name: str,
        default: float | None = None,
        lo: float | None = None,
        hi: float | None = None,
        required: bool = False,
    ) -> float | None:
        """A finite number option within [lo, hi]."""
        value = self.raw.get(name)
        if value is None or value == "":
            if required:
                raise _missing(name)
            return default
        try:
            number = float(value)
        except (TypeError, ValueError):
            raise ToolError("INVALID_OPTION", f"'{name}' must be a number.") from None
        if number != number or number in (float("inf"), float("-inf")):
            raise ToolError("INVALID_OPTION", f"'{name}' must be a number.")
        if (lo is not None and number < lo) or (hi is not None and number > hi):
            raise ToolError("INVALID_OPTION", f"'{name}' must be between {lo} and {hi}.")
        return number

    def int(
        self,
        name: str,
        default: int | None = None,
        lo: int | None = None,
        hi: int | None = None,
        required: bool = False,
    ) -> int | None:
        """An integer option (a fractional input is truncated)."""
        number = self.num(name, default, lo, hi, required)
        return None if number is None else int(number)
