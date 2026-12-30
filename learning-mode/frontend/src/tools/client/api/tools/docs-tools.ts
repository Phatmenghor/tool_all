/* API Tools: documentation tools. One DocModel (OpenAPI/Swagger, any collection format or an endpoint list) feeds one block model that
 * is rendered to Markdown, HTML, AsciiDoc, reStructuredText, JSON or a Latin-only PDF. Everything is pure and runs in the browser. */
import { Opts } from "../../shared/opts";
import { FileOut, TextOut } from "../../shared/report";
import {
  code,
  DOC_EXT,
  DOC_FORMATS,
  escMd,
  nonLatin,
  render,
  toHtml,
  toMarkdown,
  toPdfBlob,
  type Block,
  type Cell,
  type DocFormat,
} from "../core/docrender";
import {
  authBlocks,
  changelogBlocks,
  changesFrom,
  endpointBlock,
  endpointsSection,
  errorBlocks,
  exampleBlocks,
  headerTable,
  integrationBlocks,
  L,
  migrationBlocks,
  overviewBlocks,
  paramTable,
  parseErrorCodes,
  quickStartBlocks,
  releaseNotesBlocks,
  requestBlocks,
  responseBlocks,
  selectEndpoints,
  statusTable,
  type BuildOpts,
  type Lang,
} from "../core/docbuild";
import { loadDocModel, parseChangeList, type DEndpoint, type DocModel } from "../core/docmodel";
import { ERR, fail, fromBoth, out, selectOpt, textOf, type ApiOption, type ApiTool, type ApiToolMap, type Pair } from "../core/spec";

export const DOC_SLUGS = [
  "api-documentation-generator",
  "rest-api-documentation-generator",
  "api-endpoint-documentation-generator",
  "api-request-documentation-generator",
  "api-response-documentation-generator",
  "api-authentication-documentation-generator",
  "api-error-code-documentation-generator",
  "api-changelog-generator",
  "api-release-notes-generator",
  "api-migration-guide-generator",
  "api-integration-guide-generator",
  "api-quick-start-guide-generator",
  "api-usage-example-generator",
  "api-parameter-table-generator",
  "api-header-table-generator",
  "api-response-status-table-generator",
  "api-documentation-to-markdown",
  "api-documentation-to-html",
  "api-documentation-to-pdf",
  "api-documentation-exporter",
] as const;

// ------------------------------------------------------------------ samples

const OAS = {
  openapi: "3.0.3",
  info: { title: "Pet Store API", version: "1.0.0", description: "Manage pets in a store." },
  servers: [{ url: "https://api.petstore.example/v1" }],
  security: [{ bearerAuth: [] }],
  tags: [{ name: "pets", description: "Pet operations" }],
  paths: {
    "/pets": {
      get: {
        tags: ["pets"],
        summary: "List pets",
        operationId: "listPets",
        parameters: [
          { name: "limit", in: "query", required: false, schema: { type: "integer", default: 20, maximum: 100 }, description: "Page size" },
          { name: "status", in: "query", schema: { type: "string", enum: ["available", "sold"] } },
        ],
        responses: {
          "200": {
            description: "A page of pets",
            content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/Pet" } } } },
          },
          "401": { description: "Missing or invalid token" },
        },
      },
      post: {
        tags: ["pets"],
        summary: "Create a pet",
        requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/NewPet" } } } },
        responses: {
          "201": { description: "Created", content: { "application/json": { schema: { $ref: "#/components/schemas/Pet" } } } },
          "422": { description: "Validation failed" },
        },
      },
    },
    "/pets/{petId}": {
      get: {
        tags: ["pets"],
        summary: "Get a pet",
        parameters: [{ name: "petId", in: "path", required: true, schema: { type: "integer" } }],
        responses: {
          "200": { description: "The pet", content: { "application/json": { schema: { $ref: "#/components/schemas/Pet" } } } },
          "404": { description: "No such pet" },
        },
      },
      delete: {
        tags: ["pets"],
        summary: "Delete a pet",
        parameters: [{ name: "petId", in: "path", required: true, schema: { type: "integer" } }],
        responses: { "204": { description: "Deleted" } },
      },
    },
    "/health": { get: { summary: "Health check", security: [], responses: { "200": { description: "Alive" } } } },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT", description: "Send the access token you got from the dashboard." },
    },
    schemas: {
      NewPet: { type: "object", required: ["name"], properties: { name: { type: "string", example: "Rex" }, tag: { type: "string" } } },
      Pet: { allOf: [{ $ref: "#/components/schemas/NewPet" }, { type: "object", properties: { id: { type: "integer", example: 7 } } }] },
    },
  },
};
export const OAS_JSON = JSON.stringify(OAS, null, 2);
const OAS2 = JSON.parse(OAS_JSON) as typeof OAS;
OAS2.info.version = "2.0.0";
(OAS2.paths["/pets"].get.parameters as unknown[]).push({ name: "owner", in: "query", required: true, schema: { type: "string" } });
(OAS2.paths["/pets/{petId}"] as Record<string, unknown>).delete = {
  deprecated: true,
  summary: "Delete a pet",
  parameters: [{ name: "petId", in: "path", required: true, schema: { type: "integer" } }],
  responses: { "204": { description: "Deleted" } },
};
(OAS2.paths as Record<string, unknown>)["/owners"] = { get: { summary: "List owners", responses: { "200": { description: "Owners" } } } };
delete (OAS2.paths as Record<string, unknown>)["/health"];
export const OAS_V2_JSON = JSON.stringify(OAS2, null, 2);
const LIST = `title: Orders API
version: 0.3.0
server: https://orders.example.com/api
GET /orders - List orders | query: status, page | tag: orders | status: 200 OK, 401 Unauthorized
POST /orders - Create an order | body: {"sku":"A-1","qty":2} | auth: bearer | tag: orders | status: 201 Created, 422 Invalid order
GET /orders/{id} - Get one order | auth: bearer | tag: orders | status: 200 OK, 404 Not found
DELETE /orders/{id} - Cancel an order | auth: bearer | header: Idempotency-Key | tag: orders | status: 204 No content`;
const POSTMAN = JSON.stringify({
  info: { name: "Shop collection", schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
  variable: [{ key: "baseUrl", value: "https://shop.example.com/api" }],
  auth: { type: "bearer", bearer: [{ key: "token", value: "{{token}}", type: "string" }] },
  item: [
    {
      name: "Products",
      item: [
        {
          name: "List products",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/products?page=1", host: ["{{baseUrl}}"], path: ["products"], query: [{ key: "page", value: "1" }] },
            description: "@assert status == 200",
          },
        },
        {
          name: "Create product",
          request: {
            method: "POST",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: '{"name":"Lamp","price":19.9}', options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/products", host: ["{{baseUrl}}"], path: ["products"] },
          },
        },
      ],
    },
  ],
});

// ------------------------------------------------------------------ options

