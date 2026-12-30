/* eslint-disable @typescript-eslint/no-explicit-any */
/* OpenAPI tools, part B: code generation, JSON/YAML, version conversion, previews, Postman and JSON Schema exchange, documentation exports. */
import {
  canonicalize,
  collectRefs,
  isObj,
  parseDocument,
  refName,
  rewriteRefs,
  schemasOf,
  operations,
  mediaEntries,
  resolveObj,
  serialize,
  type Obj,
  type OutFormat,
} from "../core/openapi";
import { convertVersion, jsonSchemaToOpenApiSchema, openApiSchemaToJsonSchema, swagger2ToOas3, toOas3 } from "../core/openapi-convert";
import { PREVIEW_NOTE, buildDocModel, renderHtml, renderMarkdown } from "../core/openapi-docs";
import {
  collectionJson,
  collectionToOpenApi,
  generateClient,
  generateStub,
  generateTestCases,
  openApiToCollection,
} from "../core/openapi-gen";
import { boolOpt, defineTool, fail, fromText, jsonOut, numOpt, out, selectOpt, textOpt, type ApiToolMap } from "../core/spec";
import { INDENT, OUT_FMT, load, noteBlock, specInput, versionLabel } from "./openapi-kit";
import { JSON_SCHEMA_SAMPLE, ORDERS31_YAML, PETSTORE2_JSON, PETSTORE3_YAML, POSTMAN_COLLECTION } from "./openapi-samples";

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const put = (o: Obj, k: string, v: unknown): void => {
  Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
};

// ---------------------------------------------------------------- SDK / stubs / tests

const SDK_LANGS = ["typescript", "java", "python"] as const;
const sdk = defineTool({
  nameKh: "កម្មវិធីបង្កើត Client SDK OpenAPI",
  desc: [
    "Generates a compact, dependency-light client from the spec: TypeScript (fetch, with types for every schema), Java (java.net.http, Java 11+) or Python (requests). One method per operation, path parameters encoded, query and header parameters handled, bearer token passed at runtime.",
    "បង្កើត client តូចមានភាពអាស្រ័យតិចពី spec៖ TypeScript (fetch ជាមួយប្រភេទសម្រាប់គ្រប់ schema), Java (java.net.http, Java 11+) ឬ Python (requests)។ method មួយក្នុងមួយប្រតិបត្តិការ ជាមួយ path parameter ដែលអ៊ិនកូដ ប៉ារ៉ាម៉ែត្រ query និង header និង bearer token ដែលបញ្ជូនពេលដំណើរការ។",
  ],
  use: [
    "Use it for quick internal integrations and prototypes when a full generator such as openapi-generator is too heavy.",
    "ប្រើសម្រាប់ការរួមបញ្ចូលផ្ទៃក្នុងរហ័ស និង prototype ពេលឧបករណ៍បង្កើតពេញលេញដូចជា openapi-generator ធ្ងន់ពេក។",
  ],
  kind: "generator",
  sensitive: true,
  options: [
    specInput(),
    selectOpt("language", SDK_LANGS, "typescript", ["Target language.", "ភាសាគោលដៅ។"]),
    textOpt("className", "ApiClient", ["Name of the generated client class.", "ឈ្មោះ class client ដែលបានបង្កើត។"]),
    textOpt("baseUrl", "", ["Default base URL (empty = first server of the spec).", "URL មូលដ្ឋានលំនាំដើម (ទទេ = server ទីមួយនៃ spec)។"]),
  ],
  samples: [{ input: PETSTORE3_YAML }, { input: PETSTORE2_JSON, options: { language: "python", className: "PetClient" } }],
  limits: [
    "Compact by design: no retries, no pagination helpers, Java returns the raw response text. Names are sanitised; non-JSON bodies are passed through as given.",
    "តូចដោយចេតនា៖ គ្មាន retry គ្មាន pagination helper ហើយ Java ត្រឡប់អត្ថបទឆ្លើយតបដើម។ ឈ្មោះត្រូវបានសម្អាត ហើយ body មិនមែន JSON ត្រូវបានបញ្ជូនដូចដែលបានផ្តល់។",
  ],
  verify: { label: ["Syntax check (TypeScript)", "ពិនិត្យវាក្យសម្ព័ន្ធ (TypeScript)"], command: "npx tsc --noEmit --lib es2022,dom client.ts" },
  related: ["openapi-server-stub-generator", "openapi-test-case-generator", "openapi-to-postman-collection"],
  ui: { inputLanguage: "yaml", outputLanguage: "code" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const n = toOas3(spec.doc, spec.version).doc;
    const lang = opts.choice("language", SDK_LANGS, "typescript");
    const code = generateClient(n, lang, {
      className: opts.str("className", "ApiClient", false, null, 80) ?? "ApiClient",
      baseUrl: opts.str("baseUrl", "") || undefined,
    });
    return out(code, `client.${lang === "typescript" ? "ts" : lang === "java" ? "java" : "py"}`, "text/plain", {
      operations: operations(n).length,
      language: lang,
    });
  }),
});

const STUBS = ["spring", "express", "fastapi"] as const;
const stubGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត Server Stub OpenAPI",
  desc: [
    "Generates a runnable server skeleton from the spec: Spring Boot controllers with record DTOs, an Express router, or a FastAPI app with Pydantic models. Routes, parameters and required-input checks are wired; responses return the examples from the spec.",
    "បង្កើតគ្រោង server ដែលដំណើរការបានពី spec៖ controller Spring Boot ជាមួយ record DTO, router Express ឬកម្មវិធី FastAPI ជាមួយម៉ូដែល Pydantic។ route ប៉ារ៉ាម៉ែត្រ និងការពិនិត្យ input ចាំបាច់ត្រូវបានភ្ជាប់ ហើយការឆ្លើយតបត្រឡប់ឧទាហរណ៍ពី spec។",
  ],
  use: [
    "Use it to unblock front-end work with a contract-accurate fake backend, or as the starting point of a design-first implementation.",
    "ប្រើដើម្បីដោះសោការងារ front-end ដោយ backend ក្លែងត្រឹមត្រូវតាម contract ឬជាចំណុចចាប់ផ្តើមនៃការអនុវត្តដោយចាប់ពីការរចនា។",
  ],
  kind: "generator",
  options: [
    specInput(),
    selectOpt("framework", STUBS, "express", ["Target framework.", "framework គោលដៅ។"]),
    textOpt("package", "com.example.api", ["Java package (Spring only).", "package Java (សម្រាប់ Spring ប៉ុណ្ណោះ)។"]),
  ],
  samples: [{ input: PETSTORE3_YAML }, { input: PETSTORE3_YAML, options: { framework: "spring", package: "com.petstore.api" } }],
  limits: [
    "Stubs contain no business logic, authentication enforcement or database. Spring output is several files separated by `----- file: name -----` lines.",
    "Stub គ្មាន business logic ការអនុវត្តការផ្ទៀងផ្ទាត់ ឬមូលដ្ឋានទិន្នន័យទេ។ លទ្ធផល Spring ជាឯកសារច្រើនបំបែកដោយបន្ទាត់ `----- file: name -----`។",
  ],
  related: ["openapi-client-sdk-generator", "openapi-mock-data-generator", "openapi-test-case-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "code" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const n = toOas3(spec.doc, spec.version).doc;
    const kind = opts.choice("framework", STUBS, "express");
    const code = generateStub(n, kind, { pkg: opts.str("package", "com.example.api", false, null, 120) ?? undefined });
    return out(code, kind === "express" ? "routes.js" : kind === "fastapi" ? "main.py" : "spring-stub.txt", "text/plain", {
      operations: operations(n).length,
      framework: kind,
    });
  }),
});

