# Project instructions

Start every session (Claude Desktop, Claude Code CLI, Codex CLI, Antigravity) with:

0. `docs/HANDOFF.md` (current state, next actions; generated), then `docs/MASTER_REQUIREMENTS.md` and `docs/DECISIONS.md`.
   A new session or account continues from these without asking the user to repeat anything; `docs/HISTORY.md` only when needed.
1. `bash scripts/resume.sh`: jobs, locks, containers, images, migrations, checks already passed, accounts.
2. `docs/CHECKPOINT.md`: last completed task and next pending task (short).
3. `docs/PROJECT_MEMORY.md`: rules, map of the repo, status.

Never write passwords, keys, tokens, cookies or customer data into any of these files. `bash scripts/checkpoint.sh` also
refreshes the handoff. After every finished task run `bash scripts/checkpoint.sh done|next|running|verified ...` so a swapped account or a
restarted session continues in under a minute without repeating finished work. Commit and push rules are in the protocol below.

## Java policy: forbidden ONLY on the Windows PC GIT-MENGHOR

Antivirus reported compiled backend test classes to the bank's security team on the Windows work PC named GIT-MENGHOR
(incidents on 2026-12-24 and INC-306747 on 2026-12-28). ONLY on that computer no AI runs or triggers `java`, `javac`,
`mvn` or `scripts/test-backend.sh`, and nobody touches `shadowtools/backend/target`, adds antivirus exclusions or
rewrites tests to avoid detection; there backend tests are reported as NOT TESTED.
Enforced in code (2026-12-30): on any Windows computer the Maven profile `no-tests-on-windows` (shadowtools/backend/pom.xml)
sets maven.test.skip, so no test class is ever compiled, and `scripts/test-backend.sh` refuses on Windows. The admin Tools
listing shows a "Not tested on Windows" remark for backend tools there. Backend tests run only on the MacBook.
On the user's MacBook (hostname Shadows-MacBook-Pro, ComputerName "Shadow's MacBook Pro") Java, Maven and backend
tests are authorized and routine (user, 2026-12-29): run `bash scripts/test-backend.sh` (through the shared lock, one
heavy job at a time) and do not ask again. Check with `hostname` if unsure; any other machine: ask. Frontend
(TypeScript) checks are fine everywhere.

## Shared multi-AI protocol (Claude Code, Codex CLI, Antigravity)

All three have the same duties and may do any part of the project. These three files (CLAUDE.md, AGENTS.md, GEMINI.md)
stay identical: edit CLAUDE.md, then copy it over the other two. Do not rely on any chat history; the repository is the memory.

Before work: `bash scripts/resume.sh`, read docs/CHECKPOINT.md, `bash scripts/task.sh list`, `git status`, `git log -5`.

Work: `bash scripts/task.sh claim <claude|codex|antigravity> [id]`, then `task.sh done|fail|block <id> "<note>"`.
One owner per task and per file. If an owner stopped (limit, crash), check no process of theirs is running, then
`task.sh release <id> "<how far it got>"` and continue from its report in docs/parallel/reports/ and its changed files.
Record per-tool results in docs/parallel/reports/<worker>-tools.csv (slug,category,verdict,oracle,note) as you go.

Acceptance, the same for every AI: a tool is PASS only when its output was asserted against an independent answer;
page load or a sample without error is not enough. Report failed, skipped, blocked and untested as such.

Concurrency, same rules for all three:
- Anything that cleans, builds, tests, migrates, rebuilds Docker or drives a full browser run goes through the shared lock:
  `bash scripts/with-lock.sh <label> -- <command>` (backend tests: `bash scripts/test-backend.sh`, own folder target-cli).
  Long jobs: `bash scripts/job.sh start ...` (same lock). Never delete a lock whose owner is alive.
- Editing and reading may run in parallel: one owner per task and file. Use a separate git worktree (and so separate
  build folders) when two workers must change the same area; merge only after its tests pass.
- Real UI testing, visual review and the definition of done: docs/VERIFICATION.md. All three AIs follow it.
- UI is built from the shared components (shadowtools/frontend/src/components/custom and shared, workspace/panels).
  Look there first; improve the shared one instead of writing a second version.
- Investigate every failing test. Never change an expected value just to pass, and never mark a failed or partly
  tested tool as done. Commit and push verified changes to `development`
(user instruction, 2026-12-27). Ask the user before downloading new dependency versions or any irreversible production action.
Before stopping, run `bash scripts/checkpoint.sh next "<exact next action>"`.

## Multi-agent execution is a persistent requirement (user, 2026-12-29)
Keep many workers running for the whole project, including testing, rebuild, report and cleanup. Target up to 10:
Claude 7, plus Codex profiles 1, 2 and 3 with one each (`CODEX_HOME=$HOME/.codex-account-N`, started by
`scripts/agent-supervisor.mjs`; a profile with no capacity is paused until its reset, never circumvented). Scale by CPU,
memory, swap and measured throughput, but never fall back to one agent because one stage finished: split the next stage
(browser functional batches, audits, reports) into independent tasks and dispatch workers for them immediately. Heavy
builds and full test runs stay serialized through `scripts/with-lock.sh`. No screenshots and no AI visual review.

### Permanent execution rules (user, 2026-12-29)
- Run 6-10 concurrent agents whenever independent work and machine resources (CPU, RAM, swap) allow; check all three Codex profiles.
- A new or switched account restores this strategy first: check live workers, release abandoned tasks, then dispatch.
- Give new work to a worker as soon as one finishes; replace terminated workers; never leave an eligible independent task waiting.
  Headless claude is not signed in, so the lead session dispatches Claude agents from docs/parallel/dispatch.json.
- One owner per file; serialize only real dependencies and heavy jobs (scripts/with-lock.sh). Keep valid evidence; retest only what changed.
- Progress updates state the active workers, their assignments and why any capacity is idle.

## Execution strategy: maximum speed, no browsers (user, 2026-12-29)
No Playwright, Chrome or Chromium runs, no screenshots, no AI visual, responsive or accessibility browser tests. Browser-dependent
checks are DEFERRED TO OWNER and never counted as passed; replace them with equivalent non-browser tests (engine, unit,
integration, jsdom, backend API, PostgreSQL) where technically possible. Use up to 10 agents (Claude 7, Codex profiles 1-3)
on engine correctness for all tools, fixes, validation and boundary tests, en/km completeness, shared component source
fixes, backend and PostgreSQL checks, performance, cleanup, regression runs, production build, rebuild and the final Excel
report. Use bulk scripts and shared fixes. Stop only project-owned browser processes, never the user's own browsers.

## Priority (user, 2026-12-29): no screenshots
No screenshot capture or AI visual review unless the user asks again; visual review is DEFERRED TO OWNER and never counted as passed. Fix defects, functional correctness, Khmer/English and builds first (docs/DECISIONS.md).
