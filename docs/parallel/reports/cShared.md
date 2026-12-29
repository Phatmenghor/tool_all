# cShared report
Claimed verified: none. Fixes below are code and unit-tested only; they need visual recapture.

## Fixed
- 3 Untouched-form prompt: workspace/panels/run-bar.tsx. The "why Run is disabled" hint is sr-only (still the aria-describedby text) until the user types, changes an option or presses Run (shouldShowRunHint).
- 4 Width shown as percent: root cause is i18n/category-text.ts. Key "width" collides: categoryText.width = "Width (%)" (from the PDF label "Width (%)") was returned for every plain "Width" label, English and Khmer. keepUnitOnlyWhenAsked strips a "(%)" the English did not have. The colour screen already relabels px (workspace/screens/color). No change needed in src/tools/client/color.
- 1 Phone overflow: components/tools/key-value-report.tsx (result pre, copy block, meta line and JSON pre use overflow-wrap:anywhere and max-w-full; grid items and table wrapper min-w-0 so tables scroll inside the card), workspace/panels/status-content.tsx (output size/time wrap, no longer pushed right). Phone title: components/site/tool-title.tsx now wraps to 2 lines on phone (line-clamp-2, truncate from sm up), full-title button also appears when the 2nd line clips (isTitleClipped).
- 2 Run reachable: workspace/shell/workspace-shell.tsx workspaceFrameSize: compact frame on phone is min(30rem,100dvh-17rem), min 19rem, so the Run bar sits higher. Run bar already sits at the bottom of the form pane with the form scrolling above it. This is a layout estimate; not measured in a browser.

## Not fixed / notes
- 5 Result toolbar: reviewed result-pane.tsx. Order is already Copy (header), then Preview, Send to, Download. Differences come from result kind (file-only: Download primary; no text: no Copy/Send). No code change; phone shows overflow "..." by design (PaneFrame, width < 420).
- 6 Khmer titles: scripts/check-i18n.mjs ran with no errors reported at tail; I changed no messages (no safe Khmer translations to add without the failing list).
- Table columns clipped on phone in tool-specific tables: wrapper now scrolls inside the card; if a tool still clips, it uses its own table (tool family).

## Tests
- New src/workspace/__tests__/cshared-fixes.test.tsx (hint, frame size, title clip, long digest wrap, Width label en/kh).
- vitest: new file, workspace/layouts, panels, shell, components/tools, components/site, encoding-paste, i18n category-text: all pass (32 + 53 tests). tsc --noEmit run, no output shown.

## Recapture (phone and tablet, en+kh)
css-border-color-generator css-outline-color-generator gradient-angle-calculator; any tool with long digest/key/certificate output (hash tools, rsa/jwt/certificate decoders); rootless-security-checker security-configuration-analyzer socket-exposure-detector storage-usage-analyzer root-user-detector storage-capacity-calculator; gpa-data-generator weighted-data excel/pdf form tools (Run visibility); mime-type-detector (empty form hint).
