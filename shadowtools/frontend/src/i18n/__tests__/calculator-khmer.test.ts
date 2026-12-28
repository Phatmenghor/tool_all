/** Khmer pages of the calculator and date tools: no English field names or sentences, and words that depend on the tool. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { validateOptions } from "@/components/tools/options-form";
import { contextHeading, engineText } from "@/components/tools/report-text";
import type { OptionField } from "@/features/categories";
import { translator } from "@/i18n";
import { localizeCategoryText } from "@/i18n/category-text";
import { CALCULATOR_ENGINES } from "@/tools/client/calculator";
import { DATETIME_ENGINES } from "@/tools/client/datetime";

const kh = translator("kh");
const KHMER = /[\u1780-\u17ff]/;

/** The message an engine refuses these options with. */
function refusal(slug: string, options: Record<string, unknown>): string {
  const engine = { ...CALCULATOR_ENGINES, ...DATETIME_ENGINES }[slug];
  try {
    void engine({ text: "", options, files: [] });
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error(`${slug} accepted ${JSON.stringify(options)}`);
}

const CALCULATOR_CASES: [string, Record<string, unknown>][] = [
  ["loan-emi-calculator", {}],
  ["loan-emi-calculator", { principal: "1000" }],
  ["loan-emi-calculator", { principal: "1000", annualRate: "200", term: "1" }],
  ["mortgage-calculator", {}],
  ["compound-interest-calculator", { principal: "10", annualRate: "5" }],
  ["percentage-calculator", { valueA: "1" }],
  ["percentage-calculator", { mode: "whatPercent", valueA: "1", valueB: "0" }],
  ["age-calculator", {}],
  ["age-calculator", { birthDate: "2001-02-30" }],
  ["bmi-calculator", {}],
];

const DATE_CASES: [string, Record<string, unknown>, string][] = [
  [
    "add-subtract-time-calculator",
    { start: "2026-01-01" },
    "Please enter an amount to add or subtract (years, months, weeks, days, hours, minutes or seconds).",
  ],
  ["add-subtract-time-calculator", { start: "9999-12-31", days: 5 }, "The result is outside the supported years (1 to 9999)."],
  [
    "working-days-calculator",
    { startDate: "9999-12-01", addWorkingDays: 50000 },
    "That many working days goes too far; please use a smaller number.",
  ],
  ["working-days-calculator", { startDate: "2026-02-01", endDate: "2026-01-01" }, "The end date must be on or after the start date."],
  ["working-days-calculator", { startDate: "1800-01-01", endDate: "2026-01-01" }, "Please use a range of 100 years or less."],
  [
    "world-clock-meeting-planner",
    { zones: "UTC\nAsia/Phnom_Penh", date: "2026-01-01", workStart: "17:00", workEnd: "09:00" },
    "The work day must end after it starts (use the same-day 24-hour clock).",
  ],
];

describe("English page", () => {
  it.each(DATE_CASES)("%s keeps its English message for %j", (slug, options, message) => {
    expect(refusal(slug, options)).toBe(message);
  });

  it("keeps the English field name", () => {
    expect(refusal("loan-emi-calculator", {})).toContain("the loan amount");
  });
});

describe("Khmer page", () => {
  let before = "";
  beforeAll(() => {
    before = document.documentElement.lang;
    document.documentElement.lang = "km";
  });
  afterAll(() => {
    document.documentElement.lang = before;
  });

  it.each(CALCULATOR_CASES)("%s names the field in Khmer for %j", (slug, options) => {
    const message = refusal(slug, options);
    expect(message).toMatch(KHMER);
    expect(message).not.toMatch(/\bthe\b/i);
  });

  it.each(DATE_CASES)("%s refuses in Khmer for %j", (slug, options, english) => {
    const message = refusal(slug, options);
    expect(message).toMatch(KHMER);
    expect(message).not.toBe(english);
  });

  it("calls a loan's principal money and leaves the sign-in principal alone", () => {
    expect(contextHeading(kh, "principal", ["payment", "principal", "interest", "balance"])).toBe("ប្រាក់ដើម");
    expect(contextHeading(kh, "principal", ["principal", "role"])).toBeUndefined();
    expect(localizeCategoryText(kh, "Principal")).toContain("principal");
  });

  it("calls a time span's amount a duration and leaves money amounts alone", () => {
    expect(contextHeading(kh, "amount", ["amount", "isoWeek"])).toBe("ចំនួនពេលវេលា");
    expect(contextHeading(kh, "amount", ["amount", "taxAmount"])).toBeUndefined();
  });

  it("translates the percentage direction", () => {
    for (const word of ["increase", "decrease"]) {
      expect(engineText(kh, word)).toMatch(KHMER);
      expect(kh(`screens.calc.v.${word}`)).toMatch(KHMER);
    }
  });

  it("words the form's limit and required messages in Khmer", () => {
    const vi = { t: kh, kh: true };
    const count: OptionField = { name: "count", label: "Count", labelKh: "ចំនួន", type: "number", max: 50 };
    expect(validateOptions([count], { count: 51 }, vi)).toBe("ចំនួន ត្រូវតែយ៉ាងច្រើន 50");
  });

  it.each(["expression", "birthDate"])("asks for %s once its box is emptied instead of answering for the default", (name) => {
    const field: OptionField = { name, label: "Field", type: "text", required: true, default: "1995-08-20" };
    const vi = { t: kh, kh: true };
    expect(validateOptions([field], {}, vi)).toBeNull();
    for (const emptied of ["", " "]) expect(validateOptions([field], { [name]: emptied }, vi)).toMatch(KHMER);
  });
});
