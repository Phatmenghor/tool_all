import { afterEach, describe, expect, it, vi } from "vitest";
import { REFERENCE_TOOLS, REFERENCE_TOPICS } from "../tools/reference";

const khmer = /[\u1780-\u17FF]/;
const call = (slug: string) => Promise.resolve(REFERENCE_TOOLS[slug].run({ options: {}, text: "" })) as Promise<Record<string, any>>;

describe("crypto reference tools in Khmer mode", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(Object.keys(REFERENCE_TOPICS))("%s returns only the Khmer summary, headings and descriptions", async (slug) => {
    const topic = REFERENCE_TOPICS[slug];
    vi.stubGlobal("document", { documentElement: { lang: "km" } });
    const out = await call(slug);
    expect(out.summary).toBe(topic.summary[1]);
    expect(khmer.test(out.summary)).toBe(true);
    expect(JSON.stringify(out)).not.toContain(topic.summary[0]);
    expect(out).not.toHaveProperty("summaryKh");
    for (const group of out.sections) {
      expect(group).not.toHaveProperty("sectionKh");
      expect(khmer.test(group.section), group.section).toBe(true);
      for (const e of group.entries) {
        expect(e).not.toHaveProperty("descriptionKh");
        expect(khmer.test(e.description), `${slug} ${e.term}`).toBe(true);
      }
    }
  });

  it("keeps the bilingual shape in English mode", async () => {
    vi.stubGlobal("document", { documentElement: { lang: "en" } });
    const out = await call("aes-reference");
    expect(out.summary).toBe(REFERENCE_TOPICS["aes-reference"].summary[0]);
    expect(out.summaryKh).toBe(REFERENCE_TOPICS["aes-reference"].summary[1]);
  });
});
