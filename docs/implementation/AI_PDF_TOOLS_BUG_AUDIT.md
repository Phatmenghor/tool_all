# Shadow Tools — AI PDF Tools Bug Audit (25 Tools)

**Date:** 2026-12-02  
**Audit Scope:** Database (`tool_definitions`, `tool_translations`), Backend (`EngineRegistry`, `ToolUsability`, `JobServiceImpl`), Python Worker (`app/tools/ai_pdf.py`, `app/ai/*`), Frontend (`ToolWorkspace`, `OptionsForm`, `ResultPanel`), and Automated Tests (`test_ai_layer.py`, `test_all_pdf_engines.py`).  
**Activation Status:** All 25 tools remain `ENGINE_UNAVAILABLE` (`app.ai.enabled=false`, `AI_PROVIDER=disabled`). No AI tools were enabled or modified.

---

## 1. Executive Bug Summary

All 25 AI PDF tools are wired across PostgreSQL, `EngineRegistry.java` (25 codes), `shadowtools-worker/app/tools/__init__.py` (`AI_TOOLS`), and `ToolWorkspace.tsx`. However, **none of the 25 tools can succeed out-of-the-box simply by installing Ollama**, because our source-code and database audit uncovered **real programming bugs and incomplete implementations**:

1. **CRITICAL (`CODE_BUG`) — `ai_pdf.py:64` `AttributeError` Crash on Every AI Tool:**
   - `AIResponse` (`shadowtools-worker/app/ai/contracts.py:30`) defines `content: str`.
   - `ai_pdf.py:64` reads `resp.text` (`payload = {"task": task, "provider": resp.provider, "model": resp.model, "result": resp.text}`).
   - **Impact:** Every single one of the 25 AI PDF tools will crash with `AttributeError: 'AIResponse' object has no attribute 'text'` the moment any real provider (`ollama` or `openai_compatible`) returns a completion.
   - **Why missed:** `test_all_pdf_engines.py` only tested `AI_PROVIDER=disabled` (which raises `503` at line 57 before reaching line 64), and `test_ai_layer.py` called `AIService.execute()` directly and checked `res.content`.
2. **CRITICAL (`CODE_BUG`) — `ai_pdf.py:57` Per-Request `AIService()` Resets Daily Cost Budget:**
   - `_run_ai_task()` instantiates `AIService()` on every request, which creates a brand-new `AIUsageTracker()` on every call.
   - **Impact:** `daily_cost_limit_usd` and `AIUsageTracker` reset to `$0.00` on every job; budget enforcement never persists across requests.
3. **HIGH (`CODE_BUG` / Schema) — Missing `required: true` on `consent` & Missing `allow_external` Option (`tool_definitions.definition_json`):**
   - In PostgreSQL `definition_json` for all 25 tools, `consent` has `"default": false` without `"required": true`, so the frontend does not disable Submit when unchecked (causing `403 AI_CONSENT_REQUIRED`).
   - `allow_external` is completely absent from `definition_json` for all 25 tools, so any `openai_compatible` request will fail with `403 EXTERNAL_AI_CONSENT_REQUIRED` with no UI checkbox to grant consent.
4. **HIGH (`IMPLEMENTATION_INCOMPLETE`) — `ai/config.py` Env Var Mismatch & Missing Health Checks:**
   - `load_ai_config()` reads `AI_MODEL`, `AI_BASE_URL`, `AI_API_KEY`, ignoring `OLLAMA_BASE_URL` / `OLLAMA_MODEL` and `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENAI_MODEL`.
   - `OllamaLocalProvider` and `OpenAICompatibleProvider` have no `health_check()` / model availability check (`/api/tags`, `/v1/models`).
   - `ToolUsability.java:62` checks only a static Java flag (`app.ai.enabled:false`) rather than worker AI provider health.
