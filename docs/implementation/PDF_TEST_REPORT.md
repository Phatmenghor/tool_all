# ShadowTools — PDF Test Report

Updated: 2026-12-02

| Suite | Command | Result | Scope |
| --- | --- | --- | --- |
| Backend | `mvn -o clean test` | PASS (`34/34`, 0 failures, 0 skipped) | Flyway `V1`–`V20`, `CatalogApiTest` (EN/KH), `JobApiTest`, `AccountContentApiTest`, `PdfPlatformSecurityTest` (207-engine parity), `ToolUsabilityTest` |
| Python Worker | `.venv/bin/python -m pytest -q` | PASS (`75 passed, 1 skipped`) | All 207 worker engines + `test_khmer_ocr_with_khm_lang` + `test_signature_verification.py` (5 PKCS#7/X.509 tests). The 1 skip is `test_convert_info.py:99` because LibreOffice is installed. |
| Frontend Typecheck | `npx tsc --noEmit` | PASS | Full Next.js 16 + TypeScript codebase |
| Frontend Unit Tests | `npm test` | PASS (`49/49` across 7 files) | Client PDF engines, manifest parity, `ToolWorkspace`, `OptionsForm`, `FileDropzone`, middleware |
| Frontend i18n | `npm run i18n:check` | PASS (`115` keys) | `en.json` and `kh.json` parity |
| Frontend Build | `npm run build` | PASS | `prebuild` manifest (`5` client engines) + Next.js 16.4.6 Turbopack production build |
| Live E2E (`verify_187_live.py`) | Python `httpx` | PASS (`187/187`, `0` failed) | All 182 `SERVER_PYTHON` jobs + downloads validated + 5 `CLIENT_SIDE` SSR/API checks + `8/8` concurrency + security (`400`/`400`/`404`) + AI hidden (`404`/`409`) |
| Browser QA | Headless Chromium | PASS | Desktop (`1440x900`) & Mobile (`375x812`), Light & Dark, EN & KH across `/categories`, `/tools`, `/ocr-pdf`, `/summarize-pdf` (`404`), and all 5 `CLIENT_SIDE` tools |
