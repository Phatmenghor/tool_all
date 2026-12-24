/* Shared pieces of the test-generation tools: input loading (suite JSON, endpoint list or OpenAPI), suite output and common options. */
import type { Opts } from "../../shared/opts";
import { bo, box, se, tx } from "../core/an-kit";
import { mdCell } from "../core/codeesc";
import { LIST_SAMPLE, OPENAPI_SAMPLE, parseEndpoints, serverUrlOf } from "../core/mockspec";
import {
  authCases,
  boundaryCases,
  crudCases,
  negativeCases,
  paginationCases,
  positiveCases,
  smokeCases,
  suiteFromJson,
  type TestSuite,
} from "../core/testmodel";
import { fail, jsonOut, out, type ApiOption } from "../core/spec";
import { NOT_HOSTED, seedOf, seedOpt } from "./mock-common";

export { LIST_SAMPLE, OPENAPI_SAMPLE };

export const ENDPOINT_BOX = box(
  "Endpoints, one per line (GET /users/{id} -> 200 - summary [auth]) or an OpenAPI/Swagger document (JSON or YAML).",
  "endpoint មួយបន្ទាត់ក្នុងមួយ (GET /users/{id} -> 200 - សង្ខេប [auth]) ឬឯកសារ OpenAPI/Swagger (JSON ឬ YAML)។",
);
export const baseUrlTestOpt = (): ApiOption =>
  tx(
    "baseUrl",
    "",
    "Base URL of the API under test (empty = the OpenAPI server or https://api.example.test). The generated code also reads BASE_URL.",
    "URL មូលដ្ឋាននៃ API ដែលកំពុងសាកល្បង (ទទេ = server របស់ OpenAPI ឬ https://api.example.test)។ កូដដែលបង្កើតក៏អាន BASE_URL ដែរ។",
  );
export const suiteOpts = (): ApiOption[] => [
  baseUrlTestOpt(),
  tx("name", "API tests", "Name of the suite.", "ឈ្មោះរបស់សំណុំតេស្ត។"),
  se(
    "format",
    ["json", "markdown"],
    "json",
    "Output as suite JSON (accepted by every framework generator) or a Markdown table.",
    "លទ្ធផលជា suite JSON (ទទួលដោយកម្មវិធីបង្កើត framework ទាំងអស់) ឬតារាង Markdown។",
  ),
  seedOpt(),
];

export const lim = (extra?: readonly [string, string]): [string, string] => [
  `Generates test code and data only; it never calls the API under test. Credentials are environment placeholders (API_TOKEN, API_BASIC, API_KEY). ${extra?.[0] ?? ""}`.trim(),
  `បង្កើតតែកូដតេស្ត និងទិន្នន័យប៉ុណ្ណោះ វាមិនហៅ API ដែលកំពុងសាកល្បងទេ។ credentials ជាកន្លែងដាក់ environment (API_TOKEN API_BASIC API_KEY)។ ${extra?.[1] ?? ""}`.trim(),
];
void NOT_HOSTED;

export function resolveBase(o: Opts, text: string): string {
  return ((o.str("baseUrl", "", false, null, 500) ?? "").trim() || serverUrlOf(text, "https://api.example.test")).replace(/\/$/, "");
}

export function suiteOut(suite: TestSuite, o: Opts) {
  if (o.str("format", "json") === "markdown") {
    const rows = suite.tests.map(
      (t, i) => `| ${i + 1} | ${mdCell(t.tag)} | ${mdCell(t.name)} | ${mdCell(`${t.method} ${t.path}`)} | ${mdCell(t.expect.status)} |`,
    );
    return out(
      [
        `# ${mdCell(suite.name)}`,
        "",
        `Base URL: ${mdCell(suite.baseUrl)}`,
        "",
        "| # | Type | Test | Request | Expected status |",
        "| ---: | --- | --- | --- | --- |",
        ...rows,
        ...(suite.notes?.length ? ["", "## Notes", ...suite.notes.map((n) => `- ${mdCell(n)}`)] : []),
        "",
      ].join("\n"),
      "test-suite.md",
      "text/markdown",
      { tests: suite.tests.length },
    );
  }
  return jsonOut(suite, "test-suite.json", { tests: suite.tests.length });
}

