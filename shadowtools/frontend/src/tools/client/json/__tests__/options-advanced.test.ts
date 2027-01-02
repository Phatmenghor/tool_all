import { expect, it } from "vitest";
import { Opts } from "../../shared/opts";
import { ADVANCED_TOOLS } from "../advanced";

async function run(slug: string, input: unknown, options: Record<string, unknown>) {
  const result = ADVANCED_TOOLS[slug](new Opts({ input: JSON.stringify(input), ...options }));
  return "text" in result ? result.text : result.blob.text();
}
function check(slug: string, input: unknown, base: Record<string, unknown>, name: string, value: unknown = true, def: unknown = false) {
  return async () => {
    const original = await run(slug, input, base);
    expect(await run(slug, input, { ...base, [name]: def })).toBe(original);
    const changed = await run(slug, input, { ...base, [name]: value });
    expect(changed).not.toBe(original);
    return changed;
  };
}
for (const slug of ["jsonpath-tester", "jmespath-tester", "json-query-editor"])
  it(slug + " limit", async () => expect(JSON.parse(await check(slug, [1, 2], { query: "$[*]" }, "limit", 1, 0)())).toEqual([1]));
it("unwrap", async () => expect(JSON.parse(await check("jsonpath-tester", [1], { query: "$[*]" }, "unwrap")())).toBe(1));
it("missing pointer", async () => {
  await expect(run("json-pointer-tester", {}, { pointer: "/x", missingAsNull: false })).rejects.toThrow();
  expect(JSON.parse(await run("json-pointer-tester", {}, { pointer: "/x", missingAsNull: true }))).toBeNull();
});
it("per item", async () =>
  expect(JSON.parse(await check("json-expression-evaluator", [{ x: 1 }, { x: 2 }], { expression: "x" }, "perItem")())).toEqual([1, 2]));
it("guard patch", async () => {
  const patch = await check("json-patch-generator", { x: 1 }, { input2: '{"x":2}' }, "testOriginal")();
  expect(JSON.parse(patch)[0]).toEqual({ op: "test", path: "", value: { x: 1 } });
  await expect(run("json-patch-apply", { x: 3 }, { patch })).rejects.toThrow();
});
for (const slug of ["patch-apply", "merge-patch", "tree-viewer", "viewer", "graph-viewer", "table-viewer"])
  it(slug + " sort", async () => {
    const s = await check("json-" + slug, [{ zz: 1, aa: 2 }], { patch: slug === "patch-apply" ? "[]" : '[{"zz":1,"aa":2}]' }, "sortKeys")();
    expect(s.indexOf("aa")).toBeGreaterThanOrEqual(0);
    expect(s.indexOf("aa")).toBeLessThan(s.indexOf("zz"));
  });
for (const slug of ["compare", "diff"])
  it(slug + " full", async () =>
    expect(await check("json-" + slug, { x: "a".repeat(100) }, { input2: "{}" }, "fullValues")()).toContain("a".repeat(100)),
  );
for (const slug of ["data-generator", "random-data-generator"])
  it(slug + " IDs", async () =>
    expect(JSON.parse(await check("json-" + slug, { id: 1 }, { fields: "id:id", count: 2 }, "startId", 7, 1)())).toEqual([
      { id: 7 },
      { id: 8 },
    ]),
  );
for (const slug of ["redactor", "anonymizer"])
  it(slug + " case", async () => {
    const r = JSON.parse(await check("json-" + slug, { X: "abc", x: "abc" }, { fields: "x" }, "caseSensitive")());
    expect(r.X).toBe("abc");
    expect(r.x).not.toBe("abc");
  });
it("page", async () =>
  expect(JSON.parse(await check("json-array-pagination", [1, 2], { pageSize: 1, meta: false }, "reverse")())).toEqual([2]));
it("groups", async () =>
  expect(JSON.parse(await check("json-array-group-by", [{}, { x: null }, { x: 1 }], { key: "x", output: "counts" }, "skipNull")())).toEqual(
    { "1": 1 },
  ));
it("filter", async () =>
  expect(JSON.parse(await check("json-array-filter", [{ x: 1 }, { x: 2 }], { condition: "x > 1" }, "invert")())).toEqual([{ x: 1 }]));
it("aggregate", async () =>
  expect(
    JSON.parse(await check("json-array-aggregator", [{ x: "2" }, { x: 1 }], { field: "x", operations: "sum" }, "numericStrings")()),
  ).toEqual({ sum: 3 }));
