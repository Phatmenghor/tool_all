/* API Request & Testing: LOCAL inspectors/editors for pasted JSON (history list, collection, environment, variables).
 * They store NOTHING: no localStorage, no IndexedDB, no server. Close the tab and the data is gone. */
import {
  defineTool,
  fail,
  fromBoth,
  out,
  parseJson,
  selectOpt,
  textOf,
  boolOpt,
  numOpt,
  type ApiOption,
  type ApiToolMap,
  type Pair,
} from "../core/spec";
import { toCurl, emptyRequest, type RequestSpec } from "../core/request";
import { findVariables, isSecretName, maskValue, parseVars, resolveAll, substitute, type VarMap } from "../core/vars";

const NO_STORE: Pair = [
  "Local tool: it only reads what you paste and writes the result to the output box. Nothing is saved, synced or sent anywhere; copy the result if you want to keep it.",
  "ឧបករណ៍ក្នុងម៉ាស៊ីន៖ វាអានតែអ្វីដែលអ្នកបិទភ្ជាប់ ហើយសរសេរលទ្ធផលក្នុងប្រអប់លទ្ធផល។ គ្មានអ្វីត្រូវបានរក្សាទុក ធ្វើសមកាលកម្ម ឬផ្ញើទៅកន្លែងណាទេ។ ចម្លងលទ្ធផលបើចង់រក្សា។",
];
const tips: Pair[] = [
  [
    "Do not paste production secrets: use test values. Secret-looking names are masked in reports by default.",
    "កុំបិទភ្ជាប់សម្ងាត់ production៖ ប្រើតម្លៃសាកល្បង។ ឈ្មោះដែលមើលទៅដូចសម្ងាត់ត្រូវបានលាក់ក្នុងរបាយការណ៍តាមលំនាំដើម។",
  ],
];
const jsonIn = (desc: Pair): ApiOption => ({ name: "input", type: "textarea", default: "", required: true, desc });
const redactOpt = boolOpt("redact", true);

const asObj = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const s = (v: unknown): string => (v === undefined || v === null ? "" : typeof v === "string" ? v : String(v));

// ------------------------------------------------------------------ history

interface HEntry {
  method: string;
  url: string;
  status?: number;
  timeMs?: number;
  at?: string;
  headers?: { name: string; value: string }[];
  body?: string;
}

function parseHistory(text: string): HEntry[] {
  const j = parseJson(text);
  const root = asObj(j);
  const arr: unknown[] = Array.isArray(j)
    ? j
    : Array.isArray(root?.entries)
      ? (root!.entries as unknown[])
      : Array.isArray(asObj(root?.log)?.entries)
        ? (asObj(root!.log)!.entries as unknown[])
        : [];
  if (!arr.length)
    return fail("BAD_HISTORY", [
      'Expected a JSON array of entries, {"entries": [...]} or a HAR file with entries.',
      'រំពឹងថា JSON array នៃធាតុ {"entries": [...]} ឬឯកសារ HAR ដែលមានធាតុ។',
    ]);
  if (arr.length > 5000) fail("TOO_LARGE", ["At most 5000 entries.", "អតិបរមា 5000 ធាតុ។"]);
  return arr.map((raw, i) => {
    const e = asObj(raw);
    if (!e) return fail("BAD_HISTORY", ["Entry {n} is not an object.", "ធាតុ {n} មិនមែនជាវត្ថុទេ។"], { n: i + 1 });
    const req = asObj(e.request);
    const res = asObj(e.response);
    const url = s(req?.url ?? e.url);
    const hs = Array.isArray(req?.headers)
      ? (req!.headers as { name?: unknown; value?: unknown }[]).map((h) => ({ name: s(h.name), value: s(h.value) }))
      : undefined;
    const st = Number(res?.status ?? e.status);
    const t = Number(e.timeMs ?? e.time ?? e.duration);
    const post = asObj(req?.postData);
    return {
      method: s(req?.method ?? e.method ?? "GET").toUpperCase(),
      url,
      ...(Number.isFinite(st) && s(res?.status ?? e.status) !== "" ? { status: st } : {}),
      ...(Number.isFinite(t) ? { timeMs: t } : {}),
      ...(e.startedDateTime || e.timestamp || e.at ? { at: s(e.startedDateTime ?? e.timestamp ?? e.at) } : {}),
      ...(hs ? { headers: hs } : {}),
      ...(post?.text !== undefined ? { body: s(post.text) } : e.body !== undefined ? { body: s(e.body) } : {}),
    };
  });
}

const SECRET_Q = /^(api[-_]?key|apikey|access[-_]?token|token|auth|password|passwd|secret|signature|sig|session|jwt)$/i;
function cleanUrl(url: string, redact: boolean): string {
  if (!redact) return url;
  try {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()]) if (SECRET_Q.test(k)) u.searchParams.set(k, "<redacted>");
    if (u.username || u.password) {
      u.username = "";
      u.password = "";
    }
    return decodeURIComponent(u.toString());
  } catch {
    return url;
  }
}

