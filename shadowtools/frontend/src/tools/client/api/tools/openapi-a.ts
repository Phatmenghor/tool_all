/* eslint-disable @typescript-eslint/no-explicit-any */
/* OpenAPI tools, part A: editing, inspection, validation, linting, examples, documentation, comparison, merge / split / bundle / resolve. */
import {
  canonicalize,
  dereference,
  exampleFromSchema,
  HTTP_METHODS,
  isObj,
  mediaEntries,
  mediaExample,
  operations,
  refName,
  resolveLocal,
  resolveObj,
  rng,
  schemasOf,
  serialize,
  serversOf,
  collectRefs,
  type Obj,
  type OutFormat,
} from "../core/openapi";
import { diffSpecs, lintSpec, validateSpec, type Change, type Issue } from "../core/openapi-check";
import { convertVersion, pathParts, toOas3 } from "../core/openapi-convert";
import { buildDocModel, renderHtml, renderMarkdown } from "../core/openapi-docs";
import { SCHEME_KINDS, buildSkeleton, bundleSpec, mergeSpecs, securitySchemeObject, splitSpec } from "../core/openapi-gen";
import { writeBundle } from "../core/postman";
import {
  areaOpt,
  boolOpt,
  defineTool,
  fail,
  fromBoth,
  fromText,
  jsonOut,
  numOpt,
  pick,
  out,
  selectOpt,
  textOpt,
  type ApiToolMap,
} from "../core/spec";
import { INDENT, OTHER_SPEC, OUT_FMT, countOps, emitDoc, load, noteBlock, specInput, table, versionLabel } from "./openapi-kit";
import { ORDERS31_YAML, PETSTORE2_JSON, PETSTORE3_NEXT_YAML, PETSTORE3_YAML } from "./openapi-samples";

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const put = (o: Obj, k: string, v: unknown): void => {
  Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
};

// ---------------------------------------------------------------- editor

function applyEdits(doc: Obj, script: string): string[] {
  const log: string[] = [];
  const lines = script.split(/\r?\n/);
  for (const [i, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(set|delete|append|merge)\s+(\S+)(?:\s+([\s\S]*))?$/.exec(line);
    if (!m)
      fail(
        "BAD_EDIT",
        [
          "Line {n}: expected `set|delete|append|merge <path> [json value]`.",
          "បន្ទាត់ {n}៖ ត្រូវការ `set|delete|append|merge <path> [តម្លៃ json]`។",
        ],
        { n: i + 1 },
      );
    const [, cmd, p, rawVal] = m;
    const parts = pathParts(p);
    if (!parts.length || parts.some((x) => x === "__proto__"))
      fail("BAD_EDIT", ["Line {n}: invalid path.", "បន្ទាត់ {n}៖ path មិនត្រឹមត្រូវ។"], { n: i + 1 });
    let value: unknown;
    if (cmd !== "delete") {
      if (rawVal === undefined) fail("BAD_EDIT", ["Line {n}: a value is required.", "បន្ទាត់ {n}៖ ត្រូវការតម្លៃ។"], { n: i + 1 });
      try {
        value = JSON.parse(rawVal);
      } catch {
        value = rawVal;
      }
    }
    let cur: any = doc;
    for (const part of parts.slice(0, -1)) {
      if (Array.isArray(cur)) cur = cur[Number(part)];
      else if (isObj(cur)) {
        if (!own(cur, part)) {
          if (cmd === "delete") {
            cur = undefined;
            break;
          }
          put(cur, part, {});
        }
        cur = cur[part];
      } else cur = undefined;
      if (cur === undefined || cur === null || typeof cur !== "object") break;
    }
    if (cur === undefined || cur === null || typeof cur !== "object") {
      if (cmd === "delete") {
        log.push(`line ${i + 1}: ${p} not found (nothing deleted)`);
        continue;
      }
      fail(
        "BAD_EDIT",
        ["Line {n}: the parent of the path is not an object or array.", "បន្ទាត់ {n}៖ parent នៃ path មិនមែនជា object ឬ array ទេ។"],
        { n: i + 1 },
      );
    }
    const last = parts[parts.length - 1];
    if (cmd === "set") {
      if (Array.isArray(cur)) cur[last === "-" ? cur.length : Number(last)] = value;
      else put(cur, last, value);
    } else if (cmd === "delete") {
      if (Array.isArray(cur)) cur.splice(Number(last), 1);
      else delete cur[last];
    } else {
      const target = Array.isArray(cur) ? cur[Number(last)] : cur[last];
      if (cmd === "append") {
        if (target === undefined) put(cur, last, [value]);
        else if (Array.isArray(target)) target.push(value);
        else
          fail("BAD_EDIT", ["Line {n}: the target of append is not an array.", "បន្ទាត់ {n}៖ គោលដៅនៃ append មិនមែនជា array ទេ។"], {
            n: i + 1,
          });
      } else if (isObj(target) && isObj(value))
        for (const [k, v] of Object.entries(value))
          if (k !== "__proto__") put(target, k, v);
          else if (target === undefined && isObj(value)) put(cur, last, value);
          else
            fail(
              "BAD_EDIT",
              ["Line {n}: merge needs an object target and an object value.", "បន្ទាត់ {n}៖ merge ត្រូវការគោលដៅ និងតម្លៃជា object។"],
              { n: i + 1 },
            );
    }
    log.push(`line ${i + 1}: ${cmd} ${p}`);
  }
  return log;
}

const editor = defineTool({
  nameKh: "កម្មវិធីកែសម្រួល OpenAPI",
  desc: [
    "Applies a script of precise edits (set, delete, append, merge by JSON pointer or dotted path) to an OpenAPI or Swagger document and re-validates the result.",
    "អនុវត្តស្គ្រីបនៃការកែប្រែច្បាស់លាស់ (set, delete, append, merge តាម JSON pointer ឬ dotted path) លើឯកសារ OpenAPI ឬ Swagger ហើយផ្ទៀងផ្ទាត់លទ្ធផលឡើងវិញ។",
  ],
  use: [
    "Use it to change a title, add a server, drop a path or append a tag without hand-editing a large file and risking a syntax slip.",
    "ប្រើដើម្បីប្តូរចំណងជើង បន្ថែម server លុប path ឬបន្ថែម tag ដោយមិនចាំបាច់កែឯកសារធំដោយដៃ ហើយគ្មានហានិភ័យខុសវាក្យសម្ព័ន្ធ។",
  ],
  kind: "builder",
  options: [
    specInput(),
    areaOpt("edits", 'set info.title "My API"', [
      "One edit per line: `set <path> <json>`, `delete <path>`, `append <path> <json>`, `merge <path> <json-object>`. Paths: `info.title` or `/paths/~1pets/get/summary`. Lines starting with # are comments.",
      "មួយបន្ទាត់មួយការកែ៖ `set <path> <json>`, `delete <path>`, `append <path> <json>`, `merge <path> <json-object>`។ Path៖ `info.title` ឬ `/paths/~1pets/get/summary`។ បន្ទាត់ចាប់ផ្តើមដោយ # ជាមតិយោបល់។",
    ]),
    OUT_FMT,
    INDENT,
  ],
  samples: [
    { input: PETSTORE3_YAML, options: { edits: 'set info.title "Pet Store Pro"\nset info.version "1.1.0"' } },
    {
      input: PETSTORE3_YAML,
      options: {
        edits:
          '# add a second server and tag, remove the delete operation\nappend servers {"url":"https://staging.petstore.example.com/v1","description":"Staging"}\nappend tags {"name":"admin","description":"Admin only"}\ndelete /paths/~1pets~1{petId}/delete\nmerge info {"contact":{"name":"API team","email":"api@example.com"}}',
        outputFormat: "json",
      },
    },
  ],
  limits: [
    "Edits are applied in order to the parsed document; comments and key order of the original YAML are not preserved (use the formatter for a stable order).",
    "ការកែប្រែត្រូវបានអនុវត្តតាមលំដាប់លើឯកសារដែលបាន parse ហើយ មតិយោបល់ និងលំដាប់ key នៃ YAML ដើមមិនត្រូវបានរក្សាទេ (ប្រើ formatter សម្រាប់លំដាប់ស្ថិរភាព)។",
  ],
  related: ["openapi-validator", "openapi-formatter", "openapi-viewer"],
  ui: { inputLanguage: "yaml", outputLanguage: "yaml" },
  run: fromBoth((text, opts) => {
    const spec = load(text);
    const log = applyEdits(spec.doc, opts.str("edits", "", false, null, 100_000) ?? "");
    const issues = validateSpec(spec.doc, spec.version).filter((i) => i.severity === "error");
    return emitDoc(spec.doc, opts, spec.format, "openapi-edited", {
      edits: log.length,
      validationErrors: issues.length,
      version: versionLabel(spec.version),
    });
  }),
});

// ---------------------------------------------------------------- viewer

const viewer = defineTool({
  nameKh: "កម្មវិធីមើល OpenAPI",
  desc: [
    "Reads an OpenAPI or Swagger document and prints a structured overview: info, servers, security, tags, every endpoint and every schema.",
    "អានឯកសារ OpenAPI ឬ Swagger ហើយបង្ហាញទិដ្ឋភាពទូទៅមានរចនាសម្ព័ន្ធ៖ info, server, សុវត្ថិភាព, tag, endpoint និង schema ទាំងអស់។",
  ],
  use: [
    "Use it to understand an unfamiliar spec in seconds without opening an editor or a documentation site.",
    "ប្រើដើម្បីយល់ពី spec ដែលមិនធ្លាប់ស្គាល់ក្នុងរយៈពេលខ្លី ដោយមិនចាំបាច់បើក editor ឬគេហទំព័រឯកសារ។",
  ],
  kind: "parser",
  options: [
    specInput(),
    selectOpt("section", ["all", "endpoints", "schemas", "security"], "all", [
      "Which part of the overview to print.",
      "ផ្នែកណានៃទិដ្ឋភាពទូទៅដែលត្រូវបង្ហាញ។",
    ]),
  ],
  samples: [{ input: PETSTORE3_YAML }, { input: PETSTORE2_JSON, options: { section: "endpoints" } }],
  related: ["openapi-endpoint-extractor", "openapi-schema-inspector", "swagger-ui-preview"],
  ui: { inputLanguage: "yaml", outputLanguage: "text" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const n = toOas3(spec.doc, spec.version).doc;
    const section = opts.choice("section", ["all", "endpoints", "schemas", "security"] as const, "all");
    const L: string[] = [];
    if (section === "all") {
      L.push(`${String(n.info?.title ?? "(untitled)")}  v${String(n.info?.version ?? "?")}  [${versionLabel(spec.version)}]`);
      if (n.info?.description) L.push(String(n.info.description).trim());
      const servers = serversOf(n);
      if (servers.length) L.push("", "Servers:", ...servers.map((s) => `  ${s}`));
      if (Array.isArray(n.tags) && n.tags.length) L.push("", "Tags: " + n.tags.map((t: any) => String(t?.name)).join(", "));
    }
    const ops = operations(n);
    if (section === "all" || section === "endpoints") {
      L.push(
        "",
        `Endpoints (${ops.length}):`,
        table(
          ["METHOD", "PATH", "OPERATION ID", "SUMMARY"],
          ops.map((o) => [o.method.toUpperCase() + (o.op.deprecated ? "*" : ""), o.path, o.operationId, String(o.op.summary ?? "")]),
        ),
      );
    }
    const schemas = schemasOf(spec.version === "2.0" ? n : n, "3.0");
    if (section === "all" || section === "schemas") {
      L.push("", `Schemas (${Object.keys(schemas).length}):`);
      for (const [name, s] of Object.entries<any>(schemas))
        L.push(
          `  ${name}: ${isObj(s) ? String(s.type ?? (s.allOf ? "allOf" : s.oneOf ? "oneOf" : s.$ref ? "$ref" : "object")) : "?"}${isObj(s?.properties) ? ` (${Object.keys(s.properties).length} properties)` : ""}`,
        );
    }
    if (section === "all" || section === "security") {
      const sd = isObj(n.components?.securitySchemes) ? n.components.securitySchemes : {};
      L.push("", `Security schemes (${Object.keys(sd).length}):`);
      for (const [k, d] of Object.entries<any>(sd))
        L.push(`  ${k}: ${String(d?.type)}${d?.scheme ? " " + d.scheme : ""}${d?.in ? " in " + d.in : ""}`);
      if (Array.isArray(n.security) && n.security.length)
        L.push("  applied globally: " + n.security.map((r: Obj) => Object.keys(r).join(" + ")).join(" | "));
    }
    return out(L.join("\n") + "\n", "openapi-overview.txt", "text/plain", {
      endpoints: ops.length,
      schemas: Object.keys(schemas).length,
      version: versionLabel(spec.version),
    });
  }),
});

