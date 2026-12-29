# cColor: Khmer output for the colour tools (V012-V015 kh FAIL rows)

Scope finding: the 199 failing slugs of V012-V015 are colour tools (plus 3 cron converters, not mine). No image-family slug is in
those batches, so src/tools/client/image was not touched.

## Root cause
Colour engines return English report keys (nearestCssName, angleDeg, results ...), English table columns and English prose
(meaning, summary, note, title, standard, condition names, scheme/style/mode values, descriptive colour names). The report view
only translated a handful of keys through its own lists, so everything else showed in English and raw camelCase.

## Fix (my files only)
- NEW src/tools/client/color/core/kh.ts: Khmer key dictionary (about 330 keys, table columns included), Khmer for enumerations
  (schemes, styles, blend modes, gradient types, CVD condition names, theme roles and states), the 30 reference-tool titles and
  summaries, the notes/methods/algorithms, descriptive colour names (Vivid Dark Blue -> Khmer), and `localizeReport()`.
  Colour values, numbers, units, CSS keywords, format names and the keys the workspace reads (swatches, previewCss, baseColor,
  width, height, localProcessing) are left as they are. Unknown text is left unchanged.
- core/spec.ts `makeTool`: the finished report (also the summary of file results) goes through `localizeReport` only when
  `<html lang>` is km; English output is byte-identical.
- core/kit.ts `describeColor`: Khmer name when the page is Khmer.
- Tests: __tests__/khmer-report.test.ts (English unchanged; keys/columns Khmer; reference title/summary Khmer; CVD tool; Khmer
  colour names; unknown text untouched; a sweep over all 389 tools' basic example asserting no English top-level heading remains
  except technical names, so new English keys fail the test).

## Covered slugs (Khmer headings and enumerations now Khmer; needs recapture to confirm)
All colour slugs in V012-V015, including: color-psychology-reference, color-saturation-*, color-shades/tints/tones-chart,
color-space-reference/visualizer, color-spectrum-visualizer, color-temperature-*, color-theory-reference, color-tint/tone-generator,
color-vision-deficiency-simulator, color-wheel-reference, complementary-color-palette-generator, cool/dark-color-generator,
css-* generators and references, csv/gimp-palette-importer, dark-*, darken/desaturate-color-tool, dashboard/data-visualization
palette generators, delta-e-*, deuteranomaly/deuteranopia-simulator, disabled/error/focus/foreground-color-generator,
display-p3-reference, gradient-*, grayscale-*, hex-color-picker and the rest of the listed slugs.

## Remains English (not fixed)
- Reference tools' per-row `term` (82) and `detail` (85) sentences, and named-colour palette names (231, e.g. "Blue lilac",
  RAL/Material names): about 170 prose strings not translated in this pass (slugs: the 30 *-reference tools, e.g.
  color-psychology-reference, color-space-reference, color-temperature-reference, color-theory-reference, css-color-functions-reference,
  css-blend-modes-reference, design-system-color-reference, display-p3-reference). Titles, summaries, notes ARE translated.
- Standards names ("CSS Color Module Level 4 Section 9.2", WCAG ...) stay as proper names.
- Tool titles truncated or containing English words (Saturation, Temperature, Design System ...): these come from the shared
  tool-name i18n files, not the engine. Lead/shared owner must fix.
- "Width" option shown as percent while generated CSS uses px (css-border-color-generator, css-outline-color-generator,
  gradient-angle-calculator): unit label comes from the shared options/field metadata, not my files.
- Untouched form shows the required prompt (several simulators/generators): shared form behaviour.
- Layout defects (summary pushed beyond the right edge on phone, clipped table columns, off-screen values): shared
  KeyValueReport / ResultPane CSS, not mine.
- Downloaded JSON of a report in Khmer mode now carries Khmer keys (engine-level localisation). A shared render-time
  dictionary would be cleaner; if the lead prefers it, kh.ts KEY_KH/PLAIN can be moved there as-is.

## Tests run (under the lock)
- vitest src/tools/client/color (13 files): 493 passed.
- vitest src/workspace/screens/color and src/tools/docs (5 files): 39 passed.
- tsc and i18n check not run (no i18n JSON keys added; docs expected outputs are English and unchanged, so no regeneration).

## Recapture
All V012-V015 colour slugs in locale kh (phone-kh-light, desktop-kh-dark), after the frontend is rebuilt. Priority: the reference
tools, color-vision-deficiency-simulator, css-* generators (Property label), *-generator state/role tools, delta-e-*.
