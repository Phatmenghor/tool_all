# SQL Tools

SQL Tools (`sql-tools`) is an upgraded subcategory under Developer Tools (`developer-tools`). The 253-entry [manifest](sql-tools-manifest.json) defines 13 groups, order, names, and reuse decisions across PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, SQLite, and Standard SQL.

## Existing tool review

`V56__category_hierarchy.sql` already created the `sql-tools` subcategory with 7 active tools (all ungrouped, `group_id = NULL`). We audited all SQL-related tools across the database, client engines, and sibling manifests (XML, YAML, Nginx, JSON, CSV) before creating new definitions:

| Existing tool | Current placement | Decision | Reason |
| --- | --- | --- | --- |
| `sql-formatter` | `developer-tools / sql-tools` (ungrouped) | Keep, assign to Formatting & Editing group, add complete EN+KH guide | Manifest #1 (`reuse: "existing"`). Preserve slug, URL, and `sql-formatter` options tested by existing round-trip and golden suites. |
| `json-to-sql` | `developer-tools / sql-tools` (linked to `json-tools`) | Keep, assign to Conversion group, preserve `json-tools` link, add complete EN+KH guide | Manifest #76 (`reuse: "existing"`). Preserve slug and existing JSON conversion behavior. |
| `csv-to-sql-inserts` | `developer-tools / sql-tools` (linked to `csv-excel-tools`) | Keep existing slug `csv-to-sql-inserts`, assign to Conversion group, display under manifest name "CSV to SQL", preserve `csv-excel-tools` link, add complete EN+KH guide | Manifest #82 (`slug: "csv-to-sql"`, `existingSlug: "csv-to-sql-inserts"`). Preserves canonical URL `/csv-to-sql-inserts` and sitemap test assertions without duplicating the tool. |
| `xml-to-sql` | `developer-tools / xml-tools / conversion` | Keep owned by `xml-tools`, link into SQL Conversion group via `tool_category_links` | Manifest #78 (`reuse: "xml-tools-batch"`). Single tool definition shared across both subcategories. |
| `yaml-to-sql` | `developer-tools / yaml-tools / yaml-conversion` | Keep owned by `yaml-tools`, link into SQL Conversion group via `tool_category_links` | Manifest #80 (`reuse: "yaml-tools-batch"`). Single tool definition shared across both subcategories. |
| `json-to-sql-create-table`, `json-to-sql-insert`, `json-to-sql-update` | `developer-tools / sql-tools` (ungrouped) | Keep and assign to SQL Conversion group | Active public URLs with existing golden parity tests; specialized single-statement JSON-to-SQL helpers complementary to `json-to-sql`. |
| `sql-results-to-json` | `developer-tools / sql-tools` (ungrouped) | Keep and assign to SQL Conversion group | Active public URL; converts pasted psql/MySQL/TSV tabular result grids to JSON, distinct from `sql-to-json` (which parses SQL statements/DDL/INSERT data). |
| `json-to-prisma-schema` | `developer-tools / json-tools / json-schema` | Keep in `json-tools` | Distinct from `sql-to-prisma-schema` and `prisma-schema-to-sql` (which convert DDL to/from Prisma schema). |
| `nginx-postgresql-tcp-proxy-generator` | `developer-tools / nginx-tools / deployment-and-integration` | Keep in `nginx-tools` | Generates Nginx `stream {}` proxy blocks rather than PostgreSQL SQL or server configs. |

### Category slug collision handling

`tool_categories.slug` is globally unique across all levels. Four SQL manifest group slugs (`formatting-and-editing`, `validation-and-analysis`, `conversion`, `learning-and-references`) are already owned by XML Tools (`V59`). `V61__sql_tools.sql` assigns `sql-` prefixed database slugs (`sql-formatting-and-editing`, `sql-validation-and-analysis`, `sql-conversion`, `sql-learning-and-references`) for colliding groups while keeping non-colliding SQL group slugs unchanged.

## Dependencies and justification

| Package | Version | Licence | Unpacked size | Lazy-loaded | Role and justification |
| --- | --- | --- | --- | --- | --- |
| `sql-formatter` | `15.10.1` | MIT | Already installed | With SQL family | Multi-dialect SQL formatting (PostgreSQL, MySQL, MariaDB, Oracle PL/SQL, SQL Server T-SQL, SQLite, Standard SQL). |
| `node-sql-parser` | `5.4.0` | Apache-2.0 | 92.4 MB total (all builds); ~0.5–1.5 MB per dialect chunk | Yes (`import("node-sql-parser/build/<dialect>.js")`) | Real PEG AST parser (`astify`, `sqlify`, `tableList`, `columnList`) with line/column syntax diagnostics across PostgreSQL, MySQL, MariaDB, SQLite, and SQL Server (T-SQL). Individual dialect builds are dynamically imported on demand so unrelated dialects are never bundled into the main chunk. |
| `sql.js` | `1.17.0` | MIT | 672 KB WASM (`public/wasm/sql-wasm.wasm`) + 62 KB JS | Yes (on playground run) | Real SQLite 3 compiled to WebAssembly for in-memory browser execution in SQL Query Playground, SQLite Playground, Transaction Simulator, JOIN/Window/Execution visualizers, Migration Validator, Practice Exercises, and MySQL Playground's explicitly-labelled subset runner. |
| `@electric-sql/pglite` | `0.6.4` | Apache-2.0 | ~11 MB WASM + data bundle | Yes (on PostgreSQL playground run) | Real PostgreSQL (WASM) running completely in memory in the browser with no filesystem or network access, powering PostgreSQL Playground and real PostgreSQL `EXPLAIN (ANALYZE, FORMAT JSON)` execution. |
| `exceljs`, `yaml`, `smol-toml` | Already installed | MIT / ISC | Already installed | Yes | Reused for SQL <-> Excel, SQL -> YAML, and structured conversion without duplicating parsers. |

