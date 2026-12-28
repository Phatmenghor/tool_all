import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "json-tools";
const json = (slug: string, input: unknown, options: Record<string, unknown> = {}) =>
  run(category, slug, { input: JSON.stringify(input), ...options });
const schema = {
  type: "object",
  properties: { id: { type: "integer", minimum: 1 }, enabled: { type: "boolean" } },
  required: ["id"],
  additionalProperties: false,
};

kat(category, "json-schema-compare", "Hand-compared property types limits and required fields", async () => {
  const updated = {
    ...schema,
    properties: { id: { type: "integer", minimum: 2 }, enabled: { type: "string" } },
    required: ["id", "enabled"],
  };
  expect(await json("json-schema-compare", schema, { input2: JSON.stringify(updated) })).toBe(
    '3 differences:\n\n~ $.id: minimum 1 -> 2\n~ $.enabled: type "boolean" -> "string"\n! $.enabled: now required\n',
  );
});

kat(category, "json-anonymizer", "Published FNV-1a 32-bit vector and native radix conversion", async () => {
  const result = JSON.parse(
    await json(
      "json-anonymizer",
      [
        { label: "hello", keep: 1 },
        { label: "hello", keep: 2 },
      ],
      { fields: "label" },
    ),
  );
  const label = "anon_" + (0x4f9f2cab).toString(36);
  expect(result).toEqual([
    { label, keep: 1 },
    { label, keep: 2 },
  ]);
});
