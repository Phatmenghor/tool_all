/* API Request & Testing: the tools that SEND requests from the browser (fetch only, never through a Learning Mode server). */
import { Opts } from "../../shared/opts";
import { LIMITS, defineTool, fail, fromBoth, out, parseJson, pick, textOf, type ApiTool, type ApiToolMap, type Pair } from "../core/spec";
import { emptyRequest, getHeader, parseAnyRequest, parseHttpUrl, setHeader, specFromJson, type RequestSpec } from "../core/request";
import { CORS_NOTE, assertBudget, isFailure, runLimited, sendRequest, type SendFailure, type SendResult } from "../core/send";
import { evaluateAssertions, assertionReport, byteLength, formatBytes, headerValue } from "../core/http-assert";
import { getPath, isSecretName, maskSecretValues, maskValue, parseVars, substituteSpec, type VarMap } from "../core/vars";
import {
  D,
  MAX_PART_BYTES,
  buildRequest,
  curlOf,
  encodeForm,
  executeRequest,
  failureLines,
  formDataOf,
  fromBase64,
  inputBox,
  netHooks,
  netOptions,
  parseHeaderLines,
  parsePairLines,
  preamble,
  safeFileName,
  sendOptionsOf,
  sha256Hex,
  targetOf,
  testBytes,
  withBody,
  type BuiltRequest,
  type PartDef,
} from "../core/net-tool";

const NET_LIMITS: Pair = [
  "Runs in the browser with fetch: cross-origin servers must allow CORS, cookies and the Host/Origin/User-Agent headers cannot be set, and an https page cannot call plain http (except localhost). Responses are capped (default 256 KiB shown) and every run has a timeout. The request goes from your browser straight to the target; nothing passes through Learning Mode.",
  "ដំណើរការក្នុងកម្មវិធីរុករកដោយ fetch៖ ម៉ាស៊ីនមេឆ្លងដែនត្រូវអនុញ្ញាត CORS មិនអាចកំណត់ cookie និងក្បាល Host/Origin/User-Agent ទេ ហើយទំព័រ https មិនអាចហៅ http ធម្មតាបានទេ (លើកលែង localhost)។ ការឆ្លើយតបត្រូវបានកំណត់ទំហំ ហើយរាល់ការដំណើរការមាន timeout។ សំណើទៅដោយផ្ទាល់ពីកម្មវិធីរុករករបស់អ្នក មិនឆ្លងកាត់ Learning Mode ទេ។",
];

const tips: Pair[] = [
  ["Start with dryRun to review the generated cURL, then send.", "ចាប់ផ្តើមដោយ dryRun ដើម្បីពិនិត្យ cURL ដែលបានបង្កើត រួចទើបផ្ញើ។"],
  [
    "Use throw-away tokens for tests: the request leaves your browser directly to the server you name.",
    "ប្រើ token សាកល្បងដែលអាចបោះចោលបាន៖ សំណើទៅពីកម្មវិធីរុករករបស់អ្នកដោយផ្ទាល់ទៅម៉ាស៊ីនមេដែលអ្នកដាក់ឈ្មោះ។",
  ],
];

function metaOf(ex: { dryRun: boolean; result?: SendResult | SendFailure }): Record<string, unknown> {
  const r = ex.result;
  if (!r) return { dryRun: ex.dryRun };
  return isFailure(r)
    ? { dryRun: false, failed: r.kind, timeMs: r.timeMs }
    : { dryRun: false, status: r.status, timeMs: r.timeMs, bytes: r.bodyBytes, redirected: r.redirected };
}

const SENDING_RELATED = ["rest-api-client", "api-request-tester", "curl-request-tester", "api-request-validator"];

interface NetCfg {
  nameKh: string;
  desc: Pair;
  use: Pair;
  title: string;
  forced?: string;
  related?: readonly string[];
  samples: ApiTool["samples"];
  pre?: (spec: RequestSpec) => string[];
  post?: (res: SendResult | SendFailure, spec: RequestSpec) => string[];
  limits?: Pair;
}

function netTool(c: NetCfg): ApiTool {
  return defineTool({
    nameKh: c.nameKh,
    desc: c.desc,
    use: c.use,
    kind: "network",
    sensitive: true,
    related: [...(c.related ?? SENDING_RELATED)],
    options: [inputBox(), ...netOptions(c.forced ? { method: "none" } : {})],
    samples: c.samples,
    limits: c.limits ?? NET_LIMITS,
    tips,
    ui: { inputLanguage: "bash", outputLanguage: "text" },
    run: fromBoth(async (text, opts) => {
      const built = buildRequest(text, opts, { method: c.forced });
      const ex = await executeRequest(c.title, built, opts, {
        before: c.pre?.(built.spec).map((w) => `warning: ${w}`),
        ...(c.post ? { after: c.post } : {}),
      });
      return out(ex.text, "request-report.txt", "text/plain", metaOf(ex));
    }),
  });
}

const hdr = (res: SendResult | SendFailure, names: string[]): string[] => {
  if (isFailure(res)) return [];
  return names.map((n) => `${n}: ${headerValue(res.headers, n) ?? "(not readable or not sent)"}`);
};

// ------------------------------------------------------------------ the generic testers

const GET = netTool({
  nameKh: "កម្មវិធីសាកល្បងសំណើ GET",
  desc: [
    "Sends a GET request from your browser and reports status, headers, a pretty-printed JSON body, browser-measured timing, size and redirect information.",
    "ផ្ញើសំណើ GET ពីកម្មវិធីរុករករបស់អ្នក ហើយរាយការណ៍ស្ថានភាព ក្បាល ខ្លឹមសារ JSON ដែលតម្រឹមស្អាត ពេលវេលាដែលវាស់ក្នុងកម្មវិធីរុករក ទំហំ និងព័ត៌មានបញ្ជូនបន្ត។",
  ],
  use: [
    "Reach for it to read a resource or check a public endpoint; it never sends a body and warns when you supply one.",
    "ប្រើដើម្បីអានធនធាន ឬពិនិត្យចំណុចប្រទាក់សាធារណៈ។ វាមិនផ្ញើខ្លឹមសារទេ ហើយព្រមានពេលអ្នកផ្តល់ឲ្យ។",
  ],
  title: "GET request test",
  forced: "GET",
  pre: (s) => (s.body.kind !== "none" ? ["A GET request cannot carry a body in the browser: the body is dropped."] : []),
  post: (r) => hdr(r, ["cache-control", "etag", "last-modified"]).map((l) => `Cache info  ${l}`),
  samples: [
    { options: { url: "https://api.example.com/v1/users", query: "page=1\nlimit=10", dryRun: true } },
    {
      input: "curl -H 'Accept: application/json' -H 'Authorization: Bearer {{token}}' https://{{host}}/v1/items/42",
      options: { vars: "host=api.example.com\ntoken=demo-token-123", headers: "X-Trace: abc", dryRun: true },
    },
  ],
});

const POST = netTool({
  nameKh: "កម្មវិធីសាកល្បងសំណើ POST",
  desc: [
    "Sends a POST request with a JSON, form or raw body and reports the created resource, Location header, status, timing and size.",
    "ផ្ញើសំណើ POST ជាមួយខ្លឹមសារ JSON form ឬ raw ហើយរាយការណ៍ធនធានដែលបានបង្កើត ក្បាល Location ស្ថានភាព ពេលវេលា និងទំហំ។",
  ],
  use: [
    "Use it to test create endpoints and form posts; it warns when the body is missing or the Content-Type does not match.",
    "ប្រើដើម្បីសាកល្បងចំណុចបង្កើត និងការបញ្ជូន form។ វាព្រមានពេលគ្មានខ្លឹមសារ ឬ Content-Type មិនត្រូវគ្នា។",
  ],
  title: "POST request test",
  forced: "POST",
  pre: (s) => (s.body.kind === "none" ? ["POST without a body: most create endpoints expect one."] : []),
  post: (r) => hdr(r, ["location", "content-location"]),
  samples: [
    { options: { url: "https://api.example.com/v1/users", body: '{"name":"Ada","email":"ada@example.com"}', dryRun: true } },
    {
      options: {
        url: "https://api.example.com/v1/login",
        bodyType: "form",
        body: "username=ada\npassword=pw",
        headers: "Accept: application/json",
        dryRun: true,
      },
    },
  ],
});

const PUT = netTool({
  nameKh: "កម្មវិធីសាកល្បងសំណើ PUT",
  desc: [
    "Sends a PUT request that replaces a resource and reports status (200, 201 or 204), ETag and timing; it explains idempotency.",
    "ផ្ញើសំណើ PUT ដែលជំនួសធនធាន ហើយរាយការណ៍ស្ថានភាព (200 201 ឬ 204) ETag និងពេលវេលា ព្រមទាំងពន្យល់អំពី idempotency។",
  ],
  use: [
    "Use it to test full-replacement updates; send the same request twice and the result should be identical.",
    "ប្រើដើម្បីសាកល្បងការធ្វើបច្ចុប្បន្នភាពជំនួសទាំងមូល។ ផ្ញើសំណើដដែលពីរដង លទ្ធផលត្រូវដូចគ្នា។",
  ],
  title: "PUT request test",
  forced: "PUT",
  pre: (s) => (s.body.kind === "none" ? ["PUT normally replaces a resource with the body you send; no body was supplied."] : []),
  post: (r) => [...hdr(r, ["etag", "location"]), "PUT is idempotent: repeating the same request must leave the same state."],
  samples: [
    { options: { url: "https://api.example.com/v1/users/7", body: '{"name":"Ada Lovelace","email":"ada@example.com"}', dryRun: true } },
    {
      options: {
        url: "https://api.example.com/v1/users/7",
        headers: 'If-Match: "v3"',
        body: '{"name":"Ada"}',
        token: "demo-token",
        dryRun: true,
      },
    },
  ],
});

