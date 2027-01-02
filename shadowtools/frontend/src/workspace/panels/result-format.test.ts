import { describe, expect, it } from "vitest";
import { showResultJson } from "../lib/auto-format";

describe("example results", () => {
  it("indents JSON but keeps a canonicalizer's one-line form", () => {
    expect(showResultJson("json-sorter", '{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(showResultJson("json-canonicalizer", '{"a":1}')).toBe('{"a":1}');
  });
});