// ---------------------------------------------------------------- generator

const generator = defineTool({
  nameKh: "កម្មវិធីបង្កើត OpenAPI",
  desc: [
    "Builds a complete OpenAPI skeleton from a list of resources: CRUD paths, request and response schemas, a shared Error schema, pagination parameters and an optional security scheme.",
    "បង្កើតគ្រោង OpenAPI ពេញលេញពីបញ្ជី resource៖ path CRUD, schema សំណើ និងការឆ្លើយតប, schema Error រួម, ប៉ារ៉ាម៉ែត្រ pagination និង security scheme ជាជម្រើស។",
  ],
  use: [
    "Use it to start an API design-first: describe resources, get a valid contract in OpenAPI 3.0, 3.1 or Swagger 2.0.",
    "ប្រើដើម្បីចាប់ផ្តើមរចនា API ដោយចាប់ពី contract៖ ពណ៌នា resource ហើយទទួលបាន contract ត្រឹមត្រូវជា OpenAPI 3.0, 3.1 ឬ Swagger 2.0។",
  ],
  kind: "builder",
  options: [
    {
      name: "input",
      type: "textarea",
      default: "pets\nowners",
      desc: [
        "Resource names, one per line or comma separated (for example `pets, owners`).",
        "ឈ្មោះ resource មួយបន្ទាត់មួយ ឬបំបែកដោយក្បៀស (ឧទាហរណ៍ `pets, owners`)។",
      ],
    },
    textOpt("title", "Pet Store API", ["API title.", "ចំណងជើង API។"]),
    textOpt("apiVersion", "1.0.0", ["API version (info.version).", "កំណែ API (info.version)។"]),
    textOpt("description", "", ["Short description of the API.", "ការពណ៌នាខ្លីនៃ API។"]),
    textOpt("serverUrl", "https://api.example.com/v1", ["Server base URL (empty for none).", "URL មូលដ្ឋាន server (ទទេបើគ្មាន)។"]),
    textOpt("operations", "list,create,read,update,delete", [
      "Operations to generate: list, create, read, update, delete.",
      "ប្រតិបត្តិការដែលត្រូវបង្កើត៖ list, create, read, update, delete។",
    ]),
    selectOpt("security", ["none", "bearer", "apiKey", "basic", "oauth2"], "bearer", [
      "Security scheme applied to every operation.",
      "security scheme ដែលអនុវត្តលើគ្រប់ប្រតិបត្តិការ។",
    ]),
    selectOpt("targetVersion", ["3.0", "3.1", "2.0"], "3.0", ["Specification version of the result.", "កំណែ specification នៃលទ្ធផល។"]),
    selectOpt("outputFormat", ["yaml", "json"], "yaml", ["Output format.", "ទម្រង់លទ្ធផល។"]),
    INDENT,
  ],
  samples: [
    { input: "pets\nowners" },
    {
      input: "orders, invoices",
      options: {
        title: "Billing API",
        serverUrl: "https://billing.example.com",
        operations: "list,read,create",
        security: "oauth2",
        targetVersion: "3.1",
        outputFormat: "json",
      },
    },
  ],
  limits: [
    "The skeleton uses one generic schema per resource (id, name, createdAt): extend the properties to match your domain.",
    "គ្រោងប្រើ schema ទូទៅមួយក្នុងមួយ resource (id, name, createdAt)៖ សូមបន្ថែម property ឲ្យត្រូវនឹងដូមេនរបស់អ្នក។",
  ],
  related: ["openapi-editor", "openapi-validator", "openapi-security-scheme-generator"],
  ui: { outputLanguage: "yaml" },
  run: fromBoth((text, opts) => {
    const resources = text
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 30);
    if (!resources.length) fail("MISSING_INPUT", ["List at least one resource.", "សូមបញ្ចូល resource យ៉ាងតិចមួយ។"]);
    const target = opts.choice("targetVersion", ["3.0", "3.1", "2.0"] as const, "3.0");
    const r = buildSkeleton({
      title: opts.str("title", "API", false, null, 200) ?? "API",
      version: opts.str("apiVersion", "1.0.0", false, null, 50) ?? "1.0.0",
      description: opts.str("description", "", false, null, 2000) ?? "",
      serverUrl: (opts.str("serverUrl", "", false, null, 500) ?? "").trim(),
      resources,
      operations: (opts.str("operations", "list,create,read,update,delete") ?? "").split(/[\s,]+/).filter(Boolean),
      security: opts.choice("security", ["none", "bearer", "apiKey", "basic", "oauth2"] as const, "bearer"),
      target,
    });
    return emitDoc(r.doc, opts, "yaml", "openapi", {
      resources: resources.length,
      paths: Object.keys(r.doc.paths ?? {}).length,
      version: target,
    });
  }),
});

// ---------------------------------------------------------------- validator

export function renderIssues(issues: Issue[]): string {
  const severity = { warning: "ព្រមាន", error: "កំហុស", info: "ព័ត៌មាន" };
  if (!issues.length) return "No findings.\n";
  return (
    issues
      .map(
        (i) =>
          `${pick([i.severity.toUpperCase(), severity[i.severity]]).padEnd(7)} ${i.rule.padEnd(30)} ${i.pointer || "/"}\n        ${i.message}`,
      )
      .join("\n") + "\n"
  );
}

const validator = defineTool({
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ OpenAPI",
  desc: [
    "Checks a document against the structural rules of its specification (Swagger 2.0, OpenAPI 3.0 or 3.1): required fields, path parameters, unique operationIds, response codes, $ref targets, schema keywords and security references.",
    "ពិនិត្យឯកសារតាមច្បាប់រចនាសម្ព័ន្ធនៃ specification របស់វា (Swagger 2.0, OpenAPI 3.0 ឬ 3.1)៖ វាលចាំបាច់, path parameter, operationId តែមួយ, កូដឆ្លើយតប, គោលដៅ $ref, keyword schema និងការយោង security។",
  ],
  use: [
    "Use it before publishing or generating code: every problem is reported with a JSON-pointer location so you can jump to it.",
    "ប្រើមុនពេលផ្សព្វផ្សាយ ឬបង្កើតកូដ៖ បញ្ហានីមួយៗត្រូវបានរាយការណ៍ជាមួយទីតាំង JSON pointer ដើម្បីរកឃើញភ្លាមៗ។",
  ],
  kind: "validator",
  options: [specInput(), boolOpt("strict", false, ["Count warnings as errors in the verdict.", "រាប់ការព្រមានជាកំហុសក្នុងសេចក្តីសម្រេច។"])],
  samples: [
    { input: PETSTORE3_YAML },
    { input: PETSTORE2_JSON.replace('"operationId": "getPet"', '"operationId": "listPets"'), options: { strict: true } },
  ],
  limits: [
    "Structural validation of the key rules, not a full JSON Schema meta-validation; external $ref targets are reported but never fetched.",
    "ការផ្ទៀងផ្ទាត់រចនាសម្ព័ន្ធនៃច្បាប់សំខាន់ៗ មិនមែន meta-validation JSON Schema ពេញលេញទេ ហើយគោលដៅ $ref ខាងក្រៅត្រូវបានរាយការណ៍ ប៉ុន្តែមិនត្រូវបានទាញយកទេ។",
  ],
  related: ["openapi-linter", "openapi-formatter", "openapi-reference-resolver"],
  ui: { inputLanguage: "yaml", outputLanguage: "text" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const issues = validateSpec(spec.doc, spec.version);
    const errors = issues.filter((i) => i.severity === "error").length;
    const warnings = issues.filter((i) => i.severity === "warning").length;
    const bad = errors > 0 || (opts.bool("strict") && warnings > 0);
    const head = `${bad ? "INVALID" : "VALID"} - ${versionLabel(spec.version)} - ${errors} error(s), ${warnings} warning(s), ${issues.length - errors - warnings} note(s)\n${spec.warnings.map((w) => "note: " + w).join("\n")}${spec.warnings.length ? "\n" : ""}\n`;
    return out(head + renderIssues(issues), "openapi-validation.txt", "text/plain", {
      verdict: bad ? "invalid" : "valid",
      errors,
      warnings,
      version: versionLabel(spec.version),
    });
  }),
});

// ---------------------------------------------------------------- formatter

