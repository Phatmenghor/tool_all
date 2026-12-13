# Prompt for Antigravity: image tools — multi-file everywhere + fix the Run button

Copy everything between the two lines into Antigravity (Agent mode), from the root of the `tool_all` repo.

---

You are working on **ShadowTools**, a web app with ~950 online tools. The repo has three parts:
- `shadowtools-frontend/`: Next.js, React, TypeScript, Vitest + jsdom. This Next.js version differs from older ones, so read `shadowtools-frontend/AGENTS.md` first.
- `shadowtools-backend/`: Spring Boot, Java 25, PostgreSQL, Flyway.
- `shadowtools-worker/`: Python, Pillow.

Work on the branch **`test/full-tool-verification`**. Run `git pull` first.

## Hard rules (do not break any of these)

1. **Licences:** add no dependency unless it is MIT, Apache-2.0, ISC or BSD licensed. Never GPL, AGPL or MPL.
2. **Flyway:** never edit `V1`–`V39` in `shadowtools-backend/src/main/resources/db/migration/`. Make any DB change in a **new** migration, starting at `V40__…sql`.
3. **Databases:** never drop or alter the `shadowtools` database. Tests use `shadowtools_v36`.
4. **Secrets:** never print, log or commit them (`.env`, tokens, passwords).
5. **Git:** do **not** `git commit` or `git push` until I say so.
6. **Docker:** everything runs in Docker as described in `HOW_TO_TEST.md`. The only exception is the frontend dev server: `cd shadowtools-frontend && npm run dev` on port 4000.
7. **Keep the existing UX:** upload box (`upload-drop-area.tsx`), file cards, Preview modal (`file-preview-modal.tsx`), result card (`result-panel.tsx`). Uploaded files are shown **only** when the user clicks **Preview**. Never add an inline preview under the upload box.
8. **Translations:** every new UI string goes into **both** `src/i18n/messages/en.json` and `kh.json`. The type check fails if the keys differ.
9. **Mobile:** everything must work and look clean at 375 px wide and on desktop, in light and dark mode.

## Background you need

- **Image tools.** All 60 tools in the `image-tools` category run in the browser (`strategy CLIENT_SIDE`). Their engines are in `shadowtools-frontend/src/tools/client/image/`: `compress.ts`, `convert.ts`, `transform.ts`, `filters.ts`, `privacy.ts`, `compose.ts` and `common.ts`.
- **Their page.** The page is `shadowtools-frontend/src/components/tools/client-tool-workspace.tsx`, which uses `FileDropzone` (`file-dropzone.tsx`).
- **File limits.** The accepted types and min/max file counts come from the **database**: `tool_definitions.definition_json` → `files.min`, `files.max`, `files.accept`. They are seeded in `V36__client_migrations_all.sql`, and the frontend gets them from the backend API.
- **Multi-file engines.** 52 image tools already accept up to 20 files. Their engines loop over the files and return a ZIP through `finishFiles()` in `image/common.ts`.
- **Single-file tools.** These 8 tools are limited to **1 file** (`files.max = 1`) and their engines only read the first file:
  `resize-image`, `crop-image`, `image-to-base64`, `blur-image-region`, `image-metadata-viewer`, `split-image-grid`, `favicon-generator`, `color-palette-extractor`.
- **Test files.** `test-images/` has a ready input for every image tool. `test-images/README.md` gives, per tool, the file(s) to upload, the options to try and the expected result. `test-images/negative-tests/` has files that must be refused cleanly. Rebuild the folder with `test-suite/lib/make_test_images.py` (the command is in the README).

## Task 1: fix "I click Run and nothing happens"

**Cause.** In `client-tool-workspace.tsx`, `handleFiles()` runs the tool **automatically the moment a file is uploaded** (`if (list.length > 0) void execute(...)`). When the user then sets options and clicks **Run**, it re-runs very fast and shows an identical result with no feedback, so it looks dead. Changing an option does not re-run either, so the result shown can be stale.

**Fix (for every client-side tool that has files and is not `liveRun`):**
1. Uploading a file must **not** run the tool. It only adds the file to the list.
2. **Run** does the work: the button shows a spinner and progress. When it finishes, the result appears and **scrolls smoothly into view**, with a short "Done in X s" line like the server result card (`result-panel.tsx`).
3. Clicking Run again with the same input re-runs it and visibly refreshes the result (spinner, then a new "Done in" time).
4. If the files or options change after a result is shown, mark the result as outdated ("Settings changed. Run again to update.") instead of silently keeping the old one.
5. If Run cannot start (no file, invalid option), the button stays disabled and the hint under it says why. It must never be clickable and then do nothing.
6. Tools with `engine.liveRun` (results update while typing) keep working live. Do not change them.
7. Update any Vitest tests that relied on the auto-run-on-upload behaviour, and add tests for points 1–5.

