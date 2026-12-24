/* Database ID tools: published vectors, real SQLite execution, injection scanning for every SQL generator, Redis quoting and hostile input. */
import { describe, expect, it } from "vitest";
import { Opts } from "../../shared/opts";
import { TextOut } from "../../shared/report";
import type { SqlDialect } from "../../sql/core/types";
import { SQL_DIALECTS } from "../../sql/core/types";
import { fromHex, toHex } from "../core/bytes";
import { withDeterministicEnv, withEnv } from "../core/env";
import { toEngine } from "../core/spec";
import { databaseTools } from "../tools/database";
import { SQLITE_UUID4, mysqlSwap, mysqlUnswap, rawLast, seqOf } from "../tools/database-sql";
import { analyzeDdl, analyzeIds, humanBytes, storageRows } from "../tools/database-misc";
import { parseStreamId, redisQuote } from "../tools/database-redis";
import { ObjectIdState } from "../core/ids/objectid";
import { buildV4 } from "../core/uuid";

const call = async (slug: string, options: Record<string, unknown>, text = "") =>
  withDeterministicEnv(() => toEngine(databaseTools[slug])({ text, options: { ...options, ...(text ? { input: text } : {}) } }));
const textOf = async (slug: string, options: Record<string, unknown> = {}) => {
  const r = await call(slug, options);
  expect(r).toBeInstanceOf(TextOut);
  return (r as TextOut).text;
};
const report = async (slug: string, options: Record<string, unknown>, text = "") =>
  (await call(slug, options, text)) as Record<string, unknown>;

const SLUGS = [
  "database-primary-key-generator",
  "database-sequence-generator",
  "postgresql-uuid-generator",
  "postgresql-sequence-generator",
  "postgresql-identity-column-generator",
  "mysql-uuid-generator",
  "mysql-auto-increment-generator",
  "mariadb-uuid-generator",
  "oracle-sys-guid-generator",
  "oracle-sequence-generator",
  "sql-server-newid-generator",
  "sql-server-newsequentialid-reference",
  "sqlite-id-generator",
  "mongodb-objectid-generator",
  "redis-id-generator",
  "redis-stream-id-generator",
  "database-id-migration-generator",
  "integer-id-to-uuid-migration-generator",
  "uuid-storage-size-calculator",
  "database-primary-key-comparison",
  "database-id-indexing-analyzer",
];

describe("catalogue", () => {
  it("implements the 21 manifest tools", () => {
    expect(Object.keys(databaseTools).sort()).toEqual([...SLUGS].sort());
  });
});

// ------------------------------------------------------------------------------------------------- SQL scanner
/** Splits SQL into code (quotes, strings and comments blanked) and the text of quoted regions and comments. */
function scan(sql: string, d: SqlDialect) {
  let code = "";
  const quoted: string[] = [];
  const comments: string[] = [];
  const open = d === "mysql" || d === "mariadb" ? "`" : d === "sqlserver" ? "[" : '"';
  const close = open === "[" ? "]" : open;
  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    if (c === "-" && sql[i + 1] === "-") {
      const end = sql.indexOf("\n", i);
      comments.push(sql.slice(i, end < 0 ? sql.length : end));
      i = end < 0 ? sql.length : end;
    } else if (c === open || c === "'") {
      const q = c === "'" ? "'" : close;
      let j = i + 1;
      let body = "";
      for (;;) {
        if (j >= sql.length) throw new Error(`unterminated quote at ${i}`);
        if (c === "'" && (d === "mysql" || d === "mariadb") && sql[j] === "\\") {
          body += sql.slice(j, j + 2);
          j += 2;
        } else if (sql[j] === q && sql[j + 1] === q) {
          body += q;
          j += 2;
        } else if (sql[j] === q) break;
        else body += sql[j++];
      }
      quoted.push(body);
      code += " ? ";
      i = j + 1;
    } else {
      code += c;
      i += 1;
    }
  }
  return { code, quoted, comments };
}

const HOSTILE = [
  'x"; DROP TABLE t; --HOSTILE',
  "x`; DROP TABLE t; --HOSTILE",
  "x]; DROP TABLE t; --HOSTILE",
  "x'; DROP TABLE t; --HOSTILE",
  "x\nDROP TABLE t;--HOSTILE",
  "x\\'; DROP TABLE t; --HOSTILE",
  "x\u0000; DROP TABLE t; --HOSTILE",
];
const NAME_OPTIONS = ["tableName", "columnName", "name", "publicColumn", "newColumn"];
const SQL_SLUGS = SLUGS.slice(0, 13)
  .concat(["database-id-migration-generator", "integer-id-to-uuid-migration-generator"])
  .filter((s) => s !== "mongodb-objectid-generator");

