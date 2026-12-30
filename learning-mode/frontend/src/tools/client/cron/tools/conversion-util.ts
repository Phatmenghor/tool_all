/* Shared builders of the conversion tools. */
import { T, mk } from "../core/a-kit";
import { CONV_LIMIT, runConversion, type RunConv } from "../core/a-conv-run";
import { DIALECTS, DIALECT_IDS, type DialectId } from "../core/cron-dialects";
import { dialectOpt, exprOpt, langOpt, seedOpt } from "../core/cron-common";
import type { CronOption, CronTool, Sample } from "../core/spec";

export const CREFS = ["man-crontab-5", "quartz-crontrigger", "spring-cronexpression", "k8s-cronjob"];
export const srcOpt = (def: DialectId | "auto"): CronOption => dialectOpt(def, ["auto", ...DIALECT_IDS], "dialect");
export const baseOpts = (def: DialectId | "auto", extra: CronOption[] = []): CronOption[] => [
  exprOpt(
    "Expressions to convert, one per line. A crontab line with a command is accepted; the command is ignored.",
    "កន្សោមដែលត្រូវបម្លែង មួយក្នុងមួយបន្ទាត់។ ទទួលបន្ទាត់ crontab ដែលមានពាក្យបញ្ជា ហើយពាក្យបញ្ជាត្រូវមិនអើពើ។",
  ),
  srcOpt(def),
  ...extra,
  seedOpt,
  langOpt,
];

export function conv(
  kh: string,
  en: [string, string],
  use: [string, string],
  src: DialectId | "auto",
  target: DialectId,
  rel: string[],
  samples: [string, string],
  spec: Partial<RunConv> = {},
  extra: CronOption[] = [],
  extraSamples: [Sample, Sample] = [{}, {}],
  refs: string[] = CREFS,
): CronTool {
  return mk({
    kh,
    ov: T(en[0], en[1]),
    use: T(use[0], use[1]),
    lim: CONV_LIMIT,
    opts: baseOpts(src, extra),
    s: [
      { input: samples[0], ...extraSamples[0] },
      { input: samples[1], ...extraSamples[1] },
    ],
    rel,
    refs,
    input: true,
    run: (o, text) => runConversion(o, text, { src, target, file: `${DIALECTS[target].id}-converted.txt`, ...spec }),
  });
}
