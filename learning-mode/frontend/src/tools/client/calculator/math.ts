/* Calculator Tools - maths (6), ported from shadowtools-worker/app/tools/calc_math.py. */
import { ClientToolError, choice, noFiles, optStr, type ReportData, type ReportEngine } from "../shared/report";
import { D, dec, div, need, num, plain, type Dec } from "../shared/decimal";
import { isWhole, safeEval, show } from "./expression";
import { runtimeT } from "@/i18n/runtime";
import { angleText, tx } from "./kh";

// ------------------------------------------------------------------------------------------------- scientific
export const scientificCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const expr = optStr(o, "expression", null, 2000);
  if (expr === null) throw new ClientToolError("MISSING_OPTION", runtimeT("engineErrors.calc.expressionIsRequired"));
  const angle = choice(o, "angle", ["deg", "rad"] as const, "deg");
  const v = safeEval(expr, angle);
  return { expression: expr.trim(), angleUnit: angleText(angle), answer: show(v), isWholeNumber: isWhole(v) };
};

// ------------------------------------------------------------------------------------------------- percentage
export const percentageCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const mode = choice(o, "mode", ["percentOf", "whatPercent", "change", "increase", "decrease", "reverse"] as const, "percentOf");
  const a = need(dec(o, "valueA", { label: "the first number" }), "the first number");
  const b = need(dec(o, "valueB", { label: "the second number" }), "the second number");
  let r: Dec;
  let f: string;
  let unit = "";
  if (mode === "percentOf") {
    r = a.mul(b).div(100);
    f = tx(`${plain(a)}% of ${plain(b)}`, `${plain(a)}% នៃ ${plain(b)}`);
  } else if (mode === "whatPercent") {
    r = div(a, b, "the second number").mul(100);
    f = tx(`${plain(a)} is what % of ${plain(b)}`, `${plain(a)} ជាប៉ុន្មានភាគរយនៃ ${plain(b)}`);
    unit = "%";
  } else if (mode === "change") {
    r = div(b.sub(a), a.abs(), "the starting number").mul(100);
    f = tx(`change from ${plain(a)} to ${plain(b)}`, `ការផ្លាស់ប្តូរពី ${plain(a)} ទៅ ${plain(b)}`);
    unit = "%";
  } else if (mode === "increase") {
    r = b.mul(a.div(100).add(1));
    f = tx(`${plain(b)} increased by ${plain(a)}%`, `${plain(b)} បន្ថែម ${plain(a)}%`);
  } else if (mode === "decrease") {
    r = b.mul(new D(1).sub(a.div(100)));
    f = tx(`${plain(b)} decreased by ${plain(a)}%`, `${plain(b)} ដក ${plain(a)}%`);
  } else {
    r = div(a.mul(100), b, "the percentage");
    f = tx(`${plain(a)} is ${plain(b)}% of what number`, `${plain(a)} ជា ${plain(b)}% នៃលេខអ្វី`);
  }
  const out: ReportData = { question: f, answer: plain(r, 6) + unit, resultValue: num(r, 6) };
  if (mode === "increase" || mode === "decrease") out.difference = num(r.sub(b), 6);
  if (mode === "change") {
    out.direction = b.gt(a) ? tx("increase", "កើនឡើង") : b.lt(a) ? tx("decrease", "ថយចុះ") : tx("no change", "មិនមានការប្តូរ");
    out.difference = num(b.sub(a), 6);
  }
  return out;
};
