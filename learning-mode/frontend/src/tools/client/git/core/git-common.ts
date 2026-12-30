import { gitLabel } from "./kh-table";
/* Shared kit of agent A: option catalog, tool constructor, text readers and report helpers. Pure functions, nothing runs Git. */
import type { Opts } from "../../shared/opts";
import type { EngineResult } from "../../shared/report";
import { LIMITS, fail } from "./errors";
import { GIT_GROUPS, REUSED_EXISTING } from "../groups";
import { defineTool, out, type GitOption, type GitTool, type Pair, type Sample } from "./spec";

export { defineTool, fail, LIMITS, out };
export type { GitOption, GitTool, Opts, Pair, Sample };

export const P = (en: string, kh: string): Pair => [en, kh];

// ------------------------------------------------------------------------------------------------- option builders
export const tx = (name: string, def: string, en: string, kh: string): GitOption => ({ name, type: "text", default: def, desc: [en, kh] });
export const ta = (name: string, en: string, kh: string, def = ""): GitOption => ({ name, type: "textarea", default: def, desc: [en, kh] });
export const bo = (name: string, def: boolean, en: string, kh: string): GitOption => ({
  name,
  type: "boolean",
  default: def,
  desc: [en, kh],
});
export const nu = (name: string, def: number, min: number, max: number, en: string, kh: string): GitOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
  desc: [en, kh],
});
export const se = (name: string, values: readonly string[], def: string, en: string, kh: string): GitOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  desc: [en, kh],
});

/** The main text box. */
export const inp = (en: string, kh: string): GitOption => ({ name: "input", type: "textarea", required: true, desc: [en, kh] });

/** Catalog of option names shared by many tools: `c("shell")`, `c("remote", "upstream")`. */
const CAT: Record<string, (def?: string | number | boolean) => GitOption> = {
  shell: (d = "bash") =>
    se(
      "shell",
      ["bash", "powershell", "cmd"],
      String(d),
      "Shell the command is quoted for: bash (Linux, macOS, Git Bash, WSL), PowerShell or cmd.",
      "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់៖ bash (Linux, macOS, Git Bash, WSL), PowerShell ឬ cmd។",
    ),
  confirm: (d = false) =>
    bo(
      "confirm",
      Boolean(d),
      "I understand: tick this to emit the destructive form of the command. Without it only the warning, the read-only preview and the backup are shown.",
      "ខ្ញុំយល់ហើយ៖ ធីកដើម្បីបង្កើតទម្រង់ពាក្យបញ្ជាដែលបំផ្លាញទិន្នន័យ។ បើមិនធីក នឹងបង្ហាញតែការព្រមាន ការមើលជាមុន និងការបម្រុងទុកប៉ុណ្ណោះ។",
    ),
  remote: (d = "origin") =>
    tx("remote", String(d), "Remote name (for example origin or upstream).", "ឈ្មោះ remote (ឧទាហរណ៍ origin ឬ upstream)។"),
  branch: (d = "main") => tx("branch", String(d), "Branch name.", "ឈ្មោះ branch។"),
  base: (d = "main") =>
    tx(
      "base",
      String(d),
      "Base branch or revision the work starts from or is compared to.",
      "branch ឬ revision មូលដ្ឋានដែលការងារចាប់ផ្តើម ឬប្រៀបធៀប។",
    ),
  path: (d = "") =>
    tx("path", String(d), "File or directory path (relative to the repository root).", "ផ្លូវឯកសារ ឬថត (ទាក់ទងនឹងឫសរបស់ repository)។"),
  url: (d = "") =>
    tx("url", String(d), "Repository URL without credentials (HTTPS or SSH).", "URL របស់ repository ដោយគ្មានព័ត៌មានសម្ងាត់ (HTTPS ឬ SSH)។"),
  message: (d = "") => tx("message", String(d), "Message text.", "អត្ថបទសារ។"),
  name: (d = "") => tx("name", String(d), "Name.", "ឈ្មោះ។"),
  tag: (d = "v1.0.0") => tx("tag", String(d), "Tag name.", "ឈ្មោះ tag។"),
  version: (d = "1.0.0") =>
    tx("version", String(d), "Semantic version such as 1.4.2 or 2.0.0-rc.1+build.5.", "ជំនាន់ semantic ដូចជា 1.4.2 ឬ 2.0.0-rc.1+build.5។"),
  ticket: (d = "") =>
    tx("ticket", String(d), "Ticket or issue key, for example PROJ-123 or 42.", "លេខ ticket ឬ issue ឧទាហរណ៍ PROJ-123 ឬ 42។"),
  desc: (d = "") => tx("description", String(d), "Short description in plain words.", "ការពិពណ៌នាខ្លីជាពាក្យធម្មតា។"),
  limit: (d = 20) => nu("limit", Number(d), 1, 10000, "Maximum number of rows in the report.", "ចំនួនជួរអតិបរមាក្នុងរបាយការណ៍។"),
  days: (d = 90) => nu("days", Number(d), 1, 36500, "Number of days.", "ចំនួនថ្ងៃ។"),
  top: (d = 10) => nu("top", Number(d), 1, 1000, "How many top entries to list.", "ចំនួនធាតុកំពូលដែលត្រូវបង្ហាញ។"),
  format: (d = "text") =>
    se("format", ["text", "json"], String(d), "Output format: readable text or JSON.", "ទម្រង់លទ្ធផល៖ អត្ថបទអាចអាន ឬ JSON។"),
  defaultBranch: (d = "main") =>
    tx(
      "defaultBranch",
      String(d),
      "Name of the default branch (main, master, develop, trunk).",
      "ឈ្មោះ branch លំនាំដើម (main, master, develop, trunk)។",
    ),
  dryRun: (d = true) =>
    bo(
      "dryRun",
      Boolean(d),
      "Add the dry-run flag where Git has one, so nothing changes.",
      "បន្ថែម flag dry-run នៅកន្លែងដែល Git មាន ដើម្បីកុំឲ្យមានអ្វីផ្លាស់ប្តូរ។",
    ),
};
export const c = (name: string, def?: string | number | boolean): GitOption => {
  const f = CAT[name];
  if (!f) throw new Error(`unknown catalog option ${name}`);
  return f(def);
};

