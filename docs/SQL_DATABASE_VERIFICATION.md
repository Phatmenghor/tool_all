# SQL tools: generated SQL verified on real database engines

Date: 2026-12-24. Helper: `shadowtools/frontend/scripts/verify-sql-on-databases.mjs` (`dump` writes every documented sample output with its dialect to a temp dir, `run <engine> <container>` executes it, `parse` syntax-parses SQL Server output).

## Method

- Both documented samples of each of the 253 SQL tools were run through the real engines (502 outputs), then every output that is executable SQL was executed whole (`psql -v ON_ERROR_STOP=1` / `mysql` CLI, so procedures, triggers and `DELIMITER`/`$$` blocks run unsplit) against a fresh database per sample with a tiny fixture schema (customers, orders, users, products and a few more, types follow the SHOP_DDL used by the samples). Roles, users, databases and the MySQL `validate_password` component are cleaned between samples.
- Dialect X statements ran only on engine X. Dialect converters ran their converted SQL on the TARGET engine. Samples with placeholders were validated through `PREPARE` (PostgreSQL `$1`, MySQL `?`); `:name` placeholders were replaced by `NULL`.
- Containers: `postgres:16-alpine`, `mysql:8`, `mariadb:11`, one at a time, `--memory 1g --rm`. Each container was removed afterwards; the `mysql:8` and `mariadb:11` images were removed too (`postgres:16-alpine` was already on the machine for another project and was kept).
- Fixture-only failures (missing table, missing column, missing grant, missing index) were fixed in the fixture and are not counted as engine bugs.

## Results (after fixes)

| Engine | Tools | Samples run | Pass | Fail | Not run |
| --- | --- | --- | --- | --- | --- |
| PostgreSQL 16 | 104 | 110 | 109 | 0 | 1 |
| MySQL 8 | 99 | 103 | 102 | 0 | 1 |
| MariaDB 11 (compatibility run of MySQL-dialect output, no sample targets MariaDB) | 99 | 103 | 94 | 8 | 1 |
| SQLite (python3 `sqlite3`, bonus) | 5 | 7 | 7 | 0 | 0 |
| SQL Server (syntax parse only, node-sql-parser `transactsql`) | 4 | 5 | 5 | 0 | 0 |
| Oracle | 3 | 5 | 0 | 0 | 5 |

115 distinct tools had at least one sample executed or parsed. Tools whose output is not SQL (analyzers, reports, config files, shell commands, code generators such as sql-to-typescript, playgrounds, visualizers) were out of scope.

## Failures found and what was done

| Tool | Engine | First error | Cause and action |
| --- | --- | --- | --- |
| dynamic-search-query-generator | PostgreSQL | could not determine data type of parameter $1 | Engine bug. `($1 IS NULL OR col ILIKE $1)` has no type for `$1`. Now emits `$1::text IS NULL` on PostgreSQL (`tools/query-gen.ts`). |
| dynamic-search-query-generator | MySQL | Unknown column '$1' in 'where clause' | Engine bug. `$n` is not a MySQL placeholder. With `paramStyle=dollar` the engine now emits `?` for MySQL/MariaDB, `:name` for Oracle and `@name` for SQL Server (PostgreSQL and SQLite keep `$n`), plus a comment that each `?` is bound in order (`tools/query-gen.ts`). |
| sql-test-data-generator | PostgreSQL | invalid input syntax for type timestamp with time zone: "O'Connor ..." | Engine bug. The boundary row put unicode text into date/timestamp/uuid/json columns, and foreign key columns got names (`customer_id = 'Alice Sok'`) because the column name contained "customer". It now reuses the FK-aware generator (parents first) and emits type-valid boundary values (epoch date/timestamp, nil UUID, `{}`, `0`, `NULL`), with FK edge rows pointing at the parent edge row (`tools/data-gen.ts`). |
| sql-database-seed-generator | PostgreSQL | invalid input syntax for type timestamp with time zone: "seed_created_at_1" | Engine bug. Date/time/uuid/json columns got `'seed_<col>_1'`, and FK values (`customer_id = 2`) did not match the seeded parent key. Now typed literals, key and FK columns seeded with 1, parents inserted before children (`tools/playground.ts`). |
| sql-audit-configuration-generator | MySQL | Can't open shared library server_audit.so | Engine bug. `server_audit` is a MariaDB plugin, not a MySQL one. MySQL now gets the `audit_log` plugin statements (Enterprise/Percona, commented as such), MariaDB keeps `INSTALL SONAME 'server_audit'` (`tools/security.ts`, guide text in `docs/sql/guides/part4.ts`). |
| create-table-generator, sql-dialect-converter (PostgreSQL to MySQL) | MySQL | accepted, no error | Engine bug found while reading output: `BIGINT AUTO_INCREMENT AUTO_INCREMENT`. MySQL tolerates the repeat; fixed anyway so AUTO_INCREMENT/IDENTITY is not appended twice (`core/schema.ts`). |
| sql-audit-configuration-generator | PostgreSQL | unrecognized configuration parameter "pgaudit.log" | Not an engine bug: needs the pgaudit extension preloaded. Listed as not run. |
| drop-index-generator, csv-to-sql-inserts, sql-revoke-generator, sql-create-user/alter-user/password-policy | MySQL | missing index / column / grant, password policy | Fixture and cleanup issues (index, `in_stock` column, prior grant, leaked `validate_password` component). Fixed in the verifier. |

Expected-output docs (`src/tools/docs/sql/expected-outputs.json`) were recaptured with `scripts/capture-sql-outputs.mjs`; only the affected tools changed. Regression tests: `src/tools/client/sql/__tests__/database-verification.test.ts`.

### MariaDB compatibility run (MySQL-dialect output on MariaDB 11.8)

8 failures, none treated as engine bugs because the documented target is MySQL 8: `upsert-query-generator#1` (`AS new_row` alias syntax), `sql-duplicate-data-remover#1` (MySQL 8 delete form), `sql-alter-user-generator#1`, `sql-grant-generator#1`, `sql-revoke-generator#1`, `sql-row-level-security-generator#1` (role/user semantics differ), `sql-password-policy-generator#1` (`INSTALL COMPONENT` is MySQL-only), `database-lock-monitoring-query-generator#1` (`performance_schema.data_lock_waits` is MySQL 8 only). No tool currently emits a `mariadb` dialect sample, so a MariaDB-specific sample set would be needed to test that dialect properly.

## Honest limits

- Oracle output (5 samples: postgresql-to-oracle, mysql-to-oracle, sql-insert-data-generator#1) was not run and not parsed: no Oracle engine fits here and node-sql-parser has no Oracle grammar.
- SQL Server output was only syntax-parsed, not executed; the parser is more permissive than the engine.
- Only the two documented samples per tool were executed, with default options; other option combinations were not run. A statement stops at its first error, so later statements in the same script were not reached in a failing run.
- Non-PostgreSQL/MySQL samples of tools (for example the many MySQL-dialect second samples) ran only on MySQL, not PostgreSQL, by design.
- The container checks reflect the final tool code except for the last two edits (the `AUTO_INCREMENT` de-duplication and the recaptured docs), which were checked by unit tests but not re-run on a MySQL container after the images were removed.
- `xml-to-sql` and `yaml-to-sql` reuse other batches and are not part of the SQL engines dump; they were not run.
- Fixtures are small and empty (no rows), so statements were validated for syntax, names and types, not for result correctness.
- Observed, not changed: the dialect converter's report text for PostgreSQL to MySQL BOOLEAN cites "Oracle 23ai adds native BOOLEAN", which is wrong for a MySQL target.
