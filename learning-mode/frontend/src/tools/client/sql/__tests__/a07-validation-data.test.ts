import { execFileSync } from "node:child_process";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "sql-tools";
const sql = (slug: string, source = "", options: Record<string, unknown> = {}) =>
  run(category, slug, { source, dialect: "sqlite", ...options });
const sqlite = (source: string) =>
  execFileSync("sqlite3", ["-batch", "-bail", "-json", ":memory:"], {
    input: source,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
const rows = (source: string) => JSON.parse(sqlite(source));

kat(category, "sql-data-type-validator", "MySQL 8.4 VARCHAR syntax", async () => {
  // https://dev.mysql.com/doc/refman/8.4/en/string-type-syntax.html
  const output = await sql("sql-data-type-validator", "CREATE TABLE contact (label VARCHAR(20), invalid_label VARCHAR);", {
    dialect: "mysql",
  });
  expect(output).toMatchObject({
    valid: false,
    columnsCheckedCount: 2,
    columns: [
      { column: "label", valid: true },
      { column: "invalid_label", valid: false },
    ],
    findings: [{ code: "MISSING_VARCHAR_LENGTH", severity: "error" }],
  });
});

kat(category, "sql-constraint-validator", "SQLite DDL and hand-counted constraints", async () => {
  const valid = "CREATE TABLE t (id INTEGER, qty INTEGER, PRIMARY KEY (id), CHECK (qty >= 0));";
  const invalid = "CREATE TABLE t (id INTEGER, PRIMARY KEY (missing));";
  sqlite(valid);
  expect(() => sqlite(invalid)).toThrow(/no such column: missing/);
  expect(await sql("sql-constraint-validator", valid)).toMatchObject({
    valid: true,
    tablesChecked: 1,
    totalConstraints: 2,
    findings: [],
  });
  expect(await sql("sql-constraint-validator", invalid)).toMatchObject({
    valid: false,
    findings: [{ code: "UNKNOWN_PK_COLUMN", severity: "error" }],
  });
});

kat(category, "sql-schema-validator", "SQLite DDL with a duplicate column", async () => {
  const valid = "CREATE TABLE stock (id INTEGER PRIMARY KEY, qty INTEGER); CREATE INDEX by_qty ON stock(qty);";
  const invalid = "CREATE TABLE stock (id INTEGER PRIMARY KEY, qty INTEGER, qty TEXT);";
  sqlite(valid);
  expect(() => sqlite(invalid)).toThrow(/duplicate column name: qty/);
  expect(await sql("sql-schema-validator", valid)).toMatchObject({
    valid: true,
    tableCount: 1,
    indexCount: 1,
    viewCount: 0,
    findings: [],
  });
  expect(await sql("sql-schema-validator", invalid)).toMatchObject({
    valid: false,
    findings: expect.arrayContaining([expect.objectContaining({ code: "DUPLICATE_COLUMN" })]),
  });
});

kat(category, "sql-query-complexity-analyzer", "Hand-counted operations and weighted score", async () => {
  const source = "SELECT a.id FROM a JOIN b ON a.id=b.id WHERE b.id IN (SELECT id FROM c);";
  // One join adds 2 and one subquery adds 3 to the base of 1.
  expect(await sql("sql-query-complexity-analyzer", source)).toMatchObject({
    valid: true,
    complexityScore: 6,
    complexityBand: "moderate",
    breakdown: { joins: 1, subqueries: 1, ctes: 0, windowFns: 0, unions: 0, predicates: 1, maxDepth: 1 },
  });
});

kat(category, "sql-compatibility-checker", "SQLite parser rejects PostgreSQL cast syntax", async () => {
  const standard = "SELECT CAST('12' AS INTEGER) AS n;";
  const postgres = "SELECT '12'::INTEGER AS n;";
  expect(rows(standard)).toEqual([{ n: 12 }]);
  expect(() => sqlite(postgres)).toThrow(/unrecognized token/);
  expect(await sql("sql-compatibility-checker", standard, { targetDialect: "sqlite" })).toMatchObject({
    compatible: true,
    issues: [],
  });
  expect(await sql("sql-compatibility-checker", postgres, { targetDialect: "sqlite" })).toMatchObject({
    compatible: false,
    issues: [{ code: "COMPAT_PG_CAST", severity: "error" }],
  });
});

kat(category, "sql-random-data-generator", "SQLite execution with a single-value random range", async () => {
  const output = await sql("sql-random-data-generator", "", { tableName: "sample", rows: 3, minValue: -8, maxValue: -8 });
  expect(
    rows(`CREATE TABLE sample(id INTEGER, sample_value INTEGER, score REAL, tag TEXT);
    ${output}
    SELECT id, sample_value, tag, score BETWEEN 0 AND 100 AS score_in_range FROM sample ORDER BY id;`),
  ).toEqual([
    { id: 1, sample_value: -8, tag: "batch_1", score_in_range: 1 },
    { id: 2, sample_value: -8, tag: "batch_2", score_in_range: 1 },
    { id: 3, sample_value: -8, tag: "batch_3", score_in_range: 1 },
  ]);
});

kat(category, "sql-uuid-generator", "SQLite execution and RFC 9562 UUIDv4 layout", async () => {
  const output = await sql("sql-uuid-generator", "", { tableName: "sample", columnName: "uuid", count: 3 });
  const ids = rows(`CREATE TABLE sample(uuid TEXT PRIMARY KEY); ${output} SELECT uuid FROM sample;`);
  expect(ids).toHaveLength(3);
  for (const { uuid } of ids) {
    expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  }
});

const updates = [
  {
    slug: "sql-data-masking-generator",
    options: { tableName: "fixture" },
    expected: [
      { id: 7, full_name: "  Pat  ", email: "***@masked.invalid", phone: "***-1234" },
      { id: 8, full_name: "  ", email: null, phone: null },
    ],
  },
  {
    slug: "sql-data-anonymization-generator",
    options: { tableName: "fixture", piiColumns: "full_name,email" },
    expected: [
      { id: 7, full_name: "REDACTED_7", email: "anon_7@example.invalid", phone: "555-1234" },
      { id: 8, full_name: "REDACTED_8", email: "anon_8@example.invalid", phone: null },
    ],
  },
  {
    slug: "sql-data-cleanup-generator",
    options: { tableName: "fixture" },
    expected: [
      { id: 7, full_name: "Pat", email: "pat@example.org", phone: "555-1234" },
      { id: 8, full_name: null, email: null, phone: null },
    ],
  },
];

for (const { slug, options, expected } of updates) {
  kat(category, slug, "SQLite execution and hand-transformed rows", async () => {
    const output = await sql(slug, "", options);
    expect(
      rows(`CREATE TABLE fixture(id INTEGER, full_name TEXT, email TEXT, phone TEXT);
      INSERT INTO fixture VALUES (7,'  Pat  ',' PAT@Example.org ','555-1234'), (8,'  ',NULL,NULL);
      ${output}
      SELECT * FROM fixture ORDER BY id;`),
    ).toEqual(expected);
  });
}

kat(category, "sql-data-migration-script-generator", "SQLite execution with an existing destination row and rerun", async () => {
  const output = await sql("sql-data-migration-script-generator", "", {
    sourceTable: "old_table",
    targetTable: "new_table",
    columnMapping: "old_id -> id\nlabel -> name",
  });
  expect(
    rows(`CREATE TABLE old_table(old_id INTEGER, label TEXT);
    CREATE TABLE new_table(id INTEGER PRIMARY KEY, name TEXT);
    INSERT INTO old_table VALUES (1,'new'),(2,'source');
    INSERT INTO new_table VALUES (2,'existing');
    ${output}
    ${output}
    SELECT * FROM new_table ORDER BY id;`),
  ).toEqual([
    { id: 1, name: "new" },
    { id: 2, name: "existing" },
  ]);
});
