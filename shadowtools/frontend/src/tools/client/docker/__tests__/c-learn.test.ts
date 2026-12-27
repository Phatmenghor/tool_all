import { describe, expect, it } from "vitest";
import { Opts } from "../../shared/opts";
import { LINKS } from "../core/links";
import { REFS, learnTools } from "../tools/learn";

const text = async (slug: string, input: string) => ((await learnTools[slug].run(new Opts({}), input)) as unknown as { text: string }).text;

describe("reference pages", () => {
  it("has 50 pages", () => expect(Object.keys(learnTools)).toHaveLength(50));
  it.each(Object.entries(REFS))("%s: facts, links, sections and the Docker version statement", async (slug, d) => {
    if (d.check) expect(d.check(), `worked example of ${slug}`).toBe(true);
    for (const k of d.refs) expect(LINKS[k], `${slug} link ${k}`).toBeDefined();
    for (const [, url] of d.urls ?? []) expect(url, slug).toMatch(/^https:\/\/[a-z0-9./#?=_-]+$/i);
    expect(d.secs.length).toBeGreaterThanOrEqual(2);
    const full = await text(slug, "");
    expect(full).toContain("## ");
    expect(full).toContain("Docker Engine 28");
    expect(full).toContain("https://");
    expect(await text(slug, d.kw)).toContain(d.en);
  });
  it("comparison pages have a table", async () => {
    for (const slug of Object.keys(REFS).filter((s) => /-vs-/.test(s))) expect(await text(slug, ""), slug).toContain("| --- |");
  });
  it("rejects a filter that matches nothing and an over-long filter", async () => {
    await expect(text("docker-reference", "zzzznomatch")).rejects.toThrow();
    await expect(text("docker-reference", "x".repeat(101))).rejects.toThrow();
  });
  it("Khmer page uses Khmer headings", async () => {
    document.documentElement.lang = "km";
    try {
      const t = await text("docker-exit-code-reference", "");
      expect(t).toContain("ឧទាហរណ៍");
      expect(t).toContain("ឯកសារយោង");
    } finally {
      document.documentElement.lang = "en";
    }
  });
});
