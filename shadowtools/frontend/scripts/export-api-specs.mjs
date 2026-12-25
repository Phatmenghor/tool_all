/* Generates the portable Flyway migration V69__api_tools.sql from docs/api-tools-manifest.json, engine specs and docs. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { loadApiTsBundle } from "./load-api-ts.mjs";

const dom = new JSDOM();
for (const k of ["document", "DOMParser", "XMLSerializer", "XPathResult", "Node"]) globalThis[k] = dom.window[k];

const { api, docs, fields, outMod } = await loadApiTsBundle({
  api: "@/tools/client/api/index.ts",
  docs: "@/tools/docs/api/index.ts",
  fields: "@/tools/client/api/core/fields.ts",
  outMod: "@/tools/docs/api/example-output.ts",
});

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");
const migDir = new URL("../../backend/src/main/resources/db/migration/", import.meta.url);
const manifest = JSON.parse(read("../../../docs/api-tools-manifest.json"));
const client = new Set(JSON.parse(read("../src/tools/client-manifest.json")));
const { API_TOOLS } = api;

const GROUPS = {
  "api-request-and-testing": [
    "cat_api_req",
    "API Request & Testing",
    "សំណើ និងការសាកល្បង API",
    "Build, send, validate, compare, replay and chain HTTP API requests and responses directly in your browser.",
    "បង្កើត ផ្ញើ ផ្ទៀងផ្ទាត់ ប្រៀបធៀប បញ្ជូនឡើងវិញ និងភ្ជាប់សំណើ និងការឆ្លើយតប HTTP API ដោយផ្ទាល់ក្នុងកម្មវិធីរុករក។",
  ],
  "http-tools": [
    "cat_api_http",
    "HTTP Tools",
    "ឧបករណ៍ HTTP",
    "Parse, build and check HTTP headers, cookies, status codes, caching, redirects, ranges and content negotiation.",
    "ញែក បង្កើត និងពិនិត្យក្បាល HTTP ខូគី កូដស្ថានភាព ការ cache ការបញ្ជូនបន្ត ជួរ និងការចរចាខ្លឹមសារ។",
  ],
  "curl-tools": [
    "cat_api_curl",
    "cURL Tools",
    "ឧបករណ៍ cURL",
    "Parse, format and validate cURL commands and convert between cURL and 20+ languages, Postman, OpenAPI and Wget.",
    "ញែក រៀបចំទម្រង់ និងផ្ទៀងផ្ទាត់ពាក្យបញ្ជា cURL និងបម្លែងរវាង cURL និង 20+ ភាសា Postman OpenAPI និង Wget។",
  ],
  "api-authentication-and-authorization": [
    "cat_api_auth",
    "API Authentication & Authorization",
    "ការផ្ទៀងផ្ទាត់ និងការអនុញ្ញាត API",
    "Build and inspect Basic, Bearer, API key, OAuth 1.0/2.0, PKCE, OIDC, HMAC, AWS SigV4, HTTP Message Signatures and mTLS.",
    "បង្កើត និងពិនិត្យ Basic Bearer API key OAuth 1.0/2.0 PKCE OIDC HMAC AWS SigV4 HTTP Message Signatures និង mTLS។",
  ],
  "openapi-and-swagger-tools": [
    "cat_api_oas",
    "OpenAPI & Swagger Tools",
    "ឧបករណ៍ OpenAPI និង Swagger",
    "Edit, validate, lint, diff, merge, split, bundle, convert and document OpenAPI 3.x and Swagger 2.0 specifications.",
    "កែសម្រួល ផ្ទៀងផ្ទាត់ lint ប្រៀបធៀប បញ្ចូលគ្នា បំបែក bundle បម្លែង និងចងក្រងឯកសារ OpenAPI 3.x និង Swagger 2.0។",
  ],
  "api-collection-and-workspace-tools": [
    "cat_api_col",
    "API Collection & Workspace Tools",
    "ឧបករណ៍បណ្ដុំ និងកន្លែងធ្វើការ API",
    "View, validate, merge, split and convert Postman, Insomnia, Bruno, Thunder Client and .http collections.",
    "មើល ផ្ទៀងផ្ទាត់ បញ្ចូលគ្នា បំបែក និងបម្លែងបណ្ដុំ Postman Insomnia Bruno Thunder Client និងឯកសារ .http។",
  ],
  "rest-api-design-tools": [
    "cat_api_rest",
    "REST API Design Tools",
    "ឧបករណ៍រចនា REST API",
    "Design REST resources, CRUD routes, pagination, filtering, sorting, RFC 9457 Problem Details, HATEOAS and contracts.",
    "រចនាធនធាន REST ផ្លូវ CRUD ការបែងទំព័រ ការត្រង ការតម្រៀប RFC 9457 Problem Details HATEOAS និងកិច្ចសន្យា។",
  ],
  "graphql-tools": [
    "cat_api_gql",
    "GraphQL Tools",
    "ឧបករណ៍ GraphQL",
    "Build, format, validate, compare, mock and inspect GraphQL queries, mutations, subscriptions and SDL schemas.",
    "បង្កើត រៀបចំ ផ្ទៀងផ្ទាត់ ប្រៀបធៀប mock និងពិនិត្យសំណួរ mutation subscription និង schema SDL របស់ GraphQL។",
  ],
  "soap-and-xml-api-tools": [
    "cat_api_soap",
    "SOAP & XML API Tools",
    "ឧបករណ៍ SOAP និង XML API",
    "Build, validate and test SOAP 1.1/1.2 envelopes, WSDL operations, XML-RPC and JSON-RPC requests.",
    "បង្កើត ផ្ទៀងផ្ទាត់ និងសាកល្បង envelope SOAP 1.1/1.2 ប្រតិបត្តិការ WSDL សំណើ XML-RPC និង JSON-RPC។",
  ],
  "webhook-tools": [
    "cat_api_hook",
    "Webhook Tools",
    "ឧបករណ៍ Webhook",
    "Build, sign, verify, simulate and locally inspect GitHub, GitLab, Stripe, Discord, Slack and generic webhooks.",
    "បង្កើត ចុះហត្ថលេខា ផ្ទៀងផ្ទាត់ ក្លែងធ្វើ និងត្រួតពិនិត្យក្នុងម៉ាស៊ីននូវ webhook GitHub GitLab Stripe Discord Slack និងទូទៅ។",
  ],
  "websocket-and-real-time-api-tools": [
    "cat_api_rt",
    "WebSocket & Real-Time API Tools",
    "ឧបករណ៍ WebSocket និង Real-Time API",
    "Connect to WebSocket and SSE streams and inspect Socket.IO, STOMP and MQTT-over-WebSocket frames.",
    "ភ្ជាប់ទៅ WebSocket និង SSE និងពិនិត្យស៊ុម Socket.IO STOMP និង MQTT លើ WebSocket។",
  ],
  "grpc-and-protocol-buffers": [
    "cat_api_grpc",
    "gRPC & Protocol Buffers",
    "gRPC និង Protocol Buffers",
    "Edit, validate, compare and encode .proto schemas, gRPC-Web calls, metadata and grpcurl commands.",
    "កែសម្រួល ផ្ទៀងផ្ទាត់ ប្រៀបធៀប និងអ៊ិនកូដ schema .proto ការហៅ gRPC-Web metadata និងពាក្យបញ្ជា grpcurl។",
  ],
  "mock-api-and-test-data-tools": [
    "cat_api_mock",
    "Mock API & Test Data Tools",
    "ឧបករណ៍ Mock API និងទិន្នន័យសាកល្បង",
    "Generate mock REST/GraphQL/SOAP definitions, server scaffolds and in-memory delay, timeout and rate-limit simulations.",
    "បង្កើតនិយមន័យ mock REST/GraphQL/SOAP គ្រោងម៉ាស៊ីនមេ និងការក្លែងធ្វើការពន្យារ ផុតពេល និងដែនកំណត់អត្រាក្នុងអង្គចងចាំ។",
  ],
  "api-schema-and-data-validation": [
    "cat_api_schema",
    "API Schema & Data Validation",
    "Schema API និងការផ្ទៀងផ្ទាត់ទិន្នន័យ",
    "Validate payloads with JSON Schema, detect contract breaking changes, extract via JSONPath/XPath and mask sensitive fields.",
    "ផ្ទៀងផ្ទាត់ payload ដោយ JSON Schema រកការផ្លាស់ប្ដូរបំបែកកិច្ចសន្យា ស្រង់ដោយ JSONPath/XPath និងបិទបាំងវាលរសើប។",
  ],
  "api-security-tools": [
    "cat_api_sec",
    "API Security Tools",
    "ឧបករណ៍សុវត្ថិភាព API",
    "Check security headers, CORS, rate limits, TLS certificates, signatures, disclosure risks and OWASP API Top 10.",
    "ពិនិត្យក្បាលសុវត្ថិភាព CORS ដែនកំណត់អត្រា វិញ្ញាបនបត្រ TLS ហត្ថលេខា ហានិភ័យលេចធ្លាយ និង OWASP API Top 10។",
  ],
  "api-performance-and-monitoring": [
    "cat_api_perf",
    "API Performance & Monitoring",
    "ដំណើរការ និងការតាមដាន API",
    "Calculate latency, throughput, SLA, backoff and capacity, and generate k6, JMeter, Locust, probe and retry configs.",
    "គណនាភាពយឺត throughput SLA backoff និងសមត្ថភាព ហើយបង្កើតការកំណត់ k6 JMeter Locust probe និង retry។",
  ],
  "api-gateway-and-integration": [
    "cat_api_gw",
    "API Gateway & Integration",
    "API Gateway និងការរួមបញ្ចូល",
    "Generate routes, load balancing, caching, rate limits, auth, retries, CORS, logging and health checks for major gateways.",
    "បង្កើត route load balancing cache rate limit auth retry CORS logging និង health check សម្រាប់ gateway សំខាន់ៗ។",
  ],
  "api-code-generators": [
    "cat_api_code",
    "API Code Generators",
    "កម្មវិធីបង្កើតកូដ API",
    "Generate idiomatic, injection-safe API clients, servers, DTOs and middleware for Java, Spring, JS/TS, Python, Go, Rust and more.",
    "បង្កើត API client, server, DTO និង middleware ត្រឹមត្រូវ និងសុវត្ថិភាពសម្រាប់ Java Spring JS/TS Python Go Rust និងច្រើនទៀត។",
  ],
  "api-testing-and-automation": [
    "cat_api_test",
    "API Testing & Automation",
    "ការសាកល្បង និងស្វ័យប្រវត្តិកម្ម API",
    "Generate API test suites and scripts for JUnit, REST Assured, MockMvc, Playwright, Cypress, Jest, Pytest, Pact, WireMock and Newman.",
    "បង្កើតសំណុំតេស្ត និងស្គ្រីប API សម្រាប់ JUnit REST Assured MockMvc Playwright Cypress Jest Pytest Pact WireMock និង Newman។",
  ],
  "api-documentation-tools": [
    "cat_api_doc",
    "API Documentation Tools",
    "ឧបករណ៍ឯកសារ API",
    "Generate, convert and lint Markdown, HTML, PDF, AsciiDoc and reStructuredText API references, changelogs and error tables.",
    "បង្កើត បម្លែង និងពិនិត្យឯកសារ API ជា Markdown HTML PDF AsciiDoc និង reStructuredText ព្រមទាំង changelog និងតារាងកំហុស។",
  ],
  "learning-and-references": [
    "cat_api_refs",
    "Learning & References",
    "ការរៀន និងឯកសារយោង",
    "Searchable offline EN and KH references for HTTP, REST, GraphQL, SOAP, gRPC, WebSockets, OpenAPI, security and design.",
    "ឯកសារយោងអង់គ្លេស និងខ្មែរក្រៅបណ្ដាញសម្រាប់ HTTP REST GraphQL SOAP gRPC WebSockets OpenAPI សុវត្ថិភាព និងការរចនា។",
  ],
};

// Existing JSON Schema tools in V51 (json-tools / json-schema): keep primary placement there, upgrade definition_json and link into API Tools.
const EXISTING_JSON_SCHEMA = new Set(["json-schema-editor", "json-schema-viewer", "json-schema-generator", "json-schema-validator"]);

const plainQuote = (v) => "'" + String(v).replaceAll("'", "''") + "'";
/** Quotes a SQL literal; a Flyway placeholder opener is split so it is never interpreted. */
const quote = (v) => String(v).split("${").map(plainQuote).join(" || '$' || '{' || ");
const uid = (v) => {
  const h = createHash("sha256").update(`shadowtools:api:${v}`).digest("hex");
  return quote(`${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`);
};

