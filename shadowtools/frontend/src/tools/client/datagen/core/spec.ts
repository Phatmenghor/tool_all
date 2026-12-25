/* One typed spec per tool: options, bilingual texts, two samples and the run function. Docs, seed, UI and tests all read it. */
import { Opts } from "../../shared/opts";
import { ClientToolError, FileOut, TextOut, type EngineResult, type ReportEngine } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { FORMAT_EXT, serialize, type Format, type Row } from "./format";
import type { Loc } from "./banks";
import { DEFAULT_ANCHOR, hasField, parseFieldSpec, SpecError, type FieldSpec } from "./fields";
import { rowGenerator } from "./rows";
import { Rng, seedOf } from "./rng";

export type Pair = readonly [en: string, kh: string];

export interface DgOption {
  name: string;
  type: "textarea" | "text" | "number" | "boolean" | "select";
  default?: string | number | boolean;
  min?: number;
  max?: number;
  options?: readonly { value: string; label?: string }[];
  desc?: Pair;
}
export type Sample = Record<string, string | number | boolean>;

export interface DgTool {
  nameKh: string;
  overview: Pair;
  use: Pair;
  limit: Pair;
  options: readonly DgOption[];
  /** True when the tool reads a text box (editor layout). */
  input?: boolean;
  /** True when the tool downloads a binary file (PNG, PDF, ZIP, ...). */
  file?: boolean;
  samples: readonly [Sample, Sample];
  related: readonly string[];
  refs: readonly string[];
  /** Printed after the guide: this tool outputs invented banking/health/personal records only. */
  synthetic?: boolean;
  run: (o: Opts, text: string) => EngineResult | Promise<EngineResult>;
}

export const LIMITS = { maxRows: 50_000, maxChars: 5_000_000 } as const;

/** Throws a translated user-facing error (`dataGen.errors.<key>`). */
export function fail(key: string, vars?: Record<string, string | number>): never {
  throw new ClientToolError(key.replace(/([A-Z])/g, "_$1").toUpperCase(), runtimeT(`dataGen.errors.${key}`, vars));
}

export const defineTool = (t: DgTool): DgTool => t;

export function toEngine(t: DgTool): ReportEngine {
  return ({ options, text }) => {
    const raw = text ?? "";
    if (raw.length > LIMITS.maxChars) fail("inputTooLarge", { limit: LIMITS.maxChars });
    return t.run(new Opts(options), raw || (typeof options.input === "string" ? options.input : ""));
  };
}

// ---- common option builders
export const sel = (name: string, values: readonly string[], def: string): DgOption => ({
  name,
  type: "select",
  default: def,
  options: values.map((value) => ({ value })),
});
export const countOpt = (def = 10, max: number = LIMITS.maxRows): DgOption => ({
  name: "count",
  type: "number",
  default: def,
  min: 1,
  max,
});
export const seedOpt: DgOption = { name: "seed", type: "text", default: "" };
export const localeOpt = (def: Loc = "en"): DgOption => sel("locale", ["en", "kh", "zh", "ja", "ko"], def);
export const TABLE_FORMATS = ["json", "jsonl", "csv", "tsv", "sql", "xml", "yaml", "toml", "markdown", "html", "xlsx"] as const;
export const formatOpt = (def = "json", values: readonly string[] = TABLE_FORMATS): DgOption => sel("format", values, def);
export const fieldsOpt = (def: string): DgOption => ({ name: "fields", type: "textarea", default: def });
export const tableOpt: DgOption = { name: "table", type: "text", default: "data" };
export const BASE_OPTIONS = (def: { count?: number; format?: string; locale?: Loc } = {}): DgOption[] => [
  countOpt(def.count ?? 10),
  seedOpt,
  localeOpt(def.locale ?? "en"),
  formatOpt(def.format ?? "json"),
];

/** Run context parsed from the common options. */
export interface Run {
  o: Opts;
  seed: string;
  rng: Rng;
  loc: Loc;
  count: number;
  anchor: number;
  format: string;
}

export function startRun(o: Opts, def: { count?: number; format?: string; locale?: Loc } = {}): Run {
  const seed = seedOf(o.str("seed", ""));
  const count = o.int("count", def.count ?? 10, 1, LIMITS.maxRows);
  const anchorRaw = o.str("anchor", "");
  const anchor = anchorRaw ? Date.parse(anchorRaw) : DEFAULT_ANCHOR;
  if (Number.isNaN(anchor)) fail("invalidDate", { value: anchorRaw ?? "" });
  return {
    o,
    seed,
    rng: new Rng(seed),
    loc: (o.str("locale", def.locale ?? "en", false, ["en", "kh", "zh", "ja", "ko"]) ?? "en") as Loc,
    count,
    anchor,
    format: o.str("format", def.format ?? "json") ?? "json",
  };
}

export function parseFields(raw: string): FieldSpec[] {
  let specs: FieldSpec[];
  try {
    specs = parseFieldSpec(raw);
  } catch (e) {
    if (e instanceof SpecError) fail("badField", { field: e.token });
    throw e;
  }
  if (!specs.length) fail("noFields");
  for (const s of specs) if (!hasField(s.type)) fail("unknownField", { field: s.type });
  return specs;
}

/** Generates `run.count` rows for the given field spec string. */
export function makeRows(run: Run, fields: string, loc: Loc = run.loc, init: Record<string, unknown> = {}): Row[] {
  const gen = rowGenerator(parseFields(fields), run.rng, loc, run.anchor, init);
  return Array.from({ length: run.count }, (_, i) => gen(i));
}

const xlsx = async (rows: readonly Row[], name: string): Promise<Blob> => {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(name.slice(0, 31) || "data");
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  ws.addRow(cols);
  for (const r of rows) ws.addRow(cols.map((c) => (typeof r[c] === "object" && r[c] !== null ? JSON.stringify(r[c]) : (r[c] ?? null))));
  ws.getRow(1).font = { bold: true };
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
};

/** Serializes rows in the chosen format; xlsx returns a real workbook file. */
export async function emit(rows: readonly Row[], run: Run, name: string, extra: Record<string, unknown> = {}): Promise<EngineResult> {
  const table = run.o.str("table", "") || name.replaceAll("-", "_");
  const meta = { seed: run.seed, rows: rows.length, ...extra };
  if (run.format === "xlsx") return new FileOut(await xlsx(rows, name), `${name}.xlsx`, meta);
  if (!Object.hasOwn(FORMAT_EXT, run.format)) fail("badFormat", { format: run.format });
  const [ext, mime] = FORMAT_EXT[run.format as Format];
  return new TextOut(
    serialize(rows, run.format as Format, { table, root: table, noHeader: !run.o.bool("header", true) }) + "\n",
    `${name}.${ext}`,
    mime,
    meta,
  );
}

export const text = (body: string, filename = "data.txt", meta: Record<string, unknown> = {}, mime = "text/plain") =>
  new TextOut(body.endsWith("\n") ? body : `${body}\n`, filename, mime, meta);
