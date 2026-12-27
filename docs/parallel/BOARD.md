# Parallel work board (Technical Lead: Claude, main session)

Rules for every session:
- Edit ONLY the paths you own below. Read anything. Need a change elsewhere? Write it in your report.
- Read AGENTS.md / CLAUDE.md. Never commit, push, stash, reset or checkout. Never read .env. Never edit an applied Flyway migration.
- The Mac is saturated: run tsc / eslint / vitest (--maxWorkers=2) / mvn only while holding the lock:
  `while ! mkdir /private/tmp/claude-501/heavy.lock 2>/dev/null; do sleep 10; done; <cmd>; rmdir /private/tmp/claude-501/heavy.lock`
  Never remove a lock you did not create. No Docker builds, no browsers, no dev servers.
- Report only what you ran. End with a report: files changed, checks run with results, findings not fixed.

| ID | Worker | Task | Owns (write) |
|----|--------|------|--------------|
| T01 | codex-sizes | one control-height scale, single-line titles | frontend/src/components/**, frontend/tailwind.config.ts, frontend/src/styles/** |
| T02 | codex-ux-review | accessibility + workspace design review | read-only |
| T03 | codex-media | SEC-06 media ownership fix + tests | backend/src/**/features/middleware/files/** and its tests |
| T04 | codex-db | verify database findings #7-#21 | read-only |
| T05 | claude-tools | MIME paste input, duplicate tools, per-family accuracy tests | frontend/src/tools/**, frontend/src/workspace/screens/** |
| T06 | agy-desktop | visual review of desktop screenshots | read-only |
| T07 | agy-phone | visual review of phone screenshots | read-only |
| T00 | claude-lead | sample action, toolbars, integration, rebuild, browser sweep, workbook | workspace/{shell,panels,layouts}/**, features/**, scripts/**, docs/report/** |

Browser sweep (6,018 tools x 4 variants) runs as job `ui-sweep`.

Added after first reviews (reports in docs/parallel/reports/):
| T08 | codex-db-fix | fix confirmed DB findings #7,9,11,12,13,14,16,17,18,20,21 with tests; new migrations V80+. NOT #15 (dropping tables/columns needs owner approval) | backend/** except features/middleware/files/** |
| T09 | codex-a11y | UX findings 4, 6, 8, 10 | frontend/src/workspace/{media,studio,viewers}/** |

## Wave 2 (2026-12-27 19:10). Same rules. Heavy commands only under the lock; vitest with explicit file paths only.
Never edit a file another row owns. No worktrees (the tree has uncommitted work), so ownership is the guard.
Report to docs/parallel/reports/<ID>.md: files changed, commands run with results, per-tool results, what is NOT done.

| ID | Worker | Task | Owns (write) |
|----|--------|------|--------------|
| W1 | claude-backend | open DB findings (#4, #7-#21 except #15) and backend bugs, security review, tests | backend/** except resources/category/**; migrations V88-V94 |
| W2 | claude-khmer | user-facing English left in the Khmer UI: option labels, choices, help, validation, result text outside nginx | frontend/src/i18n/**, migrations V95-V99, frontend/src/tools/client/specs/** and its backend source JSON |
| W3 | claude-accuracy-a | known-answer tests with an independent oracle, fix wrong output: calculator, units, datetime, encoding, crypto, uuid, text | frontend/src/tools/client/{calculator,units,datetime,encoding,crypto,uuid,text}/** |
| W4 | claude-accuracy-b | same for json, xml, yaml, csv, url, color, cron, jwt, sql, dev | frontend/src/tools/client/{json,xml,yaml,csv,url,color,cron,jwt,sql,dev}/** |
| C1 | codex-ui | remaining UX/a11y findings 2,5,13,14 and agy visual findings; consistent components and responsive layout | frontend/src/{components,workspace,features}/** |
| C2 | codex-cleanup | list unused, duplicate, dev-only and outdated code/docs with evidence. Deletes nothing | read-only |
| A1 | agy-ui | visual review of current screenshots per category family | read-only |

## Wave 3 (2026-12-27 21:35). Same rules as above. Work list: docs/parallel/unverified.tsv (category, slug, status).
Correctness rows: expected values come from an independent oracle, never from the engine. Cover normal, invalid, empty, edge and large
input where applicable. A template family may share one test table, but every slug needs its own asserted case with its own inputs to be PASS.
Append to docs/parallel/reports/<ID>-tools.csv (slug,category,verdict,oracle,note) after every batch of ~50, so a stopped worker can be resumed:
skip slugs already listed in any *-tools.csv with PASS. Never delete or weaken a test to make it pass.

| ID | Worker | Task | Owns (write) |
|----|--------|------|--------------|
| K1 | codex | correctness: git-tools, docker-tools | frontend/src/tools/client/{git,docker}/** and src/tools/docs for those |
| K2 | codex | correctness: data-generators, uuid-id-generators | frontend/src/tools/client/{datagen,uuid}/** (+their docs) |
| K3 | codex | correctness: api-tools, url-tools; replace placeholder-host samples with safe ones | frontend/src/tools/client/{api,url}/** (+their docs) |
| K4 | codex | correctness: cron, color, jwt | frontend/src/tools/client/{cron,color,color-new,jwt}/** (+their docs) |
| K5 | codex | correctness: sql, yaml, json, xml, nginx, crypto, encoding, media, qr, sec, tools with no client engine | frontend/src/tools/client/{sql,yaml,json,xml,nginx,crypto,encoding,image,video,audio,office,archive,qr,sec}/** (+their docs) |
| U1 | claude-ui | clipped long lines, result visible after Run, shared copy/download/reset/sample/loading/error behaviour; per-tool layout checks in the browser run | frontend/src/{components,workspace,features}/**, frontend/scripts/verify-all-ui.mjs |
| S1 | claude-backend | case-insensitive email uniqueness, SSRF and rate-limit review of network tools, dependency/config review | backend/** except resources/category; migrations V88-V94 |
| T1 | agy | Khmer for docs/parallel/reports/W2-remaining-labels.tsv | only docs/parallel/reports/T1-khmer.json |