describe("injection safety of every SQL generator", () => {
  for (const slug of SQL_SLUGS) {
    it(slug, async () => {
      const tool = databaseTools[slug];
      const names = tool.options.map((o) => o.name).filter((n) => NAME_OPTIONS.includes(n));
      const dialectOpt = tool.options.find((o) => o.name === "dialect");
      const dialects = (dialectOpt?.options?.map((o) => o.value) ?? [
        slug.startsWith("mysql")
          ? "mysql"
          : slug.startsWith("mariadb")
            ? "mariadb"
            : slug.startsWith("oracle")
              ? "oracle"
              : slug.startsWith("sql-server")
                ? "sqlserver"
                : slug.startsWith("sqlite")
                  ? "sqlite"
                  : "postgresql",
      ]) as SqlDialect[];
      const variants: Record<string, unknown>[] =
        slug === "database-id-migration-generator"
          ? ["int-to-bigint", "add-public-uuid", "add-public-ulid"].map((change) => ({ change }))
          : slug === "database-primary-key-generator"
            ? ["identity", "uuid", "uuidv7", "ulid", "snowflake"].map((strategy) => ({ strategy }))
            : [{}];
      let checked = 0;
      for (const d of dialects) {
        for (const h of HOSTILE) {
          for (const v of variants) {
            const options: Record<string, unknown> = { ...v, ...(dialectOpt ? { dialect: d } : {}) };
            for (const n of names) options[n] = h;
            if (slug === "integer-id-to-uuid-migration-generator") options.stage = "all";
            if (/[\u0000-\u001f]/.test(h)) {
              await expect(call(slug, options), `${slug} ${d} ${JSON.stringify(h)}`).rejects.toThrow();
              continue;
            }
            const text = await textOf(slug, options);
            const s = scan(text, d);
            expect(s.code, `${slug} ${d} ${JSON.stringify(h)}`).not.toMatch(/HOSTILE|DROP TABLE t/);
            for (const line of s.comments) expect(line.includes("\n"), "a comment is one line").toBe(false);
            checked += 1;
          }
        }
      }
      expect(checked).toBeGreaterThan(0);
    });
  }
  it("rejects hostile owned-by paths and child lists instead of guessing", async () => {
    await expect(call("postgresql-sequence-generator", { ownedBy: 'a"; DROP TABLE t; --' })).rejects.toThrow();
    await expect(call("integer-id-to-uuid-migration-generator", { children: 'x"; DROP TABLE t; --' })).rejects.toThrow();
    await expect(
      call("integer-id-to-uuid-migration-generator", { children: Array.from({ length: 51 }, (_, i) => `t${i}.c`).join("\n") }),
    ).rejects.toThrow();
    await expect(call("integer-id-to-uuid-migration-generator", { children: "a" })).rejects.toThrow();
  });
  it("quotes names per dialect and rejects empty or unknown dialects", async () => {
    expect(
      await textOf("database-primary-key-generator", {
        dialect: "sqlserver",
        tableName: "dbo.orders",
        columnName: "id",
        strategy: "identity",
      }),
    ).toContain("CREATE TABLE [dbo].[orders]");
    expect(await textOf("database-primary-key-generator", { dialect: "mysql", tableName: "a b" })).toContain("CREATE TABLE `a b`");
    await expect(call("database-primary-key-generator", { dialect: "nosql" })).rejects.toThrow();
    await expect(call("database-primary-key-generator", { tableName: "   " })).rejects.toThrow();
    await expect(call("database-primary-key-generator", { tableName: "t".repeat(300) })).rejects.toThrow();
  });
});

// ------------------------------------------------------------------------------------------------- dialect output
describe("primary key strategies per dialect", () => {
  const cases: [SqlDialect, string, string][] = [
    ["postgresql", "identity", '"id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY'],
    ["postgresql", "uuid", '"id" UUID DEFAULT gen_random_uuid() PRIMARY KEY'],
    ["mysql", "identity", "`id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY"],
    ["mysql", "uuid", "`id` BINARY(16) NOT NULL DEFAULT (UUID_TO_BIN(UUID(), 1)) PRIMARY KEY"],
    ["mariadb", "uuid", "`id` UUID NOT NULL DEFAULT UUID() PRIMARY KEY"],
    ["oracle", "uuid", '"id" RAW(16) DEFAULT SYS_GUID() NOT NULL PRIMARY KEY'],
    ["oracle", "identity", '"id" NUMBER(19) GENERATED ALWAYS AS IDENTITY PRIMARY KEY'],
    ["sqlserver", "uuid", "[id] UNIQUEIDENTIFIER NOT NULL DEFAULT NEWID() PRIMARY KEY"],
    ["sqlserver", "identity", "[id] BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY"],
    ["sqlite", "identity", '"id" INTEGER PRIMARY KEY AUTOINCREMENT'],
    ["postgresql", "ulid", '"id" CHAR(26) NOT NULL PRIMARY KEY'],
    ["mysql", "ulid", "`id` CHAR(26) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY"],
    ["sqlserver", "snowflake", "[id] BIGINT NOT NULL PRIMARY KEY"],
  ];
  for (const [dialect, strategy, line] of cases)
    it(`${dialect} ${strategy}`, async () => {
      expect(await textOf("database-primary-key-generator", { dialect, strategy, createdAt: false })).toContain(line);
    });
  it("warns that SQL Server orders GUIDs by their last bytes and that SYS_GUID is not a UUID", async () => {
    expect(await textOf("database-primary-key-generator", { dialect: "sqlserver", strategy: "uuidv7" })).toMatch(/last 6 bytes first/);
    expect(await textOf("database-primary-key-generator", { dialect: "oracle", strategy: "uuid" })).toMatch(/not an RFC 9562 UUID/);
  });
  it("application strategies carry a well-formed sample key", async () => {
    expect(await textOf("database-primary-key-generator", { dialect: "postgresql", strategy: "uuidv7" })).toMatch(
      /VALUES \('[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'\)/,
    );
    expect(await textOf("database-primary-key-generator", { dialect: "postgresql", strategy: "ulid" })).toMatch(
      /VALUES \('[0-7][0-9A-HJKMNP-TV-Z]{25}'\)/,
    );
    expect(await textOf("database-primary-key-generator", { dialect: "mysql", strategy: "snowflake" })).toMatch(/VALUES \(\d{18,19}\)/);
  });
});

