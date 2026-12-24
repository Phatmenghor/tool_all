/* API Tools: REST API design (part 1: endpoints, resources, naming, versioning, bodies, errors, pagination, filtering, sorting).
 * Part 2 (search, bulk, wrappers, status codes, problem details, idempotency, HATEOAS, contracts, analysis) lives in rest-design-2.ts. */
import { stringify } from "yaml";
import {
  E_RES,
  camel,
  checkConsistency,
  checkPath,
  collectionName,
  exampleObject,
  findingsText,
  idParamName,
  isParamSeg,
  kebab,
  objectSchema,
  paramName,
  parseFields,
  pascal,
  singular,
  splitPath,
  words,
  parseRouteInput,
  statusInfo,
} from "../core/restdesign";
import { REST_TOOLS_2 } from "./rest-design-2";
import { areaOpt, boolOpt, defineTool, fail, fromBoth, numOpt, out, selectOpt, textOpt, type ApiToolMap, type Pair } from "../core/spec";

const FIELDS_DESC: Pair = [
  "Fields of the resource: `name:type` separated by commas or new lines. Types: string, integer, number, boolean, uuid, email, uri, date, datetime, enum(a|b). Add ! for required and [] for arrays.",
  "វាលរបស់ resource៖ `name:type` ញែកដោយក្បៀស ឬបន្ទាត់ថ្មី។ ប្រភេទ៖ string, integer, number, boolean, uuid, email, uri, date, datetime, enum(a|b)។ ប្រើ ! សម្រាប់ចាំបាច់ និង [] សម្រាប់អារេ។",
];
const DEF_FIELDS = "id:uuid, name:string!, email:email!, age:integer, status:enum(active|blocked), createdAt:datetime";
const RESOURCE = textOpt("resource", "users", [
  "Resource name in any spelling (user, UserProfile, user_profiles); it becomes a plural kebab-case collection.",
  "ឈ្មោះ resource ក្នុងការសរសេរណាមួយ (user, UserProfile, user_profiles) វាក្លាយជាបណ្តុំ kebab-case ពហុវចនៈ។",
]);
const ID_STYLE = selectOpt("idStyle", ["id", "resourceId"], "id", [
  "Name of the path parameter: `{id}` or `{userId}` (resource-specific, clearer in nested routes).",
  "ឈ្មោះ path parameter៖ `{id}` ឬ `{userId}` (ជាក់លាក់តាម resource ច្បាស់ជាងក្នុងផ្លូវ nested)។",
]);
const SEED = numOpt("seed", 1, 0, 1_000_000, ["Seed for the deterministic example data.", "Seed សម្រាប់ទិន្នន័យគំរូដែលអាចធ្វើឡើងវិញ។"]);

/* ---------------------------------------------------------------- endpoints */

interface Ep {
  method: string;
  path: string;
  opId: string;
  summary: string;
  status: number;
  errors: number[];
  hasBody: boolean;
  location: boolean;
}
const SUMMARY: Record<string, string> = {
  GET: "Retrieve",
  POST: "Create",
  PUT: "Replace",
  PATCH: "Update",
  DELETE: "Delete",
  HEAD: "Check",
  OPTIONS: "Describe options of",
};

function makeEp(method: string, collection: string, byId: boolean, idp: string): Ep {
  const m = method.toUpperCase();
  const one = singular(collection);
  const path = `/${collection}${byId ? `/{${idp}}` : ""}`;
  const status = m === "POST" ? 201 : m === "DELETE" || m === "OPTIONS" ? 204 : 200;
  const errors = [401, 403];
  if (byId) errors.push(404);
  if (["POST", "PUT", "PATCH"].includes(m)) errors.push(400, 415, 422);
  if (m === "POST" && !byId) errors.push(409);
  if (m === "PUT" || m === "PATCH" || m === "DELETE") errors.push(409, 412);
  if (m === "GET" && !byId) errors.push(400);
  return {
    method: m,
    path,
    status,
    errors: [...new Set(errors)].sort((a, b) => a - b),
    opId: camel(
      `${m === "GET" ? (byId ? "get" : "list") : m === "POST" ? "create" : m === "PUT" ? "replace" : m === "PATCH" ? "update" : m === "DELETE" ? "delete" : m.toLowerCase()} ${byId || m === "POST" ? one : collection}`,
    ),
    summary: `${SUMMARY[m] ?? m} ${byId || m === "POST" ? `a ${words(one).join(" ")}` : words(collection).join(" ")}`,
    hasBody: ["POST", "PUT", "PATCH"].includes(m),
    location: m === "POST",
  };
}

