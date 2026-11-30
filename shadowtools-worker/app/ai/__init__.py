"""Reusable provider-independent AI integration layer for future ShadowTools AI capabilities."""
from .config import AIConfig, load_ai_config
from .contracts import AICostSummary, AIRequest, AIResponse, AIUsageMetrics
from .providers import BaseAIProvider, DisabledAIProvider, OllamaLocalProvider, OpenAICompatibleProvider
from .service import AIService, AIUsageTracker

__all__ = [
    "AIConfig",
    "AICostSummary",
    "AIRequest",
    "AIResponse",
    "AIService",
    "AIUsageMetrics",
    "AIUsageTracker",
    "BaseAIProvider",
    "DisabledAIProvider",
    "OllamaLocalProvider",
    "OpenAICompatibleProvider",
    "load_ai_config",
]
