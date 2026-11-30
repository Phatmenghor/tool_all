"""Centralized AI configuration loaded strictly from environment variables (never hardcoded keys)."""
from __future__ import annotations

import os
from dataclasses import dataclass


def _int(name: str, default: int) -> int:
    return int(os.environ.get(name, default))


def _float(name: str, default: float) -> float:
    return float(os.environ.get(name, default))


@dataclass(frozen=True)
class AIConfig:
    provider: str = "disabled"          # disabled | ollama | openai_compatible
    model: str = ""
    base_url: str = ""
    api_key: str = ""                   # loaded strictly from env; never serialized in logs or errors
    timeout_seconds: float = 30.0
    max_retries: int = 2
    max_input_chars: int = 32_000
    max_output_tokens: int = 1_500
    daily_cost_limit_usd: float = 25.0
    cost_per_1k_input_usd: float = 0.0
    cost_per_1k_output_usd: float = 0.0

    def is_external(self) -> bool:
        return self.provider == "openai_compatible"


def load_ai_config() -> AIConfig:
    provider = os.environ.get("AI_PROVIDER", "disabled").strip().lower()
    if provider not in {"disabled", "ollama", "openai_compatible"}:
        provider = "disabled"
    return AIConfig(
        provider=provider,
        model=os.environ.get("AI_MODEL", "").strip(),
        base_url=os.environ.get("AI_BASE_URL", "").strip().rstrip("/"),
        api_key=os.environ.get("AI_API_KEY", "").strip(),
        timeout_seconds=_float("AI_TIMEOUT_SECONDS", 30.0),
        max_retries=max(0, min(_int("AI_MAX_RETRIES", 2), 5)),
        max_input_chars=max(500, _int("AI_MAX_INPUT_CHARS", 32_000)),
        max_output_tokens=max(64, _int("AI_MAX_OUTPUT_TOKENS", 1_500)),
        daily_cost_limit_usd=max(0.0, _float("AI_DAILY_COST_LIMIT_USD", 25.0)),
        cost_per_1k_input_usd=max(0.0, _float("AI_COST_PER_1K_INPUT_USD", 0.0)),
        cost_per_1k_output_usd=max(0.0, _float("AI_COST_PER_1K_OUTPUT_USD", 0.0)),
    )
