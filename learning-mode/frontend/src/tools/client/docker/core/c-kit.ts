/* Shared helpers of the deployment, CI/CD, Swarm, application, installation, troubleshooting and reference tools (agent C). */
import { Opts } from "../../shared/opts";
import { runtimeT } from "@/i18n/runtime";
import { LIMITS, fail } from "./errors";
import { defineTool, type DockerOption, type DockerTool, type Pair, type Sample } from "./spec";

export type { Pair, Sample, DockerOption, DockerTool };

/** True when the page shows Khmer. */
export const isKh = (): boolean => typeof document !== "undefined" && document.documentElement.lang === "km";
/** The text of a bilingual pair in the page language. */
export const pick = (p: Pair): string => (isKh() ? p[1] : p[0]);
/** Translated user error with a short technical detail. */
export const invalid = (detail: string): never => fail("cInvalid", { detail });
export const t = runtimeT;

// ------------------------------------------------------------------------------------------------- option builders
export const tx = (name: string, def: string, en: string, kh: string): DockerOption => ({
  name,
  type: "text",
  default: def,
  desc: [en, kh],
});
export const ta = (name: string, en: string, kh: string, def = "", required = false): DockerOption => ({
  name,
  type: "textarea",
  default: def,
  required,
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
/** The text box option with a tool specific description. */
export const inputD = (en: string, kh: string, required = true): DockerOption => ({
  name: "input",
  type: "textarea",
  required,
  desc: [en, kh],
});

export const SHELLS = ["bash", "powershell"] as const;
export const shellOpt = se(
  "shell",
  SHELLS,
  "bash",
  "Script language: bash (Linux, macOS, WSL, Git Bash) or PowerShell (Windows, or pwsh anywhere).",
  "ភាសាស្គ្រីប៖ bash (Linux macOS WSL Git Bash) ឬ PowerShell (Windows ឬ pwsh គ្រប់ទីកន្លែង)។",
);

// ------------------------------------------------------------------------------------------------- input safety
const CONTROL = /[\u0000-\u001f\u007f]/;

/** One value per non-empty line, hostile-input safe. */
export function lines(text: string, max: number = LIMITS.maxItems, required = true): string[] {
  if (text.includes("\0")) invalid("NUL");
  const out: string[] = [];
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const s = raw.trim();
    if (!s) continue;
    if (s.length > LIMITS.maxLine) fail("cLineTooLong", { max: LIMITS.maxLine });
    out.push(s);
    if (out.length > max) fail("cTooMany", { max });
  }
  if (required && out.length === 0) fail("cEmpty");
  return out;
}

/** Rejects NUL, long lines and too many lines in a pasted document; returns the lines untrimmed. */
export function docLines(text: string, required = true): string[] {
  if (text.includes("\0")) invalid("NUL");
  if (required && !text.trim()) fail("cEmpty");
  const all = text.split(/\r\n|\r|\n/);
  if (all.length > LIMITS.maxItems) fail("cTooMany", { max: LIMITS.maxItems });
  for (const l of all) if (l.length > 100_000) fail("cLineTooLong", { max: 100_000 });
  return all;
}

/** A Docker image reference that is safe to put in a shell: letters, digits and . _ - / : @ only. */
export function image(value: string, what = "image"): string {
  const s = value.trim();
  if (!s || s.length > 255 || !/^[A-Za-z0-9][A-Za-z0-9._/:@-]*$/.test(s) || s.includes("//") || s.includes(".."))
    invalid(`${what}: ${s.slice(0, 60)}`);
  return s;
}
/** Container, service, volume, network, project or file stem name. */
export function ident(value: string, what = "name"): string {
  const s = value.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(s)) invalid(`${what}: ${s.slice(0, 60)}`);
  return s;
}
/** Linux/Windows path or relative file path that cannot break out of a quoted shell word (no control characters, no quotes). */
export function path(value: string, what = "path"): string {
  const s = value.trim();
  if (!s || s.length > 400 || CONTROL.test(s) || /["'`$]/.test(s)) invalid(`${what}: ${s.slice(0, 60)}`);
  return s;
}
export function port(value: number, what = "port"): number {
  if (!Number.isInteger(value) || value < 1 || value > 65535) invalid(`${what}: ${value}`);
  return value;
}
/** Host name, IPv4 or IPv6 literal. */
export function host(value: string, what = "host"): string {
  const s = value.trim();
  if (!/^[A-Za-z0-9._:-]{1,253}$/.test(s) || s.includes("..")) invalid(`${what}: ${s.slice(0, 60)}`);
  return s;
}
/** Single-line free text (labels, descriptions): control characters and newlines are rejected. */
export function oneLine(value: string, what = "value", max = 300): string {
  const s = value.trim();
  if (CONTROL.test(s) || s.length > max) invalid(`${what}`);
  return s;
}
/** Key=value token such as an environment variable name. */
export function envName(value: string): string {
  const s = value.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(s)) invalid(`variable: ${s.slice(0, 60)}`);
  return s;
}

/** Splits a comma or line separated option into non-empty items. */
export function items(value: string, max = 200): string[] {
  const out = value
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (out.length > max) fail("cTooMany", { max });
  return out;
}

// ------------------------------------------------------------------------------------------------- redaction
const SECRET_PATTERNS: [RegExp, string][] = [
  [/(\b[a-z][a-z0-9+.-]*:\/\/)([^\s/@:]+):([^\s/@]+)@/gi, "$1$2:***@"],
  [/(authorization:\s*(?:bearer|basic)\s+)\S+/gi, "$1***"],
  [/\b(bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi, "$1***"],
  [
    /((?:password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|credential)[A-Za-z0-9_]*\s*[=:]\s*)("[^"]*"|'[^']*'|\S+)/gi,
    "$1***",
  ],
  [/(--password(?:=|\s+))\S+/gi, "$1***"],
  [/(\s-p\s+)(?!\d+:\d)\S+(?=.*docker\s+login|.*login)/gi, "$1***"],
  [/\b(AKIA|ASIA)[A-Z0-9]{16}\b/g, "AKIA****************"],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, "gh*_********"],
  [/\bglpat-[A-Za-z0-9_-]{10,}\b/g, "glpat-********"],
  [/\bdckr_pat_[A-Za-z0-9_-]{10,}\b/g, "dckr_pat_********"],
  [
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
    "-----BEGIN PRIVATE KEY----- *** -----END PRIVATE KEY-----",
  ],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\b/g, "eyJ***.***.***"],
];
/** Masks credentials in a pasted line before it is quoted in a report. */
export function redact(s: string): string {
  let r = s;
  for (const [re, to] of SECRET_PATTERNS) r = r.replace(re, to);
  return r;
}

