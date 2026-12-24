# JWT Tools verification

## Fixtures and coverage

- The manifest registers 251 requested tools across 13 groups. The JWT client registry also includes two Encoding companions. Each of the 253 slugs has a form screen and a bilingual 14-section guide.
- The capture script evaluated 506 basic and advanced examples using the registered engines and recorded actual missing-field messages for 130 guides in both languages. Deterministic examples are checked against the saved output. The 47 tools declared variable-output are checked against the saved result shape, with separate functional tests for signatures, keys and encrypted output.
- The functional suite covers published HMAC, RSA, EC and EdDSA signatures, JWE key wrapping and authenticated decryption, JWK thumbprints, the PKCE S256 vector, and JOSE serialization. For RS256 and ES512, the suite verifies the published compact signatures against their published public keys. [RFC 7515 Appendix A](https://www.rfc-editor.org/rfc/rfc7515.html#appendix-A) [RFC 7519 Example JWT](https://www.rfc-editor.org/rfc/rfc7519.html#section-3.1)
- Regression tests cover algorithm allow-lists, unsigned tokens, critical headers, key mismatch, malformed and oversized input, data redaction, and escaping in generated code and requests.

## Execution constraints

The shared heavy-command lock protected the frontend and Maven checks. Maven ran offline with the process-local Resolver lock factory and an explicit Mockito agent from the existing cache. The first offline attempt hit the file lock under `~/.m2`. The approval request for that access failed, so the later runs used the process-local factory. The first process-local run reached Flyway but Mockito self-attachment failed. The explicit Java agent allowed the tests to run.

No browser, dev server, Docker, or production migration was run. `verify-jwt-ui.mjs` passed Node syntax validation and its help command. On a running site, it exercises the sample and Run actions in four English/Khmer, desktop/phone, light/dark variants. The five shared Crypto placements require V63 in the database. The installed JDK parsed six source examples from the Java and Spring Security generators with zero syntax errors. Framework compilation, PHP, Go, Kotlin, C#, Rust, Nginx, Envoy and Kong still need their target toolchain or integration checks.

## Confirmed results

| Gate | Result |
| --- | --- |
| JWT Vitest | 1,426 passed across 18 files. |
| Workspace sample defaults | 506 of 506 examples executed successfully after merging defaults with the same helper the workspace uses. |
| JWT and existing backend cases | 51 passed, 1 skipped across 8 classes. H2 applied V64 and checked both legacy detail endpoints. The skipped test requires Crypto V63. |
| Frontend i18n | 4,508 EN/KH keys verified. |
| Full Vitest | 5,535 passed, 7 failed across 239 files. The five failing files cover shared registry parity, Color, API cURL and UUID. The JWT suite produced no failures. |
| JWT ESLint | Passed with zero warnings. |
| Repository-wide TypeScript | Reported 61 diagnostics in API, Color, UUID, and the shared Color screen test. |
| Repository-wide ESLint | Reported 10 errors and 75 warnings outside JWT. |
| JWT Prettier | Passed for JWT engines, docs and screens. |
| Repository-wide Prettier | Reported formatting issues in 147 files outside the JWT folders. |
| Browser script | Syntax and help passed. Browser matrix pending. |
