/* Authoring helpers for the Nginx docs: compact bilingual tuples are turned into the typed ToolDoc, and the directive rows
 * (context, default, since-version, module) are read from the engine's directive database so docs and engine never disagree. */
import { CTX_LABEL, lookupDirective, type DirectiveDef } from "../../../client/nginx/directives";
import type { DocCodeLanguage, DocCommand, DocCompatibility, DocError, DocExample, DocField, DocLink, DocText, ToolDoc } from "../../types";
import { DIRECTIVE_TEXT } from "./directives-docs";
import { OPTION_TEXT } from "./options-docs";

/** English / Khmer pair. */
export type T = readonly [en: string, kh: string];
/** A Khmer text must contain Khmer script: verbatim log messages and English-only labels get a Khmer lead-in. */
const KHMER_SCRIPT = /[\u1780-\u17FF]/;
export const lead = ([en, kh]: T, khLead: string): DocText => ({ en, kh: KHMER_SCRIPT.test(kh) ? kh : `${khLead}${kh}` });
export const tx = ([en, kh]: T): DocText => ({ en, kh });

/** Directive reference inside a doc: a name, or `["name", "stream"]` / `["name", "upstream"]` for the variant of a directive that exists more than once. */
export type DirRef = string | readonly [string, "stream" | "upstream"];

/** Optional tool option names that are described once in options-docs.ts. */
export type CommonOpt = keyof typeof OPTION_TEXT;

export interface ExampleSpec {
  title: T;
  description?: T;
  code: string;
  output?: string;
  lang?: DocCodeLanguage;
  /** Check this example with a real `nginx -t` (scripts/verify-nginx-doc-examples.mjs). Default: true for nginx code. */
  verify?: boolean;
}

export const ex = (title: T, code: string, rest: Omit<ExampleSpec, "title" | "code"> = {}): ExampleSpec => ({ title, code, ...rest });

export interface DocSpec {
  slug: string;
  overview: T;
  purpose: T;
  whenToUse: T;
  steps: T[];
  /** Tool options, described by this doc: [name, description, default?, allowed?]. */
  options?: readonly (readonly [string, T] | readonly [string, T, string] | readonly [string, T, string, string[]])[];
  /** Options shared by many tools (version, edition, TLS...), described once. */
  common?: CommonOpt[];
  /** Directives the tool generates or checks (rows come from the directive database). */
  directives?: DirRef[];
  basic: ExampleSpec[];
  advanced: ExampleSpec[];
  useCases: T[];
  practices: T[];
  errors: (readonly [problem: T, cause: T, fix: T])[];
  security: T[];
  /** Extra compatibility rows besides the ones derived from `directives`. */
  compat?: (readonly [name: string, support: T])[];
  /** Extra verify commands; `nginx -t` and a reload command are added for config generators. */
  verify?: (readonly [label: T, command: string])[];
  /** Adds the standard `nginx -t` and reload commands. */
  checkConfig?: boolean;
  links?: (readonly [label: T, url: string])[];
  related: string[];
  faq?: (readonly [q: T, a: T])[];
  limitations?: T[];
}

// ---------------------------------------------------------------------------------------------------------------- directives

interface ModuleInfo {
  page: string;
  /** Path below https://nginx.org/en/docs/ ("http", "stream" or "" for the core module). */
  dir: "http" | "stream" | "";
  /** Configure flag when the module is not built by default. */
  flag?: string;
  /** Third-party or separately installed module. */
  external?: string;
}

