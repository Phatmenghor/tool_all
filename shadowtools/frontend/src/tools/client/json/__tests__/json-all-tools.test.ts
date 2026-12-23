import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { ClientToolError } from "@/tools/client/shared/report";

const SAMPLE = {
  id: 1001,
  name: "Example User",
  nameKh: "អ្នកប្រើប្រាស់",
  active: true,
  balance: 1250.75,
  email: "example@example.com",
  address: { city: "Phnom Penh", country: "Cambodia" },
  skills: ["Java", "Spring Boot", "Next.js"],
  accounts: [
    { currency: "USD", amount: 500 },
    { currency: "KHR", amount: 2000000 },
  ],
  note: null,
};
const S = JSON.stringify(SAMPLE);
const LIST = JSON.stringify([
  { id: 1, name: "Sok", city: "Phnom Penh", price: 12.5, category: "book" },
  { id: 2, name: "Dara", city: "Siem Reap", price: 7, category: "pen" },
  { id: 3, name: "Sophea", city: "Phnom Penh", price: 30, category: "book" },
]);

async function raw(slug: string, options: Record<string, unknown>, files: File[] = []) {
  const engines = await loadCategoryEngines("json-tools");
  return engines[slug]({ text: String(options.input ?? ""), options, files });
}
async function run(slug: string, options: Record<string, unknown>) {
  return String(((await raw(slug, options)) as { text: string }).text);
}
const json = async (slug: string, options: Record<string, unknown>) => JSON.parse(await run(slug, options));

describe("code generators: every language names the root and every field", () => {
  const langs: [string, string, RegExp][] = [
    ["json-to-typescript", "interface User", /skills: string\[\]/],
    ["json-to-javascript", "User", /skills/],
    ["json-to-java", "class User", /skills/],
    ["json-to-python", "User", /skills/],
    ["json-to-go", "type User struct", /Skills/],
    ["json-to-kotlin", "data class User", /skills/],
    ["json-to-dart", "class User", /skills/],
    ["json-to-csharp", "class User", /Skills/],
    ["json-to-cpp", "struct User", /skills/],
    ["json-to-php", "class User", /skills/],
    ["json-to-swift", "struct User", /skills/],
    ["json-to-rust", "struct User", /skills/],
    ["json-to-ruby", "User", /skills/],
    ["json-to-scala", "case class User", /skills/],
    ["json-to-objective-c", "User", /skills/],
    ["json-to-groovy", "class User", /skills/],
    ["json-to-lua", "", /skills/],
    ["json-to-perl", "", /skills/],
    ["json-to-r", "", /skills/],
    ["json-to-elixir", "User", /skills/],
    ["json-to-haskell", "User", /skills|Skills/],
    ["json-to-visual-basic", "Class User", /Skills/],
  ];
  for (const [slug, root, field] of langs) {
    it(slug, async () => {
      const out = await run(slug, { input: S, rootName: "User", indent: "2" });
      if (root) expect(out).toContain(root);
      expect(out).toMatch(field);
      expect(out).not.toMatch(/undefined|\[object Object\]/);
    });
  }
  it("keeps names that are not valid identifiers usable", async () => {
    const out = await run("json-to-typescript", {
      input: '{"first-name":"a","1st":2,"class":3}',
      rootName: "User",
      indent: "2",
      kind: "interface",
      export: true,
      semicolons: true,
      nulls: "union",
    });
    expect(out).toContain('"first-name"');
    expect(out).toContain('"1st"');
  });
  it("framework generators", async () => {
    expect(
      await run("json-to-spring-boot-dto", {
        input: S,
        rootName: "User",
        suffix: "Dto",
        style: "record",
        package: "com.x",
        jackson: true,
        validation: true,
        builder: false,
      }),
    ).toMatch(/record UserDto/);
    expect(
      await run("json-to-jpa-entity", {
        input: '{"id":1,"name":"a"}',
        rootName: "User",
        table: "users",
        primaryKey: "id",
        package: "com.x",
        lombok: false,
      }),
    ).toMatch(/@Entity[\s\S]*@Table\(name = "users"\)[\s\S]*@Id/);
    expect(await run("json-to-java-lombok", { input: S, rootName: "User", package: "", jackson: true, builder: true })).toMatch(
      /@Data[\s\S]*@Builder/,
    );
    expect(await run("json-to-java-record", { input: S, rootName: "User", package: "", jackson: true })).toMatch(/record User/);
    expect(await run("json-to-react-props", { input: S, rootName: "User", indent: "2" })).toMatch(/UserProps|interface User/);
    expect(await run("json-to-angular-interface", { input: S, rootName: "User", indent: "2" })).toMatch(/export interface User/);
    expect(await run("json-to-python-pydantic", { input: S, rootName: "User", indent: "4" })).toMatch(/class User\(BaseModel\)/);
    expect(await run("json-to-python-dataclass", { input: S, rootName: "User", indent: "4" })).toMatch(/@dataclass/);
  });
});

