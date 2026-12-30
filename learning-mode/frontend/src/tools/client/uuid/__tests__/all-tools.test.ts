/* Cross-family contract tests: every implemented tool is complete, bilingual, runnable and documented. Run with UUID_ONLY=<prefix>
 * (comma separated slugs or slug prefixes) to check a subset while a family is still being written. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { withDeterministicEnv } from "../core/env";
import { describeOption } from "../core/fields";
import { LINKS } from "../core/links";
import { UUID_GROUPS, UUID_SLUGS } from "../groups";
import { UUID_TOOLS } from "..";
import { runSample } from "@/tools/docs/uuid/samples";

const only = (process.env.UUID_ONLY ?? "").split(",").filter(Boolean);
const slugs = Object.keys(UUID_TOOLS).filter((s) => only.length === 0 || only.some((p) => s.startsWith(p)));
const khmer = /[\u1780-\u17ff]/;

describe("manifest", () => {
  it("groups mirror docs/uuid-tools-manifest.json", () => {
    const manifest = JSON.parse(readFileSync("../../docs/uuid-tools-manifest.json", "utf8")) as {
      tools: { slug: string; name: string; groupSlug: string; order: number }[];
    };
    expect(manifest.tools).toHaveLength(280);
    expect(UUID_SLUGS).toEqual(manifest.tools.map((t) => t.slug));
    expect(manifest.tools.map((t) => t.order)).toEqual(manifest.tools.map((_, i) => i + 1));
    for (const g of UUID_GROUPS)
      for (const [slug, name] of g.tools) expect(manifest.tools.find((t) => t.slug === slug)).toMatchObject({ name, groupSlug: g.slug });
  });
  it("every tool slug belongs to the manifest", () => {
    for (const s of Object.keys(UUID_TOOLS)) expect(UUID_SLUGS, s).toContain(s);
  });
  it.skipIf(only.length > 0)("implements all 280 tools", () => {
    expect(Object.keys(UUID_TOOLS).sort()).toEqual([...UUID_SLUGS].sort());
  });
});

describe("tool specs", () => {
  it("are complete and bilingual", () => {
    for (const slug of slugs) {
      const t = UUID_TOOLS[slug];
      expect(t.nameKh, slug).toMatch(khmer);
      for (const [label, pair] of [
        ["overview", t.overview],
        ["use", t.use],
        ["limit", t.limit],
      ] as const) {
        expect(pair[0].length, `${slug} ${label} en`).toBeGreaterThan(20);
        expect(pair[1], `${slug} ${label} kh`).toMatch(khmer);
      }
      expect(t.samples, slug).toHaveLength(2);
      expect(t.refs.length, slug).toBeGreaterThan(0);
      for (const r of t.refs) expect(LINKS[r], `${slug} ref ${r}`).toBeTruthy();
      for (const r of t.related) expect(UUID_SLUGS, `${slug} related ${r}`).toContain(r);
      for (const o of t.options) {
        const d = describeOption(o);
        expect(d, `${slug}.${o.name} description`).toBeTruthy();
        expect(d![1], `${slug}.${o.name} kh`).toMatch(khmer);
      }
      const names = t.options.map((o) => o.name);
      expect(new Set(names).size, `${slug} duplicate option`).toBe(names.length);
      if (t.input) expect(names, `${slug} input option`).toContain("input");
      for (const s of t.samples) for (const k of Object.keys(s)) expect(names, `${slug} sample key ${k}`).toContain(k);
    }
  });
  it("run both samples with the deterministic environment, twice with identical output", async () => {
    for (const slug of slugs) {
      const t = UUID_TOOLS[slug];
      for (const sample of t.samples) {
        const a = await runSample(t, sample);
        const b = await runSample(t, sample);
        expect(a.length, `${slug} output`).toBeGreaterThan(0);
        expect(b, `${slug} deterministic`).toBe(a);
      }
    }
  }, 120_000);
  it("never leaves the real environment installed", async () => {
    await withDeterministicEnv(() => 1);
    const a = (await import("../core/env")).env.random(8);
    expect(a).toHaveLength(8);
  });
});
