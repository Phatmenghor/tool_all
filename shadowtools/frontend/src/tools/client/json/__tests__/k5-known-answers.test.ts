import { Buffer } from "node:buffer";
import { describe, expect, it } from "vitest";
import { JSON_ENGINES } from "..";
import { FileOut, TextOut } from "../../shared/report";

async function run(slug: string, options: Record<string, unknown>) {
  return JSON_ENGINES[slug]({ text: "", options });
}
async function text(slug: string, options: Record<string, unknown>) {
  const result = await run(slug, options);
  expect(result).toBeInstanceOf(TextOut);
  return result as TextOut;
}

describe("K5 JSON known answers", () => {
  it.each([
    ["json-viewer", '{"open":true}', "open: boolean  true"],
    ["json-tree-viewer", "[null]", "[0]: null  null"],
    ["json-table-viewer", '[{"qty":12},{"qty":2}]', "Rows 1-1 of 2 (page 1 of 2)"],
    ["json-compare", '{"old":1}', "- $.old: 1"],
    ["json-diff", '{"count":1}', "~ $.count: 1 -> 2"],
    ["json-split", "[14,25,36]", "// part-2\n[\n  36\n]"],
    ["json-structure-analyzer", "[true,false]", "boolean x2"],
    ["json-statistics", '[null,{"on":true}]', "Total values: 4"],
    ["json-key-counter", '[{"x":1},{"x":2}]', "     2  x"],
    ["json-array-counter", '{"a":[[1,2],[]]}', "Items in total: 4"],
    ["json-depth-calculator", '{"a":[{}]}', "Deepest value at: $.a[0]"],
  ])("%s reports a manually calculated result", async (slug, input, expected) => {
    const output = await text(slug, { input, input2: slug === "json-compare" ? "{}" : '{"count":2}', size: 2, sortBy: "qty", pageSize: 1 });
    expect(output.text).toContain(expected);
    if (slug === "json-table-viewer") expect(output.text.split("\n")[2]?.trim()).toBe("2");
  });

  it.each([
    ["json-search-replace", '{"x":"a.b ab A.B"}', { find: "a.b", replace: "z" }, { x: "z ab z" }],
    ["json-mask-sensitive-data", '{"password":"abcdefgh","label":"public"}', {}, { password: "ab****gh", label: "public" }],
    ["json-key-extractor", '[{"sku":3,"a.b":{"key":4}}]', {}, ["[0].sku", '[0]["a.b"]', '[0]["a.b"].key']],
    ["json-value-extractor", '{"x":[0,false,null,""]}', {}, [0, false, null, ""]],
    [
      "json-redactor",
      '{"customer":{"email":"x"},"email":"public"}',
      { fields: "customer.email", action: "remove" },
      { customer: {}, email: "public" },
    ],
    ["json-data-generator", "", { fields: "row:id", count: 3 }, [{ row: 1 }, { row: 2 }, { row: 3 }]],
    [
      "json-random-data-generator",
      '{"productId":3,"nullable":null}',
      { count: 2 },
      [
        { productId: 1, nullable: null },
        { productId: 2, nullable: null },
      ],
    ],
  ])("%s emits the expected JSON values", async (slug, input, options, expected) => {
    const result = await text(slug, { input, ...options });
    expect(JSON.parse(result.text)).toEqual(expected);
  });

  it("json-anonymizer gives one consistent pseudonym and retains unrelated fields", async () => {
    const { text: result } = await text("json-anonymizer", {
      input: '[{"contact":"alice@example.net","id":1},{"contact":"alice@example.net","id":2}]',
      fields: "contact",
    });
    const rows = JSON.parse(result);
    expect(rows.map((row: { id: number }) => row.id)).toEqual([1, 2]);
    expect(rows[0].contact).toMatch(/^user_[0-9a-z]+@example\.com$/);
    expect(rows[1].contact).toBe(rows[0].contact);
  });

  it("json-size-calculator measures UTF-8 bytes for large input", async () => {
    const input = JSON.stringify({ label: "é🙂".repeat(2048) }, null, 2);
    const { meta } = await text("json-size-calculator", { input });
    expect(meta).toMatchObject({
      bytes: Buffer.byteLength(input),
      minifiedBytes: Buffer.byteLength(JSON.stringify(JSON.parse(input))),
    });
  });

  it("json-graph-viewer renders the correct SVG nodes and connecting edges", async () => {
    const result = await run("json-graph-viewer", { input: '{"order":[7,"x&y"]}' });
    expect(result).toBeInstanceOf(FileOut);
    const svg = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsText((result as FileOut).blob);
    });
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    expect(Array.from(doc.querySelectorAll("text"), (node) => node.textContent)).toEqual(["root {1}", "order [2]", "0: 7", '1: "x&y"']);
    expect(doc.querySelectorAll("path")).toHaveLength(3);
  });

  it("json-compare and json-diff use own keys when comparing objects", async () => {
    const removed = await text("json-compare", { input: '{"toString":"old"}', input2: "{}" });
    expect(removed.text).toContain('- $.toString: "old"');
    const added = await text("json-diff", { input: "{}", input2: '{"constructor":5}' });
    expect(added.text).toContain("+ $.constructor: 5");
  });

  it("json-value-extractor ignores inherited keys but preserves explicitly supplied keys", async () => {
    const out = await text("json-value-extractor", { input: '[{},{"toString":"yes"}]', key: "toString" });
    expect(JSON.parse(out.text)).toEqual(["yes"]);
  });

  it("json-key-extractor distinguishes an empty container from malformed or missing input", async () => {
    expect(JSON.parse((await text("json-key-extractor", { input: "{}" })).text)).toEqual([]);
    await expect(run("json-key-extractor", { input: "[" })).rejects.toThrow();
    await expect(run("json-key-extractor", { input: "" })).rejects.toThrow();
  });
});
