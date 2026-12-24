/* API Tools: test framework generators (JUnit, REST Assured, MockMvc, WebTestClient, Postman, Newman, Playwright, Cypress, Jest, Pytest,
 * Supertest, Pact, WireMock, MockServer). They generate code and configuration only; nothing is executed or sent. */
import { ar, bo, box, nu, se, tx } from "../core/an-kit";
import { shell, oneLine } from "../core/codeesc";
import { toMockServer, toPactConsumerTest, toPactJson, toWireMock } from "../core/mockgen";
import { LIST_SAMPLE, OPENAPI_SAMPLE } from "../core/mockspec";
import {
  emitCypress,
  emitJUnit,
  emitJest,
  emitMockMvc,
  emitPlaywright,
  emitPostman,
  emitPytest,
  emitRestAssured,
  emitSupertest,
  emitWebTestClient,
  type AuthType,
  type EmitOptions,
} from "../core/testcode";
import type { TestSuite } from "../core/testmodel";
import {
  fail,
  fromForm,
  fromText,
  out,
  defineTool,
  type ApiCodeLang,
  type ApiOption,
  type ApiTool,
  type ApiToolMap,
  type Pair,
} from "../core/spec";
import { defFromInput, delayOpt, localeOpt, locOf, seedOf, seedOpt } from "./mock-common";
import { SUITE_SAMPLE, authOpt, baseUrlTestOpt, classOpt, frameworkBox, lim, loadSuite, typesOpt } from "./testgen-common";

interface Fw {
  nameKh: string;
  desc: Pair;
  use: Pair;
  emit: (s: TestSuite, o: EmitOptions) => string;
  file: string;
  lang: ApiCodeLang;
  java?: string;
  related: string[];
  limits: Pair;
  verify?: { label: Pair; command: string };
  advanced?: Record<string, unknown>;
}

function fw(c: Fw): ApiTool {
  const options: ApiOption[] = [
    frameworkBox(),
    typesOpt(),
    baseUrlTestOpt(),
    authOpt(),
    ...(c.java ? [classOpt(c.java)] : []),
    tx("name", "API tests", "Name of the suite when the input is an endpoint list.", "ឈ្មោះសំណុំតេស្តពេលទិន្នន័យបញ្ចូលជាបញ្ជី endpoint។"),
    seedOpt(),
  ];
  return defineTool({
    nameKh: c.nameKh,
    desc: c.desc,
    use: c.use,
    kind: "generator",
    sensitive: true,
    options,
    samples: [
      { input: LIST_SAMPLE, options: {} },
      { input: SUITE_SAMPLE, options: { auth: "bearer", ...(c.advanced ?? {}) } },
    ],
    limits: lim(c.limits),
    related: c.related,
    ui: { inputLanguage: "json", outputLanguage: c.lang },
    ...(c.verify ? { verify: c.verify } : {}),
    run: fromText((text, o) => {
      const suite = loadSuite(text, o);
      const auth = o.choice("auth", ["none", "bearer", "basic", "apikey"] as const, "bearer") as AuthType;
      return out(
        c.emit(suite, { auth, baseUrl: suite.baseUrl, className: c.java ? (o.str("className", c.java) ?? c.java) : undefined }),
        c.file,
        "text/plain",
        { tests: suite.tests.length },
      );
    }),
  });
}

const GEN_LIM = (en: string, kh: string): Pair => [en, kh];

