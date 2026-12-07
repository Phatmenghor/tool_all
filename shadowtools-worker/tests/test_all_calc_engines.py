"""Real-input tests for the 28 Calculator Tools: known maths / finance / health / date answers, amortization schedules, safe-evaluator injection attempts,
exponent bombs, division by zero, NaN / Infinity, size caps and catalog parity."""
from __future__ import annotations

import datetime as dt
import json
import re
import time
from pathlib import Path

import pytest

from app.errors import ToolError
from app.tools import NO_FILE_TOOLS, REGISTRY
from app.validation import Limits

LIM = Limits(max_file_bytes=10 * 1024 * 1024, max_pages=100, max_output_bytes=50 * 1024 * 1024)

CALC_SLUGS = ["scientific-calculator", "percentage-calculator", "fraction-ratio-calculator", "average-statistics-calculator", "prime-gcd-lcm-calculator", "quadratic-equation-solver",
              "loan-emi-calculator", "mortgage-calculator", "compound-interest-calculator", "simple-interest-calculator", "roi-investment-calculator", "profit-margin-markup-calculator",
              "discount-calculator", "sales-tax-vat-calculator", "tip-bill-split-calculator", "salary-hourly-converter",
              "age-calculator", "date-difference-calculator", "time-duration-calculator", "gpa-grade-calculator",
              "bmi-calculator", "bmr-calorie-calculator", "body-fat-calculator", "unit-converter", "fuel-trip-cost-calculator", "electricity-cost-calculator",
              "geometry-area-volume-calculator", "random-number-generator"]


def run(slug, **opts) -> dict:
    res = REGISTRY[slug].fn([], None, opts, LIM)
    assert res.mime == "application/json" and res.filename == f"{slug}.json"
    return json.loads(res.data)


def fails(slug, code, **opts) -> ToolError:
    with pytest.raises(ToolError) as e:
        run(slug, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)
    assert e.value.status == 422
    return e.value


def calc(expr, **kw) -> str:
    return run("scientific-calculator", expression=expr, **kw)["answer"]


# ------------------------------------------------------------------------------------------------------------------ registry
def test_all_28_registered_and_take_no_files():
    assert len(CALC_SLUGS) == 28 == len(set(CALC_SLUGS))
    for s in CALC_SLUGS:
        assert s in REGISTRY and s in NO_FILE_TOOLS
    assert len(REGISTRY) == 956


def test_files_are_refused():
    for s in CALC_SLUGS:
        with pytest.raises(ToolError) as e:
            REGISTRY[s].fn([("a.txt", b"x")], None, {}, LIM)
        assert e.value.code == "WRONG_FILE_COUNT"


# ------------------------------------------------------------------------------------------------------------------ scientific
def test_scientific_known_answers():
    assert calc("(12 + 8) * 3 / 4") == "15"
    assert calc("2^10") == "1024" and calc("2**10") == "1024"
    assert calc("0.1 + 0.2") == "0.3"
    assert calc("sqrt(144) + 3!".replace("!", "")) == "15"
    assert calc("sin(30)") == "0.5" and calc("cos(60)") == "0.5" and calc("sin(pi/2)", angle="rad") == "1"
    assert calc("asin(1)") == "90" and calc("atan(1)") == "45"
    assert calc("log10(1000)") == "3" and calc("log(8, 2)") == "3" and calc("ln(e)") == "1"
    assert calc("fact(10)") == "3628800" and calc("comb(5, 2)") == "10" and calc("perm(5, 2)") == "20"
    assert calc("gcd(12, 18)") == "6" and calc("lcm(4, 6)") == "12"
    assert calc("17 % 5") == "2" and calc("17 // 5") == "3" and calc("-2 ** 2") == "-4"
    assert calc("round(3.14159, 2)") == "3.14" and calc("abs(-7.5)") == "7.5" and calc("max(3, 9, 4)") == "9"
    assert calc("2 × 3 ÷ 4") == "1.5"
    fails("scientific-calculator", "INVALID_EXPRESSION", expression="1,000 + 1")        # a comma separates function arguments, so no thousands separators
    assert run("scientific-calculator", expression="2+2")["angleUnit"] == "degrees"


@pytest.mark.parametrize("expr", ["__import__('os').system('id')", "().__class__.__bases__", "open('/etc/passwd')", "[1,2][0]", "{1:2}", "lambda: 1", "x", "abs.__call__(1)",
                                  "sqrt.__globals__", "(1).real", "'a' * 5", "\"a\"", "exec('1')", "eval('1')", "1 if 1 else 2", "[i for i in range(3)]", "sin(x=1)", "print(1)",
                                  "True", "1 < 2", "not 1", "a.b", "1; 2", "import os", "__builtins__", "sin", "pi()", "sqrt(1, 2)", "sqrt()", "1 +", "(1", "", "   "])
def test_scientific_rejects_injection_and_junk(expr):
    with pytest.raises(ToolError) as e:
        run("scientific-calculator", expression=expr)
    assert e.value.code in ("INVALID_EXPRESSION", "MISSING_OPTION"), (expr, e.value.code)


def test_scientific_exponent_bombs_and_size_caps():
    for expr in ["9**9**9", "9^9^9", "2**1000000", "10**100000", "9**(9**9)", "fact(100000)", "comb(100000, 50000)", "pow(9, 99999)", "exp(1000)", "10.0**400", "1e308*10", "(1e200)**2"]:
        t = time.time()
        err = fails("scientific-calculator", "NUMBER_TOO_LARGE", expression=expr)
        assert time.time() - t < 1.0 and err.status == 422
    fails("scientific-calculator", "INVALID_EXPRESSION", expression="1+" * 300 + "1")                  # longer than 500 characters
    fails("scientific-calculator", "INVALID_EXPRESSION", expression="-" * 60 + "1")                      # nested too deeply (60 unary signs)
    fails("scientific-calculator", "INVALID_EXPRESSION", expression="+".join(["1"] * 200))            # too many parts
    fails("scientific-calculator", "INVALID_EXPRESSION", expression="9" * 600)
    assert calc("2**4000").endswith("e+1204") and len(calc("2**4000")) <= 60                                                                    # big but allowed, shown in scientific form


