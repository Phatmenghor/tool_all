/* JSON format converters against hand-encoded specification bytes, native parsers and a real SQL database (sqlite3). */
import { execFileSync } from "node:child_process";
import { describe, expect } from "vitest";
import { kat, run, sh } from "../../dev/__tests__/w4-harness";

const C = "json-tools" as const;
const J = (slug: string, input: string, extra: Record<string, unknown> = {}) => run(C, slug, { input, ...extra });
const O = (slug: string, value: unknown, extra: Record<string, unknown> = {}) => J(slug, JSON.stringify(value), extra);
const P = async (slug: string, input: string, extra: Record<string, unknown> = {}) => JSON.parse(await J(slug, input, extra));

const ROWS = [
  { id: 1, name: 'Sok, "S"', note: "a|b\nc", ok: true },
  { id: 2, name: "ដារ៉ា", note: "<x>&'", ok: false },
];
const FLAT = { a: "x", b: 2, c: true };
const sqlite = (script: string) => execFileSync("sqlite3", [":memory:", "-json"], { input: script, encoding: "utf8" });
const hex = async (b: any) =>
  Buffer.from(
    await new Promise<ArrayBuffer>((ok) => {
      const r = new FileReader();
      r.onload = () => ok(r.result as ArrayBuffer);
      r.readAsArrayBuffer(b.blob);
    }),
  ).toString("hex");

