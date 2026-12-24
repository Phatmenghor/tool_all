import { readFileSync, writeFileSync } from "node:fs";

const directory = new URL("../src/tools/docs/crypto/", import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, directory), "utf8"));
const catalog = read("catalog.json");
const samples = read("../../client/crypto/samples/samples.json");
const { outputs, random } = read("expected-outputs.json");
const examples = {};
for (const { slug } of catalog) {
  if (!samples[slug] || !outputs[slug]) continue;
  examples[slug] = samples[slug].map((sample, i) => ({
    input: sample,
    output: outputs[slug][i],
    variable: random[slug][i],
  }));
}
writeFileSync(new URL("examples.json", directory), JSON.stringify(examples, null, 1) + "\n");
console.log(`Exported examples for ${Object.keys(examples).length} Crypto tools.`);
