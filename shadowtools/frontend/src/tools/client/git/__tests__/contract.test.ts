/* Cross-family contract: docs/git-tools-manifest.json, groups.ts, the registered engines and the workspace slug sets describe the same 870 tools.
 * The engine checks are skipped while the registry is still empty (tools are written module by module); the manifest/groups checks always run.
 * Run with GIT_ONLY=<prefix,...> to check a subset of slugs while the family is still being written. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { FIXED_NOW, now, withFrozenNow } from "../core/clock";
import { runSample } from "@/tools/docs/git/samples";
import { GIT_EDITOR_SLUGS, GIT_SENSITIVE_SLUGS } from "@/workspace/screens/git/slug-sets";
import { TextOut } from "../../shared/report";
import { LIMITS } from "../core/errors";
import { describeOption } from "../core/fields";
import { LINKS } from "../core/links";
import { GROUP_OF, REUSED_EXISTING, GIT_GROUPS, GIT_SLUGS, dbGroupSlug } from "../groups";
import { GIT_ENGINES, GIT_TOOLS } from "..";

interface Manifest {
  groups: { slug: string; name: string; count: number }[];
  reusedExisting: string[];
  links: { slug: string; groupSlug: string; name: string }[];
  tools: { slug: string; name: string; groupSlug: string; order: number; mode: string }[];
}
const manifest = JSON.parse(readFileSync("../../docs/git-tools-manifest.json", "utf8")) as Manifest;
const only = (process.env.GIT_ONLY ?? "").split(",").filter(Boolean);
const registered = Object.keys(GIT_TOOLS);
const registryEmpty = registered.length === 0;
const slugs = registered.filter((s) => only.length === 0 || only.some((p) => s.startsWith(p)));
const khmer = /[\u1780-\u17ff]/;
const everyClientSlug = new Set(Object.values(CLIENT_CATEGORY_SLUGS).flat() as string[]);

describe("manifest and groups.ts", () => {
  it("has 870 tools, 31 groups, 10 links and unique slugs", () => {
    expect(manifest.tools).toHaveLength(870);
    expect(manifest.groups).toHaveLength(31);
    expect(manifest.links).toHaveLength(10);
    expect(new Set(manifest.tools.map((t) => t.slug)).size).toBe(870);
    expect(manifest.tools.map((t) => t.order)).toEqual(manifest.tools.map((_, i) => i + 1));
  });
  it("groups mirror the manifest groups, tools, order, names and links", () => {
    expect(GIT_GROUPS.map((g) => [g.slug, g.name, g.tools.length])).toEqual(manifest.groups.map((g) => [g.slug, g.name, g.count]));
    expect(GIT_SLUGS).toEqual(manifest.tools.map((t) => t.slug));
    for (const g of GIT_GROUPS)
      for (const [slug, name] of g.tools) {
        if (REUSED_EXISTING.includes(slug)) continue;
        expect(
          manifest.tools.find((t) => t.slug === slug),
          slug,
        ).toMatchObject({ name, groupSlug: g.slug });
      }
    const fromGroups = GIT_GROUPS.flatMap((g) => g.tools.filter(([s]) => REUSED_EXISTING.includes(s)).map(([s]) => `${s}@${g.slug}`));
    expect(fromGroups.sort()).toEqual(manifest.links.map((l) => `${l.slug}@${l.groupSlug}`).sort());
    expect([...REUSED_EXISTING].sort()).toEqual([...manifest.reusedExisting].sort());
    for (const l of manifest.links)
      expect(GIT_GROUPS.find((g) => g.slug === l.groupSlug)?.tools.find(([s]) => s === l.slug)?.[1], l.slug).toBe(l.name);
  });
  it("has Khmer names and descriptions and a unique database slug per group", () => {
    for (const g of GIT_GROUPS) {
      expect(g.nameKh, g.slug).toMatch(khmer);
      expect(g.descKh, g.slug).toMatch(khmer);
      expect(g.descEn.length, g.slug).toBeGreaterThan(30);
    }
    expect(new Set(GIT_GROUPS.map((g) => dbGroupSlug(g.slug))).size).toBe(31);
  });
  it("registers exactly the 870 new tools in the client category and keeps reused tools out of it", () => {
    expect([...CLIENT_CATEGORY_SLUGS["git-tools"]]).toEqual(manifest.tools.map((t) => t.slug));
    for (const s of REUSED_EXISTING) {
      expect(CLIENT_CATEGORY_SLUGS["git-tools"] as readonly string[]).not.toContain(s);
      expect(everyClientSlug.has(s), `${s} must already be a client tool elsewhere`).toBe(true);
    }
    for (const s of GIT_SLUGS) expect(GROUP_OF[s], s).toBeTruthy();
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
    const mine = new Set(GIT_SLUGS);
    const clashes = [...owners]
      .filter(([slug, cats]) => mine.has(slug) && cats.length > 1)
      .map(([slug, cats]) => `${slug}: ${cats.join(", ")}`);
    expect(clashes).toEqual([]);
  });
});

describe.skipIf(registryEmpty)("registered engines", () => {
  it("reads the textarea option when the main text is empty", async () => {
    const run = GIT_ENGINES["git-log-to-csv-converter"];
    const result = await run({ text: "", options: { input: "1a2b3c4 fix parser" } });
    expect(result).toBeInstanceOf(TextOut);
    expect((result as TextOut).text).toBe("hash,author,email,date,subject,files,added,deleted,merge\n1a2b3c4,,,,fix parser,0,0,0,no\n");
  });

  it("rejects oversized text from both the editor and the textarea option", () => {
    const run = GIT_ENGINES["git-log-search-tool"];
    const input = "a".repeat(LIMITS.maxChars + 1);
    expect(() => run({ text: input, options: {} })).toThrow(expect.objectContaining({ code: "INPUT_TOO_LARGE" }));
    expect(() => run({ text: "", options: { input } })).toThrow(expect.objectContaining({ code: "INPUT_TOO_LARGE" }));
  });

  it.skipIf(only.length > 0)("implement exactly the 870 manifest tools", () => {
    expect(registered.sort()).toEqual([...GIT_SLUGS].sort());
  });
  it("are all part of the manifest", () => {
    for (const s of registered) expect(GIT_SLUGS, s).toContain(s);
  });
  it("match the generated workspace slug sets", () => {
    if (only.length > 0) return;
    expect([...GIT_EDITOR_SLUGS].sort()).toEqual(GIT_SLUGS.filter((s) => GIT_TOOLS[s].input).sort());
    expect([...GIT_SENSITIVE_SLUGS].sort()).toEqual(GIT_SLUGS.filter((s) => GIT_TOOLS[s].sensitive === true).sort());
  });
});

describe.skipIf(registryEmpty)("tool specs", () => {
  it("are complete and bilingual, every related slug and reference exists", () => {
    for (const slug of slugs) {
      const t = GIT_TOOLS[slug];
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
      const t = GIT_TOOLS[slug];
      for (const sample of t.samples) {
        const a = await runSample(t, sample);
        expect(a.length, `${slug} output`).toBeGreaterThan(0);
        if (!t.volatile) expect(await runSample(t, sample), `${slug} deterministic`).toBe(a);
      }
    }
  }, 120_000);
});