const PATCH = netTool({
  nameKh: "កម្មវិធីសាកល្បងសំណើ PATCH",
  desc: [
    "Sends a PATCH request with a partial update (merge patch or JSON Patch) and reports status, ETag and the updated body.",
    "ផ្ញើសំណើ PATCH ជាមួយការធ្វើបច្ចុប្បន្នភាពមួយផ្នែក (merge patch ឬ JSON Patch) ហើយរាយការណ៍ស្ថានភាព ETag និងខ្លឹមសារដែលបានធ្វើបច្ចុប្បន្នភាព។",
  ],
  use: [
    "Use it to test partial updates; it hints the right Content-Type for merge patch versus JSON Patch.",
    "ប្រើដើម្បីសាកល្បងការធ្វើបច្ចុប្បន្នភាពមួយផ្នែក។ វាណែនាំ Content-Type ត្រឹមត្រូវសម្រាប់ merge patch និង JSON Patch។",
  ],
  title: "PATCH request test",
  forced: "PATCH",
  pre: (s) => {
    const w: string[] = [];
    if (s.body.kind === "none") w.push("PATCH without a body does nothing useful.");
    const ct = getHeader(s, "content-type") ?? "";
    if (/^\s*\[/.test(s.body.text ?? "") && !/json-patch/i.test(ct))
      w.push("The body looks like a JSON Patch array: use Content-Type: application/json-patch+json.");
    if (/^\s*\{/.test(s.body.text ?? "") && !/merge-patch|json/i.test(ct) && s.body.kind !== "json")
      w.push("For a JSON object body use application/merge-patch+json or application/json.");
    return w;
  },
  post: (r) => hdr(r, ["etag"]),
  samples: [
    { options: { url: "https://api.example.com/v1/users/7", body: '{"email":"new@example.com"}', dryRun: true } },
    {
      options: {
        url: "https://api.example.com/v1/users/7",
        headers: "Content-Type: application/json-patch+json",
        body: '[{"op":"replace","path":"/email","value":"x@example.com"}]',
        dryRun: true,
      },
    },
  ],
});

const DELETE = netTool({
  nameKh: "កម្មវិធីសាកល្បងសំណើ DELETE",
  desc: [
    "Sends a DELETE request and reports whether the server answered 200, 202 or 204 and whether the body is empty, as a delete should be.",
    "ផ្ញើសំណើ DELETE ហើយរាយការណ៍ថាម៉ាស៊ីនមេឆ្លើយ 200 202 ឬ 204 និងថាខ្លឹមសារទទេឬអត់ ដូចការលុបគួរតែជា។",
  ],
  use: [
    "Use it on test data only: it really deletes, so check the dry run first. Repeating a delete should return 404 or 204.",
    "ប្រើលើទិន្នន័យសាកល្បងប៉ុណ្ណោះ៖ វាលុបពិតប្រាកដ ដូច្នេះពិនិត្យ dry run ជាមុន។ ការលុបម្តងទៀតគួរតែត្រឡប់ 404 ឬ 204។",
  ],
  title: "DELETE request test",
  forced: "DELETE",
  pre: (s) => [
    "DELETE is destructive: only target data you own." +
      (s.body.kind !== "none" ? " A body on DELETE is unusual and some servers ignore it." : ""),
  ],
  post: (r) =>
    isFailure(r)
      ? []
      : [
          r.status === 204
            ? "204 No Content: the usual successful delete."
            : [200, 202].includes(r.status)
              ? "Delete accepted."
              : r.status === 404
                ? "404: already gone (an idempotent delete may report this)."
                : "Unexpected delete status.",
        ],
  samples: [
    { options: { url: "https://api.example.com/v1/users/7", dryRun: true } },
    {
      options: {
        url: "https://api.example.com/v1/files/{{id}}",
        vars: "id=abc123",
        headers: 'If-Match: "v4"',
        token: "demo-token",
        dryRun: true,
      },
    },
  ],
});

const HEAD = netTool({
  nameKh: "កម្មវិធីសាកល្បងសំណើ HEAD",
  desc: [
    "Sends a HEAD request and reports only the headers: Content-Length, Content-Type, ETag and Last-Modified of a resource without downloading it.",
    "ផ្ញើសំណើ HEAD ហើយរាយការណ៍តែក្បាល៖ Content-Length, Content-Type, ETag និង Last-Modified របស់ធនធានដោយមិនទាញយក។",
  ],
  use: [
    "Use it to check that a URL exists and how big it is before a download, or to validate cache headers cheaply.",
    "ប្រើដើម្បីពិនិត្យថា URL មាន និងទំហំប៉ុនណា មុនទាញយក ឬផ្ទៀងផ្ទាត់ក្បាល cache ដោយថោក។",
  ],
  title: "HEAD request test",
  forced: "HEAD",
  pre: (s) => (s.body.kind !== "none" ? ["HEAD never carries a body: it is dropped."] : []),
  post: (r) => [
    "A HEAD response has no body by definition.",
    ...hdr(r, ["content-length", "content-type", "etag", "last-modified", "accept-ranges"]),
  ],
  samples: [
    { options: { url: "https://cdn.example.com/files/report.pdf", dryRun: true } },
    {
      input: 'HEAD /assets/app.js HTTP/1.1\nHost: cdn.example.com\nIf-None-Match: "abc"',
      options: { followRedirects: false, dryRun: true },
    },
  ],
});

const OPTIONS = netTool({
  nameKh: "កម្មវិធីសាកល្បងសំណើ OPTIONS",
  desc: [
    "Sends an OPTIONS request and reports the Allow header and the CORS answer: allowed methods, headers, origins, credentials and max age.",
    "ផ្ញើសំណើ OPTIONS ហើយរាយការណ៍ក្បាល Allow និងចម្លើយ CORS៖ វិធីសាស្ត្រ ក្បាល ប្រភព credentials និងអាយុអតិបរមាដែលបានអនុញ្ញាត។",
  ],
  use: [
    "Use it to discover which methods an endpoint supports and to debug CORS preflight failures.",
    "ប្រើដើម្បីរកមើលវិធីសាស្ត្រដែលចំណុចប្រទាក់គាំទ្រ និងដោះស្រាយបញ្ហា CORS preflight។",
  ],
  title: "OPTIONS request test",
  forced: "OPTIONS",
  pre: () => [
    "A browser sends its own preflight for cross-origin calls; this tool sends a plain OPTIONS and can only read headers the server exposes.",
  ],
  post: (r) => [
    "",
    ...hdr(r, [
      "allow",
      "access-control-allow-origin",
      "access-control-allow-methods",
      "access-control-allow-headers",
      "access-control-allow-credentials",
      "access-control-max-age",
    ]),
  ],
  samples: [
    { options: { url: "https://api.example.com/v1/users", dryRun: true } },
    {
      options: {
        url: "https://api.example.com/v1/users",
        headers: "Access-Control-Request-Method: POST\nAccess-Control-Request-Headers: content-type",
        dryRun: true,
      },
    },
  ],
});

const REST_CLIENT = netTool({
  nameKh: "កម្មវិធីភ្ញៀវ REST API",
  desc: [
    "A complete REST client in the browser: any method, headers, query, JSON/form/raw body, bearer or basic auth and variables, with a full response report and the equivalent cURL.",
    "កម្មវិធីភ្ញៀវ REST ពេញលេញក្នុងកម្មវិធីរុករក៖ វិធីសាស្ត្រណាមួយ ក្បាល query ខ្លឹមសារ JSON/form/raw auth bearer ឬ basic និងអថេរ ជាមួយរបាយការណ៍ឆ្លើយតបពេញលេញ និង cURL ស្មើគ្នា។",
  ],
  use: [
    "The general-purpose tool when you need any method with full control; use the method testers for a guided single-method check.",
    "ឧបករណ៍ទូទៅពេលអ្នកត្រូវការវិធីសាស្ត្រណាមួយដោយគ្រប់គ្រងពេញលេញ។ ប្រើកម្មវិធីសាកល្បងតាមវិធីសាស្ត្រសម្រាប់ការត្រួតពិនិត្យណែនាំ។",
  ],
  title: "REST API client",
  related: ["api-request-tester", "get-request-tester", "post-request-tester", "api-request-chain-builder", "batch-api-request-tester"],
  samples: [
    { options: { method: "GET", url: "https://api.example.com/v1/status", dryRun: true } },
    {
      input: 'curl -X POST https://api.example.com/v1/orders -H \'Content-Type: application/json\' -d \'{"sku":"A1","qty":2}\'',
      options: { token: "demo-token", headers: "X-Request-Id: 42", dryRun: true },
    },
  ],
});

const API_TESTER = netTool({
  nameKh: "កម្មវិធីសាកល្បងសំណើ API",
  desc: [
    "Runs one API request from a pasted cURL command, raw HTTP message or JSON spec and shows status, headers, body, timing and the redacted cURL.",
    "ដំណើរការសំណើ API មួយពីពាក្យបញ្ជា cURL សារ HTTP ឆៅ ឬ JSON spec ដែលបិទភ្ជាប់ ហើយបង្ហាញស្ថានភាព ក្បាល ខ្លឹមសារ ពេលវេលា និង cURL ដែលលាក់សម្ងាត់។",
  ],
  use: [
    "Paste a request from documentation, a log or DevTools and run it as is; prefer the REST API Client when you build the request from fields.",
    "បិទភ្ជាប់សំណើពីឯកសារ log ឬ DevTools ហើយដំណើរការដូចដើម។ ប្រើ REST API Client ពេលបង្កើតសំណើពីវាល។",
  ],
  title: "API request test",
  related: ["rest-api-client", "curl-request-tester", "api-request-validator", "api-request-replay-tool"],
  samples: [
    { input: "GET https://api.example.com/v1/health", options: { dryRun: true } },
    {
      input:
        '{"method":"PUT","url":"https://api.example.com/v1/items/5","headers":{"Content-Type":"application/json"},"body":{"name":"x"},"auth":{"type":"bearer","token":"abc"}}',
      options: { dryRun: true },
    },
  ],
});

// ------------------------------------------------------------------ response time tester

const percentile = (sorted: number[], p: number): number =>
  sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];

const TIME_TESTER = defineTool({
  nameKh: "កម្មវិធីសាកល្បងពេលវេលាឆ្លើយតប API",
  desc: [
    "Sends the same request several times in sequence and reports min, average, median, p95 and max response time with a per-sample table.",
    "ផ្ញើសំណើដដែលជាច្រើនដងតាមលំដាប់ ហើយរាយការណ៍ពេលវេលាឆ្លើយតប min មធ្យម median p95 និង max ជាមួយតារាងតាមគំរូ។",
  ],
  use: [
    "Use it for a quick latency check of an endpoint you own; the numbers are browser-measured fetch time, not server time, and this is not a load test.",
    "ប្រើសម្រាប់ពិនិត្យ latency រហ័សនៃចំណុចប្រទាក់ដែលអ្នកជាម្ចាស់។ លេខជាពេលវេលា fetch ដែលវាស់ក្នុងកម្មវិធីរុករក មិនមែនពេលម៉ាស៊ីនមេទេ ហើយនេះមិនមែនជាតេស្តផ្ទុកទេ។",
  ],
  kind: "network",
  sensitive: true,
  related: ["rest-api-client", "get-request-tester", "batch-api-request-tester"],
  options: [
    inputBox(),
    ...netOptions({
      extras: [
        {
          name: "samples",
          type: "number",
          default: 5,
          min: 1,
          max: LIMITS.maxRequestsPerRun,
          desc: ["Number of sequential requests (1 to 25).", "ចំនួនសំណើតាមលំដាប់ (1 ដល់ 25)។"],
        },
        {
          name: "delayMs",
          type: "number",
          default: 0,
          min: 0,
          max: 2000,
          desc: [
            "Pause between samples in milliseconds (0 to 2000), to stay polite to the server.",
            "ពេលផ្អាករវាងគំរូ គិតជាមិល្លីវិនាទី (0 ដល់ 2000) ដើម្បីមិនបន្ទុកម៉ាស៊ីនមេ។",
          ],
        },
      ],
    }),
  ],
  samples: [
    { options: { url: "https://api.example.com/v1/health", samples: 5, dryRun: true } },
    {
      input: "curl -H 'Accept: application/json' https://api.example.com/v1/items?limit=1",
      options: { samples: 10, delayMs: 200, dryRun: true },
    },
  ],
  limits: [
    "Timing is browser-measured fetch time (DNS, TLS, network and body download), not server processing time. At most 25 sequential samples; it stops after 3 consecutive failures. It is not a load or stress test.",
    "ពេលវេលាជាពេល fetch ដែលវាស់ក្នុងកម្មវិធីរុករក (DNS TLS បណ្តាញ និងការទាញយកខ្លឹមសារ) មិនមែនពេលដំណើរការម៉ាស៊ីនមេទេ។ អតិបរមា 25 គំរូតាមលំដាប់ ហើយឈប់បន្ទាប់ពីបរាជ័យ 3 ដងជាប់គ្នា។ នេះមិនមែនជាតេស្តផ្ទុកទេ។",
  ],
  tips,
  ui: { inputLanguage: "bash", outputLanguage: "text" },
  run: fromBoth(async (text, opts) => {
    const built = buildRequest(text, opts);
    const n = opts.int("samples", 5, 1, LIMITS.maxRequestsPerRun);
    assertBudget(n);
    if (opts.bool("dryRun", false) || built.undefinedNames.length) {
      const ex = await executeRequest(`Response time test (${n} samples)`, built, opts);
      return out(ex.text, "response-time.txt", "text/plain", { dryRun: true, samples: n });
    }
    const lines = preamble(`Response time test (${n} samples, sequential)`, built, opts);
    const so = sendOptionsOf(opts);
    const delay = opts.int("delayMs", 0, 0, 2000);
    const times: number[] = [];
    const rows: string[] = ["  #  status   time(ms)   bytes"];
    let failures = 0;
    let streak = 0;
    for (let i = 1; i <= n; i++) {
      if (i > 1 && delay) await new Promise((r) => setTimeout(r, delay));
      const r = await sendRequest(built.spec, so);
      if (isFailure(r)) {
        failures++;
        streak++;
        rows.push(`${String(i).padStart(3)}  FAILED   ${String(r.timeMs).padStart(8)}   ${r.kind}: ${r.message.slice(0, 60)}`);
        if (streak >= 3) {
          rows.push("  stopped after 3 consecutive failures");
          break;
        }
      } else {
        streak = 0;
        times.push(r.timeMs);
        rows.push(`${String(i).padStart(3)}  ${String(r.status).padEnd(6)}   ${String(r.timeMs).padStart(8)}   ${r.bodyBytes}`);
      }
    }
    lines.push(...rows, "");
    const meta: Record<string, unknown> = { samples: n, ok: times.length, failures };
    if (times.length) {
      const s = [...times].sort((a, b) => a - b);
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      Object.assign(meta, {
        minMs: s[0],
        avgMs: Math.round(avg),
        p50Ms: percentile(s, 50),
        p95Ms: percentile(s, 95),
        maxMs: s[s.length - 1],
      });
      lines.push(
        `min ${s[0]} ms   avg ${avg.toFixed(1)} ms   p50 ${percentile(s, 50)} ms   p95 ${percentile(s, 95)} ms   max ${s[s.length - 1]} ms`,
      );
      lines.push("Percentiles use the nearest-rank method over the successful samples.");
    } else
      lines.push(failureLines({ failed: true, kind: "network-or-cors", message: "No sample succeeded.", timeMs: 0, notes: [] }).join("\n"));
    lines.push(
      "Times are measured in the browser (fetch start to body end). They are NOT server processing time, and the first sample often includes DNS/TLS setup.",
    );
    return out(lines.join("\n") + "\n", "response-time.txt", "text/plain", meta);
  }),
});

// ------------------------------------------------------------------ batch

function splitCommands(text: string): string[] {
  const cmds: string[] = [];
  let cur: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) {
      if (cur !== null && !cur.endsWith("\\")) {
        cmds.push(cur);
        cur = null;
      }
      continue;
    }
    if (cur !== null && cur.endsWith("\\")) cur = `${cur}\n${line}`;
    else {
      if (cur !== null) cmds.push(cur);
      cur = line;
    }
  }
  if (cur !== null) cmds.push(cur);
  return cmds;
}

