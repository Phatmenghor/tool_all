/* API Tools, performance group: load-test script generators (k6, JMeter .jmx, Locust, Artillery) and the performance test case matrix.
 * All user values are escaped for the target language / XML; secrets are read from environment variables, never written into scripts. */
import { stringify } from "yaml";
import { Opts } from "../../shared/opts";
import { defineTool, fail, fromText, out, type ApiOption, type ApiTool, type ApiToolMap } from "../core/spec";
import { ar, box, lines, nu, pretty, round, se, table, tx } from "../core/an-kit";
import { parseHttpUrl } from "../core/request";

const WARN = "Only run load tests against systems you own or are explicitly authorised to test.";
const ENV_RE = /^[A-Z_][A-Z0-9_]{0,60}$/;
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
const PROFILES = ["smoke", "load", "stress", "spike", "soak"] as const;
type Profile = (typeof PROFILES)[number];

interface Ep {
  method: string;
  url: URL;
  body: string | null;
  label: string;
}
function parseEndpoints(text: string): Ep[] {
  const eps: Ep[] = [];
  for (const l of lines(text)) {
    const m = /^([A-Za-z]+)\s+(\S+)(?:\s+([\s\S]+))?$/.exec(l);
    if (!m || !METHODS.includes(m[1].toUpperCase()))
      fail(
        "INVALID_INPUT",
        ["Line `{l}` must be `METHOD URL [body]` with a method from {m}.", "បន្ទាត់ `{l}` ត្រូវតែជា `METHOD URL [body]` ជាមួយវិធីសាស្ត្រពី {m}។"],
        { l: l.slice(0, 50), m: METHODS.join(", ") },
      );
    const url = parseHttpUrl(m![2]);
    const body = m![3] ? m![3].trim() : null;
    if (body && body.length > 20000) fail("TOO_LARGE", ["A request body is limited to 20000 characters.", "body សំណើកំណត់ 20000 តួអក្សរ។"]);
    eps.push({ method: m![1].toUpperCase(), url, body, label: `${m![1].toUpperCase()} ${url.pathname}` });
    if (eps.length > 50) fail("TOO_MANY", ["At most 50 endpoints.", "អតិបរមា 50 endpoint។"]);
  }
  if (!eps.length) fail("MISSING_INPUT", ["Add at least one `METHOD URL` line.", "សូមបន្ថែមបន្ទាត់ `METHOD URL` យ៉ាងតិចមួយ។"]);
  return eps;
}
function parseHeaders(raw: string): [string, string][] {
  return lines(raw).map((l) => {
    const i = l.indexOf(":");
    if (i < 1 || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(l.slice(0, i).trim()))
      fail("INVALID_OPTION", ["Header line `{l}` must be Name: value.", "បន្ទាត់ header `{l}` ត្រូវតែជា Name: value។"], { l: l.slice(0, 30) });
    const v = l.slice(i + 1).trim();
    if (/[\u0000-\u001f]/.test(v))
      fail("INVALID_OPTION", ["Header values cannot contain control characters.", "តម្លៃ header មិនអាចមានតួអក្សរបញ្ជាទេ។"]);
    return [l.slice(0, i).trim(), v];
  });
}
const codesOf = (s: string): number[] => {
  const l = s
    .split(/[,\s]+/)
    .filter(Boolean)
    .map(Number);
  if (!l.length || l.some((n) => !Number.isInteger(n) || n < 100 || n > 599))
    fail("INVALID_OPTION", ["Status codes must be integers between 100 and 599.", "status code ត្រូវតែជាចំនួនគត់ចន្លោះ 100 ដល់ 599។"]);
  return l;
};

