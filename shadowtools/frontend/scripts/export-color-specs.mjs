/* Generates the portable Flyway migration V68__color_tools.sql from docs/color-tools-manifest.json and COLOR_TOOLS specs. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const frontendRoot = fileURLToPath(new URL("..", import.meta.url));
const srcDir = join(frontendRoot, "src");
const cacheDir = join(frontendRoot, "node_modules", ".cache", "color-scripts");
const require = createRequire(join(frontendRoot, "package.json"));

async function loadColorBundle(entries) {
  const { rolldown } = await import(pathToFileURL(require.resolve("rolldown")).href);
  mkdirSync(cacheDir, { recursive: true });
  const stamp = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const entry = join(cacheDir, `entry-${stamp}.ts`);
  const out = join(cacheDir, `bundle-${stamp}.cjs`);
  writeFileSync(
    entry,
    Object.entries(entries)
      .map(([name, rel]) => `export * as ${name} from ${JSON.stringify(rel)};`)
      .join("\n") + "\n",
  );
  try {
    const bundle = await rolldown({
      input: entry,
      platform: "node",
      resolve: { alias: { "@": srcDir } },
      external: (id) => !id.startsWith(".") && !id.startsWith("/") && !id.startsWith("@/") && !/^[a-zA-Z]:[\\/]/.test(id),
    });
    await bundle.write({ file: out, format: "cjs", codeSplitting: false });
    await bundle.close();
    return require(out);
  } finally {
    rmSync(entry, { force: true });
    rmSync(out, { force: true });
  }
}

const { color, groups, fields, meta } = await loadColorBundle({
  color: "@/tools/client/color/index.ts",
  groups: "@/tools/client/color/groups.ts",
  fields: "@/tools/docs/color/fields.ts",
  meta: "@/tools/docs/color/meta.ts",
});

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");
const manifest = JSON.parse(read("../../../docs/color-tools-manifest.json"));
const client = new Set(JSON.parse(read("../src/tools/client-manifest.json")));
const { COLOR_TOOLS } = color;
const { COLOR_GROUPS, dbGroupSlug } = groups;

const plainQuote = (v) => "'" + String(v).replaceAll("'", "''") + "'";
const quote = (v) => String(v).split("${").map(plainQuote).join(" || '$' || '{' || ");
const uid = (v) => {
  const h = createHash("sha256").update(`shadowtools:color:${v}`).digest("hex");
  return quote(`${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`);
};
const label = (name) => name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());

function definitionJson(tool) {
  const options = tool.options.map((opt) => {
    const d = fields.describeColorOption(opt);
    const lbl = label(opt.name);
    return {
      ...opt,
      label: lbl,
      labelKh: lbl,
      description: d[0],
      descriptionKh: d[1],
      ...(opt.options
        ? { options: opt.options.map((o) => ({ value: o.value, label: o.label ?? o.value, labelKh: o.label ?? o.value })) }
        : {}),
    };
  });
  const examples = tool.examples.map((ex, i) => ({
    label: i === 0 ? "Basic example" : "Advanced example",
    labelKh: i === 0 ? "ឧទាហរណ៍មូលដ្ឋាន" : "ឧទាហរណ៍កម្រិតខ្ពស់",
    text: "",
    options: ex,
  }));
  return JSON.stringify({
    files: tool.files ? { label: tool.files.label, accept: tool.files.accept, min: tool.files.min, max: tool.files.max } : null,
    options,
    output: "report",
    workspace: { examples },
  });
}

const subEnDesc =
  "Pick, convert, harmonize, mix, analyze, check WCAG/APCA contrast, simulate colour vision deficiency, inspect image colours and export palettes in your browser.";
const subKhDesc =
  "ជ្រើសរើស បម្លែង ផ្គូផ្គង លាយ វិភាគ ពិនិត្យកម្រិតផ្ទុយ WCAG/APCA ក្លែងធ្វើភាពខ្វះការមើលឃើញពណ៌ ពិនិត្យពណ៌រូបភាព និងនាំចេញក្ដារលាយពណ៌ក្នុងកម្មវិធីរុករក។";

const sql = [
  "-- V68: Color Tools under Developer Tools (re-parents existing `color-tools` from `images-design`, adds 13 groups and 384 new tools; upgrades the 5 existing tools).",
  "-- Group slug `learning-and-references` is prefixed as `color-learning-and-references` because tool_categories.slug is globally unique.",
];

// 1. Re-parent existing `color-tools` subcategory under `developer-tools` (or create if absent) and update translations & redirects.
sql.push(`UPDATE tool_categories
SET parent_id = (SELECT p.id FROM tool_categories p WHERE p.slug = 'developer-tools'),
    level = 1,
    name = 'Color Tools',
    icon = 'Palette',
    description = ${quote(subEnDesc)},
    seo_title = 'Color Tools',
    seo_description = ${quote(subEnDesc)},
    intro_content = ${quote(subEnDesc)},
    planned_tools = 389,
    sort_order = 89
WHERE slug = 'color-tools';`);

sql.push(`INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT ${uid("color-tools")}, 0, CURRENT_TIMESTAMP, 'cat_color', 'Color Tools', 'color-tools', 'Palette', ${quote(subEnDesc)}, 89, 'ACTIVE', 389, 1, FALSE, 'Color Tools', ${quote(subEnDesc)}, ${quote(subEnDesc)}, p.id
FROM tool_categories p WHERE p.slug = 'developer-tools' AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = 'color-tools');`);

sql.push(`UPDATE category_translations
SET name = 'Color Tools', description = ${quote(subEnDesc)}, seo_title = 'Color Tools', seo_description = ${quote(subEnDesc)}, intro_content = ${quote(subEnDesc)}, needs_review = FALSE
WHERE locale = 'en' AND category_id = (SELECT id FROM tool_categories WHERE slug = 'color-tools');`);

sql.push(`UPDATE category_translations
SET name = 'ឧបករណ៍ពណ៌', description = ${quote(subKhDesc)}, seo_title = 'ឧបករណ៍ពណ៌', seo_description = ${quote(subKhDesc)}, intro_content = ${quote(subKhDesc)}, needs_review = FALSE
WHERE locale = 'kh' AND category_id = (SELECT id FROM tool_categories WHERE slug = 'color-tools');`);

sql.push(`UPDATE category_slug_redirects SET new_path = 'developer-tools/color-tools' WHERE old_slug = 'color-tools';`);
sql.push(`INSERT INTO category_slug_redirects (id, version, created_at, old_slug, new_path)
SELECT ${uid("redirect:images-design/color-tools")}, 0, CURRENT_TIMESTAMP, 'images-design/color-tools', 'developer-tools/color-tools'
WHERE NOT EXISTS (SELECT 1 FROM category_slug_redirects WHERE old_slug = 'images-design/color-tools');`);

// 2. Create the 13 level-2 groups under `color-tools` with EN + KH translations.
const countByGroup = {};
for (const t of manifest.tools) countByGroup[t.groupSlug] = (countByGroup[t.groupSlug] ?? 0) + 1;
for (const t of manifest.legacyMoved ?? []) countByGroup[t.groupSlug] = (countByGroup[t.groupSlug] ?? 0) + 1;

for (const [i, g] of COLOR_GROUPS.entries()) {
  const dbSlug = dbGroupSlug(g.slug);
  const s = quote(dbSlug);
  const cnt = countByGroup[g.slug] ?? 0;
  sql.push(`INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT ${uid(dbSlug)}, 0, CURRENT_TIMESTAMP, ${quote(g.code)}, ${quote(g.name)}, ${s}, 'Palette', ${quote(g.descEn)}, ${i + 1}, 'ACTIVE', ${cnt}, 2, FALSE, ${quote(g.name)}, ${quote(g.descEn)}, ${quote(g.descEn)}, p.id
FROM tool_categories p WHERE p.slug = 'color-tools' AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = ${s});`);
  for (const [locale, name, desc] of [
    ["en", g.name, g.descEn],
    ["kh", g.nameKh, g.descKh],
  ]) {
    sql.push(`INSERT INTO category_translations (id, version, created_at, category_id, locale, name, description, seo_title, seo_description, intro_content, needs_review)
SELECT ${uid(`${dbSlug}:${locale}`)}, 0, CURRENT_TIMESTAMP, c.id, ${quote(locale)}, ${quote(name)}, ${quote(desc)}, ${quote(name)}, ${quote(desc)}, ${quote(desc)}, FALSE
FROM tool_categories c WHERE c.slug = ${s} AND NOT EXISTS (SELECT 1 FROM category_translations t WHERE t.category_id = c.id AND t.locale = ${quote(locale)});`);
  }
}

// 3. Upgrade the 5 existing tools (2 in manifest with reuse='existing' + 3 in legacyMoved) and insert the 384 new tools.
const existingSet = new Set([
  "css-gradient-generator",
  "color-harmony-generator",
  "tints-and-shades-generator",
  "color-contrast-matrix-checker",
  "color-picker-inspector",
]);

const allSeedItems = [
  ...manifest.tools,
  ...(manifest.legacyMoved ?? []).map((t, idx) => ({ ...t, order: manifest.tools.length + idx + 1, reuse: "existing" })),
];

let created = 0;
let updated = 0;

for (const item of allSeedItems) {
  const slug = item.slug;
  const tool = COLOR_TOOLS[slug];
  assert.ok(tool, `Missing engine for ${slug}`);
  assert.ok(client.has(slug), `Missing client-manifest entry for ${slug}`);
  const copy = meta.buildToolCopy(slug, tool);
  const dbGroup = dbGroupSlug(item.groupSlug);
  const def = definitionJson(tool);

  const enDesc = copy.overview[0].slice(0, 240);
  const khDesc = copy.overview[1].slice(0, 240);

  if (existingSet.has(slug)) {
    sql.push(`UPDATE tool_definitions
SET category_id = (SELECT id FROM tool_categories WHERE slug = 'developer-tools'),
    subcategory_id = (SELECT id FROM tool_categories WHERE slug = 'color-tools'),
    group_id = (SELECT id FROM tool_categories WHERE slug = ${quote(dbGroup)}),
    name = ${quote(item.name)},
    short_description = ${quote(enDesc)},
    seo_title = ${quote(item.name)},
    seo_description = ${quote(enDesc)},
    sort_order = ${item.order},
    strategy = 'CLIENT_SIDE',
    status = 'READY',
    engine_code = ${quote(slug)},
    definition_json = ${quote(def)},
    enabled = TRUE,
    published = TRUE,
    active = TRUE
WHERE slug = ${quote(slug)};`);

    for (const [locale, name, shortDesc] of [
      ["en", item.name, enDesc],
      ["kh", copy.nameKh, khDesc],
    ]) {
      sql.push(`UPDATE tool_translations
SET name = ${quote(name)}, short_description = ${quote(shortDesc)}, seo_title = ${quote(name)}, seo_description = ${quote(shortDesc)}, needs_review = FALSE
WHERE locale = ${quote(locale)} AND tool_id = (SELECT id FROM tool_definitions WHERE slug = ${quote(slug)});`);
      sql.push(`INSERT INTO tool_translations (id, version, created_at, tool_id, locale, name, short_description, seo_title, seo_description, needs_review)
SELECT ${uid(`tool:${slug}:${locale}`)}, 0, CURRENT_TIMESTAMP, t.id, ${quote(locale)}, ${quote(name)}, ${quote(shortDesc)}, ${quote(name)}, ${quote(shortDesc)}, FALSE
FROM tool_definitions t WHERE t.slug = ${quote(slug)} AND NOT EXISTS (SELECT 1 FROM tool_translations x WHERE x.tool_id = t.id AND x.locale = ${quote(locale)});`);
    }
    updated++;
  } else {
    const code = `clr_${String(++created).padStart(3, "0")}`;
    sql.push(`INSERT INTO tool_definitions (id, version, created_at, code, name, slug, short_description, strategy, engine, status, active, sort_order, version_label, seo_title, seo_description, keywords, definition_json, enabled, published, archived, new_flag, popular_flag, featured, icon, engine_code, category_id, subcategory_id, group_id)
SELECT ${uid(`tool:${slug}`)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(item.name)}, ${quote(slug)}, ${quote(enDesc)}, 'CLIENT_SIDE', NULL, 'READY', TRUE, ${item.order}, '1.0.0', ${quote(item.name)}, ${quote(enDesc)}, 'color,palette,css,wcag', ${quote(def)}, TRUE, TRUE, FALSE, TRUE, FALSE, FALSE, 'Palette', ${quote(slug)}, d.id, s.id, g.id
FROM tool_categories d, tool_categories s, tool_categories g
WHERE d.slug = 'developer-tools' AND s.slug = 'color-tools' AND s.parent_id = d.id AND g.slug = ${quote(dbGroup)} AND g.parent_id = s.id
  AND NOT EXISTS (SELECT 1 FROM tool_definitions t WHERE t.slug = ${quote(slug)});`);

    for (const [locale, name, shortDesc] of [
      ["en", item.name, enDesc],
      ["kh", copy.nameKh, khDesc],
    ]) {
      sql.push(`INSERT INTO tool_translations (id, version, created_at, tool_id, locale, name, short_description, seo_title, seo_description, needs_review)
SELECT ${uid(`tool:${slug}:${locale}`)}, 0, CURRENT_TIMESTAMP, t.id, ${quote(locale)}, ${quote(name)}, ${quote(shortDesc)}, ${quote(name)}, ${quote(shortDesc)}, FALSE
FROM tool_definitions t WHERE t.slug = ${quote(slug)} AND NOT EXISTS (SELECT 1 FROM tool_translations x WHERE x.tool_id = t.id AND x.locale = ${quote(locale)});`);
    }
  }
}

const outPath = new URL("../../backend/src/main/resources/db/migration/V68__color_tools.sql", import.meta.url);
writeFileSync(outPath, sql.join("\n\n") + "\n", "utf8");
console.log(`Wrote V68__color_tools.sql: ${COLOR_GROUPS.length} groups, ${created} new tools, ${updated} upgraded existing tools.`);