def test_scientific_division_and_domain_errors():
    fails("scientific-calculator", "DIVISION_BY_ZERO", expression="1/0")
    fails("scientific-calculator", "DIVISION_BY_ZERO", expression="5 % 0")
    fails("scientific-calculator", "DIVISION_BY_ZERO", expression="5 // 0")
    fails("scientific-calculator", "DIVISION_BY_ZERO", expression="0 ** -1")
    fails("scientific-calculator", "INVALID_EXPRESSION", expression="sqrt(-1)")
    fails("scientific-calculator", "INVALID_EXPRESSION", expression="ln(0)")
    fails("scientific-calculator", "INVALID_EXPRESSION", expression="asin(2)")
    fails("scientific-calculator", "INVALID_EXPRESSION", expression="(-8) ** 0.5")
    fails("scientific-calculator", "INVALID_EXPRESSION", expression="nan")
    fails("scientific-calculator", "INVALID_EXPRESSION", expression="inf")
    fails("scientific-calculator", "NUMBER_TOO_LARGE", expression="1e999")
    fails("scientific-calculator", "INVALID_OPTION", expression="1", angle="grad")


def test_scientific_never_uses_eval_or_exec():
    src = (Path(__file__).resolve().parents[1] / "app" / "tools" / "calc_math.py").read_text(encoding="utf-8")
    code = "\n".join(ln for ln in src.splitlines() if not ln.lstrip().startswith(("#", '"""')) and "NEVER" not in ln)
    assert not re.search(r"(?<![\w.])(eval|exec|compile)\s*\(", code.replace("ast.parse", "")), "eval/exec/compile must not appear in calc_math.py"
    for mod in ("calc_common", "calc_finance", "calc_date_edu", "calc_health_everyday"):
        text = (Path(__file__).resolve().parents[1] / "app" / "tools" / f"{mod}.py").read_text(encoding="utf-8")
        assert not re.search(r"(?<![\w.])(eval|exec)\s*\(", text)


# ------------------------------------------------------------------------------------------------------------------ math tools
def test_percentage_modes():
    assert run("percentage-calculator", mode="percentOf", valueA=15, valueB=200)["answer"] == "30"
    assert run("percentage-calculator", mode="whatPercent", valueA=50, valueB=200)["answer"] == "25%"
    r = run("percentage-calculator", mode="change", valueA=50, valueB=75)
    assert r["answer"] == "50%" and r["direction"] == "increase"
    assert run("percentage-calculator", mode="change", valueA=80, valueB=60)["answer"] == "-25%"
    assert run("percentage-calculator", mode="increase", valueA=10, valueB=250)["answer"] == "275"
    assert run("percentage-calculator", mode="decrease", valueA=20, valueB=80)["answer"] == "64"
    assert run("percentage-calculator", mode="reverse", valueA=30, valueB=15)["answer"] == "200"
    fails("percentage-calculator", "DIVISION_BY_ZERO", mode="whatPercent", valueA=5, valueB=0)
    fails("percentage-calculator", "DIVISION_BY_ZERO", mode="change", valueA=0, valueB=5)
    fails("percentage-calculator", "MISSING_OPTION", mode="percentOf", valueA=5)


def test_fractions_and_ratios():
    r = run("fraction-ratio-calculator", mode="add", fractionA="1 1/2", fractionB="3/4")
    assert r["result"] == "9/4" and r["asMixedNumber"] == "2 1/4" and r["asDecimal"] == "2.25"
    assert run("fraction-ratio-calculator", mode="subtract", fractionA="1/2", fractionB="3/4")["result"] == "-1/4"
    assert run("fraction-ratio-calculator", mode="multiply", fractionA="2/3", fractionB="3/4")["result"] == "1/2"
    assert run("fraction-ratio-calculator", mode="divide", fractionA="1/2", fractionB="1/4")["result"] == "2"
    assert run("fraction-ratio-calculator", mode="simplify", fractionA="18/24")["result"] == "3/4"
    assert run("fraction-ratio-calculator", mode="toDecimal", fractionA="1/3")["decimalPattern"] == "0.(3)"
    assert run("fraction-ratio-calculator", mode="toDecimal", fractionA="1/7")["decimalPattern"] == "0.(142857)"
    assert run("fraction-ratio-calculator", mode="fromDecimal", decimal="0.125")["result"] == "1/8"
    assert run("fraction-ratio-calculator", mode="ratioSimplify", ratio="12:18:30")["ratio"] == "2:3:5"
    r = run("fraction-ratio-calculator", mode="ratioSplit", ratio="2:3", total="100")
    assert [s["share"] for s in r["shares"]] == ["40.00", "60.00"]
    fails("fraction-ratio-calculator", "DIVISION_BY_ZERO", mode="divide", fractionA="1/2", fractionB="0")
    fails("fraction-ratio-calculator", "DIVISION_BY_ZERO", mode="simplify", fractionA="1/0")
    fails("fraction-ratio-calculator", "INVALID_OPTION", mode="simplify", fractionA="one half")
    fails("fraction-ratio-calculator", "INVALID_OPTION", mode="ratioSimplify", ratio="5")


def test_statistics():
    r = run("average-statistics-calculator", numbers="2, 4, 4, 4, 5, 5, 7, 9")
    assert r["count"] == 8 and r["mean"] == 5 and r["median"] == 4.5 and r["mode"] == "4" and r["range"] == 7
    assert r["populationStdDev"] == 2 and abs(r["sampleStdDev"] - 2.13808994) < 1e-6
    assert r["q1"] == 4 and r["q3"] == 5.5
    assert run("average-statistics-calculator", numbers="1 2 3")["mode"].startswith("none")
    assert "sampleVariance" not in run("average-statistics-calculator", numbers="5")
    assert "geometricMean" not in run("average-statistics-calculator", numbers="-1 2 3")
    big = run("average-statistics-calculator", numbers=" ".join(str(i) for i in range(10000)))
    assert big["count"] == 10000 and big["mean"] == 4999.5
    fails("average-statistics-calculator", "INVALID_RANGE", numbers=" ".join(["1"] * 10001))
    fails("average-statistics-calculator", "INVALID_OPTION", numbers="1, two, 3")
    fails("average-statistics-calculator", "INVALID_OPTION", numbers="1 NaN 3")
    fails("average-statistics-calculator", "INVALID_OPTION", numbers="Infinity")
    fails("average-statistics-calculator", "MISSING_OPTION", numbers="")


