/* Agent B authoring kit: option builders with EN + KH text, the `mk` spec shorthand, shell quoting for bash and PowerShell,
 * unit parsing and a column-aware parser for `docker` table output. Pure functions, no I/O. */
import { Opts } from "../../shared/opts";
import { LIMITS, fail } from "./errors";
import { defineTool, out, type DockerOption, type DockerTool, type Pair, type Sample } from "./spec";

export { Opts, fail, out, LIMITS };
export type { DockerOption, DockerTool, Pair, Sample };

// ------------------------------------------------------------------------------------------------- option builders
export const tx = (name: string, def: string, en: string, kh: string): DockerOption => ({
  name,
  type: "text",
  default: def,
  desc: [en, kh],
});
export const ta = (name: string, en: string, kh: string, def = ""): DockerOption => ({
  name,
  type: "textarea",
  default: def,
  desc: [en, kh],
});
export const bo = (name: string, def: boolean, en: string, kh: string): DockerOption => ({
  name,
  type: "boolean",
  default: def,
  desc: [en, kh],
});
export const nu = (name: string, def: number, min: number, max: number, en: string, kh: string): DockerOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
  desc: [en, kh],
});
export const se = (name: string, values: readonly string[], def: string, en: string, kh: string): DockerOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  desc: [en, kh],
});
export const INPUT: DockerOption = { name: "input", type: "textarea", required: true };

/** Options shared by many generators. */
export const O = {
  shell: se(
    "shell",
    ["bash", "powershell"],
    "bash",
    "Script dialect: bash (Linux, macOS, WSL2, Git Bash) or PowerShell (Windows, or pwsh anywhere).",
    "ប្រភេទស្គ្រីប៖ bash (Linux, macOS, WSL2, Git Bash) ឬ PowerShell (Windows ឬ pwsh គ្រប់ទីកន្លែង)។",
  ),
  reveal: bo(
    "reveal",
    false,
    "Show secret values in the result. Off by default: values are masked as ***.",
    "បង្ហាញតម្លៃសម្ងាត់ក្នុងលទ្ធផល។ បិទជាលំនាំដើម៖ តម្លៃត្រូវបានបិទបាំងជា ***។",
  ),
  force: bo(
    "iUnderstand",
    false,
    "I understand this deletes data and cannot be undone: add the force flag (-f) to the command.",
    "ខ្ញុំយល់ថាវាលុបទិន្នន័យ ហើយមិនអាចត្រឡប់វិញបាន៖ បន្ថែមទង់ -f ទៅក្នុងពាក្យបញ្ជា។",
  ),
  format: se("format", ["text", "json"], "text", "Output format.", "ទម្រង់លទ្ធផល។"),
} as const;

// ------------------------------------------------------------------------------------------------- shared limit texts
export const L = {
  gen: "It only writes text: nothing is run and no Docker daemon is contacted. Review the result and try it on a test host before production.",
  genKh: "វាសរសេរតែអត្ថបទប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានដំណើរការ ហើយមិនទាក់ទង Docker daemon ទេ។ សូមពិនិត្យលទ្ធផល ហើយសាកល្បងលើម៉ាស៊ីនសាកល្បងមុនប្រើក្នុង production។",
  ana: "It is a static analysis of the pasted text only, not runtime verification: every number and finding comes from your input, nothing is measured on a running host.",
  anaKh:
    "វាជាការវិភាគស្ថិតិនៃអត្ថបទដែលបានបិទភ្ជាប់ប៉ុណ្ណោះ មិនមែនការផ្ទៀងផ្ទាត់ពេលដំណើរការទេ៖ លេខ និងលទ្ធផលទាំងអស់មកពីទិន្នន័យរបស់អ្នក គ្មានអ្វីត្រូវបានវាស់លើម៉ាស៊ីនកំពុងដំណើរការទេ។",
  sec: "It only flags well-known bad patterns in the text (or what a pasted scanner report contains); a clean result does not prove the image or container is safe.",
  secKh: "វាគ្រាន់តែសម្គាល់គំរូអាក្រក់ល្បីៗក្នុងអត្ថបទ (ឬអ្វីដែលរបាយការណ៍ scanner មាន)៖ លទ្ធផលស្អាតមិនបញ្ជាក់ថារូបភាព ឬ container សុវត្ថិភាពនោះទេ។",
  destroy:
    "The generated commands delete data and are never run by this tool. Run the read-only preview first, take a backup, and check the target (context, host) before you run anything.",
  destroyKh:
    "ពាក្យបញ្ជាដែលបង្កើតនឹងលុបទិន្នន័យ ហើយឧបករណ៍នេះមិនដំណើរការវាទេ។ សូមដំណើរការពាក្យបញ្ជាមើលជាមុន (បានតែអាន) បម្រុងទុកទិន្នន័យ និងពិនិត្យគោលដៅ (context, host) មុនដំណើរការអ្វីមួយ។",
  mask: "Secret values are masked and never stored in history.",
  maskKh: "តម្លៃសម្ងាត់ត្រូវបានបិទបាំង ហើយមិនត្រូវបានរក្សាទុកក្នុងប្រវត្តិទេ។",
  bulk: "Input is capped at 5,000,000 characters and 100,000 lines.",
  bulkKh: "ទិន្នន័យចូលត្រូវកំណត់ត្រឹម ៥,០០០,០០០ តួអក្សរ និង ១០០,០០០ បន្ទាត់។",
} as const;

