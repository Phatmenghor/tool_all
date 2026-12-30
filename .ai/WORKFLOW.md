# Workflow

Scale to the task: a text fix needs a look, the change and one check; a new module needs the full lifecycle. The owner
never picks a mode. `bash scripts/ai plan "<request>"` classifies the request and picks the lightest sufficient one.

## Five logical groups (reusable responsibilities, not permanent agents)
Any capable worker (Claude Code, Codex 1-3, others in `config/workers.json`) can take any group. No fixed split by provider,
account or percentage. Worker ids are labels, never credentials.
| Group | Covers |
|---|---|
| **coordinator** | product owner, business analyst, researcher, architect, technical lead: requirements, acceptance criteria, edge cases, reuse check, approach, tasks, file ownership, integration |
| **designer** | UI/UX, design system, responsive, states, accessibility, English and Khmer, light and dark ([design/DESIGN.md](design/DESIGN.md)) |
| **developer** | frontend, backend, database, integration, validation, translation, tests |
| **qa** | independent code review, functional and regression testing, security, performance, browser and visual checks where allowed |
| **delivery** | build, Docker, health checks, repository cleanup, documentation, shared memory, git (integration owner only) |
Skills (`skills/`): research, design, development, testing, delivery. Standards: [development](standards/development.md),
[testing](standards/testing.md), [rules](standards/rules.md).

## Provider priority (`config/workflow.json` providerPriority)
1 Codex, 2 Antigravity, 3 Claude Code. Each task goes to the highest-priority eligible provider; no equal split. Re-evaluated at every
task boundary: a provider that returns is used for the next task, a running successful worker is never interrupted. A provider that
reports a limit gets no new requests until the reset time it reported (no retries, no account rotation); its task returns to the queue
with its checkpoint. If every provider is out, the queue is kept and `ai status` shows the known reset times. Each provider uses its
native parallel agents. Active agents are counted including the coordinator: default 4 for major work, 5 at most, fewer for small
tasks; the count drops on memory pressure, swap, high load or low disk and rises only with headroom and independent waiting work.
Failover is tested with simulated providers only; real Codex is probed read-only, Antigravity and Claude Code report availability
as far as their CLIs allow (see `ai workers`).

## Execution modes (automatic)
| Mode | Examples | Workers | Stages |
|---|---|---|---|
| QUICK | text, translation, colour, small bug | 1 | development with a targeted check |
| STANDARD | component change, tool from a template, small feature | up to 2 | (design) development + independent review, delivery |
| ADVANCED | new feature, database change, integration, shared component | up to 4 | analysis, (design), development with review and test gates, testing, delivery, memory |
| FULL | redesign, repository-wide change, full verification | up to 5 | all seven stages |
Start with the fewest workers; add one only for an independent useful task. On the 16 GB MacBook one heavy build or full test run at a time.

## Seven stages
1 **Analysis and research** (skip when existing code answers it) - 2 **UI/UX design** (visual changes only; Stitch/Figma
only when connected, see below) - 3 **Development** (parallel where files are independent, one owner per file) -
4 **Review** (independent worker; small tasks self-review plus a targeted check) - 5 **Testing and correction** (failures
return to the queue and are fixed, then only the affected checks rerun) - 6 **Build and delivery** (typecheck, lint,
format, translations, build, Docker, health, final diff, authorized commit and push) - 7 **Memory** (update
[MEMORY.md](MEMORY.md) and docs in place; record verified results and blockers).

## Commands (`bash scripts/ai <command>`, Node, same on macOS, Linux and Windows)
`doctor` setup check - `status` coordinator, mode, stage, workers, tasks, machine, verification - `workers` - `tasks [--status --role --worker --feature --module --priority]` -
`plan "<request>" [--mode quick|standard|advanced|full --owns paths]` - `task add|claim next|checkpoint|submit|fail|block|release` -
`start [--detach]`, `pause`, `resume`, `stop` - `verify [--only a,b]` - `design status|scan` - `report` (`work/reports/FINAL_REPORT.md`) - `import-legacy`.
A worker in its own session: `ai task claim next --as <id>`, `checkpoint`, `submit --evidence "<command and result>"`.

## Queue rules (enforced in code)
States PENDING READY RUNNING REVIEW TESTING NEEDS_FIX BLOCKED VERIFIED COMPLETED. Atomic claims; dependencies; one owner per file or
shared area (translations, styles, tokens, packages, migrations, memory, routing, git); leases and heartbeats - a lost worker's task
returns with its checkpoint, never taken from a live process; bounded retries then BLOCKED; the implementer never reviews its own
gated work; Java tasks never start where Java is forbidden; browser tasks are `deferred to owner` unless the owner allows browser
runs; one active coordinator. A provider limit puts a worker in RATE_LIMITED until the reset time the provider reported; usage
that is not reported stays `unknown`. Never rotate accounts around a limit, never touch another worker's sign-in files.
Local state is `work/` (git-ignored: `queue.db`, logs, reports). The older 6,018-tool verification queue (`scripts/task.sh`,
`work/tasks/QUEUE.tsv`, `agent-supervisor.mjs`) still works; `ai import-legacy` copies its open tasks.

## Design integrations
Google Stitch: new pages, major redesigns, new complex tool layouts, new component families. Figma: the editable reference.
Both optional: `ai design status` reports what is actually connected (nothing is assumed). The source code stays authoritative.
Without them, continue with `design/DESIGN.md` and the existing components. Send no secrets or private source to design tools.

## Completion
Report passed, failed, skipped, blocked, not executed, awaiting owner visual review and awaiting platform-specific verification
separately. Never weaken a test or change an expected value to pass. Results are valid only for the build they ran on.
