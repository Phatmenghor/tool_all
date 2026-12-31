/* Builders of the API documentation tools: a DocModel (or two) in, document blocks out. Pure and deterministic. */
import { emptyRequest, parseHttpUrl, toCurl, type RequestSpec } from "./request";
import { generateCode } from "./codegen";
import {
  diffModels,
  parseChangeList,
  statusText,
  STATUS_MEANING,
  type DAuth,
  type DEndpoint,
  type DParam,
  type DocModel,
  type ModelChange,
} from "./docmodel";
import { code, type Block, type Cell } from "./docrender";

export type Lang = "en" | "km";
const LBL: Record<string, [string, string]> = {
  overview: ["Overview", "ទិដ្ឋភាពទូទៅ"],
  baseUrl: ["Base URL", "URL មូលដ្ឋាន"],
  version: ["Version", "កំណែ"],
  auth: ["Authentication", "ការផ្ទៀងផ្ទាត់ភាពត្រឹមត្រូវ"],
  endpoints: ["Endpoints", "Endpoint"],
  parameters: ["Parameters", "ប៉ារ៉ាម៉ែត្រ"],
  headers: ["Headers", "ក្បាលសំណើ"],
  requestBody: ["Request body", "ខ្លឹមសារសំណើ"],
  responses: ["Responses", "ចម្លើយតប"],
  example: ["Example", "ឧទាហរណ៍"],
  errors: ["Errors", "កំហុស"],
  name: ["Name", "ឈ្មោះ"],
  in: ["In", "ទីតាំង"],
  type: ["Type", "ប្រភេទ"],
  required: ["Required", "ចាំបាច់"],
  description: ["Description", "ការពិពណ៌នា"],
  status: ["Status", "ស្ថានភាព"],
  meaning: ["Meaning", "អត្ថន័យ"],
  yes: ["yes", "បាទ/ចាស"],
  no: ["no", "ទេ"],
  none: ["None", "គ្មាន"],
  deprecated: ["Deprecated", "ឈប់ប្រើ"],
  method: ["Method", "វិធីសាស្ត្រ"],
  path: ["Path", "ផ្លូវ"],
  summary: ["Summary", "សង្ខេប"],
  security: ["Security", "សុវត្ថិភាព"],
  tags: ["Tags", "ស្លាក"],
  default: ["Default", "លំនាំដើម"],
  values: ["Allowed values", "តម្លៃដែលអនុញ្ញាត"],
  contentType: ["Content type", "ប្រភេទខ្លឹមសារ"],
  fields: ["Fields", "វាល"],
  public: ["No authentication required", "មិនតម្រូវការផ្ទៀងផ្ទាត់"],
  breaking: ["Breaking", "ផ្លាស់ប្តូរមិនត្រូវគ្នា"],
};
export const L = (lang: Lang, k: string): string => (LBL[k] ?? [k, k])[lang === "km" ? 1 : 0];

const yn = (lang: Lang, b: boolean): string => L(lang, b ? "yes" : "no");
const kind = (e: DEndpoint): string => `${e.method} ${e.path}`;
export const anchor = (s: string): string => s;

