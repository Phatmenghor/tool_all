/* API Tools, schema group part 1: JSON Schema editor, viewer, generator, validator, formatter, comparison, reference resolver,
 * request / response validators and the contract comparison tools. Engines: core/an-schema.ts (Ajv from the JSON tools). */
import { stringify as yamlStringify } from "yaml";
import { Opts } from "../../shared/opts";
import { LIMITS, defineTool, fail, fromBoth, fromText, out, type ApiToolMap } from "../core/spec";
import {
  ar,
  bo,
  box,
  hasOwn,
  isObj,
  longText,
  nu,
  parseDoc,
  parseStrictJson,
  pretty,
  se,
  setOwn,
  table,
  tx,
  type Obj,
} from "../core/an-kit";
import {
  DRAFTS,
  SCHEMA_URI,
  compileSchema,
  contractChanges,
  derefSchema,
  detectDraft,
  inferSchema,
  isOpenApi,
  METHOD_KEYS,
  pickStatus,
  readOperation,
  schemaChanges,
  schemaInDoc,
  validateData,
  type Change,
  type Draft,
  type Problem,
} from "../core/an-schema";
import { diffValues, showDiffValue } from "../core/an-data";

const str = (o: Opts, name: string, def = ""): string => longText(o.str(name, def, false, null, LIMITS.inputChars), name);
const draftOf = (o: Opts, schema: unknown): { draft: Draft; note?: string } => detectDraft(schema, o.choice("draft", DRAFTS, "auto"));

const DRAFT_OPT = se(
  "draft",
  DRAFTS,
  "auto",
  "JSON Schema draft: auto reads $schema (default 2020-12), or force draft-07, 2019-09 or 2020-12.",
  "កំណែ JSON Schema៖ auto អាន $schema (លំនាំដើម 2020-12) ឬបង្ខំ draft-07, 2019-09, 2020-12។",
);
const INDENT_OPT = nu(
  "indent",
  2,
  0,
  8,
  "Spaces per indentation level in the JSON output (0 = minified).",
  "ចំនួនចន្លោះក្នុងមួយកម្រិតនៃលទ្ធផល JSON (0 = បង្រួម)។",
);
const DIRECTION = se(
  "direction",
  ["both", "request", "response"],
  "both",
  "Who produces the data: request (client sends), response (server sends) or both (strictest).",
  "អ្នកបង្កើតទិន្នន័យ៖ request (client ផ្ញើ) response (server ផ្ញើ) ឬ both (តឹងរឹងបំផុត)។",
);

const problemRows = (ps: Problem[]): string =>
  ps.length
    ? table(
        ["Pointer", "Keyword", "Problem", "Schema path"],
        ps.map((p) => [
          p.pointer,
          p.keyword,
          p.message + (Object.keys(p.params).length ? ` ${JSON.stringify(p.params).slice(0, 120)}` : ""),
          p.schemaPath,
        ]),
      )
    : "";

// ------------------------------------------------------------------------------------------------- formatting

const KEY_ORDER = [
  "$schema",
  "$id",
  "$anchor",
  "$dynamicAnchor",
  "$ref",
  "$comment",
  "title",
  "description",
  "type",
  "format",
  "enum",
  "const",
  "default",
  "examples",
  "deprecated",
  "readOnly",
  "writeOnly",
  "properties",
  "patternProperties",
  "required",
  "additionalProperties",
  "unevaluatedProperties",
  "propertyNames",
  "minProperties",
  "maxProperties",
  "prefixItems",
  "items",
  "contains",
  "minItems",
  "maxItems",
  "uniqueItems",
  "minLength",
  "maxLength",
  "pattern",
  "minimum",
  "exclusiveMinimum",
  "maximum",
  "exclusiveMaximum",
  "multipleOf",
  "allOf",
  "anyOf",
  "oneOf",
  "not",
  "if",
  "then",
  "else",
  "dependentRequired",
  "dependentSchemas",
  "$defs",
  "definitions",
];
const MAP_KEYS = new Set(["properties", "patternProperties", "$defs", "definitions", "dependentSchemas"]);
const SUB_KEYS = new Set([
  "items",
  "additionalProperties",
  "unevaluatedProperties",
  "propertyNames",
  "contains",
  "not",
  "if",
  "then",
  "else",
]);
const LIST_KEYS = new Set(["allOf", "anyOf", "oneOf", "prefixItems"]);

function orderSchema(node: unknown, mode: string, depth = 0): unknown {
  if (!isObj(node) || depth > 100) return node;
  const keys = Object.keys(node);
  const rank = (k: string): number => {
    const i = KEY_ORDER.indexOf(k);
    return i < 0 ? 1000 : i;
  };
  const sorted =
    mode === "keep" ? keys : mode === "alphabetical" ? [...keys].sort() : [...keys].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
  const res: Obj = {};
  for (const k of sorted) {
    const v = node[k];
    if (MAP_KEYS.has(k) && isObj(v)) {
      const m: Obj = {};
      for (const pk of mode === "keep" ? Object.keys(v) : Object.keys(v).sort()) setOwn(m, pk, orderSchema(v[pk], mode, depth + 1));
      setOwn(res, k, m);
    } else if (SUB_KEYS.has(k)) setOwn(res, k, orderSchema(v, mode, depth + 1));
    else if (LIST_KEYS.has(k) && Array.isArray(v))
      setOwn(
        res,
        k,
        v.map((x) => orderSchema(x, mode, depth + 1)),
      );
    else setOwn(res, k, v);
  }
  return res;
}

const emit = (v: unknown, o: Opts, format = "json"): string =>
  format === "yaml" ? yamlStringify(v, { lineWidth: 0 }) : pretty(v, o.int("indent", 2, 0, 8)) + "\n";

// ------------------------------------------------------------------------------------------------- viewer rows

interface Row {
  path: string;
  type: string;
  required: boolean;
  details: string;
  description: string;
}
function describe(schema: unknown, path: string, required: boolean, rows: Row[], depth = 0): void {
  if (rows.length > 3000 || depth > 60) return;
  if (!isObj(schema)) {
    rows.push({ path, type: schema === true ? "any" : schema === false ? "never" : "?", required, details: "", description: "" });
    return;
  }
  const t = schema.type;
  const type = Array.isArray(t)
    ? t.join("|")
    : typeof t === "string"
      ? t
      : typeof schema.$ref === "string"
        ? `$ref ${schema.$ref}`
        : schema.oneOf
          ? "oneOf"
          : schema.anyOf
            ? "anyOf"
            : schema.allOf
              ? "allOf"
              : isObj(schema.properties)
                ? "object"
                : "any";
  const d: string[] = [];
  for (const k of [
    "format",
    "enum",
    "const",
    "default",
    "minimum",
    "maximum",
    "exclusiveMinimum",
    "exclusiveMaximum",
    "minLength",
    "maxLength",
    "pattern",
    "minItems",
    "maxItems",
    "uniqueItems",
    "multipleOf",
  ])
    if (schema[k] !== undefined) d.push(`${k}=${JSON.stringify(schema[k])}`);
  if (schema.nullable === true) d.push("nullable");
  if (schema.deprecated === true) d.push("deprecated");
  rows.push({
    path,
    type,
    required,
    details: d.join(", "),
    description: typeof schema.description === "string" ? schema.description : typeof schema.title === "string" ? schema.title : "",
  });
  const req = new Set(Array.isArray(schema.required) ? (schema.required as string[]) : []);
  if (isObj(schema.properties))
    for (const [k, v] of Object.entries(schema.properties)) describe(v, `${path}.${k}`, req.has(k), rows, depth + 1);
  if (isObj(schema.patternProperties))
    for (const [k, v] of Object.entries(schema.patternProperties)) describe(v, `${path}[/${k}/]`, false, rows, depth + 1);
  if (schema.items !== undefined && !Array.isArray(schema.items)) describe(schema.items, `${path}[]`, false, rows, depth + 1);
  if (Array.isArray(schema.prefixItems)) schema.prefixItems.forEach((v, i) => describe(v, `${path}[${i}]`, false, rows, depth + 1));
  for (const k of ["allOf", "anyOf", "oneOf"])
    if (Array.isArray(schema[k])) (schema[k] as unknown[]).forEach((v, i) => describe(v, `${path}<${k}:${i}>`, false, rows, depth + 1));
}