function errorRefs(codes: number[]): Record<string, unknown> {
  const names: Record<number, string> = {
    400: "Bad request",
    401: "Authentication required",
    403: "Not allowed",
    404: "Not found",
    409: "Conflict",
    412: "Precondition failed",
    415: "Unsupported media type",
    422: "Validation failed",
  };
  return Object.fromEntries(
    codes.map((c) => [
      String(c),
      { description: names[c] ?? "Error", content: { "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } } } },
    ]),
  );
}

function openapiOf(
  eps: Ep[],
  collection: string,
  fieldsSchema: Record<string, unknown>,
  inputSchema: Record<string, unknown>,
  idp: string,
): string {
  const one = pascal(singular(collection));
  const paths: Record<string, Record<string, unknown>> = {};
  for (const e of eps) {
    const op: Record<string, unknown> = { operationId: e.opId, summary: e.summary, tags: [collection] };
    if (e.path.includes("{")) op.parameters = [{ name: idp, in: "path", required: true, schema: { type: "string" } }];
    if (e.hasBody)
      op.requestBody = { required: true, content: { "application/json": { schema: { $ref: `#/components/schemas/${one}Input` } } } };
    const ok: Record<string, unknown> = { description: e.status === 204 ? "No content" : e.status === 201 ? "Created" : "OK" };
    if (e.status !== 204)
      ok.content = {
        "application/json": {
          schema:
            e.method === "GET" && !e.path.includes("{")
              ? { type: "array", items: { $ref: `#/components/schemas/${one}` } }
              : { $ref: `#/components/schemas/${one}` },
        },
      };
    if (e.location)
      ok.headers = { Location: { description: "URL of the created resource", schema: { type: "string", format: "uri-reference" } } };
    op.responses = { [String(e.status)]: ok, ...errorRefs(e.errors) };
    (paths[e.path] ??= {})[e.method.toLowerCase()] = op;
  }
  return stringify({
    openapi: "3.1.0",
    info: { title: `${pascal(collection)} API`, version: "1.0.0" },
    paths,
    components: {
      schemas: {
        [one]: fieldsSchema,
        [`${one}Input`]: inputSchema,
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
      },
    },
  });
}

function expressOf(eps: Ep[], idp: string): string {
  const lines = ['import { Router } from "express";', "", "export const router = Router();", ""];
  for (const e of eps) {
    const path = e.path.replace(/\{(\w+)\}/g, ":$1");
    lines.push(`router.${e.method.toLowerCase()}(${JSON.stringify(path)}, async (req, res) => {`);
    lines.push(`  // ${e.summary}`);
    if (e.path.includes("{")) lines.push(`  const ${idp} = req.params.${idp};`);
    lines.push(
      e.status === 204
        ? "  res.status(204).end();"
        : e.location
          ? `  res.status(201).location(${JSON.stringify(e.path.replace(/\/\{\w+\}$/, "/"))} + "<new-id>").json({});`
          : `  res.status(${e.status}).json({});`,
    );
    lines.push("});", "");
  }
  return lines.join("\n");
}
function springOf(eps: Ep[], collection: string, idp: string): string {
  const cls = pascal(singular(collection));
  const lines = [
    "import org.springframework.http.ResponseEntity;",
    "import org.springframework.web.bind.annotation.*;",
    "",
    "@RestController",
    `@RequestMapping("/${collection}")`,
    `public class ${cls}Controller {`,
  ];
  for (const e of eps) {
    const sub = e.path.slice(collection.length + 1);
    const ann = e.method[0] + e.method.slice(1).toLowerCase() + "Mapping";
    const args = [e.path.includes("{") ? `@PathVariable("${idp}") String ${idp}` : "", e.hasBody ? `@RequestBody ${cls}Input body` : ""]
      .filter(Boolean)
      .join(", ");
    lines.push(
      "",
      `  @${ann}(${sub ? JSON.stringify(sub) : ""})`,
      `  public ResponseEntity<?> ${e.opId}(${args}) {`,
      `    // ${e.summary}`,
    );
    lines.push(
      e.status === 204
        ? "    return ResponseEntity.noContent().build();"
        : e.status === 201
          ? "    return ResponseEntity.status(201).build(); // set the Location header"
          : "    return ResponseEntity.ok().build();",
      "  }",
    );
  }
  lines.push("}");
  return lines.join("\n");
}
function tableOf(eps: Ep[]): string {
  const rows = eps.map(
    (e) => `${e.method.padEnd(7)} ${e.path.padEnd(28)} ${String(e.status).padEnd(4)} ${e.errors.join(",")}   ${e.summary}`,
  );
  return ["METHOD  PATH                         OK   ERRORS   SUMMARY", ...rows].join("\n");
}
function render(
  eps: Ep[],
  format: string,
  collection: string,
  fields: ReturnType<typeof parseFields>,
  idp: string,
): { text: string; file: string; mime: string } {
  if (format === "openapi")
    return {
      text: openapiOf(eps, collection, objectSchema(fields), objectSchema(fields, true), idp),
      file: `${collection}.openapi.yaml`,
      mime: "application/yaml",
    };
  if (format === "express") return { text: expressOf(eps, idp), file: `${collection}.router.js`, mime: "text/javascript" };
  if (format === "spring")
    return { text: springOf(eps, collection, idp), file: `${pascal(singular(collection))}Controller.java`, mime: "text/x-java-source" };
  return { text: tableOf(eps), file: `${collection}.endpoints.txt`, mime: "text/plain" };
}
const FORMAT_EP = selectOpt("format", ["table", "openapi", "express", "spring"], "table", [
  "Output: a table, an OpenAPI 3.1 fragment, an Express router or a Spring controller skeleton.",
  "លទ្ធផល៖ តារាង បំណែក OpenAPI 3.1 router Express ឬគ្រោង Spring controller។",
]);

const endpoint = defineTool({
  nameKh: "ឧបករណ៍បង្កើត REST API Endpoint",
  desc: [
    "Designs one REST endpoint for a resource: correct URL (plural kebab-case), method, success status, error statuses, an example response and optional OpenAPI, Express or Spring code.",
    "រចនា REST endpoint មួយសម្រាប់ resource៖ URL ត្រឹមត្រូវ (kebab-case ពហុវចនៈ) method status ជោគជ័យ status កំហុស ឧទាហរណ៍ចម្លើយ និងកូដ OpenAPI, Express ឬ Spring (ជាជម្រើស)។",
  ],
  use: [
    "Use it when you need one well-formed endpoint (for example POST /users) with the right status codes before writing code.",
    "ប្រើវានៅពេលអ្នកត្រូវការ endpoint មួយត្រឹមត្រូវ (ឧទាហរណ៍ POST /users) ជាមួយ status code ត្រឹមត្រូវ មុនសរសេរកូដ។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", DEF_FIELDS, FIELDS_DESC),
    RESOURCE,
    selectOpt("method", ["GET", "POST", "PUT", "PATCH", "DELETE"], "POST"),
    boolOpt("byId", false, [
      "Address one item (`/users/{id}`) instead of the collection (`/users`).",
      "ចូលដល់ធាតុមួយ (`/users/{id}`) ជំនួសបណ្តុំ (`/users`)។",
    ]),
    ID_STYLE,
    FORMAT_EP,
    SEED,
  ],
  samples: [
    { input: DEF_FIELDS, options: { resource: "user", method: "POST" } },
    {
      input: "id:uuid, title:string!, done:boolean",
      options: { resource: "TodoItem", method: "PATCH", byId: true, format: "openapi", idStyle: "resourceId" },
    },
  ],
  limits: ["Generates a skeleton and the contract; it does not implement business logic.", "បង្កើតគ្រោង និងកិច្ចសន្យា មិនអនុវត្តតក្កវិជ្ជាអាជីវកម្មទេ។"],
  related: ["rest-api-crud-endpoint-generator", "rest-api-status-code-selector", "rest-api-naming-validator"],
  ui: { inputLanguage: "text", outputLanguage: "code" },
  run: fromBoth((text, o) => {
    const fields = parseFields(text || o.str("input", DEF_FIELDS)!);
    const col = collectionName(o.str("resource", "users")!);
    const idp = idParamName(col, o.choice("idStyle", ["id", "resourceId"], "id"));
    const method = o.choice("method", ["GET", "POST", "PUT", "PATCH", "DELETE"], "POST");
    const byId = o.bool("byId", false) || ["PUT", "PATCH", "DELETE"].includes(method);
    const e = makeEp(method, col, byId, idp);
    const seed = o.int("seed", 1);
    const sample = exampleObject(fields, seed);
    const r = render([e], o.choice("format", ["table", "openapi", "express", "spring"], "table"), col, fields, idp);
    const head = [
      `${e.method} ${e.path}`,
      `Success: ${e.status}${e.location ? " (+ Location header)" : ""}`,
      `Errors: ${e.errors.join(", ")}`,
      e.hasBody
        ? `Request body (${method === "PATCH" ? "send only changed fields" : "full"}):\n${JSON.stringify(exampleObject(fields, seed, 0, { skipReadOnly: true }), null, 2)}`
        : "",
      e.status !== 204
        ? `Response body:\n${JSON.stringify(byId || method === "POST" ? sample : [sample], null, 2)}`
        : "Response body: empty",
      "",
    ]
      .filter((x) => x !== "")
      .join("\n");
    return out(`${head}\n\n${r.text}\n`, r.file, r.mime, { method: e.method, path: e.path, status: e.status });
  }),
});

const crud = defineTool({
  nameKh: "ឧបករណ៍បង្កើត REST API CRUD Endpoint",
  desc: [
    "Generates the full CRUD route set of a resource (list, create, read, replace, update, delete) with status codes, Location header and optional OpenAPI, Express or Spring code.",
    "បង្កើតសំណុំផ្លូវ CRUD ពេញលេញនៃ resource (list, create, read, replace, update, delete) ជាមួយ status code, Location header និងកូដ OpenAPI, Express ឬ Spring។",
  ],
  use: [
    "Use it to scaffold a whole resource consistently instead of hand-writing six routes.",
    "ប្រើវាដើម្បីបង្កើតគ្រោង resource ទាំងមូលឱ្យស្របគ្នា ជំនួសការសរសេរផ្លូវប្រាំមួយដោយដៃ។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", DEF_FIELDS, FIELDS_DESC),
    RESOURCE,
    boolOpt("includePatch", true, ["Include PATCH (partial update) next to PUT.", "រួមបញ្ចូល PATCH (ធ្វើបច្ចុប្បន្នភាពមួយផ្នែក) ជាមួយ PUT។"]),
    boolOpt("includePut", true, ["Include PUT (full replacement).", "រួមបញ្ចូល PUT (ជំនួសទាំងស្រុង)។"]),
    ID_STYLE,
    FORMAT_EP,
  ],
  samples: [
    { input: DEF_FIELDS, options: { resource: "users" } },
    {
      input: "id:uuid, sku:string!, price:number!, tags:string[]",
      options: { resource: "product", format: "express", includePut: false, idStyle: "resourceId" },
    },
  ],
  related: ["rest-api-endpoint-generator", "rest-api-contract-generator"],
  ui: { inputLanguage: "text", outputLanguage: "code" },
  run: fromBoth((text, o) => {
    const fields = parseFields(text || DEF_FIELDS);
    const col = collectionName(o.str("resource", "users")!);
    const idp = idParamName(col, o.choice("idStyle", ["id", "resourceId"], "id"));
    const eps = [makeEp("GET", col, false, idp), makeEp("POST", col, false, idp), makeEp("GET", col, true, idp)];
    if (o.bool("includePut", true)) eps.push(makeEp("PUT", col, true, idp));
    if (o.bool("includePatch", true)) eps.push(makeEp("PATCH", col, true, idp));
    eps.push(makeEp("DELETE", col, true, idp));
    const r = render(eps, o.choice("format", ["table", "openapi", "express", "spring"], "table"), col, fields, idp);
    return out(r.text + "\n", r.file, r.mime, { routes: eps.length, collection: col });
  }),
});

/* ---------------------------------------------------------------- resource designer */

