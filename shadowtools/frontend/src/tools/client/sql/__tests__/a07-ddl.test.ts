import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "sql-tools";
const sql = (slug: string, options: Record<string, unknown> = {}) => run(category, slug, { dialect: "postgresql", ...options });
const sqlite = (input: string) =>
  JSON.parse(
    execFileSync("sqlite3", ["-batch", "-bail", "-json", ":memory:"], {
      input,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    }),
  );
let pg: PGlite;
beforeAll(async () => {
  pg = new PGlite();
  await pg.waitReady;
});
afterAll(async () => pg?.close());
const rows = async (source: string, params?: unknown[]) => (await pg.query(source, params)).rows;

kat(category, "merge-query-generator", "SQLite upsert updates matched rows and inserts new rows", async () => {
  const output = await sql("merge-query-generator", {
    dialect: "sqlite",
    targetTable: "stock",
    sourceTable: "incoming",
    joinKey: "sku",
    updateColumns: "quantity",
  });
  expect(
    sqlite(`CREATE TABLE stock(sku INTEGER PRIMARY KEY, quantity INTEGER);
    CREATE TABLE incoming(sku INTEGER, quantity INTEGER);
    INSERT INTO stock VALUES(1,2),(2,5); INSERT INTO incoming VALUES(1,8),(3,4);
    ${output}
    SELECT * FROM stock ORDER BY sku;`),
  ).toEqual([
    { sku: 1, quantity: 8 },
    { sku: 2, quantity: 5 },
    { sku: 3, quantity: 4 },
  ]);
});

kat(category, "dynamic-search-query-generator", "PostgreSQL evaluates optional bound filters against fixture rows", async () => {
  await pg.exec(
    "CREATE TABLE products(id integer, name text, category text); INSERT INTO products VALUES(1,'Bolt','Metal'),(2,'Bolt','Wood'),(3,'Nut','Metal');",
  );
  const output = await sql("dynamic-search-query-generator", { columns: "id,name", searchColumns: "name,category" });
  expect(await rows(output, ["%bolt%", null])).toEqual([
    { id: 1, name: "Bolt" },
    { id: 2, name: "Bolt" },
  ]);
  expect(await rows(output, [null, "%metal%"])).toEqual([
    { id: 1, name: "Bolt" },
    { id: 3, name: "Nut" },
  ]);
  expect(await rows(output, ["%bolt%", "%metal%"])).toEqual([{ id: 1, name: "Bolt" }]);
});

kat(category, "create-database-generator", "PostgreSQL CREATE DATABASE encoding and identifier syntax", async () => {
  // https://www.postgresql.org/docs/current/sql-createdatabase.html
  expect((await sql("create-database-generator", { databaseName: "fixture db", encoding: "UTF8" })).trim()).toBe(
    "CREATE DATABASE \"fixture db\"\n  ENCODING 'UTF8';",
  );
});

kat(category, "drop-database-generator", "PostgreSQL DROP DATABASE IF EXISTS grammar and quoted identifier", async () => {
  // https://www.postgresql.org/docs/current/sql-dropdatabase.html
  const output = await sql("drop-database-generator", { databaseName: "fixture db", ifExists: true });
  expect(output.trim().split("\n").at(-1)).toBe('DROP DATABASE IF EXISTS "fixture db";');
});

kat(category, "create-schema-generator", "PostgreSQL catalog confirms the schema and custom owner", async () => {
  await pg.exec("CREATE ROLE schema_fixture_owner;");
  const output = await sql("create-schema-generator", { schemaName: "fixture schema", owner: "schema_fixture_owner" });
  await pg.exec(output);
  await pg.exec(output);
  expect(await rows("SELECT schema_owner FROM information_schema.schemata WHERE schema_name='fixture schema'")).toEqual([
    { schema_owner: "schema_fixture_owner" },
  ]);
});

kat(category, "drop-schema-generator", "PostgreSQL catalog confirms CASCADE on an isolated schema", async () => {
  await pg.exec("CREATE SCHEMA discard_schema; CREATE TABLE discard_schema.fixture(id integer);");
  const output = await sql("drop-schema-generator", { schemaName: "discard_schema", cascade: true });
  await pg.exec(output);
  expect(await rows("SELECT schema_name FROM information_schema.schemata WHERE schema_name='discard_schema'")).toEqual([]);
});

