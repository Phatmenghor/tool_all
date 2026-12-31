/* Shared options, honest limit text and the template-tool factory for the sequential and business ID tools. */
import { LIMITS } from "../core/errors";
import { TEMPLATE_MAX, parseTemplate, renderSequence, startInstant, type Period } from "../core/templates";
import { RANDOM_TAIL } from "./random-common";
import { countOpt, defineTool, out, sel, type IdOption, type IdTool, type Pair, type Sample } from "../core/spec";

export const LOCAL_SEQ: Pair = [
  "Numbers made here are candidates, not issued numbers: a browser cannot coordinate with other users, tabs or servers, so two sessions can produce the same number. Issue and store real numbers in one system, such as a database sequence or your accounting software.",
  "លេខដែលបង្កើតនៅទីនេះគ្រាន់តែជាបេក្ខភាព មិនមែនលេខដែលបានចេញទេ៖ កម្មវិធីរុករកមិនអាចសម្របសម្រួលជាមួយអ្នកប្រើ tab ឬម៉ាស៊ីនមេផ្សេងទៀតបានទេ ដូច្នេះវគ្គពីរអាចបង្កើតលេខដូចគ្នា។ សូមចេញ និងរក្សាទុកលេខពិតក្នុងប្រព័ន្ធតែមួយ ដូចជា database sequence ឬកម្មវិធីគណនេយ្យរបស់អ្នក។",
];
export const businessLimit = (en: string, kh: string, random = false): Pair => [
  `${en} ${LOCAL_SEQ[0]}${random ? ` ${RANDOM_TAIL[0]}` : ""}`,
  `${kh} ${LOCAL_SEQ[1]}${random ? ` ${RANDOM_TAIL[1]}` : ""}`,
];

const TOKENS_EN =
  "Template with tokens {YYYY} {YY} {MM} {MMM} {DD} {HH} {mm} {ss} {SSS} {Q} {WW} {DOY} {TS} {TSMS}, a counter {SEQ} or {SEQ:n}, and random text {RAND:n:kind} (kinds: digits, lower, upper, letters, alnum, lalnum, ualnum, hex, uhex, code). Write {{ and }} for literal braces.";
const TOKENS_KH =
  "គំរូដែលមាន token {YYYY} {YY} {MM} {MMM} {DD} {HH} {mm} {ss} {SSS} {Q} {WW} {DOY} {TS} {TSMS} អ្នករាប់ {SEQ} ឬ {SEQ:n} និងអត្ថបទចៃដន្យ {RAND:n:kind} (kind៖ digits, lower, upper, letters, alnum, lalnum, ualnum, hex, uhex, code)។ សរសេរ {{ និង }} សម្រាប់វង់ក្រចកព្យញ្ជនៈ។";

export const templateOpt = (def: string): IdOption => ({
  name: "template",
  type: "text",
  required: true,
  default: def,
  desc: [TOKENS_EN, TOKENS_KH],
});
export const startOpt = (def: number): IdOption => ({ name: "startAt", type: "number", default: def, min: 0, max: 1e15 });
export const stepOpt: IdOption = { name: "step", type: "number", default: 1, min: 1, max: 1_000_000 };
export const padOpt = (def: number): IdOption => ({ name: "padding", type: "number", default: def, min: 0, max: 20 });
export const dateOpts: IdOption[] = [
  {
    name: "date",
    type: "text",
    default: "",
    desc: [
      "Fixed date or date-time in ISO 8601 (for example 2026-03-15 or 2026-03-15T09:30:00Z); empty uses the current clock. Dates before 1970 are refused.",
      "កាលបរិច្ឆេទ ឬកាលបរិច្ឆេទ-ពេលវេលាថេរតាម ISO 8601 (ឧទាហរណ៍ 2026-03-15 ឬ 2026-03-15T09:30:00Z); ទទេប្រើនាឡិកាបច្ចុប្បន្ន។ កាលបរិច្ឆេទមុនឆ្នាំ 1970 ត្រូវបានបដិសេធ។",
    ],
  },
  {
    name: "utcOffset",
    type: "number",
    default: 0,
    min: -720,
    max: 840,
    desc: [
      "Minutes east of UTC used for date tokens (0 is UTC, 420 is UTC+7).",
      "នាទីខាងកើត UTC ដែលប្រើសម្រាប់ token កាលបរិច្ឆេទ (0 គឺ UTC, 420 គឺ UTC+7)។",
    ],
  },
];
const periodsOpt = (unit: string, kh: string): IdOption => ({
  name: "periods",
  type: "number",
  default: 1,
  min: 1,
  max: 1000,
  desc: [
    `How many consecutive ${unit}s to produce; the counter restarts in each (count is per ${unit}).`,
    `ចំនួន${kh}ជាប់គ្នាដែលត្រូវបង្កើត; ការរាប់ចាប់ផ្តើមឡើងវិញក្នុងមួយៗ (count គិតក្នុងមួយ${kh})។`,
  ],
});
export const resetOpt: IdOption = {
  ...sel("reset", ["none", "year", "month", "day"], "none"),
  desc: ["When the counter restarts at the start value.", "ពេលដែលអ្នករាប់ចាប់ផ្តើមឡើងវិញនៅតម្លៃចាប់ផ្តើម។"],
};

