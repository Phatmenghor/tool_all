/* Captures real API engine outputs for every basic and advanced sample into src/tools/docs/api/expected-outputs.json. */
import { writeFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { loadApiTsBundle } from "./load-api-ts.mjs";

const dom = new JSDOM();
for (const k of ["document", "DOMParser", "XMLSerializer", "XPathResult", "Node"]) globalThis[k] = dom.window[k];

const { apiMod, outMod, manifestMod } = await loadApiTsBundle({
  apiMod: "@/tools/client/api/index.ts",
  outMod: "@/tools/docs/api/example-output.ts",
  manifestMod: "@/tools/client/api/manifest.ts",
});
const captured = {};
let count = 0;
try {
  for (const row of manifestMod.API_MANIFEST) {
    if (row[4]) continue;
    const tool = apiMod.API_TOOLS[row[0]];
    if (!tool) throw new Error(`Missing engine for ${row[0]}`);
    captured[row[0]] = [await outMod.apiExampleOutput(tool, tool.samples[0]), await outMod.apiExampleOutput(tool, tool.samples[1])];
    count += 2;
  }
} finally {
  dom.window.close();
}
writeFileSync(new URL("../src/tools/docs/api/expected-outputs.json", import.meta.url), JSON.stringify(captured, null, 2) + "\n", "utf8");
console.log(`Captured ${count} API example outputs across ${Object.keys(captured).length} tools.`);
