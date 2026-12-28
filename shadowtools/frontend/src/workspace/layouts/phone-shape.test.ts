import { expect, it } from "vitest";
import type { OptionField } from "@/features/categories";
import type { ToolShape } from "../lib/types";
import { PHONE_INLINE_FIELDS, phoneShape } from "./form-result";

const f = (name: string, type = "text", required = false) => ({ name, label: name, type, required }) as unknown as OptionField;
const shape = (formFields: OptionField[]): ToolShape =>
  ({ layout: "form-result", inputs: [], formFields, inlineFields: [], optionFields: [], basicNames: [] }) as unknown as ToolShape;

it("phone: every declared field stays reachable, inline or in the Options sheet", () => {
  const all = ["count", "seed", "locale", "format", "fields", "table"].map((n) => f(n));
  const s = phoneShape(shape(all), false);
  expect(s.formFields).toHaveLength(PHONE_INLINE_FIELDS);
  expect(s.optionFields.length).toBeGreaterThan(0);
  expect([...s.formFields, ...s.optionFields].map((x) => x.name).sort()).toEqual(all.map((x) => x.name).sort());
  expect(s.basicNames.sort()).toEqual(s.optionFields.map((x) => x.name).sort());
});

it("phone: required fields stay in the form; small and custom forms are untouched", () => {
  const all = [f("a"), f("b"), f("c"), f("d"), f("e", "text", true)];
  expect(phoneShape(shape(all), false).formFields.map((x) => x.name)).toContain("e");
  const small = shape([f("a"), f("b"), f("c"), f("d")]);
  expect(phoneShape(small, false)).toBe(small);
  expect(phoneShape(shape(all), true).formFields).toHaveLength(5);
});
