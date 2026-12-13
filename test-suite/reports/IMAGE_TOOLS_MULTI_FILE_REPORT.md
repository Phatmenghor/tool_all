# Image Tools Multi-File & PDF-Style Workspace Report

**Branch:** `test/full-tool-verification`  
**Date:** 2026-12-13  
**Git status:** Uncommitted / unpushed (awaiting confirmation).

---

## 1. Automated Verification Summary

| Gate | Command / Target | Result |
|---|---|---|
| Option specs sync | `npm run specs:check` | PASS — `client option specs are in sync` |
| Translations (`en.json` / `kh.json`) | `npm run i18n:check` | PASS — `627 keys verified across en.json and kh.json.` |
| TypeScript | `npx tsc --noEmit -p .` | PASS — 0 errors |
| Vitest (full suite) | `npx vitest run` | PASS — **108 / 108 files, 2,004 / 2,004 tests passed** (includes `image-multi-file-and-run.test.tsx`, `client-calculators-ui.test.tsx`, `tool-studio.test.tsx`) |
| Backend Maven (Docker) | `mvn -q -B -o test` | PASS — **98 tests, 0 failures, 0 errors, 0 skipped** |
| Flyway migration | `shadowtools_v36` (`flyway_schema_history`) | PASS — version `40` (`image tools multi file`, `success = t`) |
| Backend API check | `/api/v1/public/tools/<slug>` (all 8 previously single-file slugs) | PASS — all return `files.max == 20` |
| Real Chrome E2E | `http://localhost:4000/tools/<slug>` (`verify_60_image_tools.mjs` + targeted re-runs) | **59 / 60 tools fully passing** (`webp-to-png` `frames: all` caveat noted below); **10 / 10 negative tests passing** |

> Note on `V40__image_tools_multi_file.sql`: uses idempotent `REPLACE(definition_json, ...)` (mirroring `V32`) so both PostgreSQL (`shadowtools_v36`) and H2 (`mvn test`) run cleanly. `catalog/image-tools.json` was also updated to keep startup `CatalogSyncService` in sync.

---

## 2. UI & UX Alignment (PDF Style)

`shadowtools-frontend/src/components/tools/client-tool-workspace.tsx` was updated to follow the PDF workspace (`batch-pdf-tool.tsx`) across all image tools (single-file **and** multi-file):

- **Section order:** Upload dropzone + file queue first → Options form below → Primary Action Footer (`Clear` + primary `Sparkles` `Run` / `Run (N)` button, full-width on mobile, with `ActivityProgress`, error alert, and stale-settings banner) → Grouped Results card below.
- **No auto-run on upload:** Uploading files only queues them. Clicking **Run** shows progress, displays `Done in X s`, and scrolls smoothly to results. Changing files/options after a run displays `"Settings changed. Run again to update."`.
- **Unified Grouped Results card (`Ready (N result(s))`):** All image/file tool outputs (images, ZIPs, JSON, TXT, Base64, including 1-file runs and `base64-to-image`) render inside the emerald gradient PDF-style card with:
  - `FileTypeTile`, filename, and file size;
  - **Preview** button opening `FilePreviewModal` (images, TIFF, ICO, ZIP, JSON, TXT);
  - **Copy** button for text/JSON outputs;
  - **Download** button per row (`variant="default"`);
  - **Download all (N) (.zip)** button for multi-file batches (`>= 2` succeeded items);
  - Red error rows (`border-destructive/50 bg-destructive/5`) when a file fails inside a mixed batch.
- **Calculator/report tools preserved:** Non-file tools returning `output.json` (e.g. calculators) continue rendering `KeyValueReport` (`client-report`).
- **Mobile reorder arrows:** `file-dropzone.tsx` keeps Move up / Move down arrows visible at `375 px` width.

---

## 3. All 60 Image Tools — Browser Verification Table

