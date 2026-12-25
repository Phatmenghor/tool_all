# Verification report

## Current status (2026-12-25)

Branch `development`, local only (nothing pushed or committed by Claude). Only commands run in this session are reported.

| Area | Result |
|---|---|
| Active tools | 3,504 in the live database (migrations V1-V71 applied). Developer subcategories (tools placed directly in each): Data Generators 588, API 572, Color 389, Encryption & Hashing 283, UUID & ID 280, Encoding 273, SQL 255, JWT 244, YAML 144, Nginx 115, XML 104, JSON 103 |
| Frontend | `tsc --noEmit` clean; `eslint src --max-warnings 0` clean; `prettier --check .` clean; `i18n:check` 4,508 keys; `vitest run`: 252 files, 5,620 tests, 0 failures |
| Backend | `mvn -o test`: 451 tests, 0 failures |
| Real Chrome, 4 variants each (desktop EN light, desktop KH dark, phone EN dark, phone KH light) | JWT 1,012/1,012; UUID 1,124/1,124; API 2,226 + rerun of 21 failing tools 84/84; Encoding rerun 80/80; Crypto 1,104 + reruns (PGP file and both PQ validators 12/12); Color 1,548 + rerun 8/8; Data Generators 2,344/2,384 then rerun of the 40 failures 52/52 |
| SQL on real engines | PostgreSQL 16 109/110, MySQL 8 102/103, MariaDB 11 94/103 (8 samples use MySQL-8-only syntax), SQLite 7/7; SQL Server parse-only; Oracle not run. See `docs/SQL_DATABASE_VERIFICATION.md` |
| Generated code | JS/TS/JSON/YAML always syntax-checked; other languages where the toolchain was available. See `docs/GENERATED_CODE_VERIFICATION.md` |

Fixed in this stretch (each with a regression test): file dropzone rejecting every file when accept was `*/*` or MIME-only; Encoding file/detector tools opening without an input pane; Color tools whose CSS-colour field was hex-only; phone layout where stacked editors covered Run; ML-DSA/SLH-DSA validator and PGP file examples missing keys; 13 Data Generators examples picking formats the tool does not allow; Brotli and Zstd decompression (now bundled, lazy-loaded).

Honest limits:
- Zstd compression needs a native browser stream and shows a clear error; Zstd decompression and Brotli both ways work.
- Brotli decode temporarily swaps `globalThis.Uint8Array` for its size guard; it is restored in `finally` and was tested with a 40 MiB bomb, but only in Node, not hand-checked in Chrome beyond the matrix run.
- Data Generators: WebP writer is hand-written (limited colours); mp4/webm need WebCodecs and were not exercised in Node; PDF text is Latin-only; Khmer name data is composed from a glossary and needs a native speaker's review; avatars are procedural.
- The browser matrix checks that each tool runs its sample and produces a result in all four variants; it does not judge every output's content. Content correctness is covered by the unit tests, captured expected outputs and the SQL/generated-code checks above.
- Oracle and SQL Server SQL were not executed. PHP and PowerShell generated code is parse-checked only.
- Open security items from the earlier review are unchanged: `/actuator/prometheus` public, no login lockout, regex tester can freeze on a bad pattern, CORS `*`.
- Dev passwords are in tracked YAML/.env by the owner's decision; the repository is public, so rotate them before any real deployment.

---

## Earlier report (2026-12-23, first 292 tools)

Date: 2026-12-23, macOS (16 GB), Docker Desktop. Branch `development`, local only (nothing pushed).
Only results of commands run in this session are given. Anything not run or only partly run is marked.

## Result in one table

