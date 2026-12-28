/* The context every report renderer gets: the result data, the visitor's options, translated labels and number formatting. */
import type { OptionValues } from "@/components/tools/options-form";
import type { Fmt, Rec, StatItem } from "./kit";
import { formatValue } from "./kit";
import type { Msg } from "./messages";

export interface ReportCtx {
  slug: string;
  d: Rec;
  m: Msg;
  /** The app translator, for engine sentences. */
  t: (key: string, vars?: Record<string, string | number>) => string;
  locale: string;
  intl: string;
  values: OptionValues;
  /** Keys a renderer has shown; whatever is left goes under "More details". */
  used: Set<string>;
  /** Formatted value of a result key ("" when missing). */
  v: (key: string, fmt?: Fmt) => string;
  /** The raw value as text. */
  raw: (key: string) => string;
  /** A stat tile for a key, or null when the result has no such value. */
  stat: (key: string, fmt?: Fmt, label?: string) => StatItem | null;
  /** "5 years 1 month" with the unit words in the visitor's language. */
  span: (text: unknown) => string;
}

const UNIT = /(\d+)\s+(years?|months?|weeks?|days?|hours?|minutes?|seconds?)/g;

/** Builds the context passed to the report renderers. */
export function makeCtx(
  slug: string,
  d: Rec,
  m: Msg,
  t: ReportCtx["t"],
  locale: string,
  intl: string,
  values: OptionValues,
): ReportCtx {
  const used = new Set<string>();
  const ctx: ReportCtx = {
    slug,
    d,
    m,
    t,
    locale,
    intl,
    values,
    used,
    v: (key, fmt = "num") => {
      used.add(key);
      return formatValue(d[key], fmt, intl);
    },
    raw: (key) => {
      used.add(key);
      const x = d[key];
      return x === undefined || x === null ? "" : String(x);
    },
    stat: (key, fmt = "num", label) => {
      const x = d[key];
      used.add(key);
      if (x === undefined || x === null || x === "") return null;
      return { label: label ?? m.label(key), value: formatValue(x, fmt, intl), copy: String(x) };
    },
    span: (text) => {
      const s = String(text ?? "");
      if (locale !== "kh") return s;
      return s.replace(UNIT, (_, n: string, u: string) => `${n} ${m(`t.${u.replace(/s$/, "")}`)}`);
    },
  };
  return ctx;
}

/** Drops empty entries from a list. */
export const compact = <T>(xs: (T | null | undefined | false)[]): T[] => xs.filter((x): x is T => Boolean(x));