describe("sequences", () => {
  it("writes each dialect syntax", async () => {
    const base = { name: "s", startAt: 10, step: 5, cache: 20 };
    expect(await textOf("database-sequence-generator", { dialect: "postgresql", ...base })).toContain(
      'CREATE SEQUENCE "s" AS BIGINT START WITH 10 INCREMENT BY 5 CACHE 20 NO CYCLE;',
    );
    expect(await textOf("database-sequence-generator", { dialect: "oracle", ...base, cycle: true })).toContain(
      'CREATE SEQUENCE "s" START WITH 10 INCREMENT BY 5 CACHE 20 CYCLE;',
    );
    expect(await textOf("database-sequence-generator", { dialect: "oracle", ...base, cache: 1 })).toContain("NOCACHE NOCYCLE");
    expect(await textOf("database-sequence-generator", { dialect: "sqlserver", ...base })).toContain("SELECT NEXT VALUE FOR [s];");
    expect(await textOf("database-sequence-generator", { dialect: "mariadb", ...base })).toContain("NOCYCLE;");
    expect(await textOf("database-sequence-generator", { dialect: "mysql", ...base })).toContain("LAST_INSERT_ID(`id` + 5)");
    expect(await textOf("database-sequence-generator", { dialect: "mysql", ...base })).toContain("VALUES (5);");
  });
  it("rejects impossible ranges", async () => {
    for (const o of [
      { step: 0 },
      { minValue: 10, maxValue: 5 },
      { startAt: 1, minValue: 5 },
      { startAt: 99, maxValue: 50 },
      { cache: 0 },
      { startAt: "x" },
      { dialect: "sqlite", step: 2 },
      { dialect: "sqlite", startAt: 0 },
    ])
      await expect(call("database-sequence-generator", { name: "s", ...o }), JSON.stringify(o)).rejects.toThrow();
    expect(() => seqOf(new Opts({ startAt: 1, step: -1, minValue: -10, maxValue: 5 }))).not.toThrow();
  });
  it("PostgreSQL sequences respect the integer type range", async () => {
    const t = await textOf("postgresql-sequence-generator", { name: "s", dataType: "smallint", ownedBy: "t.c" });
    expect(t).toContain("AS smallint INCREMENT BY 1 MINVALUE 1 MAXVALUE 32767");
    expect(t).toContain('OWNED BY "t"."c"');
    expect(t).toContain('ALTER TABLE "t" ALTER COLUMN "c" SET DEFAULT nextval(\'"s"\');');
    expect(await textOf("postgresql-sequence-generator", { name: "s", dataType: "bigint", step: -1, startAt: -1 })).toContain(
      "MINVALUE -9223372036854775808 MAXVALUE -1",
    );
    await expect(call("postgresql-sequence-generator", { name: "s", dataType: "smallint", maxValue: 70000 })).rejects.toThrow();
    await expect(call("postgresql-sequence-generator", { name: "s", dataType: "smallint", startAt: 40000 })).rejects.toThrow();
  });
  it("PostgreSQL identity columns and pg_get_serial_sequence literals are escaped", async () => {
    const t = await textOf("postgresql-identity-column-generator", { tableName: "o'brien", columnName: "i'd", generation: "by-default" });
    expect(t).toContain("BY DEFAULT AS IDENTITY");
    expect(t).toContain(`pg_get_serial_sequence('"o''brien"', 'i''d')`);
    await expect(call("postgresql-identity-column-generator", { tableName: "t", step: 0 })).rejects.toThrow();
  });
  it("MySQL AUTO_INCREMENT checks the start against the type maximum", async () => {
    expect(await textOf("mysql-auto-increment-generator", { type: "INT", unsigned: false, startAt: 2147483647 })).toContain(
      "AUTO_INCREMENT = 2147483647;",
    );
    await expect(call("mysql-auto-increment-generator", { type: "INT", unsigned: false, startAt: 2147483648 })).rejects.toThrow();
    await expect(call("mysql-auto-increment-generator", { type: "INT", unsigned: true, startAt: 4294967296 })).rejects.toThrow();
    await expect(call("mysql-auto-increment-generator", { step: 70000 })).rejects.toThrow();
    expect(await textOf("mysql-auto-increment-generator", { type: "BIGINT", unsigned: true })).toContain("18446744073709551615");
  });
});

