/* Independent validators for Data Generator output (task A06): nothing here imports the data banks or the engine's own checks.
 * Sources: ISO 3166 / 4217 / ITU calling codes (table below), Intl, node:net, ISO 13616 mod 97, Luhn, RFC 9562, RFC 5737. */
import { BlockList, isIP, isIPv4 } from "node:net";

export const DAY = 86_400_000;

// iso2 | iso3 | English name | calling code | continent | currency | capital lat | capital lng
const COUNTRY_TABLE = `KH KHM Cambodia 855 Asia KHR 11.56 104.92
TH THA Thailand 66 Asia THB 13.75 100.50
VN VNM Vietnam 84 Asia VND 21.03 105.85
LA LAO Laos 856 Asia LAK 17.97 102.60
MY MYS Malaysia 60 Asia MYR 3.14 101.69
SG SGP Singapore 65 Asia SGD 1.35 103.82
CN CHN China 86 Asia CNY 39.90 116.40
JP JPN Japan 81 Asia JPY 35.68 139.69
KR KOR South_Korea 82 Asia KRW 37.57 126.98
IN IND India 91 Asia INR 28.61 77.21
AU AUS Australia 61 Oceania AUD -35.28 149.13
NZ NZL New_Zealand 64 Oceania NZD -36.85 174.76
GB GBR United_Kingdom 44 Europe GBP 51.51 -0.13
FR FRA France 33 Europe EUR 48.86 2.35
DE DEU Germany 49 Europe EUR 52.52 13.41
ES ESP Spain 34 Europe EUR 40.42 -3.70
IT ITA Italy 39 Europe EUR 41.90 12.50
US USA United_States 1 Americas USD 38.90 -77.04
CA CAN Canada 1 Americas CAD 45.42 -75.70
BR BRA Brazil 55 Americas BRL -15.79 -47.88
ZA ZAF South_Africa 27 Africa ZAR -25.75 28.19
EG EGY Egypt 20 Africa EGP 30.04 31.24
AE ARE United_Arab_Emirates 971 Asia AED 24.45 54.38
GA GAB Gabon 241 Africa XAF 0.39 9.45`;

export const COUNTRIES = COUNTRY_TABLE.split("\n").map((l) => {
  const [iso2, iso3, name, call, continent, currency, lat, lng] = l.split(" ");
  return { iso2, iso3, name: name.replaceAll("_", " "), call: `+${call}`, continent, currency, lat: +lat, lng: +lng };
});
export const ISO2 = new Set(COUNTRIES.map((c) => c.iso2));
export const CALLS = new Set(COUNTRIES.map((c) => c.call));
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
export const COUNTRY_NAMES = new Set([...COUNTRIES.map((c) => c.name), ...COUNTRIES.map((c) => regionNames.of(c.iso2)!)]);
export const CURRENCY_CODES = new Set(Intl.supportedValuesOf("currency"));
export const TIME_ZONES = new Set([...Intl.supportedValuesOf("timeZone"), "UTC", "Asia/Ho_Chi_Minh", "Asia/Phnom_Penh", "Asia/Kolkata"]);

const KHMER_DIGITS = "០១២៣៤៥៦៧៨៩";
export const latinDigits = (s: string) => s.replace(/[០-៩]/g, (d) => String(KHMER_DIGITS.indexOf(d)));

export const isDate = (v: unknown): boolean =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export const isDateTime = (v: unknown): boolean =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?(Z|[+-]\d{2}:\d{2})$/.test(v) &&
  isDate(v.slice(0, 10)) &&
  !Number.isNaN(Date.parse(v));
export const isClock = (v: unknown) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/** RFC 9562 version 4, variant 10. */
export const isUuid4 = (v: unknown) =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);

export function luhn(pan: string): boolean {
  let sum = 0;
  [...pan].reverse().forEach((ch, i) => {
    let d = +ch * (i % 2 ? 2 : 1);
    if (d > 9) d -= 9;
    sum += d;
  });
  return /^\d+$/.test(pan) && sum % 10 === 0;
}
/** ISO 13616: move the first four characters to the end, letters become 10..35, the number mod 97 is 1. */
export function ibanOk(iban: string): boolean {
  const s = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  return BigInt(s) % 97n === 1n;
}

