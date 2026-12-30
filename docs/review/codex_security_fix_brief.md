# Task: fix backend security findings (docs/review/codex_backend_security.md)

You own ONLY learning-mode/backend (and, if a client change is truly required for token refresh, the few frontend files
that call /auth/refresh or /auth/logout). Do not touch anything else: a browser test sweep is running on the live app.
Do not run Docker, Maven, npm builds, or start/stop anything. Never read .env. Do not commit. Follow AGENTS.md and
docs/CODEX_ENGINEERING_RULES.md. Applied Flyway migrations (up to V77) must never be edited; add V78+ if needed
(Postgres, and it must also work with the H2 test setup).

Fix, with a focused test for each:
1. SEC-01: no fallback admin password in application-prod.yaml; AdminInitializer creates nothing (and warns) when the
   password is blank.
2. SEC-03: admin password reset generates a random temporary password per reset (keep the response shape); revoke that
   user's sessions.
3. SEC-04: when Google sign-in links to an existing account whose email was never verified, the old password and
   sessions stop working.
4. SEC-05: refresh tokens are single use (rotation); logout ends the session's refresh ability; password change/reset
   revoke the account's older tokens. Check the frontend refresh flow still works, including concurrent refreshes.
5. SEC-09/10/11: multipart limit close to the 5 MB image cap; bounded request and response size in the free-api proxy;
   verify image magic bytes against an allowlist.
6. SEC-13: never log one-time codes.
7. SEC-07/08: if Redis is unavailable, logout must not report success silently, and login keeps a bounded in-memory
   fallback throttle.
Do not change the local/dev profile keys (SEC-02 is the owner's decision). SEC-06, SEC-12, SEC-14: only if contained;
otherwise say why not.

End with: files changed, tests added, behaviour changes the owner must know, anything not done.
