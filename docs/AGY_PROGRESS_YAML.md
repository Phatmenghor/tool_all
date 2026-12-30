# YAML Tools — Antigravity Progress & Audit

Audited against `docs/yaml-tools-manifest.json` (146 tools, 11 groups), `docs/YAML_TOOLS_CODEX_BRIEF.md`, `docs/XML_TOOLS_CODEX_BRIEF.md`, `docs/CODEX_ENGINEERING_RULES.md`, and `docs/CODEX_REVIEW_FEEDBACK.md`.

## Initial Audit Summary

- **Engines & specs**: 146/146 present (`142` new, `2` upgraded/moved `yaml-to-json`/`json-to-yaml`, `2` linked from XML `yaml-to-xml`/`xml-to-yaml`).
  - Bugs found: `core/index.ts` returns Node `Buffer` instead of `Uint8Array` for `!!binary` (1 failing test); `tools/security.ts` has 2 duplicate unused `recovery` vars (ESLint/Prettier); `tools/generate.ts` has 1 unused import (`yamlValues`).
- **Screens**: Registered for all 146 slugs, **but**:
  - 29 form-only generators have `layout: "editor-output"` with zero textareas (blank left pane, options hidden, no Sample button). All 35 platform generators should use `form-result` with all fields visible.
  - `host.tsx` filters out `workspace.examples` with empty `text` (`filter(e => e && e.text)`), disabling the one-click **Sample** button for all YAML tools whose inputs live in `options`.
  - `excel-to-yaml` (`file-batch`) lacks a one-click built-in sample workbook button.
  - Bounded YAML engines lack an in-UI profile notice (`profile-notice.tsx`, matching XML).
- **Documentation (BLOCKING)**: `src/tools/docs/yaml/index.ts` currently builds `whenToUse`, `steps`, `useCases`, `bestPractices`, `errors`, and `security` from group-level boilerplate (`guidance.ts`) and templates. Needs individual per-tool EN + natural KH guides for all 146 tools with real engine errors, tool-specific steps naming actual fields, uniqueness/similarity/min-length tests, and re-captured exact engine outputs (`examples.json` is stale for 3 tools).
- **Tests**: Currently 5 files / 313 tests (5 failing: `core.test.ts` Buffer, `workflows.test.ts` typo, `docs.test.ts` 3 stale snapshot mismatches). Needs deep golden fixtures, full conversion round-trips, all-generator injection tests, security & bounded profile error tests, and doc uniqueness/parity tests.
- **Verification scripts & reports**:
  - `scripts/verify-yaml-tools.sh` / `.mjs` fail because `tsx` is not installed; switch to in-repo `jiti`/`esbuild` and add native compiler/linter checks.
  - `learning-mode/frontend/scripts/verify-yaml-ui.mjs` is **missing**.
  - `docs/YAML_VERIFICATION.md` is **missing**.
- **Backend**: `V60__yaml_tools.sql` exists; `YamlSeedApiTest`, `CategoryApiTest`, `CategoryHierarchyApiTest`, `CategorySecurityApiTest`, `PdfPlatformSecurityTest` all pass with JDK 25 + offline Maven + byte-buddy agent. Must regenerate `V60__yaml_tools.sql` after updating options/examples.

## Remaining Checklist

- [ ] Fix core `Uint8Array` normalization (`core/index.ts`), ESLint/TS/Prettier issues (`security.ts`, `generate.ts`, `docs/yaml/index.ts`, `docs.test.ts`, `workflows.test.ts`).
- [ ] Verify bounded profile engines reject unsupported constructs cleanly and define `YAML_PROFILE_DOCS`.
- [ ] Author individual per-tool EN + KH guides for all 146 tools (all 14 sections, naming actual fields, real engine errors, no group-level boilerplate in core sections) + re-capture all 292 engine outputs.
- [ ] Fix workspace screens: `form-result` (`formFields: "all"`) for all 35 form generators, `profile-notice.tsx` for bounded profiles, built-in Sample `.xlsx` button for `excel-to-yaml`, and 1-line `host.tsx` fix so one-click Sample fills options.
- [ ] Add deep regression test suites (`boundaries.test.ts`, `generators.test.ts`, `profiles.test.ts`, expanded `conversions.test.ts` and `docs.test.ts` uniqueness/Jaccard/parity checks).
- [ ] Fix `scripts/verify-yaml-tools.sh`/`.mjs`, `capture-yaml-docs.mjs`, `export-yaml-specs.mjs` to run without global `tsx`; add `learning-mode/frontend/scripts/verify-yaml-ui.mjs`; regenerate `V60__yaml_tools.sql` and client manifests.
- [ ] Run all frontend gates (`tsc`, `eslint`, `prettier`, full `vitest`), backend Maven tests, native verify script, and browser/Docker checks if environment allows; write `docs/YAML_VERIFICATION.md` and update `docs/YAML_TOOLS.md`.