const MODULES: Record<string, ModuleInfo> = {
  core: { page: "ngx_http_core_module", dir: "http" },
  proxy: { page: "ngx_http_proxy_module", dir: "http" },
  ssl: { page: "ngx_http_ssl_module", dir: "http", flag: "--with-http_ssl_module" },
  headers: { page: "ngx_http_headers_module", dir: "http" },
  rewrite: { page: "ngx_http_rewrite_module", dir: "http" },
  limit_req: { page: "ngx_http_limit_req_module", dir: "http" },
  limit_conn: { page: "ngx_http_limit_conn_module", dir: "http" },
  access: { page: "ngx_http_access_module", dir: "http" },
  auth_basic: { page: "ngx_http_auth_basic_module", dir: "http" },
  auth_request: { page: "ngx_http_auth_request_module", dir: "http", flag: "--with-http_auth_request_module" },
  realip: { page: "ngx_http_realip_module", dir: "http", flag: "--with-http_realip_module" },
  referer: { page: "ngx_http_referer_module", dir: "http" },
  upstream: { page: "ngx_http_upstream_module", dir: "http" },
  v2: { page: "ngx_http_v2_module", dir: "http", flag: "--with-http_v2_module" },
  v3: { page: "ngx_http_v3_module", dir: "http", flag: "--with-http_v3_module" },
  gzip: { page: "ngx_http_gzip_module", dir: "http" },
  index: { page: "ngx_http_index_module", dir: "http" },
  autoindex: { page: "ngx_http_autoindex_module", dir: "http" },
  log: { page: "ngx_http_log_module", dir: "http" },
  map: { page: "ngx_http_map_module", dir: "http" },
  geo: { page: "ngx_http_geo_module", dir: "http" },
  fastcgi: { page: "ngx_http_fastcgi_module", dir: "http" },
  grpc: { page: "ngx_http_grpc_module", dir: "http" },
  charset: { page: "ngx_http_charset_module", dir: "http" },
  stub_status: { page: "ngx_http_stub_status_module", dir: "http", flag: "--with-http_stub_status_module" },
  sub: { page: "ngx_http_sub_module", dir: "http", flag: "--with-http_sub_module" },
  secure_link: { page: "ngx_http_secure_link_module", dir: "http", flag: "--with-http_secure_link_module" },
  mirror: { page: "ngx_http_mirror_module", dir: "http" },
  stream: { page: "ngx_stream_core_module", dir: "stream", flag: "--with-stream" },
  stream_proxy: { page: "ngx_stream_proxy_module", dir: "stream", flag: "--with-stream" },
  stream_ssl: { page: "ngx_stream_ssl_module", dir: "stream", flag: "--with-stream_ssl_module" },
  stream_ssl_preread: { page: "ngx_stream_ssl_preread_module", dir: "stream", flag: "--with-stream_ssl_preread_module" },
  headers_more: { page: "headers-more-nginx-module", dir: "", external: "headers-more" },
  brotli: { page: "ngx_brotli", dir: "", external: "ngx_brotli" },
};

type Variant = "http" | "stream" | "upstream";

function pickRow(name: string, which: Variant): DirectiveDef {
  const rows = lookupDirective(name);
  const isStream = (d: DirectiveDef) => d.contexts.some((c) => c === "st" || c === "ss" || c === "su");
  const row =
    which === "upstream"
      ? rows.find((d) => d.module === "upstream")
      : (rows.find((d) => (which === "stream" ? isStream(d) : !isStream(d))) ?? rows[0]);
  if (!row) throw new Error(`nginx docs: directive "${name}" is not in the directive database`);
  return row;
}

const refName = (r: DirRef) => (typeof r === "string" ? r : r[0]);
const refWhich = (r: DirRef): Variant => (typeof r === "string" ? "http" : r[1]);

/** The module page and anchor of a directive on nginx.org, or "" when the module has no nginx.org page. */
export function directiveUrl(row: DirectiveDef): string {
  const mod = MODULES[row.module];
  if (!mod || mod.external) return "";
  const core = row.contexts.length > 0 && row.contexts.every((c) => c === "m" || c === "ev") && row.module === "core";
  if (core) return `https://nginx.org/en/docs/ngx_core_module.html#${row.name}`;
  return `https://nginx.org/en/docs/${mod.dir}/${mod.page}.html#${row.name}`;
}

const ctxText = (row: DirectiveDef) => row.contexts.map((c) => CTX_LABEL[c]).join(", ");

