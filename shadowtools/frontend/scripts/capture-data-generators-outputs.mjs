/* Captures deterministic engine output for every basic and advanced Data Generators sample into src/tools/docs/datagen/expected-outputs.json. */
import { writeFileSync } from "node:fs";
import { loadUuidTsBundle } from "./load-uuid-ts.mjs";

const { dg, samples } = await loadUuidTsBundle({
  dg: "@/tools/client/datagen/index.ts",
  samples: "@/tools/docs/datagen/samples.ts",
});

const captured = {};
let count = 0;
for (const [slug, tool] of Object.entries(dg.DG_TOOLS)) {
  captured[slug] = [await samples.runSample(tool, tool.samples[0]), await samples.runSample(tool, tool.samples[1])];
  count += 2;
}
writeFileSync(
  new URL("../src/tools/docs/datagen/expected-outputs.json", import.meta.url),
  JSON.stringify(captured, null, 2) + "\n",
  "utf8",
);
console.log(`Captured ${count} Data Generators example outputs across ${Object.keys(captured).length} tools.`);