const testCases = defineTool({
  nameKh: "កម្មវិធីបង្កើតករណីសាកល្បង OpenAPI",
  desc: [
    "Derives a test plan from the spec: a happy path per operation plus negative cases (missing required query, header or body field, wrong types, malformed JSON), boundary cases from min/max/length and enum limits, unknown ids and authentication cases, each with a concrete request and the expected status.",
    "បង្កើតផែនការសាកល្បងពី spec៖ ផ្លូវជោគជ័យមួយក្នុងមួយប្រតិបត្តិការ បូកករណីអវិជ្ជមាន (query header ឬវាល body ចាំបាច់ដែលបាត់, ប្រភេទខុស, JSON មិនត្រឹមត្រូវ), ករណីព្រំដែនពី min/max/length និង enum, id មិនស្គាល់ និងករណីការផ្ទៀងផ្ទាត់ ដោយមានសំណើជាក់លាក់ និងស្ថានភាពរំពឹងទុក។",
  ],
  use: [
    "Use it to get a systematic checklist or a data-driven input for your test framework, before writing the test code.",
    "ប្រើដើម្បីទទួលបានបញ្ជីផ្ទៀងផ្ទាត់ជាប្រព័ន្ធ ឬ input ដែលជំរុញដោយទិន្នន័យសម្រាប់ test framework មុនសរសេរកូដសាកល្បង។",
  ],
  kind: "generator",
  options: [
    specInput(),
    selectOpt("format", ["markdown", "json", "csv"], "markdown", ["Output format.", "ទម្រង់លទ្ធផល។"]),
    numOpt("maxCases", 200, 1, 2000, ["Maximum number of cases to emit.", "ចំនួនករណីអតិបរមាដែលត្រូវបង្កើត។"]),
  ],
  samples: [{ input: PETSTORE3_YAML }, { input: ORDERS31_YAML, options: { format: "json", maxCases: 10 } }],
  limits: [
    "Expected statuses come from the documented responses (400/422/401/404 when declared, else the common default); the plan does not call the API.",
    "ស្ថានភាពរំពឹងទុកមកពីការឆ្លើយតបដែលបានចងក្រង (400/422/401/404 ពេលប្រកាស បើមិនដូច្នោះប្រើលំនាំដើមទូទៅ) ហើយផែនការមិនហៅ API ទេ។",
  ],
  related: ["openapi-request-example-generator", "openapi-client-sdk-generator", "openapi-endpoint-extractor"],
  ui: { inputLanguage: "yaml", outputLanguage: "markdown" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const n = toOas3(spec.doc, spec.version).doc;
    const all = generateTestCases(n);
    const cases = all.slice(0, opts.int("maxCases", 200, 1, 2000));
    const meta = { cases: cases.length, total: all.length };
    const format = opts.choice("format", ["markdown", "json", "csv"] as const, "markdown");
    if (format === "json") return jsonOut(cases, "test-cases.json", meta);
    const reqText = (c: (typeof cases)[number]) =>
      `${c.request.method} ${c.request.path}${
        c.request.query && Object.keys(c.request.query).length
          ? "?" +
            Object.entries(c.request.query)
              .map(([k, v]) => `${k}=${String(v)}`)
              .join("&")
          : ""
      }${c.request.body !== undefined ? " body=" + JSON.stringify(c.request.body) : ""}`;
    if (format === "csv") {
      const cell = (s: string) => {
        const t = /^[=+\-@]/.test(s) ? "'" + s : s;
        return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
      };
      return out(
        [
          "id,operation,type,name,request,expected",
          ...cases.map((c) => [c.id, c.operation, c.type, c.name, reqText(c), c.expectStatus].map(cell).join(",")),
        ].join("\n") + "\n",
        "test-cases.csv",
        "text/csv",
        meta,
      );
    }
    const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
    return out(
      [
        "# Test plan",
        "",
        `${cases.length} case(s)`,
        "",
        "| ID | Operation | Type | Case | Request | Expect |",
        "| --- | --- | --- | --- | --- | --- |",
        ...cases.map(
          (c) =>
            `| ${c.id} | ${esc(c.operation)} | ${c.type} | ${esc(c.name)} | \`${esc(reqText(c)).replace(/`/g, "'")}\` | ${esc(c.expectStatus)} |`,
        ),
      ].join("\n") + "\n",
      "test-cases.md",
      "text/markdown",
      meta,
    );
  }),
});

// ---------------------------------------------------------------- JSON <-> YAML

function yamlJson(toYaml: boolean) {
  return fromText((text, opts) => {
    const p = parseDocument(text);
    let doc: unknown = p.doc;
    if (opts.bool("canonical") && isObj(doc)) doc = canonicalize(doc);
    const fmt: OutFormat = toYaml ? "yaml" : "json";
    const body = serialize(doc, fmt, opts.int("indent", 2, 1, 8));
    // safety net: the output must read back to the same data
    const back = parseDocument(body).doc;
    if (JSON.stringify(back) !== JSON.stringify(doc))
      fail("ROUNDTRIP", ["The conversion did not round-trip; nothing was produced.", "ការបំប្លែងមិនត្រឡប់មកដូចដើមទេ ដូច្នេះមិនបានបង្កើតអ្វីទេ។"]);
    const spec = isObj(doc) && (own(doc, "openapi") || own(doc, "swagger"));
    return out(body, `openapi.${fmt}`, toYaml ? "application/yaml" : "application/json", {
      detectedInput: p.format,
      isOpenApiDocument: spec,
    });
  });
}

