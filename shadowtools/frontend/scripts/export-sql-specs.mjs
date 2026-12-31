/* Generates the portable Flyway migration V61__sql_tools.sql from the SQL manifest, engine specs, and bilingual guides. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { loadSqlTsBundle } from "./load-sql-ts.mjs";

const { sqlMod, docsMod, fieldsMod, samplesMod } = await loadSqlTsBundle({
  sqlMod: "@/tools/client/sql/index.ts",
  docsMod: "@/tools/docs/sql/index.ts",
  fieldsMod: "@/tools/docs/sql/fields.ts",
  samplesMod: "@/tools/docs/sql/samples.ts",
});

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");
const manifest = JSON.parse(read("../../../docs/sql-tools-manifest.json"));
const client = new Set(JSON.parse(read("../src/tools/client-manifest.json")));
const { SQL_TOOLS } = sqlMod;
const { SQL_GUIDES } = docsMod;
const { sqlFieldDescription } = fieldsMod;
const { getSqlSamples } = samplesMod;

const GROUPS = {
  "formatting-and-editing": [
    "cat_sql_format_edit",
    "ការរៀបចំទម្រង់ និងការកែសម្រួល",
    "Format, minify, split, comment, and build SQL statements.",
    "រៀបចំទម្រង់ បង្រួម បំបែក បន្ថែមមតិយោបល់ និងបង្កើតពាក្យបញ្ជា SQL។",
  ],
  "validation-and-analysis": [
    "cat_sql_validate_analyze",
    "ការផ្ទៀងផ្ទាត់ និងការវិភាគ",
    "Validate SQL syntax, schemas, references, complexity, and dialect compatibility.",
    "ផ្ទៀងផ្ទាត់វាក្យសម្ពន្ធ SQL ស្កេម៉ា សេចក្ដីយោង ភាពស្មុគស្មាញ និងភាពឆបគ្នារវាង dialect។",
  ],
  "query-generators": [
    "cat_sql_query_gen",
    "ឧបករណ៍បង្កើតសំណួរ SQL",
    "Generate SELECT, DML, JOIN, CTE, window, pagination, and pivot queries.",
    "បង្កើតសំណួរ SELECT, DML, JOIN, CTE, window, pagination និង pivot។",
  ],
  "database-and-schema-generators": [
    "cat_sql_ddl_gen",
    "ឧបករណ៍បង្កើតមូលដ្ឋានទិន្នន័យ និងស្កេម៉ា",
    "Generate dialect-accurate DDL for tables, views, indexes, constraints, routines, and migrations.",
    "បង្កើត DDL ត្រឹមត្រូវតាម dialect សម្រាប់តារាង view សន្ទស្សន៍ constraint routine និង migration។",
  ],
  conversion: [
    "cat_sql_conversion",
    "ការបម្លែង",
    "Convert SQL to and from JSON, XML, YAML, CSV, Excel, DBML, Prisma, and typed code models.",
    "បម្លែង SQL ទៅមក JSON, XML, YAML, CSV, Excel, DBML, Prisma និងគំរូកូដភាសាកម្មវិធី។",
  ],
  "database-dialect-tools": [
    "cat_sql_dialects",
    "ឧបករណ៍បម្លែង Dialect មូលដ្ឋានទិន្នន័យ",
    "Translate SQL DDL, queries, data types, and functions across PostgreSQL, MySQL, Oracle, SQL Server, and SQLite.",
    "បម្លែង SQL DDL សំណួរ ប្រភេទទិន្នន័យ និងអនុគមន៍រវាង PostgreSQL, MySQL, Oracle, SQL Server និង SQLite។",
  ],
  "data-generation-and-processing": [
    "cat_sql_data_gen",
    "ការបង្កើត និងកែច្នៃទិន្នន័យ",
    "Generate seeded sample data, UUIDs, date series, deduplication, masking, and cleanup scripts.",
    "បង្កើតទិន្នន័យគំរូ UUID លំដាប់កាលបរិច្ឆេទ រកទិន្នន័យស្ទួន បិទបាំង និងសម្អាតទិន្នន័យ។",
  ],
  "comparison-and-database-design": [
    "cat_sql_design",
    "ការប្រៀបធៀប និងការរចនាមូលដ្ឋានទិន្នន័យ",
    "Diff schemas, render ER diagrams, generate data dictionaries, and check normalization and naming.",
    "ប្រៀបធៀបស្កេម៉ា បង្កើតដ្យាក្រាម ER វចនានុក្រមទិន្នន័យ និងពិនិត្យ normalization ព្រមទាំងឈ្មោះសម្គាល់។",
  ],
  "performance-and-optimization": [
    "cat_sql_perf",
    "ប្រសិទ្ធភាព និងការបង្កើនល្បឿន",
    "Run static anti-pattern checks, parse real EXPLAIN plans, and size tables, storage, and connection pools.",
    "វិភាគ anti-pattern ញែកផែនការ EXPLAIN ពិត និងគណនាទំហំតារាង ការផ្ទុក និង connection pool។",
  ],
  "security-and-access-control": [
    "cat_sql_security",
    "សុវត្ថិភាព និងការគ្រប់គ្រងសិទ្ធិ",
    "Inspect SQL injection risks, parameterize queries, mask PII, and generate least-privilege DCL.",
    "ពិនិត្យហានិភ័យ SQL injection បង្កើត parameterized query បិទបាំង PII និងបង្កើត DCL សិទ្ធិអប្បបរមា។",
  ],
  "database-administration": [
    "cat_sql_admin",
    "ការគ្រប់គ្រងមូលដ្ឋានទិន្នន័យ",
    "Generate backup, restore, monitoring, maintenance, PgBouncer, replication, HBA, and Compose configs.",
    "បង្កើតពាក្យបញ្ជា backup restore តាមដាន ថែទាំ PgBouncer replication HBA និង Docker Compose។",
  ],
  "testing-and-playground": [
    "cat_sql_playground",
    "ការសាកល្បង និង Playground",
    "Run in-browser SQLite and PostgreSQL WASM playgrounds, transaction simulators, visualizers, and exercises.",
    "ដំណើរការ SQLite និង PostgreSQL WASM playground ក្នុងកម្មវិធីរុករក សាកល្បង transaction និងលំហាត់ SQL។",
  ],
  "learning-and-references": [
    "cat_sql_references",
    "ការរៀន និងឯកសារយោង",
    "Searchable offline EN and KH SQL references covering syntax, types, functions, locks, and major engines.",
    "ឯកសារយោង SQL អង់គ្លេស និងខ្មែរគ្មានអ៊ីនធឺណិតអំពីវាក្យសម្ពន្ធ ប្រភេទទិន្នន័យ អនុគមន៍ និងម៉ាស៊ីនសំខាន់ៗ។",
  ],
};

const quote = (value) => "'" + String(value).replaceAll("'", "''") + "'";
const escapeFlyway = (raw) => raw.split("${").map(quote).join(" || '$' || '{' || ");
const uid = (value) => {
  const hex = createHash("sha256").update(`shadowtools:sql:${value}`).digest("hex");
  return quote(`${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`);
};

const reservedSlugs = new Set();
for (const entry of ["V56__category_hierarchy.sql", "V57__nginx_tools.sql", "V59__xml_tools.sql", "V60__yaml_tools.sql"]) {
  const text = read(`../../backend/src/main/resources/db/migration/${entry}`);
  for (const match of text.matchAll(/(?:\bslug\s*=\s*)'([a-z0-9-]+)'/g)) reservedSlugs.add(match[1]);
}
const dbGroupSlug = (groupSlug) => (reservedSlugs.has(groupSlug) ? `sql-${groupSlug}` : groupSlug);

const sql = [
  "-- V61: SQL Tools subcategory upgrade under Developer Tools (13 groups, 248 new tools, 3 existing grouped, 2 sibling links).",
  "-- Colliding group slugs use the sql- prefix because tool_categories.slug is globally unique.",
  "-- Portable SQL verified on PostgreSQL and H2 PostgreSQL mode.",
];

// Update existing V56 sql-tools subcategory metadata in place
sql.push(`UPDATE tool_categories
SET name = 'SQL Tools',
    description = 'Format, validate, generate, convert, optimize, secure, administer, and practice SQL across PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, and SQLite.',
    planned_tools = ${manifest.tools.length},
    seo_title = 'SQL Tools - Free Online Database & Query Utilities',
    seo_description = 'Format, validate, generate, convert, optimize, secure, administer, and practice SQL in your browser.'
WHERE slug = 'sql-tools';`);

sql.push(`UPDATE category_translations
SET name = 'SQL Tools',
    description = 'Format, validate, generate, convert, optimize, secure, administer, and practice SQL across PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, and SQLite.',
    seo_title = 'SQL Tools',
    seo_description = 'Format, validate, generate, convert, optimize, secure, administer, and practice SQL in your browser.',
    needs_review = FALSE
WHERE locale = 'en' AND category_id = (SELECT id FROM tool_categories WHERE slug = 'sql-tools');`);

sql.push(`UPDATE category_translations
SET name = 'ឧបករណ៍ SQL',
    description = 'រៀបចំទម្រង់ ផ្ទៀងផ្ទាត់ បង្កើត បម្លែង បង្កើនល្បឿន ការពារ គ្រប់គ្រង និងហ្វឹកហាត់ SQL ក្នុងកម្មវិធីរុករក។',
    seo_title = 'ឧបករណ៍ SQL',
    seo_description = 'រៀបចំទម្រង់ ផ្ទៀងផ្ទាត់ បង្កើត បម្លែង បង្កើនល្បឿន ការពារ គ្រប់គ្រង និងហ្វឹកហាត់ SQL ក្នុងកម្មវិធីរុករក។',
    needs_review = FALSE
WHERE locale = 'kh' AND category_id = (SELECT id FROM tool_categories WHERE slug = 'sql-tools');`);

// Insert 13 level-2 groups under sql-tools
const groupEntries = [...new Map(manifest.tools.map((t) => [t.groupSlug, t.group]))];
for (const [idx, [groupSlug, enName]] of groupEntries.entries()) {
  const [code, khName, enDesc, khDesc] = GROUPS[groupSlug];
  assert.ok(code.length <= 40, `Category code too long: ${code}`);
  const slug = dbGroupSlug(groupSlug);
  const s = quote(slug);
  const count = manifest.tools.filter((t) => t.groupSlug === groupSlug).length;
  sql.push(`INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT ${uid(slug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(enName)}, ${s}, 'Database', ${quote(enDesc)}, ${idx + 1}, 'ACTIVE', ${count}, 2, FALSE, ${quote(enName)}, ${quote(enDesc)}, ${quote(enDesc)}, p.id
FROM tool_categories p WHERE p.slug = 'sql-tools' AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = ${s});`);
  for (const [locale, name, desc] of [
    ["en", enName, enDesc],
    ["kh", khName, khDesc],
  ]) {
    sql.push(`INSERT INTO category_translations (id, version, created_at, category_id, locale, name, description, seo_title, seo_description, intro_content, needs_review)
SELECT ${uid(`${slug}:${locale}`)}, 0, CURRENT_TIMESTAMP, c.id, ${quote(locale)}, ${quote(name)}, ${quote(desc)}, ${quote(name)}, ${quote(desc)}, ${quote(desc)}, FALSE
FROM tool_categories c WHERE c.slug = ${s} AND NOT EXISTS (SELECT 1 FROM category_translations t WHERE t.category_id = c.id AND t.locale = ${quote(locale)});`);
  }
}

function linkTool(slug, groupSlug, order) {
  sql.push(`INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT ${uid(`link:${slug}:${groupSlug}`)}, 0, CURRENT_TIMESTAMP, t.id, g.id, ${order}
FROM tool_definitions t, tool_categories g
WHERE t.slug = ${quote(slug)} AND g.slug = ${quote(groupSlug)}
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);`);
}

function definitionJsonFor(slug, spec) {
  const options = spec.options.map((opt) => {
    const desc = sqlFieldDescription(opt.name);
    const labelEn = opt.name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
    return {
      ...opt,
      label: labelEn,
      labelKh: labelEn,
      description: desc.en,
      descriptionKh: desc.kh,
      ...(opt.options
        ? { options: opt.options.map((o) => ({ value: o.value, label: o.label ?? o.value, labelKh: o.label ?? o.value })) }
        : {}),
    };
  });
  const [basic, advanced] = getSqlSamples(slug);
  const examples = spec.files
    ? []
    : [basic, advanced].map((sample, i) => ({
        label: i === 0 ? "Basic example" : "Advanced example",
        labelKh: i === 0 ? "ឧទាហរណ៍មូលដ្ឋាន" : "ឧទាហរណ៍កម្រិតខ្ពស់",
        text: sample.source ?? "",
        options: { ...(sample.source !== undefined ? { source: sample.source } : {}), ...(sample.options ?? {}) },
      }));
  return JSON.stringify({
    files: spec.files ?? null,
    options,
    output: slug === "sql-to-excel" ? "file" : "text",
    workspace: { examples },
  });
}

let created = 0;
let linked = 0;
let existingUpdated = 0;

for (const item of manifest.tools) {
  const group = dbGroupSlug(item.groupSlug);
  const effectiveSlug = item.existingSlug ?? item.slug;

  if (item.reuse === "xml-tools-batch" || item.reuse === "yaml-tools-batch") {
    linkTool(effectiveSlug, group, item.order);
    linked += 1;
    continue;
  }

  if (item.reuse === "existing") {
    const g = SQL_GUIDES[effectiveSlug];
    assert.ok(g, `Missing guide for reused SQL tool ${effectiveSlug}`);
    sql.push(`UPDATE tool_definitions
SET group_id = (SELECT id FROM tool_categories WHERE slug = ${quote(group)}),
    sort_order = ${item.order}${item.existingSlug ? `, name = ${quote(item.name)}` : ""}
WHERE slug = ${quote(effectiveSlug)};`);
    if (item.existingSlug) {
      sql.push(`UPDATE tool_translations SET name = ${quote(item.name)}, needs_review = FALSE
WHERE locale = 'en' AND tool_id = (SELECT id FROM tool_definitions WHERE slug = ${quote(effectiveSlug)});`);
      sql.push(`UPDATE tool_translations SET name = ${quote(g.nameKh)}, needs_review = FALSE
WHERE locale = 'kh' AND tool_id = (SELECT id FROM tool_definitions WHERE slug = ${quote(effectiveSlug)});`);
    }
    existingUpdated += 1;
    continue;
  }

  const spec = SQL_TOOLS[effectiveSlug];
  const guide = SQL_GUIDES[effectiveSlug];
  assert.ok(spec, `Missing engine for ${effectiveSlug}`);
  assert.ok(guide, `Missing guide for ${effectiveSlug}`);
  const status = client.has(effectiveSlug) ? "READY" : "ENGINE_UNAVAILABLE";
  const code = `sql_${String(++created).padStart(3, "0")}`;
  const defExpr = escapeFlyway(definitionJsonFor(effectiveSlug, spec));
  const enDesc = guide.overview[0].slice(0, 240);
  const khDesc = guide.overview[1].slice(0, 240);

  sql.push(`INSERT INTO tool_definitions (id, version, created_at, code, name, slug, short_description, strategy, engine, status, active, sort_order, version_label, seo_title, seo_description, keywords, definition_json, enabled, published, archived, new_flag, popular_flag, featured, icon, engine_code, category_id, subcategory_id, group_id)
SELECT ${uid(effectiveSlug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(item.name)}, ${quote(effectiveSlug)}, ${quote(enDesc)}, 'CLIENT_SIDE', NULL, ${quote(status)}, TRUE, ${item.order}, '1.0.0', ${quote(item.name)}, ${quote(enDesc)}, 'sql', ${defExpr}, TRUE, TRUE, FALSE, TRUE, FALSE, FALSE, 'Database', ${quote(effectiveSlug)}, d.id, s.id, g.id
FROM tool_categories d, tool_categories s, tool_categories g
WHERE d.slug = 'developer-tools' AND s.slug = 'sql-tools' AND s.parent_id = d.id AND g.slug = ${quote(group)} AND g.parent_id = s.id
AND NOT EXISTS (SELECT 1 FROM tool_definitions t WHERE t.slug = ${quote(effectiveSlug)});`);

  for (const [locale, name, desc] of [
    ["en", item.name, enDesc],
    ["kh", guide.nameKh, khDesc],
  ]) {
    sql.push(`INSERT INTO tool_translations (id, version, created_at, tool_id, locale, name, short_description, seo_title, seo_description, needs_review)
SELECT ${uid(`${effectiveSlug}:${locale}`)}, 0, CURRENT_TIMESTAMP, t.id, ${quote(locale)}, ${quote(name)}, ${quote(desc)}, ${quote(name)}, ${quote(desc)}, FALSE
FROM tool_definitions t WHERE t.slug = ${quote(effectiveSlug)}
AND NOT EXISTS (SELECT 1 FROM tool_translations x WHERE x.tool_id = t.id AND x.locale = ${quote(locale)});`);
  }
}

// Place the remaining 4 legacy SQL tools (from V56) into the SQL Conversion group so no tool in sql-tools is ungrouped.
const legacySqlConversionGroup = dbGroupSlug("conversion");
["json-to-sql-create-table", "json-to-sql-insert", "json-to-sql-update", "sql-results-to-json"].forEach((slug, i) => {
  sql.push(`UPDATE tool_definitions
SET group_id = (SELECT id FROM tool_categories WHERE slug = ${quote(legacySqlConversionGroup)}),
    sort_order = ${301 + i}
WHERE slug = ${quote(slug)} AND group_id IS NULL;`);
});

const outPath = new URL("../../backend/src/main/resources/db/migration/V61__sql_tools.sql", import.meta.url);
writeFileSync(outPath, sql.join("\n\n") + "\n", "utf8");
console.log(
  `Generated V61__sql_tools.sql: ${created} new tools, ${existingUpdated} existing grouped, ${linked} sibling linked, 4 legacy grouped.`,
);
