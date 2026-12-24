/* Deep behavioral tests across formatting, validation, data generation, design, administration, and playground tools. */
import { describe, expect, it } from "vitest";
import { TextOut } from "../../shared/report";
import { SQL_TOOLS } from "..";

const SHOP_DDL = `CREATE TABLE customers (
  id BIGINT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL
);
CREATE TABLE orders (
  id BIGINT PRIMARY KEY,
  customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  total_amount NUMERIC(12,2) NOT NULL
);
CREATE INDEX idx_orders_customer ON orders (customer_id);`;

describe("Formatting, editing, and validation engines", () => {
  it("formats, minifies, splits, extracts, and converts keyword case accurately", async () => {
    const min = (await SQL_TOOLS["sql-minifier"].run({
      text: "-- note\nSELECT id,\n  email\nFROM customers\nWHERE id = 1;",
      options: { dialect: "postgresql", keepComments: false },
    })) as TextOut;
    expect(min.text).toBe("SELECT id, email FROM customers WHERE id = 1;");

    const cased = (await SQL_TOOLS["sql-keyword-case-converter"].run({
      text: "select id from customers where active = true;",
      options: { dialect: "postgresql", keywordCase: "upper" },
    })) as TextOut;
    expect(cased.text).toContain("SELECT id FROM customers WHERE active = TRUE;");

    const split = (await SQL_TOOLS["sql-query-splitter"].run({
      text: "SELECT 1; INSERT INTO t VALUES ('a;b'); DELETE FROM t WHERE id = 1;",
      options: { dialect: "postgresql" },
    })) as { totalStatements: number };
    expect(split.totalStatements).toBe(3);

    const extracted = (await SQL_TOOLS["sql-statement-extractor"].run({
      text: `${SHOP_DDL}\nSELECT * FROM orders;`,
      options: { dialect: "postgresql", statementType: "SELECT" },
    })) as TextOut;
    expect(extracted.text).toBe("SELECT * FROM orders;");
  });

  it("detects schema dependencies, cycles, MySQL 5.7 incompatibilities, and lint issues", async () => {
    const deps = (await SQL_TOOLS["sql-dependency-analyzer"].run({
      text: SHOP_DDL,
      options: { dialect: "postgresql" },
    })) as { hasCycles: boolean; creationOrder: string[] };
    expect(deps.hasCycles).toBe(false);
    expect(deps.creationOrder.indexOf("customers")).toBeLessThan(deps.creationOrder.indexOf("orders"));

    const compat57 = (await SQL_TOOLS["sql-compatibility-checker"].run({
      text: "WITH RECURSIVE r AS (SELECT 1) SELECT ROW_NUMBER() OVER () FROM r;",
      options: { targetDialect: "mysql", targetVersion: "5.7" },
    })) as { compatible: boolean; issues: { code: string }[] };
    expect(compat57.compatible).toBe(false);
    expect(compat57.issues.map((i) => i.code)).toContain("COMPAT_MYSQL57_CTE");
    expect(compat57.issues.map((i) => i.code)).toContain("COMPAT_MYSQL57_WINDOW");

    const lint = (await SQL_TOOLS["sql-linter"].run({
      text: "select * from orders limit 5;\nDELETE FROM sessions;",
      options: { dialect: "postgresql" },
    })) as { findings: { code: string }[] };
    const codes = lint.findings.map((f) => f.code);
    expect(codes).toContain("LINT_SELECT_STAR");
    expect(codes).toContain("LINT_UNBOUNDED_DML");
    expect(codes).toContain("LINT_LIMIT_WITHOUT_ORDER");
  });
});

