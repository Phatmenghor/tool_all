/* Shared accounting/business Decimal helpers (port of doc_common.py + acct_tools.py helpers). */
import DecimalBase from "decimal.js";
import { linesOf, xErr } from "./xkit";

export const Dec = DecimalBase.clone({ precision: 28, rounding: DecimalBase.ROUND_HALF_UP });
const BIG = new Dec("1000000000000");

export function D(v: unknown, label = "A number"): DecimalBase {
  const s = typeof v === "string" ? v.trim().replace(/,/g, "").replace(/\$/g, "") : String(v ?? "").trim();
  let d: DecimalBase;
  try {
    d = new Dec(s);
  } catch {
    throw xErr("INVALID_NUMBER", `${label} must be a number, not '${String(v).slice(0, 20)}'.`);
  }
  if (!d.isFinite() || d.abs().gt(BIG)) throw xErr("INVALID_NUMBER", `${label} is not a usable number.`);
  return d;
}

export const q2 = (d: DecimalBase): DecimalBase => d.toDecimalPlaces(2, DecimalBase.ROUND_HALF_UP);
export const q2Str = (d: DecimalBase): string => q2(d).toFixed(2);

export const commaDec = (s: string): string => {
  const [i, f] = s.split(".");
  const neg = i.startsWith("-");
  const body = (neg ? i.slice(1) : i).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + body + (f !== undefined ? `.${f}` : "");
};

export function money(d: DecimalBase, cur = ""): string {
  const s = commaDec(q2Str(d));
  return cur && cur.length <= 2 ? `${cur}${s}` : `${s} ${cur}`.trim();
}

export const qtyFmt = (d: DecimalBase): string => {
  const s = commaDec(d.toDecimalPlaces(2, DecimalBase.ROUND_HALF_UP).toFixed(2));
  return s.replace(/\.?0+$/, "");
};

export interface DocItem {
  desc: string;
  qty: DecimalBase;
  price: DecimalBase;
  tax: DecimalBase | null;
  extra: string[];
}

export function parseItems(raw: string, label = "item", needPrice = true): DocItem[] {
  const items: DocItem[] = [];
  const lns = linesOf(raw, 200);
  for (let i = 0; i < lns.length; i++) {
    const ln = lns[i];
    const sep = ln.includes("|") ? "|" : "\t";
    const parts = ln.split(sep).map((x) => x.trim());
    if (parts.length < (needPrice ? 3 : 2)) {
      throw xErr("INVALID_ITEM", `Line ${i + 1} ('${ln.slice(0, 40)}') needs: description | quantity${needPrice ? " | unit price" : ""}.`);
    }
    const qty = D(parts[1], `The quantity on line ${i + 1}`);
    const price = needPrice ? D(parts[2], `The unit price on line ${i + 1}`) : new Dec(0);
    if (qty.lt(0) && !needPrice) throw xErr("INVALID_ITEM", `The quantity on line ${i + 1} cannot be negative.`);
    const tax = parts.length > 3 && parts[3] ? D(parts[3], `The tax on line ${i + 1}`) : null;
    items.push({ desc: parts[0] || `Item ${i + 1}`, qty, price, tax, extra: !needPrice ? parts.slice(3) : [] });
  }
  if (!items.length) throw xErr("NO_ITEMS", `Please add at least one ${label}.`);
  return items;
}

export interface DocTotals {
  subtotal: DecimalBase;
  discount: DecimalBase;
  tax: DecimalBase;
  shipping: DecimalBase;
  total: DecimalBase;
}

export function docTotals(
  items: DocItem[],
  taxPct = new Dec(0),
  discKind = "percent",
  discValue = new Dec(0),
  shipping = new Dec(0),
): DocTotals {
  const sub = items.reduce((a, it) => a.plus(q2(it.qty.mul(it.price))), new Dec(0));
  let disc: DecimalBase;
  if (discKind === "percent") {
    if (discValue.lt(0) || discValue.gt(100)) throw xErr("INVALID_DISCOUNT", "A percentage discount must be between 0 and 100.");
    disc = q2(sub.mul(discValue).div(100));
  } else {
    disc = q2(discValue);
    if (disc.gt(sub)) throw xErr("INVALID_DISCOUNT", "The discount is larger than the subtotal.");
  }
  const ratio = !sub.isZero() ? sub.minus(disc).div(sub) : new Dec(1);
  const tax = items.reduce(
    (a, it) => a.plus(q2(q2(it.qty.mul(it.price)).mul(ratio).mul(it.tax ?? taxPct).div(100))),
    new Dec(0),
  );
  const ship = q2(shipping);
  const total = sub.minus(disc).plus(tax).plus(ship);
  return { subtotal: q2(sub), discount: disc, tax: q2(tax), shipping: ship, total: q2(total) };
}

export function tRows(t: DocTotals, cur: string, p: Record<string, any>, extra: [string, string][] = []): [string, string][] {
  const rows: [string, string][] = [["Subtotal", money(t.subtotal, cur)]];
  if (!t.discount.isZero()) rows.push(["Discount", `-${money(t.discount, cur)}`]);
  const taxRate = D(p.tax);
  if (!t.tax.isZero() || !taxRate.isZero()) {
    rows.push([!taxRate.isZero() ? `Tax (${taxRate.toString()}%)` : "Tax", money(t.tax, cur)]);
  }
  if (!t.shipping.isZero()) rows.push(["Shipping", money(t.shipping, cur)]);
  rows.push(...extra);
  return rows;
}

export function asciiStem(filename: string, fallback = "file"): string {
  const base = filename.replace(/\.[^.]+$/, "");
  const clean = base.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return clean || fallback;
}