def test_primes_gcd_lcm():
    assert run("prime-gcd-lcm-calculator", mode="primeCheck", number=97)["isPrime"] is True
    r = run("prime-gcd-lcm-calculator", mode="primeCheck", number=100)
    assert r["isPrime"] is False and r["nextPrime"] == 101 and r["previousPrime"] == 97 and r["smallestFactor"] == 2
    assert run("prime-gcd-lcm-calculator", mode="factorize", number=360)["primeFactors"] == "2^3 × 3^2 × 5"
    assert run("prime-gcd-lcm-calculator", mode="factorize", number="999999999999999989")["isPrime"] is True
    t = time.time()
    r = run("prime-gcd-lcm-calculator", mode="factorize", number=999999937 * 999999929)         # two ~1e9 primes (a semiprime near 1e18)
    assert r["primeFactors"] == "999999929 × 999999937" and time.time() - t < 10
    r = run("prime-gcd-lcm-calculator", mode="gcdLcm", numbers="12 18 30")
    assert r["gcd"] == 6 and r["lcm"] == "180"
    assert run("prime-gcd-lcm-calculator", mode="gcdLcm", numbers="7, 13")["coprime"] is True
    r = run("prime-gcd-lcm-calculator", mode="primesUpTo", number=100)
    assert r["primeCount"] == 25 and r["largestPrime"] == 97
    assert run("prime-gcd-lcm-calculator", mode="primesUpTo", number=1_000_000)["primeCount"] == 78498
    r = run("prime-gcd-lcm-calculator", mode="divisors", number=28)
    assert r["divisorCount"] == 6 and r["sumOfDivisors"] == 56 and r["divisors"] == "1, 2, 4, 7, 14, 28"
    fails("prime-gcd-lcm-calculator", "NUMBER_TOO_LARGE", mode="factorize", number="1000000000000000001")
    fails("prime-gcd-lcm-calculator", "NUMBER_TOO_LARGE", mode="primesUpTo", number=1_000_001)
    fails("prime-gcd-lcm-calculator", "NUMBER_TOO_LARGE", mode="divisors", number=10 ** 13)
    fails("prime-gcd-lcm-calculator", "INVALID_RANGE", mode="factorize", number=0)
    fails("prime-gcd-lcm-calculator", "INVALID_RANGE", mode="gcdLcm", numbers="0 5")
    fails("prime-gcd-lcm-calculator", "INVALID_RANGE", mode="gcdLcm", numbers="4.5 6")
    fails("prime-gcd-lcm-calculator", "INVALID_RANGE", mode="factorize", number=-5)


def test_quadratic():
    r = run("quadratic-equation-solver", a=1, b=-3, c=2)
    assert (r["x1"], r["x2"]) == ("1", "2") and r["discriminant"] == 1 and r["vertexX"] == 1.5 and r["vertexY"] == -0.25
    r = run("quadratic-equation-solver", a=1, b=2, c=1)
    assert r["rootType"] == "one repeated real root" and r["x1"] == "-1"
    r = run("quadratic-equation-solver", a=1, b=2, c=5)
    assert r["x1"] == "-1 + 2i" and r["x2"] == "-1 - 2i"
    r = run("quadratic-equation-solver", a=2, b=0, c=-8)
    assert (r["x1"], r["x2"]) == ("-2", "2")
    assert run("quadratic-equation-solver", a=-1, b=0, c=4)["opens"].startswith("downwards")
    fails("quadratic-equation-solver", "INVALID_RANGE", a=0, b=2, c=1)
    fails("quadratic-equation-solver", "MISSING_OPTION")
    fails("quadratic-equation-solver", "NUMBER_TOO_LARGE", a=1, b="1e20", c=1)
    r = run("quadratic-equation-solver", a=1, b="100000000", c=1)                                  # no cancellation error
    assert abs(float(r["x2"]) + 1e-8) < 1e-12


# ------------------------------------------------------------------------------------------------------------------ finance
def test_loan_emi_known_values_and_schedule():
    r = run("loan-emi-calculator", principal=100000, annualRate=12, term=1)
    assert r["monthlyPayment"] == "8884.88" and r["totalInterest"] == "6618.53" and r["totalPayment"] == "106618.53"
    r = run("loan-emi-calculator", principal=100000, annualRate=6, term=30, scheduleView="monthly")
    assert r["monthlyPayment"] == "599.55" and len(r["schedule"]) == 360
    last = r["schedule"][-1]
    assert last["balance"] == "0.00" and last["month"] == 360
    paid = sum(float(x["principal"]) for x in r["schedule"])
    assert abs(paid - 100000) < 0.005
    assert all(float(a["balance"]) >= float(b["balance"]) for a, b in zip(r["schedule"], r["schedule"][1:]))
    y = run("loan-emi-calculator", principal=100000, annualRate=6, term=30)["schedule"]
    assert len(y) == 30 and y[0]["year"] == 1 and y[-1]["balance"] == "0.00"
    zero = run("loan-emi-calculator", principal=1200, annualRate=0, term=12, termUnit="months")
    assert zero["monthlyPayment"] == "100.00" and zero["totalInterest"] == "0.00"
    r = run("loan-emi-calculator", principal=100000, annualRate=6, term=30, extraPayment=200)
    assert r["monthsSaved"] > 100 and float(r["interestSaved"]) > 30000
    r = run("loan-emi-calculator", principal=5000, annualRate=8, term=18, termUnit="months")
    assert r["monthsToPay"] == 18