describe("converters", () => {
  kat(C, "json-to-base64", "node Buffer", async () => {
    const v = { s: "ខ្មែរ?>~" };
    expect((await O("json-to-base64", v)).trim()).toBe(Buffer.from(JSON.stringify(v)).toString("base64"));
    expect((await O("json-to-base64", v, { urlSafe: true })).trim().replace(/=+$/, "")).toBe(
      Buffer.from(JSON.stringify(v)).toString("base64url"),
    );
    expect((await O("json-to-base64", v, { dataUri: true })).trim()).toBe(
      `data:application/json;base64,${Buffer.from(JSON.stringify(v)).toString("base64")}`,
    );
  });
  kat(C, "base64-to-json", "node Buffer", async () => {
    const v = { s: "ខ្មែរ?>~" };
    for (const enc of ["base64", "base64url"] as const)
      expect(await P("base64-to-json", Buffer.from(JSON.stringify(v)).toString(enc))).toEqual(v);
    await expect(J("base64-to-json", "%%%")).rejects.toThrow();
  });
  kat(C, "json-to-url-parameters", "native URLSearchParams", async () => {
    const out = (await O("json-to-url-parameters", { q: "a b&c=d", n: 1, u: { x: "é" }, l: [1, 2] })).trim();
    expect([...new URLSearchParams(out)]).toEqual([
      ["q", "a b&c=d"],
      ["n", "1"],
      ["u[x]", "é"],
      ["l[]", "1"],
      ["l[]", "2"],
    ]);
    const rep = (await O("json-to-url-parameters", { l: [1, 2] }, { style: "repeat" })).trim();
    expect(new URLSearchParams(rep).getAll("l")).toEqual(["1", "2"]);
  });
  kat(C, "url-parameters-to-json", "native URLSearchParams", async () => {
    const sp = new URLSearchParams([
      ["q", "a b&c"],
      ["n", "5"],
      ["t", "true"],
      ["r", "1"],
      ["r", "2"],
    ]);
    expect(await P("url-parameters-to-json", sp.toString())).toEqual({ q: "a b&c", n: 5, t: true, r: [1, 2] });
    expect(await P("url-parameters-to-json", "u%5Bx%5D=1&u%5By%5D=z")).toEqual({ u: { x: 1, y: "z" } });
  });
  kat(C, "json-to-jsonl", "native JSON.parse per line", async () => {
    const out = await O("json-to-jsonl", ROWS);
    expect(
      out
        .trim()
        .split("\n")
        .map((l: string) => JSON.parse(l)),
    ).toEqual(ROWS);
  });
  kat(C, "jsonl-to-json", "native JSON", async () => {
    expect(await P("jsonl-to-json", ROWS.map((r) => JSON.stringify(r)).join("\r\n") + "\n\n")).toEqual(ROWS);
    await expect(J("jsonl-to-json", '{"a":1}\n{bad')).rejects.toThrow();
  });
  kat(C, "json-to-tsv", "hand table", async () => {
    expect(
      (
        await O("json-to-tsv", [
          { a: 1, b: "x y" },
          { a: 2, b: null },
        ])
      )
        .replace(/\n$/, "")
        .split(/\r?\n/),
    ).toEqual(["a\tb", "1\tx y", "2\t"]);
  });
  kat(C, "tsv-to-json", "hand table", async () => {
    expect(await P("tsv-to-json", "a\tb\tc\n1\ttrue\t007\n")).toEqual([{ a: 1, b: true, c: "007" }]);
  });
  kat(
    C,
    "json-to-properties",
    "java.util.Properties (javac)",
    async () => {
      const v = { a: { b: "x = y: z" }, list: ["ខ្មែរ", " lead"], "k ey": "back\\slash\nline", n: 5 };
      const out = await O("json-to-properties", v);
      const src = `import java.io.*; import java.util.*; public class P { public static void main(String[] a) throws Exception { Properties p = new Properties(); p.load(new InputStreamReader(new FileInputStream("in.properties"), "UTF-8")); for (String k : new TreeSet<>(p.stringPropertyNames())) { System.out.println(Base64.getEncoder().encodeToString(k.getBytes("UTF-8")) + " " + Base64.getEncoder().encodeToString(p.getProperty(k).getBytes("UTF-8"))); } } }`;
      const got = Object.fromEntries(
        sh({ "P.java": src, "in.properties": out }, "java", ["P.java"])
          .trim()
          .split("\n")
          .map((l) => l.split(" ").map((x) => Buffer.from(x ?? "", "base64").toString())),
      );
      expect(got).toEqual({ "a.b": "x = y: z", "list.0": "ខ្មែរ", "list.1": " lead", "k ey": "back\\slash\nline", n: "5" });
    },
    120000,
  );
  kat(C, "properties-to-json", "java.util.Properties format rules", async () => {
    const src = "# c\n! d\na.b = 1\nk\\ ey:v\\n2\nlong=one \\\n   two\nu=\\u00e9\nflag true\n";
    expect(await P("properties-to-json", src)).toEqual({ a: { b: 1 }, "k ey": "v\n2", long: "one two", u: "é", flag: true });
  });
  kat(C, "json-to-env", "sh sourcing the file", async () => {
    const out = await O("json-to-env", { name: "it's $HOME `x`", n: 5, db: { host: "a b" } });
    const got = sh({ "e.env": out }, "sh", ["-c", "set -a; . ./e.env; env"]);
    expect(got).toContain("NAME=it's $HOME `x`");
    expect(got).toMatch(/^N=5$/m);
    expect(got).toMatch(/^DB_HOST=a b$/m);
  });
  kat(C, "env-to-json", "hand parse of dotenv syntax", async () => {
    expect(await P("env-to-json", "# c\nexport A=1\nB=\"x y # z\"\nC='$q'\nD=plain # tail\nE=\n")).toEqual({
      A: 1,
      B: "x y # z",
      C: "$q",
      D: "plain",
      E: "",
    });
  });
  kat(C, "json-to-toml", "python tomllib", async () => {
    const v = { title: 'q"\n é', n: 5, f: 1.5, b: false, arr: [1, 2], t: { inner: { k: "v" } }, items: [{ a: 1 }, { a: 2 }] };
    const out = await O("json-to-toml", v);
    expect(
      JSON.parse(
        sh({ "a.toml": out }, "python3", ["-I", "-c", "import tomllib,json;print(json.dumps(tomllib.load(open('a.toml','rb'))))"]),
      ),
    ).toEqual(v);
  });
  kat(C, "toml-to-json", "python tomllib", async () => {
    const toml = 'a = 0x1F\nb = 1_000\ns = """\nx\ny"""\nl = \'C:\\p\'\n[t.u]\nk = [1, [2]]\n[[p]]\nn = "1"\n[[p]]\nn = "2"\n';
    const want = JSON.parse(
      sh({ "a.toml": toml }, "python3", ["-I", "-c", "import tomllib,json;print(json.dumps(tomllib.load(open('a.toml','rb'))))"]),
    );
    expect(await P("toml-to-json", toml)).toEqual(want);
    await expect(J("toml-to-json", "a = 1\na = 2")).rejects.toThrow();
  });
  kat(C, "json-to-json5", "json5 round trip via native Function literal", async () => {
    const v = { a: 'it\'s "q"\n', "b-c": [1, null, true], _d: {} };
    const out = await O("json-to-json5", v);
    expect(new Function(`return (${out})`)()).toEqual(v);
  });
  kat(C, "json5-to-json", "json5.org examples", async () => {
    const src =
      "// c\n{ unquoted: 'and you can quote me on that', hexadecimal: 0xdecaf, leadingDecimalPoint: .8675309, andTrailing: 8675309., positiveSign: +1, trailingComma: 'in objects', andIn: ['arrays',], }";
    expect(await P("json5-to-json", src)).toEqual({
      unquoted: "and you can quote me on that",
      hexadecimal: 912559,
      leadingDecimalPoint: 0.8675309,
      andTrailing: 8675309,
      positiveSign: 1,
      trailingComma: "in objects",
      andIn: ["arrays"],
    });
  });
  /* bsonspec.org example document */
  const BSON_HELLO = "160000000268656c6c6f0006000000776f726c640000";
  /* msgpack.org front page: {"compact":true,"schema":0} */
  const MP = "82a7636f6d70616374c3a6736368656d6100";
  for (const [to, from, value, bytes] of [
    ["json-to-bson", "bson-to-json", { hello: "world" }, BSON_HELLO],
    ["json-to-messagepack", "messagepack-to-json", { compact: true, schema: 0 }, MP],
  ] as const) {
    kat(C, to, "specification example bytes", async () => {
      const out = await O(to, value);
      const text = typeof out === "string" ? out : "";
      const got = text
        ? /^[0-9a-fA-F\s]+$/.test(text.trim())
          ? text.replace(/\s/g, "").toLowerCase()
          : text.toLowerCase().replace(/\s/g, "")
        : await hex(out);
      expect(got).toContain(bytes);
    });
    kat(C, from, "specification example bytes", async () => {
      expect(await P(from, bytes)).toEqual(value);
      expect(await P(from, Buffer.from(bytes, "hex").toString("base64"))).toEqual(value);
    });
  }
  kat(C, "json-to-xml", "xmllint XPath", async () => {
    const out = await O("json-to-xml", { user: { name: "a<b&c>", tags: ["x", "y"], none: null }, "1 bad": 2 });
    const xp = (e: string) => sh({ "a.xml": out }, "xmllint", ["--xpath", e, "a.xml"]).trim();
    expect(xp("string(/root/user/name)")).toBe("a<b&c>");
    expect(xp("count(/root/user/tags)")).toBe("2");
    expect(xp("string(/root/user/tags[2])")).toBe("y");
  });
  kat(C, "xml-to-json", "hand mapping", async () => {
    const out = await P("xml-to-json", '<?xml version="1.0"?><r a="1"><i>x &amp; y</i><i>2</i><e/><c><![CDATA[<z>]]></c></r>');
    expect(out.r.i).toEqual(["x & y", 2]);
    expect(out.r.c).toBe("<z>");
    expect(out.r["@a"]).toBe("1");
    expect(out.r.e).toBeNull();
    await expect(J("xml-to-json", "<a><b></a>")).rejects.toThrow();
  });
  kat(C, "json-to-html-table", "DOM parse of the table", async () => {
    const out = await O("json-to-html-table", ROWS, { className: "t" });
    const d = new DOMParser().parseFromString(out, "text/html");
    expect([...d.querySelectorAll("th")].map((x) => x.textContent)).toEqual(["id", "name", "note", "ok"]);
    const cells = [...d.querySelectorAll("tbody tr")].map((r) => [...r.querySelectorAll("td")].map((c) => c.textContent));
    expect(cells[0].slice(0, 2)).toEqual(["1", 'Sok, "S"']);
    expect(cells[1][2]).toBe("<x>&'");
  });
  kat(C, "html-table-to-json", "hand table", async () => {
    const html =
      "<table><tr><td>no</td></tr></table><table><thead><tr><th>a</th><th>b</th></tr></thead><tbody><tr><td>1</td><td>x &amp; y</td></tr></tbody></table>";
    expect(await P("html-table-to-json", html, { tableNumber: 2 })).toEqual([{ a: 1, b: "x & y" }]);
    await expect(J("html-table-to-json", "<p>none</p>")).rejects.toThrow();
  });
  kat(C, "json-to-markdown", "GFM table rules", async () => {
    const out = await O("json-to-markdown", [{ a: "x|y", b: 1 }]);
    const lines = out.trim().split("\n");
    expect(lines[0].replace(/\s/g, "")).toBe("|a|b|");
    expect(lines[1].replace(/\s/g, "")).toMatch(/^\|:?-+:?\|:?-+:?\|$/);
    expect(lines[2].replace(/\s/g, "")).toBe("|x\\|y|1|");
  });
  kat(C, "markdown-table-to-json", "GFM table rules", async () => {
    expect(await P("markdown-table-to-json", "| a | b |\n|---|:-:|\n| x\\|y | 2 |\n")).toEqual([{ a: "x|y", b: 2 }]);
  });
  for (const slug of ["json-to-sql", "json-to-sql-insert", "json-to-sql-update", "json-to-sql-create-table"])
    kat(C, slug, "executed in sqlite3", async () => {
      const rows = [
        { id: 1, name: "O'Brien; --", price: 2.5, ok: true, note: null },
        { id: 2, name: "ខ្មែរ", price: 3, ok: false, note: "n" },
      ];
      const opts = { dialect: "sqlite", table: "t", keys: "id", primaryKey: "id" };
      const create = await O("json-to-sql-create-table", rows, opts);
      const insert = await O("json-to-sql-insert", rows, opts);
      const select = "SELECT id,name,price,note FROM t ORDER BY id;";
      const want = rows.map(({ id, name, price, note }) => ({ id, name, price, note }));
      if (slug === "json-to-sql-update") {
        const update = await O(slug, rows, opts);
        const script = `${create}\nINSERT INTO t(id) VALUES (1),(2);\n${update}\n${select}`;
        expect(
          JSON.parse(
            sqlite(
              create.includes("NOT NULL")
                ? script.replace("INSERT INTO t(id) VALUES (1),(2);", "INSERT INTO t(id,name,price,ok) VALUES (1,'',0,0),(2,'',0,0);")
                : script,
            ),
          ),
        ).toEqual(want);
      } else if (slug === "json-to-sql") {
        const ins = await O(slug, rows, { ...opts, statement: "insert" });
        expect(JSON.parse(sqlite(`${create}\n${ins}\n${select}`))).toEqual(want);
      } else expect(JSON.parse(sqlite(`${create}\n${insert}\n${select}`))).toEqual(want);
    });
  kat(C, "sql-results-to-json", "hand table", async () => {
    const psql = " id | name \n----+------\n  1 | Sok\n  2 | Dara\n(2 rows)\n";
    expect(await P("sql-results-to-json", psql)).toEqual([
      { id: 1, name: "Sok" },
      { id: 2, name: "Dara" },
    ]);
    const mysql = "+----+------+\n| id | name |\n+----+------+\n|  1 | Sok  |\n+----+------+\n";
    expect(await P("sql-results-to-json", mysql)).toEqual([{ id: 1, name: "Sok" }]);
  });
  kat(C, "text-to-json", "hand parse", async () => {
    expect(await P("text-to-json", "a: 1\nb=x y\n", { mode: "pairs" })).toEqual({ a: 1, b: "x y" });
    expect(await P("text-to-json", " a \n\n2\n", { mode: "lines" })).toEqual(["a", 2]);
    expect(await P("text-to-json", 'he"llo\n', { mode: "string", trim: false })).toBe('he"llo\n');
  });
  kat(C, "json-to-curl", "executed by sh with a curl stub", async () => {
    const body = { n: "it's $HOME", a: [1] };
    const out = await O("json-to-curl", body, { url: "https://example.com/x?a=1&b=2", method: "PUT" });
    const argv = sh({ "c.sh": out, curl: '#!/bin/sh\nfor a in "$@"; do printf "%s\\0" "$a"; done\n' }, "sh", [
      "-c",
      'chmod +x curl; PATH="$PWD:$PATH" sh c.sh',
    ]).split("\0");
    expect(argv).toContain("https://example.com/x?a=1&b=2");
    expect(argv).toContain("PUT");
    expect(JSON.parse(argv.find((a) => a.startsWith("{"))!)).toEqual(body);
  });
  kat(C, "json-to-form-data", "native URLSearchParams", async () => {
    const out = (await O("json-to-form-data", FLAT)).trim();
    expect(Object.fromEntries(new URLSearchParams(out))).toEqual({ a: "x", b: "2", c: "true" });
  });
  kat(C, "json-to-mongodb-document", "hand result (JSON documents)", async () => {
    const out = await O("json-to-mongodb-document", { _id: "507f1f77bcf86cd799439011", at: "2020-01-02T03:04:05Z", n: 1 });
    expect(out).toContain('ISODate("2020-01-02T03:04:05Z")');
    const stub =
      'const ObjectId=(x)=>"oid:"+x, ISODate=(x)=>"date:"+x, NumberLong=Number; let got; const db=new Proxy({}, {get:()=>({insertOne:(d)=>got=d, insertMany:(d)=>got=d})}); db.getCollection=()=>({insertOne:(d)=>got=d, insertMany:(d)=>got=d});';
    expect(new Function(`${stub}\n${out}\nreturn got;`)()).toEqual({
      _id: "507f1f77bcf86cd799439011",
      at: "date:2020-01-02T03:04:05Z",
      n: 1,
    });
  });
});
