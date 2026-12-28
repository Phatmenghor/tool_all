/** Khmer for the English that report views show: field headings, and the few fixed sentences the engines write. */
import { localizeCategoryText } from "@/i18n/category-text";

type T = (key: string, vars?: Record<string, string | number>) => string;

/** "startBalance" -> "Start Balance": the English heading of a report key outside the calculator-style families. */
export const plainHeading = (key: string) => key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

/** Heading of a report key or table column in the visitor's language. */
export const reportHeading = (t: T, key: string) => localizeCategoryText(t, plainHeading(key));

const N = String.raw`(-?[\d.,]+(?:e[+-]?\d+)?)`;
const SPAN = (unit: string): [RegExp, string, string[]] => [new RegExp(`^${N} ${unit}$`), `report_span_${unit}`, ["n"]];
const exact = (english: string, key: string): [RegExp, string, string[]] => [
  new RegExp(`^${english.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`),
  key,
  [],
];

/** [pattern, key under categoryText, names of the captured values]. */
const SENTENCES: [RegExp, string, string[]][] = [
  [new RegExp(`^${N}% of ${N}$`), "report_percent_of", ["a", "b"]],
  [new RegExp(`^${N} is what % of ${N}$`), "report_what_percent", ["a", "b"]],
  [new RegExp(`^change from ${N} to ${N}$`), "report_percent_change", ["a", "b"]],
  [new RegExp(`^${N} increased by ${N}%$`), "report_percent_increase", ["b", "a"]],
  [new RegExp(`^${N} decreased by ${N}%$`), "report_percent_decrease", ["b", "a"]],
  [new RegExp(`^${N} is ${N}% of what number$`), "report_percent_whole", ["a", "b"]],
  exact("no change", "report_no_change"),
  exact(
    "This clock time happens twice because the clocks go back; the earlier one was used (set 'Repeated hour' to later to use the second).",
    "report_clock_twice",
  ),
  [/^(ssh-[a-z0-9]+) key pair created$/, "report_key_pair", ["type"]],
  exact("Text encrypted with AES-256-GCM", "report_aes_encrypted"),
  exact("Text decrypted and verified", "report_aes_decrypted"),
  [/^(.+), ([\d,]+) iterations$/, "report_iterations", ["kdf", "n"]],
  exact("Online, throttled (100 per hour)", "report_attack_throttled"),
  exact("Online, no limit (1,000 per second)", "report_attack_online"),
  exact("Offline, slow hash (bcrypt, 10,000 per second)", "report_attack_slow_hash"),
  exact("Offline, fast hash (GPU, 10 billion per second)", "report_attack_fast_hash"),
  exact("Offline, big cluster (1 trillion per second)", "report_attack_cluster"),
  exact("less than a second", "report_under_second"),
  exact("longer than the universe", "report_beyond_universe"),
  exact("more than 10^1200", "report_over_combinations"),
  [/^(\d+) meeting start time\(s\) work for everyone$/, "report_meeting_slots", ["n"]],
  exact("No time works for everyone on that day", "report_meeting_none"),
  exact("Try a shorter meeting, wider work hours, or a different date.", "report_meeting_tip"),
  [/^(\d+) working days$/, "report_working_days", ["n"]],
  [/^(\d+) days, (\d+) hours, (\d+) minutes to go$/, "report_time_to_go", ["d", "h", "m"]],
  [/^(\d+) days, (\d+) hours, (\d+) minutes since the target$/, "report_time_since", ["d", "h", "m"]],
  [/^(.+) in (\S+) is (.+) in (\S+)$/, "report_time_in_zone", ["a", "from", "b", "to"]],
  exact("same day", "report_same_day"),
  exact("next day", "report_next_day"),
  exact("previous day", "report_previous_day"),
  exact("add", "report_add"),
  exact("subtract", "report_subtract"),
  SPAN("years"),
  SPAN("days"),
  SPAN("hours"),
  SPAN("minutes"),
  SPAN("seconds"),
];

/** A fixed engine sentence in the visitor's language; any other text is returned as it is. */
export function engineText(t: T, text: string): string {
  for (const [pattern, name, names] of SENTENCES) {
    const found = pattern.exec(text);
    if (!found) continue;
    const key = `categoryText.${name}`;
    const out = t(key, Object.fromEntries(names.map((n, i) => [n, found[i + 1]])));
    return out === key ? text : out;
  }
  return /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day$/.test(text) ? localizeCategoryText(t, text) : text;
}

/** One line of a "Valid JSON" report: the verdict and the "Label: value" summary lines. */
export function reportLineText(t: T, line: string): string {
  if (line === "Valid JSON" || line === "Invalid JSON") {
    const key = `categoryText.report_json_${line === "Valid JSON" ? "valid" : "invalid"}`;
    const out = t(key);
    return out === key ? line : out;
  }
  const summary = /^(Type|Size|Lines|Keys|Depth|Warning): (.*)$/.exec(line);
  return summary ? `${localizeCategoryText(t, summary[1])}: ${summary[2]}` : line;
}
