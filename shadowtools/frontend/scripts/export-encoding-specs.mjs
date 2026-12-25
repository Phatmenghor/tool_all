/* Generates the portable Flyway migration V62__encoding.sql from the Encoding manifest, engine specs and docs. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { loadEncodingTsBundle } from "./load-encoding-ts.mjs";

const { enc, docs, out } = await loadEncodingTsBundle({
  enc: "@/tools/client/encoding/index.ts",
  docs: "@/tools/docs/encoding/index.ts",
  out: "@/tools/docs/encoding/example-output.ts",
});
const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");
const migDir = new URL("../../backend/src/main/resources/db/migration/", import.meta.url);
const manifest = JSON.parse(read("../../../docs/encoding-tools-manifest.json"));
const client = new Set(JSON.parse(read("../src/tools/client-manifest.json")));
const { ENCODING_TOOLS } = enc;

const GROUPS = {
  "base-encoding-and-decoding": [
    "cat_enc_base",
    "Base Encoding & Decoding",
    "អ៊ិនកូដ និងឌីកូដ Base",
    "Base16 to Base91 encoders, decoders, detector, converter and validators.",
    "អ៊ិនកូដ ឌីកូដ Base16 ដល់ Base91 ព្រមទាំងឧបករណ៍រកឃើញ បម្លែង និងផ្ទៀងផ្ទាត់។",
  ],
  "url-and-uri-encoding": [
    "cat_enc_url",
    "URL & URI Encoding",
    "ការអ៊ិនកូដ URL និង URI",
    "Percent, query string, path, form and Punycode encoding with validators.",
    "ការអ៊ិនកូដ percent query string path form និង Punycode ព្រមទាំងឧបករណ៍ផ្ទៀងផ្ទាត់។",
  ],
  "html-and-xml-encoding": [
    "cat_enc_html",
    "HTML & XML Encoding",
    "ការអ៊ិនកូដ HTML និង XML",
    "HTML and XML entities, escaping, attributes and SVG data URIs.",
    "Entity escape attribute របស់ HTML និង XML និង SVG data URI។",
  ],
  "unicode-and-character-encoding": [
    "cat_enc_unicode",
    "Unicode & Character Encoding",
    "Unicode និងការអ៊ិនកូដតួអក្សរ",
    "Unicode inspection, UTF codecs, legacy charsets, BOM and mojibake tools.",
    "ពិនិត្យ Unicode UTF codec សំណុំតួអក្សរចាស់ BOM និង mojibake។",
  ],
  "binary-hexadecimal-and-number-conversion": [
    "cat_enc_numbers",
    "Binary, Hexadecimal & Number Conversion",
    "គោលពីរ Hexadecimal និងការបម្លែងលេខ",
    "Binary, hex, octal, decimal, byte arrays, hex dumps, IEEE 754 and BCD.",
    "គោលពីរ hex octal decimal byte array hex dump IEEE 754 និង BCD។",
  ],
  "programming-string-encoding": [
    "cat_enc_strings",
    "Programming String Encoding",
    "ការអ៊ិនកូដខ្សែអក្សរកម្មវិធី",
    "Language-exact string escapers and unescapers, including injection-safe shell tools.",
    "Escape និង unescape ខ្សែអក្សរតាមភាសាកម្មវិធី រួមទាំងឧបករណ៍ shell សុវត្ថិភាព។",
  ],
  "file-and-media-encoding": [
    "cat_enc_files",
    "File & Media Encoding",
    "ការអ៊ិនកូដឯកសារ និងមេឌៀ",
    "Files to Base64, hex and data URIs, plus MIME and signature detection.",
    "ឯកសារទៅ Base64 hex និង data URI ព្រមទាំងការរក MIME និង signature។",
  ],
  "compression-and-decompression": [
    "cat_enc_compress",
    "Compression & Decompression",
    "ការបង្ហាប់ និងពន្លាត",
    "gzip, zlib, deflate, LZ4, Snappy and more with decompression-bomb guards.",
    "gzip zlib deflate LZ4 Snappy និងផ្សេងទៀត ជាមួយការការពារ decompression bomb។",
  ],
  "api-network-and-protocol-encoding": [
    "cat_enc_protocol",
    "API, Network & Protocol Encoding",
    "ការអ៊ិនកូដ API បណ្តាញ និង Protocol",
    "HTTP, MIME, MessagePack, CBOR, BSON, Protobuf, ASN.1, PEM and certificates.",
    "HTTP MIME MessagePack CBOR BSON Protobuf ASN.1 PEM និងវិញ្ញាបនបត្រ។",
  ],
  "text-and-alternative-encoding": [
    "cat_enc_text",
    "Text & Alternative Encoding",
    "ការអ៊ិនកូដអត្ថបទ និងជម្រើស",
    "Morse, ROT13, Caesar, Braille, NATO, Bacon, Tap code, uuencode and more.",
    "Morse ROT13 Caesar Braille NATO Bacon Tap code uuencode និងផ្សេងទៀត។",
  ],
  "detection-validation-and-analysis": [
    "cat_enc_analysis",
    "Detection, Validation & Analysis",
    "ការរក ផ្ទៀងផ្ទាត់ និងវិភាគ",
    "Auto detection, layered decoding, validators, entropy and troubleshooting.",
    "ការរកស្វ័យប្រវត្តិ ការឌីកូដច្រើនស្រទាប់ validator entropy និងការដោះស្រាយបញ្ហា។",
  ],
  "learning-and-references": [
    "cat_enc_refs",
    "Learning & References",
    "ការរៀន និងឯកសារយោង",
    "Searchable EN and KH references for encodings, Unicode, bases and security.",
    "ឯកសារយោងអង់គ្លេស និងខ្មែរអំពីការអ៊ិនកូដ Unicode គោលលេខ និងសុវត្ថិភាព។",
  ],
};

const plainQuote = (v) => "'" + String(v).replaceAll("'", "''") + "'";
/** Quotes a SQL literal; a Flyway placeholder opener is split so it is never interpreted. */
const quote = (v) => String(v).split("${").map(plainQuote).join(" || '$' || '{' || ");
const escapeFlyway = quote;
const uid = (v) => {
  const h = createHash("sha256").update(`shadowtools:encoding:${v}`).digest("hex");
  return quote(`${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`);
};

