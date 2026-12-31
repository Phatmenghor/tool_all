import { afterEach, describe, expect, it } from "vitest";
import { ENCODING_TOOLS } from "../index";

const run = async (slug: string, options: Record<string, unknown>) =>
  JSON.stringify(await ENCODING_TOOLS[slug].run({ options, text: String(options.input ?? ""), files: [] }));

afterEach(() => document.documentElement.setAttribute("lang", "en"));

describe("Khmer labels in encoding reports", () => {
  it("translates labels and reference headings only on the Khmer page", async () => {
    const en = await run("ascii-character-table", {});
    expect(en).toContain("Start of heading");
    document.documentElement.setAttribute("lang", "km");
    const km = await run("ascii-character-table", {});
    expect(km).toContain("ដើមបឋមកថា");
    expect(km).not.toContain("Start of heading");
    expect(await run("endianness-reference", {})).toContain("លំដាប់បៃបណ្ដាញ");
  });

  it("leaves the visitor's own data unchanged", async () => {
    document.documentElement.setAttribute("lang", "km");
    expect(await run("rot13-encoder-decoder", { input: "Pbageby" })).toContain("Control");
  });
});
