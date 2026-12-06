# Admin Tool Preview & Live Test — Report

Flyway, shadowtools-worker, the Google/OTP/refresh flows and the public checks (`getTool`, `PublicJobController`, `submit`/`resolveUsableTool`) were not changed.

## Files
**Backend** (`shadowtools-backend/src/main/java/com/shadowtools/features/`)
- `catalog/service/CatalogService.java`, `CatalogServiceImpl.java`: `getToolForAdmin(slug, locale)` (any non-deleted tool, no status/publish/enabled/category filter, uncached). The detail builder is shared with `getTool`, so the response is identical. `tool.usable` still reflects real public usability.
- `catalog/dto/CatalogDtos.java`: `AdminToolPreviewResponse(detail, engineAvailable, publiclyVisible, effectiveEngineCode, effectiveStrategy, content)`.
- `catalog/service/ToolContentService.java`: `getPreviewContent(slug)` (sections and FAQs for non-public tools).
- `jobs/service/JobService.java`, `JobServiceImpl.java`: `submitPreview(...)`. The shared logic moved into `executeJob(..., countUsage)`; `submit` passes `true`, preview passes `false`, so `bumpToolUse` is skipped. A missing engine returns 503 `TOOL_UNAVAILABLE` ("Engine '<code>' is not available on the processing worker yet."). File validation and `requireRegistered` still run.
- `admin/controller/AdminController.java`: `GET /api/v1/admin/tools/preview/{slug}` and `POST /api/v1/admin/tools/preview/jobs` (multipart, 201). Both are admin-only; the slug is validated.
- NEW test `src/test/java/com/shadowtools/feature/AdminToolPreviewApiTest.java` (3 tests): 401/403/404; PLANNED tool gives admin 200 but public 404 and public job rejected, preview job 201 with `useCount` unchanged; missing engine gives 503 `TOOL_UNAVAILABLE`.

**Frontend** (`shadowtools-frontend/src/`)
- `constants/api/endpoints.ts` (`TOOL_PREVIEW`, `TOOL_PREVIEW_JOBS`), `constants/app-routes/routes.ts` (`TOOL_PREVIEW`, breadcrumbs `Dashboard > Tool catalog > slug`).
- `components/tools/tool-workspace.tsx`: `previewMode`, `submitEndpoint`, `engineAvailable`. Defaults leave public behaviour unchanged. In preview the "coming soon" card is skipped, CLIENT_SIDE tools use `ClientToolWorkspace`, server tools get the full form, and an inline notice shows when the engine is missing.
- NEW `app/(dashboard)/admin/tools/[slug]/page.tsx`: preview bar (text-color-only status, visibility and engine; Edit tool opens `ToolModal`, with slug-change redirect; Open public page only when `publiclyVisible`), customer-identical header, workspace, `ToolDetailsSection`, skeleton, 404 and error `AppStatusPage`. The workspace is keyed by slug, so switching tools resets state.
- `components/tables/tools-table.tsx` and `admin/tools/page.tsx`: the tool name links to `/admin/tools/{slug}` (no `target`, `stopPropagation`); new "Preview & test" `Play` button; the actions cell stops propagation.
- `models/catalog/catalog.model.ts` (`AdminToolPreview`), `i18n/messages/{en,kh}.json` (`admin.toolPreview.*`).
- NEW test `__tests__/admin-tool-preview.test.tsx` (5 tests).

The sidebar already highlights "Tool catalog" for any path starting with `/admin/tools`. There is no `featured` field in the repo.

## Verification
| Command | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npx vitest run` | 58 files, 562 tests, all passed |
| `npm run i18n:check` | passed (2633 keys, EN + KH) |
| `npx next build` | passed; `/admin/tools/[slug]` is built |
| Java brace balance (jbal.py) | balanced |
| `mvn -o test` | **NOT RUN**. Neither this machine nor the cloud container has Maven dependencies or Java 25. Please run `export JAVA_HOME="$(/usr/libexec/java_home -v 25)" && export PATH="$JAVA_HOME/bin:$PATH" && mvn -o test`. |

## Edge cases
- CLIENT_SIDE tools: in preview they work even when PLANNED, as long as a client engine exists in the build. A missing engine shows the existing "not registered" error.
- A tool with no `files` and no `options` (text or HYBRID) renders directly, and the Run button is enabled.
- Preset tools: `presetOptions` come through `detail` unchanged.
- A tool with a missing worker engine (e.g. `word-to-pdf` in the test stub) shows the notice, and Run gets a 503 `TOOL_UNAVAILABLE`.
- A soft-deleted tool returns 404 in preview.
- Preview job tokens work with the existing `GET /api/v1/public/jobs/{id}` and download, so `ResultPanel` works as is.
- The Java code is uncompiled. I re-read the imports and signatures by hand, but a first `mvn test` may surface small compile errors.
