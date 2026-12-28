# ShadowTools: full architecture report

Generated from the source code and the local database on 2026-12-28. Self-contained: paste it into another assistant.
It contains no passwords, keys or personal data.

## 1. What it is

A bilingual (English / Khmer) online tools website: 6,018 tools. 6,017 run entirely in the visitor's browser
(strategy `CLIENT_SIDE`); 1 is a server API (`SERVER_API`). The server stores the catalog, accounts and usage
counts. Tool inputs and files stay in the browser, except for features that need a server: short links
(`/api/v1/public/short-links`), network scans (`/api/v1/public/scan/*`) and image uploads (`/api/v1/files`).

## 2. System map

```
Browser ──► Next.js 16 frontend (:3000) ──► Spring Boot backend (:8081) ──► PostgreSQL 16
   │            (SSR calls backend inside Docker)        ├──► Redis 7 (cache, rate limits)
   │                                                     ├──► Resource Storage (:8390, images)
   └─ tool engines run here (TypeScript, WASM)           └──► Free API (:8082, optional profile)
ShadowMovies (separate app, optional profile): movie/frontend (:3300) ──► movie/backend (:8381)
```

| Folder | Content |
|---|---|
| `shadowtools/frontend` | Next.js 16, React 19, TypeScript, Tailwind, Redux Toolkit, Radix; all tool engines |
| `shadowtools/backend` | Java 25, Spring Boot 3.5, JPA, Flyway (86 migrations), JWT security |
| `shadowtools/free-api` | Separate Spring Boot service: public sample REST APIs (database `shadowtools_free`) |
| `resource-storage` | Spring Boot image/file storage service |
| `movie` | ShadowMovies app (own backend, frontend, database) |
| `services` | Docker Compose files for PostgreSQL, Redis, Resource Storage |
| `scripts`, `docs` | Deploy, test, verification report, hand-over notes |

Start: `bash scripts/deploy/up.sh services` then `bash scripts/deploy/up.sh tools`.

## 3. How one tool works (end to end)

1. Catalog row in `tool_definitions` (slug, category, strategy, engine code, `definition_json` with the option form,
   English text) plus `tool_translations` (Khmer). Added by a Flyway migration.
2. Page `/<slug>` (`app/(site)/[slug]/page.tsx`) is server-rendered from `GET /api/v1/public/tools/<slug>`.
3. `workspace/host.tsx` loads the engine: `tools/registry.ts` → `loadClientTool(engineCode)` → lazy import of the family.
4. Engine contract (`tools/types.ts`): `ClientTool { engineCode, examples?, run({ text, options, files, signal }) }`
   returns `{ text?, html?, json?, file?, stats?, items? }`.
5. Layout is inferred from the options (`workspace/lib/infer.ts`): editor+output, form+result, or file batch.
   A family can register a custom screen in `workspace/screens/`.
6. Only the tool slug and time are recorded (`POST /api/v1/public/tool-usage/track`).

Adding a tool: migration row, engine in `tools/client/<family>/`, slug in `tools/client/slugs.ts`,
regenerate the manifest, optional screen and docs.

## 4. Tool families (slug lists in `tools/client/slugs.ts`)

