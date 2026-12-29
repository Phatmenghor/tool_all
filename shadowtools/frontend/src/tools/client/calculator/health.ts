/* Calculator Tools - health, everyday, units and shapes (8), ported from shadowtools-worker/app/tools/calc_health_everyday.py.
 * The health tools are for general information only (not medical advice). */
import { ClientToolError, choice, noFiles, type Options, type ReportData, type ReportEngine } from "../shared/report";
import { D, dec, need, num, plain, type Dec } from "../shared/decimal";
import { runtimeT } from "@/i18n/runtime";
import { bmiCategoryText, tx } from "./kh";

const LB = new D("0.45359237");
const IN = new D("2.54");

// ------------------------------------------------------------------------------------------------- body maths
function body(o: Options): { units: "metric" | "imperial"; w: Dec; h: Dec } {
  const units = choice(o, "units", ["metric", "imperial"] as const, "metric");
  let w = need(dec(o, "weight", { label: "the weight", positive: true, hi: 1500 }), "the weight");
  if (units === "imperial") w = w.mul(LB);
  if (w.lt(2) || w.gt(650)) throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.calc.theWeightMustBeBetween"));
  let h: Dec;
  if (units === "metric") {
    h = need(dec(o, "height", { label: "the height (cm)", positive: true, hi: 500 }), "the height");
  } else {
    const ft = dec(o, "heightFeet", { label: "the height in feet", def: 0, nonneg: true, hi: 9 }) ?? new D(0);
    const inch = dec(o, "heightInches", { label: "the height in inches", def: 0, nonneg: true, hi: 120 }) ?? new D(0);
    h = ft.mul(12).add(inch).mul(IN);
    if (h.lte(0)) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.calc.pleaseEnterTheHeightIn"));
  }
  if (h.lt(50) || h.gt(272)) throw new ClientToolError("INVALID_RANGE", runtimeT("engineErrors.calc.theHeightMustBeBetween"));
  return { units, w, h };
}

const kgText = (kg: Dec, units: string) => (units === "imperial" ? `${plain(kg.div(LB), 1)} lb` : `${plain(kg, 1)} kg`);

export const bmiCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const { units, w, h } = body(o);
  const std = choice(o, "standard", ["who", "asian"] as const, "who");
  const m = h.div(100);
  const bmi = w.div(m.mul(m));
  const cuts = (std === "who" ? ["18.5", "25", "30", "35", "40"] : ["18.5", "23", "27.5", "32.5", "37.5"]).map((c) => new D(c));
  const names = ["Underweight", "Healthy weight", "Overweight", "Obese class I", "Obese class II", "Obese class III"];
  const cat = bmiCategoryText(names[cuts.filter((c) => bmi.gte(c)).length]);
  const lo = cuts[0].mul(m).mul(m);
  const hi = cuts[1].mul(m).mul(m).sub("0.05");
  const out: ReportData = {
    bmi: num(bmi, 1),
    category: cat,
    standard: std === "who" ? "WHO" : tx("Asian-Pacific", "អាស៊ី-ប៉ាស៊ីហ្វិក"),
    healthyWeightRange: `${kgText(lo, units)} ${tx("to", "ដល់")} ${kgText(hi, units)}`,
    healthyBmiRange: `${cuts[0].toString()} ${tx("to", "ដល់")} ${cuts[1].sub("0.1").toString()}`,
  };
  if (bmi.lt(cuts[0])) out.toReachHealthy = tx(`gain about ${kgText(lo.sub(w), units)}`, `ត្រូវបង្កើនប្រហែល ${kgText(lo.sub(w), units)}`);
  else if (bmi.gte(cuts[1])) out.toReachHealthy = tx(`lose about ${kgText(w.sub(hi), units)}`, `ត្រូវបន្ថយប្រហែល ${kgText(w.sub(hi), units)}`);
  else out.toReachHealthy = tx("you are already in the healthy range", "អ្នកស្ថិតក្នុងកម្រិតទម្ងន់ធម្មតារួចហើយ");
  out.ranges = names.map((n, i) => ({
    category: bmiCategoryText(n),
    bmiFrom: i === 0 ? "0" : cuts[i - 1].toString(),
    bmiTo: i < cuts.length ? cuts[i].toString() : tx("above", "លើសពីនេះ"),
  }));
  out.note = tx(
    "BMI is a screening number only. It does not measure body fat, muscle or health. Ask a doctor for advice.",
    "BMI គ្រាន់តែជាលេខត្រួតពិនិត្យបឋមប៉ុណ្ណោះ។ វាមិនវាស់ខ្លាញ់ក្នុងខ្លួន សាច់ដុំ ឬសុខភាពទេ។ សូមសួរគ្រូពេទ្យសម្រាប់ដំបូន្មាន។",
  );
  return out;
};
