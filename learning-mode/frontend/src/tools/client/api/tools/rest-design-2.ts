/* API Tools: REST API design (part 2: search, bulk, wrappers, status codes, problem details, idempotency, HATEOAS, contracts, analysis). */
import { stringify } from "yaml";
import {
  STATUS_TABLE,
  camel,
  checkConsistency,
  checkPath,
  collectionName,
  findingsText,
  isParamSeg,
  kebab,
  objectSchema,
  parseFields,
  parseRouteInput,
  pascal,
  resourceOf,
  singular,
  splitPath,
  statusInfo,
  type Finding,
  type RouteOp,
} from "../core/restdesign";
import { previewOf, isFailure, sendRequest, CORS_NOTE } from "../core/send";
import { parseAnyRequest, toCurl, setHeader, isPlaceholderTarget, PLACEHOLDER_NOTE, type RequestSpec } from "../core/request";
import {
  LIMITS,
  areaOpt,
  boolOpt,
  defineTool,
  fail,
  fromBoth,
  numOpt,
  out,
  parseJson,
  selectOpt,
  textOpt,
  type ApiToolMap,
  type Pair,
} from "../core/spec";

const RESOURCE = textOpt("resource", "users", [
  "Resource name in any spelling; it becomes a plural kebab-case collection.",
  "ឈ្មោះ resource ក្នុងការសរសេរណាមួយ វាក្លាយជាបណ្តុំ kebab-case ពហុវចនៈ។",
]);
const ROUTES_DESC: Pair = [
  'An OpenAPI document (JSON or YAML) or routes, one per line ("GET /users/{id}").',
  'ឯកសារ OpenAPI (JSON ឬ YAML) ឬផ្លូវ មួយបន្ទាត់ក្នុងមួយ ("GET /users/{id}")។',
];
const SAMPLE_SPEC = `openapi: 3.1.0
info: { title: Shop API, version: 1.0.0 }
servers: [{ url: https://api.example.com/v1 }]
security: [{ bearer: [] }]
components:
  securitySchemes: { bearer: { type: http, scheme: bearer } }
paths:
  /users:
    get:
      operationId: listUsers
      summary: List users
      tags: [users]
      parameters: [{ name: limit, in: query, schema: { type: integer } }, { name: cursor, in: query, schema: { type: string } }]
      responses:
        "200": { description: OK }
        "401": { description: No token, content: { application/problem+json: { schema: { type: object } } } }
        "429": { description: Slow down }
    post:
      operationId: createUser
      summary: Create user
      tags: [users]
      requestBody: { content: { application/json: { schema: { type: object } } } }
      responses:
        "201": { description: Created }
        "422": { description: Invalid, content: { application/problem+json: { schema: { type: object } } } }
  /users/{id}:
    get:
      operationId: getUser
      summary: Get user
      tags: [users]
      parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
      responses:
        "200": { description: OK }
        "404": { description: Missing }
    delete:
      operationId: deleteUser
      summary: Delete user
      tags: [users]
      parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
      responses:
        "204": { description: Deleted }
`;

/* ---------------------------------------------------------------- search */

export const escapeLike = (s: string): string => s.replace(/[\\%_]/g, (c) => "\\" + c);

const search = defineTool({
  nameKh: "ឧបករណ៍បង្កើត REST API Search Endpoint",
  desc: [
    "Designs a search endpoint for a resource: GET with `q` for simple search, POST /search for complex criteria, per-field matching, relevance score and highlights, with a safe SQL mapping that escapes LIKE wildcards.",
    "រចនា search endpoint សម្រាប់ resource៖ GET ជាមួយ `q` សម្រាប់ស្វែងរកធម្មតា POST /search សម្រាប់លក្ខខណ្ឌស្មុគស្មាញ ការផ្គូផ្គងតាមវាល ពិន្ទុទាក់ទង និងការគូសបញ្ជាក់ ជាមួយការ map SQL សុវត្ថិភាពដែល escape តួអក្សរជំនួស LIKE។",
  ],
  use: [
    "Use it to decide between a query-string search and a search body and to copy request/response shapes.",
    "ប្រើវាដើម្បីសម្រេចរវាងការស្វែងរក query-string និងខ្លឹមសារស្វែងរក ហើយចម្លងរូបរាងសំណើ/ចម្លើយ។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", "name, email, city", [
      "Searchable fields, separated by commas or new lines.",
      "វាលដែលអាចស្វែងរកបាន ញែកដោយក្បៀស ឬបន្ទាត់ថ្មី។",
    ]),
    RESOURCE,
    selectOpt("style", ["query", "post-body", "global"], "query", [
      "GET with q, POST /search with a body, or one global /search across resources.",
      "GET ជាមួយ q, POST /search ជាមួយខ្លឹមសារ ឬ /search សកលមួយលើ resource ជាច្រើន។",
    ]),
    numOpt("minLength", 2, 1, 10, ["Minimum query length enforced by the server.", "ប្រវែង query អប្បបរមាដែលម៉ាស៊ីនមេអនុវត្ត។"]),
    boolOpt("highlight", true, ["Include highlighted fragments in results.", "រួមបញ្ចូលបំណែកគូសបញ្ជាក់ក្នុងលទ្ធផល។"]),
  ],
  samples: [
    { input: "name, email, city" },
    { input: "title\nbody\ntags", options: { resource: "articles", style: "post-body", highlight: false, minLength: 3 } },
  ],
  limits: [
    "Contract design only; ranking quality depends on your search engine (SQL full text, Elasticsearch, Meilisearch ...).",
    "ការរចនាកិច្ចសន្យាតែប៉ុណ្ណោះ គុណភាពចំណាត់ថ្នាក់ពឹងលើម៉ាស៊ីនស្វែងរករបស់អ្នក។",
  ],
  related: ["rest-api-filtering-generator", "rest-api-pagination-generator", "rest-api-sorting-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const fields = text
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!fields.length) fail("MISSING_INPUT", ["Enter at least one searchable field.", "សូមបញ្ចូលវាលដែលអាចស្វែងរកបានយ៉ាងហោចណាស់មួយ។"]);
    for (const f of fields)
      if (!/^[A-Za-z_]\w{0,63}$/.test(f))
        fail("INVALID_FIELD", ['Field "{f}" is not a valid name.', 'វាល "{f}" មិនមែនជាឈ្មោះត្រឹមត្រូវទេ។'], { f: f.slice(0, 40) });
    const col = collectionName(o.str("resource", "users")!);
    const style = o.choice("style", ["query", "post-body", "global"], "query");
    const min = o.int("minLength", 2, 1, 10);
    const hl = o.bool("highlight", true);
    const hit = { id: 1, score: 0.87, ...(hl ? { highlights: { [fields[0]]: [`...<em>${"term"}</em>...`] } } : {}) };
    const req =
      style === "query"
        ? `GET /${col}?q=term&fields=${fields.slice(0, 2).join(",")}&limit=20`
        : style === "global"
          ? `GET /search?q=term&type=${col}&limit=20`
          : `POST /${col}/search\nContent-Type: application/json\n\n${JSON.stringify({ q: "term", fields: fields.slice(0, 2), filters: { status: ["active"] }, sort: [{ field: "_score", order: "desc" }], limit: 20 }, null, 2)}`;
    const where = fields
      .map((f, i) => `"${kebab(f).replace(/-/g, "_")}" ILIKE $1 ESCAPE '\\'${i < fields.length - 1 ? "" : ""}`)
      .join("\n   OR ");
    return out(
      `# Request\n${req}\n\n# Response 200\n${JSON.stringify({ data: [hit], meta: { query: "term", total: 1, took_ms: 12 } }, null, 2)}\n\n# Rules\n- q is required and at least ${min} characters, otherwise 400 (problem+json).\n- Search is read-only and safe: ${style === "post-body" ? "POST here is only a transport for a large body; say so in the docs and keep it cacheless" : "use GET so it can be cached and bookmarked"}.\n- Only the whitelisted fields can be searched: ${fields.join(", ")}.\n- Escape user text before LIKE: "50%_off" must become "${escapeLike("50%_off")}", then wrap with %...%.\n- Always paginate (Link headers) and cap limit.\n\n# SQL (bind parameters only)\nSELECT * FROM ${col.replace(/-/g, "_")}\n WHERE ${where}\n LIMIT $2;\n-- $1 = '%' || escaped_term || '%'\n`,
      "search-endpoint.txt",
      "text/plain",
      { fields: fields.length },
    );
  }),
});

/* ---------------------------------------------------------------- bulk */

