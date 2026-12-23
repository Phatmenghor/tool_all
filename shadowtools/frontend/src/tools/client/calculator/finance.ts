/* Calculator Tools - money (10), ported from shadowtools-worker/app/tools/calc_finance.py.
 * Decimal maths, half-up rounding to cents, fixed two-decimal strings; schedules capped at 1,200 monthly rows. */
import { ClientToolError, choice, noFiles, type Options, type ReportData, type ReportEngine } from "../shared/report";
import {
  CEIL,
  D,
  HALF_UP,
  MAX_SCHEDULE,
  amount,
  dec,
  div,
  integral,
  money as M,
  need,
  num,
  pct,
  plain,
  q2,
  rate,
  type Dec,
} from "../shared/decimal";

const ZERO = new D(0);
const sum = (xs: Dec[]) => xs.reduce((a, b) => a.add(b), ZERO);

function terms(o: Options, yearsDefault: number | null = null, label = "the loan term"): number {
  const t = need(dec(o, "term", { label, def: yearsDefault, positive: true }), label);
  const unit = choice(o, "termUnit", ["years", "months"] as const, "years");
  let months = unit === "years" ? t.mul(12) : t;
  if (!months.isInteger()) months = integral(months);
  if (months.lt(1) || months.gt(MAX_SCHEDULE)) {
    throw new ClientToolError("INVALID_RANGE", "The term must be between 1 month and 100 years (1,200 months).");
  }
  return months.toNumber();
}

function emi(p: Dec, r: Dec, n: number): Dec {
  if (r.isZero()) return p.div(n);
  const f = r.add(1).pow(n);
  return p.mul(r).mul(f).div(f.sub(1));
}

interface Row {
  month: number;
  payment: Dec;
  principal: Dec;
  interest: Dec;
  balance: Dec;
}

/** Returns (scheduled payment, monthly rows, total interest, total paid). Interest is rounded to cents every month. */
export function amortize(p: Dec, annualPct: Dec, n: number, extra: Dec = ZERO): [Dec, Row[], Dec, Dec] {
  const r = annualPct.div(1200);
  const pay = q2(emi(p, r, n));
  let bal = p;
  let totInt = ZERO;
  let totPaid = ZERO;
  const rows: Row[] = [];
  for (let i = 1; i <= n; i++) {
    const interest = q2(bal.mul(r));
    let payI = D.min(pay.add(extra), bal.add(interest));
    if (i === n && extra.isZero()) payI = bal.add(interest);
    const principal = payI.sub(interest);
    bal = bal.sub(principal);
    totInt = totInt.add(interest);
    totPaid = totPaid.add(payI);
    rows.push({ month: i, payment: payI, principal, interest, balance: bal });
    if (bal.lte(0)) break;
  }
  return [pay, rows, totInt, totPaid];
}

function schedOut(rows: Row[], view: "yearly" | "monthly"): ReportData[] {
  if (view === "monthly") {
    return rows.map((r) => ({
      month: r.month,
      payment: M(r.payment),
      principal: M(r.principal),
      interest: M(r.interest),
      balance: M(r.balance),
    }));
  }
  const out: ReportData[] = [];
  for (let y = 0; y < rows.length; y += 12) {
    const ch = rows.slice(y, y + 12);
    out.push({
      year: y / 12 + 1,
      payment: M(sum(ch.map((c) => c.payment))),
      principal: M(sum(ch.map((c) => c.principal))),
      interest: M(sum(ch.map((c) => c.interest))),
      balance: M(ch[ch.length - 1].balance),
    });
  }
  return out;
}

function yearsText(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  const ys = `${y} year${y !== 1 ? "s" : ""}`;
  const ms = `${m} month${m !== 1 ? "s" : ""}`;
  return y ? ys + (m ? ` ${ms}` : "") : ms;
}

export const loanEmiCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const p = need(amount(o, "principal", "the loan amount", { positive: true }), "the loan amount");
  const ar = need(rate(o, "annualRate", "the yearly interest rate", { hi: 100 }), "the interest rate");
  const n = terms(o);
  const ex = amount(o, "extraPayment", "the extra monthly payment", { required: false, def: 0 }) ?? ZERO;
  const view = choice(o, "scheduleView", ["yearly", "monthly"] as const, "yearly");
  const [pay, rows, ti, tp] = amortize(p, ar, n, ex);
  const out: ReportData = {
    loanAmount: M(p),
    monthlyPayment: M(pay),
    totalInterest: M(ti),
    totalPayment: M(tp),
    interestShare: pct(tp.isZero() ? ZERO : ti.div(tp).mul(100)),
    monthsToPay: rows.length,
    payoffTime: yearsText(rows.length),
  };
  if (ex.gt(0)) {
    const [, , ti0] = amortize(p, ar, n, ZERO);
    out.extraPayment = M(ex);
    out.interestSaved = M(ti0.sub(ti));
    out.monthsSaved = n - rows.length;
  }
  out.schedule = schedOut(rows, view);
  return out;
};

