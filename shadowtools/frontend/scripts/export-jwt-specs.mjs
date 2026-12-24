/* Generates the portable Flyway migration V64__jwt_tools.sql (JWT Tools subcategory, 13 groups, tools) from the manifest, engine specs and docs. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { loadJwtTsBundle } from "./load-jwt-ts.mjs";

const { jwt, docs, labels } = await loadJwtTsBundle({
  jwt: "@/tools/client/jwt/index.ts",
  docs: "@/tools/docs/jwt/index.ts",
  labels: "@/tools/client/jwt/core/labels.ts",
});
const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");
const manifest = JSON.parse(read("../../../docs/jwt-tools-manifest.json"));
const client = new Set(JSON.parse(read("../src/tools/client-manifest.json")));
const { JWT_TOOLS } = jwt;

const SUB = [
  "cat_jwt",
  "JWT Tools",
  "ឧបករណ៍ JWT",
  "Decode, verify, sign, encrypt and inspect JWT, JWS, JWE, JWK and OAuth tokens in your browser. Decoding is not verifying.",
  "ឌិកូដ ផ្ទៀងផ្ទាត់ ចុះហត្ថលេខា អ៊ិនគ្រីប និងពិនិត្យ JWT JWS JWE JWK និង OAuth token ក្នុងកម្មវិធីរុករក។ ការឌិកូដមិនមែនជាការផ្ទៀងផ្ទាត់ទេ។",
];
const GROUPS = {
  "jwt-encoding-and-decoding": [
    "cat_jwt_codec",
    "JWT Encoding & Decoding",
    "ការអ៊ិនកូដ និងឌិកូដ JWT",
    "Build, decode and inspect JWTs. Decoding never verifies a signature.",
    "បង្កើត ឌិកូដ និងពិនិត្យ JWT។ ការឌិកូដមិនផ្ទៀងផ្ទាត់ហត្ថលេខាទេ។",
  ],
  "jwt-validation-and-verification": [
    "cat_jwt_verify",
    "JWT Validation & Verification",
    "ការផ្ទៀងផ្ទាត់ JWT",
    "Verify signatures with an algorithm allow-list and validate every claim.",
    "ផ្ទៀងផ្ទាត់ហត្ថលេខាដោយបញ្ជីក្បួនដោះស្រាយដែលអនុញ្ញាត និងត្រួតពិនិត្យ claims ទាំងអស់។",
  ],
  "jwt-signing-algorithms": [
    "cat_jwt_algs",
    "JWT Signing Algorithms",
    "ក្បួនដោះស្រាយចុះហត្ថលេខា JWT",
    "HS, RS, PS, ES, ES256K and EdDSA generators, validators and comparisons.",
    "ឧបករណ៍បង្កើត និងផ្ទៀងផ្ទាត់ HS RS PS ES ES256K និង EdDSA។",
  ],
  "jwt-claims-and-token-management": [
    "cat_jwt_claims",
    "JWT Claims & Token Management",
    "Claims និងការគ្រប់គ្រង JWT",
    "Claims builders, access, refresh and ID tokens, expiry and lifecycle simulators.",
    "ឧបករណ៍បង្កើត claims access refresh និង ID token ការផុតកំណត់ និងការក្លែងធ្វើវដ្តជីវិត។",
  ],
  "jws-json-web-signature": [
    "cat_jwt_jws",
    "JWS (JSON Web Signature)",
    "JWS (JSON Web Signature)",
    "Compact, flattened and general JWS, detached payloads and multiple signatures.",
    "JWS ទម្រង់ compact flattened និង general payload ដាច់ដោយឡែក និងហត្ថលេខាច្រើន។",
  ],
  "jwe-json-web-encryption": [
    "cat_jwt_jwe",
    "JWE (JSON Web Encryption)",
    "JWE (JSON Web Encryption)",
    "Encrypt and decrypt with RSA-OAEP, AES key wrap, ECDH-ES, PBES2 and direct keys.",
    "អ៊ិនគ្រីប និងឌិគ្រីបដោយ RSA-OAEP AES key wrap ECDH-ES PBES2 និងកូនសោផ្ទាល់។",
  ],
  "jwk-and-jwks-management": [
    "cat_jwt_jwk",
    "JWK & JWKS Management",
    "ការគ្រប់គ្រង JWK និង JWKS",
    "Generate, validate, convert and rotate JSON Web Keys and key sets.",
    "បង្កើត ផ្ទៀងផ្ទាត់ បម្លែង និងបង្វិល JSON Web Key និងសំណុំកូនសោ។",
  ],
  "keys-and-secrets": [
    "cat_jwt_keys",
    "Keys & Secrets",
    "កូនសោ និងសម្ងាត់",
    "Secret and key-pair generators, strength analysis and key extraction.",
    "ឧបករណ៍បង្កើតសម្ងាត់ និងគូកូនសោ ការវិភាគកម្លាំង និងការស្រង់កូនសោ។",
  ],
  "oauth2-and-openid-connect": [
    "cat_jwt_oauth",
    "OAuth 2.0 & OpenID Connect",
    "OAuth 2.0 និង OpenID Connect",
    "Request builders, PKCE, token inspectors and flow simulators on a fake in-memory server.",
    "ឧបករណ៍បង្កើតសំណើ PKCE ពិនិត្យ token និងក្លែងធ្វើលំហូរលើម៉ាស៊ីនមេក្លែង។",
  ],
  "jwt-security-and-analysis": [
    "cat_jwt_sec",
    "JWT Security & Analysis",
    "សុវត្ថិភាព និងការវិភាគ JWT",
    "Attack-surface analysis: alg none, algorithm confusion, weak secrets, replay and more.",
    "ការវិភាគផ្ទៃវាយប្រហារ៖ alg none ការច្រលំក្បួន សម្ងាត់ខ្សោយ replay និងច្រើនទៀត។",
  ],
  "integration-and-configuration": [
    "cat_jwt_integ",
    "Integration & Configuration",
    "ការរួមបញ្ចូល និងការកំណត់រចនាសម្ព័ន្ធ",
    "Injection-safe code and configuration generators for Spring, Node, Django, Go, Nginx and more.",
    "ឧបករណ៍បង្កើតកូដ និងការកំណត់រចនាសម្ព័ន្ធសុវត្ថិភាពសម្រាប់ Spring Node Django Go Nginx និងផ្សេងទៀត។",
  ],
  "testing-and-diagnostics": [
    "cat_jwt_test",
    "Testing & Diagnostics",
    "ការសាកល្បង និងការវិនិច្ឆ័យ",
    "Fake tokens, test servers and diagnostics that run entirely in memory.",
    "token ក្លែង ម៉ាស៊ីនមេសាកល្បង និងការវិនិច្ឆ័យដែលដំណើរការក្នុងអង្គចងចាំទាំងស្រុង។",
  ],
  "learning-and-references": [
    "cat_jwt_refs",
    "Learning & References",
    "ការរៀន និងឯកសារយោង",
    "Searchable EN and KH references for JWT, JWS, JWE, JWK and OAuth.",
    "ឯកសារយោងអង់គ្លេស និងខ្មែរដែលស្វែងរកបានអំពី JWT JWS JWE JWK និង OAuth។",
  ],
};
/** Group slugs are globally unique in tool_categories: generic ones get the jwt- prefix. */
const dbGroup = (slug) => (/^(jw|oauth)/.test(slug) && slug !== "oauth2-and-openid-connect" ? slug : `jwt-${slug}`);

