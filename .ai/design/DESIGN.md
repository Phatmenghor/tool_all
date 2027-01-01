# ShadowTools design specification

Canonical, reusable design spec derived from the code. Source of truth stays the code; this file is the summary and the
Design tokens and patterns reference. Paths are under `shadowtools/frontend/` unless stated. Anything marked
"not confirmed" was not verified in code. Related: `.ai/standards/development.md`, `.ai/design/components.md`,
`docs/DESIGN_MIGRATION.md`.

## 1. Brand identity
- Visible name: **ShadowTools**, read from `SITE_NAME` (`src/lib/site.ts`, `src/config/env.ts`)
  which is set by `NEXT_PUBLIC_SITE_NAME`. Never hardcode the name in a string.
- Approved logo: the "S" mark `public/brand/logo.svg` (viewBox 127 128 1000 1000, three paths: `#576bfa`, `#220e8c`,
  `#0844fc`), same artwork in both themes. Also `src/app/icon.svg`, `public/favicon.ico`.
- Only brand component: `src/components/site/brand-logo.tsx` (`BrandLogo`, `BrandMark`). Hero art: `site/hero-art.tsx`.
- Style: calm blue-gray, indigo/blue primary, soft cards, generous radius.

## 2. Colour tokens (`src/styles/globals.css`, HSL triplets used as `hsl(var(--x))`)
Components use semantic tokens only; raw white/black only for document paper, media frames, crop handles.

Light theme (`:root`):
| Token | Value | Token | Value |
|---|---|---|---|
| `--background` | 216 45.45% 97.84% | `--card` / `--surface` / `--field` / `--popover` | 0 0% 100% |
| `--card-hover` | 220 100% 98.24% | `--title` | 220 42.86% 10.98% |
| `--heading` | 219.13 35.38% 12.75% | `--foreground` | 217.24 32.58% 17.45% |
| `--description` | 216 17.59% 39.02% | `--muted-foreground` | 215.38 16.32% 46.86% |
| `--primary` | 225.94 80.67% 53.33% | `--primary-hover` / `-active` | 226.74 72.88% 46.27% / 226.85 73% 39.22% |
| `--brand` / `--brand-soft` | 224.66 73.95% 53.33% / 221.25 100% 96.86% | `--link` | 224.75 69.96% 50.39% |
| `--secondary` / `--muted` / `--accent` | 210 40% 96.08% | `--border` | 216 30.61% 90.39% |
| `--border-subtle` / `-strong` | 216 29.41% 93.33% / 212.73 26.83% 83.92% | `--input` | 215 17.14% 58.82% |
| `--ring` | 225.4 87.91% 57.84% | `--destructive` / `--error` | 0 73.71% 41.76% |
| `--success` | 162.93 93.55% 24.31% | `--warning` | 22.73 82.5% 31.37% |
| `--info` | 224.28 76.33% 48.04% | `--heart` | 346.84 77.17% 49.8% |
Also: `--processing`, `--network`, `--pending`, `--offline` (each with `-text`, `-foreground`, `-50/-100/-500/-600`,
`-hover`), `--chart-1..5`, `--viz-1..4`, `--sidebar-*`, `--header`, `--toolbar`, `--editor`, `--selection`, `--overlay`.
Category colours: in `globals.css` / `tailwind.config.ts` (values not copied here).

Dark theme (`.dark`, class strategy `darkMode: ["class"]`): **approved by the owner and must be preserved.**
| Token | Value | Token | Value |
|---|---|---|---|
| `--background` / `--header` | 220 25.71% 6.86% | `--card` / `--toolbar` / `--field` | 218.57 23.33% 11.76% |
| `--card-hover` | 217.14 25.93% 15.88% | `--popover` | 220 28% 14.71% |
| `--surface` | 218.57 26.92% 10.2% | `--editor` | 220 30.61% 9.61% |
| `--title` / `--heading` | 214.29 41.18% 96.67% | `--foreground` | 216.92 33.33% 92.35% |
| `--description` | 214.62 21.67% 76.47% | `--muted-foreground` | 215 20.22% 65.1% |
| `--brand` / `--link` | 224.18 100% 78.43% | `--border` | 217.14 19.63% 20.98% |
| `--ring` | 222.52 100% 75.1% | `--destructive` | 352.58 95.7% 81.76% |
`--primary` is unchanged in dark. Full dark set (remaining tokens): `.dark` block in `globals.css`.
Contrast: 200 token pairs computed and passed (`docs/DESIGN_MIGRATION.md`); recheck after any token change.
`tailwind.config.ts` also keeps legacy palettes (`brand` indigo 50-950, `status.*`, `neutral`, `gray`): prefer the CSS tokens.