// ------------------------------------------------------------------------------------------------- editor ops

function pointerParts(p: string): string[] {
  const s = p.trim().replace(/^#/, "");
  if (s === "" || s === "/") return [];
  if (!s.startsWith("/"))
    fail("INVALID_POINTER", ["A JSON pointer starts with /, got {p}.", "JSON pointer ចាប់ផ្ដើមដោយ / ប៉ុន្តែបានទទួល {p}។"], { p: s.slice(0, 40) });
  return s
    .slice(1)
    .split("/")
    .map((x) => x.replace(/~1/g, "/").replace(/~0/g, "~"));
}
function nodeAt(root: unknown, parts: string[], create = false): unknown {
  let cur = root;
  for (const k of parts) {
    if (Array.isArray(cur)) cur = cur[Number(k)];
    else if (isObj(cur)) {
      if (!hasOwn(cur, k)) {
        if (!create) return undefined;
        setOwn(cur, k, {});
      }
      cur = cur[k];
    } else return undefined;
  }
  return cur;
}
const jsonArg = (s: string): unknown => {
  try {
    return JSON.parse(s);
  } catch {
    return fail("INVALID_JSON", ["The value {v} is not valid JSON.", "តម្លៃ {v} មិនមែនជា JSON ត្រឹមត្រូវទេ។"], { v: s.slice(0, 40) });
  }
};

function applyOps(schema: unknown, ops: string): { schema: unknown; log: string[] } {
  const root = structuredClone(schema);
  const log: string[] = [];
  let n = 0;
  for (const raw of ops.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (++n > 500) fail("TOO_MANY_OPS", ["At most 500 operations per run.", "អតិបរមា 500 ប្រតិបត្តិការក្នុងមួយដំណើរការ។"]);
    const m = /^(\S+)\s*(.*)$/.exec(line)!;
    const [cmd, rest] = [m[1].toLowerCase(), m[2]];
    const bad = (hint: string): never =>
      fail("INVALID_OPERATION", ["Cannot apply `{l}`: {h}.", "មិនអាចអនុវត្ត `{l}`៖ {h}។"], { l: line.slice(0, 70), h: hint });
    if (cmd === "set") {
      const mm = /^(\S+)\s+([\s\S]+)$/.exec(rest);
      if (!mm) return bad("usage: set /pointer <json>");
      const parts = pointerParts(mm[1]);
      if (!parts.length) bad("cannot replace the root; edit the input instead");
      const parent = nodeAt(root, parts.slice(0, -1), true);
      const key = parts[parts.length - 1];
      if (Array.isArray(parent)) parent[Number(key)] = jsonArg(mm[2]);
      else if (isObj(parent)) setOwn(parent, key, jsonArg(mm[2]));
      else bad("parent is not an object");
    } else if (cmd === "remove") {
      const parts = pointerParts(rest);
      const parent = nodeAt(root, parts.slice(0, -1));
      const key = parts[parts.length - 1];
      if (!parts.length) bad("cannot remove the root");
      if (Array.isArray(parent)) parent.splice(Number(key), 1);
      else if (isObj(parent) && hasOwn(parent, key)) delete parent[key];
      else bad("path not found");
    } else if (cmd === "property") {
      const mm = /^(\S+)\s+(\S+)\s+([\s\S]+)$/.exec(rest);
      if (!mm) return bad("usage: property /pointer name <json schema>");
      const target = nodeAt(root, pointerParts(mm[1]));
      if (!isObj(target)) return bad("target schema not found");
      if (!isObj(target.properties)) setOwn(target, "properties", {});
      setOwn(target.properties as Obj, mm[2], jsonArg(mm[3]));
    } else if (cmd === "required" || cmd === "optional") {
      const mm = /^(\S+)\s+(\S+)$/.exec(rest);
      if (!mm) return bad(`usage: ${cmd} /pointer name`);
      const target = nodeAt(root, pointerParts(mm[1]));
      if (!isObj(target)) return bad("target schema not found");
      const list = new Set(Array.isArray(target.required) ? (target.required as string[]) : []);
      if (cmd === "required") list.add(mm[2]);
      else list.delete(mm[2]);
      if (list.size) setOwn(target, "required", [...list]);
      else delete target.required;
    } else if (cmd === "rename") {
      const mm = /^(\S+)\s+(\S+)\s+(\S+)$/.exec(rest);
      if (!mm) return bad("usage: rename /pointer oldName newName");
      const target = nodeAt(root, pointerParts(mm[1]));
      if (!isObj(target) || !isObj(target.properties) || !hasOwn(target.properties, mm[2])) return bad("property not found");
      const props = target.properties;
      const next: Obj = {};
      for (const k of Object.keys(props)) setOwn(next, k === mm[2] ? mm[3] : k, props[k]);
      setOwn(target, "properties", next);
      if (Array.isArray(target.required))
        setOwn(
          target,
          "required",
          (target.required as string[]).map((r) => (r === mm[2] ? mm[3] : r)),
        );
    } else bad("unknown operation; use set, remove, property, required, optional or rename");
    log.push(line);
  }
  return { schema: root, log };
}

// ------------------------------------------------------------------------------------------------- OpenAPI target selection

function matchPath(doc: Obj, wanted: string): string | null {
  const paths = Object.keys(doc.paths as Obj);
  if (paths.includes(wanted)) return wanted;
  for (const p of paths) {
    const re = new RegExp(
      "^" +
        p
          .split(/\{[^}]+\}/)
          .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
          .join("[^/]+") +
        "$",
    );
    if (re.test(wanted.split("?")[0])) return p;
  }
  return null;
}

interface Target {
  schema: unknown;
  draft: Draft;
  label: string;
  notes: string[];
}