const reserved = new Set();
for (const f of readdirSync(migDir)) {
  if (!/^V(5[6-9]|6\d)__/.test(f) || f.startsWith("V69__")) continue;
  for (const m of read(`../../backend/src/main/resources/db/migration/${f}`).matchAll(/'([a-z0-9][a-z0-9-]+)'/g)) reserved.add(m[1]);
}
const dbGroup = (slug) => (reserved.has(slug) ? `api-${slug}` : slug);

function definitionJson(tool, isFile) {
  const options = tool.options.map((opt) => {
    const d = fields.optionDescription(opt);
    assert.ok(d, `Option ${opt.name} lacks description`);
    const l = fields.optionLabel(opt);
    const { desc: _d, label: _l, ...rest } = opt;
    return {
      ...rest,
      label: l[0],
      labelKh: l[1],
      description: d[0],
      descriptionKh: d[1],
      ...(opt.options
        ? { options: opt.options.map((o) => ({ value: o.value, label: o.label ?? o.value, labelKh: o.label ?? o.value })) }
        : {}),
    };
  });
  const examples = tool.samples.map((s, i) => ({
    label: i === 0 ? "Basic example" : "Advanced example",
    labelKh: i === 0 ? "ឧទាហរណ៍មូលដ្ឋាន" : "ឧទាហរណ៍កម្រិតខ្ពស់",
    text: s.input ?? "",
    options: { ...(s.input !== undefined ? { input: s.input } : {}), ...(s.options ?? {}) },
  }));
  return JSON.stringify({ files: null, options, output: isFile ? "file" : "text", workspace: { examples } });
}

