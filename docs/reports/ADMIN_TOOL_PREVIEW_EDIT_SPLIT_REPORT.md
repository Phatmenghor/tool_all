# Admin Tool Preview / Full Edit Split — Report

## Verification (run from a Linux copy of `shadowtools-frontend`, not on the Mac)
| Command | Result |
|---|---|
| `rm -rf .next && npx tsc --noEmit` | clean, no errors |
| `npm run i18n:check` | passed, 380 keys in en.json and kh.json |
| `npx vitest run` | **61 files, 405 tests, all passed** (previously 60 files / 398 tests) |
| `next build` | compiled successfully; `/admin/tools`, `/admin/tools/[slug]` and `/admin/tools/[slug]/edit` are in the route list |

Not done: no live-browser check, and the backend was not touched or run.

## What changed
- **Routes:** added `ROUTES.DASHBOARD.TOOL_EDIT`. The edit breadcrumb is `Dashboard > Tool catalog > <slug> > Edit`, with the slug linking to the preview.
- **`/admin/tools`:**
  - The tool name and the Preview button go to the preview page. The tooltip is now "Preview tool".
  - Edit and row-edit go to `/edit`. The `?tab=text` hack is gone.
  - There is still no `+ New` button.
- **Preview page `/admin/tools/[slug]`:** preview only, with no edit tabs.
  - Header (`CardHeaderSection`): back, the tool name in the chosen language, an EN/KH toggle, an Edit link, and Open public page when the tool is public.
  - Slug and a text-colour-only status/visibility/engine row.
  - Below it: the customer tool header card, `ToolWorkspace` (previewMode) and `ToolDetailsSection`, wrapped in the language preview scope.
- **New edit page `/admin/tools/[slug]/edit`:**
  - Header (`CardHeaderSection`): back, title "Edit: <name>", a Preview tool link, and Open public page when public.
  - Three tabs: General, Text & Definition; Guide & Content; FAQs.
  - A slug change on save redirects to the new edit URL.
  - Loading, not-found and error states use the shared skeleton and status page.
- **Tool Studio components:**
  - Dropdowns are Radix `SelectInput`, and the 2-per-row `FormSection` grid, `FieldShell`/`TextInput`/`CheckInput`, `AppCard`/`AppCardContent` and `h-10` fields are used throughout.
  - Row actions (move up/down, show/hide, edit, delete) use `ActionButton` with tooltips; delete is destructive.
  - The editor's font-size and font-family dropdowns were native selects too, so they now use Radix.
  - Dead code removed: the `draftMode` props, `createTool`, `createStarterSections`, and the unused `tool-modal.tsx`.
- **i18n:** added `editTitle`, `previewTool` and the three new tab names in both languages. The old "Preview & Test" and "Text, SEO & Placeholders" tab keys are removed.

## Tests
- **Edit breadcrumbs:** added to `admin-tool-preview.test.tsx`.
- **New file `admin-tool-pages.test.tsx`:**
  - The preview page has no tabs, an Edit link to `/edit`, and Open public page.
  - The edit page has three tabs, a Preview link, and the heading "Edit: <name>".
- **No-native-`<select>` test in `tool-studio.test.tsx`:** the general settings card, definition editor and guide editor render zero native selects.
- **Existing Tool Studio tests:** still pass.

## Files
- **Created:**
  - `app/(dashboard)/admin/tools/[slug]/edit/page.tsx`
  - `components/admin/tool-studio/use-admin-tool.tsx`
  - `__tests__/admin-tool-pages.test.tsx`
- **Deleted:** `components/admin/tool-modal.tsx`.
- **Rewritten:**
  - `tools/[slug]/page.tsx`
  - `general-settings-card.tsx`
  - `translations-card.tsx`
  - `definition-editor.tsx`
  - `guide-tab.tsx`
  - `faq-tab.tsx`
- **Modified:**
  - `studio-common.tsx`
  - `rich-text-editor.tsx`
  - `routes.ts`
  - `tools/page.tsx`
  - `tools-table.tsx`
  - en.json and kh.json
  - `admin-tool-preview.test.tsx`
  - `tool-studio.test.tsx`

## Note for the team leader
The frontend server needs a restart. The `.next` folder in the repo still holds the old build until you rebuild there.