describe("schema tools", () => {
  it("makes a schema that validates its own sample", async () => {
    const schema = await run("json-to-json-schema", {
      input: S,
      rootName: "Root",
      draft: "2020-12",
      requireAll: true,
      additionalPropertiesFalse: false,
      indent: "2",
    });
    const verdict = await run("json-schema-validator", { schema, input: S, draft: "2020-12" });
    expect(verdict).toMatch(/^Valid/);
  });
  it("round-trips schema to sample data", async () => {
    const schema = await run("json-schema-generator", {
      input: S,
      rootName: "Root",
      draft: "2020-12",
      requireAll: true,
      additionalPropertiesFalse: true,
      indent: "2",
    });
    const sample = await json("json-schema-to-json", { input: schema, indent: "2" });
    expect(Object.keys(sample).sort()).toEqual(Object.keys(SAMPLE).sort());
    const faked = await json("json-schema-faker", { input: schema, indent: "2" });
    expect(Object.keys(faked).sort()).toEqual(Object.keys(SAMPLE).sort());
  });
  it("reports invalid data with every error", async () => {
    const out = await run("json-schema-validator", {
      schema: '{"type":"object","required":["a","b"],"properties":{"a":{"type":"integer"}}}',
      input: '{"a":"x"}',
      draft: "draft-07",
    });
    expect(out).toMatch(/Invalid/);
    expect(out).toMatch(/\$\.a|b/);
  });
  it("compares schemas, edits and views them", async () => {
    const a = '{"type":"object","required":["id"],"properties":{"id":{"type":"integer"}}}';
    const b = '{"type":"object","required":["id","n"],"properties":{"id":{"type":"string"},"n":{"type":"string"}}}';
    const cmp = await run("json-schema-compare", { input: a, input2: b });
    expect(cmp).toMatch(/id/);
    expect(cmp).toMatch(/n/);
    expect(await run("json-schema-viewer", { input: a })).toMatch(/id/);
    expect(JSON.parse(await run("json-schema-editor", { input: a, draft: "2020-12", tidy: true, indent: "2" })).type).toBe("object");
  });
  it("validation libraries and other schema languages", async () => {
    expect(await run("json-to-zod", { input: S, rootName: "User" })).toMatch(/z\.object/);
    expect(await run("json-to-yup", { input: S, rootName: "User" })).toMatch(/yup\.object|object\(/);
    expect(await run("json-to-joi", { input: S, rootName: "User" })).toMatch(/Joi\.object/);
    expect(await run("json-to-graphql", { input: S, rootName: "User", inputs: true })).toMatch(/type User/);
    expect(await run("json-to-protobuf", { input: S, rootName: "User", package: "x.v1" })).toMatch(/syntax = "proto3"[\s\S]*message User/);
    expect(JSON.parse(await run("json-to-avro-schema", { input: S, rootName: "User", namespace: "x", indent: "2" })).type).toBe("record");
    expect(await run("json-to-mongoose-schema", { input: S, rootName: "User", timestamps: true })).toMatch(/new (mongoose\.)?Schema/);
    expect(await run("json-to-prisma-schema", { input: '{"id":1,"name":"a"}', rootName: "User", primaryKey: "id" })).toMatch(
      /model User[\s\S]*@id/,
    );
    const api = JSON.parse(await run("json-to-openapi", { input: S, rootName: "User", path: "/users", indent: "2" }));
    expect(api.openapi).toMatch(/^3/);
    expect(api.paths["/users"]).toBeTruthy();
    expect(
      await run("json-schema-to-typescript", {
        input: '{"title":"P","type":"object","required":["n"],"properties":{"n":{"type":"string"},"r":{"enum":["a","b"]}}}',
        rootName: "P",
      }),
    ).toMatch(/n: string[\s\S]*"a" \| "b"/);
  });
  it("SQL, Mongo, mock API, curl and forms", async () => {
    const create = await run("json-to-sql-create-table", {
      input: LIST,
      dialect: "postgresql",
      table: "items",
      primaryKey: "id",
      varchar: 255,
    });
    expect(create).toMatch(/CREATE TABLE/i);
    for (const d of ["mysql", "sqlserver", "sqlite"])
      expect(await run("json-to-sql-create-table", { input: LIST, dialect: d, table: "items", primaryKey: "id", varchar: 255 })).toMatch(
        /CREATE TABLE/i,
      );
    expect(await run("json-to-sql-update", { input: LIST, dialect: "postgresql", table: "items", keys: "id" })).toMatch(
      /UPDATE[\s\S]*WHERE/,
    );
    expect(
      await run("json-to-sql", { input: LIST, statement: "create", dialect: "mysql", table: "t", keys: "id", primaryKey: "" }),
    ).toMatch(/CREATE TABLE/i);
    expect(await run("json-to-mongodb-document", { input: LIST, collection: "items", dates: true })).toMatch(/insertMany/);
    const mock = await run("json-to-mock-api-response", { input: LIST, status: 200, envelope: "data", delay: 0, indent: "2" });
    expect(mock).toMatch(/200/);
    const curl = await run("json-to-curl", {
      input: '{"a":1}',
      url: "https://api.example.com/x",
      method: "POST",
      headers: "X-Id: 1",
      pretty: false,
    });
    expect(curl).toMatch(/^curl/);
    expect(curl).toContain("https://api.example.com/x");
    expect(await run("json-to-form-data", { input: '{"a":1,"b":{"c":"x y"}}', style: "urlencoded" })).toMatch(
      /b%5Bc%5D=x(\+|%20)y|b\[c\]=x/,
    );
    const form = await run("json-to-html-form", { input: '{"name":"a<b","age":3,"ok":true}', action: "/s" });
    expect(form).toMatch(/<form/);
    expect(form).not.toContain('a<b"');
  });
});

describe("converters round-trip", () => {
  const flat = '{"name":"Sok","age":30,"tags":["a","b"],"nested":{"x":1,"y":null}}';
  it("XML", async () => {
    const xml = await run("json-to-xml", { input: flat, root: "root", indent: "2", declaration: true });
    expect(xml).toMatch(/^<\?xml/);
    const back = await json("xml-to-json", { input: xml, attributes: true, autoTypes: true, indent: "2" });
    expect(JSON.stringify(back)).toContain("Sok");
  });
  it("TOML, JSON5, properties, env, query string", async () => {
    const t = '{"title":"x","server":{"host":"h","port":8080},"tags":["a","b"]}';
    expect(await json("toml-to-json", { input: await run("json-to-toml", { input: t }), indent: "2" })).toEqual(JSON.parse(t));
    expect(await json("json5-to-json", { input: await run("json-to-json5", { input: flat, indent: "2" }), indent: "2" })).toEqual(
      JSON.parse(flat),
    );
    const p = '{"a":{"b":"x"},"c":"y"}';
    expect(
      await json("properties-to-json", { input: await run("json-to-properties", { input: p }), autoTypes: false, indent: "2" }),
    ).toEqual(JSON.parse(p));
    const e = await run("json-to-env", { input: '{"db":{"host":"h","port":5432},"debug":true}', separator: "_", export: false });
    expect(e).toMatch(/DB_HOST=h/);
    expect(await json("env-to-json", { input: e, separator: "", lowercase: false, autoTypes: true, indent: "2" })).toHaveProperty(
      "DB_HOST",
      "h",
    );
    const q = await run("json-to-url-parameters", {
      input: '{"q":"phnom penh","f":{"t":"cafe"},"tags":["a","b"]}',
      style: "brackets",
      question: false,
    });
    expect(q).toContain("q=phnom%20penh".replace("%20", q.includes("+") ? "+" : "%20"));
    expect(await json("url-parameters-to-json", { input: q, autoTypes: true, indent: "2" })).toMatchObject({
      q: "phnom penh",
      f: { t: "cafe" },
    });
  });
  it("BSON and MessagePack are real binary and round-trip", async () => {
    for (const [to, from] of [
      ["json-to-bson", "bson-to-json"],
      ["json-to-messagepack", "messagepack-to-json"],
    ]) {
      const res = (await raw(to, { input: flat })) as { blob: Blob };
      expect(res.blob.size).toBeGreaterThan(5);
      const file = new File([await res.blob.arrayBuffer()], "x.bin");
      const back = JSON.parse(String(((await raw(from, { input: "", indent: "2" }, [file])) as { text: string }).text));
      expect(back).toEqual(JSON.parse(flat));
    }
  });
  it("tables: markdown, HTML, TSV, text", async () => {
    const md = await run("json-to-markdown", { input: LIST });
    expect(md).toMatch(/\| id \| name/);
    expect(await json("markdown-table-to-json", { input: md, autoTypes: true, indent: "2" })).toEqual(JSON.parse(LIST));
    const html = await run("json-to-html-table", { input: LIST, className: "t" });
    expect(html).toMatch(/<table/);
    expect(await json("html-table-to-json", { input: html, tableNumber: 1, autoTypes: true, indent: "2" })).toEqual(JSON.parse(LIST));
    expect(await run("json-to-text", { input: S })).toMatch(/name/);
    expect(
      await json("text-to-json", { input: "a: 1\nb: x", mode: "pairs", autoTypes: true, trim: true, keepEmpty: false, indent: "2" }),
    ).toEqual({ a: 1, b: "x" });
    expect(
      await json("text-to-json", { input: "a\nb", mode: "lines", autoTypes: true, trim: true, keepEmpty: false, indent: "2" }),
    ).toEqual(["a", "b"]);
  });
  it("Excel: JSON -> real .xlsx -> JSON", async () => {
    const res = (await raw("json-to-excel", { input: LIST, sheet: "Data" })) as { blob: Blob; filename: string };
    expect(res.filename).toMatch(/\.xlsx$/);
    const buf = await res.blob.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    expect(wb.getWorksheet("Data")!.rowCount).toBe(4);
    const back = JSON.parse(
      String(
        ((await raw("excel-to-json", { sheet: "", header: true, indent: "2" }, [new File([buf], "x.xlsx")])) as { text: string }).text,
      ),
    );
    expect(back).toEqual(JSON.parse(LIST));
  }, 30000);
  it("Excel to JSON: formulas give their cached value, or the formula text when the file has none", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("S");
    ws.addRow(["a", "b", "sum"]);
    ws.addRow([1, 2, { formula: "A2+B2", result: 3 }]);
    ws.addRow([4, 5, { formula: "A3+B3" }]);
    const buf = await wb.xlsx.writeBuffer();
    const res = (await raw("excel-to-json", { sheet: "", header: true, indent: "2" }, [new File([buf], "f.xlsx")])) as { text: string };
    expect(JSON.parse(res.text)).toEqual([
      { a: 1, b: 2, sum: 3 },
      { a: 4, b: 5, sum: "=A3+B3" },
    ]);
  }, 30000);
  it("Excel to JSON: picks a named sheet (any case) and rejects an unknown sheet instead of silently using the first", async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("Sales").addRow(["x"]);
    const people = wb.addWorksheet("People");
    people.addRow(["Name"]);
    people.addRow(["Alice"]);
    const buf = await wb.xlsx.writeBuffer();
    const files = [new File([buf], "b.xlsx")];
    const ok = (await raw("excel-to-json", { sheet: "people", header: true, indent: "2" }, files)) as { text: string };
    expect(JSON.parse(ok.text)).toEqual([{ Name: "Alice" }]);
    await expect(raw("excel-to-json", { sheet: "Nope", header: true, indent: "2" }, files)).rejects.toThrow(/Nope/);
  }, 30000);
  it("PDF is a real PDF", async () => {
    const res = (await raw("json-to-pdf", { input: S, fontSize: 9 })) as { blob: Blob };
    const head = new TextDecoder().decode(new Uint8Array(await res.blob.arrayBuffer()).slice(0, 5));
    expect(head).toBe("%PDF-");
  }, 30000);
  it("SQL result tables", async () => {
    const out = await json("sql-results-to-json", { input: " id | name\n----+------\n  1 | Sok\n  2 | Dara\n(2 rows)", indent: "2" });
    expect(out).toEqual([
      { id: 1, name: "Sok" },
      { id: 2, name: "Dara" },
    ]);
  });
});