type LimKind = "gen" | "ana" | "sec" | "destroy";
/** Builds a limit pair: the tool-specific sentence followed by the shared note for its kind. */
export function lim(kind: LimKind, en = "", kh = "", mask = false): Pair {
  const e = [en, L[kind]];
  const k = [kh, L[`${kind}Kh` as const]];
  if (kind !== "gen" && kind !== "destroy") {
    e.push(L.bulk);
    k.push(L.bulkKh);
  }
  if (mask) {
    e.push(L.mask);
    k.push(L.maskKh);
  }
  return [e.filter(Boolean).join(" "), k.filter(Boolean).join(" ")];
}

/** Compact tool description. */
export interface Spec {
  kh: string;
  ov: Pair;
  use: Pair;
  lim: Pair;
  opts?: readonly DockerOption[];
  /** Defaults to true; false for pure form generators. */
  input?: boolean;
  s: readonly [Sample, Sample];
  rel: readonly string[];
  refs: readonly string[];
  sensitive?: boolean;
  volatile?: boolean;
  run: DockerTool["run"];
}

export function mk(d: Spec): DockerTool {
  const input = d.input ?? true;
  const defs: Record<string, unknown> = Object.fromEntries(
    (d.opts ?? []).filter((x) => x.default !== undefined && x.default !== "").map((x) => [x.name, x.default]),
  );
  return defineTool({
    nameKh: d.kh,
    overview: d.ov,
    use: d.use,
    limit: d.lim,
    options: input ? [INPUT, ...(d.opts ?? [])] : (d.opts ?? []),
    input,
    samples: [d.s[0], d.s[1]],
    related: d.rel,
    refs: d.refs,
    ...(d.sensitive ? { sensitive: true } : {}),
    ...(d.volatile ? { volatile: true } : {}),
    run: (o, t) => d.run(new Opts({ ...defs, ...o.raw }), input ? needText(t) : t),
  });
}

// ------------------------------------------------------------------------------------------------- input readers
const NUL = /\u0000/;
/** The text box content: rejects empty input and NUL bytes. */
export function needText(text: string, name = "input"): string {
  if (NUL.test(text)) fail("bBadValue", { name, detail: "NUL byte" });
  if (!text.trim()) fail("emptyInput", { name });
  return text;
}

/** Trimmed non-empty lines (comments kept); rejects too many lines and over-long lines. */
export function readLines(text: string, opts: { keepComments?: boolean; maxLine?: number } = {}): string[] {
  needText(text);
  const maxLine = opts.maxLine ?? 16_384;
  const res: string[] = [];
  let start = 0;
  const n = text.length;
  while (start <= n) {
    let end = text.indexOf("\n", start);
    if (end < 0) end = n;
    const line = text.slice(start, end).replace(/\r$/, "").trim();
    if (line.length > maxLine) fail("lineTooLong", { line: res.length + 1, max: maxLine });
    if (line && (opts.keepComments !== false || !line.startsWith("#"))) {
      res.push(line);
      if (res.length > LIMITS.maxItems) fail("tooManyLines", { max: LIMITS.maxItems });
    }
    start = end + 1;
  }
  if (res.length === 0) fail("emptyInput", { name: "input" });
  return res;
}

