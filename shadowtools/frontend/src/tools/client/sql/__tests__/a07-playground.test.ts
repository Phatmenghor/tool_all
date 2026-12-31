import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "sql-tools";
const sql = (slug: string, source = "", options: Record<string, unknown> = {}) =>
  run(category, slug, { source, dialect: "sqlite", ...options });
// Windows has no sqlite3 program: the same SQL runs through Python's SQLite there.
const [program, args] =
  process.platform === "win32"
    ? ["python", ["-I", resolve(__dirname, "sqlite-cli.py")]]
    : ["sqlite3", ["-batch", "-bail", "-json", ":memory:"]];
const sqlite = (input: string) =>
  execFileSync(program as string, args as string[], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
const rows = (input: string) => JSON.parse(sqlite(input));

for (const slug of ["sql-query-playground", "sqlite-playground"]) {
  kat(category, slug, "SQLite CLI and hand-computed result with SQL NULL", async () => {
    const source = `CREATE TABLE sample(id INTEGER, score INTEGER);
      INSERT INTO sample VALUES (1,7),(2,NULL),(3,12);
      SELECT id,score*2 AS doubled FROM sample ORDER BY id;`;
    const expected = [
      { id: 1, doubled: 14 },
      { id: 2, doubled: null },
      { id: 3, doubled: 24 },
    ];
    expect(rows(source)).toEqual(expected);
    expect(await sql(slug, source, { sampleDatabase: "empty" })).toMatchObject({
      statementsExecuted: 3,
      rowCount: 3,
      truncated: false,
      columns: ["id", "doubled"],
      rows: expected,
    });
  });
}

kat(category, "sqlite-playground", "SQLite CLI and a final SELECT with no matching rows", async () => {
  const finalQuery = "SELECT 2 AS empty_result WHERE 0;";
  expect(sqlite(finalQuery)).toBe("");
  const output = await sql("sqlite-playground", `SELECT 1 AS earlier_result; ${finalQuery}`, { sampleDatabase: "empty" });
  expect(output).toMatchObject({ columns: ["empty_result"], rows: [], rowCount: 0, truncated: false });
});

kat(category, "sqlite-playground", "Hand-counted capped result and following statement", async () => {
  const source = "SELECT 1 AS id UNION ALL SELECT 2; CREATE TABLE sample(id INTEGER);";
  expect(await sql("sqlite-playground", source, { sampleDatabase: "empty", maxRows: 1 })).toMatchObject({
    columns: ["id"],
    rows: [{ id: 1 }],
    rowCount: 1,
    truncated: true,
    statementsExecuted: 2,
  });
});

kat(category, "sql-query-result-viewer", "Hand-decoded psql pipe table with footer", async () => {
  const source = "id | label\n----+------\n  7 | café\n 10 | 漢字\n(2 rows)";
  expect(await sql("sql-query-result-viewer", source)).toEqual({
    columns: ["id", "label"],
    rowCount: 2,
    rows: [
      { id: "7", label: "café" },
      { id: "10", label: "漢字" },
    ],
  });
  expect(await sql("sql-query-result-viewer", " id\n----\n  7\n(1 row)")).toEqual({
    columns: ["id"],
    rowCount: 1,
    rows: [{ id: "7" }],
  });
});

kat(category, "sql-query-result-viewer", "Hand-decoded CSV with quoted commas, escaped quotes and embedded line breaks", async () => {
  const source = 'id,label\n7,"Oak, Inc."\n10,"First line\n""second line"""';
  expect(await sql("sql-query-result-viewer", source)).toEqual({
    columns: ["id", "label"],
    rowCount: 2,
    rows: [
      { id: "7", label: "Oak, Inc." },
      { id: "10", label: 'First line\n"second line"' },
    ],
  });
  expect(await sql("sql-query-result-viewer", "[]")).toEqual({ columns: [], rows: [], rowCount: 0 });
  for (const input of ["[", "[null]", '{"id":1}', '[{"id":1},2]']) {
    await expect(sql("sql-query-result-viewer", input)).rejects.toMatchObject({ code: "INVALID_RESULT_SET" });
  }
});
kat(category, "sql-query-result-comparison", "Hand-counted row multiplicity and order", async () => {
  const source = '[{"id":2},{"id":2},{"id":8}]';
  const other = '[{"id":8},{"id":2},{"id":9}]';
  expect(await sql("sql-query-result-comparison", source, { other })).toEqual({
    equal: false,
    firstRowCount: 3,
    secondRowCount: 3,
    columnsMatch: true,
    onlyInFirst: [{ id: 2 }],
    onlyInSecond: [{ id: 9 }],
  });
  const reordered = '[{"id":8},{"id":2},{"id":2}]';
  expect(await sql("sql-query-result-comparison", source, { other: reordered })).toMatchObject({
    equal: true,
    onlyInFirst: [],
    onlyInSecond: [],
  });
  expect(await sql("sql-query-result-comparison", source, { other: reordered, ignoreRowOrder: false })).toMatchObject({ equal: false });
});

kat(category, "sql-test-case-generator", "SQLite enforcement and hand-counted violations after schema drift", async () => {
  const initSqlJs = (await import("sql.js")).default;
  const db = new (await initSqlJs()).Database();
  const ddl = 'CREATE TABLE main."order details"(id INTEGER PRIMARY KEY, label TEXT NOT NULL);';
  const output = await sql("sql-test-case-generator", ddl);
  const counts = () => db.exec(output).map(({ values }) => values[0].at(-1));
  try {
    db.run(ddl);
    expect(counts()).toEqual([0, 0, 0, 0, 0]);
    db.run(`INSERT INTO "order details" VALUES(NULL, 'first')`);
    expect(() => db.run(`INSERT INTO "order details" VALUES(1,'duplicate')`)).toThrow(/UNIQUE/);
    expect(() => db.run(`INSERT INTO "order details" VALUES(2,NULL)`)).toThrow(/NOT NULL/);
    expect(counts()).toEqual([1, 0, 0, 0, 0]);

    db.run('DROP TABLE "order details"; CREATE TABLE "order details"(id INTEGER, label TEXT);');
    expect(counts()).toEqual([0, 0, 1, 0, 1]);
    db.run(`INSERT INTO "order details" VALUES(2,NULL),(2,'duplicate')`);
    expect(counts()).toEqual([2, 1, 1, 1, 1]);

    const composite = await sql("sql-test-case-generator", "CREATE TABLE pairs(a TEXT,b INTEGER,PRIMARY KEY(a,b));");
    db.run("CREATE TABLE pairs(a TEXT,b INTEGER,PRIMARY KEY(b,a)); INSERT INTO pairs VALUES(NULL,1),(NULL,1);");
    expect(db.exec(composite).map(({ values }) => values[0].at(-1))).toEqual([2, 0, 1]);
  } finally {
    db.close();
  }
});

kat(category, "sql-database-seed-generator", "SQLite foreign-key enforcement and idempotent fixture", async () => {
  const ddl =
    "CREATE TABLE child(id INTEGER PRIMARY KEY, parent_id INTEGER NOT NULL REFERENCES parent(id)); CREATE TABLE parent(id INTEGER PRIMARY KEY);";
  const output = await sql("sql-database-seed-generator", ddl);
  expect(
    rows(`PRAGMA foreign_keys=ON; ${ddl}
    ${output}
    ${output}
    SELECT child.id, parent.id AS parent_id FROM child JOIN parent ON child.parent_id=parent.id;`),
  ).toEqual([{ id: 1, parent_id: 1 }]);
});

kat(category, "sql-migration-validator", "SQLite DDL and a rejected duplicate column migration", async () => {
  const ddl = "CREATE TABLE sample(id INTEGER);";
  const valid = ddl + " ALTER TABLE sample ADD COLUMN label TEXT;";
  const invalid = ddl + " ALTER TABLE sample ADD COLUMN id INTEGER;";
  sqlite(valid);
  expect(() => sqlite(invalid)).toThrow(/duplicate column name: id/);
  expect(await sql("sql-migration-validator", valid)).toMatchObject({ valid: true, statementsExecuted: 2, warnings: [] });
  expect(await sql("sql-migration-validator", invalid)).toMatchObject({
    valid: false,
    error: expect.stringContaining("duplicate column name: id"),
  });
});

kat(category, "sql-rollback-script-generator", "SQLite schema inventory after applying the rollback", async () => {
  const up = "CREATE TABLE sample(id INTEGER); CREATE INDEX by_id ON sample(id); CREATE VIEW sample_view AS SELECT id FROM sample;";
  const down = await sql("sql-rollback-script-generator", up);
  expect(
    rows(`CREATE TABLE preexisting(id INTEGER);\n${up}\n${down}
    SELECT type,name FROM sqlite_schema ORDER BY name;`),
  ).toEqual([{ type: "table", name: "preexisting" }]);
});

kat(category, "sql-transaction-simulator", "Hand-calculated before, inside and after transaction snapshots", async () => {
  const source = "UPDATE customers SET tier = 'standard' WHERE id=1;";
  for (const finalAction of ["ROLLBACK", "COMMIT"]) {
    const output = await sql("sql-transaction-simulator", source, { finalAction });
    const before = [
      { id: 1, full_name: "Sokha Chan", tier: "gold" },
      { id: 2, full_name: "Dara Ly", tier: "silver" },
      { id: 3, full_name: "Bopha Kim", tier: "gold" },
      { id: 4, full_name: "Piseth Heng", tier: "standard" },
    ];
    const changed = [{ id: 1, full_name: "Sokha Chan", tier: "standard" }, ...before.slice(1)];
    expect(output).toMatchObject({
      finalAction,
      statementsSimulated: 1,
      beforeTransaction: before,
      insideTransaction: changed,
      afterFinalAction: finalAction === "COMMIT" ? changed : before,
    });
  }
});

kat(category, "sql-join-visualizer", "Hand-joined sample customers with an unmatched customer", async () => {
  expect(await sql("sql-join-visualizer", "", { joinType: "LEFT" })).toMatchObject({
    joinType: "LEFT",
    rowCount: 5,
    matchedRows: 4,
    unmatchedRows: 1,
    rows: [
      { customer_id: 1, full_name: "Sokha Chan", order_id: 101, total_amount: 154.5 },
      { customer_id: 1, full_name: "Sokha Chan", order_id: 102, total_amount: 89.5 },
      { customer_id: 2, full_name: "Dara Ly", order_id: 103, total_amount: 65 },
      { customer_id: 3, full_name: "Bopha Kim", order_id: 104, total_amount: 123.5 },
      { customer_id: 4, full_name: "Piseth Heng", order_id: null, total_amount: null },
    ],
  });
});

kat(category, "sql-window-function-visualizer", "Hand-ranked orders within each customer", async () => {
  expect(await sql("sql-window-function-visualizer", "", { windowFunction: "ROW_NUMBER" })).toMatchObject({
    rowCount: 4,
    rows: [
      { id: 101, customer_id: 1, total_amount: 154.5, window_value: 1 },
      { id: 102, customer_id: 1, total_amount: 89.5, window_value: 2 },
      { id: 103, customer_id: 2, total_amount: 65, window_value: 1 },
      { id: 104, customer_id: 3, total_amount: 123.5, window_value: 1 },
    ],
  });
});

kat(category, "sql-query-execution-visualizer", "Hand-traced grouping, HAVING and LIMIT", async () => {
  const output = await sql(
    "sql-query-execution-visualizer",
    `SELECT customer_id, SUM(total_amount) AS total
    FROM orders WHERE status='paid' GROUP BY customer_id HAVING SUM(total_amount)>100 ORDER BY total DESC LIMIT 1;`,
  );
  expect(output.logicalExecutionOrder.map((phase: { clause: string }) => phase.clause)).toEqual([
    "FROM / JOIN",
    "WHERE",
    "GROUP BY",
    "HAVING",
    "SELECT / WINDOW",
    "ORDER BY",
    "LIMIT / OFFSET",
  ]);
  expect(output.rows).toEqual([{ customer_id: 1, total: 244 }]);
});

kat(category, "sql-practice-exercises", "Hand-identified customer with zero orders", async () => {
  const expectedRows = [{ full_name: "Piseth Heng" }];
  const options = { exerciseId: "shop-no-orders" };
  expect(
    await sql(
      "sql-practice-exercises",
      "SELECT full_name FROM customers WHERE NOT EXISTS (SELECT 1 FROM orders WHERE orders.customer_id=customers.id) ORDER BY full_name;",
      options,
    ),
  ).toMatchObject({ expectedRows, actualRows: expectedRows, passed: true });
  expect(await sql("sql-practice-exercises", "SELECT full_name FROM customers WHERE id=1;", options)).toMatchObject({
    expectedRows,
    actualRows: [{ full_name: "Sokha Chan" }],
    passed: false,
  });
});
