import { File as NodeFile } from "node:buffer";
import { execFileSync } from "node:child_process";
import ExcelJS from "exceljs";
import { load } from "js-yaml";
import { expect } from "vitest";
import { kat, run, sh } from "../../dev/__tests__/w4-harness";

const category = "sql-tools";
const sql = (slug: string, source = "", options: Record<string, unknown> = {}) =>
  run(category, slug, { source, dialect: "sqlite", ...options });
const sqlite = (input: string) =>
  JSON.parse(
    execFileSync("sqlite3", ["-batch", "-bail", "-json", ":memory:"], {
      input,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    }),
  );

kat(category, "excel-to-sql", "SQLite decodes generated SQL into independent spreadsheet rows", async () => {
  const book = new ExcelJS.Workbook();
  book.addWorksheet("fixture").addRows([
    ["id", "label", "flag"],
    [7, "O'Connor", false],
    [9, null, true],
  ]);
  const file = new NodeFile([new Uint8Array(await book.xlsx.writeBuffer())], "fixture.xlsx") as unknown as File;
  const output = await run(category, "excel-to-sql", { dialect: "sqlite", batchSize: 1 }, undefined, [file]);
  expect(sqlite(`${output}\nSELECT * FROM fixture ORDER BY id;`)).toEqual([
    { id: 7, label: "O'Connor", flag: 0 },
    { id: 9, label: null, flag: 1 },
  ]);
});

kat(category, "dbml-to-sql", "SQLite enforces DBML primary key, foreign key and default", async () => {
  const source = `Table parent {
    id integer [pk]
  }
  Table child {
    id integer [pk]
    parent_id integer [not null]
    label text [default: 'fixture']
  }
  Ref: child.parent_id > parent.id`;
  const ddl = await sql("dbml-to-sql", source);
  expect(
    sqlite(`PRAGMA foreign_keys=ON; ${ddl} INSERT INTO parent VALUES(7);
    INSERT INTO child(id,parent_id) VALUES(9,7); SELECT * FROM child;`),
  ).toEqual([{ id: 9, parent_id: 7, label: "fixture" }]);
  expect(() => sqlite(`PRAGMA foreign_keys=ON; ${ddl} INSERT INTO child(id,parent_id) VALUES(9,7);`)).toThrow(
    /FOREIGN KEY constraint failed/,
  );
});

kat(category, "prisma-schema-to-sql", "SQLite mapped column names, generated id and unique constraint", async () => {
  const source = `model Product {
    productId Int @id @default(autoincrement()) @map("product_id")
    label String @unique
    note String?
    @@map("catalog")
  }`;
  const ddl = await sql("prisma-schema-to-sql", source);
  expect(sqlite(`${ddl} INSERT INTO catalog(label) VALUES('sample'); SELECT * FROM catalog;`)).toEqual([
    { product_id: 1, label: "sample", note: null },
  ]);
  expect(() => sqlite(`${ddl} INSERT INTO catalog(label) VALUES('sample'), ('sample');`)).toThrow(/UNIQUE constraint failed/);
});

const quoting = [
  ["postgresql-to-mysql", "postgresql", "mysql", '"line item"', "`line item`"],
  ["mysql-to-postgresql", "mysql", "postgresql", "`line item`", '"line item"'],
  ["oracle-to-postgresql", "oracle", "postgresql", '"line item"', '"line item"'],
  ["postgresql-to-oracle", "postgresql", "oracle", '"line item"', '"line item"'],
  ["postgresql-to-sql-server", "postgresql", "sqlserver", '"line item"', "[line item]"],
  ["oracle-to-mysql", "oracle", "mysql", '"line item"', "`line item`"],
  ["mysql-to-oracle", "mysql", "oracle", "`line item`", '"line item"'],
  ["mysql-to-sql-server", "mysql", "sqlserver", "`line item`", "[line item]"],
] as const;