interface Rel {
  parent: string;
  child: string;
  kind: "many" | "one" | "m2m";
}
function parseRelations(text: string): { names: string[]; rels: Rel[] } {
  const names: string[] = [];
  const rels: Rel[] = [];
  const add = (n: string) => {
    const s = singular(words(n).join(" ").replace(/ /g, "-"));
    if (!names.includes(s)) names.push(s);
    return s;
  };
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim().replace(/\.$/, "");
    if (!l || l.startsWith("#")) continue;
    let m: RegExpExecArray | null;
    if ((m = /^(.+?)\s+(?:has and belongs to many|has many and belongs to many|many[- ]to[- ]many)\s+(.+)$/i.exec(l)))
      rels.push({ parent: add(m[1]), child: add(m[2]), kind: "m2m" });
    else if ((m = /^(.+?)\s+(?:has|owns|contains)\s+many\s+(.+)$/i.exec(l)))
      rels.push({ parent: add(m[1]), child: add(m[2]), kind: "many" });
    else if ((m = /^(.+?)\s+(?:has|owns|contains)\s+(?:one|a|an)\s+(.+)$/i.exec(l)))
      rels.push({ parent: add(m[1]), child: add(m[2]), kind: "one" });
    else if ((m = /^(.+?)\s+belongs\s+to\s+(?:a\s+|an\s+|one\s+)?(.+)$/i.exec(l)))
      rels.push({ parent: add(m[2]), child: add(m[1]), kind: "many" });
    else if (/^[A-Za-z][\w -]*$/.test(l)) add(l);
    else
      fail(
        "INVALID_INPUT",
        [
          'Cannot read the line "{l}". Use "user has many orders", "order belongs to user" or a bare resource name.',
          'មិនអាចអានបន្ទាត់ "{l}" ទេ។ ប្រើ "user has many orders", "order belongs to user" ឬឈ្មោះ resource ទទេ។',
        ],
        { l: l.slice(0, 60) },
      );
    if (names.length > 200) fail("TOO_LARGE", ["Too many resources (max 200).", "resource ច្រើនពេក (អតិបរមា 200)។"]);
  }
  if (!names.length) fail("MISSING_INPUT", E_RES);
  return { names, rels };
}

const resourceDesigner = defineTool({
  nameKh: "ឧបករណ៍រចនា REST API Resource",
  desc: [
    'Turns a plain description of entities and relations ("user has many orders") into a RESTful URL design: plural collections, nested routes capped at a depth, shallow item routes and filter alternatives.',
    'បម្លែងការពិពណ៌នាធម្មតានៃ entity និងទំនាក់ទំនង ("user has many orders") ទៅជាការរចនា URL RESTful៖ បណ្តុំពហុវចនៈ ផ្លូវ nested កំណត់ជម្រៅ ផ្លូវធាតុរាក់ និងជម្រើស filter។',
  ],
  use: [
    "Use it at the start of API design to decide which URLs exist and how deep they nest.",
    "ប្រើវានៅដើមការរចនា API ដើម្បីសម្រេចថា URL ណាមាន និង nested ជ្រៅប៉ុនណា។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", "user has many orders\norder has many order items\norder belongs to user\nuser has one profile", [
      'One relation per line: "A has many B", "A has one B", "B belongs to A", "A has and belongs to many B", or a bare resource name.',
      'ទំនាក់ទំនងមួយបន្ទាត់ក្នុងមួយ៖ "A has many B", "A has one B", "B belongs to A", "A has and belongs to many B" ឬឈ្មោះ resource ទទេ។',
    ]),
    numOpt("maxDepth", 2, 1, 5, [
      "1 = no nesting (use filters), 2 = /parents/{id}/children with shallow item URLs (usual advice), 3+ also show the full chain up to that depth.",
      "1 = គ្មាន nested (ប្រើ filter) 2 = /parents/{id}/children ជាមួយ URL ធាតុរាក់ (ដំបូន្មានទូទៅ) 3+ បង្ហាញខ្សែសង្វាក់ពេញរហូតដល់ជម្រៅនោះ។",
    ]),
    ID_STYLE,
  ],
  samples: [
    { input: "user has many orders\norder has many order items\norder belongs to user\nuser has one profile" },
    {
      input:
        "author has many posts\npost has many comments\ncomment has many reactions\nreaction has many reports\npost has and belongs to many tags",
      options: { maxDepth: 2, idStyle: "resourceId" },
    },
  ],
  limits: [
    "Heuristic design from your description; cycles are cut and every route is a proposal to review.",
    "ការរចនាតាមការពិពណ៌នារបស់អ្នក វដ្តត្រូវបានកាត់ ហើយផ្លូវនីមួយៗជាសំណើដែលត្រូវពិនិត្យ។",
  ],
  related: ["rest-api-route-builder", "rest-api-naming-validator", "rest-api-hateoas-link-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const { names, rels } = parseRelations(text);
    const maxDepth = o.int("maxDepth", 2, 1, 5);
    const style = o.choice("idStyle", ["id", "resourceId"], "id");
    const col = (n: string) => collectionName(n);
    const idp = (n: string) => idParamName(col(n), style);
    const parentOf = new Map<string, string>();
    for (const r of rels) if (r.kind !== "m2m" && !parentOf.has(r.child) && r.child !== r.parent) parentOf.set(r.child, r.parent);
    const depthOf = (n: string, seen = new Set<string>()): number => {
      const p = parentOf.get(n);
      if (!p || seen.has(n)) return 1;
      return 1 + depthOf(p, new Set([...seen, n]));
    };
    const lines: string[] = ["# Top-level collections (every resource is addressable on its own)"];
    for (const n of names) lines.push(`GET,POST  /${col(n)}`, `GET,PUT,PATCH,DELETE  /${col(n)}/{${idp(n)}}`);
    lines.push("", "# Relationships");
    const notes: string[] = [];
    for (const r of rels) {
      const pc = col(r.parent);
      if (r.kind === "one") {
        lines.push(`GET,PUT,PATCH  /${pc}/{${idp(r.parent)}}/${kebab(r.child)}    (${r.parent} has one ${r.child}: singular sub-resource)`);
        continue;
      }
      if (r.kind === "m2m") {
        lines.push(
          `GET  /${pc}/{${idp(r.parent)}}/${col(r.child)}    PUT,DELETE  /${pc}/{${idp(r.parent)}}/${col(r.child)}/{${idp(r.child)}}    (link / unlink)`,
          `GET  /${col(r.child)}/{${idp(r.child)}}/${pc}    (other direction)`,
        );
        notes.push(
          `${r.parent} <-> ${r.child} is many-to-many: expose the link as a sub-collection and, if the link has data of its own, as its own resource (for example /${kebab(r.parent)}-${col(r.child)}).`,
        );
        continue;
      }
      const d = depthOf(r.parent) + 1;
      if (maxDepth >= 2) {
        lines.push(
          `GET,POST  /${pc}/{${idp(r.parent)}}/${col(r.child)}    (${r.child} of one ${r.parent}; item stays at /${col(r.child)}/{${idp(r.child)}})`,
        );
        if (d >= 3 && d <= maxDepth) {
          const chain: string[] = [];
          for (let n: string | undefined = r.parent, g = 0; n && g < 10; n = parentOf.get(n), g++) chain.unshift(`${col(n)}/{${idp(n)}}`);
          lines.push(`GET,POST  /${chain.join("/")}/${col(r.child)}    (full chain, depth ${d})`);
        } else if (d > maxDepth)
          notes.push(
            `${col(r.child)} sits ${d} levels deep in the hierarchy; only the shallow /${pc}/{${idp(r.parent)}}/${col(r.child)} form is offered (limit ${maxDepth}).`,
          );
      } else {
        lines.push(`GET  /${col(r.child)}?${camel(r.parent)}Id={${idp(r.parent)}}    (flattened: nesting is off at depth 1)`);
        notes.push(`${col(r.child)} is filtered from the top level instead of nested.`);
      }
    }
    const cyc = [...parentOf.keys()].filter((k) => depthOf(k) > names.length);
    if (cyc.length) notes.push(`Relation cycle around: ${cyc.join(", ")}.`);
    return out(
      [
        ...lines,
        "",
        ...(notes.length ? ["# Notes", ...notes.map((n) => "- " + n)] : []),
        "",
        `Resources: ${names.length}, relations: ${rels.length}, max nesting depth: ${maxDepth}`,
      ].join("\n") + "\n",
      "resources.txt",
      "text/plain",
      { resources: names.length, relations: rels.length },
    );
  }),
});

/* ---------------------------------------------------------------- route builder */

