"""Category 21: Business & E-Commerce Tools (cat_business). 14 tools on reportlab, Decimal and the standard library; no network access."""
from __future__ import annotations

import datetime as dt
import html as _html
import itertools
import math
import re
from decimal import Decimal
from statistics import NormalDist

from . import file_common as fc
from . import xkit
from .acct_tools import ACCENT, COMMON, CSV_FILES, PAPER_OPT, _col, _date, _doc_totals, _pdf, _source_text, _trows
from .chart_common import parse_table
from .doc_common import D, PDF_LIMITS, TWO, build_pdf, money, parse_items, q2, totals
from .xkit import area, binary, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "biz"
xkit.group_limits(CAT, {
    "documents": PDF_LIMITS,
    "inventory": "Lists can hold up to 5,000 rows. Numbers must be positive where a quantity or cost is needed. Results are rounded and are planning aids, not a guarantee of stock or carrier charges.",
    "pricing": "Numbers are limited to sensible ranges and results are rounded. Fees, rates and carrier rules change, so check the current terms before you set prices or sign a contract.",
})
ITEMS4 = "SKU-100 | Wireless mouse | 10 | 12.50\nSKU-200 | USB-C cable 1m | 25 | 3.20\nSKU-300 | Laptop stand | 5 | 21.00"


