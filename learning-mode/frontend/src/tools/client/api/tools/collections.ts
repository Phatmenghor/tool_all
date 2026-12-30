/* API Tools: collection and workspace tools (Postman, Insomnia, Bruno, Thunder Client, .http files, HAR, environments, runners).
 * One normalised model (core/postman.ts) with real readers and writers; the runners send from the browser only and never run scripts. */
import { Opts } from "../../shared/opts";
import {
  applyOps,
  ASSERT_HELP,
  checkAssertionSyntax,
  diffCollections,
  mergeCollections,
  OPS_HELP,
  runItems,
  splitCollection,
  validateCollection,
  type Issue,
  type RunEntry,
  type RunOptions,
} from "../core/collection-ops";
import {
  cloneCollection,
  COLLECTION_FORMATS,
  countOf,
  detectFormat,
  ENV_FORMATS,
  FORMAT_EXT,
  FORMAT_LABEL,
  fileBase,
  fnv,
  newCollection,
  newItem,
  parseCollection,
  parseEnvironments,
  parseHttpFile,
  parseJsonLoose,
  parsePostman,
  put,
  redactCollection,
  requestsOf,
  safePath,
  splitUrl,
  walk,
  writeBundle,
  writeCollection,
  writeEnvironments,
  writeBruno,
  writeHttpFile,
  writeInsomnia,
  writeInsomnia5,
  writePostman,
  writeThunder,
  type CAuth,
  type CEnvironment,
  type CItem,
  type CVar,
  type Collection,
  type CollectionFormat,
  type EnvFormat,
} from "../core/postman";
import { modelFromList } from "../core/docmodel";
import { ERR, fail, fromText, out, selectOpt, type ApiOption, type ApiTool, type ApiToolMap, type Pair } from "../core/spec";
import { CORS_NOTE } from "../core/send";
import { isSecretName, maskValue, parseVars, type VarMap } from "../core/vars";

export const COLLECTION_SLUGS = [
  "postman-collection-viewer",
  "postman-collection-editor",
  "postman-collection-validator",
  "postman-collection-generator",
  "postman-collection-formatter",
  "postman-collection-comparison",
  "postman-collection-merger",
  "postman-collection-splitter",
  "postman-environment-generator",
  "postman-environment-viewer",
  "postman-environment-validator",
  "insomnia-collection-viewer",
  "insomnia-collection-converter",
  "bruno-collection-viewer",
  "bruno-collection-converter",
  "thunder-client-collection-converter",
  "http-file-editor",
  "http-file-request-runner",
  "http-file-to-postman-converter",
  "postman-to-http-file-converter",
  "api-collection-importer",
  "api-collection-exporter",
  "api-environment-importer",
  "api-environment-exporter",
  "api-collection-test-runner",
] as const;

// ------------------------------------------------------------------ sample data

export const PM_BASIC = JSON.stringify(
  {
    info: {
      name: "Todo API",
      _postman_id: "1b0e0e6e-1111-4a2a-9a9a-000000000001",
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    item: [
      {
        name: "List todos",
        request: {
          method: "GET",
          header: [{ key: "Accept", value: "application/json" }],
          url: {
            raw: "https://api.todo.example/v1/todos?limit=10",
            protocol: "https",
            host: ["api", "todo", "example"],
            path: ["v1", "todos"],
            query: [{ key: "limit", value: "10" }],
          },
        },
      },
      {
        name: "Create todo",
        request: {
          method: "POST",
          header: [{ key: "Content-Type", value: "application/json" }],
          body: { mode: "raw", raw: '{"title":"Buy milk"}', options: { raw: { language: "json" } } },
          url: { raw: "https://api.todo.example/v1/todos" },
        },
      },
    ],
  },
  null,
  2,
);
export const PM_ADV = JSON.stringify(
  {
    info: {
      name: "Shop API",
      _postman_id: "2c1f1f7f-2222-4b3b-8b8b-000000000002",
      description: "Storefront endpoints",
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    auth: { type: "bearer", bearer: [{ key: "token", value: "{{token}}", type: "string" }] },
    variable: [
      { key: "baseUrl", value: "https://shop.example.com/api" },
      { key: "token", value: "demo-token-123456", type: "secret" },
    ],
    event: [{ listen: "prerequest", script: { type: "text/javascript", exec: ["pm.variables.set('ts', Date.now());"] } }],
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
              description: "@assert status == 200\n@assert header content-type contains json",
            },
          },
          {
            name: "Create product",
            request: {
              method: "POST",
              header: [{ key: "Content-Type", value: "application/json" }],
              body: { mode: "raw", raw: '{"name":"Lamp","price":19.9}', options: { raw: { language: "json" } } },
              url: { raw: "{{baseUrl}}/products" },
            },
            event: [
              { listen: "test", script: { type: "text/javascript", exec: ["pm.test('created', () => pm.response.to.have.status(201));"] } },
            ],
          },
        ],
      },
      {
        name: "Login",
        request: {
          method: "POST",
          auth: { type: "noauth" },
          header: [],
          body: {
            mode: "urlencoded",
            urlencoded: [
              { key: "user", value: "ada" },
              { key: "password", value: "{{password}}" },
            ],
          },
          url: { raw: "{{baseUrl}}/login" },
        },
      },
    ],
  },
  null,
  2,
);
const HTTP_BASIC = `@host = https://api.todo.example/v1
@token = demo-token

### Todos / List todos
# @assert status == 200
GET {{host}}/todos?limit=10
Accept: application/json

### Todos / Create todo
POST {{host}}/todos
Authorization: Bearer {{token}}
Content-Type: application/json

{"title": "Buy milk"}
`;
const HTTP_ADV = `# Orders
@baseUrl = https://orders.example.com/api
@apiKey = {{API_KEY}}

### Login
# @name login
POST {{baseUrl}}/login
Content-Type: application/x-www-form-urlencoded

user=ada&password=secret

### Orders / Upload invoice
POST {{baseUrl}}/orders/1/invoice
X-Api-Key: {{apiKey}}
Content-Type: multipart/form-data; boundary=XB

--XB
Content-Disposition: form-data; name="note"

paid
--XB
Content-Disposition: form-data; name="file"; filename="invoice.pdf"
Content-Type: application/pdf

< ./invoice.pdf
--XB--

### Orders / Cancel
DELETE {{baseUrl}}/orders/1
Authorization: Bearer {{login.response.body.token}}
`;
const pmAdv = (): Collection => parsePostman(JSON.parse(PM_ADV));
const pmBasic = (): Collection => parsePostman(JSON.parse(PM_BASIC));
const SAMPLE_ENV = JSON.stringify(
  {
    id: "e1",
    name: "Staging",
    values: [
      { key: "baseUrl", value: "https://staging.example.com", type: "default", enabled: true },
      { key: "apiToken", value: "tok_live_abcdef123456", type: "secret", enabled: true },
      { key: "retries", value: "3", type: "default", enabled: true },
    ],
    _postman_variable_scope: "environment",
  },
  null,
  2,
);
const INSO = (): string => writeInsomnia(pmAdv());
const INSO5 = (): string => writeInsomnia5(pmBasic());
const BRU = (): string => writeBruno(pmAdv());
const BRU1 = `meta {
  name: Get user
  type: http
  seq: 1
}

get {
  url: https://api.example.com/users/{{id}}
  body: none
  auth: bearer
}

headers {
  Accept: application/json
  ~X-Debug: 1
}

auth:bearer {
  token: {{token}}
}

assert {
  res.status: eq 200
}
`;
const THUNDER = (): string => writeThunder(pmAdv());

// ------------------------------------------------------------------ options

const showSecrets: ApiOption = {
  name: "showSecrets",
  type: "boolean",
  default: false,
  desc: [
    "Show secret values (tokens, passwords, API keys) instead of masking them.",
    "បង្ហាញតម្លៃសម្ងាត់ (token ពាក្យសម្ងាត់ API key) ជំនួសឱ្យការបិទបាំង។",
  ],
};
const srcFormat = (def: string = "auto"): ApiOption =>
  selectOpt("format", ["auto", ...COLLECTION_FORMATS], def, [
    "Format of the input; `auto` detects it.",
    "ទម្រង់នៃទិន្នន័យបញ្ចូល `auto` រកឃើញដោយស្វ័យប្រវត្តិ។",
  ]);
const targetOpt = (def: CollectionFormat): ApiOption => selectOpt("target", COLLECTION_FORMATS, def, ["Format to write.", "ទម្រង់ត្រូវសរសេរ។"]);
const pmVersion: ApiOption = selectOpt("postmanVersion", ["2.1", "2.0"], "2.1", [
  "Postman collection schema version to write.",
  "កំណែ schema បណ្តុំ Postman ដែលត្រូវសរសេរ។",
]);
const maskOut: ApiOption = {
  name: "maskSecrets",
  type: "boolean",
  default: false,
  desc: [
    "Replace literal tokens, passwords and API keys in the output with `<redacted>`.",
    "ជំនួស token ពាក្យសម្ងាត់ និង API key ក្នុងលទ្ធផលដោយ `<redacted>`។",
  ],
};
const stripScripts: ApiOption = {
  name: "stripScripts",
  type: "boolean",
  default: false,
  desc: ["Remove pre-request and test scripts from the output.", "លុបស្គ្រីប pre-request និងតេស្តចេញពីលទ្ធផល។"],
};
const opsOpt: ApiOption = {
  name: "ops",
  type: "textarea",
  default: "",
  desc: [`Edit commands, one per line (# for comments):\n${OPS_HELP}`, `ពាក្យបញ្ជាកែសម្រួល មួយបន្ទាត់មួយ (# សម្រាប់មតិ)៖\n${OPS_HELP}`],
};
const requestsOpt: ApiOption = {
  name: "requests",
  type: "text",
  default: "all",
  desc: ["Which requests to run: `all`, 1-based numbers or names, comma separated.", "សំណើណាត្រូវដំណើរការ៖ `all` លេខចាប់ពី 1 ឬឈ្មោះ ចែកដោយក្បៀស។"],
};
const varsOpt: ApiOption = {
  name: "variables",
  type: "textarea",
  default: "",
  desc: [
    "Variables for `{{name}}`, `name=value` per line or a JSON object (override file / collection variables). Kept in memory only.",
    "អថេរសម្រាប់ `{{name}}` `name=value` មួយបន្ទាត់ ឬ JSON object (ជំនួសអថេរក្នុងឯកសារ/បណ្តុំ)។ រក្សាតែក្នុងអង្គចងចាំ។",
  ],
};
const dryRun: ApiOption = { name: "dryRun", type: "boolean", default: false };
const maxReq: ApiOption = {
  name: "maxRequests",
  type: "number",
  default: 10,
  min: 1,
  max: 25,
  desc: ["Maximum number of requests in this run (hard cap 25).", "ចំនួនសំណើអតិបរមាក្នុងការដំណើរការនេះ (កំណត់ខ្ពស់បំផុត 25)។"],
};
const timeout: ApiOption = { name: "timeoutMs", type: "number", default: 15000, min: 100, max: 30000 };
const follow: ApiOption = { name: "followRedirects", type: "boolean", default: true };
const redactOpt: ApiOption = { name: "redact", type: "boolean", default: true };
const stopFail: ApiOption = {
  name: "stopOnFail",
  type: "boolean",
  default: false,
  desc: ["Stop at the first failed request or assertion.", "បញ្ឈប់នៅសំណើ ឬ assertion ដំបូងដែលបរាជ័យ។"],
};

// ------------------------------------------------------------------ helpers

