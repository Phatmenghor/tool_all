"""Real-input tests for the 14 Accounting & Invoicing Tools: PDF text totals, depreciation, aging, reconciliation, payroll."""
from __future__ import annotations

import io
import json

import fitz
from openpyxl import load_workbook

import xcat
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

SAMPLES = {"expense-ledger-csv-summarizer": lambda: [("e.csv", b"date,category,amount\n2026-01-05,Rent,800\n2026-01-06,Food,20\n")]}
_META = {m["slug"]: m for m in xkit.by_cat("acct")}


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
    return e.value


xcat.install(globals(), "acct", "acct", "cat_accounting", "accounting-invoicing-tools", 20, ("doc_common", "acct_tools"), SAMPLES, lenient_files=("expense-ledger-csv-summarizer", "accounts-receivable-aging-analyzer", "double-entry-journal-validator"))


def _text(r):
    assert r.data[:5] == b"%PDF-"
    return "".join(pg.get_text() for pg in fitz.open(stream=r.data, filetype="pdf"))


def test_invoice_totals():
    r = call("pdf-invoice-generator", (), tax=10.0, discount_kind="percent", discount=10.0, shipping=5.0)
    t = _text(r)
    # items 1200 + 180 + 20 = 1400 ; -10% = 1260 ; +10% tax on discounted = 126 ; + 5 = 1391
    assert "1,400.00" in t and "1,391.00" in t and "INV-0001" in t and "2026-03-31" in t
    assert r.meta["total"].endswith("1,391.00")
    fails("pdf-invoice-generator", "INVALID_DATE", (), date="2026-13-40")
    fails("pdf-invoice-generator", "INVALID_ITEM", (), items="no pipes here")


def test_receipt_credit_petty():
    t = _text(call("pdf-receipt-generator", (), tax=0.0))
    assert "PAID IN FULL" in t and "1,400.00" in t
    c = call("credit-note-pdf-generator", (), tax=10.0)
    assert "22.00" in _text(c)
    fails("credit-note-pdf-generator", "INVALID_DATES", (), date="2026-02-01")
    pv = _text(call("petty-cash-voucher-pdf-generator", (), amount=45.5))
    assert "45.50" in pv and "forty-five" in pv.lower()


def test_expense_summary():
    d = jcall("expense-ledger-csv-summarizer")
    assert d["total"] == "1820.48" and d["byCategory"][0]["category"] == "Rent"
    x = call("expense-ledger-csv-summarizer", (), format="xlsx")
    wb = load_workbook(io.BytesIO(x.data))
    assert wb.sheetnames == ["By category", "By month", "Biggest items"]
    fails("expense-ledger-csv-summarizer", "MISSING_COLUMN", (), rows="a,b,c\n1,2,3")


def test_depreciation_known_answers():
    sl = jcall("asset-depreciation-calculator")
    assert [r["depreciation"] for r in sl["schedule"]] == ["1800.00"] * 5 and sl["finalBookValue"] == "1000.00"
    dd = jcall("asset-depreciation-calculator", (), method="ddb")
    assert [r["depreciation"] for r in dd["schedule"]] == ["4000.00", "2400.00", "1440.00", "864.00", "296.00"]
    sy = jcall("asset-depreciation-calculator", (), method="syd")
    assert [r["depreciation"] for r in sy["schedule"]] == ["3000.00", "2400.00", "1800.00", "1200.00", "600.00"]
    fails("asset-depreciation-calculator", "INVALID_SALVAGE", (), salvage=20000.0)


def test_aging():
    d = jcall("accounts-receivable-aging-analyzer")
    b = {r["bucket"]: r["amount"] for r in d["agingSummary"]}
    assert b["Not yet due"] == "300.00" and b["0-30 days"] == "1000.00" and b["31-60 days"] == "500.00" and b["61-90 days"] == "750.00" and b["90+ days"] == "2500.00"
    assert d["totalOutstanding"] == "5050.00"


