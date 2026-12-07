/* All 20 Real Estate Tools (100% browser-side, port of est_tools.py). */
import Decimal from "decimal.js";
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/real-estate-tools.json";
import { addDays, daysInMonth, diffDays, iso, parseIsoDate, WEEKDAYS, weekday, type Ymd } from "../shared/dates";
import { pyRound } from "../shared/py";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const rPy = (x: number, nd = 0) => Number(pyRound(x, nd));
const fN = (x: number, nd: number) => rPy(x, nd).toFixed(nd);
const gFmt = (x: number) => String(Number(x.toPrecision(6)));

function m2(x: number): string {
  const v = Object.is(x, -0) ? 0 : x;
  return new Decimal(String(v)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

const p2 = (x: number) => `${m2(x)}%`;

function pmt(principal: number, annualPct: number, years: number): number {
  const n = rPy(years * 12);
  const r = annualPct / 1200;
  if (n <= 0) throw xErr("INVALID_TERM", "The loan term must be at least one month.");
  if (r === 0) return principal / n;
  return (principal * r) / (1 - (1 + r) ** -n);
}

function balanceAfter(principal: number, annualPct: number, years: number, k: number): number {
  const r = annualPct / 1200;
  const pay = pmt(principal, annualPct, years);
  if (r === 0) return Math.max(principal - pay * k, 0);
  return Math.max(principal * (1 + r) ** k - (pay * ((1 + r) ** k - 1)) / r, 0);
}

function parseD(s: string, label: string): Ymd {
  const d = parseIsoDate(String(s).trim());
  if (!d) throw xErr("INVALID_DATE", `${label} must be a date like 2026-03-11.`);
  return d;
}

const AREA_SQM: Record<string, number> = {
  sqm: 1.0,
  sqft: 0.09290304,
  acre: 4046.8564224,
  hectare: 10000.0,
  sqkm: 1e6,
  sqyd: 0.83612736,
};

export const EST_ENGINES = xkitEngine(catalog, {
  "rental-yield-cap-rate-calculator": (p) => {
    const gross = p.rent * 12;
    const egi = gross * (1 - p.vacancy / 100);
    const noi = egi - p.expenses;
    const cost = p.price + p.buy_costs;
    return {
      answer: `Cap rate ${p2((noi / p.price) * 100)}, gross yield ${p2((gross / p.price) * 100)}`,
      grossYieldPercent: fN((gross / p.price) * 100, 2),
      capRatePercent: fN((noi / p.price) * 100, 2),
      netYieldPercent: fN((noi / cost) * 100, 2),
      annualGrossRent: m2(gross),
      vacancyLoss: m2(gross - egi),
      effectiveGrossIncome: m2(egi),
      operatingExpenses: m2(p.expenses),
      netOperatingIncome: m2(noi),
      monthlyNoi: m2(noi / 12),
      priceToRentYears: gross ? fN(p.price / gross, 1) : "n/a",
      expenseRatioPercent: egi ? fN((p.expenses / egi) * 100, 1) : "n/a",
    };
  },

  "property-cash-flow-roi-calculator": (p) => {
    if (p.down > p.price) throw xErr("INVALID_DOWN", "The down payment cannot be more than the price.");
    const loan = p.price - p.down;
    const pay = loan ? pmt(loan, p.rate, p.years) : 0.0;
    const eff = p.rent * (1 - p.vacancy / 100);
    const opexM = (p.rent * p.maintenance) / 100 + p.tax / 12 + p.insurance / 12 + p.hoa;
    const noiM = eff - opexM;
    const cfM = noiM - pay;
    const cashIn = p.down + p.closing;
    const coc = cashIn ? ((cfM * 12) / cashIn) * 100 : 0.0;
    const dscr = pay ? noiM / pay : null;
    const one = (p.rent / p.price) * 100;
    const fiftyOpex = p.rent * 0.5;
    const d: Record<string, unknown> = {
      answer: `Cash flow ${m2(cfM)}/month, cash-on-cash ${p2(coc)}`,
      loanAmount: m2(loan),
      monthlyMortgagePayment: m2(pay),
      effectiveRent: m2(eff),
      operatingExpensesMonthly: m2(opexM),
      noiMonthly: m2(noiM),
      monthlyCashFlow: m2(cfM),
      annualCashFlow: m2(cfM * 12),
      cashInvested: m2(cashIn),
      cashOnCashPercent: fN(coc, 2),
      capRatePercent: fN(((noiM * 12) / p.price) * 100, 2),
      dscr: dscr !== null ? fN(dscr, 2) : "no loan",
      rentToPricePercent: fN(one, 2),
      onePercentRule: one >= 1 ? "passes" : "fails",
      fiftyPercentRuleOpexBudget: m2(fiftyOpex),
      fiftyPercentRuleActualOpex: m2(opexM),
      fiftyPercentRule: opexM < fiftyOpex ? "expenses under 50% of rent" : "expenses are 50% of rent or more",
    };
    if (dscr !== null) {
      d.dscrNote = dscr >= 1.2 ? "Lenders usually want 1.20 or more." : "Below the 1.20 most lenders want.";
    }
    return d;
  },

  "rent-vs-buy-comparison-calculator": (p) => {
    const down = (p.price * p.down_pct) / 100;
    const loan = p.price - down;
    const pay = loan ? pmt(loan, p.rate, p.loan_years) : 0.0;
    const mr = (1 + p.invest_return / 100) ** (1 / 12) - 1;
    const ar = (1 + p.appreciation / 100) ** (1 / 12) - 1;
    const gr = (1 + p.rent_growth / 100) ** (1 / 12) - 1;
    let portBuy = 0.0;
    let portRent = down;
    let value = p.price;
    let rent = p.rent;
    const rows: Record<string, unknown>[] = [];
    let be: number | null = null;
    const loanMonths = rPy(p.loan_years * 12);
    for (let mth = 1; mth <= p.years * 12; mth++) {
      value *= 1 + ar;
      const owner = (mth <= loanMonths ? pay : 0.0) + (value * (p.tax_pct + p.maint_pct)) / 1200;
      const diff = owner - rent;
      portBuy *= 1 + mr;
      portRent *= 1 + mr;
      if (diff > 0) portRent += diff;
      else portBuy += -diff;
      if (mth % 12 === 0) {
        const bal = loan ? balanceAfter(loan, p.rate, p.loan_years, mth) : 0.0;
        const buyW = value * (1 - p.sell_pct / 100) - bal + portBuy;
        const gap = buyW - portRent;
        const y = mth / 12;
        if (be === null && gap >= 0) be = y;
        rows.push({
          year: y,
          "home value": m2(value),
          "loan balance": m2(bal),
          "buyer net wealth": m2(buyW),
          "renter net wealth": m2(portRent),
          "buying ahead by": m2(gap),
        });
      }
      rent *= 1 + gr;
    }
    const last = rows[rows.length - 1];
    const gap = Number(last["buying ahead by"]);
    const answer =
      be && gap >= 0
        ? `Buying wins after year ${be}; at year ${p.years} buying is ahead by ${m2(gap)}`
        : gap < 0
          ? `Renting stays ahead for ${p.years} years (by ${m2(-gap)})`
          : `Buying is ahead by ${m2(gap)} at year ${p.years}`;
    return {
      answer,
      breakEvenYear: be ?? "not within the period",
      finalBuyerNetWealth: last["buyer net wealth"],
      finalRenterNetWealth: last["renter net wealth"],
      netWealthDifference: m2(gap),
      monthlyMortgagePayment: m2(pay),
      downPayment: m2(down),
      yearlyComparison: rows,
    };
  },

  "mortgage-refinance-break-even-calculator": (p) => {
    const old = pmt(p.balance, p.old_rate, p.old_years);
    const newBal = p.balance + (p.roll === "rolled" ? p.costs : 0);
    const neu = pmt(newBal, p.new_rate, p.new_years);
    const save = old - neu;
    const oldTotal = old * p.old_years * 12;
    const newTotal = neu * p.new_years * 12 + (p.roll === "cash" ? p.costs : 0);
    const be = save > 0 ? p.costs / save : null;
    return {
      answer: be !== null ? `Saves ${m2(save)}/month; break-even in ${Math.ceil(be)} months` : "Refinancing does not lower the payment",
      currentPayment: m2(old),
      newPayment: m2(neu),
      monthlySavings: m2(save),
      breakEvenMonths: be !== null ? Math.ceil(be) : "never",
      breakEvenYears: be !== null ? fN(be / 12, 1) : "never",
      totalPaidIfKeepOldLoan: m2(oldTotal),
      totalPaidWithNewLoan: m2(newTotal),
      totalDifference: m2(oldTotal - newTotal),
      verdict:
        be !== null && oldTotal > newTotal
          ? "Worth it if you will keep the loan past the break-even point."
          : "A shorter term or higher costs may mean you pay more overall.",
    };
  },

  "extra-mortgage-payment-payoff-calculator": (p) => {
    const r = p.rate / 1200;
    const base = pmt(p.loan, p.rate, p.years);
    const run = (extraM: number, extraY: number, lump: number, lumpAt: number): [number, number] => {
      let bal = p.loan;
      let totInt = 0.0;
      let k = 0;
      while (bal > 0.005 && k < 1200) {
        k += 1;
        const i = bal * r;
        let pay = base + extraM + (k % 12 === 0 ? extraY : 0) + (k === lumpAt ? lump : 0);
        pay = Math.min(pay, bal + i);
        totInt += i;
        bal = bal + i - pay;
      }
      return [k, totInt];
    };
    const [k0, i0] = run(0, 0, 0, 0);
    const [k1, i1] = run(p.extra_monthly, p.extra_yearly, p.lump, p.lump_month);
    const saved = k0 - k1;
    return {
      answer: `Paid off ${Math.floor(saved / 12)} years ${saved % 12} months sooner, saving ${m2(i0 - i1)} interest`,
      regularPayment: m2(base),
      monthsWithoutExtra: k0,
      monthsWithExtra: k1,
      timeSaved: `${Math.floor(saved / 12)} years ${saved % 12} months`,
      totalInterestWithoutExtra: m2(i0),
      totalInterestWithExtra: m2(i1),
      interestSaved: m2(i0 - i1),
      newPayoffLength: `${Math.floor(k1 / 12)} years ${k1 % 12} months`,
      totalPaidWithExtra: m2(p.loan + i1),
    };
  },

  "home-affordability-dti-calculator": (p) => {
    const mi = p.income / 12;
    const front = (mi * p.front) / 100;
    const back = (mi * p.back) / 100 - p.debts;
    const budget = Math.min(front, back);
    if (budget - p.hoa <= 0) {
      throw xErr("NOT_AFFORDABLE", "With these debts and limits there is no room left for a housing payment.");
    }
    const f = pmt(1.0, p.rate, p.years);
    const k = f + (p.tax_pct + p.ins_pct) / 1200;
    const price = Math.max((budget - p.hoa + p.down * f) / k, 0);
    const loan = Math.max(price - p.down, 0);
    const pi = pmt(loan, p.rate, p.years);
    const ti = (price * (p.tax_pct + p.ins_pct)) / 1200;
    const housing = pi + ti + p.hoa;
    return {
      answer: `You can afford a home up to ${m2(price)}`,
      maxHomePrice: m2(price),
      loanAmount: m2(loan),
      monthlyIncome: m2(mi),
      frontEndLimitPayment: m2(front),
      backEndLimitPayment: m2(back),
      limitingRule: front <= back ? "front-end" : "back-end (your other debts)",
      totalMonthlyHousing: m2(housing),
      principalAndInterest: m2(pi),
      taxAndInsurance: m2(ti),
      frontEndDtiPercent: fN((housing / mi) * 100, 2),
      backEndDtiPercent: fN(((housing + p.debts) / mi) * 100, 2),
      downPaymentPercent: price ? fN((p.down / price) * 100, 1) : "n/a",
    };
  },

  "land-floor-price-per-area-calculator": (p) => {
    const sqm = p.area * AREA_SQM[p.unit];
    const per = p.price / sqm;
    const d: Record<string, unknown> = {
      answer: `${m2(per)} per square metre`,
      areaSquareMetres: fN(sqm, 4),
      pricePerSquareMetre: m2(per),
      pricePerSquareFoot: m2(per * AREA_SQM.sqft),
      pricePerSquareYard: m2(per * AREA_SQM.sqyd),
      pricePerAcre: m2(per * AREA_SQM.acre),
      pricePerHectare: m2(per * AREA_SQM.hectare),
    };
    if (p.want_area > 0) {
      const w = p.want_area * AREA_SQM[p.want_unit];
      d.wantedAreaSquareMetres = fN(w, 4);
      d.totalCostOfWantedArea = m2(w * per);
      d.answer = `${d.answer}; ${gFmt(p.want_area)} ${p.want_unit} costs ${m2(w * per)}`;
    }
    return d;
  },

  "house-flip-arv-mao-calculator": (p) => {
    const mao70 = (p.arv * p.rule) / 100 - p.rehab;
    const hold = p.hold_months * p.hold_monthly;
    const sell = (p.arv * p.sell_pct) / 100;
    const maoCost = (p.arv - p.rehab - hold - sell - p.target_profit) / (1 + p.buy_close / 100);
    const buyC = (p.purchase * p.buy_close) / 100;
    const profit = p.arv - p.purchase - buyC - p.rehab - hold - sell;
    const totalIn = p.purchase + buyC + p.rehab + hold;
    return {
      answer: `70%-rule MAO ${m2(mao70)}; profit at your price ${m2(profit)}`,
      maoByRule: m2(mao70),
      maoByCosts: m2(Math.max(maoCost, 0)),
      holdingCosts: m2(hold),
      sellingCosts: m2(sell),
      buyingCosts: m2(buyC),
      totalCashIn: m2(totalIn),
      profitAtPlannedPrice: m2(profit),
      profitMarginPercentOfArv: fN((profit / p.arv) * 100, 1),
      returnOnCostPercent: totalIn ? fN((profit / totalIn) * 100, 1) : "n/a",
      planVerdict: p.purchase <= mao70 ? "Your price is at or under the rule's MAO." : "Your price is above the rule's MAO. Negotiate or cut costs.",
    };
  },

  "commercial-nnn-lease-escalator-calculator": (p) => {
    const rows: Record<string, unknown>[] = [];
    let totBase = 0.0;
    let totNnn = 0.0;
    let free = p.free_months;
    for (let y = 1; y <= p.years; y++) {
      const rate = p.base * (1 + p.escalation / 100) ** (y - 1);
      const base = p.area * rate;
      const nnn = p.area * p.nnn * (1 + p.nnn_growth / 100) ** (y - 1);
      const fm = Math.min(free, 12);
      free -= fm;
      const basePaid = (base * (12 - fm)) / 12;
      totBase += basePaid;
      totNnn += nnn;
      rows.push({
        year: y,
        "base rent per unit": m2(rate),
        "base rent paid": m2(basePaid),
        "NNN charges": m2(nnn),
        "total for year": m2(basePaid + nnn),
        "total per month": m2((basePaid + nnn) / 12),
        "all-in per unit": m2((basePaid + nnn) / p.area),
      });
    }
    const total = totBase + totNnn;
    return {
      answer: `${m2(total)} over ${p.years} years`,
      totalBaseRent: m2(totBase),
      totalNnn: m2(totNnn),
      totalLeaseCost: m2(total),
      averagePerYear: m2(total / p.years),
      firstYearAllIn: rows[0]["total for year"],
      lastYearAllIn: rows[rows.length - 1]["total for year"],
      leaseSchedule: rows,
    };
  },

  "security-deposit-prorated-rent-calculator": (p) => {
    const ci = parseD(p.move_in, "Move-in date");
    const dim = (d: Ymd) => (p.method === "30" ? 30 : daysInMonth(d.y, d.m));
    let firstDays = dim(ci) - ci.d + 1;
    if (p.method === "30") firstDays = Math.min(firstDays, 30);
    const first = (p.rent * firstDays) / dim(ci);
    const deposit = p.rent * p.deposit_months;
    const d: Record<string, unknown> = {
      answer: `First month prorated: ${m2(first)} for ${firstDays} days`,
      firstMonthDays: firstDays,
      firstMonthDaysInMonth: dim(ci),
      firstMonthProratedRent: m2(first),
      dailyRateFirstMonth: m2(p.rent / dim(ci)),
      securityDeposit: m2(deposit),
      dueAtMoveIn: m2(first + deposit),
      depositRefund: m2(Math.max(deposit - p.deductions, 0)),
      deductionsOverDeposit: m2(Math.max(p.deductions - deposit, 0)),
    };
    if (String(p.move_out).trim()) {
      const co = parseD(p.move_out, "Move-out date");
      if (diffDays(co, ci) < 0) throw xErr("INVALID_DATE", "The move-out date is before the move-in date.");
      const lastDays = co.d;
      const last = (p.rent * lastDays) / dim(co);
      if (co.y === ci.y && co.m === ci.m) {
        const only = diffDays(co, ci) + 1;
        d.lastMonthDays = only;
        d.lastMonthProratedRent = m2((p.rent * only) / dim(ci));
        d.note = "Move-in and move-out are in the same month, so only the days between them are charged.";
      } else {
        d.lastMonthDays = lastDays;
        d.lastMonthProratedRent = m2(last);
        const months = (co.y - ci.y) * 12 + co.m - ci.m - 1;
        d.fullMonthsBetween = months;
        d.totalRentForStay = m2(first + months * p.rent + last);
      }
    }
    return d;
  },

  "closing-cost-transfer-tax-estimator": (p) => {
    const loan = (p.price * p.loan_pct) / 100;
    const down = p.price - loan;
    const b: [string, number][] = [
      ["Loan origination", (loan * p.orig) / 100],
      ["Title insurance", (p.price * p.title) / 100],
      ["Escrow / legal", (p.price * p.escrow) / 100],
      ["Transfer tax (buyer)", (p.price * p.transfer_buyer) / 100],
      ["Flat fees", p.flat_buyer],
    ];
    const s: [string, number][] = [
      ["Agent commission", (p.price * p.commission) / 100],
      ["Transfer tax (seller)", (p.price * p.transfer_seller) / 100],
      ["Flat fees", p.flat_seller],
    ];
    const bt = b.reduce((a, x) => a + x[1], 0);
    const st = s.reduce((a, x) => a + x[1], 0);
    return {
      answer: `Buyer closing costs ${m2(bt)}; seller net proceeds ${m2(p.price - st - p.payoff)}`,
      loanAmount: m2(loan),
      downPayment: m2(down),
      buyerClosingCosts: m2(bt),
      buyerClosingCostsPercent: fN((bt / p.price) * 100, 2),
      cashNeededByBuyer: m2(down + bt),
      sellerClosingCosts: m2(st),
      sellerClosingCostsPercent: fN((st / p.price) * 100, 2),
      sellerNetProceeds: m2(p.price - st - p.payoff),
      buyerSheet: [...b.map(([n, v]) => ({ item: n, amount: m2(v) })), { item: "Total buyer costs", amount: m2(bt) }],
      sellerSheet: [
        ...s.map(([n, v]) => ({ item: n, amount: m2(v) })),
        { item: "Mortgage payoff", amount: m2(p.payoff) },
        { item: "Total seller costs", amount: m2(st + p.payoff) },
      ],
    };
  },

  "room-square-footage-paint-flooring-estimator": (p) => {
    const k = p.unit === "ft" ? 0.3048 : 1.0;
    const L = p.length * k;
    const W = p.width * k;
    const H = p.height * k;
    const floor = L * W;
    const wallsGross = 2 * (L + W) * H;
    const openings = p.doors * p.door_area + p.windows * p.window_area;
    if (openings >= wallsGross) {
      throw xErr("OPENINGS_TOO_LARGE", "The doors and windows are bigger than the walls. Check their areas (in square metres).");
    }
    const walls = wallsGross - openings;
    const paintArea = walls + (p.ceiling === "yes" ? floor : 0);
    const litres = (paintArea * p.coats) / p.paint_cover;
    const floorW = floor * (1 + p.waste / 100);
    const boxes = Math.ceil(floorW / p.box_cover - 1e-9);
    const sqft = 10.76391041671;
    return {
      answer: `Floor ${fN(floor, 2)} m², paint ${fN(litres, 1)} L, ${boxes} boxes of flooring`,
      floorAreaSqm: fN(floor, 2),
      floorAreaSqft: fN(floor * sqft, 1),
      grossWallAreaSqm: fN(wallsGross, 2),
      openingsAreaSqm: fN(openings, 2),
      netWallAreaSqm: fN(walls, 2),
      netWallAreaSqft: fN(walls * sqft, 1),
      paintedAreaSqm: fN(paintArea, 2),
      paintLitres: fN(litres, 2),
      paintLitresRoundedUp: Math.ceil(litres * 2) / 2,
      flooringWithWasteSqm: fN(floorW, 2),
      flooringBoxes: boxes,
      perimeterM: fN(2 * (L + W), 2),
      skirtingBoardM: fN(2 * (L + W) - p.doors * 0.9, 2),
    };
  },

  "brrrr-strategy-calculator": (p) => {
    const allin = p.purchase + p.rehab + p.closing + p.holding;
    const loan = (p.arv * p.ltv) / 100;
    const left = allin - loan;
    const pay = pmt(loan, p.rate, p.years);
    const noi = p.rent * (1 - p.vacancy / 100) - p.expenses;
    const cf = noi - pay;
    const coc = left > 0 ? ((cf * 12) / left) * 100 : null;
    const equity = p.arv - loan;
    return {
      answer:
        left > 0
          ? `${m2(left)} stays in the deal; cash flow ${m2(cf)}/month`
          : `All your cash comes back (${m2(-left)} extra); cash flow ${m2(cf)}/month`,
      allInCost: m2(allin),
      refinanceLoan: m2(loan),
      cashLeftInDeal: m2(Math.max(left, 0)),
      cashOutBeyondInvestment: m2(Math.max(-left, 0)),
      monthlyPayment: m2(pay),
      monthlyNoi: m2(noi),
      monthlyCashFlow: m2(cf),
      annualCashFlow: m2(cf * 12),
      cashOnCashPercent: coc !== null ? fN(coc, 2) : "infinite (no cash left in)",
      equityAfterRefinance: m2(equity),
      allInPercentOfArv: fN((allin / p.arv) * 100, 1),
      passesSeventyPercentRule: allin <= p.arv * 0.75 ? "yes" : "no (all-in is over 75% of ARV)",
      dscr: pay ? fN(noi / pay, 2) : "no loan",
    };
  },

  "airbnb-short-term-rental-calculator": (p) => {
    const nights = ((365 / 12) * p.occupancy) / 100;
    const stays = nights / p.stay;
    const gross = nights * p.rate + stays * p.cleaning_fee;
    const fees = (gross * p.platform) / 100;
    const mg = ((gross - fees) * p.mgmt) / 100;
    const costs = fees + mg + stays * p.cleaning_cost + p.fixed + p.utilities;
    const net = gross - costs;
    const perNight = (p.fixed + p.utilities) / (365 / 12);
    const unit =
      p.rate * (1 - p.platform / 100) * (1 - p.mgmt / 100) -
      p.cleaning_cost / p.stay +
      (p.cleaning_fee / p.stay) * (1 - p.platform / 100) * (1 - p.mgmt / 100);
    const be = unit > 0 ? ((p.fixed + p.utilities) / ((unit * 365) / 12)) * 100 : null;
    const longNet = p.long_rent - p.fixed;
    const beNightly = nights
      ? m2(
          Math.max(
            0.0,
            (p.fixed + p.utilities + stays * (p.cleaning_cost - p.cleaning_fee * (1 - p.platform / 100))) /
              (nights * (1 - p.platform / 100) * (1 - p.mgmt / 100)),
          ),
        )
      : "n/a";
    return {
      answer: `About ${m2(net)} per month after costs (${m2(net - longNet)} ${net >= longNet ? "more" : "less"} than renting long term)`,
      nightsBookedPerMonth: fN(nights, 1),
      staysPerMonth: fN(stays, 1),
      grossIncomePerMonth: m2(gross),
      platformFees: m2(fees),
      managementFees: m2(mg),
      cleaningCosts: m2(stays * p.cleaning_cost),
      totalCostsPerMonth: m2(costs),
      netIncomePerMonth: m2(net),
      netIncomePerYear: m2(net * 12),
      breakEvenOccupancyPercent: be !== null ? fN(be, 1) : "never (costs are higher than income per night)",
      breakEvenNightlyRateAtThisOccupancy: beNightly,
      longTermNetPerMonth: m2(longNet),
      shortTermBeatsLongTerm: net > longNet ? "yes" : "no",
      fixedCostPerNight: m2(perNight),
    };
  },

  "property-management-fee-calculator": (p) => {
    const collected = p.rent * 12 * (1 - p.vacancy / 100);
    const monthly = (collected * p.monthly_pct) / 100;
    const leasing = ((p.rent * p.leasing_pct) / 100) * p.tenant_changes;
    const renew = ((p.renewal * Math.max(0.0, 1 - p.tenant_changes)) * 12) / p.lease_months;
    const mk = (p.repairs * p.markup) / 100;
    const total = monthly + leasing + renew + mk;
    return {
      answer: `Management costs ${m2(total)} a year, ${fN((total / collected) * 100, 1)}% of the rent collected`,
      rentCollectedPerYear: m2(collected),
      monthlyFees: m2(monthly),
      leasingFees: m2(leasing),
      renewalFees: m2(renew),
      repairMarkup: m2(mk),
      totalFeesPerYear: m2(total),
      totalFeesPerMonth: m2(total / 12),
      effectivePercentOfRent: fN((total / collected) * 100, 2),
      netRentAfterManagerPerYear: m2(collected - total - p.repairs),
      netRentPerMonth: m2((collected - total - p.repairs) / 12),
      selfManageHoursBreakEven: `${fN(total / 25, 0)} hours a year at 25 per hour`,
    };
  },

  "hoa-condo-special-assessment-splitter": (p) => {
    const units: [string, number][] = [];
    const lines = linesOf(p.units, 500);
    for (let idx = 0; idx < lines.length; idx++) {
      const i = idx + 1;
      const parts = lines[idx].split("|").map((x) => x.trim());
      let sh = 1.0;
      if (parts.length > 1 && parts[1]) {
        sh = Number(parts[1]);
        if (!Number.isFinite(sh)) throw xErr("INVALID_UNIT", `Line ${i}: '${parts[1].slice(0, 15)}' is not a number.`);
      }
      if (sh <= 0) throw xErr("INVALID_UNIT", `Line ${i}: the share must be above zero.`);
      units.push([parts[0] || `Unit ${i}`, sh]);
    }
    if (!units.length) throw xErr("EMPTY_INPUT", "Please add at least one unit.");
    const owed = p.total * (1 - p.reserve_pct / 100);
    const tot = p.method === "share" ? units.reduce((a, [, s]) => a + s, 0) : units.length;
    const rows: Record<string, unknown>[] = [];
    let check = 0.0;
    for (const [n, s] of units) {
      const amt = (owed * (p.method === "share" ? s : 1)) / tot;
      const mo = p.months > 1 ? pmt(amt, p.rate, p.months / 12) : amt;
      check += amt;
      rows.push({
        unit: n,
        share: `${fN(((p.method === "share" ? s : 1) / tot) * 100, 2)}%`,
        "total owed": m2(amt),
        monthly: m2(mo),
        "interest paid": p.months > 1 ? m2(mo * p.months - amt) : "0.00",
      });
    }
    return {
      answer: `${m2(owed)} split over ${units.length} units`,
      paidByOwners: m2(owed),
      paidFromReserve: m2(p.total - owed),
      units: units.length,
      months: Math.trunc(p.months),
      totalCollected: m2(check),
      owners: rows,
    };
  },

  "home-equity-heloc-calculator": (p) => {
    const eq = p.value - p.balance;
    const limit = Math.max(0.0, (p.value * p.max_cltv) / 100 - p.balance);
    const ioPay = (p.draw * p.rate) / 1200;
    const repPay = p.draw ? pmt(p.draw, p.rate, p.repay_years) : 0.0;
    const interestTotal = ioPay * p.draw_years * 12 + repPay * p.repay_years * 12 - p.draw;
    const cltv = ((p.balance + p.draw) / p.value) * 100;
    return {
      answer: `Equity ${m2(eq)}; you may borrow up to ${m2(limit)}`,
      homeEquity: m2(eq),
      equityPercent: fN((eq / p.value) * 100, 1),
      maxBorrowable: m2(limit),
      currentLtvPercent: fN((p.balance / p.value) * 100, 1),
      combinedLtvAfterDraw: fN(cltv, 1),
      withinLenderLimit: p.draw <= limit + 1e-9 ? "yes" : `no (over by ${m2(p.draw - limit)})`,
      interestOnlyPaymentPerMonth: m2(ioPay),
      repaymentPaymentPerMonth: m2(repPay),
      paymentJump: m2(repPay - ioPay),
      totalInterest: m2(Math.max(interestTotal, 0)),
      note: "Rates on a HELOC usually move with the market, so payments can change.",
    };
  },

  "earnest-money-escrow-timeline-helper": (p) => {
    const d0 = parseD(p.contract, "The contract date");
    const steps: [string, number][] = [
      ["Contract signed", 0],
      ["Earnest money due", p.earnest_days],
      ["Inspection period ends", p.inspection_days],
      ["Appraisal due", p.appraisal_days],
      ["Financing contingency ends", p.financing_days],
      ["Closing", p.closing_days],
    ];
    if (p.financing_days >= p.closing_days || p.inspection_days >= p.closing_days) {
      throw xErr("INVALID_TIMELINE", "Inspection and financing deadlines must come before the closing day.");
    }
    const rows: Record<string, unknown>[] = [];
    let warn = 0;
    for (const [n, k] of steps) {
      const d = addDays(d0, Math.trunc(k));
      const wd = weekday(d);
      const we = wd >= 5 ? 1 : 0;
      warn += we;
      rows.push({
        step: n,
        date: iso(d),
        weekday: WEEKDAYS[wd],
        daysFromContract: Math.trunc(k),
        warning: we ? "falls on a weekend; check if it moves to the next business day" : "",
      });
    }
    const close = addDays(d0, Math.trunc(p.closing_days));
    const closeWd = WEEKDAYS[weekday(close)];
    return {
      answer: `Closing on ${iso(close)} (${closeWd}); earnest money ${m2((p.price * p.earnest_pct) / 100)}`,
      earnestMoney: m2((p.price * p.earnest_pct) / 100),
      closingDate: iso(close),
      weekendWarnings: warn,
      timeline: rows,
      note: "Check your contract for exact rules: many count business days and some deadlines roll to the next business day.",
    };
  },

  "concrete-tile-drywall-material-estimator": (p) => {
    const f = p.unit === "m" ? 1.0 : 0.3048;
    const L = p.length * f;
    const W = p.width * f;
    const T = p.depth * f;
    const k = 1 + p.waste / 100;
    const areaM = L * W;
    if (p.material === "concrete") {
      const v = L * W * T;
      const vw = v * k;
      const bags = Math.ceil(vw / 0.017 - 1e-9);
      return {
        answer: `${fN(vw, 2)} m3 of concrete (${fN(vw * 1.30795, 2)} yd3), about ${bags} bags of 80 lb mix`,
        volumeM3: rPy(v, 3),
        volumeWithWasteM3: rPy(vw, 3),
        volumeWithWasteYd3: rPy(vw * 1.30795, 3),
        volumeWithWasteFt3: rPy(vw * 35.3147, 2),
        bags80lb: bags,
        bags40kgApprox: Math.ceil(vw / 0.0185 - 1e-9),
        readyMixTrucksOf6m3: rPy(vw / 6, 2),
        areaM2: rPy(areaM, 3),
      };
    }
    if (p.material === "tile") {
      const ta = (p.tile_w / 100) * (p.tile_h / 100);
      const n = Math.ceil((areaM * k) / ta - 1e-9);
      const noWaste = Math.ceil(areaM / ta - 1e-9);
      return {
        answer: `${n} tiles for ${fN(areaM, 2)} m2`,
        areaM2: rPy(areaM, 3),
        areaFt2: rPy(areaM * 10.7639, 2),
        tileAreaM2: rPy(ta, 4),
        tilesWithoutWaste: noWaste,
        tilesWithWaste: n,
        extraTiles: n - noWaste,
        boxesOf10: Math.ceil(n / 10),
        groutNote: "About 0.3 to 0.6 kg of grout per m2 for 3 mm joints on 30 cm tiles.",
      };
    }
    const sheet = 1.2 * 2.4;
    const n = Math.ceil((areaM * p.coats * k) / sheet - 1e-9);
    return {
      answer: `${n} sheets of 1.2 x 2.4 m drywall for ${fN(areaM * p.coats, 2)} m2`,
      wallAreaM2: rPy(areaM * p.coats, 3),
      sheets1200x2400: n,
      sheetAreaM2: sheet,
      screwsApprox: n * 32,
      jointCompoundKgApprox: rPy(areaM * p.coats * 0.5, 1),
      jointTapeMetresApprox: rPy(areaM * p.coats * 1.2, 1),
    };
  },

  "lease-renewal-rent-increase-calculator": (p) => {
    const neu = p.current * (1 + p.increase_pct / 100);
    const extra = (neu - p.current) * p.months;
    const loss = p.vacancy_months * p.market + p.turnover;
    const exLeave = (p.leave_prob / 100) * loss;
    const reletting = p.market * (p.months - p.vacancy_months) - p.turnover;
    const renew = neu * p.months;
    const top = (p.market / p.current - 1) * 100;
    return {
      answer: `New rent ${m2(neu)} (${neu >= p.current ? "+" : ""}${m2(neu - p.current)} a month); expected net gain ${m2(extra - exLeave)}`,
      newRent: m2(neu),
      increasePerMonth: m2(neu - p.current),
      extraIncomeOverLease: m2(extra),
      costIfTenantLeaves: m2(loss),
      expectedLossFromTurnover: m2(exLeave),
      expectedNetGain: m2(extra - exLeave),
      newRentVsMarketPercent: fN((neu / p.market - 1) * 100, 1),
      marketIncreaseWouldBePercent: fN(top, 1),
      incomeIfRenewed: m2(renew),
      incomeIfRelet: m2(reletting),
      renewalBeatsRelet: renew > reletting ? "yes" : "no",
      highestIncreaseThatBeatsRelet: `${fN((reletting / p.months / p.current - 1) * 100, 1)}%`,
      advice:
        neu < p.market
          ? "Below market: the increase is easy to defend."
          : "At or above market: expect pushback and consider a smaller rise.",
    };
  },
});
