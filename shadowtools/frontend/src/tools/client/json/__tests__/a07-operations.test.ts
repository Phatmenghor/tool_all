import { Buffer } from "node:buffer";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "json-tools";
const runJson = (slug: string, input: string, options: Record<string, unknown> = {}) => run(category, slug, { input, ...options });

for (const slug of ["json-viewer", "json-tree-viewer"]) {
  kat(category, slug, "Hand-mapped JSON tree", async () => {
    expect(await runJson(slug, '{"rows":[null,false]}')).toBe(
      "$: object {1}\n└─ rows: array [2]\n   ├─ [0]: null  null\n   └─ [1]: boolean  false\n",
    );
  });
}

kat(category, "json-table-viewer", "Hand-sorted numeric rows", async () => {
  const result: string = await runJson("json-table-viewer", '[{"n":10},{"n":-2},{"n":1}]', {
    sortBy: "n",
    pageSize: 2,
  });
  expect(
    result
      .trim()
      .split("\n")
      .map((line) => line.trimEnd()),
  ).toEqual(["n", "--", "-2", "1", "", "Rows 1-2 of 3 (page 1 of 2)"]);
});

for (const slug of ["json-compare", "json-diff"]) {
  kat(category, slug, "Hand-compared additions removals and edits", async () => {
    const result: string = await runJson(slug, '{"old":null,"list":[false,2]}', { input2: '{"list":[true,2],"new":"é"}' });
    const changes = ["- $.old: null", "~ $.list[0]: false -> true", '+ $.new: "é"'];
    expect(result.trim().split("\n")).toEqual(
      slug === "json-diff" ? changes : ["Differences: 3  (added 1, removed 1, changed 1)", "", ...changes],
    );
  });
}

kat(category, "json-split", "Hand-partitioned array and native JSON.parse", async () => {
  const result: string = await runJson("json-split", '[false,null,"é",{"n":2},0]', { size: 2 });
  const chunks = result
    .trim()
    .split(/(?:^|\n\n)\/\/ part-\d+\n/)
    .slice(1);
  expect(chunks.map((chunk) => JSON.parse(chunk))).toEqual([[false, null], ["é", { n: 2 }], [0]]);
});

kat(category, "json-size-calculator", "Node Buffer UTF-8 and native JSON", async () => {
  const input = '{ "text": "é🙂", "items": [ 0, false ] }';
  const data = JSON.parse(input);
  const result = await runJson("json-size-calculator", input);
  expect(result).toContain(`(${Buffer.byteLength(input)} bytes)\n`);
  expect(result).toContain(`(${Buffer.byteLength(JSON.stringify(data))} bytes)\n`);
  expect(result).toContain(`(${Buffer.byteLength(JSON.stringify(data, null, 2))} bytes)\n`);
});

const nested = '{"items":[{"id":1},{"id":2}],"empty":[],"enabled":false,"title":"é","none":null}';
const reports: [string, string[]][] = [
  [
    "json-statistics",
    [
      "Total values: 10",
      "Objects: 3",
      "Arrays: 2",
      "Keys: 7",
      "Strings: 1",
      "Numbers: 2",
      "Booleans: 1",
      "Null values: 1",
      "Maximum depth: 4",
    ],
  ],
  ["json-key-counter", ["Total keys: 7", "Different key names: 6", "     2  id"]],
  ["json-array-counter", ["Arrays found: 2", "Items in total: 2", "     2  $.items", "     0  $.empty"]],
  ["json-depth-calculator", ["Maximum depth: 4", "Deepest value at: $.items[1].id"]],
];

for (const [slug, expected] of reports) {
  kat(category, slug, "Hand-counted nested fixture", async () => {
    const result: string = await runJson(slug, nested);
    for (const line of expected) expect(result.split("\n")).toContain(line);
  });
}

kat(category, "json-structure-analyzer", "Hand-mapped paths and type counts", async () => {
  const result: string = await runJson("json-structure-analyzer", '{"rows":[1,2,false,null]}');
  expect(
    result
      .trimEnd()
      .split("\n")
      .map((line) => line.replace(/ {2,}/g, " ")),
  ).toEqual(["Path Types", "$ object", "rows array", "rows[] number x2 | boolean | null"]);
});

const transformations: [string, string, Record<string, unknown>, unknown][] = [
  ["json-search-replace", '{"a.b":["A.B","ab",3]}', { find: "a.b", replace: "$1", where: "both" }, { $1: ["$1", "ab", 3] }],
  ["json-mask-sensitive-data", '{"token":"12345678","label":"open"}', {}, { token: "12****78", label: "open" }],
  ["json-key-extractor", '{"rows":[{"a.b":2}]}', {}, ["rows", 'rows[0]["a.b"]']],
  ["json-value-extractor", '{"rows":[[],{"x":0},false,"",null]}', {}, [0, false, "", null]],
  [
    "json-redactor",
    '{"rows":[{"email":"a","name":"b"}],"email":"c"}',
    { fields: "rows[0].email", action: "remove" },
    { rows: [{ name: "b" }], email: "c" },
  ],
  ["json-data-generator", "", { fields: "index:id", count: 2 }, [{ index: 1 }, { index: 2 }]],
  [
    "json-random-data-generator",
    '{"rowId":99,"nested":{"unset":null}}',
    { count: 3 },
    [
      { rowId: 1, nested: { unset: null } },
      { rowId: 2, nested: { unset: null } },
      { rowId: 3, nested: { unset: null } },
    ],
  ],
];

for (const [slug, input, options, expected] of transformations) {
  kat(category, slug, "Hand-computed JSON fixture", async () => {
    expect(JSON.parse(await runJson(slug, input, options))).toEqual(expected);
  });
}

kat(category, "json-graph-viewer", "Hand-drawn graph and DOMParser", async () => {
  const output = await runJson("json-graph-viewer", '{"a&b":{"n":null},"x":false}');
  const svg = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(output.blob);
  });
  const document = new DOMParser().parseFromString(svg, "image/svg+xml");
  expect([...document.querySelectorAll("text")].map((node) => node.textContent)).toEqual(["root {2}", "a&b {1}", "n: null", "x: false"]);
  expect(document.querySelectorAll("path")).toHaveLength(3);
});

kat(category, "json-to-text", "Hand-written outline with nested keys and null", async () => {
  expect(await runJson("json-to-text", '{"task":{"name":"demo","ready":true},"items":[1,null]}')).toBe(
    "task:\n  name: demo\n  ready: true\nitems:\n  - 1\n  - null\n",
  );
});