def test_break_even_and_reverse_tax():
    d = jcall("break-even-unit-economics-calculator")
    assert d["breakEvenUnits"] == 600 and d["unitsForTargetProfit"] == 850 and d["expectedProfit"] == "4000.00"
    fails("break-even-unit-economics-calculator", "NO_CONTRIBUTION", (), variable=60.0)
    n = jcall("net-to-gross-tax-reverse-calculator")
    assert n["priceBeforeTax"] == "1000.00" and n["taxAmount"] == "100.00"
    g = jcall("net-to-gross-tax-reverse-calculator", (), mode="from-net", amount=900.0, withholding=10.0)


def test_payroll_and_commission():
    d = jcall("payroll-deduction-net-pay-calculator", (), overtime_hours=0, gross=2000.0, employee_pct=0.0)
    # 0% to 1300, 5% 1300-2000 = 35
    assert d["incomeTax"] == "35.00" and d["netPay"] == "1965.00"
    m = jcall("commission-tiered-payout-calculator")
    assert m["commission"] == str("%.2f" % (50000 * .03 + 35000 * .05))
    r = jcall("commission-tiered-payout-calculator", (), mode="retro")
    assert r["commission"] == "4250.00"
    c = jcall("commission-tiered-payout-calculator", (), cap=3000.0)
    assert c["commission"] == "3000.00" and c["capApplied"] == "yes"
    fails("commission-tiered-payout-calculator", "INVALID_BRACKETS", (), tiers="100 | 5")


def test_runway():
    d = jcall("cash-flow-runway-burn-rate-calculator", (), revenue=0.0, expenses=10000.0, cash=50000.0, revenue_growth=0.0, expense_growth=0.0)
    assert d["runwayMonths"] == "5.00" and d["netBurnMonth1"] == "10000.00"
    s = jcall("cash-flow-runway-burn-rate-calculator", (), revenue=20000.0, expenses=10000.0, revenue_growth=0.0, expense_growth=0.0)
    assert s["runwayMonths"] == "more than 120"


def test_reconciliation():
    d = jcall("bank-reconciliation-matcher")
    assert d["matched"] == 2 and d["amountDifferences"] == 1 and d["onlyInBank"] == 1 and d["onlyInBooks"] == 1
    assert d["amountDifferenceList"][0]["difference"] == "9.00"


def test_journal():
    d = jcall("double-entry-journal-validator")
    assert d["valid"] == "no" and d["unbalancedEntries"][0]["entry"] == "3" and d["unbalancedEntries"][0]["difference"] == "10.00"
    ok = jcall("double-entry-journal-validator", (), rows="entry,account,debit,credit\n1,Cash,10,\n1,Sales,,10")
    assert ok["valid"] == "yes" and ok["trialBalanceDifference"] == "0.00"


def test_net_from_net():
    g = jcall("net-to-gross-tax-reverse-calculator", (), mode="from-net", amount=900.0, withholding=10.0)
    assert g["priceBeforeTax"] == "900.00" and g["netReceived"] == "900.00"


# ------------------------------------------------------------------ top-up: tools 15-20
def test_balance_sheet_balances_and_ratios():
    r = jcall("balance-sheet-summary-generator")
    assert r["totalAssets"] == "50000.00" and r["totalLiabilities"] == "26000.00" and r["totalEquity"] == "24000.00" and r["balanced"] == "yes"
    assert r["workingCapital"] == "14000.00" and r["currentRatio"] == "3.33" and r["debtToEquity"] == "1.08" and r["equityRatio"] == "48.00%"
    bad = jcall("balance-sheet-summary-generator", equity="Capital | 20000")
    assert bad["balanced"] == "no" and bad["difference"] == "4000.00" and "Out of balance by 4000.00" in bad["answer"]
    assert "Total assets" in _text(call("balance-sheet-summary-generator", format="pdf")) and "50,000.00" in _text(call("balance-sheet-summary-generator", format="pdf"))
    fails("balance-sheet-summary-generator", "INVALID_LINE", assets="Cash 100")
    fails("balance-sheet-summary-generator", "INVALID_NUMBER", assets="Cash | abc")