const O = {
  other: (en: string, kh: string): ApiOption => ({ name: "other", type: "textarea", default: "", desc: [en, kh] }),
  lang: selectOpt("lang", ["en", "km"], "en", [
    "Language of the generated headings and labels (the content of your spec stays as written).",
    "ភាសានៃចំណងជើង និងស្លាកដែលបង្កើត (ខ្លឹមសារ spec របស់អ្នកនៅដដែល)។",
  ]),
  filter: {
    name: "filter",
    type: "text",
    default: "",
    desc: [
      "Only document matching endpoints: words found in method, path, tag, summary or operationId, or `GET /path`; separate several with commas.",
      "ចងក្រងឯកសារតែ endpoint ដែលត្រូវគ្នា៖ ពាក្យក្នុង method, path, tag, summary ឬ operationId ឬ `GET /path` ចែកច្រើនដោយក្បៀស។",
    ],
  } as ApiOption,
  group: selectOpt("group", ["tag", "path", "none"], "tag", [
    "How endpoints are grouped: by tag, by first path segment, or not at all.",
    "របៀបដាក់ក្រុម endpoint៖ តាម tag តាមផ្នែកដំបូងនៃផ្លូវ ឬគ្មាន។",
  ]),
  examples: {
    name: "examples",
    type: "boolean",
    default: true,
    desc: ["Include copy-ready request examples.", "ដាក់បញ្ចូលឧទាហរណ៍សំណើដែលអាចចម្លងប្រើបាន។"],
  } as ApiOption,
  baseUrl: {
    name: "baseUrl",
    type: "text",
    default: "",
    desc: ["Base URL used in examples (default: the first server of the spec).", "URL មូលដ្ឋានក្នុងឧទាហរណ៍ (លំនាំដើម៖ server ទីមួយក្នុង spec)។"],
  } as ApiOption,
  languages: {
    name: "languages",
    type: "text",
    default: "curl,fetch,python",
    desc: ["Example languages, comma separated: curl, fetch, python, node.", "ភាសាឧទាហរណ៍ ចែកដោយក្បៀស៖ curl, fetch, python, node។"],
  } as ApiOption,
  title: {
    name: "title",
    type: "text",
    default: "",
    desc: ["Document title (default: the API title).", "ចំណងជើងឯកសារ (លំនាំដើម៖ ចំណងជើង API)។"],
  } as ApiOption,
  version: { name: "version", type: "text", default: "", desc: ["Version number of this release.", "លេខកំណែនៃការចេញផ្សាយនេះ។"] } as ApiOption,
  date: {
    name: "date",
    type: "text",
    default: "",
    desc: ["Release date (YYYY-MM-DD); empty means Unreleased.", "កាលបរិច្ឆេទចេញផ្សាយ (YYYY-MM-DD) ទទេ = មិនទាន់ចេញ។"],
  } as ApiOption,
  changes: {
    name: "changes",
    type: "textarea",
    default: "",
    desc: [
      "Extra changes, one per line: `added: ...`, `changed: ...`, `removed: ...`, `deprecated: ...`, `fixed: ...`, `security: ...` (add `!` after the word for breaking).",
      "ការផ្លាស់ប្តូរបន្ថែម មួយបន្ទាត់មួយ៖ `added: ...`, `changed: ...`, `removed: ...` ។ល។ (ដាក់ `!` ក្រោយពាក្យសម្រាប់ការផ្លាស់ប្តូរមិនត្រូវគ្នា)។",
    ],
  } as ApiOption,
  toc: { name: "toc", type: "boolean", default: true, desc: ["Add a table of contents.", "បន្ថែមតារាងមាតិកា។"] } as ApiOption,
  tableFormat: selectOpt("format", ["markdown", "html", "csv", "json"], "markdown", ["Output format of the table.", "ទម្រង់លទ្ធផលនៃតារាង។"]),
  errorCodes: {
    name: "errorCodes",
    type: "textarea",
    default: "",
    desc: [
      "Your application error codes, one per line: `code (status): message`.",
      "កូដកំហុសកម្មវិធីរបស់អ្នក មួយបន្ទាត់មួយ៖ `code (status): message`។",
    ],
  } as ApiOption,
  includeAuth: {
    name: "includeAuth",
    type: "boolean",
    default: true,
    desc: ["Include the authentication section.", "បញ្ចូលផ្នែកផ្ទៀងផ្ទាត់។"],
  } as ApiOption,
  includeErrors: {
    name: "includeErrors",
    type: "boolean",
    default: true,
    desc: ["Include the error section.", "បញ្ចូលផ្នែកកំហុស។"],
  } as ApiOption,
};
const docOpts = (): ApiOption[] => [
  {
    name: "input",
    type: "textarea",
    required: true,
    desc: [
      "An OpenAPI 3.x / Swagger 2.0 document (JSON or YAML), a Postman / Insomnia / Bruno / .http collection, or an endpoint list like `GET /users - List users`.",
      "ឯកសារ OpenAPI 3.x / Swagger 2.0 (JSON ឬ YAML) បណ្តុំ Postman / Insomnia / Bruno / .http ឬបញ្ជី endpoint ដូច `GET /users - List users`។",
    ],
  },
  O.lang,
  O.filter,
  O.group,
  O.examples,
  O.baseUrl,
  O.languages,
];

