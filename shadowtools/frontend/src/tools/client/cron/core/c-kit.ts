/* Shared helpers of the C-owned Cron tools: language, option builders, safe text, quoting for bash and PowerShell. */
import { Opts } from "../../shared/opts";
import { LIMITS, fail } from "./errors";
import { defineTool, out, type CronOption, type CronTool, type Pair, type Sample } from "./spec";

export { out };
export type { Pair, Sample, CronOption, CronTool };

/** True when the page shows Khmer. */
export const isKh = (): boolean => typeof document !== "undefined" && document.documentElement.lang === "km";
export const pick = (p: Pair): string => (isKh() ? p[1] : p[0]);

export const invalid = (detail: string): never => fail("cInvalid", { detail });
export const unsupported = (detail: string): never => fail("cUnsupported", { detail });

export const opt = (name: string, type: CronOption["type"], desc: Pair, extra: Partial<CronOption> = {}): CronOption => ({
  name,
  type,
  desc,
  ...extra,
});
export const selD = (name: string, values: readonly string[], def: string, desc: Pair): CronOption => ({
  name,
  type: "select",
  default: def,
  desc,
  options: values.map((value) => ({ value })),
});
export const inputD = (desc: Pair, required = true): CronOption => ({ name: "input", type: "textarea", required, desc });
export const txt = (name: string, def: string, desc: Pair, extra: Partial<CronOption> = {}): CronOption =>
  opt(name, "text", desc, { default: def, ...extra });
export const num = (name: string, def: number, desc: Pair, min: number, max: number): CronOption =>
  opt(name, "number", desc, { default: def, min, max });
export const bool = (name: string, def: boolean, desc: Pair): CronOption => opt(name, "boolean", desc, { default: def });

export const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

/** Frequently repeated options. */
export const SCHEDULE_OPT: CronOption = txt("schedule", "*/15 * * * *", [
  "Standard 5-field cron expression for the crontab line (minute hour day-of-month month day-of-week).",
  "កន្សោម cron ស្តង់ដារ ៥ វាលសម្រាប់បន្ទាត់ crontab (នាទី ម៉ោង ថ្ងៃនៃខែ ខែ ថ្ងៃនៃសប្តាហ៍)។",
]);
export const PLATFORM_OPT = selD("platform", ["bash", "powershell"], "bash", [
  "Script language: bash for Linux/macOS, powershell for Windows.",
  "ភាសាស្គ្រីប៖ bash សម្រាប់ Linux/macOS, powershell សម្រាប់ Windows។",
]);

/** One value per non-empty line, hostile-input safe. */
export function lines(text: string, max: number = LIMITS.maxItems, required = true): string[] {
  if (text.includes("\0")) invalid("NUL");
  const res: string[] = [];
  let n = 0;
  for (const raw of text.split(/\r\n|\r|\n/)) {
    n += 1;
    if (raw.length > 20_000) fail("cLineTooLong", { max: 20_000 });
    if (!raw.trim()) continue;
    res.push(raw);
    if (res.length > max) fail("cTooMany", { max });
  }
  if (required && res.length === 0 && n >= 0) fail("cEmpty");
  return res;
}

/** Rejects NUL and other control characters (tab allowed) in a single-line option. */
export function oneLine(s: string, name: string, max = 500): string {
  const v = s.trim();
  if (v.length > max) invalid(`${name} is longer than ${max} characters`);
  if (/[\u0000-\u0008\u000a-\u001f\u007f]/.test(v)) invalid(`${name} contains a control character or a line break`);
  return v;
}

const DANGEROUS_ROOTS = new Set([
  "/",
  "/bin",
  "/boot",
  "/dev",
  "/etc",
  "/home",
  "/lib",
  "/lib64",
  "/opt",
  "/proc",
  "/root",
  "/run",
  "/sbin",
  "/sys",
  "/usr",
  "/var",
  "/srv",
  "/mnt",
  "/media",
  "/tmp",
]);