const routeBuilder = defineTool({
  nameKh: "ឧបករណ៍បង្កើត REST API Route",
  desc: [
    'Builds clean route templates from rough chains such as "users > orders > items": inserts the missing id parameters, normalises case and parameter syntax and prints Express, Spring or FastAPI declarations plus a sample URL.',
    'បង្កើត route template ស្អាតពីខ្សែសង្វាក់ក្រើនដូចជា "users > orders > items"៖ បញ្ចូល id parameter ដែលខ្វះ ធ្វើឱ្យ case និងវាក្យសម្ព័ន្ធ parameter ស្របគ្នា និងបង្ហាញ Express, Spring ឬ FastAPI ព្រមទាំង URL គំរូ។',
  ],
  use: [
    "Use it to convert route notes into consistent routes and framework declarations.",
    "ប្រើវាដើម្បីបម្លែងកំណត់ត្រាផ្លូវទៅជាផ្លូវស្របគ្នា និងសេចក្តីប្រកាស framework។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", "users > orders > items\nPOST users > orders", [
      "One chain per line, separated by `>`, `/` or spaces; an optional leading METHOD; ready-made parameters like {id}, :id or <id> are kept.",
      "ខ្សែសង្វាក់មួយក្នុងមួយបន្ទាត់ ញែកដោយ `>` `/` ឬចន្លោះ អាចមាន METHOD នៅខាងមុខ parameter ដូចជា {id}, :id ឬ <id> ត្រូវបានរក្សា។",
    ]),
    selectOpt("paramStyle", ["curly", "colon", "angle"], "curly", [
      "Parameter syntax: {id}, :id or <id>.",
      "វាក្យសម្ព័ន្ធ parameter៖ {id}, :id ឬ <id>។",
    ]),
    selectOpt("framework", ["none", "express", "spring", "fastapi"], "none", [
      "Also print declarations for this framework.",
      "បង្ហាញសេចក្តីប្រកាសសម្រាប់ framework នេះផងដែរ។",
    ]),
    ID_STYLE,
    textOpt("baseUrl", "https://api.example.com/v1"),
  ],
  samples: [
    { input: "users > orders > items\nPOST users > orders" },
    {
      input: "GET /Blog_Posts/:postId/Comments\nDELETE blog-posts/{postId}/comments/{commentId}",
      options: { paramStyle: "colon", framework: "express", idStyle: "resourceId" },
    },
  ],
  related: ["rest-api-resource-designer", "rest-api-naming-validator", "rest-api-endpoint-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const style = o.choice("paramStyle", ["curly", "colon", "angle"], "curly");
    const fw = o.choice("framework", ["none", "express", "spring", "fastapi"], "none");
    const idStyle = o.choice("idStyle", ["id", "resourceId"], "id");
    const base = (o.str("baseUrl", "") ?? "").replace(/\/+$/, "");
    const fmtP = (n: string) => (style === "curly" ? `{${n}}` : style === "colon" ? `:${n}` : `<${n}>`);
    const res: string[] = [];
    const decl: string[] = [];
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
    if (!lines.length) fail("MISSING_INPUT", ["Enter at least one route chain.", "សូមបញ្ចូលខ្សែសង្វាក់ route យ៉ាងហោចណាស់មួយ។"]);
    if (lines.length > 500) fail("TOO_LARGE", ["At most 500 routes.", "route អតិបរមា 500។"]);
    for (const line of lines) {
      const mm = /^(GET|POST|PUT|PATCH|DELETE)\b\s*/i.exec(line);
      const method = (mm?.[1] ?? "GET").toUpperCase();
      const rest = mm ? line.slice(mm[0].length) : line;
      const toks = rest.split(/\s*>\s*|\/|\s+/).filter(Boolean);
      const segs: string[] = [];
      toks.forEach((t, i) => {
        if (isParamSeg(t)) {
          segs.push(fmtP(paramName(t)));
          return;
        }
        const col = collectionName(t);
        const prev = segs[segs.length - 1];
        if (segs.length && prev && !isParamSeg(prev.replace(/^\[|\]$/g, "")) && !/^(\{|:|<)/.test(prev)) {
          const prevCol = segs[segs.length - 1];
          segs.push(fmtP(idParamName(prevCol, idStyle)));
        }
        segs.push(col);
        void i;
      });
      const path = "/" + segs.join("/");
      res.push(`${method.padEnd(6)} ${path}`);
      const sample = path.replace(/\{[^}]+\}|:[A-Za-z_]\w*|<[^>]+>/g, "123");
      if (fw === "express")
        decl.push(
          `router.${method.toLowerCase()}(${JSON.stringify(path.replace(/\{(\w+)\}/g, ":$1").replace(/<(\w+)>/g, ":$1"))}, handler);`,
        );
      if (fw === "spring")
        decl.push(
          `@${method[0] + method.slice(1).toLowerCase()}Mapping(${JSON.stringify(path.replace(/:(\w+)/g, "{$1}").replace(/<(\w+)>/g, "{$1}"))})`,
        );
      if (fw === "fastapi")
        decl.push(`@app.${method.toLowerCase()}(${JSON.stringify(path.replace(/:(\w+)/g, "{$1}").replace(/<(\w+)>/g, "{$1}"))})`);
      res.push(`       e.g. ${method} ${base}${sample}`);
    }
    return out([...res, ...(decl.length ? ["", `# ${fw}`, ...decl] : [])].join("\n") + "\n", "routes.txt", "text/plain", {
      routes: lines.length,
    });
  }),
});

/* ---------------------------------------------------------------- naming validator */

const namingValidator = defineTool({
  nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ការដាក់ឈ្មោះ REST API",
  desc: [
    "Checks REST paths against naming rules: kebab-case, plural nouns, no verbs, no trailing slash, no file extensions, consistent parameter style and case, sane nesting depth. Every finding comes with a concrete fix.",
    "ពិនិត្យផ្លូវ REST តាមច្បាប់ដាក់ឈ្មោះ៖ kebab-case នាមពហុវចនៈ គ្មានកិរិយាសព្ទ គ្មាន slash ចុងក្រោយ គ្មាននាមត្រកូលឯកសារ ស្ទីល parameter និង case ស្របគ្នា ជម្រៅ nested សមរម្យ។ រាល់ការរកឃើញមានការកែតម្រូវជាក់លាក់។",
  ],
  use: [
    "Use it in review to catch URL naming problems before an API is published.",
    "ប្រើវាពេលត្រួតពិនិត្យដើម្បីចាប់បញ្ហាដាក់ឈ្មោះ URL មុន API ត្រូវបានផ្សព្វផ្សាយ។",
  ],
  kind: "validator",
  options: [
    areaOpt("input", "GET /getUsers\nPOST /user/\nGET /Users/{user_id}/Orders.json", [
      'Paths to check, one per line, optionally with a METHOD ("GET /users"), or an OpenAPI document.',
      'ផ្លូវដែលត្រូវពិនិត្យ មួយបន្ទាត់ក្នុងមួយ អាចមាន METHOD ("GET /users") ឬឯកសារ OpenAPI។',
    ]),
    numOpt("maxDepth", 2, 1, 6, ["Maximum resource nesting levels before a warning.", "កម្រិត nested resource អតិបរមាមុនព្រមាន។"]),
    boolOpt("strict", false, ["Treat warnings as errors in the verdict.", "ចាត់ទុកការព្រមានជាកំហុសក្នុងសេចក្តីសម្រេច។"]),
  ],
  samples: [
    { input: "GET /getUsers\nPOST /user/\nGET /Users/{user_id}/Orders.json" },
    {
      input:
        "GET /v1/users\nGET /v1/users/{userId}/orders/{orderId}\nPOST /v1/users/{userId}/orders\nGET /v1/users/{userId}/orders/{orderId}/items/{itemId}/notes/{noteId}",
      options: { strict: true },
    },
  ],
  related: ["rest-api-best-practices-checker", "rest-api-design-analyzer", "rest-api-route-builder"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const { routes } = parseRouteInput(text);
    const maxDepth = o.int("maxDepth", 2, 1, 6);
    const findings = routes.flatMap((r) =>
      checkPath(r.path, r.method)
        .map((f) => (f.rule === "nesting-depth" && countCollections(r.path) <= maxDepth ? null : f))
        .filter((f): f is NonNullable<typeof f> => !!f),
    );
    const all = [...findings, ...checkConsistency(routes.map((r) => r.path))];
    const errors =
      all.filter((f) => f.severity === "error").length + (o.bool("strict", false) ? all.filter((f) => f.severity === "warning").length : 0);
    const body = findingsText(all);
    return out(
      `${body || "No naming problems found."}\n\nVerdict: ${errors ? "FAIL" : "PASS"}  (${all.filter((f) => f.severity === "error").length} errors, ${all.filter((f) => f.severity === "warning").length} warnings, ${routes.length} routes checked)\n`,
      "naming-report.txt",
      "text/plain",
      { errors, findings: all.length, routes: routes.length },
    );
  }),
});
function countCollections(p: string): number {
  const { segs } = splitPath(p);
  return segs.filter((s, i) => !isParamSeg(s) && isParamSeg(segs[i + 1] ?? "")).length;
}

/* ---------------------------------------------------------------- versioning */