export function matches(e: DEndpoint, filter: string): boolean {
  const f = filter.trim().toLowerCase();
  if (!f) return true;
  const tokens = f
    .split(/[,\n]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  return tokens.some((t) => {
    const m = /^(get|post|put|patch|delete|head|options|trace)\s+(\S+)$/.exec(t);
    if (m) return e.method.toLowerCase() === m[1] && (e.path.toLowerCase() === m[2] || e.path.toLowerCase().startsWith(m[2]));
    return [e.method, e.path, e.operationId ?? "", e.summary, ...e.tags].some((x) => x.toLowerCase().includes(t));
  });
}
export function selectEndpoints(m: DocModel, filter: string, max = 500): DEndpoint[] {
  return m.endpoints.filter((e) => matches(e, filter)).slice(0, max);
}
export function groupEndpoints(eps: DEndpoint[], by: "tag" | "path" | "none"): [string, DEndpoint[]][] {
  if (by === "none") return [["", eps]];
  const g = new Map<string, DEndpoint[]>();
  for (const e of eps) {
    const key = by === "tag" ? (e.tags[0] ?? "Other") : "/" + (e.path.split("/").filter(Boolean)[0] ?? "");
    const l = g.get(key) ?? [];
    l.push(e);
    g.set(key, l);
  }
  return [...g.entries()];
}

// ------------------------------------------------------------------ examples

const exVal = (p: DParam): string =>
  p.example ?? p.defaultValue ?? p.enumValues?.[0] ?? (/int|number/.test(p.type) ? "1" : /bool/.test(p.type) ? "true" : "example");
export function baseUrlOf(m: DocModel, override = ""): string {
  const b = (override || m.servers[0]?.url || "https://api.example.com").replace(/\/+$/, "");
  return /^https?:\/\//i.test(b) ? b : `https://${b.replace(/^\/+/, "") || "api.example.com"}`;
}
export function authOf(m: DocModel, e: DEndpoint): DAuth | undefined {
  const names = e.security.length ? e.security : m.globalSecurity;
  if (names.includes("none")) return undefined;
  return m.auth.find((a) => names.includes(a.name));
}
/** A runnable example request of an endpoint. Secrets are placeholders. */
export function exampleSpec(m: DocModel, e: DEndpoint, baseOverride = ""): RequestSpec {
  const spec = emptyRequest();
  spec.method = e.method;
  let path = e.path.replace(/\{(\w+)\}/g, (_, n: string) =>
    encodeURIComponent(
      exVal(
        e.params.find((p) => p.in === "path" && p.name === n) ?? { name: n, in: "path", required: true, type: "string", description: "" },
      ),
    ),
  );
  const q = e.params.filter((p) => p.in === "query" && (p.required || p.example !== undefined));
  if (q.length) path += "?" + q.map((p) => `${encodeURIComponent(p.name)}=${encodeURIComponent(exVal(p))}`).join("&");
  spec.url = baseUrlOf(m, baseOverride) + path;
  for (const h of e.params.filter((p) => p.in === "header" && p.required)) spec.headers.push({ name: h.name, value: exVal(h) });
  const a = authOf(m, e);
  if (a?.type === "http" && /bearer/i.test(a.scheme ?? "")) spec.auth = { type: "bearer", token: "<TOKEN>" };
  else if (a?.type === "http" && /basic/i.test(a.scheme ?? "")) spec.auth = { type: "basic", user: "<USER>", pass: "<PASSWORD>" };
  else if (a?.type === "apiKey" && a.keyName) {
    if (a.in === "query") spec.url += (spec.url.includes("?") ? "&" : "?") + `${encodeURIComponent(a.keyName)}=%3CAPI_KEY%3E`;
    else spec.headers.push({ name: a.keyName, value: "<API_KEY>" });
  } else if (a?.type === "oauth2" || a?.type === "openIdConnect") spec.auth = { type: "bearer", token: "<ACCESS_TOKEN>" };
  if (e.body && !["GET", "HEAD"].includes(e.method)) {
    const ct = e.body.contentType;
    if (/json/.test(ct)) spec.body = { kind: "json", text: e.body.example ? compactJson(e.body.example) : "{}" };
    else if (/x-www-form-urlencoded/.test(ct))
      spec.body = {
        kind: "form",
        text: e.body.fields.map((f) => `${encodeURIComponent(f.name)}=${encodeURIComponent(f.example ?? "example")}`).join("&"),
      };
    else if (/multipart/.test(ct))
      spec.body = {
        kind: "multipart",
        fields: e.body.fields.map((f) =>
          f.type === "file" || /binary/.test(f.type)
            ? { name: f.name, value: "", file: "./file.bin" }
            : { name: f.name, value: f.example ?? "example" },
        ),
      };
    else {
      spec.body = { kind: "raw", text: e.body.example ?? "" };
      spec.headers.push({ name: "Content-Type", value: ct });
    }
  }
  try {
    parseHttpUrl(spec.url);
  } catch {
    spec.url = "https://api.example.com" + (path.startsWith("/") ? path : "/" + path);
  }
  return spec;
}
function compactJson(s: string): string {
  try {
    return JSON.stringify(JSON.parse(s));
  } catch {
    return s;
  }
}
export function exampleBlocks(m: DocModel, e: DEndpoint, langs: readonly string[], baseOverride = "", lang: Lang = "en"): Block[] {
  const spec = exampleSpec(m, e, baseOverride);
  const out: Block[] = [];
  for (const l of langs) {
    if (l === "curl") out.push({ t: "code", lang: "bash", text: toCurl(spec, { multiline: true }) });
    else if (l === "fetch")
      out.push({ t: "code", lang: "javascript", text: generateCode(spec, "javascript-fetch", { redact: false }).trimEnd() });
    else if (l === "python")
      out.push({ t: "code", lang: "python", text: generateCode(spec, "python-requests", { redact: false }).trimEnd() });
    else if (l === "node") out.push({ t: "code", lang: "javascript", text: generateCode(spec, "nodejs", { redact: false }).trimEnd() });
  }
  void lang;
  return out;
}

// ------------------------------------------------------------------ tables

export function paramTable(params: DParam[], lang: Lang, withIn = true): Block {
  const head = [L(lang, "name"), ...(withIn ? [L(lang, "in")] : []), L(lang, "type"), L(lang, "required"), L(lang, "description")];
  return {
    t: "table",
    head,
    rows: params.map((p) => {
      const extra = [
        p.enumValues?.length ? `${L(lang, "values")}: ${p.enumValues.slice(0, 20).join(", ")}` : "",
        p.defaultValue !== undefined ? `${L(lang, "default")}: ${p.defaultValue}` : "",
        p.example !== undefined ? `${L(lang, "example")}: ${p.example}` : "",
      ].filter(Boolean);
      return [
        code(p.name),
        ...(withIn ? [p.in] : []),
        code(p.type),
        yn(lang, p.required),
        [p.description, ...extra].filter(Boolean).join(". "),
      ] as Cell[];
    }),
  };
}
export function headerRows(
  m: DocModel,
  eps: DEndpoint[],
): { name: string; required: boolean; description: string; example: string; where: string }[] {
  const out = new Map<string, { name: string; required: boolean; description: string; example: string; where: Set<string> }>();
  const add = (name: string, required: boolean, description: string, example: string, where: string) => {
    const k = name.toLowerCase();
    const x = out.get(k) ?? { name, required, description, example, where: new Set<string>() };
    x.required = x.required && required;
    if (!x.description) x.description = description;
    x.where.add(where);
    out.set(k, x);
  };
  for (const e of eps) {
    for (const p of e.params.filter((q) => q.in === "header")) add(p.name, p.required, p.description, exVal(p), kind(e));
    const a = authOf(m, e);
    if (a?.type === "http")
      add(
        "Authorization",
        true,
        `${a.scheme ?? ""} credentials`.trim(),
        /bearer/i.test(a.scheme ?? "") ? "Bearer <TOKEN>" : "Basic <BASE64(user:password)>",
        kind(e),
      );
    if (a?.type === "apiKey" && a.in !== "query" && a.keyName) add(a.keyName, true, "API key", "<API_KEY>", kind(e));
    if (a?.type === "oauth2" || a?.type === "openIdConnect")
      add("Authorization", true, "OAuth access token", "Bearer <ACCESS_TOKEN>", kind(e));
    if (e.body) add("Content-Type", true, "Media type of the request body", e.body.contentType, kind(e));
    if (e.responses.some((r) => r.contentType))
      add("Accept", false, "Media type the client accepts", e.responses.find((r) => r.contentType)!.contentType!, kind(e));
  }
  return [...out.values()].map((x) => ({
    ...x,
    where: x.where.size > 3 ? `${[...x.where].slice(0, 3).join(", ")} (+${x.where.size - 3})` : [...x.where].join(", "),
  }));
}
export function headerTable(m: DocModel, eps: DEndpoint[], lang: Lang): Extract<Block, { t: "table" }> {
  const rows = headerRows(m, eps);
  return {
    t: "table",
    head: [L(lang, "name"), L(lang, "required"), L(lang, "description"), L(lang, "example"), "Endpoints"],
    rows: rows.map((r) => [code(r.name), yn(lang, r.required), r.description, code(r.example), r.where]),
  };
}
export function statusRows(eps: DEndpoint[]): { status: string; text: string; endpoints: string[]; descriptions: Set<string> }[] {
  const map = new Map<string, { status: string; text: string; endpoints: string[]; descriptions: Set<string> }>();
  for (const e of eps)
    for (const r of e.responses) {
      const x = map.get(r.status) ?? { status: r.status, text: statusText(r.status), endpoints: [], descriptions: new Set<string>() };
      x.endpoints.push(kind(e));
      if (r.description) x.descriptions.add(r.description);
      map.set(r.status, x);
    }
  return [...map.values()].sort((a, b) => a.status.localeCompare(b.status));
}
export function statusTable(eps: DEndpoint[], lang: Lang): Extract<Block, { t: "table" }> {
  const rows = statusRows(eps);
  return {
    t: "table",
    head: [L(lang, "status"), L(lang, "description"), L(lang, "meaning"), "Endpoints"],
    rows: rows.map((r) => [
      code(r.status),
      r.text,
      [...r.descriptions].slice(0, 3).join(" / ") || STATUS_MEANING[r.status] || "",
      r.endpoints.length > 4 ? `${r.endpoints.slice(0, 4).join(", ")} (+${r.endpoints.length - 4})` : r.endpoints.join(", "),
    ]),
  };
}

// ------------------------------------------------------------------ sections

export interface BuildOpts {
  lang: Lang;
  filter: string;
  group: "tag" | "path" | "none";
  examples: boolean;
  exampleLangs: readonly string[];
  baseUrl: string;
  level: 1 | 2 | 3;
}
const H = (level: number, text: string): Block => ({ t: "h", level: Math.min(6, Math.max(1, level)) as 1 | 2 | 3 | 4 | 5 | 6, text });
export function overviewBlocks(m: DocModel, o: BuildOpts, titleLevel = 1): Block[] {
  const b: Block[] = [H(titleLevel, m.title)];
  if (m.description) b.push({ t: "p", text: m.description });
  const facts: Cell[] = [[`${L(o.lang, "version")}: `, code(m.version)]];
  if (m.servers.length)
    for (const s of m.servers.slice(0, 5))
      facts.push([`${L(o.lang, "baseUrl")}: `, code(s.url), s.description ? ` (${s.description})` : ""]);
  facts.push(`${L(o.lang, "endpoints")}: ${m.endpoints.length}`);
  b.push({ t: "ul", items: facts });
  for (const w of m.warnings.slice(0, 5)) b.push({ t: "note", text: w });
  return b;
}
export function authBlocks(m: DocModel, o: BuildOpts, level = 2): Block[] {
  const b: Block[] = [H(level, L(o.lang, "auth"))];
  if (!m.auth.length) {
    b.push({
      t: "p",
      text: m.endpoints.some((e) => e.params.some((p) => p.in === "header" && /^(authorization|x-api-key)$/i.test(p.name)))
        ? "Endpoints expect credentials in request headers; no security scheme is declared in the source."
        : L(o.lang, "public") + ".",
    });
    return b;
  }
  if (m.globalSecurity.length)
    b.push({ t: "p", text: ["Default: ", ...m.globalSecurity.flatMap((n, i) => (i ? [", ", code(n)] : [code(n)]))] });
  for (const a of m.auth) {
    b.push(H(level + 1, a.name));
    if (a.description) b.push({ t: "p", text: a.description });
    const spec = emptyRequest();
    spec.method = "GET";
    spec.url = baseUrlOf(m, o.baseUrl) + "/resource";
    if (a.type === "http" && /bearer/i.test(a.scheme ?? "")) {
      b.push({
        t: "p",
        text: [
          "Send the token in the ",
          code("Authorization"),
          ` header${a.bearerFormat ? ` (${a.bearerFormat})` : ""}. Keep tokens out of URLs, logs and source control.`,
        ],
      });
      spec.auth = { type: "bearer", token: "<TOKEN>" };
    } else if (a.type === "http" && /basic/i.test(a.scheme ?? "")) {
      b.push({ t: "p", text: ["Send ", code("Authorization: Basic base64(user:password)"), ". Use only over HTTPS."] });
      spec.auth = { type: "basic", user: "<USER>", pass: "<PASSWORD>" };
    } else if (a.type === "apiKey") {
      b.push({ t: "p", text: ["Send the API key in the ", code(a.keyName ?? "key"), ` ${a.in ?? "header"}.`] });
      if (a.in === "query") spec.url += `?${a.keyName ?? "key"}=%3CAPI_KEY%3E`;
      else spec.headers.push({ name: a.keyName ?? "X-API-Key", value: "<API_KEY>" });
    } else if (a.type === "oauth2") {
      for (const f of a.flows) {
        b.push({
          t: "p",
          text: [
            `OAuth 2.0 flow `,
            code(f.name),
            f.authorizationUrl ? ["; authorization URL ", code(f.authorizationUrl)] : "",
            f.tokenUrl ? ["; token URL ", code(f.tokenUrl)] : "",
          ].flat() as Cell,
        });
        if (f.scopes.length)
          b.push({ t: "table", head: ["Scope", L(o.lang, "description")], rows: f.scopes.slice(0, 100).map(([k, v]) => [code(k), v]) });
      }
      spec.auth = { type: "bearer", token: "<ACCESS_TOKEN>" };
    } else b.push({ t: "p", text: `Scheme type: ${a.type}.` });
    if (spec.auth || spec.headers.length || spec.url.includes("?"))
      b.push({ t: "code", lang: "bash", text: toCurl(spec, { multiline: true }) });
  }
  return b;
}
export function requestBlocks(e: DEndpoint, o: BuildOpts, level: number): Block[] {
  const b: Block[] = [];
  const params = e.params;
  if (params.length) {
    b.push(H(level, L(o.lang, "parameters")), paramTable(params, o.lang));
  }
  if (e.body) {
    b.push(H(level, L(o.lang, "requestBody")), {
      t: "p",
      text: [`${L(o.lang, "contentType")}: `, code(e.body.contentType), ` (${L(o.lang, "required")}: ${yn(o.lang, e.body.required)})`],
    });
    if (e.body.description) b.push({ t: "p", text: e.body.description });
    if (e.body.fields.length) b.push(paramTable(e.body.fields, o.lang, false));
    if (e.body.example) b.push({ t: "code", lang: /json/.test(e.body.contentType) ? "json" : "text", text: e.body.example });
  }
  return b;
}
export function responseBlocks(e: DEndpoint, o: BuildOpts, level: number): Block[] {
  const b: Block[] = [H(level, L(o.lang, "responses"))];
  if (!e.responses.length) return [...b, { t: "p", text: "No responses are documented in the source." }];
  b.push({
    t: "table",
    head: [L(o.lang, "status"), L(o.lang, "description"), L(o.lang, "contentType")],
    rows: e.responses.map((r) => [code(r.status), r.description || statusText(r.status), r.contentType ? code(r.contentType) : ""]),
  });
  for (const r of e.responses) {
    if (r.fields.length) b.push(H(level + 1, `${r.status} ${L(o.lang, "fields")}`), paramTable(r.fields, o.lang, false));
    if (r.example) b.push(H(level + 1, `${r.status} ${L(o.lang, "example")}`), { t: "code", lang: "json", text: r.example });
    if (r.headers.length)
      b.push({
        t: "table",
        head: [L(o.lang, "name"), L(o.lang, "description")],
        rows: r.headers.map((h) => [code(h.name), h.description]),
      });
  }
  return b;
}
export function endpointBlock(
  m: DocModel,
  e: DEndpoint,
  o: BuildOpts,
  level: number,
  parts: { request?: boolean; response?: boolean; examples?: boolean } = { request: true, response: true, examples: true },
): Block[] {
  const b: Block[] = [H(level, `${e.method} ${e.path}`)];
  if (e.deprecated) b.push({ t: "note", text: `${L(o.lang, "deprecated")}.` });
  if (e.summary) b.push({ t: "p", text: e.summary });
  if (e.description && e.description !== e.summary) b.push({ t: "p", text: e.description });
  const facts: Cell[] = [];
  if (e.operationId) facts.push(["operationId: ", code(e.operationId)]);
  if (e.tags.length) facts.push(`${L(o.lang, "tags")}: ${e.tags.join(", ")}`);
  const sec = e.security.length ? e.security : m.globalSecurity;
  facts.push(`${L(o.lang, "security")}: ${sec.length ? (sec.includes("none") ? L(o.lang, "public") : sec.join(", ")) : L(o.lang, "none")}`);
  b.push({ t: "ul", items: facts });
  if (parts.request !== false) b.push(...requestBlocks(e, o, level + 1));
  if (parts.response !== false) b.push(...responseBlocks(e, o, level + 1));
  if (parts.examples !== false && o.examples)
    b.push(H(level + 1, L(o.lang, "example")), ...exampleBlocks(m, e, o.exampleLangs, o.baseUrl, o.lang));
  return b;
}
export function endpointsSection(
  m: DocModel,
  o: BuildOpts,
  level = 2,
  parts?: { request?: boolean; response?: boolean; examples?: boolean },
): Block[] {
  const eps = selectEndpoints(m, o.filter);
  const b: Block[] = [H(level, L(o.lang, "endpoints"))];
  if (!eps.length) return [...b, { t: "p", text: "No endpoint matches the filter." }];
  b.push({
    t: "table",
    head: [L(o.lang, "method"), L(o.lang, "path"), L(o.lang, "summary")],
    rows: eps.map((e) => [code(e.method), code(e.path), e.summary]),
  });
  for (const [g, list] of groupEndpoints(eps, o.group)) {
    if (g) b.push(H(level + 1, g));
    for (const e of list) b.push(...endpointBlock(m, e, o, level + (g ? 2 : 1), parts));
  }
  return b;
}
export function errorBlocks(
  m: DocModel,
  o: BuildOpts,
  extra: { code: string; message: string; status?: string }[] = [],
  level = 2,
): Block[] {
  const b: Block[] = [H(level, L(o.lang, "errors"))];
  const eps = selectEndpoints(m, o.filter);
  const rows = statusRows(eps).filter((r) => /^[45]|default/.test(r.status));
  const std = ["400", "401", "403", "404", "429", "500"].filter((c) => !rows.some((r) => r.status === c));
  b.push({
    t: "p",
    text: "Errors use HTTP status codes. Treat 4xx as a problem with the request and 5xx as a server problem that may succeed on retry.",
  });
  b.push({
    t: "table",
    head: [L(o.lang, "status"), L(o.lang, "description"), L(o.lang, "meaning"), "Endpoints"],
    rows: [
      ...rows.map(
        (r) =>
          [
            code(r.status),
            r.text || "",
            [...r.descriptions].slice(0, 3).join(" / ") || STATUS_MEANING[r.status] || "",
            r.endpoints.length > 4 ? `${r.endpoints.slice(0, 4).join(", ")} (+${r.endpoints.length - 4})` : r.endpoints.join(", "),
          ] as Cell[],
      ),
      ...std.map((c) => [code(c), statusText(c), STATUS_MEANING[c] ?? "", "(any)"] as Cell[]),
    ],
  });
  const codes = [...m.errorCodes, ...extra];
  if (codes.length)
    b.push(H(level + 1, "Application error codes"), {
      t: "table",
      head: ["Code", L(o.lang, "status"), L(o.lang, "description")],
      rows: codes.slice(0, 500).map((c) => [code(c.code), c.status ? code(c.status) : "", c.message]),
    });
  b.push(H(level + 1, L(o.lang, "example")), {
    t: "code",
    lang: "json",
    text: JSON.stringify(
      {
        error: {
          code: codes[0]?.code ?? "invalid_request",
          message: codes[0]?.message ?? "Describe what went wrong and how to fix it.",
          requestId: "req_123",
        },
      },
      null,
      2,
    ),
  });
  return b;
}
export function parseErrorCodes(text: string): { code: string; message: string; status?: string }[] {
  const out: { code: string; message: string; status?: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || l.startsWith("#")) continue;
    const m = /^([\w.:-]{1,64})\s*(?:\((\d{3})\))?\s*[:=-]\s*(.+)$/.exec(l);
    if (m) out.push({ code: m[1], status: m[2], message: m[3].trim() });
  }
  return out.slice(0, 500);
}