def test_loan_limits_100_years_and_invalid_input():
    r = run("loan-emi-calculator", principal=100000, annualRate=5, term=100, scheduleView="monthly")
    assert len(r["schedule"]) == 1200
    fails("loan-emi-calculator", "INVALID_RANGE", principal=1000, annualRate=5, term=101)
    fails("loan-emi-calculator", "INVALID_RANGE", principal=1000, annualRate=5, term=1201, termUnit="months")
    fails("loan-emi-calculator", "INVALID_RANGE", principal=-1000, annualRate=5, term=5)
    fails("loan-emi-calculator", "INVALID_RANGE", principal=0, annualRate=5, term=5)
    fails("loan-emi-calculator", "INVALID_RANGE", principal=1000, annualRate=-1, term=5)
    fails("loan-emi-calculator", "INVALID_RANGE", principal=1000, annualRate=5, term=0)
    fails("loan-emi-calculator", "INVALID_RANGE", principal=1000, annualRate=500, term=5)
    fails("loan-emi-calculator", "INVALID_OPTION", principal="NaN", annualRate=5, term=5)
    fails("loan-emi-calculator", "INVALID_OPTION", principal=1000, annualRate="Infinity", term=5)
    fails("loan-emi-calculator", "INVALID_OPTION", principal=1000, annualRate="-inf", term=5)
    fails("loan-emi-calculator", "INVALID_OPTION", principal="abc", annualRate=5, term=5)
    fails("loan-emi-calculator", "NUMBER_TOO_LARGE", principal="1e30", annualRate=5, term=5)
    fails("loan-emi-calculator", "MISSING_OPTION", annualRate=5, term=5)


def test_mortgage():
    r = run("mortgage-calculator", homePrice=400000, downPayment=20, annualRate=6.5, term=30, propertyTaxYearly=4800, insuranceYearly=1200)
    assert r["loanAmount"] == "320000.00" and r["principalAndInterest"] == "2022.62" and r["totalMonthlyPayment"] == "2522.62" and r["pmiMonthly"] == "0.00"
    r = run("mortgage-calculator", homePrice=400000, downPayment=40000, downPaymentType="amount", annualRate=6, term=30, pmiRate=0.5)
    assert r["downPaymentPercent"] == 10 and float(r["pmiMonthly"]) == 150.0
    assert len(r["schedule"]) == 30
    fails("mortgage-calculator", "INVALID_RANGE", homePrice=100000, downPayment=100, annualRate=5, term=30)
    fails("mortgage-calculator", "INVALID_RANGE", homePrice=100000, downPayment=150000, downPaymentType="amount", annualRate=5, term=30)
    fails("mortgage-calculator", "INVALID_RANGE", homePrice=100000, downPayment=10, annualRate=5, term=-3)


def test_compound_interest():
    r = run("compound-interest-calculator", principal=1000, annualRate=5, years=10, compounding="annually")
    assert r["futureValue"] == "1628.89" and r["totalInterest"] == "628.89" and len(r["yearByYear"]) == 10
    r = run("compound-interest-calculator", principal=1000, annualRate=12, years=1, compounding="monthly")
    assert r["futureValue"] == "1126.83" and r["effectiveAnnualRatePercent"] == 12.6825
    r = run("compound-interest-calculator", principal=0, monthlyContribution=100, annualRate=6, years=1, compounding="monthly")
    assert r["futureValue"] == "1233.56" and r["totalContributions"] == "1200.00"
    s = run("compound-interest-calculator", principal=0, monthlyContribution=100, annualRate=6, years=1, compounding="monthly", contributionTiming="start")
    assert float(s["futureValue"]) > float(r["futureValue"])
    zero = run("compound-interest-calculator", principal=500, annualRate=0, years=3)
    assert zero["futureValue"] == "500.00"
    fails("compound-interest-calculator", "INVALID_RANGE", principal=1000, annualRate=5, years=101)
    fails("compound-interest-calculator", "INVALID_RANGE", principal=1000, annualRate=5, years=0)
    fails("compound-interest-calculator", "INVALID_RANGE", principal=-5, annualRate=5, years=5)
    fails("compound-interest-calculator", "MISSING_OPTION", principal=0, annualRate=5, years=5)


def test_simple_interest_roi_margin_discount_tax_tip_salary():
    r = run("simple-interest-calculator", principal=1000, annualRate=5, time=3)
    assert r["interest"] == "150.00" and r["totalAmount"] == "1150.00" and len(r["yearByYear"]) == 3
    assert run("simple-interest-calculator", principal=1000, annualRate=12, time=6, timeUnit="months")["interest"] == "60.00"
    r = run("roi-investment-calculator", initialInvestment=1000, finalValue=1500, years=2)
    assert r["roiPercent"] == 50 and r["netProfit"] == "500.00" and r["annualisedReturnPercent"] == 22.4745
    assert run("roi-investment-calculator", initialInvestment=1000, finalValue=800)["result"] == "loss"
    fails("roi-investment-calculator", "INVALID_RANGE", initialInvestment=0, finalValue=10)
    r = run("profit-margin-markup-calculator", mode="fromCostPrice", cost=60, sellingPrice=100)
    assert r["profit"] == "40.00" and r["marginPercent"] == 40 and abs(r["markupPercent"] - 66.6667) < 1e-4
    assert run("profit-margin-markup-calculator", mode="fromCostMargin", cost=60, marginPercent=40)["sellingPrice"] == "100.00"
    assert run("profit-margin-markup-calculator", mode="fromCostMarkup", cost=60, markupPercent=50)["sellingPrice"] == "90.00"
    assert run("profit-margin-markup-calculator", mode="fromPriceMargin", sellingPrice=100, marginPercent=25)["cost"] == "75.00"
    fails("profit-margin-markup-calculator", "INVALID_RANGE", mode="fromCostMargin", cost=60, marginPercent=100)
    r = run("discount-calculator", originalPrice=200, discountPercent=25, extraDiscountPercent=10, taxPercent=10)
    assert r["priceAfterDiscount"] == "135.00" and r["youSave"] == "65.00" and r["finalPriceWithTax"] == "148.50" and r["totalDiscountPercent"] == 32.5
    fails("discount-calculator", "INVALID_RANGE", originalPrice=200, discountPercent=101)
    r = run("sales-tax-vat-calculator", amount=100, ratePercent=10)
    assert r["priceWithTax"] == "110.00" and r["taxAmount"] == "10.00"
    r = run("sales-tax-vat-calculator", amount=110, ratePercent=10, mode="remove")
    assert r["priceBeforeTax"] == "100.00" and r["taxAmount"] == "10.00"
    assert run("sales-tax-vat-calculator", amount=0.5, ratePercent=5)["priceWithTax"] == "0.53"          # half-up rounding
    r = run("tip-bill-split-calculator", bill=120, tipPercent=18, people=4)
    assert r["tipAmount"] == "21.60" and r["totalWithTip"] == "141.60" and r["eachPersonPays"] == "35.40"
    r = run("tip-bill-split-calculator", bill=120, tipPercent=18, people=4, roundPerPerson="up")
    assert r["eachPersonPays"] == "36.00" and r["extraTipFromRounding"] == "2.40"
    fails("tip-bill-split-calculator", "INVALID_RANGE", bill=50, people=0)
    fails("tip-bill-split-calculator", "INVALID_RANGE", bill=-50, people=2)
    r = run("salary-hourly-converter", amount=25, **{"from": "hourly"})
    assert (r["weekly"], r["monthly"], r["yearly"]) == ("1000.00", "4333.33", "52000.00")
    r = run("salary-hourly-converter", amount=60000, **{"from": "yearly"})
    assert r["hourly"] == "28.85" and r["monthly"] == "5000.00"
    fails("salary-hourly-converter", "INVALID_RANGE", amount=10, hoursPerWeek=100, daysPerWeek=2)