export function parseBatch(text: string): RequestSpec[] {
  const t = text.trim();
  if (t.startsWith("[")) {
    const arr = parseJson(t);
    if (!Array.isArray(arr))
      return fail("BAD_BATCH", ["The batch must be a JSON array of request objects.", "ក្រុមត្រូវតែជា JSON array នៃវត្ថុសំណើ។"]);
    assertBudget(arr.length);
    return arr.map((x) => (typeof x === "string" ? parseAnyRequest(x) : specFromJson(JSON.stringify(x))));
  }
  const cmds = splitCommands(t);
  assertBudget(cmds.length);
  if (!cmds.length) return fail("MISSING_INPUT", ["Enter at least one request.", "សូមបញ្ចូលសំណើយ៉ាងហោចណាស់មួយ។"]);
  return cmds.map((c) => parseAnyRequest(c.replace(/\\\n/g, " ")));
}

const BATCH = defineTool({
  nameKh: "កម្មវិធីសាកល្បងសំណើ API ជាបណ្តុំ",
  desc: [
    "Runs up to 25 requests (cURL commands, `METHOD URL` lines or a JSON array) with limited concurrency and summarises every status and time in one table.",
    "ដំណើរការសំណើរហូតដល់ 25 (ពាក្យបញ្ជា cURL បន្ទាត់ `METHOD URL` ឬ JSON array) ដោយកំណត់ concurrency ហើយសង្ខេបស្ថានភាព និងពេលវេលាទាំងអស់ក្នុងតារាងមួយ។",
  ],
  use: [
    "Use it for a smoke check of many endpoints at once; use the chain builder when a later request depends on an earlier answer.",
    "ប្រើសម្រាប់ពិនិត្យរហ័សចំណុចប្រទាក់ច្រើនក្នុងពេលតែមួយ។ ប្រើកម្មវិធីបង្កើតខ្សែសង្វាក់ពេលសំណើក្រោយអាស្រ័យលើចម្លើយមុន។",
  ],
  kind: "network",
  sensitive: true,
  related: ["rest-api-client", "api-request-chain-builder", "api-response-time-tester"],
  options: [
    {
      ...inputBox([
        "One request per block: cURL commands, `GET https://...` lines or a JSON array of request objects (at most 25).",
        "សំណើមួយក្នុងមួយប្លុក៖ ពាក្យបញ្ជា cURL បន្ទាត់ `GET https://...` ឬ JSON array នៃវត្ថុសំណើ (អតិបរមា 25)។",
      ]),
      required: true,
    },
    ...netOptions({
      method: "none",
      omit: ["url", "query", "body", "bodyType", "username", "password"],
      extras: [
        {
          name: "concurrency",
          type: "number",
          default: 2,
          min: 1,
          max: LIMITS.maxConcurrency,
          desc: ["Parallel requests (1 to 4).", "សំណើស្របគ្នា (1 ដល់ 4)។"],
        },
      ],
    }),
  ],
  samples: [
    { input: "GET https://api.example.com/v1/health\nGET https://api.example.com/v1/users?limit=1", options: { dryRun: true } },
    {
      input:
        "curl -X POST https://api.example.com/v1/echo -H 'Content-Type: application/json' -d '{\"a\":1}'\n\ncurl https://{{host}}/v1/items/9\n\nHEAD https://cdn.example.com/a.js",
      options: { vars: "host=api.example.com", headers: "Accept: application/json", concurrency: 3, dryRun: true },
    },
  ],
  limits: [
    "At most 25 requests per run and 4 in parallel; each request obeys the same browser rules as the single-request tools (CORS, forbidden headers, timeout). Not a load tester.",
    "អតិបរមា 25 សំណើក្នុងមួយដំណើរការ និង 4 ស្របគ្នា។ សំណើនីមួយៗគោរពច្បាប់កម្មវិធីរុករកដូចឧបករណ៍សំណើតែមួយ (CORS ក្បាលហាមឃាត់ timeout)។ មិនមែនជាកម្មវិធីតេស្តផ្ទុកទេ។",
  ],
  tips,
  ui: { inputLanguage: "bash", outputLanguage: "text" },
  run: fromBoth(async (text, opts) => {
    const raw = textOf(text, opts);
    const specs = parseBatch(raw);
    const vars = parseVars(opts.str("vars", "", false, null, 200_000) ?? "");
    const extraHeaders = parseHeaderLines(opts.str("headers", "", false, null, 100_000) ?? "");
    const token = opts.str("token", "", false, null, 20_000);
    const redact = opts.bool("redact", true);
    const used = new Set<string>();
    const missing = new Set<string>();
    const prepared = specs.map((s) => {
      for (const h of extraHeaders) setHeader(s, h.name, h.value);
      if (token && !s.auth) s.auth = { type: "bearer", token };
      const r = substituteSpec(s, vars);
      r.used.forEach((u) => used.add(u));
      r.undefinedNames.forEach((u) => missing.add(u));
      return r.spec;
    });
    const dryRun = opts.bool("dryRun", false);
    if (missing.size && !dryRun)
      fail(
        "UNDEFINED_VARIABLE",
        [
          "Undefined variables: {names}. Define them in the variables field or remove the placeholders.",
          "អថេរមិនបានកំណត់៖ {names}។ សូមកំណត់ក្នុងវាលអថេរ ឬលុប placeholder។",
        ],
        { names: [...missing].join(", ") },
      );
    const lines = [`Batch API test: ${prepared.length} request(s)`, ""];
    if (missing.size) lines.push(`UNDEFINED variables: ${[...missing].join(", ")}`, "");
    if (dryRun) {
      prepared.forEach((s, i) => {
        const tg = missing.size ? null : targetOf(s.url);
        lines.push(`#${i + 1} ${s.method} ${s.url}${tg?.notice ? `   [${tg.kind} target]` : ""}`, curlOf(s, redact), "");
      });
      lines.push("DRY RUN: nothing was sent.");
      return out(lines.join("\n") + "\n", "batch-report.txt", "text/plain", { dryRun: true, requests: prepared.length });
    }
    prepared.forEach((s) => parseHttpUrl(s.url));
    const so = sendOptionsOf(opts);
    const results = await runLimited(
      prepared.map((s) => () => sendRequest(s, so)),
      opts.int("concurrency", 2, 1, LIMITS.maxConcurrency),
    );
    lines.push("  #  method  status   time(ms)   bytes  url");
    let okCount = 0;
    results.forEach((r, i) => {
      const s = prepared[i];
      if (isFailure(r))
        lines.push(
          `${String(i + 1).padStart(3)}  ${s.method.padEnd(6)}  FAILED  ${String(r.timeMs).padStart(8)}   -      ${s.url}  (${r.kind})`,
        );
      else {
        if (r.ok) okCount++;
        lines.push(
          `${String(i + 1).padStart(3)}  ${s.method.padEnd(6)}  ${String(r.status).padEnd(6)}  ${String(r.timeMs).padStart(8)}   ${String(r.bodyBytes).padEnd(6)} ${s.url}`,
        );
      }
    });
    const failed = results.filter(isFailure).length;
    lines.push("", `${okCount} of ${results.length} answered 2xx, ${failed} failed at network level.`);
    if (failed)
      lines.push(
        "",
        "Network-level failures are usually CORS, mixed content or an unreachable host: use the cURL commands from a dry run instead.",
      );
    return out(lines.join("\n") + "\n", "batch-report.txt", "text/plain", { requests: results.length, ok2xx: okCount, failed });
  }),
});