const reserved = new Set();
for (const f of readdirSync(migDir)) {
  if (!/^V(5[6-9]|6\d)__/.test(f) || f.startsWith("V62__")) continue;
  for (const m of read(`../../backend/src/main/resources/db/migration/${f}`).matchAll(/'([a-z0-9][a-z0-9-]+)'/g)) reserved.add(m[1]);
}
const dbGroup = (slug) => (reserved.has(slug) ? `encoding-${slug}` : slug);
const label = (name) => name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());

function definitionJson(slug, tool, isFile) {
  const options = tool.options.map((opt) => {
    const d = docs.optionDescription(opt);
    const l = opt.label ? [opt.label[0], opt.label[1]] : [label(opt.name), label(opt.name)];
    const { desc, label: _l, ...rest } = opt;
    return {
      ...rest,
      label: l[0],
      labelKh: l[1],
      description: d.en,
      descriptionKh: d.kh,
      ...(opt.options
        ? { options: opt.options.map((o) => ({ value: o.value, label: o.label ?? o.value, labelKh: o.label ?? o.value })) }
        : {}),
    };
  });
  const examples = tool.files
    ? []
    : tool.samples.map((s, i) => ({
        label: i === 0 ? "Basic example" : "Advanced example",
        labelKh: i === 0 ? "ឧទាហរណ៍មូលដ្ឋាន" : "ឧទាហរណ៍កម្រិតខ្ពស់",
        text: s.input ?? "",
        options: { ...(s.input !== undefined ? { input: s.input } : {}), ...(s.options ?? {}) },
      }));
  return JSON.stringify({ files: tool.files ?? null, options, output: isFile ? "file" : "text", workspace: { examples } });
}