const junit = fw({
  nameKh: "កម្មវិធីបង្កើត JUnit API Test",
  desc: [
    "Generates a JUnit 5 test class that calls the API with java.net.http.HttpClient and checks status, headers, JSON fields (Jackson), JSON Schema (networknt) and response time, passing captured ids between ordered tests.",
    "បង្កើត class តេស្ត JUnit 5 ដែលហៅ API ដោយ java.net.http.HttpClient ហើយពិនិត្យស្ថានភាព header វាល JSON (Jackson) JSON Schema (networknt) និងពេលឆ្លើយតប ដោយបញ្ជូន id ដែលចាប់រវាងតេស្តតាមលំដាប់។",
  ],
  use: [
    "Use it for plain Java projects that want dependency-light integration tests.",
    "ប្រើវាសម្រាប់គម្រោង Java ធម្មតាដែលចង់បានតេស្តបញ្ចូលគ្នាដែលពឹងផ្អែកតិចតួច។",
  ],
  emit: emitJUnit,
  file: "ApiTest.java",
  lang: "code",
  java: "ApiTest",
  related: ["rest-assured-test-generator", "spring-mockmvc-test-generator"],
  limits: GEN_LIM(
    "The code needs junit-jupiter and jackson-databind; schema checks need json-schema-validator. It is not compiled here.",
    "កូដត្រូវការ junit-jupiter និង jackson-databind ការពិនិត្យ schema ត្រូវការ json-schema-validator។ វាមិនត្រូវបាន compile នៅទីនេះទេ។",
  ),
  verify: { label: ["Run the tests", "ដំណើរការតេស្ត"], command: "BASE_URL=http://localhost:8080 mvn -q test" },
});
const restAssured = fw({
  nameKh: "កម្មវិធីបង្កើត REST Assured Test",
  desc: [
    "Generates REST Assured tests in the given/when/then style with Hamcrest matchers for status sets and ranges, headers, GPath JSON checks, matchesJsonSchema and response time, extracting captured values for later tests.",
    "បង្កើតតេស្ត REST Assured ក្នុងស្តាយ given/when/then ជាមួយ Hamcrest matcher សម្រាប់សំណុំស្ថានភាព និងចន្លោះ header ការពិនិត្យ JSON ជា GPath matchesJsonSchema និងពេលឆ្លើយតប ដោយទាញតម្លៃដែលចាប់សម្រាប់តេស្តក្រោយ។",
  ],
  use: ["Use it when your team already writes REST Assured tests.", "ប្រើវាពេលក្រុមរបស់អ្នកសរសេរតេស្ត REST Assured រួចហើយ។"],
  emit: emitRestAssured,
  file: "ApiRestAssuredTest.java",
  lang: "code",
  java: "ApiRestAssuredTest",
  related: ["junit-api-test-generator", "spring-webtestclient-test-generator"],
  limits: GEN_LIM(
    "Needs rest-assured, json-schema-validator and junit-jupiter. Floating point equality is not asserted (existence only).",
    "ត្រូវការ rest-assured json-schema-validator និង junit-jupiter។ សមភាពចំនួនទសភាគមិនត្រូវបាន assert ទេ (តែអត្ថិភាព)។",
  ),
  verify: { label: ["Run the tests", "ដំណើរការតេស្ត"], command: "BASE_URL=http://localhost:8080 mvn -q test" },
});
const mockMvc = fw({
  nameKh: "កម្មវិធីបង្កើត Spring MockMvc Test",
  desc: [
    "Generates a @SpringBootTest + @AutoConfigureMockMvc class that performs each request through MockMvc and verifies status matchers, headers, jsonPath checks and optional JSON Schema, without opening a network port.",
    "បង្កើត class @SpringBootTest + @AutoConfigureMockMvc ដែលអនុវត្តសំណើនីមួយៗតាម MockMvc ហើយផ្ទៀងផ្ទាត់ status matcher header ការពិនិត្យ jsonPath និង JSON Schema ជាជម្រើស ដោយមិនបើក port បណ្តាញ។",
  ],
  use: [
    "Use it to test Spring MVC controllers quickly inside the application context.",
    "ប្រើវាដើម្បីសាកល្បង Spring MVC controller យ៉ាងលឿនក្នុងបរិបទកម្មវិធី។",
  ],
  emit: emitMockMvc,
  file: "ApiMockMvcTest.java",
  lang: "code",
  java: "ApiMockMvcTest",
  related: ["spring-webtestclient-test-generator", "junit-api-test-generator"],
  limits: GEN_LIM(
    "MockMvc has no real network, so the base URL and response-time checks do not apply; paths are relative to your controllers.",
    "MockMvc មិនមានបណ្តាញពិត ដូច្នេះ URL មូលដ្ឋាន និងការពិនិត្យពេលឆ្លើយតបមិនអនុវត្តទេ ផ្លូវទាក់ទងនឹង controller របស់អ្នក។",
  ),
});
const webTestClient = fw({
  nameKh: "កម្មវិធីបង្កើត Spring WebTestClient Test",
  desc: [
    "Generates a @SpringBootTest(RANDOM_PORT) class using WebTestClient for reactive or servlet applications: status assertions, header assertions, JsonPath reads of the body and JSON Schema checks.",
    "បង្កើត class @SpringBootTest(RANDOM_PORT) ដែលប្រើ WebTestClient សម្រាប់កម្មវិធី reactive ឬ servlet៖ assertion ស្ថានភាព header ការអាន JsonPath នៃខ្លឹមសារ និងការពិនិត្យ JSON Schema។",
  ],
  use: [
    "Use it for WebFlux services or when you want to test over a real random port.",
    "ប្រើវាសម្រាប់សេវា WebFlux ឬពេលអ្នកចង់សាកល្បងលើ port ចៃដន្យពិត។",
  ],
  emit: emitWebTestClient,
  file: "ApiWebTestClientTest.java",
  lang: "code",
  java: "ApiWebTestClientTest",
  related: ["spring-mockmvc-test-generator", "rest-assured-test-generator"],
  limits: GEN_LIM(
    "Needs spring-boot-starter-test and WebFlux on the test classpath.",
    "ត្រូវការ spring-boot-starter-test និង WebFlux ក្នុង test classpath។",
  ),
});
const playwright = fw({
  nameKh: "កម្មវិធីបង្កើត Playwright API Test",
  desc: [
    "Generates @playwright/test API tests with the request fixture in serial mode: request.fetch, status, header and JSON assertions, Ajv schema validation and captured variables, with credentials read from environment variables.",
    "បង្កើតតេស្ត API @playwright/test ដោយ request fixture ក្នុងរបៀប serial៖ request.fetch assertion ស្ថានភាព header និង JSON ការផ្ទៀងផ្ទាត់ schema ដោយ Ajv និងអថេរដែលចាប់ ដោយ credentials អានពី environment variable។",
  ],
  use: ["Use it when API tests should live next to your Playwright UI tests.", "ប្រើវាពេលតេស្ត API គួរនៅជាប់តេស្ត UI Playwright របស់អ្នក។"],
  emit: emitPlaywright,
  file: "api.spec.ts",
  lang: "typescript",
  related: ["cypress-api-test-generator", "jest-api-test-generator"],
  limits: GEN_LIM(
    "Schema checks need the ajv package. Output is TypeScript with loose typing.",
    "ការពិនិត្យ schema ត្រូវការកញ្ចប់ ajv។ លទ្ធផលជា TypeScript ជាមួយ typing ធូរ។",
  ),
  verify: { label: ["Run the tests", "ដំណើរការតេស្ត"], command: "BASE_URL=http://localhost:8080 npx playwright test" },
});
const cypress = fw({
  nameKh: "កម្មវិធីបង្កើត Cypress API Test",
  desc: [
    "Generates a Cypress spec that uses cy.request with failOnStatusCode disabled and chai assertions on status, headers, body fields, schema (Ajv) and duration, reading secrets from Cypress.env.",
    "បង្កើត spec Cypress ដែលប្រើ cy.request ដោយបិទ failOnStatusCode និង chai assertion លើស្ថានភាព header វាលខ្លឹមសារ schema (Ajv) និងរយៈពេល ដោយអាន secret ពី Cypress.env។",
  ],
  use: ["Use it for teams that test APIs from Cypress.", "ប្រើវាសម្រាប់ក្រុមដែលសាកល្បង API ពី Cypress។"],
  emit: emitCypress,
  file: "api.cy.js",
  lang: "code",
  related: ["playwright-api-test-generator", "jest-api-test-generator"],
  limits: GEN_LIM(
    "Pass secrets as CYPRESS_API_TOKEN style variables; schema checks need ajv in the bundle.",
    "បញ្ជូន secret ជាអថេរស្តាយ CYPRESS_API_TOKEN ការពិនិត្យ schema ត្រូវការ ajv ក្នុង bundle។",
  ),
});
const jest = fw({
  nameKh: "កម្មវិធីបង្កើត Jest API Test",
  desc: [
    "Generates a Jest file that calls the API with the built-in fetch (Node 18+) and asserts status sets and ranges, headers, JSON fields, Ajv schemas and timing, with ordered tests sharing captured ids.",
    "បង្កើតឯកសារ Jest ដែលហៅ API ដោយ fetch ដែលមានស្រាប់ (Node 18+) ហើយ assert សំណុំ និងចន្លោះស្ថានភាព header វាល JSON schema Ajv និងពេលវេលា ដោយតេស្តតាមលំដាប់ចែករំលែក id ដែលចាប់។",
  ],
  use: ["Use it for Node projects that already run Jest.", "ប្រើវាសម្រាប់គម្រោង Node ដែលដំណើរការ Jest រួចហើយ។"],
  emit: emitJest,
  file: "api.test.js",
  lang: "code",
  related: ["supertest-api-test-generator", "playwright-api-test-generator"],
  limits: GEN_LIM("Needs Node 18+ for fetch and ajv for schema checks.", "ត្រូវការ Node 18+ សម្រាប់ fetch និង ajv សម្រាប់ការពិនិត្យ schema។"),
  verify: { label: ["Run the tests", "ដំណើរការតេស្ត"], command: "BASE_URL=http://localhost:8080 npx jest" },
});
const pytest = fw({
  nameKh: "កម្មវិធីបង្កើត Pytest API Test",
  desc: [
    "Generates pytest functions that call the API with requests, assert status, headers, JSON fields, jsonschema validation and elapsed time, with a helper to read nested values and captured variables shared between tests.",
    "បង្កើត function pytest ដែលហៅ API ដោយ requests ហើយ assert ស្ថានភាព header វាល JSON ការផ្ទៀងផ្ទាត់ jsonschema និងពេលដែលកន្លងផុត ជាមួយ helper អានតម្លៃជ្រៅ និងអថេរដែលចាប់ចែករំលែករវាងតេស្ត។",
  ],
  use: ["Use it for Python teams or QA scripts.", "ប្រើវាសម្រាប់ក្រុម Python ឬស្គ្រីប QA។"],
  emit: emitPytest,
  file: "test_api.py",
  lang: "code",
  related: ["jest-api-test-generator", "newman-test-command-generator"],
  limits: GEN_LIM(
    "Needs pytest, requests and jsonschema; tests rely on running in file order.",
    "ត្រូវការ pytest requests និង jsonschema តេស្តពឹងលើការដំណើរការតាមលំដាប់ឯកសារ។",
  ),
  verify: { label: ["Run the tests", "ដំណើរការតេស្ត"], command: "BASE_URL=http://localhost:8080 pytest -v" },
});
const supertest = fw({
  nameKh: "កម្មវិធីបង្កើត Supertest API Test",
  desc: [
    "Generates Supertest tests against a base URL (or an Express app you export) using the fluent request builder, with status, header and body assertions in Jest style.",
    "បង្កើតតេស្ត Supertest ទៅ URL មូលដ្ឋាន (ឬកម្មវិធី Express ដែលអ្នកនាំចេញ) ដោយប្រើ request builder ដែលបន្តគ្នា ជាមួយ assertion ស្ថានភាព header និងខ្លឹមសារក្នុងស្តាយ Jest។",
  ],
  use: ["Use it for Express or Koa services tested from Node.", "ប្រើវាសម្រាប់សេវា Express ឬ Koa ដែលសាកល្បងពី Node។"],
  emit: emitSupertest,
  file: "api.supertest.test.js",
  lang: "code",
  related: ["jest-api-test-generator", "playwright-api-test-generator"],
  limits: GEN_LIM(
    "Needs supertest and Jest; to test an in-process app replace request(BASE_URL) with request(app).",
    "ត្រូវការ supertest និង Jest ដើម្បីសាកល្បងកម្មវិធីក្នុងដំណើរការ ជំនួស request(BASE_URL) ដោយ request(app)។",
  ),
});
const postmanScripts = fw({
  nameKh: "កម្មវិធីបង្កើត Postman Test Script",
  desc: [
    "Generates Postman Tests-tab scripts with real pm.test, pm.expect and pm.response syntax: status sets and ranges, header checks, JSON field checks, jsonSchema, response time and pm.collectionVariables for captured values.",
    "បង្កើតស្គ្រីបផ្ទាំង Tests របស់ Postman ដោយវាក្យសម្ព័ន្ធ pm.test pm.expect និង pm.response ពិត៖ សំណុំ និងចន្លោះស្ថានភាព ការពិនិត្យ header វាល JSON jsonSchema ពេលឆ្លើយតប និង pm.collectionVariables សម្រាប់តម្លៃដែលចាប់។",
  ],
  use: [
    "Use it to paste ready assertions into Postman requests; for a full importable collection use the Test Collection Generator.",
    "ប្រើវាដើម្បីបិទភ្ជាប់ assertion ដែលរួចរាល់ក្នុងសំណើ Postman សម្រាប់ collection ពេញលេញអាចនាំចូលបាន ប្រើ Test Collection Generator។",
  ],
  emit: emitPostman,
  file: "postman-tests.js",
  lang: "code",
  related: ["api-test-collection-generator", "newman-test-command-generator"],
  limits: GEN_LIM("One script block per test, to be pasted into the matching request.", "ប្លុកស្គ្រីបមួយក្នុងមួយតេស្ត សម្រាប់បិទភ្ជាប់ក្នុងសំណើដែលត្រូវគ្នា។"),
});