| Family | Engines | Code |
|---|---|---|
| calculator-tools | 10 | `tools/client/calculator/` |
| unit-conversion-tools | 8 | `tools/client/units/` |
| date-time-tools | 5 | `tools/client/datetime/` |
| text-tools | 8 | `tools/client/text/` |
| developer-tools | 21 | `tools/client/dev/` |
| color-tools | 389 | `tools/client/color/` |
| security-privacy-tools | 5 | `tools/client/sec/` |
| qr-barcode-tools | 6 | `tools/client/qr/` |
| data-csv-tools | 6 | `tools/client/csv/` |
| file-archive-tools | 7 | `tools/client/archive/` |
| image-tools | 16 | `tools/client/image/` |
| video-tools | 10 | `tools/client/video/` |
| audio-tools | 8 | `tools/client/audio/` |
| document-office-tools | 8 | `tools/client/office/` |
| json-tools | 140 | `tools/client/json/` |
| nginx-tools | 115 | `tools/client/nginx/` |
| xml-tools | 104 | `tools/client/xml/` |
| yaml-tools | 142 | `tools/client/yaml/` |
| crypto-tools | 272 | `tools/client/crypto/` |
| sql-tools | 248 | `tools/client/sql/` |
| uuid-id-generators | 280 | `tools/client/uuid/` |
| jwt-tools | 253 | `tools/client/jwt/` |
| encoding-tools | 263 | `tools/client/encoding/` |
| api-tools | 569 | `tools/client/api/` |
| data-generators | 588 | `tools/client/datagen/` |
| url-tools | 407 | `tools/client/url/` |
| docker-tools | 670 | `tools/client/docker/` |
| cron-tools | 567 | `tools/client/cron/` |
| git-tools | 870 | `tools/client/git/` |

PDF tools live in `tools/pdf/`, server-style helpers in `tools/engines/`, per-tool documentation (EN/KH) in `tools/docs/<family>/`.

## 5. Frontend

### Routes (`src/app`)
- `/(auth)/forgot-password/page.tsx`
- `/(auth)/login/page.tsx`
- `/(auth)/register/page.tsx`
- `/(dashboard)/admin/categories/page.tsx`
- `/(dashboard)/admin/feedback/page.tsx`
- `/(dashboard)/admin/free-api/page.tsx`
- `/(dashboard)/admin/page.tsx`
- `/(dashboard)/admin/profile/page.tsx`
- `/(dashboard)/admin/roles/page.tsx`
- `/(dashboard)/admin/settings/page.tsx`
- `/(dashboard)/admin/tool-usage/page.tsx`
- `/(dashboard)/admin/tools/[slug]/edit/page.tsx`
- `/(dashboard)/admin/tools/[slug]/page.tsx`
- `/(dashboard)/admin/tools/page.tsx`
- `/(dashboard)/admin/users/page.tsx`
- `/(dashboard)/admin/verification/page.tsx`
- `/(site)/(home)/page.tsx`
- `/(site)/[slug]/page.tsx`
- `/(site)/categories/(index)/page.tsx`
- `/(site)/categories/[...path]/page.tsx`
- `/(site)/favorites/page.tsx`
- `/(site)/free-api/[tab]/page.tsx`
- `/(site)/privacy/page.tsx`
- `/(site)/profile/page.tsx`
- `/(site)/terms/page.tsx`
- `/(site)/tools/[category]/[tool]/page.tsx`
- `/(site)/tools/[category]/page.tsx`
- `/(site)/tools/page.tsx`
- `/account/favorites/page.tsx`
- `/account/history/page.tsx`
- `/account/page.tsx`
- `/api/admin/test-files/route.ts`
- `/forbidden/page.tsx`
- `/maintenance/page.tsx`
- `/s/[code]/route.ts`

`src/middleware.ts` redirects `/admin` and `/account` to `/login` without a session cookie; the API enforces roles.

### Source layout
| Folder | Role |
|---|---|
| `features/<name>` | Feature screens with `components/`, `services/` (API calls), `store/` (Redux slice, thunks, models) |
| `workspace` | The tool page engine: host, layouts, panels, screens, hooks, state |
| `components/custom`, `shared`, `ui` | Shared UI library: app-alert, app-avatar, app-badge, app-button, app-card, app-checkbox, app-checkbox-field, app-code-editor, app-color-input, app-combobox, app-date-picker, app-dialog, app-diff-viewer, app-download-menu, app-dropdown-menu, app-file-input, app-font-style-input, app-icon, app-icon-button, app-image, app-input, app-label, app-link, app-link-button, app-margin-input, app-modal, app-multi-select, app-native-select, app-popover, app-progress, app-regex-highlight, app-scroll-area, app-search-input, app-segment-bar, app-select, app-select-parts, app-sheet, app-skeleton, app-slider, app-stat-card, app-status-page, app-summary-grid, app-swatch-picker, app-switch, app-table, app-tabs, app-textarea, app-timezone-select, app-toggle-button, app-tooltip |
| `components/layout`, `site`, `admin` | Page shells, navigation, admin widgets |
| `redux/store` | Store setup, CRUD slice factory, list cache |
| `utils/axios` | HTTP client: attaches token, single-flight refresh on 401 |
| `constants/app-routes` | Every route and the admin sidebar |
| `i18n` | `messages/` English and Khmer dictionaries, error-message templates |
| `context` | Providers: client, i18n, theme |