## Per-Tool Audit (146 Tools)

| # | Slug | Group | Engine | Options Spec | Screen | EN+KH Guide | Verified Examples | Tests | Seed Row |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `yaml-formatter` | `formatting-and-editing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 2 | `yaml-minifier` | `formatting-and-editing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 3 | `yaml-editor` | `formatting-and-editing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 4 | `yaml-viewer` | `formatting-and-editing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 5 | `yaml-tree-viewer` | `formatting-and-editing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 6 | `yaml-syntax-highlighter` | `formatting-and-editing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 7 | `yaml-comment-remover` | `formatting-and-editing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 8 | `yaml-indentation-fixer` | `formatting-and-editing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 9 | `yaml-key-sorter` | `formatting-and-editing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 10 | `yaml-anchor-and-alias-editor` | `formatting-and-editing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 11 | `yaml-validator` | `validation-and-analysis` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 12 | `yaml-syntax-checker` | `validation-and-analysis` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 13 | `yaml-schema-validator` | `validation-and-analysis` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 14 | `yaml-linter` | `validation-and-analysis` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 15 | `yaml-structure-analyzer` | `validation-and-analysis` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 16 | `yaml-statistics-analyzer` | `validation-and-analysis` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 17 | `yaml-duplicate-key-finder` | `validation-and-analysis` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 18 | `yaml-data-type-analyzer` | `validation-and-analysis` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 19 | `yaml-indentation-checker` | `validation-and-analysis` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 20 | `yaml-anchor-and-alias-validator` | `validation-and-analysis` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 21 | `yaml-to-json` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Moved+linked V60 |
| 22 | `json-to-yaml` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Moved+linked V60 |
| 23 | `yaml-to-xml` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Linked in V60 |
| 24 | `xml-to-yaml` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Linked in V60 |
| 25 | `yaml-to-csv` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 26 | `csv-to-yaml` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 27 | `yaml-to-toml` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 28 | `toml-to-yaml` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 29 | `yaml-to-excel` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 30 | `excel-to-yaml` | `conversion` | OK | OK | Needs sample file | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 31 | `yaml-to-properties` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 32 | `properties-to-yaml` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 33 | `yaml-to-env` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 34 | `env-to-yaml` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 35 | `yaml-to-ini` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 36 | `ini-to-yaml` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 37 | `yaml-to-sql` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 38 | `yaml-to-java` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 39 | `yaml-to-typescript` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 40 | `yaml-to-python` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 41 | `yaml-to-c-sharp` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 42 | `yaml-to-kotlin` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 43 | `yaml-to-go` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 44 | `yaml-to-php` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 45 | `yaml-to-markdown` | `conversion` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 46 | `yaml-path-tester` | `query-and-transformation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 47 | `yaml-path-generator` | `query-and-transformation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 48 | `yaml-value-extractor` | `query-and-transformation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 49 | `yaml-key-extractor` | `query-and-transformation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 50 | `yaml-node-filter` | `query-and-transformation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | Stale snapshot | Basic (needs depth) | Seeded in V60 |
| 51 | `yaml-node-sorter` | `query-and-transformation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 52 | `yaml-node-remover` | `query-and-transformation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 53 | `yaml-search-and-replace` | `query-and-transformation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 54 | `yaml-data-transformer` | `query-and-transformation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 55 | `yaml-anchor-resolver` | `query-and-transformation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | Stale snapshot | Basic (needs depth) | Seeded in V60 |
| 56 | `yaml-generator` | `generation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 57 | `yaml-sample-data-generator` | `generation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 58 | `yaml-schema-generator` | `generation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 59 | `yaml-template-generator` | `generation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 60 | `yaml-configuration-generator` | `generation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 61 | `yaml-environment-config-generator` | `generation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 62 | `yaml-application-config-generator` | `generation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 63 | `yaml-multi-document-generator` | `generation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 64 | `yaml-diff-checker` | `comparison-and-processing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 65 | `yaml-semantic-comparison` | `comparison-and-processing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 66 | `yaml-merge` | `comparison-and-processing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 67 | `yaml-splitter` | `comparison-and-processing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 68 | `yaml-flattener` | `comparison-and-processing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 69 | `yaml-unflattener` | `comparison-and-processing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 70 | `yaml-duplicate-key-remover` | `comparison-and-processing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 71 | `yaml-escape` | `comparison-and-processing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 72 | `yaml-unescape` | `comparison-and-processing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 73 | `yaml-multi-document-processor` | `comparison-and-processing` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 74 | `yaml-security-analyzer` | `security` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 75 | `yaml-sensitive-data-detector` | `security` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 76 | `yaml-sensitive-data-masking` | `security` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | Stale snapshot | Basic (needs depth) | Seeded in V60 |
| 77 | `yaml-secret-scanner` | `security` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 78 | `yaml-unsafe-tag-detector` | `security` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 79 | `yaml-alias-expansion-analyzer` | `security` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 80 | `yaml-sanitizer` | `security` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 81 | `yaml-configuration-security-checker` | `security` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 82 | `docker-compose-generator` | `docker-and-kubernetes` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 83 | `docker-compose-validator` | `docker-and-kubernetes` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 84 | `docker-compose-analyzer` | `docker-and-kubernetes` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 85 | `docker-compose-converter` | `docker-and-kubernetes` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 86 | `kubernetes-deployment-generator` | `docker-and-kubernetes` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 87 | `kubernetes-service-generator` | `docker-and-kubernetes` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 88 | `kubernetes-configmap-generator` | `docker-and-kubernetes` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 89 | `kubernetes-secret-generator` | `docker-and-kubernetes` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 90 | `kubernetes-ingress-generator` | `docker-and-kubernetes` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 91 | `kubernetes-namespace-generator` | `docker-and-kubernetes` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 92 | `kubernetes-statefulset-generator` | `docker-and-kubernetes` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 93 | `kubernetes-daemonset-generator` | `docker-and-kubernetes` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 94 | `kubernetes-job-generator` | `docker-and-kubernetes` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 95 | `kubernetes-cronjob-generator` | `docker-and-kubernetes` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 96 | `kubernetes-persistentvolume-generator` | `docker-and-kubernetes` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 97 | `kubernetes-persistentvolumeclaim-generator` | `docker-and-kubernetes` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 98 | `kubernetes-hpa-generator` | `docker-and-kubernetes` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 99 | `kubernetes-networkpolicy-generator` | `docker-and-kubernetes` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 100 | `kubernetes-rbac-generator` | `docker-and-kubernetes` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 101 | `kubernetes-manifest-validator` | `docker-and-kubernetes` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 102 | `kubernetes-manifest-analyzer` | `docker-and-kubernetes` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 103 | `kubernetes-security-analyzer` | `docker-and-kubernetes` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 104 | `helm-values-generator` | `docker-and-kubernetes` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 105 | `helm-values-validator` | `docker-and-kubernetes` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 106 | `kustomize-config-generator` | `docker-and-kubernetes` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 107 | `github-actions-workflow-generator` | `ci-cd-and-automation` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 108 | `github-actions-workflow-validator` | `ci-cd-and-automation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 109 | `gitlab-ci-cd-generator` | `ci-cd-and-automation` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 110 | `gitlab-ci-cd-validator` | `ci-cd-and-automation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 111 | `azure-pipelines-generator` | `ci-cd-and-automation` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 112 | `azure-pipelines-validator` | `ci-cd-and-automation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 113 | `bitbucket-pipelines-generator` | `ci-cd-and-automation` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 114 | `circleci-config-generator` | `ci-cd-and-automation` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 115 | `ansible-playbook-generator` | `ci-cd-and-automation` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 116 | `ansible-playbook-validator` | `ci-cd-and-automation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 117 | `ansible-inventory-generator` | `ci-cd-and-automation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 118 | `argo-cd-application-generator` | `ci-cd-and-automation` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 119 | `tekton-pipeline-generator` | `ci-cd-and-automation` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 120 | `prometheus-config-generator` | `ci-cd-and-automation` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 121 | `alertmanager-config-generator` | `ci-cd-and-automation` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 122 | `spring-boot-yaml-generator` | `application-and-api-configuration` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 123 | `spring-boot-yaml-validator` | `application-and-api-configuration` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 124 | `spring-boot-properties-converter` | `application-and-api-configuration` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 125 | `spring-boot-profile-generator` | `application-and-api-configuration` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 126 | `openapi-yaml-generator` | `application-and-api-configuration` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 127 | `openapi-yaml-validator` | `application-and-api-configuration` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 128 | `swagger-yaml-viewer` | `application-and-api-configuration` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 129 | `asyncapi-yaml-generator` | `application-and-api-configuration` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 130 | `asyncapi-yaml-validator` | `application-and-api-configuration` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 131 | `traefik-config-generator` | `application-and-api-configuration` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 132 | `haproxy-data-plane-api-config-generator` | `application-and-api-configuration` | OK | OK | Bug: editor-output (no textarea) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 133 | `cloudformation-template-generator` | `application-and-api-configuration` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 134 | `cloudformation-template-validator` | `application-and-api-configuration` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 135 | `yaml-syntax-reference` | `learning-and-references` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 136 | `yaml-data-types-reference` | `learning-and-references` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 137 | `yaml-anchors-and-aliases-reference` | `learning-and-references` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 138 | `yaml-tags-reference` | `learning-and-references` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 139 | `yaml-multiline-strings-reference` | `learning-and-references` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 140 | `yaml-schema-reference` | `learning-and-references` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 141 | `yaml-1-1-and-1-2-comparison` | `learning-and-references` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 142 | `docker-compose-yaml-reference` | `learning-and-references` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 143 | `kubernetes-yaml-reference` | `learning-and-references` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 144 | `ci-cd-yaml-reference` | `learning-and-references` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 145 | `spring-boot-yaml-reference` | `learning-and-references` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |
| 146 | `openapi-yaml-reference` | `learning-and-references` | OK | OK | Registered (needs Sample fix) | Templated (needs per-tool) | 2/2 recorded | Basic (needs depth) | Seeded in V60 |

