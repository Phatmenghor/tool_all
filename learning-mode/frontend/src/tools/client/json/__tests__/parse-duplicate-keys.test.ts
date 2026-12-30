import { describe, expect, it } from "vitest";
import { parseJson } from "../core";

describe("parseJson repeated keys", () => {
  it("reports the line of each repeated key", () => {
    const { warnings } = parseJson('{\n  "a": 1,\n  "b": 2,\n\n  "a": 3,\n  "b": 4,\n  "a": 5\n}');
    // lines: a=2, b=3, a=5, b=6, a=7 -> the repeats are on lines 5, 6 and 7
    expect(warnings).toHaveLength(3);
    expect(warnings[0]).toContain("5");
    expect(warnings[1]).toContain("6");
    expect(warnings[2]).toContain("7");
  });

  it("stays fast when a large object repeats the same keys thousands of times", () => {
    const body = Array.from({ length: 40000 }, () => '  "name": "x"').join(",\n");
    const text = `{\n${body}\n}`;
    const started = performance.now();
    const { warnings } = parseJson(text);
    expect(warnings).toHaveLength(39999);
    // it used to scan the whole text for every repeat (about 17 s for 1 MB)
    expect(performance.now() - started).toBeLessThan(5000);
  });
});