const jsonToYaml = defineTool({
  nameKh: "កម្មវិធីបំប្លែង OpenAPI JSON ទៅ YAML",
  desc: [
    'Converts an OpenAPI or Swagger document from JSON to readable YAML (quoting status codes such as "200" and ambiguous strings) and verifies that the YAML reads back to identical data.',
    'បំប្លែងឯកសារ OpenAPI ឬ Swagger ពី JSON ទៅជា YAML ដែលអាចអានបាន (ដាក់សញ្ញាសម្រង់លើកូដស្ថានភាពដូចជា "200" និងអក្សរមិនច្បាស់លាស់) ហើយផ្ទៀងផ្ទាត់ថា YAML អានត្រឡប់មកទិន្នន័យដូចគ្នា។',
  ],
  use: [
    "Use it to move a generated JSON spec into a hand-maintained YAML repository.",
    "ប្រើដើម្បីផ្លាស់ spec JSON ដែលបានបង្កើតទៅ repository YAML ដែលថែរក្សាដោយដៃ។",
  ],
  kind: "converter",
  options: [
    specInput(["OpenAPI / Swagger as JSON (YAML is accepted and re-emitted).", "OpenAPI / Swagger ជា JSON (YAML ក៏ទទួលយក ហើយបញ្ចេញឡើងវិញ)។"]),
    INDENT,
    boolOpt("canonical", false, ["Also apply the conventional OpenAPI key order.", "ព្រមទាំងអនុវត្តលំដាប់ key OpenAPI តាមទំនៀមទម្លាប់។"]),
  ],
  samples: [
    { input: PETSTORE2_JSON },
    {
      input:
        '{"openapi":"3.1.0","info":{"title":"T","version":"1"},"paths":{"/x":{"get":{"responses":{"200":{"description":"ok"},"404":{"description":"no"}}}}}}',
      options: { indent: 4, canonical: true },
    },
  ],
  related: ["openapi-yaml-to-json", "openapi-formatter", "openapi-validator"],
  ui: { inputLanguage: "json", outputLanguage: "yaml" },
  run: yamlJson(true),
});

const yamlToJson = defineTool({
  nameKh: "កម្មវិធីបំប្លែង OpenAPI YAML ទៅ JSON",
  desc: [
    "Converts an OpenAPI or Swagger document from YAML to JSON, expanding anchors and aliases (with an alias-bomb guard) and failing loudly on duplicate keys or syntax errors.",
    "បំប្លែងឯកសារ OpenAPI ឬ Swagger ពី YAML ទៅជា JSON ដោយពង្រីក anchor និង alias (មានការការពារ alias-bomb) ហើយបរាជ័យយ៉ាងច្បាស់ពេលមាន key ជាន់គ្នា ឬកំហុសវាក្យសម្ព័ន្ធ។",
  ],
  use: [
    "Use it to feed tools that only accept JSON, or to publish a JSON file next to the YAML source.",
    "ប្រើដើម្បីផ្តល់ឲ្យឧបករណ៍ដែលទទួលតែ JSON ឬផ្សព្វផ្សាយឯកសារ JSON ជាមួយប្រភព YAML។",
  ],
  kind: "converter",
  options: [
    specInput(["OpenAPI / Swagger as YAML (JSON is accepted and re-emitted).", "OpenAPI / Swagger ជា YAML (JSON ក៏ទទួលយក ហើយបញ្ចេញឡើងវិញ)។"]),
    INDENT,
    boolOpt("canonical", false, ["Also apply the conventional OpenAPI key order.", "ព្រមទាំងអនុវត្តលំដាប់ key OpenAPI តាមទំនៀមទម្លាប់។"]),
  ],
  samples: [
    { input: PETSTORE3_YAML },
    {
      input:
        "swagger: '2.0'\ninfo: &i { title: Anchored, version: '1' }\nx-copy: *i\npaths:\n  /ping:\n    get:\n      responses:\n        '200': { description: pong }\n",
      options: { indent: 4 },
    },
  ],
  related: ["openapi-json-to-yaml", "openapi-formatter", "openapi-validator"],
  ui: { inputLanguage: "yaml", outputLanguage: "json" },
  run: yamlJson(false),
});

// ---------------------------------------------------------------- version conversion

function convertTool(target: "3.0" | "3.1" | "2.0" | "pick") {
  return fromText((text, opts) => {
    const spec = load(text);
    const to =
      target === "pick"
        ? opts.choice("target", ["2.0", "3.0", "3.1"] as const, "3.0")
        : target === "3.0"
          ? opts.choice("target", ["3.0", "3.1"] as const, "3.0")
          : target;
    if (target === "3.0" && spec.version !== "2.0")
      fail(
        "WRONG_VERSION",
        [
          "The input is {v}, not Swagger 2.0. Use the version converter for other conversions.",
          "ទិន្នន័យបញ្ចូលជា {v} មិនមែន Swagger 2.0 ទេ។ សូមប្រើកម្មវិធីបំប្លែងកំណែសម្រាប់ការបំប្លែងផ្សេងទៀត។",
        ],
        { v: versionLabel(spec.version) },
      );
    const r = to === "3.0" && spec.version === "2.0" ? swagger2ToOas3(spec.doc, "3.0.3") : convertVersion(spec.doc, spec.version, to);
    const f = opts.choice("outputFormat", ["same", "yaml", "json"] as const, "same");
    const fmt: OutFormat = f === "same" ? spec.format : f;
    const notes = [`${versionLabel(spec.version)} -> ${versionLabel(to)}`, ...r.warnings.map((w) => "lossy: " + w)];
    const body = serialize(opts.bool("canonical", true) ? canonicalize(r.doc) : r.doc, fmt, opts.int("indent", 2, 1, 8));
    return out(
      noteBlock(opts.bool("report", true) ? notes : [], fmt) + body,
      `openapi-${to}.${fmt}`,
      fmt === "json" ? "application/json" : "application/yaml",
      { from: versionLabel(spec.version), to: versionLabel(to), warnings: r.warnings.length },
    );
  });
}