describe("UUID helpers", () => {
  it("MySQL UUID_TO_BIN(uuid, 1) swap matches the MySQL manual example", () => {
    // MySQL 8.4 reference manual, UUID_TO_BIN: 6ccd780c-baba-1026-9564-5b8c656024db -> 1026BABA6CCD780C95645B8C656024DB
    const u = fromHex("6ccd780cbaba102695645b8c656024db");
    expect(toHex(mysqlSwap(u)).toUpperCase()).toBe("1026BABA6CCD780C95645B8C656024DB");
    expect(toHex(mysqlUnswap(mysqlSwap(u)))).toBe(toHex(u));
  });
  it("the PostgreSQL v7 function logic yields version 7 and keeps the variant", () => {
    // Replicates overlay(uuid_send(gen_random_uuid()) ... FROM 1 FOR 6) then set_bit(.., 52, 1) and 53 (bit 0 = least significant bit of the first byte).
    const setBit = (b: Uint8Array, n: number) => (b[Math.floor(n / 8)] |= 1 << (n % 8));
    const ms = 1_700_000_000_123n;
    for (let i = 0; i < 50; i += 1) {
      const b = Uint8Array.from(buildV4());
      const stamp = fromHex(ms.toString(16).padStart(12, "0"));
      b.set(stamp, 0);
      setBit(b, 52);
      setBit(b, 53);
      expect(b[6] >> 4).toBe(7);
      expect(b[8] >> 6).toBe(2);
      expect(toHex(b).slice(0, 12)).toBe(ms.toString(16).padStart(12, "0"));
    }
  });
});

