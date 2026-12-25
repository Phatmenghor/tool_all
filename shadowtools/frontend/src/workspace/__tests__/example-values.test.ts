import { describe, expect, it } from "vitest";
import { exampleOptions } from "../lib/example-values";

const fields = [{ name: "input" }, { name: "key" }];

describe("exampleOptions", () => {
  it("puts the example text into a form field named input", () => {
    expect(exampleOptions(fields, undefined, { text: "hello", options: { key: "k" } })).toEqual({ input: "hello", key: "k" });
  });
  it("keeps an explicit input option and ignores tools without such a field", () => {
    expect(exampleOptions(fields, undefined, { text: "hello", options: { input: "own" } })).toEqual({ input: "own" });
    expect(exampleOptions([{ name: "key" }], { a: 1 }, { text: "hello", options: { key: "k" } })).toEqual({ a: 1, key: "k" });
  });
  it("adds nothing for an empty example text", () => {
    expect(exampleOptions(fields, undefined, { text: "", options: {} })).toEqual({});
  });
});