function targetSchema(o: Opts, side: "request" | "response"): Target {
  const doc = parseDoc(str(o, "schema"), "schema");
  const notes: string[] = [];
  if (!isOpenApi(doc)) {
    const d = draftOf(o, doc);
    if (d.note) notes.push(d.note);
    return { schema: doc, draft: d.draft, label: "JSON Schema", notes };
  }
  const wantedPath = (o.str("path", "", false, null, 2000) ?? "").trim();
  const method = o
    .choice(
      "method",
      METHOD_KEYS.map((m) => m.toUpperCase()),
      "POST",
    )
    .toLowerCase();
  if (!wantedPath)
    fail("MISSING_OPTION", [
      "The schema is an OpenAPI document: set the path option (for example /users/{id}).",
      "schema ជាឯកសារ OpenAPI៖ សូមកំណត់ជម្រើស path (ឧទាហរណ៍ /users/{id})។",
    ]);
  const path = matchPath(doc, wantedPath);
  const op = path ? readOperation(doc, path, method) : null;
  if (!path || !op)
    fail("OPERATION_NOT_FOUND", ["No operation {m} {p} in the OpenAPI document.", "រកមិនឃើញប្រតិបត្តិការ {m} {p} ក្នុងឯកសារ OpenAPI ទេ។"], {
      m: method.toUpperCase(),
      p: wantedPath.slice(0, 80),
    });
  const mt = (o.str("contentType", "application/json", false, null, 100) ?? "application/json").toLowerCase().split(";")[0].trim();
  let media: Record<string, unknown>;
  let label = `${method.toUpperCase()} ${path}`;
  if (side === "request") {
    media = op!.requestSchemas;
    label += " request body";
    if (!Object.keys(media).length)
      fail("NO_BODY_SCHEMA", ["The operation {l} defines no request body schema.", "ប្រតិបត្តិការ {l} មិនបានកំណត់ schema នៃ request body ទេ។"], {
        l: label,
      });
  } else {
    const status = (o.str("status", "200", false, null, 5) ?? "200").trim();
    const hit = pickStatus(op!.responses, status);
    if (!hit)
      fail(
        "STATUS_NOT_DEFINED",
        ["The operation {l} does not document status {s} (documented: {d}).", "ប្រតិបត្តិការ {l} មិនបានកំណត់ឯកសារ status {s} ទេ (មាន៖ {d})។"],
        { l: label, s: status, d: Object.keys(op!.responses).join(", ") || "none" },
      );
    media = hit!.media;
    label += ` response ${hit!.key}`;
    if (!Object.keys(media).length)
      fail(
        "NO_BODY_SCHEMA",
        ["{l} defines no body schema (an empty response is valid only with an empty body).", "{l} មិនបានកំណត់ schema នៃខ្លឹមសារទេ។"],
        { l: label },
      );
  }
  const node = hasOwn(media, mt) ? media[mt] : Object.values(media)[0];
  if (!hasOwn(media, mt)) notes.push(`Media type ${mt} is not defined for ${label}; using ${Object.keys(media)[0]}.`);
  const built = schemaInDoc(doc, node);
  return { schema: built.schema, draft: built.draft, label: `${label} (${built.draft})`, notes };
}

function validateReport(title: string, payload: unknown, t: Target, extras: unknown[] = []): { text: string; problems: Problem[] } {
  const problems = validateData(t.schema, payload, t.draft, extras);
  const head = [`${title}`, `Target: ${t.label}`, `Result: ${problems.length ? `INVALID, ${problems.length} problem(s)` : "VALID"}`];
  for (const n of t.notes) head.push(`Note: ${n}`);
  return { text: head.join("\n") + (problems.length ? "\n\n" + problemRows(problems) : "") + "\n", problems };
}

const OPENAPI_OPTS = [
  tx(
    "path",
    "",
    "For an OpenAPI schema: the operation path, a template (/users/{id}) or a concrete path (/users/42).",
    "សម្រាប់ OpenAPI៖ path នៃប្រតិបត្តិការ ជាគំរូ (/users/{id}) ឬ path ពិត (/users/42)។",
  ),
  se(
    "method",
    METHOD_KEYS.map((m) => m.toUpperCase()),
    "POST",
    "HTTP method of the operation (OpenAPI schemas only).",
    "វិធីសាស្ត្រ HTTP នៃប្រតិបត្តិការ (សម្រាប់ OpenAPI តែប៉ុណ្ណោះ)។",
  ),
  tx("contentType", "application/json", "Media type of the body to validate against.", "ប្រភេទ media នៃខ្លឹមសារដែលត្រូវផ្ទៀងផ្ទាត់។"),
];

// ------------------------------------------------------------------------------------------------- the tools

const PERSON_SCHEMA = `{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "id": { "type": "integer", "minimum": 1 },
    "name": { "type": "string", "minLength": 1 },
    "email": { "type": "string", "format": "email" },
    "role": { "enum": ["admin", "user"] }
  },
  "required": ["id", "name"]
}`;

const PETS_OAS = `openapi: 3.0.3
info: { title: Pets, version: 1.0.0 }
paths:
  /pets:
    post:
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/NewPet' }
      responses:
        '201':
          description: created
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Pet' }
components:
  schemas:
    NewPet:
      type: object
      required: [name]
      properties:
        name: { type: string, minLength: 1 }
        tag: { type: string, nullable: true }
    Pet:
      allOf:
        - $ref: '#/components/schemas/NewPet'
        - type: object
          required: [id]
          properties:
            id: { type: integer, format: int64 }`;

