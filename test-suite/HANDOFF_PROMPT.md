# Hand-off: finish the full tool verification (all 38 categories)

Paste everything below the line into Claude Code (or another coding agent) on the second computer, inside the cloned repo.

---

You are continuing a verification job on the ShadowTools repo. Work in the repo root (the folder that contains `shadowtools-backend`, `shadowtools-worker`, `shadowtools-frontend`, `test-suite`). Check out the branch `test/full-tool-verification` first (`git fetch && git checkout test/full-tool-verification`).

## Rules (do not break these)
- **Do not install anything on the operating system.** No winget/choco/apt/brew/MSI installers. Native programs (LibreOffice, Ghostscript, Tesseract eng+khm, libcairo, ffmpeg/ffprobe) come only from the worker's Docker image. Python libraries go in `shadowtools-worker/.venv` via pip; JS libraries via npm. Licences: MIT / Apache / ISC / BSD only.
- Never print or commit secrets. The worker key is read from the root `.env` (`WORKER_API_KEY`); never paste it into code.
- Do not modify DB migrations V1–V36. Never delete or weaken the Python worker engines.
- Do not commit until the user asks.

## 1. Start the services
1. `.env`: copy `.env.example` to `.env` if it does not exist, and fill in the secrets (ask the user for the values; do not invent production secrets).
2. Postgres + Redis: `docker compose -f docker-compose.yml -f docker-compose.windows.yml up -d postgres redis` (on macOS/Linux, drop the windows override and publish the ports yourself if needed).
3. Worker in Docker, with every native tool:
   `INSTALL_LIBREOFFICE=1 docker compose -f docker-compose.yml -f docker-compose.windows.yml build worker`, then `... up -d worker`. It listens on `127.0.0.1:8090`. The Dockerfile already retries flaky Debian downloads; if the build still fails on the network, re-run it (layers that finished are cached).
   Check: `curl http://127.0.0.1:8090/health` – every tool, including `word-to-pdf`, `pdf-to-pdfa`, `ocr-pdf` and the `audio-*` / `video-*` tools, must report `true`.
4. Backend: `scripts\run-backend.cmd` (Windows) – it loads `.env`. On Windows with JDK 25, if startup fails with `Unable to establish loopback connection` (from `GoogleTokenVerifierImpl` / `HttpClient`), set `JAVA_TOOL_OPTIONS=-Djdk.net.unixdomain.tmpdir=<repo>\data\jdk-uds` (create the folder) and start it again. Check: `curl http://127.0.0.1:8081/api/v1/public/tools/merge-pdf` returns 200.

## 2. Run both suites (each must exit 0)
Use the worker's venv Python (`shadowtools-worker/.venv/Scripts/python.exe` on Windows, `.venv/bin/python` elsewhere; create it with `pip install -r shadowtools-worker/requirements.txt` plus `httpx` if missing).

- Categories 1–19 (584 tools): `python test-suite/run_claude_tests.py` → writes `test-suite/reports/claude_report.md` + `claude_results.json`. Use `--workers 6` for speed, `--only a,b` / `--category x` to re-check single tools.
- Categories 20–38 (373 tools): `python test-suite/run_gemini_tests.py --workers 6` → writes `test-suite/reports/gemini_report.md`.

## 3. Where things stood when this was handed off (2026-12-08)
- **Categories 1–19:** 569 PASS, 0 FAIL, 15 SKIP. The 15 skips are exactly the tools that need LibreOffice (12 office conversions), Ghostscript (`pdf-to-pdfa`) and Tesseract (`ocr-pdf`) – they were run against a worker without those programs and correctly answered a clean HTTP 503. With the Docker worker they must PASS. `pdf-reader` is a browser-only viewer and stays SKIP by design.
- **Categories 20–38:** the run reached 300/373 with 255 PASS and 45 FAIL before it was stopped. The 45 failures are most likely the `audio-tools` / `video-tools`, because that worker had no ffmpeg – confirm on the Docker worker. Anything still failing there is real and must be fixed.
- Product fixes already made (details and proof in `test-suite/lib/FIXES.md`): backend 415/400 instead of 500 for non-multipart / broken uploads; svg-to-pdf, svg-to-png, svg-to-jpg and chart PNG output render without Cairo (PyMuPDF fallback, unsafe SVG still refused); pdf-to-pdfa finds `gswin64c`; pdf-to-pdfa / ocr-pdf report honest `/health`; QR validator message grammar; Dockerfile apt retries. `run_gemini_tests.py` was hardened: a crash or timeout in one tool no longer kills the run, service restarts are waited out, and every tool now gets its own negative (bad-input → structured 4xx) check.

## 4. Your job
1. Start the services as above (Docker worker with LibreOffice).
2. Run both suites. For every FAIL: decide whether the tool or the test input is wrong. Fix real bugs at the root cause in `shadowtools-worker` / `shadowtools-backend` / `shadowtools-frontend`, add a regression test where the worker has a test file for that category, restart the affected service, and re-run that tool (`--only <slug>`) until it passes. Fix wrong test inputs in `test-suite/lib/claims.py` (`OVERRIDES` + a `CLAIMS` check that proves the output content) or in `run_gemini_tests.py`.
3. Record every product fix in `test-suite/lib/FIXES.md` (categories 1–19) or `test-suite/lib/GEMINI_FIXES.md` (20–38): symptom, root cause, change, proof.
4. Finish with a clean full run of **both** scripts (exit code 0 each) and make sure `test-suite/reports/claude_report.md` and `test-suite/reports/gemini_report.md` are written.
5. Also run the worker's own tests inside the Linux container (where every native binary exists): `docker compose ... exec worker python -m pytest -q` (or `docker run` with the tests mounted), and report any failure.
6. Report back: pass/fail/skip per category for both halves, every fix made, and anything not verified.
