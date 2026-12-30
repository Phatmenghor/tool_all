# cColor2: Khmer row prose and palette names for the colour family

Nothing here is verified in the browser; only vitest was run.

## Done
- NEW learning-mode/frontend/src/tools/client/color/core/kh-rows.ts: `ROWS_KH` (168 per-row `term`/`detail` sentences of the
  *-reference tools, extracted from tools/reference.ts, plus a few engine sentences: simulation disclaimer, seed note,
  "normal text", mix labels) and `PALETTE_NAMES_KH` (RAL Classic descriptive names, Okabe-Ito / Paul Tol words not already
  in the colour-name table). RAL codes ("RAL 3020") are unchanged.
- core/kh.ts `khText` now also looks up ROWS_KH and PALETTE_NAMES_KH. Applied only through localizeReport when `<html lang>` is km; English output untouched.
- __tests__/khmer-report.test.ts: two new tests. (1) every row term/detail of every *-reference tool is Khmer in km, except an allowlist of proper names (sRGB, Display P3, CIE XYZ / Lab / LCH, OKLab / OKLCH, Delta E, color(), color-mix()); English run has no Khmer. (2) every RAL, Okabe-Ito and Paul Tol name has a Khmer name.

## Remains
- Correction to the earlier count: palettes.ts holds about 68 distinct descriptive names, not 231; the other named colours are the 148 CSS keywords and Tailwind/Material/Bootstrap identifiers (blue, primary, aliceblue ...). These are code identifiers and are deliberately left as they are (also user sample inputs such as "Brand blue", "Coral").
- Khmer wording is my own translation; a native-speaker review of kh-rows.ts is advisable (technical terms such as ក្រូម៉ា, លាំពណ៌ follow the existing kh.ts glossary).
- Items from cColor report that are not mine: tool titles in shared i18n, Width unit label, phone layout.

## Tests
- vitest src/tools/client/color/__tests__/khmer-report.test.ts: see result line below.
- Full src/tools/client/color run was started under the lock; see result line below.

## Recapture (locale kh, phone-kh-light, desktop-kh-dark, after frontend rebuild)
All 30 *-reference slugs (color-psychology-reference, color-space-reference, color-temperature-reference, color-theory-reference,
css-color-functions-reference, css-blend-modes-reference, design-system-color-reference, display-p3-reference, color-wheel-reference,
ral-color-reference and the rest), color-vision-deficiency-simulator, palette generators that show Okabe-Ito/Paul Tol names.
