/* Captures deterministic engine output for every basic and advanced Docker Tools sample into src/tools/docs/docker/expected-outputs.json.
 * Every Docker tool is a pure browser tool (no daemon, no network), so every sample is run. */
import { writeFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { loadDockerTsBundle } from "./load-docker-ts.mjs";

// Tools that read YAML, XML or HTML may need a DOM; Node has none.
const dom = new JSDOM();
for (const k of ["document", "DOMParser", "XMLSerializer", "Node"]) globalThis[k] = dom.window[k];

const { docker, samples } = await loadDockerTsBundle({
  docker: "@/tools/client/docker/index.ts",
  samples: "@/tools/docs/docker/samples.ts",
});

const captured = {};
let count = 0;
for (const [slug, tool] of Object.entries(docker.DOCKER_TOOLS)) {
  captured[slug] = [await samples.runSample(tool, tool.samples[0]), await samples.runSample(tool, tool.samples[1])];
  count += 2;
}
writeFileSync(new URL("../src/tools/docs/docker/expected-outputs.json", import.meta.url), JSON.stringify(captured, null, 2) + "\n", "utf8");
console.log(`Captured ${count} Docker example outputs across ${Object.keys(captured).length} tools.`);
