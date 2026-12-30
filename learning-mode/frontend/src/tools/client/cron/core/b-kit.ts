/* Agent B authoring kit: option builders with bilingual descriptions, the `mk` spec shorthand, text templates and shell/YAML safety helpers. */
import { Opts } from "../../shared/opts";
import { defineTool, out, type CronOption, type CronTool, type Pair, type Sample } from "./spec";
import { fail } from "./errors";
import { LIMITS } from "./errors";

export { Opts, out };
export type { CronOption, CronTool, Pair, Sample };

export const tx = (name: string, def: string, en: string, kh: string): CronOption => ({ name, type: "text", default: def, desc: [en, kh] });
export const ta = (name: string, en: string, kh: string, def = ""): CronOption => ({
  name,
  type: "textarea",
  default: def,
  desc: [en, kh],
});
export const bo = (name: string, def: boolean, en: string, kh: string): CronOption => ({
  name,
  type: "boolean",
  default: def,
  desc: [en, kh],
});
export const nu = (name: string, def: number, min: number, max: number, en: string, kh: string): CronOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
  desc: [en, kh],
});
export const se = (name: string, values: readonly string[], def: string, en: string, kh: string): CronOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  desc: [en, kh],
});
export const pw = (name: string, en: string, kh: string): CronOption => ({ name, type: "password", default: "", desc: [en, kh] });

export const INPUT: CronOption = { name: "input", type: "textarea", required: true };

/** Options reused by many generators. */
export const O = {
  schedule: tx(
    "schedule",
    "0 2 * * *",
    "Schedule in the dialect of the platform (5-field cron unless the tool says otherwise).",
    "កាលវិភាគជាទម្រង់របស់វេទិកា (cron 5 វាល លុះត្រាតែឧបករណ៍បញ្ជាក់ផ្សេង)។",
  ),
  command: tx("command", "/usr/local/bin/backup.sh", "Command or script path the job runs.", "ពាក្យបញ្ជា ឬផ្លូវស្គ្រីបដែលការងារដំណើរការ។"),
  user: tx("user", "deploy", "Account name that owns or runs the job.", "ឈ្មោះគណនីដែលជាម្ចាស់ ឬដំណើរការការងារ។"),
  name: tx(
    "name",
    "nightly-backup",
    "Name of the job (letters, digits, dot, dash, underscore).",
    "ឈ្មោះការងារ (អក្សរ ខ្ទង់ ចុច សញ្ញាដក សញ្ញាគូសក្រោម)។",
  ),
  description: tx("description", "Nightly backup", "Short human description.", "ការពិពណ៌នាខ្លីៗសម្រាប់មនុស្ស។"),
  timezone: tx(
    "timezone",
    "UTC",
    "IANA time zone name such as UTC, Europe/London or Asia/Phnom_Penh.",
    "ឈ្មោះល្វែងម៉ោង IANA ដូចជា UTC, Europe/London ឬ Asia/Phnom_Penh។",
  ),
  confirm: bo(
    "confirm",
    false,
    "I understand this deletes data: write the destructive command for real. Off by default, so only the dry-run (listing) command is active.",
    "ខ្ញុំយល់ថាវាលុបទិន្នន័យ៖ សរសេរពាក្យបញ្ជាបំផ្លាញជាក់ស្តែង។ បិទជាលំនាំដើម ដូច្នេះមានតែពាក្យបញ្ជាសាកល្បង (បញ្ជី) ដែលសកម្ម។",
  ),
  shell: se(
    "shell",
    ["bash", "sh"],
    "bash",
    "Shell the generated script is written for (bash or POSIX sh).",
    "សែលដែលស្គ្រីបបានបង្កើតសរសេរសម្រាប់ (bash ឬ POSIX sh)។",
  ),
} as const;

