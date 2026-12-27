/* Known answers for the calculator, unit, date/time and text tools: hand calculation, textbook values, plain-JS second
 * implementations and Intl. Nothing here is copied from the engines' own output. */
import { describe, expect, it } from "vitest";
import { CALCULATOR_ENGINES } from "..";
import { UNIT_ENGINES } from "../../units";
import { DATETIME_ENGINES } from "../../datetime";
import { TEXT_ENGINES } from "../../text";

const ALL = { ...CALCULATOR_ENGINES, ...UNIT_ENGINES, ...DATETIME_ENGINES, ...TEXT_ENGINES };
async function run(slug: string, o: Record<string, unknown>): Promise<any> {
  return ALL[slug]({ text: typeof o.input === "string" ? o.input : "", options: o, files: [] });
}
function k(slug: string, oracle: string, o: Record<string, unknown>, want: Record<string, unknown> | string | ((r: any) => void)) {
  it(`[${slug}] ${oracle} | ${JSON.stringify(o).slice(0, 70)}`, async () => {
    const r = await run(slug, o);
    if (typeof want === "function") want(r);
    else if (typeof want === "string") expect(r.text).toBe(want);
    else expect(r).toMatchObject(want);
  });
}
function rejects(slug: string, o: Record<string, unknown>) {
  it(`[${slug}] rejects invalid | ${JSON.stringify(o).slice(0, 60)}`, async () => {
    await expect((async () => run(slug, o))()).rejects.toThrow();
  });
}
const near = (got: unknown, want: number, rel = 1e-10) =>
  expect(Math.abs(Number(got) - want)).toBeLessThanOrEqual(Math.abs(want) * rel + 1e-12);

