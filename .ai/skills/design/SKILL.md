---
name: design
description: Design or change interface, styling, translation and responsive behaviour using the shared design system, with Google Stitch and Figma where available.
---

## Purpose
Keep one consistent UI and UX through a shared design system and shared components.

## When to use
New page, major redesign, new component family, any visual, translation, theme or responsive change.

## Required context
`.ai/design/DESIGN.md` (tokens, patterns, coverage), `.ai/design/components.md`, `standards/development.md` (UI and design rules), `learning-mode/frontend/src/styles/globals.css`.

## Process
1. Inspect the existing screens and shared components first; improve the shared component rather than one screen. Never create a new component when a shared one can be improved.
2. Google Stitch for new pages, major redesigns and new component families; Figma as the editable reference. Use them only when the integration is available: record availability in the design notes, never upload secrets or private source, and do not create a project per feature.
3. Record shared decisions in `design/DESIGN.md`, not in per-screen copies.
4. Use semantic tokens only; responsive at desktop, tablet and phone; light and dark; accessibility (labels, keyboard, contrast, `--touch-target`); states: empty, loading, result, success, error.
5. English and Khmer together: same keys in `en.json` and `kh.json`; Inter / Noto Sans Khmer typography, no hardcoded strings.
6. Plan which states each screen needs and hand the component choices to development.

## Verification
Component tests, `npm run i18n:check`, the existing contrast checks for token changes. Visual check (light and dark, en and km, three widths) only where the owner allows browser runs and screenshots; otherwise 'deferred to owner', never passed.

## Completion
Design notes with component choices, states and Stitch/Figma availability; DESIGN.md and components reference updated if they changed.
