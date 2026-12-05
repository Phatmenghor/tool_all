"""Calculator Tools - money (10): loan-emi-calculator, mortgage-calculator, compound-interest-calculator, simple-interest-calculator,
roi-investment-calculator, profit-margin-markup-calculator, discount-calculator, sales-tax-vat-calculator, tip-bill-split-calculator,
salary-hourly-converter.

All money maths uses Decimal, rounds half-up to cents and returns fixed-decimal strings. Schedules are capped at 1,200 monthly rows (100 years)."""
from __future__ import annotations

from decimal import Decimal

from ..errors import ToolError
from ..options import Opts
from . import calc_common as cc

M = cc.money
D = Decimal


def _terms(o: Opts, years_default=None, label="the loan term") -> int:
    """Loan term in months from `term` + `termUnit`; at most 100 years."""
    t = cc.need(cc.dec(o, "term", label=label, default=years_default, positive=True), label)
    unit = cc.choice(o, "termUnit", ("years", "months"), "years")
    months = t * 12 if unit == "years" else t
    if months != months.to_integral_value():
        months = months.to_integral_value()
    if months < 1 or months > cc.MAX_SCHEDULE:
        raise ToolError("INVALID_RANGE", "The term must be between 1 month and 100 years (1,200 months).", 422)
    return int(months)


def _emi(p: Decimal, r: Decimal, n: int) -> Decimal:
    if r == 0:
        return p / n
    f = (1 + r) ** n
    return p * r * f / (f - 1)


def amortize(p: Decimal, annual_pct: Decimal, n: int, extra: Decimal = D(0)) -> tuple[Decimal, list[dict], Decimal, Decimal]:
    """Returns (scheduled payment, monthly rows, total interest, total paid). Interest is rounded to cents every month."""
    r = annual_pct / 1200
    pay = cc.q2(_emi(p, r, n))
    bal, rows, tot_int, tot_paid = p, [], D(0), D(0)
    for i in range(1, n + 1):
        interest = cc.q2(bal * r)
        pay_i = min(pay + extra, bal + interest)
        if i == n and extra == 0:
            pay_i = bal + interest
        principal = pay_i - interest
        bal = bal - principal
        tot_int += interest
        tot_paid += pay_i
        rows.append({"month": i, "payment": pay_i, "principal": principal, "interest": interest, "balance": bal})
        if bal <= 0:
            break
    return pay, rows, tot_int, tot_paid


def _sched_out(rows: list[dict], view: str) -> list[dict]:
    if view == "monthly":
        return [{"month": r["month"], "payment": M(r["payment"]), "principal": M(r["principal"]), "interest": M(r["interest"]), "balance": M(r["balance"])} for r in rows]
    out = []
    for y in range(0, len(rows), 12):
        ch = rows[y:y + 12]
        out.append({"year": y // 12 + 1, "payment": M(sum((c["payment"] for c in ch), D(0))), "principal": M(sum((c["principal"] for c in ch), D(0))),
                    "interest": M(sum((c["interest"] for c in ch), D(0))), "balance": M(ch[-1]["balance"])})
    return out


def _years_text(months: int) -> str:
    y, m = divmod(months, 12)
    ys = f"{y} year{'s' if y != 1 else ''}"
    ms = f"{m} month{'s' if m != 1 else ''}"
    return (ys + (f" {ms}" if m else "")) if y else ms


@cc.hp
def loan_emi_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    p = cc.need(cc.amount(o, "principal", "the loan amount", positive=True), "the loan amount")
    ar = cc.need(cc.rate(o, "annualRate", "the yearly interest rate", hi=100), "the interest rate")
    n = _terms(o)
    ex = cc.amount(o, "extraPayment", "the extra monthly payment", required=False, default=0) or D(0)
    view = cc.choice(o, "scheduleView", ("yearly", "monthly"), "yearly")
    pay, rows, ti, tp = amortize(p, ar, n, ex)
    out = {"loanAmount": M(p), "monthlyPayment": M(pay), "totalInterest": M(ti), "totalPayment": M(tp), "interestShare": cc.pct(ti / tp * 100 if tp else D(0)),
           "monthsToPay": len(rows), "payoffTime": _years_text(len(rows))}
    if ex > 0:
        _, _, ti0, _ = amortize(p, ar, n, D(0))
        out["extraPayment"] = M(ex)
        out["interestSaved"] = M(ti0 - ti)
        out["monthsSaved"] = n - len(rows)
    out["schedule"] = _sched_out(rows, view)
    return cc.report("loan-emi-calculator", out, limits)


