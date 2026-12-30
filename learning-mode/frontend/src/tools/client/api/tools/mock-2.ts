/* API Tools: mock API and test data tools (part 2): webhook, auth, CRUD, pagination, errors, simulators, headers, templating, schema data, datasets. */
import { pick } from "../core/spec";
import { ar, bo, box, nu, pretty, se, tx, parseDoc, type Obj } from "../core/an-kit";
import { csvCell, sqlIdent, sqlStr } from "../core/codeesc";
import { Faker, Rng, genFromSchema, isObj, parseQueryString, renderTemplate, resolveRef, safeKey } from "../core/mockdata";
import { DEFAULT_FIELDS, makeRows, parseFields, validateAgainst } from "../core/mockfields";
import { reasonOf, routeRegex, simulate, formatSim, type MockDef, type MockRoute } from "../core/mockgen";
import {
  arrivals,
  parseWeights,
  sampleLatency,
  simulateRateLimit,
  simulateTimeouts,
  stats,
  statusSequence,
  type LatencyModel,
  type LimitAlgo,
} from "../core/mocksim";
import {
  LIST_SAMPLE,
  OPENAPI_SAMPLE,
  exampleRequestBody,
  concretePath,
  exampleResponse,
  parseEndpoints,
  serverUrlOf,
} from "../core/mockspec";
import { emptyRequest, parseHttpMessage, setHeader, toCurl, toRawHttp, shq } from "../core/request";
import { hmacSign } from "../core/signing";
import { fail, fromBoth, fromForm, fromText, jsonOut, out, defineTool, type ApiToolMap } from "../core/spec";
import { table } from "./http-common";
import {
  NOT_HOSTED,
  countOpt,
  defFromInput,
  delayOpt,
  localeOpt,
  locOf,
  parseHeaderLines,
  rawResponse,
  seedOf,
  seedOpt,
  serverCode,
} from "./mock-common";

const FIELDS_BOX = box(
  "Fields, one per line or comma separated: name:kind or name:kind(args), for example age:int(18,60). Empty = a sample user.",
  "វាល មួយបន្ទាត់ក្នុងមួយ ឬបំបែកដោយក្បៀស៖ name:kind ឬ name:kind(args) ឧទាហរណ៍ age:int(18,60)។ ទទេ = អ្នកប្រើគំរូ។",
  false,
);
const lim = (extra: [string, string]): [string, string] => [`${NOT_HOSTED[0]} ${extra[0]}`, `${NOT_HOSTED[1]} ${extra[1]}`];
const SIM_LIMIT: [string, string] = [
  "Pure arithmetic on a seeded timeline: nothing waits, nothing is sent, and real servers add network jitter this model does not know.",
  "គណនាសុទ្ធលើបន្ទាត់ពេលតាម seed៖ គ្មានអ្វីរង់ចាំ គ្មានអ្វីត្រូវផ្ញើ ហើយ server ពិតមាន jitter បណ្តាញដែលម៉ូដែលនេះមិនស្គាល់។",
];
const NOT_SECURE: [string, string] = [
  "Tokens here are labelled fake and are not signed or secure; never use them outside tests.",
  "token នៅទីនេះត្រូវបានដាក់ស្លាកថាក្លែងក្លាយ មិនបានចុះហត្ថលេខា ឬសុវត្ថិភាពទេ កុំប្រើក្រៅការសាកល្បង។",
];

const hex = (n: number, seed: string): string => new Rng(seed).hex(n);

// ------------------------------------------------------------------ webhook

const EVENTS = ["user.created", "order.paid", "payment.failed", "invoice.created", "ticket.updated"] as const;
const webhookGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត Mock Webhook",
  desc: [
    "Builds a webhook delivery for a chosen event: JSON payload, delivery headers, an HMAC-SHA256 signature computed with your test secret, a cURL command and a verification snippet that reads the secret from an environment variable.",
    "បង្កើតការផ្ញើ webhook សម្រាប់ព្រឹត្តិការណ៍ដែលបានជ្រើស៖ payload JSON header ផ្ញើ ហត្ថលេខា HMAC-SHA256 ដែលគណនាដោយ secret សាកល្បងរបស់អ្នក ពាក្យបញ្ជា cURL និងកូដផ្ទៀងផ្ទាត់ដែលអាន secret ពី environment variable។",
  ],
  use: [
    "Use it to test your own webhook receiver locally: copy the cURL, send it to localhost and check that your signature verification accepts it.",
    "ប្រើវាដើម្បីសាកល្បង webhook receiver របស់អ្នកក្នុងម៉ាស៊ីន៖ ចម្លង cURL ផ្ញើទៅ localhost ហើយពិនិត្យថាការផ្ទៀងផ្ទាត់ហត្ថលេខារបស់អ្នកទទួលយក។",
  ],
  kind: "generator",
  sensitive: true,
  options: [
    box(
      "Optional custom JSON for the `data` object; {{faker.name}}, {{uuid}} and {{now}} work. Empty = the preset for the event.",
      "JSON ផ្ទាល់ខ្លួនសម្រាប់ object `data` (ជាជម្រើស)៖ {{faker.name}} {{uuid}} {{now}} ប្រើបាន។ ទទេ = លំនាំដើមតាមព្រឹត្តិការណ៍។",
      false,
    ),
    se("event", [...EVENTS], "order.paid", "Event type of the delivery.", "ប្រភេទព្រឹត្តិការណ៍នៃការផ្ញើ។"),
    se(
      "style",
      ["generic", "github-like"],
      "generic",
      "Signature scheme: generic (timestamp.body) or github-like (X-Hub-Signature-256 over the body).",
      "គ្រោងហត្ថលេខា៖ generic (timestamp.body) ឬ github-like (X-Hub-Signature-256 លើ body)។",
    ),
    {
      name: "secret",
      type: "password",
      default: "whsec_test_not_a_real_secret",
      desc: [
        "Test signing secret (use a throw-away value; it stays in this tab).",
        "secret ចុះហត្ថលេខាសាកល្បង (ប្រើតម្លៃបោះចោលបាន វានៅតែក្នុងផ្ទាំងនេះ)។",
      ],
    },
    tx(
      "url",
      "http://localhost:3000/webhooks",
      "Target URL for the cURL command (your receiver).",
      "URL គោលដៅសម្រាប់ពាក្យបញ្ជា cURL (receiver របស់អ្នក)។",
    ),
    nu(
      "timestamp",
      1704067200,
      0,
      4102444800,
      "Unix timestamp placed in the delivery (fixed so the signature is reproducible).",
      "Unix timestamp ក្នុងការផ្ញើ (ថេរដើម្បីឲ្យហត្ថលេខាអាចបង្កើតឡើងវិញ)។",
    ),
    seedOpt(),
  ],
  samples: [
    { options: {} },
    {
      input: '{"orderRef":"{{uuid}}","customer":"{{faker.name}}","amount":{{faker.int 10 500}}}',
      options: { event: "payment.failed", style: "github-like", url: "http://127.0.0.1:8080/hook", seed: "w" },
    },
  ],
  limits: lim([
    "The signature uses the secret you type; do not paste a production secret. Real delivery with retries needs a server.",
    " ហត្ថលេខាប្រើ secret ដែលអ្នកវាយ កុំបិទភ្ជាប់ secret ផលិតកម្ម។ ការផ្ញើពិតជាមួយ retry ត្រូវការ server។",
  ]),
  related: ["mock-api-server", "mock-api-dynamic-response-builder"],
  ui: { inputLanguage: "json", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const seed = seedOf(o);
    const f = new Faker(seed);
    const event = o.choice("event", EVENTS, "order.paid");
    const ts = o.int("timestamp", 1704067200, 0, 4102444800);
    const presets: Record<string, Obj> = {
      "user.created": { id: f.value("int", 1, 9999), email: f.value("email"), name: f.value("name") },
      "order.paid": { orderId: f.value("uuid"), amount: f.value("float", 5, 500), currency: "USD" },
      "payment.failed": { paymentId: f.value("uuid"), reason: "card_declined", attempt: 1 },
      "invoice.created": { invoiceId: `inv_${f.r.hex(8)}`, total: f.value("float", 10, 900), dueDate: f.value("date") },
      "ticket.updated": { ticketId: f.value("int", 1, 9999), status: "open", assignee: f.value("name") },
    };
    let data: unknown = presets[event];
    if (text.trim()) {
      const rendered = renderTemplate(text, { seed, now: ts * 1000 }).text;
      try {
        data = JSON.parse(rendered);
      } catch (e) {
        return fail(
          "INVALID_JSON",
          ["The custom data is not valid JSON after templating: {d}.", "data ផ្ទាល់ខ្លួនមិនមែនជា JSON ត្រឹមត្រូវបន្ទាប់ពី template ទេ៖ {d}។"],
          { d: e instanceof Error ? e.message : "" },
        );
      }
    }
    const id = `evt_${hex(16, seed + event)}`;
    const body = JSON.stringify({ id, type: event, created: ts, data });
    const secret = o.str("secret", "", false, null, 500) ?? "";
    const github = o.str("style", "generic") === "github-like";
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "User-Agent": "Learning Mode-Mock-Webhook/1.0",
      "X-Webhook-Id": id,
      "X-Webhook-Event": event,
    };
    if (github) headers["X-Hub-Signature-256"] = "sha256=" + hmacSign("sha256", secret, body, "hex");
    else {
      headers["X-Webhook-Timestamp"] = String(ts);
      headers["X-Webhook-Signature"] = "v1=" + hmacSign("sha256", secret, `${ts}.${body}`, "hex");
    }
    const url = o.str("url", "http://localhost:3000/webhooks") ?? "";
    const curl = `curl -X POST ${shq(url)} ${Object.entries(headers)
      .map(([k, v]) => `-H ${shq(`${k}: ${v}`)}`)
      .join(" ")} --data-raw ${shq(body)}`;
    const verify = github
      ? `// Node: verify (secret from the environment, constant-time compare)
const crypto = require("crypto");
const expected = "sha256=" + crypto.createHmac("sha256", process.env.WEBHOOK_SECRET).update(rawBody).digest("hex");
const ok = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(req.headers["x-hub-signature-256"] || ""));`
      : `// Node: verify (secret from the environment, constant-time compare, reject old timestamps)
const crypto = require("crypto");
const ts = req.headers["x-webhook-timestamp"];
if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) throw new Error("timestamp too old");
const expected = "v1=" + crypto.createHmac("sha256", process.env.WEBHOOK_SECRET).update(ts + "." + rawBody).digest("hex");
const ok = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(req.headers["x-webhook-signature"] || ""));`;
    return out(
      `# Payload\n${pretty(JSON.parse(body))}\n\n# Headers\n${Object.entries(headers)
        .map(([k, v]) => `${k}: ${v}`)
        .join("\n")}\n\n# cURL (send to your own receiver)\n${curl}\n\n# Verification\n${verify}\n`,
      "mock-webhook.txt",
      "text/plain",
      { event, signed: Boolean(secret) },
    );
  }),
});

// ------------------------------------------------------------------ authentication

