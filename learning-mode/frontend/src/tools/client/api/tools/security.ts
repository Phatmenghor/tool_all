/* API Tools: security (part 1: headers, OpenAPI auth checks, CORS, rate limits, configuration analysis). Part 2 lives in security-2.ts. */
import { parse as parseYaml } from "yaml";
import { fail, fromBoth, fromForm, out, pick, type ApiToolMap } from "../core/spec";
import { A, B, N, NET_OPTS, S, T, bullets, humanDuration, isoOf, prng, report, runNetwork, type Section } from "../core/authlib";
import {
  analyzeCors,
  detect,
  hall,
  hget,
  maskHit,
  parseHeaderBlock,
  preflightCurl,
  scoreSections,
  sens,
  type Finding,
  type Severity,
} from "../core/seclib";
import type { RequestSpec } from "../core/request";
import { parseHttpUrl } from "../core/request";
import { SECURITY_TOOLS_2 } from "./security-2";

// ---------------------------------------------------------------- 1 security headers
const headerChecker = sens({
  nameKh: "កម្មវិធីពិនិត្យ API Security Header",
  desc: [
    "Scores pasted response headers: HSTS, CSP, nosniff, Referrer-Policy, Permissions-Policy, COOP/COEP/CORP, cache rules for authenticated data, cookies and server banner leaks.",
    "ផ្តល់ពិន្ទុ header ឆ្លើយតបដែលបិទភ្ជាប់៖ HSTS, CSP, nosniff, Referrer-Policy, Permissions-Policy, COOP/COEP/CORP ច្បាប់ cache សម្រាប់ទិន្នន័យផ្ទៀងផ្ទាត់ cookie និងការលេចធ្លាយ banner ម៉ាស៊ីនមេ។",
  ],
  use: [
    "Use it before release to see which security headers an API or gateway forgets and the exact fix for each.",
    "ប្រើមុនចេញផ្សាយដើម្បីមើលថា header សុវត្ថិភាពណាដែល API ឬ gateway ភ្លេច និងវិធីកែលម្អសម្រាប់នីមួយៗ។",
  ],
  kind: "analyzer",
  options: [
    {
      name: "input",
      type: "textarea",
      required: true,
      desc: [
        "Pasted response headers (status line optional), one `Name: value` per line.",
        "header ឆ្លើយតបដែលបិទភ្ជាប់ (បន្ទាត់ status ជាជម្រើស) មួយបន្ទាត់ `ឈ្មោះ: តម្លៃ`។",
      ],
    },
    S(
      "kind",
      ["api", "html"],
      "api",
      "Response type: JSON/API responses need less than HTML pages.",
      "ប្រភេទឆ្លើយតប៖ JSON/API ត្រូវការតិចជាងទំព័រ HTML ។",
    ),
    B(
      "authenticated",
      true,
      "The response carries user-specific or authenticated data (needs no-store).",
      "ការឆ្លើយតបផ្ទុកទិន្នន័យអ្នកប្រើ ឬទិន្នន័យផ្ទៀងផ្ទាត់ (ត្រូវការ no-store)។",
    ),
  ],
  samples: [
    {
      input:
        "HTTP/1.1 200 OK\nContent-Type: application/json\nStrict-Transport-Security: max-age=63072000; includeSubDomains; preload\nX-Content-Type-Options: nosniff\nCache-Control: no-store\nContent-Security-Policy: default-src 'none'; frame-ancestors 'none'\nReferrer-Policy: no-referrer",
    },
    {
      input:
        "HTTP/1.1 200 OK\nServer: nginx/1.18.0 (Ubuntu)\nX-Powered-By: Express\nContent-Type: text/html\nStrict-Transport-Security: max-age=300\nContent-Security-Policy: default-src * 'unsafe-inline'\nSet-Cookie: sid=abc; Path=/\nAccess-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true",
      options: { kind: "html" },
    },
  ],
  limits: [
    "Only the pasted headers are judged; a header set on another route or by a CDN is not seen. The score is a guide, not a certification.",
    "វាយតម្លៃតែ header ដែលបិទភ្ជាប់៖ header នៅ route ផ្សេង ឬដោយ CDN មិនត្រូវបានឃើញទេ។ ពិន្ទុជាការណែនាំ មិនមែនវិញ្ញាបនបត្រទេ។",
  ],
  related: ["api-https-configuration-checker", "api-cors-tester", "api-sensitive-header-detector"],
  run: fromBoth((text, o) => {
    const h = parseHeaderBlock(text);
    const html = o.choice("kind", ["api", "html"] as const, "api") === "html";
    const f: Finding[] = [];
    const add = (severity: Severity, id: string, title: string, fix?: string) => f.push({ severity, id, title, fix });
    const hsts = hget(h, "strict-transport-security");
    if (!hsts)
      add(
        "high",
        "HSTS-MISSING",
        "Strict-Transport-Security is missing.",
        "Strict-Transport-Security: max-age=63072000; includeSubDomains",
      );
    else {
      const age = Number(/max-age=(\d+)/i.exec(hsts)?.[1] ?? 0);
      if (age < 15552000) add("medium", "HSTS-SHORT", `HSTS max-age ${age} s is shorter than 180 days.`, "Use max-age=31536000 or more.");
      else add("pass", "HSTS-OK", `HSTS max-age ${humanDuration(age)}.`);
      if (!/includesubdomains/i.test(hsts))
        add("low", "HSTS-SUBDOMAINS", "HSTS does not include sub-domains.", "Add includeSubDomains once every sub-domain serves HTTPS.");
    }
    const csp = hget(h, "content-security-policy");
    if (!csp)
      add(
        html ? "medium" : "low",
        "CSP-MISSING",
        "Content-Security-Policy is missing.",
        html
          ? "Start with default-src 'self'; object-src 'none'; frame-ancestors 'none'"
          : "For JSON APIs: Content-Security-Policy: default-src 'none'; frame-ancestors 'none'",
      );
    else {
      if (/'unsafe-inline'|'unsafe-eval'/.test(csp))
        add("medium", "CSP-UNSAFE", "CSP allows 'unsafe-inline' or 'unsafe-eval', which defeats XSS protection.", "Use nonces or hashes.");
      if (/(^|[\s;])(default-src|script-src)[^;]*\s\*(\s|;|$)/.test(csp) || /\sdata:/.test(/script-src[^;]*/.exec(csp)?.[0] ?? ""))
        add("medium", "CSP-WILDCARD", "CSP allows any source for scripts or default-src.", "List explicit hosts.");
      if (!/frame-ancestors/.test(csp) && !hget(h, "x-frame-options"))
        add("low", "FRAME", "No clickjacking protection (frame-ancestors or X-Frame-Options).", "frame-ancestors 'none'");
    }
    if (!csp && !hget(h, "x-frame-options") && html)
      add("medium", "FRAME", "No clickjacking protection.", "X-Frame-Options: DENY or CSP frame-ancestors 'none'");
    if (!/nosniff/i.test(hget(h, "x-content-type-options") ?? ""))
      add("medium", "NOSNIFF", "X-Content-Type-Options: nosniff is missing.", "X-Content-Type-Options: nosniff");
    const rp = hget(h, "referrer-policy");
    if (!rp) add("low", "REFERRER", "Referrer-Policy is missing.", "Referrer-Policy: no-referrer");
    else if (/unsafe-url|no-referrer-when-downgrade/.test(rp))
      add("medium", "REFERRER-LEAK", `Referrer-Policy ${rp} leaks full URLs.`, "no-referrer or strict-origin-when-cross-origin");
    if (!hget(h, "permissions-policy"))
      add("low", "PERMISSIONS", "Permissions-Policy is missing.", "Permissions-Policy: geolocation=(), camera=(), microphone=()");
    if (html) {
      if (!hget(h, "cross-origin-opener-policy"))
        add("low", "COOP", "Cross-Origin-Opener-Policy is missing.", "Cross-Origin-Opener-Policy: same-origin");
      if (!hget(h, "cross-origin-resource-policy"))
        add("low", "CORP", "Cross-Origin-Resource-Policy is missing.", "Cross-Origin-Resource-Policy: same-site");
      if (!hget(h, "cross-origin-embedder-policy"))
        add("info", "COEP", "Cross-Origin-Embedder-Policy is missing (needed only for cross-origin isolation).");
    }
    if (o.bool("authenticated", true)) {
      const cc = (hget(h, "cache-control") ?? "").toLowerCase();
      if (!cc)
        add(
          "high",
          "CACHE-MISSING",
          "No Cache-Control on an authenticated response: shared caches may store it.",
          "Cache-Control: no-store",
        );
      else if (!/no-store|private/.test(cc))
        add(
          "high",
          "CACHE-PUBLIC",
          `Cache-Control "${cc}" allows caching of authenticated data.`,
          "Cache-Control: no-store (or at least private)",
        );
      else add("pass", "CACHE-OK", `Cache-Control: ${cc}`);
    }
    for (const n of ["server", "x-powered-by", "x-aspnet-version", "x-aspnetmvc-version", "x-generator"]) {
      const v = hget(h, n);
      if (v && (/\d/.test(v) || n !== "server"))
        add(
          "low",
          "BANNER",
          `${n}: ${v} reveals the technology${/\d/.test(v) ? " and version" : ""}.`,
          "Remove or genericise the header (server_tokens off; app.disable('x-powered-by')).",
        );
    }
    if (/^1/.test(hget(h, "x-xss-protection") ?? ""))
      add("low", "XSS-AUDITOR", "X-XSS-Protection: 1 is obsolete and can create vulnerabilities.", "X-XSS-Protection: 0 (rely on CSP)");
    if (hget(h, "access-control-allow-origin") === "*" && /true/i.test(hget(h, "access-control-allow-credentials") ?? ""))
      add("high", "CORS-STAR-CREDS", "CORS wildcard together with credentials.", "Echo an allow-listed origin and add Vary: Origin.");
    for (const c of hall(h, "set-cookie")) {
      const name = c.split("=")[0];
      if (!/;\s*secure/i.test(c)) add("medium", "COOKIE-SECURE", `Cookie ${name} lacks Secure.`, "Add Secure");
      if (!/;\s*httponly/i.test(c)) add("medium", "COOKIE-HTTPONLY", `Cookie ${name} lacks HttpOnly.`, "Add HttpOnly");
      if (!/;\s*samesite=/i.test(c)) add("low", "COOKIE-SAMESITE", `Cookie ${name} lacks SameSite.`, "Add SameSite=Lax (or Strict)");
    }
    return out(report([...scoreSections(f)]), "security-headers.txt", "text/plain", { score: scoreSections(f)[0][1] });
  }),
});