### Frontend state (Redux store)
| Slice | Holds |
|---|---|
| `auth` | Signed-in user and session |
| `users` | Admin user list |
| `account` | Favorites and account data |
| `admin` | Category admin |
| `adminTools` | Tool admin / studio |
| `feedback` | Feedback list and unread count |
| `toolUsage` | Usage logs and statistics |
| `freeApi` | Free API keys and pages |
| `workspace` | Per-tool options, layout, recent tools, local result history (kept in the browser only) |
| `listCache` | Cached table pages, cleared after any write |

Tokens are kept in cookies (`st-auth-token`, `st-refresh-token`); workspace preferences in localStorage.

### Feature services (API callers)
- `features/auth/services/auth.service.ts`
- `features/auth/users/services/roles.service.ts`
- `features/auth/users/services/users.service.ts`
- `features/categories/admin/services/categories-admin.service.ts`
- `features/categories/admin/services/dashboard.service.ts`
- `features/categories/admin/services/settings.service.ts`
- `features/categories/categories.service.ts`
- `features/categories/services/favorites.service.ts`
- `features/categories/services/public-category.service.ts`
- `features/categories/tooladmin/services/tool-studio.service.ts`
- `features/categories/tooladmin/services/tools-admin.service.ts`
- `features/common/services/paged-list.service.ts`
- `features/feedback/services/feedback.service.ts`
- `features/files/files.service.ts`
- `features/free-api/services/api-keys.service.ts`
- `features/free-api/services/free-api.service.ts`
- `features/scanner/scanner.service.ts`
- `features/tool-usage/services/tool-usage.service.ts`

## 6. Backend (`shadowtools/backend`)

Packages: `config`, `security` (JWT), `features/*` (controller → service → repository → entity, with DTOs and mappers),
`shared` (pagination, rate limit, logging, validation, web filters), `exception`.

| Feature | Controllers | Services | Repositories |
|---|---|---|---|
| auth | AdminRoleController, AdminUserController, AuthController, OtpController, UserController | AuthService, AuthServiceImpl, OtpService, OtpServiceImpl, RoleService, RoleServiceImpl, UserService, UserServiceImpl | AuthSessionRepository, RoleRepository, UserRepository |
| feedback | AdminFeedbackController, PublicFeedbackController | FeedbackService, FeedbackServiceImpl | ToolFeedbackHistoryRepository, ToolFeedbackRepository |
| masterdata | AccountController, AdminCategoryController, AdminDashboardController, AdminToolController, PublicCategoryController, ToolContentController | AdminService, AdminServiceImpl, CategoryService, CategoryServiceImpl, ClientManifestService, FavoriteService, FavoriteServiceImpl, ToolContentService, ToolContentServiceImpl | CategorySlugRedirectRepository, CategoryTranslationRepository, FavoriteToolRepository, ToolCategoryLinkRepository, ToolCategoryRepository, ToolContentSectionRepository, ToolDefinitionRepository, ToolFaqRepository, ToolTranslationRepository |
| middleware/files | MediaController | MediaService, MediaServiceImpl, MediaStorageClient, ResourceStorageClient | - |
| middleware/freeapi | FreeApiProxyController | - | - |
| middleware/google | - | GoogleTokenVerifier | - |
| middleware/mail | - | EmailService, EmailServiceImpl | - |
| scanner | PublicRdapController, PublicScanController | DnsScanService, HttpScanService, MiniDnsClient, PinnedHttpClient, RdapScanService, TlsScanService | - |
| settings | SettingController | SettingService, SettingServiceImpl | SiteSettingRepository |
| shortlink | PublicShortLinkController | ShortLinkService | ShortLinkClickRepository, ShortLinkRepository |
| usage | AdminToolUsageController, PublicToolUsageController | ToolUsageLogService, ToolUsageLogServiceImpl, UsageStatsService, UsageStatsServiceImpl, UsageTrackingService, UsageTrackingServiceImpl | ToolUsageLogRepository |
| verification | VerificationController | VerificationFiles, VerificationPage | - |

