# Visual review after the UI kit migration

Build reviewed: http://localhost:3000 (pre-fix). Chrome via playwright-core, 22 pages x 1280 and 375 x light and dark = 88 screenshots captured (scratch dir, not committed). Representative ones were opened and checked; the rest are the same page in the same shell.

| Screenshot | Verdict |
| --- | --- |
| home 1280 dark | OK. Hero image slot is a grey placeholder while loading (acceptable skeleton). |
| tools 375 dark | OK. Cards, select and search aligned. |
| favorites 1280 dark | OK (empty state). "Browse tools" outline button is low contrast on black but has a visible border. Footer is wider than page content (existing layout, not changed). |
| login 375 dark | OK. |
| pdf (merge-pdf) 375 light | OK. Tabs have underline, dropzone and input fine. |
| image (image-editor) 1280 dark | PROBLEM: right-pane tab row cut off ("E..."). FIXED: tabs wrap. |
| json (json-formatter) 1280 dark | OK. Disabled toolbar buttons readable. |
| csv (filter-csv-rows) 1280 dark | PROBLEM: toolbar option summary pushed the title to "Filter ..." . FIXED: summary is capped. |
| qr (styled-qr) 1280 light | PROBLEM: "Focus" button clipped at the right edge by the option summary. FIXED (same fix). Color swatches, select, checks line up. |
| calc (loan-emi) 1280 light | OK. Result tabs, progress bar, stat cards, table header fine. |
| color (css-gradient) 375 dark | OK. |
| security (password-generator) 375 light | OK. |
| admin users 1280 light | Table scrolls horizontally: third row action icon is clipped (scrollable, no cue). Remaining. |
| admin users 375 dark | OK; table scrolls sideways by design. |
| video, audio, text, document-office, file-archive, unit-conversion, date-time, catalogs (all four modes) | Captured; same shell as the pages above, no new issues found. |

## Fixes (uncommitted)
- `workspace/studio/image-studio.tsx`: section tabs wrap instead of scrolling, so every tab is visible at 375/768/1280.
- `components/custom/app-tabs.tsx`: active tab scrolls into view; visible focus ring on the segmented, sheet and plain looks.
- `components/custom/app-toggle-button.tsx`: pill look gets a focus ring (bare buttons had none).
- `workspace/shell/workspace-shell.tsx`, `workspace/panels/toolbar.tsx`: toolbar group may shrink and the option summary is width-capped, so title and buttons stay visible.

## Accessibility checks
Icon buttons require `label` (aria-label); switch has role switch; tabs have tablist/tab roles with aria-selected, roving tabindex and arrow keys. Covered by new tests in `src/__tests__/app-ui-kit.test.tsx`.

## Remaining
- Admin table action column can be clipped at 1280 with the sidebar open (needs a scroll cue or narrower columns).
- Fixes are not visible on localhost:3000 until docker is rebuilt, so the after state was not re-screenshotted.