// ------------------------------------------------------------------------------------------------- tool constructor
export type Kind = "gen" | "script" | "parse" | "calc" | "viz";

const GEN_USE: Pair = [
  "Fill in the options, review the generated text and run it yourself in your own terminal.",
  "បំពេញជម្រើស ពិនិត្យអត្ថបទដែលបានបង្កើត ហើយរត់វាដោយខ្លួនឯងក្នុង terminal របស់អ្នក។",
];
const PARSE_USE: Pair = [
  "Paste the output of the Git command named in the tool, run it on your machine first, and read the result here.",
  "បិទភ្ជាប់លទ្ធផលនៃពាក្យបញ្ជា Git ដែលបានបញ្ជាក់ក្នុងឧបករណ៍ ដែលរត់នៅលើម៉ាស៊ីនរបស់អ្នកជាមុន ហើយអានលទ្ធផលនៅទីនេះ។",
];
const CALC_USE: Pair = [
  "Enter the values and read the computed result; every run is local to this tab.",
  "បញ្ចូលតម្លៃ ហើយអានលទ្ធផលដែលបានគណនា ការរត់ទាំងអស់នៅក្នុង tab នេះតែប៉ុណ្ណោះ។",
];
const GEN_LIMIT: Pair = [
  "Produces text only; nothing is run and no repository is read. Check the result against your Git version (2.23 or newer for switch and restore) before running it.",
  "បង្កើតតែអត្ថបទ គ្មានអ្វីត្រូវបានរត់ ហើយគ្មាន repository ត្រូវបានអានទេ។ ពិនិត្យលទ្ធផលតាមជំនាន់ Git របស់អ្នក (2.23 ឬថ្មីជាងសម្រាប់ switch និង restore) មុនរត់។",
];
const PARSE_LIMIT: Pair = [
  "Works on pasted text only and never reads a repository. Output formats other than the ones named are not recognised. Input is capped at 5 MB and 100,000 lines.",
  "ដំណើរការលើអត្ថបទដែលបានបិទភ្ជាប់តែប៉ុណ្ណោះ ហើយមិនអាន repository ទេ។ ទម្រង់លទ្ធផលផ្សេងពីដែលបានបញ្ជាក់ មិនត្រូវបានស្គាល់ទេ។ ការបញ្ចូលកំណត់ត្រឹម 5 MB និង 100,000 បន្ទាត់។",
];
const DEFAULTS: Record<Kind, { use: Pair; lim: Pair }> = {
  gen: { use: GEN_USE, lim: GEN_LIMIT },
  script: {
    use: GEN_USE,
    lim: [
      "Produces a script as text; it is not executed or syntax checked here. Read every line before running it and test it on a copy of the repository first.",
      "បង្កើតស្គ្រីបជាអត្ថបទ វាមិនត្រូវបានរត់ ឬពិនិត្យវាក្យសម្ព័ន្ធនៅទីនេះទេ។ អានគ្រប់បន្ទាត់មុនរត់ ហើយសាកល្បងលើច្បាប់ចម្លងរបស់ repository ជាមុន។",
    ],
  },
  parse: { use: PARSE_USE, lim: PARSE_LIMIT },
  calc: { use: CALC_USE, lim: PARSE_LIMIT },
  viz: {
    use: PARSE_USE,
    lim: [
      "Draws from pasted text only (nothing is fetched). Very large histories are cut at the stated row limit; the text report below the picture is the accessible alternative.",
      "គូរពីអត្ថបទដែលបានបិទភ្ជាប់តែប៉ុណ្ណោះ (គ្មានអ្វីត្រូវបានទាញយក)។ ប្រវត្តិធំខ្លាំងត្រូវបានកាត់តាមដែនកំណត់ជួរ របាយការណ៍អត្ថបទគឺជាជម្រើសសម្រាប់ការចូលប្រើ។",
    ],
  },
};

