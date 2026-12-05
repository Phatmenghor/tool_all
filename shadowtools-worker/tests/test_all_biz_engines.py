"""Real-input tests for the 14 Business & E-Commerce Tools: PDF text totals, depreciation, aging, reconciliation, payroll."""
from __future__ import annotations

import io
import json

import fitz
from openpyxl import load_workbook

import xcat
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

SAMPLES = {"abc-inventory-classifier": lambda: [("s.csv", b"sku,unit_cost,annual_qty\nA,10,10\n")]}
_META = {m["slug"]: m for m in xkit.by_cat("biz")}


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


xcat.install(globals(), "biz", "biz", "cat_business", "business-ecommerce-tools", 20, ("biz_tools",), SAMPLES, lenient_files=("abc-inventory-classifier",))


def _text(r):
    assert r.data[:5] == b"%PDF-"
    return "".join(pg.get_text() for pg in fitz.open(stream=r.data, filetype="pdf"))


def test_pdfs():
    q = _text(call("quotation-estimate-pdf-generator", ()))
    # 450 + 60 + 900 = 1410 ; +10% tax = 1551
    assert "1,410.00" in q and "1,551.00" in q and "2026-03-31" in q
    po = _text(call("purchase-order-pdf-generator", ()))
    # 125 + 80 + 105 = 310 ; +10% = 341
    assert "SKU-200" in po and "310.00" in po and "341.00" in po
    fails("purchase-order-pdf-generator", "INVALID_DATES", (), delivery="2026-02-01")
    fails("purchase-order-pdf-generator", "INVALID_ITEM", (), items="SKU | thing | 2")
    ps = _text(call("packing-slip-pdf-generator", ()))
    # units 40 ; weight 1.2 + 1.25 + 4.5 = 6.95 ; no money shown
    assert "40" in ps and "6.95 kg" in ps and "$" not in ps
    assert "Kg each" not in _text(call("packing-slip-pdf-generator", (), show_weight=False))


def test_sku_codes():
    d = jcall("sku-batch-code-generator", ())
    codes = [c["code"] for c in d["codes"]]
    assert d["count"] == 4 and codes[0] == "SHD-TSH-RED-S-0001" and codes[-1] == "SHD-TSH-BLU-M-0004"
    assert len(set(codes)) == 4
    lot = jcall("sku-batch-code-generator", (), kind="lot", count=3)
    assert [c["code"] for c in lot["codes"]] == ["SHD-20260301-0001", "SHD-20260301-0002", "SHD-20260301-0003"]
    b = jcall("sku-batch-code-generator", (), kind="batch", count=1, check=True)
    assert b["first"].startswith("SHD-26W09-0001-") and len(b["first"]) == len("SHD-26W10-0001-X")
    fails("sku-batch-code-generator", "INVALID_ATTRIBUTE", (), attributes="Color")
    fails("sku-batch-code-generator", "TOO_MANY_CODES", (), attributes="A: " + ",".join(str(i) for i in range(30)) + "\nB: " + ",".join(str(i) for i in range(30)))


def test_eoq_and_abc():
    d = jcall("inventory-reorder-eoq-calculator", ())
    assert d["eoq"] == "707.11" and d["eoqRounded"] == "707" and d["ordersPerYear"] == "16.97"
    assert abs(float(d["safetyStock"]) - 1.6449 * 8 * 7 ** 0.5) < 0.01
    a = jcall("abc-inventory-classifier", ())
    assert [r["class"] for r in a["ranking"]] == ["A", "A", "B", "C"] and a["totalYearlyValue"] == "1000000.00"
    assert a["summary"][0]["value share %"] == "90.00"
    fails("abc-inventory-classifier", "INVALID_THRESHOLDS", (), a_pct=90.0, b_pct=80.0)


