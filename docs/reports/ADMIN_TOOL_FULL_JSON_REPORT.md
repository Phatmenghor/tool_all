# Admin Tool: Full JSON Editor — Report

## Backend (not compiled here: Maven unavailable in this environment)
- `ToolFullUpdate` DTO (general, translations, definition, sections, faqs) in `CatalogDtos`.
- `ToolContentService.syncSections/syncFaqs`: upsert by key/id, soft-delete removed items, revive soft-deleted keys (unique tool_id+section_key), all HTML through `HtmlSanitizerService`.
- `CatalogService(Impl).updateToolFull` (@Transactional, caches evicted, audit `UPDATE_FULL`).
- `PUT /api/v1/admin/tools/{id}/full` (admin only).
- Test `fullUpdateReplacesGeneralTranslationsDefinitionSectionsAndFaqsAtomically` in `AdminToolPreviewApiTest`.
- Brace/paren balance check passed on all 5 edited Java files. **Please run:** `export JAVA_HOME="$(/usr/libexec/java_home -v 25)" && export PATH="$JAVA_HOME/bin:$PATH" && mvn -o clean test`

## Frontend
- `TOOL_FULL` endpoint, `studioApi.saveFull`.
- New `tool-studio/json-tab.tsx`: Format / Copy / Reset / Save all JSON, live validation (exact parse error, Save disabled when invalid), monospace textarea; slug change redirects to the new edit URL.
- Edit page now has 4 tabs (General, Guide, FAQs, Full JSON). Preview page stays preview-only.
- i18n `admin.toolStudio.json.*` + `tabs.json` in en/kh.

## Verification (actual)
- `npx tsc --noEmit`: clean
- `npm run i18n:check`: 391 keys verified
- `npx vitest run`: 61 files, 407 tests passed
- `next build`: compiled; `/admin/tools`, `/admin/tools/[slug]`, `/admin/tools/[slug]/edit` present
