/* Generates docs/data-generators-tools-manifest.json and the Flyway migration V70__data_generators.sql from the typed Data Generators specs. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { loadUuidTsBundle } from "./load-uuid-ts.mjs";

const { dg, groups, opt, samples } = await loadUuidTsBundle({
  dg: "@/tools/client/datagen/index.ts",
  groups: "@/tools/client/datagen/groups.ts",
  opt: "@/tools/client/datagen/core/option-docs.ts",
  samples: "@/tools/docs/datagen/samples.ts",
});
const { DG_TOOLS } = dg;
const { DG_GROUPS, REUSED_EXISTING, EXTRA_LINKS, dbGroupSlug } = groups;

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");
const client = new Set(JSON.parse(read("../src/tools/client-manifest.json")));
const reusedSet = new Set(REUSED_EXISTING);
const LEGACY = [
  "fake-profile-generator",
  "mac-address-generator",
  "random-number-generator",
  "random-string-generator",
  "random-word-generator",
  "username-generator",
];

// ---- manifest
const tools = [];
for (const g of DG_GROUPS) {
  for (const [slug, name] of g.tools) {
    if (reusedSet.has(slug)) continue;
    if (tools.some((t) => t.slug === slug)) continue;
    tools.push({
      order: tools.length + 1,
      group: g.name,
      groupSlug: g.slug,
      name,
      slug,
    });
  }
}
const links = DG_GROUPS.flatMap((g) =>
  g.tools.filter(([s]) => reusedSet.has(s) || LEGACY.includes(s)).map(([slug]) => ({ slug, groupSlug: g.slug })),
).concat(EXTRA_LINKS.map(([slug, groupSlug]) => ({ slug, groupSlug })));
const manifest = {
  category: "developer-tools",
  subcategory: "data-generators",
  title: "Data Generators",
  reusedExisting: [...REUSED_EXISTING], // LEGACY slugs live only in old frontend code: V70 creates their database rows
  links,
  tools,
};
assert.equal(tools.length, 588, "tools with an engine");
writeFileSync(
  new URL("../../../docs/data-generators-tools-manifest.json", import.meta.url),
  JSON.stringify(manifest, null, 2) + "\n",
  "utf8",
);

// ---- migration
const GROUP_CODES = Object.fromEntries(DG_GROUPS.map((g, i) => [g.slug, `cat_dg_${String(i + 1).padStart(2, "0")}`]));
const plainQuote = (v) => "'" + String(v).replaceAll("'", "''") + "'";
const quote = (v) => String(v).split("${").map(plainQuote).join(" || '$' || '{' || ");
const uid = (v) => {
  const h = createHash("sha256").update(`shadowtools:datagen:${v}`).digest("hex");
  return quote(`${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`);
};

function definitionJson(tool) {
  const options = tool.options.map((o) => {
    const d = opt.describeOption(o);
    const { desc: _d, ...rest } = o;
    return {
      ...rest,
      label: opt.label(o.name),
      labelKh: opt.labelKh(o.name),
      description: d[0],
      descriptionKh: d[1],
      ...(o.options ? { options: o.options.map((x) => ({ value: x.value, label: x.label ?? x.value, labelKh: x.label ?? x.value })) } : {}),
    };
  });
  const examples = tool.samples.map((s, i) => {
    const { text, options: opts } = samples.splitSample(s);
    return {
      label: i === 0 ? "Basic example" : "Advanced example",
      labelKh: i === 0 ? "ឧទាហរណ៍មូលដ្ឋាន" : "ឧទាហរណ៍កម្រិតខ្ពស់",
      text,
      options: opts,
    };
  });
  return JSON.stringify({ files: null, options, output: tool.file ? "file" : "text", workspace: { examples } });
}

const subEnDesc =
  "Generate synthetic random, personal, contact, text, date, structured, database, business, banking, health, geographic, network, log, statistical, media and test data in your browser, with seeds, Khmer datasets and many export formats.";
const subKhDesc =
  "បង្កើតទិន្នន័យសំយោគចៃដន្យ ផ្ទាល់ខ្លួន ទំនាក់ទំនង អត្ថបទ កាលបរិច្ឆេទ រចនាសម្ព័ន្ធ មូលដ្ឋានទិន្នន័យ អាជីវកម្ម ធនាគារ សុខភាព ភូមិសាស្ត្រ បណ្តាញ កំណត់ហេតុ ស្ថិតិ មេឌៀ និងទិន្នន័យសាកល្បង ក្នុងកម្មវិធីរុករក ជាមួយគ្រាប់ពូជ សំណុំទិន្នន័យខ្មែរ និងទម្រង់នាំចេញច្រើន។";
const ICON = "Database";

const sql = [
  "-- V70: Data Generators under Developer Tools (new `data-generators` subcategory, 23 groups, 588 new tools, 8 reused tools linked).",
  "-- Group slugs are prefixed with `dg-` because tool_categories.slug is globally unique. Everything is synthetic test data generated in the browser.",
  "-- Six legacy Random & Generator tools (same slugs) keep their place and are re-implemented by the new engines; they are linked into the matching groups.",
];

sql.push(`INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT ${uid("data-generators")}, 0, CURRENT_TIMESTAMP, 'cat_datagen', 'Data Generators', 'data-generators', ${quote(ICON)}, ${quote(subEnDesc)}, 89, 'ACTIVE', ${tools.length + REUSED_EXISTING.length}, 1, FALSE, 'Data Generators', ${quote(subEnDesc)}, ${quote(subEnDesc)}, p.id
FROM tool_categories p WHERE p.slug = 'developer-tools' AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = 'data-generators');`);
for (const [locale, name, desc] of [
  ["en", "Data Generators", subEnDesc],
  ["kh", "ឧបករណ៍បង្កើតទិន្នន័យ", subKhDesc],
]) {
  sql.push(`INSERT INTO category_translations (id, version, created_at, category_id, locale, name, description, seo_title, seo_description, intro_content, needs_review)
SELECT ${uid(`data-generators:${locale}`)}, 0, CURRENT_TIMESTAMP, c.id, ${quote(locale)}, ${quote(name)}, ${quote(desc)}, ${quote(name)}, ${quote(desc)}, ${quote(desc)}, FALSE
FROM tool_categories c WHERE c.slug = 'data-generators' AND NOT EXISTS (SELECT 1 FROM category_translations t WHERE t.category_id = c.id AND t.locale = ${quote(locale)});`);
}

for (const [i, g] of DG_GROUPS.entries()) {
  const code = GROUP_CODES[g.slug];
  const dbSlug = dbGroupSlug(g.slug);
  const s = quote(dbSlug);
  sql.push(`INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT ${uid(dbSlug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(g.name)}, ${s}, ${quote(ICON)}, ${quote(g.descEn)}, ${i + 1}, 'ACTIVE', ${g.tools.length}, 2, FALSE, ${quote(g.name)}, ${quote(g.descEn)}, ${quote(g.descEn)}, p.id
FROM tool_categories p WHERE p.slug = 'data-generators' AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = ${s});`);
  for (const [locale, name, desc] of [
    ["en", g.name, g.descEn],
    ["kh", g.nameKh, g.descKh],
  ]) {
    sql.push(`INSERT INTO category_translations (id, version, created_at, category_id, locale, name, description, seo_title, seo_description, intro_content, needs_review)
SELECT ${uid(`${dbSlug}:${locale}`)}, 0, CURRENT_TIMESTAMP, c.id, ${quote(locale)}, ${quote(name)}, ${quote(desc)}, ${quote(name)}, ${quote(desc)}, ${quote(desc)}, FALSE
FROM tool_categories c WHERE c.slug = ${s} AND NOT EXISTS (SELECT 1 FROM category_translations t WHERE t.category_id = c.id AND t.locale = ${quote(locale)});`);
  }
}

let created = 0;
for (const item of tools) {
  const slug = item.slug;
  const tool = DG_TOOLS[slug];
  assert.ok(tool, `Missing engine for ${slug}`);
  const dbSlug = dbGroupSlug(item.groupSlug);
  const defExpr = quote(definitionJson(tool));
  const enDesc = tool.overview[0].slice(0, 240);
  const khDesc = tool.overview[1].slice(0, 240);
  const status = client.has(slug) ? "READY" : "ENGINE_UNAVAILABLE";
  const code = `dg_${String(++created).padStart(3, "0")}`;
  const place = `d.slug = 'developer-tools' AND s.slug = 'data-generators' AND s.parent_id = d.id AND g.slug = ${quote(dbSlug)} AND g.parent_id = s.id`;

  if (LEGACY.includes(slug)) {
    // A legacy tool with this slug already exists: its implementation is replaced in place (it keeps its old home) and it is linked into the matching group below.
    sql.push(`UPDATE tool_definitions SET strategy = 'CLIENT_SIDE', engine = NULL, status = ${quote(status)}, engine_code = ${quote(slug)}, active = TRUE, enabled = TRUE, published = TRUE, archived = FALSE, name = ${quote(item.name)}, short_description = ${quote(enDesc)}, definition_json = ${defExpr}, sort_order = ${item.order},
  icon = ${quote(ICON)}
WHERE slug = ${quote(slug)};`);
  }
  sql.push(`INSERT INTO tool_definitions (id, version, created_at, code, name, slug, short_description, strategy, engine, status, active, sort_order, version_label, seo_title, seo_description, keywords, definition_json, enabled, published, archived, new_flag, popular_flag, featured, icon, engine_code, category_id, subcategory_id, group_id)
SELECT ${uid(slug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(item.name)}, ${quote(slug)}, ${quote(enDesc)}, 'CLIENT_SIDE', NULL, ${quote(status)}, TRUE, ${item.order}, '1.0.0', ${quote(item.name)}, ${quote(enDesc)}, 'data,generator,fake,mock,test,synthetic', ${defExpr}, TRUE, TRUE, FALSE, TRUE, FALSE, FALSE, ${quote(ICON)}, ${quote(slug)}, d.id, s.id, g.id
FROM tool_categories d, tool_categories s, tool_categories g
WHERE ${place}
AND NOT EXISTS (SELECT 1 FROM tool_definitions t WHERE t.slug = ${quote(slug)});`);
  for (const [locale, name, desc] of [
    ["en", item.name, enDesc],
    ["kh", tool.nameKh, khDesc],
  ]) {
    if (LEGACY.includes(slug)) {
      sql.push(`UPDATE tool_translations SET name = ${quote(name)}, short_description = ${quote(desc)}, seo_title = ${quote(name)}, seo_description = ${quote(desc)}, needs_review = FALSE
WHERE locale = ${quote(locale)} AND tool_id IN (SELECT id FROM tool_definitions WHERE slug = ${quote(slug)});`);
    }
    sql.push(`INSERT INTO tool_translations (id, version, created_at, tool_id, locale, name, short_description, seo_title, seo_description, needs_review)
SELECT ${uid(`${slug}:${locale}`)}, 0, CURRENT_TIMESTAMP, t.id, ${quote(locale)}, ${quote(name)}, ${quote(desc)}, ${quote(name)}, ${quote(desc)}, FALSE
FROM tool_definitions t WHERE t.slug = ${quote(slug)}
AND NOT EXISTS (SELECT 1 FROM tool_translations x WHERE x.tool_id = t.id AND x.locale = ${quote(locale)});`);
  }
}

// Link reused existing tools (and the tool that appears in two groups) into every group that lists them, never duplicating the tool.
let order = tools.length;
for (const { slug, groupSlug } of links) {
  const dbSlug = dbGroupSlug(groupSlug);
  sql.push(`INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT ${uid(`link:${slug}:${dbSlug}`)}, 0, CURRENT_TIMESTAMP, t.id, g.id, ${++order}
FROM tool_definitions t, tool_categories g
WHERE t.slug = ${quote(slug)} AND g.slug = ${quote(dbSlug)} AND (t.group_id IS NULL OR t.group_id <> g.id)
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);`);
}

writeFileSync(
  new URL("../../backend/src/main/resources/db/migration/V70__data_generators.sql", import.meta.url),
  sql.join("\n\n") + "\n",
  "utf8",
);
console.log(
  `Generated V70__data_generators.sql: ${created} tools (${LEGACY.length} replace legacy rows), ${links.length} links, ${DG_GROUPS.length} groups; manifest written.`,
);