interface Plan {
  eps: Ep[];
  headers: [string, string][];
  authEnv: string;
  profile: Profile;
  vus: number;
  durationSec: number;
  thinkSec: number;
  p95Ms: number;
  errorRate: number;
  codes: number[];
  name: string;
}
const OPTS: ApiOption[] = [
  se(
    "profile",
    PROFILES,
    "load",
    "Load shape: smoke (1 user), load (ramp, hold, ramp down), stress (steps up to 2x), spike (sudden peak) or soak (long hold).",
    "រូបរាង load៖ smoke (1 អ្នកប្រើ) load (ឡើង រក្សា ចុះ) stress (ជំហានដល់ 2x) spike (កំពូលភ្លាមៗ) ឬ soak (រក្សាយូរ)។",
  ),
  nu("vus", 20, 1, 1000, "Peak virtual users (1 to 1000).", "អ្នកប្រើនិម្មិតកំពូល (1 ដល់ 1000)។"),
  nu("durationSec", 300, 10, 86400, "Total test duration in seconds.", "រយៈពេលសាកល្បងសរុបគិតជាវិនាទី។"),
  nu("thinkSec", 1, 0, 60, "Think time between iterations in seconds.", "ពេលគិតរវាងការធ្វើម្តងទៀតគិតជាវិនាទី។"),
  tx("expectStatus", "200", "Accepted status codes, comma separated.", "status code ដែលទទួលយក បំបែកដោយក្បៀស។"),
  nu("p95Ms", 500, 1, 600000, "Objective: p95 latency below this many ms.", "គោលដៅ៖ latency p95 ក្រោមចំនួន ms នេះ។"),
  nu("errorPercent", 1, 0, 100, "Objective: error rate below this percent.", "គោលដៅ៖ អត្រាកំហុសក្រោមភាគរយនេះ។"),
  ar(
    "headers",
    "Accept: application/json",
    "Request headers, one `Name: value` per line. Never put real secrets here: use authEnv.",
    "header សំណើ មួយ `Name: value` ក្នុងមួយបន្ទាត់។ កុំដាក់សម្ងាត់ពិតទេ ប្រើ authEnv។",
  ),
  tx(
    "authEnv",
    "",
    "Name of an environment variable holding a bearer token (empty = none). The script reads it at run time.",
    "ឈ្មោះអថេរបរិស្ថានដែលមាន bearer token (ទទេ = គ្មាន)។ script អានវានៅពេលដំណើរការ។",
  ),
  tx("name", "api-load-test", "Test name.", "ឈ្មោះការសាកល្បង។"),
];
const planOf = (text: string, o: Opts): Plan => {
  const authEnv = (o.str("authEnv", "", false, null, 80) ?? "").trim();
  if (authEnv && !ENV_RE.test(authEnv))
    fail("INVALID_OPTION", [
      "authEnv must look like API_TOKEN (capital letters, digits, _).",
      "authEnv ត្រូវមើលទៅដូច API_TOKEN (អក្សរធំ លេខ _)។",
    ]);
  return {
    eps: parseEndpoints(text),
    headers: parseHeaders(o.str("headers", "", false, null, 20000) ?? ""),
    authEnv,
    profile: o.choice("profile", PROFILES, "load"),
    vus: o.int("vus", 20, 1, 1000),
    durationSec: o.int("durationSec", 300, 10, 86400),
    thinkSec: o.num("thinkSec", 1, 0, 60),
    p95Ms: o.int("p95Ms", 500, 1),
    errorRate: o.num("errorPercent", 1, 0, 100) / 100,
    codes: codesOf(o.str("expectStatus", "200") ?? "200"),
    name:
      (o.str("name", "api-load-test", false, null, 100) ?? "api-load-test").replace(/[\r\n\u0000-\u001f]/g, " ").trim() || "api-load-test",
  };
};

/** Stage list (seconds + target users) for a load shape. */
export function stagesFor(profile: Profile, vus: number, d: number): { sec: number; target: number }[] {
  const s = (f: number): number => Math.max(1, Math.round(d * f));
  const v = (f: number): number => Math.max(1, Math.round(vus * f));
  switch (profile) {
    case "smoke":
      return [{ sec: Math.min(d, 60), target: 1 }];
    case "stress":
      return [0.5, 1, 1.5, 2].map((f) => ({ sec: s(0.25), target: v(f) }));
    case "spike":
      return [
        { sec: s(0.3), target: v(0.1) },
        { sec: s(0.05), target: vus },
        { sec: s(0.2), target: vus },
        { sec: s(0.05), target: v(0.1) },
        { sec: s(0.4), target: v(0.1) },
      ];
    case "soak":
      return [
        { sec: s(0.05), target: vus },
        { sec: s(0.9), target: vus },
        { sec: s(0.05), target: 0 },
      ];
    default:
      return [
        { sec: s(0.2), target: vus },
        { sec: s(0.6), target: vus },
        { sec: s(0.2), target: 0 },
      ];
  }
}
const dur = (sec: number): string => (sec % 3600 === 0 ? `${sec / 3600}h` : sec % 60 === 0 ? `${sec / 60}m` : `${sec}s`);
const J = (s: string): string => JSON.stringify(s);
const xml = (s: string): string =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "");

// ------------------------------------------------------------------------------------------------- generators

