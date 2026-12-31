/* Builders that turn a short config into a full tool Body (options + samples + run) so hundreds of tools share a few engines. */
import type { Opts } from "../../shared/opts";
import type { EngineResult } from "../../shared/report";
import type { Loc } from "../core/banks";
import { FORMAT_EXT, serialize, type Format, type Row } from "../core/format";
import { rowGenerator } from "../core/rows";
import {
  BASE_OPTIONS,
  TABLE_FORMATS,
  countOpt,
  emit,
  fail,
  fieldsOpt,
  formatOpt,
  localeOpt,
  makeRows,
  parseFields,
  seedOpt,
  sel,
  startRun,
  tableOpt,
  text,
  type DgOption,
  type DgTool,
  type Pair,
  type Run,
  type Sample,
} from "../core/spec";
import { TextOut } from "../../shared/report";

/** A tool before the family fills in the Khmer name and the group-template texts. */
export type Body = Omit<DgTool, "nameKh" | "overview" | "use" | "limit"> & { overview?: Pair; use?: Pair; limit?: Pair; what?: Pair };

const defaultSamples = (extra: Sample = {}, noLocale = false): readonly [Sample, Sample] => [
  { count: 3, seed: "demo", format: "json", ...extra },
  noLocale ? { count: 5, seed: "second", format: "csv", ...extra } : { count: 5, seed: "khmer", locale: "kh", format: "csv", ...extra },
];

/** Tools that restrict the allowed formats (for example CSV only) must not ship samples asking for another one. */
const allowedFormats = (
  samples: readonly [Sample, Sample],
  formats: readonly string[] | undefined,
  fallback: string | undefined,
): readonly [Sample, Sample] => {
  if (!formats?.length) return samples;
  const pick = (s: Sample): Sample =>
    typeof s.format === "string" && !formats.includes(s.format) ? { ...s, format: fallback ?? formats[0] } : s;
  return [pick(samples[0]), pick(samples[1])];
};

export interface RecCfg {
  fields: string;
  count?: number;
  format?: string;
  locale?: Loc;
  /** Extra options (after the common ones). */
  extra?: DgOption[];
  /** Hide the editable fields option (fixed shape). */
  fixed?: boolean;
  related?: string[];
  refs?: string[];
  synthetic?: boolean;
  what?: Pair;
  overview?: Pair;
  samples?: readonly [Sample, Sample];
  /** Post-process rows (row index known) before serialisation. */
  post?: (rows: Row[], run: Run) => Row[];
  /** Initial per-row memory (for example a forced gender). */
  init?: (o: Opts) => Record<string, unknown>;
  /** Allowed formats (default: all table formats). */
  formats?: readonly string[];
  /** Fix the locale (hides the locale option). */
  forceLoc?: Loc;
  /** Drop the SQL table-name option (for calculators whose output is never SQL). */
  hideTable?: boolean;
  name?: string;
}

/** A record generator: configurable fields, count, seed, locale, and every table format. */
export function records(c: RecCfg): Body {
  return {
    options: [
      ...BASE_OPTIONS({ count: c.count ?? 10, format: c.format ?? "json", locale: c.locale ?? "en" })
        .filter((x) => !(c.forceLoc && x.name === "locale"))
        .map((x) => (c.formats && x.name === "format" ? formatOpt(c.format ?? c.formats[0], c.formats) : x)),
      ...(c.fixed ? [] : [fieldsOpt(c.fields)]),
      ...(c.hideTable ? [] : [tableOpt]),
      ...(c.extra ?? []),
    ],
    samples: c.samples ?? allowedFormats(defaultSamples(c.fixed ? {} : { fields: c.fields }, Boolean(c.forceLoc)), c.formats, c.format),
    related: c.related ?? [],
    refs: c.refs ?? ["faker"],
    synthetic: c.synthetic,
    what: c.what,
    overview: c.overview,
    run: async (o) => {
      const run = startRun(o, { count: c.count, format: c.format, locale: c.locale });
      if (c.forceLoc) run.loc = c.forceLoc;
      const spec = parseFields(c.fixed ? c.fields : (o.str("fields", c.fields) ?? c.fields));
      const gen = rowGenerator(spec, run.rng, run.loc, run.anchor, c.init?.(o));
      let rows = Array.from({ length: run.count }, (_, i) => gen(i));
      if (c.post) rows = c.post(rows, run);
      return emit(rows, run, c.name ?? "data");
    },
  };
}