const bulk = defineTool({
  nameKh: "ឧបករណ៍បង្កើតប្រតិបត្តិការ Bulk REST API",
  desc: [
    "Simulates a bulk operation (create, update or delete many items) and writes the exact response for atomic mode (all or nothing) and partial mode (207 Multi-Status with a result per item), including failing items you choose.",
    "ក្លែងធ្វើប្រតិបត្តិការ bulk (បង្កើត ធ្វើបច្ចុប្បន្នភាព ឬលុបធាតុច្រើន) ហើយសរសេរចម្លើយពិតប្រាកដសម្រាប់របៀប atomic (ទាំងអស់ ឬគ្មាន) និងរបៀប partial (207 Multi-Status មានលទ្ធផលក្នុងមួយធាតុ) រួមទាំងធាតុបរាជ័យដែលអ្នកជ្រើស។",
  ],
  use: [
    "Use it to document how a batch endpoint reports success and failure for each item.",
    "ប្រើវាដើម្បីចងក្រងឯកសាររបៀបដែល batch endpoint រាយការណ៍ជោគជ័យ និងបរាជ័យសម្រាប់ធាតុនីមួយៗ។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", '[{"name":"Sokha"},{"name":""},{"name":"Dara"}]', [
      "JSON array of items to send (each item must be an object).",
      "អារេ JSON នៃធាតុដែលត្រូវផ្ញើ (ធាតុនីមួយៗត្រូវតែជា object)។",
    ]),
    RESOURCE,
    selectOpt("operation", ["create", "update", "delete"], "create", [
      "Which bulk operation to simulate.",
      "ប្រតិបត្តិការ bulk ណាដែលត្រូវក្លែងធ្វើ។",
    ]),
    selectOpt("mode", ["partial", "atomic"], "partial", [
      "partial = 207 with a status per item; atomic = nothing is applied if any item fails.",
      "partial = 207 ជាមួយ status ក្នុងមួយធាតុ atomic = គ្មានអ្វីត្រូវបានអនុវត្តប្រសិនបើធាតុណាបរាជ័យ។",
    ]),
    textOpt("failIndexes", "", [
      "Zero-based indexes that should fail, comma separated (items that are not objects or are empty always fail).",
      "លិបិក្រមចាប់ពីសូន្យដែលត្រូវបរាជ័យ ញែកដោយក្បៀស (ធាតុដែលមិនមែន object ឬទទេតែងតែបរាជ័យ)។",
    ]),
  ],
  samples: [
    { input: '[{"name":"Sokha"},{"name":""},{"name":"Dara"}]' },
    {
      input: '[{"id":1,"name":"A"},{"id":2,"name":"B"}]',
      options: { operation: "update", mode: "atomic", failIndexes: "1", resource: "teams" },
    },
  ],
  limits: [
    "Simulation of the contract; nothing is persisted. At most 1000 items.",
    "ការក្លែងធ្វើកិច្ចសន្យា គ្មានអ្វីត្រូវបានរក្សាទុក។ ធាតុអតិបរមា 1000។",
  ],
  related: ["rest-api-response-wrapper-generator", "rest-api-error-response-generator", "rest-api-status-code-selector"],
  ui: { inputLanguage: "json", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const items = parseJson(text);
    if (!Array.isArray(items) || !items.length)
      fail("INVALID_INPUT", ["The input must be a non-empty JSON array.", "ទិន្នន័យត្រូវតែជាអារេ JSON មិនទទេ។"]);
    if (items.length > 1000) fail("TOO_LARGE", ["At most 1000 items.", "ធាតុអតិបរមា 1000។"]);
    const col = collectionName(o.str("resource", "users")!);
    const op = o.choice("operation", ["create", "update", "delete"], "create");
    const mode = o.choice("mode", ["partial", "atomic"], "partial");
    const failSet = new Set(
      (o.str("failIndexes", "") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map(Number)
        .filter((n) => Number.isInteger(n) && n >= 0),
    );
    const reqLine = op === "create" ? `POST /${col}/bulk` : op === "update" ? `PATCH /${col}/bulk` : `POST /${col}/bulk-delete`;
    const results = items.map((it, i) => {
      const isObj = it !== null && typeof it === "object" && !Array.isArray(it);
      const empty = isObj && Object.values(it as object).some((v) => v === "");
      const bad = failSet.has(i) || !isObj || empty;
      if (bad)
        return {
          index: i,
          status: op === "update" ? 409 : 422,
          error: {
            type: "https://api.example.com/problems/validation-failed",
            title: op === "update" ? "Conflict" : "Unprocessable Content",
            detail: !isObj ? "The item must be an object." : empty ? "A field is empty." : "The item was rejected.",
          },
        };
      return {
        index: i,
        status: op === "create" ? 201 : op === "delete" ? 204 : 200,
        ...(op === "create" ? { id: 1000 + i, location: `/${col}/${1000 + i}` } : { id: (it as Record<string, unknown>).id ?? i + 1 }),
      };
    });
    const failed = results.filter((r) => r.status >= 400);
    let head: string;
    let body: unknown;
    if (mode === "atomic" && failed.length) {
      head = "HTTP/1.1 422 Unprocessable Content\nContent-Type: application/problem+json";
      body = {
        type: "https://api.example.com/problems/bulk-rejected",
        title: "Bulk request rejected",
        status: 422,
        detail: `Nothing was applied: ${failed.length} of ${items.length} items are invalid.`,
        errors: failed.map((f) => ({ index: f.index, status: f.status, detail: (f as { error?: { detail: string } }).error?.detail })),
      };
    } else if (mode === "atomic") {
      head = `HTTP/1.1 ${op === "create" ? "201 Created" : "200 OK"}\nContent-Type: application/json`;
      body = { results };
    } else {
      head =
        failed.length === 0
          ? `HTTP/1.1 ${op === "create" ? "201 Created" : "200 OK"}\nContent-Type: application/json`
          : "HTTP/1.1 207 Multi-Status\nContent-Type: application/json";
      body = { summary: { total: items.length, succeeded: items.length - failed.length, failed: failed.length }, results };
    }
    return out(
      `# Request\n${reqLine}\nContent-Type: application/json\n\n${JSON.stringify(op === "delete" ? { ids: items.map((x, i) => (x && typeof x === "object" ? (x as Record<string, unknown>).id : x) ?? i + 1) } : { items }, null, 2)}\n\n# Response (${mode})\n${head}\n\n${JSON.stringify(body, null, 2)}\n\n# Rules\n- ${mode === "atomic" ? "Wrap the whole batch in one transaction; report the offending indexes; apply nothing on failure." : "Validate every item; apply the valid ones; clients must read the per-item status, not only the top-level 207."}\n- Cap the batch size (here 1000) and answer 413 above it.\n- Make batches idempotent with an Idempotency-Key header.\n`,
      "bulk-operation.txt",
      "text/plain",
      { items: items.length, failed: failed.length },
    );
  }),
});

/* ---------------------------------------------------------------- wrapper */

const wrapper = defineTool({
  nameKh: "ឧបករណ៍បង្កើត REST API Response Wrapper",
  desc: [
    "Wraps a JSON payload in a response envelope: none, data, status envelope, JSON:API or HAL, with optional meta (request id, pagination) and links, and tells you when an envelope is worth it.",
    "ស្រោប JSON payload ក្នុង envelope ចម្លើយ៖ គ្មាន data status envelope JSON:API ឬ HAL ជាមួយ meta (request id, ការបែងចែកទំព័រ) និង link ជាជម្រើស ហើយប្រាប់ថាពេលណា envelope មានតម្លៃ។",
  ],
  use: [
    "Use it to see the same payload in several envelope conventions and pick one.",
    "ប្រើវាដើម្បីមើល payload ដូចគ្នាក្នុងអនុសញ្ញា envelope ច្រើន ហើយជ្រើសមួយ។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", '{"id":1,"name":"Sokha"}', ["The JSON payload (object or array) to wrap.", "JSON payload (object ឬអារេ) ដែលត្រូវស្រោប។"]),
    selectOpt("style", ["data", "status-envelope", "json-api", "hal"], "data", ["Envelope convention.", "អនុសញ្ញា envelope។"]),
    RESOURCE,
    boolOpt("meta", true, [
      "Add meta with a request id (and pagination for arrays).",
      "បន្ថែម meta ជាមួយ request id (និងការបែងចែកទំព័រសម្រាប់អារេ)។",
    ]),
    boolOpt("links", true, ["Add self links.", "បន្ថែម link self។"]),
  ],
  samples: [
    { input: '{"id":1,"name":"Sokha"}' },
    { input: '[{"id":1,"title":"A"},{"id":2,"title":"B"}]', options: { style: "json-api", resource: "articles" } },
  ],
  related: ["rest-api-response-body-generator", "rest-api-hateoas-link-generator", "rest-api-pagination-generator"],
  ui: { inputLanguage: "json", outputLanguage: "json" },
  run: fromBoth((text, o) => {
    const data = parseJson(text);
    if (data === null || typeof data !== "object")
      fail("INVALID_INPUT", ["The payload must be a JSON object or array.", "payload ត្រូវតែជា object ឬអារេ JSON។"]);
    const col = collectionName(o.str("resource", "items")!);
    const style = o.choice("style", ["data", "status-envelope", "json-api", "hal"], "data");
    const isArr = Array.isArray(data);
    const meta = o.bool("meta", true)
      ? { requestId: "req_8f3c2a", ...(isArr ? { count: (data as unknown[]).length, page: 1 } : {}) }
      : undefined;
    const links = o.bool("links", true);
    const idOf = (x: unknown) => String((x as Record<string, unknown> | null)?.id ?? "1");
    let body: unknown;
    if (style === "data") body = { data, ...(meta ? { meta } : {}), ...(links ? { links: { self: `/${col}` } } : {}) };
    else if (style === "status-envelope") body = { status: "success", data, error: null, ...(meta ? { meta } : {}) };
    else if (style === "json-api") {
      const res = (x: unknown) => {
        const { id, ...attributes } = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
        return { type: col, id: String(id ?? "1"), attributes, ...(links ? { links: { self: `/${col}/${idOf(x)}` } } : {}) };
      };
      body = {
        jsonapi: { version: "1.1" },
        data: isArr ? (data as unknown[]).map(res) : res(data),
        ...(meta ? { meta } : {}),
        ...(links ? { links: { self: `/${col}` } } : {}),
      };
    } else {
      body = isArr
        ? {
            _links: { self: { href: `/${col}` } },
            _embedded: { [col]: (data as unknown[]).map((x) => ({ ...(x as object), _links: { self: { href: `/${col}/${idOf(x)}` } } })) },
            ...(meta ? { _meta: meta } : {}),
          }
        : { ...(data as object), _links: { self: { href: `/${col}/${idOf(data)}` } } };
    }
    const mt = style === "json-api" ? "application/vnd.api+json" : style === "hal" ? "application/hal+json" : "application/json";
    return out(
      `Content-Type: ${mt}\n\n${JSON.stringify(body, null, 2)}\n\nGuidance: an envelope is useful for meta, links and one parsing path; it is not needed when headers (Link, X-Total-Count) carry that data. Never wrap errors in a 200 response; use the HTTP status and problem+json.\n`,
      "response-wrapper.txt",
      "text/plain",
      { style },
    );
  }),
});

/* ---------------------------------------------------------------- status selector */

