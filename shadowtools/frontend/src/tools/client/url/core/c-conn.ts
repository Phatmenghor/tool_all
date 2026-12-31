/* Shared pieces of the connection URL builders: credential encoding, password masking, host checks, query strings and the common option set. */
import { invalid, opt, selD } from "./c-kit";
import type { Opts } from "../../shared/opts";
import type { Pair, UrlOption } from "./spec";

/** Percent-encodes everything except RFC 3986 unreserved characters (what a credential needs). */
export const credEnc = (s: string): string =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

const HOST = /^(?:[A-Za-z0-9_](?:[A-Za-z0-9_-]{0,61}[A-Za-z0-9_])?)(?:\.[A-Za-z0-9_](?:[A-Za-z0-9_-]{0,61}[A-Za-z0-9_])?)*$/;
export function checkHost(h: string, what = "host"): string {
  const host = h.trim();
  if (host.startsWith("[") && host.endsWith("]") && /^\[[0-9A-Fa-f:.]+\]$/.test(host)) return host;
  if (/^[0-9A-Fa-f:]+:[0-9A-Fa-f:]+$/.test(host) && host.includes(":")) return `[${host}]`;
  if (!host || host.length > 253 || !HOST.test(host)) invalid(`${what} "${host.slice(0, 40)}"`);
  return host;
}
export function checkPort(p: number | null, what = "port"): number | null {
  if (p === null) return null;
  if (!Number.isInteger(p) || p < 1 || p > 65535) invalid(what);
  return p;
}

/** `a=b` lines to an ordered list. */
export function paramList(text: string): [string, string][] {
  const out: [string, string][] = [];
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const l = raw.trim();
    if (!l) continue;
    const i = l.indexOf("=");
    out.push(i < 0 ? [l, ""] : [l.slice(0, i).trim(), l.slice(i + 1).trim()]);
    if (out.length > 100) invalid("at most 100 parameters");
  }
  return out;
}
export const queryOf = (params: [string, string][]): string => params.map(([k, v]) => `${credEnc(k)}=${credEnc(v)}`).join("&");

export const PASSWORD_WARNING =
  "A password inside a URL can leak into logs, shell history, process lists and referrers. Prefer a secrets manager, an environment variable or the driver's own credential setting.";

export interface Conn {
  /** The URL that is shown: the password is replaced by *** unless the user chose to reveal it. */
  url: string;
  full: string;
  notes: string[];
}

/** Common result of a builder: masked by default. */
export function result(
  o: Opts,
  full: string,
  masked: string,
  extra: Record<string, unknown> = {},
  hasPassword = false,
  notes: string[] = [],
): Record<string, unknown> {
  const reveal = o.bool("reveal", false);
  return {
    url: reveal ? full : masked,
    passwordShown: reveal && hasPassword,
    ...extra,
    warnings: [...(hasPassword ? [PASSWORD_WARNING] : []), ...notes],
  };
}

const D = {
  host: [
    "Host name or IP address (IPv6 without brackets is bracketed for you).",
    "ឈ្មោះ host ឬអាសយដ្ឋាន IP (IPv6 គ្មានដង្កៀបត្រូវដាក់ដង្កៀបឲ្យអ្នក)។",
  ],
  port: ["Port number; empty uses the driver default.", "លេខ port ទទេប្រើលំនាំដើមរបស់ driver។"],
  database: ["Database, schema or service name.", "ឈ្មោះមូលដ្ឋានទិន្នន័យ schema ឬ service។"],
  username: ["User name (percent-encoded for you).", "ឈ្មោះអ្នកប្រើ (percent-encode ឲ្យអ្នក)។"],
  password: [
    "Password (percent-encoded for you; masked as *** in the result unless you reveal it).",
    "ពាក្យសម្ងាត់ (percent-encode ឲ្យអ្នក ហើយបិទបាំងជា *** ក្នុងលទ្ធផល លុះត្រាតែអ្នកបង្ហាញ)។",
  ],
  params: [
    "Extra parameters, one name=value per line (values are percent-encoded).",
    "ប៉ារ៉ាម៉ែត្របន្ថែម មួយ name=value ក្នុងមួយបន្ទាត់ (តម្លៃត្រូវ percent-encode)។",
  ],
  reveal: ["Show the real password in the result instead of ***.", "បង្ហាញពាក្យសម្ងាត់ពិតក្នុងលទ្ធផល ជំនួស ***។"],
} satisfies Record<string, Pair>;

export const hostOpt = (def = "db.example.com", desc: Pair = D.host): UrlOption =>
  opt("host", "text", desc, { default: def, required: true });
export const portOpt = (def: number | "" = ""): UrlOption =>
  opt("port", "number", D.port, { default: def === "" ? undefined : def, min: 1, max: 65535 });
export const dbOpt = (def = "appdb", required = false): UrlOption => opt("database", "text", D.database, { default: def, required });
export const userOpt = (def = "app_user"): UrlOption => opt("username", "text", D.username, { default: def });
export const passOpt: UrlOption = opt("password", "password", D.password, { default: "" });
export const paramsOpt = (def = ""): UrlOption => opt("params", "textarea", D.params, { default: def });
export const revealOpt: UrlOption = opt("reveal", "boolean", D.reveal, { default: false });
export const fmtOpt = (values: readonly string[], def: string): UrlOption => selD("format", values, def, ["Output format.", "ទម្រង់លទ្ធផល។"]);

export const COMMON_CONN = (db = true): UrlOption[] => [
  hostOpt(),
  portOpt(),
  ...(db ? [dbOpt()] : []),
  userOpt(),
  passOpt,
  paramsOpt(),
  revealOpt,
];

/** Host:port list for multi-host drivers; each entry may carry its own port. */
export function hostList(host: string, port: number | null, max = 20): string[] {
  const parts = host
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.length || parts.length > max) invalid("host list");
  return parts.map((h) => {
    const m = /^(\[[^\]]+\]|[^:]+)(?::(\d{1,5}))?$/.exec(h);
    if (!m) return invalid(`host "${h.slice(0, 40)}"`);
    const p = m[2] ? checkPort(Number(m[2])) : port;
    return `${checkHost(m[1])}${p ? `:${p}` : ""}`;
  });
}

/** user[:password]@ in two forms: real and masked. */
export function userinfo(user: string, pass: string): { full: string; masked: string } {
  if (!user && !pass) return { full: "", masked: "" };
  return { full: `${credEnc(user)}${pass ? `:${credEnc(pass)}` : ""}@`, masked: `${credEnc(user)}${pass ? ":***" : ""}@` };
}
