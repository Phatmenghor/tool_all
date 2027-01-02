import { describe, expect, it } from "vitest";
import { formatJsonText, keepsLayout } from "./auto-format";

describe("formatJsonText", () => {
  it("indents like JSON.stringify", () => {
    const value = [{ a: 'x, {y}: [z] " \\', b: [], c: {}, d: [1, true, null] }];
    expect(formatJsonText(JSON.stringify(value))).toBe(JSON.stringify(value, null, 2));
  });

  it("keeps long numbers and repeated keys as written", () => {
    expect(formatJsonText('{"id":12345678901234567890,"id":1.50}')).toBe('{\n  "id": 12345678901234567890,\n  "id": 1.50\n}');
  });

  it("leaves anything that is not a complete object or list alone", () => {
    for (const text of ["", '{"a":', "plain, text", "42", '{"a":1}\n{"a":2}']) expect(formatJsonText(text)).toBe(text);
  });

  it("is off for tools that depend on the exact characters", () => {
    expect(keepsLayout("json-minifier")).toBe(true);
    expect(keepsLayout("json-array-aggregator")).toBe(false);
  });
});