## 3. Typography
- Fonts, self-hosted via `next/font/local` (`src/i18n/fonts.ts`; no font service contacted): **Inter** (`--font-latin`,
  `public/fonts/Inter-latin.woff2`), **Geist Mono** (`--font-mono`, code and editors), **Noto Sans Khmer**
  (`--font-khmer`, 400-700). Tailwind `font-sans` = latin, khmer, system-ui; `font-mono` = mono, khmer, ui-monospace.
- Khmer: always keep `--font-khmer` in the stack; no generic fallback before it. `.title-hero:lang(km)` uses a smaller
  clamp. Buttons and badges carry Khmer-safe padding; line heights `--line-ui` 1.6, `--line-heading` 1.25, `--line-hero` 1.15,
  `--line-button` 1.5.
- Type classes: `title-hero` clamp(2.25rem, 1.2rem+4.4vw, 5rem) weight 750; `title-page` 1.625rem/700; `title-tool`
  1.375rem/700; `title-section` 1.3125rem/650; `title-card` 1.0625rem/600. Tailwind sizes: xs 0.8125rem, sm 0.9375rem,
  base 1rem. Weights: body 400, label 500, button/component 600.

## 4. Spacing and radius
- Spacing: Tailwind 4px scale; card grid gap 1rem (below 640px), 1.5rem from 640px.
- Radius scale: `--radius-xs` 6, `-sm` 10, `-md` 14, `-lg` 18, `-xl` 22, `-2xl` 26, `-3xl` 32px. Component radii via `--r-*`:
  control 14, control-sm 12, control-lg 16, menu 18, popover 20, tooltip 12, toast 18, alert 16, panel 20, card 22,
  category-card 24, section 24, header 20 (24 from 768px), dialog 26, sheet 28. Use Tailwind names (`rounded-card`, etc.).
- Control heights: `--control-sm` 38, `--control-md` 46 (Tailwind `h-10`), `--control-lg` 54; `--touch-target` 44px minimum.
- Header height `--header-height` 70px (84px from 768px); `--tool-header-height` 52px.

## 5. Shadows and motion
- `--shadow-sm/--shadow/-md/-lg/-xl`, `--shadow-header`, `colored` (primary at 15%). Glass: `--glass`, `--glass-blur` 22px.
- Motion: `--transition-fast` 120ms, normal 180, medium 220, slow 300, entrance 400; `--ease-smooth`.
- Z-index: header 40, overlay 50, toast 60.

## 6. Icons
`lucide-react` only. Category icons: `site/category-icon.tsx`; tool badge: `site/tool-icon-badge.tsx`. Icon colour `--icon`.
Icon-only buttons need an `aria-label` from i18n.

## 7. Responsive and layout
- Tailwind default breakpoints (no custom `screens` found): sm 640, md 768, lg 1024, xl 1280, 2xl 1536.
- Verification widths (all must work, no horizontal scroll, touch targets 44px on phones): **320, 375, 390, 430, 768,
  1024, 1280, 1366, 1440, 1920**.
- Layout: single-column below 640; `ui-card-grid` auto-fills columns from 640 (min about 19rem). Wordmark hides below 400px.
  Search shows from `lg`; below `md` a menu button.

## 8. Navigation and header
- One header, `components/site/public-navbar.tsx`, identical on every public route. Left: logo and name, All tools,
  Categories. Right: search (`site/search-box.tsx`; button below `lg`), Favorites heart, profile menu
  (`components/profile/public-profile.tsx`). Language, appearance, sign in/out only in the profile menu.
- Menus share `MENU_SURFACE` (`custom/app-popover.tsx`), rows 44-48px. Active item = soft background with `aria-current`.
- Related: `site/breadcrumbs.tsx`, `site/category-menu.tsx`, `site/site-footer.tsx`, `site/back-to-top.tsx`,
  `site/theme-toggle.tsx`, `site/locale-switcher.tsx`. Sidebar tokens: `--sidebar-*`; sidebar component details not confirmed.

## 9. Tool cards and infinite lists
- `site/tool-card.tsx`, `site/tool-grid.tsx`, `site/category-card.tsx`, `site/category-grid.tsx`, classes `ui-card-link`,
  `ui-card-grid`, `title-card`. Cards lift on hover (disabled for reduced motion), focus ring on `:focus-visible`.
  Public view counts and ranks are not shown.
- `site/infinite-list.tsx`: IntersectionObserver requests the next batch about 700px before the end; a "load more"
  button appears only without IntersectionObserver or after an error. Also `empty-state.tsx`, `error-state.tsx`.
- Tool pages: `site/tool-header.tsx`, `tool-title.tsx`; workspace parts in `src/workspace/`.

## 10. Form controls and shared components
Reuse, never rebuild. Full list (generated): `.ai/design/components.md`; need-based table: `docs/DEVELOPMENT.md`.
Under `src/components/custom/`: `app-button`, `app-input`, `app-textarea`, `app-select`, `app-combobox`, `app-checkbox-field`,
`app-date-picker`, `app-color-input`, `app-tabs` (never hand-build `role="tablist"`), `app-modal`/`app-dialog`, `app-alert`,
`app-badge`, `app-card`, `app-avatar`, `app-popover`, `app-code-editor`, `app-download-menu`. Fields: top label, 46px box,
no native date input. Raw shadcn primitives in `components/ui` only through these wrappers.