/** One field entry for a directive: what it does, then context, default, version and module from the database. */
export function directiveField(ref: DirRef): DocField {
  const name = refName(ref);
  const row = pickRow(name, refWhich(ref));
  const key = refWhich(ref) === "http" ? name : `${refWhich(ref)}:${name}`;
  const text = DIRECTIVE_TEXT[key] ?? DIRECTIVE_TEXT[name];
  if (!text) throw new Error(`nginx docs: no explanation for directive "${key}"`);
  const mod = MODULES[row.module];
  const modName = mod?.page ?? row.module;
  const def = row.default || "";
  const plus = row.plus ? { en: " NGINX Plus only.", kh: " មានតែក្នុង NGINX Plus ប៉ុណ្ណោះ។" } : { en: "", kh: "" };
  const gone = row.removed
    ? { en: ` Removed in ${row.removed}.`, kh: ` ត្រូវបានដកចេញនៅកំណែ ${row.removed}។` }
    : row.deprecated
      ? { en: ` Deprecated since ${row.deprecated}.`, kh: ` លែងណែនាំចាប់ពីកំណែ ${row.deprecated}។` }
      : { en: "", kh: "" };
  const field: DocField = {
    name,
    description: {
      en: `${text[0]} Context: ${ctxText(row)}. Default: ${def || "none"}. Since nginx ${row.since}, module ${modName}.${plus.en}${gone.en}`,
      kh: `${text[1]} បរិបទ: ${ctxText(row)}។ តម្លៃលំនាំដើម: ${def || "គ្មាន"}។ ចាប់ពី nginx ${row.since} ក្នុង module ${modName}។${plus.kh}${gone.kh}`,
    },
  };
  if (def) field.default = def;
  if (text[2]) field.allowed = text[2];
  return field;
}

function compatRows(refs: DirRef[]): DocCompatibility[] {
  const byModule = new Map<string, { names: string[]; since: string }>();
  for (const ref of refs) {
    const row = pickRow(refName(ref), refWhich(ref));
    const cur = byModule.get(row.module) ?? { names: [], since: "1.0" };
    if (!cur.names.includes(row.name)) cur.names.push(row.name);
    if (cmp(row.since, cur.since) > 0) cur.since = row.since;
    byModule.set(row.module, cur);
  }
  const out: DocCompatibility[] = [];
  for (const [id, { names, since }] of byModule) {
    const mod = MODULES[id];
    const list = names.join(", ");
    const page = mod?.page ?? id;
    let en: string;
    let kh: string;
    if (mod?.external) {
      en = `${list}: not part of nginx. Needs the third-party module ${mod.external} (static build or load_module). Check with nginx -V and the module list of your distribution.`;
      kh = `${list}: មិនមែនជាផ្នែករបស់ nginx ទេ។ ត្រូវការ module ខាងក្រៅ ${mod.external} (build ឬ load_module)។ ពិនិត្យដោយ nginx -V និងបញ្ជី module របស់ distribution។`;
    } else if (mod?.flag) {
      en = `${list}: nginx ${since} or newer. Needs ${mod.flag} at build time; the official nginx.org packages and Docker images include it. Check: nginx -V 2>&1 | grep -o ${mod.flag.slice(2)}.`;
      kh = `${list}: nginx ${since} ឬថ្មីជាងនេះ។ ត្រូវការ ${mod.flag} ពេល build; កញ្ចប់ផ្លូវការ nginx.org និង Docker image មានរួចហើយ។ ពិនិត្យ: nginx -V 2>&1 | grep -o ${mod.flag.slice(2)}។`;
    } else {
      en = `${list}: nginx ${since} or newer. Built in by default, no extra module needed (Open Source and NGINX Plus).`;
      kh = `${list}: nginx ${since} ឬថ្មីជាងនេះ។ មានស្រាប់តាមលំនាំដើម មិនចាំបាច់បន្ថែម module ទេ (Open Source និង NGINX Plus)។`;
    }
    out.push({ name: page, support: { en, kh } });
  }
  return out;
}

const cmp = (a: string, b: string): number => {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
};

