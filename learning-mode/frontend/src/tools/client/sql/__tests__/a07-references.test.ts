import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "sql-tools";
type Match = { term: string; description: string; example: string; compatibility: string };
const example = async (slug: string, term: string): Promise<Match> => {
  const output = await run(category, slug, { search: term, locale: "en" });
  const match = output.matches.find((row: Match) => row.term === term);
  expect(match).toBeDefined();
  return match;
};
const sqlite = (input: string) =>
  JSON.parse(
    execFileSync("sqlite3", ["-batch", "-bail", "-json", ":memory:"], {
      input,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    }),
  );
const orders = "CREATE TABLE orders(id INTEGER, customer_id INTEGER, total_amount INTEGER, status TEXT, created_at TEXT);";
const orderRows = "INSERT INTO orders VALUES(1,7,10,'paid','2026-01-03'),(2,7,20,'pending','2026-01-10'),(3,8,5,'paid','2026-02-01');";
const users = "CREATE TABLE users(id INTEGER, email TEXT, active INTEGER, nickname TEXT, full_name TEXT);";
const userRows = "INSERT INTO users VALUES(1,' AB@Example.invalid ',1,NULL,'Fixture'),(2,' off@example.invalid ',0,'Alternate',NULL);";

const sqliteCases = [
  ["sql-syntax-reference", "SELECT ... FROM", users + userRows, "", [{ id: 1, email: " AB@Example.invalid " }]],
  ["sql-data-types-reference", "DECIMAL / NUMERIC(p,s)", "", "", [{ total_amount: 12.25 }]],
  ["sql-operators-reference", "IN / NOT IN", orders + orderRows, "", [{ id: 1 }, { id: 3 }]],
  ["sql-functions-reference", "COALESCE(a, b, ...)", users + userRows, "", [["Fixture"], ["Alternate"]]],
  ["sql-aggregate-functions-reference", "COUNT(*) / COUNT(col)", orders + orderRows, "", [[3, 2]]],
  ["sql-string-functions-reference", "TRIM / LTRIM / RTRIM", users + userRows, "", [["AB@Example.invalid"], ["off@example.invalid"]]],
  [
    "sql-window-functions-reference",
    "ROW_NUMBER() OVER (...)",
    orders + orderRows,
    "",
    [
      { id: 1, rn: 2 },
      { id: 2, rn: 1 },
      { id: 3, rn: 1 },
    ],
  ],
  [
    "sql-join-reference",
    "LEFT OUTER JOIN",
    orders + orderRows + "CREATE TABLE customers(id INTEGER,full_name TEXT); INSERT INTO customers VALUES(7,'Ada'),(8,'Lin'),(9,'Jo');",
    "",
    [
      { full_name: "Ada", id: 1 },
      { full_name: "Ada", id: 2 },
      { full_name: "Jo", id: null },
      { full_name: "Lin", id: 3 },
    ],
  ],
  [
    "sql-index-reference",
    "Partial / Filtered Index",
    orders,
    "SELECT name,partial FROM pragma_index_list('orders');",
    [{ name: "idx_orders_pending", partial: 1 }],
  ],
  [
    "sql-transaction-reference",
    "BEGIN / COMMIT / ROLLBACK",
    "CREATE TABLE accounts(id INTEGER,balance INTEGER); INSERT INTO accounts VALUES(1,70),(2,100);",
    "SELECT * FROM accounts ORDER BY id;",
    [
      { id: 1, balance: 20 },
      { id: 2, balance: 100 },
    ],
  ],
  [
    "sql-cte-reference",
    "Non-Recursive CTE",
    orders + orderRows,
    "",
    [
      { customer_id: 7, s: 30 },
      { customer_id: 8, s: 5 },
    ],
  ],
  [
    "sql-query-optimization-reference",
    "Keyset Pagination",
    "CREATE TABLE events(id INTEGER, created_at TEXT); INSERT INTO events VALUES(5000,'a'),(5002,'c'),(5001,'b');",
    "",
    [
      { id: 5001, created_at: "b" },
      { id: 5002, created_at: "c" },
    ],
  ],
  [
    "sqlite-reference",
    "ON CONFLICT & RETURNING",
    "CREATE TABLE kv(k TEXT PRIMARY KEY,v TEXT); INSERT INTO kv VALUES('a','old');",
    "",
    [{ k: "a", v: "1" }],
  ],
] as const;

for (const [slug, term, setup, query, expected] of sqliteCases) {
  kat(category, slug, "SQLite executes the reference example against hand-computed fixture rows", async () => {
    let source = (await example(slug, term)).example;
    if (slug === "sql-data-types-reference") {
      source = `CREATE TABLE invoice(${source}); INSERT INTO invoice VALUES(12.25); SELECT * FROM invoice;`;
    } else if (slug === "sql-operators-reference") {
      source = `SELECT id FROM orders ${source} ORDER BY id;`;
    } else if (slug === "sql-window-functions-reference") {
      source = `SELECT * FROM (${source.replace(/;$/, "")}) ORDER BY id;`;
    } else if (slug === "sql-join-reference") {
      source = `SELECT * FROM (${source.replace(/;$/, "")}) ORDER BY full_name,id;`;
    }
    const actual = sqlite(`${setup}\n${source}\n${query}`);
    if (["sql-functions-reference", "sql-aggregate-functions-reference", "sql-string-functions-reference"].includes(slug)) {
      expect(actual.map(Object.values)).toEqual(expected);
    } else {
      expect(actual).toEqual(expected);
    }
  });
}

