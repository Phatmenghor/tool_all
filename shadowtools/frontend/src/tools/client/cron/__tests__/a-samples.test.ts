/* Agent A: every tool of the A modules runs both documentation samples (frozen clock), deterministically, with complete bilingual specs. */
import { describe, expect, it } from "vitest";
import { runSample } from "@/tools/docs/cron/samples";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { LINKS } from "../core/links";
import type { CronTool } from "../core/spec";
import { scheduleTools } from "../tools/schedules";
import { parsingTools } from "../tools/parsing";
import { validationTools } from "../tools/validation";
import { calculatorTools } from "../tools/calculators";
import { timezoneTools } from "../tools/timezones";
import { generatorTools } from "../tools/generators";
import { conversionTools } from "../tools/conversion";

const khmer = /[\u1780-\u17ff]/;
const everySlug = new Set(Object.values(CLIENT_CATEGORY_SLUGS).flat() as string[]);
const groups: Record<string, Record<string, CronTool>> = {
  schedules: scheduleTools,
  parsing: parsingTools,
  validation: validationTools,
  calculators: calculatorTools,
  timezones: timezoneTools,
  generators: generatorTools,
  conversion: conversionTools,
};
const only = (process.env.A_ONLY ?? "").split(",").filter(Boolean);

for (const [name, tools] of Object.entries(groups)) {
  if (only.length && !only.includes(name)) continue;
  describe(`A ${name}`, () => {
    it("has the expected slugs in the manifest", () => {
      for (const slug of Object.keys(tools)) expect(everySlug.has(slug), slug).toBe(true);
    });
    for (const [slug, t] of Object.entries(tools)) {
      it(`${slug}: spec is complete and both samples run`, async () => {
        expect(t.nameKh).toMatch(khmer);
        for (const p of [t.overview, t.use, t.limit]) {
          expect(p[0].length).toBeGreaterThan(20);
          expect(p[1]).toMatch(khmer);
        }
        expect(t.refs.length).toBeGreaterThan(0);
        for (const r of t.refs) expect(LINKS[r], `ref ${r}`).toBeTruthy();
        for (const r of t.related) expect(everySlug.has(r), `related ${r}`).toBe(true);
        for (const o of t.options) {
          expect(o.desc, `${slug}.${o.name} desc`).toBeTruthy();
          expect(o.desc![1]).toMatch(khmer);
        }
        for (const s of t.samples) {
          const a = await runSample(t, s);
          expect(a.length).toBeGreaterThan(0);
          expect(a).not.toMatch(/undefined|NaN|\[object/);
          expect(await runSample(t, s)).toBe(a);
        }
      });
    }
  });
}
