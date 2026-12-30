---
name: design
description: Design or change interface, styling, translation and responsive behaviour directly in the Next.js code, using the shared components and tokens and the running website.
---

## Purpose
Keep one consistent UI and UX through shared components and design tokens.

## When to use
New page, redesign, new component family, any visual, translation, theme or responsive change.

## Required context
`.ai/design/DESIGN.md` (tokens, patterns), `learning-mode/frontend/src/styles/globals.css`, the existing shared components.

## Process
1. Inspect the running site (localhost:3000) and the existing shared components first. Improve the shared component rather than one screen; never add a component when a shared one can be improved.
2. Implement in code with semantic tokens only; keep approved colours, logo, typography, light and dark themes and the authentication design.
3. Responsive at desktop, tablet and phone; accessibility (labels, keyboard, contrast, touch target); states: empty, loading, result, success, error.
4. English and Khmer together: same keys in `en.json` and `kh.json`, Inter and Noto Sans Khmer, no hardcoded strings.
5. Preview the rendered page, fix what it shows, repeat. Google Stitch is optional for a genuinely new concept only.

## Verification
Component tests, `npm run i18n:check`, contrast checks for token changes, and a look at the rendered page in light and dark, English and Khmer, at three widths.

## Completion
Shared component and token changes in code; DESIGN.md updated only if a shared decision changed.
