import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { SCAN_TOOLS, TOOLS } from "..";

/* The database seed (V85) is generated from this export, so the export must match the engines. */
describe("nginx spec export", () => {
  it("matches the option fields of every engine", () => {
    const file = resolve(__dirname, "../../../../../../../docs/nginx-tool-specs.json");
    const all = [...TOOLS, ...SCAN_TOOLS];
    // UPDATE_SPECS=1 rewrites the export from the engines (same shape as scripts/export-nginx-specs.mjs).
    if (process.env.UPDATE_SPECS) {
      const specs = all.map((t) => ({
        slug: t.slug,
        name: t.name,
        group: t.group,
        options: t.options,
        examples: ("examples" in t ? t.examples : undefined) ?? ("sample" in t && t.sample ? [t.sample] : []),
      }));
      writeFileSync(file, `${JSON.stringify(specs, null, 2)}\n`);
    }
    const exported: { slug: string; options: unknown }[] = JSON.parse(readFileSync(file, "utf8"));
    const engines = all.map((t) => ({ slug: t.slug, options: JSON.parse(JSON.stringify(t.options)) }));
    expect(exported.map(({ slug, options }) => ({ slug, options }))).toEqual(engines);
  });
});
