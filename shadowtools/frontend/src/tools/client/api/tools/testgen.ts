/* API Tools: API testing and automation (part 1: case generators, assertion testers, collection, data, report). Frameworks are in testgen-2.ts. */
import { ar, bo, box, nu, se, tx, parseDoc } from "../core/an-kit";
import { detectDraft, validateData } from "../core/an-schema";
import { mdCell } from "../core/codeesc";
import { evaluateAssertions, assertionReport, parseResponseAny, byteLength } from "../core/http-assert";
import { Faker, isObj, safeKey, resolveRef, genFromSchema, type Obj } from "../core/mockdata";
import { parseEndpoints, serverUrlOf, LIST_SAMPLE, OPENAPI_SAMPLE } from "../core/mockspec";
import { emitJest, emitPostman, emitPytest, emitRestAssured, splitVars } from "../core/testcode";
import { parseResults, summarize, toHtml, toMarkdown } from "../core/testreport";
import {
  authCases,
  boundaryCases,
  contractCases,
  crudCases,
  integrationCases,
  negativeCases,
  paginationCases,
  parseStatus,
  pathSegments,
  positiveCases,
  regressionCases,
  smokeCases,
  statusMatches,
  type Baseline,
  type JsonCheck,
  type TestCase,
  type TestSuite,
} from "../core/testmodel";
import { fail, fromBoth, fromText, jsonOut, out, defineTool, type ApiOption, type ApiToolMap } from "../core/spec";
import { table } from "./http-common";
import { seedOf, seedOpt } from "./mock-common";
import { TESTGEN_TOOLS_2 } from "./testgen-2";
import { ENDPOINT_BOX, baseUrlTestOpt, lim, resolveBase, suiteOut, suiteOpts } from "./testgen-common";

// ------------------------------------------------------------------ generators

const typeList = ["positive", "negative", "auth", "boundary", "smoke", "pagination", "crud"] as const;

function genTool(opts: {
  nameKh: string;
  desc: [string, string];
  use: [string, string];
  extra?: ApiOption[];
  samples: [{ input?: string; options?: Record<string, unknown> }, { input?: string; options?: Record<string, unknown> }];
  related: string[];
  limits?: [string, string];
  build: (
    eps: ReturnType<typeof parseEndpoints>,
    o: import("../../shared/opts").Opts,
    seed: string,
    text: string,
  ) => { tests: TestCase[]; notes?: string[] };
  boxEn?: [string, string];
  sensitive?: boolean;
}) {
  return defineTool({
    nameKh: opts.nameKh,
    desc: opts.desc,
    use: opts.use,
    kind: "generator",
    sensitive: opts.sensitive,
    options: [opts.boxEn ? box(opts.boxEn[0], opts.boxEn[1]) : ENDPOINT_BOX, ...(opts.extra ?? []), ...suiteOpts()],
    samples: opts.samples,
    limits: lim(opts.limits),
    related: opts.related,
    ui: { inputLanguage: "yaml", outputLanguage: "json" },
    run: fromText((text, o) => {
      const eps = parseEndpoints(text);
      const r = opts.build(eps, o, seedOf(o), text);
      if (!r.tests.length)
        return fail("NO_TESTS", [
          "No test cases could be derived from this input for this strategy.",
          "មិនអាចបង្កើតករណីតេស្តពីទិន្នន័យនេះសម្រាប់យុទ្ធសាស្ត្រនេះបានទេ។",
        ]);
      return suiteOut(
        {
          name: o.str("name", "API tests") ?? "API tests",
          baseUrl: resolveBase(o, text),
          tests: r.tests,
          ...(r.notes?.length ? { notes: r.notes } : {}),
        },
        o,
      );
    }),
  });
}

const caseGen = genTool({
  nameKh: "កម្មវិធីបង្កើត API Test Case",
  desc: [
    "Builds a mixed set of test cases from an endpoint list or OpenAPI document: positive cases per endpoint plus any of negative, auth, boundary, smoke, pagination and CRUD strategies, as a suite JSON that every framework generator accepts, or as a Markdown table.",
    "បង្កើតសំណុំករណីតេស្តចម្រុះពីបញ្ជី endpoint ឬឯកសារ OpenAPI៖ ករណីវិជ្ជមានក្នុងមួយ endpoint បូកយុទ្ធសាស្ត្រ negative auth boundary smoke pagination និង CRUD ណាមួយ ជា suite JSON ដែលកម្មវិធីបង្កើត framework ទាំងអស់ទទួល ឬជាតារាង Markdown។",
  ],
  use: [
    "Use it as the starting point: choose the strategies you need, then feed the JSON to a framework generator.",
    "ប្រើវាជាចំណុចចាប់ផ្តើម៖ ជ្រើសយុទ្ធសាស្ត្រដែលអ្នកត្រូវការ រួចបញ្ជូន JSON ទៅកម្មវិធីបង្កើត framework។",
  ],
  extra: [
    tx(
      "types",
      "positive,negative,auth",
      `Comma separated strategies: ${typeList.join(", ")}.`,
      `យុទ្ធសាស្ត្របំបែកដោយក្បៀស៖ ${typeList.join(", ")}។`,
    ),
  ],
  samples: [
    { input: LIST_SAMPLE },
    { input: OPENAPI_SAMPLE, options: { types: "positive,negative,boundary,smoke", format: "markdown", seed: "tc" } },
  ],
  related: ["api-test-scenario-generator", "api-negative-test-generator", "api-smoke-test-generator", "junit-api-test-generator"],
  build: (eps, o, seed) => {
    const want = (o.str("types", "positive") ?? "positive")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const t of want)
      if (!(typeList as readonly string[]).includes(t))
        return fail("BAD_TYPE", ['Unknown strategy "{t}". Available: {l}.', 'មិនស្គាល់យុទ្ធសាស្ត្រ "{t}"។ មាន៖ {l}។'], {
          t,
          l: typeList.join(", "),
        });
    const tests: TestCase[] = [];
    const notes: string[] = [];
    if (want.includes("positive")) tests.push(...positiveCases(eps, seed));
    if (want.includes("negative")) tests.push(...negativeCases(eps, seed));
    if (want.includes("auth")) tests.push(...authCases(eps, seed, true));
    if (want.includes("boundary")) {
      const b = boundaryCases(eps, seed);
      tests.push(...b.cases);
      notes.push(...b.notes);
    }
    if (want.includes("smoke")) tests.push(...smokeCases(eps, seed));
    if (want.includes("pagination")) tests.push(...paginationCases(eps, "page"));
    if (want.includes("crud")) tests.push(...crudCases(eps, seed));
    return { tests, notes };
  },
});

