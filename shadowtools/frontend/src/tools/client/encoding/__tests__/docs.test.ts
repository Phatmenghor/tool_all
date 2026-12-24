/* Verifies manifest coverage, EN/KH docs completeness and that every documented example equals the real engine output. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { docCoverage } from "@/tools/docs/coverage";
import { ENCODING_DOCS, ENCODING_META } from "@/tools/docs/encoding";
import { encodingExampleOutput, sampleInput } from "@/tools/docs/encoding/example-output";
import { getRegisteredDoc } from "@/tools/docs/registry";
import { CLIENT_CATEGORY_SLUGS } from "../../slugs";
import { ENCODING_ENGINES, ENCODING_TOOLS, JWT_OWNED_SLUGS } from "..";

const manifest = JSON.parse(readFileSync("../../docs/encoding-tools-manifest.json", "utf8")) as {
  tools: { slug: string; name: string; groupSlug: string; order: number; reuse?: string }[];
};
const owned = manifest.tools.filter((t) => t.reuse !== "jwt-tools").map((t) => t.slug);

describe("Encoding & Decoding tools", () => {
  it("has exactly one engine, doc and client slug per manifest tool (JWT tools excluded)", () => {
    expect(manifest.tools).toHaveLength(268);
    expect(
      manifest.tools
        .filter((t) => t.reuse === "jwt-tools")
        .map((t) => t.slug)
        .sort(),
    ).toEqual([...JWT_OWNED_SLUGS].sort());
    expect(Object.keys(ENCODING_TOOLS).sort()).toEqual([...owned].sort());
    expect([...CLIENT_CATEGORY_SLUGS["encoding-tools"]].sort()).toEqual([...owned].sort());
    expect(ENCODING_META.map((m) => m.slug)).toEqual(owned);
    expect(docCoverage(owned, getRegisteredDoc)).toEqual({ missing: [], incomplete: {}, ok: true });
    expect(Object.keys(ENCODING_ENGINES)).toHaveLength(263);
  });

  it("describes every option in EN and KH and names tools in Khmer", () => {
    for (const [slug, tool] of Object.entries(ENCODING_TOOLS)) {
      expect(tool.nameKh, slug).toMatch(/[\u1780-\u17ff]/);
      expect(tool.desc[1], slug).toMatch(/[\u1780-\u17ff]/);
      expect(tool.use[1], slug).toMatch(/[\u1780-\u17ff]/);
      const doc = ENCODING_DOCS.find((d) => d.slug === slug)!;
      expect(
        doc.fields.map((f) => f.name),
        slug,
      ).toEqual([...tool.options.map((o) => o.name), ...(tool.files ? ["file"] : [])]);
      for (const f of doc.fields) expect(f.description.kh, `${slug}.${f.name}`).toMatch(/[\u1780-\u17ff]/);
    }
  });

  it("keeps overview and when-to-use distinct for every tool", () => {
    for (const locale of ["en", "kh"] as const) {
      for (const section of ["overview", "whenToUse"] as const) {
        const values = ENCODING_DOCS.map((d) => d[section][locale]);
        expect(new Set(values).size, `${section} ${locale}`).toBe(values.length);
      }
    }
  });

  it("reproduces both documented example outputs with the real engines", async () => {
    for (const doc of ENCODING_DOCS) {
      const tool = ENCODING_TOOLS[doc.slug];
      for (const [i, sample, documented] of [
        [0, tool.samples[0], doc.examples.basic[0].output],
        [1, tool.samples[1], doc.examples.advanced[0].output],
      ] as const) {
        const actual = encodingExampleOutput(await tool.run(sampleInput(sample)));
        expect(actual, `${doc.slug} example ${i + 1}`).toBe(documented);
      }
    }
  }, 120_000);
});
