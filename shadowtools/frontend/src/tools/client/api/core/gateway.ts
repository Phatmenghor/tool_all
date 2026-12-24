/* Shared helpers, validators and safe renderers for API Gateway & Integration configuration generators.
 * YAML configs are built as plain objects and serialized via `yaml.stringify` so user values can never inject keys.
 * Nginx configs use the shared Nginx AST builder (`src/tools/client/nginx/builders.ts`) so directives stay syntax-valid. */
import { stringify } from "yaml";
import { Opts } from "../../shared/opts";
import { Block, Gen, listenBlock } from "../../nginx/builders";
import { DEFAULT_TARGET, type Target } from "../../nginx/target";
import { fail, out, splitList, type ApiOption, type Pair, type TextOut } from "./spec";

export const GATEWAY_PLATFORMS = ["kong", "apisix", "traefik", "envoy", "nginx", "spring-cloud-gateway"] as const;
export type GatewayPlatform = (typeof GATEWAY_PLATFORMS)[number];

export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;

const ID_RE = /^[A-Za-z][A-Za-z0-9_-]{0,62}$/;
const HOST_RE = /^(?:\*\.)?[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/;
const PATH_RE = /^\/[A-Za-z0-9._~/%:@+=,*-]{0,200}$/;
const HEADER_NAME_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]{1,80}$/;
const ORIGIN_RE = /^https?:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?$/;
const UPSTREAM_HOSTPORT_RE = /^[A-Za-z0-9.-]+(?::\d{1,5})?$/;

export const yml = (v: unknown): string => stringify(v, { lineWidth: 0 });

export const S = (name: string, values: readonly string[], def: string, en: string, kh: string): ApiOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  desc: [en, kh],
});
export const T = (name: string, def: string, en: string, kh: string): ApiOption => ({ name, type: "text", default: def, desc: [en, kh] });
export const N = (name: string, def: number, min: number, max: number, en: string, kh: string): ApiOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
  desc: [en, kh],
});
export const B = (name: string, def: boolean, en: string, kh: string): ApiOption => ({
  name,
  type: "boolean",
  default: def,
  desc: [en, kh],
});
export const A = (name: string, def: string, en: string, kh: string): ApiOption => ({
  name,
  type: "textarea",
  default: def,
  desc: [en, kh],
});

export function gwIdent(o: Opts, name: string, def: string): string {
  const v = (o.str(name, def, false, null, 128) ?? def).trim();
  if (!ID_RE.test(v))
    fail(
      "INVALID_OPTION",
      [
        "{n} must start with a letter and contain only letters, digits, - and _ (max 63).",
        "{n} ត្រូវចាប់ផ្ដើមដោយអក្សរ ហើយមានតែអក្សរ លេខ - និង _ (អតិបរមា 63)។",
      ],
      { n: name },
    );
  return v;
}

export function gwHost(o: Opts, name = "host", def = "api.example.com"): string {
  const v = (o.str(name, def, false, null, 255) ?? def).trim();
  if (!HOST_RE.test(v)) fail("INVALID_HOST", ["Invalid hostname `{v}`.", "ឈ្មោះម៉ាស៊ីន `{v}` មិនត្រឹមត្រូវ។"], { v: v.slice(0, 60) });
  return v;
}

export function gwPath(o: Opts, name = "path", def = "/v1"): string {
  const v = (o.str(name, def, false, null, 256) ?? def).trim();
  if (!PATH_RE.test(v) || v.includes(".."))
    fail(
      "INVALID_PATH",
      [
        "{n} must start with / and use URL-safe path characters without `..`.",
        "{n} ត្រូវចាប់ផ្ដើមដោយ / ហើយប្រើតែតួអក្សរផ្លូវសុវត្ថិភាព URL ដោយគ្មាន `..`។",
      ],
      { n: name },
    );
  return v;
}

export function gwUrl(o: Opts, name = "upstream", def = "http://orders:8080"): URL {
  const raw = (o.str(name, def, false, null, 512) ?? def).trim();
  if (/[\r\n\u0000\s]/.test(raw))
    fail("INVALID_URL", ["{n} must not contain whitespace or control characters.", "{n} មិនត្រូវមានចន្លោះ ឬតួអក្សរបញ្ជាទេ។"], { n: name });
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return fail("INVALID_URL", ["{n} must be a valid http:// or https:// URL.", "{n} ត្រូវតែជា URL http:// ឬ https:// ត្រឹមត្រូវ។"], { n: name });
  }
  if (u.protocol !== "http:" && u.protocol !== "https:")
    fail("INVALID_URL", ["{n} must use http:// or https://.", "{n} ត្រូវប្រើ http:// ឬ https://។"], { n: name });
  if (u.username || u.password)
    fail(
      "INVALID_URL",
      ["Do not embed credentials in {n}; configure authentication separately.", "កុំដាក់ព័ត៌មានសម្ងាត់ក្នុង {n} សូមកំណត់ការផ្ទៀងផ្ទាត់ដាច់ដោយឡែក។"],
      { n: name },
    );
  return u;
}

