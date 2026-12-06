# Part A + Part B Report - Google login (done) and standalone Email & OTP service

Date: 2026-12-05. Flyway V1-V27 untouched. Counts unchanged (38 / 957 / 956). No commits. No secrets in tracked files (Gmail App Password and Google Client Secret are NOT in the repo; only `${...}` placeholders).

## Part A - Login with Google
Already implemented and reported in `GOOGLE_LOGIN_REPORT.md` (migration V28, GoogleTokenVerifier, `POST /api/v1/auth/google`, unified password support, frontend button, account page, EN/KH i18n, tests). One change in this pass: `uk_users_google_sub` is now a real `UNIQUE` constraint (as specified) instead of a unique index.

## Part B - Standalone Email & OTP (not wired into /register or /forgot-password)
- `pom.xml`: `spring-boot-starter-mail`.
- `application.yaml`: `spring.mail.*` from env (`MAIL_HOST` smtp.gmail.com, `MAIL_PORT` 587, `MAIL_USERNAME`, `MAIL_PASSWORD`, SMTP auth + STARTTLS, 5 s connect/read/write timeouts), `app.mail.from: ${MAIL_FROM:...}`. The Spring mail health check is switched off so an SMTP outage cannot turn `/actuator/health` DOWN.
- `application-local.yaml`: `app.otp.expose-test-endpoints: ${OTP_TEST_ENDPOINTS_ENABLED:true}`. `application-prod.yaml`: `false`. Test profile: `true`.
- `docker-compose.yml` + `.env.example`: `MAIL_*` and `OTP_TEST_ENDPOINTS_ENABLED`.
- `EmailService` / `EmailServiceImpl`: `sendOtpEmail(toEmail, code, purpose, expiryMinutes)` returns `"SMTP"` or `"LOGGED"`. If `MAIL_USERNAME` or `MAIL_PASSWORD` is blank the mail is written to the log (including the code, so you can test) and delivery is `LOGGED`. Otherwise it sends a multipart HTML + plain-text email (branded, responsive, 6-digit code, 5-minute warning, "ignore if you didn't request this"). SMTP failure gives 502 `EMAIL_SEND_FAILED`.
- `OtpService` / `OtpServiceImpl`: Redis (`StringRedisTemplate`) with an automatic thread-safe in-memory fallback (used when Redis is absent or goes down; Redis is retried after 30 s).
  - Keys: `shadowtools:otp:ban:<email>` (24 h), `cooldown:<email>` (60 s), `code:<email>:<purpose>` (exactly 5 min), `fail:<email>` (24 h). Email normalised with `trim().toLowerCase(Locale.ROOT)`.
  - Ban check runs first for both send and verify (429 `OTP_EMAIL_BANNED`, message with the remaining time). Then cooldown (429 `OTP_COOLDOWN`).
  - Code: `SecureRandom` 000000-999999, stored as salted SHA-256 (`salt:hash`, never plaintext), compared with `MessageDigest.isEqual`.
  - Wrong code: failure counter + 400 `OTP_INVALID` with "N attempts remaining". Missing/expired code: counted as a failure + 400 `OTP_EXPIRED_OR_INVALID`. 3rd failure: 24 h ban, active code deleted, 429 `OTP_EMAIL_BANNED`. Valid code: deleted (single use) and the failure counter cleared.
- `OtpController` (`/api/v1/auth/otp/send` and `/verify`): only exists while `app.otp.expose-test-endpoints=true`; permitAll only in that case; rate-limited like login. The code is never in the HTTP response. If the email cannot be delivered the code and cooldown are discarded so the user can retry at once.

## Tests
| Check | Result |
|---|---|
| `OtpServiceTest` (clock-controlled): valid + single use + stored hashed, purpose binding, expiry at 5 min, wrong code 1 and 2 report attempts remaining, 3rd wrong code bans 24 h and blocks verify AND send (all purposes), ban ends after 24 h, other emails unaffected, expired/missing codes count to the ban, 60 s cooldown, discard | written, NOT run |
| `OtpApiTest` (MockMvc, mailer mocked): send, code never in response, cooldown 429, verify once, 3-strike ban over HTTP, validation 400, register/login still work, failed send does not eat the cooldown | written, NOT run |
| `GoogleAuthTest`, `GoogleTokenVerifierTest` | written earlier, NOT run |
| Java brace/paren balance, YAML parse of all config files, compose YAML | OK |
| Frontend (unchanged in this pass): tsc, vitest 467, i18n:check 2,562 keys, next build | passed in the Part A run |

Maven/javac are not available in my environment, so none of the Java was compiled or the Java tests run. Please run `mvn test` first.

## Live test with curl (local profile)
Start the backend with Gmail SMTP via environment variables (use a Google App Password, with 2-Step Verification on):
```
export MAIL_USERNAME='your.address@gmail.com'
export MAIL_PASSWORD='xxxx xxxx xxxx xxxx'      # Google App Password, not the account password
export MAIL_FROM='ShadowTools <your.address@gmail.com>'
cd shadowtools-backend && mvn spring-boot:run   # profile local: OTP test endpoints on
```
Without MAIL_USERNAME/MAIL_PASSWORD the same calls work and the code appears in the backend log (`delivery: LOGGED`).
```
# 1) send
curl -s -X POST http://localhost:8081/api/v1/auth/otp/send -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","purpose":"REGISTER"}'
# -> {"success":true,...,"data":{"sent":true,"expiresInSeconds":300,"delivery":"SMTP"}}

# 2) immediately again -> 429 OTP_COOLDOWN
# 3) verify with the 6-digit code from the email
curl -s -X POST http://localhost:8081/api/v1/auth/otp/verify -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","code":"123456","purpose":"REGISTER"}'
# -> {"data":{"verified":true}}   (a second try -> 400 OTP_EXPIRED_OR_INVALID)

# 4) ban test: three wrong codes
for i in 1 2 3; do curl -s -X POST http://localhost:8081/api/v1/auth/otp/verify -H 'Content-Type: application/json' \
  -d '{"email":"ban@example.com","code":"000000","purpose":"REGISTER"}'; echo; done
# 1st/2nd: 400 OTP_INVALID ("2 attempts remaining", "1 attempt remaining"); 3rd: 429 OTP_EMAIL_BANNED (24 hours); send and verify then both give 429
# clear a ban while testing (Redis): redis-cli DEL shadowtools:otp:ban:ban@example.com shadowtools:otp:fail:ban@example.com
```
In production (`prod` profile) these endpoints are not mapped at all.

## Notes
1. In `LOGGED` mode the code is written to the backend log. That is intended for local testing; do not leave production without SMTP configured.
2. The ban counts failures per email across all purposes (per the spec). The fail counter's 24 h window starts at the first failure.
3. Please change the Google account password that was pasted in chat earlier.
