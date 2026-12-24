/* Payload engines shared by the schema tools: field paths, structural diff, sensitive data detection and masking, size accounting,
 * extra format checks (E.164, ISO 3166 / 4217, IBAN) and XPath on top of the browser DOMParser / document.evaluate. */
import pako from "pako";
import { fail } from "./spec";
import { canonical, esc, hasOwn, isObj, setOwn, type Obj } from "./an-kit";

// ------------------------------------------------------------------------------------------------------ field paths

export type Tok = string | number | "*";
/** `a.b[0].c`, `items[].id`, `data["x.y"]`, `/a/b` (JSON pointer) -> tokens. `[]` and `[*]` are wildcards. */
export function parseFieldPath(src: string): Tok[] {
  const s = src.trim().replace(/^\$\.?/, "");
  if (s.startsWith("/"))
    return s
      .slice(1)
      .split("/")
      .map((x) => x.replace(/~1/g, "/").replace(/~0/g, "~"));
  const toks: Tok[] = [];
  let i = 0;
  let cur = "";
  const flush = (): void => {
    if (cur) toks.push(cur === "*" ? "*" : cur);
    cur = "";
  };
  while (i < s.length) {
    const c = s[i];
    if (c === ".") {
      flush();
      i++;
    } else if (c === "[") {
      flush();
      const end = s.indexOf("]", i);
      if (end < 0) fail("INVALID_PATH", ["Unclosed [ in path {p}.", "មិនបានបិទ [ ក្នុង path {p}។"], { p: src.slice(0, 60) });
      const inner = s.slice(i + 1, end).trim();
      if (inner === "" || inner === "*") toks.push("*");
      else if (/^-?\d+$/.test(inner)) toks.push(Number(inner));
      else toks.push(inner.replace(/^(['"])(.*)\1$/, "$2"));
      i = end + 1;
    } else {
      cur += c;
      i++;
    }
  }
  flush();
  return toks;
}

export interface Hit {
  pointer: string;
  value: unknown;
  parent: Obj | unknown[] | null;
  key: string | number | null;
}

/** All values matching the tokens (wildcard fans out over arrays and object values). Missing paths yield `{ missing: true }` entries when asked. */
export function resolveTokens(root: unknown, toks: Tok[], missing = false): (Hit & { missing?: boolean })[] {
  let cur: (Hit & { missing?: boolean })[] = [{ pointer: "", value: root, parent: null, key: null }];
  for (const t of toks) {
    const next: (Hit & { missing?: boolean })[] = [];
    for (const h of cur) {
      if (h.missing) {
        next.push(h);
        continue;
      }
      const v = h.value;
      if (t === "*") {
        if (Array.isArray(v)) v.forEach((x, i) => next.push({ pointer: `${h.pointer}/${i}`, value: x, parent: v, key: i }));
        else if (isObj(v)) for (const k of Object.keys(v)) next.push({ pointer: `${h.pointer}/${esc(k)}`, value: v[k], parent: v, key: k });
      } else if (typeof t === "number" && Array.isArray(v)) {
        const i = t < 0 ? v.length + t : t;
        if (i >= 0 && i < v.length) next.push({ pointer: `${h.pointer}/${i}`, value: v[i], parent: v, key: i });
        else if (missing) next.push({ pointer: `${h.pointer}/${t}`, value: undefined, parent: v, key: i, missing: true });
      } else if (isObj(v) && hasOwn(v, String(t)))
        next.push({ pointer: `${h.pointer}/${esc(String(t))}`, value: v[String(t)], parent: v, key: String(t) });
      else if (missing)
        next.push({ pointer: `${h.pointer}/${esc(String(t))}`, value: undefined, parent: null, key: String(t), missing: true });
    }
    cur = next;
    if (cur.length > 50_000) fail("TOO_MANY_MATCHES", ["The path matches too many values.", "path ត្រូវនឹងតម្លៃច្រើនពេក។"]);
  }
  return cur;
}

/** Every leaf of a JSON value as { pointer, value } (iterative, capped). */
export function leaves(root: unknown, cap = 200_000): { pointer: string; value: unknown; key: string }[] {
  const out: { pointer: string; value: unknown; key: string }[] = [];
  const stack: [unknown, string, string][] = [[root, "", ""]];
  while (stack.length && out.length < cap) {
    const [v, p, k] = stack.pop()!;
    if (Array.isArray(v)) for (let i = v.length - 1; i >= 0; i--) stack.push([v[i], `${p}/${i}`, k]);
    else if (isObj(v)) {
      const keys = Object.keys(v);
      for (let i = keys.length - 1; i >= 0; i--) stack.push([v[keys[i]], `${p}/${esc(keys[i])}`, keys[i]]);
    } else out.push({ pointer: p || "(root)", value: v, key: k });
  }
  return out;
}

export const jtype = (v: unknown): string =>
  v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "number" ? (Number.isInteger(v) ? "integer" : "number") : typeof v;

// ------------------------------------------------------------------------------------------------------ structural diff

export interface Diff {
  pointer: string;
  kind: "added" | "removed" | "changed" | "type-changed";
  a?: unknown;
  b?: unknown;
}
export interface DiffOptions {
  ignoreKeys: Set<string>;
  ignoreOrder: boolean;
  tolerance: number;
  caseInsensitive: boolean;
}
const brief = (v: unknown): string => {
  const s = JSON.stringify(v) ?? "undefined";
  return s.length > 80 ? s.slice(0, 77) + "..." : s;
};
export const showDiffValue = brief;

export function diffValues(a: unknown, b: unknown, o: DiffOptions, cap = 5000): Diff[] {
  const out: Diff[] = [];
  const stack: [unknown, unknown, string, number][] = [[a, b, "", 0]];
  while (stack.length && out.length < cap) {
    const [x0, y0, p, depth] = stack.pop()!;
    let x = x0;
    let y = y0;
    if (depth > 200) continue;
    if (o.ignoreOrder && Array.isArray(x) && Array.isArray(y)) {
      const sort = (l: unknown[]): unknown[] =>
        [...l].sort((m, n) => (canonical(m) < canonical(n) ? -1 : canonical(m) > canonical(n) ? 1 : 0));
      x = sort(x);
      y = sort(y);
    }
    if (isObj(x) && isObj(y)) {
      const keys = new Map<string, string>();
      const norm = (k: string): string => (o.caseInsensitive ? k.toLowerCase() : k);
      for (const k of Object.keys(x)) keys.set(norm(k), k);
      const ykeys = new Map<string, string>();
      for (const k of Object.keys(y)) ykeys.set(norm(k), k);
      const all = [...new Set([...keys.keys(), ...ykeys.keys()])].sort().reverse();
      for (const nk of all) {
        const ka = keys.get(nk);
        const kb = ykeys.get(nk);
        if ((ka !== undefined && o.ignoreKeys.has(ka)) || (kb !== undefined && o.ignoreKeys.has(kb))) continue;
        const here = `${p}/${esc(kb ?? ka ?? nk)}`;
        if (ka === undefined) out.push({ pointer: here, kind: "added", b: y[kb!] });
        else if (kb === undefined) out.push({ pointer: here, kind: "removed", a: x[ka] });
        else stack.push([x[ka], y[kb], here, depth + 1]);
      }
    } else if (Array.isArray(x) && Array.isArray(y)) {
      const n = Math.max(x.length, y.length);
      for (let i = n - 1; i >= 0; i--) {
        const here = `${p}/${i}`;
        if (i >= x.length) out.push({ pointer: here, kind: "added", b: y[i] });
        else if (i >= y.length) out.push({ pointer: here, kind: "removed", a: x[i] });
        else stack.push([x[i], y[i], here, depth + 1]);
      }
    } else if (jtype(x) === jtype(y) || (typeof x === "number" && typeof y === "number")) {
      const same =
        typeof x === "number" && typeof y === "number"
          ? Math.abs(x - y) <= o.tolerance
          : typeof x === "string" && typeof y === "string" && o.caseInsensitive
            ? x.toLowerCase() === y.toLowerCase()
            : canonical(x) === canonical(y);
      if (!same) out.push({ pointer: p || "(root)", kind: "changed", a: x, b: y });
    } else out.push({ pointer: p || "(root)", kind: "type-changed", a: x, b: y });
  }
  return out.sort((m, n) => (m.pointer < n.pointer ? -1 : m.pointer > n.pointer ? 1 : 0));
}

// ------------------------------------------------------------------------------------------------------ sensitive data

export interface Detector {
  id: string;
  label: string;
  severity: "high" | "medium" | "low";
  re: RegExp;
  check?: (m: string) => boolean;
}

export const luhn = (digits: string): boolean => {
  const d = digits.replace(/\D/g, "");
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
};

export function ibanValid(s: string): boolean {
  const iban = s.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const v = ch >= "A" ? String(ch.charCodeAt(0) - 55) : ch;
    for (const dgt of v) rem = (rem * 10 + Number(dgt)) % 97;
  }
  return rem === 1;
}

export const DETECTORS: Detector[] = [
  { id: "private-key", label: "PEM private key", severity: "high", re: /-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----/g },
  { id: "jwt", label: "JSON Web Token", severity: "high", re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{0,512}/g },
  { id: "aws-access-key", label: "AWS access key id", severity: "high", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { id: "github-token", label: "GitHub token", severity: "high", re: /\bgh[pousr]_[A-Za-z0-9]{36,255}\b/g },
  { id: "slack-token", label: "Slack token", severity: "high", re: /\bxox[abprs]-[A-Za-z0-9-]{10,100}\b/g },
  { id: "google-api-key", label: "Google API key", severity: "high", re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { id: "stripe-key", label: "Stripe secret key", severity: "high", re: /\b[sr]k_(?:live|test)_[0-9a-zA-Z]{16,99}\b/g },
  { id: "bearer-token", label: "Bearer credential", severity: "high", re: /\bBearer\s+[A-Za-z0-9._~+/=-]{16,2000}/g },
  { id: "basic-credential", label: "Basic credential", severity: "high", re: /\bBasic\s+[A-Za-z0-9+/]{8,1000}={0,2}/g },
  {
    id: "url-credentials",
    label: "Credentials inside a URL",
    severity: "high",
    re: /\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s/:@]{1,100}:[^\s/@]{1,100}@/gi,
  },
  { id: "credit-card", label: "Payment card number (Luhn valid)", severity: "high", re: /\b(?:\d[ -]?){12,18}\d\b/g, check: luhn },
  {
    id: "iban",
    label: "IBAN (checksum valid)",
    severity: "medium",
    re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g,
    check: ibanValid,
  },
  { id: "us-ssn", label: "US social security number", severity: "high", re: /\b\d{3}-\d{2}-\d{4}\b/g },
  { id: "email", label: "E-mail address", severity: "medium", re: /\b[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,255}\.[A-Za-z]{2,24}\b/g },
  { id: "phone-e164", label: "Phone number (E.164)", severity: "medium", re: /(?<![\w+])\+[1-9]\d{7,14}\b/g },
  { id: "ipv4", label: "IPv4 address", severity: "low", re: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g },
];

/** Field names that suggest a secret, with the reason shown to the user. */
export const SENSITIVE_KEYS: { re: RegExp; label: string }[] = [
  { re: /pass(?:word|wd|phrase)?$|^pwd$/i, label: "password-like field name" },
  { re: /secret|private[-_]?key|client[-_]?secret/i, label: "secret-like field name" },
  { re: /(?:^|[-_.])(?:access|refresh|id|auth|api|session|bearer|csrf|xsrf)?[-_.]?token$|^token$/i, label: "token-like field name" },
  { re: /api[-_]?key|apikey|x-api-key/i, label: "API key field name" },
  { re: /^authorization$|^cookie$|^set-cookie$/i, label: "credential header-like field name" },
  { re: /^(?:ssn|social[-_]?security|tax[-_]?id|national[-_]?id|passport)/i, label: "government identifier field name" },
  { re: /card[-_]?(?:number|no)|^pan$|^cvv$|^cvc$|security[-_]?code/i, label: "payment card field name" },
  { re: /^iban$|account[-_]?number|routing[-_]?number/i, label: "bank account field name" },
];

export interface Finding {
  pointer: string;
  id: string;
  label: string;
  severity: "high" | "medium" | "low";
  by: "value" | "name";
  preview: string;
}

/** Shows the shape of a secret without revealing it. */
export function previewOf(s: string): string {
  const t = s.replace(/\s+/g, " ");
  if (t.length <= 6) return "*".repeat(t.length);
  return `${t.slice(0, 2)}${"*".repeat(Math.min(8, t.length - 4))}${t.slice(-2)} (${t.length} chars)`;
}

export function scanString(s: string): { id: string; label: string; severity: Detector["severity"]; index: number; match: string }[] {
  const hits: { id: string; label: string; severity: Detector["severity"]; index: number; match: string }[] = [];
  if (s.length > 200_000) s = s.slice(0, 200_000);
  for (const d of DETECTORS) {
    const re = new RegExp(d.re.source, d.re.flags);
    let m: RegExpExecArray | null;
    let guard = 0;
    while ((m = re.exec(s)) && guard++ < 200) {
      if (m[0] === "") re.lastIndex++;
      else if (!d.check || d.check(m[0])) hits.push({ id: d.id, label: d.label, severity: d.severity, index: m.index, match: m[0] });
    }
  }
  return hits;
}

export function detectSensitive(root: unknown, useNames = true): Finding[] {
  const out: Finding[] = [];
  for (const l of leaves(root)) {
    const name = useNames ? SENSITIVE_KEYS.find((k) => k.re.test(l.key)) : undefined;
    if (name && l.value !== null && l.value !== "" && l.value !== undefined)
      out.push({
        pointer: l.pointer,
        id: "sensitive-name",
        label: name.label,
        severity: "high",
        by: "name",
        preview: previewOf(String(l.value)),
      });
    if (typeof l.value === "string")
      for (const h of scanString(l.value))
        out.push({ pointer: l.pointer, id: h.id, label: h.label, severity: h.severity, by: "value", preview: previewOf(h.match) });
    if (out.length > 2000) break;
  }
  return out;
}

export type MaskMode = "full" | "partial" | "remove";
export function maskString(s: string, mode: MaskMode): string {
  if (mode === "full") return "***";
  if (/^[^\s@]+@[^\s@]+$/.test(s)) return `${s[0]}***@${s.split("@")[1]}`;
  const digits = s.replace(/\D/g, "");
  if (s.length >= 8 && digits.length >= s.length - 4) return `${"*".repeat(Math.max(4, s.length - 4))}${s.slice(-4)}`;
  if (s.length >= 12) return `${s.slice(0, 2)}${"*".repeat(s.length - 4)}${s.slice(-2)}`;
  return "***";
}

/** Replaces detector matches inside a text with [REDACTED:id] (cards keep the last 4 digits in partial mode). */
export function maskText(s: string, mode: MaskMode): { text: string; count: number } {
  const sorted = scanString(s).sort((a, b) => a.index - b.index || b.match.length - a.match.length);
  const hits: typeof sorted = [];
  for (const h of sorted) {
    const last = hits[hits.length - 1];
    if (!last || h.index >= last.index + last.match.length) hits.push(h);
  }
  let out = "";
  let at = 0;
  for (const h of hits) {
    out += s.slice(at, h.index);
    out +=
      mode === "partial" && h.id === "credit-card"
        ? `[REDACTED:${h.id}:****${h.match.replace(/\D/g, "").slice(-4)}]`
        : `[REDACTED:${h.id}]`;
    at = h.index + h.match.length;
  }
  return { text: out + s.slice(at), count: hits.length };
}

/** Masks a JSON value: fields (names, wildcards `*token*`, or paths) and, optionally, secrets found inside string values. */
export function maskJson(
  root: unknown,
  o: { fields: string[]; mode: MaskMode; patterns: boolean; defaults: boolean },
): { value: unknown; count: number; where: string[] } {
  const where: string[] = [];
  const nameRes = o.fields
    .filter((f) => !/[./[\]]/.test(f))
    .map((f) => new RegExp("^" + f.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$", "i"));
  const pathToks = o.fields.filter((f) => /[./[\]]/.test(f)).map(parseFieldPath);
  const pathPointers = new Set<string>();
  for (const t of pathToks) for (const h of resolveTokens(root, t)) pathPointers.add(h.pointer);
  let count = 0;
  const walk = (v: unknown, p: string, key: string, depth: number): unknown => {
    if (depth > 150) return v;
    const named = nameRes.some((r) => r.test(key)) || (o.defaults && SENSITIVE_KEYS.some((k) => k.re.test(key))) || pathPointers.has(p);
    if (named && key !== "" && (v === null || typeof v !== "object")) {
      if (v === null || v === "") return v;
      count++;
      where.push(p || "(root)");
      return o.mode === "remove" ? undefined : maskString(String(v), o.mode);
    }
    if (Array.isArray(v))
      return v
        .map((x, i) => walk(x, `${p}/${i}`, key, depth + 1))
        .filter((x, i) => !(o.mode === "remove" && x === undefined && v[i] !== undefined));
    if (isObj(v)) {
      const out: Obj = {};
      for (const k of Object.keys(v)) {
        const r = named && o.mode === "remove" ? undefined : walk(v[k], `${p}/${esc(k)}`, k, depth + 1);
        if (named && key !== "" && o.mode !== "remove") {
          count++;
          where.push(`${p}/${esc(k)}`);
          setOwn(out, k, typeof v[k] === "object" && v[k] !== null ? r : maskString(String(v[k]), o.mode));
        } else if (r !== undefined || v[k] === undefined) setOwn(out, k, r);
      }
      return out;
    }
    if (typeof v === "string" && o.patterns) {
      const m = maskText(v, o.mode);
      if (m.count) {
        count += m.count;
        where.push(p || "(root)");
        return m.text;
      }
    }
    return v;
  };
  return { value: walk(root, "", "", 0), count, where };
}

// ------------------------------------------------------------------------------------------------------ sizes

export const utf8Length = (s: string): number => new TextEncoder().encode(s).length;
export interface SizeReport {
  chars: number;
  utf8: number;
  utf16: number;
  minified: number | null;
  pretty: number | null;
  gzip: number;
  deflate: number;
  base64: number;
  base64url: number;
}
export function sizesOf(text: string): SizeReport {
  const bytes = new TextEncoder().encode(text);
  let minified: number | null = null;
  let prettyN: number | null = null;
  try {
    const v = JSON.parse(text);
    minified = utf8Length(JSON.stringify(v));
    prettyN = utf8Length(JSON.stringify(v, null, 2));
  } catch {
    /* not JSON */
  }
  return {
    chars: [...text].length,
    utf8: bytes.length,
    utf16: text.length * 2,
    minified,
    pretty: prettyN,
    gzip: pako.gzip(bytes, { level: 6 }).length,
    deflate: pako.deflate(bytes, { level: 6 }).length,
    base64: 4 * Math.ceil(bytes.length / 3),
    base64url: Math.ceil((bytes.length * 4) / 3),
  };
}

// ------------------------------------------------------------------------------------------------------ extra format checks

const COUNTRIES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );
const CURRENCIES =
  "AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWL".split(
    " ",
  );
const CS = new Set(COUNTRIES);
const CU = new Set(CURRENCIES);

export const EXTRA_FORMATS: Record<string, (s: string) => boolean> = {
  e164: (s) => /^\+[1-9]\d{6,14}$/.test(s),
  "iso-country": (s) => CS.has(s),
  "iso-currency": (s) => CU.has(s),
  iban: ibanValid,
  "credit-card": luhn,
  "hex-color": (s) => /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s),
  semver: (s) => /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-.]+)?(?:\+[0-9A-Za-z-.]+)?$/.test(s),
  "iso-language": (s) => /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(s),
  "mac-address": (s) => /^(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/.test(s),
  port: (s) => /^\d{1,5}$/.test(s) && Number(s) >= 1 && Number(s) <= 65535,
};

// ------------------------------------------------------------------------------------------------------ XPath

export interface XPathRow {
  kind: string;
  value: string;
}

/** Evaluates an XPath 1.0 expression with the browser DOM (document.evaluate). DOCTYPE / entity declarations are refused (XXE, entity bombs). */
export function xpathQuery(xml: string, expr: string, namespaces: Record<string, string>, cap = 2000): { rows: XPathRow[]; type: string } {
  if (typeof DOMParser === "undefined")
    fail("UNSUPPORTED", [
      "XPath needs DOMParser and document.evaluate, which this environment lacks.",
      "XPath ត្រូវការ DOMParser និង document.evaluate ដែលបរិស្ថាននេះមិនមាន។",
    ]);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml))
    fail("DOCTYPE_REFUSED", [
      "DOCTYPE and ENTITY declarations are refused (XXE and entity-expansion protection). Remove them and retry.",
      "ការប្រកាស DOCTYPE និង ENTITY ត្រូវបានបដិសេធ (ការពារ XXE)។ សូមដកចេញហើយព្យាយាមម្ដងទៀត។",
    ]);
  if (expr.length > 2000) fail("INVALID_XPATH", ["The XPath is longer than 2000 characters.", "XPath វែងជាង 2000 តួអក្សរ។"]);
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const err = doc.getElementsByTagName("parsererror")[0];
  if (err)
    fail("INVALID_XML", ["The XML is not well-formed: {d}.", "XML មិនមែនជា well-formed ទេ៖ {d}។"], {
      d: (err.textContent ?? "").replace(/\s+/g, " ").slice(0, 200),
    });
  const resolver = (prefix: string | null): string | null => (prefix && hasOwn(namespaces, prefix) ? namespaces[prefix] : null);
  let res: XPathResult;
  try {
    res = doc.evaluate(expr, doc, resolver, 0 /* ANY_TYPE */, null);
  } catch (e) {
    return fail("INVALID_XPATH", ["Invalid XPath: {d}.", "XPath មិនត្រឹមត្រូវ៖ {d}។"], {
      d: (e instanceof Error ? e.message : String(e)).slice(0, 200),
    });
  }
  const rows: XPathRow[] = [];
  const ser = new XMLSerializer();
  switch (res.resultType) {
    case 1:
      return { rows: [{ kind: "number", value: String(res.numberValue) }], type: "number" };
    case 2:
      return { rows: [{ kind: "string", value: res.stringValue }], type: "string" };
    case 3:
      return { rows: [{ kind: "boolean", value: String(res.booleanValue) }], type: "boolean" };
    default: {
      for (let n = res.iterateNext(); n && rows.length < cap; n = res.iterateNext()) {
        if (n.nodeType === 1) rows.push({ kind: "element", value: ser.serializeToString(n) });
        else if (n.nodeType === 2) rows.push({ kind: "attribute", value: `${(n as Attr).name}="${(n as Attr).value}"` });
        else if (n.nodeType === 3 || n.nodeType === 4) rows.push({ kind: "text", value: n.nodeValue ?? "" });
        else rows.push({ kind: `node(${n.nodeType})`, value: n.nodeValue ?? n.nodeName });
      }
      return { rows, type: "node-set" };
    }
  }
}