# ------------------------------------------------------------------------------------------------------------------ dates and school
def test_age_calculator():
    r = run("age-calculator", birthDate="1990-05-15", onDate="2026-12-04")
    assert r["age"] == "36 years, 6 months, 19 days" and r["years"] == 36 and r["days"] == 13352 and r["bornOnA"] == "Tuesday"
    assert r["nextBirthday"] == "2027-05-15" and r["daysUntilNextBirthday"] == 162
    r = run("age-calculator", birthDate="2000-02-29", onDate="2026-02-28")
    assert r["years"] == 25 and r["nextBirthday"] == "2026-03-01"
    assert run("age-calculator", birthDate="2024-06-01", onDate="2024-06-01")["days"] == 0
    assert run("age-calculator", birthDate="2000-01-01")["years"] >= 25                                   # defaults to today
    fails("age-calculator", "INVALID_DATE", birthDate="2000-02-30")
    fails("age-calculator", "INVALID_DATE", birthDate="31/12/2000")
    fails("age-calculator", "INVALID_DATE", birthDate="2000-13-01")
    fails("age-calculator", "INVALID_RANGE", birthDate="2030-01-01", onDate="2026-01-01")
    fails("age-calculator", "MISSING_OPTION")


def test_date_difference_and_add():
    r = run("date-difference-calculator", startDate="2026-01-01", endDate="2026-12-31")
    assert r["totalDays"] == 364 and r["difference"] == "0 years, 11 months, 30 days" and r["businessDays"] == 260
    r = run("date-difference-calculator", startDate="2026-03-02", endDate="2026-03-09")           # Monday to Monday
    assert r["businessDays"] == 5 and r["weekendDays"] == 2
    r = run("date-difference-calculator", startDate="2026-12-31", endDate="2026-01-01")
    assert r["totalDays"] == 364 and "before" in r["direction"]
    assert run("date-difference-calculator", startDate="2024-02-28", endDate="2024-03-01")["totalDays"] == 2   # leap year
    r = run("date-difference-calculator", mode="add", startDate="2026-01-31", months=1, days=10)
    assert r["resultDate"] == "2026-03-10"
    r = run("date-difference-calculator", mode="subtract", startDate="2026-03-31", months=1)
    assert r["resultDate"] == "2026-02-28" and r["weekday"] == "Saturday"
    assert run("date-difference-calculator", mode="add", startDate="2026-01-01", weeks=2)["resultDate"] == "2026-01-15"
    fails("date-difference-calculator", "INVALID_DATE", startDate="2026-02-30", endDate="2026-03-01")
    fails("date-difference-calculator", "INVALID_DATE", mode="add", startDate="9999-12-31", years=1)
    fails("date-difference-calculator", "INVALID_DATE", mode="subtract", startDate="0001-01-01", days=5)
    fails("date-difference-calculator", "MISSING_OPTION", mode="add", startDate="2026-01-01")
    fails("date-difference-calculator", "MISSING_OPTION", startDate="2026-01-01")


def test_time_duration():
    r = run("time-duration-calculator", startTime="09:00", endTime="17:30", breakMinutes=30)
    assert r["duration"] == "8:00:00" and r["hours"] == 8 and r["crossesMidnight"] is False
    r = run("time-duration-calculator", startTime="22:00", endTime="06:30")
    assert r["duration"] == "8:30:00" and r["crossesMidnight"] is True
    assert run("time-duration-calculator", startTime="9:15 AM", endTime="5:45 PM")["duration"] == "8:30:00"
    r = run("time-duration-calculator", mode="sum", durations="1:30\n2h 15m\n45m\n30s")
    assert r["total"] == "4:30:30" and r["entries"] == 4 and r["average"] == "1:07:37"
    assert run("time-duration-calculator", mode="sum", durations="1.5h")["totalMinutes"] == 90
    fails("time-duration-calculator", "INVALID_DATE", startTime="25:00", endTime="10:00")
    fails("time-duration-calculator", "INVALID_DATE", startTime="09:61", endTime="10:00")
    fails("time-duration-calculator", "INVALID_RANGE", startTime="09:00", endTime="09:30", breakMinutes=60)
    fails("time-duration-calculator", "INVALID_OPTION", mode="sum", durations="soon")
    fails("time-duration-calculator", "INVALID_RANGE", mode="sum", durations="1:75")


def test_gpa():
    r = run("gpa-grade-calculator", courses="Math, A, 3\nEnglish, B+, 4\nArt, C, 2")
    assert r["semesterGpa"] == 3.244 and r["totalCredits"] == 9 and len(r["courses"]) == 3
    r = run("gpa-grade-calculator", courses="Math, A, 3\nEnglish, B, 3", previousGpa=3.2, previousCredits=30)
    assert r["semesterGpa"] == 3.5 and abs(r["cumulativeGpa"] - 3.25) < 1e-3 and r["cumulativeCredits"] == 36
    assert run("gpa-grade-calculator", courses="Math, A-, 3", scale="4.0plain")["semesterGpa"] == 4
    assert run("gpa-grade-calculator", courses="Math, 91, 3", scale="percent")["semesterGpa"] == 3.7
    assert run("gpa-grade-calculator", courses="Math, B, 3", scale="5.0")["semesterGpa"] == 4
    fails("gpa-grade-calculator", "INVALID_OPTION", courses="Math, Z, 3")
    fails("gpa-grade-calculator", "INVALID_OPTION", courses="Math, A")
    fails("gpa-grade-calculator", "DIVISION_BY_ZERO", courses="Math, A, 0")
    fails("gpa-grade-calculator", "INVALID_RANGE", courses="Math, A, -3")
    fails("gpa-grade-calculator", "INVALID_RANGE", courses="Math, 120, 3", scale="percent")
    fails("gpa-grade-calculator", "MISSING_OPTION", courses="")