// ------------------------------------------------------------------ change documents

export const KEEP = {
  added: "Added",
  changed: "Changed",
  deprecated: "Deprecated",
  removed: "Removed",
  fixed: "Fixed",
  security: "Security",
} as const;
type Kc = keyof typeof KEEP;
export interface ChangeSet {
  items: { type: Kc; breaking: boolean; text: string; endpoint?: string }[];
}
export function changesFrom(
  old: DocModel | null,
  now: DocModel | null,
  list: string,
): { items: { type: Kc; breaking: boolean; text: string; endpoint?: string; method?: string; path?: string }[]; changes: ModelChange[] } {
  const items: { type: Kc; breaking: boolean; text: string; endpoint?: string; method?: string; path?: string }[] = [];
  let changes: ModelChange[] = [];
  if (old && now) {
    changes = diffModels(old, now);
    for (const c of changes)
      items.push({
        type: c.type === "deprecated" ? "deprecated" : c.type === "removed" ? "removed" : c.type === "added" ? "added" : "changed",
        breaking: c.breaking,
        text: c.text,
        endpoint: c.endpoint,
        method: c.method,
        path: c.path,
      });
  }
  for (const c of parseChangeList(list)) items.push({ type: c.type, breaking: c.breaking, text: c.text });
  return { items, changes };
}
export function changelogBlocks(items: ChangeSet["items"], o: { version: string; date: string; title: string; lang: Lang }): Block[] {
  const b: Block[] = [
    H(1, "Changelog"),
    { t: "p", text: [`All notable changes to ${o.title} are documented here. The format follows `, code("Keep a Changelog"), "."] },
  ];
  b.push(H(2, o.version ? `[${o.version}] - ${o.date || "Unreleased"}` : "[Unreleased]"));
  if (!items.length) return [...b, { t: "p", text: "No changes detected." }];
  for (const k of Object.keys(KEEP) as Kc[]) {
    const list = items.filter((i) => i.type === k);
    if (!list.length) continue;
    b.push(H(3, KEEP[k]), { t: "ul", items: list.map((i) => (i.breaking && k !== "removed" ? `BREAKING: ${i.text}` : i.text)) });
  }
  return b;
}
export function releaseNotesBlocks(items: ChangeSet["items"], o: { version: string; date: string; title: string; lang: Lang }): Block[] {
  const b: Block[] = [H(1, `${o.title} ${o.version ? "v" + o.version.replace(/^v/, "") : ""} release notes`.replace(/\s+/g, " "))];
  if (o.date) b.push({ t: "p", text: `Released ${o.date}.` });
  const br = items.filter((i) => i.breaking);
  const added = items.filter((i) => i.type === "added" && !i.breaking);
  b.push(H(2, "Highlights"));
  b.push({
    t: "ul",
    items: [
      `${added.length} new capabilit${added.length === 1 ? "y" : "ies"}`,
      `${items.filter((i) => i.type === "changed" && !i.breaking).length} improvement(s)`,
      `${br.length} breaking change(s)`,
      `${items.filter((i) => i.type === "deprecated").length} deprecation(s)`,
    ],
  });
  if (br.length)
    b.push(
      { t: "note", text: `This release contains ${br.length} breaking change(s). Read the migration section before upgrading.` },
      H(2, "Breaking changes"),
      { t: "ul", items: br.map((i) => i.text) },
    );
  if (added.length) b.push(H(2, "New"), { t: "ul", items: added.map((i) => i.text) });
  const ch = items.filter((i) => i.type === "changed" && !i.breaking);
  if (ch.length) b.push(H(2, "Improvements"), { t: "ul", items: ch.map((i) => i.text) });
  const dep = items.filter((i) => i.type === "deprecated");
  if (dep.length) b.push(H(2, "Deprecations"), { t: "ul", items: dep.map((i) => i.text) });
  const fx = items.filter((i) => i.type === "fixed" || i.type === "security");
  if (fx.length) b.push(H(2, "Fixes and security"), { t: "ul", items: fx.map((i) => i.text) });
  if (!items.length) b.push({ t: "p", text: "No changes detected." });
  return b;
}
export function migrationBlocks(
  old: DocModel | null,
  now: DocModel | null,
  items: ChangeSet["items"],
  o: { from: string; to: string; title: string; baseUrl: string },
): Block[] {
  const b: Block[] = [H(1, `Migrating ${o.title} from ${o.from || "the old version"} to ${o.to || "the new version"}`)];
  const breaking = items.filter((i) => i.breaking);
  b.push({ t: "p", text: `${breaking.length} breaking change(s) and ${items.length - breaking.length} other change(s) were found.` });
  b.push(H(2, "Checklist"), {
    t: "ul",
    items: [
      "Read every breaking change below and search your code for the affected endpoints.",
      "Update the base URL and version header if they changed.",
      "Run your integration tests against a staging environment before switching production.",
      "Keep the old client available for rollback until the new one is verified.",
    ],
  });
  if (breaking.length) {
    b.push(H(2, "Breaking changes"));
    for (const [i, c] of breaking.entries()) {
      b.push(H(3, `${i + 1}. ${c.text}`));
      const ep = c.endpoint && now ? now.endpoints.find((e) => `${e.method} ${e.path}` === c.endpoint) : undefined;
      const oe = c.endpoint && old ? old.endpoints.find((e) => `${e.method} ${e.path}` === c.endpoint) : undefined;
      if (c.type === "removed" && !ep)
        b.push({ t: "p", text: "Action: stop calling this and use the replacement documented for the new version." });
      else b.push({ t: "p", text: "Action: update requests and response handling for this change." });
      if (oe && ep && now) {
        b.push(
          { t: "p", text: "Before:" },
          { t: "code", lang: "bash", text: toCurl(exampleSpec(old!, oe, o.baseUrl), { multiline: true }) },
          { t: "p", text: "After:" },
          { t: "code", lang: "bash", text: toCurl(exampleSpec(now, ep, o.baseUrl), { multiline: true }) },
        );
      }
    }
  } else b.push(H(2, "Breaking changes"), { t: "p", text: "None found." });
  const rest = items.filter((i) => !i.breaking);
  if (rest.length) b.push(H(2, "Other changes"), { t: "ul", items: rest.map((i) => `${KEEP[i.type]}: ${i.text}`) });
  return b;
}

