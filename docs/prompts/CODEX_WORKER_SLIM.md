TASK: SLIM THE PYTHON WORKER. Most tools now run in the browser (strategy CLIENT_SIDE), so the worker carries a lot of code nothing uses any more.
Work in /d/Development/tool_all, branch test/full-tool-verification. Do not commit, push, switch branches, reset or touch Docker volumes or .env.
Another Codex run owns docs/CLEANUP_PROGRESS.md (root cleanup) and a later one builds shadowtools-free-api: do not touch shadowtools-free-api, the JSON Tools work, or files outside the worker and what must change because of it.
Track everything in docs/WORKER_SLIM_PROGRESS.md and update it after each step.

STEP 0 EVIDENCE (before deleting anything)
  - List every catalog tool whose strategy is NOT CLIENT_SIDE: all shadowtools-backend/src/main/resources/catalog/*.json (and any DB-loaded catalog sources). Known so far: powerpoint-to-images (SERVER_PYTHON), free-api (SERVER_API, not the worker).
  - List the worker REGISTRY and xkit/audio/video/office/file/calc modules in shadowtools-worker/app/tools and which slugs each serves.
  - List what the backend still routes to the worker: EngineRegistry (Family, workerSlug), job dispatch, dashboard "workerTools", health checks, compose service, nginx, docs, admin pages, tests.
  - Baseline: backend mvn -q -o test, frontend npx tsc --noEmit -p . and npx vitest run, worker pytest (counts), docker compose config.
STEP 1 DECIDE per worker module/tool: KEEP if a non-client tool or a required fallback needs it (e.g. LibreOffice powerpoint-to-images and its helpers). REMOVE if only a CLIENT_SIDE tool used it.
  Golden/parity data: frontend tests may read python golden outputs (scripts/export_client_golden.py, golden-parity tests). Keep the generated golden FILES in the frontend (static) and keep the exporter only if it still runs without the removed modules; otherwise document and drop the exporter, never weaken the parity tests.
STEP 2 REMOVE unused code: tool modules, helpers, tests of removed modules, requirements entries only they needed (rebuild requirements.txt from requirements.in, keep the image working), Dockerfile packages (ffmpeg, libheif ...) no longer needed, unused options/validation, dead imports.
  Backend: remove EngineRegistry entries, Family values, dashboard counters, job-dispatch branches and test expectations that only existed for removed worker tools; the public catalog and CLIENT_SIDE tools must not change.
  Update docs (README/DEPLOYMENT) and compose resource limits to the smaller worker.
STEP 3 PROVE: worker pytest, worker image builds (docker compose build worker) and starts healthy, run the one remaining server tool end to end, backend mvn -q -o test, frontend tsc, vitest, next build, docker compose config. Counts must be explained against the baseline (removed tests are listed by name).
STEP 4 REPORT in docs/WORKER_SLIM_PROGRESS.md: removed / kept-with-reason lists, lines and image size before and after, test counts before and after, anything unverified. If a client-side tool or the catalog changes, stop and fix.

IMPORTANT ENVIRONMENT NOTE: you run in a restricted sandbox. .git is read-only, sockets, Docker and process spawning are blocked. So: do NOT run git add/rm/mv, tests, Docker or builds. Only read and edit files (use plain file deletion for removed worker files). Do Steps 0-2 and write what you removed and anything to verify into docs/WORKER_SLIM_PROGRESS.md. The reviewer (Claude) runs every test, build and Docker check afterwards. Paths changed: test files now live in testing/ (images, pdfs, fixtures), scripts in scripts/{dev,deploy,git,pdf}.
