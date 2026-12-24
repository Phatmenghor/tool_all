/* API Tools: mock API and test data tools (part 1; part 2 lives in mock-2.ts). Everything is generated and simulated in memory in the browser. */
import { Opts } from "../../shared/opts";
import { ar, box, nu, se, tx, bo, D } from "../core/an-kit";
import { shq } from "../core/request";
import { xmlEsc } from "../core/codeesc";
import { Faker, Rng, genFromSchema, isObj, safeKey, type Obj } from "../core/mockdata";
import { DEFAULT_FIELDS, makeRows, parseFields, validateAgainst } from "../core/mockfields";
import { formatSim, reasonOf, simulate, type MockDef, type MockRoute } from "../core/mockgen";
import { genGql, parseSdl, parseSelection, type Selection } from "../core/mockgql";
import { fail, fromBoth, fromForm, fromText, jsonOut, out, defineTool, type ApiToolMap } from "../core/spec";
import {
  serverCode,
  LIST_SAMPLE,
  NOT_HOSTED,
  OPENAPI_SAMPLE,
  baseUrlOpt,
  countOpt,
  defFromInput,
  delayOpt,
  localeOpt,
  locOf,
  nameOpt,
  parseHeaderLines,
  rawResponse,
  seedOf,
  seedOpt,
} from "./mock-common";
import { MOCK_TOOLS_2 } from "./mock-2";

const ENDPOINT_BOX = box(
  "Endpoints, one per line (GET /users/{id} -> 200 - summary), an OpenAPI/Swagger document (JSON or YAML) or a mock definition JSON.",
  "endpoint មួយបន្ទាត់ក្នុងមួយ (GET /users/{id} -> 200 - សង្ខេប) ឯកសារ OpenAPI/Swagger (JSON ឬ YAML) ឬនិយមន័យ mock JSON។",
);
const FIELDS_BOX = box(
  "Fields, one per line or comma separated: name:kind or name:kind(args), for example age:int(18,60). Empty = a sample user.",
  "វាល មួយបន្ទាត់ក្នុងមួយ ឬបំបែកដោយក្បៀស៖ name:kind ឬ name:kind(args) ឧទាហរណ៍ age:int(18,60)។ ទទេ = អ្នកប្រើគំរូ។",
  false,
);

const KINDS_LIMIT: [string, string] = [
  "Fake data only (seeded generator). Dates are relative to 2024-01-01 so output never depends on the clock.",
  "ទិន្នន័យក្លែងក្លាយប៉ុណ្ណោះ (កម្មវិធីបង្កើតតាម seed)។ កាលបរិច្ឆេទផ្អែកលើ 2024-01-01 ដូច្នេះលទ្ធផលមិនអាស្រ័យលើនាឡិកាទេ។",
];
const lim = (extra: [string, string]): [string, string] => [`${NOT_HOSTED[0]} ${extra[0]}`, `${NOT_HOSTED[1]} ${extra[1]}`];

