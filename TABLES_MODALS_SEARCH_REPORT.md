# Tables, Unified Modals & 600ms Deduplicated Search — Report

Prepared for: Phat Menghor (Team Leader). Flyway V1–V29, shadowtools-worker and the Google OAuth / OTP / refresh-token flows were not touched.

## 1. Files created / modified

**Tables** (`shadowtools-frontend/src/`)
- `components/tables/{tools,categories,roles,settings}-table.tsx`: new "Created" `createdAt` column (sortable).
- `components/tables/audit-table.tsx`: `createdAt` ("When") now sortable.
- `components/tables/users-table.tsx`: removed sortable from the displayName column (lastLoginAt and createdAt remain).
- `components/shared/common/data-table.tsx`: `onEditRow` (Detail → Edit), `sortField`, skeleton rows = page size.
- `models/catalog/catalog.model.ts`, `redux/features/admin/store/thunks/admin-thunks.ts`: `createdAt/updatedAt/createdBy/updatedBy` on ToolSummary, CategorySummary and SiteSetting. RoleModel already had them.
- Pages `app/(dashboard)/admin/{tools,categories,roles,settings}/page.tsx`: `onEditRow` wiring; tools detail no longer hides `usable`.

**Modals**
- NEW `components/custom/app-modal.tsx` (AppModal sizes sm/md/lg/xl/2xl/3xl/full, AppModalHeader/Body/Footer/Icon), exported from `components/custom/index.ts`.
- NEW `components/shared/modal/confirm-modal.tsx` (variants danger/warning/info/default, item card, typed confirmation, loading, inline error).
- REBUILT `detail-modal.tsx`, `entity-form-modal.tsx`, `delete-confirmation-modal.tsx` (on ConfirmModal), `components/shared/common/row-detail.tsx` (RecordDetailModal: full-width long/JSON fields, Copy, pills, links, always-present Audit section, `onEdit`).
- `components/profile/profile-parts.tsx` (`LogoutConfirm` → ConfirmModal), `redux/features/users/components/reset-password-modal.tsx` (→ AppModal).
- `components/admin/{tool,category,setting}-modal.tsx`, `entity-fields.tsx` (FormSection, SummaryCard), `redux/features/users/components/role-modal.tsx`.

**Search debounce**
- `utils/debounce/debounce.ts`: `SEARCH_DEBOUNCE_MS = 600`.
- `redux/store/use-crud-list-page.ts`, `hooks/use-server-list.ts`, `components/site/tools-explorer.tsx`.
- `redux/store/crud-factory.ts`: `setSearchFilter` no longer resets the page.

**Backend** (`shadowtools-backend/.../com/shadowtools/`)
- `shared/pagination/PaginationUtils.java`: whitelist overload with safe fallback.
- `UserServiceImpl` (createdAt/updatedAt/lastLoginAt), `AuditLogServiceImpl` (createdAt), `AdminRoleController`, `ContentController`, `CatalogServiceImpl` (categories createdAt/updatedAt).
- `CatalogDtos`: `ToolAdminUpdate` + name/shortDescription; `CategoryAdminUpdate` + icon. `CatalogServiceImpl.updateTool/updateCategory` apply them.

**i18n**: no new keys were needed (the existing 2594 keys are verified in EN and KH).

**Tests**: NEW `__tests__/table-columns-sort.test.ts` (12), `__tests__/modals.test.tsx` (10), `__tests__/search-debounce.test.tsx` (5); `crud-factory.test.ts` updated (search no longer resets the page).

## 2. Table Audit Matrix
| Page | createdAt column | Sortable columns | Backend sort verified |
|---|---|---|---|
| Users | yes | lastLoginAt, createdAt | whitelist createdAt/updatedAt/lastLoginAt, default createdAt DESC |
| Tools | yes (new) | createdAt | existing SORTABLE set includes createdAt, fallback sortOrder ASC |
| Categories | yes (new) | createdAt | whitelist createdAt/updatedAt, fallback sortOrder ASC |
| Roles | yes (new) | createdAt | whitelist createdAt/updatedAt, fallback createdAt ASC |
| Settings | yes (new) | createdAt | whitelist createdAt/updatedAt, fallback key ASC |
| Audit logs | yes | createdAt | whitelist createdAt, fallback createdAt DESC |

`/account/history` shows the "When" (createdAt) column and offers no sorting.

## 3. Modal Audit Matrix
| Page | Create | Edit | Detail | Confirm | Unified AppModal? |
|---|---|---|---|---|---|
| Users | all fields | all fields | sections Account / Sign-in & Verification / Profile / Audit, full-width bio, Detail→Edit | Delete, Reset password | yes |
| Tools | — | read-only summary card + name, shortDescription, status, featured | all fields incl. usable + Audit, Detail→Edit | Delete | yes |
| Categories | yes | sections General / SEO & Content, icon editable | full-width description/SEO/intro, tool counts, Audit, Detail→Edit | Delete | yes |
| Roles | yes | code read-only, isDirty fixed | name/code/description/userCount/adminAccess/Audit, Detail→Edit | Delete | yes |
| Settings | yes | value is a 4-row TextArea | full-width pretty/copyable value, Detail→Edit | Delete | yes |
| Audit logs | — | — | action/entity/actor/createdAt + full-width `details` with JSON + Copy | — | yes |
| Profile | — | — | — | Logout | yes |

## 4. Search debounce & dedupe
- One constant, `SEARCH_DEBOUNCE_MS = 600`, used by all three search hooks. No other `useDebounce` delays remain.
- The search is normalized with `trim()`. A request is sent only when its normalized key (search + filters + page + page size + sort) differs from the last fetched key (`lastFetchedKeyRef`). `reload()` always forces a fetch.
- Typing and reverting within 600ms makes 0 calls. A whitespace-only edit makes 0 calls and keeps the page. Enter or Clear with an unchanged trimmed search makes 0 calls.
- The page returns to 1 only when the applied (debounced, trimmed) search changes. This is derived, so there is no double fetch.
- `?q=` stays in sync using the trimmed search. Hydration and Back/Forward do not double-fetch, because the key matches the last fetch.

## 5. Verification
| Command | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npx vitest run` | 56 files, 541 tests, all passed |
| `npm run i18n:check` | passed (2594 keys, EN + KH) |
| `npx next build` | passed (all routes built) |
| Java brace balance (jbal.py, 7 files) | balanced |
| `mvn -o test` | NOT RUN: Maven unavailable here. Please run it. |

## Notes
- `CatalogSyncService` re-applies tool name/shortDescription from the catalog JSON on every sync, so admin edits to those fields can revert at the next startup sync.
- Java changes are not compiled here.
