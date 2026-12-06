# Tool Content Migration & Admin Tool Studio — Report

## Result
All tool guides, FAQs and client-tool placeholders now come from PostgreSQL. The frontend has no static fallback.

- **Tools exported to the seed:** 957 (`shadowtools-backend/src/main/resources/catalog/tool-content-seed.json`, ~8.7 MB).
- **Per tool:** 4 sections (`how_to_use`, `about`, `good_to_know`, `privacy`) in EN and KH, plus FAQs in EN and KH.
- **Client-tool workspace text:** exported for the 3 client engines (json-formatter, case-converter, percentage-calculator), EN only.
- **Deleted:** `src/lib/tool-guide.ts`, and every per-tool `guide.*` block in en.json / kh.json (82 keys → the 8 chrome keys; ~320 KB → ~10 KB each).
- **Kept (as required):** `src/lib/*-tools.ts`, Flyway V1–V30, shadowtools-worker, the Google OAuth / OTP / refresh flows, and the public checks (`CatalogServiceImpl.getTool`, `PublicJobController`, `JobServiceImpl.submit`).

## Verification (what actually ran)
| Check | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npx vitest run` | **60 files, 398 tests passed** |
| `npm run i18n:check` | passed, 334 keys in en.json and kh.json |
| `next build` | succeeded; `/admin/tools/[slug]` is in the route list |
| Backend `mvn -o test` | **NOT RUN.** No Maven or Java 25 in this environment. Brace-balance checks passed on every edited Java file. **The lead must run `mvn -o test`.** |

## Backend
- `ToolContentSeeder` (new): seeds every non-deleted tool, including unpublished ones, on startup.
  - It upgrades legacy boilerplate only.
  - Admin-edited or admin-deleted content is never overwritten, so it is safe on restart.
  - It backfills `definition.workspace`.
  - `POST /admin/tools` now seeds starter EN/KH content for new tools.
- `HtmlSanitizerService` rewritten for TipTap HTML:
  - Allowed: `rt-*` classes only, plus strict inline `style` on p/h2/h3/h4/span/div/li/td/th.
  - Style allowlist: text-align, weight, size, family, colour.
  - Links get `rel="noopener noreferrer"`. Iframes limited to YouTube/Vimeo.
- Admin endpoints:
  - Preview returns all sections and FAQs including hidden ones, with translations, `engineAvailable` and `publiclyVisible`.
  - New: `PUT /admin/tools/{id}/translations` and `PUT /admin/tools/{id}/definition`.
  - Both are audited and clear the caches.
- Public content still returns only visible/active rows. Non-READY and unpublished tools still return 404 publicly.
- New Java tests (written, not run): `HtmlSanitizerServiceTest`, `ToolContentSeedTest`, `AdminToolPreviewApiTest`.

## Frontend
- `ToolDetailsSection` renders 100% from `content.sections` / `content.faqs`.
  - KH falls back to EN per field.
  - Hidden sections and inactive FAQs are skipped.
  - Format pills come from `definition.files.accept` and `definition.output`.
  - Renders nothing when there is no content.
- `tool-page.tsx` builds the FAQ JSON-LD from the database FAQs, with HTML stripped.
- `globals.css` gains `.rt-content`, `.rt-steps` (numbered badges), callouts, `rt-text/size/font/align` classes, light and dark safe.
- Bilingual `OptionField` (`labelKh`, `placeholderKh`, `helpKh`, `exampleKh`, select `labelKh`) and `definition.workspace`.
  - `OptionsForm` and `ClientToolWorkspace` read the database first, then fall back to the engine.
  - `ClientToolWorkspace` resets its state when the slug changes.
- `RichTextEditor` (TipTap):
  - Toolbar: undo/redo, P/H2–H4, B/I/U/S/code, lists, quote, code block, divider, alignment, size, font, theme-safe colours, Info/Tip/Warning callouts, link, table, HTML source.
  - It only emits sanitizer-safe `rt-*` classes.
- Admin Tool Studio at `/admin/tools/[slug]`:
  - A header strip with EN/KH preview toggle, Edit Settings and Open Public Page, using text-colour-only status.
  - Four tabs:
    - **Preview & Test:** the customer view, in the chosen language.
    - **Guide & Content:** sections CRUD with reorder, visibility and delete.
    - **FAQs:** the same.
    - **Text, SEO & Placeholders:** translations, workspace text and examples, every option in EN and KH, and raw JSON.
  - The tools table row click still opens the detail modal; the name link and the "Preview & manage content" button use `stopPropagation`.
- `I18nPreviewScope` (new) lets the preview render in a fixed language without touching cookies or storage.
- New tests: ToolDetailsSection (DB, KH, fallback, empty), OptionsForm and ClientToolWorkspace bilingual, Studio tabs, RichTextEditor.
- About 74 now-empty "guide copy" describe blocks and 45 guide-text tests were removed from the `*-tools.test.tsx` files. Their group/visual/engine assertions are kept.

## Caveats
1. Java is uncompiled and untested here. Run `export JAVA_HOME="$(/usr/libexec/java_home -v 25)" && export PATH="$JAVA_HOME/bin:$PATH" && mvn -o test` first.
2. 23 tools have FAQs with EN text only. They fall back to English in KH.
3. KH workspace placeholders for the 3 client engines are empty. Fill them in the Studio, "Text, SEO & Placeholders" tab.
4. PDF master-only tools have no definition, so their guide is generic.
5. `scripts/export-tool-content-seed.mjs` is a one-time script. It imported `tool-guide.ts`, which is now deleted, so re-running it needs that file restored from git. `tsx` was added to devDependencies for it.
6. Validation messages in `validateOptions` still use the English label.
7. The seed file is 8.7 MB. Loading it at startup is lazy and one-time.

## Files
- **Created (backend):** `ToolContentSeeder.java`, `tool-content-seed.json`, 3 test classes.
- **Created (frontend):** `scripts/export-tool-content-seed.mjs`, `components/shared/editor/{rich-text-editor.tsx, rt-extensions.ts}`, `components/admin/tool-studio/{guide-tab, faq-tab, text-tab, studio-common}`, `__tests__/{tool-content-bilingual, tool-studio}.test.tsx`.
- **Deleted:** `src/lib/tool-guide.ts`.
- **Modified (key files):**
  - Backend: `CatalogSyncService`, `CatalogServiceImpl`, `CatalogService`, `CatalogDtos`, `ToolContentService`, `AdminController`, `HtmlSanitizerService`, `JobService(Impl)`.
  - Frontend: `tool-details-section`, `tool-page`, `options-form`, `client-tool-workspace`, `tools-table`, `catalog.model`, `endpoints`, `i18n-provider`, `globals.css`, en.json, kh.json, `package.json` + lock, `/admin/tools/[slug]/page.tsx`, and about 40 test files.
