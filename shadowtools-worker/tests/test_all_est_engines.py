"""Real-input tests for the 12 Real Estate Tools: known-answer loan and investment maths."""
from __future__ import annotations

import json

import xcat
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

_META = {m["slug"]: m for m in xkit.by_cat("est")}


def call(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, {**base_options(_META[slug]), **opts}, LIM)


def jcall(slug, files=(), **opts):
    r = call(slug, files, **opts)
    assert r.mime == "application/json"
    return json.loads(r.data)


def fails(slug, code, files=(), **opts):
    import pytest
    from app.errors import ToolError
    with pytest.raises(ToolError) as e:
        call(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)


def pmt(P, r, y):
    i = r / 1200
    n = y * 12
    return P * i / (1 - (1 + i) ** -n)


def test_yield_cap_rate():
    d = jcall("rental-yield-cap-rate-calculator")
    assert d["grossYieldPercent"] == "9.00" and d["netOperatingIncome"] == "11100.00" and d["capRatePercent"] == "5.55"
    assert jcall("rental-yield-cap-rate-calculator", buy_costs=20000.0)["netYieldPercent"] == "5.05"


def test_cash_flow():
    d = jcall("property-cash-flow-roi-calculator")
    assert d["monthlyMortgagePayment"] == "1264.14" and d["onePercentRule"] == "fails"
    noi = 2200 * 0.95 - (2200 * 0.08 + 250 + 100 + 100)
    assert abs(float(d["noiMonthly"]) - noi) < 0.01
    assert abs(float(d["dscr"]) - noi / 1264.14) < 0.01
    fails("property-cash-flow-roi-calculator", "INVALID_DOWN", down=300000.0)


def test_rent_vs_buy_zero_world():
    d = jcall("rent-vs-buy-comparison-calculator", price=120000.0, down_pct=100.0, rate=0.0, appreciation=0.0, tax_pct=0.0, maint_pct=0.0, sell_pct=0.0, rent=1000.0, rent_growth=0.0, invest_return=0.0, years=10)
    assert d["netWealthDifference"] == "120000.00" and d["breakEvenYear"] == 1 and len(d["yearlyComparison"]) == 10
    d = jcall("rent-vs-buy-comparison-calculator")
    assert len(d["yearlyComparison"]) == 10 and float(d["finalBuyerNetWealth"]) > 0


