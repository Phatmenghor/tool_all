import { execFileSync } from "node:child_process";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "sql-tools";
const sql = (slug: string, source: string, options: Record<string, unknown> = {}) =>
  run(category, slug, { source, dialect: "sqlite", ...options });
const sqlite = (source: string) =>
  execFileSync("sqlite3", ["-batch", "-bail", "-json", ":memory:"], { input: source, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });

kat(category, "sql-editor", "SQLite result and hand-computed arithmetic", async () => {
  const statement: string = await sql("sql-editor", "select 'a;b' as label, (3+5)*2 as total;");
  expect(JSON.parse(sqlite(statement))).toEqual([{ label: "a;b", total: 16 }]);
});

kat(category, "sql-viewer", "Hand-counted SQL tokens and statement lines", async () => {
  const source = "SELECT 1;\nSELECT 'a;b';";
  expect(await sql("sql-viewer", source)).toMatchObject({
    valid: true,
    lineCount: 2,
    characterCount: source.length,
    tokenCount: 6,
    statementCount: 2,
    source,
    statements: [
      { kind: "SELECT", startLine: 1, endLine: 1 },
      { kind: "SELECT", startLine: 2, endLine: 2 },
    ],
  });
});

kat(category, "sql-syntax-highlighter", "Hand-labeled SQL tokens and coordinates", async () => {
  expect(await sql("sql-syntax-highlighter", "SELECT\n  'a;--';")).toMatchObject({
    tokenCount: 3,
    tokens: [
      { kind: "keyword", value: "SELECT", line: 1, column: 1 },
      { kind: "string", value: "'a;--'", line: 2, column: 3 },
      { value: ";", line: 2, column: 9 },
    ],
  });
});

kat(category, "sql-statement-extractor", "Hand-split mixed SQL with a semicolon in a literal", async () => {
  const result = await sql("sql-statement-extractor", "SELECT 'a;b';\nDELETE FROM t WHERE id = 2;\nSELECT 3;");
  expect(result.trim()).toBe("SELECT 'a;b';\n\nSELECT 3;");
});

kat(category, "sql-syntax-validator", "SQLite parser", async () => {
  const good = "SELECT 1 + 2 AS total;";
  const bad = "SELECT 1 + FROM t;";
  expect(JSON.parse(sqlite(good))).toEqual([{ total: 3 }]);
  expect(() => sqlite(bad)).toThrow();
  expect(await sql("sql-syntax-validator", good)).toMatchObject({ valid: true, statementCount: 1 });
  expect(await sql("sql-syntax-validator", bad)).toMatchObject({ valid: false });
});

const join = "SELECT a.id FROM a JOIN b ON a.id = b.a_id WHERE b.a_id IN (SELECT id FROM c) ORDER BY a.id";
kat(category, "sql-query-analyzer", "Hand-counted join and nested SELECT", async () => {
  expect(await sql("sql-query-analyzer", join)).toMatchObject({
    valid: true,
    statementCount: 1,
    statementKinds: ["SELECT"],
    metrics: {
      joins: 1,
      subqueries: 1,
      ctes: 0,
      unions: 0,
      windowFns: 0,
      predicates: 1,
      maxDepth: 1,
      hasSelectStar: false,
      hasOrderBy: true,
    },
  });
});

kat(category, "sql-table-reference-extractor", "Hand-traced JOIN and inner FROM clause", async () => {
  const output = await sql("sql-table-reference-extractor", join);
  expect(output.uniqueTableCount).toBe(3);
  expect([...output.uniqueTables].sort()).toEqual(["a", "b", "c"]);
});

kat(category, "sql-column-reference-extractor", "Hand-traced projection and predicate", async () => {
  const output = await sql("sql-column-reference-extractor", "SELECT t.label FROM t WHERE t.id = 3");
  expect(output.uniqueColumnCount).toBe(2);
  expect([...output.uniqueColumns].sort()).toEqual(["t.id", "t.label"]);
});

