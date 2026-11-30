"""Typed request, response, usage, and privacy-consent contracts for AI workloads."""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class AIRequest:
    task: str
    prompt: str
    system_prompt: str = ""
    model: str | None = None
    max_tokens: int | None = None
    temperature: float = 0.2
    contains_user_document: bool = False
    user_consent_confirmed: bool = False
    allow_external_processing: bool = False
    user_id: str | None = None


@dataclass(frozen=True)
class AIUsageMetrics:
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    estimated_cost_usd: float


@dataclass(frozen=True)
class AIResponse:
    content: str
    provider: str
    model: str
    usage: AIUsageMetrics
    latency_ms: int


@dataclass
class AICostSummary:
    requests: int = 0
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0
    total_cost_usd: float = 0.0
    by_task: dict[str, int] = field(default_factory=dict)
