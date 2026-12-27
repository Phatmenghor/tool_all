/* Tiny constructor used by agent A's tool modules so every spec stays short. */
import type { Opts } from "../../shared/opts";
import type { EngineResult } from "../../shared/report";
import { defineTool, type CronOption, type CronTool, type Pair, type Sample } from "./spec";

export const T = (en: string, kh: string): Pair => [en, kh];

export interface Mk {
  kh: string;
  ov: Pair;
  use: Pair;
  lim: Pair;
  opts: readonly CronOption[];
  s: readonly [Sample, Sample];
  rel: readonly string[];
  refs: readonly string[];
  run: (o: Opts, text: string) => EngineResult | Promise<EngineResult>;
  input?: boolean;
  sensitive?: boolean;
}

export const mk = (m: Mk): CronTool =>
  defineTool({
    nameKh: m.kh,
    overview: m.ov,
    use: m.use,
    limit: m.lim,
    options: m.opts,
    samples: m.s,
    related: m.rel,
    refs: m.refs,
    input: m.input,
    sensitive: m.sensitive,
    run: m.run,
  });

/** Reference time used by the samples of time dependent tools. */
export const FROM = "2026-01-15 12:00";
