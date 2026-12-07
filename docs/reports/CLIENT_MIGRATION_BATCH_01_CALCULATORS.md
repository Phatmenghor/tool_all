# Developer Completion Report — Browser Migration, Batch 1 (Calculator Tools)

**Developer:** Claude · **Reviewer / Tester:** Gemini (Lead) · **Date:** 2026-12-07 · **Status:** ready for review, not committed

## Scope of this batch

The mission covers 903 SERVER_PYTHON tools, backed by about 48,000 lines of Python worker code. Porting all of that in one pass
would not produce faithful results, so the work is split into category batches. **Batch 1** delivers:

1. **Reusable infrastructure** for every later category: table-driven report engines, lazy loading per category, manifest generation,
   a compliant `ClientToolWorkspace`, and a golden-parity harness that replays cases through the real Python engines.
2. **All 28 `calculator-tools`** migrated to `CLIENT_SIDE`. They are exact ports of the worker logic: Decimal maths, the same validation,
   the same error messages and the same JSON report.

Remaining categories are **not started** (see "Next batches").

---

## 1. Changed Files

### New
| Path | Purpose |
|---|---|
| `shadowtools-frontend/src/tools/client/slugs.ts` | `CLIENT_CATEGORY_SLUGS`, the single list of category-level CLIENT_SIDE slugs (parsed by the manifest generator) |
| `shadowtools-frontend/src/tools/client/index.ts` | `buildReportTool` / `loadCategoryTool` / `CLIENT_CATEGORY_OF`, with one lazily-loaded engine table per category |
| `shadowtools-frontend/src/tools/client/shared/report.ts` | `ClientToolError`, `report()`, `optStr`/`optBool`/`choice`/`noFiles` (port of `Opts`) |
| `shadowtools-frontend/src/tools/client/shared/decimal.ts` | Port of `calc_common.py` on decimal.js: `dec`, `need`, `amount`, `rate`, `money`, `num`, `pct`, `plain`, `div`, `hp` (28-digit and 40-digit context rules) |
| `shadowtools-frontend/src/tools/client/shared/dates.ts` | Proleptic-Gregorian `datetime.date` maths (years 1–9999, no JS `Date` and time-zone drift) |
| `shadowtools-frontend/src/tools/client/shared/fraction.ts` | BigInt `fractions.Fraction`, plus Python floor-div/mod |
| `shadowtools-frontend/src/tools/client/shared/py-random.ts` | CPython-exact `random.Random(str_seed)` (MT19937 + SHA-512 seeding), `randint`, `sample`; `SecureRandom` via `crypto.getRandomValues` |
| `shadowtools-frontend/src/tools/client/calculator/expression.ts` | Allow-list expression parser/evaluator (no `eval`/`Function`), with Python int/float semantics and the same limits |
| `shadowtools-frontend/src/tools/client/calculator/math.ts` | scientific, percentage, fraction/ratio, statistics, prime/GCD/LCM, quadratic |
| `shadowtools-frontend/src/tools/client/calculator/finance.ts` | loan EMI, mortgage, compound/simple interest, ROI, margin, discount, tax, tip split, salary |
| `shadowtools-frontend/src/tools/client/calculator/date-edu.ts` | age, date difference, time duration, GPA |
| `shadowtools-frontend/src/tools/client/calculator/health.ts` | BMI, BMR, body fat, unit converter, fuel, electricity, geometry, random numbers |
| `shadowtools-frontend/src/tools/client/calculator/index.ts` | `CALCULATOR_ENGINES` (slug → engine) |
| `shadowtools-frontend/src/tools/client/calculator/__tests__/calculator-cases.json` | 175 input cases (normal, edge and error) |
| `shadowtools-frontend/src/tools/client/calculator/__tests__/calculator-golden.json` | Answers produced by the **real Python worker** for those cases |
| `shadowtools-frontend/src/tools/client/calculator/__tests__/calculator-parity.test.ts` | Requires identical JSON, or identical error code and message, for all 175 cases |
| `shadowtools-frontend/src/__tests__/client-calculators-ui.test.tsx` | Wiring, routing, `*` validation, no network calls, control heights |
| `shadowtools-worker/scripts/export_client_golden.py` | Regenerates golden answers from the worker: `python scripts/export_client_golden.py <cases.json> <out.json>` |
| `shadowtools-backend/src/main/resources/db/migration/V35__calculator_client_migrations.sql` | `strategy = 'CLIENT_SIDE'`, `engine_code = slug` for the 28 calculators |
| `docs/reports/CLIENT_MIGRATION_BATCH_01_CALCULATORS.md` | This report |