const HISTORY = defineTool({
  nameKh: "ប្រវត្តិសំណើ API",
  desc: [
    "Inspects a pasted request history (JSON list or HAR): filters by text, method and status class, sorts, de-duplicates and summarises counts, error rate and latency percentiles.",
    "ពិនិត្យប្រវត្តិសំណើដែលបិទភ្ជាប់ (បញ្ជី JSON ឬ HAR)៖ ត្រងតាមអត្ថបទ វិធីសាស្ត្រ និងថ្នាក់ស្ថានភាព តម្រៀប ដកស្ទួន និងសង្ខេបចំនួន អត្រាកំហុស និង percentile ពេលវេលា។",
  ],
  use: [
    "Use it to analyse a log or HAR export, find the slowest or failing calls and copy a clean list. This tool does not record your requests: it keeps no history of its own.",
    "ប្រើដើម្បីវិភាគ log ឬ HAR រកការហៅយឺតបំផុត ឬបរាជ័យ ហើយចម្លងបញ្ជីស្អាត។ ឧបករណ៍នេះមិនកត់ត្រាសំណើរបស់អ្នកទេ៖ វាមិនរក្សាប្រវត្តិផ្ទាល់ខ្លួនទេ។",
  ],
  kind: "inspector",
  sensitive: true,
  related: ["api-request-replay-tool", "api-request-collection-manager", "api-response-time-tester"],
  options: [
    jsonIn([
      'History JSON: [{"method","url","status","timeMs"}], {"entries": [...]} or a HAR file.',
      'ប្រវត្តិ JSON៖ [{"method","url","status","timeMs"}] {"entries": [...]} ឬឯកសារ HAR។',
    ]),
    { name: "filter", type: "text", default: "", desc: ["Keep entries whose URL contains this text.", "រក្សាធាតុដែល URL មានអត្ថបទនេះ។"] },
    selectOpt("methodFilter", ["any", "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"], "any", [
      "Keep only this HTTP method.",
      "រក្សាតែវិធីសាស្ត្រ HTTP នេះ។",
    ]),
    selectOpt("statusClass", ["any", "2xx", "3xx", "4xx", "5xx", "errors"], "any", [
      "Keep only this status class (`errors` = 4xx and 5xx).",
      "រក្សាតែថ្នាក់ស្ថានភាពនេះ (`errors` = 4xx និង 5xx)។",
    ]),
    selectOpt("sortBy", ["none", "slowest", "fastest", "url"], "none", ["Sort order of the listed entries.", "លំដាប់តម្រៀបនៃធាតុដែលបានរាយ។"]),
    boolOpt("dedupe", false, ["Collapse entries with the same method and URL.", "បង្រួមធាតុដែលមានវិធីសាស្ត្រ និង URL ដូចគ្នា។"]),
    boolOpt("asCurl", false, ["Append a cURL command for each listed entry.", "បន្ថែមពាក្យបញ្ជា cURL សម្រាប់ធាតុនីមួយៗដែលបានរាយ។"]),
    numOpt("limit", 50, 1, 500, ["Maximum entries listed.", "ចំនួនធាតុអតិបរមាដែលបានរាយ។"]),
    redactOpt,
  ],
  samples: [
    {
      input: JSON.stringify([
        { method: "GET", url: "https://api.example.com/users?page=1", status: 200, timeMs: 120 },
        { method: "POST", url: "https://api.example.com/users", status: 201, timeMs: 340 },
        { method: "GET", url: "https://api.example.com/users/9?api_key=abc", status: 404, timeMs: 90 },
      ]),
    },
    {
      input: JSON.stringify({
        log: {
          entries: [
            {
              startedDateTime: "2026-01-01T10:00:00Z",
              time: 800,
              request: { method: "GET", url: "https://a.example.com/x", headers: [{ name: "Accept", value: "application/json" }] },
              response: { status: 500 },
            },
            { time: 50, request: { method: "GET", url: "https://a.example.com/x" }, response: { status: 200 } },
            { time: 60, request: { method: "GET", url: "https://a.example.com/x" }, response: { status: 200 } },
          ],
        },
      }),
      options: { dedupe: true, sortBy: "slowest", asCurl: true },
    },
  ],
  limits: NO_STORE,
  tips,
  ui: { inputLanguage: "json", outputLanguage: "text" },
  run: fromBoth((text, opts) => {
    let list = parseHistory(textOf(text, opts));
    const total = list.length;
    const f = (opts.str("filter", "", false, null, 500) ?? "").toLowerCase();
    if (f) list = list.filter((e) => e.url.toLowerCase().includes(f));
    const m = opts.str("methodFilter", "any") ?? "any";
    if (m !== "any") list = list.filter((e) => e.method === m);
    const sc = opts.str("statusClass", "any") ?? "any";
    if (sc !== "any")
      list = list.filter(
        (e) => e.status !== undefined && (sc === "errors" ? e.status >= 400 : Math.floor(e.status / 100) === Number(sc[0])),
      );
    if (opts.bool("dedupe", false)) {
      const seen = new Set<string>();
      list = list.filter((e) => (seen.has(`${e.method} ${e.url}`) ? false : (seen.add(`${e.method} ${e.url}`), true)));
    }
    const sort = opts.str("sortBy", "none") ?? "none";
    if (sort === "slowest") list.sort((a, b) => (b.timeMs ?? -1) - (a.timeMs ?? -1));
    else if (sort === "fastest") list.sort((a, b) => (a.timeMs ?? 1e12) - (b.timeMs ?? 1e12));
    else if (sort === "url") list.sort((a, b) => a.url.localeCompare(b.url));
    const redact = opts.bool("redact", true);
    const times = list
      .map((e) => e.timeMs)
      .filter((x): x is number => x !== undefined)
      .sort((a, b) => a - b);
    const byClass = new Map<string, number>();
    const byMethod = new Map<string, number>();
    for (const e of list) {
      byMethod.set(e.method, (byMethod.get(e.method) ?? 0) + 1);
      const c = e.status === undefined ? "no status" : `${Math.floor(e.status / 100)}xx`;
      byClass.set(c, (byClass.get(c) ?? 0) + 1);
    }
    const errs = list.filter((e) => e.status !== undefined && e.status >= 400).length;
    const pct = (p: number) => times[Math.min(times.length - 1, Math.ceil((p / 100) * times.length) - 1)];
    const lines = [
      `Entries: ${list.length} of ${total} after filters. This tool keeps no history: the list exists only in this run.`,
      `Methods: ${[...byMethod].map(([k, v]) => `${k} ${v}`).join(", ") || "-"}   Status: ${[...byClass].map(([k, v]) => `${k} ${v}`).join(", ") || "-"}`,
      `Error rate (4xx/5xx): ${list.length ? ((errs / list.length) * 100).toFixed(1) : "0"}%`,
      times.length
        ? `Time (ms, as recorded): min ${times[0]}, avg ${(times.reduce((a, b) => a + b, 0) / times.length).toFixed(0)}, p50 ${pct(50)}, p95 ${pct(95)}, max ${times[times.length - 1]}`
        : "No timing data in the entries.",
      "",
    ];
    const lim = opts.int("limit", 50, 1, 500);
    list.slice(0, lim).forEach((e, i) => {
      lines.push(
        `${String(i + 1).padStart(3)}  ${e.method.padEnd(7)} ${String(e.status ?? "-").padEnd(4)} ${String(e.timeMs ?? "-").padStart(6)} ms  ${cleanUrl(e.url, redact)}`,
      );
      if (opts.bool("asCurl", false)) {
        const spec: RequestSpec = {
          ...emptyRequest(),
          method: e.method,
          url: cleanUrl(e.url, redact),
          headers: e.headers ?? [],
          ...(e.body ? { body: { kind: "raw" as const, text: e.body } } : {}),
        };
        lines.push(`     ${toCurl(spec, { redact })}`);
      }
    });
    if (list.length > lim) lines.push(`... ${list.length - lim} more not listed (raise limit)`);
    return out(lines.join("\n") + "\n", "history-report.txt", "text/plain", { entries: list.length, total, errorCount: errs });
  }),
});

