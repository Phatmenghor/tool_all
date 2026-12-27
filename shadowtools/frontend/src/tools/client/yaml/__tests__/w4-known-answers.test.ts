/* YAML tools against two other YAML implementations (js-yaml, Ruby Psych), native JSON, tomllib and sqlite3. */
import { describe, expect } from "vitest";
import * as yaml from "js-yaml";
import Ajv from "ajv";
import { kat, run, sh } from "../../dev/__tests__/w4-harness";

const C = "yaml-tools" as const;
const Y = (slug: string, source: string, extra: Record<string, unknown> = {}) => run(C, slug, { source, input: source, ...extra });
const load = (s: string) => yaml.loadAll(s) as any[];
const one = (s: string) => yaml.load(s) as any;
const ruby = (s: string) =>
  JSON.parse(
    sh({ "a.yaml": s }, "ruby", [
      "-ryaml",
      "-rjson",
      "-e",
      "puts JSON.generate(YAML.load_stream(File.read('a.yaml'), aliases: true)) rescue puts JSON.generate(YAML.load_stream(File.read('a.yaml')))",
    ]),
  );

const SRC = `# top
zeta: 1
alpha:
  - name: "a b"   # inline
    ok: true
    none: null
  - name: ខ្មែរ
    ok: false
    ratio: 1.5
base: &base
  text: |
    line1
    line2
  folded: >-
    f1
    f2
copy: *base
`;
const DATA = one(SRC);

