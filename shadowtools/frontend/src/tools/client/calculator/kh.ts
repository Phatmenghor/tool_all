/* Khmer wording for the Calculator Tools' reports. The engines build English words and phrases; each fixed phrase goes
 * through tx() / the tables below so the page language decides. English output is unchanged. Numbers, units (kg, lb, %),
 * JSON keys, dates, expressions and user text are never translated. */

/** True when the page shows Khmer (same test as runtimeT). */
export const khActive = (): boolean => typeof document !== "undefined" && document.documentElement.lang === "km";

/** The English phrase, or its Khmer form when the page shows Khmer. */
export const tx = (en: string, km: string): string => (khActive() ? km : en);

const WEEKDAY_KH: Record<string, string> = {
  Monday: "ថ្ងៃច័ន្ទ",
  Tuesday: "ថ្ងៃអង្គារ",
  Wednesday: "ថ្ងៃពុធ",
  Thursday: "ថ្ងៃព្រហស្បតិ៍",
  Friday: "ថ្ងៃសុក្រ",
  Saturday: "ថ្ងៃសៅរ៍",
  Sunday: "ថ្ងៃអាទិត្យ",
};
export const weekdayText = (en: string): string => (khActive() ? (WEEKDAY_KH[en] ?? en) : en);

export const angleText = (a: "deg" | "rad"): string => (a === "deg" ? tx("degrees", "ដឺក្រេ") : tx("radians", "រ៉ាដ្យង់"));

/** "5 years 3 months" / "5 years, 3 months, 17 days" (Khmer has no plural; the comma form is the age report). */
export function spanText(y: number, m: number, d?: number): string {
  if (khActive()) {
    if (d !== undefined) return `${y} ឆ្នាំ ${m} ខែ ${d} ថ្ងៃ`;
    return y ? `${y} ឆ្នាំ${m ? ` ${m} ខែ` : ""}` : `${m} ខែ`;
  }
  return "";
}

const COMPOUNDING_KH: Record<string, string> = {
  daily: "ប្រចាំថ្ងៃ",
  weekly: "ប្រចាំសប្តាហ៍",
  monthly: "ប្រចាំខែ",
  quarterly: "ប្រចាំត្រីមាស",
  semiannually: "ប្រចាំឆមាស",
  annually: "ប្រចាំឆ្នាំ",
};
export const compoundingText = (c: string): string => (khActive() ? (COMPOUNDING_KH[c] ?? c) : c);

const BMI_CATEGORY_KH: Record<string, string> = {
  Underweight: "ខ្សោយ (ទម្ងន់ក្រោមធម្មតា)",
  "Healthy weight": "ទម្ងន់ធម្មតា",
  Overweight: "លើសទម្ងន់",
  "Obese class I": "ធាត់ ថ្នាក់ I",
  "Obese class II": "ធាត់ ថ្នាក់ II",
  "Obese class III": "ធាត់ ថ្នាក់ III",
};
export const bmiCategoryText = (c: string): string => (khActive() ? (BMI_CATEGORY_KH[c] ?? c) : c);
