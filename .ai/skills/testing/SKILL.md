---
name: testing
description: Choose and run checks, review the diff independently, run defensive security and performance checks, and record honest results.
---

## Purpose
Prove the change works against independent expected answers, and review it.

## When to use
After any change, before "done", and for independent review of another worker's task.

## Required context
`standards/testing.md`, `standards/development.md` (Security), `standards/rules.md`, `docs/TESTING.md`.

## Process
1. Pick the level (targeted, module, regression, full) per `standards/testing.md`. Changed files: `npx vitest run <paths>`; Linux container: `bash scripts/test-frontend.sh <paths>`.
2. Full: `npm run typecheck && npm run lint && npm run format:check && npm run i18n:check && npm test && npm run build` through `bash scripts/with-lock.sh`, alone.
3. Java: not on Windows. On the Mac: `bash scripts/verify-mac.sh`.
4. Assert actual output against an independent oracle, not HTTP 200; cover edge cases, en and km, actions, failure display.
5. Independent review (never review your own work and call it independent; do not edit the file under review): correctness, reuse (no duplicate component, endpoint, utility, translation), both languages and themes, accessibility, dead code and unrelated changes (`git diff --stat`, `bash scripts/check-no-binaries.sh`). Findings with file and line, marked fixed, accepted or open.
6. Defensive security checks per `standards/development.md` (authorization, secrets, input validation, dependencies, logging, public-repo hygiene); no exploit code, no scanning of systems the owner does not control.
7. Performance: measure before and after, with command and input size, one measurement at a time through `with-lock.sh`; never trade correctness or accessibility for speed.
8. Browser and visual checks only where the owner allows; otherwise 'deferred to owner'.

## Verification
Record: `bash scripts/checkpoint.sh verified <name> "<result>"` or task `--evidence`. Statuses PASS, FAIL, NOT TESTED; evidence names the code it ran on.

## Completion
Hand over exact commands, results, findings by severity and what was NOT TESTED. Never report an unexecuted or partly tested item as passed.