export const mortgageCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const price = need(amount(o, "homePrice", "the home price", { positive: true }), "the home price");
  const dtype = choice(o, "downPaymentType", ["amount", "percent"] as const, "percent");
  const dv = amount(o, "downPayment", "the down payment", { required: false, def: dtype === "percent" ? 20 : 0 }) ?? ZERO;
  const down = dtype === "percent" ? price.mul(dv).div(100) : dv;
  if (dtype === "percent" && dv.gt(100)) throw new ClientToolError("INVALID_RANGE", "The down payment cannot be more than 100%.");
  if (down.gt(price)) throw new ClientToolError("INVALID_RANGE", "The down payment cannot be more than the home price.");
  const loan = price.sub(down);
  if (loan.lte(0))
    throw new ClientToolError("INVALID_RANGE", "The loan amount is 0, so there is nothing to calculate. Lower the down payment.");
  const ar = need(rate(o, "annualRate", "the yearly interest rate", { hi: 100 }), "the interest rate");
  const n = terms(o, 30);
  const tax = amount(o, "propertyTaxYearly", "the yearly property tax", { required: false, def: 0 }) ?? ZERO;
  const ins = amount(o, "insuranceYearly", "the yearly home insurance", { required: false, def: 0 }) ?? ZERO;
  const hoa = amount(o, "hoaMonthly", "the monthly HOA fee", { required: false, def: 0 }) ?? ZERO;
  const pmiRate = rate(o, "pmiRate", "the yearly PMI rate", { required: false, def: 0, hi: 10 }) ?? ZERO;
  const [pay, rows, ti, tp] = amortize(loan, ar, n);
  const ltv = loan.div(price).mul(100);
  const pmi = ltv.gt(80) ? q2(loan.mul(pmiRate).div(100).div(12)) : ZERO;
  const monthly = pay
    .add(q2(tax.div(12)))
    .add(q2(ins.div(12)))
    .add(q2(hoa))
    .add(pmi);
  return {
    homePrice: M(price),
    downPayment: M(down),
    downPaymentPercent: pct(down.div(price).mul(100)),
    loanAmount: M(loan),
    loanToValuePercent: pct(ltv),
    principalAndInterest: M(pay),
    propertyTaxMonthly: M(tax.div(12)),
    insuranceMonthly: M(ins.div(12)),
    hoaMonthly: M(hoa),
    pmiMonthly: M(pmi),
    totalMonthlyPayment: M(monthly),
    totalInterest: M(ti),
    totalOfPayments: M(tp),
    payoffTime: yearsText(rows.length),
    schedule: schedOut(rows, "yearly"),
  };
};

const FREQ = { daily: 365, weekly: 52, monthly: 12, quarterly: 4, semiannually: 2, annually: 1 } as const;
type Freq = keyof typeof FREQ;

export const compoundInterestCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const p = need(amount(o, "principal", "the starting amount", { required: false, def: 0 }), "the starting amount");
  const contrib = amount(o, "monthlyContribution", "the monthly contribution", { required: false, def: 0 }) ?? ZERO;
  if (p.isZero() && contrib.isZero())
    throw new ClientToolError("MISSING_OPTION", "Please enter a starting amount or a monthly contribution.");
  const ar = need(rate(o, "annualRate", "the yearly interest rate", { hi: 100 }), "the interest rate");
  const years = need(dec(o, "years", { label: "the number of years", positive: true, hi: 100 }), "the number of years");
  const months = Math.max(1, integral(years.mul(12)).toNumber());
  const freq = choice(o, "compounding", Object.keys(FREQ) as Freq[], "monthly");
  const start = choice(o, "contributionTiming", ["end", "start"] as const, "end") === "start";
  const m = new D(FREQ[freq]);
  const i = ar.div(100).div(m).add(1).pow(m.div(12)).sub(1); // effective monthly rate
  let bal = p;
  let totC = p;
  const rows: ReportData[] = [];
  let yStart = p;
  let yContrib = ZERO;
  let yInt = ZERO;
  for (let k = 1; k <= months; k++) {
    if (start) {
      bal = bal.add(contrib);
      yContrib = yContrib.add(contrib);
      totC = totC.add(contrib);
    }
    const interest = bal.mul(i);
    bal = bal.add(interest);
    yInt = yInt.add(interest);
    if (!start) {
      bal = bal.add(contrib);
      yContrib = yContrib.add(contrib);
      totC = totC.add(contrib);
    }
    if (k % 12 === 0 || k === months) {
      rows.push({
        year: Math.floor((k + 11) / 12),
        startBalance: M(yStart),
        contributions: M(yContrib),
        interest: M(yInt),
        endBalance: M(bal),
      });
      [yStart, yContrib, yInt] = [bal, ZERO, ZERO];
    }
  }
  const apy = ar.div(100).div(m).add(1).pow(m).sub(1).mul(100);
  return {
    startingAmount: M(p),
    futureValue: M(bal),
    totalContributions: M(totC),
    totalInterest: M(bal.sub(totC)),
    effectiveAnnualRatePercent: pct(apy, 4),
    compounding: freq,
    months,
    yearByYear: rows,
  };
};

