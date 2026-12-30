# Visual re-review v2 (Claude, 2026-12-28, build 824fe207 working tree)

Scope: 292 FAIL rows in docs/report/visual/claude.csv; 137 of those tools had a screenshot newer than 20:50, only in
phone-kh-light and tablet-kh-dark. Verdicts: docs/report/visual/claude-v2.csv (147 rows, 78 PASS, 69 FAIL).
Result screenshots were seen on contact sheets; initial screenshots only for 10 header crops (and one full image).
No desktop or English screenshot was retaken, so **none of the old desktop-en-light FAIL rows is cleared by this**.

## Fixes confirmed on screen
- Image tools now show the generated picture above the report.
- Keys and ciphertext mostly use a full-width copy block.
- API tools: the tall pink warning box is now one collapsed line (tablet).
- Header description ends on a whole word (10 tools checked, tablet, Khmer).
- broken-external-link-checker values are on screen; no "is not valid JSON" message seen on the rechecked editors.

## Root causes still visible
1. Khmer titles of the colour tools are word-for-word from English (for example "ពណ៌ Harmony ឧបករណ៍បង្កើត",
   "HEX to Nearest ពណ៌ Name", "Custom ពណ៌ ក្ដារលាយ Builder"). Catalogue text, seeded by
   learning-mode/backend/src/main/resources/db/migration/V68__color_tools.sql. Needs a new migration.
2. Report labels without a Khmer term: Sampled Pixels, Unique Buckets, Distribution Percent, Dimensions,
   Color Space In Canvas, Css, Iv, Ok. Lookup is `nice()` in
   learning-mode/frontend/src/components/tools/key-value-report.tsx; terms live in
   learning-mode/frontend/src/i18n/messages/parts/option-terms.{en,kh}.json and components/tools/report-text.ts.
3. Long unspaced values of 90 characters or fewer stay in the 60% right column and break mid-word
   (database-connection-string-generator; signatures and ciphertext wrap too but stay readable).
   `isBlockText` and the `dd` class in components/tools/key-value-report.tsx.
4. image-average-color-calculator prints unrounded floats ("color(srgb 0.6274509803921569 ...").

## Not verified
- Header description for the other 94 tools with that note: phone hides the description and their tablet initial shot
  had not been retaken.
- Input-side defects (java-jwt select position, second-editor JSON message, warning box) for tools seen only on the
  phone result tab.
- Phone input/result switch often looks half-highlighted, sometimes on the other tab. Most likely the screenshot is taken
  during the colour transition (components/custom/app-tabs.tsx, "segmented"); not confirmed in a live browser.

No source files changed: nothing found belongs to workspace/layouts or workspace/viewers.