const formatter = defineTool({
  nameKh: "កម្មវិធីរៀបចំទម្រង់ OpenAPI",
  desc: [
    "Rewrites a document with the conventional key order (info, servers, tags, paths, components; operations in a fixed field order; responses by status code) and consistent indentation, optionally sorting paths and schemas.",
    "សរសេរឯកសារឡើងវិញដោយលំដាប់ key តាមទំនៀមទម្លាប់ (info, servers, tags, paths, components; ប្រតិបត្តិការតាមលំដាប់វាលថេរ; ការឆ្លើយតបតាមកូដស្ថានភាព) និងការចូលបន្ទាត់ស្មើគ្នា ព្រមទាំងអាចតម្រៀប path និង schema។",
  ],
  use: [
    "Use it to get small, reviewable diffs in version control and to normalise specs written by several people.",
    "ប្រើដើម្បីទទួលបាន diff តូចងាយពិនិត្យក្នុង version control និងធ្វើឲ្យ spec ដែលសរសេរដោយអ្នកច្រើននាក់មានស្តង់ដារតែមួយ។",
  ],
  kind: "formatter",
  options: [
    specInput(),
    OUT_FMT,
    INDENT,
    boolOpt("sortPaths", false, ["Sort paths alphabetically.", "តម្រៀប path តាមអក្ខរក្រម។"]),
    boolOpt("sortSchemas", false, ["Sort components alphabetically.", "តម្រៀប components តាមអក្ខរក្រម។"]),
    boolOpt("sortProperties", false, ["Sort schema properties alphabetically.", "តម្រៀប property នៃ schema តាមអក្ខរក្រម។"]),
  ],
  samples: [
    { input: PETSTORE2_JSON },
    { input: PETSTORE3_YAML, options: { sortPaths: true, sortSchemas: true, sortProperties: true, outputFormat: "json", indent: 4 } },
  ],
  related: ["openapi-json-to-yaml", "openapi-validator", "openapi-editor"],
  ui: { inputLanguage: "yaml", outputLanguage: "yaml" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const doc = canonicalize(spec.doc, {
      sortPaths: opts.bool("sortPaths"),
      sortSchemas: opts.bool("sortSchemas"),
      sortProperties: opts.bool("sortProperties"),
    });
    return emitDoc(doc, opts, spec.format, "openapi-formatted", { version: versionLabel(spec.version), operations: countOps(spec.doc) });
  }),
});

// ---------------------------------------------------------------- linter

const linter = defineTool({
  nameKh: "កម្មវិធីពិនិត្យគុណភាព OpenAPI (Linter)",
  desc: [
    "Spectral-style design linter: operationIds, tags, summaries, success and error responses, naming conventions, https servers, security coverage, unused components and more, each finding with a rule id and a pointer.",
    "Linter រចនាបែប Spectral៖ operationId, tag, សេចក្តីសង្ខេប, ការឆ្លើយតបជោគជ័យ និងកំហុស, ការដាក់ឈ្មោះ, server https, ការគ្របដណ្តប់ security, component មិនប្រើ និងច្រើនទៀត ដោយមានលេខ rule និង pointer ក្នុងរាល់លទ្ធផល។",
  ],
  use: [
    "Use it in design review to raise API quality beyond what is merely valid; strict mode adds stricter documentation rules.",
    "ប្រើក្នុងការពិនិត្យការរចនា ដើម្បីបង្កើនគុណភាព API លើសពីត្រឹមត្រឹមត្រូវ៖ របៀប strict បន្ថែមច្បាប់ឯកសារតឹងរឹងជាង។",
  ],
  kind: "validator",
  options: [
    specInput(),
    boolOpt("strict", false, [
      "Enable the stricter documentation rules (descriptions, examples, tag text, ...).",
      "បើកច្បាប់ឯកសារតឹងរឹង (ការពណ៌នា ឧទាហរណ៍ អត្ថបទ tag ...)។",
    ]),
    textOpt("disable", "", ["Comma separated rule ids to skip.", "លេខ rule ដែលត្រូវរំលង បំបែកដោយក្បៀស។"]),
  ],
  samples: [{ input: PETSTORE3_YAML }, { input: ORDERS31_YAML, options: { strict: true, disable: "info-contact,info-license" } }],
  related: ["openapi-validator", "openapi-breaking-change-detector", "openapi-formatter"],
  ui: { inputLanguage: "yaml", outputLanguage: "text" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const issues = lintSpec(spec.doc, spec.version, {
      strict: opts.bool("strict"),
      disable: (opts.str("disable", "") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    });
    const c = (s: string) => issues.filter((i) => i.severity === s).length;
    return out(
      `${issues.length} finding(s): ${c("error")} error, ${c("warning")} warning, ${c("info")} info\n\n${renderIssues(issues)}`,
      "openapi-lint.txt",
      "text/plain",
      { errors: c("error"), warnings: c("warning"), info: c("info") },
    );
  }),
});

// ---------------------------------------------------------------- schema inspector

function schemaRefs(s: unknown): Set<string> {
  return new Set(
    collectRefs(s)
      .filter((r) => r.ref.startsWith("#/components/schemas/") || r.ref.startsWith("#/definitions/"))
      .map((r) => refName(r.ref)),
  );
}

const schemaInspector = defineTool({
  nameKh: "កម្មវិធីត្រួតពិនិត្យ Schema OpenAPI",
  desc: [
    "Lists every schema with its type, property count, required fields, the schemas it uses and the schemas or operations that use it; detects circular and unused schemas. Pass a schema name for the full field table and a generated example.",
    "រាយ schema ទាំងអស់ជាមួយប្រភេទ ចំនួន property វាលចាំបាច់ schema ដែលវាប្រើ និង schema ឬប្រតិបត្តិការដែលប្រើវា ព្រមទាំងរកឃើញ schema វិល និងមិនប្រើ។ បញ្ចូលឈ្មោះ schema ដើម្បីទទួលតារាងវាលពេញលេញ និងឧទាហរណ៍។",
  ],
  use: [
    "Use it to understand the data model, find dead schemas before a cleanup, or see how a type is wired to the endpoints.",
    "ប្រើដើម្បីយល់ពីម៉ូដែលទិន្នន័យ រក schema ស្លាប់មុនសម្អាត ឬមើលថា type ត្រូវបានភ្ជាប់ទៅ endpoint យ៉ាងណា។",
  ],
  kind: "analyzer",
  options: [
    specInput(),
    textOpt("schema", "", ["Schema name for the detail view (empty lists all schemas).", "ឈ្មោះ schema សម្រាប់ទិដ្ឋភាពលម្អិត (ទទេ = រាយទាំងអស់)។"]),
  ],
  samples: [{ input: PETSTORE3_YAML }, { input: ORDERS31_YAML, options: { schema: "Order" } }],
  related: ["openapi-viewer", "openapi-to-json-schema", "openapi-mock-data-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "text" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const n = toOas3(spec.doc, spec.version).doc;
    const schemas = schemasOf(n, "3.0");
    const names = Object.keys(schemas);
    const uses = new Map(names.map((k) => [k, schemaRefs(schemas[k])]));
    const usedBy = new Map<string, Set<string>>(names.map((k) => [k, new Set()]));
    for (const [k, set] of uses) for (const r of set) usedBy.get(r)?.add(k);
    const opUse = new Map<string, Set<string>>(names.map((k) => [k, new Set()]));
    for (const o of operations(n)) for (const r of schemaRefs(o.op)) opUse.get(r)?.add(`${o.method.toUpperCase()} ${o.path}`);
    for (const o of operations(n))
      for (const p of o.parameters) for (const r of schemaRefs(p)) opUse.get(r)?.add(`${o.method.toUpperCase()} ${o.path}`);
    // Propagate operation usage transitively to nested/referenced schemas (e.g. Order -> Line).
    let changed = true;
    while (changed) {
      changed = false;
      for (const [k, parents] of usedBy) {
        const dst = opUse.get(k)!;
        const before = dst.size;
        for (const p of parents) for (const op of opUse.get(p) ?? []) dst.add(op);
        if (dst.size > before) changed = true;
      }
    }
    const circular = (k: string): boolean => {
      const seen = new Set<string>();
      const stack = [...(uses.get(k) ?? [])];
      while (stack.length) {
        const x = stack.pop()!;
        if (x === k) return true;
        if (seen.has(x)) continue;
        seen.add(x);
        for (const y of uses.get(x) ?? []) stack.push(y);
      }
      return false;
    };
    const want = (opts.str("schema", "") ?? "").trim();
    if (want) {
      if (!own(schemas, want))
        fail("NOT_FOUND", ['Schema "{name}" does not exist. Available: {list}.', 'មិនមាន schema "{name}" ទេ។ មាន៖ {list}។'], {
          name: want,
          list: names.slice(0, 12).join(", "),
        });
      const s = schemas[want];
      const rows: string[][] = [];
      const props = isObj(s?.properties) ? s.properties : {};
      const req = new Set<string>(Array.isArray(s?.required) ? s.required : []);
      for (const [k, v] of Object.entries<any>(props))
        rows.push([
          k,
          isObj(v)
            ? String(
                v.$ref
                  ? "$" + refName(v.$ref)
                  : (Array.isArray(v.type) ? v.type.join("|") : (v.type ?? "any")) + (v.format ? `(${v.format})` : ""),
              )
            : "any",
          req.has(k) ? "yes" : "no",
          String(isObj(v) ? (v.description ?? "") : ""),
        ]);
      const ex = exampleFromSchema({ $ref: `#/components/schemas/${want}` }, n, {});
      const L = [
        `Schema ${want}${circular(want) ? "  (circular)" : ""}`,
        s?.description ? String(s.description) : "",
        "",
        rows.length ? table(["FIELD", "TYPE", "REQUIRED", "DESCRIPTION"], rows) : `type: ${String(s?.type ?? "n/a")}`,
        "",
        `Uses: ${[...(uses.get(want) ?? [])].join(", ") || "-"}`,
        `Used by schemas: ${[...(usedBy.get(want) ?? [])].join(", ") || "-"}`,
        `Used by operations: ${[...(opUse.get(want) ?? [])].join(", ") || "-"}`,
        "",
        "Example:",
        JSON.stringify(ex, null, 2),
      ];
      return out(L.join("\n") + "\n", `schema-${want}.txt`, "text/plain", { properties: rows.length, circular: circular(want) });
    }
    const rows = names.map((k) => {
      const s = schemas[k];
      return [
        k,
        isObj(s) ? String(s.type ?? (s.allOf ? "allOf" : s.oneOf ? "oneOf" : s.anyOf ? "anyOf" : "-")) : "-",
        String(isObj(s?.properties) ? Object.keys(s.properties).length : 0),
        String(Array.isArray(s?.required) ? s.required.length : 0),
        String(usedBy.get(k)!.size),
        String(opUse.get(k)!.size),
        circular(k) ? pick(["circular", "យោងជាវដ្ត"]) : usedBy.get(k)!.size + opUse.get(k)!.size === 0 ? pick(["unused", "មិនបានប្រើ"]) : "",
      ];
    });
    const unused = rows.filter((r) => r[6] === "unused").length;
    return out(
      `${names.length} schema(s)\n\n${rows.length ? table(["SCHEMA", "TYPE", "PROPS", "REQ", "USED BY SCHEMAS", "USED BY OPS", "FLAG"], rows) : "No schemas."}\n`,
      "openapi-schemas.txt",
      "text/plain",
      { schemas: names.length, unused, circular: rows.filter((r) => r[6] === "circular").length },
    );
  }),
});

