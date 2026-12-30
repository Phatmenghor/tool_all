#!/usr/bin/env node
/* Register (or refresh) one category-level browser migration in a single, repeatable step:
 *   node scripts/register-client-category.mjs <category> <folder> <ENGINES_EXPORT> [--keep slug1,slug2]
 *
 * - adds/refreshes the category's slug list in src/tools/client/slugs.ts (every category slug minus --keep)
 * - adds the lazy loader `import("./<folder>").then((m) => m.<ENGINES_EXPORT>)` to src/tools/client/index.ts
 * - sets "strategy": "CLIENT_SIDE" for those slugs in shadowtools-backend/.../category/<category>.json (slugs passed to --keep are left untouched)
 * Then run scripts/generate-client-manifest.mjs and, if you need new golden files, the former Python worker's export_client_golden.py (git tag `worker-final`). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [category, folder, exportName, ...rest] = process.argv.slice(2);
if (!category || !folder || !exportName) {
  console.error("usage: register-client-category.mjs <category> <folder> <ENGINES_EXPORT> [--keep a,b]");
  process.exit(1);
}
const keepIdx = rest.indexOf("--keep");
const keep = new Set(keepIdx >= 0 ? rest[keepIdx + 1].split(",").filter(Boolean) : []);

const categoryPath = path.resolve(root, `../backend/seed-history/category/${category}.json`);
const categorySrc = fs.readFileSync(categoryPath, "utf8");
const tools = JSON.parse(categorySrc);
const slugs = tools.map((t) => t.slug).filter((s) => !keep.has(s));

const CRLF = String.fromCharCode(13, 10);
const LF = String.fromCharCode(10);
/** Read a file with LF line endings, remembering its original ending for the write-back. */
function read(p) {
  const raw = fs.readFileSync(p, "utf8");
  return { text: raw.split(CRLF).join(LF), eol: raw.includes(CRLF) ? CRLF : LF };
}
const write = (p, text, eol) => fs.writeFileSync(p, text.split(LF).join(eol));

// 1. slugs.ts
const slugsPath = path.join(root, "src/tools/client/slugs.ts");
const slugFile = read(slugsPath);
let slugSrc = slugFile.text;
const block = `  "${category}": [\n${slugs.map((s) => `    "${s}",`).join("\n")}\n  ],\n`;
const existing = new RegExp(`  "${category}": \\[[\\s\\S]*?\\n  \\],\\n`);
slugSrc = existing.test(slugSrc)
  ? slugSrc.replace(existing, block)
  : slugSrc.replace(/\n\} as const satisfies/, `\n${block}} as const satisfies`);
write(slugsPath, slugSrc, slugFile.eol);

// 2. index.ts loader
const indexPath = path.join(root, "src/tools/client/index.ts");
const indexFile = read(indexPath);
let indexSrc = indexFile.text;
const loader = `  "${category}": () => import("./${folder}").then((m) => m.${exportName}),\n`;
if (!indexSrc.includes(`  "${category}": () =>`)) {
  indexSrc = indexSrc.replace(/(const CATEGORY_ENGINES[^{]*\{\n(?:.*\n)*?)(\};)/, `$1${loader}$2`);
}
write(indexPath, indexSrc, indexFile.eol);

// 3. category strategy (textual edit keeps the file's formatting)
let catSrc = categorySrc;
for (const t of tools) {
  if (keep.has(t.slug)) continue;
  const want = "CLIENT_SIDE";
  const re = new RegExp(`("slug": "${t.slug}"[\\s\\S]*?"strategy": )"[A-Z_]+"`);
  catSrc = catSrc.replace(re, `$1"${want}"`);
}
fs.writeFileSync(categoryPath, catSrc);
const check = JSON.parse(catSrc).filter((t) => t.strategy === "CLIENT_SIDE").length;
console.log(`${category}: ${slugs.length} CLIENT_SIDE (category now ${check}), ${keep.size} kept as they were`);
