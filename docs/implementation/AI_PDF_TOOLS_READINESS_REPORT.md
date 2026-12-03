# Shadow Tools — AI PDF Tools Readiness & Architecture Report

**Date:** 2026-12-02  
**Status:** Audit complete. All 25 AI PDF tools remain `ENGINE_UNAVAILABLE` until bugs in `AI_PDF_TOOLS_BUG_AUDIT.md` are fixed and live provider tests pass.

---

## 1. Centralized AI Provider Architecture (Phase 4)

The worker already has a clean provider abstraction in `shadowtools-worker/app/ai/` (`config.py`, `contracts.py`, `providers.py`, `service.py`). To make it production-ready across all 25 tools without duplicating logic:

### Recommended Environment Variables
Support both generic `AI_*` and standard `OLLAMA_*` / `OPENAI_*` variables in `load_ai_config()`:
```env
# Option A: Local Ollama
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen3:8b

# Option B: OpenAI-Compatible API
AI_PROVIDER=openai_compatible
OPENAI_API_KEY=
OPENAI_BASE_URL=https://api.openai.com
OPENAI_MODEL=gpt-4o-mini

# Shared limits & timeouts
AI_TIMEOUT_SECONDS=90
AI_MAX_INPUT_CHARS=32000
AI_MAX_OUTPUT_TOKENS=2048
AI_DAILY_COST_LIMIT_USD=25.0
```

### Required Architecture Upgrades
1. **Shared Singleton `AIUsageTracker`:** Instantiate one process-wide `AIUsageTracker` in `app/ai/service.py` (instead of per-request `AIService()`) so daily cost budgets persist across jobs.
2. **Provider Health & Model Availability Check (`GET /health`):**
   - `OllamaLocalProvider.health_check()`: `GET {base_url}/api/tags` to verify server reachability and confirm `model` is pulled.
   - `OpenAICompatibleProvider.health_check()`: `GET {base_url}/v1/models` with Bearer auth (never logging `api_key`).
   - Backend `ToolUsability.java` should verify worker AI readiness from `/health` alongside `app.ai.enabled`.
3. **Structured JSON Mode & Chat Endpoint:**
   - Switch `OllamaLocalProvider` from `/api/generate` to `/api/chat` (`messages: [system, user]`, `format: "json"` when structured output is requested).
   - Add JSON repair/validation in `_run_ai_task()` for structured extraction tools.
4. **Non-AI Isolation:** Keep all 182 `SERVER_PYTHON` and 5 `CLIENT_SIDE` tools completely decoupled from `AIService` so Ollama/OpenAI outages never affect the 187 `READY` tools.

---

## 2. Model & Hardware Requirements (Phase 5)

| Tier | Recommended Ollama Models | Context | RAM / VRAM | Speed | Best-Suited Tools |
|---|---|---|---|---|---|
| **Local Dev / Lightweight** | `qwen3:4b` or `llama3.2:3b` | 32k–128k | 8 GB RAM (CPU) or 4 GB VRAM | Fast (15–30 tok/s on M-series / GPU) | `document-classification`, `summarize-pdf`, `extract-dates-and-deadlines`, `generate-flashcards` (English) |
| **Recommended Local General** | `qwen3:8b` or `llama3.1:8b` | 32k–128k | 16 GB RAM or 8 GB VRAM | Moderate (10–25 tok/s on 8 GB GPU / Apple Silicon) | Summarization, Q&A, grammar, proofreading, rewriting, outlines, study notes, action items, basic Khmer translation |
| **High-Accuracy / Legal / Diff** | `qwen2.5:14b` or `qwen3:14b` | 32k–128k | 24–32 GB RAM or 12–16 GB VRAM | Slower (5–15 tok/s) | `detect-contradictions`, `identify-important-clauses`, `compare-two-pdfs-with-ai`, `detect-changes-between-pdfs`, Khmer translation |
| **External OpenAI-Compatible** | `gpt-4o-mini` / `gpt-4o` / `claude-3-5-sonnet` | 128k–200k | Cloud API (0 local GPU) | Fast | Long-document (>30 pages) analysis, complex legal/contradiction detection, high-accuracy Khmer translation, burst concurrency |

**Production Hardware Recommendation:**
- **CPU-only VPS:** Not recommended for 8B+ models (slow, >60s timeouts under concurrency). Use an OpenAI-compatible API or dedicated GPU node.
- **GPU Server (Ollama):** Minimum **16 GB VRAM** (e.g. RTX 4080 / L4 / A10G) + **32 GB system RAM** for `qwen3:8b`–`14b` with `OLLAMA_NUM_PARALLEL=2`.