const PRIVATE = new BlockList();
PRIVATE.addSubnet("10.0.0.0", 8);
PRIVATE.addSubnet("172.16.0.0", 12);
PRIVATE.addSubnet("192.168.0.0", 16);
const DOC = new BlockList();
DOC.addSubnet("192.0.2.0", 24);
DOC.addSubnet("198.51.100.0", 24);
DOC.addSubnet("203.0.113.0", 24);
export const isPrivateIp = (v: string) => isIPv4(v) && PRIVATE.check(v);
export const isDocIp = (v: string) => isIPv4(v) && DOC.check(v);
export const isAnyIp = (v: string) => isIP(v) !== 0;

/** Hosts reserved by RFC 2606 / 6761 (never a real site). */
export const RESERVED_HOST = /(^|\.)(example\.(com|org|net)|[a-z0-9-]+\.(test|example|invalid|localhost)|localhost)$/;
export const isReservedEmail = (v: unknown) =>
  typeof v === "string" && /^[a-z0-9._+-]+@[a-z0-9.-]+$/i.test(v) && RESERVED_HOST.test(v.split("@")[1]);
export const isReservedUrl = (v: unknown) => {
  if (typeof v !== "string" || !URL.canParse(v)) return false;
  const u = new URL(v);
  return /^(https?|ftp|wss?):$/.test(u.protocol) && RESERVED_HOST.test(u.hostname);
};

/** Cambodian mobile prefixes of the licensed operators (Smart, Cellcard, Metfone, qb, Cootel, Seatel). */
const KH_PREFIXES =
  "10 11 12 13 14 15 16 17 18 31 38 60 61 66 67 68 69 70 71 76 77 78 79 80 81 83 84 85 86 87 88 89 90 92 93 95 96 97 98 99".split(" ");
export const isKhMobile = (v: string) => {
  const m = /^(?:\+855 |0)(\d{2}) \d{3} \d{3}$/.exec(v);
  return !!m && KH_PREFIXES.includes(m[1]);
};
/** Local or international phone shape: Cambodian mobile / Phnom Penh landline, NANP, or "+<known code> groups". */
export const isPhone = (v: unknown) => {
  if (typeof v !== "string") return false;
  if (isKhMobile(v) || /^(\+855 |0)23 \d{3} \d{3}$/.test(v)) return true;
  if (/^(\+1 \d{3} \d{3} \d{4}|\(\d{3}\) \d{3}-\d{4})$/.test(v)) return true;
  const m = /^(\+\d{1,3}) \d{3} \d{3} \d{4}$/.exec(v);
  return !!m && CALLS.has(m[1]);
};

export const num =
  (lo: number, hi: number, decimals = 10) =>
  (v: unknown) =>
    typeof v === "number" &&
    Number.isFinite(v) &&
    v >= lo &&
    v <= hi &&
    Math.abs(v * 10 ** decimals - Math.round(v * 10 ** decimals)) < 1e-6;
export const int = (lo: number, hi: number) => (v: unknown) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
export const oneOf = (list: string) => {
  const s = new Set(list.split("|"));
  return (v: unknown) => typeof v === "string" && s.has(v);
};
export const re = (r: RegExp) => (v: unknown) => typeof v === "string" && r.test(v);
export const bool = (v: unknown) => typeof v === "boolean";
/** Human-readable text: non-empty, trimmed, no leftovers of a failed template or lookup. */
export const text = (v: unknown) =>
  typeof v === "string" && v.length > 0 && v === v.trim() && !/undefined|\bNaN\b|\[object|\{\w+\}|\$\{/.test(v);
export const money = num(0, 10_000_000, 2);

/** Flattens a JSON value into [path, leaf] pairs; array indexes become "[]". */
export function leaves(v: unknown, path = "", out: [string, unknown][] = []): [string, unknown][] {
  if (Array.isArray(v)) v.forEach((x) => leaves(x, `${path}[]`, out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) leaves(x, path ? `${path}.${k}` : k, out);
  else out.push([path.replace(/^\[\]\.?/, ""), v]);
  return out;
}

/** Accepted rounding for money computed in floating point. */
export const near = (a: number, b: number, eps = 0.011) => Math.abs(a - b) <= eps;