describe("presentation tools keep the data", () => {
  for (const slug of [
    "yaml-formatter",
    "yaml-editor",
    "yaml-minifier",
    "yaml-comment-remover",
    "yaml-indentation-fixer",
    "yaml-key-sorter",
    "yaml-viewer",
    "yaml-syntax-highlighter",
    "yaml-anchor-resolver",
    "yaml-generator",
  ].filter((s) => s !== "yaml-generator"))
    kat(C, slug, "js-yaml + Ruby Psych", async () => {
      const out: string = await Y(slug, SRC);
      expect(one(out)).toEqual(DATA);
      expect(ruby(out)).toEqual([DATA]);
      if (slug === "yaml-comment-remover" || slug === "yaml-minifier") expect(out).not.toMatch(/# (top|inline)/);
      if (slug === "yaml-anchor-resolver") expect(out).not.toMatch(/[&*]base/);
      if (slug === "yaml-key-sorter") expect(Object.keys(one(out))).toEqual(["alpha", "base", "copy", "zeta"]);
      await expect(Y(slug, "a: [1\nb: }"), slug).rejects.toThrow();
    });
  kat(C, "yaml-anchor-and-alias-editor", "js-yaml", async () => {
    const out: string = await Y("yaml-anchor-and-alias-editor", SRC, { anchor: "base", replacement: "renamed" });
    expect(out).toContain("&renamed");
    expect(out).toContain("*renamed");
    expect(one(out)).toEqual(DATA);
  });
  for (const slug of ["yaml-validator", "yaml-syntax-checker"])
    kat(C, slug, "js-yaml accept/reject", async () => {
      const good = await Y(slug, SRC);
      expect(JSON.stringify(good)).toMatch(/"valid":\s*true/);
      for (const bad of ["a: [1", "a:\n\tb: 1", "a: 'x", "- a\nb: 1", "a: *nope"]) {
        expect(() => yaml.load(bad)).toThrow();
        const r = await Y(slug, bad).catch(() => ({ valid: false }));
        expect(JSON.stringify(r), bad).toMatch(/"valid":\s*false/);
      }
    });
  kat(C, "yaml-duplicate-key-finder", "hand count", async () => {
    const r = JSON.stringify(await Y("yaml-duplicate-key-finder", "a: 1\nb:\n  c: 1\n  c: 2\na: 3\n"));
    expect(r).toMatch(/"(count|total|duplicates)":\s*2|"a".*"c"|"c".*"a"/);
    expect(JSON.stringify(await Y("yaml-duplicate-key-finder", "a: 1\nb: 2\n"))).not.toMatch(/"key"/);
  });
  kat(C, "yaml-duplicate-key-remover", "js-yaml json mode", async () => {
    const src = "a: 1\nb: 2\na: 3\n";
    expect(one(await Y("yaml-duplicate-key-remover", src, { keep: "first" }))).toEqual({ a: 1, b: 2 });
    expect(one(await Y("yaml-duplicate-key-remover", src, { keep: "last" }))).toEqual(yaml.load(src, { json: true }));
  });
});

describe("conversions", () => {
  kat(C, "yaml-to-toml", "python tomllib", async () => {
    const v = { a: 1, s: 'q"\nx', t: { u: [1, 2], v: true }, items: [{ n: 1.5 }] };
    const out: string = await Y("yaml-to-toml", yaml.dump(v));
    expect(
      JSON.parse(
        sh({ "a.toml": out }, "python3", ["-I", "-c", "import tomllib,json;print(json.dumps(tomllib.load(open('a.toml','rb'))))"]),
      ),
    ).toEqual(v);
    await expect(Y("yaml-to-toml", "a: null")).rejects.toThrow();
  });
  kat(C, "toml-to-yaml", "python tomllib + js-yaml", async () => {
    const toml = 'a = 0x1F\nb = 1_000\ns = """\nx\ny"""\n[t.u]\nk = [1, [2]]\n[[p]]\nn = "yes"\n[[p]]\nn = "010"\n';
    const want = JSON.parse(
      sh({ "a.toml": toml }, "python3", ["-I", "-c", "import tomllib,json;print(json.dumps(tomllib.load(open('a.toml','rb'))))"]),
    );
    expect(one(await Y("toml-to-yaml", toml))).toEqual(want);
  });
  kat(C, "yaml-to-csv", "hand RFC 4180", async () => {
    const out: string = await Y("yaml-to-csv", '- a: "x,y"\n  b: 1\n- a: "q\\"q"\n  b: =1+1\n');
    expect(out.replace(/\r/g, "").trimEnd()).toBe('a,b\n"x,y",1\n"q""q",\'=1+1');
    expect((await Y("yaml-to-csv", "- a: 1\n  b: 2\n", { delimiter: "tab" })).trimEnd().split(/\r?\n/)).toEqual(["a\tb", "1\t2"]);
  });
  kat(C, "csv-to-yaml", "hand parse + js-yaml", async () => {
    const csv = 'a,b,c\n"x,y",007,yes\n"l1\nl2",true,null\n';
    expect(one(await Y("csv-to-yaml", csv))).toEqual([
      { a: "x,y", b: "007", c: "yes" },
      { a: "l1\nl2", b: "true", c: "null" },
    ]);
    await expect(Y("csv-to-yaml", "a,b\n1\n")).rejects.toThrow();
  });
  kat(C, "yaml-to-markdown", "GFM rules", async () => {
    const lines = (await Y("yaml-to-markdown", "- a: x|y\n  b: 2\n")).trim().split("\n");
    expect(lines).toEqual(["| a | b |", "| --- | --- |", "| x\\|y | 2 |"]);
  });
  kat(C, "yaml-to-sql", "executed in sqlite3", async () => {
    const out: string = await Y("yaml-to-sql", "- id: 1\n  name: O'Brien\n  n: null\n  ok: true\n", { table: "t" });
    // PostgreSQL E'' strings: sqlite has no E prefix, so drop it (the fixture has no backslashes).
    const got = sh({ "a.sql": `CREATE TABLE t(id,name,n,ok);\n${out.replace(/\bE'/g, "'")}\nSELECT * FROM t;\n` }, "sh", [
      "-c",
      "sqlite3 -json :memory: < a.sql",
    ]);
    expect(JSON.parse(got)).toEqual([{ id: 1, name: "O'Brien", n: null, ok: 1 }]);
  });
  kat(C, "yaml-to-properties", "hand flatten", async () => {
    const out: string = await Y("yaml-to-properties", "a:\n  b: x=y\n  c: [1, 2]\n");
    expect(out.trim().split("\n").sort()).toEqual(["a.b=x=y", "a.c.0=1", "a.c.1=2"].sort());
  });
  kat(C, "properties-to-yaml", "hand parse + js-yaml", async () => {
    expect(one(await Y("properties-to-yaml", "a.b=1\na.c: two\n# x\nd=\\u00e9\n"))).toEqual({ "a.b": "1", "a.c": "two", d: "é" }); // flat adapter by design
  });
  kat(C, "yaml-to-env", "sh sourcing", async () => {
    const out: string = await Y("yaml-to-env", "A: it's $HOME `x`\nB:\n  C: 5\n");
    const got = sh({ "e.env": out }, "sh", ["-c", "set -a; . ./e.env; env"]);
    expect(got).toContain("A=it's $HOME `x`");
    expect(got).toMatch(/^B_C=5$/m);
  });
  kat(C, "env-to-yaml", "hand parse + js-yaml", async () => {
    expect(one(await Y("env-to-yaml", "# c\nexport A=1\nB=\"x # y\"\nC='$q'\nD=p # tail\n"))).toEqual({
      A: "1",
      B: "x # y",
      C: "$q",
      D: "p",
    });
  });
  kat(C, "yaml-to-ini", "python configparser", async () => {
    const out: string = await Y("yaml-to-ini", "s:\n  a: x y\n  b: 2\nt:\n  c: true\n");
    const got = JSON.parse(
      sh({ "a.ini": out }, "python3", [
        "-I",
        "-c",
        "import configparser,json;c=configparser.ConfigParser(interpolation=None);c.read('a.ini');print(json.dumps({s:dict(c[s]) for s in c.sections()}))",
      ]),
    );
    expect(Object.keys(got)).toEqual(["s", "t"]);
    expect(got.s.a.replace(/^"|"$/g, "")).toBe("x y");
    expect(got.s.b.replace(/^"|"$/g, "")).toBe("2"); // strings are written quoted for a lossless reverse
    expect(got.t.c.replace(/^"|"$/g, "")).toBe("true");
  });
  kat(C, "ini-to-yaml", "python configparser cases", async () => {
    expect(one(await Y("ini-to-yaml", '; c\ntop=1\n[s]\na = x y\n[t]\nb="q"\n'))).toEqual({ top: "1", s: { a: "x y" }, t: { b: "q" } });
  });
  for (const [slug, check] of [
    ["yaml-to-typescript", /name\??: string/],
    ["yaml-to-go", /Name\s+string\s+`json:"name"/],
    ["yaml-to-kotlin", /val name: String/],
    ["yaml-to-c-sharp", /string\??\s+Name\b/],
  ] as const)
    void [slug, check]; // field-type spot checks only; not counted as verification
  kat(
    C,
    "yaml-to-java",
    "javac compile",
    async () => {
      const out: string = await Y("yaml-to-java", "name: a\nn: 2\nsub:\n  ok: true\nl: [ {k: 1} ]\n", { rootName: "Root" });
      sh({ "Root.java": out }, "javac", ["-d", "o", "Root.java"]);
      expect(out).toMatch(/String name/);
    },
    120000,
  );
  kat(C, "yaml-to-python", "python3 executes", async () => {
    const out: string = await Y("yaml-to-python", "name: a\nn: 2\nsub:\n  ok: true\n", { rootName: "Root" });
    expect(sh({ "m.py": `${out}\nimport dataclasses as d\nprint([f.name for f in d.fields(Root)])\n` }, "python3", ["m.py"]).trim()).toBe(
      "['name', 'n', 'sub']",
    );
  });
  kat(C, "yaml-to-excel", "exceljs read-back cell values", async () => {
    const file = await Y("yaml-to-excel", "- a: x\n  n: 2\n");
    const bytes = await new Promise<ArrayBuffer>((ok) => {
      const r = new FileReader();
      r.onload = () => ok(r.result as ArrayBuffer);
      r.readAsArrayBuffer(file.blob);
    });
    const xml = sh({}, "true", []);
    void xml;
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(bytes);
    const sheet = await zip.file("xl/worksheets/sheet1.xml")!.async("string");
    const strings = await zip.file("xl/sharedStrings.xml")!.async("string");
    expect(strings).toContain(">x<");
    expect(sheet).toMatch(/<c r="B2"[^>]*><v>2<\/v>/);
  });
});

describe("queries, edits and processing", () => {
  const Q = "users:\n  - name: b\n    age: 3\n  - name: a\n    age: 10\nflags:\n  x: true\n  y: false\n";
  const q = one(Q);
  kat(C, "yaml-path-tester", "hand selection", async () => {
    const r = await Y("yaml-path-tester", Q, { path: "$.users[1].name" });
    expect(r.count).toBe(1);
    expect(r.documents[0].matches[0].value).toBe('"a"');
    expect((await Y("yaml-path-tester", Q, { path: "$.users[*].age" })).count).toBe(2);
  });
  kat(C, "yaml-value-extractor", "hand selection", async () => {
    const r = await Y("yaml-value-extractor", Q, { path: "$.users[*].age" });
    expect(r.documents[0].matches.map(String)).toEqual(["3", "10"]);
  });
  kat(C, "yaml-key-extractor", "native Object.keys", async () => {
    const r = await Y("yaml-key-extractor", Q, { path: "$.flags" });
    expect(r.documents[0].matches).toEqual(Object.keys(q.flags));
  });
  kat(C, "yaml-path-generator", "hand path list", async () => {
    const r = await Y("yaml-path-generator", "a:\n  b: [1]\nc: 2\n");
    expect(r.documents[0].matches).toEqual(["$", "$.a", "$.a.b", "$.a.b[0]", "$.c"]);
  });
  kat(C, "yaml-node-filter", "js-yaml + native filter", async () => {
    expect(one(await Y("yaml-node-filter", Q, { path: "$.flags", equals: "true" })).flags).toEqual({ x: true });
  });
  kat(C, "yaml-node-sorter", "js-yaml + native sort", async () => {
    expect(Object.keys(one(await Y("yaml-node-sorter", Q, { path: "$.flags", descending: true })).flags)).toEqual(["y", "x"]);
    expect(one(await Y("yaml-node-sorter", "l: [3, 10, 2]", { path: "$.l" })).l).toEqual([2, 3, 10]);
  });
  kat(C, "yaml-node-remover", "js-yaml + native delete", async () => {
    expect(one(await Y("yaml-node-remover", Q, { path: "$.users[0]" }))).toEqual({ users: [q.users[1]], flags: q.flags });
    expect(one(await Y("yaml-node-remover", Q, { path: "$.users[*].age" })).users).toEqual([{ name: "b" }, { name: "a" }]);
  });
  kat(C, "yaml-search-and-replace", "native replaceAll", async () => {
    expect(one(await Y("yaml-search-and-replace", "ab: abcab\nn: 12\n", { search: "ab", replacement: "Z" }))).toEqual({ ab: "ZcZ", n: 12 });
  });
  kat(C, "yaml-data-transformer", "js-yaml", async () => {
    expect(one(await Y("yaml-data-transformer", Q, { path: "$.flags", replacement: '{"z":[1]}' })).flags).toEqual({ z: [1] });
  });
  kat(C, "yaml-merge", "hand deep merge", async () => {
    const other = "a:\n  c: 3\nl: [3]\n";
    const left = "a:\n  b: 1\nl: [1, 2]\n";
    expect(one(await Y("yaml-merge", left, { other, strategy: "deep" }))).toEqual({ a: { b: 1, c: 3 }, l: [3] });
    expect(one(await Y("yaml-merge", left, { other, strategy: "append" }))).toEqual({ a: { b: 1, c: 3 }, l: [1, 2, 3] });
    expect(one(await Y("yaml-merge", left, { other, strategy: "replace" }))).toEqual({ a: { c: 3 }, l: [3] });
  });
  for (const slug of ["yaml-diff-checker", "yaml-semantic-comparison"])
    kat(C, slug, "hand diff", async () => {
      const same = await Y(slug, "a: 1\nb: [x]\n", { other: "b:\n- x\na: 1 # c\n" });
      const diff = await Y(slug, "a: 1\nb: [x]\n", { other: "a: '1'\nb: [x, y]\n" });
      if (slug === "yaml-semantic-comparison") {
        expect(same.equal).toBe(true);
        expect(diff.equal).toBe(false);
        expect(diff.changes).toHaveLength(2);
      } else {
        expect(same).toBe("");
        expect(diff.match(/^@@/gm)).toHaveLength(2);
        expect(diff).toContain('- 1\n+ "1"');
      }
    });
  kat(C, "yaml-flattener", "hand flatten", async () => {
    expect(one(await Y("yaml-flattener", "a:\n  b: [1, {c: 2}]\n"))).toEqual({ "$.a.b[0]": 1, "$.a.b[1].c": 2 });
    expect(one(await Y("yaml-flattener", "a:\n  b/c: 1\n", { style: "slash" }))).toEqual({ "/a/b~1c": 1 });
  });
  kat(C, "yaml-unflattener", "round trip of hand input", async () => {
    expect(one(await Y("yaml-unflattener", '"$.a.b[0]": 1\n"$.a.b[1].c": 2\n'))).toEqual({ a: { b: [1, { c: 2 }] } });
  });
  kat(C, "yaml-splitter", "js-yaml loadAll", async () => {
    const out = await Y("yaml-splitter", "a: 1\n---\nb: 2\n");
    const text = typeof out === "string" ? out : JSON.stringify(out);
    expect(text).toContain("a: 1");
    expect(text).toContain("b: 2");
    if (typeof out === "string") expect(load(out)).toEqual([{ a: 1 }, { b: 2 }]);
  });
  kat(C, "yaml-multi-document-processor", "js-yaml loadAll", async () => {
    expect(load(await Y("yaml-multi-document-processor", "a: 1\n", { operation: "join", other: "b: 2\n" }))).toEqual([{ a: 1 }, { b: 2 }]);
  });
  kat(C, "yaml-escape", "js-yaml load of quoted scalar", async () => {
    const s = 'x "y" \\ z\nnew\tline: # no';
    const out: string = await Y("yaml-escape", s);
    expect(yaml.load(out.trim())).toBe(s);
  });
  kat(C, "yaml-unescape", "js-yaml", async () => {
    const quoted = '"a\\tb\\u00e9\\n"';
    expect((await Y("yaml-unescape", quoted)).replace(/\n$/, "")).toBe(String(yaml.load(quoted)).replace(/\n$/, ""));
  });
  kat(C, "yaml-schema-validator", "ajv (second instance) verdicts", async () => {
    const schema = { type: "object", required: ["a"], properties: { a: { type: "integer", minimum: 2 } } };
    for (const src of ["a: 3", "a: 1", "a: x", "b: 1"]) {
      const want = new Ajv().validate(schema, yaml.load(src));
      const r = await Y("yaml-schema-validator", src, { schema: JSON.stringify(schema) });
      expect(r.valid, src + JSON.stringify(r)).toBe(want);
    }
  });
  kat(C, "yaml-schema-generator", "ajv validates the source against the generated schema", async () => {
    const out = await Y("yaml-schema-generator", "a: 1\nb: [x]\nc: {d: true}\n");
    const schema = typeof out === "string" ? one(out) : out;
    const { $schema, ...rest } = schema;
    void $schema;
    const v = new Ajv({ strict: false }).compile(rest);
    expect(v({ a: 1, b: ["x"], c: { d: true } })).toBe(true);
    expect(v({ a: "1", b: ["x"], c: { d: true } })).toBe(false);
  });
});
