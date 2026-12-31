/* Captures deterministic engine output for every basic and advanced Cron Tools sample into src/tools/docs/cron/expected-outputs.json.
 * The clock is frozen at 2026-01-15 12:00:00 UTC (core/clock.ts, applied by runSample), so next-run and time-left outputs are reproducible.
 * Every sample is run twice and a different second result fails the capture (unless the spec is `volatile`, for example random). */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { loadCronTsBundle } from "./load-cron-ts.mjs";

const dom = new JSDOM();
for (const k of ["document", "DOMParser", "XMLSerializer", "Node"]) globalThis[k] = dom.window[k];

const { cron, samples } = await loadCronTsBundle({
  cron: "@/tools/client/cron/index.ts",
  samples: "@/tools/docs/cron/samples.ts",
});

const captured = {};
let count = 0;
for (const [slug, tool] of Object.entries(cron.CRON_TOOLS)) {
  const out = [];
  for (const sample of tool.samples) {
    const first = await samples.runSample(tool, sample);
    if (!tool.volatile)
      assert.equal(
        await samples.runSample(tool, sample),
        first,
        `${slug}: output is not reproducible (does it read the real clock instead of core/clock.ts?)`,
      );
    out.push(first);
    count += 1;
  }
  captured[slug] = out;
}
writeFileSync(new URL("../src/tools/docs/cron/expected-outputs.json", import.meta.url), JSON.stringify(captured, null, 2) + "\n", "utf8");
console.log(`Captured ${count} Cron example outputs across ${Object.keys(captured).length} tools (clock frozen at 2026-01-15T12:00:00Z).`);
