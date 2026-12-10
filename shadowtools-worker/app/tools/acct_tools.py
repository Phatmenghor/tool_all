"""Category 20: Accounting & Invoicing Tools (cat_accounting). 14 tools on reportlab, openpyxl and Decimal; no network access."""
from __future__ import annotations

import csv
import datetime as dt
import difflib
import io
import json
import re
from collections import defaultdict
from decimal import Decimal

from . import file_common as fc
from . import xkit
from .chart_common import parse_table
from .doc_common import D, PAPER, PDF_LIMITS, TWO, amount_words, build_pdf, money, parse_items, q2, totals
from .xkit import area, binary, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "acct"
xkit.group_limits(CAT, {
    "documents": PDF_LIMITS,
    "reports": "Paste or upload up to 5,000 rows of CSV (or JSON). Dates must be YYYY-MM-DD. The tool reads only your data and never connects to a bank or an accounting system.",
    "calc": "Numbers are limited to sensible ranges and results are rounded to cents. These are planning aids, not tax or legal advice: check local rules and your own contracts.",
})
CSV_FILES = xkit.files_spec("CSV file (or paste the rows below)", [".csv", ".txt", ".tsv", ".json"], 0, 1)
ITEMS_EX = "Website design | 1 | 1200\nHosting (12 months) | 12 | 15\nDomain name | 1 | 20"
PAPER_OPT = xkit.sel("paper", "Paper size", "A4", [("A4", "A4"), ("LETTER", "US Letter")])
ACCENT = xkit.text("accent", "Accent colour", "#2563EB", "#2563EB", "#2563EB")


def _date(s: str, label: str) -> dt.date:
    try:
        return dt.date.fromisoformat(s.strip())
    except ValueError:
        raise err("INVALID_DATE", f"{label} must be a real date like 2026-03-31.") from None


def _pdf(p, data, name, limits, meta):
    return binary(p, data, name, "application/pdf", limits, meta)


def _doc_totals(p, items):
    return totals(items, D(p["tax"], "Tax"), p["discount_kind"], D(p["discount"], "The discount"), D(p["shipping"], "Shipping"))


def _tbl(items, cur):
    return [[str(i + 1) + ". " + it["desc"], f"{it['qty']:,.2f}".rstrip("0").rstrip("."), money(it["price"], cur), money(q2(it["qty"] * it["price"]), cur)] for i, it in enumerate(items)]


def _trows(t, cur, p, extra=()):
    rows = [("Subtotal", money(t["subtotal"], cur))]
    if t["discount"]:
        rows.append(("Discount", "-" + money(t["discount"], cur)))
    if t["tax"] or D(p["tax"]):
        rows.append((f"Tax ({D(p['tax']):g}%)" if D(p["tax"]) else "Tax", money(t["tax"], cur)))
    if t["shipping"]:
        rows.append(("Shipping", money(t["shipping"], cur)))
    rows += list(extra)
    return rows


COMMON = [xkit.text("currency", "Currency symbol or code", "$", "$", "$"), xkit.num("tax", "Tax rate (%)", 10.0, 0, 100), xkit.sel("discount_kind", "Discount type", "percent", [("percent", "Percent"), ("amount", "Fixed amount")]),
          xkit.num("discount", "Discount", 0.0, 0, 1000000000), xkit.num("shipping", "Shipping or fees", 0.0, 0, 1000000000)]


# ------------------------------------------------------------------ 1
@tool(CAT, "pdf-invoice-generator", "documents", "PDF Invoice Generator", "ឧបករណ៍បង្កើតវិក្កយបត្រ PDF",
      "Make a branded PDF invoice with line items, tax, discount, currency, payment terms and notes.",
      "បង្កើតវិក្កយបត្រ PDF ដែលមានម៉ាក ជាមួយទំនិញ ពន្ធ ការបញ្ចុះតម្លៃ រូបិយប័ណ្ណ លក្ខខណ្ឌទូទាត់ និងកំណត់ចំណាំ។",
      [area("from_block", "Your business (name, address, contact)", "Shadow Studio\n12 Main Street, Phnom Penh\nhello@shadow.example"), area("to_block", "Bill to", "Acme Co\n34 River Road, Siem Reap"), text("number", "Invoice number", "INV-0001", "INV-0001", "INV-0001"),
       text("date", "Invoice date (YYYY-MM-DD)", "2026-03-01", "2026-03-01", "2026-03-01"), num("terms", "Payment due in (days)", 30, 0, 365), area("items", "Items (description | quantity | unit price)", ITEMS_EX)] + COMMON
      + [area("notes", "Notes or payment details", "Bank: Example Bank, account 123-456-789\nThank you for your business.", required=False), ACCENT, PAPER_OPT], None, "pdf")
def pdf_invoice_generator(p, files_in, limits):
    items = parse_items(p["items"])
    t = _doc_totals(p, items)
    d = _date(p["date"], "The invoice date")
    due = d + dt.timedelta(days=p["terms"])
    cur = p["currency"].strip()
    pdf = build_pdf(title="Invoice", from_block=p["from_block"], to_block=p["to_block"], meta=[("Invoice no.", p["number"]), ("Date", str(d)), ("Due", str(due)), ("Terms", f"Net {p['terms']}" if p["terms"] else "Due on receipt")],
                    columns=["Description", "Qty", "Unit price", "Amount"], rows=_tbl(items, cur), col_widths=[0.52, 0.12, 0.17, 0.19], totals_rows=_trows(t, cur, p, [("Total due", money(t["total"], cur))]),
                    sections=[("Notes", p["notes"])], accent=p["accent"], footer=f"Invoice {p['number']}", paper=p["paper"])
    return _pdf(p, pdf, f"invoice-{fc.ascii_stem(p['number'] + '.pdf', 'invoice')}.pdf", limits, {"total": money(t["total"], cur), "subtotal": str(t["subtotal"]), "tax": str(t["tax"]), "dueDate": str(due), "lineItems": len(items)})


# ------------------------------------------------------------------ 2
@tool(CAT, "pdf-receipt-generator", "documents", "PDF Receipt Generator", "ឧបករណ៍បង្កើតបង្កាន់ដៃ PDF",
      "Make a clean PDF payment receipt with a receipt number, the payer, the payment method and an itemised breakdown.",
      "បង្កើតបង្កាន់ដៃទូទាត់ PDF ស្អាត ជាមួយលេខបង្កាន់ដៃ អ្នកបង់ វិធីបង់ប្រាក់ និងការបំបែកតាមមុខទំនិញ។",
      [area("from_block", "Received by (your business)", "Shadow Studio\n12 Main Street, Phnom Penh"), text("payer", "Received from", "Acme Co", "Payer", "Acme Co"), text("number", "Receipt number", "RC-0001", "RC-0001", "RC-0001"),
       text("date", "Payment date (YYYY-MM-DD)", "2026-03-05", "2026-03-05", "2026-03-05"), sel("method", "Payment method", "bank", [("cash", "Cash"), ("bank", "Bank transfer"), ("card", "Card"), ("mobile", "Mobile wallet"), ("cheque", "Cheque")]),
       text("reference", "Payment reference (optional)", "TRX 884211", "", "TRX 884211"), area("items", "Items paid for (description | quantity | unit price)", ITEMS_EX)] + COMMON + [ACCENT, PAPER_OPT], None, "pdf")
def pdf_receipt_generator(p, files_in, limits):
    items = parse_items(p["items"])
    t = _doc_totals(p, items)
    d = _date(p["date"], "The payment date")
    cur = p["currency"].strip()
    pdf = build_pdf(title="Receipt", from_block=p["from_block"], to_block=p["payer"], to_label="Received from", meta=[("Receipt no.", p["number"]), ("Date", str(d)), ("Method", p["method"].capitalize()), ("Reference", p["reference"])],
                    columns=["Description", "Qty", "Unit price", "Amount"], rows=_tbl(items, cur), col_widths=[0.52, 0.12, 0.17, 0.19], totals_rows=_trows(t, cur, p, [("Amount paid", money(t["total"], cur))]),
                    sections=[("Amount in words", amount_words(t["total"])), ("Status", "PAID IN FULL")], accent=p["accent"], footer=f"Receipt {p['number']}", paper=p["paper"])
    return _pdf(p, pdf, f"receipt-{fc.ascii_stem(p['number'] + '.pdf', 'receipt')}.pdf", limits, {"amountPaid": money(t["total"], cur), "method": p["method"], "lineItems": len(items)})