const statusSelector = defineTool({
  nameKh: "ឧបករណ៍ជ្រើសរើស HTTP Status Code សម្រាប់ REST API",
  desc: [
    'Suggests the right HTTP status code from a plain description of the outcome ("user not logged in", "created a new order", "validation failed") and the method, ranked, with the required headers and body advice.',
    'ណែនាំ HTTP status code ត្រឹមត្រូវពីការពិពណ៌នាធម្មតានៃលទ្ធផល ("user not logged in", "created a new order", "validation failed") និង method តាមចំណាត់ថ្នាក់ ជាមួយ header ចាំបាច់ និងដំបូន្មានខ្លឹមសារ។',
  ],
  use: [
    "Use it when unsure whether a case is 400, 401, 403, 404, 409 or 422, or whether a success is 200, 201, 202 or 204.",
    "ប្រើវានៅពេលមិនប្រាកដថាករណីជា 400, 401, 403, 404, 409 ឬ 422 ឬជោគជ័យជា 200, 201, 202 ឬ 204។",
  ],
  kind: "analyzer",
  options: [
    areaOpt("input", "The client sent a valid JSON body but the email field fails validation", [
      "Describe the outcome in a sentence.",
      "ពិពណ៌នាលទ្ធផលក្នុងប្រយោគមួយ។",
    ]),
    selectOpt("method", ["any", "GET", "POST", "PUT", "PATCH", "DELETE"], "any", [
      "The HTTP method of the request (any = do not use it).",
      "HTTP method នៃសំណើ (any = កុំប្រើ)។",
    ]),
    numOpt("top", 3, 1, 8, ["How many suggestions to show.", "ចំនួនសំណូមពរដែលត្រូវបង្ហាញ។"]),
  ],
  samples: [
    { input: "The client sent a valid JSON body but the email field fails validation" },
    { input: "A new order was created and the job continues in the background", options: { method: "POST", top: 4 } },
  ],
  limits: [
    "Keyword scoring over a built-in table of 33 common codes, not natural-language understanding; always read the rationale.",
    "ពិន្ទុពាក្យគន្លឹះលើតារាងកូដទូទៅ 33 មិនមែនការយល់ភាសាធម្មជាតិទេ សូមអានមូលហេតុជានិច្ច។",
  ],
  related: ["rest-api-error-response-generator", "rest-api-problem-details-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const q = text.toLowerCase();
    if (q.length > 2000) fail("TOO_LARGE", ["Keep the description under 2000 characters.", "រក្សាការពិពណ៌នាក្រោម 2000 តួអក្សរ។"]);
    const method = o.choice("method", ["any", "GET", "POST", "PUT", "PATCH", "DELETE"], "any");
    const scored = STATUS_TABLE.map((s) => {
      let score = 0;
      for (const k of s.keywords) if (q.includes(k)) score += k.split(" ").length + 1;
      if (/^\d{3}$/.test(String(s.code)) && new RegExp(`\\b${s.code}\\b`).test(q)) score += 6;
      if (method !== "any" && s.methods?.includes(method)) score += score > 0 ? 1 : 0;
      return { s, score };
    })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.s.code - b.s.code);
    const top = o.int("top", 3, 1, 8);
    if (!scored.length) {
      const fallback = method === "POST" ? 201 : method === "DELETE" ? 204 : 200;
      const f = statusInfo(fallback)!;
      return out(
        `No keyword matched. Default for ${method === "any" ? "a successful request" : method}: ${f.code} ${f.reason}\n${f.when}\n\nTip: describe the outcome ("not found", "already exists", "validation failed", "no token", "rate limit").\n`,
        "status-code.txt",
        "text/plain",
        { matches: 0 },
      );
    }
    const lines = scored
      .slice(0, top)
      .map(
        (x, i) =>
          `${i + 1}. ${x.s.code} ${x.s.reason}${i === 0 ? "   <- best match" : ""}\n   ${x.s.when}${x.s.headers ? `\n   Headers: ${x.s.headers}` : ""}\n   Body: ${x.s.body}`,
      );
    const hints = [
      "401 vs 403: 401 = who are you (no or bad credentials); 403 = I know you, you may not.",
      "400 vs 422: 400 = cannot parse; 422 = parsed but invalid by your rules.",
      "200 vs 201 vs 204: 201 for a created resource (add Location); 204 when there is nothing to return.",
    ];
    return out(`${lines.join("\n")}\n\n${hints.join("\n")}\n`, "status-code.txt", "text/plain", { best: scored[0].s.code });
  }),
});

/* ---------------------------------------------------------------- problem details */

const RESERVED = new Set(["type", "title", "status", "detail", "instance"]);
const problemDetails = defineTool({
  nameKh: "ឧបករណ៍បង្កើត Problem Details (RFC 9457)",
  desc: [
    "Builds and validates an RFC 9457 problem details object (application/problem+json or problem+xml): type, title, status, detail, instance and extension members, with warnings when the object breaks the RFC.",
    "បង្កើត និងផ្ទៀងផ្ទាត់ problem details object តាម RFC 9457 (application/problem+json ឬ problem+xml)៖ type, title, status, detail, instance និង extension member ជាមួយការព្រមានពេល object បំពាន RFC។",
  ],
  use: [
    "Use it to produce a standards-compliant error body and catch common mistakes (title copied from detail, bad extension names).",
    "ប្រើវាដើម្បីបង្កើតខ្លឹមសារកំហុសតាមស្តង់ដារ និងចាប់កំហុសទូទៅ (title ចម្លងពី detail ឈ្មោះ extension មិនត្រឹមត្រូវ)។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", '{"balance": 30, "accounts": ["/account/12345", "/account/67890"]}', [
      "Extension members as a JSON object (optional).",
      "extension member ជា JSON object (ជាជម្រើស)។",
    ]),
    numOpt("status", 403, 100, 599, [
      "HTTP status code (also sent as the status member).",
      "HTTP status code (ក៏ត្រូវបានផ្ញើជា member status ផងដែរ)។",
    ]),
    textOpt("type", "https://example.com/probs/out-of-credit", [
      "Problem type URI; use about:blank when the status says everything.",
      "URI ប្រភេទបញ្ហា ប្រើ about:blank ពេល status ប្រាប់គ្រប់យ៉ាង។",
    ]),
    textOpt("title", "You do not have enough credit.", ["Short summary of the problem type.", "សេចក្តីសង្ខេបខ្លីនៃប្រភេទបញ្ហា។"]),
    textOpt("detail", "Your current balance is 30, but that costs 50.", [
      "Explanation specific to this occurrence.",
      "ការពន្យល់ជាក់លាក់ចំពោះករណីនេះ។",
    ]),
    textOpt("instance", "/account/12345/msgs/abc", ["URI reference identifying this occurrence.", "URI reference កំណត់អត្តសញ្ញាណករណីនេះ។"]),
    selectOpt("format", ["json", "xml"], "json", ["problem+json (default) or problem+xml.", "problem+json (លំនាំដើម) ឬ problem+xml។"]),
  ],
  samples: [
    { input: '{"balance": 30, "accounts": ["/account/12345", "/account/67890"]}' },
    { input: "", options: { status: 404, type: "about:blank", title: "Not Found", detail: "", instance: "", format: "xml" } },
  ],
  related: ["rest-api-error-response-generator", "rest-api-status-code-selector"],
  ui: { inputLanguage: "json", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const status = o.int("status", 403, 100, 599);
    const ext = text.trim() ? parseJson(text) : {};
    if (!ext || typeof ext !== "object" || Array.isArray(ext))
      fail("INVALID_INPUT", ["Extension members must be a JSON object.", "extension member ត្រូវតែជា object JSON។"]);
    const type = (o.str("type", "about:blank") ?? "about:blank").trim() || "about:blank";
    const title = o.str("title", "") ?? "";
    const detail = o.str("detail", "") ?? "";
    const instance = o.str("instance", "") ?? "";
    const warn: string[] = [];
    if (!/^[a-z][a-z0-9+.-]*:|^[/.]|^#/i.test(type)) warn.push(`type "${type}" is not a URI reference.`);
    const reason = statusInfo(status)?.reason;
    if (type === "about:blank" && reason && title && title !== reason)
      warn.push(`With type about:blank the title SHOULD be the HTTP reason phrase "${reason}".`);
    if (type !== "about:blank" && !title) warn.push("A title is expected when the type is not about:blank.");
    if (detail && title && detail === title) warn.push("detail repeats title; detail should explain this occurrence.");
    if (type !== "about:blank" && /^https?:\/\/(?:localhost|127\.)/i.test(type))
      warn.push("The type URI points at localhost; use a stable, resolvable URI.");
    const members: Record<string, unknown> = Object.create(null);
    members.type = type;
    if (title) members.title = title;
    members.status = status;
    if (detail) members.detail = detail;
    if (instance) members.instance = instance;
    for (const [k, v] of Object.entries(ext)) {
      if (k === "__proto__")
        fail("INVALID_INPUT", ['The extension name "__proto__" is not allowed.', 'ឈ្មោះ extension "__proto__" មិនត្រូវបានអនុញ្ញាតទេ។']);
      if (RESERVED.has(k)) warn.push(`Extension "${k}" collides with a standard member and was ignored.`);
      else {
        if (!/^[A-Za-z][A-Za-z0-9_]{2,}$/.test(k))
          warn.push(
            `Extension name "${k}" SHOULD start with a letter, use letters, digits and "_" and be 3+ characters (RFC 9457 section 3.2).`,
          );
        members[k] = v;
      }
    }
    const obj = { ...members };
    const xe = (s: unknown) =>
      String(s).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
    const xmlName = (k: string) => (/^[A-Za-z_][\w.-]*$/.test(k) ? k : "member");
    const xml = (v: unknown, k: string): string =>
      Array.isArray(v)
        ? `<${xmlName(k)}>${v.map((x) => xml(x, "i")).join("")}</${xmlName(k)}>`
        : v && typeof v === "object"
          ? `<${xmlName(k)}>${Object.entries(v)
              .map(([a, b]) => xml(b, a))
              .join("")}</${xmlName(k)}>`
          : `<${xmlName(k)}>${xe(v)}</${xmlName(k)}>`;
    const isXml = o.choice("format", ["json", "xml"], "json") === "xml";
    const body = isXml
      ? `<?xml version="1.0" encoding="UTF-8"?>\n<problem xmlns="urn:ietf:rfc:7807">${Object.entries(obj)
          .map(([k, v]) => xml(v, k))
          .join("")}</problem>`
      : JSON.stringify(obj, null, 2);
    return out(
      `HTTP/1.1 ${status} ${reason ?? ""}\nContent-Type: ${isXml ? "application/problem+xml" : "application/problem+json"}\n\n${body}\n\n${warn.length ? "Warnings:\n" + warn.map((w) => "- " + w).join("\n") : "No RFC 9457 problems found."}\n`,
      "problem-details.txt",
      "text/plain",
      { warnings: warn.length, status },
    );
  }),
});

/* ---------------------------------------------------------------- idempotency */

const B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
let lastUlidTime = -1;
let lastUlidRand: bigint = 0n;
/** ULID (Crockford base32): 48-bit time + 80-bit random, monotonic within the same millisecond. */
export function ulid(now = Date.now(), rnd?: Uint8Array): string {
  let t = BigInt(Math.max(0, Math.floor(now)));
  let ts = "";
  for (let i = 0; i < 10; i++) {
    ts = B32[Number(t % 32n)] + ts;
    t /= 32n;
  }
  let r = 0n;
  if (rnd) for (const b of rnd.slice(0, 10)) r = (r << 8n) | BigInt(b);
  else {
    const buf = crypto.getRandomValues(new Uint8Array(10));
    for (const b of buf) r = (r << 8n) | BigInt(b);
    if (now === lastUlidTime && lastUlidRand < (1n << 80n) - 1n) r = lastUlidRand + 1n;
    lastUlidTime = now;
    lastUlidRand = r;
  }
  let rs = "";
  for (let i = 0; i < 16; i++) {
    rs = B32[Number(r % 32n)] + rs;
    r /= 32n;
  }
  return ts + rs;
}
export function uuidV4(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const HEADER_NAME_RE = /^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,64}$/;

