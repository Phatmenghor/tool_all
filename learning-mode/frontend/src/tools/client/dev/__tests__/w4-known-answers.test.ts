/* Developer tools against node:crypto, Buffer, native JSON / URL, python, zlib and RFC vectors. */
import { createHash } from "node:crypto";
import { crc32 } from "node:zlib";
import { describe, expect } from "vitest";
import * as yaml from "js-yaml";
import { kat, run, sh } from "./w4-harness";

const C = "developer-tools" as const;
const D = (slug: string, o: Record<string, unknown>) => run(C, slug, o);
const nl = (s: string) => s.replace(/\n$/, "");
const DOC = { b: 1, a: [true, null, 'x\n"y"', -2.5], é: "ខ្មែរ 😀", n: { z: 0 } };
const sorted = (v: any): any =>
  Array.isArray(v)
    ? v.map(sorted)
    : v && typeof v === "object"
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, sorted(v[k])]),
        )
      : v;

describe("data formats", () => {
  kat(C, "json-formatter", "native JSON.stringify", async () => {
    expect(nl(await D("json-formatter", { input: JSON.stringify(DOC), indent: "4" }))).toBe(JSON.stringify(DOC, null, 4));
    expect(nl(await D("json-formatter", { input: JSON.stringify(DOC), indent: "tab", sortKeys: true }))).toBe(
      JSON.stringify(sorted(DOC), null, "\t"),
    );
    expect(nl(await D("json-formatter", { input: '{"n":9007199254740993,"f":1.0}' }))).toContain("9007199254740993");
    for (const bad of ['{"a":1,}', "[1 2]", "{'a':1}", "", "[1]x"])
      await expect(D("json-formatter", { input: bad }), bad).rejects.toThrow();
  });
  kat(C, "json-minifier", "native JSON.stringify", async () => {
    expect(nl(await D("json-minifier", { input: JSON.stringify(DOC, null, 3) }))).toBe(JSON.stringify(DOC));
    await expect(D("json-minifier", { input: "{" })).rejects.toThrow();
  });
  kat(C, "json-to-yaml", "js-yaml load", async () => {
    const v = { ...DOC, s: ["yes", "010", "null", "true", "1e3", "2020-01-01", "- a", "a: b", ""] };
    expect(yaml.load(await D("json-to-yaml", { input: JSON.stringify(v) }))).toEqual(v);
  });
  kat(C, "yaml-to-json", "js-yaml load", async () => {
    const src = "a: 1\nb:\n  - 'x: y'\n  - null\n  - true\nc: |\n  l1\n  l2\nd: &x {k: 1.5}\ne: *x\n";
    expect(JSON.parse(await D("yaml-to-json", { input: src }))).toEqual(yaml.load(src));
    await expect(D("yaml-to-json", { input: "a: [1" })).rejects.toThrow();
  });
  const pycsv = (s: string, d = ",") =>
    JSON.parse(
      sh({ "a.csv": s }, "python3", [
        "-I",
        "-c",
        `import csv,json;print(json.dumps(list(csv.reader(open('a.csv',newline=''),delimiter=${JSON.stringify(d)}))))`,
      ]),
    );
  kat(C, "json-to-csv", "python csv", async () => {
    const input = JSON.stringify([
      { a: 'x,"y"', b: { c: 1 }, d: null },
      { a: "l1\nl2", e: [1, 2], b: { c: true } },
    ]);
    expect(pycsv(await D("json-to-csv", { input }))).toEqual([
      ["a", "b.c", "d", "e"],
      ['x,"y"', "1", "", ""],
      ["l1\nl2", "true", "", "[1,2]"],
    ]);
    expect(pycsv(await D("json-to-csv", { input: '[{"a":"=1;2"}]', delimiter: "semicolon", escapeFormulas: true }), ";")).toEqual([
      ["a"],
      ["'=1;2"],
    ]);
  });
  kat(C, "csv-to-json", "hand RFC 4180", async () => {
    const csv = 'a,b,a\n"x,""y""",007,true\n"l1\nl2",-3.5,\n';
    expect(JSON.parse(await D("csv-to-json", { input: csv }))).toEqual([
      { a: 'x,"y"', b: "007", a_2: "true" },
      { a: "l1\nl2", b: "-3.5", a_2: "" },
    ]);
    expect(JSON.parse(await D("csv-to-json", { input: "n;f\n5;x|y\n", inferTypes: true }))).toEqual([{ n: 5, f: "x|y" }]);
    // An open quote never closed is an error; a quote in the middle of a plain value is ordinary text.
    await expect(D("csv-to-json", { input: 'a,b\n"x' })).rejects.toThrow(/never closed/);
    await expect(D("csv-to-json", { input: 'a,b\n1,"x\ny,z\n' })).rejects.toThrow(/never closed/);
    expect(JSON.parse(await D("csv-to-json", { input: 'a,b\n5" pipe,"z"\n' }))).toEqual([{ a: '5" pipe', b: "z" }]);
  });
  kat(C, "sql-formatter", "executed in sqlite3: same result set before and after", async () => {
    const setup = "CREATE TABLE t(a,b); INSERT INTO t VALUES (1,'x  y'),(2,'sel ect, from'),(3,NULL);\n";
    const q = "select a, b from t where b like '%, f%' or (a between 1 and 1 and b <> 'it''s') order by a desc; -- tail";
    const exec = (s: string) => sh({ "a.sql": setup + s }, "sh", ["-c", "sqlite3 -json :memory: < a.sql"]);
    for (const extra of [
      {},
      { commaFirst: true, keywordCase: "lower", denseOperators: true },
      { indentStyle: "tabularLeft", stripComments: true },
    ]) {
      const out: string = await D("sql-formatter", { input: q, dialect: "sqlite", ...extra });
      expect(exec(out), out).toBe(exec(q));
      expect(out.split("\n").length).toBeGreaterThan(3);
      if (extra.commaFirst) expect(out).toMatch(/\n\s*, b/);
    }
    for (const extra of [{ stripComments: true }, { keywordCase: "capitalize" }, { commaFirst: true }]) {
      const lit = "SELECT 'a -- b', 'ALL, CAPS /* x */', 'it''s,\n  here' FROM t -- gone";
      const out: string = await D("sql-formatter", { input: lit, dialect: "sqlite", ...extra });
      expect(exec(out), out).toBe(exec(lit));
    }
  });
});