kat(category, "materialized-view-generator", "PostgreSQL materialized rows remain at the computed snapshot", async () => {
  await pg.exec("CREATE TABLE mv_source(amount integer); INSERT INTO mv_source VALUES(7),(4);");
  const output = await sql("materialized-view-generator", {
    viewName: "mv_total",
    selectQuery: "SELECT sum(amount)::integer AS total FROM mv_source;",
  });
  await pg.exec(output);
  await pg.exec("INSERT INTO mv_source VALUES(5);");
  expect(await rows("SELECT total FROM mv_total")).toEqual([{ total: 11 }]);
  expect(await rows("SELECT matviewname FROM pg_matviews WHERE matviewname='mv_total'")).toEqual([{ matviewname: "mv_total" }]);
});

kat(category, "primary-key-generator", "PostgreSQL enforces the generated two-column primary key", async () => {
  await pg.exec("CREATE TABLE pk_fixture(parent integer, child integer);");
  await pg.exec(await sql("primary-key-generator", { tableName: "pk_fixture", columns: "parent,child" }));
  await pg.exec("INSERT INTO pk_fixture VALUES(1,2),(1,3);");
  await expect(pg.exec("INSERT INTO pk_fixture VALUES(1,2);")).rejects.toMatchObject({ code: "23505" });
  await expect(pg.exec("INSERT INTO pk_fixture VALUES(1,NULL);")).rejects.toMatchObject({ code: "23502" });
});

kat(category, "foreign-key-generator", "PostgreSQL rejects orphan rows and cascades parent deletions", async () => {
  await pg.exec("CREATE TABLE fk_parent(id integer PRIMARY KEY); CREATE TABLE fk_child(id integer); INSERT INTO fk_parent VALUES(4);");
  await pg.exec(
    await sql("foreign-key-generator", {
      tableName: "fk_child",
      columnName: "id",
      refTable: "fk_parent",
      refColumn: "id",
      onDelete: "CASCADE",
    }),
  );
  await pg.exec("INSERT INTO fk_child VALUES(4);");
  await expect(pg.exec("INSERT INTO fk_child VALUES(5);")).rejects.toMatchObject({ code: "23503" });
  await pg.exec("DELETE FROM fk_parent WHERE id=4;");
  expect(await rows("SELECT * FROM fk_child")).toEqual([]);
});

kat(category, "unique-constraint-generator", "PostgreSQL enforces uniqueness over the selected column pair", async () => {
  await pg.exec("CREATE TABLE unique_fixture(team integer, label text);");
  await pg.exec(await sql("unique-constraint-generator", { tableName: "unique_fixture", columns: "team,label" }));
  await pg.exec("INSERT INTO unique_fixture VALUES(1,'label'),(2,'label');");
  await expect(pg.exec("INSERT INTO unique_fixture VALUES(1,'label');")).rejects.toMatchObject({ code: "23505" });
});

kat(category, "check-constraint-generator", "PostgreSQL enforces inclusive bounds with an upper bound of zero", async () => {
  await pg.exec("CREATE TABLE check_fixture(delta integer);");
  await pg.exec(
    await sql("check-constraint-generator", { tableName: "check_fixture", columnName: "delta", operator: "BETWEEN", value: "-5,0" }),
  );
  await pg.exec("INSERT INTO check_fixture VALUES(-5),(0);");
  await expect(pg.exec("INSERT INTO check_fixture VALUES(1);")).rejects.toMatchObject({ code: "23514" });
  await expect(pg.exec("INSERT INTO check_fixture VALUES(-6);")).rejects.toMatchObject({ code: "23514" });
});

kat(category, "default-constraint-generator", "PostgreSQL applies a quoted text default to an omitted column", async () => {
  await pg.exec("CREATE TABLE default_fixture(id integer, label text);");
  await pg.exec(await sql("default-constraint-generator", { tableName: "default_fixture", columnName: "label", defaultValue: "it's new" }));
  await pg.exec("INSERT INTO default_fixture(id) VALUES(1);");
  expect(await rows("SELECT label FROM default_fixture")).toEqual([{ label: "it's new" }]);
});

