# Multi-file PDF tools + global workspace UX overhaul — PR summary

## Status at a glance
| Gate | Result |
|---|---|
| Worker pytest (new `test_multifile_pdf.py`) | 25 passed |
| Worker regression (page tools 13, api security 11, runtime 6, convert info 11 + 1 skipped, security/stamp 9, signatures 5, office 26, phase2 6, requirements audit 2); full collection 2174 tests | passed |
| `test_all_pdf_engines.py` | 9 passed, 2 failed, both environmental: Ghostscript missing (pdf-to-pdfa) and Khmer OCR data missing. They fail the same way without multi-file input. |
| Frontend `npx tsc --noEmit` | clean |
| `npm run i18n:check` | 586 keys verified (en/kh in sync) |
| `npx vitest run` | 69 files, 469 tests passed (16 new in `multi-file-ux.test.tsx`) |
| `npm run build` | compiled; `/[slug]`, `/admin/tools`, `/admin/tools/[slug]`, `/admin/tools/[slug]/edit` present |
| Live smoke (Playwright, real worker, desktop 1440 and mobile 390) | 16 runs, all OK, horizontal overflow 0 px, no page errors |
| **Backend `mvn test`** | **NOT RUN.** No Maven or Java 25 on your VM, and Maven Central is blocked from my cloud workspace. Tests are written and brace-balance checked only. **Please run `mvn test` before merging.** |

## Worker (`shadowtools-worker`)
- `app/tools/_common.py`: `multi_file(fn, accept, mode, folders, zip_name)`.
  - One file runs the original tool untouched, so single-file output is unchanged (`report_compressed.pdf`, a single image, native JSON).
  - Several files are each processed alone and returned as ONE zip, or ONE combined JSON for verify-pdf-signature (`{files:[...], summary:{total,succeeded,failed}}`).
  - Output names are unique (`doc.pdf`, `doc_2.pdf`, case-insensitive). Archive outputs are unpacked into a per-input folder (`same/`, `same_2/`), and `extract-pdf-images` always uses a folder per PDF.
  - Zip-slip guard (`safe_entry_name`), 100-file cap, `max_output_bytes` check on combined output, and per-PDF `max_pages`.
  - A corrupt file is reported in `meta.items[].status/error/errorCode` and the rest still process. If every file fails, the first error is raised.
  - `X-Result-Meta`: `filesCount, filesProcessed, succeeded, failed, items[{input, output, inputBytes, sizeBytes, status, count, meta}]` plus summed `sizeBefore/sizeAfter/savedPercent`. Per-item meta is slimmed so 100 items fit a header.
- `app/tools/__init__.py`: 19 registry entries wrapped (compress, grayscale, pdf-to-word/excel/powerpoint/html/pdfa, svg/markdown-to-pdf, word/excel/powerpoint-to-pdf, ocr, redact, flatten, repair, remove-watermark, extract-pdf-images, verify-pdf-signature). No handler was copied or duplicated.
- `app/main.py` and `app/validation.py`: `maxBatchBytes` (`BATCH_TOO_LARGE` 413) and a worker timeout that scales with the file count (up to 5x).
- Tests: `tests/test_multifile_pdf.py`.

## Backend (`shadowtools-backend`)
- Catalog: `catalog/tools.json`, `catalog/pdf-platform-extra.json`, `CatalogSyncService.java` (grayscale definition). `files.max` is 1 -> 50 with plural labels for 20 tools.
- `db/migration/V32__pdf_multifile_batch.sql`: plain `REPLACE()` on the exact compact JSON (same on PostgreSQL and H2), restricted to a slug list, plus `processing_jobs.meta_json` VARCHAR(2000) -> VARCHAR(20000) (`ProcessingJob.java`). V1-V31, OAuth and security filters are untouched.
- `JobServiceImpl`: per-file extension, Tika signature and MB checks are unchanged. New `BATCH_TOO_LARGE` (413) when the combined size exceeds `app.limits.max-batch-mb` (default 400). `workerLimits` carries `maxBatchBytes`, and `maxOutputBytes` uses `max-batch-output-mb` (default 600) for multi-file jobs only. `fitMeta()` slims oversized meta instead of failing the job.
- `AppProperties`, `ProcessingLimitService`, `WorkerClient` (a longer read timeout for batches). The `/api/v1/public/jobs` contract and `JobResponse` are unchanged. Admin preview goes through the same `executeJob`.
- Tests (written, unrun): `JobApiTest` (+7), `CatalogApiTest` (+3, including a test that executes the real V32 statements), `AdminToolPreviewApiTest` (+1), `StubHttpServer`, `WorkerStubs`, `application-test.yaml`.

## Frontend (`shadowtools-frontend`)
- `components/tools/file-dropzone.tsx`: badge line `Up to 50 files · .pdf · 15 MB each`, drag-active animation, summary strip (`3 files ready · 2.4 MB total · Clear all`), queue rows with type badge, truncated name with tooltip, size pill, Preview, Remove and reorder.
- `components/tools/result-panel.tsx`: header strip (Done in 1.1 s, filename pill with size, stat chips such as `3 images`, `Saved 42%`, `5 pages`), per-file results list for batches (opens on failures), and short actions (Download ZIP / PDF / result, Open gallery, Preview). The filename is never inside a button, and the actions are a 2-column grid on mobile. TableResultEditor, TextResult, audio, video, img and KeyValueReport are untouched.
- `components/tools/archive-gallery.tsx` (new): a ZIP result is read in the browser automatically and shown inline as an image thumbnail grid plus a file list with per-item Preview (shared `FilePreviewModal`, already a bottom sheet on mobile) and Save. It caps at 120 items and 60 MB. Names render as text only.
- `components/tools/tool-workspace.tsx`: `Process N files`, a batch hint, and a 2-column action bar on mobile.
- i18n: 34 new `workspace.*` keys in `en.json` and `kh.json`.
- Tests: `multi-file-ux.test.tsx` (new); existing tests updated for the shorter button text and chips.

## Design decision: one multi-file job vs. per-file jobs
I kept a SINGLE multi-file server job (the workspace already posts all files in one request). Compared with N per-file jobs it needs one upload, one rate-limit and usage hit, one history entry and one download token. Partial failures are still visible per file through `meta.items`. The browser unpacks the returned ZIP, so each item can be previewed or saved without another request. The cost is that progress is per job rather than per file, and the whole batch shares one time budget (worker timeout x up to 5). Per-file jobs would give live per-file bars but multiply requests and tokens.

## Deviations to review
- `html-to-pdf` takes pasted HTML and no files, so it is not multi-file. `tiff-to-pdf` already accepted up to 50 TIFFs and merges them, so it is unchanged. That leaves 19 wrapped worker tools (matching the 19 slugs migrated in V32) plus the grayscale definition.
- The live run used a small stand-in for the Spring API, serving the real catalog definitions and forwarding to the REAL worker. The real Spring backend on 8081 was not run.
- Your repo no longer contains `json-tab.tsx`, `definition-editor.tsx`, `general-settings-card.tsx` or `translations-card.tsx` from the earlier tool-studio work. They are deleted in your working tree. I did not touch them, but `__tests__/tool-studio.test.tsx` and the admin edit page changed on your side, so please confirm that was intentional.