describe("calculators", () => {
  const sci = "scientific-calculator";
  const ex: [string, string, string?][] = [
    ["2+3*4", "14"],
    ["(2+3)*4", "20"],
    ["sqrt(144)", "12"],
    ["factorial(20)", "2432902008176640000"],
    ["2^100", (2n ** 100n).toString()],
    ["-7//2", "-4"],
    ["-7%3", "2"],
    ["comb(52,5)", "2598960"],
    ["perm(5,2)", "20"],
    ["gcd(84,36)", "12"],
    ["lcm(4,6)", "12"],
  ];
  for (const [expression, answer] of ex) k(sci, "hand/BigInt", { expression }, { answer });
  k(sci, "sin 30 deg = 1/2", { expression: "sin(30)" }, (r) => near(r.answer, 0.5));
  k(sci, "sin pi/2 rad = 1", { expression: "sin(pi/2)", angle: "rad" }, (r) => near(r.answer, 1));
  k(sci, "log10 1000 = 3", { expression: "log(1000,10)" }, (r) => near(r.answer, 3));
  k(sci, "ln e = 1", { expression: "ln(e)" }, (r) => near(r.answer, 1));
  for (const expression of ["1/0", "sqrt(-1)", "2+", "process.exit(1)", "factorial(-1)", "9^9^9"]) rejects(sci, { expression });

  const pc = "percentage-calculator";
  k(pc, "hand", { mode: "percentOf", valueA: 15, valueB: 200 }, { resultValue: 30 });
  k(pc, "hand", { mode: "whatPercent", valueA: 30, valueB: 200 }, { answer: "15%" });
  k(pc, "hand", { mode: "change", valueA: 80, valueB: 100 }, { answer: "25%", direction: "increase" });
  k(pc, "hand", { mode: "increase", valueA: 10, valueB: 50 }, { resultValue: 55, difference: 5 });
  k(pc, "hand", { mode: "decrease", valueA: 10, valueB: 50 }, { resultValue: 45 });
  k(pc, "hand", { mode: "reverse", valueA: 30, valueB: 15 }, { resultValue: 200 });
  rejects(pc, { mode: "whatPercent", valueA: 1, valueB: 0 });

  const annuity = (p: number, apr: number, n: number) => (p * (apr / 1200)) / (1 - (1 + apr / 1200) ** -n);
  const loan = "loan-emi-calculator";
  k(loan, "annuity formula", { principal: 100000, annualRate: 6, term: 30 }, (r) => {
    expect(r.monthlyPayment).toBe(annuity(100000, 6, 360).toFixed(2));
    near(r.totalInterest, annuity(100000, 6, 360) * 360 - 100000, 1e-4);
    near(r.schedule[29].balance, 0);
  });
  k(
    loan,
    "zero interest",
    { principal: 1200, annualRate: 0, term: 12, termUnit: "months" },
    { monthlyPayment: "100.00", totalInterest: "0.00" },
  );
  rejects(loan, { principal: -5, annualRate: 6, term: 10 });
  k(
    "mortgage-calculator",
    "annuity formula + tax/12 + insurance/12",
    { homePrice: 400000, downPayment: 20, annualRate: 7, propertyTaxYearly: 4800, insuranceYearly: 1200 },
    {
      loanAmount: "320000.00",
      principalAndInterest: annuity(320000, 7, 360).toFixed(2),
      totalMonthlyPayment: (Number(annuity(320000, 7, 360).toFixed(2)) + 500).toFixed(2),
    },
  );
  rejects("mortgage-calculator", { homePrice: 100, downPayment: 100, annualRate: 5 });

  const ci = "compound-interest-calculator";
  k(
    ci,
    "1000*1.01^12",
    { principal: 1000, annualRate: 12, years: 1 },
    { futureValue: (1000 * 1.01 ** 12).toFixed(2), effectiveAnnualRatePercent: 12.6825 },
  );
  k(ci, "1000*1.1^2", { principal: 1000, annualRate: 10, years: 2, compounding: "annually" }, { futureValue: "1210.00" });
  k(
    ci,
    "ordinary annuity",
    { principal: 0, monthlyContribution: 100, annualRate: 12, years: 1 },
    { futureValue: ((100 * (1.01 ** 12 - 1)) / 0.01).toFixed(2), totalContributions: "1200.00" },
  );
  k(
    ci,
    "annuity due",
    { principal: 0, monthlyContribution: 100, annualRate: 12, years: 1, contributionTiming: "start" },
    { futureValue: ((100 * (1.01 ** 12 - 1) * 1.01) / 0.01).toFixed(2) },
  );
  rejects(ci, { principal: 0, annualRate: 5, years: 1 });

  k(
    "discount-calculator",
    "80 -25% -10% +10% tax",
    { originalPrice: 80, discountPercent: 25, extraDiscountPercent: 10, taxPercent: 10 },
    {
      priceAfterDiscount: "54.00",
      youSave: "26.00",
      totalDiscountPercent: 32.5,
      taxAmount: "5.40",
      finalPriceWithTax: "59.40",
    },
  );
  rejects("discount-calculator", { originalPrice: 80, discountPercent: 120 });
  const tax = "sales-tax-vat-calculator";
  k(tax, "hand", { amount: 100, ratePercent: 10 }, { taxAmount: "10.00", priceWithTax: "110.00" });
  k(tax, "VAT removed: 110/1.1", { amount: 110, ratePercent: 10, mode: "remove" }, { priceBeforeTax: "100.00", taxAmount: "10.00" });
  rejects(tax, { amount: "abc", ratePercent: 10 });
  const tip = "tip-bill-split-calculator";
  k(tip, "115/3", { bill: 100, tipPercent: 15, people: 3 }, { tipAmount: "15.00", totalWithTip: "115.00", eachPersonPays: "38.33" });
  k(
    tip,
    "rounded up",
    { bill: 100, tipPercent: 15, people: 3, roundPerPerson: "up" },
    { eachPersonPays: "39.00", totalPaidAfterRounding: "117.00", extraTipFromRounding: "2.00" },
  );
  rejects(tip, { bill: 100, people: 0 });

  const age = "age-calculator";
  const born = Date.UTC(1990, 4, 15);
  const on = Date.UTC(2026, 11, 27);
  k(
    age,
    "Date.UTC + Intl weekday",
    { birthDate: "1990-05-15", onDate: "2026-12-27" },
    {
      age: "36 years, 7 months, 12 days",
      days: (on - born) / 86400000,
      bornOnA: new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(born),
      nextBirthday: "2027-05-15",
      daysUntilNextBirthday: (Date.UTC(2027, 4, 15) - on) / 86400000,
    },
  );
  k(
    age,
    "month end: 31 Jan to 1 Mar is 1 month 1 day",
    { birthDate: "2025-01-31", onDate: "2025-03-01" },
    { age: "0 years, 1 months, 1 days", days: 29 },
  );
  k(
    age,
    "leap-day birth",
    { birthDate: "2000-02-29", onDate: "2026-02-28" },
    { age: "25 years, 11 months, 30 days", nextBirthday: "2026-03-01" },
  );
  it("[age-calculator] no negative parts for any pair in 2024-2025", async () => {
    for (let a = 0; a < 731; a += 1) {
      const b = new Date(Date.UTC(2024, 0, 1 + a)).toISOString().slice(0, 10);
      for (const onDate of ["2026-03-01", "2026-02-28", "2026-05-01"])
        expect((await run(age, { birthDate: b, onDate })).age).not.toContain("-");
    }
  });
  rejects(age, { birthDate: "2027-01-01", onDate: "2026-01-01" });
  rejects(age, { birthDate: "2025-02-30" });

  const bmi = "bmi-calculator";
  k(
    bmi,
    "w/m^2 metric",
    { weight: 70, height: 175 },
    { bmi: Number((70 / 1.75 ** 2).toFixed(1)), category: "Healthy weight", healthyWeightRange: "56.7 kg to 76.5 kg" },
  );
  k(
    bmi,
    "imperial with exact lb/in",
    { units: "imperial", weight: 150, heightFeet: 5, heightInches: 9 },
    { bmi: Number(((150 * 0.45359237) / (69 * 0.0254) ** 2).toFixed(1)) },
  );
  k(bmi, "Asian cut-off 23", { weight: 70, height: 170, standard: "asian" }, { category: "Overweight" });
  rejects(bmi, { weight: 0, height: 170 });
});

