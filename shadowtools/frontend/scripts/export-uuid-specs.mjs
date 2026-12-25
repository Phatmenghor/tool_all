/* Generates the portable Flyway migration V65__uuid_id_generators.sql from docs/uuid-tools-manifest.json and UUID_TOOLS specs. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { loadUuidTsBundle } from "./load-uuid-ts.mjs";

const { uuid, groups, fields, docs, samples } = await loadUuidTsBundle({
  uuid: "@/tools/client/uuid/index.ts",
  groups: "@/tools/client/uuid/groups.ts",
  fields: "@/tools/client/uuid/core/fields.ts",
  docs: "@/tools/docs/uuid/index.ts",
  samples: "@/tools/docs/uuid/samples.ts",
});

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");
const manifest = JSON.parse(read("../../../docs/uuid-tools-manifest.json"));
const client = new Set(JSON.parse(read("../src/tools/client-manifest.json")));
const { UUID_TOOLS } = uuid;
const { UUID_GROUPS, dbGroupSlug } = groups;

const GROUP_CODES = {
  "uuid-generators": "cat_uuid_gen",
  "uuid-validation-and-analysis": "cat_uuid_val",
  "uuid-conversion": "cat_uuid_conv",
  "distributed-id-generators": "cat_uuid_dist",
  "distributed-id-validation-and-analysis": "cat_uuid_dist_val",
  "random-id-generators": "cat_uuid_rand",
  "sequential-and-business-id-generators": "cat_uuid_biz",
  "database-id-tools": "cat_uuid_db",
  "barcode-and-standard-identifiers": "cat_uuid_bar",
  "bulk-generation-and-processing": "cat_uuid_bulk",
  "programming-and-integration": "cat_uuid_code",
  "learning-and-references": "cat_uuid_ref",
};

const plainQuote = (v) => "'" + String(v).replaceAll("'", "''") + "'";
/** Quotes a SQL literal; any Flyway `${` opener is split so Flyway never tries to interpolate it. */
const quote = (v) => String(v).split("${").map(plainQuote).join(" || '$' || '{' || ");
const uid = (v) => {
  const h = createHash("sha256").update(`shadowtools:uuid:${v}`).digest("hex");
  return quote(`${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`);
};
const label = (name) => name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());