const sql = [
  "-- V69: API Tools under Developer Tools (existing `api-tools` subcategory, 21 groups, 579 manifest tools).",
  "-- Group slugs that collide with other families get the api- prefix (tool_categories.slug is globally unique).",
  "-- The 7 legacy json-to-* tools already in api-tools stay in place with their URLs and are placed into matching groups.",
  "-- The 4 existing json-schema-* tools keep their primary placement in json-tools/json-schema and are linked into api-schema-and-data-validation.",
  "-- The 10 alsoInManifests tools (owned by XML, Encoding, Crypto, JWT) are linked into API Tools via tool_category_links.",
];

const total = manifest.tools.length;
sql.push(`UPDATE tool_categories SET name = 'API Tools', planned_tools = ${total},
    description = 'Build, test, inspect, convert, secure, mock and document REST, HTTP, cURL, OpenAPI, GraphQL, SOAP, Webhook, WebSocket and gRPC APIs in your browser.',
    seo_title = 'API Tools - Free Online REST, cURL, OpenAPI, GraphQL & gRPC Tools',
    seo_description = 'Free browser-based API request testers, cURL converters, OpenAPI validators, GraphQL/SOAP/gRPC tools, mocks and gateway generators.'
WHERE slug = 'api-tools';`);
sql.push(`UPDATE category_translations SET name = 'API Tools',
    description = 'Build, test, inspect, convert, secure, mock and document REST, HTTP, cURL, OpenAPI, GraphQL, SOAP, Webhook, WebSocket and gRPC APIs in your browser.',
    seo_title = 'API Tools', seo_description = 'Browser-based REST, cURL, OpenAPI, GraphQL, SOAP, Webhook, WebSocket and gRPC developer tools.', needs_review = FALSE
WHERE locale = 'en' AND category_id = (SELECT id FROM tool_categories WHERE slug = 'api-tools');`);
sql.push(`UPDATE category_translations SET name = 'ឧបករណ៍ API',
    description = 'បង្កើត សាកល្បង ពិនិត្យ បម្លែង ការពារ mock និងចងក្រងឯកសារ REST HTTP cURL OpenAPI GraphQL SOAP Webhook WebSocket និង gRPC API ក្នុងកម្មវិធីរុករក។',
    seo_title = 'ឧបករណ៍ API', seo_description = 'ឧបករណ៍ API ក្នុងកម្មវិធីរុករកសម្រាប់ REST cURL OpenAPI GraphQL SOAP Webhook WebSocket និង gRPC។', needs_review = FALSE
WHERE locale = 'kh' AND category_id = (SELECT id FROM tool_categories WHERE slug = 'api-tools');`);

