/* Spec check of agent C's 202 tools against the shared registry (same rules as contract.test.ts, applied only to C's slugs). */
import { describe, expect, it } from "vitest";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { runSample } from "@/tools/docs/cron/samples";
import { describeOption } from "../core/fields";
import { LINKS } from "../core/links";
import { CRON_TOOLS } from "..";
import { automationTools } from "../tools/automation";
import { monitoringTools } from "../tools/monitoring";
import { reliabilityTools } from "../tools/reliability";
import { troubleshootingTools } from "../tools/troubleshooting";
import { visualizationTools } from "../tools/visualization";
import { learnTools } from "../tools/learn";

const khmer = /[\u1780-\u17ff]/;
const every = new Set(Object.values(CLIENT_CATEGORY_SLUGS).flat() as string[]);
const mine = [automationTools, monitoringTools, reliabilityTools, troubleshootingTools, visualizationTools, learnTools].flatMap((m) =>
  Object.keys(m),
);

describe("agent C tools in the registry", () => {
  it("are 202 unique slugs, all registered", () => {
    expect(mine).toHaveLength(202);
    expect(new Set(mine).size).toBe(202);
    for (const s of mine) expect(CRON_TOOLS[s], s).toBeDefined();
  });
  it("have bilingual texts, valid refs, related slugs and option descriptions", () => {
    const bad: string[] = [];
    const ck = (c: boolean, m: string) => {
      if (!c) bad.push(m);
    };
    for (const slug of mine) {
      const t = CRON_TOOLS[slug];
      ck(khmer.test(t.nameKh), `${slug} nameKh`);
      for (const p of [t.overview, t.use, t.limit]) ck(p[0].length > 20 && khmer.test(p[1]), `${slug} text`);
      ck(t.samples.length >= 2 && t.refs.length > 0, `${slug} samples/refs`);
      for (const r of t.refs) ck(Boolean(LINKS[r]), `${slug} ref ${r}`);
      for (const r of t.related) ck(every.has(r), `${slug} related ${r}`);
      const names = t.options.map((o) => o.name);
      ck(new Set(names).size === names.length, `${slug} duplicate option`);
      for (const o of t.options) ck(khmer.test(describeOption(o)?.[1] ?? ""), `${slug}.${o.name} kh description`);
      if (t.input) ck(names.includes("input"), `${slug} input option`);
      for (const s of t.samples) for (const k of Object.keys(s)) ck(names.includes(k), `${slug} sample key ${k}`);
    }
    expect(bad).toEqual([]);
  });
  it("run every sample under the frozen clock twice with identical output", async () => {
    for (const slug of mine) {
      const t = CRON_TOOLS[slug];
      for (const sample of t.samples) {
        const a = await runSample(t, sample);
        expect(a.length, slug).toBeGreaterThan(0);
        expect(await runSample(t, sample), `${slug} deterministic`).toBe(a);
      }
    }
  });
});