describe("unit converters: every unit against its published definition", () => {
  const lb = 0.45359237;
  const gal = 3.785411784;
  const igal = 4.54609;
  const si = (n: number) => 1000 ** n;
  const bin = (n: number) => 1024 ** n;
  const tables: Record<string, [string, Record<string, number>]> = {
    "length-distance-converter": [
      "m",
      {
        nm: 1e-9,
        um: 1e-6,
        mm: 1e-3,
        cm: 0.01,
        m: 1,
        km: 1000,
        in: 0.0254,
        ft: 0.3048,
        yd: 0.9144,
        mi: 1609.344,
        nmi: 1852,
        mil: 0.0000254,
        fathom: 1.8288,
        furlong: 201.168,
        angstrom: 1e-10,
        au: 149597870700,
        ly: 9460730472580800,
      },
    ],
    "weight-mass-converter": [
      "kg",
      {
        ug: 1e-9,
        mg: 1e-6,
        g: 1e-3,
        kg: 1,
        t: 1000,
        oz: lb / 16,
        lb,
        st: lb * 14,
        ton_us: lb * 2000,
        ton_uk: lb * 2240,
        ct: 0.0002,
        gr: lb / 7000,
        ozt: 0.0311034768,
      },
    ],
    "area-converter": [
      "m2",
      {
        mm2: 1e-6,
        cm2: 1e-4,
        m2: 1,
        ha: 1e4,
        km2: 1e6,
        in2: 0.0254 ** 2,
        ft2: 0.3048 ** 2,
        yd2: 0.9144 ** 2,
        ac: 4046.8564224,
        mi2: 1609.344 ** 2,
      },
    ],
    "volume-capacity-converter": [
      "l",
      {
        ml: 0.001,
        l: 1,
        m3: 1000,
        cm3: 0.001,
        us_tsp: gal / 768,
        us_tbsp: gal / 256,
        us_floz: gal / 128,
        us_cup: gal / 16,
        us_pt: gal / 8,
        us_qt: gal / 4,
        us_gal: gal,
        imp_floz: igal / 160,
        imp_pt: igal / 8,
        imp_qt: igal / 4,
        imp_gal: igal,
        ft3: 28.316846592,
        in3: 0.016387064,
        bbl: gal * 42,
      },
    ],
    "speed-velocity-converter": [
      "ms",
      { ms: 1, kmh: 1 / 3.6, mph: 0.44704, kn: 1852 / 3600, fts: 0.3048, cms: 0.01, mach: 340.29, c: 299792458 },
    ],
    "data-storage-converter": [
      "byte",
      {
        bit: 1 / 8,
        nibble: 0.5,
        byte: 1,
        kB: si(1),
        MB: si(2),
        GB: si(3),
        TB: si(4),
        PB: si(5),
        EB: si(6),
        KiB: bin(1),
        MiB: bin(2),
        GiB: bin(3),
        TiB: bin(4),
        PiB: bin(5),
        EiB: bin(6),
        kbit: si(1) / 8,
        Mbit: si(2) / 8,
        Gbit: si(3) / 8,
        Tbit: si(4) / 8,
      },
    ],
    "css-typography-unit-converter": [
      "px",
      {
        px: 1,
        pt: 96 / 72,
        pc: 16,
        in: 96,
        cm: 96 / 2.54,
        mm: 96 / 25.4,
        q: 96 / 101.6,
        em: 16,
        rem: 16,
        pct: 0.16,
        vw: 19.2,
        vh: 10.8,
        vmin: 10.8,
        vmax: 19.2,
      },
    ],
  };
  for (const [slug, [base, table]] of Object.entries(tables)) {
    for (const [unit, factor] of Object.entries(table))
      k(slug, "unit definition", { value: 7, from_unit: unit, to_unit: base, all_units: false }, (r) => near(r.converted, 7 * factor));
    k(slug, "inverse direction", { value: 7, from_unit: base, to_unit: Object.keys(table)[3], all_units: false }, (r) =>
      near(r.converted, 7 / Object.values(table)[3]),
    );
    rejects(slug, { value: "abc", from_unit: base, to_unit: base });
    rejects(slug, { value: 1, from_unit: "nope", to_unit: base });
  }
  const t = "temperature-converter";
  for (const [value, from_unit, to_unit, want] of [
    [100, "C", "F", 212],
    [32, "F", "C", 0],
    [-40, "C", "F", -40],
    [0, "K", "C", -273.15],
    [0, "C", "R", 491.67],
    [100, "C", "Re", 80],
    [98.6, "F", "C", 37],
    [300, "K", "F", 80.33],
  ] as const)
    k(t, "scale definitions", { value, from_unit, to_unit }, (r) => near(r.converted, want));
  rejects(t, { value: -274, from_unit: "C", to_unit: "F" });
});