// ---------------------------------------------------------------- endpoint extractor

const endpointExtractor = defineTool({
  nameKh: "កម្មវិធីដកស្រង់ Endpoint OpenAPI",
  desc: [
    "Extracts the list of endpoints (method, path, operationId, tags, parameters, authentication, deprecation, response codes) as a text table, Markdown, CSV or JSON, with optional tag and method filters.",
    "ដកស្រង់បញ្ជី endpoint (method, path, operationId, tag, ប៉ារ៉ាម៉ែត្រ, ការផ្ទៀងផ្ទាត់, ការលែងប្រើ, កូដឆ្លើយតប) ជាតារាងអត្ថបទ Markdown CSV ឬ JSON ជាមួយតម្រង tag និង method។",
  ],
  use: [
    "Use it to build an endpoint inventory for a review, a migration checklist or a spreadsheet.",
    "ប្រើដើម្បីបង្កើតបញ្ជីសារពើភ័ណ្ឌ endpoint សម្រាប់ការពិនិត្យ បញ្ជីផ្ទៀងផ្ទាត់ការផ្ទេរ ឬសៀវភៅបញ្ជី។",
  ],
  kind: "parser",
  options: [
    specInput(),
    selectOpt("format", ["table", "markdown", "csv", "json"], "table", ["Output format.", "ទម្រង់លទ្ធផល។"]),
    textOpt("tag", "", ["Only endpoints with this tag.", "តែ endpoint ដែលមាន tag នេះ។"]),
    selectOpt("method", ["all", ...HTTP_METHODS], "all", ["Only this HTTP method.", "តែ HTTP method នេះ។"]),
  ],
  samples: [{ input: PETSTORE3_YAML }, { input: PETSTORE2_JSON, options: { format: "csv", method: "post" } }],
  related: ["openapi-viewer", "openapi-test-case-generator", "openapi-documentation-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "text" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const n = toOas3(spec.doc, spec.version).doc;
    const tag = (opts.str("tag", "") ?? "").trim();
    const method = opts.str("method", "all") ?? "all";
    const global = Array.isArray(n.security) ? n.security : [];
    const rows = operations(n)
      .filter((o) => (!tag || (Array.isArray(o.op.tags) && o.op.tags.includes(tag))) && (method === "all" || o.method === method))
      .map((o) => ({
        method: o.method.toUpperCase(),
        path: o.path,
        operationId: o.operationId,
        tags: (Array.isArray(o.op.tags) ? o.op.tags : []).join(";"),
        summary: String(o.op.summary ?? ""),
        parameters: o.parameters.map((p) => `${String(p.name)}:${String(p.in)}${p.required ? "*" : ""}`).join(";"),
        auth: (Array.isArray(o.op.security) ? o.op.security : global).flatMap((r: Obj) => Object.keys(r)).join(";") || "none",
        responses: Object.keys(isObj(o.op.responses) ? o.op.responses : {}).join(";"),
        deprecated: o.op.deprecated === true ? "yes" : "no",
      }));
    const format = opts.choice("format", ["table", "markdown", "csv", "json"] as const, "table");
    const head = ["method", "path", "operationId", "tags", "summary", "parameters", "auth", "responses", "deprecated"] as const;
    const meta = { endpoints: rows.length };
    if (format === "json") return jsonOut(rows, "endpoints.json", meta);
    if (format === "csv") {
      const q = (s: string) => (/^[=+\-@]/.test(s) ? "'" + s : s);
      const cell = (s: string) => (/[",\n]/.test(q(s)) ? `"${q(s).replace(/"/g, '""')}"` : q(s));
      return out(
        [head.join(","), ...rows.map((r) => head.map((h) => cell(r[h])).join(","))].join("\n") + "\n",
        "endpoints.csv",
        "text/csv",
        meta,
      );
    }
    if (format === "markdown") {
      const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
      return out(
        [
          `| ${head.join(" | ")} |`,
          `| ${head.map(() => "---").join(" | ")} |`,
          ...rows.map((r) => `| ${head.map((h) => esc(r[h])).join(" | ")} |`),
        ].join("\n") + "\n",
        "endpoints.md",
        "text/markdown",
        meta,
      );
    }
    return out(
      table(
        ["METHOD", "PATH", "OPERATION ID", "TAGS", "AUTH", "RESPONSES", "DEP"],
        rows.map((r) => [r.method, r.path, r.operationId, r.tags, r.auth, r.responses, r.deprecated]),
      ) + "\n",
      "endpoints.txt",
      "text/plain",
      meta,
    );
  }),
});

// ---------------------------------------------------------------- request / response examples

function findOps(n: Obj, path: string, method: string) {
  const ops = operations(n).filter((o) => (!path || o.path === path) && (method === "all" || o.method === method));
  if (!ops.length)
    fail("NOT_FOUND", ["No operation matches {m} {p}.", "គ្មានប្រតិបត្តិការត្រូវនឹង {m} {p} ទេ។"], {
      m: method === "all" ? "(any)" : method.toUpperCase(),
      p: path || "(any path)",
    });
  return ops.slice(0, 50);
}
const pathOpt = textOpt("path", "", [
  "Exact path (for example /pets/{petId}); empty = all paths.",
  "path ពិតប្រាកដ (ឧទាហរណ៍ /pets/{petId})៖ ទទេ = ទាំងអស់។",
]);
const methodOpt = selectOpt("method", ["all", ...HTTP_METHODS], "all", ["HTTP method filter.", "តម្រង HTTP method។"]);

const requestExamples = defineTool({
  nameKh: "កម្មវិធីបង្កើតឧទាហរណ៍សំណើ OpenAPI",
  desc: [
    "Builds ready-to-send example requests from the spec: URL with example path and query values, headers, a body generated from the request schema (examples, defaults, enums and formats honoured) and the matching cURL command.",
    "បង្កើតឧទាហរណ៍សំណើដែលអាចផ្ញើបានពី spec៖ URL ជាមួយតម្លៃ path និង query ឧទាហរណ៍, header, body ពី schema សំណើ (គោរព example, default, enum និង format) និងពាក្យបញ្ជា cURL ត្រូវគ្នា។",
  ],
  use: [
    "Use it to get a realistic payload for a manual test or a documentation snippet without hand-writing JSON.",
    "ប្រើដើម្បីទទួលបាន payload ជាក់ស្តែងសម្រាប់ការសាកល្បងដោយដៃ ឬផ្នែកឯកសារ ដោយមិនចាំបាច់សរសេរ JSON ដោយដៃ។",
  ],
  kind: "generator",
  sensitive: true,
  options: [
    specInput(),
    pathOpt,
    methodOpt,
    boolOpt("useExamples", true, ["Use example / default values from the spec when present.", "ប្រើតម្លៃ example / default ពី spec ពេលមាន។"]),
  ],
  samples: [
    { input: PETSTORE3_YAML, options: { path: "/pets", method: "post" } },
    { input: ORDERS31_YAML, options: { useExamples: false } },
  ],
  limits: [
    "Authorization values are placeholders (<TOKEN>); regex `pattern` constraints are not synthesised.",
    "តម្លៃ Authorization ជា placeholder (<TOKEN>) ហើយ `pattern` regex មិនត្រូវបានបង្កើតទេ។",
  ],
  related: ["openapi-response-example-generator", "openapi-mock-data-generator", "openapi-test-case-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "json" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const n = toOas3(spec.doc, spec.version).doc;
    const base = serversOf(n)[0] ?? "https://api.example.com";
    const useExamples = opts.bool("useExamples", true);
    const list = findOps(n, (opts.str("path", "") ?? "").trim(), opts.str("method", "all") ?? "all").map((o) => {
      const val = (p: Obj) => exampleFromSchema(p.schema ?? {}, n, { useExamples }, String(p.name));
      const url =
        base.replace(/\/$/, "") +
        o.path.replace(/\{([^}]+)\}/g, (_, nm: string) =>
          encodeURIComponent(String(val(o.parameters.find((p) => p.in === "path" && p.name === nm) ?? {}))),
        );
      const query: Obj = {};
      for (const p of o.parameters.filter((x) => x.in === "query")) put(query, String(p.name), val(p));
      const headers: Obj = {};
      for (const p of o.parameters.filter((x) => x.in === "header")) put(headers, String(p.name), val(p));
      const rb = resolveObj(n, o.op.requestBody);
      const [mime, media] = rb ? (mediaEntries(rb.content)[0] ?? ["", {}]) : ["", {}];
      let body: unknown;
      if (mime) {
        headers["Content-Type"] = mime;
        body = mediaExample(n, media, { mode: "request", useExamples });
      }
      if ((Array.isArray(o.op.security) ? o.op.security.length : Array.isArray(n.security) ? n.security.length : 0) > 0)
        headers.Authorization = "Bearer <TOKEN>";
      const qs = Object.entries(query)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join("&");
      const full = url + (qs ? "?" + qs : "");
      const sq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
      const curl = [
        "curl",
        "-X",
        o.method.toUpperCase(),
        sq(full),
        ...Object.entries(headers).flatMap(([k, v]) => ["-H", sq(`${k}: ${String(v)}`)]),
        ...(body !== undefined ? ["-d", sq(typeof body === "string" ? body : JSON.stringify(body))] : []),
      ].join(" ");
      return { operation: `${o.method.toUpperCase()} ${o.path}`, url: full, query, headers, ...(body !== undefined ? { body } : {}), curl };
    });
    return jsonOut(list.length === 1 ? list[0] : list, "request-examples.json", { requests: list.length });
  }),
});

const responseExamples = defineTool({
  nameKh: "កម្មវិធីបង្កើតឧទាហរណ៍ការឆ្លើយតប OpenAPI",
  desc: [
    "Generates an example response body for every documented status code of the selected operations, honouring example, default, enum, format, min/max, allOf and oneOf; readOnly fields are kept and writeOnly fields dropped.",
    "បង្កើត body ឧទាហរណ៍នៃការឆ្លើយតបសម្រាប់គ្រប់កូដស្ថានភាពដែលបានចងក្រងនៃប្រតិបត្តិការដែលបានជ្រើស ដោយគោរព example, default, enum, format, min/max, allOf និង oneOf៖ រក្សាវាល readOnly ហើយលុបវាល writeOnly។",
  ],
  use: [
    "Use it to fill documentation, front-end fixtures or contract tests with responses that match the declared schema.",
    "ប្រើដើម្បីបំពេញឯកសារ fixture front-end ឬការសាកល្បង contract ដោយការឆ្លើយតបដែលត្រូវនឹង schema ដែលបានប្រកាស។",
  ],
  kind: "generator",
  options: [
    specInput(),
    pathOpt,
    methodOpt,
    textOpt("status", "", ["Only this status code (for example 200); empty = all.", "តែកូដស្ថានភាពនេះ (ឧទាហរណ៍ 200)៖ ទទេ = ទាំងអស់។"]),
  ],
  samples: [
    { input: PETSTORE3_YAML, options: { path: "/pets", method: "get" } },
    { input: ORDERS31_YAML, options: { status: "201" } },
  ],
  related: ["openapi-request-example-generator", "openapi-mock-data-generator", "openapi-documentation-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "json" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const n = toOas3(spec.doc, spec.version).doc;
    const status = (opts.str("status", "") ?? "").trim();
    const result: Obj = {};
    let count = 0;
    for (const o of findOps(n, (opts.str("path", "") ?? "").trim(), opts.str("method", "all") ?? "all")) {
      const per: Obj = {};
      for (const [code, r0] of Object.entries<any>(isObj(o.op.responses) ? o.op.responses : {})) {
        if (status && code !== status) continue;
        const r = resolveObj(n, r0) ?? {};
        const me = mediaEntries(r.content)[0];
        put(per, code, {
          description: String(r.description ?? ""),
          ...(me ? { contentType: me[0], body: mediaExample(n, me[1], { mode: "response" }) } : {}),
        });
        count++;
      }
      if (Object.keys(per).length) put(result, `${o.method.toUpperCase()} ${o.path}`, per);
    }
    if (!count) fail("NOT_FOUND", ["No response with that status code was found.", "រកមិនឃើញការឆ្លើយតបដែលមានកូដស្ថានភាពនោះទេ។"]);
    return jsonOut(result, "response-examples.json", { responses: count });
  }),
});

// ---------------------------------------------------------------- mock data

const mockData = defineTool({
  nameKh: "កម្មវិធីបង្កើតទិន្នន័យសាកល្បង OpenAPI",
  desc: [
    "Generates varied, seed-reproducible mock records from a component schema or from an operation's response: names, emails, dates, ids and numbers chosen from property names and formats within the declared limits.",
    "បង្កើតកំណត់ត្រាសាកល្បងចម្រុះ ដែលអាចផលិតឡើងវិញដោយ seed ពី schema ឬការឆ្លើយតបរបស់ប្រតិបត្តិការ៖ ឈ្មោះ អ៊ីមែល កាលបរិច្ឆេទ លេខសម្គាល់ និងលេខ ដោយជ្រើសតាមឈ្មោះ property និង format ក្នុងដែនកំណត់ដែលបានប្រកាស។",
  ],
  use: [
    "Use it to seed a front-end, a database fixture or a mock server with plausible data that still validates against the schema.",
    "ប្រើដើម្បីបំពេញ front-end fixture មូលដ្ឋានទិន្នន័យ ឬ mock server ដោយទិន្នន័យសមហេតុផលដែលនៅតែត្រឹមត្រូវតាម schema។",
  ],
  kind: "generator",
  options: [
    specInput(),
    textOpt("target", "", [
      "A schema name (Pet) or an operation as `GET /pets`; empty = first operation response.",
      "ឈ្មោះ schema (Pet) ឬប្រតិបត្តិការជា `GET /pets`៖ ទទេ = ការឆ្លើយតបនៃប្រតិបត្តិការដំបូង។",
    ]),
    numOpt("count", 3, 1, 100),
    numOpt("seed", 42, 0, 4294967295),
  ],
  samples: [
    { input: PETSTORE3_YAML, options: { target: "Pet" } },
    { input: ORDERS31_YAML, options: { target: "GET /orders", count: 2, seed: 7 } },
  ],
  limits: [
    "Values are plausible, not unique across records unless the schema forces it; `pattern` is not synthesised.",
    "តម្លៃសមហេតុផល ប៉ុន្តែមិនមានតែមួយក្នុងចំណោមកំណត់ត្រាទេ លុះត្រាតែ schema បង្ខំ ហើយ `pattern` មិនត្រូវបានបង្កើតទេ។",
  ],
  related: ["openapi-response-example-generator", "openapi-schema-inspector", "openapi-request-example-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "json" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const n = toOas3(spec.doc, spec.version).doc;
    const schemas = schemasOf(n, "3.0");
    let target = (opts.str("target", "") ?? "").trim();
    let schema: unknown;
    const m = /^(get|put|post|delete|options|head|patch|trace)\s+(\S+)$/i.exec(target);
    if (m) {
      const o = findOps(n, m[2], m[1].toLowerCase())[0];
      const code = Object.keys(isObj(o.op.responses) ? o.op.responses : {}).find((k) => /^2/.test(k));
      const r = code ? resolveObj(n, o.op.responses[code]) : null;
      const me = r ? mediaEntries(r.content)[0] : undefined;
      if (!me) fail("NOT_FOUND", ["That operation has no response body schema.", "ប្រតិបត្តិការនោះគ្មាន schema body ឆ្លើយតបទេ។"]);
      schema = me![1].schema ?? {};
    } else {
      if (!target) {
        const first = operations(n)
          .map((o) => {
            const c = Object.keys(isObj(o.op.responses) ? o.op.responses : {}).find((k) => /^2/.test(k));
            const r = c ? resolveObj(n, o.op.responses[c]) : null;
            return r ? mediaEntries(r.content)[0] : undefined;
          })
          .find(Boolean);
        schema = first?.[1].schema;
        target = "first response";
      } else {
        if (!own(schemas, target)) fail("NOT_FOUND", ['Schema "{name}" does not exist.', 'មិនមាន schema "{name}" ទេ។'], { name: target });
        schema = { $ref: `#/components/schemas/${target}` };
      }
      if (!schema) fail("NOT_FOUND", ["No schema found to mock.", "រកមិនឃើញ schema សម្រាប់បង្កើតទិន្នន័យសាកល្បងទេ។"]);
    }
    const r = rng(opts.int("seed", 42, 0, 4294967295));
    const count = opts.int("count", 3, 1, 100);
    const items = Array.from({ length: count }, () => exampleFromSchema(schema, n, { rng: r, useExamples: false, mode: "response" }));
    // array responses: flatten one level so that `count` records come out
    const flat = items.length && items.every(Array.isArray) ? items.flat() : items;
    return jsonOut(flat, "mock-data.json", { records: flat.length, seed: opts.int("seed", 42) });
  }),
});

// ---------------------------------------------------------------- documentation generator

const docGenerator = defineTool({
  nameKh: "កម្មវិធីបង្កើតឯកសារ OpenAPI",
  desc: [
    "Produces complete API documentation from a spec: contents list, authentication, per-endpoint parameter and body tables, generated request and response examples and optional cURL snippets, as Markdown or escaped static HTML.",
    "បង្កើតឯកសារ API ពេញលេញពី spec៖ មាតិកា, ការផ្ទៀងផ្ទាត់, តារាងប៉ារ៉ាម៉ែត្រ និង body ក្នុងមួយ endpoint, ឧទាហរណ៍សំណើ និងការឆ្លើយតបដែលបានបង្កើត និងកូដ cURL ជាជម្រើស ជា Markdown ឬ HTML ឋិតិវន្តដែល escape រួច។",
  ],
  use: [
    "Use it to publish a README or an internal handbook straight from the contract, with examples and cURL included.",
    "ប្រើដើម្បីផ្សព្វផ្សាយ README ឬសៀវភៅណែនាំផ្ទៃក្នុងដោយផ្ទាល់ពី contract រួមទាំងឧទាហរណ៍ និង cURL។",
  ],
  kind: "generator",
  options: [
    specInput(),
    selectOpt("format", ["markdown", "html"], "markdown", ["Documentation format.", "ទម្រង់ឯកសារ។"]),
    boolOpt("examples", true, ["Include generated request and response examples.", "រួមបញ្ចូលឧទាហរណ៍សំណើ និងការឆ្លើយតបដែលបានបង្កើត។"]),
    boolOpt("curl", true, [
      "Add a cURL example per endpoint (placeholders for secrets).",
      "បន្ថែមឧទាហរណ៍ cURL ក្នុងមួយ endpoint (placeholder សម្រាប់សម្ងាត់)។",
    ]),
  ],
  samples: [{ input: PETSTORE3_YAML }, { input: ORDERS31_YAML, options: { format: "html", curl: false } }],
  related: ["openapi-to-markdown-documentation", "openapi-to-html-documentation", "redoc-documentation-preview"],
  ui: { inputLanguage: "yaml", outputLanguage: "markdown" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const model = buildDocModel(spec.doc, spec.version, { examples: opts.bool("examples", true) });
    const meta = { endpoints: model.counts.endpoints, schemas: model.counts.schemas };
    if (opts.choice("format", ["markdown", "html"] as const, "markdown") === "html")
      return out(
        renderHtml(model, { style: "docs", examples: opts.bool("examples", true), curl: opts.bool("curl", true) }),
        "api-documentation.html",
        "text/html",
        meta,
      );
    return out(
      renderMarkdown(model, { examples: opts.bool("examples", true), curl: opts.bool("curl", true) }),
      "api-documentation.md",
      "text/markdown",
      meta,
    );
  }),
});

// ---------------------------------------------------------------- comparison

function deepDiff(a: unknown, b: unknown, path: string, out: string[], depth = 0): void {
  if (out.length >= 500 || depth > 40) return;
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  if (isObj(a) && isObj(b)) {
    for (const k of Object.keys(a)) {
      if (!own(b, k)) out.push(`- ${path}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`);
      else deepDiff(a[k], b[k], `${path}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`, out, depth + 1);
    }
    for (const k of Object.keys(b)) if (!own(a, k)) out.push(`+ ${path}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`);
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      if (i >= a.length) out.push(`+ ${path}/${i}`);
      else if (i >= b.length) out.push(`- ${path}/${i}`);
      else deepDiff(a[i], b[i], `${path}/${i}`, out, depth + 1);
    }
    return;
  }
  const s = (v: unknown) =>
    typeof v === "string" ? JSON.stringify(v.length > 60 ? v.slice(0, 57) + "..." : v) : JSON.stringify(v)?.slice(0, 80);
  out.push(`~ ${path}: ${s(a)} -> ${s(b)}`);
}

