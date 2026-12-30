import { File as NodeFile } from "node:buffer";
import ExcelJS from "exceljs";
import { CORE_SCHEMA, EVENT_SCALAR, FAILSAFE_SCHEMA, load, loadAll, parseEvents } from "js-yaml";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "yaml-tools";
type Reference = { term: string; example: string; description: string };
const example = async (slug: string, term: string): Promise<string> => {
  const output = await run(category, slug, { search: term });
  const match = output.matches.find((row: Reference) => row.term === term);
  expect(match).toBeDefined();
  return match.example;
};

kat(category, "excel-to-yaml", "js-yaml decodes typed cells from a selected independent workbook sheet", async () => {
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Other").addRow(["ignore"]);
  book.addWorksheet("Fixture").addRows([
    ["sku", "qty", "active"],
    ["007", 2, false],
    ["012", 0, true],
  ]);
  const file = new NodeFile([new Uint8Array(await book.xlsx.writeBuffer())], "fixture.xlsx") as unknown as File;
  const output = await run(category, "excel-to-yaml", { sheet: 2, header: true }, undefined, [file]);
  expect(load(output)).toEqual([
    { sku: "007", qty: 2, active: false },
    { sku: "012", qty: 0, active: true },
  ]);
});

kat(category, "yaml-syntax-reference", "js-yaml decodes two separate YAML documents from the reference example", async () => {
  expect(loadAll(await example("yaml-syntax-reference", "documents"))).toEqual([{ a: 1 }, { a: 2 }]);
});

kat(category, "yaml-data-types-reference", "js-yaml reads an octal scalar as hand-calculated decimal 493", async () => {
  expect(load(await example("yaml-data-types-reference", "integer"))).toEqual({ mode: 493 });
});

kat(category, "yaml-anchors-and-aliases-reference", "js-yaml resolves the example alias to the same anchored object", async () => {
  const value = load(await example("yaml-anchors-and-aliases-reference", "*alias")) as { main: unknown; backup: unknown };
  expect(value).toEqual({ main: { port: 8080 }, backup: { port: 8080 } });
  expect(value.main).toBe(value.backup);
});

kat(category, "yaml-tags-reference", "js-yaml event parser identifies the local tag and scalar value", async () => {
  const source = await example("yaml-tags-reference", "!local");
  const scalars = [...parseEvents(source, {})].flatMap((event) =>
    event.type === EVENT_SCALAR && event.tagStart >= 0 && "valueStart" in event
      ? [{ tag: source.slice(event.tagStart, event.tagEnd), value: source.slice(event.valueStart, event.valueEnd) }]
      : [],
  );
  expect(scalars).toEqual([{ tag: "!Ref", value: "DataBucket" }]);
});

kat(category, "yaml-multiline-strings-reference", "js-yaml applies YAML folded block and clip rules", async () => {
  expect(load(await example("yaml-multiline-strings-reference", "> folded"))).toEqual({ text: "one sentence across two lines\n" });
});

kat(category, "yaml-schema-reference", "js-yaml core and failsafe scalar resolution", async () => {
  expect(load(await example("yaml-schema-reference", "failsafe"), { schema: FAILSAFE_SCHEMA })).toEqual({ flag: "on" });
  expect(load(await example("yaml-schema-reference", "core"), { schema: CORE_SCHEMA })).toEqual({
    data: { ok: true, count: 16, empty: null },
  });
});

kat(category, "yaml-1-1-and-1-2-comparison", "YAML 1.1 and 1.2 agree on quoted strings", async () => {
  const output = await example("yaml-1-1-and-1-2-comparison", "yes/no/on/off");
  expect(output).toMatch(/switch:\s*['"]on['"]/);
  expect(load(output)).toEqual({ switch: "on" });
});

const examples = [
  ["docker-compose-yaml-reference", "ports", { ports: ["127.0.0.1:8080:80"] }],
  ["kubernetes-yaml-reference", "apiVersion / kind", { apiVersion: "apps/v1", kind: "Deployment" }],
  ["ci-cd-yaml-reference", "on / trigger / pipelines", { on: ["push", "pull_request"] }],
  [
    "spring-boot-yaml-reference",
    "multi-document precedence",
    [{ server: { port: 8080 } }, { "spring.config.activate.on-profile": "dev", server: { port: 8081 } }],
  ],
  [
    "openapi-yaml-reference",
    "paths / responses",
    {
      paths: { "/items": { get: { responses: { "200": { description: "Item list" } } } } },
    },
  ],
] as const;

for (const [slug, term, expected] of examples) {
  kat(category, slug, "js-yaml decodes the reference example against hand-mapped configuration", async () => {
    const output = await example(slug, term);
    expect(Array.isArray(expected) ? loadAll(output) : load(output)).toEqual(expected);
  });
}
