/* F001: results checked with the browser's HTML parser and an independent JSON Schema validator. */
import Ajv from "ajv";
import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";

const input = { name: "Ann", email: "ann@example.com", age: 30, active: true, joined: "2026-01-15", address: { city: "PP" }, tags: ["a"] };
const run = async (slug: string) => {
  const engines = await loadCategoryEngines("json-tools");
  return (await engines[slug]({ text: "", options: { input: JSON.stringify(input) }, files: [] })) as { text: string };
};

describe("F001 JSON converters", () => {
  it("json-to-html-form makes one matching control per property", async () => {
    const form = new DOMParser().parseFromString((await run("json-to-html-form")).text, "text/html").querySelector("form")!;
    const get = (n: string) => form.querySelector(`[name="${n}"]`) as HTMLInputElement;
    expect(form.querySelectorAll("[name]")).toHaveLength(Object.keys(input).length);
    expect([get("name").type, get("email").type, get("age").type, get("active").type, get("joined").type]).toEqual([
      "text",
      "email",
      "number",
      "checkbox",
      "date",
    ]);
    expect([get("name").value, get("age").value, get("active").checked]).toEqual(["Ann", "30", true]);
    expect(JSON.parse(get("address").value)).toEqual(input.address);
  });
  it("json-to-mock-api-response wraps the data unchanged", async () => {
    const mock = JSON.parse((await run("json-to-mock-api-response")).text);
    expect(mock).toMatchObject({ status: 200, headers: { "Content-Type": "application/json" } });
    expect(mock.body.data).toEqual(input);
  });
  it("json-to-openapi describes a schema that accepts the input and rejects wrong types", async () => {
    const doc = JSON.parse((await run("json-to-openapi")).text);
    expect(doc.openapi).toMatch(/^3\.0\./);
    const ref = doc.paths["/items"].get.responses["200"].content["application/json"].schema.$ref;
    expect(ref).toBe("#/components/schemas/Root");
    const validate = new Ajv({ strict: false, validateFormats: false }).compile({ $ref: ref, components: doc.components });
    expect(validate(input)).toBe(true);
    expect(validate({ ...input, age: "thirty" })).toBe(false);
    expect(validate({ ...input, name: undefined })).toBe(false);
  });
});