const idemKey = defineTool({
  nameKh: "ឧបករណ៍បង្កើត Idempotency Key សម្រាប់ REST API",
  desc: [
    "Generates Idempotency-Key values with the Web Crypto random source (UUID v4 or ULID, optional prefix), an optional SHA-256 request fingerprint, ready-to-copy headers and the server-side storage rules.",
    "បង្កើតតម្លៃ Idempotency-Key ដោយប្រើប្រភពចៃដន្យ Web Crypto (UUID v4 ឬ ULID អាចមាន prefix) ស្នាមម្រាមដៃសំណើ SHA-256 (ជាជម្រើស) header ដែលអាចចម្លងបាន និងច្បាប់រក្សាទុកផ្នែកម៉ាស៊ីនមេ។",
  ],
  use: [
    "Use it when a client must be able to retry POST or PATCH safely (payments, orders).",
    "ប្រើវានៅពេល client ត្រូវតែអាចព្យាយាមម្តងទៀត POST ឬ PATCH ដោយសុវត្ថិភាព (ការបង់ប្រាក់ ការបញ្ជាទិញ)។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", 'POST /payments {"amount":1000,"currency":"USD"}', [
      "Optional request text (method, path, body); its SHA-256 becomes the request fingerprint the server compares on replay.",
      "អត្ថបទសំណើ (method, path, body) ជាជម្រើស SHA-256 របស់វាក្លាយជាស្នាមម្រាមដៃសំណើដែលម៉ាស៊ីនមេប្រៀបធៀបពេល replay។",
    ]),
    selectOpt("kind", ["uuid-v4", "ulid"], "uuid-v4", [
      "Key format: random UUID v4 or time-sortable ULID.",
      "ទម្រង់ key៖ UUID v4 ចៃដន្យ ឬ ULID តម្រៀបតាមពេល។",
    ]),
    numOpt("count", 3, 1, 100),
    textOpt("prefix", "", [
      "Optional prefix such as `pay_` (letters, digits, `_` and `-` only).",
      "prefix ជាជម្រើសដូចជា `pay_` (អក្សរ លេខ `_` និង `-` តែប៉ុណ្ណោះ)។",
    ]),
    textOpt("headerName", "Idempotency-Key", [
      "Header name (Idempotency-Key is the IETF draft name).",
      "ឈ្មោះ header (Idempotency-Key ជាឈ្មោះក្នុង IETF draft)។",
    ]),
  ],
  samples: [
    { input: "", options: { kind: "uuid-v4", count: 2 } },
    { input: 'POST /payments {"amount":1000,"currency":"USD"}', options: { kind: "ulid", prefix: "pay_", count: 3 } },
  ],
  sensitive: true,
  limits: [
    "Keys come from crypto.getRandomValues in your tab and are not stored anywhere. Idempotency itself must be implemented by the server.",
    "key មកពី crypto.getRandomValues ក្នុងផ្ទាំងរបស់អ្នក ហើយមិនត្រូវបានរក្សាទុកទេ។ idempotency ខ្លួនឯងត្រូវអនុវត្តដោយម៉ាស៊ីនមេ។",
  ],
  related: ["rest-api-idempotency-tester", "rest-api-bulk-operation-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth(async (text, o) => {
    const prefix = o.str("prefix", "") ?? "";
    if (!/^[A-Za-z0-9_-]{0,20}$/.test(prefix))
      fail("INVALID_INPUT", ["The prefix may only use letters, digits, _ and - (max 20).", "prefix អាចប្រើតែអក្សរ លេខ _ និង - (អតិបរមា 20)។"]);
    const hn = o.str("headerName", "Idempotency-Key") ?? "Idempotency-Key";
    if (!HEADER_NAME_RE.test(hn)) fail("INVALID_INPUT", ["The header name is not valid.", "ឈ្មោះ header មិនត្រឹមត្រូវ។"]);
    const kind = o.choice("kind", ["uuid-v4", "ulid"], "uuid-v4");
    const n = o.int("count", 3, 1, 100);
    const keys = Array.from({ length: n }, () => prefix + (kind === "ulid" ? ulid() : uuidV4()));
    const fp = text.trim() ? await sha256Hex(text.trim()) : "";
    return out(
      `${keys.join("\n")}\n\n# Header\n${hn}: ${keys[0]}\n${fp ? `\n# Request fingerprint (SHA-256 of the request text above)\n${fp}\n` : ""}\n# Server rules\n- Store (key, fingerprint, status, response) for 24 hours; scope keys per client/account.\n- Same key + same fingerprint: replay the stored response (add Idempotent-Replayed: true).\n- Same key + different fingerprint: 422 (key reuse with another payload).\n- Same key while the first request is still running: 409 Conflict.\n- Only needed for POST and PATCH; GET, PUT and DELETE are idempotent by definition.\n`,
      "idempotency-keys.txt",
      "text/plain",
      { keys: keys.length, kind },
    );
  }),
});

const idemTester = defineTool({
  nameKh: "ឧបករណ៍សាកល្បង Idempotency របស់ REST API",
  desc: [
    "Sends the same request several times with the same Idempotency-Key from your browser and compares status, body and key headers to tell whether the server replays the first result. Dry run shows the cURL only.",
    "ផ្ញើសំណើដូចគ្នាច្រើនដងដោយ Idempotency-Key ដូចគ្នាពីកម្មវិធីរុករករបស់អ្នក ហើយប្រៀបធៀប status ខ្លឹមសារ និង header សំខាន់ ដើម្បីដឹងថាម៉ាស៊ីនមេ replay លទ្ធផលដំបូងឬអត់។ Dry run បង្ហាញតែ cURL។",
  ],
  use: [
    "Use it against a test environment to verify that retries do not create duplicates.",
    "ប្រើវាលើបរិស្ថានតេស្តដើម្បីផ្ទៀងផ្ទាត់ថា retry មិនបង្កើតស្ទួនទេ។",
  ],
  kind: "network",
  options: [
    areaOpt("input", "curl -X POST https://example.com/v1/payments -H 'Content-Type: application/json' -d '{\"amount\":1000}'", [
      "The request: a cURL command, a raw HTTP request or a URL.",
      "សំណើ៖ ពាក្យបញ្ជា cURL សំណើ HTTP ដើម ឬ URL។",
    ]),
    textOpt("headerName", "Idempotency-Key", ["Header that carries the key.", "header ដែលផ្ទុក key។"]),
    textOpt("key", "", ["The key to reuse (empty = generate a random UUID).", "key ដែលត្រូវប្រើឡើងវិញ (ទទេ = បង្កើត UUID ចៃដន្យ)។"]),
    numOpt("attempts", 2, 2, 5, ["How many identical requests to send (2-5).", "ចំនួនសំណើដូចគ្នាដែលត្រូវផ្ញើ (2-5)។"]),
    boolOpt("dryRun", true),
    boolOpt("redact", true),
    numOpt("timeoutMs", 15000, 1000, LIMITS.timeoutMs),
  ],
  samples: [
    {
      input: "curl -X POST https://example.com/v1/payments -H 'Content-Type: application/json' -d '{\"amount\":1000}'",
      options: { dryRun: true },
    },
    {
      input: "curl -X POST https://example.org/v1/orders -H 'Authorization: Bearer abc' -d 'sku=1'",
      options: { dryRun: true, key: "order-1", attempts: 3, headerName: "X-Idempotency-Key" },
    },
  ],
  sensitive: true,
  limits: [
    "A real run sends real requests: use a test environment. The browser needs CORS access to read the answers; otherwise use the cURL shown.",
    "ការដំណើរការពិតផ្ញើសំណើពិត សូមប្រើបរិស្ថានតេស្ត។ កម្មវិធីរុករកត្រូវការ CORS ដើម្បីអានចម្លើយ បើមិនដូច្នោះប្រើ cURL ដែលបង្ហាញ។",
  ],
  related: ["rest-api-idempotency-key-generator"],
  ui: { inputLanguage: "bash", outputLanguage: "text" },
  run: fromBoth(async (text, o) => {
    const spec: RequestSpec = parseAnyRequest(text);
    const hn = o.str("headerName", "Idempotency-Key") ?? "Idempotency-Key";
    if (!HEADER_NAME_RE.test(hn)) fail("INVALID_INPUT", ["The header name is not valid.", "ឈ្មោះ header មិនត្រឹមត្រូវ។"]);
    const key = (o.str("key", "") ?? "").trim() || uuidV4();
    if (/[\r\n]/.test(key) || key.length > 255)
      fail("INVALID_INPUT", ["The key must be one line of at most 255 characters.", "key ត្រូវតែមួយបន្ទាត់ ហើយមិនលើស 255 តួអក្សរ។"]);
    setHeader(spec, hn, key);
    const attempts = o.int("attempts", 2, 2, 5);
    const prev = previewOf(spec);
    const redactCurl = o.bool("redact", true) ? prev.curl : toCurl(spec, { multiline: true });
    const natural = ["GET", "HEAD", "PUT", "DELETE", "OPTIONS"].includes(spec.method);
    const head = `# Request (sent ${attempts}x with the same ${hn}: ${key})\n${redactCurl}\n\nTarget: ${prev.target.host} (${prev.target.kind})${prev.notes.length ? "\n" + prev.notes.join("\n") : ""}\n${natural ? `Note: ${spec.method} is idempotent by definition, so this test only proves replay behaviour for POST/PATCH.\n` : ""}`;
    const placeholder = isPlaceholderTarget(spec.url);
    if (o.bool("dryRun", true) || placeholder)
      return out(
        `${head}\nDry run: nothing was sent.\n${placeholder ? `${PLACEHOLDER_NOTE}\n` : ""}`,
        "idempotency-test.txt",
        "text/plain",
        { dryRun: true },
      );
    const results = [];
    for (let i = 0; i < attempts; i++)
      results.push(await sendRequest(spec, { timeoutMs: o.int("timeoutMs", 15000, 1000, LIMITS.timeoutMs) }));
    const lines: string[] = [];
    results.forEach((r, i) => {
      if (isFailure(r)) {
        lines.push(`#${i + 1}: FAILED (${r.kind}) ${r.message}`);
      } else
        lines.push(
          `#${i + 1}: ${r.status} ${r.statusText}  ${r.timeMs} ms  body ${r.bodyBytes} bytes${
            r.headers.find((h) => /^idempoten/i.test(h.name))
              ? "  " +
                r.headers
                  .filter((h) => /^idempoten/i.test(h.name))
                  .map((h) => `${h.name}: ${h.value}`)
                  .join(", ")
              : ""
          }`,
        );
    });
    const good = results.filter((r): r is Exclude<typeof r, { failed: true }> => !isFailure(r));
    let verdict: string;
    if (good.length < results.length)
      verdict = "INCONCLUSIVE: at least one request failed.\n" + (good.length === 0 || results.some(isFailure) ? CORS_NOTE[0] : "");
    else {
      const first = good[0];
      const same = good.every(
        (r) =>
          r.status === first.status &&
          canon(r.bodyText) === canon(first.bodyText) &&
          r.headers.find((h) => h.name.toLowerCase() === "location")?.value ===
            first.headers.find((h) => h.name.toLowerCase() === "location")?.value,
      );
      const conflict = good.some((r) => r.status === 409 || r.status === 422);
      verdict = same
        ? "PASS: every attempt returned the same status and body, which is what a replayed idempotent request looks like."
        : conflict
          ? "PARTIAL: the server answered 409/422 for a repeated key (in-flight or reuse detection). This is allowed, but a completed request should be replayed with its original response."
          : "FAIL: the attempts returned different results; a retry may have created or changed something twice.";
    }
    return out(`${head}\n# Results\n${lines.join("\n")}\n\n${verdict}\n`, "idempotency-test.txt", "text/plain", {
      attempts,
      results: results.length,
    });
  }),
});
function canon(body: string): string {
  try {
    return JSON.stringify(sortKeys(JSON.parse(body)));
  } catch {
    return body;
  }
}
function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, x]) => [k, sortKeys(x)]),
    );
  return v;
}