def test_refinance():
    d = jcall("mortgage-refinance-break-even-calculator")
    old, new = pmt(250000, 7, 25), pmt(250000, 5.5, 25)
    assert abs(float(d["monthlySavings"]) - (old - new)) < 0.01
    assert d["breakEvenMonths"] == int(-(-4000 // (old - new)))
    assert jcall("mortgage-refinance-break-even-calculator", new_rate=8.0)["breakEvenMonths"] == "never"


def test_extra_payment():
    d = jcall("extra-mortgage-payment-payoff-calculator", extra_monthly=0.0)
    assert d["regularPayment"] == "1199.10" and abs(float(d["totalInterestWithoutExtra"]) - 231676.38) < 1.0 and d["interestSaved"] == "0.00"
    d = jcall("extra-mortgage-payment-payoff-calculator")
    assert d["monthsWithExtra"] < 300 and float(d["interestSaved"]) > 50000
    assert jcall("extra-mortgage-payment-payoff-calculator", extra_monthly=0.0, lump=50000.0)["monthsWithExtra"] < 360


def test_affordability():
    d = jcall("home-affordability-dti-calculator")
    assert d["limitingRule"] == "front-end" and abs(float(d["totalMonthlyHousing"]) - 2100) < 0.05
    assert abs(float(d["frontEndDtiPercent"]) - 28.0) < 0.01
    fails("home-affordability-dti-calculator", "NOT_AFFORDABLE", debts=5000.0)


def test_land_price():
    d = jcall("land-floor-price-per-area-calculator")
    assert d["pricePerSquareMetre"] == "100.00" and d["pricePerSquareFoot"] == "9.29" and d["pricePerHectare"] == "1000000.00"
    d = jcall("land-floor-price-per-area-calculator", price=100000.0, area=1.0, unit="acre", want_area=2.0, want_unit="acre")
    assert d["totalCostOfWantedArea"] == "200000.00"


def test_flip():
    d = jcall("house-flip-arv-mao-calculator")
    assert d["maoByRule"] == "170000.00"
    assert abs(float(d["profitAtPlannedPrice"]) - (300000 - 160000 - 3200 - 40000 - 9000 - 24000)) < 0.01


def test_nnn():
    d = jcall("commercial-nnn-lease-escalator-calculator")
    assert d["leaseSchedule"][1]["base rent per unit"] == "20.60" and d["leaseSchedule"][0]["base rent paid"] == "200000.00"
    assert abs(float(d["totalBaseRent"]) - 200000 * sum(1.03 ** i for i in range(5))) < 0.01
    d = jcall("commercial-nnn-lease-escalator-calculator", free_months=3)
    assert d["leaseSchedule"][0]["base rent paid"] == "150000.00"


def test_prorated_rent():
    d = jcall("security-deposit-prorated-rent-calculator")
    assert d["firstMonthDays"] == 21 and d["firstMonthProratedRent"] == "1016.13" and d["lastMonthProratedRent"] == "483.87" and d["fullMonthsBetween"] == 4
    assert d["dueAtMoveIn"] == "2516.13" and jcall("security-deposit-prorated-rent-calculator", deductions=400.0)["depositRefund"] == "1100.00"
    assert jcall("security-deposit-prorated-rent-calculator", method="30")["firstMonthProratedRent"] == "1000.00"
    fails("security-deposit-prorated-rent-calculator", "INVALID_DATE", move_in="soon")
    fails("security-deposit-prorated-rent-calculator", "INVALID_DATE", move_out="2026-01-01")


def test_closing():
    d = jcall("closing-cost-transfer-tax-estimator")
    assert d["loanAmount"] == "240000.00" and d["buyerClosingCosts"] == str(f"{2400 + 1500 + 900 + 1500 + 1200:.2f}")
    assert d["sellerNetProceeds"] == f"{300000 - 15000 - 800:.2f}"


def test_room():
    d = jcall("room-square-footage-paint-flooring-estimator")
    assert d["floorAreaSqm"] == "20.00" and d["netWallAreaSqm"] == "40.20" and d["paintLitres"] == "8.04" and d["flooringBoxes"] == 10
    d = jcall("room-square-footage-paint-flooring-estimator", length=16.4042, width=13.1234, height=8.2021, unit="ft")
    assert abs(float(d["floorAreaSqm"]) - 20.0) < 0.01
    fails("room-square-footage-paint-flooring-estimator", "OPENINGS_TOO_LARGE", door_area=50.0, doors=2)


xcat.install(globals(), "est", "est", "cat_realestate", "real-estate-tools", 20, ("est_tools",), {})


# ------------------------------------------------------------------ top-up: tools 13-20
def _pmt(P, rate, years):
    r = rate / 1200
    n = round(years * 12)
    return P * r / (1 - (1 + r) ** -n) if r else P / n


def test_brrrr_cash_back_and_cash_flow():
    r = jcall("brrrr-strategy-calculator")
    pay = _pmt(165000, 7.0, 30)
    assert r["allInCost"] == "160000.00" and r["refinanceLoan"] == "165000.00" and r["cashLeftInDeal"] == "0.00" and r["cashOutBeyondInvestment"] == "5000.00" and r["cashOnCashPercent"].startswith("infinite")
    assert abs(float(r["monthlyPayment"]) - pay) < 0.01 and abs(float(r["monthlyCashFlow"]) - (1445 - pay)) < 0.02 and r["equityAfterRefinance"] == "55000.00" and r["passesSeventyPercentRule"] == "yes"
    short = jcall("brrrr-strategy-calculator", ltv=60.0)
    assert short["cashLeftInDeal"] == "28000.00" and float(short["cashOnCashPercent"]) > 0 and "28000.00 stays in the deal" in short["answer"]


def test_airbnb_income_math():
    r = jcall("airbnb-short-term-rental-calculator")
    nights = 365 / 12 * 0.65
    stays = nights / 3
    gross = nights * 70 + stays * 25
    net = gross - gross * 0.03 - stays * 20 - 700 - 120
    assert abs(float(r["grossIncomePerMonth"]) - gross) < 0.01 and abs(float(r["netIncomePerMonth"]) - net) < 0.02 and r["nightsBookedPerMonth"] == f"{nights:.1f}" and r["longTermNetPerMonth"] == "-50.00"
    assert r["shortTermBeatsLongTerm"] == "yes" and 0 < float(r["breakEvenOccupancyPercent"]) < 65
    assert jcall("airbnb-short-term-rental-calculator", occupancy=0.0)["netIncomePerMonth"] == "-820.00"


def test_property_management_fees():
    r = jcall("property-management-fee-calculator")
    assert r["rentCollectedPerYear"] == "17100.00" and r["monthlyFees"] == "1368.00" and r["leasingFees"] == "300.00" and r["renewalFees"] == "90.00" and r["repairMarkup"] == "90.00" and r["totalFeesPerYear"] == "1848.00" and r["effectivePercentOfRent"] == "10.81" and r["netRentPerMonth"] == "1196.00"
    z = jcall("property-management-fee-calculator", monthly_pct=0.0, leasing_pct=0.0, renewal=0.0, markup=0.0)
    assert z["totalFeesPerYear"] == "0.00"


def test_hoa_split_by_share_and_equal():
    r = jcall("hoa-condo-special-assessment-splitter")
    o = {x["unit"]: x for x in r["owners"]}
    assert o["Unit 101"]["total owed"] == "20000.00" and o["Penthouse"]["total owed"] == "50000.00" and o["Unit 201"]["monthly"] == "2500.00" and o["Unit 101"]["monthly"] == "1666.67" and r["totalCollected"] == "120000.00"
    e = jcall("hoa-condo-special-assessment-splitter", method="equal", months=1)
    assert {x["total owed"] for x in e["owners"]} == {"30000.00"} and e["owners"][0]["monthly"] == "30000.00"
    rs = jcall("hoa-condo-special-assessment-splitter", reserve_pct=25.0)
    assert rs["paidByOwners"] == "90000.00" and rs["paidFromReserve"] == "30000.00"
    iv = jcall("hoa-condo-special-assessment-splitter", rate=12.0)
    assert float(iv["owners"][0]["interest paid"]) > 0
    fails("hoa-condo-special-assessment-splitter", "INVALID_UNIT", units="A | 0")
    fails("hoa-condo-special-assessment-splitter", "INVALID_UNIT", units="A | x")


def test_heloc_equity_and_payments():
    r = jcall("home-equity-heloc-calculator")
    assert r["homeEquity"] == "120000.00" and r["maxBorrowable"] == "75000.00" and r["interestOnlyPaymentPerMonth"] == "283.33" and r["withinLenderLimit"] == "yes" and abs(float(r["repaymentPaymentPerMonth"]) - _pmt(40000, 8.5, 20)) < 0.01 and r["combinedLtvAfterDraw"] == "73.3"
    over = jcall("home-equity-heloc-calculator", draw=90000.0)
    assert over["withinLenderLimit"] == "no (over by 15000.00)"
    assert jcall("home-equity-heloc-calculator", balance=400000.0)["maxBorrowable"] == "0.00"


def test_earnest_money_timeline_dates():
    r = jcall("earnest-money-escrow-timeline-helper")
    d = {x["step"]: x for x in r["timeline"]}
    assert r["earnestMoney"] == "2500.00" and d["Earnest money due"]["date"] == "2027-03-04" and d["Inspection period ends"]["date"] == "2027-03-11" and d["Appraisal due"]["date"] == "2027-03-22" and d["Financing contingency ends"]["date"] == "2027-03-31" and d["Closing"]["date"] == "2027-04-15" and d["Closing"]["weekday"] == "Thursday" and r["weekendWarnings"] == 0
    w = jcall("earnest-money-escrow-timeline-helper", closing_days=47)
    assert w["weekendWarnings"] == 1 and w["timeline"][-1]["warning"]
    fails("earnest-money-escrow-timeline-helper", "INVALID_TIMELINE", financing_days=60)
    fails("earnest-money-escrow-timeline-helper", "INVALID_DATE", contract="03/01/2027")


def test_material_estimates():
    c = jcall("concrete-tile-drywall-material-estimator")
    assert c["volumeM3"] == 1.2 and c["volumeWithWasteM3"] == 1.32 and c["bags80lb"] == 78 and abs(c["volumeWithWasteYd3"] - 1.7265) < 0.002
    t = jcall("concrete-tile-drywall-material-estimator", material="tile")
    assert t["tilesWithoutWaste"] == 134 and t["tilesWithWaste"] == 147 and t["extraTiles"] == 13 and t["boxesOf10"] == 15 and t["areaM2"] == 12.0
    d = jcall("concrete-tile-drywall-material-estimator", material="drywall")
    assert d["sheets1200x2400"] == 5 and d["wallAreaM2"] == 12.0
    assert jcall("concrete-tile-drywall-material-estimator", material="drywall", coats=2)["sheets1200x2400"] == 10
    ft = jcall("concrete-tile-drywall-material-estimator", unit="ft", length=10.0, width=10.0, depth=0.5, waste=0.0)
    assert abs(ft["volumeM3"] - 1.416) < 0.001


def test_lease_renewal_economics():
    r = jcall("lease-renewal-rent-increase-calculator")
    assert r["newRent"] == "1050.00" and r["increasePerMonth"] == "50.00" and r["extraIncomeOverLease"] == "600.00" and r["costIfTenantLeaves"] == "2450.00" and r["expectedLossFromTurnover"] == "490.00" and r["expectedNetGain"] == "110.00"
    assert r["incomeIfRenewed"] == "12600.00" and r["incomeIfRelet"] == "10750.00" and r["renewalBeatsRelet"] == "yes" and r["newRentVsMarketPercent"] == "-4.5" and r["highestIncreaseThatBeatsRelet"] == "-10.4%" and r["advice"].startswith("Below market")
    hi = jcall("lease-renewal-rent-increase-calculator", increase_pct=20.0)
    assert hi["advice"].startswith("At or above market") and hi["newRent"] == "1200.00"