const slugOf = (c: Collection): string => fileBase(c.name);
const meta = (c: Collection, extra: Record<string, unknown> = {}): Record<string, unknown> => {
  const n = countOf(c);
  return {
    requests: n.requests,
    folders: n.folders,
    variables: c.variables.length,
    ...(c.warnings.length ? { warnings: c.warnings.length } : {}),
    ...extra,
  };
};
const jsonText = (text: string, what: string): unknown => parseJsonLoose(text, what);
const RE_LOCAL_VAR = /^\{\{.*\}\}$/;
function maskUrl(url: string, show: boolean): string {
  if (show) return url;
  return url.replace(/([?&])([^=&#]+)=([^&#]*)/g, (m, sep: string, k: string, v: string) =>
    isSecretName(decodeURIComponent(k.replace(/%(?![0-9a-f]{2})/gi, "%25"))) && v && !RE_LOCAL_VAR.test(v) ? `${sep}${k}=<redacted>` : m,
  );
}
const maskIf = (v: string | undefined, show: boolean): string =>
  v === undefined || v === "" ? "" : show || RE_LOCAL_VAR.test(v) ? v : maskValue(v);
function authText(a: CAuth | undefined, show: boolean): string {
  if (!a) return "";
  if (a.type === "bearer") return `bearer ${maskIf(a.token, show)}`;
  if (a.type === "basic") return `basic ${a.username ?? ""}:${maskIf(a.password, show)}`;
  if (a.type === "apikey") return `api key ${a.key ?? ""} (${a.in ?? "header"}) = ${maskIf(a.value, show)}`;
  return a.type === "other" ? `${a.other ?? "other"} (not converted)` : a.type;
}
function varText(v: CVar, show: boolean): string {
  const secret = v.secret || isSecretName(v.key);
  return `${v.key} = ${secret ? maskIf(v.value, show) : v.value}${v.enabled ? "" : "  (disabled)"}${v.secret ? "  [secret]" : ""}`;
}
export function describeCollection(c: Collection, show: boolean, fmtLabel = ""): string {
  const n = countOf(c);
  const L: string[] = [];
  L.push(`Collection: ${c.name}${fmtLabel ? `   [${fmtLabel}]` : ""}`);
  L.push(
    `${n.requests} request(s), ${n.folders} folder(s), deepest level ${n.maxDepth}, ${c.variables.length} variable(s), ${c.environments.length} environment(s)`,
  );
  if (c.description) L.push("", c.description.split("\n").slice(0, 6).join("\n"));
  if (c.auth) L.push("", `Collection auth: ${authText(c.auth, show)}`);
  if (c.variables.length) L.push("", "Variables:", ...c.variables.map((v) => `  ${varText(v, show)}`));
  if (c.environments.length) L.push("", "Environments:", ...c.environments.map((e) => `  ${e.name} (${e.variables.length} variable(s))`));
  const scripts = [...c.events.map(() => 1), ...requestsOf(c).flatMap((r) => r.item.events)].length;
  L.push("", "Tree:");
  const tree = (items: CItem[], pad: string) => {
    for (const it of items) {
      if (it.kind === "folder") {
        L.push(`${pad}[folder] ${it.name}/${it.auth ? `   auth: ${authText(it.auth, show)}` : ""}`);
        tree(it.children, pad + "  ");
      } else {
        L.push(`${pad}${it.method.padEnd(7)} ${it.name}`);
        L.push(`${pad}        ${maskUrl(it.url, show)}`);
        const bits = [
          `${it.headers.filter((h) => h.enabled).length} header(s)`,
          it.body.mode !== "none" ? `body: ${it.body.mode}` : "",
          it.auth ? `auth: ${authText(it.auth, show)}` : "",
          it.asserts.length ? `${it.asserts.length} assertion(s)` : "",
          it.events.length ? `${it.events.length} script(s) (shown, not executed)` : "",
        ].filter(Boolean);
        L.push(`${pad}        ${bits.join(" | ")}`);
        if (!show)
          for (const h of it.headers)
            if (isSecretName(h.name) && h.value && !RE_LOCAL_VAR.test(h.value)) L.push(`${pad}        ${h.name}: ${maskValue(h.value)}`);
      }
    }
  };
  tree(c.items, "  ");
  if (scripts) {
    L.push("", "Scripts (NOT executed: Learning Mode never runs Postman JavaScript):");
    for (const e of c.events) L.push(`  collection ${e.listen}: ${e.script.split("\n")[0].slice(0, 100)}`);
    walk(c.items, (it, path) => {
      for (const e of it.events) L.push(`  ${[...path, it.name].join(" / ")} ${e.listen}: ${e.script.split("\n")[0].slice(0, 100)}`);
    });
  }
  for (const w of c.warnings) L.push("", `Note: ${w}`);
  return L.join("\n") + "\n";
}
function applyOutputOptions(c: Collection, o: Opts): Collection {
  let r = c;
  if (o.bool("stripScripts", false)) {
    r = cloneCollection(r);
    r.events = [];
    walk(r.items, (it) => {
      it.events = [];
    });
  }
  if (o.bool("maskSecrets", false)) r = redactCollection(r);
  return r;
}
const convMeta = (c: Collection, from: CollectionFormat, to: CollectionFormat): Record<string, unknown> => ({
  from,
  to,
  ...meta(c),
  ...(c.warnings.length ? { note: c.warnings.slice(0, 3).join(" ") } : {}),
});
export function convertText(text: string, from: CollectionFormat | "auto", to: CollectionFormat, o: Opts): ReturnType<typeof out> {
  const { collection, format } = parseCollection(text, from);
  const c = applyOutputOptions(collection, o);
  const body = writeCollection(c, to, { postmanVersion: o.str("postmanVersion", "2.1") === "2.0" ? "2.0" : "2.1" });
  const warn = [...collection.warnings];
  if (to === "http" && requestsOf(c).some((r) => r.item.events.length))
    warn.push("Scripts cannot be written to a .http file and were left out.");
  if (to === "har") warn.push("A HAR export contains the requests only (empty responses).");
  const lost = format !== "postman" && to === "postman" ? [] : [];
  void lost;
  collection.warnings = warn;
  return out(body, FORMAT_EXT[to].name(slugOf(c)), FORMAT_EXT[to].mime, convMeta(collection, format, to));
}
function allowOnly(
  allowed: readonly CollectionFormat[],
  text: string,
  fmt: CollectionFormat | "auto",
  name: string,
): { collection: Collection; format: CollectionFormat } {
  const r = parseCollection(text, fmt);
  if (!allowed.includes(r.format))
    fail(
      "WRONG_FORMAT",
      [
        "This looks like {got} but the {tool} reads {want}. Use the API Collection Importer for any format.",
        "ទិន្នន័យនេះជា {got} តែ {tool} អាន {want}។ ប្រើឧបករណ៍នាំចូលបណ្តុំ API សម្រាប់គ្រប់ទម្រង់។",
      ],
      { got: FORMAT_LABEL[r.format], tool: name, want: allowed.map((a) => FORMAT_LABEL[a]).join(" / ") },
    );
  return r;
}
const fmtOf = (o: Opts): CollectionFormat | "auto" => o.choice("format", ["auto", ...COLLECTION_FORMATS] as const, "auto");

function mk(
  c: Omit<ApiTool, "run" | "options"> & {
    options?: readonly ApiOption[];
    run: (text: string, o: Opts) => ReturnType<typeof out> | Promise<ReturnType<typeof out>>;
  },
): ApiTool {
  const { run, options, ...rest } = c;
  return { options: options ?? [{ name: "input", type: "textarea", required: true }], ...rest, run: fromText(run) };
}
const inputDesc = (en: string, kh: string): ApiOption => ({ name: "input", type: "textarea", required: true, desc: [en, kh] });
const LIMIT_SCRIPTS: Pair = [
  "Scripts (Postman pre-request and test JavaScript, Bruno scripts) are read and shown but NEVER executed. Formats differ: features without an equivalent (OAuth flows, digest auth, Insomnia plugins, saved responses) are dropped and reported as notes. At most 20 000 items and 32 folder levels.",
  "ស្គ្រីប (JavaScript pre-request និង test របស់ Postman, ស្គ្រីប Bruno) ត្រូវបានអាន និងបង្ហាញ តែមិនដំណើរការទេ។ ទម្រង់ខុសគ្នា៖ លក្ខណៈគ្មានសមមូល (OAuth flow, digest auth, plugin Insomnia, ចម្លើយបានរក្សាទុក) ត្រូវបានលុប ហើយរាយការណ៍ជាកំណត់ចំណាំ។ អតិបរមា 20 000 ធាតុ និង 32 កម្រិតថត។",
];
const LIMIT_RUN: Pair = [
  "Requests are sent from your browser with fetch: CORS and mixed-content rules apply, local files (`< ./file`, file parts) cannot be read, cookies are not sent, at most 25 requests per run and 4 in flight. Only the declarative assertion lines are evaluated; scripts are never executed.",
  "សំណើផ្ញើពីកម្មវិធីរុករកដោយ fetch៖ ច្បាប់ CORS និង mixed-content អនុវត្ត ឯកសារក្នុងម៉ាស៊ីនអានមិនបាន គ្មាន cookie អតិបរមា 25 សំណើក្នុងមួយដំណើរការ។ មានតែបន្ទាត់ assertion ប៉ុណ្ណោះត្រូវបានវាយតម្លៃ ស្គ្រីបមិនដំណើរការទេ។",
];

// ------------------------------------------------------------------ run engines

function selectRuns(c: Collection, spec: string): { item: CItem; path: string[] }[] {
  const all = requestsOf(c);
  const t = spec.trim().toLowerCase();
  if (!t || t === "all") return all;
  const out: { item: CItem; path: string[] }[] = [];
  for (const tok of t
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)) {
    if (/^\d+$/.test(tok)) {
      const r = all[Number(tok) - 1];
      if (r && !out.includes(r)) out.push(r);
    } else
      for (const r of all)
        if (
          (r.item.name.toLowerCase() === tok || [...r.path, r.item.name].join(" / ").toLowerCase().includes(tok) || r.item.id === tok) &&
          !out.includes(r)
        )
          out.push(r);
  }
  if (!out.length) fail("NO_MATCH", ['No request matches "{sel}".', 'គ្មានសំណើត្រូវនឹង "{sel}"។'], { sel: spec.slice(0, 40) });
  return out;
}
function varsFor(c: Collection, extra: string): VarMap {
  const v: VarMap = new Map();
  for (const x of c.variables) if (x.enabled && x.key) v.set(x.key, x.value);
  for (const [k, val] of parseVars(extra)) v.set(k, val);
  return v;
}
export function renderRun(
  entries: RunEntry[],
  o: { dryRun: boolean; redact: boolean },
  extra: string[] = [],
): { text: string; passed: number; failed: number; sent: number } {
  const L: string[] = [];
  const sent = entries.filter((e) => e.state === "sent").length;
  const asserts = entries.flatMap((e) => e.asserts);
  const failed = asserts.filter((a) => !a.pass).length + entries.filter((e) => e.state === "failed" || e.state === "blocked").length;
  const passed = asserts.filter((a) => a.pass).length;
  L.push(
    o.dryRun
      ? `DRY RUN: ${entries.length} request(s) prepared, nothing was sent.`
      : `RUN: ${entries.length} request(s), ${sent} answered, ${passed} assertion(s) passed, ${failed} problem(s).`,
  );
  L.push(`Secrets in the cURL below are ${o.redact ? "redacted" : "SHOWN (redact is off)"}.`);
  for (const [i, e] of entries.entries()) {
    L.push("", `[${i + 1}] ${e.method} ${e.url}`, `    ${e.path}`);
    L.push(
      `    state: ${e.state}${e.status !== undefined ? ` ${e.status}` : ""}${e.timeMs !== undefined ? ` in ${e.timeMs} ms` : ""}${e.bytes !== undefined ? `, ${e.bytes} bytes` : ""}`,
    );
    if (e.target) L.push(`    target: ${e.target}`);
    if (e.failMessage) L.push(`    problem: ${e.failMessage}`);
    if (e.scriptsShown) L.push(`    ${e.scriptsShown} script(s) on this request were NOT executed.`);
    if (e.asserts.length) for (const a of e.asserts) L.push(`    ${a.pass ? "PASS" : "FAIL"}  ${a.line}  (${a.detail})`);
    for (const n of e.notes) L.push(`    note: ${n}`);
    if (e.curl) L.push("    cURL:", ...e.curl.split("\n").map((l) => `      ${l}`));
  }
  if (entries.some((e) => e.state === "failed" && /network|cors|mixed/.test(e.failMessage ?? ""))) L.push("", CORS_NOTE[0]);
  L.push(...extra);
  return { text: L.join("\n") + "\n", passed, failed, sent };
}
function runOptions(o: Opts, vars: VarMap, globalAsserts: string[], fetchImpl?: typeof fetch): RunOptions {
  return {
    vars,
    dryRun: o.bool("dryRun", false),
    maxRequests: o.int("maxRequests", 10, 1, 25),
    timeoutMs: o.int("timeoutMs", 15000, 100, 30000),
    followRedirects: o.bool("followRedirects", true),
    redact: o.bool("redact", true),
    stopOnFail: o.bool("stopOnFail", false),
    globalAsserts,
    ...(fetchImpl ? { fetchImpl } : {}),
  };
}
/** The .http runner as a function so tests can inject a fetch. */
export function makeHttpRunner(fetchImpl?: typeof fetch): ApiTool["run"] {
  return fromText(async (text, o) => {
    const c = parseHttpFile(text);
    const sel = selectRuns(c, o.str("requests", "all") ?? "all");
    const vars = varsFor(c, o.str("variables", "", false, null, 50_000) ?? "");
    const ro = runOptions(o, vars, [], fetchImpl);
    const r = await runItems(sel, c.auth, ro);
    const rep = renderRun(r.entries, ro);
    return out(rep.text, "http-run.txt", "text/plain", {
      requests: r.entries.length,
      mode: ro.dryRun ? "dry run" : "sent",
      answered: rep.sent,
      failed: rep.failed,
    });
  });
}
export function makeTestRunner(fetchImpl?: typeof fetch): ApiTool["run"] {
  return fromText(async (text, o) => {
    const { collection: c } = parseCollection(text, fmtOf(o));
    const sel = selectRuns(c, o.str("requests", "all") ?? "all");
    const global = (o.str("assertions", "", false, null, 20_000) ?? "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
    const bad = [...global, ...sel.flatMap((s) => s.item.asserts)].filter((a) => !checkAssertionSyntax(a));
    if (bad.length)
      fail("BAD_ASSERTION", ['Unknown assertion syntax: "{a}". Supported:\n{help}', 'វាក្យសម្ព័ន្ធ assertion មិនស្គាល់៖ "{a}"។ គាំទ្រ៖\n{help}'], {
        a: bad[0].slice(0, 80),
        help: ASSERT_HELP,
      });
    const vars = varsFor(c, o.str("variables", "", false, null, 50_000) ?? "");
    const ro = runOptions(o, vars, global, fetchImpl);
    const r = await runItems(sel, c.auth, ro);
    const scripts = requestsOf(c).filter((x) => x.item.events.length).length + (c.events.length ? 1 : 0);
    const rep = renderRun(
      r.entries,
      ro,
      scripts
        ? [
            "",
            `Note: ${scripts} pre-request / test script(s) in this collection were shown but NOT executed; only assertion lines are evaluated.`,
          ]
        : [],
    );
    if (ro.dryRun) {
      const planned = r.entries.reduce((n, e, i) => n + sel[i].item.asserts.length + global.length, 0);
      rep.text += `\nAssertions planned: ${planned} (evaluated when the run is not a dry run).\n`;
    }
    return out(rep.text, "test-run.txt", "text/plain", {
      requests: r.entries.length,
      mode: ro.dryRun ? "dry run" : "sent",
      assertionsPassed: rep.passed,
      problems: rep.failed,
    });
  });
}

// ------------------------------------------------------------------ environment helpers

const SECRETS = (v: CVar, show: boolean): string => (v.secret || isSecretName(v.key) ? maskIf(v.value, show) : v.value);
function envReport(envs: CEnvironment[], show: boolean, format: string): string {
  const L: string[] = [`${envs.length} environment(s) read (${format}).`];
  for (const e of envs) {
    L.push("", `Environment: ${e.name}  (${e.variables.length} variable(s), ${e.variables.filter((v) => v.secret).length} marked secret)`);
    for (const v of e.variables)
      L.push(
        `  ${v.key.padEnd(24)} = ${SECRETS(v, show)}${v.enabled ? "" : "  (disabled)"}${v.secret ? "  [secret]" : isSecretName(v.key) && v.value ? "  [looks secret]" : ""}`,
      );
  }
  if (!show) L.push("", "Secret values are masked; turn on showSecrets to see them.");
  return L.join("\n") + "\n";
}
function envIssues(envs: CEnvironment[], raw: unknown): Issue[] {
  const out: Issue[] = [];
  const add = (level: Issue["level"], where: string, message: string) => out.push({ level, where, message });
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const r = raw as Record<string, unknown>;
    if (Array.isArray(r.values)) {
      if (typeof r.name !== "string" || !r.name) add("error", "name", "The environment has no name.");
      if (!r.id) add("info", "id", "No id; Postman creates one on import.");
      if (r._postman_variable_scope && !["environment", "globals"].includes(String(r._postman_variable_scope)))
        add("warning", "_postman_variable_scope", `Unknown scope "${String(r._postman_variable_scope)}".`);
      for (const [i, v] of r.values.entries())
        if (v && typeof v === "object" && !["default", "secret", "any", undefined].includes((v as Record<string, unknown>).type as string))
          add("warning", `values[${i}]`, `Unknown variable type "${String((v as Record<string, unknown>).type)}".`);
    }
  }
  for (const e of envs) {
    const names = new Set<string>();
    const lower = new Set<string>();
    for (const v of e.variables) {
      const w = `${e.name} / ${v.key || "(empty)"}`;
      if (!v.key.trim()) add("error", w, "Empty variable name.");
      else if (!/^[A-Za-z_][\w.-]*$/.test(v.key))
        add("warning", w, "The name has characters that {{variable}} placeholders cannot reference (use letters, digits, _ . -).");
      if (names.has(v.key)) add("error", w, "Duplicate variable name.");
      else if (lower.has(v.key.toLowerCase())) add("warning", w, "Another variable differs only by letter case.");
      names.add(v.key);
      lower.add(v.key.toLowerCase());
      if (v.value === "" && v.enabled) add("info", w, "Empty value.");
      if (!v.secret && isSecretName(v.key) && v.value && !RE_LOCAL_VAR.test(v.value))
        add("warning", w, "Looks like a secret but is not marked secret: mark it secret so it is masked and not synced.");
      if (v.secret && v.value && !RE_LOCAL_VAR.test(v.value))
        add("info", w, "A secret value is stored in plain text in this file: do not commit or share it.");
      if (v.value.length > 10_000) add("warning", w, "Very long value.");
      if (/https?:\/\/[^/\s]*@/.test(v.value)) add("warning", w, "The value is a URL with embedded credentials.");
    }
    for (const v of e.variables)
      for (const m of v.value.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g))
        if (!names.has(m[1]) && !m[1].startsWith("$"))
          add("info", `${e.name} / ${v.key}`, `References {{${m[1]}}} which is not defined in this environment.`);
    if (!e.variables.length) add("warning", e.name, "The environment has no variables.");
  }
  return out;
}
const issueText = (issues: Issue[], head: string): string => {
  const c = (l: Issue["level"]) => issues.filter((i) => i.level === l).length;
  const L = [`${head}: ${c("error")} error(s), ${c("warning")} warning(s), ${c("info")} note(s). ${c("error") ? "INVALID" : "VALID"}`];
  for (const lvl of ["error", "warning", "info"] as const)
    for (const i of issues.filter((x) => x.level === lvl)) L.push(`${lvl.toUpperCase().padEnd(7)} ${i.where}: ${i.message}`);
  return L.join("\n") + "\n";
};