/* ---------------------------------------------------------------- HATEOAS */

const hateoas = defineTool({
  nameKh: "ឧបករណ៍បង្កើត HATEOAS Link សម្រាប់ REST API",
  desc: [
    "Adds hypermedia controls to a JSON resource in HAL, JSON:API or Siren format: self, collection, related resources and allowed actions with methods, ready for clients that follow links.",
    "បន្ថែម hypermedia control ទៅ JSON resource ក្នុងទម្រង់ HAL, JSON:API ឬ Siren៖ self, collection, resource ពាក់ព័ន្ធ និងសកម្មភាពដែលអនុញ្ញាតជាមួយ method សម្រាប់ client ដែលតាមតំណ។",
  ],
  use: ["Use it to see how one resource looks in each hypermedia format.", "ប្រើវាដើម្បីមើលថា resource មួយមើលទៅយ៉ាងណាក្នុងទម្រង់ hypermedia នីមួយៗ។"],
  kind: "generator",
  options: [
    areaOpt("input", '{"id":42,"name":"Sokha","status":"active"}', [
      "The JSON resource (an object with an id).",
      "JSON resource (object ដែលមាន id)។",
    ]),
    selectOpt("format", ["hal", "json-api", "siren"], "hal", ["Hypermedia format.", "ទម្រង់ hypermedia។"]),
    RESOURCE,
    textOpt("baseUrl", "https://api.example.com/v1"),
    textOpt("relations", "orders, profile", ["Related sub-resources, comma separated.", "resource រងពាក់ព័ន្ធ ញែកដោយក្បៀស។"]),
    textOpt("actions", "update, delete", [
      "Allowed actions: update, replace, delete (comma separated).",
      "សកម្មភាពដែលអនុញ្ញាត៖ update, replace, delete (ញែកដោយក្បៀស)។",
    ]),
  ],
  samples: [
    { input: '{"id":42,"name":"Sokha","status":"active"}' },
    {
      input: '{"id":"A-7","total":99.5}',
      options: { format: "siren", resource: "order", relations: "items, customer", actions: "update, delete" },
    },
  ],
  related: ["rest-api-response-wrapper-generator", "rest-api-resource-designer"],
  ui: { inputLanguage: "json", outputLanguage: "json" },
  run: fromBoth((text, o) => {
    const data = parseJson(text);
    if (!data || typeof data !== "object" || Array.isArray(data))
      fail("INVALID_INPUT", ["The resource must be a JSON object.", "resource ត្រូវតែជា object JSON។"]);
    const rec = data as Record<string, unknown>;
    const col = collectionName(o.str("resource", "users")!);
    const id = encodeURIComponent(String(rec.id ?? "1"));
    const base = (o.str("baseUrl", "") ?? "").replace(/\/+$/, "");
    const self = `${base}/${col}/${id}`;
    const rels = (o.str("relations", "") ?? "")
      .split(",")
      .map((s) => kebab(s))
      .filter(Boolean)
      .slice(0, 20);
    const acts = (o.str("actions", "") ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s) => ["update", "replace", "delete"].includes(s));
    const format = o.choice("format", ["hal", "json-api", "siren"], "hal");
    let body: unknown;
    let ct = "application/hal+json";
    if (format === "hal")
      body = {
        ...rec,
        _links: {
          self: { href: self },
          collection: { href: `${base}/${col}` },
          ...Object.fromEntries(rels.map((r) => [r, { href: `${self}/${r}` }])),
        },
      };
    else if (format === "json-api") {
      ct = "application/vnd.api+json";
      const { id: rid, ...attributes } = rec;
      body = {
        data: {
          type: col,
          id: String(rid ?? "1"),
          attributes,
          ...(rels.length
            ? {
                relationships: Object.fromEntries(
                  rels.map((r) => [r, { links: { self: `${self}/relationships/${r}`, related: `${self}/${r}` } }]),
                ),
              }
            : {}),
          links: { self },
        },
      };
    } else {
      ct = "application/vnd.siren+json";
      body = {
        class: [singular(col)],
        properties: rec,
        entities: rels.map((r) => ({ class: ["collection"], rel: [r], href: `${self}/${r}` })),
        actions: acts.map((a) => ({
          name: `${a}-${singular(col)}`,
          method: a === "delete" ? "DELETE" : a === "replace" ? "PUT" : "PATCH",
          href: self,
          ...(a === "delete" ? {} : { type: "application/json" }),
        })),
        links: [
          { rel: ["self"], href: self },
          { rel: ["collection"], href: `${base}/${col}` },
        ],
      };
    }
    const allow = ["GET", ...acts.map((a) => (a === "delete" ? "DELETE" : a === "replace" ? "PUT" : "PATCH"))];
    return out(
      `Content-Type: ${ct}\nAllow: ${[...new Set(allow)].join(", ")}\n\n${JSON.stringify(body, null, 2)}\n\nOnly emit an action link when the caller is allowed to use it; clients should follow links instead of building URLs.\n`,
      "hateoas.json",
      "text/plain",
      { format },
    );
  }),
});

/* ---------------------------------------------------------------- contract generator / validator */

