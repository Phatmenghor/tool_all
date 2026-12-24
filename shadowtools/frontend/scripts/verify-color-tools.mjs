/* Standalone Node verification script for Color Tools manifest, client-manifest parity and V68 SQL integrity. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");
const manifest = JSON.parse(read("../../../docs/color-tools-manifest.json"));
const feClient = new Set(JSON.parse(read("../src/tools/client-manifest.json")));
const beClient = new Set(JSON.parse(read("../../backend/src/main/resources/category/client-manifest.json")));
const sql = read("../../backend/src/main/resources/db/migration/V68__color_tools.sql");
const expectedDocs = JSON.parse(read("../src/tools/docs/color/expected-outputs.json"));

const allSlugs = [
  ...manifest.tools.map((t) => t.slug),
  ...(manifest.legacyMoved ?? []).map((t) => t.slug),
];

assert.equal(manifest.tools.length, 386, "Expected 386 manifest tools");
assert.equal((manifest.legacyMoved ?? []).length, 3, "Expected 3 legacyMoved tools");
assert.equal(allSlugs.length, 389, "Expected 389 total color tools");

let feOk = 0;
let beOk = 0;
let sqlOk = 0;
let docsOk = 0;

for (const slug of allSlugs) {
  assert.ok(feClient.has(slug), `Missing in frontend client-manifest.json: ${slug}`);
  feOk++;
  assert.ok(beClient.has(slug), `Missing in backend client-manifest.json: ${slug}`);
  beOk++;
  assert.ok(sql.includes(`'${slug}'`), `Missing in V68__color_tools.sql: ${slug}`);
  sqlOk++;
  assert.ok(Array.isArray(expectedDocs[slug]) && expectedDocs[slug].length === 2, `Missing doc outputs for: ${slug}`);
  docsOk++;
}

assert.ok(sql.includes("'color-learning-and-references'"), "Expected prefixed group slug color-learning-and-references in V68");
assert.ok(sql.includes("'images-design/color-tools'"), "Expected redirect for images-design/color-tools in V68");

console.log(`Color Tools static verification passed: manifest=389 feClient=${feOk} beClient=${beOk} v68Sql=${sqlOk} docOutputs=${docsOk}`);