export const SCHEMA_JSON_TOOLS: ApiToolMap = {
  "json-schema-editor": defineTool({
    nameKh: "កម្មវិធីកែសម្រួល JSON Schema",
    desc: [
      "Applies a list of structured edits (add or rename a property, mark it required, set or remove any keyword) to a JSON Schema and re-validates the result against its draft.",
      "អនុវត្តបញ្ជីការកែប្រែមានរចនាសម្ព័ន្ធ (បន្ថែម ឬប្តូរឈ្មោះ property កំណត់ជា required កំណត់ ឬលុប keyword) លើ JSON Schema ហើយផ្ទៀងផ្ទាត់លទ្ធផលម្ដងទៀតតាម draft។",
    ],
    use: [
      "Change a schema without hand-editing JSON pointers and brackets, and be sure the edited schema still compiles.",
      "ផ្លាស់ប្តូរ schema ដោយមិនបាច់កែ JSON pointer ដោយដៃ ហើយធានាថា schema ដែលបានកែនៅតែ compile បាន។",
    ],
    kind: "builder",
    options: [
      box("The JSON Schema to edit (JSON or YAML).", "JSON Schema ដែលត្រូវកែ (JSON ឬ YAML)។"),
      ar(
        "operations",
        "",
        "One operation per line: set /ptr <json>, remove /ptr, property /ptr name <schema>, required /ptr name, optional /ptr name, rename /ptr old new.",
        "មួយប្រតិបត្តិការក្នុងមួយបន្ទាត់៖ set /ptr <json>, remove /ptr, property /ptr name <schema>, required /ptr name, optional /ptr name, rename /ptr old new។",
      ),
      DRAFT_OPT,
      se("format", ["json", "yaml"], "json", "Output format.", "ទម្រង់លទ្ធផល។"),
      se(
        "keyOrder",
        ["canonical", "alphabetical", "keep"],
        "canonical",
        "Keyword order in the output: canonical (readable), alphabetical or keep the input order.",
        "លំដាប់ keyword ក្នុងលទ្ធផល៖ canonical (ងាយអាន) alphabetical ឬរក្សាលំដាប់ដើម។",
      ),
      INDENT_OPT,
    ],
    samples: [
      {
        input: PERSON_SCHEMA,
        options: { operations: 'property / phone {"type":"string","pattern":"^\\\\+[0-9]{8,15}$"}\nrequired / email' },
      },
      {
        input: PERSON_SCHEMA,
        options: {
          draft: "2019-09",
          format: "yaml",
          operations:
            'rename / name fullName\nset /properties/role/enum ["admin","user","guest"]\nremove /properties/id/minimum\nrequired / role',
        },
      },
    ],
    limits: [
      "Edits are structural (JSON pointers); there is no visual tree editor. The edited schema is compiled with Ajv; references to remote documents are never fetched.",
      "ការកែប្រែជារចនាសម្ព័ន្ធ (JSON pointer) មិនមាន tree editor ទេ។ schema ត្រូវបាន compile ដោយ Ajv ហើយមិនទាញ reference ពីចម្ងាយទេ។",
    ],
    related: ["json-schema-formatter", "json-schema-validator", "json-schema-viewer"],
    ui: { inputLanguage: "json", outputLanguage: "json" },
    run: fromText((text, o) => {
      const doc = parseDoc(text, "schema");
      const { schema, log } = applyOps(doc, str(o, "operations"));
      const { draft, note } = draftOf(o, doc);
      compileSchema(schema, draft);
      const ordered = orderSchema(schema, o.choice("keyOrder", ["canonical", "alphabetical", "keep"] as const, "canonical"));
      const format = o.choice("format", ["json", "yaml"] as const, "json");
      return out(
        emit(ordered, o, format),
        format === "yaml" ? "schema.yaml" : "schema.json",
        format === "yaml" ? "application/yaml" : "application/json",
        { operations: log.length, draft, ...(note ? { note } : {}) },
      );
    }),
  }),

  "json-schema-viewer": defineTool({
    nameKh: "កម្មវិធីមើល JSON Schema",
    desc: [
      "Flattens a JSON Schema into a readable outline: every field path with its type, whether it is required, constraints (format, enum, ranges, pattern) and description. Local $ref are resolved.",
      "បំប្លែង JSON Schema ទៅជាតារាងងាយអាន៖ path នីមួយៗជាមួយប្រភេទ required ឬអត់ ការកំណត់ (format enum ជួរ pattern) និងការពិពណ៌នា។ $ref ក្នុងមូលដ្ឋានត្រូវបានដោះស្រាយ។",
    ],
    use: [
      "Understand an unfamiliar schema or paste a field overview into documentation.",
      "យល់ schema ដែលមិនធ្លាប់ស្គាល់ ឬបិទភ្ជាប់ទិដ្ឋភាពទូទៅនៃវាលក្នុងឯកសារ។",
    ],
    kind: "analyzer",
    options: [
      box("The JSON Schema (JSON or YAML).", "JSON Schema (JSON ឬ YAML)។"),
      se("view", ["table", "tree"], "table", "Layout: a Markdown table or an indented tree.", "ប្លង់៖ តារាង Markdown ឬមែកធាងចូលបន្ទាត់។"),
      bo("resolveRefs", true, "Inline local $ref before viewing.", "បញ្ចូល $ref ក្នុងមូលដ្ឋានមុនពេលមើល។"),
    ],
    samples: [
      { input: PERSON_SCHEMA },
      {
        input:
          '{"$defs":{"addr":{"type":"object","properties":{"city":{"type":"string"},"zip":{"type":"string","pattern":"^[0-9]{5}$"}},"required":["city"]}},"type":"object","properties":{"home":{"$ref":"#/$defs/addr"},"tags":{"type":"array","items":{"type":"string","maxLength":20},"maxItems":5},"node":{"$ref":"#"}}}',
        options: { view: "tree" },
      },
    ],
    limits: [
      "Describes the structure only; it does not validate data. Recursive references stay as $ref.",
      "ពិពណ៌នាតែរចនាសម្ព័ន្ធ មិនផ្ទៀងផ្ទាត់ទិន្នន័យទេ។ reference ដែលហៅខ្លួនឯងនៅជា $ref។",
    ],
    related: ["json-schema-reference-resolver", "json-schema-validator"],
    ui: { inputLanguage: "json", outputLanguage: "markdown" },
    run: fromText((text, o) => {
      const doc = parseDoc(text, "schema");
      const schema = o.bool("resolveRefs", true) ? derefSchema(doc).schema : doc;
      const rows: Row[] = [];
      describe(schema, "$", false, rows);
      const tree = o.choice("view", ["table", "tree"] as const, "table") === "tree";
      const body = tree
        ? rows
            .map(
              (r) =>
                `${"  ".repeat((r.path.match(/[.[<]/g) ?? []).length)}${r.path.split(/[.]/).pop()} : ${r.type}${r.required ? " (required)" : ""}${r.details ? "  " + r.details : ""}${r.description ? "  // " + r.description : ""}`,
            )
            .join("\n")
        : table(
            ["Path", "Type", "Required", "Constraints", "Description"],
            rows.map((r) => [r.path, r.type, r.required ? "yes" : "", r.details, r.description]),
          );
      return out(body + "\n", "schema-outline.md", "text/markdown", { fields: rows.length });
    }),
  }),

  "json-schema-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត JSON Schema",
    desc: [
      "Infers a JSON Schema from one or many sample documents: merged types, required (present in every sample), detected formats (date-time, uuid, email, uri, ipv4) and optional enums.",
      "ទាញ JSON Schema ពីឯកសារគំរូមួយ ឬច្រើន៖ ប្រភេទបញ្ចូលគ្នា required (មានក្នុងគំរូទាំងអស់) format ដែលរកឃើញ (date-time uuid email uri ipv4) និង enum ជាជម្រើស។",
    ],
    use: [
      "Bootstrap a schema or contract from real API responses; the more varied the samples, the better the required/optional split.",
      "ចាប់ផ្ដើម schema ឬ contract ពី API response ពិត។ គំរូកាន់តែចម្រុះ ការបែងចែក required/optional កាន់តែល្អ។",
    ],
    kind: "generator",
    options: [
      box("A sample JSON document (or several, see samples).", "ឯកសារ JSON គំរូ (ឬច្រើន សូមមើល samples)។"),
      se(
        "samples",
        ["single", "items", "ndjson"],
        "single",
        "single: the input is one sample. items: the input is an array and each element is a sample. ndjson: one JSON sample per line.",
        "single៖ input ជាគំរូមួយ។ items៖ input ជា array ហើយធាតុនីមួយៗជាគំរូ។ ndjson៖ គំរូ JSON មួយក្នុងមួយបន្ទាត់។",
      ),
      DRAFT_OPT,
      se(
        "required",
        ["intersection", "all", "none"],
        "intersection",
        "Required fields: keys present in every sample, every key seen, or none.",
        "វាល required៖ key ដែលមានក្នុងគំរូទាំងអស់ គ្រប់ key ដែលឃើញ ឬគ្មាន។",
      ),
      bo(
        "formats",
        true,
        "Detect string formats (date-time, date, uuid, email, uri, ipv4).",
        "រកឃើញ format របស់ string (date-time date uuid email uri ipv4)។",
      ),
      bo(
        "additionalProperties",
        true,
        "Allow unknown properties (false adds additionalProperties: false).",
        "អនុញ្ញាត property មិនស្គាល់ (false បន្ថែម additionalProperties: false)។",
      ),
      nu(
        "enumMax",
        0,
        0,
        50,
        "Emit an enum for string fields with at most this many distinct repeated values (0 = never).",
        "បង្កើត enum សម្រាប់វាល string ដែលមានតម្លៃខុសគ្នាច្រើនបំផុតតាមចំនួននេះ (0 = មិនធ្វើ)។",
      ),
      se("format", ["json", "yaml"], "json", "Output format.", "ទម្រង់លទ្ធផល។"),
      INDENT_OPT,
    ],
    samples: [
      { input: '{"id":7,"name":"Ada","email":"ada@example.com","created":"2024-05-01T10:00:00Z","tags":["a","b"]}' },
      {
        input:
          '[{"id":1,"status":"open","owner":{"uuid":"2f6c1f0e-8f0a-4a7e-9d51-0c2d1c6e9b11"},"score":1.5},{"id":2,"status":"closed","score":3},{"id":3,"status":"open","owner":null,"score":2}]',
        options: { samples: "items", enumMax: 5, draft: "draft-07", additionalProperties: false },
      },
    ],
    limits: [
      "A schema inferred from samples describes only what the samples show; review required and enum before using it as a contract.",
      "schema ដែលទាញពីគំរូពិពណ៌នាតែអ្វីដែលគំរូបង្ហាញ។ សូមពិនិត្យ required និង enum មុនប្រើជា contract។",
    ],
    related: ["json-schema-validator", "json-schema-formatter"],
    ui: { inputLanguage: "json", outputLanguage: "json" },
    run: fromText((text, o) => {
      const mode = o.choice("samples", ["single", "items", "ndjson"] as const, "single");
      let samples: unknown[];
      if (mode === "ndjson")
        samples = text
          .split(/\r?\n/)
          .filter((l) => l.trim())
          .map((l, i) => parseStrictJson(l, `line ${i + 1}`));
      else {
        const v = parseStrictJson(text);
        samples =
          mode === "items"
            ? Array.isArray(v)
              ? v
              : fail("INVALID_INPUT", ["items mode needs a JSON array.", "របៀប items ត្រូវការ JSON array។"])
            : [v];
      }
      if (!samples.length) fail("MISSING_INPUT", ["No samples found.", "រកមិនឃើញគំរូទេ។"]);
      if (samples.length > 5000) fail("TOO_LARGE", ["At most 5000 samples.", "អតិបរមា 5000 គំរូ។"]);
      const draft = o.choice("draft", DRAFTS, "auto") === "auto" ? "2020-12" : (o.choice("draft", DRAFTS, "2020-12") as Draft);
      const body = inferSchema(samples, {
        draft,
        formats: o.bool("formats", true),
        required: o.choice("required", ["intersection", "all", "none"] as const, "intersection"),
        additionalProperties: o.bool("additionalProperties", true),
        enumMax: o.int("enumMax", 0, 0, 50),
      });
      const schema = orderSchema({ $schema: SCHEMA_URI[draft], ...body }, "canonical");
      compileSchema(schema, draft);
      return out(emit(schema, o, o.choice("format", ["json", "yaml"] as const, "json")), "schema.json", "application/json", {
        samples: samples.length,
        draft,
      });
    }),
  }),

  "json-schema-validator": defineTool({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ JSON Schema",
    desc: [
      "Validates JSON data against a JSON Schema (draft-07, 2019-09 or 2020-12 with the standard formats) and lists every violation with its JSON pointer, keyword and message. With no data it only checks that the schema itself is valid.",
      "ផ្ទៀងផ្ទាត់ទិន្នន័យ JSON តាម JSON Schema (draft-07 2019-09 ឬ 2020-12 ជាមួយ format ស្តង់ដារ) ហើយរាយរាល់ការបំពានជាមួយ JSON pointer keyword និងសារ។ បើគ្មានទិន្នន័យ វាពិនិត្យតែថា schema ខ្លួនវាត្រឹមត្រូវ។",
    ],
    use: [
      "Debug why a document is rejected, or lint a schema before publishing it.",
      "រកមូលហេតុដែលឯកសារត្រូវបានបដិសេធ ឬពិនិត្យ schema មុនបោះពុម្ពផ្សាយ។",
    ],
    kind: "validator",
    options: [
      box("The JSON Schema (JSON or YAML).", "JSON Schema (JSON ឬ YAML)។"),
      ar(
        "payload",
        "",
        "The JSON data to validate. Leave empty to validate the schema only.",
        "ទិន្នន័យ JSON ដែលត្រូវផ្ទៀងផ្ទាត់។ ទុកទទេដើម្បីពិនិត្យតែ schema។",
      ),
      DRAFT_OPT,
      ar(
        "bundle",
        "",
        "Optional JSON array of extra schemas (each with an $id) that $ref may point to. Nothing is fetched from the network.",
        "អារេ JSON ជាជម្រើសនៃ schema បន្ថែម (មាន $id) ដែល $ref អាចចង្អុលទៅ។ គ្មានអ្វីត្រូវបានទាញពីបណ្ដាញទេ។",
      ),
    ],
    samples: [
      { input: PERSON_SCHEMA, options: { payload: '{"id":0,"name":"","email":"not-an-email","role":"guest"}' } },
      {
        input:
          '{"$id":"https://example.com/order.json","type":"object","properties":{"item":{"$ref":"https://example.com/item.json"},"qty":{"type":"integer","minimum":1}},"required":["item","qty"]}',
        options: {
          payload: '{"item":{"sku":"A-1"},"qty":2}',
          bundle: '[{"$id":"https://example.com/item.json","type":"object","properties":{"sku":{"type":"string"}},"required":["sku"]}]',
          draft: "draft-07",
        },
      },
    ],
    limits: [
      "Remote $ref are never fetched (provide them in bundle). Patterns that could backtrack catastrophically are refused. Draft-04 and older are validated as draft-07.",
      "មិនទាញ $ref ពីចម្ងាយទេ (ដាក់ក្នុង bundle)។ pattern ដែលអាច backtrack ខ្លាំងត្រូវបានបដិសេធ។ Draft-04 និងចាស់ជាងត្រូវបានផ្ទៀងផ្ទាត់ជា draft-07។",
    ],
    related: ["api-request-schema-validator", "api-response-schema-validator", "json-schema-generator"],
    ui: { inputLanguage: "json", outputLanguage: "markdown" },
    run: fromText((text, o) => {
      const legacySchema = str(o, "schema").trim();
      const schema = parseDoc(legacySchema || text, "schema");
      const { draft, note } = draftOf(o, schema);
      const bundleText = str(o, "bundle").trim();
      const bundle = bundleText ? (parseStrictJson(bundleText, "bundle") as unknown[]) : [];
      if (!Array.isArray(bundle)) fail("INVALID_INPUT", ["bundle must be a JSON array of schemas.", "bundle ត្រូវតែជាអារេ JSON នៃ schema។"]);
      const payloadText = legacySchema ? text.trim() : str(o, "payload").trim();
      const lines = [`Draft: ${draft}${note ? `\nNote: ${note}` : ""}`];
      let problems: Problem[] = [];
      compileSchema(schema, draft, bundle);
      if (!payloadText) lines.push("Schema is valid (no data given, so nothing was validated against it).");
      else {
        problems = validateData(schema, parseStrictJson(payloadText, "payload"), draft, bundle);
        lines.push(problems.length ? `INVALID: ${problems.length} problem(s)` : "VALID: the data satisfies the schema.");
      }
      return out(lines.join("\n") + (problems.length ? "\n\n" + problemRows(problems) : "") + "\n", "validation.md", "text/markdown", {
        valid: payloadText ? problems.length === 0 : true,
        problems: problems.length,
        draft,
      });
    }),
  }),

  "json-schema-formatter": defineTool({
    nameKh: "កម្មវិធីរៀបចំ JSON Schema",
    desc: [
      "Pretty-prints, minifies or sorts a JSON Schema: keywords in a conventional order ($schema, $id, title, type, properties, required, ...), property names alphabetical or as written, JSON or YAML out.",
      "រៀបចំ បង្រួម ឬតម្រៀប JSON Schema៖ keyword តាមលំដាប់ទម្លាប់ ($schema $id title type properties required ...) ឈ្មោះ property តាមអក្ខរក្រម ឬដូចដែលបានសរសេរ លទ្ធផល JSON ឬ YAML។",
    ],
    use: [
      "Produce stable, diff-friendly schema files for version control.",
      "បង្កើតឯកសារ schema ដែលស្ថិរភាព និងងាយប្រៀបធៀបសម្រាប់ version control។",
    ],
    kind: "formatter",
    options: [
      box("The JSON Schema (JSON or YAML).", "JSON Schema (JSON ឬ YAML)។"),
      se(
        "keyOrder",
        ["canonical", "alphabetical", "keep"],
        "canonical",
        "Keyword order: canonical (readable), alphabetical or keep.",
        "លំដាប់ keyword៖ canonical (ងាយអាន) alphabetical ឬរក្សាដើម។",
      ),
      se("format", ["json", "yaml"], "json", "Output format.", "ទម្រង់លទ្ធផល។"),
      INDENT_OPT,
      bo("validate", true, "Also check that the schema compiles.", "ពិនិត្យថា schema compile បានផងដែរ។"),
    ],
    samples: [
      {
        input:
          '{"required":["id"],"properties":{"name":{"type":"string"},"id":{"type":"integer"}},"type":"object","title":"Item","$schema":"https://json-schema.org/draft/2020-12/schema"}',
      },
      {
        input:
          "type: object\nproperties:\n  z: { type: string }\n  a: { type: array, items: { type: integer, minimum: 0 } }\nrequired: [a]\n",
        options: { keyOrder: "alphabetical", format: "yaml", indent: 0 },
      },
    ],
    related: ["json-schema-editor", "json-schema-comparison"],
    ui: { inputLanguage: "json", outputLanguage: "json" },
    run: fromText((text, o) => {
      const doc = parseDoc(text, "schema");
      if (o.bool("validate", true)) compileSchema(doc, draftOf(o, doc).draft);
      const ordered = orderSchema(doc, o.choice("keyOrder", ["canonical", "alphabetical", "keep"] as const, "canonical"));
      const format = o.choice("format", ["json", "yaml"] as const, "json");
      return out(
        emit(ordered, o, format),
        format === "yaml" ? "schema.yaml" : "schema.json",
        format === "yaml" ? "application/yaml" : "application/json",
        { bytes: text.length },
      );
    }),
  }),

  "json-schema-comparison": defineTool({
    nameKh: "ការប្រៀបធៀប JSON Schema",
    desc: [
      "Compares two JSON Schemas twice: a compatibility analysis (what would break producers or consumers) and a raw structural diff of every keyword by JSON pointer.",
      "ប្រៀបធៀប JSON Schema ពីរដង៖ ការវិភាគភាពឆបគ្នា (អ្វីនឹងបំបែកអ្នកផលិត ឬអ្នកប្រើ) និងភាពខុសគ្នារចនាសម្ព័ន្ធឆៅនៃគ្រប់ keyword តាម JSON pointer។",
    ],
    use: [
      "Review a schema change in a pull request, with local references resolved first.",
      "ពិនិត្យការផ្លាស់ប្តូរ schema ក្នុង pull request ដោយដោះស្រាយ reference ក្នុងមូលដ្ឋានជាមុន។",
    ],
    kind: "comparison",
    options: [
      box("The original (old) schema.", "schema ដើម (ចាស់)។"),
      ar("other", "", "The changed (new) schema.", "schema ដែលបានផ្លាស់ប្តូរ (ថ្មី)។"),
      DIRECTION,
    ],
    samples: [
      {
        input: PERSON_SCHEMA,
        options: {
          other: PERSON_SCHEMA.replace('"required": ["id", "name"]', '"required": ["id", "name", "email"]').replace(
            '"minimum": 1',
            '"minimum": 10',
          ),
        },
      },
      {
        input: '{"type":"object","properties":{"status":{"enum":["a","b","c"]},"n":{"type":"integer"}}}',
        options: {
          direction: "response",
          other: '{"type":"object","properties":{"status":{"enum":["a","b","c","d"]},"n":{"type":"number"},"extra":{"type":"string"}}}',
        },
      },
    ],
    related: ["api-contract-comparison", "api-contract-breaking-change-detector"],
    ui: { inputLanguage: "json", outputLanguage: "markdown" },
    run: fromBoth((text, o) => {
      const a = derefSchema(parseDoc(text, "old schema")).schema;
      const b = derefSchema(
        parseDoc(
          str(o, "other") || fail("MISSING_OPTION", ["Provide the new schema in the other option.", "សូមផ្តល់ schema ថ្មីក្នុងជម្រើស other។"]),
          "new schema",
        ),
      ).schema;
      const changes = schemaChanges(a, b, o.choice("direction", ["both", "request", "response"] as const, "both"));
      const diff = diffValues(a, b, { ignoreKeys: new Set(), ignoreOrder: false, tolerance: 0, caseInsensitive: false });
      const sem = changes.length
        ? table(
            ["Path", "Change", "Severity", "Detail"],
            changes.map((c) => [c.path, c.kind, c.severity, c.message]),
          )
        : "No compatibility-relevant change.";
      const raw = diff.length
        ? table(
            ["Pointer", "Kind", "Old", "New"],
            diff.map((d) => [d.pointer, d.kind, d.a === undefined ? "" : showDiffValue(d.a), d.b === undefined ? "" : showDiffValue(d.b)]),
          )
        : "The schemas are structurally identical.";
      return out(`## Compatibility\n\n${sem}\n\n## Structural diff (${diff.length})\n\n${raw}\n`, "schema-comparison.md", "text/markdown", {
        breaking: changes.filter((c) => c.severity === "breaking").length,
        changes: changes.length,
        diffs: diff.length,
      });
    }),
  }),

  "json-schema-reference-resolver": defineTool({
    nameKh: "កម្មវិធីដោះស្រាយ reference JSON Schema",
    desc: [
      "Replaces $ref with the schema it points to (JSON pointers, $defs, definitions, $anchor and bundled $id), reports every reference as resolved, cyclic, unresolved or external, and keeps cycles as $ref instead of looping.",
      "ជំនួស $ref ដោយ schema ដែលវាចង្អុលទៅ (JSON pointer $defs definitions $anchor និង $id ក្នុង bundle) រាយការណ៍ reference នីមួយៗថា resolved cyclic unresolved ឬ external ហើយរក្សា cycle ជា $ref ជំនួសឲ្យរង្វិលជុំ។",
    ],
    use: [
      "Get a self-contained schema for tools that cannot follow references, or find broken references.",
      "ទទួលបាន schema ដែលពេញលេញសម្រាប់ឧបករណ៍ដែលមិនអាចតាម reference ឬរកឃើញ reference ដែលខូច។",
    ],
    kind: "converter",
    options: [
      box("The JSON Schema (JSON or YAML).", "JSON Schema (JSON ឬ YAML)។"),
      ar(
        "bundle",
        "",
        "Optional JSON array of extra schemas with an $id that references may use. External URLs are never fetched.",
        "អារេ JSON ជាជម្រើសនៃ schema បន្ថែមដែលមាន $id ដែល reference អាចប្រើ។ URL ខាងក្រៅមិនត្រូវបានទាញទេ។",
      ),
      INDENT_OPT,
      bo(
        "dropDefs",
        false,
        "Remove $defs / definitions from the result when nothing references them any more.",
        "ដក $defs / definitions ចេញពីលទ្ធផលពេលគ្មានអ្វីយោងវាទៀត។",
      ),
    ],
    samples: [
      {
        input:
          '{"$defs":{"id":{"type":"string","format":"uuid"},"user":{"type":"object","properties":{"id":{"$ref":"#/$defs/id"},"friend":{"$ref":"#/$defs/user"}}}},"type":"object","properties":{"owner":{"$ref":"#/$defs/user"},"missing":{"$ref":"#/$defs/nope"}}}',
        options: { dropDefs: true },
      },
      {
        input: '{"type":"array","items":{"$ref":"https://example.com/tag.json"}}',
        options: { bundle: '[{"$id":"https://example.com/tag.json","type":"string","maxLength":10}]', indent: 0 },
      },
    ],
    limits: [
      "Only local and bundled references are resolved; http(s) references that are not in the bundle are reported as external, never downloaded (SSRF-safe). Expansion is capped at 200000 nodes.",
      "ដោះស្រាយតែ reference ក្នុងមូលដ្ឋាន និងក្នុង bundle។ reference http(s) ដែលមិនមានក្នុង bundle ត្រូវរាយការណ៍ជា external មិនទាញទេ។ ការពង្រីកកំណត់ 200000 node។",
    ],
    related: ["json-schema-viewer", "json-schema-validator"],
    ui: { inputLanguage: "json", outputLanguage: "json" },
    run: fromText((text, o) => {
      const doc = parseDoc(text, "schema");
      const bt = str(o, "bundle").trim();
      const bundle = bt ? (parseStrictJson(bt, "bundle") as unknown[]) : [];
      const res = derefSchema(doc, Array.isArray(bundle) ? bundle : []);
      let schema = res.schema;
      if (o.bool("dropDefs", false) && isObj(schema) && !res.report.some((r) => r.status === "cyclic" || r.status === "unresolved")) {
        schema = { ...schema };
        delete (schema as Obj).$defs;
        delete (schema as Obj).definitions;
      }
      const rows = res.report.map((r) => [r.at, r.ref, r.status]);
      const summary = table(["Location", "Reference", "Status"], rows);
      return out(
        `${pretty(schema, o.int("indent", 2, 0, 8))}\n\n/* References (${rows.length})\n${summary}\n*/\n`,
        "dereferenced-schema.json",
        "application/json",
        {
          references: rows.length,
          unresolved: res.report.filter((r) => r.status === "unresolved" || r.status === "external").length,
          cyclic: res.report.filter((r) => r.status === "cyclic").length,
        },
      );
    }),
  }),

  "api-request-schema-validator": defineTool({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ schema នៃសំណើ API",
    desc: [
      "Validates a request body against a JSON Schema or against the request body schema of an OpenAPI 3.x / Swagger 2.0 operation (found by path and method, with components resolved).",
      "ផ្ទៀងផ្ទាត់ request body តាម JSON Schema ឬតាម schema នៃ request body របស់ប្រតិបត្តិការ OpenAPI 3.x / Swagger 2.0 (រកតាម path និង method ហើយដោះស្រាយ components)។",
    ],
    use: [
      "Check a payload before calling an API, or reproduce a 400/422 validation failure offline.",
      "ពិនិត្យ payload មុនហៅ API ឬបង្កើតកំហុសផ្ទៀងផ្ទាត់ 400/422 ឡើងវិញដោយគ្មានបណ្ដាញ។",
    ],
    kind: "validator",
    sensitive: true,
    options: [
      box("The request body (JSON).", "request body (JSON)។"),
      ar(
        "schema",
        "",
        "A JSON Schema, or an OpenAPI / Swagger document (then set path and method).",
        "JSON Schema ឬឯកសារ OpenAPI / Swagger (បន្ទាប់មកកំណត់ path និង method)។",
      ),
      ...OPENAPI_OPTS,
      DRAFT_OPT,
    ],
    samples: [
      { input: '{"name":"Rex","tag":null}', options: { schema: PETS_OAS, path: "/pets", method: "POST" } },
      {
        input: '{"name":42,"extra":true}',
        options: {
          schema: '{"type":"object","properties":{"name":{"type":"string"}},"required":["name"],"additionalProperties":false}',
          draft: "draft-07",
        },
      },
    ],
    limits: [
      "Validates the body only, not query/header parameters. OpenAPI 3.0 schemas use draft-07 semantics with nullable; 3.1 uses 2020-12. Payloads stay in the browser.",
      "ផ្ទៀងផ្ទាត់តែ body មិនមែន parameter ក្នុង query/header ទេ។ OpenAPI 3.0 ប្រើ draft-07 ជាមួយ nullable ហើយ 3.1 ប្រើ 2020-12។ payload នៅក្នុងកម្មវិធីរុករក។",
    ],
    related: ["api-response-schema-validator", "json-schema-validator", "api-required-field-checker"],
    ui: { inputLanguage: "json", outputLanguage: "markdown" },
    run: fromText((text, o) => {
      const t = targetSchema(o, "request");
      const r = validateReport("Request schema validation", parseStrictJson(text, "request body"), t);
      return out(r.text, "request-validation.md", "text/markdown", { valid: r.problems.length === 0, problems: r.problems.length });
    }),
  }),

  "api-response-schema-validator": defineTool({
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ schema នៃការឆ្លើយតប API",
    desc: [
      "Validates a response body against a JSON Schema or against the documented response of an OpenAPI / Swagger operation for a given status code (exact code, 2XX range or default).",
      "ផ្ទៀងផ្ទាត់ response body តាម JSON Schema ឬតាម response ដែលបានកំណត់នៃប្រតិបត្តិការ OpenAPI / Swagger សម្រាប់ status code (ត្រឹមត្រូវ ជួរ 2XX ឬ default)។",
    ],
    use: [
      "Catch a server that drifts from its contract, using a captured response.",
      "ចាប់ server ដែលចេញពី contract ដោយប្រើ response ដែលបានចាប់។",
    ],
    kind: "validator",
    sensitive: true,
    options: [
      box("The response body (JSON).", "response body (JSON)។"),
      ar(
        "schema",
        "",
        "A JSON Schema, or an OpenAPI / Swagger document (then set path, method and status).",
        "JSON Schema ឬឯកសារ OpenAPI / Swagger (បន្ទាប់មកកំណត់ path method និង status)។",
      ),
      ...OPENAPI_OPTS,
      tx(
        "status",
        "200",
        "Status code of the response to validate (OpenAPI schemas only).",
        "status code នៃ response ដែលត្រូវផ្ទៀងផ្ទាត់ (សម្រាប់ OpenAPI តែប៉ុណ្ណោះ)។",
      ),
      DRAFT_OPT,
    ],
    samples: [
      { input: '{"id":"abc","name":"Rex"}', options: { schema: PETS_OAS, path: "/pets", method: "POST", status: "201" } },
      {
        input: '{"data":[{"id":1},{"id":"2"}],"total":2}',
        options: {
          schema:
            '{"type":"object","properties":{"data":{"type":"array","items":{"type":"object","properties":{"id":{"type":"integer"}},"required":["id"]}},"total":{"type":"integer"}},"required":["data","total"]}',
        },
      },
    ],
    related: ["api-request-schema-validator", "json-schema-validator", "api-contract-comparison"],
    ui: { inputLanguage: "json", outputLanguage: "markdown" },
    run: fromText((text, o) => {
      const t = targetSchema(o, "response");
      const r = validateReport("Response schema validation", parseStrictJson(text, "response body"), t);
      return out(r.text, "response-validation.md", "text/markdown", { valid: r.problems.length === 0, problems: r.problems.length });
    }),
  }),
};