// ------------------------------------------------------------------ canonical JSON for the formatter

const PM_ORDER = ["info", "item", "event", "variable", "auth", "protocolProfileBehavior"];
function canon(v: unknown, sort: boolean, stripIds: boolean, depth = 0): unknown {
  if (depth > 200) fail("TOO_DEEP", ["The JSON is nested too deeply.", "JSON ដាក់ជ្រៅពេក។"]);
  if (Array.isArray(v)) return v.map((x) => canon(x, sort, stripIds, depth + 1));
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    let keys = Object.keys(v as object);
    if (sort) keys = keys.sort();
    if (depth === 0) keys = [...PM_ORDER.filter((k) => keys.includes(k)), ...keys.filter((k) => !PM_ORDER.includes(k))];
    for (const k of keys) {
      if (stripIds && (k === "id" || k === "_postman_id") && typeof (v as Record<string, unknown>)[k] === "string") continue;
      put(o, k, canon((v as Record<string, unknown>)[k], sort, stripIds, depth + 1));
    }
    return o;
  }
  return v;
}

// ------------------------------------------------------------------ tools

const T: ApiToolMap = {};

T["postman-collection-viewer"] = mk({
  nameKh: "កម្មវិធីមើលបណ្តុំ Postman",
  desc: [
    "Reads a Postman collection (v2.0 or v2.1) and shows it as a readable tree: folders, requests with method, URL, headers, body type and auth, variables and scripts. Secrets are masked by default.",
    "អានបណ្តុំ Postman (v2.0 ឬ v2.1) ហើយបង្ហាញជាមែកធាងងាយអាន៖ ថត សំណើ method URL header ប្រភេទ body auth អថេរ និងស្គ្រីប។ សម្ងាត់ត្រូវបិទបាំងតាមលំនាំដើម។",
  ],
  use: [
    "Use it to inspect a collection you received before importing it into Postman, and to see what secrets or scripts it carries.",
    "ប្រើដើម្បីពិនិត្យបណ្តុំដែលអ្នកទទួលបានមុននាំចូលក្នុង Postman និងមើលថាវាមានសម្ងាត់ ឬស្គ្រីបអ្វី។",
  ],
  kind: "parser",
  sensitive: true,
  options: [inputDesc("A Postman collection (JSON, v2.0 or v2.1).", "បណ្តុំ Postman (JSON v2.0 ឬ v2.1)។"), showSecrets],
  ui: { inputLanguage: "json", outputLanguage: "text" },
  samples: [{ input: PM_BASIC }, { input: PM_ADV, options: { showSecrets: false } }],
  limits: LIMIT_SCRIPTS,
  related: ["postman-collection-validator", "api-collection-importer"],
  run: (t, o) => {
    const { collection, format } = allowOnly(["postman"], t, "auto", "Postman Collection Viewer");
    return out(
      describeCollection(collection, o.bool("showSecrets", false), FORMAT_LABEL[format]),
      `${slugOf(collection)}-view.txt`,
      "text/plain",
      meta(collection),
    );
  },
});

T["postman-collection-editor"] = mk({
  nameKh: "កម្មវិធីកែសម្រួលបណ្តុំ Postman",
  desc: [
    "Edits a Postman collection with simple commands: rename, set or remove variables, add / set / remove a header on every request, replace a base URL, set auth, rename or remove items, strip scripts or auth, sort.",
    "កែសម្រួលបណ្តុំ Postman ដោយពាក្យបញ្ជាសាមញ្ញ៖ ប្តូរឈ្មោះ កំណត់ ឬលុបអថេរ បន្ថែម/កំណត់/លុប header លើសំណើទាំងអស់ ជំនួស URL មូលដ្ឋាន កំណត់ auth ប្តូរឈ្មោះ ឬលុបធាតុ លុបស្គ្រីប ឬ auth និងតម្រៀប។",
  ],
  use: [
    "Use it for bulk changes (move to a new host, add a header everywhere, remove tokens before sharing) without opening Postman.",
    "ប្រើសម្រាប់ការកែច្រើនក្នុងពេលតែមួយ (ប្តូរ host បន្ថែម header គ្រប់ទីកន្លែង លុប token មុនចែករំលែក) ដោយមិនបើក Postman។",
  ],
  kind: "converter",
  sensitive: true,
  options: [inputDesc("A Postman collection (JSON).", "បណ្តុំ Postman (JSON)។"), opsOpt, pmVersion],
  ui: { inputLanguage: "json", outputLanguage: "json" },
  samples: [
    {
      input: PM_BASIC,
      options: {
        ops: 'rename "Todo API (staging)"\nreplace-url https://api.todo.example => https://staging.todo.example\nadd-header X-Request-Source: shadowtools',
      },
    },
    {
      input: PM_ADV,
      options: {
        ops: "set-variable baseUrl=https://shop-test.example.com/api\nstrip-scripts\nstrip-auth\nremove-item Login\nsort-items\nset-method List products => HEAD",
      },
    },
  ],
  limits: LIMIT_SCRIPTS,
  related: ["postman-collection-formatter", "postman-collection-merger"],
  run: (t, o) => {
    const { collection } = allowOnly(["postman"], t, "auto", "Postman Collection Editor");
    const ops = o.str("ops", "", false, null, 100_000) ?? "";
    const r = ops.trim() ? applyOps(collection, ops) : { collection, log: ["No commands: the collection was only re-written."] };
    return out(
      writePostman(r.collection, o.str("postmanVersion", "2.1") === "2.0" ? "2.0" : "2.1"),
      `${slugOf(r.collection)}.postman_collection.json`,
      "application/json",
      { ...meta(r.collection), commands: r.log.length, note: r.log.slice(0, 4).join(" ") },
    );
  },
});

