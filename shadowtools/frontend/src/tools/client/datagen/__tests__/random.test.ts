/* Random Data Generators: determinism per seed, count and format validity, Khmer output and pattern/regex matching. */
import { describe, expect, it } from "vitest";
import { DG_TOOLS } from "..";
import { toEngine } from "../core/spec";
import { TextOut } from "../../shared/report";

const run = async (slug: string, options: Record<string, unknown>, text = "") => {
  const r = await toEngine(DG_TOOLS[slug])({ text, options });
  return r instanceof TextOut ? r.text : r;
};

describe("random generators", () => {
  it("repeat exactly for the same seed and differ for another", async () => {
    const a = await run("random-integer-generator", { count: 20, seed: "s1", min: 1, max: 1000 });
    expect(await run("random-integer-generator", { count: 20, seed: "s1", min: 1, max: 1000 })).toBe(a);
    expect(await run("random-integer-generator", { count: 20, seed: "s2", min: 1, max: 1000 })).not.toBe(a);
  });
  it("honours count and range", async () => {
    const out = (await run("random-integer-generator", { count: 50, seed: "x", min: 5, max: 9 })) as string;
    const nums = out.trim().split("\n").map(Number);
    expect(nums).toHaveLength(50);
    expect(Math.min(...nums)).toBeGreaterThanOrEqual(5);
    expect(Math.max(...nums)).toBeLessThanOrEqual(9);
  });
  it("unique integers never repeat", async () => {
    const out = (await run("random-integer-generator", { count: 10, seed: "u", min: 1, max: 10, unique: true })) as string;
    expect(new Set(out.trim().split("\n")).size).toBe(10);
  });
  it("regex generator output matches the regex", async () => {
    const out = (await run("regex-based-data-generator", { count: 30, seed: "r", pattern: "[A-Z]{3}-\\d{4}" })) as string;
    for (const l of out.trim().split("\n")) expect(l).toMatch(/^[A-Z]{3}-\d{4}$/);
  });
  it("pattern generator follows the pattern", async () => {
    const out = (await run("pattern-based-data-generator", { count: 10, seed: "p", pattern: "AAA-9999-xx" })) as string;
    for (const l of out.trim().split("\n")) expect(l).toMatch(/^[A-Z]{3}-\d{4}-[a-z0-9]{2}$/);
  });
  it("weighted values follow the weights", async () => {
    const out = (await run("random-weighted-value-generator", { count: 2000, seed: "w", summary: true }, "a:9\nb:1")) as string;
    const c = JSON.parse(out) as Record<string, number>;
    expect(c.a).toBeGreaterThan(c.b * 4);
  });
  it("bulk records produce Khmer text for the kh locale", async () => {
    const out = (await run("bulk-random-data-generator", { count: 5, seed: "k", locale: "kh", format: "json" })) as string;
    expect(out).toMatch(/[\u1780-\u17ff]/);
    expect(JSON.parse(out)).toHaveLength(5);
  });
  it("rejects bad input with a translated error", async () => {
    await expect(run("random-integer-generator", { count: 5, seed: "x", min: 9, max: 1 })).rejects.toThrow();
    await expect(run("random-list-generator", { count: 3 }, "")).rejects.toThrow();
  });
});