// ------------------------------------------------------------------ chain

interface ChainStep {
  name: string;
  spec: RequestSpec;
  extract: Record<string, string>;
  assert: string;
}

function parseChain(text: string): { vars: VarMap; steps: ChainStep[] } {
  const j = parseJson(text) as { vars?: unknown; steps?: unknown };
  if (!j || typeof j !== "object" || !Array.isArray(j.steps) || !j.steps.length)
    return fail("BAD_CHAIN", [
      'The chain must be a JSON object with a non-empty "steps" array.',
      'ខ្សែសង្វាក់ត្រូវតែជា JSON object ដែលមាន "steps" array មិនទទេ។',
    ]);
  assertBudget(j.steps.length);
  const vars = j.vars && typeof j.vars === "object" ? parseVars(JSON.stringify(j.vars)) : new Map<string, string>();
  const steps = (j.steps as Record<string, unknown>[]).map((s, i) => {
    if (!s || typeof s !== "object") return fail("BAD_CHAIN", ["Step {n} is not an object.", "ជំហាន {n} មិនមែនជាវត្ថុទេ។"], { n: i + 1 });
    const src = s.request ?? s.curl ?? s.raw;
    const spec =
      typeof src === "string"
        ? parseAnyRequest(src)
        : src && typeof src === "object"
          ? specFromJson(JSON.stringify(src))
          : fail("BAD_CHAIN", ['Step {n} needs "request", "curl" or "raw".', 'ជំហាន {n} ត្រូវការ "request" "curl" ឬ "raw"។'], { n: i + 1 });
    const extract: Record<string, string> = {};
    if (s.extract && typeof s.extract === "object")
      for (const [k, v] of Object.entries(s.extract as Record<string, unknown>)) {
        if (!/^[A-Za-z_][\w.-]{0,63}$/.test(k) || k === "__proto__")
          fail("BAD_VARIABLE", ["Invalid variable name: {name}.", "ឈ្មោះអថេរមិនត្រឹមត្រូវ៖ {name}។"], { name: k.slice(0, 40) });
        extract[k] = String(v);
      }
    const a = s.assert;
    return {
      name: String(s.name ?? `step ${i + 1}`),
      spec,
      extract,
      assert: Array.isArray(a) ? a.map(String).join("\n") : typeof a === "string" ? a : "",
    } as ChainStep;
  });
  return { vars, steps };
}

/** `$.path` reads the JSON body, `header.name` a response header, `status`, `body` the raw body. */
export function extractValue(res: SendResult, how: string): string | undefined {
  const h = how.trim();
  if (h === "status") return String(res.status);
  if (h === "body") return res.bodyText;
  if (/^header\./i.test(h)) return headerValue(res.headers, h.slice(7));
  let json: unknown;
  try {
    json = JSON.parse(res.bodyText);
  } catch {
    return undefined;
  }
  const r = getPath(json, h);
  if (!r.found) return undefined;
  return typeof r.value === "string" ? r.value : JSON.stringify(r.value);
}

