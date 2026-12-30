# Design system migration (started 2026-12-30)

Spec: calm blue-gray design system, light and dark (tokens, type, cards, header, logo, hero). Status words below mean
exactly what was run; a shared-component change does not make a tool "verified".

## Where the design lives
- Tokens, type classes (`title-hero/page/tool/section/card`), `ui-card-link`, `ui-card-grid`, category colours, brand and
  motion rules: `learning-mode/frontend/src/styles/globals.css`; Tailwind names in `tailwind.config.ts`.
- Fonts (self-hosted): Inter, Geist Mono, Noto Sans Khmer (`src/i18n/fonts.ts`). Inter from @fontsource-variable/inter
  (download approved by the owner 2026-12-30).
- Logo: `components/site/brand-logo.tsx` (+ `app/icon.svg`, `public/favicon.ico`). Hero art: `components/site/hero-art.tsx`.
- Rule: components use semantic tokens only. White/black stay only for document paper, media frames and crop handles.

## Progress
| Area | State |
|---|---|
| Tokens (light/dark), 200 contrast pairs | done, computed check passed |
| Type scale, control sizes, radii, motion | done |
| Header, mobile menu and search, logo, footer, hero | done |
| Tool, category and child cards; public view counts and ranks removed | done |
| Search suggestions (keyboard, empty state) | done |
| Workspace frame, pane headers, shared button/card/dialog/sheet | done |
| Per-tool screens | inherit the tokens and shared parts; NOT individually verified |

## Per-tool verification
See the final counts at the bottom of this file. Theme, EN/KH, responsive, functional and visual review are tracked per
tool only when actually run against that tool.