const authApi = defineTool({
  nameKh: "Mock API ផ្ទៀងផ្ទាត់អត្តសញ្ញាណ",
  desc: [
    "Defines login, refresh, me and logout routes and runs a deterministic scenario through them in memory (successful login, wrong password, expired token or refresh token reuse), showing every request and response. All tokens are labelled fake.",
    "កំណត់ route login refresh me និង logout ហើយដំណើរការសេណារីយ៉ូកំណត់ឆ្លងកាត់វាក្នុងអង្គចងចាំ (ចូលជោគជ័យ ពាក្យសម្ងាត់ខុស token ផុតកំណត់ ឬប្រើ refresh token ឡើងវិញ) បង្ហាញគ្រប់សំណើ និងការឆ្លើយតប។ token ទាំងអស់មានស្លាកថាក្លែងក្លាយ។",
  ],
  use: [
    "Use it to build and test a login screen, token refresh and 401 handling against a predictable fake backend.",
    "ប្រើវាដើម្បីសាងសង់ និងសាកល្បងអេក្រង់ចូល ការ refresh token និងការដោះស្រាយ 401 លើ backend ក្លែងក្លាយដែលអាចទាយបាន។",
  ],
  kind: "generator",
  sensitive: true,
  options: [
    tx("username", "demo", "Test user name accepted by the mock.", "ឈ្មោះអ្នកប្រើសាកល្បងដែល mock ទទួល។"),
    {
      name: "password",
      type: "password",
      default: "demo-password",
      desc: ["Test password accepted by the mock (use a throw-away value).", "ពាក្យសម្ងាត់សាកល្បងដែល mock ទទួល (ប្រើតម្លៃបោះចោលបាន)។"],
    },
    se(
      "scenario",
      ["success", "wrong-password", "expired-token", "reuse-refresh"],
      "success",
      "Scenario to run in memory.",
      "សេណារីយ៉ូដែលត្រូវដំណើរការក្នុងអង្គចងចាំ។",
    ),
    nu("ttl", 900, 1, 86400, "Access token lifetime in seconds.", "អាយុ access token គិតជាវិនាទី។"),
    seedOpt(),
  ],
  samples: [{ options: {} }, { options: { scenario: "reuse-refresh", username: "dara", password: "test-only-1", ttl: 60, seed: "auth2" } }],
  limits: lim(NOT_SECURE),
  related: ["mock-api-server", "mock-error-response-generator"],
  ui: { outputLanguage: "text" },
  run: fromForm((o) => {
    const user = o.str("username", "demo") ?? "demo";
    const pass = o.str("password", "demo-password", false, null, 200) ?? "";
    const scenario = o.choice("scenario", ["success", "wrong-password", "expired-token", "reuse-refresh"] as const, "success");
    const ttl = o.int("ttl", 900, 1, 86400);
    const seed = seedOf(o);
    const r = new Rng(seed);
    const notice = "MOCK TOKEN - fake, unsigned, not a JWT, not secure";
    let clock = 0;
    const valid = new Map<string, { exp: number }>();
    const refreshes = new Set<string>();
    const used = new Set<string>();
    const mint = () => ({
      accessToken: `mock_at_${r.hex(24)}`,
      refreshToken: `mock_rt_${r.hex(24)}`,
      tokenType: "Bearer",
      expiresIn: ttl,
      notice,
    });
    const log: string[] = [];
    const step = (title: string, req: string, status: number, body: unknown) =>
      log.push(`## ${title}\n> ${req}\n< ${status} ${reasonOf(status)}${body === undefined ? "" : "\n" + JSON.stringify(body, null, 2)}`);
    const login = (u: string, p: string) => {
      if (u === user && p === pass) {
        const t = mint();
        valid.set(t.accessToken, { exp: clock + ttl });
        refreshes.add(t.refreshToken);
        return t;
      }
      return null;
    };
    const me = (token: string) => {
      const v = valid.get(token);
      return !v
        ? { s: 401, b: { error: "invalid_token" } }
        : v.exp <= clock
          ? { s: 401, b: { error: "token_expired" } }
          : { s: 200, b: { id: 1, username: user, roles: ["tester"] } };
    };
    const refresh = (rt: string) => {
      if (used.has(rt)) return { s: 401, b: { error: "refresh_token_reused" } as unknown };
      if (!refreshes.has(rt)) return { s: 401, b: { error: "invalid_refresh_token" } as unknown };
      refreshes.delete(rt);
      used.add(rt);
      const t = mint();
      valid.set(t.accessToken, { exp: clock + ttl });
      refreshes.add(t.refreshToken);
      return { s: 200, b: t as unknown, t };
    };
    const badPass = scenario === "wrong-password";
    const t1 = login(user, badPass ? pass + "x" : pass);
    step(
      "1. Login",
      `POST /auth/login {"username":"${user}","password":"<hidden>"}`,
      t1 ? 200 : 401,
      t1 ?? { error: "invalid_credentials" },
    );
    if (t1) {
      const m1 = me(t1.accessToken);
      step("2. Profile with the access token", "GET /auth/me  Authorization: Bearer <accessToken>", m1.s, m1.b);
      if (scenario === "expired-token") {
        clock += ttl + 1;
        const m2 = me(t1.accessToken);
        step(`3. Profile after ${ttl + 1} s`, "GET /auth/me  Authorization: Bearer <accessToken>", m2.s, m2.b);
      }
      const rf = refresh(t1.refreshToken);
      step("4. Refresh", 'POST /auth/refresh {"refreshToken":"<refreshToken>"}', rf.s, rf.b);
      if (scenario === "reuse-refresh") {
        const again = refresh(t1.refreshToken);
        step("5. Refresh again with the SAME refresh token", 'POST /auth/refresh {"refreshToken":"<old refreshToken>"}', again.s, again.b);
      }
      const fresh = (rf as { t?: ReturnType<typeof mint> }).t;
      if (fresh) {
        valid.delete(fresh.accessToken);
        const m3 = me(fresh.accessToken);
        step("6. Profile after logout", "POST /auth/logout, then GET /auth/me", m3.s, m3.b);
      }
    }
    const def: MockDef = {
      name: "mock-auth",
      basePath: "",
      routes: [
        {
          method: "POST",
          path: "/auth/login",
          status: 200,
          contentType: "application/json",
          headers: {},
          body: { accessToken: "mock_at_example", refreshToken: "mock_rt_example", tokenType: "Bearer", expiresIn: ttl, notice },
        },
        {
          method: "POST",
          path: "/auth/refresh",
          status: 200,
          contentType: "application/json",
          headers: {},
          body: { accessToken: "mock_at_example2", refreshToken: "mock_rt_example2", tokenType: "Bearer", expiresIn: ttl, notice },
        },
        {
          method: "GET",
          path: "/auth/me",
          status: 200,
          contentType: "application/json",
          headers: {},
          auth: true,
          body: { id: 1, username: user, roles: ["tester"] },
        },
        { method: "POST", path: "/auth/logout", status: 204, contentType: "", headers: {}, auth: true },
      ],
    };
    return out(
      `# Scenario: ${scenario} (deterministic, in memory; ${notice})\n\n${log.join("\n\n")}\n\n# Route definitions (feed them to Mock API Server)\n${JSON.stringify(def, null, 2)}\n`,
      "mock-auth.txt",
      "text/plain",
      { scenario, steps: log.length },
    );
  }),
});

// ------------------------------------------------------------------ CRUD

function crudRun(resource: string, items: Obj[], idKind: "int" | "uuid", script: string, seed: string): string {
  const r = new Rng(seed + ":ids");
  let next = items.length + 1;
  const base = `/${resource}`;
  const log: string[] = [];
  const newId = (): number | string => (idKind === "uuid" ? (new Faker(seed + next++).value("uuid") as string) : next++);
  for (const raw of script.split(/\n/).slice(0, 40)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^([A-Za-z]+)\s+(\S+)(?:\s+([\s\S]+))?$/.exec(line);
    if (!m)
      return fail(
        "BAD_SIM_LINE",
        ['"{l}" is not a request line: METHOD /path [json body].', '"{l}" មិនមែនបន្ទាត់សំណើទេ៖ METHOD /path [json body]។'],
        { l: line.slice(0, 60) },
      );
    const method = m[1].toUpperCase();
    const [pathPart, qs] = m[2].split("?");
    let status = 404;
    let body: unknown = { error: "Not Found" };
    let body0: unknown;
    if (m[3]) {
      try {
        body0 = JSON.parse(m[3]);
      } catch {
        status = 400;
        body = { error: "Invalid JSON body" };
        log.push(`> ${line}\n< ${status} ${reasonOf(status)}\n${JSON.stringify(body)}`);
        continue;
      }
    }
    const idm = new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/([^/]+)$`).exec(pathPart);
    const idx = idm ? items.findIndex((x) => String(x.id) === decodeURIComponent(idm[1])) : -1;
    if (pathPart === base && method === "GET") {
      const q = parseQueryString(qs ?? "");
      const lim = Math.min(100, Math.max(1, Number(q.limit ?? 100)));
      status = 200;
      body = { items: items.slice(0, lim), total: items.length };
    } else if (pathPart === base && method === "POST") {
      if (!isObj(body0)) {
        status = 400;
        body = { error: "A JSON object body is required" };
      } else {
        const rec: Obj = { id: newId() };
        for (const [k, v] of Object.entries(body0)) if (safeKey(k) && k !== "id") rec[k] = v;
        items.push(rec);
        status = 201;
        body = rec;
      }
    } else if (idm && method === "GET") {
      status = idx < 0 ? 404 : 200;
      body = idx < 0 ? { error: "Not Found" } : items[idx];
    } else if (idm && (method === "PUT" || method === "PATCH")) {
      if (idx < 0) body = { error: "Not Found" };
      else if (!isObj(body0)) {
        status = 400;
        body = { error: "A JSON object body is required" };
      } else {
        const cur = items[idx];
        const rec: Obj = method === "PUT" ? { id: cur.id } : { ...cur };
        for (const [k, v] of Object.entries(body0)) if (safeKey(k) && k !== "id") rec[k] = v;
        items[idx] = rec;
        status = 200;
        body = rec;
      }
    } else if (idm && method === "DELETE") {
      if (idx < 0) body = { error: "Not Found" };
      else {
        items.splice(idx, 1);
        status = 204;
        body = undefined;
      }
    } else if (pathPart === base || idm) {
      status = 405;
      body = { error: "Method Not Allowed" };
    }
    log.push(`> ${line}\n< ${status} ${reasonOf(status)}${body === undefined ? "" : "\n" + JSON.stringify(body)}`);
  }
  void r;
  return log.join("\n\n");
}

const crudGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត Mock CRUD API",
  desc: [
    "Generates the five REST routes of a resource (list, create, read, update, delete) with seeded records and runs a script of requests against an in-memory store, so create, update and delete really change what the next GET returns.",
    "បង្កើត route REST ទាំងប្រាំរបស់ធនធាន (បញ្ជី បង្កើត អាន កែប្រែ លុប) ជាមួយកំណត់ត្រាតាម seed ហើយដំណើរការស្គ្រីបសំណើលើឃ្លាំងក្នុងអង្គចងចាំ ដូច្នេះការបង្កើត កែប្រែ និងលុបផ្លាស់ប្តូរអ្វីដែល GET បន្ទាប់ត្រឡប់ពិតប្រាកដ។",
  ],
  use: [
    "Use it to prototype a CRUD screen with realistic state changes without a database.",
    "ប្រើវាដើម្បីធ្វើគំរូអេក្រង់ CRUD ជាមួយការផ្លាស់ប្តូរស្ថានភាពជាក់ស្តែងដោយគ្មានមូលដ្ឋានទិន្នន័យ។",
  ],
  kind: "generator",
  options: [
    FIELDS_BOX,
    tx("resource", "users", "Plural resource name used in the paths.", "ឈ្មោះធនធានពហុវចនៈដែលប្រើក្នុងផ្លូវ។"),
    se("idKind", ["int", "uuid"], "int", "Type of generated ids.", "ប្រភេទ id ដែលបង្កើត។"),
    nu("seedCount", 3, 0, 100, "Records present before the script runs.", "កំណត់ត្រាដែលមានមុនស្គ្រីបដំណើរការ។"),
    ar(
      "script",
      'GET /users\nPOST /users {"name":"Sokha","email":"s@example.org"}\nGET /users/4\nPATCH /users/4 {"name":"Sokha K"}\nDELETE /users/4\nGET /users/4',
      "Requests to run in order against the in-memory store: METHOD /path [json body].",
      "សំណើដែលត្រូវដំណើរការតាមលំដាប់លើឃ្លាំងក្នុងអង្គចងចាំ៖ METHOD /path [json body]។",
    ),
    seedOpt(),
    localeOpt(),
  ],
  samples: [
    { options: {} },
    {
      input: "title:sentence\nprice:float(1,50)\nstock:int(0,40)",
      options: {
        resource: "products",
        idKind: "uuid",
        seedCount: 2,
        script: 'GET /products\nPUT /products/nope {"title":"x"}\nPOST /products {broken',
        seed: "c",
      },
    },
  ],
  limits: lim([
    "The store lives only for this run; no validation beyond JSON syntax.",
    " ឃ្លាំងមានតែក្នុងការដំណើរការនេះ មិនមានការផ្ទៀងផ្ទាត់លើសពីវាក្យសម្ព័ន្ធ JSON ទេ។",
  ]),
  related: ["mock-rest-api-generator", "mock-paginated-api-generator", "api-crud-test-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const resource = o.str("resource", "items") ?? "items";
    if (!/^[A-Za-z0-9_-]+$/.test(resource))
      return fail("BAD_RESOURCE", [
        "The resource name may contain only letters, digits, - and _.",
        "ឈ្មោះធនធានអាចមានតែអក្សរ លេខ - និង _ ប៉ុណ្ណោះ។",
      ]);
    const fields = parseFields(text).filter((f) => f.name !== "id");
    const seed = seedOf(o);
    const idKind = o.str("idKind", "int") === "uuid" ? "uuid" : "int";
    const f = new Faker(seed + ":id");
    const items = makeRows(fields, o.int("seedCount", 3, 0, 100), seed, locOf(o)).map((r, i) => ({
      id: idKind === "uuid" ? (f.value("uuid") as string) : i + 1,
      ...r,
    }));
    const sample = items[0] ?? { id: 1 };
    const def: MockDef = {
      name: `${resource}-crud`,
      basePath: "",
      routes: [
        {
          method: "GET",
          path: `/${resource}`,
          status: 200,
          contentType: "application/json",
          headers: {},
          body: { items, total: items.length },
        },
        {
          method: "POST",
          path: `/${resource}`,
          status: 201,
          contentType: "application/json",
          headers: { Location: `/${resource}/${sample.id}` },
          body: sample,
        },
        { method: "GET", path: `/${resource}/{id}`, status: 200, contentType: "application/json", headers: {}, body: sample },
        { method: "PUT", path: `/${resource}/{id}`, status: 200, contentType: "application/json", headers: {}, body: sample },
        { method: "PATCH", path: `/${resource}/{id}`, status: 200, contentType: "application/json", headers: {}, body: sample },
        { method: "DELETE", path: `/${resource}/{id}`, status: 204, contentType: "", headers: {} },
      ],
    };
    const transcript = crudRun(resource, [...items], idKind, o.str("script", "", false, null, 20000) ?? "", seed);
    return out(
      `# In-memory run\n${transcript || "(no script)"}\n\n# Route definitions\n${JSON.stringify(def, null, 2)}\n`,
      "mock-crud.txt",
      "text/plain",
      { records: items.length },
    );
  }),
});