// ------------------------------------------------------------------------------------------------- SQLite, executed for real
type Sqlite = { exec(sql: string): void; prepare(sql: string): { all(): Record<string, unknown>[]; get(): Record<string, unknown> } };
let DatabaseSync: (new (path: string) => Sqlite) | null = null;
try {
  DatabaseSync = ((await import("node:sqlite")) as { DatabaseSync: new (path: string) => Sqlite }).DatabaseSync;
} catch {
  DatabaseSync = null;
}
describe.skipIf(!DatabaseSync)("SQLite statements run on a real SQLite", () => {
  const mem = () => new (DatabaseSync as new (p: string) => Sqlite)(":memory:");
  const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  it("the version 4 UUID expression is well formed and unique over 2000 rows", () => {
    const db = mem();
    db.exec("CREATE TABLE t (id TEXT)");
    for (let i = 0; i < 20; i += 1)
      db.exec(
        `INSERT INTO t SELECT ${SQLITE_UUID4} FROM (WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n WHERE x < 100) SELECT x FROM n)`,
      );
    const rows = db.prepare("SELECT id FROM t").all();
    expect(rows).toHaveLength(2000);
    expect(new Set(rows.map((r) => r.id)).size).toBe(2000);
    for (const r of rows) expect(String(r.id)).toMatch(UUID4);
  });
  for (const style of ["rowid", "autoincrement", "uuid-text", "hex-random-128"])
    it(`sqlite-id-generator ${style} runs and produces keys`, async () => {
      const db = mem();
      db.exec(await textOf("sqlite-id-generator", { tableName: "t", columnName: "id", style }));
      db.exec('INSERT INTO "t" DEFAULT VALUES; INSERT INTO "t" DEFAULT VALUES;');
      const ids = db
        .prepare('SELECT id FROM "t"')
        .all()
        .map((r) => String(r.id));
      expect(new Set(ids).size).toBe(3); // one row from the generated INSERT plus two here
      if (style === "uuid-text") for (const i of ids) expect(i).toMatch(UUID4);
      if (style === "hex-random-128") for (const i of ids) expect(i).toMatch(/^[0-9a-f]{32}$/);
    });
  it("every primary key strategy creates a table that accepts an insert", async () => {
    for (const strategy of ["identity", "uuid", "uuidv7", "ulid", "snowflake"]) {
      const db = mem();
      db.exec(await textOf("database-primary-key-generator", { dialect: "sqlite", tableName: "orders", strategy }));
      expect(db.prepare('SELECT COUNT(*) AS n FROM "orders"').get().n).toBe(1);
    }
  });
  it("the sequence emulation counts from the start value", async () => {
    const db = mem();
    db.exec(await textOf("database-sequence-generator", { dialect: "sqlite", name: "s", startAt: 100 }));
    const next = () => {
      db.exec('INSERT INTO "s" DEFAULT VALUES');
      return db.prepare("SELECT last_insert_rowid() AS v").get().v;
    };
    expect(db.prepare('SELECT MAX("id") AS v FROM "s"').get().v).toBe(100); // the generated INSERT took the start value
    expect([next(), next()]).toEqual([101, 102]);
  });
  it("the staged integer to UUID migration prepares and backfills parent and child rows", async () => {
    const db = mem();
    db.exec('CREATE TABLE "orders" ("id" INTEGER PRIMARY KEY); CREATE TABLE "order_items" ("id" INTEGER PRIMARY KEY, "order_id" INTEGER);');
    db.exec('INSERT INTO "orders" VALUES (1),(2),(3); INSERT INTO "order_items" ("order_id") VALUES (1),(1),(2),(3),(NULL);');
    for (const stage of ["prepare", "backfill"])
      db.exec(
        await textOf("integer-id-to-uuid-migration-generator", {
          dialect: "sqlite",
          tableName: "orders",
          children: "order_items.order_id",
          stage,
        }),
      );
    expect(db.prepare('SELECT COUNT(*) AS n FROM "orders" WHERE "uuid_id" IS NULL').get().n).toBe(0);
    expect(db.prepare('SELECT COUNT(DISTINCT "uuid_id") AS n FROM "orders"').get().n).toBe(3);
    const mismatched = db
      .prepare('SELECT COUNT(*) AS n FROM "order_items" i JOIN "orders" o ON o."id" = i."order_id" WHERE i."order_id_uuid" <> o."uuid_id"')
      .get().n;
    expect(mismatched).toBe(0);
    expect(db.prepare('SELECT COUNT(*) AS n FROM "order_items" WHERE "order_id" IS NOT NULL AND "order_id_uuid" IS NULL').get().n).toBe(0);
    expect(db.prepare('SELECT COUNT(*) AS n FROM "order_items" WHERE "order_id" IS NULL AND "order_id_uuid" IS NOT NULL').get().n).toBe(0);
  });
  it("the public id migration adds a unique UUID column to existing rows", async () => {
    const db = mem();
    db.exec('CREATE TABLE "customers" ("id" INTEGER PRIMARY KEY); INSERT INTO "customers" VALUES (1),(2),(3);');
    db.exec(await textOf("database-id-migration-generator", { dialect: "sqlite", tableName: "customers", change: "add-public-uuid" }));
    const ids = db
      .prepare('SELECT "public_id" AS p FROM "customers"')
      .all()
      .map((r) => String(r.p));
    expect(new Set(ids).size).toBe(3);
    for (const i of ids) expect(i).toMatch(UUID4);
    expect(() => db.exec(`INSERT INTO "customers" ("id", "public_id") VALUES (9, '${ids[0]}')`)).toThrow();
  });
});

// ------------------------------------------------------------------------------------------------- migrations, text checks
describe("migrations", () => {
  it("widening an integer key carries the destructive warning and the dialect statement", async () => {
    expect(await textOf("database-id-migration-generator", { dialect: "postgresql", tableName: "t", change: "int-to-bigint" })).toMatch(
      /DESTRUCTIVE OPERATION[\s\S]*ALTER COLUMN "id" TYPE BIGINT/,
    );
    expect(await textOf("database-id-migration-generator", { dialect: "oracle", tableName: "t", change: "int-to-bigint" })).toContain(
      'MODIFY ("id" NUMBER(19))',
    );
    expect(await textOf("database-id-migration-generator", { dialect: "sqlserver", tableName: "t", change: "int-to-bigint" })).toContain(
      "ALTER COLUMN [id] BIGINT NOT NULL",
    );
    expect(await textOf("database-id-migration-generator", { dialect: "sqlite", tableName: "t", change: "int-to-bigint" })).toMatch(
      /nothing to widen/,
    );
  });
  it("the integer to UUID migration has stages, a guarded swap and a rollback", async () => {
    const all = await textOf("integer-id-to-uuid-migration-generator", {
      dialect: "sqlserver",
      tableName: "dbo.orders",
      children: "dbo.items.order_id",
      stage: "all",
    });
    for (const marker of [
      "Stage 1",
      "Stage 2",
      "Stage 3",
      "Stage 4",
      "DESTRUCTIVE OPERATION",
      "sp_rename",
      "-- ALTER TABLE [dbo].[orders] DROP COLUMN [id_old]",
    ])
      expect(all).toContain(marker);
    const swap = await textOf("integer-id-to-uuid-migration-generator", { dialect: "postgresql", stage: "swap" });
    expect(swap).toContain("DESTRUCTIVE OPERATION");
    expect(swap).not.toContain("Stage 1");
    expect(await textOf("integer-id-to-uuid-migration-generator", { dialect: "sqlite", stage: "swap" })).toMatch(/Rebuild the table/);
    expect(await textOf("integer-id-to-uuid-migration-generator", { dialect: "standard", stage: "backfill" })).toMatch(/no UUID function/);
  });
  it("derives index names from the last table segment only", () => {
    expect(rawLast(new Opts({ tableName: "dbo.orders" }))).toBe("orders");
    expect(rawLast(new Opts({ tableName: '"my.table"' }))).toBe("my.table");
  });
  it("covers every dialect for the plain statements", async () => {
    for (const d of SQL_DIALECTS) {
      expect(await textOf("database-primary-key-generator", { dialect: d })).toContain("CREATE TABLE");
      expect(await textOf("database-sequence-generator", { dialect: d })).toMatch(/SEQUENCE|AUTOINCREMENT|LAST_INSERT_ID/);
      expect(await textOf("database-id-migration-generator", { dialect: d, change: "add-public-uuid" })).toContain("ALTER TABLE");
    }
  });
});