describe("Data generation, design, ER diagrams, and normalization", () => {
  it("generates deterministic Khmer locale FK-consistent sample data", async () => {
    const run1 = (await SQL_TOOLS["sql-sample-data-generator"].run({
      text: SHOP_DDL,
      options: { dialect: "postgresql", rows: 3, seed: 42, locale: "kh" },
    })) as TextOut;
    const run2 = (await SQL_TOOLS["sql-sample-data-generator"].run({
      text: SHOP_DDL,
      options: { dialect: "postgresql", rows: 3, seed: 42, locale: "kh" },
    })) as TextOut;
    expect(run1.text).toBe(run2.text);
    expect(run1.text).toMatch(/[\u1780-\u17ff]/);
    expect(run1.text.indexOf('INSERT INTO "customers"')).toBeLessThan(run1.text.indexOf('INSERT INTO "orders"'));
  });

  it("renders valid SVG ER diagram, diffs schemas with heuristic rename notes, and checks 2NF/3NF", async () => {
    const er = (await SQL_TOOLS["sql-er-diagram-generator"].run({
      text: SHOP_DDL,
      options: { dialect: "postgresql" },
    })) as { svg: string; mermaid: string; relationshipCount: number };
    expect(er.svg).toContain("<svg");
    expect(er.svg).toContain("customers");
    expect(er.mermaid).toContain("erDiagram");
    expect(er.relationshipCount).toBe(1);

    const migDiff = (await SQL_TOOLS["sql-migration-diff-generator"].run({
      text: "CREATE TABLE items (id INT PRIMARY KEY, label VARCHAR(50));",
      options: { other: "CREATE TABLE items (id INT PRIMARY KEY, title VARCHAR(50));", dialect: "postgresql" },
    })) as TextOut;
    expect(migDiff.text).toContain("HEURISTIC:");

    const norm = (await SQL_TOOLS["database-normalization-analyzer"].run({
      text: "CREATE TABLE order_lines (order_id BIGINT, product_id BIGINT, product_name VARCHAR(100), qty INT, PRIMARY KEY (order_id, product_id));",
      options: { dialect: "postgresql", functionalDependencies: "product_id -> product_name" },
    })) as { cannotInferNote: string; tables: { estimatedNormalForm: string; findings: string[] }[] };
    expect(norm.cannotInferNote).toContain("DDL alone");
    expect(norm.tables[0].estimatedNormalForm).toContain("violates 2NF");
  });
});

describe("Administration and extended playground tools", () => {
  it("analyzes PostgreSQL and MySQL server configs and generates PgBouncer / Docker Compose", async () => {
    const pgConf = (await SQL_TOOLS["postgresql-configuration-analyzer"].run({
      text: "ssl = off\npassword_encryption = md5\nfsync = off\nmax_connections = 900",
      options: {},
    })) as { passed: boolean; findingCount: number };
    expect(pgConf.passed).toBe(false);
    expect(pgConf.findingCount).toBeGreaterThanOrEqual(4);

    const pgb = (await SQL_TOOLS["pgbouncer-configuration-generator"].run({
      text: "",
      options: { databaseName: "app_db", poolMode: "transaction", defaultPoolSize: 20 },
    })) as TextOut;
    expect(pgb.text).toContain("auth_type = scram-sha-256");
    expect(pgb.text).toContain("pool_mode = transaction");

    const compose = (await SQL_TOOLS["database-docker-compose-generator"].run({
      text: "",
      options: { engine: "postgresql", serviceName: "pg", databaseName: "shop" },
    })) as TextOut;
    expect(compose.text).toContain("image: postgres:17-alpine");
    expect(compose.text).toContain("pg_isready");
  });

  it("simulates transactions (COMMIT vs ROLLBACK), validates migrations in WASM, and grades practice exercises", async () => {
    const rb = (await SQL_TOOLS["sql-transaction-simulator"].run({
      text: "UPDATE customers SET tier = 'platinum' WHERE id = 1;",
      options: { finalAction: "ROLLBACK" },
    })) as { insideTransaction: { tier: string }[]; afterFinalAction: { tier: string }[] };
    expect(rb.insideTransaction[0].tier).toBe("platinum");
    expect(rb.afterFinalAction[0].tier).toBe("gold");

    const cm = (await SQL_TOOLS["sql-transaction-simulator"].run({
      text: "UPDATE customers SET tier = 'platinum' WHERE id = 1;",
      options: { finalAction: "COMMIT" },
    })) as { afterFinalAction: { tier: string }[] };
    expect(cm.afterFinalAction[0].tier).toBe("platinum");

    const migPg = (await SQL_TOOLS["sql-migration-validator"].run({
      text: "CREATE TABLE wallets (id BIGINT PRIMARY KEY, balance NUMERIC(12,2) NOT NULL DEFAULT 0);",
      options: { engine: "postgresql" },
    })) as { valid: boolean };
    expect(migPg.valid).toBe(true);

    const exPass = (await SQL_TOOLS["sql-practice-exercises"].run({
      text: "SELECT c.full_name, SUM(o.total_amount) AS total_spent FROM customers c JOIN orders o ON o.customer_id = c.id WHERE o.status = 'paid' GROUP BY c.full_name ORDER BY total_spent DESC;",
      options: { exerciseId: "shop-top-customers" },
    })) as { passed: boolean };
    expect(exPass.passed).toBe(true);

    const exFail = (await SQL_TOOLS["sql-practice-exercises"].run({
      text: "SELECT full_name FROM customers;",
      options: { exerciseId: "shop-top-customers" },
    })) as { passed: boolean };
    expect(exFail.passed).toBe(false);
  });
});