// scenario (Gherkin)
const q = (s: string): string => s.replace(/"""/g, "'''").replace(/[\r\n]+/g, " ");
function gherkin(suite: TestSuite): string {
  const L = [`Feature: ${q(suite.name)}`, "", `  Background:`, `    Given the API base URL is "${q(suite.baseUrl)}"`, ""];
  let current = "";
  suite.tests.forEach((t, i) => {
    const group = t.tag || "scenario";
    if (group !== current) {
      L.push(`  Scenario: ${q(group)} flow`);
      current = group;
    }
    const path = splitVars(t.path)
      .map((p) => ("lit" in p ? p.lit : `<${p.v}>`))
      .join("");
    L.push(`    When I send a ${t.method} request to "${q(path)}"`);
    if (t.body !== undefined) L.push("    With JSON body:", '      """', `      ${q(JSON.stringify(t.body))}`, '      """');
    L.push(`    Then the response status should be ${q(t.expect.status)}`);
    for (const c of t.expect.json ?? [])
      L.push(
        `    And the JSON field "${q(c.path)}" ${c.op === "exists" ? "should exist" : c.op === "notEmpty" ? "should not be empty" : c.op === "type" ? `should be of type ${q(String(c.value))}` : `should equal ${q(JSON.stringify(c.value))}`}`,
      );
    for (const cap of t.capture ?? []) L.push(`    And I remember "${q(cap.path)}" as "${q(cap.name)}"`);
    const next = suite.tests[i + 1];
    if (next && (next.tag || "scenario") !== current) L.push("");
  });
  return L.join("\n") + "\n";
}

const scenarioGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត API Test Scenario",
  desc: [
    "Writes business scenarios as Gherkin (Given, When, Then) from an endpoint list or OpenAPI document: an end-to-end workflow, a CRUD life cycle or authentication rejection steps, with values remembered between steps.",
    "សរសេរសេណារីយ៉ូអាជីវកម្មជា Gherkin (Given When Then) ពីបញ្ជី endpoint ឬឯកសារ OpenAPI៖ លំហូរពីចុងដល់ចុង វដ្តជីវិត CRUD ឬជំហានបដិសេធការផ្ទៀងផ្ទាត់ ដោយតម្លៃត្រូវបានចងចាំរវាងជំហាន។",
  ],
  use: [
    "Use it to agree test intent with the team in plain language, or to feed Cucumber-style tools.",
    "ប្រើវាដើម្បីឯកភាពចេតនាតេស្តជាមួយក្រុមជាភាសាធម្មតា ឬបញ្ចូលឧបករណ៍ស្តាយ Cucumber។",
  ],
  kind: "generator",
  options: [
    ENDPOINT_BOX,
    se("scenario", ["workflow", "crud", "auth"], "workflow", "Which scenario to write.", "សេណារីយ៉ូណាដែលត្រូវសរសេរ។"),
    se("format", ["gherkin", "json"], "gherkin", "Output as Gherkin text or as suite JSON.", "លទ្ធផលជាអត្ថបទ Gherkin ឬជា suite JSON។"),
    baseUrlTestOpt(),
    tx("name", "Pet API", "Feature or suite name.", "ឈ្មោះ Feature ឬ suite។"),
    seedOpt(),
  ],
  samples: [{ input: LIST_SAMPLE }, { input: OPENAPI_SAMPLE, options: { scenario: "auth", seed: "g" } }],
  limits: lim(),
  related: ["api-test-case-generator", "api-integration-test-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "text" },
  run: fromText((text, o) => {
    const eps = parseEndpoints(text);
    const seed = seedOf(o);
    const sc = o.choice("scenario", ["workflow", "crud", "auth"] as const, "workflow");
    const tests = sc === "workflow" ? integrationCases(eps, seed) : sc === "crud" ? crudCases(eps, seed) : authCases(eps, seed, true);
    if (!tests.length)
      return fail("NO_TESTS", [
        "No steps could be derived from this input for this scenario.",
        "មិនអាចបង្កើតជំហានពីទិន្នន័យនេះសម្រាប់សេណារីយ៉ូនេះបានទេ។",
      ]);
    const suite: TestSuite = { name: o.str("name", "API") ?? "API", baseUrl: resolveBase(o, text), tests };
    return o.str("format", "gherkin") === "json"
      ? jsonOut(suite, "scenario.json", { steps: tests.length })
      : out(gherkin(suite), "scenario.feature", "text/plain", { steps: tests.length });
  }),
});

// ------------------------------------------------------------------ assertion builder

function parseJsonCheck(line: string): JsonCheck {
  const m = /^(\S+)\s+(exists|notEmpty|type\s+\w+|==\s*.+)$/.exec(line.trim());
  if (!m || !pathSegments(m[1]))
    return fail(
      "BAD_CHECK",
      [
        '"{l}" is not a JSON check. Use: $.id exists | $.items notEmpty | $.name type string | $.status == "ok".',
        '"{l}" មិនមែនជាការពិនិត្យ JSON ទេ។ ប្រើ៖ $.id exists | $.items notEmpty | $.name type string | $.status == "ok"។',
      ],
      { l: line.slice(0, 60) },
    );
  const rest = m[2];
  if (rest === "exists" || rest === "notEmpty") return { path: m[1], op: rest };
  if (rest.startsWith("type")) return { path: m[1], op: "type", value: rest.slice(4).trim() };
  try {
    return { path: m[1], op: "equals", value: JSON.parse(rest.replace(/^==\s*/, "")) };
  } catch {
    return { path: m[1], op: "equals", value: rest.replace(/^==\s*/, "") };
  }
}

const assertionBuilder = defineTool({
  nameKh: "កម្មវិធីបង្កើត API Test Assertion",
  desc: [
    "Builds assertions from a form (status, headers, JSON checks, maximum time) and prints them twice: as assertion lines for the Assertion Testers in this category and as framework code (Jest, Pytest, REST Assured or Postman).",
    "បង្កើត assertion ពីទម្រង់ (ស្ថានភាព header ការពិនិត្យ JSON ពេលអតិបរមា) ហើយបង្ហាញពីរដង៖ ជាបន្ទាត់ assertion សម្រាប់ Assertion Testers ក្នុងប្រភេទនេះ និងជាកូដ framework (Jest Pytest REST Assured ឬ Postman)។",
  ],
  use: [
    "Use it to write assertions once and reuse them in a tester and in your framework of choice.",
    "ប្រើវាដើម្បីសរសេរ assertion ម្តង រួចប្រើឡើងវិញក្នុងឧបករណ៍សាកល្បង និង framework ដែលអ្នកជ្រើស។",
  ],
  kind: "builder",
  options: [
    tx("status", "200", "Expected status: 200, 200,201, 200-299 or 2xx.", "ស្ថានភាពរំពឹង៖ 200, 200,201, 200-299 ឬ 2xx។"),
    ar(
      "headers",
      "Content-Type: contains application/json\nX-Request-Id",
      "Header checks, one per line: `Name` (must exist), `Name: contains text` or `Name: equals text`.",
      "ការពិនិត្យ header មួយបន្ទាត់ក្នុងមួយ៖ `Name` (ត្រូវមាន) `Name: contains text` ឬ `Name: equals text`។",
    ),
    ar(
      "json",
      '$.id exists\n$.name type string\n$.status == "active"',
      "JSON checks, one per line: PATH exists | notEmpty | type T | == VALUE.",
      "ការពិនិត្យ JSON មួយបន្ទាត់ក្នុងមួយ៖ PATH exists | notEmpty | type T | == VALUE។",
    ),
    nu("maxMs", 800, 0, 600000, "Maximum response time in milliseconds (0 = no check).", "ពេលឆ្លើយតបអតិបរមា គិតជាមិល្លីវិនាទី (0 = មិនពិនិត្យ)។"),
    se(
      "target",
      ["lines", "jest", "pytest", "restassured", "postman"],
      "jest",
      "Code to print after the assertion lines.",
      "កូដដែលត្រូវបង្ហាញបន្ទាប់ពីបន្ទាត់ assertion។",
    ),
    tx("method", "GET", "Method of the request the code calls.", "វិធីសាស្ត្រនៃសំណើដែលកូដហៅ។"),
    tx("path", "/users/1", "Path of the request the code calls.", "ផ្លូវនៃសំណើដែលកូដហៅ។"),
  ],
  samples: [
    { options: {} },
    {
      options: {
        status: "2xx",
        headers: "Cache-Control: contains no-store",
        json: "$.items notEmpty\n$.total type number",
        maxMs: 0,
        target: "pytest",
        method: "GET",
        path: "/items",
      },
    },
  ],
  limits: lim(["JSON paths accept identifier keys and numeric indexes only.", " ផ្លូវ JSON ទទួលតែ key ជា identifier និង index លេខប៉ុណ្ណោះ។"]),
  related: ["api-response-assertion-tester", "api-status-code-assertion-tester", "postman-test-script-generator"],
  ui: { outputLanguage: "text" },
  run: fromBoth((_text, o) => {
    const st = o.str("status", "200") ?? "200";
    const spec = parseStatus(st);
    const lines: string[] = [
      spec.kind === "exact"
        ? `status == ${spec.n}`
        : spec.kind === "set"
          ? `status in ${spec.ns.join(", ")}`
          : `status in ${spec.lo}..${spec.hi}`,
    ];
    const hdrs: Record<string, string> = {};
    for (const raw of (o.str("headers", "", false, null, 5000) ?? "").split("\n")) {
      const l = raw.trim();
      if (!l) continue;
      const m = /^([A-Za-z0-9-]+)\s*(?::\s*(contains|equals)\s+(.+))?$/.exec(l);
      if (!m || !safeKey(m[1]))
        return fail("BAD_CHECK", ['"{l}" is not a header check.', '"{l}" មិនមែនជាការពិនិត្យ header ទេ។'], { l: l.slice(0, 60) });
      lines.push(
        m[2]
          ? `header ${m[1].toLowerCase()} ${m[2] === "equals" ? "==" : "contains"} ${m[2] === "equals" ? JSON.stringify(m[3]) : m[3]}`
          : `header ${m[1].toLowerCase()} exists`,
      );
      hdrs[m[1].toLowerCase()] = m[2] === "contains" ? m[3] : "*";
    }
    const checks: JsonCheck[] = [];
    for (const raw of (o.str("json", "", false, null, 5000) ?? "").split("\n")) {
      if (!raw.trim()) continue;
      const c = parseJsonCheck(raw);
      checks.push(c);
      lines.push(
        `json ${c.path} ${c.op === "equals" ? "== " + JSON.stringify(c.value) : c.op === "type" ? "type " + String(c.value) : c.op}`,
      );
    }
    const maxMs = o.int("maxMs", 0, 0, 600000);
    if (maxMs) lines.push(`time < ${maxMs}`);
    const target = o.choice("target", ["lines", "jest", "pytest", "restassured", "postman"] as const, "jest");
    let code = "";
    if (target !== "lines") {
      const method = (o.str("method", "GET") ?? "GET").toUpperCase();
      const path = o.str("path", "/") ?? "/";
      if (!/^[A-Z]{3,7}$/.test(method) || /\s/.test(path))
        return fail("BAD_REQUEST", ["Enter a valid method and a path without spaces.", "បញ្ចូលវិធីសាស្ត្រត្រឹមត្រូវ និងផ្លូវដែលគ្មានចន្លោះ។"]);
      const suite: TestSuite = {
        name: "Assertions",
        baseUrl: "http://localhost:8080",
        tests: [
          {
            name: `${method} ${path} meets the assertions`,
            tag: "assertion",
            method,
            path,
            expect: {
              status: st,
              ...(Object.keys(hdrs).length ? { headers: hdrs } : {}),
              ...(checks.length ? { json: checks } : {}),
              ...(maxMs ? { maxMs } : {}),
            },
          },
        ],
      };
      const eo = { auth: "none" as const, baseUrl: suite.baseUrl };
      code =
        target === "jest"
          ? emitJest(suite, eo)
          : target === "pytest"
            ? emitPytest(suite, eo)
            : target === "restassured"
              ? emitRestAssured(suite, eo)
              : emitPostman(suite, eo);
    }
    return out(
      `# Assertion lines (paste into the Assertion Testers)\n${lines.join("\n")}\n${code ? `\n# ${target}\n${code}` : ""}`,
      "assertions.txt",
      "text/plain",
      { assertions: lines.length },
    );
  }),
});

// ------------------------------------------------------------------ assertion testers

const RESPONSE_SAMPLE = `HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Cache-Control: no-store
X-Request-Id: 7f3a

{"id": 7, "name": "Dara", "status": "active", "tags": ["a", "b"]}`;
const JSON_RESPONSE_SAMPLE = JSON.stringify({
  status: 201,
  headers: { "Content-Type": "application/json", Location: "/orders/9" },
  body: { orderId: 9, items: [{ sku: "A1" }] },
  timeMs: 140,
});
const RESP_BOX = box(
  "The response to test: a raw HTTP response (HTTP/1.1 200 OK ...) or JSON {status, headers, body, timeMs}.",
  "ការឆ្លើយតបដែលត្រូវសាកល្បង៖ HTTP ឆៅ (HTTP/1.1 200 OK ...) ឬ JSON {status, headers, body, timeMs}។",
);

function report(title: string, results: ReturnType<typeof evaluateAssertions>, extra = ""): ReturnType<typeof out> {
  const passed = results.filter((r) => r.ok).length;
  return out(
    `${title}: ${passed}/${results.length} passed${passed === results.length ? " (ALL PASS)" : ` (${results.length - passed} FAILED)`}\n\n${assertionReport(results).join("\n")}\n${extra}`,
    "assertion-report.txt",
    "text/plain",
    { passed, failed: results.length - passed, total: results.length },
  );
}

const respAssert = defineTool({
  nameKh: "កម្មវិធីសាកល្បង API Response Assertion",
  desc: [
    "Evaluates assertion lines against a pasted response entirely in the browser: status, header NAME, body, json PATH, time and size with operators ==, !=, <, >, exists, type, length, contains, matches and in, and shows actual values for every failure.",
    "វាយតម្លៃបន្ទាត់ assertion លើការឆ្លើយតបដែលបិទភ្ជាប់ទាំងស្រុងក្នុងកម្មវិធីរុករក៖ status header NAME body json PATH time និង size ជាមួយ operator ==, !=, <, >, exists, type, length, contains, matches និង in ហើយបង្ហាញតម្លៃពិតសម្រាប់ការបរាជ័យនីមួយៗ។",
  ],
  use: [
    "Use it to check a captured response against your expectations without writing any code.",
    "ប្រើវាដើម្បីពិនិត្យការឆ្លើយតបដែលចាប់បាន ធៀបនឹងការរំពឹងទុករបស់អ្នកដោយមិនសរសេរកូដ។",
  ],
  kind: "validator",
  options: [
    RESP_BOX,
    ar(
      "assertions",
      'status == 200\nheader content-type contains json\njson $.id exists\njson $.status == "active"\njson $.tags length == 2\nbody matches /Dara/',
      "Assertion lines (status, header NAME, body, json PATH, time, size). # starts a comment.",
      "បន្ទាត់ assertion (status header NAME body json PATH time size)។ # ចាប់ផ្តើមមតិយោបល់។",
    ),
  ],
  samples: [
    { input: RESPONSE_SAMPLE },
    {
      input: JSON_RESPONSE_SAMPLE,
      options: {
        assertions: 'status in 200..299\nheader location contains /orders\njson $.items[0].sku == "A1"\njson $.orderId > 10\ntime < 500',
      },
    },
  ],
  limits: lim([
    "Assertions run on the pasted text; the response is never fetched. Regular expressions are length-limited and nested quantifiers are refused.",
    " assertion ដំណើរការលើអត្ថបទដែលបិទភ្ជាប់ ការឆ្លើយតបមិនត្រូវបានទាញយកទេ។ regular expression ត្រូវបានកំណត់ប្រវែង ហើយ quantifier ជាន់គ្នាត្រូវបានបដិសេធ។",
  ]),
  related: ["api-status-code-assertion-tester", "api-header-assertion-tester", "api-schema-assertion-tester", "api-test-assertion-builder"],
  sensitive: true,
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText((text, o) => {
    const lines = o.str("assertions", "", false, null, 100000) ?? "";
    if (!lines.trim()) return fail("MISSING_INPUT", ["Enter at least one assertion line.", "សូមបញ្ចូលបន្ទាត់ assertion យ៉ាងហោចណាស់មួយ។"]);
    const res = parseResponseAny(text);
    return report(
      "Response assertions",
      evaluateAssertions(lines, res),
      `\nResponse: ${res.status} ${res.statusText}, ${byteLength(res.body)} bytes, ${res.headers.length} headers\n`,
    );
  }),
});

const statusAssert = defineTool({
  nameKh: "កម្មវិធីសាកល្បង API Status Code Assertion",
  desc: [
    "Checks the status code of a pasted response against an expectation (200, 200,201, 200-299 or 2xx) and explains the class and meaning of the actual code, with the usual cause when a 4xx or 5xx appears.",
    "ពិនិត្យកូដស្ថានភាពនៃការឆ្លើយតបដែលបិទភ្ជាប់ធៀបនឹងការរំពឹងទុក (200, 200,201, 200-299 ឬ 2xx) ហើយពន្យល់ថ្នាក់ និងអត្ថន័យនៃកូដពិត ជាមួយមូលហេតុធម្មតាពេលមាន 4xx ឬ 5xx។",
  ],
  use: [
    "Use it when only the status matters, for example to confirm a 201 or to see why you got a 4xx.",
    "ប្រើវាពេលមានតែស្ថានភាពសំខាន់ ឧទាហរណ៍បញ្ជាក់ 201 ឬមើលមូលហេតុដែលអ្នកបាន 4xx។",
  ],
  kind: "validator",
  options: [RESP_BOX, tx("expected", "200", "Expected status: 200, 200,201, 200-299 or 2xx.", "ស្ថានភាពរំពឹង៖ 200, 200,201, 200-299 ឬ 2xx។")],
  samples: [
    { input: RESPONSE_SAMPLE },
    { input: "HTTP/1.1 429 Too Many Requests\nRetry-After: 30\n\n{}", options: { expected: "200,201" } },
  ],
  limits: lim(),
  related: ["api-response-assertion-tester", "mock-error-response-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText((text, o) => {
    const exp = o.str("expected", "200") ?? "200";
    const spec = parseStatus(exp);
    const res = parseResponseAny(text);
    const ok = statusMatches(spec, res.status);
    const cls =
      res.status >= 500
        ? "server error (5xx): the server failed; retry later or inspect server logs"
        : res.status >= 400
          ? "client error (4xx): the request was refused; check the URL, credentials and body"
          : res.status >= 300
            ? "redirection (3xx): follow the Location header"
            : res.status >= 200
              ? "success (2xx)"
              : "informational (1xx)";
    const hint: Record<number, string> = {
      400: "Malformed request or failed validation.",
      401: "Missing or invalid credentials (check WWW-Authenticate).",
      403: "Authenticated but not allowed.",
      404: "Unknown path or id.",
      405: "Method not allowed (see Allow).",
      409: "State conflict, for example a duplicate.",
      415: "Unsupported Content-Type.",
      422: "Semantic validation failed.",
      429: "Rate limited (see Retry-After).",
      500: "Unhandled server error.",
      502: "Bad gateway: the upstream failed.",
      503: "Unavailable or overloaded (see Retry-After).",
      504: "Upstream timeout.",
    };
    return out(
      `${ok ? "PASS" : "FAIL"}  status ${res.status} ${res.statusText} ${ok ? "matches" : "does not match"} expected ${exp}\nClass: ${cls}\n${hint[res.status] ? `Usual cause: ${hint[res.status]}\n` : ""}`,
      "status-assertion.txt",
      "text/plain",
      { passed: ok ? 1 : 0, failed: ok ? 0 : 1, status: res.status },
    );
  }),
});

const headerAssert = defineTool({
  nameKh: "កម្មវិធីសាកល្បង API Header Assertion",
  desc: [
    "Checks the headers of a pasted response: must exist, must be absent, equals or contains, one rule per line, with case-insensitive names and the actual value shown for every failure.",
    "ពិនិត្យ header នៃការឆ្លើយតបដែលបិទភ្ជាប់៖ ត្រូវមាន ត្រូវអវត្តមាន equals ឬ contains មួយច្បាប់ក្នុងមួយបន្ទាត់ ឈ្មោះមិនប្រកាន់អក្សរតូចធំ ហើយបង្ហាញតម្លៃពិតសម្រាប់ការបរាជ័យនីមួយៗ។",
  ],
  use: [
    "Use it to verify cache, CORS and security headers of a response you captured.",
    "ប្រើវាដើម្បីផ្ទៀងផ្ទាត់ header cache CORS និងសុវត្ថិភាពនៃការឆ្លើយតបដែលអ្នកបានចាប់។",
  ],
  kind: "validator",
  options: [
    RESP_BOX,
    ar(
      "rules",
      "Content-Type: contains application/json\nCache-Control: equals no-store\nX-Request-Id\n!Server",
      "One rule per line: `Name` (exists), `!Name` (absent), `Name: contains text`, `Name: equals text`.",
      "ច្បាប់មួយបន្ទាត់ក្នុងមួយ៖ `Name` (មាន) `!Name` (អវត្តមាន) `Name: contains text` `Name: equals text`។",
    ),
  ],
  samples: [
    { input: RESPONSE_SAMPLE },
    {
      input: "HTTP/1.1 200 OK\nStrict-Transport-Security: max-age=63072000\nX-Content-Type-Options: nosniff\n\n",
      options: {
        rules:
          "Strict-Transport-Security: contains includeSubDomains\nX-Content-Type-Options: equals nosniff\nContent-Security-Policy\n!X-Powered-By",
      },
    },
  ],
  limits: lim(),
  related: ["api-response-assertion-tester", "mock-api-response-header-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText((text, o) => {
    const rules = o.str("rules", "", false, null, 20000) ?? "";
    const lines: string[] = [];
    for (const raw of rules.split("\n")) {
      const l = raw.trim();
      if (!l || l.startsWith("#")) continue;
      const m = /^(!?)([A-Za-z0-9!#$%&'*+.^_`|~-]+)\s*(?::\s*(contains|equals)\s+(.+))?$/.exec(l);
      if (!m || !safeKey(m[2].toLowerCase()))
        return fail("BAD_CHECK", ['"{l}" is not a header rule.', '"{l}" មិនមែនជាច្បាប់ header ទេ។'], { l: l.slice(0, 60) });
      const n = m[2].toLowerCase();
      lines.push(
        m[1]
          ? `header ${n} missing`
          : m[3] === "equals"
            ? `header ${n} == ${JSON.stringify(m[4])}`
            : m[3] === "contains"
              ? `header ${n} contains ${m[4]}`
              : `header ${n} exists`,
      );
    }
    if (!lines.length) return fail("MISSING_INPUT", ["Enter at least one header rule.", "សូមបញ្ចូលច្បាប់ header យ៉ាងហោចណាស់មួយ។"]);
    const res = parseResponseAny(text);
    return report(
      "Header assertions",
      evaluateAssertions(lines.join("\n"), res),
      `\nHeaders in the response: ${res.headers.map((h) => h.name).join(", ") || "(none)"}\n`,
    );
  }),
});

const schemaAssert = defineTool({
  nameKh: "កម្មវិធីសាកល្បង API Schema Assertion",
  desc: [
    "Validates the JSON body of a pasted response against a JSON Schema (draft-07, 2019-09 or 2020-12 with formats) and lists every violation with its JSON pointer, keyword and message.",
    "ផ្ទៀងផ្ទាត់ខ្លឹមសារ JSON នៃការឆ្លើយតបដែលបិទភ្ជាប់ធៀបនឹង JSON Schema (draft-07 2019-09 ឬ 2020-12 ជាមួយ format) ហើយរាយការបំពានទាំងអស់ជាមួយ JSON pointer keyword និងសារ។",
  ],
  use: ["Use it to confirm that a real response still satisfies the contract.", "ប្រើវាដើម្បីបញ្ជាក់ថាការឆ្លើយតបពិតនៅតែបំពេញកិច្ចសន្យា។"],
  kind: "validator",
  options: [
    RESP_BOX,
    ar(
      "schema",
      '{"type":"object","required":["id","name","status"],"properties":{"id":{"type":"integer"},"name":{"type":"string","minLength":1},"status":{"enum":["active","blocked"]},"tags":{"type":"array","items":{"type":"string"}}},"additionalProperties":false}',
      "The JSON Schema (JSON or YAML).",
      "JSON Schema (JSON ឬ YAML)។",
    ),
    se("draft", ["auto", "2020-12", "2019-09", "draft-07"], "auto", "JSON Schema draft.", "កំណែ JSON Schema។"),
  ],
  samples: [
    { input: RESPONSE_SAMPLE },
    {
      input: JSON_RESPONSE_SAMPLE,
      options: {
        schema:
          '{"type":"object","required":["orderId","items","total"],"properties":{"orderId":{"type":"string"},"items":{"type":"array","minItems":2}}}',
      },
    },
  ],
  limits: lim([
    "Remote $ref are never fetched; the schema must be self-contained or use local references.",
    " $ref ពីចម្ងាយមិនត្រូវបានទាញយកទេ schema ត្រូវតែដាច់ខ្លួន ឬប្រើ reference ក្នុងឯកសារ។",
  ]),
  related: ["api-response-assertion-tester", "api-contract-test-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromText((text, o) => {
    const res = parseResponseAny(text);
    let body: unknown;
    try {
      body = JSON.parse(res.body);
    } catch {
      return fail("BODY_NOT_JSON", [
        "The response body is not JSON, so it cannot be validated against a JSON Schema.",
        "ខ្លឹមសារឆ្លើយតបមិនមែនជា JSON ទេ ដូច្នេះមិនអាចផ្ទៀងផ្ទាត់តាម JSON Schema បានទេ។",
      ]);
    }
    const schema = parseDoc(o.str("schema", "", false, null, 500000) ?? "", "schema");
    const { draft } = detectDraft(schema, o.str("draft", "auto") ?? "auto");
    const problems = validateData(schema, body, draft);
    const head = problems.length ? `FAIL  ${problems.length} violation(s) against ${draft}` : `PASS  the body is valid against ${draft}`;
    return out(
      `${head}\n${problems.map((p) => `- ${p.pointer}  [${p.keyword}]  ${p.message}`).join("\n")}\n`,
      "schema-assertion.txt",
      "text/plain",
      { passed: problems.length ? 0 : 1, failed: problems.length ? 1 : 0, violations: problems.length },
    );
  }),
});

// ------------------------------------------------------------------ strategy generators

const authGen = genTool({
  nameKh: "កម្មវិធីបង្កើត API Authentication Test",
  desc: [
    "Generates authentication tests for each endpoint: no credentials, invalid bearer token, malformed Authorization header and empty bearer must be rejected, while valid credentials must succeed. Credentials are environment placeholders.",
    "បង្កើតតេស្តការផ្ទៀងផ្ទាត់សម្រាប់ endpoint នីមួយៗ៖ គ្មាន credentials bearer token មិនត្រឹមត្រូវ header Authorization ខុសទម្រង់ និង bearer ទទេ ត្រូវតែត្រូវបានបដិសេធ ខណៈ credentials ត្រឹមត្រូវត្រូវតែជោគជ័យ។ credentials ជាកន្លែងដាក់ environment។",
  ],
  use: [
    "Use it to prove that protected endpoints really reject unauthenticated calls.",
    "ប្រើវាដើម្បីបញ្ជាក់ថា endpoint ដែលការពារបដិសេធការហៅដែលមិនបានផ្ទៀងផ្ទាត់ពិតប្រាកដ។",
  ],
  samples: [{ input: LIST_SAMPLE }, { input: OPENAPI_SAMPLE, options: { allEndpoints: true, unauthorized: "401,403" } }],
  extra: [
    bo("allEndpoints", false, "Also test endpoints that are not marked as protected.", "សាកល្បង endpoint ដែលមិនបានសម្គាល់ថាការពារផងដែរ។"),
    tx(
      "unauthorized",
      "401",
      "Accepted status for a rejected call: 401 or 401,403.",
      "ស្ថានភាពទទួលយកសម្រាប់ការហៅដែលត្រូវបានបដិសេធ៖ 401 ឬ 401,403។",
    ),
  ],
  related: ["api-negative-test-generator", "junit-api-test-generator"],
  sensitive: true,
  build: (eps, o, seed) => {
    const all = o.bool("allEndpoints", false);
    const target = all ? eps : eps.filter((e) => e.auth);
    if (!target.length)
      return fail("NO_PROTECTED", [
        "No endpoint is marked as protected. Add [auth] to an endpoint line, define security in OpenAPI or enable allEndpoints.",
        "គ្មាន endpoint ណាត្រូវបានសម្គាល់ថាការពារទេ។ បន្ថែម [auth] ទៅបន្ទាត់ endpoint កំណត់ security ក្នុង OpenAPI ឬបើក allEndpoints។",
      ]);
    return { tests: authCases(eps, seed, !all, o.str("unauthorized", "401") ?? "401") };
  },
});

const crudGen = genTool({
  nameKh: "កម្មវិធីបង្កើត API CRUD Test",
  desc: [
    "Generates the CRUD life cycle per resource: create (capturing the new id), read, list, update, delete and read-after-delete returning 404, chained with a captured variable so each step uses the real id.",
    "បង្កើតវដ្តជីវិត CRUD ក្នុងមួយធនធាន៖ បង្កើត (ចាប់ id ថ្មី) អាន បញ្ជី កែប្រែ លុប និងអានក្រោយលុបត្រឡប់ 404 ចងជាមួយអថេរដែលចាប់ ដូច្នេះជំហាននីមួយៗប្រើ id ពិត។",
  ],
  use: ["Use it for the main happy path of any resource API.", "ប្រើវាសម្រាប់ផ្លូវជោគជ័យចម្បងនៃ API ធនធានណាមួយ។"],
  samples: [{ input: LIST_SAMPLE }, { input: OPENAPI_SAMPLE, options: { idPath: "$.id", seed: "crud" } }],
  extra: [tx("idPath", "$.id", "JSON path of the id in the create response.", "ផ្លូវ JSON នៃ id ក្នុងការឆ្លើយតបបង្កើត។")],
  related: ["api-integration-test-generator", "mock-crud-api-generator"],
  build: (eps, o, seed) => ({ tests: crudCases(eps, seed, o.str("idPath", "$.id") ?? "$.id") }),
});

const pagGen = genTool({
  nameKh: "កម្មវិធីបង្កើត API Pagination Test",
  desc: [
    "Generates pagination tests for every collection endpoint: first and second page, far beyond the last page, zero and negative page or offset, oversized and non-numeric size, and invalid or tampered cursors, with tolerant status sets.",
    "បង្កើតតេស្តការបែងចែកទំព័រសម្រាប់ endpoint បណ្តុំនីមួយៗ៖ ទំព័រទីមួយ និងទីពីរ លើសទំព័រចុងក្រោយ page ឬ offset សូន្យ និងអវិជ្ជមាន ទំហំធំពេក និងមិនមែនជាលេខ និង cursor មិនត្រឹមត្រូវ ឬត្រូវបានកែប្រែ ជាមួយសំណុំស្ថានភាពអនុគ្រោះ។",
  ],
  use: [
    "Use it to catch off-by-one and unbounded-size bugs in list endpoints.",
    "ប្រើវាដើម្បីចាប់កំហុស off-by-one និងទំហំគ្មានព្រំដែនក្នុង endpoint បញ្ជី។",
  ],
  samples: [{ input: LIST_SAMPLE }, { input: OPENAPI_SAMPLE, options: { style: "offset" } }],
  extra: [
    se("style", ["page", "offset", "cursor"], "page", "Pagination style of the API under test.", "រចនាបថបែងចែកទំព័រនៃ API ដែលកំពុងសាកល្បង។"),
  ],
  related: ["mock-paginated-api-generator", "api-boundary-test-generator"],
  build: (eps, o) => ({ tests: paginationCases(eps, o.choice("style", ["page", "offset", "cursor"] as const, "page")) }),
});

const negGen = genTool({
  nameKh: "កម្មវិធីបង្កើត API Negative Test",
  desc: [
    "Generates negative tests: malformed JSON, empty body, wrong content type, missing required fields, wrong types per field, an injection payload, unknown ids and disallowed methods, each expecting a client error and never a 5xx.",
    "បង្កើតតេស្តអវិជ្ជមាន៖ JSON ខុសទម្រង់ ខ្លឹមសារទទេ content type ខុស វាលចាំបាច់បាត់ ប្រភេទខុសក្នុងវាលនីមួយៗ payload injection id មិនស្គាល់ និងវិធីសាស្ត្រមិនអនុញ្ញាត ដែលនីមួយៗរំពឹងកំហុស client ហើយមិនដែល 5xx។",
  ],
  use: [
    "Use it to check that the API fails safely and with the right status for bad input.",
    "ប្រើវាដើម្បីពិនិត្យថា API បរាជ័យដោយសុវត្ថិភាព និងដោយស្ថានភាពត្រឹមត្រូវសម្រាប់ការបញ្ចូលអាក្រក់។",
  ],
  samples: [{ input: LIST_SAMPLE }, { input: OPENAPI_SAMPLE, options: { seed: "neg" } }],
  related: ["api-boundary-test-generator", "api-authentication-test-generator"],
  build: (eps, _o, seed) => ({ tests: negativeCases(eps, seed) }),
});

const bndGen = genTool({
  nameKh: "កម្មវិធីបង្កើត API Boundary Test",
  desc: [
    "Derives boundary tests from the request schemas: one below and at minLength/minimum, at and one above maxLength/maximum/maxItems, values outside an enum, and zero, negative and huge path ids. Properties without limits are reported in the notes.",
    "បង្កើតតេស្តព្រំដែនពី schema សំណើ៖ មួយក្រោម និងត្រង់ minLength/minimum ត្រង់ និងមួយលើស maxLength/maximum/maxItems តម្លៃក្រៅ enum និង id ក្នុងផ្លូវសូន្យ អវិជ្ជមាន និងធំ។ លក្ខណៈគ្មានដែនកំណត់ត្រូវបានរាយការក្នុងកំណត់ចំណាំ។",
  ],
  use: ["Use it for validation rules that are easy to get off by one.", "ប្រើវាសម្រាប់ច្បាប់ផ្ទៀងផ្ទាត់ដែលងាយខុសមួយឯកតា។"],
  samples: [{ input: OPENAPI_SAMPLE }, { input: "POST /items -> 201\nGET /items/{id} -> 200", options: { seed: "b" } }],
  related: ["api-negative-test-generator", "api-test-data-generator"],
  limits: [
    "Boundaries come from the request schema, so endpoint lists without a schema only get id boundaries.",
    " ព្រំដែនមកពី schema សំណើ ដូច្នេះបញ្ជី endpoint គ្មាន schema ទទួលបានតែព្រំដែន id។",
  ],
  build: (eps, _o, seed) => {
    const r = boundaryCases(eps, seed);
    return { tests: r.cases, notes: r.notes };
  },
});

const intGen = genTool({
  nameKh: "កម្មវិធីបង្កើត API Integration Test",
  desc: [
    "Chains every endpoint into one ordered workflow (create, read, update, delete per resource) and carries the created ids through the later steps as variables.",
    "ភ្ជាប់ endpoint ទាំងអស់ទៅជាលំហូរតាមលំដាប់មួយ (បង្កើត អាន កែប្រែ លុបក្នុងមួយធនធាន) ហើយយក id ដែលបានបង្កើតទៅជំហានក្រោយជាអថេរ។",
  ],
  use: [
    "Use it when you want one test that exercises the whole API in a realistic order.",
    "ប្រើវាពេលអ្នកចង់បានតេស្តមួយដែលប្រើ API ទាំងមូលតាមលំដាប់ជាក់ស្តែង។",
  ],
  samples: [{ input: LIST_SAMPLE }, { input: OPENAPI_SAMPLE, options: { seed: "i" } }],
  related: ["api-crud-test-generator", "api-test-scenario-generator"],
  build: (eps, _o, seed) => ({ tests: integrationCases(eps, seed) }),
});

function baselinesFrom(text: string, o: import("../../shared/opts").Opts): Baseline[] {
  const t = text.trim();
  if (t.startsWith("[") || (t.startsWith("{") && /"(request|response)"/.test(t))) {
    const j = parseDoc(t, "baseline");
    const list = Array.isArray(j) ? j : [j];
    return list.slice(0, 300).map((x, i) => {
      if (!isObj(x)) return fail("BAD_BASELINE", ["Baseline item {i} must be an object.", "ធាតុ baseline {i} ត្រូវតែជា object។"], { i });
      const req = isObj(x.request) ? x.request : x;
      const resp = isObj(x.response) ? x.response : x;
      const method = String(req.method ?? "GET").toUpperCase();
      let path = String(req.path ?? req.url ?? "");
      if (/^https?:\/\//i.test(path)) {
        try {
          const u = new URL(path);
          path = u.pathname + u.search;
        } catch {
          /* keep */
        }
      }
      const status = Number(resp.status ?? resp.statusCode);
      if (!path.startsWith("/") || !Number.isInteger(status))
        return fail(
          "BAD_BASELINE",
          [
            "Baseline item {i} needs a path starting with / and a numeric status.",
            "ធាតុ baseline {i} ត្រូវការផ្លូវចាប់ផ្តើមដោយ / និងស្ថានភាពជាលេខ។",
          ],
          { i },
        );
      let body: unknown = resp.body;
      if (typeof body === "string") {
        try {
          body = JSON.parse(body);
        } catch {
          body = undefined;
        }
      }
      return {
        method,
        path,
        status,
        headers: isObj(resp.headers) ? (resp.headers as Record<string, string>) : undefined,
        body,
        requestBody: isObj(req) ? req.body : undefined,
      };
    });
  }
  const res = parseResponseAny(t);
  let body: unknown;
  try {
    body = JSON.parse(res.body);
  } catch {
    body = undefined;
  }
  const path = o.str("path", "/") ?? "/";
  return [
    {
      method: (o.str("method", "GET") ?? "GET").toUpperCase(),
      path: path.startsWith("/") ? path : "/" + path,
      status: res.status,
      headers: Object.fromEntries(res.headers.map((h) => [h.name, h.value])),
      body,
    },
  ];
}

const regGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត API Regression Test",
  desc: [
    "Turns recorded responses (a JSON list of request/response pairs or one pasted HTTP response) into regression tests that pin the status, content type, every top-level property with its type or exact value, and a full inferred JSON Schema.",
    "បំប្លែងការឆ្លើយតបដែលបានកត់ត្រា (បញ្ជី JSON នៃគូសំណើ/ការឆ្លើយតប ឬការឆ្លើយតប HTTP មួយដែលបិទភ្ជាប់) ទៅជាតេស្តតំរែតំរង់ដែលចាក់សោស្ថានភាព content type គ្រប់លក្ខណៈកម្រិតកំពូលជាមួយប្រភេទ ឬតម្លៃពិត និង JSON Schema ដែលបានសន្និដ្ឋានពេញលេញ។",
  ],
  use: [
    "Use it before a refactor or upgrade to freeze today's behaviour and see what changes afterwards.",
    "ប្រើវាមុនការ refactor ឬអាប់ក្រេដ ដើម្បីបង្កក់ឥរិយាបថថ្ងៃនេះ ហើយមើលអ្វីផ្លាស់ប្តូរក្រោយ។",
  ],
  kind: "generator",
  options: [
    box(
      "JSON list of {request:{method,url|path,body}, response:{status,headers,body}} or one raw HTTP response.",
      "បញ្ជី JSON នៃ {request:{method,url|path,body}, response:{status,headers,body}} ឬការឆ្លើយតប HTTP ឆៅមួយ។",
    ),
    se(
      "strictness",
      ["structure", "values"],
      "structure",
      "Pin only types (structure) or also exact scalar values.",
      "ចាក់សោតែប្រភេទ (structure) ឬតម្លៃ scalar ពិតផង។",
    ),
    tx("method", "GET", "Method when a raw HTTP response is pasted.", "វិធីសាស្ត្រពេលបិទភ្ជាប់ការឆ្លើយតប HTTP ឆៅ។"),
    tx("path", "/users/7", "Path when a raw HTTP response is pasted.", "ផ្លូវពេលបិទភ្ជាប់ការឆ្លើយតប HTTP ឆៅ។"),
    ...suiteOpts(),
  ],
  samples: [
    { input: RESPONSE_SAMPLE, options: { path: "/users/7" } },
    {
      input: JSON.stringify([
        {
          request: { method: "GET", url: "https://api.example.test/orders/1" },
          response: { status: 200, headers: { "Content-Type": "application/json" }, body: { id: 1, state: "paid", lines: [{ sku: "A" }] } },
        },
        { request: { method: "POST", path: "/orders", body: { sku: "A" } }, response: { status: 201, body: { id: 2 } } },
      ]),
      options: { strictness: "values", format: "markdown" },
    },
  ],
  limits: lim([
    "Values that change between runs (ids, timestamps) should be recorded with strictness=structure.",
    " តម្លៃដែលប្តូររាល់ពេលដំណើរការ (id ពេលវេលា) គួរកត់ត្រាជាមួយ strictness=structure។",
  ]),
  related: ["api-contract-test-generator", "api-response-assertion-tester"],
  ui: { inputLanguage: "json", outputLanguage: "json" },
  sensitive: true,
  run: fromText((text, o) => {
    const base = baselinesFrom(text, o);
    const tests = regressionCases(base, o.str("strictness", "structure") === "values" ? "values" : "structure");
    return suiteOut(
      { name: o.str("name", "Regression") ?? "Regression", baseUrl: o.str("baseUrl", "") || "https://api.example.test", tests },
      o,
    );
  }),
});

const contractGen = genTool({
  nameKh: "កម្មវិធីបង្កើត API Contract Test",
  desc: [
    "Generates contract tests from an OpenAPI document: for each operation the documented status, the content type and the full response JSON Schema (with local references inlined) must match what the server returns.",
    "បង្កើតតេស្តកិច្ចសន្យាពីឯកសារ OpenAPI៖ សម្រាប់ប្រតិបត្តិការនីមួយៗ ស្ថានភាពដែលមានឯកសារ content type និង JSON Schema ឆ្លើយតបពេញលេញ (បញ្ចូល reference ក្នុងឯកសារ) ត្រូវតែត្រូវនឹងអ្វីដែល server ត្រឡប់។",
  ],
  use: [
    "Use it to catch drift between the OpenAPI document and the running service.",
    "ប្រើវាដើម្បីចាប់ភាពលម្អៀងរវាងឯកសារ OpenAPI និងសេវាកម្មដែលកំពុងដំណើរការ។",
  ],
  samples: [{ input: OPENAPI_SAMPLE }, { input: "GET /health -> 200\nGET /users/{id} -> 200", options: { seed: "c" } }],
  related: ["pact-contract-test-generator", "api-schema-assertion-tester"],
  limits: [
    "Endpoint lists have no schemas, so only the status and content type are checked there.",
    " បញ្ជី endpoint គ្មាន schema ដូច្នេះត្រួតពិនិត្យតែស្ថានភាព និង content type ប៉ុណ្ណោះ។",
  ],
  build: (eps, _o, seed) => {
    const r = contractCases(eps, seed);
    return { tests: r.cases, notes: r.notes };
  },
});

const smokeGen = genTool({
  nameKh: "កម្មវិធីបង្កើត API Smoke Test",
  desc: [
    "Generates a fast read-only smoke suite: health and status endpoints first, then every GET and HEAD endpoint must answer 2xx within a time budget. Write operations are never included.",
    "បង្កើតស៊ុតសាកល្បងលឿនបែបអានតែប៉ុណ្ណោះ៖ endpoint health និង status មុន បន្ទាប់មកគ្រប់ endpoint GET និង HEAD ត្រូវតែឆ្លើយ 2xx ក្នុងថវិកាពេល។ ប្រតិបត្តិការសរសេរមិនត្រូវបានរួមបញ្ចូលទេ។",
  ],
  use: [
    "Use it right after a deployment to see within seconds whether the service is alive.",
    "ប្រើវាភ្លាមៗបន្ទាប់ពីដាក់ពង្រាយ ដើម្បីមើលក្នុងរយៈពេលប៉ុន្មានវិនាទីថាសេវាកម្មនៅរស់ឬទេ។",
  ],
  samples: [{ input: LIST_SAMPLE }, { input: OPENAPI_SAMPLE, options: { maxMs: 500 } }],
  extra: [
    nu("maxMs", 2000, 50, 60000, "Maximum response time for every check in milliseconds.", "ពេលឆ្លើយតបអតិបរមាសម្រាប់ការពិនិត្យនីមួយៗ គិតជាមិល្លីវិនាទី។"),
  ],
  related: ["api-test-case-generator", "newman-test-command-generator"],
  build: (eps, o, seed) => ({ tests: smokeCases(eps, seed, o.int("maxMs", 2000, 50, 60000)) }),
});

// ------------------------------------------------------------------ test data

const testDataGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត API Test Data",
  desc: [
    "From a JSON Schema (or an OpenAPI component) builds a valid request body plus one invalid variant per property: null, wrong type, empty string, too long, special characters, out of range and a missing required field, ready to post in tests.",
    "ពី JSON Schema (ឬ component OpenAPI) បង្កើតខ្លឹមសារសំណើត្រឹមត្រូវ បូកវ៉ារ្យ៉ង់មិនត្រឹមត្រូវមួយក្នុងមួយលក្ខណៈ៖ null ប្រភេទខុស ខ្សែទទេ វែងពេក តួអក្សរពិសេស ក្រៅដែន និងវាលចាំបាច់បាត់ ដែលរួចរាល់សម្រាប់ផ្ញើក្នុងតេស្ត។",
  ],
  use: [
    "Use it to get valid and invalid payloads for data-driven tests without writing them by hand.",
    "ប្រើវាដើម្បីទទួលបាន payload ត្រឹមត្រូវ និងមិនត្រឹមត្រូវសម្រាប់តេស្តដែលជំរុញដោយទិន្នន័យ ដោយមិនសរសេរដោយដៃ។",
  ],
  kind: "generator",
  options: [
    box(
      "A JSON Schema of the request body (JSON or YAML), or an OpenAPI document with schemaRef.",
      "JSON Schema នៃខ្លឹមសារសំណើ (JSON ឬ YAML) ឬឯកសារ OpenAPI ជាមួយ schemaRef។",
    ),
    tx(
      "schemaRef",
      "",
      "Local $ref inside an OpenAPI document, for example #/components/schemas/NewPet.",
      "$ref ក្នុងឯកសារ OpenAPI ឧទាហរណ៍ #/components/schemas/NewPet។",
    ),
    seedOpt(),
  ],
  samples: [
    {
      input:
        '{"type":"object","required":["name","age"],"properties":{"name":{"type":"string","minLength":1,"maxLength":30},"age":{"type":"integer","minimum":0,"maximum":120},"email":{"type":"string","format":"email"}}}',
    },
    { input: OPENAPI_SAMPLE, options: { schemaRef: "#/components/schemas/NewPet", seed: "td" } },
  ],
  limits: lim([
    "Variants are generic mutations; business rules still need hand-written cases.",
    " វ៉ារ្យ៉ង់ជាការផ្លាស់ប្តូរទូទៅ ច្បាប់អាជីវកម្មនៅតែត្រូវការករណីសរសេរដោយដៃ។",
  ]),
  related: ["api-boundary-test-generator", "api-test-dataset-generator"],
  ui: { inputLanguage: "json", outputLanguage: "json" },
  run: fromText((text, o) => {
    const doc = parseDoc(text, "schema");
    const ref = (o.str("schemaRef", "", false, null, 300) ?? "").trim();
    const schema: unknown = ref ? resolveRef(doc, ref) : doc;
    if (schema === undefined)
      return fail("BAD_REF", ["The reference {r} was not found in the document.", "រកមិនឃើញ reference {r} ក្នុងឯកសារទេ។"], { r: ref });
    const f = new Faker(seedOf(o));
    const valid = genFromSchema(schema, { faker: f, root: doc }) as Obj;
    if (!isObj(valid)) return fail("NOT_OBJECT", ["The schema must describe an object.", "schema ត្រូវពណ៌នា object។"]);
    const props = isObj((schema as Obj).properties) ? ((schema as Obj).properties as Obj) : {};
    const required = Array.isArray((schema as Obj).required) ? ((schema as Obj).required as string[]) : [];
    const invalid: { field: string; case: string; body: Obj }[] = [];
    const add = (field: string, c: string, v: unknown) => {
      invalid.push({ field, case: c, body: { ...valid, [field]: v } });
    };
    for (const k of Object.keys(props)) {
      if (!safeKey(k)) continue;
      add(k, "null", null);
      add(k, "empty string", "");
      add(k, "wrong type (object)", {});
      add(k, "very long string (5000)", "x".repeat(5000));
      add(k, "special characters", "<script>alert(1)</script> ' OR 1=1 -- \u0000".replace(/\u0000/g, ""));
      add(k, "negative number", -1);
      add(k, "huge number", 1e21);
    }
    for (const k of required) {
      if (!safeKey(k)) continue;
      const rest = { ...valid };
      delete rest[k];
      invalid.push({ field: k, case: "missing required field", body: rest });
    }
    return jsonOut({ valid, invalid: invalid.slice(0, 200) }, "test-data.json", { invalid: Math.min(invalid.length, 200) });
  }),
});

// ------------------------------------------------------------------ report

const REPORT_SAMPLE = `<?xml version="1.0"?>
<testsuites><testsuite name="OrderApiTest" tests="3" failures="1">
<testcase classname="OrderApiTest" name="createsOrder" time="0.210"/>
<testcase classname="OrderApiTest" name="listsOrders" time="1.450"/>
<testcase classname="OrderApiTest" name="rejectsBadInput" time="0.090"><failure message="expected 400 but was 500">AssertionError</failure></testcase>
</testsuite></testsuites>`;
const reportGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត API Test Report",
  desc: [
    "Reads JUnit XML, Newman JSON or simple PASS/FAIL lines and writes a Markdown or HTML report with pass rate, totals, time per suite, the slowest tests and every failure message. XML is read without loading DTDs or external entities and HTML output is escaped.",
    "អាន JUnit XML Newman JSON ឬបន្ទាត់ PASS/FAIL សាមញ្ញ ហើយសរសេររបាយការណ៍ Markdown ឬ HTML ជាមួយអត្រាជាប់ ចំនួនសរុប ពេលក្នុងមួយ suite តេស្តយឺតបំផុត និងសារបរាជ័យនីមួយៗ។ XML ត្រូវបានអានដោយមិនផ្ទុក DTD ឬ entity ខាងក្រៅ ហើយលទ្ធផល HTML ត្រូវបាន escape។",
  ],
  use: [
    "Use it to share CI results as a readable page or to paste a summary into a pull request.",
    "ប្រើវាដើម្បីចែករំលែកលទ្ធផល CI ជាទំព័រអាចអានបាន ឬបិទភ្ជាប់សេចក្តីសង្ខេបក្នុង pull request។",
  ],
  kind: "generator",
  options: [
    box(
      "JUnit XML, Newman JSON export, or lines like: PASS name 120ms / FAIL name 300ms - message.",
      "JUnit XML ការនាំចេញ Newman JSON ឬបន្ទាត់ដូចជា៖ PASS name 120ms / FAIL name 300ms - message។",
    ),
    se("format", ["markdown", "html"], "markdown", "Report format.", "ទម្រង់របាយការណ៍។"),
    tx("title", "API test report", "Report title.", "ចំណងជើងរបាយការណ៍។"),
    nu("top", 5, 1, 50, "How many slowest tests to list.", "ចំនួនតេស្តយឺតបំផុតដែលត្រូវរាយ។"),
  ],
  samples: [
    { input: REPORT_SAMPLE },
    {
      input: "PASS login works 120ms\nPASS lists items 80ms\nFAIL deletes item 950ms - expected 204 got 500\nSKIP flaky export",
      options: { format: "html", title: "Smoke <run> #4" },
    },
  ],
  limits: lim([
    "Readers cover the common JUnit and Newman shapes; other formats should be converted to PASS/FAIL lines first.",
    " កម្មវិធីអានគ្របដណ្តប់ទម្រង់ JUnit និង Newman ទូទៅ ទម្រង់ផ្សេងគួរបំប្លែងជាបន្ទាត់ PASS/FAIL មុន។",
  ]),
  related: ["newman-test-command-generator", "api-smoke-test-generator"],
  ui: { inputLanguage: "text", outputLanguage: "markdown" },
  run: fromText((text, o) => {
    const { results, format } = parseResults(text);
    if (!results.length) return fail("NO_RESULTS", ["No test results were found in the input.", "រកមិនឃើញលទ្ធផលតេស្តក្នុងទិន្នន័យបញ្ចូលទេ។"]);
    const s = summarize(results, o.int("top", 5, 1, 50));
    const title = o.str("title", "API test report") ?? "API test report";
    const html = o.str("format", "markdown") === "html";
    return out(
      html ? toHtml(title, s) : toMarkdown(title, s),
      html ? "test-report.html" : "test-report.md",
      html ? "text/html" : "text/markdown",
      { passRate: s.passRate, total: s.total, failed: s.failed, format },
    );
  }),
});

// ------------------------------------------------------------------ collection

const collectionGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត API Test Collection",
  desc: [
    "Builds a Postman Collection v2.1 with real test scripts from an endpoint list or OpenAPI document: folders per strategy, {{baseUrl}} and auth variables, pm.test assertions and captured variables, ready for Postman or Newman.",
    "បង្កើត Postman Collection v2.1 ជាមួយស្គ្រីបតេស្តពិតពី endpoint ឬឯកសារ OpenAPI៖ ថតក្នុងមួយយុទ្ធសាស្ត្រ អថេរ {{baseUrl}} និង auth, pm.test assertion និងអថេរដែលចាប់ ត្រៀមសម្រាប់ Postman ឬ Newman។",
  ],
  use: [
    "Use it to get an importable collection that already asserts status, headers and body shape.",
    "ប្រើវាដើម្បីទទួលបាន collection ដែលអាចនាំចូលបាន ដែលពិនិត្យស្ថានភាព header និងរូបរាងខ្លឹមសាររួចហើយ។",
  ],
  kind: "generator",
  sensitive: true,
  options: [
    ENDPOINT_BOX,
    tx("types", "positive,negative", `Comma separated strategies: ${typeList.join(", ")}.`, `យុទ្ធសាស្ត្របំបែកដោយក្បៀស៖ ${typeList.join(", ")}។`),
    se(
      "auth",
      ["none", "bearer", "basic", "apikey"],
      "bearer",
      "Collection-level authorization (values are Postman variables, never stored).",
      "ការអនុញ្ញាតកម្រិត collection (តម្លៃជាអថេរ Postman មិនរក្សាទុកទេ)។",
    ),
    baseUrlTestOpt(),
    tx("name", "API tests", "Collection name.", "ឈ្មោះ collection។"),
    seedOpt(),
  ],
  samples: [
    { input: LIST_SAMPLE },
    { input: OPENAPI_SAMPLE, options: { types: "positive,smoke,crud", auth: "apikey", name: "Pets", seed: "p" } },
  ],
  limits: lim([
    "Secrets are Postman variables (API_TOKEN, API_BASIC, API_KEY) that you fill in the environment.",
    " secret ជាអថេរ Postman (API_TOKEN API_BASIC API_KEY) ដែលអ្នកបំពេញក្នុង environment។",
  ]),
  related: ["postman-test-script-generator", "newman-test-command-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "json" },
  run: fromText((text, o) => {
    const eps = parseEndpoints(text);
    const seed = seedOf(o);
    const want = (o.str("types", "positive") ?? "positive")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const t of want)
      if (!(typeList as readonly string[]).includes(t))
        return fail("BAD_TYPE", ['Unknown strategy "{t}". Available: {l}.', 'មិនស្គាល់យុទ្ធសាស្ត្រ "{t}"។ មាន៖ {l}។'], {
          t,
          l: typeList.join(", "),
        });
    const groups: Record<string, TestCase[]> = {};
    if (want.includes("positive")) groups.positive = positiveCases(eps, seed);
    if (want.includes("negative")) groups.negative = negativeCases(eps, seed);
    if (want.includes("auth")) groups.auth = authCases(eps, seed, true);
    if (want.includes("boundary")) groups.boundary = boundaryCases(eps, seed).cases;
    if (want.includes("smoke")) groups.smoke = smokeCases(eps, seed);
    if (want.includes("pagination")) groups.pagination = paginationCases(eps, "page");
    if (want.includes("crud")) groups.crud = crudCases(eps, seed);
    const auth = o.choice("auth", ["none", "bearer", "basic", "apikey"] as const, "bearer");
    const base = resolveBase(o, text);
    const toVars = (s: string) => s.replace(/\{\{env:/g, "{{");
    let count = 0;
    const folders = Object.entries(groups)
      .filter(([, v]) => v.length)
      .map(([name, tests]) => ({
        name,
        item: tests.map((t) => {
          count++;
          const script = emitPostman({ name: "x", baseUrl: base, tests: [t] }, { auth: "none", baseUrl: base })
            .split("\n")
            .filter((l) => !l.startsWith("//") || l.startsWith("// =====") === false)
            .filter((l) => !l.startsWith("// Postman") && !l.startsWith("// Collection") && !l.startsWith("// ====="))
            .join("\n")
            .trim();
          const path = t.path.startsWith("/") ? t.path : "/" + t.path;
          const query = Object.entries(t.query ?? {})
            .filter(([k]) => safeKey(k))
            .map(([key, value]) => ({ key, value: String(value) }));
          const raw = `{{baseUrl}}${path}${query.length ? "?" + query.map((x) => `${encodeURIComponent(x.key)}=${x.value}`).join("&") : ""}`;
          const bodyText = t.rawBody !== undefined ? t.rawBody : t.body !== undefined ? JSON.stringify(t.body) : undefined;
          const headers = Object.entries(t.headers ?? {})
            .filter(([k]) => safeKey(k))
            .map(([key, value]) => ({ key, value: toVars(String(value)) }));
          return {
            name: t.name,
            request: {
              method: t.method,
              header: headers,
              ...(t.auth === "none" ? { auth: { type: "noauth" } } : {}),
              url: { raw, host: ["{{baseUrl}}"], path: path.split("/").filter(Boolean), ...(query.length ? { query } : {}) },
              ...(bodyText !== undefined ? { body: { mode: "raw", raw: bodyText, options: { raw: { language: "json" } } } } : {}),
            },
            event: [{ listen: "test", script: { type: "text/javascript", exec: script.split("\n") } }],
          };
        }),
      }));
    const authBlock =
      auth === "bearer"
        ? { type: "bearer", bearer: [{ key: "token", value: "{{API_TOKEN}}", type: "string" }] }
        : auth === "basic"
          ? {
              type: "apikey",
              apikey: [
                { key: "key", value: "Authorization", type: "string" },
                { key: "value", value: "Basic {{API_BASIC}}", type: "string" },
                { key: "in", value: "header", type: "string" },
              ],
            }
          : auth === "apikey"
            ? {
                type: "apikey",
                apikey: [
                  { key: "key", value: "X-API-Key", type: "string" },
                  { key: "value", value: "{{API_KEY}}", type: "string" },
                  { key: "in", value: "header", type: "string" },
                ],
              }
            : undefined;
    const col = {
      info: {
        name: o.str("name", "API tests") ?? "API tests",
        schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
      },
      ...(authBlock ? { auth: authBlock } : {}),
      variable: [
        { key: "baseUrl", value: base },
        ...(auth === "none" ? [] : [{ key: auth === "bearer" ? "API_TOKEN" : auth === "basic" ? "API_BASIC" : "API_KEY", value: "" }]),
      ],
      item: folders,
    };
    return jsonOut(col, "collection.postman.json", { requests: count, folders: folders.length });
  }),
});

const TESTGEN_TOOLS_1: ApiToolMap = {
  "api-test-case-generator": caseGen,
  "api-test-scenario-generator": scenarioGen,
  "api-test-assertion-builder": assertionBuilder,
  "api-response-assertion-tester": respAssert,
  "api-status-code-assertion-tester": statusAssert,
  "api-header-assertion-tester": headerAssert,
  "api-schema-assertion-tester": schemaAssert,
  "api-authentication-test-generator": authGen,
  "api-crud-test-generator": crudGen,
  "api-pagination-test-generator": pagGen,
  "api-negative-test-generator": negGen,
  "api-boundary-test-generator": bndGen,
  "api-integration-test-generator": intGen,
  "api-regression-test-generator": regGen,
  "api-contract-test-generator": contractGen,
  "api-smoke-test-generator": smokeGen,
  "api-test-collection-generator": collectionGen,
  "api-test-data-generator": testDataGen,
  "api-test-report-generator": reportGen,
};

export const TESTGEN_TOOLS: ApiToolMap = { ...TESTGEN_TOOLS_1, ...TESTGEN_TOOLS_2 };
void table;
void serverUrlOf;
void mdCell;