const mockRest = defineTool({
  nameKh: "កម្មវិធីបង្កើត Mock REST API",
  desc: [
    "Turns an endpoint list or an OpenAPI document into a complete mock definition: one route per operation with seeded example bodies, status codes, auth flags and optional delay.",
    "បំប្លែងបញ្ជី endpoint ឬឯកសារ OpenAPI ទៅជានិយមន័យ mock ពេញលេញ៖ route មួយសម្រាប់មួយប្រតិបត្តិការ ជាមួយខ្លឹមសារគំរូតាម seed កូដស្ថានភាព និងការពន្យារពេលជាជម្រើស។",
  ],
  use: [
    "Start here when you need a front end or test to run before the real API exists; feed the result to Mock API Server.",
    "ចាប់ផ្តើមនៅទីនេះពេលអ្នកត្រូវការឲ្យ front end ឬតេស្តដំណើរការមុន API ពិតមាន រួចបញ្ជូនលទ្ធផលទៅ Mock API Server។",
  ],
  kind: "generator",
  options: [ENDPOINT_BOX, seedOpt(), localeOpt(), delayOpt(0), nameOpt("mock-api")],
  samples: [{ input: LIST_SAMPLE }, { input: OPENAPI_SAMPLE, options: { locale: "km", delayMs: 150, seed: "demo" } }],
  limits: lim(KINDS_LIMIT),
  related: ["mock-api-server", "mock-api-endpoint-builder", "openapi-mock-server-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "json" },
  run: fromText((text, o) => {
    const def = defFromInput(text, seedOf(o), locOf(o), o.int("delayMs", 0, 0, 60000), o.str("name", "mock-api") ?? "mock-api");
    return jsonOut(def, "mock-definition.json", { routes: def.routes.length });
  }),
});

const endpointBuilder = defineTool({
  nameKh: "កម្មវិធីបង្កើត Mock API Endpoint",
  desc: [
    "Builds one mock route from a form (method, path, status, content type, headers, body, delay, auth) and shows the route JSON, the cURL call and the answer the mock would give.",
    "បង្កើត mock route មួយពីទម្រង់ (method path status content type header body ការពន្យារ auth) ហើយបង្ហាញ route JSON ពាក្យបញ្ជា cURL និងចម្លើយដែល mock ឆ្លើយ។",
  ],
  use: [
    "Use it to design a single endpoint carefully, including path parameters and templated bodies, before adding it to a bigger definition.",
    "ប្រើវាដើម្បីរចនា endpoint មួយឲ្យល្អិតល្អន់ រួមទាំងប៉ារ៉ាម៉ែត្រផ្លូវ និងខ្លឹមសារដែលមាន template មុនបន្ថែមទៅនិយមន័យធំជាង។",
  ],
  kind: "builder",
  options: [
    se(
      "method",
      ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"],
      "GET",
      "HTTP method of the route.",
      "វិធីសាស្ត្រ HTTP របស់ route។",
    ),
    tx("path", "/users/{id}", "Route path; {name} is a path parameter.", "ផ្លូវ route; {name} ជាប៉ារ៉ាម៉ែត្រផ្លូវ។"),
    nu("status", 200, 100, 599, "Response status code.", "កូដស្ថានភាពឆ្លើយតប។"),
    tx("contentType", "application/json", "Response Content-Type (empty for no body).", "Content-Type នៃការឆ្លើយតប (ទទេ = គ្មានខ្លឹមសារ)។"),
    ar("headers", "X-Mock: true", "Extra response headers, one `Name: value` per line.", "header ឆ្លើយតបបន្ថែម មួយបន្ទាត់ក្នុងមួយ `Name: value`។"),
    ar(
      "body",
      '{"id": "{{request.params.id}}", "name": "{{faker.name}}"}',
      "Response body. {{request.query.x}}, {{request.params.x}}, {{faker.name}}, {{now}} are filled when the route is hit.",
      "ខ្លឹមសារឆ្លើយតប។ {{request.query.x}} {{request.params.x}} {{faker.name}} {{now}} ត្រូវបំពេញពេល route ត្រូវបានហៅ។",
    ),
    delayOpt(0),
    bo(
      "auth",
      false,
      "Require an Authorization header (any value is accepted by the mock).",
      "តម្រូវឲ្យមាន header Authorization (mock ទទួលយកតម្លៃណាក៏បាន)។",
    ),
    seedOpt(),
  ],
  samples: [
    { options: {} },
    {
      options: {
        method: "POST",
        path: "/orders",
        status: 201,
        body: '{"orderId": "{{uuid}}", "q": "{{request.query.q | default \\"none\\"}}"}',
        auth: true,
        delayMs: 300,
        headers: "Location: /orders/1\nX-Mock: true",
      },
    },
  ],
  limits: lim(["The template engine is a safe subset (no code execution).", " template engine ជាសំណុំរងសុវត្ថិភាព (មិនអនុវត្តកូដទេ)។"]),
  related: ["mock-rest-api-generator", "mock-api-dynamic-response-builder", "mock-api-server"],
  run: fromForm((o) => {
    const method = o.choice("method", ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const, "GET");
    let path = o.str("path", "/", true) ?? "/";
    if (!path.startsWith("/")) path = "/" + path;
    if (/[\s?#]/.test(path)) return fail("BAD_PATH", ["The path must not contain spaces, ? or #.", "ផ្លូវមិនត្រូវមានចន្លោះ ? ឬ # ទេ។"]);
    const status = o.int("status", 200, 100, 599);
    const ct = o.str("contentType", "", false, null, 100) ?? "";
    if (/[\r\n]/.test(ct)) return fail("BAD_HEADER", ["Content-Type must be a single line.", "Content-Type ត្រូវតែមួយបន្ទាត់។"]);
    const bodyRaw = o.str("body", "", false, null, 100000) ?? "";
    let body: unknown = bodyRaw || undefined;
    if (bodyRaw && /json/i.test(ct)) {
      try {
        body = JSON.parse(bodyRaw);
      } catch (e) {
        return fail("INVALID_JSON", ["The body is not valid JSON: {d}.", "ខ្លឹមសារមិនមែនជា JSON ត្រឹមត្រូវទេ៖ {d}។"], {
          d: e instanceof Error ? e.message : "",
        });
      }
    }
    const route: MockRoute = {
      method,
      path,
      status,
      contentType: bodyRaw ? ct : "",
      headers: parseHeaderLines(o.str("headers", "", false, null, 5000) ?? ""),
      ...(body !== undefined ? { body } : {}),
      ...(o.int("delayMs", 0, 0, 60000) ? { delayMs: o.int("delayMs", 0, 0, 60000) } : {}),
      ...(o.bool("auth") ? { auth: true } : {}),
    };
    const def: MockDef = { name: "endpoint", basePath: "", routes: [route] };
    const sample = path.replace(/\{[^}]+\}/g, "42");
    const req: { method: string; target: string; headers: Record<string, string> } = {
      method,
      target: sample,
      headers: route.auth ? { Authorization: "Bearer demo-not-a-secret" } : {},
    };
    const resp = simulate(def, req, seedOf(o));
    const curl = `curl -i -X ${method} ${shq("http://127.0.0.1:4010" + sample)}${route.auth ? " -H 'Authorization: Bearer <TOKEN>'" : ""}`;
    return out(
      `# Route definition\n${JSON.stringify(route, null, 2)}\n\n# cURL (against a local mock server such as the one from Mock API Server)\n${curl}\n\n# Simulated answer (in memory)\n${formatSim(req, resp)}\n`,
      "mock-endpoint.txt",
      "text/plain",
      { status, method },
    );
  }),
});

const SCHEMAS: Record<string, Obj> = {
  users: {
    type: "object",
    required: ["id", "name", "email"],
    properties: {
      id: { type: "integer", minimum: 1 },
      name: { type: "string" },
      email: { type: "string", format: "email" },
      createdAt: { type: "string", format: "date-time" },
    },
  },
  products: {
    type: "object",
    required: ["sku", "title", "price"],
    properties: {
      sku: { type: "string", pattern: "^[A-Z]{3}-[0-9]{4}$" },
      title: { type: "string" },
      price: { type: "number", minimum: 1, maximum: 500 },
      inStock: { type: "boolean" },
    },
  },
  orders: {
    type: "object",
    required: ["id", "status", "total"],
    properties: {
      id: { type: "string", format: "uuid" },
      status: { type: "string", enum: ["pending", "paid", "shipped"] },
      total: { type: "number", minimum: 5, maximum: 900 },
      placedAt: { type: "string", format: "date-time" },
    },
  },
};

const responseGen = defineTool({
  nameKh: "កម្មវិធីបង្កើតការឆ្លើយតប Mock API",
  desc: [
    "Generates a ready-made mock HTTP response (status line, headers, JSON body) from a built-in resource or your own JSON Schema, wrapped in a plain, data, paged or HAL envelope, and validates the result against the schema.",
    "បង្កើតការឆ្លើយតប HTTP mock ដែលរួចរាល់ (បន្ទាត់ស្ថានភាព header ខ្លឹមសារ JSON) ពីធនធានដែលមានស្រាប់ ឬ JSON Schema របស់អ្នក ក្នុងស្រោប plain data paged ឬ HAL ហើយផ្ទៀងផ្ទាត់លទ្ធផលតាម schema។",
  ],
  use: [
    "Use it to get a realistic payload for one response quickly, with a chosen envelope and status.",
    "ប្រើវាដើម្បីទទួលបាន payload ជាក់ស្តែងសម្រាប់ការឆ្លើយតបមួយយ៉ាងឆាប់ ជាមួយស្រោប និងស្ថានភាពដែលបានជ្រើស។",
  ],
  kind: "generator",
  options: [
    box(
      "Optional JSON Schema of one item. Empty = the built-in resource below.",
      "JSON Schema នៃធាតុមួយ (ជាជម្រើស)។ ទទេ = ធនធានដែលមានស្រាប់ខាងក្រោម។",
      false,
    ),
    se(
      "resource",
      ["users", "products", "orders"],
      "users",
      "Built-in resource used when no schema is given.",
      "ធនធានដែលមានស្រាប់ ប្រើពេលមិនមាន schema។",
    ),
    se(
      "envelope",
      ["none", "data", "paged", "hal"],
      "none",
      "Wrap the items: none, {data}, paged (items+meta) or HAL (_embedded, _links).",
      "ស្រោបធាតុ៖ none, {data}, paged (items+meta) ឬ HAL (_embedded, _links)។",
    ),
    countOpt(3, 100),
    nu("status", 200, 100, 599, "Status code of the response.", "កូដស្ថានភាពនៃការឆ្លើយតប។"),
    seedOpt(),
    localeOpt(),
  ],
  samples: [
    { options: {} },
    {
      input: JSON.stringify({
        type: "object",
        required: ["code", "qty"],
        properties: {
          code: { type: "string", pattern: "^[A-Z]{2}-[0-9]{3}$" },
          qty: { type: "integer", minimum: 1, maximum: 9 },
          owner: { type: "string", format: "email" },
        },
      }),
      options: { envelope: "hal", count: 2, locale: "km", seed: "k" },
    },
  ],
  limits: lim(KINDS_LIMIT),
  related: ["json-schema-mock-data-generator", "mock-error-response-generator", "api-sample-response-generator"],
  ui: { inputLanguage: "json", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const resource = o.choice("resource", ["users", "products", "orders"] as const, "users");
    let schema: unknown = SCHEMAS[resource];
    if (text.trim()) {
      try {
        schema = JSON.parse(text);
      } catch (e) {
        return fail("INVALID_JSON", ["The schema is not valid JSON: {d}.", "schema មិនមែនជា JSON ត្រឹមត្រូវទេ៖ {d}។"], {
          d: e instanceof Error ? e.message : "",
        });
      }
    }
    const f = new Faker(seedOf(o), locOf(o));
    const n = o.int("count", 3, 1, 100);
    const items = Array.from({ length: n }, () => genFromSchema(schema, { faker: f, root: schema }));
    const problems = items.flatMap((it, i) => validateAgainst(schema, schema, it).map((p) => `item ${i}: ${p}`));
    const env = o.choice("envelope", ["none", "data", "paged", "hal"] as const, "none");
    const base = `/${resource}`;
    const body: unknown =
      env === "none"
        ? items
        : env === "data"
          ? { data: items }
          : env === "paged"
            ? { items, meta: { page: 1, pageSize: n, total: n } }
            : { _embedded: { [resource]: items }, _links: { self: { href: base }, next: { href: `${base}?page=2` } }, count: n };
    const status = o.int("status", 200, 100, 599);
    const ct = env === "hal" ? "application/hal+json" : "application/json";
    const text2 = rawResponse(status, { "Content-Type": ct, "Cache-Control": "no-store" }, JSON.stringify(body, null, 2));
    return out(
      text2 +
        (problems.length
          ? `\n# Schema check: ${problems.length} problem(s)\n${problems.slice(0, 10).join("\n")}\n`
          : "\n# Schema check: every generated item is valid\n"),
      "mock-response.txt",
      "text/plain",
      { items: n, valid: problems.length === 0 },
    );
  }),
});

function parseSimLines(text: string): { method: string; target: string; body?: string }[] {
  const out: { method: string; target: string; body?: string }[] = [];
  for (const raw of text.split(/\n/).slice(0, 30)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^([A-Za-z]+)\s+(\S+)(?:\s+([\s\S]+))?$/.exec(line);
    if (!m)
      return fail(
        "BAD_SIM_LINE",
        ['"{l}" is not a request line: METHOD /path [json body].', '"{l}" មិនមែនបន្ទាត់សំណើទេ៖ METHOD /path [json body]។'],
        { l: line.slice(0, 60) },
      );
    out.push({ method: m[1].toUpperCase(), target: m[2], body: m[3] });
  }
  return out;
}

const SERVER_TARGETS = ["node", "express", "spring", "wiremock", "mockserver", "prism", "openapi"] as const;

const mockServer = defineTool({
  nameKh: "ម៉ាស៊ីនមេ Mock API",
  desc: [
    "Produces a runnable single-file mock server (Node http, Express, Spring Boot controller, WireMock mappings, MockServer expectations or a Prism command) from your endpoints, plus an in-browser request simulator that answers METHOD /path from the same definition.",
    "បង្កើត mock server ឯកសារតែមួយដែលដំណើរការបាន (Node http, Express, Spring Boot controller, WireMock mappings, MockServer expectations ឬពាក្យបញ្ជា Prism) ពី endpoint របស់អ្នក និងកម្មវិធីក្លែងធ្វើសំណើក្នុងកម្មវិធីរុករកដែលឆ្លើយ METHOD /path ពីនិយមន័យដូចគ្នា។",
  ],
  use: [
    "Use it to get a local server for front-end work or CI, and to try requests against the definition without starting anything.",
    "ប្រើវាដើម្បីទទួលបាន server ក្នុងម៉ាស៊ីនសម្រាប់ការងារ front-end ឬ CI និងសាកល្បងសំណើលើនិយមន័យដោយមិនចាំបាច់ចាប់ផ្តើមអ្វីទេ។",
  ],
  kind: "generator",
  options: [
    ENDPOINT_BOX,
    se("target", [...SERVER_TARGETS], "express", "Server flavour to generate.", "ប្រភេទ server ដែលត្រូវបង្កើត។"),
    ar(
      "simulate",
      "GET /users/7\nGET /missing",
      "Requests to answer in memory, one per line: METHOD /path?query [json body].",
      "សំណើដែលត្រូវឆ្លើយក្នុងអង្គចងចាំ មួយបន្ទាត់ក្នុងមួយ៖ METHOD /path?query [json body]។",
    ),
    se(
      "show",
      ["both", "code", "simulation"],
      "both",
      "What to print: the server code, the simulation or both.",
      "អ្វីដែលត្រូវបង្ហាញ៖ កូដ server ការក្លែងធ្វើ ឬទាំងពីរ។",
    ),
    tx("package", "com.example.mock", "Java package for the Spring target.", "ឈ្មោះ package Java សម្រាប់ Spring។"),
    seedOpt(),
    localeOpt(),
    delayOpt(0),
  ],
  samples: [
    {
      input: LIST_SAMPLE,
      options: { target: "node", simulate: 'GET /users\nGET /users/5\nPOST /users {"name":"Dara"}\nDELETE /users/5\nPATCH /users' },
    },
    {
      input: OPENAPI_SAMPLE,
      options: { target: "spring", show: "both", simulate: "GET /pets/3\nGET /pets?limit=2\nPUT /pets", delayMs: 200 },
    },
  ],
  limits: lim([
    "The generated servers bind to 127.0.0.1 and accept any Authorization value; they are for local development and CI, not production.",
    " server ដែលបង្កើតភ្ជាប់ទៅ 127.0.0.1 ហើយទទួលតម្លៃ Authorization ណាក៏បាន ប្រើសម្រាប់ការអភិវឌ្ឍក្នុងម៉ាស៊ីន និង CI មិនមែនសម្រាប់ផលិតកម្មទេ។",
  ]),
  related: ["mock-rest-api-generator", "openapi-mock-server-generator", "api-sample-request-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "code" },
  run: fromBoth((text, o) => {
    const def = defFromInput(text, seedOf(o), locOf(o), o.int("delayMs", 0, 0, 60000));
    const target = o.choice("target", SERVER_TARGETS, "express");
    const code = serverCode(def, target, o.str("package", "com.example.mock") ?? "com.example.mock");
    const reqs = parseSimLines(o.str("simulate", "", false, null, 20000) ?? "");
    const sim = reqs
      .map((r) =>
        formatSim(
          { method: r.method, target: r.target },
          simulate(def, { ...r, headers: { "content-type": "application/json" } }, seedOf(o)),
        ),
      )
      .join("\n\n");
    const show = o.choice("show", ["both", "code", "simulation"] as const, "both");
    const parts: string[] = [];
    if (show !== "simulation") parts.push(code.text);
    if (show !== "code")
      parts.push(`=== In-browser simulation (${reqs.length} request(s), nothing is sent) ===\n${sim || "(no requests given)"}\n`);
    return out(parts.join("\n"), code.file, "text/plain", { routes: def.routes.length, target });
  }),
});

const jsonApiGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត Mock JSON API",
  desc: [
    "Generates a JSON:API 1.1 document (data, attributes, links, meta, jsonapi version) for a resource type from a field list, as a single resource or a collection.",
    "បង្កើតឯកសារ JSON:API 1.1 (data attributes links meta កំណែ jsonapi) សម្រាប់ប្រភេទធនធានមួយពីបញ្ជីវាល ជាធនធានតែមួយ ឬបណ្តុំ។",
  ],
  use: [
    "Use it when your client expects the JSON:API shape rather than a plain JSON array.",
    "ប្រើវាពេល client របស់អ្នករំពឹងរូបរាង JSON:API មិនមែនអារេ JSON ធម្មតា។",
  ],
  kind: "generator",
  options: [
    FIELDS_BOX,
    tx(
      "type",
      "users",
      "JSON:API resource type (plural noun, letters, digits, - or _).",
      "ប្រភេទធនធាន JSON:API (នាមពហុវចនៈ អក្សរ លេខ - ឬ _)។",
    ),
    se("shape", ["collection", "single"], "collection", "Return a collection or a single resource object.", "ត្រឡប់បណ្តុំ ឬ object ធនធានតែមួយ។"),
    countOpt(3, 100),
    tx("baseUrl", "https://api.example.test", "Base URL used in links.", "URL មូលដ្ឋានដែលប្រើក្នុង links។"),
    seedOpt(),
    localeOpt(),
  ],
  samples: [
    { options: {} },
    {
      input: "title:sentence\nauthor:name\npublished:date\nrating:float(1,5)",
      options: { type: "articles", shape: "single", seed: "7", locale: "km" },
    },
  ],
  limits: lim(KINDS_LIMIT),
  related: ["mock-json-api-generator", "mock-paginated-api-generator", "mock-crud-api-generator"],
  ui: { inputLanguage: "text", outputLanguage: "json" },
  run: fromBoth((text, o) => {
    const type = o.str("type", "items") ?? "items";
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(type))
      return fail("BAD_TYPE", ["The resource type may contain only letters, digits, - and _.", "ប្រភេទធនធានអាចមានតែអក្សរ លេខ - និង _ ប៉ុណ្ណោះ។"]);
    const fields = parseFields(text);
    const single = o.str("shape", "collection") === "single";
    const rows = makeRows(fields, single ? 1 : o.int("count", 3, 1, 100), seedOf(o), locOf(o));
    const base = (o.str("baseUrl", "https://api.example.test") ?? "").replace(/\/$/, "");
    const res = rows.map((r, i) => {
      const { id, ...attrs } = r;
      const rid = String(id ?? i + 1);
      return { type, id: rid, attributes: attrs, links: { self: `${base}/${type}/${encodeURIComponent(rid)}` } };
    });
    const doc = single
      ? { jsonapi: { version: "1.1" }, data: res[0], links: { self: res[0].links.self } }
      : { jsonapi: { version: "1.1" }, data: res, links: { self: `${base}/${type}` }, meta: { total: res.length } };
    return jsonOut(doc, "mock-jsonapi.json", { resources: res.length });
  }),
});

