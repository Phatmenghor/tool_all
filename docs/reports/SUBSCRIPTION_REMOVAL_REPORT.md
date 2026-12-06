# Implementation Report: 100% Free Platform + Google/Auth Fields

## Deleted (backend)
- `features/subscription/**` (Subscription, SubscriptionPlan, both repositories, PlanLimitService, SubscriptionExpiryScheduler)
- `enums/billing/SubscriptionStatus.java` (package removed)
- `enums/catalog/ToolTier.java`

## Database: `V29__remove_subscriptions.sql` (V1-V28 untouched)
Drops `subscriptions`, `subscription_plans`, index `idx_users_plan`, `users.plan`, `tool_definitions.tier`, `tool_definitions.premium`. Plain DDL for PostgreSQL and H2.

## Backend changes
- New `ProcessingLimitService` (`Limits(maxFileMb, maxPages, batchEnabled, authenticated)`, `maxDpi()`, `subjectKey` with the same salted SHA-256 IP hash).
- New `AppProperties.Limits` and `app.limits.*` in application.yaml (`APP_MAX_FILE_MB` 100, `APP_MAX_PAGES` 200, `APP_MAX_DPI` 300, batch on). Test yaml uses 15 MB / 50 pages / 150 dpi, so the JobApiTest assertions are unchanged.
- JobServiceImpl uses it; the FILE_TOO_LARGE message is now "...MB upload limit.".
- Removed plan/tier/premium from User, ToolDefinition, CatalogDtos (ToolSummary, ToolFilterRequest), CatalogServiceImpl, CatalogSyncService, AccountController, AdminController, AdminInitializer, AuthServiceImpl, UserServiceImpl, RedisCacheConfigTest.
- `/admin/users` filter `authProvider` (LOCAL/GOOGLE/BOTH) in UserFilterRequest, UserSpecification and UserServiceImpl.

## Frontend
- Removed `ToolTier`, `tier`, `premium`, `Plan`, `plan`, `adsEnabled` and `premiumTools` from the status enum, catalog models, admin tools `detailHide`, AdSlot and the terms text. The `pricing` group in biz-tools/extra-visual is untouched.
- New `components/profile/sign-in-badges.tsx` (pills, verified mark).
- Users table: "Sign-in" column (Google / Email / Google + Email) and a verified checkmark by the email.
- Users page: Sign-in filter (All / Email / Google / Google + Email) wired to `fetchAllUsersService`.
- User detail modal: "Sign-in & Verification" block (method, Google linked, email verified, password state).
- Account / admin profile: "Sign-in & Security" card (method, email, Google account, password status).
- EN + KH `signIn.*` keys.
- Tests: new `auth-badges.test.tsx` (users-table, detail modal, profile summary); ad-slot and tool-workspace tests updated.

## Verification
| Check | Result |
|---|---|
| `tsc --noEmit` | pass |
| vitest | 48 files / 472 tests pass |
| `npm run i18n:check` | pass (2586 keys) |
| `next build` | success |
| Java brace/paren balance, all edited and new files | pass |
| grep for PlanLimitService / ToolTier / SubscriptionPlan / getTier / getPremium / setPlan in `src` | none left |

Not run: Maven compile and `mvn test` (no Maven here). Please run `mvn test` to confirm V1-V29 on H2 and the Java compile. Counts (38 categories / 957 tools / 956 engines) and `shadowtools-worker` are untouched.

Notes: the old free `maxDpi` was 150; the default is now 300 (set `APP_MAX_DPI=150` to keep the old value). The `tier`/`premium` keys in the catalog JSON resources are ignored by the sync.
