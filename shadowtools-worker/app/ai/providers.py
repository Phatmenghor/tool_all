"""Provider-independent AI adapters with bounded timeouts, retries, and sanitized error handling."""
from __future__ import annotations

import time
from abc import ABC, abstractmethod

import httpx

from ..errors import ToolError
from .config import AIConfig
from .contracts import AIRequest, AIResponse, AIUsageMetrics

TRANSIENT_STATUSES = {429, 500, 502, 503, 504}


class BaseAIProvider(ABC):
    name: str

    @abstractmethod
    def complete(self, req: AIRequest, cfg: AIConfig) -> AIResponse:
        """Execute a completion request or raise ToolError on failure."""


class DisabledAIProvider(BaseAIProvider):
    name = "disabled"

    def complete(self, req: AIRequest, cfg: AIConfig) -> AIResponse:
        raise ToolError("AI_DISABLED", "AI features are not enabled on this server.", 503)


def _estimate_cost(prompt_tokens: int, completion_tokens: int, cfg: AIConfig) -> float:
    return round(
        (prompt_tokens / 1000.0) * cfg.cost_per_1k_input_usd
        + (completion_tokens / 1000.0) * cfg.cost_per_1k_output_usd,
        6,
    )


class OllamaLocalProvider(BaseAIProvider):
    """Self-hosted Ollama inference adapter (no user data leaves private infrastructure)."""
    name = "ollama"

    def __init__(self, transport: httpx.BaseTransport | None = None):
        self._transport = transport

    def complete(self, req: AIRequest, cfg: AIConfig) -> AIResponse:
        model = req.model or cfg.model
        if not cfg.base_url or not model:
            raise ToolError("AI_NOT_CONFIGURED", "Local AI provider is not configured.", 503)
        payload = {
            "model": model,
            "prompt": f"{req.system_prompt}\n\n{req.prompt}".strip() if req.system_prompt else req.prompt,
            "stream": False,
            "options": {"temperature": req.temperature, "num_predict": req.max_tokens or cfg.max_output_tokens},
        }
        return _post_with_retries(
            url=f"{cfg.base_url}/api/generate",
            headers={"Content-Type": "application/json"},
            payload=payload,
            cfg=cfg,
            transport=self._transport,
            parse=lambda data, ms: AIResponse(
                content=str(data.get("response", "")),
                provider=self.name,
                model=model,
                usage=AIUsageMetrics(
                    prompt_tokens=int(data.get("prompt_eval_count", 0)),
                    completion_tokens=int(data.get("eval_count", 0)),
                    total_tokens=int(data.get("prompt_eval_count", 0)) + int(data.get("eval_count", 0)),
                    estimated_cost_usd=0.0,
                ),
                latency_ms=ms,
            ),
        )


class OpenAICompatibleProvider(BaseAIProvider):
    """External OpenAI-compatible HTTP chat completions adapter."""
    name = "openai_compatible"

    def __init__(self, transport: httpx.BaseTransport | None = None):
        self._transport = transport

    def complete(self, req: AIRequest, cfg: AIConfig) -> AIResponse:
        model = req.model or cfg.model
        if not cfg.base_url or not cfg.api_key or not model:
            raise ToolError("AI_NOT_CONFIGURED", "External AI provider credentials are not configured.", 503)
        messages = []
        if req.system_prompt:
            messages.append({"role": "system", "content": req.system_prompt})
        messages.append({"role": "user", "content": req.prompt})
        payload = {
            "model": model,
            "messages": messages,
            "max_tokens": min(req.max_tokens or cfg.max_output_tokens, cfg.max_output_tokens),
            "temperature": req.temperature,
        }

        def parse(data: dict, ms: int) -> AIResponse:
            choices = data.get("choices") or []
            content = str((choices[0].get("message") or {}).get("content", "")) if choices else ""
            u = data.get("usage") or {}
            pt = int(u.get("prompt_tokens", 0))
            ct = int(u.get("completion_tokens", 0))
            tt = int(u.get("total_tokens", pt + ct))
            return AIResponse(
                content=content,
                provider=self.name,
                model=model,
                usage=AIUsageMetrics(pt, ct, tt, _estimate_cost(pt, ct, cfg)),
                latency_ms=ms,
            )

        return _post_with_retries(
            url=f"{cfg.base_url}/v1/chat/completions",
            headers={"Authorization": f"Bearer {cfg.api_key}", "Content-Type": "application/json"},
            payload=payload,
            cfg=cfg,
            transport=self._transport,
            parse=parse,
        )


def _post_with_retries(url: str, headers: dict[str, str], payload: dict, cfg: AIConfig,
                       transport: httpx.BaseTransport | None, parse) -> AIResponse:
    last_code, last_msg, last_status = "AI_PROVIDER_ERROR", "AI provider request failed.", 502
    for attempt in range(cfg.max_retries + 1):
        started = time.monotonic()
        try:
            with httpx.Client(timeout=cfg.timeout_seconds, transport=transport) as client:
                resp = client.post(url, headers=headers, json=payload)
            ms = int((time.monotonic() - started) * 1000)
            if resp.status_code == 200:
                return parse(resp.json(), ms)
            if resp.status_code in TRANSIENT_STATUSES and attempt < cfg.max_retries:
                continue
            if resp.status_code == 429:
                raise ToolError("AI_RATE_LIMITED", "AI service is busy. Please try again shortly.", 429)
            raise ToolError("AI_PROVIDER_UNAVAILABLE", "AI service returned an unexpected response.", 503)
        except httpx.TimeoutException:
            last_code, last_msg, last_status = "AI_TIMEOUT", "AI request timed out.", 504
            if attempt >= cfg.max_retries:
                raise ToolError(last_code, last_msg, last_status) from None
        except httpx.HTTPError:
            last_code, last_msg, last_status = "AI_PROVIDER_UNAVAILABLE", "AI service is currently unreachable.", 503
            if attempt >= cfg.max_retries:
                raise ToolError(last_code, last_msg, last_status) from None
    raise ToolError(last_code, last_msg, last_status)