export interface Mk {
  kind: Kind;
  kh: string;
  ov: Pair;
  use?: Pair;
  lim?: Pair;
  /** Extra sentence appended to the default limit text. */
  limPlus?: Pair;
  opts: readonly GitOption[];
  s: readonly [Sample, Sample];
  rel?: readonly string[];
  refs: readonly string[];
  run: (o: Opts, text: string) => EngineResult | Promise<EngineResult>;
  input?: boolean;
  sensitive?: boolean;
  volatile?: boolean;
}

export const mk = (m: Mk): GitTool => {
  const d = DEFAULTS[m.kind];
  const lim: Pair = m.lim ?? (m.limPlus ? [`${d.lim[0]} ${m.limPlus[0]}`, `${d.lim[1]} ${m.limPlus[1]}`] : d.lim);
  return defineTool({
    nameKh: m.kh,
    overview: m.ov,
    use: m.use ?? d.use,
    limit: lim,
    options: m.opts,
    samples: m.s,
    related: m.rel ?? [],
    refs: m.refs,
    input: m.input ?? m.kind === "parse",
    sensitive: m.sensitive,
    volatile: m.volatile,
    run: m.run,
  });
};

/** Fills empty `related` lists with up to three neighbours from the same group (never a linked existing tool, never itself). */
export function withRelated(tools: Record<string, GitTool>): Record<string, GitTool> {
  for (const [slug, t] of Object.entries(tools)) {
    if (t.related.length > 0) continue;
    const g = GIT_GROUPS.find((x) => x.tools.some(([s]) => s === slug));
    if (!g) continue;
    const list = g.tools.map(([s]) => s).filter((s) => !REUSED_EXISTING.includes(s));
    const i = list.indexOf(slug);
    const pick = [list[i + 1], list[i - 1], list[i + 2], list[i - 2]].filter((s): s is string => Boolean(s)).slice(0, 3);
    tools[slug] = { ...t, related: pick };
  }
  return tools;
}

// ------------------------------------------------------------------------------------------------- text readers
const LONG_LINE = 20_000;

/** Well-formed text: lone surrogates become U+FFFD, NUL bytes are refused. */
export function clean(text: string): string {
  if (text.includes("\0")) fail("aNul");
  const w = (text as string & { toWellFormed?: () => string }).toWellFormed;
  return typeof w === "function"
    ? w.call(text)
    : text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD");
}