// ------------------------------------------------------------------------------------------------- tool definition
export interface Def {
  kh: string;
  ov: Pair;
  use: Pair;
  limit: Pair;
  options?: readonly DockerOption[];
  samples: readonly [Sample, Sample];
  related?: readonly string[];
  refs: readonly string[];
  input?: boolean;
  volatile?: boolean;
  sensitive?: boolean;
  verify?: string;
  run: DockerTool["run"];
}

/** Option defaults fill the options a caller left out (the workspace does the same in the UI). */
const withDefaults = (options: readonly DockerOption[], raw: Record<string, unknown>): Opts => {
  const merged: Record<string, unknown> = {};
  for (const o of options) if (o.default !== undefined) merged[o.name] = o.default;
  for (const [k, v] of Object.entries(raw)) if (v !== undefined) merged[k] = v;
  return new Opts(merged);
};

export const tool = (d: Def): DockerTool =>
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

/** Honest-limit sentences shared by many tools. */
export const LIM = {
  generated: [
    "The output is generated from your options and never run by this page. Review it and run it yourself on your own machine; it was not tested against your Docker version, distribution or network.",
    "លទ្ធផលត្រូវបានបង្កើតពីជម្រើសរបស់អ្នក ហើយទំព័រនេះមិនដំណើរការវាទេ។ សូមពិនិត្យ ហើយដំណើរការដោយខ្លួនឯងលើម៉ាស៊ីនរបស់អ្នក វាមិនត្រូវបានសាកល្បងនឹងកំណែ Docker ការចែកចាយ ឬបណ្តាញរបស់អ្នកទេ។",
  ],
  pasted: [
    "Only the pasted text is analysed, in this browser tab: no Docker daemon, registry or host is contacted. It matches well-known patterns, so a clean result does not prove the problem is absent.",
    "មានតែអត្ថបទដែលបានបិទភ្ជាប់ប៉ុណ្ណោះត្រូវបានវិភាគក្នុងផ្ទាំងកម្មវិធីរុករកនេះ៖ គ្មាន Docker daemon registry ឬម៉ាស៊ីនណាត្រូវបានទាក់ទងទេ។ វាផ្គូផ្គងលំនាំដែលស្គាល់ ដូច្នេះលទ្ធផលស្អាតមិនបញ្ជាក់ថាគ្មានបញ្ហាទេ។",
  ],
  secrets: [
    "Credentials are never written into the output: scripts read them from an environment variable or standard input.",
    "ព័ត៌មានសម្ងាត់មិនត្រូវបានសរសេរចូលក្នុងលទ្ធផលទេ៖ ស្គ្រីបអានវាពីអថេរបរិស្ថាន ឬ standard input។",
  ],
  destructive: [
    "The commands that remove things are never run by this page and carry no force flag unless you tick the option; run the read-only preview first.",
    "ពាក្យបញ្ជាដែលលុបអ្វីមួយមិនត្រូវបានដំណើរការដោយទំព័រនេះទេ ហើយគ្មានទង់ force លុះត្រាតែអ្នកធីកជម្រើស៖ ដំណើរការការមើលជាមុនដែលអានតែប៉ុណ្ណោះជាមុនសិន។",
  ],
} as const satisfies Record<string, Pair>;

/** Joins limit sentences: the tool's own first, then shared ones. */
export const lim = (en: string, kh: string, ...shared: (keyof typeof LIM)[]): Pair => [
  [en, ...shared.map((k) => LIM[k][0])].join(" "),
  [kh, ...shared.map((k) => LIM[k][1])].join(" "),
];