const versioning = defineTool({
  nameKh: "ឧបករណ៍បង្កើតកំណែ REST API",
  desc: [
    "Generates request examples for the four API versioning strategies (URL path, custom header, media type, query parameter) with real pros and cons and a recommendation.",
    "បង្កើតឧទាហរណ៍សំណើសម្រាប់យុទ្ធសាស្ត្រកំណែ API ទាំងបួន (URL path, header ផ្ទាល់ខ្លួន, media type, query parameter) ជាមួយគុណវិបត្តិ គុណសម្បត្តិពិត និងអនុសាសន៍។",
  ],
  use: [
    "Use it to pick and document a versioning strategy and to copy the exact request syntax for each.",
    "ប្រើវាដើម្បីជ្រើសរើស និងចងក្រងឯកសារយុទ្ធសាស្ត្រកំណែ និងចម្លងវាក្យសម្ព័ន្ធសំណើពិតប្រាកដ។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", "/users/42", [
      "The resource path to version (for example /users/42).",
      "ផ្លូវ resource ដែលត្រូវដាក់កំណែ (ឧទាហរណ៍ /users/42)។",
    ]),
    selectOpt("strategy", ["all", "url", "header", "media-type", "query"], "all", ["Which strategy to show.", "យុទ្ធសាស្ត្រណាដែលត្រូវបង្ហាញ។"]),
    textOpt("version", "2", ["Version number (major only: 2, v2).", "លេខកំណែ (ចម្បងតែប៉ុណ្ណោះ៖ 2, v2)។"]),
    textOpt("host", "https://api.example.com", ["Scheme and host of the API.", "scheme និង host របស់ API។"]),
    textOpt("vendor", "example", [
      "Vendor token used in the media type (application/vnd.<vendor>.v2+json).",
      "token vendor ដែលប្រើក្នុង media type (application/vnd.<vendor>.v2+json)។",
    ]),
  ],
  samples: [{ input: "/users/42" }, { input: "/orders?status=open", options: { strategy: "media-type", version: "v3", vendor: "shop" } }],
  related: ["rest-api-contract-generator", "rest-api-best-practices-checker"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const path = (text || "/users").trim();
    if (!path.startsWith("/") || /\s/.test(path))
      fail("INVALID_INPUT", ['Enter a path that starts with "/" and has no spaces.', 'សូមបញ្ចូលផ្លូវដែលចាប់ផ្តើមដោយ "/" ហើយគ្មានចន្លោះ។']);
    const major = (o.str("version", "2") ?? "2").replace(/^v/i, "");
    if (!/^\d{1,3}$/.test(major))
      fail("INVALID_INPUT", ["The version must be a whole number such as 2 or v2.", "កំណែត្រូវតែជាចំនួនគត់ដូចជា 2 ឬ v2។"]);
    const host = (o.str("host", "https://api.example.com") ?? "").replace(/\/+$/, "");
    const vendor = kebab(o.str("vendor", "example") ?? "example") || "example";
    const sep = path.includes("?") ? "&" : "?";
    const all = {
      url: {
        title: "URL path",
        request: `GET ${host}/v${major}${path}`,
        pros: "Visible, cacheable, easy to route, test and bookmark; works in every client.",
        cons: "The URL of a resource changes between versions; breaks the idea of one stable resource identifier; clients hard-code the prefix.",
      },
      header: {
        title: "Custom header",
        request: `GET ${host}${path}\nAPI-Version: ${major}`,
        pros: "Clean URLs; the resource keeps one URL.",
        cons: "Invisible in the browser, easy to forget, caches must Vary on the header; harder to test by hand.",
      },
      "media-type": {
        title: "Media type (content negotiation)",
        request: `GET ${host}${path}\nAccept: application/vnd.${vendor}.v${major}+json`,
        pros: "Most RESTful: the representation is versioned, not the resource; per-resource versioning is possible.",
        cons: "Needs content negotiation support everywhere; harder for newcomers and for gateways; set Vary: Accept.",
      },
      query: {
        title: "Query parameter",
        request: `GET ${host}${path}${sep}version=${major}`,
        pros: "Trivial to add and to try in a browser; URLs stay mostly stable.",
        cons: "Easy to omit (needs a default), pollutes caching keys, mixes version with filters.",
      },
    } as const;
    const pick = o.choice("strategy", ["all", "url", "header", "media-type", "query"], "all");
    const keys = pick === "all" ? (Object.keys(all) as (keyof typeof all)[]) : [pick as keyof typeof all];
    const blocks = keys.map(
      (k) =>
        `## ${all[k].title}\n${all[k].request}\n\nPros: ${all[k].pros}\nCons: ${all[k].cons}\n${k === "media-type" || k === "header" ? `Response: Vary: ${k === "header" ? "API-Version" : "Accept"}${k === "media-type" ? `\n          Content-Type: application/vnd.${vendor}.v${major}+json` : ""}\n` : ""}`,
    );
    const rec =
      "Recommendation: use the URL path (/v1/...) for public APIs because it is the simplest to operate and debug; version only on breaking changes (major), keep additive changes unversioned, announce deprecation with the Deprecation and Sunset headers (RFC 9745 / RFC 8594).";
    return out(`${blocks.join("\n")}\n${rec}\n`, "versioning.md", "text/markdown", { strategies: keys.length });
  }),
});

/* ---------------------------------------------------------------- request / response bodies */

const requestBody = defineTool({
  nameKh: "ឧបករណ៍បង្កើតខ្លឹមសារសំណើ REST API",
  desc: [
    "Generates a valid request body for POST, PUT or PATCH from a field list: full JSON for create and replace, JSON Merge Patch (RFC 7396) for partial updates, or URL-encoded form, plus a matching JSON Schema and cURL.",
    "បង្កើតខ្លឹមសារសំណើត្រឹមត្រូវសម្រាប់ POST, PUT ឬ PATCH ពីបញ្ជីវាល៖ JSON ពេញសម្រាប់បង្កើត និងជំនួស JSON Merge Patch (RFC 7396) សម្រាប់ធ្វើបច្ចុប្បន្នភាពមួយផ្នែក ឬ form URL-encoded ព្រមទាំង JSON Schema និង cURL ដែលស៊ីគ្នា។",
  ],
  use: [
    "Use it to get realistic request payloads (read-only fields such as id left out) for docs and tests.",
    "ប្រើវាដើម្បីទទួលបាន payload សំណើជាក់ស្តែង (វាលអានតែ ដូចជា id ត្រូវបានលុប) សម្រាប់ឯកសារ និងតេស្ត។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", DEF_FIELDS, FIELDS_DESC),
    RESOURCE,
    selectOpt("method", ["POST", "PUT", "PATCH"], "POST"),
    selectOpt("format", ["json", "form"], "json", [
      "Body encoding: JSON or application/x-www-form-urlencoded.",
      "ការអ៊ិនកូដខ្លឹមសារ៖ JSON ឬ application/x-www-form-urlencoded។",
    ]),
    boolOpt("requiredOnly", false, ["Only the required fields.", "តែវាលចាំបាច់ប៉ុណ្ណោះ។"]),
    textOpt("baseUrl", "https://api.example.com"),
    SEED,
  ],
  samples: [
    { input: DEF_FIELDS, options: { resource: "user" } },
    {
      input: "id:uuid, title:string!, done:boolean, tags:string[]",
      options: { resource: "todos", method: "PATCH", requiredOnly: true, seed: 7 },
    },
  ],
  related: ["rest-api-response-body-generator", "rest-api-endpoint-generator"],
  ui: { inputLanguage: "text", outputLanguage: "json" },
  run: fromBoth((text, o) => {
    const fields = parseFields(text || DEF_FIELDS);
    const col = collectionName(o.str("resource", "users")!);
    const method = o.choice("method", ["POST", "PUT", "PATCH"], "POST");
    const seed = o.int("seed", 1, 0, 1_000_000);
    const only = o.bool("requiredOnly", false) || method === "PATCH";
    let body = exampleObject(fields, seed, 0, { skipReadOnly: true, onlyRequired: o.bool("requiredOnly", false) });
    if (method === "PATCH") {
      const keys = Object.keys(body).slice(0, Math.max(1, Math.min(2, Object.keys(body).length)));
      body = Object.fromEntries(keys.map((k) => [k, body[k]]));
    }
    const url = `${(o.str("baseUrl", "") ?? "").replace(/\/+$/, "")}/${col}${method === "POST" ? "" : "/{id}"}`;
    const form = o.choice("format", ["json", "form"], "json") === "form";
    const ct = form ? "application/x-www-form-urlencoded" : method === "PATCH" ? "application/merge-patch+json" : "application/json";
    const raw = form
      ? Object.entries(body)
          .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(Array.isArray(v) ? v.join(",") : String(v))}`)
          .join("&")
      : JSON.stringify(body);
    const sq = (s: string) => `'${s.replace(/'/g, "'\\''")}'`;
    void only;
    return out(
      `${method} ${url}\nContent-Type: ${ct}\n\n${form ? raw : JSON.stringify(body, null, 2)}\n\n# JSON Schema of the full body (read-only fields excluded)\n${JSON.stringify(objectSchema(fields, true), null, 2)}\n\n# cURL\ncurl -X ${method} ${sq(url)} \\\n  -H ${sq("Content-Type: " + ct)} \\\n  --data-raw ${sq(raw)}\n`,
      "request-body.txt",
      "text/plain",
      { method, fields: Object.keys(body).length },
    );
  }),
});