const NAME_RE = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
const xmlGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត Mock XML API",
  desc: [
    "Generates an XML API response (declaration, root, repeated item elements) from a field list, using child elements or attributes, with every value escaped.",
    "បង្កើតការឆ្លើយតប XML API (declaration root ធាតុ item ដដែលៗ) ពីបញ្ជីវាល ដោយប្រើធាតុកូន ឬ attribute ហើយគ្រប់តម្លៃត្រូវបាន escape។",
  ],
  use: [
    "Use it for legacy or partner integrations that answer with XML instead of JSON.",
    "ប្រើវាសម្រាប់ការតភ្ជាប់ចាស់ ឬដៃគូដែលឆ្លើយជា XML ជំនួស JSON។",
  ],
  kind: "generator",
  options: [
    FIELDS_BOX,
    tx("root", "users", "Root element name.", "ឈ្មោះធាតុ root។"),
    tx("item", "user", "Repeated item element name.", "ឈ្មោះធាតុ item ដែលធ្វើម្តងទៀត។"),
    se(
      "style",
      ["elements", "attributes"],
      "elements",
      "Write fields as child elements or as attributes.",
      "សរសេរវាលជាធាតុកូន ឬជា attribute។",
    ),
    countOpt(3, 200),
    tx("namespace", "", "Optional default namespace URI on the root.", "URI namespace លំនាំដើមនៅលើ root (ជាជម្រើស)។"),
    bo("declaration", true, "Add the <?xml ...?> declaration.", "បន្ថែម declaration <?xml ...?>។"),
    seedOpt(),
    localeOpt(),
  ],
  samples: [
    { options: {} },
    {
      input: "sku:pattern(^[A-Z]{3}-[0-9]{3}$)\ntitle:sentence\nprice:float(1,99)",
      options: { root: "catalog", item: "product", style: "attributes", namespace: "urn:example:catalog", locale: "km" },
    },
  ],
  limits: lim(KINDS_LIMIT),
  related: ["mock-soap-api-generator", "mock-json-api-generator"],
  ui: { inputLanguage: "text", outputLanguage: "xml" },
  run: fromBoth((text, o) => {
    const root = o.str("root", "items") ?? "items";
    const item = o.str("item", "item") ?? "item";
    for (const n of [root, item])
      if (!NAME_RE.test(n))
        return fail("BAD_XML_NAME", ['"{n}" is not a valid XML element name.', '"{n}" មិនមែនជាឈ្មោះធាតុ XML ត្រឹមត្រូវទេ។'], { n });
    const fields = parseFields(text);
    for (const f of fields)
      if (!NAME_RE.test(f.name) || f.name.toLowerCase().startsWith("xml"))
        return fail("BAD_XML_NAME", ['"{n}" is not usable as an XML name.', '"{n}" មិនអាចប្រើជាឈ្មោះ XML បានទេ។'], { n: f.name });
    const rows = makeRows(fields, o.int("count", 3, 1, 200), seedOf(o), locOf(o));
    const attrs = o.str("style", "elements") === "attributes";
    const ns = o.str("namespace", "") ?? "";
    const lines: string[] = [];
    if (o.bool("declaration", true)) lines.push('<?xml version="1.0" encoding="UTF-8"?>');
    lines.push(`<${root}${ns ? ` xmlns="${xmlEsc(ns)}"` : ""}>`);
    for (const r of rows) {
      if (attrs)
        lines.push(
          `  <${item} ${Object.entries(r)
            .map(([k, v]) => `${k}="${xmlEsc(String(v ?? ""))}"`)
            .join(" ")}/>`,
        );
      else lines.push(`  <${item}>`, ...Object.entries(r).map(([k, v]) => `    <${k}>${xmlEsc(String(v ?? ""))}</${k}>`), `  </${item}>`);
    }
    lines.push(`</${root}>`);
    return out(lines.join("\n") + "\n", "mock-response.xml", "application/xml", { items: rows.length });
  }),
});