## Task 2: every image tool accepts multiple files

**Goal:** all 60 image tools accept several files at once (up to 20, or 50 for `bulk-resize-images`), process each one, and show **one result per file**.

1. **Database.** Add `shadowtools-backend/src/main/resources/db/migration/V40__image_tools_multi_file.sql`. It sets `files.max` to `20` in `definition_json` for the 8 single-file tools above. Change only the `max` key, using PostgreSQL `jsonb_set` on `definition_json::jsonb` and casting back to text, and keep `min` and `accept`. Make it idempotent. Then rebuild and restart the backend (see `HOW_TO_TEST.md`) and confirm Flyway applied V40 in the `shadowtools_v36` database.
   **Exceptions:** tools that need **at least 2 files** (`merge-images`, `image-collage-maker`) already take many. Do not change tools outside `image-tools`.
2. **Engines.** Update the 8 engines so they process **every** file with the same options:
   - **Image outputs** (`resize-image`, `crop-image`, `blur-image-region`): one output image per input, returned through `finishFiles()` as a ZIP when there is more than one file, with names like `<original>-resized.png`.
   - **`split-image-grid` / `favicon-generator`:** one ZIP containing a folder per input file.
   - **Text/JSON outputs** (`image-to-base64`, `image-metadata-viewer`, `color-palette-extractor`): one section per file in the result, with the file name as its heading. A downloadable JSON holds an array with one entry per file. The copy button copies everything.
   - With exactly 1 file, the output must stay **exactly** as it is today. Existing tests and the tools' own pages depend on it.
3. **Results UI for several files.** When an image tool produces several outputs, show them like the batch PDF tool does (see the "Grouped Results" section of `shadowtools-frontend/src/components/tools/pdf/batch-pdf-tool.tsx`):
   - a header "Ready (N results)";
   - one row per output, with the file-type tile (`FileTypeTile` from `upload-drop-area.tsx`), name, size, a **Preview** button that opens `FilePreviewModal` and a **Download** button;
   - a **Download all (.zip)** button.
   Reuse the existing components; do not create a second design.
4. **Errors per file.** If one file fails (for example `test-images/negative-tests/corrupt.jpg` mixed with good files), the good files must still produce results. The failed file gets a red row with a clear message. One bad file must never lose the whole batch.
5. **Order.** Results are listed in the same order as the uploaded files. The user can reorder uploads with the up/down arrows.

## Task 3: test everything and report

1. **Automated checks.** From `shadowtools-frontend/` (or in the `node:24-bookworm` container described in `HOW_TO_TEST.md`):
   - `npx tsc --noEmit -p .` must report 0 errors.
   - `npx vitest run` must pass fully (currently 107 files, 1,993 tests, all passing). Add tests for:
     - the Run behaviour (Task 1);
     - each of the 8 newly multi-file engines with 1, 3 and mixed good/bad files;
     - the multi-result list.
   - Backend: run `mvn -q -B test` in the `maven:3.9-eclipse-temurin-25` container if you touched Java. Otherwise run it only to confirm V40 applies.
2. **Browser, by hand.** Go through **every row** of `test-images/README.md` for the 60 image tools at <http://localhost:4000/tools/…>:
   - upload the listed file(s), click **Preview** on an upload (the modal must open), set the listed options, and click **Run**;
   - check the result matches "What you should see";
   - Preview the result, then Download it.
   - Then repeat each tool with **3 files at once**: for example its own file plus `bulk-resize-images-1.jpg` and `-2.png`. You must get 3 results, each with its own Preview and Download, and a working ZIP.
   - Test at **375 px** (phone) and on desktop, in light and dark mode.
   - Run each `test-images/negative-tests/` file against the tools listed in the README.
3. **Report.** Write `test-suite/reports/IMAGE_TOOLS_MULTI_FILE_REPORT.md` with:
   - a table of all 60 image tools: slug, single-file ✅/❌, 3-file ✅/❌, Run button ✅/❌, mobile ✅/❌ and notes;
   - every bug found, with how you fixed it;
   - anything still not working, with the reason and the file/line.
   Do not mark anything ✅ that you did not actually run.

## Definition of done

- Clicking **Run** always does something visible, and uploading never runs the tool by itself.
- All 60 image tools accept multiple files and show one result per file, with Preview + Download each and Download all as a ZIP.
- Type check 0 errors, all Vitest tests pass, V40 applied, the report is written.
- Nothing committed or pushed. Tell me when you are done and wait for me to say "commit and push".

**Optional, only after everything above is done and reported:** the 20 tools in `gif-animation-tools` (files in `test-images/gif-animation-tools/`) are also single-file. List which of them would make sense with multiple files. Ask me before changing them.

---
