/* Captures deterministic engine output for every basic and advanced URL Tools sample into src/tools/docs/url/expected-outputs.json.
 * Tools that need the backend (network, RDAP, short-link modes of the manifest) are not run: they get a fixed note instead of an output. */
import { readFileSync, writeFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { loadUrlTsBundle } from "./load-url-ts.mjs";

// HTML-reading tools (link extractors, meta checkers) need a DOM; Node has none.
const dom = new JSDOM();
for (const k of ["document", "DOMParser", "XMLSerializer", "Node"]) globalThis[k] = dom.window[k];

const { url, samples } = await loadUrlTsBundle({
  url: "@/tools/client/url/index.ts",
  samples: "@/tools/docs/url/samples.ts",
});
const manifest = JSON.parse(readFileSync(new URL("../../../docs/url-tools-manifest.json", import.meta.url), "utf8"));
const serverModes = new Map(manifest.tools.filter((t) => t.mode !== "client").map((t) => [t.slug, t.mode]));

const captured = {};
let count = 0;
for (const [slug, tool] of Object.entries(url.URL_TOOLS)) {
  if (serverModes.has(slug)) {
    captured[slug] = [samples.SERVER_EXAMPLE_NOTE, samples.SERVER_EXAMPLE_NOTE];
    continue;
  }
  captured[slug] = [await samples.runSample(tool, tool.samples[0]), await samples.runSample(tool, tool.samples[1])];
  count += 2;
}
writeFileSync(new URL("../src/tools/docs/url/expected-outputs.json", import.meta.url), JSON.stringify(captured, null, 2) + "\n", "utf8");
console.log(
  `Captured ${count} URL example outputs across ${Object.keys(captured).length} tools (${serverModes.size} server-mode tools carry a fixed note).`,
);
