import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { load } from "js-yaml";
import { afterAll, beforeAll, expect } from "vitest";
import { kat, run, sh } from "../../dev/__tests__/w4-harness";

const category = "sql-tools";
const sql = (slug: string, options: Record<string, unknown> = {}) => run(category, slug, { dialect: "sqlite", ...options });
const sqliteOutput = (input: string) =>
  execFileSync("sqlite3", ["-batch", "-bail", "-json", ":memory:"], {
    input,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
const sqlite = (input: string) => JSON.parse(sqliteOutput(input));

const fixtureRows = [
  { id: 7, label: "café" },
  { id: 12, label: "two words" },
];
const fixture = "CREATE TABLE sample(id INTEGER, label TEXT); INSERT INTO sample VALUES(7,'café'),(12,'two words');";
const shell = (script: string, files: Record<string, string> = {}) =>
  sh({ ...files, "fixture.sh": "set -eu\n" + script }, "bash", ["--noprofile", "--norc", "fixture.sh"]);

kat(category, "database-backup-command-generator", "SQLite file backup with independent row readback", async () => {
  const output = await sql("database-backup-command-generator", { database: "source.db", outputFile: "backup.db" });
  const result = shell(`sqlite3 source.db "${fixture}"
    ${output}
    sqlite3 -json backup.db 'SELECT * FROM sample ORDER BY id;'`);
  expect(JSON.parse(result)).toEqual(fixtureRows);
});

kat(category, "database-restore-command-generator", "SQLite file restore across two disposable databases", async () => {
  const output = await sql("database-restore-command-generator", { database: "restored.db", backupFile: "backup.db" });
  const result = shell(`sqlite3 backup.db "${fixture}"
    sqlite3 restored.db 'CREATE TABLE replaced(id INTEGER);'
    ${output}
    sqlite3 -json restored.db 'SELECT * FROM sample ORDER BY id;'`);
  expect(JSON.parse(result)).toEqual(fixtureRows);
});

kat(category, "database-export-command-generator", "Python CSV parsing of hand-mapped SQLite export rows", async () => {
  const output = await sql("database-export-command-generator", { database: "source.db", outputFile: "out.csv", tableName: "sample" });
  const result = shell(`sqlite3 source.db "${fixture} INSERT INTO sample VALUES(19,'with,comma');"
    ${output}
    python3 -c 'import csv, json; print(json.dumps(list(csv.reader(open("out.csv", encoding="utf-8", newline="")))))'`);
  expect(JSON.parse(result)).toEqual([
    ["id", "label"],
    ["7", "café"],
    ["12", "two words"],
    ["19", "with,comma"],
  ]);
});

kat(category, "database-import-command-generator", "SQLite CSV import with typed columns and a comma in a quoted field", async () => {
  const output = await sql("database-import-command-generator", { database: "target.db", inputFile: "in.csv", tableName: "sample" });
  const result = shell(
    `sqlite3 target.db 'CREATE TABLE sample(id INTEGER,label TEXT);'
    ${output}
    sqlite3 -json target.db 'SELECT * FROM sample ORDER BY id;'`,
    { "in.csv": 'id,label\n7,café\n12,"with,comma"\n' },
  );
  expect(JSON.parse(result)).toEqual([
    { id: 7, label: "café" },
    { id: 12, label: "with,comma" },
  ]);
});

kat(category, "database-connection-string-generator", "WHATWG URL parse and PostgreSQL connection options", async () => {
  const output = await sql("database-connection-string-generator", {
    dialect: "postgresql",
    host: "sample.example.invalid",
    port: 5544,
    database: "fixture db",
    username: "reader@example.invalid",
  });
  const result = new URL(output.uri);
  expect({
    protocol: result.protocol,
    host: result.hostname,
    port: result.port,
    database: decodeURIComponent(result.pathname.slice(1)),
    username: decodeURIComponent(result.username),
    password: decodeURIComponent(result.password),
    mode: result.searchParams.get("sslmode"),
  }).toEqual({
    protocol: "postgresql:",
    host: "sample.example.invalid",
    port: "5544",
    database: "fixture db",
    username: "reader@example.invalid",
    password: "<PASSWORD>",
    mode: "verify-full",
  });
});

kat(category, "database-ssl-connection-generator", "WHATWG URL parse of CA file and verify-full options", async () => {
  const output: string = await sql("database-ssl-connection-generator", {
    dialect: "postgresql",
    host: "sample.example.invalid",
    port: 5544,
    database: "lab",
    username: "fixture",
    caCertPath: "/tmp/fixture-ca.pem",
  });
  const result = new URL(output.split("\n").find((line) => line.startsWith("postgresql://"))!);
  expect(result.hostname).toBe("sample.example.invalid");
  expect(result.port).toBe("5544");
  expect(result.pathname).toBe("/lab");
  expect(Object.fromEntries(result.searchParams)).toEqual({ sslmode: "verify-full", sslrootcert: "/tmp/fixture-ca.pem" });
  expect(output.split("\n")[0]).toContain("sslmode=verify-full sslrootcert=/tmp/fixture-ca.pem");
});

kat(category, "database-health-check-query-generator", "SQLite CLI reports a success scalar and its own version", async () => {
  const version = execFileSync("sqlite3", ["-version"], { encoding: "utf8" }).split(" ")[0];
  expect(sqlite(await sql("database-health-check-query-generator"))).toEqual([{ ok: 1, engine_version: version }]);
});

kat(category, "database-table-size-query-generator", "SQLite two single-page objects and requested limit", async () => {
  const query = await sql("database-table-size-query-generator", { topN: 1 });
  const result = sqlite("PRAGMA page_size=1024; CREATE TABLE only_table(id INTEGER); INSERT INTO only_table VALUES (7);\n" + query);
  expect(result).toHaveLength(1);
  expect(["only_table", "sqlite_schema"]).toContain(result[0].table_name);
  expect(result[0].bytes).toBe(1024);
});

kat(category, "database-index-size-query-generator", "SQLite index page count on a known 1024-byte page size", async () => {
  const query = await sql("database-index-size-query-generator");
  expect(sqlite("PRAGMA page_size=1024; " + fixture + " CREATE INDEX by_id ON sample(id);\n" + query)).toEqual([
    { name: "by_id", bytes: 1024 },
  ]);
});

kat(category, "database-storage-usage-query-generator", "SQLite file uses a schema page and one table page", async () => {
  expect(sqlite("PRAGMA page_size=1024; " + fixture + "\n" + (await sql("database-storage-usage-query-generator")))).toEqual([
    { db_bytes: 2048 },
  ]);
});

kat(category, "database-maintenance-query-generator", "SQLite integrity check and generated index statistics", async () => {
  const output = await sql("database-maintenance-query-generator", { tableName: "sample" });
  const result = sqliteOutput(`${fixture} CREATE INDEX by_id ON sample(id); ${output}
    SELECT tbl,idx,stat FROM sqlite_stat1;`);
  expect(
    result
      .trim()
      .split(/\n(?=\[)/)
      .map((chunk: string) => JSON.parse(chunk)),
  ).toEqual([[{ integrity_check: "ok" }], [{ tbl: "sample", idx: "by_id", stat: "2 1" }]]);
});

kat(category, "database-vacuum-command-generator", "SQLite VACUUM returns unused pages", async () => {
  const output = await sql("database-vacuum-command-generator");
  const result = sqlite(`PRAGMA page_size=512;
    CREATE TABLE disposable(payload BLOB);
    INSERT INTO disposable VALUES(zeroblob(8192));
    DELETE FROM disposable;
    ${output}
    SELECT page_count, freelist_count FROM pragma_page_count, pragma_freelist_count;`);
  expect(result).toEqual([{ page_count: 2, freelist_count: 0 }]);
});

kat(category, "database-analyze-command-generator", "SQLite index statistics for two rows with distinct keys", async () => {
  const output = await sql("database-analyze-command-generator", { tableName: "sample" });
  expect(sqlite(`${fixture} CREATE INDEX by_id ON sample(id); ${output} SELECT tbl,idx,stat FROM sqlite_stat1;`)).toEqual([
    { tbl: "sample", idx: "by_id", stat: "2 1" },
  ]);
});

kat(category, "database-reindex-command-generator", "SQLite collation index rebuild and independent lookup", async () => {
  const output = await sql("database-reindex-command-generator", { targetName: "by_label" });
  expect(
    sqlite(`${fixture} CREATE INDEX by_label ON sample(label COLLATE NOCASE); ${output}
    SELECT id FROM sample INDEXED BY by_label WHERE label COLLATE NOCASE='TWO WORDS';`),
  ).toEqual([{ id: 12 }]);
  expect(output.trim()).toMatch(/^REINDEX\s+"?by_label"?;$/i);
});

kat(category, "database-connection-pool-configuration-generator", "js-yaml decoding of hand-mapped Spring pool settings", async () => {
  const output = await sql("database-connection-pool-configuration-generator", {
    poolLibrary: "hikaricp",
    maxPoolSize: 12,
    minIdle: 3,
    connectionTimeoutMs: 750,
    maxLifetimeMs: 70000,
  });
  expect(load(output)).toMatchObject({
    spring: {
      datasource: {
        hikari: {
          "maximum-pool-size": 12,
          "minimum-idle": 3,
          "connection-timeout": 750,
          "max-lifetime": 70000,
        },
      },
    },
  });
});

let pg: PGlite;
beforeAll(async () => {
  pg = new PGlite();
  await pg.waitReady;
  await pg.exec("SET application_name = 'a07_fixture';");
});
afterAll(async () => pg?.close());

kat(
  category,
  "database-session-monitoring-query-generator",
  "PostgreSQL observes the active fixture session with zero threshold",
  async () => {
    const query = await sql("database-session-monitoring-query-generator", { dialect: "postgresql", minRunningSeconds: 0 });
    const result = await pg.query(query);
    expect(result.rows).toEqual(expect.arrayContaining([expect.objectContaining({ application_name: "a07_fixture", state: "active" })]));
  },
);

kat(category, "database-connection-monitoring-query-generator", "PostgreSQL aggregate for its sole active connection", async () => {
  const query = await sql("database-connection-monitoring-query-generator", { dialect: "postgresql" });
  const result = await pg.query(query);
  expect(result.rows).toEqual(expect.arrayContaining([expect.objectContaining({ state: "active", connections: 1 })]));
  const setting = await pg.query<{ max_connections: string }>("SHOW max_connections");
  expect(result.rows).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        max_connections: Number(setting.rows[0].max_connections),
      }),
    ]),
  );
});

for (const [slug, columns] of [
  ["database-lock-monitoring-query-generator", ["blocked_pid", "blocked_user", "blocking_pid", "wait_duration", "blocked_query"]],
  [
    "database-replication-monitoring-query-generator",
    ["client_addr", "application_name", "state", "sync_state", "replay_lag_bytes", "replay_lag"],
  ],
] as const) {
  kat(category, slug, "PostgreSQL result columns and empty isolated server state", async () => {
    const query = await sql(slug, { dialect: "postgresql" });
    const result = await pg.query(query);
    expect(result.fields.map((column) => column.name)).toEqual(columns);
    expect(result.rows).toEqual([]);
  });
}