| Area | Result |
|---|---|
| Tools | 292 in the catalog: 291 run in the browser (`CLIENT_SIDE`), 1 is the free-api playground (`SERVER_API`). Worker pipeline removed. |
| Frontend tests | `npx vitest run`: 122 files, 1,524 tests, 0 failures |
| Frontend type check | `tsc --noEmit`: clean |
| Frontend lint | `eslint src`: 0 errors, 172 warnings (down from 244) |
| Frontend production build | Docker build of the frontend succeeded (includes type check) |
| Backend tests | `mvn test` in `shadowtools/backend`: 148 tests, 0 failures, 0 errors, 0 skipped, exit 0 |
| free-api tests | 245 tests, 0 failures (run earlier in this work, before the tool-page changes; free-api code was not changed since) |
| Stack | postgres, redis, resource-storage, backend, frontend, free-api all healthy; migrations V1-V55 applied; backend log has no errors |
| Page-load sweep | headless Chrome, all 292 tool pages, desktop 1280 light and phone 375 dark: 584 loads, 0 problems (HTTP 200, workspace rendered, no console or server errors, no error screen, no horizontal overflow). Run twice, the second time on the final rebuilt stack. |
| Per-tool result check | all 291 client tools: sample input or the repo's own fixture (`shadowtools/testing`), Run, wait for a result. 269 passed automatically; the other 22 were checked one by one (see below): 21 worked once required options were filled, 1 real bug found and fixed |

## What was built and changed

- **Workspace** (`frontend/src/workspace/`, guide `docs/WORKSPACE.md`): one full-screen workspace for every browser tool: resizable panes, flip, focus mode, options popover, status bar, phone tabs and bottom sheet, tree/table/diff/report/file views, share links, remembered options and layout, recent tools, local result history, send-to-another-tool. Layouts are inferred from the catalog, so a tool needs no screen code.
- **Tool families** (screens registered per family): JSON and developer, text/CSV/security, calculators/units/date-time/color/QR, PDF/office/archive (page grid, big preview, before/after sizes, zip tree), image studio (dark stage, compare, crop box, filmstrip), audio and video studio (player, trim timeline).
- **Usage tracking:** one record per intentional tool opening (guest or user, tool, time; no inputs, files or results), deduplicated by open id and a 5 s repeat window, never blocks the tool.
- **Backend APIs** (body-only POST, no path or query parameters): public `track`, `popular`, `trending`; admin `create`, `get`, `all`, `update`, `delete`, `delete-all` (needs `confirm`), `export` (CSV), `stats`. Contract: `docs/api/tool-usage.md`. Migration V54.
- **Admin portal:** Tool usage logs page (server-side search, sort, paging, filters, details, create/edit/delete, delete matching, CSV export) and a dashboard from real rows (totals, daily registered/guest chart, popular, trending, by catalog, recent). Test records are excluded unless switched on. Home page popular and trending lists come from real usage.
- **Cleanup:** worker service, jobs module, engine registry, stale seeds, `/public/jobs` and `/account/jobs/all`, unused dependencies and about 15 MB of OCR data removed (migration V55; the dropped jobs table was backed up first). Legacy tool page, server-upload code, unused PDF placers and about 35 other dead files removed. Office and HEIC previews now convert in the browser. The account history page now shows the on-device result history.
- **PowerPoint to Images** moved to the browser (V52, V53).
- **Dependencies:** compatible updates applied (lockfile). Major jumps (eslint 10, jsdom 31, framer-motion 15, `@types/node` 26) deliberately not taken.
- **Adding more tools:** `docs/ADD_A_TOOL.md` and `src/workspace/__tests__/new-tool-contract.test.ts` (fails if a slug has no engine, is listed twice, is missing from the manifest, or uses the legacy page).
- **Khmer, themes, responsive:** about 60 new i18n keys plus a parity test (en and kh keys match); fixed unreadable contrast chips, a 13 px header overflow at 375 px in Khmer, a clipped Focus button and collapsed pane labels at 768 px.

## Usage and admin API check (live stack, admin token)

No token: 401. Create, get, update, delete all work; a deleted row returns 404. List with search, test filter, sort and paging works; an invalid `sortBy` returns 400. Stats return real counts and a 7-entry daily series. CSV export downloads with the documented columns. `delete-all` without `confirm` returns 400. Public track: first open recorded, same open id `DUPLICATE`, unknown tool `UNKNOWN_TOOL`, empty body 400. Opening a tool in the browser creates one `DIRECT` row.
My own page sweeps wrote about 2,700 guest rows; they were backed up (`backups/shadowtools-tool_usage_logs-*.sql`, git-ignored) and soft-deleted so the dashboard starts clean.