const REPORT_OPT = boolOpt("report", true, [
  "Write the conversion notes (lossy steps) as comments on top of YAML output.",
  "សរសេរកំណត់ចំណាំការបំប្លែង (ជំហានបាត់បង់) ជាមតិយោបល់ខាងលើលទ្ធផល YAML។",
]);
const CANON_OPT = boolOpt("canonical", true, ["Apply the conventional OpenAPI key order.", "អនុវត្តលំដាប់ key OpenAPI តាមទំនៀមទម្លាប់។"]);

const swagger2to3 = defineTool({
  nameKh: "កម្មវិធីបំប្លែង Swagger 2.0 ទៅ OpenAPI 3.x",
  desc: [
    "Converts a Swagger 2.0 document to OpenAPI 3.0.3 or 3.1.0: host, basePath and schemes become servers; definitions move to components.schemas; body and formData parameters become requestBody; produces and consumes become content types; security definitions and OAuth flows are mapped.",
    "បំប្លែងឯកសារ Swagger 2.0 ទៅ OpenAPI 3.0.3 ឬ 3.1.0៖ host, basePath និង schemes ក្លាយជា servers; definitions ផ្លាស់ទៅ components.schemas; ប៉ារ៉ាម៉ែត្រ body និង formData ក្លាយជា requestBody; produces និង consumes ក្លាយជាប្រភេទមាតិកា; security definitions និងចរន្ត OAuth ត្រូវបានផ្គូផ្គង។",
  ],
  use: [
    "Use it to migrate a legacy Swagger spec so modern generators and gateways accept it; lossy steps are reported.",
    "ប្រើដើម្បីផ្ទេរ spec Swagger ចាស់ ឲ្យម៉ាស៊ីនបង្កើត និង gateway ទំនើបទទួលយក ហើយជំហានបាត់បង់ត្រូវបានរាយការណ៍។",
  ],
  kind: "converter",
  options: [
    specInput(["A Swagger 2.0 document (JSON or YAML).", "ឯកសារ Swagger 2.0 (JSON ឬ YAML)។"]),
    selectOpt("target", ["3.0", "3.1"], "3.0", ["Target OpenAPI version.", "កំណែ OpenAPI គោលដៅ។"]),
    OUT_FMT,
    INDENT,
    CANON_OPT,
    REPORT_OPT,
  ],
  samples: [{ input: PETSTORE2_JSON }, { input: PETSTORE2_JSON, options: { target: "3.1", outputFormat: "json" } }],
  related: ["openapi-version-converter", "openapi-validator", "openapi-formatter"],
  ui: { inputLanguage: "json", outputLanguage: "yaml" },
  run: convertTool("3.0"),
});

const versionConverter = defineTool({
  nameKh: "កម្មវិធីបំប្លែងកំណែ OpenAPI",
  desc: [
    "Converts between Swagger 2.0, OpenAPI 3.0 and OpenAPI 3.1 in any direction: nullable and type arrays, exclusiveMinimum boolean and number, examples, servers and host, requestBody and body parameters, webhooks and unsupported keywords, with a list of every lossy step.",
    "បំប្លែងរវាង Swagger 2.0, OpenAPI 3.0 និង OpenAPI 3.1 គ្រប់ទិសដៅ៖ nullable និង type array, exclusiveMinimum ប៊ូលីន និងលេខ, ឧទាហរណ៍, servers និង host, requestBody និងប៉ារ៉ាម៉ែត្រ body, webhooks និង keyword ដែលមិនគាំទ្រ ព្រមទាំងបញ្ជីជំហានបាត់បង់ទាំងអស់។",
  ],
  use: [
    "Use it when a tool needs a specific version, for example 3.0 for an older gateway or 3.1 for full JSON Schema support.",
    "ប្រើពេលឧបករណ៍ត្រូវការកំណែជាក់លាក់ ឧទាហរណ៍ 3.0 សម្រាប់ gateway ចាស់ ឬ 3.1 សម្រាប់ការគាំទ្រ JSON Schema ពេញលេញ។",
  ],
  kind: "converter",
  options: [
    specInput(),
    selectOpt("target", ["2.0", "3.0", "3.1"], "3.1", ["Target specification version.", "កំណែ specification គោលដៅ។"]),
    OUT_FMT,
    INDENT,
    CANON_OPT,
    REPORT_OPT,
  ],
  samples: [
    { input: PETSTORE3_YAML, options: { target: "3.1" } },
    { input: ORDERS31_YAML, options: { target: "3.0", outputFormat: "json" } },
  ],
  limits: [
    "Going down (3.1 to 3.0 to 2.0) removes features that do not exist in the older version (webhooks, oneOf/anyOf in 2.0, cookie parameters, ...); each loss is listed.",
    "ការចុះក្រោម (3.1 ទៅ 3.0 ទៅ 2.0) លុបមុខងារដែលមិនមានក្នុងកំណែចាស់ (webhooks, oneOf/anyOf ក្នុង 2.0, ប៉ារ៉ាម៉ែត្រ cookie ...) ហើយការបាត់បង់នីមួយៗត្រូវបានរាយ។",
  ],
  related: ["swagger-2-0-to-openapi-3-x", "openapi-validator", "openapi-json-to-yaml"],
  ui: { inputLanguage: "yaml", outputLanguage: "yaml" },
  run: convertTool("pick"),
});

// ---------------------------------------------------------------- previews and documentation exports

