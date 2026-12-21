# Codex task: finish the movie backend refactor

You are the developer of `/Users/shadow/Freelance/tool_all/movie/backend` (Spring Boot 3.5, Java 25, Maven, Lombok, MapStruct, JPA, Flyway). Quality reference: `/Users/shadow/Freelance/tool_all/resource-storage` (read-only, never edit it). Work only inside `movie/backend`. Do not commit. Do not use docker. Do not edit Flyway V1 to V34 (add V35 or higher if a schema change is needed).

## Already done (do not redo)

- All entities extend `BaseUUIDEntity` (V34 migration added the base columns to `refresh_tokens` and `video_providers`, and replaced `enabled` with `status`).
- `EntityStatus` (ACTIVE, INACTIVE, LOCKED) replaces the `enabled` booleans and the old String statuses.
- No `@DefaultValue` anywhere; the config classes are validated and read only from `application-local.yml`, `application-dev.yml`, `application-prod.yml` (each value is `${VARIABLE:default}`).
- Records were converted to Lombok classes in main code.
- `mvn -o -q test` was green with 300 tests at the last check.

## Still to do

1. Convert the last 3 `record` types in test code to Lombok classes: `src/test/java/com/movie/config/WebMvcConfigTest.java`, `src/test/java/com/movie/support/StubTransport.java`, `src/test/java/com/movie/exception/GlobalErrorHandlerTest.java`. No `record` may remain in main or test (`grep -rE "^\s*(public )?(static )?record " src` must return nothing).
2. Work through every verified finding in the four review reports in `docs/prompts/movie-backend-review/` (`review-1.md` security, `review-2.md` errors and API contract, `review-3.md` architecture, `review-4.md` tests and data). Re-check each finding against the current code first, skip any that are already fixed or wrong (say which), fix the rest, highest severity first.
3. The previous developer was stopped while adding Khmer error messages and fixing remaining test items. Finish that: error messages the API returns for auth and validation failures must have Khmer (`km`) and English variants chosen by the request language, as the existing `AuthEndpointsTest` expects; make every test that is still half-edited pass.
4. User requirements that apply to the whole module, verify and finish any gap:
   - Services do not touch `EntityManager`, `JdbcTemplate` or native SQL strings; queries live in repositories and filters in `specification` classes built on `shared/specification/BaseSpecification`; lists use `PaginationUtils` and `PaginationMapper`; search and sort come from shared components; sorting is by `createdAt` only (ASC or DESC).
   - `VideoServiceImpl` (about 550 lines) and `AdministrationServiceImpl` (about 450 lines) are split into focused services or components. `CategoryService`, `MovieTypeService`, `MovieGroupService` and their request DTOs share one base.
   - Full error handling: no `ResponseStatusException` left in services (use the `ApiException` factories), every external call (storage client, provider HTTP, Redis) maps failures to a clean 4xx or 5xx JSON envelope, no stack trace or raw message leaks, `GlobalExceptionHandler` covers validation, malformed JSON, 404, 405, 415, access denied, data integrity, optimistic lock and unexpected errors.
   - Locked or inactive users cannot log in (clear 403 error code); tests cover it.
   - No hardcoded URLs, ports, timeouts, limits or secrets in Java (the host blocklist in `shared/component/VideoUrls.java` is security logic and stays).
   - An API logging aspect and `logback-spring.xml` modeled on `resource-storage` (`config/ApiLoggingAspect.java`, `logback-spring.xml`): request line, status, duration, masked secrets, truncated bodies, uploads as name and size only, no query strings, a request id in the log pattern, log levels from YAML. Tests cover masking and truncation.
   - Style: javadoc on every public class, a short comment above each logical block, a blank line between blocks, no magic numbers, no unused code. Format all changed Java with `java -jar ~/.m2/repository/com/google/googlejavaformat/google-java-format/1.33.0/google-java-format-1.33.0-all-deps.jar --aosp --skip-sorting-imports --replace <files>`.
5. Do not change the public routes or JSON shapes except where a review finding requires it. List every API contract change (renamed fields, removed parameters, new error codes) in the final report so the movie frontend can be updated.

## Finish

Run `mvn -o -q test` until it is fully green and report: what you changed per area, the test count, every API contract change, and anything you skipped and why. If your sandbox blocks the tests (loopback sockets), say exactly which ones, and do not claim a green run you could not do.