/** Option text split into trimmed non-empty entries (commas or newlines). */
export function listOpt(o: Opts, name: string): string[] {
  return (o.str(name, "", false, null, 1_000_000) ?? "")
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const clip = (s: string, n = 120): string => (s.length > n ? `${s.slice(0, n)}...` : s);

/** Parses pasted JSON; accepts one value or several JSON documents back to back is NOT supported. */
export function parseJson(text: string): unknown {
  needText(text);
  const t = text.trim().replace(/^\uFEFF/, "");
  try {
    return JSON.parse(t);
  } catch (e) {
    fail("bBadJson", { detail: clip(e instanceof Error ? e.message : "parse error", 120) });
  }
}

export type Json = Record<string, unknown>;
export const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const str = (v: unknown, def = ""): string =>
  typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : def;
export const num = (v: unknown, def = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : def);
export const obj = (v: unknown): Json => (isObj(v) ? v : {});

/** Docker name rule for containers, networks, volumes: [a-zA-Z0-9][a-zA-Z0-9_.-]*. */
export const NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
export function dockerName(name: string, value: string): string {
  const v = value.trim();
  if (!NAME_RE.test(v)) fail("bBadName", { name, value: clip(v, 60) });
  return v;
}
/** Free text that ends up inside a generated command: no control characters. */
export function plain(name: string, value: string): string {
  if (/[\u0000-\u001f\u007f]/.test(value)) fail("bBadValue", { name, detail: "control character" });
  return value.trim();
}

// ------------------------------------------------------------------------------------------------- shell output
export type Shell = "bash" | "powershell";
const SAFE_BASH = /^[A-Za-z0-9_@%+=:,./~-]+$/;
const SAFE_PS = /^[A-Za-z0-9_@%+=:./-]+$/;
/** Quotes one argument for the chosen shell (single quotes; embedded quotes doubled or escaped). */
export function q(shell: Shell, s: string): string {
  if (s.startsWith("\u0001")) return s.slice(1);
  if (s !== "" && (shell === "bash" ? SAFE_BASH : SAFE_PS).test(s)) return s;
  return shell === "bash" ? `'${s.replace(/'/g, "'\\''")}'` : `'${s.replace(/'/g, "''")}'`;
}
/** Marks an argument that must stay double-quoted so the shell expands $(pwd) or ${PWD}. */
export const dq = (s: string): string => `\u0001"${s}"`;
export const shellOf = (o: Opts): Shell => o.choice("shell", ["bash", "powershell"] as const, "bash");
export const CONT: Record<Shell, string> = { bash: " \\\n  ", powershell: " `\n  " };

/** A command as one line (arguments quoted as needed). */
export const line = (shell: Shell, ...parts: string[]): string => parts.map((p) => q(shell, p)).join(" ");
/** A command with one flag group per continuation line. `head` is quoted per token, each flag group is a list of tokens. */
export function block(shell: Shell, head: string[], flags: (string[] | false | null | undefined | "")[], tail: string[] = []): string {
  const groups = [...flags.filter((f): f is string[] => Array.isArray(f) && f.length > 0).map((f) => f.map((p) => q(shell, p)).join(" "))];
  const t = tail.map((p) => q(shell, p)).join(" ");
  const first = head.map((p) => q(shell, p)).join(" ");
  if (groups.length === 0 && !t) return first;
  return [first, ...groups, ...(t ? [t] : [])].join(CONT[shell]);
}
/** Shell comment lines. */
export const cmt = (...lines: string[]): string => lines.map((l) => `# ${l}`).join("\n");
/** A shebang (bash) or a header comment (PowerShell). */
export const head = (shell: Shell, title: string, os: string): string =>
  shell === "bash"
    ? `#!/usr/bin/env bash\n# ${title}\n# For: ${os}. Generated text: review it before you run it.\nset -euo pipefail`
    : `# ${title}\n# For: ${os}. Generated text: review it before you run it.\n$ErrorActionPreference = 'Stop'`;
/** A comment-only header for outputs that mix shell commands and YAML: nothing here is meant to be run as one script. */
export const doc = (_shell: Shell, title: string, os: string): string =>
  `# ${title}\n# For: ${os}.\n# Generated text: copy the parts you need. Shell commands and Compose (YAML) sections are separate; review before you run.`;
/** A prominent warning block (comment lines). */
export function warn(...lines: string[]): string {
  return ["# " + "=".repeat(70), ...lines.map((l) => `# WARNING: ${l}`), "# " + "=".repeat(70)].join("\n");
}
/** Section header comment. */
export const sec = (title: string): string => `\n# --- ${title}`;
export const pwdVar = (shell: Shell): string => (shell === "bash" ? '"$(pwd)"' : "${PWD}");
/** Joins non-empty blocks with a blank line. */
export const join = (...blocks: (string | false | null | undefined)[]): string => blocks.filter((b): b is string => !!b).join("\n\n");

// ------------------------------------------------------------------------------------------------- YAML text helpers
const YAML_RESERVED = /^(true|false|yes|no|on|off|null|~|y|n)$/i;
/** A YAML scalar that is safe to write unquoted, otherwise double-quoted (JSON strings are valid YAML). */
export function yq(s: string): string {
  if (s !== "" && /^[A-Za-z0-9_./@-]+(:[A-Za-z0-9_./@-]+)*$/.test(s) && /[A-Za-z]/.test(s) && !YAML_RESERVED.test(s)) return s;
  return JSON.stringify(s);
}
export const ind = (n: number): string => " ".repeat(n);

// ------------------------------------------------------------------------------------------------- bytes and durations
const SI = ["", "k", "m", "g", "t", "p", "e"];
/** Parses a Docker size: `1.5GiB`, `12MB`, `200kB`, `512m`, `0B`. IEC (KiB, MiB) use 1024; SI (kB, MB) use 1000; bare K/M/G use 1024 (as in `--memory`). */
export function parseBytes(raw: string): number | null {
  const m = /^\s*([0-9]+(?:\.[0-9]+)?)\s*([A-Za-z]*)\s*$/.exec(raw);
  if (!m) return null;
  const n = Number(m[1]);
  const u = m[2].toLowerCase();
  if (u === "" || u === "b") return n;
  const p = SI.indexOf(u[0]);
  if (p < 1) return null;
  const rest = u.slice(1);
  if (rest === "" || rest === "ib") return n * 1024 ** p;
  if (rest === "b") return n * 1000 ** p;
  return null;
}
export function fmtBytes(n: number, base: 1000 | 1024 = 1024): string {
  const names = base === 1024 ? ["B", "KiB", "MiB", "GiB", "TiB", "PiB"] : ["B", "kB", "MB", "GB", "TB", "PB"];
  let v = n;
  let i = 0;
  while (v >= base && i < names.length - 1) {
    v /= base;
    i += 1;
  }
  return `${i === 0 ? String(Math.round(v)) : (Math.round(v * 100) / 100).toString()} ${names[i]}`;
}
/** Go-style duration (`30s`, `1m30s`, `500ms`) in milliseconds; null when it does not parse. */
export function parseDuration(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  if (!/^(?:[0-9]+(?:\.[0-9]+)?(?:ns|us|µs|ms|s|m|h))+$/.test(s)) return null;
  const mult: Record<string, number> = { ns: 1e-6, us: 1e-3, µs: 1e-3, ms: 1, s: 1000, m: 60_000, h: 3_600_000 };
  let total = 0;
  for (const m of s.matchAll(/([0-9]+(?:\.[0-9]+)?)(ns|us|µs|ms|s|m|h)/g)) total += Number(m[1]) * mult[m[2]];
  return total;
}
export const pct = (a: number, b: number): number => (b > 0 ? Math.round((a / b) * 10_000) / 100 : 0);
export const round = (n: number, d = 2): number => Math.round(n * 10 ** d) / 10 ** d;

// ------------------------------------------------------------------------------------------------- docker table output
export interface Table {
  header: string[];
  rows: Record<string, string>[];
}
/** Parses the column-aligned output of `docker ps`, `docker images`, `docker stats --no-stream`, `docker system df`, `docker volume ls`, ... */
export function parseTable(text: string): Table {
  const rawLines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (rawLines.length === 0) fail("bNoData", { what: "table" });
  const headLine = rawLines[0].replace(/\s+$/, "");
  const tabbed = headLine.includes("\t");
  let header: string[];
  let offsets: number[] = [];
  if (tabbed) header = headLine.split("\t").map((h) => h.trim());
  else {
    header = [];
    for (const m of headLine.matchAll(/\S+(?: \S+)*/g)) {
      header.push(m[0]);
      offsets.push(m.index ?? 0);
    }
  }
  const rows: Record<string, string>[] = [];
  for (const l of rawLines.slice(1)) {
    const cells: string[] = [];
    if (tabbed) cells.push(...l.split("\t").map((c) => c.trim()));
    else {
      for (let i = 0; i < offsets.length; i += 1)
        cells.push(l.slice(offsets[i], i + 1 < offsets.length ? offsets[i + 1] : undefined).trim());
      // Columns that lost their alignment (copied from a web page) fall back to splitting on runs of two or more spaces.
      if (cells.filter(Boolean).length < Math.min(header.length, 2) || (offsets.length > 1 && l.length < offsets[offsets.length - 1])) {
        const alt = l.trim().split(/\s{2,}/);
        if (alt.length >= Math.min(header.length - 1, 2)) {
          cells.length = 0;
          cells.push(...alt);
        }
      }
    }
    const row: Record<string, string> = {};
    header.forEach((h, i) => {
      row[h] = cells[i] ?? "";
    });
    rows.push(row);
    if (rows.length > LIMITS.maxItems) fail("tooManyLines", { max: LIMITS.maxItems });
  }
  offsets = [];
  return { header, rows };
}
/** First value of a row whose header equals one of `names` (case-insensitive). */
export const cell = (row: Record<string, string>, ...names: string[]): string => {
  for (const k of Object.keys(row)) if (names.some((n) => n.toLowerCase() === k.toLowerCase())) return row[k];
  return "";
};

/** Truncated list for report arrays so a 100,000-row input cannot produce a giant result. */
export function top<T>(rows: T[], n = 500): { rows: T[]; truncated: boolean } {
  return { rows: rows.slice(0, n), truncated: rows.length > n };
}

export function sortBy<T>(rows: T[], key: (r: T) => number, desc = true): T[] {
  return [...rows].sort((a, b) => (desc ? key(b) - key(a) : key(a) - key(b)));
}
