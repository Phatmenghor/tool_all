/* Generates the portable YAML Tools seed from browser option specs and bilingual fixtures. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { loadTsBundle } from "./load-yaml-ts.mjs";

const { yaml, content, fixtures } = await loadTsBundle({
  yaml: "@/tools/client/yaml/index.ts",
  content: "@/tools/docs/yaml/content.ts",
  fixtures: "@/tools/docs/yaml/samples.ts",
});

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const manifest = JSON.parse(read("../../../docs/yaml-tools-manifest.json"));
const client = new Set(JSON.parse(read("../src/tools/client-manifest.json")));
const { YAML_TOOLS } = yaml;
const { yamlCopy, yamlField } = content;
const { yamlSamples, advancedYamlSamples } = fixtures;
const groups = {
  "formatting-and-editing": ["ការរៀបចំទម្រង់ និងការកែសម្រួល", "Format and edit YAML documents.", "រៀបចំទម្រង់ និងកែសម្រួលឯកសារ YAML។"],
  "validation-and-analysis": ["ការផ្ទៀងផ្ទាត់ និងការវិភាគ", "Check YAML syntax, schema and structure.", "ពិនិត្យវាក្យសម្ពន្ធ ស្កេម៉ា និងរចនាសម្ព័ន្ធ YAML។"],
  conversion: ["ការបម្លែង", "Convert YAML and generate source code from samples.", "បម្លែង YAML និងបង្កើតកូដពីទិន្នន័យគំរូ។"],
  "query-and-transformation": ["ការស្វែងរក និងការកែរចនាសម្ព័ន្ធ", "Select and change YAML nodes.", "ជ្រើស និងកែប្រែធាតុក្នុង YAML។"],
  generation: ["ការបង្កើត", "Generate YAML and JSON Schema for configuration.", "បង្កើត YAML និង JSON Schema សម្រាប់ការកំណត់រចនាសម្ព័ន្ធ។"],
  "comparison-and-processing": ["ការប្រៀបធៀប និងការកែច្នៃ", "Compare, merge and process YAML streams.", "ប្រៀបធៀប បញ្ចូល និងកែច្នៃស្ទ្រីម YAML។"],
  security: [
    "សុវត្ថិភាព YAML",
    "Review unsafe constructs and redact sensitive values locally.",
    "ពិនិត្យរចនាសម្ព័ន្ធដែលមានហានិភ័យ និងលាក់តម្លៃរសើបក្នុងឧបករណ៍នេះ។",
  ],
  "docker-and-kubernetes": [
    "Docker និង Kubernetes",
    "Generate and review container deployment files.",
    "បង្កើត និងពិនិត្យឯកសារដំឡើងសេវាកម្មកុងតឺន័រ។",
  ],
  "ci-cd-and-automation": ["CI/CD និងស្វ័យប្រវត្តិកម្ម", "Generate and check automation configurations.", "បង្កើត និងពិនិត្យការកំណត់ស្វ័យប្រវត្តិកម្ម។"],
  "application-and-api-configuration": [
    "ការកំណត់កម្មវិធី និង API",
    "Generate and check application, API and infrastructure files.",
    "បង្កើត និងពិនិត្យឯកសារកំណត់កម្មវិធី API និងហេដ្ឋារចនាសម្ព័ន្ធ។",
  ],
  "learning-and-references": [
    "ការរៀន និងឯកសារយោង",
    "Look up YAML syntax and configuration keys offline.",
    "ស្វែងរកវាក្យសម្ពន្ធ YAML និងសោការកំណត់ដោយមិនប្រើអ៊ីនធឺណិត។",
  ],
};
const quote = (value) => "'" + String(value).replaceAll("'", "''") + "'";
const uid = (value) => {
  const hex = createHash("sha256").update(`shadowtools:yaml:${value}`).digest("hex");
  return quote(`${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`);
};
const sql = [
  "-- V60: YAML Tools under Developer Tools.",
  "-- YAML group slugs are prefixed because category slugs are globally reserved.",
  "-- Existing JSON/YAML definitions move here and link back to Data Formats.",
  "-- XML/YAML tools remain owned by XML Tools and are linked here.",
];

function category(slug, parent, code, names, descriptions, order, level, count) {
  const [en, kh] = names;
  const [enDesc, khDesc] = descriptions;
  const s = quote(slug);
  sql.push(`INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT ${uid(slug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(en)}, ${s}, 'CodeXml', ${quote(enDesc)}, ${order}, 'ACTIVE', ${count}, ${level}, FALSE, ${quote(en)}, ${quote(enDesc)}, ${quote(enDesc)}, p.id
FROM tool_categories p WHERE p.slug = ${quote(parent)} AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = ${s});`);
  for (const [locale, name, description] of [
    ["en", en, enDesc],
    ["kh", kh, khDesc],
  ]) {
    sql.push(`INSERT INTO category_translations (id, version, created_at, category_id, locale, name, description, seo_title, seo_description, intro_content, needs_review)
SELECT ${uid(slug + ":" + locale)}, 0, CURRENT_TIMESTAMP, c.id, ${quote(locale)}, ${quote(name)}, ${quote(description)}, ${quote(name)}, ${quote(description)}, ${quote(description)}, FALSE
FROM tool_categories c WHERE c.slug = ${s} AND NOT EXISTS (SELECT 1 FROM category_translations t WHERE t.category_id = c.id AND t.locale = ${quote(locale)});`);
  }
}

category(
  "yaml-tools",
  "developer-tools",
  "cat_yaml",
  ["YAML Tools", "ឧបករណ៍ YAML"],
  ["Format, validate, query, convert and generate YAML in your browser.", "រៀបចំទម្រង់ ផ្ទៀងផ្ទាត់ ស្វែងរក បម្លែង និងបង្កើត YAML ក្នុងកម្មវិធីរុករក។"],
  86,
  1,
  manifest.tools.length,
);

const reservedSlugs = new Set();
for (const entry of ["V56__category_hierarchy.sql", "V57__nginx_tools.sql", "V59__xml_tools.sql"]) {
  const lines = read(`../../backend/src/main/resources/db/migration/${entry}`).split("\n");
  for (const line of lines) {
    for (const match of line.matchAll(/(?:\bslug\s*=\s*)'([a-z0-9-]+)'/g)) reservedSlugs.add(match[1]);
  }
}
const databaseGroup = (group) => (reservedSlugs.has(group) ? `yaml-${group}` : group);
for (const [index, [group, en]] of [...new Map(manifest.tools.map((tool) => [tool.groupSlug, tool.group]))].entries()) {
  const [kh, enDesc, khDesc] = groups[group];
  category(
    databaseGroup(group),
    "yaml-tools",
    group === "application-and-api-configuration" ? "cat_yaml_application_api" : `cat_yaml_${group.replaceAll("-", "_")}`,
    [en, kh],
    [enDesc, khDesc],
    index + 1,
    2,
    manifest.tools.filter((tool) => tool.groupSlug === group).length,
  );
}

function link(slug, target, order) {
  sql.push(`INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT ${uid("link:" + slug + ":" + target)}, 0, CURRENT_TIMESTAMP, t.id, g.id, ${order}
FROM tool_definitions t, tool_categories g WHERE t.slug = ${quote(slug)} AND g.slug = ${quote(target)}
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);`);
}

function definitionFor(slug, spec) {
  const options = spec.options.map(({ values, ...option }) => {
    const field = yamlField(option);
    return {
      ...option,
      label: field.en,
      labelKh: field.kh,
      ...(values ? { options: values.map((value) => ({ value, label: value, labelKh: value })) } : {}),
    };
  });
  const examples = spec.files
    ? []
    : [yamlSamples[slug], advancedYamlSamples[slug]].map((sample, i) => {
        assert.ok(sample, `${slug}: missing seed example`);
        const input = options.find((option) => option.name === "source" || option.name === "input");
        return {
          label: i === 0 ? "Basic example" : "Advanced example",
          labelKh: i === 0 ? "ឧទាហរណ៍មូលដ្ឋាន" : "ឧទាហរណ៍កម្រិតខ្ពស់",
          text: "",
          options: { ...(input ? { [input.name]: sample.source } : {}), ...sample.options },
        };
      });
  return JSON.stringify({
    files: spec.files ?? null,
    options,
    output: slug === "yaml-to-excel" ? "file" : "text",
    workspace: { examples },
  });
}

let created = 0;
let moved = 0;
let linked = 0;
assert.equal(Object.keys(YAML_TOOLS).length, manifest.tools.length);
for (const { slug, groupSlug, order, reuse } of manifest.tools) {
  const s = quote(slug);
  const group = databaseGroup(groupSlug);
  const spec = YAML_TOOLS[slug];
  assert.ok(spec, `Missing engine: ${slug}`);
  const status = client.has(slug) ? "READY" : "ENGINE_UNAVAILABLE";
  if (reuse === "xml-tools-batch") {
    link(slug, group, order);
    linked++;
    continue;
  }
  const { name, description } = yamlCopy[slug];
  // Separate the opening characters so Flyway preserves expressions such as Compose interpolation.
  const def = definitionFor(slug, spec).split("${").map(quote).join(" || '$' || '{' || ");
  const code = reuse === "existing" ? null : quote("yaml_" + String(++created).padStart(3, "0"));
  if (code) {
    sql.push(`INSERT INTO tool_definitions (id, version, created_at, code, name, slug, short_description, strategy, engine, status, active, sort_order, version_label, seo_title, seo_description, keywords, definition_json, enabled, published, archived, new_flag, popular_flag, featured, icon, engine_code, category_id, subcategory_id, group_id)
SELECT ${uid(slug)}, 0, CURRENT_TIMESTAMP, ${code}, ${quote(name.en)}, ${s}, ${quote(description.en)}, 'CLIENT_SIDE', NULL, ${quote(status)}, TRUE, ${order}, '1.0.0', ${quote(name.en)}, ${quote(description.en)}, 'yaml', ${def}, TRUE, TRUE, FALSE, TRUE, FALSE, FALSE, 'CodeXml', ${s}, d.id, y.id, g.id
FROM tool_categories d, tool_categories y, tool_categories g
WHERE d.slug = 'developer-tools' AND y.slug = 'yaml-tools' AND y.parent_id = d.id AND g.slug = ${quote(group)} AND g.parent_id = y.id
AND NOT EXISTS (SELECT 1 FROM tool_definitions t WHERE t.slug = ${s});`);
  }
  // Upgrades current rows in place, including an older formatter row if present in a dev database.
  if (!code || slug === "yaml-formatter") {
    sql.push(`UPDATE tool_definitions SET
category_id = (SELECT id FROM tool_categories WHERE slug = 'developer-tools'),
subcategory_id = (SELECT id FROM tool_categories WHERE slug = 'yaml-tools'),
group_id = (SELECT id FROM tool_categories WHERE slug = ${quote(group)}),
sort_order = ${order}, strategy = 'CLIENT_SIDE', status = ${quote(status)}, engine_code = ${s}, definition_json = ${def}
WHERE slug = ${s};`);
  }
  if (!code) {
    link(slug, "data-formats", order);
    moved++;
  }
  for (const locale of ["en", "kh"]) {
    const fields = [quote(name[locale]), quote(description[locale])];
    sql.push(`INSERT INTO tool_translations (id, version, created_at, tool_id, locale, name, short_description, seo_title, seo_description, keywords, needs_review)
SELECT ${uid(slug + ":" + locale)}, 0, CURRENT_TIMESTAMP, t.id, ${quote(locale)}, ${fields.join(", ")}, ${fields.join(", ")}, 'yaml', FALSE
FROM tool_definitions t WHERE t.slug = ${s} AND NOT EXISTS (SELECT 1 FROM tool_translations l WHERE l.tool_id = t.id AND l.locale = ${quote(locale)});`);
  }
}
assert.deepEqual([created, moved, linked], [142, 2, 2]);
writeFileSync(new URL("../../backend/src/main/resources/db/migration/V60__yaml_tools.sql", import.meta.url), sql.join("\n\n") + "\n");
console.log(`Generated ${created} new tools, ${moved} moves with links back, and ${linked} linked XML tools.`);
