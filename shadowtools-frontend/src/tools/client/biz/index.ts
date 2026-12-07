/* All 20 Business & E-Commerce Tools (100% browser-side, port of biz_tools.py). */
import DecimalBase from "decimal.js";
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/business-ecommerce-tools.json";
import { addDays, fromOrdinal, iso, parseIsoDate, weekday, type Ymd } from "../shared/dates";
import { asciiStem, D, Dec, docTotals, money, parseItems, q2, q2Str, qtyFmt, tRows } from "../shared/doc-common";
import { buildPdfDoc } from "../shared/pdf-doc";
import { formatG, pyFixed } from "../shared/py";
import { csvRead } from "../shared/pytext";
import { FileOut, TextOut } from "../shared/report";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const fN = (x: number, nd: number) => pyFixed(x, nd);
const gFmt = (x: number) => formatG(x, 6);
const htmlEsc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

function parseDate(v: string, label = "The date"): Ymd {
  const s = String(v ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw xErr("INVALID_DATE", `${label} must be YYYY-MM-DD, not '${s.slice(0, 20)}'.`);
  const d = parseIsoDate(s);
  if (!d) throw xErr("INVALID_DATE", `${label} is not a valid date.`);
  return d;
}

function isoWeekNum(d: Ymd): number {
  const ord = Math.floor(Date.UTC(d.y, d.m - 1, d.d) / 86400000) + 719163;
  const wd = weekday(d);
  const thu = fromOrdinal(ord + (3 - wd));
  const jan4 = { y: thu.y, m: 1, d: 4 };
  const jan4Ord = Math.floor(Date.UTC(jan4.y, 0, 4) / 86400000) + 719163;
  const mon1Ord = jan4Ord - weekday(jan4);
  return Math.floor((ord - wd - mon1Ord) / 7) + 1;
}

function invNormalCdf(p: number): number {
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  const q = Math.sqrt(-2 * Math.log(1 - p));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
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
  const low = heads.map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"));
  for (const n of names) {
    const i = low.indexOf(n);
    if (i >= 0) return i;
  }
  if (required) throw xErr("MISSING_COLUMN", `Could not find a '${names[0]}' column in: ${heads.join(", ")}`);
  return -1;
}

const decNorm = (d: DecimalBase) => d.toFixed().replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");

function parseItems4(raw: string) {
  const out: { sku: string; desc: string; qty: DecimalBase; price: DecimalBase; tax: null; extra: string[] }[] = [];
  const lns = linesOf(raw, 200);
  for (let i = 0; i < lns.length; i++) {
    const parts = lns[i].split("|").map((x) => x.trim());
    if (parts.length < 4) throw xErr("INVALID_ITEM", `Line ${i + 1} ('${lns[i].slice(0, 40)}') needs: SKU | description | quantity | unit price.`);
    out.push({ sku: parts[0], desc: parts[1], qty: D(parts[2], `The quantity on line ${i + 1}`), price: D(parts[3], `The unit price on line ${i + 1}`), tax: null, extra: [] });
  }
  if (!out.length) throw xErr("NO_ITEMS", "Please add at least one item.");
  return out;
}

const abbr = (s: string, n: number) => s.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, n) || "X";
function checkChar(code: string): string {
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const clean = code.replace(/[^0-9A-Z]/g, "");
  let total = 0;
  for (let i = 0; i < clean.length; i++) total += (i + 1) * chars.indexOf(clean[i]);
  return chars[total % 36];
}

const CARRIERS: Record<string, [string, number]> = {
  dhl: ["DHL Express", 5000],
  fedex: ["FedEx International", 5000],
  ups: ["UPS", 5000],
  air: ["Air freight (IATA)", 6000],
  usps: ["US domestic (166 in3 per lb)", (166 * 16.387064) / 0.45359237],
  lcl: ["Sea freight LCL (1 m3 = 1,000 kg)", 1000],
};

const UNITS: Record<string, [string, number | string]> = {
  g: ["mass", 1],
  kg: ["mass", 1000],
  mg: ["mass", "0.001"],
  oz: ["mass", "28.349523125"],
  lb: ["mass", "453.59237"],
  ml: ["vol", 1],
  l: ["vol", 1000],
  cl: ["vol", 10],
  floz: ["vol", "29.5735295625"],
  gal: ["vol", "3785.411784"],
  pcs: ["count", 1],
  dozen: ["count", 12],
};

const UNIT_BASE: Record<string, [string, string, number][]> = {
  mass: [
    ["g100", "per 100 g", 100],
    ["kg", "per kg", 1000],
  ],
  vol: [
    ["ml100", "per 100 ml", 100],
    ["l", "per litre", 1000],
  ],
  count: [["each", "per piece", 1]],
};

function cartesian<T>(arrays: T[][]): T[][] {
  return arrays.reduce<T[][]>((acc, curr) => acc.flatMap((a) => curr.map((b) => [...a, b])), [[]]);
}

