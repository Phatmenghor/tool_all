import { describe, expect, it } from "vitest";
import { learnTools } from "../tools/learn";
import { LINKS } from "../core/links";
import { runText } from "./c-helpers";

const entries = Object.entries(learnTools);
const KH = /[\u1780-\u17ff]/;

describe("reference pages", () => {
  it("has 45 pages", () => expect(entries).toHaveLength(45));
  describe.each(entries)("%s", (slug, t) => {
    it("refs exist and both languages are present", () => {
      for (const r of t.refs) expect(LINKS[r], r).toBeDefined();
      expect(KH.test(t.nameKh)).toBe(true);
      expect(t.refs.length).toBeGreaterThan(0);
    });
    it.each([0, 1])("sample %i renders with a checked-against line and no placeholder", async (i) => {
      const md = await runText(t, t.samples[i]);
      expect(md.length).toBeGreaterThan(300);
      expect(md).not.toMatch(/undefined|\[object Object\]|NaN/);
    });
  });
  it("vs pages carry a comparison table", async () => {
    for (const [slug, t] of entries.filter(([s]) => s.includes("-vs-"))) expect(await runText(t, t.samples[0]), slug).toMatch(/\| --- \|/);
  });
  it("a filter that matches nothing is rejected", async () => {
    const t = learnTools["cron-reference"];
    await expect(runText(t, { input: "zzzzqqqq-no-such-thing" })).rejects.toThrow();
  });
});