5. **MEDIUM (`IMPLEMENTATION_INCOMPLETE`) — Task-Specific Gaps:**
   - **Missing `question` validation:** `chat-with-pdf`, `ask-questions-about-pdf`, `cross-document-ai-search` do not reject blank `question` before invoking the LLM.
   - **Unparsed JSON output:** `extract-key-information-with-ai`, `extract-dates-and-deadlines`, `extract-names-and-entities`, `extract-action-items`, `generate-quiz-from-pdf`, `generate-flashcards`, `document-classification` request structured output in prompts but wrap raw LLM text in `{"result": "..."}` without JSON mode or schema validation.
   - **Wrong output format on `generate-pdf-report`:** Returns `.json` instead of generating an actual `.pdf` report.
   - **No OCR fallback & hard truncation:** `_extract_doc_text()` truncates at `24,000` chars (`two_files`: `5` pages / `10,000` chars per PDF) and raises `NO_TEXT_LAYER` on scanned PDFs without OCR fallback.
   - **Frontend UX & Khmer i18n:** `ResultPanel` (`KeyValueReport`) renders `result` as a single flat table cell; all 25 `kh` `short_description` rows in PostgreSQL are hybrid English+Khmer (e.g., `"Summarize PDF ដោយប្រើ AI។"`).

---

## 2. Classification Taxonomy (Distinguishing Issue Types)

| Classification | Meaning in This Codebase |
|---|---|
| `PROVIDER_NOT_CONFIGURED` | No local Ollama daemon or OpenAI-compatible credentials (`AI_PROVIDER=disabled`). |
| `CODE_BUG` | Actual programming error that fails even when a provider is configured (`resp.text` `AttributeError`, per-request `AIUsageTracker` reset, missing `consent` `required: true`). |
| `IMPLEMENTATION_INCOMPLETE` | Wired end-to-end, but missing task-specific behavior (JSON-mode parsing, `generate-pdf-report` PDF output, `allow_external` UI option, chunking/OCR fallback, health checks). |
| `DEPENDENCY_MISSING` | External runtime dependency absent (`ollama` server & downloaded model weights; no missing Python pip packages). |
| `MODEL_UNSUPPORTED` | Model lacks context window, JSON reliability, or Khmer language quality for the task. |
| `NEEDS_REAL_TESTING` | Cannot be marked `READY` until tested end-to-end against a live LLM provider with real PDFs. |

---

## 3. Complete Inventory & Tool-by-Tool Audit (All 25 Tools)

All 25 tools are in category `ai-pdf-tools` (`grp_pdf_08`), `strategy = AI_PROVIDER`, `status = ENGINE_UNAVAILABLE`, `archived = false`, `engine_code = slug`, `output = json`, `opt_cnt = 0` in `tool_options` (options live in `definition_json`).