// ---------------------------------------------------------------- 2-3 OpenAPI auth / authz checks
const METHODS = ["get", "put", "post", "delete", "patch", "options", "head"] as const;
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
function loadSpec(text: string): Obj {
  let v: unknown;
  try {
    v = parseYaml(text, { maxAliasCount: 50 });
  } catch (e) {
    return fail("BAD_SPEC", ["The text is not valid JSON or YAML: {d}", "អត្ថបទមិនមែនជា JSON ឬ YAML ត្រឹមត្រូវទេ៖ {d}"], {
      d: e instanceof Error ? e.message.split("\n")[0] : "error",
    });
  }
  if (!isObj(v) || !(v.openapi || v.swagger))
    return fail("BAD_SPEC", [
      "This is not an OpenAPI or Swagger document (no `openapi` / `swagger` key).",
      "នេះមិនមែនជាឯកសារ OpenAPI ឬ Swagger ទេ (គ្មាន key `openapi` / `swagger`)។",
    ]);
  return v;
}
interface Op {
  method: string;
  path: string;
  op: Obj;
}
function operations(spec: Obj): Op[] {
  const ops: Op[] = [];
  const paths = isObj(spec.paths) ? spec.paths : {};
  for (const [path, item] of Object.entries(paths)) {
    if (!isObj(item)) continue;
    for (const m of METHODS) if (isObj(item[m])) ops.push({ method: m, path, op: item[m] as Obj });
  }
  if (ops.length > 5000) fail("TOO_LARGE", ["At most 5000 operations.", "អតិបរមា 5000 operation ។"]);
  return ops;
}
const schemesOf = (spec: Obj): Obj =>
  isObj(spec.components) && isObj(spec.components.securitySchemes)
    ? spec.components.securitySchemes
    : isObj(spec.securityDefinitions)
      ? spec.securityDefinitions
      : {};
const reqNames = (sec: unknown): string[] => (Array.isArray(sec) ? sec.flatMap((r) => (isObj(r) ? Object.keys(r) : [])) : []);
const effectiveSecurity = (spec: Obj, op: Obj): unknown[] | undefined =>
  Array.isArray(op.security) ? op.security : Array.isArray(spec.security) ? spec.security : undefined;
const sample = (xs: string[], n = 6): string => xs.slice(0, n).join(", ") + (xs.length > n ? `, ... (+${xs.length - n})` : "");

