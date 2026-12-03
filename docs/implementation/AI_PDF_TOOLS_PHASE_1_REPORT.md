# Shadow Tools — AI PDF Tools Implementation Phase 1 Report

**Date:** 2026-12-02  
**Status:** Phase 1 complete. All 25 AI PDF tools remain `ENGINE_UNAVAILABLE` (`AI_PROVIDER=disabled`, Ollama not installed), and all 187 `READY` non-AI PDF tools remain untouched and verified.

---

## 1. Bugs Fixed

1. **AI Response Contract (`shadowtools-worker/app/tools/ai_pdf.py`):**
   - Fixed `AttributeError` crash (`resp.text` → `resp.content` matching `AIResponse` in `app/ai/contracts.py`), and included token/cost `usage` metadata in the JSON output.
   - Verified across all 25 AI tools in `AI_TOOLS` via mocked `OllamaLocalProvider`.
2. **Persistent Shared `AIUsageTracker` (`shadowtools-worker/app/ai/service.py`):**
   - Replaced per-request `AIUsageTracker()` instantiation with a thread-safe, UTC-date-partitioned singleton (`get_shared_usage_tracker()`), ensuring daily usage and `AI_DAILY_COST_LIMIT_USD` persist across requests and handle concurrent calls safely.
3. **AI Consent Configuration (`V21__ai_consent_options.sql`, `pdf-platform-extra.json`, `JobServiceImpl.java`):**
   - Set `"required": true` on the `consent` boolean option and added `"allow_external"` boolean option across all 25 `AI_PROVIDER` tools so local Ollama consent and external cloud-provider consent are explicitly separated in UI & catalog definitions.
   - Added backend `validateAiConsent()` in `JobServiceImpl.java` (`403 AI_CONSENT_REQUIRED`, `403 EXTERNAL_AI_CONSENT_REQUIRED`) so consent is enforced on backend as well as worker.
4. **Blank Question Validation (`shadowtools-worker/app/tools/ai_pdf.py`):**
   - Added `QUESTION_REQUIRED_TASKS` (`chat-with-pdf`, `ask-questions-about-pdf`, `cross-document-ai-search`) validation rejecting empty or whitespace-only `question` with `400 MISSING_OPTION` before calling the AI provider.

---

## 2. Files Modified & Created

### Created
- `shadowtools-backend/src/main/resources/db/migration/V21__ai_consent_options.sql`
- `docs/implementation/AI_PDF_TOOLS_PHASE_1_REPORT.md`

### Modified
- `shadowtools-worker/app/ai/config.py` — `OLLAMA_*` & `OPENAI_*` env var mapping, `AI_MAX_CONCURRENT_JOBS`, `AI_MAX_INPUT_TOKENS`, `validate_ai_config()`.
- `shadowtools-worker/app/ai/providers.py` — `ProviderHealth`, `OllamaLocalProvider.health_check()` (`/api/tags`), `OpenAICompatibleProvider.health_check()` (`/v1/models`), `DisabledAIProvider.health_check()`.
- `shadowtools-worker/app/ai/service.py` — Date-partitioned singleton `AIUsageTracker`, bounded `AI_MAX_CONCURRENT_JOBS` semaphore, `AI_MAX_INPUT_TOKENS` check, sanitized structured logging (no PDF content or API keys).
- `shadowtools-worker/app/ai/__init__.py` — Exported `ProviderHealth`, `validate_ai_config`, `get_shared_usage_tracker`.
- `shadowtools-worker/app/tools/ai_pdf.py` — Fixed `resp.content`, added `QUESTION_REQUIRED_TASKS` check, added `usage` block.
- `shadowtools-worker/app/tools/__init__.py` — Added `ai_health()` and wired `availability()` for AI tools to actual provider health.
- `shadowtools-worker/app/main.py` — Exposed sanitized `ai` status (`provider`, `ready`, `detail`) in `GET /health`.
- `shadowtools-worker/tests/test_ai_layer.py` — Expanded to 9 comprehensive tests covering all 25 AI tools, consent, blank questions, concurrent usage, health checks, env mapping, timeouts, and non-AI isolation.
- `shadowtools-backend/src/main/resources/catalog/pdf-platform-extra.json` — Added `required: true` to `consent` and `allow_external` option for all 25 `AI_PROVIDER` entries.
- `shadowtools-backend/src/main/java/com/shadowtools/features/jobs/service/WorkerClient.java` — Parsed `ai.provider` and `ai.ready` from worker `/health`.
- `shadowtools-backend/src/main/java/com/shadowtools/features/catalog/service/ToolUsability.java` — Updated `AI_PROVIDER` usability to require `aiProviderEnabled && isWorkerAvailable(...)`.
- `shadowtools-backend/src/main/java/com/shadowtools/features/jobs/service/JobServiceImpl.java` — Added backend `validateAiConsent()`.