for (const [slug, sourceDialect, targetDialect, from, to] of quoting) {
  kat(category, slug, "Documented identifier delimiters and preserved text literal", async () => {
    const output = await sql(slug, `SELECT ${from}, 'A B' AS label FROM inventory;`);
    expect(output).toMatchObject({ sourceDialect, targetDialect });
    expect(output.convertedSql.trim()).toBe(`SELECT ${to}, 'A B' AS label FROM inventory;`);
  });
}

kat(category, "database-data-type-converter", "Hand-mapped Oracle VARCHAR2 and SQL Server binary storage", async () => {
  expect(await sql("database-data-type-converter", "", { dataType: "VARCHAR(37)", targetDialect: "oracle" })).toMatchObject({
    targetDialect: "oracle",
    canonicalType: "varchar",
    convertedType: "VARCHAR2(37)",
    allDialects: { postgresql: "VARCHAR(37)", mysql: "VARCHAR(37)", sqlite: "TEXT" },
  });
  expect(await sql("database-data-type-converter", "", { dataType: "BYTEA", targetDialect: "sqlserver" })).toMatchObject({
    targetDialect: "sqlserver",
    canonicalType: "blob",
    convertedType: "VARBINARY(MAX)",
  });
});

kat(category, "database-function-converter", "SQLite evaluates documented null-coalescing equivalents", async () => {
  const output = await sql("database-function-converter", "", {
    functionQuery: "COALESCE",
    sourceDialect: "postgresql",
    targetDialect: "sqlite",
  });
  expect(output.conversions).toContainEqual({
    concept: "null_coalesce",
    source: "COALESCE(a, b)",
    target: "IFNULL(a, b)",
    standard: "COALESCE(a, b)",
  });
  const row = output.conversions.find((item: { concept: string }) => item.concept === "null_coalesce");
  expect(sqlite(`WITH fixture(a,b) AS (VALUES(NULL,7),(4,7)) SELECT ${row.source} AS a1,${row.target} AS b1 FROM fixture;`)).toEqual([
    { a1: 7, b1: 7 },
    { a1: 4, b1: 4 },
  ]);
});

kat(category, "database-dialect-comparison", "Documented PostgreSQL and MySQL quoting, RETURNING and row security", async () => {
  const output = await sql("database-dialect-comparison", "", { leftDialect: "postgresql", rightDialect: "mysql" });
  expect(output.featureComparison).toEqual(
    expect.arrayContaining([
      { feature: "Identifier Quoting", left: '"col"', right: "`col`" },
      { feature: "RETURNING Clause", left: true, right: false },
      { feature: "Row-Level Security", left: true, right: false },
    ]),
  );
});

kat(category, "database-normalization-analyzer", "Hand-derived partial dependency of a non-key field", async () => {
  const output = await sql(
    "database-normalization-analyzer",
    "CREATE TABLE enrollment(student_id INTEGER, course_id INTEGER, student_name TEXT, PRIMARY KEY(student_id,course_id));",
    { functionalDependencies: "student_id -> student_name" },
  );
  expect(output).toMatchObject({
    declaredFdsAnalyzed: 1,
    tables: [
      {
        table: "enrollment",
        primaryKey: ["student_id", "course_id"],
        estimatedNormalForm: "1NF (violates 2NF)",
        findings: [expect.stringContaining("student_id -> student_name")],
      },
    ],
  });
});

kat(category, "database-naming-convention-checker", "Hand-labeled mixed case and missing prefixes", async () => {
  const output = await sql(
    "database-naming-convention-checker",
    `CREATE TABLE parent(id INTEGER PRIMARY KEY);
    CREATE TABLE Child(itemId INTEGER, parent_id INTEGER, CONSTRAINT parent_link FOREIGN KEY(parent_id) REFERENCES parent(id));
    CREATE INDEX child_lookup ON Child(parent_id);`,
  );
  expect(output).toMatchObject({
    passed: false,
    violationCount: 4,
    violations: [
      { objectType: "table", name: "Child", rule: "case:snake_case" },
      { objectType: "column", name: "itemId", rule: "case:snake_case" },
      { objectType: "foreign_key", name: "parent_link", rule: "fk_prefix" },
      { objectType: "index", name: "child_lookup", rule: "index_prefix" },
    ],
  });
});

