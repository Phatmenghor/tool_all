/* Cross-family contract: docs/cron-tools-manifest.json, groups.ts, the registered engines and the workspace slug sets describe the same 567 tools.
 * The engine checks are skipped while the registry is still empty (tools are written module by module); the manifest/groups checks always run.
 * Run with CRON_ONLY=<prefix,...> to check a subset of slugs while the family is still being written. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { FIXED_NOW, now, withFrozenNow } from "../core/clock";
import { runSample } from "@/tools/docs/cron/samples";
import { CRON_EDITOR_SLUGS, CRON_SENSITIVE_SLUGS } from "@/workspace/screens/cron/slug-sets";
import { describeOption } from "../core/fields";
import { LINKS } from "../core/links";
import { LIMITS } from "../core/errors";
import { GROUP_OF, REUSED_EXISTING, CRON_GROUPS, CRON_SLUGS, dbGroupSlug } from "../groups";
import { CRON_ENGINES, CRON_TOOLS } from "..";

interface Manifest {
  groups: { slug: string; name: string; count: number }[];
  reusedExisting: string[];
  links: { slug: string; groupSlug: string; name: string }[];
  tools: { slug: string; name: string; groupSlug: string; order: number; mode: string }[];
}
const manifest = JSON.parse(readFileSync("../../docs/cron-tools-manifest.json", "utf8")) as Manifest;
const only = (process.env.CRON_ONLY ?? "").split(",").filter(Boolean);
const registered = Object.keys(CRON_TOOLS);
const registryEmpty = registered.length === 0;
const slugs = registered.filter((s) => only.length === 0 || only.some((p) => s.startsWith(p)));
const khmer = /[\u1780-\u17ff]/;
const everyClientSlug = new Set(Object.values(CLIENT_CATEGORY_SLUGS).flat() as string[]);

describe("manifest and groups.ts", () => {
  it("has 567 tools, 21 groups, 3 links and unique slugs", () => {
    expect(manifest.tools).toHaveLength(567);
    expect(manifest.groups).toHaveLength(21);
    expect(manifest.links).toHaveLength(3);
    expect(new Set(manifest.tools.map((t) => t.slug)).size).toBe(567);
    expect(manifest.tools.map((t) => t.order)).toEqual(manifest.tools.map((_, i) => i + 1));
  });
  it("groups mirror the manifest groups, tools, order, names and links", () => {
    expect(CRON_GROUPS.map((g) => [g.slug, g.name, g.tools.length])).toEqual(manifest.groups.map((g) => [g.slug, g.name, g.count]));
    expect(CRON_SLUGS).toEqual(manifest.tools.map((t) => t.slug));
    for (const g of CRON_GROUPS)
      for (const [slug, name] of g.tools) {
        if (REUSED_EXISTING.includes(slug)) continue;
        expect(
          manifest.tools.find((t) => t.slug === slug),
          slug,
        ).toMatchObject({ name, groupSlug: g.slug });
      }
    const fromGroups = CRON_GROUPS.flatMap((g) => g.tools.filter(([s]) => REUSED_EXISTING.includes(s)).map(([s]) => `${s}@${g.slug}`));
    expect(fromGroups.sort()).toEqual(manifest.links.map((l) => `${l.slug}@${l.groupSlug}`).sort());
    expect([...REUSED_EXISTING].sort()).toEqual([...manifest.reusedExisting].sort());
    for (const l of manifest.links)
      expect(CRON_GROUPS.find((g) => g.slug === l.groupSlug)?.tools.find(([s]) => s === l.slug)?.[1], l.slug).toBe(l.name);
  });
  it("has Khmer names and descriptions and a unique database slug per group", () => {
    for (const g of CRON_GROUPS) {
      expect(g.nameKh, g.slug).toMatch(khmer);
      expect(g.descKh, g.slug).toMatch(khmer);
      expect(g.descEn.length, g.slug).toBeGreaterThan(30);
    }
    expect(new Set(CRON_GROUPS.map((g) => dbGroupSlug(g.slug))).size).toBe(21);
  });
  it("registers exactly the 567 new tools in the client category and keeps reused tools out of it", () => {
    expect([...CLIENT_CATEGORY_SLUGS["cron-tools"]]).toEqual(manifest.tools.map((t) => t.slug));
    for (const s of REUSED_EXISTING) {
      expect(CLIENT_CATEGORY_SLUGS["cron-tools"] as readonly string[]).not.toContain(s);
      expect(everyClientSlug.has(s), `${s} must already be a client tool elsewhere`).toBe(true);
    }
    for (const s of CRON_SLUGS) expect(GROUP_OF[s], s).toBeTruthy();
  });
  it("has only client-mode tools (no backend work in this family)", () => {
    expect(manifest.tools.every((t) => t.mode === "client")).toBe(true);
  });
});

describe("clock and slug uniqueness", () => {
  it("freezes the clock only inside withFrozenNow and restores it", async () => {
    const real = now();
    expect(Math.abs(real - Date.now())).toBeLessThan(5000);
    expect(await withFrozenNow(() => now())).toBe(FIXED_NOW);
    expect(new Date(FIXED_NOW).toISOString()).toBe("2026-01-15T12:00:00.000Z");
    expect(Math.abs(now() - Date.now())).toBeLessThan(5000);
    await expect(
      withFrozenNow(() => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(Math.abs(now() - Date.now())).toBeLessThan(5000);
  });
  it("registers no slug in two client categories (a tool belongs to one family; the other family only links it)", () => {
    const owners = new Map<string, string[]>();
    for (const [category, list] of Object.entries(CLIENT_CATEGORY_SLUGS))
      for (const slug of list as readonly string[]) owners.set(slug, [...(owners.get(slug) ?? []), category]);
    const mine = new Set(CRON_SLUGS);
    const clashes = [...owners]
      .filter(([slug, cats]) => mine.has(slug) && cats.length > 1)
      .map(([slug, cats]) => `${slug}: ${cats.join(", ")}`);
    expect(clashes).toEqual([]);
  });
});

describe.skipIf(registryEmpty)("registered engines", () => {
  it.skipIf(only.length > 0)("implement exactly the 567 manifest tools", () => {
    expect(registered.sort()).toEqual([...CRON_SLUGS].sort());
  });
  it("are all part of the manifest", () => {
    for (const s of registered) expect(CRON_SLUGS, s).toContain(s);
  });
  it("match the generated workspace slug sets", () => {
    if (only.length > 0) return;
    expect([...CRON_EDITOR_SLUGS].sort()).toEqual(CRON_SLUGS.filter((s) => CRON_TOOLS[s].input).sort());
    expect([...CRON_SENSITIVE_SLUGS].sort()).toEqual(CRON_SLUGS.filter((s) => CRON_TOOLS[s].sensitive === true).sort());
  });
  it("rejects oversized pasted input through either editor submission path", () => {
    const run = CRON_ENGINES["cron-expression-validator"];
    const oversized = " ".repeat(LIMITS.maxChars + 1);
    expect(() => run({ options: {}, text: oversized })).toThrow(expect.objectContaining({ code: "INPUT_TOO_LARGE" }));
    expect(() => run({ options: { input: oversized }, text: "" })).toThrow(expect.objectContaining({ code: "INPUT_TOO_LARGE" }));
  });
});

describe.skipIf(registryEmpty)("tool specs", () => {
  it("are complete and bilingual, every related slug and reference exists", () => {
    for (const slug of slugs) {
      const t = CRON_TOOLS[slug];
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
      for (const r of t.related) expect(everyClientSlug.has(r), `${slug} related ${r}`).toBe(true);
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
  it("run both samples of every tool to a non-empty result, twice with identical output unless volatile", async () => {
    for (const slug of slugs) {
      const t = CRON_TOOLS[slug];
      for (const sample of t.samples) {
        const a = await runSample(t, sample);
        expect(a.length, `${slug} output`).toBeGreaterThan(0);
        if (!t.volatile) expect(await runSample(t, sample), `${slug} deterministic`).toBe(a);
      }
    }
  }, 120_000);
});
