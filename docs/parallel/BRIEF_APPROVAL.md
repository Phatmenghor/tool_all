# Approving tools, one at a time

Read docs/parallel/BRIEF_2026-12-28.md first. You own ONE subcategory. Take its tools from
docs/report/status/status.json (public tools), and finish each (approved or blocked) before the next.
Report where you are: `node scripts/report/activity.mjs <your-name> Claude <slug> <review|verify|fix|preview|retest|record|blocked>`,
and `... <your-name> Claude - done` at the end.

Per tool:
1. Output: compare what the tool shows for its sample with an answer you work out yourself (not by running the engine).
2. Input: `bash scripts/with-lock.sh browser -- node scripts/report/probe-acceptance.mjs <slug>` (one slug per call, set
   TOOLS_PLAYWRIGHT_CORE and TOOLS_CHROME). Read backups/ui-evidence/probe/<slug>.json: empty and wrong input must be
   refused or handled with a clear message, Run must be reachable and work by keyboard, no unnamed controls.
3. Screens: `bash scripts/with-lock.sh browser -- node learning-mode/frontend/scripts/verify-all-ui.mjs --variant <v> --concurrency 1 --shots --layout --tool <slug>`
   for desktop-en-light, desktop-kh-dark, tablet-en-light, tablet-kh-dark, phone-en-dark, phone-kh-light.
   LOOK at each backups/ui-evidence/previews/<v>/<slug>-result.jpg. English text in a Khmer screen (other than technical
   terms, names and the user's own data), clipping, overflow or an unreadable theme is a FAIL.
4. Record what you actually did and saw:
   - docs/report/visual/<your-name>.csv: slug,viewport,locale,theme,verdict,screenshot,note,commit,date,reviewer
     (one row per screen; viewport desktop|tablet|phone; reviewer = your name)
   - docs/report/acceptance/<your-name>.csv: slug,check,verdict,evidence,worker,date
     with check exactly "On-screen output correctness", "Input validation" or "Accessibility". evidence says what was
     done and seen; a row without it is ignored.
A check you could not do is not a PASS. Never mark a tool to make the count go up.

Shared PC and shared files: browser runs only through the lock above. Do not edit shared components, i18n files or
scripts; list what needs changing there (with the exact English strings and your Khmer) in your final report. You may
fix engine bugs inside your own tool family, with a test. No commit, build, Docker or whole test suite.
The running app may be rebuilt while you work: if http://localhost:3000 is down, continue with step 1 and code review.
The app shows the build that is running, so a fix you make is not visible until the next rebuild: record that screen FAIL
with "fixed in source, needs rebuild".