// ------------------------------------------------------------------------------------------------- contract tools

const sevOrder = { breaking: 0, warning: 1, safe: 2 } as const;
const changeTable = (cs: Change[]): string =>
  cs.length
    ? table(
        ["Where", "Change", "Severity", "Detail"],
        [...cs].sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]).map((c) => [c.path, c.kind, c.severity, c.message]),
      )
    : "No differences found.";
const readPair = (text: string, o: Opts): [unknown, unknown] => [
  parseDoc(text, "old contract"),
  parseDoc(
    str(o, "other") || fail("MISSING_OPTION", ["Provide the new contract in the other option.", "សូមផ្តល់ contract ថ្មីក្នុងជម្រើស other។"]),
    "new contract",
  ),
];
const OAS_OLD = `openapi: 3.0.3
info: { title: T, version: '1' }
paths:
  /users/{id}:
    get:
      parameters: [{ name: id, in: path, required: true, schema: { type: integer } }]
      responses:
        '200':
          description: ok
          content:
            application/json:
              schema:
                type: object
                required: [id, name]
                properties:
                  id: { type: integer }
                  name: { type: string }
                  status: { type: string, enum: [active, blocked] }
  /legacy:
    get: { responses: { '200': { description: ok } } }`;
const OAS_NEW = `openapi: 3.0.3
info: { title: T, version: '2' }
paths:
  /users/{id}:
    get:
      parameters:
        - { name: id, in: path, required: true, schema: { type: string } }
        - { name: expand, in: query, required: true, schema: { type: string } }
      responses:
        '200':
          description: ok
          content:
            application/json:
              schema:
                type: object
                required: [id]
                properties:
                  id: { type: integer }
                  status: { type: string, enum: [active, blocked, pending] }
                  email: { type: string, format: email }`;