function definitionJson(tool, isFile) {
  const options = tool.options.map((opt) => {
    const d = fields.describeOption(opt) ?? ["", ""];
    const lbl = label(opt.name);
    const { desc: _d, ...rest } = opt;
    return {
      ...rest,
      label: lbl,
      labelKh: lbl,
      description: d[0],
      descriptionKh: d[1],
      ...(opt.options
        ? { options: opt.options.map((o) => ({ value: o.value, label: o.label ?? o.value, labelKh: o.label ?? o.value })) }
        : {}),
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
  return JSON.stringify({ files: null, options, output: isFile ? "file" : "text", workspace: { examples } });
}

const subEnDesc =
  "Generate, validate, convert, analyze and integrate UUID v1-v8, ULID, Nano ID, Snowflake, KSUID, TypeID, business, database and barcode IDs in your browser.";
const subKhDesc =
  "បង្កើត ផ្ទៀងផ្ទាត់ បម្លែង វិភាគ និងរួមបញ្ចូល UUID v1-v8, ULID, Nano ID, Snowflake, KSUID, TypeID លេខអាជីវកម្ម មូលដ្ឋានទិន្នន័យ និងបាកូដ ក្នុងកម្មវិធីរុករក។";

const sql = [
  "-- V65: UUID & ID Generators under Developer Tools (new `uuid-id-generators` subcategory, 12 groups, 280 tools).",
  "-- Group slugs are prefixed with `uuid-` where needed because tool_categories.slug is globally unique.",
  "-- Existing `uuid-generator` moves into `uuid-id-generators` via V67; `sql-uuid-generator` and `password-generator` are linked here.",
];

const totalPlanned = manifest.tools.length + (manifest.reusedExisting?.length ?? 0);
sql.push(`INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT ${uid("uuid-id-generators")}, 0, CURRENT_TIMESTAMP, 'cat_uuid', 'UUID & ID Generators', 'uuid-id-generators', 'Fingerprint', ${quote(subEnDesc)}, 88, 'ACTIVE', ${totalPlanned}, 1, FALSE, 'UUID & ID Generators', ${quote(subEnDesc)}, ${quote(subEnDesc)}, p.id
FROM tool_categories p WHERE p.slug = 'developer-tools' AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = 'uuid-id-generators');`);

for (const [locale, name, desc] of [
  ["en", "UUID & ID Generators", subEnDesc],
  ["kh", "ឧបករណ៍បង្កើត UUID និងលេខសម្គាល់", subKhDesc],
]) {
  sql.push(`INSERT INTO category_translations (id, version, created_at, category_id, locale, name, description, seo_title, seo_description, intro_content, needs_review)
SELECT ${uid(`uuid-id-generators:${locale}`)}, 0, CURRENT_TIMESTAMP, c.id, ${quote(locale)}, ${quote(name)}, ${quote(desc)}, ${quote(name)}, ${quote(desc)}, ${quote(desc)}, FALSE
FROM tool_categories c WHERE c.slug = 'uuid-id-generators' AND NOT EXISTS (SELECT 1 FROM category_translations t WHERE t.category_id = c.id AND t.locale = ${quote(locale)});`);
}

for (const [i, g] of UUID_GROUPS.entries()) {
  const code = GROUP_CODES[g.slug];
  assert.ok(code && code.length <= 40, `Bad group code for ${g.slug}`);
  const dbSlug = dbGroupSlug(g.slug);
  const s = quote(dbSlug);
  sql.push(`INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT ${uid(dbSlug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(g.name)}, ${s}, 'Fingerprint', ${quote(g.descEn)}, ${i + 1}, 'ACTIVE', ${g.tools.length}, 2, FALSE, ${quote(g.name)}, ${quote(g.descEn)}, ${quote(g.descEn)}, p.id
FROM tool_categories p WHERE p.slug = 'uuid-id-generators' AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = ${s});`);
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
for (const item of manifest.tools) {
  const slug = item.slug;
  const tool = UUID_TOOLS[slug];
  assert.ok(tool, `Missing engine for ${slug}`);
  const doc = docs.UUID_DOCS.find((d) => d.slug === slug);
  assert.ok(doc, `Missing doc for ${slug}`);
  const dbSlug = dbGroupSlug(item.groupSlug);
  const sampleOut = await samples.runSample(tool, tool.samples[0]);
  const isFile = sampleOut.startsWith('{\n  "filename":');
  const defExpr = quote(definitionJson(tool, isFile));
  const enDesc = tool.overview[0].slice(0, 240);
  const khDesc = tool.overview[1].slice(0, 240);
  const status = client.has(slug) ? "READY" : "ENGINE_UNAVAILABLE";
  const code = `uuid_${String(++created).padStart(3, "0")}`;

  sql.push(`INSERT INTO tool_definitions (id, version, created_at, code, name, slug, short_description, strategy, engine, status, active, sort_order, version_label, seo_title, seo_description, keywords, definition_json, enabled, published, archived, new_flag, popular_flag, featured, icon, engine_code, category_id, subcategory_id, group_id)
SELECT ${uid(slug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(item.name)}, ${quote(slug)}, ${quote(enDesc)}, 'CLIENT_SIDE', NULL, ${quote(status)}, TRUE, ${item.order}, '1.0.0', ${quote(item.name)}, ${quote(enDesc)}, 'uuid,id,generator', ${defExpr}, TRUE, TRUE, FALSE, TRUE, FALSE, FALSE, 'Fingerprint', ${quote(slug)}, d.id, s.id, g.id
FROM tool_categories d, tool_categories s, tool_categories g
WHERE d.slug = 'developer-tools' AND s.slug = 'uuid-id-generators' AND s.parent_id = d.id AND g.slug = ${quote(dbSlug)} AND g.parent_id = s.id
AND NOT EXISTS (SELECT 1 FROM tool_definitions t WHERE t.slug = ${quote(slug)});`);

  for (const [locale, name, desc] of [
    ["en", item.name, enDesc],
    ["kh", tool.nameKh, khDesc],
  ]) {
    sql.push(`INSERT INTO tool_translations (id, version, created_at, tool_id, locale, name, short_description, seo_title, seo_description, needs_review)
SELECT ${uid(`${slug}:${locale}`)}, 0, CURRENT_TIMESTAMP, t.id, ${quote(locale)}, ${quote(name)}, ${quote(desc)}, ${quote(name)}, ${quote(desc)}, FALSE
FROM tool_definitions t WHERE t.slug = ${quote(slug)}
AND NOT EXISTS (SELECT 1 FROM tool_translations x WHERE x.tool_id = t.id AND x.locale = ${quote(locale)});`);
  }
}

// Link reused existing tools from other subcategories into the matching UUID & ID groups (never duplicated).
const REUSED_LINKS = [
  ["sql-uuid-generator", dbGroupSlug("database-id-tools"), 281],
  ["password-generator", dbGroupSlug("random-id-generators"), 282],
];
for (const [slug, groupSlug, order] of REUSED_LINKS) {
  sql.push(`INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT ${uid(`link:${slug}:${groupSlug}`)}, 0, CURRENT_TIMESTAMP, t.id, g.id, ${order}
FROM tool_definitions t, tool_categories g
WHERE t.slug = ${quote(slug)} AND g.slug = ${quote(groupSlug)}
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);`);
}

writeFileSync(
  new URL("../../backend/src/main/resources/db/migration/V65__uuid_id_generators.sql", import.meta.url),
  sql.join("\n\n") + "\n",
  "utf8",
);
console.log(
  `Generated V65__uuid_id_generators.sql: ${created} new tools, ${REUSED_LINKS.length} linked existing tools, ${UUID_GROUPS.length} groups.`,
);
