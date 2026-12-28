# Master requirements (user, 2026-12-28)

```
FINAL MASTER PROMPT — AUTONOMOUS EXECUTION UNTIL 100% COMPLETION

Continue the entire existing project from its current state.
Complete every outstanding requirement until the entire
project reaches 100% verified completion.

You are responsible for managing the complete execution,
implementation, testing, verification, optimization,
quality assurance and final delivery.

Do not stop after creating plans, completing individual
batches or providing progress reports.

==================================================
1. CONTINUE FROM EXISTING PROGRESS
==================================================

Read all existing project memory, task queues, reports,
verification evidence, screenshots, Git history and
uncommitted changes before continuing.

Current reported baseline:

- Total tools: 6,018
- Correctness passed: 5,599
- Remaining correctness: 419
- Visual review passed: 871
- Visual review failed: 386
- Not visually reviewed: 4,761
- Automated browser failures: 44

Recalculate these figures from the latest actual evidence.

Preserve all valid completed work.
Do not restart previously verified work unnecessarily.
Do not overwrite existing user changes.

Review all previous requirements and unfinished tasks,
including A01–A26, W01–W37 and all subsequent assignments.

Automatically discover and create additional tasks for
anything missing from the existing inventory.

==================================================
2. FULL MULTI-AGENT EXECUTION
==================================================

Use only Claude and Codex multi-agents.

Antigravity must remain disabled.

Preferred workload distribution:

- Claude: 75%
- Codex: 25%

Initial configuration:
- 3 Claude workers
- 1 Codex worker

Higher configuration when resources permit:
- 6 Claude workers
- 2 Codex workers

Dynamically adjust worker counts according to available
CPU, RAM, memory pressure, swap, provider capacity and
actual verified throughput.

Every worker must have equal responsibilities and be
capable of independently performing:

- Frontend implementation
- Backend implementation
- UI/UX enhancement
- Functional correctness
- Screenshot capture
- Visual review
- Translation verification
- Responsive testing
- Bug fixing
- Automated testing
- Regression testing
- Code cleanup
- Final verification

Do not permanently restrict agents to individual roles.

The main coordinator must also perform productive work
whenever coordination does not require its attention.

==================================================
3. AUTOMATIC PROVIDER FALLBACK AND RECOVERY
==================================================

When Codex becomes unavailable, Claude must handle 100%
of available assignments within authorized capacity.

When Claude becomes unavailable, Codex must handle 100%
of available assignments within authorized capacity.

Restore the 75/25 distribution when both providers
become available.

Handle the following automatically where supported:

- Token exhaustion
- Context exhaustion
- Usage limits
- Provider rate limits
- Session interruptions
- Worker failures
- Connection errors
- Unexpected termination
- Application restarts
- Computer restarts

Before releasing an unfinished assignment:

- Preserve existing changes.
- Save the latest checkpoint.
- Record progress and remaining requirements.
- Preserve test and screenshot evidence.
- Verify the previous worker has stopped writing.
- Release task ownership safely.
- Transfer unfinished work to an available worker.

Do not repeatedly restart exhausted providers.

Respect provider usage limits, cooldowns and account
policies.

When I manually switch to another authorized account,
continue from the shared project memory without requiring
me to explain the project again.

When all providers are unavailable, preserve the complete
state and configure automatic recovery through the existing
supervisor where supported.

Never store credentials, tokens or passwords in project
memory or verification reports.

==================================================
4. PARALLEL TASK MANAGEMENT
==================================================

Maintain one centralized task queue with atomic claiming,
worker ownership, heartbeats, checkpoints and recovery.

Run independent workflows simultaneously:

Queue 01 — Remaining implementation
Queue 02 — Correctness verification
Queue 03 — Screenshot capture
Queue 04 — Visual review
Queue 05 — English and Khmer verification
Queue 06 — Responsive layout testing
Queue 07 — Functional browser testing
Queue 08 — Failed tool repair
Queue 09 — Shared component enhancement
Queue 10 — Backend verification
Queue 11 — Performance optimization
Queue 12 — Accessibility review
Queue 13 — Regression testing
Queue 14 — Documentation and cleanup
Queue 15 — Final integration

Split independent verification work into batches of
10–50 tools according to complexity.

Keep family-level ownership when multiple tools share
the same implementation files.

Allow parallel read-only verification without conflicting
source modifications.

Automatically assign new work whenever a worker finishes.

Do not wait for an entire queue to finish before starting
another independent queue.

==================================================
5. COMPLETE GLOBAL UI/UX ENHANCEMENT
==================================================

Review every existing page, tool, category, layout and
shared component.

Preserve the existing approved dark mode.

Enhance light mode according to the previously approved
modern design reference.

Use the following light theme:

Background: #F8FAFC
Header: #FFFFFF
Surface: #FFFFFF
Primary button: #18181B
Primary hover: #27272A
Primary foreground: #FFFFFF
Primary text: #101828
Secondary text: #475569
Muted text: #64748B
Accent: #2457D6
Border: #E2E8F0
Hover: #F1F5F9
Selected: #EFF6FF
Focus ring: #2563EB

Category colors:

Developer Tools: #2563EB / #EFF6FF
Documents: #DC2626 / #FEF2F2
Images & Design: #7C3AED / #F5F3FF
Audio & Video: #DB2777 / #FDF2F8
Calculators: #D97706 / #FFF7ED
Files & Data: #0D9488 / #F0FDFA

Semantic colors:

Success: #15803D
Error: #DC2626
Warning: #B45309
Information: #2563EB
Processing: #7C3AED
Network: #0E7490
Pending: #64748B

Use centralized theme tokens and accessible color
combinations throughout the application.

Maintain the modern native iOS-inspired appearance,
clean neutral surfaces, meaningful colored icons and
professional developer workspaces.

==================================================
6. COMPONENT DIMENSIONS AND CONSISTENCY
==================================================

Standardize all existing components.

Recommended defaults:

- Main header: 64px
- Tool header: 48–56px
- Small button: 32px
- Standard button: 40px
- Large button: 48px
- Input height: 40–44px
- Small icon: 16px
- Standard icon: 18–20px
- Category icon: 24px
- Icon container: 40–44px
- Button radius: 10px
- Input radius: 10px
- Card radius: 14–16px
- Modal radius: 16–20px
- Border width: 1px
- Card padding: 16–20px
- Component gap: 8–16px
- Section spacing: 32–40px
- Mobile touch targets: minimum 44px

Use appropriate compact variants for dense workspaces.

Standardize:

- Font family
- Font sizes
- Font weights
- Font colors
- Line heights
- Text alignment
- Icon sizes
- Borders
- Shadows
- Padding
- Margins
- Component heights
- Interaction states
- Loading states
- Disabled states
- Hover and focus behavior

Avoid excessive bold fonts, unnecessary containers,
oversized components, inconsistent spacing and visual clutter.

==================================================
7. REVIEW EVERY EXISTING COMPONENT
==================================================

Review and enhance all:

- Homepages
- Navigation bars
- Headers and footers
- Sidebars
- Search components
- Category cards
- Tool cards
- Tool headers
- Input and output panels
- Buttons and icon buttons
- Inputs and textareas
- Code editors
- File upload areas
- Drag-and-drop components
- Selects and dropdowns
- Checkboxes and switches
- Radio buttons
- Sliders
- Tabs and segmented controls
- Tables and pagination
- Dialogs and confirmation modals
- Drawers and sheets
- Popovers and tooltips
- Notifications and alerts
- Loading indicators
- Progress bars
- Skeletons
- Empty states
- Error states
- Validation messages
- Success messages
- Charts and monitoring
- Logs and activity history
- Authentication pages
- User management
- Account settings
- Administration pages
- API documentation
- Advertisement containers
- Remaining custom components

Use existing reusable components and project conventions.

Remove unnecessary duplication after verifying compatibility.

Ensure every component is clean, modern, responsive,
consistent and easy to use.

==================================================
8. COMPLETE TOOL-BY-TOOL FUNCTIONAL VERIFICATION
==================================================

Verify every discovered tool individually.

For each tool, where applicable:

- Open the actual page.
- Verify initial loading.
- Verify default values.
- Test sample data.
- Test valid input.
- Test invalid input.
- Test empty input.
- Test boundary conditions.
- Test Unicode and Khmer input.
- Test Run or Execute.
- Compare actual output with independently derived
  expected output.
- Verify copy and paste.
- Verify clear and reset.
- Verify upload and download.
- Verify import and export.
- Verify configuration options.
- Verify error handling.
- Verify keyboard interaction.
- Verify loading and completion states.
- Verify repeated execution.
- Verify navigation and refresh behavior.
- Verify that unrelated tool state does not leak.

Use real representative sample files for document,
image, audio, video, archive and file conversion tools.

Use isolated test fixtures for server-dependent operations.

Do not approve a tool simply because the page opens or
a button produces some output.

Verify the actual correctness of the result.

==================================================
9. COMPLETE VISUAL AND RESPONSIVE VERIFICATION
==================================================

Review every tool in:

- Light mode
- Dark mode
- English
- Khmer
- Desktop
- Tablet
- Mobile

Capture initial and completed result states.

Test representative viewport widths:

320px
375px
390px
430px
768px
1024px
1280px
1440px
1920px
2560px

Verify:

- No unintended horizontal overflow.
- No clipped content.
- No overlapping components.
- No broken layouts.
- No inaccessible buttons.
- No unreadable text.
- No incorrect alignment.
- No unnecessary empty space.
- No inconsistent panel heights.
- No broken Khmer rendering.
- No inappropriate text truncation.
- No missing icons.
- No theme inconsistencies.
- No unintended dark mode changes.

Use automated layout checks and actual screenshot reviews.

Review screenshots in efficient batches and contact sheets
where appropriate.

Maintain evidence for each individual tool and variant.

Screenshot capture alone does not count as visual approval.

==================================================
10. COMPLETE ENGLISH AND KHMER LOCALIZATION
==================================================

Review every user-facing string.

Include:

- Titles
- Descriptions
- Buttons
- Labels
- Placeholders
- Options
- Tooltips
- Validation messages
- Errors
- Dialogs
- Help text
- Documentation
- Report headings
- Dashboard labels
- Empty states
- Notifications
- Backend-generated messages

Remove untranslated user-facing text from Khmer mode.

Preserve technical identifiers, code, commands, protocol
names, standard abbreviations and intentional examples
where translation would change their meaning.

Ensure Khmer text is natural, readable and correctly
rendered without clipping.

Verify database-backed translations and migrations.

==================================================
11. RESOLVE ALL CURRENT KNOWN ISSUES
==================================================

Prioritize and resolve:

- GitLab webhook token exposure in generated cURL output.
- Remaining correctness failures.
- Existing visual review failures.
- Automated browser failures.
- English messages appearing in Khmer screens.
- Unverified short-URL fixtures.
- Migration V90 verification.
- Frontend timeout regression.
- Outstanding dashboard features.
- Incomplete form label translations.
- Remaining file-based verification.
- Uncommitted verified changes.

Recalculate the actual outstanding issue inventory.

Fix shared root causes first.

After every fix:

- Rebuild affected components.
- Recapture affected screenshots.
- Rerun relevant tests.
- Review corrected results.
- Preserve previous failure history.
- Record new verification evidence.

Do not simply change reports from FAIL to PASS.

==================================================
12. BACKEND AND DATABASE VERIFICATION
==================================================

Review the backend changes relevant to all existing tasks.

Verify:

- API integration.
- Existing API contracts.
- Request and response handling.
- Validation and exception handling.
- Pagination and filtering.
- Authentication and authorization.
- Database migrations.
- H2 test suite.
- PostgreSQL test suite.
- Redis availability and fallback behavior.
- Existing proxy configuration.
- Resource handling.
- Performance improvements.
- Regression behavior.
- Frontend and backend integration.

Verify database migrations against both clean installations
and representative upgraded test databases.

Use isolated development and test environments.

Preserve production data and existing business behavior.

==================================================
13. PERFORMANCE AND RESOURCE OPTIMIZATION
==================================================

Optimize the application and verification workflow.

- Reuse running development servers.
- Reuse browser instances.
- Prevent duplicate builds.
- Coordinate heavy operations through the existing lock.
- Parallelize independent lightweight checks.
- Avoid unnecessary screenshot regeneration.
- Cache valid unchanged verification results.
- Invalidate evidence when relevant code changes.
- Reduce unnecessary API requests.
- Remove unnecessary re-renders.
- Optimize expensive components.
- Review slow pages and queries.
- Avoid memory leaks and excessive resource consumption.

Measure performance before and after significant changes.

Optimize for fully verified tools per hour.

Do not overload the computer by starting excessive workers.

==================================================
14. CONTINUOUS AUTOMATIC TESTING
==================================================

Run all applicable checks:

- Frontend unit tests
- Backend unit tests
- Integration tests
- Type checking
- Linting
- Functional browser tests
- Visual regression tests
- Responsive tests
- Accessibility checks
- Translation checks
- Database migration tests
- H2 tests
- PostgreSQL tests
- Production builds

Investigate flaky tests and timeouts.

Do not hide failures by deleting tests, weakening assertions,
increasing timeouts unnecessarily or disabling checks.

Investigate skipped tests and determine their actual
applicability.

Rerun affected verification whenever shared changes
invalidate previous results.

==================================================
15. LIVE MONITORING DASHBOARD
==================================================

Complete the existing monitoring dashboard at:

http://127.0.0.1:3999

Display actual live information:

- Total discovered tools.
- Total implemented.
- Correctness passed.
- Correctness failed.
- Screenshots captured.
- Visually reviewed.
- Visual passed.
- Visual failed.
- English verified.
- Khmer verified.
- Desktop verified.
- Tablet verified.
- Mobile verified.
- Fully verified.
- Remaining tools.
- Blocked tools.
- Active Claude workers.
- Active Codex workers.
- Current worker assignments.
- Provider workload distribution.
- Worker availability.
- Failed and reassigned tasks.
- CPU utilization.
- RAM and swap usage.
- Current throughput.
- Estimated remaining time.
- Last successful checkpoint.
- Latest verified Git commit.

Provide filtering, searching, failure details, expected
versus actual results, screenshot evidence, retry controls,
pause/resume and report export where supported.

Use the same underlying verification evidence for the
dashboard and Excel report.

Do not fabricate progress, worker activity or completion.

==================================================
16. STRICT COMPLETION TRACKING
==================================================

Maintain individual verification records for every tool.

A tool can only be marked FULLY COMPLETED when all its
applicable requirements have passed:

- Implementation
- Functional correctness
- Initial UI
- Result UI
- Light mode
- Dark mode
- English
- Khmer
- Desktop
- Tablet
- Mobile
- Applicable actions
- Error handling
- Accessibility
- Regression verification

Use statuses:

PENDING
ASSIGNED
IN_PROGRESS
IMPLEMENTED
TESTING
VISUAL_REVIEW
FIX_REQUIRED
RETESTING
BLOCKED
FULLY_COMPLETED

Record non-applicable checks with explicit justification.

Calculate overall completion using:

Fully completed unique tools / Total discovered unique tools × 100

Do not average independent verification percentages.

Do not double-count tools.

Do not count screenshot capture, implementation or
automated test execution alone as full completion.

Do not remove failing tools from the inventory to increase
the completion percentage.

==================================================
17. CONTINUOUS CHECKPOINTS AND PROJECT MEMORY
==================================================

Maintain persistent shared project memory.

Record:

- All original requirements.
- Approved design decisions.
- Current project inventory.
- Active assignments.
- Completed tasks.
- Failed tasks.
- Remaining tasks.
- Modified files.
- Git branch and commit.
- Verification evidence.
- Known issues.
- Worker availability.
- Next executable assignments.

Save checkpoints after meaningful changes and completed
batches.

Ensure another authorized session can resume without
repeating completed work.

Commit verified changes incrementally.

Do not include credentials, temporary files, unnecessary
generated artifacts or sensitive data in commits.

==================================================
18. FINAL CLEANUP AND DELIVERY
==================================================

After completing all implementation and verification:

- Review all modified files.
- Remove obsolete and unused code.
- Remove unnecessary duplicate components.
- Remove temporary debugging code.
- Remove unused imports and outdated styles.
- Verify no existing functionality was accidentally removed.
- Run complete frontend and backend test suites.
- Run final production builds.
- Run final regression verification.
- Confirm the final reports match the verified build.
- Update the full Excel verification report.
- Update project documentation and shared memory.
- Commit all verified project changes.
- Push to the authorized development branch.
- Confirm the remote commit matches the final local commit.

Do not deploy to production without separate authorization.

==================================================
19. MANDATORY 100% COMPLETION CONDITIONS
==================================================

The project is complete only when:

[ ] Every discovered tool is inventoried.
[ ] Every required implementation is completed.
[ ] Every tool passes applicable correctness checks.
[ ] Every tool has required visual verification.
[ ] Every required screenshot has been reviewed.
[ ] Every applicable action has been tested.
[ ] All required English localization passes.
[ ] All required Khmer localization passes.
[ ] All required responsive checks pass.
[ ] Approved dark mode is preserved.
[ ] Modern light mode is completed.
[ ] All shared components are standardized.
[ ] All known visual failures are resolved.
[ ] All known functional failures are resolved.
[ ] All required backend tests pass.
[ ] All required frontend tests pass.
[ ] All production builds pass.
[ ] All migrations are verified.
[ ] All required regression checks pass.
[ ] Monitoring dashboard is completed.
[ ] Final verification reports are accurate.
[ ] No unresolved required tasks remain.
[ ] No unverified tools remain.
[ ] No unexplained skipped checks remain.
[ ] All verified changes are committed.
[ ] All authorized changes are pushed.
[ ] Overall verified completion is 100%.

==================================================
20. FINAL EXECUTION INSTRUCTIONS
==================================================

START EXECUTING IMMEDIATELY.

Do not respond with another implementation plan.

Do not stop after completing one task.
Do not stop after completing one category.
Do not stop after completing one batch.
Do not stop after completing one queue.
Do not stop after creating screenshots.
Do not stop after implementing changes.
Do not stop after running tests.
Do not stop after providing progress reports.
Do not stop because one provider becomes unavailable.
Do not wait for routine confirmation.

Automatically continue:

DISCOVER
→ ASSIGN
→ IMPLEMENT
→ TEST
→ CAPTURE
→ REVIEW
→ FIX
→ REBUILD
→ RETEST
→ VERIFY
→ SAVE
→ CLAIM NEXT TASK

Repeat until every completion condition has passed.

If an individual task is blocked, record the exact reason
and continue all other available work.

If no authorized execution path remains, save a complete
checkpoint and report the specific blocker honestly.

Never declare 100% completion without actual evidence.

Provide periodic concise progress updates while continuing
execution.

Only provide the FINAL COMPLETION REPORT after every
required condition has been verified.

The objective is 100% actual project completion.

CONTINUE AUTONOMOUSLY UNTIL FULLY COMPLETED.
```

## Later instructions (newest wins)
- Persistent cross-session memory and account handoff: any new authorized session continues from the repository with no
  re-explanation; checkpoint every 5 minutes and after each task, batch, build, commit; never store credentials, tokens,
  cookies or customer data. Keep the current summary short; read history only when needed.