const plainQuote = (v) => "'" + String(v).replaceAll("'", "''") + "'";
/** Quotes a SQL literal; a Flyway placeholder opener is split so it is never interpreted. */
const quote = (v) => String(v).split("${").map(plainQuote).join(" || '$' || '{' || ");
const uid = (v) => {
  const h = createHash("sha256").update(`shadowtools:jwt:${v}`).digest("hex");
  return quote(`${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`);
};

const encoding = JSON.parse(read("../../../docs/encoding-tools-manifest.json"));
const crypto = JSON.parse(read("../../../docs/crypto-tools-manifest.json"));
const extras = manifest.encodingCompanions.map((slug) => {
  const item = encoding.tools.find((row) => row.slug === slug && row.reuse === "jwt-tools");
  assert.ok(item, `Missing Encoding manifest entry for ${slug}`);
  return { ...item, encodingPrimary: true };
});

const label = (name) => name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
function definitionJson(tool) {
  const options = tool.options.map((opt) => {
    const [l, lKh] = labels.labelOf(opt);
    const help = labels.helpOf(opt);
    const { label: _l, help: _h, ...rest } = opt;
    return {
      ...rest,
      label: l || label(opt.name),
      labelKh: lKh || l,
      description: help[0],
      descriptionKh: help[1],
      ...(opt.options
        ? { options: opt.options.map((o) => ({ value: o.value, label: o.label ?? o.value, labelKh: o.labelKh ?? o.label ?? o.value })) }
        : {}),
    };
  });
  const examples = tool.samples.map((s, i) => ({
    label: i === 0 ? "Basic example" : "Advanced example",
    labelKh: i === 0 ? "ឧទាហរណ៍មូលដ្ឋាន" : "ឧទាហរណ៍កម្រិតខ្ពស់",
    text: "",
    options: s,
  }));
  return JSON.stringify({ files: null, options, output: "text", sensitive: true, workspace: { examples } });
}