// ------------------------------------------------------------------------------------------------- Mongo and Redis
describe("MongoDB ObjectId", () => {
  it("has 4 time bytes, 5 constant random bytes and an incrementing 3 byte counter that wraps", async () => {
    const random = (n: number) => (n === 3 ? Uint8Array.of(0xff, 0xff, 0xff) : Uint8Array.of(1, 2, 3, 4, 5));
    await withEnv({ random, now: () => 1_645_557_742_999 }, () => {
      const g = new ObjectIdState();
      const ids = [g.next(), g.next(), g.next()];
      expect(ids[0]).toBe("621537ee" + "0102030405" + "ffffff");
      expect(ids[1]).toBe("621537ee" + "0102030405" + "000000");
      expect(ids[2].slice(-6)).toBe("000001");
    });
  });
  it("outputs every style, with the right time", async () => {
    const plain = (await textOf("mongodb-objectid-generator", { count: 4, timestamp: 1645557742000 })).trim().split("\n");
    expect(plain).toHaveLength(4);
    for (const id of plain) expect(id).toMatch(/^621537ee[0-9a-f]{16}$/);
    expect(new Set(plain.map((i) => i.slice(8, 18))).size).toBe(1);
    expect(await textOf("mongodb-objectid-generator", { count: 1, style: "shell", uppercase: true })).toMatch(
      /^ObjectId\("[0-9A-F]{24}"\)/,
    );
    expect(JSON.parse(await textOf("mongodb-objectid-generator", { count: 2, style: "array" }))).toHaveLength(2);
    expect(await textOf("mongodb-objectid-generator", { count: 1, style: "ejson" })).toMatch(/^\{"\$oid": "[0-9a-f]{24}"\}/);
    const r = (await call("mongodb-objectid-generator", { count: 1, timestamp: 1645557742000 })) as TextOut;
    expect(r.meta.createdAt).toBe("2022-02-22T19:22:22.000Z");
    await expect(call("mongodb-objectid-generator", { timestamp: 4294967296000 })).rejects.toThrow();
    await expect(call("mongodb-objectid-generator", { count: 100_001 })).rejects.toThrow();
  });
});

