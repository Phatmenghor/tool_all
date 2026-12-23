/* Every Nginx tool runs with its default options and example presets for every nginx version, and its output validates. */
import { describe, expect, it } from "vitest";
import { NGINX_VERSIONS } from "../target";
import { TextOut } from "../../shared/report";
import { TOOLS, NGINX_ENGINES } from "../index";

function defaults(slug: string): Record<string, unknown> {
  const def = TOOLS.find((t) => t.slug === slug)!;
  return Object.fromEntries(def.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
}

describe("nginx tools", () => {
  for (const def of TOOLS) {
    it(`${def.slug}: defaults and presets run on every version`, async () => {
      const presets = [{}, ...(def.examples ?? []).map((e) => e.options)];
      for (const v of NGINX_VERSIONS) {
        for (const p of presets) {
          for (const output of ["conf", "full"]) {
            const options = {
              ...defaults(def.slug),
              ...p,
              nginxVersion: v,
              ...(def.options.some((o) => o.name === "output") ? { output } : {}),
            };
            const r = await NGINX_ENGINES[def.slug]({ text: "", options });
            expect(r instanceof TextOut || typeof r === "object", def.slug).toBe(true);
            if (r instanceof TextOut && r.meta.valid !== undefined) {
              expect(
                Number(r.meta.warnings) + Number(r.meta.errors),
                `${def.slug} ${v} ${output} ${JSON.stringify(p)}\n${r.text}\n${JSON.stringify(r.meta.issues)}`,
              ).toBe(0);
            }
          }
        }
      }
    });
  }
});
