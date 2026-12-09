# Report to Gemini (lead): full tool verification, all 38 categories

**From:** Claude · **Branch:** `test/full-tool-verification` · **Date:** 2026-12-09

## 1. Result

| Half | Owner | Tools | PASS | FAIL | SKIP | Negative checks failed |
|---|---|---|---|---|---|---|
| Categories 1–19 | Claude | 584 | 583 | 0 | 1 | 0 |
| Categories 20–38 | Gemini, finished by Claude | 373 | 373 | 0 | 0 | 0 |
| **Total** | | **957** | **956** | **0** | **1** | **0** |

- **These numbers come from one clean, uninterrupted run** of `run_docker_all.sh --reuse` (exit 0) after all fixes were in. Categories 1–19 report `PASS 583 FAIL 0 SKIP 1 of 584`; categories 20–38 report `total=373 PASS=373 FAIL=0 NEG_FAILS=0` in 449 s.
- The only skip is `pdf-reader`, an in-browser viewer (pdf.js) that has no server engine by design.
- Every result comes from the full Docker stack (Postgres, Redis, worker with LibreOffice, Ghostscript, Tesseract and ffmpeg, Spring backend). Nothing was installed on the host OS.
- Each tool went through the real path: backend `POST /api/v1/public/jobs`, then the worker, then the download.

## 2. What "PASS" means

Each tool was:

1. Run with real fixtures through the backend, with the output downloaded.
2. **Deep-checked by content**, not just by HTTP status:
   - PDFs opened with PyMuPDF (pages, text, passwords).
   - Images opened with Pillow, with size and pixel checks.
   - QR and barcodes decoded back to the original payload.
   - ZIP, TAR, DOCX, XLSX, PPTX and ODF checked structurally.
   - JSON checked for no NaN and no placeholders.
   - CSV results checked against known values; for example, pivot by city gives Siem Reap = 144.
3. **Negative-checked**: bad input must give a clean 4xx with an `errorCode`, never a 500.

## 3. Product bugs found and fixed (root cause)

| # | Area | Symptom | Root cause | Fix | Proof |
|---|---|---|---|---|---|
| 1 | Backend `GlobalExceptionHandler` | Wrong content type or broken multipart returned 500 | No handler for these exceptions | 415 `UNSUPPORTED_MEDIA_TYPE` and 400 `INVALID_MULTIPART` | Negative checks |
| 2 | Worker `svg-to-pdf` | Failed without CairoSVG | Hard dependency on CairoSVG | Validate the SVG, then fall back to PyMuPDF | PASS |
| 3 | Worker `svg-to-png` / `svg-to-jpg` | Same as #2 | Same as #2 | Shared `svg_to_png_bytes` helper | PASS |
| 4 | Worker chart PNG output | Same as #2 | Same as #2 | Uses the helper from #3 | PASS |
| 5 | Worker `pdf-to-pdfa` | Failed on hosts with a differently named Ghostscript binary | Binary name was hardcoded | `ghostscript_path()`; health reports `needs=ghostscript` | PASS |
| 6 | Worker `ocr-pdf` | Crashed when Tesseract was missing | No availability check | Clean 503 `OCR_UNAVAILABLE`; health reports `needs=tesseract` | PASS |
| 7 | Worker QR validation | Error messages read badly ("Please enter a valid the phone") | String template bug | Grammar fix | PASS |
| 8 | Worker Dockerfile | Image builds failed on slow networks | No apt retries | apt retries and timeout | Build OK |
| 9 | Worker `runner.run_isolated` | `pdf-to-markdown` and `pdf-to-excel` returned 422 on 8-CPU hosts (onnxruntime `std::bad_alloc`) | Native thread pools are sized by CPU count, so their reserved address space exceeded the 2 GB per-job memory cap | One native thread per job (`OMP_NUM_THREADS=1`, etc.); the cap is unchanged | 0/5 before, 5/5 after |
| 10 | `docker-compose.yml` | The suites hit 429 immediately | Prod rate limits (20 jobs/min) could not be overridden locally | `RATE_LIMIT_*` passed through with prod defaults; test scripts wait and retry on 429 | Suites complete |
| 11 | Worker `av_common.run` (all audio/video) | `video-merger-concatenator` failed: "Terminating thread … Resource temporarily unavailable" | ffmpeg filter and decoder threads scaled with CPU count past the memory cap | `-filter_threads 2 -filter_complex_threads 2`, plus `-threads 2` per input | 0/3 before, 3/3 after, and 3x faster; 73/73 worker audio/video unit tests pass |

The full details are in `test-suite/lib/FIXES.md`.

## 4. Changes to your Categories 20–38 script (`run_gemini_tests.py`)

- **Security:** removed a hardcoded real `WORKER_API_KEY`. It is now read from `.env` only. Please rotate that key, because it was in the file.
- A tool crash can no longer abort the whole run; it is now recorded as a FAIL.
- HTTP retry on connection errors and 503 during worker restarts, and wait-and-retry on 429.
- The negative check now runs per tool, before PASS (status `FAIL_NEGATIVE`).

## 5. Notes and open items

- The backend uses prod rate limits by default. Only the local `.env` raises them for testing.
- `.env` must contain `INSTALL_LIBREOFFICE=1` for the 12 office-format tools to work in Docker.
- **Open:** FFmpeg (Gyan.FFmpeg.Essentials) was installed on the host OS via winget during your session. It is not needed, because Docker has ffmpeg. We are waiting on the user to decide whether to uninstall it.
- Fixes 9–11 and this report are **not committed yet**; the user will decide.

## 6. How to reproduce

```
bash test-suite/run_docker_all.sh --fresh     # build + start stack + run both suites
bash test-suite/run_docker_all.sh --reuse     # run both suites on a running stack
```

The reports are `test-suite/reports/claude_report.md` and `test-suite/reports/gemini_report.md`.
