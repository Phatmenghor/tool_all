/* One typed spec per tool: engine, options, bilingual texts and documentation samples. Docs, seed and tests all read it. */
import { Opts } from "../../shared/opts";
import { TextOut, type EngineResult, type ReportEngine } from "../../shared/report";
import { LIMITS, fail } from "./errors";
import { localizeIdResult } from "./kh-words";

export type Pair = readonly [en: string, kh: string];

export interface IdOption {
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

export interface IdTool {
  /** Khmer display name. */
  nameKh: string;
  /** What the tool does (EN, KH). */
  overview: Pair;
  /** When to use it. */
  use: Pair;
  /** Honest limit or security note specific to this tool (uniqueness, not an official registration, and so on). */
  limit: Pair;
  options: readonly IdOption[];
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

export const defineTool = (t: IdTool): IdTool => t;

/** Turns a spec into the ReportEngine the workspace runs. */
export function toEngine(t: IdTool): ReportEngine {
  return ({ options, text }) => {
    const raw = text || (typeof options.input === "string" ? options.input : "");
    if (raw.length > LIMITS.maxChars) fail("inputTooLarge", { limit: LIMITS.maxChars });
    const result = t.run(new Opts(options), raw);
    return result instanceof Promise ? result.then(localizeIdResult) : localizeIdResult(result);
  };
}

/** Plain text result helper. */
export const out = (text: string, filename = "ids.txt", meta: Record<string, unknown> = {}, mime = "text/plain") =>
  new TextOut(text.endsWith("\n") ? text : `${text}\n`, filename, mime, meta);

// ------------------------------------------------------------------------------------------------- common option builders
export const countOpt = (def = 1, max = LIMITS.maxItems): IdOption => ({ name: "count", type: "number", default: def, min: 1, max });
export const inputOpt = (required = true): IdOption => ({ name: "input", type: "textarea", required });
export const upperOpt: IdOption = { name: "uppercase", type: "boolean", default: false };
export const hyphensOpt: IdOption = { name: "hyphens", type: "boolean", default: true };
export const sel = (name: string, values: readonly string[], def: string): IdOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
});