const responseBody = defineTool({
  nameKh: "ឧបករណ៍បង្កើតខ្លឹមសារចម្លើយ REST API",
  desc: [
    "Generates deterministic example response bodies (one item or a collection) from a field list, with the right status line and headers (Content-Type, Location, ETag), ready for docs, mocks and tests.",
    "បង្កើតខ្លឹមសារចម្លើយគំរូដែលអាចធ្វើឡើងវិញ (ធាតុមួយ ឬបណ្តុំ) ពីបញ្ជីវាល ជាមួយបន្ទាត់ status និង header ត្រឹមត្រូវ (Content-Type, Location, ETag) សម្រាប់ឯកសារ mock និងតេស្ត។",
  ],
  use: [
    "Use it to produce example responses that match your resource fields exactly.",
    "ប្រើវាដើម្បីបង្កើតចម្លើយគំរូដែលត្រូវនឹងវាល resource របស់អ្នកយ៉ាងពិតប្រាកដ។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", DEF_FIELDS, FIELDS_DESC),
    RESOURCE,
    selectOpt("shape", ["item", "collection"], "item", ["Single resource or a list.", "resource តែមួយ ឬបញ្ជី។"]),
    numOpt("count", 3, 1, 50, ["Items in a collection.", "ចំនួនធាតុក្នុងបណ្តុំ។"]),
    selectOpt("status", ["200", "201"], "200", ["Success status line to show.", "បន្ទាត់ status ជោគជ័យដែលត្រូវបង្ហាញ។"]),
    SEED,
  ],
  samples: [
    { input: DEF_FIELDS, options: { resource: "users" } },
    {
      input: "id:integer, title:string!, price:number, available:boolean",
      options: { resource: "product", shape: "collection", count: 2, status: "200", seed: 5 },
    },
  ],
  related: ["rest-api-request-body-generator", "rest-api-response-wrapper-generator"],
  ui: { inputLanguage: "text", outputLanguage: "json" },
  run: fromBoth((text, o) => {
    const fields = parseFields(text || DEF_FIELDS);
    const col = collectionName(o.str("resource", "users")!);
    const seed = o.int("seed", 1, 0, 1_000_000);
    const coll = o.choice("shape", ["item", "collection"], "item") === "collection";
    const status = coll ? "200" : o.choice("status", ["200", "201"], "200");
    const body = coll
      ? Array.from({ length: o.int("count", 3, 1, 50) }, (_, i) => exampleObject(fields, seed, i))
      : exampleObject(fields, seed);
    const idv = (!Array.isArray(body) && (body as Record<string, unknown>).id) ?? 1;
    const head = [
      `HTTP/1.1 ${status} ${status === "201" ? "Created" : "OK"}`,
      "Content-Type: application/json; charset=utf-8",
      status === "201" ? `Location: /${col}/${String(idv)}` : "",
      !coll ? `ETag: "${((seed * 2654435761) >>> 0).toString(16)}"` : `X-Total-Count: ${Array.isArray(body) ? body.length : 1}`,
    ]
      .filter(Boolean)
      .join("\n");
    return out(`${head}\n\n${JSON.stringify(body, null, 2)}\n`, "response-body.txt", "text/plain", { status: Number(status) });
  }),
});

/* ---------------------------------------------------------------- errors */

const errorFormat = selectOpt("format", ["problem-json", "json-api", "google", "simple", "oauth2", "spring-boot"], "problem-json", [
  "Error format: RFC 9457 problem+json, JSON:API errors, Google style, simple, OAuth 2.0 (RFC 6749) or Spring Boot default.",
  "ទម្រង់កំហុស៖ RFC 9457 problem+json, JSON:API errors, ស្ទីល Google, សាមញ្ញ, OAuth 2.0 (RFC 6749) ឬលំនាំដើម Spring Boot។",
]);

export function errorBody(
  format: string,
  status: number,
  reason: string,
  title: string,
  detail: string,
  code: string,
  instance: string,
  fieldErrors: { field: string; message: string }[],
  base: string,
): { body: unknown; contentType: string } {
  switch (format) {
    case "json-api":
      return {
        contentType: "application/vnd.api+json",
        body: {
          errors: fieldErrors.length
            ? fieldErrors.map((f) => ({
                status: String(status),
                code,
                title,
                detail: f.message,
                source: { pointer: `/data/attributes/${f.field}` },
              }))
            : [{ status: String(status), code, title, detail }],
        },
      };
    case "google":
      return {
        contentType: "application/json",
        body: {
          error: {
            code: status,
            message: detail,
            status: reason.toUpperCase().replace(/ /g, "_"),
            ...(fieldErrors.length
              ? {
                  details: [
                    {
                      "@type": "type.googleapis.com/google.rpc.BadRequest",
                      fieldViolations: fieldErrors.map((f) => ({ field: f.field, description: f.message })),
                    },
                  ],
                }
              : {}),
          },
        },
      };
    case "simple":
      return {
        contentType: "application/json",
        body: {
          error: {
            code,
            message: detail,
            ...(fieldErrors.length ? { fields: Object.fromEntries(fieldErrors.map((f) => [f.field, f.message])) } : {}),
          },
        },
      };
    case "oauth2":
      return { contentType: "application/json", body: { error: code.toLowerCase(), error_description: detail } };
    case "spring-boot":
      return {
        contentType: "application/json",
        body: {
          timestamp: "2026-01-15T09:30:00.000+00:00",
          status,
          error: reason,
          ...(fieldErrors.length ? { errors: fieldErrors.map((f) => ({ field: f.field, defaultMessage: f.message })) } : {}),
          message: detail,
          path: instance,
        },
      };
    default:
      return {
        contentType: "application/problem+json",
        body: {
          type: `${base.replace(/\/+$/, "")}/${kebab(code)}`,
          title,
          status,
          detail,
          instance,
          ...(fieldErrors.length ? { errors: fieldErrors.map((f) => ({ pointer: `#/${f.field}`, detail: f.message })) } : {}),
        },
      };
  }
}
function parseFieldErrors(text: string): { field: string; message: string }[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 100)
    .map((l) => {
      const i = l.indexOf(":");
      return i > 0 ? { field: l.slice(0, i).trim(), message: l.slice(i + 1).trim() } : { field: "", message: l };
    })
    .filter((f) => f.field && /^[\w.[\]-]{1,80}$/.test(f.field));
}

const errorResponse = defineTool({
  nameKh: "ឧបករណ៍បង្កើតចម្លើយកំហុស REST API",
  desc: [
    "Builds a consistent error response for a status code in your chosen format (RFC 9457 problem+json, JSON:API, Google, simple, OAuth 2.0 or Spring Boot) with field errors and the headers the status requires.",
    "បង្កើតចម្លើយកំហុសស្របគ្នាសម្រាប់ status code ក្នុងទម្រង់ដែលអ្នកជ្រើស (RFC 9457 problem+json, JSON:API, Google, សាមញ្ញ, OAuth 2.0 ឬ Spring Boot) ជាមួយកំហុសវាល និង header ដែល status ត្រូវការ។",
  ],
  use: [
    "Use it to standardise error payloads across endpoints or to compare error conventions.",
    "ប្រើវាដើម្បីធ្វើស្តង់ដារ payload កំហុសលើ endpoint ឬប្រៀបធៀបអនុសញ្ញាកំហុស។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", "email: must be a valid address\nage: must be at least 18", [
      "Field errors, one `field: message` per line (leave empty for none).",
      "កំហុសវាល មួយ `field: message` ក្នុងមួយបន្ទាត់ (ទុកទទេប្រសិនបើគ្មាន)។",
    ]),
    numOpt("status", 422, 400, 599, ["HTTP status code of the error (400-599).", "HTTP status code នៃកំហុស (400-599)។"]),
    errorFormat,
    textOpt("code", "validation-failed", [
      "Stable machine-readable error code (kebab-case).",
      "កូដកំហុសដែលម៉ាស៊ីនអាចអាន មានស្ថិរភាព (kebab-case)។",
    ]),
    textOpt("detail", "The request body failed validation.", ["Human-readable explanation of the error.", "ការពន្យល់ដែលមនុស្សអានបានអំពីកំហុស។"]),
    textOpt("instance", "/users", ["Path of the request that failed.", "ផ្លូវនៃសំណើដែលបរាជ័យ។"]),
    textOpt("baseUrl", "https://api.example.com/problems", ["Base URI used for the problem type.", "URI មូលដ្ឋានសម្រាប់ប្រភេទបញ្ហា។"]),
  ],
  samples: [
    { input: "email: must be a valid address\nage: must be at least 18" },
    { input: "", options: { status: 404, format: "google", code: "not-found", detail: "User 42 does not exist.", instance: "/users/42" } },
  ],
  related: ["rest-api-problem-details-generator", "rest-api-status-code-selector"],
  ui: { inputLanguage: "text", outputLanguage: "json" },
  run: fromBoth((text, o) => {
    const status = o.int("status", 422, 400, 599);
    const info = statusInfo(status);
    const reason = info?.reason ?? (status < 500 ? "Client Error" : "Server Error");
    const code = kebab(o.str("code", "error") ?? "error") || "error";
    const fe = parseFieldErrors(text);
    const r = errorBody(
      o.choice("format", ["problem-json", "json-api", "google", "simple", "oauth2", "spring-boot"], "problem-json"),
      status,
      reason,
      reason,
      o.str("detail", reason)!,
      code,
      o.str("instance", "/")!,
      fe,
      o.str("baseUrl", "https://api.example.com/problems")!,
    );
    const headers = [
      `HTTP/1.1 ${status} ${reason}`,
      `Content-Type: ${r.contentType}`,
      status === 401 ? 'WWW-Authenticate: Bearer realm="api", error="invalid_token"' : "",
      status === 405 ? "Allow: GET, HEAD" : "",
      status === 429 || status === 503 ? "Retry-After: 30" : "",
    ]
      .filter(Boolean)
      .join("\n");
    return out(
      `${headers}\n\n${JSON.stringify(r.body, null, 2)}\n${info ? `\nWhen to use ${status}: ${info.when}${info.headers ? `\nRequired headers: ${info.headers}` : ""}\n` : ""}`,
      "error-response.txt",
      "text/plain",
      { status, fieldErrors: fe.length },
    );
  }),
});

