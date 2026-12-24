import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CRYPTO_TOOLS, LINKED_SLUGS } from "..";

const manifest = JSON.parse(readFileSync(join(process.cwd(), "..", "..", "docs", "crypto-tools-manifest.json"), "utf8")) as {
  tools: { slug: string; groupSlug: string }[];
};

describe("manifest coverage", () => {
  it("every manifest slug has an engine or is linked from another family", () => {
    const missing = manifest.tools.map((t) => t.slug).filter((s) => !CRYPTO_TOOLS[s] && !(LINKED_SLUGS as readonly string[]).includes(s));
    expect(missing).toEqual([]);
  });
  it("no engine outside the manifest", () => {
    const slugs = new Set(manifest.tools.map((t) => t.slug));
    expect(Object.keys(CRYPTO_TOOLS).filter((s) => !slugs.has(s))).toEqual([]);
  });
});