| # | Tool Name | Slug | Code | Input Files | Options in `definition_json` | Primary Status | Secondary Issues & Root Cause |
|---|---|---|---|---|---|---|---|
| 1 | AI Document Rewriting | `ai-document-rewriting` | `pdf_154` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; `consent` not `required:true`; no `allow_external`; 24k char cap; hybrid KH desc |
| 2 | AI Grammar Correction | `ai-grammar-correction` | `pdf_153` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; `consent` not `required:true`; no `allow_external`; 24k char cap; hybrid KH desc |
| 3 | AI Proofreading | `ai-proofreading` | `pdf_152` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; `consent` not `required:true`; no `allow_external`; 24k char cap; hybrid KH desc |
| 4 | Ask Questions About PDF | `ask-questions-about-pdf` | `pdf_133` | 1 PDF | `consent`, `question` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; no blank-question guard; no page-citation grounding check; overlaps `chat-with-pdf` |
| 5 | Chat with PDF | `chat-with-pdf` | `pdf_130` | 1 PDF | `consent`, `question` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; single-turn only (no chat history); no blank-question guard; overlaps `ask-questions-about-pdf` |
| 6 | Compare Two PDFs with AI | `compare-two-pdfs-with-ai` | `pdf_138` | 2 PDFs | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; `two_files` truncates at 5 pages / 10k chars each; `consent` not `required:true` |
| 7 | Convert PDF into Study Notes | `convert-pdf-into-study-notes` | `pdf_144` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; flat JSON text rendering in `ResultPanel`; 24k char cap |
| 8 | Cross-Document AI Search | `cross-document-ai-search` | `pdf_151` | 2 PDFs | `consent`, `question` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; `two_files` 5-page/10k-char cap; no blank-question guard |
| 9 | Detect Changes Between PDFs | `detect-changes-between-pdfs` | `pdf_139` | 2 PDFs | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; `two_files` 5-page/10k-char cap; overlaps `compare-two-pdfs-with-ai` |
| 10 | Detect Contradictions | `detect-contradictions` | `pdf_150` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; requires strong reasoning model + full-doc context (24k cap misses late contradictions) |
| 11 | Document Classification | `document-classification` | `pdf_147` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; returns unparsed text instead of structured `{type, domain, topics}` JSON |
| 12 | Explain Complex Documents | `explain-complex-documents` | `pdf_140` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; `consent` not `required:true`; flat JSON text rendering |
| 13 | Extract Action Items | `extract-action-items` | `pdf_148` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; returns unparsed text instead of structured `{task, owner, due_date}` JSON |
| 14 | Extract Dates and Deadlines | `extract-dates-and-deadlines` | `pdf_141` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; returns unparsed text instead of structured date array |
| 15 | Extract Key Info with AI | `extract-key-information-with-ai` | `pdf_134` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; prompt asks for "structured JSON" but `ai_pdf.py` never parses/validates JSON |
| 16 | Extract Names and Entities | `extract-names-and-entities` | `pdf_142` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; returns unparsed text instead of structured NER JSON |
| 17 | Generate Document Outline | `generate-document-outline` | `pdf_143` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; 24k char cap omits later chapters of long PDFs |
| 18 | Generate Executive Summary | `generate-executive-summary` | `pdf_149` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; overlaps `summarize-pdf`; 24k char cap |
| 19 | Generate Flashcards | `generate-flashcards` | `pdf_145` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; returns raw string instead of `{front, back}` JSON array |
| 20 | Generate PDF Report | `generate-pdf-report` | `pdf_135` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; returns `.json` instead of generating a `.pdf` report |
| 21 | Generate Questions from PDF | `generate-questions-from-pdf` | `pdf_136` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; overlaps `generate-quiz-from-pdf` |
| 22 | Generate Quiz from PDF | `generate-quiz-from-pdf` | `pdf_137` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; returns raw string instead of structured MCQ JSON |
| 23 | Identify Important Clauses | `identify-important-clauses` | `pdf_146` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; 24k char cap risks missing late contract clauses |
| 24 | Summarize PDF | `summarize-pdf` | `pdf_131` | 1 PDF | `consent` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; `consent` not `required:true`; 24k char cap |
| 25 | Translate PDF | `translate-pdf` | `pdf_132` | 1 PDF | `consent`, `language` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash; Khmer translation requires strong multilingual model; `max_output_tokens=1500` truncates long translations |

---

## 4. Non-Activating Audit & Test Results (Phase 7)

Verified without enabling any AI tool or modifying `ENGINE_UNAVAILABLE` statuses:

- **PostgreSQL:** `25` `ENGINE_UNAVAILABLE` rows in `ai-pdf-tools`, `0` non-PDF active records.
- **Backend (`ToolUsability`, `CatalogApiTest`, `JobApiTest`):** `GET /api/v1/public/tools/summarize-pdf` → `404`; `POST /api/v1/public/jobs` (`summarize-pdf`) → `409 TOOL_NOT_AVAILABLE`.
- **Worker Registry:** `len(AI_TOOLS) == 25`, all 25 registered in `REGISTRY` and `availability()`.
- **Automated AI Tests (`pytest -q tests/test_ai_layer.py tests/test_all_pdf_engines.py -k "ai"`):** `5 passed` (all testing mocked `AIService` or `AI_PROVIDER=disabled`).

