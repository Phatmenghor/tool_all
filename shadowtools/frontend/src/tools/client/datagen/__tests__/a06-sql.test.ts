/* A06: generated SQL is executed by SQLite (node:sqlite) and read back; dialect quoting and literal rules are checked
 * against each vendor's syntax; Redis and Elasticsearch commands are re-read with their own quoting rules. */
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { DG_ENGINES } from "..";
import { isDate, isDateTime, isReservedEmail } from "./a06-validators";

// ";" separates the arguments of a field type, so it cannot be part of a constant.
const NOTE = `O'Brien "q" \\ -- , (x)`;
const FIELDS = `id:seq(1),name:fullName,email,balance:decimal(0;5000;2),active:boolean,created_at:datetime,note:constant(${NOTE})`;
const COLS = "id name email balance active created_at note".split(" ");
type Row = Record<string, unknown>;

const gen = async (slug: string, o: Record<string, unknown> = {}, text = "") =>
  (
    (await DG_ENGINES[slug]({ options: { seed: "a06", locale: "en", fields: FIELDS, count: 7, table: "users", ...o }, text })) as {
      text: string;
    }
  ).text;
async function seeded(slug: string, o: Record<string, unknown> = {}, text = "") {
  const out = await gen(slug, o, text);
  expect(await gen(slug, o, text)).toBe(out);
  expect(await gen(slug, { ...o, seed: "other" }, text)).not.toBe(out);
  return out;
}
const DIALECTS = ["postgresql", "mysql", "mariadb", "oracle", "sqlserver", "sqlite"];

