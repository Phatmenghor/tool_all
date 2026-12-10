/* All 20 Accounting & Invoicing Tools (100% browser-side, port of acct_tools.py). */
import DecimalBase from "decimal.js";
import ExcelJS from "exceljs";
import { styleTableSheet } from "@/lib/excel-style";
import catalog from "../specs/accounting-invoicing-tools.json";
import { addDays, daysInMonth, iso, parseIsoDate, toOrdinal, type Ymd } from "../shared/dates";
import { SequenceMatcher } from "../shared/difflib";
import { asciiStem, D, Dec, docTotals, money, parseItems, q2, q2Str, qtyFmt, tRows } from "../shared/doc-common";
import { buildPdfDoc } from "../shared/pdf-doc";
import { formatG } from "../shared/py";
import { csvRead } from "../shared/pytext";
import { FileOut, TextOut } from "../shared/report";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const gFmt = (x: number) => formatG(x, 6);

function parseDate(v: string, label = "The date"): Ymd {
  const s = String(v ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw xErr("INVALID_DATE", `${label} must be a real date like 2026-03-31.`);
  const d = parseIsoDate(s);
  if (!d) throw xErr("INVALID_DATE", `${label} must be a real date like 2026-03-31.`);
  return d;
}

function addMonths(d: Ymd, m: number): Ymd {
  const total = d.m - 1 + m;
  const y = d.y + Math.floor(total / 12);
  const mo = (((total % 12) + 12) % 12) + 1;
  return { y, m: mo, d: Math.min(d.d, daysInMonth(y, mo)) };
}

function intWords(n: number): string {
  const ones = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
  const tens = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
  const below1000 = (x: number): string => {
    const out: string[] = [];
    if (x >= 100) {
      out.push(`${ones[Math.floor(x / 100)]} hundred`);
      x %= 100;
    }
    if (x >= 20) {
      out.push(tens[Math.floor(x / 10)] + (x % 10 ? `-${ones[x % 10]}` : ""));
    } else if (x || !out.length) {
      out.push(ones[x]);
    }
    return out.join(" ");
  };
  if (n === 0) return "zero";
  const parts: string[] = [];
  for (const [v, name] of [
    [1e9, "billion"],
    [1e6, "million"],
    [1000, "thousand"],
  ] as [number, string][]) {
    if (n >= v) {
      parts.push(`${below1000(Math.floor(n / v))} ${name}`);
      n %= v;
    }
  }
  if (n) parts.push(below1000(n));
  return parts.join(" ");
}

function amountWords(d: DecimalBase, unit = "dollars", sub = "cents"): string {
  const q = q2(d);
  const whole = q.trunc().toNumber();
  const cents = q.minus(whole).mul(100).trunc().toNumber();
  return `${intWords(whole)} ${unit}${cents ? ` and ${intWords(cents)} ${sub}` : ""} only`;
}

async function sourceText(p: Record<string, any>, files: File[], field = "rows"): Promise<string> {
  if (files.length) {
    const buf = new Uint8Array(await files[0].arrayBuffer());
    try {
      const dec = new TextDecoder("utf-8", { fatal: true });
      return dec.decode(buf).replace(/^\ufeff/, "");
    } catch {
      throw xErr("INVALID_FILE", "The file must be UTF-8 text (CSV or JSON).");
    }
  }
  if (!String(p[field] ?? "").trim()) throw xErr("EMPTY_INPUT", "Add a CSV file or paste the rows.");
  return String(p[field]);
}

function parseTable(raw: string, header = true, minCols = 2, label = "rows") {
  const rows = csvRead(String(raw ?? "").trim()).filter((r) => r.some((c) => c.trim()));
  if (!rows.length) throw xErr("EMPTY_INPUT", `Please paste at least one row of ${label}.`);
  const heads = header ? rows[0].map((c) => c.trim()) : [];
  const data = header ? rows.slice(1) : rows;
  if (!data.length) throw xErr("EMPTY_INPUT", `Please include data rows below the header for ${label}.`);
  if (Math.max(...data.map((r) => r.length)) < minCols) {
    throw xErr("TOO_FEW_COLUMNS", `Expected at least ${minCols} columns in ${label}.`);
  }
  return { heads, rows: data };
}

function findCol(heads: string[], names: string[], required = true): number {
  const low = heads.map((h) => h.trim().toLowerCase().replace(/ /g, "_"));
  for (const n of names) {
    const i = low.indexOf(n);
    if (i >= 0) return i;
  }
  if (required) throw xErr("MISSING_COLUMN", `The data needs a '${names[0]}' column. Found: ${heads.join(", ").slice(0, 80)}.`);
  return -1;
}

function csvEncode(rows: string[][], lineterminator = "\n"): string {
  return (
    rows
      .map((r) =>
        r
          .map((c) => {
            const s = String(c);
            return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(","),
      )
      .join(lineterminator) + lineterminator
  );
}

const tblRows = (items: ReturnType<typeof parseItems>, cur: string) =>
  items.map((it, i) => [`${i + 1}. ${it.desc}`, qtyFmt(it.qty), money(it.price, cur), money(q2(it.qty.mul(it.price)), cur)]);

function parseBrackets(raw: string, label = "brackets"): [DecimalBase, DecimalBase][] {
  const out: [DecimalBase, DecimalBase][] = [];
  for (const ln of linesOf(raw, 30)) {
    const idx = ln.indexOf("|");
    const a = idx >= 0 ? ln.slice(0, idx) : ln;
    const b = idx >= 0 ? ln.slice(idx + 1) : "";
    out.push([D(a, `The start of a ${label.slice(0, -1)}`), D(b, `The rate of a ${label.slice(0, -1)}`)]);
  }
  if (!out.length) throw xErr("NO_BRACKETS", "Please add at least one line like: 0 | 0");
  out.sort((x, y) => (x[0].lt(y[0]) ? -1 : x[0].gt(y[0]) ? 1 : x[1].lt(y[1]) ? -1 : 1));
  if (!out[0][0].isZero()) throw xErr("INVALID_BRACKETS", "The first bracket must start at 0.");
  if (new Set(out.map((x) => x[0].toString())).size !== out.length) throw xErr("INVALID_BRACKETS", "Two brackets start at the same amount.");
  if (out.some(([, r]) => r.lt(0) || r.gt(100))) throw xErr("INVALID_BRACKETS", "Rates must be between 0 and 100.");
  return out;
}

function applyTiers(amount: DecimalBase, brackets: [DecimalBase, DecimalBase][]) {
  const rows: Record<string, string>[] = [];
  let tax = new Dec(0);
  for (let i = 0; i < brackets.length; i++) {
    const [lo, rate] = brackets[i];
    const hi = i + 1 < brackets.length ? brackets[i + 1][0] : null;
    const capAmt = hi !== null && hi.lt(amount) ? hi : amount;
    const part = capAmt.minus(lo);
    if (part.lte(0)) continue;
    const t = part.mul(rate).div(100);
    tax = tax.plus(t);
    rows.push({
      from: q2Str(lo),
      to: hi !== null ? q2Str(hi) : "and above",
      "rate %": gFmt(rate.toNumber()),
      "amount in bracket": q2Str(part),
      result: q2Str(t),
    });
  }
  return { rows, tax };
}

function parsePairs(raw: string, label: string, allowEmpty = false): [string, DecimalBase, string][] {
  const out: [string, DecimalBase, string][] = [];
  const lns = linesOf(raw, 100);
  for (let i = 0; i < lns.length; i++) {
    const parts = lns[i].split("|").map((x) => x.trim());
    if (parts.length < 2) throw xErr("INVALID_LINE", `${label} line ${i + 1} ('${lns[i].slice(0, 40)}') needs: name | amount.`);
    out.push([parts[0] || `Line ${i + 1}`, D(parts[1], `The amount on ${label.toLowerCase()} line ${i + 1}`), (parts[2] ?? "").toLowerCase()]);
  }
  if (!out.length && !allowEmpty) throw xErr("NO_ITEMS", `Please add at least one line under ${label.toLowerCase()}.`);
  return out;
}

async function stmtPdf(
  p: Record<string, any>,
  title: string,
  sections: [string, [string, DecimalBase][]][],
  totalsRows: [string, string][],
  name: string,
  meta: Record<string, unknown>,
  companyKey = "company",
) {
  const cur = String(p.currency).trim();
  const rows: string[][] = [];
  for (const [head, lines] of sections) {
    rows.push([head.toUpperCase(), "", "", ""]);
    for (const [n, v] of lines) rows.push([n, "", "", money(v, cur)]);
  }
  const pdf = await buildPdfDoc({
    title,
    fromBlock: p[companyKey],
    toBlock: "",
    meta: [["Period", p.period]],
    columns: ["Account", "", "", "Amount"],
    rows,
    colWidths: [0.6, 0.05, 0.05, 0.3],
    totalsRows,
    sections: [],
    accent: "#374151",
    footer: title,
    paper: p.paper,
  });
  return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), name, meta);
}

const decNorm = (d: DecimalBase) => d.toFixed().replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
const pyDecNorm = (d: DecimalBase) => {
  const s = decNorm(d);
  const m = /^(-?[1-9]\d*?)(0+)$/.exec(s);
  return m ? `${m[1]}E+${m[2].length}` : s;
};

export const ACCT_ENGINES = xkitEngine(catalog, {
  "pdf-invoice-generator": async (p) => {
    const items = parseItems(p.items);
    const t = docTotals(items, D(p.tax, "Tax"), p.discount_kind, D(p.discount, "The discount"), D(p.shipping, "Shipping"));
    const d = parseDate(p.date, "The invoice date");
    const due = addDays(d, p.terms);
    const cur = String(p.currency).trim();
    const pdf = await buildPdfDoc({
      title: "Invoice",
      fromBlock: p.from_block,
      toBlock: p.to_block,
      meta: [
        ["Invoice no.", p.number],
        ["Date", iso(d)],
        ["Due", iso(due)],
        ["Terms", p.terms ? `Net ${p.terms}` : "Due on receipt"],
      ],
      columns: ["Description", "Qty", "Unit price", "Amount"],
      rows: tblRows(items, cur),
      colWidths: [0.52, 0.12, 0.17, 0.19],
      totalsRows: tRows(t, cur, p, [["Total due", money(t.total, cur)]]),
      sections: [["Notes", p.notes]],
      accent: p.accent,
      footer: `Invoice ${p.number}`,
      paper: p.paper,
    });
    return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), `invoice-${asciiStem(`${p.number}.pdf`, "invoice")}.pdf`, {
      total: money(t.total, cur),
      subtotal: t.subtotal.toFixed(2),
      tax: t.tax.toFixed(2),
      dueDate: iso(due),
      lineItems: items.length,
    });
  },

  "pdf-receipt-generator": async (p) => {
    const items = parseItems(p.items);
    const t = docTotals(items, D(p.tax, "Tax"), p.discount_kind, D(p.discount, "The discount"), D(p.shipping, "Shipping"));
    const d = parseDate(p.date, "The payment date");
    const cur = String(p.currency).trim();
    const methodCap = String(p.method).charAt(0).toUpperCase() + String(p.method).slice(1).toLowerCase();
    const pdf = await buildPdfDoc({
      title: "Receipt",
      fromBlock: p.from_block,
      toBlock: p.payer,
      toLabel: "Received from",
      meta: [
        ["Receipt no.", p.number],
        ["Date", iso(d)],
        ["Method", methodCap],
        ["Reference", p.reference],
      ],
      columns: ["Description", "Qty", "Unit price", "Amount"],
      rows: tblRows(items, cur),
      colWidths: [0.52, 0.12, 0.17, 0.19],
      totalsRows: tRows(t, cur, p, [["Amount paid", money(t.total, cur)]]),
      sections: [
        ["Amount in words", amountWords(t.total)],
        ["Status", "PAID IN FULL"],
      ],
      accent: p.accent,
      footer: `Receipt ${p.number}`,
      paper: p.paper,
    });
    return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), `receipt-${asciiStem(`${p.number}.pdf`, "receipt")}.pdf`, {
      amountPaid: money(t.total, cur),
      method: p.method,
      lineItems: items.length,
    });
  },

  "credit-note-pdf-generator": async (p) => {
    const items = parseItems(p.items);
    const t = docTotals(items, D(p.tax, "Tax"), p.discount_kind, D(p.discount, "The discount"), D(p.shipping, "Shipping"));
    const d = parseDate(p.date, "The date");
    const od = parseDate(p.invoice_date, "The original invoice date");
    if (toOrdinal(d) < toOrdinal(od)) throw xErr("INVALID_DATES", "A credit note cannot be dated before the invoice it refers to.");
    const cur = String(p.currency).trim();
    const pdf = await buildPdfDoc({
      title: "Credit note",
      fromBlock: p.from_block,
      toBlock: p.to_block,
      toLabel: "Credit to",
      meta: [
        ["Credit note no.", p.number],
        ["Date", iso(d)],
        ["Original invoice", `${p.invoice_no} (${iso(od)})`],
      ],
      columns: ["Description", "Qty", "Unit price", "Amount"],
      rows: tblRows(items, cur),
      colWidths: [0.52, 0.12, 0.17, 0.19],
      totalsRows: tRows(t, cur, p, [["Total credit", money(t.total, cur)]]),
      sections: [
        ["Reason", p.reason],
        ["Settlement", p.settle === "refund" ? "Refunded to the customer." : "Kept as credit on the customer's account."],
      ],
      accent: p.accent,
      footer: `Credit note ${p.number}`,
      paper: p.paper,
    });
    return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), `credit-note-${asciiStem(`${p.number}.pdf`, "credit")}.pdf`, {
      totalCredit: money(t.total, cur),
      originalInvoice: p.invoice_no,
    });
  },

  "expense-ledger-csv-summarizer": async (p, files) => {
    const { heads, rows } = parseTable(await sourceText(p, files), true, 3, "expenses");
    const di = findCol(heads, ["date"]);
    const ci = findCol(heads, ["category", "type", "account"]);
    const ai = findCol(heads, ["amount", "total", "value"]);
    const de = findCol(heads, ["description", "memo", "note", "details"], false);
    const bycat: Record<string, DecimalBase> = {};
    const bymonth: Record<string, DecimalBase> = {};
    const grid: Record<string, DecimalBase> = {};
    const items: [DecimalBase, string, string, string][] = [];
    rows.forEach((r, idx) => {
      const n = idx + 2;
      const d = parseDate(String(r[di]), `The date on row ${n}`);
      const a = D(r[ai], `The amount on row ${n}`);
      const c = String(r[ci]).trim() || "(none)";
      const m = `${d.y}-${String(d.m).padStart(2, "0")}`;
      bycat[c] = (bycat[c] ?? new Dec(0)).plus(a);
      bymonth[m] = (bymonth[m] ?? new Dec(0)).plus(a);
      const gk = `${m}\0${c}`;
      grid[gk] = (grid[gk] ?? new Dec(0)).plus(a);
      items.push([a, iso(d), c, de >= 0 ? String(r[de]).trim() : ""]);
    });
    const total = Object.values(bycat).reduce((a, b) => a.plus(b), new Dec(0));
    const cats = Object.entries(bycat).sort((a, b) => (b[1].gt(a[1]) ? 1 : b[1].lt(a[1]) ? -1 : 0));
    const months = Object.entries(bymonth).sort((a, b) => a[0].localeCompare(b[0]));
    const top = [...items].sort((a, b) => (b[0].gt(a[0]) ? 1 : b[0].lt(a[0]) ? -1 : 0)).slice(0, p.top);
    if (p.format === "xlsx") {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("By category");
      ws.addRow(["Category", "Total", "Share %"]);
      for (const [c, v] of cats) {
        ws.addRow([c, Number(q2Str(v)), !total.isZero() ? Number(q2Str(v.div(total).mul(100))) : 0]);
      }
      styleTableSheet(ws);
      ws.addRow(["Total", Number(q2Str(total)), 100]).font = { bold: true };
      const w2 = wb.addWorksheet("By month");
      w2.addRow(["Month", ...cats.map(([c]) => c), "Total"]);
      for (const [m, v] of months) {
        w2.addRow([m, ...cats.map(([c]) => Number(q2Str(grid[`${m}\0${c}`] ?? new Dec(0)))), Number(q2Str(v))]);
      }
      const w3 = wb.addWorksheet("Biggest items");
      w3.addRow(["Date", "Category", "Amount", "Description"]);
      for (const [a, d, c, ds] of top) w3.addRow([d, c, Number(q2Str(a)), ds]);
      styleTableSheet(w2);
      styleTableSheet(w3);
      const buf = await wb.xlsx.writeBuffer();
      return new FileOut(
        new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        "expense-summary.xlsx",
        { total: q2Str(total), categories: cats.length, months: months.length },
      );
    }
    return {
      answer: `Total ${q2Str(total)} across ${cats.length} categories`,
      total: q2Str(total),
      expenses: items.length,
      categories: cats.length,
      months: months.length,
      byCategory: cats.map(([c, v]) => ({ category: c, total: q2Str(v), "share %": !total.isZero() ? q2Str(v.div(total).mul(100)) : "0.00" })),
      byMonth: months.map(([m, v]) => ({ month: m, total: q2Str(v) })),
      biggestItems: top.map(([a, d, c, ds]) => ({ date: d, category: c, amount: q2Str(a), description: ds })),
    };
  },

  "asset-depreciation-calculator": (p) => {
    const cost = D(p.cost);
    const salv = D(p.salvage);
    const n = p.life;
    if (salv.gte(cost)) throw xErr("INVALID_SALVAGE", "The salvage value must be less than the cost.");
    const base = cost.minus(salv);
    const rows: Record<string, unknown>[] = [];
    let acc = new Dec(0);
    let book = cost;
    for (let y = 1; y <= n; y++) {
      let dep: DecimalBase;
      if (p.method === "sl") dep = base.div(n);
      else if (p.method === "ddb") {
        const d1 = book.mul(2).div(n);
        const d2 = book.minus(salv);
        dep = d1.lt(d2) ? d1 : d2;
      } else {
        dep = base.mul(n - y + 1).div((n * (n + 1)) / 2);
      }
      dep = q2(dep);
      if (y === n && p.method !== "ddb") dep = q2(base.minus(acc));
      acc = acc.plus(dep);
      book = cost.minus(acc);
      rows.push({ year: p.start_year + y - 1, depreciation: dep.toFixed(2), accumulated: q2Str(acc), "book value": q2Str(book) });
    }
    const methodNames: Record<string, string> = { sl: "Straight-line", ddb: "Double declining balance", syd: "Sum-of-years'-digits" };
    return {
      answer: `Year 1 depreciation ${rows[0].depreciation}`,
      method: methodNames[p.method],
      depreciableAmount: q2Str(base),
      totalDepreciation: q2Str(acc),
      finalBookValue: q2Str(book),
      schedule: rows,
    };
  },

  "accounts-receivable-aging-analyzer": async (p, files) => {
    const { heads, rows } = parseTable(await sourceText(p, files), true, 3, "invoices");
    const ii = findCol(heads, ["invoice", "invoice_no", "number", "id"]);
    const ci = findCol(heads, ["customer", "client", "name"]);
    const ai = findCol(heads, ["amount", "balance", "total", "outstanding"]);
    const di = findCol(heads, ["due_date", "due", "duedate"]);
    let asof: Ymd;
    if (String(p.as_of).trim()) {
      asof = parseDate(p.as_of, "The as-of date");
    } else {
      const now = new Date();
      asof = { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
    }
    const names = ["Not yet due", "0-30 days", "31-60 days", "61-90 days", "90+ days"];
    const tot = Array.from({ length: 5 }, () => new Dec(0));
    const cust: Record<string, DecimalBase[]> = {};
    const detail: Record<string, unknown>[] = [];
    rows.forEach((r, idx) => {
      const n = idx + 2;
      const a = D(r[ai], `The amount on row ${n}`);
      const due = parseDate(String(r[di]), `The due date on row ${n}`);
      const late = toOrdinal(asof) - toOrdinal(due);
      const b = late < 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : late <= 90 ? 3 : 4;
      tot[b] = tot[b].plus(a);
      const cname = String(r[ci]).trim();
      if (!cust[cname]) cust[cname] = Array.from({ length: 5 }, () => new Dec(0));
      cust[cname][b] = cust[cname][b].plus(a);
      detail.push({ invoice: String(r[ii]), customer: cname, amount: q2Str(a), "days past due": Math.max(late, 0), bucket: names[b] });
    });
    const grand = tot.reduce((a, b) => a.plus(b), new Dec(0));
    const summary = names.map((nm, i) => ({
      bucket: nm,
      amount: q2Str(tot[i]),
      "share %": !grand.isZero() ? q2Str(tot[i].div(grand).mul(100)) : "0.00",
    }));
    const cr = Object.entries(cust)
      .map(([c, v]) => {
        const sumC = v.reduce((a, b) => a.plus(b), new Dec(0));
        return {
          customer: c,
          ...Object.fromEntries(names.map((nm, i) => [nm, q2Str(v[i])])),
          total: q2Str(sumC),
          _sum: sumC,
        };
      })
      .sort((a, b) => (b._sum.gt(a._sum) ? 1 : b._sum.lt(a._sum) ? -1 : 0))
      .map(({ _sum, ...rest }) => rest);
    const overdue = tot.slice(1).reduce((a, b) => a.plus(b), new Dec(0));
    return {
      answer: `${q2Str(overdue)} overdue of ${q2Str(grand)} outstanding`,
      asOf: iso(asof),
      invoices: detail.length,
      totalOutstanding: q2Str(grand),
      totalOverdue: q2Str(overdue),
      overdueShare: `${!grand.isZero() ? q2Str(overdue.div(grand).mul(100)) : 0}%`,
      agingSummary: summary,
      byCustomer: cr,
      invoiceDetail: detail.slice(0, 500),
    };
  },

  "break-even-unit-economics-calculator": (p) => {
    const fx = D(p.fixed);
    const pr = D(p.price);
    const vr = D(p.variable);
    const cm = pr.minus(vr);
    if (cm.lte(0)) throw xErr("NO_CONTRIBUTION", "The price must be higher than the variable cost per unit, otherwise you lose money on every sale.");
    const be = fx.div(cm).toDecimalPlaces(0, DecimalBase.ROUND_CEIL).toNumber();
    const tgt = D(p.target);
    const need = fx.plus(tgt).div(cm).toDecimalPlaces(0, DecimalBase.ROUND_CEIL).toNumber();
    const data: Record<string, unknown> = {
      answer: `Break even at ${be.toLocaleString("en-US")} units`,
      contributionPerUnit: q2Str(cm),
      contributionMargin: `${q2Str(cm.div(pr).mul(100))}%`,
      breakEvenUnits: be,
      breakEvenRevenue: q2Str(new Dec(be).mul(pr)),
      unitsForTargetProfit: need,
      revenueForTargetProfit: q2Str(new Dec(need).mul(pr)),
    };
    if (p.expected) {
      const e = D(p.expected);
      const profit = e.mul(cm).minus(fx);
      data.expectedProfit = q2Str(profit);
      data.marginOfSafety = !e.isZero() ? `${q2Str(e.minus(be).div(e).mul(100))}%` : "n/a";
    }
    return data;
  },

  "net-to-gross-tax-reverse-calculator": (p) => {
    const a = D(p.amount);
    const t = D(p.tax).div(100);
    const w = D(p.withholding).div(100);
    let base: DecimalBase;
    let total: DecimalBase;
    if (p.mode === "from-total") {
      base = a.div(new Dec(1).plus(t));
      total = a;
    } else {
      const denom = new Dec(1).plus(t).minus(w);
      if (denom.lte(0)) throw xErr("INVALID_RATES", "The withholding rate is too high compared with the tax rate.");
      base = a.div(denom);
      total = base.mul(new Dec(1).plus(t));
    }
    const tax = total.minus(base);
    const wh = base.mul(w);
    return {
      answer: `Price before tax ${q2Str(base)}`,
      priceBeforeTax: q2Str(base),
      taxAmount: q2Str(tax),
      invoiceTotal: q2Str(total),
      withholdingTax: q2Str(wh),
      netReceived: q2Str(total.minus(wh)),
      effectiveTaxOnTotal: `${q2Str(tax.div(total).mul(100))}%`,
    };
  },

  "payroll-deduction-net-pay-calculator": (p) => {
    const g = D(p.gross);
    const ot = q2(g.div(D(p.hours)).mul(D(p.overtime_hours)).mul(D(p.overtime_rate)));
    const total = g.plus(ot);
    const emp = q2(total.mul(D(p.employee_pct)).div(100));
    const taxable = total.minus(emp);
    const { rows, tax: rawTax } = applyTiers(taxable, parseBrackets(p.brackets));
    const tax = q2(rawTax);
    const net = total.minus(emp).minus(tax).minus(D(p.other));
    const er = q2(total.mul(D(p.employer_pct)).div(100));
    return {
      answer: `Net pay ${q2Str(net)}`,
      basePay: q2Str(g),
      overtimePay: ot.toFixed(2),
      grossTotal: q2Str(total),
      employeeContribution: emp.toFixed(2),
      taxableIncome: q2Str(taxable),
      incomeTax: tax.toFixed(2),
      otherDeductions: q2Str(D(p.other)),
      netPay: q2Str(net),
      employerContribution: er.toFixed(2),
      employerTotalCost: q2Str(total.plus(er)),
      taxByBracket: rows,
    };
  },

  "commission-tiered-payout-calculator": (p) => {
    const s = D(p.sales);
    let pay: DecimalBase;
    let rows: Record<string, string>[];
    if (p.mode === "flat") {
      const fr = D(p.flat_rate);
      pay = s.mul(fr).div(100);
      rows = [{ from: "0.00", to: "and above", "rate %": gFmt(fr.toNumber()), "amount in bracket": q2Str(s), result: q2Str(pay) }];
    } else {
      const br = parseBrackets(p.tiers, "tiers");
      if (p.mode === "marginal") {
        ({ rows, tax: pay } = applyTiers(s, br));
      } else {
        const matched = br.filter(([lo]) => s.gte(lo));
        const rate = matched[matched.length - 1][1];
        pay = s.mul(rate).div(100);
        rows = [{ from: "0.00", to: "and above", "rate %": gFmt(rate.toNumber()), "amount in bracket": q2Str(s), result: q2Str(pay) }];
      }
    }
    let capped = false;
    if (p.cap && pay.gt(D(p.cap))) {
      pay = D(p.cap);
      capped = true;
    }
    return {
      answer: `Commission ${q2Str(pay)}`,
      sales: q2Str(s),
      commission: q2Str(pay),
      effectiveRate: `${!s.isZero() ? q2Str(pay.div(s).mul(100)) : 0}%`,
      capApplied: capped ? "yes" : "no",
      breakdown: rows,
    };
  },

  "cash-flow-runway-burn-rate-calculator": (p) => {
    const cash = D(p.cash);
    let rev = D(p.revenue);
    let exp = D(p.expenses);
    const rg = new Dec(1).plus(D(p.revenue_growth).div(100));
    const eg = new Dec(1).plus(D(p.expense_growth).div(100));
    const start = parseDate(p.start, "The start date");
    const rows: Record<string, unknown>[] = [];
    let month = 0;
    let zero: number | null = null;
    let frac: DecimalBase | null = null;
    let bal = cash;
    while (month < 120) {
      const net = rev.minus(exp);
      const nw = bal.plus(net);
      if (month < 24) {
        rows.push({
          month: month + 1,
          revenue: q2Str(rev),
          spending: q2Str(exp),
          net: q2Str(net),
          "cash at end": q2Str(nw.gt(0) ? nw : new Dec(0)),
        });
      }
      if (nw.lte(0) && zero === null) {
        frac = new Dec(month).plus(net.lt(0) ? bal.div(net.neg()) : new Dec(0));
        zero = month + 1;
        break;
      }
      bal = nw;
      rev = rev.mul(rg);
      exp = exp.mul(eg);
      month++;
    }
    const firstNet = D(p.revenue).minus(D(p.expenses));
    if (zero === null || frac === null) {
      return {
        answer: "Cash lasts beyond 10 years (cash positive or very slow burn)",
        netBurnMonth1: q2Str(firstNet.neg()),
        runwayMonths: "more than 120",
        zeroCashDate: "none within 10 years",
        cashAfter120Months: q2Str(bal),
        projection: rows,
      };
    }
    const days = frac.mul(new Dec("30.4375")).trunc().toNumber();
    const d0 = addDays(start, days);
    return {
      answer: `About ${q2Str(frac)} months of cash left`,
      netBurnMonth1: q2Str(firstNet.neg()),
      runwayMonths: q2Str(frac),
      zeroCashDate: iso(d0),
      monthsProjected: rows.length,
      projection: rows,
    };
  },

  "bank-reconciliation-matcher": (p) => {
    const parseTxns = (raw: string, label: string) => {
      const parsed = parseTable(raw, false, 2, label);
      let heads = parsed.heads;
      let rows = parsed.rows;
      if (!rows[0]?.some((h) => ["date", "amount"].includes(h.toLowerCase().trim()))) {
        heads = ["date", "description", "amount"].slice(0, rows[0].length);
        for (let i = 3; i < rows[0].length; i++) heads.push(`col${i}`);
      } else {
        heads = rows[0].map((c) => c.trim());
        rows = rows.slice(1);
      }
      const di = findCol(heads, ["date"]);
      const ai = findCol(heads, ["amount", "value", "total"]);
      const de = findCol(heads, ["description", "memo", "details", "reference", "narrative"], false);
      return rows.map((r, idx) => ({
        date: parseDate(String(r[di]), `The date in ${label} row ${idx + 1}`),
        amount: D(r[ai], `The amount in ${label} row ${idx + 1}`),
        desc: de >= 0 ? String(r[de]).trim() : "",
        row: idx + 1,
      }));
    };
    const a = parseTxns(p.statement, "statement");
    const b = parseTxns(p.book, "book");
    if (a.length > 5000 || b.length > 5000) throw xErr("TOO_MANY_ROWS", "Each list can have at most 5,000 rows.");
    const tol = p.days;
    const usedB = new Set<number>();
    const matched: Record<string, string>[] = [];
    const diffs: Record<string, string>[] = [];
    const left: typeof a = [];
    for (const x of a) {
      let hit: number | null = null;
      for (let j = 0; j < b.length; j++) {
        const y = b[j];
        if (!usedB.has(j) && x.amount.eq(y.amount) && Math.abs(toOrdinal(x.date) - toOrdinal(y.date)) <= tol) {
          if (hit === null || Math.abs(toOrdinal(x.date) - toOrdinal(y.date)) < Math.abs(toOrdinal(x.date) - toOrdinal(b[hit].date))) {
            hit = j;
          }
        }
      }
      if (hit === null) left.push(x);
      else {
        usedB.add(hit);
        matched.push({ "bank date": iso(x.date), "book date": iso(b[hit].date), description: x.desc.slice(0, 40), amount: q2Str(x.amount) });
      }
    }
    const missBank: Record<string, string>[] = [];
    for (const x of left) {
      let best: number | null = null;
      let score = 0.0;
      for (let j = 0; j < b.length; j++) {
        const y = b[j];
        if (usedB.has(j) || Math.abs(toOrdinal(x.date) - toOrdinal(y.date)) > Math.max(tol, 7)) continue;
        let sc = 0.0;
        if (x.desc && y.desc) {
          const sa = Array.from(x.desc.toLowerCase());
          const sb = Array.from(y.desc.toLowerCase());
          const sm = new SequenceMatcher(sa, sb, false);
          let eq = 0;
          for (const [tag, i1, i2] of sm.getOpcodes()) {
            if (tag === "equal") eq += i2 - i1;
          }
          sc = sa.length + sb.length ? (2 * eq) / (sa.length + sb.length) : 1.0;
        }
        if (sc > score && sc >= 0.6) {
          best = j;
          score = sc;
        }
      }
      if (best === null) {
        missBank.push({ date: iso(x.date), description: x.desc.slice(0, 40), amount: q2Str(x.amount) });
      } else {
        usedB.add(best);
        diffs.push({
          description: x.desc.slice(0, 40),
          "bank amount": q2Str(x.amount),
          "book amount": q2Str(b[best].amount),
          difference: q2Str(x.amount.minus(b[best].amount)),
        });
      }
    }
    const missBook = b
      .filter((_, j) => !usedB.has(j))
      .map((y) => ({ date: iso(y.date), description: y.desc.slice(0, 40), amount: q2Str(y.amount) }));
    const bankTot = a.reduce((acc, x) => acc.plus(x.amount), new Dec(0));
    const bookTot = b.reduce((acc, y) => acc.plus(y.amount), new Dec(0));
    const data: Record<string, unknown> = {
      answer: `${matched.length} matched, ${diffs.length} amount difference(s), ${missBank.length} only in bank, ${missBook.length} only in books`,
      matched: matched.length,
      amountDifferences: diffs.length,
      onlyInBank: missBank.length,
      onlyInBooks: missBook.length,
      bankTotal: q2Str(bankTot),
      bookTotal: q2Str(bookTot),
      unreconciledDifference: q2Str(bankTot.minus(bookTot)),
    };
    if (matched.length) data.matchedList = matched;
    if (diffs.length) data.amountDifferenceList = diffs;
    if (missBank.length) data.onlyInBankList = missBank;
    if (missBook.length) data.onlyInBooksList = missBook;
    return data;
  },

  "double-entry-journal-validator": async (p, files) => {
    const { heads, rows } = parseTable(await sourceText(p, files), true, 4, "journal");
    const ei = findCol(heads, ["entry", "entry_id", "journal", "id"]);
    const ai = findCol(heads, ["account", "account_name"]);
    const di = findCol(heads, ["debit", "dr"]);
    const ci = findCol(heads, ["credit", "cr"]);
    const ent: Record<string, [DecimalBase, DecimalBase]> = {};
    const tb: Record<string, [DecimalBase, DecimalBase]> = {};
    const issues: { row: number; entry: string; problem: string }[] = [];
    rows.forEach((r, idx) => {
      const n = idx + 2;
      const dr = String(r[di] ?? "").trim() ? D(r[di], `The debit on row ${n}`) : new Dec(0);
      const cr = String(r[ci] ?? "").trim() ? D(r[ci], `The credit on row ${n}`) : new Dec(0);
      const acc = String(r[ai]).trim();
      const e = String(r[ei]).trim();
      if (!acc) issues.push({ row: n, entry: e, problem: "No account name" });
      if (dr.lt(0) || cr.lt(0)) issues.push({ row: n, entry: e, problem: "Negative amount (use the other column instead)" });
      if (!dr.isZero() && !cr.isZero()) issues.push({ row: n, entry: e, problem: "Both a debit and a credit on one line" });
      if (dr.isZero() && cr.isZero()) issues.push({ row: n, entry: e, problem: "Line has no amount" });
      ent[e] ??= [new Dec(0), new Dec(0)];
      ent[e][0] = ent[e][0].plus(dr);
      ent[e][1] = ent[e][1].plus(cr);
      tb[acc] ??= [new Dec(0), new Dec(0)];
      tb[acc][0] = tb[acc][0].plus(dr);
      tb[acc][1] = tb[acc][1].plus(cr);
    });
    const tol = p.round ? new Dec("0.005") : new Dec(0);
    const unbalanced: Record<string, string>[] = [];
    for (const [e, [dr, cr]] of Object.entries(ent)) {
      if (dr.minus(cr).abs().gt(tol)) unbalanced.push({ entry: e, debits: q2Str(dr), credits: q2Str(cr), difference: q2Str(dr.minus(cr)) });
    }
    const tdr = Object.values(tb).reduce((a, v) => a.plus(v[0]), new Dec(0));
    const tcr = Object.values(tb).reduce((a, v) => a.plus(v[1]), new Dec(0));
    const trial = Object.entries(tb)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([a, v]) => ({ account: a, debit: q2Str(v[0]), credit: q2Str(v[1]), balance: `${q2Str(v[0].minus(v[1]))}${v[0].gte(v[1]) ? " Dr" : " Cr"}` }));
    const ok = !issues.length && !unbalanced.length && tdr.minus(tcr).abs().lte(tol);
    const data: Record<string, unknown> = {
      answer: ok ? "All entries balance" : `${unbalanced.length} unbalanced entr(ies), ${issues.length} bad line(s)`,
      valid: ok ? "yes" : "no",
      entries: Object.keys(ent).length,
      lines: rows.length,
      totalDebits: q2Str(tdr),
      totalCredits: q2Str(tcr),
      trialBalanceDifference: q2Str(tdr.minus(tcr)),
      trialBalance: trial,
    };
    if (unbalanced.length) data.unbalancedEntries = unbalanced;
    if (issues.length) data.badLines = issues.slice(0, 200);
    return data;
  },

  "petty-cash-voucher-pdf-generator": async (p) => {
    const amt = q2(D(p.amount));
    if (amt.lte(0)) throw xErr("INVALID_AMOUNT", "The amount must be above zero.");
    const d = parseDate(p.date, "The date");
    const cur = String(p.currency).trim();
    const pdf = await buildPdfDoc({
      title: "Petty cash voucher",
      fromBlock: p.company,
      toBlock: p.payee,
      toLabel: "Paid to",
      meta: [
        ["Voucher no.", p.number],
        ["Date", iso(d)],
        ["Account", p.account],
      ],
      columns: ["Purpose", "", "", "Amount"],
      rows: [[p.purpose || "-", "", "", money(amt, cur)]],
      colWidths: [0.6, 0.05, 0.05, 0.3],
      totalsRows: [["Total", money(amt, cur)]],
      sections: [
        ["Amount in words", amountWords(amt)],
        ["Approved by", p.approved],
      ],
      accent: "#374151",
      footer: `Petty cash voucher ${p.number}`,
      paper: p.paper,
    });
    return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), `petty-cash-${asciiStem(`${p.number}.pdf`, "voucher")}.pdf`, {
      amount: money(amt, cur),
      inWords: amountWords(amt),
    });
  },

  "balance-sheet-summary-generator": async (p) => {
    const A = parsePairs(p.assets, "Assets");
    const L = parsePairs(p.liabilities, "Liabilities", true);
    const E = parsePairs(p.equity, "Equity", true);
    const ta = A.reduce((a, [, v]) => a.plus(v), new Dec(0));
    const tl = L.reduce((a, [, v]) => a.plus(v), new Dec(0));
    const te = E.reduce((a, [, v]) => a.plus(v), new Dec(0));
    const ca = A.filter(([, , t]) => t.startsWith("cur")).reduce((a, [, v]) => a.plus(v), new Dec(0));
    const cl = L.filter(([, , t]) => t.startsWith("cur")).reduce((a, [, v]) => a.plus(v), new Dec(0));
    const diff = q2(ta.minus(tl).minus(te));
    const meta = {
      totalAssets: q2Str(ta),
      totalLiabilities: q2Str(tl),
      totalEquity: q2Str(te),
      balanced: diff.isZero() ? "yes" : "no",
      difference: diff.toFixed(2),
      workingCapital: q2Str(ca.minus(cl)),
      currentRatio: !cl.isZero() ? q2Str(ca.div(cl)) : "n/a",
      debtToEquity: !te.isZero() ? q2Str(tl.div(te)) : "n/a",
      equityRatio: !ta.isZero() ? `${q2Str(te.div(ta).mul(100))}%` : "n/a",
    };
    if (p.format === "pdf") {
      const cur = String(p.currency).trim();
      return stmtPdf(
        p,
        "Balance sheet",
        [
          ["Assets", A.map(([n, v]) => [n, v])],
          ["Liabilities", L.map(([n, v]) => [n, v])],
          ["Equity", E.map(([n, v]) => [n, v])],
        ],
        [
          ["Total assets", money(ta, cur)],
          ["Liabilities + equity", money(tl.plus(te), cur)],
        ],
        "balance-sheet.pdf",
        meta,
      );
    }
    return {
      answer: diff.isZero()
        ? "Balanced: assets equal liabilities plus equity"
        : `Out of balance by ${diff.abs().toFixed(2)} (${diff.gt(0) ? "assets are higher" : "liabilities and equity are higher"})`,
      ...meta,
    };
  },

  "profit-loss-income-statement-pdf": async (p) => {
    const R = parsePairs(p.revenue, "Revenue");
    const C = parsePairs(p.cogs, "Cost of sales", true);
    const X = parsePairs(p.expenses, "Operating expenses", true);
    const rev = R.reduce((a, [, v]) => a.plus(v), new Dec(0));
    const cogs = C.reduce((a, [, v]) => a.plus(v), new Dec(0));
    const exp = X.reduce((a, [, v]) => a.plus(v), new Dec(0));
    const gross = rev.minus(cogs);
    const op = rev.minus(cogs).minus(exp);
    const tax = op.gt(0) ? q2(op.mul(D(p.tax_rate)).div(100)) : new Dec(0);
    const net = op.minus(tax);
    const pct = (v: DecimalBase) => (!rev.isZero() ? `${q2Str(v.div(rev).mul(100))}%` : "n/a");
    const meta = {
      revenue: q2Str(rev),
      costOfSales: q2Str(cogs),
      grossProfit: q2Str(gross),
      grossMargin: pct(gross),
      operatingExpenses: q2Str(exp),
      operatingProfit: q2Str(op),
      operatingMargin: pct(op),
      incomeTax: tax.toFixed(2),
      netProfit: q2Str(net),
      netMargin: pct(net),
    };
    const cur = String(p.currency).trim();
    if (p.format === "pdf") {
      return stmtPdf(
        p,
        "Profit and loss statement",
        [
          ["Revenue", [...R.map(([n, v]): [string, DecimalBase] => [n, v]), ["Total revenue", rev]]],
          ["Cost of sales", [...C.map(([n, v]): [string, DecimalBase] => [n, v]), ["Gross profit", gross]]],
          ["Operating expenses", [...X.map(([n, v]): [string, DecimalBase] => [n, v]), ["Operating profit", op]]],
          ["Tax", [["Income tax", tax]]],
        ],
        [[net.gte(0) ? "Net profit" : "Net loss", money(net, cur)]],
        "profit-and-loss.pdf",
        meta,
      );
    }
    return {
      answer: `${net.gte(0) ? "Net profit" : "Net loss"} ${money(net.abs())} (${pct(net)} of revenue)`,
      ...meta,
    };
  },

  "loan-amortization-schedule-csv": (p) => {
    const P = D(p.principal);
    const r = D(p.rate).div(100);
    const nYear = Number(p.frequency);
    const n = p.years * nYear;
    const i = r.div(nYear);
    const pay = i.isZero() ? q2(P.div(n)) : q2(P.mul(i).div(new Dec(1).minus(new Dec(1).plus(i).pow(-n))));
    const d0 = parseDate(p.start, "The first payment date");
    const extra = q2(D(p.extra));
    let bal = P;
    const rows: string[][] = [];
    let totInt = new Dec(0);
    let k = 0;
    while (bal.gt(0) && k < n + 5) {
      k++;
      const interest = q2(bal.mul(i));
      let princ = q2(pay.minus(interest).plus(extra));
      if (bal.lt(princ)) princ = bal;
      if (k >= n) princ = bal;
      bal = q2(bal.minus(princ));
      totInt = totInt.plus(interest);
      const dt = nYear === 26 ? addDays(d0, 14 * (k - 1)) : addMonths(d0, (k - 1) * Math.floor(12 / nYear));
      rows.push([String(k), iso(dt), q2Str(princ.plus(interest)), q2Str(princ), interest.toFixed(2), bal.toFixed(2)]);
    }
    const meta = {
      payment: pay.toFixed(2),
      payments: rows.length,
      totalInterest: q2Str(totInt),
      totalPaid: q2Str(P.plus(totInt)),
      payoffDate: rows[rows.length - 1][1],
      interestPercentOfLoan: `${q2Str(totInt.div(P).mul(100))}%`,
    };
    if (p.format === "json") {
      const keys = ["no", "date", "payment", "principal", "interest", "balance"];
      return {
        answer: `${meta.payments} payments of about ${pay.toFixed(2)}; total interest ${meta.totalInterest}`,
        ...meta,
        firstRows: rows.slice(0, 6).map((r_) => Object.fromEntries(keys.map((ky, idx) => [ky, r_[idx]]))),
      };
    }
    const csvBody = `\ufeff${csvEncode([["No", "Date", "Payment", "Principal", "Interest", "Balance"], ...rows], "\n")}`;
    return new TextOut(csvBody, "loan-schedule.csv", "text/csv", meta);
  },

  "vat-gst-return-summary-calculator": (p) => {
    const dr = D(p.default_rate);
    const side = (raw: string, label: string): [DecimalBase, DecimalBase, Record<string, string>[]] => {
      let totNet = new Dec(0);
      let totTax = new Dec(0);
      const by: Record<string, [DecimalBase, DecimalBase]> = {};
      for (const [n, a, t] of parsePairs(raw, label, true)) {
        const rate = t ? D(t.replace(/%+$/, ""), `The rate on '${n}'`) : dr;
        if (rate.lt(0) || rate.gt(100)) throw xErr("INVALID_RATE", `The rate on '${n}' must be between 0 and 100.`);
        const net = p.amounts === "gross" ? a.div(new Dec(1).plus(rate.div(100))) : a;
        const tax = p.amounts === "gross" ? a.minus(net) : a.mul(rate).div(100);
        totNet = totNet.plus(net);
        totTax = totTax.plus(tax);
        const rk = pyDecNorm(rate);
        by[rk] ??= [new Dec(0), new Dec(0)];
        by[rk][0] = by[rk][0].plus(net);
        by[rk][1] = by[rk][1].plus(tax);
      }
      const list = Object.entries(by)
        .sort((a, b) => Number(a[0]) - Number(b[0]))
        .map(([k, v]) => ({ rate: `${k}%`, net: q2Str(v[0]), tax: q2Str(v[1]) }));
      return [totNet, totTax, list];
    };
    const [sn, st, sb] = side(p.sales, "Sales");
    const [pn, pt, pb] = side(p.purchases, "Purchases");
    const due = q2(st).minus(q2(pt));
    return {
      answer: due.gte(0) ? `Tax to pay: ${due.toFixed(2)}` : `Refund due: ${due.abs().toFixed(2)}`,
      outputTax: q2Str(st),
      inputTax: q2Str(pt),
      netTaxDue: due.toFixed(2),
      position: due.gt(0) ? "pay" : due.lt(0) ? "refund" : "nil",
      salesNet: q2Str(sn),
      purchasesNet: q2Str(pn),
      salesByRate: sb,
      purchasesByRate: pb,
      note: "A summary for planning. Use your tax authority's form to file.",
    };
  },

  "currency-exchange-gain-loss-calculator": (p) => {
    const a = D(p.amount);
    const b = D(p.booked_rate);
    const s = D(p.settle_rate);
    const booked = a.mul(b);
    const settled = a.mul(s);
    const diff = p.kind === "receive" ? settled.minus(booked) : booked.minus(settled);
    const pct = !booked.isZero() ? diff.div(booked).mul(100) : new Dec(0);
    const word = diff.gt(0) ? "gain" : diff.lt(0) ? "loss" : "no difference";
    const home = String(p.home).trim();
    return {
      answer: `Exchange ${word} of ${q2Str(diff.abs())} ${home}`,
      result: word,
      gainOrLoss: q2Str(diff),
      percentOfBooked: `${q2Str(pct)}%`,
      bookedValue: `${q2Str(booked)} ${home}`,
      settledValue: `${q2Str(settled)} ${home}`,
      rateMove: `${q2Str(s.minus(b).div(b).mul(100))}%`,
      journalHint: !diff.isZero()
        ? `${diff.gt(0) ? "Credit" : "Debit"} Foreign exchange ${diff.gt(0) ? "gain" : "loss"} ${q2Str(diff.abs())}`
        : "No entry needed",
    };
  },

  "retained-earnings-statement-calculator": (p) => {
    const o = D(p.opening);
    const n = D(p.net_income);
    const d = D(p.dividends);
    const a = D(p.adjustments);
    const close = o.plus(a).plus(n).minus(d);
    const payout = n.gt(0) ? d.div(n).mul(100) : null;
    return {
      answer: `Closing retained earnings ${q2Str(close)}`,
      closing: q2Str(close),
      openingAdjusted: q2Str(o.plus(a)),
      change: q2Str(close.minus(o)),
      payoutRatio: payout !== null ? `${q2Str(payout)}%` : "n/a (no profit)",
      retentionRatio: payout !== null ? `${q2Str(new Dec(100).minus(payout))}%` : "n/a (no profit)",
      statement: [
        { line: "Opening balance", amount: q2Str(o) },
        { line: "Prior-period adjustments", amount: q2Str(a) },
        { line: "Net income", amount: q2Str(n) },
        { line: "Dividends", amount: q2Str(d.neg()) },
        { line: "Closing balance", amount: q2Str(close) },
      ],
      warning: close.lt(0) ? "Dividends exceed available earnings." : "",
    };
  },
});