const sql = [
  "-- V64: JWT Tools under Developer Tools (new `jwt-tools` subcategory, 13 groups). Generated by scripts/export-jwt-specs.mjs; do not edit by hand.",
  "-- Group slugs are globally unique in tool_categories, so generic group names carry the jwt- prefix.",
  "-- jwt-decoder and jwt-generator keep their rows and URLs: they are refreshed (new engines) and linked into the JWT groups.",
  "-- The Crypto-owned key generators are linked into Keys & Secrets after V63 seeds them.",
];
const total = manifest.tools.length;
const [subCode, subName, subKh, subDesc, subDescKh] = SUB;
sql.push(`INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT ${uid("jwt-tools")}, 0, CURRENT_TIMESTAMP, ${quote(subCode)}, ${quote(subName)}, 'jwt-tools', 'KeyRound', ${quote(subDesc)}, 90, 'ACTIVE', ${total}, 1, FALSE, ${quote(subName)}, ${quote(subDesc)}, ${quote(subDesc)}, p.id
FROM tool_categories p WHERE p.slug = 'developer-tools' AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = 'jwt-tools');`);
for (const [locale, name, desc] of [
  ["en", subName, subDesc],
  ["kh", subKh, subDescKh],
]) {
  sql.push(`INSERT INTO category_translations (id, version, created_at, category_id, locale, name, description, seo_title, seo_description, intro_content, needs_review)
SELECT ${uid(`jwt-tools:${locale}`)}, 0, CURRENT_TIMESTAMP, c.id, ${quote(locale)}, ${quote(name)}, ${quote(desc)}, ${quote(name)}, ${quote(desc)}, ${quote(desc)}, FALSE
FROM tool_categories c WHERE c.slug = 'jwt-tools' AND NOT EXISTS (SELECT 1 FROM category_translations t WHERE t.category_id = c.id AND t.locale = ${quote(locale)});`);
}

