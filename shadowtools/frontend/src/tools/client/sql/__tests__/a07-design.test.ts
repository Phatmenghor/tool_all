import { execFileSync } from "node:child_process";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "sql-tools";
const sql = (slug: string, source: string, options: Record<string, unknown> = {}) =>
  run(category, slug, { source, dialect: "sqlite", ...options });
const rows = (source: string) =>
  JSON.parse(
    execFileSync("sqlite3", ["-batch", "-bail", "-json", ":memory:"], {
      input: source,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    }),
  );

kat(category, "sql-diff-checker", "Hand-written unified line diff", async () => {
  expect(await sql("sql-diff-checker", "SELECT 1;\nSELECT 2;", { other: "SELECT 1;\nSELECT 3;" })).toEqual({
    equal: false,
    additions: 1,
    deletions: 1,
    diff: "--- source.sql\n+++ target.sql\n SELECT 1;\n-SELECT 2;\n+SELECT 3;",
  });
});

kat(category, "sql-semantic-comparison", "SQLite output for equivalent formatting and a different expression", async () => {
  const source = "SELECT 2 + 3 AS total;";
  const same = "select 2+3 as total";
  const different = "SELECT 2 * 3 AS total;";
  expect(rows(source)).toEqual([{ total: 5 }]);
  expect(rows(same)).toEqual([{ total: 5 }]);
  expect(rows(different)).toEqual([{ total: 6 }]);
  expect(await sql("sql-semantic-comparison", source, { other: same })).toMatchObject({ semanticallyEqual: true });
  expect(await sql("sql-semantic-comparison", source, { other: different })).toMatchObject({ semanticallyEqual: false });
});

const before =
  "CREATE TABLE stock (id INTEGER PRIMARY KEY, qty INTEGER, old_label TEXT); CREATE TABLE retired (id INTEGER); CREATE INDEX old_idx ON stock(qty);";
const after =
  "CREATE TABLE stock (id INTEGER PRIMARY KEY, qty REAL NOT NULL, label TEXT, UNIQUE(label)); CREATE TABLE incoming (id INTEGER); CREATE INDEX new_idx ON stock(label);";
const columns = [
  {
    table: "stock",
    addedColumns: [{ name: "label", rawType: "TEXT" }],
    removedColumns: [{ name: "old_label", rawType: "TEXT" }],
    changedColumns: [{ name: "qty", before: "INTEGER NULL", after: "REAL NOT NULL", nullableChanged: true }],
    possibleRenames: [{ from: "old_label", to: "label" }],
  },
];
const comparisons = [
  ["sql-schema-comparison", { identical: false, addedTables: ["incoming"], removedTables: ["retired"], modifiedTables: columns }],
  [
    "sql-table-comparison",
    {
      sourceTables: ["stock", "retired"],
      targetTables: ["stock", "incoming"],
      addedTables: ["incoming"],
      removedTables: ["retired"],
      modifiedTables: [{ table: "stock", addedColumnNames: ["label"], removedColumnNames: ["old_label"], changedColumnCount: 1 }],
    },
  ],
  ["sql-column-comparison", { columnChanges: columns }],
  [
    "sql-index-comparison",
    {
      sourceIndexCount: 1,
      targetIndexCount: 1,
      addedIndexes: ["stock.new_idx(label)"],
      removedIndexes: ["stock.old_idx(qty)"],
    },
  ],
  ["sql-constraint-comparison", { constraintDiffs: [{ table: "stock", added: ["UNIQUE(label)"], removed: [] }] }],
] as const;

for (const [slug, expected] of comparisons) {
  kat(category, slug, "Hand-diffed DDL definitions", async () => {
    expect(await sql(slug, before, { other: after })).toMatchObject(expected);
  });
}

kat(category, "sql-migration-diff-generator", "SQLite schema after applying the migration", async () => {
  const source = "CREATE TABLE stock(id INTEGER PRIMARY KEY); INSERT INTO stock VALUES (8);";
  const target = "CREATE TABLE stock(id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE audit(code INTEGER);";
  const output = await sql("sql-migration-diff-generator", source, { other: target });
  expect(rows(`${source}\n${output}\nSELECT name FROM sqlite_schema WHERE type='table' ORDER BY name;`)).toEqual([
    { name: "audit" },
    { name: "stock" },
  ]);
  expect(rows(`${source}\n${output}\nSELECT * FROM stock;`)).toEqual([{ id: 8, name: null }]);
});