const CHAIN = defineTool({
  nameKh: "កម្មវិធីបង្កើតខ្សែសង្វាក់សំណើ API",
  desc: [
    "Runs steps in order and feeds values from one answer (a JSON path, a header or the status) into the next request as {{variables}}, with assertions per step.",
    "ដំណើរការជំហានតាមលំដាប់ ហើយបញ្ចូលតម្លៃពីចម្លើយមួយ (JSON path ក្បាល ឬស្ថានភាព) ទៅសំណើបន្ទាប់ជា {{អថេរ}} ជាមួយ assertion ក្នុងមួយជំហាន។",
  ],
  use: [
    "Use it for flows such as login then fetch a profile with the returned token; the dry run shows each resolved request and which variables arrive from earlier steps.",
    "ប្រើសម្រាប់លំហូរដូចជាចូលគណនី រួចទាញប្រវត្តិរូបដោយ token ដែលបានត្រឡប់។ dry run បង្ហាញសំណើដែលបានដោះស្រាយនីមួយៗ និងអថេរណាមកពីជំហានមុន។",
  ],
  kind: "network",
  sensitive: true,
  related: ["rest-api-client", "batch-api-request-tester", "api-response-validator", "api-variable-manager"],
  options: [
    {
      ...inputBox([
        'Chain JSON: {"vars":{...},"steps":[{"name","request":{method,url,headers,body}|"curl":"...","extract":{"token":"$.data.token","etag":"header.etag"},"assert":["status == 200"]}]} (at most 25 steps).',
        'JSON ខ្សែសង្វាក់៖ {"vars":{...},"steps":[{"name","request":{...}|"curl":"...","extract":{"token":"$.data.token"},"assert":["status == 200"]}]} (អតិបរមា 25 ជំហាន)។',
      ]),
      required: true,
    },
    ...netOptions({
      method: "none",
      omit: ["url", "query", "headers", "body", "bodyType", "token", "username", "password"],
      extras: [
        {
          name: "stopOnFail",
          type: "boolean",
          default: true,
          desc: ["Stop the chain at the first failed step or failed assertion.", "ឈប់ខ្សែសង្វាក់នៅជំហានបរាជ័យដំបូង ឬ assertion បរាជ័យដំបូង។"],
        },
      ],
    }),
  ],
  samples: [
    {
      input: JSON.stringify(
        {
          vars: { base: "https://api.example.com" },
          steps: [
            {
              name: "login",
              request: { method: "POST", url: "{{base}}/login", body: { user: "ada" } },
              extract: { token: "$.token" },
              assert: ["status == 200"],
            },
            { name: "profile", request: { method: "GET", url: "{{base}}/me", headers: { Authorization: "Bearer {{token}}" } } },
          ],
        },
        null,
        2,
      ),
      options: { dryRun: true },
    },
    {
      input: JSON.stringify({
        vars: { host: "api.example.com" },
        steps: [
          {
            name: "create",
            curl: "curl -X POST https://{{host}}/items -d '{\"n\":1}'",
            extract: { id: "$.id", etag: "header.etag" },
            assert: ["status in 200..201", "json $.id exists"],
          },
          { name: "fetch", curl: "curl https://{{host}}/items/{{id}} -H 'If-Match: {{etag}}'" },
          { name: "remove", request: { method: "DELETE", url: "https://{{host}}/items/{{id}}" }, assert: ["status in 200..204"] },
        ],
      }),
      options: { stopOnFail: false, dryRun: true },
    },
  ],
  limits: [
    "At most 25 sequential steps, one request each, with the browser limits of the single-request tools. Extracted values live only in memory during the run and secret-looking names are masked in the report.",
    "អតិបរមា 25 ជំហានតាមលំដាប់ មួយសំណើក្នុងមួយជំហាន ជាមួយដែនកំណត់កម្មវិធីរុករកដូចឧបករណ៍សំណើតែមួយ។ តម្លៃដែលបានទាញយកស្ថិតតែក្នុងអង្គចងចាំអំឡុងពេលដំណើរការ ហើយឈ្មោះដែលមើលទៅដូចសម្ងាត់ត្រូវបានលាក់ក្នុងរបាយការណ៍។",
  ],
  tips,
  ui: { inputLanguage: "json", outputLanguage: "text" },
  run: fromBoth(async (text, opts) => {
    const { vars: initial, steps } = parseChain(textOf(text, opts));
    const vars: VarMap = new Map([...initial, ...parseVars(opts.str("vars", "", false, null, 200_000) ?? "")]);
    const redact = opts.bool("redact", true);
    const dryRun = opts.bool("dryRun", false);
    const stopOnFail = opts.bool("stopOnFail", true);
    const so = sendOptionsOf(opts);
    const lines = [`Request chain: ${steps.length} step(s)${dryRun ? " (dry run)" : ""}`, ""];
    const promised = new Set<string>();
    let failedSteps = 0;
    let passedAsserts = 0;
    let failedAsserts = 0;
    for (const [i, step] of steps.entries()) {
      const sub = substituteSpec(step.spec, vars);
      const pending = sub.undefinedNames.filter((n) => !promised.has(n));
      lines.push(`--- Step ${i + 1}: ${step.name} ---`, `${sub.spec.method} ${sub.spec.url}`);
      if (sub.undefinedNames.length)
        lines.push(`variables from earlier steps: ${sub.undefinedNames.filter((n) => promised.has(n)).join(", ") || "-"}`);
      if (pending.length) {
        lines.push(`ERROR: undefined variables: ${pending.join(", ")} (no earlier step extracts them)`);
        failedSteps++;
        if (!dryRun) {
          if (stopOnFail) {
            lines.push("Chain stopped.");
            break;
          }
          lines.push("");
          continue;
        }
      }
      lines.push(curlOf(sub.spec, redact));
      Object.keys(step.extract).forEach((k) => promised.add(k));
      if (dryRun) {
        if (Object.keys(step.extract).length)
          lines.push(
            `will extract: ${Object.entries(step.extract)
              .map(([k, v]) => `${k} <- ${v}`)
              .join(", ")}`,
          );
        if (step.assert.trim()) lines.push(`assertions: ${step.assert.split("\n").filter(Boolean).length}`);
        lines.push("");
        continue;
      }
      parseHttpUrl(sub.spec.url);
      const r = await sendRequest(sub.spec, so);
      if (isFailure(r)) {
        lines.push(...failureLines(r), "");
        failedSteps++;
        if (stopOnFail) {
          lines.push("Chain stopped.");
          break;
        }
        continue;
      }
      lines.push(`-> ${r.status} ${r.statusText} in ${r.timeMs} ms, ${r.bodyBytes} bytes`);
      for (const [name, how] of Object.entries(step.extract)) {
        const v = extractValue(r, how);
        if (v === undefined) lines.push(`extract ${name} <- ${how}: NOT FOUND`);
        else {
          vars.set(name, v);
          lines.push(
            `extract ${name} <- ${how}: ${redact && isSecretName(name) ? maskValue(v) : v.length > 80 ? `${v.slice(0, 80)}...` : v}`,
          );
        }
      }
      let stepFailed = false;
      if (step.assert.trim()) {
        const res = evaluateAssertions(step.assert, {
          status: r.status,
          statusText: r.statusText,
          headers: r.headers,
          body: r.bodyText,
          timeMs: r.timeMs,
        });
        lines.push(...assertionReport(res).map((l) => `  ${l}`));
        passedAsserts += res.filter((x) => x.ok).length;
        const bad = res.filter((x) => !x.ok).length;
        failedAsserts += bad;
        stepFailed = bad > 0;
      }
      lines.push("");
      if (stepFailed) {
        failedSteps++;
        if (stopOnFail) {
          lines.push("Chain stopped at the failed assertion.");
          break;
        }
      }
    }
    lines.push(
      "",
      dryRun
        ? "DRY RUN: nothing was sent."
        : `Summary: ${failedSteps} failed step(s), ${passedAsserts} assertion(s) passed, ${failedAsserts} failed.`,
    );
    return out((redact ? maskSecretValues(lines.join("\n"), vars) : lines.join("\n")) + "\n", "chain-report.txt", "text/plain", {
      steps: steps.length,
      failedSteps,
      dryRun,
    });
  }),
});

// ------------------------------------------------------------------ replay

function specFromReplayInput(text: string): { spec: RequestSpec; expected?: number } {
  const t = text.trim();
  if (t.startsWith("{")) {
    const j = parseJson(t) as Record<string, unknown>;
    if (j.request !== undefined) {
      const req = j.request;
      const spec = typeof req === "string" ? parseAnyRequest(req) : specFromJson(JSON.stringify(req));
      const resp = (j.response ?? {}) as { status?: unknown };
      const st = Number(resp.status ?? j.status);
      return { spec, ...(Number.isInteger(st) && st >= 100 ? { expected: st } : {}) };
    }
  }
  return { spec: parseAnyRequest(t) };
}

const REPLAY = defineTool({
  nameKh: "ឧបករណ៍ចាក់ឡើងវិញសំណើ API",
  desc: [
    "Replays a captured request (cURL, raw HTTP, JSON spec or a history entry with its recorded status) up to 10 times and compares each answer with the recorded one.",
    "ចាក់សំណើដែលបានចាប់ឡើងវិញ (cURL HTTP ឆៅ JSON spec ឬធាតុប្រវត្តិជាមួយស្ថានភាពដែលបានកត់ត្រា) រហូតដល់ 10 ដង ហើយប្រៀបធៀបចម្លើយនីមួយៗជាមួយអ្វីដែលបានកត់ត្រា។",
  ],
  use: [
    "Use it to reproduce a bug from a log or a HAR entry, or to check that an answer is stable across repeats.",
    "ប្រើដើម្បីបង្កើតបញ្ហាឡើងវិញពី log ឬធាតុ HAR ឬពិនិត្យថាចម្លើយមានស្ថិរភាពពេលធ្វើម្តងទៀត។",
  ],
  kind: "network",
  sensitive: true,
  related: ["api-request-history", "rest-api-client", "api-request-tester"],
  options: [
    inputBox([
      'The captured request: cURL, raw HTTP, JSON spec, or {"request": ..., "response": {"status": 200}} from a history entry.',
      'សំណើដែលបានចាប់៖ cURL HTTP ឆៅ JSON spec ឬ {"request": ..., "response": {"status": 200}} ពីធាតុប្រវត្តិ។',
    ]),
    ...netOptions({
      omit: ["url", "query", "body", "bodyType", "username", "password"],
      extras: [
        {
          name: "times",
          type: "number",
          default: 1,
          min: 1,
          max: 10,
          desc: ["How many times to replay the request (1 to 10).", "ចំនួនដងដែលត្រូវចាក់សំណើឡើងវិញ (1 ដល់ 10)។"],
        },
        {
          name: "expectStatus",
          type: "number",
          default: 0,
          min: 0,
          max: 599,
          desc: ["Expected status code (0 = use the recorded one, if any).", "កូដស្ថានភាពដែលរំពឹង (0 = ប្រើដែលបានកត់ត្រា បើមាន)។"],
        },
      ],
    }),
  ],
  samples: [
    {
      input: "curl https://api.example.com/v1/users/7 -H 'Accept: application/json'",
      options: { times: 3, expectStatus: 200, dryRun: true },
    },
    {
      input: JSON.stringify({
        request: { method: "POST", url: "https://api.example.com/v1/echo", body: { a: 1 } },
        response: { status: 201 },
      }),
      options: { token: "demo", dryRun: true },
    },
  ],
  limits: [
    "At most 10 replays per run, sequential, with the browser limits of the single-request tools. The body hash only compares what was received (up to the display cap).",
    "អតិបរមា 10 ដងក្នុងមួយដំណើរការ តាមលំដាប់ ជាមួយដែនកំណត់កម្មវិធីរុករកដូចឧបករណ៍សំណើតែមួយ។ hash ខ្លឹមសារប្រៀបធៀបតែអ្វីដែលបានទទួល (រហូតដល់ដែនកំណត់បង្ហាញ)។",
  ],
  tips,
  ui: { inputLanguage: "bash", outputLanguage: "text" },
  run: fromBoth(async (text, opts) => {
    const { spec: base, expected } = specFromReplayInput(textOf(text, opts));
    const built = buildRequestFromSpec(base, opts);
    const times = opts.int("times", 1, 1, 10);
    const want = opts.int("expectStatus", 0, 0, 599) || expected;
    if (opts.bool("dryRun", false) || built.undefinedNames.length) {
      const ex = await executeRequest(`Replay (${times}x)${want ? `, expecting status ${want}` : ""}`, built, opts);
      return out(ex.text, "replay-report.txt", "text/plain", { dryRun: true, times });
    }
    const lines = preamble(`Replay (${times}x)${want ? `, expecting status ${want}` : ""}`, built, opts);
    const so = sendOptionsOf(opts);
    const hashes: string[] = [];
    let matches = 0;
    for (let i = 1; i <= times; i++) {
      const r = await sendRequest(built.spec, so);
      if (isFailure(r)) {
        lines.push(`#${i} FAILED (${r.kind}) ${r.message}`);
        continue;
      }
      const h = (await sha256Hex(new TextEncoder().encode(r.bodyText))).slice(0, 12);
      hashes.push(h);
      const ok = want ? r.status === want : r.ok;
      if (ok) matches++;
      lines.push(
        `#${i} ${r.status} ${r.timeMs} ms ${r.bodyBytes} B body-sha256:${h} ${want ? (ok ? "matches expected status" : `DIFFERS from expected ${want}`) : ""}`.trim(),
      );
    }
    const stable =
      hashes.length > 1
        ? new Set(hashes).size === 1
          ? "the body was identical on every replay"
          : "the body changed between replays (timestamps, ids or caching)"
        : "";
    lines.push("", `${matches} of ${times} replays matched${want ? ` status ${want}` : " (2xx)"}.${stable ? ` ${stable}.` : ""}`);
    if (!hashes.length) lines.push(pickCors());
    return out(lines.join("\n") + "\n", "replay-report.txt", "text/plain", { times, matches });
  }),
});