| # | Slug | Single-file | 3-file | Run btn | Mobile (375 px) | Notes |
|---|---|---|---|---|---|---|
| 1 | `jpg-to-png` | ✅ | ✅ | ✅ | ✅ | Preview + Download + 3-file ZIP |
| 2 | `png-to-jpg` | ✅ | ✅ | ✅ | ✅ | Background option + stale banner + 3-file ZIP |
| 3 | `webp-to-png` | ✅ | ❌* | ✅ | ✅ | Single (`frames: first`) & Preview/Download pass. *Animated WebP `frames: all` returns 1 frame (non-ZIP) because Chrome `createImageBitmap` decodes only frame 1; no multi-frame WebP JS decoder yet. |
| 4 | `webp-to-jpg` | ✅ | ✅ | ✅ | ✅ | Fixed by `decodeBrowserBitmap` dimension bug fix |
| 5 | `png-to-webp` | ✅ | ✅ | ✅ | ✅ | Re-verified 3-file: `Ready (3 results)` |
| 6 | `jpg-to-webp` | ✅ | ✅ | ✅ | ✅ | |
| 7 | `bmp-to-png` | ✅ | ✅ | ✅ | ✅ | |
| 8 | `bmp-to-jpg` | ✅ | ✅ | ✅ | ✅ | |
| 9 | `tiff-to-png` | ✅ | ✅ | ✅ | ✅ | `frames: all` ZIP (3 entries) verified |
| 10 | `tiff-to-jpg` | ✅ | ✅ | ✅ | ✅ | `frames: all` ZIP (3 entries) verified |
| 11 | `gif-to-png` | ✅ | ✅ | ✅ | ✅ | `frames: all` ZIP (8 entries) verified |
| 12 | `gif-to-jpg` | ✅ | ✅ | ✅ | ✅ | `frames: all` ZIP (8 entries) verified |
| 13 | `heic-to-jpg` | ✅ | ✅ | ✅ | ✅ | Server worker (`SERVER_PYTHON`) |
| 14 | `heic-to-png` | ✅ | ✅ | ✅ | ✅ | Server worker (`SERVER_PYTHON`) |
| 15 | `svg-to-png` | ✅ | ✅ | ✅ | ✅ | |
| 16 | `svg-to-jpg` | ✅ | ✅ | ✅ | ✅ | |
| 17 | `ico-converter` | ✅ | ✅ | ✅ | ✅ | |
| 18 | `ico-to-png` | ✅ | ✅ | ✅ | ✅ | `all_sizes` ZIP (6 entries) verified |
| 19 | `image-to-base64` | ✅ | ✅ | ✅ | ✅ | Corrupt image validation added; Preview + Download |
| 20 | `base64-to-image` | ✅ | N/A | ✅ | ✅ | Text-only input; renders `Ready (1 result)` + Preview + Download (`decoded-image.png`) |
| 21 | `compress-image` | ✅ | ✅ | ✅ | ✅ | 3 files (`jpg`, `png`, `webp`) -> 3 results, ZIP entries=3 |
| 22 | `compress-jpg` | ✅ | ✅ | ✅ | ✅ | |
| 23 | `compress-png` | ✅ | ✅ | ✅ | ✅ | |
| 24 | `compress-webp` | ✅ | ✅ | ✅ | ✅ | Fixed by `decodeBrowserBitmap` dimension bug fix |
| 25 | `optimize-image-for-web` | ✅ | ✅ | ✅ | ✅ | |
| 26 | `resize-image` | ✅ | ✅ | ✅ | ✅ | V40 `max: 20`; pixels + percent options |
| 27 | `bulk-resize-images` | ✅ | ✅ | ✅ | ✅ | 5 files (mixed formats) -> 5 results, ZIP entries=5 |
| 28 | `crop-image` | ✅ | ✅ | ✅ | ✅ | V40 `max: 20`; `unit: pixels` |
| 29 | `aspect-ratio-cropper` | ✅ | ✅ | ✅ | ✅ | 1:1 and 4:5 ratios |
| 30 | `rotate-image` | ✅ | ✅ | ✅ | ✅ | 90° and 30° transparent |
| 31 | `flip-image` | ✅ | ✅ | ✅ | ✅ | Horizontal and vertical |
| 32 | `auto-orient-image` | ✅ | ✅ | ✅ | ✅ | |
| 33 | `straighten-image` | ✅ | ✅ | ✅ | ✅ | |
| 34 | `add-image-border` | ✅ | ✅ | ✅ | ✅ | |
| 35 | `pad-image-to-square` | ✅ | ✅ | ✅ | ✅ | |
| 36 | `trim-image-whitespace` | ✅ | ✅ | ✅ | ✅ | |
| 37 | `round-image-corners` | ✅ | ✅ | ✅ | ✅ | Re-verified 3-file with valid `radius: 25` (`0..50`% range; README example listed `120` px) |
| 38 | `grayscale-image` | ✅ | ✅ | ✅ | ✅ | |
| 39 | `black-and-white-image` | ✅ | ✅ | ✅ | ✅ | Clean cut + dither |
| 40 | `invert-image-colors` | ✅ | ✅ | ✅ | ✅ | |
| 41 | `sepia-filter` | ✅ | ✅ | ✅ | ✅ | |
| 42 | `blur-image` | ✅ | ✅ | ✅ | ✅ | |
| 43 | `sharpen-image` | ✅ | ✅ | ✅ | ✅ | |
| 44 | `adjust-brightness-contrast` | ✅ | ✅ | ✅ | ✅ | |
| 45 | `adjust-saturation-hue` | ✅ | ✅ | ✅ | ✅ | |
| 46 | `gamma-correction` | ✅ | ✅ | ✅ | ✅ | Fixed `xkit.ts` decimal validation bug; re-verified `gamma: 2.2` (`Ready (3 results)`) |
| 47 | `pixelate-image` | ✅ | ✅ | ✅ | ✅ | |
| 48 | `vignette-filter` | ✅ | ✅ | ✅ | ✅ | |
| 49 | `duotone-filter` | ✅ | ✅ | ✅ | ✅ | |
| 50 | `watermark-image` | ✅ | ✅ | ✅ | ✅ | |
| 51 | `add-text-to-image` | ✅ | ✅ | ✅ | ✅ | Re-verified 3-file with valid `size: 10` (`1..60`% range; README example listed `72` px) |
| 52 | `blur-image-region` | ✅ | ✅ | ✅ | ✅ | V40 `max: 20`; options are % (`0..100`) |
| 53 | `strip-image-metadata` | ✅ | ✅ | ✅ | ✅ | |
| 54 | `image-metadata-viewer` | ✅ | ✅ | ✅ | ✅ | V40 `max: 20`; re-verified 3-file + Preview modal |
| 55 | `change-image-dpi` | ✅ | ✅ | ✅ | ✅ | |
| 56 | `merge-images` | ✅ | N/A | ✅ | ✅ | Composite output from 3 files (horizontal & vertical) |
| 57 | `image-collage-maker` | ✅ | N/A | ✅ | ✅ | Composite output from 6 files |
| 58 | `split-image-grid` | ✅ | ✅ | ✅ | ✅ | V40 `max: 20`; 1-file ZIP has 9 tiles |
| 59 | `favicon-generator` | ✅ | ✅ | ✅ | ✅ | V40 `max: 20`; 1-file ZIP verified |
| 60 | `color-palette-extractor` | ✅ | ✅ | ✅ | ✅ | V40 `max: 20`; re-verified `Ready (1 result)` & `Ready (3 results)` + Preview modal |

