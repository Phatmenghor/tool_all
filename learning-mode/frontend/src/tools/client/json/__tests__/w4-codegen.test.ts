/* Code and schema generators: the output is compiled or executed by the target language's own toolchain. */
import { describe, expect } from "vitest";
import ts from "typescript";
import Ajv2020 from "ajv/dist/2020";
import { buildSchema } from "graphql";
import protobuf from "protobufjs";
import * as zod from "zod";
import { kat, run, sh } from "../../dev/__tests__/w4-harness";

const C = "json-tools" as const;
const O = (slug: string, value: unknown, extra: Record<string, unknown> = {}) =>
  run(C, slug, { input: JSON.stringify(value), rootName: "Root", ...extra });

const DOC = {
  id: 7,
  name: "A",
  active: true,
  score: 1.5,
  tags: ["x"],
  address: { city: "PP", zip: 12000 },
  items: [
    { sku: "a", qty: 1 },
    { sku: "b", qty: 2 },
  ],
  nothing: null,
};

/** Type errors of `code` when compiled by the real TypeScript compiler. */
function tsErrors(code: string): string[] {
  const host = ts.createCompilerHost({});
  const orig = host.getSourceFile.bind(host);
  host.getSourceFile = (f, v, ...r) => (f === "/v.ts" ? ts.createSourceFile(f, code, v, true) : orig(f, v, ...r));
  host.fileExists = (f) => f === "/v.ts" || ts.sys.fileExists(f);
  const p = ts.createProgram(
    ["/v.ts"],
    { noEmit: true, strict: true, types: [], skipLibCheck: true, target: ts.ScriptTarget.ES2022 },
    host,
  );
  return ts.getPreEmitDiagnostics(p).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
}
const assign = (decl: string, type: string) => {
  expect(tsErrors(`${decl}\nexport const ok: ${type} = ${JSON.stringify(DOC)};`)).toEqual([]);
  expect(tsErrors(`${decl}\nexport const bad: ${type} = ${JSON.stringify({ ...DOC, id: "7" })};`).length).toBeGreaterThan(0);
  expect(tsErrors(`${decl}\nexport const bad2: ${type} = ${JSON.stringify({ ...DOC, address: { city: "PP" } })};`).length).toBeGreaterThan(
    0,
  );
};