const authChecker = sens({
  nameKh: "កម្មវិធីពិនិត្យ API Authentication Configuration",
  desc: [
    "Reads an OpenAPI/Swagger document and checks its authentication: missing or weak security schemes, API keys in the query, Basic over HTTP, deprecated OAuth flows and unauthenticated operations.",
    "អាន OpenAPI/Swagger ហើយពិនិត្យ authentication ៖ security scheme បាត់ ឬខ្សោយ API key ក្នុង query Basic លើ HTTP flow OAuth ដែលលែងប្រើ និង operation ដែលគ្មាន authentication ។",
  ],
  use: [
    "Use it in design review or CI to find endpoints that are public by accident.",
    "ប្រើក្នុងការពិនិត្យការរចនា ឬ CI ដើម្បីរក endpoint ដែលសាធារណៈដោយចៃដន្យ។",
  ],
  kind: "analyzer",
  options: [
    {
      name: "input",
      type: "textarea",
      required: true,
      desc: ["The OpenAPI 3.x or Swagger 2.0 document (JSON or YAML).", "ឯកសារ OpenAPI 3.x ឬ Swagger 2.0 (JSON ឬ YAML)។"],
    },
  ],
  samples: [
    {
      input:
        'openapi: 3.0.3\ninfo: {title: t, version: "1"}\nservers: [{url: "https://api.example.com"}]\ncomponents:\n  securitySchemes:\n    bearer: {type: http, scheme: bearer, bearerFormat: JWT}\nsecurity: [{bearer: []}]\npaths:\n  /items: {get: {responses: {"200": {description: ok}}}}\n  /health: {get: {security: [], responses: {"200": {description: ok}}}}',
    },
    {
      input:
        '{"openapi":"3.0.0","info":{"title":"x","version":"1"},"servers":[{"url":"http://api.example.com"}],"components":{"securitySchemes":{"k":{"type":"apiKey","in":"query","name":"key"},"b":{"type":"http","scheme":"basic"},"o":{"type":"oauth2","flows":{"implicit":{"authorizationUrl":"https://a/b","scopes":{}}}}}},"paths":{"/a":{"post":{"responses":{"200":{"description":"ok"}}}},"/b":{"get":{"security":[{"k":[]},{"zzz":[]}],"responses":{}}}}}',
    },
  ],
  limits: [
    "Static analysis of the document only: it cannot know what the running service really enforces. Use the API Key / JWT testers to check behaviour.",
    "វិភាគឯកសារតែប៉ុណ្ណោះ៖ មិនអាចដឹងអ្វីដែលសេវាកំពុងដំណើរការតម្រូវពិតទេ។ ប្រើឧបករណ៍សាកល្បង API Key / JWT ដើម្បីពិនិត្យឥរិយាបថ។",
  ],
  related: ["api-authorization-configuration-checker", "api-security-configuration-analyzer", "owasp-api-security-checklist"],
  run: fromBoth((text) => {
    const spec = loadSpec(text);
    const schemes = schemesOf(spec);
    const f: Finding[] = [];
    const add = (severity: Severity, id: string, title: string, fix?: string) => f.push({ severity, id, title, fix });
    if (!Object.keys(schemes).length)
      add(
        "high",
        "AUTH-NO-SCHEMES",
        "The document defines no security schemes: authentication is undocumented or absent.",
        "Add components.securitySchemes and a global `security` requirement.",
      );
    const servers = Array.isArray(spec.servers) ? spec.servers.map((s) => (isObj(s) ? String(s.url ?? "") : "")) : [];
    const plain = servers.filter((u) => /^http:\/\//i.test(u) && !/localhost|127\.0\.0\.1/.test(u));
    const swaggerHttp = Array.isArray(spec.schemes) && spec.schemes.includes("http");
    for (const [name, s] of Object.entries(schemes)) {
      if (!isObj(s)) continue;
      const type = String(s.type ?? "");
      if ((type === "http" && String(s.scheme).toLowerCase() === "basic") || type === "basic")
        add(
          plain.length || swaggerHttp ? "high" : "medium",
          "AUTH-BASIC",
          `Scheme "${name}" is HTTP Basic${plain.length || swaggerHttp ? " and the API is reachable over plain HTTP" : ""}.`,
          "Use OAuth 2.0 / bearer tokens, and HTTPS only.",
        );
      if (type === "apiKey" && s.in === "query")
        add(
          "high",
          "AUTH-KEY-QUERY",
          `API key "${name}" travels in the query string: it ends up in logs, history and Referer.`,
          "Move it to a header.",
        );
      if (type === "apiKey" && s.in === "cookie") add("low", "AUTH-KEY-COOKIE", `API key "${name}" is a cookie: add CSRF protection.`);
      if (type === "http" && String(s.scheme).toLowerCase() === "bearer" && !s.bearerFormat)
        add("info", "AUTH-BEARER-FORMAT", `Bearer scheme "${name}" does not say bearerFormat (for example JWT).`);
      if (type === "openIdConnect" && /^http:\/\//.test(String(s.openIdConnectUrl ?? "")))
        add("high", "AUTH-OIDC-HTTP", `OpenID Connect URL of "${name}" is plain HTTP.`);
      if (type === "oauth2") {
        const flows = isObj(s.flows) ? s.flows : { [String(s.flow ?? "")]: s };
        for (const [fl, def] of Object.entries(flows)) {
          if (fl === "implicit")
            add(
              "medium",
              "AUTH-IMPLICIT",
              `OAuth flow "implicit" in "${name}" is deprecated (tokens in URLs).`,
              "Use authorizationCode with PKCE.",
            );
          if (fl === "password")
            add(
              "medium",
              "AUTH-PASSWORD",
              `OAuth flow "password" in "${name}" is deprecated (the client handles passwords).`,
              "Use authorizationCode with PKCE.",
            );
          if (isObj(def))
            for (const k of ["authorizationUrl", "tokenUrl", "refreshUrl"])
              if (/^http:\/\//.test(String(def[k] ?? "")) && !/localhost/.test(String(def[k])))
                add("high", "AUTH-OAUTH-HTTP", `${k} of "${name}" is plain HTTP.`);
        }
      }
    }
    if (plain.length) add("high", "AUTH-HTTP-SERVER", `Server(s) use plain HTTP: ${plain.join(", ")}`, "Serve the API over HTTPS only.");
    const ops = operations(spec);
    const open: string[] = [];
    const optional: string[] = [];
    const unknown = new Set<string>();
    for (const { method, path, op } of ops) {
      const sec = effectiveSecurity(spec, op);
      for (const n of reqNames(sec)) if (!(n in schemes)) unknown.add(n);
      const label = `${method.toUpperCase()} ${path}`;
      if (sec === undefined || sec.length === 0) open.push(label);
      else if (sec.some((r) => isObj(r) && Object.keys(r).length === 0)) optional.push(label);
    }
    const mutating = open.filter((l) => !/^(GET|HEAD|OPTIONS) /.test(l));
    if (mutating.length)
      add(
        "high",
        "AUTH-OPEN-WRITE",
        `${mutating.length} state-changing operation(s) without authentication: ${sample(mutating)}`,
        "Add a security requirement, or make the exception explicit and rate-limited.",
      );
    const openRead = open.filter((l) => /^(GET|HEAD|OPTIONS) /.test(l));
    if (openRead.length)
      add(
        /health|ping|status|version|docs|openapi/i.test(openRead.join(" ")) && openRead.length < 4 ? "info" : "medium",
        "AUTH-OPEN-READ",
        `${openRead.length} read operation(s) without authentication: ${sample(openRead)}`,
        "Confirm each is intentionally public.",
      );
    if (optional.length)
      add("low", "AUTH-OPTIONAL", `${optional.length} operation(s) accept anonymous OR authenticated callers: ${sample(optional)}`);
    if (unknown.size)
      add(
        "high",
        "AUTH-UNDEFINED",
        `Security requirement(s) name undefined scheme(s): ${[...unknown].join(", ")}`,
        "Define them in securitySchemes.",
      );
    if (!f.some((x) => x.severity === "high" || x.severity === "medium"))
      add("pass", "AUTH-OK", `${ops.length} operation(s) checked, no significant authentication problem found.`);
    return out(report([["Operations checked", String(ops.length)], ...scoreSections(f)]), "auth-config-check.txt");
  }),
});

const authzChecker = sens({
  nameKh: "កម្មវិធីពិនិត្យ API Authorization Configuration",
  desc: [
    "Reads an OpenAPI document and checks authorization design: scopes declared vs used, write operations guarded by read scopes, admin paths without roles, missing 401/403 responses and object-id paths.",
    "អាន OpenAPI ហើយពិនិត្យការរចនា authorization ៖ scope ដែលបានប្រកាស និងដែលបានប្រើ operation សរសេរដែលការពារដោយ scope អាន path admin គ្មាន role ខ្វះ 401/403 និង path ដែលមាន object id ។",
  ],
  use: [
    "Use it to review least privilege and to find endpoints where broken object or function level authorization is likely.",
    "ប្រើដើម្បីពិនិត្យសិទ្ធិតិចបំផុត និងរក endpoint ដែលទំនងមាន authorization កម្រិត object ឬ function ខូច។",
  ],
  kind: "analyzer",
  options: [
    {
      name: "input",
      type: "textarea",
      required: true,
      desc: ["The OpenAPI 3.x or Swagger 2.0 document (JSON or YAML).", "ឯកសារ OpenAPI 3.x ឬ Swagger 2.0 (JSON ឬ YAML)។"],
    },
  ],
  samples: [
    {
      input:
        'openapi: 3.0.3\ninfo: {title: t, version: "1"}\ncomponents:\n  securitySchemes:\n    oauth: {type: oauth2, flows: {authorizationCode: {authorizationUrl: "https://a/x", tokenUrl: "https://a/t", scopes: {orders.read: r, orders.write: w, unused: u}}}}\npaths:\n  /orders/{id}:\n    get: {security: [{oauth: ["orders.read"]}], responses: {"200": {description: ok}, "401": {description: u}, "403": {description: f}, "404": {description: n}}}\n    delete: {security: [{oauth: ["orders.read"]}], responses: {"204": {description: ok}}}\n  /admin/users:\n    get: {security: [{oauth: []}], responses: {"200": {description: ok}}}',
    },
    {
      input:
        '{"openapi":"3.0.0","info":{"title":"x","version":"1"},"components":{"securitySchemes":{"o":{"type":"oauth2","flows":{"clientCredentials":{"tokenUrl":"https://a/t","scopes":{"api":"all"}}}}}},"security":[{"o":["api","ghost"]}],"paths":{"/a":{"get":{"responses":{"200":{"description":"ok"}}}},"/users/{userId}":{"put":{"responses":{"200":{"description":"ok"}}}}}}',
    },
  ],
  limits: [
    "Static analysis only. Whether a user may touch THIS object (BOLA) can only be proven by tests against the running service.",
    "វិភាគឯកសារប៉ុណ្ណោះ។ ថាតើអ្នកប្រើអាចប៉ះ object នេះឬអត់ (BOLA) អាចបញ្ជាក់បានតែដោយការសាកល្បងលើសេវាដែលកំពុងដំណើរការ។",
  ],
  related: ["api-authentication-configuration-checker", "api-authorization-configuration-generator", "owasp-api-security-checklist"],
  run: fromBoth((text) => {
    const spec = loadSpec(text);
    const schemes = schemesOf(spec);
    const f: Finding[] = [];
    const add = (severity: Severity, id: string, title: string, fix?: string) => f.push({ severity, id, title, fix });
    const declared = new Set<string>();
    for (const s of Object.values(schemes))
      if (isObj(s) && s.type === "oauth2")
        for (const def of isObj(s.flows) ? Object.values(s.flows) : [s])
          if (isObj(def) && isObj(def.scopes)) Object.keys(def.scopes).forEach((k) => declared.add(k));
    const used = new Set<string>();
    const ops = operations(spec);
    const noResp: string[] = [];
    const no403: string[] = [];
    const idPaths: string[] = [];
    const adminOpen: string[] = [];
    const writeRead: string[] = [];
    const reqScopes = (sec: unknown): string[] =>
      Array.isArray(sec)
        ? sec.flatMap((r) => (isObj(r) ? Object.values(r).flatMap((v) => (Array.isArray(v) ? v.map(String) : [])) : []))
        : [];
    for (const g of reqScopes(spec.security)) used.add(g);
    for (const { method, path, op } of ops) {
      const sec = effectiveSecurity(spec, op);
      const scopes = reqScopes(sec);
      scopes.forEach((s) => used.add(s));
      const label = `${method.toUpperCase()} ${path}`;
      const secured = !!sec && sec.length > 0 && !sec.every((r) => isObj(r) && Object.keys(r).length === 0);
      const resp = isObj(op.responses) ? Object.keys(op.responses) : [];
      if (secured) {
        if (!resp.includes("401") && !resp.includes("default")) noResp.push(label);
        if (!resp.includes("403") && !resp.includes("default")) no403.push(label);
        if (/\{[^}]*id[^}]*\}/i.test(path)) idPaths.push(label);
        if (
          ["post", "put", "patch", "delete"].includes(method) &&
          scopes.length &&
          scopes.every((s) => /(^|[:._-])(read|get|view|list)([:._-]|$)/i.test(s))
        )
          writeRead.push(label);
      }
      if (/\/admin|\/internal|\/management/i.test(path) && !scopes.length) adminOpen.push(label);
    }
    const bad = [...used].filter((s) => declared.size && !declared.has(s));
    if (bad.length)
      add(
        "high",
        "AUTHZ-UNDECLARED-SCOPE",
        `Scopes required but never declared: ${bad.join(", ")}`,
        "Declare them under the OAuth flow `scopes`.",
      );
    const unused = [...declared].filter((s) => !used.has(s));
    if (unused.length)
      add("low", "AUTHZ-UNUSED-SCOPE", `Declared scopes no operation requires: ${unused.join(", ")}`, "Remove them or apply them.");
    if (writeRead.length)
      add(
        "high",
        "AUTHZ-WRITE-WITH-READ",
        `Write operations guarded only by read-style scopes: ${sample(writeRead)}`,
        "Require a write/delete scope.",
      );
    if (adminOpen.length)
      add(
        "high",
        "AUTHZ-ADMIN",
        `Admin-looking paths without any scope or role: ${sample(adminOpen)}`,
        "Require an admin scope or role (function-level authorization).",
      );
    if (noResp.length) add("medium", "AUTHZ-NO-401", `${noResp.length} secured operation(s) do not document 401: ${sample(noResp)}`);
    if (no403.length) add("medium", "AUTHZ-NO-403", `${no403.length} secured operation(s) do not document 403: ${sample(no403)}`);
    if (idPaths.length)
      add(
        "info",
        "AUTHZ-OBJECT-ID",
        `${idPaths.length} operation(s) address an object by id: each needs an ownership check (BOLA): ${sample(idPaths)}`,
        "Verify the caller may access THIS object in every handler and test it with two users.",
      );
    const allSame = used.size === 1 && ops.length > 3;
    if (allSame) add("low", "AUTHZ-COARSE", `Every operation uses the same single scope (${[...used][0]}): no least-privilege separation.`);
    if (!used.size && !declared.size)
      add(
        "medium",
        "AUTHZ-NO-SCOPES",
        "No scopes or roles are used anywhere: any authenticated caller can do everything.",
        "Introduce scopes per resource and action.",
      );
    if (!f.some((x) => x.severity === "high" || x.severity === "medium"))
      add("pass", "AUTHZ-OK", `${ops.length} operation(s) checked, no significant authorization problem found.`);
    return out(report([["Operations checked", String(ops.length)], ...scoreSections(f)]), "authz-config-check.txt");
  }),
});

// ---------------------------------------------------------------- 4 CORS generator
const ORIGIN_RE = /^https?:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?$/;
const VERBS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"];
const corsGenerator = sens({
  nameKh: "កម្មវិធីបង្កើត API CORS Configuration",
  desc: [
    "Generates CORS configuration for Express, Spring, Nginx and ASP.NET Core from an explicit origin allow-list, and refuses wildcard origins together with credentials.",
    "បង្កើតការកំណត់ CORS សម្រាប់ Express, Spring, Nginx និង ASP.NET Core ពីបញ្ជី origin ច្បាស់លាស់ ហើយបដិសេធ origin ជា wildcard ជាមួយ credentials ។",
  ],
  use: [
    "Use it to let your front end call your API without opening it to every site.",
    "ប្រើដើម្បីឱ្យ front end ហៅ API របស់អ្នកដោយមិនបើកវាដល់គ្រប់គេហទំព័រ។",
  ],
  kind: "generator",
  options: [
    S("framework", ["all", "express", "spring", "nginx", "aspnet"], "all", "Which framework to generate for.", "framework ដែលត្រូវបង្កើត។"),
    {
      name: "origins",
      type: "textarea",
      default: "https://app.example.com",
      required: true,
      desc: [
        "Allowed origins, one per line or comma separated (scheme://host[:port], or `*`).",
        "origin ដែលអនុញ្ញាត មួយបន្ទាត់ ឬបំបែកដោយក្បៀស (scheme://host[:port] ឬ `*`)។",
      ],
    },
    T("methods", "GET,POST,PUT,DELETE", "Allowed methods, comma separated.", "method ដែលអនុញ្ញាត បំបែកដោយក្បៀស។"),
    T("headers", "Content-Type,Authorization", "Allowed request headers, comma separated.", "header សំណើដែលអនុញ្ញាត បំបែកដោយក្បៀស។"),
    T("exposeHeaders", "", "Response headers JavaScript may read, comma separated.", "header ឆ្លើយតបដែល JavaScript អាចអាន បំបែកដោយក្បៀស។"),
    B(
      "credentials",
      false,
      "Allow cookies / HTTP authentication (never with `*`).",
      "អនុញ្ញាត cookie / HTTP authentication (មិនដែលជាមួយ `*`)។",
    ),
    N("maxAge", 600, 0, 86400, "Preflight cache time in seconds.", "ពេលចងចាំ preflight គិតជាវិនាទី។"),
  ],
  samples: [
    { options: { origins: "https://app.example.com" } },
    {
      options: {
        framework: "nginx",
        origins: "https://app.example.com, https://admin.example.com:8443",
        credentials: true,
        exposeHeaders: "X-Request-Id",
        methods: "GET,POST",
        maxAge: 3600,
      },
    },
  ],
  limits: [
    "Generated for a typical setup; check precedence with your reverse proxy so CORS headers are not duplicated. CORS is not authentication.",
    "បង្កើតសម្រាប់ការតំឡើងទូទៅ ត្រូវពិនិត្យលំដាប់ជាមួយ reverse proxy កុំឱ្យ header CORS ស្ទួន។ CORS មិនមែនជា authentication ទេ។",
  ],
  related: ["api-cors-tester", "api-cors-preflight-tester", "api-gateway-security-configuration-generator"],
  run: fromForm((o) => {
    const origins = (o.str("origins", "") ?? "").split(/[\s,]+/).filter(Boolean);
    if (!origins.length) fail("MISSING_INPUT", ["List at least one origin.", "សូមបញ្ជាក់ origin យ៉ាងតិចមួយ។"]);
    const creds = o.bool("credentials", false);
    const star = origins.includes("*");
    if (star && creds)
      fail("CORS_STAR_CREDENTIALS", [
        "Refused: `*` cannot be combined with credentials (browsers reject it and it would expose logged-in users). List explicit origins.",
        "បដិសេធ៖ `*` មិនអាចរួមជាមួយ credentials បានទេ (កម្មវិធីរុករកបដិសេធ ហើយវាបង្ហាញអ្នកប្រើដែលបានចូល)។ សូមរាយ origin ច្បាស់លាស់។",
      ]);
    for (const x of origins)
      if (x !== "*" && !ORIGIN_RE.test(x))
        fail(
          "BAD_ORIGIN",
          [
            "Invalid origin `{x}`: use scheme://host[:port] with no path, wildcard or trailing slash (`null` is never allowed).",
            "origin `{x}` មិនត្រឹមត្រូវ៖ ប្រើ scheme://host[:port] គ្មាន path wildcard ឬ / នៅចុង (មិនអនុញ្ញាត `null` ទេ)។",
          ],
          { x: x.slice(0, 60) },
        );
    const methods = (o.str("methods", "") ?? "")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    for (const m of methods) if (!VERBS.includes(m)) fail("BAD_METHOD", ["Unknown method {m}.", "method {m} មិនស្គាល់។"], { m });
    const hdrs = (o.str("headers", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const exposed = (o.str("exposeHeaders", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const h of [...hdrs, ...exposed])
      if (!/^[A-Za-z0-9-]+$/.test(h)) fail("BAD_HEADER", ["Invalid header name `{h}`.", "ឈ្មោះ header `{h}` មិនត្រឹមត្រូវ។"], { h });
    const maxAge = o.int("maxAge", 600, 0, 86400);
    const j = (xs: string[]): string => JSON.stringify(xs);
    const javaList = (xs: string[]): string => xs.map((x) => JSON.stringify(x)).join(", ");
    const all: Record<string, Section> = {
      express: [
        "Express (cors package)",
        `import cors from "cors";\n\napp.use(cors({\n  origin: ${star ? "true" : j(origins)}, // ${star ? "any origin, no credentials" : "exact allow-list"}\n  methods: ${j(methods)},\n  allowedHeaders: ${j(hdrs)},${exposed.length ? `\n  exposedHeaders: ${j(exposed)},` : ""}\n  credentials: ${creds},\n  maxAge: ${maxAge},\n}));`,
      ],
      spring: [
        "Spring MVC / WebFlux",
        `@Bean\nCorsConfigurationSource corsConfigurationSource() {\n    CorsConfiguration c = new CorsConfiguration();\n    c.setAllowedOrigins(List.of(${javaList(origins)}));\n    c.setAllowedMethods(List.of(${javaList(methods)}));\n    c.setAllowedHeaders(List.of(${javaList(hdrs)}));${exposed.length ? `\n    c.setExposedHeaders(List.of(${javaList(exposed)}));` : ""}\n    c.setAllowCredentials(${creds});\n    c.setMaxAge(${maxAge}L);\n    UrlBasedCorsConfigurationSource s = new UrlBasedCorsConfigurationSource();\n    s.registerCorsConfiguration("/**", c);\n    return s;\n}\n// Spring Security: http.cors(Customizer.withDefaults());`,
      ],
      nginx: [
        "Nginx",
        `map $http_origin $cors_origin {\n    default "";\n${origins.map((x) => (x === "*" ? `    ~.* "*";` : `    "${x}" $http_origin;`)).join("\n")}\n}\n\nlocation /api/ {\n    add_header Vary Origin always;\n    if ($cors_origin != "") {\n        add_header Access-Control-Allow-Origin $cors_origin always;\n        ${creds ? 'add_header Access-Control-Allow-Credentials "true" always;\n        ' : ""}${exposed.length ? `add_header Access-Control-Expose-Headers "${exposed.join(", ")}" always;\n        ` : ""}}\n    if ($request_method = OPTIONS) {\n        add_header Access-Control-Allow-Origin $cors_origin always;\n        add_header Access-Control-Allow-Methods "${methods.join(", ")}" always;\n        add_header Access-Control-Allow-Headers "${hdrs.join(", ")}" always;\n        add_header Access-Control-Max-Age ${maxAge} always;${creds ? '\n        add_header Access-Control-Allow-Credentials "true" always;' : ""}\n        add_header Vary Origin always;\n        return 204;\n    }\n    proxy_pass http://backend;\n}`,
      ],
      aspnet: [
        "ASP.NET Core",
        `builder.Services.AddCors(o => o.AddPolicy("Api", p => p\n    .${star ? "AllowAnyOrigin()" : `WithOrigins(${javaList(origins)})`}\n    .WithMethods(${javaList(methods)})\n    .WithHeaders(${javaList(hdrs)})${exposed.length ? `\n    .WithExposedHeaders(${javaList(exposed)})` : ""}${creds ? "\n    .AllowCredentials()" : ""}\n    .SetPreflightMaxAge(TimeSpan.FromSeconds(${maxAge}))));\n\napp.UseCors("Api"); // before UseAuthorization()`,
      ],
    };
    const fw = o.str("framework", "all") ?? "all";
    const parts: Section[] = fw === "all" ? Object.values(all) : [all[fw]];
    const notes = [
      "Never reflect the Origin header without checking it against the allow-list.",
      "Add `Vary: Origin` whenever the answer depends on the origin.",
      ...(star ? ["`*` makes the response readable by every site: use it only for public, unauthenticated data."] : []),
    ];
    return out(report([...parts, ["Notes", bullets(notes)]], false), "cors-config.txt");
  }),
});

// ---------------------------------------------------------------- 5-6 CORS tester / preflight tester
function corsTool(preflight: boolean) {
  return sens({
    nameKh: preflight ? "កម្មវិធីសាកល្បង API CORS Preflight" : "កម្មវិធីសាកល្បង API CORS",
    desc: preflight
      ? [
          "Checks a CORS preflight: analyses pasted OPTIONS response headers against an origin, method and request headers, prints the curl preflight command and can trigger a real browser preflight.",
          "ពិនិត្យ CORS preflight ៖ វិភាគ header ឆ្លើយតប OPTIONS ដែលបិទភ្ជាប់ធៀបនឹង origin, method និង header សំណើ បង្ហាញពាក្យបញ្ជា curl preflight និងអាចបង្កើត preflight ពិតរបស់កម្មវិធីរុករក។",
        ]
      : [
          "Tests whether this page may call an endpoint under CORS and analyses pasted response headers against a given origin, with the matching curl command.",
          "សាកល្បងថាទំព័រនេះអាចហៅ endpoint ក្រោម CORS ឬអត់ និងវិភាគ header ឆ្លើយតបដែលបិទភ្ជាប់ធៀបនឹង origin ដែលផ្តល់ ព្រមទាំងពាក្យបញ្ជា curl ដែលត្រូវគ្នា។",
        ],
    use: preflight
      ? [
          "Use it to find out why a browser says the preflight did not pass: status, allowed method or allowed header.",
          "ប្រើដើម្បីរកមូលហេតុដែលកម្មវិធីរុករកថា preflight មិនឆ្លង៖ status, method ឬ header ដែលអនុញ្ញាត។",
        ]
      : [
          'Use it to debug "blocked by CORS policy" errors with the real headers your server sends.',
          'ប្រើដើម្បីដោះស្រាយកំហុស "blocked by CORS policy" ជាមួយ header ពិតដែលម៉ាស៊ីនមេរបស់អ្នកផ្ញើ។',
        ],
    kind: "network",
    options: [
      {
        name: "input",
        type: "textarea",
        required: false,
        desc: [
          `Optional: paste the ${preflight ? "OPTIONS (preflight)" : "response"} headers you got from curl -i to analyse them.`,
          `ជាជម្រើស៖ បិទភ្ជាប់ header ${preflight ? "OPTIONS (preflight)" : "ឆ្លើយតប"} ដែលបាននៅពេល curl -i ដើម្បីវិភាគ។`,
        ],
      },
      T("url", "https://api.example.com/v1/items", "Endpoint to test.", "endpoint ដែលត្រូវសាកល្បង។"),
      T(
        "origin",
        "https://app.example.com",
        "The origin to analyse the pasted headers for (the live test always uses THIS page's origin).",
        "origin សម្រាប់វិភាគ header ដែលបិទភ្ជាប់ (ការសាកល្បងផ្ទាល់ប្រើ origin នៃទំព័រនេះជានិច្ច)។",
      ),
      T("method", preflight ? "PUT" : "GET", "HTTP method of the real request.", "វិធីសាស្ត្រ HTTP នៃសំណើពិត។"),
      T(
        "requestHeaders",
        preflight ? "Content-Type, Authorization" : "",
        "Request headers the page sends, comma separated (custom headers force a preflight).",
        "header សំណើដែលទំព័រផ្ញើ បំបែកដោយក្បៀស (header ផ្ទាល់ខ្លួនបង្ខំ preflight)។",
      ),
      B("credentials", false, "The request sends cookies or HTTP authentication.", "សំណើផ្ញើ cookie ឬ HTTP authentication ។"),
      ...NET_OPTS,
    ],
    samples: [
      {
        input:
          "HTTP/1.1 204 No Content\nAccess-Control-Allow-Origin: https://app.example.com\nAccess-Control-Allow-Methods: GET, POST, PUT\nAccess-Control-Allow-Headers: Content-Type, Authorization\nAccess-Control-Max-Age: 600\nVary: Origin",
        options: { dryRun: true },
      },
      {
        input:
          "HTTP/1.1 200 OK\nAccess-Control-Allow-Origin: *\nAccess-Control-Allow-Methods: GET\nAccess-Control-Allow-Headers: Content-Type",
        options: { dryRun: true, method: "DELETE", requestHeaders: "Authorization, X-Trace", credentials: true },
      },
    ],
    limits: [
      "A browser only reveals whether the CORS check passed; it never lets a page read the headers of a blocked response. For the exact headers paste the output of the printed curl command. The live test is made from this page's origin, not the one you type.",
      "កម្មវិធីរុករកបង្ហាញតែថា CORS ឆ្លងឬអត់ ហើយមិនឱ្យទំព័រអាន header នៃការឆ្លើយតបដែលត្រូវបានរារាំងទេ។ សម្រាប់ header ពិតសូមបិទភ្ជាប់លទ្ធផលនៃពាក្យបញ្ជា curl ដែលបានបង្ហាញ។ ការសាកល្បងផ្ទាល់ធ្វើពី origin នៃទំព័រនេះ មិនមែន origin ដែលអ្នកវាយទេ។",
    ],
    related: preflight
      ? ["api-cors-tester", "api-cors-configuration-generator"]
      : ["api-cors-preflight-tester", "api-cors-configuration-generator", "api-security-header-checker"],
    run: fromBoth(async (text, o) => {
      const url = parseHttpUrl(o.str("url", "") ?? "").toString();
      const origin = (o.str("origin", "") ?? "").trim();
      const method = (o.str("method", "GET") ?? "GET").toUpperCase();
      const reqHeaders = (o.str("requestHeaders", "") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const h of reqHeaders)
        if (!/^[A-Za-z0-9-]+$/.test(h)) fail("BAD_HEADER", ["Invalid header name `{h}`.", "ឈ្មោះ header `{h}` មិនត្រឹមត្រូវ។"], { h });
      if (!ORIGIN_RE.test(origin)) fail("BAD_ORIGIN", ["Invalid origin `{x}`.", "origin `{x}` មិនត្រឹមត្រូវ។"], { x: origin.slice(0, 60) });
      const simpleMethod = ["GET", "HEAD", "POST"].includes(method);
      const needsPreflight =
        !simpleMethod ||
        reqHeaders.some((h) => !["accept", "accept-language", "content-language", "content-type"].includes(h.toLowerCase())) ||
        reqHeaders.some((h) => h.toLowerCase() === "content-type");
      const parts: Section[] = [
        [
          "Does it need a preflight?",
          pick(
            needsPreflight
              ? [
                  "Yes: the browser sends OPTIONS first (non-simple method or header).",
                  "ត្រូវការ៖ កម្មវិធីរុករកផ្ញើ OPTIONS មុន (method ឬ header មិនមែនសាមញ្ញ)។",
                ]
              : ["No: a simple request, only the actual response is checked.", "មិនត្រូវការ៖ ជាសំណើសាមញ្ញ ពិនិត្យតែការឆ្លើយតបពិតប៉ុណ្ណោះ។"],
          ),
        ],
        ["curl (preflight, from a terminal)", preflightCurl(url, origin, method, reqHeaders)],
      ];
      if (text.trim()) {
        const a = analyzeCors(parseHeaderBlock(text), {
          origin,
          method,
          requestHeaders: reqHeaders,
          credentials: o.bool("credentials", false),
          preflight,
        });
        parts.push([
          "Verdict for the pasted headers",
          a.verdict === "allowed"
            ? pick([`ALLOWED: the browser would accept this answer for ${origin}.`, `អនុញ្ញាត៖ កម្មវិធីរុករកនឹងទទួលការឆ្លើយតបនេះសម្រាប់ ${origin}។`])
            : `${pick(["BLOCKED", "ត្រូវបានរារាំង"])}:\n${bullets(a.reasons)}`,
        ]);
        if (a.findings.length)
          parts.push([
            "Observations",
            a.findings.map((x) => `[${x.severity.toUpperCase()}] ${x.id}: ${x.title}${x.fix ? ` Fix: ${x.fix}` : ""}`).join("\n"),
          ]);
      } else
        parts.push([
          "Pasted headers",
          pick([
            "None pasted: paste the output of the curl command above to analyse the exact headers.",
            "មិនទាន់បានបិទភ្ជាប់ទេ៖ បិទភ្ជាប់លទ្ធផលនៃពាក្យបញ្ជា curl ខាងលើ ដើម្បីវិភាគ header ពិត។",
          ]),
        ]);
      const headers = reqHeaders.filter((h) => h.toLowerCase() !== "content-type").map((h) => ({ name: h, value: "test" }));
      if (reqHeaders.some((h) => h.toLowerCase() === "content-type")) headers.push({ name: "Content-Type", value: "application/json" });
      const spec: RequestSpec = {
        method,
        url,
        headers,
        body: ["GET", "HEAD"].includes(method) ? { kind: "none" } : { kind: "raw", text: "{}" },
        opts: {},
        warnings: [],
      };
      const net = await runNetwork([{ label: preflight ? "Browser request (triggers the preflight)" : "Browser request", spec }], o);
      const r = net.outcomes[0];
      let live = "";
      if (r)
        live = r.failed
          ? `FAILED (${r.failed}): the browser blocked the request or the server is unreachable. If the server is up this is typically the CORS check (or mixed content).`
          : `PASSED: the browser let this page read the answer (HTTP ${r.status}). Readable response headers: ${Object.keys(r.headers).join(", ") || "none"}.`;
      return out(report([...parts, live ? ["Live browser result", live] : null, ["Network", net.text]]), "cors-test.txt");
    }),
  });
}

// ---------------------------------------------------------------- 7-9 rate limits
const PERIODS: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86400 };
const rateConfig = sens({
  nameKh: "កម្មវិធីបង្កើត API Rate Limit Configuration",
  desc: [
    "Generates rate-limit configuration for Nginx, Express, Kong and Spring (Bucket4j) from one policy: requests per period, burst, client key and the 429 response.",
    "បង្កើតការកំណត់ rate-limit សម្រាប់ Nginx, Express, Kong និង Spring (Bucket4j) ពីគោលការណ៍តែមួយ៖ សំណើក្នុងមួយរយៈ burst key របស់ client និងការឆ្លើយតប 429 ។",
  ],
  use: [
    "Use it to protect an API from abuse and to give clients a predictable limit with Retry-After.",
    "ប្រើដើម្បីការពារ API ពីការប្រើខុស និងផ្តល់ដែនកំណត់ដែលអាចព្យាករណ៍បានដល់ client ជាមួយ Retry-After ។",
  ],
  kind: "generator",
  options: [
    S("target", ["all", "nginx", "express", "kong", "spring"], "all", "Which configuration to generate.", "ការកំណត់ណាដែលត្រូវបង្កើត។"),
    N("requests", 100, 1, 1000000, "Allowed requests per period.", "សំណើដែលអនុញ្ញាតក្នុងមួយរយៈ។"),
    S("per", Object.keys(PERIODS), "minute", "Period.", "រយៈពេល។"),
    N("burst", 20, 0, 100000, "Extra requests tolerated at once.", "សំណើបន្ថែមដែលទទួលស្គាល់ក្នុងពេលតែមួយ។"),
    S("key", ["ip", "api-key", "user"], "ip", "What identifies a client.", "អ្វីដែលសម្គាល់ client ។"),
  ],
  samples: [{ options: {} }, { options: { target: "nginx", requests: 10, per: "second", burst: 5, key: "api-key" } }],
  limits: [
    "Per-process counters (Express, Bucket4j in memory) are not shared across instances: use Redis or the gateway for a global limit. The `user`/`api-key` keys are only as trustworthy as the authentication in front of them.",
    "counter ក្នុង process (Express, Bucket4j ក្នុងអង្គចងចាំ) មិនចែករំលែករវាង instance ទេ ប្រើ Redis ឬ gateway សម្រាប់ដែនកំណត់សកល។ key `user`/`api-key` គួរទុកចិត្តបានតែតាមកម្រិត authentication ខាងមុខ។",
  ],
  related: [
    "api-rate-limit-calculator",
    "api-rate-limit-simulator",
    "api-rate-limit-header-inspector",
    "api-gateway-security-configuration-generator",
  ],
  run: fromForm((o) => {
    const n = o.int("requests", 100, 1, 1_000_000);
    const per = o.choice("per", Object.keys(PERIODS) as [string, ...string[]], "minute");
    const burst = o.int("burst", 20, 0, 100000);
    const key = o.choice("key", ["ip", "api-key", "user"] as const, "ip");
    const warn: string[] = [];
    let nginxRate: string;
    if (per === "second") nginxRate = `${n}r/s`;
    else if (per === "minute") nginxRate = `${n}r/m`;
    else {
      const perMin = Math.max(1, Math.round((n * 60) / PERIODS[per]));
      nginxRate = `${perMin}r/m`;
      warn.push(`Nginx only knows r/s and r/m: ${n}/${per} was converted to ${nginxRate}.`);
    }
    const nginxKey = { ip: "$binary_remote_addr", "api-key": "$http_x_api_key", user: "$http_x_user_id" }[key];
    const exKey = { ip: "req.ip", "api-key": 'req.get("x-api-key") ?? req.ip', user: "req.auth?.sub ?? req.ip" }[key];
    const windowMs = PERIODS[per] * 1000;
    const all: Record<string, Section> = {
      nginx: [
        "Nginx",
        `limit_req_zone ${nginxKey} zone=api:10m rate=${nginxRate};\nlimit_req_status 429;\n\nserver {\n    location /api/ {\n        limit_req zone=api burst=${burst} nodelay;\n        add_header Retry-After ${Math.min(PERIODS[per], 60)} always;\n        proxy_pass http://backend;\n    }\n}`,
      ],
      express: [
        "Express (express-rate-limit)",
        `import { rateLimit } from "express-rate-limit";\n\napp.use("/api", rateLimit({\n  windowMs: ${windowMs},\n  limit: ${n + burst},\n  standardHeaders: "draft-7", // RateLimit and RateLimit-Policy headers\n  legacyHeaders: false,\n  keyGenerator: (req) => ${exKey},\n  message: { error: "rate_limited" },\n}));`,
      ],
      kong: [
        pick(["Kong (declarative)", "Kong (ការកំណត់រចនាសម្ព័ន្ធបែបប្រកាស)"]),
        `plugins:\n  - name: rate-limiting\n    config:\n      ${per === "second" ? "second" : per}: ${n}\n      policy: local\n      limit_by: ${key === "ip" ? "ip" : key === "api-key" ? "header" : "consumer"}${key === "api-key" ? "\n      header_name: x-api-key" : ""}\n      fault_tolerant: true\n      hide_client_headers: false`,
      ],
      spring: [
        "Spring (Bucket4j)",
        `Bucket bucket = Bucket.builder()\n    .addLimit(limit -> limit.capacity(${n + burst}).refillGreedy(${n}, Duration.ofSeconds(${PERIODS[per]})))\n    .build();\n\nif (!bucket.tryConsume(1)) {\n    response.setStatus(429);\n    response.setHeader("Retry-After", String.valueOf(${PERIODS[per] > 60 ? 60 : PERIODS[per]}));\n}\n// keep one bucket per client key (${key}) in a ConcurrentHashMap or a Redis-backed ProxyManager`,
      ],
    };
    const t = o.str("target", "all") ?? "all";
    return out(
      report(
        [
          ...(t === "all" ? Object.values(all) : [all[t]]),
          warn.length ? ["Notes", bullets(warn)] : null,
          ["Response", "Answer 429 Too Many Requests with Retry-After and RateLimit headers so clients can back off."],
        ],
        false,
      ),
      "rate-limit-config.txt",
    );
  }),
});

const rateInspector = sens({
  nameKh: "កម្មវិធីពិនិត្យ API Rate Limit Header",
  desc: [
    "Parses RateLimit-*, X-RateLimit-*, the structured RateLimit / RateLimit-Policy fields and Retry-After, and tells you how much quota is left and when it resets.",
    "វិភាគ RateLimit-*, X-RateLimit-*, field RateLimit / RateLimit-Policy បែប structured និង Retry-After ហើយប្រាប់ quota ដែលនៅសល់ និងពេលកំណត់ឡើងវិញ។",
  ],
  use: [
    "Use it after a 429 to learn how long to wait, or to audit whether an API publishes usable rate-limit headers.",
    "ប្រើបន្ទាប់ពី 429 ដើម្បីដឹងថាត្រូវរង់ចាំប៉ុន្មាន ឬពិនិត្យថា API ផ្តល់ header rate-limit ដែលអាចប្រើបានឬអត់។",
  ],
  kind: "inspector",
  options: [
    { name: "input", type: "textarea", required: true, desc: ["Pasted response headers.", "header ឆ្លើយតបដែលបិទភ្ជាប់។"] },
    T(
      "now",
      "",
      "Reference time (epoch seconds or ISO) for absolute reset times and HTTP dates; empty uses the clock.",
      "ពេលយោង (epoch វិនាទី ឬ ISO) សម្រាប់ពេល reset ដាច់ខាត និងកាលបរិច្ឆេទ HTTP ទទេប្រើនាឡិកា។",
    ),
  ],
  samples: [
    {
      input:
        "HTTP/1.1 429 Too Many Requests\nRetry-After: 30\nX-RateLimit-Limit: 100\nX-RateLimit-Remaining: 0\nX-RateLimit-Reset: 1700000030",
      options: { now: "1700000000" },
    },
    { input: "RateLimit-Policy: 100;w=60\nRateLimit: limit=100, remaining=12, reset=45", options: { now: "1700000000" } },
  ],
  limits: [
    "Header semantics vary: the reset value is read as epoch seconds when it is above 1e9, otherwise as seconds to wait.",
    "អត្ថន័យ header ខុសគ្នា៖ តម្លៃ reset ត្រូវបានអានជា epoch វិនាទីបើធំជាង 1e9 ពុំនោះជាវិនាទីដែលត្រូវរង់ចាំ។",
  ],
  related: ["api-rate-limit-calculator", "api-rate-limit-configuration-generator", "api-rate-limit-simulator"],
  run: fromBoth((text, o) => {
    const h = parseHeaderBlock(text);
    const nowRaw = (o.str("now", "") ?? "").trim();
    const now = nowRaw ? (/^\d+(\.\d+)?$/.test(nowRaw) ? Number(nowRaw) : Date.parse(nowRaw) / 1000) : Math.floor(Date.now() / 1000);
    if (!Number.isFinite(now)) fail("BAD_TIME", ["`now` is not an epoch or a date.", "`now` មិនមែនជា epoch ឬកាលបរិច្ឆេទទេ។"]);
    const num = (names: string[]): number | undefined => {
      for (const n of names) {
        const v = hget(h, n);
        if (v !== undefined && /^\s*\d+(\.\d+)?\s*$/.test(v)) return Number(v);
      }
      return undefined;
    };
    let limit = num(["ratelimit-limit", "x-ratelimit-limit", "x-rate-limit-limit", "x-ratelimit-limit-requests"]);
    let remaining = num(["ratelimit-remaining", "x-ratelimit-remaining", "x-rate-limit-remaining", "x-ratelimit-remaining-requests"]);
    let reset = num(["ratelimit-reset", "x-ratelimit-reset", "x-rate-limit-reset", "x-ratelimit-reset-requests"]);
    const structured = hget(h, "ratelimit");
    if (structured) {
      const kv = Object.fromEntries([...structured.matchAll(/(\w+)\s*=\s*(\d+)/g)].map((m) => [m[1].toLowerCase(), Number(m[2])]));
      limit ??= kv.limit;
      remaining ??= kv.remaining;
      reset ??= kv.reset;
    }
    const policy = hget(h, "ratelimit-policy");
    const pm = policy ? /(\d+)\s*;\s*w\s*=\s*(\d+)/.exec(policy) : null;
    if (pm) limit ??= Number(pm[1]);
    const lines: string[] = [];
    const findings: string[] = [];
    if (limit !== undefined) lines.push(`limit: ${limit}${pm ? ` per ${humanDuration(Number(pm[2]))} (policy)` : ""}`);
    if (remaining !== undefined) lines.push(`remaining: ${remaining}`);
    if (limit !== undefined && remaining !== undefined && limit > 0)
      lines.push(`used: ${limit - remaining} (${Math.round(((limit - remaining) / limit) * 100)}%)`);
    if (reset !== undefined) {
      const wait = reset > 1e9 ? reset - now : reset;
      lines.push(
        `reset: ${reset > 1e9 ? `at ${isoOf(reset)} (epoch)` : "in " + humanDuration(reset)}${reset > 1e9 ? `, ${wait >= 0 ? "in " + humanDuration(wait) : "already passed"}` : ""}`,
      );
    }
    const ra = hget(h, "retry-after");
    if (ra !== undefined) {
      const sec = /^\d+$/.test(ra.trim()) ? Number(ra) : (Date.parse(ra) - now * 1000) / 1000;
      lines.push(Number.isFinite(sec) ? `retry-after: wait ${humanDuration(Math.max(0, sec))}` : `retry-after: unreadable value "${ra}"`);
    }
    if (!lines.length) findings.push("No rate-limit headers found: clients cannot back off intelligently.");
    if (h.status === 429 && ra === undefined) findings.push("A 429 without Retry-After forces clients to guess how long to wait.");
    if (remaining === 0 && h.status !== undefined && h.status !== 429) findings.push("Quota is exhausted but the status is not 429.");
    if (limit !== undefined && remaining !== undefined && remaining > limit)
      findings.push("remaining is larger than limit: inconsistent headers.");
    if (hget(h, "x-ratelimit-limit") !== undefined && hget(h, "ratelimit-limit") === undefined)
      findings.push(
        "Only the legacy X-RateLimit-* names are used; the IETF draft uses RateLimit-Limit / RateLimit-Remaining / RateLimit-Reset.",
      );
    return out(
      report([["Parsed", lines.join("\n") || "nothing"], findings.length ? ["Observations", bullets(findings)] : null]),
      "rate-limit-headers.txt",
    );
  }),
});

const rateCalc = sens({
  nameKh: "កម្មវិធីគណនា API Rate Limit",
  desc: [
    "Converts a limit (requests per period, burst, clients) into per-second, per-minute, per-day figures, the minimum spacing, token refill time, fixed-window worst case and server capacity.",
    "បំលែងដែនកំណត់ (សំណើក្នុងមួយរយៈ burst client) ទៅជាតួលេខក្នុងមួយវិនាទី នាទី ថ្ងៃ ចន្លោះអប្បបរមា ពេលបំពេញ token ករណីអាក្រក់បំផុតនៃ fixed window និងសមត្ថភាពម៉ាស៊ីនមេ។",
  ],
  use: [
    "Use it to choose and explain a limit, or to check whether your traffic fits inside it.",
    "ប្រើដើម្បីជ្រើស និងពន្យល់ដែនកំណត់ ឬពិនិត្យថាចរាចរណ៍របស់អ្នកស្ថិតក្នុងដែនកំណត់ឬអត់។",
  ],
  kind: "calculator",
  options: [
    N("requests", 100, 1, 1e9, "Allowed requests per period.", "សំណើដែលអនុញ្ញាតក្នុងមួយរយៈ។"),
    S("per", Object.keys(PERIODS), "minute", "Period.", "រយៈពេល។"),
    N("burst", 20, 0, 1e9, "Bucket capacity above the sustained rate.", "សមត្ថភាព bucket លើសពីអត្រាបន្ត។"),
    N("clients", 1, 1, 1e9, "Number of clients sharing the same limit each.", "ចំនួន client ដែលម្នាក់ៗមានដែនកំណត់ដូចគ្នា។"),
    N("observedRps", 0, 0, 1e9, "Optional: a client's observed requests per second.", "ជាជម្រើស៖ សំណើក្នុងមួយវិនាទីដែលបានសង្កេតរបស់ client ។"),
  ],
  samples: [
    { options: { requests: 100, per: "minute", burst: 20, clients: 50 } },
    { options: { requests: 5000, per: "hour", burst: 0, clients: 3, observedRps: 2 } },
  ],
  limits: [
    "Arithmetic on an idealised limit; real clocks, retries and distributed counters add error.",
    "ជាការគណនាលើដែនកំណត់ដ៏ល្អឥតខ្ចោះ៖ នាឡិកាពិត retry និង counter ចែកចាយបន្ថែមកំហុស។",
  ],
  related: ["api-rate-limit-simulator", "api-rate-limit-configuration-generator", "api-rate-limit-header-inspector"],
  run: fromForm((o) => {
    const n = o.num("requests", 100, 1, 1e9);
    const w = PERIODS[o.choice("per", Object.keys(PERIODS) as [string, ...string[]], "minute")];
    const burst = o.num("burst", 0, 0, 1e9);
    const clients = o.num("clients", 1, 1, 1e9);
    const rps = n / w;
    const lines = [
      `sustained rate: ${rps.toFixed(4)} req/s = ${(rps * 60).toFixed(2)}/min = ${(rps * 3600).toFixed(1)}/h = ${Math.round(rps * 86400).toLocaleString("en-US")}/day = ${Math.round(rps * 86400 * 30).toLocaleString("en-US")}/30 days`,
      `minimum even spacing: ${(1000 / rps).toFixed(1)} ms between requests`,
      `token bucket: capacity ${n + burst}, refill ${rps.toFixed(4)} tokens/s, empty bucket refills fully in ${humanDuration((n + burst) / rps)}`,
      `fixed-window worst case: ${2 * n} requests inside ${humanDuration(w)} across a window boundary (${n} at the end of one window + ${n} at the start of the next); a sliding window or token bucket avoids it`,
      `capacity for ${clients} client(s): ${(rps * clients).toFixed(3)} req/s sustained, ${(n + burst) * clients} requests if all burst together`,
    ];
    const obs = o.num("observedRps", 0, 0, 1e9);
    if (obs > 0)
      lines.push(
        obs <= rps
          ? `observed ${obs} req/s uses ${((obs / rps) * 100).toFixed(1)}% of the limit`
          : `observed ${obs} req/s EXCEEDS the limit: about ${(((obs - rps) / obs) * 100).toFixed(1)}% of requests would get 429, a burst of ${n + burst} is exhausted after ${humanDuration((n + burst) / (obs - rps))}`,
      );
    return out(report([["Result", lines.join("\n")]], false), "rate-limit-calc.txt");
  }),
});

const ALGS = ["fixed-window", "sliding-window-log", "sliding-window-counter", "token-bucket", "leaky-bucket"] as const;
const rateSim = sens({
  nameKh: "កម្មវិធីក្លែងធ្វើ API Rate Limit",
  desc: [
    "Replays a list of request times (or a generated pattern) through fixed window, sliding window log, sliding window counter, token bucket or leaky bucket and shows which requests pass.",
    "ដំណើរការបញ្ជីពេលសំណើ (ឬលំនាំដែលបង្កើត) តាម fixed window, sliding window log, sliding window counter, token bucket ឬ leaky bucket ហើយបង្ហាញសំណើណាដែលឆ្លង។",
  ],
  use: [
    "Use it to compare algorithms on the same traffic, for example the boundary burst of a fixed window.",
    "ប្រើដើម្បីប្រៀបធៀប algorithm លើចរាចរណ៍ដូចគ្នា ឧទាហរណ៍ burst នៅព្រំដែននៃ fixed window ។",
  ],
  kind: "inspector",
  options: [
    {
      name: "input",
      type: "textarea",
      required: false,
      desc: [
        "Request times in milliseconds, separated by commas, spaces or new lines (empty uses the generated pattern).",
        "ពេលសំណើជាមិល្លីវិនាទី បំបែកដោយក្បៀស ដកឃ្លា ឬបន្ទាត់ថ្មី (ទទេប្រើលំនាំដែលបង្កើត)។",
      ],
    },
    S("algorithm", ALGS, "token-bucket", "Algorithm to simulate.", "algorithm ដែលត្រូវក្លែងធ្វើ។"),
    N("limit", 5, 1, 100000, "Requests allowed per window.", "សំណើដែលអនុញ្ញាតក្នុងមួយ window ។"),
    N("windowMs", 1000, 1, 86400000, "Window length in milliseconds.", "ប្រវែង window គិតជាមិល្លីវិនាទី។"),
    N("burst", 0, 0, 100000, "Extra bucket capacity (token and leaky bucket).", "សមត្ថភាព bucket បន្ថែម (token និង leaky bucket)។"),
    S(
      "pattern",
      ["steady", "burst", "random"],
      "burst",
      "Generated traffic when no times are pasted.",
      "ចរាចរណ៍ដែលបង្កើតពេលមិនបិទភ្ជាប់ពេលវេលា។",
    ),
    N("seed", 1, 0, 1000000, "Seed for the random pattern.", "seed សម្រាប់លំនាំចៃដន្យ។"),
  ],
  samples: [
    { options: { algorithm: "fixed-window", limit: 3, windowMs: 1000, pattern: "burst" } },
    { input: "0 100 200 300 400 500 1900 2000 2100", options: { algorithm: "sliding-window-log", limit: 3, windowMs: 1000 } },
  ],
  limits: [
    "Deterministic, in-memory, single client; it does not model distributed counters or clock drift. At most 5000 requests.",
    "កំណត់ជាក់លាក់ ក្នុងអង្គចងចាំ client តែមួយ មិនធ្វើគំរូ counter ចែកចាយ ឬ clock drift ទេ។ អតិបរមា 5000 សំណើ។",
  ],
  related: ["api-rate-limit-calculator", "api-rate-limit-configuration-generator", "api-rate-limit-header-inspector"],
  run: fromBoth((text, o) => {
    const limit = o.int("limit", 5, 1, 100000);
    const W = o.int("windowMs", 1000, 1, 86_400_000);
    const burst = o.int("burst", 0, 0, 100000);
    const alg = o.choice("algorithm", ALGS, "token-bucket");
    let times: number[];
    if (text.trim()) {
      times = text
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
      if (times.some((t) => !Number.isFinite(t) || t < 0))
        fail("BAD_TIMES", ["Request times must be non-negative numbers (milliseconds).", "ពេលសំណើត្រូវតែជាលេខមិនអវិជ្ជមាន (មិល្លីវិនាទី)។"]);
      times.sort((a, b) => a - b);
    } else {
      const pat = o.str("pattern", "burst") ?? "burst";
      const rnd = prng(o.int("seed", 1, 0, 1_000_000));
      times = [];
      if (pat === "steady") for (let i = 0; i < 20; i++) times.push(Math.round((i * W) / limit / 1.5));
      else if (pat === "burst") for (const base of [0, W - 100, W + 50, 3 * W]) for (let i = 0; i < limit; i++) times.push(base + i * 10);
      else for (let i = 0, t = 0; i < 30; i++) times.push((t += Math.round(rnd() * (W / limit) * 1.2)));
      times.sort((a, b) => a - b);
    }
    if (times.length > 5000) fail("TOO_LARGE", ["At most 5000 requests.", "អតិបរមា 5000 សំណើ។"]);
    const cap = limit + burst;
    const rate = limit / W;
    let tokens = cap;
    let last = times[0] ?? 0;
    let level = 0;
    const log: number[] = [];
    const winCount = new Map<number, number>();
    let allowed = 0;
    const rows = times.map((t) => {
      let ok: boolean;
      let note = "";
      if (alg === "fixed-window") {
        const k = Math.floor(t / W);
        const c = winCount.get(k) ?? 0;
        ok = c < limit;
        if (ok) winCount.set(k, c + 1);
        note = `window ${k} count ${ok ? c + 1 : c}/${limit}`;
      } else if (alg === "sliding-window-log") {
        while (log.length && log[0] <= t - W) log.shift();
        ok = log.length < limit;
        if (ok) log.push(t);
        note = `${log.length}/${limit} in the last ${W} ms`;
      } else if (alg === "sliding-window-counter") {
        const k = Math.floor(t / W);
        const prev = winCount.get(k - 1) ?? 0;
        const cur = winCount.get(k) ?? 0;
        const est = prev * (1 - (t % W) / W) + cur;
        ok = est + 1 <= limit;
        if (ok) winCount.set(k, cur + 1);
        note = `weighted estimate ${est.toFixed(2)}/${limit}`;
      } else if (alg === "token-bucket") {
        tokens = Math.min(cap, tokens + (t - last) * rate);
        last = t;
        ok = tokens >= 1;
        if (ok) tokens -= 1;
        note = `tokens left ${tokens.toFixed(2)}`;
      } else {
        level = Math.max(0, level - (t - last) * rate);
        last = t;
        ok = level + 1 <= cap;
        if (ok) level += 1;
        note = `bucket level ${level.toFixed(2)}/${cap}`;
      }
      if (ok) allowed++;
      return `${String(t).padStart(7)} ms  ${ok ? "ALLOW" : "DENY "}  ${note}`;
    });
    const maxBoundary = (() => {
      let best = 0;
      const ok = times.filter((_, i) => rows[i].includes("ALLOW"));
      for (let i = 0, j = 0; i < ok.length; i++) {
        while (ok[i] - ok[j] >= W) j++;
        best = Math.max(best, i - j + 1);
      }
      return best;
    })();
    return out(
      report(
        [
          ["Settings", `${alg}, limit ${limit} per ${W} ms${burst ? `, burst ${burst}` : ""}, ${times.length} requests`],
          ["Timeline", rows.join("\n")],
          [
            "Summary",
            `allowed ${allowed}, denied ${times.length - allowed}; most allowed requests in any ${W} ms span: ${maxBoundary}${maxBoundary > limit ? " (more than the limit: the boundary burst of this algorithm)" : ""}`,
          ],
        ],
        false,
      ),
      "rate-limit-simulation.txt",
      "text/plain",
      { allowed, denied: times.length - allowed },
    );
  }),
});

// ---------------------------------------------------------------- 11 configuration analyzer
interface Rule {
  id: string;
  re: RegExp;
  severity: Severity;
  title: string;
  fix: string;
}
const CONFIG_RULES: Rule[] = [
  {
    id: "CFG-CORS-STAR",
    re: /(?:access-control-allow-origin\b[^\n]*\*|allowedOrigins?\s*\(?\s*["']\*["']|origin\s*:\s*(?:["']\*["']|true)\b|allow_origins?\s*[:=]\s*\[?\s*["']?\*)/i,
    severity: "medium",
    title: "CORS allows any origin.",
    fix: "List explicit origins.",
  },
  {
    id: "CFG-CSRF-OFF",
    re: /csrf\s*(?:\(\s*\))?\s*\.\s*disable|csrf\s*[:=]\s*false|csrf_?protection\s*[:=]\s*(?:false|off)/i,
    severity: "medium",
    title: "CSRF protection is disabled (acceptable only for stateless token APIs).",
    fix: "Keep it on for cookie-authenticated endpoints.",
  },
  {
    id: "CFG-PERMIT-ALL",
    re: /anyRequest\s*\(\s*\)\s*\.\s*permitAll|\.permitAll\s*\(\s*\)\s*;?\s*$/im,
    severity: "high",
    title: "A catch-all rule permits every request.",
    fix: "Use `anyRequest().authenticated()` or `denyAll()`.",
  },
  {
    id: "CFG-DEBUG",
    re: /\bdebug\s*[:=]\s*(?:true|1|on)\b|\bDEBUG\s*=\s*True\b|APP_DEBUG\s*=\s*true|NODE_ENV\s*[:=]\s*["']?development/i,
    severity: "medium",
    title: "Debug / development mode is enabled.",
    fix: "Disable it in production.",
  },
  {
    id: "CFG-ACTUATOR",
    re: /management\.endpoints\.web\.exposure\.include\s*[:=]\s*["']?\*|management\.endpoint\.\w+\.enabled\s*[:=]\s*true.*(?:env|heapdump)/i,
    severity: "high",
    title: "All management/actuator endpoints are exposed.",
    fix: "Expose only health and info, and protect the rest.",
  },
  {
    id: "CFG-TLS-VERIFY",
    re: /rejectUnauthorized\s*:\s*false|verify\s*=\s*False|InsecureSkipVerify\s*:\s*true|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*["']?0|trust-?all|--insecure\b|curl\s[^\n]*\s-k\b|ssl[_.-]?verify\w*\s*[:=]\s*(?:false|off|0)/i,
    severity: "high",
    title: "TLS certificate verification is turned off.",
    fix: "Verify certificates; add your CA instead.",
  },
  {
    id: "CFG-OLD-TLS",
    re: /ssl_protocols[^;\n]*(?:SSLv\d|TLSv1(?:\.[01])?\b(?!\.))|(?:minVersion|min_version|ssl\.version)\s*[:=]\s*["']?TLSv?1(?:\.[01])?\b/i,
    severity: "high",
    title: "Obsolete SSL/TLS versions are allowed.",
    fix: "Allow TLS 1.2 and 1.3 only.",
  },
  {
    id: "CFG-PLAIN-HTTP",
    re: /\bhttp:\/\/(?!localhost|127\.|0\.0\.0\.0|\[::1\]|example\.|schemas?\.|www\.w3\.org|xmlns)[\w.-]+/i,
    severity: "low",
    title: "A plain http:// URL is configured.",
    fix: "Use https://.",
  },
  {
    id: "CFG-JWT-NONE",
    re: /["']?alg(?:orithm)?["']?\s*[:=]\s*["']?none\b|allow[_-]?none|algorithms?\s*[:=]\s*\[[^\]]*none/i,
    severity: "high",
    title: "JWT algorithm `none` is accepted.",
    fix: "Allow-list one signing algorithm.",
  },
  {
    id: "CFG-WEAK-SECRET",
    re: /(?:secret|jwt[_-]?key|signing[_-]?key)\s*[:=]\s*["']?(?:secret|changeme|password|123456|admin|test|default|your[-_ ]?secret\S*)["']?\s*$/im,
    severity: "high",
    title: "A default or guessable secret is configured.",
    fix: "Use a random 32+ byte secret from a secret manager.",
  },
  {
    id: "CFG-DEFAULT-CREDS",
    re: /(?:user(?:name)?|login)\s*[:=]\s*["']?admin["']?[\s\S]{0,40}?password\s*[:=]\s*["']?(?:admin|password|123456|changeme|root)\b/i,
    severity: "high",
    title: "Default administrator credentials.",
    fix: "Remove them and force a unique password.",
  },
  {
    id: "CFG-COOKIE-FLAGS",
    re: /(?:http_?only|secure)\s*[:=]\s*(?:false|off|0)\b|same_?site\s*[:=]\s*["']?none/i,
    severity: "medium",
    title: "Cookie protection flags are weakened.",
    fix: "Set Secure, HttpOnly and SameSite=Lax.",
  },
  {
    id: "CFG-SERVER-TOKENS",
    re: /server_tokens\s+on|expose_php\s*=\s*on|ServerTokens\s+(?:Full|OS|Minor|Minimal|Major)|ServerSignature\s+On/i,
    severity: "low",
    title: "Server version banner is enabled.",
    fix: "server_tokens off (Apache: ServerTokens Prod).",
  },
  {
    id: "CFG-AUTOINDEX",
    re: /autoindex\s+on|Options\s+[^\n]*\bIndexes\b/i,
    severity: "medium",
    title: "Directory listing is enabled.",
    fix: "Turn autoindex / Indexes off.",
  },
  {
    id: "CFG-BIND-ALL",
    re: /(?:bind|host|listen|address)\s*[:=]?\s*["']?0\.0\.0\.0\b/i,
    severity: "low",
    title: "Service listens on all interfaces.",
    fix: "Bind to the needed interface or put it behind a proxy.",
  },
  {
    id: "CFG-NO-RATE-LIMIT",
    re: /^(?![\s\S]*(?:rate[_-]?limit|limit_req|throttl|bucket4j|RateLimiter))[\s\S]+$/i,
    severity: "info",
    title: "No rate-limit setting found in this snippet.",
    fix: "Add rate limiting at the gateway or in the app.",
  },
];
const configAnalyzer = sens({
  nameKh: "កម្មវិធីវិភាគ API Security Configuration",
  desc: [
    "Scans pasted configuration (Nginx, Spring, Express, env files, YAML) for risky settings: wildcard CORS, disabled TLS verification, debug mode, exposed actuators, weak secrets and more.",
    "ស្កេនការកំណត់ដែលបិទភ្ជាប់ (Nginx, Spring, Express, env, YAML) រកការកំណត់ហានិភ័យ៖ CORS wildcard បិទការផ្ទៀងផ្ទាត់ TLS debug mode actuator ដែលបើក secret ខ្សោយ និងផ្សេងៗទៀត។",
  ],
  use: [
    "Use it as a quick review of a config file before it is deployed; each finding shows the line number.",
    "ប្រើជាការពិនិត្យរហ័សនៃឯកសារកំណត់មុនដាក់ដំណើរការ ការរកឃើញនីមួយៗបង្ហាញលេខបន្ទាត់។",
  ],
  kind: "analyzer",
  options: [{ name: "input", type: "textarea", required: true, desc: ["The configuration text to scan.", "អត្ថបទការកំណត់ដែលត្រូវស្កេន។"] }],
  samples: [
    {
      input:
        "server:\n  ssl:\n    enabled: true\nmanagement.endpoints.web.exposure.include=*\nspring.security.csrf.enabled=false\ndebug=true\njwt.secret=changeme",
    },
    {
      input:
        "ssl_protocols TLSv1 TLSv1.2;\nserver_tokens on;\nadd_header Access-Control-Allow-Origin *;\nlocation /files { autoindex on; }\nlimit_req_zone $binary_remote_addr zone=a:10m rate=5r/s;\nhttp.authorizeRequests().anyRequest().permitAll();",
    },
  ],
  limits: [
    "Pattern based (about 15 rules): it finds common mistakes, not every one, and cannot see settings applied elsewhere. Secret values are never printed.",
    "ផ្អែកលើលំនាំ (ប្រហែល 15 rule)៖ រកឃើញកំហុសទូទៅ មិនមែនទាំងអស់ ហើយមិនឃើញការកំណត់ដែលអនុវត្តកន្លែងផ្សេង។ តម្លៃសម្ងាត់មិនត្រូវបានបង្ហាញទេ។",
  ],
  related: ["api-security-header-checker", "api-https-configuration-checker", "api-sensitive-response-detector"],
  run: fromBoth((text) => {
    const lines = text.split(/\r?\n/);
    const f: Finding[] = [];
    for (const r of CONFIG_RULES) {
      if (r.id === "CFG-NO-RATE-LIMIT") {
        if (r.re.test(text.slice(0, 200_000)) && lines.length > 3) f.push({ severity: r.severity, id: r.id, title: r.title, fix: r.fix });
        continue;
      }
      const hit = lines.findIndex((l) => r.re.test(l.slice(0, 500)));
      const multi = hit < 0 && r.re.test(text.slice(0, 200_000));
      if (hit >= 0 || multi)
        f.push({ severity: r.severity, id: r.id, title: `${r.title}${hit >= 0 ? ` (line ${hit + 1})` : ""}`, fix: r.fix });
    }
    const secrets = detect(text, [
      "private-key",
      "aws-access-key",
      "github-token",
      "stripe-key",
      "slack-token",
      "basic-auth-url",
      "kv-secret",
    ]);
    for (const s of secrets.slice(0, 20))
      f.push({
        severity: "high",
        id: "CFG-SECRET",
        title: `${s.label} hard-coded at line ${s.line}: ${maskHit(s)}`,
        fix: "Move it to a secret manager or environment variable and rotate it.",
      });
    if (!f.some((x) => x.severity !== "info")) f.push({ severity: "pass", id: "CFG-OK", title: "No risky setting recognised." });
    return out(report(scoreSections(f)), "config-analysis.txt");
  }),
});

// ---------------------------------------------------------------- 12 sensitive header detector
const SENSITIVE_HEADERS: [RegExp, string][] = [
  [/^authorization$/i, "credential"],
  [/^proxy-authorization$/i, "credential"],
  [/^cookie$/i, "session cookie"],
  [/^set-cookie$/i, "session cookie"],
  [/^x-?api-?key$|^api-?key$/i, "API key"],
  [/^x-(auth|access|id|refresh)-token$/i, "token"],
  [/^x-csrf-token$|^x-xsrf-token$/i, "CSRF token"],
  [/^x-amz-security-token$/i, "cloud credential"],
  [/^x-(forwarded-for|real-ip)$|^forwarded$/i, "client IP (personal data)"],
  [/^x-?(client|api)-?secret$/i, "secret"],
  [/^x-hub-signature(-256)?$|^stripe-signature$/i, "webhook signature"],
];
const headerDetector = sens({
  nameKh: "កម្មវិធីរក API Sensitive Header",
  desc: [
    "Finds headers that carry credentials or personal data (Authorization, Cookie, API keys, tokens, client IPs) and secret-looking values in any header, with masked output.",
    "រក header ដែលផ្ទុកព័ត៌មានសម្ងាត់ ឬទិន្នន័យផ្ទាល់ខ្លួន (Authorization, Cookie, API key, token, IP client) និងតម្លៃដូចសម្ងាត់ក្នុង header ណាមួយ ដោយលទ្ធផលត្រូវបានបិទបាំង។",
  ],
  use: [
    "Use it before sharing a request log, HAR excerpt or bug report to see what must be removed.",
    "ប្រើមុនចែករំលែកកំណត់ហេតុសំណើ HAR ឬរបាយការណ៍បញ្ហា ដើម្បីដឹងអ្វីដែលត្រូវលុប។",
  ],
  kind: "analyzer",
  options: [
    { name: "input", type: "textarea", required: true, desc: ["Pasted request or response headers.", "header សំណើ ឬឆ្លើយតបដែលបិទភ្ជាប់។"] },
    B("showSafeCopy", true, "Also print the header block with the sensitive values masked.", "បង្ហាញ header ជាមួយតម្លៃសម្ងាត់ត្រូវបានបិទបាំងផងដែរ។"),
  ],
  samples: [
    {
      input:
        "GET /v1/me HTTP/1.1\nHost: api.example.com\nAuthorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl\nCookie: sid=abcdef123456; theme=dark\nX-Forwarded-For: 203.0.113.9",
    },
    {
      input:
        "HTTP/1.1 200 OK\nSet-Cookie: session=9f8e7d6c5b4a; HttpOnly\nX-Debug: user=a@b.example\nX-Api-Key: sk_live_abcdefghijklmnop1234",
      options: { showSafeCopy: false },
    },
  ],
  limits: [
    "Matches well-known header names and secret-looking values; an unusual custom header with a secret may need a manual check.",
    "ផ្គូផ្គងឈ្មោះ header ដែលស្គាល់ និងតម្លៃដូចសម្ងាត់ ឯ header ផ្ទាល់ខ្លួនមិនធម្មតាដែលមានសម្ងាត់ត្រូវពិនិត្យដោយដៃ។",
  ],
  related: ["api-secret-masking-tool", "api-sensitive-response-detector", "api-security-header-checker"],
  run: fromBoth((text, o) => {
    const h = parseHeaderBlock(text);
    const rows: string[] = [];
    const safe: string[] = [];
    for (const [n, v] of h.headers) {
      const byName = SENSITIVE_HEADERS.find(([re]) => re.test(n));
      const hits = detect(v);
      let masked = v;
      for (const hit of [...hits].reverse()) masked = masked.slice(0, hit.start) + maskHit(hit) + masked.slice(hit.end);
      if (byName && !hits.length)
        masked = v.length > 12 ? v.slice(0, 2) + "*".repeat(Math.min(v.length - 6, 16)) + v.slice(-4) : "*".repeat(v.length);
      if (byName && /^(set-)?cookie$/i.test(n))
        masked = v.replace(/([^=;\s]+)=([^;]*)/g, (m, k: string, val: string, off: number) =>
          off === 0 || !/^(path|domain|expires|max-age|samesite|secure|httponly)$/i.test(k)
            ? `${k}=${val.length > 4 ? val.slice(0, 1) + "***" : "***"}`
            : m,
        );
      if (byName || hits.length)
        rows.push(
          `${n}: ${byName ? byName[1] : "secret-looking value"}${hits.length ? ` (${[...new Set(hits.map((x) => x.label))].join(", ")})` : ""}  ->  ${masked}`,
        );
      safe.push(`${n}: ${byName || hits.length ? masked : v}`);
    }
    return out(
      report([
        ["Sensitive headers", rows.join("\n") || "none found"],
        o.bool("showSafeCopy", true) ? ["Safe copy to share", safe.join("\n")] : null,
      ]),
      "sensitive-headers.txt",
      "text/plain",
      { count: rows.length },
    );
  }),
});

export const SECURITY_TOOLS: ApiToolMap = {
  "api-security-header-checker": headerChecker,
  "api-authentication-configuration-checker": authChecker,
  "api-authorization-configuration-checker": authzChecker,
  "api-cors-configuration-generator": corsGenerator,
  "api-cors-tester": corsTool(false),
  "api-cors-preflight-tester": corsTool(true),
  "api-rate-limit-configuration-generator": rateConfig,
  "api-rate-limit-header-inspector": rateInspector,
  "api-rate-limit-calculator": rateCalc,
  "api-rate-limit-simulator": rateSim,
  "api-security-configuration-analyzer": configAnalyzer,
  "api-sensitive-header-detector": headerDetector,
  ...SECURITY_TOOLS_2,
};
void A;