const groups = [...new Map(manifest.tools.map((t) => [t.groupSlug, t.group]))];
assert.equal(groups.length, 13);
for (const [i, [gs, enName]] of groups.entries()) {
  const [code, , khName, enDesc, khDesc] = GROUPS[gs];
  assert.ok(code.length <= 40);
  const slug = dbGroup(gs);
  const s = quote(slug);
  const count = manifest.tools.filter((t) => t.groupSlug === gs).length;
  sql.push(`INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT ${uid(slug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(enName)}, ${s}, 'KeyRound', ${quote(enDesc)}, ${i + 1}, 'ACTIVE', ${count}, 2, FALSE, ${quote(enName)}, ${quote(enDesc)}, ${quote(enDesc)}, p.id
FROM tool_categories p WHERE p.slug = 'jwt-tools' AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = ${s});`);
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
const link = (slug, group, order, subcategory = "jwt-tools") =>
  sql.push(`INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT ${uid(`link:${slug}:${group}`)}, 0, CURRENT_TIMESTAMP, t.id, g.id, ${order}
FROM tool_definitions t, tool_categories g JOIN tool_categories s ON s.id = g.parent_id
WHERE t.slug = ${quote(slug)} AND s.slug = ${quote(subcategory)} AND g.slug IN (${quote(group)}, ${quote(`${subcategory === "security-tools" ? "crypto" : subcategory}-${group}`)})
AND t.group_id IS DISTINCT FROM g.id
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);`);

let created = 0;
let linkedOnly = 0;
const items = [...manifest.tools, ...extras];
for (const item of items) {
  const slug = item.slug;
  const group = item.encodingPrimary ? item.groupSlug : dbGroup(item.groupSlug);
  if (item.reuse === "crypto-tools") {
    assert.ok(client.has(slug), `Missing shared engine for ${slug}`);
    link(slug, group, item.order);
    linkedOnly++;
    continue;
  }
  const tool = JWT_TOOLS[slug];
  assert.ok(tool, `Missing engine for ${slug}`);
  const doc = docs.JWT_DOCS.find((d) => d.slug === slug);
  assert.ok(doc, `Missing doc for ${slug}`);
  const enDesc = tool.overview[0].slice(0, 240);
  const khDesc = tool.overview[1].slice(0, 240);
  assert.ok(client.has(slug), `Missing client registration for ${slug}`);
  const status = "READY";
  const defExpr = quote(definitionJson(tool));
  if (item.reuse === "existing") {
    sql.push(`UPDATE tool_definitions SET strategy = 'CLIENT_SIDE', status = ${quote(status)}, engine = NULL, engine_code = ${quote(slug)}, name = ${quote(item.name)},
    short_description = ${quote(enDesc)}, definition_json = ${defExpr}
WHERE slug = ${quote(slug)};`);
    upsertTranslations(slug, item.name, tool.nameKh, enDesc, khDesc);
    link(slug, group, item.order);
    linkedOnly += 1;
    continue;
  }
  const code = `jwt_${String(++created).padStart(3, "0")}`;
  sql.push(`INSERT INTO tool_definitions (id, version, created_at, code, name, slug, short_description, strategy, engine, status, active, sort_order, version_label, seo_title, seo_description, keywords, definition_json, enabled, published, archived, new_flag, popular_flag, featured, icon, engine_code, category_id, subcategory_id, group_id)
SELECT ${uid(slug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(item.name)}, ${quote(slug)}, ${quote(enDesc)}, 'CLIENT_SIDE', NULL, ${quote(status)}, TRUE, ${item.order}, '1.0.0', ${quote(item.name)}, ${quote(enDesc)}, 'jwt', ${defExpr}, TRUE, TRUE, FALSE, TRUE, FALSE, FALSE, 'KeyRound', ${quote(slug)}, d.id, s.id, g.id
FROM tool_categories d, tool_categories s, tool_categories g
WHERE d.slug = 'developer-tools' AND s.slug = ${quote(item.encodingPrimary ? "encoding" : "jwt-tools")} AND s.parent_id = d.id
AND g.slug IN (${quote(group)}, ${quote(item.encodingPrimary ? `encoding-${group}` : group)}) AND g.parent_id = s.id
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

for (const sibling of [encoding, crypto]) {
  const family = sibling === encoding ? "encoding" : "crypto";
  for (const item of manifest.tools) {
    if (item.reuse || !item.alsoInManifests?.includes(family)) continue;
    const placement = sibling.tools.find(({ slug }) => item.slug === slug);
    assert.ok(placement, `Missing ${family} manifest entry for ${item.slug}`);
    link(item.slug, placement.groupSlug, placement.order, sibling.subcategory);
  }
}

writeFileSync(
  new URL("../../backend/src/main/resources/db/migration/V64__jwt_tools.sql", import.meta.url),
  sql.join("\n\n") + "\n",
  "utf8",
);
console.log(
  `Generated V64__jwt_tools.sql: ${created} new definitions, ${linkedOnly} links to existing definitions, ${extras.length} Encoding companions included.`,
);