export const BIZ_ENGINES = xkitEngine(catalog, {
  "quotation-estimate-pdf-generator": async (p) => {
    const items = parseItems(p.items);
    const t = docTotals(items, D(p.tax, "Tax"), p.discount_kind, D(p.discount, "The discount"), D(p.shipping, "Shipping"));
    const d = parseDate(p.date, "The quote date");
    const until = iso(addDays(d, p.valid_days));
    const cur = String(p.currency).trim();
    const rows = items.map((it, i) => [`${i + 1}. ${it.desc}`, qtyFmt(it.qty), money(it.price, cur), money(q2(it.qty.mul(it.price)), cur)]);
    const pdf = await buildPdfDoc({
      title: "Quotation",
      fromBlock: p.from_block,
      toBlock: p.to_block,
      toLabel: "Prepared for",
      meta: [
        ["Quote no.", p.number],
        ["Date", iso(d)],
        ["Valid until", until],
      ],
      columns: ["Description", "Qty", "Unit price", "Amount"],
      rows,
      colWidths: [0.52, 0.12, 0.17, 0.19],
      totalsRows: tRows(t, cur, p, [["Estimated total", money(t.total, cur)]]),
      sections: [
        ["Terms and conditions", p.terms],
        ["Acceptance", `This quote is valid until ${until}. To accept, sign and return a copy.`],
      ],
      accent: p.accent,
      footer: `Quotation ${p.number}`,
      paper: p.paper,
    });
    return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), `quotation-${asciiStem(`${p.number}.pdf`, "quote")}.pdf`, {
      total: money(t.total, cur),
      validUntil: until,
      lineItems: items.length,
    });
  },

  "purchase-order-pdf-generator": async (p) => {
    const items = parseItems4(p.items);
    const t = docTotals(items, D(p.tax, "Tax"), p.discount_kind, D(p.discount, "The discount"), D(p.shipping, "Shipping"));
    const d = parseDate(p.date, "The order date");
    const dl = String(p.delivery).trim() ? parseDate(p.delivery, "The delivery date") : null;
    if (dl && iso(dl) < iso(d)) throw xErr("INVALID_DATES", "The delivery date cannot be before the order date.");
    const cur = String(p.currency).trim();
    const rows = items.map((it) => [it.sku, it.desc, qtyFmt(it.qty), money(it.price, cur), money(q2(it.qty.mul(it.price)), cur)]);
    const pdf = await buildPdfDoc({
      title: "Purchase order",
      fromBlock: p.from_block,
      toBlock: p.vendor,
      toLabel: "Vendor",
      meta: [
        ["PO no.", p.number],
        ["Date", iso(d)],
        ["Delivery", dl ? iso(dl) : ""],
        ["Terms", p.terms],
      ],
      columns: ["SKU", "Description", "Qty", "Unit price", "Amount"],
      rows,
      colWidths: [0.15, 0.37, 0.1, 0.17, 0.21],
      totalsRows: tRows(t, cur, p, [["Order total", money(t.total, cur)]]),
      sections: [
        ["Ship to", p.ship_to],
        ["Notes", p.notes],
      ],
      accent: p.accent,
      footer: `Purchase order ${p.number}`,
      paper: p.paper,
    });
    const units = items.reduce((a, it) => a.plus(it.qty), new Dec(0));
    return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), `purchase-order-${asciiStem(`${p.number}.pdf`, "po")}.pdf`, {
      total: money(t.total, cur),
      lineItems: items.length,
      units: decNorm(units),
    });
  },

  "packing-slip-pdf-generator": async (p) => {
    const rows: string[][] = [];
    let units = new Dec(0);
    let wt = new Dec(0);
    const lns = linesOf(p.items, 300);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split("|").map((x) => x.trim());
      if (parts.length < 3) throw xErr("INVALID_ITEM", `Line ${i + 1} ('${lns[i].slice(0, 40)}') needs: SKU | description | quantity [| weight each].`);
      const q = D(parts[2], `The quantity on line ${i + 1}`);
      const w = parts.length > 3 && parts[3] ? D(parts[3], `The weight on line ${i + 1}`) : new Dec(0);
      if (q.lte(0) || w.lt(0)) throw xErr("INVALID_ITEM", `Line ${i + 1} needs a positive quantity and a weight of 0 or more.`);
      units = units.plus(q);
      wt = wt.plus(q.mul(w));
      rows.push([parts[0], parts[1], qtyFmt(q), ...(p.show_weight ? [gFmt(w.toNumber()), q2Str(q.mul(w))] : [])]);
    }
    if (!rows.length) throw xErr("NO_ITEMS", "Please add at least one item.");
    const d = parseDate(p.date, "The ship date");
    const cols = ["SKU", "Description", "Qty", ...(p.show_weight ? ["Kg each", "Kg total"] : [])];
    const widths = p.show_weight ? [0.17, 0.43, 0.1, 0.14, 0.16] : [0.2, 0.6, 0.2];
    const pdf = await buildPdfDoc({
      title: "Packing slip",
      fromBlock: p.from_block,
      toBlock: p.to_block,
      toLabel: "Ship to",
      meta: [
        ["Slip no.", p.number],
        ["Order", p.order_no],
        ["Ship date", iso(d)],
        ["Carrier", p.carrier],
      ],
      columns: cols,
      rows,
      colWidths: widths,
      totalsRows: [["Total units", qtyFmt(units)], ...(p.show_weight ? ([["Total weight", `${q2Str(wt)} kg`]] as [string, string][]) : [])],
      sections: [["Handling notes", p.notes]],
      accent: "#374151",
      footer: `Packing slip ${p.number}`,
      paper: p.paper,
    });
    return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), `packing-slip-${asciiStem(`${p.number}.pdf`, "slip")}.pdf`, {
      lines: rows.length,
      totalUnits: decNorm(units),
      totalWeightKg: q2Str(wt),
    });
  },

  "sku-batch-code-generator": (p) => {
    const pre = abbr(p.prefix, 8);
    const pad = p.pad;
    const n = p.start;
    const codes: { code: string; variant: string }[] = [];
    if (p.kind === "sku") {
      const groups: [string, string[]][] = [];
      for (const ln of linesOf(p.attributes, 10)) {
        const idx = ln.indexOf(":");
        const name = (idx >= 0 ? ln.slice(0, idx) : ln).trim();
        const opts = idx >= 0 ? ln.slice(idx + 1) : "";
        const vals = opts.split(",").map((v) => v.trim()).filter(Boolean);
        if (!vals.length) throw xErr("INVALID_ATTRIBUTE", `The attribute '${name.slice(0, 30)}' needs options after a colon, like Color: Red, Blue.`);
        groups.push([name, vals]);
      }
      const combos = groups.length ? cartesian(groups.map((g) => g[1])) : [[]];
      if (combos.length > 500) throw xErr("TOO_MANY_CODES", `These options make ${combos.length.toLocaleString("en-US")} variants. The limit is 500, so remove some options.`);
      combos.forEach((c, i) => {
        const parts = [pre, abbr(p.category, 3), ...c.map((v) => abbr(v, 3)), String(n + i).padStart(pad, "0")];
        const code = parts.join("-");
        codes.push({
          code: code + (p.check ? `-${checkChar(code)}` : ""),
          variant: groups.map((g, j) => `${g[0]}=${c[j]}`).join(", ") || "(none)",
        });
      });
    } else {
      const d = parseDate(p.date, "The date");
      const wk = isoWeekNum(d);
      const ymdStr = `${String(d.y).padStart(4, "0")}${String(d.m).padStart(2, "0")}${String(d.d).padStart(2, "0")}`;
      const yy = String(d.y).slice(-2);
      for (let i = 0; i < p.count; i++) {
        const run = String(n + i).padStart(pad, "0");
        const code = p.kind === "lot" ? `${pre}-${ymdStr}-${run}` : `${pre}-${yy}W${String(wk).padStart(2, "0")}-${run}`;
        codes.push({ code: code + (p.check ? `-${checkChar(code)}` : ""), variant: iso(d) });
      }
    }
    return {
      answer: `${codes.length} codes, first ${codes[0].code}`,
      count: codes.length,
      first: codes[0].code,
      last: codes[codes.length - 1].code,
      codes,
    };
  },

  "inventory-reorder-eoq-calculator": (p) => {
    const d = D(p.demand);
    const s = D(p.order_cost);
    const h = D(p.holding);
    const eoq = d.mul(2).mul(s).div(h).sqrt();
    const daily = d.div(D(p.days_year));
    const z = invNormalCdf(p.service / 100);
    const ssRaw = new Dec(String(z)).mul(D(p.daily_sd)).mul(D(p.lead_days).sqrt());
    const ss = ssRaw.gt(0) ? ssRaw : new Dec(0);
    const rop = daily.mul(D(p.lead_days)).plus(ss);
    const q = eoq.toDecimalPlaces(0, DecimalBase.ROUND_HALF_UP);
    const ropCeil = rop.toDecimalPlaces(0, DecimalBase.ROUND_CEIL);
    const orders = d.div(eoq);
    const total = orders.mul(s).plus(eoq.div(2).mul(h)).plus(d.mul(D(p.unit_cost)));
    return {
      answer: `Order ${q.toFixed(0)} units at a time; reorder at ${ropCeil.toFixed(0)}`,
      eoq: q2Str(eoq),
      eoqRounded: q.toFixed(0),
      ordersPerYear: q2Str(orders),
      daysBetweenOrders: q2Str(D(p.days_year).div(orders)),
      dailyDemand: q2Str(daily),
      serviceZ: fN(z, 3),
      safetyStock: q2Str(ss),
      reorderPoint: q2Str(rop),
      reorderPointRounded: ropCeil.toFixed(0),
      orderingCostPerYear: q2Str(orders.mul(s)),
      holdingCostPerYear: q2Str(eoq.div(2).mul(h)),
      totalYearlyCost: q2Str(total),
    };
  },

  "abc-inventory-classifier": async (p, files) => {
    if (p.b_pct <= p.a_pct) throw xErr("INVALID_THRESHOLDS", "The A+B percentage must be larger than the A percentage.");
    const raw = files.length ? await files[0].text() : String(p.rows ?? "");
    const { heads, rows } = parseTable(raw, true, 3, "SKUs");
    const si = findCol(heads, ["sku", "item", "id", "name"]);
    const ci = findCol(heads, ["unit_cost", "cost", "price"]);
    const qi = findCol(heads, ["annual_qty", "qty", "quantity", "annual_usage", "units"]);
    const items: [string, DecimalBase, DecimalBase, DecimalBase][] = rows.map((r, idx) => {
      const n = idx + 2;
      const c = D(r[ci], `The unit cost on row ${n}`);
      const q = D(r[qi], `The quantity on row ${n}`);
      if (c.lt(0) || q.lt(0)) throw xErr("INVALID_VALUE", `Row ${n} has a negative number.`);
      return [String(r[si]).trim(), c, q, c.mul(q)];
    });
    const total = items.reduce((a, i) => a.plus(i[3]), new Dec(0));
    if (total.lte(0)) throw xErr("NO_VALUE", "The total yearly value is zero, so there is nothing to rank.");
    items.sort((a, b) => (b[3].gt(a[3]) ? 1 : b[3].lt(a[3]) ? -1 : a[0].localeCompare(b[0])));
    let cum = new Dec(0);
    const out: Record<string, unknown>[] = [];
    const count: Record<string, number> = { A: 0, B: 0, C: 0 };
    const val: Record<string, DecimalBase> = { A: new Dec(0), B: new Dec(0), C: new Dec(0) };
    const aPct = D(p.a_pct);
    const bPct = D(p.b_pct);
    for (const [sku, , , v] of items) {
      const before = cum.div(total).mul(100);
      const cls = before.lt(aPct) ? "A" : before.lt(bPct) ? "B" : "C";
      cum = cum.plus(v);
      count[cls]++;
      val[cls] = val[cls].plus(v);
      out.push({ sku, "yearly value": q2Str(v), "share %": q2Str(v.div(total).mul(100)), "cumulative %": q2Str(cum.div(total).mul(100)), class: cls });
    }
    const summ = ["A", "B", "C"].map((k) => ({
      class: k,
      SKUs: count[k],
      "SKU share %": q2Str(new Dec(count[k]).div(items.length).mul(100)),
      value: q2Str(val[k]),
      "value share %": q2Str(val[k].div(total).mul(100)),
    }));
    return {
      answer: `${count.A} A, ${count.B} B and ${count.C} C items`,
      skus: items.length,
      totalYearlyValue: q2Str(total),
      summary: summ,
      ranking: out.slice(0, 1000),
    };
  },

  "marketplace-fee-profit-calculator": (p) => {
    const pr = D(p.price);
    const pct = D(p.platform_pct).plus(D(p.payment_pct)).div(100);
    const fees = pr.mul(pct).plus(D(p.fixed_fee));
    const before = pr.minus(fees).minus(D(p.cogs)).minus(D(p.shipping));
    const net = before.minus(D(p.ads));
    const tm = D(p.target_margin).div(100);
    const costDen = D(p.cogs).plus(D(p.shipping)).plus(D(p.ads));
    const data: Record<string, unknown> = {
      answer: `Net profit ${q2Str(net)} per order (${q2Str(net.div(pr).mul(100))}% margin)`,
      totalFees: q2Str(fees),
      profitBeforeAds: q2Str(before),
      netProfit: q2Str(net),
      netMargin: `${q2Str(net.div(pr).mul(100))}%`,
      roiOnCost: `${!costDen.isZero() ? q2Str(net.div(costDen).mul(100)) : 0}%`,
      breakEvenRoas: before.gt(0) ? q2Str(pr.div(before)) : "not possible: the order loses money before ads",
    };
    if (before.gt(0) && net.gt(0)) {
      data.currentRoas = !D(p.ads).isZero() ? q2Str(pr.div(D(p.ads))) : "no ad spend";
    }
    const denom = new Dec(1).minus(pct).minus(tm);
    data.priceForTargetMargin = denom.gt(0)
      ? q2Str(D(p.cogs).plus(D(p.shipping)).plus(D(p.fixed_fee)).plus(D(p.ads)).div(denom))
      : "not reachable: fees plus the target margin exceed 100%";
    return data;
  },

  "shipping-dimensional-weight-calculator": (p) => {
    const f = p.size_unit === "in" ? new Dec("2.54") : new Dec(1);
    const volCm3 = D(p.length).mul(f).mul(D(p.width)).mul(f).mul(D(p.height)).mul(f);
    const [cname, divNum] = CARRIERS[p.carrier];
    const div = new Dec(String(divNum));
    const vol = volCm3.div(div);
    const act = D(p.weight).mul(p.weight_unit === "lb" ? new Dec("0.45359237") : new Dec(1));
    const n = p.pieces;
    const volT = vol.mul(n);
    const actT = act.mul(n);
    let ch = volT.gt(actT) ? volT : actT;
    if (p.round_half) ch = ch.mul(2).toDecimalPlaces(0, DecimalBase.ROUND_CEIL).div(2);
    return {
      answer: `Chargeable weight ${q2Str(ch)} kg (${volT.gt(actT) ? "volumetric" : "actual"} weight is higher)`,
      carrier: cname,
      divisor: `${div.toDecimalPlaces(1, DecimalBase.ROUND_HALF_EVEN).toFixed(1)} cm3 per kg`,
      volumeCm3: q2Str(volCm3),
      volumetricWeightKg: q2Str(volT),
      actualWeightKg: q2Str(actT),
      chargeableWeightKg: q2Str(ch),
      chargeableWeightLb: q2Str(ch.div(new Dec("0.45359237"))),
      basis: volT.gt(actT) ? "volumetric" : "actual",
    };
  },

  "unit-price-comparator": (p) => {
    const rows: [string, DecimalBase, DecimalBase][] = [];
    let dim: string | null = null;
    const lns = linesOf(p.items, 100);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split("|").map((x) => x.trim());
      if (parts.length < 4) throw xErr("INVALID_ITEM", `Line ${i + 1} ('${lns[i].slice(0, 40)}') needs: name | price | size | unit.`);
      const u = parts[3].toLowerCase().replace(/ /g, "").replace(/fl\.oz/g, "floz").replace(/litre/g, "l").replace(/liter/g, "l").replace(/pc/g, "pcs").replace(/pcss/g, "pcs");
      if (!(u in UNITS)) {
        throw xErr("UNKNOWN_UNIT", `Line ${i + 1}: the unit '${parts[3].slice(0, 12)}' is not known. Use g, kg, mg, oz, lb, ml, l, cl, floz, gal, pcs or dozen.`);
      }
      const [d0, mult] = UNITS[u];
      if (dim && d0 !== dim) throw xErr("MIXED_UNITS", "Weights, volumes and piece counts cannot be compared with each other. Keep one kind per list.");
      dim = d0;
      const price = D(parts[1], `The price on line ${i + 1}`);
      const size = D(parts[2], `The size on line ${i + 1}`);
      const packs = parts.length > 4 && parts[4] ? D(parts[4], `The packs on line ${i + 1}`) : new Dec(1);
      const total = size.mul(new Dec(String(mult))).mul(packs);
      if (price.lte(0) || total.lte(0)) throw xErr("INVALID_ITEM", `Line ${i + 1} needs a positive price and size.`);
      rows.push([parts[0], price, total]);
    }
    if (rows.length < 2 || !dim) throw xErr("TOO_FEW", "Add at least two options to compare.");
    const bases = UNIT_BASE[dim];
    const [, lab, mult] = p.per === "small" ? bases[0] : bases[bases.length - 1];
    const suffix = dim === "mass" ? " g" : dim === "vol" ? " ml" : " pcs";
    const sorted = rows
      .map(([n, pr, tot]) => ({
        option: n,
        price: q2Str(pr),
        "total size": decNorm(tot) + suffix,
        [lab]: q2Str(pr.div(tot).mul(mult)),
        _v: pr.div(tot),
      }))
      .sort((a, b) => (a._v.lt(b._v) ? -1 : a._v.gt(b._v) ? 1 : 0));
    const best = sorted[0]._v;
    const worst = sorted[sorted.length - 1]._v;
    const res = sorted.map(({ _v, ...rest }) => ({
      ...rest,
      "vs best %": q2Str(_v.minus(best).div(best).mul(100)),
    }));
    return {
      answer: `Best value: ${res[0].option} (${(res[0] as Record<string, string>)[lab]} ${lab})`,
      bestOption: res[0].option,
      worstOption: res[res.length - 1].option,
      potentialSavingVsWorst: `${q2Str(worst.minus(best).div(worst).mul(100))}%`,
      ranking: res,
    };
  },

  "tiered-bulk-discount-table-generator": (p) => {
    const tiers: [DecimalBase, DecimalBase][] = [];
    for (const ln of linesOf(p.tiers, 20)) {
      const idx = ln.indexOf("|");
      const a = idx >= 0 ? ln.slice(0, idx) : ln;
      const b = idx >= 0 ? ln.slice(idx + 1) : "";
      const q = D(a, "A tier quantity");
      const dsc = D(b, "A tier discount");
      if (q.lt(1) || dsc.lt(0) || dsc.gte(100)) {
        throw xErr("INVALID_TIER", `Line '${ln.slice(0, 30)}' needs a quantity of 1 or more and a discount from 0 up to 99.99.`);
      }
      tiers.push([q, dsc]);
    }
    if (!tiers.length) throw xErr("NO_TIERS", "Add at least one tier like: 10 | 5");
    tiers.sort((a, b) => (a[0].lt(b[0]) ? -1 : a[0].gt(b[0]) ? 1 : a[1].lt(b[1]) ? -1 : 1));
    if (new Set(tiers.map((t) => t[0].toString())).size !== tiers.length) throw xErr("INVALID_TIER", "Two tiers start at the same quantity.");
    for (let i = 0; i < tiers.length - 1; i++) {
      if (tiers[i][1].gt(tiers[i + 1][1])) throw xErr("INVALID_TIER", "Discounts must not get smaller as the quantity grows.");
    }
    const base = D(p.base_price);
    const cost = D(p.unit_cost);
    const minMargin = D(p.min_margin);
    let bad = 0;
    const rows = tiers.map(([q, dsc], i) => {
      const pr = q2(base.mul(new Dec(100).minus(dsc)).div(100));
      const m = pr.minus(cost).div(pr).mul(100);
      const ok = m.gte(minMargin);
      if (!ok) bad++;
      const hi = i + 1 < tiers.length ? gFmt(tiers[i + 1][0].minus(1).toNumber()) : "and up";
      return {
        quantity: hi !== "and up" ? `${gFmt(q.toNumber())} - ${hi}` : `${gFmt(q.toNumber())} and up`,
        "discount %": gFmt(dsc.toNumber()),
        "unit price": pr.toFixed(2),
        "profit per unit": q2Str(pr.minus(cost)),
        "margin %": q2Str(m),
        "meets minimum": ok ? "yes" : "NO",
      };
    });
    const lowest = tiers.reduce((acc, [, d]) => {
      const pr = q2(base.mul(new Dec(100).minus(d)).div(100));
      return pr.lt(acc) ? pr : acc;
    }, q2(base.mul(new Dec(100).minus(tiers[0][1])).div(100)));
    return {
      answer: `${rows.length} tiers, ${bad} below the minimum margin`,
      tiersBelowMinimumMargin: bad,
      lowestUnitPrice: lowest.toFixed(2),
      breakEvenPrice: q2Str(cost),
      table: rows,
    };
  },

  "customer-ltv-cac-payback-calculator": (p) => {
    const arpu = D(p.arpu);
    const gm = D(p.margin).div(100);
    const ch = D(p.churn).div(100);
    const cac = D(p.cac);
    const gp = arpu.mul(gm);
    const life = new Dec(1).div(ch);
    const ltv = gp.mul(life);
    const ratio = !cac.isZero() ? ltv.div(cac) : null;
    const pay = cac.div(gp);
    const verdict =
      ratio === null
        ? "no acquisition cost"
        : ratio.gte(3)
          ? "strong (3 or more)"
          : ratio.gte(1)
            ? "acceptable (1 to 3)"
            : "losing money per customer";
    return {
      answer: `LTV ${q2Str(ltv)}, LTV:CAC ${ratio !== null ? q2Str(ratio) : "n/a"}, payback ${q2Str(pay)} months`,
      monthlyGrossProfitPerCustomer: q2Str(gp),
      customerLifetimeMonths: q2Str(life),
      ltv: q2Str(ltv),
      ltvToCac: ratio !== null ? q2Str(ratio) : "n/a",
      paybackMonths: q2Str(pay),
      paybackWithinLifetime: pay.lte(life) ? "yes" : "no",
      ratioRating: verdict,
    };
  },

  "subscription-mrr-arr-churn-calculator": (p) => {
    const s = D(p.start);
    const nw = D(p.new);
    const ex = D(p.expansion);
    const co = D(p.contraction);
    const chn = D(p.churned);
    if (co.plus(chn).gt(s.plus(ex))) throw xErr("INVALID_INPUT", "Contraction plus churn cannot be larger than the starting MRR plus expansion.");
    const end = s.plus(nw).plus(ex).minus(co).minus(chn);
    const nrr = s.plus(ex).minus(co).minus(chn).div(s).mul(100);
    const grr = s.minus(co).minus(chn).div(s).mul(100);
    const er = ex.div(s);
    const cr = co.div(s);
    const hr = chn.div(s);
    const rows: Record<string, unknown>[] = [];
    let m = s;
    for (let i = 1; i <= p.months; i++) {
      m = m.plus(nw).plus(m.mul(er)).minus(m.mul(cr)).minus(m.mul(hr));
      rows.push({ month: i, MRR: q2Str(m), ARR: q2Str(m.mul(12)) });
    }
    return {
      answer: `Ending MRR ${q2Str(end)}, ARR ${q2Str(end.mul(12))}, NRR ${q2Str(nrr)}%`,
      endingMrr: q2Str(end),
      endingArr: q2Str(end.mul(12)),
      netNewMrr: q2Str(end.minus(s)),
      netRevenueRetention: `${q2Str(nrr)}%`,
      grossRevenueRetention: `${q2Str(grr)}%`,
      monthlyRevenueChurn: `${q2Str(chn.div(s).mul(100))}%`,
      monthlyGrowth: `${q2Str(end.minus(s).div(s).mul(100))}%`,
      projection: rows,
    };
  },

  "shopping-budget-split-planner": (p) => {
    const items: { name: string; val: DecimalBase; cat: string; who: string }[] = [];
    const lns = linesOf(p.items, 300);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split("|").map((x) => x.trim());
      if (parts.length < 3) throw xErr("INVALID_ITEM", `Line ${i + 1} ('${lns[i].slice(0, 40)}') needs: name | price | quantity.`);
      items.push({
        name: parts[0],
        val: D(parts[1], `The price on line ${i + 1}`).mul(D(parts[2], `The quantity on line ${i + 1}`)),
        cat: parts[3] || "General",
        who: parts[4] || "Shared",
      });
    }
    if (!items.length) throw xErr("NO_ITEMS", "Please add at least one item.");
    const sub = items.reduce((a, i) => a.plus(i.val), new Dec(0));
    const tax = q2(sub.mul(D(p.tax)).div(100));
    const ship = q2(D(p.shipping));
    const total = sub.plus(tax).plus(ship);
    const cur = String(p.currency).trim();
    const share = (key: "cat" | "who") => {
      const acc: Record<string, DecimalBase> = {};
      for (const it of items) {
        const w = !sub.isZero() ? it.val.div(sub) : new Dec(0);
        acc[it[key]] = (acc[it[key]] ?? new Dec(0)).plus(it.val).plus(tax.mul(w)).plus(ship.mul(w));
      }
      return Object.entries(acc)
        .sort((a, b) => (b[1].gt(a[1]) ? 1 : b[1].lt(a[1]) ? -1 : 0))
        .map(([k, v]) => ({
          [key === "cat" ? "cat" : "person"]: k,
          total: q2Str(v),
          "share %": !total.isZero() ? q2Str(v.div(total).mul(100)) : "0.00",
        }));
    };
    const left = D(p.budget).minus(total);
    return {
      answer: `Total ${money(total, cur)}; ${money(left.abs(), cur)} ${left.gte(0) ? "left in the budget" : "over budget"}`,
      subtotal: q2Str(sub),
      tax: tax.toFixed(2),
      shipping: ship.toFixed(2),
      total: q2Str(total),
      budget: q2Str(D(p.budget)),
      budgetLeft: q2Str(left),
      status: left.gte(0) ? "within budget" : "over budget",
      byCategory: share("cat"),
      byPerson: share("who"),
    };
  },

  "warranty-return-policy-generator": (p) => {
    const st = String(p.store).trim() || "Our store";
    const em = String(p.email).trim();
    const rd = p.return_days;
    const wm = p.warranty_months;
    const ship = ({
      customer: "You pay the cost of return shipping.",
      store: `${st} pays the cost of return shipping.`,
      defect: `${st} pays return shipping if the item is faulty or we sent the wrong item. Otherwise you pay.`,
    } as Record<string, string>)[p.shipping];
    const refund = ({
      original: "Refunds go back to the original payment method.",
      credit: "Refunds are issued as store credit.",
      both: "You can choose a refund to the original payment method or store credit.",
    } as Record<string, string>)[p.refund];
    const ex = linesOf(p.exclusions, 30);
    const secs: [string, string[]][] = [
      [
        "Returns",
        rd
          ? [
              `You can return most items within ${rd} days of delivery for a refund or exchange.`,
              "To qualify, the item must be unused, in its original packaging and have proof of purchase.",
            ]
          : ["We do not accept change-of-mind returns. If an item is faulty or wrong, contact us."],
      ],
      ["How to return an item", [`Email ${em} with your order number and the reason for the return.`, "We reply with return instructions and an address.", ship]],
      [
        "Refunds",
        [
          refund,
          `Once we receive and check your return, we process the refund within ${p.refund_days} days.${p.restock_pct ? ` A restocking fee of ${gFmt(p.restock_pct)}% is deducted from change-of-mind returns.` : ""}`,
          "Original shipping charges are not refunded unless the item was faulty or wrong.",
        ],
      ],
    ];
    if (ex.length) secs.push(["Items we cannot take back", ex.map((e) => `- ${e}`)]);
    secs.push([
      "Warranty",
      wm
        ? [
            `Items are covered against manufacturing defects for ${wm} months from the delivery date. If a covered item fails, we repair, replace or refund it.`,
            "The warranty does not cover damage from misuse, accidents, wear and tear or repairs by anyone else.",
          ]
        : ["Items are sold without a separate store warranty. Your legal rights are not affected."],
    ]);
    secs.push(["Contact us", [`Questions about a return or warranty claim? Email ${em}.`]]);
    const meta = { format: p.format === "md" ? "markdown" : "html", returnWindowDays: rd, warrantyMonths: wm };
    if (p.format === "md") {
      const out = `# Return, Refund & Warranty Policy\n\n**${st}**\n\n${secs
        .map(([h, body]) => `## ${h}\n\n${body.join("\n\n").replace(/\n\n- /g, "\n- ")}`)
        .join("\n\n")}\n`;
      return new TextOut(out, "return-warranty-policy.md", "text/markdown", meta);
    }
    const parts = [`<h1>Return, Refund &amp; Warranty Policy</h1>\n<p><strong>${htmlEsc(st)}</strong></p>`];
    for (const [h, body] of secs) {
      const lis = body.filter((x) => x.startsWith("- ")).map((x) => x.slice(2));
      const ps = body.filter((x) => !x.startsWith("- "));
      parts.push(`<h2>${htmlEsc(h)}</h2>${ps.map((x) => `<p>${htmlEsc(x)}</p>`).join("")}${lis.length ? `<ul>${lis.map((x) => `<li>${htmlEsc(x)}</li>`).join("")}</ul>` : ""}`);
    }
    return new TextOut(`${parts.join("\n")}\n`, "return-warranty-policy.html", "text/html", meta);
  },

  "proforma-invoice-pdf-generator": async (p) => {
    const items = parseItems(p.items);
    const t = docTotals(items, D(p.tax, "Tax"), p.discount_kind, D(p.discount, "The discount"), D(p.shipping, "Shipping"));
    const d = parseDate(p.date, "The date");
    const until = iso(addDays(d, p.valid_days));
    const cur = String(p.currency).trim();
    const pdf = await buildPdfDoc({
      title: "Proforma invoice",
      fromBlock: p.from_block,
      toBlock: p.to_block,
      toLabel: "Buyer",
      meta: [
        ["Proforma no.", p.number],
        ["Date", iso(d)],
        ["Valid until", until],
        ["Incoterm", p.incoterm],
        ["Origin", p.origin],
      ],
      columns: ["Description", "Qty", "Unit price", "Amount"],
      rows: items.map((it) => [it.desc, qtyFmt(it.qty), money(it.price, cur), money(q2(it.qty.mul(it.price)), cur)]),
      colWidths: [0.52, 0.12, 0.17, 0.19],
      totalsRows: tRows(t, cur, p, [["Total", money(t.total, cur)]]),
      sections: [["Notice", "This is a proforma invoice. It is not a tax invoice and not a request for payment unless agreed."]],
      accent: p.accent,
      footer: `Proforma invoice ${p.number}`,
      paper: p.paper,
    });
    return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), `proforma-${asciiStem(`${p.number}.pdf`, "proforma")}.pdf`, {
      total: money(t.total, cur),
      validUntil: until,
      lineItems: items.length,
    });
  },

  "delivery-note-challan-pdf-generator": async (p) => {
    const rows: string[][] = [];
    let units = new Dec(0);
    const lns = linesOf(p.items, 300);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split("|").map((x) => x.trim());
      if (parts.length < 2) throw xErr("INVALID_ITEM", `Line ${i + 1} ('${lns[i].slice(0, 40)}') needs: description | quantity [| unit].`);
      const q = D(parts[1], `The quantity on line ${i + 1}`);
      if (q.lte(0)) throw xErr("INVALID_ITEM", `Line ${i + 1} needs a quantity above zero.`);
      units = units.plus(q);
      rows.push([`${rows.length + 1}. ${parts[0]}`, qtyFmt(q), parts[2] ?? "", ""]);
    }
    if (!rows.length) throw xErr("NO_ITEMS", "Please add at least one item.");
    const d = parseDate(p.date, "The date");
    const pdf = await buildPdfDoc({
      title: "Delivery note",
      fromBlock: p.from_block,
      toBlock: p.to_block,
      toLabel: "Delivered to",
      meta: [
        ["Note no.", p.number],
        ["Date", iso(d)],
        ["Order", p.order_no],
        ["Vehicle", p.vehicle],
        ["Driver", p.driver],
      ],
      columns: ["Description", "Qty", "Unit", "Checked"],
      rows,
      colWidths: [0.55, 0.13, 0.17, 0.15],
      totalsRows: [["Total quantity", qtyFmt(units)]],
      sections: [
        ["Remarks", p.notes],
        ["Received by", "Name: ____________________    Signature: ____________________    Date: ____________"],
      ],
      accent: "#374151",
      footer: `Delivery note ${p.number}`,
      paper: p.paper,
    });
    return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), `delivery-note-${asciiStem(`${p.number}.pdf`, "delivery")}.pdf`, {
      lines: rows.length,
      totalQuantity: decNorm(units),
    });
  },

  "safety-stock-service-level-calculator": (p) => {
    const { daily_demand: d, demand_sd: sd, lead_days: lt, lead_sd: lsd } = p;
    const z = invNormalCdf(p.service / 100);
    const sigma = Math.sqrt(lt * sd * sd + d * d * lsd * lsd);
    const ss = Math.max(0.0, z * sigma);
    const rop = d * lt + ss;
    const rows = [90, 95, 97.5, 99, 99.9].map((s_) => {
      const zz = invNormalCdf(s_ / 100);
      return { serviceLevel: `${s_}%`, z: fN(zz, 3), safetyStock: fN(Math.max(0.0, zz * sigma), 1) };
    });
    return {
      answer: `Keep ${Math.ceil(ss)} units of safety stock; reorder at ${Math.ceil(rop)} units`,
      zScore: fN(z, 3),
      combinedStdDev: fN(sigma, 2),
      safetyStock: fN(ss, 2),
      safetyStockRounded: Math.ceil(ss),
      demandDuringLeadTime: fN(d * lt, 2),
      reorderPoint: fN(rop, 2),
      reorderPointRounded: Math.ceil(rop),
      daysOfSafetyStock: fN(ss / d, 2),
      comparison: rows,
    };
  },

  "dropshipping-landed-cost-calculator": (p) => {
    const price = D(p.price);
    const prod = D(p.product);
    const ship = D(p.shipping);
    const duty = prod.plus(ship).mul(D(p.duty)).div(100);
    const vat = prod.plus(ship).plus(duty).mul(D(p.tax)).div(100);
    const landed = prod.plus(ship).plus(duty).plus(vat);
    const fee = price.mul(D(p.fee_pct)).div(100).plus(D(p.fee_fixed));
    const ret = D(p.returns).div(100);
    const retLoss = ret.mul(price.mul(D(p.fee_pct)).div(100).plus(ship));
    const cost = landed.plus(fee).plus(D(p.ads)).plus(retLoss);
    const revenue = price.mul(new Dec(1).minus(ret));
    const profit = revenue.minus(cost);
    const margin = profit.div(price).mul(100);
    const fp = D(p.fee_pct).div(100);
    const k = new Dec(1).minus(fp).minus(ret).minus(ret.mul(fp));
    const be = k.gt(0) ? landed.plus(D(p.fee_fixed)).plus(D(p.ads)).plus(ret.mul(ship)).div(k) : null;
    return {
      answer: `Profit ${q2Str(profit)} per order (${q2Str(margin)}% margin)`,
      landedCost: q2Str(landed),
      duty: q2Str(duty),
      importTax: q2Str(vat),
      paymentFee: q2Str(fee),
      returnLoss: q2Str(retLoss),
      totalCostPerOrder: q2Str(cost),
      expectedRevenue: q2Str(revenue),
      profitPerOrder: q2Str(profit),
      marginPercent: q2Str(margin),
      roas: !D(p.ads).isZero() ? q2Str(price.div(D(p.ads))) : "n/a",
      breakEvenPrice: be ? q2Str(be) : "n/a",
      verdict: profit.gt(0) ? "profitable" : "losing money",
    };
  },

  "bundle-pricing-margin-calculator": (p) => {
    const items: [string, DecimalBase, DecimalBase][] = [];
    const lns = linesOf(p.items, 50);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split("|").map((x) => x.trim());
      if (parts.length < 3) throw xErr("INVALID_ITEM", `Line ${i + 1} ('${lns[i].slice(0, 40)}') needs: name | price | cost.`);
      const a = D(parts[1], `The price on line ${i + 1}`);
      const c = D(parts[2], `The cost on line ${i + 1}`);
      if (a.lte(0) || c.lt(0)) throw xErr("INVALID_ITEM", `Line ${i + 1} needs a price above zero and a cost of 0 or more.`);
      items.push([parts[0], a, c]);
    }
    if (items.length < 2) throw xErr("NOT_ENOUGH_DATA", "A bundle needs at least 2 products.");
    const full = items.reduce((acc, [, a]) => acc.plus(a), new Dec(0));
    const cost = items.reduce((acc, [, , c]) => acc.plus(c), new Dec(0));
    const price = q2(full.mul(new Dec(1).minus(D(p.discount).div(100))));
    const profit = price.minus(cost);
    const margin = !price.isZero() ? profit.div(price).mul(100) : new Dec(0);
    const fullMargin = !full.isZero() ? full.minus(cost).div(full).mul(100) : new Dec(0);
    const maxDisc = !full.isZero() ? new Dec(1).minus(cost.div(new Dec(1).minus(D(p.min_margin).div(100))).div(full)).mul(100) : new Dec(0);
    const maxDiscClamped = maxDisc.gt(0) ? q2(maxDisc) : new Dec(0);
    return {
      answer: `Sell the bundle at ${price.toFixed(2)} (saves the customer ${q2Str(full.minus(price))}); margin ${q2Str(margin)}%`,
      separatePrice: q2Str(full),
      bundlePrice: price.toFixed(2),
      customerSaves: q2Str(full.minus(price)),
      totalCost: q2Str(cost),
      profit: q2Str(profit),
      bundleMargin: `${q2Str(margin)}%`,
      separateMargin: `${q2Str(fullMargin)}%`,
      largestDiscountForMinMargin: `${maxDiscClamped.toFixed(2)}%`,
      meetsMinMargin: margin.gte(D(p.min_margin)) ? "yes" : "no",
      items: items.length,
    };
  },

  "customer-churn-cohort-retention-calculator": (p) => {
    const rows: [string, DecimalBase[]][] = [];
    const lns = linesOf(p.cohorts, 60);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split(/[,;\t|]/).map((x) => x.trim());
      if (parts.length < 3) throw xErr("INVALID_COHORT", `Line ${i + 1} ('${lns[i].slice(0, 40)}') needs a name and at least 2 numbers.`);
      const nums = parts.slice(1).map((x) => D(x, `Cohort '${parts[0]}'`));
      if (nums[0].lte(0) || nums.some((n) => n.lt(0)) || nums.slice(1).some((b, j) => b.gt(nums[j]))) {
        throw xErr("INVALID_COHORT", `Cohort '${parts[0]}': numbers must be positive and may only go down from month to month.`);
      }
      rows.push([parts[0], nums]);
    }
    if (!rows.length) throw xErr("EMPTY_INPUT", "Please add at least one cohort.");
    const width = Math.max(...rows.map(([, n]) => n.length));
    const curve: number[] = [];
    for (let m = 0; m < width; m++) {
      const have = rows.filter(([, n]) => n.length > m).map(([, n]) => [n[m], n[0]]);
      const sumA = have.reduce((a, [x]) => a.plus(x), new Dec(0));
      const sumB = have.reduce((a, [, y]) => a.plus(y), new Dec(0));
      curve.push(sumA.div(sumB).mul(100).toNumber());
    }
    const table = p.table
      ? rows.map(([nm, n]) => ({
          cohort: nm,
          ...Object.fromEntries(n.map((v, m) => [`month ${m}`, `${q2Str(v.div(n[0]).mul(100))}%`])),
        }))
      : [];
    const m1 = width > 1 ? curve[1] : null;
    return {
      answer: m1 !== null ? `Month 1 retention ${fN(m1, 1)}%` : "Not enough months",
      cohorts: rows.length,
      monthsTracked: width - 1,
      averageRetention: curve.map((c, m) => ({ month: m, retention: `${fN(c, 2)}%` })),
      month1Churn: m1 !== null ? `${fN(100 - m1, 2)}%` : "n/a",
      latestMonthChurn: width > 2 ? `${fN((1 - curve[curve.length - 1] / curve[curve.length - 2]) * 100, 2)}%` : "n/a",
      retentionTable: table,
    };
  },
});