// ------------------------------------------------------------------ Newman

const NAME = /^[A-Za-z0-9_.\-/ ]{1,200}$/;
const newman = defineTool({
  nameKh: "កម្មវិធីបង្កើត Newman Test Command",
  desc: [
    "Builds the newman run command for a Postman collection (environment, globals, folder, iterations, delay, timeouts, bail, reporters and export paths) with every argument shell-quoted, plus an npm script and a GitHub Actions job. Secrets are passed as environment variables, never written into the command.",
    "បង្កើតពាក្យបញ្ជា newman run សម្រាប់ Postman collection (environment globals folder iterations ការពន្យារ timeout bail reporter និងផ្លូវនាំចេញ) ដោយអាគុយម៉ង់គ្រប់យ៉ាងត្រូវដាក់ក្នុងសញ្ញាដកស្រង់ shell បូក npm script និងការងារ GitHub Actions។ secret ត្រូវបានបញ្ជូនជា environment variable មិនសរសេរក្នុងពាក្យបញ្ជាទេ។",
  ],
  use: [
    "Use it to run a collection from a terminal or a CI pipeline with a correct, copyable command.",
    "ប្រើវាដើម្បីដំណើរការ collection ពី terminal ឬ CI pipeline ដោយពាក្យបញ្ជាត្រឹមត្រូវដែលអាចចម្លងបាន។",
  ],
  kind: "builder",
  sensitive: true,
  options: [
    tx("collection", "collection.postman.json", "Collection file (or URL) to run.", "ឯកសារ collection (ឬ URL) ដែលត្រូវដំណើរការ។"),
    tx("environment", "staging.postman_environment.json", "Environment file (empty = none).", "ឯកសារ environment (ទទេ = គ្មាន)។"),
    tx("globals", "", "Globals file (empty = none).", "ឯកសារ globals (ទទេ = គ្មាន)។"),
    tx("folder", "", "Run only this folder or request (empty = all).", "ដំណើរការតែថត ឬសំណើនេះ (ទទេ = ទាំងអស់)។"),
    tx(
      "envVars",
      "API_TOKEN",
      "Comma separated environment variable NAMES to pass with --env-var (values come from your shell at run time).",
      "ឈ្មោះ environment variable បំបែកដោយក្បៀស ដើម្បីបញ្ជូនជាមួយ --env-var (តម្លៃមកពី shell ពេលដំណើរការ)។",
    ),
    tx("reporters", "cli,junit", "Reporters: cli, json, junit, html, htmlextra.", "Reporter៖ cli json junit html htmlextra។"),
    tx("exportDir", "reports", "Directory for report files.", "ថតសម្រាប់ឯកសាររបាយការណ៍។"),
    nu("iterations", 1, 1, 1000, "Iteration count.", "ចំនួន iteration។"),
    nu("delayMs", 0, 0, 60000, "Delay between requests in milliseconds.", "ការពន្យារពេលរវាងសំណើ គិតជាមិល្លីវិនាទី។"),
    nu("timeoutRequestMs", 30000, 1, 600000, "Timeout of one request in milliseconds.", "timeout នៃសំណើមួយ គិតជាមិល្លីវិនាទី។"),
    bo("bail", true, "Stop at the first failure.", "ឈប់នៅការបរាជ័យដំបូង។"),
    bo("insecure", false, "Allow invalid TLS certificates (never for production).", "អនុញ្ញាតវិញ្ញាបនបត្រ TLS មិនត្រឹមត្រូវ (មិនដែលសម្រាប់ផលិតកម្ម)។"),
  ],
  samples: [
    { options: {} },
    {
      options: {
        collection: "tests/orders.json",
        environment: "ci.json",
        folder: "smoke",
        envVars: "API_TOKEN, API_KEY",
        reporters: "cli,json,htmlextra",
        exportDir: "out/newman",
        iterations: 3,
        delayMs: 200,
        bail: false,
      },
    },
  ],
  limits: lim([
    "The command is only built here; Newman must be installed (npm i -g newman) to run it.",
    " ពាក្យបញ្ជាត្រូវបានបង្កើតនៅទីនេះប៉ុណ្ណោះ ត្រូវតំឡើង Newman (npm i -g newman) ដើម្បីដំណើរការ។",
  ]),
  related: ["api-test-collection-generator", "postman-test-script-generator", "api-test-report-generator"],
  ui: { outputLanguage: "bash" },
  verify: { label: ["Check Newman is installed", "ពិនិត្យថា Newman បានតំឡើង"], command: "newman --version" },
  run: fromForm((o) => {
    const val = (name: string, def: string): string => {
      const v = (o.str(name, def, false, null, 300) ?? "").trim();
      if (v && (/[\r\n\u0000]/.test(v) || (name !== "collection" && !NAME.test(v))))
        return fail("BAD_VALUE", ["The value of {n} contains characters that are not allowed.", "តម្លៃនៃ {n} មានតួអក្សរដែលមិនអនុញ្ញាត។"], {
          n: name,
        });
      if (name === "collection" && (!v || /[\r\n\u0000]/.test(v)))
        return fail("BAD_VALUE", ["The value of {n} contains characters that are not allowed.", "តម្លៃនៃ {n} មានតួអក្សរដែលមិនអនុញ្ញាត។"], {
          n: name,
        });
      return v;
    };
    const parts = ["newman", "run", shell(val("collection", "collection.postman.json"))];
    const env = val("environment", "");
    if (env) parts.push("-e", shell(env));
    const glob = val("globals", "");
    if (glob) parts.push("-g", shell(glob));
    const folder = val("folder", "");
    if (folder) parts.push("--folder", shell(folder));
    for (const n of (o.str("envVars", "", false, null, 500) ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(n))
        return fail("BAD_VALUE", ['"{n}" is not a valid variable name.', '"{n}" មិនមែនជាឈ្មោះអថេរត្រឹមត្រូវទេ។'], { n });
      parts.push("--env-var", `"${n}=$${n}"`);
    }
    const reporters = (o.str("reporters", "cli") ?? "cli")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const r of reporters)
      if (!["cli", "json", "junit", "html", "htmlextra"].includes(r))
        return fail("BAD_REPORTER", ['Unknown reporter "{r}".', 'មិនស្គាល់ reporter "{r}"។'], { r });
    const dir = val("exportDir", "reports");
    if (reporters.length) parts.push("-r", reporters.join(","));
    for (const r of reporters)
      if (r !== "cli")
        parts.push(`--reporter-${r}-export`, shell(`${dir}/newman.${r === "htmlextra" ? "html" : r === "junit" ? "xml" : r}`));
    const it = o.int("iterations", 1, 1, 1000);
    if (it > 1) parts.push("-n", String(it));
    if (o.int("delayMs", 0, 0, 60000)) parts.push("--delay-request", String(o.int("delayMs", 0, 0, 60000)));
    parts.push("--timeout-request", String(o.int("timeoutRequestMs", 30000, 1, 600000)));
    if (o.bool("bail", true)) parts.push("--bail");
    if (o.bool("insecure")) parts.push("--insecure");
    const cmd = parts.join(" ");
    const pretty = parts.reduce<string[]>(
      (acc, p, i) =>
        p.startsWith("-") && i > 2
          ? [...acc, p]
          : acc.length > 0 && !p.startsWith("-") && acc[acc.length - 1].startsWith("-") && !acc[acc.length - 1].includes(" ")
            ? [...acc.slice(0, -1), `${acc[acc.length - 1]} ${p}`]
            : [...acc, p],
      [],
    );
    const multi = pretty.slice(0, 3).join(" ") + (pretty.length > 3 ? " \\\n  " + pretty.slice(3).join(" \\\n  ") : "");
    const secrets = (o.str("envVars", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const gha = `name: api-tests
on: [push]
jobs:
  newman:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm i -g newman${reporters.includes("htmlextra") ? " newman-reporter-htmlextra" : ""}
      - run: ${cmd.replace(/\n/g, " ")}
${secrets.length ? "        env:\n" + secrets.map((n) => `          ${n}: \${{ secrets.${n} }}`).join("\n") + "\n" : ""}`;
    return out(
      `# Command\n${multi}\n\n# package.json script\n"test:api": ${JSON.stringify(cmd)}\n\n# GitHub Actions job\n${gha}${o.bool("insecure") ? "\n# WARNING: --insecure disables TLS verification; use it only against local test servers.\n" : ""}`,
      "newman-command.txt",
      "text/plain",
      { reporters: reporters.length },
    );
  }),
});

// ------------------------------------------------------------------ Pact, WireMock, MockServer

const PACT_OPTS = (): ApiOption[] => [
  box(
    "An endpoint list, an OpenAPI/Swagger document or a mock definition JSON describing the interactions.",
    "បញ្ជី endpoint ឯកសារ OpenAPI/Swagger ឬនិយមន័យ mock JSON ដែលពណ៌នាអន្តរកម្ម។",
  ),
  tx("consumer", "WebApp", "Consumer name.", "ឈ្មោះ consumer។"),
  tx("provider", "OrderService", "Provider name.", "ឈ្មោះ provider។"),
  se("part", ["both", "consumer-test", "pact-json"], "both", "What to print.", "អ្វីដែលត្រូវបង្ហាញ។"),
  localeOpt(),
  seedOpt(),
];
const pact = defineTool({
  nameKh: "កម្មវិធីបង្កើត Pact Contract Test",
  desc: [
    "Generates a Pact consumer test (PactV3 with type matchers) and the matching Pact specification v3 JSON file from your endpoints, one interaction per operation with provider states and body matching rules.",
    "បង្កើតតេស្ត Pact consumer (PactV3 ជាមួយ type matcher) និងឯកសារ Pact specification v3 JSON ដែលត្រូវគ្នា ពី endpoint របស់អ្នក អន្តរកម្មមួយក្នុងមួយប្រតិបត្តិការ ជាមួយ provider state និងច្បាប់ផ្គូផ្គងខ្លឹមសារ។",
  ],
  use: [
    "Use it to start consumer-driven contract testing: publish the pact and verify it on the provider side.",
    "ប្រើវាដើម្បីចាប់ផ្តើមតេស្តកិច្ចសន្យាដែលជំរុញដោយ consumer៖ ផ្សព្វផ្សាយ pact ហើយផ្ទៀងផ្ទាត់នៅផ្នែក provider។",
  ],
  kind: "generator",
  options: PACT_OPTS(),
  samples: [
    { input: LIST_SAMPLE },
    { input: OPENAPI_SAMPLE, options: { part: "pact-json", consumer: "Mobile", provider: "PetStore", locale: "km" } },
  ],
  limits: lim([
    "Interactions are derived from examples, so refine matchers and provider states for real contracts.",
    " អន្តរកម្មត្រូវបានបង្កើតពីឧទាហរណ៍ ដូច្នេះសូមកែលម្អ matcher និង provider state សម្រាប់កិច្ចសន្យាពិត។",
  ]),
  related: ["api-contract-test-generator", "wiremock-configuration-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "code" },
  run: fromText((text, o) => {
    const def = defFromInput(text, seedOf(o), locOf(o), 0);
    const consumer = (o.str("consumer", "Consumer") ?? "Consumer").replace(/[\r\n]/g, " ").slice(0, 80);
    const provider = (o.str("provider", "Provider") ?? "Provider").replace(/[\r\n]/g, " ").slice(0, 80);
    const part = o.choice("part", ["both", "consumer-test", "pact-json"] as const, "both");
    const parts: string[] = [];
    if (part !== "pact-json") parts.push(toPactConsumerTest(def, consumer, provider));
    if (part !== "consumer-test")
      parts.push(
        `${part === "both" ? "// ===== pacts/" + oneLine(consumer) + "-" + oneLine(provider) + ".json =====\n" : ""}${toPactJson(def, consumer, provider)}`,
      );
    return out(parts.join("\n"), part === "pact-json" ? "pact.json" : "consumer.pact.test.js", "text/plain", {
      interactions: def.routes.length,
    });
  }),
});

const WM_OPTS = (): ApiOption[] => [
  box("An endpoint list, an OpenAPI/Swagger document or a mock definition JSON.", "បញ្ជី endpoint ឯកសារ OpenAPI/Swagger ឬនិយមន័យ mock JSON។"),
  delayOpt(0),
  localeOpt(),
  seedOpt(),
];
const wiremock = defineTool({
  nameKh: "កម្មវិធីបង្កើត WireMock Configuration",
  desc: [
    "Generates WireMock stub mappings (JSON) from endpoints: method, urlPath or urlPathPattern for path parameters, auth header matching, status, headers, jsonBody and optional fixedDelayMilliseconds, ready for the mappings directory or the admin API.",
    "បង្កើត stub mapping របស់ WireMock (JSON) ពី endpoint៖ method urlPath ឬ urlPathPattern សម្រាប់ប៉ារ៉ាម៉ែត្រផ្លូវ ការផ្គូផ្គង header auth ស្ថានភាព header jsonBody និង fixedDelayMilliseconds ជាជម្រើស ត្រៀមសម្រាប់ថត mappings ឬ admin API។",
  ],
  use: [
    "Use it to stand up a WireMock stub of an API for contract or UI tests.",
    "ប្រើវាដើម្បីបង្កើត stub WireMock នៃ API សម្រាប់តេស្តកិច្ចសន្យា ឬ UI។",
  ],
  kind: "generator",
  options: WM_OPTS(),
  samples: [{ input: LIST_SAMPLE }, { input: OPENAPI_SAMPLE, options: { delayMs: 250, locale: "km", seed: "wm" } }],
  limits: lim([
    "Bodies are static examples; use WireMock response templating for dynamic data.",
    " ខ្លឹមសារជាឧទាហរណ៍ឋិតិវន្ត ប្រើ response templating របស់ WireMock សម្រាប់ទិន្នន័យថាមវន្ត។",
  ]),
  related: ["mockserver-configuration-generator", "mock-api-server", "pact-contract-test-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "json" },
  run: fromText((text, o) => {
    const def = defFromInput(text, seedOf(o), locOf(o), o.int("delayMs", 0, 0, 60000));
    return out(toWireMock(def), "wiremock-mappings.json", "application/json", { mappings: def.routes.length });
  }),
});
const mockserver = defineTool({
  nameKh: "កម្មវិធីបង្កើត MockServer Configuration",
  desc: [
    "Generates MockServer expectations (JSON array) from endpoints: httpRequest with method and path regex, httpResponse with status, headers, JSON body and optional delay, unlimited times, ready for PUT /mockserver/expectation.",
    "បង្កើត expectation របស់ MockServer (អារេ JSON) ពី endpoint៖ httpRequest ជាមួយ method និង regex ផ្លូវ httpResponse ជាមួយស្ថានភាព header ខ្លឹមសារ JSON និងការពន្យារជាជម្រើស times គ្មានដែនកំណត់ ត្រៀមសម្រាប់ PUT /mockserver/expectation។",
  ],
  use: ["Use it to load expectations into MockServer for integration tests.", "ប្រើវាដើម្បីផ្ទុក expectation ទៅ MockServer សម្រាប់តេស្តបញ្ចូលគ្នា។"],
  kind: "generator",
  options: WM_OPTS(),
  samples: [{ input: LIST_SAMPLE }, { input: OPENAPI_SAMPLE, options: { delayMs: 100, seed: "ms" } }],
  limits: lim([
    "Path parameters become [^/]+ regular expressions; add verification and forwarding rules yourself.",
    " ប៉ារ៉ាម៉ែត្រផ្លូវក្លាយជា regular expression [^/]+ សូមបន្ថែមច្បាប់ផ្ទៀងផ្ទាត់ និងបញ្ជូនបន្តដោយខ្លួនឯង។",
  ]),
  related: ["wiremock-configuration-generator", "mock-api-server"],
  ui: { inputLanguage: "yaml", outputLanguage: "json" },
  run: fromText((text, o) => {
    const def = defFromInput(text, seedOf(o), locOf(o), o.int("delayMs", 0, 0, 60000));
    return out(toMockServer(def), "mockserver-expectations.json", "application/json", { expectations: def.routes.length });
  }),
});
void ar;

export const TESTGEN_TOOLS_2: ApiToolMap = {
  "junit-api-test-generator": junit,
  "rest-assured-test-generator": restAssured,
  "spring-mockmvc-test-generator": mockMvc,
  "spring-webtestclient-test-generator": webTestClient,
  "postman-test-script-generator": postmanScripts,
  "newman-test-command-generator": newman,
  "playwright-api-test-generator": playwright,
  "cypress-api-test-generator": cypress,
  "jest-api-test-generator": jest,
  "pytest-api-test-generator": pytest,
  "supertest-api-test-generator": supertest,
  "pact-contract-test-generator": pact,
  "wiremock-configuration-generator": wiremock,
  "mockserver-configuration-generator": mockserver,
};