## 11. Authentication screens
- Routes `src/app/(auth)`, shared layout and `site/auth-card.tsx` (`AuthCard` takes `hero` copy, shown from 1024px; no
  subtitle inside the card). Helpers: `components/auth/` (`auth-toast.ts`, `auth-styles.ts`, `auth-providers.tsx`,
  `google-sign-in-button.tsx`, `auth-preferences.tsx`).
- Look: `.auth-shell` tokens at the end of `globals.css` (light and dark variants). Each theme has its own artwork, never a
  tinted copy of the other: light `public/images/auth/auth-bg-light.svg` (pearl white, sky, cyan, lavender; clean left for the
  hero), dark `auth-bg.webp` and `auth-bg-mobile.webp`. Frosted glass card (light about 92% white, soft blue shadow). The art
  is scoped to `.auth-shell`; regular app pages stay plain. Sign-in, sign-up, sign-out show one short toast each; redirect rules unchanged.

## 12. Toasts
`sonner` only (mounted from `src/context/client-provider.tsx`, styled under `.app-toaster` in `globals.css`), top right
below the header, 4 s (errors from `showToast` 6 s), radius `--r-toast`, z-index 60. Popover surface; the status token
colours the icon and left edge. Text from i18n; one short toast per action.

## 13. Accessibility
- Focus: global `:focus-visible` outline 2px `--ring`, offset 2px (`globals.css` ~line 738); focus ring for keyboard only.
- Contrast: use token pairs only (computed AA check); `prefers-contrast: more` and `prefers-reduced-transparency` handled.
- `prefers-reduced-motion: reduce` disables hover lift and animations; any new motion must respect it.
- Keyboard: every control reachable and operable; menus, options, tabs via Radix roles; search suggestions support keyboard.
- ARIA: icon-only controls labelled (i18n), `aria-current` for active nav, `aria-invalid` on bad fields, live regions for
  results and errors. Touch target at least 44px.

## 14. Interaction states
Every interactive component defines: default, hover (`*-hover` tokens), focus-visible, active (`--primary-active`),
disabled (`--disabled`, `--disabled-foreground`), loading (`AppButton` loading prop, skeleton/spinner), empty
(`empty-state.tsx`), error (`error-state.tsx`, `AppAlert`, `aria-invalid`), success. Check light, dark, English, Khmer.

## 15. English and Khmer text
- All visible text, `aria-label`s and toasts via `useOptionalI18n().t("key")` from `src/i18n/messages/en.json` and
  `kh.json`: same keys and `{placeholders}` in both. No inline `t("English", "ខ្មែរ")` pairs, no hardcoded strings.
- Verify: `npm run i18n:check` (`scripts/check-i18n.mjs`). Khmer needs room: no fixed-width labels, no clipped line height.

## 16. Designing in code
- The running site and `shadowtools/frontend/src` are the design reference: inspect the page, reuse the shared component, change the shared component, preview on localhost, fix what the rendered page shows.
- Google Stitch is optional, only for a genuinely new visual concept. Never upload credentials, private source or customer data; treat its output as a reference and implement with the existing components and tokens. No external design platform is required.

## 17. Permanent rules for every agent (Codex, Claude, Antigravity and any other worker)
1. Light and dark themes are both complete themes (system mode picks one). Every page, component, dialog, dropdown, form, background and state supports both; keep geometry identical across themes, no theme flash, preference persists.
2. English and Khmer always; desktop, tablet and mobile always.
3. Reuse the existing tokens and shared components; one implementation per UI element, no duplicates; consistent spacing and corner radii.
4. Semantic tokens in `globals.css`, no scattered hardcoded colours (document, QR and media canvases may stay white or black by design).
5. Accessibility (contrast, keyboard, focus, reduced motion) and performance (small local assets, no needless dependencies).
6. Decorative backgrounds stay on the auth routes; app pages stay clean and task-focused.
7. No Figma or other external design dependency; the frontend source is the design reference.
8. No extra documentation, backups, screenshots or permanent test artifacts.
9. Laptop first: desktop interfaces are sized for 1280x720 to 1600x900 CSS viewports (15-inch laptops with taskbar and toolbars), then scale up to 1920, 2560 and 4K, and down to tablet and mobile (320-430px, inputs 16px there). The laptop tier in `globals.css` (1024-1919px wide, or any window under 860px tall) is about 10-15% denser than large monitors: controls 34/42/48px, header 68px, titles 26/24/22px, auth card 440px. Size through tokens and `clamp()`/`rem`/container queries; never CSS zoom, transform scale or a lowered root font size, and keep Windows scaling, browser zoom and accessibility preferences working. Khmer keeps its taller line height.