// ------------------------------------------------------------------ collection

interface CNode {
  name: string;
  request?: { method: string; url: string; headers: { name: string; value: string }[]; body?: string };
  items?: CNode[];
}
interface Coll {
  name: string;
  variables: Record<string, string>;
  items: CNode[];
}

function nodeFrom(raw: unknown, depth: number): CNode {
  const o = asObj(raw);
  if (!o || depth > 16) return fail("BAD_COLLECTION", ["Invalid or too deeply nested item.", "ធាតុមិនត្រឹមត្រូវ ឬជាន់គ្នាជ្រៅពេក។"]);
  const name = s(o.name || "Unnamed");
  const kids = o.items ?? o.item;
  if (Array.isArray(kids)) return { name, items: kids.map((k) => nodeFrom(k, depth + 1)) };
  const r = asObj(o.request);
  if (!r) return { name, items: [] };
  const urlRaw = typeof r.url === "string" ? r.url : s(asObj(r.url)?.raw);
  const hs = (Array.isArray(r.headers) ? r.headers : Array.isArray(r.header) ? r.header : []) as {
    name?: unknown;
    key?: unknown;
    value?: unknown;
  }[];
  const headers = hs.map((h) => ({ name: s(h.name ?? h.key), value: s(h.value) }));
  const body = typeof r.body === "string" ? r.body : r.body && typeof r.body === "object" ? s(asObj(r.body)!.raw) : undefined;
  return { name, request: { method: s(r.method || "GET").toUpperCase(), url: urlRaw, headers, ...(body ? { body } : {}) } };
}

function parseCollection(text: string): Coll {
  const o = asObj(parseJson(text));
  if (!o) return fail("BAD_COLLECTION", ["The collection must be a JSON object.", "បណ្តុំត្រូវតែជា JSON object។"]);
  const info = asObj(o.info);
  const kids = o.items ?? o.item;
  if (!Array.isArray(kids))
    return fail("BAD_COLLECTION", [
      'The collection needs an "items" (or Postman "item") array.',
      'បណ្តុំត្រូវការ "items" (ឬ "item" របស់ Postman) array។',
    ]);
  const vars: Record<string, string> = Object.create(null) as Record<string, string>;
  const v = o.variables ?? o.variable;
  if (Array.isArray(v)) for (const x of v as { key?: unknown; name?: unknown; value?: unknown }[]) vars[s(x.key ?? x.name)] = s(x.value);
  else if (asObj(v)) for (const [k, val] of Object.entries(asObj(v)!)) vars[k] = s(val);
  return { name: s(o.name ?? info?.name ?? "Collection"), variables: vars, items: kids.map((k) => nodeFrom(k, 0)) };
}