def test_marketplace_and_dimweight():
    m = jcall("marketplace-fee-profit-calculator", ())
    # fees 40*0.149+0.3 = 6.26 ; before ads 40-6.26-15-4 = 14.74 ; net 9.74
    assert m["totalFees"] == "6.26" and m["profitBeforeAds"] == "14.74" and m["netProfit"] == "9.74" and m["breakEvenRoas"] == "2.71"
    assert m["priceForTargetMargin"] == "37.33"
    w = jcall("shipping-dimensional-weight-calculator", ())
    assert w["volumetricWeightKg"] == "12.00" and w["chargeableWeightKg"] == "12.00" and w["basis"] == "volumetric"
    sea = jcall("shipping-dimensional-weight-calculator", (), carrier="lcl", weight=100.0)
    assert sea["volumetricWeightKg"] == "60.00" and sea["basis"] == "actual"
    ip = jcall("shipping-dimensional-weight-calculator", (), length=10.0, width=10.0, height=10.0, size_unit="in", weight=1.0)
    assert ip["volumeCm3"] == "16387.06"


def test_unit_price_and_tiers():
    u = jcall("unit-price-comparator", ())
    assert u["bestOption"] == "Twin pack" and u["ranking"][0]["per 100 g"].startswith("0.8") and u["worstOption"] == "Small jar"
    fails("unit-price-comparator", "MIXED_UNITS", (), items="a | 1 | 100 | g\nb | 1 | 100 | ml")
    fails("unit-price-comparator", "UNKNOWN_UNIT", (), items="a | 1 | 100 | parsec\nb | 1 | 1 | g")
    t = jcall("tiered-bulk-discount-table-generator", ())
    assert [r["unit price"] for r in t["table"]] == ["100.00", "95.00", "90.00", "85.00"] and t["table"][1]["margin %"] == "36.84"
    assert t["table"][3]["meets minimum"] == "NO" and t["tiersBelowMinimumMargin"] == 1
    fails("tiered-bulk-discount-table-generator", "INVALID_TIER", (), tiers="1 | 10\n5 | 5")


def test_saas_and_budget():
    l = jcall("customer-ltv-cac-payback-calculator", ())
    assert l["ltv"] == "800.00" and l["ltvToCac"] == "4.00" and l["paybackMonths"] == "5.00" and l["customerLifetimeMonths"] == "20.00"
    m = jcall("subscription-mrr-arr-churn-calculator", ())
    assert m["endingMrr"] == "11500.00" and m["endingArr"] == "138000.00" and m["netRevenueRetention"] == "100.00%" and m["grossRevenueRetention"] == "95.00%" and len(m["projection"]) == 12
    fails("subscription-mrr-arr-churn-calculator", "INVALID_INPUT", (), churned=99999.0)
    b = jcall("shopping-budget-split-planner", ())
    # 45 + 14 + 28 + 24 = 111 ; tax 11.10 ; shipping 8 -> 130.10
    assert b["subtotal"] == "111.00" and b["total"] == "130.10" and b["budgetLeft"] == "69.90"
    assert {r["person"] for r in b["byPerson"]} == {"Dara", "Maly"}
    assert round(sum(float(r["total"]) for r in b["byCategory"]), 1) == 130.1
    assert jcall("shopping-budget-split-planner", (), budget=100.0)["status"] == "over budget"


def test_policy():
    md = call("warranty-return-policy-generator", ())
    s = md.data.decode()
    assert md.filename.endswith(".md") and "within 30 days" in s and "12 months" in s and "- Gift cards" in s and "support@shadow.example" in s
    h = call("warranty-return-policy-generator", (), format="html", store="A <b>&Co")
    hs = h.data.decode()
    assert h.filename.endswith(".html") and "<h2>Warranty</h2>" in hs and "A &lt;b&gt;&amp;Co" in hs and "<li>Gift cards</li>" in hs
    z = call("warranty-return-policy-generator", (), return_days=0, warranty_months=0).data.decode()
    assert "do not accept change-of-mind" in z and "without a separate store warranty" in z