const comparison = defineTool({
  nameKh: "កម្មវិធីប្រៀបធៀបលក្ខណៈបច្ចេកទេស OpenAPI",
  desc: [
    "Compares two specs structurally: endpoints added or removed, then every changed, added or removed node with its JSON pointer. Swagger 2.0 input is normalised to OpenAPI 3 first so versions can be compared.",
    "ប្រៀបធៀប spec ពីរតាមរចនាសម្ព័ន្ធ៖ endpoint ដែលបានបន្ថែម ឬលុប បន្ទាប់មកថ្នាំងគ្រប់ដែលបានផ្លាស់ប្តូរ បន្ថែម ឬលុប ជាមួយ JSON pointer។ Swagger 2.0 ត្រូវបានធ្វើឲ្យស្តង់ដារទៅ OpenAPI 3 ជាមុនដើម្បីប្រៀបធៀបកំណែបាន។",
  ],
  use: [
    "Use it to review what changed between two drafts. For a verdict on client impact use the breaking change detector.",
    "ប្រើដើម្បីពិនិត្យអ្វីដែលផ្លាស់ប្តូររវាងសេចក្តីព្រាងពីរ។ សម្រាប់សេចក្តីសម្រេចអំពីផលប៉ះពាល់លើ client សូមប្រើកម្មវិធីរកការផ្លាស់ប្តូរដែលបំបែកភាពឆបគ្នា។",
  ],
  kind: "comparison",
  options: [
    specInput(["The original (old) specification.", "specification ដើម (ចាស់)។"]),
    OTHER_SPEC(["The changed (new) specification.", "specification ដែលបានផ្លាស់ប្តូរ (ថ្មី)។"]),
  ],
  samples: [
    { input: PETSTORE3_YAML, options: { other: PETSTORE3_NEXT_YAML } },
    { input: PETSTORE2_JSON, options: { other: PETSTORE3_YAML } },
  ],
  related: ["openapi-breaking-change-detector", "openapi-specification-merger", "openapi-formatter"],
  ui: { inputLanguage: "yaml", outputLanguage: "text" },
  run: ({ text, options }) => {
    const a = load(text || String(options.input ?? ""));
    const b = load(String(options.other ?? ""));
    const na = toOas3(a.doc, a.version).doc;
    const nb = toOas3(b.doc, b.version).doc;
    const opKey = (d: Obj) => new Set(operations(d).map((o) => `${o.method.toUpperCase()} ${o.path}`));
    const oa = opKey(na);
    const ob = opKey(nb);
    const L: string[] = [
      `Old: ${versionLabel(a.version)} ${String(na.info?.title)} v${String(na.info?.version)}`,
      `New: ${versionLabel(b.version)} ${String(nb.info?.title)} v${String(nb.info?.version)}`,
      "",
    ];
    const removed = [...oa].filter((x) => !ob.has(x));
    const added = [...ob].filter((x) => !oa.has(x));
    L.push(`Endpoints: ${added.length} added, ${removed.length} removed, ${[...oa].filter((x) => ob.has(x)).length} in both`);
    for (const x of added) L.push(`  + ${x}`);
    for (const x of removed) L.push(`  - ${x}`);
    const diffs: string[] = [];
    deepDiff(na, nb, "", diffs);
    L.push(
      "",
      `Differences (${diffs.length}${diffs.length >= 500 ? "+, truncated" : ""}):`,
      ...(diffs.length ? diffs : ["  none: the documents are equivalent."]),
    );
    return out(L.join("\n") + "\n", "openapi-comparison.txt", "text/plain", {
      endpointsAdded: added.length,
      endpointsRemoved: removed.length,
      differences: diffs.length,
    });
  },
});

