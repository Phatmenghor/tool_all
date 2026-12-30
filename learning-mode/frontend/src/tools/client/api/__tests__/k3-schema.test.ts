import { expect, it } from "vitest";
import { parse } from "yaml";
import { API_ENGINES } from "..";
import { TextOut } from "../../shared/report";

const run = async (slug: string, text: string, options: Record<string, unknown> = {}) =>
  (await API_ENGINES[slug]({ text, options })) as TextOut;

it("json-schema-editor adds a required property and labels the YAML download correctly", async () => {
  const result = await run("json-schema-editor", '{"type":"object","properties":{"sku":{"type":"string"}}}', {
    operations: 'property / count {"type":"integer"}\nrequired / count',
    format: "yaml",
  });
  expect([result.filename, result.mime]).toEqual(["schema.yaml", "application/yaml"]);
  expect(parse(result.text)).toEqual({
    type: "object",
    properties: { sku: { type: "string" }, count: { type: "integer" } },
    required: ["count"],
  });
});

it("json-schema-viewer shows required integer array fields", async () => {
  const result = await run(
    "json-schema-viewer",
    '{"type":"object","required":["items"],"properties":{"items":{"type":"array","items":{"type":"integer"}}}}',
  );
  expect(result.text).toMatch(/\$\.items\s*\|\s*array\s*\|\s*yes/);
  expect(result.text).toMatch(/\$\.items\[\]\s*\|\s*integer/);
});

it("json-schema-generator infers the intersection of sample keys and nested types", async () => {
  const result = await run("json-schema-generator", '[{"sku":"A","prices":[1,2],"inStock":true},{"sku":"B","prices":[3]}]', {
    samples: "items",
  });
  expect(JSON.parse(result.text)).toMatchObject({
    type: "object",
    properties: {
      sku: { type: "string" },
      prices: { type: "array", items: { type: "integer" } },
      inStock: { type: "boolean" },
    },
    // JSON Schema gives "required" no order.
    required: expect.arrayContaining(["sku", "prices"]),
  });
  expect(JSON.parse(result.text).required).toHaveLength(2);
});

it("json-schema-formatter sorts keys without changing the schema", async () => {
  const schema = { type: "string", minLength: 3, description: "A label" };
  const result = await run("json-schema-formatter", JSON.stringify(schema), { keyOrder: "alphabetical" });
  expect(JSON.parse(result.text)).toEqual(schema);
  expect(Object.keys(JSON.parse(result.text))).toEqual(["description", "minLength", "type"]);
});

it("json-schema-reference-resolver expands a local reference", async () => {
  const input =
    '{"type":"object","properties":{"home":{"$ref":"#/$defs/address"}},"$defs":{"address":{"type":"object","properties":{"city":{"type":"string"}}}}}';
  const result = await run("json-schema-reference-resolver", input, { dropDefs: true });
  expect(JSON.parse(result.text.split("\n\n/*")[0])).toEqual({
    type: "object",
    properties: { home: { type: "object", properties: { city: { type: "string" } } } },
  });
  expect(result.meta).toMatchObject({ references: 1, unresolved: 0 });
});

