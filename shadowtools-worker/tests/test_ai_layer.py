from __future__ import annotations

import json
import httpx
import pytest

from app.ai import (
    AIConfig,
    AIRequest,
    AIService,
    DisabledAIProvider,
    OllamaLocalProvider,
    OpenAICompatibleProvider,
    load_ai_config,
)
from app.errors import ToolError


def test_ai_config_defaults_to_disabled_without_secrets(monkeypatch):
    for k in ("AI_PROVIDER", "AI_API_KEY", "AI_BASE_URL", "AI_MODEL"):
        monkeypatch.delenv(k, raising=False)
    cfg = load_ai_config()
    assert cfg.provider == "disabled"
    assert cfg.api_key == ""
    with pytest.raises(ToolError) as ex:
        AIService(cfg=cfg, provider=DisabledAIProvider()).execute(AIRequest(task="summarize", prompt="hello"))
    assert ex.value.code == "AI_DISABLED" and ex.value.status == 503


def test_private_document_requires_explicit_consent_and_external_permission():
    cfg = AIConfig(provider="openai_compatible", model="gpt-4o-mini", base_url="https://api.example.test", api_key="sk-test")
    svc = AIService(cfg=cfg)
    with pytest.raises(ToolError) as ex1:
        svc.execute(AIRequest(task="pdf_qa", prompt="Summarize", contains_user_document=True, user_consent_confirmed=False))
    assert ex1.value.code == "AI_CONSENT_REQUIRED" and ex1.value.status == 403

    with pytest.raises(ToolError) as ex2:
        svc.execute(AIRequest(task="pdf_qa", prompt="Summarize", contains_user_document=True,
                              user_consent_confirmed=True, allow_external_processing=False))
    assert ex2.value.code == "EXTERNAL_AI_CONSENT_REQUIRED" and ex2.value.status == 403


def test_openai_compatible_retries_tracks_tokens_and_enforces_cost_budget():
    attempts = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        attempts["n"] += 1
        assert request.headers["Authorization"] == "Bearer sk-secret-123"
        if attempts["n"] == 1:
            return httpx.Response(503, json={"error": "temporary"})
        return httpx.Response(200, json={
            "choices": [{"message": {"content": "Concise summary"}}],
            "usage": {"prompt_tokens": 500, "completion_tokens": 200, "total_tokens": 700},
        })

    cfg = AIConfig(
        provider="openai_compatible", model="test-model", base_url="https://ai.example.test",
        api_key="sk-secret-123", max_retries=1, daily_cost_limit_usd=0.001,
        cost_per_1k_input_usd=0.002, cost_per_1k_output_usd=0.004,
    )
    svc = AIService(cfg=cfg, provider=OpenAICompatibleProvider(transport=httpx.MockTransport(handler)))
    res = svc.execute(AIRequest(
        task="ai-pdf-summarizer", prompt="Document text", contains_user_document=True,
        user_consent_confirmed=True, allow_external_processing=True,
    ))
    assert attempts["n"] == 2
    assert res.content == "Concise summary"
    assert res.usage.total_tokens == 700
    assert res.usage.estimated_cost_usd == 0.0018
    snap = svc.tracker.snapshot()
    assert snap.requests == 1 and snap.total_tokens == 700 and snap.by_task["ai-pdf-summarizer"] == 1

    with pytest.raises(ToolError) as budget_ex:
        svc.execute(AIRequest(task="ai-pdf-summarizer", prompt="Second request"))
    assert budget_ex.value.code == "AI_BUDGET_EXCEEDED"


def test_ollama_local_works_for_consented_document_and_never_leaks_errors():
    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode())
        assert body["model"] == "qwen3.5:4b"
        return httpx.Response(200, json={"response": "Local summary", "prompt_eval_count": 40, "eval_count": 15})

    cfg = AIConfig(provider="ollama", model="qwen3.5:4b", base_url="http://localhost:11434")
    svc = AIService(cfg=cfg, provider=OllamaLocalProvider(transport=httpx.MockTransport(handler)))
    res = svc.execute(AIRequest(task="summarize", prompt="Local doc", contains_user_document=True, user_consent_confirmed=True))
    assert res.content == "Local summary" and res.usage.estimated_cost_usd == 0.0

    def fail_handler(_: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("secret internal upstream host unreachable")

    failing = AIService(cfg=AIConfig(provider="openai_compatible", model="m", base_url="https://x.test", api_key="sk-secret", max_retries=0),
                        provider=OpenAICompatibleProvider(transport=httpx.MockTransport(fail_handler)))
    with pytest.raises(ToolError) as fail_ex:
        failing.execute(AIRequest(task="summarize", prompt="hi"))
    assert "sk-secret" not in fail_ex.value.message and "upstream" not in fail_ex.value.message
