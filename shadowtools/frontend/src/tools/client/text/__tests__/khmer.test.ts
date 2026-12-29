import { afterEach, describe, expect, it, vi } from "vitest";
import { TEXT_ENGINES } from "../index";

const KHMER = /[\u1780-\u17ff]/;
const run = async (slug: string, options: Record<string, unknown>): Promise<string> => {
  try {
    const r = (await TEXT_ENGINES[slug]({ text: "", options } as never)) as { text: string };
    return r.text;
  } catch (e) {
    return (e as Error).message;
  }
};
const setLang = (lang: string) => vi.stubGlobal("document", { documentElement: { lang } });

describe("Text tools in Khmer", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("translates the list comparison headings and labels, keeping the items", async () => {
    setLang("km");
    const out = await run("compare-lists", { input: "a\nb", listB: "b\nc" });
    expect(out).toMatch(KHMER);
    for (const w of ["Only in list", "In both lists"]) expect(out).not.toContain(w);
    expect(out).toContain("(1):\na");
    const none = await run("compare-lists", { input: "a", listB: "a" });
    expect(none).not.toContain("(none)");
    expect(none).toContain("(គ្មាន)");
    const missing = await run("compare-lists", { input: "a" });
    expect(missing).toContain("បញ្ជី B");
    expect(missing).not.toContain("List B");
  });

  it("translates empty results, missing-text error and the word table", async () => {
    setLang("km");
    expect(await run("extract-emails", { input: "none" })).not.toMatch(/No email/);
    expect(await run("extract-urls", { input: "none" })).not.toMatch(/No web/);
    expect(await run("remove-extra-spaces", {})).not.toContain("some text");
    expect(await run("word-frequency-counter", { input: "!!" })).not.toContain("No words");
    const t = await run("word-frequency-counter", { input: "a b a" });
    for (const w of ["Total words", "Different words", "Word", "Count", "Share"]) expect(t).not.toContain(w);
    expect(t).toMatch(KHMER);
    expect(t).toContain("66.67%");
    expect(await run("word-frequency-counter", { input: "a b a", format: "csv" })).toContain("rank,word,count,percent");
  });

  it("keeps English output unchanged", async () => {
    setLang("en");
    expect(await run("compare-lists", { input: "a", listB: "a" })).toBe(
      "Only in list A (0):\n(none)\n\nOnly in list B (0):\n(none)\n\nIn both lists (1):\na",
    );
    expect(await run("extract-emails", { input: "none" })).toBe("No email addresses found.");
    expect(await run("word-frequency-counter", { input: "a b a" })).toBe(
      "Total words: 3\nDifferent words: 2\n\n   #  Word   Count    Share\n   1  a          2   66.67%\n   2  b          1   33.33%",
    );
    expect(await run("remove-extra-spaces", {})).toBe("Paste some text first.");
  });
});