export const simpleInterestCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const p = need(amount(o, "principal", "the amount", { positive: true }), "the amount");
  const ar = need(rate(o, "annualRate", "the yearly interest rate", { hi: 1000 }), "the interest rate");
  const t = need(dec(o, "time", { label: "the time", positive: true, hi: 100000 }), "the time");
  const unit = choice(o, "timeUnit", ["years", "months", "days"] as const, "years");
  const yrs = unit === "years" ? t : unit === "months" ? t.div(12) : t.div(365);
  if (yrs.gt(1000)) throw new ClientToolError("INVALID_RANGE", "The time cannot be more than 1,000 years.");
  const perYear = p.mul(ar).div(100);
  const interest = perYear.mul(yrs);
  const out: ReportData = {
    principal: M(p),
    interest: M(interest),
    totalAmount: M(p.add(interest)),
    timeInYears: num(yrs, 6),
    interestPerYear: M(perYear),
  };
  const rows: ReportData[] = [];
  for (let y = 1; yrs.gt(y - 1) && y <= 50; y++) {
    const part = D.min(1, yrs.sub(y - 1));
    rows.push({ year: y, interestThisYear: M(perYear.mul(part)), totalSoFar: M(p.add(perYear.mul(D.min(y, yrs)))) });
  }
  if (rows.length) out.yearByYear = rows;
  return out;
};

export const roiInvestmentCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const inv = need(amount(o, "initialInvestment", "the amount invested", { positive: true }), "the amount invested");
  const fin = need(amount(o, "finalValue", "the final value"), "the final value");
  const costs = amount(o, "extraCosts", "the extra costs", { required: false, def: 0 }) ?? ZERO;
  const yrs = dec(o, "years", { label: "the number of years", positive: true, hi: 200 });
  const cost = inv.add(costs);
  const gain = fin.sub(cost);
  const out: ReportData = {
    totalCost: M(cost),
    finalValue: M(fin),
    netProfit: M(gain),
    roiPercent: pct(gain.div(cost).mul(100), 4),
    multiple: num(fin.div(cost), 4),
    result: gain.gt(0) ? "profit" : gain.lt(0) ? "loss" : "break-even",
  };
  if (yrs !== null) {
    if (fin.gt(0)) out.annualisedReturnPercent = pct(fin.div(cost).pow(new D(1).div(yrs)).sub(1).mul(100), 4);
    out.years = num(yrs, 4);
    out.profitPerYear = M(gain.div(yrs));
  }
  return out;
};

export const profitMarginMarkupCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const mode = choice(o, "mode", ["fromCostPrice", "fromCostMargin", "fromCostMarkup", "fromPriceMargin"] as const, "fromCostPrice");
  let cost: Dec;
  let price: Dec;
  const costIn = () => need(amount(o, "cost", "the cost", { positive: true }), "the cost");
  const priceIn = () => need(amount(o, "sellingPrice", "the selling price", { positive: true }), "the selling price");
  const marginIn = () => need(dec(o, "marginPercent", { label: "the profit margin %", lo: 0, hi: 99.99 }), "the profit margin %");
  if (mode === "fromCostPrice") {
    cost = costIn();
    price = priceIn();
  } else if (mode === "fromCostMargin") {
    cost = costIn();
    price = cost.div(new D(1).sub(marginIn().div(100)));
  } else if (mode === "fromCostMarkup") {
    cost = costIn();
    const mk = need(dec(o, "markupPercent", { label: "the markup %", lo: 0, hi: 100000 }), "the markup %");
    price = cost.mul(mk.div(100).add(1));
  } else {
    price = priceIn();
    cost = price.mul(new D(1).sub(marginIn().div(100)));
  }
  const profit = price.sub(cost);
  return {
    cost: M(cost),
    sellingPrice: M(price),
    profit: M(profit),
    marginPercent: pct(profit.div(price).mul(100), 4),
    markupPercent: pct(div(profit, cost, "the cost").mul(100), 4),
    note: "Margin is profit as a share of the selling price. Markup is profit as a share of the cost.",
  };
};