const SDL_SAMPLE = `type User { id: ID! name: String! email: String! role: Role posts: [Post!]! }
type Post { id: ID! title: String! views: Int }
enum Role { ADMIN MEMBER GUEST }
type Query { users: [User!]! user(id: ID!): User }`;

const graphqlGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត Mock GraphQL API",
  desc: [
    "Reads a GraphQL SDL and answers a query with seeded mock data shaped exactly like the selection set, or emits a runnable graphql-js script whose root resolvers return that data.",
    "អាន GraphQL SDL ហើយឆ្លើយ query ដោយទិន្នន័យ mock តាម seed តាមរូបរាង selection set យ៉ាងត្រឹមត្រូវ ឬបង្កើតស្គ្រីប graphql-js ដែលដំណើរការបាន ដែល resolver ជា root ត្រឡប់ទិន្នន័យនោះ។",
  ],
  use: [
    "Use it to prototype a GraphQL client before the server exists and to get stable fixtures.",
    "ប្រើវាដើម្បីធ្វើគំរូ client GraphQL មុន server មាន និងទទួលបាន fixture ស្ថិរភាព។",
  ],
  kind: "generator",
  options: [
    box("GraphQL SDL with a Query type (types, enums, lists, non-null).", "GraphQL SDL ដែលមានប្រភេទ Query (types enums lists non-null)។"),
    ar(
      "query",
      "{ users { id name role posts { title } } }",
      "Query whose selection set shapes the data. Empty = every scalar field of each Query field.",
      "Query ដែល selection set កំណត់រូបរាងទិន្នន័យ។ ទទេ = គ្រប់វាល scalar នៃវាល Query នីមួយៗ។",
    ),
    se(
      "output",
      ["data", "script"],
      "data",
      "data = the JSON response, script = runnable graphql-js file.",
      "data = ការឆ្លើយតប JSON, script = ឯកសារ graphql-js ដែលដំណើរការបាន។",
    ),
    nu("listLength", 3, 1, 20, "Items per list field.", "ចំនួនធាតុក្នុងវាលបញ្ជីនីមួយៗ។"),
    seedOpt(),
    localeOpt(),
  ],
  samples: [
    { input: SDL_SAMPLE, options: {} },
    { input: SDL_SAMPLE, options: { output: "script", query: "{ users { __typename id email } }", listLength: 2, seed: "gql" } },
  ],
  limits: lim([
    "Arguments and directives are ignored, fragments are not supported, input types are skipped; this is a data mock, not a GraphQL execution engine.",
    " arguments និង directives ត្រូវបានមិនអើពើ fragment មិនគាំទ្រ input types ត្រូវបានរំលង នេះជា mock ទិន្នន័យ មិនមែន engine ប្រតិបត្តិ GraphQL ទេ។",
  ]),
  related: ["mock-json-api-generator", "mock-rest-api-generator"],
  ui: { inputLanguage: "text", outputLanguage: "json" },
  run: fromText((text, o) => {
    const schema = parseSdl(text);
    const f = new Faker(seedOf(o), locOf(o));
    const len = o.int("listLength", 3, 1, 20);
    const q = (o.str("query", "", false, null, 20000) ?? "").trim();
    const sels: Selection[] = q ? parseSelection(q) : schema.queryFields.map((x) => ({ name: x.name }));
    const data: Obj = {};
    for (const s of sels) {
      const fd = schema.queryFields.find((x) => x.name === s.name);
      if (!fd) return fail("UNKNOWN_FIELD", ['Query has no field "{f}".', 'Query មិនមានវាល "{f}" ទេ។'], { f: s.name });
      if (safeKey(s.alias ?? s.name)) data[s.alias ?? s.name] = genGql(schema, fd.type, s.name, s.children, f, len);
    }
    if (o.str("output", "data") === "script") {
      const sdl = text.replace(/\u0000/g, "");
      const roots = Object.keys(data)
        .map((k) => `  ${/^[A-Za-z_]\w*$/.test(k) ? k : JSON.stringify(k)}: () => DATA[${JSON.stringify(k)}],`)
        .join("\n");
      return out(
        `// Runnable mock: npm i graphql && node mock-graphql.js
const { graphql, buildSchema } = require("graphql");
const SDL = ${JSON.stringify(sdl).replace(/</g, "\\u003c")};
const DATA = ${JSON.stringify(data, null, 2)};
const schema = buildSchema(SDL);
const rootValue = {
${roots}
};
graphql({ schema, source: ${JSON.stringify(q || "{ " + Object.keys(data).join(" ") + " }")}, rootValue }).then((r) => console.log(JSON.stringify(r, null, 2)));
`,
        "mock-graphql.js",
        "text/plain",
        { fields: sels.length },
      );
    }
    return jsonOut({ data }, "mock-graphql-response.json", { fields: sels.length });
  }),
});