# ------------------------------------------------------------------ top-up: tools 15-20
def test_proforma_and_delivery_note_pdfs():
    r = call("proforma-invoice-pdf-generator")
    t = _text(r)
    assert "1,570.00" in t and "1,727.00" in t and "2026-03-15" in t and "not a tax invoice" in t and r.meta["validUntil"] == "2026-03-15"
    d = call("delivery-note-challan-pdf-generator")
    dt_ = _text(d)
    assert "Total quantity" in dt_ and "166" in dt_ and "2A-1234" in dt_ and "RECEIVED BY" in dt_ and d.meta["totalQuantity"] == "166" and d.meta["lines"] == 3
    fails("delivery-note-challan-pdf-generator", "INVALID_ITEM", items="Bricks | 0")
    fails("delivery-note-challan-pdf-generator", "INVALID_ITEM", items="just text")
    fails("proforma-invoice-pdf-generator", "INVALID_DATE", date="2026-99-99")


def test_safety_stock_formula():
    import math
    r = jcall("safety-stock-service-level-calculator")
    sigma = math.sqrt(9 * 400 + 100 * 100 * 4)
    assert abs(float(r["combinedStdDev"]) - sigma) < 0.01 and abs(float(r["zScore"]) - 1.960) < 0.001
    assert abs(float(r["safetyStock"]) - 1.959964 * sigma) < 0.05 and abs(float(r["reorderPoint"]) - (900 + 1.959964 * sigma)) < 0.05
    z = jcall("safety-stock-service-level-calculator", demand_sd=0.0, lead_sd=0.0)
    assert z["safetyStock"] == "0.00" and z["reorderPoint"] == "900.00" and len(z["comparison"]) == 5


def test_dropshipping_landed_cost_and_break_even():
    r = jcall("dropshipping-landed-cost-calculator")
    assert r["landedCost"] == "16.28" and r["duty"] == "0.78" and r["paymentFee"] == "1.46" and r["profitPerOrder"] == "10.43" and r["marginPercent"] == "26.15" and r["verdict"] == "profitable" and r["roas"] == "4.43"
    be = jcall("dropshipping-landed-cost-calculator", price=float(r["breakEvenPrice"]))
    assert abs(float(be["profitPerOrder"])) < 0.02
    lose = jcall("dropshipping-landed-cost-calculator", price=15.0)
    assert lose["verdict"] == "losing money" and float(lose["profitPerOrder"]) < 0
    t = jcall("dropshipping-landed-cost-calculator", tax=10.0)
    assert float(t["importTax"]) == 1.63 and float(t["landedCost"]) > float(r["landedCost"])


def test_bundle_pricing():
    r = jcall("bundle-pricing-margin-calculator")
    assert r["separatePrice"] == "52.00" and r["bundlePrice"] == "44.20" and r["customerSaves"] == "7.80" and r["profit"] == "27.70" and r["bundleMargin"] == "62.67%" and r["separateMargin"] == "68.27%" and r["largestDiscountForMinMargin"] == "54.67%" and r["meetsMinMargin"] == "yes"
    assert jcall("bundle-pricing-margin-calculator", discount=60.0)["meetsMinMargin"] == "no"
    fails("bundle-pricing-margin-calculator", "NOT_ENOUGH_DATA", items="a | 5 | 1")
    fails("bundle-pricing-margin-calculator", "INVALID_ITEM", items="a | 5\nb | 4 | 1")


def test_cohort_retention_curve():
    r = jcall("customer-churn-cohort-retention-calculator")
    avg = {x["month"]: x["retention"] for x in r["averageRetention"]}
    assert avg[0] == "100.00%" and avg[1] == "79.68%" and avg[2] == "70.45%" and avg[3] == "65.00%"
    assert r["month1Churn"] == "20.32%" and r["latestMonthChurn"] == "7.74%" and r["cohorts"] == 3 and r["monthsTracked"] == 3
    assert r["retentionTable"][0]["month 3"] == "65.00%" and r["retentionTable"][1]["month 2"] == "70.00%"
    assert jcall("customer-churn-cohort-retention-calculator", table=False)["retentionTable"] == []
    fails("customer-churn-cohort-retention-calculator", "INVALID_COHORT", cohorts="Jan,100,120")
    fails("customer-churn-cohort-retention-calculator", "INVALID_COHORT", cohorts="Jan,100")
