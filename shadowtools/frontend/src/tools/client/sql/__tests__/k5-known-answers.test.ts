import { expect, it } from "vitest";
import { SQL_ENGINES } from "..";
import { TextOut } from "../../shared/report";

const run = async (slug: string, text: string, options: Record<string, unknown> = {}) =>
  SQL_ENGINES[slug]({ text, options: { dialect: "postgresql", ...options } });

it.each([
  ["sql-syntax-validator", "SELECT 'a;b'; SELECT 1;", { valid: true, statementCount: 2 }],
  [
    "sql-query-analyzer",
    "SELECT DISTINCT x.id FROM warehouse x ORDER BY x.id;",
    {
      valid: true,
      statementCount: 1,
      statementKinds: ["SELECT"],
      metrics: { hasDistinct: true, hasOrderBy: true, hasGroupBy: false, hasSelectStar: false },
    },
  ],
  [
    "sql-statement-analyzer",
    "CREATE TABLE books (id INT); INSERT INTO books VALUES (1); SELECT id FROM books;",
    { totalStatements: 3, byKind: { CREATE: 1, INSERT: 1, SELECT: 1 } },
  ],
  [
    "sql-table-reference-extractor",
    "SELECT a.id FROM data.orders a JOIN data.items b ON a.id = b.order_id;",
    { uniqueTables: ["data.orders", "data.items"], uniqueTableCount: 2 },
  ],
  ["sql-column-reference-extractor", "SELECT receipt.id FROM receipt;", { uniqueColumns: ["receipt.id"], uniqueColumnCount: 1 }],
  ["sql-query-complexity-analyzer", "SELECT 1;", { complexityScore: 1, complexityBand: "low" }],
  [
    "sql-query-result-viewer",
    '[{"sku":"004","count":0},{"sku":"005","count":2}]',
    {
      columns: ["sku", "count"],
      rowCount: 2,
      rows: [
        { sku: "004", count: 0 },
        { sku: "005", count: 2 },
      ],
    },
  ],
  [
    "sql-lock-analyzer",
    "SQL statement received\n10 AccessExclusiveLock false\n11 RowExclusiveLock true",
    {
      linesAnalyzed: 3,
      lockEntriesFound: 2,
      blockingOrWaitingCount: 1,
      entries: [
        expect.objectContaining({ line: 2, lockMode: "AccessExclusiveLock", granted: false }),
        expect.objectContaining({ line: 3, lockMode: "RowExclusiveLock", granted: true }),
      ],
    },
  ],
  [
    "sql-deadlock-analyzer",
    "Process 301 waits for ShareLock; blocked by process 302.\nProcess 302 waits for ShareLock; blocked by process 301.",
    { detectedEngine: "PostgreSQL", participants: ["PID 301", "PID 302"], lockModesObserved: ["ShareLock"] },
  ],
])("%s matches a manually calculated result", async (slug, source, expected) => {
  expect(await run(slug as string, source as string)).toMatchObject(expected);
});

it("sql-query-result-comparison checks duplicate multiplicity independently of row order", async () => {
  const first = '[{"n":1},{"n":1},{"n":2}]';
  const second = '[{"n":2},{"n":2},{"n":1}]';
  const reordered = '[{"n":2},{"n":1},{"n":1}]';
  expect(await run("sql-query-result-comparison", first, { other: second })).toMatchObject({
    equal: false,
    columnsMatch: true,
    onlyInFirst: [{ n: 1 }],
    onlyInSecond: [{ n: 2 }],
  });
  expect(await run("sql-query-result-comparison", first, { other: reordered })).toMatchObject({ equal: true });
  expect(await run("sql-query-result-comparison", first, { other: reordered, ignoreRowOrder: false })).toMatchObject({ equal: false });
});

it("sql-linter flags unbounded DML and a select star but accepts an explicit projection", async () => {
  const input = "SELECT * FROM books; UPDATE books SET qty = 2;";
  const result = await run("sql-linter", input);
  expect(result).toMatchObject({
    findings: expect.arrayContaining([
      expect.objectContaining({ code: "LINT_SELECT_STAR" }),
      expect.objectContaining({ code: "LINT_UNBOUNDED_DML" }),
    ]),
  });
  expect(await run("sql-linter", "SELECT id FROM books WHERE id = 1;")).toMatchObject({ findings: [] });
});

it("sql-statement-extractor keeps quoted delimiters inside the first statement", async () => {
  const output = await run("sql-statement-extractor", "SELECT ';' AS mark;\nSELECT 2 AS n;");
  const parts = output instanceof TextOut ? output.text : JSON.stringify(output);
  expect(parts).toContain("SELECT ';' AS mark");
  expect(parts).toContain("SELECT 2 AS n");
});

it("sql-connection-pool-calculator computes the documented spindle and CPU budget", async () => {
  expect(await run("sql-connection-pool-calculator", "", { dbCpuCores: 6, effectiveDiskSpindles: 3, appInstances: 3 })).toMatchObject({
    recommendedTotalActiveConnections: 15,
  });
});

it.each([
  ["sql-semantic-comparison", "SELECT x FROM t;", "select x from t ;", { semanticallyEqual: true }],
  ["sql-diff-checker", "SELECT 102;\nSELECT 2;", "SELECT 103;\nSELECT 2;", { additions: 1, deletions: 1 }],
])("%s distinguishes the requested changes", async (slug, first, second, expected) => {
  const result = await run(slug as string, first as string, { other: second });
  expect(result instanceof TextOut ? result.meta : result).toMatchObject(expected);
});