// ---------------------------------------------------------------- breaking changes

const breaking = defineTool({
  nameKh: "កម្មវិធីរកការផ្លាស់ប្តូរដែលបំបែកភាពឆបគ្នា OpenAPI",
  desc: [
    "Classifies every change between an old and a new spec as breaking, non-breaking or deprecated: removed endpoints and methods, new required parameters, type narrowing, removed enum values, removed response fields, status code removals and authentication changes.",
    "ចាត់ថ្នាក់រាល់ការផ្លាស់ប្តូររវាង spec ចាស់ និងថ្មីជា បំបែក មិនបំបែក ឬលែងប្រើ៖ endpoint និង method ដែលបានលុប, ប៉ារ៉ាម៉ែត្រចាំបាច់ថ្មី, ការបង្រួមប្រភេទ, តម្លៃ enum ដែលបានលុប, វាលឆ្លើយតបដែលបានលុប, កូដស្ថានភាពដែលបានលុប និងការផ្លាស់ប្តូរការផ្ទៀងផ្ទាត់។",
  ],
  use: [
    "Use it as a release gate: a non-empty breaking list means existing clients can fail and the major version should change.",
    "ប្រើជាច្រកត្រួតពិនិត្យការចេញកំណែ៖ បញ្ជីបំបែកមិនទទេមានន័យថា client ដែលមានអាចបរាជ័យ ហើយគួរប្តូរកំណែធំ។",
  ],
  kind: "comparison",
  options: [
    specInput(["The previous (released) specification.", "specification មុន (ដែលបានចេញ)។"]),
    OTHER_SPEC(["The new specification to release.", "specification ថ្មីដែលត្រូវចេញ។"]),
    boolOpt("includeNonBreaking", true, ["Also list non-breaking changes.", "បង្ហាញការផ្លាស់ប្តូរមិនបំបែកផងដែរ។"]),
  ],
  samples: [
    { input: PETSTORE3_YAML, options: { other: PETSTORE3_NEXT_YAML } },
    {
      input: PETSTORE3_YAML,
      options: {
        other: PETSTORE3_YAML.replace("minLength: 1, maxLength: 40", "minLength: 1, maxLength: 20").replace(
          "{ type: integer, format: int64, example: 7 }",
          "{ type: string, example: x }",
        ),
        includeNonBreaking: false,
      },
    },
  ],
  limits: [
    "Rules are heuristic and follow common API-compat practice (request narrowing and response widening are breaking); review the verdict for your own compatibility policy.",
    "ច្បាប់ជា heuristic តាមការអនុវត្តទូទៅនៃភាពឆបគ្នា API (ការបង្រួមសំណើ និងពង្រីកការឆ្លើយតបគឺបំបែក)៖ សូមពិនិត្យសេចក្តីសម្រេចតាមគោលការណ៍ភាពឆបគ្នារបស់អ្នក។",
  ],
  related: ["openapi-specification-comparison", "openapi-linter", "openapi-validator"],
  ui: { inputLanguage: "yaml", outputLanguage: "text" },
  run: ({ text, options }) => {
    const a = load(text || String(options.input ?? ""));
    const b = load(String(options.other ?? ""));
    const all: Change[] = diffSpecs(a.doc, a.version, b.doc, b.version);
    const incl = options.includeNonBreaking !== false && options.includeNonBreaking !== "false";
    const count = (t: string) => all.filter((c) => c.type === t).length;
    const L = [
      `Verdict: ${count("breaking") ? "BREAKING CHANGES FOUND" : "no breaking changes"}  (${count("breaking")} breaking, ${count("non-breaking")} non-breaking, ${count("deprecated")} deprecated)`,
      "",
    ];
    for (const type of ["breaking", "deprecated", ...(incl ? ["non-breaking"] : [])] as const) {
      const list = all.filter((c) => c.type === type);
      if (!list.length) continue;
      L.push(`${type.toUpperCase()} (${list.length})`);
      for (const c of list) L.push(`  [${c.rule}] ${c.message}`, `      at ${c.location || "/"}`);
      L.push("");
    }
    if (!all.length) L.push("The two specifications are compatible and identical for every checked rule.");
    return out(L.join("\n") + "\n", "openapi-breaking-changes.txt", "text/plain", {
      verdict: count("breaking") ? "breaking" : "compatible",
      breaking: count("breaking"),
      nonBreaking: count("non-breaking"),
      deprecated: count("deprecated"),
    });
  },
});

// ---------------------------------------------------------------- merger

