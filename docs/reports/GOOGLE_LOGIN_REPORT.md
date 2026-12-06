# Continue with Google - Implementation Report

Date: 2026-12-05. Flyway V1-V27 untouched (new V28 only). No commits. Client secret is not used or stored anywhere.

## Behaviour
- `POST /api/v1/auth/google` (public, rate-limited like login) takes `{ "idToken": "<Google credential>" }` and returns the normal `LoginResponse` (JWT access + refresh).
- Lookup order: by `google_sub`, then by email (case-insensitive).
  - Existing email/password user: Google is linked, `authProvider=BOTH`, password login keeps working.
  - Already linked user: signs in, avatar filled only if blank.
  - New user: created with `GOOGLE`, `hasPassword=false`, `emailVerified=true`, role and plan same as /register, random unguessable BCrypt password (keeps NOT NULL).
  - Disabled account: 403 `ACCOUNT_DISABLED`. Email already linked to a different Google account: 409 `GOOGLE_ACCOUNT_MISMATCH`.
- Password login for a Google-only account: 401 `GOOGLE_ONLY_ACCOUNT` with the clear message. Registering an existing Google-only email: 409 "Email already registered - sign in with Google".
- Change password: a Google-only account sets its first password without `currentPassword`; then `hasPassword=true`, `authProvider=BOTH`. Once a password exists the current one is required again. Admin password reset also sets `hasPassword=true`.
- Token verification (`GoogleTokenVerifierImpl`, Java stdlib HttpClient + jjwt, no new Maven dependency): RS256 only, signature against Google JWKS (cached by Cache-Control max-age, default 1 h, refetch on unknown key id at most once a minute, cached keys kept if Google is briefly unreachable), `exp` (60 s skew), `iss` (both Google forms), `aud == client id`, non-blank `sub` and `email`, `email_verified == true`. Blank client id gives 503 `GOOGLE_NOT_CONFIGURED`.

## Database (V28__google_oauth.sql, PostgreSQL + H2 compatible)
`users.google_sub VARCHAR(255)` nullable + unique index `uk_users_google_sub`; `auth_provider VARCHAR(20) NOT NULL DEFAULT 'LOCAL'`; `email_verified BOOLEAN NOT NULL DEFAULT FALSE`; `has_password BOOLEAN NOT NULL DEFAULT TRUE`.
`UserResponse` now exposes `authProvider`, `emailVerified`, `hasPassword`, `googleLinked`.

## Config
- `app.oauth.google.client-id: ${GOOGLE_CLIENT_ID:}` in application.yaml; local profile defaults to your client id `5416525870-brt56kon1p2rgq5c3i1iddf2391684gn.apps.googleusercontent.com`.
- docker-compose.yml: backend `GOOGLE_CLIENT_ID`, frontend build arg `NEXT_PUBLIC_GOOGLE_CLIENT_ID`; `.env.example` (root + frontend) and frontend Dockerfile updated; `.env.local` (git-ignored) has the client id.

## Frontend
- `GoogleSignInButton` (Google Identity Services, official button) on /login and /register with a localized "or" divider; renders nothing when the client id is not set. `googleLoginService` thunk + slice cases store the session exactly like login. Login redirect logic is shared.
- Account page: Google-only users see "Set password" (no current-password field) and a "Google connected" badge when linked; the profile is refreshed after setting a password.
- i18n: new `auth.*` keys in en.json and kh.json (i18n:check passes).

## Files
- Backend new: `V28__google_oauth.sql`, `GoogleLoginRequest`, `GoogleTokenVerifier`, `GoogleTokenVerifierImpl`, tests `GoogleAuthTest`, `GoogleTokenVerifierTest`.
- Backend edited: `User`, `UserResponse`, `UserMapper`, `UserRepository`, `PasswordChangeRequest`, `AuthController`, `AuthService`, `AuthServiceImpl`, `UserServiceImpl`, `SecurityConfig`, `RateLimitFilter`, `application.yaml`, `application-local.yaml`.
- Frontend new: `lib/google-identity.ts`, `components/auth/google-sign-in-button.tsx`, `__tests__/google-signin.test.tsx`.
- Frontend edited: `auth-thunks.ts`, `auth-slice.ts`, `auth-request.ts`, `auth-response.ts`, `auth-schema.ts`, login and register pages, `profile-forms.tsx`, `en.json`, `kh.json`, `.env.example`, `Dockerfile`.
- Root: `docker-compose.yml`, `.env.example`.

## Test results
| Check | Result |
|---|---|
| Frontend `tsc --noEmit` | clean |
| Frontend vitest | 47 files, 467 tests passed (5 new) |
| `npm run i18n:check` | passed, 2,562 keys |
| `next build` | passed |
| Java brace/paren balance (all touched and new files) | balanced |
| Java compile, `GoogleAuthTest`, `GoogleTokenVerifierTest` | NOT run (Maven/javac unavailable). Please run `mvn test` |

`GoogleAuthTest` (mocked verifier): new Google signup; local user links and password still works; Google-only user blocked from password login, then sets password and both work; invalid token, unverified email, not configured (503), blank credential, suspended user (403). `GoogleTokenVerifierTest` signs real RS256 tokens with a throw-away key: valid, expired, wrong issuer, wrong audience, wrong signer, unknown key id, unverified email, garbage, not configured, JWKS parsing.

## Notes for live verification
1. In Google Cloud the OAuth client must list `http://localhost:3000` (and your real domain) under Authorized JavaScript origins. While the consent screen is in Testing mode only listed test users can sign in.
2. For Docker/production set `GOOGLE_CLIENT_ID` in `.env`; the browser bundle gets it at build time, so rebuild the frontend after changing it.
3. The backend needs outbound HTTPS to `www.googleapis.com` to fetch Google's signing keys.
4. Please change the Google account password that was pasted in chat earlier.