kat(category, "sequence-generator", "PostgreSQL sequence values and hand-calculated increments", async () => {
  await pg.exec(await sql("sequence-generator", { sequenceName: "fixture_seq", startWith: 7, incrementBy: 3, cache: 1 }));
  expect(await rows("SELECT nextval('fixture_seq')::integer AS first, nextval('fixture_seq')::integer AS second")).toEqual([
    { first: 7, second: 10 },
  ]);
});

kat(category, "stored-procedure-generator", "PostgreSQL archives only rows older than the bound cutoff", async () => {
  await pg.exec(`CREATE TABLE procedure_fixture(id integer, status text, created_at timestamptz);
    INSERT INTO procedure_fixture VALUES(1,'active',now()-INTERVAL '9 days'),(2,'active',now()-INTERVAL '1 day');`);
  await pg.exec(await sql("stored-procedure-generator", { targetTable: "procedure_fixture", procedureName: "fixture_archive" }));
  await pg.exec("CALL fixture_archive(3);");
  expect(await rows("SELECT id,status FROM procedure_fixture ORDER BY id")).toEqual([
    { id: 1, status: "archived" },
    { id: 2, status: "active" },
  ]);
});

kat(category, "database-function-generator", "PostgreSQL numeric function and hand-rounded multiplication", async () => {
  await pg.exec(await sql("database-function-generator", { functionName: "fixture_tax", rate: 0.1 }));
  expect(await rows("SELECT fixture_tax(13.76)::text AS tax")).toEqual([{ tax: "1.38" }]);
});

kat(category, "trigger-generator", "PostgreSQL trigger changes the updated row timestamp", async () => {
  await pg.exec(
    "CREATE TABLE trigger_fixture(id integer, qty integer, changed timestamptz); INSERT INTO trigger_fixture VALUES (1,2,'2000-01-01'),(2,7,'2000-01-01');",
  );
  await pg.exec(await sql("trigger-generator", { tableName: "trigger_fixture", triggerName: "fixture_touch", timestampColumn: "changed" }));
  await pg.exec("UPDATE trigger_fixture SET qty=3 WHERE id=1;");
  expect(await rows("SELECT id,qty,changed > TIMESTAMPTZ '2000-01-01' AS touched FROM trigger_fixture ORDER BY id")).toEqual([
    { id: 1, qty: 3, touched: true },
    { id: 2, qty: 7, touched: false },
  ]);
});

kat(category, "temporary-table-generator", "PostgreSQL temporary schema and ON COMMIT DELETE ROWS", async () => {
  const output = await sql("temporary-table-generator", {
    tableName: "temp_fixture",
    columns: "quantity:integer:not_null",
    onCommit: "DELETE ROWS",
  });
  await pg.exec(`BEGIN; ${output} INSERT INTO temp_fixture VALUES(7);`);
  try {
    expect(await rows("SELECT * FROM temp_fixture")).toEqual([{ quantity: 7 }]);
  } finally {
    await pg.exec("COMMIT;");
  }
  expect(await rows("SELECT * FROM temp_fixture")).toEqual([]);
});

kat(category, "table-partition-generator", "PostgreSQL routes January data into the generated partition only", async () => {
  await pg.exec(await sql("table-partition-generator", { tableName: "partition_fixture", partitionColumn: "day", strategy: "RANGE" }));
  await pg.exec("INSERT INTO partition_fixture VALUES(7,'2026-01-31');");
  await expect(pg.exec("INSERT INTO partition_fixture VALUES(8,'2026-02-01');")).rejects.toMatchObject({ code: "23514" });
  expect(await rows("SELECT id::integer, tableoid::regclass::text AS child FROM partition_fixture")).toEqual([
    { id: 7, child: "partition_fixture_2026_01" },
  ]);
});

kat(category, "database-migration-generator", "SQLite executes the upgrade and leaves existing rows intact", async () => {
  const output = await sql("database-migration-generator", {
    dialect: "sqlite",
    tableName: "fixture",
    columnName: "description",
    columnType: "TEXT",
  });
  expect(sqlite(`CREATE TABLE fixture(id INTEGER); INSERT INTO fixture VALUES(7); ${output}\nSELECT * FROM fixture;`)).toEqual([
    { id: 7, description: null },
  ]);
});
