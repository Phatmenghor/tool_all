/* Khmer mode for the Calculator Tools: words, phrases and descriptions in reports are Khmer; English is unchanged. */
import { afterEach, describe, expect, it } from "vitest";
import { CALCULATOR_ENGINES } from "@/tools/client/calculator";

const KHMER = /[\u1780-\u17ff]/;
const setLang = (l: string) => document.documentElement.setAttribute("lang", l);
const run = async (slug: string, options: Record<string, unknown>) =>
  (await CALCULATOR_ENGINES[slug]({ text: "", options, files: [] } as never)) as Record<string, unknown>;
afterEach(() => setLang("en"));

describe("calculator tools in Khmer", () => {
  it("scientific and percentage reports", async () => {
    setLang("km");
    expect((await run("scientific-calculator", { expression: "1+1" })).angleUnit).toBe("ដឺក្រេ");
    const p = await run("percentage-calculator", { mode: "change", valueA: 80, valueB: 100 });
    expect(p.question).toMatch(KHMER);
    expect(p.question).not.toMatch(/change from/);
    expect(p.direction).toMatch(KHMER);
    for (const mode of ["percentOf", "whatPercent", "increase", "decrease", "reverse"]) {
      expect((await run("percentage-calculator", { mode, valueA: 10, valueB: 50 })).question).toMatch(KHMER);
    }
    setLang("en");
    expect((await run("scientific-calculator", { expression: "1+1" })).angleUnit).toBe("degrees");
    const e = await run("percentage-calculator", { mode: "change", valueA: 80, valueB: 100 });
    expect(e.question).toBe("change from 80 to 100");
    expect(e.direction).toBe("increase");
  });
  it("finance reports", async () => {
    setLang("km");
    const l = await run("loan-emi-calculator", { principal: 100000, annualRate: 6, term: 10, extraPayment: 200 });
    expect(l.payoffTime).toBe("8 ឆ្នាំ 1 ខែ");
    const t = await run("sales-tax-vat-calculator", { amount: 100, ratePercent: 10 });
    expect(t.mode).toMatch(KHMER);
    expect(t.mode).not.toMatch(/tax/);
    const c = await run("compound-interest-calculator", { principal: 1000, annualRate: 5, years: 1, compounding: "daily" });
    expect(c.compounding).toBe("ប្រចាំថ្ងៃ");
    const m = await run("mortgage-calculator", { homePrice: 300000, annualRate: 6, term: 30 });
    expect(m.payoffTime).toBe("30 ឆ្នាំ");
    setLang("en");
    expect((await run("loan-emi-calculator", { principal: 100000, annualRate: 6, term: 10, extraPayment: 200 })).payoffTime).toBe(
      "8 years 1 month",
    );
    expect((await run("sales-tax-vat-calculator", { amount: 100, ratePercent: 10, mode: "remove" })).mode).toBe(
      "tax taken out of the price",
    );
    expect(
      (await run("compound-interest-calculator", { principal: 1000, annualRate: 5, years: 1, compounding: "daily" })).compounding,
    ).toBe("daily");
  });
  it("age and BMI reports", async () => {
    setLang("km");
    const a = await run("age-calculator", { birthDate: "1995-08-20", onDate: "2026-12-07" });
    expect(a.age).toBe("31 ឆ្នាំ 3 ខែ 17 ថ្ងៃ");
    expect(a.bornOnA).toBe("ថ្ងៃអាទិត្យ");
    expect(a.nextBirthdayWeekday).toBe("ថ្ងៃសុក្រ");
    const b = await run("bmi-calculator", { weight: 45, height: 180, standard: "asian" });
    const text = JSON.stringify(b);
    expect(text).toMatch(KHMER);
    expect(text).not.toMatch(/Underweight|Healthy weight|Obese|above|gain about|screening| to /);
    expect(b.standard).toMatch(KHMER);
    const ok = await run("bmi-calculator", { weight: 70, height: 175 });
    expect(ok.toReachHealthy).toMatch(KHMER);
    const over = await run("bmi-calculator", { weight: 100, height: 175 });
    expect(over.toReachHealthy).toMatch(/^ត្រូវបន្ថយប្រហែល/);
    setLang("en");
    const e = await run("age-calculator", { birthDate: "1995-08-20", onDate: "2026-12-07" });
    expect(e.age).toBe("31 years, 3 months, 17 days");
    expect(e.bornOnA).toBe("Sunday");
    const eb = await run("bmi-calculator", { weight: 45, height: 180 });
    expect(eb.category).toBe("Underweight");
    expect(eb.toReachHealthy).toBe("gain about 14.9 kg");
    expect(eb.standard).toBe("WHO");
  });
  it("error messages are Khmer", async () => {
    setLang("km");
    for (const [slug, o] of [
      ["scientific-calculator", { expression: "1/0" }],
      ["percentage-calculator", { mode: "whatPercent", valueA: 3, valueB: 0 }],
      ["loan-emi-calculator", { principal: 1000, annualRate: 5, term: 101 }],
      ["age-calculator", { birthDate: "2027-01-01", onDate: "2026-12-07" }],
      ["bmi-calculator", { weight: 70, height: 30 }],
      ["tip-bill-split-calculator", { bill: 50, people: 0 }],
    ] as const) {
      let msg = "";
      try {
        await run(slug, o as never);
      } catch (e) {
        msg = (e as Error).message;
      }
      expect(msg, slug).toMatch(KHMER);
    }
  });
});