// ------------------------------------------------------------------ pagination

const paginated = defineTool({
  nameKh: "កម្មវិធីបង្កើត Mock Paginated API",
  desc: [
    "Builds a paginated collection (page, offset or cursor style) from a field list and answers the page you ask for with item data, X-Total-Count and RFC 8288 Link headers, then lists the links of every page.",
    "បង្កើតបណ្តុំដែលមានទំព័រ (រចនាបថ page offset ឬ cursor) ពីបញ្ជីវាល ហើយឆ្លើយទំព័រដែលអ្នកស្នើជាមួយទិន្នន័យ X-Total-Count និង header Link តាម RFC 8288 រួចរាយតំណនៃគ្រប់ទំព័រ។",
  ],
  use: [
    "Use it to test infinite scroll, pagers and last-page handling against exact, repeatable data.",
    "ប្រើវាដើម្បីសាកល្បង infinite scroll pager និងការដោះស្រាយទំព័រចុងក្រោយលើទិន្នន័យពិតប្រាកដ និងដដែលៗ។",
  ],
  kind: "generator",
  options: [
    FIELDS_BOX,
    se("style", ["page", "offset", "cursor"], "page", "Pagination style.", "រចនាបថបែងចែកទំព័រ។"),
    nu("total", 23, 0, 1000, "Total number of records.", "ចំនួនកំណត់ត្រាសរុប។"),
    nu("pageSize", 10, 1, 100, "Default page size.", "ទំហំទំព័រលំនាំដើម។"),
    tx(
      "query",
      "page=2",
      "Query string of the request to answer, for example page=2&size=5, offset=10&limit=5 or cursor=...",
      "query string នៃសំណើដែលត្រូវឆ្លើយ ឧទាហរណ៍ page=2&size=5 offset=10&limit=5 ឬ cursor=...",
    ),
    tx("baseUrl", "https://api.example.test/items", "Collection URL used in Link headers.", "URL បណ្តុំដែលប្រើក្នុង header Link។"),
    seedOpt(),
    localeOpt(),
  ],
  samples: [{ options: {} }, { options: { style: "cursor", query: "limit=5", total: 12, pageSize: 5, seed: "cur", locale: "km" } }],
  limits: lim([
    "Cursors are plain base64url of a position: opaque to clients but NOT signed or tamper-proof.",
    " cursor គឺ base64url នៃទីតាំងប៉ុណ្ណោះ៖ អាថ៌កំបាំងសម្រាប់ client តែមិនបានចុះហត្ថលេខា ឬការពារការកែប្រែទេ។",
  ]),
  related: ["mock-crud-api-generator", "api-pagination-test-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const fields = parseFields(text);
    const total = o.int("total", 23, 0, 1000);
    const defSize = o.int("pageSize", 10, 1, 100);
    const style = o.choice("style", ["page", "offset", "cursor"] as const, "page");
    const rows = makeRows(fields, total, seedOf(o), locOf(o));
    const q = parseQueryString(o.str("query", "", false, null, 500) ?? "");
    const base = (o.str("baseUrl", "https://api.example.test/items") ?? "").replace(/[?#].*$/, "");
    const enc = (n: number) =>
      btoa(JSON.stringify({ o: n }))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
    const dec = (c: string): number | null => {
      try {
        const j = JSON.parse(atob(c.replace(/-/g, "+").replace(/_/g, "/"))) as { o?: unknown };
        return typeof j.o === "number" && Number.isInteger(j.o) && j.o >= 0 ? j.o : null;
      } catch {
        return null;
      }
    };
    const size = Math.min(100, Math.max(1, Number(q.size ?? q.limit ?? defSize) || defSize));
    let start: number;
    let bad: string | null = null;
    if (style === "page") start = (Math.max(1, Number(q.page ?? 1) || 1) - 1) * size;
    else if (style === "offset") start = Math.max(0, Number(q.offset ?? 0) || 0);
    else if (q.cursor) {
      const d = dec(q.cursor);
      if (d === null) bad = "invalid cursor";
      start = d ?? 0;
    } else start = 0;
    const url = (s: number): string =>
      style === "page"
        ? `${base}?page=${Math.floor(s / size) + 1}&size=${size}`
        : style === "offset"
          ? `${base}?offset=${s}&limit=${size}`
          : `${base}?${s ? `cursor=${enc(s)}&` : ""}limit=${size}`;
    const last = Math.max(0, Math.floor((Math.max(total, 1) - 1) / size) * size);
    if (bad)
      return out(
        rawResponse(
          400,
          { "Content-Type": "application/problem+json" },
          JSON.stringify({ type: "about:blank", title: "Bad Request", status: 400, detail: bad }, null, 2),
        ),
        "mock-page.txt",
        "text/plain",
        { error: bad },
      );
    const items = rows.slice(start, start + size);
    const links: string[] = [`<${url(0)}>; rel="first"`, `<${url(last)}>; rel="last"`];
    if (start > 0) links.push(`<${url(Math.max(0, start - size))}>; rel="prev"`);
    if (start + size < total) links.push(`<${url(start + size)}>; rel="next"`);
    const nextCursor = start + size < total ? enc(start + size) : null;
    const body =
      style === "cursor"
        ? { items, nextCursor, hasMore: nextCursor !== null }
        : {
            items,
            page: {
              size,
              total,
              ...(style === "page"
                ? { number: Math.floor(start / size) + 1, totalPages: Math.max(1, Math.ceil(total / size)) }
                : { offset: start }),
            },
          };
    const pages = Array.from({ length: Math.max(1, Math.ceil(total / size)) }, (_, i) => `${i + 1}. ${url(i * size)}`).join("\n");
    return out(
      `${rawResponse(200, { "Content-Type": "application/json", "X-Total-Count": String(total), Link: links.join(", ") }, JSON.stringify(body, null, 2))}\n# Every page\n${pages}\n`,
      "mock-page.txt",
      "text/plain",
      { items: items.length, total },
    );
  }),
});

// ------------------------------------------------------------------ errors

const FORMATS = ["problem+json", "simple", "jsonapi", "oauth2", "google", "spring"] as const;
const errorGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត Mock Error Response",
  desc: [
    "Generates complete error responses for a list of status codes in a chosen format: RFC 9457 problem+json, simple, JSON:API errors, OAuth 2.0 errors, Google-style or Spring Boot default, with field errors for 400 and 422 and the right headers (Retry-After, WWW-Authenticate, Allow).",
    "បង្កើតការឆ្លើយតបកំហុសពេញលេញសម្រាប់បញ្ជីកូដស្ថានភាពក្នុងទម្រង់ដែលបានជ្រើស៖ RFC 9457 problem+json simple JSON:API errors OAuth 2.0 errors ស្តាយ Google ឬ Spring Boot លំនាំដើម ជាមួយកំហុសវាលសម្រាប់ 400 និង 422 និង header ត្រឹមត្រូវ (Retry-After WWW-Authenticate Allow)។",
  ],
  use: [
    "Use it to give the front end and the tests every failure shape the API can return.",
    "ប្រើវាដើម្បីផ្តល់ទម្រង់បរាជ័យទាំងអស់ដែល API អាចត្រឡប់ឲ្យ front end និងតេស្ត។",
  ],
  kind: "generator",
  options: [
    box("Status codes, comma separated (400-599).", "កូដស្ថានភាព បំបែកដោយក្បៀស (400-599)។", false),
    se("format", [...FORMATS], "problem+json", "Error body format.", "ទម្រង់ខ្លឹមសារកំហុស។"),
    tx("path", "/api/orders", "Request path reported in the error (instance / path).", "ផ្លូវសំណើដែលរាយការណ៍ក្នុងកំហុស (instance / path)។"),
    seedOpt(),
  ],
  samples: [{ input: "400, 401, 404, 429" }, { input: "422,500,503", options: { format: "spring", path: "/orders/7", seed: "e" } }],
  limits: lim(KINDS_NOTE()),
  related: ["mock-api-status-code-simulator", "mock-api-response-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const codes = (text.trim() || "400,401,403,404,500")
      .split(/[,\s]+/)
      .filter(Boolean)
      .map(Number);
    if (!codes.length || codes.length > 30 || codes.some((c) => !Number.isInteger(c) || c < 400 || c > 599))
      return fail("BAD_STATUS", ["Give up to 30 status codes between 400 and 599.", "ផ្តល់កូដស្ថានភាពរហូតដល់ 30 ចន្លោះ 400 ដល់ 599។"]);
    const fmt = o.choice("format", FORMATS, "problem+json");
    const path = (o.str("path", "/") ?? "/").replace(/[\r\n]/g, "");
    const r = new Rng(seedOf(o));
    const blocks = codes.map((status) => {
      const title = reasonOf(status) || "Error";
      const trace = r.hex(16);
      const fieldErrs =
        status === 400 || status === 422
          ? [
              { field: "email", message: "must be a valid email address" },
              { field: "age", message: "must be at least 18" },
            ]
          : [];
      const headers: Record<string, string> = {};
      if (status === 401) headers["WWW-Authenticate"] = 'Bearer realm="api", error="invalid_token"';
      if (status === 405) headers.Allow = "GET, HEAD";
      if (status === 429 || status === 503) headers["Retry-After"] = "30";
      let body: unknown;
      let ct = "application/json";
      if (fmt === "problem+json") {
        ct = "application/problem+json";
        body = {
          type: `https://example.com/problems/${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
          title,
          status,
          detail: `${title} while handling ${path}.`,
          instance: `${path}#${trace}`,
          ...(fieldErrs.length ? { errors: fieldErrs.map((e) => ({ pointer: `#/${e.field}`, detail: e.message })) } : {}),
        };
      } else if (fmt === "simple")
        body = {
          error: title.toLowerCase().replace(/ /g, "_"),
          message: `${title}.`,
          status,
          traceId: trace,
          ...(fieldErrs.length ? { details: fieldErrs } : {}),
        };
      else if (fmt === "jsonapi") {
        ct = "application/vnd.api+json";
        body = {
          errors: (fieldErrs.length ? fieldErrs : [{ field: "", message: title }]).map((e, i) => ({
            id: `${trace}-${i}`,
            status: String(status),
            title,
            detail: e.message,
            ...(e.field ? { source: { pointer: `/data/attributes/${e.field}` } } : {}),
          })),
        };
      } else if (fmt === "oauth2")
        body = {
          error:
            status === 401 ? "invalid_token" : status === 403 ? "insufficient_scope" : status === 400 ? "invalid_request" : "server_error",
          error_description: `${title}.`,
        };
      else if (fmt === "google")
        body = {
          error: {
            code: status,
            message: `${title}.`,
            status: title.toUpperCase().replace(/ /g, "_"),
            ...(fieldErrs.length
              ? {
                  details: [
                    {
                      "@type": "type.googleapis.com/google.rpc.BadRequest",
                      fieldViolations: fieldErrs.map((e) => ({ field: e.field, description: e.message })),
                    },
                  ],
                }
              : {}),
          },
        };
      else
        body = {
          timestamp: "2024-01-01T00:00:00.000+00:00",
          status,
          error: title,
          path,
          ...(fieldErrs.length ? { errors: fieldErrs.map((e) => ({ field: e.field, defaultMessage: e.message })) } : {}),
        };
      return rawResponse(status, { "Content-Type": ct, ...headers }, JSON.stringify(body, null, 2));
    });
    return out(blocks.join("\n---\n\n"), "mock-errors.txt", "text/plain", { responses: codes.length });
  }),
});
function KINDS_NOTE(): [string, string] {
  return [
    "Bodies follow the public conventions of each format; your API's real error contract may add more fields.",
    "ខ្លឹមសារតាមសម្ព័ន្ធសាធារណៈនៃទម្រង់នីមួយៗ ទំនាក់ទំនងកំហុសពិតរបស់ API អ្នកអាចមានវាលច្រើនជាង។",
  ];
}

