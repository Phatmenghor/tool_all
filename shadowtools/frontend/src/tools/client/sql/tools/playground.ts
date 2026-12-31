/* Group 12: Testing & Playground engines (15 tools) backed by real in-memory SQLite (sql.js) and PostgreSQL (PGlite) WASM. */
import { ClientToolError } from "../../shared/report";
import { parseCsv } from "../../shared/tabular";
import { runtimeT } from "@/i18n/runtime";
import { quoteIdent, quoteLiteral, quoteQualified } from "../core/dialects";
import { significantTokens, splitSqlStatements } from "../core/lexer";
import { assertSandboxSafe, parseSqlScript } from "../core/parser";
import { parseSchemaDdl } from "../core/schema";
import { dialectOpt, fromSqlForm, fromSqlText, getDialect, sqlOtherOpt, sqlText, type SqlTool } from "../core/spec";
import { isPlaygroundStop, runPlaygroundJob } from "../playground/runner";

const MAX_PLAYGROUND_ROWS = 500;

export const SAMPLE_SCHEMAS: Record<"shop" | "hr" | "empty", { description: string; sqlite: string; postgresql: string }> = {
  shop: {
    description: "Small e-commerce shop (customers, products, orders, order_items)",
    sqlite: `
CREATE TABLE customers (id INTEGER PRIMARY KEY, full_name TEXT NOT NULL, city TEXT NOT NULL, tier TEXT NOT NULL);
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price REAL NOT NULL);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), status TEXT NOT NULL, total_amount REAL NOT NULL, created_at TEXT NOT NULL);
INSERT INTO customers VALUES (1, 'Sokha Chan', 'Phnom Penh', 'gold'), (2, 'Dara Ly', 'Siem Reap', 'silver'), (3, 'Bopha Kim', 'Kampot', 'gold'), (4, 'Piseth Heng', 'Battambang', 'standard');
INSERT INTO products VALUES (1, 'Mechanical Keyboard', 'Hardware', 89.50), (2, 'USB-C Dock', 'Hardware', 65.00), (3, 'SQL Handbook', 'Books', 34.00);
INSERT INTO orders VALUES (101, 1, 'paid', 154.50, '2026-01-05'), (102, 1, 'paid', 89.50, '2026-01-12'), (103, 2, 'pending', 65.00, '2026-01-15'), (104, 3, 'paid', 123.50, '2026-01-18');
`,
    postgresql: `
CREATE TABLE customers (id INTEGER PRIMARY KEY, full_name TEXT NOT NULL, city TEXT NOT NULL, tier TEXT NOT NULL);
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price NUMERIC(10,2) NOT NULL);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), status TEXT NOT NULL, total_amount NUMERIC(10,2) NOT NULL, created_at DATE NOT NULL);
INSERT INTO customers VALUES (1, 'Sokha Chan', 'Phnom Penh', 'gold'), (2, 'Dara Ly', 'Siem Reap', 'silver'), (3, 'Bopha Kim', 'Kampot', 'gold'), (4, 'Piseth Heng', 'Battambang', 'standard');
INSERT INTO products VALUES (1, 'Mechanical Keyboard', 'Hardware', 89.50), (2, 'USB-C Dock', 'Hardware', 65.00), (3, 'SQL Handbook', 'Books', 34.00);
INSERT INTO orders VALUES (101, 1, 'paid', 154.50, '2026-01-05'), (102, 1, 'paid', 89.50, '2026-01-12'), (103, 2, 'pending', 65.00, '2026-01-15'), (104, 3, 'paid', 123.50, '2026-01-18');
`,
  },
  hr: {
    description: "Human Resources schema (departments, employees)",
    sqlite: `
CREATE TABLE departments (id INTEGER PRIMARY KEY, name TEXT NOT NULL, location TEXT NOT NULL);
CREATE TABLE employees (id INTEGER PRIMARY KEY, full_name TEXT NOT NULL, department_id INTEGER REFERENCES departments(id), salary REAL NOT NULL, hired_on TEXT NOT NULL);
INSERT INTO departments VALUES (1, 'Engineering', 'Phnom Penh'), (2, 'Design', 'Phnom Penh'), (3, 'Operations', 'Siem Reap');
INSERT INTO employees VALUES (1, 'Kanha Meas', 1, 3200, '2023-03-01'), (2, 'Vanna Keo', 1, 2900, '2024-06-15'), (3, 'Narin Phan', 2, 2400, '2024-01-10'), (4, 'Sovann Sok', 3, 2100, '2025-02-20');
`,
    postgresql: `
CREATE TABLE departments (id INTEGER PRIMARY KEY, name TEXT NOT NULL, location TEXT NOT NULL);
CREATE TABLE employees (id INTEGER PRIMARY KEY, full_name TEXT NOT NULL, department_id INTEGER REFERENCES departments(id), salary NUMERIC(10,2) NOT NULL, hired_on DATE NOT NULL);
INSERT INTO departments VALUES (1, 'Engineering', 'Phnom Penh'), (2, 'Design', 'Phnom Penh'), (3, 'Operations', 'Siem Reap');
INSERT INTO employees VALUES (1, 'Kanha Meas', 1, 3200, '2023-03-01'), (2, 'Vanna Keo', 1, 2900, '2024-06-15'), (3, 'Narin Phan', 2, 2400, '2024-01-10'), (4, 'Sovann Sok', 3, 2100, '2025-02-20');
`,
  },
  empty: { description: "Empty fresh in-memory database", sqlite: "", postgresql: "" },
};