function buildOpts(o: Opts): BuildOpts {
  const langs = (o.str("languages", "curl,fetch,python", false, null, 200) ?? "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter((x) => ["curl", "fetch", "python", "node"].includes(x));
  return {
    lang: o.choice("lang", ["en", "km"] as const, "en") as Lang,
    filter: o.str("filter", "", false, null, 500) ?? "",
    group: o.choice("group", ["tag", "path", "none"] as const, "tag"),
    examples: o.bool("examples", true),
    exampleLangs: langs.length ? langs : ["curl"],
    baseUrl: o.str("baseUrl", "", false, null, 300) ?? "",
    level: 2,
  };
}
const slugify = (s: string): string =>
  s
    .replace(/[^\w.-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .toLowerCase() || "api";
function load(text: string, o: Opts): DocModel {
  const m = loadDocModel(text);
  const t = o.str("title", "", false, null, 200);
  if (t) m.title = t;
  return m;
}
const mdOut = (blocks: Block[], m: DocModel, file: string, extra: Record<string, unknown> = {}, tables = true): TextOut =>
  out(toMarkdown(blocks, { tables }), `${slugify(m.title)}-${file}.md`, "text/markdown", {
    endpoints: m.endpoints.length,
    source: m.source,
    sections: blocks.filter((b) => b.t === "h" && b.level <= 2).length,
    ...extra,
  });
const needEndpoints = (eps: DEndpoint[]): void => {
  if (!eps.length) fail("NO_MATCH", ["No endpoint matches the filter.", "គ្មាន endpoint ត្រូវនឹងតម្រង។"]);
};

export function fullDoc(m: DocModel, o: BuildOpts, flags: { auth: boolean; errors: boolean }): Block[] {
  const b: Block[] = [...overviewBlocks(m, o)];
  if (flags.auth) b.push(...authBlocks(m, o));
  b.push(...endpointsSection(m, o));
  if (flags.errors) b.push(...errorBlocks(m, o));
  return b;
}
function gfmAnchor(t: string): string {
  return t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}
function withToc(blocks: Block[]): Block[] {
  const seen = new Map<string, number>();
  const items: Cell[] = [];
  for (const b of blocks) {
    if (b.t !== "h" || b.level < 2 || b.level > 3) continue;
    const base = gfmAnchor(b.text);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    items.push(`${"  ".repeat(b.level - 2)}${b.text}`.trimEnd());
  }
  if (items.length < 3) return blocks;
  const i = blocks.findIndex((b) => b.t === "h" && b.level === 1);
  const toc: Block[] = [
    { t: "h", level: 2, text: "Contents" },
    { t: "ul", items: items.slice(0, 200).map((x) => (typeof x === "string" ? x.trim() : x)) },
  ];
  const at = i >= 0 ? (blocks.findIndex((b, j) => j > i && b.t === "h") + 1 || blocks.length) - 1 : 0;
  return [...blocks.slice(0, Math.max(at, 0)), ...toc, ...blocks.slice(Math.max(at, 0))];
}

// ------------------------------------------------------------------ tool table

type Cfg = Omit<ApiTool, "run" | "kind" | "options"> & {
  kind?: ApiTool["kind"];
  options?: ApiOption[];
  run: (text: string, o: Opts) => TextOut | FileOut | Promise<TextOut | FileOut>;
};
const mk = (c: Cfg): ApiTool => ({
  kind: "generator",
  options: docOpts(),
  ui: { inputLanguage: "text", outputLanguage: "markdown" },
  sensitive: false,
  ...c,
  run: async ({ text, options }) => c.run(textOf(text, new Opts(options)), new Opts(options)),
});

const SRC_LIMIT: Pair = [
  "Reads local `$ref`s only (no network access); at most 5000 operations; documents are generated from what the source states, nothing is invented. Descriptions are shown as plain text: Markdown or HTML inside them is escaped, not rendered.",
  "អានតែ `$ref` ក្នុងកន្លែង (គ្មានការចូលបណ្តាញ) អតិបរមា 5000 ប្រតិបត្តិការ ឯកសារបង្កើតពីអ្វីដែលប្រភពបញ្ជាក់ មិនបង្កើតបន្ថែមទេ។ ការពិពណ៌នាបង្ហាញជាអត្ថបទធម្មតា៖ Markdown ឬ HTML ក្នុងនោះត្រូវ escape មិនបង្ហាញជាទម្រង់ទេ។",
];
const S1 = { input: OAS_JSON };
const S_LIST = { input: LIST };

export const DOC_TOOLS: ApiToolMap = {
  "api-documentation-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតឯកសារ API",
    desc: [
      "Builds complete API documentation (overview, authentication, endpoints with parameters, bodies, responses and examples, errors) from an OpenAPI document, a collection or an endpoint list.",
      "បង្កើតឯកសារ API ពេញលេញ (ទិដ្ឋភាព ការផ្ទៀងផ្ទាត់ endpoint ជាមួយប៉ារ៉ាម៉ែត្រ ខ្លឹមសារ ចម្លើយ ឧទាហរណ៍ និងកំហុស) ពីឯកសារ OpenAPI បណ្តុំ ឬបញ្ជី endpoint។",
    ],
    use: [
      "Use it to get a first full reference document you can edit; pick the sections with the options.",
      "ប្រើដើម្បីទទួលឯកសារយោងពេញលេញដំបូងដែលអាចកែបាន ជ្រើសផ្នែកដោយជម្រើស។",
    ],
    options: [...docOpts(), O.includeAuth, O.includeErrors, O.title],
    samples: [S1, { input: LIST, options: { group: "path", languages: "curl", includeErrors: false, lang: "en" } }],
    limits: SRC_LIMIT,
    related: ["rest-api-documentation-generator", "api-documentation-to-markdown", "api-documentation-exporter"],
    run: (t, o) => {
      const m = load(t, o);
      return mdOut(fullDoc(m, buildOpts(o), { auth: o.bool("includeAuth", true), errors: o.bool("includeErrors", true) }), m, "api-docs");
    },
  }),
  "rest-api-documentation-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតឯកសារ REST API",
    desc: [
      "Documents a REST API resource by resource: a CRUD coverage table (list, create, read, update, delete), then each resource's endpoints with statuses.",
      "ចងក្រងឯកសារ REST API តាមធនធាននីមួយៗ៖ តារាងគ្របដណ្តប់ CRUD (list, create, read, update, delete) រួច endpoint នៃធនធាននីមួយៗជាមួយស្ថានភាព។",
    ],
    use: [
      "Use it when you want a resource-oriented view and want to spot missing operations (for example a resource without DELETE).",
      "ប្រើពេលចង់មើលតាមធនធាន និងរកប្រតិបត្តិការដែលបាត់ (ឧ. ធនធានគ្មាន DELETE)។",
    ],
    options: [...docOpts(), O.title],
    samples: [S1, S_LIST],
    limits: SRC_LIMIT,
    related: ["api-documentation-generator", "api-endpoint-documentation-generator"],
    run: (t, o) => {
      const m = load(t, o);
      const bo = buildOpts(o);
      const eps = selectEndpoints(m, bo.filter);
      needEndpoints(eps);
      const res = new Map<string, DEndpoint[]>();
      for (const e of eps) {
        const seg = e.path.split("/").filter((s) => s && !/^v\d+$/i.test(s) && !/^api$/i.test(s))[0] ?? "(root)";
        res.set(seg, [...(res.get(seg) ?? []), e]);
      }
      const yes = (b: boolean): string => (b ? "yes" : "-");
      const b: Block[] = [...overviewBlocks(m, bo), { t: "h", level: 2, text: "Resources" }];
      const rows: Cell[][] = [];
      for (const [name, list] of res) {
        const coll = list.filter((e) => !/\{[^}]+\}$/.test(e.path));
        const item = list.filter((e) => /\{[^}]+\}$/.test(e.path));
        const has = (xs: DEndpoint[], ...ms: string[]) => xs.some((e) => ms.includes(e.method));
        rows.push([
          code(name),
          yes(has(coll, "GET")),
          yes(has(coll, "POST")),
          yes(has(item, "GET")),
          yes(has(item, "PUT", "PATCH")),
          yes(has(item, "DELETE")),
        ]);
      }
      b.push({ t: "table", head: ["Resource", "List", "Create", "Read", "Update", "Delete"], rows });
      for (const [name, list] of res) {
        b.push({ t: "h", level: 2, text: name });
        for (const e of list) b.push(...endpointBlock(m, e, bo, 3, { request: true, response: true, examples: false }));
      }
      b.push({
        t: "note",
        text: "REST conventions: collections are plural nouns, GET is safe and idempotent, PUT and DELETE are idempotent, POST creates and returns 201 with the new resource.",
      });
      return mdOut(b, m, "rest-docs", { resources: res.size });
    },
  }),
  "api-endpoint-documentation-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតឯកសារ endpoint API",
    desc: [
      "Writes the reference page of selected endpoints only: summary, security, parameters, body, responses and examples. No overview or error chapter.",
      "សរសេរទំព័រយោងសម្រាប់ endpoint ដែលបានជ្រើសប៉ុណ្ណោះ៖ សង្ខេប សុវត្ថិភាព ប៉ារ៉ាម៉ែត្រ ខ្លឹមសារ ចម្លើយ និងឧទាហរណ៍។ គ្មានទិដ្ឋភាព ឬជំពូកកំហុសទេ។",
    ],
    use: [
      "Use it to document one operation (filter `POST /pets`) for a ticket, a wiki page or a pull request.",
      "ប្រើដើម្បីចងក្រងប្រតិបត្តិការមួយ (តម្រង `POST /pets`) សម្រាប់ ticket wiki ឬ pull request។",
    ],
    samples: [
      { input: OAS_JSON, options: { filter: "POST /pets" } },
      { input: LIST, options: { filter: "orders", examples: false, group: "none" } },
    ],
    limits: SRC_LIMIT,
    related: ["api-request-documentation-generator", "api-response-documentation-generator"],
    run: (t, o) => {
      const m = load(t, o);
      const bo = buildOpts(o);
      const eps = selectEndpoints(m, bo.filter);
      needEndpoints(eps);
      return mdOut(
        eps.flatMap((e) => endpointBlock(m, e, bo, 1)),
        m,
        "endpoints",
        { documented: eps.length },
      );
    },
  }),
  "api-request-documentation-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតឯកសារសំណើ API",
    desc: [
      "Documents only the request side of each endpoint: path, query and header parameters, body fields and a ready-to-run example request.",
      "ចងក្រងតែផ្នែកសំណើនៃ endpoint នីមួយៗ៖ ប៉ារ៉ាម៉ែត្រ path query header វាលខ្លឹមសារ និងសំណើគំរូដែលដំណើរការបាន។",
    ],
    use: [
      "Use it for client developers who only need to know what to send; responses are left out.",
      "ប្រើសម្រាប់អ្នកអភិវឌ្ឍ client ដែលត្រូវការដឹងតែអ្វីដែលត្រូវផ្ញើ មិនមានចម្លើយទេ។",
    ],
    samples: [S1, { input: POSTMAN, options: { languages: "curl,python", filter: "products" } }],
    limits: SRC_LIMIT,
    related: ["api-response-documentation-generator", "api-parameter-table-generator"],
    run: (t, o) => {
      const m = load(t, o);
      const bo = buildOpts(o);
      const eps = selectEndpoints(m, bo.filter);
      needEndpoints(eps);
      const b: Block[] = [{ t: "h", level: 1, text: `${m.title} requests` }];
      for (const e of eps) {
        b.push(
          { t: "h", level: 2, text: `${e.method} ${e.path}` },
          ...(e.summary ? [{ t: "p", text: e.summary } as Block] : []),
          ...requestBlocks(e, bo, 3),
        );
        if (bo.examples)
          b.push({ t: "h", level: 3, text: L(bo.lang, "example") }, ...exampleBlocks(m, e, bo.exampleLangs, bo.baseUrl, bo.lang));
      }
      return mdOut(b, m, "requests", { documented: eps.length });
    },
  }),
  "api-response-documentation-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតឯកសារចម្លើយ API",
    desc: [
      "Documents only the responses of each endpoint: status table, response fields, headers and example bodies.",
      "ចងក្រងតែចម្លើយនៃ endpoint នីមួយៗ៖ តារាងស្ថានភាព វាលចម្លើយ header និងគំរូខ្លឹមសារ។",
    ],
    use: [
      "Use it when a front-end or test team needs the shape of what comes back, without request details.",
      "ប្រើពេលក្រុម front-end ឬតេស្តត្រូវការទម្រង់ទិន្នន័យដែលត្រឡប់មក ដោយមិនត្រូវការព័ត៌មានសំណើ។",
    ],
    samples: [S1, { input: LIST, options: { filter: "orders" } }],
    limits: SRC_LIMIT,
    related: ["api-request-documentation-generator", "api-response-status-table-generator"],
    run: (t, o) => {
      const m = load(t, o);
      const bo = buildOpts(o);
      const eps = selectEndpoints(m, bo.filter);
      needEndpoints(eps);
      const b: Block[] = [{ t: "h", level: 1, text: `${m.title} responses` }];
      for (const e of eps) b.push({ t: "h", level: 2, text: `${e.method} ${e.path}` }, ...responseBlocks(e, bo, 3));
      return mdOut(b, m, "responses", { documented: eps.length });
    },
  }),
  "api-authentication-documentation-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតឯកសារការផ្ទៀងផ្ទាត់ API",
    desc: [
      "Documents every security scheme (bearer, basic, API key, OAuth 2.0 flows and scopes) with placeholder-only examples, plus a table of which endpoint needs which scheme.",
      "ចងក្រងគ្រប់គ្រោងសុវត្ថិភាព (bearer, basic, API key, OAuth 2.0 flow និង scope) ជាមួយឧទាហរណ៍ placeholder តែប៉ុណ្ណោះ និងតារាងថា endpoint ណាត្រូវការគ្រោងអ្វី។",
    ],
    use: [
      "Use it for the Authentication page of your docs; credentials in examples are always placeholders like <TOKEN>.",
      "ប្រើសម្រាប់ទំព័រ Authentication នៃឯកសារ ព័ត៌មានសម្ងាត់ក្នុងឧទាហរណ៍ជា placeholder ដូច <TOKEN> ជានិច្ច។",
    ],
    sensitive: true,
    samples: [S1, { input: LIST, options: { baseUrl: "https://orders.example.com/api" } }],
    limits: SRC_LIMIT,
    related: ["api-documentation-generator", "api-integration-guide-generator"],
    run: (t, o) => {
      const m = load(t, o);
      const bo = buildOpts(o);
      const b: Block[] = [{ t: "h", level: 1, text: `${m.title} authentication` }, ...authBlocks(m, bo, 2)];
      const eps = selectEndpoints(m, bo.filter);
      if (eps.length)
        b.push(
          { t: "h", level: 2, text: "Security by endpoint" },
          {
            t: "table",
            head: ["Endpoint", "Security"],
            rows: eps.map((e) => [
              code(`${e.method} ${e.path}`),
              (e.security.length ? e.security : m.globalSecurity).join(", ") || L(bo.lang, "none"),
            ]),
          },
        );
      b.push({
        t: "note",
        text: "Never put credentials in URLs, client-side code or logs. Rotate a credential immediately if it was exposed.",
      });
      return mdOut(b, m, "authentication", { schemes: m.auth.length });
    },
  }),
  "api-error-code-documentation-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតឯកសារកូដកំហុស API",
    desc: [
      "Builds the error reference: every 4xx/5xx status found in the source with its meaning and endpoints, the standard statuses that are missing, your own application error codes and an error body example.",
      "បង្កើតឯកសារយោងកំហុស៖ ស្ថានភាព 4xx/5xx ទាំងអស់ក្នុងប្រភពជាមួយអត្ថន័យ និង endpoint ស្ថានភាពស្តង់ដារដែលបាត់ កូដកំហុសរបស់អ្នក និងគំរូខ្លឹមសារកំហុស។",
    ],
    use: [
      "Use it to publish one table that tells integrators which error means what and what to do about it.",
      "ប្រើដើម្បីផ្សព្វផ្សាយតារាងមួយដែលប្រាប់អ្នកភ្ជាប់ថាកំហុសណាមានន័យអ្វី និងត្រូវធ្វើអ្វី។",
    ],
    options: [...docOpts(), O.errorCodes],
    samples: [
      S1,
      {
        input: LIST,
        options: {
          errorCodes: "order_not_found (404): The order id does not exist.\nout_of_stock (409): The item is no longer available.",
        },
      },
    ],
    limits: SRC_LIMIT,
    related: ["api-response-status-table-generator", "api-documentation-generator"],
    run: (t, o) => {
      const m = load(t, o);
      const bo = buildOpts(o);
      return mdOut(
        [
          { t: "h", level: 1, text: `${m.title} errors` },
          ...errorBlocks(m, bo, parseErrorCodes(o.str("errorCodes", "", false, null, 50_000) ?? ""), 2),
        ],
        m,
        "errors",
      );
    },
  }),
  "api-changelog-generator": mk({
    nameKh: "ឧបករណ៍បង្កើត changelog API",
    desc: [
      "Compares two API versions (old spec in the editor, new spec in the second box) or reads a pasted list and writes a Keep a Changelog entry with Added, Changed, Deprecated, Removed, Fixed and Security.",
      "ប្រៀបធៀបកំណែ API ពីរ (spec ចាស់ក្នុងប្រអប់កែ spec ថ្មីក្នុងប្រអប់ទីពីរ) ឬអានបញ្ជីដែលបិទភ្ជាប់ ហើយសរសេរធាតុ Keep a Changelog មាន Added, Changed, Deprecated, Removed, Fixed និង Security។",
    ],
    use: [
      "Use it before a release to turn the spec diff into a changelog entry you can paste into CHANGELOG.md.",
      "ប្រើមុនចេញផ្សាយដើម្បីបំប្លែងភាពខុសគ្នា spec ទៅជាធាតុ changelog ដែលអាចបិទភ្ជាប់ក្នុង CHANGELOG.md។",
    ],
    options: [
      {
        name: "input",
        type: "textarea",
        required: true,
        desc: [
          "The OLD spec / collection, or just a list of changes (`added: ...`).",
          "spec / បណ្តុំ ចាស់ ឬគ្រាន់តែបញ្ជីការផ្លាស់ប្តូរ (`added: ...`)។",
        ],
      },
      O.other("The NEW spec / collection to compare with.", "spec / បណ្តុំ ថ្មីសម្រាប់ប្រៀបធៀប។"),
      O.changes,
      O.version,
      O.date,
      O.title,
    ],
    samples: [
      { input: OAS_JSON, options: { other: OAS_V2_JSON, version: "2.0.0", date: "2026-01-15" } },
      {
        input: "added: Webhook signatures\nchanged!: Pagination now uses cursors\nsecurity: Tokens expire after 1 hour",
        options: { version: "1.4.0" },
      },
    ],
    limits: [
      "Compares paths, methods, parameters, body and response fields, statuses and security; behaviour that is not in the spec cannot be detected. Breaking changes are judged by simple rules (removal, new required input, type change).",
      "ប្រៀបធៀប path method ប៉ារ៉ាម៉ែត្រ ខ្លឹមសារ វាលចម្លើយ ស្ថានភាព និងសុវត្ថិភាព ឥរិយាបថដែលមិនមានក្នុង spec រកមិនឃើញ។ ការផ្លាស់ប្តូរមិនត្រូវគ្នាវិនិច្ឆ័យដោយច្បាប់សាមញ្ញ (លុប ការបញ្ចូលចាំបាច់ថ្មី ប្តូរប្រភេទ)។",
    ],
    related: ["api-release-notes-generator", "api-migration-guide-generator"],
    run: (t, o) => {
      const { items, title } = changeInput(t, o);
      return out(
        toMarkdown(
          changelogBlocks(items, {
            version: o.str("version", "", false, null, 40) ?? "",
            date: o.str("date", "", false, null, 40) ?? "",
            title,
            lang: "en",
          }),
        ),
        "CHANGELOG-entry.md",
        "text/markdown",
        { changes: items.length, breaking: items.filter((i) => i.breaking).length },
      );
    },
  }),
  "api-release-notes-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតកំណត់ចេញផ្សាយ API",
    desc: [
      "Writes human release notes from two API versions or a pasted change list: highlights, breaking changes with a warning, new features, improvements, deprecations and fixes.",
      "សរសេរកំណត់ចេញផ្សាយសម្រាប់មនុស្សពីកំណែ API ពីរ ឬបញ្ជីការផ្លាស់ប្តូរ៖ ចំណុចសំខាន់ ការផ្លាស់ប្តូរមិនត្រូវគ្នាជាមួយការព្រមាន មុខងារថ្មី ការកែលម្អ ការឈប់ប្រើ និងការជួសជុល។",
    ],
    use: [
      "Use it for the announcement page or email; use the changelog tool for the developer-facing file.",
      "ប្រើសម្រាប់ទំព័រ ឬអ៊ីមែលប្រកាស ប្រើឧបករណ៍ changelog សម្រាប់ឯកសាររបស់អ្នកអភិវឌ្ឍ។",
    ],
    options: [
      {
        name: "input",
        type: "textarea",
        required: true,
        desc: ["The OLD spec / collection, or a list of changes.", "spec / បណ្តុំ ចាស់ ឬបញ្ជីការផ្លាស់ប្តូរ។"],
      },
      O.other("The NEW spec / collection to compare with.", "spec / បណ្តុំ ថ្មីសម្រាប់ប្រៀបធៀប។"),
      O.changes,
      O.version,
      O.date,
      O.title,
    ],
    samples: [
      { input: OAS_JSON, options: { other: OAS_V2_JSON, version: "2.0.0", date: "2026-01-15" } },
      {
        input: "added: Bulk import endpoint\nadded: CSV export\nfixed: Pagination returned duplicates\ndeprecated: The v1 token format",
        options: { version: "1.5.0", title: "Acme API" },
      },
    ],
    limits: [
      "Same detection rules as the changelog generator; the wording is generated from the diff, review it before publishing.",
      "ច្បាប់រកឃើញដូចឧបករណ៍ changelog ពាក្យសរសេរបង្កើតពីភាពខុសគ្នា សូមពិនិត្យមុនផ្សព្វផ្សាយ។",
    ],
    related: ["api-changelog-generator", "api-migration-guide-generator"],
    run: (t, o) => {
      const { items, title } = changeInput(t, o);
      return out(
        toMarkdown(
          releaseNotesBlocks(items, {
            version: o.str("version", "", false, null, 40) ?? "",
            date: o.str("date", "", false, null, 40) ?? "",
            title,
            lang: "en",
          }),
        ),
        "release-notes.md",
        "text/markdown",
        { changes: items.length, breaking: items.filter((i) => i.breaking).length },
      );
    },
  }),
  "api-migration-guide-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតការណែនាំផ្លាស់ប្តូរកំណែ API",
    desc: [
      "Builds a migration guide between two API versions: a checklist, every breaking change with the action to take and before/after cURL examples for changed endpoints.",
      "បង្កើតការណែនាំផ្លាស់ប្តូរកំណែរវាងកំណែ API ពីរ៖ បញ្ជីពិនិត្យ ការផ្លាស់ប្តូរមិនត្រូវគ្នានីមួយៗជាមួយសកម្មភាព និងឧទាហរណ៍ cURL មុន/ក្រោយ។",
    ],
    use: [
      "Use it when consumers must change code to move from the old version to the new one.",
      "ប្រើពេលអ្នកប្រើត្រូវកែកូដដើម្បីប្តូរពីកំណែចាស់ទៅកំណែថ្មី។",
    ],
    options: [
      { name: "input", type: "textarea", required: true, desc: ["The OLD spec / collection.", "spec / បណ្តុំ ចាស់។"] },
      O.other("The NEW spec / collection.", "spec / បណ្តុំ ថ្មី។"),
      O.changes,
      O.baseUrl,
      O.title,
    ],
    samples: [
      { input: OAS_JSON, options: { other: OAS_V2_JSON } },
      {
        input: LIST,
        options: {
          other: LIST.replace("GET /orders/{id} - Get one order", "GET /orders/{id} - Get one order | query: expand*").replace(
            "version: 0.3.0",
            "version: 1.0.0",
          ),
          changes: "removed!: Basic auth is no longer accepted",
        },
      },
    ],
    limits: [
      "Before/after examples are built from the spec, not recorded traffic; manual notes (the `changes` option) are listed without examples.",
      "ឧទាហរណ៍មុន/ក្រោយបង្កើតពី spec មិនមែនចរាចរណ៍ដែលបានកត់ត្រាទេ កំណត់ចំណាំដោយដៃ (`changes`) រាយបញ្ជីដោយគ្មានឧទាហរណ៍។",
    ],
    related: ["api-changelog-generator", "api-release-notes-generator"],
    run: (t, o) => {
      const { items, title, oldM, newM } = changeInput(t, o);
      return out(
        toMarkdown(
          migrationBlocks(oldM, newM, items, {
            from: oldM?.version ?? "",
            to: newM?.version ?? "",
            title,
            baseUrl: o.str("baseUrl", "", false, null, 300) ?? "",
          }),
        ),
        "migration-guide.md",
        "text/markdown",
        { changes: items.length, breaking: items.filter((i) => i.breaking).length },
      );
    },
  }),
  "api-integration-guide-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតការណែនាំការភ្ជាប់ API",
    desc: [
      "Writes an integration guide: prerequisites, authentication, resources, step-by-step integration advice, pagination hints derived from your parameters, error handling and a first example.",
      "សរសេរការណែនាំការភ្ជាប់៖ តម្រូវការជាមុន ការផ្ទៀងផ្ទាត់ ធនធាន ជំហានភ្ជាប់ ព័ត៌មានស្តីពី pagination ពីប៉ារ៉ាម៉ែត្ររបស់អ្នក ការគ្រប់គ្រងកំហុស និងឧទាហរណ៍ដំបូង។",
    ],
    use: ["Use it for partner onboarding: a longer narrative than the quick start.", "ប្រើសម្រាប់ទទួលដៃគូថ្មី៖ វែងជាងការចាប់ផ្តើមរហ័ស។"],
    samples: [S1, S_LIST],
    limits: SRC_LIMIT,
    related: ["api-quick-start-guide-generator", "api-authentication-documentation-generator"],
    run: (t, o) => {
      const m = load(t, o);
      return mdOut(integrationBlocks(m, buildOpts(o)), m, "integration-guide");
    },
  }),
  "api-quick-start-guide-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតការណែនាំចាប់ផ្តើមរហ័ស API",
    desc: [
      "Writes a short quick start: get credentials, set the base URL, make the first GET call and a first write call, with copy-ready examples.",
      "សរសេរការចាប់ផ្តើមរហ័សខ្លី៖ យកព័ត៌មានផ្ទៀងផ្ទាត់ កំណត់ URL មូលដ្ឋាន ហៅ GET ដំបូង និងហៅសរសេរដំបូង ជាមួយឧទាហរណ៍អាចចម្លង។",
    ],
    use: [
      "Use it for the first page a new developer reads; pick the example languages with the options.",
      "ប្រើសម្រាប់ទំព័រដំបូងដែលអ្នកអភិវឌ្ឍថ្មីអាន ជ្រើសភាសាឧទាហរណ៍ដោយជម្រើស។",
    ],
    samples: [S1, { input: POSTMAN, options: { languages: "curl,fetch", lang: "en" } }],
    limits: SRC_LIMIT,
    related: ["api-integration-guide-generator", "api-usage-example-generator"],
    run: (t, o) => {
      const m = load(t, o);
      return mdOut(quickStartBlocks(m, buildOpts(o)), m, "quick-start");
    },
  }),
  "api-usage-example-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតឧទាហរណ៍ប្រើប្រាស់ API",
    desc: [
      "Generates runnable usage examples for every selected endpoint in cURL, JavaScript fetch, Python requests and Node.js, with parameters filled from the spec and credentials as placeholders.",
      "បង្កើតឧទាហរណ៍ប្រើប្រាស់ដែលដំណើរការបានសម្រាប់ endpoint ដែលបានជ្រើសជា cURL, JavaScript fetch, Python requests និង Node.js ដោយបំពេញប៉ារ៉ាម៉ែត្រពី spec និងព័ត៌មានសម្ងាត់ជា placeholder។",
    ],
    use: [
      "Use it to fill the examples part of the docs; all string values are escaped for the target language.",
      "ប្រើដើម្បីបំពេញផ្នែកឧទាហរណ៍ក្នុងឯកសារ តម្លៃអក្សរទាំងអស់ត្រូវ escape តាមភាសាគោលដៅ។",
    ],
    sensitive: true,
    samples: [
      { input: OAS_JSON, options: { filter: "pets" } },
      { input: LIST, options: { languages: "python,node", filter: "POST /orders" } },
    ],
    limits: [
      "Examples are built from the spec: bodies come from `example` values or are generated from the schema; no request is sent.",
      "ឧទាហរណ៍បង្កើតពី spec៖ ខ្លឹមសារមកពីតម្លៃ `example` ឬបង្កើតពី schema មិនមានសំណើណាត្រូវបានផ្ញើទេ។",
    ],
    related: ["api-request-documentation-generator", "api-quick-start-guide-generator"],
    run: (t, o) => {
      const m = load(t, o);
      const bo = { ...buildOpts(o), examples: true };
      const eps = selectEndpoints(m, bo.filter, 50);
      needEndpoints(eps);
      const b: Block[] = [{ t: "h", level: 1, text: `${m.title} usage examples` }];
      for (const e of eps) {
        b.push({ t: "h", level: 2, text: `${e.method} ${e.path}` });
        for (const lang of bo.exampleLangs)
          b.push(
            {
              t: "h",
              level: 3,
              text: { curl: "cURL", fetch: "JavaScript (fetch)", python: "Python (requests)", node: "Node.js" }[lang] ?? lang,
            },
            ...exampleBlocks(m, e, [lang], bo.baseUrl, bo.lang),
          );
      }
      return mdOut(b, m, "usage-examples", { documented: eps.length });
    },
  }),
  "api-parameter-table-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតតារាងប៉ារ៉ាម៉ែត្រ API",
    desc: [
      "Builds a table of all parameters (path, query, header, cookie) of the selected endpoints with type, required flag, allowed values, defaults and descriptions, as Markdown, HTML, CSV or JSON.",
      "បង្កើតតារាងប៉ារ៉ាម៉ែត្រទាំងអស់ (path query header cookie) នៃ endpoint ដែលបានជ្រើស ជាមួយប្រភេទ ចាំបាច់ តម្លៃអនុញ្ញាត លំនាំដើម និងការពិពណ៌នា ជា Markdown HTML CSV ឬ JSON។",
    ],
    use: [
      "Use it when you need only the parameter reference, for a spreadsheet (CSV) or a docs page.",
      "ប្រើពេលត្រូវការតែឯកសារយោងប៉ារ៉ាម៉ែត្រ សម្រាប់ spreadsheet (CSV) ឬទំព័រឯកសារ។",
    ],
    options: [...docOpts().filter((x) => ["input", "lang", "filter"].includes(x.name)), O.tableFormat],
    ui: { inputLanguage: "text", outputLanguage: "markdown" },
    samples: [S1, { input: LIST, options: { format: "csv" } }],
    limits: SRC_LIMIT,
    related: ["api-header-table-generator", "api-request-documentation-generator"],
    run: (t, o) => {
      const m = load(t, o);
      const bo = buildOpts(o);
      const eps = selectEndpoints(m, bo.filter);
      needEndpoints(eps);
      const rows: Cell[][] = [];
      for (const e of eps)
        for (const p of [...e.params, ...(e.body?.fields ?? [])])
          rows.push([
            code(`${e.method} ${e.path}`),
            code(p.name),
            p.in,
            code(p.type),
            L(bo.lang, p.required ? "yes" : "no"),
            [
              p.description,
              p.enumValues?.length ? `${L(bo.lang, "values")}: ${p.enumValues.join(", ")}` : "",
              p.defaultValue !== undefined ? `${L(bo.lang, "default")}: ${p.defaultValue}` : "",
            ]
              .filter(Boolean)
              .join(". "),
          ]);
      if (!rows.length) fail("NO_PARAMS", ["The selected endpoints have no parameters.", "endpoint ដែលបានជ្រើសគ្មានប៉ារ៉ាម៉ែត្រទេ។"]);
      return tableOut(
        {
          t: "table",
          head: ["Endpoint", L(bo.lang, "name"), L(bo.lang, "in"), L(bo.lang, "type"), L(bo.lang, "required"), L(bo.lang, "description")],
          rows,
        },
        o.choice("format", ["markdown", "html", "csv", "json"] as const, "markdown"),
        "parameters",
        m.title,
      );
    },
  }),
  "api-header-table-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតតារាង header API",
    desc: [
      "Collects every request header the API needs (declared header parameters, Authorization or API-key header from the security schemes, Content-Type, Accept) into one table with examples.",
      "ប្រមូល header សំណើទាំងអស់ដែល API ត្រូវការ (header ដែលប្រកាស Authorization ឬ API-key ពីគ្រោងសុវត្ថិភាព Content-Type Accept) ក្នុងតារាងមួយជាមួយឧទាហរណ៍។",
    ],
    use: ["Use it to publish the list of headers clients must or may send.", "ប្រើដើម្បីផ្សព្វផ្សាយបញ្ជី header ដែល client ត្រូវ ឬអាចផ្ញើ។"],
    options: [...docOpts().filter((x) => ["input", "lang", "filter"].includes(x.name)), O.tableFormat],
    samples: [S1, { input: LIST, options: { format: "html" } }],
    limits: SRC_LIMIT,
    related: ["api-parameter-table-generator", "api-authentication-documentation-generator"],
    run: (t, o) => {
      const m = load(t, o);
      const bo = buildOpts(o);
      const eps = selectEndpoints(m, bo.filter);
      needEndpoints(eps);
      return tableOut(
        headerTable(m, eps, bo.lang),
        o.choice("format", ["markdown", "html", "csv", "json"] as const, "markdown"),
        "headers",
        m.title,
      );
    },
  }),
  "api-response-status-table-generator": mk({
    nameKh: "ឧបករណ៍បង្កើតតារាងស្ថានភាពចម្លើយ API",
    desc: [
      "Lists every HTTP status the endpoints return with its standard name, the descriptions from the spec and the endpoints that use it.",
      "រាយស្ថានភាព HTTP ទាំងអស់ដែល endpoint ត្រឡប់ជាមួយឈ្មោះស្តង់ដារ ការពិពណ៌នាពី spec និង endpoint ដែលប្រើ។",
    ],
    use: [
      "Use it for the status code section of the docs or to check that every endpoint documents its error statuses.",
      "ប្រើសម្រាប់ផ្នែកកូដស្ថានភាពក្នុងឯកសារ ឬពិនិត្យថា endpoint នីមួយៗចងក្រងស្ថានភាពកំហុស។",
    ],
    options: [...docOpts().filter((x) => ["input", "lang", "filter"].includes(x.name)), O.tableFormat],
    samples: [S1, { input: LIST, options: { format: "json" } }],
    limits: SRC_LIMIT,
    related: ["api-error-code-documentation-generator", "api-response-documentation-generator"],
    run: (t, o) => {
      const m = load(t, o);
      const bo = buildOpts(o);
      const eps = selectEndpoints(m, bo.filter);
      needEndpoints(eps);
      return tableOut(
        statusTable(eps, bo.lang),
        o.choice("format", ["markdown", "html", "csv", "json"] as const, "markdown"),
        "status-codes",
        m.title,
      );
    },
  }),
  "api-documentation-to-markdown": mk({
    nameKh: "ឧបករណ៍បម្លែងឯកសារ API ទៅ Markdown",
    desc: [
      "Converts an OpenAPI document, a collection or an endpoint list into one GitHub-flavoured Markdown file with a contents list. Every value is escaped so descriptions cannot inject Markdown or HTML.",
      "បម្លែងឯកសារ OpenAPI បណ្តុំ ឬបញ្ជី endpoint ទៅជាឯកសារ Markdown មួយជាមួយបញ្ជីមាតិកា។ តម្លៃទាំងអស់ត្រូវ escape ដូច្នេះការពិពណ៌នាមិនអាចបញ្ចូល Markdown ឬ HTML បានទេ។",
    ],
    use: [
      "Use it for README.md, wiki pages and repositories; pick plain lists instead of tables for viewers without table support.",
      "ប្រើសម្រាប់ README.md wiki និង repository ជ្រើសបញ្ជីជំនួសតារាងសម្រាប់កម្មវិធីមើលដែលមិនគាំទ្រតារាង។",
    ],
    options: [
      ...docOpts(),
      O.includeAuth,
      O.includeErrors,
      O.toc,
      selectOpt("flavor", ["gfm", "lists"], "gfm", [
        "`gfm` uses tables, `lists` uses bullet lists only.",
        "`gfm` ប្រើតារាង `lists` ប្រើបញ្ជីចំណុចតែប៉ុណ្ណោះ។",
      ]),
    ],
    samples: [S1, { input: POSTMAN, options: { flavor: "lists", toc: false, examples: false } }],
    limits: SRC_LIMIT,
    related: ["api-documentation-to-html", "api-documentation-exporter"],
    run: (t, o) => {
      const m = load(t, o);
      let b = fullDoc(m, buildOpts(o), { auth: o.bool("includeAuth", true), errors: o.bool("includeErrors", true) });
      if (o.bool("toc", true)) b = withToc(b);
      return mdOut(b, m, "docs", {}, o.choice("flavor", ["gfm", "lists"] as const, "gfm") === "gfm");
    },
  }),
  "api-documentation-to-html": mk({
    nameKh: "ឧបករណ៍បម្លែងឯកសារ API ទៅ HTML",
    desc: [
      "Converts API documentation into one self-contained HTML page: inline CSS with light and dark mode, anchored contents list, no scripts, no external requests, a strict Content-Security-Policy and every string HTML-escaped.",
      "បម្លែងឯកសារ API ទៅជាទំព័រ HTML មួយដែលមានអ្វីៗគ្រប់យ៉ាង៖ CSS ក្នុងទំព័រមានរបៀបភ្លឺ និងងងឹត បញ្ជីមាតិកាមាន anchor គ្មាន script គ្មានសំណើខាងក្រៅ Content-Security-Policy តឹងរ៉ឹង និងអក្សរទាំងអស់ត្រូវ escape HTML។",
    ],
    use: [
      "Use it to publish the docs as a static file or attach them to an email; it renders Khmer and other scripts correctly.",
      "ប្រើដើម្បីផ្សព្វផ្សាយឯកសារជាឯកសារ static ឬភ្ជាប់ក្នុងអ៊ីមែល វាបង្ហាញខ្មែរ និងអក្សរផ្សេងបានត្រឹមត្រូវ។",
    ],
    options: [...docOpts(), O.includeAuth, O.includeErrors, O.toc, O.title],
    ui: { inputLanguage: "text", outputLanguage: "html" },
    samples: [S1, { input: LIST, options: { toc: false, lang: "km", languages: "curl" } }],
    limits: [
      "The page contains no JavaScript, so there is no search or try-it-out; links to other sites are never generated from your text.",
      "ទំព័រគ្មាន JavaScript ដូច្នេះគ្មានការស្វែងរក ឬសាកល្បង តំណទៅគេហទំព័រផ្សេងមិនត្រូវបានបង្កើតពីអត្ថបទរបស់អ្នកទេ។",
    ],
    related: ["api-documentation-to-markdown", "api-documentation-to-pdf"],
    run: (t, o) => {
      const m = load(t, o);
      const bo = buildOpts(o);
      const html = toHtml(fullDoc(m, bo, { auth: o.bool("includeAuth", true), errors: o.bool("includeErrors", true) }), {
        title: m.title,
        toc: o.bool("toc", true),
        lang: bo.lang === "km" ? "km" : "en",
      });
      return out(html, `${slugify(m.title)}-docs.html`, "text/html", { endpoints: m.endpoints.length, bytes: html.length });
    },
  }),
  "api-documentation-to-pdf": {
    kind: "generator",
    nameKh: "ឧបករណ៍បម្លែងឯកសារ API ទៅ PDF",
    desc: [
      "Renders API documentation as a real paginated PDF (A4, headings, tables as monospaced rows, code blocks) built in your browser with the built-in Latin fonts.",
      "បង្កើតឯកសារ API ជា PDF ពិតប្រាកដមានទំព័រ (A4 ចំណងជើង តារាងជាជួរ monospace ប្លុកកូដ) នៅក្នុងកម្មវិធីរុករក ដោយប្រើពុម្ពអក្សរ Latin ដែលភ្ជាប់មកជាមួយ។",
    ],
    use: [
      "Use it for Latin-script documentation you want to print or sign off. For Khmer or other scripts use the HTML export instead.",
      "ប្រើសម្រាប់ឯកសារអក្សរ Latin ដែលចង់បោះពុម្ព ឬអនុម័ត។ សម្រាប់ខ្មែរ ឬអក្សរផ្សេង សូមប្រើ HTML។",
    ],
    options: [
      ...docOpts(),
      O.includeAuth,
      O.includeErrors,
      O.title,
      selectOpt("onNonLatin", ["replace", "fail"], "replace", [
        "What to do with characters the PDF fonts cannot draw: replace them with `?` (and warn) or stop with an error.",
        "អ្វីដែលត្រូវធ្វើជាមួយតួអក្សរដែលពុម្ព PDF មិនអាចគូរ៖ ជំនួសដោយ `?` (ព្រមាន) ឬបញ្ឈប់ដោយកំហុស។",
      ]),
    ],
    samples: [S1, { input: LIST, options: { examples: false, includeErrors: false } }],
    limits: [
      "jsPDF has no Khmer font: Khmer, Thai, Chinese and other non-Latin text cannot be drawn and is replaced by `?` (or rejected with onNonLatin=fail). Use the HTML export for those. Tables are plain monospaced rows; at most 400 pages.",
      "jsPDF គ្មានពុម្ពអក្សរខ្មែរ៖ ខ្មែរ ថៃ ចិន និងអក្សរមិនមែន Latin ផ្សេងមិនអាចគូរបាន ហើយត្រូវជំនួសដោយ `?` (ឬបដិសេធតាម onNonLatin=fail)។ សូមប្រើ HTML សម្រាប់ករណីទាំងនោះ។ តារាងជាជួរ monospace ធម្មតា អតិបរមា 400 ទំព័រ។",
    ],
    related: ["api-documentation-to-html", "api-documentation-to-markdown"],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    run: async ({ text, options }) => {
      const o = new Opts(options);
      const m = load(textOf(text, o), o);
      const bo = buildOpts(o);
      const blocks = fullDoc(m, bo, { auth: o.bool("includeAuth", true), errors: o.bool("includeErrors", true) });
      const bad = nonLatin(toMarkdown(blocks));
      if (bad.length && o.choice("onNonLatin", ["replace", "fail"] as const, "replace") === "fail")
        fail(
          "NON_LATIN",
          [
            "The text contains characters a PDF cannot show ({chars}). Export HTML instead.",
            "អត្ថបទមានតួអក្សរដែល PDF មិនអាចបង្ហាញ ({chars})។ សូមនាំចេញជា HTML។",
          ],
          { chars: bad.slice(0, 8).join(" ") },
        );
      const { blob, pages, replaced } = await toPdfBlob(blocks, m.title);
      return new FileOut(blob, `${slugify(m.title)}-docs.pdf`, {
        pages,
        endpoints: m.endpoints.length,
        replacedCharacters: replaced,
        warning: replaced ? "Non-Latin characters were replaced by ? (the PDF fonts have no glyphs for them); use the HTML export." : "",
      });
    },
  },
  "api-documentation-exporter": mk({
    nameKh: "ឧបករណ៍នាំចេញឯកសារ API",
    desc: [
      "Exports the documentation in the format you pick: Markdown, HTML, AsciiDoc, reStructuredText or JSON (the structured document), with the same escaping rules in every format.",
      "នាំចេញឯកសារជាទម្រង់ដែលអ្នកជ្រើស៖ Markdown HTML AsciiDoc reStructuredText ឬ JSON (ឯកសារមានរចនាសម្ព័ន្ធ) ជាមួយច្បាប់ escape ដូចគ្នាគ្រប់ទម្រង់។",
    ],
    use: [
      "Use it to feed other documentation systems (Sphinx wants reStructuredText, Antora and Asciidoctor want AsciiDoc).",
      "ប្រើដើម្បីផ្តល់ទៅប្រព័ន្ធឯកសារផ្សេង (Sphinx ត្រូវការ reStructuredText, Antora និង Asciidoctor ត្រូវការ AsciiDoc)។",
    ],
    options: [
      ...docOpts(),
      O.includeAuth,
      O.includeErrors,
      O.title,
      selectOpt("format", DOC_FORMATS, "asciidoc", ["Export format.", "ទម្រង់នាំចេញ។"]),
    ],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    samples: [
      { input: OAS_JSON, options: { format: "asciidoc" } },
      { input: LIST, options: { format: "rst", examples: false } },
    ],
    limits: SRC_LIMIT,
    related: ["api-documentation-to-markdown", "api-documentation-to-html"],
    run: (t, o) => {
      const m = load(t, o);
      const fmt = o.choice("format", DOC_FORMATS as readonly DocFormat[] as readonly [DocFormat, ...DocFormat[]], "asciidoc");
      const text = render(
        fullDoc(m, buildOpts(o), { auth: o.bool("includeAuth", true), errors: o.bool("includeErrors", true) }),
        fmt,
        m.title,
      );
      return out(text, `${slugify(m.title)}-docs.${DOC_EXT[fmt].ext}`, DOC_EXT[fmt].mime, { endpoints: m.endpoints.length, format: fmt });
    },
  }),
};