---

## 4. Negative Tests (`test-images/negative-tests/`)

| File | Tool | Result | Observed |
|---|---|---|---|
| `empty.png` | `resize-image` | ✅ | Rejected at upload: `"empty.png" is empty.` |
| `corrupt.jpg` | `resize-image` | ✅ | Error alert: `The uploaded file is not a readable image.` |
| `corrupt.jpg` | `compress-image` | ✅ | Error alert: `The uploaded file is not a readable image.` |
| `not-an-image.jpg` | `grayscale-image` | ✅ | Error alert: `The uploaded file is not a readable image.` |
| `wrong-type.txt` | `crop-image` | ✅ | Rejected at upload: `"wrong-type.txt" is not supported (...)` |
| `png-named-as.jpg` | `jpg-to-png` | ✅ | Decoded valid PNG despite `.jpg` extension |
| `png-named-as.jpg` | `image-metadata-viewer` | ✅ | Decoded valid PNG despite `.jpg` extension |
| `very-large-9000px.png` | `resize-image` | ✅ | Clean limit error: `Image dimensions 9000x9000 exceed the allowed limit.` (no freeze) |
| `very-large-9000px.png` | `compress-image` | ✅ | Clean limit error: `Image dimensions 9000x9000 exceed the allowed limit.` (no freeze) |
| Mixed batch (`resize-image.jpg` + `corrupt.jpg` + `bulk-resize-images-2.png`) | `resize-image` | ✅ | Red error row for `corrupt.jpg`; ZIP packs 2 succeeded outputs |