kat(category, "sql-linter", "Hand-identified SELECT star and unordered LIMIT", async () => {
  const output = await sql("sql-linter", "select * from t limit 1;");
  expect(output).toMatchObject({ valid: true, issueCount: 3, errors: 0, warnings: 2 });
  expect(output.findings.map((finding: { code: string }) => finding.code).sort()).toEqual([
    "LINT_KEYWORD_CASE",
    "LINT_LIMIT_WITHOUT_ORDER",
    "LINT_SELECT_STAR",
  ]);
});

kat(category, "sql-statement-analyzer", "Hand-classified statements and DELETE scope", async () => {
  expect(
    await sql("sql-statement-analyzer", "CREATE TABLE t(id INT);\nDELETE FROM t;\nDELETE FROM t WHERE id=2;\nSELECT 1;"),
  ).toMatchObject({
    totalStatements: 4,
    byKind: { CREATE: 1, DELETE: 2, SELECT: 1 },
    statements: [
      { kind: "CREATE", category: "DDL", destructive: false },
      { kind: "DELETE", category: "DML", destructive: true },
      { kind: "DELETE", category: "DML", destructive: false },
      { kind: "SELECT", category: "DQL", destructive: false },
    ],
  });
});

const statements: [string, Record<string, unknown>, string, string, unknown][] = [
  [
    "alter-table-generator",
    { tableName: "inventory", action: "RENAME_COLUMN", columnName: "qty", typeOrNewName: "count" },
    "CREATE TABLE inventory(qty INTEGER); INSERT INTO inventory VALUES (7);",
    "SELECT count FROM inventory;",
    [{ count: 7 }],
  ],
  [
    "drop-table-generator",
    { tableName: "staging", ifExists: true },
    "CREATE TABLE staging(id INTEGER); CREATE TABLE live(id INTEGER);",
    "SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name;",
    [{ name: "live" }],
  ],
  [
    "truncate-table-generator",
    { tableName: "staging", restartIdentity: true },
    "CREATE TABLE staging(id INTEGER PRIMARY KEY AUTOINCREMENT); INSERT INTO staging VALUES (NULL),(NULL);",
    "INSERT INTO staging VALUES (NULL); SELECT id FROM staging;",
    [{ id: 1 }],
  ],
  [
    "rename-table-generator",
    { oldName: "staging", newName: "archive" },
    "CREATE TABLE staging(id INTEGER); INSERT INTO staging VALUES (23);",
    "SELECT id FROM archive;",
    [{ id: 23 }],
  ],
  [
    "drop-index-generator",
    { tableName: "inventory", indexName: "temp_lookup" },
    "CREATE TABLE inventory(id INTEGER, label TEXT); CREATE INDEX temp_lookup ON inventory(id); CREATE INDEX live_lookup ON inventory(label);",
    "SELECT name FROM sqlite_schema WHERE type = 'index' ORDER BY name;",
    [{ name: "live_lookup" }],
  ],
  [
    "transaction-query-generator",
    {
      savepoint: "step",
      statements: "UPDATE accounts SET balance=balance-3 WHERE id=1; UPDATE accounts SET balance=balance+3 WHERE id=2;",
    },
    "CREATE TABLE accounts(id INTEGER, balance INTEGER); INSERT INTO accounts VALUES (1,10),(2,6);",
    "SELECT * FROM accounts ORDER BY id;",
    [
      { id: 1, balance: 7 },
      { id: 2, balance: 9 },
    ],
  ],
  [
    "pivot-query-generator",
    { table: "sales", rowColumn: "region", pivotColumn: "quarter", valueColumn: "revenue", pivotValues: "Q1,Q2" },
    "CREATE TABLE sales(region TEXT, quarter TEXT, revenue INTEGER); INSERT INTO sales VALUES ('East','Q1',2),('East','Q1',3),('East','Q2',4),('West','Q2',6);",
    "",
    [
      { region: "East", Q1: 5, Q2: 4 },
      { region: "West", Q1: null, Q2: 6 },
    ],
  ],
  [
    "unpivot-query-generator",
    { table: "sales", idColumn: "region", columns: "q1,q2", keyAlias: "quarter", valueAlias: "revenue" },
    "CREATE TABLE sales(region TEXT, q1 INTEGER, q2 INTEGER); INSERT INTO sales VALUES ('East',5,4);",
    "",
    [
      { region: "East", quarter: "q1", revenue: 5 },
      { region: "East", quarter: "q2", revenue: 4 },
    ],
  ],
];