// ------------------------------------------------------------------ helpers of the change tools

function changeInput(text: string, o: Opts) {
  const otherText = o.str("other", "", false, null, 2_000_000) ?? "";
  const extra = o.str("changes", "", false, null, 50_000) ?? "";
  let oldM: DocModel | null = null;
  let newM: DocModel | null = null;
  let title = o.str("title", "", false, null, 200) ?? "";
  const isList = !otherText.trim() && parseChangeList(text).length > 0;
  if (!isList) {
    if (!otherText.trim())
      fail("MISSING_OTHER", [
        "Paste the NEW version in the second box, or write the changes as `added: ...` lines.",
        "បិទភ្ជាប់កំណែថ្មីក្នុងប្រអប់ទីពីរ ឬសរសេរការផ្លាស់ប្តូរជាបន្ទាត់ `added: ...`។",
      ]);
    oldM = loadDocModel(text);
    newM = loadDocModel(otherText);
    title = title || newM.title;
  }
  const { items } = changesFrom(oldM, newM, isList ? text + "\n" + extra : extra);
  if (!items.length && isList) fail("NO_CHANGES", ["No change lines found.", "រកមិនឃើញបន្ទាត់ការផ្លាស់ប្តូរទេ។"]);
  return { items, title: title || "API", oldM, newM };
}