/** Vendor spellings SQLite does not know, mapped to the equivalent it does. */
function toSqlite(sql: string, dialect: string) {
  let s = sql.replace(/\b(TIMESTAMP|DATE) (?=')/g, "").replace(/\bN(?='[^,]*[^\x00-\x7f])/g, "");
  s = s.replace(/^TRUNCATE TABLE /gm, "DELETE FROM ");
  if (dialect === "mysql" || dialect === "mariadb") s = s.replace(/\\\\/g, "\\").replace(/^INSERT IGNORE INTO/gm, "INSERT OR IGNORE INTO");
  // Oracle opens the transaction implicitly.
  if (dialect === "oracle" && /^COMMIT;/m.test(s)) s = `BEGIN;\n${s}`;
  return s;
}
function dialectRules(sql: string, dialect: string) {
  const body = sql.replace(/^--.*$/gm, "").replace(/N?'(?:[^']|'')*'/g, "''");
  if (dialect === "mysql" || dialect === "mariadb") expect(body).not.toMatch(/["[]/);
  else if (dialect === "sqlserver") expect(body).not.toMatch(/["`]|\bTRUE\b|\bFALSE\b|\bBOOLEAN\b/);
  else expect(body).not.toMatch(/[`[]/);
  if (dialect === "oracle") expect(body).not.toMatch(/\bTRUE\b|\bFALSE\b|\bBOOLEAN\b|\bBIGINT\b|^BEGIN;|\bIF NOT EXISTS\b/m);
  // MySQL has no 'T…Z' datetime literal.
  if (dialect === "mysql" || dialect === "mariadb") expect(sql).not.toMatch(/'\d{4}-\d\d-\d\dT[\d:]+Z'/);
}
const plain = () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE users (${COLS.map((c) => (c === "id" ? "id INTEGER PRIMARY KEY" : c)).join(",")})`);
  return db;
};
const all = (db: DatabaseSync, t = "users") => db.prepare(`SELECT * FROM ${t}`).all() as Row[];
function checkRows(rows: Row[], n = 7) {
  expect(rows).toHaveLength(n);
  expect(rows.map((r) => Number(r.id))).toEqual(Array.from({ length: n }, (_, i) => i + 1));
  for (const r of rows) {
    if (r.name !== null) expect(String(r.name)).toMatch(/^\S+ \S+/);
    if (r.email !== null) expect(isReservedEmail(r.email), String(r.email)).toBe(true);
    if (r.note !== null) expect(r.note).toBe(NOTE);
    if (r.balance !== null)
      expect(Number(r.balance) >= 0 && Number(r.balance) <= 5000 && Math.round(Number(r.balance) * 100) / 100 === Number(r.balance)).toBe(
        true,
      );
    if (r.active !== null) expect([0, 1]).toContain(Number(r.active));
    if (r.created_at !== null) expect(isDateTime(String(r.created_at).replace(" ", "T").replace(/Z?$/, "Z"))).toBe(true);
  }
}

describe("a06 SQL generators run in SQLite", () => {
  for (const slug of ["sql-insert-generator", "sql-bulk-insert-generator", "database-null-value-generator"])
    it(`[${slug}] inserts every row in all six dialects`, async () => {
      for (const dialect of DIALECTS) {
        const sql = await seeded(slug, { dialect, batch: 3, nullRate: 30 });
        dialectRules(sql, dialect);
        const db = plain();
        db.exec(toSqlite(sql, dialect));
        const rows = all(db);
        checkRows(rows);
        const nulls = rows.flatMap((r) => Object.values(r)).filter((v) => v === null).length;
        if (slug === "database-null-value-generator") expect(nulls > 5 && nulls < 30, `${nulls} NULLs`).toBe(true);
        else expect(nulls).toBe(0);
        if (slug === "sql-bulk-insert-generator") expect(sql.match(/INSERT INTO/g)).toHaveLength(dialect === "oracle" ? 7 : 3);
      }
    });

  it("[sql-update-test-data-generator] updates exactly the keyed rows", async () => {
    for (const dialect of DIALECTS) {
      const sql = await seeded("sql-update-test-data-generator", { dialect });
      dialectRules(sql, dialect);
      const db = plain();
      for (let i = 1; i <= 8; i++) db.exec(`INSERT INTO users(id) VALUES (${i})`);
      db.exec(toSqlite(sql, dialect));
      const rows = all(db);
      checkRows(rows.slice(0, 7));
      expect(rows[7].name).toBeNull();
    }
  });

  for (const [slug, creates] of [
    ["sql-seed-data-generator", true],
    ["database-migration-test-data-generator", true],
    ["postgresql-data-generator", true],
    ["mysql-data-generator", true],
    ["mariadb-data-generator", true],
    ["oracle-data-generator", true],
    ["sql-server-data-generator", true],
    ["sqlite-data-generator", true],
  ] as const)
    it(`[${slug}] creates the table and loads it`, async () => {
      const own =
        /^(postgresql|mysql|mariadb|oracle|sqlite)-data/.exec(slug)?.[1] ?? (slug === "sql-server-data-generator" ? "sqlserver" : null);
      for (const dialect of own ? [own] : DIALECTS) {
        const sql = await seeded(slug, { dialect, createTable: creates, version: 12, description: "my seed!" });
        dialectRules(sql, dialect);
        const db = new DatabaseSync(":memory:");
        db.exec(toSqlite(sql, dialect).replace(/NVARCHAR\(MAX\)/g, "TEXT"));
        checkRows(all(db));
        const info = db.prepare("SELECT name, pk FROM pragma_table_info('users')").all() as { name: string; pk: number }[];
        expect(info.map((c) => c.name)).toEqual(COLS);
        expect(info.filter((c) => c.pk).map((c) => c.name)).toEqual(["id"]);
        if (slug === "database-migration-test-data-generator") expect(sql.split("\n")[0]).toBe("-- V12__my_seed_.sql");
      }
    });

  it("[database-seeder-generator] empties the table and reloads it, or upserts", async () => {
    for (const dialect of DIALECTS) {
      const sql = await seeded("database-seeder-generator", { dialect, mode: "truncate-insert" });
      dialectRules(sql, dialect);
      const db = plain();
      db.exec("INSERT INTO users(id) VALUES (99)");
      db.exec(toSqlite(sql, dialect));
      checkRows(all(db));
      const up = await gen("database-seeder-generator", { dialect, mode: "upsert" });
      dialectRules(up, dialect);
      if (dialect === "mysql" || dialect === "mariadb") expect(up.match(/^INSERT IGNORE INTO/gm)).toHaveLength(7);
      // Every dialect must be rerunnable: the second run keeps the existing ids.
      db.exec("CREATE TABLE dual (x); INSERT INTO dual VALUES (1)");
      db.exec("DELETE FROM users");
      db.exec(toSqlite(up, dialect));
      db.exec(toSqlite(up, dialect));
      checkRows(all(db));
    }
  });

  const DDL =
    "CREATE TABLE a (id INT PRIMARY KEY, name VARCHAR(50) NOT NULL, email VARCHAR(80), born DATE);\nCREATE TABLE b (id INT PRIMARY KEY, a_id INT REFERENCES a(id), qty INT);";
  for (const slug of ["database-schema-test-data-generator", "multi-table-dataset-generator"])
    it(`[${slug}] rows satisfy the pasted schema including foreign keys`, async () => {
      const sql = await seeded(slug, {}, DDL);
      const db = new DatabaseSync(":memory:");
      db.exec("PRAGMA foreign_keys = ON");
      db.exec(DDL);
      db.exec(sql);
      expect(all(db, "a")).toHaveLength(7);
      expect(all(db, "b")).toHaveLength(7);
      for (const r of all(db, "a")) expect([typeof r.name, isReservedEmail(r.email), isDate(r.born)]).toEqual(["string", true, true]);
      for (const r of all(db, "b")) expect(Number.isInteger(r.qty)).toBe(true);
      expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    });

  it("[database-foreign-key-data-generator] children point at parents except the requested orphans", async () => {
    for (const dialect of DIALECTS) {
      for (const orphanRate of [0, 100]) {
        const sql = await seeded("database-foreign-key-data-generator", {
          dialect,
          parents: 4,
          children: 12,
          parentTable: "p",
          childTable: "c",
          orphanRate,
        });
        dialectRules(sql, dialect);
        const db = new DatabaseSync(":memory:");
        db.exec("CREATE TABLE p (id INTEGER PRIMARY KEY, name, email); CREATE TABLE c (id INTEGER PRIMARY KEY, parent_id, total, placed)");
        db.exec(toSqlite(sql, dialect));
        expect([all(db, "p").length, all(db, "c").length]).toEqual([4, 12]);
        const orphans = db.prepare("SELECT count(*) n FROM c WHERE parent_id NOT IN (SELECT id FROM p)").get() as { n: number };
        expect(orphans.n).toBe(orphanRate === 0 ? 0 : 12);
      }
    }
  });

  it("[database-relationship-data-generator] junction rows are unique and valid; one-to-many keys exist", async () => {
    for (const dialect of DIALECTS) {
      const many = await seeded("database-relationship-data-generator", { dialect, relation: "many-to-many", left: 4, right: 3, links: 9 });
      const db = new DatabaseSync(":memory:");
      db.exec(
        "PRAGMA foreign_keys = ON; CREATE TABLE students(id INTEGER PRIMARY KEY, name); CREATE TABLE courses(id INTEGER PRIMARY KEY, title); CREATE TABLE enrollments(student_id REFERENCES students(id), course_id REFERENCES courses(id), PRIMARY KEY(student_id, course_id))",
      );
      db.exec(toSqlite(many, dialect));
      expect(all(db, "enrollments")).toHaveLength(9);
      const one = await seeded("database-relationship-data-generator", { dialect, relation: "one-to-many", left: 3, right: 8 });
      db.exec(
        "CREATE TABLE authors(id INTEGER PRIMARY KEY, name); CREATE TABLE books(id INTEGER PRIMARY KEY, title, left_id REFERENCES authors(id))",
      );
      db.exec(toSqlite(one, dialect));
      expect(all(db, "books")).toHaveLength(8);
    }
  });
});

/** Splits a redis-cli line: bare words and double-quoted strings with backslash escapes. */
const args = (line: string) =>
  [...line.matchAll(/"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|(\S+)/g)].map((m) =>
    m[1] !== undefined
      ? m[1].replace(/\\(.)/g, (_, c: string) => ({ n: "\n", r: "\r", t: "\t" })[c] ?? c)
      : m[2] !== undefined
        ? m[2].replace(/\\(['\\])/g, "$1")
        : m[3],
  );
const REDIS = `name:fullName,email,note:constant(${NOTE})`;
describe("a06 Redis and Elasticsearch commands", () => {
  it("[redis-key-value-data-generator] writes one key per row in each style", async () => {
    for (const style of ["hash", "string", "json"]) {
      const lines = (await seeded("redis-key-value-data-generator", { style, prefix: "u:", fields: REDIS })).trimEnd().split("\n");
      expect(lines).toHaveLength(7);
      lines.forEach((line, i) => {
        const [cmd, key, ...rest] = args(line);
        expect(key).toBe(`u:${i + 1}`);
        if (style === "hash") {
          expect(cmd).toBe("HSET");
          expect(rest.filter((_, j) => j % 2 === 0)).toEqual(["name", "email", "note"]);
          expect(rest[5]).toBe(NOTE);
        } else {
          expect(cmd).toBe("SET");
          expect(rest).toHaveLength(1);
          // "string" stores the first field; "json" stores the whole record.
          if (style === "json") expect(JSON.parse(rest[0]).note).toBe(NOTE);
          else expect(rest[0]).toMatch(/^\S+ \S+/);
        }
      });
    }
  });

  it("[redis-stream-data-generator] XADD ids increase and fields pair up", async () => {
    const lines = (await seeded("redis-stream-data-generator", { stream: "ev", fields: REDIS })).trimEnd().split("\n");
    expect(lines).toHaveLength(7);
    let last = 0;
    for (const line of lines) {
      const [cmd, stream, id, ...rest] = args(line);
      expect([cmd, stream]).toEqual(["XADD", "ev"]);
      const [, ms] = /^(\d+)-\d+$/.exec(id)!;
      expect(Number(ms)).toBeGreaterThan(last);
      last = Number(ms);
      expect(rest).toHaveLength(6);
      expect(rest[5]).toBe(NOTE);
    }
  });

  it("[elasticsearch-document-generator] is a _bulk body: action line, document line", async () => {
    const out = await seeded("elasticsearch-document-generator", { index: "people", fields: REDIS });
    expect(out.endsWith("\n")).toBe(true);
    const lines = out
      .trimEnd()
      .split("\n")
      .map((l) => JSON.parse(l));
    expect(lines).toHaveLength(14);
    for (let i = 0; i < 7; i++) {
      expect(lines[2 * i]).toEqual({ index: { _index: "people", _id: String(i + 1) } });
      expect(lines[2 * i + 1].note).toBe(NOTE);
    }
  });
});
