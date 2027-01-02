# Project instructions

Shared by every assistant. CLAUDE.md, AGENTS.md and GEMINI.md are identical: edit CLAUDE.md, then run `bash scripts/ai sync-entry`.

ShadowTools: `shadowtools/frontend` (Next.js, React, TypeScript), `shadowtools/backend` (Spring Boot, PostgreSQL, Flyway), `free-api`, `movie`, `resource-storage`. About 6,000 browser tools. The Java package `com.shadowtools` and database names stay unchanged.

## Start of every session
`git status`, `git log -5`, `bash scripts/ai status` (workers, queue, file ownership). Read a skill (`.ai/skills/<name>/SKILL.md`) only when the task needs it.

## Safety rules
- **Never run Java on a Windows computer** (above all the bank PC GIT-MENGHOR): no `java`, `javac`, `mvn`, `scripts/test-backend.sh`, no backend image build, not inside Docker either. Maven refuses to compile tests on Windows. On the Mac, Java and backend tests are allowed; on any other computer ask first. Report backend tests there as NOT TESTED.
- The repository is public: no passwords, keys, tokens, cookies, customer or personal data, private infrastructure details in any file.
- Heavy jobs one at a time through `bash scripts/with-lock.sh <label> -- <cmd>`. Stop only processes you started. Preserve data, local configuration and other people's uncommitted work.
- Commit verified changes to `development` and push. No force push, no production deployment. Ask before new dependency versions, destructive database work, anything irreversible or paid.
- Never claim an unexecuted or partly tested item as passed; never change an expected value just to pass.
- No binaries in Git (`bash scripts/check-no-binaries.sh`). No browser or screenshot runs and no AI visual review unless the owner asks, except stage 6 (viewing for ideas); visual approval is the owner's.

## Source-only policy
Keep only the latest working source and essential configuration. Do not create documentation, Markdown, reports, handoff or memory files, backups, screenshot archives or progress logs in the repository. Report progress and results in chat only. Use the system temp directory for disposable artifacts and delete them afterwards. Keep code comments only where they explain non-obvious business logic.

UI rules for every agent: `.ai/design/DESIGN.md` section 17 (light and dark themes, English and Khmer, all screen sizes, shared tokens and components).

## Workflow (seven stages, take only the ones the task needs)
1 Analysis, 2 UI design in code (visual changes only: inspect the running site, reuse shared components and tokens, preview on localhost), 3 Development (reuse existing components, no duplicates), 4 Review (correctness, security, maintainability, performance, UI consistency), 5 Testing (targeted first, full suites alone), 6 UX review (UI changes only: view the changed pages on localhost on desktop and mobile, research current practice, report ranked ideas in chat; no design work or code until the owner picks one), 7 Delivery (build, clean temp files, review the diff, commit, push).

## Agents
Work groups: coordinator, designer, developer, qa, delivery. Any capable worker can take any group. Provider order: Codex, Antigravity, Claude Code; use the highest-priority provider that is available and permitted, never rotate accounts to get around limits. Four active agents by default (five at most, coordinator included); one heavy build or full test run at a time. Modes by size: QUICK 1, STANDARD 2, ADVANCED 4, FULL 5 workers. Config: `.ai/config/workflow.json`.

## Commands
`bash scripts/ai doctor|status|workers|tasks|plan|start|resume|pause|stop|verify|design|report` (Node, no install needed).
Checks: `cd shadowtools/frontend && npm run typecheck && npm run lint && npm run i18n:check && npm test`; backend on the Mac only: `bash scripts/with-lock.sh backend -- bash scripts/test-backend.sh`.