export type PlaygroundResult = {
  engine: string;
  sampleDatabase: string;
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  truncated: boolean;
  statementsExecuted: number;
  sandboxPolicy: string;
};

const ENGINES = {
  sqlite: {
    label: "SQLite (sql.js WASM, in-memory)",
    errorCode: "SQLITE_EXEC_ERROR",
    sandboxPolicy: "Fresh in-memory WASM database per run; no filesystem, no network, ATTACH/PRAGMA/load_extension blocked.",
  },
  postgresql: {
    label: "PostgreSQL (PGlite WASM, in-memory)",
    errorCode: "POSTGRES_EXEC_ERROR",
    sandboxPolicy: "Fresh in-memory PGlite WASM instance per run; no filesystem, no network, COPY/pg_read_file/dblink blocked.",
  },
} as const;

/** Guards and splits the SQL here, then runs it in the playground worker (see ../playground/runner). */
async function runInMemory(
  engine: "sqlite" | "postgresql",
  sql: string,
  sample: "shop" | "hr" | "empty",
  maxRows: number,
  signal?: AbortSignal,
): Promise<PlaygroundResult> {
  assertSandboxSafe(sql, engine);
  const { label, errorCode, sandboxPolicy } = ENGINES[engine];
  try {
    const statements = splitSqlStatements(sql, engine).map((s) => s.text);
    if (statements.length === 0) throw new ClientToolError("EMPTY_SQL", runtimeT("sqlTools.errors.emptySql"));
    const seed = SAMPLE_SCHEMAS[sample][engine];
    const { columns, rows, truncated } = await runPlaygroundJob({ kind: "query", engine, seed, statements, maxRows }, signal);
    return {
      engine: label,
      sampleDatabase: sample,
      columns,
      rows,
      rowCount: rows.length,
      truncated,
      statementsExecuted: statements.length,
      sandboxPolicy,
    };
  } catch (err) {
    if (err instanceof ClientToolError) throw err;
    throw new ClientToolError(errorCode, err instanceof Error ? err.message : String(err));
  }
}

/** Runs SQL statements in a fresh, isolated in-memory SQLite (sql.js WASM) database with AST sandbox guards and row caps. */
export function runSqliteInMemory(
  sql: string,
  sample: "shop" | "hr" | "empty" = "shop",
  maxRows = MAX_PLAYGROUND_ROWS,
  signal?: AbortSignal,
): Promise<PlaygroundResult> {
  return runInMemory("sqlite", sql, sample, maxRows, signal);
}

/** Runs SQL statements in a fresh, isolated in-memory PostgreSQL (PGlite WASM) database with AST sandbox guards and row caps. */
export function runPostgresInMemory(
  sql: string,
  sample: "shop" | "hr" | "empty" = "shop",
  maxRows = MAX_PLAYGROUND_ROWS,
  signal?: AbortSignal,
): Promise<PlaygroundResult> {
  return runInMemory("postgresql", sql, sample, maxRows, signal);
}