describe("encoders and hashes", () => {
  const S = "héllo ខ្មែរ 😀 ?>~";
  kat(C, "base64-encoder", "node Buffer (RFC 4648)", async () => {
    for (const [i, o] of [
      ["", ""],
      ["f", "Zg=="],
      ["fo", "Zm8="],
      ["foo", "Zm9v"],
      ["foobar", "Zm9vYmFy"],
    ].slice(1))
      expect(nl(await D("base64-encoder", { input: i }))).toBe(o);
    expect(nl(await D("base64-encoder", { input: S }))).toBe(Buffer.from(S).toString("base64"));
    expect(nl(await D("base64-encoder", { input: S, urlSafe: true, padding: false }))).toBe(Buffer.from(S).toString("base64url"));
    expect(nl(await D("base64-encoder", { input: S, charset: "utf-16le" }))).toBe(Buffer.from(S, "utf16le").toString("base64"));
    expect(nl(await D("base64-encoder", { input: "é", charset: "latin-1" }))).toBe(Buffer.from("é", "latin1").toString("base64"));
    expect(nl(await D("base64-encoder", { input: "hi", dataUri: "text/plain" }))).toBe("data:text/plain;base64,aGk=");
    expect(
      (await D("base64-encoder", { input: "x".repeat(200), lineWrap: "64" }))
        .trim()
        .split(/\r?\n/)
        .map((l: string) => l.length),
    ).toEqual([64, 64, 64, 64, 12]);
    await expect(D("base64-encoder", { input: "ខ", charset: "latin-1" })).rejects.toThrow();
  });
  kat(C, "base64-decoder", "node Buffer (RFC 4648)", async () => {
    for (const e of ["base64", "base64url"] as const) expect(nl(await D("base64-decoder", { input: Buffer.from(S).toString(e) }))).toBe(S);
    expect(nl(await D("base64-decoder", { input: Buffer.from(S, "utf16le").toString("base64"), charset: "utf-16le" }))).toBe(S);
    expect(
      nl(await D("base64-decoder", { input: "AP8Q", output: "hex" }))
        .replace(/\s/g, "")
        .toLowerCase(),
    ).toBe("00ff10");
    await expect(D("base64-decoder", { input: "a!!b" })).rejects.toThrow();
  });
  kat(C, "url-encoder", "native encodeURIComponent / encodeURI / URLSearchParams", async () => {
    const s = "a b&c=d/é?#+~*'()!";
    const rfc = encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
    expect([rfc, encodeURIComponent(s)]).toContain(nl(await D("url-encoder", { input: s })));
    expect(decodeURIComponent(nl(await D("url-encoder", { input: s })))).toBe(s);
    expect(nl(await D("url-encoder", { input: s, mode: "form" }))).toBe(
      sh({ "s.txt": s }, "python3", [
        "-I",
        "-c",
        "import urllib.parse as u;print(u.quote_plus(open('s.txt',encoding='utf-8').read()),end='')",
      ]),
    );
    expect(nl(await D("url-encoder", { input: "https://e.test/a b?q=é&x=1#f", mode: "uri" }))).toBe(
      encodeURI("https://e.test/a b?q=é&x=1#f"),
    );
  });
  kat(C, "url-decoder", "native decodeURIComponent / URLSearchParams", async () => {
    expect(nl(await D("url-decoder", { input: "a%20b+c%2B%C3%A9" }))).toBe(decodeURIComponent("a%20b+c%2B%C3%A9"));
    expect(nl(await D("url-decoder", { input: "a+b%2B", mode: "form" }))).toBe("a b+");
    await expect(D("url-decoder", { input: "%E9%zz" })).rejects.toThrow();
  });
  kat(C, "hash-generator", "node:crypto, zlib.crc32, BLAKE3 reference vector", async () => {
    const node: Record<string, string> = {
      md5: "md5",
      sha1: "sha1",
      sha224: "sha224",
      sha256: "sha256",
      sha384: "sha384",
      sha512: "sha512",
      "sha512-224": "sha512-224",
      "sha512-256": "sha512-256",
      "sha3-224": "sha3-224",
      "sha3-256": "sha3-256",
      "sha3-384": "sha3-384",
      "sha3-512": "sha3-512",
      blake2b: "blake2b512",
      blake2s: "blake2s256",
      ripemd160: "ripemd160",
    };
    const digest = async (algorithm: string, input: string, extra = {}) => {
      const out = await D("hash-generator", { input, algorithm, ...extra });
      return typeof out === "string" ? out.trim().split(/\s+/)[0] : out;
    };
    for (const input of ["abc", S, "x".repeat(1000)])
      for (const [name, alg] of Object.entries(node))
        expect(await digest(name, input), `${name} ${input.slice(0, 5)}`).toBe(createHash(alg).update(input).digest("hex"));
    expect(await digest("sha256", S, { encoding: "base64" })).toBe(createHash("sha256").update(S).digest("base64"));
    expect(await digest("sha1", "abc", { uppercase: true })).toBe(createHash("sha1").update("abc").digest("hex").toUpperCase());
    expect(await digest("crc32", "hello world")).toBe((crc32("hello world") >>> 0).toString(16).padStart(8, "0"));
    expect(await digest("keccak-256", "abc")).toBe("4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45");
    expect(await digest("blake3", "abc")).toBe("6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85");
  });
});

