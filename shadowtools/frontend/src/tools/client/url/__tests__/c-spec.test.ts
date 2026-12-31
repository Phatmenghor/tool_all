/* Contract of agent C's tools: complete bilingual specs, valid refs and related slugs, and both samples run (twice, same output). */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { describeOption } from "../core/fields";
import { LINKS } from "../core/links";
import type { UrlTool } from "../core/spec";
import { routingTools } from "../tools/routing";
import { protocolTools } from "../tools/protocols";
import { codeTools } from "../tools/code";
import { learnTools } from "../tools/learn";
import { networkTools } from "../tools/network";
import { shortlinkTools } from "../tools/shortlink";

const URL_TOOLS: Record<string, UrlTool> = {
  ...routingTools,
  ...protocolTools,
  ...codeTools,
  ...learnTools,
  ...networkTools,
  ...shortlinkTools,
};
import { runSample } from "@/tools/docs/url/samples";

interface M {
  tools: { slug: string; groupSlug: string; mode: string }[];
  links: { slug: string }[];
}
const m = JSON.parse(readFileSync("../../docs/url-tools-manifest.json", "utf8")) as M;
const GROUPS = ["url-pattern-routing-tools", "special-url-protocol-tools", "programming-integration", "learning-references"];
const mine = m.tools.filter((t) => (t.mode === "client" && GROUPS.includes(t.groupSlug)) || t.mode.startsWith("server-"));
const known = new Set([...m.tools.map((t) => t.slug), ...m.links.map((l) => l.slug)]);
const khmer = /[\u1780-\u17ff]/;
const clientMine = mine.filter((t) => t.mode === "client" && URL_TOOLS[t.slug]);

describe("agent C tool specs", () => {
  it("counts", () => {
    expect(mine.length).toBe(157);
  });
  it("every implemented tool is complete", () => {
    for (const { slug } of mine) {
      const t = URL_TOOLS[slug];
      if (!t) continue;
      expect(t.nameKh, slug).toMatch(khmer);
      for (const p of [t.overview, t.use, t.limit]) {
        expect(p[0].length, slug).toBeGreaterThan(20);
        expect(p[1], slug).toMatch(khmer);
      }
      expect(t.samples).toHaveLength(2);
      expect(JSON.stringify(t.samples[0])).not.toBe(JSON.stringify(t.samples[1]));
      for (const r of t.refs) expect(LINKS[r], `${slug} ref ${r}`).toBeTruthy();
      expect(t.refs.length).toBeGreaterThan(0);
      for (const r of t.related) expect(known.has(r) || r in URL_TOOLS, `${slug} related ${r}`).toBe(true);
      expect(t.related).not.toContain(slug);
      for (const o of t.options) expect(describeOption(o)?.[1], `${slug}.${o.name}`).toMatch(khmer);
      const names = t.options.map((o) => o.name);
      expect(new Set(names).size).toBe(names.length);
      if (t.input) expect(names).toContain("input");
      for (const s of t.samples) for (const k of Object.keys(s)) expect(names, `${slug} sample key ${k}`).toContain(k);
    }
  });
  it("tools differ from each other", () => {
    const seen = new Map<string, string>();
    for (const { slug } of mine) {
      const t = URL_TOOLS[slug];
      if (!t) continue;
      expect(seen.get(t.overview[0]), `${slug} overview duplicates ${seen.get(t.overview[0])}`).toBeUndefined();
      seen.set(t.overview[0], slug);
    }
  });
  it("both samples of every client tool run to a non-error result, deterministically", async () => {
    for (const { slug } of clientMine) {
      const t = URL_TOOLS[slug];
      for (const s of t.samples) {
        const a = await runSample(t, s);
        expect(a.length, slug).toBeGreaterThan(5);
        if (!t.volatile) expect(await runSample(t, s), slug).toBe(a);
      }
    }
  });
});
