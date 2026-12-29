import { describe, expect, it } from "vitest";
import { Opts } from "../../shared/opts";
import { LINKS } from "../core/links";
import { REFS, learnTools } from "../tools/learn";

const text = async (slug: string, input: string) => ((await learnTools[slug].run(new Opts({}), input)) as unknown as { text: string }).text;

describe("reference pages", () => {
  it("has 37 pages", () => expect(Object.keys(learnTools)).toHaveLength(37));
  it.each(Object.entries(REFS))("%s: facts, links and sections", async (slug, d) => {
    if (d.check) expect(d.check(), `worked example of ${slug}`).toBe(true);
    for (const k of d.refs) expect(LINKS[k], `${slug} link ${k}`).toBeDefined();
    expect(d.secs.length).toBeGreaterThanOrEqual(2);
    expect(await text(slug, "")).toContain("## ");
    expect(await text(slug, d.kw)).toContain(d.en);
  });
  it("comparison page has a table and bad filter is rejected", async () => {
    expect(await text("url-vs-uri-vs-urn", "")).toContain("| --- |");
    await expect(text("url-reference", "zzzznomatch")).rejects.toThrow();
  });
  it("Khmer page uses Khmer headings", async () => {
    document.documentElement.lang = "km";
    try {
      expect(await text("url-reference", "")).toContain("ឧទាហរណ៍");
    } finally {
      document.documentElement.lang = "en";
    }
  });
});

describe("URL reference host example", () => {
  it("the Khmer IDN example host matches the real Punycode and RFC 3986 is described as STD 66", async () => {
    const { domainToASCII } = await import("node:url");
    const { REFS_C } = await import("../tools/learn-c");
    const ascii = domainToASCII("ខ្មែរ.example");
    expect(ascii).toBe("xn--j2e0cg3n2c.example");
    const refs = Object.values(REFS_C);
    const ex = refs.find((r) => r.ex?.code.includes("xn--"));
    expect(ex?.ex?.code).toContain(`https://${ascii}/`);
    const std = refs.find((r) => r.limit?.[0].includes("STD 66"));
    expect(std?.limit?.[0]).not.toMatch(/obsoletes/);
  });
});