T["postman-collection-validator"] = mk({
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់បណ្តុំ Postman",
  desc: [
    "Validates a Postman collection: schema URL and info, methods, URLs, header names, invalid JSON bodies, duplicate ids and names, empty folders, undefined variables, literal secrets in headers or auth and present scripts.",
    "ផ្ទៀងផ្ទាត់បណ្តុំ Postman៖ schema URL និង info method URL ឈ្មោះ header body JSON មិនត្រឹមត្រូវ id និងឈ្មោះស្ទួន ថតទទេ អថេរមិនបានកំណត់ សម្ងាត់ពិតក្នុង header ឬ auth និងស្គ្រីបដែលមាន។",
  ],
  use: [
    "Use it before sharing or committing a collection to catch broken requests and leaked credentials.",
    "ប្រើមុនចែករំលែក ឬ commit បណ្តុំ ដើម្បីចាប់សំណើខូច និងព័ត៌មានសម្ងាត់លេចធ្លាយ។",
  ],
  kind: "validator",
  sensitive: true,
  options: [inputDesc("A Postman collection (JSON).", "បណ្តុំ Postman (JSON)។")],
  ui: { inputLanguage: "json", outputLanguage: "text" },
  samples: [
    { input: PM_ADV },
    {
      input: JSON.stringify({
        info: { name: "Broken" },
        item: [
          {
            name: "x",
            request: {
              method: "FETCH",
              header: [{ key: "Authorization", value: "Bearer abc123" }],
              body: { mode: "raw", raw: "{bad", options: { raw: { language: "json" } } },
              url: { raw: "" },
            },
          },
          { name: "empty", item: [] },
        ],
      }),
    },
  ],
  limits: [
    "Checks structure and common mistakes; it does not run requests or scripts and does not use the full Postman JSON Schema.",
    "ពិនិត្យរចនាសម្ព័ន្ធ និងកំហុសទូទៅ មិនដំណើរការសំណើ ឬស្គ្រីប ហើយមិនប្រើ JSON Schema ពេញលេញរបស់ Postman ទេ។",
  ],
  related: ["postman-collection-viewer", "postman-collection-formatter"],
  run: (t, o) => {
    void o;
    const raw = jsonText(t, "The collection");
    const { collection } = allowOnly(["postman"], t, "auto", "Postman Collection Validator");
    const issues = validateCollection(collection, raw);
    const body = issueText(issues, `Collection "${collection.name}"`);
    return out(body, "validation.txt", "text/plain", {
      errors: issues.filter((i) => i.level === "error").length,
      warnings: issues.filter((i) => i.level === "warning").length,
      valid: !issues.some((i) => i.level === "error"),
    });
  },
});

T["postman-collection-generator"] = {
  nameKh: "កម្មវិធីបង្កើតបណ្តុំ Postman",
  desc: [
    "Generates a Postman v2.1 collection from an endpoint list (`GET /users - List users | body: {...}`) or an OpenAPI document: folders per first path segment, a {{baseUrl}} variable, bearer / API-key / basic auth as variables and example bodies.",
    "បង្កើតបណ្តុំ Postman v2.1 ពីបញ្ជី endpoint (`GET /users - List users | body: {...}`) ឬឯកសារ OpenAPI៖ ថតតាមផ្នែកដំបូងនៃផ្លូវ អថេរ {{baseUrl}} auth bearer / API-key / basic ជាអថេរ និងគំរូ body។",
  ],
  use: [
    "Use it to bootstrap a collection from a spec or a quick list; tokens are variables you fill in Postman, never literal.",
    "ប្រើដើម្បីចាប់ផ្តើមបណ្តុំពី spec ឬបញ្ជីរហ័ស token ជាអថេរដែលអ្នកបំពេញក្នុង Postman មិនមែនតម្លៃពិតទេ។",
  ],
  kind: "generator",
  sensitive: false,
  options: [
    inputDesc("An endpoint list or an OpenAPI / Swagger document.", "បញ្ជី endpoint ឬឯកសារ OpenAPI / Swagger។"),
    { name: "name", type: "text", default: "", desc: ["Collection name (default: the API title).", "ឈ្មោះបណ្តុំ (លំនាំដើម៖ ចំណងជើង API)។"] },
    {
      name: "baseUrl",
      type: "text",
      default: "",
      desc: [
        "Base URL stored in the {{baseUrl}} variable (default: the first server of the spec).",
        "URL មូលដ្ឋានរក្សាក្នុងអថេរ {{baseUrl}} (លំនាំដើម៖ server ទីមួយក្នុង spec)។",
      ],
    },
    {
      name: "includeEnvironment",
      type: "boolean",
      default: false,
      desc: ["Also append a matching Postman environment file after the collection.", "បន្ថែមឯកសារ environment Postman ដែលត្រូវគ្នាបន្ទាប់ពីបណ្តុំ។"],
    },
  ],
  samples: [
    {
      input:
        'GET /users - List users | query: page, limit\nPOST /users - Create user | body: {"name":"Ada","email":"ada@example.com"} | auth: bearer\nGET /users/{id} - Get a user\nDELETE /users/{id} - Delete a user | auth: bearer',
      options: { baseUrl: "https://api.example.com/v1", name: "Users API" },
    },
    {
      input:
        '{"openapi":"3.0.3","info":{"title":"Pets","version":"1"},"servers":[{"url":"https://pets.example.com"}],"components":{"securitySchemes":{"key":{"type":"apiKey","in":"header","name":"X-Key"}}},"security":[{"key":[]}],"paths":{"/pets":{"get":{"tags":["pets"],"summary":"List","parameters":[{"name":"limit","in":"query","schema":{"type":"integer"}}],"responses":{"200":{"description":"ok"}}},"post":{"tags":["pets"],"summary":"Add","requestBody":{"content":{"application/json":{"schema":{"type":"object","properties":{"name":{"type":"string"}}}}}},"responses":{"201":{"description":"ok"}}}}}}',
      options: { includeEnvironment: true },
    },
  ],
  limits: [
    "Request bodies come from examples or are generated from the schema; credentials are always `{{token}}`-style variables.",
    "body មកពីឧទាហរណ៍ ឬបង្កើតពី schema ព័ត៌មានផ្ទៀងផ្ទាត់ជាអថេរ `{{token}}` ជានិច្ច។",
  ],
  related: ["api-collection-importer", "postman-environment-generator"],
  ui: { inputLanguage: "text", outputLanguage: "json" },
  run: fromText(async (t, o) => {
    const { loadDocModel } = await import("../core/docmodel");
    const m = loadDocModel(t);
    const { exampleSpec, authOf } = await import("../core/docbuild");
    const c = newCollection(o.str("name", "", false, null, 200) || m.title);
    c.description = m.description || undefined;
    const base = (o.str("baseUrl", "", false, null, 300) || m.servers[0]?.url || "https://api.example.com").replace(/\/+$/, "");
    c.variables.push({ key: "baseUrl", value: base, secret: false, enabled: true });
    let needToken = false;
    let needKey = false;
    const folders = new Map<string, CItem>();
    for (const e of m.endpoints) {
      const it = newItem("request", e.summary || `${e.method} ${e.path}`);
      const spec = exampleSpec(m, e, base);
      it.method = e.method;
      it.url = spec.url.startsWith(base) ? `{{baseUrl}}${spec.url.slice(base.length)}` : spec.url;
      it.headers = spec.headers
        .filter((h) => !/^(x-api-key|authorization)$/i.test(h.name) && !/<API_KEY>/.test(h.value))
        .map((h) => ({ name: h.name, value: h.value, enabled: true }));
      if (spec.body.kind === "json" || spec.body.kind === "raw") {
        it.body = { mode: spec.body.kind === "json" ? "json" : "raw", text: spec.body.text ?? "" };
        if (spec.body.kind === "json") {
          try {
            it.body.text = JSON.stringify(JSON.parse(it.body.text ?? ""), null, 2);
          } catch {
            /* keep */
          }
          it.headers.push({ name: "Content-Type", value: "application/json", enabled: true });
        }
      } else if (spec.body.kind === "form")
        it.body = {
          mode: "urlencoded",
          fields: (spec.body.text ?? "")
            .split("&")
            .filter(Boolean)
            .map((p) => ({
              name: decodeURIComponent(p.split("=")[0]),
              value: decodeURIComponent(p.split("=")[1] ?? ""),
              enabled: true,
              kind: "text" as const,
            })),
        };
      const a = authOf(m, e);
      if (a?.type === "http" && /bearer/i.test(a.scheme ?? "")) {
        it.auth = { type: "bearer", token: "{{token}}" };
        needToken = true;
      } else if (a?.type === "http") it.auth = { type: "basic", username: "{{username}}", password: "{{password}}" };
      else if (a?.type === "apiKey") {
        it.auth = { type: "apikey", key: a.keyName ?? "X-API-Key", value: "{{apiKey}}", in: a.in === "query" ? "query" : "header" };
        needKey = true;
      } else if (a) {
        it.auth = { type: "bearer", token: "{{token}}" };
        needToken = true;
      }
      const st = e.responses.map((r) => r.status).find((s) => /^2\d\d$/.test(s));
      if (st) it.asserts.push(`status == ${st}`);
      it.description = [e.description || e.summary, ...it.asserts.map((x) => `@assert ${x}`)].filter(Boolean).join("\n") || undefined;
      const seg = e.tags[0] ?? e.path.split("/").filter(Boolean)[0] ?? "root";
      let f = folders.get(seg);
      if (!f) {
        f = newItem("folder", seg);
        folders.set(seg, f);
        c.items.push(f);
      }
      f.children.push(it);
    }
    if (needToken) c.variables.push({ key: "token", value: "", secret: true, enabled: true });
    if (needKey) c.variables.push({ key: "apiKey", value: "", secret: true, enabled: true });
    let text = writePostman(c);
    if (o.bool("includeEnvironment", false))
      text += "\n" + writeEnvironments([{ name: `${c.name} environment`, variables: c.variables }], "postman");
    return out(text, `${slugOf(c)}.postman_collection.json`, "application/json", {
      requests: m.endpoints.length,
      folders: folders.size,
      source: m.source,
    });
  }),
};

T["postman-collection-formatter"] = mk({
  nameKh: "កម្មវិធីរៀបចំទម្រង់បណ្តុំ Postman",
  desc: [
    "Re-formats a Postman collection JSON in place: canonical top-level order (info, item, event, variable, auth), chosen indentation, optional key sorting, optional removal of ids, or minified. Unknown fields are kept.",
    "រៀបចំទម្រង់ JSON បណ្តុំ Postman ឡើងវិញ៖ លំដាប់កម្រិតកំពូលស្តង់ដារ (info, item, event, variable, auth) ចូលបន្ទាត់តាមជម្រើស តម្រៀបគ្រាប់ចុចតាមជម្រើស លុប id តាមជម្រើស ឬបង្រួម។ វាលមិនស្គាល់ត្រូវរក្សា។",
  ],
  use: [
    "Use it before committing a collection so diffs stay small and ids do not churn.",
    "ប្រើមុន commit បណ្តុំ ដើម្បីឱ្យ diff តូច និង id មិនប្តូរជានិច្ច។",
  ],
  kind: "formatter",
  sensitive: true,
  options: [
    inputDesc("A Postman collection (JSON).", "បណ្តុំ Postman (JSON)។"),
    { name: "indent", type: "number", default: 2, min: 0, max: 8 },
    {
      name: "sortKeys",
      type: "boolean",
      default: false,
      desc: ["Sort object keys alphabetically (below the top level).", "តម្រៀបគ្រាប់ចុច object តាមអក្ខរក្រម (ក្រោមកម្រិតកំពូល)។"],
    },
    { name: "stripIds", type: "boolean", default: false, desc: ["Remove item ids and _postman_id.", "លុប id នៃធាតុ និង _postman_id។"] },
  ],
  ui: { inputLanguage: "json", outputLanguage: "json" },
  samples: [{ input: PM_BASIC }, { input: PM_ADV, options: { indent: 0, sortKeys: true, stripIds: true } }],
  limits: [
    "Works on the JSON itself, so nothing is dropped; it does not validate the collection (use the validator).",
    "ធ្វើការលើ JSON ផ្ទាល់ ដូច្នេះគ្មានអ្វីត្រូវបានលុប វាមិនផ្ទៀងផ្ទាត់បណ្តុំទេ (ប្រើឧបករណ៍ផ្ទៀងផ្ទាត់)។",
  ],
  related: ["postman-collection-validator", "postman-collection-editor"],
  run: (t, o) => {
    const j = jsonText(t, "The collection") as Record<string, unknown>;
    if (!j || typeof j !== "object" || Array.isArray(j) || !j.info)
      fail("NOT_POSTMAN", ["This is not a Postman collection (no info object).", "នេះមិនមែនជាបណ្តុំ Postman ទេ (គ្មាន info)។"]);
    const c = canon(j, o.bool("sortKeys", false), o.bool("stripIds", false));
    const ind = o.int("indent", 2, 0, 8);
    const text = (ind === 0 ? JSON.stringify(c) : JSON.stringify(c, null, ind)) + "\n";
    return out(text, "collection.formatted.json", "application/json", { bytesBefore: t.length, bytesAfter: text.length });
  },
});