### Parser coverage and Oracle PL/SQL note

`node-sql-parser` provides dedicated PEG grammars for PostgreSQL, MySQL, MariaDB, SQLite, and Transact-SQL (SQL Server). It does not ship an Oracle PL/SQL grammar, and certain DDL/DCL/admin constructs (`CREATE OR REPLACE PROCEDURE/FUNCTION/TRIGGER`, `CREATE MATERIALIZED VIEW`, `MERGE`, `GRANT`/`REVOKE`, `VACUUM`, `CREATE TABLESPACE`, partitioned tables) exceed standard DML grammars. The shared SQL core therefore combines:
1. A full multi-dialect lexical tokenizer with exact line/column tracking (handling `--`, `/* */`, `#` MySQL comments, PostgreSQL `$tag$...$tag$` dollar strings, `"ident"`, `` `ident` ``, `[ident]`, `'...'` with `''` and MySQL `\'` escapes, `N'...'`, `E'...'`, `X'...'`, and `BEGIN ... END` blocks).
2. Lazy-loaded `node-sql-parser` AST parsing for PostgreSQL, MySQL, MariaDB, SQLite, SQL Server, and Standard SQL, reporting exact line and column errors on syntax failures without guessing.
3. A structured DDL/DCL/PL/SQL AST parser in `core/ddl.ts` for schema extraction (`CREATE TABLE`, `ALTER TABLE`, `CREATE INDEX`, `CREATE VIEW`, constraints, FKs, types, defaults) and Oracle PL/SQL structural validation with line/column diagnostics.

## Architecture and security

- **Shared quoting layer (`core/dialects.ts`)**: All generators quote identifiers (`"x"`, `` `x` ``, `[x]`), escape string literals (`'...'` doubling quotes, stripping/escaping control sequences safely), and escape shell arguments through one central layer. Hostile-input tests verify quotes, semicolons, `--`, `/* */`, backslashes, newlines, and Unicode never break out of the intended SQL construct.
- **Destructive statement safeguards**: All generators that emit destructive operations (`DROP DATABASE/SCHEMA/TABLE/INDEX/USER/ROLE`, `TRUNCATE`, `DELETE`/`UPDATE` without `WHERE`, `GRANT ALL`) include a visible warning banner and a "Verify first" checklist (backup, transaction wrapper, `SELECT` preview) with no auto-execution.
- **Sensitive tool handling**: Security & Access Control tools, connection string/SSL generators, user/password generators, and PgBouncer/pg_hba config generators are marked sensitive in `src/workspace/lib/sensitive.ts` so credentials and connection strings are never stored in browser history or share links.
- **In-browser playgrounds**: Every playground creates a fresh in-memory WASM database (`sql.js` or `@electric-sql/pglite`) with zero filesystem or network access, a row cap on the returned result (at most 500 rows), a 10-second limit on the user's statements (60 seconds to load the engine), and AST/token-level sandbox guards blocking `ATTACH`, `DETACH`, `LOAD_EXTENSION`, `PRAGMA`, `COPY ... PROGRAM`, `pg_read_file`, `pg_ls_dir`, `pg_execute_server_program`, `lo_import`, `lo_export`, `dblink`, and similar escape primitives. In the browser the engine runs in a Web Worker that is terminated when the run ends, times out or is cancelled. Worker memory is not capped, and the row cap trims the result after the statement has produced it. Without `Worker` support (Node tests) the engine runs in-process with no time limit.
- **MySQL Playground transparency**: No maintained real MySQL WebAssembly engine exists for browsers. `mysql-playground` performs real MySQL syntax validation via `node-sql-parser` (`MySQL` grammar) and executes the SQLite-compatible SQL subset in an isolated `sql.js` WASM instance, displaying an unmistakable compatibility banner and explicitly rejecting unsupported MySQL-only constructs (`SHOW`, `DESCRIBE`, `ENGINE=`, `FULLTEXT`, `ENUM`, stored routines, MySQL-only functions) instead of faking results.
- **Honest static analysis & real plans**: All static performance tools are explicitly labelled `STATIC ANALYSIS`. Execution plan analyzers parse real pasted plan output (`EXPLAIN (ANALYZE, FORMAT JSON/TEXT)` for PostgreSQL, `EXPLAIN FORMAT=JSON/TREE` for MySQL, `DBMS_XPLAN` for Oracle, Showplan XML/text for SQL Server) and report only real numbers present in the pasted plan. Storage, table size, and connection pool calculators display their exact formulas and assumptions.

## Primary specifications and official references

- [PostgreSQL Documentation](https://www.postgresql.org/docs/current/)
- [MySQL 8.4 Reference Manual](https://dev.mysql.com/doc/refman/8.4/en/)
- [MariaDB Knowledge Base](https://mariadb.com/kb/en/)
- [Oracle Database SQL Language Reference](https://docs.oracle.com/en/database/oracle/oracle-database/23/sqlrf/)
- [SQL Server T-SQL Reference](https://learn.microsoft.com/en-us/sql/t-sql/language-reference)
- [SQLite SQL Syntax](https://www.sqlite.org/lang.html)
- [ISO/IEC 9075 SQL Standard Overview](https://www.iso.org/standard/76583.html)
