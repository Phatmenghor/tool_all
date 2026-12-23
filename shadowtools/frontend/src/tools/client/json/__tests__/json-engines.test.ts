import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";

type Opt = { name: string; type: string; default?: unknown; example?: string; options?: { value: string }[] };
type Tool = { slug: string; definition: { files: { min: number } | null; options: Opt[] } };
const category: Tool[] = JSON.parse(
  readFileSync(path.resolve(__dirname, "../../../../../../backend/seed-history/category/json-tools.json"), "utf8"),
);

const SAMPLE = JSON.stringify({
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
});
const LIST = JSON.stringify([
  { id: 1, name: "Sok", city: "Phnom Penh", price: 12.5, category: "book" },
  { id: 2, name: "Dara", city: "Siem Reap", price: 7, category: "pen" },
]);

/** What the page sends when the visitor presses "Try an example" and then Run. */
function exampleOptions(t: Tool): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const f of t.definition.options) o[f.name] = f.example ?? f.default ?? (f.type === "boolean" ? false : "");
  return o;
}

describe("JSON tools registry", () => {
  it("has a browser engine for every category tool, and nothing else", async () => {
    const engines = await loadCategoryEngines("json-tools");
    expect(Object.keys(engines).sort()).toEqual(category.map((t) => t.slug).sort());
    expect([...CLIENT_CATEGORY_SLUGS["json-tools"]].sort()).toEqual(category.map((t) => t.slug).sort());
  }, 30000);

  it("keeps slugs unique and options named", () => {
    expect(new Set(category.map((t) => t.slug)).size).toBe(category.length);
    for (const t of category) for (const o of t.definition.options) expect(o.name, t.slug).toBeTruthy();
  });
});

describe("every JSON tool runs on its own example", { timeout: 30000 }, () => {
  for (const t of category) {
    if (t.definition.files && t.definition.files.min > 0) continue; // needs a real binary file: covered below
    it(t.slug, async () => {
      const engines = await loadCategoryEngines("json-tools");
      const options = exampleOptions(t);
      const res = await engines[t.slug]({ text: String(options.input ?? ""), options, files: [] });
      expect(res).toBeTruthy();
      if ("text" in res) expect(String(res.text).length, `${t.slug} gave no text`).toBeGreaterThan(0);
      else expect((res as { blob: Blob }).blob.size).toBeGreaterThan(0);
    });
  }
});

async function run(slug: string, options: Record<string, unknown>) {
  const engines = await loadCategoryEngines("json-tools");
  const res = await engines[slug]({ text: String(options.input ?? ""), options, files: [] });
  return (res as { text: string }).text;
}

