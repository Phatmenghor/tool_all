# TM2: test management in the admin tools listing (frontend)

Done on the existing /admin/tools page: testing columns and badges, column visibility (localStorage), row menu with all
11 actions, quick statuses (Passed needs explicit confirmation; recorded failed/partial items force a review), review
drawer (checklist, form, attachment, history, Save / draft / Save & Next / Previous / Next / Open), filters and quick
filters, counters and 3 progress bars, selection and bulk actions (retest failed / never tested), evidence import,
CSV/Excel export (Excel built in the browser from the server CSV with the existing exceljs), EN/KH (admin.testing.*),
filters/page kept in ?q=+Redux, row patched in place, scroll restored after opening a tool.
Shortcuts: Ctrl/Cmd+S, Ctrl/Cmd+Enter, Alt+Up/Down, Esc.

New code: frontend/src/features/categories/tooladmin/testing/. The listing now comes from POST /tool-testing/all.

Checked (non-browser): tsc, eslint on changed files, check-i18n, 41 vitest tests in 7 files. All passed.
NOT TESTED: against the real backend; browser, visual, responsive, light/dark (DEFERRED TO OWNER).

Contract assumptions for TM1 / lead to confirm:
- attachment multipart field name is `file`; GET detail `draft` is a boolean; PUT manual returns a full row.
- bulk RETEST with `reason` sets retest (used for the single-row "Mark for retest" too).
- counter "manual pending" filters manualStatus=NOT_TESTED, "remaining" uses quickFilter NEED_MY_REVIEW.
- export accepts `toolIds` with quickFilter ALL; CSV is a plain table (converted to one Excel sheet).
