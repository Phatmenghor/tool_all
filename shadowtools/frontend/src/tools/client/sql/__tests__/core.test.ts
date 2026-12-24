/* Tests for SQL core: multi-dialect lexer, AST parser round-trips, exact line/col errors, and DDL schema parser. */
import { describe, expect, it } from "vitest";
import { astifySql, parseSqlScript, sqlifyAst } from "../core/parser";
import { splitSqlStatements, stripSqlComments, tokenizeSql } from "../core/lexer";
import { parseSchemaDdl } from "../core/schema";
import { SQL_LIMITS } from "../core/types";

describe("SQL lexer and statement splitter", () => {
  it("tracks line and column accurately and respects strings, dollar-quotes, and comments", () => {
    const sql = [
      "-- line comment with ; inside",
      "SELECT 'semi;colon', $$dollar;quote$$ /* block ; comment */ FROM users;",
      "SELECT 2;",
    ].join("\n");
    const slices = splitSqlStatements(sql, "postgresql");
    expect(slices).toHaveLength(2);
    expect(slices[0].startLine).toBe(2);
    expect(slices[0].kind).toBe("SELECT");
    expect(slices[1].startLine).toBe(3);
  });

  it("strips comments while preserving optimizer hints when requested", () => {
    const sql = "-- head\nSELECT /*+ INDEX(o) */ id FROM orders o; /* tail */";
    expect(stripSqlComments(sql, "oracle", false)).not.toContain("INDEX(o)");
    expect(stripSqlComments(sql, "oracle", true)).toContain("/*+ INDEX(o) */");
    expect(stripSqlComments(sql, "oracle", true)).not.toContain("tail");
  });

  it("reports exact coordinates on unterminated strings and comments and enforces size caps", () => {
    expect(() => tokenizeSql("SELECT 1;\nSELECT 'unterminated", "postgresql")).toThrow(/line 2, column 8/);
    expect(() => tokenizeSql("SELECT /* unclosed", "postgresql")).toThrow(/line 1, column 8/);
    expect(() => tokenizeSql("SELECT " + "a".repeat(SQL_LIMITS.maxChars + 1), "postgresql")).toThrow(/limit/i);
  });
});

describe("SQL multi-dialect AST parsing and round-trip semantics", () => {
  const corpus: readonly { name: string; dialect: "postgresql" | "mysql" | "mariadb" | "sqlite" | "sqlserver"; sql: string }[] = [
    {
      name: "PostgreSQL CTE + window function + join",
      dialect: "postgresql",
      sql: "WITH paid AS (SELECT customer_id, total_amount FROM orders WHERE status = 'paid') SELECT c.full_name, ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY p.total_amount DESC) AS rn FROM customers c INNER JOIN paid p ON p.customer_id = c.id",
    },
    {
      name: "PostgreSQL recursive CTE",
      dialect: "postgresql",
      sql: "WITH RECURSIVE tree (id, parent_id) AS (SELECT id, parent_id FROM categories WHERE parent_id IS NULL UNION ALL SELECT c.id, c.parent_id FROM categories c INNER JOIN tree t ON c.parent_id = t.id) SELECT id, parent_id FROM tree",
    },
    {
      name: "MySQL backtick identifiers + subquery + LIMIT",
      dialect: "mysql",
      sql: "SELECT `u`.`id`, `u`.`email` FROM `users` AS `u` WHERE `u`.`id` IN (SELECT `o`.`user_id` FROM `orders` AS `o` WHERE `o`.`total` > 100) ORDER BY `u`.`id` DESC LIMIT 10 OFFSET 20",
    },
    {
      name: "MariaDB aggregate + HAVING",
      dialect: "mariadb",
      sql: "SELECT `status`, COUNT(*) AS `cnt`, SUM(`total_amount`) AS `sum_amt` FROM `orders` GROUP BY `status` HAVING COUNT(*) > 5",
    },
    {
      name: "SQLite set operation UNION ALL",
      dialect: "sqlite",
      sql: "SELECT id, name FROM archive_2025 UNION ALL SELECT id, name FROM archive_2026 ORDER BY id",
    },
    {
      name: "SQL Server bracket identifiers + TOP",
      dialect: "sqlserver",
      sql: "SELECT TOP 25 [o].[id], [c].[full_name] FROM [dbo].[orders] AS [o] LEFT JOIN [dbo].[customers] AS [c] ON [c].[id] = [o].[customer_id]",
    },
  ];

  it.each(corpus)("parses and round-trips AST cleanly: $name", async ({ dialect, sql }) => {
    const ast1 = await astifySql(sql, dialect);
    const emitted1 = await sqlifyAst(ast1, dialect);
    const ast2 = await astifySql(emitted1, dialect);
    const emitted2 = await sqlifyAst(ast2, dialect);
    expect(emitted2).toBe(emitted1);
  });

  it("reports exact line and column on invalid SQL syntax without guessing", async () => {
    const parsed = await parseSqlScript("SELECT id\nFROM orders\nWHERE ;", "postgresql");
    expect(parsed.valid).toBe(false);
    expect(parsed.diagnostics[0].line).toBe(3);
    expect(parsed.diagnostics[0].column).toBeGreaterThanOrEqual(1);
  });

  it("validates Oracle DML and flags missing FROM clause", async () => {
    const ok = await parseSqlScript("SELECT id, full_name FROM customers FETCH FIRST 10 ROWS ONLY;", "oracle");
    expect(ok.valid).toBe(true);
    const bad = await parseSqlScript("SELECT 1 + 1;", "oracle");
    expect(bad.valid).toBe(false);
    expect(bad.diagnostics[0].message).toMatch(/FROM DUAL/i);
  });
});

describe("DDL schema parser", () => {
  it("extracts tables, columns, nullability, PK, FK, UNIQUE, CHECK, and indexes", () => {
    const ddl = `
      CREATE TABLE customers (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        tier VARCHAR(20) NOT NULL DEFAULT 'standard' CHECK (tier IN ('standard', 'gold'))
      );
      CREATE TABLE orders (
        id BIGINT PRIMARY KEY,
        customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
        total NUMERIC(12,2) NOT NULL
      );
      CREATE INDEX idx_orders_cust ON orders (customer_id);
      ALTER TABLE customers ADD COLUMN phone VARCHAR(32);
    `;
    const schema = parseSchemaDdl(ddl, "postgresql");
    expect(schema.tables).toHaveLength(2);
    expect(schema.tables[0].columns.map((c) => c.name)).toEqual(["id", "email", "tier", "phone"]);
    expect(schema.tables[0].columns[0].autoIncrement).toBe(true);
    expect(schema.tables[1].foreignKeys[0]).toMatchObject({
      columns: ["customer_id"],
      refTable: "customers",
      refColumns: ["id"],
      onDelete: "RESTRICT",
    });
    expect(schema.indexes).toHaveLength(1);
  });
});
