"""AI service facade: enforces consent, input caps, daily cost limits, and tracks token usage."""
from __future__ import annotations

import threading

from ..errors import ToolError
from .config import AIConfig, load_ai_config
from .contracts import AICostSummary, AIRequest, AIResponse
from .providers import BaseAIProvider, DisabledAIProvider, OllamaLocalProvider, OpenAICompatibleProvider


class AIUsageTracker:
    """Thread-safe in-memory usage and cost monitor for worker AI calls."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._summary = AICostSummary()

    def record(self, task: str, resp: AIResponse) -> None:
        with self._lock:
            self._summary.requests += 1
            self._summary.prompt_tokens += resp.usage.prompt_tokens
            self._summary.completion_tokens += resp.usage.completion_tokens
            self._summary.total_tokens += resp.usage.total_tokens
            self._summary.total_cost_usd = round(self._summary.total_cost_usd + resp.usage.estimated_cost_usd, 6)
            self._summary.by_task[task] = self._summary.by_task.get(task, 0) + 1

    def snapshot(self) -> AICostSummary:
        with self._lock:
            return AICostSummary(
                requests=self._summary.requests,
                prompt_tokens=self._summary.prompt_tokens,
                completion_tokens=self._summary.completion_tokens,
                total_tokens=self._summary.total_tokens,
                total_cost_usd=self._summary.total_cost_usd,
                by_task=dict(self._summary.by_task),
            )


def select_provider(cfg: AIConfig) -> BaseAIProvider:
    if cfg.provider == "ollama":
        return OllamaLocalProvider()
    if cfg.provider == "openai_compatible":
        return OpenAICompatibleProvider()
    return DisabledAIProvider()


class AIService:
    """Entry point for future AI tools. Enforces privacy consent before any external document transfer."""

    def __init__(self, cfg: AIConfig | None = None, provider: BaseAIProvider | None = None,
                 tracker: AIUsageTracker | None = None):
        self.cfg = cfg or load_ai_config()
        self.provider = provider or select_provider(self.cfg)
        self.tracker = tracker or AIUsageTracker()

    def execute(self, req: AIRequest) -> AIResponse:
        if not req.prompt.strip():
            raise ToolError("VALIDATION_ERROR", "AI prompt cannot be empty.", 422)
        if len(req.prompt) > self.cfg.max_input_chars:
            raise ToolError("INPUT_TOO_LARGE", f"Input exceeds the {self.cfg.max_input_chars} character limit.", 422)
        if req.contains_user_document:
            if not req.user_consent_confirmed:
                raise ToolError("AI_CONSENT_REQUIRED", "Explicit user consent is required before AI document processing.", 403)
            if self.cfg.is_external() and not req.allow_external_processing:
                raise ToolError(
                    "EXTERNAL_AI_CONSENT_REQUIRED",
                    "Sending private documents to an external AI provider requires explicit permission.",
                    403,
                )
        snap = self.tracker.snapshot()
        if self.cfg.daily_cost_limit_usd > 0 and snap.total_cost_usd >= self.cfg.daily_cost_limit_usd:
            raise ToolError("AI_BUDGET_EXCEEDED", "AI daily cost budget reached. Please try again later.", 503)
        resp = self.provider.complete(req, self.cfg)
        self.tracker.record(req.task, resp)
        return resp
