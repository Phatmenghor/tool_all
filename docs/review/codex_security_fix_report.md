Implemented the required backend security fixes, plus the contained scanner and OTP fixes for SEC-12 and SEC-14.

**Files changed.** Backend auth, JWT, admin bootstrap, rate limiting, mail, media upload, free-api proxy, scanner configuration, and their tests. Added [V78 auth sessions](/Users/shadow/Freelance/tool_all/learning-mode/backend/src/main/resources/db/migration/V78__auth_sessions.sql) and updated the [frontend refresh and logout flow](/Users/shadow/Freelance/tool_all/learning-mode/frontend/src/utils/axios/index.ts).

**Tests added and verified.** Regression coverage includes concurrent refresh, session revocation, Redis and database failures during logout, password reset, Google linking, OTP delivery, upload signatures, and proxy limits. The focused backend run passed 66 tests, and the two rate-limit tests passed on rerun after a test fixture fix. Flyway applied V78 on H2. Three standalone frontend checks passed for concurrent refresh, cross-tab coordination, and logout with expired access.

**Behavior changes.**

- Deploying V78 requires existing users to sign in again. Refresh tokens are single-use. Logout revokes that session through the database, even during a Redis outage. Password changes and admin resets revoke all sessions for the account.
- Production admin bootstrap requires an explicit password. Each admin reset generates a different temporary password and retains the `defaultPassword` response field. Google linking disables the old password and revokes sessions when the existing email was unverified.
- Images must have matching JPEG, PNG, or WebP signatures. Multipart requests allow 5 MiB per file, 6 MiB total, and eight parts. The free-api proxy caps incoming bodies at 64 KiB and upstream responses at 2 MiB. Missing SMTP returns an error without logging the code.

**Still open.** SEC-02 remains the owner’s decision. SEC-06 needs upload ownership records and a migration strategy for existing media. Live PostgreSQL, Vitest, and real-browser verification remain pending. The required resume script briefly removed the test lock after its process check was denied. The lock was recreated, and the browser sweep continued writing results.