const pickCors = (): string => pick(CORS_NOTE);

/** buildRequest for a spec that was already parsed from the editor text (the text must not be parsed twice). */
function buildRequestFromSpec(spec: RequestSpec, opts: Opts): BuiltRequest {
  const json = JSON.stringify({
    method: spec.method,
    url: spec.url,
    headers: spec.headers,
    ...(spec.body.kind !== "none" ? { body: spec.body.text ?? "" } : {}),
  });
  const built = buildRequest(json, opts);
  // keep the original body kind, auth and transport options of the captured request
  built.spec.body = substituteSpec({ ...spec, headers: [] }, built.vars).spec.body;
  if (spec.auth && !built.spec.auth) built.spec.auth = spec.auth;
  built.spec.opts = { ...spec.opts, ...built.spec.opts };
  return built;
}

// ------------------------------------------------------------------ upload / multipart / download / form

const NO_BODY = ["body", "bodyType", "query"];

function parsePart(line: string, name: string, rest: string): PartDef {
  if (!rest.startsWith("@")) return { name, value: rest };
  const [file, mime, ...content] = rest.slice(1).split("|");
  const c = content.join("|");
  const bytes = c.startsWith("base64:") ? fromBase64(c.slice(7)) : new TextEncoder().encode(c);
  if (!file) fail("BAD_PART", ["Part line has no file name: {line}.", "បន្ទាត់ផ្នែកគ្មានឈ្មោះឯកសារ៖ {line}។"], { line: line.slice(0, 60) });
  return { name, value: "", file: safeFileName(file), contentType: (mime || "application/octet-stream").trim(), bytes };
}

export function parseParts(raw: string): PartDef[] {
  const parts: PartDef[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const l = line.trim();
    if (!l || l.startsWith("#")) continue;
    const c = l.indexOf("=");
    if (c < 1)
      fail("BAD_PART", ["Part line is not `name=value`: {line}.", "បន្ទាត់ផ្នែកមិនមែន `name=value` ទេ៖ {line}។"], { line: l.slice(0, 60) });
    parts.push(parsePart(l, l.slice(0, c).trim(), l.slice(c + 1)));
  }
  if (parts.length > 50) fail("TOO_MANY_PARTS", ["At most 50 parts.", "អតិបរមា 50 ផ្នែក។"]);
  return parts;
}

function multipartReport(parts: PartDef[], total: number): string[] {
  return [
    `Multipart parts (${parts.length}, ${formatBytes(total)} of data):`,
    ...parts.map((p) =>
      p.file !== undefined
        ? `  ${p.name}: file "${p.file}" ${p.contentType ?? ""} ${p.bytes?.length ?? 0} bytes`
        : `  ${p.name}: text ${byteLength(p.value)} bytes`,
    ),
    "The browser writes the multipart boundary and Content-Length itself; set no Content-Type header.",
    "",
  ];
}

async function sendMultipart(
  title: string,
  built: BuiltRequest,
  parts: PartDef[],
  opts: Opts,
  filename: string,
  extraBefore: string[] = [],
): Promise<ReturnType<typeof out>> {
  if (["GET", "HEAD"].includes(built.spec.method))
    fail("BAD_METHOD", ["A multipart body needs POST, PUT or PATCH.", "ខ្លឹមសារ multipart ត្រូវការ POST PUT ឬ PATCH។"]);
  const { fd, fields, total } = formDataOf(parts);
  built.spec.body = { kind: "multipart", fields };
  built.spec.headers = built.spec.headers.filter((h) => h.name.toLowerCase() !== "content-type");
  const dry = opts.bool("dryRun", false);
  const ex = await executeRequest(title, built, opts, {
    before: [...multipartReport(parts, total), ...extraBefore],
    fetchImpl: dry ? undefined : withBody(fd),
  });
  return out(ex.text, filename, "text/plain", { ...metaOf(ex), parts: parts.length, uploadBytes: total });
}

const UPLOAD = defineTool({
  nameKh: "កម្មវិធីសាកល្បងផ្ទុកឡើងឯកសារ API",
  desc: [
    "Uploads a file as multipart/form-data to an endpoint. The file is generated test bytes of a chosen size or your pasted base64; local disk paths are never read.",
    "ផ្ទុកឡើងឯកសារជា multipart/form-data ទៅចំណុចប្រទាក់។ ឯកសារជា byte សាកល្បងដែលបង្កើតតាមទំហំជ្រើស ឬ base64 ដែលអ្នកបិទភ្ជាប់ មិនអានផ្លូវថាសក្នុងម៉ាស៊ីនទេ។",
  ],
  use: [
    "Use it to test upload endpoints, size limits and accepted types; the report shows the SHA-256 of what was sent so you can compare it with the server.",
    "ប្រើដើម្បីសាកល្បងចំណុចប្រទាក់ផ្ទុកឡើង ដែនកំណត់ទំហំ និងប្រភេទដែលទទួល។ របាយការណ៍បង្ហាញ SHA-256 នៃអ្វីដែលបានផ្ញើ ដើម្បីប្រៀបធៀបជាមួយម៉ាស៊ីនមេ។",
  ],
  kind: "network",
  sensitive: true,
  related: ["multipart-form-data-tester", "api-file-download-tester", "rest-api-client"],
  options: [
    inputBox(),
    ...netOptions({
      methodDefault: "POST",
      omit: NO_BODY,
      extras: [
        { name: "fieldName", type: "text", default: "file", desc: ["Form field name of the file part.", "ឈ្មោះវាល form នៃផ្នែកឯកសារ។"] },
        {
          name: "fileName",
          type: "text",
          default: "test-upload.txt",
          desc: ["File name sent in the part (path separators are removed).", "ឈ្មោះឯកសារដែលផ្ញើក្នុងផ្នែក (ដកសញ្ញាបំបែកផ្លូវចេញ)។"],
        },
        { name: "contentType", type: "text", default: "text/plain", desc: ["MIME type of the file part.", "ប្រភេទ MIME នៃផ្នែកឯកសារ។"] },
        {
          name: "fileBase64",
          type: "textarea",
          default: "",
          required: false,
          desc: [
            "The file content as base64 (or a data: URL). Leave empty to generate test bytes.",
            "មាតិកាឯកសារជា base64 (ឬ data: URL)។ ទុកទទេដើម្បីបង្កើត byte សាកល្បង។",
          ],
        },
        {
          name: "testSizeKb",
          type: "number",
          default: 4,
          min: 0,
          max: 5120,
          desc: [
            "Size of the generated test file in KiB (0 to 5120) when no base64 is given.",
            "ទំហំឯកសារសាកល្បងដែលបង្កើតជា KiB (0 ដល់ 5120) ពេលមិនមាន base64។",
          ],
        },
        {
          name: "extraFields",
          type: "textarea",
          default: "",
          required: false,
          desc: ["Additional text fields, one `name=value` per line.", "វាលអត្ថបទបន្ថែម មួយបន្ទាត់ក្នុងមួយ `name=value`។"],
        },
      ],
    }),
  ],
  samples: [
    { options: { url: "https://api.example.com/v1/upload", testSizeKb: 8, dryRun: true } },
    {
      options: {
        url: "https://api.example.com/v1/avatars",
        method: "PUT",
        fieldName: "avatar",
        fileName: "a.png",
        contentType: "image/png",
        fileBase64: "iVBORw0KGgo=",
        extraFields: "user=7\nvisibility=public",
        token: "demo-token",
        dryRun: true,
      },
    },
  ],
  limits: [
    "The file part is at most 5 MiB and comes only from pasted base64 or generated bytes (no local file access). The multipart boundary is written by the browser, so the cURL equivalent uses a placeholder file you must create locally.",
    "ផ្នែកឯកសារអតិបរមា 5 MiB ហើយមកពី base64 ដែលបិទភ្ជាប់ ឬ byte ដែលបង្កើតតែប៉ុណ្ណោះ (មិនចូលប្រើឯកសារក្នុងម៉ាស៊ីនទេ)។ ព្រំដែន multipart ត្រូវបានសរសេរដោយកម្មវិធីរុករក ដូច្នេះ cURL ស្មើគ្នាប្រើឯកសារ placeholder ដែលអ្នកត្រូវបង្កើតក្នុងម៉ាស៊ីន។",
  ],
  tips,
  ui: { inputLanguage: "bash", outputLanguage: "text" },
  run: fromBoth(async (text, opts) => {
    const built = buildRequest(text, opts);
    const b64 = (opts.str("fileBase64", "", false, null, 8_000_000) ?? "").trim();
    const size = opts.int("testSizeKb", 4, 0, 5120) * 1024;
    const fileName = safeFileName(opts.str("fileName", "test-upload.txt") ?? "test-upload.txt");
    const bytes = b64 ? fromBase64(b64) : testBytes(size);
    const parts: PartDef[] = [
      ...parsePairLines(opts.str("extraFields", "", false, null, 100_000) ?? "").map((p) => ({ name: p.name, value: p.value })),
      {
        name: opts.str("fieldName", "file", false, null, 100) ?? "file",
        value: "",
        file: fileName,
        contentType: (opts.str("contentType", "text/plain") ?? "text/plain").trim(),
        bytes,
      },
    ];
    const hash = await sha256Hex(bytes);
    const hint = b64
      ? `(create ${fileName} from your base64 first)`
      : `head -c ${bytes.length} /dev/zero > ${fileName}   # any file of the same size`;
    return sendMultipart("File upload test", built, parts, opts, "upload-report.txt", [
      `File: ${fileName}, ${bytes.length} bytes, ${parts[parts.length - 1].contentType}, sha256 ${hash}`,
      `Local file for the cURL command: ${hint}`,
      "",
    ]);
  }),
});