@cc.hp
def mortgage_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    price = cc.need(cc.amount(o, "homePrice", "the home price", positive=True), "the home price")
    dtype = cc.choice(o, "downPaymentType", ("amount", "percent"), "percent")
    dv = cc.amount(o, "downPayment", "the down payment", required=False, default=20 if dtype == "percent" else 0) or D(0)
    down = price * dv / 100 if dtype == "percent" else dv
    if dtype == "percent" and dv > 100:
        raise ToolError("INVALID_RANGE", "The down payment cannot be more than 100%.", 422)
    if down > price:
        raise ToolError("INVALID_RANGE", "The down payment cannot be more than the home price.", 422)
    loan = price - down
    if loan <= 0:
        raise ToolError("INVALID_RANGE", "The loan amount is 0, so there is nothing to calculate. Lower the down payment.", 422)
    ar = cc.need(cc.rate(o, "annualRate", "the yearly interest rate", hi=100), "the interest rate")
    n = _terms(o, 30)
    tax = cc.amount(o, "propertyTaxYearly", "the yearly property tax", required=False, default=0) or D(0)
    ins = cc.amount(o, "insuranceYearly", "the yearly home insurance", required=False, default=0) or D(0)
    hoa = cc.amount(o, "hoaMonthly", "the monthly HOA fee", required=False, default=0) or D(0)
    pmi_rate = cc.rate(o, "pmiRate", "the yearly PMI rate", required=False, default=0, hi=10) or D(0)
    pay, rows, ti, tp = amortize(loan, ar, n)
    ltv = loan / price * 100
    pmi = cc.q2(loan * pmi_rate / 100 / 12) if ltv > 80 else D(0)
    monthly = pay + cc.q2(tax / 12) + cc.q2(ins / 12) + cc.q2(hoa) + pmi
    out = {"homePrice": M(price), "downPayment": M(down), "downPaymentPercent": cc.pct(down / price * 100), "loanAmount": M(loan), "loanToValuePercent": cc.pct(ltv),
           "principalAndInterest": M(pay), "propertyTaxMonthly": M(tax / 12), "insuranceMonthly": M(ins / 12), "hoaMonthly": M(hoa), "pmiMonthly": M(pmi),
           "totalMonthlyPayment": M(monthly), "totalInterest": M(ti), "totalOfPayments": M(tp), "payoffTime": _years_text(len(rows))}
    out["schedule"] = _sched_out(rows, "yearly")
    return cc.report("mortgage-calculator", out, limits)


FREQ = {"daily": 365, "weekly": 52, "monthly": 12, "quarterly": 4, "semiannually": 2, "annually": 1}