export function genK6(p: Plan, o: { executor: "stages" | "constant-arrival-rate"; rate: number }): string {
  const options: Record<string, unknown> = {
    thresholds: { http_req_failed: [`rate<${p.errorRate}`], http_req_duration: [`p(95)<${p.p95Ms}`] },
  };
  if (o.executor === "constant-arrival-rate")
    options.scenarios = {
      api: {
        executor: "constant-arrival-rate",
        rate: o.rate,
        timeUnit: "1s",
        duration: dur(p.durationSec),
        preAllocatedVUs: Math.min(p.vus, 1000),
        maxVUs: Math.min(p.vus * 2, 2000),
      },
    };
  else options.stages = stagesFor(p.profile, p.vus, p.durationSec).map((s) => ({ duration: dur(s.sec), target: s.target }));
  const hdr = Object.fromEntries(p.headers);
  const hdrCode = `{ ${[...p.headers.map(([k, v]) => `${J(k)}: ${J(v)}`), ...(p.authEnv ? [`"Authorization": \`Bearer \${__ENV.${p.authEnv}}\``] : [])].join(", ")} }`;
  void hdr;
  const body = p.eps
    .map((e, i) => {
      const hasBody = e.body !== null && !["GET", "HEAD"].includes(e.method);
      const ct =
        hasBody && !p.headers.some(([k]) => k.toLowerCase() === "content-type") && /^[[{]/.test(e.body!)
          ? `, "Content-Type": "application/json"`
          : "";
      const params = `{ headers: Object.assign({}, HEADERS${ct ? `, { ${ct.slice(2)} }` : ""}), tags: { name: ${J(e.label)} } }`;
      const call = `http.request(${J(e.method)}, ${J(e.url.toString())}, ${hasBody ? J(e.body!) : "null"}, ${params})`;
      return `  const res${i} = ${call};\n  check(res${i}, { ${J(`${e.label} status is ${p.codes.join("/")}`)}: (r) => ${p.codes.length === 1 ? `r.status === ${p.codes[0]}` : `[${p.codes.join(", ")}].includes(r.status)`} });`;
    })
    .join("\n");
  return `// ${WARN}
// Run: k6 run${p.authEnv ? ` -e ${p.authEnv}=<TOKEN>` : ""} script.js
import http from "k6/http";
import { check, sleep } from "k6";

export const options = ${pretty(options)};

const HEADERS = ${hdrCode};