describe("Redis", () => {
  it("quotes keys so no input can end the argument or start another command", () => {
    expect(redisQuote("plain")).toBe('"plain"');
    expect(redisQuote('a"; FLUSHALL; "')).toBe('"a\\"; FLUSHALL; \\""');
    expect(redisQuote("a\nb\rc\td")).toBe('"a\\nb\\rc\\td"');
    expect(redisQuote("a\\b")).toBe('"a\\\\b"');
    expect(redisQuote("a\u0000b\u0007")).toBe('"a\\x00b\\x07"');
  });
  it("every generated command stays on one line and the Lua script never contains user text", async () => {
    const key = 'k"\nFLUSHALL\n"';
    const text = await textOf("redis-id-generator", { key, style: "lua-padded", prefix: 'P"\nFLUSHALL', padding: 6 });
    const lines = text.trim().split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("redis.call('INCR', KEYS[1])");
    expect(lines[1]).not.toMatch(/FLUSHALL"? *\)/);
    const script = /EVAL "([^"]*)"/.exec(lines[1]);
    expect(script?.[1]).not.toContain("FLUSHALL");
    expect(await textOf("redis-id-generator", { key: "id:orders", style: "block", blockSize: 50 })).toContain('INCRBY "id:orders" 50');
    expect(await textOf("redis-id-generator", { key: "id:orders", startAt: 7 })).toContain('SET "id:orders" 6 NX');
  });
  it("stream ids follow the documented grammar", () => {
    const U64 = "18446744073709551615";
    expect(parseStreamId("1526919030474-55", "xadd")).toMatchObject({ kind: "explicit", ms: 1526919030474n, seq: 55n });
    expect(parseStreamId("*", "xadd")).toMatchObject({ kind: "auto" });
    expect(parseStreamId("1526919030474-*", "xadd")).toMatchObject({ kind: "auto-seq", ms: 1526919030474n });
    expect(parseStreamId("1526919030474", "xadd")).toMatchObject({ kind: "explicit", seq: 0n });
    expect(parseStreamId(`${U64}-${U64}`, "xadd")).toMatchObject({ ms: 18446744073709551615n });
    expect(parseStreamId("0-0", "xadd")).toBe("zero-id");
    expect(parseStreamId("0-1", "xadd")).toMatchObject({ kind: "explicit" });
    expect(parseStreamId("18446744073709551616-0", "xadd")).toBe("out-of-range");
    expect(parseStreamId(`1-${"9".repeat(20)}`, "xadd")).toBe("out-of-range");
    expect(parseStreamId("-", "range")).toMatchObject({ kind: "min" });
    expect(parseStreamId("+", "range")).toMatchObject({ kind: "max" });
    expect(parseStreamId("(5-1", "range")).toMatchObject({ exclusive: true, ms: 5n });
    expect(parseStreamId("0-0", "range")).toMatchObject({ kind: "explicit" });
    for (const [s, c] of [
      ["", "xadd"],
      ["-", "xadd"],
      ["(1-1", "xadd"],
      ["1-", "xadd"],
      ["1-2-3", "xadd"],
      ["-1", "xadd"],
      ["1.5", "xadd"],
      ["\u0661-1", "xadd"],
      ["1 -2", "xadd"],
      ["*", "range"],
      ["1-*", "range"],
      ["x".repeat(1000), "xadd"],
      ["9".repeat(30), "xadd"],
    ] as const)
      expect(parseStreamId(s, c), `${s} ${c}`).toBeNull();
  });
  it("hostile stream ids are classified, never thrown on", async () => {
    const r = await report(
      "redis-stream-id-generator",
      { mode: "validate" },
      ["", "x", "\u0661-1", "-1", "1-1-1", "9".repeat(30), "1".repeat(500)].filter(Boolean).join("\n"),
    );
    expect((r.results as { status: string }[]).every((x) => x.status !== "ok")).toBe(true);
    const v = await report("redis-stream-id-generator", { mode: "validate", context: "xadd" }, "5-1\n5-1\n4-9");
    expect(v.explicitIdsStrictlyIncreasing).toBe(false);
    expect((await report("redis-stream-id-generator", { mode: "validate" }, "1-1\n1-2\n2-0")).explicitIdsStrictlyIncreasing).toBe(true);
    await expect(call("redis-stream-id-generator", { mode: "validate" }, "  ")).rejects.toThrow();
  });
  it("generates ordered ids and quotes keys and fields", async () => {
    const text = await textOf("redis-stream-id-generator", { key: 'k"', count: 3, timestamp: 1645557742000, fields: 'a"b=c"d,e=f' });
    const lines = text.trim().split("\n");
    expect(lines).toEqual([
      'XADD "k\\"" * "a\\"b" "c\\"d" "e" "f"',
      'XADD "k\\"" 1645557742000-0 "a\\"b" "c\\"d" "e" "f"',
      'XADD "k\\"" 1645557742000-1 "a\\"b" "c\\"d" "e" "f"',
      'XADD "k\\"" 1645557742000-2 "a\\"b" "c\\"d" "e" "f"',
    ]);
    expect((await textOf("redis-stream-id-generator", { count: 2, timestamp: 5, format: "ids" })).trim().split("\n")).toEqual([
      "5-0",
      "5-1",
    ]);
    await expect(call("redis-stream-id-generator", { fields: "novalue" })).rejects.toThrow();
    await expect(call("redis-stream-id-generator", { count: 10_001 })).rejects.toThrow();
  });
});

// ------------------------------------------------------------------------------------------------- calculators and analyzers
describe("storage size", () => {
  it("matches hand-computed totals for both engines", async () => {
    const innodb = (
      await report("uuid-storage-size-calculator", { rows: 1000, secondaryIndexes: 2, childTables: 1, childRows: 3, engine: "innodb" })
    ).results as Record<string, unknown>[];
    const big = innodb.find((r) => r.bytesPerKey === 8)!;
    expect(big.keyColumnBytes).toBe("8000");
    expect(big.secondaryIndexBytes).toBe("16000");
    expect(big.foreignKeyBytes).toBe("48000");
    expect(big.totalBytes).toBe("72000");
    expect(innodb.find((r) => r.bytesPerKey === 16)!.totalBytes).toBe("144000");
    expect(innodb.find((r) => r.bytesPerKey === 36)!.versusBigint).toBe(4.5);
    const pg = (
      await report("uuid-storage-size-calculator", { rows: 1000, secondaryIndexes: 2, childTables: 1, childRows: 3, engine: "postgresql" })
    ).results as Record<string, unknown>[];
    expect(pg.find((r) => r.bytesPerKey === 8)!.totalBytes).toBe("64000");
  });
  it("uses exact integers at a trillion rows", () => {
    const r = storageRows(1_000_000_000_000n, 50n, 100n * 10_000n, "innodb").find((x) => x.bytesPerKey === 37);
    expect(r?.totalBytes).toBe(String(1_000_000_000_000n * 37n * (1n + 50n + 2n * 1_000_000n)));
  });
  it("formats bytes", () => {
    expect(humanBytes(0n)).toBe("0 B");
    expect(humanBytes(1023n)).toBe("1023 B");
    expect(humanBytes(1024n)).toBe("1 KiB");
    expect(humanBytes(1536n)).toBe("1.5 KiB");
    expect(humanBytes(1n << 40n)).toBe("1 TiB");
    expect(humanBytes(1n << 70n)).toMatch(/PiB$/);
  });
  it("rejects hostile numbers", async () => {
    for (const o of [
      { rows: 0 },
      { rows: -5 },
      { rows: "abc" },
      { rows: 1e13 },
      { secondaryIndexes: 51 },
      { childTables: 101 },
      { childRows: 10_001 },
      { engine: "oracle" },
    ])
      await expect(call("uuid-storage-size-calculator", o), JSON.stringify(o)).rejects.toThrow();
  });
});