/* ---------------------------------------------------------------- pagination / filtering / sorting */

const pagination = defineTool({
  nameKh: "ឧបករណ៍បង្កើតការបែងចែកទំព័រ REST API",
  desc: [
    "Computes real pagination for offset/limit, page/per-page, cursor and keyset styles: the request, the response body, RFC 8288 Link headers (first, prev, next, last) and total-count headers.",
    "គណនាការបែងចែកទំព័រពិតសម្រាប់ស្ទីល offset/limit, page/per-page, cursor និង keyset៖ សំណើ ខ្លឹមសារចម្លើយ Link header តាម RFC 8288 (first, prev, next, last) និង header ចំនួនសរុប។",
  ],
  use: [
    "Use it to choose a pagination style and copy a correct, consistent response shape and headers.",
    "ប្រើវាដើម្បីជ្រើសស្ទីលបែងចែកទំព័រ និងចម្លងរូបរាងចម្លើយ និង header ត្រឹមត្រូវ ស្របគ្នា។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", "https://api.example.com/v1/users", [
      "The collection URL (query parameters are kept).",
      "URL នៃបណ្តុំ (query parameter ត្រូវបានរក្សា)។",
    ]),
    selectOpt("style", ["offset", "page", "cursor", "keyset"], "offset", ["Pagination style.", "ស្ទីលបែងចែកទំព័រ។"]),
    numOpt("total", 95, 0, 10_000_000, ["Total number of items in the collection.", "ចំនួនធាតុសរុបក្នុងបណ្តុំ។"]),
    numOpt("limit", 20, 1, 1000, ["Page size.", "ទំហំទំព័រ។"]),
    numOpt("page", 2, 1, 1_000_000, [
      "Current page number (1-based; offset and keyset derive their position from it).",
      "លេខទំព័របច្ចុប្បន្ន (ចាប់ពី 1; offset និង keyset ទាញយកទីតាំងពីវា)។",
    ]),
  ],
  samples: [
    { input: "https://api.example.com/v1/users", options: { style: "offset" } },
    { input: "https://api.example.com/v1/orders?status=open", options: { style: "cursor", total: 500, limit: 50, page: 3 } },
  ],
  limits: [
    "Cursors are demonstration values (base64url of the position); real cursors should be opaque and signed.",
    "cursor គឺជាតម្លៃបង្ហាញ (base64url នៃទីតាំង) cursor ពិតគួរមិនអាចអាន និងចុះហត្ថលេខា។",
  ],
  related: ["rest-api-filtering-generator", "rest-api-sorting-generator", "rest-api-response-wrapper-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    let u: URL;
    try {
      u = new URL((text || "https://api.example.com/items").trim());
    } catch {
      return fail("INVALID_URL", ["The collection URL is not valid.", "URL នៃបណ្តុំមិនត្រឹមត្រូវ។"]);
    }
    if (u.protocol !== "http:" && u.protocol !== "https:") fail("INVALID_URL", ["Use an http(s) URL.", "ប្រើ URL http(s)។"]);
    const style = o.choice("style", ["offset", "page", "cursor", "keyset"], "offset");
    const total = o.int("total", 95, 0, 10_000_000);
    const limit = o.int("limit", 20, 1, 1000);
    const lastPage = Math.max(1, Math.ceil(total / limit));
    const page = Math.min(o.int("page", 2, 1, 1_000_000), lastPage);
    const start = (page - 1) * limit;
    const count = Math.max(0, Math.min(limit, total - start));
    const cur = (n: number) => Buffer_b64url(JSON.stringify({ id: n }));
    const mk = (params: Record<string, string | number>): string => {
      const v = new URL(u.toString());
      for (const [k, val] of Object.entries(params)) v.searchParams.set(k, String(val));
      return v.toString();
    };
    const base = (p: number) =>
      style === "offset"
        ? mk({ limit, offset: (p - 1) * limit })
        : style === "page"
          ? mk({ page: p, per_page: limit })
          : style === "cursor"
            ? mk(p === 1 ? { limit } : { limit, cursor: cur((p - 1) * limit) })
            : mk(p === 1 ? { limit } : { limit, after_id: (p - 1) * limit });
    const links: string[] = [];
    const add = (rel: string, p: number) => links.push(`<${base(p)}>; rel="${rel}"`);
    add("first", 1);
    if (page > 1) add("prev", page - 1);
    if (page < lastPage) add("next", page + 1);
    if (style === "offset" || style === "page") add("last", lastPage);
    const items = Array.from({ length: count }, (_, i) => ({ id: start + i + 1 }));
    const meta: Record<string, unknown> =
      style === "offset"
        ? { total, limit, offset: start }
        : style === "page"
          ? { total, page, per_page: limit, total_pages: lastPage }
          : style === "cursor"
            ? { limit, has_more: page < lastPage, next_cursor: page < lastPage ? cur(page * limit) : null }
            : { limit, has_more: page < lastPage, last_id: items.length ? items[items.length - 1].id : null };
    const hdr = [`Link: ${links.join(", ")}`, style === "offset" || style === "page" ? `X-Total-Count: ${total}` : ""]
      .filter(Boolean)
      .join("\n");
    const pros: Record<string, string> = {
      offset: "Simple, random access; slow for large offsets and unstable if rows are inserted while paging.",
      page: "Friendly for page-number UIs; same costs as offset.",
      cursor: "Stable and fast on large or changing data; no random access; the cursor must be opaque.",
      keyset: "Fastest (index seek on the sort key); requires a unique, ordered key and forward navigation.",
    };
    return out(
      `# Request\nGET ${base(page)}\n\n# Response headers\n${hdr}\n\n# Response body\n${JSON.stringify({ data: items, pagination: meta }, null, 2)}\n\n# Notes\n${style}: ${pros[style]}\nLink relations follow RFC 8288; clients should follow the links instead of building URLs.\n`,
      "pagination.txt",
      "text/plain",
      { style, page, lastPage },
    );
  }),
});
function Buffer_b64url(s: string): string {
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const filtering = defineTool({
  nameKh: "ឧបករណ៍បង្កើតការត្រង REST API",
  desc: [
    "Designs filter query parameters for your fields in four conventions (simple, bracket operators, RSQL, JSON:API) with typed examples and a safe SQL WHERE mapping that uses a whitelist and bind parameters.",
    "រចនា query parameter ត្រងសម្រាប់វាលរបស់អ្នកក្នុងអនុសញ្ញាបួន (សាមញ្ញ, bracket operators, RSQL, JSON:API) ជាមួយឧទាហរណ៍តាមប្រភេទ និងការ map SQL WHERE សុវត្ថិភាពដោយ whitelist និង bind parameter។",
  ],
  use: [
    "Use it to define a consistent filtering syntax and to see how it maps to a parameterised query.",
    "ប្រើវាដើម្បីកំណត់វាក្យសម្ព័ន្ធត្រងស្របគ្នា និងមើលរបៀប map ទៅ query ដែលមាន parameter។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", "status:enum(active|blocked), age:integer, name:string, createdAt:datetime", FIELDS_DESC),
    RESOURCE,
    selectOpt("style", ["simple", "brackets", "rsql", "json-api"], "simple", ["Filter syntax.", "វាក្យសម្ព័ន្ធត្រង។"]),
  ],
  samples: [
    { input: "status:enum(active|blocked), age:integer, name:string, createdAt:datetime" },
    { input: "price:number, inStock:boolean, category:string", options: { resource: "products", style: "rsql" } },
  ],
  limits: [
    "Examples and mapping only; the server still has to validate every filter.",
    "ឧទាហរណ៍ និងការ map តែប៉ុណ្ណោះ ម៉ាស៊ីនមេត្រូវផ្ទៀងផ្ទាត់ filter ទាំងអស់។",
  ],
  related: ["rest-api-sorting-generator", "rest-api-pagination-generator", "rest-api-search-endpoint-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const fields = parseFields(text);
    const col = collectionName(o.str("resource", "users")!);
    const style = o.choice("style", ["simple", "brackets", "rsql", "json-api"], "simple");
    const rows: string[] = [];
    const sql: string[] = [];
    fields.forEach((f, i) => {
      const ex = String((exampleObject([f], 1, i)[f.name] as unknown) ?? "x");
      const ordered = ["integer", "number", "date", "datetime"].includes(f.type);
      const col_ = kebab(f.name).replace(/-/g, "_");
      const v = encodeURIComponent(ex);
      if (style === "simple") rows.push(`GET /${col}?${f.name}=${v}${ordered ? `\nGET /${col}?${f.name}_gte=${v}&${f.name}_lt=${v}` : ""}`);
      if (style === "brackets")
        rows.push(
          `GET /${col}?filter[${f.name}]=${v}${ordered ? `\nGET /${col}?filter[${f.name}][gte]=${v}` : f.type === "string" ? `\nGET /${col}?filter[${f.name}][contains]=${v}` : ""}`,
        );
      if (style === "rsql")
        rows.push(
          `GET /${col}?filter=${encodeURIComponent(`${f.name}==${f.type === "string" ? `"${ex}"` : ex}`)}${ordered ? `\nGET /${col}?filter=${encodeURIComponent(`${f.name}=ge=${ex}`)}` : ""}`,
        );
      if (style === "json-api")
        rows.push(`GET /${col}?filter[${f.name}]=${v}${f.type === "enum" ? `,${encodeURIComponent((f.enumValues ?? [])[1] ?? ex)}` : ""}`);
      sql.push(`${f.name}  ->  "${col_}" = $${i + 1}${ordered ? `   (and "${col_}" >= $n, "${col_}" < $n)` : ""}`);
    });
    return out(
      `# ${style} filtering for /${col}\n${rows.join("\n")}\n\n# Whitelist mapping (never interpolate names or values into SQL)\n${sql.join("\n")}\n\nRules: reject unknown filter fields with 400, convert values by the field type, combine different fields with AND, repeated/comma values for the same field with OR (IN), cap the number of filters.\n`,
      "filtering.txt",
      "text/plain",
      { fields: fields.length },
    );
  }),
});