T["postman-collection-comparison"] = {
  nameKh: "កម្មវិធីប្រៀបធៀបបណ្តុំ Postman",
  desc: [
    "Compares two collections (any supported format) request by request: added, removed and changed requests with the exact fields that differ (method, URL, headers, body, auth, scripts), plus variable changes.",
    "ប្រៀបធៀបបណ្តុំពីរ (ទម្រង់ណាក៏បាន) សំណើទល់នឹងសំណើ៖ សំណើបន្ថែម ដកចេញ និងផ្លាស់ប្តូរជាមួយវាលដែលខុសគ្នាពិតប្រាកដ (method URL header body auth ស្គ្រីប) និងការផ្លាស់ប្តូរអថេរ។",
  ],
  use: ["Use it to review what changed between two exports of the same collection.", "ប្រើដើម្បីពិនិត្យអ្វីដែលបានផ្លាស់ប្តូររវាងការនាំចេញពីរនៃបណ្តុំតែមួយ។"],
  kind: "comparison",
  sensitive: true,
  options: [
    inputDesc("The OLD collection.", "បណ្តុំចាស់។"),
    { name: "other", type: "textarea", required: true, desc: ["The NEW collection to compare with.", "បណ្តុំថ្មីសម្រាប់ប្រៀបធៀប។"] },
    showSecrets,
  ],
  ui: { inputLanguage: "json", outputLanguage: "text" },
  samples: [
    {
      input: PM_BASIC,
      options: {
        other: JSON.stringify(JSON.parse(PM_BASIC), (k, v: unknown) =>
          k === "raw" && v === "https://api.todo.example/v1/todos" ? "https://api.todo.example/v2/todos" : v,
        ),
      },
    },
    {
      input: PM_ADV,
      options: {
        other: writePostman(
          applyOps(pmAdv(), "set-variable baseUrl=https://shop.example.com/v2\nremove-item Login\nadd-header X-Trace: 1").collection,
        ),
      },
    },
  ],
  limits: [
    "Items are matched by folder path and name; a renamed request shows as removed plus added.",
    "ធាតុត្រូវផ្គូផ្គងតាមផ្លូវថត និងឈ្មោះ សំណើដែលប្តូរឈ្មោះបង្ហាញជាដកចេញ និងបន្ថែម។",
  ],
  related: ["postman-collection-merger", "api-collection-importer"],
  run: async ({ text, options }) => {
    const o = new Opts(options);
    const a = parseCollection(text || (o.str("input", "", false, null, 2_000_000) ?? ""), "auto").collection;
    const b = parseCollection(o.str("other", "", true, null, 2_000_000) ?? "", "auto").collection;
    const ch = diffCollections(a, b, o.bool("showSecrets", false));
    const L = [
      `Comparing "${a.name}" -> "${b.name}": ${ch.filter((c) => c.kind === "added").length} added, ${ch.filter((c) => c.kind === "removed").length} removed, ${ch.filter((c) => c.kind === "changed").length} changed.`,
    ];
    for (const k of ["added", "removed", "changed"] as const)
      for (const c of ch.filter((x) => x.kind === k))
        L.push(`${k === "added" ? "+" : k === "removed" ? "-" : "~"} ${c.key}${c.detail ? `: ${c.detail}` : ""}`);
    if (!ch.length) L.push("The collections are equivalent.");
    return out(L.join("\n") + "\n", "collection-diff.txt", "text/plain", {
      added: ch.filter((c) => c.kind === "added").length,
      removed: ch.filter((c) => c.kind === "removed").length,
      changed: ch.filter((c) => c.kind === "changed").length,
      identical: ch.length === 0,
    });
  },
};

T["postman-collection-merger"] = {
  nameKh: "កម្មវិធីបញ្ចូលបណ្តុំ Postman",
  desc: [
    "Merges two collections into one Postman file: as two folders, by combining folders with the same name, or by appending. Variables are merged with a clear winner and duplicate ids are regenerated.",
    "បញ្ចូលបណ្តុំពីរជាឯកសារ Postman មួយ៖ ជាថតពីរ បញ្ចូលថតដែលមានឈ្មោះដូចគ្នា ឬបន្ថែមតាមក្រោយ។ អថេរបញ្ចូលគ្នាដោយមានអ្នកឈ្នះច្បាស់លាស់ ហើយ id ស្ទួនត្រូវបង្កើតថ្មី។",
  ],
  use: ["Use it to combine team collections or a main collection and a hotfix collection.", "ប្រើដើម្បីបញ្ចូលបណ្តុំរបស់ក្រុម ឬបណ្តុំមេ និងបណ្តុំជួសជុលបន្ទាន់។"],
  kind: "converter",
  sensitive: true,
  options: [
    inputDesc("The FIRST collection.", "បណ្តុំទីមួយ។"),
    { name: "other", type: "textarea", required: true, desc: ["The SECOND collection.", "បណ្តុំទីពីរ។"] },
    selectOpt("mode", ["folders", "combine", "append"], "folders", [
      "`folders` puts each collection in its own folder, `combine` merges same-named folders, `append` adds the second after the first.",
      "`folders` ដាក់បណ្តុំនីមួយៗក្នុងថតផ្ទាល់ខ្លួន `combine` បញ្ចូលថតឈ្មោះដូចគ្នា `append` បន្ថែមបណ្តុំទីពីរតាមក្រោយ។",
    ]),
    { name: "name", type: "text", default: "", desc: ["Name of the merged collection.", "ឈ្មោះបណ្តុំដែលបញ្ចូល។"] },
    selectOpt("vars", ["first", "second"], "first", ["Which collection wins when a variable has two values.", "បណ្តុំណាឈ្នះពេលអថេរមានតម្លៃពីរ។"]),
  ],
  ui: { inputLanguage: "json", outputLanguage: "json" },
  samples: [
    { input: PM_BASIC, options: { other: PM_ADV } },
    {
      input: PM_ADV,
      options: {
        other: writePostman(applyOps(pmAdv(), 'rename "Shop hotfix"\nset-variable baseUrl=https://hotfix.example.com').collection),
        mode: "combine",
        vars: "second",
        name: "Shop merged",
      },
    },
  ],
  limits: LIMIT_SCRIPTS,
  related: ["postman-collection-splitter", "postman-collection-comparison"],
  run: async ({ text, options }) => {
    const o = new Opts(options);
    const a = parseCollection(text || (o.str("input", "", false, null, 2_000_000) ?? ""), "auto").collection;
    const b = parseCollection(o.str("other", "", true, null, 2_000_000) ?? "", "auto").collection;
    const r = mergeCollections(a, b, {
      mode: o.choice("mode", ["folders", "combine", "append"] as const, "folders"),
      name: o.str("name", "", false, null, 200) ?? "",
      vars: o.choice("vars", ["first", "second"] as const, "first"),
    });
    return out(writePostman(r.collection), `${slugOf(r.collection)}.postman_collection.json`, "application/json", {
      ...meta(r.collection),
      merged: 2,
      note: r.notes.slice(0, 3).join(" "),
    });
  },
};

T["postman-collection-splitter"] = mk({
  nameKh: "កម្មវិធីបំបែកបណ្តុំ Postman",
  desc: [
    "Splits one collection into several: one per top-level folder (loose requests go to a `root-requests` collection) or one per request. Variables, auth and collection scripts are copied to every part. The output is a bundle of files.",
    "បំបែកបណ្តុំមួយទៅជាច្រើន៖ មួយសម្រាប់ថតកម្រិតកំពូលនីមួយៗ (សំណើទំនេរទៅបណ្តុំ `root-requests`) ឬមួយសម្រាប់សំណើនីមួយៗ។ អថេរ auth និងស្គ្រីបបណ្តុំត្រូវចម្លងទៅគ្រប់ផ្នែក។ លទ្ធផលជាកញ្ចប់ឯកសារ។",
  ],
  use: ["Use it to give each team or service its own collection file.", "ប្រើដើម្បីផ្តល់ឯកសារបណ្តុំផ្ទាល់ខ្លួនដល់ក្រុម ឬសេវានីមួយៗ។"],
  kind: "converter",
  sensitive: true,
  options: [
    inputDesc("A collection (any supported format).", "បណ្តុំ (ទម្រង់ណាក៏បាន)។"),
    selectOpt("by", ["folder", "request"], "folder", [
      "Split per top-level folder or per request (at most 500 parts).",
      "បំបែកតាមថតកម្រិតកំពូល ឬតាមសំណើ (អតិបរមា 500 ផ្នែក)។",
    ]),
    selectOpt("target", ["postman", "http", "thunder", "insomnia", "insomnia5"], "postman", ["Format of each part.", "ទម្រង់នៃផ្នែកនីមួយៗ។"]),
  ],
  ui: { inputLanguage: "json", outputLanguage: "text" },
  samples: [{ input: PM_ADV }, { input: PM_ADV, options: { by: "request", target: "http" } }],
  limits: [
    "The output is one text with `----- file: name -----` separators (a browser tab cannot create several downloads at once); copy each part into its own file.",
    "លទ្ធផលជាអត្ថបទមួយដែលមានសញ្ញាកាត់ `----- file: name -----` (ផ្ទាំងកម្មវិធីរុករកមិនអាចបង្កើតការទាញយកច្រើនក្នុងពេលតែមួយ) សូមចម្លងផ្នែកនីមួយៗទៅឯកសារផ្ទាល់ខ្លួន។",
  ],
  related: ["postman-collection-merger", "api-collection-exporter"],
  run: (t, o) => {
    const { collection } = parseCollection(t, "auto");
    const parts = splitCollection(collection, o.choice("by", ["folder", "request"] as const, "folder"));
    if (!parts.length) fail("NOTHING_TO_SPLIT", ["The collection has nothing to split.", "បណ្តុំគ្មានអ្វីត្រូវបំបែកទេ។"]);
    if (parts.length > 500) fail("TOO_MANY", ["More than {max} parts.", "ច្រើនជាង {max} ផ្នែក។"], { max: 500 });
    const target = o.choice("target", ["postman", "http", "thunder", "insomnia", "insomnia5"] as const, "postman");
    const used = new Set<string>();
    const files = parts.map((p, i) => {
      let name = FORMAT_EXT[target].name(fileBase(p.name));
      while (used.has(name)) name = FORMAT_EXT[target].name(`${fileBase(p.name)}-${i + 1}`);
      used.add(name);
      return { path: safePath(name), content: writeCollection(p.collection, target) };
    });
    return out(writeBundle(files), `${slugOf(collection)}-split.txt`, "text/plain", {
      parts: files.length,
      requests: countOf(collection).requests,
    });
  },
});

