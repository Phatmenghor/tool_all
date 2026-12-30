# TM1: tool test management backend

Migration `V93__tool_test_management.sql` (additive): `tool_test_states`, `tool_test_history` (append-only),
`tool_test_attachments`. Existing tools are seeded NOT_TESTED; new tools get a row on the next listing call.
Code: `learning-mode/backend/src/main/java/com/shadowtools/features/testing/`, four enums, two methods in
`VerificationFiles`.

## Endpoints (`/api/v1/admin/tool-testing`, admin only)
POST `/all`, POST `/stats`, GET `/{toolId}`, GET `/{toolId}/history`, PUT `/{toolId}/manual` (409 on stale
version), POST and GET `/{toolId}/attachment` (part `file`), POST `/bulk`, POST `/import`, POST `/export` (CSV).

## Behaviour beyond or different from the brief
- Export is one CSV table with NO statistics block (matches TM2). Requirement 15 asks for completion statistics
  in exports, so that is still open (TM2 could add them from `/stats`, e.g. as a second Excel sheet).
- `stats.manualPending` = manual NOT_TESTED; `stats.remaining` = quickFilter NEED_MY_REVIEW.
- PUT: issueType/severity null or "" clears; text fields null keeps, "" clears; checklist is merged; keys that do
  not apply to the tool are dropped.
- A manual FAILED stays when the new status is NOT_TESTED, IN_PROGRESS or RETEST_REQUIRED. A draft sets IN_PROGRESS.
- FULLY_VERIFIED needs both sides PASSED; automated NOT_APPLICABLE plus manual PASSED stays PENDING.
- Import: a `ui` fingerprint change flags only a manual pass ("shared UI changed"). logic/khmer changes flag a manual
  pass, or an automated pass that has no later testedAt. Entries older than the stored testedAt are ignored.
- ASSIGN_REVIEW moves NOT_TESTED/RETEST_REQUIRED to IN_PROGRESS. RUN_AUTOMATED appends to
  `control/test-queue.jsonl` (503 without the control folder).

## Verification (2026-12-29, MacBook)
- `bash scripts/test-backend.sh`: 557 tests, 0 failures, 0 errors, 0 skipped (H2). Includes 8 new ones.
- On a throwaway PostgreSQL 16.16: ToolTestingApiTest 6/6, DatabaseUpgradeTest 4/4; ToolTestingApiTest also
  passes with `ddl-auto: validate`.
- Not done: the running Docker backend was not rebuilt, so V93 is not applied there; the real evidence file was
  not imported (only checked for shape). Nothing committed.

## W43 audit fixes (2026-12-29)
All five findings held on reading the code; each is fixed with a regression test in ToolTestingApiTest.
1. Automated FAILED/BLOCKED/PARTIAL improves only with a later dated run; equal, older and undated entries are ignored.
2. Retest reasons are stored separately (admin, manual-stale, automated-stale). A manual result clears the first two;
   only a later automated run clears the third. Bulk RETEST keeps its reason when fingerprints drift.
3. A manual failure (status, or a failed checklist item) is replaced only by PASSED.
4. Automated history is dated at the test time (`occurred_at`), with tool version and commit; `recorded_at` keeps the
   import time. System entries carry the triggering version and commit.
5. Automated RETEST_REQUIRED now sets the retest flag and reason. NEED_MY_REVIEW, `remaining` and `manualPercent`
   leave out rows where only the automated side is stale.

V93 was edited in place (the running backend image predates it). A database that already applied the earlier V93
would fail Flyway validation.
For the UI: choosing PARTIAL, BLOCKED or NOT_APPLICABLE on a failed tool returns manualStatus FAILED, and a pass can
still show RETEST_REQUIRED until the automated tests are rerun.
This supersedes the counts above: `bash scripts/test-backend.sh` 565 tests, 0 failures, 0 errors, 0 skipped (H2);
`ToolTesting*Test` 13/13 on PostgreSQL 16 with `ddl-auto: validate`.