interface SoapOp {
  name: string;
  inFields: { name: string; type: string }[];
  outFields: { name: string; type: string }[];
}
const soapVal = (type: string, f: Faker): string => {
  const t = type.toLowerCase();
  if (t === "int" || t === "integer" || t === "long") return String(f.value("int", 1, 9999));
  if (t === "float" || t === "double" || t === "decimal") return String(f.value("float", 1, 999));
  if (t === "boolean" || t === "bool") return String(f.value("bool"));
  if (t === "date") return String(f.value("date"));
  if (t === "datetime") return String(f.value("datetime"));
  if (t === "email") return String(f.value("email"));
  return String(f.value("name"));
};
function parseSoapOps(text: string): SoapOp[] {
  const ops: SoapOp[] = [];
  const pf = (s: string) =>
    s
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => {
        const [n, t] = x.split(":").map((y) => y.trim());
        return { name: n, type: t || "string" };
      });
  for (const raw of text.split(/\n/).slice(0, 40)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^([A-Za-z_][\w.-]*)\s*:\s*(.*?)\s*=>\s*(.*)$/.exec(line);
    if (!m)
      return fail(
        "BAD_SOAP_OP",
        [
          '"{l}" is not an operation. Use: GetUser: id:int => name:string, email:email.',
          '"{l}" មិនមែនជាប្រតិបត្តិការទេ។ ប្រើ៖ GetUser: id:int => name:string, email:email។',
        ],
        { l: line.slice(0, 60) },
      );
    const op: SoapOp = { name: m[1], inFields: pf(m[2]), outFields: pf(m[3]) };
    for (const x of [...op.inFields, ...op.outFields])
      if (!NAME_RE.test(x.name))
        return fail("BAD_XML_NAME", ['"{n}" is not a valid XML name.', '"{n}" មិនមែនជាឈ្មោះ XML ត្រឹមត្រូវទេ។'], { n: x.name });
    ops.push(op);
  }
  if (!ops.length) return fail("MISSING_INPUT", ["Enter at least one operation.", "សូមបញ្ចូលប្រតិបត្តិការយ៉ាងហោចណាស់មួយ។"]);
  return ops;
}

const soapGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត Mock SOAP API",
  desc: [
    "Builds SOAP 1.1 or 1.2 request and response envelopes (and an optional Fault) for each operation you describe as `Operation: inputs => outputs`, with seeded values and escaped XML.",
    "បង្កើត envelope សំណើ និងការឆ្លើយតប SOAP 1.1 ឬ 1.2 (និង Fault ជាជម្រើស) សម្រាប់ប្រតិបត្តិការនីមួយៗដែលអ្នកពណ៌នាជា `Operation: inputs => outputs` ដោយតម្លៃតាម seed និង XML ដែល escape។",
  ],
  use: [
    "Use it to get realistic SOAP samples for tests or for tools like SoapUI, without writing a WSDL first.",
    "ប្រើវាដើម្បីទទួលបានគំរូ SOAP ជាក់ស្តែងសម្រាប់តេស្ត ឬឧបករណ៍ដូច SoapUI ដោយមិនចាំបាច់សរសេរ WSDL មុន។",
  ],
  kind: "generator",
  options: [
    box(
      "One operation per line: Name: in1:type, in2:type => out1:type, out2:type (types: string, int, float, boolean, date, datetime, email).",
      "ប្រតិបត្តិការមួយបន្ទាត់ក្នុងមួយ៖ Name: in1:type => out1:type (ប្រភេទ៖ string int float boolean date datetime email)។",
    ),
    se(
      "version",
      ["1.1", "1.2"],
      "1.1",
      "SOAP version (envelope namespace and content type).",
      "កំណែ SOAP (namespace របស់ envelope និង content type)។",
    ),
    tx("namespace", "http://example.com/service", "Target namespace of the operations.", "namespace គោលដៅនៃប្រតិបត្តិការ។"),
    bo("fault", false, "Also generate a SOAP Fault response.", "បង្កើតការឆ្លើយតប SOAP Fault ផងដែរ។"),
    seedOpt(),
    localeOpt(),
  ],
  samples: [
    { input: "GetUser: id:int => name:string, email:email" },
    {
      input: "CreateOrder: customer:string, total:float => orderId:int, createdAt:datetime\nPing:  => ok:boolean",
      options: { version: "1.2", fault: true, namespace: "urn:shop:orders" },
    },
  ],
  limits: lim([
    "No WSDL is produced (use the WSDL tools); values are generated per type name only.",
    " មិនបង្កើត WSDL ទេ (ប្រើឧបករណ៍ WSDL) តម្លៃត្រូវបានបង្កើតតាមឈ្មោះប្រភេទប៉ុណ្ណោះ។",
  ]),
  related: ["mock-xml-api-generator"],
  ui: { inputLanguage: "text", outputLanguage: "xml" },
  run: fromText((text, o) => {
    const ops = parseSoapOps(text);
    const v12 = o.str("version", "1.1") === "1.2";
    const env = v12 ? "http://www.w3.org/2003/05/soap-envelope" : "http://schemas.xmlsoap.org/soap/envelope/";
    const ns = o.str("namespace", "http://example.com/service") ?? "";
    const f = new Faker(seedOf(o), locOf(o));
    const ct = v12 ? "application/soap+xml; charset=utf-8" : "text/xml; charset=utf-8";
    const wrap = (body: string) =>
      `<?xml version="1.0" encoding="UTF-8"?>\n<soap:Envelope xmlns:soap="${env}" xmlns:tns="${xmlEsc(ns)}">\n  <soap:Body>\n${body}\n  </soap:Body>\n</soap:Envelope>`;
    const blocks: string[] = [];
    for (const op of ops) {
      const inner = (fields: SoapOp["inFields"], pad: string) =>
        fields.map((x) => `${pad}<tns:${x.name}>${xmlEsc(soapVal(x.type, f))}</tns:${x.name}>`).join("\n");
      blocks.push(
        `<!-- ${op.name}: request (POST, Content-Type: ${ct}${v12 ? "" : `, SOAPAction: "${xmlEsc(ns)}/${op.name}"`}) -->\n${wrap(`    <tns:${op.name}>\n${inner(op.inFields, "      ")}\n    </tns:${op.name}>`)}`,
      );
      blocks.push(
        `<!-- ${op.name}: response (200) -->\n${wrap(`    <tns:${op.name}Response>\n${inner(op.outFields, "      ")}\n    </tns:${op.name}Response>`)}`,
      );
    }
    if (o.bool("fault")) {
      blocks.push(
        `<!-- Fault (HTTP 500) -->\n${wrap(v12 ? '    <soap:Fault>\n      <soap:Code><soap:Value>soap:Receiver</soap:Value></soap:Code>\n      <soap:Reason><soap:Text xml:lang="en">Mock service failure</soap:Text></soap:Reason>\n    </soap:Fault>' : "    <soap:Fault>\n      <faultcode>soap:Server</faultcode>\n      <faultstring>Mock service failure</faultstring>\n    </soap:Fault>")}`,
      );
    }
    return out(blocks.join("\n\n") + "\n", "mock-soap.xml", "application/xml", { operations: ops.length });
  }),
});

export const MOCK_TOOLS_1: ApiToolMap = {
  "mock-rest-api-generator": mockRest,
  "mock-api-endpoint-builder": endpointBuilder,
  "mock-api-response-generator": responseGen,
  "mock-api-server": mockServer,
  "mock-json-api-generator": jsonApiGen,
  "mock-xml-api-generator": xmlGen,
  "mock-graphql-api-generator": graphqlGen,
  "mock-soap-api-generator": soapGen,
};

export const MOCK_TOOLS: ApiToolMap = { ...MOCK_TOOLS_1, ...MOCK_TOOLS_2 };
void Opts;
void D;
void Rng;
void isObj;
void reasonOf;
void baseUrlOpt;
void countOpt;
void delayOpt;
void nameOpt;
void DEFAULT_FIELDS;
void out;
void ar;
