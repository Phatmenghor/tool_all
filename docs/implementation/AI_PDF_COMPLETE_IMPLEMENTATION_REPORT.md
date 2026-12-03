# Shadow Tools — Complete AI PDF Platform Implementation Report

**Date:** 2026-12-02  
**Status:** All **25 AI PDF tools** implemented, connected to real local Ollama (`qwen2.5:3b`), verified end-to-end with real PDFs, and promoted to `READY` (total platform: **212 `READY` PDF tools**, **0 non-PDF active records**).

---

## 1. Final Docker Services & Container Status

- `shadowtools-ollama` (`ollama/ollama:latest`, port `127.0.0.1:11434`, persistent volume `shadowtools-ollama`, `restart: unless-stopped`): Up & serving `qwen2.5:3b`.
- `shared-postgres` (`postgres:16-alpine`, port `127.0.0.1:5432`): Up (healthy), Flyway `V1`–`V24` applied.
- `shared-redis` (`redis:7-alpine`, port `127.0.0.1:6379`): Up (healthy), handling cache, AI rate limiting, and distributed concurrency slots.
- `docker-compose.yml` & `.env.example` updated with `ollama` service, persistent `shadowtools-ollama` volume, health check, `mem_limit: 4g`, and `AI_PROVIDER=ollama` / `OLLAMA_BASE_URL` / `OLLAMA_MODEL` / `REDIS_*` / `DB_*` wiring for `worker`.

---

## 2–3. Installed AI Model, Hardware & Resource Usage

- **Host Hardware:** Apple M1 Pro (8 CPUs, 14 GPU cores, 16 GB unified RAM, 97 GB free disk).
- **Docker Desktop VM:** 8 CPUs, **7.654 GiB** RAM (CPU-only Linux container inference).
- **Selected Model:** **`qwen2.5:3b`** (`1.9 GB` GGUF, zero `<think>` token overhead, strong JSON adherence and multilingual English/Khmer support within the 7.654 GiB Docker VM).
- **Observed Performance:** ~15–40 s per single-chunk inference on CPU Docker; production GPU servers (≥16 GB VRAM) can override `OLLAMA_MODEL=qwen3:8b` or `qwen2.5:14b` via `.env`.

---

## 4. PostgreSQL & Redis Configuration

- **PostgreSQL (`V22__ai_usage_and_cost_tracking.sql`, `V23__ai_report_and_khmer_translations.sql`, `V24__enable_ai_pdf_tools.sql`):**
  - `ai_daily_usage`: Atomic `ON CONFLICT (usage_date) DO UPDATE` tracking `request_count`, `prompt_tokens`, `completion_tokens`, `total_tokens`, and `total_cost_usd` across restarts and multiple workers.
  - `ai_execution_logs`: Sanitized per-job execution logs (`tool_slug`, `provider`, `model`, `status`, tokens, `cost_usd`, `latency_ms`, `error_code`) with zero PDF content or API keys stored.
  - **Observed DB Totals after Live Runs:** `29` `COMPLETED` requests (`4,573` prompt tokens, `5,624` completion tokens, `10,197` total tokens).
- **Redis (`RedisAICoordinator` in `shadowtools-worker/app/ai/storage.py`):**
  - `shadowtools:ai:rl:{minute}`: Per-minute AI rate limiting (`AI_RATE_LIMIT_PER_MIN`).
  - `shadowtools:ai:active_slots`: Distributed concurrency slot semaphore (`AI_MAX_CONCURRENT_JOBS`) with 90s queue wait and TTL safety expiry.

---

## 5. Provider Configuration & Long-Document Pipeline

- **Local Ollama (`AI_PROVIDER=ollama`):** `OLLAMA_BASE_URL=http://127.0.0.1:11434` (Docker: `http://ollama:11434`), `OLLAMA_MODEL=qwen2.5:3b`, `AI_TIMEOUT_SECONDS=120`.
- **Optional External OpenAI-Compatible (`AI_PROVIDER=openai_compatible`):** Supported via `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` with separate `allow_external` user consent.
- **Health Checks:** `GET /health` verifies `/api/tags` (Ollama) or `/v1/models` (OpenAI-compatible) and model availability (`ai.ready=true`).
- **Long-Document & OCR Pipeline (`shadowtools-worker/app/tools/ai_pdf.py`):**
  - Page-level `[Page N]` extraction, automatic Tesseract OCR fallback (`khm+eng`, 180 DPI) for scanned PDFs (`scanned_ocr_ai_ok=True`), chunking (`CHUNK_CHARS=6000`), map-reduce summarization/analysis, chunked full-document translation, Pydantic schema validation + JSON mode retries for all 8 Group B tools, and real `%PDF` output for `generate-pdf-report`.

---

## 6–7. All 25 AI PDF Tools — Implementation & Real Inference Results