// ------------------------------------------------------------------ simulators

const DISTS = ["fixed", "uniform", "normal", "exponential", "spike"] as const;
const latencyOpts = () => [
  se(
    "distribution",
    [...DISTS],
    "normal",
    "Latency distribution: fixed, uniform, normal, exponential or spike (a share of slow requests).",
    "ការចែកចាយ latency៖ fixed uniform normal exponential ឬ spike (ចំណែកនៃសំណើយឺត)។",
  ),
  nu(
    "baseMs",
    120,
    0,
    600000,
    "Base latency in milliseconds (mean for normal, minimum for uniform).",
    "latency មូលដ្ឋាន គិតជាមិល្លីវិនាទី (មធ្យមសម្រាប់ normal អប្បបរមាសម្រាប់ uniform)។",
  ),
  nu(
    "spreadMs",
    40,
    0,
    600000,
    "Spread in milliseconds (std. deviation, upper bound, mean addition or spike latency).",
    "ការរីករាលដាល គិតជាមិល្លីវិនាទី (គម្លាតស្តង់ដារ ព្រំលើ មធ្យមបន្ថែម ឬ latency spike)។",
  ),
  nu("spikePct", 5, 0, 100, "Share of requests that spike (spike distribution only).", "ភាគរយសំណើដែល spike (ការចែកចាយ spike ប៉ុណ្ណោះ)។"),
];
const modelOf = (o: {
  choice: <T extends string>(n: string, c: readonly T[], d: T) => T;
  int: (n: string, d: number, lo?: number | null, hi?: number | null) => number;
}): LatencyModel => ({
  dist: o.choice("distribution", DISTS, "normal"),
  baseMs: o.int("baseMs", 120, 0, 600000),
  spreadMs: o.int("spreadMs", 40, 0, 600000),
  spikePct: o.int("spikePct", 5, 0, 100),
});

const delaySim = defineTool({
  nameKh: "កម្មវិធីក្លែងធ្វើការពន្យារពេល Mock API",
  desc: [
    "Computes a deterministic latency timeline for N requests from a chosen distribution, prints the first requests and the min, mean, p50, p95, p99 and max, and gives the configuration that applies the same delay in WireMock, Express and Spring.",
    "គណនាបន្ទាត់ពេល latency កំណត់សម្រាប់សំណើ N ពីការចែកចាយដែលបានជ្រើស បង្ហាញសំណើដំបូងៗ និង min mean p50 p95 p99 max ហើយផ្តល់ការកំណត់ដែលអនុវត្តការពន្យារដូចគ្នាក្នុង WireMock Express និង Spring។",
  ],
  use: [
    "Use it to pick realistic delay settings and to see what p95 a client will experience.",
    "ប្រើវាដើម្បីជ្រើសការកំណត់ការពន្យារជាក់ស្តែង និងមើលថា p95 ណាដែល client នឹងជួប។",
  ],
  kind: "analyzer",
  options: [...latencyOpts(), nu("requests", 200, 1, 10000, "Number of simulated requests.", "ចំនួនសំណើដែលក្លែងធ្វើ។"), seedOpt()],
  samples: [{ options: {} }, { options: { distribution: "spike", baseMs: 80, spreadMs: 2500, spikePct: 10, requests: 500, seed: "d" } }],
  limits: lim(SIM_LIMIT),
  related: ["mock-api-timeout-simulator", "mock-api-rate-limit-simulator"],
  ui: { outputLanguage: "text" },
  run: fromForm((o) => {
    const m = modelOf(o);
    const n = o.int("requests", 200, 1, 10000);
    const r = new Rng(seedOf(o));
    const v = Array.from({ length: n }, () => sampleLatency(m, r));
    const s = stats(v);
    const first = v
      .slice(0, 15)
      .map((x, i) => [String(i + 1), `${x} ms`, "#".repeat(Math.min(40, Math.round((x / Math.max(1, s.p99)) * 40)))]);
    const cfg = `# ${pick(["WireMock (response)", "WireMock (ការឆ្លើយតប)"])}\n"fixedDelayMilliseconds": ${s.p50}\n"delayDistribution": ${JSON.stringify(m.dist === "uniform" ? { type: "uniform", lower: m.baseMs, upper: Math.max(m.baseMs, m.spreadMs) } : { type: "lognormal", median: Math.max(1, s.p50), sigma: 0.4 })}\n\n# Express\nsetTimeout(send, ${s.p50});\n\n# Spring\nThread.sleep(${s.p50}L);`;
    return out(
      `distribution: ${m.dist}, ${n} requests, seed ${seedOf(o)}\n\n${table(
        ["stat", "ms"],
        [
          ["min", String(s.min)],
          ["mean", String(s.mean)],
          ["p50", String(s.p50)],
          ["p95", String(s.p95)],
          ["p99", String(s.p99)],
          ["max", String(s.max)],
        ],
      )}\n\nFirst requests\n${table(["#", "latency", ""], first)}\n\n${cfg}\n`,
      "delay-simulation.txt",
      "text/plain",
      { p50: s.p50, p95: s.p95, p99: s.p99 },
    );
  }),
});