describe("editing tools", () => {
  it("each edit does what it says", async () => {
    expect(await json("json-sort-keys", { input: '{"b":1,"a":2}', order: "asc", deep: true, indent: "2" })).toEqual({ a: 2, b: 1 });
    expect(Object.keys(await json("json-sort-keys", { input: '{"a":1,"b":2}', order: "desc", deep: true, indent: "2" }))).toEqual([
      "b",
      "a",
    ]);
    expect(
      await json("json-sort-array", { input: LIST, by: "price", order: "desc", indent: "2" }).then((a) =>
        a.map((x: { id: number }) => x.id),
      ),
    ).toEqual([3, 1, 2]);
    expect(await json("json-remove-duplicates", { input: '[1,2,2,{"a":1},{"a":1}]', by: "", indent: "2" })).toEqual([1, 2, { a: 1 }]);
    expect(await json("json-remove-null-values", { input: '{"a":null,"b":{"c":null,"d":1}}', arrays: false, indent: "2" })).toEqual({
      b: { d: 1 },
    });
    expect(
      await json("json-remove-empty-fields", { input: '{"a":"","b":[],"c":{},"d":null,"e":0,"f":false}', arrays: false, indent: "2" }),
    ).toEqual({ e: 0, f: false });
    expect(
      await json("json-merge", { input: '{"a":{"x":1},"l":[1]}', input2: '{"a":{"y":2},"l":[2]}', arrays: "concat", indent: "2" }),
    ).toEqual({ a: { x: 1, y: 2 }, l: [1, 2] });
    expect(await run("json-split", { input: "[1,2,3,4,5]", mode: "chunks", size: 2 })).toMatch(/part-1[\s\S]*part-2[\s\S]*part-3/);
    expect(
      await json("json-search-replace", {
        input: S,
        find: "Phnom",
        replace: "Kampot",
        where: "values",
        regex: false,
        matchCase: true,
        indent: "2",
      }),
    ).toMatchObject({ address: { city: "Kampot Penh" } });
    expect(await json("json-key-renamer", { input: '{"a":{"a":1}}', map: "a=b", indent: "2" })).toEqual({ b: { b: 1 } });
    expect(await json("json-case-converter", { input: '{"first_name":"a","home-city":"b"}', style: "camel", indent: "2" })).toEqual({
      firstName: "a",
      homeCity: "b",
    });
    expect(await json("json-filter", { input: LIST, mode: "keep", keys: "name", indent: "2" })).toEqual([
      { name: "Sok" },
      { name: "Dara" },
      { name: "Sophea" },
    ]);
    expect(await json("json-filter", { input: '{"a":1,"b":2}', mode: "remove", keys: "a", indent: "2" })).toEqual({ b: 2 });
    expect(await run("json-key-extractor", { input: S, mode: "paths", indent: "2" })).toMatch(/address\.city/);
    expect(await json("json-value-extractor", { input: LIST, key: "name", indent: "2" })).toEqual(["Sok", "Dara", "Sophea"]);
    expect(await json("json-array-to-object", { input: LIST, key: "id", indent: "2" })).toHaveProperty("2.name", "Dara");
    expect(
      await json("json-object-to-array", { input: '{"a":1,"b":2}', mode: "entries", keyName: "key", addKey: false, indent: "2" }),
    ).toEqual([
      { key: "a", value: 1 },
      { key: "b", value: 2 },
    ]);
  });
  it("escape / unescape / stringify / parse", async () => {
    const esc = await run("json-escape", { input: 'He said "hi"\nok', quotes: false });
    expect(esc).toBe('He said \\"hi\\"\\nok');
    expect(await run("json-unescape", { input: esc })).toBe('He said "hi"\nok');
    const lit = await run("json-stringify", { input: '{"a":1}', mode: "literal", sortKeys: false });
    expect(await json("json-parse", { input: lit, indent: "2" })).toEqual({ a: 1 });
  });
  it("analysis tools give real numbers", async () => {
    expect(await run("json-size-calculator", { input: S })).toMatch(/\d+ (bytes|B)/i);
    expect(await run("json-statistics", { input: S })).toMatch(/keys/i);
    expect(await run("json-key-counter", { input: LIST, limit: 100 })).toMatch(/name\D+3/);
    expect(await run("json-array-counter", { input: S })).toMatch(/accounts/);
    expect(await run("json-depth-calculator", { input: '{"a":{"b":{"c":1}}}' })).toMatch(/4|3/);
    expect(await run("json-structure-analyzer", { input: LIST })).toMatch(/price/);
  });
  it("viewers", async () => {
    expect(await run("json-viewer", { input: S, depth: 6 })).toMatch(/address/);
    expect(await run("json-tree-viewer", { input: S, depth: 6 })).toMatch(/skills/);
    const table = await run("json-table-viewer", { input: LIST, search: "Siem", sortBy: "", order: "asc", pageSize: 20, page: 1 });
    expect(table).toMatch(/Dara/);
    expect(table).not.toMatch(/Sok/);
    const svg = (await raw("json-graph-viewer", { input: S, maxNodes: 300 })) as { blob: Blob };
    expect(await svg.blob.text()).toMatch(/<svg/);
  });
  it("compare and diff agree", async () => {
    const a = '{"a":1,"b":[1,2],"c":{"d":1}}';
    const b = '{"c":{"d":2},"b":[1,2],"e":5}';
    const diff = await run("json-diff", { input: a, input2: b, arrays: "index", arrayKey: "id" });
    expect(diff).toMatch(/\+.*e/);
    expect(diff).toMatch(/-.*a/);
    expect(diff).toMatch(/~.*c\.d|c\/d|c\.d/);
    const same = await run("json-compare", { input: '{"a":1,"b":2}', input2: '{"b":2,"a":1}', arrays: "index", arrayKey: "id" });
    expect(same).toMatch(/identical|same|no difference/i);
  });
});