kat(category, "sql-constraints-reference", "SQLite enforces the CHECK example on the stated boundary", async () => {
  const output = await example("sql-constraints-reference", "CHECK");
  const ddl = `CREATE TABLE fixture(total_amount INTEGER, ${output.example});`;
  expect(sqlite(`${ddl} INSERT INTO fixture VALUES(0); SELECT * FROM fixture;`)).toEqual([{ total_amount: 0 }]);
  expect(() => sqlite(`${ddl} INSERT INTO fixture VALUES(-1);`)).toThrow(/CHECK constraint failed/);
});

let pg: PGlite;
beforeAll(async () => {
  pg = new PGlite();
  await pg.waitReady;
});
afterAll(async () => pg?.close());

kat(category, "sql-date-and-time-functions-reference", "PostgreSQL extracts the year of an independent fixture date", async () => {
  const output = await example("sql-date-and-time-functions-reference", "EXTRACT(field FROM dt)");
  await pg.exec("CREATE TEMP TABLE orders(created_at date); INSERT INTO orders VALUES('2024-02-29');");
  expect((await pg.query(output.example)).rows).toEqual([{ extract: "2024" }]);
  await pg.exec("DROP TABLE orders");
});

kat(category, "sql-mathematical-functions-reference", "PostgreSQL evaluates independently computed power and square root", async () => {
  const output = await example("sql-mathematical-functions-reference", "POWER / SQRT");
  expect((await pg.query(output.example)).rows).toEqual([{ power: 1024, sqrt: 12 }]);
});

kat(category, "sql-isolation-levels-reference", "PostgreSQL reports SERIALIZABLE isolation after the reference statement", async () => {
  const output = await example("sql-isolation-levels-reference", "SERIALIZABLE");
  await pg.exec("BEGIN;");
  try {
    await pg.exec(output.example);
    expect((await pg.query("SHOW transaction_isolation")).rows).toEqual([{ transaction_isolation: "serializable" }]);
  } finally {
    await pg.exec("ROLLBACK;");
  }
});

kat(category, "sql-locking-reference", "PostgreSQL converts a three-second lock timeout to milliseconds", async () => {
  const output = await example("sql-locking-reference", "lock_timeout");
  await pg.exec(output.example);
  expect((await pg.query("SELECT setting,unit FROM pg_settings WHERE name='lock_timeout'")).rows).toEqual([
    { setting: "3000", unit: "ms" },
  ]);
});

kat(category, "sql-normalization-reference", "Hand-derived dependency violation and decomposition target", async () => {
  const output = await example("sql-normalization-reference", "2NF (Second Normal Form)");
  expect(output.description).toMatch(/partial dependenc/i);
  expect(output.description).toContain("any candidate key");
  expect(output.example).toMatch(/product_name.*order_items\(order_id, product_id\).*products\(id\)/);
});

kat(
  category,
  "sql-stored-procedure-reference",
  "PostgreSQL calls the fixture procedure with the independently expected argument",
  async () => {
    const output = await example("sql-stored-procedure-reference", "CREATE PROCEDURE / CALL");
    await pg.exec(`CREATE TEMP TABLE procedure_calls(days integer);
    CREATE PROCEDURE archive_old_orders(days integer) LANGUAGE sql AS $$ INSERT INTO procedure_calls VALUES (days); $$;`);
    await pg.exec(output.example);
    expect((await pg.query("SELECT * FROM procedure_calls")).rows).toEqual([{ days: 90 }]);
  },
);

kat(category, "sql-trigger-reference", "PostgreSQL creates the example trigger and runs it after an update", async () => {
  const output = await example("sql-trigger-reference", "BEFORE / AFTER Trigger");
  await pg.exec(`CREATE TEMP TABLE orders(id integer,qty integer); INSERT INTO orders VALUES(1,2);
    CREATE TEMP TABLE audit_trigger_rows(id integer,qty integer);
    CREATE FUNCTION log_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      INSERT INTO audit_trigger_rows VALUES(NEW.id,NEW.qty); RETURN NEW; END; $$;`);
  await pg.exec(output.example);
  await pg.exec("UPDATE orders SET qty=5 WHERE id=1;");
  expect((await pg.query("SELECT * FROM audit_trigger_rows")).rows).toEqual([{ id: 1, qty: 5 }]);
});

kat(category, "postgresql-reference", "PostgreSQL updates a conflicting key to the example price", async () => {
  const output = await example("postgresql-reference", "ON CONFLICT Upsert");
  await pg.exec("CREATE TEMP TABLE products(sku text PRIMARY KEY,price integer); INSERT INTO products VALUES('A1',7),('B2',11);");
  await pg.exec(output.example);
  expect((await pg.query("SELECT * FROM products ORDER BY sku")).rows).toEqual([
    { sku: "A1", price: 10 },
    { sku: "B2", price: 11 },
  ]);
});

const dialectExamples = [
  ["mysql-reference", "InnoDB & utf8mb4", /PRIMARY KEY\) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;/],
  ["oracle-database-reference", "FETCH FIRST n ROWS ONLY", /ORDER BY id FETCH FIRST 20 ROWS ONLY;/],
  ["sql-server-reference", "Bracket Identifiers & NVARCHAR", /SELECT TOP \(10\) \[id\].*\[dbo\]\.\[users\].*N'Phnom Penh';/],
  ["mariadb-reference", "RETURNING on INSERT/DELETE", /INSERT INTO users \(email\) VALUES \('[^']+'\) RETURNING id, email;/],
  ["sql-security-best-practices", "Parameterized Queries Only", /pool\.query\('SELECT .* WHERE email = \$1', \[email\]\);/],
  ["database-administration-reference", "Logical vs Physical Backups", /^pg_dump -Fc -d app_db -f backup\.dump$/],
] as const;

for (const [slug, term, expected] of dialectExamples) {
  kat(category, slug, "Documented syntax and hand-mapped example arguments", async () => {
    expect((await example(slug, term)).example).toMatch(expected);
  });
}