// ------------------------------------------------------------------ guides

export function pickFirst(m: DocModel, method: string, filter = ""): DEndpoint | undefined {
  return selectEndpoints(m, filter).find((e) => e.method === method);
}
export function quickStartBlocks(m: DocModel, o: BuildOpts): Block[] {
  const b: Block[] = [
    H(1, `${m.title} quick start`),
    { t: "p", text: `Make your first call in a few minutes. This guide covers ${m.title} ${m.version}.` },
  ];
  const eps = selectEndpoints(m, o.filter);
  const get = eps.find((e) => e.method === "GET" && !e.path.includes("{")) ?? eps.find((e) => e.method === "GET") ?? eps[0];
  const post = eps.find((e) => e.method === "POST");
  b.push(H(2, "1. Get credentials"));
  const a = get ? authOf(m, get) : m.auth[0];
  b.push({
    t: "p",
    text: a
      ? `The API uses ${a.name} (${a.type}${a.scheme ? " " + a.scheme : ""}). Create a credential in the provider dashboard and store it in an environment variable, never in source code.`
      : "No authentication is declared. Check with the provider whether keys are required.",
  });
  b.push({ t: "code", lang: "bash", text: 'export API_TOKEN="<TOKEN>"' });
  b.push(H(2, "2. Set the base URL"), { t: "code", lang: "bash", text: `export API_BASE="${baseUrlOf(m, o.baseUrl)}"` });
  if (get)
    b.push(
      H(2, `3. Call ${get.method} ${get.path}`),
      ...(get.summary ? [{ t: "p", text: get.summary } as Block] : []),
      ...exampleBlocks(m, get, o.exampleLangs.length ? o.exampleLangs : ["curl"], o.baseUrl, o.lang),
    );
  if (post) b.push(H(2, `4. Send data with ${post.method} ${post.path}`), ...exampleBlocks(m, post, ["curl"], o.baseUrl, o.lang));
  b.push(H(2, "Next steps"), {
    t: "ul",
    items: [
      "Handle errors: check the HTTP status code first, then the error body.",
      "Add retries with backoff for 429 and 5xx responses.",
      "Read the endpoint reference for every parameter.",
    ],
  });
  return b;
}
export function integrationBlocks(m: DocModel, o: BuildOpts): Block[] {
  const b: Block[] = [...overviewBlocks(m, o).map((x) => (x.t === "h" ? { ...x, text: `${x.text} integration guide` } : x))];
  b.push(H(2, "Before you start"), {
    t: "ul",
    items: [
      "A credential for the API (see Authentication).",
      "An HTTP client that supports TLS 1.2 or newer.",
      "A place to keep secrets outside source control.",
    ],
  });
  b.push(...authBlocks(m, o, 2));
  const tags = m.tags.length ? m.tags.map((t) => t.name) : ["API"];
  b.push(H(2, "Resources"), {
    t: "ul",
    items: tags
      .slice(0, 30)
      .map(
        (t) => `${t}: ${selectEndpoints(m, o.filter).filter((e) => (e.tags[0] ?? "API") === t || tags.length === 1).length} endpoint(s)`,
      ),
  });
  b.push(H(2, "Integration steps"), {
    t: "ul",
    items: [
      "Authenticate and call one read-only endpoint to prove connectivity.",
      "Model the response objects in your code; ignore unknown fields so additions do not break you.",
      "Implement writes with idempotent retries where the API supports an idempotency key.",
      "Map error statuses to your own error types.",
      "Log request ids, never tokens or bodies with personal data.",
    ],
  });
  const pag = m.endpoints.flatMap((e) => e.params).find((p) => /^(page|limit|offset|cursor|per_page|page_size|size)$/i.test(p.name));
  if (pag)
    b.push(H(2, "Pagination"), {
      t: "p",
      text: [`List endpoints accept `, code(pag.name), ". Iterate until a page returns fewer items than requested or no next cursor."],
    });
  b.push(...errorBlocks(m, o, [], 2));
  const first = selectEndpoints(m, o.filter)[0];
  if (first) b.push(H(2, "Example"), ...exampleBlocks(m, first, o.exampleLangs.length ? o.exampleLangs : ["curl"], o.baseUrl, o.lang));
  return b;
}
