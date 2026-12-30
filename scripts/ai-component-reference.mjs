// Writes .ai/references/components.md from the header comments of components/custom and components/shared.
// Usage: node scripts/ai-component-reference.mjs
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(repo, "learning-mode/frontend/src/components");

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return e.name === "__tests__" ? [] : walk(join(dir, e.name));
    return /\.tsx?$/.test(e.name) && !/\.test\.|^index\.ts$/.test(e.name) ? [join(dir, e.name)] : [];
  });

// docs/DEVELOPMENT.md component table rows: need in the first cell, component names in the second.
const kit = new Map();
const kitFile = join(repo, "docs/DEVELOPMENT.md");
for (const line of (existsSync(kitFile) ? readFileSync(kitFile, "utf8") : "").split(/\r?\n/)) {
  const cells = line.split(/(?<!\\)\|/).map((c) => c.trim());
  if (cells.length < 4) continue;
  for (const [, name] of cells[2].matchAll(/`([A-Za-z]+)\*?`/g)) if (!kit.has(name)) kit.set(name, cells[1]);
}

const generic = /^(app )?[\w ]+ (component|field)s? \([\w/ ]+( area)?\)\.?$|^components?\/|^utils\/|^Barrel/i;

// First useful comment that heads the file or sits on an exported symbol (helper and prop comments are ignored).
function headerComment(text) {
  const found = text.matchAll(/^(?:\/\*\*?([\s\S]*?)\*\/|((?:\/\/.*\r?\n)+))/gm);
  for (const m of found) {
    const after = text.slice(m.index + m[0].length);
    if (m.index > 0 && !/^(\r?\n)?export /.test(after) && !/^\r?\n\r?\n?import /.test(after)) continue;
    const body = (m[1] ?? m[2])
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*(\/\/|\*)\s?/, "").trim())
      .filter(Boolean)
      .join(" ");
    if (body && !generic.test(body) && !/^eslint|^@ts-/.test(body)) return body;
  }
  return "";
}

const shorten = (s) => {
  const first = s.match(/^.{20,}?[.!?](?=\s|$)/)?.[0] ?? s;
  return first.length > 200 ? `${first.slice(0, 197).trimEnd()}...` : first;
};

const rows = { custom: [], shared: [] };
for (const file of walk(join(src, "custom")).concat(walk(join(src, "shared"))).sort()) {
  const text = readFileSync(file, "utf8");
  const rel = relative(src, file).replaceAll("\\", "/");
  const names = [...text.matchAll(/^export (?:default )?(?:async )?(?:function|const|class) (\w+)/gm)].map((m) => m[1]);
  for (const [, list] of text.matchAll(/^export \{([^}]+)\}/gm))
    names.push(...list.split(",").map((n) => n.trim().split(/\s+as\s+/).pop()).filter(Boolean));
  let purpose = shorten(headerComment(text));
  if (!purpose) {
    const hit = names.find((n) => kit.has(n));
    purpose = hit ? `${kit.get(hit)} (from docs/DEVELOPMENT.md)` : "No descriptive header comment.";
  }
  rows[rel.split("/")[0]].push(`| \`${rel}\` | ${names.map((n) => `\`${n}\``).join(", ") || "-"} | ${purpose.replace(/\|/g, "\\|")} |`);
}

const table = (list) => ["| File (under src/components) | Exports | Purpose |", "|---|---|---|", ...list].join("\n");
const out = [
  "# Shared component reference (generated; do not edit)",
  "",
  "Regenerate: `node scripts/ai-component-reference.mjs`. Component table by need: `docs/DEVELOPMENT.md`.",
  "Workspace parts (panels, viewers, shell) are not listed here: see `src/workspace/`.",
  "",
  `## components/custom (${rows.custom.length} files)`,
  "",
  table(rows.custom),
  "",
  `## components/shared (${rows.shared.length} files)`,
  "",
  table(rows.shared),
  "",
].join("\n");
writeFileSync(join(repo, ".ai/references/components.md"), out);
console.log(`.ai/references/components.md: ${rows.custom.length} custom, ${rows.shared.length} shared`);