const merger = defineTool({
  nameKh: "កម្មវិធីបញ្ចូលលក្ខណៈបច្ចេកទេស OpenAPI",
  desc: [
    "Merges two specs into one: paths and methods, components, tags, servers and security. Name clashes are reported, or resolved by keeping the first, keeping the second, or renaming the second's components with a prefix and rewriting its $refs.",
    "បញ្ចូល spec ពីរជាមួយ៖ path និង method, components, tag, server និង security។ ការជាន់ឈ្មោះត្រូវបានរាយការណ៍ ឬដោះស្រាយដោយរក្សាមួយទីមួយ ទីពីរ ឬប្តូរឈ្មោះ component នៃទីពីរដោយបុព្វបទ ហើយសរសេរ $ref ឡើងវិញ។",
  ],
  use: [
    "Use it to combine microservice specs into one gateway document or to add a module spec to a main API.",
    "ប្រើដើម្បីបញ្ចូល spec នៃ microservice ជាឯកសារ gateway តែមួយ ឬបន្ថែម spec ម៉ូឌុលទៅ API មេ។",
  ],
  kind: "builder",
  options: [
    specInput(["The first (base) specification; its info wins.", "specification ទីមួយ (មូលដ្ឋាន) ហើយ info របស់វាត្រូវបានប្រើ។"]),
    OTHER_SPEC(["The second specification to merge in.", "specification ទីពីរដែលត្រូវបញ្ចូល។"]),
    selectOpt("conflict", ["error", "first", "second", "rename"], "error", [
      "What to do when the same name or operation differs: error, keep first, keep second, or rename the second's components.",
      "ធ្វើអ្វីពេលឈ្មោះ ឬប្រតិបត្តិការដូចគ្នាខុសគ្នា៖ error, រក្សាទីមួយ, រក្សាទីពីរ ឬប្តូរឈ្មោះ component ទីពីរ។",
    ]),
    textOpt("prefix", "Second", [
      "Prefix for renamed components (conflict = rename).",
      "បុព្វបទសម្រាប់ component ដែលប្តូរឈ្មោះ (conflict = rename)។",
    ]),
    textOpt("title", "", ["Title of the merged API (empty keeps the first one).", "ចំណងជើង API ដែលបានបញ្ចូល (ទទេ = រក្សាទីមួយ)។"]),
    OUT_FMT,
    INDENT,
  ],
  samples: [
    {
      input: PETSTORE3_YAML,
      options: {
        other:
          "openapi: 3.0.3\ninfo: { title: Owners, version: 1.0.0 }\npaths:\n  /owners:\n    get:\n      operationId: listOwners\n      tags: [owners]\n      responses:\n        '200':\n          description: Owners\n          content:\n            application/json:\n              schema:\n                type: array\n                items: { $ref: '#/components/schemas/Owner' }\ncomponents:\n  schemas:\n    Owner: { type: object, properties: { name: { type: string } } }\n",
        title: "Pet Store + Owners",
      },
    },
    { input: PETSTORE3_YAML, options: { other: PETSTORE3_NEXT_YAML, conflict: "rename", prefix: "V2", outputFormat: "json" } },
  ],
  related: ["openapi-specification-splitter", "openapi-reference-bundler", "openapi-specification-comparison"],
  ui: { inputLanguage: "yaml", outputLanguage: "yaml" },
  run: ({ text, options }) => {
    const a = load(text || String(options.input ?? ""));
    const b = load(String(options.other ?? ""));
    const conflict = (["error", "first", "second", "rename"].includes(String(options.conflict)) ? String(options.conflict) : "error") as
      "error" | "first" | "second" | "rename";
    const r = mergeSpecs(a.doc, a.version, b.doc, b.version, {
      conflict,
      prefix: String(options.prefix ?? "Second") || "Second",
      title: String(options.title ?? ""),
    });
    const fmt: OutFormat = options.outputFormat === "json" ? "json" : options.outputFormat === "yaml" ? "yaml" : a.format;
    const notes = noteBlock([...r.conflicts.map((c) => `conflict: ${c}`), ...r.renamed.map((c) => `renamed: ${c}`), ...r.warnings], fmt);
    const indent = typeof options.indent === "number" ? options.indent : 2;
    return out(notes + serialize(r.doc, fmt, indent), `openapi-merged.${fmt}`, fmt === "json" ? "application/json" : "application/yaml", {
      paths: Object.keys(r.doc.paths ?? {}).length,
      conflicts: r.conflicts.length,
      renamed: r.renamed.length,
    });
  },
});

// ---------------------------------------------------------------- splitter

const splitter = defineTool({
  nameKh: "កម្មវិធីបំបែកលក្ខណៈបច្ចេកទេស OpenAPI",
  desc: [
    "Splits one large spec into a multi-file layout: a root openapi file, one file per path in paths/, and one file per schema, parameter, response and request body in components/, with every $ref rewritten as a relative file reference.",
    "បំបែក spec ធំមួយជាប្លង់ច្រើនឯកសារ៖ ឯកសារ openapi ឫស, ឯកសារមួយក្នុងមួយ path ក្នុង paths/ និងឯកសារមួយក្នុងមួយ schema, parameter, response និង request body ក្នុង components/ ដោយ $ref ទាំងអស់ត្រូវបានសរសេរជាយោងឯកសារទាក់ទង។",
  ],
  use: [
    "Use it to make a big contract reviewable in pull requests; the bundler turns the files back into a single document.",
    "ប្រើដើម្បីធ្វើឲ្យ contract ធំអាចពិនិត្យបានក្នុង pull request៖ bundler បំប្លែងឯកសារត្រឡប់ជាឯកសារតែមួយ។",
  ],
  kind: "converter",
  options: [
    specInput(),
    selectOpt("fileFormat", ["yaml", "json"], "yaml", ["Format of the produced files.", "ទម្រង់នៃឯកសារដែលបានបង្កើត។"]),
    INDENT,
  ],
  samples: [{ input: PETSTORE3_YAML }, { input: PETSTORE2_JSON, options: { fileFormat: "json", indent: 4 } }],
  limits: [
    "Output is one text with `----- file: name -----` separators (no ZIP). Components with names that are not file-safe stay in the root.",
    "លទ្ធផលជាអត្ថបទតែមួយដែលមានសញ្ញាបំបែក `----- file: name -----` (គ្មាន ZIP)។ Component ដែលឈ្មោះមិនសុវត្ថិភាពសម្រាប់ឯកសារនៅក្នុងឫស។",
  ],
  related: ["openapi-reference-bundler", "openapi-specification-merger", "openapi-reference-resolver"],
  ui: { inputLanguage: "yaml", outputLanguage: "text" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const fmt = opts.choice("fileFormat", ["yaml", "json"] as const, "yaml");
    const r = splitSpec(spec.doc, fmt);
    const indent = opts.int("indent", 2, 1, 8);
    const body = writeBundle(r.docs.map((d) => ({ path: d.path, content: serialize(d.doc, fmt, indent) })));
    return out(body, "openapi-split.txt", "text/plain", { files: r.docs.length, warnings: r.warnings.length });
  }),
});

// ---------------------------------------------------------------- reference resolver

const resolver = defineTool({
  nameKh: "កម្មវិធីដោះស្រាយ Reference OpenAPI",
  desc: [
    "Inlines every local $ref so the document (or one referenced node) becomes self-contained. Circular references are detected and left as $ref markers, external references are listed but never fetched, and missing targets are reported.",
    "ដាក់ $ref ក្នុងស្រុកទាំងអស់ចូលក្នុងខ្លួន ដើម្បីឲ្យឯកសារ (ឬថ្នាំងមួយ) ដំណើរការដោយខ្លួនឯង។ ការយោងវិលត្រូវបានរកឃើញ ហើយទុកជាសញ្ញា $ref ការយោងខាងក្រៅត្រូវបានរាយ ប៉ុន្តែមិនត្រូវបានទាញយកទេ ហើយគោលដៅដែលបាត់ត្រូវបានរាយការណ៍។",
  ],
  use: [
    "Use it to feed tools that cannot follow $ref, or to see the full shape of a request or response in one place.",
    "ប្រើដើម្បីផ្តល់ឲ្យឧបករណ៍ដែលមិនអាចតាម $ref ឬមើលរូបរាងពេញលេញនៃសំណើ ឬការឆ្លើយតបក្នុងកន្លែងតែមួយ។",
  ],
  kind: "converter",
  options: [
    specInput(),
    textOpt("pointer", "", [
      "Resolve only this node, for example #/components/schemas/Order (empty = whole document).",
      "ដោះស្រាយតែថ្នាំងនេះ ឧទាហរណ៍ #/components/schemas/Order (ទទេ = ឯកសារទាំងមូល)។",
    ]),
    boolOpt("dropComponents", false, [
      "Remove components/definitions from the result when everything is inlined.",
      "លុប components/definitions ពីលទ្ធផលពេលអ្វីៗត្រូវបាន inline។",
    ]),
    OUT_FMT,
    INDENT,
  ],
  samples: [
    { input: PETSTORE3_YAML, options: { dropComponents: true } },
    { input: ORDERS31_YAML, options: { pointer: "#/components/schemas/Order", outputFormat: "json" } },
  ],
  limits: [
    "Circular references cannot be fully inlined: they stay as `$ref` markers and are listed in the result.",
    "ការយោងវិលមិនអាច inline ពេញលេញបានទេ៖ វានៅជាសញ្ញា `$ref` ហើយត្រូវបានរាយក្នុងលទ្ធផល។",
  ],
  related: ["openapi-reference-bundler", "openapi-specification-splitter", "openapi-validator"],
  ui: { inputLanguage: "yaml", outputLanguage: "yaml" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const pointer = (opts.str("pointer", "") ?? "").trim();
    let node: unknown = spec.doc;
    if (pointer) {
      node = resolveLocal(spec.doc, pointer);
      if (node === undefined) fail("NOT_FOUND", ["Pointer {p} does not exist.", "pointer {p} មិនមានទេ។"], { p: pointer });
    }
    const r = dereference(spec.doc, node);
    let doc = r.doc;
    if (!pointer && opts.bool("dropComponents") && isObj(doc)) {
      if (!r.circular.length) {
        delete doc.definitions;
        if (isObj(doc.components)) {
          delete doc.components.schemas;
          delete doc.components.parameters;
          delete doc.components.responses;
          delete doc.components.requestBodies;
          if (!Object.keys(doc.components).length) delete doc.components;
        }
      }
    }
    if (!isObj(doc)) doc = { value: doc };
    const notes = [
      r.circular.length ? `circular refs kept as markers: ${r.circular.join(", ")}` : "",
      r.external.length ? `external refs not fetched: ${r.external.join(", ")}` : "",
      r.missing.length ? `missing targets: ${r.missing.join(", ")}` : "",
    ].filter(Boolean);
    const f = opts.choice("outputFormat", ["same", "yaml", "json"] as const, "same");
    const fmt: OutFormat = f === "same" ? spec.format : f;
    return out(
      noteBlock(notes, fmt) + serialize(doc, fmt, opts.int("indent", 2, 1, 8)),
      `openapi-resolved.${fmt}`,
      fmt === "json" ? "application/json" : "application/yaml",
      { resolved: r.resolved, circular: r.circular.length, external: r.external.length, missing: r.missing.length },
    );
  }),
});

// ---------------------------------------------------------------- reference bundler

