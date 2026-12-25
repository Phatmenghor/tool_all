import { describe, expect, it } from "vitest";
import { scanRegex } from "../regex-guard";

describe("scanRegex (inline fallback, no Worker in tests)", () => {
  it("collects hits with groups and named groups", async () => {
    const r = await scanRegex(/(?<k>\w)(\d)/g, "a1 b2 c3", true, 2, 100);
    expect(r.total).toBe(3);
    expect(r.hits).toHaveLength(2);
    expect(r.hits[0]).toEqual({ index: 0, text: "a1", groups: ["a", "1"], named: [["k", "a"]] });
  });
  it("stops after the first match when not global", async () => {
    const r = await scanRegex(/\d/g, "1 2 3", false, 10, 100);
    expect(r.total).toBe(1);
  });
  it("advances past empty matches and reports the cap", async () => {
    const r = await scanRegex(/x*/g, "abc", true, 10, 3);
    expect(r.capped).toBe(true);
    expect(r.total).toBe(3);
  });
});