export interface ListCfg {
  /** One value per index. */
  gen: (run: Run, i: number) => unknown;
  count?: number;
  format?: string;
  extra?: DgOption[];
  related?: string[];
  refs?: string[];
  what?: Pair;
  overview?: Pair;
  samples?: readonly [Sample, Sample];
  name?: string;
  /** Replace the default sorted/unique handling: receives the whole list. */
  finish?: (values: unknown[], run: Run) => unknown[];
  locale?: boolean;
  input?: boolean;
}

export const LIST_FORMATS = ["lines", "json", "jsonl", "csv", "tsv", "sql", "xml", "yaml", "markdown", "html"] as const;

/** Serializes a plain list of values: lines, a JSON array, or one-column tables. */
export function emitValues(values: readonly unknown[], run: Run, name: string, extra: Record<string, unknown> = {}): EngineResult {
  const meta = { seed: run.seed, count: values.length, ...extra };
  const fmt = run.format;
  if (!Object.hasOwn(FORMAT_EXT, fmt)) fail("badFormat", { format: fmt });
  const [ext, mime] = FORMAT_EXT[fmt as Format];
  if (fmt === "json") return text(JSON.stringify(values, null, 2), `${name}.json`, meta, mime);
  if (fmt === "lines")
    return text(values.map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v))).join("\n"), `${name}.txt`, meta, mime);
  const rows: Row[] = values.map((v) => ({ value: v }));
  return new TextOut(
    serialize(rows, fmt as Format, { table: name.replaceAll("-", "_"), root: name.replaceAll("-", "_") }) + "\n",
    `${name}.${ext}`,
    mime,
    meta,
  );
}

/** A list generator: a single value per item, shown one per line or in any table format. */
export function list(c: ListCfg): Body {
  return {
    options: [
      countOpt(c.count ?? 10),
      seedOpt,
      ...(c.locale ? [localeOpt()] : []),
      formatOpt(c.format ?? "lines", LIST_FORMATS),
      ...(c.extra ?? []),
    ],
    input: c.input,
    samples: c.samples ?? [
      { count: 5, seed: "demo" },
      c.locale ? { count: 5, seed: "khmer", locale: "kh", format: "json" } : { count: 8, seed: "other", format: "json" },
    ],
    related: c.related ?? [],
    refs: c.refs ?? ["random"],
    what: c.what,
    overview: c.overview,
    run: (o, textIn) => {
      const run = startRun(o, { count: c.count, format: c.format ?? "lines" });
      let values = Array.from({ length: run.count }, (_, i) => c.gen(run, i));
      if (c.finish) values = c.finish(values, run);
      void textIn;
      return emitValues(values, run, c.name ?? "values");
    },
  };
}

/** A field-type shortcut: a list of one field type (first names, cities, IPs, ...). */
export function fieldList(
  type: string,
  c: Partial<ListCfg> & { noLocale?: boolean; args?: string; argOpt?: string; init?: (o: Opts) => Record<string, unknown> } = {},
): Body {
  return list({
    ...c,
    locale: !c.noLocale,
    gen: () => 0,
    finish: (_v, run) =>
      makeRows(
        run,
        `value:${type}${c.argOpt ? `(${run.o.int(c.argOpt, 0, 0, 5000)})` : c.args ? `(${c.args})` : ""}`,
        run.loc,
        c.init?.(run.o) ?? {},
      ).map((r) => r.value),
  });
}

export { BASE_OPTIONS, TABLE_FORMATS, sel };