export const SCHEMA_CONTRACT_TOOLS: ApiToolMap = {
  "api-contract-comparison": defineTool({
    nameKh: "ការប្រៀបធៀប contract API",
    desc: [
      "Compares two API contracts (OpenAPI 3.x / Swagger 2.0 documents or JSON Schemas) and lists every difference classed as breaking, warning or safe: operations, parameters, request and response bodies, status codes and security.",
      "ប្រៀបធៀប contract API ពីរ (ឯកសារ OpenAPI 3.x / Swagger 2.0 ឬ JSON Schema) ហើយរាយភាពខុសគ្នាទាំងអស់ដែលចាត់ថ្នាក់ជា breaking warning ឬ safe៖ ប្រតិបត្តិការ parameter body សំណើ និងការឆ្លើយតប status code និងសុវត្ថិភាព។",
    ],
    use: [
      "Review the full diff of a new API version, including non-breaking additions.",
      "ពិនិត្យភាពខុសគ្នាពេញលេញនៃកំណែ API ថ្មី រួមទាំងការបន្ថែមដែលមិនបំបែក។",
    ],
    kind: "comparison",
    options: [
      box("The old contract (OpenAPI or JSON Schema).", "contract ចាស់ (OpenAPI ឬ JSON Schema)។"),
      ar("other", "", "The new contract.", "contract ថ្មី។"),
      DIRECTION,
      bo("hideSafe", false, "Hide changes classed as safe.", "លាក់ការផ្លាស់ប្តូរដែលចាត់ថ្នាក់ជា safe។"),
    ],
    samples: [
      { input: OAS_OLD, options: { other: OAS_NEW } },
      {
        input: '{"type":"object","properties":{"a":{"type":"string"}},"required":["a"]}',
        options: {
          other: '{"type":"object","properties":{"a":{"type":"string","maxLength":5},"b":{"type":"integer"}},"required":["a"]}',
          direction: "request",
        },
      },
    ],
    limits: [
      "Rule-based compatibility analysis, not a proof: oneOf/anyOf changes and vendor extensions are reported as warnings for manual review.",
      "ការវិភាគភាពឆបគ្នាតាមច្បាប់ មិនមែនជាភស្តុតាងទេ៖ ការផ្លាស់ប្តូរ oneOf/anyOf និង vendor extension ត្រូវរាយការណ៍ជា warning សម្រាប់ពិនិត្យដោយដៃ។",
    ],
    related: ["api-contract-breaking-change-detector", "json-schema-comparison"],
    ui: { inputLanguage: "yaml", outputLanguage: "markdown" },
    run: fromBoth((text, o) => {
      const [a, b] = readPair(text, o);
      const r = contractChanges(a, b, o.choice("direction", ["both", "request", "response"] as const, "both"));
      const shown = o.bool("hideSafe", false) ? r.changes.filter((c) => c.severity !== "safe") : r.changes;
      const n = (s: string): number => r.changes.filter((c) => c.severity === s).length;
      return out(
        `Mode: ${r.mode}\nBreaking: ${n("breaking")}  Warnings: ${n("warning")}  Safe: ${n("safe")}\n\n${changeTable(shown)}\n`,
        "contract-comparison.md",
        "text/markdown",
        { breaking: n("breaking"), warnings: n("warning"), safe: n("safe") },
      );
    }),
  }),

  "api-contract-breaking-change-detector": defineTool({
    nameKh: "កម្មវិធីរកការផ្លាស់ប្តូរដែលបំបែក contract API",
    desc: [
      "Finds only the changes that break existing clients: removed operations or fields, changed types, newly required fields or parameters, narrowed enums, changed formats and tightened limits. Gives a pass/fail verdict and the semver bump it implies.",
      "រកតែការផ្លាស់ប្តូរដែលបំបែក client ដែលមានស្រាប់៖ ប្រតិបត្តិការ ឬវាលដែលលុប ប្រភេទដែលផ្លាស់ប្តូរ វាល ឬ parameter ដែលក្លាយជា required enum ដែលតូចទៅ format ដែលប្តូរ និងដែនកំណត់ដែលតឹងជាង។ ផ្តល់លទ្ធផល pass/fail និងការឡើងកំណែ semver ដែលទាក់ទង។",
    ],
    use: [
      "Gate a release or CI step: fail when the new contract breaks the old one.",
      "ទប់ស្កាត់ការចេញផ្សាយ ឬជំហាន CI៖ បរាជ័យពេល contract ថ្មីបំបែក contract ចាស់។",
    ],
    kind: "validator",
    options: [
      box("The old contract (OpenAPI or JSON Schema).", "contract ចាស់ (OpenAPI ឬ JSON Schema)។"),
      ar("other", "", "The new contract.", "contract ថ្មី។"),
      DIRECTION,
      se(
        "failOn",
        ["breaking", "warning"],
        "breaking",
        "Verdict is FAIL when a change of this severity (or worse) exists.",
        "លទ្ធផលជា FAIL ពេលមានការផ្លាស់ប្តូរកម្រិតនេះ (ឬអាក្រក់ជាង)។",
      ),
    ],
    samples: [
      { input: OAS_OLD, options: { other: OAS_NEW } },
      {
        input: '{"type":"object","properties":{"id":{"type":"integer"},"state":{"enum":["on","off"]}},"required":["id"]}',
        options: {
          other:
            '{"type":"object","properties":{"id":{"type":"integer"},"state":{"enum":["on","off"]},"note":{"type":"string"}},"required":["id"]}',
          failOn: "warning",
        },
      },
    ],
    limits: [
      "Direction both treats any narrowing or widening as breaking (strictest); pick request or response to match who produces the data. Not a replacement for consumer-driven contract tests.",
      "direction both ចាត់ទុកការតូច ឬធំគ្រប់យ៉ាងជា breaking (តឹងបំផុត)។ ជ្រើស request ឬ response តាមអ្នកផលិតទិន្នន័យ។ មិនជំនួសការធ្វើតេស្ត contract ដែលជំរុញដោយអ្នកប្រើទេ។",
    ],
    related: ["api-contract-comparison", "json-schema-comparison"],
    ui: { inputLanguage: "yaml", outputLanguage: "markdown" },
    run: fromBoth((text, o) => {
      const [a, b] = readPair(text, o);
      const r = contractChanges(a, b, o.choice("direction", ["both", "request", "response"] as const, "both"));
      const failOn = o.choice("failOn", ["breaking", "warning"] as const, "breaking");
      const breaking = r.changes.filter((c) => c.severity === "breaking");
      const warns = r.changes.filter((c) => c.severity === "warning");
      const fails = breaking.length > 0 || (failOn === "warning" && warns.length > 0);
      const bump = breaking.length
        ? "major"
        : r.changes.some((c) => c.kind.endsWith("-added") || c.kind === "operation-added" || c.kind === "response-added")
          ? "minor"
          : "patch";
      const shown = [...breaking, ...(failOn === "warning" || !breaking.length ? warns : [])];
      return out(
        `Verdict: ${fails ? "FAIL" : "PASS"}\nBreaking changes: ${breaking.length}\nWarnings: ${warns.length}\nSuggested semver bump: ${bump}\n\n${changeTable(shown)}\n`,
        "breaking-changes.md",
        "text/markdown",
        { verdict: fails ? "FAIL" : "PASS", breaking: breaking.length, warnings: warns.length, bump },
      );
    }),
  }),
};