const contractGen = defineTool({
  nameKh: "ឧបករណ៍បង្កើតកិច្ចសន្យា REST API (OpenAPI)",
  desc: [
    "Generates an OpenAPI 3.1 contract skeleton from resource definitions: CRUD paths, Problem schema, list and input schemas, cursor pagination parameters and an optional bearer or API-key security scheme.",
    "បង្កើតគ្រោងកិច្ចសន្យា OpenAPI 3.1 ពីនិយមន័យ resource៖ ផ្លូវ CRUD schema Problem schema បញ្ជី និងការបញ្ចូល parameter បែងចែកទំព័រ cursor និងគម្រោងសុវត្ថិភាព bearer ឬ API-key (ជាជម្រើស)។",
  ],
  use: [
    "Use it to start design-first: describe resources, get a valid contract to review and refine.",
    "ប្រើវាដើម្បីចាប់ផ្តើមតាមការរចនាមុន៖ ពិពណ៌នា resource ទទួលបានកិច្ចសន្យាត្រឹមត្រូវដើម្បីពិនិត្យ និងកែលម្អ។",
  ],
  kind: "generator",
  options: [
    areaOpt(
      "input",
      "users: id:uuid, name:string!, email:email!, status:enum(active|blocked)\norders: id:uuid, userId:uuid!, total:number!",
      [
        "One resource per line: `name: field:type, field:type!` (see field syntax).",
        "resource មួយក្នុងមួយបន្ទាត់៖ `name: field:type, field:type!` (មើលវាក្យសម្ព័ន្ធវាល)។",
      ],
    ),
    textOpt("title", "Example API", ["The info.title of the API.", "info.title នៃ API។"]),
    textOpt("apiVersion", "1.0.0", ["The info.version of the API.", "info.version នៃ API។"]),
    textOpt("server", "https://api.example.com/v1", ["Server URL written into the contract.", "URL ម៉ាស៊ីនមេដែលសរសេរក្នុងកិច្ចសន្យា។"]),
    selectOpt("auth", ["none", "bearer", "apiKey"], "bearer", ["Security scheme to declare.", "គម្រោងសុវត្ថិភាពដែលត្រូវប្រកាស។"]),
    selectOpt("format", ["yaml", "json"], "yaml"),
  ],
  samples: [
    { input: "users: id:uuid, name:string!, email:email!, status:enum(active|blocked)\norders: id:uuid, userId:uuid!, total:number!" },
    {
      input: "todos: id:integer, title:string!, done:boolean",
      options: { auth: "apiKey", format: "json", title: "Todo API", apiVersion: "2.1.0" },
    },
  ],
  limits: [
    "A skeleton to refine: add descriptions, examples and real constraints before publishing.",
    "គ្រោងសម្រាប់កែលម្អ៖ បន្ថែមការពិពណ៌នា ឧទាហរណ៍ និងការកំណត់ពិតមុនផ្សព្វផ្សាយ។",
  ],
  related: ["rest-api-contract-validator", "rest-api-crud-endpoint-generator", "rest-api-design-analyzer"],
  ui: { inputLanguage: "text", outputLanguage: "yaml" },
  run: fromBoth((text, o) => {
    const server = (o.str("server", "") ?? "").trim();
    if (server && !/^https?:\/\/[^\s]+$/i.test(server))
      fail("INVALID_URL", ["The server URL must start with http:// or https://.", "URL ម៉ាស៊ីនមេត្រូវចាប់ផ្តើមដោយ http:// ឬ https://។"]);
    const auth = o.choice("auth", ["none", "bearer", "apiKey"], "bearer");
    const schemas: Record<string, unknown> = {
      Problem: {
        type: "object",
        properties: {
          type: { type: "string", format: "uri-reference" },
          title: { type: "string" },
          status: { type: "integer" },
          detail: { type: "string" },
          instance: { type: "string" },
        },
      },
    };
    const paths: Record<string, unknown> = {};
    const errs = (codes: number[]) =>
      Object.fromEntries(
        codes.map((c) => [
          String(c),
          {
            description: statusInfo(c)?.reason ?? "Error",
            content: { "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } } },
          },
        ]),
      );
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
    if (!lines.length) fail("MISSING_INPUT", ["Enter at least one resource line.", "សូមបញ្ចូលបន្ទាត់ resource យ៉ាងហោចណាស់មួយ។"]);
    if (lines.length > 50) fail("TOO_LARGE", ["At most 50 resources.", "resource អតិបរមា 50។"]);
    for (const line of lines) {
      const i = line.indexOf(":");
      if (i < 1)
        fail("INVALID_INPUT", ["Write each line as `resource: field:type, ...`.", "សរសេរបន្ទាត់នីមួយៗជា `resource: field:type, ...`។"]);
      const col = collectionName(line.slice(0, i));
      const fields = parseFields(line.slice(i + 1));
      const T = pascal(singular(col));
      schemas[T] = objectSchema(fields);
      schemas[`${T}Input`] = objectSchema(fields, true);
      schemas[`${T}List`] = {
        type: "object",
        properties: { data: { type: "array", items: { $ref: `#/components/schemas/${T}` } }, next_cursor: { type: ["string", "null"] } },
      };
      const idp = { name: "id", in: "path", required: true, schema: { type: "string" } };
      const ref = (n: string) => ({ $ref: `#/components/schemas/${n}` });
      paths[`/${col}`] = {
        get: {
          operationId: camel(`list ${col}`),
          tags: [col],
          summary: `List ${col}`,
          parameters: [
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
            { name: "cursor", in: "query", schema: { type: "string" } },
          ],
          responses: { "200": { description: "OK", content: { "application/json": { schema: ref(`${T}List`) } } }, ...errs([400, 401]) },
        },
        post: {
          operationId: camel(`create ${singular(col)}`),
          tags: [col],
          summary: `Create a ${singular(col)}`,
          requestBody: { required: true, content: { "application/json": { schema: ref(`${T}Input`) } } },
          responses: {
            "201": {
              description: "Created",
              headers: { Location: { schema: { type: "string", format: "uri-reference" } } },
              content: { "application/json": { schema: ref(T) } },
            },
            ...errs([400, 401, 422]),
          },
        },
      };
      paths[`/${col}/{id}`] = {
        parameters: [idp],
        get: {
          operationId: camel(`get ${singular(col)}`),
          tags: [col],
          summary: `Get a ${singular(col)}`,
          responses: { "200": { description: "OK", content: { "application/json": { schema: ref(T) } } }, ...errs([401, 404]) },
        },
        patch: {
          operationId: camel(`update ${singular(col)}`),
          tags: [col],
          summary: `Update a ${singular(col)}`,
          requestBody: { required: true, content: { "application/merge-patch+json": { schema: ref(`${T}Input`) } } },
          responses: { "200": { description: "OK", content: { "application/json": { schema: ref(T) } } }, ...errs([400, 401, 404, 422]) },
        },
        delete: {
          operationId: camel(`delete ${singular(col)}`),
          tags: [col],
          summary: `Delete a ${singular(col)}`,
          responses: { "204": { description: "Deleted" }, ...errs([401, 404]) },
        },
      };
    }
    const doc: Record<string, unknown> = {
      openapi: "3.1.0",
      info: { title: o.str("title", "Example API")!, version: o.str("apiVersion", "1.0.0")! },
      ...(server ? { servers: [{ url: server }] } : {}),
      ...(auth !== "none" ? { security: [{ [auth]: [] }] } : {}),
      paths,
      components: {
        ...(auth === "bearer"
          ? { securitySchemes: { bearer: { type: "http", scheme: "bearer", bearerFormat: "JWT" } } }
          : auth === "apiKey"
            ? { securitySchemes: { apiKey: { type: "apiKey", in: "header", name: "X-API-Key" } } }
            : {}),
        schemas,
      },
    };
    const json = o.choice("format", ["yaml", "json"], "yaml") === "json";
    return out(
      json ? JSON.stringify(doc, null, 2) + "\n" : stringify(doc, { lineWidth: 0 }),
      json ? "openapi.json" : "openapi.yaml",
      json ? "application/json" : "application/yaml",
      { paths: Object.keys(paths).length },
    );
  }),
});

function loadDoc(text: string): Record<string, unknown> {
  const { doc } = parseRouteInput(text);
  if (!doc) fail("INVALID_SPEC", ["This tool needs an OpenAPI document (JSON or YAML).", "ឧបករណ៍នេះត្រូវការឯកសារ OpenAPI (JSON ឬ YAML)។"]);
  return doc;
}
const asRec = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

function resolveRef(doc: Record<string, unknown>, ref: string): unknown {
  if (!ref.startsWith("#/")) return undefined;
  let cur: unknown = doc;
  for (const part of ref.slice(2).split("/")) {
    cur = asRec(cur)[part.replace(/~1/g, "/").replace(/~0/g, "~")];
    if (cur === undefined) return undefined;
  }
  return cur;
}
function collectRefs(v: unknown, acc: string[], depth = 0): void {
  if (depth > 60) return;
  if (Array.isArray(v)) v.forEach((x) => collectRefs(x, acc, depth + 1));
  else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (k === "$ref" && typeof x === "string") acc.push(x);
      else collectRefs(x, acc, depth + 1);
    }
  }
}

const contractValidator = defineTool({
  nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់កិច្ចសន្យា REST API",
  desc: [
    "Validates an OpenAPI document as a REST contract: required fields, path parameters declared and matching, 2xx responses, unique operationIds, resolvable $refs, request bodies on GET, security references and unused schemas.",
    "ផ្ទៀងផ្ទាត់ឯកសារ OpenAPI ជាកិច្ចសន្យា REST៖ វាលចាំបាច់ path parameter ត្រូវបានប្រកាសនិងត្រូវគ្នា ចម្លើយ 2xx operationId មិនស្ទួន $ref អាចដោះស្រាយបាន request body លើ GET ការយោងសុវត្ថិភាព និង schema ដែលមិនប្រើ។",
  ],
  use: [
    "Use it before publishing or generating code from a contract to catch structural mistakes.",
    "ប្រើវាមុនផ្សព្វផ្សាយ ឬបង្កើតកូដពីកិច្ចសន្យា ដើម្បីចាប់កំហុសរចនាសម្ព័ន្ធ។",
  ],
  kind: "validator",
  options: [
    areaOpt("input", SAMPLE_SPEC, ["The OpenAPI 3.x document (JSON or YAML).", "ឯកសារ OpenAPI 3.x (JSON ឬ YAML)។"]),
    boolOpt("strict", false, ["Treat warnings as errors in the verdict.", "ចាត់ទុកការព្រមានជាកំហុសក្នុងសេចក្តីសម្រេច។"]),
  ],
  samples: [
    { input: SAMPLE_SPEC },
    {
      input:
        "openapi: 3.1.0\ninfo: { title: Broken }\npaths:\n  /a/{id}:\n    get:\n      operationId: dup\n      responses: { \"404\": { description: x } }\n    post:\n      operationId: dup\n      requestBody: { content: { application/json: { schema: { $ref: '#/components/schemas/Nope' } } } }\n      responses: {}\n",
      options: { strict: true },
    },
  ],
  limits: [
    "A structural REST-contract check, not a full OpenAPI schema validation (use the OpenAPI linter for that).",
    "ការត្រួតពិនិត្យរចនាសម្ព័ន្ធកិច្ចសន្យា REST មិនមែនការផ្ទៀងផ្ទាត់ OpenAPI schema ពេញលេញទេ។",
  ],
  related: ["rest-api-contract-generator", "rest-api-best-practices-checker", "rest-api-design-analyzer"],
  ui: { inputLanguage: "yaml", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const doc = loadDoc(text);
    const f: Finding[] = [];
    const add = (rule: string, severity: Finding["severity"], path: string, message: string, fix: string) =>
      f.push({ rule, severity, path, message, fix });
    const ver = String(doc.openapi ?? doc.swagger ?? "");
    if (!ver) add("openapi-version", "error", "openapi", "The openapi version field is missing.", "Add openapi: 3.1.0.");
    else if (!/^3\./.test(ver))
      add("openapi-version", "warning", "openapi", `Version ${ver} is not OpenAPI 3.x.`, "Convert the document to OpenAPI 3.1.");
    const info = asRec(doc.info);
    if (!info.title) add("info-title", "error", "info.title", "info.title is missing.", "Add info.title.");
    if (!info.version) add("info-version", "error", "info.version", "info.version is missing.", "Add info.version.");
    if (!Array.isArray(doc.servers) || !doc.servers.length)
      add("servers", "info", "servers", "No servers declared.", "Add servers with the https base URL.");
    const ids = new Map<string, string>();
    const schemes = Object.keys(asRec(asRec(doc.components).securitySchemes));
    for (const [p, item] of Object.entries(asRec(doc.paths))) {
      if (!p.startsWith("/")) add("path-slash", "error", p, 'Paths must start with "/".', `/${p}`);
      const tpl = [...p.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
      const shared = Array.isArray(asRec(item).parameters) ? (asRec(item).parameters as unknown[]) : [];
      for (const [m, opv] of Object.entries(asRec(item))) {
        if (!["get", "post", "put", "patch", "delete", "head", "options", "trace"].includes(m)) continue;
        const op = asRec(opv);
        const where = `${m.toUpperCase()} ${p}`;
        const declared = [...shared, ...(Array.isArray(op.parameters) ? (op.parameters as unknown[]) : [])]
          .map((x) => asRec(x))
          .filter((x) => x.in === "path")
          .map((x) => String(x.name));
        for (const t of tpl)
          if (!declared.includes(t))
            add(
              "path-param-declared",
              "error",
              where,
              `Path parameter {${t}} is not declared in parameters.`,
              `Add a required path parameter named ${t}.`,
            );
        for (const d of declared)
          if (!tpl.includes(d))
            add(
              "path-param-unused",
              "error",
              where,
              `Declared path parameter "${d}" is not in the path template.`,
              "Remove it or fix the template.",
            );
        const responses = asRec(op.responses);
        if (!Object.keys(responses).length)
          add("responses-missing", "error", where, "The operation has no responses.", "Declare at least one success response.");
        else if (!Object.keys(responses).some((c) => /^2\d\d$|^2XX$|^default$/i.test(c)))
          add("no-success", "warning", where, "No 2xx response is declared.", "Declare the success response.");
        if (typeof op.operationId === "string") {
          if (ids.has(op.operationId))
            add(
              "operation-id-unique",
              "error",
              where,
              `operationId "${op.operationId}" is already used by ${ids.get(op.operationId)}.`,
              "Make operationIds unique.",
            );
          else ids.set(op.operationId, where);
        } else add("operation-id", "warning", where, "operationId is missing.", "Add a unique operationId for code generators.");
        if (["get", "delete", "head"].includes(m) && op.requestBody)
          add(
            "body-on-get",
            "warning",
            where,
            `${m.toUpperCase()} with a requestBody is not portable.`,
            "Move the data to query parameters or use POST.",
          );
        if (
          m === "post" &&
          responses["201"] === undefined &&
          !tpl.length &&
          Object.keys(responses).length &&
          responses["200"] !== undefined
        )
          add(
            "post-201",
            "info",
            where,
            "POST on a collection answers 200; 201 Created with Location is expected for creation.",
            "Return 201 and a Location header.",
          );
        for (const s of Array.isArray(op.security) ? (op.security as unknown[]) : [])
          for (const name of Object.keys(asRec(s)))
            if (!schemes.includes(name))
              add(
                "security-ref",
                "error",
                where,
                `Security requirement "${name}" is not defined in components.securitySchemes.`,
                "Define the scheme or fix the name.",
              );
      }
    }
    for (const s of Array.isArray(doc.security) ? (doc.security as unknown[]) : [])
      for (const name of Object.keys(asRec(s)))
        if (!schemes.includes(name))
          add(
            "security-ref",
            "error",
            "security",
            `Security requirement "${name}" is not defined in components.securitySchemes.`,
            "Define the scheme or fix the name.",
          );
    const refs: string[] = [];
    collectRefs(doc, refs);
    for (const r of new Set(refs))
      if (resolveRef(doc, r) === undefined)
        add("ref-resolve", "error", r, `$ref ${r} does not resolve.`, "Define the target or fix the reference.");
    const used = new Set(refs.filter((r) => r.startsWith("#/components/schemas/")).map((r) => r.slice(21)));
    for (const name of Object.keys(asRec(asRec(doc.components).schemas)))
      if (!used.has(name))
        add("schema-unused", "info", `components.schemas.${name}`, `Schema "${name}" is never referenced.`, "Remove it or reference it.");
    const strict = o.bool("strict", false);
    const errors = f.filter((x) => x.severity === "error").length;
    const warns = f.filter((x) => x.severity === "warning").length;
    return out(
      `${findingsText(f) || "No contract problems found."}\n\nVerdict: ${errors || (strict && warns) ? "FAIL" : "PASS"} (${errors} errors, ${warns} warnings, ${f.length - errors - warns} notes, ${ids.size} operations with ids)\n`,
      "contract-report.txt",
      "text/plain",
      { errors, warnings: warns },
    );
  }),
});