const MULTIPART = defineTool({
  nameKh: "កម្មវិធីសាកល្បង Multipart Form Data",
  desc: [
    "Builds and sends a multipart/form-data request from text fields and inline file parts, listing every part with its size and the equivalent cURL.",
    "បង្កើត និងផ្ញើសំណើ multipart/form-data ពីវាលអត្ថបទ និងផ្នែកឯកសារក្នុងអត្ថបទ ដោយរាយផ្នែកនីមួយៗជាមួយទំហំ និង cURL ស្មើគ្នា។",
  ],
  use: [
    "Use it to test forms that mix fields and files, or to learn how a multipart body is composed; use the file upload tester for a single large file.",
    "ប្រើដើម្បីសាកល្បង form ដែលលាយវាល និងឯកសារ ឬរៀនពីរបៀបផ្សំខ្លឹមសារ multipart។ ប្រើកម្មវិធីសាកល្បងផ្ទុកឡើងឯកសារសម្រាប់ឯកសារធំតែមួយ។",
  ],
  kind: "network",
  sensitive: true,
  related: ["api-file-upload-tester", "form-url-encoded-request-tester", "rest-api-client"],
  options: [
    inputBox(),
    ...netOptions({
      methodDefault: "POST",
      omit: NO_BODY,
      extras: [
        {
          name: "parts",
          type: "textarea",
          default: "",
          required: false,
          desc: [
            "One part per line: `name=value` for text, `name=@filename|mime|content` for a file (content may start with base64:).",
            "មួយផ្នែកក្នុងមួយបន្ទាត់៖ `name=value` សម្រាប់អត្ថបទ `name=@filename|mime|content` សម្រាប់ឯកសារ (មាតិកាអាចចាប់ផ្តើមដោយ base64:)។",
          ],
        },
      ],
    }),
  ],
  samples: [
    { options: { url: "https://api.example.com/v1/forms", parts: "title=Hello\ncomment=First post", dryRun: true } },
    {
      options: {
        url: "https://api.example.com/v1/docs",
        parts: 'meta={"k":1}\nreport=@r.csv|text/csv|a,b\\n1,2\nlogo=@l.png|image/png|base64:iVBORw0KGgo=',
        token: "demo",
        dryRun: true,
      },
    },
  ],
  limits: NET_LIMITS,
  tips,
  ui: { inputLanguage: "bash", outputLanguage: "text" },
  run: fromBoth(async (text, opts) => {
    const built = buildRequest(text, opts);
    let parts = parseParts(opts.str("parts", "", false, null, 8_000_000) ?? "");
    const note: string[] = [];
    if (!parts.length) {
      parts = (built.spec.body.fields ?? []).map((f) => ({
        name: f.name,
        value: f.value,
        ...(f.file
          ? { file: safeFileName(f.file), contentType: f.contentType ?? "application/octet-stream", bytes: new Uint8Array() }
          : {}),
      }));
      if (parts.some((p) => p.file !== undefined))
        note.push(
          "Files referenced as @path in the pasted cURL are sent empty: this tool never reads local files. Use name=@file|mime|content in the parts field instead.",
          "",
        );
    }
    if (!parts.length) fail("NO_PARTS", ["Add at least one part (name=value).", "សូមបន្ថែមយ៉ាងហោចណាស់មួយផ្នែក (name=value)។"]);
    return sendMultipart("Multipart form data test", built, parts, opts, "multipart-report.txt", note);
  }),
});

const FORM_URLENCODED = defineTool({
  nameKh: "កម្មវិធីសាកល្បងសំណើ Form URL Encoded",
  desc: [
    "Encodes `name=value` fields as application/x-www-form-urlencoded, shows the exact body and decoded pairs, and sends it as a POST (or PUT/PATCH).",
    "អ៊ិនកូដវាល `name=value` ជា application/x-www-form-urlencoded បង្ហាញខ្លឹមសារពិតប្រាកដ និងគូដែលបានបកស្រាយ ហើយផ្ញើជា POST (ឬ PUT/PATCH)។",
  ],
  use: [
    "Use it for login forms and legacy endpoints that expect a urlencoded body; repeated names become repeated parameters.",
    "ប្រើសម្រាប់ form ចូលគណនី និងចំណុចប្រទាក់ចាស់ដែលរំពឹងខ្លឹមសារ urlencoded។ ឈ្មោះដដែលៗក្លាយជាប៉ារ៉ាម៉ែត្រដដែលៗ។",
  ],
  kind: "network",
  sensitive: true,
  related: ["multipart-form-data-tester", "post-request-tester", "rest-api-client"],
  options: [
    inputBox(),
    ...netOptions({
      methodDefault: "POST",
      omit: NO_BODY,
      extras: [
        {
          name: "fields",
          type: "textarea",
          default: "",
          required: false,
          desc: [
            "Form fields, one `name=value` per line (names may repeat; values are percent-encoded for you).",
            "វាល form មួយបន្ទាត់ក្នុងមួយ `name=value` (ឈ្មោះអាចដដែល តម្លៃត្រូវបានអ៊ិនកូដ percent ឲ្យអ្នក)។",
          ],
        },
      ],
    }),
  ],
  samples: [
    {
      options: {
        url: "https://api.example.com/oauth/token",
        fields: "grant_type=password\nusername=ada\npassword=s3cret pw",
        dryRun: true,
      },
    },
    {
      options: {
        url: "https://api.example.com/search",
        method: "PUT",
        fields: "q=a&b=c\ntag=x\ntag=y\nname=Zoë ☃",
        headers: "Accept: application/json",
        dryRun: true,
      },
    },
  ],
  limits: NET_LIMITS,
  tips,
  ui: { inputLanguage: "bash", outputLanguage: "text" },
  run: fromBoth(async (text, opts) => {
    const built = buildRequest(text, opts);
    const fieldsRaw = opts.str("fields", "", false, null, 1_000_000) ?? "";
    let body: string;
    if (fieldsRaw.trim()) body = encodeForm(parsePairLines(fieldsRaw));
    else if (built.spec.body.kind === "form" || built.spec.body.kind === "raw") body = built.spec.body.text ?? "";
    else
      return fail("NO_FIELDS", [
        "Add form fields (name=value) or paste a request with a urlencoded body.",
        "សូមបន្ថែមវាល form (name=value) ឬបិទភ្ជាប់សំណើដែលមានខ្លឹមសារ urlencoded។",
      ]);
    if (["GET", "HEAD"].includes(built.spec.method))
      fail("BAD_METHOD", ["A form body needs POST, PUT or PATCH.", "ខ្លឹមសារ form ត្រូវការ POST PUT ឬ PATCH។"]);
    built.spec.body = { kind: "form", text: body };
    setHeader(built.spec, "Content-Type", "application/x-www-form-urlencoded");
    const pairs = [...new URLSearchParams(body).entries()];
    const ex = await executeRequest("Form URL encoded test", built, opts, {
      before: [
        `Encoded body (${byteLength(body)} bytes): ${body.length > 300 ? `${body.slice(0, 300)}...` : body}`,
        "Decoded fields:",
        ...pairs.slice(0, 50).map(([k, v]) => `  ${k} = ${/pass|secret|token/i.test(k) && opts.bool("redact", true) ? "<redacted>" : v}`),
        "",
      ],
    });
    return out(ex.text, "form-report.txt", "text/plain", { ...metaOf(ex), fields: pairs.length, bodyBytes: byteLength(body) });
  }),
});