function csvCell(s: string): string {
  const t = s.replace(/\r?\n/g, " ");
  const safe = /^[=+\-@\t]/.test(t) ? `'${t}` : t;
  return /[",]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
const plain = (c: Cell): string => (Array.isArray(c) ? c : [c]).map((p) => (typeof p === "string" ? p : p.code)).join("");
function tableOut(
  table: Extract<Block, { t: "table" }>,
  format: "markdown" | "html" | "csv" | "json",
  name: string,
  title: string,
): TextOut {
  const file = `${slugify(title)}-${name}`;
  const meta = { rows: table.rows.length };
  if (format === "markdown") return out(toMarkdown([table]), `${file}.md`, "text/markdown", meta);
  if (format === "html")
    return out(
      toHtml([{ t: "h", level: 1, text: `${title} ${name}` }, table], { title: `${title} ${name}`, toc: false }),
      `${file}.html`,
      "text/html",
      meta,
    );
  if (format === "csv")
    return out(
      [table.head, ...table.rows.map((r) => table.head.map((_, i) => plain(r[i] ?? "")))]
        .map((r) => r.map(csvCell).join(","))
        .join("\r\n") + "\r\n",
      `${file}.csv`,
      "text/csv",
      meta,
    );
  return out(
    JSON.stringify(
      table.rows.map((r) => Object.fromEntries(table.head.map((h, i) => [h, plain(r[i] ?? "")]))),
      null,
      2,
    ) + "\n",
    `${file}.json`,
    "application/json",
    meta,
  );
}
void escMd;
void ERR;
void fromBoth;
void paramTable;