---

## 3. Security, Cost & Resource Controls (Phase 6)

| Control | Current State | Required Addition Before Enabling |
|---|---|---|
| **User Consent** | Enforced in `AIService.execute()`, but `consent` is not `required: true` in `definition_json` and `allow_external` is missing from UI | Flyway migration adding `required: true` to `consent` and adding `allow_external` checkbox when `AI_PROVIDER=openai_compatible` |
| **API Key Protection** | `OPENAI_API_KEY`/`AI_API_KEY` loaded from env only, never sent to frontend | Enforce log scrubbing in `RequestIdFilter` / worker exception handlers |
| **Per-User Limits & Rate Limiting** | Backend `PlanLimitService` enforces file size/page limits, not AI token/job quotas | Add per-user daily AI job quota & max concurrent AI jobs semaphore (`MAX_CONCURRENT_AI_JOBS=2`) |
| **Document Limits & Timeouts** | `max_input_chars=32000`, `timeout_seconds=30.0` (too low for local 8B/14B models) | Increase `AI_TIMEOUT_SECONDS=90` (worker + `WorkerClient`), cap PDF pages for AI (e.g., 20 free / 50 pro) |
| **Cost & Usage Tracking** | `AIUsageTracker` resets per request | Persist `AIUsageTracker` singleton + log token usage per `ProcessingJob` (without document content) |
| **Temp-File & Privacy** | Worker cleans temp dirs after each job | Retain immediate cleanup; never log PDF text or prompts at `INFO`/`ERROR` |

---

## 4. Overlapping Tools Analysis (Phase 8)

1. `chat-with-pdf` vs `ask-questions-about-pdf`: Both are currently single-turn Q&A with identical `question` input. **Recommendation:** Keep separate in catalog, but differentiate prompts (`ask-questions-about-pdf` requires page-number citations; `chat-with-pdf` supports conversational follow-up history).
2. `summarize-pdf` vs `generate-executive-summary`: Both summarize 1 PDF. **Recommendation:** Keep separate (`summarize-pdf` = general bulleted summary; `generate-executive-summary` = decision-maker brief with risks/recommendations).
3. `compare-two-pdfs-with-ai` vs `detect-changes-between-pdfs`: Both take 2 PDFs. **Recommendation:** Keep separate (`compare-two-pdfs-with-ai` = thematic comparison; `detect-changes-between-pdfs` = structured diff of additions/removals).
4. `generate-questions-from-pdf` vs `generate-quiz-from-pdf`: Keep separate (`questions` = open-ended comprehension; `quiz` = structured MCQ JSON with answer key).

---

## 5. Prioritized Implementation Plan & Readiness Grouping

### Group A — Ready After Core Bug Fixes (14 Tools)
`summarize-pdf`, `generate-executive-summary`, `explain-complex-documents`, `convert-pdf-into-study-notes`, `generate-document-outline`, `ai-proofreading`, `ai-grammar-correction`, `ai-document-rewriting`, `chat-with-pdf`, `ask-questions-about-pdf`, `translate-pdf`, `generate-questions-from-pdf`, `compare-two-pdfs-with-ai`, `detect-changes-between-pdfs`
- **Required:** Fix `resp.text -> resp.content`, persistent `AIUsageTracker`, `consent` `required: true` + `allow_external`, blank-`question` check, `OLLAMA_*`/`OPENAI_*` config mapping, and `ResultPanel` prose rendering.

### Group B — Needs Structured JSON Enforcement (8 Tools)
`extract-key-information-with-ai`, `extract-dates-and-deadlines`, `extract-names-and-entities`, `extract-action-items`, `document-classification`, `generate-flashcards`, `generate-quiz-from-pdf`, `identify-important-clauses`
- **Required:** Group A fixes + JSON mode (`format="json"` / `response_format`) + Pydantic schema validation & retry on malformed JSON.

### Group C — Needs Output Format / Reasoning / Chunking Work (3 Tools)
- `generate-pdf-report`: Generate a downloadable `.pdf` report (using PyMuPDF/WeasyPrint) instead of raw `.json`.
- `detect-contradictions` & `cross-document-ai-search`: Implement map-reduce / chunked retrieval for PDFs > 24k chars / > 5 pages so contradictions and cross-doc searches don't miss later pages.

### Activation Checklist (Must All Pass Before Setting `READY`)
1. Fix all `CODE_BUG` items in `ai_pdf.py`, `ai/config.py`, `ai/service.py`, and Flyway `definition_json`.
2. Configure `AI_PROVIDER` (`ollama` or `openai_compatible`) and verify `/health`.
3. Run live E2E tests on all 25 tools with real PDFs (including scanned PDFs + Khmer PDFs for `translate-pdf`) and validate non-empty, non-hallucinated outputs.
4. Confirm `187` existing `READY` tools still pass with zero regressions when AI provider is down.