function walkNodes(items: CNode[], fn: (n: CNode, path: string) => void, prefix = ""): void {
  for (const n of items) {
    const p = prefix ? `${prefix}/${n.name}` : n.name;
    fn(n, p);
    if (n.items) walkNodes(n.items, fn, p);
  }
}

function findParent(items: CNode[], path: string): { list: CNode[]; index: number } | null {
  const parts = path
    .split("/")
    .map((x) => x.trim())
    .filter(Boolean);
  let list = items;
  for (let i = 0; i < parts.length; i++) {
    const idx = list.findIndex((n) => n.name === parts[i]);
    if (idx < 0) return null;
    if (i === parts.length - 1) return { list, index: idx };
    if (!list[idx].items) return null;
    list = list[idx].items!;
  }
  return null;
}

const toOut = (c: Coll): string => JSON.stringify({ name: c.name, variables: { ...c.variables }, items: c.items }, null, 2);

const COLLECTION = defineTool({
  nameKh: "កម្មវិធីគ្រប់គ្រងបណ្តុំសំណើ API",
  desc: [
    "Inspects and edits a pasted request collection (simple JSON or a Postman-style file): list, validate, add, remove, rename, sort, flatten and export every request as cURL.",
    "ពិនិត្យ និងកែសម្រួលបណ្តុំសំណើដែលបិទភ្ជាប់ (JSON សាមញ្ញ ឬឯកសារស្ទីល Postman)៖ រាយ ផ្ទៀងផ្ទាត់ បន្ថែម លុប ប្តូរឈ្មោះ តម្រៀប ពង្រាប និងនាំចេញសំណើទាំងអស់ជា cURL។",
  ],
  use: [
    "Use it to tidy or audit a collection before sharing it. It edits the pasted text and prints the new JSON: nothing is stored in this tool.",
    "ប្រើដើម្បីរៀបចំ ឬត្រួតពិនិត្យបណ្តុំមុនចែករំលែក។ វាកែអត្ថបទដែលបិទភ្ជាប់ ហើយបោះពុម្ព JSON ថ្មី៖ គ្មានអ្វីត្រូវបានរក្សាទុកក្នុងឧបករណ៍នេះទេ។",
  ],
  kind: "inspector",
  sensitive: true,
  related: ["api-environment-manager", "api-request-history", "api-variable-manager"],
  options: [
    jsonIn([
      'Collection JSON: {"name","variables":{},"items":[{"name","request":{"method","url","headers":[{"name","value"}],"body"}} or folders {"name","items":[...]}]} or Postman "item".',
      'JSON បណ្តុំ៖ {"name","variables":{},"items":[...]} ឬ "item" របស់ Postman។',
    ]),
    selectOpt("action", ["inspect", "validate", "add", "remove", "rename", "sort", "flatten", "export-curl"], "inspect", [
      "What to do with the collection.",
      "អ្វីដែលត្រូវធ្វើជាមួយបណ្តុំ។",
    ]),
    {
      name: "path",
      type: "text",
      default: "",
      desc: [
        "Item path such as `Users/Create user` (the folder for `add`, the item for `remove` and `rename`).",
        "ផ្លូវធាតុដូចជា `Users/Create user` (ថតសម្រាប់ `add` ធាតុសម្រាប់ `remove` និង `rename`)។",
      ],
    },
    {
      name: "name",
      type: "text",
      default: "",
      desc: ["New name for `rename`, or the name of the request for `add`.", "ឈ្មោះថ្មីសម្រាប់ `rename` ឬឈ្មោះសំណើសម្រាប់ `add`។"],
    },
    {
      name: "request",
      type: "textarea",
      default: "",
      required: false,
      desc: [
        'For `add`: the request as JSON {"method","url","headers":{},"body"}.',
        'សម្រាប់ `add`៖ សំណើជា JSON {"method","url","headers":{},"body"}។',
      ],
    },
    redactOpt,
  ],
  samples: [
    {
      input: JSON.stringify({
        name: "Demo",
        variables: { host: "api.example.com", apiToken: "abc" },
        items: [
          { name: "Users", items: [{ name: "List", request: { method: "GET", url: "https://{{host}}/users" } }] },
          { name: "Health", request: { method: "GET", url: "https://{{host}}/health" } },
        ],
      }),
    },
    {
      input: JSON.stringify({
        name: "Demo",
        items: [{ name: "Users", items: [{ name: "List", request: { method: "GET", url: "https://api.example.com/users" } }] }],
      }),
      options: {
        action: "add",
        path: "Users",
        name: "Create",
        request:
          '{"method":"POST","url":"https://api.example.com/users","headers":{"Content-Type":"application/json"},"body":"{\\"n\\":1}"}',
      },
    },
  ],
  limits: NO_STORE,
  tips,
  ui: { inputLanguage: "json", outputLanguage: "json" },
  run: fromBoth((text, opts) => {
    const c = parseCollection(textOf(text, opts));
    const action = opts.str("action", "inspect") ?? "inspect";
    const redact = opts.bool("redact", true);
    const reqs: { path: string; node: CNode }[] = [];
    let folders = 0;
    walkNodes(c.items, (n, p) => (n.request ? reqs.push({ path: p, node: n }) : folders++));
    if (reqs.length > 5000) fail("TOO_LARGE", ["At most 5000 requests.", "អតិបរមា 5000 សំណើ។"]);
    const head = [
      `Collection "${c.name}": ${reqs.length} request(s), ${folders} folder(s), ${Object.keys(c.variables).length} variable(s)`,
    ];
    if (action === "inspect") {
      const lines = [
        ...head,
        "",
        ...reqs.map((r) => `${r.node.request!.method.padEnd(7)} ${r.path}  ${r.node.request!.url}`),
        "",
        `Variables: ${
          Object.entries(c.variables)
            .map(([k, v]) => `${k}=${isSecretName(k) && redact ? maskValue(v) : v}`)
            .join(", ") || "(none)"
        }`,
      ];
      return out(lines.join("\n") + "\n", "collection-report.txt", "text/plain", { requests: reqs.length, folders });
    }
    if (action === "validate") {
      const issues: string[] = [];
      const names = new Map<string, number>();
      for (const r of reqs) {
        const q = r.node.request!;
        names.set(r.path, (names.get(r.path) ?? 0) + 1);
        if (!q.url) issues.push(`${r.path}: empty URL`);
        if (!/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(q.method)) issues.push(`${r.path}: unusual method ${q.method}`);
        if (/^https?:\/\/[^/]*@/.test(q.url)) issues.push(`${r.path}: credentials in the URL`);
        for (const h of q.headers)
          if (/^(authorization|x-api-key|cookie)$/i.test(h.name) && h.value && !/\{\{/.test(h.value))
            issues.push(`${r.path}: literal secret in header ${h.name} (use a {{variable}})`);
        for (const v of findVariables(`${q.url}\n${q.headers.map((h) => h.value).join("\n")}\n${q.body ?? ""}`))
          if (!(v in c.variables))
            issues.push(`${r.path}: variable {{${v}}} is not defined in the collection (it may come from an environment)`);
        if (["GET", "HEAD"].includes(q.method) && q.body) issues.push(`${r.path}: ${q.method} with a body`);
      }
      for (const [p, n] of names) if (n > 1) issues.push(`${p}: duplicate name (${n} times)`);
      return out(
        [...head, "", issues.length ? `${issues.length} issue(s):` : "No issues found.", ...issues].join("\n") + "\n",
        "collection-validation.txt",
        "text/plain",
        { issues: issues.length, valid: issues.length === 0 },
      );
    }
    if (action === "export-curl") {
      const lines = [...head, ""];
      for (const r of reqs) {
        const q = r.node.request!;
        const spec: RequestSpec = {
          ...emptyRequest(),
          method: q.method,
          url: substitute(q.url, new Map(Object.entries(c.variables))).text,
          headers: q.headers,
          ...(q.body ? { body: { kind: /^\s*[[{]/.test(q.body) ? ("json" as const) : ("raw" as const), text: q.body } } : {}),
        };
        lines.push(`# ${r.path}`, toCurl(spec, { redact, multiline: true, flags: "long" }), "");
      }
      return out(lines.join("\n"), "collection-curl.sh", "text/plain", { requests: reqs.length });
    }
    const path = opts.str("path", "", false, null, 500) ?? "";
    const name = opts.str("name", "", false, null, 200) ?? "";
    let note = "";
    if (action === "sort") {
      const sortRec = (l: CNode[]) => {
        l.sort((a, b) => Number(!!a.request) - Number(!!b.request) || a.name.localeCompare(b.name));
        l.forEach((n) => n.items && sortRec(n.items));
      };
      sortRec(c.items);
      note = "Folders first, then requests, alphabetically.";
    } else if (action === "flatten") {
      c.items = reqs.map((r) => ({ ...r.node, name: r.path }));
      note = "All folders removed; the folder path became part of each name.";
    } else if (action === "remove" || action === "rename") {
      const p = findParent(c.items, path);
      if (!p) fail("NOT_FOUND", ["Item not found: {path}.", "រកមិនឃើញធាតុ៖ {path}។"], { path: path.slice(0, 80) });
      if (action === "remove") {
        const [gone] = p!.list.splice(p!.index, 1);
        note = `Removed "${gone.name}".`;
      } else {
        if (!name) fail("MISSING_OPTION", ["`name` is required for rename.", "ត្រូវការ `name` សម្រាប់ប្តូរឈ្មោះ។"]);
        note = `Renamed "${p!.list[p!.index].name}" to "${name}".`;
        p!.list[p!.index].name = name;
      }
    } else if (action === "add") {
      if (!name) fail("MISSING_OPTION", ["`name` is required for add.", "ត្រូវការ `name` សម្រាប់បន្ថែម។"]);
      const r = asObj(parseJson(opts.str("request", "", false, null, 200_000) || "{}"));
      if (!r?.url)
        fail("MISSING_OPTION", ['`request` must be JSON with at least a "url".', '`request` ត្រូវតែជា JSON ដែលមានយ៉ាងហោចណាស់ "url"។']);
      const hs = asObj(r!.headers) ? Object.entries(asObj(r!.headers)!).map(([k, v]) => ({ name: k, value: s(v) })) : [];
      const node: CNode = {
        name,
        request: { method: s(r!.method || "GET").toUpperCase(), url: s(r!.url), headers: hs, ...(r!.body ? { body: s(r!.body) } : {}) },
      };
      let target = c.items;
      if (path) {
        const p = findParent(c.items, path);
        if (!p || !p.list[p.index].items)
          fail("NOT_FOUND", ["Folder not found: {path}.", "រកមិនឃើញថត៖ {path}។"], { path: path.slice(0, 80) });
        target = p!.list[p!.index].items!;
      }
      target.push(node);
      note = `Added "${name}"${path ? ` to ${path}` : ""}.`;
    }
    return out(`${head[0]}\n${note}\n\n${toOut(c)}\n`, "collection.json", "application/json", { action });
  }),
});

// ------------------------------------------------------------------ environment

interface EnvVar {
  key: string;
  value: string;
  enabled: boolean;
  secret: boolean;
}
interface Env {
  name: string;
  vars: EnvVar[];
}

function parseEnvs(text: string): Env[] {
  const j = parseJson(text);
  const list = Array.isArray(j) ? j : [j];
  return list.map((raw, i) => {
    const o = asObj(raw);
    if (!o) return fail("BAD_ENV", ["Environment {n} is not an object.", "បរិស្ថាន {n} មិនមែនជាវត្ថុទេ។"], { n: i + 1 });
    const v = o.values ?? o.variables ?? o.vars ?? o.env ?? o;
    const vars: EnvVar[] = [];
    if (Array.isArray(v))
      for (const x of v as Record<string, unknown>[])
        vars.push({
          key: s(x.key ?? x.name),
          value: s(x.value),
          enabled: x.enabled !== false,
          secret: x.type === "secret" || isSecretName(s(x.key ?? x.name)),
        });
    else {
      for (const [k, val] of Object.entries(asObj(v) ?? {}))
        if (!["name", "id", "_postman_variable_scope"].includes(k) || v !== o)
          vars.push({ key: k, value: s(val), enabled: true, secret: isSecretName(k) });
    }
    return { name: s(o.name ?? `environment ${i + 1}`), vars };
  });
}

const dotenv = (e: Env, mask: boolean): string =>
  e.vars
    .filter((v) => v.enabled)
    .map((v) => `${v.key}=${JSON.stringify(mask && v.secret ? maskValue(v.value) : v.value)}`)
    .join("\n");

const ENVIRONMENT = defineTool({
  nameKh: "កម្មវិធីគ្រប់គ្រងបរិស្ថាន API",
  desc: [
    "Inspects pasted environments (plain JSON, Postman environment or a list): audits names and secrets, diffs two environments, merges them, checks a template for missing variables and exports .env, JSON or Postman.",
    "ពិនិត្យបរិស្ថានដែលបិទភ្ជាប់ (JSON ធម្មតា បរិស្ថាន Postman ឬបញ្ជី)៖ ត្រួតពិនិត្យឈ្មោះ និងសម្ងាត់ ប្រៀបធៀបពីរ បញ្ចូលគ្នា ពិនិត្យ template រកអថេរបាត់ និងនាំចេញ .env JSON ឬ Postman។",
  ],
  use: [
    "Use it to compare dev, staging and production variable sets, or to prepare an environment file without leaking secrets. Nothing is stored.",
    "ប្រើដើម្បីប្រៀបធៀបសំណុំអថេរ dev staging និង production ឬរៀបចំឯកសារបរិស្ថានដោយមិនលេចធ្លាយសម្ងាត់។ គ្មានអ្វីត្រូវបានរក្សាទុកទេ។",
  ],
  kind: "inspector",
  sensitive: true,
  related: ["api-variable-manager", "api-request-collection-manager", "api-request-chain-builder"],
  options: [
    jsonIn([
      'Environment JSON: {"name","values":{"host":"..."}} or Postman {"values":[{"key","value","enabled"}]}.',
      'JSON បរិស្ថាន៖ {"name","values":{"host":"..."}} ឬ Postman {"values":[{"key","value","enabled"}]}។',
    ]),
    selectOpt("action", ["inspect", "audit", "diff", "merge", "check", "export-dotenv", "export-json", "export-postman"], "inspect", [
      "What to do (diff and merge use the second environment).",
      "អ្វីដែលត្រូវធ្វើ (diff និង merge ប្រើបរិស្ថានទីពីរ)។",
    ]),
    {
      name: "other",
      type: "textarea",
      default: "",
      required: false,
      desc: [
        "Second environment for `diff` and `merge` (its values win in a merge).",
        "បរិស្ថានទីពីរសម្រាប់ `diff` និង `merge` (តម្លៃរបស់វាឈ្នះក្នុងការបញ្ចូលគ្នា)។",
      ],
    },
    {
      name: "template",
      type: "textarea",
      default: "",
      required: false,
      desc: [
        "For `check`: a request or URL text with {{variables}} to test against the environment.",
        "សម្រាប់ `check`៖ អត្ថបទសំណើ ឬ URL ដែលមាន {{អថេរ}} ដើម្បីសាកល្បងធៀបនឹងបរិស្ថាន។",
      ],
    },
    redactOpt,
  ],
  samples: [
    {
      input: JSON.stringify({ name: "staging", values: { baseUrl: "https://staging.example.com", apiToken: "tok_123456", timeout: "30" } }),
    },
    {
      input: JSON.stringify({
        name: "dev",
        values: [
          { key: "baseUrl", value: "http://localhost:8080", enabled: true },
          { key: "password", value: "pw", enabled: true },
          { key: "debug", value: "1", enabled: false },
        ],
      }),
      options: {
        action: "diff",
        other: JSON.stringify({ name: "prod", values: { baseUrl: "https://api.example.com", password: "x", region: "eu" } }),
      },
    },
  ],
  limits: NO_STORE,
  tips,
  ui: { inputLanguage: "json", outputLanguage: "text" },
  run: fromBoth((text, opts) => {
    const envs = parseEnvs(textOf(text, opts));
    const e = envs[0];
    const action = opts.str("action", "inspect") ?? "inspect";
    const redact = opts.bool("redact", true);
    const vmap = (x: Env): VarMap => new Map(x.vars.filter((v) => v.enabled).map((v) => [v.key, v.value]));
    const second = (): Env => parseEnvs(textOf("", opts, "other"))[0];
    const mask = (v: EnvVar) => (redact && v.secret ? maskValue(v.value) : v.value);
    if (action === "inspect") {
      const lines = [
        `Environment "${e.name}": ${e.vars.length} variable(s), ${e.vars.filter((v) => v.secret).length} secret-looking`,
        "",
        ...e.vars.map(
          (v) => `${v.enabled ? " " : "-"} ${v.key} = ${mask(v)}${v.secret ? "   [secret]" : ""}${v.enabled ? "" : "   (disabled)"}`,
        ),
      ];
      return out(lines.join("\n") + "\n", "environment-report.txt", "text/plain", { variables: e.vars.length });
    }
    if (action === "audit") {
      const issues: string[] = [];
      const seen = new Set<string>();
      for (const v of e.vars) {
        if (!/^[A-Za-z_][\w.-]{0,63}$/.test(v.key)) issues.push(`${v.key || "(empty)"}: invalid variable name`);
        if (seen.has(v.key)) issues.push(`${v.key}: defined more than once`);
        seen.add(v.key);
        if (v.value === "" && v.enabled) issues.push(`${v.key}: empty value`);
        if (v.secret && v.value && !/^\{\{.*\}\}$/.test(v.value))
          issues.push(`${v.key}: a secret stored in plain text (keep it out of shared files)`);
        if (/^http:\/\//i.test(v.value) && !/localhost|127\.0\.0\.1/.test(v.value)) issues.push(`${v.key}: plain http URL`);
      }
      const r = resolveAll(vmap(e));
      for (const c of r.cycles) issues.push(`reference cycle: ${c}`);
      for (const [k, miss] of r.unresolved) issues.push(`${k}: references undefined ${miss.join(", ")}`);
      return out(
        [`Environment "${e.name}" audit`, issues.length ? `${issues.length} issue(s):` : "No issues found.", ...issues].join("\n") + "\n",
        "environment-audit.txt",
        "text/plain",
        { issues: issues.length },
      );
    }
    if (action === "diff" || action === "merge") {
      const o = second();
      const a = new Map(e.vars.map((v) => [v.key, v]));
      const b = new Map(o.vars.map((v) => [v.key, v]));
      if (action === "diff") {
        const lines = [`Diff "${e.name}" -> "${o.name}"`];
        for (const k of new Set([...a.keys(), ...b.keys()])) {
          const x = a.get(k);
          const y = b.get(k);
          if (!x) lines.push(`+ ${k} = ${mask(y!)}`);
          else if (!y) lines.push(`- ${k}`);
          else if (x.value !== y.value) lines.push(`~ ${k}: ${mask(x)}  ->  ${mask(y)}`);
        }
        if (lines.length === 1) lines.push("The environments have the same variables and values.");
        return out(lines.join("\n") + "\n", "environment-diff.txt", "text/plain", { differences: lines.length - 1 });
      }
      const merged = new Map([...a, ...b]);
      const vals = Object.fromEntries(
        [...merged].filter(([, v]) => v.enabled).map(([k, v]) => [k, redact && v.secret ? maskValue(v.value) : v.value]),
      );
      return out(
        JSON.stringify({ name: `${e.name}+${o.name}`, values: vals }, null, 2) + "\n",
        "environment-merged.json",
        "application/json",
        { variables: merged.size },
      );
    }
    if (action === "check") {
      const tpl = opts.str("template", "", false, null, 200_000) ?? "";
      if (!tpl.trim()) fail("MISSING_OPTION", ["`template` is required for check.", "ត្រូវការ `template` សម្រាប់ពិនិត្យ។"]);
      const r = substitute(tpl, vmap(e));
      const unused = e.vars.filter((v) => v.enabled && !r.used.includes(v.key)).map((v) => v.key);
      const lines = [
        `Used: ${r.used.join(", ") || "-"}`,
        `UNDEFINED: ${r.undefinedNames.join(", ") || "none"}`,
        `Unused in this template: ${unused.join(", ") || "none"}`,
        "",
        "Resolved text:",
        redact
          ? r.text
              .split("\n")
              .map((l) => (/authorization|cookie|api[-_]?key/i.test(l) ? l.replace(/:.*/, ": <redacted>") : l))
              .join("\n")
          : r.text,
      ];
      return out(lines.join("\n") + "\n", "environment-check.txt", "text/plain", { undefinedCount: r.undefinedNames.length });
    }
    if (action === "export-dotenv") return out(dotenv(e, redact) + "\n", ".env.example", "text/plain", { variables: e.vars.length });
    if (action === "export-json")
      return out(
        JSON.stringify(
          { name: e.name, values: Object.fromEntries(e.vars.filter((v) => v.enabled).map((v) => [v.key, mask(v)])) },
          null,
          2,
        ) + "\n",
        "environment.json",
        "application/json",
        { variables: e.vars.length },
      );
    return out(
      JSON.stringify(
        {
          name: e.name,
          values: e.vars.map((v) => ({ key: v.key, value: mask(v), enabled: v.enabled, type: v.secret ? "secret" : "default" })),
          _postman_variable_scope: "environment",
        },
        null,
        2,
      ) + "\n",
      "environment.postman.json",
      "application/json",
      { variables: e.vars.length },
    );
  }),
});

// ------------------------------------------------------------------ variables

const VARIABLES = defineTool({
  nameKh: "កម្មវិធីគ្រប់គ្រងអថេរ API",
  desc: [
    "Resolves {{variable}} placeholders in a template from `name=value` lines or JSON, supports variables that reference other variables, and reports undefined, unused and cyclic ones with secrets masked.",
    "ដោះស្រាយ placeholder {{អថេរ}} ក្នុង template ពីបន្ទាត់ `name=value` ឬ JSON គាំទ្រអថេរដែលយោងអថេរផ្សេងទៀត ហើយរាយការណ៍អថេរមិនបានកំណត់ មិនប្រើ និងវដ្ត ដោយលាក់សម្ងាត់។",
  ],
  use: [
    "Use it to test how a URL, header or body template expands before putting it in a request or collection. Values live only in this run.",
    "ប្រើដើម្បីសាកល្បងរបៀបដែល template URL ក្បាល ឬខ្លឹមសារពង្រីក មុនដាក់ក្នុងសំណើ ឬបណ្តុំ។ តម្លៃស្ថិតតែក្នុងការដំណើរការនេះ។",
  ],
  kind: "inspector",
  sensitive: true,
  related: ["api-environment-manager", "api-request-collection-manager", "http-request-builder"],
  options: [
    {
      name: "input",
      type: "textarea",
      default: "",
      required: true,
      desc: [
        "The template text containing {{variables}} (a URL, headers, a JSON body, a whole request).",
        "អត្ថបទ template ដែលមាន {{អថេរ}} (URL ក្បាល ខ្លឹមសារ JSON ឬសំណើទាំងមូល)។",
      ],
    },
    {
      name: "variables",
      type: "textarea",
      default: "",
      required: false,
      desc: [
        "Variable values: `name=value` per line or a JSON object (a value may use {{other}}).",
        "តម្លៃអថេរ៖ `name=value` មួយបន្ទាត់ ឬ JSON object (តម្លៃអាចប្រើ {{other}})។",
      ],
    },
    boolOpt("maskSecrets", true, [
      "Mask the values of secret-looking variables (token, password, key...) in the resolved text and the report.",
      "លាក់តម្លៃអថេរដែលមើលទៅដូចសម្ងាត់ (token password key...) ក្នុងអត្ថបទដែលបានដោះស្រាយ និងរបាយការណ៍។",
    ]),
  ],
  samples: [
    {
      input: "GET {{baseUrl}}/users/{{userId}}\nAuthorization: Bearer {{apiToken}}",
      options: { variables: "baseUrl=https://api.example.com\nuserId=42\napiToken=tok_abcdef123456" },
    },
    {
      input: '{"url":"{{api}}/orders","note":"{{missing}}"}',
      options: {
        variables: '{"host":"api.example.com","api":"https://{{host}}/v2","unusedVar":"x","loopA":"{{loopB}}","loopB":"{{loopA}}"}',
      },
    },
  ],
  limits: NO_STORE,
  tips,
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, opts) => {
    const tpl = textOf(text, opts);
    const vars = parseVars(opts.str("variables", "", false, null, 500_000) ?? "");
    const mask = opts.bool("maskSecrets", true);
    const r = resolveAll(vars);
    const sub = substitute(tpl, r.resolved);
    const unused = [...vars.keys()].filter((k) => !sub.used.includes(k));
    let shown = sub.text;
    if (mask)
      for (const k of sub.used) {
        const v = r.resolved.get(k) ?? "";
        if (isSecretName(k) && v.length >= 4) shown = shown.split(v).join(maskValue(v));
      }
    const lines = [
      "Resolved text:",
      shown,
      "",
      `Used: ${sub.used.join(", ") || "-"}`,
      `UNDEFINED: ${sub.undefinedNames.join(", ") || "none"}`,
      `Defined but unused: ${unused.join(", ") || "none"}`,
      ...(r.cycles.length ? ["", `Reference cycles: ${r.cycles.join("; ")}`] : []),
      ...[...r.unresolved].map(([k, miss]) => `Variable ${k} references undefined: ${miss.join(", ")}`),
      "",
      "Variables (nothing is stored):",
      ...[...vars].map(([k, v]) => `  ${k} = ${mask && isSecretName(k) ? maskValue(v) : v}`),
    ];
    return out(lines.join("\n") + "\n", "variables-report.txt", "text/plain", {
      used: sub.used.length,
      undefinedCount: sub.undefinedNames.length,
      cycles: r.cycles.length,
    });
  }),
});

export const LOCAL_TOOLS: ApiToolMap = {
  "api-request-history": HISTORY,
  "api-request-collection-manager": COLLECTION,
  "api-environment-manager": ENVIRONMENT,
  "api-variable-manager": VARIABLES,
};