function previewTool(style: "swagger" | "redoc") {
  return fromText((text, opts) => {
    const spec = load(text);
    const model = buildDocModel(spec.doc, spec.version, { examples: true });
    const html = renderHtml(model, { style, examples: opts.bool("examples", true), curl: false, note: PREVIEW_NOTE });
    return out(html, `${style}-preview.html`, "text/html", {
      endpoints: model.counts.endpoints,
      note: "static local preview, no external scripts",
    });
  });
}
const PREVIEW_LIMITS: [string, string] = [
  "Honest preview: a static HTML page generated locally from your spec in the style of the tool. The real Swagger UI / Redoc bundles are not loaded (no CDN, no script, no network); Try-it-out and search are not available.",
  "ការមើលជាមុនដោយស្មោះត្រង់៖ ទំព័រ HTML ឋិតិវន្តបង្កើតក្នុងកុំព្យូទ័រពី spec តាមរចនាបថនៃឧបករណ៍។ ឈុត Swagger UI / Redoc ពិតមិនត្រូវបានផ្ទុកទេ (គ្មាន CDN គ្មាន script គ្មានបណ្តាញ) ហើយ Try-it-out និងការស្វែងរកមិនមានទេ។",
];
const swaggerUi = defineTool({
  nameKh: "កម្មវិធីមើល Swagger UI ជាមុន",
  desc: [
    "Renders a self-contained Swagger-UI-style page from your spec: collapsible, colour-coded operations grouped by tag with parameters, bodies, responses and schemas. Every string is HTML-escaped and the page carries a CSP that forbids scripts.",
    "បង្កើតទំព័រតាមរចនាបថ Swagger UI ដែលមានអ្វីគ្រប់យ៉ាងក្នុងខ្លួនពី spec៖ ប្រតិបត្តិការដែលបត់បាន មានពណ៌ តាមក្រុម tag ជាមួយប៉ារ៉ាម៉ែត្រ body ការឆ្លើយតប និង schema។ អក្សរទាំងអស់ត្រូវបាន escape HTML ហើយទំព័រមាន CSP ដែលហាមប្រាមស្គ្រីប។",
  ],
  use: [
    "Use it to eyeball a spec as a reader would, offline and without sending it to any hosted viewer.",
    "ប្រើដើម្បីមើល spec ដូចអ្នកអានមើល ដោយក្រៅបណ្តាញ និងមិនផ្ញើវាទៅអ្នកមើលដែលបង្ហោះឡើយ។",
  ],
  kind: "generator",
  options: [specInput(), boolOpt("examples", true, ["Include generated examples.", "រួមបញ្ចូលឧទាហរណ៍ដែលបានបង្កើត។"])],
  samples: [{ input: PETSTORE3_YAML }, { input: ORDERS31_YAML, options: { examples: false } }],
  limits: PREVIEW_LIMITS,
  related: ["redoc-documentation-preview", "openapi-to-html-documentation", "openapi-viewer"],
  ui: { inputLanguage: "yaml", outputLanguage: "html" },
  run: previewTool("swagger"),
});

const redocPreview = defineTool({
  nameKh: "កម្មវិធីមើលឯកសារ Redoc ជាមុន",
  desc: [
    "Renders a self-contained Redoc-style page: a navigation sidebar, a documentation column and a dark samples column with a request sample and example responses. Every string is HTML-escaped; there are no scripts.",
    "បង្កើតទំព័រតាមរចនាបថ Redoc ដែលមានអ្វីគ្រប់យ៉ាងក្នុងខ្លួន៖ របារចំហៀងរុករក ជួរឯកសារ និងជួរគំរូងងឹតដែលមានគំរូសំណើ និងឧទាហរណ៍ការឆ្លើយតប។ អក្សរទាំងអស់ត្រូវបាន escape HTML ហើយគ្មានស្គ្រីបទេ។",
  ],
  use: [
    "Use it to preview how a three-panel reference would read, offline and without a hosted renderer.",
    "ប្រើដើម្បីមើលជាមុនថាឯកសារយោងបីផ្នែកនឹងអានយ៉ាងណា ដោយក្រៅបណ្តាញ និងគ្មាន renderer ដែលបង្ហោះ។",
  ],
  kind: "generator",
  options: [specInput(), boolOpt("examples", true, ["Include generated examples.", "រួមបញ្ចូលឧទាហរណ៍ដែលបានបង្កើត។"])],
  samples: [{ input: PETSTORE3_YAML }, { input: PETSTORE2_JSON, options: { examples: false } }],
  limits: PREVIEW_LIMITS,
  related: ["swagger-ui-preview", "openapi-to-html-documentation", "openapi-documentation-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "html" },
  run: previewTool("redoc"),
});

const toMarkdown = defineTool({
  nameKh: "កម្មវិធីបំប្លែង OpenAPI ទៅឯកសារ Markdown",
  desc: [
    "Writes a Markdown reference from the spec: servers, authentication, a table of contents, parameter and body tables per endpoint, responses and the schema catalogue. Pipes and line breaks in cell text are escaped so tables stay intact.",
    "សរសេរឯកសារយោង Markdown ពី spec៖ server ការផ្ទៀងផ្ទាត់ មាតិកា តារាងប៉ារ៉ាម៉ែត្រ និង body ក្នុងមួយ endpoint ការឆ្លើយតប និងបញ្ជី schema។ សញ្ញា pipe និងការបំបែកបន្ទាត់ក្នុងអត្ថបទក្រឡាត្រូវបាន escape ដើម្បីឲ្យតារាងមិនខូច។",
  ],
  use: [
    "Use it to commit a readable API reference to a repository wiki or README next to the spec.",
    "ប្រើដើម្បី commit ឯកសារយោង API ដែលអាចអានបានទៅ wiki ឬ README របស់ repository ក្បែរ spec។",
  ],
  kind: "converter",
  options: [
    specInput(),
    boolOpt("examples", false, ["Add generated request and response examples.", "បន្ថែមឧទាហរណ៍សំណើ និងការឆ្លើយតបដែលបានបង្កើត។"]),
    boolOpt("toc", true, ["Add a table of contents.", "បន្ថែមមាតិកា។"]),
  ],
  samples: [{ input: PETSTORE3_YAML }, { input: PETSTORE2_JSON, options: { examples: true, toc: false } }],
  related: ["openapi-documentation-generator", "openapi-to-html-documentation", "openapi-viewer"],
  ui: { inputLanguage: "yaml", outputLanguage: "markdown" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const model = buildDocModel(spec.doc, spec.version, { examples: opts.bool("examples") });
    return out(
      renderMarkdown(model, { examples: opts.bool("examples"), curl: false, toc: opts.bool("toc", true) }),
      "api-reference.md",
      "text/markdown",
      { endpoints: model.counts.endpoints, schemas: model.counts.schemas },
    );
  }),
});

