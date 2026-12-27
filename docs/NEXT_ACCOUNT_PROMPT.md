# Prompt to paste into the next Claude account

```text
You are continuing an in-progress project in /Users/shadow/Freelance/tool_all (branch development). A previous Claude
account hit its usage limit. Do NOT start over and do NOT repeat finished work.

STEP 1 (about 30 seconds): run `bash scripts/resume.sh`, then read docs/CHECKPOINT.md (last completed task, next pending
task, blockers) and skim docs/PROJECT_MEMORY.md (rules, repo map, status). docs/HISTORY.md is the long history; only read it
if you need detail. Trust resume.sh over memory of earlier chat: it shows running jobs, locks, containers, images, the
database migration level and which checks are still valid.

STATE WHEN THE LAST ACCOUNT STOPPED
- Four tool families are fully written and tested on a test database: URL (407 tools, V72/V73), Docker (670, V74),
  Cron (567, V75), Git (870, V76). Earlier families (Nginx, XML, YAML, SQL, Encoding, Crypto, JWT, UUID, Color, API,
  Data Generators) are done. Postgres is at V76; the app was rebuilt and healthy; counts verified 407/670/567/870.
- Migration V77 (shadowtools/backend/src/main/resources/db/migration/V77__tool_examples_refresh.sql) is written and its
  backend seed tests pass (UrlSeed, DockerSeed, CronSeed, GitSeed 3/3 each, CategoryApiTest 19/19), but it is NOT applied
  to Postgres yet. It fixes stale stored examples for 21 tools (url 4, docker 2, cron 15). The browser smoke test
  (4 tools x 4 families) passed 15 of 16; the one family of failures (short-url-expander, short-url-destination-inspector,
  short-url-redirect-analyzer) is caused by the stale example "https://bit.ly/3example", which this Mac's DNS maps to
  127.0.0.1 so the safe scanner rejects it. V77 changes the first sample to https://t.co/example.
- A rebuild job (rebuild-v77) was killed by an interruption. Nothing is running now.

WHAT TO DO NEXT (in order)
1. Apply V77: `bash scripts/job.sh start rebuild-v77 "apply V77" -- bash scripts/deploy/up.sh tools` (detached; takes
   5 to 15 minutes; do not poll, check once with `bash scripts/job.sh status`). Do not start it if resume.sh shows it running.
2. Confirm Flyway V77 succeeded and the counts are still 407/670/567/870 (psql command is in docs/PROJECT_MEMORY.md).
3. Re-run the three short-url browser checks, then the full 4-variant browser matrix per family with
   shadowtools/frontend/scripts/verify-<family>-ui.mjs (url, docker, cron, git; variants desktop-en-light, desktop-kh-dark,
   phone-en-dark, phone-kh-light; env <FAMILY>_TOOLS_CHROME and <FAMILY>_TOOLS_PLAYWRIGHT_CORE, see
   docs/PROJECT_MEMORY.md). Short-link and scan tools hit rate limits (30 short links per hour per client): run them
   slowly. Fix real failures in the tool source, not by special-casing the test. If a stored example changes, add a new
   migration (V78...) because applied migrations must never be edited.
4. Append real browser results to docs/URL_VERIFICATION.md, DOCKER_VERIFICATION.md, CRON_VERIFICATION.md,
   GIT_VERIFICATION.md. Say "not verified" for anything not actually run.
5. Full regression once at the end: tsc, eslint --max-warnings 0, prettier --check, npm run i18n:check, the whole frontend
   vitest suite twice in a row (needs about 4 GB free memory), backend tests.
6. Then ask the user whether to commit and push (the user runs `bash git-push.sh`). Never push on your own.

RULES THAT ALWAYS APPLY
- Save progress after every finished task: `bash scripts/checkpoint.sh done|next|running|blocker|verified ...`. Start long
  jobs with `bash scripts/job.sh start ...` so they survive a session or account change. Do not poll in a loop.
- 16 GB Mac: one heavy job at a time (tsc, eslint, vitest --maxWorkers=2, mvn, browser runs, Docker builds) under the lock
  /private/tmp/claude-501/heavy.lock. Only clear a lock after confirming no heavy job is running (resume.sh does this).
  Stop only processes you started.
- Words: "category / subcategory / group", never "catalog". Every tool has English and Khmer text, two samples, an honest
  limit text and tests. Tools generate or analyse text and never run commands. Destructive output needs a warning, a
  preview and a confirm option. Never print or store tokens, passwords or private keys. Never default to disabling TLS
  checks. Read time only through each family's core/clock.ts now().
- Never read or print .env. Never claim something is verified unless you ran it. Do not commit or push unless the user asks.
- Check usage with `bash scripts/ai-usage.sh --watch`. Claude's own limits are saved by the status-line hook in
  ~/.cache/ai-usage/claude.json; the weekly limit of the last account was almost used up.

Report briefly at the end of each phase with real counts, then continue. Codex CLI and Antigravity can help with building;
you review and verify. Use AGENT=codex or AGENT=agy when they call scripts/checkpoint.sh.
```
