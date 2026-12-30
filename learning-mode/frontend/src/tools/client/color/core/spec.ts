/* Typed option specs, input readers and result helpers shared by every Color Tool. */
import { Opts } from "../../shared/opts";
import { ClientToolError, FileOut, TextOut, type EngineResult, type ReportData, type ReportEngine } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { localizeReport } from "./kh";
import { FORMAT_IDS, NAMED_HEX, bad, parseColor, tryParse, type Col, type FormatId, type FormatOptions, type GamutPolicy } from "./space";

export type ColorOption = {
  name: string;
  type: "textarea" | "text" | "number" | "boolean" | "select" | "color";
  default?: string | number | boolean;
  required?: boolean;
  min?: number;
  max?: number;
  rows?: number;
  options?: readonly { value: string; label?: string }[];
};

/** How a tool should be labelled in the UI and docs when its result is not an exact standard. */
export type ColorStatus = "exact" | "approximate" | "experimental";

export interface ColorTool {
  options: readonly ColorOption[];
  run: ReportEngine;
  /** Optional uploaded files (image tools, importers). */
  files?: { label: string; accept: string[]; min: number; max: number };
  /** Basic and advanced example options; the docs capture the engine output for both. */
  examples: readonly [Record<string, unknown>, Record<string, unknown>];
  /** Set for approximate or experimental results so the UI and docs say so. */
  status?: ColorStatus;
  /** Text shown with the status badge (the model, matrix or algorithm used). */
  statusNote?: string;
}

export const MAX_LIST = 5000;
export const MAX_TEXT = 200_000;

// ----------------------------------------------------------------------------------------------------------------- option builders

export const sel = (name: string, values: readonly string[], def: string): ColorOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
});
export const selL = (name: string, values: readonly { value: string; label: string }[], def: string): ColorOption => ({
  name,
  type: "select",
  default: def,
  options: values,
});
export const numOpt = (name: string, def: number, min: number, max: number): ColorOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
});
export const boolOpt = (name: string, def = false): ColorOption => ({ name, type: "boolean", default: def });
export const colorOpt = (name = "color", def = "#1e90ff", required = true): ColorOption => ({
  name,
  type: "color",
  default: def,
  required,
});
export const textOpt = (name: string, def = "", required = false): ColorOption => ({ name, type: "text", default: def, required });
export const listOpt = (name = "colors", rows = 6, required = true): ColorOption => ({ name, type: "textarea", required, rows });

export const precisionOpt = numOpt("precision", 2, 0, 6);
export const gamutOpt = sel("gamut", ["map", "clip"], "map");
export const upperOpt = boolOpt("uppercase", false);
export const modernOpt = boolOpt("modernSyntax", false);
export const seedOpt = textOpt("seed", "");
export const countOpt = (def = 8, max = 500) => numOpt("count", def, 1, max);
export const formatOpt = (name = "format", def: FormatId = "hex", omit: readonly FormatId[] = ["name"]): ColorOption =>
  sel(
    name,
    FORMAT_IDS.filter((f) => !omit.includes(f)),
    def,
  );

/** Reads the shared formatting options. */
export function formatOptions(o: Opts): Partial<FormatOptions> {
  return {
    precision: o.int("precision", 2, 0, 6),
    upper: o.bool("uppercase", false),
    modern: o.bool("modernSyntax", false),
    gamut: o.choice<GamutPolicy>("gamut", ["map", "clip"], "map"),
    whitePoint: o.choice<"d50" | "d65">("whitePoint", ["d50", "d65"], "d65"),
  };
}

// ----------------------------------------------------------------------------------------------------------------- tool constructors

/** Khmer report keys and text when the page shows Khmer (see kh.ts); file and text results keep their bytes. */
function localizeResult(r: EngineResult): EngineResult {
  if (r instanceof TextOut) return r;
  if (r instanceof FileOut) return r.summary ? new FileOut(r.blob, r.filename, localizeReport(r.summary), r.batchItems) : r;
  return localizeReport(r);
}

