/* Shared constants of the calculator tools. */
import { T, FROM } from "./a-kit";
import { dialectOpt, exprOpt, fromOpt, langOpt, seedOpt, tzOpt } from "./cron-common";
import type { CronOption } from "./spec";

export const L_CALC = T(
  "Simulates the schedule from the reference time in the chosen time zone using the daylight saving model of the dialect (up to 100 years, at most 1000 runs). The real scheduler can differ after downtime, clock changes or its own catch-up rules. Nothing is executed.",
  "ក្លែងធ្វើកាលវិភាគពីម៉ោងយោងក្នុងតំបន់ម៉ោងដែលបានជ្រើស ដោយប្រើគំរូម៉ោងរដូវក្តៅនៃគ្រាមភាសា (រហូតដល់ 100 ឆ្នាំ អតិបរមា 1000 ការដំណើរការ)។ scheduler ពិតអាចខុសបន្ទាប់ពីការផ្អាក ការប្តូរនាឡិកា ឬច្បាប់សង្គ្រោះរបស់វា។ គ្មានអ្វីដំណើរការទេ។",
);
export const CREFS = ["man-crontab-5", "quartz-crontrigger", "spring-cronexpression"];
export const cbase = (): CronOption[] => [exprOpt(), dialectOpt(), tzOpt(), fromOpt, seedOpt, langOpt];
export const CS = (a: string, b: string, x: Record<string, string | number | boolean> = {}) =>
  [
    { input: a, from: FROM, ...x },
    { input: b, from: FROM, ...x },
  ] as const;