// download

function magicOf(b: Uint8Array): string {
  const h = (...x: number[]) => x.every((v, i) => b[i] === v);
  if (h(0x89, 0x50, 0x4e, 0x47)) return "PNG image";
  if (h(0x25, 0x50, 0x44, 0x46)) return "PDF document";
  if (h(0x50, 0x4b, 0x03, 0x04)) return "ZIP archive (also docx/xlsx/jar)";
  if (h(0x1f, 0x8b)) return "gzip data";
  if (h(0xff, 0xd8, 0xff)) return "JPEG image";
  if (h(0x47, 0x49, 0x46, 0x38)) return "GIF image";
  if (h(0x7f, 0x45, 0x4c, 0x46)) return "ELF executable";
  if (h(0x4d, 0x5a)) return "Windows executable (MZ)";
  if (b.length && [...b.slice(0, 256)].every((x) => x === 9 || x === 10 || x === 13 || (x >= 32 && x < 127) || x >= 0xc2))
    return "text (UTF-8 or ASCII)";
  return "unknown binary";
}

export function dispositionName(cd: string | undefined): string | undefined {
  if (!cd) return undefined;
  const star = /filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i.exec(cd);
  if (star) {
    try {
      return safeFileName(decodeURIComponent(star[2].trim()));
    } catch {
      /* fall through */
    }
  }
  const m = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(cd);
  const n = (m?.[1] ?? m?.[2])?.trim();
  return n ? safeFileName(n) : undefined;
}

const DOWNLOAD = defineTool({
  nameKh: "កម្មវិធីសាកល្បងទាញយកឯកសារ API",
  desc: [
    "Downloads a file with a streamed size cap and reports size, content type, Content-Disposition file name, detected file type and SHA-256 without saving anything.",
    "ទាញយកឯកសារដោយកំណត់ទំហំ stream ហើយរាយការណ៍ទំហំ ប្រភេទមាតិកា ឈ្មោះឯកសារ Content-Disposition ប្រភេទឯកសារដែលរកឃើញ និង SHA-256 ដោយមិនរក្សាទុកអ្វីទេ។",
  ],
  use: [
    "Use it to verify a download endpoint: right headers, right size, expected checksum; paste the published SHA-256 to compare.",
    "ប្រើដើម្បីផ្ទៀងផ្ទាត់ចំណុចប្រទាក់ទាញយក៖ ក្បាលត្រឹមត្រូវ ទំហំត្រឹមត្រូវ checksum ដែលរំពឹង។ បិទភ្ជាប់ SHA-256 ដែលបានផ្សព្វផ្សាយដើម្បីប្រៀបធៀប។",
  ],
  kind: "network",
  sensitive: true,
  related: ["api-file-upload-tester", "head-request-tester", "rest-api-client"],
  options: [
    inputBox(),
    ...netOptions({
      omit: ["method", "body", "bodyType"],
      method: "none",
      extras: [
        {
          name: "maxMb",
          type: "number",
          default: 5,
          min: 1,
          max: 5,
          desc: [
            "Maximum bytes read, in MiB (1 to 5); larger files are cut and the hash is not computed.",
            "បៃអតិបរមាដែលអាន គិតជា MiB (1 ដល់ 5)។ ឯកសារធំជាងនេះត្រូវបានកាត់ ហើយមិនគណនា hash ទេ។",
          ],
        },
        {
          name: "expectedSha256",
          type: "text",
          default: "",
          desc: ["Optional SHA-256 (hex) to compare with the downloaded bytes.", "SHA-256 (hex) ជម្រើសសម្រាប់ប្រៀបធៀបជាមួយ byte ដែលបានទាញយក។"],
        },
      ],
    }),
  ],
  samples: [
    { options: { url: "https://cdn.example.com/files/report.pdf", dryRun: true } },
    {
      input: "curl -L -H 'Authorization: Bearer {{t}}' https://downloads.example.com/v1/export?id=9",
      options: {
        vars: "t=demo-token",
        maxMb: 2,
        expectedSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        dryRun: true,
      },
    },
  ],
  limits: [
    "Reads at most 5 MiB and never writes a file to disk: to save the file use the cURL command (curl -OJ). Cross-origin downloads need CORS to be readable, and Content-Disposition is only visible when the server exposes it.",
    "អានអតិបរមា 5 MiB ហើយមិនសរសេរឯកសារទៅថាសទេ៖ ដើម្បីរក្សាទុកឯកសារ សូមប្រើពាក្យបញ្ជា cURL (curl -OJ)។ ការទាញយកឆ្លងដែនត្រូវការ CORS ដើម្បីអានបាន ហើយ Content-Disposition ឃើញតែពេលម៉ាស៊ីនមេបង្ហាញ។",
  ],
  tips,
  ui: { inputLanguage: "bash", outputLanguage: "text" },
  run: fromBoth(async (text, opts) => {
    const built = buildRequest(text, opts, { method: "GET" });
    const cap = opts.int("maxMb", 5, 1, 5) * 1024 * 1024;
    const expected = (opts.str("expectedSha256", "", false, null, 200) ?? "").trim().toLowerCase();
    if (expected && !/^[0-9a-f]{64}$/.test(expected))
      fail("BAD_HASH", ["expectedSha256 must be 64 hexadecimal characters.", "expectedSha256 ត្រូវតែជាតួអក្សរ hexadecimal 64។"]);
    const tap: { bytes: Uint8Array; over: boolean; done: Promise<void> } = {
      bytes: new Uint8Array(),
      over: false,
      done: Promise.resolve(),
    };
    const base = netHooks.fetchImpl ?? globalThis.fetch;
    const tapped = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await base(input, init);
      const clone = res.clone();
      tap.done = (async () => {
        const reader = clone.body?.getReader();
        if (!reader) return;
        const chunks: Uint8Array[] = [];
        let n = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          n += value.length;
          if (n > cap) {
            tap.over = true;
            await reader.cancel();
            return;
          }
          chunks.push(value);
        }
        const all = new Uint8Array(n);
        let at = 0;
        for (const c of chunks) {
          all.set(c, at);
          at += c.length;
        }
        tap.bytes = all;
      })().catch(() => undefined);
      return res;
    }) as typeof fetch;
    const dry = opts.bool("dryRun", false);
    const ex = await executeRequest("File download test", built, opts, {
      fetchImpl: dry ? undefined : tapped,
      bodyView: false,
      before: ["This tool reads and measures the file; it does not save it. Save with the cURL command below (add -OJ)."],
    });
    if (ex.dryRun || !ex.result) return out(ex.text, "download-report.txt", "text/plain", { dryRun: true });
    await tap.done;
    const r = ex.result;
    if (isFailure(r)) return out(ex.text, "download-report.txt", "text/plain", metaOf(ex));
    const lines = [ex.text, "File details:"];
    const ct = headerValue(r.headers, "content-type");
    const cl = headerValue(r.headers, "content-length");
    const cd = headerValue(r.headers, "content-disposition");
    lines.push(
      `  Content-Type: ${ct ?? "(not readable)"}`,
      `  Content-Length header: ${cl ?? "(absent: chunked or not exposed)"}`,
      `  Bytes received: ${tap.over ? `more than ${cap}` : r.bodyBytes}`,
    );
    lines.push(`  Content-Disposition: ${cd ?? "(none)"}`, `  File name from header: ${dispositionName(cd) ?? "(none)"}`);
    if (cl && !tap.over && Number(cl) !== r.bodyBytes && !headerValue(r.headers, "content-encoding"))
      lines.push("  WARNING: Content-Length differs from the bytes received.");
    let hash = "";
    if (tap.over) lines.push(`  SHA-256: not computed (file is larger than the ${formatBytes(cap)} cap)`);
    else {
      hash = await sha256Hex(tap.bytes);
      lines.push(
        `  SHA-256: ${hash}`,
        `  Detected type: ${magicOf(tap.bytes)}`,
        `  First bytes (hex): ${[...tap.bytes.slice(0, 32)].map((x) => x.toString(16).padStart(2, "0")).join(" ") || "(empty)"}`,
      );
      if (expected) lines.push(`  Expected SHA-256: ${hash === expected ? "MATCH" : "MISMATCH"}`);
    }
    return out(lines.join("\n") + "\n", "download-report.txt", "text/plain", { ...metaOf(ex), sha256: hash, truncated: tap.over });
  }),
});

export const NET_TOOLS: ApiToolMap = {
  "rest-api-client": REST_CLIENT,
  "api-request-tester": API_TESTER,
  "get-request-tester": GET,
  "post-request-tester": POST,
  "put-request-tester": PUT,
  "patch-request-tester": PATCH,
  "delete-request-tester": DELETE,
  "head-request-tester": HEAD,
  "options-request-tester": OPTIONS,
  "api-response-time-tester": TIME_TESTER,
  "batch-api-request-tester": BATCH,
  "api-request-chain-builder": CHAIN,
  "api-request-replay-tool": REPLAY,
  "api-file-upload-tester": UPLOAD,
  "api-file-download-tester": DOWNLOAD,
  "multipart-form-data-tester": MULTIPART,
  "form-url-encoded-request-tester": FORM_URLENCODED,
};

export { emptyRequest, MAX_PART_BYTES, D };