describe("generated types compile", () => {
  for (const slug of ["json-to-typescript", "json-schema-to-typescript", "json-to-react-props", "json-to-angular-interface"])
    kat(C, slug, "TypeScript compiler", async () => {
      const input = slug === "json-schema-to-typescript" ? JSON.parse(await O("json-to-json-schema", DOC, { requireAll: true })) : DOC;
      const code: string = await O(slug, input);
      if (slug === "json-to-react-props") {
        const name = /(?:interface|type) (\w+)/.exec(code)![1];
        const types = code.slice(0, code.search(/\n(export )?(default )?(function|const) /)).replace(/^import .*$/gm, "");
        const prop = new RegExp(`(?:interface|type) (\\w+Props)`).exec(types)?.[1];
        expect(tsErrors(types), types).toEqual([]);
        expect(prop ?? name).toBeTruthy();
        const root = /(?:interface|type) (Root)\b/.exec(types)?.[1];
        if (root) assign(types, root);
        else expect(tsErrors(`${types}\nexport const ok: ${name} = ${JSON.stringify(DOC)};`)).toEqual([]);
      } else assign(code, /(?:interface|type) (Root)\b/.exec(code)?.[1] ?? /(?:interface|type) (\w+)/.exec(code)![1]);
    });
  kat(C, "json-to-zod", "zod parse of the sample", async () => {
    const code: string = await O("json-to-zod", DOC, { constName: "schema" });
    const js = ts.transpileModule(code.replace(/^import .*$/gm, "").replace(/^export /gm, ""), {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const name = /const (\w+) = z\./g.exec(code)?.[1];
    expect(name).toBeTruthy();
    const all = [...code.matchAll(/const (\w+) = z\./g)].map((m) => m[1]);
    const schema = new Function("z", `${js}\nreturn ${all[all.length - 1]};`)(zod.z ?? zod);
    expect(schema.parse(DOC)).toEqual(DOC);
    expect(schema.safeParse({ ...DOC, id: "7" }).success).toBe(false);
    expect(schema.safeParse({ ...DOC, items: [{ sku: "a" }] }).success).toBe(false);
  });
  kat(C, "json-to-javascript", "node evaluation", async () => {
    const code: string = await O("json-to-javascript", DOC);
    const name = /(?:const|let|var) (\w+)/.exec(code)![1];
    expect(new Function(`${code.replace(/^export /gm, "").replace(/^module\.exports.*$/gm, "")}\nreturn ${name};`)()).toEqual(DOC);
  });
  for (const slug of ["json-to-java", "json-to-java-record"])
    kat(
      C,
      slug,
      "javac compile",
      async () => {
        const code: string = await O(slug, DOC, { kind: slug === "json-to-java-record" ? "record" : "class", jackson: false, package: "" });
        const file = /public (?:final )?(?:class|record) (\w+)/.exec(code)![1];
        sh({ [`${file}.java`]: code }, "javac", ["-d", "o", `${file}.java`]);
        expect(code.match(/^public /gm)).toHaveLength(1);
        expect(code).toMatch(/\bid\b/);
        expect(code).toMatch(/String name\b/);
        expect(code).toMatch(/(double|Double) score\b/);
      },
      150000,
    );
  for (const slug of ["json-to-python", "json-to-python-dataclass"])
    kat(C, slug, "python3 executes the dataclass", async () => {
      const code: string = await O(slug, DOC, { kind: "dataclass" });
      const root = [...code.matchAll(/^class (\w+)/gm)].map((m) => m[1]).find((n) => n === "Root")!;
      const main = `\nimport dataclasses as d\nprint(",".join(sorted(f.name for f in d.fields(${root}))))\n`;
      const out = sh({ "m.py": code + main }, "python3", ["m.py"])
        .trim()
        .split("\n")
        .pop();
      expect(out).toBe(Object.keys(DOC).sort().join(","));
    });
  kat(C, "json-to-ruby", "ruby builds the object", async () => {
    const code: string = await O("json-to-ruby", DOC);
    const got = sh(
      {
        "m.rb": `${code}\nrequire 'json'\nv = Root.new(id: 1, name: 'n', active: true, score: 2.0, tags: [], address: nil, items: [], nothing: nil)\nputs v.id\n`,
      },
      "ruby",
      ["m.rb"],
    );
    expect(got.trim().split("\n").pop()).toBe("1");
  });
  kat(
    C,
    "json-to-swift",
    "swiftc + JSONDecoder round trip",
    async () => {
      const { nothing: _n, ...SW } = DOC; // a null field becomes a documented AnyCodable placeholder
      const code: string = await O("json-to-swift", SW);
      const main = `\nlet data = #"${JSON.stringify(DOC)}"#.data(using: .utf8)!\nlet v = try! JSONDecoder().decode(Root.self, from: data)\nprint(v.id, v.address.zip, v.items[1].qty, v.score)\n`;
      const out = sh({ "main.swift": `${code}\n${main}` }, "sh", ["-c", "swiftc -o m main.swift && ./m"]);
      expect(out.trim()).toBe("7 12000 2 1.5");
    },
    180000,
  );
  kat(
    C,
    "json-to-dart",
    "dart fromJson/toJson round trip",
    async () => {
      const code: string = await O("json-to-dart", DOC);
      const main = `\nvoid main() {\n  final v = Root.fromJson(jsonDecode(r'''${JSON.stringify(DOC)}''') as Map<String, dynamic>);\n  print(jsonEncode(v.toJson()));\n}\n`;
      const out = sh({ "m.dart": `import 'dart:convert';\n${code.replace(/^import 'dart:convert';$/m, "")}\n${main}` }, "dart", [
        "run",
        "m.dart",
      ]);
      expect(JSON.parse(out.trim().split("\n").pop()!)).toEqual(DOC);
    },
    180000,
  );
});

describe("generated schemas validate", () => {
  kat(C, "json-to-json-schema", "ajv accepts the sample and rejects wrong types", async () => {
    const schema = JSON.parse(await O("json-to-json-schema", DOC, { requireAll: true, additionalPropertiesFalse: true }));
    const v = new Ajv2020({ strict: false }).compile(schema);
    expect(v(DOC), JSON.stringify(v.errors)).toBe(true);
    for (const bad of [
      { ...DOC, id: "7" },
      { ...DOC, extra: 1 },
      { ...DOC, items: [{ sku: "a" }] },
      { ...DOC, score: "x" },
    ])
      expect(v(bad)).toBe(false);
  });
  kat(C, "json-schema-faker", "ajv validates the fake document", async () => {
    const schema = {
      type: "object",
      required: ["a", "b", "c", "d", "e", "f"],
      additionalProperties: false,
      properties: {
        e: { type: "integer", maximum: -3 },
        f: { type: "number", exclusiveMinimum: 2, maximum: 2.4 },
        a: { type: "integer", minimum: 5, maximum: 6 },
        b: { type: "string", minLength: 3, maxLength: 4 },
        c: { enum: ["x"] },
        d: { type: "array", minItems: 2, items: { type: "boolean" } },
      },
    };
    const out = JSON.parse(await O("json-schema-faker", schema));
    const v = new Ajv2020({ strict: false }).compile(schema);
    expect(v(out), JSON.stringify([out, v.errors])).toBe(true);
  });
  kat(C, "json-schema-to-json", "ajv validates the sample document", async () => {
    const schema = {
      type: "object",
      required: ["n", "s", "l"],
      properties: {
        n: { type: "number" },
        s: { type: "string", default: "d" },
        l: { type: "array", items: { type: "object", required: ["k"], properties: { k: { const: 3 } } } },
      },
    };
    const out = JSON.parse(await O("json-schema-to-json", schema));
    const v = new Ajv2020({ strict: false }).compile(schema);
    expect(v(out), JSON.stringify([out, v.errors])).toBe(true);
  });
  kat(C, "json-to-graphql", "graphql buildSchema", async () => {
    const code: string = await O("json-to-graphql", DOC);
    const schema = buildSchema(`${code}\ntype Query { r: Root }`);
    const root = schema.getType("Root") as unknown as { getFields(): Record<string, { type: unknown }> };
    expect(String(root.getFields().name.type)).toMatch(/^String!?$/);
    expect(String(root.getFields().score.type)).toMatch(/^Float!?$/);
    expect(String(root.getFields().id.type)).toMatch(/^(Int|ID)!?$/);
  });
  kat(C, "json-to-protobuf", "protobufjs parse and encode", async () => {
    const { nothing: _n, ...rest } = DOC; // null needs google/protobuf/struct.proto, which protobufjs does not resolve from text
    const code: string = await O("json-to-protobuf", rest);
    const root = protobuf.parse(code).root;
    const type = root.lookupType("Root");
    expect(type.verify(rest)).toBeNull();
    expect(type.toObject(type.decode(type.encode(type.fromObject(rest)).finish()), { longs: Number })).toMatchObject(rest);
  });
  kat(C, "json-to-avro-schema", "Avro specification type mapping", async () => {
    const s = JSON.parse(await O("json-to-avro-schema", DOC));
    expect(s.type).toBe("record");
    expect(s.name).toBe("Root");
    const f = Object.fromEntries(s.fields.map((x: { name: string; type: unknown }) => [x.name, x.type]));
    expect(f.id).toMatch(/^(int|long)$/);
    expect(f.score).toBe("double");
    expect(f.active).toBe("boolean");
    expect(f.tags).toEqual({ type: "array", items: "string" });
    expect(f.address.type).toBe("record");
  });
});