@cc.hp
def compound_interest_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    p = cc.need(cc.amount(o, "principal", "the starting amount", required=False, default=0), "the starting amount")
    contrib = cc.amount(o, "monthlyContribution", "the monthly contribution", required=False, default=0) or D(0)
    if p == 0 and contrib == 0:
        raise ToolError("MISSING_OPTION", "Please enter a starting amount or a monthly contribution.", 422)
    ar = cc.need(cc.rate(o, "annualRate", "the yearly interest rate", hi=100), "the interest rate")
    years = cc.need(cc.dec(o, "years", label="the number of years", positive=True, hi=100), "the number of years")
    months = max(1, int((years * 12).to_integral_value()))
    freq = cc.choice(o, "compounding", tuple(FREQ), "monthly")
    start = cc.choice(o, "contributionTiming", ("end", "start"), "end") == "start"
    m = D(FREQ[freq])
    i = (1 + ar / 100 / m) ** (m / 12) - 1          # effective monthly rate
    bal, tot_c, rows = p, p, []
    y_start, y_contrib, y_int = p, D(0), D(0)
    for k in range(1, months + 1):
        if start:
            bal += contrib
            y_contrib += contrib
            tot_c += contrib
        interest = bal * i
        bal += interest
        y_int += interest
        if not start:
            bal += contrib
            y_contrib += contrib
            tot_c += contrib
        if k % 12 == 0 or k == months:
            rows.append({"year": (k + 11) // 12, "startBalance": M(y_start), "contributions": M(y_contrib), "interest": M(y_int), "endBalance": M(bal)})
            y_start, y_contrib, y_int = bal, D(0), D(0)
    apy = ((1 + ar / 100 / m) ** m - 1) * 100
    out = {"startingAmount": M(p), "futureValue": M(bal), "totalContributions": M(tot_c), "totalInterest": M(bal - tot_c), "effectiveAnnualRatePercent": cc.pct(apy, 4),
           "compounding": freq, "months": months, "yearByYear": rows}
    return cc.report("compound-interest-calculator", out, limits)


@cc.hp
def simple_interest_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    p = cc.need(cc.amount(o, "principal", "the amount", positive=True), "the amount")
    ar = cc.need(cc.rate(o, "annualRate", "the yearly interest rate", hi=1000), "the interest rate")
    t = cc.need(cc.dec(o, "time", label="the time", positive=True, hi=100000), "the time")
    unit = cc.choice(o, "timeUnit", ("years", "months", "days"), "years")
    yrs = t if unit == "years" else t / 12 if unit == "months" else t / 365
    if yrs > 1000:
        raise ToolError("INVALID_RANGE", "The time cannot be more than 1,000 years.", 422)
    interest = p * ar / 100 * yrs
    out = {"principal": M(p), "interest": M(interest), "totalAmount": M(p + interest), "timeInYears": cc.num(yrs, 6), "interestPerYear": M(p * ar / 100)}
    rows, y = [], 1
    while D(y - 1) < yrs and y <= 50:
        part = min(D(1), yrs - D(y - 1))
        rows.append({"year": y, "interestThisYear": M(p * ar / 100 * part), "totalSoFar": M(p + p * ar / 100 * min(D(y), yrs))})
        y += 1
    if rows:
        out["yearByYear"] = rows
    return cc.report("simple-interest-calculator", out, limits)


@cc.hp
def roi_investment_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    inv = cc.need(cc.amount(o, "initialInvestment", "the amount invested", positive=True), "the amount invested")
    fin = cc.need(cc.amount(o, "finalValue", "the final value"), "the final value")
    costs = cc.amount(o, "extraCosts", "the extra costs", required=False, default=0) or D(0)
    yrs = cc.dec(o, "years", label="the number of years", positive=True, hi=200)
    cost = inv + costs
    gain = fin - cost
    out = {"totalCost": M(cost), "finalValue": M(fin), "netProfit": M(gain), "roiPercent": cc.pct(gain / cost * 100, 4), "multiple": cc.num(fin / cost, 4),
           "result": "profit" if gain > 0 else "loss" if gain < 0 else "break-even"}
    if yrs is not None:
        if fin > 0:
            cagr = ((fin / cost) ** (1 / yrs) - 1) * 100
            out["annualisedReturnPercent"] = cc.pct(cagr, 4)
        out["years"] = cc.num(yrs, 4)
        out["profitPerYear"] = M(gain / yrs)
    return cc.report("roi-investment-calculator", out, limits)


@cc.hp
def profit_margin_markup_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    mode = cc.choice(o, "mode", ("fromCostPrice", "fromCostMargin", "fromCostMarkup", "fromPriceMargin"), "fromCostPrice")
    cost = price = None
    if mode == "fromCostPrice":
        cost = cc.need(cc.amount(o, "cost", "the cost", positive=True), "the cost")
        price = cc.need(cc.amount(o, "sellingPrice", "the selling price", positive=True), "the selling price")
    elif mode == "fromCostMargin":
        cost = cc.need(cc.amount(o, "cost", "the cost", positive=True), "the cost")
        mg = cc.need(cc.dec(o, "marginPercent", label="the profit margin %", lo=0, hi=99.99), "the profit margin %")
        price = cost / (1 - mg / 100)
    elif mode == "fromCostMarkup":
        cost = cc.need(cc.amount(o, "cost", "the cost", positive=True), "the cost")
        mk = cc.need(cc.dec(o, "markupPercent", label="the markup %", lo=0, hi=100000), "the markup %")
        price = cost * (1 + mk / 100)
    else:
        price = cc.need(cc.amount(o, "sellingPrice", "the selling price", positive=True), "the selling price")
        mg = cc.need(cc.dec(o, "marginPercent", label="the profit margin %", lo=0, hi=99.99), "the profit margin %")
        cost = price * (1 - mg / 100)
    profit = price - cost
    return cc.report("profit-margin-markup-calculator", {"cost": M(cost), "sellingPrice": M(price), "profit": M(profit), "marginPercent": cc.pct(profit / price * 100, 4),
                                                          "markupPercent": cc.pct(cc.div(profit, cost, "the cost") * 100, 4),
                                                          "note": "Margin is profit as a share of the selling price. Markup is profit as a share of the cost."}, limits)


@cc.hp
def discount_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    price = cc.need(cc.amount(o, "originalPrice", "the original price"), "the original price")
    d1 = cc.need(cc.rate(o, "discountPercent", "the discount %", hi=100), "the discount %")
    d2 = cc.rate(o, "extraDiscountPercent", "the extra discount %", required=False, default=0, hi=100) or D(0)
    tax = cc.rate(o, "taxPercent", "the tax %", required=False, default=0, hi=100) or D(0)
    after1 = price * (1 - d1 / 100)
    after2 = after1 * (1 - d2 / 100)
    final = after2 * (1 + tax / 100)
    out = {"originalPrice": M(price), "priceAfterDiscount": M(after2), "youSave": M(price - after2), "totalDiscountPercent": cc.pct(cc.div(price - after2, price, "the original price") * 100 if price else D(0), 4)}
    if tax > 0:
        out["taxAmount"] = M(after2 * tax / 100)
        out["finalPriceWithTax"] = M(final)
    return cc.report("discount-calculator", out, limits)


@cc.hp
def sales_tax_vat_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    amt = cc.need(cc.amount(o, "amount", "the amount"), "the amount")
    r = cc.need(cc.rate(o, "ratePercent", "the tax rate %", hi=100), "the tax rate %")
    mode = cc.choice(o, "mode", ("add", "remove"), "add")
    if mode == "add":
        net, tax = amt, amt * r / 100
        gross = net + tax
    else:
        gross = amt
        net = amt / (1 + r / 100)
        tax = gross - net
    return cc.report("sales-tax-vat-calculator", {"priceBeforeTax": M(net), "taxAmount": M(tax), "priceWithTax": M(gross), "ratePercent": cc.pct(r, 4),
                                                   "mode": "tax added to the price" if mode == "add" else "tax taken out of the price"}, limits)


@cc.hp
def tip_bill_split_calculator(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    bill = cc.need(cc.amount(o, "bill", "the bill amount"), "the bill amount")
    tipp = cc.rate(o, "tipPercent", "the tip %", required=False, default=15, hi=100) or D(0)
    people = int(cc.dec(o, "people", label="the number of people", default=1, integer=True, lo=1, hi=1000) or 1)
    rnd = cc.choice(o, "roundPerPerson", ("none", "up", "nearest"), "none")
    tip = bill * tipp / 100
    total = bill + tip
    per = total / people
    if rnd == "up":
        per = per.to_integral_value(rounding="ROUND_CEILING")
    elif rnd == "nearest":
        per = per.to_integral_value(rounding="ROUND_HALF_UP")
    grand = per * people if rnd != "none" else total
    return cc.report("tip-bill-split-calculator", {"bill": M(bill), "tipPercent": cc.pct(tipp, 4), "tipAmount": M(tip), "totalWithTip": M(total), "people": people,
                                                    "eachPersonPays": M(per), "tipPerPerson": M(tip / people), "totalPaidAfterRounding": M(grand), "extraTipFromRounding": M(grand - total)}, limits)


@cc.hp
def salary_hourly_converter(files, extra, options, limits):
    cc.no_files(files)
    o = Opts(options)
    amt = cc.need(cc.amount(o, "amount", "the amount", positive=True), "the amount")
    frm = cc.choice(o, "from", ("hourly", "daily", "weekly", "monthly", "yearly"), "hourly")
    hpw = cc.dec(o, "hoursPerWeek", label="the hours per week", default=40, positive=True, hi=168)
    dpw = cc.dec(o, "daysPerWeek", label="the days per week", default=5, positive=True, hi=7)
    wpy = cc.dec(o, "weeksPerYear", label="the paid weeks per year", default=52, positive=True, hi=52)
    if hpw / dpw > 24:
        raise ToolError("INVALID_RANGE", "That is more than 24 hours a day. Check the hours per week and days per week.", 422)
    year = {"hourly": amt * hpw * wpy, "daily": amt * dpw * wpy, "weekly": amt * wpy, "monthly": amt * 12, "yearly": amt}[frm]
    out = {"hourly": M(year / (hpw * wpy)), "daily": M(year / (dpw * wpy)), "weekly": M(year / wpy), "everyTwoWeeks": M(year / wpy * 2), "monthly": M(year / 12), "yearly": M(year),
           "basis": f"{cc.plain(hpw, 2)} hours a week, {cc.plain(dpw, 2)} days a week, {cc.plain(wpy, 2)} paid weeks a year"}
    return cc.report("salary-hourly-converter", out, limits)
