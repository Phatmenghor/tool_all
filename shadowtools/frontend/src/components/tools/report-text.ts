/** Khmer for the English that report views show: field headings, and the few fixed sentences the engines write. */
import { localizeCategoryText } from "@/i18n/category-text";

type T = (key: string, vars?: Record<string, string | number>) => string;

/** "startBalance" -> "Start Balance": the English heading of a report key outside the calculator-style families. */
export const plainHeading = (key: string) => key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

/** Words that mean something else next to certain keys: a loan's principal is money, not a sign-in identity; a date tool's amount is time. */
const IN_CONTEXT: [key: string, siblings: string[], term: string][] = [
  ["principal", ["interest", "balance", "annualRate", "totalInterest", "loanAmount"], "report_loan_principal"],
  ["amount", ["isoWeek", "dayOfYear"], "report_time_amount"],
];

/** The heading of `key` when its neighbours decide the meaning, or undefined to use the shared term list. */
export function contextHeading(t: T, key: string, siblings: string[]): string | undefined {
  const name = key.charAt(0).toLowerCase() + key.slice(1);
  const found = IN_CONTEXT.find(([k, near]) => k === name && near.some((n) => siblings.includes(n)));
  if (!found) return undefined;
  const full = `categoryText.${found[2]}`;
  const out = t(full);
  return out === full ? undefined : out;
}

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
  exact(
    "Passwords use <PASSWORD> placeholder. Connection strings are never stored in browser history or share links.",
    "report_connection_secrets",
  ),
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
  exact("degrees", "report_degrees"),
  exact("radians", "report_radians"),
  exact("increase", "report_increase"),
  exact("decrease", "report_decrease"),
  exact("1 year", "report_span_year_one"),
  exact("1 month", "report_span_month_one"),
  exact("1 year 1 month", "report_year_month_1_1"),
  [/^1 year (\d+) months$/, "report_year_months_1", ["m"]],
  [/^(\d+) years 1 month$/, "report_years_month_1", ["y"]],
  [/^(\d+) years (\d+) months$/, "report_years_months", ["y", "m"]],
  exact("daily", "report_freq_daily"),
  exact("weekly", "report_freq_weekly"),
  exact("monthly", "report_freq_monthly"),
  exact("quarterly", "report_freq_quarterly"),
  exact("semiannually", "report_freq_semiannually"),
  exact("annually", "report_freq_annually"),
  exact("tax added to the price", "report_tax_added"),
  exact("tax taken out of the price", "report_tax_removed"),
  [/^(\d+) years, (\d+) months, (\d+) days$/, "report_age_ymd", ["y", "m", "d"]],
  exact("Underweight", "report_bmi_underweight"),
  exact("Healthy weight", "report_bmi_healthy"),
  exact("Overweight", "report_bmi_overweight"),
  exact("Obese class I", "report_bmi_obese_1"),
  exact("Obese class II", "report_bmi_obese_2"),
  exact("Obese class III", "report_bmi_obese_3"),
  exact("Asian-Pacific", "report_bmi_asian_pacific"),
  [/^([\d.]+) (kg|lb) to ([\d.]+) (kg|lb)$/, "report_weight_range", ["a", "ua", "b", "ub"]],
  [/^([\d.]+) to ([\d.]+)$/, "report_number_range", ["a", "b"]],
  [/^gain about ([\d.]+) (kg|lb)$/, "report_gain_weight", ["n", "u"]],
  [/^lose about ([\d.]+) (kg|lb)$/, "report_lose_weight", ["n", "u"]],
  exact("you are already in the healthy range", "report_bmi_already_healthy"),
  exact("above", "report_above"),
  exact("BMI is a screening number only. It does not measure body fat, muscle or health. Ask a doctor for advice.", "report_bmi_note"),
  exact("Volume", "report_quantity_volume"),
  exact("Temperature scales have different zero points, so one factor is not enough.", "report_temp_factor"),
  [/^(K = [^,]+), then (.+)$/, "report_formula_then", ["a", "b"]],
  exact(
    "Mass is shown in avoirdupois units (1 lb = 0.45359237 kg); troy ounces and carats are for metals and gems.",
    "report_unit_mass_note",
  ),
  exact("US and imperial (UK) pints, quarts and gallons are different sizes, so each is labelled.", "report_unit_volume_note"),
  exact(
    "Mach is shown at sea level and 15 °C (340.29 m/s); the real speed of sound changes with temperature and altitude.",
    "report_unit_speed_note",
  ),
  exact(
    "Decimal (SI) units: 1 GB = 1,000,000,000 bytes. Binary (IEC) units: 1 GiB = 1,073,741,824 bytes (1,024³). Drives are sold in GB, operating systems often show GiB.",
    "report_unit_storage_note",
  ),
  [/^rem = ([\d.,]+) px, em and % = ([\d.,]+) px, viewport = ([\d.,]+) × ([\d.,]+) px$/, "report_css_context", ["rem", "em", "vw", "vh"]],
  exact(
    "Absolute CSS units follow the web standard (1 in = 96 px = 72 pt), so cm, mm and in are not guaranteed to match a physical ruler on screen.",
    "report_unit_css_note",
  ),
  exact(
    "This PDF font covers Latin letters only; other scripts such as Khmer will not show correctly. Use another format for those.",
    "report_json_pdf_latin_note",
  ),
  exact("Keys that start with @ become attributes and #text becomes the text of an element.", "report_json_xml_warn"),
  exact(
    "XML has no arrays or numbers, so one repeated element becomes an array only when it appears more than once.",
    "report_xml_json_warn",
  ),
  exact("Properties files have no nulls, arrays or numbers: null becomes an empty value and everything is text.", "report_json_props_warn"),
  exact("Environment files have no types, so numbers and booleans become text.", "report_json_env_warn"),
  exact(
    "Cells that start with = + - or @ get a leading apostrophe so a spreadsheet will not run them as formulas.",
    "report_spreadsheet_formula_warn",
  ),
  SPAN("years"),
  SPAN("months"),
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