def _items4(raw: str):
    out = []
    for i, ln in enumerate(lines_of(raw, cap=200), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 4:
            raise err("INVALID_ITEM", f"Line {i} ('{ln[:40]}') needs: SKU | description | quantity | unit price.")
        out.append({"sku": parts[0], "desc": parts[1], "qty": D(parts[2], f"The quantity on line {i}"), "price": D(parts[3], f"The unit price on line {i}"), "tax": None})
    if not out:
        raise err("NO_ITEMS", "Please add at least one item.")
    return out


# ------------------------------------------------------------------ 1
@tool(CAT, "quotation-estimate-pdf-generator", "documents", "Quotation & Estimate PDF Generator", "ឧបករណ៍បង្កើតសម្រង់តម្លៃ និងការប៉ាន់ស្មាន PDF",
      "Make a PDF quote or estimate with a validity date, an itemised table, totals and your terms and conditions.",
      "បង្កើតសម្រង់តម្លៃ ឬការប៉ាន់ស្មាន PDF ជាមួយកាលបរិច្ឆេទមានសុពលភាព តារាងមុខទំនិញ សរុប និងលក្ខខណ្ឌរបស់អ្នក។",
      [area("from_block", "Your business", "Shadow Studio\n12 Main Street, Phnom Penh\nhello@shadow.example"), area("to_block", "Prepared for", "Acme Co\n34 River Road, Siem Reap"), text("number", "Quote number", "QT-0001", "QT-0001", "QT-0001"),
       text("date", "Quote date (YYYY-MM-DD)", "2026-03-01", "2026-03-01", "2026-03-01"), num("valid_days", "Valid for (days)", 30, 1, 365), area("items", "Items (description | quantity | unit price)", "Brand logo design | 1 | 450\nBusiness cards (500) | 1 | 60\nWebsite landing page | 1 | 900")] + COMMON
      + [area("terms", "Terms and conditions", "50% deposit to start. Balance due on delivery. Prices exclude hosting and printing.", required=False), ACCENT, PAPER_OPT], None, "pdf")
def quotation_estimate_pdf_generator(p, files_in, limits):
    items = parse_items(p["items"])
    t = _doc_totals(p, items)
    d = _date(p["date"], "The quote date")
    until = d + dt.timedelta(days=p["valid_days"])
    cur = p["currency"].strip()
    rows = [[f"{i + 1}. {it['desc']}", f"{it['qty']:,.2f}".rstrip("0").rstrip("."), money(it["price"], cur), money(q2(it["qty"] * it["price"]), cur)] for i, it in enumerate(items)]
    pdf = build_pdf(title="Quotation", from_block=p["from_block"], to_block=p["to_block"], to_label="Prepared for", meta=[("Quote no.", p["number"]), ("Date", str(d)), ("Valid until", str(until))], columns=["Description", "Qty", "Unit price", "Amount"], rows=rows,
                    col_widths=[0.52, 0.12, 0.17, 0.19], totals_rows=_trows(t, cur, p, [("Estimated total", money(t["total"], cur))]), sections=[("Terms and conditions", p["terms"]), ("Acceptance", f"This quote is valid until {until}. To accept, sign and return a copy.")],
                    accent=p["accent"], footer=f"Quotation {p['number']}", paper=p["paper"])
    return _pdf(p, pdf, f"quotation-{fc.ascii_stem(p['number'] + '.pdf', 'quote')}.pdf", limits, {"total": money(t["total"], cur), "validUntil": str(until), "lineItems": len(items)})


# ------------------------------------------------------------------ 2
@tool(CAT, "purchase-order-pdf-generator", "documents", "Purchase Order PDF Generator", "ឧបករណ៍បង្កើតបញ្ជាទិញ PDF",
      "Make a PDF purchase order with vendor, ship-to address, SKU, quantity, unit price, delivery date and payment terms.",
      "បង្កើតបញ្ជាទិញ PDF ជាមួយអ្នកលក់ អាសយដ្ឋានដឹកជូន SKU បរិមាណ តម្លៃឯកតា កាលបរិច្ឆេទដឹកជូន និងលក្ខខណ្ឌទូទាត់។",
      [area("from_block", "Buyer (your business)", "Shadow Studio\n12 Main Street, Phnom Penh"), area("vendor", "Vendor", "Global Supplies Ltd\n88 Trade Road, Bangkok"), area("ship_to", "Ship to", "Shadow Studio Warehouse\n7 Depot Lane, Phnom Penh"), text("number", "PO number", "PO-0001", "PO-0001", "PO-0001"),
       text("date", "Order date (YYYY-MM-DD)", "2026-03-01", "2026-03-01", "2026-03-01"), text("delivery", "Delivery date (YYYY-MM-DD, optional)", "2026-03-20", "", "2026-03-20"), text("terms", "Payment terms", "Net 30", "Net 30", "Net 30"),
       area("items", "Items (SKU | description | quantity | unit price)", ITEMS4)] + COMMON + [area("notes", "Notes", "Please confirm receipt of this order by email.", required=False), ACCENT, PAPER_OPT], None, "pdf")
def purchase_order_pdf_generator(p, files_in, limits):
    items = _items4(p["items"])
    t = _doc_totals(p, items)
    d = _date(p["date"], "The order date")
    dl = _date(p["delivery"], "The delivery date") if p["delivery"].strip() else None
    if dl and dl < d:
        raise err("INVALID_DATES", "The delivery date cannot be before the order date.")
    cur = p["currency"].strip()
    rows = [[it["sku"], it["desc"], f"{it['qty']:,.2f}".rstrip("0").rstrip("."), money(it["price"], cur), money(q2(it["qty"] * it["price"]), cur)] for it in items]
    pdf = build_pdf(title="Purchase order", from_block=p["from_block"], to_block=p["vendor"], to_label="Vendor", meta=[("PO no.", p["number"]), ("Date", str(d)), ("Delivery", str(dl or "")), ("Terms", p["terms"])],
                    columns=["SKU", "Description", "Qty", "Unit price", "Amount"], rows=rows, col_widths=[0.15, 0.37, 0.1, 0.17, 0.21], totals_rows=_trows(t, cur, p, [("Order total", money(t["total"], cur))]),
                    sections=[("Ship to", p["ship_to"]), ("Notes", p["notes"])], accent=p["accent"], footer=f"Purchase order {p['number']}", paper=p["paper"])
    return _pdf(p, pdf, f"purchase-order-{fc.ascii_stem(p['number'] + '.pdf', 'po')}.pdf", limits, {"total": money(t["total"], cur), "lineItems": len(items), "units": str(sum((it["qty"] for it in items), Decimal(0)).normalize())})


# ------------------------------------------------------------------ 3
@tool(CAT, "packing-slip-pdf-generator", "documents", "Packing Slip PDF Generator", "ឧបករណ៍បង្កើតបញ្ជីវេចខ្ចប់ PDF",
      "Make a warehouse packing slip with SKU, quantity and optional weight, and no prices, for a shipment.",
      "បង្កើតបញ្ជីវេចខ្ចប់ឃ្លាំងដែលមាន SKU បរិមាណ និងទម្ងន់ជាជម្រើស ដោយគ្មានតម្លៃ សម្រាប់ការដឹកជញ្ជូន។",
      [area("from_block", "Ship from", "Shadow Studio Warehouse\n7 Depot Lane, Phnom Penh"), area("to_block", "Ship to", "Acme Co\n34 River Road, Siem Reap"), text("number", "Packing slip number", "PS-0001", "PS-0001", "PS-0001"), text("order_no", "Order number", "SO-1042", "", "SO-1042"),
       text("date", "Ship date (YYYY-MM-DD)", "2026-03-05", "2026-03-05", "2026-03-05"), text("carrier", "Carrier / tracking", "DHL 1234567890", "", "DHL 1234567890"), area("items", "Items (SKU | description | quantity | weight kg each, optional)", "SKU-100 | Wireless mouse | 10 | 0.12\nSKU-200 | USB-C cable 1m | 25 | 0.05\nSKU-300 | Laptop stand | 5 | 0.9"),
       boolean("show_weight", "Show weight columns", True), area("notes", "Handling notes", "Fragile: keep dry.", required=False), PAPER_OPT], None, "pdf")
def packing_slip_pdf_generator(p, files_in, limits):
    rows, units, wt = [], Decimal(0), Decimal(0)
    for i, ln in enumerate(lines_of(p["items"], cap=300), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 3:
            raise err("INVALID_ITEM", f"Line {i} ('{ln[:40]}') needs: SKU | description | quantity [| weight each].")
        q = D(parts[2], f"The quantity on line {i}")
        w = D(parts[3], f"The weight on line {i}") if len(parts) > 3 and parts[3] else Decimal(0)
        if q <= 0 or w < 0:
            raise err("INVALID_ITEM", f"Line {i} needs a positive quantity and a weight of 0 or more.")
        units += q
        wt += q * w
        qs = f"{q:,.2f}".rstrip("0").rstrip(".")
        rows.append([parts[0], parts[1], qs] + ([f"{w:g}", f"{q2(q * w)}"] if p["show_weight"] else []))
    if not rows:
        raise err("NO_ITEMS", "Please add at least one item.")
    d = _date(p["date"], "The ship date")
    cols = ["SKU", "Description", "Qty"] + (["Kg each", "Kg total"] if p["show_weight"] else [])
    widths = [0.17, 0.43, 0.1, 0.14, 0.16] if p["show_weight"] else [0.2, 0.6, 0.2]
    pdf = build_pdf(title="Packing slip", from_block=p["from_block"], to_block=p["to_block"], to_label="Ship to", meta=[("Slip no.", p["number"]), ("Order", p["order_no"]), ("Ship date", str(d)), ("Carrier", p["carrier"])], columns=cols, rows=rows, col_widths=widths,
                    totals_rows=[("Total units", f"{units:,.2f}".rstrip("0").rstrip("."))] + ([("Total weight", f"{q2(wt)} kg")] if p["show_weight"] else []), sections=[("Handling notes", p["notes"])], accent="#374151", footer=f"Packing slip {p['number']}", paper=p["paper"])
    return _pdf(p, pdf, f"packing-slip-{fc.ascii_stem(p['number'] + '.pdf', 'slip')}.pdf", limits, {"lines": len(rows), "totalUnits": str(units.normalize()), "totalWeightKg": str(q2(wt))})


# ------------------------------------------------------------------ 4
def _abbr(s: str, n: int) -> str:
    a = re.sub(r"[^A-Za-z0-9]", "", s).upper()
    return a[:n] or "X"


def _check(code: str) -> str:
    chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    total = sum((i + 1) * chars.index(c) for i, c in enumerate(re.sub(r"[^0-9A-Z]", "", code)))
    return chars[total % 36]


@tool(CAT, "sku-batch-code-generator", "inventory", "SKU & Batch Code Generator", "ឧបករណ៍បង្កើតកូដ SKU និងកូដឡូត៍",
      "Generate structured SKU, lot or batch codes from a prefix, category, attribute options and a running number, with an optional check character.",
      "បង្កើតកូដ SKU ឡូត៍ ឬបាច់ដែលមានរចនាសម្ព័ន្ធ ពីបុព្វបទ ប្រភេទ ជម្រើសគុណលក្ខណៈ និងលេខរត់ ជាមួយតួអក្សរត្រួតពិនិត្យជាជម្រើស។",
      [sel("kind", "Code type", "sku", [("sku", "SKU (product variants)"), ("lot", "Lot code (date + number)"), ("batch", "Batch code (year + week + number)")]), text("prefix", "Prefix", "SHD", "SHD", "SHD"), text("category", "Category", "T-Shirts", "T-Shirts", "T-Shirts"),
       area("attributes", "Attributes, one per line (Name: option, option)", "Color: Red, Blue\nSize: S, M", required=False), num("start", "First running number", 1, 0, 99999999), num("pad", "Digits in the running number", 4, 1, 8), num("count", "Codes to make (lot and batch)", 5, 1, 500),
       text("date", "Date for lot and batch (YYYY-MM-DD)", "2026-03-01", "2026-03-01", "2026-03-01"), boolean("check", "Add a check character", False)])
def sku_batch_code_generator(p, files_in, limits):
    pre, pad, n = _abbr(p["prefix"], 8), p["pad"], p["start"]
    codes = []
    if p["kind"] == "sku":
        groups = []
        for ln in lines_of(p["attributes"], cap=10):
            name, _, opts = ln.partition(":")
            vals = [v.strip() for v in opts.split(",") if v.strip()]
            if not vals:
                raise err("INVALID_ATTRIBUTE", f"The attribute '{name.strip()[:30]}' needs options after a colon, like Color: Red, Blue.")
            groups.append((name.strip(), vals))
        combos = list(itertools.product(*[g[1] for g in groups])) if groups else [()]
        if len(combos) > 500:
            raise err("TOO_MANY_CODES", f"These options make {len(combos):,} variants. The limit is 500, so remove some options.")
        for i, c in enumerate(combos):
            parts = [pre, _abbr(p["category"], 3)] + [_abbr(v, 3) for v in c] + [str(n + i).zfill(pad)]
            code = "-".join(parts)
            codes.append({"code": code + ("-" + _check(code) if p["check"] else ""), "variant": ", ".join(f"{g[0]}={v}" for g, v in zip(groups, c)) or "(none)"})
    else:
        d = _date(p["date"], "The date")
        iso = d.isocalendar()
        for i in range(p["count"]):
            if p["kind"] == "lot":
                code = f"{pre}-{d:%Y%m%d}-{str(n + i).zfill(pad)}"
            else:
                code = f"{pre}-{d:%y}W{iso[1]:02d}-{str(n + i).zfill(pad)}"
            codes.append({"code": code + ("-" + _check(code) if p["check"] else ""), "variant": str(d)})
    return rep(p, {"answer": f"{len(codes)} codes, first {codes[0]['code']}", "count": len(codes), "first": codes[0]["code"], "last": codes[-1]["code"], "codes": codes}, limits)


# ------------------------------------------------------------------ 5
@tool(CAT, "inventory-reorder-eoq-calculator", "inventory", "Inventory Reorder & EOQ Calculator", "ឧបករណ៍គណនាចំណុចបញ្ជាទិញឡើងវិញ និង EOQ",
      "Find the economic order quantity, safety stock and reorder point from demand, lead time, ordering cost and holding cost.",
      "រកបរិមាណបញ្ជាទិញសេដ្ឋកិច្ច ស្តុកសុវត្ថិភាព និងចំណុចបញ្ជាទិញឡើងវិញ ពីតម្រូវការ រយៈពេលដឹកជូន ថ្លៃបញ្ជា និងថ្លៃរក្សាទុក។",
      [num("demand", "Yearly demand (units)", 12000.0, 1, 1000000000), num("order_cost", "Cost to place one order", 50.0, 0.01, 1000000000), num("holding", "Holding cost per unit per year", 2.4, 0.0001, 1000000000), num("unit_cost", "Unit cost (for total cost, optional)", 10.0, 0, 1000000000),
       num("lead_days", "Lead time (days)", 7, 0, 365), num("daily_sd", "Daily demand variation (std. dev. in units)", 8.0, 0, 1000000), num("service", "Service level (%)", 95.0, 50, 99.99), num("days_year", "Selling days per year", 365, 1, 366)])
def inventory_reorder_eoq_calculator(p, files_in, limits):
    d, s, h = D(p["demand"]), D(p["order_cost"]), D(p["holding"])
    eoq = (2 * d * s / h).sqrt()
    daily = d / D(p["days_year"])
    z = NormalDist().inv_cdf(p["service"] / 100)
    ss = Decimal(str(z)) * D(p["daily_sd"]) * D(p["lead_days"]).sqrt()
    ss = max(ss, Decimal(0))
    rop = daily * D(p["lead_days"]) + ss
    q = eoq.quantize(Decimal(1), rounding="ROUND_HALF_UP")
    orders = d / eoq
    total = d / eoq * s + eoq / 2 * h + d * D(p["unit_cost"])
    return rep(p, {"answer": f"Order {q} units at a time; reorder at {rop.quantize(Decimal(1), rounding='ROUND_CEILING')}", "eoq": str(q2(eoq)), "eoqRounded": str(q), "ordersPerYear": str(q2(orders)), "daysBetweenOrders": str(q2(D(p["days_year"]) / orders)),
                   "dailyDemand": str(q2(daily)), "serviceZ": f"{z:.3f}", "safetyStock": str(q2(ss)), "reorderPoint": str(q2(rop)), "reorderPointRounded": str(rop.quantize(Decimal(1), rounding="ROUND_CEILING")),
                   "orderingCostPerYear": str(q2(orders * s)), "holdingCostPerYear": str(q2(eoq / 2 * h)), "totalYearlyCost": str(q2(total))}, limits)


# ------------------------------------------------------------------ 6
@tool(CAT, "abc-inventory-classifier", "inventory", "ABC Inventory Classifier", "ឧបករណ៍បែងចែកស្តុក ABC",
      "Rank SKUs by yearly value and classify them A, B or C with a Pareto cumulative share.",
      "ដាក់ចំណាត់ថ្នាក់ SKU តាមតម្លៃប្រចាំឆ្នាំ ហើយបែងចែកជា A B ឬ C ជាមួយចំណែកបូកយោងតាម Pareto។",
      [area("rows", "SKUs (sku, unit_cost, annual_qty)", "sku,unit_cost,annual_qty\nP-001,70,10000\nP-002,20,10000\nP-003,6,10000\nP-004,4,10000", required=False), num("a_pct", "Class A covers the first (% of value)", 80.0, 1, 99), num("b_pct", "Classes A+B cover (% of value)", 95.0, 2, 99.9)], CSV_FILES, "json")
def abc_inventory_classifier(p, files_in, limits):
    if p["b_pct"] <= p["a_pct"]:
        raise err("INVALID_THRESHOLDS", "The A+B percentage must be larger than the A percentage.")
    heads, rows = parse_table(_source_text(p, files_in), header=True, min_cols=3, label="SKUs")
    si, ci, qi = _col(heads, "sku", "item", "id", "name"), _col(heads, "unit_cost", "cost", "price"), _col(heads, "annual_qty", "qty", "quantity", "annual_usage", "units")
    items = []
    for n, r in enumerate(rows, 2):
        c, q = D(r[ci], f"The unit cost on row {n}"), D(r[qi], f"The quantity on row {n}")
        if c < 0 or q < 0:
            raise err("INVALID_VALUE", f"Row {n} has a negative number.")
        items.append((str(r[si]).strip(), c, q, c * q))
    total = sum((i[3] for i in items), Decimal(0))
    if total <= 0:
        raise err("NO_VALUE", "The total yearly value is zero, so there is nothing to rank.")
    items.sort(key=lambda x: (-x[3], x[0]))
    cum, out, count = Decimal(0), [], {"A": 0, "B": 0, "C": 0}
    val = {"A": Decimal(0), "B": Decimal(0), "C": Decimal(0)}
    for sku, c, q, v in items:
        before = cum / total * 100
        cls = "A" if before < D(p["a_pct"]) else "B" if before < D(p["b_pct"]) else "C"
        cum += v
        count[cls] += 1
        val[cls] += v
        out.append({"sku": sku, "yearly value": str(q2(v)), "share %": str(q2(v / total * 100)), "cumulative %": str(q2(cum / total * 100)), "class": cls})
    summ = [{"class": k, "SKUs": count[k], "SKU share %": str(q2(D(count[k]) / len(items) * 100)), "value": str(q2(val[k])), "value share %": str(q2(val[k] / total * 100))} for k in "ABC"]
    return rep(p, {"answer": f"{count['A']} A, {count['B']} B and {count['C']} C items", "skus": len(items), "totalYearlyValue": str(q2(total)), "summary": summ, "ranking": out[:1000]}, limits)


# ------------------------------------------------------------------ 7
@tool(CAT, "marketplace-fee-profit-calculator", "pricing", "Marketplace Fee & Profit Calculator", "ឧបករណ៍គណនាថ្លៃសេវា និងប្រាក់ចំណេញទីផ្សារអនឡាញ",
      "Turn price, cost, shipping, platform and payment fees and ad spend into net profit, margin, break-even ROAS and the price for a target margin.",
      "បំលែងតម្លៃ ថ្លៃដើម ការដឹក ថ្លៃសេវាវេទិកា និងការបង់ប្រាក់ និងការចំណាយផ្សាយពាណិជ្ជកម្ម ទៅជាប្រាក់ចំណេញសុទ្ធ ទឹកប្រាក់ ROAS ស្មើទុន និងតម្លៃសម្រាប់ទឹកប្រាក់គោលដៅ។",
      [num("price", "Selling price", 40.0, 0.01, 1000000000), num("cogs", "Product cost (COGS)", 15.0, 0, 1000000000), num("shipping", "Shipping you pay per order", 4.0, 0, 1000000000), num("platform_pct", "Platform fee (%)", 12.0, 0, 100), num("fixed_fee", "Fixed fee per order", 0.3, 0, 1000000000),
       num("payment_pct", "Payment processing (%)", 2.9, 0, 100), num("ads", "Ad spend per order", 5.0, 0, 1000000000), num("target_margin", "Target net margin (%)", 20.0, 0, 90)])
def marketplace_fee_profit_calculator(p, files_in, limits):
    pr = D(p["price"])
    pct = (D(p["platform_pct"]) + D(p["payment_pct"])) / 100
    fees = pr * pct + D(p["fixed_fee"])
    before = pr - fees - D(p["cogs"]) - D(p["shipping"])
    net = before - D(p["ads"])
    tm = D(p["target_margin"]) / 100
    data = {"answer": f"Net profit {q2(net)} per order ({q2(net / pr * 100)}% margin)", "totalFees": str(q2(fees)), "profitBeforeAds": str(q2(before)), "netProfit": str(q2(net)), "netMargin": f"{q2(net / pr * 100)}%", "roiOnCost": f"{q2(net / (D(p['cogs']) + D(p['shipping']) + D(p['ads'])) * 100) if (D(p['cogs']) + D(p['shipping']) + D(p['ads'])) else 0}%"}
    data["breakEvenRoas"] = str(q2(pr / before)) if before > 0 else "not possible: the order loses money before ads"
    if before > 0 and net > 0:
        data["currentRoas"] = str(q2(pr / D(p["ads"]))) if D(p["ads"]) else "no ad spend"
    if 1 - pct - tm > 0:
        data["priceForTargetMargin"] = str(q2((D(p["cogs"]) + D(p["shipping"]) + D(p["fixed_fee"]) + D(p["ads"])) / (1 - pct - tm)))
    else:
        data["priceForTargetMargin"] = "not reachable: fees plus the target margin exceed 100%"
    return rep(p, data, limits)


# ------------------------------------------------------------------ 8
_CARRIERS = {"dhl": ("DHL Express", 5000), "fedex": ("FedEx International", 5000), "ups": ("UPS", 5000), "air": ("Air freight (IATA)", 6000), "usps": ("US domestic (139 in3 per lb)", 5000 * 0.0610237 / 2.2046 * 0 + 5000 * 1.0), "lcl": ("Sea freight LCL (1 m3 = 1,000 kg)", 1000)}
_CARRIERS["usps"] = ("US domestic (166 in3 per lb)", 166 * 16.387064 / 0.45359237)


@tool(CAT, "shipping-dimensional-weight-calculator", "inventory", "Dimensional Weight Calculator", "ឧបករណ៍គណនាទម្ងន់មាឌសម្រាប់ដឹកជញ្ជូន",
      "Compare volumetric and actual weight for DHL, FedEx, UPS, air or sea freight and see the chargeable weight.",
      "ប្រៀបធៀបទម្ងន់មាឌ និងទម្ងន់ពិតសម្រាប់ DHL FedEx UPS ដឹកតាមអាកាស ឬសមុទ្រ ហើយមើលទម្ងន់ដែលត្រូវគិតថ្លៃ។",
      [num("length", "Length", 50.0, 0.1, 100000), num("width", "Width", 40.0, 0.1, 100000), num("height", "Height", 30.0, 0.1, 100000), sel("size_unit", "Size unit", "cm", [("cm", "Centimetres"), ("in", "Inches")]), num("weight", "Actual weight of one piece", 8.5, 0.001, 1000000),
       sel("weight_unit", "Weight unit", "kg", [("kg", "Kilograms"), ("lb", "Pounds")]), num("pieces", "Number of identical pieces", 1, 1, 10000), sel("carrier", "Carrier or mode", "dhl", [(k, v[0]) for k, v in _CARRIERS.items()]),
       boolean("round_half", "Round up to the next 0.5 kg", False)])
def shipping_dimensional_weight_calculator(p, files_in, limits):
    f = Decimal("2.54") if p["size_unit"] == "in" else Decimal(1)
    vol_cm3 = D(p["length"]) * f * D(p["width"]) * f * D(p["height"]) * f
    div = Decimal(str(_CARRIERS[p["carrier"]][1]))
    vol = vol_cm3 / div
    act = D(p["weight"]) * (Decimal("0.45359237") if p["weight_unit"] == "lb" else 1)
    n = p["pieces"]
    vol_t, act_t = vol * n, act * n
    ch = max(vol_t, act_t)
    if p["round_half"]:
        ch = (ch * 2).to_integral_value(rounding="ROUND_CEILING") / 2
    return rep(p, {"answer": f"Chargeable weight {q2(ch)} kg ({'volumetric' if vol_t > act_t else 'actual'} weight is higher)", "carrier": _CARRIERS[p["carrier"]][0], "divisor": f"{div.quantize(Decimal('0.1'))} cm3 per kg", "volumeCm3": str(q2(vol_cm3)), "volumetricWeightKg": str(q2(vol_t)),
                   "actualWeightKg": str(q2(act_t)), "chargeableWeightKg": str(q2(ch)), "chargeableWeightLb": str(q2(ch / Decimal("0.45359237"))), "basis": "volumetric" if vol_t > act_t else "actual"}, limits)


# ------------------------------------------------------------------ 9
_UNITS = {"g": ("mass", 1), "kg": ("mass", 1000), "mg": ("mass", Decimal("0.001")), "oz": ("mass", Decimal("28.349523125")), "lb": ("mass", Decimal("453.59237")),
          "ml": ("vol", 1), "l": ("vol", 1000), "cl": ("vol", 10), "floz": ("vol", Decimal("29.5735295625")), "gal": ("vol", Decimal("3785.411784")), "pcs": ("count", 1), "dozen": ("count", 12)}
_BASE = {"mass": [("g100", "per 100 g", 100), ("kg", "per kg", 1000)], "vol": [("ml100", "per 100 ml", 100), ("l", "per litre", 1000)], "count": [("each", "per piece", 1)]}


@tool(CAT, "unit-price-comparator", "pricing", "Unit Price Comparator", "ឧបករណ៍ប្រៀបធៀបតម្លៃឯកតា",
      "Compare pack sizes and prices by normalising each to a cost per 100 g, kg, 100 ml, litre or piece and find the best value.",
      "ប្រៀបធៀបទំហំកញ្ចប់ និងតម្លៃ ដោយបំលែងនីមួយៗទៅថ្លៃក្នុង ១០០ ក្រាម គីឡូ ១០០ មល លីត្រ ឬមួយដុំ ហើយរកតម្លៃល្អបំផុត។",
      [area("items", "Options (name | price | size | unit [| packs])", "Small jar | 3.50 | 250 | g\nMedium jar | 5.80 | 500 | g\nTwin pack | 9.90 | 400 | g | 3"), sel("per", "Show cost per", "small", [("small", "100 g / 100 ml / piece"), ("large", "kg / litre / piece")])])
def unit_price_comparator(p, files_in, limits):
    rows, dim = [], None
    for i, ln in enumerate(lines_of(p["items"], cap=100), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 4:
            raise err("INVALID_ITEM", f"Line {i} ('{ln[:40]}') needs: name | price | size | unit.")
        u = parts[3].lower().replace(" ", "").replace("fl.oz", "floz").replace("litre", "l").replace("liter", "l").replace("pc", "pcs").replace("pcss", "pcs")
        if u not in _UNITS:
            raise err("UNKNOWN_UNIT", f"Line {i}: the unit '{parts[3][:12]}' is not known. Use g, kg, mg, oz, lb, ml, l, cl, floz, gal, pcs or dozen.")
        d0, mult = _UNITS[u]
        if dim and d0 != dim:
            raise err("MIXED_UNITS", "Weights, volumes and piece counts cannot be compared with each other. Keep one kind per list.")
        dim = d0
        price, size = D(parts[1], f"The price on line {i}"), D(parts[2], f"The size on line {i}")
        packs = D(parts[4], f"The packs on line {i}") if len(parts) > 4 and parts[4] else Decimal(1)
        total = size * D(mult) * packs
        if price <= 0 or total <= 0:
            raise err("INVALID_ITEM", f"Line {i} needs a positive price and size.")
        rows.append((parts[0], price, total))
    if len(rows) < 2:
        raise err("TOO_FEW", "Add at least two options to compare.")
    key, lab, mult = _BASE[dim][0 if p["per"] == "small" else -1]
    res = sorted([{"option": n, "price": str(q2(pr)), "total size": f"{tot.normalize():f}" + (" g" if dim == "mass" else " ml" if dim == "vol" else " pcs"), lab: str(q2(pr / tot * mult)), "_v": pr / tot} for n, pr, tot in rows], key=lambda r: r["_v"])
    best, worst = res[0]["_v"], res[-1]["_v"]
    for r in res:
        r["vs best %"] = str(q2((r["_v"] - best) / best * 100))
        del r["_v"]
    return rep(p, {"answer": f"Best value: {res[0]['option']} ({res[0][lab]} {lab})", "bestOption": res[0]["option"], "worstOption": res[-1]["option"], "potentialSavingVsWorst": f"{q2((worst - best) / worst * 100)}%", "ranking": res}, limits)


# ------------------------------------------------------------------ 10
@tool(CAT, "tiered-bulk-discount-table-generator", "pricing", "Tiered Bulk Discount Table Generator", "ឧបករណ៍បង្កើតតារាងបញ្ចុះតម្លៃតាមបរិមាណ",
      "Build quantity-break pricing tiers and see the price, margin and profit per unit at each tier, with a minimum-margin check.",
      "បង្កើតតារាងតម្លៃតាមបរិមាណ ហើយមើលតម្លៃ ទឹកប្រាក់ និងប្រាក់ចំណេញក្នុងមួយឯកតានៅជួរនីមួយៗ ជាមួយការពិនិត្យទឹកប្រាក់អប្បបរមា។",
      [num("base_price", "Base unit price", 100.0, 0.01, 1000000000), num("unit_cost", "Your unit cost", 60.0, 0, 1000000000), area("tiers", "Tiers (from quantity | discount %)", "1 | 0\n10 | 5\n50 | 10\n200 | 15"), num("min_margin", "Minimum margin you accept (%)", 30.0, 0, 99)])
def tiered_bulk_discount_table_generator(p, files_in, limits):
    tiers = []
    for ln in lines_of(p["tiers"], cap=20):
        a, _, b = ln.partition("|")
        q, dsc = D(a, "A tier quantity"), D(b, "A tier discount")
        if q < 1 or not 0 <= dsc < 100:
            raise err("INVALID_TIER", f"Line '{ln[:30]}' needs a quantity of 1 or more and a discount from 0 up to 99.99.")
        tiers.append((q, dsc))
    if not tiers:
        raise err("NO_TIERS", "Add at least one tier like: 10 | 5")
    tiers.sort()
    if len({t[0] for t in tiers}) != len(tiers):
        raise err("INVALID_TIER", "Two tiers start at the same quantity.")
    if any(tiers[i][1] > tiers[i + 1][1] for i in range(len(tiers) - 1)):
        raise err("INVALID_TIER", "Discounts must not get smaller as the quantity grows.")
    base, cost = D(p["base_price"]), D(p["unit_cost"])
    rows, bad = [], 0
    for i, (q, dsc) in enumerate(tiers):
        pr = q2(base * (100 - dsc) / 100)
        m = (pr - cost) / pr * 100
        ok = m >= D(p["min_margin"])
        bad += 0 if ok else 1
        hi = f"{tiers[i + 1][0] - 1:g}" if i + 1 < len(tiers) else "and up"
        rows.append({"quantity": f"{q:g} - {hi}" if hi != "and up" else f"{q:g} and up", "discount %": f"{dsc:g}", "unit price": str(pr), "profit per unit": str(q2(pr - cost)), "margin %": str(q2(m)), "meets minimum": "yes" if ok else "NO"})
    lowest = min((q2(base * (100 - d) / 100) for _, d in tiers))
    return rep(p, {"answer": f"{len(rows)} tiers, {bad} below the minimum margin", "tiersBelowMinimumMargin": bad, "lowestUnitPrice": str(lowest), "breakEvenPrice": str(q2(cost)), "table": rows}, limits)


# ------------------------------------------------------------------ 11
@tool(CAT, "customer-ltv-cac-payback-calculator", "pricing", "Customer LTV, CAC & Payback Calculator", "ឧបករណ៍គណនា LTV, CAC និងរយៈពេលសងដើម",
      "From revenue per customer, gross margin, churn and acquisition cost, get lifetime value, the LTV to CAC ratio and the payback period.",
      "ពីចំណូលក្នុងមួយអតិថិជន ទឹកប្រាក់ដុល អត្រាចាកចេញ និងថ្លៃទទួលបាន ទទួលបានតម្លៃអតិថិជនពេញមួយជីវិត សមាមាត្រ LTV ទៅ CAC និងរយៈពេលសងដើម។",
      [num("arpu", "Revenue per customer per month", 50.0, 0.01, 1000000000), num("margin", "Gross margin (%)", 80.0, 1, 100), num("churn", "Monthly churn (%)", 5.0, 0.01, 100), num("cac", "Cost to acquire a customer", 200.0, 0, 1000000000)])
def customer_ltv_cac_payback_calculator(p, files_in, limits):
    arpu, gm, ch, cac = D(p["arpu"]), D(p["margin"]) / 100, D(p["churn"]) / 100, D(p["cac"])
    gp = arpu * gm
    life = 1 / ch
    ltv = gp * life
    ratio = ltv / cac if cac else None
    pay = cac / gp
    verdict = "no acquisition cost" if ratio is None else "strong (3 or more)" if ratio >= 3 else "acceptable (1 to 3)" if ratio >= 1 else "losing money per customer"
    return rep(p, {"answer": f"LTV {q2(ltv)}, LTV:CAC {q2(ratio) if ratio is not None else 'n/a'}, payback {q2(pay)} months", "monthlyGrossProfitPerCustomer": str(q2(gp)), "customerLifetimeMonths": str(q2(life)), "ltv": str(q2(ltv)), "ltvToCac": f"{q2(ratio)}" if ratio is not None else "n/a",
                   "paybackMonths": str(q2(pay)), "paybackWithinLifetime": "yes" if pay <= life else "no", "ratioRating": verdict}, limits)


# ------------------------------------------------------------------ 12
@tool(CAT, "subscription-mrr-arr-churn-calculator", "pricing", "Subscription MRR, ARR & Churn Calculator", "ឧបករណ៍គណនា MRR, ARR និងអត្រាចាកចេញនៃការជាវ",
      "Get ending MRR, ARR, net and gross revenue retention and a month-by-month projection from new, expansion, contraction and churned revenue.",
      "ទទួលបាន MRR ចុងក្រោយ ARR ការរក្សាចំណូលសុទ្ធ និងដុល និងការព្យាករណ៍ប្រចាំខែ ពីចំណូលថ្មី ពង្រីក រួញ និងចាកចេញ។",
      [num("start", "MRR at the start of the month", 10000.0, 0.01, 1000000000000), num("new", "New MRR per month", 1500.0, 0, 1000000000000), num("expansion", "Expansion MRR (upgrades)", 500.0, 0, 1000000000000), num("contraction", "Contraction MRR (downgrades)", 200.0, 0, 1000000000000),
       num("churned", "Churned MRR", 300.0, 0, 1000000000000), num("months", "Months to project", 12, 1, 60)])
def subscription_mrr_arr_churn_calculator(p, files_in, limits):
    s, new, ex, co, chn = D(p["start"]), D(p["new"]), D(p["expansion"]), D(p["contraction"]), D(p["churned"])
    if co + chn > s + ex:
        raise err("INVALID_INPUT", "Contraction plus churn cannot be larger than the starting MRR plus expansion.")
    end = s + new + ex - co - chn
    nrr, grr = (s + ex - co - chn) / s * 100, (s - co - chn) / s * 100
    er, cr, hr = ex / s, co / s, chn / s
    rows, m = [], s
    for i in range(1, p["months"] + 1):
        m = m + new + m * er - m * cr - m * hr
        rows.append({"month": i, "MRR": str(q2(m)), "ARR": str(q2(m * 12))})
    return rep(p, {"answer": f"Ending MRR {q2(end)}, ARR {q2(end * 12)}, NRR {q2(nrr)}%", "endingMrr": str(q2(end)), "endingArr": str(q2(end * 12)), "netNewMrr": str(q2(end - s)), "netRevenueRetention": f"{q2(nrr)}%", "grossRevenueRetention": f"{q2(grr)}%", "monthlyRevenueChurn": f"{q2(chn / s * 100)}%",
                   "monthlyGrowth": f"{q2((end - s) / s * 100)}%", "projection": rows}, limits)


# ------------------------------------------------------------------ 13
@tool(CAT, "shopping-budget-split-planner", "pricing", "Shopping Budget & Split Planner", "ឧបករណ៍រៀបចំថវិកាទិញទំនិញ និងបែងចែក",
      "Add up a shopping list with tax and shipping, see the budget left, and split the cost by category and by person.",
      "បូកបញ្ជីទិញទំនិញជាមួយពន្ធ និងថ្លៃដឹក មើលថវិកាដែលនៅសល់ ហើយបែងចែកតម្លៃតាមប្រភេទ និងតាមបុគ្គល។",
      [area("items", "Items (name | price | quantity | category | person, optional)", "Laptop bag | 45 | 1 | Work | Dara\nNotebooks | 3.5 | 4 | Work | Dara\nDesk lamp | 28 | 1 | Home | Maly\nCoffee beans | 12 | 2 | Food | Maly"), text("currency", "Currency symbol or code", "$", "$", "$"),
       num("tax", "Tax rate (%)", 10.0, 0, 100), num("shipping", "Shipping or fees (shared by value)", 8.0, 0, 1000000000), num("budget", "Budget", 200.0, 0, 1000000000000)])
def shopping_budget_split_planner(p, files_in, limits):
    items = []
    for i, ln in enumerate(lines_of(p["items"], cap=300), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 3:
            raise err("INVALID_ITEM", f"Line {i} ('{ln[:40]}') needs: name | price | quantity.")
        items.append({"name": parts[0], "val": D(parts[1], f"The price on line {i}") * D(parts[2], f"The quantity on line {i}"), "cat": (parts[3] if len(parts) > 3 and parts[3] else "General"), "who": (parts[4] if len(parts) > 4 and parts[4] else "Shared")})
    if not items:
        raise err("NO_ITEMS", "Please add at least one item.")
    sub = sum((i["val"] for i in items), Decimal(0))
    tax = q2(sub * D(p["tax"]) / 100)
    ship = q2(D(p["shipping"]))
    total = sub + tax + ship
    cur = p["currency"].strip()

    def share(key):
        acc = {}
        for it in items:
            w = it["val"] / sub if sub else Decimal(0)
            acc[it[key]] = acc.get(it[key], Decimal(0)) + it["val"] + tax * w + ship * w
        return [{key if key == "cat" else "person": k, "total": str(q2(v)), "share %": str(q2(v / total * 100)) if total else "0.00"} for k, v in sorted(acc.items(), key=lambda kv: -kv[1])]
    left = D(p["budget"]) - total
    return rep(p, {"answer": f"Total {money(total, cur)}; {money(abs(left), cur)} {'left in the budget' if left >= 0 else 'over budget'}", "subtotal": str(q2(sub)), "tax": str(tax), "shipping": str(ship), "total": str(q2(total)), "budget": str(q2(D(p["budget"]))), "budgetLeft": str(q2(left)),
                   "status": "within budget" if left >= 0 else "over budget", "byCategory": share("cat"), "byPerson": share("who")}, limits)


# ------------------------------------------------------------------ 14
@tool(CAT, "warranty-return-policy-generator", "documents", "Warranty & Return Policy Generator", "ឧបករណ៍បង្កើតគោលការណ៍ធានា និងប្រគល់ទំនិញ",
      "Write a clear return, refund and warranty policy for your online shop as Markdown or HTML, ready to paste into your site.",
      "សរសេរគោលការណ៍ប្រគល់ សងប្រាក់ និងការធានាច្បាស់លាស់សម្រាប់ហាងអនឡាញរបស់អ្នក ជា Markdown ឬ HTML ដើម្បីបិទភ្ជាប់ក្នុងគេហទំព័រ។",
      [text("store", "Store name", "Shadow Shop", "Shadow Shop", "Shadow Shop"), text("email", "Support email", "support@shadow.example", "support@shadow.example", "support@shadow.example"), num("return_days", "Return window (days)", 30, 0, 365), num("warranty_months", "Warranty (months, 0 = none)", 12, 0, 120),
       num("restock_pct", "Restocking fee (%)", 0.0, 0, 50), sel("shipping", "Who pays return shipping", "customer", [("customer", "The customer"), ("store", "The store"), ("defect", "The store only if the item is faulty")]), sel("refund", "Refund method", "original", [("original", "To the original payment method"), ("credit", "As store credit"), ("both", "Customer chooses")]),
       num("refund_days", "Refund processed within (days)", 7, 1, 90), area("exclusions", "Items that cannot be returned (one per line)", "Gift cards\nDigital downloads\nItems made to order", required=False), sel("format", "Format", "md", [("md", "Markdown"), ("html", "HTML")])], None, "md|html")
def warranty_return_policy_generator(p, files_in, limits):
    st, em = p["store"].strip() or "Our store", p["email"].strip()
    rd, wm = p["return_days"], p["warranty_months"]
    ship = {"customer": "You pay the cost of return shipping.", "store": f"{st} pays the cost of return shipping.", "defect": f"{st} pays return shipping if the item is faulty or we sent the wrong item. Otherwise you pay."}[p["shipping"]]
    refund = {"original": "Refunds go back to the original payment method.", "credit": "Refunds are issued as store credit.", "both": "You can choose a refund to the original payment method or store credit."}[p["refund"]]
    ex = lines_of(p["exclusions"], cap=30)
    secs = [("Returns", [f"You can return most items within {rd} days of delivery for a refund or exchange." if rd else "Because of the nature of our products, we do not accept returns unless an item is faulty or wrong.",
                         "To qualify, the item must be unused, in its original packaging and have proof of purchase."] if rd else ["We do not accept change-of-mind returns. If an item is faulty or wrong, contact us."]),
            ("How to return an item", [f"Email {em} with your order number and the reason for the return.", "We reply with return instructions and an address.", ship]),
            ("Refunds", [refund, f"Once we receive and check your return, we process the refund within {p['refund_days']} days." + (f" A restocking fee of {p['restock_pct']:g}% is deducted from change-of-mind returns." if p["restock_pct"] else ""),
                         "Original shipping charges are not refunded unless the item was faulty or wrong."])]
    if ex:
        secs.append(("Items we cannot take back", ["- " + e for e in ex]))
    secs.append(("Warranty", [f"Items are covered against manufacturing defects for {wm} months from the delivery date. If a covered item fails, we repair, replace or refund it." if wm else "Items are sold without a separate store warranty. Your legal rights are not affected.",
                              "The warranty does not cover damage from misuse, accidents, wear and tear or repairs by anyone else."] if wm else ["Items are sold without a separate store warranty. Your legal rights are not affected."]))
    secs.append(("Contact us", [f"Questions about a return or warranty claim? Email {em}."]))
    if p["format"] == "md":
        out = f"# Return, Refund & Warranty Policy\n\n**{st}**\n\n" + "\n\n".join(f"## {h}\n\n" + "\n\n".join(x if x.startswith("- ") else x for x in body).replace("\n\n- ", "\n- ") for h, body in secs) + "\n"
        return binary(p, out.encode(), "return-warranty-policy.md", "text/markdown", limits, {"format": "markdown", "returnWindowDays": rd, "warrantyMonths": wm})
    parts = [f"<h1>Return, Refund &amp; Warranty Policy</h1>\n<p><strong>{_html.escape(st)}</strong></p>"]
    for h, body in secs:
        lis = [x[2:] for x in body if x.startswith("- ")]
        ps = [x for x in body if not x.startswith("- ")]
        parts.append(f"<h2>{_html.escape(h)}</h2>" + "".join(f"<p>{_html.escape(x)}</p>" for x in ps) + ("<ul>" + "".join(f"<li>{_html.escape(x)}</li>" for x in lis) + "</ul>" if lis else ""))
    return binary(p, ("\n".join(parts) + "\n").encode(), "return-warranty-policy.html", "text/html", limits, {"format": "html", "returnWindowDays": rd, "warrantyMonths": wm})


# ================================================================== top-up: tools 15-20
@tool(CAT, "proforma-invoice-pdf-generator", "documents", "Proforma Invoice PDF Generator", "ឧបករណ៍បង្កើតវិក្កយបត្រ Proforma PDF",
      "Make a PDF proforma invoice for customs, advance payment or approval, marked clearly as not a tax invoice, with Incoterms and validity.",
      "បង្កើតវិក្កយបត្រ Proforma PDF សម្រាប់គយ ការបង់មុន ឬការអនុម័ត ដែលសម្គាល់ច្បាស់ថាមិនមែនវិក្កយបត្រពន្ធ ជាមួយ Incoterms និងសុពលភាព។",
      [area("from_block", "Seller", "Shadow Studio\n12 Main Street, Phnom Penh\nhello@shadow.example"), area("to_block", "Buyer", "Acme Co\n34 River Road, Siem Reap"), text("number", "Proforma number", "PF-0001", "PF-0001", "PF-0001"),
       text("date", "Date (YYYY-MM-DD)", "2026-03-01", "2026-03-01", "2026-03-01"), num("valid_days", "Valid for (days)", 14, 1, 365), sel("incoterm", "Delivery terms (Incoterm)", "FOB", [("", "None"), ("EXW", "EXW"), ("FOB", "FOB"), ("CIF", "CIF"), ("DAP", "DAP"), ("DDP", "DDP")]),
       text("origin", "Country of origin (optional)", "Cambodia", "", "Cambodia"), area("items", "Items (description | quantity | unit price)", "Silk scarf | 100 | 12.50\nHandmade basket | 40 | 8")] + COMMON + [ACCENT, PAPER_OPT], None, "pdf")
def proforma_invoice_pdf_generator(p, files_in, limits):
    items = parse_items(p["items"])
    t = _doc_totals(p, items)
    d = _date(p["date"], "The date")
    until = d + dt.timedelta(days=p["valid_days"])
    cur = p["currency"].strip()
    pdf = build_pdf(title="Proforma invoice", from_block=p["from_block"], to_block=p["to_block"], to_label="Buyer", meta=[("Proforma no.", p["number"]), ("Date", str(d)), ("Valid until", str(until)), ("Incoterm", p["incoterm"]), ("Origin", p["origin"])],
                    columns=["Description", "Qty", "Unit price", "Amount"], rows=[[it["desc"], f"{it['qty']:,.2f}".rstrip("0").rstrip("."), money(it["price"], cur), money(q2(it["qty"] * it["price"]), cur)] for it in items], col_widths=[0.52, 0.12, 0.17, 0.19],
                    totals_rows=_trows(t, cur, p, [("Total", money(t["total"], cur))]), sections=[("Notice", "This is a proforma invoice. It is not a tax invoice and not a request for payment unless agreed.")], accent=p["accent"], footer=f"Proforma invoice {p['number']}", paper=p["paper"])
    return _pdf(p, pdf, f"proforma-{fc.ascii_stem(p['number'] + '.pdf', 'proforma')}.pdf", limits, {"total": money(t["total"], cur), "validUntil": str(until), "lineItems": len(items)})


@tool(CAT, "delivery-note-challan-pdf-generator", "documents", "Delivery Note / Challan PDF Generator", "ឧបករណ៍បង្កើតលិខិតដឹកជូន / Challan PDF",
      "Make a delivery note (challan) with vehicle and driver details, quantities and a signature box for the person who receives the goods.",
      "បង្កើតលិខិតដឹកជូន (challan) ជាមួយព័ត៌មានយានយន្ត និងអ្នកបើក បរិមាណ និងប្រអប់ហត្ថលេខាសម្រាប់អ្នកទទួលទំនិញ។",
      [area("from_block", "Delivered by", "Shadow Studio Warehouse\n7 Depot Lane, Phnom Penh"), area("to_block", "Delivered to", "Acme Co\n34 River Road, Siem Reap"), text("number", "Delivery note number", "DN-0001", "DN-0001", "DN-0001"), text("order_no", "Order or PO reference", "PO-7781", "", "PO-7781"),
       text("date", "Date (YYYY-MM-DD)", "2026-03-05", "2026-03-05", "2026-03-05"), text("vehicle", "Vehicle number", "2A-1234", "", "2A-1234"), text("driver", "Driver name", "Sok Heng", "", "Sok Heng"),
       area("items", "Items (description | quantity | unit)", "Cement bags | 120 | bag\nSteel rods 12mm | 40 | piece\nSand | 6 | m3"), area("notes", "Remarks", "Goods received in good condition unless noted below.", required=False), PAPER_OPT], None, "pdf")
def delivery_note_challan_pdf_generator(p, files_in, limits):
    rows, units = [], Decimal(0)
    for i, ln in enumerate(lines_of(p["items"], cap=300), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 2:
            raise err("INVALID_ITEM", f"Line {i} ('{ln[:40]}') needs: description | quantity [| unit].")
        q = D(parts[1], f"The quantity on line {i}")
        if q <= 0:
            raise err("INVALID_ITEM", f"Line {i} needs a quantity above zero.")
        units += q
        rows.append([str(len(rows) + 1) + ". " + parts[0], f"{q:,.2f}".rstrip("0").rstrip("."), parts[2] if len(parts) > 2 else "", ""])
    if not rows:
        raise err("NO_ITEMS", "Please add at least one item.")
    d = _date(p["date"], "The date")
    pdf = build_pdf(title="Delivery note", from_block=p["from_block"], to_block=p["to_block"], to_label="Delivered to", meta=[("Note no.", p["number"]), ("Date", str(d)), ("Order", p["order_no"]), ("Vehicle", p["vehicle"]), ("Driver", p["driver"])],
                    columns=["Description", "Qty", "Unit", "Checked"], rows=rows, col_widths=[0.55, 0.13, 0.17, 0.15], totals_rows=[("Total quantity", f"{units:,.2f}".rstrip("0").rstrip("."))],
                    sections=[("Remarks", p["notes"]), ("Received by", "Name: ____________________    Signature: ____________________    Date: ____________")], accent="#374151", footer=f"Delivery note {p['number']}", paper=p["paper"])
    return _pdf(p, pdf, f"delivery-note-{fc.ascii_stem(p['number'] + '.pdf', 'delivery')}.pdf", limits, {"lines": len(rows), "totalQuantity": str(units.normalize())})


@tool(CAT, "safety-stock-service-level-calculator", "inventory", "Safety Stock & Service Level Calculator", "ឧបករណ៍គណនាស្តុកសុវត្ថិភាព និងកម្រិតសេវា",
      "Find the safety stock and reorder point needed for a service level, using demand variation and lead time variation together.",
      "រកស្តុកសុវត្ថិភាព និងចំណុចបញ្ជាទិញឡើងវិញដែលត្រូវការសម្រាប់កម្រិតសេវា ដោយប្រើការប្រែប្រួលតម្រូវការ និងរយៈពេលដឹកជូនរួមគ្នា។",
      [num("daily_demand", "Average daily demand (units)", 100.0, 0.0001, 1000000000), num("demand_sd", "Daily demand std. deviation", 20.0, 0, 1000000000), num("lead_days", "Average lead time (days)", 9.0, 0.0001, 3650), num("lead_sd", "Lead time std. deviation (days)", 2.0, 0, 3650),
       num("service", "Target service level (%)", 97.5, 50, 99.99)])
def safety_stock_service_level_calculator(p, files_in, limits):
    d, sd, lt, lsd = p["daily_demand"], p["demand_sd"], p["lead_days"], p["lead_sd"]
    z = NormalDist().inv_cdf(p["service"] / 100)
    sigma = math.sqrt(lt * sd * sd + d * d * lsd * lsd)
    ss = max(0.0, z * sigma)
    rop = d * lt + ss
    rows = []
    for s_ in (90, 95, 97.5, 99, 99.9):
        zz = NormalDist().inv_cdf(s_ / 100)
        rows.append({"serviceLevel": f"{s_}%", "z": f"{zz:.3f}", "safetyStock": f"{max(0.0, zz * sigma):.1f}"})
    return rep(p, {"answer": f"Keep {math.ceil(ss)} units of safety stock; reorder at {math.ceil(rop)} units", "zScore": f"{z:.3f}", "combinedStdDev": f"{sigma:.2f}", "safetyStock": f"{ss:.2f}", "safetyStockRounded": math.ceil(ss), "demandDuringLeadTime": f"{d * lt:.2f}", "reorderPoint": f"{rop:.2f}", "reorderPointRounded": math.ceil(rop),
                   "daysOfSafetyStock": f"{ss / d:.2f}", "comparison": rows}, limits)


@tool(CAT, "dropshipping-landed-cost-calculator", "pricing", "Dropshipping Landed Cost Calculator", "ឧបករណ៍គណនាថ្លៃដើមដល់ដៃសម្រាប់ Dropshipping",
      "Add product, shipping, duty, tax, payment fees, ads and returns to find your true cost per order, profit, margin and break-even price.",
      "បូកថ្លៃទំនិញ ដឹកជញ្ជូន ពន្ធគយ ពន្ធ ថ្លៃទូទាត់ ការផ្សាយពាណិជ្ជកម្ម និងការប្រគល់មកវិញ ដើម្បីរកថ្លៃដើមពិតក្នុងមួយការបញ្ជាទិញ ប្រាក់ចំណេញ រឹម និងតម្លៃស្មើទុន។",
      [num("price", "Selling price", 39.9, 0.01, 1000000000), num("product", "Product cost from supplier", 11.0, 0, 1000000000), num("shipping", "Shipping cost per order", 4.5, 0, 1000000000), num("duty", "Import duty (% of product + shipping)", 5.0, 0, 100),
       num("tax", "Import VAT / GST (% on goods + shipping + duty)", 0.0, 0, 100), num("fee_pct", "Payment fee (%)", 2.9, 0, 100), num("fee_fixed", "Payment fee fixed amount", 0.3, 0, 1000), num("ads", "Advertising cost per order", 9.0, 0, 1000000000), num("returns", "Return rate (%)", 6.0, 0, 100)])
def dropshipping_landed_cost_calculator(p, files_in, limits):
    price, prod, ship = D(p["price"]), D(p["product"]), D(p["shipping"])
    duty = (prod + ship) * D(p["duty"]) / 100
    vat = (prod + ship + duty) * D(p["tax"]) / 100
    landed = prod + ship + duty + vat
    fee = price * D(p["fee_pct"]) / 100 + D(p["fee_fixed"])
    ret = D(p["returns"]) / 100
    ret_loss = ret * (price * D(p["fee_pct"]) / 100 + ship)
    cost = landed + fee + D(p["ads"]) + ret_loss
    revenue = price * (1 - ret)
    profit = revenue - cost
    margin = profit / price * 100
    fp = D(p["fee_pct"]) / 100
    k = 1 - fp - ret - ret * fp
    be = (landed + D(p["fee_fixed"]) + D(p["ads"]) + ret * ship) / k if k > 0 else None
    return rep(p, {"answer": f"Profit {q2(profit)} per order ({q2(margin)}% margin)", "landedCost": str(q2(landed)), "duty": str(q2(duty)), "importTax": str(q2(vat)), "paymentFee": str(q2(fee)), "returnLoss": str(q2(ret_loss)), "totalCostPerOrder": str(q2(cost)), "expectedRevenue": str(q2(revenue)),
                   "profitPerOrder": str(q2(profit)), "marginPercent": str(q2(margin)), "roas": str(q2(price / D(p["ads"]))) if D(p["ads"]) else "n/a", "breakEvenPrice": str(q2(be)) if be else "n/a", "verdict": "profitable" if profit > 0 else "losing money"}, limits)


@tool(CAT, "bundle-pricing-margin-calculator", "pricing", "Bundle Pricing & Margin Calculator", "ឧបករណ៍គណនាតម្លៃកញ្ចប់ និងរឹមប្រាក់ចំណេញ",
      "Price a bundle from the separate products: see the discounted price, the customer's saving, your margin, and the lowest safe discount.",
      "កំណត់តម្លៃកញ្ចប់ពីផលិតផលដាច់ដោយឡែក៖ មើលតម្លៃបញ្ចុះ ការសន្សំរបស់អតិថិជន រឹមរបស់អ្នក និងការបញ្ចុះតម្លៃទាបបំផុតដែលសុវត្ថិភាព។",
      [area("items", "Products (name | price | cost)", "T-shirt | 25 | 9\nCap | 15 | 4\nTote bag | 12 | 3.5"), num("discount", "Bundle discount (%)", 15.0, 0, 90), num("min_margin", "Smallest margin you accept (%)", 30.0, 0, 99)])
def bundle_pricing_margin_calculator(p, files_in, limits):
    items = _pairs3(p["items"])
    full = sum((a for _, a, _ in items), Decimal(0))
    cost = sum((c for _, _, c in items), Decimal(0))
    price = q2(full * (1 - D(p["discount"]) / 100))
    profit = price - cost
    margin = profit / price * 100 if price else Decimal(0)
    full_margin = (full - cost) / full * 100 if full else Decimal(0)
    max_disc = (1 - cost / (1 - D(p["min_margin"]) / 100) / full) * 100 if full else Decimal(0)
    return rep(p, {"answer": f"Sell the bundle at {price} (saves the customer {q2(full - price)}); margin {q2(margin)}%", "separatePrice": str(q2(full)), "bundlePrice": str(price), "customerSaves": str(q2(full - price)), "totalCost": str(q2(cost)), "profit": str(q2(profit)), "bundleMargin": f"{q2(margin)}%", "separateMargin": f"{q2(full_margin)}%",
                   "largestDiscountForMinMargin": f"{max(Decimal(0), q2(max_disc))}%", "meetsMinMargin": "yes" if margin >= D(p["min_margin"]) else "no", "items": len(items)}, limits)


def _pairs3(raw):
    out = []
    for i, ln in enumerate(lines_of(raw, cap=50), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 3:
            raise err("INVALID_ITEM", f"Line {i} ('{ln[:40]}') needs: name | price | cost.")
        a, c = D(parts[1], f"The price on line {i}"), D(parts[2], f"The cost on line {i}")
        if a <= 0 or c < 0:
            raise err("INVALID_ITEM", f"Line {i} needs a price above zero and a cost of 0 or more.")
        out.append((parts[0], a, c))
    if len(out) < 2:
        raise err("NOT_ENOUGH_DATA", "A bundle needs at least 2 products.")
    return out


@tool(CAT, "customer-churn-cohort-retention-calculator", "pricing", "Customer Churn & Cohort Retention Calculator", "ឧបករណ៍គណនាអត្រាចាកចេញ និងការរក្សាអតិថិជនតាមក្រុម",
      "Paste how many customers each cohort still has each month to get a retention table, churn per month and the average retention curve.",
      "បិទភ្ជាប់ចំនួនអតិថិជនដែលនៅសល់ក្នុងក្រុមនីមួយៗរៀងរាល់ខែ ដើម្បីបានតារាងរក្សាអតិថិជន អត្រាចាកចេញក្នុងមួយខែ និងខ្សែកោងមធ្យម។",
      [area("cohorts", "Cohorts (name, customers in month 0, month 1, month 2...)", "Jan,100,82,71,65\nFeb,120,95,84\nMar,90,70"), boolean("table", "Include the full table", True)])
def customer_churn_cohort_retention_calculator(p, files_in, limits):
    rows = []
    for i, ln in enumerate(lines_of(p["cohorts"], cap=60), 1):
        parts = [x.strip() for x in re.split(r"[,;\t|]", ln)]
        if len(parts) < 3:
            raise err("INVALID_COHORT", f"Line {i} ('{ln[:40]}') needs a name and at least 2 numbers.")
        nums = [D(x, f"Cohort '{parts[0]}'") for x in parts[1:]]
        if nums[0] <= 0 or any(n < 0 for n in nums) or any(b > a for a, b in zip(nums, nums[1:])):
            raise err("INVALID_COHORT", f"Cohort '{parts[0]}': numbers must be positive and may only go down from month to month.")
        rows.append((parts[0], nums))
    if not rows:
        raise err("EMPTY_INPUT", "Please add at least one cohort.")
    width = max(len(n) for _, n in rows)
    curve = []
    for m in range(width):
        have = [(n[m], n[0]) for _, n in rows if len(n) > m]
        curve.append(sum(a for a, _ in have) / sum(b for _, b in have) * 100)
    table = [{"cohort": nm, **{f"month {m}": f"{(v / n[0] * 100).quantize(TWO)}%" for m, v in enumerate(n)}} for nm, n in rows] if p["table"] else []
    m1 = curve[1] if width > 1 else None
    return rep(p, {"answer": f"Month 1 retention {m1:.1f}%" if m1 is not None else "Not enough months", "cohorts": len(rows), "monthsTracked": width - 1, "averageRetention": [{"month": m, "retention": f"{c:.2f}%"} for m, c in enumerate(curve)], "month1Churn": f"{100 - m1:.2f}%" if m1 is not None else "n/a",
                   "latestMonthChurn": f"{(1 - curve[-1] / curve[-2]) * 100:.2f}%" if width > 2 else "n/a", "retentionTable": table}, limits)
