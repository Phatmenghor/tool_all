/* Capture documentation examples by executing the registered engines over public test fixtures. */
import { writeFileSync } from "node:fs";
import { loadJwtTsBundle } from "./load-jwt-ts.mjs";

const { jwt, examples, labels } = await loadJwtTsBundle({
  jwt: "@/tools/client/jwt/index.ts",
  examples: "@/tools/client/jwt/core/example.ts",
  labels: "@/tools/client/jwt/core/labels.ts",
});

async function captureMissingInput(tool) {
  const field = tool.options.find(({ required }) => required);
  if (!field) return undefined;
  const options = { ...tool.samples[0] };
  delete options[field.name];
  const messages = [];
  const previousDocument = globalThis.document;
  try {
    for (const lang of ["en", "km"]) {
      globalThis.document = { documentElement: { lang } };
      try {
        await tool.run({ text: "", files: [], options });
        return undefined;
      } catch (error) {
        if (error.code !== "MISSING_OPTION") return undefined;
        messages.push(error.message);
      }
    }
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
  return { field: field.name, messages };
}

const guides = {};
const expected = {};
const notices = {};
for (const [slug, tool] of Object.entries(jwt.JWT_TOOLS)) {
  const { run, ...guide } = tool;
  guides[slug] = {
    ...guide,
    missingInput: await captureMissingInput(tool),
    options: guide.options.map((option) => ({
      ...option,
      label: labels.labelOf(option),
      help: labels.helpOf(option),
    })),
  };
  if (guide.limits) notices[slug] = guide.limits;
  expected[slug] = [];
  for (const options of guide.samples) {
    try {
      expected[slug].push(await examples.exampleOutput(await run({ text: "", files: [], options })));
    } catch (error) {
      throw new Error(`Example failed for ${slug} (#${expected[slug].length + 1})`, { cause: error });
    }
  }
}

for (const [name, value] of Object.entries({ guides, "expected-outputs": expected, notices })) {
  writeFileSync(new URL(`../src/tools/docs/jwt/${name}.json`, import.meta.url), JSON.stringify(value, null, 2) + "\n");
}
console.log(`Captured ${Object.keys(expected).length * 2} JWT example outputs for ${Object.keys(expected).length} tools.`);