export interface TplCfg {
  nameKh: string;
  overview: Pair;
  use: Pair;
  /** Tool-specific honesty sentence; the local-sequence caveat is appended. */
  limit: Pair;
  template: string;
  startAt?: number;
  padding?: number;
  count?: number;
  /** Counter restart period: fixed, or "select" to expose the reset option. */
  period?: Period | "select";
  unique?: boolean;
  /** Fixed `{SEQ}` only: prefix and suffix options replace the template option. */
  simple?: boolean;
  samples: [Sample, Sample];
  related: string[];
  refs?: string[];
}

const UNITS: Record<string, [string, string]> = { year: ["year", "ឆ្នាំ"], month: ["month", "ខែ"], day: ["day", "ថ្ងៃ"] };

/** Builds a tool that renders a template with a sequence plan. */
export function templated(c: TplCfg): IdTool {
  const random = parseTemplate(c.template).some((t) => t.t === "rand");
  const fixedPeriod = c.period && c.period !== "select" && c.period !== "none" ? c.period : null;
  const options: IdOption[] = [countOpt(c.count ?? 5)];
  if (c.simple) options.push({ name: "prefix", type: "text", default: "" }, { name: "suffix", type: "text", default: "" });
  else options.push(templateOpt(c.template));
  options.push(startOpt(c.startAt ?? 1), stepOpt, padOpt(c.padding ?? 0));
  if (c.period === "select") options.push(resetOpt, periodsOpt("period", "រយៈពេល"));
  else if (fixedPeriod) options.push(periodsOpt(...UNITS[fixedPeriod]));
  if (!c.simple) options.push(...dateOpts);
  if (c.unique)
    options.push({
      name: "unique",
      type: "boolean",
      default: true,
      desc: ["Redraw an item that repeats an earlier one.", "បង្កើតឡើងវិញនូវធាតុដែលស្ទួនធាតុមុន។"],
    });
  return defineTool({
    nameKh: c.nameKh,
    overview: c.overview,
    use: c.use,
    limit: businessLimit(c.limit[0], c.limit[1], random),
    options,
    samples: c.samples,
    related: c.related,
    refs: c.refs ?? ["pgseq"],
    volatile: !c.simple,
    run: async (o) => {
      const offset = o.int("utcOffset", 0, -720, 840);
      const period: Period = c.period === "select" ? o.choice("reset", ["none", "year", "month", "day"], "none") : (fixedPeriod ?? "none");
      const periods = period === "none" ? 1 : o.int("periods", 1, 1, 1000);
      const list = await renderSequence({
        template: c.simple ? "{SEQ}" : (o.str("template", c.template, false, null, TEMPLATE_MAX * 2) ?? c.template),
        count: o.int("count", 1, 1, LIMITS.maxItems),
        startAt: o.int("startAt", c.startAt ?? 1, 0, 1e15),
        step: o.int("step", 1, 1, 1_000_000),
        padding: o.int("padding", c.padding ?? 0, 0, 20),
        startMs: startInstant(o.str("date", null, false, null, 200), offset),
        offsetMin: offset,
        period,
        periods,
        prefix: o.str("prefix", "", false, null, 100) ?? "",
        suffix: o.str("suffix", "", false, null, 100) ?? "",
        unique: c.unique ? o.bool("unique", true) : false,
      });
      return out(list.join("\n"), "ids.txt", {
        count: list.length,
        first: list[0],
        last: list[list.length - 1],
        status: "candidates, not issued",
      });
    },
  });
}
