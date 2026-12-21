"""Per-job resource limits."""
from __future__ import annotations
from dataclasses import dataclass


@dataclass(frozen=True)
class Limits:
    max_file_bytes: int
    max_pages: int
    max_dpi: int = 300
    max_output_bytes: int = 300 * 1024 * 1024
    max_batch_bytes: int = 500 * 1024 * 1024  # total of all files in one multi-file job