## Progress Log

- **Engine & i18n fixes**: Fixed cross-realm `Uint8Array` normalization for `!!binary` (`core/index.ts`), removed unused/duplicate vars (`generate.ts`, `security.ts`), fixed 10 broken single-brace `{var}` placeholders to `{{var}}` in `yaml-platform.{en,kh}.json`, fixed `workflows.test.ts` typo and `docs.test.ts` TS call.
- **Profiles & Screens**: Created bilingual `YAML_PROFILE_DOCS` (`src/tools/docs/yaml/profiles.ts`) for 26 bounded tools, added `profile-notice.tsx`, added `excel-input.tsx` with one-click built-in sample `.xlsx` + download button, switched all 35 form generators to `form-result` (`formFields: "all"`), and applied 1-line `host.tsx` fix so database examples with `options` work from one-click Sample.
- **Deep Tests**: Added `boundaries.test.ts`, `generators.test.ts`, `profiles.test.ts`, and expanded `conversions.test.ts` (Excel round-trip, XML namespace/comment round-trip, TOML limits). All 8 YAML test suites currently pass (380/380).
- **Verify Scripts**: Added in-repo `rolldown` loader (`load-yaml-ts.mjs`) so `capture-yaml-docs.mjs`, `export-yaml-specs.mjs`, and `scripts/verify-yaml-tools.sh` run with zero external `tsx` dependency. Added native `tsc --strict`, `py_compile`, and `javac` checks (`292/292` examples + `6/6` native compiler checks passing). Created `learning-mode/frontend/scripts/verify-yaml-ui.mjs` driving one-click Sample with zero per-tool special cases.
- **Remaining**: Wire all 146 individually authored EN+KH guides (2/5 authoring batches complete, 3/5 in progress), upgrade `src/tools/docs/yaml/index.ts` and `docs.test.ts` (uniqueness, Jaccard similarity, min length, real errors, full i18n checks), run full frontend & backend gates, test Docker/browser runners, write `docs/YAML_VERIFICATION.md`, and update `docs/YAML_TOOLS.md`.

