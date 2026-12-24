/* Refreshes XML documentation outputs after a reviewed engine or fixture change. */
import { writeFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import xml from "../src/tools/client/xml/index.ts";
import json from "../src/tools/client/json/index.ts";
import samples from "../src/tools/docs/xml/samples.ts";
import inputs from "../src/tools/client/xml/__tests__/sample-input.ts";
import outputs from "../src/tools/client/xml/__tests__/documented-output.ts";

const { window } = new JSDOM();
for (const key of ["document", "DOMParser", "XMLSerializer", "XPathResult"]) globalThis[key] = window[key];
const { xmlSamples, advancedXmlSample } = samples;
const output = {};
for (const [slug, fixture] of Object.entries(xmlSamples)) {
  const run = xml.XML_ENGINES[slug] ?? json.JSON_ENGINES[slug];
  output[slug] = [];
  for (const example of [fixture, advancedXmlSample(slug, fixture)]) {
    const input = await inputs.sampleInput(slug, example);
    const result = await run(input);
    output[slug].push(await outputs.documentedOutput(slug, result, input));
  }
}
writeFileSync(new URL("../src/tools/docs/xml/expected-outputs.json", import.meta.url), JSON.stringify(output, null, 2) + "\n");
process.stdout.write(`Captured ${Object.keys(output).length * 2} engine outputs.\n`);
