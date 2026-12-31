/* API Tools: typed option specs, the ApiTool definition shape, bilingual errors and reusable engine builders. */
import { Opts } from "../../shared/opts";
import { ClientToolError, TextOut, type EngineResult, type ReportEngine } from "../../shared/report";

/** A bilingual string pair: [English, Khmer]. */
export type Pair = readonly [en: string, kh: string];

export type ApiOption = {
  name: string;
  type: "textarea" | "text" | "number" | "boolean" | "password" | "select";
  default?: string | number | boolean;
  required?: boolean;
  min?: number;
  max?: number;
  options?: readonly { value: string; label?: string }[];
  /** Field description (EN, KH). Optional when the name is in the shared dictionary (core/fields.ts). */
  desc?: Pair;
  /** Field label (EN, KH). Optional: derived from the name. */
  label?: Pair;
};

/** One documented example. The text goes to the `input` option; both samples are executed by tests and captured into the docs. */
export interface ApiSample {
  input?: string;
  options?: Record<string, unknown>;
}

export type ApiCodeLang = "json" | "yaml" | "sql" | "csv" | "html" | "markdown" | "typescript" | "code" | "text" | "xml" | "bash";

/** What a tool is, used by the docs generator, the screen layout and the safety notices. */
export type ApiKind =
  | "builder" /* form -> generated request/config/text */
  | "parser" /* text -> structured report */
  | "validator"
  | "formatter"
  | "comparison"
  | "converter"
  | "generator" /* code / config / test / doc generator */
  | "calculator"
  | "analyzer"
  | "network" /* sends a request from the browser (fetch / WebSocket / EventSource) */
  | "inspector" /* honest local inspector / simulator for something a browser cannot host or receive */
  | "reference";

export interface ApiTool {
  /** Khmer display name (the English name comes from docs/api-tools-manifest.json). */
  nameKh: string;
  /** Overview shown in the docs and used as the short description in the seed: [EN, KH], 1-2 sentences. */
  desc: Pair;
  /** When to reach for this tool (distinct from every other tool): [EN, KH]. */
  use: Pair;
  kind: ApiKind;
  options: readonly ApiOption[];
  /** Basic and advanced example (both are executed by tests and captured into the docs). Network tools must use `dryRun: true`. */
  samples: readonly [ApiSample, ApiSample];
  /** Honest per-tool limits (shown in the docs under Limitations). */
  limits?: Pair;
  /** True when the tool handles tokens, keys, passwords, secrets or request bodies: no history, no share link. Derived for network and auth tools. */
  sensitive?: boolean;
  /** Slugs of related tools. */
  related?: readonly string[];
  /** Workspace hints: syntax tint of the input and output editors. */
  ui?: { inputLanguage?: ApiCodeLang; outputLanguage?: ApiCodeLang };
  /** Tool-specific extra bullets for best practices / security (EN, KH). */
  tips?: readonly Pair[];
  /** Tool-specific error rows (problem, cause, fix) in addition to the family defaults. */
  errors?: readonly { problem: Pair; cause: Pair; fix: Pair }[];
  /** Tool-specific official links. */
  links?: readonly { label: Pair; url: string }[];
  /** The command line that proves the output works (for example `curl --version`). */
  verify?: { label: Pair; command: string };
  run: ReportEngine;
}

/** True when the page shows Khmer (the root layout sets <html lang="km">). */
export function isKhmer(): boolean {
  return typeof document !== "undefined" && document.documentElement.lang === "km";
}
export const pick = (pair: Pair): string => (isKhmer() ? pair[1] : pair[0]);

/** Fills `{name}` placeholders. */
export function fmt(template: string, vars?: Record<string, string | number | bigint | boolean | null | undefined>): string {
  return vars ? template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? "")) : template;
}

/** A user-facing problem with the input, in the page language: `fail("INVALID_INPUT", ["Bad {x}", "..."], { x })`. */
export function fail(code: string, message: Pair, vars?: Record<string, string | number | bigint | boolean | null | undefined>): never {
  throw new ClientToolError(code, fmt(pick(message), vars));
}