const sql = [
  "-- V62: Encoding & Decoding under Developer Tools (existing `encoding` subcategory, 12 groups).",
  "-- Group slugs that collide with other families get the encoding- prefix (tool_categories.slug is globally unique).",
  "-- Old tools (base64-encoder, url-encoder ...) stay in place and keep working; see docs/ENCODING_TOOLS.md.",
  "-- JWT, JWS and JWE tools are owned by the JWT Tools subcategory and are not seeded here.",
];
const total = manifest.tools.length;
sql.push(`UPDATE tool_categories SET name = 'Encoding & Decoding', planned_tools = ${total},
    description = 'Encode, decode, convert, inspect and validate Base-N, URL, HTML, Unicode, numbers, files, compression and protocol data in your browser.',
    seo_title = 'Encoding & Decoding Tools - Free Online Converters',
    seo_description = 'Base64, URL, HTML, Unicode, hex, compression and protocol encoders and decoders that run in your browser.'
WHERE slug = 'encoding';`);
sql.push(`UPDATE category_translations SET name = 'Encoding & Decoding',
    description = 'Encode, decode, convert, inspect and validate Base-N, URL, HTML, Unicode, numbers, files, compression and protocol data in your browser.',
    seo_title = 'Encoding & Decoding', seo_description = 'Base64, URL, HTML, Unicode, hex, compression and protocol encoders and decoders in your browser.', needs_review = FALSE
WHERE locale = 'en' AND category_id = (SELECT id FROM tool_categories WHERE slug = 'encoding');`);
sql.push(`UPDATE category_translations SET name = 'អ៊ិនកូដ និងឌីកូដ',
    description = 'អ៊ិនកូដ ឌីកូដ បម្លែង ពិនិត្យ និងផ្ទៀងផ្ទាត់ Base-N URL HTML Unicode លេខ ឯកសារ ការបង្ហាប់ និង protocol ក្នុងកម្មវិធីរុករក។',
    seo_title = 'អ៊ិនកូដ និងឌីកូដ', seo_description = 'ឧបករណ៍អ៊ិនកូដ និងឌីកូដ Base64 URL HTML Unicode hex ការបង្ហាប់ និង protocol ក្នុងកម្មវិធីរុករក។', needs_review = FALSE
WHERE locale = 'kh' AND category_id = (SELECT id FROM tool_categories WHERE slug = 'encoding');`);

const groups = [...new Map(manifest.tools.map((t) => [t.groupSlug, t.group]))];
for (const [i, [gs, enName]] of groups.entries()) {
  const [code, , khName, enDesc, khDesc] = GROUPS[gs];
  assert.ok(code.length <= 40);
  const slug = dbGroup(gs);
  const s = quote(slug);
  const count = manifest.tools.filter((t) => t.groupSlug === gs).length;
  sql.push(`INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT ${uid(slug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(enName)}, ${s}, 'Binary', ${quote(enDesc)}, ${i + 1}, 'ACTIVE', ${count}, 2, FALSE, ${quote(enName)}, ${quote(enDesc)}, ${quote(enDesc)}, p.id
FROM tool_categories p WHERE p.slug = 'encoding' AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = ${s});`);
  for (const [locale, name, desc] of [
    ["en", enName, enDesc],
    ["kh", khName, khDesc],
  ]) {
    sql.push(`INSERT INTO category_translations (id, version, created_at, category_id, locale, name, description, seo_title, seo_description, intro_content, needs_review)
SELECT ${uid(`${slug}:${locale}`)}, 0, CURRENT_TIMESTAMP, c.id, ${quote(locale)}, ${quote(name)}, ${quote(desc)}, ${quote(name)}, ${quote(desc)}, ${quote(desc)}, FALSE
FROM tool_categories c WHERE c.slug = ${s} AND NOT EXISTS (SELECT 1 FROM category_translations t WHERE t.category_id = c.id AND t.locale = ${quote(locale)});`);
  }
}

