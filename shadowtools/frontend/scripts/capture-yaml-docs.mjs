/* Records option specifications and repeatable documentation examples from the YAML engines. */
import { writeFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { loadTsBundle } from "./load-yaml-ts.mjs";

const { engine, samples, fixtures, output, content } = await loadTsBundle({
  engine: "@/tools/client/yaml/index.ts",
  samples: "@/tools/docs/yaml/samples.ts",
  fixtures: "@/tools/docs/yaml/sample-input.ts",
  output: "@/tools/docs/yaml/example-output.ts",
  content: "@/tools/docs/yaml/content.ts",
});

const { window } = new JSDOM();
for (const name of ["document", "DOMParser", "XMLSerializer"]) globalThis[name] = window[name];

const snapshot = {};
let failures = 0;
for (const [slug] of Object.entries(content.yamlCopy)) {
  const spec = engine.YAML_TOOLS[slug];
  try {
    const values = [];
    for (const example of [samples.yamlSamples[slug], samples.advancedYamlSamples[slug]]) {
      if (!example) throw new Error("Missing example");
      const result = await spec.run(await fixtures.yamlSampleInput(example));
      values.push(await output.yamlExampleOutput(result));
    }
    for (const option of spec.options) content.yamlField(option);
    snapshot[slug] = { options: spec.options, ...(spec.files ? { files: spec.files } : {}), examples: values };
  } catch (error) {
    failures++;
    console.error(`${slug}: ${error.message}`);
  }
}
window.close();
if (failures) process.exitCode = 1;
else {
  const target = new URL("../src/tools/docs/yaml/examples.json", import.meta.url);
  writeFileSync(target, JSON.stringify(snapshot, null, 2) + "\n");
  console.log(`Recorded ${Object.keys(snapshot).length} pairs of YAML examples.`);
}