it.each([
  ["json-schema-validator", '{"type":"integer","minimum":4}', { payload: "3" }, { valid: false, problems: 1 }],
  [
    "api-request-schema-validator",
    '{"count":4}',
    { schema: '{"type":"object","properties":{"count":{"minimum":4}},"required":["count"]}' },
    { valid: true, problems: 0 },
  ],
  ["api-response-schema-validator", '["one",2]', { schema: '{"type":"array","items":{"type":"string"}}' }, { valid: false, problems: 1 }],
  [
    "json-schema-comparison",
    '{"type":"integer","minimum":2}',
    { other: '{"type":"integer","minimum":5}', direction: "request" },
    { breaking: 1, diffs: 1 },
  ],
  [
    "api-contract-comparison",
    '{"type":"string","enum":["draft","sent"]}',
    { other: '{"type":"string","enum":["sent"]}', direction: "request" },
    { breaking: 1 },
  ],
  [
    "api-contract-breaking-change-detector",
    '{"type":"object","properties":{"limit":{"type":"integer"}}}',
    { other: '{"type":"object","properties":{"limit":{"type":"integer"}},"required":["limit"]}', direction: "request" },
    { verdict: "FAIL", breaking: 1, bump: "major" },
  ],
  ["api-required-field-checker", '{"items":[{"sku":"A"},{"sku":null},{}]}', { required: "items[*].sku" }, { checked: 3, problems: 2 }],
  [
    "api-data-type-validator",
    '{"flag":false,"count":"4","note":null}',
    { types: "flag: boolean\ncount: integer\nnote: string?" },
    { checks: 3, mismatches: 1 },
  ],
  ["api-field-format-validator", "ipv4: 192.0.2.4\nipv4: 192.0.2.999", {}, { checked: 2, invalid: 1 }],
  [
    "api-payload-size-calculator",
    "Bücher 😊",
    {},
    { utf8: Buffer.byteLength("Bücher 😊"), base64: Buffer.from("Bücher 😊").toString("base64").length },
  ],
  [
    "api-payload-comparison",
    '{"n":4,"tags":["a","b"]}',
    { other: '{"n":4.01,"tags":["b","a"]}', tolerance: 0.02, ignoreOrder: true },
    { differences: 0 },
  ],
] as const)("%s gives the expected verdict for its fixture", async (slug, input, options, expected) => {
  expect((await run(slug, input, options)).meta).toMatchObject(expected);
});

it("api-payload-masking-tool removes a selected field while preserving public fields", async () => {
  const result = await run("api-payload-masking-tool", '{"email":"case@example.org","view":"compact"}', {
    fields: "email",
    mode: "remove",
  });
  expect(JSON.parse(result.text)).toEqual({ view: "compact" });
  expect(result.meta.masked).toBe(1);
});

it("api-sensitive-data-detector pinpoints a password field", async () => {
  const result = await run("api-sensitive-data-detector", '{"account":{"password":"sample-value"},"enabled":true}');
  expect(result.text).toContain("/account/password");
  expect(result.text).not.toContain("sample-value");
  expect(result.meta.findings).toBe(1);
});

it("api-response-data-extractor returns mapped scalar values", async () => {
  const result = await run("api-response-data-extractor", '{"invoice":{"id":19,"status":"open"}}', {
    extract: "number = invoice.id\nstate = invoice.status",
  });
  expect(JSON.parse(result.text)).toEqual({ number: 19, state: "open" });
});

it("jsonpath-api-response-extractor selects only nested names in their original order", async () => {
  const result = await run("jsonpath-api-response-extractor", '{"items":[{"name":"first"},{},{"name":"last"}],"name":"outside"}', {
    path: "$.items[*].name",
    output: "values",
  });
  expect(result.meta.matches).toBe(2);
  expect(JSON.parse(result.text.split("\n\n")[1])).toEqual(["first", "last"]);
});

// jsdom matches XPath prefixes literally and ignores the resolver, so this uses the document's own prefix.
// Remapping it (x=urn:test, count(/root/x:item)) was checked by hand in Chromium, which returns 2.
it("xpath-api-response-extractor counts nodes in exactly the requested namespace", async () => {
  const result = await run("xpath-api-response-extractor", '<root xmlns:t="urn:test"><t:item/><item/><t:item/></root>', {
    xpath: "count(/root/t:item)",
    namespaces: "t=urn:test",
  });
  expect(result.text).toMatch(/\|\s*number\s*\|\s*2\s*\|/);
});

it("api-response-transformation-tool renames and flattens a nested object", async () => {
  const result = await run("api-response-transformation-tool", '{"item":{"sku":"A4","price":9},"internal":true}', {
    operations: "omit internal\nrename item.sku=itemId\nflatten /",
  });
  expect(JSON.parse(result.text)).toEqual({ "item/itemId": "A4", "item/price": 9 });
});
