# UI/UX pass for one group of tool families (same brief for Claude, Codex and Antigravity)

You own ONE task from docs/TASKS.tsv: the families named in its title. Edit only their files:
`learning-mode/frontend/src/tools/client/<family>/`, `src/workspace/screens/<family>*`, `src/tools/docs/<family>/`, and
their tests (all paths under learning-mode/frontend). When the task title lists folders in brackets, those folders (and their
tests) are yours instead. Shared files (components/, workspace/panels|layouts|shell|lib,
styles/, i18n/messages/, slugs.ts) belong to the coordinator: do not edit them; write what they need in your report.

Do, for every tool screen of your families:
1. Read the code. Fix usability problems: unclear labels, duplicated headings or text, options that should be grouped or
   have better defaults, missing sample, weak error or empty states, hand-made controls that should be the shared
   App* components from components/custom.
2. Design rules (docs/parallel/BRIEF_DESIGN.md): theme tokens only (no hex, no Tailwind palette colours), no text
   under 12px, weights 400/500 (600 titles only), no horizontal overflow at 320px, long code scrolls inside its box.
   Do not change anything that alters the dark theme's appearance on purpose.
3. English and Khmer text for everything you add.
4. Correctness: if you find a wrong result, fix the engine and add a test with an independently known answer. Never
   change an expected value just to pass.

Checks: only targeted tests, through the lock:
`bash scripts/with-lock.sh <label> -- npx --prefix learning-mode/frontend vitest run <paths> --maxWorkers=2` (run from
learning-mode/frontend). No Docker, no full test run, no builds, no git commands that change anything, no new dependencies.
If you cannot run commands, say "tests not run". You cannot verify in a browser: the coordinator does that.

Finish by writing docs/parallel/reports/<task id>.md: what you changed (files), what you found but did not change, what
needs a shared-file change, and test results. Keep it short. Last line: `RESULT: done` or `RESULT: blocked <reason>`.
