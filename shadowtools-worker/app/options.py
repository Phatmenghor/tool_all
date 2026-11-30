"""Typed access to user-supplied options with defaults and range checks (values arrive as JSON, so they may be any type)."""
from __future__ import annotations

from typing import Any

from .errors import ToolError


class Opts:
    def __init__(self, raw: dict[str, Any] | None):
        self.raw = raw or {}

    def str(self, name: str, default: str | None = None, required: bool = False, choices: tuple[str, ...] | None = None, max_len: int = 200_000) -> str | None:
        v = self.raw.get(name)
        if v is None or (isinstance(v, str) and v == ""):
            if required:
                raise ToolError("MISSING_OPTION", f"'{name}' is required.")
            return default
        v = str(v)
        if len(v) > max_len:
            raise ToolError("INVALID_OPTION", f"'{name}' is too long.")
        if choices and v not in choices:
            raise ToolError("INVALID_OPTION", f"'{name}' must be one of: {', '.join(choices)}.")
        return v

    def num(self, name: str, default: float | None = None, lo: float | None = None, hi: float | None = None, required: bool = False) -> float | None:
        v = self.raw.get(name)
        if v is None or v == "":
            if required:
                raise ToolError("MISSING_OPTION", f"'{name}' is required.")
            return default
        try:
            n = float(v)
        except (TypeError, ValueError):
            raise ToolError("INVALID_OPTION", f"'{name}' must be a number.") from None
        if (lo is not None and n < lo) or (hi is not None and n > hi):
            raise ToolError("INVALID_OPTION", f"'{name}' must be between {lo} and {hi}.")
        return n

    def int(self, name: str, default: int | None = None, lo: int | None = None, hi: int | None = None, required: bool = False) -> int | None:
        n = self.num(name, default, lo, hi, required)
        return None if n is None else int(n)

    def bool(self, name: str, default: bool = False) -> bool:
        v = self.raw.get(name, default)
        if isinstance(v, str):
            return v.lower() in ("1", "true", "yes", "on")
        return bool(v)

    def color(self, name: str, default: str = "#000000") -> tuple[float, float, float]:
        v = (self.str(name, default) or default).lstrip("#")
        if len(v) != 6:
            raise ToolError("INVALID_OPTION", f"'{name}' must be a hex colour like #336699.")
        try:
            return tuple(int(v[i:i + 2], 16) / 255 for i in (0, 2, 4))  # type: ignore[return-value]
        except ValueError:
            raise ToolError("INVALID_OPTION", f"'{name}' must be a hex colour like #336699.") from None