/** Frequently used errors. */
export const ERR = {
  empty: ["Enter some input first.", "សូមបញ្ចូលទិន្នន័យជាមុនសិន។"],
  tooLarge: ["The input is larger than the safe limit of {limit}.", "ទិន្នន័យធំជាងដែនកំណត់សុវត្ថិភាព {limit}។"],
  badInput: ["Invalid input: {detail}.", "ទិន្នន័យមិនត្រឹមត្រូវ៖ {detail}។"],
  badJson: ["The input is not valid JSON: {detail}.", "ទិន្នន័យមិនមែនជា JSON ត្រឹមត្រូវទេ៖ {detail}។"],
  badUrl: ["The URL is not valid: {detail}.", "URL មិនត្រឹមត្រូវ៖ {detail}។"],
  unsupported: ["{what} is not supported in this browser.", "កម្មវិធីរុករកនេះមិនគាំទ្រ {what} ទេ។"],
} as const satisfies Record<string, Pair>;

/** Hard limits that protect the browser tab and the target servers. */
export const LIMITS = {
  inputChars: 2_000_000,
  responseBytes: 5_000_000,
  maxRequestsPerRun: 25,
  maxConcurrency: 4,
  timeoutMs: 30_000,
} as const;

export const inputOpt: ApiOption = { name: "input", type: "textarea", required: true };
export const otherOpt: ApiOption = { name: "other", type: "textarea", required: true };

/** Reads the text of the tool: the editor text, else the `input` option; rejects NUL bytes and huge input. */
export function textOf(text: string, opts: Opts, name = "input", required = true): string {
  const raw = text || opts.str(name, "", false, null, LIMITS.inputChars) || "";
  if (raw.length > LIMITS.inputChars) fail("TOO_LARGE", ERR.tooLarge, { limit: String(LIMITS.inputChars) });
  if (raw.includes("\u0000")) fail("INVALID_INPUT", ERR.badInput, { detail: "NUL byte" });
  if (required && !raw.trim()) fail("MISSING_INPUT", ERR.empty);
  return raw;
}

/** Plain-text result with a filename and MIME type; scalar `meta` values show as stats. */
export function out(text: string, filename: string, mime = "text/plain", meta: Record<string, unknown> = {}): TextOut {
  return new TextOut(text, filename, mime, meta);
}
export const jsonOut = (value: unknown, filename = "result.json", meta: Record<string, unknown> = {}): TextOut =>
  out(JSON.stringify(value, null, 2) + "\n", filename, "application/json", meta);

/** Text-input engine: `run(text, opts)` where `text` is the editor text or `options.input`. */
export function fromText(run: (text: string, opts: Opts) => EngineResult | Promise<EngineResult>, required = true): ReportEngine {
  return ({ options, text }) => {
    const opts = new Opts(options);
    return run(textOf(text, opts, "input", required), opts);
  };
}

/** Form-driven engine (generators, calculators, simulators). */
export function fromForm(run: (opts: Opts) => EngineResult | Promise<EngineResult>): ReportEngine {
  return ({ options }) => run(new Opts(options));
}

/** Engine with both the editor text (optional by default) and the options. */
export function fromBoth(run: (text: string, opts: Opts) => EngineResult | Promise<EngineResult>, required = false): ReportEngine {
  return ({ options, text }) => {
    const opts = new Opts(options);
    return run(textOf(text, opts, "input", required), opts);
  };
}

/** Parses JSON with a bilingual error. */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    return fail("INVALID_JSON", ERR.badJson, { detail: e instanceof Error ? e.message : String(e) });
  }
}

/** Comma / newline separated list, trimmed, empty items dropped. */
export function splitList(raw: string | null | undefined): string[] {
  return (raw ?? "")
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Declares a tool (identity, for type checking). */
export const defineTool = (t: ApiTool): ApiTool => t;
export type ApiToolMap = Record<string, ApiTool>;

/** Option helpers. */
export const selectOpt = (name: string, values: readonly string[], def: string, desc?: Pair): ApiOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  ...(desc ? { desc } : {}),
});
export const boolOpt = (name: string, def = false, desc?: Pair): ApiOption => ({
  name,
  type: "boolean",
  default: def,
  ...(desc ? { desc } : {}),
});
export const textOpt = (name: string, def = "", desc?: Pair): ApiOption => ({
  name,
  type: "text",
  default: def,
  ...(desc ? { desc } : {}),
});
export const numOpt = (name: string, def: number, min?: number, max?: number, desc?: Pair): ApiOption => ({
  name,
  type: "number",
  default: def,
  ...(min !== undefined ? { min } : {}),
  ...(max !== undefined ? { max } : {}),
  ...(desc ? { desc } : {}),
});
export const areaOpt = (name: string, def = "", desc?: Pair, required = false): ApiOption => ({
  name,
  type: "textarea",
  default: def,
  required,
  ...(desc ? { desc } : {}),
});

export { ClientToolError, TextOut };
