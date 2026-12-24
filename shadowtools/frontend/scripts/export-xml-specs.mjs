/* Exports XML workspace definitions and a portable Flyway seed from the manifest and browser specs. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import xml from "../src/tools/client/xml/index.ts";
import copy from "../src/tools/docs/xml/copy.ts";
import fixtures from "../src/tools/docs/xml/samples.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const write = (path, value) => writeFileSync(new URL(path, import.meta.url), value, "utf8");
const manifest = JSON.parse(read("../../../docs/xml-tools-manifest.json"));
const client = new Set(JSON.parse(read("../src/tools/client-manifest.json")));
const names = read("../src/tools/docs/xml/names-kh.txt").trimEnd().split("\n");
const { XML_TOOLS } = xml;
const { xmlFields } = copy;
const { xmlSamples } = fixtures;

const groups = {
  "formatting-and-editing": ["ការរៀបចំទម្រង់ និងការកែសម្រួល", "Format and edit XML documents.", "រៀបចំទម្រង់ និងកែសម្រួលឯកសារ XML។"],
  "validation-and-analysis": [
    "ការផ្ទៀងផ្ទាត់ និងការវិភាគ",
    "Inspect XML syntax, structure and encoding.",
    "ពិនិត្យវាក្យសម្ពន្ធ រចនាសម្ព័ន្ធ និងកូដអក្សរ XML។",
  ],
  conversion: ["ការបម្លែង", "Convert XML and generate models from sample data.", "បម្លែង XML និងបង្កើតគំរូពីទិន្នន័យគំរូ។"],
  "query-and-transformation": [
    "ការស្វែងរក និងការបម្លែងរចនាសម្ព័ន្ធ",
    "Select, extract and transform XML nodes.",
    "ជ្រើស ស្រង់ និងកែរចនាសម្ព័ន្ធ node XML។",
  ],
  generation: ["ការបង្កើត", "Generate XML documents and integration messages.", "បង្កើតឯកសារ XML និងសារសម្រាប់រួមបញ្ចូលប្រព័ន្ធ។"],
  "comparison-and-processing": ["ការប្រៀបធៀប និងការកែច្នៃ", "Compare documents and process XML data.", "ប្រៀបធៀបឯកសារ និងកែច្នៃទិន្នន័យ XML។"],
  security: ["សុវត្ថិភាព XML", "Inspect risks and protect XML data.", "ពិនិត្យហានិភ័យ និងការពារទិន្នន័យ XML។"],
  "api-and-integration": ["API និងការរួមបញ្ចូលប្រព័ន្ធ", "Inspect XML used by APIs and web feeds.", "ពិនិត្យ XML ដែលប្រើក្នុង API និងមតិព័ត៌មានវេបសាយ។"],
  "learning-and-references": ["ការរៀន និងឯកសារយោង", "Explore XML syntax and related standards.", "ស្វែងយល់ពីវាក្យសម្ពន្ធ XML និងស្តង់ដារដែលពាក់ព័ន្ធ។"],
};
const databaseGroup = (group) => (group === "security" ? "xml-security" : group);
const reused = new Set(manifest.reusedExisting);
const quote = (value) => "'" + String(value).replaceAll("'", "''") + "'";
const uid = (value) => {
  const hex = createHash("sha256").update(`shadowtools:xml:${value}`).digest("hex");
  return quote(`${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`);
};
const sql = [
  "-- V59: XML Tools under Developer Tools.",
  "-- XML uses xml-security because category slugs are globally unique and Nginx owns security.",
  "-- Reused conversion engines are linked into the XML conversion group.",
  "-- A tool is READY only when it has a browser engine in the generated client manifest.",
];

function node({ slug, parent, code, en, kh, enDescription, khDescription, order, level, planned }) {
  const s = quote(slug);
  const parentPredicate = `p.slug = ${quote(parent)}`;
  sql.push(`INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT ${uid(slug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(en)}, ${s}, 'CodeXml', ${quote(enDescription)}, ${order}, 'ACTIVE', ${planned}, ${level}, FALSE, ${quote(en)}, ${quote(enDescription)}, ${quote(enDescription)}, p.id
FROM tool_categories p WHERE ${parentPredicate} AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = ${s});`);
  for (const [locale, name, description] of [
    ["en", en, enDescription],
    ["kh", kh, khDescription],
  ]) {
    sql.push(`INSERT INTO category_translations (id, version, created_at, category_id, locale, name, description, seo_title, seo_description, intro_content, needs_review)
SELECT ${uid(slug + ":" + locale)}, 0, CURRENT_TIMESTAMP, c.id, ${quote(locale)}, ${quote(name)}, ${quote(description)}, ${quote(name)}, ${quote(description)}, ${quote(description)}, FALSE
FROM tool_categories c WHERE c.slug = ${s} AND NOT EXISTS (SELECT 1 FROM category_translations t WHERE t.category_id = c.id AND t.locale = ${quote(locale)});`);
  }
}

node({
  slug: "xml-tools",
  parent: "developer-tools",
  code: "cat_xml",
  en: "XML Tools",
  kh: "ឧបករណ៍ XML",
  enDescription: "Format, validate, convert, query and inspect XML documents in your browser.",
  khDescription: "រៀបចំទម្រង់ ផ្ទៀងផ្ទាត់ បម្លែង ស្វែងរក និងពិនិត្យឯកសារ XML ក្នុងកម្មវិធីរុករក។",
  order: 85,
  level: 1,
  planned: manifest.tools.length,
});
const groupNames = new Map(manifest.tools.map((tool) => [tool.groupSlug, tool.group]));
let groupOrder = 0;
for (const [group, groupName] of groupNames) {
  const [kh, enDescription, khDescription] = groups[group];
  node({
    slug: databaseGroup(group),
    parent: "xml-tools",
    code: `cat_xml_${group.replaceAll("-", "_")}`,
    en: groupName,
    kh,
    enDescription,
    khDescription,
    order: ++groupOrder,
    level: 2,
    planned: manifest.tools.filter((tool) => tool.groupSlug === group).length,
  });
}

const enDesc = (name, group) => `${name}. ${groups[group][1]} Processing runs in the browser.`;
const khDesc = (name, group) => `${name}។ ${groups[group][2]} ដំណើរការក្នុងកម្មវិធីរុករក។`;
const metadata = {};

function field(option) {
  const message = xmlFields[option.name];
  assert.ok(message, `Missing translations for XML option ${option.name}`);
  return { ...option, label: message.en, labelKh: message.kh };
}

function linkedOptions(slug) {
  const migration = read("../../backend/src/main/resources/db/migration/V51__catalog_data.sql");
  const row = migration.split("\n").find((line) => line.includes(quote(slug)) && line.includes('{"files"'));
  const json = row?.match(/'({"files"[^']*})', NULL/);
  assert.ok(json, `Could not read options for linked engine ${slug}`);
  return JSON.parse(json[1]).options.map(({ name, type, required, default: defaultValue, options }) => ({
    name,
    type,
    required,
    default: defaultValue,
    options: options?.map(({ value }) => ({ value })),
  }));
}

assert.equal(names.length, manifest.tools.length);
let toolOrder = 0;
for (const [index, tool] of manifest.tools.entries()) {
  const { slug, name, groupSlug, order } = tool;
  const kh = names[index];
  const status = client.has(slug) ? "READY" : "ENGINE_UNAVAILABLE";
  const sample = xmlSamples[slug];
  const spec = XML_TOOLS[slug];
  const group = databaseGroup(groupSlug);
  const s = quote(slug);
  if (reused.has(slug)) {
    sql.push(`INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT ${uid("link:" + slug)}, 0, CURRENT_TIMESTAMP, t.id, g.id, ${order}
FROM tool_definitions t, tool_categories g, tool_categories x WHERE t.slug = ${s} AND g.slug = ${quote(group)} AND x.slug = 'xml-tools' AND g.parent_id = x.id
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);`);
  } else {
    assert.equal(status === "READY", Boolean(spec), slug);
    const options = (spec?.options ?? []).map(field);
    const publicSample =
      sample && !spec?.files && !slug.includes("signature") && !(sample.options && "encryptionKey" in sample.options)
        ? [
            {
              label: "Example",
              labelKh: "ឧទាហរណ៍",
              text: "",
              options: { [slug.endsWith("-reference") ? "search" : "source"]: sample.source, ...sample.options },
            },
          ]
        : [];
    const output = slug === "xml-to-excel" ? "file" : "text";
    const definition = { files: spec?.files ?? null, options, output, workspace: { examples: publicSample } };
    const code = "xml_" + String(++toolOrder).padStart(3, "0");
    const description = enDesc(name, groupSlug);
    sql.push(`INSERT INTO tool_definitions (id, version, created_at, code, name, slug, short_description, strategy, engine, status, active, sort_order, version_label, limitations, seo_title, seo_description, keywords, definition_json, related_slugs, enabled, published, archived, new_flag, popular_flag, featured, icon, engine_code, category_id, subcategory_id, group_id)
SELECT ${uid(slug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(name)}, ${s}, ${quote(description)}, 'CLIENT_SIDE', NULL, ${quote(status)}, TRUE, ${order}, '1.0.0', NULL, ${quote(name)}, ${quote(description)}, 'xml', ${quote(JSON.stringify(definition))}, NULL, TRUE, TRUE, FALSE, TRUE, FALSE, FALSE, 'CodeXml', ${s}, d.id, x.id, g.id
FROM tool_categories d, tool_categories x, tool_categories g
WHERE d.slug = 'developer-tools' AND x.slug = 'xml-tools' AND x.parent_id = d.id AND g.slug = ${quote(group)} AND g.parent_id = x.id
AND NOT EXISTS (SELECT 1 FROM tool_definitions t WHERE t.slug = ${s});`);
    for (const [locale, label, desc] of [
      ["en", name, description],
      ["kh", kh, khDesc(kh, groupSlug)],
    ]) {
      sql.push(`INSERT INTO tool_translations (id, version, created_at, tool_id, locale, name, short_description, description, seo_title, seo_description, keywords, needs_review, limitations)
SELECT ${uid(slug + ":" + locale)}, 0, CURRENT_TIMESTAMP, t.id, ${quote(locale)}, ${quote(label)}, ${quote(desc)}, NULL, ${quote(label)}, ${quote(desc)}, 'xml', FALSE, NULL
FROM tool_definitions t WHERE t.slug = ${s} AND NOT EXISTS (SELECT 1 FROM tool_translations x WHERE x.tool_id = t.id AND x.locale = ${quote(locale)});`);
    }
  }
  if (spec || reused.has(slug)) {
    const options = spec?.options ?? linkedOptions(slug);
    metadata[slug] = { group: groupSlug, title: { en: name, kh }, options };
  }
}
assert.equal(toolOrder, 104);
write("../../backend/src/main/resources/db/migration/V59__xml_tools.sql", sql.join("\n\n") + "\n");
write("../src/tools/docs/xml/tools.json", JSON.stringify(metadata, null, 2) + "\n");
process.stdout.write(`Generated ${toolOrder} rows, ${reused.size} links and metadata for ${Object.keys(metadata).length} engines.\n`);