const sorting = defineTool({
  nameKh: "ឧបករណ៍បង្កើតការតម្រៀប REST API",
  desc: [
    "Designs the sort parameter for a collection in the common conventions (sort=-field, sort=field:desc, field,dir pairs, OData orderby) with a whitelist-based ORDER BY mapping and a stable tie-breaker.",
    "រចនា sort parameter សម្រាប់បណ្តុំក្នុងអនុសញ្ញាទូទៅ (sort=-field, sort=field:desc, គូ field,dir, OData orderby) ជាមួយការ map ORDER BY តាម whitelist និង tie-breaker ស្ថិរភាព។",
  ],
  use: [
    "Use it to specify sorting for a list endpoint and to implement it without SQL injection.",
    "ប្រើវាដើម្បីបញ្ជាក់ការតម្រៀបសម្រាប់ list endpoint និងអនុវត្តដោយគ្មាន SQL injection។",
  ],
  kind: "generator",
  options: [
    areaOpt("input", "createdAt, name, price", [
      "Sortable fields, separated by commas or new lines.",
      "វាលដែលអាចតម្រៀបបាន ញែកដោយក្បៀស ឬបន្ទាត់ថ្មី។",
    ]),
    RESOURCE,
    selectOpt("style", ["minus-prefix", "colon", "odata", "pairs"], "minus-prefix", [
      "Sort syntax: `-field`, `field:desc`, OData `$orderby`, or `sort`+`order` pairs.",
      "វាក្យសម្ព័ន្ធតម្រៀប៖ `-field`, `field:desc`, OData `$orderby` ឬគូ `sort`+`order`។",
    ]),
    textOpt("default", "-createdAt", [
      "Default sort when the client sends none (minus prefix = descending).",
      "ការតម្រៀបលំនាំដើមពេល client មិនផ្ញើ (សញ្ញាដក = ចុះក្រោម)។",
    ]),
  ],
  samples: [
    { input: "createdAt, name, price" },
    { input: "title\nrating\npublishedAt", options: { resource: "books", style: "odata", default: "publishedAt" } },
  ],
  related: ["rest-api-filtering-generator", "rest-api-pagination-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const fields = text
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!fields.length) fail("MISSING_INPUT", ["Enter at least one sortable field.", "សូមបញ្ចូលវាលដែលអាចតម្រៀបបានយ៉ាងហោចណាស់មួយ។"]);
    for (const f of fields)
      if (!/^[A-Za-z_][\w]{0,63}$/.test(f))
        fail("INVALID_FIELD", ['Field "{f}" is not a valid name.', 'វាល "{f}" មិនមែនជាឈ្មោះត្រឹមត្រូវទេ។'], { f: f.slice(0, 40) });
    const col = collectionName(o.str("resource", "items")!);
    const style = o.choice("style", ["minus-prefix", "colon", "odata", "pairs"], "minus-prefix");
    const a = fields[0];
    const b = fields[1] ?? fields[0];
    const ex: Record<string, [string, string]> = {
      "minus-prefix": [`/${col}?sort=${a}`, `/${col}?sort=-${a},${b}`],
      colon: [`/${col}?sort=${a}:asc`, `/${col}?sort=${a}:desc,${b}:asc`],
      odata: [`/${col}?$orderby=${a}`, `/${col}?$orderby=${a}%20desc,${b}%20asc`],
      pairs: [`/${col}?sort=${a}&order=asc`, `/${col}?sort=${a}&order=desc`],
    };
    const def = (o.str("default", "") ?? "").trim();
    const defDir = def.startsWith("-") ? "DESC" : "ASC";
    const defField = def.replace(/^-/, "");
    if (def && !fields.includes(defField))
      fail("INVALID_FIELD", ['The default sort field "{f}" is not in the list.', 'វាលតម្រៀបលំនាំដើម "{f}" មិនមានក្នុងបញ្ជីទេ។'], {
        f: defField.slice(0, 40),
      });
    const map = fields.map((f) => `  "${f}": "${snakeCol(f)}"`).join(",\n");
    return out(
      `# ${style} sorting for /${col}\nAscending : ${ex[style][0]}\nMultiple  : ${ex[style][1]}\nDefault   : ${def || "(none)"}${def ? ` (${defField} ${defDir})` : ""}\n\n# Allowed fields (whitelist; reject anything else with 400)\n{\n${map}\n}\n\n# Safe ORDER BY\nORDER BY ${(def ? [`${snakeCol(defField)} ${defDir}`] : []).concat(["id ASC"]).join(", ")}\n\nRules: map client names to column names through the whitelist (never paste the parameter into SQL), always add a unique tie-breaker (id) so paging is stable, document the default order, cap the number of sort keys.\n`,
      "sorting.txt",
      "text/plain",
      { fields: fields.length },
    );
  }),
});
const snakeCol = (s: string): string => words(s).join("_");

export const REST_TOOLS: ApiToolMap = {
  "rest-api-endpoint-generator": endpoint,
  "rest-api-crud-endpoint-generator": crud,
  "rest-api-resource-designer": resourceDesigner,
  "rest-api-route-builder": routeBuilder,
  "rest-api-naming-validator": namingValidator,
  "rest-api-versioning-generator": versioning,
  "rest-api-request-body-generator": requestBody,
  "rest-api-response-body-generator": responseBody,
  "rest-api-error-response-generator": errorResponse,
  "rest-api-pagination-generator": pagination,
  "rest-api-filtering-generator": filtering,
  "rest-api-sorting-generator": sorting,
  ...REST_TOOLS_2,
};