T["postman-environment-generator"] = mk({
  nameKh: "កម្មវិធីបង្កើត environment Postman",
  desc: [
    "Generates an environment file from `key=value` lines: Postman environment or globals, Insomnia, Bruno, Thunder Client, .env or JSON. Secret-looking names are marked secret and their values replaced by a placeholder.",
    "បង្កើតឯកសារ environment ពីបន្ទាត់ `key=value`៖ environment ឬ globals របស់ Postman, Insomnia, Bruno, Thunder Client, .env ឬ JSON។ ឈ្មោះដែលមើលទៅជាសម្ងាត់ត្រូវសម្គាល់ជាសម្ងាត់ ហើយតម្លៃជំនួសដោយ placeholder។",
  ],
  use: [
    "Use it to start an environment per stage (dev, staging, prod) without typing JSON, keeping real secrets out of the file.",
    "ប្រើដើម្បីចាប់ផ្តើម environment តាមដំណាក់កាល (dev staging prod) ដោយមិនវាយ JSON និងមិនដាក់សម្ងាត់ពិតក្នុងឯកសារ។",
  ],
  kind: "generator",
  sensitive: true,
  options: [
    inputDesc("Variables, one `key=value` per line (or a JSON object).", "អថេរ មួយ `key=value` ក្នុងមួយបន្ទាត់ (ឬ JSON object)។"),
    { name: "name", type: "text", default: "Local", desc: ["Environment name.", "ឈ្មោះ environment។"] },
    selectOpt("format", ENV_FORMATS, "postman", ["File format to write.", "ទម្រង់ឯកសារដែលត្រូវសរសេរ។"]),
    {
      name: "secrets",
      type: "text",
      default: "",
      desc: ["Extra names to mark secret, comma separated.", "ឈ្មោះបន្ថែមត្រូវសម្គាល់ជាសម្ងាត់ ចែកដោយក្បៀស។"],
    },
    {
      name: "autoSecret",
      type: "boolean",
      default: true,
      desc: ["Mark names like token, password, secret, key as secret.", "សម្គាល់ឈ្មោះដូច token password secret key ជាសម្ងាត់។"],
    },
    {
      name: "placeholderSecrets",
      type: "boolean",
      default: true,
      desc: ["Replace secret values with `<set-me>`.", "ជំនួសតម្លៃសម្ងាត់ដោយ `<set-me>`។"],
    },
    selectOpt("scope", ["environment", "globals"], "environment", [
      "Postman scope (only used for the Postman format).",
      "វិសាលភាព Postman (ប្រើតែសម្រាប់ទម្រង់ Postman)។",
    ]),
  ],
  ui: { inputLanguage: "text", outputLanguage: "json" },
  samples: [
    { input: "baseUrl=https://localhost:8080\napiToken=abc123\nretries=3", options: { name: "Local" } },
    {
      input: '{"BASE_URL":"https://prod.example.com","DB_PASSWORD":"p@ss","REGION":"eu-west-1"}',
      options: { name: "Production", format: "dotenv", placeholderSecrets: false },
    },
  ],
  limits: [
    "Names are not generated randomly: you decide the keys and values; values are never invented.",
    "ឈ្មោះមិនត្រូវបានបង្កើតដោយចៃដន្យទេ៖ អ្នកកំណត់គ្រាប់ចុច និងតម្លៃ តម្លៃមិនត្រូវបង្កើតបន្ថែមទេ។",
  ],
  related: ["postman-environment-viewer", "api-environment-exporter"],
  run: (t, o) => {
    const vars = parseVars(t);
    if (!vars.size) fail("MISSING_INPUT", ERR.empty);
    const extra = new Set(
      (o.str("secrets", "", false, null, 2000) ?? "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    );
    const auto = o.bool("autoSecret", true);
    const ph = o.bool("placeholderSecrets", true);
    const list: CVar[] = [...vars].map(([key, value]) => {
      const secret = extra.has(key) || (auto && isSecretName(key));
      return { key, value: secret && ph ? "<set-me>" : value, secret, enabled: true };
    });
    const format = o.choice("format", ENV_FORMATS, "postman");
    const env: CEnvironment = { name: o.str("name", "Local", false, null, 100) ?? "Local", variables: list };
    const text =
      format === "postman" && o.str("scope", "environment") === "globals"
        ? writeEnvironments([env], "postman").replace('"environment"', '"globals"')
        : writeEnvironments([env], format);
    return out(
      text,
      `${fileBase(env.name)}.${format === "postman" ? "postman_environment.json" : format === "dotenv" ? "env" : format === "bruno" ? "bru" : "json"}`,
      format === "bruno" || format === "dotenv" ? "text/plain" : "application/json",
      { variables: list.length, secrets: list.filter((v) => v.secret).length },
    );
  },
});

T["postman-environment-viewer"] = mk({
  nameKh: "កម្មវិធីមើល environment Postman",
  desc: [
    "Reads a Postman environment (or globals) file and lists its variables with type and state. Secret values are masked unless you ask to see them.",
    "អានឯកសារ environment (ឬ globals) របស់ Postman ហើយរាយអថេរជាមួយប្រភេទ និងស្ថានភាព។ តម្លៃសម្ងាត់ត្រូវបិទបាំងលុះត្រាតែអ្នកសុំមើល។",
  ],
  use: [
    "Use it to check what an environment file contains before sharing or importing it.",
    "ប្រើដើម្បីពិនិត្យមាតិកា environment មុនចែករំលែក ឬនាំចូល។",
  ],
  kind: "parser",
  sensitive: true,
  options: [inputDesc("A Postman environment file (JSON).", "ឯកសារ environment Postman (JSON)។"), showSecrets],
  ui: { inputLanguage: "json", outputLanguage: "text" },
  samples: [
    { input: SAMPLE_ENV },
    {
      input: writeEnvironments(
        [
          {
            name: "Prod",
            variables: [
              { key: "host", value: "https://prod.example.com", secret: false, enabled: true },
              { key: "dbPassword", value: "hunter2", secret: true, enabled: true },
              { key: "legacy", value: "x", secret: false, enabled: false },
            ],
          },
        ],
        "postman",
      ),
      options: { showSecrets: true },
    },
  ],
  limits: [
    "Reads the current value only; Postman's separate `initial value` of synced variables is not in an exported file.",
    "អានតែតម្លៃបច្ចុប្បន្ន `initial value` ដាច់ដោយឡែករបស់ Postman មិនមានក្នុងឯកសារនាំចេញទេ។",
  ],
  related: ["postman-environment-validator", "api-environment-importer"],
  run: (t, o) => {
    const j = jsonText(t, "The environment");
    if (!j || typeof j !== "object" || !Array.isArray((j as Record<string, unknown>).values))
      fail("NOT_ENV", ["This is not a Postman environment (needs a values array).", "នេះមិនមែនជា environment Postman ទេ (ត្រូវការ values)។"]);
    const r = parseEnvironments(t);
    return out(envReport(r.environments, o.bool("showSecrets", false), r.format), "environment-view.txt", "text/plain", {
      variables: r.environments[0].variables.length,
      secrets: r.environments[0].variables.filter((v) => v.secret).length,
    });
  },
});

T["postman-environment-validator"] = mk({
  nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់ environment Postman",
  desc: [
    "Validates an environment file: name, scope, variable types, empty or duplicate names, names that cannot be referenced, undefined `{{references}}`, secrets stored as plain default values and URLs with embedded credentials.",
    "ផ្ទៀងផ្ទាត់ឯកសារ environment៖ ឈ្មោះ វិសាលភាព ប្រភេទអថេរ ឈ្មោះទទេ ឬស្ទួន ឈ្មោះដែលយោងមិនបាន `{{references}}` មិនបានកំណត់ សម្ងាត់ដែលរក្សាជាតម្លៃលំនាំដើមធម្មតា និង URL ដែលមានព័ត៌មានផ្ទៀងផ្ទាត់ក្នុងខ្លួន។",
  ],
  use: [
    "Use it before committing an environment file; it flags secrets that are not marked secret.",
    "ប្រើមុន commit ឯកសារ environment វាចង្អុលសម្ងាត់ដែលមិនទាន់សម្គាល់ជាសម្ងាត់។",
  ],
  kind: "validator",
  sensitive: true,
  options: [
    inputDesc("An environment file (Postman JSON; other formats are read too).", "ឯកសារ environment (Postman JSON ទម្រង់ផ្សេងក៏អានបានដែរ)។"),
  ],
  ui: { inputLanguage: "json", outputLanguage: "text" },
  samples: [
    { input: SAMPLE_ENV },
    {
      input: JSON.stringify({
        name: "",
        values: [
          { key: "api key", value: "k_live_1234" },
          { key: "token", value: "abc", type: "default" },
          { key: "token", value: "{{missing}}", type: "weird" },
        ],
        _postman_variable_scope: "team",
      }),
    },
  ],
  limits: [
    "Checks structure and hygiene; it cannot know whether a value is correct for your servers.",
    "ពិនិត្យរចនាសម្ព័ន្ធ និងអនាម័យ មិនអាចដឹងថាតម្លៃត្រឹមត្រូវសម្រាប់ម៉ាស៊ីនមេរបស់អ្នកទេ។",
  ],
  related: ["postman-environment-viewer", "api-environment-exporter"],
  run: (t) => {
    const raw = t.trim().startsWith("{") ? jsonText(t, "The environment") : undefined;
    const r = parseEnvironments(t);
    const issues = envIssues(r.environments, raw);
    return out(issueText(issues, `Environment file (${r.format})`), "environment-validation.txt", "text/plain", {
      errors: issues.filter((i) => i.level === "error").length,
      warnings: issues.filter((i) => i.level === "warning").length,
      valid: !issues.some((i) => i.level === "error"),
    });
  },
});

const viewerTool = (
  allowed: CollectionFormat[],
  name: string,
  nameKh: string,
  desc: Pair,
  use: Pair,
  samples: [{ input: string; options?: Record<string, unknown> }, { input: string; options?: Record<string, unknown> }],
  related: string[],
  hint: Pair,
): ApiTool =>
  mk({
    nameKh,
    desc,
    use,
    kind: "parser",
    sensitive: true,
    options: [inputDesc(hint[0], hint[1]), showSecrets],
    ui: { inputLanguage: "text", outputLanguage: "text" },
    samples,
    limits: LIMIT_SCRIPTS,
    related,
    run: (t, o) => {
      const { collection, format } = allowOnly(allowed, t, "auto", name);
      return out(
        describeCollection(collection, o.bool("showSecrets", false), FORMAT_LABEL[format]),
        `${slugOf(collection)}-view.txt`,
        "text/plain",
        meta(collection),
      );
    },
  });

T["insomnia-collection-viewer"] = viewerTool(
  ["insomnia", "insomnia5"],
  "Insomnia Collection Viewer",
  "កម្មវិធីមើលបណ្តុំ Insomnia",
  [
    "Reads an Insomnia export (v4 JSON with a resources array, or v5 YAML) and shows workspace, folders, requests, auth, environments and notes; broken parent links and cycles are reported.",
    "អានការនាំចេញ Insomnia (v4 JSON មាន resources ឬ v5 YAML) ហើយបង្ហាញ workspace ថត សំណើ auth environment និងកំណត់ចំណាំ តំណមេខូច និងវដ្តត្រូវរាយការណ៍។",
  ],
  ["Use it to inspect an Insomnia export before converting or importing it.", "ប្រើដើម្បីពិនិត្យការនាំចេញ Insomnia មុនបម្លែង ឬនាំចូល។"],
  [{ input: INSO5() }, { input: INSO() }],
  ["insomnia-collection-converter", "api-collection-importer"],
  ["An Insomnia v4 export (JSON) or v5 (YAML).", "ការនាំចេញ Insomnia v4 (JSON) ឬ v5 (YAML)។"],
);

T["bruno-collection-viewer"] = viewerTool(
  ["bruno"],
  "Bruno Collection Viewer",
  "កម្មវិធីមើលបណ្តុំ Bruno",
  [
    "Reads Bruno `.bru` files (one file, or several in a bundle with `----- file: path -----` separators, plus bruno.json and environments) and shows folders, requests, auth, assertions and scripts.",
    "អានឯកសារ Bruno `.bru` (មួយឯកសារ ឬច្រើនក្នុងកញ្ចប់ដែលមានសញ្ញាកាត់ `----- file: path -----` បូក bruno.json និង environment) ហើយបង្ហាញថត សំណើ auth assertion និងស្គ្រីប។",
  ],
  [
    "Use it to review a Bruno collection folder pasted as a bundle, or one request file.",
    "ប្រើដើម្បីពិនិត្យថតបណ្តុំ Bruno ដែលបិទភ្ជាប់ជាកញ្ចប់ ឬឯកសារសំណើមួយ។",
  ],
  [{ input: BRU1 }, { input: BRU() }],
  ["bruno-collection-converter", "api-collection-importer"],
  ["A `.bru` file or a bundle of files.", "ឯកសារ `.bru` ឬកញ្ចប់ឯកសារ។"],
);

const converterTool = (
  allowed: CollectionFormat[],
  name: string,
  nameKh: string,
  desc: Pair,
  use: Pair,
  def: CollectionFormat,
  samples: [{ input: string; options?: Record<string, unknown> }, { input: string; options?: Record<string, unknown> }],
  related: string[],
  hint: Pair,
): ApiTool =>
  mk({
    nameKh,
    desc,
    use,
    kind: "converter",
    sensitive: true,
    options: [inputDesc(hint[0], hint[1]), targetOpt(def), pmVersion, maskOut, stripScripts],
    ui: { inputLanguage: "text", outputLanguage: "json" },
    samples,
    limits: LIMIT_SCRIPTS,
    related,
    run: (t, o) => {
      allowOnly(allowed, t, "auto", name);
      return convertText(t, "auto", o.choice("target", COLLECTION_FORMATS, def), o);
    },
  });

T["insomnia-collection-converter"] = converterTool(
  ["insomnia", "insomnia5"],
  "Insomnia Collection Converter",
  "កម្មវិធីបម្លែងបណ្តុំ Insomnia",
  [
    "Converts an Insomnia export (v4 or v5) to Postman, Bruno, Thunder Client, a .http file, HAR or the other Insomnia version, keeping folders, requests, bodies, auth and environments.",
    "បម្លែងការនាំចេញ Insomnia (v4 ឬ v5) ទៅ Postman, Bruno, Thunder Client, ឯកសារ .http, HAR ឬកំណែ Insomnia ផ្សេងទៀត ដោយរក្សាថត សំណើ body auth និង environment។",
  ],
  [
    "Use it to leave Insomnia or share a collection with a team that uses another client.",
    "ប្រើដើម្បីចាកចេញពី Insomnia ឬចែករំលែកបណ្តុំជាមួយក្រុមដែលប្រើកម្មវិធីផ្សេង។",
  ],
  "postman",
  [{ input: INSO() }, { input: INSO5(), options: { target: "http" } }],
  ["insomnia-collection-viewer", "api-collection-exporter"],
  ["An Insomnia v4 export (JSON) or v5 (YAML).", "ការនាំចេញ Insomnia v4 (JSON) ឬ v5 (YAML)។"],
);

T["bruno-collection-converter"] = converterTool(
  ["bruno"],
  "Bruno Collection Converter",
  "កម្មវិធីបម្លែងបណ្តុំ Bruno",
  [
    "Converts Bruno `.bru` files to Postman, Insomnia, Thunder Client, .http or HAR; Bruno assertions become `@assert` lines and scripts are carried over as text.",
    "បម្លែងឯកសារ Bruno `.bru` ទៅ Postman, Insomnia, Thunder Client, .http ឬ HAR៖ assertion របស់ Bruno ក្លាយជាបន្ទាត់ `@assert` ហើយស្គ្រីបត្រូវយកទៅជាអត្ថបទ។",
  ],
  [
    "Use it to move a Bruno collection into Postman or a .http file for a teammate.",
    "ប្រើដើម្បីផ្លាស់ប្តូរបណ្តុំ Bruno ទៅ Postman ឬឯកសារ .http សម្រាប់មិត្តរួមការងារ។",
  ],
  "postman",
  [{ input: BRU1 }, { input: BRU(), options: { target: "insomnia5", stripScripts: true } }],
  ["bruno-collection-viewer", "api-collection-exporter"],
  ["A `.bru` file or a bundle of files.", "ឯកសារ `.bru` ឬកញ្ចប់ឯកសារ។"],
);

T["thunder-client-collection-converter"] = converterTool(
  ["thunder"],
  "Thunder Client Collection Converter",
  "កម្មវិធីបម្លែងបណ្តុំ Thunder Client",
  [
    "Converts a Thunder Client collection export (folders, requests, params, headers, body, auth, tests) to Postman, Insomnia, Bruno, .http or HAR; its response tests become assertion lines.",
    "បម្លែងការនាំចេញបណ្តុំ Thunder Client (ថត សំណើ params header body auth តេស្ត) ទៅ Postman, Insomnia, Bruno, .http ឬ HAR៖ តេស្តចម្លើយក្លាយជាបន្ទាត់ assertion។",
  ],
  [
    "Use it to move requests out of the VS Code extension into a client your team shares.",
    "ប្រើដើម្បីផ្លាស់ប្តូរសំណើពី extension VS Code ទៅកម្មវិធីដែលក្រុមចែករំលែក។",
  ],
  "postman",
  [{ input: THUNDER() }, { input: THUNDER(), options: { target: "bruno", maskSecrets: true } }],
  ["api-collection-importer", "api-collection-exporter"],
  ["A Thunder Client collection JSON export.", "ការនាំចេញបណ្តុំ Thunder Client JSON។"],
);

T["http-file-editor"] = mk({
  nameKh: "កម្មវិធីកែសម្រួលឯកសារ HTTP",
  desc: [
    "Edits a `.http` / `.rest` file (VS Code REST Client, JetBrains HTTP client) with the same commands as the Postman editor and re-writes it cleanly: file variables first, `###` separators, headers and bodies normalised.",
    "កែសម្រួលឯកសារ `.http` / `.rest` (VS Code REST Client, JetBrains HTTP client) ដោយពាក្យបញ្ជាដូចឧបករណ៍កែ Postman ហើយសរសេរឡើងវិញឱ្យស្អាត៖ អថេរឯកសារមុន សញ្ញាកាត់ `###` header និង body ធម្មតា។",
  ],
  use: [
    "Use it to bulk-change hosts and headers in a .http file or just to normalise its layout.",
    "ប្រើដើម្បីប្តូរ host និង header ច្រើនក្នុងឯកសារ .http ឬគ្រាន់តែរៀបចំទម្រង់។",
  ],
  kind: "formatter",
  sensitive: true,
  options: [inputDesc("A .http / .rest file.", "ឯកសារ .http / .rest។"), opsOpt],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  samples: [
    {
      input: HTTP_BASIC,
      options: { ops: "replace-url https://api.todo.example/v1 => https://staging.todo.example/v1\nadd-header X-Env: staging" },
    },
    {
      input: HTTP_ADV,
      options: {
        ops: "set-variable baseUrl=https://orders-test.example.com/api\nremove-header X-Api-Key\nrename-item Cancel => Cancel order",
      },
    },
  ],
  limits: [
    "Comments between requests, response handler scripts (`> {% %}`) and `@prompt` / `@no-redirect` directives are not preserved by the rewrite; scripts are never executed.",
    "មតិរវាងសំណើ ស្គ្រីប response handler (`> {% %}`) និង `@prompt` / `@no-redirect` មិនត្រូវបានរក្សាក្នុងការសរសេរឡើងវិញទេ ស្គ្រីបមិនដំណើរការទេ។",
  ],
  related: ["http-file-request-runner", "http-file-to-postman-converter"],
  run: (t, o) => {
    const c = parseHttpFile(t);
    const ops = o.str("ops", "", false, null, 100_000) ?? "";
    const r = ops.trim() ? applyOps(c, ops) : { collection: c, log: ["Re-written without changes."] };
    r.collection.warnings.push(...c.warnings);
    return out(writeHttpFile(r.collection), "edited.http", "text/plain", {
      ...meta(r.collection),
      commands: r.log.length,
      note: r.log.slice(0, 4).join(" "),
    });
  },
});

T["http-file-request-runner"] = {
  nameKh: "កម្មវិធីដំណើរការសំណើពីឯកសារ HTTP",
  desc: [
    "Runs the requests of a `.http` file from your browser: `@name = value` file variables and `{{name}}` substitution, `{{login.response.body.token}}` chaining from an earlier answer, request selection and a hard request limit. A dry run shows the cURL of each request without sending anything.",
    "ដំណើរការសំណើនៃឯកសារ `.http` ពីកម្មវិធីរុករក៖ អថេរឯកសារ `@name = value` ការជំនួស `{{name}}` ការភ្ជាប់ `{{login.response.body.token}}` ពីចម្លើយមុន ការជ្រើសសំណើ និងដែនកំណត់សំណើ។ ការសាកល្បងស្ងួតបង្ហាញ cURL នៃសំណើនីមួយៗដោយមិនផ្ញើអ្វីទេ។",
  ],
  use: [
    "Use it to try a few requests of a .http file without leaving the browser; start with a dry run.",
    "ប្រើដើម្បីសាកល្បងសំណើមួយចំនួននៃឯកសារ .http ដោយមិនចាកចេញពីកម្មវិធីរុករក ចាប់ផ្តើមដោយការសាកល្បងស្ងួត។",
  ],
  kind: "network",
  sensitive: true,
  options: [
    inputDesc("A .http / .rest file.", "ឯកសារ .http / .rest។"),
    requestsOpt,
    varsOpt,
    dryRun,
    maxReq,
    timeout,
    follow,
    redactOpt,
    stopFail,
  ],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  samples: [
    { input: HTTP_BASIC, options: { dryRun: true } },
    { input: HTTP_ADV, options: { dryRun: true, requests: "Login, Cancel", variables: "apiKey=test-key", maxRequests: 5 } },
  ],
  limits: LIMIT_RUN,
  related: ["http-file-editor", "api-collection-test-runner"],
  run: makeHttpRunner(),
};

T["http-file-to-postman-converter"] = mk({
  nameKh: "កម្មវិធីបម្លែងឯកសារ HTTP ទៅ Postman",
  desc: [
    "Converts a `.http` / `.rest` file to a Postman collection: `###` titles become requests (a ` / ` in the title makes folders), file variables become collection variables, bodies, form data and `@assert` comments are kept.",
    "បម្លែងឯកសារ `.http` / `.rest` ទៅបណ្តុំ Postman៖ ចំណងជើង `###` ក្លាយជាសំណើ (` / ` ក្នុងចំណងជើងបង្កើតថត) អថេរឯកសារក្លាយជាអថេរបណ្តុំ body form data និងមតិ `@assert` ត្រូវរក្សា។",
  ],
  use: [
    "Use it to share a developer's .http file with people who use Postman.",
    "ប្រើដើម្បីចែករំលែកឯកសារ .http របស់អ្នកអភិវឌ្ឍជាមួយអ្នកប្រើ Postman។",
  ],
  kind: "converter",
  sensitive: true,
  options: [inputDesc("A .http / .rest file.", "ឯកសារ .http / .rest។"), pmVersion, maskOut],
  ui: { inputLanguage: "text", outputLanguage: "json" },
  samples: [{ input: HTTP_BASIC }, { input: HTTP_ADV, options: { postmanVersion: "2.0", maskSecrets: true } }],
  limits: [
    "Response handler scripts (`> {% %}`) are dropped; `< ./file` bodies become file references that Postman asks you to pick again.",
    "ស្គ្រីប response handler (`> {% %}`) ត្រូវលុប ហើយ body `< ./file` ក្លាយជាឯកសារយោងដែល Postman សុំឱ្យអ្នកជ្រើសម្តងទៀត។",
  ],
  related: ["postman-to-http-file-converter", "http-file-editor"],
  run: (t, o) => {
    allowOnly(["http"], t, "http", "HTTP File to Postman Converter");
    return convertText(t, "http", "postman", o);
  },
});

T["postman-to-http-file-converter"] = mk({
  nameKh: "កម្មវិធីបម្លែង Postman ទៅឯកសារ HTTP",
  desc: [
    "Converts a Postman collection to a `.http` file: folders and names become `### Folder / Request`, variables become `@name = value`, auth becomes an Authorization header, JSON, form and multipart bodies are written out.",
    "បម្លែងបណ្តុំ Postman ទៅឯកសារ `.http`៖ ថត និងឈ្មោះក្លាយជា `### Folder / Request` អថេរក្លាយជា `@name = value` auth ក្លាយជា header Authorization body JSON form និង multipart ត្រូវសរសេរចេញ។",
  ],
  use: [
    "Use it to keep requests in the repository next to the code, runnable from VS Code or JetBrains.",
    "ប្រើដើម្បីរក្សាសំណើក្នុង repository ជាមួយកូដ ដំណើរការពី VS Code ឬ JetBrains។",
  ],
  kind: "converter",
  sensitive: true,
  options: [inputDesc("A Postman collection (JSON).", "បណ្តុំ Postman (JSON)។"), maskOut, stripScripts],
  ui: { inputLanguage: "json", outputLanguage: "text" },
  samples: [{ input: PM_BASIC }, { input: PM_ADV, options: { maskSecrets: true } }],
  limits: [
    "Postman scripts cannot be expressed in a .http file and are left out (reported as a note); OAuth and digest auth are not converted.",
    "ស្គ្រីប Postman មិនអាចសរសេរក្នុងឯកសារ .http បានទេ ហើយត្រូវលុប (រាយការណ៍ជាកំណត់ចំណាំ) OAuth និង digest auth មិនត្រូវបានបម្លែងទេ។",
  ],
  related: ["http-file-to-postman-converter", "http-file-request-runner"],
  run: (t, o) => {
    allowOnly(["postman"], t, "postman", "Postman to HTTP File Converter");
    return convertText(t, "postman", "http", o);
  },
});

T["api-collection-importer"] = mk({
  nameKh: "កម្មវិធីនាំចូលបណ្តុំ API",
  desc: [
    "Reads a collection in any supported format (Postman, Insomnia v4/v5, Bruno, Thunder Client, .http, HAR), reports what was understood and what was lost, and returns it as Postman v2.1 (or any target).",
    "អានបណ្តុំក្នុងទម្រង់ណាក៏បានដែលគាំទ្រ (Postman, Insomnia v4/v5, Bruno, Thunder Client, .http, HAR) រាយការណ៍អ្វីដែលយល់ និងអ្វីដែលបាត់បង់ ហើយប្រគល់ជា Postman v2.1 (ឬគោលដៅណាក៏បាន)។",
  ],
  use: [
    "Use it as the one entry point when you do not know or care which client produced a file.",
    "ប្រើជាច្រកចូលតែមួយ នៅពេលអ្នកមិនដឹង ឬមិនខ្វល់ថាកម្មវិធីណាបង្កើតឯកសារ។",
  ],
  kind: "converter",
  sensitive: true,
  options: [
    inputDesc("A collection file (format detected automatically).", "ឯកសារបណ្តុំ (រកទម្រង់ដោយស្វ័យប្រវត្តិ)។"),
    srcFormat(),
    targetOpt("postman"),
    pmVersion,
    selectOpt("emit", ["converted", "report"], "converted", [
      "`converted` returns the converted file, `report` returns the import report with the tree.",
      "`converted` ប្រគល់ឯកសារបម្លែង `report` ប្រគល់របាយការណ៍នាំចូលជាមួយមែកធាង។",
    ]),
    maskOut,
    stripScripts,
  ],
  ui: { inputLanguage: "text", outputLanguage: "json" },
  samples: [{ input: THUNDER() }, { input: HTTP_ADV, options: { emit: "report", target: "bruno" } }],
  limits: LIMIT_SCRIPTS,
  related: ["api-collection-exporter", "api-environment-importer"],
  run: (t, o) => {
    const fmt = fmtOf(o);
    if (o.choice("emit", ["converted", "report"] as const, "converted") === "report") {
      const { collection, format } = parseCollection(t, fmt);
      const rep = describeCollection(collection, false, FORMAT_LABEL[format]);
      return out(
        `Import report\n=============\nDetected format: ${FORMAT_LABEL[format]}\n\n${rep}`,
        "import-report.txt",
        "text/plain",
        meta(collection, { format }),
      );
    }
    return convertText(t, fmt, o.choice("target", COLLECTION_FORMATS, "postman"), o);
  },
});

T["api-collection-exporter"] = mk({
  nameKh: "កម្មវិធីនាំចេញបណ្តុំ API",
  desc: [
    "Exports a collection to the format you pick (Postman 2.0/2.1, Insomnia v4/v5, Bruno bundle, Thunder Client, .http, HAR). Tokens and passwords are masked by default so the file is safe to share; scripts can be stripped.",
    "នាំចេញបណ្តុំទៅទម្រង់ដែលអ្នកជ្រើស (Postman 2.0/2.1, Insomnia v4/v5, កញ្ចប់ Bruno, Thunder Client, .http, HAR)។ token និងពាក្យសម្ងាត់ត្រូវបិទបាំងតាមលំនាំដើម ដូច្នេះឯកសារមានសុវត្ថិភាពក្នុងការចែករំលែក ស្គ្រីបអាចលុបបាន។",
  ],
  use: ["Use it as the last step before sharing a collection outside your team.", "ប្រើជាជំហានចុងក្រោយមុនចែករំលែកបណ្តុំក្រៅក្រុម។"],
  kind: "converter",
  sensitive: true,
  options: [
    inputDesc("A collection file (format detected automatically).", "ឯកសារបណ្តុំ (រកទម្រង់ដោយស្វ័យប្រវត្តិ)។"),
    srcFormat(),
    targetOpt("postman"),
    pmVersion,
    { ...maskOut, default: true },
    stripScripts,
  ],
  ui: { inputLanguage: "text", outputLanguage: "json" },
  samples: [
    { input: PM_ADV, options: { target: "bruno" } },
    { input: PM_ADV, options: { target: "har", maskSecrets: false, stripScripts: true } },
  ],
  limits: LIMIT_SCRIPTS,
  related: ["api-collection-importer", "api-environment-exporter"],
  run: (t, o) => convertText(t, fmtOf(o), o.choice("target", COLLECTION_FORMATS, "postman"), o),
});

T["api-environment-importer"] = mk({
  nameKh: "កម្មវិធីនាំចូល environment API",
  desc: [
    "Reads environments from Postman, Insomnia, Bruno, Thunder Client, `.env`, `http-client.env.json` or a plain JSON object and lists them with secrets masked; returns them as a Postman environment.",
    "អាន environment ពី Postman, Insomnia, Bruno, Thunder Client, `.env`, `http-client.env.json` ឬ JSON object ធម្មតា ហើយរាយបញ្ជីជាមួយសម្ងាត់ត្រូវបិទបាំង ប្រគល់ជា environment Postman។",
  ],
  use: [
    "Use it to bring variables from any tool into Postman, or to see what an unknown env file holds.",
    "ប្រើដើម្បីនាំអថេរពីឧបករណ៍ណាក៏បានចូល Postman ឬមើលថាឯកសារ env មិនស្គាល់មានអ្វី។",
  ],
  kind: "converter",
  sensitive: true,
  options: [
    inputDesc("An environment file in any supported format.", "ឯកសារ environment ក្នុងទម្រង់ណាក៏បានដែលគាំទ្រ។"),
    selectOpt("emit", ["converted", "report"], "converted", [
      "`converted` returns a Postman environment, `report` lists the variables.",
      "`converted` ប្រគល់ environment Postman `report` រាយអថេរ។",
    ]),
    showSecrets,
  ],
  ui: { inputLanguage: "text", outputLanguage: "json" },
  samples: [
    { input: "BASE_URL=https://dev.example.com\nAPI_KEY=abc123\n# comment\nDEBUG=true" },
    {
      input: '{"dev":{"host":"http://localhost:8080","token":"dev-t"},"prod":{"host":"https://api.example.com","token":"prod-t"}}',
      options: { emit: "report" },
    },
  ],
  limits: [
    "Insomnia private environments and Postman `initial value` vs `current value` are not distinguished; only the stored value is read.",
    "environment ឯកជនរបស់ Insomnia និង `initial value` ទល់នឹង `current value` របស់ Postman មិនត្រូវបានបែងចែកទេ អានតែតម្លៃដែលបានរក្សា។",
  ],
  related: ["api-environment-exporter", "postman-environment-viewer"],
  run: (t, o) => {
    const r = parseEnvironments(t);
    if (o.choice("emit", ["converted", "report"] as const, "converted") === "report")
      return out(envReport(r.environments, o.bool("showSecrets", false), r.format), "environment-import.txt", "text/plain", {
        environments: r.environments.length,
        variables: r.environments.reduce((n, e) => n + e.variables.length, 0),
      });
    return out(
      writeEnvironments(r.environments, "postman"),
      `${fileBase(r.environments[0].name)}.postman_environment.json`,
      "application/json",
      { environments: r.environments.length, variables: r.environments.reduce((n, e) => n + e.variables.length, 0), from: r.format },
    );
  },
});

T["api-environment-exporter"] = mk({
  nameKh: "កម្មវិធីនាំចេញ environment API",
  desc: [
    "Exports environments to Postman, Insomnia, Bruno, Thunder Client, `.env` or JSON. Secret values are masked (or omitted) by default; several environments come out as a bundle of files.",
    "នាំចេញ environment ទៅ Postman, Insomnia, Bruno, Thunder Client, `.env` ឬ JSON។ តម្លៃសម្ងាត់ត្រូវបិទបាំង (ឬលុប) តាមលំនាំដើម environment ច្រើនចេញជាកញ្ចប់ឯកសារ។",
  ],
  use: [
    "Use it to hand an environment template to teammates without the real secrets.",
    "ប្រើដើម្បីប្រគល់គំរូ environment ដល់មិត្តរួមការងារដោយគ្មានសម្ងាត់ពិត។",
  ],
  kind: "converter",
  sensitive: true,
  options: [
    inputDesc("An environment file in any supported format.", "ឯកសារ environment ក្នុងទម្រង់ណាក៏បានដែលគាំទ្រ។"),
    selectOpt("target", ENV_FORMATS, "dotenv", ["Format to write.", "ទម្រង់ត្រូវសរសេរ។"]),
    selectOpt("secrets", ["mask", "omit", "keep"], "mask", [
      "What to do with secret values: replace with `<redacted>`, remove the variables, or keep them.",
      "ធ្វើអ្វីជាមួយតម្លៃសម្ងាត់៖ ជំនួសដោយ `<redacted>` លុបអថេរ ឬរក្សា។",
    ]),
  ],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  samples: [
    { input: SAMPLE_ENV, options: { target: "dotenv" } },
    {
      input: '{"dev":{"host":"http://localhost:8080","token":"dev-t"},"prod":{"host":"https://api.example.com","token":"prod-t"}}',
      options: { target: "bruno", secrets: "keep" },
    },
  ],
  limits: [
    "A name that looks secret (token, password, key) is treated as secret even when the source did not mark it.",
    "ឈ្មោះដែលមើលទៅជាសម្ងាត់ (token password key) ត្រូវចាត់ទុកជាសម្ងាត់ ទោះប្រភពមិនបានសម្គាល់ក៏ដោយ។",
  ],
  related: ["api-environment-importer", "postman-environment-generator"],
  run: (t, o) => {
    const r = parseEnvironments(t);
    const mode = o.choice("secrets", ["mask", "omit", "keep"] as const, "mask");
    const envs: CEnvironment[] = r.environments.map((e) => ({
      name: e.name,
      variables: e.variables
        .filter((v) => mode !== "omit" || !(v.secret || isSecretName(v.key)))
        .map((v) => ({
          ...v,
          secret: v.secret || isSecretName(v.key),
          value: mode === "mask" && (v.secret || isSecretName(v.key)) && v.value && !RE_LOCAL_VAR.test(v.value) ? "<redacted>" : v.value,
        })),
    }));
    const target = o.choice("target", ENV_FORMATS, "dotenv") as EnvFormat;
    return out(writeEnvironments(envs, target), `${fileBase(envs[0].name)}.${target === "dotenv" ? "env" : "json"}`, "text/plain", {
      environments: envs.length,
      variables: envs.reduce((n, e) => n + e.variables.length, 0),
      secrets: mode,
    });
  },
});

T["api-collection-test-runner"] = {
  nameKh: "កម្មវិធីដំណើរការតេស្តបណ្តុំ API",
  desc: [
    "Runs the requests of a collection from your browser and checks simple assertion lines per request (`status == 200`, `time < 500`, `body contains ok`, `header content-type contains json`, `json $.id exists`). Scripts are shown, never executed. A dry run lists what would be sent.",
    "ដំណើរការសំណើនៃបណ្តុំពីកម្មវិធីរុករក ហើយពិនិត្យបន្ទាត់ assertion សាមញ្ញក្នុងសំណើនីមួយៗ (`status == 200`, `time < 500`, `body contains ok`, `header content-type contains json`, `json $.id exists`)។ ស្គ្រីបបង្ហាញ មិនដំណើរការទេ។ ការសាកល្បងស្ងួតរាយអ្វីដែលនឹងផ្ញើ។",
  ],
  use: [
    "Use it for a quick smoke test of an API collection; keep the request count small and start with a dry run.",
    "ប្រើសម្រាប់តេស្តរហ័សនៃបណ្តុំ API រក្សាចំនួនសំណើតិច ហើយចាប់ផ្តើមដោយការសាកល្បងស្ងួត។",
  ],
  kind: "network",
  sensitive: true,
  options: [
    inputDesc(
      "A collection in any supported format; `@assert ...` lines in a request description (Bruno `assert` blocks, Thunder tests) are its assertions.",
      "បណ្តុំក្នុងទម្រង់ណាក៏បាន បន្ទាត់ `@assert ...` ក្នុងការពិពណ៌នាសំណើ (ប្លុក `assert` របស់ Bruno តេស្ត Thunder) ជា assertion របស់វា។",
    ),
    srcFormat(),
    requestsOpt,
    {
      name: "assertions",
      type: "textarea",
      default: "",
      desc: [
        `Assertions applied to every selected request, one per line:\n${ASSERT_HELP}`,
        `Assertion ដែលអនុវត្តលើសំណើដែលបានជ្រើសទាំងអស់ មួយបន្ទាត់មួយ៖\n${ASSERT_HELP}`,
      ],
    },
    varsOpt,
    dryRun,
    maxReq,
    timeout,
    follow,
    redactOpt,
    stopFail,
  ],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  samples: [
    { input: PM_ADV, options: { dryRun: true, variables: "token=abc,password=pw" } },
    { input: HTTP_BASIC, options: { dryRun: true, assertions: "status < 400\ntime < 1000", requests: "1" } },
  ],
  limits: LIMIT_RUN,
  related: ["http-file-request-runner", "api-collection-importer"],
  run: makeTestRunner(),
};

void fnv;
void splitUrl;
void modelFromList;
void writeInsomnia5;
void writeBruno;
void writeThunder;
void detectFormat;

export const COLLECTION_TOOLS: ApiToolMap = T;