# ------------------------------------------------------------------------------------------------------------------ health and everyday
def test_bmi():
    r = run("bmi-calculator", weight=70, height=175)
    assert r["bmi"] == 22.9 and r["category"] == "Healthy weight" and r["healthyWeightRange"] == "56.7 kg to 76.5 kg"
    assert run("bmi-calculator", units="imperial", weight=154, heightFeet=5, heightInches=9)["bmi"] == 22.7
    assert run("bmi-calculator", weight=50, height=175)["category"] == "Underweight"
    r = run("bmi-calculator", weight=95, height=175)
    assert r["category"] == "Obese class I" and r["toReachHealthy"].startswith("lose")
    assert run("bmi-calculator", weight=75, height=175, standard="asian")["category"] == "Overweight"
    assert len(r["ranges"]) == 6
    fails("bmi-calculator", "INVALID_RANGE", weight=-70, height=175)
    fails("bmi-calculator", "INVALID_RANGE", weight=70, height=0)
    fails("bmi-calculator", "INVALID_RANGE", weight=70, height=-175)
    fails("bmi-calculator", "INVALID_RANGE", weight=70, height=20)
    fails("bmi-calculator", "INVALID_RANGE", weight=1, height=175)
    fails("bmi-calculator", "INVALID_RANGE", weight=900, height=175)
    fails("bmi-calculator", "INVALID_OPTION", weight="NaN", height=175)
    fails("bmi-calculator", "MISSING_OPTION", weight=70)
    fails("bmi-calculator", "MISSING_OPTION", units="imperial", weight=150)


def test_bmr_and_body_fat():
    r = run("bmr-calorie-calculator", sex="male", age=30, weight=80, height=180, activity="moderate")
    assert r["bmrCaloriesPerDay"] == 1780 and r["maintenanceCaloriesPerDay"] == 2759
    assert [g["caloriesPerDay"] for g in r["goals"]] == [2259, 2759, 3259]
    assert run("bmr-calorie-calculator", sex="female", age=30, weight=60, height=165)["bmrCaloriesPerDay"] == 1320
    assert run("bmr-calorie-calculator", sex="male", age=30, weight=80, height=180, formula="harris")["bmrCaloriesPerDay"] == 1854
    fails("bmr-calorie-calculator", "INVALID_RANGE", sex="male", age=5, weight=80, height=180)
    fails("bmr-calorie-calculator", "INVALID_RANGE", sex="male", age=30, weight=-80, height=180)
    r = run("body-fat-calculator", sex="male", height=180, neck=38, waist=85, weight=80)
    assert r["bodyFatPercent"] == 16.1 and r["category"] == "Fitness" and r["fatMass"] == "12.9 kg"
    r = run("body-fat-calculator", sex="female", height=165, neck=32, waist=72, hip=96)
    assert 15 < r["bodyFatPercent"] < 40
    r = run("body-fat-calculator", method="bmi", sex="male", age=30, weight=80, height=180)
    assert abs(r["bodyFatPercent"] - 20.3) < 0.15
    fails("body-fat-calculator", "INVALID_RANGE", sex="male", height=180, neck=40, waist=38)
    fails("body-fat-calculator", "MISSING_OPTION", sex="female", height=165, neck=32, waist=72)
    fails("body-fat-calculator", "INVALID_RANGE", sex="male", height=180, neck=-3, waist=80)


def test_unit_converter():
    r = run("unit-converter", category="length", value=5, fromUnit="km", toUnit="miles")
    assert r["converted"] == "3.1068559612" and len(r["allUnits"]) == 10
    assert run("unit-converter", category="length", value=1, fromUnit="inch", toUnit="cm")["converted"] == "2.54"
    assert run("unit-converter", category="mass", value=1, fromUnit="kg", toUnit="lb")["converted"] == "2.2046226218"
    assert run("unit-converter", category="temperature", value=100, fromUnit="C", toUnit="F")["converted"] == "212"
    assert run("unit-converter", category="temperature", value=0, fromUnit="K", toUnit="C")["converted"] == "-273.15"
    assert run("unit-converter", category="temperature", value=-40, fromUnit="F", toUnit="C")["converted"] == "-40"
    assert run("unit-converter", category="data", value=1, fromUnit="GiB", toUnit="MB")["converted"] == "1073.741824"
    assert run("unit-converter", category="speed", value=36, fromUnit="km/h", toUnit="m/s")["converted"] == "10"
    assert run("unit-converter", category="volume", value=1, fromUnit="gallon", toUnit="liters")["converted"] == "3.785411784"
    assert run("unit-converter", category="time", value=2, fromUnit="hours", toUnit="min")["converted"] == "120"
    assert run("unit-converter", category="area", value=1, fromUnit="acre", toUnit="m2")["converted"] == "4046.8564224"
    assert run("unit-converter", category="energy", value=1, fromUnit="kWh", toUnit="kJ")["converted"] == "3600"
    assert run("unit-converter", category="pressure", value=1, fromUnit="atm", toUnit="Pa")["converted"] == "101325"
    assert run("unit-converter", category="length", value=0, fromUnit="m", toUnit="ft")["converted"] == "0"
    assert run("unit-converter", category="length", value=1, fromUnit="m", toUnit="m")["converted"] == "1"
    fails("unit-converter", "INVALID_OPTION", category="mass", value=1, fromUnit="furlong", toUnit="kg")
    fails("unit-converter", "INVALID_OPTION", category="length", value="abc", fromUnit="m", toUnit="ft")
    fails("unit-converter", "INVALID_RANGE", category="temperature", value=-300, fromUnit="C", toUnit="F")
    fails("unit-converter", "INVALID_RANGE", category="temperature", value=-1, fromUnit="K", toUnit="C")
    fails("unit-converter", "NUMBER_TOO_LARGE", category="length", value="1e40", fromUnit="m", toUnit="ft")
    fails("unit-converter", "MISSING_OPTION", category="length", fromUnit="m", toUnit="ft")