export const makeTool = (
  options: readonly ColorOption[],
  run: (o: Opts, input: { files: File[]; text: string }) => EngineResult | Promise<EngineResult>,
  examples: ColorTool["examples"],
  extra: Partial<Pick<ColorTool, "status" | "statusNote" | "files">> = {},
): ColorTool => ({
  options,
  examples,
  ...extra,
  run: ({ options: raw, files, text }) => {
    const r = run(new Opts(raw), { files: files ?? [], text });
    return r instanceof Promise ? r.then(localizeResult) : localizeResult(r);
  },
});

/** Reads one colour option (an empty value falls back to `def`). */
export function readColor(o: Opts, name = "color", label = "color", def: string | null = null, bare?: string): Col {
  const v = o.str(name, def, false, null, 400);
  return parseColor(v, label, bare);
}

/** Splits free text into colour tokens: one per line, `;`, or several on a line (hex, names, rgb()/hsl()/oklch() functions). */
export function splitColorText(text: string): string[] {
  if (text.includes("\u0000")) throw bad("INVALID_COLOR", runtimeT("colorTools.errors.invalid", { label: "input", value: "NUL byte" }));
  const out: string[] = [];
  for (const rawLine of text.split(/[\n\r;]+/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (tryParse(line, undefined)) {
      out.push(line);
      continue;
    }
    const toks = line.match(/#[0-9a-fA-F]{3,8}\b|[a-zA-Z-]+\([^()]*\)|(?<![\w.])[0-9a-fA-F]{6}(?!\w|\.\d)|[A-Za-z]+/g);
    if (!toks) {
      out.push(line);
      continue;
    }
    out.push(...toks);
  }
  return out;
}

export interface ParsedList {
  colors: Col[];
  sources: string[];
}

/** Reads a list of colours; throws on the first invalid entry (quoting it) unless `skipInvalid`. */
export function readColorList(o: Opts, name = "colors", min = 1, max = MAX_LIST, bare?: string, skipInvalid = false): ParsedList {
  const text = o.str(name, "", false, null, MAX_TEXT) ?? "";
  const tokens = splitColorText(text);
  const colors: Col[] = [];
  const sources: string[] = [];
  for (const t of tokens) {
    const c = tryParse(t, bare);
    if (!c) {
      if (skipInvalid) continue;
      throw bad("INVALID_COLOR", runtimeT("colorTools.errors.invalid", { label: name, value: t.slice(0, 40) }));
    }
    colors.push(c);
    sources.push(t);
    if (colors.length > max) throw bad("TOO_MANY_COLORS", runtimeT("colorTools.errors.tooMany", { max }));
  }
  if (colors.length < min) throw bad("TOO_FEW_COLORS", runtimeT("colorTools.errors.tooFew", { min }));
  return { colors, sources };
}

// ----------------------------------------------------------------------------------------------------------------- results

export const textOut = (text: string, filename: string, mime = "text/plain", meta: ReportData = {}) =>
  new TextOut(text, filename, mime, meta);

export interface SwatchItem {
  hex: string;
  label?: string;
}

/** Safe slug for output file names. */
export const fileSlug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "colors";

export const isNamedColor = (s: string) => s.toLowerCase() in NAMED_HEX;

/** A tiny deterministic PRNG (mulberry32) so a seed always gives the same colours. */
export function rng(seedText: string): () => number {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = (h ^ (h >>> 16)) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeded generator when a seed is given, otherwise the browser's cryptographic random source. */
export function randomSource(seed: string | null): { next: () => number; seeded: boolean } {
  if (seed) return { next: rng(seed), seeded: true };
  return {
    seeded: false,
    next: () => {
      const buf = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buf);
      return buf[0] / 4294967296;
    },
  };
}

export function fail(code: string, key: string, vars?: Record<string, string | number>): never {
  throw new ClientToolError(code, runtimeT(key, vars));
}
