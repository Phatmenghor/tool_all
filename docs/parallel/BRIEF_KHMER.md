# T = Khmer completion for one tool family (no screenshots, no browser)
Task note names the family folder under learning-mode/frontend/src/tools/client/<family>. You own only that folder (+ its
__tests__, src/tools/docs/<family>). Other workers edit other families: stay inside yours, re-read a file right before
editing it, never touch scripts/ or docs/DECISIONS.md. Do not commit or push. No screenshots, no browser.

1. Audit: write a throw-away vitest (delete it afterwards) that, for every tool in the family, runs the first sample with
   `document.documentElement.lang = "km"` (see how cron/color/docker kh tests set the locale) and lists output text that is
   still English: report/table headings, labels, status and verdict words, warnings, explanations, option names in results,
   validation messages. Technical identifiers, commands, code, algorithm names, keys, hex and user data stay as they are;
   comments inside generated install/config files may stay English.
2. Fix by root cause: a locale-aware helper or a dictionary applied once per family (pattern: cron/core/c-log.ts,
   color/core/kh.ts, docker/core/kh-lines.ts, crypto/core/kh-prose.ts), not per-tool patches where avoidable.
   Khmer must be correct Khmer. English output must stay byte-identical.
3. Keep tests: for each fix add an assertion that km output has Khmer and no English heading, and English is unchanged.
   Run vitest only through: bash scripts/with-lock.sh test -- npx vitest run <paths> (from learning-mode/frontend).
4. Report: docs/parallel/reports/<task id>.md (fixed, still English and why, tests run) ending `RESULT: done` or
   `RESULT: blocked <reason>`; then `bash scripts/task.sh done <id> "<note>"`.