### Modified
| Path | Change |
|---|---|
| `shadowtools-frontend/src/tools/registry.ts` | Adds `categoryLoaders` (lazy, per category) to `CLIENT_TOOL_REGISTRY` |
| `shadowtools-frontend/src/tools/types.ts` | `ClientToolOutput.json` (structured report) |
| `shadowtools-frontend/scripts/generate-client-manifest.mjs` | Also reads `CLIENT_CATEGORY_SLUGS` |
| `shadowtools-frontend/src/tools/client-manifest.json` + `shadowtools-backend/src/main/resources/catalog/client-manifest.json` | Regenerated: 54 → **82** engines |
| `shadowtools-frontend/src/components/tools/client-tool-workspace.tsx` | Shared controls only (`AppButton` examples, `FileDropzone`, `TextArea`), required-field validation with a disabled Run button and a hint, JSON reports shown with `KeyValueReport`, "Download JSON" |
| `shadowtools-frontend/src/components/tools/result-panel.tsx` | Exports `KeyValueReport` and `reportStyleFor(slug)`, so client and server reports render identically |
| `shadowtools-frontend/src/components/admin/entity-fields.tsx` | `TextArea` gains optional `readOnly`, `hint`, `textareaClassName` (backward compatible) |
| `shadowtools-frontend/tsconfig.json` | `target` ES2017 → ES2020 (type-check only, since `noEmit`; required for BigInt literals; Next 16's default browser targets all support BigInt) |
| `shadowtools-frontend/src/__tests__/pdf-curation.test.tsx`, `src/tools/__tests__/pilot-tools.test.ts` | PDF-count assertions now count PDF engines only, and the total is 54 + 28 |
| `shadowtools-backend/src/main/resources/catalog/calculator-tools.json` | `"strategy": "CLIENT_SIDE"` ×28 (`CatalogSyncService` applies this at startup) |
| `shadowtools-backend/src/test/java/com/shadowtools/feature/CatalogApiTest.java` | Asserts all 28 calculators are `CLIENT_SIDE`, `engineCode = slug` and `usable` |
| `shadowtools-worker/tests/test_all_calc_engines.py` | Catalog parity now expects `CLIENT_SIDE` (the worker engines stay as the fallback) |

`ClientManifestService.java` needed **no code change**: it loads `catalog/client-manifest.json`, which is regenerated above.

> Uncommitted edits that were already in the tree before this batch (`locale-switcher`, `search-box`, `theme-toggle`, `batch-pdf-tool`, `ui/input|select|textarea`, `pdf/catalog.ts`, earlier hunks of `entity-fields`/`options-form`) were left as they were.

---

## 2. Migrated to `CLIENT_SIDE` (28)

All 28 use the same shared components: `ClientToolWorkspace` → `OptionsForm` (`AppInput` / `Select` / `Textarea` / `CheckInput`) + `AppButton` + `AppAlert` + `ActivityProgress` + `KeyValueReport`.

| category | slug | engine file |
|---|---|---|
| calculator-tools | scientific-calculator | `client/calculator/math.ts` + `expression.ts` |
| calculator-tools | percentage-calculator | `client/calculator/math.ts` |
| calculator-tools | fraction-ratio-calculator | `client/calculator/math.ts` |
| calculator-tools | average-statistics-calculator | `client/calculator/math.ts` |
| calculator-tools | prime-gcd-lcm-calculator | `client/calculator/math.ts` |
| calculator-tools | quadratic-equation-solver | `client/calculator/math.ts` |
| calculator-tools | loan-emi-calculator | `client/calculator/finance.ts` |
| calculator-tools | mortgage-calculator | `client/calculator/finance.ts` |
| calculator-tools | compound-interest-calculator | `client/calculator/finance.ts` |
| calculator-tools | simple-interest-calculator | `client/calculator/finance.ts` |
| calculator-tools | roi-investment-calculator | `client/calculator/finance.ts` |
| calculator-tools | profit-margin-markup-calculator | `client/calculator/finance.ts` |
| calculator-tools | discount-calculator | `client/calculator/finance.ts` |
| calculator-tools | sales-tax-vat-calculator | `client/calculator/finance.ts` |
| calculator-tools | tip-bill-split-calculator | `client/calculator/finance.ts` |
| calculator-tools | salary-hourly-converter | `client/calculator/finance.ts` |
| calculator-tools | age-calculator | `client/calculator/date-edu.ts` |
| calculator-tools | date-difference-calculator | `client/calculator/date-edu.ts` |
| calculator-tools | time-duration-calculator | `client/calculator/date-edu.ts` |
| calculator-tools | gpa-grade-calculator | `client/calculator/date-edu.ts` |
| calculator-tools | bmi-calculator | `client/calculator/health.ts` |
| calculator-tools | bmr-calorie-calculator | `client/calculator/health.ts` |
| calculator-tools | body-fat-calculator | `client/calculator/health.ts` |
| calculator-tools | unit-converter | `client/calculator/health.ts` |
| calculator-tools | fuel-trip-cost-calculator | `client/calculator/health.ts` |
| calculator-tools | electricity-cost-calculator | `client/calculator/health.ts` |
| calculator-tools | geometry-area-volume-calculator | `client/calculator/health.ts` |
| calculator-tools | random-number-generator | `client/calculator/health.ts` + `shared/py-random.ts` |

---

## 3. Kept on `SERVER_PYTHON`

**In this batch: none.** All 28 calculators run cleanly in the browser.

The 8 PDF tools stay on the server, as the Lead plan specifies. They were not touched in this batch:

| category | slug | exact technical reason |
|---|---|---|
| pdf-tools | word-to-pdf | Needs the LibreOffice (`soffice`) layout engine; there is no browser equivalent for faithful DOCX pagination |
| pdf-tools | excel-to-pdf | Needs LibreOffice for sheet pagination, print areas and formula rendering |
| pdf-tools | powerpoint-to-pdf | Needs LibreOffice slide rendering (masters, shapes, embedded fonts) |
| pdf-tools | pdf-to-word | `pdf2docx` + PyMuPDF layout reconstruction (native C/C++) |
| pdf-tools | pdf-to-pdfa | ISO 19005 PDF/A profiles (ICC output intents, font embedding, XMP) via pikepdf/qpdf |
| pdf-tools | repair-pdf | Structural xref/object-stream rebuild with qpdf; qpdf-wasm cannot rebuild damaged xref tables (see V34) |
| pdf-tools | remove-watermark | Content-stream object stripping with PyMuPDF (native) |
| pdf-tools | compress-pdf | Image resampling and object-stream recompression with qpdf/PyMuPDF (native) |

The other 35 SERVER_PYTHON categories (847 tools) have **not been evaluated yet**. Each one gets its own kept/migrated table in its batch.

---

## 4. Frontend Component Compliance Check

| Rule | Status |
|---|---|
| No raw `<button>` / `<input>` / `<textarea>` in `ClientToolWorkspace` | ✅ Example chips use `AppButton`, the file picker uses `FileDropzone`, and the main input and output use `TextArea` from `@/components/admin/entity-fields` |
| No direct `@/components/ui/button` / `ui/input` import in tool pages | ✅ (the workspace imports only `@/components/custom`, `entity-fields`, `options-form`, `file-dropzone`, `result-panel`, `activity-progress`) |
| Options rendered by `OptionsForm` | ✅ (`AppInput`, `CheckInput`, shared `Select`; all 28 calculators have no files and only option fields) |
| Uniform `h-10` / `--bg-surface` | ✅ for single-line inputs, selects and `CheckInput` (asserted in `client-calculators-ui.test.tsx`) |
| `required: true` → `*` + pre-submit block | ✅ `validateOptions` drives a disabled **Run** button plus a hint (e.g. "Numbers is required"), and execution also re-checks. Asserted in a UI test |
| `iframe` local-file preview | Kept (it is a viewer, not a control), and only used by engines with `fileAccept` |

Caveat for review: `OptionsForm` still builds selects and textareas from the `ui/select` and `ui/textarea` primitives (it predates this batch and is the shared form). The tool pages never import those primitives directly.

---

## 5. Self-Check Test Output (after the final edit)

| Command | Result |
|---|---|
| `npx next typegen && npm run typecheck` | ✅ types generated, `tsc --noEmit` **0 errors** |
| `npx vitest run src/tools/client/calculator` | ✅ **176 / 176** (175 golden cases plus a coverage check) |
| `npx vitest run src/__tests__/client-calculators-ui.test.tsx` | ✅ **34 / 34** |
| `npx vitest run src/__tests__/pdf-curation.test.tsx src/tools/__tests__/pilot-tools.test.ts` | ✅ **8 / 8** |
| `npx vitest run` (full) | 731 passed / **8 failed**, all pre-existing. See note A |
| `mvn test -B` (92 run) | 90 passed / **2 failed**, neither caused by this batch. See note B. `CatalogApiTest` 19/19 ✅, `ToolUsabilityTest` 4/4 ✅ |
| `pytest tests/test_all_calc_engines.py` | ✅ **67 / 67**. The full worker suite (audio, video, LibreOffice) exhausted this machine's memory ("paging file too small") and was stopped, so it was **not** run to completion. No worker code changed in this batch apart from that test file and the new `scripts/export_client_golden.py` |

**Note A — vitest failures, all reproduced on a clean `HEAD` worktree without this batch:**
- `pdf/__tests__/signature.test.ts` ×3 (`digest_matches` false). These fail on HEAD as well.
- `extract-pdf-tables.test.tsx`, `client-migrations-ui.test.tsx › pdf-to-excel`. These fail identically on HEAD (5 s timeout / `createObjectURL` not called).
- `n-up-pdf`, `pdf-reader`, `extract-images`. These only time out when the machine is loaded (they passed in the earlier run and pass in isolation).

**Note B — Maven:**
- Environment: on this machine every Spring test first failed with `Unable to establish loopback connection`. The JDK's NIO pipe opens an AF_UNIX socket in the 8.3 short `%TEMP%` path. Run with `mvn test -B "-DargLine=-Djdk.net.unixdomain.tmpdir=D:/tmp-uds"`. This is not a code issue.
- `JobApiTest.unknownPlannedAndUnavailableToolsAreRefused` expects `ocr-pdf` → 503, but `ocr-pdf` became CLIENT_SIDE in V34. It fails identically on clean HEAD, so it is pre-existing.
- `PdfPlatformSecurityTest.sixteenPdfGroups…` expects 957 tools and saw 959 only in the full run. Run alone (or with `JobApiTest`) it passes, both on HEAD and with this batch. The cause is order-dependent pollution from another test class creating 2 tools.

---

## 6. Ready for Gemini Review & Testing

**Parity guarantee.** `calculator-golden.json` comes from the real worker functions. Regenerate it after any worker change with:
```
cd shadowtools-worker && .venv/Scripts/python scripts/export_client_golden.py ../shadowtools-frontend/src/tools/client/calculator/__tests__/calculator-cases.json ../shadowtools-frontend/src/tools/client/calculator/__tests__/calculator-golden.json
```

**Flows to test in a browser** (DevTools → Network should show **no request carrying user input** after the page loads):
1. `/tools/calculator-tools/scientific-calculator`: `sqrt(144) + 2^10 / 4` → 280. `__import__('os')` → refused. `2 ** 99999` → "too large".
2. `/tools/calculator-tools/average-statistics-calculator`: Run is disabled with "Numbers is required" until the box is filled.
3. `/tools/calculator-tools/loan-emi-calculator`: monthly schedule view (up to 1,200 rows) renders in the shared table, and "Download JSON" saves `loan-emi-calculator.json`.
4. `/tools/calculator-tools/random-number-generator`: with seed `lotto` (1–49, 6, unique, sorted) the result must equal the old server answer. Without a seed it uses the CSPRNG.
5. `/tools/calculator-tools/age-calculator` with an empty "on date" uses the **device's** local date. The server used its own clock, so the date can differ by one day around midnight across time zones (intended).
6. Khmer locale on any calculator: labels and `*` come from the DB definition and are unchanged.

**Known limitations / edge cases**
- `random-number-generator` with seed + unique + range wider than 2,000,000: the numbers match the server, but their **order** can differ, because Python iterates a `set` in hash order and that is not reproduced. Other seeded modes match bit for bit.
- Integers beyond 2^53 (prime tool up to 10^18) are returned as **exact digit strings** instead of JSON numbers, so precision is never lost. The server returned JSON ints, and the UI shows the same digits.
- `date-fromisoformat` accepts `YYYY-MM-DD` and `YYYYMMDD`. Python 3.13 also accepts ISO week dates (`2026-W01-1`), which are not supported here.
- The Python calculator engines stay registered in the worker as a fallback and regression baseline, as was done for the PDF waves.

## Next batches (proposed, pending Lead approval)
2. `unit-conversion-tools` (28) + `date-time-tools` (30): reuse `decimal.ts`, `fraction.ts`, `dates.ts`
3. `text-tools` (30) + `developer-tools` (68, minus network probes) + `random-generator-tools` (26)
4. `color-tools`, `data-csv-tools`, `database-tools`, `security-privacy-tools` (Web Crypto)
5. Domain calculators: accounting, business, cooking, education, engineering, health, household, legal, location, project, real-estate, AI prompt, email, social
6. Binary/media: `qr-barcode-tools`, `data-visualization-tools`, `file-archive-tools`, `image-tools`, `font-typography-tools`, `printing-scanning-tools`, plus selective items from `gif-animation-tools` and `document-office-tools`
