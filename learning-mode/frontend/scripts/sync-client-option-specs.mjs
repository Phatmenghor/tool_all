// Copies the option specs of every category tool (slug + definition.options) from the backend category into
// src/tools/client/specs/, so browser engines never import files outside the Next.js project (a frontend-only
// build has no backend folder). Run after editing a backend category JSON:  node scripts/sync-client-option-specs.mjs
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const categoryDir = join(root, "..", "backend", "seed-history", "category");
const outDir = join(root, "src", "tools", "client", "specs");
const check = process.argv.includes("--check");

export function specsOf(file) {
  const tools = JSON.parse(readFileSync(join(categoryDir, file), "utf8"));
  return tools.map((t) => ({ slug: t.slug, definition: { options: t.definition?.options ?? [] } }));
}

const stale = [];
for (const file of readdirSync(outDir).filter((f) => f.endsWith(".json"))) {
  const want = JSON.stringify(specsOf(file), null, 1) + "\n";
  const path = join(outDir, file);
  if (check) {
    if (readFileSync(path, "utf8").replace(/\r\n/g, "\n") !== want) stale.push(file);
  } else writeFileSync(path, want);
}
if (check && stale.length) {
  console.error(
    `Option specs are out of date with the backend category: ${stale.join(", ")}. Run node scripts/sync-client-option-specs.mjs`,
  );
  process.exit(1);
}
console.log(check ? "client option specs are in sync" : "client option specs written");
