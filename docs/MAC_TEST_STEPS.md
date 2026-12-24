# Test on the Mac

Testing is not to be run on the Windows PC (its antivirus flagged a compiled test class).

## Before pulling
These changes exist only on the Windows PC until they are committed and pushed from there.
The Mac may still hold its own untracked `nginx/logs`, `screens/nginx/logs` and `color/data` folders
(an old `.gitignore` rule hid them). Move them aside before pulling, so git does not refuse to
overwrite them, then compare them with the pulled versions: the Windows `nginx/logs` files are a rebuild.

## Commands
```bash
cd shadowtools/frontend
npm ci
npx tsc --noEmit
npx eslint src --max-warnings 0
npx prettier --check "src/**/*.{ts,tsx}"
npm run i18n:check
npx vitest run --maxWorkers=2

cd ../backend
mvn test
```

## Start here on the Mac
```bash
git checkout development
git pull
scripts/deploy/up.sh all
```
`up.sh all` needs the root `.env` file and internet access to npm and Maven Central. It starts
PostgreSQL, Redis and Resource Storage, then builds and starts the apps. The backend applies the
new migrations (V63, V68, ...) when it starts, so back up the database first if it matters.

## Last results seen on Windows (2026-12-24)
- Frontend: 5554 passed, 6 skipped; the one failing file (PDF) then passed 12/12 after installing the
  Windows canvas package. After three later small fixes, the Nginx, SQL and workspace tests (834),
  typecheck, lint, formatting and translations passed; the full suite was not rerun.
- Backend `mvn test`: 449 tests, 0 failures. No backend source changed after that run.
- Docker builds failed on the company network (npm certificate error; Maven host lookup). No
  migration was applied to the local database.

## Not verified
- Browser checks (`scripts/verify-*-ui.mjs`, they need `playwright-core`).
- Docker build and applying V63 and V68 to PostgreSQL.
- SQL playgrounds in a real browser: run a query, a recursive query and Cancel in both.
- PHP, Ruby and Go generator output (not installed on Windows).
