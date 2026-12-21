import os
from dataclasses import dataclass


def _int(name: str, default: int) -> int:
    return int(os.environ.get(name, default))


@dataclass(frozen=True)
class Settings:
    """Absolute ceilings. The backend sends tighter per-plan limits with each request; these can never be exceeded."""
    api_key: str
    hard_max_file_bytes: int = _int("WORKER_HARD_MAX_FILE_MB", 300) * 1024 * 1024
    hard_max_pages: int = _int("WORKER_HARD_MAX_PAGES", 2000)
    hard_max_dpi: int = _int("WORKER_HARD_MAX_DPI", 300)
    hard_max_pixels: int = _int("WORKER_HARD_MAX_PIXELS", 60_000_000)
    timeout_seconds: int = _int("WORKER_TIMEOUT_SECONDS", 120)
    max_concurrent_jobs: int = _int("WORKER_MAX_CONCURRENT_JOBS", 3)
    memory_limit_mb: int = _int("WORKER_MEMORY_LIMIT_MB", 2048)  # enforced on Linux via RLIMIT_AS


def load_settings() -> Settings:
    key = os.environ.get("WORKER_API_KEY", "")
    if len(key) < 32:
        raise RuntimeError("WORKER_API_KEY must be set to a random value of at least 32 characters")
    return Settings(api_key=key)