describe("advanced tools", () => {
  it("queries", async () => {
    expect(
      await json("jsonpath-tester", { input: LIST, query: "$[?(@.price > 10)].name", paths: false, unwrap: false, indent: "2" }),
    ).toEqual(["Sok", "Sophea"]);
    expect(await json("jsonpath-tester", { input: LIST, query: "$..name", paths: false, unwrap: false, indent: "2" })).toHaveLength(3);
    expect(await json("jsonpath-tester", { input: LIST, query: "$[0:2].id", paths: false, unwrap: false, indent: "2" })).toEqual([1, 2]);
    expect(
      await json("json-query-editor", { input: LIST, language: "jmespath", query: "[?price > `10`].name", unwrap: false, indent: "2" }),
    ).toEqual(["Sok", "Sophea"]);
    expect(await run("json-pointer-tester", { input: S, pointer: "/accounts/1/currency", listAll: false, indent: "2" })).toContain("KHR");
    expect(await run("json-expression-evaluator", { input: S, expression: "sum(accounts.amount) > 1000", indent: "2" })).toContain("true");
  });
  it("patches", async () => {
    const out = await json("json-merge-patch", { input: '{"a":1,"b":2}', patch: '{"b":null,"c":3}', mode: "apply", indent: "2" });
    expect(out).toEqual({ a: 1, c: 3 });
    const created = await json("json-merge-patch", { input: '{"a":1,"b":2}', patch: '{"a":1,"c":3}', mode: "create", indent: "2" });
    expect(created).toEqual({ b: null, c: 3 });
    await expect(
      raw("json-patch-apply", { input: '{"a":1}', patch: '[{"op":"test","path":"/a","value":2}]', indent: "2" }),
    ).rejects.toThrow();
    expect(
      await json("json-patch-apply", {
        input: '{"a":[1]}',
        patch: '[{"op":"add","path":"/a/-","value":2},{"op":"move","from":"/a/0","path":"/b"},{"op":"copy","from":"/b","path":"/c"}]',
        indent: "2",
      }),
    ).toEqual({ a: [2], b: 1, c: 1 });
  });
  it("generators are repeatable and shaped", async () => {
    const rows = await json("json-data-generator", {
      fields: "id:id\nname:name\nemail:email\nok:boolean\nd:datetime\nu:uuid",
      count: 5,
      seed: 3,
      indent: "2",
    });
    expect(rows).toHaveLength(5);
    expect(rows[0].email).toMatch(/@/);
    expect(rows[0].u).toMatch(/^[0-9a-f-]{36}$/);
    const rr = await json("json-random-data-generator", { input: LIST, count: 4, seed: 2, indent: "2" });
    expect(rr).toHaveLength(4);
    expect(Object.keys(rr[0])).toEqual(Object.keys(JSON.parse(LIST)[0]));
  });
  it("privacy tools", async () => {
    const red = await json("json-redactor", {
      input: '{"user":"a","password":"p","p":{"ssn":"1"}}',
      fields: "password, p.ssn",
      action: "replace",
      indent: "2",
    });
    expect(red.password).toBe("[REDACTED]");
    expect(red.p.ssn).toBe("[REDACTED]");
    expect(await json("json-redactor", { input: '{"a":1,"password":"p"}', fields: "password", action: "remove", indent: "2" })).toEqual({
      a: 1,
    });
    const masked = await run("json-mask-sensitive-data", {
      input: '{"email":"sok@example.com","apiKey":"sk_live_abcdefgh","n":"x"}',
      style: "partial",
      fields: "",
      patterns: true,
      indent: "2",
    });
    expect(masked).not.toContain("sk_live_abcdefgh");
    expect(masked).not.toContain("sok@example.com");
  });
  it("canonicalizer is order independent", async () => {
    const a = await run("json-canonicalizer", { input: '{"b":1,"a":{"d":1,"c":[1,2]}}' });
    const b = await run("json-canonicalizer", { input: '{"a":{"c":[1,2],"d":1},"b":1}' });
    expect(a).toBe(b);
    expect(a).toBe('{"a":{"c":[1,2],"d":1},"b":1}');
  });
  it("array tools", async () => {
    const page = await json("json-array-pagination", { input: LIST, page: 2, pageSize: 2, meta: true, indent: "2" });
    expect(JSON.stringify(page)).toContain("Sophea");
    expect(await json("json-array-group-by", { input: LIST, key: "category", output: "counts", indent: "2" })).toEqual({ book: 2, pen: 1 });
    expect(
      (await json("json-array-filter", { input: LIST, condition: 'price > 10 && category == "book"', indent: "2" })).map(
        (x: { id: number }) => x.id,
      ),
    ).toEqual([1, 3]);
    const agg = await run("json-array-aggregator", {
      input: LIST,
      field: "price",
      groupBy: "",
      operations: "count,sum,avg,min,max",
      indent: "2",
    });
    expect(agg).toMatch(/49\.5/);
    expect(agg).toMatch(/16\.5/);
  });
});