/** Compact tool description. `subj` gives default overview/use texts when `ov`/`use` are omitted. */
export interface Spec {
  kh: string;
  /** Subject noun phrase EN + KH used by the default overview and use texts. */
  subj?: Pair;
  ov?: Pair;
  use?: Pair;
  lim: Pair;
  opts?: readonly CronOption[];
  input?: boolean;
  s: readonly [Sample, Sample];
  rel: readonly string[];
  refs: readonly string[];
  sensitive?: boolean;
  volatile?: boolean;
  run: CronTool["run"];
}

export function mk(d: Spec): CronTool {
  const input = d.input ?? false;
  const subj = d.subj ?? ["the result", "លទ្ធផល"];
  const ov: Pair = d.ov ?? [
    `Produces ${subj[0]} from the options you fill in. The output is text for you to review and install yourself; nothing is executed or contacted.`,
    `បង្កើត ${subj[1]} ពីជម្រើសដែលអ្នកបំពេញ។ លទ្ធផលជាអត្ថបទសម្រាប់អ្នកពិនិត្យ និងដំឡើងដោយខ្លួនឯង គ្មានអ្វីត្រូវបានដំណើរការ ឬទាក់ទងទេ។`,
  ];
  const use: Pair = d.use ?? [
    `Use it when you need ${subj[0]} and want to avoid typing it by hand or forgetting a safety option.`,
    `ប្រើវាពេលអ្នកត្រូវការ ${subj[1]} ហើយមិនចង់វាយដោយដៃ ឬភ្លេចជម្រើសសុវត្ថិភាព។`,
  ];
  return defineTool({
    nameKh: d.kh,
    overview: ov,
    use,
    limit: d.lim,
    options: input ? [INPUT, ...(d.opts ?? [])] : (d.opts ?? []),
    input,
    samples: [d.s[0], d.s[1]],
    related: d.rel,
    refs: d.refs,
    ...(d.sensitive ? { sensitive: true } : {}),
    ...(d.volatile ? { volatile: true } : {}),
    run: d.run,
  });
}

/** Builds a limit pair, appending the shared notes. */
export const lim = (en: string, kh: string): Pair => [`${en} ${NOTE.en}`, `${kh} ${NOTE.kh}`];
export const NOTE = {
  en: "Nothing is executed; review the text before you use it.",
  kh: "គ្មានអ្វីត្រូវបានដំណើរការទេ សូមពិនិត្យអត្ថបទមុនប្រើ។",
} as const;

// ------------------------------------------------------------------------------------------------- input and text helpers
/** Reads the text box: rejects NUL bytes and enforces the line cap. */
export function textOf(text: string, name = "input"): string {
  if (text.includes("\0")) fail("bNulByte");
  if (text.trim() === "") fail("emptyInput", { name });
  const lines = text.split("\n").length;
  if (lines > 100_000) fail("tooManyLines", { max: 100_000 });
  if (text.length > LIMITS.maxChars) fail("inputTooLarge", { limit: LIMITS.maxChars });
  return text.replace(/\r\n?/g, "\n");
}

export const lines = (text: string): string[] => text.replace(/\r\n?/g, "\n").split("\n");

/** Reads a short single-line option: no newline, no NUL, trimmed. */
export function line(o: Opts, name: string, def: string, required = false): string {
  // A missing option falls back to its default; "required" only fails when there is no default either.
  const v = (o.str(name, def, required && def === "", null, 4000) ?? def).trim();
  if (/[\0\r\n]/.test(v)) fail("bSingleLine", { name });
  return v;
}

/** A safe identifier (job, unit, container, service names). */
export function ident(o: Opts, name: string, def: string): string {
  const v = line(o, name, def);
  if (!/^[A-Za-z0-9][A-Za-z0-9._@-]{0,127}$/.test(v)) fail("bBadName", { name });
  return v;
}

/** Positive integer option inside a range. */
export const int = (o: Opts, name: string, def: number, lo: number, hi: number): number => o.int(name, def, lo, hi);

/** POSIX single-quote quoting: safe for any string including quotes, $ and newlines. */
export const shq = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;