for (const [slug, options, setup, query, expected] of statements) {
  kat(category, slug, "SQLite in-memory execution and hand-computed result", async () => {
    const output = await sql(slug, "", options);
    expect(JSON.parse(sqlite(`${setup}\n${output}\n${query}`))).toEqual(expected);
  });
}

kat(category, "sql-dependency-analyzer", "Hand-traced table foreign key and view dependency", async () => {
  const input =
    "CREATE TABLE team(id INTEGER PRIMARY KEY); CREATE TABLE member(team_id INTEGER REFERENCES team(id)); CREATE VIEW roster AS SELECT team_id FROM member;";
  expect(await sql("sql-dependency-analyzer", input)).toMatchObject({
    objectCount: 3,
    dependencyCount: 2,
    hasCycles: false,
    cyclicNodes: [],
    creationOrder: ["team", "member", "roster"],
    dependencies: [
      { from: "member", to: "team", kind: "foreign_key" },
      { from: "roster", to: "member", kind: "view" },
    ],
  });
});

kat(category, "sql-sequence-data-generator", "SQLite execution and hand-calculated arithmetic progression", async () => {
  const result = await sql("sql-sequence-data-generator", "", { tableName: "series", columnName: "n", start: -3, step: 4, count: 4 });
  expect(JSON.parse(sqlite(`CREATE TABLE series(n INTEGER); ${result}\nSELECT n FROM series ORDER BY n;`))).toEqual([
    { n: -3 },
    { n: 1 },
    { n: 5 },
    { n: 9 },
  ]);
});

kat(category, "sql-null-data-analyzer", "SQLite execution and hand-computed NULL counts", async () => {
  const result = await sql("sql-null-data-analyzer", "", { tableName: "rows", columns: "a,b" });
  expect(JSON.parse(sqlite(`CREATE TABLE rows(a,b); INSERT INTO rows VALUES (NULL,8),(NULL,NULL),(0,0); ${result}`))).toEqual([
    { column_name: "a", total_rows: 3, null_rows: 2, null_pct: 66.67 },
    { column_name: "b", total_rows: 3, null_rows: 1, null_pct: 33.33 },
  ]);
});

kat(category, "sql-date-and-time-generator", "SQLite execution versus hand-calculated bounded hours", async () => {
  const result = await sql("sql-date-and-time-generator", "", {
    startDate: "2026-12-28 00:00:00",
    endDate: "2026-12-28 02:30:00",
    step: "hour",
  });
  expect(JSON.parse(sqlite(result))).toEqual([
    { calendar_date: "2026-12-28 00:00:00" },
    { calendar_date: "2026-12-28 01:00:00" },
    { calendar_date: "2026-12-28 02:00:00" },
  ]);
});

for (const slug of ["sql-sample-data-generator", "sql-mock-data-generator", "sql-insert-data-generator", "sql-test-data-generator"]) {
  kat(category, slug, "SQLite execution and sequential primary-key fixture", async () => {
    const ddl = "CREATE TABLE fixture(id INTEGER NOT NULL PRIMARY KEY);";
    const output = await sql(slug, ddl, { rows: 3, seed: 123, includeEdgeCases: false });
    expect(JSON.parse(sqlite(`${ddl}\n${output}\nSELECT id FROM fixture ORDER BY id;`))).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
  });
}