# ------------------------------------------------------------------ 3
@tool(CAT, "credit-note-pdf-generator", "documents", "Credit Note PDF Generator", "ឧបករណ៍បង្កើតលិខិតឥណទាន PDF",
      "Create a PDF credit memo or refund note that points back to the original invoice and shows what is credited.",
      "បង្កើតលិខិតឥណទាន ឬសំណងសាច់ប្រាក់ PDF ដែលយោងទៅវិក្កយបត្រដើម និងបង្ហាញអ្វីដែលត្រូវឥណទាន។",
      [area("from_block", "Your business", "Shadow Studio\n12 Main Street, Phnom Penh"), area("to_block", "Credit to", "Acme Co\n34 River Road, Siem Reap"), text("number", "Credit note number", "CN-0001", "CN-0001", "CN-0001"), text("date", "Date (YYYY-MM-DD)", "2026-03-20", "2026-03-20", "2026-03-20"),
       text("invoice_no", "Original invoice number", "INV-0001", "INV-0001", "INV-0001"), text("invoice_date", "Original invoice date (YYYY-MM-DD)", "2026-03-01", "2026-03-01", "2026-03-01"),
       text("reason", "Reason", "Domain name cancelled", "Reason", "Domain name cancelled"), area("items", "Credited items (description | quantity | unit price)", "Domain name | 1 | 20")] + COMMON
      + [sel("settle", "How it is settled", "refund", [("refund", "Refund to the customer"), ("balance", "Credit kept on account")]), ACCENT, PAPER_OPT], None, "pdf")
def credit_note_pdf_generator(p, files_in, limits):
    items = parse_items(p["items"])
    t = _doc_totals(p, items)
    d, od = _date(p["date"], "The date"), _date(p["invoice_date"], "The original invoice date")
    if d < od:
        raise err("INVALID_DATES", "A credit note cannot be dated before the invoice it refers to.")
    cur = p["currency"].strip()
    pdf = build_pdf(title="Credit note", from_block=p["from_block"], to_block=p["to_block"], to_label="Credit to", meta=[("Credit note no.", p["number"]), ("Date", str(d)), ("Original invoice", f"{p['invoice_no']} ({od})")],
                    columns=["Description", "Qty", "Unit price", "Amount"], rows=_tbl(items, cur), col_widths=[0.52, 0.12, 0.17, 0.19], totals_rows=_trows(t, cur, p, [("Total credit", money(t["total"], cur))]),
                    sections=[("Reason", p["reason"]), ("Settlement", "Refunded to the customer." if p["settle"] == "refund" else "Kept as credit on the customer's account.")], accent=p["accent"], footer=f"Credit note {p['number']}", paper=p["paper"])
    return _pdf(p, pdf, f"credit-note-{fc.ascii_stem(p['number'] + '.pdf', 'credit')}.pdf", limits, {"totalCredit": money(t["total"], cur), "originalInvoice": p["invoice_no"]})


# ------------------------------------------------------------------ rows helper
def _source_text(p, files_in, field="rows") -> str:
    if files_in:
        try:
            return files_in[0][1].decode("utf-8-sig")
        except UnicodeDecodeError:
            raise err("INVALID_FILE", "The file must be UTF-8 text (CSV or JSON).") from None
    if not p[field].strip():
        raise err("EMPTY_INPUT", "Add a CSV file or paste the rows.")
    return p[field]


def _col(heads, *names, required=True, label=""):
    low = [h.strip().lower().replace(" ", "_") for h in heads]
    for n in names:
        if n in low:
            return low.index(n)
    if required:
        raise err("MISSING_COLUMN", f"The data needs a '{names[0]}' column. Found: {', '.join(heads)[:80]}.")
    return None


# ------------------------------------------------------------------ 4
@tool(CAT, "expense-ledger-csv-summarizer", "reports", "Expense Ledger Summarizer", "ឧបករណ៍សង្ខេបបញ្ជីចំណាយ",
      "Summarise a CSV of expenses into category totals, a monthly breakdown and the biggest items, as JSON or an Excel workbook.",
      "សង្ខេបបញ្ជីចំណាយ CSV ទៅជាសរុបតាមប្រភេទ ការបំបែករាល់ខែ និងមុខធំបំផុត ជា JSON ឬសៀវភៅ Excel។",
      [area("rows", "Expenses (date, category, amount, description)", "date,category,amount,description\n2026-01-05,Rent,800,Office rent\n2026-01-12,Software,49.99,Design tool\n2026-02-03,Rent,800,Office rent\n2026-02-10,Travel,120.5,Taxi\n2026-02-15,Software,49.99,Design tool", required=False),
       sel("format", "Result", "json", [("json", "Report on screen"), ("xlsx", "Excel workbook")]), num("top", "Biggest items to list", 5, 1, 50)], CSV_FILES, "json|xlsx")
def expense_ledger_csv_summarizer(p, files_in, limits):
    heads, rows = parse_table(_source_text(p, files_in), header=True, min_cols=3, label="expenses")
    di, ci, ai = _col(heads, "date"), _col(heads, "category", "type", "account"), _col(heads, "amount", "total", "value")
    de = _col(heads, "description", "memo", "note", "details", required=False)
    bycat, bymonth, grid, items = defaultdict(Decimal), defaultdict(Decimal), defaultdict(Decimal), []
    for n, r in enumerate(rows, 2):
        d = _date(str(r[di]), f"The date on row {n}")
        a = D(r[ai], f"The amount on row {n}")
        c = str(r[ci]).strip() or "(none)"
        m = f"{d.year}-{d.month:02d}"
        bycat[c] += a
        bymonth[m] += a
        grid[(m, c)] += a
        items.append((a, str(d), c, str(r[de]).strip() if de is not None else ""))
    total = sum(bycat.values(), Decimal(0))
    cats = sorted(bycat.items(), key=lambda kv: -kv[1])
    months = sorted(bymonth.items())
    top = sorted(items, key=lambda x: -x[0])[:p["top"]]
    cat_rows = [{"category": c, "total": str(q2(v)), "share %": str(q2(v / total * 100)) if total else "0.00"} for c, v in cats]
    mon_rows = [{"month": m, "total": str(q2(v))} for m, v in months]
    top_rows = [{"date": d, "category": c, "amount": str(q2(a)), "description": ds} for a, d, c, ds in top]
    if p["format"] == "xlsx":
        from openpyxl import Workbook
        from openpyxl.styles import Font
        from .xlsx_style import style_table_sheet
        wb = Workbook()
        ws = wb.active
        ws.title = "By category"
        ws.append(["Category", "Total", "Share %"])
        for c, v in cats:
            ws.append([c, float(q2(v)), float(q2(v / total * 100)) if total else 0])
        style_table_sheet(ws)
        ws.append(["Total", float(q2(total)), 100])
        for cell in ws[ws.max_row]:
            cell.font = Font(bold=True)
        w2 = wb.create_sheet("By month")
        w2.append(["Month"] + [c for c, _ in cats] + ["Total"])
        for m, v in months:
            w2.append([m] + [float(q2(grid.get((m, c), Decimal(0)))) for c, _ in cats] + [float(q2(v))])
        w3 = wb.create_sheet("Biggest items")
        w3.append(["Date", "Category", "Amount", "Description"])
        for a, d, c, ds in top:
            w3.append([d, c, float(q2(a)), ds])
        style_table_sheet(w2)
        style_table_sheet(w3)
        buf = io.BytesIO()
        wb.save(buf)
        return binary(p, buf.getvalue(), "expense-summary.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", limits, {"total": str(q2(total)), "categories": len(cats), "months": len(months)})
    return rep(p, {"answer": f"Total {q2(total)} across {len(cats)} categories", "total": str(q2(total)), "expenses": len(items), "categories": len(cats), "months": len(months), "byCategory": cat_rows, "byMonth": mon_rows, "biggestItems": top_rows}, limits)


