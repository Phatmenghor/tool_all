# Test management in the Admin Tools listing (user, 2026-12-29)

Full requirement: docs/parallel/REQ_TEST_MANAGEMENT.md. Extend the EXISTING admin tools page
(frontend/src/features/categories/tooladmin, components/tables/tools-table.tsx) and backend; no new page.
Rules: no browsers or screenshots; no new dependencies or new dependency versions; follow existing conventions;
EN and Khmer strings; light and dark; admin only (/api/v1/admin/**), nothing public. Edit only your own files.
Heavy commands only via `bash scripts/with-lock.sh <label> -- <cmd>`. No git commit/push (the lead commits).

## Ownership
- TM1 backend: learning-mode/backend (migration V93+, package features/testing, tests).
- TM2 frontend: learning-mode/frontend/src (tooladmin feature, table, modal, i18n, tests). Not tools/client.
- TM3 evidence: scripts/report/export-test-evidence.mjs, scripts/report/run-tool-tests.mjs and their tests only.

## API contract (ApiResponse wrapper, /api/v1/admin/tool-testing). TM1 implements; a needed change goes to the lead.
Status enum: NOT_TESTED IN_PROGRESS PASSED FAILED PARTIAL BLOCKED RETEST_REQUIRED NOT_APPLICABLE.
Overall enum: FULLY_VERIFIED MANUAL_PENDING FAILED PARTIAL PENDING RETEST_REQUIRED BLOCKED (computed, never set by client).
- POST /all {pageNo,pageSize,sortBy,sortDirection,search,categorySlug,subcategorySlug,toolStatus,strategy,
  automatedStatus,manualStatus,overallStatus,retestRequired,testedBy,testedFrom,testedTo,issueType,severity,
  hasRemarks,hasUnresolved,quickFilter} -> PaginationResponse of rows
  {toolId,slug,name,categoryName,subcategoryName,groupName,strategy,toolStatus,createdAt,automatedStatus,
   manualStatus,overallStatus,retestRequired,retestReason,lastTestedAt,testedBy,issueType,severity,remarks,priority,version}
  quickFilter: ALL NEED_MY_REVIEW PASSED FAILED PARTIAL NEVER_TESTED RETEST_REQUIRED BLOCKED FULLY_VERIFIED
  AUTO_PASSED_MANUAL_PENDING AUTO_PASSED_MANUAL_FAILED
- POST /stats (same filter body) -> {total,automatedPassed,automatedFailed,manualPassed,manualFailed,manualPending,
  inProgress,retestRequired,blocked,fullyVerified,remaining,automatedPercent,manualPercent,overallPercent}
  computed over the whole matching set.
- GET /{toolId} -> row + {toolVersion,gitCommit,checklist:{key:status},applicable:[keys],draft,expected,actual,
  suggestions,hasAttachment,automatedEvidence:{status,source,note,testedAt,gitCommit}}
- GET /{toolId}/history -> [{at,source:MANUAL|AUTOMATED|SYSTEM,previousStatus,newStatus,checklist,remarks,expected,
  actual,issueType,severity,testedBy,toolVersion,gitCommit,retestReason}]
- PUT /{toolId}/manual {version,status,draft,checklist,issueType,severity,expected,actual,remarks,suggestions,
  retestRequired,confirmedPersonally} -> row. 409 on stale version. FAILED/BLOCKED/NOT_APPLICABLE need remarks (>=5
  chars). PASSED needs confirmedPersonally=true and no applicable item NOT_TESTED/FAILED/PARTIAL. testedBy/time/tool
  version come from the server.
- POST /{toolId}/attachment (multipart, optional, png/jpeg/webp <= 2 MB), GET /{toolId}/attachment
- POST /bulk {toolIds:[..<=500],action:ASSIGN_REVIEW|RETEST|RUN_AUTOMATED|SET_PRIORITY,reason,priority}
  -> {processed,skipped}. There is no bulk approve.
- POST /import -> reads test-evidence.json written by TM3 (idempotent) -> {imported,unchanged,unknownSlugs,retestFlagged}
- POST /export (filter body + optional toolIds) -> UTF-8 CSV with every column (formula-injection safe) + statistics.
  Excel: TM2 builds it client-side only if an xlsx library is already a dependency, else TM1 uses an existing one.
Priority enum: LOW MEDIUM HIGH CRITICAL (severity too). Issue types: FUNCTIONALITY INCORRECT_OUTPUT UI_UX TRANSLATION
RESPONSIVE PERFORMANCE VALIDATION SECURITY OTHER.
Checklist keys: fn.load fn.defaults fn.valid fn.invalid fn.empty fn.output fn.sample fn.copy fn.paste fn.clear fn.reset
fn.upload fn.download fn.import fn.export fn.errors ui.appearance ui.fonts ui.readability ui.colors ui.icons ui.buttons
ui.borders ui.spacing ui.panels ui.responsive ui.overflow theme.light theme.dark lang.en lang.km device.desktop
device.laptop device.tablet device.mobile perf.load perf.process perf.large perf.repeat
Item values: NOT_TESTED PASSED FAILED PARTIAL NOT_APPLICABLE. Applicability is derived from the tool's metadata
(no upload/download/import/export for tools without them).

## Rules
Manual writes never touch automated evidence and the reverse. History is append-only. Overall: any failed side or
item -> FAILED; BLOCKED -> BLOCKED; retest -> RETEST_REQUIRED (an unresolved failure stays FAILED); both PASSED ->
FULLY_VERIFIED; automated PASSED + manual NOT_TESTED -> MANUAL_PENDING; partial -> PARTIAL; else PENDING.
New tools are NOT_TESTED. Automated evidence never creates manual approval.

## Evidence file (TM3 writes, TM1 reads): docs/report/control/test-evidence.json
{generatedAt,gitCommit,tools:[{slug,status,source,note,testedAt,gitCommit,fingerprints:{logic,ui,khmer}}]}
A changed fingerprint versus the one stored with a passed result flags retest with a reason naming which changed.
RUN_AUTOMATED appends {slug} lines to docs/report/control/test-queue.jsonl (path via the same mechanism
features/verification/VerificationFiles uses); run-tool-tests.mjs consumes it with non-browser tests and rewrites the
evidence file. The backend never runs tests itself.
