/* Contract for all Data Generators tools: every slug has a spec, a Khmer name, two runnable deterministic samples and valid cross-links. */
import { describe, expect, it } from "vitest";
import { DG_ENGINES, DG_TOOLS } from "..";
import { DG_GROUPS, DG_SLUGS, GROUP_OF, REUSED_EXISTING } from "../groups";
import { CLIENT_CATEGORY_SLUGS } from "../../slugs";
import { runSample } from "../../../docs/datagen/samples";
import { DATAGEN_DOCS } from "../../../docs/datagen";

const KHMER = /[\u1780-\u17ff]/;

describe("data generators contract", () => {
  it("has exactly one engine per owned slug and none for reused tools", () => {
    expect(DG_SLUGS).toHaveLength(588);
    expect(Object.keys(DG_ENGINES).sort()).toEqual([...DG_SLUGS].sort());
    expect(Object.keys(DG_TOOLS).sort()).toEqual([...DG_SLUGS].sort());
    expect([...CLIENT_CATEGORY_SLUGS["data-generators"]].sort()).toEqual([...DG_SLUGS].sort());
    for (const slug of REUSED_EXISTING) expect(DG_TOOLS[slug], slug).toBeUndefined();
  });
  it("lists 23 groups and 596 distinct tools", () => {
    expect(DG_GROUPS).toHaveLength(23);
    const all = new Set(DG_GROUPS.flatMap((g) => g.tools.map(([s]) => s)));
    expect(all.size).toBe(596);
    for (const slug of DG_SLUGS) expect(GROUP_OF[slug], slug).toBeTruthy();
  });
  it("every tool has Khmer texts, two samples with known option names and valid related slugs", () => {
    const known = new Set([...DG_SLUGS, ...REUSED_EXISTING]);
    for (const [slug, tool] of Object.entries(DG_TOOLS)) {
      expect(tool.nameKh, slug).toMatch(KHMER);
      expect(tool.overview[1], slug).toMatch(KHMER);
      expect(tool.use[1], slug).toMatch(KHMER);
      expect(tool.limit[1], slug).toMatch(KHMER);
      const names = new Set(tool.options.map((o) => o.name));
      for (const sample of tool.samples)
        for (const key of Object.keys(sample)) expect(names.has(key) || key === "input", `${slug}: ${key}`).toBe(true);
      for (const r of tool.related) expect(known.has(r), `${slug} -> ${r}`).toBe(true);
    }
  });
  it("every sample picks values the tool's own select options allow, so Run is never blocked in the form", () => {
    const bad: string[] = [];
    for (const [slug, tool] of Object.entries(DG_TOOLS))
      for (const opt of tool.options) {
        if (opt.type !== "select") continue;
        const allowed = new Set((opt.options ?? []).map((x) => x.value));
        for (const sample of tool.samples) {
          const v = (sample as Record<string, unknown>)[opt.name];
          if (v !== undefined && !allowed.has(String(v))) bad.push(`${slug}: ${opt.name}=${String(v)}`);
        }
      }
    expect(bad).toEqual([]);
  });
  it("runs both samples of every tool, deterministically, with non-empty output", async () => {
    for (const [slug, tool] of Object.entries(DG_TOOLS)) {
      for (const sample of tool.samples) {
        const a = await runSample(tool, sample).catch((e) => `ERR ${String(e)}`);
        // mp4/webm need WebCodecs, which Node does not have; the avi sample covers the video path.
        expect(a.startsWith("ERR"), `${slug}: ${a.slice(0, 120)}`).toBe(false);
        expect(a.length, slug).toBeGreaterThan(1);
        expect(await runSample(tool, sample), slug).toBe(a);
      }
    }
  }, 180_000);
  it("has a complete bilingual doc for each tool", () => {
    expect(DATAGEN_DOCS).toHaveLength(588);
    for (const d of DATAGEN_DOCS) {
      expect(d.overview.kh, d.slug).toMatch(KHMER);
      expect((d.examples.basic[0]?.output ?? "").length, d.slug).toBeGreaterThan(1);
      expect(d.fields.length, d.slug).toBe(DG_TOOLS[d.slug].options.length);
      expect(d.related.length, d.slug).toBeGreaterThan(0);
    }
  });
});