kat(category, "sql-schema-merge", "SQLite insert and read across merged definitions", async () => {
  const output = await sql("sql-schema-merge", "CREATE TABLE stock(id INTEGER PRIMARY KEY, qty INTEGER);", {
    other: "CREATE TABLE stock(id INTEGER PRIMARY KEY, label TEXT); CREATE TABLE audit(code INTEGER);",
  });
  expect(
    rows(`${output}
    INSERT INTO stock VALUES(8,2,'sample');
    INSERT INTO audit VALUES(17);
    SELECT id,qty,label,code FROM stock CROSS JOIN audit;`),
  ).toEqual([{ id: 8, qty: 2, label: "sample", code: 17 }]);
});

const relation = `CREATE TABLE team(id INTEGER NOT NULL PRIMARY KEY);
  CREATE TABLE member(team_id INTEGER NOT NULL REFERENCES team(id) ON DELETE CASCADE);
  CREATE TABLE metadata(label TEXT);`;

kat(category, "sql-er-diagram-generator", "Hand-traced foreign key and parsed SVG", async () => {
  const output = await sql("sql-er-diagram-generator", relation);
  expect(output).toMatchObject({
    tableCount: 3,
    relationshipCount: 1,
    relationships: [{ fromTable: "member", fromColumns: ["team_id"], toTable: "team", toColumns: ["id"], cardinality: "N:1" }],
  });
  expect(output.mermaid).toContain('team ||--o{ member : "team_id"');
  const svg = new DOMParser().parseFromString(output.svg, "image/svg+xml");
  expect(svg.documentElement.localName).toBe("svg");
  expect(svg.querySelectorAll("line")).toHaveLength(1);
  expect(Array.from(svg.querySelectorAll("text"), (entry) => entry.textContent)).toEqual([
    "team",
    "PK id",
    "INTEGER",
    "member",
    "FK team_id",
    "INTEGER",
    "metadata",
    "label",
    "TEXT",
  ]);
});

kat(category, "sql-database-relationship-viewer", "Hand-traced foreign key and isolated table", async () => {
  expect(await sql("sql-database-relationship-viewer", relation)).toMatchObject({
    tableCount: 3,
    relationshipCount: 1,
    isolatedTables: ["metadata"],
    relationships: [
      {
        childTable: "member",
        childColumns: ["team_id"],
        parentTable: "team",
        parentColumns: ["id"],
        onDelete: "CASCADE",
        onUpdate: "NO ACTION",
      },
    ],
  });
});

kat(category, "sql-database-dictionary-generator", "Hand-mapped DDL to Markdown dictionary", async () => {
  const output = await sql(
    "sql-database-dictionary-generator",
    "CREATE TABLE stock (id INTEGER NOT NULL PRIMARY KEY, qty INTEGER DEFAULT 4);",
  );
  expect(output.trim()).toBe(
    [
      "# Database Data Dictionary",
      "",
      "## stock",
      "",
      "| Column | Type | Nullable | Key | Default |",
      "| --- | --- | --- | --- | --- |",
      "| `id` | `INTEGER` | NO | PK | - |",
      "| `qty` | `INTEGER` | YES | - | 4 |",
    ].join("\n"),
  );
});

kat(category, "sql-schema-documentation-generator", "Hand-counted schema objects and documented foreign key", async () => {
  const output = await sql(
    "sql-schema-documentation-generator",
    relation + " CREATE INDEX by_team ON member(team_id); CREATE VIEW roster AS SELECT team_id FROM member;",
    { title: "Fixture schema" },
  );
  expect(output.split("\n").filter((line: string) => /^# |^- |^\| (id|team_id|label) /.test(line))).toEqual([
    "# Fixture schema",
    "- **Dialect**: sqlite",
    "- **Tables**: 3",
    "- **Views**: 1",
    "- **Indexes**: 1",
    "| id | INTEGER | No | PRIMARY KEY |",
    "| team_id | INTEGER | No | REFERENCES team(id) |",
    "| label | TEXT | Yes | - |",
  ]);
});