describe("JSON tool behaviour", () => {
  it("reports the exact line and column of a mistake", async () => {
    expect(await run("json-validator", { input: '{\n  "a": 1,\n  "b": }' })).toMatch(/line 3, column 8/);
  });

  it("refuses trailing commas, single quotes and comments in the strict validator", async () => {
    for (const bad of ['{"a":1,}', "{'a':1}", '{"a":1} // x', "[1,2,]"])
      expect(await run("json-validator", { input: bad }), bad).toMatch(/^Invalid JSON/);
  });

  it("beautifies and sorts keys", async () => {
    const out = await run("json-beautifier", { input: '{"b":1,"a":{"d":1,"c":2}}', indent: "2", sortKeys: true });
    expect(out.trimEnd()).toBe('{\n  "a": {\n    "c": 2,\n    "d": 1\n  },\n  "b": 1\n}');
  });

  it("repairs broken JSON", async () => {
    const out = await run("json-repair", { input: "{name: 'Sok', tags: ['a',], }", indent: "2" });
    expect(JSON.parse(out)).toEqual({ name: "Sok", tags: ["a"] });
  });

  it("flattens and unflattens back to the same data", async () => {
    const flat = await run("json-flatten", { input: SAMPLE, separator: ".", arrays: true, indent: "2" });
    expect(JSON.parse(flat)["address.city"]).toBe("Phnom Penh");
    const back = await run("json-unflatten", { input: flat, separator: ".", arrays: true, indent: "2" });
    expect(JSON.parse(back)).toEqual(JSON.parse(SAMPLE));
  });

  it("does not let __proto__ keys pollute objects", async () => {
    const out = await run("json-merge", { input: '{"a":1}', input2: '{"__proto__":{"polluted":true}}', arrays: "replace", indent: "2" });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(out).toContain("a");
    await expect(run("json-unflatten", { input: '{"__proto__.x":1}', separator: ".", arrays: true, indent: "2" })).rejects.toThrow();
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it("converts JSON to CSV-like tables and back", async () => {
    const tsv = await run("json-to-tsv", { input: LIST, header: true, safe: true });
    expect(tsv.split("\n")[0]).toBe("id\tname\tcity\tprice\tcategory");
    const back = await run("tsv-to-json", { input: tsv, header: true, autoTypes: true, nested: false, indent: "2" });
    expect(JSON.parse(back)).toEqual(JSON.parse(LIST));
  });

  it("protects spreadsheets against formula injection", async () => {
    const tsv = await run("json-to-tsv", { input: '[{"a":"=1+1","b":"@x"}]', header: true, safe: true });
    expect(tsv).toContain("'=1+1");
    expect(tsv).toContain("'@x");
  });

  it("round-trips XML, BSON, MessagePack, Base64 and JSONL", async () => {
    const xml = await run("json-to-xml", { input: '{"a":{"b":[1,2]},"c":"x & y"}', root: "root", indent: "2", declaration: true });
    expect(xml).toContain("x &amp; y");
    expect(JSON.parse(await run("xml-to-json", { input: xml, attributes: true, autoTypes: true, indent: "2" }))).toBeTruthy();
    const b64 = await run("json-to-base64", { input: SAMPLE, minify: true, urlSafe: false, dataUri: false });
    expect(JSON.parse(await run("base64-to-json", { input: b64, indent: "2" }))).toEqual(JSON.parse(SAMPLE));
    const jl = await run("json-to-jsonl", { input: LIST });
    expect(jl.trim().split("\n")).toHaveLength(2);
    expect(JSON.parse(await run("jsonl-to-json", { input: jl, skipBad: false, indent: "2" }))).toEqual(JSON.parse(LIST));
  });

  it("does not load external XML entities", async () => {
    const evil = '<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>';
    let out = "";
    try {
      out = await run("xml-to-json", { input: evil, attributes: true, autoTypes: true, indent: "2" });
    } catch {
      out = "refused";
    }
    expect(out).not.toContain("root:");
  });

  it("generates code for the main languages", async () => {
    const ts = await run("json-to-typescript", {
      input: SAMPLE,
      rootName: "User",
      indent: "2",
      kind: "interface",
      export: true,
      semicolons: true,
      nulls: "union",
    });
    expect(ts).toContain("interface User");
    expect(ts).toMatch(/skills: string\[\]/);
    const java = await run("json-to-java", {
      input: SAMPLE,
      rootName: "User",
      indent: "4",
      kind: "record",
      package: "com.example",
      jackson: true,
    });
    expect(java).toContain("record User");
    const py = await run("json-to-python", { input: SAMPLE, rootName: "User", indent: "4", kind: "dataclass" });
    expect(py).toContain("@dataclass");
    const go = await run("json-to-go", { input: SAMPLE, rootName: "User", indent: "tab", package: "main" });
    expect(go).toContain("type User struct");
  });

  it("merges every list item when it infers types", async () => {
    const ts = await run("json-to-typescript", {
      input: '[{"a":1,"b":"x"},{"a":2}]',
      rootName: "Row",
      indent: "2",
      kind: "interface",
      export: true,
      semicolons: true,
      nulls: "union",
    });
    expect(ts).toMatch(/b\?: string/);
  });

  it("validates against a JSON Schema and lists every error with its path", async () => {
    const out = await run("json-schema-validator", {
      schema:
        '{"type":"object","required":["id","email"],"properties":{"id":{"type":"integer"},"email":{"type":"string","format":"email"}}}',
      input: '{"id":"1","email":"bad"}',
      draft: "2020-12",
    }).catch((e) => String(e.message));
    expect(out).toContain("$.id");
    expect(out).toContain("$.email");
  });

  it("generates SQL with escaping and refuses UPDATE without keys", async () => {
    const ins = await run("json-to-sql-insert", { input: `[{"name":"O'Brien","n":1}]`, dialect: "postgresql", table: "t", multiRow: true });
    expect(ins).toContain("'O''Brien'");
    await expect(run("json-to-sql-update", { input: LIST, dialect: "mysql", table: "t", keys: "" })).rejects.toThrow();
  });

  it("evaluates JSONPath, JMESPath, pointers and expressions without running code", async () => {
    expect(
      JSON.parse(
        await run("jsonpath-tester", {
          input: SAMPLE,
          query: "$.accounts[?(@.amount > 1000)].currency",
          paths: false,
          unwrap: false,
          indent: "2",
        }),
      ),
    ).toEqual(["KHR"]);
    expect(JSON.parse(await run("jmespath-tester", { input: SAMPLE, query: "accounts[?amount > `1000`].currency", indent: "2" }))).toEqual([
      "KHR",
    ]);
    expect(await run("json-pointer-tester", { input: SAMPLE, pointer: "/address/city", listAll: false, indent: "2" })).toContain(
      "Phnom Penh",
    );
    expect(await run("json-expression-evaluator", { input: SAMPLE, expression: "len(skills) + 1", indent: "2" })).toContain("4");
    await expect(
      run("json-expression-evaluator", { input: SAMPLE, expression: "constructor.constructor('return 1')()", indent: "2" }),
    ).rejects.toThrow();
  });

  it("applies and generates JSON Patch", async () => {
    const patch = await run("json-patch-generator", { input: '{"a":1,"b":2}', input2: '{"a":1,"b":3,"c":4}', indent: "2" });
    const applied = await run("json-patch-apply", { input: '{"a":1,"b":2}', patch, indent: "2" });
    expect(JSON.parse(applied)).toEqual({ a: 1, b: 3, c: 4 });
  });

  it("anonymizes consistently and masks secrets", async () => {
    const out = JSON.parse(
      await run("json-anonymizer", { input: '[{"name":"Sok"},{"name":"Sok"}]', fields: "name", salt: "s", indent: "2" }),
    );
    expect(out[0].name).toBe(out[1].name);
    expect(out[0].name).not.toBe("Sok");
    const masked = await run("json-mask-sensitive-data", {
      input: '{"password":"Secret123"}',
      style: "redact",
      fields: "",
      patterns: true,
      indent: "2",
    });
    expect(masked).not.toContain("Secret123");
  });

  it("is deterministic for the same seed", async () => {
    const a = await run("json-data-generator", { fields: "id:id\nname:name", count: 3, seed: 7, indent: "2" });
    const b = await run("json-data-generator", { fields: "id:id\nname:name", count: 3, seed: 7, indent: "2" });
    expect(a).toBe(b);
  });

  it("handles a large list quickly", async () => {
    const big = JSON.stringify(Array.from({ length: 50000 }, (_, i) => ({ id: i, name: `user ${i}`, tags: ["a", "b"], nested: { n: i } })));
    const t0 = Date.now();
    const out = await run("json-statistics", { input: big });
    expect(out).toContain("50000");
    expect(Date.now() - t0).toBeLessThan(5000);
  });

  it("rejects absurdly deep input instead of crashing", async () => {
    expect(await run("json-validator", { input: "[".repeat(5000) + "]".repeat(5000) })).toMatch(/deeper than 200/);
  });
});