---

## 3. Provider Architecture & Health Checks Implemented

- **Centralized Config (`load_ai_config()`):**
  - Supports `AI_PROVIDER=ollama` (`OLLAMA_BASE_URL`, `OLLAMA_MODEL`) and `AI_PROVIDER=openai_compatible` (`OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`), plus `AI_TIMEOUT_SECONDS`, `AI_MAX_RETRIES`, `AI_MAX_CONCURRENT_JOBS`, `AI_MAX_INPUT_TOKENS`, `AI_MAX_OUTPUT_TOKENS`, `AI_DAILY_COST_LIMIT_USD`.
- **Health Checks:**
  - `OllamaLocalProvider.health_check()` queries `/api/tags` and verifies the configured model is installed.
  - `OpenAICompatibleProvider.health_check()` queries `/v1/models` with Bearer auth, handles `401`/`403` auth errors and timeouts cleanly, and checks model availability.
  - Worker `/health` reports `ai.ready = false` (`provider: "disabled"`) in the current environment; all 182 non-AI `SERVER_PYTHON` tools remain `true` and unaffected.

---

## 4. Automated Test Results

| Suite | Command | Result |
|---|---|---|
| Backend | `mvn -o clean test` | **34 passed, 0 failed, 0 skipped** (Flyway `V1`–`V21` applied cleanly) |
| Worker | `.venv/bin/python -m pytest -q` | **80 passed, 1 skipped** (`test_convert_info.py:99` skipped because LibreOffice is installed; includes all 9 tests in `tests/test_ai_layer.py`) |
| Frontend Typecheck | `npx tsc --noEmit` | **PASS (0 errors)** |
| Frontend Unit Tests | `npm test` (Vitest) | **49 passed across 7 files** |
| Frontend i18n Check | `npm run i18n:check` | **PASS (115 keys verified)** |
| Frontend Build | `npm run build` | **PASS** |

---

## 5. Remaining Issues (Deferred to Phase 2 After Approval)

1. **8 structured JSON tools** still need JSON-mode enforcement & schema parsing (`extract-*`, `document-classification`, `generate-flashcards`, `generate-quiz-from-pdf`, `identify-important-clauses`).
2. **`generate-pdf-report`** still outputs `.json` instead of a generated `.pdf` report.
3. **Long-document chunking & OCR fallback** (`_extract_doc_text()` 24k char / 5-page cap, scanned PDF `NO_TEXT_LAYER`).
4. **Frontend `ResultPanel` prose rendering** & full Khmer `tool_translations` for the 25 AI tools.

---

## 6. Exact Next Steps for Ollama Installation & Real AI Testing

1. Install Ollama and pull a recommended model (e.g., `ollama pull qwen3:8b`).
2. Configure worker environment (`AI_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://127.0.0.1:11434`, `OLLAMA_MODEL=qwen3:8b`, `AI_TIMEOUT_SECONDS=90`).
3. Verify `GET http://127.0.0.1:8090/health` returns `ai.ready: true`.
4. Proceed to Phase 2 (structured JSON / PDF report / chunking) and run live E2E tests on all 25 AI tools before enabling `app.ai.enabled=true` and updating `ENGINE_UNAVAILABLE` → `READY`.
