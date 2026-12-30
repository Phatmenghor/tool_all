/* Round-trip conversion, dialect translation with conversion reports, and compilable model generator tests. */
import { describe, expect, it } from "vitest";
import { FileOut, TextOut } from "../../shared/report";
import { convertSqlDialect } from "../tools/dialect";
import { SQL_TOOLS } from "..";

const SAMPLE_DDL = `CREATE TABLE customers (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE orders (
  id BIGINT PRIMARY KEY,
  customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  total_amount NUMERIC(12,2) NOT NULL,
  notes TEXT
);`;

const SAMPLE_INSERT = `INSERT INTO customers (id, email, full_name)
VALUES
  (1, 'sokha@example.com', 'Sokha Chan'),
  (2, 'dara@example.com', 'Dara Ly');`;

describe("SQL dialect converter and explicit conversion reports", () => {
  it("converts PostgreSQL DDL and DML to MySQL with backtick quotes and AUTO_INCREMENT", () => {
    const res = convertSqlDialect(SAMPLE_DDL, "postgresql", "mysql", "8.4");
    expect(res.sql).toContain("`customers`");
    expect(res.sql).toContain("AUTO_INCREMENT");
    expect(res.sql).toContain("TINYINT(1)");
  });

  it("flags unsupported features explicitly in conversionReport instead of silently faking SQL", () => {
    const pgOnly =
      "SELECT id, tags FROM items WHERE name ILIKE '%abc%' FULL OUTER JOIN other ON other.id = items.id;\nINSERT INTO items (id) VALUES (1) ON CONFLICT (id) DO NOTHING RETURNING id;";
    const res = convertSqlDialect(pgOnly, "postgresql", "mysql", "8.4");
    const features = res.conversionReport.issues.map((i) => i.feature);
    expect(features).toContain("ILIKE");
    expect(features).toContain("FULL OUTER JOIN");
    expect(features).toContain("ON CONFLICT upsert");
    expect(features).toContain("RETURNING clause");
    expect(res.conversionReport.errors).toBeGreaterThanOrEqual(3);
  });

  it("rewrites LIMIT to OFFSET/FETCH for SQL Server and TOP to LIMIT leaving SQL Server", () => {
    const toMssql = convertSqlDialect("SELECT id FROM orders ORDER BY id LIMIT 15 OFFSET 30;", "postgresql", "sqlserver", "2022");
    expect(toMssql.sql).toContain("OFFSET 30 ROWS FETCH NEXT 15 ROWS ONLY");

    const fromMssql = convertSqlDialect("SELECT TOP 10 [id], [name] FROM [dbo].[users];", "sqlserver", "postgresql", "17");
    expect(fromMssql.sql).toContain('"id"');
    expect(fromMssql.sql).toContain("LIMIT 10");
  });
});

describe("SQL format conversions and round-trips", () => {
  it("converts SQL INSERTs to JSON, XML, YAML, CSV (with formula protection), Markdown, HTML, and Excel round-trip", async () => {
    const jsonOut = (await SQL_TOOLS["sql-to-json"].run({ text: SAMPLE_INSERT, options: {} })) as TextOut;
    expect(JSON.parse(jsonOut.text)).toHaveLength(2);

    const xmlOut = (await SQL_TOOLS["sql-to-xml"].run({ text: SAMPLE_INSERT, options: {} })) as TextOut;
    expect(xmlOut.text).toContain("<customers>");
    expect(xmlOut.text).toContain("Sokha Chan");

    const yamlOut = (await SQL_TOOLS["sql-to-yaml"].run({ text: SAMPLE_INSERT, options: {} })) as TextOut;
    expect(yamlOut.text).toContain("sokha@example.com");

    const csvOut = (await SQL_TOOLS["sql-to-csv"].run({
      text: "INSERT INTO t (id, note) VALUES (1, '=CMD()');",
      options: { protectFormulas: true },
    })) as TextOut;
    expect(csvOut.text).toContain("'=CMD()");

    const excelOut = (await SQL_TOOLS["sql-to-excel"].run({ text: SAMPLE_INSERT, options: {} })) as FileOut;
    expect(excelOut.filename).toBe("customers.xlsx");
    const file = new File([await excelOut.blob.arrayBuffer()], "customers.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const backToSql = (await SQL_TOOLS["excel-to-sql"].run({ text: "", files: [file], options: { dialect: "postgresql" } })) as TextOut;
    expect(backToSql.text).toContain("CREATE TABLE");
    expect(backToSql.text).toContain("sokha@example.com");
  });

  it("round-trips SQL <-> DBML and SQL <-> Prisma Schema", async () => {
    const dbml = (await SQL_TOOLS["sql-to-dbml"].run({ text: SAMPLE_DDL, options: {} })) as TextOut;
    expect(dbml.text).toContain("Table customers");
    expect(dbml.text).toContain("Ref: orders.customer_id > customers.id");
    const backFromDbml = (await SQL_TOOLS["dbml-to-sql"].run({ text: dbml.text, options: { dialect: "postgresql" } })) as TextOut;
    expect(backFromDbml.text).toContain('CREATE TABLE "customers"');
    expect(backFromDbml.text).toContain("FOREIGN KEY");

    const prisma = (await SQL_TOOLS["sql-to-prisma-schema"].run({ text: SAMPLE_DDL, options: {} })) as TextOut;
    expect(prisma.text).toContain("model Customers");
    expect(prisma.text).toContain('@@map("customers")');
    const backFromPrisma = (await SQL_TOOLS["prisma-schema-to-sql"].run({ text: prisma.text, options: { dialect: "mysql" } })) as TextOut;
    expect(backFromPrisma.text).toContain("CREATE TABLE `customers`");
  });

  it("generates schema-aware models across all 8 languages", async () => {
    const slugs = [
      ["sql-to-java-entity", "public class Customers"],
      ["sql-to-java-dto", "public record CustomersDto"],
      ["sql-to-typescript", "export interface Customers"],
      ["sql-to-python-model", "@dataclass"],
      ["sql-to-c-sharp-model", "public class Customers"],
      ["sql-to-kotlin-model", "data class Customers"],
      ["sql-to-go-struct", "type Customers struct"],
      ["sql-to-php-model", "class Customers"],
    ] as const;
    for (const [slug, marker] of slugs) {
      const out = (await SQL_TOOLS[slug].run({ text: SAMPLE_DDL, options: { dialect: "postgresql" } })) as TextOut;
      expect(out.text, slug).toContain(marker);
    }
  });
});