describe("comparison and analyzer", () => {
  it("compares the six strategies", async () => {
    const r = await report("database-primary-key-comparison", { rows: 1000 });
    const rows = r.results as { strategy: string; keyColumnAtRows: string }[];
    expect(rows.map((x) => x.strategy)).toEqual(["int identity", "bigint identity", "UUIDv4", "UUIDv7", "ULID", "Snowflake"]);
    expect(rows[0].keyColumnAtRows).toBe("3.9 KiB");
    await expect(call("database-primary-key-comparison", { rows: 0 })).rejects.toThrow();
  });
  it("sorted lists are low risk, random UUIDs are high risk", () => {
    const sorted = analyzeIds(Array.from({ length: 200 }, (_, i) => String(1000 + i)));
    expect(sorted).toMatchObject({ kind: "integer", ascendingRatio: 1, sortedAscending: true, pageSplitRisk: "low", duplicates: 0 });
    const random = Array.from({ length: 400 }, (_, i) => {
      const bytes = Uint8Array.from({ length: 16 }, (_, k) => (i * 2654435761 + k * 40503 + ((i * k) ^ (i << 3))) & 0xff);
      return Array.from(buildV4(bytes), (b) => b.toString(16).padStart(2, "0"))
        .join("")
        .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
    });
    const r = analyzeIds(random);
    expect(r.kind).toBe("uuid");
    expect(r.pageSplitRisk).not.toBe("low");
    expect(r.uuidVersions).toEqual({ v4: 400 });
    expect(r.prefixRandomness).toBeGreaterThan(0.5);
  });
  it("counts duplicates, mixed kinds and descending order", () => {
    const r = analyzeIds(["5", "4", "4", "3", "01HZX3Q9Y8K2M4N6P8R0S2T4V6"]);
    expect(r).toMatchObject({ kind: "integer", mixed: true, count: 5, distinct: 4, duplicates: 1 });
    expect(r.pageSplitRisk).toBe("high");
  });
  it("flags random defaults, text UUID keys and clustered GUIDs in DDL, and accepts sequential keys", () => {
    const bad = analyzeDdl(
      "CREATE TABLE a (id CHAR(36) PRIMARY KEY DEFAULT (UUID()), x UUID DEFAULT gen_random_uuid(), y UNIQUEIDENTIFIER PRIMARY KEY CLUSTERED, z BINARY(16) DEFAULT (UUID_TO_BIN(UUID())))",
    );
    expect(bad.findings.map((f) => f.code).sort()).toEqual([
      "clustered-guid",
      "mysql-uuid-unswapped",
      "random-uuid-default",
      "uuid-as-text",
    ]);
    const good = analyzeDdl("CREATE TABLE a (id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY)");
    expect(good.warnings).toBe(0);
    expect(good.findings[0].code).toBe("sequential-default");
  });
  it("auto-detects DDL versus ids and rejects hostile input", async () => {
    expect((await report("database-id-indexing-analyzer", {}, "CREATE TABLE t (id uuid DEFAULT gen_random_uuid() PRIMARY KEY)")).mode).toBe(
      "ddl",
    );
    expect((await report("database-id-indexing-analyzer", {}, "1, 2, 3, 4")).mode).toBe("ids");
    expect((await report("database-id-indexing-analyzer", { mode: "ids" }, "1\n2\n3")).count).toBe(3);
    await expect(call("database-id-indexing-analyzer", {}, "   ")).rejects.toThrow();
    await expect(call("database-id-indexing-analyzer", {}, "a".repeat(5000))).rejects.toThrow();
    await expect(call("database-id-indexing-analyzer", {}, "1\n".repeat(100_001))).rejects.toThrow();
    const nul = await report("database-id-indexing-analyzer", { mode: "ids" }, "1\u0000\n2\u0000\n\ud800");
    expect(nul.kind).toBe("other");
  });
});