const upsertTranslations = (slug, name, nameKh, enDesc, khDesc) => {
  for (const [locale, n, d] of [
    ["en", name, enDesc],
    ["kh", nameKh, khDesc],
  ]) {
    sql.push(`UPDATE tool_translations SET name = ${quote(n)}, short_description = ${quote(d)}, needs_review = FALSE
WHERE locale = ${quote(locale)} AND tool_id = (SELECT id FROM tool_definitions WHERE slug = ${quote(slug)});`);
  }
};

let created = 0;
let linked = 0;
let updated = 0;
for (const item of manifest.tools) {
  if (item.reuse && item.reuse !== "existing") continue; // owned by another subcategory (JWT Tools)
  const slug = item.slug;
  const group = dbGroup(item.groupSlug);
  const tool = ENCODING_TOOLS[slug];
  assert.ok(tool, `Missing engine for ${slug}`);
  const doc = docs.ENCODING_DOCS.find((d) => d.slug === slug);
  assert.ok(doc, `Missing doc for ${slug}`);
  const sample = await tool.run(out.sampleInput(tool.samples[0]));
  const isFile = sample && sample.constructor && sample.constructor.name === "FileOut";
  const defExpr = escapeFlyway(definitionJson(slug, tool, isFile));
  const enDesc = tool.desc[0].slice(0, 240);
  const khDesc = tool.desc[1].slice(0, 240);
  const status = client.has(slug) ? "READY" : "ENGINE_UNAVAILABLE";
  if (item.reuse === "existing") {
    sql.push(`UPDATE tool_definitions SET strategy = 'CLIENT_SIDE', status = ${quote(status)}, engine = NULL, engine_code = ${quote(slug)}, name = ${quote(item.name)},
    short_description = ${quote(enDesc)}, definition_json = ${defExpr}
WHERE slug = ${quote(slug)};`);
    upsertTranslations(slug, item.name, tool.nameKh, enDesc, khDesc);
    sql.push(`INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT ${uid(`link:${slug}:${group}`)}, 0, CURRENT_TIMESTAMP, t.id, g.id, ${item.order}
FROM tool_definitions t, tool_categories g
WHERE t.slug = ${quote(slug)} AND g.slug = ${quote(group)}
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);`);
    linked += 1;
    continue;
  }
  const code = `enc_${String(++created).padStart(3, "0")}`;
  sql.push(`INSERT INTO tool_definitions (id, version, created_at, code, name, slug, short_description, strategy, engine, status, active, sort_order, version_label, seo_title, seo_description, keywords, definition_json, enabled, published, archived, new_flag, popular_flag, featured, icon, engine_code, category_id, subcategory_id, group_id)
SELECT ${uid(slug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(item.name)}, ${quote(slug)}, ${quote(enDesc)}, 'CLIENT_SIDE', NULL, ${quote(status)}, TRUE, ${item.order}, '1.0.0', ${quote(item.name)}, ${quote(enDesc)}, 'encoding', ${defExpr}, TRUE, TRUE, FALSE, TRUE, FALSE, FALSE, 'Binary', ${quote(slug)}, d.id, s.id, g.id
FROM tool_categories d, tool_categories s, tool_categories g
WHERE d.slug = 'developer-tools' AND s.slug = 'encoding' AND s.parent_id = d.id AND g.slug = ${quote(group)} AND g.parent_id = s.id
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
  updated += 0;
}

// Legacy encoding tools from V56 keep their rows and URLs; they are placed in the Base group so none is ungrouped.
[
  "base64-encoder",
  "base64-decoder",
  "base64-to-json",
  "json-to-base64",
  "url-encoder",
  "url-decoder",
  "json-to-url-parameters",
  "url-parameters-to-json",
].forEach((slug, i) => {
  sql.push(`UPDATE tool_definitions SET group_id = (SELECT id FROM tool_categories WHERE slug = ${quote(dbGroup("base-encoding-and-decoding"))}), sort_order = ${301 + i}
WHERE slug = ${quote(slug)} AND group_id IS NULL;`);
});

writeFileSync(new URL("../../backend/src/main/resources/db/migration/V62__encoding.sql", import.meta.url), sql.join("\n\n") + "\n", "utf8");
console.log(`Generated V62__encoding.sql: ${created} new tools, ${linked} existing linked and refreshed.`);