describe("date and time", () => {
  const tz = "timezone-converter";
  const intl = (iso: string, zone: string) =>
    new Intl.DateTimeFormat("sv-SE", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  for (const [dateTime, fromZone, utcIso, to] of [
    ["2026-03-05 09:00", "Asia/Phnom_Penh", "2026-03-05T02:00:00Z", "Europe/London"],
    ["2026-07-15 12:00", "America/New_York", "2026-07-15T16:00:00Z", "Asia/Kolkata"],
    ["2026-01-15 23:30", "Europe/Paris", "2026-01-15T22:30:00Z", "Australia/Sydney"],
  ])
    k(tz, "Intl (ICU)", { dateTime, fromZone, toZones: to }, (r) => expect(r.conversions[0].localTime).toContain(intl(utcIso, to)));
  k(tz, "repeated hour flagged", { dateTime: "2026-11-01 01:30", fromZone: "America/New_York", toZones: "UTC" }, { happensTwice: true });
  rejects(tz, { dateTime: "2026-01-01 00:00", fromZone: "Mars/Base", toZones: "UTC" });
  rejects(tz, { dateTime: "2026-02-30 00:00", fromZone: "UTC", toZones: "UTC" });

  const wc = "world-clock-meeting-planner";
  k(wc, "09-17 overlap UTC+0/UTC+7 is one 60-min start", { zones: "Europe/London\nAsia/Phnom_Penh", date: "2026-03-05" }, (r) => {
    expect(r.goodStartTimes).toBe(1);
    expect(r.slots[0].startInFirstZone).toBe("09:00");
    expect(r.slots[0].atEachZone).toContain("16:00");
  });
  k(wc, "same zone: 09:00..16:00 every 30 min = 15 starts", { zones: "UTC\nUTC", date: "2026-03-05" }, { goodStartTimes: 15 });
  k(wc, "UTC+0 and UTC+12 never overlap", { zones: "UTC\nUTC+12:00", date: "2026-03-05" }, { goodStartTimes: 0 });
  rejects(wc, { zones: "UTC", date: "2026-03-05" });

  const as = "add-subtract-time-calculator";
  k(as, "month end clamps", { start: "2026-01-31", months: 1 }, (r) => expect(r.answer).toContain("2026-02-28"));
  k(as, "leap year clamp", { start: "2024-02-29", years: 1 }, (r) => expect(r.answer).toContain("2025-02-28"));
  k(as, "DST spring forward: 01:30 + 1h = 03:30", { start: "2026-03-08 01:30", zone: "America/New_York", hours: 1 }, (r) =>
    expect(r.answer).toContain("2026-03-08 03:30"),
  );
  k(as, "Date.UTC arithmetic", { start: "2026-01-01 00:00", operation: "subtract", days: 1, seconds: 1 }, (r) =>
    expect(r.answer).toContain(new Date(Date.UTC(2026, 0, 1) - 86401000).toISOString().slice(0, 19).replace("T", " ")),
  );
  rejects(as, { start: "2026-01-01" });
  rejects(as, { start: "9999-12-31", days: 2 });

  const wd = "working-days-calculator";
  const weekdays = Array.from({ length: 31 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).getUTCDay()).filter(
    (d) => d !== 0 && d !== 6,
  ).length;
  k(
    wd,
    "count by Date.getUTCDay",
    { startDate: "2026-01-01", endDate: "2026-01-31" },
    { workingDays: weekdays, weekendDays: 31 - weekdays },
  );
  k(
    wd,
    "two weekday holidays",
    { startDate: "2026-01-01", endDate: "2026-01-31", holidays: "2026-01-01\n2026-01-07" },
    { workingDays: weekdays - 2 },
  );
  k(wd, "Fri + 5 working days", { startDate: "2026-01-02", addWorkingDays: 5 }, { resultDate: "2026-01-09", resultWeekday: "Friday" });
  rejects(wd, { startDate: "2026-02-01", endDate: "2026-01-01" });

  const cd = "countdown-target-calculator";
  k(
    cd,
    "non-leap year length",
    { now: "2026-01-01 00:00", target: "2026-12-31 23:59:59" },
    { days: 364, hours: 23, minutes: 59, seconds: 59, alreadyPassed: false },
  );
  k(cd, "past target", { now: "2026-01-02 00:00", target: "2026-01-01 00:00" }, { days: 1, totalSeconds: 86400, alreadyPassed: true });
  rejects(cd, { target: "soon" });
});

describe("text", () => {
  const sp = "remove-extra-spaces";
  k(sp, "hand", { input: "  a   b\t c  \nសួស្តី    ពិភពលោក " }, "a b c\nសួស្តី ពិភពលោក");
  k(sp, "keep indent", { input: "    a    b", keepIndent: true }, "    a b");
  rejects(sp, { input: "" });
  const br = "remove-line-breaks";
  k(br, "hand", { input: "a\r\nb\nc" }, "a b c");
  k(br, "comma", { input: "a\nb", replaceWith: "comma" }, "a, b");
  k(br, "paragraphs kept, Khmer", { input: "មួយ\nពីរ\n\nបី", keepParagraphs: true }, "មួយ ពីរ\n\nបី");
  rejects(br, { input: "" });
  const em = "remove-empty-lines";
  k(em, "hand", { input: "a\n\n  \nb\n" }, "a\nb");
  k(em, "collapse", { input: "\n\na\n\n\n\nb\n\n", mode: "collapse" }, "a\n\nb");
  rejects(em, { input: "" });
  const fr = "find-and-replace-text";
  k(fr, "String.replaceAll", { input: "a.b.c", find: ".", replace: "-" }, "a.b.c".replaceAll(".", "-"));
  k(fr, "case-insensitive", { input: "Cat cat", find: "cat", replace: "dog", caseSensitive: false }, "dog dog");
  k(fr, "whole word", { input: "cat concat cat", find: "cat", replace: "x", mode: "word" }, "x concat x");
  k(fr, "regex groups", { input: "2026-03-05", find: "(\\d+)-(\\d+)-(\\d+)", replace: "\\3/\\2/\\1", mode: "regex" }, "05/03/2026");
  k(fr, "Khmer, limit 1", { input: "ក ក ក", find: "ក", replace: "ខ", maxReplacements: 1 }, "ខ ក ក");
  rejects(fr, { input: "a", find: "(", mode: "regex" });
  const cl = "compare-lists";
  for (const [mode, want] of [
    ["only-a", "a"],
    ["only-b", "d"],
    ["common", "b\nc"],
    ["union", "a\nb\nc\nd"],
    ["different", "a\nd"],
  ])
    k(cl, "set algebra", { input: "a\nb\nc", listB: "B\nc\nd", mode }, want);
  rejects(cl, { input: "a" });
  const ee = "extract-emails";
  k(ee, "hand", { input: "To: a.b+x@example.co.uk, bad@, <c@d.org>. a.b+x@example.co.uk" }, "a.b+x@example.co.uk\nc@d.org");
  k(ee, "json + sort", { input: "z@z.io អ៊ីមែល a@a.io", sort: "az", listFormat: "json" }, (r) =>
    expect(JSON.parse(r.text)).toEqual(["a@a.io", "z@z.io"]),
  );
  rejects(ee, { input: "" });
  const eu = "extract-urls";
  k(
    eu,
    "trailing punctuation and brackets",
    { input: "See (https://a.com/x_(y)). Also www.b.org, ftp://c.net/f!" },
    "https://a.com/x_(y)\nwww.b.org\nftp://c.net/f",
  );
  k(eu, "Khmer full stop ends a URL", { input: "មើល https://example.com។" }, "https://example.com");
  rejects(eu, { input: "" });
  const wf = "word-frequency-counter";
  k(wf, "count by hand", { input: "The cat the CAT dog", format: "json" }, (r) =>
    expect(JSON.parse(r.text)).toMatchObject({
      totalWords: 5,
      uniqueWords: 3,
      words: [
        { word: "cat", count: 2, percent: 40 },
        { word: "the", count: 2, percent: 40 },
        { word: "dog", count: 1, percent: 20 },
      ],
    }),
  );
  k(wf, "csv, Khmer words split by spaces", { input: "ក ខ ក", format: "csv" }, 'rank,word,count,percent\n1,"ក",2,66.67%\n2,"ខ",1,33.33%');
  rejects(wf, { input: "" });
});