/* ---------------------------------------------------------------- analyzer / best practices */

function inventory(routes: RouteOp[]) {
  const byRes = new Map<string, Set<string>>();
  for (const r of routes) {
    const res = resourceOf(r.path);
    const { segs } = splitPath(r.path);
    const item = segs.length > 0 && isParamSeg(segs[segs.length - 1]);
    const key = res;
    const set = byRes.get(key) ?? new Set<string>();
    set.add(`${r.method}${item ? ":item" : ":collection"}`);
    byRes.set(key, set);
  }
  return byRes;
}

const analyzer = defineTool({
  nameKh: "ឧបករណ៍វិភាគការរចនា REST API",
  desc: [
    "Analyses an API design from an OpenAPI document or a route list: operations and resources, method mix, nesting depth, CRUD completeness per resource, naming problems and a design score with the top issues to fix.",
    "វិភាគការរចនា API ពីឯកសារ OpenAPI ឬបញ្ជីផ្លូវ៖ ប្រតិបត្តិការ និង resource ការលាយ method ជម្រៅ nested ភាពពេញលេញ CRUD ក្នុងមួយ resource បញ្ហាដាក់ឈ្មោះ និងពិន្ទុរចនា ជាមួយបញ្ហាសំខាន់ៗដែលត្រូវកែ។",
  ],
  use: [
    "Use it for a quick overview and health score of an existing API surface.",
    "ប្រើវាសម្រាប់ទិដ្ឋភាពទូទៅ និងពិន្ទុសុខភាពរហ័សនៃផ្ទៃ API ដែលមានស្រាប់។",
  ],
  kind: "analyzer",
  options: [
    areaOpt("input", SAMPLE_SPEC, ROUTES_DESC),
    numOpt("maxDepth", 2, 1, 6, ["Maximum nesting depth considered healthy.", "ជម្រៅ nested អតិបរមាដែលចាត់ថាមានសុខភាពល្អ។"]),
  ],
  samples: [
    { input: SAMPLE_SPEC },
    {
      input: "GET /getUsers\nPOST /users\nGET /users/{id}\nGET /users/{id}/orders/{orderId}/items/{itemId}/notes\nDELETE /user/{user_id}/",
      options: { maxDepth: 3 },
    },
  ],
  limits: [
    "Heuristics over paths and, for OpenAPI, operations; it does not call the API.",
    "ហ្វឺរីស្ទិកលើផ្លូវ និងប្រតិបត្តិការ (សម្រាប់ OpenAPI) វាមិនហៅ API ទេ។",
  ],
  related: ["rest-api-best-practices-checker", "rest-api-naming-validator", "rest-api-contract-validator"],
  ui: { inputLanguage: "yaml", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const { routes } = parseRouteInput(text);
    const maxDepth = o.int("maxDepth", 2, 1, 6);
    const methods: Record<string, number> = {};
    for (const r of routes) methods[r.method] = (methods[r.method] ?? 0) + 1;
    const inv = inventory(routes);
    let deepest = 0;
    const deep: string[] = [];
    for (const r of routes) {
      const d = splitPath(r.path).segs.filter((s, i, a) => !isParamSeg(s) && isParamSeg(a[i + 1] ?? "")).length;
      if (d > deepest) deepest = d;
      if (d > maxDepth) deep.push(`${r.method} ${r.path}`);
    }
    const findings = [...routes.flatMap((r) => checkPath(r.path, r.method)), ...checkConsistency(routes.map((r) => r.path))].filter(
      (x) => x.rule !== "nesting-depth",
    );
    const errors = findings.filter((x) => x.severity === "error").length;
    const warns = findings.filter((x) => x.severity === "warning").length;
    const crud = [...inv.entries()].map(([res, set]) => {
      const has = (m: string, k: string) => set.has(`${m}:${k}`);
      const miss = [
        !has("GET", "collection") && "list",
        !has("POST", "collection") && "create",
        !has("GET", "item") && "read",
        !(has("PUT", "item") || has("PATCH", "item")) && "update",
        !has("DELETE", "item") && "delete",
      ].filter(Boolean);
      return `  /${res}: ${miss.length ? "missing " + miss.join(", ") : "complete CRUD"}`;
    });
    const score = Math.max(0, Math.min(100, 100 - errors * 8 - warns * 3 - deep.length * 4));
    return out(
      `# Overview\nOperations: ${routes.length}\nResources: ${inv.size}\nMethods: ${Object.entries(methods)
        .map(([m, n]) => `${m} ${n}`)
        .join(
          ", ",
        )}\nDeepest nesting: ${deepest} (limit ${maxDepth})\n\n# CRUD coverage (a resource without full CRUD is fine when intentional)\n${crud.join("\n")}\n\n# Naming and consistency (${errors} errors, ${warns} warnings)\n${findingsText(findings.slice(0, 15)) || "none"}${findings.length > 15 ? `\n... and ${findings.length - 15} more` : ""}\n${deep.length ? `\n# Too deep\n${deep.slice(0, 10).join("\n")}\n` : ""}\nDesign score: ${score}/100\n`,
      "design-analysis.txt",
      "text/plain",
      { operations: routes.length, resources: inv.size, score },
    );
  }),
});

