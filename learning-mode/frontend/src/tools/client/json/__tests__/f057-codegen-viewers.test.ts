/* F057: JSON code generators (compiled/executed with clang, javac, perl, python3, node where installed) and the viewer / extractor tools. */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";

const INPUT = {
  id: 7,
  name: 'Ann "Lee"',
  email: "a@b.co",
  price: 12.5,
  active: true,
  tags: ["x", "y"],
  address: { city: "PP", zip: "12000" },
  items: [{ sku: "A1", qty: 2 }],
  note: null,
};
const gen = async (slug: string, options: Record<string, unknown> = {}, input: unknown = INPUT): Promise<string> => {
  const E = await loadCategoryEngines("json-tools");
  const text = typeof input === "string" ? input : JSON.stringify(input);
  const r: any = await E[slug]({ options: { input: text, ...options }, text, files: [] } as never);
  return r.text;
};
const tmp = () => mkdtempSync(path.join(tmpdir(), "f057-"));
const has = (cmd: string) => spawnSync("which", [cmd]).status === 0;

describe("F057 JSON code generators", () => {
  it("json-to-perl: perl runs it and JSON::PP re-encodes exactly the input", async () => {
    const code = await gen("json-to-perl");
    const dir = tmp();
    try {
      writeFileSync(path.join(dir, "a.pl"), code + "\nuse JSON::PP; print JSON::PP->new->canonical->encode($data);\n");
      const out = JSON.parse(execFileSync("perl", [path.join(dir, "a.pl")], { encoding: "utf8" }));
      expect(out).toEqual({ ...INPUT, active: 1 }); // Perl has no boolean: documented 1
      // strings with quotes and unicode survive
      const u = { s: 'it\'s \\ "q" ខ្មែរ $x @y\n' };
      writeFileSync(
        path.join(dir, "b.pl"),
        (await gen("json-to-perl", {}, u)) + '\nuse JSON::PP; binmode STDOUT,":utf8"; print JSON::PP->new->canonical->encode($data);\n',
      );
      expect(JSON.parse(execFileSync("perl", [path.join(dir, "b.pl")], { encoding: "utf8" }))).toEqual(u);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("json-to-objective-c: clang accepts the header (forward-declares the classes)", async () => {
    const code = await gen("json-to-objective-c");
    const dir = tmp();
    try {
      writeFileSync(path.join(dir, "m.m"), "#import <Foundation/Foundation.h>\n" + code + "\n@implementation Root @end\n");
      const r = spawnSync("clang", ["-fsyntax-only", "-fobjc-arc", path.join(dir, "m.m")], { encoding: "utf8" });
      expect(r.stderr).toBe("");
      expect(r.status).toBe(0);
      expect(code).toMatch(/NSNumber \*id_|NSNumber \*id\b/); // reserved word id is renamed
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  const stubs: Record<string, string> = {
    "com/fasterxml/jackson/annotation/JsonProperty.java":
      "package com.fasterxml.jackson.annotation; import java.lang.annotation.*; @Retention(RetentionPolicy.RUNTIME) public @interface JsonProperty { String value(); }",
    "jakarta/persistence/Entity.java": "package jakarta.persistence; public @interface Entity {}",
    "jakarta/persistence/Table.java": "package jakarta.persistence; public @interface Table { String name(); }",
    "jakarta/persistence/Column.java": "package jakarta.persistence; public @interface Column { String name(); }",
    "jakarta/persistence/Id.java": "package jakarta.persistence; public @interface Id {}",
    "jakarta/persistence/Embedded.java": "package jakarta.persistence; public @interface Embedded {}",
  };
  const javac = (file: string, code: string) => {
    const dir = tmp();
    try {
      for (const [n, c] of Object.entries(stubs)) {
        mkdirSync(path.dirname(path.join(dir, n)), { recursive: true });
        writeFileSync(path.join(dir, n), c);
      }
      writeFileSync(path.join(dir, file), code);
      return spawnSync("javac", ["-d", path.join(dir, "out"), ...Object.keys(stubs).map((n) => path.join(dir, n)), path.join(dir, file)], {
        encoding: "utf8",
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  it.skipIf(!has("javac"))("json-to-spring-boot-dto / json-to-jpa-entity: javac compiles the output against stub annotations", async () => {
    const dto = await gen("json-to-spring-boot-dto");
    let r = javac("RootDto.java", dto);
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    expect(dto).toContain('@JsonProperty("email") String email');
    const ent = await gen("json-to-jpa-entity", { primaryKey: "id" });
    r = javac("Root.java", ent);
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    expect(ent).toMatch(/@Id\s+@Column\(name = "id"\)\s+private Long id;/);
    expect(ent).toContain('@Table(name = "root")');
    // unknown primary key is refused
    await expect(gen("json-to-jpa-entity", { primaryKey: "nope" })).rejects.toBeTruthy();
    // invalid / empty JSON refused
    await expect(gen("json-to-spring-boot-dto", {}, "{bad")).rejects.toBeTruthy();
    await expect(gen("json-to-jpa-entity", {}, "")).rejects.toBeTruthy();
  });

  it("json-to-python-pydantic: valid Python whose class fields and annotations match the JSON types (python ast)", async () => {
    const code = await gen("json-to-python-pydantic");
    const script = `import ast,json,sys\nt=ast.parse(${JSON.stringify(code)})\nout={}\nfor n in t.body:\n  if isinstance(n,ast.ClassDef):\n    out[n.name]={b.target.id:ast.unparse(b.annotation) for b in n.body if isinstance(b,ast.AnnAssign)}\nprint(json.dumps(out))`;
    const out = JSON.parse(execFileSync("python3", ["-I", "-c", script], { encoding: "utf8" }));
    expect(out.Root).toEqual({
      id: "int",
      name: "str",
      email: "str",
      price: "float",
      active: "bool",
      tags: "List[str]",
      address: "Address",
      items: "List[Item]",
      note: "Optional[Any]",
    });
    expect(out.Address).toEqual({ city: "str", zip: "str" });
    expect(out.Item).toEqual({ sku: "str", qty: "int" });
  });

  it("json-to-mongoose-schema: evaluated with a stub mongoose, the schema definition has the right types and nesting", async () => {
    const code = await gen("json-to-mongoose-schema");
    let captured: any;
    class Schema {
      static Types = { Mixed: "Mixed" };
      constructor(def: any) {
        captured = def;
      }
    }
    const mongoose = { Schema, model: (n: string) => n };
    const fn = new Function("require", "module", code);
    const mod: any = {};
    fn(() => mongoose, mod);
    expect(mod.exports).toBe("Root");
    expect(captured.id.type).toBe(Number);
    expect(captured.price.type).toBe(Number);
    expect(captured.name.type).toBe(String);
    expect(captured.active.type).toBe(Boolean);
    expect(captured.tags.type).toEqual([String]);
    expect(captured.address.city.type).toBe(String);
    expect(captured.items.type[0].qty.type).toBe(Number);
    expect(captured.note.type).toBe("Mixed");
  });

  it("json-to-yup: evaluated with a recording stub, every property gets the yup type that matches the JSON value", async () => {
    const code = await gen("json-to-yup");
    const mk = (kind: string, extra: any = {}): any =>
      new Proxy(
        { kind, ...extra },
        {
          get: (t: any, p: string) =>
            p in t
              ? t[p]
              : (...a: any[]) => {
                  if (p === "of") return mk(kind, { ...t, of: a[0] });
                  if (p === "integer") return mk(kind, { ...t, int: true });
                  return mk(kind, { ...t, [p]: true });
                },
        },
      );
    const yup = {
      object: (s: any) => mk("object", { shape: s }),
      string: () => mk("string"),
      number: () => mk("number"),
      boolean: () => mk("boolean"),
      array: () => mk("array"),
      mixed: () => mk("mixed"),
    };
    const js = code.replace(/import \* as yup from "yup";/, "").replace(/const rootSchema =/, "return");
    const schema: any = new Function("yup", js)(yup);
    const s = schema.shape;
    expect([
      s.id.kind,
      s.id.int === true,
      s.price.kind,
      s.price.int === true,
      s.name.kind,
      s.active.kind,
      s.tags.kind,
      s.tags.of.kind,
      s.address.shape.city.kind,
      s.items.of.shape.qty.int === true,
      s.note.kind,
    ]).toEqual(["number", true, "number", false, "string", "boolean", "array", "string", "string", true, "mixed"]);
    expect(s.id.required === true).toBe(true);
  });

  it("json-to-kotlin / scala / rust / php / lua / r / visual-basic / prisma: field names and mapped types match the JSON (text oracle; no compiler installed)", async () => {
    const kt = await gen("json-to-kotlin");
    expect(kt).toContain('@SerializedName("price") val price: Double');
    expect(kt).toContain("val qty: Long");
    expect(kt).toContain("val tags: List<String>");
    const sc = await gen("json-to-scala");
    expect(sc).toContain("price: Double");
    expect(sc).toContain("tags: List[String]");
    expect(sc).toContain("items: List[Item]");
    const rs = await gen("json-to-rust");
    expect(rs).toContain("pub price: f64");
    expect(rs).toContain("pub tags: Vec<String>");
    expect(rs).toContain("pub active: bool");
    expect(rs).toContain("pub struct Item");
    const php = await gen("json-to-php");
    expect(php).toContain("public float $price;");
    expect(php).toContain("public bool $active;");
    expect(php).toContain("public Address $address;");
    const lua = await gen("json-to-lua", {}, { s: 'a"b\\c\nd', n: [1, 2], o: { k: false } });
    expect(lua).toContain('["n"] = {');
    expect(lua).toContain('["k"] = false');
    expect(lua).toContain('"a\\"b\\\\c\\nd"');
    const r = await gen("json-to-r", {}, { s: 'a"b', v: [1, 2], b: false });
    expect(r).toContain("`b` = FALSE");
    expect(r).toContain('"a\\"b"');
    const vb = await gen("json-to-visual-basic");
    expect(vb).toContain("Public Property Price As Double");
    expect(vb).toContain("Public Property Tags As List(Of String)");
    const pr = await gen("json-to-prisma-schema");
    expect(pr).toContain("price Float");
    expect(pr).toContain("active Boolean");
    expect(pr).toContain("tags Json");
    // empty and invalid input are refused by every generator
    for (const slug of [
      "json-to-kotlin",
      "json-to-scala",
      "json-to-rust",
      "json-to-php",
      "json-to-lua",
      "json-to-r",
      "json-to-visual-basic",
      "json-to-prisma-schema",
      "json-to-perl",
      "json-to-yup",
      "json-to-mongoose-schema",
      "json-to-python-pydantic",
      "json-to-objective-c",
    ]) {
      await expect(gen(slug, {}, "")).rejects.toBeTruthy();
      await expect(gen(slug, {}, "{oops")).rejects.toBeTruthy();
    }
  });
});

describe("F057 JSON viewers and extractor", () => {
  const rebuild = (text: string): unknown => {
    const lines = text.split("\n").filter(Boolean);
    type N = { label: string; kind: string; leaf?: string; kids: N[]; depth: number };
    const nodes: N[] = lines.map((l) => {
      const m = l.match(/^((?:│  |   )*)(?:[├└]─ )?(.*)$/)!;
      const depth = l.startsWith("$:") ? 0 : (l.length - l.replace(/^(?:│  |   )*[├└]─ /, "").length) / 3;
      const body = m[2];
      const mm = body.match(/^(.*?): (object \{\d+\}|array \[\d+\]|(?:string|number|boolean|null)  .*)$/)!;
      return { label: mm[1], kind: mm[2], kids: [], depth } as N;
    });
    const stack: N[] = [];
    for (const n of nodes) {
      while (stack.length && stack[stack.length - 1].depth >= n.depth) stack.pop();
      if (stack.length) stack[stack.length - 1].kids.push(n);
      stack.push(n);
    }
    const val = (n: N): unknown =>
      n.kind.startsWith("object")
        ? Object.fromEntries(n.kids.map((k) => [k.label, val(k)]))
        : n.kind.startsWith("array")
          ? n.kids.map(val)
          : JSON.parse(n.kind.replace(/^\w+  /, ""));
    return val(nodes[0]);
  };
  for (const slug of ["json-viewer", "json-tree-viewer"]) {
    it(`${slug}: the rendered tree rebuilds exactly the input; depth limit hides deeper levels; empty containers and invalid JSON handled`, async () => {
      expect(rebuild(await gen(slug))).toEqual(INPUT);
      const odd = { "a b": [], e: {}, n: [[1, [2]], { z: "q" }], u: "ខ្មែរ ✓", neg: -0.5 };
      expect(rebuild(await gen(slug, {}, odd))).toEqual(odd);
      const deep = await gen(slug, { depth: 1 }, { a: { b: { c: 1 } } });
      expect(deep).toContain("deeper levels hidden");
      expect(deep).not.toContain("c: number");
      expect(await gen(slug, {}, "42")).toContain("$: number  42");
      await expect(gen(slug, {}, "")).rejects.toBeTruthy();
      await expect(gen(slug, {}, "{a:1}")).rejects.toBeTruthy();
    });
  }
  it("json-value-extractor: leaf values and values for a key match an independent python3 walk", async () => {
    const py = (key: string, doc: unknown) =>
      JSON.parse(
        execFileSync(
          "python3",
          [
            "-I",
            "-c",
            `import json,sys
d=json.loads(sys.argv[1]);k=sys.argv[2];o=[]
def w(x):
  if isinstance(x,dict):
    if k and k in x:o.append(x[k])
    for v in x.values():w(v)
  elif isinstance(x,list):
    for v in x:w(v)
  elif not k:o.append(x)
w(d);print(json.dumps(o))`,
            JSON.stringify(doc),
            key,
          ],
          { encoding: "utf8" },
        ),
      );
    const doc = { a: { id: 1, c: [{ id: 2, v: "x" }, { id: { id: 3 } }] }, id: null, e: [], f: {} };
    expect(JSON.parse(await gen("json-value-extractor", {}, doc))).toEqual(py("", doc));
    expect(JSON.parse(await gen("json-value-extractor", { key: "id" }, doc))).toEqual(py("id", doc));
    expect(JSON.parse(await gen("json-value-extractor", { key: "missing" }, doc))).toEqual([]);
    expect(JSON.parse(await gen("json-value-extractor", {}, INPUT))).toEqual(py("", INPUT));
    await expect(gen("json-value-extractor", {}, "")).rejects.toBeTruthy();
    await expect(gen("json-value-extractor", {}, "[1,")).rejects.toBeTruthy();
  });
});
