"""Category 26: Real Estate Tools (cat_realestate). 12 pure-maths calculators; money is shown rounded half-up to 2 places. No network and no AI."""
from __future__ import annotations

import datetime as dt
import math
from decimal import ROUND_HALF_UP, Decimal

from . import xkit
from .xkit import area, boolean, err, num, rep, sel, text, tool

CAT = "est"
xkit.group_limits(CAT, {
    "invest": "Enter plain numbers (no currency signs). Prices up to 1 trillion, rates 0 to 100% and terms up to 50 years. Results are estimates for planning and are not financial, tax or legal advice.",
    "loans": "Enter plain numbers. Loan terms are limited to 1 to 50 years, and schedules are limited to 600 months of detail. Results are estimates and your lender's figures will differ slightly.",
    "property": "Enter plain numbers and dates as YYYY-MM-DD. Areas, prices and rents up to 1 billion. Fees and taxes differ by country and city, so use these as a planning guide only.",
})
BIG = 1e12


def m2(x) -> str:
    return str(Decimal(repr(float(x))).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def p2(x) -> str:
    return f"{Decimal(repr(float(x))).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)}%"


def pmt(principal: float, annual_pct: float, years: float) -> float:
    n = int(round(years * 12))
    r = annual_pct / 1200
    if n <= 0:
        raise err("INVALID_TERM", "The loan term must be at least one month.")
    if r == 0:
        return principal / n
    return principal * r / (1 - (1 + r) ** -n)


def balance_after(principal: float, annual_pct: float, years: float, k: int) -> float:
    n = int(round(years * 12))
    r = annual_pct / 1200
    pay = pmt(principal, annual_pct, years)
    if r == 0:
        return max(principal - pay * k, 0)
    return max(principal * (1 + r) ** k - pay * ((1 + r) ** k - 1) / r, 0)


def _d(s: str, label: str) -> dt.date:
    try:
        return dt.date.fromisoformat(str(s).strip())
    except ValueError:
        raise err("INVALID_DATE", f"{label} must be a date like 2026-03-11.") from None


# ------------------------------------------------------------------ 1
@tool(CAT, "rental-yield-cap-rate-calculator", "invest", "Rental Yield & Cap Rate Calculator", "ឧបករណ៍គណនាអត្រាផលចំណេញជួល និង Cap Rate",
      "Work out gross yield, net yield, cap rate and net operating income (NOI) from a property price, rent, vacancy and running costs.",
      "គណនាអត្រាផលចំណេញសរុប អត្រាផលចំណេញសុទ្ធ cap rate និងប្រាក់ចំណូលប្រតិបត្តិការសុទ្ធ (NOI) ពីតម្លៃអចលនទ្រព្យ ថ្លៃជួល អត្រាបន្ទប់ទំនេរ និងថ្លៃចំណាយ។",
      [num("price", "Property price", 200000.0, 1, BIG), num("rent", "Monthly rent", 1500.0, 0, BIG), num("vacancy", "Vacancy (% of the year empty)", 5.0, 0, 100), num("expenses", "Operating expenses per year (tax, insurance, repairs, management)", 6000.0, 0, BIG),
       num("buy_costs", "Buying costs paid on top of the price", 0.0, 0, BIG)])
def rental_yield_cap_rate_calculator(p, files_in, limits):
    gross = p["rent"] * 12
    egi = gross * (1 - p["vacancy"] / 100)
    noi = egi - p["expenses"]
    cost = p["price"] + p["buy_costs"]
    return rep(p, {"answer": f"Cap rate {p2(noi / p['price'] * 100)}, gross yield {p2(gross / p['price'] * 100)}", "grossYieldPercent": f"{gross / p['price'] * 100:.2f}", "capRatePercent": f"{noi / p['price'] * 100:.2f}", "netYieldPercent": f"{noi / cost * 100:.2f}",
                   "annualGrossRent": m2(gross), "vacancyLoss": m2(gross - egi), "effectiveGrossIncome": m2(egi), "operatingExpenses": m2(p["expenses"]), "netOperatingIncome": m2(noi), "monthlyNoi": m2(noi / 12),
                   "priceToRentYears": f"{p['price'] / gross:.1f}" if gross else "n/a", "expenseRatioPercent": f"{p['expenses'] / egi * 100:.1f}" if egi else "n/a"}, limits)


# ------------------------------------------------------------------ 2
@tool(CAT, "property-cash-flow-roi-calculator", "invest", "Property Cash Flow & ROI Calculator", "ឧបករណ៍គណនាលំហូរសាច់ប្រាក់ និង ROI អចលនទ្រព្យ",
      "Check a rental deal: monthly cash flow, cash-on-cash return, debt service coverage ratio (DSCR), and the 1% and 50% rules.",
      "ពិនិត្យការជួលអចលនទ្រព្យ៖ លំហូរសាច់ប្រាក់ប្រចាំខែ ផលតបស្នងសាច់ប្រាក់ DSCR និងច្បាប់ 1% និង 50%។",
      [num("price", "Purchase price", 250000.0, 1, BIG), num("down", "Down payment", 50000.0, 0, BIG), num("rate", "Loan interest rate (% per year)", 6.5, 0, 100), num("years", "Loan term (years)", 30, 1, 50), num("rent", "Monthly rent", 2200.0, 0, BIG),
       num("tax", "Property tax per year", 3000.0, 0, BIG), num("insurance", "Insurance per year", 1200.0, 0, BIG), num("hoa", "HOA / management fee per month", 100.0, 0, BIG), num("maintenance", "Maintenance (% of rent)", 8.0, 0, 100),
       num("vacancy", "Vacancy (% of rent)", 5.0, 0, 100), num("closing", "Closing costs paid in cash", 5000.0, 0, BIG)])
def property_cash_flow_roi_calculator(p, files_in, limits):
    if p["down"] > p["price"]:
        raise err("INVALID_DOWN", "The down payment cannot be more than the price.")
    loan = p["price"] - p["down"]
    pay = pmt(loan, p["rate"], p["years"]) if loan else 0.0
    eff = p["rent"] * (1 - p["vacancy"] / 100)
    opex_m = p["rent"] * p["maintenance"] / 100 + p["tax"] / 12 + p["insurance"] / 12 + p["hoa"]
    noi_m = eff - opex_m
    cf_m = noi_m - pay
    cash_in = p["down"] + p["closing"]
    coc = cf_m * 12 / cash_in * 100 if cash_in else 0.0
    dscr = noi_m / pay if pay else None
    one = p["rent"] / p["price"] * 100
    fifty_opex = p["rent"] * 0.5
    d = {"answer": f"Cash flow {m2(cf_m)}/month, cash-on-cash {p2(coc)}", "loanAmount": m2(loan), "monthlyMortgagePayment": m2(pay), "effectiveRent": m2(eff), "operatingExpensesMonthly": m2(opex_m), "noiMonthly": m2(noi_m), "monthlyCashFlow": m2(cf_m), "annualCashFlow": m2(cf_m * 12),
         "cashInvested": m2(cash_in), "cashOnCashPercent": f"{coc:.2f}", "capRatePercent": f"{noi_m * 12 / p['price'] * 100:.2f}", "dscr": f"{dscr:.2f}" if dscr is not None else "no loan",
         "rentToPricePercent": f"{one:.2f}", "onePercentRule": "passes" if one >= 1 else "fails", "fiftyPercentRuleOpexBudget": m2(fifty_opex), "fiftyPercentRuleActualOpex": m2(opex_m), "fiftyPercentRule": "expenses under 50% of rent" if opex_m < fifty_opex else "expenses are 50% of rent or more"}
    if dscr is not None:
        d["dscrNote"] = "Lenders usually want 1.20 or more." if dscr >= 1.2 else "Below the 1.20 most lenders want."
    return rep(p, d, limits)


# ------------------------------------------------------------------ 3
@tool(CAT, "rent-vs-buy-comparison-calculator", "invest", "Rent vs Buy Comparison", "ឧបករណ៍ប្រៀបធៀបជួល ឬទិញ",
      "Compare buying a home with renting and investing the difference: year-by-year net wealth, the break-even year and the final gap.",
      "ប្រៀបធៀបការទិញផ្ទះជាមួយការជួល និងវិនិយោគភាពខុសគ្នា៖ ទ្រព្យសុទ្ធតាមឆ្នាំ ឆ្នាំស្មើគ្នា និងគម្លាតចុងក្រោយ។",
      [num("price", "Home price", 300000.0, 1, BIG), num("down_pct", "Down payment (%)", 20.0, 0, 100), num("rate", "Mortgage rate (% per year)", 6.5, 0, 100), num("loan_years", "Mortgage term (years)", 30, 1, 50), num("appreciation", "Home price growth (% per year)", 3.0, -20, 30),
       num("tax_pct", "Property tax + insurance (% of value per year)", 1.5, 0, 20), num("maint_pct", "Maintenance (% of value per year)", 1.0, 0, 20), num("sell_pct", "Selling costs (% of sale price)", 6.0, 0, 30), num("rent", "Monthly rent for a similar home", 1800.0, 0, BIG),
       num("rent_growth", "Rent growth (% per year)", 3.0, -20, 30), num("invest_return", "Investment return (% per year)", 6.0, -20, 30), num("years", "Years to compare", 10, 1, 40)])
def rent_vs_buy_comparison_calculator(p, files_in, limits):
    down = p["price"] * p["down_pct"] / 100
    loan = p["price"] - down
    pay = pmt(loan, p["rate"], p["loan_years"]) if loan else 0.0
    mr = (1 + p["invest_return"] / 100) ** (1 / 12) - 1
    ar = (1 + p["appreciation"] / 100) ** (1 / 12) - 1
    gr = (1 + p["rent_growth"] / 100) ** (1 / 12) - 1
    port_buy, port_rent = 0.0, down
    value, rent = p["price"], p["rent"]
    rows, be = [], None
    for mth in range(1, p["years"] * 12 + 1):
        value *= 1 + ar
        owner = (pay if mth <= int(round(p["loan_years"] * 12)) else 0.0) + value * (p["tax_pct"] + p["maint_pct"]) / 1200
        diff = owner - rent
        port_buy *= 1 + mr
        port_rent *= 1 + mr
        if diff > 0:
            port_rent += diff
        else:
            port_buy += -diff
        if mth % 12 == 0:
            bal = balance_after(loan, p["rate"], p["loan_years"], mth) if loan else 0.0
            buy_w = value * (1 - p["sell_pct"] / 100) - bal + port_buy
            gap = buy_w - port_rent
            y = mth // 12
            if be is None and gap >= 0:
                be = y
            rows.append({"year": y, "home value": m2(value), "loan balance": m2(bal), "buyer net wealth": m2(buy_w), "renter net wealth": m2(port_rent), "buying ahead by": m2(gap)})
        rent *= 1 + gr
    last = rows[-1]
    gap = float(last["buying ahead by"])
    return rep(p, {"answer": (f"Buying wins after year {be}; at year {p['years']} buying is ahead by {m2(gap)}" if be and gap >= 0 else f"Renting stays ahead for {p['years']} years (by {m2(-gap)})" if gap < 0 else f"Buying is ahead by {m2(gap)} at year {p['years']}"),
                   "breakEvenYear": be if be else "not within the period", "finalBuyerNetWealth": last["buyer net wealth"], "finalRenterNetWealth": last["renter net wealth"], "netWealthDifference": m2(gap), "monthlyMortgagePayment": m2(pay), "downPayment": m2(down), "yearlyComparison": rows}, limits)


# ------------------------------------------------------------------ 4
@tool(CAT, "mortgage-refinance-break-even-calculator", "loans", "Mortgage Refinance Break-Even Calculator", "ឧបករណ៍គណនាចំណុចស្មើនៃការ Refinance កម្ចី",
      "See whether refinancing pays off: monthly savings, break-even months and total interest change.",
      "មើលថាតើការ refinance សមនឹងធ្វើឬទេ៖ ការសន្សំប្រចាំខែ ចំនួនខែដល់ចំណុចស្មើ និងការផ្លាស់ប្តូរការប្រាក់សរុប។",
      [num("balance", "Current loan balance", 250000.0, 1, BIG), num("old_rate", "Current rate (% per year)", 7.0, 0, 100), num("old_years", "Years left on current loan", 25, 1, 50), num("new_rate", "New rate (% per year)", 5.5, 0, 100), num("new_years", "New loan term (years)", 25, 1, 50),
       num("costs", "Closing costs of the new loan", 4000.0, 0, BIG), sel("roll", "Closing costs are", "cash", [("cash", "Paid in cash"), ("rolled", "Added to the new loan")])])
def mortgage_refinance_break_even_calculator(p, files_in, limits):
    old = pmt(p["balance"], p["old_rate"], p["old_years"])
    new_bal = p["balance"] + (p["costs"] if p["roll"] == "rolled" else 0)
    new = pmt(new_bal, p["new_rate"], p["new_years"])
    save = old - new
    old_total = old * p["old_years"] * 12
    new_total = new * p["new_years"] * 12 + (p["costs"] if p["roll"] == "cash" else 0)
    be = p["costs"] / save if save > 0 else None
    return rep(p, {"answer": (f"Saves {m2(save)}/month; break-even in {math.ceil(be)} months" if be else "Refinancing does not lower the payment"), "currentPayment": m2(old), "newPayment": m2(new), "monthlySavings": m2(save),
                   "breakEvenMonths": math.ceil(be) if be is not None else "never", "breakEvenYears": f"{be / 12:.1f}" if be is not None else "never", "totalPaidIfKeepOldLoan": m2(old_total), "totalPaidWithNewLoan": m2(new_total), "totalDifference": m2(old_total - new_total),
                   "verdict": "Worth it if you will keep the loan past the break-even point." if be is not None and old_total > new_total else "A shorter term or higher costs may mean you pay more overall."}, limits)


# ------------------------------------------------------------------ 5
@tool(CAT, "extra-mortgage-payment-payoff-calculator", "loans", "Extra Mortgage Payment Payoff Calculator", "ឧបករណ៍គណនាការបង់កម្ចីបន្ថែម",
      "See how extra monthly, yearly or one-off payments shorten a mortgage and how much interest you save.",
      "មើលថាតើការបង់បន្ថែមប្រចាំខែ ប្រចាំឆ្នាំ ឬម្តងគត់ កាត់បន្ថយរយៈពេលកម្ចី និងសន្សំការប្រាក់បានប៉ុន្មាន។",
      [num("loan", "Loan amount (or current balance)", 200000.0, 1, BIG), num("rate", "Interest rate (% per year)", 6.0, 0, 100), num("years", "Years left", 30, 1, 50), num("extra_monthly", "Extra per month", 200.0, 0, BIG), num("extra_yearly", "Extra once a year (month 12 of each year)", 0.0, 0, BIG),
       num("lump", "One-off lump sum", 0.0, 0, BIG), num("lump_month", "Lump sum paid in month number", 1, 1, 600)])
def extra_mortgage_payment_payoff_calculator(p, files_in, limits):
    r = p["rate"] / 1200
    base = pmt(p["loan"], p["rate"], p["years"])
    n0 = int(round(p["years"] * 12))

    def run(extra_m, extra_y, lump, lump_at):
        bal, tot_int, k = p["loan"], 0.0, 0
        while bal > 0.005 and k < 1200:
            k += 1
            i = bal * r
            pay = base + extra_m + (extra_y if k % 12 == 0 else 0) + (lump if k == lump_at else 0)
            pay = min(pay, bal + i)
            tot_int += i
            bal = bal + i - pay
        return k, tot_int
    k0, i0 = run(0, 0, 0, 0)
    k1, i1 = run(p["extra_monthly"], p["extra_yearly"], p["lump"], p["lump_month"])
    saved = k0 - k1
    return rep(p, {"answer": f"Paid off {saved // 12} years {saved % 12} months sooner, saving {m2(i0 - i1)} interest", "regularPayment": m2(base), "monthsWithoutExtra": k0, "monthsWithExtra": k1, "timeSaved": f"{saved // 12} years {saved % 12} months", "totalInterestWithoutExtra": m2(i0), "totalInterestWithExtra": m2(i1), "interestSaved": m2(i0 - i1),
                   "newPayoffLength": f"{k1 // 12} years {k1 % 12} months", "totalPaidWithExtra": m2(p["loan"] + i1)}, limits)


# ------------------------------------------------------------------ 6
@tool(CAT, "home-affordability-dti-calculator", "loans", "Home Affordability & DTI Calculator", "ឧបករណ៍គណនាសមត្ថភាពទិញផ្ទះ និង DTI",
      "Find the most expensive home you can afford from income, debts, down payment and rate, using front-end and back-end debt-to-income limits.",
      "រកតម្លៃផ្ទះខ្ពស់បំផុតដែលអ្នកអាចទិញបានពីប្រាក់ចំណូល បំណុល ប្រាក់កក់ និងអត្រា ដោយប្រើកម្រិត DTI ខាងមុខ និងខាងក្រោយ។",
      [num("income", "Gross income per year", 90000.0, 1, BIG), num("debts", "Other monthly debt payments", 500.0, 0, BIG), num("down", "Down payment available", 40000.0, 0, BIG), num("rate", "Mortgage rate (% per year)", 6.5, 0, 100), num("years", "Loan term (years)", 30, 1, 50),
       num("front", "Front-end DTI limit (% of income for housing)", 28.0, 1, 100), num("back", "Back-end DTI limit (% of income for all debt)", 36.0, 1, 100), num("tax_pct", "Property tax (% of price per year)", 1.2, 0, 20), num("ins_pct", "Insurance (% of price per year)", 0.35, 0, 20), num("hoa", "HOA per month", 0.0, 0, BIG)])
def home_affordability_dti_calculator(p, files_in, limits):
    mi = p["income"] / 12
    front, back = mi * p["front"] / 100, mi * p["back"] / 100 - p["debts"]
    budget = min(front, back)
    if budget - p["hoa"] <= 0:
        raise err("NOT_AFFORDABLE", "With these debts and limits there is no room left for a housing payment.")
    f = pmt(1.0, p["rate"], p["years"])
    k = f + (p["tax_pct"] + p["ins_pct"]) / 1200
    price = (budget - p["hoa"] + p["down"] * f) / k
    price = max(price, 0)
    loan = max(price - p["down"], 0)
    housing = pmt(loan, p["rate"], p["years"]) + price * (p["tax_pct"] + p["ins_pct"]) / 1200 + p["hoa"]
    return rep(p, {"answer": f"You can afford a home up to {m2(price)}", "maxHomePrice": m2(price), "loanAmount": m2(loan), "monthlyIncome": m2(mi), "frontEndLimitPayment": m2(front), "backEndLimitPayment": m2(back), "limitingRule": "front-end" if front <= back else "back-end (your other debts)",
                   "totalMonthlyHousing": m2(housing), "principalAndInterest": m2(pmt(loan, p["rate"], p["years"])), "taxAndInsurance": m2(price * (p["tax_pct"] + p["ins_pct"]) / 1200), "frontEndDtiPercent": f"{housing / mi * 100:.2f}", "backEndDtiPercent": f"{(housing + p['debts']) / mi * 100:.2f}", "downPaymentPercent": f"{p['down'] / price * 100:.1f}" if price else "n/a"}, limits)


# ------------------------------------------------------------------ 7
_AREA = {"sqm": 1.0, "sqft": 0.09290304, "acre": 4046.8564224, "hectare": 10000.0, "sqkm": 1e6, "sqyd": 0.83612736}
_AREA_OPTS = [("sqm", "Square metres"), ("sqft", "Square feet"), ("acre", "Acres"), ("hectare", "Hectares"), ("sqyd", "Square yards"), ("sqkm", "Square kilometres")]


@tool(CAT, "land-floor-price-per-area-calculator", "property", "Land & Floor Price per Area Calculator", "ឧបករណ៍គណនាតម្លៃដី និងជាន់ក្នុងមួយឯកតាក្រឡាផ្ទៃ",
      "Turn a price and an area in any unit into a price per square metre, square foot, acre and hectare, and get the total cost of the area you want.",
      "បំលែងតម្លៃ និងក្រឡាផ្ទៃក្នុងឯកតាណាមួយទៅជាតម្លៃក្នុងមួយម៉ែត្រការ៉េ ហ្វីតការ៉េ អាក និងហិកតា ហើយទទួលបានតម្លៃសរុបនៃក្រឡាផ្ទៃដែលអ្នកចង់បាន។",
      [num("price", "Total price", 50000.0, 0, BIG), num("area", "Area", 500.0, 0.0001, BIG), sel("unit", "Area unit", "sqm", _AREA_OPTS), num("want_area", "Area you want to cost (0 = skip)", 0.0, 0, BIG), sel("want_unit", "Unit of the area you want", "sqm", _AREA_OPTS)])
def land_floor_price_per_area_calculator(p, files_in, limits):
    sqm = p["area"] * _AREA[p["unit"]]
    per = p["price"] / sqm
    d = {"answer": f"{m2(per)} per square metre", "areaSquareMetres": f"{sqm:.4f}", "pricePerSquareMetre": m2(per), "pricePerSquareFoot": m2(per * _AREA["sqft"]), "pricePerSquareYard": m2(per * _AREA["sqyd"]), "pricePerAcre": m2(per * _AREA["acre"]), "pricePerHectare": m2(per * _AREA["hectare"])}
    if p["want_area"] > 0:
        w = p["want_area"] * _AREA[p["want_unit"]]
        d["wantedAreaSquareMetres"] = f"{w:.4f}"
        d["totalCostOfWantedArea"] = m2(w * per)
        d["answer"] += f"; {p['want_area']:g} {p['want_unit']} costs {m2(w * per)}"
    return rep(p, d, limits)


# ------------------------------------------------------------------ 8
@tool(CAT, "house-flip-arv-mao-calculator", "invest", "House Flip ARV & MAO Calculator", "ឧបករណ៍គណនា ARV និង MAO សម្រាប់ទិញលក់ផ្ទះ",
      "Find the Maximum Allowable Offer with the 70% rule and a full cost breakdown, and the profit at the price you plan to pay.",
      "រកតម្លៃផ្តល់ជូនអតិបរមាតាមច្បាប់ 70% និងការបំបែកថ្លៃចំណាយ ព្រមទាំងប្រាក់ចំណេញនៅតម្លៃដែលអ្នកគ្រោងបង់។",
      [num("arv", "After-repair value (ARV)", 300000.0, 1, BIG), num("rehab", "Rehab cost", 40000.0, 0, BIG), num("rule", "Rule percentage (usually 70)", 70.0, 1, 100), num("purchase", "Price you plan to pay", 160000.0, 0, BIG), num("buy_close", "Buying closing costs (% of purchase)", 2.0, 0, 20),
       num("hold_months", "Months you will hold it", 6, 0, 60), num("hold_monthly", "Holding cost per month (loan, tax, utilities)", 1500.0, 0, BIG), num("sell_pct", "Selling costs (% of ARV)", 8.0, 0, 30), num("target_profit", "Target profit", 30000.0, 0, BIG)])
def house_flip_arv_mao_calculator(p, files_in, limits):
    mao70 = p["arv"] * p["rule"] / 100 - p["rehab"]
    hold = p["hold_months"] * p["hold_monthly"]
    sell = p["arv"] * p["sell_pct"] / 100
    mao_cost = (p["arv"] - p["rehab"] - hold - sell - p["target_profit"]) / (1 + p["buy_close"] / 100)
    buy_c = p["purchase"] * p["buy_close"] / 100
    profit = p["arv"] - p["purchase"] - buy_c - p["rehab"] - hold - sell
    total_in = p["purchase"] + buy_c + p["rehab"] + hold
    return rep(p, {"answer": f"70%-rule MAO {m2(mao70)}; profit at your price {m2(profit)}", "maoByRule": m2(mao70), "maoByCosts": m2(max(mao_cost, 0)), "holdingCosts": m2(hold), "sellingCosts": m2(sell), "buyingCosts": m2(buy_c), "totalCashIn": m2(total_in), "profitAtPlannedPrice": m2(profit),
                   "profitMarginPercentOfArv": f"{profit / p['arv'] * 100:.1f}", "returnOnCostPercent": f"{profit / total_in * 100:.1f}" if total_in else "n/a", "planVerdict": "Your price is at or under the rule's MAO." if p["purchase"] <= mao70 else "Your price is above the rule's MAO. Negotiate or cut costs."}, limits)


# ------------------------------------------------------------------ 9
@tool(CAT, "commercial-nnn-lease-escalator-calculator", "invest", "Commercial NNN Lease Calculator", "ឧបករណ៍គណនាភតិសន្យាពាណិជ្ជកម្ម NNN",
      "Build a year-by-year commercial lease schedule with annual rent escalation and triple-net (NNN) charges.",
      "បង្កើតតារាងភតិសន្យាពាណិជ្ជកម្មតាមឆ្នាំ ជាមួយការឡើងថ្លៃជួលប្រចាំឆ្នាំ និងថ្លៃ NNN។",
      [num("area", "Leased area (square feet or metres)", 10000.0, 1, 1e9), num("base", "Base rent per area unit per year", 20.0, 0, 1e6), num("escalation", "Annual rent increase (%)", 3.0, 0, 50), num("nnn", "NNN charges per area unit per year", 6.0, 0, 1e6), num("nnn_growth", "Annual NNN increase (%)", 2.0, 0, 50),
       num("years", "Lease term (years)", 5, 1, 30), num("free_months", "Free rent months at the start", 0, 0, 36)])
def commercial_nnn_lease_escalator_calculator(p, files_in, limits):
    rows, tot_base, tot_nnn = [], 0.0, 0.0
    free = p["free_months"]
    for y in range(1, p["years"] + 1):
        rate = p["base"] * (1 + p["escalation"] / 100) ** (y - 1)
        base = p["area"] * rate
        nnn = p["area"] * p["nnn"] * (1 + p["nnn_growth"] / 100) ** (y - 1)
        fm = min(free, 12)
        free -= fm
        base_paid = base * (12 - fm) / 12
        tot_base += base_paid
        tot_nnn += nnn
        rows.append({"year": y, "base rent per unit": m2(rate), "base rent paid": m2(base_paid), "NNN charges": m2(nnn), "total for year": m2(base_paid + nnn), "total per month": m2((base_paid + nnn) / 12), "all-in per unit": m2((base_paid + nnn) / p["area"])})
    total = tot_base + tot_nnn
    return rep(p, {"answer": f"{m2(total)} over {p['years']} years", "totalBaseRent": m2(tot_base), "totalNnn": m2(tot_nnn), "totalLeaseCost": m2(total), "averagePerYear": m2(total / p["years"]), "firstYearAllIn": rows[0]["total for year"], "lastYearAllIn": rows[-1]["total for year"], "leaseSchedule": rows}, limits)


# ------------------------------------------------------------------ 10
@tool(CAT, "security-deposit-prorated-rent-calculator", "property", "Security Deposit & Prorated Rent Calculator", "ឧបករណ៍គណនាប្រាក់កក់ និងថ្លៃជួលតាមថ្ងៃ",
      "Calculate exact prorated rent for a partial first or last month from the real number of days, plus the security deposit and refund.",
      "គណនាថ្លៃជួលតាមសមាមាត្រត្រឹមត្រូវសម្រាប់ខែដំបូង ឬខែចុងក្រោយដែលមិនពេញខែ ពីចំនួនថ្ងៃពិត ជាមួយប្រាក់កក់ និងការសងវិញ។",
      [num("rent", "Monthly rent", 1500.0, 0, 1e9), text("move_in", "Move-in date (YYYY-MM-DD)", "2026-03-11", "2026-03-11", "2026-03-11"), text("move_out", "Move-out date (optional, last day you stay)", "2026-08-10", "2026-08-10", "2026-08-10"), sel("method", "Days in a month", "actual", [("actual", "Actual days in that month"), ("30", "Always 30 days")]),
       num("deposit_months", "Deposit (months of rent)", 1.0, 0, 12), num("deductions", "Deductions from the deposit (damage, unpaid bills)", 0.0, 0, 1e9)])
def security_deposit_prorated_rent_calculator(p, files_in, limits):
    ci = _d(p["move_in"], "Move-in date")

    def dim(d):
        return 30 if p["method"] == "30" else ((d.replace(day=28) + dt.timedelta(days=4)).replace(day=1) - dt.timedelta(days=1)).day
    first_days = dim(ci) - ci.day + 1
    if p["method"] == "30":
        first_days = min(first_days, 30)
    first = p["rent"] * first_days / dim(ci)
    deposit = p["rent"] * p["deposit_months"]
    d = {"answer": f"First month prorated: {m2(first)} for {first_days} days", "firstMonthDays": first_days, "firstMonthDaysInMonth": dim(ci), "firstMonthProratedRent": m2(first), "dailyRateFirstMonth": m2(p["rent"] / dim(ci)), "securityDeposit": m2(deposit),
         "dueAtMoveIn": m2(first + deposit), "depositRefund": m2(max(deposit - p["deductions"], 0)), "deductionsOverDeposit": m2(max(p["deductions"] - deposit, 0))}
    if p["move_out"].strip():
        co = _d(p["move_out"], "Move-out date")
        if co < ci:
            raise err("INVALID_DATE", "The move-out date is before the move-in date.")
        last_days = co.day
        last = p["rent"] * last_days / dim(co)
        if co.replace(day=1) == ci.replace(day=1):
            only = (co - ci).days + 1
            d["lastMonthDays"] = only
            d["lastMonthProratedRent"] = m2(p["rent"] * only / dim(ci))
            d["note"] = "Move-in and move-out are in the same month, so only the days between them are charged."
        else:
            d["lastMonthDays"] = last_days
            d["lastMonthProratedRent"] = m2(last)
            months = (co.year - ci.year) * 12 + co.month - ci.month - 1
            d["fullMonthsBetween"] = months
            d["totalRentForStay"] = m2(first + months * p["rent"] + last)
    return rep(p, d, limits)


# ------------------------------------------------------------------ 11
@tool(CAT, "closing-cost-transfer-tax-estimator", "loans", "Closing Cost & Transfer Tax Estimator", "ឧបករណ៍ប៉ាន់ស្មានថ្លៃបិទការទិញ និងពន្ធផ្ទេរកម្មសិទ្ធិ",
      "Estimate the buyer and seller closing sheets from the price, loan share, lender fees, title, escrow, transfer tax and agent commission.",
      "ប៉ាន់ស្មានតារាងបិទការទិញរបស់អ្នកទិញ និងអ្នកលក់ ពីតម្លៃ ចំណែកកម្ចី ថ្លៃធនាគារ ក្បាលដី escrow ពន្ធផ្ទេរកម្មសិទ្ធិ និងកម្រៃជើងសារ។",
      [num("price", "Sale price", 300000.0, 1, BIG), num("loan_pct", "Loan (% of price)", 80.0, 0, 100), num("orig", "Loan origination fee (% of loan)", 1.0, 0, 10), num("title", "Title insurance (% of price)", 0.5, 0, 10), num("escrow", "Escrow / legal fee (% of price)", 0.3, 0, 10),
       num("transfer_buyer", "Transfer tax paid by buyer (% of price)", 0.5, 0, 20), num("transfer_seller", "Transfer tax paid by seller (% of price)", 0.0, 0, 20), num("flat_buyer", "Buyer flat fees (appraisal, inspection, recording)", 1200.0, 0, BIG), num("commission", "Agent commission paid by seller (% of price)", 5.0, 0, 20),
       num("flat_seller", "Seller flat fees", 800.0, 0, BIG), num("payoff", "Seller's mortgage payoff", 0.0, 0, BIG)])
def closing_cost_transfer_tax_estimator(p, files_in, limits):
    loan = p["price"] * p["loan_pct"] / 100
    down = p["price"] - loan
    b = [("Loan origination", loan * p["orig"] / 100), ("Title insurance", p["price"] * p["title"] / 100), ("Escrow / legal", p["price"] * p["escrow"] / 100), ("Transfer tax (buyer)", p["price"] * p["transfer_buyer"] / 100), ("Flat fees", p["flat_buyer"])]
    s = [("Agent commission", p["price"] * p["commission"] / 100), ("Transfer tax (seller)", p["price"] * p["transfer_seller"] / 100), ("Flat fees", p["flat_seller"])]
    bt, st = sum(x[1] for x in b), sum(x[1] for x in s)
    return rep(p, {"answer": f"Buyer closing costs {m2(bt)}; seller net proceeds {m2(p['price'] - st - p['payoff'])}", "loanAmount": m2(loan), "downPayment": m2(down), "buyerClosingCosts": m2(bt), "buyerClosingCostsPercent": f"{bt / p['price'] * 100:.2f}", "cashNeededByBuyer": m2(down + bt),
                   "sellerClosingCosts": m2(st), "sellerClosingCostsPercent": f"{st / p['price'] * 100:.2f}", "sellerNetProceeds": m2(p["price"] - st - p["payoff"]),
                   "buyerSheet": [{"item": n, "amount": m2(v)} for n, v in b] + [{"item": "Total buyer costs", "amount": m2(bt)}], "sellerSheet": [{"item": n, "amount": m2(v)} for n, v in s] + [{"item": "Mortgage payoff", "amount": m2(p["payoff"])}, {"item": "Total seller costs", "amount": m2(st + p["payoff"])}]}, limits)


# ------------------------------------------------------------------ 12
@tool(CAT, "room-square-footage-paint-flooring-estimator", "property", "Room Area, Paint & Flooring Estimator", "ឧបករណ៍ប៉ាន់ស្មានក្រឡាផ្ទៃបន្ទប់ ថ្នាំលាប និងកម្រាលឥដ្ឋ",
      "Calculate floor and wall area (minus doors and windows), litres of paint with coats, and boxes of tile or flooring including waste.",
      "គណនាក្រឡាផ្ទៃឥដ្ឋ និងជញ្ជាំង (ដកទ្វារ និងបង្អួច) លីត្រថ្នាំលាបតាមស្រទាប់ និងប្រអប់ក្បឿង ឬកម្រាលឥដ្ឋរួមទាំងការខាតបង់។",
      [num("length", "Room length", 5.0, 0.1, 1000), num("width", "Room width", 4.0, 0.1, 1000), num("height", "Ceiling height", 2.5, 0.1, 100), sel("unit", "Unit of the room size", "m", [("m", "Metres"), ("ft", "Feet")]),
       num("doors", "Number of doors", 1, 0, 50), num("door_area", "Area of one door (m²)", 1.8, 0, 50), num("windows", "Number of windows", 2, 0, 100), num("window_area", "Area of one window (m²)", 1.5, 0, 50),
       num("coats", "Coats of paint", 2, 1, 5), num("paint_cover", "Paint coverage (m² per litre)", 10.0, 1, 50), sel("ceiling", "Paint the ceiling too?", "no", [("no", "No"), ("yes", "Yes")]), num("box_cover", "Flooring coverage per box (m²)", 2.2, 0.1, 100), num("waste", "Waste allowance (%)", 10.0, 0, 50)])
def room_square_footage_paint_flooring_estimator(p, files_in, limits):
    k = 0.3048 if p["unit"] == "ft" else 1.0
    L, W, H = p["length"] * k, p["width"] * k, p["height"] * k
    floor = L * W
    walls_gross = 2 * (L + W) * H
    openings = p["doors"] * p["door_area"] + p["windows"] * p["window_area"]
    if openings >= walls_gross:
        raise err("OPENINGS_TOO_LARGE", "The doors and windows are bigger than the walls. Check their areas (in square metres).")
    walls = walls_gross - openings
    paint_area = walls + (floor if p["ceiling"] == "yes" else 0)
    litres = paint_area * p["coats"] / p["paint_cover"]
    floor_w = floor * (1 + p["waste"] / 100)
    boxes = math.ceil(floor_w / p["box_cover"] - 1e-9)
    sqft = 10.76391041671
    return rep(p, {"answer": f"Floor {floor:.2f} m², paint {litres:.1f} L, {boxes} boxes of flooring", "floorAreaSqm": f"{floor:.2f}", "floorAreaSqft": f"{floor * sqft:.1f}", "grossWallAreaSqm": f"{walls_gross:.2f}", "openingsAreaSqm": f"{openings:.2f}", "netWallAreaSqm": f"{walls:.2f}", "netWallAreaSqft": f"{walls * sqft:.1f}",
                   "paintedAreaSqm": f"{paint_area:.2f}", "paintLitres": f"{litres:.2f}", "paintLitresRoundedUp": math.ceil(litres * 2) / 2, "flooringWithWasteSqm": f"{floor_w:.2f}", "flooringBoxes": boxes, "perimeterM": f"{2 * (L + W):.2f}", "skirtingBoardM": f"{2 * (L + W) - p['doors'] * 0.9:.2f}"}, limits)


# ================================================================== top-up: tools 13-20
@tool(CAT, "brrrr-strategy-calculator", "invest", "BRRRR Strategy Calculator", "ឧបករណ៍គណនាយុទ្ធសាស្ត្រ BRRRR",
      "Check a Buy, Rehab, Rent, Refinance, Repeat deal: all-in cost, the refinance loan, how much cash stays in the deal and the cash flow after the refinance.",
      "ពិនិត្យកិច្ចព្រមព្រៀង Buy, Rehab, Rent, Refinance, Repeat៖ ថ្លៃសរុប កម្ចីបង់ឡើងវិញ សាច់ប្រាក់ដែលនៅសល់ក្នុងកិច្ចការ និងលំហូរសាច់ប្រាក់បន្ទាប់ពី refinance។",
      [num("purchase", "Purchase price", 120000.0, 1, BIG), num("rehab", "Rehab cost", 30000.0, 0, BIG), num("closing", "Buying costs", 4000.0, 0, BIG), num("holding", "Holding costs until refinance", 6000.0, 0, BIG), num("arv", "After-repair value (ARV)", 220000.0, 1, BIG),
       num("ltv", "Refinance loan-to-value (%)", 75.0, 1, 100), num("rate", "Refinance rate (% per year)", 7.0, 0, 100), num("years", "Refinance term (years)", 30, 1, 50), num("rent", "Monthly rent", 2100.0, 0, BIG), num("vacancy", "Vacancy (%)", 5.0, 0, 100), num("expenses", "Other expenses per month (tax, insurance, repairs)", 550.0, 0, BIG)])
def brrrr_strategy_calculator(p, files_in, limits):
    allin = p["purchase"] + p["rehab"] + p["closing"] + p["holding"]
    loan = p["arv"] * p["ltv"] / 100
    left = allin - loan
    pay = pmt(loan, p["rate"], p["years"])
    noi = p["rent"] * (1 - p["vacancy"] / 100) - p["expenses"]
    cf = noi - pay
    coc = cf * 12 / left * 100 if left > 0 else None
    equity = p["arv"] - loan
    return rep(p, {"answer": f"{m2(left)} stays in the deal; cash flow {m2(cf)}/month" if left > 0 else f"All your cash comes back ({m2(-left)} extra); cash flow {m2(cf)}/month", "allInCost": m2(allin), "refinanceLoan": m2(loan), "cashLeftInDeal": m2(max(left, 0)), "cashOutBeyondInvestment": m2(max(-left, 0)), "monthlyPayment": m2(pay), "monthlyNoi": m2(noi),
                   "monthlyCashFlow": m2(cf), "annualCashFlow": m2(cf * 12), "cashOnCashPercent": f"{coc:.2f}" if coc is not None else "infinite (no cash left in)", "equityAfterRefinance": m2(equity), "allInPercentOfArv": f"{allin / p['arv'] * 100:.1f}", "passesSeventyPercentRule": "yes" if allin <= p["arv"] * 0.75 else "no (all-in is over 75% of ARV)",
                   "dscr": f"{noi / pay:.2f}" if pay else "no loan"}, limits)


@tool(CAT, "airbnb-short-term-rental-calculator", "invest", "Airbnb Short-Term Rental Calculator", "ឧបករណ៍គណនាការជួលរយៈពេលខ្លី Airbnb",
      "Estimate monthly income from a short-term rental from nightly rate, occupancy and stay length, and compare it with a long-term tenant.",
      "ប៉ាន់ស្មានប្រាក់ចំណូលប្រចាំខែពីការជួលរយៈពេលខ្លី ពីតម្លៃក្នុងមួយយប់ អត្រាបំពេញ និងរយៈពេលស្នាក់ ហើយប្រៀបធៀបជាមួយអ្នកជួលរយៈពេលវែង។",
      [num("rate", "Nightly rate", 70.0, 1, BIG), num("occupancy", "Occupancy (% of nights booked)", 65.0, 0, 100), num("stay", "Average stay (nights)", 3.0, 1, 365), num("cleaning_fee", "Cleaning fee charged per stay", 25.0, 0, BIG), num("cleaning_cost", "Cleaning cost you pay per stay", 20.0, 0, BIG),
       num("platform", "Platform fee (%)", 3.0, 0, 50), num("mgmt", "Management fee (% of income)", 0.0, 0, 50), num("fixed", "Fixed costs per month (rent or mortgage, internet, insurance)", 700.0, 0, BIG), num("utilities", "Utilities and supplies per month", 120.0, 0, BIG), num("long_rent", "Long-term rent you could get instead", 650.0, 0, BIG)])
def airbnb_short_term_rental_calculator(p, files_in, limits):
    nights = 365 / 12 * p["occupancy"] / 100
    stays = nights / p["stay"]
    gross = nights * p["rate"] + stays * p["cleaning_fee"]
    fees = gross * p["platform"] / 100
    mg = (gross - fees) * p["mgmt"] / 100
    costs = fees + mg + stays * p["cleaning_cost"] + p["fixed"] + p["utilities"]
    net = gross - costs
    per_night = (p["fixed"] + p["utilities"]) / (365 / 12)
    unit = p["rate"] * (1 - p["platform"] / 100) * (1 - p["mgmt"] / 100) - p["cleaning_cost"] / p["stay"] + p["cleaning_fee"] / p["stay"] * (1 - p["platform"] / 100) * (1 - p["mgmt"] / 100)
    be = (p["fixed"] + p["utilities"]) / (unit * 365 / 12) * 100 if unit > 0 else None
    long_net = p["long_rent"] - p["fixed"]
    return rep(p, {"answer": f"About {m2(net)} per month after costs ({m2(net - long_net)} {'more' if net >= long_net else 'less'} than renting long term)", "nightsBookedPerMonth": f"{nights:.1f}", "staysPerMonth": f"{stays:.1f}", "grossIncomePerMonth": m2(gross), "platformFees": m2(fees), "managementFees": m2(mg), "cleaningCosts": m2(stays * p["cleaning_cost"]),
                   "totalCostsPerMonth": m2(costs), "netIncomePerMonth": m2(net), "netIncomePerYear": m2(net * 12), "breakEvenOccupancyPercent": f"{be:.1f}" if be is not None else "never (costs are higher than income per night)", "breakEvenNightlyRateAtThisOccupancy": m2(max(0.0, (p["fixed"] + p["utilities"] + stays * (p["cleaning_cost"] - p["cleaning_fee"] * (1 - p["platform"] / 100))) / (nights * (1 - p["platform"] / 100) * (1 - p["mgmt"] / 100)))) if nights else "n/a",
                   "longTermNetPerMonth": m2(long_net), "shortTermBeatsLongTerm": "yes" if net > long_net else "no", "fixedCostPerNight": m2(per_night)}, limits)


@tool(CAT, "property-management-fee-calculator", "property", "Property Management Fee Calculator", "ឧបករណ៍គណនាថ្លៃគ្រប់គ្រងអចលនទ្រព្យ",
      "Add up what a property manager costs in a year (monthly fee, leasing fee, renewals, maintenance mark-up) and your real net rent.",
      "បូកសរុបថ្លៃអ្នកគ្រប់គ្រងអចលនទ្រព្យក្នុងមួយឆ្នាំ (ថ្លៃប្រចាំខែ ថ្លៃរកអ្នកជួល ការបន្ត និងថ្លៃសេវាជួសជុល) និងថ្លៃជួលសុទ្ធពិតប្រាកដរបស់អ្នក។",
      [num("rent", "Monthly rent", 1500.0, 1, BIG), num("monthly_pct", "Monthly management fee (% of rent collected)", 8.0, 0, 50), num("leasing_pct", "Leasing fee (% of first month's rent, when a tenant is found)", 50.0, 0, 200), num("renewal", "Lease renewal fee", 150.0, 0, BIG), num("lease_months", "Lease length (months)", 12, 1, 60),
       num("vacancy", "Vacancy (%)", 5.0, 0, 100), num("repairs", "Repairs per year", 900.0, 0, BIG), num("markup", "Manager mark-up on repairs (%)", 10.0, 0, 100), num("tenant_changes", "New tenants per year (0 to 1)", 0.4, 0, 3)])
def property_management_fee_calculator(p, files_in, limits):
    collected = p["rent"] * 12 * (1 - p["vacancy"] / 100)
    monthly = collected * p["monthly_pct"] / 100
    leasing = p["rent"] * p["leasing_pct"] / 100 * p["tenant_changes"]
    renew = p["renewal"] * max(0.0, 1 - p["tenant_changes"]) * 12 / p["lease_months"]
    mk = p["repairs"] * p["markup"] / 100
    total = monthly + leasing + renew + mk
    return rep(p, {"answer": f"Management costs {m2(total)} a year, {total / collected * 100:.1f}% of the rent collected", "rentCollectedPerYear": m2(collected), "monthlyFees": m2(monthly), "leasingFees": m2(leasing), "renewalFees": m2(renew), "repairMarkup": m2(mk), "totalFeesPerYear": m2(total), "totalFeesPerMonth": m2(total / 12),
                   "effectivePercentOfRent": f"{total / collected * 100:.2f}", "netRentAfterManagerPerYear": m2(collected - total - p["repairs"]), "netRentPerMonth": m2((collected - total - p["repairs"]) / 12), "selfManageHoursBreakEven": f"{total / 25:.0f} hours a year at 25 per hour"}, limits)


@tool(CAT, "hoa-condo-special-assessment-splitter", "property", "HOA & Condo Special Assessment Splitter", "ឧបករណ៍បែងចែកការប៉ាន់ស្មានពិសេស HOA និងខុនដូ",
      "Split a special assessment among owners equally or by ownership share, and see the monthly payment if it is spread over time.",
      "បែងចែកការប៉ាន់ស្មានពិសេសក្នុងចំណោមម្ចាស់ស្មើគ្នា ឬតាមចំណែកកម្មសិទ្ធិ ហើយមើលការបង់ប្រចាំខែបើបែងចែកតាមពេលវេលា។",
      [num("total", "Total assessment", 120000.0, 1, BIG), sel("method", "Split", "share", [("share", "By ownership share"), ("equal", "Equally")]), area("units", "Units (name | share or square metres)", "Unit 101 | 60\nUnit 102 | 60\nUnit 201 | 90\nPenthouse | 150"), num("months", "Spread over (months, 1 = pay once)", 12, 1, 120), num("rate", "Interest (% per year, 0 if none)", 0.0, 0, 100),
       num("reserve_pct", "Part paid from the reserve fund (%)", 0.0, 0, 100)])
def hoa_condo_special_assessment_splitter(p, files_in, limits):
    units = []
    for i, ln in enumerate(xkit.lines_of(p["units"], cap=500), 1):
        parts = [x.strip() for x in ln.split("|")]
        try:
            sh = float(parts[1]) if len(parts) > 1 and parts[1] else 1.0
        except ValueError:
            raise err("INVALID_UNIT", f"Line {i}: '{parts[1][:15]}' is not a number.") from None
        if sh <= 0:
            raise err("INVALID_UNIT", f"Line {i}: the share must be above zero.")
        units.append((parts[0] or f"Unit {i}", sh))
    if not units:
        raise err("EMPTY_INPUT", "Please add at least one unit.")
    owed = p["total"] * (1 - p["reserve_pct"] / 100)
    tot = sum(s for _, s in units) if p["method"] == "share" else len(units)
    rows, check = [], 0.0
    for n, s in units:
        amt = owed * (s if p["method"] == "share" else 1) / tot
        mo = pmt(amt, p["rate"], p["months"] / 12) if p["months"] > 1 else amt
        check += amt
        rows.append({"unit": n, "share": f"{(s if p['method'] == 'share' else 1) / tot * 100:.2f}%", "total owed": m2(amt), "monthly": m2(mo), "interest paid": m2(mo * p["months"] - amt) if p["months"] > 1 else "0.00"})
    return rep(p, {"answer": f"{m2(owed)} split over {len(units)} units", "paidByOwners": m2(owed), "paidFromReserve": m2(p["total"] - owed), "units": len(units), "months": int(p["months"]), "totalCollected": m2(check), "owners": rows}, limits)


@tool(CAT, "home-equity-heloc-calculator", "loans", "Home Equity & HELOC Calculator", "ឧបករណ៍គណនាមូលធនផ្ទះ និង HELOC",
      "Find your home equity, how much a lender may let you borrow against it, and the payments during the draw and repayment periods.",
      "រកមូលធនផ្ទះរបស់អ្នក ចំនួនដែលអ្នកផ្តល់កម្ចីអាចឱ្យខ្ចីបាន និងការបង់ក្នុងអំឡុងពេលដកប្រាក់ និងសងប្រាក់។",
      [num("value", "Home value", 300000.0, 1, BIG), num("balance", "Mortgage balance", 180000.0, 0, BIG), num("max_cltv", "Lender's maximum combined loan-to-value (%)", 85.0, 1, 100), num("draw", "Amount you want to borrow", 40000.0, 0, BIG), num("rate", "HELOC rate (% per year)", 8.5, 0, 100),
       num("draw_years", "Draw period (years, interest only)", 10, 0, 30), num("repay_years", "Repayment period (years)", 20, 1, 30)])
def home_equity_heloc_calculator(p, files_in, limits):
    eq = p["value"] - p["balance"]
    limit = max(0.0, p["value"] * p["max_cltv"] / 100 - p["balance"])
    io_pay = p["draw"] * p["rate"] / 1200
    rep_pay = pmt(p["draw"], p["rate"], p["repay_years"]) if p["draw"] else 0.0
    interest_total = io_pay * p["draw_years"] * 12 + rep_pay * p["repay_years"] * 12 - p["draw"]
    cltv = (p["balance"] + p["draw"]) / p["value"] * 100
    return rep(p, {"answer": f"Equity {m2(eq)}; you may borrow up to {m2(limit)}", "homeEquity": m2(eq), "equityPercent": f"{eq / p['value'] * 100:.1f}", "maxBorrowable": m2(limit), "currentLtvPercent": f"{p['balance'] / p['value'] * 100:.1f}", "combinedLtvAfterDraw": f"{cltv:.1f}", "withinLenderLimit": "yes" if p["draw"] <= limit + 1e-9 else f"no (over by {m2(p['draw'] - limit)})",
                   "interestOnlyPaymentPerMonth": m2(io_pay), "repaymentPaymentPerMonth": m2(rep_pay), "paymentJump": m2(rep_pay - io_pay), "totalInterest": m2(max(interest_total, 0)), "note": "Rates on a HELOC usually move with the market, so payments can change."}, limits)


@tool(CAT, "earnest-money-escrow-timeline-helper", "property", "Earnest Money & Escrow Timeline Helper", "ឧបករណ៍ជំនួយកាលវិភាគប្រាក់កក់ និង Escrow",
      "Turn a contract date into the key deadlines of a home purchase: earnest money, inspection, appraisal, financing and closing, with weekend warnings.",
      "បំលែងកាលបរិច្ឆេទកិច្ចសន្យាទៅជាកាលកំណត់សំខាន់ៗនៃការទិញផ្ទះ៖ ប្រាក់កក់ ការត្រួតពិនិត្យ ការវាយតម្លៃ ហិរញ្ញប្បទាន និងបិទកិច្ចសន្យា ជាមួយការព្រមានចុងសប្តាហ៍។",
      [text("contract", "Contract signed (YYYY-MM-DD)", "2027-03-01", "2027-03-01", "2027-03-01"), num("earnest_pct", "Earnest money (% of price)", 1.0, 0, 20), num("price", "Purchase price", 250000.0, 1, BIG), num("earnest_days", "Earnest money due after (days)", 3, 0, 30), num("inspection_days", "Inspection period (days)", 10, 0, 60),
       num("appraisal_days", "Appraisal due after (days)", 21, 0, 90), num("financing_days", "Financing contingency ends after (days)", 30, 0, 120), num("closing_days", "Closing after (days)", 45, 1, 365)])
def earnest_money_escrow_timeline_helper(p, files_in, limits):
    d0 = _d(p["contract"], "The contract date")
    steps = [("Contract signed", 0), ("Earnest money due", p["earnest_days"]), ("Inspection period ends", p["inspection_days"]), ("Appraisal due", p["appraisal_days"]), ("Financing contingency ends", p["financing_days"]), ("Closing", p["closing_days"])]
    if p["financing_days"] >= p["closing_days"] or p["inspection_days"] >= p["closing_days"]:
        raise err("INVALID_TIMELINE", "Inspection and financing deadlines must come before the closing day.")
    rows, warn = [], 0
    for n, k in steps:
        d = d0 + dt.timedelta(days=int(k))
        we = d.weekday() >= 5
        warn += we
        rows.append({"step": n, "date": str(d), "weekday": d.strftime("%A"), "daysFromContract": int(k), "warning": "falls on a weekend; check if it moves to the next business day" if we else ""})
    close = d0 + dt.timedelta(days=int(p["closing_days"]))
    return rep(p, {"answer": f"Closing on {close} ({close.strftime('%A')}); earnest money {m2(p['price'] * p['earnest_pct'] / 100)}", "earnestMoney": m2(p["price"] * p["earnest_pct"] / 100), "closingDate": str(close), "weekendWarnings": warn, "timeline": rows, "note": "Check your contract for exact rules: many count business days and some deadlines roll to the next business day."}, limits)


@tool(CAT, "concrete-tile-drywall-material-estimator", "property", "Concrete, Tile & Drywall Estimator", "ឧបករណ៍ប៉ាន់ស្មានបេតុង ក្បឿង និង Drywall",
      "Estimate how much concrete, how many tiles or how many drywall sheets a job needs, with a waste allowance.",
      "ប៉ាន់ស្មានបរិមាណបេតុង ចំនួនក្បឿង ឬចំនួនសន្លឹក drywall ដែលការងារត្រូវការ ជាមួយប្រាក់ទុកសម្រាប់ខ្ជះខ្ជាយ។",
      [sel("material", "Material", "concrete", [("concrete", "Concrete slab"), ("tile", "Floor or wall tiles"), ("drywall", "Drywall sheets")]), num("length", "Length", 4.0, 0.01, 100000), num("width", "Width (or wall height)", 3.0, 0.01, 100000), num("depth", "Thickness for concrete (in the same unit as length)", 0.1, 0.001, 100), sel("unit", "Unit", "m", [("m", "Metres"), ("ft", "Feet")]),
       num("tile_w", "Tile width (cm)", 30.0, 1, 300), num("tile_h", "Tile height (cm)", 30.0, 1, 300), num("waste", "Waste allowance (%)", 10.0, 0, 50), num("coats", "Drywall sides (1 or 2)", 1, 1, 2)])
def concrete_tile_drywall_material_estimator(p, files_in, limits):
    f = 1.0 if p["unit"] == "m" else 0.3048
    L, W, T = p["length"] * f, p["width"] * f, p["depth"] * f
    k = 1 + p["waste"] / 100
    area_m = L * W
    if p["material"] == "concrete":
        v = L * W * T
        vw = v * k
        bags = math.ceil(vw / 0.017 - 1e-9)
        return rep(p, {"answer": f"{vw:.2f} m3 of concrete ({vw * 1.30795:.2f} yd3), about {bags} bags of 80 lb mix", "volumeM3": round(v, 3), "volumeWithWasteM3": round(vw, 3), "volumeWithWasteYd3": round(vw * 1.30795, 3), "volumeWithWasteFt3": round(vw * 35.3147, 2), "bags80lb": bags, "bags40kgApprox": math.ceil(vw / 0.0185 - 1e-9), "readyMixTrucksOf6m3": round(vw / 6, 2), "areaM2": round(area_m, 3)}, limits)
    if p["material"] == "tile":
        ta = p["tile_w"] / 100 * p["tile_h"] / 100
        n = math.ceil(area_m * k / ta - 1e-9)
        return rep(p, {"answer": f"{n} tiles for {area_m:.2f} m2", "areaM2": round(area_m, 3), "areaFt2": round(area_m * 10.7639, 2), "tileAreaM2": round(ta, 4), "tilesWithoutWaste": math.ceil(area_m / ta - 1e-9), "tilesWithWaste": n, "extraTiles": n - math.ceil(area_m / ta - 1e-9), "boxesOf10": math.ceil(n / 10), "groutNote": "About 0.3 to 0.6 kg of grout per m2 for 3 mm joints on 30 cm tiles."}, limits)
    sheet = 1.2 * 2.4
    n = math.ceil(area_m * p["coats"] * k / sheet - 1e-9)
    return rep(p, {"answer": f"{n} sheets of 1.2 x 2.4 m drywall for {area_m * p['coats']:.2f} m2", "wallAreaM2": round(area_m * p["coats"], 3), "sheets1200x2400": n, "sheetAreaM2": sheet, "screwsApprox": n * 32, "jointCompoundKgApprox": round(area_m * p["coats"] * 0.5, 1), "jointTapeMetresApprox": round(area_m * p["coats"] * 1.2, 1)}, limits)


@tool(CAT, "lease-renewal-rent-increase-calculator", "property", "Lease Renewal Rent Increase Calculator", "ឧបករណ៍គណនាការបង្កើនថ្លៃជួលពេលបន្តកិច្ចសន្យា",
      "Compare a rent increase at renewal with the cost of losing the tenant (vacancy and turnover), and see how it sits against market rent.",
      "ប្រៀបធៀបការបង្កើនថ្លៃជួលពេលបន្តកិច្ចសន្យាជាមួយថ្លៃដែលបាត់បង់អ្នកជួល (ទំនេរ និងផ្លាស់ប្តូរ) ហើយមើលវានៅជិតថ្លៃទីផ្សារ។",
      [num("current", "Current monthly rent", 1000.0, 1, BIG), num("increase_pct", "Proposed increase (%)", 5.0, -50, 100), num("market", "Market rent for this unit", 1100.0, 1, BIG), num("vacancy_months", "Months empty if the tenant leaves", 1.5, 0, 12), num("turnover", "Turnover cost (cleaning, repairs, advertising, fees)", 800.0, 0, BIG),
       num("leave_prob", "Chance the tenant leaves at this price (%)", 20.0, 0, 100), num("months", "New lease length (months)", 12, 1, 60)])
def lease_renewal_rent_increase_calculator(p, files_in, limits):
    new = p["current"] * (1 + p["increase_pct"] / 100)
    extra = (new - p["current"]) * p["months"]
    loss = p["vacancy_months"] * p["market"] + p["turnover"]
    ex_leave = p["leave_prob"] / 100 * loss
    reletting = p["market"] * (p["months"] - p["vacancy_months"]) - p["turnover"]
    renew = new * p["months"]
    top = (p["market"] / p["current"] - 1) * 100
    return rep(p, {"answer": f"New rent {m2(new)} ({'+' if new >= p['current'] else ''}{m2(new - p['current'])} a month); expected net gain {m2(extra - ex_leave)}", "newRent": m2(new), "increasePerMonth": m2(new - p["current"]), "extraIncomeOverLease": m2(extra), "costIfTenantLeaves": m2(loss), "expectedLossFromTurnover": m2(ex_leave), "expectedNetGain": m2(extra - ex_leave),
                   "newRentVsMarketPercent": f"{(new / p['market'] - 1) * 100:.1f}", "marketIncreaseWouldBePercent": f"{top:.1f}", "incomeIfRenewed": m2(renew), "incomeIfRelet": m2(reletting), "renewalBeatsRelet": "yes" if renew > reletting else "no", "highestIncreaseThatBeatsRelet": f"{(reletting / p['months'] / p['current'] - 1) * 100:.1f}%",
                   "advice": "Below market: the increase is easy to defend." if new < p["market"] else "At or above market: expect pushback and consider a smaller rise."}, limits)