kat(category, "postgresql-explain-analyzer", "Hand-decoded PostgreSQL text plan and numeric values", async () => {
  const input =
    "Seq Scan on fixture  (cost=0.00..16.20 rows=20 width=4) (actual time=0.019..0.041 rows=3 loops=1)\nPlanning Time: 0.14 ms\nExecution Time: 0.09 ms";
  expect(await sql("postgresql-explain-analyzer", input)).toMatchObject({
    engine: "PostgreSQL",
    format: "TEXT",
    planningTimeMs: 0.14,
    executionTimeMs: 0.09,
    nodeCount: 1,
    nodes: [
      {
        nodeType: "Seq Scan",
        relation: "fixture",
        startupCost: 0,
        totalCost: 16.2,
        planRows: 20,
        actualRows: 3,
        actualTimeMs: 0.041,
        loops: 1,
      },
    ],
  });
});

kat(category, "mysql-explain-analyzer", "Hand-decoded MySQL JSON plan and full-scan warning", async () => {
  const input = JSON.stringify({
    query_block: { table: { table_name: "fixture", access_type: "ALL", rows_examined_per_scan: 34, filtered: "12.50" } },
  });
  expect(await sql("mysql-explain-analyzer", input)).toMatchObject({
    engine: "MySQL",
    format: "JSON",
    stepCount: 1,
    steps: [
      {
        table: "fixture",
        accessType: "ALL",
        key: null,
        rowsExamined: 34,
        filtered: 12.5,
        warnings: [expect.stringContaining("Full table scan")],
      },
    ],
  });
});

kat(category, "oracle-execution-plan-analyzer", "Hand-decoded Oracle DBMS_XPLAN rows and costs", async () => {
  const input = [
    "Plan hash value: 1234",
    "| Id | Operation | Name | Rows | Bytes | Cost (%CPU) |",
    "| 0 | SELECT STATEMENT | | 4 | 16 | 5 (0) |",
    "| 1 | TABLE ACCESS FULL | FIXTURE | 4 | 16 | 5 (0) |",
  ].join("\n");
  expect(await sql("oracle-execution-plan-analyzer", input)).toMatchObject({
    engine: "Oracle",
    format: "DBMS_XPLAN",
    operationCount: 2,
    operations: [
      { id: 0, operation: "SELECT STATEMENT", objectName: "", rows: 4, cost: 5, warnings: [] },
      { id: 1, operation: "TABLE ACCESS FULL", objectName: "FIXTURE", rows: 4, cost: 5, warnings: ["Full table scan on FIXTURE."] },
    ],
  });
});

kat(category, "postgresql-playground", "Hand-calculated PostgreSQL array and numeric results", async () => {
  expect(
    await sql("postgresql-playground", "SELECT (ARRAY[3,5,7])[2] AS item, (3*5+7)::integer AS total;", {
      sampleDatabase: "empty",
    }),
  ).toMatchObject({ columns: ["item", "total"], rowCount: 1, rows: [{ item: 5, total: 22 }] });
});

kat(category, "mysql-playground", "Hand-computed SQL subset and SQLite command-line result", async () => {
  const source = "SELECT 3 * 5 + 7 AS total, IFNULL(NULL, 4) AS fallback;";
  const expected = [{ total: 22, fallback: 4 }];
  expect(sqlite(source)).toEqual(expected);
  expect(await sql("mysql-playground", source, { sampleDatabase: "empty" })).toMatchObject({
    rows: expected,
    rowCount: 1,
    columns: ["total", "fallback"],
  });
});

