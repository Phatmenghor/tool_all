"""Environment-driven settings: absolute ceilings the worker never exceeds."""

from __future__ import annotations

import os
from dataclasses import dataclass

MB = 1024 * 1024
MIN_API_KEY_LENGTH = 32


def _int(name: str, default: int) -> int:
    """Read an integer environment variable; fail fast with a clear message on garbage."""
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return default
    try:
        return int(raw)
    except ValueError:
        raise RuntimeError(f"{name} must be an integer") from None


@dataclass(frozen=True)
class Settings:
    """Absolute ceilings. The backend sends tighter per-plan limits with each request; these can never be exceeded."""

    api_key: str
    hard_max_file_bytes: int = 300 * MB
    hard_max_pages: int = 2000
    hard_max_dpi: int = 300
    hard_max_pixels: int = 60_000_000
    timeout_seconds: int = 120
    max_concurrent_jobs: int = 3
    memory_limit_mb: int = 2048  # enforced on Linux via RLIMIT_AS; 0 disables


def load_settings() -> Settings:
    """Build Settings from the environment. The API key is mandatory and must be long enough to be random."""
    key = os.environ.get("WORKER_API_KEY", "")
    if len(key) < MIN_API_KEY_LENGTH:
        raise RuntimeError(f"WORKER_API_KEY must be set to a random value of at least {MIN_API_KEY_LENGTH} characters")
    defaults = Settings(api_key=key)
    return Settings(
        api_key=key,
        hard_max_file_bytes=_int("WORKER_HARD_MAX_FILE_MB", defaults.hard_max_file_bytes // MB) * MB,
        hard_max_pages=_int("WORKER_HARD_MAX_PAGES", defaults.hard_max_pages),
        hard_max_dpi=_int("WORKER_HARD_MAX_DPI", defaults.hard_max_dpi),
        hard_max_pixels=_int("WORKER_HARD_MAX_PIXELS", defaults.hard_max_pixels),
        timeout_seconds=_int("WORKER_TIMEOUT_SECONDS", defaults.timeout_seconds),
        max_concurrent_jobs=max(1, _int("WORKER_MAX_CONCURRENT_JOBS", defaults.max_concurrent_jobs)),
        memory_limit_mb=_int("WORKER_MEMORY_LIMIT_MB", defaults.memory_limit_mb),
    )