/** All lines (CRLF tolerated), capped at 100,000 lines and 20,000 characters per line. Fails on empty input. */
export function allLines(text: string, name = "input"): string[] {
  const t = clean(text);
  if (!t.trim()) fail("emptyInput", { name });
  const lines = t.split(/\r?\n/);
  if (lines.length > LIMITS.maxItems) fail("tooManyLines", { max: LIMITS.maxItems });
  for (let i = 0; i < lines.length; i += 1) if (lines[i].length > LONG_LINE) fail("lineTooLong", { line: i + 1, max: LONG_LINE });
  return lines;
}

/** Trimmed non-empty lines without comment lines. */
export function readLines(text: string, name = "input"): string[] {
  return allLines(text, name)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
}

export function need(text: string, name = "input"): string {
  const t = clean(text);
  if (!t.trim()) fail("emptyInput", { name });
  return t;
}

/** One-line option value: trimmed, no control characters. */
export function line(o: Opts, name: string, def = "", required = false): string {
  const v = (o.str(name, def) ?? "").trim();
  if (required && !v) fail("emptyInput", { name });
  if (/[\u0000-\u001f\u007f]/.test(v)) fail("aUnsafe", { name });
  return clean(v);
}

/** Multi-line option value (textarea): NUL refused, lone surrogates repaired, size capped, CRLF normalised. */
export function multi(o: Opts, name: string, def = ""): string {
  const v = clean(o.str(name, def) ?? "").replace(/\r\n?/g, "\n");
  if (v.length > 100_000) fail("inputTooLarge", { limit: 100_000 });
  return v.replace(/^\n+|\s+$/g, "");
}

/** Option split on commas and new lines. */
export function listOpt(o: Opts, name: string): string[] {
  return clean(o.str(name, "") ?? "")
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// ------------------------------------------------------------------------------------------------- report helpers
export const clip = (s: string, n = 100): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
export const pct = (a: number, b: number): string => (b === 0 ? "0%" : `${((a / b) * 100).toFixed(1)}%`);
export const pad = (s: string | number, n: number): string => String(s).padEnd(n);
export const padL = (s: string | number, n: number): string => String(s).padStart(n);

/** Plain table with a header row and aligned columns. */
export function table(head: readonly string[], rows: readonly (readonly (string | number)[])[]): string {
  head = head.map(gitLabel);
  const all = [head, ...rows.map((r) => r.map(String))];
  const w = head.map((_, i) => Math.max(...all.map((r) => String(r[i] ?? "").length)));
  const fmt = (r: readonly (string | number)[]) =>
    r
      .map((x, i) => String(x).padEnd(w[i]))
      .join("  ")
      .trimEnd();
  return [fmt(head), fmt(w.map((n) => "-".repeat(n))), ...rows.map(fmt)].join("\n");
}

/** `key: value` report block. */
export const kv = (rows: readonly (readonly [string, string | number])[]): string => {
  const w = Math.max(...rows.map(([k]) => k.length));
  return rows.map(([k, v]) => `${k.padEnd(w)} : ${v}`).join("\n");
};

export const json = (v: unknown): string => JSON.stringify(v, null, 2);

/** A destructive command block: warning, read-only preview, backup, and the command only when `confirm` is true. */
export function destructive(opts: {
  warn: string;
  preview: string[];
  backup: string[];
  command: string[];
  confirm: boolean;
  recover?: string;
}): string {
  const parts = [`# WARNING: ${opts.warn}`];
  if (opts.recover) parts.push(`# Recovery: ${opts.recover}`);
  parts.push(
    "",
    "# 1. Read-only preview (run this first, nothing changes)",
    ...opts.preview,
    "",
    "# 2. Backup (run this before the destructive step)",
    ...opts.backup,
    "",
  );
  if (opts.confirm) parts.push("# 3. Destructive command (you confirmed that you understand)", ...opts.command);
  else parts.push("# 3. Destructive command withheld: tick the confirmation option to show it.");
  return parts.join("\n");
}

export const cut = <T>(arr: readonly T[], n: number): T[] => arr.slice(0, n);