kat(category, "pgbouncer-configuration-generator", "Python INI parsing against documented PgBouncer parameters", async () => {
  const output = await sql("pgbouncer-configuration-generator", "", {
    databaseName: "fixture_db",
    dbHost: "db.example.invalid",
    dbPort: 5544,
    poolMode: "session",
    maxClientConn: 120,
    defaultPoolSize: 18,
  });
  const parsed = sh({ "fixture.ini": output }, "python3", [
    "-c",
    'import configparser, json; p=configparser.ConfigParser(); p.read("fixture.ini"); print(json.dumps({s:dict(p[s]) for s in p.sections()}))',
  ]);
  expect(JSON.parse(parsed)).toMatchObject({
    databases: { fixture_db: "host=db.example.invalid port=5544 dbname=fixture_db" },
    pgbouncer: {
      listen_addr: "127.0.0.1",
      pool_mode: "session",
      default_pool_size: "18",
      max_client_conn: "120",
      auth_type: "scram-sha-256",
      server_tls_sslmode: "verify-full",
    },
  });
});

kat(
  category,
  "postgresql-replication-configuration-generator",
  "Documented replication settings with hand-mapped role and slot",
  async () => {
    const output: string = await sql("postgresql-replication-configuration-generator", "", {
      replicationUser: "standby",
      slotName: "fixture_slot",
      standbySubnet: "192.0.2.0/24",
      synchronousCommit: true,
    });
    expect(output.split("\n")).toEqual(
      expect.arrayContaining([
        "wal_level = replica",
        "synchronous_commit = on",
        "synchronous_standby_names = 'FIRST 1 (replica1)'",
        "hostssl replication standby 192.0.2.0/24 scram-sha-256",
        "SELECT pg_create_physical_replication_slot('fixture_slot');",
      ]),
    );
  },
);

kat(category, "postgresql-hba-configuration-generator", "Documented HBA record fields and TLS authentication", async () => {
  const output: string = await sql("postgresql-hba-configuration-generator", "", {
    database: "app_fixture",
    username: "reader",
    clientCidr: "192.0.2.0/24",
    requireSsl: true,
    authMethod: "cert",
  });
  expect(
    output
      .trim()
      .split("\n")
      .filter((line) => !line.startsWith("#"))
      .map((line) => line.trim().split(/\s+/)),
  ).toEqual([
    ["local", "all", "postgres", "peer"],
    ["hostssl", "app_fixture", "reader", "192.0.2.0/24", "cert"],
    ["hostnossl", "all", "all", "0.0.0.0/0", "reject"],
  ]);
});

kat(category, "postgresql-configuration-analyzer", "Hand-classified PostgreSQL configuration with disabled TLS and fsync", async () => {
  const source = "ssl = off # fixture\nfsync = off\npassword_encryption = 'scram-sha-256'";
  expect(await sql("postgresql-configuration-analyzer", source)).toMatchObject({
    parametersParsed: 3,
    findingCount: 2,
    passed: false,
    findings: [
      { parameter: "ssl", value: "off", severity: "error" },
      { parameter: "fsync", value: "off", severity: "error" },
    ],
  });
});

kat(category, "mysql-configuration-analyzer", "Hand-classified MySQL settings for all IPv4 addresses and non-durable commits", async () => {
  const source = "[mysqld]\nbind-address = 0.0.0.0\ninnodb_flush_log_at_trx_commit = 0\ncharacter_set_server = utf8mb4";
  expect(await sql("mysql-configuration-analyzer", source)).toMatchObject({
    parametersParsed: 3,
    findingCount: 2,
    findings: [
      { parameter: "bind_address", value: "0.0.0.0", severity: "warning" },
      { parameter: "innodb_flush_log_at_trx_commit", value: "0", severity: "warning" },
    ],
  });
});

kat(category, "database-docker-compose-generator", "js-yaml decoding of expected local port mapping and persistent volume", async () => {
  const output = await sql("database-docker-compose-generator", "", {
    engine: "postgresql",
    serviceName: "fixture",
    hostPort: 5544,
    databaseName: "fixturedb",
  });
  expect(load(output)).toMatchObject({
    services: {
      fixture: {
        image: "postgres:17-alpine",
        ports: ["127.0.0.1:5544:5432"],
        volumes: ["fixture_data:/var/lib/postgresql/data"],
        environment: { POSTGRES_DB: "fixturedb", POSTGRES_USER: "${DB_USER:-app_user}" },
      },
    },
    volumes: { fixture_data: null },
  });
});
