# Testing

## Frontend (`learning-mode/frontend`)

```bash
npm ci
npm run typecheck
npm run lint
npm run format:check
npm run i18n:check
npm run specs:check
npm test
npm run build
```

`bash scripts/test-frontend.sh [vitest arguments]` (repository root) runs the tests in a Linux container with the
external checkers some engine tests use. Set `WORKERS` to limit memory (default 2) and `REPORT_DIR` for a JSON report.

## Backend

Backend tests run on in-memory H2 and need no services. They run on macOS or Linux; compiling and running them is
disabled on Windows by the Maven profile `no-tests-on-windows`.

```bash
bash scripts/test-backend.sh                  # main backend
mvn -f learning-mode/free-api/pom.xml test
mvn -f resource-storage/pom.xml test
mvn -f movie/backend/pom.xml test
```

`bash scripts/verify-mac.sh` runs all backend suites and the frontend tests that call Java, and prints a summary.

## ShadowMovies frontend

```bash
cd movie/frontend && npm ci && npm run typecheck && npm run lint && npm test
```

## Checks against a running application

Scripts in `learning-mode/frontend/scripts`: `verify-*-ui.mjs` (browser, needs `playwright-core`),
`verify-scan-tools.mjs`, `verify-nginx-configs.mjs`, `verify-sql-on-databases.mjs`, `verify-generated-code.mjs`.

## Acceptance

A tool passes only when its output is compared with an independently obtained expected result, including invalid,
empty and boundary input, in both languages. A page that loads or an example that runs is not sufficient. Report
skipped, blocked and unrun checks as such. Manual test files are described in
[testing/images](../learning-mode/testing/images/README.md) and [testing/fixtures](../learning-mode/testing/fixtures/README.md).