describe("generators, text and time", () => {
  kat(C, "uuid-generator", "RFC 9562 vectors and layout", async () => {
    const list = async (o: Record<string, unknown>) => ((await D("uuid-generator", o)) as string).trim().split("\n");
    expect((await list({ version: "v5", namespace: "dns", name: "www.example.com" }))[0]).toBe("2ed6657d-e927-568b-95e1-2665a8aea6a2");
    expect((await list({ version: "v3", namespace: "dns", name: "www.example.com" }))[0]).toBe("5df41881-3aed-3515-88a7-2f4a814cf09e");
    expect((await list({ version: "nil" }))[0]).toBe("00000000-0000-0000-0000-000000000000");
    for (const v of ["v1", "v4", "v7"]) {
      const ids = await list({ version: v, count: 20 });
      expect(new Set(ids).size).toBe(20);
      for (const id of ids) expect(id).toMatch(new RegExp(`^[0-9a-f]{8}-[0-9a-f]{4}-${v[1]}[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`));
    }
    const [v7] = await list({ version: "v7" });
    expect(Math.abs(parseInt(v7.replace(/-/g, "").slice(0, 12), 16) - Date.now())).toBeLessThan(5000);
    const [v1] = await list({ version: "v1" });
    const t = BigInt("0x" + v1.slice(15, 18) + v1.slice(9, 13) + v1.slice(0, 8));
    expect(Math.abs(Number(t / 10000n - 12219292800000n) - Date.now())).toBeLessThan(5000);
    expect((await list({ version: "v4", hyphens: false, uppercase: true }))[0]).toMatch(/^[0-9A-F]{32}$/);
  });
  kat(C, "password-generator", "character-class properties", async () => {
    const list = async (o: Record<string, unknown>) => ((await D("password-generator", o)) as string).trim().split("\n");
    for (const p of await list({ length: 20, count: 50 })) {
      expect(p).toHaveLength(20);
      for (const re of [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/]) expect(p).toMatch(re);
    }
    for (const p of await list({
      length: 30,
      count: 20,
      symbols: false,
      uppercase: false,
      excludeAmbiguous: true,
      excludeChars: "abc",
      beginWithLetter: true,
      noDuplicate: false,
    }))
      expect(p).toMatch(/^[d-kmnp-z][d-kmnp-z2-9]{29}$/);
    for (const p of await list({ mode: "pin", length: 6, count: 10 })) expect(p).toMatch(/^\d{6}$/);
    for (const p of await list({ length: 20, count: 10, noDuplicate: true })) expect(new Set(p).size).toBe(20);
    for (const p of await list({ mode: "passphrase", wordCount: 5, separator: "-", capitalize: false, includeNumber: false, count: 5 }))
      expect(p).toMatch(/^[a-z]+(-[a-z]+){4}$/);
    expect(new Set(await list({ length: 16, count: 100 })).size).toBe(100);
  });
  kat(C, "regex-tester", "native RegExp.matchAll and replace", async () => {
    const input = "a1 b22\nc333 B4";
    const r = await D("regex-tester", { pattern: "([a-z])(\\d+)", input, global: true, ignoreCase: true, replacement: "$2$1" });
    const text = typeof r === "string" ? r : JSON.stringify(r);
    const want = [...input.matchAll(/([a-z])(\d+)/gi)].map((m) => m[0]);
    for (const w of want) expect(text).toContain(w);
    expect(text).toMatch(new RegExp(`"(matchCount|count|matches)":\\s*${want.length}\\b`));
    expect(text).toContain(JSON.stringify(input.replace(/([a-z])(\d+)/gi, "$2$1")).slice(1, -1));
    await expect(D("regex-tester", { pattern: "(", input: "x" })).rejects.toThrow();
  });
  kat(C, "text-diff-checker", "system diff -u line counts", async () => {
    const a = "one\ntwo\nthree\nfour\n",
      b = "one\nTWO\nthree\nfour\nfive\n";
    const out: string = await D("text-diff-checker", { original: a, modified: b });
    const sys = sh({ a, b }, "sh", ["-c", "diff -u a b; true"])
      .split("\n")
      .slice(2)
      .filter((l) => /^[-+]/.test(l));
    expect(
      out
        .split("\n")
        .filter((l) => /^[-+](?![-+]{2})/.test(l))
        .sort(),
    ).toEqual(sys.sort());
    const same = await D("text-diff-checker", { original: "A  b", modified: "a b", ignoreCase: true, ignoreWhitespace: true });
    expect(String(same)).not.toMatch(/^[-+][^-+]/m);
  });
  kat(C, "case-converter", "hand conversion", async () => {
    const want: Record<string, string> = {
      camel: "helloWorldHttpServer2",
      pascal: "HelloWorldHttpServer2",
      snake: "hello_world_http_server2",
      kebab: "hello-world-http-server2",
      constant: "HELLO_WORLD_HTTP_SERVER2",
      dot: "hello.world.http.server2",
      path: "hello/world/http/server2",
      upper: "HELLO WORLD HTTPSERVER2",
      lower: "hello world httpserver2",
    };
    for (const [c, w] of Object.entries(want))
      expect(nl(await D("case-converter", { input: "hello world HTTPServer2", case: c })), c).toBe(w);
    expect(nl(await D("case-converter", { input: "one\ntwo words", case: "pascal", perLine: true }))).toBe("One\nTwoWords");
  });
  kat(C, "word-char-byte-counter", "Intl.Segmenter and Buffer.byteLength", async () => {
    const s = "Hello, world! It's 2026.\nSecond line.\n\nខ 😀";
    const r = await D("word-char-byte-counter", { input: s });
    const flat = typeof r === "string" ? r : JSON.stringify(r);
    expect(flat).toContain(String(Buffer.byteLength(s)));
    expect(flat).toMatch(new RegExp(`"characters":\\s*${[...s].length}\\b|Characters[^0-9]*${[...s].length}\\b`, "i"));
    expect(flat).toMatch(/"lines":\s*4\b|Lines[^0-9]*4\b/i);
  });
  kat(C, "lorem-ipsum-generator", "requested counts", async () => {
    const gen = async (o: Record<string, unknown>) => ((await D("lorem-ipsum-generator", o)) as string).trim();
    expect((await gen({ unit: "words", count: 17 })).split(/\s+/)).toHaveLength(17);
    expect((await gen({ unit: "paragraphs", count: 4 })).split(/\n\s*\n/)).toHaveLength(4);
    expect((await gen({ unit: "sentences", count: 6 })).match(/\./g)).toHaveLength(6);
    expect(await gen({ unit: "words", count: 5, startWithLorem: true })).toMatch(/^Lorem ipsum dolor sit amet/i);
    expect(JSON.parse(await gen({ unit: "words", count: 3, format: "json" }))).toBeTruthy();
    expect(await gen({ seed: 7 })).toBe(await gen({ seed: 7 }));
  });
  kat(C, "unix-timestamp-converter", "native Date and Intl", async () => {
    const flat = async (o: Record<string, unknown>) => {
      const r = await D("unix-timestamp-converter", o);
      return typeof r === "string" ? r : JSON.stringify(r);
    };
    for (const [input, unit] of [
      ["1700000000", "auto"],
      ["1700000000000", "auto"],
      ["1700000000000000", "us"],
    ])
      expect(await flat({ input, unit })).toContain("2023-11-14T22:13:20");
    const kh = await flat({ input: "1700000000", timezone: "+07:00" });
    expect(kh).toContain("2023-11-15");
    expect(kh).toContain("05:13:20");
    expect(await flat({ input: "2024-02-29T00:00:00Z" })).toContain(String(Date.UTC(2024, 1, 29) / 1000));
    expect(await flat({ input: "-1", unit: "s" })).toContain("1969-12-31T23:59:59");
    await expect(D("unix-timestamp-converter", { input: "abc" })).rejects.toThrow();
  });
  kat(C, "cron-expression-parser", "hand-computed calendar (2026)", async () => {
    const next = async (input: string) => {
      const r = await D("cron-expression-parser", { input, count: 3, startFrom: "2026-01-01T00:00:00Z" });
      return (typeof r === "string" ? r : JSON.stringify(r)).match(/20\d\d-\d\d-\d\d[T ]\d\d:\d\d/g)!.map((x) => x.replace(" ", "T"));
    };
    expect((await next("0 0 29 2 *")).filter((x) => x.includes("-02-29"))).toHaveLength(3);
    const has = async (expr: string, want: string[]) =>
      expect((await next(expr)).filter((x) => x !== "2026-01-01T00:00" || want.includes(x)).slice(0, 3), expr).toEqual(want);
    await has("*/15 9 * * 1-5", ["2026-01-01T09:00", "2026-01-01T09:15", "2026-01-01T09:30"]);
    await has("0 0 29 2 *", ["2028-02-29T00:00", "2032-02-29T00:00", "2036-02-29T00:00"]);
    await has("30 6 13 * 5", ["2026-01-02T06:30", "2026-01-09T06:30", "2026-01-13T06:30"]);
    await has("0 12 * jan sun", ["2026-01-04T12:00", "2026-01-11T12:00", "2026-01-18T12:00"]);
    await expect(D("cron-expression-parser", { input: "61 * * * *" })).rejects.toThrow();
  });
});
