# Master plan: project-wide review, UI/UX, testing (owner request, 2026-12-27)

Lead: Claude. Helpers: Codex CLI and Antigravity (`agy -p`), read-only reviews into `docs/review/` unless given own files.
Report: `docs/report/ShadowTools_Full_Project_Verification_Report.xlsx`, built by `scripts/report/build_report.py`
from evidence only. Never mark PASS without evidence; anything not run stays NOT TESTED.

## Owner requirements (short form)
- Every public tool in a real browser: all functions and options, output accuracy, valid, invalid, empty and edge input,
  copy/paste/upload/download/import/export/reset, console and network, docs and examples.
- UI/UX improvement everywhere with the existing design system, mostly through shared components.
- All themes (light, dark, system), English and Khmer, phone, tablet, laptop, desktop (320 to 2560 px).
- All pages, roles and workflows; backend, API, database, security, performance, deployment, translations, cleanup.
- Fix and retest as found; independent verification; track functional and UI quality separately.
- "SecRev *" categories: soft-deleted test rows; remove only after confirming nothing depends on them.
- Report any agent hitting a limit. Do not commit or push unless asked.

## Waves
1. Inventory (`scripts/report/inventory.sh`) and workbook.
2. Sample sweep of all tools, 4 variants (`scripts/report/sweep.sh`, job `ui-sweep`). Smoke level only.
3. Fix sweep failures and verified security findings; add tests; retest.
4. Depth checks per engine/family: options, invalid input, accuracy against references; file-input tools with fixtures.
5. UI/UX, themes (incl. system), extra widths (320/768/1024/1920/2560), visual inspection.
6. Pages, auth, admin, API, database, performance, deployment, translations, cleanup, full regression.

## Open decisions / findings
- 3 duplicate tool names (basic auth generator, HTTP redirect checker, SSH key pair generator).
- Test data rows in the local database (SecRev categories and one deleted tool).