const UNSUPPORTED_MYSQL_SUBSET_PATTERNS: { pattern: RegExp; name: string }[] = [
  { pattern: /\bSHOW\s+(?:TABLES|DATABASES|CREATE|VARIABLES|STATUS|INDEX|ENGINES)\b/i, name: "SHOW ..." },
  { pattern: /\bDESCRIBE\b|\bDESC\s+[A-Za-z_`]/i, name: "DESCRIBE" },
  { pattern: /\bON\s+DUPLICATE\s+KEY\s+UPDATE\b/i, name: "ON DUPLICATE KEY UPDATE" },
  { pattern: /\bENGINE\s*=/i, name: "ENGINE= storage engine clause" },
  { pattern: /\bAUTO_INCREMENT\b/i, name: "AUTO_INCREMENT" },
  { pattern: /\bUNSIGNED\b/i, name: "UNSIGNED numeric modifier" },
  { pattern: /\bENUM\s*\(/i, name: "ENUM(...) column type" },
  { pattern: /\bFULLTEXT\b/i, name: "FULLTEXT index" },
  { pattern: /\bSTRAIGHT_JOIN\b|\bSQL_CALC_FOUND_ROWS\b/i, name: "MySQL optimizer hints" },
];

function parseResultSetText(raw: string): { columns: string[]; rows: Record<string, unknown>[] } {
  const trimmed = raw.trim();
  if (!trimmed) throw new ClientToolError("EMPTY_RESULT_SET", runtimeT("sqlTools.errors.emptyResultSet"));
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new ClientToolError("INVALID_RESULT_SET", runtimeT("sqlTools.errors.invalidResultSet"));
    }
    if (!Array.isArray(parsed) || parsed.some((row) => row === null || typeof row !== "object" || Array.isArray(row))) {
      throw new ClientToolError("INVALID_RESULT_SET", runtimeT("sqlTools.errors.invalidResultSet"));
    }
    const rows = parsed as Record<string, unknown>[];
    const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    return { columns, rows };
  }
  // Console grids have borders or a header separator. Leave quoted CSV/TSV intact for the shared parser.
  const lines = trimmed.split(/\r?\n/);
  const isBorder = (line: string) => /^[+\-|=\s]+$/.test(line) && /[-=]/.test(line);
  const isFooter = (line: string) => /^\(\d+\s+rows?\)$/i.test(line);
  const isGrid =
    lines[0].startsWith("|") ||
    isBorder(lines[0]) ||
    (isBorder(lines[1] ?? "") && (lines[0].includes("|") || isFooter(lines.at(-1) ?? "")));
  const gridRows = isGrid
    ? lines
        .map((line) => line.trim())
        .filter((line) => line && !isBorder(line) && !isFooter(line))
        .map((line) =>
          line
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((cell) => cell.trim()),
        )
    : parseCsv(raw)[0];
  const [columns, ...records] = gridRows;
  if (!columns) throw new ClientToolError("INVALID_RESULT_SET", runtimeT("sqlTools.errors.invalidResultSet"));
  return {
    columns,
    rows: records.map((cells) => Object.fromEntries(columns.map((column, index) => [column, cells[index] ?? ""]))),
  };
}

export const PRACTICE_EXERCISES = [
  {
    id: "shop-top-customers",
    title: "Total paid spend per customer",
    sampleDatabase: "shop" as const,
    prompt: "Return each customer's full_name and total_spent for orders with status = 'paid', ordered by total_spent DESC.",
    expectedQuery:
      "SELECT c.full_name, SUM(o.total_amount) AS total_spent FROM customers c JOIN orders o ON o.customer_id = c.id WHERE o.status = 'paid' GROUP BY c.full_name ORDER BY total_spent DESC;",
  },
  {
    id: "shop-no-orders",
    title: "Customers with zero orders",
    sampleDatabase: "shop" as const,
    prompt: "Return full_name of customers who have no matching rows in orders, ordered by full_name ASC.",
    expectedQuery:
      "SELECT c.full_name FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.id IS NULL ORDER BY c.full_name ASC;",
  },
  {
    id: "hr-dept-avg",
    title: "Average salary by department",
    sampleDatabase: "hr" as const,
    prompt: "Return department name and average salary (as avg_salary) for each department, ordered by avg_salary DESC.",
    expectedQuery:
      "SELECT d.name, AVG(e.salary) AS avg_salary FROM departments d JOIN employees e ON e.department_id = d.id GROUP BY d.name ORDER BY avg_salary DESC;",
  },
];

export const playgroundTools: Record<string, SqlTool> = {
  "sql-query-playground": fromSqlText(
    (source, opts, signal) => {
      const sample = opts.choice("sampleDatabase", ["shop", "hr", "empty"] as const, "shop");
      const maxRows = opts.int("maxRows", 100, 1, MAX_PLAYGROUND_ROWS);
      return runSqliteInMemory(source, sample, maxRows, signal);
    },
    [
      { name: "sampleDatabase", type: "select", default: "shop", options: [{ value: "shop" }, { value: "hr" }, { value: "empty" }] },
      { name: "maxRows", type: "number", default: 100, min: 1, max: MAX_PLAYGROUND_ROWS },
    ],
  ),

  "postgresql-playground": fromSqlText(
    (source, opts, signal) => {
      const sample = opts.choice("sampleDatabase", ["shop", "hr", "empty"] as const, "shop");
      const maxRows = opts.int("maxRows", 100, 1, MAX_PLAYGROUND_ROWS);
      return runPostgresInMemory(source, sample, maxRows, signal);
    },
    [
      { name: "sampleDatabase", type: "select", default: "shop", options: [{ value: "shop" }, { value: "hr" }, { value: "empty" }] },
      { name: "maxRows", type: "number", default: 100, min: 1, max: MAX_PLAYGROUND_ROWS },
    ],
  ),

  "mysql-playground": fromSqlText(
    async (source, opts, signal) => {
      const sample = opts.choice("sampleDatabase", ["shop", "hr", "empty"] as const, "shop");
      const maxRows = opts.int("maxRows", 100, 1, MAX_PLAYGROUND_ROWS);
      assertSandboxSafe(source, "mysql");
      // 1. Real MySQL grammar validation via node-sql-parser
      const parsed = await parseSqlScript(source, "mysql");
      if (!parsed.valid) {
        const first = parsed.diagnostics[0];
        throw new ClientToolError(
          "MYSQL_SYNTAX_ERROR",
          `${first.message}${first.line ? ` (line ${first.line}, col ${first.column ?? 1})` : ""}`,
        );
      }
      // 2. Reject MySQL-only constructs loudly instead of faking results
      for (const rule of UNSUPPORTED_MYSQL_SUBSET_PATTERNS) {
        if (rule.pattern.test(source)) {
          throw new ClientToolError(
            "UNSUPPORTED_MYSQL_SUBSET",
            runtimeT("sqlTools.errors.unsupportedMysqlSubset", { construct: rule.name }),
          );
        }
      }
      // 3. Execute compatible SQL subset on isolated SQLite WASM with unmistakable disclosure
      const normalized = source.replace(/`([^`]+)`/g, '"$1"');
      const res = await runSqliteInMemory(normalized, sample, maxRows, signal);
      return {
        ...res,
        engine: "MySQL syntax check (node-sql-parser MySQL) + SQLite-compatible subset runner (sql.js WASM)",
        compatibilityBanner:
          "COMPATIBILITY MODE: No real MySQL WebAssembly engine exists for browsers. Your SQL was validated with the MySQL grammar and executed on a compatible SQL subset via in-memory SQLite (sql.js). MySQL-specific features (SHOW, DESCRIBE, ENGINE=, AUTO_INCREMENT, ENUM, ON DUPLICATE KEY UPDATE, stored routines, InnoDB locking) are rejected rather than faked.",
        unsupportedBehaviors: UNSUPPORTED_MYSQL_SUBSET_PATTERNS.map((p) => p.name),
      };
    },
    [
      { name: "sampleDatabase", type: "select", default: "shop", options: [{ value: "shop" }, { value: "hr" }, { value: "empty" }] },
      { name: "maxRows", type: "number", default: 100, min: 1, max: MAX_PLAYGROUND_ROWS },
    ],
  ),

  "sqlite-playground": fromSqlText(
    (source, opts, signal) => {
      const sample = opts.choice("sampleDatabase", ["shop", "hr", "empty"] as const, "shop");
      const maxRows = opts.int("maxRows", 100, 1, MAX_PLAYGROUND_ROWS);
      return runSqliteInMemory(source, sample, maxRows, signal);
    },
    [
      { name: "sampleDatabase", type: "select", default: "shop", options: [{ value: "shop" }, { value: "hr" }, { value: "empty" }] },
      { name: "maxRows", type: "number", default: 100, min: 1, max: MAX_PLAYGROUND_ROWS },
    ],
  ),

  "sql-query-result-viewer": fromSqlText((source) => {
    const parsed = parseResultSetText(source);
    return {
      columns: parsed.columns,
      rowCount: parsed.rows.length,
      rows: parsed.rows,
    };
  }),

  "sql-query-result-comparison": fromSqlText(
    (source, opts) => {
      const other = opts.str("other", "") ?? "";
      const ignoreRowOrder = opts.bool("ignoreRowOrder", true);
      const a = parseResultSetText(source);
      const b = parseResultSetText(other);
      const canon = (r: Record<string, unknown>) =>
        JSON.stringify(
          Object.keys(r)
            .sort()
            .map((k) => [k, r[k]]),
        );
      const aKeys = a.rows.map(canon);
      const bKeys = b.rows.map(canon);
      const unmatched = (rows: Record<string, unknown>[], keys: string[], otherKeys: string[]) => {
        const counts = new Map<string, number>();
        for (const key of otherKeys) counts.set(key, (counts.get(key) ?? 0) + 1);
        return rows.filter((_, index) => {
          const key = keys[index];
          const remaining = counts.get(key) ?? 0;
          if (remaining === 0) return true;
          counts.set(key, remaining - 1);
          return false;
        });
      };
      const onlyInFirst = unmatched(a.rows, aKeys, bKeys);
      const onlyInSecond = unmatched(b.rows, bKeys, aKeys);
      const equal = ignoreRowOrder
        ? onlyInFirst.length === 0 && onlyInSecond.length === 0 && a.rows.length === b.rows.length
        : JSON.stringify(aKeys) === JSON.stringify(bKeys);
      return {
        equal,
        firstRowCount: a.rows.length,
        secondRowCount: b.rows.length,
        columnsMatch: JSON.stringify(a.columns) === JSON.stringify(b.columns),
        onlyInFirst,
        onlyInSecond,
      };
    },
    [sqlOtherOpt, { name: "ignoreRowOrder", type: "boolean", default: true }],
  ),

  "sql-test-case-generator": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const schema = parseSchemaDdl(source, dialect);
      if (schema.tables.length === 0) throw new ClientToolError("NO_DDL_TABLES", runtimeT("sqlTools.errors.noDdlTables"));
      const lines = [
        `-- Read-only constraint checks (${dialect}). Each violations count should be zero.`,
        "-- Data checks inspect existing rows. SQLite also checks the declared constraints on empty tables.",
        dialect === "sqlserver"
          ? "BEGIN TRANSACTION;"
          : dialect === "oracle"
            ? "SET TRANSACTION READ ONLY;"
            : dialect === "sqlite" || dialect === "postgresql"
              ? "BEGIN;"
              : "START TRANSACTION;",
      ];
      for (const tbl of schema.tables) {
        const qT = [tbl.schema, tbl.name]
          .filter((part): part is string => part !== undefined)
          .map((part) => quoteIdent(part, dialect))
          .join(".");
        lines.push(`SELECT COUNT(*) AS initial_count FROM ${qT};`);
        const literal = (value: string) => quoteLiteral(value, dialect);
        const check = (label: string, from: string) =>
          lines.push(`SELECT ${literal(label)} AS test_case, COUNT(*) AS violations FROM ${from};`);
        const args = tbl.schema ? `${literal(tbl.name)}, ${literal(tbl.schema)}` : literal(tbl.name);
        const info = `pragma_table_info(${args})`;
        for (const col of tbl.columns) {
          // A SQLite PRIMARY KEY can be nullable. Only an explicit declaration implies a NOT NULL check here.
          if (col.nullable || (dialect === "sqlite" && col.primaryKey && !col.explicitNotNull)) continue;
          const label = `${qT}.${col.name} NOT NULL`;
          check(label, `${qT} WHERE ${quoteIdent(col.name, dialect)} IS NULL`);
          if (dialect === "sqlite") {
            lines.push(
              `SELECT ${literal(label + " declaration")} AS test_case, 1 - COUNT(*) AS violations`,
              `FROM ${info} WHERE name = ${literal(col.name)} COLLATE NOCASE AND "notnull" = 1;`,
            );
          }
        }
        if (tbl.primaryKey.length) {
          const keys = tbl.primaryKey.map((key) => quoteIdent(key, dialect));
          const nonNull = keys.map((key) => `${key} IS NOT NULL`).join(" AND ");
          check(
            `${qT} primary key uniqueness`,
            `(SELECT ${keys.join(", ")} FROM ${qT} WHERE ${nonNull} GROUP BY ${keys.join(", ")} HAVING COUNT(*) > 1) duplicates`,
          );
          if (dialect === "sqlite") {
            const positions = tbl.primaryKey.map((key, i) => `(pk = ${i + 1} AND name = ${literal(key)} COLLATE NOCASE)`);
            lines.push(
              `SELECT ${literal(qT + " primary key declaration")} AS test_case,`,
              `  CASE WHEN COUNT(*) = ${keys.length} AND COUNT(CASE WHEN ${positions.join(" OR ")} THEN 1 END) = ${keys.length}`,
              `  THEN 0 ELSE 1 END AS violations FROM ${info} WHERE pk > 0;`,
            );
          }
        }
      }
      lines.push("ROLLBACK;");
      return sqlText(lines.join("\n"), "sql-tests.sql", { dialect, tables: schema.tables.length });
    },
    [dialectOpt()],
  ),

  "sql-database-seed-generator": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const schema = parseSchemaDdl(source, dialect);
      if (schema.tables.length === 0) throw new ClientToolError("NO_DDL_TABLES", runtimeT("sqlTools.errors.noDdlTables"));
      const lines = [`-- Idempotent seed script (${dialect})`, "BEGIN;"];
      // Parents first so foreign keys resolve; every key column is seeded with 1 so child rows reference the parent row.
      const tableNames = new Set(schema.tables.map((t) => t.name.toLowerCase()));
      const ordered: typeof schema.tables = [];
      const placed = new Set<string>();
      const remaining = [...schema.tables];
      while (remaining.length > 0) {
        const idx = remaining.findIndex((t) =>
          t.foreignKeys.every((fk) => {
            const ref = fk.refTable.toLowerCase();
            return ref === t.name.toLowerCase() || placed.has(ref) || !tableNames.has(ref);
          }),
        );
        const [next] = remaining.splice(idx === -1 ? 0 : idx, 1);
        ordered.push(next);
        placed.add(next.name.toLowerCase());
      }
      const intTypes = ["integer", "bigint", "smallint", "serial", "bigserial"];
      for (const tbl of ordered) {
        const qT = quoteQualified(tbl.name, dialect);
        const qCols = tbl.columns.map((c) => quoteIdent(c.name, dialect)).join(", ");
        const sampleVals = tbl.columns.map((c, idx) => {
          const isFk = tbl.foreignKeys.some((f) => f.columns.some((fc) => fc.toLowerCase() === c.name.toLowerCase()));
          if (c.canonicalType === "boolean") return dialect === "sqlite" || dialect === "sqlserver" ? "1" : "TRUE";
          if (intTypes.includes(c.canonicalType)) return c.primaryKey || isFk ? "1" : String(idx + 1);
          if (["decimal", "float", "double"].includes(c.canonicalType)) return String(idx + 1);
          switch (c.canonicalType) {
            case "date":
              return "'2026-01-01'";
            case "time":
              return "'00:00:00'";
            case "timestamp":
            case "timestamptz":
              return "'2026-01-01 00:00:00'";
            case "uuid":
              return "'00000000-0000-4000-8000-000000000001'";
            case "json":
              return "'{}'";
            default:
              return c.enumValues?.[0] ? quoteLiteral(c.enumValues[0], dialect) : `'seed_${c.name}_1'`;
          }
        });
        const suffix = dialect === "postgresql" || dialect === "sqlite" ? " ON CONFLICT DO NOTHING" : "";
        lines.push(`INSERT INTO ${qT} (${qCols}) VALUES (${sampleVals.join(", ")})${suffix};`);
      }
      lines.push("COMMIT;");
      return sqlText(lines.join("\n"), "seed.sql", { dialect, tables: schema.tables.length });
    },
    [dialectOpt()],
  ),

  "sql-migration-validator": fromSqlText(
    async (source, opts, signal) => {
      const engine = opts.choice("engine", ["sqlite", "postgresql"] as const, "sqlite");
      assertSandboxSafe(source, engine);
      const slices = splitSqlStatements(source, engine);
      const warnings: string[] = [];
      for (const s of slices) {
        if (s.kind === "DROP" || s.kind === "TRUNCATE")
          warnings.push(`Statement ${s.index} (line ${s.startLine}) is destructive (${s.kind}).`);
        if (s.kind === "ALTER" && /\bNOT\s+NULL\b/i.test(s.text) && !/\bDEFAULT\b/i.test(s.text)) {
          warnings.push(`Statement ${s.index}: Adding NOT NULL without DEFAULT fails on non-empty tables.`);
        }
      }
      try {
        const run = engine === "postgresql" ? runPostgresInMemory : runSqliteInMemory;
        const execResult = await run(source, "empty", 50, signal);
        return {
          engine: execResult.engine,
          valid: true,
          statementsExecuted: execResult.statementsExecuted,
          warnings,
          sandboxPolicy: execResult.sandboxPolicy,
        };
      } catch (err) {
        // A stopped run says nothing about the script, so it is not reported as invalid.
        if (isPlaygroundStop(err)) throw err;
        return {
          engine,
          valid: false,
          error: err instanceof Error ? err.message : String(err),
          warnings,
        };
      }
    },
    [{ name: "engine", type: "select", default: "sqlite", options: [{ value: "sqlite" }, { value: "postgresql" }] }],
  ),

  "sql-rollback-script-generator": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const schema = parseSchemaDdl(source, dialect);
      const slices = splitSqlStatements(source, dialect);
      const down: string[] = ["-- Generated rollback draft — review carefully before running in production!"];
      for (const ix of [...schema.indexes].reverse()) {
        down.push(
          dialect === "mysql" || dialect === "mariadb" || dialect === "sqlserver"
            ? `DROP INDEX ${quoteIdent(ix.name, dialect)} ON ${quoteQualified(ix.table, dialect)};`
            : `DROP INDEX IF EXISTS ${quoteIdent(ix.name, dialect)};`,
        );
      }
      for (const v of [...schema.views].reverse()) {
        down.push(`DROP ${v.materialized ? "MATERIALIZED " : ""}VIEW IF EXISTS ${quoteQualified(v.name, dialect)};`);
      }
      for (const s of [...slices].reverse()) {
        const sig = significantTokens(s.tokens);
        if (s.kind === "ALTER" && sig[1]?.upper === "TABLE" && sig[3]?.upper === "ADD") {
          const tbl = sig[2].value;
          const colIdx = sig[4]?.upper === "COLUMN" ? 5 : 4;
          if (sig[colIdx] && !["CONSTRAINT", "PRIMARY", "FOREIGN", "UNIQUE", "CHECK"].includes(sig[colIdx].upper)) {
            down.push(`ALTER TABLE ${quoteQualified(tbl, dialect)} DROP COLUMN ${quoteIdent(sig[colIdx].value, dialect)};`);
          }
        }
      }
      for (const t of [...schema.tables].reverse()) {
        down.push(`DROP TABLE IF EXISTS ${quoteQualified(t.name, dialect)};`);
      }
      return sqlText(down.join("\n"), "rollback.sql", { dialect, rollbackStatements: down.length - 1 });
    },
    [dialectOpt()],
  ),

  "sql-transaction-simulator": fromSqlText(
    async (source, opts, signal) => {
      const action = opts.choice("finalAction", ["COMMIT", "ROLLBACK"] as const, "ROLLBACK");
      assertSandboxSafe(source, "sqlite");
      try {
        const slices = splitSqlStatements(source, "sqlite");
        const statements = slices.filter((s) => !["BEGIN", "COMMIT", "ROLLBACK"].includes(s.kind)).map((s) => s.text);
        const { before, inside, after } = await runPlaygroundJob(
          { kind: "transaction", seed: SAMPLE_SCHEMAS.shop.sqlite, statements, finalAction: action },
          signal,
        );
        return {
          engine: ENGINES.sqlite.label,
          finalAction: action,
          statementsSimulated: slices.length,
          beforeTransaction: before,
          insideTransaction: inside,
          afterFinalAction: after,
        };
      } catch (err) {
        if (isPlaygroundStop(err)) throw err;
        throw new ClientToolError("TX_SIM_ERROR", err instanceof Error ? err.message : String(err));
      }
    },
    [{ name: "finalAction", type: "select", default: "ROLLBACK", options: [{ value: "ROLLBACK" }, { value: "COMMIT" }] }],
  ),

  "sql-join-visualizer": fromSqlForm(
    async (opts, signal) => {
      const joinType = opts.choice("joinType", ["INNER", "LEFT", "RIGHT", "FULL OUTER", "CROSS"] as const, "LEFT");
      const query =
        joinType === "CROSS"
          ? "SELECT c.id AS customer_id, c.full_name, o.id AS order_id, o.total_amount FROM customers c CROSS JOIN orders o ORDER BY c.id, o.id;"
          : `SELECT c.id AS customer_id, c.full_name, o.id AS order_id, o.total_amount FROM customers c ${joinType} JOIN orders o ON c.id = o.customer_id ORDER BY c.id, o.id;`;
      const result = await runSqliteInMemory(query, "shop", 100, signal);
      return {
        joinType,
        executedSql: query,
        columns: result.columns,
        rowCount: result.rowCount,
        matchedRows: result.rows.filter((r) => r.customer_id !== null && r.order_id !== null).length,
        unmatchedRows: result.rows.filter((r) => r.customer_id === null || r.order_id === null).length,
        rows: result.rows,
      };
    },
    [
      {
        name: "joinType",
        type: "select",
        default: "LEFT",
        options: [{ value: "INNER" }, { value: "LEFT" }, { value: "RIGHT" }, { value: "FULL OUTER" }, { value: "CROSS" }],
      },
    ],
  ),

  "sql-window-function-visualizer": fromSqlForm(
    async (opts, signal) => {
      const fn = opts.choice("windowFunction", ["ROW_NUMBER", "RANK", "DENSE_RANK", "SUM", "AVG"] as const, "ROW_NUMBER");
      const expr = fn === "SUM" || fn === "AVG" ? `${fn}(total_amount)` : `${fn}()`;
      const query = `SELECT id, customer_id, total_amount, ${expr} OVER (PARTITION BY customer_id ORDER BY total_amount DESC) AS window_value FROM orders ORDER BY customer_id, window_value;`;
      const result = await runSqliteInMemory(query, "shop", 100, signal);
      return {
        windowFunction: fn,
        executedSql: query,
        columns: result.columns,
        rowCount: result.rowCount,
        rows: result.rows,
      };
    },
    [
      {
        name: "windowFunction",
        type: "select",
        default: "ROW_NUMBER",
        options: [{ value: "ROW_NUMBER" }, { value: "RANK" }, { value: "DENSE_RANK" }, { value: "SUM" }, { value: "AVG" }],
      },
    ],
  ),

  "sql-query-execution-visualizer": fromSqlText(
    async (source, opts, signal) => {
      const sample = opts.choice("sampleDatabase", ["shop", "hr"] as const, "shop");
      const sig = significantTokens(splitSqlStatements(source, "sqlite")[0]?.tokens ?? []);
      const has = (kw: string) => sig.some((t) => t.upper === kw);
      const phases = [
        { step: 1, clause: "FROM / JOIN", present: has("FROM"), role: "Resolves base tables and joins input row sets." },
        { step: 2, clause: "WHERE", present: has("WHERE"), role: "Filters individual rows before grouping." },
        { step: 3, clause: "GROUP BY", present: has("GROUP"), role: "Buckets remaining rows into aggregate groups." },
        { step: 4, clause: "HAVING", present: has("HAVING"), role: "Filters aggregated groups." },
        { step: 5, clause: "SELECT / WINDOW", present: has("SELECT"), role: "Evaluates expressions and window functions." },
        { step: 6, clause: "DISTINCT", present: has("DISTINCT"), role: "Removes duplicate projected rows." },
        { step: 7, clause: "ORDER BY", present: has("ORDER"), role: "Sorts final output rows." },
        { step: 8, clause: "LIMIT / OFFSET", present: has("LIMIT") || has("FETCH"), role: "Slices the requested page of rows." },
      ];
      const exec = await runSqliteInMemory(source, sample, 50, signal);
      return {
        engine: exec.engine,
        logicalExecutionOrder: phases.filter((p) => p.present),
        columns: exec.columns,
        rowCount: exec.rowCount,
        rows: exec.rows,
      };
    },
    [{ name: "sampleDatabase", type: "select", default: "shop", options: [{ value: "shop" }, { value: "hr" }] }],
  ),

  "sql-practice-exercises": fromSqlText(
    async (source, opts, signal) => {
      const exerciseId = opts.choice("exerciseId", ["shop-top-customers", "shop-no-orders", "hr-dept-avg"] as const, "shop-top-customers");
      const ex = PRACTICE_EXERCISES.find((e) => e.id === exerciseId)!;
      const actual = await runSqliteInMemory(source, ex.sampleDatabase, 100, signal);
      const expected = await runSqliteInMemory(ex.expectedQuery, ex.sampleDatabase, 100, signal);
      const passed = JSON.stringify(actual.rows) === JSON.stringify(expected.rows);
      return {
        exerciseId: ex.id,
        title: ex.title,
        prompt: ex.prompt,
        sampleDatabase: ex.sampleDatabase,
        passed,
        expectedRowCount: expected.rowCount,
        actualRowCount: actual.rowCount,
        actualRows: actual.rows,
        expectedRows: expected.rows,
      };
    },
    [
      {
        name: "exerciseId",
        type: "select",
        default: "shop-top-customers",
        options: PRACTICE_EXERCISES.map((e) => ({ value: e.id, label: e.title })),
      },
    ],
  ),
};