export const discountCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const price = need(amount(o, "originalPrice", "the original price"), "the original price");
  const d1 = need(rate(o, "discountPercent", "the discount %", { hi: 100 }), "the discount %");
  const d2 = rate(o, "extraDiscountPercent", "the extra discount %", { required: false, def: 0, hi: 100 }) ?? ZERO;
  const tax = rate(o, "taxPercent", "the tax %", { required: false, def: 0, hi: 100 }) ?? ZERO;
  const after1 = price.mul(new D(1).sub(d1.div(100)));
  const after2 = after1.mul(new D(1).sub(d2.div(100)));
  const final = after2.mul(tax.div(100).add(1));
  const out: ReportData = {
    originalPrice: M(price),
    priceAfterDiscount: M(after2),
    youSave: M(price.sub(after2)),
    totalDiscountPercent: pct(price.isZero() ? ZERO : div(price.sub(after2), price, "the original price").mul(100), 4),
  };
  if (tax.gt(0)) {
    out.taxAmount = M(after2.mul(tax).div(100));
    out.finalPriceWithTax = M(final);
  }
  return out;
};

export const salesTaxVatCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const amt = need(amount(o, "amount", "the amount"), "the amount");
  const r = need(rate(o, "ratePercent", "the tax rate %", { hi: 100 }), "the tax rate %");
  const mode = choice(o, "mode", ["add", "remove"] as const, "add");
  let net: Dec;
  let tax: Dec;
  let gross: Dec;
  if (mode === "add") {
    net = amt;
    tax = amt.mul(r).div(100);
    gross = net.add(tax);
  } else {
    gross = amt;
    net = amt.div(r.div(100).add(1));
    tax = gross.sub(net);
  }
  return {
    priceBeforeTax: M(net),
    taxAmount: M(tax),
    priceWithTax: M(gross),
    ratePercent: pct(r, 4),
    mode: mode === "add" ? "tax added to the price" : "tax taken out of the price",
  };
};

export const tipBillSplitCalculator: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const bill = need(amount(o, "bill", "the bill amount"), "the bill amount");
  const tipp = rate(o, "tipPercent", "the tip %", { required: false, def: 15, hi: 100 }) ?? ZERO;
  const people = (dec(o, "people", { label: "the number of people", def: 1, integer: true, lo: 1, hi: 1000 }) ?? new D(1)).toNumber() || 1;
  const rnd = choice(o, "roundPerPerson", ["none", "up", "nearest"] as const, "none");
  const tip = bill.mul(tipp).div(100);
  const total = bill.add(tip);
  let per = total.div(people);
  if (rnd === "up") per = integral(per, CEIL);
  else if (rnd === "nearest") per = integral(per, HALF_UP);
  const grand = rnd !== "none" ? per.mul(people) : total;
  return {
    bill: M(bill),
    tipPercent: pct(tipp, 4),
    tipAmount: M(tip),
    totalWithTip: M(total),
    people,
    eachPersonPays: M(per),
    tipPerPerson: M(tip.div(people)),
    totalPaidAfterRounding: M(grand),
    extraTipFromRounding: M(grand.sub(total)),
  };
};

export const salaryHourlyConverter: ReportEngine = ({ options: o, files }) => {
  noFiles(files);
  const amt = need(amount(o, "amount", "the amount", { positive: true }), "the amount");
  const frm = choice(o, "from", ["hourly", "daily", "weekly", "monthly", "yearly"] as const, "hourly");
  const hpw = dec(o, "hoursPerWeek", { label: "the hours per week", def: 40, positive: true, hi: 168 }) as Dec;
  const dpw = dec(o, "daysPerWeek", { label: "the days per week", def: 5, positive: true, hi: 7 }) as Dec;
  const wpy = dec(o, "weeksPerYear", { label: "the paid weeks per year", def: 52, positive: true, hi: 52 }) as Dec;
  if (hpw.div(dpw).gt(24)) {
    throw new ClientToolError("INVALID_RANGE", "That is more than 24 hours a day. Check the hours per week and days per week.");
  }
  const year = {
    hourly: amt.mul(hpw).mul(wpy),
    daily: amt.mul(dpw).mul(wpy),
    weekly: amt.mul(wpy),
    monthly: amt.mul(12),
    yearly: amt,
  }[frm];
  return {
    hourly: M(year.div(hpw.mul(wpy))),
    daily: M(year.div(dpw.mul(wpy))),
    weekly: M(year.div(wpy)),
    everyTwoWeeks: M(year.div(wpy).mul(2)),
    monthly: M(year.div(12)),
    yearly: M(year),
    basis: `${plain(hpw, 2)} hours a week, ${plain(dpw, 2)} days a week, ${plain(wpy, 2)} paid weeks a year`,
  };
};
