/* One typed spec per tool: engine, options, bilingual texts and documentation samples. Docs, seed and tests all read it. */
import { Opts } from "../../shared/opts";
import { FileOut, TextOut, type EngineResult, type ReportEngine } from "../../shared/report";
import { khDeep, khText } from "./kh-lines";
import { LIMITS, fail } from "./errors";

export type Pair = readonly [en: string, kh: string];

export interface CronOption {
  name: string;
  type: "textarea" | "text" | "number" | "boolean" | "password" | "select";
  default?: string | number | boolean;
  required?: boolean;
  min?: number;
  max?: number;
  options?: readonly { value: string; label?: string }[];
  /** Bilingual description; optional when `core/fields.ts` already knows the option name. */
  desc?: Pair;
}

/** A documentation sample: `input` is the text box content, every other key is an option value. */
export type Sample = Record<string, string | number | boolean>;

export interface CronTool {
  /** Khmer display name. */
  nameKh: string;
  /** What the tool does (EN, KH). */
  overview: Pair;
  /** When to use it. */
  use: Pair;
  /** Honest limit or security note specific to this tool (uniqueness, not an official registration, and so on). */
  limit: Pair;
  options: readonly CronOption[];
  /** True when the tool reads a text box (editor layout); false for pure form generators and calculators. */
  input?: boolean;
  /** Basic and advanced documentation samples. */
  samples: readonly [Sample, Sample];
  /** Slugs of related tools (all must exist). */
  related: readonly string[];
  /** Keys of `LINKS` shown as official references. */
  refs: readonly string[];
  /** True when the documented output depends on clock/random and is captured with the deterministic env. */
  volatile?: boolean;
  /** Optional shell or script that independently verifies the result. */
  verify?: string;
  /** True when a tool may carry user-pasted secrets (sensitive: never stored in history). */
  sensitive?: boolean;
  run: (o: Opts, text: string) => EngineResult | Promise<EngineResult>;
}

export const defineTool = (t: CronTool): CronTool => t;

/** Turns a spec into the ReportEngine the workspace runs. */
export function toEngine(t: CronTool): ReportEngine {
  return ({ options, text, signal, onProgress }) => {
    const raw = text || (typeof options.input === "string" ? options.input : "");
    if (raw.length > LIMITS.maxChars) fail("inputTooLarge", { limit: LIMITS.maxChars });
    // Long runs may read the abort signal and the progress callback from the options (o.raw._signal, o.raw._progress).
    const ctx: Record<string, unknown> = { ...options, _signal: signal };
    if (onProgress)
      ctx._progress = (done: number, total: number, detail: string) => onProgress(total > 0 ? Math.round((done / total) * 100) : 0, detail);
    const result = t.run(new Opts(ctx), raw);
    if (typeof document === "undefined" || document.documentElement.lang !== "km") return result;
    return result instanceof Promise ? result.then(localize) : localize(result);
  };
}

/** Khmer pages: translate the known explanatory lines of a result (see kh-lines.ts). */
function localize(r: EngineResult): EngineResult {
  if (r instanceof FileOut) return r;
  if (r instanceof TextOut) return new TextOut(khText(r.text), r.filename, r.mime, khDeep(r.meta), r.batchItems);
  return khDeep(r);
}

/** Plain text result helper. */
export const out = (text: string, filename = "cron.txt", meta: Record<string, unknown> = {}, mime = "text/plain") =>
  new TextOut(text.endsWith("\n") ? text : `${text}\n`, filename, mime, meta);

// ------------------------------------------------------------------------------------------------- common option builders
export const countOpt = (def = 1, max = LIMITS.maxItems): CronOption => ({ name: "count", type: "number", default: def, min: 1, max });
export const inputOpt = (required = true): CronOption => ({ name: "input", type: "textarea", required });
export const sel = (name: string, values: readonly string[], def: string): CronOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
});