const SPLIT_SAMPLE_ROOT = `openapi: 3.0.3
info: { title: Split API, version: 1.0.0 }
paths:
  /pets:
    $ref: ./paths/pets.yaml
components:
  schemas:
    Pet:
      $ref: ./components/schemas/Pet.yaml
`;
const bundler = defineTool({
  nameKh: "កម្មវិធីវេចខ្ចប់ Reference OpenAPI",
  desc: [
    "Bundles a multi-file spec (pasted as `----- file: name -----` sections) into one document: relative file $refs are resolved from the pasted files, component files are hoisted into components, other fragments are inlined. Remote URLs are never fetched.",
    "វេចខ្ចប់ spec ច្រើនឯកសារ (បិទភ្ជាប់ជាផ្នែក `----- file: name -----`) ជាឯកសារតែមួយ៖ $ref ឯកសារទាក់ទងត្រូវបានដោះស្រាយពីឯកសារដែលបានបិទភ្ជាប់ ឯកសារ component ត្រូវបានលើកចូល components ហើយបំណែកផ្សេងទៀតត្រូវបាន inline។ URL ពីចម្ងាយមិនត្រូវបានទាញយកទេ។",
  ],
  use: [
    "Use it to turn the output of the splitter, or a repository layout you paste, back into a single publishable file.",
    "ប្រើដើម្បីបំប្លែងលទ្ធផលរបស់ splitter ឬប្លង់ repository ដែលអ្នកបិទភ្ជាប់ ត្រឡប់ជាឯកសារតែមួយដែលអាចផ្សព្វផ្សាយបាន។",
  ],
  kind: "converter",
  options: [
    specInput([
      "Files separated by `----- file: path -----` lines (the root file is detected by its `openapi:` key).",
      "ឯកសារបំបែកដោយបន្ទាត់ `----- file: path -----` (ឯកសារឫសត្រូវបានរកឃើញតាម key `openapi:`)។",
    ]),
    textOpt("root", "", ["Path of the root file (empty = auto-detect).", "path នៃឯកសារឫស (ទទេ = រកឃើញដោយស្វ័យប្រវត្តិ)។"]),
    OUT_FMT,
    INDENT,
  ],
  samples: [
    {
      input: `----- file: openapi.yaml -----\n${SPLIT_SAMPLE_ROOT}----- file: paths/pets.yaml -----\nget:\n  operationId: listPets\n  responses:\n    "200":\n      description: ok\n      content:\n        application/json:\n          schema:\n            type: array\n            items:\n              $ref: ../components/schemas/Pet.yaml\n----- file: components/schemas/Pet.yaml -----\ntype: object\nproperties:\n  name: { type: string }\n`,
    },
    {
      input: `----- file: main.json -----\n{"openapi":"3.0.3","info":{"title":"B","version":"1"},"paths":{"/x":{"$ref":"./x.json"},"/y":{"$ref":"https://example.com/y.json"}}}\n----- file: x.json -----\n{"get":{"responses":{"200":{"description":"ok"}}}}\n`,
      options: { outputFormat: "json" },
    },
  ],
  limits: [
    "Only the files you paste are used; URLs and files that are not pasted are reported as unresolved and left as $ref.",
    "ប្រើតែឯកសារដែលអ្នកបិទភ្ជាប់ប៉ុណ្ណោះ៖ URL និងឯកសារដែលមិនបានបិទភ្ជាប់ត្រូវបានរាយការណ៍ថាមិនបានដោះស្រាយ ហើយទុកជា $ref។",
  ],
  related: ["openapi-specification-splitter", "openapi-reference-resolver", "openapi-specification-merger"],
  ui: { inputLanguage: "text", outputLanguage: "yaml" },
  run: fromText((text, opts) => {
    const r = bundleSpec(text, opts.str("root", "") || undefined);
    const f = opts.choice("outputFormat", ["same", "yaml", "json"] as const, "same");
    const fmt: OutFormat = f === "same" ? (/^\s*\{/.test(text.replace(/^-{5} file:.*\n/, "")) ? "json" : "yaml") : f;
    const notes = [
      r.unresolved.length ? `unresolved: ${r.unresolved.join(", ")}` : "",
      r.hoisted.length ? `hoisted: ${r.hoisted.join(", ")}` : "",
    ].filter(Boolean);
    return out(
      noteBlock(notes, fmt) + serialize(r.doc, fmt, opts.int("indent", 2, 1, 8)),
      `openapi-bundled.${fmt}`,
      fmt === "json" ? "application/json" : "application/yaml",
      { files: r.files, hoisted: r.hoisted.length, inlined: r.inlined, unresolved: r.unresolved.length },
    );
  }),
});

// ---------------------------------------------------------------- security scheme generator

const securityGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត Security Scheme OpenAPI",
  desc: [
    "Generates the securitySchemes entry (and matching global security requirement) for API keys in header, query or cookie, HTTP basic or bearer (JWT), OAuth 2.0 flows, OpenID Connect and mutual TLS, in Swagger 2.0, OpenAPI 3.0 or 3.1.",
    "បង្កើត securitySchemes (និងតម្រូវការ security សកលដែលត្រូវគ្នា) សម្រាប់ API key ក្នុង header query ឬ cookie, HTTP basic ឬ bearer (JWT), ចរន្ត OAuth 2.0, OpenID Connect និង mutual TLS ក្នុង Swagger 2.0, OpenAPI 3.0 ឬ 3.1។",
  ],
  use: [
    "Use it to add correct authentication blocks without memorising the differences between versions.",
    "ប្រើដើម្បីបន្ថែមប្លុកការផ្ទៀងផ្ទាត់ត្រឹមត្រូវ ដោយមិនចាំបាច់ចងចាំភាពខុសគ្នារវាងកំណែ។",
  ],
  kind: "builder",
  sensitive: true,
  options: [
    {
      name: "input",
      type: "textarea",
      default: "read: Read access\nwrite: Write access",
      desc: ["OAuth scopes, one `name: description` per line (OAuth only).", "OAuth scope មួយបន្ទាត់មួយ `ឈ្មោះ: ការពណ៌នា` (សម្រាប់ OAuth ប៉ុណ្ណោះ)។"],
    },
    selectOpt("kind", SCHEME_KINDS, "http-bearer", ["Kind of authentication.", "ប្រភេទនៃការផ្ទៀងផ្ទាត់។"]),
    textOpt("schemeName", "main", ["Key of the scheme under securitySchemes.", "key នៃ scheme ក្រោម securitySchemes។"]),
    textOpt("name", "", [
      "Header / query / cookie name for API keys (default per kind).",
      "ឈ្មោះ header / query / cookie សម្រាប់ API key (លំនាំដើមតាមប្រភេទ)។",
    ]),
    textOpt("authUrl", "https://auth.example.com/authorize", ["OAuth authorization URL.", "URL ការអនុញ្ញាត OAuth។"]),
    textOpt("tokenUrl", "https://auth.example.com/token", ["OAuth token URL.", "URL token OAuth។"]),
    selectOpt("targetVersion", ["3.0", "3.1", "2.0"], "3.0", ["Specification version of the output.", "កំណែ specification នៃលទ្ធផល។"]),
    boolOpt("applyGlobally", true, ["Add a global `security` requirement.", "បន្ថែមតម្រូវការ `security` សកល។"]),
    selectOpt("outputFormat", ["yaml", "json"], "yaml", ["Output format.", "ទម្រង់លទ្ធផល។"]),
    INDENT,
  ],
  samples: [
    { input: "", options: { kind: "http-bearer" } },
    {
      input: "orders:read: Read orders\norders:write: Create orders",
      options: { kind: "oauth2-authorization-code", targetVersion: "2.0", outputFormat: "json", schemeName: "oauth" },
    },
  ],
  limits: [
    "Only the declaration is generated: no tokens or secrets are created. Swagger 2.0 cannot express bearer, OpenID Connect, mutual TLS or cookie keys; they are converted or reported.",
    "បង្កើតតែការប្រកាស៖ គ្មាន token ឬសម្ងាត់ត្រូវបានបង្កើតទេ។ Swagger 2.0 មិនអាចបង្ហាញ bearer, OpenID Connect, mutual TLS ឬ cookie key បានទេ ដូច្នេះវាត្រូវបានបំប្លែង ឬរាយការណ៍។",
  ],
  related: ["openapi-generator", "openapi-editor", "openapi-validator"],
  ui: { outputLanguage: "yaml" },
  run: fromBoth((text, opts) => {
    const scopes: Record<string, string> = {};
    for (const line of text.split(/\r?\n/)) {
      const m = /^\s*([^:\s][^:]*(?::[^:\s][^:]*)*?)\s*:\s+(.+)$/.exec(line) ?? /^\s*(\S+)\s*$/.exec(line);
      if (m) put(scopes, m[1].trim(), (m[2] ?? m[1]).trim());
    }
    const kind = opts.str("kind", "http-bearer", false, SCHEME_KINDS) ?? "http-bearer";
    const name = opts.str("schemeName", "main", false, null, 60) ?? "main";
    const scheme = securitySchemeObject(kind, {
      name: opts.str("name", "") || undefined,
      authUrl: opts.str("authUrl", "") || undefined,
      tokenUrl: opts.str("tokenUrl", "") || undefined,
      scopes: Object.keys(scopes).length ? scopes : undefined,
    });
    const target = opts.choice("targetVersion", ["3.0", "3.1", "2.0"] as const, "3.0");
    const base: Obj = {
      openapi: "3.0.3",
      info: { title: "Security", version: "1.0.0" },
      paths: {},
      components: { securitySchemes: { [name]: scheme } },
    };
    if (opts.bool("applyGlobally", true))
      base.security = [
        { [name]: kind.startsWith("oauth2") ? Object.keys(scheme.flows ? (Object.values<any>(scheme.flows)[0]?.scopes ?? {}) : {}) : [] },
      ];
    const r = target === "3.0" ? { doc: base, warnings: [] as string[] } : convertVersion(base, "3.0", target);
    const key = target === "2.0" ? "securityDefinitions" : "components";
    const piece: Obj =
      target === "2.0"
        ? { securityDefinitions: r.doc.securityDefinitions ?? {} }
        : { components: { securitySchemes: r.doc.components?.securitySchemes ?? {} } };
    if (r.doc.security) piece.security = r.doc.security;
    const fmt: OutFormat = opts.choice("outputFormat", ["yaml", "json"] as const, "yaml");
    return out(
      noteBlock(r.warnings, fmt) + serialize(piece, fmt, opts.int("indent", 2, 1, 8)),
      `security-scheme.${fmt}`,
      fmt === "json" ? "application/json" : "application/yaml",
      { kind, version: target, section: key },
    );
  }),
});

export const OPENAPI_TOOLS_A: ApiToolMap = {
  "openapi-editor": editor,
  "openapi-viewer": viewer,
  "openapi-generator": generator,
  "openapi-validator": validator,
  "openapi-formatter": formatter,
  "openapi-linter": linter,
  "openapi-schema-inspector": schemaInspector,
  "openapi-endpoint-extractor": endpointExtractor,
  "openapi-request-example-generator": requestExamples,
  "openapi-response-example-generator": responseExamples,
  "openapi-mock-data-generator": mockData,
  "openapi-documentation-generator": docGenerator,
  "openapi-specification-comparison": comparison,
  "openapi-breaking-change-detector": breaking,
  "openapi-specification-merger": merger,
  "openapi-specification-splitter": splitter,
  "openapi-reference-resolver": resolver,
  "openapi-reference-bundler": bundler,
  "openapi-security-scheme-generator": securityGen,
};