const toHtml = defineTool({
  nameKh: "កម្មវិធីបំប្លែង OpenAPI ទៅឯកសារ HTML",
  desc: [
    "Writes a standalone HTML reference page from the spec with inline CSS only. Every title, description, example and name is HTML-escaped, so a hostile spec cannot inject markup or scripts, and a restrictive CSP is embedded.",
    "សរសេរទំព័រយោង HTML ឯករាជ្យពី spec ដោយប្រើតែ CSS ក្នុងទំព័រ។ ចំណងជើង ការពណ៌នា ឧទាហរណ៍ និងឈ្មោះទាំងអស់ត្រូវបាន escape HTML ដូច្នេះ spec អាក្រក់មិនអាចបញ្ចូល markup ឬស្គ្រីបបានទេ ហើយ CSP តឹងរឹងត្រូវបានបង្កប់។",
  ],
  use: [
    "Use it to publish documentation as a single static file to any web server, intranet or artifact store.",
    "ប្រើដើម្បីផ្សព្វផ្សាយឯកសារជាឯកសារឋិតិវន្តតែមួយទៅកាន់ web server ណាមួយ intranet ឬកន្លែងរក្សាទុក artifact។",
  ],
  kind: "converter",
  options: [
    specInput(),
    boolOpt("examples", true, ["Include generated examples.", "រួមបញ្ចូលឧទាហរណ៍ដែលបានបង្កើត។"]),
    boolOpt("curl", false, ["Add a cURL example per endpoint.", "បន្ថែមឧទាហរណ៍ cURL ក្នុងមួយ endpoint។"]),
  ],
  samples: [{ input: PETSTORE3_YAML }, { input: ORDERS31_YAML, options: { curl: true, examples: false } }],
  related: ["openapi-to-markdown-documentation", "swagger-ui-preview", "redoc-documentation-preview"],
  ui: { inputLanguage: "yaml", outputLanguage: "html" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const model = buildDocModel(spec.doc, spec.version, { examples: opts.bool("examples", true) });
    return out(
      renderHtml(model, { style: "docs", examples: opts.bool("examples", true), curl: opts.bool("curl") }),
      "api-reference.html",
      "text/html",
      { endpoints: model.counts.endpoints, schemas: model.counts.schemas },
    );
  }),
});

// ---------------------------------------------------------------- Postman

