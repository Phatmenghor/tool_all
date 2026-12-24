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

## Last results seen on Windows, before later edits
- Backend `mvn test`: 449 tests, 0 failures.
- Frontend vitest: 5535 passed, 8 failed, 8 skipped. Fixes for those 8 were made afterwards.
  The 4 Python-related ones were rerun and passed. The slug tests passed on their last runs; the
  full suite was not rerun, and `pilot-tools.test.ts` was reformatted after its last run.
  The PDF test failed only because a Windows canvas package was missing; `npm ci` on the Mac should not hit that.

## Not verified
- Browser checks (`scripts/verify-*-ui.mjs`).
- Docker rebuild and applying V63 and V68 to PostgreSQL.
- PHP, Ruby and Go generator output (not installed on Windows).