/** Quotes only when needed (keeps simple words readable). */
export const shw = (s: string): string => (/^[A-Za-z0-9_@%+=:,./-]+$/.test(s) ? s : shq(s));

/** Double-quoted YAML/JSON scalar. */
export const yq = (s: string): string => JSON.stringify(s);

/** A YAML scalar that is plain when safe and double-quoted otherwise (no surprises for `on`, `yes`, `1e3`, `: `, `#`, empty). */
export function ys(s: string): string {
  if (
    s === "" ||
    /^(true|false|yes|no|on|off|null|~|y|n)$/i.test(s) ||
    /^[-+.]?\d/.test(s) ||
    /[:#\n"'{}[\],&*!|>%@`\\]/.test(s) ||
    /^\s|\s$/.test(s) ||
    /^-/.test(s)
  )
    return JSON.stringify(s);
  return s;
}

/** True when a name looks like it holds a secret. */
export const SECRET_NAME = /(pass(word|wd)?|secret|token|api[_-]?key|private|credential|auth|webhook|dsn|conn(ection)?[_-]?string)/i;

/** Masks credentials in a connection string or URL: scheme://user:pass@host -> scheme://user:***@host. */
export function maskSecrets(s: string): string {
  return s
    .replace(/(:\/\/[^\s:/@]*:)[^\s@/]+@/g, "$1***@")
    .replace(/((?:pass(?:word|wd)?|secret|token|api[_-]?key|webhook)[\w-]*\s*[=:]\s*)(?:"[^"]*"|'[^']*'|[^\s"']+)/gi, "$1***");
}

/** Header comment block for generated files. */
export const banner = (what: string, kind: "#" | "--" | "//" = "#"): string =>
  [
    `${kind} ${what}`,
    `${kind} Generated by Learning Mode Cron Tools. Review before use; nothing here was executed or tested on your system.`,
  ].join("\n");

export const cronKh = () => typeof document !== "undefined" && document.documentElement.lang === "km";

/** Warning block that starts every destructive generated script. */
export function destructiveWarning(what: string, kind: "#" | "--" | "//" = "#"): string {
  return [
    `${kind} WARNING: this job ${what}.`,
    cronKh()
      ? `${kind} 1. សាកល្បងជាមុនដោយបង្ហាញបញ្ជី ហើយពិនិត្យអ្វីដែលនឹងរងផលប៉ះពាល់។`
      : `${kind} 1. Run the dry-run (listing) form first and read what it would touch.`,
    cronKh()
      ? `${kind} 2. ពាក្យបញ្ជាលុបខាងក្រោមត្រូវបានបិទដោយសញ្ញាមតិយោបល់។ ដកសញ្ញានោះចេញក្រោយពេលផ្ទៀងផ្ទាត់លទ្ធផលសាកល្បងប៉ុណ្ណោះ។`
      : `${kind} 2. The destructive command below is commented out. Remove the comment only after you have verified the dry-run.`,
    cronKh()
      ? `${kind} 3. សាកល្បងលើច្បាប់ចម្លងទិន្នន័យមុនកំណត់ពេល។ ទិន្នន័យដែលលុបមិនអាចស្ដារបានទេ បើគ្មានច្បាប់បម្រុង។`
      : `${kind} 3. Test with a copy of the data before you schedule it. Deleted data cannot be recovered without a backup.`,
  ].join("\n");
}

/** Checks the schedule is a single line without NUL; returns it normalised (trimmed, single spaces). */
export function schedLine(o: Opts, name = "schedule", def = "0 2 * * *"): string {
  return line(o, name, def, true).replace(/\s+/g, " ");
}

/** Escapes `%` for a crontab command line (an unescaped % is a newline for cron). */
export const cronEscape = (cmd: string): string => cmd.replace(/(?<!\\)%/g, "\\%");

/** Result wrapper: text with a file name. */
export const file = (text: string, name: string, meta: Record<string, unknown> = {}) => out(text, name, meta);

export const yesNo = (v: boolean): string => (v ? "yes" : "no");
