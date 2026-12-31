import { execFileSync } from "node:child_process";
import JSZip from "jszip";
import { expect } from "vitest";
import { kat, run, sh } from "../../dev/__tests__/w4-harness";

const category = "sql-tools";
const sql = (slug: string, source: string, options: Record<string, unknown> = {}) =>
  run(category, slug, { source, dialect: "sqlite", ...options });

kat(category, "sql-to-excel", "Hand-mapped typed cells decoded from OOXML", async () => {
  const output = await sql("sql-to-excel", "INSERT INTO stock (id, label) VALUES (2,'café'),(7,'=2+3');");
  const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(output.blob);
  });
  const zip = await JSZip.loadAsync(bytes);
  const xml = async (name: string) => new DOMParser().parseFromString(await zip.file(name)!.async("text"), "application/xml");
  const sheet = await xml("xl/worksheets/sheet1.xml");
  const strings = await xml("xl/sharedStrings.xml");
  expect(
    Array.from(sheet.getElementsByTagName("row"), (row) =>
      Array.from(row.getElementsByTagName("c"), (cell) => {
        const value = cell.getElementsByTagName("v")[0].textContent;
        return cell.getAttribute("t") === "s" ? strings.getElementsByTagName("si")[Number(value)].textContent : Number(value);
      }),
    ),
  ).toEqual([
    ["id", "label"],
    [2, "café"],
    [7, "'=2+3"],
  ]);
  expect(sheet.getElementsByTagName("f")).toHaveLength(0);
});

const ddl = "CREATE TABLE stock_item (item_id INTEGER NOT NULL PRIMARY KEY, label TEXT, active BOOLEAN NOT NULL);";

const declarations = [
  [
    "sql-to-java-entity",
    [
      "public class StockItem {",
      "private int itemId;",
      "private String label;",
      "private boolean active;",
      "public String getLabel() { return this.label; }",
    ],
  ],
  ["sql-to-java-dto", ["public record StockItemDto(", "int itemId,", "String label,", "boolean active"]],
  ["sql-to-typescript", ["export interface StockItem {", "item_id: number;", "label: string | null;", "active: boolean;"]],
  [
    "sql-to-c-sharp-model",
    ["public class StockItem", "public int ItemId { get; set; }", "public string? Label { get; set; }", "public bool Active { get; set; }"],
  ],
  ["sql-to-kotlin-model", ["data class StockItem(", "val itemId: Int,", "val label: String? = null,", "val active: Boolean"]],
  [
    "sql-to-go-struct",
    [
      "type StockItem struct {",
      'ItemId int32 `db:"item_id" json:"item_id"`',
      'Label *string `db:"label" json:"label,omitempty"`',
      'Active bool `db:"active" json:"active"`',
    ],
  ],
  ["sql-to-php-model", ["class StockItem", "public int $itemId;", "public ?string $label = null;", "public bool $active;"]],
] as const;

for (const [slug, expected] of declarations) {
  kat(category, slug, "Hand-written model declarations for the SQL types and nullability", async () => {
    const output = await sql(slug, ddl);
    const lines = output.split("\n").map((line: string) => line.trim());
    expect(lines).toEqual(expect.arrayContaining([...expected]));
  });
}

kat(category, "sql-to-python-model", "Python dataclass runtime defaults and field types", async () => {
  const output = await sql("sql-to-python-model", ddl);
  const result = sh(
    {
      "model.py":
        output +
        `
import json
from dataclasses import asdict, fields
from typing import Optional
item = StockItem(item_id=2, active=False)
expected_types = {"item_id": int, "active": bool, "label": Optional[str]}
print(json.dumps([asdict(item), {f.name: f.type == expected_types[f.name] for f in fields(item)}]))
`,
    },
    "python3",
    ["model.py"],
  );
  expect(JSON.parse(result)).toEqual([
    { item_id: 2, active: false, label: null },
    { item_id: true, active: true, label: true },
  ]);
});

kat(category, "sql-to-dbml", "Hand-written DBML table and foreign key", async () => {
  const output = await sql(
    "sql-to-dbml",
    "CREATE TABLE parent (id INTEGER PRIMARY KEY); CREATE TABLE child (parent_id INTEGER NOT NULL REFERENCES parent(id));",
  );
  expect(output.trim()).toBe(
    [
      "Table parent {",
      "  id integer [pk]",
      "}",
      "",
      "Table child {",
      "  parent_id integer [not null]",
      "}",
      "",
      "Ref: child.parent_id > parent.id",
    ].join("\n"),
  );
});

kat(category, "sql-to-prisma-schema", "Hand-mapped Prisma field types and model attributes", async () => {
  const output = await sql("sql-to-prisma-schema", ddl);
  expect(output).toContain('provider = "sqlite"');
  expect(output.slice(output.indexOf("model ")).trim()).toBe(
    ["model StockItem {", "  item_id Int @id", "  label String?", "  active Boolean", '  @@map("stock_item")', "}"].join("\n"),
  );
});

kat(category, "sql-dialect-converter", "SQLite execution after converting a PostgreSQL cast", async () => {
  const output = await sql("sql-dialect-converter", "SELECT '12'::INTEGER AS amount;", {
    sourceDialect: "postgresql",
    targetDialect: "sqlite",
  });
  expect(output).toMatchObject({ sourceDialect: "postgresql", targetDialect: "sqlite" });
  const result = execFileSync("sqlite3", ["-batch", "-bail", "-json", ":memory:"], { input: output.convertedSql, encoding: "utf8" });
  expect(JSON.parse(result)).toEqual([{ amount: 12 }]);
});

const quoteCases = [
  ["sql-server-to-postgresql", "sqlserver", "postgresql", "[line item]", '"line item"'],
  ["sql-server-to-mysql", "sqlserver", "mysql", "[line item]", "`line item`"],
  ["sqlite-to-postgresql", "sqlite", "postgresql", "`line item`", '"line item"'],
  ["sqlite-to-mysql", "sqlite", "mysql", '"line item"', "`line item`"],
] as const;

for (const [slug, sourceDialect, targetDialect, sourceName, targetName] of quoteCases) {
  kat(category, slug, "Documented identifier quoting and preserved string literal", async () => {
    const output = await sql(slug, `SELECT ${sourceName}, 'line item' AS label FROM inventory;`);
    expect(output).toMatchObject({ sourceDialect, targetDialect });
    expect(output.convertedSql.trim()).toBe(`SELECT ${targetName}, 'line item' AS label FROM inventory;`);
  });
}
