/* Database & SQL Data Generators: INSERT/UPDATE/seed scripts per dialect, schema-driven rows, keys, NULLs, MongoDB, Redis and Elasticsearch payloads. */
import { FORMAT_EXT, serialize, type Format, type Row } from "../core/format";
import { rowGenerator } from "../core/rows";
import { parseRows } from "../core/tabular";
import {
  DIALECTS,
  createTable,
  columns,
  fieldForColumn,
  insertSql,
  ident,
  literal,
  parseCreateTables,
  updateSql,
  type Dialect,
} from "../core/sqlgen";
import {
  fail,
  localeOpt,
  makeRows,
  parseFields,
  startRun,
  sel,
  seedOpt,
  countOpt,
  text,
  tableOpt,
  type DgOption,
  type Run,
} from "../core/spec";
import { list, records, type Body } from "./build";
import { uuidV4, objectId } from "../core/ids";

const n = (name: string, def: number, min = 1, max = 100000): DgOption => ({ name, type: "number", default: def, min, max });
const DEFAULT = "id:seq(1),name:fullName,email,city,balance:decimal(0;5000;2),active:boolean,created_at:datetime";
const dialectOf = (run: Run, fixed?: Dialect): Dialect =>
  fixed ?? ((run.o.str("dialect", "postgresql", false, DIALECTS) ?? "postgresql") as Dialect);
const dialectOpt = sel("dialect", DIALECTS, "postgresql");
const SQL_MIME = "application/sql";

interface SqlCfg {
  fields?: string;
  dialect?: Dialect;
  extra?: DgOption[];
  what: [string, string];
  related: string[];
  name: string;
  build: (rows: Row[], run: Run, d: Dialect, table: string) => string;
  count?: number;
  samples?: readonly [Record<string, string | number | boolean>, Record<string, string | number | boolean>];
  refs?: string[];
}

function sqlTool(c: SqlCfg): Body {
  const fields = c.fields ?? DEFAULT;
  return {
    options: [
      countOpt(c.count ?? 5),
      seedOpt,
      localeOpt(),
      { name: "fields", type: "textarea", default: fields },
      tableOpt,
      ...(c.dialect ? [] : [dialectOpt]),
      ...(c.extra ?? []),
    ],
    samples: c.samples ?? [
      { count: 3, seed: "demo", table: "users", ...(c.dialect ? {} : { dialect: "postgresql" }) },
      { count: 3, seed: "khmer", locale: "kh", table: "customers", ...(c.dialect ? {} : { dialect: "mysql" }) },
    ],
    related: c.related,
    refs: c.refs ?? ["sqlInsert"],
    what: c.what,
    run: (o) => {
      const run = startRun(o, { count: c.count ?? 5, format: "sql" });
      const d = dialectOf(run, c.dialect);
      const rows = makeRows(run, o.str("fields", fields) ?? fields);
      const table = o.str("table", "data") ?? "data";
      return text(c.build(rows, run, d, table), `${c.name}.sql`, { seed: run.seed, rows: rows.length, dialect: d }, SQL_MIME);
    },
  };
}

const header = (what: string, run: Run, d: Dialect) => `-- ${what} (synthetic test data, dialect ${d}, seed ${run.seed})`;
const plainInsert =
  (extraCreate = false): SqlCfg["build"] =>
  (rows, run, d, table) =>
    [
      header("INSERT statements", run, d),
      ...(extraCreate || run.o.bool("createTable", false) ? [createTable(d, table, rows, "id" in rows[0] ? "id" : undefined)] : []),
      insertSql(d, table, rows, 1),
    ].join("\n");

const dbTool = (d: Dialect, what: [string, string], related: string[]): Body =>
  sqlTool({
    dialect: d,
    extra: [{ name: "createTable", type: "boolean", default: true }, n("batch", 1, 1, 1000)],
    what,
    related,
    name: `${d}-data`,
    build: (rows, run, dd, table) =>
      [
        header(`${dd} data`, run, dd),
        ...(run.o.bool("createTable", true) ? [createTable(dd, table, rows, "id")] : []),
        insertSql(dd, table, rows, run.o.int("batch", 1, 1, 1000)),
      ].join("\n"),
    samples: [
      { count: 3, seed: "demo", table: "users", createTable: true, batch: 1 },
      { count: 4, seed: "khmer", locale: "kh", table: "customers", createTable: false, batch: 2 },
    ],
  });

