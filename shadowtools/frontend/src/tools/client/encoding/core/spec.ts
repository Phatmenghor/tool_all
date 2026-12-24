/* Typed option specs, tool definition shape and reusable engine builders for every Encoding & Decoding tool. */
import { Opts } from "../../shared/opts";
import { FileOut, TextOut, type EngineResult, type ReportEngine } from "../../shared/report";
import type { ClientToolInput } from "@/tools/types";
import { LIMITS, checkChars } from "./bytes";
import { ERR, fail, type Pair } from "./errors";

export type { Pair } from "./errors";

export type EncOption = {
  name: string;
  type: "textarea" | "text" | "number" | "boolean" | "select";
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

/** One documented example: text goes to the `input` option; `file` is a small embedded file for file tools. */
export interface EncSample {
  input?: string;
  options?: Record<string, unknown>;
  file?: { name: string; type?: string; base64: string };
}

export interface EncTool {
  /** Khmer display name (the English name comes from docs/encoding-tools-manifest.json). */
  nameKh: string;
  /** Overview shown in the docs and used as the short description in the seed: [EN, KH], 1-2 sentences. */
  desc: Pair;
  /** When to reach for this tool (distinct from every other tool): [EN, KH]. */
  use: Pair;
  options: readonly EncOption[];
  files?: { label: string; accept: string[]; min: number; max: number };
  /** Basic and advanced example (both are executed by tests and captured into the docs). */
  samples: readonly [EncSample, EncSample];
  /** Honest per-tool limits (shown in the docs under Limitations). */
  limits?: Pair;
  /** Workspace hints: syntax tint of the input and output editors (default plain text). */
  ui?: {
    inputLanguage?: "json" | "yaml" | "sql" | "csv" | "html" | "markdown" | "typescript" | "code" | "text";
    outputLanguage?: "json" | "yaml" | "sql" | "csv" | "html" | "markdown" | "typescript" | "code" | "text";
  };
  run: ReportEngine;
}

export const inputOpt: EncOption = { name: "input", type: "textarea", required: true };

/** Main text of a run: the editor text, or the `input` option. Rejects NUL-free violations and oversize input. */
export function readText(input: ClientToolInput, name = "input", required = true): string {
  const raw = input.text || (typeof input.options[name] === "string" ? (input.options[name] as string) : "");
  checkChars(raw);
  if (required && raw === "") fail("EMPTY_INPUT", ERR.empty);
  return raw;
}

/** Builds a text-in tool: `run(text, opts)`; files are ignored. */
export function textTool(
  meta: Omit<EncTool, "run" | "options"> & { options?: readonly EncOption[]; optional?: boolean },
  run: (text: string, opts: Opts, input: ClientToolInput) => EngineResult | Promise<EngineResult>,
): EncTool {
  const { options = [], optional, ...rest } = meta;
  return {
    ...rest,
    options: [{ ...inputOpt, required: !optional }, ...options],
    run: (input) => run(readText(input, "input", !optional), new Opts(input.options), input),
  };
}

/** Builds a form-only tool (no main text): `run(opts)`. */
export function formTool(
  meta: Omit<EncTool, "run" | "options"> & { options: readonly EncOption[] },
  run: (opts: Opts) => EngineResult | Promise<EngineResult>,
): EncTool {
  return { ...meta, run: (input) => run(new Opts(input.options)) };
}

/** Builds a file-in tool: reads the first file (size-capped) and hands the bytes over. */
export function fileTool(
  meta: Omit<EncTool, "run" | "files"> & { files?: EncTool["files"] },
  run: (bytes: Uint8Array, file: File, opts: Opts, input: ClientToolInput) => EngineResult | Promise<EngineResult>,
): EncTool {
  const files = meta.files ?? { label: "File", accept: ["*"], min: 1, max: 1 };
  return {
    ...meta,
    files,
    run: async (input) => {
      const file = input.files?.[0];
      if (!file) return fail("FILE_MISSING", ERR.fileMissing);
      if (file.size > LIMITS.fileBytes) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "16 MiB" });
      const bytes = new Uint8Array(await file.arrayBuffer());
      return run(bytes, file, new Opts(input.options), input);
    },
  };
}

/** Bytes result helper: a downloadable binary file. */
export const binaryOut = (bytes: Uint8Array, filename: string, type: string, summary: Record<string, unknown> = {}): FileOut =>
  new FileOut(new Blob([bytes as BlobPart], { type }), filename, summary);

export const textOut = (text: string, filename = "result.txt", meta: Record<string, unknown> = {}, mime = "text/plain"): TextOut =>
  new TextOut(text, filename, mime, meta);

/** Option shortcuts. */
export const sel = (name: string, values: readonly string[], def: string, desc?: Pair): EncOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
  ...(desc ? { desc } : {}),
});
export const bool = (name: string, def = false, desc?: Pair): EncOption => ({
  name,
  type: "boolean",
  default: def,
  ...(desc ? { desc } : {}),
});
export const num = (name: string, def: number, min: number, max: number, desc?: Pair): EncOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
  ...(desc ? { desc } : {}),
});
export const str = (name: string, def = "", desc?: Pair): EncOption => ({ name, type: "text", default: def, ...(desc ? { desc } : {}) });
export const area = (name: string, required = false, desc?: Pair): EncOption => ({
  name,
  type: "textarea",
  required,
  ...(desc ? { desc } : {}),
});
