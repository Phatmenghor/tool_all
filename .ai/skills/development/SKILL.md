---
name: development
description: Implement frontend, backend, database, integration, validation, translation, refactoring and configuration changes, reusing existing code.
---

## Purpose
Implement a feature, fix or new tool following the project structure.

## When to use
Any change to source, SQL, configuration or translations.

## Required context
`standards/development.md`, `standards/rules.md`, the research or design notes for the task, `docs/DEVELOPMENT.md`.

## Process
1. Reuse before creating: existing component, endpoint, utility, translation, tool. Never duplicate a tool.
2. New tool: `docs/DEVELOPMENT.md`, "Adding a tool" (Flyway catalog entry, engine in `tools/client/<family>/`, `slugs.ts`, manifest generation, optional screen, docs tab, golden and family tests). Time only through `core/clock.ts` `now()`.
3. Frontend: layers and UI rules in `standards/development.md`; add English and Khmer together.
4. Backend and database: API and Flyway rules in `standards/development.md`; admin endpoints stay admin-only; next free migration number; portable SQL.
5. Validate input on the server; handle every failure; refactor only what the task needs.
6. Parallel work: one owner per file, one owner for shared registries; never edit a file another running task owns.
7. Write tests with the change. Never run Java on Windows (`rules.md`); never weaken a test.

## Verification
Run the targeted tests of changed files (`standards/testing.md`), `npm run i18n:check` for text; list backend tests as NOT TESTED where Java is not allowed.

## Completion
Hand over changed files, tests run with results, i18n result, and anything not tested.