export default function () {
${body}
  sleep(${p.thinkSec});
}
`;
}

export function genLocust(p: Plan, o: { spawnRate: number; className: string }): string {
  const origins = new Set(p.eps.map((e) => e.url.origin));
  if (origins.size > 1)
    fail(
      "INVALID_INPUT",
      [
        "Locust needs one host: all endpoints must share the same origin (found {n}).",
        "Locust ត្រូវការ host មួយ៖ endpoint ទាំងអស់ត្រូវមាន origin ដូចគ្នា (រកឃើញ {n})។",
      ],
      { n: origins.size },
    );
  const host = [...origins][0];
  const hdr = p.headers.map(([k, v]) => `            ${J(k)}: ${J(v)},`).join("\n");
  const tasks = p.eps
    .map((e, i) => {
      const hasBody = e.body !== null && !["GET", "HEAD"].includes(e.method);
      const path = e.url.pathname + e.url.search;
      return `    @task
    def ep${i + 1}_${e.method.toLowerCase()}(self):
        with self.client.request(${J(e.method)}, ${J(path)}, ${hasBody ? `data=${J(e.body!)}, ` : ""}headers=${hasBody && /^[[{]/.test(e.body!) && !p.headers.some(([k]) => k.toLowerCase() === "content-type") ? `{**self.headers, "Content-Type": "application/json"}` : "self.headers"}, name=${J(e.label)}, catch_response=True) as resp:
            if resp.status_code not in (${p.codes.join(", ")}${p.codes.length === 1 ? "," : ""}):
                resp.failure(f"unexpected status {resp.status_code}")
`;
    })
    .join("\n");
  return `# ${WARN}
# Run: locust -f locustfile.py --headless -u ${p.vus} -r ${o.spawnRate} -t ${p.durationSec}s
# Objectives to check in the report: p95 < ${p.p95Ms} ms, failures < ${round(p.errorRate * 100, 2)}%.
import os

from locust import HttpUser, between, task


class ${o.className}(HttpUser):
    host = ${J(host)}
    wait_time = between(${p.thinkSec}, ${p.thinkSec + 1})

    def on_start(self):
        self.headers = {
${hdr}${p.authEnv ? `\n            "Authorization": "Bearer " + os.environ[${J(p.authEnv)}],` : ""}
        }

${tasks}`;
}

export function genJMeter(p: Plan): string {
  const hdrs = [...p.headers, ...(p.authEnv ? [["Authorization", `Bearer \${__P(${p.authEnv},)}`] as [string, string]] : [])];
  const headerMgr = hdrs.length
    ? `        <HeaderManager guiclass="HeaderPanel" testclass="HeaderManager" testname="HTTP Header Manager" enabled="true">
          <collectionProp name="HeaderManager.headers">
${hdrs.map(([k, v]) => `            <elementProp name="" elementType="Header">\n              <stringProp name="Header.name">${xml(k)}</stringProp>\n              <stringProp name="Header.value">${xml(v)}</stringProp>\n            </elementProp>`).join("\n")}
          </collectionProp>
        </HeaderManager>
        <hashTree/>
`
    : "";
  const samplers = p.eps
    .map((e) => {
      const hasBody = e.body !== null && !["GET", "HEAD"].includes(e.method);
      const port = e.url.port || (e.url.protocol === "https:" ? "443" : "80");
      return `        <HTTPSamplerProxy guiclass="HttpTestSampleGui" testclass="HTTPSamplerProxy" testname="${xml(e.label)}" enabled="true">
          <boolProp name="HTTPSampler.postBodyRaw">${hasBody}</boolProp>
          <elementProp name="HTTPsampler.Arguments" elementType="Arguments" guiclass="HTTPArgumentsPanel" testclass="Arguments" enabled="true">
            <collectionProp name="Arguments.arguments">${hasBody ? `\n              <elementProp name="" elementType="HTTPArgument">\n                <boolProp name="HTTPArgument.always_encode">false</boolProp>\n                <stringProp name="Argument.value">${xml(e.body!)}</stringProp>\n                <stringProp name="Argument.metadata">=</stringProp>\n              </elementProp>\n            ` : ""}</collectionProp>
          </elementProp>
          <stringProp name="HTTPSampler.domain">${xml(e.url.hostname)}</stringProp>
          <stringProp name="HTTPSampler.port">${xml(port)}</stringProp>
          <stringProp name="HTTPSampler.protocol">${xml(e.url.protocol.replace(":", ""))}</stringProp>
          <stringProp name="HTTPSampler.path">${xml(e.url.pathname + e.url.search)}</stringProp>
          <stringProp name="HTTPSampler.method">${xml(e.method)}</stringProp>
          <boolProp name="HTTPSampler.follow_redirects">true</boolProp>
          <boolProp name="HTTPSampler.auto_redirects">false</boolProp>
          <boolProp name="HTTPSampler.use_keepalive">true</boolProp>
          <boolProp name="HTTPSampler.DO_MULTIPART_POST">false</boolProp>
        </HTTPSamplerProxy>
        <hashTree>
          <ResponseAssertion guiclass="AssertionGui" testclass="ResponseAssertion" testname="Status is ${xml(p.codes.join("/"))}" enabled="true">
            <collectionProp name="Asserion.test_strings">
${p.codes.map((c, i) => `              <stringProp name="${1000 + i}">${c}</stringProp>`).join("\n")}
            </collectionProp>
            <stringProp name="Assertion.custom_message"></stringProp>
            <stringProp name="Assertion.test_field">Assertion.response_code</stringProp>
            <boolProp name="Assertion.assume_success">false</boolProp>
            <intProp name="Assertion.test_type">${p.codes.length > 1 ? 40 : 8}</intProp>
          </ResponseAssertion>
          <hashTree/>
          <ConstantTimer guiclass="ConstantTimerGui" testclass="ConstantTimer" testname="Think time" enabled="true">
            <stringProp name="ConstantTimer.delay">${Math.round(p.thinkSec * 1000)}</stringProp>
          </ConstantTimer>
          <hashTree/>
        </hashTree>`;
    })
    .join("\n");
  const ramp = p.profile === "smoke" ? 1 : Math.round(p.durationSec * (p.profile === "spike" ? 0.05 : 0.2));
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- ${xml(WARN)} Run: jmeter -n -t plan.jmx -l results.jtl${p.authEnv ? ` -J${p.authEnv}=<TOKEN>` : ""} -->
<jmeterTestPlan version="1.2" properties="5.0" jmeter="5.6.3">
  <hashTree>
    <TestPlan guiclass="TestPlanGui" testclass="TestPlan" testname="${xml(p.name)}" enabled="true">
      <boolProp name="TestPlan.functional_mode">false</boolProp>
      <boolProp name="TestPlan.serialize_threadgroups">false</boolProp>
      <elementProp name="TestPlan.user_defined_variables" elementType="Arguments" guiclass="ArgumentsPanel" testclass="Arguments" testname="User Defined Variables" enabled="true">
        <collectionProp name="Arguments.arguments"/>
      </elementProp>
    </TestPlan>
    <hashTree>
      <ThreadGroup guiclass="ThreadGroupGui" testclass="ThreadGroup" testname="Users (${xml(p.profile)})" enabled="true">
        <stringProp name="ThreadGroup.on_sample_error">continue</stringProp>
        <elementProp name="ThreadGroup.main_controller" elementType="LoopController" guiclass="LoopControlPanel" testclass="LoopController" testname="Loop Controller" enabled="true">
          <boolProp name="LoopController.continue_forever">false</boolProp>
          <intProp name="LoopController.loops">-1</intProp>
        </elementProp>
        <stringProp name="ThreadGroup.num_threads">${p.vus}</stringProp>
        <stringProp name="ThreadGroup.ramp_time">${ramp}</stringProp>
        <boolProp name="ThreadGroup.scheduler">true</boolProp>
        <stringProp name="ThreadGroup.duration">${p.durationSec}</stringProp>
        <stringProp name="ThreadGroup.delay"></stringProp>
        <boolProp name="ThreadGroup.same_user_on_next_iteration">true</boolProp>
      </ThreadGroup>
      <hashTree>
${headerMgr}${samplers}
      </hashTree>
    </hashTree>
  </hashTree>
</jmeterTestPlan>
`;
}

export function genArtillery(p: Plan): string {
  const origins = new Set(p.eps.map((e) => e.url.origin));
  if (origins.size > 1)
    fail(
      "INVALID_INPUT",
      [
        "Artillery needs one target: all endpoints must share the same origin (found {n}).",
        "Artillery ត្រូវការ target មួយ៖ endpoint ទាំងអស់ត្រូវមាន origin ដូចគ្នា (រកឃើញ {n})។",
      ],
      { n: origins.size },
    );
  const stages = stagesFor(p.profile, p.vus, p.durationSec);
  const headers = Object.fromEntries(p.headers);
  if (p.authEnv)
    Object.defineProperty(headers, "Authorization", {
      value: `Bearer {{ $processEnvironment.${p.authEnv} }}`,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  return (
    `# ${WARN}\n# Run: artillery run test.yml\n` +
    stringify(
      {
        config: {
          target: [...origins][0],
          phases: stages.map((s, i) => ({
            name: `stage ${i + 1}`,
            duration: s.sec,
            arrivalRate: Math.max(1, s.target),
            ...(i > 0 ? { rampTo: Math.max(1, s.target) } : {}),
          })),
          defaults: { headers },
          plugins: { expect: {} },
          ensure: { thresholds: [{ "http.response_time.p95": p.p95Ms }, { "http.codes.500": 0 }] },
        },
        scenarios: [
          {
            name: p.name,
            flow: [
              ...p.eps.map((e) => ({
                [e.method.toLowerCase()]: {
                  url: e.url.pathname + e.url.search,
                  ...(e.body !== null && !["GET", "HEAD"].includes(e.method) ? { body: e.body } : {}),
                  ...(p.codes.length === 1 ? { expect: [{ statusCode: p.codes[0] }] } : {}),
                },
              })),
              ...(p.thinkSec ? [{ think: p.thinkSec }] : []),
            ],
          },
        ],
      },
      { lineWidth: 0 },
    )
  );
}

const SAMPLE_EPS = 'GET https://api.example.com/v1/users?limit=20\nPOST https://api.example.com/v1/orders {"sku":"A-1","qty":2}';
const SAMPLE_EPS2 = "GET https://shop.example.org:8443/api/products\nGET https://shop.example.org:8443/api/products/42";

const TOOL_LANGS = ["k6", "locust", "jmeter", "artillery"] as const;
function genericRun(tool: (typeof TOOL_LANGS)[number], text: string, o: Opts): ReturnType<typeof out> {
  const p = planOf(text, o);
  const code =
    tool === "k6"
      ? genK6(p, {
          executor: o.choice("executor", ["stages", "constant-arrival-rate"] as const, "stages"),
          rate: o.int("rate", 50, 1, 100000),
        })
      : tool === "locust"
        ? genLocust(p, { spawnRate: o.int("spawnRate", Math.max(1, Math.round(p.vus / 10)), 1, 1000), className: "ApiUser" })
        : tool === "jmeter"
          ? genJMeter(p)
          : genArtillery(p);
  const file = { k6: "script.js", locust: "locustfile.py", jmeter: "plan.jmx", artillery: "test.yml" }[tool];
  return out(code, file, tool === "jmeter" ? "application/xml" : "text/plain", { tool, endpoints: p.eps.length, vus: p.vus });
}

const SHARED_RELATED = [
  "api-load-test-script-generator",
  "k6-test-script-generator",
  "jmeter-test-plan-generator",
  "locust-test-script-generator",
  "api-performance-test-case-generator",
];
const LIMIT_LOAD: [string, string] = [
  "Scripts are generated, not executed: nothing is sent from this page. Load tests from one machine are limited by that machine; use distributed runners for large loads. Endpoints must be http(s) URLs; secrets are read from an environment variable at run time.",
  "script ត្រូវបានបង្កើត មិនត្រូវបានដំណើរការទេ គ្មានអ្វីត្រូវបានផ្ញើពីទំព័រនេះទេ។ load test ពីម៉ាស៊ីនមួយត្រូវបានកំណត់ដោយម៉ាស៊ីននោះ ប្រើ runner ចែកចាយសម្រាប់បន្ទុកធំ។ endpoint ត្រូវតែជា URL http(s) ហើយសម្ងាត់ត្រូវបានអានពីអថេរបរិស្ថានពេលដំណើរការ។",
];
const EP_BOX = box("Endpoints, one `METHOD URL [body]` per line.", "endpoint មួយ `METHOD URL [body]` ក្នុងមួយបន្ទាត់។");

const loadTool = (
  o: Pick<ApiTool, "nameKh" | "desc" | "use" | "options" | "samples"> & {
    tool: (typeof TOOL_LANGS)[number];
    ui: "javascript" | "code" | "xml" | "yaml";
  },
): ApiTool =>
  defineTool({
    nameKh: o.nameKh,
    desc: o.desc,
    use: o.use,
    kind: "generator",
    options: o.options,
    samples: o.samples,
    limits: LIMIT_LOAD,
    related: SHARED_RELATED.filter((s) => s !== "x"),
    ui: { inputLanguage: "text", outputLanguage: o.ui === "xml" ? "xml" : o.ui === "yaml" ? "yaml" : "code" },
    run: fromText((text, opts) => genericRun(o.tool, text, opts)),
  });

export const PERF_LOAD_TOOLS: ApiToolMap = {
  "api-load-test-script-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត script load test API",
    desc: [
      "Generates a load-test script for k6, Locust, JMeter (.jmx) or Artillery from a list of endpoints, with a chosen load shape (smoke, load, stress, spike, soak), status checks, think time and p95 / error-rate objectives.",
      "បង្កើត script load-test សម្រាប់ k6 Locust JMeter (.jmx) ឬ Artillery ពីបញ្ជី endpoint ជាមួយរូបរាង load ដែលបានជ្រើស (smoke load stress spike soak) ការពិនិត្យ status ពេលគិត និងគោលដៅ p95 / អត្រាកំហុស។",
    ],
    use: [
      "Start a load test quickly in the tool your team uses, from the same endpoint list and objectives.",
      "ចាប់ផ្ដើម load test បានលឿនក្នុងឧបករណ៍ដែលក្រុមរបស់អ្នកប្រើ ពីបញ្ជី endpoint និងគោលដៅដូចគ្នា។",
    ],
    kind: "generator",
    options: [
      EP_BOX,
      se("tool", TOOL_LANGS, "k6", "Which load-testing tool to generate for.", "ឧបករណ៍ load-testing ណាដែលត្រូវបង្កើតសម្រាប់។"),
      ...OPTS,
    ],
    samples: [
      { input: SAMPLE_EPS, options: {} },
      { input: SAMPLE_EPS2, options: { tool: "artillery", profile: "stress", vus: 50, authEnv: "API_TOKEN", expectStatus: "200,304" } },
    ],
    limits: LIMIT_LOAD,
    related: [
      "k6-test-script-generator",
      "jmeter-test-plan-generator",
      "locust-test-script-generator",
      "api-performance-test-case-generator",
    ],
    ui: { inputLanguage: "text", outputLanguage: "code" },
    run: fromText((text, o) => genericRun(o.choice("tool", TOOL_LANGS, "k6"), text, o)),
  }),

  "k6-test-script-generator": loadTool({
    tool: "k6",
    ui: "javascript",
    nameKh: "កម្មវិធីបង្កើត script សាកល្បង k6",
    desc: [
      "Generates a ready-to-run k6 script (JavaScript) with stages or a constant-arrival-rate scenario, checks for the expected status codes and thresholds for p95 latency and error rate.",
      "បង្កើត script k6 (JavaScript) ដែលរួចរាល់ដំណើរការ ជាមួយ stages ឬ scenario constant-arrival-rate ការពិនិត្យ status code ដែលរំពឹង និង threshold សម្រាប់ latency p95 និងអត្រាកំហុស។",
    ],
    use: [
      "Get a k6 script with thresholds that fail the run (and CI) when the API misses its objectives.",
      "ទទួលបាន script k6 ជាមួយ threshold ដែលធ្វើឲ្យការដំណើរការ (និង CI) បរាជ័យពេល API មិនសម្រេចគោលដៅ។",
    ],
    options: [
      EP_BOX,
      se(
        "executor",
        ["stages", "constant-arrival-rate"],
        "stages",
        "stages: ramp virtual users. constant-arrival-rate: a fixed number of iterations per second.",
        "stages៖ ឡើងអ្នកប្រើនិម្មិត។ constant-arrival-rate៖ ចំនួនការធ្វើម្តងទៀតថេរក្នុងមួយវិនាទី។",
      ),
      nu("rate", 50, 1, 100000, "Iterations per second for constant-arrival-rate.", "ការធ្វើម្តងទៀតក្នុងមួយវិនាទីសម្រាប់ constant-arrival-rate។"),
      ...OPTS,
    ],
    samples: [
      { input: SAMPLE_EPS, options: {} },
      {
        input: SAMPLE_EPS2,
        options: { executor: "constant-arrival-rate", rate: 200, durationSec: 120, p95Ms: 250, authEnv: "SHOP_TOKEN" },
      },
    ],
  }),

  "jmeter-test-plan-generator": loadTool({
    tool: "jmeter",
    ui: "xml",
    nameKh: "កម្មវិធីបង្កើត test plan JMeter",
    desc: [
      "Generates an Apache JMeter .jmx test plan (valid XML, all values escaped): a thread group with ramp-up and duration, an HTTP header manager, one HTTP sampler per endpoint with a response-code assertion and a constant timer.",
      "បង្កើត test plan .jmx របស់ Apache JMeter (XML ត្រឹមត្រូវ តម្លៃទាំងអស់ត្រូវបាន escape)៖ thread group ជាមួយ ramp-up និងរយៈពេល HTTP header manager sampler HTTP មួយក្នុងមួយ endpoint ជាមួយ assertion response-code និង constant timer។",
    ],
    use: [
      "Open or run the plan in JMeter (GUI to review, CLI mode for the real run) without clicking it together.",
      "បើក ឬដំណើរការផែនការក្នុង JMeter (GUI សម្រាប់ពិនិត្យ CLI សម្រាប់ដំណើរការពិត) ដោយមិនចុចបង្កើតដោយដៃ។",
    ],
    options: [EP_BOX, ...OPTS],
    samples: [
      { input: SAMPLE_EPS, options: {} },
      {
        input: SAMPLE_EPS2,
        options: { profile: "spike", vus: 100, expectStatus: "200,201", authEnv: "API_TOKEN", name: "Shop <spike> & soak" },
      },
    ],
  }),

  "locust-test-script-generator": loadTool({
    tool: "locust",
    ui: "code",
    nameKh: "កម្មវិធីបង្កើត script សាកល្បង Locust",
    desc: [
      "Generates a Locust locustfile.py (Python) with an HttpUser, one task per endpoint, status validation through catch_response, think time between tasks and the headless command to run it.",
      "បង្កើត locustfile.py របស់ Locust (Python) ជាមួយ HttpUser task មួយក្នុងមួយ endpoint ការផ្ទៀងផ្ទាត់ status តាម catch_response ពេលគិតរវាង task និងពាក្យបញ្ជា headless ដើម្បីដំណើរការ។",
    ],
    use: [
      "Get a Python load test you can extend with your own logic (login flows, data, custom checks).",
      "ទទួលបាន load test Python ដែលអ្នកអាចពង្រីកជាមួយតក្កវិជ្ជារបស់អ្នក (login data ការត្រួតពិនិត្យផ្ទាល់ខ្លួន)។",
    ],
    options: [EP_BOX, nu("spawnRate", 2, 1, 1000, "Users started per second.", "អ្នកប្រើដែលចាប់ផ្ដើមក្នុងមួយវិនាទី។"), ...OPTS],
    samples: [
      { input: SAMPLE_EPS, options: {} },
      { input: SAMPLE_EPS2, options: { vus: 200, spawnRate: 10, thinkSec: 0, authEnv: "SHOP_TOKEN", expectStatus: "200,404" } },
    ],
  }),

  "api-performance-test-case-generator": defineTool({
    nameKh: "កម្មវិធីបង្កើត test case ដំណើរការ API",
    desc: [
      "Builds a performance test case matrix from your endpoints and targets: baseline, smoke, load at the expected RPS, stress to 2x-3x, spike, soak and scalability cases, each with load, duration and pass criteria derived from your numbers. Markdown, CSV or JSON.",
      "បង្កើតម៉ាទ្រីស test case ដំណើរការពី endpoint និងគោលដៅរបស់អ្នក៖ baseline smoke load នៅ RPS ដែលរំពឹង stress ដល់ 2x-3x spike soak និង scalability ជាមួយ load រយៈពេល និងលក្ខខណ្ឌជាប់ដែលបានមកពីតួលេខរបស់អ្នក។ Markdown CSV ឬ JSON។",
    ],
    use: [
      "Plan which performance tests to run and what 'pass' means before writing any script.",
      "ធ្វើផែនការថាតើត្រូវដំណើរការតេស្តដំណើរការអ្វី និង 'ជាប់' មានន័យអ្វី មុនសរសេរ script។",
    ],
    kind: "generator",
    options: [
      EP_BOX,
      nu(
        "expectedRps",
        100,
        1,
        10_000_000,
        "Expected peak requests per second for the whole API.",
        "សំណើកំពូលដែលរំពឹងក្នុងមួយវិនាទីសម្រាប់ API ទាំងមូល។",
      ),
      nu("p95Ms", 500, 1, 600000, "p95 latency objective (ms).", "គោលដៅ latency p95 (ms)។"),
      nu("errorPercent", 1, 0, 100, "Error-rate objective (percent).", "គោលដៅអត្រាកំហុស (ភាគរយ)។"),
      nu("soakHours", 4, 1, 72, "Duration of the soak case in hours.", "រយៈពេលនៃ case soak គិតជាម៉ោង។"),
      se("format", ["markdown", "csv", "json"], "markdown", "Output format.", "ទម្រង់លទ្ធផល។"),
    ],
    samples: [
      { input: SAMPLE_EPS, options: {} },
      { input: SAMPLE_EPS2, options: { expectedRps: 800, p95Ms: 250, errorPercent: 0.1, soakHours: 8, format: "csv" } },
    ],
    limits: [
      "A planning aid: the numbers follow common practice (stress 2-3x, spike 5x, soak hours) and must be adapted to your capacity targets and environment.",
      "ជំនួយផែនការ៖ តួលេខតាមការអនុវត្តទូទៅ (stress 2-3x spike 5x soak ម៉ោង) ហើយត្រូវសម្របតាមគោលដៅសមត្ថភាព និងបរិស្ថានរបស់អ្នក។",
    ],
    related: SHARED_RELATED.slice(0, 4),
    ui: { inputLanguage: "text", outputLanguage: "markdown" },
    run: fromText((text, o) => {
      const eps = parseEndpoints(text);
      const rps = o.int("expectedRps", 100, 1);
      const p95 = o.int("p95Ms", 500, 1);
      const err = o.num("errorPercent", 1, 0, 100);
      const soak = o.int("soakHours", 4, 1, 72);
      const crit = (extra = ""): string => `p95 < ${p95} ms, errors < ${err}%${extra}`;
      const all = eps.map((e) => e.label).join("; ");
      const cases: string[][] = [
        ["PT-01", "Baseline", "All endpoints", "1 user, 20 iterations", "1 min", "Record p50/p95/p99 as the reference; " + crit()],
      ];
      eps.forEach((e, i) =>
        cases.push([`PT-S${i + 1}`, "Smoke", e.label, "1 user", "1 min", `all responses are expected statuses; ${crit()}`]),
      );
      cases.push(
        ["PT-02", "Load", all, `${rps} req/s (ramp 10 min, hold 30 min)`, "40 min", crit(", throughput >= " + rps + " req/s")],
        [
          "PT-03",
          "Stress",
          all,
          `${rps} -> ${rps * 3} req/s in steps of ${rps} every 5 min`,
          "15 min",
          `find the breaking point; errors stay < ${Math.max(err, 5)}% up to ${rps * 2} req/s; service recovers within 5 min after load drops`,
        ],
        [
          "PT-04",
          "Spike",
          all,
          `${Math.round(rps * 0.1)} -> ${rps * 5} req/s within 30 s, hold 5 min`,
          "15 min",
          `no crash; errors < ${Math.max(err, 5)}% during the spike; ${crit()} again within 5 min`,
        ],
        [
          "PT-05",
          "Soak",
          all,
          `${Math.round(rps * 0.7)} req/s constant`,
          `${soak} h`,
          `no memory or connection growth trend; p95 drifts less than 10%; ${crit()}`,
        ],
        [
          "PT-06",
          "Scalability",
          all,
          `${rps} req/s with 1, 2 and 4 instances`,
          "3 x 15 min",
          "throughput grows near-linearly with instances; p95 does not worsen",
        ],
      );
      const head = ["ID", "Type", "Scope", "Load", "Duration", "Pass criteria"];
      const f = o.choice("format", ["markdown", "csv", "json"] as const, "markdown");
      if (f === "json")
        return out(
          pretty(cases.map((c) => Object.fromEntries(head.map((h, i) => [h.toLowerCase(), c[i]])))) + "\n",
          "performance-test-cases.json",
          "application/json",
          { cases: cases.length },
        );
      if (f === "csv") {
        const cell = (s: string): string =>
          /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"` : s;
        return out([head, ...cases].map((r) => r.map(cell).join(",")).join("\n") + "\n", "performance-test-cases.csv", "text/csv", {
          cases: cases.length,
        });
      }
      return out(`# Performance test cases\n\n${WARN}\n\n${table(head, cases)}\n`, "performance-test-cases.md", "text/markdown", {
        cases: cases.length,
      });
    }),
  }),
};
