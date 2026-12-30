import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { MIGRATED_PDF_SLUGS } from "@/tools/pdf/operations";

const inventory = "../../docs/report/inventory.jsonl";

/** Every inventory tool must belong to a group that a UI-pass task covers. COVERAGE=1 writes the counts. */
describe.runIf(existsSync(inventory))("task queue coverage", () => {
  it("assigns every inventory tool to a group", () => {
    const bySlug = new Map<string, string>();
    for (const [group, slugs] of Object.entries(CLIENT_CATEGORY_SLUGS)) for (const slug of slugs) bySlug.set(slug, group);
    for (const slug of MIGRATED_PDF_SLUGS) bySlug.set(slug, "pdf");
    const counts: Record<string, number> = {};
    const missing: string[] = [];
    for (const line of readFileSync(inventory, "utf8").split("\n").filter(Boolean)) {
      const { slug, strategy } = JSON.parse(line) as { slug: string; strategy: string };
      if (strategy === "SERVER_API") continue; // the Free API page: task W21
      const group = bySlug.get(slug);
      if (group) counts[group] = (counts[group] ?? 0) + 1;
      else missing.push(slug);
    }
    if (process.env.COVERAGE) writeFileSync("../../docs/parallel/coverage.json", `${JSON.stringify({ counts, missing }, null, 1)}\n`);
    expect(missing).toEqual([]);
  });
});