export function gwMethods(o: Opts, name = "methods", def = "GET,POST,PUT,PATCH,DELETE"): string[] {
  const items = splitList(o.str(name, def) ?? def).map((m) => m.toUpperCase());
  if (!items.length) fail("INVALID_METHODS", ["List at least one HTTP method.", "សូមរាយវិធីសាស្ត្រ HTTP យ៉ាងតិចមួយ។"]);
  for (const m of items)
    if (!(HTTP_METHODS as readonly string[]).includes(m))
      fail("INVALID_METHODS", ["Unsupported HTTP method `{m}`.", "វិធីសាស្ត្រ HTTP `{m}` មិនត្រូវបានគាំទ្រ។"], { m: m.slice(0, 20) });
  return [...new Set(items)];
}

export function gwOrigins(raw: string, allowEmpty = false): string[] {
  const list = splitList(raw);
  if (!list.length && !allowEmpty)
    fail("INVALID_ORIGIN", [
      "Specify at least one allowed origin (https://app.example.com).",
      "សូមបញ្ជាក់ origin ដែលអនុញ្ញាតយ៉ាងតិចមួយ (https://app.example.com)។",
    ]);
  for (const origin of list) {
    if (origin === "*")
      fail("WILDCARD_ORIGIN", [
        "Wildcard `*` is refused; list explicit origins instead.",
        "មិនអនុញ្ញាត wildcard `*` ទេ សូមរាយ origin ជាក់លាក់ជំនួស។",
      ]);
    if (!ORIGIN_RE.test(origin)) fail("INVALID_ORIGIN", ["Invalid origin `{o}`.", "origin `{o}` មិនត្រឹមត្រូវ។"], { o: origin.slice(0, 60) });
  }
  return [...new Set(list)];
}

export interface HeaderKV {
  name: string;
  value: string;
}

export function parseHeaderSpecs(raw: string): HeaderKV[] {
  const outList: HeaderKV[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const idx = trimmed.indexOf(":");
    if (idx <= 0)
      fail("INVALID_HEADER", ["Header line must be `Name: value` (got `{l}`).", "បន្ទាត់ក្បាលត្រូវជា `Name: value` (ទទួលបាន `{l}`)។"], {
        l: trimmed.slice(0, 60),
      });
    const name = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    if (!HEADER_NAME_RE.test(name))
      fail("INVALID_HEADER", ["Invalid HTTP header name `{n}`.", "ឈ្មោះក្បាល HTTP `{n}` មិនត្រឹមត្រូវ។"], { n: name.slice(0, 60) });
    if (/[\r\n\u0000]/.test(value))
      fail("INVALID_HEADER", ["Header value for `{n}` contains a control character.", "តម្លៃក្បាលសម្រាប់ `{n}` មានតួអក្សរបញ្ជា។"], { n: name });
    outList.push({ name, value });
  }
  return outList;
}

export function parseHeaderNames(raw: string): string[] {
  const names = splitList(raw);
  for (const n of names)
    if (!HEADER_NAME_RE.test(n))
      fail("INVALID_HEADER", ["Invalid HTTP header name `{n}`.", "ឈ្មោះក្បាល HTTP `{n}` មិនត្រឹមត្រូវ។"], { n: n.slice(0, 60) });
  return [...new Set(names)];
}

export interface UpstreamTarget {
  host: string;
  port: number;
  weight: number;
}