const timeoutSim = defineTool({
  nameKh: "កម្មវិធីក្លែងធ្វើ Timeout Mock API",
  desc: [
    "Replays N requests against a latency model with a client timeout and a retry policy (none, fixed or exponential back-off) and prints, per request, each attempt, whether it timed out, the wait and the total time, plus the success rate.",
    "ចាក់សំណើ N លើម៉ូដែល latency ជាមួយ timeout របស់ client និងគោលការណ៍ retry (គ្មាន ថេរ ឬ exponential back-off) ហើយបង្ហាញក្នុងមួយសំណើនូវការព្យាយាមនីមួយៗ ថាផុតកំណត់ឬទេ ការរង់ចាំ និងពេលសរុប ព្រមទាំងអត្រាជោគជ័យ។",
  ],
  use: ["Use it to choose a timeout and retry setting before you ship a client.", "ប្រើវាដើម្បីជ្រើសការកំណត់ timeout និង retry មុនចេញផ្សាយ client។"],
  kind: "analyzer",
  options: [
    ...latencyOpts(),
    nu("timeoutMs", 300, 1, 600000, "Client timeout in milliseconds.", "timeout របស់ client គិតជាមិល្លីវិនាទី។"),
    nu("retries", 2, 0, 10, "Retries after the first attempt.", "ចំនួន retry បន្ទាប់ពីការព្យាយាមដំបូង។"),
    se("backoff", ["none", "fixed", "exponential"], "exponential", "Wait between attempts.", "ការរង់ចាំរវាងការព្យាយាម។"),
    nu("backoffMs", 100, 0, 60000, "Back-off base in milliseconds.", "មូលដ្ឋាន back-off គិតជាមិល្លីវិនាទី។"),
    nu("requests", 20, 1, 500, "Number of simulated requests.", "ចំនួនសំណើដែលក្លែងធ្វើ។"),
    seedOpt(),
  ],
  samples: [
    { options: {} },
    {
      options: {
        distribution: "exponential",
        baseMs: 50,
        spreadMs: 200,
        timeoutMs: 250,
        retries: 1,
        backoff: "fixed",
        requests: 40,
        seed: "t",
      },
    },
  ],
  limits: lim(SIM_LIMIT),
  related: ["mock-api-delay-simulator", "mock-api-status-code-simulator"],
  ui: { outputLanguage: "text" },
  run: fromForm((o) => {
    const runs = simulateTimeouts(
      modelOf(o),
      o.int("timeoutMs", 300, 1, 600000),
      o.int("retries", 2, 0, 10),
      o.choice("backoff", ["none", "fixed", "exponential"] as const, "exponential"),
      o.int("backoffMs", 100, 0, 60000),
      o.int("requests", 20, 1, 500),
      seedOf(o),
    );
    const ok = runs.filter((r) => r.success).length;
    const rows = runs
      .slice(0, 60)
      .map((r) => [
        String(r.index),
        r.attempts
          .map(
            (a) =>
              (a.timedOut ? `${a.latencyMs}ms TIMEOUT@${a.waitedMs}` : `${a.latencyMs}ms ok`) +
              (a.backoffMs ? ` +wait ${a.backoffMs}` : ""),
          )
          .join(" | "),
        r.success ? "ok" : "FAILED",
        `${r.totalMs} ms`,
      ]);
    const attempts = runs.reduce((a, r) => a + r.attempts.length, 0);
    return out(
      `${runs.length} requests: ${ok} succeeded (${Math.round((ok / runs.length) * 100)}%), ${runs.length - ok} failed after retries, ${attempts} attempts in total\n\n${table(["#", "attempts", "result", "total"], rows)}\n`,
      "timeout-simulation.txt",
      "text/plain",
      { successRate: Math.round((ok / runs.length) * 100), attempts },
    );
  }),
});

const ALGOS: readonly LimitAlgo[] = ["fixed-window", "sliding-window", "token-bucket", "leaky-bucket"];
const rateSim = defineTool({
  nameKh: "កម្មវិធីក្លែងធ្វើ Rate Limit Mock API",
  desc: [
    "Runs an arrival pattern (steady, burst or ramp) through a fixed window, sliding window, token bucket or leaky bucket limiter and shows for every request whether it was allowed or got 429, with RateLimit-Remaining and Retry-After values and a summary.",
    "ដំណើរការគំរូការមកដល់ (steady burst ឬ ramp) តាមរយៈ limiter fixed window sliding window token bucket ឬ leaky bucket ហើយបង្ហាញសម្រាប់គ្រប់សំណើថាត្រូវបានអនុញ្ញាត ឬទទួល 429 ជាមួយតម្លៃ RateLimit-Remaining និង Retry-After និងសេចក្តីសង្ខេប។",
  ],
  use: [
    "Use it to compare algorithms and to choose a limit that your clients' traffic fits into.",
    "ប្រើវាដើម្បីប្រៀបធៀបក្បួនដោះស្រាយ និងជ្រើសដែនកំណត់ដែលចរាចរណ៍របស់ client សមនឹង។",
  ],
  kind: "analyzer",
  options: [
    se("algorithm", [...ALGOS], "token-bucket", "Limiter algorithm.", "ក្បួន limiter។"),
    nu("limit", 10, 1, 100000, "Requests allowed per window (bucket capacity).", "សំណើដែលអនុញ្ញាតក្នុងមួយ window (សមត្ថភាព bucket)។"),
    nu("windowSec", 1, 1, 3600, "Window length in seconds (also the refill period).", "រយៈពេល window គិតជាវិនាទី (ក៏ជារយៈពេលបំពេញដែរ)។"),
    se("pattern", ["steady", "burst", "ramp"], "burst", "Arrival pattern.", "គំរូការមកដល់។"),
    nu("rps", 20, 1, 10000, "Average requests per second of the pattern.", "សំណើជាមធ្យមក្នុងមួយវិនាទីនៃគំរូ។"),
    nu("requests", 30, 1, 2000, "Number of requests.", "ចំនួនសំណើ។"),
  ],
  samples: [{ options: {} }, { options: { algorithm: "fixed-window", limit: 5, windowSec: 2, pattern: "steady", rps: 4, requests: 25 } }],
  limits: lim(SIM_LIMIT),
  related: ["mock-api-delay-simulator", "mock-error-response-generator"],
  ui: { outputLanguage: "text" },
  run: fromForm((o) => {
    const algo = o.choice("algorithm", ALGOS, "token-bucket");
    const limit = o.int("limit", 10, 1, 100000);
    const win = o.int("windowSec", 1, 1, 3600);
    const ev = simulateRateLimit(
      algo,
      limit,
      win,
      arrivals(
        o.choice("pattern", ["steady", "burst", "ramp"] as const, "burst"),
        o.int("requests", 30, 1, 2000),
        o.int("rps", 20, 1, 10000),
      ),
    );
    const denied = ev.filter((e) => !e.allowed).length;
    const rows = ev
      .slice(0, 80)
      .map((e) => [
        String(e.index),
        `${e.atMs} ms`,
        e.allowed ? "200" : "429",
        String(e.remaining),
        e.allowed ? "-" : String(e.retryAfterSec),
      ]);
    return out(
      `${algo}: limit ${limit} per ${win} s. ${ev.length - denied} allowed, ${denied} rejected with 429 (${Math.round((denied / ev.length) * 100)}%)\n\n${table(["#", "arrives", "status", "remaining", "Retry-After"], rows)}\n\nResponse headers on a rejected request:\nHTTP/1.1 429 Too Many Requests\nRetry-After: ${ev.find((e) => !e.allowed)?.retryAfterSec ?? 1}\nRateLimit-Limit: ${limit}\nRateLimit-Remaining: 0\n`,
      "rate-limit-simulation.txt",
      "text/plain",
      { allowed: ev.length - denied, rejected: denied },
    );
  }),
});

const statusSim = defineTool({
  nameKh: "កម្មវិធីក្លែងធ្វើ Status Code Mock API",
  desc: [
    "Produces a deterministic sequence of status codes from weights (200:80,500:10,429:10), round-robin or a failure every Nth request, with the matching reason phrase, a sample body and the share of each status.",
    "បង្កើតលំដាប់កូដស្ថានភាពកំណត់ពីទម្ងន់ (200:80,500:10,429:10) round-robin ឬបរាជ័យរាល់សំណើទី N ជាមួយឃ្លា reason ដែលត្រូវគ្នា ខ្លឹមសារគំរូ និងចំណែកនៃស្ថានភាពនីមួយៗ។",
  ],
  use: [
    "Use it to drive retry, circuit-breaker and error-banner tests with a reproducible failure pattern.",
    "ប្រើវាដើម្បីជំរុញតេស្ត retry circuit-breaker និង error-banner ជាមួយគំរូបរាជ័យដែលអាចធ្វើឡើងវិញ។",
  ],
  kind: "generator",
  options: [
    box("Weights: status:weight pairs, for example 200:80,429:10,503:10.", "ទម្ងន់៖ គូ status:weight ឧទាហរណ៍ 200:80,429:10,503:10។", false),
    se("mode", ["random", "round-robin", "fail-every"], "random", "How the next status is chosen.", "របៀបជ្រើសស្ថានភាពបន្ទាប់។"),
    nu("requests", 30, 1, 2000, "Number of requests.", "ចំនួនសំណើ។"),
    nu("failEvery", 4, 2, 1000, "fail-every mode: every Nth request fails.", "របៀប fail-every៖ រាល់សំណើទី N បរាជ័យ។"),
    nu("failStatus", 503, 400, 599, "fail-every mode: status of the failing request.", "របៀប fail-every៖ ស្ថានភាពនៃសំណើបរាជ័យ។"),
    seedOpt(),
  ],
  samples: [
    { input: "200:80,429:10,503:10" },
    { input: "200,404,500", options: { mode: "fail-every", failEvery: 3, failStatus: 502, requests: 12, seed: "s" } },
  ],
  limits: lim(SIM_LIMIT),
  related: ["mock-error-response-generator", "mock-api-timeout-simulator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const w = parseWeights(text.trim() || "200:90,500:10");
    if (!w.length)
      return fail("BAD_WEIGHTS", [
        "Use status:weight pairs such as 200:80,500:20 (statuses 100-599, positive weights).",
        "ប្រើគូ status:weight ដូចជា 200:80,500:20 (ស្ថានភាព 100-599 ទម្ងន់វិជ្ជមាន)។",
      ]);
    const seq = statusSequence(
      w,
      o.choice("mode", ["random", "round-robin", "fail-every"] as const, "random"),
      o.int("requests", 30, 1, 2000),
      seedOf(o),
      o.int("failEvery", 4, 2, 1000),
      o.int("failStatus", 503, 400, 599),
    );
    const counts = new Map<number, number>();
    for (const s of seq) counts.set(s, (counts.get(s) ?? 0) + 1);
    const rows = seq
      .slice(0, 60)
      .map((s, i) => [
        String(i + 1),
        String(s),
        reasonOf(s),
        s >= 400 ? '{"error":"' + reasonOf(s).toLowerCase().replace(/ /g, "_") + '"}' : "{}",
      ]);
    const share = [...counts.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([s, c]) => [String(s), reasonOf(s), String(c), `${Math.round((c / seq.length) * 100)}%`]);
    return out(
      `${seq.length} requests\n\n${table(["status", "reason", "count", "share"], share)}\n\nSequence\n${table(["#", "status", "reason", "body"], rows)}\n`,
      "status-sequence.txt",
      "text/plain",
      { distinct: counts.size },
    );
  }),
});

// ------------------------------------------------------------------ headers

