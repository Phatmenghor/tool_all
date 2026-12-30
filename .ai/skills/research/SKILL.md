---
name: research
description: Discover requirements and existing code, research from official docs, compare options and plan the architecture before changing anything.
---

## Purpose
Find out what is wanted, how it works here and whether it already exists, then choose an approach with the least new code.

## When to use
New request, unclear requirement, new library or dependency, architecture or compatibility question, before any new tool, component or endpoint.

## Required context
`.ai/PROJECT.md`, `.ai/MEMORY.md`, `.ai/references/` (architecture, decisions, packages, requirements), `.ai/design/components.md`, `standards/rules.md`.

## Process
1. Restate the goal in one sentence; list what is out of scope and the owner decisions still open (paid, production, business, new dependency versions).
2. Requirements: acceptance criteria that a test can assert against an independent expected answer; edge cases (empty, invalid, boundary, large input, repeated runs, API failure, en and km). Mark assumptions; never invent facts about users or data.
3. Existing code first (reuse before new): search the feature, component, endpoint and translation key in `references/` and the source; read the tests and `git log` of the files. Does a tool already do this? Reuse or link it; a new tool fits one category and subcategory.
4. Impact: category, shared registries (`slugs.ts`, manifests, i18n index), docs, Flyway entries, tests that change.
5. Technical research from official docs only; for installed libraries read the installed version's own docs (Next.js: `node_modules/next/dist/docs/`; see `learning-mode/frontend/AGENTS.md`). Do not copy large copyrighted text.
6. Comparison and dependency choice: compare options by licence, size, maintenance, compatibility with Windows and macOS, and existing `package.json` / `pom.xml`; ask the owner before any new version.
7. Architecture plan: layers per `standards/development.md`; name the shared registries and their single owner; record decisions another session needs in `MEMORY.md` or `references/decisions.md`. Keep notes in `work/research/` only when needed.

## Verification
Findings cite file paths and versions checked; unknowns are listed as not verified; no guess is stated as fact.

## Completion
Hand over goal, scope, acceptance criteria, chosen approach with alternatives, affected files and open owner decisions.