interface Check {
  id: string;
  title: string;
  run: (c: Ctx) => { status: "pass" | "fail" | "na"; detail?: string; fix?: string };
}
interface Ctx {
  routes: RouteOp[];
  doc?: Record<string, unknown>;
}
const hasOps = (c: Ctx) => c.routes.some((r) => r.op);
const CHECKS: Check[] = [
  {
    id: "naming",
    title: "URL naming is lower-case kebab-case with no verbs, extensions or trailing slashes",
    run: (c) => {
      const bad = c.routes
        .flatMap((r) => checkPath(r.path, r.method))
        .filter((f) => ["case", "underscore", "verb-in-path", "file-extension", "trailing-slash", "double-slash"].includes(f.rule));
      return bad.length
        ? { status: "fail", detail: `${bad.length} problems, first: ${bad[0].path} (${bad[0].rule})`, fix: bad[0].fix }
        : { status: "pass" };
    },
  },
  {
    id: "plural",
    title: "Collections are plural nouns",
    run: (c) => {
      const bad = c.routes.flatMap((r) => checkPath(r.path, r.method)).filter((f) => f.rule === "singular-collection");
      return bad.length ? { status: "fail", detail: bad[0].message, fix: bad[0].fix } : { status: "pass" };
    },
  },
  {
    id: "versioning",
    title: "The API is versioned",
    run: (c) => {
      const url = c.routes.some((r) => /^\/v\d+\b/i.test(r.path)) || /\/v\d+\b/i.test(JSON.stringify(c.doc?.servers ?? ""));
      const h = c.doc ? JSON.stringify(c.doc).toLowerCase().includes("api-version") || JSON.stringify(c.doc).includes("vnd.") : false;
      return url || h
        ? { status: "pass" }
        : {
            status: "fail",
            detail: "No /vN prefix, version header or vendor media type found.",
            fix: "Prefix paths with /v1 (or put it in the server URL).",
          };
    },
  },
  {
    id: "depth",
    title: "Nesting is at most 2 resource levels",
    run: (c) => {
      const bad = c.routes.filter(
        (r) => splitPath(r.path).segs.filter((s, i, a) => !isParamSeg(s) && isParamSeg(a[i + 1] ?? "")).length > 2,
      );
      return bad.length
        ? { status: "fail", detail: `${bad[0].method} ${bad[0].path}`, fix: "Address deep resources directly by id." }
        : { status: "pass" };
    },
  },
  {
    id: "method-semantics",
    title: "POST on a collection creates, PUT/PATCH/DELETE target one item",
    run: (c) => {
      const bad = c.routes.filter(
        (r) =>
          ["PUT", "PATCH", "DELETE"].includes(r.method) &&
          !isParamSeg(splitPath(r.path).segs.slice(-1)[0] ?? "") &&
          !/\/(me|self|current|settings|profile)$/i.test(r.path),
      );
      return bad.length
        ? {
            status: "fail",
            detail: `${bad[0].method} ${bad[0].path} targets a collection`,
            fix: "Use an item URL (/things/{id}) or a bulk endpoint.",
          }
        : { status: "pass" };
    },
  },
  {
    id: "pagination",
    title: "Collection GETs are paginated",
    run: (c) => {
      if (!hasOps(c)) return { status: "na" };
      const cols = c.routes.filter(
        (r) => r.method === "GET" && !isParamSeg(splitPath(r.path).segs.slice(-1)[0] ?? "") && !/\/(me|health|search)$/i.test(r.path),
      );
      const bad = cols.filter(
        (r) =>
          !JSON.stringify(r.op?.parameters ?? []).match(/"name":"(limit|page|cursor|offset|per_page|page_size|pageSize|size|after|first)"/),
      );
      return bad.length
        ? {
            status: "fail",
            detail: `${bad[0].path} has no pagination parameter`,
            fix: "Add limit and cursor (or page) parameters and Link headers.",
          }
        : { status: "pass" };
    },
  },
  {
    id: "errors",
    title: "Operations declare 4xx error responses",
    run: (c) => {
      if (!hasOps(c)) return { status: "na" };
      const bad = c.routes.filter((r) => !Object.keys(asRec(r.op?.responses)).some((k) => /^4/.test(k) || k === "default"));
      return bad.length
        ? {
            status: "fail",
            detail: `${bad.length} operations, first: ${bad[0].method} ${bad[0].path}`,
            fix: "Declare 400/401/404/422 (or default) with a Problem schema.",
          }
        : { status: "pass" };
    },
  },
  {
    id: "problem-json",
    title: "Errors use application/problem+json (RFC 9457)",
    run: (c) => {
      if (!c.doc) return { status: "na" };
      return JSON.stringify(c.doc).includes("problem+json")
        ? { status: "pass" }
        : { status: "fail", detail: "No problem+json content type found.", fix: "Return errors as application/problem+json." };
    },
  },
  {
    id: "auth",
    title: "Authentication is declared",
    run: (c) => {
      if (!c.doc) return { status: "na" };
      return Object.keys(asRec(asRec(c.doc.components).securitySchemes)).length || c.doc.securityDefinitions
        ? { status: "pass" }
        : { status: "fail", detail: "No security schemes.", fix: "Declare a bearer/OAuth2 scheme and apply it with security." };
    },
  },
  {
    id: "post-201",
    title: "Creating POST answers 201 Created",
    run: (c) => {
      if (!hasOps(c)) return { status: "na" };
      const posts = c.routes.filter(
        (r) =>
          r.method === "POST" &&
          r.op &&
          !isParamSeg(splitPath(r.path).segs.slice(-1)[0] ?? "") &&
          !/(search|login|token|bulk|batch|export|import)/i.test(r.path),
      );
      const bad = posts.filter((r) => !asRec(r.op?.responses)["201"] && !asRec(r.op?.responses)["202"]);
      return bad.length
        ? { status: "fail", detail: `${bad[0].path} has no 201`, fix: "Return 201 with a Location header." }
        : { status: "pass" };
    },
  },
  {
    id: "delete-204",
    title: "DELETE answers 204 (or 200/202)",
    run: (c) => {
      if (!hasOps(c)) return { status: "na" };
      const bad = c.routes.filter((r) => r.method === "DELETE" && r.op && !["200", "202", "204"].some((k) => k in asRec(r.op?.responses)));
      return bad.length ? { status: "fail", detail: `${bad[0].path}`, fix: "Return 204 No Content on success." } : { status: "pass" };
    },
  },
  {
    id: "no-get-body",
    title: "GET and DELETE have no request body",
    run: (c) => {
      if (!hasOps(c)) return { status: "na" };
      const bad = c.routes.filter((r) => ["GET", "DELETE", "HEAD"].includes(r.method) && r.op?.requestBody);
      return bad.length
        ? { status: "fail", detail: `${bad[0].method} ${bad[0].path}`, fix: "Use query parameters or POST." }
        : { status: "pass" };
    },
  },
  {
    id: "idempotency",
    title: "Creating POSTs accept an Idempotency-Key",
    run: (c) => {
      if (!hasOps(c)) return { status: "na" };
      const posts = c.routes.filter((r) => r.method === "POST" && r.op);
      if (!posts.length) return { status: "na" };
      return JSON.stringify(c.doc).toLowerCase().includes("idempotency")
        ? { status: "pass" }
        : {
            status: "fail",
            detail: "No Idempotency-Key header documented.",
            fix: "Accept Idempotency-Key on POST (and PATCH) that create or charge.",
          };
    },
  },
  {
    id: "rate-limit",
    title: "429 Too Many Requests is documented",
    run: (c) => {
      if (!hasOps(c)) return { status: "na" };
      return c.routes.some((r) => "429" in asRec(r.op?.responses))
        ? { status: "pass" }
        : { status: "fail", detail: "No 429 response declared.", fix: "Document 429 with Retry-After." };
    },
  },
  {
    id: "https",
    title: "Servers use https",
    run: (c) => {
      const s = Array.isArray(c.doc?.servers) ? (c.doc!.servers as unknown[]).map((x) => String(asRec(x).url)) : [];
      if (!s.length) return { status: "na" };
      const bad = s.filter((u) => /^http:\/\//i.test(u) && !/localhost|127\.0\.0\.1/.test(u));
      return bad.length ? { status: "fail", detail: bad[0], fix: "Serve the API over https only." } : { status: "pass" };
    },
  },
  {
    id: "operation-docs",
    title: "Operations have an operationId and a summary",
    run: (c) => {
      if (!hasOps(c)) return { status: "na" };
      const bad = c.routes.filter((r) => !r.op?.operationId || !r.op?.summary);
      return bad.length
        ? {
            status: "fail",
            detail: `${bad.length} operations, first: ${bad[0].method} ${bad[0].path}`,
            fix: "Add operationId and summary.",
          }
        : { status: "pass" };
    },
  },
  {
    id: "tags",
    title: "Operations are grouped with tags",
    run: (c) => {
      if (!hasOps(c)) return { status: "na" };
      const bad = c.routes.filter((r) => !Array.isArray(r.op?.tags) || !(r.op!.tags as unknown[]).length);
      return bad.length ? { status: "fail", detail: `${bad.length} untagged`, fix: "Add a tag per resource." } : { status: "pass" };
    },
  },
];

const bestPractices = defineTool({
  nameKh: "ឧបករណ៍ពិនិត្យការអនុវត្តល្អបំផុតរបស់ REST API",
  desc: [
    "Checks an API against 16 REST best practices (naming, plural nouns, versioning, nesting, method semantics, pagination, error declarations, problem+json, auth, 201/204, idempotency, rate limits, https, documentation) with pass, fail and not-assessable results and a fix for each failure.",
    "ពិនិត្យ API តាមការអនុវត្តល្អបំផុត REST 16 (ដាក់ឈ្មោះ នាមពហុវចនៈ កំណែ nested ន័យ method ការបែងចែកទំព័រ ការប្រកាសកំហុស problem+json auth 201/204 idempotency rate limit https ឯកសារ) ជាមួយលទ្ធផល ជាប់ បរាជ័យ មិនអាចវាយតម្លៃ និងការកែតម្រូវសម្រាប់ការបរាជ័យនីមួយៗ។",
  ],
  use: [
    "Use it as a pre-release checklist; feed an OpenAPI document for the full check, or routes for the path rules only.",
    "ប្រើវាជាបញ្ជីត្រួតពិនិត្យមុនចេញផ្សាយ ផ្តល់ឯកសារ OpenAPI សម្រាប់ការត្រួតពិនិត្យពេញលេញ ឬផ្លូវសម្រាប់ច្បាប់ផ្លូវតែប៉ុណ្ណោះ។",
  ],
  kind: "validator",
  options: [areaOpt("input", SAMPLE_SPEC, ROUTES_DESC), boolOpt("onlyFailures", false, ["Hide passing checks.", "លាក់ការត្រួតពិនិត្យដែលជាប់។"])],
  samples: [
    { input: SAMPLE_SPEC },
    {
      input: "GET /getUsers\nPOST /users\nPUT /users\nGET /v1/users/{id}/orders/{orderId}/items/{itemId}",
      options: { onlyFailures: true },
    },
  ],
  limits: [
    "Checks that need response details are marked N/A when only routes are supplied.",
    "ការត្រួតពិនិត្យដែលត្រូវការព័ត៌មានចម្លើយត្រូវបានសម្គាល់ N/A នៅពេលផ្តល់តែផ្លូវ។",
  ],
  related: ["rest-api-design-analyzer", "rest-api-naming-validator", "rest-api-contract-validator"],
  ui: { inputLanguage: "yaml", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const { routes, doc } = parseRouteInput(text);
    const ctx: Ctx = { routes, doc };
    const only = o.bool("onlyFailures", false);
    let pass = 0,
      failN = 0,
      na = 0;
    const lines: string[] = [];
    for (const c of CHECKS) {
      const r = c.run(ctx);
      if (r.status === "pass") pass++;
      else if (r.status === "fail") failN++;
      else na++;
      if (only && r.status !== "fail") continue;
      lines.push(
        `[${r.status === "pass" ? "PASS" : r.status === "fail" ? "FAIL" : " N/A"}] ${c.title}${r.detail ? `\n       ${r.detail}` : ""}${r.fix ? `\n       fix: ${r.fix}` : ""}`,
      );
    }
    return out(
      `${lines.join("\n")}\n\nResult: ${pass} passed, ${failN} failed, ${na} not assessable of ${CHECKS.length} checks\n`,
      "best-practices.txt",
      "text/plain",
      { pass, fail: failN, na },
    );
  }),
});

export const REST_TOOLS_2: ApiToolMap = {
  "rest-api-search-endpoint-generator": search,
  "rest-api-bulk-operation-generator": bulk,
  "rest-api-response-wrapper-generator": wrapper,
  "rest-api-status-code-selector": statusSelector,
  "rest-api-problem-details-generator": problemDetails,
  "rest-api-idempotency-key-generator": idemKey,
  "rest-api-idempotency-tester": idemTester,
  "rest-api-hateoas-link-generator": hateoas,
  "rest-api-contract-generator": contractGen,
  "rest-api-contract-validator": contractValidator,
  "rest-api-design-analyzer": analyzer,
  "rest-api-best-practices-checker": bestPractices,
};