function schemaRows(run: Run, ddl: string): { table: string; rows: Row[] }[] {
  const tables = parseCreateTables(ddl);
  const per: Record<string, number> = {};
  return tables.map((t, ti) => {
    const specs = t.columns.map((c, i) => fieldForColumn(c, i, per));
    const gen = rowGenerator(parseFields(specs.join(",")), run.rng.fork(`tbl${ti}`), run.loc, run.anchor);
    const rows = Array.from({ length: run.count }, (_, i) => gen(i));
    per[t.table] = run.count;
    return { table: t.table, rows };
  });
}

export const databaseTools: Record<string, Body> = {
  "sql-insert-generator": sqlTool({
    extra: [{ name: "createTable", type: "boolean", default: false }],
    what: ["SQL INSERT statements", "សេចក្តីថ្លែង SQL INSERT"],
    related: ["sql-bulk-insert-generator", "sql-seed-data-generator", "database-row-generator"],
    name: "insert",
    build: plainInsert(),
  }),
  "sql-update-test-data-generator": sqlTool({
    what: ["SQL UPDATE statements", "សេចក្តីថ្លែង SQL UPDATE"],
    related: ["sql-insert-generator", "sql-test-data-generator", "database-record-generator"],
    name: "update",
    extra: [{ name: "keyColumn", type: "text", default: "id" }],
    build: (rows, run, d, table) => {
      const key = run.o.str("keyColumn", "id") ?? "id";
      const cols = Object.keys(rows[0]).filter((c) => c !== key);
      if (!(key in rows[0])) fail("unknownColumn", { column: key });
      return [header("UPDATE statements", run, d), updateSql(d, table, rows, key, cols)].join("\n");
    },
  }),
  "sql-seed-data-generator": sqlTool({
    extra: [{ name: "reset", type: "boolean", default: true }],
    what: ["SQL seed scripts", "ស្គ្រីប SQL seed"],
    related: ["database-seeder-generator", "sql-insert-generator", "database-migration-test-data-generator"],
    name: "seed",
    build: (rows, run, d, table) =>
      [
        header("seed script", run, d),
        // Oracle opens a transaction implicitly; "BEGIN" there starts a PL/SQL block, where CREATE TABLE is an error.
        ...(d === "oracle" ? [] : [d === "sqlserver" ? "BEGIN TRANSACTION;" : "BEGIN;"]),
        createTable(d, table, rows, "id")
          .replace("CREATE TABLE", d === "oracle" ? "CREATE TABLE" : "CREATE TABLE IF NOT EXISTS")
          .replace(/IF NOT EXISTS (?=.*)/, d === "sqlserver" ? "" : "IF NOT EXISTS "),
        ...(run.o.bool("reset", true) ? [`DELETE FROM ${ident(d, table)};`] : []),
        insertSql(d, table, rows, 1),
        "COMMIT;",
      ].join("\n"),
  }),
  "sql-bulk-insert-generator": sqlTool({
    count: 100,
    extra: [n("batch", 50, 2, 1000)],
    what: ["multi-row SQL INSERT batches", "ក្រុម SQL INSERT ច្រើនជួរ"],
    related: ["sql-insert-generator", "bulk-sql-generator", "large-dataset-generator"],
    name: "bulk-insert",
    build: (rows, run, d, table) => [header("bulk INSERT", run, d), insertSql(d, table, rows, run.o.int("batch", 50, 2, 1000))].join("\n"),
    samples: [
      { count: 6, seed: "demo", table: "users", dialect: "postgresql", batch: 3 },
      { count: 6, seed: "my", table: "users", dialect: "mysql", batch: 2, locale: "kh" },
    ],
  }),
  "database-table-data-generator": records({
    fields: DEFAULT,
    what: ["table data", "ទិន្នន័យតារាង"],
    related: ["database-row-generator", "database-record-generator", "sql-insert-generator"],
    refs: ["sqlInsert"],
    name: "table-data",
  }),
  "database-record-generator": records({
    fields: DEFAULT,
    count: 1,
    what: ["database records", "កំណត់ត្រាមូលដ្ឋានទិន្នន័យ"],
    related: ["database-row-generator", "database-table-data-generator", "sql-update-test-data-generator"],
    refs: ["sqlInsert"],
    name: "record",
  }),
  "database-row-generator": records({
    fields: DEFAULT,
    count: 20,
    format: "csv",
    what: ["database rows", "ជួរមូលដ្ឋានទិន្នន័យ"],
    related: ["database-table-data-generator", "database-column-data-generator", "sql-insert-generator"],
    refs: ["sqlInsert"],
    name: "rows",
  }),
  "database-column-data-generator": {
    options: [
      countOpt(10),
      seedOpt,
      localeOpt(),
      { name: "fieldType", type: "text", default: "fullName" },
      { name: "nullRate", type: "number", default: 0, min: 0, max: 100 },
      sel("format", ["lines", "json", "sql"], "lines"),
      tableOpt,
      { name: "column", type: "text", default: "value" },
    ],
    samples: [
      { count: 5, seed: "demo", fieldType: "email", nullRate: 20, format: "lines" },
      { count: 4, seed: "sql", fieldType: "int(1;100)", format: "sql", table: "t", column: "qty" },
    ],
    related: ["database-null-value-generator", "database-unique-value-generator", "database-row-generator"],
    refs: ["sqlInsert"],
    what: ["one column of values", "តម្លៃនៃជួរឈរមួយ"],
    run: (o) => {
      const run = startRun(o, { count: 10, format: "lines" });
      const col = o.str("column", "value") ?? "value";
      const type = o.str("fieldType", "fullName") ?? "fullName";
      const rate = o.num("nullRate", 0, 0, 100) / 100;
      const vals = makeRows(run, `v:${type}`).map((r, i) => (run.rng.fork(`n${i}`).bool(rate) ? null : r.v));
      if (run.format === "json") return text(JSON.stringify(vals, null, 2), "column.json", { seed: run.seed }, "application/json");
      if (run.format === "sql")
        return text(
          insertSql(
            "postgresql",
            o.str("table", "data") ?? "data",
            vals.map((v) => ({ [col]: v })),
          ),
          "column.sql",
          { seed: run.seed },
          SQL_MIME,
        );
      return text(vals.map((v) => (v === null ? "NULL" : String(v))).join("\n"), "column.txt", { seed: run.seed });
    },
  },
  "database-schema-test-data-generator": {
    options: [countOpt(5, 2000), seedOpt, localeOpt(), { name: "input", type: "textarea" }],
    input: true,
    samples: [
      {
        input:
          "CREATE TABLE customers (id INT PRIMARY KEY, full_name VARCHAR(80), email VARCHAR(120), balance DECIMAL(10,2), created_at TIMESTAMP);",
        count: 3,
        seed: "demo",
      },
      {
        input:
          "CREATE TABLE a (id INT PRIMARY KEY, name VARCHAR(50));\nCREATE TABLE b (id INT PRIMARY KEY, a_id INT REFERENCES a(id), qty INT);",
        count: 3,
        seed: "fk",
        locale: "kh",
      },
    ],
    related: ["database-foreign-key-data-generator", "sql-insert-generator", "database-seeder-generator"],
    refs: ["sqlInsert"],
    what: ["INSERT statements for your CREATE TABLE schema", "INSERT សម្រាប់គ្រោង CREATE TABLE របស់អ្នក"],
    run: (o, input) => {
      if (!input.trim()) fail("inputRequired");
      const run = startRun(o, { count: 5, format: "sql" });
      const out = schemaRows(run, input).map((t) => insertSql("postgresql", t.table, t.rows));
      return text(
        [header("rows for the pasted schema", run, "postgresql"), ...out].join("\n"),
        "schema-data.sql",
        { seed: run.seed },
        SQL_MIME,
      );
    },
  },
  "database-foreign-key-data-generator": {
    options: [
      n("parents", 5, 1, 5000),
      n("children", 15, 1, 20000),
      seedOpt,
      localeOpt(),
      { name: "parentTable", type: "text", default: "customers" },
      { name: "childTable", type: "text", default: "orders" },
      dialectOpt,
      { name: "orphanRate", type: "number", default: 0, min: 0, max: 100 },
    ],
    samples: [
      { parents: 3, children: 6, seed: "demo", parentTable: "customers", childTable: "orders", dialect: "postgresql", orphanRate: 0 },
      { parents: 2, children: 5, seed: "orphans", parentTable: "users", childTable: "posts", dialect: "mysql", orphanRate: 40 },
    ],
    related: ["database-relationship-data-generator", "database-primary-key-generator", "relational-data-generator"],
    refs: ["sqlInsert"],
    what: ["child rows whose foreign keys point at parent rows", "ជួរកូនដែលសោបរទេសចង្អុលទៅជួរមេ"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "sql" });
      const d = dialectOf(run);
      const [np, nc] = [o.int("parents", 5, 1, 5000), o.int("children", 15, 1, 20000)];
      const orphan = o.num("orphanRate", 0, 0, 100) / 100;
      const parents = makeRows({ ...run, count: np }, "id:seq(1),name:fullName,email");
      const kids = makeRows({ ...run, count: nc, rng: run.rng.fork("kids") }, "id:seq(1),total:decimal(1;900;2),placed:date").map(
        (r, i) => ({
          id: r.id,
          parent_id: run.rng.fork(`fk${i}`).bool(orphan) ? np + 1000 + i : run.rng.fork(`fk${i}`).int(1, np),
          total: r.total,
          placed: r.placed,
        }),
      );
      const pt = o.str("parentTable", "customers") ?? "customers";
      const ct = o.str("childTable", "orders") ?? "orders";
      return text(
        [header("parent rows then child rows", run, d), insertSql(d, pt, parents), insertSql(d, ct, kids)].join("\n"),
        "foreign-keys.sql",
        { seed: run.seed, parents: np, children: nc },
        SQL_MIME,
      );
    },
  },
  "database-relationship-data-generator": {
    options: [
      n("left", 5, 1, 2000),
      n("right", 4, 1, 2000),
      n("links", 8, 1, 10000),
      seedOpt,
      localeOpt(),
      sel("relation", ["one-to-many", "many-to-many"], "many-to-many"),
      dialectOpt,
    ],
    samples: [
      { left: 3, right: 3, links: 5, seed: "demo", relation: "many-to-many", dialect: "postgresql" },
      { left: 3, right: 4, links: 6, seed: "o2m", relation: "one-to-many", dialect: "sqlite" },
    ],
    related: ["database-foreign-key-data-generator", "relational-data-generator", "relationship-based-data-generator"],
    refs: ["sqlInsert"],
    what: ["one-to-many and many-to-many link rows", "ជួរភ្ជាប់មួយទៅច្រើន និងច្រើនទៅច្រើន"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "sql" });
      const d = dialectOf(run);
      const [l, r, k] = [o.int("left", 5, 1, 2000), o.int("right", 4, 1, 2000), o.int("links", 8, 1, 10000)];
      const left = makeRows({ ...run, count: l }, "id:seq(1),name:fullName");
      const right = makeRows({ ...run, count: r, rng: run.rng.fork("r") }, "id:seq(1),title:title");
      if (o.str("relation", "many-to-many") === "one-to-many") {
        const rr = right.map((x, i) => ({ ...x, left_id: run.rng.fork(`o${i}`).int(1, l) }));
        return text(
          [header("one-to-many", run, d), insertSql(d, "authors", left), insertSql(d, "books", rr)].join("\n"),
          "relationship.sql",
          { seed: run.seed },
          SQL_MIME,
        );
      }
      if (k > l * r) fail("notEnoughUnique", { what: "links" });
      const seen = new Set<string>();
      const links: Row[] = [];
      while (links.length < k) {
        const a = run.rng.int(1, l);
        const b = run.rng.int(1, r);
        if (seen.has(`${a}-${b}`)) continue;
        seen.add(`${a}-${b}`);
        links.push({ student_id: a, course_id: b });
      }
      return text(
        [
          header("many-to-many with a junction table", run, d),
          insertSql(d, "students", left),
          insertSql(d, "courses", right),
          insertSql(d, "enrollments", links),
        ].join("\n"),
        "relationship.sql",
        { seed: run.seed },
        SQL_MIME,
      );
    },
  },
  "database-unique-value-generator": list({
    extra: [sel("kind", ["email", "username", "code", "uuid", "sku"], "email"), n("length", 8, 4, 32)],
    what: ["unique column values", "តម្លៃជួរឈរមិនស្ទួន"],
    gen: () => "",
    finish: (_v, run) => {
      const kind = run.o.str("kind", "email") ?? "email";
      const seen = new Set<string>();
      const out: string[] = [];
      let i = 0;
      while (out.length < run.count) {
        const r = run.rng.fork(`u${i++}`);
        const v =
          kind === "uuid"
            ? uuidV4(r)
            : kind === "code"
              ? r.chars(run.o.int("length", 8, 4, 32), "ABCDEFGHJKLMNPQRSTUVWXYZ23456789")
              : kind === "sku"
                ? `${r.chars(3, "ABCDEFGHJKLMNPQRSTUVWXYZ")}-${r.chars(5, "0123456789")}`
                : kind === "username"
                  ? `${r.chars(6, "abcdefghijklmnopqrstuvwxyz")}${i}`
                  : `${r.chars(6, "abcdefghijklmnopqrstuvwxyz")}${i}@example.com`;
        if (!seen.has(v)) {
          seen.add(v);
          out.push(v);
        }
      }
      return out;
    },
    related: ["unique-random-value-generator", "unique-value-generator", "database-primary-key-generator"],
    refs: ["sqlInsert"],
    samples: [
      { count: 4, seed: "demo", kind: "email" },
      { count: 4, seed: "codes", kind: "code", length: 10, format: "json" },
    ],
    name: "unique-db-values",
  }),
  "database-null-value-generator": sqlTool({
    extra: [{ name: "nullRate", type: "number", default: 30, min: 0, max: 100 }],
    what: ["rows with NULL values", "ជួរដែលមានតម្លៃ NULL"],
    related: ["database-column-data-generator", "null-value-generator", "sql-insert-generator"],
    name: "nulls",
    build: (rows, run, d, table) => {
      const rate = run.o.num("nullRate", 30, 0, 100) / 100;
      const withNulls = rows.map((r, i) =>
        Object.fromEntries(Object.entries(r).map(([k, v], j) => [k, k !== "id" && run.rng.fork(`nv${i}_${j}`).bool(rate) ? null : v])),
      );
      return [header("INSERT statements with NULLs", run, d), insertSql(d, table, withNulls)].join("\n");
    },
  }),
  "database-migration-test-data-generator": sqlTool({
    extra: [n("version", 2, 1, 9999), { name: "description", type: "text", default: "seed_test_data" }],
    what: ["Flyway-style migration with test data", "ការធ្វើចំណាកស្រុកបែប Flyway ជាមួយទិន្នន័យសាកល្បង"],
    related: ["flyway-seed-migration-generator", "sql-seed-data-generator", "database-seeder-generator"],
    refs: ["flyway"],
    name: "migration",
    build: (rows, run, d, table) =>
      [
        `-- V${run.o.int("version", 2, 1, 9999)}__${(run.o.str("description", "seed_test_data") ?? "seed").replace(/[^A-Za-z0-9_]/g, "_")}.sql`,
        header("test-data migration - never run it on production", run, d),
        createTable(d, table, rows, "id"),
        insertSql(d, table, rows, 1),
      ].join("\n"),
  }),
  "postgresql-data-generator": dbTool(
    "postgresql",
    ["PostgreSQL data", "ទិន្នន័យ PostgreSQL"],
    ["mysql-data-generator", "sql-insert-generator", "database-seeder-generator"],
  ),
  "mysql-data-generator": dbTool(
    "mysql",
    ["MySQL data", "ទិន្នន័យ MySQL"],
    ["mariadb-data-generator", "postgresql-data-generator", "sql-insert-generator"],
  ),
  "mariadb-data-generator": dbTool(
    "mariadb",
    ["MariaDB data", "ទិន្នន័យ MariaDB"],
    ["mysql-data-generator", "postgresql-data-generator", "sql-insert-generator"],
  ),
  "oracle-data-generator": dbTool(
    "oracle",
    ["Oracle data", "ទិន្នន័យ Oracle"],
    ["sql-server-data-generator", "postgresql-data-generator", "sql-insert-generator"],
  ),
  "sql-server-data-generator": dbTool(
    "sqlserver",
    ["SQL Server data", "ទិន្នន័យ SQL Server"],
    ["oracle-data-generator", "postgresql-data-generator", "sql-insert-generator"],
  ),
  "sqlite-data-generator": dbTool(
    "sqlite",
    ["SQLite data", "ទិន្នន័យ SQLite"],
    ["postgresql-data-generator", "mysql-data-generator", "sql-insert-generator"],
  ),
  "mongodb-document-generator": {
    ...records({
      fields: "name:fullName,email,city,age:int(18;70),active:boolean,joined:datetime",
      formats: ["json", "jsonl", "shell"],
      what: ["MongoDB documents", "ឯកសារ MongoDB"],
      related: ["elasticsearch-document-generator", "redis-key-value-data-generator", "json-array-generator"],
      name: "mongo",
      refs: ["faker"],
      post: (rows, run) =>
        rows.map((r, i) => ({ _id: { $oid: objectId(run.rng.fork(`oid${i}`), run.anchor) }, ...r, joined: { $date: String(r.joined) } })),
    }),
    run: async (o) => {
      const run = startRun(o, { count: 10, format: "json" });
      const spec = parseFields(o.str("fields", "name:fullName,email,city,age:int(18;70),active:boolean,joined:datetime") ?? "");
      const gen = rowGenerator(spec, run.rng, run.loc, run.anchor);
      const docs: Record<string, unknown>[] = Array.from({ length: run.count }, (_, i) => ({
        _id: { $oid: objectId(run.rng.fork(`oid${i}`), run.anchor) },
        ...gen(i),
      }));
      const wrapped = docs.map((dd) => ({ ...dd, ...(typeof dd.joined === "string" ? { joined: { $date: dd.joined } } : {}) }));
      if (run.format === "jsonl")
        return text(wrapped.map((x) => JSON.stringify(x)).join("\n"), "mongo.jsonl", { seed: run.seed }, "application/x-ndjson");
      if (run.format === "shell")
        return text(
          `db.${o.str("table", "data")}.insertMany(${JSON.stringify(wrapped, null, 2)});`,
          "mongo.js",
          { seed: run.seed },
          "text/javascript",
        );
      return text(JSON.stringify(wrapped, null, 2), "mongo.json", { seed: run.seed }, "application/json");
    },
  },
  "redis-key-value-data-generator": {
    options: [
      countOpt(5),
      seedOpt,
      localeOpt(),
      { name: "fields", type: "textarea", default: "name:fullName,email,city" },
      { name: "prefix", type: "text", default: "user:" },
      sel("style", ["hash", "string", "json"], "hash"),
    ],
    samples: [
      { count: 3, seed: "demo", prefix: "user:", style: "hash" },
      { count: 3, seed: "khmer", locale: "kh", prefix: "cust:", style: "json" },
    ],
    related: ["redis-stream-data-generator", "key-value-data-generator", "mongodb-document-generator"],
    refs: ["faker"],
    what: ["Redis commands", "ពាក្យបញ្ជា Redis"],
    run: (o) => {
      const run = startRun(o, { count: 5, format: "lines" });
      const rows = makeRows(run, o.str("fields", "name:fullName,email,city") ?? "");
      const p = o.str("prefix", "user:") ?? "";
      const q = (v: unknown) => `"${String(v).replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
      const style = o.str("style", "hash");
      const lines = rows.map((r, i) =>
        style === "hash"
          ? `HSET ${p}${i + 1} ${Object.entries(r)
              .map(([k, v]) => `${k} ${q(v)}`)
              .join(" ")}`
          : style === "json"
            ? `SET ${p}${i + 1} ${q(JSON.stringify(r))}`
            : `SET ${p}${i + 1} ${q(Object.values(r)[0])}`,
      );
      return text(lines.join("\n"), "redis.txt", { seed: run.seed });
    },
  },
  "redis-stream-data-generator": {
    options: [
      countOpt(5),
      seedOpt,
      localeOpt(),
      { name: "stream", type: "text", default: "events" },
      { name: "fields", type: "textarea", default: "user:username,action:pick(login;logout;purchase;view),amount:decimal(1;100;2)" },
    ],
    samples: [
      { count: 3, seed: "demo", stream: "events" },
      { count: 3, seed: "orders", stream: "orders", fields: "order:seq(1),status:orderStatus" },
    ],
    related: ["redis-key-value-data-generator", "kafka-message-generator", "server-sent-event-generator"],
    refs: ["faker"],
    what: ["Redis stream entries", "ធាតុ Redis stream"],
    run: (o) => {
      const run = startRun(o, { count: 5, format: "lines" });
      const rows = makeRows(run, o.str("fields", "user:username,action:pick(login;logout)") ?? "");
      const s = o.str("stream", "events") ?? "events";
      return text(
        rows
          .map(
            (r, i) =>
              `XADD ${s} ${run.anchor + i * 1000}-0 ${Object.entries(r)
                .map(([k, v]) => `${k} "${String(v).replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`)
                .join(" ")}`,
          )
          .join("\n"),
        "redis-stream.txt",
        { seed: run.seed },
      );
    },
  },
  "elasticsearch-document-generator": {
    options: [
      countOpt(5),
      seedOpt,
      localeOpt(),
      { name: "index", type: "text", default: "people" },
      { name: "fields", type: "textarea", default: "name:fullName,email,city,age:int(18;70),joined:date" },
    ],
    samples: [
      { count: 3, seed: "demo", index: "people" },
      { count: 3, seed: "khmer", locale: "kh", index: "customers" },
    ],
    related: ["mongodb-document-generator", "json-lines-generator", "bulk-json-generator"],
    refs: ["faker"],
    what: ["Elasticsearch bulk documents", "ឯកសារ Elasticsearch bulk"],
    run: (o) => {
      const run = startRun(o, { count: 5, format: "jsonl" });
      const rows = makeRows(run, o.str("fields", "name:fullName") ?? "");
      const idx = o.str("index", "people") ?? "people";
      return text(
        rows.map((r, i) => `${JSON.stringify({ index: { _index: idx, _id: String(i + 1) } })}\n${JSON.stringify(r)}`).join("\n"),
        "bulk.ndjson",
        { seed: run.seed },
        "application/x-ndjson",
      );
    },
  },
  "database-fixture-generator": {
    options: [
      countOpt(5),
      seedOpt,
      localeOpt(),
      { name: "fields", type: "textarea", default: DEFAULT },
      tableOpt,
      sel("format", ["yaml", "json", "xml"], "yaml"),
    ],
    samples: [
      { count: 2, seed: "demo", table: "users", format: "yaml" },
      { count: 2, seed: "dbunit", table: "users", format: "xml", locale: "kh" },
    ],
    related: ["database-seeder-generator", "sql-test-fixture-generator", "django-fixture-generator"],
    refs: ["faker"],
    what: ["database fixtures", "fixture មូលដ្ឋានទិន្នន័យ"],
    run: (o) => {
      const run = startRun(o, { count: 5, format: "yaml" });
      const rows = makeRows(run, o.str("fields", DEFAULT) ?? DEFAULT);
      const t = o.str("table", "data") ?? "data";
      const f = run.format;
      if (f === "xml")
        return text(
          `<?xml version="1.0" encoding="UTF-8"?>\n<dataset>\n${rows
            .map(
              (r) =>
                `  <${t} ${Object.entries(r)
                  .map(([k, v]) => `${k}="${String(v).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;")}"`)
                  .join(" ")}/>`,
            )
            .join("\n")}\n</dataset>`,
          "fixture.xml",
          { seed: run.seed },
          "application/xml",
        );
      if (f === "json")
        return text(
          JSON.stringify(
            rows.map((r, i) => ({ model: t, pk: i + 1, fields: r })),
            null,
            2,
          ),
          "fixture.json",
          { seed: run.seed },
          "application/json",
        );
      return text(
        rows
          .map(
            (r, i) =>
              `${t}_${i + 1}:\n${Object.entries(r)
                .map(([k, v]) => `  ${k}: ${serialize([{ v }], "yaml").slice(5)}`)
                .join("\n")}`,
          )
          .join("\n"),
        "fixture.yaml",
        { seed: run.seed },
        "application/yaml",
      );
    },
  },
  "database-seeder-generator": sqlTool({
    extra: [sel("mode", ["truncate-insert", "upsert"], "truncate-insert")],
    what: ["repeatable database seed scripts", "ស្គ្រីប seed មូលដ្ឋានទិន្នន័យដែលអាចដំណើរការម្តងទៀត"],
    related: ["sql-seed-data-generator", "database-fixture-generator", "spring-boot-data-seeder-generator"],
    name: "seeder",
    build: (rows, run, d, table) => {
      const mode = run.o.str("mode", "truncate-insert");
      const ins = insertSql(d, table, rows, 1);
      if (mode === "upsert") {
        const suffix = d === "postgresql" || d === "sqlite" ? " ON CONFLICT (id) DO NOTHING" : "";
        // Oracle and SQL Server have no conflict clause: each row is inserted only while its id is absent.
        const guarded = (d === "oracle" || d === "sqlserver") && "id" in (rows[0] ?? {});
        const cols = columns(rows);
        const body = guarded
          ? rows
              .map(
                (r) =>
                  `INSERT INTO ${ident(d, table)} (${cols.map((c) => ident(d, c)).join(", ")}) SELECT ${cols.map((c) => literal(d, r[c])).join(", ")}${d === "oracle" ? " FROM dual" : ""} WHERE NOT EXISTS (SELECT 1 FROM ${ident(d, table)} WHERE ${ident(d, "id")} = ${literal(d, r.id)});`,
              )
              .join("\n")
          : d === "mysql" || d === "mariadb"
            ? ins.replaceAll("INSERT INTO", "INSERT IGNORE INTO")
            : ins.replace(/;$/gm, `${suffix};`);
        return [header("idempotent seed (existing ids are kept)", run, d), body].join("\n");
      }
      return [
        header("truncate then insert", run, d),
        d === "sqlite" ? `DELETE FROM ${ident(d, table)};` : `TRUNCATE TABLE ${ident(d, table)};`,
        ins,
      ].join("\n");
    },
  }),
  "database-anonymized-data-generator": {
    options: [
      seedOpt,
      localeOpt(),
      { name: "input", type: "textarea" },
      { name: "columns", type: "text", default: "" },
      sel("format", ["csv", "json", "sql"], "csv"),
      tableOpt,
    ],
    input: true,
    samples: [
      {
        input: "id,name,email,city\n1,Real Person,real@company.com,Phnom Penh\n2,Another One,other@company.com,Siem Reap",
        seed: "demo",
        columns: "",
      },
      {
        input: "id,full_name,phone\n1,Jane Roe,+1 555 0100",
        seed: "kh",
        columns: "full_name:fullName,phone:phone",
        locale: "kh",
        format: "json",
      },
    ],
    related: ["dataset-anonymizer", "dataset-masking-tool", "dataset-pseudonymization-tool"],
    refs: ["nist"],
    what: ["anonymized copies of a pasted table", "ច្បាប់ចម្លងអនាមិកនៃតារាងដែលបានបិទភ្ជាប់"],
    run: (o, input) => {
      const rows = parseRows(input);
      const run = startRun(o, { count: rows.length, format: "csv" });
      const map = new Map<string, string>();
      const given = (o.str("columns", "") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const g of given) {
        const [c, t] = g.split(":");
        map.set(c, t ?? "word");
      }
      const auto: [RegExp, string][] = [
        [/e-?mail/i, "email"],
        [/phone|mobile|tel/i, "phone"],
        [/first/i, "firstName"],
        [/last|surname/i, "lastName"],
        [/name/i, "fullName"],
        [/city/i, "city"],
        [/address|street/i, "address"],
        [/user/i, "username"],
        [/dob|birth/i, "dob"],
      ];
      if (!given.length)
        for (const c of Object.keys(rows[0] ?? {}))
          for (const [re, t] of auto)
            if (re.test(c)) {
              map.set(c, t);
              break;
            }
      const out = rows.map((r, i) =>
        Object.fromEntries(
          Object.entries(r).map(([k, v]) => [
            k,
            map.has(k) ? makeRows({ ...run, count: 1, rng: run.rng.fork(`a${i}${k}`) }, `v:${map.get(k)}`)[0].v : v,
          ]),
        ),
      );
      const f = (run.format === "json" || run.format === "sql" ? run.format : "csv") as Format;
      return text(
        serialize(out, f, { table: o.str("table", "data") ?? "data" }),
        `anonymized.${FORMAT_EXT[f][0]}`,
        { seed: run.seed, rows: out.length, anonymizedColumns: [...map.keys()].join(",") },
        FORMAT_EXT[f][1],
      );
    },
  },
};