---

## 6. Final Summary Table (All 25 Tools)

| Tool | Slug | Status | Main Issue | Ollama | OpenAI-compatible | Next Action |
|---|---|---|---|---|---|---|
| AI Document Rewriting | `ai-document-rewriting` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + `consent` not `required:true` | Yes (`qwen3:8b`) | Yes | Group A fix + live test |
| AI Grammar Correction | `ai-grammar-correction` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + `consent` not `required:true` | Yes (`qwen3:8b`) | Yes | Group A fix + live test |
| AI Proofreading | `ai-proofreading` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + `consent` not `required:true` | Yes (`qwen3:8b`) | Yes | Group A fix + live test |
| Ask Questions About PDF | `ask-questions-about-pdf` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + blank `question` allowed | Yes (`qwen3:8b`) | Yes | Group A fix + validate `question` |
| Chat with PDF | `chat-with-pdf` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + single-turn only | Yes (`qwen3:8b`) | Yes | Group A fix + validate `question` |
| Compare Two PDFs with AI | `compare-two-pdfs-with-ai` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 5-page/10k-char cap | Yes (`qwen3:8b`/`14b`) | Yes | Group A fix + chunking |
| Convert PDF into Study Notes | `convert-pdf-into-study-notes` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + flat JSON UI | Yes (`qwen3:8b`) | Yes | Group A fix + `ResultPanel` |
| Cross-Document AI Search | `cross-document-ai-search` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 5-page cap + blank `question` | Yes (`qwen3:8b`/`14b`) | Yes | Group C chunking + validate `question` |
| Detect Changes Between PDFs | `detect-changes-between-pdfs` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 5-page/10k-char cap | Yes (`qwen3:8b`/`14b`) | Yes | Group A fix + chunking |
| Detect Contradictions | `detect-contradictions` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 24k cap misses late text | Partial (`14b+`) | Yes (Recommended) | Group C chunking + eval 14B/API |
| Document Classification | `document-classification` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + unparsed JSON output | Yes (`qwen3:4b`/`8b`) | Yes | Group B JSON schema + live test |
| Explain Complex Documents | `explain-complex-documents` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + `consent` not `required:true` | Yes (`qwen3:8b`) | Yes | Group A fix + live test |
| Extract Action Items | `extract-action-items` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + unparsed JSON output | Yes (`qwen3:8b`) | Yes | Group B JSON schema + live test |
| Extract Dates and Deadlines | `extract-dates-and-deadlines` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + unparsed JSON output | Yes (`qwen3:8b`) | Yes | Group B JSON schema + live test |
| Extract Key Info with AI | `extract-key-information-with-ai` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + unparsed JSON output | Yes (`qwen3:8b`) | Yes | Group B JSON schema + live test |
| Extract Names and Entities | `extract-names-and-entities` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + unparsed JSON output | Yes (`qwen3:8b`) | Yes | Group B JSON schema + live test |
| Generate Document Outline | `generate-document-outline` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 24k char cap | Yes (`qwen3:8b`) | Yes | Group A fix + chunking |
| Generate Executive Summary | `generate-executive-summary` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 24k char cap | Yes (`qwen3:8b`) | Yes | Group A fix + map-reduce |
| Generate Flashcards | `generate-flashcards` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + unparsed JSON array | Yes (`qwen3:8b`) | Yes | Group B JSON schema + live test |
| Generate PDF Report | `generate-pdf-report` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + outputs `.json` not `.pdf` | Yes (`qwen3:8b`) | Yes | Group C PDF output + live test |
| Generate Questions from PDF | `generate-questions-from-pdf` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + flat JSON UI | Yes (`qwen3:8b`) | Yes | Group A fix + live test |
| Generate Quiz from PDF | `generate-quiz-from-pdf` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + unparsed MCQ JSON | Yes (`qwen3:8b`) | Yes | Group B JSON schema + live test |
| Identify Important Clauses | `identify-important-clauses` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 24k cap misses late clauses | Partial (`14b+`) | Yes (Recommended) | Group B JSON + chunking |
| Summarize PDF | `summarize-pdf` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 24k char cap | Yes (`qwen3:8b`) | Yes | Group A fix + map-reduce |
| Translate PDF | `translate-pdf` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 1500-token output cap | Yes (`qwen3:8b`/`14b`) | Yes | Group A fix + chunked translation |
