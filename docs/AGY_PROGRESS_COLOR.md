# Color Tools: progress (resume file)

Brief: docs/COLOR_TOOLS_BRIEF.md, manifest docs/color-tools-manifest.json (386 tools, 13 groups). Migration V68.

## Architecture decisions
- Engines in `shadowtools/frontend/src/tools/client/color/` (replaces the old 22-tool folder; old golden.json removed). Maths with `culori` (added to package.json; already installed transitively, MIT, tree-shaken via `culori/fn`).
- Client category key stays `"color-tools"` in slugs.ts and lists all 386 slugs (the 5 old slugs keep their URLs).
- Every tool = one `ColorTool` spec (`options` + `run`) built by family factories (core/ + tools/*).

## Done (files in shadowtools/frontend/src/tools/client/color/)
- core/space.ts (culori modes, parse, formats, CSS Color 4 gamut mapping), core/metrics.ts (WCAG, APCA-W3 0.0.98G-4g, DeltaE 76/94/2000, CVD, kelvin, blend modes, harmony), core/spec.ts (option kit), core/kit.ts, core/generate.ts, core/palette.ts, data/palettes.ts (Tailwind, Material, Bootstrap, RAL subset, Okabe-Ito).
- tools/pick.ts (group 1, 25 tools), tools/convert.ts (group 2, 48), tools/palette.ts (group 3, 31 of 33; exporter/importer go in io.ts). Written, NOT yet type-checked.
- __tests__/core.test.ts passes (vectors: P3, Lab D50/D65, OKLab, Sharma CIEDE2000, WCAG, APCA).
- i18n parts color-tools.{en,kh}.json created and registered in parts/index.ts. Old common.ts and golden.json removed; old workspace test calc-units-color-qr.test.ts still imports the removed golden (fix later).
- index.ts currently registers pick + convert only (palette not yet added).

## Plan / remaining (in order)
1. tools: mix.ts (group 5, + tints-and-shades-generator legacy), gradient.ts (+core/gradient.ts), a11y.ts (+color-contrast-matrix-checker), image.ts (+core/image.ts), css.ts, theme.ts, analyze.ts, charts.ts, io.ts (ASE/ACO/GPL/sketch etc + exporter/importer), reference.ts (30 refs, EN+KH data).
2. Manifest tweaks: add "reuse":"existing" to css-gradient-generator and color-harmony-generator; add top-level legacyMoved for 3 old slugs (tints-and-shades-generator -> color-mixing-and-adjustment, color-contrast-matrix-checker -> color-accessibility-tools, color-picker-inspector -> color-pickers-and-generators); SeededToolFamilies loader.
3. slugs.ts "color-tools" list (389), client/index already maps; regenerate client-manifest (node scripts/generate-client-manifest.mjs).
4. screens (src/workspace/screens/color/*, override old calc-units-color-qr color registrations), docs (src/tools/docs/color/*, registry), KH names, seed V68 via scripts/export-color-specs.mjs, backend tests update, verify-color-tools/ui scripts, docs/COLOR_TOOLS.md + COLOR_VERIFICATION.md, gates.