- **Completed**:
  - Authored all 146 individual EN+KH guides across 12 modules under `learning-mode/frontend/src/tools/docs/yaml/guides/` and wired them into `src/tools/docs/yaml/index.ts`; removed obsolete `guidance.ts`.
  - Removed duplicate `"yaml-to-json"` and `"json-to-yaml"` entries from `CLIENT_CATEGORY_SLUGS["yaml-tools"]` and aligned `YAML_ENGINES` (142 slugs) with `slugs.ts` while keeping all 146 entries in `YAML_TOOLS`.
  - Fixed TypeScript call in `conversions.test.ts` and updated `scripts/verify-yaml-tools.mjs` to invoke `YAML_TOOLS[slug].run`.
  - Verified all gates: 0 non-SQL TS errors, 0 ESLint errors/warnings on YAML + `host.tsx`, Prettier clean, `i18n:check` 4,508 keys clean, 381/381 YAML Vitest tests passing (8 files), `pilot-tools.test.ts` / `new-tool-contract.test.ts` / `golden-parity.test.ts` / `pdf-curation.test.tsx` passing, `292/292` engine examples + `6/6` native compiler checks (`tsc`, `py_compile`, `javac`) passing, 49/49 scoped Maven backend tests passing (`YamlSeedApiTest`, `XmlSeedApiTest`, `CategoryApiTest`, `CategoryHierarchyApiTest`, `CategorySecurityApiTest`, `PdfPlatformSecurityTest`).
  - Wrote `docs/YAML_VERIFICATION.md` and updated `docs/YAML_TOOLS.md`.
- **Unverified in sandbox (coordinator actions)**: 18 Docker checks (`./scripts/verify-yaml-tools.sh --native --docker`), live Chrome UI run (`node scripts/verify-yaml-ui.mjs --url http://localhost:3300`), `pg_dump` backup + applying `V60__yaml_tools.sql` + container rebuild.