### Security and limits
- Public: `/api/v1/public/**`, login, register, refresh, Google sign-in, health.
- Admin authority required: `/api/v1/admin/**` and other actuator endpoints. Everything else needs a signed-in user.
- JWT access token plus rotating refresh session (`auth_sessions`); CORS limited to configured origins.
- Per-route, per-IP limits in `resources/api-rate-limits.yml`, counted in Redis (per instance if Redis is down).
- Filters: trusted proxy, request id, rate limit, JWT.

### All endpoints
- **AdminRoleController**: `POST /api/v1/admin/roles/all`, `GET /api/v1/admin/roles`, `GET /api/v1/admin/roles/{id}`, `POST /api/v1/admin/roles`, `PUT /api/v1/admin/roles/{id}`, `DELETE /api/v1/admin/roles/{id}`
- **AdminUserController**: `POST /api/v1/admin/users/all`, `GET /api/v1/admin/users/{id}`, `POST /api/v1/admin/users`, `PUT /api/v1/admin/users/{id}`, `DELETE /api/v1/admin/users/{id}`, `POST /api/v1/admin/users/{id}/reset-password`
- **AuthController**: `POST /api/v1/auth/login`, `POST /api/v1/auth/google`, `POST /api/v1/auth/register`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`
- **OtpController**: `POST /api/v1/auth/otp/send`, `POST /api/v1/auth/otp/verify`
- **UserController**: `GET /api/v1/users/profile`, `PUT /api/v1/users/profile`, `POST /api/v1/users/change-password`
- **AdminFeedbackController**: `POST /api/v1/admin/feedback/all`, `GET /api/v1/admin/feedback/stats`, `GET /api/v1/admin/feedback/unread-count`, `GET /api/v1/admin/feedback/{id}`, `GET /api/v1/admin/feedback/{id}/history`, `PUT /api/v1/admin/feedback/{id}`, `DELETE /api/v1/admin/feedback/{id}`
- **PublicFeedbackController**: `POST /api/v1/public/feedback`
- **AccountController**: `GET /api/v1/account/favorites`, `PUT /api/v1/account/favorites/{toolId}`, `DELETE /api/v1/account/favorites/{toolId}`
- **AdminCategoryController**: `POST /api/v1/admin/categories/tree`, `POST /api/v1/admin/categories/all`, `POST /api/v1/admin/categories/get`, `POST /api/v1/admin/categories/create`, `POST /api/v1/admin/categories/update`, `POST /api/v1/admin/categories/delete`, `POST /api/v1/admin/categories/reorder`, `POST /api/v1/admin/categories/move`, `POST /api/v1/admin/categories/tools/move`, `POST /api/v1/admin/categories/tools/link`, `POST /api/v1/admin/categories/tools/unlink`, `POST /api/v1/admin/categories/tools/list`
- **AdminDashboardController**: `GET /api/v1/admin/dashboard`
- **AdminToolController**: `POST /api/v1/admin/tools/all`, `GET /api/v1/admin/tools/{id}`, `GET /api/v1/admin/tools/preview/{slug}`, `POST /api/v1/admin/tools`, `PUT /api/v1/admin/tools/{id}`, `PUT /api/v1/admin/tools/{id}/translations`, `DELETE /api/v1/admin/tools/{id}`
- **PublicCategoryController**: `POST /api/v1/public/categories/tree`, `POST /api/v1/public/categories/list`, `POST /api/v1/public/categories/node`, `POST /api/v1/public/categories/redirects`, `POST /api/v1/public/tools/all`, `GET /api/v1/public/tools/popular`, `GET /api/v1/public/tools/recent`, `GET /api/v1/public/tools/{slug}`, `GET /api/v1/public/sitemap`
- **ToolContentController**: `GET /api/v1/public/categories/{slug}/groups`, `GET /api/v1/public/tools/{slug}/content`, `PUT /api/v1/admin/tools/{id}/sections`, `DELETE /api/v1/admin/tools/{id}/sections/{sectionId}`, `PUT /api/v1/admin/tools/{id}/sections/reorder`, `PUT /api/v1/admin/tools/{id}/faqs`, `DELETE /api/v1/admin/tools/{id}/faqs/{faqId}`, `PUT /api/v1/admin/tools/{id}/faqs/reorder`
- **MediaController**: `POST /api/v1/files/upload`, `POST /api/v1/files/upload/multi`, `DELETE /api/v1/files/{id}`
- **PublicRdapController**: `POST /api/v1/public/scan/rdap`
- **PublicScanController**: `POST /api/v1/public/scan/http`, `POST /api/v1/public/scan/tls`, `POST /api/v1/public/scan/dns`
- **SettingController**: `GET /api/v1/public/settings`, `POST /api/v1/admin/settings/all`, `GET /api/v1/admin/settings/{key}`, `POST /api/v1/admin/settings`, `PUT /api/v1/admin/settings/{key}`, `DELETE /api/v1/admin/settings/{key}`
- **PublicShortLinkController**: `POST /api/v1/public/short-links`, `GET /api/v1/public/short-links/{code:`, `POST /api/v1/public/short-links/{code:`, `GET /api/v1/public/short-links/{code:`, `DELETE /api/v1/public/short-links/{code:`, `GET /api/v1/public/short-links/alias/{alias}`
- **AdminToolUsageController**: `POST /api/v1/admin/tool-usage/create`, `POST /api/v1/admin/tool-usage/get`, `POST /api/v1/admin/tool-usage/all`, `POST /api/v1/admin/tool-usage/update`, `POST /api/v1/admin/tool-usage/delete`, `POST /api/v1/admin/tool-usage/delete-all`, `POST /api/v1/admin/tool-usage/stats`, `POST /api/v1/admin/tool-usage/export`
- **PublicToolUsageController**: `POST /api/v1/public/tool-usage/track`, `POST /api/v1/public/tool-usage/popular`, `POST /api/v1/public/tool-usage/trending`
- **VerificationController**: `GET /api/v1/admin/verification/status`, `GET /api/v1/admin/verification/live`, `GET /api/v1/admin/verification/ai`, `POST /api/v1/admin/verification/ai/refresh`, `GET /api/v1/admin/verification/screenshot`, `GET /api/v1/admin/verification/report`, `POST /api/v1/admin/verification/queue`, `POST /api/v1/admin/verification/pause`

## 7. Data stores

- **PostgreSQL** database `shadowtools` (schema by Flyway), `shadowtools_free` (Free API), `movie`.
- **Redis**: cache and rate-limit counters only, no persistence.
- **Resource Storage**: uploaded images on a Docker volume.
- **Browser**: cookies (session) and localStorage (preferences, history).

### Tables (columns)
```
auth_sessions: id, user_id, refresh_id, expires_at_ms
category_slug_redirects: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, old_slug, new_path
category_translations: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, category_id, locale, name, description, seo_title, seo_description, intro_content, needs_review
favorite_tools: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, user_id, tool_id
media_ownership: image_id, user_id
roles: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, code, name, description
short_link_clicks_daily: code, click_date, click_count
short_links: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, code, target_url, password_hash, expires_at, click_count, manage_token_hash
site_settings: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, setting_key, setting_value, description
tool_categories: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, code, name, slug, icon, description, sort_order, status, seo_title, seo_description, intro_content, planned_tools, parent_id, level, featured
tool_category_links: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, tool_id, category_id, sort_order
tool_content_sections: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, tool_id, section_key, section_type, title_en, title_kh, body_html_en, body_html_kh, sort_order, visible
tool_definitions: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, code, category_id, name, slug, short_description, strategy, engine, status, active, sort_order, version_label, limitations, seo_title, seo_description, keywords, definition_json, related_slugs, use_count, group_id, enabled, published, archived, new_flag, popular_flag, icon, engine_code, merged_into_id, preset_of_id, preset_options_json, subcategory_id, featured
tool_faqs: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, tool_id, question_en, question_kh, answer_html_en, answer_html_kh, sort_order, active
tool_feedback: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, tool_slug, tool_name, rating, message, contact_name, contact_email, user_id, locale, status, is_read, read_at, admin_note, resolved_at
tool_feedback_history: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, feedback_id, from_status, to_status, note, actor
tool_translations: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, tool_id, locale, name, short_description, description, seo_title, seo_description, keywords, needs_review, limitations
tool_usage_logs: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, tool_id, tool_slug, user_id, guest_key, source, open_id, occurred_at, is_test
users: id, version, created_at, updated_at, created_by, updated_by, is_deleted, deleted_at, deleted_by, email, full_name, password, role, status, avatar_url, last_login_at, cover_url, description, phone_number, location, website, job_title, birth_date, google_sub, auth_provider, email_verified, has_password
```

## 8. Other services

### Free API (`shadowtools/free-api`)
Sample REST APIs (movie, e-commerce, files, sandbox) with their own users and API keys. An entry shown as
`(mapping ...)` inherits the standard list/get/create/update/delete routes of `ResourceController`.

- **ApiKeyController**: `GET /api/v1/api-keys`, `GET /api/v1/api-keys/all`, `GET /api/v1/api-keys/{id}`, `POST /api/v1/api-keys`, `PUT /api/v1/api-keys/{id}`, `PATCH /api/v1/api-keys/{id}`, `DELETE /api/v1/api-keys/{id}`, `POST /api/v1/api-keys/{id}/regenerate`, `POST /api/v1/api-keys/{id}/extend`, `POST /api/v1/api-keys/{id}/enable`, `POST /api/v1/api-keys/{id}/disable`, `POST /api/v1/api-keys/{id}/revoke`, `POST /api/v1/api-keys/{id}/reset`, `GET /api/v1/api-keys/{id}/usage`, `GET /api/v1/api-keys/{id}/statistics`
- **AuthController**: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `POST /api/v1/auth/refresh`, `GET /api/v1/auth/me`, `PUT /api/v1/auth/profile`, `PATCH /api/v1/auth/profile`, `POST /api/v1/auth/change-password`, `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password`
- **RoleController**: `(mapping /api/v1/roles)`
- **UserController**: `(mapping /api/v1/users)`
- **AddressController**: `(mapping /api/v1/ecommerce/addresses)`
- **BrandController**: `GET /api/v1/ecommerce/brands/{id}/products`
- **CartController**: `GET /api/v1/ecommerce/carts/{id}/items`
- **CartItemController**: `(mapping /api/v1/ecommerce/cart-items)`
- **CategoryController**: `GET /api/v1/ecommerce/categories/{id}/products`
- **CheckoutController**: `POST /api/v1/ecommerce/checkout`
- **CouponController**: `POST /api/v1/ecommerce/coupons/validate`
- **EcommerceBannerController**: `(mapping /api/v1/ecommerce/banners)`
- **EcommerceDashboardController**: `GET /api/v1/ecommerce/dashboard/summary`, `GET /api/v1/ecommerce/dashboard/sales`, `GET /api/v1/ecommerce/dashboard/revenue`, `GET /api/v1/ecommerce/dashboard/top-products`, `GET /api/v1/ecommerce/dashboard/recent-orders`, `GET /api/v1/ecommerce/dashboard/low-stock`
- **EcommerceReviewController**: `(mapping /api/v1/ecommerce/reviews)`
- **OrderController**: `POST /api/v1/ecommerce/orders/{id}/cancel`, `GET /api/v1/ecommerce/orders/{id}/items`
- **OrderItemController**: `(mapping /api/v1/ecommerce/order-items)`
- **PaymentController**: `(mapping /api/v1/ecommerce/payments)`
- **ProductController**: `GET /api/v1/ecommerce/products/{id}/reviews`, `GET /api/v1/ecommerce/products/{id}/related`
- **WishlistController**: `(mapping /api/v1/ecommerce/wishlists)`
- **SettingsController**: `GET /internal/settings`, `PUT /internal/settings`
- **FileController**: `POST /api/v1/files/upload`, `POST /api/v1/files/upload-multiple`, `GET /api/v1/files`, `GET /api/v1/files/all`, `GET /api/v1/files/{id}`, `GET /api/v1/files/{id}/download`, `DELETE /api/v1/files/{id}`
- **RandomMediaController**: `GET /api/v1/random`, `GET /api/v1/random/avatar`, `GET /api/v1/random/image`, `GET /api/v1/random/product-image`, `GET /api/v1/random/movie-poster`, `GET /api/v1/random/movie-cover`, `GET /api/v1/random/banner`
- **ActorController**: `GET /api/v1/movie/actors/{id}/movies`
- **CommentController**: `(mapping /api/v1/movie/comments)`
- **ContinueWatchingController**: `GET /api/v1/movie/continue-watching`
- **CountryController**: `GET /api/v1/movie/countries/{id}/movies`
- **DirectorController**: `GET /api/v1/movie/directors/{id}/movies`
- **FavoriteController**: `(mapping /api/v1/movie/favorites)`
- **GenreController**: `GET /api/v1/movie/genres/{id}/movies`
- **HistoryController**: `(mapping /api/v1/movie/histories)`
- **MovieBannerController**: `(mapping /api/v1/movie/banners)`
- **MovieController**: `GET /api/v1/movie/movies/trending`, `GET /api/v1/movie/movies/popular`, `GET /api/v1/movie/movies/latest`, `GET /api/v1/movie/movies/featured`, `GET /api/v1/movie/movies/top-rated`, `GET /api/v1/movie/movies/{id}/related`, `GET /api/v1/movie/movies/{id}/reviews`, `GET /api/v1/movie/movies/{id}/comments`, `GET /api/v1/movie/movies/{id}/ratings`, `GET /api/v1/movie/movies`
- **MovieDashboardController**: `GET /api/v1/movie/dashboard/summary`, `GET /api/v1/movie/dashboard/views`, `GET /api/v1/movie/dashboard/top-movies`, `GET /api/v1/movie/dashboard/top-genres`, `GET /api/v1/movie/dashboard/recent-movies`, `GET /api/v1/movie/dashboard/top-rated`
- **MovieReviewController**: `(mapping /api/v1/movie/reviews)`
- **RatingController**: `(mapping /api/v1/movie/ratings)`
- **WatchlistController**: `(mapping /api/v1/movie/watchlists)`
- **ResourceController**: `GET` (base path), `GET /all`, `GET /{id}`, `POST` (base path), `PUT /{id}`, `PATCH /{id}`, `DELETE /{id}`
- **SandboxController**: `GET /api/v1/sandbox`, `GET /api/v1/sandbox/usage`, `GET /api/v1/sandbox/statistics`, `GET /api/v1/sandbox/export`, `POST /api/v1/sandbox/reset`, `POST /api/v1/sandbox/reset/ecommerce`, `POST /api/v1/sandbox/reset/movie`, `POST /api/v1/sandbox/extend`, `POST /api/v1/sandbox/restore`

### Resource Storage (`resource-storage`)
- **ProjectKeyController**: `GET /api/v1/admin/media/projects`, `GET /api/v1/admin/media/projects/{id}`, `POST /api/v1/admin/media/projects`, `PUT /api/v1/admin/media/projects/{id}`, `DELETE /api/v1/admin/media/projects/{id}`, `DELETE /api/v1/admin/media/projects/{id}/images`
- **StorageController**: `POST` (base path), `POST` (base path), `DELETE` (base path), `GET /media/{project}/{month}/{id}`

### ShadowMovies backend (`movie/backend`)
- **AdminRoleController**: `GET /api/v1/admin/roles`, `GET /api/v1/admin/roles/{id}`, `POST /api/v1/admin/roles/all`, `POST /api/v1/admin/roles`, `PUT /api/v1/admin/roles/{id}`, `DELETE /api/v1/admin/roles/{id}`
- **AdminUserController**: `POST /api/v1/admin/users/all`, `GET /api/v1/admin/users/{id}`, `POST /api/v1/admin/users`, `PUT /api/v1/admin/users/{id}`, `DELETE /api/v1/admin/users/{id}`, `POST /api/v1/admin/users/{id}/reset-password`
- **AuthController**: `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`
- **UserController**: `GET /api/v1/users/profile`, `PUT /api/v1/users/profile`, `POST /api/v1/users/change-password`
- **AdminCommentController**: `POST /api/v1/admin/comments/all`, `GET /api/v1/admin/comments/{id}`, `DELETE /api/v1/admin/comments/{id}`
- **CommentController**: `POST /api/v1/comments/all`, `POST /api/v1/comments`, `PUT /api/v1/comments/{id}`, `DELETE /api/v1/comments/{id}`
- **AdminCategoryController**: `GET /api/v1/admin/categories/{id}`, `POST /api/v1/admin/categories/all`, `POST /api/v1/admin/categories`, `PUT /api/v1/admin/categories/{id}`, `DELETE /api/v1/admin/categories/{id}`
- **AdminGroupController**: `GET /api/v1/admin/groups/{id}`, `POST /api/v1/admin/groups/all`, `POST /api/v1/admin/groups`, `PUT /api/v1/admin/groups/{id}`, `DELETE /api/v1/admin/groups/{id}`
- **AdminMovieController**: `GET /api/v1/admin/movies/{id}`, `POST /api/v1/admin/movies/all`, `POST /api/v1/admin/movies`, `PUT /api/v1/admin/movies/{id}`, `DELETE /api/v1/admin/movies/{id}`
- **AdminMovieTypeController**: `GET /api/v1/admin/movie-types/{id}`, `POST /api/v1/admin/movie-types/all`, `POST /api/v1/admin/movie-types`, `PUT /api/v1/admin/movie-types/{id}`, `DELETE /api/v1/admin/movie-types/{id}`
- **PublicCatalog**: `POST /api/v1/movies/all`, `POST /api/v1/movies/home`, `GET /api/v1/movies/{id}`, `POST /api/v1/categories/all`, `POST /api/v1/movie-types/all`, `POST /api/v1/groups/all`
- **FileGateway**: `POST /api/v1/files/upload`, `POST /api/v1/files/upload/multi`, `DELETE /api/v1/files/{id}`
- **VideoController**: `POST /api/v1/admin/videos/upload`, `POST /api/v1/admin/videos/preview`
- **VideoProviderController**: `GET /api/v1/admin/providers`, `GET /api/v1/admin/providers/{id}`, `GET /api/v1/admin/providers/health`, `PUT /api/v1/admin/providers/{id}`, `POST /api/v1/admin/providers/{id}/test`

## 9. Quality and current state (2026-12-28)

- Frontend: type check and lint clean; 17,704 tests pass, 9 skipped (Vitest).
- Backend: 548 of 548 tests pass on H2 and on PostgreSQL 16.
- Automated sweep of all tools (sample runs, bad input handled, Khmer text present): 5,754 of 6,018 pass all three, with no sample-run or input-handling failures.
  About 230 are not covered (mostly file tools) and 36 lack a Khmer heading. The sweep does not prove answers correct.
- Visual review: only spot checks of the new iOS-style design; not every tool.
- Not deployed to production.
