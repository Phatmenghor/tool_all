TASK: CLEAN THE REPO. The user has approved this whole list (delete, move, and fix references).
Work in /d/Development/tool_all, branch test/full-tool-verification. Do not commit, push, switch branches, reset or touch Docker volumes.
Do NOT touch: data/ (Docker volumes), .env, shadowtools-free-api/ and the Free API work in progress, and the JSON Tools work
(shadowtools-frontend/src/tools/client/json, shadowtools-frontend/scripts/json-tools-data.mjs, shadowtools-frontend/scripts/build-json-catalog.mjs, backend catalog/json-tools.json, docs/CODEX_*.md, docs/ADD_NEW_TOOL.md).
Write a progress file docs/CLEANUP_PROGRESS.md and update it after every step.

STEP 0 Baseline: save git status --short; run backend mvn -q -o test, frontend npx tsc --noEmit -p . and npx vitest run; record counts.
STEP 1 DELETE (git rm): backups/ ; root catalog/ ; ANTIGRAVITY_PROMPT.md HOR_HOW.md HOW_TO_TEST.md PDF_MULTIFILE_BATCH_REPORT.md sample-pdf-tables-test.pdf tool-testing-tracker.xlsx ;
  test-suite/__pycache__, test-suite/outputs and other generated output, *.pyc, *.log, temp files. Before each delete grep for references; if used, keep and list as "kept, referenced by X".
  Also find dead code (suspects: scripts/build_catalog.py generate_seed_sql.py pdf_recover.py pdf_tool_details.py, unused components, deps, assets). Delete only what you can prove unused; list the rest.
STEP 2 REGROUP (git mv): scripts/dev (run-*.cmd) scripts/db (seed_database.*) scripts/git (git-pull.sh git-push.sh) scripts/deploy (service-start.sh) scripts/pdf (pdf helpers if kept);
  testing/ = test-suite + test-images + test-pdfs ; docs/reports for loose reports. Root keeps only the 4 shadowtools-* projects, docker-compose*.yml, .env.example, .gitignore, .gitattributes, .claude/launch.json, .vscode, README.md (short: structure, start, test, deploy), database/, docs/, scripts/, testing/.
STEP 3 Fix EVERY reference to moved/deleted paths (compose files, .vscode/tasks.json, .claude/launch.json, scripts, docs, package.json, tests reading fixture paths). Grep old paths afterwards: zero hits.
STEP 4 .gitignore: add backups/, SQL dumps outside database/, __pycache__/, testing/**/outputs, *.log, tmp, so clutter cannot return.
STEP 5 Inside the projects remove unused files, empty folders, commented-out code, unused imports. No behaviour change.
STEP 6 PROVE: docker compose config, backend mvn -q -o test, frontend tsc, vitest, next build, run each moved script once. Counts must equal the baseline.
  Report deleted / moved / kept-with-reason lists, before/after tree and test counts, anything unverified. If a count drops or a script breaks, stop and fix.