def test_fuel_electricity_geometry():
    r = run("fuel-trip-cost-calculator", distance=300, efficiency=8, fuelPrice=1.5)
    assert r["fuelNeededLiters"] == 24 and r["totalFuelCost"] == "36.00" and r["costPerKm"] == "0.12"
    r = run("fuel-trip-cost-calculator", distance=100, distanceUnit="mi", efficiency=25, efficiencyUnit="mpg", fuelPrice=4, priceUnit="gallon", roundTrip=True, passengers=2)
    assert r["totalFuelCost"] == "32.00" and r["eachPersonPays"] == "16.00"
    fails("fuel-trip-cost-calculator", "INVALID_RANGE", distance=0, efficiency=8, fuelPrice=1.5)
    fails("fuel-trip-cost-calculator", "INVALID_RANGE", distance=100, efficiency=0, fuelPrice=1.5)
    fails("fuel-trip-cost-calculator", "INVALID_RANGE", distance=100, efficiency=8, fuelPrice=-1)
    r = run("electricity-cost-calculator", power=1500, hoursPerDay=2, pricePerKwh=0.2)
    assert r["kwhPerDay"] == 3 and r["costPerMonth"] == "18.00" and r["costPerYear"] == "216.00"
    assert run("electricity-cost-calculator", power=2, powerUnit="kW", hoursPerDay=1, pricePerKwh=0.5, quantity=3)["costPerDay"] == "3.00"
    fails("electricity-cost-calculator", "INVALID_RANGE", power=100, hoursPerDay=25, pricePerKwh=0.2)
    fails("electricity-cost-calculator", "INVALID_RANGE", power=-100, hoursPerDay=2, pricePerKwh=0.2)
    g = lambda **k: run("geometry-area-volume-calculator", **k)  # noqa: E731
    assert g(shape="circle", radius=5)["area"] == 78.539816
    assert g(shape="rectangle", length=3, width=4) == {"shape": "rectangle", "area": 12, "perimeter": 14, "diagonal": 5}
    assert g(shape="square", side=3)["perimeter"] == 12
    assert g(shape="triangle", base=6, height=4)["area"] == 12
    assert g(shape="triangleSides", side=3, side2=4, side3=5)["area"] == 6
    assert g(shape="trapezoid", base=4, base2=6, height=3)["area"] == 15
    assert g(shape="parallelogram", base=5, height=3, side=4)["perimeter"] == 18
    assert g(shape="regularPolygon", sides=6, side=2)["area"] == 10.392305
    assert g(shape="sphere", radius=3)["volume"] == 113.097336
    assert g(shape="cube", side=2) ["volume"] == 8 and g(shape="cube", side=2)["surfaceArea"] == 24
    assert g(shape="cuboid", length=2, width=3, height=4)["volume"] == 24
    assert g(shape="cylinder", radius=2, height=5)["volume"] == 62.831853
    assert g(shape="cone", radius=3, height=4)["slantHeight"] == 5
    assert g(shape="pyramid", base=6, height=4)["volume"] == 48 and g(shape="pyramid", base=6, height=4)["slantHeight"] == 5
    assert g(shape="ellipse", radius=3, radius2=3)["area"] == 28.274334
    fails("geometry-area-volume-calculator", "INVALID_RANGE", shape="triangleSides", side=1, side2=2, side3=9)
    fails("geometry-area-volume-calculator", "INVALID_RANGE", shape="circle", radius=-1)
    fails("geometry-area-volume-calculator", "INVALID_RANGE", shape="circle", radius=0)
    fails("geometry-area-volume-calculator", "MISSING_OPTION", shape="rectangle", length=3)
    fails("geometry-area-volume-calculator", "NUMBER_TOO_LARGE", shape="sphere", radius="1e16")
    fails("geometry-area-volume-calculator", "INVALID_RANGE", shape="regularPolygon", sides=2, side=3)


def test_random_numbers():
    r = run("random-number-generator", min=1, max=10, count=5, unique=True, sorted=True, seed="abc")
    again = run("random-number-generator", min=1, max=10, count=5, unique=True, sorted=True, seed="abc")
    assert r["numbers"] == again["numbers"] and r["source"].startswith("repeatable")
    nums = [int(x) for x in r["numbers"].split(", ")]
    assert nums == sorted(set(nums)) and len(nums) == 5 and all(1 <= n <= 10 for n in nums)
    r = run("random-number-generator", min=5, max=5, count=3)
    assert r["numbers"] == "5, 5, 5"
    r = run("random-number-generator", min=0, max=1, decimals=2, count=50)
    assert all(re.fullmatch(r"[01]\.\d\d", x) and 0 <= float(x) <= 1 for x in r["numbers"].split(", "))
    r = run("random-number-generator", min=-10, max=-1, count=200)
    assert all(-10 <= int(x) <= -1 for x in r["numbers"].split(", ")) and r["source"] == "cryptographically secure"
    assert len(run("random-number-generator", min=1, max=100, count=1000)["numbers"].split(", ")) == 1000
    assert len(set(run("random-number-generator", min=1, max=1000, count=1000, unique=True)["numbers"].split(", "))) == 1000
    assert run("random-number-generator", min=1, max=6)["number"].isdigit()
    fails("random-number-generator", "INVALID_RANGE", min=10, max=1)
    fails("random-number-generator", "INVALID_RANGE", min=1, max=3, count=5, unique=True)
    fails("random-number-generator", "INVALID_RANGE", min=1, max=10, count=1001)
    fails("random-number-generator", "INVALID_RANGE", min="0.1", max="0.2", decimals=0)
    fails("random-number-generator", "INVALID_OPTION", min="NaN", max=10)