def test_profit_loss_known_numbers():
    r = jcall("profit-loss-income-statement-pdf")
    assert r["revenue"] == "65000.00" and r["costOfSales"] == "27000.00" and r["grossProfit"] == "38000.00" and r["grossMargin"] == "58.46%"
    assert r["operatingProfit"] == "15000.00" and r["incomeTax"] == "3000.00" and r["netProfit"] == "12000.00" and r["netMargin"] == "18.46%"
    loss = jcall("profit-loss-income-statement-pdf", expenses="Rent | 60000")
    assert loss["incomeTax"] == "0" and loss["netProfit"] == "-22000.00" and "Net loss" in loss["answer"]
    t = _text(call("profit-loss-income-statement-pdf", format="pdf"))
    assert "Gross profit" in t and "12,000.00" in t


def test_loan_schedule_matches_annuity_formula():
    import csv as _csv
    r = call("loan-amortization-schedule-csv", principal=10000.0, rate=12.0, years=1, frequency="12", start="2027-01-31")
    rows = list(_csv.reader(r.data.decode("utf-8-sig").splitlines()))
    assert len(rows) == 13 and r.meta["payment"] == "888.49" and rows[1][1] == "2027-01-31" and rows[2][1] == "2027-02-28" and rows[1][4] == "100.00" and rows[-1][5] == "0.00"
    assert abs(float(r.meta["totalInterest"]) - 661.85) < 0.2
    ex = call("loan-amortization-schedule-csv", principal=10000.0, rate=12.0, years=1, extra=500.0, start="2027-01-31")
    assert ex.meta["payments"] < 12 and float(ex.meta["totalInterest"]) < float(r.meta["totalInterest"])
    z = jcall("loan-amortization-schedule-csv", principal=1200.0, rate=0.0, years=1, format="json", start="2027-01-31")
    assert z["payment"] == "100.00" and z["totalInterest"] == "0.00"
    assert call("loan-amortization-schedule-csv", frequency="26", years=1, start="2027-01-01").meta["payments"] == 26
    fails("loan-amortization-schedule-csv", "INVALID_DATE", start="nope")


def test_vat_return_position():
    r = jcall("vat-gst-return-summary-calculator")
    assert r["outputTax"] == "350.00" and r["inputTax"] == "170.00" and r["netTaxDue"] == "180.00" and r["position"] == "pay"
    refund = jcall("vat-gst-return-summary-calculator", sales="a | 100 | 10", purchases="b | 1000 | 10")
    assert refund["netTaxDue"] == "-90.00" and refund["position"] == "refund" and "Refund due: 90.00" in refund["answer"]
    g = jcall("vat-gst-return-summary-calculator", sales="a | 110 | 10", purchases="", amounts="gross")
    assert g["outputTax"] == "10.00" and g["salesNet"] == "100.00"
    fails("vat-gst-return-summary-calculator", "INVALID_RATE", sales="a | 100 | 150")


def test_fx_gain_loss_direction():
    r = jcall("currency-exchange-gain-loss-calculator")
    assert r["gainOrLoss"] == "1000.00" and r["result"] == "gain" and r["bookedValue"] == "41000.00 USD" and r["settledValue"] == "42000.00 USD" and r["percentOfBooked"] == "2.44%"
    p_ = jcall("currency-exchange-gain-loss-calculator", kind="pay")
    assert p_["gainOrLoss"] == "-1000.00" and p_["result"] == "loss" and p_["journalHint"].startswith("Debit")
    assert jcall("currency-exchange-gain-loss-calculator", settle_rate=4.1)["result"] == "no difference"


def test_retained_earnings_rollforward():
    r = jcall("retained-earnings-statement-calculator")
    assert r["closing"] == "57000.00" and r["payoutRatio"] == "32.00%" and r["retentionRatio"] == "68.00%" and r["change"] == "17000.00"
    loss = jcall("retained-earnings-statement-calculator", net_income=-5000.0, dividends=0.0, adjustments=-1000.0)
    assert loss["closing"] == "34000.00" and loss["payoutRatio"].startswith("n/a")
    neg = jcall("retained-earnings-statement-calculator", opening=1000.0, net_income=0.0, dividends=5000.0)
    assert neg["closing"] == "-4000.00" and neg["warning"]