# ------------------------------------------------------------------ 5
@tool(CAT, "asset-depreciation-calculator", "calc", "Asset Depreciation Calculator", "ឧបករណ៍គណនាការរំលស់ទ្រព្យសកម្ម",
      "Work out a depreciation schedule with straight-line, double declining balance or sum-of-years'-digits.",
      "គណនាតារាងរំលស់ដោយប្រើវិធីបន្ទាត់ត្រង់ សមតុល្យថយចុះទ្វេដង ឬផលបូកលេខឆ្នាំ។",
      [num("cost", "Cost of the asset", 10000.0, 0.01, 1000000000), num("salvage", "Salvage value at the end", 1000.0, 0, 1000000000), num("life", "Useful life (years)", 5, 1, 100), sel("method", "Method", "sl", [("sl", "Straight-line"), ("ddb", "Double declining balance"), ("syd", "Sum-of-years'-digits")]),
       num("start_year", "First year", 2026, 1900, 2200)])
def asset_depreciation_calculator(p, files_in, limits):
    cost, salv, n = D(p["cost"]), D(p["salvage"]), p["life"]
    if salv >= cost:
        raise err("INVALID_SALVAGE", "The salvage value must be less than the cost.")
    base = cost - salv
    rows, acc, book = [], Decimal(0), cost
    for y in range(1, n + 1):
        if p["method"] == "sl":
            dep = base / n
        elif p["method"] == "ddb":
            dep = min(book * 2 / n, book - salv)
        else:
            dep = base * (n - y + 1) / Decimal(n * (n + 1) // 2)
        dep = q2(dep)
        if y == n and p["method"] != "ddb":
            dep = q2(base - acc)
        acc += dep
        book = cost - acc
        rows.append({"year": p["start_year"] + y - 1, "depreciation": str(dep), "accumulated": str(q2(acc)), "book value": str(q2(book))})
    return rep(p, {"answer": f"Year 1 depreciation {rows[0]['depreciation']}", "method": {"sl": "Straight-line", "ddb": "Double declining balance", "syd": "Sum-of-years'-digits"}[p["method"]], "depreciableAmount": str(q2(base)), "totalDepreciation": str(q2(acc)),
                   "finalBookValue": str(q2(book)), "schedule": rows}, limits)


# ------------------------------------------------------------------ 6
@tool(CAT, "accounts-receivable-aging-analyzer", "reports", "Accounts Receivable Aging Analyzer", "ឧបករណ៍វិភាគអាយុនៃគណនីត្រូវទទួល",
      "Sort unpaid invoices into 0-30, 31-60, 61-90 and 90+ day buckets by days past due, in total and by customer.",
      "តម្រៀបវិក្កយបត្រមិនទាន់បង់ទៅក្នុងក្រុម ០-៣០ ៣១-៦០ ៦១-៩០ និង ៩០+ ថ្ងៃ តាមថ្ងៃហួសកំណត់ សរុប និងតាមអតិថិជន។",
      [area("rows", "Unpaid invoices (invoice, customer, amount, due_date)", "invoice,customer,amount,due_date\nINV-1,Acme,1000,2026-03-15\nINV-2,Acme,500,2026-02-01\nINV-3,Beta,2500,2025-12-01\nINV-4,Beta,300,2026-04-30\nINV-5,Cato,750,2026-01-10", required=False),
       text("as_of", "Age as of (YYYY-MM-DD, empty = today)", "2026-03-31", "2026-03-31", "2026-03-31")], CSV_FILES, "json")
def accounts_receivable_aging_analyzer(p, files_in, limits):
    heads, rows = parse_table(_source_text(p, files_in), header=True, min_cols=3, label="invoices")
    ii, ci, ai, di = _col(heads, "invoice", "invoice_no", "number", "id"), _col(heads, "customer", "client", "name"), _col(heads, "amount", "balance", "total", "outstanding"), _col(heads, "due_date", "due", "duedate")
    asof = _date(p["as_of"], "The as-of date") if p["as_of"].strip() else dt.date.today()
    names = ["Not yet due", "0-30 days", "31-60 days", "61-90 days", "90+ days"]
    tot, cust, detail = [Decimal(0)] * 5, defaultdict(lambda: [Decimal(0)] * 5), []
    for n, r in enumerate(rows, 2):
        a = D(r[ai], f"The amount on row {n}")
        due = _date(str(r[di]), f"The due date on row {n}")
        late = (asof - due).days
        b = 0 if late < 0 else 1 if late <= 30 else 2 if late <= 60 else 3 if late <= 90 else 4
        tot[b] += a
        cust[str(r[ci]).strip()][b] += a
        detail.append({"invoice": str(r[ii]), "customer": str(r[ci]).strip(), "amount": str(q2(a)), "days past due": max(late, 0), "bucket": names[b]})
    grand = sum(tot, Decimal(0))
    summary = [{"bucket": names[i], "amount": str(q2(tot[i])), "share %": str(q2(tot[i] / grand * 100)) if grand else "0.00"} for i in range(5)]
    cr = [{"customer": c, **{names[i]: str(q2(v[i])) for i in range(5)}, "total": str(q2(sum(v, Decimal(0))))} for c, v in sorted(cust.items(), key=lambda kv: -sum(kv[1], Decimal(0)))]
    overdue = sum(tot[1:], Decimal(0))
    return rep(p, {"answer": f"{q2(overdue)} overdue of {q2(grand)} outstanding", "asOf": str(asof), "invoices": len(detail), "totalOutstanding": str(q2(grand)), "totalOverdue": str(q2(overdue)), "overdueShare": f"{q2(overdue / grand * 100) if grand else 0}%",
                   "agingSummary": summary, "byCustomer": cr, "invoiceDetail": detail[:500]}, limits)


# ------------------------------------------------------------------ 7
@tool(CAT, "break-even-unit-economics-calculator", "calc", "Break-Even & Unit Economics Calculator", "ឧបករណ៍គណនាចំណុចស្មើទុន និងសេដ្ឋកិច្ចឯកតា",
      "From fixed costs, variable cost and price, get break-even units and revenue, contribution margin and units needed for a target profit.",
      "ពីចំណាយថេរ ចំណាយអថេរ និងតម្លៃ ទទួលបានឯកតាស្មើទុន ចំណូល ប្រាក់ចំណេញរួម និងឯកតាត្រូវការសម្រាប់ប្រាក់ចំណេញគោលដៅ។",
      [num("fixed", "Fixed costs per period", 12000.0, 0, 1000000000), num("price", "Selling price per unit", 50.0, 0.01, 1000000000), num("variable", "Variable cost per unit", 30.0, 0, 1000000000), num("target", "Target profit (optional)", 5000.0, 0, 1000000000),
       num("expected", "Expected units to sell (optional)", 800, 0, 1000000000)])
def break_even_unit_economics_calculator(p, files_in, limits):
    fx, pr, vr = D(p["fixed"]), D(p["price"]), D(p["variable"])
    cm = pr - vr
    if cm <= 0:
        raise err("NO_CONTRIBUTION", "The price must be higher than the variable cost per unit, otherwise you lose money on every sale.")
    import math
    be = math.ceil(fx / cm)
    tgt = D(p["target"])
    need = math.ceil((fx + tgt) / cm)
    data = {"answer": f"Break even at {be:,} units", "contributionPerUnit": str(q2(cm)), "contributionMargin": f"{q2(cm / pr * 100)}%", "breakEvenUnits": be, "breakEvenRevenue": str(q2(be * pr)), "unitsForTargetProfit": need, "revenueForTargetProfit": str(q2(need * pr))}
    if p["expected"]:
        e = D(p["expected"])
        profit = e * cm - fx
        data.update({"expectedProfit": str(q2(profit)), "marginOfSafety": f"{q2((e - be) / e * 100)}%" if e else "n/a"})
    return rep(p, data, limits)


# ------------------------------------------------------------------ 8
@tool(CAT, "net-to-gross-tax-reverse-calculator", "calc", "Net-to-Gross Tax Reverse Calculator", "ឧបករណ៍គណនាពន្ធបញ្ច្រាស Net ទៅ Gross",
      "Find the price before tax from a tax-inclusive total, with withholding tax, or work out the invoice total needed to receive a target net amount.",
      "រកតម្លៃមុនពន្ធពីសរុបរួមពន្ធ ជាមួយពន្ធកាត់ទុក ឬគណនាសរុបវិក្កយបត្រដែលត្រូវការដើម្បីទទួលបានចំនួនសុទ្ធគោលដៅ។",
      [sel("mode", "What do you know?", "from-total", [("from-total", "The tax-inclusive total"), ("from-net", "The net amount I want to receive")]), num("amount", "Amount", 1100.0, 0.01, 1000000000), num("tax", "Tax rate (%) such as VAT", 10.0, 0, 100),
       num("withholding", "Withholding tax on the base (%)", 0.0, 0, 100)])
def net_to_gross_tax_reverse_calculator(p, files_in, limits):
    a, t, w = D(p["amount"]), D(p["tax"]) / 100, D(p["withholding"]) / 100
    if p["mode"] == "from-total":
        base = a / (1 + t)
        total = a
    else:
        if 1 + t - w <= 0:
            raise err("INVALID_RATES", "The withholding rate is too high compared with the tax rate.")
        base = a / (1 + t - w)
        total = base * (1 + t)
    tax = total - base
    wh = base * w
    return rep(p, {"answer": f"Price before tax {q2(base)}", "priceBeforeTax": str(q2(base)), "taxAmount": str(q2(tax)), "invoiceTotal": str(q2(total)), "withholdingTax": str(q2(wh)), "netReceived": str(q2(total - wh)),
                   "effectiveTaxOnTotal": f"{q2(tax / total * 100)}%"}, limits)


# ------------------------------------------------------------------ 9
def _brackets(raw: str, label="brackets"):
    out = []
    for ln in lines_of(raw, cap=30):
        a, _, b = ln.partition("|")
        out.append((D(a, f"The start of a {label[:-1]}"), D(b, f"The rate of a {label[:-1]}")))
    if not out:
        raise err("NO_BRACKETS", f"Please add at least one line like: 0 | 0")
    out.sort()
    if out[0][0] != 0:
        raise err("INVALID_BRACKETS", "The first bracket must start at 0.")
    if len({a for a, _ in out}) != len(out):
        raise err("INVALID_BRACKETS", "Two brackets start at the same amount.")
    if any(not 0 <= r <= 100 for _, r in out):
        raise err("INVALID_BRACKETS", "Rates must be between 0 and 100.")
    return out


def _tiers(amount: Decimal, brackets):
    rows, tax = [], Decimal(0)
    for i, (lo, rate) in enumerate(brackets):
        hi = brackets[i + 1][0] if i + 1 < len(brackets) else None
        part = (min(amount, hi) if hi is not None else amount) - lo
        if part <= 0:
            continue
        t = part * rate / 100
        tax += t
        rows.append({"from": str(q2(lo)), "to": str(q2(hi)) if hi is not None else "and above", "rate %": f"{rate:g}", "amount in bracket": str(q2(part)), "result": str(q2(t))})
    return rows, tax


@tool(CAT, "payroll-deduction-net-pay-calculator", "calc", "Payroll Deduction & Net Pay Calculator", "ឧបករណ៍គណនាការកាត់ប្រាក់បៀវត្សរ៍ និងប្រាក់ទទួលសុទ្ធ",
      "From gross pay, overtime, progressive tax brackets and social security or pension rates, get net pay and the employer's total cost.",
      "ពីប្រាក់បៀវត្សរ៍សរុប ម៉ោងបន្ថែម ជួរពន្ធជាបន្តបន្ទាប់ និងអត្រាសន្តិសុខសង្គម ឬ pension ទទួលបានប្រាក់ទទួលសុទ្ធ និងថ្លៃដើមសរុបរបស់និយោជក។",
      [num("gross", "Gross monthly pay", 1500.0, 0, 1000000000), num("hours", "Normal hours per month", 173.33, 1, 744), num("overtime_hours", "Overtime hours", 10, 0, 500), num("overtime_rate", "Overtime pay multiplier", 1.5, 1, 5),
       area("brackets", "Monthly tax brackets (starts at | rate %)", "0 | 0\n1300 | 5\n2000 | 10\n8500 | 15\n12500 | 20"), num("employee_pct", "Employee pension / social security (%)", 2.0, 0, 50), num("employer_pct", "Employer contribution (%)", 2.6, 0, 50),
       num("other", "Other fixed deductions", 0.0, 0, 1000000000)])
def payroll_deduction_net_pay_calculator(p, files_in, limits):
    g = D(p["gross"])
    ot = q2(g / D(p["hours"]) * D(p["overtime_hours"]) * D(p["overtime_rate"]))
    total = g + ot
    emp = q2(total * D(p["employee_pct"]) / 100)
    taxable = total - emp
    rows, tax = _tiers(taxable, _brackets(p["brackets"]))
    tax = q2(tax)
    net = total - emp - tax - D(p["other"])
    er = q2(total * D(p["employer_pct"]) / 100)
    return rep(p, {"answer": f"Net pay {q2(net)}", "basePay": str(q2(g)), "overtimePay": str(ot), "grossTotal": str(q2(total)), "employeeContribution": str(emp), "taxableIncome": str(q2(taxable)), "incomeTax": str(tax), "otherDeductions": str(q2(D(p["other"]))),
                   "netPay": str(q2(net)), "employerContribution": str(er), "employerTotalCost": str(q2(total + er)), "taxByBracket": rows}, limits)


# ------------------------------------------------------------------ 10
@tool(CAT, "commission-tiered-payout-calculator", "calc", "Commission & Tiered Payout Calculator", "ឧបករណ៍គណនាកុំមីស្យុង និងការបង់តាមជួរ",
      "Work out a sales commission with a flat rate or tiers, either marginal (each slice at its own rate) or retroactive (the whole amount at the tier reached).",
      "គណនាកុំមីស្យុងលក់ដោយអត្រាថេរ ឬជួរ ទាំងបែបមាត្រា (ផ្នែកនីមួយៗតាមអត្រារបស់វា) ឬបែបទាំងមូល (ទាំងចំនួនតាមជួរដែលឈានដល់)។",
      [num("sales", "Sales amount", 85000.0, 0, 1000000000000), sel("mode", "Method", "marginal", [("flat", "Flat rate"), ("marginal", "Tiered, each slice at its rate"), ("retro", "Tiered, whole amount at the tier reached")]), num("flat_rate", "Flat rate (%)", 5.0, 0, 100),
       area("tiers", "Tiers (starts at | rate %)", "0 | 3\n50000 | 5\n100000 | 7"), num("cap", "Maximum payout (0 = none)", 0.0, 0, 1000000000000)])
def commission_tiered_payout_calculator(p, files_in, limits):
    s = D(p["sales"])
    if p["mode"] == "flat":
        pay = s * D(p["flat_rate"]) / 100
        rows = [{"from": "0.00", "to": "and above", "rate %": f"{D(p['flat_rate']):g}", "amount in bracket": str(q2(s)), "result": str(q2(pay))}]
    else:
        br = _brackets(p["tiers"], "tiers")
        if p["mode"] == "marginal":
            rows, pay = _tiers(s, br)
        else:
            rate = [r for lo, r in br if s >= lo][-1]
            pay = s * rate / 100
            rows = [{"from": "0.00", "to": "and above", "rate %": f"{rate:g}", "amount in bracket": str(q2(s)), "result": str(q2(pay))}]
    capped = False
    if p["cap"] and pay > D(p["cap"]):
        pay, capped = D(p["cap"]), True
    return rep(p, {"answer": f"Commission {q2(pay)}", "sales": str(q2(s)), "commission": str(q2(pay)), "effectiveRate": f"{q2(pay / s * 100) if s else 0}%", "capApplied": "yes" if capped else "no", "breakdown": rows}, limits)


# ------------------------------------------------------------------ 11
@tool(CAT, "cash-flow-runway-burn-rate-calculator", "calc", "Cash Runway & Burn Rate Calculator", "ឧបករណ៍គណនា Runway សាច់ប្រាក់ និង Burn Rate",
      "From your cash, monthly income and spending and their growth, find the net burn, how many months the cash lasts and the date it runs out.",
      "ពីសាច់ប្រាក់ ចំណូល និងចំណាយប្រចាំខែ និងកំណើនរបស់វា រកការឆេះសុទ្ធ ចំនួនខែដែលសាច់ប្រាក់គ្រប់គ្រាន់ និងកាលបរិច្ឆេទដែលវាអស់។",
      [num("cash", "Cash in the bank now", 120000.0, 0, 1000000000000), num("revenue", "Monthly revenue", 20000.0, 0, 1000000000000), num("expenses", "Monthly spending", 35000.0, 0, 1000000000000), num("revenue_growth", "Revenue growth per month (%)", 5.0, -100, 100),
       num("expense_growth", "Spending growth per month (%)", 1.0, -100, 100), text("start", "Start month (YYYY-MM-DD)", "2026-01-01", "2026-01-01", "2026-01-01")])
def cash_flow_runway_burn_rate_calculator(p, files_in, limits):
    cash, rev, exp = D(p["cash"]), D(p["revenue"]), D(p["expenses"])
    rg, eg = 1 + D(p["revenue_growth"]) / 100, 1 + D(p["expense_growth"]) / 100
    start = _date(p["start"], "The start date")
    rows, month, zero, frac = [], 0, None, None
    bal = cash
    while month < 120:
        net = rev - exp
        new = bal + net
        rows.append({"month": month + 1, "revenue": str(q2(rev)), "spending": str(q2(exp)), "net": str(q2(net)), "cash at end": str(q2(max(new, Decimal(0))))}) if month < 24 else None
        if new <= 0 and zero is None:
            frac = month + (bal / -net if net < 0 else Decimal(0))
            zero = month + 1
            break
        bal = new
        rev, exp = rev * rg, exp * eg
        month += 1
    first_net = D(p["revenue"]) - D(p["expenses"])
    if zero is None:
        return rep(p, {"answer": "Cash lasts beyond 10 years (cash positive or very slow burn)", "netBurnMonth1": str(q2(-first_net)), "runwayMonths": "more than 120", "zeroCashDate": "none within 10 years", "cashAfter120Months": str(q2(bal)), "projection": rows}, limits)
    days = int(frac * Decimal("30.4375"))
    d0 = start + dt.timedelta(days=days)
    return rep(p, {"answer": f"About {q2(frac)} months of cash left", "netBurnMonth1": str(q2(-first_net)), "runwayMonths": str(q2(frac)), "zeroCashDate": str(d0), "monthsProjected": len(rows), "projection": rows}, limits)


# ------------------------------------------------------------------ 12
def _txns(raw: str, label: str):
    heads, rows = parse_table(raw, header=None, min_cols=2, label=label)
    if not any(h.lower().strip() in ("date", "amount") for h in heads):
        rows = [heads] + rows
        heads = ["date", "description", "amount"][:len(rows[0])] + [f"col{i}" for i in range(3, len(rows[0]))]
    di, ai = _col(heads, "date"), _col(heads, "amount", "value", "total")
    de = _col(heads, "description", "memo", "details", "reference", "narrative", required=False)
    out = []
    for n, r in enumerate(rows, 1):
        out.append({"date": _date(str(r[di]), f"The date in {label} row {n}"), "amount": D(r[ai], f"The amount in {label} row {n}"), "desc": str(r[de]).strip() if de is not None else "", "row": n})
    return out


@tool(CAT, "bank-reconciliation-matcher", "reports", "Bank Reconciliation Matcher", "ឧបករណ៍ផ្គូផ្គងការផ្ទៀងផ្ទាត់ធនាគារ",
      "Compare a bank statement with your books and list what matches, what is missing on either side and what differs in amount.",
      "ប្រៀបធៀបរបាយការណ៍ធនាគារជាមួយសៀវភៅរបស់អ្នក ហើយរាយបញ្ជីអ្វីដែលត្រូវគ្នា អ្វីដែលបាត់ម្ខាង និងអ្វីដែលខុសចំនួន។",
      [area("statement", "Bank statement (date, description, amount)", "date,description,amount\n2026-03-01,Deposit ACME,1000.00\n2026-03-03,Office rent,-800.00\n2026-03-05,Bank fee,-12.50\n2026-03-09,Coffee supplies,-45.10"),
       area("book", "Your books (date, description, amount)", "date,description,amount\n2026-03-01,Deposit ACME,1000.00\n2026-03-02,Office rent,-800.00\n2026-03-08,Coffee supplies,-54.10\n2026-03-10,Printer,-200.00"), num("days", "Dates may differ by (days)", 3, 0, 30)])
def bank_reconciliation_matcher(p, files_in, limits):
    a, b = _txns(p["statement"], "statement"), _txns(p["book"], "book")
    if len(a) > 5000 or len(b) > 5000:
        raise err("TOO_MANY_ROWS", "Each list can have at most 5,000 rows.")
    tol = p["days"]
    used_b, matched, diffs = set(), [], []
    left = []
    for x in a:
        hit = None
        for j, y in enumerate(b):
            if j not in used_b and x["amount"] == y["amount"] and abs((x["date"] - y["date"]).days) <= tol:
                if hit is None or abs((x["date"] - y["date"]).days) < abs((x["date"] - b[hit]["date"]).days):
                    hit = j
        if hit is None:
            left.append(x)
        else:
            used_b.add(hit)
            matched.append({"bank date": str(x["date"]), "book date": str(b[hit]["date"]), "description": x["desc"][:40], "amount": str(q2(x["amount"]))})
    miss_bank = []
    for x in left:
        best, score = None, 0.0
        for j, y in enumerate(b):
            if j in used_b or abs((x["date"] - y["date"]).days) > max(tol, 7):
                continue
            sc = difflib.SequenceMatcher(None, x["desc"].lower(), y["desc"].lower()).ratio() if x["desc"] and y["desc"] else 0.0
            if sc > score and sc >= 0.6:
                best, score = j, sc
        if best is None:
            miss_bank.append({"date": str(x["date"]), "description": x["desc"][:40], "amount": str(q2(x["amount"]))})
        else:
            used_b.add(best)
            diffs.append({"description": x["desc"][:40], "bank amount": str(q2(x["amount"])), "book amount": str(q2(b[best]["amount"])), "difference": str(q2(x["amount"] - b[best]["amount"]))})
    miss_book = [{"date": str(y["date"]), "description": y["desc"][:40], "amount": str(q2(y["amount"]))} for j, y in enumerate(b) if j not in used_b]
    bank_tot, book_tot = sum((x["amount"] for x in a), Decimal(0)), sum((y["amount"] for y in b), Decimal(0))
    data = {"answer": f"{len(matched)} matched, {len(diffs)} amount difference(s), {len(miss_bank)} only in bank, {len(miss_book)} only in books", "matched": len(matched), "amountDifferences": len(diffs), "onlyInBank": len(miss_bank), "onlyInBooks": len(miss_book),
            "bankTotal": str(q2(bank_tot)), "bookTotal": str(q2(book_tot)), "unreconciledDifference": str(q2(bank_tot - book_tot))}
    for k, v in (("matchedList", matched), ("amountDifferenceList", diffs), ("onlyInBankList", miss_bank), ("onlyInBooksList", miss_book)):
        if v:
            data[k] = v
    return rep(p, data, limits)


# ------------------------------------------------------------------ 13
@tool(CAT, "double-entry-journal-validator", "reports", "Double-Entry Journal Validator", "ឧបករណ៍ផ្ទៀងផ្ទាត់ទិនានុប្បវត្តិសរសេរទ្វេ",
      "Check that every journal entry has equal debits and credits, find bad lines, and get a trial balance by account.",
      "ពិនិត្យថាធាតុទិនានុប្បវត្តិនីមួយៗមានឥណពន្ធ និងឥណទានស្មើគ្នា រកបន្ទាត់មិនល្អ និងទទួលតារាងតុល្យភាពតាមគណនី។",
      [area("rows", "Entries (entry, account, debit, credit)", "entry,account,debit,credit\n1,Cash,1000,\n1,Sales,,1000\n2,Rent expense,800,\n2,Cash,,800\n3,Supplies,50,\n3,Cash,,40"), boolean("round", "Ignore differences under one cent", True)], CSV_FILES, "json")
def double_entry_journal_validator(p, files_in, limits):
    heads, rows = parse_table(_source_text(p, files_in), header=True, min_cols=4, label="journal")
    ei, ai, di, ci = _col(heads, "entry", "entry_id", "journal", "id"), _col(heads, "account", "account_name"), _col(heads, "debit", "dr"), _col(heads, "credit", "cr")
    ent, tb, issues = defaultdict(lambda: [Decimal(0), Decimal(0)]), defaultdict(lambda: [Decimal(0), Decimal(0)]), []
    for n, r in enumerate(rows, 2):
        dr = D(r[di], f"The debit on row {n}") if str(r[di]).strip() else Decimal(0)
        cr = D(r[ci], f"The credit on row {n}") if str(r[ci]).strip() else Decimal(0)
        acc, e = str(r[ai]).strip(), str(r[ei]).strip()
        if not acc:
            issues.append({"row": n, "entry": e, "problem": "No account name"})
        if dr < 0 or cr < 0:
            issues.append({"row": n, "entry": e, "problem": "Negative amount (use the other column instead)"})
        if dr and cr:
            issues.append({"row": n, "entry": e, "problem": "Both a debit and a credit on one line"})
        if not dr and not cr:
            issues.append({"row": n, "entry": e, "problem": "Line has no amount"})
        ent[e][0] += dr
        ent[e][1] += cr
        tb[acc][0] += dr
        tb[acc][1] += cr
    tol = Decimal("0.005") if p["round"] else Decimal(0)
    unbalanced = []
    for e, (dr, cr) in ent.items():
        if abs(dr - cr) > tol:
            unbalanced.append({"entry": e, "debits": str(q2(dr)), "credits": str(q2(cr)), "difference": str(q2(dr - cr))})
    tdr, tcr = sum((v[0] for v in tb.values()), Decimal(0)), sum((v[1] for v in tb.values()), Decimal(0))
    trial = [{"account": a, "debit": str(q2(v[0])), "credit": str(q2(v[1])), "balance": str(q2(v[0] - v[1])) + (" Dr" if v[0] >= v[1] else " Cr")} for a, v in sorted(tb.items())]
    ok = not issues and not unbalanced and abs(tdr - tcr) <= tol
    data = {"answer": "All entries balance" if ok else f"{len(unbalanced)} unbalanced entr(ies), {len(issues)} bad line(s)", "valid": "yes" if ok else "no", "entries": len(ent), "lines": len(rows), "totalDebits": str(q2(tdr)), "totalCredits": str(q2(tcr)),
            "trialBalanceDifference": str(q2(tdr - tcr)), "trialBalance": trial}
    if unbalanced:
        data["unbalancedEntries"] = unbalanced
    if issues:
        data["badLines"] = issues[:200]
    return rep(p, data, limits)


# ------------------------------------------------------------------ 14
@tool(CAT, "petty-cash-voucher-pdf-generator", "documents", "Petty Cash Voucher PDF Generator", "ឧបករណ៍បង្កើតប័ណ្ណសាច់ប្រាក់តូច PDF",
      "Make a printable petty cash voucher or reimbursement slip with the amount in words and signature lines.",
      "បង្កើតប័ណ្ណសាច់ប្រាក់តូច ឬប័ណ្ណសងប្រាក់ដែលអាចបោះពុម្ពបាន ជាមួយចំនួនជាអក្សរ និងបន្ទាត់ហត្ថលេខា។",
      [text("company", "Company", "Shadow Studio", "Company", "Shadow Studio"), text("number", "Voucher number", "PC-0001", "PC-0001", "PC-0001"), text("date", "Date (YYYY-MM-DD)", "2026-03-12", "2026-03-12", "2026-03-12"), text("payee", "Paid to", "Sok Dara", "Name", "Sok Dara"),
       num("amount", "Amount", 45.5, 0.01, 1000000000), text("currency", "Currency symbol or code", "$", "$", "$"), text("account", "Expense account or cost centre", "Office supplies", "", "Office supplies"), area("purpose", "Purpose", "Printer paper and pens for the office"),
       text("approved", "Approved by", "Maly Chan", "", "Maly Chan"), PAPER_OPT], None, "pdf")
def petty_cash_voucher_pdf_generator(p, files_in, limits):
    amt = q2(D(p["amount"]))
    if amt <= 0:
        raise err("INVALID_AMOUNT", "The amount must be above zero.")
    d = _date(p["date"], "The date")
    cur = p["currency"].strip()
    from reportlab.platypus import Spacer, Table, TableStyle
    from reportlab.lib import colors
    sig = Table([["Paid to (signature)", "Approved by (signature)"], [p["payee"], p["approved"]]], colWidths=[250, 250], rowHeights=[22, 42])
    sig.setStyle(TableStyle([("LINEABOVE", (0, 0), (0, 0), 0.8, colors.black), ("LINEABOVE", (1, 0), (1, 0), 0.8, colors.black), ("FONTSIZE", (0, 0), (-1, -1), 8), ("VALIGN", (0, 0), (-1, -1), "TOP")]))
    pdf = build_pdf(title="Petty cash voucher", from_block=p["company"], to_block=p["payee"], to_label="Paid to", meta=[("Voucher no.", p["number"]), ("Date", str(d)), ("Account", p["account"])],
                    columns=["Purpose", "", "", "Amount"], rows=[[p["purpose"] or "-", "", "", money(amt, cur)]], col_widths=[0.6, 0.05, 0.05, 0.3], totals_rows=[("Total", money(amt, cur))],
                    sections=[("Amount in words", amount_words(amt)), ("Approved by", p["approved"])], accent="#374151", footer=f"Petty cash voucher {p['number']}", paper=p["paper"], extra_top=[])
    return _pdf(p, pdf, f"petty-cash-{fc.ascii_stem(p['number'] + '.pdf', 'voucher')}.pdf", limits, {"amount": money(amt, cur), "inWords": amount_words(amt)})


# ================================================================== top-up: tools 15-20
def _pairs(raw: str, label: str, *, allow_empty=False):
    """Lines 'name | amount [| tag]' -> [(name, Decimal, tag)]."""
    out = []
    for i, ln in enumerate(lines_of(raw, cap=MAX_ROWS_T), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 2:
            raise err("INVALID_LINE", f"{label} line {i} ('{ln[:40]}') needs: name | amount.")
        out.append((parts[0] or f"Line {i}", D(parts[1], f"The amount on {label.lower()} line {i}"), parts[2].lower() if len(parts) > 2 else ""))
    if not out and not allow_empty:
        raise err("NO_ITEMS", f"Please add at least one line under {label.lower()}.")
    return out


MAX_ROWS_T = 100
FMT_JP = sel("format", "Result", "json", [("json", "Report on screen"), ("pdf", "PDF file")])


def _stmt_pdf(p, title, sections, totals_rows, name, limits, meta, company_key="company"):
    rows = []
    for head, lines in sections:
        rows.append([head.upper(), "", "", ""])
        rows += [[n, "", "", money(v, p["currency"].strip())] for n, v in lines]
    pdf = build_pdf(title=title, from_block=p[company_key], to_block="", meta=[("Period", p["period"])], columns=["Account", "", "", "Amount"], rows=rows, col_widths=[0.6, 0.05, 0.05, 0.3],
                    totals_rows=totals_rows, sections=[], accent="#374151", footer=title, paper=p["paper"])
    return _pdf(p, pdf, name, limits, meta)


def _statement_opts(extra):
    return [text("company", "Company", "Shadow Studio", "Company", "Shadow Studio"), text("period", "Period or date", "31 December 2026", "31 December 2026", "31 December 2026"), text("currency", "Currency symbol or code", "$", "$", "$")] + extra + [FMT_JP, PAPER_OPT]


@tool(CAT, "balance-sheet-summary-generator", "reports", "Balance Sheet Summary Generator", "ឧបករណ៍បង្កើតសង្ខេបតារាងតុល្យការ",
      "Add up assets, liabilities and equity, check that they balance, and see working capital and key ratios, as a report or a PDF.",
      "បូកទ្រព្យសកម្ម បំណុល និងមូលធន ពិនិត្យថាតុល្យការ ហើយមើលដើមទុនបង្វិល និងសមាមាត្រសំខាន់ៗ ជារបាយការណ៍ ឬ PDF។",
      _statement_opts([area("assets", "Assets (name | amount | current or fixed)", "Cash | 12000 | current\nReceivables | 8000 | current\nEquipment | 30000 | fixed"), area("liabilities", "Liabilities (name | amount | current or long)", "Payables | 6000 | current\nBank loan | 20000 | long"),
                       area("equity", "Equity (name | amount)", "Owner capital | 20000\nRetained earnings | 4000")]), None, "json|pdf")
def balance_sheet_summary_generator(p, files_in, limits):
    A, L, E = _pairs(p["assets"], "Assets"), _pairs(p["liabilities"], "Liabilities", allow_empty=True), _pairs(p["equity"], "Equity", allow_empty=True)
    ta, tl, te = sum((v for _, v, _ in A), Decimal(0)), sum((v for _, v, _ in L), Decimal(0)), sum((v for _, v, _ in E), Decimal(0))
    ca = sum((v for _, v, t in A if t.startswith("cur")), Decimal(0))
    cl = sum((v for _, v, t in L if t.startswith("cur")), Decimal(0))
    diff = q2(ta - tl - te)
    meta = {"totalAssets": str(q2(ta)), "totalLiabilities": str(q2(tl)), "totalEquity": str(q2(te)), "balanced": "yes" if diff == 0 else "no", "difference": str(diff),
            "workingCapital": str(q2(ca - cl)), "currentRatio": str((ca / cl).quantize(TWO)) if cl else "n/a", "debtToEquity": str((tl / te).quantize(TWO)) if te else "n/a", "equityRatio": f"{(te / ta * 100).quantize(TWO)}%" if ta else "n/a"}
    if p["format"] == "pdf":
        return _stmt_pdf(p, "Balance sheet", [("Assets", [(n, v) for n, v, _ in A]), ("Liabilities", [(n, v) for n, v, _ in L]), ("Equity", [(n, v) for n, v, _ in E])],
                         [("Total assets", money(ta, p["currency"].strip())), ("Liabilities + equity", money(tl + te, p["currency"].strip()))], "balance-sheet.pdf", limits, meta)
    return rep(p, {"answer": "Balanced: assets equal liabilities plus equity" if diff == 0 else f"Out of balance by {abs(diff)} ({'assets are higher' if diff > 0 else 'liabilities and equity are higher'})", **meta}, limits)


@tool(CAT, "profit-loss-income-statement-pdf", "reports", "Profit & Loss Statement Generator", "ឧបករណ៍បង្កើតរបាយការណ៍ចំណេញខាត",
      "Turn revenue, cost of sales and expense lines into a profit and loss statement with margins, as a report or a PDF.",
      "បំលែងបន្ទាត់ចំណូល ថ្លៃដើមលក់ និងចំណាយ ទៅជារបាយការណ៍ចំណេញខាត ជាមួយរឹម ជារបាយការណ៍ ឬ PDF។",
      _statement_opts([area("revenue", "Revenue (name | amount)", "Product sales | 50000\nServices | 15000"), area("cogs", "Cost of sales (name | amount)", "Materials | 18000\nDirect labour | 9000"), area("expenses", "Operating expenses (name | amount)", "Rent | 6000\nSalaries | 14000\nMarketing | 3000"),
                       num("tax_rate", "Income tax rate (%)", 20.0, 0, 100)]), None, "json|pdf")
def profit_loss_income_statement_pdf(p, files_in, limits):
    R, C, X = _pairs(p["revenue"], "Revenue"), _pairs(p["cogs"], "Cost of sales", allow_empty=True), _pairs(p["expenses"], "Operating expenses", allow_empty=True)
    rev, cogs, exp = (sum((v for _, v, _ in s), Decimal(0)) for s in (R, C, X))
    gross, op = rev - cogs, rev - cogs - exp
    tax = q2(op * D(p["tax_rate"]) / 100) if op > 0 else Decimal(0)
    net = op - tax
    pct = lambda v: f"{(v / rev * 100).quantize(TWO)}%" if rev else "n/a"
    meta = {"revenue": str(q2(rev)), "costOfSales": str(q2(cogs)), "grossProfit": str(q2(gross)), "grossMargin": pct(gross), "operatingExpenses": str(q2(exp)), "operatingProfit": str(q2(op)), "operatingMargin": pct(op),
            "incomeTax": str(tax), "netProfit": str(q2(net)), "netMargin": pct(net)}
    cur = p["currency"].strip()
    if p["format"] == "pdf":
        return _stmt_pdf(p, "Profit and loss statement", [("Revenue", [(n, v) for n, v, _ in R] + [("Total revenue", rev)]), ("Cost of sales", [(n, v) for n, v, _ in C] + [("Gross profit", gross)]), ("Operating expenses", [(n, v) for n, v, _ in X] + [("Operating profit", op)]), ("Tax", [("Income tax", tax)])],
                         [("Net profit" if net >= 0 else "Net loss", money(net, cur))], "profit-and-loss.pdf", limits, meta)
    return rep(p, {"answer": f"{'Net profit' if net >= 0 else 'Net loss'} {money(abs(net))} ({pct(net)} of revenue)", **meta}, limits)


@tool(CAT, "loan-amortization-schedule-csv", "calc", "Loan Amortization Schedule CSV", "ឧបករណ៍បង្កើតតារាងបង់រំលោះកម្ចី CSV",
      "Build a full loan repayment schedule with interest, principal and balance for every payment, with optional extra payments, as a CSV file.",
      "បង្កើតតារាងសងកម្ចីពេញលេញជាមួយការប្រាក់ ប្រាក់ដើម និងសមតុល្យសម្រាប់ការបង់ម្តងៗ ជាមួយការបង់បន្ថែមស្រេចចិត្ត ជាឯកសារ CSV។",
      [num("principal", "Loan amount", 20000.0, 1, 1000000000), num("rate", "Yearly interest rate (%)", 8.0, 0, 100), num("years", "Term (years)", 3, 1, 50), sel("frequency", "Payments per year", "12", [("12", "Monthly"), ("26", "Every 2 weeks"), ("4", "Quarterly"), ("1", "Yearly")]),
       num("extra", "Extra payment each time", 0.0, 0, 1000000000), text("start", "First payment date (YYYY-MM-DD)", "2027-01-15", "2027-01-15", "2027-01-15"), sel("format", "Result", "csv", [("csv", "CSV file"), ("json", "Summary on screen")])], None, "csv|json")
def loan_amortization_schedule_csv(p, files_in, limits):
    P, r_, n_year = D(p["principal"]), D(p["rate"]) / 100, int(p["frequency"])
    n = p["years"] * n_year
    i = r_ / n_year
    pay = q2(P / n) if i == 0 else q2(P * i / (1 - (1 + i) ** -n))
    d0 = _date(p["start"], "The first payment date")
    extra = q2(D(p["extra"]))
    bal, rows, tot_int, k = P, [], Decimal(0), 0
    while bal > 0 and k < n + 5:
        k += 1
        interest = q2(bal * i)
        princ = min(bal, q2(pay - interest + extra))
        if k >= n:
            princ = bal
        bal = q2(bal - princ)
        tot_int += interest
        date = d0 + dt.timedelta(days=14 * (k - 1)) if n_year == 26 else _add_months(d0, (k - 1) * (12 // n_year))
        rows.append([k, str(date), str(q2(princ + interest)), str(q2(princ)), str(interest), str(bal)])
    meta = {"payment": str(pay), "payments": len(rows), "totalInterest": str(q2(tot_int)), "totalPaid": str(q2(P + tot_int)), "payoffDate": rows[-1][1], "interestPercentOfLoan": f"{(tot_int / P * 100).quantize(TWO)}%"}
    if p["format"] == "json":
        return rep(p, {"answer": f"{meta['payments']} payments of about {pay}; total interest {meta['totalInterest']}", **meta, "firstRows": [dict(zip(["no", "date", "payment", "principal", "interest", "balance"], r)) for r in rows[:6]]}, limits)
    b = io.StringIO()
    w = csv.writer(b, lineterminator="\n")
    w.writerow(["No", "Date", "Payment", "Principal", "Interest", "Balance"])
    w.writerows(rows)
    return binary(p, ("﻿" + b.getvalue()).encode(), "loan-schedule.csv", "text/csv", limits, meta)


def _add_months(d: dt.date, m: int) -> dt.date:
    y, mo = divmod(d.month - 1 + m, 12)
    y += d.year
    mo += 1
    import calendar
    return dt.date(y, mo, min(d.day, calendar.monthrange(y, mo)[1]))


@tool(CAT, "vat-gst-return-summary-calculator", "calc", "VAT / GST Return Summary Calculator", "ឧបករណ៍គណនាសង្ខេបការប្រកាស VAT / GST",
      "Total the VAT or GST you charged on sales and paid on purchases, and see whether you owe tax or get a refund.",
      "បូកសរុប VAT ឬ GST ដែលអ្នកគិតលើការលក់ និងបានបង់លើការទិញ ហើយមើលថាត្រូវបង់ពន្ធ ឬទទួលបានសំណង។",
      [area("sales", "Sales (description | amount | rate % (optional))", "Invoice 1 | 1000 | 10\nInvoice 2 | 2500 | 10\nExport | 800 | 0"), area("purchases", "Purchases (description | amount | rate % (optional))", "Supplies | 600 | 10\nRent | 1100 | 10", required=False),
       num("default_rate", "Rate when a line has none (%)", 10.0, 0, 100), sel("amounts", "Amounts are", "net", [("net", "Without tax (net)"), ("gross", "With tax included (gross)")])])
def vat_gst_return_summary_calculator(p, files_in, limits):
    dr = D(p["default_rate"])

    def side(raw, label):
        tot_net = tot_tax = Decimal(0)
        by: dict[str, list] = {}
        for n, a, t in _pairs(raw, label, allow_empty=True):
            rate = D(t.rstrip("%"), f"The rate on '{n}'") if t else dr
            if not 0 <= rate <= 100:
                raise err("INVALID_RATE", f"The rate on '{n}' must be between 0 and 100.")
            net = a / (1 + rate / 100) if p["amounts"] == "gross" else a
            tax = a - net if p["amounts"] == "gross" else a * rate / 100
            tot_net, tot_tax = tot_net + net, tot_tax + tax
            row = by.setdefault(str(rate.normalize()), [Decimal(0), Decimal(0)])
            row[0] += net
            row[1] += tax
        return tot_net, tot_tax, [{"rate": f"{k}%", "net": str(q2(v[0])), "tax": str(q2(v[1]))} for k, v in sorted(by.items(), key=lambda t: float(t[0]))]
    sn, st_, sb = side(p["sales"], "Sales")
    pn, pt, pb = side(p["purchases"], "Purchases")
    due = q2(st_) - q2(pt)
    return rep(p, {"answer": f"Tax to pay: {due}" if due >= 0 else f"Refund due: {abs(due)}", "outputTax": str(q2(st_)), "inputTax": str(q2(pt)), "netTaxDue": str(due), "position": "pay" if due > 0 else ("refund" if due < 0 else "nil"),
                   "salesNet": str(q2(sn)), "purchasesNet": str(q2(pn)), "salesByRate": sb, "purchasesByRate": pb, "note": "A summary for planning. Use your tax authority's form to file."}, limits)


@tool(CAT, "currency-exchange-gain-loss-calculator", "calc", "Currency Exchange Gain/Loss Calculator", "ឧបករណ៍គណនាចំណេញខាតពីអត្រាប្តូរប្រាក់",
      "Work out the foreign exchange gain or loss on an invoice or bill that was booked at one rate and settled at another.",
      "គណនាចំណេញ ឬខាតពីអត្រាប្តូរប្រាក់លើវិក្កយបត្រ ឬវិក្កយបត្រទិញដែលកត់ត្រាតាមអត្រាមួយ ហើយទូទាត់តាមអត្រាមួយទៀត។",
      [num("amount", "Amount in the foreign currency", 10000.0, 0.01, 1000000000), sel("kind", "This is money you", "receive", [("receive", "Will receive (receivable)"), ("pay", "Will pay (payable)")]), num("booked_rate", "Rate when booked (home per 1 foreign)", 4.1, 0.0000001, 1000000), num("settle_rate", "Rate when settled or at period end", 4.2, 0.0000001, 1000000),
       text("home", "Home currency", "USD", "USD", "USD"), text("foreign", "Foreign currency", "EUR", "EUR", "EUR")])
def currency_exchange_gain_loss_calculator(p, files_in, limits):
    a, b, s = D(p["amount"]), D(p["booked_rate"]), D(p["settle_rate"])
    booked, settled = a * b, a * s
    diff = settled - booked if p["kind"] == "receive" else booked - settled
    pct = diff / booked * 100 if booked else Decimal(0)
    word = "gain" if diff > 0 else ("loss" if diff < 0 else "no difference")
    return rep(p, {"answer": f"Exchange {word} of {abs(q2(diff))} {p['home'].strip()}", "result": word, "gainOrLoss": str(q2(diff)), "percentOfBooked": f"{pct.quantize(TWO)}%", "bookedValue": f"{q2(booked)} {p['home'].strip()}", "settledValue": f"{q2(settled)} {p['home'].strip()}",
                   "rateMove": f"{((s - b) / b * 100).quantize(TWO)}%", "journalHint": f"{'Credit' if diff > 0 else 'Debit'} Foreign exchange {'gain' if diff > 0 else 'loss'} {abs(q2(diff))}" if diff else "No entry needed"}, limits)


@tool(CAT, "retained-earnings-statement-calculator", "calc", "Retained Earnings Statement Calculator", "ឧបករណ៍គណនារបាយការណ៍ប្រាក់ចំណេញរក្សាទុក",
      "Roll opening retained earnings forward with net income, dividends and adjustments to get the closing balance and payout ratio.",
      "បន្តប្រាក់ចំណេញរក្សាទុកដើមគ្រាជាមួយប្រាក់ចំណេញសុទ្ធ ភាគលាភ និងការកែតម្រូវ ដើម្បីបានសមតុល្យចុងគ្រា និងអត្រាបែងចែក។",
      [num("opening", "Opening retained earnings", 40000.0, -1000000000, 1000000000), num("net_income", "Net income (loss is negative)", 25000.0, -1000000000, 1000000000), num("dividends", "Dividends paid", 8000.0, 0, 1000000000), num("adjustments", "Prior-period adjustments (+ or -)", 0.0, -1000000000, 1000000000),
       text("period", "Period", "Year ended 31 December 2026", "Year ended", "Year ended 31 December 2026")])
def retained_earnings_statement_calculator(p, files_in, limits):
    o, n, d, a = D(p["opening"]), D(p["net_income"]), D(p["dividends"]), D(p["adjustments"])
    close = o + a + n - d
    payout = d / n * 100 if n > 0 else None
    return rep(p, {"answer": f"Closing retained earnings {q2(close)}", "closing": str(q2(close)), "openingAdjusted": str(q2(o + a)), "change": str(q2(close - o)), "payoutRatio": f"{payout.quantize(TWO)}%" if payout is not None else "n/a (no profit)",
                   "retentionRatio": f"{(100 - payout).quantize(TWO)}%" if payout is not None else "n/a (no profit)", "statement": [{"line": "Opening balance", "amount": str(q2(o))}, {"line": "Prior-period adjustments", "amount": str(q2(a))}, {"line": "Net income", "amount": str(q2(n))}, {"line": "Dividends", "amount": str(-q2(d))}, {"line": "Closing balance", "amount": str(q2(close))}],
                   "warning": "Dividends exceed available earnings." if close < 0 else ""}, limits)