def test_huge_number_text_is_refused_fast_and_never_hangs():
    start = time.time()
    for bad in ["1" * 20000 + "x", "1" * 5000, "9" * 100000, "1," * 30000, "." * 50000, "1" * 3000 + "." + "1" * 3000 + "e"]:
        fails("loan-emi-calculator", "NUMBER_TOO_LARGE" if bad.replace(",", "").isdigit() or len(bad) > 80 else "INVALID_OPTION", principal=bad, annualRate=5, term=5)
    fails("average-statistics-calculator", "NUMBER_TOO_LARGE", numbers="1" * 300000)
    assert time.time() - start < 2.0


def test_every_calculator_survives_garbage_options():
    junk = ["NaN", "Infinity", "-Infinity", "1e999999", "__import__('os')", "-0", "0", "-1", "99999999999999999999999999", "", "  ", "abc", "1/0"]
    start = time.time()
    for s in CALC_SLUGS:
        for j in junk:
            for key in ("principal", "value", "numbers", "number", "expression", "amount", "bill", "weight", "height", "a", "radius", "distance", "birthDate", "startDate", "courses"):
                try:
                    REGISTRY[s].fn([], None, {key: j}, LIM)
                except ToolError as e:
                    assert e.status == 422 and e.code, (s, key, j)
    assert time.time() - start < 20


# ------------------------------------------------------------------------------------------------------------------ catalog parity
CATALOG = Path(__file__).resolve().parents[2] / "shadowtools-backend" / "src" / "main" / "resources" / "catalog" / "calculator-tools.json"
need_cat = pytest.mark.skipif(not CATALOG.exists(), reason="backend catalog not present")


@need_cat
def test_catalog_matches_registry():
    tools = json.loads(CATALOG.read_text(encoding="utf-8"))
    assert [t["slug"] for t in tools] == CALC_SLUGS
    for t in tools:
        # batch 1 browser migration: calculators run CLIENT_SIDE; these worker engines stay as the fallback / parity baseline
        assert t["status"] == "READY" and t["categoryCode"] == "cat_calc" and t["strategy"] == "CLIENT_SIDE" and t["engineCode"] == t["slug"]
        assert t["khName"] and t["khShortDesc"] and re.search("[ក-៿]", t["khName"]) and re.search("[ក-៿]", t["khShortDesc"])
        assert t["definition"]["files"] is None and t["slug"] in NO_FILE_TOOLS
        assert t["definition"]["output"]


@need_cat
def test_every_catalog_example_runs_and_every_select_value_is_accepted():
    for t in json.loads(CATALOG.read_text(encoding="utf-8")):
        base = {}
        for opt in t["definition"]["options"]:
            if opt.get("example") not in (None, ""):
                base[opt["name"]] = opt["example"]
            elif opt.get("default") not in (None, ""):
                base[opt["name"]] = opt["default"]
        run(t["slug"], **base)                                                   # the pre-filled example must give an answer
        for opt in t["definition"]["options"]:
            if opt["type"] == "select":
                for choice in opt["options"]:
                    try:
                        run(t["slug"], **{**base, opt["name"]: choice["value"]})
                    except ToolError as e:
                        assert e.code in ("MISSING_OPTION", "INVALID_RANGE", "INVALID_OPTION", "INVALID_DATE"), (t["slug"], opt["name"], choice["value"], e.code, e.message)
            if opt["type"] == "number":
                assert "default" not in opt or opt["min"] <= opt["default"] <= opt["max"], (t["slug"], opt["name"])


@need_cat
def test_catalog_option_names_are_all_read_by_the_engines():
    src = "".join((Path(__file__).resolve().parents[1] / "app" / "tools" / f"{m}.py").read_text(encoding="utf-8")
                  for m in ("calc_math", "calc_finance", "calc_date_edu", "calc_health_everyday"))
    for t in json.loads(CATALOG.read_text(encoding="utf-8")):
        for opt in t["definition"]["options"]:
            assert f'"{opt["name"]}"' in src, (t["slug"], opt["name"])


@need_cat
def test_catalog_defaults_give_a_real_answer_for_every_tool():
    for t in json.loads(CATALOG.read_text(encoding="utf-8")):
        base = {o["name"]: o["default"] for o in t["definition"]["options"] if "default" in o}
        base.update({o["name"]: o["example"] for o in t["definition"]["options"] if "default" not in o and o.get("example")})
        out = run(t["slug"], **base)
        assert out and all(isinstance(k, str) for k in out)


def test_body_fat_and_units_imperial_and_defaults():
    r = run("body-fat-calculator", sex="male", units="imperial", height=70.9, neck=15, waist=33.5, weight=176)
    assert 14 < r["bodyFatPercent"] < 19 and r["fatMass"].endswith("lb")
    r = run("body-fat-calculator", method="bmi", sex="female", units="imperial", height=65, weight=140, age=30)
    assert 20 < r["bodyFatPercent"] < 40
    assert run("unit-converter", category="temperature", value=100)["sentence"].endswith("F")
    assert run("unit-converter", category="data", value=2)["sentence"] == "2 GB = 2000 MB"


# ------------------------------------------------------------------------------------------------------------------ over HTTP (the real worker contract)
def test_http_success_and_clear_422_errors(call):
    r = call("loan-emi-calculator", options={"principal": 100000, "annualRate": 12, "term": 1})
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/json")
    assert json.loads(r.content)["monthlyPayment"] == "8884.88"
    for tool, opts, code in [("scientific-calculator", {"expression": "__import__('os').system('id')"}, "INVALID_EXPRESSION"),
                             ("scientific-calculator", {"expression": "9**9**9"}, "NUMBER_TOO_LARGE"),
                             ("scientific-calculator", {"expression": "1/0"}, "DIVISION_BY_ZERO"),
                             ("age-calculator", {"birthDate": "2001-02-30"}, "INVALID_DATE"),
                             ("loan-emi-calculator", {"principal": 1000, "annualRate": 5, "term": 101}, "INVALID_RANGE"),
                             ("bmi-calculator", {"weight": 70, "height": -170}, "INVALID_RANGE")]:
        r = call(tool, options=opts)
        assert r.status_code == 422, (tool, r.status_code, r.text)
        assert r.json()["data"]["errorCode"] == code


def test_http_rejects_uploaded_files_for_calculators(call):
    r = call("percentage-calculator", files=[("a.txt", b"hello")], options={"valueA": 1, "valueB": 2})
    assert r.status_code in (400, 422)