describe("bad input gives a clear message, never a crash", () => {
  it("every tool that reads JSON refuses broken input politely", async () => {
    const engines = await loadCategoryEngines("json-tools");
    const skip = new Set([
      "json-validator",
      "json-repair",
      "tsv-to-json",
      "url-parameters-to-json",
      "json-escape",
      "json-unescape",
      "json-parse",
      "json-schema-validator",
      "xml-to-json",
      "html-table-to-json",
      "markdown-table-to-json",
      "tsv-to-json",
      "jsonl-to-json",
      "base64-to-json",
      "bson-to-json",
      "messagepack-to-json",
      "excel-to-json",
      "toml-to-json",
      "json5-to-json",
      "properties-to-json",
      "env-to-json",
      "url-parameters-to-json",
      "text-to-json",
      "sql-results-to-json",
      "json-data-generator",
      "json-schema-to-json",
      "json-schema-faker",
      "json-schema-editor",
      "json-schema-viewer",
      "json-schema-compare",
      "json-schema-to-typescript",
    ]);
    const failures: string[] = [];
    for (const slug of Object.keys(engines).filter((s) => !skip.has(s))) {
      try {
        await engines[slug]({
          text: "{broken",
          options: { input: "{broken", input2: "{broken", schema: "{broken", patch: "{broken" },
          files: [],
        });
        failures.push(`${slug}: accepted broken JSON`);
      } catch (e) {
        if (!(e instanceof ClientToolError)) failures.push(`${slug}: ${(e as Error).constructor.name} ${(e as Error).message}`);
      }
    }
    expect(failures).toEqual([]);
  }, 60000);
});
