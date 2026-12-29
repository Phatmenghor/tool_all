ADD MANUAL AND AUTOMATED TEST MANAGEMENT DIRECTLY INTO
THE EXISTING ADMIN TOOLS LISTING TABLE.

I want to personally test every tool and manually update
its testing status from the existing tool management page.

Do not create another separate management page.

Follow the existing project architecture, UI components,
API conventions, database conventions, authentication,
authorization and design system.

==================================================
1. EXISTING ADMIN TOOLS LISTING
==================================================

Enhance the existing Admin Tools listing table.

Preserve all existing columns, filters, pagination,
search, sorting, editing and management functionality.

Add the following columns:

- Automated Test Status
- Manual Test Status
- Overall Verification Status
- Retest Required
- Last Tested
- Tested By
- Testing Actions

Keep the listing clean, compact, responsive and easy
to manage across thousands of tools.

Allow administrators to customize column visibility.

Use consistent status badges, icons and tooltips.

==================================================
2. TESTING STATUS
==================================================

Support the following statuses:

- NOT_TESTED
- IN_PROGRESS
- PASSED
- FAILED
- PARTIAL
- BLOCKED
- RETEST_REQUIRED
- NOT_APPLICABLE

Maintain separate records for:

- Automated testing.
- Manual testing.
- Overall verification.

Manual updates must never overwrite automated evidence.

Automated testing must never overwrite manual reviews.

==================================================
3. MANUAL TESTING ACTIONS
==================================================

Add actions directly to each tool row:

- Open Tool
- Open Tool in New Tab
- Update Test Status
- Mark as Passed
- Mark as Failed
- Mark as Partial
- Mark for Retest
- View Test Details
- View Testing History
- Run Automated Test
- Edit Tool

Allow quick status updates directly from the listing
without unnecessary navigation.

Allow the administrator to open the actual tool, test
it personally and return to the same listing position.

Preserve the current filters, pagination and scroll
position after updating a tool.

==================================================
4. MANUAL TESTING UPDATE MODAL
==================================================

When clicking Update Test Status, display a clean modal
or side drawer using existing shared components.

Display:

- Tool ID
- Tool name
- Category
- Tool URL
- Current automated status
- Current manual status
- Previous testing remarks
- Last tested date
- Current tool version

Allow individual manual verification of:

FUNCTIONALITY
- Page loading.
- Default values.
- Valid input.
- Invalid input.
- Empty input.
- Output correctness.
- Sample data.
- Copy.
- Paste.
- Clear.
- Reset.
- Upload.
- Download.
- Import.
- Export.
- Error handling.

UI/UX
- Overall appearance.
- Font sizes and weights.
- Text readability.
- Colors.
- Icons.
- Buttons.
- Borders.
- Spacing and alignment.
- Input and output panels.
- Responsive layout.
- Overflow and clipping.

THEMES
- Light mode.
- Dark mode.

LANGUAGES
- English.
- Khmer.

DEVICES
- Desktop.
- Laptop.
- Tablet.
- Mobile.

PERFORMANCE
- Loading speed.
- Processing speed.
- Large input handling.
- Repeated execution.

Each applicable checklist item must support:

- Not Tested
- Passed
- Failed
- Partial
- Not Applicable

Automatically determine applicable checklist items
according to the tool's functionality where possible.

Do not require upload or download verification for tools
that do not support those features.

==================================================
5. MANUAL UPDATE FORM
==================================================

Include:

- Manual testing status.
- Testing checklist.
- Issue type.
- Issue severity.
- Expected result.
- Actual result.
- Remarks.
- Improvement suggestions.
- Optional screenshot attachment.
- Retest required.
- Tested by.
- Tested date and time.

Issue severity:

- Low
- Medium
- High
- Critical

Issue type:

- Functionality
- Incorrect Output
- UI/UX
- Translation
- Responsive
- Performance
- Validation
- Security
- Other

Automatically record authenticated administrator,
testing timestamp and current tool version.

Require a meaningful reason when marking a tool as
Failed, Blocked or Not Applicable.

Screenshot attachments must remain optional.
Do not automatically capture screenshots.

==================================================
6. FAST MANUAL TESTING WORKFLOW
==================================================

Provide the following buttons:

- Mark All Applicable as Passed
- Mark as Failed
- Save Draft
- Save
- Save & Next
- Previous Tool
- Next Tool
- Open Tool
- Cancel

Support keyboard shortcuts where appropriate.

Save & Next must automatically save the current review
and load the next eligible tool according to the current
filters and sorting.

Allow me to quickly review thousands of tools without
repeatedly opening and closing the same screens.

Mark All Applicable as Passed must require an explicit
administrator action confirming personal verification.

Do not automatically mark unreviewed tools as passed.

==================================================
7. FILTERS AND SEARCH
==================================================

Enhance the existing listing filters:

- Tool name.
- Tool slug.
- Category.
- Subcategory.
- Automated status.
- Manual status.
- Overall status.
- Retest required.
- Tested by.
- Testing date range.
- Issue type.
- Issue severity.
- Has remarks.
- Has unresolved issues.
- Recently updated.
- Never tested.
- Automated passed but manual pending.
- Automated passed but manual failed.
- Fully verified.

Allow combined filters and server-side pagination.

Provide quick filters:

- All Tools
- Need My Review
- Passed
- Failed
- Partial
- Never Tested
- Retest Required
- Blocked
- Fully Verified

==================================================
8. SUMMARY AND PROGRESS MONITORING
==================================================

Add compact clickable summary counters above the
existing Tools listing table.

Display:

- Total Tools
- Automated Passed
- Automated Failed
- Manual Passed
- Manual Failed
- Manual Pending
- In Progress
- Retest Required
- Blocked
- Fully Verified
- Remaining Tools

Display separate progress indicators:

- Automated testing percentage.
- Manual review percentage.
- Overall verification percentage.

Clicking a counter must automatically filter the table.

Calculate statistics from the complete matching dataset,
not only the current pagination page.

==================================================
9. OVERALL STATUS RULES
==================================================

Automatically calculate overall verification status.

- Automated Passed + Manual Passed = Fully Verified.
- Automated Passed + Manual Not Tested = Manual Pending.
- Automated Failed + Manual Passed = Failed.
- Automated Passed + Manual Failed = Failed.
- Any applicable failed check = Failed.
- Incomplete applicable checks = Partial or Pending.
- Relevant implementation changed = Retest Required.
- Unresolved blocking dependency = Blocked.

Preserve unresolved failures until corrected and retested.

Never hide a manual failure because an automated test
later passes.

Do not provide an unrestricted overall-status override
that can falsely mark incomplete tools as verified.

==================================================
10. SMART RETEST MANAGEMENT
==================================================

Do not reset all testing statuses after every deployment,
rebuild or Git commit.

Preserve valid automated and manual results when the
relevant implementation has not changed.

Detect changes using relevant source, shared component,
engine, translation and configuration fingerprints.

Examples:

- Logic changes require functional retesting.
- UI changes require affected visual retesting.
- Khmer changes require Khmer retesting.
- Shared component changes require affected tool retesting.
- Documentation-only changes should not invalidate
  unrelated functional results.

Allow administrators to manually select Retest Required
and provide a reason.

Display why retesting is required.

Keep previous successful results in testing history.

==================================================
11. TESTING HISTORY AND AUDIT LOG
==================================================

Maintain permanent testing history for every tool.

Record:

- Previous status.
- New status.
- Checklist results.
- Remarks.
- Expected result.
- Actual result.
- Issue type and severity.
- Tested by.
- Tested date.
- Tool version.
- Relevant Git commit.
- Retest reason.
- Automated or manual source.

Display historical records in a timeline or table
inside the existing testing details modal.

Prevent silent overwriting of previous testing history.

Handle concurrent updates safely and prevent one
administrator from accidentally overwriting another
administrator's review.

==================================================
12. BULK ACTIONS
==================================================

Allow administrators to select multiple tools.

Provide:

- Assign for Manual Review.
- Mark Retest Required.
- Run Automated Tests.
- Retest Failed Tools.
- Test Never-Tested Tools.
- Export Selected Results.
- Update Issue Priority.

Do not automatically bulk-approve tools without actual
manual verification evidence.

Display selected count and operation progress.

==================================================
13. DATABASE AND BACKEND
==================================================

Persist all testing information in the database.

Follow existing database migration conventions.

Reuse existing verification records and infrastructure
where appropriate.

Provide backend functionality for:

- Listing testing results.
- Filtering and pagination.
- Creating manual reviews.
- Updating manual reviews through versioned records.
- Recording automated results.
- Retrieving testing history.
- Retrieving testing statistics.
- Managing retest requirements.
- Managing unresolved issues.
- Exporting verification results.

Follow existing endpoint and CRUD conventions.

Ensure efficient queries and indexes for all 6,018 tools
and future expansion.

Automatically initialize newly created tools with
Not Tested status.

Do not lose existing testing results during migration.

==================================================
14. IMPORT EXISTING AUTOMATED RESULTS
==================================================

Import and reconcile all valid existing testing evidence
from project verification reports.

Map results using stable tool identifiers and slugs.

Prevent duplicate imports.

Resolve conflicting PASS, FAIL and PARTIAL records
using actual evidence and applicable versions.

Preserve historical results separately.

Do not automatically convert automated results into
manual approval.

All tools without confirmed manual reviews must remain
Manual Not Tested.

==================================================
15. EXPORT REPORTS
==================================================

Support Excel and CSV export directly from the existing
Tools listing.

Include:

- Tool information.
- Category.
- Automated status.
- Manual status.
- Overall status.
- Checklist results.
- Failure details.
- Remarks.
- Tested by.
- Last tested.
- Retest required.
- Completion statistics.

Support exporting all tools, filtered tools and
selected tools.

Ensure dashboard, listing and exported reports use
the same source of truth.

==================================================
16. ADMIN SECURITY AND UI
==================================================

Testing management must be available only to authorized
administrators.

Never display internal testing information on public
tool listings or public tool pages.

Follow existing authentication and role conventions.

Support:

- English and Khmer.
- Existing light and dark themes.
- Desktop, tablet and mobile.
- Existing shared components.
- Existing notification and confirmation patterns.
- Loading, empty and error states.

Prevent sensitive data from being stored in testing
remarks, attachments and automated evidence.

==================================================
17. CONTINUE EXISTING DEVELOPMENT
==================================================

Implement this as an additional requirement alongside
all existing engineering work.

Use available Claude and Codex multi-agents to complete
independent tasks concurrently.

Do not automatically run browser testing.
Do not capture screenshots.
Do not perform AI visual reviews.

I will personally test the website and update manual
testing statuses through the Admin Tools listing.

Continue automated non-browser engineering verification.

Manual review pending must not prevent completion of
the automated engineering scope.

Keep the following independent:

- Engineering completion.
- My manual review completion.
- Overall final verification.

Run backend tests, frontend unit tests, integration
tests, TypeScript checks, ESLint and production builds.

Preserve project memory and automatic checkpoints.

Commit and push verified changes to development.

Continue autonomously until implementation and automated
engineering verification are completed.
