# SQL Tools Progress (Antigravity Run)

- [x] Research repo standards, manifests, existing SQL tools, XML/YAML patterns, and backend test contracts
- [x] Install and smoke-test `node-sql-parser`, `sql.js`, `@electric-sql/pglite`, `@types/sql.js`
- [ ] Step 1: Copy `sql-wasm.wasm`, write `docs/SQL_TOOLS.md`, build `src/tools/client/sql/core/**`
- [ ] Step 2: Implement Groups 1-4 engines (Formatting & Editing, Validation & Analysis, Query Generators, Database & Schema Generators)
- [ ] Step 3: Implement Groups 5-8 engines (Conversion, Database Dialect Tools, Data Generation & Processing, Comparison & Database Design)
- [ ] Step 4: Implement Groups 9-13 engines (Performance & Optimization, Security & Access Control, Database Administration, Testing & Playground, Learning & References)
- [ ] Step 5: Workspace screens (`src/workspace/screens/sql/**`) + EN/KH i18n (`parts/sql-tools.{en,kh}.json`) + `sensitive.ts`
- [ ] Step 6: Complete per-tool EN+KH documentation (`src/tools/docs/sql/**`) + captured expected outputs
- [ ] Step 7: Wire shared registries (`slugs.ts`, `client/index.ts`, `screens/index.ts`, `parts/index.ts`, `docs/registry.ts`) + regenerate `client-manifest.json`
- [ ] Step 8: Generate `V61__sql_tools.sql` + `SqlSeedApiTest` + update backend test expectations + run `mvn test`
- [ ] Step 9: Comprehensive vitest test suite (unit, dialect, round-trip, injection, boundaries, playgrounds, docs parity) + tsc/eslint/prettier
- [ ] Step 10: Verification scripts (`scripts/verify-sql-tools.sh/.mjs`, `scripts/verify-sql-ui.mjs`) + `docs/SQL_VERIFICATION.md`
