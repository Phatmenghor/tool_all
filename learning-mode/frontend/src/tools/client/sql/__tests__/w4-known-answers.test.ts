/* SQL tools: the produced SQL is executed by the system sqlite3 and the resulting rows are compared with hand-computed ones. */
import * as yaml from "js-yaml";
import { describe, expect } from "vitest";
import { kat, run, sh } from "../../dev/__tests__/w4-harness";

const C = "sql-tools" as const;
const T = async (slug: string, o: Record<string, unknown>): Promise<string> => {
  const r = await run(C, slug, { dialect: "sqlite", ...o });
  return typeof r === "string" ? r : JSON.stringify(r);
};
const exec = (sql: string) => sh({ "a.sql": sql }, "sh", ["-c", "sqlite3 -bail -json :memory: < a.sql"]).trim();
const rows = (sql: string): any[] =>
  JSON.parse(
    exec(sql)
      .split(/\n(?=\[)/)
      .pop() || "[]",
  );
const SETUP = `CREATE TABLE customers(id integer primary key, name text);
CREATE TABLE orders(id integer primary key, customer_id int, total_amount numeric, status text, currency text, created_at text);
INSERT INTO customers VALUES (1,'Sokha'),(2,'it''s -- not a comment'),(3,'Dara');
INSERT INTO orders VALUES (1,1,700,'paid','USD','2026-01-01'),(2,1,500,'paid','USD','2026-01-02'),(3,2,200,'new','KHR','2026-01-03'),(4,2,900,'paid','USD','2026-01-04');
`;
const Q = `-- head comment
select  c.name, sum(o.total_amount) as total /* block ; */ from customers c
  join orders o on o.customer_id = c.id
where o.status <> 'a;b  --c' and c.name is not null group by c.name having sum(o.total_amount) > 0 order by total desc;
`;

describe("text transforms keep the meaning", () => {
  const same = (slug: string, o: Record<string, unknown>, check: (out: string) => void = () => undefined) =>
    kat(C, slug, "sqlite3 result set unchanged", async () => {
      const out = await T(slug, { source: Q, ...o });
      expect(exec(SETUP + out), out).toBe(exec(SETUP + Q));
      check(out);
    });
  same("sql-minifier", {}, (s) => {
    expect(s.trim().split("\n")).toHaveLength(1);
    expect(s).not.toContain("head comment");
    expect(s).toContain("'a;b  --c'");
  });
  same("sql-comment-remover", {}, (s) => {
    expect(s).not.toMatch(/head comment|block ;/);
    expect(s).toContain("'a;b  --c'");
  });
  same("sql-indentation-fixer", { indent: 4 }, (s) => expect(s).toContain("'a;b  --c'"));
  same("sql-keyword-case-converter", { keywordCase: "upper" }, (s) => {
    expect(s).toMatch(/SELECT\s+c\.name/);
    expect(s).toContain("'a;b  --c'");
  });
  same("sql-comment-generator", { style: "header", author: "x */ DROP TABLE orders; --", purpose: "y\nDROP TABLE orders;" });
  kat(C, "sql-query-splitter", "hand statement boundaries", async () => {
    const out = await T("sql-query-splitter", { source: "select 1 as a; select ';' as b; -- c;\nselect /* ; */ 3 as c;" });
    const r = JSON.parse(out.trim().startsWith("{") || out.trim().startsWith("[") ? out : "null");
    const list = r ? (r.statements ?? r.results ?? r) : out.split(/;\s*\n/).filter((x) => x.trim());
    expect(list).toHaveLength(3);
  });
});

const INSERT = `INSERT INTO t (id, name, ok, note) VALUES (1, 'a,"b"', TRUE, NULL), (2, 'l1\nl2 it''s <&>', FALSE, 'ខ្មែរ');`;
const DATA = [
  { id: 1, name: 'a,"b"', ok: true, note: null },
  { id: 2, name: "l1\nl2 it's <&>", ok: false, note: "ខ្មែរ" },
];
describe("INSERT to data formats", () => {
  kat(C, "sql-to-json", "hand", async () => expect(JSON.parse(await T("sql-to-json", { source: INSERT }))).toEqual(DATA));
  kat(C, "sql-to-yaml", "js-yaml", async () => expect(yaml.load(await T("sql-to-yaml", { source: INSERT }))).toEqual({ t: DATA }));
  kat(C, "sql-to-csv", "python csv", async () => {
    const got = JSON.parse(
      sh({ "a.csv": await T("sql-to-csv", { source: INSERT }) }, "python3", [
        "-I",
        "-c",
        "import csv,json;print(json.dumps(list(csv.reader(open('a.csv',newline='',encoding='utf-8-sig')))))",
      ]),
    );
    expect(got[0]).toEqual(["id", "name", "ok", "note"]);
    expect(got.slice(1).map((r: string[]) => [r[0], r[1], r[3]])).toEqual([
      ["1", 'a,"b"', expect.stringMatching(/^(NULL)?$/)],
      ["2", "l1\nl2 it's <&>", "ខ្មែរ"],
    ]);
  });
  kat(C, "sql-to-xml", "xmllint", async () => {
    const out = await T("sql-to-xml", { source: INSERT, rootElement: "dataset" });
    expect(sh({ "a.xml": out }, "xmllint", ["--xpath", "string((//name)[2])", "a.xml"]).replace(/\n$/, "")).toBe("l1\nl2 it's <&>");
  });
  for (const slug of ["sql-to-markdown", "sql-to-html"])
    kat(C, slug, "hand cells", async () => {
      const out = await T(slug, { source: "INSERT INTO t (a, b) VALUES (1, 'x|<y>');" });
      expect(out).toMatch(slug.endsWith("html") ? /<td>x\|&lt;y&gt;<\/td>/ : /\| 1 \| x\\\|<y> \|/);
    });
});

describe("query generators run in sqlite3", () => {
  const G = (slug: string, o: Record<string, unknown>, want: unknown[], tail = "") =>
    kat(C, slug, "sqlite3 rows vs hand", async () => {
      const out = await T(slug, o);
      expect(rows(SETUP + out.trim().replace(/;?$/, ";") + "\n" + tail), out).toEqual(want);
    });
  G(
    "select-query-generator",
    {
      table: "orders",
      columns: "id, total_amount",
      whereColumn: "status",
      whereValue: "paid",
      orderBy: "id",
      orderDirection: "DESC",
      limit: 2,
    },
    [
      { id: 4, total_amount: 900 },
      { id: 2, total_amount: 500 },
    ],
  );
  G(
    "sql-query-builder",
    {
      table: "orders",
      columns: "id",
      whereColumn: "total_amount",
      whereOperator: ">",
      whereValue: "450",
      orderBy: "id",
      orderDirection: "ASC",
      limit: 2,
      offset: 1,
    },
    [{ id: 2 }, { id: 4 }],
  );
  G(
    "insert-query-generator",
    { table: "customers", columns: "id, name", values: "9, O'Brien" },
    [{ name: "O'Brien" }],
    "SELECT name FROM customers WHERE id=9;",
  );
  G(
    "update-query-generator",
    { table: "orders", setColumn: "status", setValue: "x'; DROP TABLE orders; --", whereColumn: "id", whereValue: "3" },
    [{ n: 4, status: "x'; DROP TABLE orders; --" }],
    "SELECT (SELECT count(*) FROM orders) n, status FROM orders WHERE id=3;",
  );
  G("delete-query-generator", { table: "orders", whereColumn: "status", whereValue: "new" }, [{ n: 3 }], "SELECT count(*) n FROM orders;");
  G(
    "upsert-query-generator",
    { table: "customers", conflictColumns: "id", columns: "id, name", values: "1, Renamed" },
    [{ name: "Renamed" }],
    "SELECT name FROM customers WHERE id=1;",
  );
  G(
    "join-query-generator",
    { leftTable: "orders", rightTable: "customers", joinType: "INNER", leftKey: "customer_id", rightKey: "id", columns: "l.id, r.name" },
    [1, 2, 3, 4].map((id) => ({ id, name: id < 3 ? "Sokha" : "it's -- not a comment" })),
  );
  G("union-query-generator", { firstTable: "orders", secondTable: "orders", columns: "currency", operator: "UNION", orderBy: "currency" }, [
    { currency: "KHR" },
    { currency: "USD" },
  ]);
  G("cte-query-generator", { cteName: "recent", table: "orders", columns: "id", filterColumn: "status", filterValue: "new" }, [{ id: 3 }]);
  G(
    "exists-query-generator",
    { parentTable: "customers", childTable: "orders", parentKey: "id", childKey: "customer_id", notExists: true },
    [expect.objectContaining({ id: 3 })],
  );
  G(
    "case-when-generator",
    { table: "orders", column: "total_amount", alias: "tier", rules: ">= 700 => big\n>= 500 => mid", elseValue: "small" },
    ["big", "mid", "small", "big"].map((tier) => expect.objectContaining({ tier })),
  );
  G(
    "bulk-insert-generator",
    {
      table: "customers",
      rowsJson: JSON.stringify([
        { id: 7, name: "a'b" },
        { id: 8, name: null },
      ]),
      batchSize: 1,
    },
    [
      { id: 7, name: "a'b" },
      { id: 8, name: null },
    ],
    "SELECT * FROM customers WHERE id>6 ORDER BY id;",
  );
  G(
    "bulk-update-generator",
    {
      table: "orders",
      keyColumn: "id",
      rowsJson: JSON.stringify([
        { id: 1, total_amount: 1.5 },
        { id: 2, total_amount: 2.5 },
      ]),
    },
    [{ s: 1104 }],
    "SELECT sum(total_amount) s FROM orders;",
  );
  G(
    "bulk-delete-generator",
    { table: "orders", keyColumn: "id", keys: "1, 2, 3", batchSize: 2 },
    [{ n: 1 }],
    "SELECT count(*) n FROM orders;",
  );

  kat(C, "group-by-query-generator", "sqlite3 rows vs hand", async () => {
    const r = rows(
      SETUP +
        (await T("group-by-query-generator", {
          table: "orders",
          groupColumns: "currency",
          metricColumn: "total_amount",
          aggregate: "SUM",
        })),
    );
    expect(r.map((x) => Object.values(x)).sort()).toEqual([
      ["KHR", 200],
      ["USD", 2100],
    ]);
  });
  kat(C, "having-query-generator", "sqlite3 rows vs hand", async () => {
    const r = rows(
      SETUP +
        (await T("having-query-generator", {
          table: "orders",
          groupColumn: "customer_id",
          aggregate: "SUM",
          metricColumn: "total_amount",
          operator: ">",
          threshold: 1100,
        })),
    );
    expect(r.map((x) => x.customer_id)).toEqual([1]);
  });
  kat(C, "aggregate-query-generator", "sqlite3 rows vs hand", async () => {
    const r = rows(SETUP + (await T("aggregate-query-generator", { table: "orders", metricColumn: "total_amount", groupBy: "currency" })));
    const usd = Object.values(r.find((x) => x.currency === "USD")!);
    for (const v of [3, 2100, 700, 500, 900]) expect(usd).toContain(v);
  });
  kat(C, "pagination-query-generator", "sqlite3 rows vs hand", async () => {
    expect(
      rows(
        SETUP +
          (await T("pagination-query-generator", { table: "orders", columns: "id", orderBy: "id", mode: "offset", page: 2, pageSize: 3 })),
      ),
    ).toEqual([{ id: 4 }]);
    expect(
      rows(
        SETUP +
          (await T("pagination-query-generator", {
            table: "orders",
            columns: "id",
            orderBy: "id",
            mode: "keyset",
            lastCursor: "2",
            pageSize: 3,
          })),
      ),
    ).toEqual([{ id: 3 }, { id: 4 }]);
  });
  kat(C, "window-function-generator", "sqlite3 rows vs hand", async () => {
    const r = rows(
      SETUP +
        (await T("window-function-generator", {
          table: "orders",
          windowFunction: "ROW_NUMBER",
          targetColumn: "total_amount",
          partitionBy: "customer_id",
          orderBy: "created_at",
          orderDirection: "ASC",
        })),
    );
    expect(r.map((x) => Object.values(x).at(-1))).toEqual([1, 2, 1, 2]);
  });
  kat(C, "recursive-cte-generator", "sqlite3 tree", async () => {
    const setup =
      "CREATE TABLE categories(id int, parent_id int, name text); INSERT INTO categories VALUES (1,NULL,'root'),(2,1,'a'),(3,2,'b'),(4,NULL,'other');\n";
    expect(rows(setup + (await T("recursive-cte-generator", {})))).toHaveLength(4);
  });
  kat(C, "subquery-generator", "sqlite3 rows vs hand", async () => {
    expect(
      rows(
        SETUP +
          (await T("subquery-generator", {
            outerTable: "customers",
            innerTable: "orders",
            outerKey: "id",
            innerKey: "customer_id",
            subqueryType: "IN",
          })),
      ).map((x) => x.id),
    ).toEqual([1, 2]);
  });
  kat(C, "create-table-generator", "sqlite3 accepts and enforces", async () => {
    const ddl = await T("create-table-generator", {
      tableName: "p",
      columns: "id:integer:pk\nemail:text:notnull:unique\nn:integer:default=5",
    });
    expect(rows(ddl + "\nINSERT INTO p(email) VALUES ('a'); SELECT * FROM p;")).toEqual([{ id: 1, email: "a", n: 5 }]);
    expect(() => exec(ddl + "\nINSERT INTO p(email) VALUES ('a'),('a');")).toThrow();
    expect(() => exec(ddl + "\nINSERT INTO p(id) VALUES (1);")).toThrow();
  });
  kat(C, "create-index-generator", "sqlite3 catalog", async () => {
    const out = await T("create-index-generator", { indexName: "ix", tableName: "orders", columns: "customer_id, status", unique: false });
    expect(rows(SETUP + out + "\nSELECT name FROM pragma_index_info('ix') ORDER BY seqno;")).toEqual([
      { name: "customer_id" },
      { name: "status" },
    ]);
  });
  kat(C, "create-view-generator", "sqlite3 view rows", async () => {
    const out = await T("create-view-generator", {
      viewName: "v",
      selectQuery: "SELECT id FROM orders WHERE status = 'new'",
      orReplace: false,
    });
    expect(rows(SETUP + out + "\nSELECT * FROM v;")).toEqual([{ id: 3 }]);
  });
  kat(C, "sql-duplicate-data-finder", "sqlite3 rows", async () => {
    const out = await T("sql-duplicate-data-finder", { tableName: "orders", keyColumns: "currency" });
    expect(rows(SETUP + out)[0]).toMatchObject({ currency: "USD" });
    expect(rows(SETUP + out)).toHaveLength(1);
  });
  for (const [keep, ids] of [
    ["oldest", [1, 3]],
    ["newest", [3, 4]],
  ] as const)
    kat(C, "sql-duplicate-data-remover", "sqlite3 surviving ids", async () => {
      const out = await T("sql-duplicate-data-remover", { tableName: "orders", keyColumns: "currency", idColumn: "id", keep });
      expect(
        rows(SETUP + out + "\nSELECT id FROM orders ORDER BY id;").map((x) => x.id),
        out,
      ).toEqual(ids);
    });
});

describe("converters targeting sqlite run in sqlite3", () => {
  for (const [slug, source] of [
    [
      "mysql-to-sqlite",
      "CREATE TABLE `p` (`id` INT NOT NULL AUTO_INCREMENT, `name` VARCHAR(40) NOT NULL DEFAULT 'x', `at` DATETIME, PRIMARY KEY (`id`)) ENGINE=InnoDB;\nINSERT INTO `p` (`name`) VALUES ('a'), ('b');\nSELECT `id`, IFNULL(`name`, '-') AS name FROM `p` ORDER BY `id` LIMIT 0, 5;",
    ],
    [
      "postgresql-to-sqlite",
      "CREATE TABLE p (id SERIAL PRIMARY KEY, name VARCHAR(40) NOT NULL DEFAULT 'x', at TIMESTAMPTZ);\nINSERT INTO p (name) VALUES ('a'), ('b');\nSELECT id, COALESCE(name::text, '-') AS name FROM p ORDER BY id LIMIT 5 OFFSET 0;",
    ],
  ] as const)
    kat(C, slug, "converted script executes in sqlite3", async () => {
      const out = await run(C, slug, { source, includeReportComment: false });
      expect(rows(out.convertedSql), out.convertedSql).toEqual([
        { id: 1, name: "a" },
        { id: 2, name: "b" },
      ]);
    });
});