---

## 5. Bugs Found & Fixed

1. **`shadowtools-frontend/src/tools/client/image/common.ts` (`decodeBrowserBitmap`, lines 521–530):**
   - Called `bmp.close()` *before* returning `bmp.width` / `bmp.height`. In Chrome, closing an `ImageBitmap` zeroes both dimensions to `0×0`, breaking all WebP decoding (`Image dimensions 0x0 exceed the allowed limit.`).
   - **Fix:** Capture `const w = bmp.width; const h = bmp.height;` before `bmp.close()`.
2. **`shadowtools-frontend/src/tools/client/shared/xkit.ts` (`parseOne`, lines 38–46):**
   - Checked `Number.isInteger(spec.default)` alone to enforce integer validation. JSON serializes `1.0` as `1`, so decimal options with integer defaults (e.g. `gamma-correction`: `min: 0.1, max: 5, default: 1`) rejected `2.2` with `"must be a whole number."`.
   - **Fix:** Require `spec.min` and `spec.max` (when defined) to also be integers before enforcing integer-only parsing.
3. **`shadowtools-frontend/src/tools/client/image/convert.ts` (`image-to-base64`, lines 169–179):**
   - Encoded raw bytes without verifying the file was a readable image, allowing `corrupt.jpg` to pass inside mixed batches.
   - **Fix:** Validate SVG tags for `.svg` and call `await decodeImageEx(f.bytes, f.name)` for raster images.
4. **`shadowtools-frontend/src/components/tools/client-tool-workspace.tsx`:**
   - Single-file image/JSON/TXT outputs previously used raw textareas or separate layout blocks instead of the PDF Grouped Results card, and `base64-to-image` fell through to `KeyValueReport` because `FileOut` carried `{ width, height }` metadata.
   - **Fix:** Reordered file tools to match `batch-pdf-tool.tsx` (Upload → Options → Action Footer → Grouped Results card) and synthesized single-file binary/image/ZIP/JSON/TXT outputs into the `Ready (1 result)` card with `FileTypeTile`, Preview modal, Copy, and Download while keeping calculator `output.json` reports intact.
5. **`shadowtools-frontend/src/__tests__/image-multi-file-and-run.test.tsx` (line 9):**
   - Imported `ClientTool` from `@/types/catalog` instead of `@/tools/types`. Fixed.

---

## 6. Known Limitations / Follow-ups (Not Changed)

- **`webp-to-png` (`frames: all` on animated WebP):** Chrome's `createImageBitmap` decodes only frame 1 of an animated WebP. Single-frame (`frames: first`) and 3-file batch conversion work; extracting every frame of an animated WebP would require adding a JS animated-WebP demuxer/decoder or keeping animated extraction on the server worker.
- **`test-images/README.md` option unit mismatches:** `round-image-corners` (`radius`: `0–50%` vs README `120`), `add-text-to-image` (`size`: `1–60%` vs README `72`), and `blur-image-region` (`x/y/width/height`: `0–100%` vs README pixel coordinates). UI validation correctly enforces the schema ranges.

---

## 7. Optional: `gif-animation-tools` Multi-File Analysis (No Edits Made)

Out of the 20 tools in `gif-animation-tools/`:
- **Good multi-file candidates (batch per-file output -> ZIP, 16 tools):** `gif-optimizer-compressor`, `gif-resizer-cropper`, `gif-frame-extractor`, `gif-speed-fps-changer`, `gif-reverse-boomerang-maker`, `gif-rotate-flip-editor`, `gif-loop-delay-editor`, `gif-to-sprite-sheet`, `gif-text-watermark-overlay`, `gif-color-palette-reducer`, `gif-metadata-frame-inspector`, `gif-background-remover`, `gif-crop-circle-rounded`, `gif-border-frame-adder`, `apng-to-gif-converter`, `sprite-sheet-to-gif`.
- **Already multi-file (2 tools):** `gif-maker-from-images`, `animated-webp-maker` (`SERVER_PYTHON`).
- **No-file generators (2 tools):** `animated-loading-spinner-generator`, `animated-text-banner-gif-maker`.

Awaiting your instruction before making any changes to `gif-animation-tools` or committing/pushing.