/** An absolute POSIX path that is not a system directory itself and has no `..`. `allowShallow` is for read-only uses. */
export function safePath(s: string, name: string, allowShallow = false): string {
  const v = oneLine(s, name, 1000).replace(/\/+$/, "") || "/";
  if (!v.startsWith("/")) invalid(`${name} must be an absolute path starting with /`);
  if (v.split("/").includes("..")) invalid(`${name} must not contain ..`);
  if (!allowShallow && (DANGEROUS_ROOTS.has(v) || v.split("/").filter(Boolean).length < 2))
    invalid(`${name} is too broad (${v}); use a dedicated sub-directory such as /var/backups/app`);
  return v;
}

/** A name used in file names, unit names and metric names. */
export function safeName(s: string, name: string): string {
  const v = oneLine(s, name, 64);
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(v)) invalid(`${name} may only contain letters, digits, dot, dash and underscore`);
  return v;
}
export function envName(s: string, name: string): string {
  const v = oneLine(s, name, 64);
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(v)) invalid(`${name} must be a variable name such as WEBHOOK_URL`);
  return v;
}

/** POSIX single-quote quoting. */
export const shq = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;
/** PowerShell single-quote quoting. */
export const psq = (s: string): string => `'${s.replace(/'/g, "''")}'`;
/** Quotes for a crontab line: the whole command is one line, `%` must be escaped. */
export const cronEsc = (s: string): string => s.replace(/%/g, "\\%");

/** http(s) URL check without contacting anything. */
export function httpUrl(s: string, name: string, httpsOnly = false, allowSecretQuery = false): URL {
  const v = oneLine(s, name, 2000);
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return invalid(`${name} is not a valid URL`);
  }
  if (u.protocol !== "https:" && !(u.protocol === "http:" && !httpsOnly))
    invalid(`${name} must start with ${httpsOnly ? "https://" : "http:// or https://"}`);
  if (u.username || u.password)
    invalid(`${name} must not contain a user name or password (user:pass@host): use a token read from a protected file`);
  if (!allowSecretQuery)
    for (const k of u.searchParams.keys())
      if (/token|secret|passw|apikey|api_key|api-key|sig(nature)?$|auth|credential|session/i.test(k))
        invalid(`${name} carries a secret in the query string (${k}): query strings end up in logs; send it in a header instead`);
  return u;
}
/** Shows the origin only, so a webhook token in the path is never printed. */
export const maskUrl = (u: URL): string => `${u.protocol}//${u.host}/***`;
export const maskSecret = (s: string): string => (s ? "***" : "");

/** Applies option defaults, as the workspace does in the UI. */
const withDefaults = (options: readonly CronOption[], raw: Record<string, unknown>): Opts => {
  const merged: Record<string, unknown> = {};
  for (const o of options) if (o.default !== undefined) merged[o.name] = o.default;
  for (const [k, v] of Object.entries(raw)) if (v !== undefined) merged[k] = v;
  return new Opts(merged);
};

export interface Def {
  kh: string;
  ov: Pair;
  use: Pair;
  limit: Pair;
  options?: readonly CronOption[];
  samples: readonly [Sample, Sample];
  related?: readonly string[];
  refs: readonly string[];
  input?: boolean;
  volatile?: boolean;
  sensitive?: boolean;
  verify?: string;
  run: CronTool["run"];
}

export const tool = (d: Def): CronTool =>
  defineTool({
    nameKh: d.kh,
    overview: d.ov,
    use: d.use,
    limit: d.limit,
    options: d.options ?? [],
    input: d.input ?? false,
    samples: d.samples,
    related: d.related ?? [],
    refs: d.refs,
    ...(d.volatile ? { volatile: true } : {}),
    ...(d.sensitive ? { sensitive: true } : {}),
    ...(d.verify ? { verify: d.verify } : {}),
    run: (o, text) => d.run(withDefaults(d.options ?? [], o.raw), text),
  });

export const must = (o: Opts, name: string): string => o.str(name, null, true) as string;
export const strOpt = (o: Opts, name: string, def = ""): string => o.str(name, def) ?? def;

/** Simple fenced section of a Markdown report. */
export const fence = (body: string, lang = ""): string => `\`\`\`${lang}\n${body.replace(/\n+$/, "")}\n\`\`\``;
export const h2 = (en: string, kh: string): string => `## ${pick([en, kh])}`;
