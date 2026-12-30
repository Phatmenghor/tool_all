# Verification batches (same brief for Claude, Codex and Antigravity)
Your slugs are in docs/parallel/batches/<task id>.txt. Every slug gets its own row: never mark one tool from another's
evidence, and write NOT TESTED / NOT REVIEWED with the reason when you could not check it. Append rows as you go, so
another agent can continue. Rules in docs/VERIFICATION.md apply.

## F = correctness
Append to docs/parallel/reports/<your ai>-<task id>-tools.csv: slug,category,verdict,oracle,note. PASS only when the
output was asserted against an independent answer (hand computation, a standard, node:crypto, a known vector), by a
test you add. Fix wrong results in the engine. Never change an expected value just to pass.

## V = visual review
Screenshots: backups/ui-evidence/<variant>/ (file names and build in docs/report/results/ui-<variant>.jsonl, field
shots). Look at the initial and result images of desktop-en-light and phone-kh-light for every slug, plus desktop-kh-dark
when one of those has a problem. Append to docs/report/visual/<your ai>-<task id>.csv with the header of
docs/report/visual/claude.csv, only for images you actually opened; note the build recorded with the screenshot. Fix a
real defect only inside that tool family's own files; list shared-file problems in your report. If you cannot open
images, finish with `RESULT: blocked cannot view images`.

## Both
Targeted tests only: `bash ../../scripts/with-lock.sh test -- npx vitest run <paths> --maxWorkers=2` from
learning-mode/frontend. No Docker, no build, no git commands that change anything. Finish with a short report in
docs/parallel/reports/<task id>.md whose last line is `RESULT: done` or `RESULT: blocked <reason>`.

## Added acceptance checks (2026-12-29)
Besides known-answer correctness, also test per tool where applicable: large input (e.g. 1 MB text, 100k rows) finishes
without freezing and gives the right result; boundary values; running twice gives identical output; no console errors;
API failure shown as an error message; produced files re-opened and compared with an oracle. Record the extra checks in the
oracle column. No screenshots.