function directiveLinks(refs: DirRef[]): DocLink[] {
  const seen = new Set<string>();
  const out: DocLink[] = [];
  for (const ref of refs) {
    const row = pickRow(refName(ref), refWhich(ref));
    const url = directiveUrl(row);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ label: { en: `nginx.org: ${row.name}`, kh: `nginx.org៖ ${row.name}` }, url });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------- build

const CHECK: DocCommand[] = [
  {
    label: { en: "Test the whole configuration (syntax, includes, files)", kh: "សាកល្បងការកំណត់ទាំងមូល (syntax, include, ឯកសារ)" },
    command: "sudo nginx -t",
    language: "bash",
  },
  {
    label: { en: "Apply without dropping connections", kh: "អនុវត្តដោយមិនកាត់ការតភ្ជាប់" },
    command: "sudo nginx -t && sudo systemctl reload nginx   # or: sudo nginx -s reload",
    language: "bash",
  },
  {
    label: { en: "Show the configuration nginx really loaded (includes expanded)", kh: "បង្ហាញការកំណត់ដែល nginx ផ្ទុកពិតប្រាកដ (រួមទាំង include)" },
    command: "sudo nginx -T | less",
    language: "bash",
  },
];

/** Builds the typed ToolDoc from a compact spec. */
export function buildDoc(s: DocSpec): ToolDoc {
  const refs = s.directives ?? [];
  const fields: DocField[] = [];
  for (const k of s.common ?? []) {
    const o: { text: T; default?: string; allowed?: string[] } = OPTION_TEXT[k];
    fields.push({
      name: k,
      description: tx(o.text),
      ...(o.default ? { default: o.default } : {}),
      ...(o.allowed ? { allowed: o.allowed } : {}),
    });
  }
  for (const [name, text, def, allowed] of s.options ?? []) {
    fields.push({ name, description: tx(text), ...(def ? { default: def } : {}), ...(allowed ? { allowed } : {}) });
  }
  for (const r of refs) fields.push(directiveField(r));
  const example = (e: ExampleSpec): DocExample => {
    const language = e.lang ?? "nginx";
    const out: DocExample = { title: tx(e.title), code: e.code, language };
    if (e.description) out.description = tx(e.description);
    if (e.output) out.output = e.output;
    if (language === "nginx" && e.verify !== false) out.verify = true;
    return out;
  };
  const compatibility = [...compatRows(refs), ...(s.compat ?? []).map(([name, support]) => ({ name, support: tx(support) }))];
  if (compatibility.length === 0)
    compatibility.push({
      name: "nginx",
      support: { en: "Runs in your browser; works for every nginx version.", kh: "ដំណើរការក្នុងកម្មវិធីរុករក; ដំណើរការសម្រាប់គ្រប់កំណែ nginx។" },
    });
  const verify: DocCommand[] = [
    ...(s.verify ?? []).map(([label, command]) => ({ label: lead(label, "ពិនិត្យ៖ "), command, language: "bash" as const })),
    ...(s.checkConfig ? CHECK : []),
  ];
  return {
    slug: s.slug,
    overview: tx(s.overview),
    purpose: tx(s.purpose),
    whenToUse: tx(s.whenToUse),
    steps: s.steps.map(tx),
    fields,
    examples: { basic: s.basic.map(example), advanced: s.advanced.map(example) },
    useCases: s.useCases.map(tx),
    bestPractices: s.practices.map(tx),
    errors: s.errors.map(([problem, cause, fix]): DocError => ({ problem: lead(problem, "សារកំហុស៖ "), cause: tx(cause), fix: tx(fix) })),
    security: s.security.map(tx),
    compatibility,
    verify,
    links: [
      ...(s.links ?? []).map(([label, url]) => ({ label: tx(label), url })),
      ...directiveLinks(refs),
      { label: { en: "nginx documentation index", kh: "លិបិក្រមឯកសារ nginx" }, url: "https://nginx.org/en/docs/" },
    ],
    related: s.related,
    ...(s.faq ? { faq: s.faq.map(([question, answer]) => ({ question: tx(question), answer: tx(answer) })) } : {}),
    ...(s.limitations ? { limitations: s.limitations.map(tx) } : {}),
  };
}