const groups = [...new Map(manifest.tools.map((t) => [t.groupSlug, t.group]))];
for (const [i, [gs, enName]] of groups.entries()) {
  const [code, , khName, enDesc, khDesc] = GROUPS[gs];
  assert.ok(code.length <= 40, `code too long: ${code}`);
  const slug = dbGroup(gs);
  const s = quote(slug);
  const count = manifest.tools.filter((t) => t.groupSlug === gs).length;
  sql.push(`INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT ${uid(slug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(enName)}, ${s}, 'Globe', ${quote(enDesc)}, ${i + 1}, 'ACTIVE', ${count}, 2, FALSE, ${quote(enName)}, ${quote(enDesc)}, ${quote(enDesc)}, p.id
FROM tool_categories p WHERE p.slug = 'api-tools' AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = ${s});`);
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

const linkToGroup = (slug, group, order) => {
  sql.push(`INSERT INTO tool_category_links (id, version, created_at, tool_id, category_id, sort_order)
SELECT ${uid(`link:${slug}:${group}`)}, 0, CURRENT_TIMESTAMP, t.id, g.id, ${order}
FROM tool_definitions t, tool_categories g
WHERE t.slug = ${quote(slug)} AND g.slug = ${quote(group)}
AND NOT EXISTS (SELECT 1 FROM tool_category_links l WHERE l.tool_id = t.id AND l.category_id = g.id);`);
};

let created = 0;
let linkedExternal = 0;
let linkedExisting = 0;
const docBySlug = new Map(docs.API_DOCS.map((d) => [d.slug, d]));

try {
  for (const item of manifest.tools) {
    const slug = item.slug;
    const group = dbGroup(item.groupSlug);
    if (item.alsoInManifests && item.alsoInManifests.length) {
      linkToGroup(slug, group, item.order);
      linkedExternal++;
      continue;
    }
    const tool = API_TOOLS[slug];
    assert.ok(tool, `Missing engine for ${slug}`);
    assert.ok(docBySlug.has(slug), `Missing doc for ${slug}`);
    const defaults = Object.fromEntries(tool.options.filter((o) => o.default !== undefined).map((o) => [o.name, o.default]));
    const sample = tool.samples[0];
    const sampleRes = await tool.run({
      text: sample.input ?? "",
      options: { ...defaults, ...(sample.options ?? {}), ...(sample.input !== undefined ? { input: sample.input } : {}) },
    });
    const isFile = Boolean(sampleRes && sampleRes.constructor && sampleRes.constructor.name === "FileOut");
    const defExpr = quote(definitionJson(tool, isFile));
    const enDesc = tool.desc[0].slice(0, 240);
    const khDesc = tool.desc[1].slice(0, 240);
    const status = client.has(slug) ? "READY" : "ENGINE_UNAVAILABLE";

    if (EXISTING_JSON_SCHEMA.has(slug)) {
      sql.push(`UPDATE tool_definitions SET strategy = 'CLIENT_SIDE', status = ${quote(status)}, engine = NULL, engine_code = ${quote(slug)}, name = ${quote(item.name)},
    short_description = ${quote(enDesc)}, definition_json = ${defExpr}
WHERE slug = ${quote(slug)};`);
      upsertTranslations(slug, item.name, tool.nameKh, enDesc, khDesc);
      linkToGroup(slug, group, item.order);
      linkedExisting++;
      continue;
    }

    const code = `api_${String(++created).padStart(3, "0")}`;
    sql.push(`INSERT INTO tool_definitions (id, version, created_at, code, name, slug, short_description, strategy, engine, status, active, sort_order, version_label, seo_title, seo_description, keywords, definition_json, enabled, published, archived, new_flag, popular_flag, featured, icon, engine_code, category_id, subcategory_id, group_id)
SELECT ${uid(slug)}, 0, CURRENT_TIMESTAMP, ${quote(code)}, ${quote(item.name)}, ${quote(slug)}, ${quote(enDesc)}, 'CLIENT_SIDE', NULL, ${quote(status)}, TRUE, ${item.order}, '1.0.0', ${quote(item.name)}, ${quote(enDesc)}, 'api', ${defExpr}, TRUE, TRUE, FALSE, TRUE, FALSE, FALSE, 'Globe', ${quote(slug)}, d.id, s.id, g.id
FROM tool_categories d, tool_categories s, tool_categories g
WHERE d.slug = 'developer-tools' AND s.slug = 'api-tools' AND s.parent_id = d.id AND g.slug = ${quote(group)} AND g.parent_id = s.id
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
} finally {
  dom.window.close();
}

// Place the 7 pre-existing legacy json-to-* tools in api-tools into their best matching groups (keep their slugs and URLs).
const LEGACY_GROUPS = [
  ["json-to-curl", "curl-tools"],
  ["json-to-form-data", "api-request-and-testing"],
  ["json-to-graphql", "graphql-tools"],
  ["json-to-html-form", "api-request-and-testing"],
  ["json-to-mock-api-response", "mock-api-and-test-data-tools"],
  ["json-to-mongodb-document", "api-schema-and-data-validation"],
  ["json-to-openapi", "openapi-and-swagger-tools"],
];
LEGACY_GROUPS.forEach(([slug, gs], i) => {
  sql.push(`UPDATE tool_definitions SET group_id = (SELECT id FROM tool_categories WHERE slug = ${quote(dbGroup(gs))}), sort_order = ${601 + i}
WHERE slug = ${quote(slug)} AND group_id IS NULL;`);
});

void outMod;
writeFileSync(
  new URL("../../backend/src/main/resources/db/migration/V69__api_tools.sql", import.meta.url),
  sql.join("\n\n") + "\n",
  "utf8",
);
console.log(
  `Generated V69__api_tools.sql: ${created} new tools, ${linkedExisting} existing JSON Schema linked/upgraded, ${linkedExternal} cross-family linked.`,
);