## The 22 tools the automatic check could not confirm

For each, the output file or result was produced and inspected (page counts, rotation, encryption, image dimensions, rows):
delete-pdf-pages, extract-pdf-pages, rearrange-pdf-pages, rotate-pdf, sign-pdf, unlock-pdf, protect-pdf, watermark-pdf, add-page-numbers, jpg-to-pdf, png-to-pdf, vcard-qr-generator (QR decodes to a valid vCard), password-entropy (71.5 bits for 62^12), file-checksum-verifier, filter-csv-rows, sort-csv-rows: all work; the check had not filled required options (page list, password, column) or looked for a Download button the tool does not have.
barcode-generator, wifi-qr-generator, barcode-scanner, qr-code-scanner, word-to-html: work (detector false negatives).
**excel-to-json: real bug fixed** (formula cells without a cached value came out as an escaped JSON string; now the cached value or the `=formula`), with a regression test.

## Defects fixed during this work

Docker frontend build failure (renamed constant in the manifest script); free-api running with the wrong profile; free-api docs showing "API unavailable"; excel-to-json formula cells; duplicate `inlineOptions` type after merging families; broken account history page and server-only previews after the worker removal; Khmer, contrast and responsive issues listed above; `json-to-prisma-schema` emitting two `id` columns when the data already had an `id`.

## Genuine limitations and not verified

