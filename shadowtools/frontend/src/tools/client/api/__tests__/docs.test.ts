/* Verifies API Tools manifest coverage, UI metadata parity, sensitivity rules, EN/KH docs completeness,
 * per-tool uniqueness, and that every documented example equals the real engine output. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { docCoverage } from "@/tools/docs/coverage";
import { API_DOCS } from "@/tools/docs/api";
import { apiExampleOutput } from "@/tools/docs/api/example-output";
import { getRegisteredDoc } from "@/tools/docs/registry";
import { isSensitiveTool } from "@/workspace/lib/sensitive";
import { CLIENT_CATEGORY_SLUGS } from "../../slugs";
import { API_ENGINES, API_TOOLS } from "..";
import { API_MANIFEST } from "../manifest";
import { API_UI } from "../ui-meta";

interface ManifestTool {
  order: number;
  group: string;
  groupSlug: string;
  name: string;
  slug: string;
  alsoInManifests?: string[];
}

const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "../../docs/api-tools-manifest.json"), "utf8")) as {
  tools: ManifestTool[];
};
const owned = manifest.tools.filter((t) => !(t.alsoInManifests && t.alsoInManifests.length)).map((t) => t.slug);
const externalOwned = manifest.tools.filter((t) => t.alsoInManifests && t.alsoInManifests.length).map((t) => t.slug);

describe("API Tools manifest, docs, UI metadata and sensitivity", () => {
  it("matches docs/api-tools-manifest.json across API_MANIFEST, API_TOOLS, API_ENGINES, slugs and API_UI", () => {
    expect(manifest.tools).toHaveLength(579);
    expect(externalOwned).toHaveLength(10);
    expect(owned).toHaveLength(569);
    expect(API_MANIFEST.map((r) => r[0])).toEqual(manifest.tools.map((t) => t.slug));
    expect(API_MANIFEST.filter((r) => !r[4]).map((r) => r[0])).toEqual(owned);
    expect([...CLIENT_CATEGORY_SLUGS["api-tools"]].sort()).toEqual([...owned].sort());
    expect(Object.keys(API_ENGINES).sort()).toEqual([...owned].sort());
    expect(Object.keys(API_UI).sort()).toEqual([...owned].sort());
    for (const slug of owned) {
      expect(API_TOOLS[slug], `engine missing for ${slug}`).toBeDefined();
      const t = API_TOOLS[slug];
      const row = API_UI[slug];
      const expectedSensitive = t.sensitive || t.kind === "network" ? 1 : 0;
      expect(row[1], `${slug} ui kind`).toBe(t.kind);
      expect(row[2], `${slug} ui sensitive`).toBe(expectedSensitive);
      if (expectedSensitive === 1) expect(isSensitiveTool(slug), `${slug} must be sensitive`).toBe(true);
    }
  });

  it("has complete EN + KH docs for every owned tool with matching options and unique copy", () => {
    expect(API_DOCS).toHaveLength(owned.length);
    expect(docCoverage(owned, getRegisteredDoc)).toEqual({ missing: [], incomplete: {}, ok: true });
    for (const slug of owned) {
      const tool = API_TOOLS[slug];
      const doc = API_DOCS.find((d) => d.slug === slug)!;
      expect(tool.nameKh, `${slug} nameKh`).toMatch(/[\u1780-\u17ff]/);
      expect(doc.overview.kh, `${slug} overview kh`).toMatch(/[\u1780-\u17ff]/);
      expect(doc.whenToUse.kh, `${slug} whenToUse kh`).toMatch(/[\u1780-\u17ff]/);
      expect(
        doc.fields.map((f) => f.name),
        `${slug} documented options`,
      ).toEqual(tool.options.map((o) => o.name));
      for (const f of doc.fields) expect(f.description.kh, `${slug}.${f.name} kh`).toMatch(/[\u1780-\u17ff]/);
    }
    for (const locale of ["en", "kh"] as const) {
      for (const section of ["overview", "whenToUse"] as const) {
        const values = API_DOCS.map((d) => d[section][locale]);
        expect(new Set(values).size, `${section}.${locale} unique`).toBe(values.length);
      }
    }
  });

  it("reproduces all 1,138 documented example outputs with the real engines", async () => {
    for (const doc of API_DOCS) {
      const tool = API_TOOLS[doc.slug];
      for (const [i, sample, documented] of [
        [0, tool.samples[0], doc.examples.basic[0].output],
        [1, tool.samples[1], doc.examples.advanced[0].output],
      ] as const) {
        const actual = await apiExampleOutput(tool, sample);
        expect(actual, `${doc.slug} example ${i + 1}`).toBe(documented);
      }
    }
  }, 180_000);
});