const PRESETS = ["cors", "cache", "security", "ratelimit", "pagination", "request-id", "download"] as const;
const headerGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត Mock API Response Header",
  desc: [
    "Builds a response header block from presets (CORS, caching with ETag, security headers, rate limit, pagination Link, request id, download) and prints it as raw HTTP, JSON, Express, nginx or WireMock, refusing unsafe values such as CR/LF or a wildcard origin with credentials.",
    "បង្កើតប្លុក header ឆ្លើយតបពី preset (CORS ការ cache ជាមួយ ETag header សុវត្ថិភាព rate limit Link ទំព័រ request id ទាញយក) ហើយបង្ហាញជា HTTP ឆៅ JSON Express nginx ឬ WireMock ដោយបដិសេធតម្លៃមិនសុវត្ថិភាពដូចជា CR/LF ឬ origin ហ្វូងជាមួយ credentials។",
  ],
  use: [
    "Use it to assemble consistent headers for a mock route or a real server in one step.",
    "ប្រើវាដើម្បីផ្គុំ header ដែលសុខដុមសម្រាប់ route mock ឬ server ពិតក្នុងជំហានតែមួយ។",
  ],
  kind: "generator",
  options: [
    box("Extra headers, one `Name: value` per line (optional).", "header បន្ថែម មួយបន្ទាត់ក្នុងមួយ `Name: value` (ជាជម្រើស)។", false),
    tx("presets", "cors,cache,security", `Comma separated presets: ${PRESETS.join(", ")}.`, `preset បំបែកដោយក្បៀស៖ ${PRESETS.join(", ")}។`),
    tx("origin", "https://app.example.test", "CORS allowed origin (or *).", "origin ដែលអនុញ្ញាតសម្រាប់ CORS (ឬ *)។"),
    bo("credentials", false, "CORS: allow credentials (not allowed with origin *).", "CORS៖ អនុញ្ញាត credentials (មិនអនុញ្ញាតជាមួយ origin *)។"),
    se("cacheMode", ["public", "private", "no-store", "immutable"], "public", "Cache-Control preset.", "preset Cache-Control។"),
    nu("maxAge", 300, 0, 31536000, "max-age in seconds.", "max-age គិតជាវិនាទី។"),
    se("format", ["http", "json", "express", "nginx", "wiremock"], "http", "Output format.", "ទម្រង់លទ្ធផល។"),
    seedOpt(),
  ],
  samples: [
    { options: {} },
    {
      input: "X-Mock: true",
      options: {
        presets: "cors,ratelimit,pagination,request-id,download",
        origin: "*",
        cacheMode: "no-store",
        format: "express",
        seed: "h",
      },
    },
  ],
  limits: lim([
    "Header values are validated for line breaks only; check cache and security policy against your own requirements.",
    " តម្លៃ header ត្រូវបានពិនិត្យតែការបំបែកបន្ទាត់ប៉ុណ្ណោះ សូមពិនិត្យគោលការណ៍ cache និងសុវត្ថិភាពតាមតម្រូវការរបស់អ្នក។",
  ]),
  related: ["mock-api-endpoint-builder", "mock-api-server"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const wanted = (o.str("presets", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const p of wanted)
      if (!(PRESETS as readonly string[]).includes(p))
        return fail("BAD_PRESET", ['Unknown preset "{p}". Available: {l}.', 'មិនស្គាល់ preset "{p}"។ មាន៖ {l}។'], {
          p,
          l: PRESETS.join(", "),
        });
    const origin = (o.str("origin", "*") ?? "*").trim();
    if (/[\s,]/.test(origin) || /[\r\n]/.test(origin))
      return fail("BAD_ORIGIN", [
        "The CORS origin must be one value without spaces or commas.",
        "origin CORS ត្រូវតែជាតម្លៃមួយដោយគ្មានចន្លោះ ឬក្បៀស។",
      ]);
    if (o.bool("credentials") && origin === "*")
      return fail("CORS_CREDENTIALS", [
        "A wildcard origin cannot be combined with credentials; name the origin.",
        "origin ហ្វូងមិនអាចប្រើជាមួយ credentials បានទេ សូមបញ្ជាក់ origin។",
      ]);
    const r = new Rng(seedOf(o));
    const h: Record<string, string> = {};
    const age = o.int("maxAge", 300, 0, 31536000);
    for (const p of wanted) {
      if (p === "cors") {
        h["Access-Control-Allow-Origin"] = origin;
        h["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS";
        h["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
        h["Access-Control-Expose-Headers"] = "Link, X-Total-Count, X-Request-Id";
        h["Access-Control-Max-Age"] = "600";
        if (origin !== "*") h.Vary = "Origin";
        if (o.bool("credentials")) h["Access-Control-Allow-Credentials"] = "true";
      } else if (p === "cache") {
        const mode = o.str("cacheMode", "public");
        h["Cache-Control"] =
          mode === "no-store" ? "no-store" : mode === "immutable" ? `public, max-age=${age}, immutable` : `${mode}, max-age=${age}`;
        if (mode !== "no-store") {
          h.ETag = `"${r.hex(16)}"`;
          h["Last-Modified"] = "Mon, 01 Jan 2024 00:00:00 GMT";
        }
      } else if (p === "security") {
        h["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains";
        h["X-Content-Type-Options"] = "nosniff";
        h["Referrer-Policy"] = "no-referrer";
        h["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'";
        h["Permissions-Policy"] = "geolocation=(), camera=(), microphone=()";
        h["Cross-Origin-Resource-Policy"] = "same-site";
      } else if (p === "ratelimit") {
        h["RateLimit-Limit"] = "100";
        h["RateLimit-Remaining"] = "97";
        h["RateLimit-Reset"] = "42";
      } else if (p === "pagination") {
        h["X-Total-Count"] = "57";
        h.Link = '<https://api.example.test/items?page=3>; rel="next", <https://api.example.test/items?page=1>; rel="prev"';
      } else if (p === "request-id") {
        h["X-Request-Id"] = new Faker(seedOf(o)).value("uuid") as string;
        h["Server-Timing"] = "app;dur=12.5";
      } else {
        h["Content-Type"] = "application/octet-stream";
        h["Content-Disposition"] = 'attachment; filename="export.csv"';
      }
    }
    Object.assign(h, parseHeaderLines(text));
    for (const [k, v] of Object.entries(h))
      if (/[\r\n\u0000]/.test(v))
        return fail("BAD_HEADER", ["The value of {k} contains a line break.", "តម្លៃនៃ {k} មានការបំបែកបន្ទាត់។"], { k });
    const fmt = o.choice("format", ["http", "json", "express", "nginx", "wiremock"] as const, "http");
    let result: string;
    if (fmt === "http")
      result = Object.entries(h)
        .map(([k, v]) => `${k}: ${v}`)
        .join("\n");
    else if (fmt === "json") result = JSON.stringify(h, null, 2);
    else if (fmt === "express") result = `res.set(${JSON.stringify(h, null, 2).replace(/</g, "\\u003c")});`;
    else if (fmt === "wiremock") result = JSON.stringify({ response: { headers: h } }, null, 2);
    else {
      const bad = Object.entries(h).find(([, v]) => /[$"\\]/.test(v));
      if (bad)
        return fail(
          "NGINX_UNSAFE",
          [
            'nginx cannot safely carry the characters $ " or \\ in {k}; use another format.',
            'nginx មិនអាចដឹកតួអក្សរ $ " ឬ \\ ក្នុង {k} បានដោយសុវត្ថិភាពទេ សូមប្រើទម្រង់ផ្សេង។',
          ],
          { k: bad[0] },
        );
      result = Object.entries(h)
        .map(([k, v]) => `add_header ${k} "${v}" always;`)
        .join("\n");
    }
    return out(
      result + "\n",
      `mock-headers.${fmt === "http" || fmt === "nginx" ? "txt" : fmt === "express" ? "js" : "json"}`,
      "text/plain",
      { headers: Object.keys(h).length },
    );
  }),
});

// ------------------------------------------------------------------ dynamic response

const dynamicBuilder = defineTool({
  nameKh: "កម្មវិធីបង្កើត Dynamic Response Mock API",
  desc: [
    'Renders a response template against a pasted request using a safe built-in engine: {{request.query.x}}, {{request.params.id}}, {{request.body.name}}, {{request.headers.x}}, {{faker.name}}, {{uuid}}, {{now}}, {{seq}} and filters such as | default "n/a", | upper, | json. It never evaluates code and lists which variables were used or missing.',
    'បង្ហាញ template ឆ្លើយតបលើសំណើដែលបិទភ្ជាប់ ដោយប្រើ engine ដែលមានស្រាប់ដែលសុវត្ថិភាព៖ {{request.query.x}} {{request.params.id}} {{request.body.name}} {{request.headers.x}} {{faker.name}} {{uuid}} {{now}} {{seq}} និង filter ដូចជា | default "n/a" | upper | json។ វាមិនដែលអនុវត្តកូដទេ ហើយរាយអថេរដែលបានប្រើ ឬបាត់។',
  ],
  use: [
    "Use it to test a templated body (WireMock-style) with different requests before putting it in a mock.",
    "ប្រើវាដើម្បីសាកល្បងខ្លឹមសារដែលមាន template (ស្តាយ WireMock) ជាមួយសំណើផ្សេងៗមុនដាក់ក្នុង mock។",
  ],
  kind: "generator",
  options: [
    box(
      'Response body template, for example {"hello":"{{request.query.name | default \\"world\\"}}"}.',
      'template ខ្លឹមសារឆ្លើយតប ឧទាហរណ៍ {"hello":"{{request.query.name | default \\"world\\"}}"}។',
    ),
    ar(
      "request",
      'POST /users/42?name=Dara HTTP/1.1\nHost: api.test\nX-Tenant: acme\nContent-Type: application/json\n\n{"email":"d@example.org"}',
      "The request to render against: a raw HTTP request or `METHOD /path?query` (headers and body optional).",
      "សំណើដែលត្រូវបង្ហាញ៖ សំណើ HTTP ឆៅ ឬ `METHOD /path?query` (header និងខ្លឹមសារជាជម្រើស)។",
    ),
    tx("route", "/users/{id}", "Route template used to extract path parameters.", "template route ដែលប្រើដើម្បីទាញយកប៉ារ៉ាម៉ែត្រផ្លូវ។"),
    nu("status", 200, 100, 599, "Response status.", "ស្ថានភាពឆ្លើយតប។"),
    tx("contentType", "application/json", "Response content type.", "content type នៃការឆ្លើយតប។"),
    seedOpt(),
    localeOpt(),
  ],
  samples: [
    {
      input:
        '{"id":"{{request.params.id}}","greeting":"Hello {{request.query.name | upper}}","owner":"{{faker.name}}","email":"{{request.body.email}}","tenant":"{{request.headers.x-tenant}}","at":"{{now}}"}',
    },
    {
      input:
        '{"items":[{"n":{{seq}},"u":"{{uuid}}"},{"n":{{seq}},"u":"{{uuid}}"}],"missing":"{{request.query.nope | default \\"fallback\\"}}"}',
      options: { request: "GET /list?x=1", route: "/list", locale: "km", seed: "dyn" },
    },
  ],
  limits: lim([
    "Safe subset of templating: lookups, a few helpers and filters; no loops, conditionals or code.",
    " សំណុំរងសុវត្ថិភាពនៃ template៖ ការរកមើល helper និង filter ខ្លះ គ្មាន loop ល័ក្ខខ័ណ្ឌ ឬកូដទេ។",
  ]),
  related: ["mock-api-endpoint-builder", "mock-webhook-generator"],
  ui: { inputLanguage: "json", outputLanguage: "text" },
  run: fromText((text, o) => {
    const reqText = (o.str("request", "GET / HTTP/1.1", false, null, 100000) ?? "").trim() || "GET /";
    const msg = parseHttpMessage(reqText);
    if (msg.kind !== "request")
      return fail("BAD_REQUEST", ["The request must be a request line, not a response.", "សំណើត្រូវតែជាបន្ទាត់សំណើ មិនមែនការឆ្លើយតបទេ។"]);
    const target = msg.target ?? "/";
    const qi = target.indexOf("?");
    const path = qi < 0 ? target : target.slice(0, qi);
    const headers: Record<string, string> = {};
    for (const h of msg.headers) if (safeKey(h.name.toLowerCase())) headers[h.name.toLowerCase()] = h.value;
    let body: unknown = msg.body || undefined;
    if (msg.body) {
      try {
        body = JSON.parse(msg.body);
      } catch {
        /* text body */
      }
    }
    const params: Record<string, string> = {};
    const route = o.str("route", "", false, null, 300) ?? "";
    if (route) {
      const { re, names } = routeRegex(route);
      const m = re.exec(path);
      names.forEach((n, i) => {
        if (m && safeKey(n)) params[n] = decodeURIComponent(m[i + 1] ?? "");
      });
    }
    const res = renderTemplate(text, {
      request: { method: msg.method, path, query: parseQueryString(qi < 0 ? "" : target.slice(qi + 1)), headers, body, params },
      seed: seedOf(o),
      locale: locOf(o),
      now: Date.UTC(2024, 0, 1),
    });
    const ct = o.str("contentType", "application/json") ?? "";
    let note = "";
    if (/json/i.test(ct)) {
      try {
        JSON.parse(res.text);
      } catch (e) {
        note = `\n# Warning: the rendered body is not valid JSON (${e instanceof Error ? e.message : ""}). Quote string values in the template.`;
      }
    }
    const status = o.int("status", 200, 100, 599);
    return out(
      `${rawResponse(status, ct ? { "Content-Type": ct } : {}, res.text)}\n# Variables used: ${res.used.join(", ") || "(none)"}\n# Unresolved (rendered empty): ${res.unresolved.join(", ") || "(none)"}${note}\n`,
      "dynamic-response.txt",
      "text/plain",
      { used: res.used.length, unresolved: res.unresolved.length },
    );
  }),
});

// ------------------------------------------------------------------ schema data

const schemaData = defineTool({
  nameKh: "កម្មវិធីបង្កើតទិន្នន័យ Mock ពី JSON Schema",
  desc: [
    "Generates N records valid against a JSON Schema (or a component of an OpenAPI document via a $ref) with seeded values: formats, patterns, enums, min/max, multipleOf, allOf and oneOf, and verifies every record with Ajv.",
    "បង្កើតកំណត់ត្រា N ដែលត្រឹមត្រូវតាម JSON Schema (ឬ component នៃឯកសារ OpenAPI តាម $ref) ដោយតម្លៃតាម seed៖ format pattern enum min/max multipleOf allOf និង oneOf ហើយផ្ទៀងផ្ទាត់គ្រប់កំណត់ត្រាដោយ Ajv។",
  ],
  use: ["Use it to produce valid fixtures from the schema you already maintain.", "ប្រើវាដើម្បីបង្កើត fixture ត្រឹមត្រូវពី schema ដែលអ្នកថែទាំរួចហើយ។"],
  kind: "generator",
  options: [
    box(
      "A JSON Schema (JSON or YAML), or an OpenAPI document together with the schemaRef option.",
      "JSON Schema (JSON ឬ YAML) ឬឯកសារ OpenAPI ជាមួយជម្រើស schemaRef។",
    ),
    tx(
      "schemaRef",
      "",
      "Local $ref of the schema inside an OpenAPI document, for example #/components/schemas/Pet.",
      "$ref ក្នុងឯកសារ OpenAPI ឧទាហរណ៍ #/components/schemas/Pet។",
    ),
    countOpt(5, 500),
    se(
      "format",
      ["json", "ndjson"],
      "json",
      "Output as a JSON array or one JSON object per line.",
      "លទ្ធផលជាអារេ JSON ឬ object JSON មួយក្នុងមួយបន្ទាត់។",
    ),
    bo("optional", true, "Include optional properties.", "រួមបញ្ចូលលក្ខណៈស្រេចចិត្ត។"),
    seedOpt(),
    localeOpt(),
  ],
  samples: [
    {
      input:
        '{"type":"object","required":["id","email"],"properties":{"id":{"type":"string","format":"uuid"},"email":{"type":"string","format":"email"},"age":{"type":"integer","minimum":18,"maximum":65},"tier":{"enum":["free","pro"]}}}',
      options: { count: 3 },
    },
    { input: OPENAPI_SAMPLE, options: { schemaRef: "#/components/schemas/Pet", count: 4, format: "ndjson", locale: "km", seed: "s2" } },
  ],
  limits: lim([
    "Supported keywords are the common ones; unsupported keywords are ignored, which the Ajv check then reports.",
    " keyword ដែលគាំទ្រគឺធម្មតា keyword ដែលមិនគាំទ្រត្រូវបានមិនអើពើ ហើយការពិនិត្យ Ajv នឹងរាយការណ៍។",
  ]),
  related: ["api-test-dataset-generator", "mock-api-response-generator"],
  ui: { inputLanguage: "json", outputLanguage: "json" },
  run: fromText((text, o) => {
    const doc = parseDoc(text, "schema");
    const ref = (o.str("schemaRef", "", false, null, 300) ?? "").trim();
    let schema: unknown = doc;
    if (ref) {
      schema = resolveRef(doc, ref);
      if (schema === undefined)
        return fail("BAD_REF", ["The reference {r} was not found in the document.", "រកមិនឃើញ reference {r} ក្នុងឯកសារទេ។"], { r: ref });
    } else if (isObj(doc) && (doc.openapi || doc.swagger))
      return fail("NEED_REF", [
        "This is an OpenAPI document: set schemaRef, for example #/components/schemas/Pet.",
        "នេះជាឯកសារ OpenAPI៖ កំណត់ schemaRef ឧទាហរណ៍ #/components/schemas/Pet។",
      ]);
    const f = new Faker(seedOf(o), locOf(o));
    const n = o.int("count", 5, 1, 500);
    const items = Array.from({ length: n }, () => genFromSchema(schema, { faker: f, root: doc, optional: o.bool("optional", true) }));
    const problems = items.flatMap((it, i) =>
      validateAgainst(schema, doc, it)
        .slice(0, 3)
        .map((p) => `record ${i}: ${p}`),
    );
    const body =
      o.str("format", "json") === "ndjson" ? items.map((x) => JSON.stringify(x)).join("\n") + "\n" : JSON.stringify(items, null, 2) + "\n";
    return out(body, o.str("format", "json") === "ndjson" ? "mock-data.ndjson" : "mock-data.json", "application/json", {
      records: n,
      valid: problems.length === 0,
      problems: problems.length,
    });
  }),
});

// ------------------------------------------------------------------ OpenAPI server, samples, dataset

const SERVER_TARGETS = ["express", "node", "spring", "wiremock", "mockserver", "prism"] as const;
const openApiServer = defineTool({
  nameKh: "កម្មវិធីបង្កើត OpenAPI Mock Server",
  desc: [
    "Turns an OpenAPI 3 or Swagger 2 document into a mock server (Express, Node http, Spring, WireMock, MockServer or a Prism command): uses the documented examples or, if you switch that off, generates fresh data from every response schema, keeps the server base path and flags protected operations.",
    "បំប្លែងឯកសារ OpenAPI 3 ឬ Swagger 2 ទៅជា mock server (Express Node http Spring WireMock MockServer ឬពាក្យបញ្ជា Prism)៖ ប្រើឧទាហរណ៍ដែលមានឯកសារ ឬបើអ្នកបិទវា បង្កើតទិន្នន័យថ្មីពីគ្រប់ schema ឆ្លើយតប រក្សាផ្លូវមូលដ្ឋាន server និងសម្គាល់ប្រតិបត្តិការដែលការពារ។",
  ],
  use: [
    "Use it when the OpenAPI document is the source of truth and the front end needs a server today.",
    "ប្រើវាពេលឯកសារ OpenAPI ជាប្រភពពិត ហើយ front end ត្រូវការ server ថ្ងៃនេះ។",
  ],
  kind: "generator",
  options: [
    box("An OpenAPI 3.x or Swagger 2.0 document (JSON or YAML).", "ឯកសារ OpenAPI 3.x ឬ Swagger 2.0 (JSON ឬ YAML)។"),
    se("target", [...SERVER_TARGETS], "express", "Server flavour to generate.", "ប្រភេទ server ដែលត្រូវបង្កើត។"),
    bo("useExamples", true, "Use the examples in the document; off = generate from schemas.", "ប្រើឧទាហរណ៍ក្នុងឯកសារ បិទ = បង្កើតពី schema។"),
    delayOpt(0),
    tx("package", "com.example.mock", "Java package for the Spring target.", "ឈ្មោះ package Java សម្រាប់ Spring។"),
    seedOpt(),
    localeOpt(),
  ],
  samples: [
    { input: OPENAPI_SAMPLE, options: {} },
    { input: OPENAPI_SAMPLE, options: { target: "wiremock", useExamples: false, delayMs: 100, locale: "km", seed: "oa" } },
  ],
  limits: lim([
    "Only local $ref schemas and the first 2xx response of each operation are used; callbacks and links are ignored.",
    " ប្រើតែ schema $ref ក្នុងឯកសារ និងការឆ្លើយតប 2xx ដំបូងនៃប្រតិបត្តិការនីមួយៗ callback និង links ត្រូវបានមិនអើពើ។",
  ]),
  related: ["mock-api-server", "mock-rest-api-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "code" },
  run: fromText((text, o) => {
    const eps = parseEndpoints(text);
    if (!/^[{[]/.test(text.trim()) && !/^(openapi|swagger)\s*:/m.test(text))
      return fail("NOT_OPENAPI", [
        "This tool needs an OpenAPI or Swagger document (JSON or YAML), not an endpoint list.",
        "ឧបករណ៍នេះត្រូវការឯកសារ OpenAPI ឬ Swagger (JSON ឬ YAML) មិនមែនបញ្ជី endpoint ទេ។",
      ]);
    if (!o.bool("useExamples", true)) for (const e of eps) e.responseExample = undefined;
    const def = defFromInput(text, seedOf(o), locOf(o), o.int("delayMs", 0, 0, 60000), "openapi-mock", { requireOpenApi: true });
    if (!o.bool("useExamples", true)) {
      // regenerate bodies from schemas only
      def.routes.forEach((r, i) => {
        const b = exampleResponse(eps[i], `${seedOf(o)}:${i}`, locOf(o));
        if (b !== undefined && r.status !== 204) r.body = b;
      });
    }
    const code = serverCode(def, o.choice("target", SERVER_TARGETS, "express"), o.str("package", "com.example.mock") ?? "com.example.mock");
    return out(code.text, code.file, "text/plain", { routes: def.routes.length, basePath: def.basePath || "/" });
  }),
});

const sampleRequests = defineTool({
  nameKh: "កម្មវិធីបង្កើតសំណើគំរូ API",
  desc: [
    "Writes a ready-to-send sample request for every endpoint (path parameters filled, required query parameters, a schema-driven JSON body, auth placeholder) as cURL, raw HTTP or JSON.",
    "សរសេរសំណើគំរូដែលរួចរាល់ផ្ញើសម្រាប់គ្រប់ endpoint (បំពេញប៉ារ៉ាម៉ែត្រផ្លូវ ប៉ារ៉ាម៉ែត្រ query ចាំបាច់ ខ្លឹមសារ JSON តាម schema កន្លែងដាក់ auth) ជា cURL HTTP ឆៅ ឬ JSON។",
  ],
  use: [
    "Use it to fill documentation, Postman or test fixtures with correct example requests.",
    "ប្រើវាដើម្បីបំពេញឯកសារ Postman ឬ fixture តេស្តដោយសំណើគំរូត្រឹមត្រូវ។",
  ],
  kind: "generator",
  options: [
    box("Endpoints or an OpenAPI/Swagger document.", "endpoint ឬឯកសារ OpenAPI/Swagger។"),
    se("format", ["curl", "http", "json"], "curl", "Output format.", "ទម្រង់លទ្ធផល។"),
    tx(
      "baseUrl",
      "",
      "Base URL (empty = the first OpenAPI server or https://api.example.test).",
      "URL មូលដ្ឋាន (ទទេ = server ដំបូងនៃ OpenAPI ឬ https://api.example.test)។",
    ),
    seedOpt(),
    localeOpt(),
  ],
  samples: [{ input: LIST_SAMPLE }, { input: OPENAPI_SAMPLE, options: { format: "http", locale: "km", seed: "q" } }],
  limits: lim(["Secrets are placeholders (<TOKEN>); nothing is sent.", " secret គឺជាកន្លែងដាក់ (<TOKEN>) គ្មានអ្វីត្រូវផ្ញើទេ។"]),
  related: ["api-sample-response-generator", "mock-api-server"],
  ui: { inputLanguage: "yaml", outputLanguage: "text" },
  run: fromText((text, o) => {
    const eps = parseEndpoints(text);
    const base = (o.str("baseUrl", "", false, null, 500) || serverUrlOf(text, "https://api.example.test")).replace(/\/$/, "");
    const fmt = o.choice("format", ["curl", "http", "json"] as const, "curl");
    const seed = seedOf(o);
    const blocks = eps.map((ep, i) => {
      const spec = emptyRequest();
      spec.method = ep.method;
      const q = ep.params
        .filter((p) => p.in === "query" && p.required)
        .map((p) => `${encodeURIComponent(p.name)}=1`)
        .join("&");
      spec.url = base + concretePath(ep, `${seed}:${i}`) + (q ? "?" + q : "");
      setHeader(spec, "Accept", "application/json");
      const body = exampleRequestBody(ep, `${seed}:${i}`, locOf(o));
      if (body !== undefined) {
        setHeader(spec, "Content-Type", "application/json");
        spec.body = { kind: "json", text: JSON.stringify(body) };
      }
      if (ep.auth) setHeader(spec, "Authorization", "Bearer <TOKEN>");
      const head = `# ${ep.method} ${ep.path}${ep.summary ? " - " + ep.summary : ""}`;
      return `${head}\n${fmt === "curl" ? toCurl(spec, { multiline: true }) : fmt === "http" ? toRawHttp(spec).replace(/\r\n/g, "\n") : JSON.stringify({ method: spec.method, url: spec.url, headers: Object.fromEntries(spec.headers.map((h) => [h.name, h.value])), ...(body !== undefined ? { body } : {}) }, null, 2)}`;
    });
    return out(blocks.join("\n\n") + "\n", "sample-requests.txt", "text/plain", { requests: eps.length });
  }),
});

const sampleResponses = defineTool({
  nameKh: "កម្មវិធីបង្កើតការឆ្លើយតបគំរូ API",
  desc: [
    "Writes a sample response for every endpoint (status line, Content-Type, body from the documented example or generated from the response schema) and checks each generated body against its schema.",
    "សរសេរការឆ្លើយតបគំរូសម្រាប់គ្រប់ endpoint (បន្ទាត់ស្ថានភាព Content-Type ខ្លឹមសារពីឧទាហរណ៍ដែលមានឯកសារ ឬបង្កើតពី schema ឆ្លើយតប) ហើយពិនិត្យខ្លឹមសារនីមួយៗតាម schema របស់វា។",
  ],
  use: [
    "Use it to document responses or to seed tests with realistic bodies that are known to match the schema.",
    "ប្រើវាដើម្បីចងក្រងឯកសារការឆ្លើយតប ឬបញ្ចូលតេស្តដោយខ្លឹមសារជាក់ស្តែងដែលដឹងថាត្រូវតាម schema។",
  ],
  kind: "generator",
  options: [
    box("Endpoints or an OpenAPI/Swagger document.", "endpoint ឬឯកសារ OpenAPI/Swagger។"),
    bo("useExamples", true, "Prefer documented examples over generated data.", "ចូលចិត្តឧទាហរណ៍ដែលមានឯកសារជាងទិន្នន័យដែលបង្កើត។"),
    seedOpt(),
    localeOpt(),
  ],
  samples: [{ input: LIST_SAMPLE }, { input: OPENAPI_SAMPLE, options: { useExamples: false, locale: "km", seed: "r" } }],
  limits: lim([
    "Endpoint lists have no schema, so a generic body is produced and no schema check is possible.",
    " បញ្ជី endpoint គ្មាន schema ដូច្នេះខ្លឹមសារទូទៅត្រូវបានបង្កើត ហើយមិនអាចពិនិត្យ schema បានទេ។",
  ]),
  related: ["api-sample-request-generator", "mock-api-response-generator"],
  ui: { inputLanguage: "yaml", outputLanguage: "text" },
  run: fromText((text, o) => {
    const eps = parseEndpoints(text);
    const seed = seedOf(o);
    let bad = 0;
    const blocks = eps.map((ep, i) => {
      if (!o.bool("useExamples", true)) ep.responseExample = undefined;
      const body = exampleResponse(ep, `${seed}:${i}`, locOf(o));
      let check = "no schema in the input, not validated";
      if (ep.responseSchema !== undefined && body !== undefined) {
        const p = validateAgainst(ep.responseSchema, ep.root, body);
        check = p.length ? `SCHEMA MISMATCH: ${p.slice(0, 3).join("; ")}` : "valid against the response schema";
        if (p.length) bad++;
      }
      return `# ${ep.method} ${ep.path} (${check})\n${rawResponse(ep.status, ep.status === 204 || body === undefined ? {} : { "Content-Type": ep.contentType ?? "application/json" }, body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body, null, 2))}`;
    });
    return out(blocks.join("\n"), "sample-responses.txt", "text/plain", { responses: eps.length, mismatches: bad });
  }),
});

const FORMATS_DS = ["json", "ndjson", "csv", "sql"] as const;
const datasetGen = defineTool({
  nameKh: "កម្មវិធីបង្កើត Test Dataset API",
  desc: [
    "Generates a seeded test dataset from a field list and writes it as JSON, NDJSON, CSV (with spreadsheet formula protection) or SQL INSERT statements with quoted identifiers and escaped strings.",
    "បង្កើតសំណុំទិន្នន័យសាកល្បងតាម seed ពីបញ្ជីវាល ហើយសរសេរជា JSON NDJSON CSV (ជាមួយការការពារ formula ក្នុង spreadsheet) ឬសេចក្តី SQL INSERT ជាមួយ identifier ដែលដាក់ក្នុងសញ្ញាដកស្រង់ និងខ្សែអក្សរដែល escape។",
  ],
  use: [
    "Use it to load a test database, seed a spreadsheet or send bulk records to an API under test.",
    "ប្រើវាដើម្បីផ្ទុកមូលដ្ឋានទិន្នន័យសាកល្បង បញ្ចូល spreadsheet ឬផ្ញើកំណត់ត្រាច្រើនទៅ API ដែលកំពុងសាកល្បង។",
  ],
  kind: "generator",
  options: [
    FIELDS_BOX,
    se("format", [...FORMATS_DS], "json", "Output format.", "ទម្រង់លទ្ធផល។"),
    tx("table", "users", "Table name for SQL output.", "ឈ្មោះតារាងសម្រាប់លទ្ធផល SQL។"),
    countOpt(10, 5000),
    bo(
      "csvSafe",
      true,
      "CSV: prefix cells that start with = + - @ so spreadsheets do not run them as formulas.",
      "CSV៖ ដាក់បុព្វបទលើក្រឡាដែលចាប់ផ្តើមដោយ = + - @ ដើម្បីកុំឲ្យ spreadsheet ដំណើរការជា formula។",
    ),
    nu("batch", 50, 1, 1000, "SQL: rows per INSERT statement.", "SQL៖ ចំនួនជួរក្នុងមួយសេចក្តី INSERT។"),
    seedOpt(),
    localeOpt(),
  ],
  samples: [
    { options: { count: 4 } },
    {
      input: "sku:pattern(^[A-Z]{3}-[0-9]{4}$)\nname:sentence\nnote:const(=SUM(A1))\nprice:float(1,99)\nactive:bool",
      options: { format: "sql", table: "products", count: 5, batch: 2, locale: "km", seed: "ds" },
    },
  ],
  limits: lim([
    "SQL uses standard quoting; review dialect specifics (for example MySQL backticks) before loading.",
    " SQL ប្រើសញ្ញាដកស្រង់ស្តង់ដារ សូមពិនិត្យលក្ខណៈពិសេសនៃ dialect (ឧទាហរណ៍ backtick របស់ MySQL) មុនផ្ទុក។",
  ]),
  related: ["json-schema-mock-data-generator", "api-test-data-generator"],
  ui: { inputLanguage: "text", outputLanguage: "text" },
  run: fromBoth((text, o) => {
    const fields = parseFields(text || DEFAULT_FIELDS);
    const rows = makeRows(fields, o.int("count", 10, 1, 5000), seedOf(o), locOf(o));
    const fmt = o.choice("format", FORMATS_DS, "json");
    let body: string;
    if (fmt === "json") body = JSON.stringify(rows, null, 2) + "\n";
    else if (fmt === "ndjson") body = rows.map((r) => JSON.stringify(r)).join("\n") + "\n";
    else if (fmt === "csv")
      body =
        [
          fields.map((f) => csvCell(f.name, false)).join(","),
          ...rows.map((r) => fields.map((f) => csvCell(r[f.name], o.bool("csvSafe", true))).join(",")),
        ].join("\r\n") + "\r\n";
    else {
      const table = sqlIdent(o.str("table", "items") ?? "items");
      const cols = fields.map((f) => sqlIdent(f.name)).join(", ");
      const lit = (v: unknown): string =>
        v === null || v === undefined
          ? "NULL"
          : typeof v === "number"
            ? Number.isFinite(v)
              ? String(v)
              : "NULL"
            : typeof v === "boolean"
              ? v
                ? "TRUE"
                : "FALSE"
              : sqlStr(String(v));
      const stmts: string[] = [];
      const batch = o.int("batch", 50, 1, 1000);
      for (let i = 0; i < rows.length; i += batch)
        stmts.push(
          `INSERT INTO ${table} (${cols}) VALUES\n${rows
            .slice(i, i + batch)
            .map((r) => `  (${fields.map((f) => lit(r[f.name])).join(", ")})`)
            .join(",\n")};`,
        );
      body = stmts.join("\n") + "\n";
    }
    return out(
      body,
      `dataset.${fmt === "sql" ? "sql" : fmt === "csv" ? "csv" : fmt === "ndjson" ? "ndjson" : "json"}`,
      fmt === "csv" ? "text/csv" : "text/plain",
      { rows: rows.length },
    );
  }),
});

export const MOCK_TOOLS_2: ApiToolMap = {
  "mock-webhook-generator": webhookGen,
  "mock-authentication-api": authApi,
  "mock-crud-api-generator": crudGen,
  "mock-paginated-api-generator": paginated,
  "mock-error-response-generator": errorGen,
  "mock-api-delay-simulator": delaySim,
  "mock-api-timeout-simulator": timeoutSim,
  "mock-api-rate-limit-simulator": rateSim,
  "mock-api-status-code-simulator": statusSim,
  "mock-api-response-header-generator": headerGen,
  "mock-api-dynamic-response-builder": dynamicBuilder,
  "json-schema-mock-data-generator": schemaData,
  "openapi-mock-server-generator": openApiServer,
  "api-sample-request-generator": sampleRequests,
  "api-sample-response-generator": sampleResponses,
  "api-test-dataset-generator": datasetGen,
};
void simulate;
void formatSim;
void jsonOut;
void ({} as MockRoute);
