# ShadowTools UI/UX Modernization Checklist

## 1. Design System & Theme Architecture
- [x] Centralized semantic CSS tokens in `src/styles/globals.css` (Light `#F8FAFC` / `#FFFFFF` + Dark `#090D16` / `#111827` + Brand `#2563EB` / `#3B82F6` + Status + Sidebar)
- [x] Bilingual typography: `Plus Jakarta Sans` + `Noto Sans Khmer` via `next/font/google` (`src/i18n/fonts.ts`)
- [x] Khmer `:lang(km)` line-height (`1.7` body, `1.35` headings, `letter-spacing: 0`) & `padding-block: 2px` on buttons/badges
- [x] Removed `html { font-size: 75% }` and `body:has(.public-shell)` scale hack
- [x] Replaced hardcoded `#4f46e5` in `#nprogress` with `hsl(var(--primary))`
- [x] Added `ThemeProvider` (`light` | `dark` | `system`) with `localStorage` persistence & `matchMedia` listener
- [x] Fixed `src/app/layout.tsx` anti-flash script to support `system` mode
- [x] Synced `sonner` `<Toaster>` and `react-toastify` `<ToastContainer>` with active resolved theme
- [x] Upgraded `ThemeToggle` (`src/components/site/theme-toggle.tsx`) with Light / Dark / System selector
- [x] Respect `prefers-reduced-motion` across all animations

## 2. Localization (EN + KH)
- [x] `I18nProvider` + `useI18n()` (`src/context/i18n-provider.tsx`) with cookie + `localStorage` persistence and `html[lang]` updates
- [x] Complete `src/i18n/messages/en.json` and `src/i18n/messages/kh.json` (140 matching keys)
- [x] Added `npm run i18n:check` validation script (`scripts/check-i18n.mjs`)
- [x] Upgraded `LocaleSwitcher` (`src/components/site/locale-switcher.tsx`) and added to `TopBar` + `SiteHeader`

## 3. Layouts, Components & Pages
- [x] `src/app/(site)/layout.tsx`, `SiteHeader`, `SiteFooter`, `SearchBox`, `account/layout.tsx` (`max-w-7xl`, `h-16` `backdrop-blur-md`)
- [x] `CategoryCard`, `ToolCard`, `CategoryIcon` (`strokeWidth={1.85}`, `w-10 h-10` icon containers, `p-4`/`p-5` cards)
- [x] Migrated hardcoded colors in `card-header-section.tsx`, `custom-avator.tsx`, `custom-select.tsx`, `password-field.tsx`, `form-footer.tsx`, `enum-style.tsx`, `topbar.tsx`, `(site)/page.tsx`, `pricing/page.tsx`, `admin/page.tsx`
- [x] Dynamic DB-backed FAQs (`/api/v1/public/faqs`) for `faq/page.tsx` and `pricing/page.tsx`

## 4. Verification & Testing
- [x] `npm run i18n:check`
- [x] `npm run typecheck`
- [x] `npm test` (6 files, 49 tests)
- [x] `npm run build`
- [x] Live browser verification (Light/Dark/System, EN/KH, Desktop & Mobile)
