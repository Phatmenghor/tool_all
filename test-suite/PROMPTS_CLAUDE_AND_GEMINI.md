# ShadowTools 50/50 Full Testing, Result Verification & Auto-Fix Prompts (Claude + Gemini)

- **Workspace:** `D:\Development\tool_all`
- **Shared Test Suite Folder:** `D:\Development\tool_all\test-suite\`
  - Sample input data: `D:\Development\tool_all\test-suite\fixtures\`
  - Verified sample outputs: `D:\Development\tool_all\test-suite\outputs\`
  - Reusable test runners: `run_claude_tests.py` & `run_gemini_tests.py`
  - Reports: `D:\Development\tool_all\test-suite\reports\`
- **Live Services:**
  - Frontend: `http://localhost:4000`
  - Backend: `http://localhost:8081`
  - Worker: `http://127.0.0.1:8090`

---

## Prompt 1 — Give this to **Claude** (First 50%: Categories 1–19)

```text
Work inside D:\Development\tool_all.
You are assigned 50% of the platform (Categories 1–19):
pdf-tools, image-tools, developer-tools, text-tools, file-archive-tools, document-office-tools, data-csv-tools, qr-barcode-tools, calculator-tools, date-time-tools, unit-conversion-tools, random-generator-tools, color-tools, font-typography-tools, gif-animation-tools, seo-website-tools, security-privacy-tools, data-visualization-tools, social-media-tools.

Do NOT modify or test Categories 20–38 (Gemini is handling those in parallel).

Your job:
1. Create/reuse sample test data in D:\Development\tool_all\test-suite\fixtures\ (sample PDFs, watermarked PDF, PNG/JPG/SVG/WEBP, JSON, CSV, TXT, ZIP, etc.) so all tests can be re-run anytime.
2. Fetch every tool in your 19 categories from the live backend (http://127.0.0.1:8081) and inspect each tool's definition (files, options, output type, strategy).
3. Write a reusable test & verification script at D:\Development\tool_all\test-suite\run_claude_tests.py that tests EVERY tool in your 19 categories end-to-end against http://127.0.0.1:8081 and http://127.0.0.1:8090 AND deeply verifies the actual result:
   - PDF outputs: open with PyMuPDF, verify page_count > 0, no corruption, and verify content matches what the tool claims (e.g. remove-watermark actually removed watermark text, merge-pdf combined pages, split-pdf split pages, protect/unlock works, extract-pdf-text returns real text).
   - Image/GIF/QR outputs: open with Pillow, verify valid format, non-zero dimensions, and readable QR/barcode where applicable.
   - Archive/Office/Data outputs: open ZIP/DOCX/XLSX/CSV/JSON and verify valid structure, non-empty rows/files, and valid schema.
   - Text/JSON/Calculator/Color/SEO/Security responses: verify JSON parses cleanly, required result fields are present and accurate, and values are not empty/placeholder/NaN.
   - Negative check: missing/invalid input returns a clean 4xx structured error (no 500 crash).
   - Save sample verified outputs under D:\Development\tool_all\test-suite\outputs\claude\ for inspection.
4. Whenever any tool fails, crashes with 500, returns a silent no-op/corrupt result, or is missing on the worker/backend:
   - Fix the root cause in shadowtools-worker / shadowtools-backend / shadowtools-frontend (only for your 19 categories).
   - Restart the affected local service if needed and re-run the test + result verification until it passes.
5. Save a detailed verification report (passed/failed/fixed counts, per-category table, and exact verification proof for fixed tools) to D:\Development\tool_all\test-suite\reports\claude_report.md, and ensure D:\Development\tool_all\shadowtools-worker\.venv\Scripts\python.exe D:\Development\tool_all\test-suite\run_claude_tests.py exits 0 cleanly on re-run.
```

---

## Prompt 2 — Give this to **Gemini** (Second 50%: Categories 20–38)

```text
Work inside D:\Development\tool_all.
You are assigned 50% of the platform (Categories 20–38):
accounting-invoicing-tools, business-ecommerce-tools, printing-scanning-tools, project-productivity-tools, education-career-forms-tools, location-geography-tools, real-estate-tools, engineering-science-tools, health-fitness-tools, cooking-recipe-tools, audio-tools, video-tools, database-tools, system-admin-tools, api-integration-tools, email-communication-tools, household-daily-life-tools, ai-prompt-utilities, legal-compliance-tools.

Do NOT modify or test Categories 1–19 (Claude is handling those in parallel).

Your job:
1. Create/reuse sample test data in D:\Development\tool_all\test-suite\fixtures\ (sample audio/MP3/WAV, video/MP4, SQL, JSON, CSV, HTML, TXT, etc.) so all tests can be re-run anytime.
2. Fetch every tool in your 19 categories from the live backend (http://127.0.0.1:8081) and inspect each tool's definition (files, options, output type, strategy).
3. Write a reusable test & verification script at D:\Development\tool_all\test-suite\run_gemini_tests.py that tests EVERY tool in your 19 categories end-to-end against http://127.0.0.1:8081 and http://127.0.0.1:8090 AND deeply verifies the actual result:
   - Audio/Video outputs: verify with ffprobe/file header that output is valid non-empty media with duration > 0 and expected format/codec.
   - File/PDF/Invoice/Form/CSV/SQL outputs: open and verify valid structure, non-empty content, valid SQL/CSV/PDF/JSON formatting.
   - Calculation/Business/Engineering/Health/Real-Estate/Accounting/Compliance JSON/text responses: verify JSON parses cleanly, math/fields are valid (no NaN/null/empty/placeholder), and output matches input options.
   - Negative check: missing/invalid input returns a clean 4xx structured error (no 500 crash).
   - Save sample verified outputs under D:\Development\tool_all\test-suite\outputs\gemini\ for inspection.
4. Whenever any tool fails, crashes with 500, returns a silent no-op/corrupt result, or is missing on the worker/backend:
   - Fix the root cause in shadowtools-worker / shadowtools-backend / shadowtools-frontend (only for your 19 categories).
   - Restart the affected local service if needed and re-run the test + result verification until it passes.
5. Save a detailed verification report (passed/failed/fixed counts, per-category table, and exact verification proof for fixed tools) to D:\Development\tool_all\test-suite\reports\gemini_report.md, and ensure D:\Development\tool_all\shadowtools-worker\.venv\Scripts\python.exe D:\Development\tool_all\test-suite\run_gemini_tests.py exits 0 cleanly on re-run.
```