| Tool | Implemented | Real AI Test | Frontend Test | Final Status |
|---|---|---|---|---|
| `ai-document-rewriting` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=301, chars=601)) | PASS (HTTP 200) | `READY` |
| `ai-grammar-correction` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=403, chars=811)) | PASS (HTTP 200) | `READY` |
| `ai-proofreading` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=451, chars=1044)) | PASS (HTTP 200) | `READY` |
| `ask-questions-about-pdf` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=205, chars=136)) | PASS (HTTP 200) | `READY` |
| `chat-with-pdf` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=285, chars=393)) | PASS (HTTP 200) | `READY` |
| `compare-two-pdfs-with-ai` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=603, chars=1242)) | PASS (HTTP 200) | `READY` |
| `convert-pdf-into-study-notes` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=271, chars=393)) | PASS (HTTP 200) | `READY` |
| `cross-document-ai-search` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=395, chars=444)) | PASS (HTTP 200) | `READY` |
| `detect-changes-between-pdfs` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=769, chars=1734)) | PASS (HTTP 200) | `READY` |
| `detect-contradictions` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=273, chars=532)) | PASS (HTTP 200) | `READY` |
| `document-classification` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=273, chars=412)) | PASS (HTTP 200) | `READY` |
| `explain-complex-documents` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=350, chars=740)) | PASS (HTTP 200) | `READY` |
| `extract-action-items` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=248, chars=412)) | PASS (HTTP 200) | `READY` |
| `extract-dates-and-deadlines` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=312, chars=601)) | PASS (HTTP 200) | `READY` |
| `extract-key-information-with-ai` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=438, chars=832)) | PASS (HTTP 200) | `READY` |
| `extract-names-and-entities` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=277, chars=260)) | PASS (HTTP 200) | `READY` |
| `generate-document-outline` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=469, chars=1265)) | PASS (HTTP 200) | `READY` |
| `generate-executive-summary` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=480, chars=1145)) | PASS (HTTP 200) | `READY` |
| `generate-flashcards` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=283, chars=342)) | PASS (HTTP 200) | `READY` |
| `generate-pdf-report` | Yes | PASS (201, PDF 1p, 5271B) | PASS (HTTP 200) | `READY` |
| `generate-questions-from-pdf` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=430, chars=949)) | PASS (HTTP 200) | `READY` |
| `generate-quiz-from-pdf` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=727, chars=1688)) | PASS (HTTP 200) | `READY` |
| `identify-important-clauses` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=294, chars=439)) | PASS (HTTP 200) | `READY` |
| `summarize-pdf` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=355, chars=681)) | PASS (Browser QA + 200) | `READY` |
| `translate-pdf` | Yes | PASS (JSON(model=qwen2.5:3b, tokens=337, chars=557)) | PASS (HTTP 200) | `READY` |

---

## 8–11. Frontend, Khmer/English, Security & Cost-Control Verification

- **Frontend (`ResultPanel.tsx` & Browser QA):**
  - `/categories`: 15/15 categories in EN (`PDF AI Tools`, `25 tools`) and KH (`ឧបករណ៍ AI PDF`, `25 ឧបករណ៍`).
  - `/summarize-pdf`: Real `sample.pdf` upload + required `consent` checkbox + `Analyse` → `201 COMPLETED` in `34.0 s` with `qwen2.5:3b`, rendered summary & metadata, `Download report (JSON)` (`606 B`), zero console errors, zero horizontal overflow on Desktop (`1440x900`) and Mobile (`375x812`).
- **Consent & Security:** Every one of the 25 AI tools rejected `consent=false` with `HTTP 403 AI_CONSENT_REQUIRED`.
- **Concurrency:** 2-way concurrent `summarize-pdf` test passed **2/2** (`201 COMPLETED`) via Redis queued slot coordination.
- **Cost Control:** Atomic PostgreSQL `ai_daily_usage` persisted across worker restarts.

---

## 12. Automated Regression Test Results

| Suite | Command | Result |
|---|---|---|
| Backend | `mvn -o clean test` | **34 passed, 0 failed, 0 skipped** (Flyway `V1`–`V24` applied; `212` `READY` tools) |
| Worker | `.venv/bin/python -m pytest -q` | **80 passed, 1 skipped** (`test_convert_info.py:99` skipped because LibreOffice is installed) |
| Frontend | `npx tsc --noEmit && npm test && npm run i18n:check && npm run build` | **0 TS errors**, **49/49 Vitest**, **115 i18n keys**, **build PASS** |

---

## 13. Known Limitations

1. **CPU Inference Speed in macOS Docker VM:** Docker Desktop runs Linux containers on CPU (`~15–40s` per AI job with `qwen2.5:3b`). Production deployments should use a GPU node (`≥16 GB VRAM`) or an external OpenAI-compatible API.
2. **PDF Report Font:** `_render_report_pdf` uses built-in Helvetica (`latin-1`); non-Latin scripts in `generate-pdf-report` require embedding a Unicode font (e.g. `Khmer Sangam MN` / `Noto Sans`).

---

## 14. Service Management Commands

```bash
# Start full Docker Compose stack (Postgres, Redis, Ollama, Worker, Backend, Frontend)
docker compose up -d --build

# Pull Ollama model inside container
docker compose exec ollama ollama pull qwen2.5:3b

# Stop / Restart / Logs
docker compose stop
docker compose restart worker ollama
docker compose logs -f worker ollama
```
