# Codex generator batch

The status report selected 29 public Data Generators and 10 public UUID & ID Generators. All 39 have a Vitest case and a NOT TESTED row. No tests ran, so pass and failure counts are unknown.

- learning-mode/frontend/src/tools/client/datagen/__tests__/codex-gen-contracts.test.ts covers AVI headers, generated code and bilingual reference exports.
- learning-mode/frontend/src/tools/client/uuid/__tests__/codex-gen-contracts.test.ts covers UUID API selection, persistence mappings and reference searches.
- docs/parallel/reports/codex-gen-tools.csv records the oracle and execution status for each slug.

The generated-code assertions inspect emitted source. They do not compile or execute it.
