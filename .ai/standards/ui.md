# UI, design tokens and translation

- Tokens, type classes (`title-hero/page/tool/section/card`), `ui-card-link`, `ui-card-grid`, category colours,
  radius and motion: `learning-mode/frontend/src/styles/globals.css` and `tailwind.config.ts`. These files are the source
  of truth; do not copy values into documents. Progress of the current design system: `docs/DESIGN_MIGRATION.md`.
- Components use semantic tokens only; raw white/black only for document paper, media frames and crop handles.
- Radius through `--r-*` variables; control heights through `--control-sm|md|lg`; touch targets at least
  `--touch-target`.
- Fonts are self-hosted (Inter, Geist Mono, Noto Sans Khmer, `src/i18n/fonts.ts`).
- Light and dark, English and Khmer, desktop, tablet and phone; empty, loading, result, success and error states.
- All visible text, `aria-label`s and toasts come from `src/i18n/messages/en.json` and `kh.json` via
  `useOptionalI18n().t(...)`: same keys and `{placeholders}` in both. No `t("English", "ខ្មែរ")` pairs, no hardcoded strings.
- Tabs use `AppTabs`; never hand-build `role="tablist"`. Component table: `docs/DEVELOPMENT.md`.

## Public header
- One header (`components/site/public-navbar.tsx`) on every public route, same geometry everywhere; no per-route hiding.
- Left: logo and name, All tools, Categories. Right: search (from `lg`; a search button below), Favorites heart, profile
  menu; below `md` a menu button. The wordmark hides below 400px.
- Language, appearance, sign in / out live only in the profile menu (`components/profile/public-profile.tsx`), for
  guests too. Header menus share `MENU_SURFACE` (`components/custom/app-popover.tsx`); rows are 44-48px.
- Active navigation is a soft background (`aria-current`); the focus ring is for keyboard (`focus-visible`) only.

## Brand
`components/site/brand-logo.tsx` (`BrandLogo`, `BrandMark`) is the only brand component; same artwork and colours as
`public/brand/logo.svg`, in both themes.

## Authentication screens
- Art background, glass card and hero copy: the `.auth-shell` tokens at the end of `globals.css` (both themes, images in
  `public/images/auth/`). `AuthCard` takes the `hero` copy, shown from 1024px; no subtitle inside the card.
- Sign-in, sign-up and sign-out each show one short toast (`components/auth/auth-toast.ts`), then keep the redirect rules.
- Routes under `app/(auth)` share its layout (preferences control, safe areas, natural scroll) and `AuthCard`
  (`components/site/auth-card.tsx`): 496px (`wide`: 660px, register), left-aligned heading.
  Spacing, control sizes, short-screen tightening and autofill colours are the `.auth-*` rules at the end of `globals.css`. The brand (top left, the one link home) and the
  language/appearance control (top right) sit in `components/auth/auth-header.tsx`; no brand in the card, no back arrow.
- Forms use `AUTH_FORM` / `AUTH_BUTTON` (`components/auth/auth-styles.ts`) with `TextField` / `PasswordField`:
  `hideRequiredMark`, correct `autoComplete`, visibility toggle, loading state on submit.
- Related fields may share a row through `FORM_GRID` (`components/shared/form-field/form-grid.ts`), sized by container
  width; long inputs, editors and primary actions stay full width.
- Order: email form, `AuthProviders` (`components/auth/auth-providers.tsx`: "or" divider, Google, Telegram, one "coming
  soon" line; unintegrated providers are inert previews), one footer link. Recovery messages never reveal whether an account exists.
