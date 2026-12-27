/* Shared constants and helpers of the generator tools. */
import type { Opts } from "../../shared/opts";
import { T } from "../core/a-kit";
import { parseDays } from "../core/a-sched";
import { stop } from "../core/cron-common";

export const GEN_LIMIT = T(
  "Generates text only: nothing is installed, applied or run, and the snippet is a starting point to review. The expression is written for the dialect named in the output; check it with the matching validator, and check the time zone your platform really uses.",
  "បង្កើតតែអត្ថបទ៖ គ្មានអ្វីត្រូវបានដំឡើង អនុវត្ត ឬដំណើរការទេ ហើយ snippet គ្រាន់តែជាចំណុចចាប់ផ្តើមដែលត្រូវពិនិត្យ។ កន្សោមត្រូវបានសរសេរសម្រាប់គ្រាមភាសាដែលបានកត់ឈ្មោះក្នុងលទ្ធផល សូមពិនិត្យវាជាមួយឧបករណ៍ផ្ទៀងផ្ទាត់ដែលត្រូវគ្នា និងពិនិត្យតំបន់ម៉ោងដែលវេទិការបស់អ្នកប្រើពិតប្រាកដ។",
);
export const GEN_REFS = ["man-crontab-5", "quartz-crontrigger", "spring-cronexpression", "iana-tz"];
export const parseDaysList = (s: string): number[] => parseDays(s);

const NAMES = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
/** A Quartz expression from the raw Quartz fields; the ? rule is checked by the parser later. */
export function quartzLine(o: Opts, withYear: boolean): string {
  const g = (n: string, d: string) => (o.str(n, d) ?? d).trim() || d;
  const parts = [g("second", "0"), g("minute", "30"), g("hour", "8"), g("dom", "?"), g("month", "*"), g("dow", "MON-FRI")];
  if (withYear) parts.push(g("year", "*"));
  if (parts.some((p) => /\s/.test(p))) stop(["Fields cannot contain spaces.", "វាលមិនអាចមានចន្លោះទេ។"]);
  return parts.join(" ");
}
export { NAMES };