export const TYPES = ["positive", "negative", "auth", "boundary", "smoke", "pagination", "crud"] as const;
export const typesOpt = (): ApiOption =>
  tx(
    "types",
    "positive",
    `When the input is an endpoint list or OpenAPI: comma separated strategies (${TYPES.join(", ")}). A suite JSON is used as is.`,
    `ពេលទិន្នន័យបញ្ចូលជាបញ្ជី endpoint ឬ OpenAPI៖ យុទ្ធសាស្ត្របំបែកដោយក្បៀស (${TYPES.join(", ")})។ suite JSON ត្រូវបានប្រើដូចដើម។`,
  );
export const authOpt = (): ApiOption =>
  se(
    "auth",
    ["none", "bearer", "basic", "apikey"],
    "bearer",
    "Authorization added to protected requests: always an environment variable placeholder.",
    "ការអនុញ្ញាតដែលបន្ថែមទៅសំណើដែលការពារ៖ តែងតែជា environment variable។",
  );
export const classOpt = (def: string): ApiOption =>
  tx("className", def, "Java class name (letters, digits, underscore).", "ឈ្មោះ class Java (អក្សរ លេខ underscore)។");
export const frameworkBox = (): ApiOption =>
  box(
    "A suite JSON from the test generators, an endpoint list or an OpenAPI/Swagger document.",
    "suite JSON ពីកម្មវិធីបង្កើតតេស្ត បញ្ជី endpoint ឬឯកសារ OpenAPI/Swagger។",
  );

export const SUITE_SAMPLE = JSON.stringify({
  name: "Orders API",
  baseUrl: "https://shop.example.test/api",
  tests: [
    {
      name: "creates an order",
      tag: "crud",
      method: "POST",
      path: "/orders",
      headers: { "Content-Type": "application/json" },
      body: { sku: "A-1", qty: 2, note: 'say "hi" \\ <b>' },
      expect: {
        status: "201",
        headers: { "content-type": "application/json" },
        json: [
          { path: "$.id", op: "exists" },
          { path: "$.status", op: "equals", value: "new" },
          { path: "$.qty", op: "type", value: "number" },
        ],
        maxMs: 1500,
      },
      capture: [{ name: "orderId", path: "$.id" }],
    },
    {
      name: "reads the order",
      tag: "crud",
      method: "GET",
      path: "/orders/{{orderId}}",
      query: { expand: "lines" },
      expect: {
        status: "200",
        schema: { type: "object", required: ["id", "status"], properties: { id: { type: "integer" }, status: { type: "string" } } },
      },
    },
    { name: "rejects an anonymous call", tag: "auth", method: "GET", path: "/orders", auth: "none", expect: { status: "401,403" } },
  ],
});

export function loadSuite(text: string, o: Opts): TestSuite {
  const given = suiteFromJson(text);
  const baseOpt = (o.str("baseUrl", "", false, null, 500) ?? "").trim().replace(/\/$/, "");
  if (given) return { ...given, baseUrl: baseOpt || given.baseUrl || "https://api.example.test" };
  const eps = parseEndpoints(text);
  const seed = seedOf(o);
  const want = (o.str("types", "positive") ?? "positive")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const t of want)
    if (!(TYPES as readonly string[]).includes(t))
      return fail("BAD_TYPE", ['Unknown strategy "{t}". Available: {l}.', 'មិនស្គាល់យុទ្ធសាស្ត្រ "{t}"។ មាន៖ {l}។'], { t, l: TYPES.join(", ") });
  const tests = [
    ...(want.includes("positive") ? positiveCases(eps, seed) : []),
    ...(want.includes("negative") ? negativeCases(eps, seed) : []),
    ...(want.includes("auth") ? authCases(eps, seed, true) : []),
    ...(want.includes("boundary") ? boundaryCases(eps, seed).cases : []),
    ...(want.includes("smoke") ? smokeCases(eps, seed) : []),
    ...(want.includes("pagination") ? paginationCases(eps, "page") : []),
    ...(want.includes("crud") ? crudCases(eps, seed) : []),
  ];
  if (!tests.length) return fail("NO_TESTS", ["No test cases could be derived from this input.", "មិនអាចបង្កើតករណីតេស្តពីទិន្នន័យនេះបានទេ។"]);
  return {
    name: o.str("name", "API tests") ?? "API tests",
    baseUrl: baseOpt || serverUrlOf(text, "https://api.example.test").replace(/\/$/, ""),
    tests,
  };
}
void bo;
