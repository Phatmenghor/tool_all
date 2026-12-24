/* Captures deterministic engine output for every basic and advanced UUID & ID sample into src/tools/docs/uuid/expected-outputs.json. */
import { writeFileSync } from "node:fs";
import { loadUuidTsBundle } from "./load-uuid-ts.mjs";

const { uuid, samples } = await loadUuidTsBundle({
  uuid: "@/tools/client/uuid/index.ts",
  samples: "@/tools/docs/uuid/samples.ts",
});

const captured = {};
let count = 0;
for (const [slug, tool] of Object.entries(uuid.UUID_TOOLS)) {
  const basic = await samples.runSample(tool, tool.samples[0]);
  const advanced = await samples.runSample(tool, tool.samples[1]);
  captured[slug] = [basic, advanced];
  count += 2;
}

writeFileSync(new URL("../src/tools/docs/uuid/expected-outputs.json", import.meta.url), JSON.stringify(captured, null, 2) + "\n", "utf8");
console.log(`Captured ${count} UUID example outputs across ${Object.keys(captured).length} tools.`);
