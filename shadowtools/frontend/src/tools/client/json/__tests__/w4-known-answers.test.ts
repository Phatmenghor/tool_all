/* JSON tools against independent oracles: RFC vectors, native JSON/Buffer/URLSearchParams, hand-worked results. */
import { describe, expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const C = "json-tools" as const;
const J = (slug: string, input: string, extra: Record<string, unknown> = {}) => run(C, slug, { input, ...extra });
const O = async (slug: string, value: unknown, extra: Record<string, unknown> = {}) => J(slug, JSON.stringify(value), extra);
const P = async (slug: string, value: unknown, extra: Record<string, unknown> = {}) => JSON.parse(await O(slug, value, extra));

const DOC = { b: 1, a: [true, null, 'x\n"y"', -2.5e3], é: "ខ្មែរ 😀", n: { z: 0 } };
const BAD = ['{"a":1,}', "[1 2]", "{'a':1}", '{"a":01}', '"\u0001"', "", "[1]x", "NaN"];

describe("parse, format, minify", () => {
  for (const slug of ["json-beautifier", "json-editor"])
    kat(C, slug, "native JSON.stringify/parse", async () => {
      expect((await O(slug, DOC, { indent: "4" })).trimEnd()).toBe(JSON.stringify(DOC, null, 4));
      for (const bad of BAD) await expect(J(slug, bad), bad).rejects.toThrow();
    });
  kat(C, "json-validator", "RFC 8259 accept/reject list", async () => {
    expect(await J("json-validator", ' {"a":[1.5e+3,-0,"\\u00e9"]} ')).toMatch(/^Valid JSON\nType: object[\s\S]*Keys: 1\nDepth: 3/);
    for (const bad of BAD.filter((x) => x !== "")) expect(await J("json-validator", bad), bad).toMatch(/^Invalid JSON/);
    expect(await J("json-validator", '{\n  "a": 1,\n}')).toContain("line 3, col");
    await expect(J("json-validator", "")).rejects.toThrow();
  });
  kat(C, "json-repair", "native JSON.parse of repaired text", async () => {
    expect(JSON.parse(await J("json-repair", "{a: 'x', b: [1,2,], // c\n}"))).toEqual({ a: "x", b: [1, 2] });
    expect(JSON.parse(await J("json-repair", '{"a": True, "b": None'))).toEqual({ a: true, b: null });
  });
  kat(C, "json-escape", "native JSON.stringify", async () => {
    const s = 'a"b\\c\n\t\u0001 é';
    expect((await J("json-escape", s)).replace(/\n$/, "")).toBe(JSON.stringify(s).slice(1, -1));
    expect((await J("json-escape", s, { quotes: true })).replace(/\n$/, "")).toBe(JSON.stringify(s));
  });
  kat(C, "json-unescape", "native JSON.stringify inverse", async () => {
    const s = 'a"b\\c\té😀';
    expect((await J("json-unescape", JSON.stringify(s).slice(1, -1))).replace(/\n$/, "")).toBe(s);
    await expect(J("json-unescape", "bad \\q")).rejects.toThrow();
  });
  kat(C, "json-stringify", "native double JSON.stringify", async () => {
    expect((await O("json-stringify", DOC, { mode: "literal" })).trimEnd()).toBe(JSON.stringify(JSON.stringify(DOC)));
    expect((await O("json-stringify", DOC, { mode: "string" })).trimEnd()).toBe(JSON.stringify(DOC));
  });
  kat(C, "json-parse", "native JSON round trip", async () => {
    expect(JSON.parse(await J("json-parse", JSON.stringify(JSON.stringify(DOC))))).toEqual(DOC);
  });
  kat(C, "json-sort-keys", "hand sorted", async () => {
    const v = { b: { d: 1, c: 2 }, a: [{ y: 1, x: 2 }] };
    expect((await O("json-sort-keys", v)).trim()).toBe(JSON.stringify({ a: [{ x: 2, y: 1 }], b: { c: 2, d: 1 } }, null, 2));
    expect(Object.keys(await P("json-sort-keys", v, { order: "desc" }))).toEqual(["b", "a"]);
  });
  kat(C, "json-sort-array", "hand sorted", async () => {
    expect(await P("json-sort-array", [10, 9, 100, 1])).toEqual([1, 9, 10, 100]);
    expect(
      await P(
        "json-sort-array",
        [
          { n: "b", v: 2 },
          { n: "a", v: 10 },
        ],
        { by: "v", order: "desc" },
      ),
    ).toEqual([
      { n: "a", v: 10 },
      { n: "b", v: 2 },
    ]);
  });
  kat(C, "json-remove-duplicates", "hand dedup", async () => {
    expect(await P("json-remove-duplicates", [1, "1", 1, { a: 1, b: 2 }, { b: 2, a: 1 }, null, null])).toEqual([
      1,
      "1",
      { a: 1, b: 2 },
      null,
    ]);
    expect(await P("json-remove-duplicates", [{ id: 1, v: 1 }, { id: 1, v: 2 }, { id: 2 }], { by: "id" })).toEqual([
      { id: 1, v: 1 },
      { id: 2 },
    ]);
  });
  kat(C, "json-remove-null-values", "hand result", async () => {
    expect(await P("json-remove-null-values", { a: null, b: { c: null, d: 0, e: "" }, f: [null, 1] }, { arrays: true })).toEqual({
      b: { d: 0, e: "" },
      f: [1],
    });
    expect(await P("json-remove-null-values", { f: [null, 1] })).toEqual({ f: [null, 1] });
  });
  kat(C, "json-remove-empty-fields", "hand result", async () => {
    expect(await P("json-remove-empty-fields", { a: "", b: {}, c: [], d: 0, e: false, f: { g: "" }, h: "x" })).toEqual({
      d: 0,
      e: false,
      h: "x",
    });
  });
  kat(C, "json-merge", "hand result", async () => {
    const a = JSON.stringify({ a: 1, o: { x: 1 }, l: [1, 2] });
    const b = JSON.stringify({ b: 2, o: { y: 2 }, l: [2, 3] });
    expect(JSON.parse(await J("json-merge", a, { input2: b }))).toEqual({ a: 1, b: 2, o: { x: 1, y: 2 }, l: [2, 3] });
    expect(JSON.parse(await J("json-merge", a, { input2: b, arrays: "concat" })).l).toEqual([1, 2, 2, 3]);
    expect(JSON.parse(await J("json-merge", a, { input2: b, arrays: "union" })).l).toEqual([1, 2, 3]);
  });
  kat(C, "json-flatten", "hand result", async () => {
    expect(await P("json-flatten", { a: { b: [1, { c: 2 }] }, d: {} })).toEqual({ "a.b.0": 1, "a.b.1.c": 2, d: {} });
  });
  kat(C, "json-unflatten", "hand result", async () => {
    expect(await P("json-unflatten", { "a.b.0": 1, "a.b.1.c": 2 })).toEqual({ a: { b: [1, { c: 2 }] } });
    const proto = await J("json-unflatten", '{"__proto__.polluted":1}').catch(() => "");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(typeof proto).toBe("string");
  });
  kat(C, "json-key-renamer", "hand result", async () => {
    expect(await P("json-key-renamer", { a: 1, n: [{ a: 2, b: 3 }] }, { map: "a=x" })).toEqual({ x: 1, n: [{ x: 2, b: 3 }] });
  });
  kat(C, "json-case-converter", "hand result", async () => {
    const v = { first_name: { "Last Name": 1 }, userID: 2 };
    expect(await P("json-case-converter", v)).toEqual({ firstName: { lastName: 1 }, userId: 2 });
    expect(await P("json-case-converter", v, { style: "snake" })).toEqual({ first_name: { last_name: 1 }, user_id: 2 });
    expect(await P("json-case-converter", v, { style: "constant" })).toEqual({ FIRST_NAME: { LAST_NAME: 1 }, USER_ID: 2 });
  });
  kat(C, "json-filter", "hand result", async () => {
    const v = [{ a: 1, b: 2, c: 3 }];
    expect(await P("json-filter", v, { keys: "a,c" })).toEqual([{ a: 1, c: 3 }]);
    expect(await P("json-filter", v, { keys: "a", mode: "remove" })).toEqual([{ b: 2, c: 3 }]);
  });
  kat(C, "json-array-to-object", "hand result", async () => {
    expect(await P("json-array-to-object", [{ id: 7, v: "a" }, { id: 8 }])).toEqual({ "7": { id: 7, v: "a" }, "8": { id: 8 } });
  });
  kat(C, "json-object-to-array", "native Object.entries/values/keys", async () => {
    const v = { x: { n: 1 }, y: 2 };
    expect(await P("json-object-to-array", v, { mode: "values" })).toEqual(Object.values(v));
    expect(await P("json-object-to-array", v, { mode: "keys" })).toEqual(Object.keys(v));
    const e = await P("json-object-to-array", v, { mode: "entries" });
    expect(e.length).toBe(2);
    expect(e[1].key).toBe("y");
    expect(e[1].value).toBe(2);
  });
  kat(C, "json-array-pagination", "hand slice", async () => {
    const r = await P(
      "json-array-pagination",
      Array.from({ length: 25 }, (_, i) => i),
      { page: 3, pageSize: 10, meta: false },
    );
    expect(Array.isArray(r) ? r : (r.data ?? r.items)).toEqual([20, 21, 22, 23, 24]);
  });
  kat(C, "json-array-group-by", "hand groups", async () => {
    const v = [
      { city: "a", n: 1 },
      { city: "b", n: 2 },
      { city: "a", n: 3 },
    ];
    expect(await P("json-array-group-by", v, { key: "city" })).toEqual({ a: [v[0], v[2]], b: [v[1]] });
  });
  kat(C, "json-array-filter", "native Array.filter", async () => {
    const v = [
      { p: 5, c: "a" },
      { p: 15, c: "a" },
      { p: 20, c: "b" },
    ];
    expect(await P("json-array-filter", v, { condition: 'p > 10 && c == "a"' })).toEqual(v.filter((x) => x.p > 10 && x.c === "a"));
    expect(await P("json-array-filter", v, { condition: "p <= 5 || c == 'b'" })).toEqual(v.filter((x) => x.p <= 5 || x.c === "b"));
  });
  kat(C, "json-array-aggregator", "hand arithmetic", async () => {
    const r = JSON.stringify(
      await O("json-array-aggregator", [{ price: 2 }, { price: 4 }, { price: 12 }], {
        field: "price",
        operations: "count,sum,avg,min,max",
      }),
    );
    for (const [k, v] of Object.entries({ count: 3, sum: 18, avg: 6, min: 2, max: 12 }))
      expect(r).toMatch(new RegExp(`${k}[\\\\"]*:\\s*${v}\\b`));
  });
});

describe("queries and patches (RFC vectors)", () => {
  /* RFC 6901 section 5 */
  const PTR = { foo: ["bar", "baz"], "": 0, "a/b": 1, "c%d": 2, "e^f": 3, "g|h": 4, "i\\j": 5, 'k"l': 6, " ": 7, "m~n": 8 };
  const VEC: [string, unknown][] = [
    ["/foo", ["bar", "baz"]],
    ["/foo/0", "bar"],
    ["/", 0],
    ["/a~1b", 1],
    ["/c%d", 2],
    ["/e^f", 3],
    ["/g|h", 4],
    ["/i\\j", 5],
    ['/k"l', 6],
    ["/ ", 7],
    ["/m~0n", 8],
  ];
  kat(C, "json-pointer-tester", "RFC 6901 section 5", async () => {
    for (const [pointer, want] of VEC) {
      const out = await O("json-pointer-tester", PTR, { pointer });
      const got = typeof out === "string" ? JSON.parse(out) : out;
      expect(got && typeof got === "object" && "value" in got ? got.value : got, pointer).toEqual(want);
    }
    await expect(O("json-pointer-tester", PTR, { pointer: "/nope" })).rejects.toThrow();
  });
  /* RFC 6902 appendix A */
  const PATCH: [object, object[], unknown][] = [
    [{ foo: "bar" }, [{ op: "add", path: "/baz", value: "qux" }], { baz: "qux", foo: "bar" }],
    [{ foo: ["bar", "baz"] }, [{ op: "add", path: "/foo/1", value: "qux" }], { foo: ["bar", "qux", "baz"] }],
    [{ baz: "qux", foo: "bar" }, [{ op: "remove", path: "/baz" }], { foo: "bar" }],
    [{ foo: ["bar", "qux", "baz"] }, [{ op: "remove", path: "/foo/1" }], { foo: ["bar", "baz"] }],
    [{ baz: "qux", foo: "bar" }, [{ op: "replace", path: "/baz", value: "boo" }], { baz: "boo", foo: "bar" }],
    [
      { foo: { bar: "baz", waldo: "fred" }, qux: { corge: "grault" } },
      [{ op: "move", from: "/foo/waldo", path: "/qux/thud" }],
      { foo: { bar: "baz" }, qux: { corge: "grault", thud: "fred" } },
    ],
    [{ foo: ["all", "grass", "cows", "eat"] }, [{ op: "move", from: "/foo/1", path: "/foo/3" }], { foo: ["all", "cows", "eat", "grass"] }],
    [{ foo: "bar" }, [{ op: "add", path: "/child", value: { grandchild: {} } }], { foo: "bar", child: { grandchild: {} } }],
    [{ foo: ["bar"] }, [{ op: "add", path: "/foo/-", value: ["abc", "def"] }], { foo: ["bar", ["abc", "def"]] }],
    [{ "/": 9, "~1": 10 }, [{ op: "test", path: "/~01", value: 10 }], { "/": 9, "~1": 10 }],
  ];
  const FAILS: [object, object[]][] = [
    [{ baz: "qux" }, [{ op: "test", path: "/baz", value: "bar" }]],
    [{ foo: "bar" }, [{ op: "add", path: "/baz/bat", value: "qux" }]],
    [{ "/": 9, "~1": 10 }, [{ op: "test", path: "/~01", value: "10" }]],
  ];
  kat(C, "json-patch-apply", "RFC 6902 appendix A", async () => {
    for (const [doc, patch, want] of PATCH)
      expect(await P("json-patch-apply", doc, { patch: JSON.stringify(patch) }), JSON.stringify(patch)).toEqual(want);
    for (const [doc, patch] of FAILS)
      await expect(O("json-patch-apply", doc, { patch: JSON.stringify(patch) }), JSON.stringify(patch)).rejects.toThrow();
  });
  kat(C, "json-patch-generator", "RFC 6902 round trip with a second applier", async () => {
    const apply = (doc: any, ops: any[]) => {
      const root = { r: structuredClone(doc) } as any;
      for (const op of ops) {
        const parts = [
          "r",
          ...op.path
            .split("/")
            .slice(1)
            .map((s: string) => s.replace(/~1/g, "/").replace(/~0/g, "~")),
        ];
        const last = parts.pop()!;
        const at = parts.reduce((o: any, k: string) => o[k], root);
        if (op.op === "remove") Array.isArray(at) ? at.splice(Number(last), 1) : delete at[last];
        else if (op.op === "add" && Array.isArray(at)) at.splice(last === "-" ? at.length : Number(last), 0, op.value);
        else if (op.op === "add" || op.op === "replace") at[last] = op.value;
        else throw new Error(`unexpected op ${op.op}`);
      }
      return root.r;
    };
    const pairs: [unknown, unknown][] = [
      [
        { a: 1, b: [1, 2, 3], "x/y~": { c: true } },
        { a: 2, b: [1, 3], "x/y~": {}, d: null },
      ],
      [
        [1, 2, 3, 4],
        [4, 3],
      ],
      [[], [1, { a: 1 }]],
      [{ a: [{ b: 1 }] }, [1]],
    ];
    for (const [a, b] of pairs) {
      const ops = JSON.parse(await J("json-patch-generator", JSON.stringify(a), { input2: JSON.stringify(b) }));
      expect(apply(a, ops), JSON.stringify(ops)).toEqual(b);
    }
  });
  /* RFC 7386 appendix A */
  const MERGE: [string, string, string][] = [
    ['{"a":"b"}', '{"a":"c"}', '{"a":"c"}'],
    ['{"a":"b"}', '{"b":"c"}', '{"a":"b","b":"c"}'],
    ['{"a":"b"}', '{"a":null}', "{}"],
    ['{"a":"b","b":"c"}', '{"a":null}', '{"b":"c"}'],
    ['{"a":["b"]}', '{"a":"c"}', '{"a":"c"}'],
    ['{"a":"c"}', '{"a":["b"]}', '{"a":["b"]}'],
    ['{"a":{"b":"c"}}', '{"a":{"b":"d","c":null}}', '{"a":{"b":"d"}}'],
    ['{"a":[{"b":"c"}]}', '{"a":[1]}', '{"a":[1]}'],
    ['["a","b"]', '["c","d"]', '["c","d"]'],
    ['{"a":"b"}', '["c"]', '["c"]'],
    ['{"a":"foo"}', "null", "null"],
    ['{"a":"foo"}', '"bar"', '"bar"'],
    ['{"e":null}', '{"a":1}', '{"e":null,"a":1}'],
    ["[1,2]", '{"a":"b","c":null}', '{"a":"b"}'],
    ["{}", '{"a":{"bb":{"ccc":null}}}', '{"a":{"bb":{}}}'],
  ];
  kat(C, "json-merge-patch", "RFC 7386 appendix A", async () => {
    for (const [doc, patch, want] of MERGE)
      expect(JSON.parse(await J("json-merge-patch", doc, { patch })), `${doc} ${patch}`).toEqual(JSON.parse(want));
  });
  /* RFC 9535 section 1.5 bookstore */
  const STORE = {
    store: {
      book: [
        { author: "Nigel Rees", price: 8.95 },
        { author: "Evelyn Waugh", price: 12.99 },
        { author: "Herman Melville", price: 8.99, isbn: "x" },
        { author: "J. R. R. Tolkien", price: 22.99, isbn: "y" },
      ],
      bicycle: { color: "red", price: 399 },
    },
  };
  const PATHS: [string, unknown[]][] = [
    ["$.store.book[*].author", ["Nigel Rees", "Evelyn Waugh", "Herman Melville", "J. R. R. Tolkien"]],
    ["$..author", ["Nigel Rees", "Evelyn Waugh", "Herman Melville", "J. R. R. Tolkien"]],
    ["$..book[2].author", ["Herman Melville"]],
    ["$..book[-1].author", ["J. R. R. Tolkien"]],
    ["$..book[0,1].author", ["Nigel Rees", "Evelyn Waugh"]],
    ["$..book[:2].author", ["Nigel Rees", "Evelyn Waugh"]],
    ["$..book[?@.isbn].author", ["Herman Melville", "J. R. R. Tolkien"]],
    ["$..book[?@.price<10].author", ["Nigel Rees", "Herman Melville"]],
    ["$.store.book[::-1].price", [22.99, 8.99, 12.99, 8.95]],
  ];
  for (const slug of ["jsonpath-tester", "json-query-editor"])
    kat(C, slug, "RFC 9535 bookstore examples", async () => {
      for (const [query, want] of PATHS) expect(await P(slug, STORE, { query }), query).toEqual(want);
    });
  kat(C, "jmespath-tester", "jmespath.org specification examples", async () => {
    expect(
      await P(
        "jmespath-tester",
        {
          people: [
            { age: 20, name: "Bob" },
            { age: 30, name: "Fred" },
            { age: 25, name: "George" },
          ],
        },
        { query: "people[?age > `20`].name" },
      ),
    ).toEqual(["Fred", "George"]);
    expect(await P("jmespath-tester", { a: { b: { c: [{ d: [0, [1, 2]] }] } } }, { query: "a.b.c[0].d[1][0]" })).toBe(1);
    expect(await P("jmespath-tester", [0, 1, 2, 3, 4, 5], { query: "[::2]" })).toEqual([0, 2, 4]);
  });
  kat(C, "json-expression-evaluator", "hand arithmetic", async () => {
    const out = await O(
      "json-expression-evaluator",
      { accounts: [{ amount: 500 }, { amount: 2000000 }] },
      { expression: "sum(accounts.amount) / 2" },
    );
    expect(String(typeof out === "string" ? out : JSON.stringify(out))).toContain("1000250");
  });
  kat(C, "json-canonicalizer", "RFC 8785 section 3.2", async () => {
    const input =
      '{"numbers":[333333333.33333329,1E30,4.50,2e-3,0.000000000000000000000000001],"string":"\\u20ac$\\u000F\\u000aA\'\\u0042\\u0022\\u005c\\\\\\"\\/","literals":[null,true,false]}';
    const want =
      '{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],"string":"€$\\u000f\\nA\'B\\"\\\\\\\\\\"/"}';
    expect((await J("json-canonicalizer", input)).replace(/\n$/, "")).toBe(want);
  });
});
