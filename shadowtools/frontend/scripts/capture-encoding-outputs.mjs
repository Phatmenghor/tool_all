/* Captures real engine output for every basic and advanced Encoding sample into src/tools/docs/encoding/expected-outputs.json. */
import { writeFileSync } from "node:fs";
import { loadEncodingTsBundle } from "./load-encoding-ts.mjs";

const { enc, out } = await loadEncodingTsBundle({
  enc: "@/tools/client/encoding/index.ts",
  out: "@/tools/docs/encoding/example-output.ts",
});
const captured = {};
let count = 0;
for (const [slug, tool] of Object.entries(enc.ENCODING_TOOLS)) {
  captured[slug] = [];
  for (const sample of tool.samples) {
    const res = await tool.run(out.sampleInput(sample));
    captured[slug].push(out.encodingExampleOutput(res));
    count += 1;
  }
}
writeFileSync(
  new URL("../src/tools/docs/encoding/expected-outputs.json", import.meta.url),
  JSON.stringify(captured, null, 2) + "\n",
  "utf8",
);
console.log(`Captured ${count} Encoding example outputs across ${Object.keys(captured).length} tools.`);
