/* Generate the catalog from public engine form metadata and checked-in demo inputs. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");
const manifest = JSON.parse(read("../../../docs/crypto-tools-manifest.json"));
const tools = manifest.tools;
const catalog = JSON.parse(read("../src/tools/docs/crypto/catalog.json"));
const specs = Object.fromEntries(catalog.map((spec) => [spec.slug, spec]));
const fileOutput = new Set([
  "pkcs12-generator",
  "pem-to-pkcs12-converter",
  "jks-keystore-generator",
  "jks-to-pkcs12-converter",
  "pkcs12-to-jks-converter",
  "file-encryption-decryption",
  "image-encryption-decryption",
  "pdf-encryption-decryption",
  "password-based-file-encryption-decryption",
  "pgp-file-encryption-decryption",
]);
const samples = JSON.parse(read("../src/tools/client/crypto/samples/samples.json"));
const client = new Set(JSON.parse(read("../src/tools/client-manifest.json")));
const aliases = {
  "pem-to-der-converter": "pem-to-der",
  "der-to-pem-converter": "der-to-pem",
  "jwt-algorithm-inspector": "jwt-algorithm-validator",
  "jwt-expiration-checker": "jwt-expiration-validator",
  "jwt-security-reference": "jwt-security-best-practices",
};
const groupNames = [
  "ការបង្កើតហាស",
  "កូដផ្ទៀងផ្ទាត់សារ",
  "ការអ៊ិនគ្រីបស៊ីមេទ្រី",
  "ការអ៊ិនគ្រីបអស៊ីមេទ្រី",
  "ហាសពាក្យសម្ងាត់ និងការទាញយកសោ",
  "ហត្ថលេខាឌីជីថល",
  "ការផ្ទៀងផ្ទាត់ឯកសារ",
  "ការបង្កើតសោ និងលេខចៃដន្យ",
  "វិញ្ញាបនបត្រ និងការគ្រប់គ្រងសោ",
  "សុវត្ថិភាព JWT និងថូខឹន",
  "ពាក្យសម្ងាត់ប្រើម្ដង",
  "ការអ៊ិនគ្រីបឯកសារ និងសារ",
  "ការវិភាគហាស និងគ្រីបតូ",
  "គ្រីបតូក្រោយកង់ទិច",
  "ការរៀន និងឯកសារយោង",
];
const dbGroupSlug = (group) => "crypto-" + group;
const sql = [];
const quote = (value) => "'" + String(value).replaceAll("'", "''") + "'";
const escapeFlyway = (raw) => raw.split("${").map(quote).join(" || '$' || '{' || ");
const uid = (value) => {
  const hex = createHash("sha256").update(`shadowtools:crypto:${value}`).digest("hex");
  return quote(`${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`);
};

sql.push("UPDATE tool_categories SET name = 'Encryption & Hashing', seo_title = 'Encryption & Hashing' WHERE slug = 'security-tools';");
for (const [locale, name] of [
  ["en", "Encryption & Hashing"],
  ["kh", "ការអ៊ិនគ្រីប និងការបង្កើតហាស"],
]) {
  sql.push(
    `UPDATE category_translations SET name = ${quote(name)}, seo_title = ${quote(name)} WHERE locale = ${quote(locale)} AND category_id = (SELECT id FROM tool_categories WHERE slug = 'security-tools');`,
  );
}
const groupEntries = [...new Map(tools.map((t) => [t.groupSlug, t.group]))];
for (const [idx, [groupSlug, enName]] of groupEntries.entries()) {
  const code = "cat_crypto_" + (idx + 1);
  const khName = groupNames[idx],
    enDesc = enName,
    khDesc = khName;
  assert.ok(code.length <= 40, `Category code too long: ${code}`);
  const slug = dbGroupSlug(groupSlug);
  const s = quote(slug);
  const count = tools.filter((t) => t.groupSlug === groupSlug).length;
  sql.push(`INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT ${uid(slug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(enName)}, ${s}, 'Lock', ${quote(enDesc)}, ${idx + 1}, 'ACTIVE', ${count}, 2, FALSE, ${quote(enName)}, ${quote(enDesc)}, ${quote(enDesc)}, p.id
FROM tool_categories p WHERE p.slug = 'security-tools' AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = ${s});`);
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
  const options = spec.options.map((field) => ({
    ...field,
    label: field.name.replace(/([a-z])([A-Z])/g, "$1 $2"),
    ...(field.options ? { options: field.options.map((option) => ({ ...option, label: option.label ?? option.value })) } : {}),
  }));
  const examples = (samples[slug] ?? []).map((sample, i) => ({
    label: i === 0 ? "Basic example" : "Advanced example",
    labelKh: i === 0 ? "ឧទាហរណ៍មូលដ្ឋាន" : "ឧទាហរណ៍កម្រិតខ្ពស់",
    text: sample.input ?? "",
    options: sample.options,
  }));
  return JSON.stringify({ files: spec.files ?? null, options, output: fileOutput.has(slug) ? "file" : "text", workspace: { examples } });
}
const late = [];
let created = 0;
for (const item of tools) {
  const group = dbGroupSlug(item.groupSlug);
  const effectiveSlug = aliases[item.slug] ?? item.slug;
  assert.ok(client.has(effectiveSlug), effectiveSlug);
  if (!specs[item.slug]) {
    if (["password-generator", "jwt-generator", "jwt-decoder"].includes(item.slug)) continue;
    linkTool(effectiveSlug, group, item.order);
    if (/^(jwt|jws|jwe|jwk|pem-to-jwk)/.test(item.slug)) late.push(sql.pop());
    continue;
  }
  const spec = specs[item.slug];
  const status = "READY";
  const code = "crypto_" + String(++created).padStart(3, "0");
  const defExpr = escapeFlyway(definitionJsonFor(effectiveSlug, spec));
  const { nameKh: khName, descEn: enDesc, descKh: khDesc } = spec;
  assert.ok(khName && enDesc && khDesc, item.slug);
  sql.push(`INSERT INTO tool_definitions (id, version, created_at, code, name, slug, short_description, strategy, engine, status, active, sort_order, version_label, seo_title, seo_description, keywords, definition_json, enabled, published, archived, new_flag, popular_flag, featured, icon, engine_code, category_id, subcategory_id, group_id)
SELECT ${uid(effectiveSlug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(item.name)}, ${quote(effectiveSlug)}, ${quote(enDesc)}, 'CLIENT_SIDE', NULL, ${quote(status)}, TRUE, ${item.order}, '1.0.0', ${quote(item.name)}, ${quote(enDesc)}, 'crypto', ${defExpr}, TRUE, TRUE, FALSE, TRUE, FALSE, FALSE, 'Lock', ${quote(effectiveSlug)}, d.id, s.id, g.id
FROM tool_categories d, tool_categories s, tool_categories g
WHERE d.slug = 'developer-tools' AND s.slug = 'security-tools' AND s.parent_id = d.id AND g.slug = ${quote(group)} AND g.parent_id = s.id
AND NOT EXISTS (SELECT 1 FROM tool_definitions t WHERE t.slug = ${quote(effectiveSlug)});`);

  for (const [locale, name, desc] of [
    ["en", item.name, enDesc],
    ["kh", khName, khDesc],
  ]) {
    sql.push(`INSERT INTO tool_translations (id, version, created_at, tool_id, locale, name, short_description, seo_title, seo_description, needs_review)
SELECT ${uid(`${effectiveSlug}:${locale}`)}, 0, CURRENT_TIMESTAMP, t.id, ${quote(locale)}, ${quote(name)}, ${quote(desc)}, ${quote(name)}, ${quote(desc)}, FALSE
FROM tool_definitions t WHERE t.slug = ${quote(effectiveSlug)}
AND NOT EXISTS (SELECT 1 FROM tool_translations x WHERE x.tool_id = t.id AND x.locale = ${quote(locale)});`);
  }
}

for (const [slug, group] of [
  ["hash-generator", "hash-generators"],
  ["ssh-keypair-generator", "key-secret-and-random-generators"],
  ["password-generator", "key-secret-and-random-generators"],
  ["totp-2fa-authenticator-helper", "one-time-password-and-authentication"],
  ["jwt-generator", "jwt-and-token-security"],
  ["jwt-decoder", "jwt-and-token-security"],
]) {
  sql.push(
    `UPDATE tool_definitions SET group_id = (SELECT id FROM tool_categories WHERE slug = ${quote(dbGroupSlug(group))}) WHERE slug = ${quote(slug)} AND subcategory_id = (SELECT id FROM tool_categories WHERE slug = 'security-tools');`,
  );
}
const migration = "../../backend/src/main/resources/db/migration/";
for (const [filename, statements] of [
  ["V63__crypto_tools.sql", sql],
  ["R__crypto_jwt_links.sql", late],
]) {
  writeFileSync(new URL(migration + filename, import.meta.url), statements.join("\n\n") + "\n", "utf8");
}
console.log(`Generated ${created} definitions, ${tools.length - created} sibling placements, ${groupEntries.length} groups.`);