/** Parses upstream lines of `host:port` or `host:port weight=3` (default port 8080, weight 1). */
export function parseTargets(raw: string): UpstreamTarget[] {
  const list: UpstreamTarget[] = [];
  for (const line of raw.split(/[\r\n,]+/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const [addr, ...rest] = trimmed.split(/\s+/);
    if (!UPSTREAM_HOSTPORT_RE.test(addr))
      fail(
        "INVALID_TARGET",
        ["Invalid upstream address `{a}` (expected host:port).", "អាសយដ្ឋាន upstream `{a}` មិនត្រឹមត្រូវ (ត្រូវជា host:port)។"],
        { a: addr.slice(0, 60) },
      );
    const [host, portStr] = addr.split(":");
    const port = portStr ? Number(portStr) : 8080;
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      fail("INVALID_TARGET", ["Invalid port in `{a}`.", "port មិនត្រឹមត្រូវក្នុង `{a}`។"], { a: addr });
    let weight = 1;
    for (const part of rest) {
      const m = /^weight=(\d+)$/.exec(part);
      if (m) weight = Math.max(1, Math.min(1000, Number(m[1])));
    }
    list.push({ host, port, weight });
  }
  if (!list.length)
    fail("INVALID_TARGET", ["Provide at least one upstream target (`host:port`).", "សូមផ្ដល់គោលដៅ upstream យ៉ាងតិចមួយ (`host:port`)។"]);
  return list;
}

export function parseStatusCodes(raw: string, def = "502,503,504"): number[] {
  const items = splitList(raw || def).map(Number);
  if (!items.length || items.some((n) => !Number.isInteger(n) || n < 100 || n > 599))
    fail("INVALID_STATUS", ["Status codes must be integers between 100 and 599.", "កូដស្ថានភាពត្រូវជាចំនួនគត់ចន្លោះ 100 ដល់ 599។"]);
  return [...new Set(items)];
}

/** Quotes a string safely for Nginx directives (double-quoted with backslash and quote escapes; rejects CR/LF/NUL). */
export function ngxQuote(v: string): string {
  if (/[\r\n\u0000]/.test(v))
    fail("INVALID_VALUE", [
      "Nginx directive values must not contain newlines or NUL bytes.",
      "តម្លៃ directive របស់ Nginx មិនត្រូវមានបន្ទាត់ថ្មី ឬ NUL byte ទេ។",
    ]);
  return `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** Renders an Nginx http-context block using the shared Nginx AST builder so syntax stays valid and formatted. */
export function renderNginxHttp(build: (http: Block, gen: Gen) => void, target: Target = DEFAULT_TARGET): string {
  const gen = new Gen(target);
  const http = gen.block("h");
  build(http, gen);
  return gen.render(http.nodes);
}

/** Renders a single Nginx server block with standard listen + TLS lines. */
export function addNginxServer(http: Block, host: string, tls: boolean, fill: (srv: Block) => void): void {
  http.sub("server", [], "s", (srv) => {
    listenBlock(srv, { port: tls ? 443 : 80, ssl: tls, http2: tls });
    srv.d("server_name", host);
    srv.d("server_tokens", "off");
    if (tls) {
      srv.d("ssl_certificate", "/etc/nginx/certs/api.crt");
      srv.d("ssl_certificate_key", "/etc/nginx/certs/api.key");
      srv.d("ssl_protocols", "TLSv1.2", "TLSv1.3");
    }
    fill(srv);
  });
}

export const urlHostPort = (u: URL): { host: string; port: number; scheme: "http" | "https" } => ({
  host: u.hostname,
  port: u.port ? Number(u.port) : u.protocol === "https:" ? 443 : 80,
  scheme: u.protocol === "https:" ? "https" : "http",
});

export function gatewayOut(platform: GatewayPlatform, body: string, baseName: string, meta: Record<string, unknown> = {}): TextOut {
  const isNginx = platform === "nginx";
  const ext = isNginx ? "conf" : "yaml";
  const mime = isNginx ? "text/plain" : "application/yaml";
  const text =
    platform === "apisix" && !body.trimEnd().endsWith("#END") ? `${body.trimEnd()}\n#END\n` : body.endsWith("\n") ? body : `${body}\n`;
  return out(text, `${baseName}-${platform}.${ext}`, mime, { platform, ...meta });
}

export const GW_LIMIT: Pair = [
  "Generates a clean, injection-safe configuration scaffold for the selected gateway version; verify plugin names, listener ports and certificate paths against your deployed gateway version before rollout.",
  "បង្កើតគ្រោងការកំណត់ស្អាត និងសុវត្ថិភាពប្រឆាំងការចាក់បញ្ចូលសម្រាប់កំណែ gateway ដែលបានជ្រើស សូមផ្ទៀងផ្ទាត់ឈ្មោះ plugin, port និងផ្លូវវិញ្ញាបនបត្រតាមកំណែ gateway របស់អ្នកមុនដាក់ពង្រាយ។",
];

export const GW_PLATFORM_OPT = S("gateway", GATEWAY_PLATFORMS, "kong", "Target API gateway platform.", "វេទិកា API gateway គោលដៅ។");
