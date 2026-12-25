/* Regression tests for SQL bugs found by running generated SQL on real PostgreSQL and MySQL engines (docs/SQL_DATABASE_VERIFICATION.md). */
import { describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import { SQL_TOOLS } from "..";

const SHOP_DDL = `CREATE TABLE customers (
  id BIGINT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE orders (
  id BIGINT PRIMARY KEY,
  customer_id BIGINT NOT NULL REFERENCES customers(id),
  placed_on DATE NOT NULL,
  ref UUID NOT NULL
);`;

async function text(slug: string, source: string, options: Record<string, unknown>): Promise<string> {
  const res = (await SQL_TOOLS[slug].run({ text: source, options: { source, ...options } })) as TextOut;
  return res.text;
}

describe("SQL output verified on real database engines", () => {
  it("test data edge rows use values valid for the column type and foreign keys point at the parent edge row", async () => {
    const sql = await text("sql-test-data-generator", SHOP_DDL, { dialect: "postgresql" });
    expect(sql).toContain("'1970-01-01 00:00:00'");
    expect(sql).toContain("'00000000-0000-4000-8000-000000000000'");
    expect(sql).toContain("'1970-01-01'");
    const orderEdge = sql
      .split('INSERT INTO "orders"')[1]
      .split("\n")
      .filter((l) => l.includes("9999"));
    expect(orderEdge.join("")).toContain("(9999, 9999, ");
  });

  it("seed script seeds keys with 1, typed literals for dates and uuids, and parents before children", async () => {
    const sql = await text("sql-database-seed-generator", SHOP_DDL, { dialect: "postgresql" });
    expect(sql).not.toContain("seed_created_at_1");
    expect(sql).not.toContain("seed_placed_on_1");
    expect(sql).toContain("'2026-01-01'");
    expect(sql).toContain("'00000000-0000-4000-8000-000000000001'");
    expect(sql).toMatch(/INSERT INTO "orders" \([^)]*\) VALUES \(1, 1, /);
    expect(sql.indexOf('INSERT INTO "customers"')).toBeLessThan(sql.indexOf('INSERT INTO "orders"'));
  });

  it("dynamic search casts PostgreSQL parameters and never emits $n placeholders for MySQL", async () => {
    const pg = await text("dynamic-search-query-generator", "", { dialect: "postgresql", paramStyle: "dollar" });
    expect(pg).toContain("($1::text IS NULL OR");
    const my = await text("dynamic-search-query-generator", "", { dialect: "mysql", paramStyle: "dollar" });
    expect(my).not.toContain("$1");
    expect(my).toContain("(? IS NULL OR `name` LIKE ?)");
  });

  it("audit configuration uses a plugin that exists for the target MySQL-family engine", async () => {
    const my = await text("sql-audit-configuration-generator", "", { dialect: "mysql" });
    expect(my).toContain("audit_log");
    expect(my).not.toContain("server_audit");
    const maria = await text("sql-audit-configuration-generator", "", { dialect: "mariadb" });
    expect(maria).toContain("INSTALL SONAME 'server_audit';");
  });

  it("MySQL auto-increment keys are not emitted with a duplicated AUTO_INCREMENT attribute", async () => {
    const res = (await SQL_TOOLS["sql-dialect-converter"].run({
      text: "CREATE TABLE t (id BIGSERIAL PRIMARY KEY);",
      options: {
        source: "CREATE TABLE t (id BIGSERIAL PRIMARY KEY);",
        sourceDialect: "postgresql",
        targetDialect: "mysql",
        targetVersion: "8.4",
      },
    })) as unknown as { convertedSql: string };
    const sql = res.convertedSql;
    expect(sql).toContain("AUTO_INCREMENT");
    expect(sql).not.toContain("AUTO_INCREMENT AUTO_INCREMENT");
  });
});