---

## 5. Final Summary Table (All 25 Tools)

| Tool | Slug | Status | Main Issue | Ollama | OpenAI-compatible | Next Action |
|---|---|---|---|---|---|---|
| AI Document Rewriting | `ai-document-rewriting` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + `consent` not `required:true` | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, `consent` schema, test live |
| AI Grammar Correction | `ai-grammar-correction` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + `consent` not `required:true` | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, `consent` schema, test live |
| AI Proofreading | `ai-proofreading` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + `consent` not `required:true` | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, `consent` schema, test live |
| Ask Questions About PDF | `ask-questions-about-pdf` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + no blank-question validation | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, validate `question`, test live |
| Chat with PDF | `chat-with-pdf` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + single-turn only | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, validate `question`, test live |
| Compare Two PDFs with AI | `compare-two-pdfs-with-ai` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 5-page/10k-char cap | Yes (`qwen3:8b` / `14b`) | Yes | Fix `resp.content`, add chunking, test live |
| Convert PDF into Study Notes | `convert-pdf-into-study-notes` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + flat JSON rendering | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, improve `ResultPanel`, test live |
| Cross-Document AI Search | `cross-document-ai-search` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 5-page cap + blank-question bug | Yes (`qwen3:8b` / `14b`) | Yes | Fix `resp.content`, validate `question`, test live |
| Detect Changes Between PDFs | `detect-changes-between-pdfs` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 5-page/10k-char cap | Yes (`qwen3:8b` / `14b`) | Yes | Fix `resp.content`, add chunking, test live |
| Detect Contradictions | `detect-contradictions` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 24k cap misses late text | Partial (`14b+`) | Yes (Recommended) | Fix `resp.content`, chunking, eval reasoning model |
| Document Classification | `document-classification` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + unparsed JSON output | Yes (`qwen3:4b`/`8b`) | Yes | Fix `resp.content`, enforce JSON schema, test live |
| Explain Complex Documents | `explain-complex-documents` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + `consent` not `required:true` | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, `consent` schema, test live |
| Extract Action Items | `extract-action-items` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + unparsed JSON output | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, enforce JSON schema, test live |
| Extract Dates and Deadlines | `extract-dates-and-deadlines` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + unparsed JSON output | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, enforce JSON schema, test live |
| Extract Key Info with AI | `extract-key-information-with-ai` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + unparsed JSON output | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, enforce JSON schema, test live |
| Extract Names and Entities | `extract-names-and-entities` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + unparsed JSON output | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, enforce JSON schema, test live |
| Generate Document Outline | `generate-document-outline` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 24k char cap | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, add chunking, test live |
| Generate Executive Summary | `generate-executive-summary` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 24k char cap | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, add map-reduce summary, test live |
| Generate Flashcards | `generate-flashcards` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + unparsed JSON array | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, enforce JSON array, test live |
| Generate PDF Report | `generate-pdf-report` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + outputs `.json` not `.pdf` | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, render PDF output, test live |
| Generate Questions from PDF | `generate-questions-from-pdf` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + flat JSON rendering | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, structured Q&A JSON, test live |
| Generate Quiz from PDF | `generate-quiz-from-pdf` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + unparsed MCQ JSON | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, enforce MCQ JSON schema, test live |
| Identify Important Clauses | `identify-important-clauses` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 24k cap misses late clauses | Partial (`14b+`) | Yes (Recommended) | Fix `resp.content`, add chunking, eval legal accuracy |
| Summarize PDF | `summarize-pdf` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 24k char cap | Yes (`qwen3:8b`) | Yes | Fix `resp.content`, map-reduce summary, test live |
| Translate PDF | `translate-pdf` | `CODE_BUG` | `ai_pdf.py:64` `resp.text` crash + 1500-token output cap | Yes (`qwen3:8b` / `14b` for KH) | Yes | Fix `resp.content`, chunked translation, test EN/KH |