const toPostman = defineTool({
  nameKh: "កម្មវិធីបំប្លែង OpenAPI ទៅ Postman Collection",
  desc: [
    "Converts an OpenAPI or Swagger spec into a Postman Collection v2.1: folders per tag, {{baseUrl}} variable, :path variables, query and header parameters, JSON, form and multipart bodies with generated examples, collection auth and a status assertion.",
    "បំប្លែង spec OpenAPI ឬ Swagger ទៅជា Postman Collection v2.1៖ ថតតាម tag, អថេរ {{baseUrl}}, អថេរ :path, ប៉ារ៉ាម៉ែត្រ query និង header, body JSON form និង multipart ជាមួយឧទាហរណ៍ដែលបានបង្កើត, auth របស់ collection និងការអះអាងស្ថានភាព។",
  ],
  use: [
    "Use it to hand testers a ready collection straight from the contract.",
    "ប្រើដើម្បីប្រគល់ collection ដែលរួចរាល់ដល់អ្នកសាកល្បងដោយផ្ទាល់ពី contract។",
  ],
  kind: "converter",
  sensitive: true,
  options: [specInput()],
  samples: [{ input: PETSTORE3_YAML }, { input: PETSTORE2_JSON }],
  limits: [
    "Secrets are variables ({{token}}, {{apiKey}}) with empty values: fill them in Postman's variable store, never in the file. Callbacks and webhooks are not exported.",
    "សម្ងាត់ជាអថេរ ({{token}}, {{apiKey}}) ដែលមានតម្លៃទទេ៖ បំពេញក្នុងកន្លែងរក្សាទុកអថេររបស់ Postman មិនមែនក្នុងឯកសារទេ។ Callback និង webhook មិនត្រូវបាននាំចេញទេ។",
  ],
  related: ["postman-collection-to-openapi", "openapi-test-case-generator", "openapi-client-sdk-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "json" },
  run: fromText((text) => {
    const spec = load(text);
    const n = toOas3(spec.doc, spec.version).doc;
    const r = openApiToCollection(n);
    return out(collectionJson(r.collection), "collection.postman_collection.json", "application/json", {
      requests: operations(n).length,
      folders: r.collection.items.length,
    });
  }),
});

const fromPostman = defineTool({
  nameKh: "កម្មវិធីបំប្លែង Postman Collection ទៅ OpenAPI",
  desc: [
    "Rebuilds an OpenAPI document from a Postman Collection (v2.0 or v2.1): folders become tags, :params and {{vars}} become path parameters, query and custom header parameters are declared, JSON bodies are turned into inferred schemas with examples, and collection auth becomes a security scheme.",
    "បង្កើតឯកសារ OpenAPI ឡើងវិញពី Postman Collection (v2.0 ឬ v2.1)៖ ថតក្លាយជា tag, :params និង {{vars}} ក្លាយជា path parameter, ប៉ារ៉ាម៉ែត្រ query និង header ផ្ទាល់ខ្លួនត្រូវបានប្រកាស, body JSON ក្លាយជា schema ដែលបានសន្និដ្ឋានជាមួយឧទាហរណ៍ ហើយ auth របស់ collection ក្លាយជា security scheme។",
  ],
  use: ["Use it to document an API that only exists as a Postman collection.", "ប្រើដើម្បីចងក្រងឯកសារ API ដែលមានតែជា Postman collection។"],
  kind: "converter",
  sensitive: true,
  options: [
    specInput(["A Postman Collection v2.0 / v2.1 JSON document.", "ឯកសារ JSON Postman Collection v2.0 / v2.1។"]),
    selectOpt("target", ["3.0", "3.1"], "3.0", ["Target OpenAPI version.", "កំណែ OpenAPI គោលដៅ។"]),
    OUT_FMT,
    INDENT,
  ],
  samples: [{ input: POSTMAN_COLLECTION }, { input: POSTMAN_COLLECTION, options: { target: "3.1", outputFormat: "json" } }],
  limits: [
    "Schemas are inferred from the example values (types, formats, required = present keys); responses are placeholders because a collection stores few responses. Auth secrets are never copied.",
    "Schema ត្រូវបានសន្និដ្ឋានពីតម្លៃឧទាហរណ៍ (ប្រភេទ format required = key ដែលមាន) ហើយការឆ្លើយតបជា placeholder ព្រោះ collection រក្សាការឆ្លើយតបតិច។ សម្ងាត់ auth មិនត្រូវបានចម្លងទេ។",
  ],
  related: ["openapi-to-postman-collection", "openapi-validator", "openapi-editor"],
  ui: { inputLanguage: "json", outputLanguage: "yaml" },
  run: fromText((text, opts) => {
    const r = collectionToOpenApi(text, opts.choice("target", ["3.0", "3.1"] as const, "3.0"));
    const f = opts.choice("outputFormat", ["same", "yaml", "json"] as const, "same");
    const fmt: OutFormat = f === "same" ? "yaml" : f;
    return out(
      noteBlock(r.warnings, fmt) + serialize(r.doc, fmt, opts.int("indent", 2, 1, 8)),
      `openapi.${fmt}`,
      fmt === "json" ? "application/json" : "application/yaml",
      { requests: r.requests, paths: Object.keys(r.doc.paths).length, warnings: r.warnings.length },
    );
  }),
});

// ---------------------------------------------------------------- JSON Schema exchange

/** Transitive closure of component schemas referenced from `node`. */
function closure(node: unknown, schemas: Obj): Obj {
  const defs: Obj = {};
  const stack = collectRefs(node).map((r) => refName(r.ref));
  while (stack.length) {
    const name = stack.pop()!;
    if (!own(schemas, name) || own(defs, name)) continue;
    put(defs, name, schemas[name]);
    for (const r of collectRefs(schemas[name])) stack.push(refName(r.ref));
  }
  return defs;
}

const DRAFTS = ["2020-12", "draft-07"] as const;
const toJsonSchema = defineTool({
  nameKh: "កម្មវិធីបំប្លែង OpenAPI ទៅ JSON Schema",
  desc: [
    "Extracts standalone JSON Schema (2020-12 or draft-07) from an OpenAPI spec: nullable becomes a type array, boolean exclusiveMinimum becomes a number, example becomes examples, $refs point at $defs. Choose components, or the request and response schemas of each operation.",
    "ដកស្រង់ JSON Schema ឯករាជ្យ (2020-12 ឬ draft-07) ពី spec OpenAPI៖ nullable ក្លាយជា type array, exclusiveMinimum ប៊ូលីនក្លាយជាលេខ, example ក្លាយជា examples, $ref ចង្អុលទៅ $defs។ ជ្រើស components ឬ schema សំណើ និងការឆ្លើយតបនៃប្រតិបត្តិការនីមួយៗ។",
  ],
  use: [
    "Use it to validate payloads with Ajv or any JSON Schema library, outside the API stack.",
    "ប្រើដើម្បីផ្ទៀងផ្ទាត់ payload ដោយ Ajv ឬបណ្ណាល័យ JSON Schema ណាមួយ ក្រៅពីជង់ API។",
  ],
  kind: "converter",
  options: [
    specInput(),
    selectOpt("scope", ["components", "operations"], "components", ["Which schemas to export.", "schema ណាដែលត្រូវនាំចេញ។"]),
    selectOpt("draft", DRAFTS, "2020-12", ["Target JSON Schema draft.", "draft JSON Schema គោលដៅ។"]),
    textOpt("schema", "", [
      "Export only this component schema (with the schemas it needs).",
      "នាំចេញតែ schema component នេះ (ជាមួយ schema ដែលវាត្រូវការ)។",
    ]),
    INDENT,
  ],
  samples: [{ input: PETSTORE3_YAML }, { input: ORDERS31_YAML, options: { scope: "operations", draft: "draft-07" } }],
  limits: [
    "OpenAPI-only keywords (discriminator, xml, externalDocs) are dropped; readOnly / writeOnly are kept as annotations.",
    "keyword សម្រាប់តែ OpenAPI (discriminator, xml, externalDocs) ត្រូវបានលុប ហើយ readOnly / writeOnly ត្រូវបានរក្សាជាកំណត់សម្គាល់។",
  ],
  related: ["json-schema-to-openapi-schema", "openapi-schema-inspector", "openapi-mock-data-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "json" },
  run: fromText((text, opts) => {
    const spec = load(text);
    const n = toOas3(spec.doc, spec.version).doc;
    const from = spec.version === "3.1" ? "3.1" : "3.0";
    const draft = opts.choice("draft", DRAFTS, "2020-12");
    const dialect = draft === "2020-12" ? "https://json-schema.org/draft/2020-12/schema" : "http://json-schema.org/draft-07/schema#";
    const conv = (s: unknown): Obj => openApiSchemaToJsonSchema(s, from, draft);
    const schemas = schemasOf(n, "3.0");
    const converted: Obj = {};
    for (const [k, v] of Object.entries(schemas)) put(converted, k, conv(v));
    const withDefs = (root: Obj): Obj => {
      let base = root;
      let selfName = "";
      if (typeof root.$ref === "string" && Object.keys(root).length === 1 && root.$ref.startsWith("#/$defs/")) {
        const refTarget = root.$ref.slice("#/$defs/".length);
        if (own(converted, refTarget)) {
          base = converted[refTarget] as Obj;
          selfName = refTarget;
        }
      }
      const d = closure(base, converted);
      if (selfName) delete d[selfName];
      const outObj: Obj = { $schema: dialect, ...base, ...(Object.keys(d).length ? { $defs: d } : {}) };
      if (selfName) rewriteRefs(outObj, (r) => (r === `#/$defs/${selfName}` ? "#" : undefined));
      return outObj;
    };
    const name = (opts.str("schema", "") ?? "").trim();
    let result: Obj;
    if (opts.choice("scope", ["components", "operations"] as const, "components") === "components") {
      if (name) {
        if (!own(converted, name)) fail("NOT_FOUND", ['Schema "{name}" does not exist.', 'មិនមាន schema "{name}" ទេ។'], { name });
        const d = closure(converted[name], converted);
        delete d[name];
        result = { $schema: dialect, ...converted[name], ...(Object.keys(d).length ? { $defs: d } : {}) };
        rewriteRefs(result, (r) => (r === `#/$defs/${name}` ? "#" : undefined));
      } else result = { $schema: dialect, $defs: converted };
    } else {
      result = {};
      for (const o of operations(n)) {
        const per: Obj = {};
        const rb = resolveObj(n, o.op.requestBody);
        const me = rb ? mediaEntries(rb.content)[0] : undefined;
        if (me && isObj(me[1].schema)) put(per, "request", withDefs(conv(me[1].schema)));
        const props: Obj = {};
        const req: string[] = [];
        for (const p of o.parameters.filter((x) => x.in === "query" || x.in === "path" || x.in === "header")) {
          put(props, `${String(p.in)}:${String(p.name)}`, conv(p.schema ?? {}));
          if (p.required === true || p.in === "path") req.push(`${String(p.in)}:${String(p.name)}`);
        }
        if (Object.keys(props).length)
          put(per, "parameters", withDefs({ type: "object", properties: props, ...(req.length ? { required: req } : {}) }));
        const responses: Obj = {};
        for (const [code, r0] of Object.entries<any>(isObj(o.op.responses) ? o.op.responses : {})) {
          const r = resolveObj(n, r0);
          const rm = r ? mediaEntries(r.content)[0] : undefined;
          if (rm && isObj(rm[1].schema)) put(responses, code, withDefs(conv(rm[1].schema)));
        }
        if (Object.keys(responses).length) put(per, "responses", responses);
        if (Object.keys(per).length) put(result, `${o.method.toUpperCase()} ${o.path}`, per);
      }
    }
    return out(JSON.stringify(result, null, opts.int("indent", 2, 1, 8)) + "\n", "json-schema.json", "application/json", {
      schemas: Object.keys(schemas).length,
      draft,
    });
  }),
});

const fromJsonSchema = defineTool({
  nameKh: "កម្មវិធីបំប្លែង JSON Schema ទៅ OpenAPI Schema",
  desc: [
    "Turns a JSON Schema (draft-04 to 2020-12) into an OpenAPI schema: $defs and definitions move to components.schemas, type arrays with null become nullable (3.0), const becomes enum (3.0), $schema and $id are removed, and keywords OpenAPI 3.0 cannot express are reported.",
    "បំប្លែង JSON Schema (draft-04 ដល់ 2020-12) ទៅជា schema OpenAPI៖ $defs និង definitions ផ្លាស់ទៅ components.schemas, type array ដែលមាន null ក្លាយជា nullable (3.0), const ក្លាយជា enum (3.0), $schema និង $id ត្រូវបានលុប ហើយ keyword ដែល OpenAPI 3.0 មិនអាចបង្ហាញត្រូវបានរាយការណ៍។",
  ],
  use: [
    "Use it to reuse an existing JSON Schema inside an OpenAPI document as a component.",
    "ប្រើដើម្បីប្រើ JSON Schema ដែលមានស្រាប់ឡើងវិញក្នុងឯកសារ OpenAPI ជា component។",
  ],
  kind: "converter",
  options: [
    specInput(["A JSON Schema document (JSON or YAML).", "ឯកសារ JSON Schema (JSON ឬ YAML)។"]),
    selectOpt("target", ["3.0", "3.1"], "3.0", ["Target OpenAPI version.", "កំណែ OpenAPI គោលដៅ។"]),
    textOpt("name", "", ["Name of the root schema (default: title or Root).", "ឈ្មោះ schema ឫស (លំនាំដើម៖ title ឬ Root)។"]),
    selectOpt("wrap", ["document", "components", "schema"], "document", [
      "document = full OpenAPI skeleton, components = components.schemas only, schema = the root schema alone.",
      "document = គ្រោង OpenAPI ពេញ, components = components.schemas ប៉ុណ្ណោះ, schema = schema ឫសតែម្នាក់ឯង។",
    ]),
    selectOpt("outputFormat", ["yaml", "json"], "yaml", ["Output format.", "ទម្រង់លទ្ធផល។"]),
    INDENT,
  ],
  samples: [
    { input: JSON_SCHEMA_SAMPLE },
    { input: JSON_SCHEMA_SAMPLE, options: { target: "3.1", wrap: "components", name: "Human", outputFormat: "json" } },
  ],
  related: ["openapi-to-json-schema", "openapi-validator", "openapi-editor"],
  ui: { inputLanguage: "json", outputLanguage: "yaml" },
  run: fromText((text, opts) => {
    const p = parseDocument(text);
    if (!isObj(p.doc)) fail("INVALID_SPEC", ["A JSON Schema must be an object.", "JSON Schema ត្រូវតែជា object។"]);
    const target = opts.choice("target", ["3.0", "3.1"] as const, "3.0");
    const r = jsonSchemaToOpenApiSchema(p.doc, target);
    const rawName =
      (opts.str("name", "") || (typeof p.doc.title === "string" ? p.doc.title : "Root")).replace(/[^A-Za-z0-9._-]+/g, "") || "Root";
    const self = (ref: string) => (ref === "#" ? `#/components/schemas/${rawName}` : undefined);
    rewriteRefs(r.schema, self);
    rewriteRefs(r.defs, self);
    const schemas: Obj = { [rawName]: r.schema };
    for (const [k, v] of Object.entries(r.defs)) if (k !== rawName) put(schemas, k, v);
    const wrap = opts.choice("wrap", ["document", "components", "schema"] as const, "document");
    const fmt: OutFormat = opts.choice("outputFormat", ["yaml", "json"] as const, "yaml");
    const value: Obj =
      wrap === "schema"
        ? r.schema
        : wrap === "components"
          ? { components: { schemas } }
          : {
              openapi: target === "3.1" ? "3.1.0" : "3.0.3",
              info: { title: String(p.doc.title ?? rawName), version: "1.0.0" },
              paths: {},
              components: { schemas },
            };
    return out(
      noteBlock(r.warnings, fmt) + serialize(value, fmt, opts.int("indent", 2, 1, 8)),
      `openapi-schema.${fmt}`,
      fmt === "json" ? "application/json" : "application/yaml",
      { schemas: Object.keys(schemas).length, warnings: r.warnings.length },
    );
  }),
});

export const OPENAPI_TOOLS_B: ApiToolMap = {
  "openapi-client-sdk-generator": sdk,
  "openapi-server-stub-generator": stubGen,
  "openapi-test-case-generator": testCases,
  "openapi-json-to-yaml": jsonToYaml,
  "openapi-yaml-to-json": yamlToJson,
  "swagger-2-0-to-openapi-3-x": swagger2to3,
  "openapi-version-converter": versionConverter,
  "swagger-ui-preview": swaggerUi,
  "redoc-documentation-preview": redocPreview,
  "openapi-to-postman-collection": toPostman,
  "postman-collection-to-openapi": fromPostman,
  "openapi-to-json-schema": toJsonSchema,
  "json-schema-to-openapi-schema": fromJsonSchema,
  "openapi-to-markdown-documentation": toMarkdown,
  "openapi-to-html-documentation": toHtml,
};