- **Not a full manual matrix.** Every tool was loaded at desktop and phone width and its result was checked, but not every tool was hand-checked at tablet width, in Khmer, and in both themes. Family agents looked at screenshots of about 50 tools across all families at 375, 768 and 1280 in light and dark, English and Khmer. There was no real phone or tablet test, and only Chrome was used (no Safari or Firefox).
- **Audio and video:** the studio screens were built and checked by their agent; I did not re-run every codec path. Video tools that rely on in-browser ffmpeg depend on the browser; treat large files as untested.
- **Engine and catalog text stays English in Khmer:** option and field labels without a Khmer value, how-to and FAQ text from the backend catalog, engine result sentences and error messages (for example "Saved 91%"), and a few aria-labels. This needs catalog migrations with Khmer text, not frontend changes.
- **Security tools:** the SSH key generator engine reports a key as passphrase-protected without encrypting it with the passphrase; the passphrase box is hidden so the tool does not claim protection it does not give. The AES and vault demo password is cleared on open.
- **PDF:** the page-thumbnail hang seen once by an agent could not be reproduced in 24 further runs (including 100-page files); no root cause found. Cancel stops waiting but the engine cannot be aborted mid-run. Features of the old PDF page that no tool used (crop, header/footer, overlay image, text placer, form fields) were not ported.
- **Office preview:** PowerPoint, Word and Excel previews are drawn in the browser, so fonts, charts and effects can differ from LibreOffice. A deck generated with pptxgenjs showed "no slides" in the PowerPoint tools (cause not found; the repo's own deck works).
- **free-api:** signed-in My API Keys and Dashboard flows and the admin free-api panel were not tested. Findings not fixed: the Khmer UI shows the English "Please sign in to continue.", the "Search endpoints" accessible name stays English, signed-out `fetchKeys` logs a 401 to the console.
- **Lint:** 172 warnings remain, mostly React hook rules (`set-state-in-effect`, `refs`, `immutability`) that need behavioural rewrites.
- **External image and video providers** (movie backend, PeerTube): not tested; no credentials or running movie stack.
- **Backend dependency versions:** the update check produced no output, so I did not upgrade the backend.
- The `legacy` flag in `src/workspace/registry.ts` and its test assertions can still be removed (kept so other tests did not need changing).

## Frontend standardization round (2026-12-23)

- Prettier added and applied to the whole frontend; standards in `docs/FRONTEND_STANDARDS.md`, component list in `docs/UI_KIT.md`.
- Services/thunks/models for every feature, thin pages, shared kit replaces raw form elements, ~700+ strings moved to `en.json`/`kh.json` (parity and used-keys tests).
- Checks on the merged result: `tsc` clean, 1,546 frontend tests pass, eslint 0 errors, production Docker build OK, page-load sweep of all 292 tools (desktop + phone) 584 loads / 0 problems.
- Bug found by the rebuilt site only (not by unit tests) and fixed: six components using the i18n hook were missing `"use client"` and crashed server rendering with a 500.
- Not re-done this round: per-tool result check, hand checks in Khmer/tablet/dark, backend tests (backend unchanged).
- Known leftovers: some tool-specific English in assist panels, `humanize()` labels in row detail, a few raw buttons in `tools-explorer`, `app/global-error.tsx` raw button (intentional), `AppCodeEditor` overlay kept in workspace.

### Final numbers for the standardization round (final build)

- `tsc` clean; `eslint src`: 0 errors, 0 warnings; Prettier clean; 1,550 frontend tests (127 files) pass, including the new guards: en/kh parity, used-keys, and "use client" directive.
- Page-load sweep, all 292 tools, desktop + phone: 584 loads, 0 problems.
- Per-tool result check on the final build: 269 of 291 pass automatically; the other 22 (PDF tools needing a page list or password, scanners, CSV filter/sort, QR generators, checksum, entropy, word-to-html, excel-to-json) are the same 22 that were investigated by hand earlier and found to need options/inputs the script does not fill, plus the excel-to-json formula bug that was fixed. They were not individually re-checked by hand after the refactor.
- Fixed this round: six server-rendered components using the i18n hook without `"use client"` (500 error); Docker image now lets the app user write `.next/cache` (EACCES errors gone).
- Shared-UI additions: AppTabs, AppTable, AppTooltip, AppPopover, AppSelect parts, AppSwitch, AppIconButton, AppToggleButton, AppSearchInput, AppFileInput, slider/checkbox/colour props.
- Remaining English: thrown error messages inside the PDF/office/engine code (`src/tools/pdf|engines|office`, ~50 lines) and catalog/engine-provided text.
- Remaining by design: `app/global-error.tsx` raw button; `AppCodeEditor` overlay editor stays a workspace component; ~120 lint rules suppressed with a one-line reason (React Compiler false positives or intentional reset-on-input patterns).
- Not re-done: backend tests (backend unchanged), hand checks in Khmer/tablet/dark for every tool, real phone/Safari/Firefox.

## Final pass (final build, 2026-12-23)

- Merged: translated engine messages (712 `engineErrors.*` keys), hand verification of 22 tools (2 bugs fixed), Khmer/tablet/dark pass (catalog-text lookup, select truncation). `tsc`, `eslint --max-warnings 0`, Prettier clean; 1,559 frontend tests (130 files) pass.
- Page-load sweep, 292 tools, desktop-light + phone-dark: 584 loads, 0 problems.
- Per-tool result check (browser, sample or fixture + action button): 287 of 291 pass, 0 console errors. The 4 others: `barcode-scanner` and `qr-code-scanner` (hand-verified PASS with real codes), `json-to-excel` and `json-to-pdf` (my script missed their Run button; a manual run produced a valid .xlsx and .pdf).
- Re-checks after rebuild: `excel-to-json` sheet `Nope` -> "No sheet called 'Nope'. This workbook has: Sales, People."; `filter-csv-rows` city equals `Kampot` keeps Dan. Both PASS.
- Khmer spot check (12 tools x 6 viewport/theme combos): 0 overflow, 0 console errors. Option labels are now Khmer. Still English in Khmer: some field labels not in the catalog lookup (e.g. "Security", "Password", "Area"), supplied example text (names, cities), and guide sentences that embed English option names (backend seed `tool-content-seed.json`/V51). The full per-tool Khmer list is in `docs/KHMER_TABLET_DARK_REPORT.md`; the 123 "re-check" tools there were not all re-run.
- Known: image editor at 768 wide has a 4th tab cut off at the edge (scrolls); about 10 catalog-text lookups collide on case-only variants.
- Not done: real phone/Safari/Firefox testing; backend tests not re-run (backend unchanged); pushing (left to the owner).
