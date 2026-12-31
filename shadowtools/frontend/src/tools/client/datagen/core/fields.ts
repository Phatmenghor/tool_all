/* Field catalog: every generator field type (person, address, finance, network, text, ...) as one seeded function over a row context. */
import * as B from "./banks";
import { CITY_REGION } from "./geo-data";
import type { Loc } from "./banks";
import type { Rng } from "./rng";

export interface Ctx {
  r: Rng;
  loc: Loc;
  /** Zero-based row index. */
  i: number;
  /** Values already produced for this row. */
  row: Record<string, unknown>;
  /** Per-row memory so related fields stay consistent (gender, names, company, ...). */
  memo: Record<string, unknown>;
  /** Anchor "now" in epoch milliseconds (fixed by default so a seed reproduces exactly). */
  anchor: number;
  args: string[];
}
export type FieldFn = (c: Ctx) => unknown;

export const DAY = 86_400_000;
export const DEFAULT_ANCHOR = Date.UTC(2026, 0, 1);

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const KH_DIGITS = "០១២៣៤៥៦៧៨៩";
export const khDigits = (s: string | number): string => String(s).replace(/\d/g, (d) => KH_DIGITS[+d]);
export const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const isoDateTime = (ms: number) => new Date(ms).toISOString().replace(".000Z", "Z");
const kh = (c: Ctx) => c.loc === "kh";
const num = (c: Ctx, s: string | number) => (kh(c) ? khDigits(s) : String(s));
const arg = (c: Ctx, i: number, def: number): number => {
  const v = Number(c.args[i]);
  return c.args[i] !== undefined && c.args[i] !== "" && Number.isFinite(v) ? v : def;
};
const argS = (c: Ctx, i: number, def: string) => (c.args[i] !== undefined && c.args[i] !== "" ? c.args[i] : def);
const pickForm = (c: Ctx, bank: readonly string[]) => B.form(c.r.pick(bank), kh(c));
const hex = (c: Ctx, n: number) => c.r.chars(n, "0123456789abcdef");

// ---- person
const gender = (c: Ctx): "male" | "female" => (c.memo.gender ??= c.r.bool() ? "male" : "female") as "male" | "female";
const nameBank = (c: Ctx) => B.NAMES[c.loc];
function firstRaw(c: Ctx): string {
  return (c.memo.first ??= c.r.pick(nameBank(c)[gender(c)])) as string;
}
function lastRaw(c: Ctx): string {
  return (c.memo.last ??= c.r.pick(nameBank(c).last)) as string;
}
const native = (c: Ctx) => c.loc !== "en";
const first = (c: Ctx) => B.form(firstRaw(c), native(c));
const last = (c: Ctx) => B.form(lastRaw(c), native(c));
const middle = (c: Ctx) => B.form(c.r.pick(nameBank(c).middle), native(c));
function join(c: Ctx, f: string, l: string, nat: boolean): string {
  if (c.loc === "en") return `${f} ${l}`;
  if (c.loc === "kh") return `${l} ${f}`;
  return nat ? `${l}${f}` : `${l} ${f}`;
}
const fullName = (c: Ctx) => join(c, first(c), last(c), true);
const fullLatin = (c: Ctx) => join(c, B.form(firstRaw(c), false), B.form(lastRaw(c), false), false);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "") || "user";
const latinFirst = (c: Ctx) => slug(B.form(firstRaw(c), false));
const latinLast = (c: Ctx) => slug(B.form(lastRaw(c), false));
const EMAIL_DOMAINS = ["example.com", "example.org", "example.net", "mail.example.com", "test.example.org"];
const email = (c: Ctx) => `${latinFirst(c)}.${latinLast(c)}${c.r.int(1, 999)}@${c.r.pick(EMAIL_DOMAINS)}`;
const username = (c: Ctx) => `${latinFirst(c)}${c.r.pick([".", "_", ""])}${latinLast(c)}${c.r.int(1, 99)}`;
const nickname = (c: Ctx) => {
  const a = c.r.pick(B.ADJ);
  const w = c.r.pick(B.WORDS);
  return a[0].toUpperCase() + a.slice(1) + w[0].toUpperCase() + w.slice(1);
};
const dobMs = (c: Ctx) => c.anchor - c.r.int(18 * 365, 80 * 365) * DAY;
/** Completed calendar years: a day count divided by 365.25 is one short on some birthdays. */
export function ageOn(dob: string, at: number): number {
  const b = new Date(dob);
  const a = new Date(at);
  const before = a.getUTCMonth() < b.getUTCMonth() || (a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() < b.getUTCDate());
  return a.getUTCFullYear() - b.getUTCFullYear() - (before ? 1 : 0);
}
const age = (c: Ctx) => (typeof c.row.dob === "string" ? ageOn(c.row.dob, c.anchor) : c.r.int(18, 80));

// ---- contact
const KH_MOBILE = ["12", "15", "16", "17", "69", "70", "77", "78", "85", "86", "89", "92", "93", "95", "96", "98", "99"];
const digits = (c: Ctx, n: number) => c.r.chars(n, "0123456789");
const khMobile = (c: Ctx, intl: boolean) =>
  (intl ? "+855 " : "0") + c.r.pick(KH_MOBILE).replace(/^0/, "") + " " + digits(c, 3) + " " + digits(c, 3);
const khLand = (c: Ctx, intl: boolean) => (intl ? "+855 " : "0") + `23 ${digits(c, 3)} ${digits(c, 3)}`;
function intlPhone(c: Ctx): string {
  const country = COUNTRY_MEMO(c);
  return `+${country.call} ${digits(c, 3)} ${digits(c, 3)} ${digits(c, 4)}`;
}
/** Khmer-locale rows describe a Cambodian record, so their country is Cambodia (phone, address and city agree). */
const khHome = (c: Ctx) => {
  if (kh(c)) c.memo.country ??= B.COUNTRIES.find((x) => x.iso2 === "KH");
};
const phone = (c: Ctx) => {
  khHome(c);
  return kh(c) ? khMobile(c, true) : intlPhone(c);
};

// ---- address
const provIdx = (c: Ctx) => (c.memo.prov ??= c.r.int(0, B.PROVINCES.length - 1)) as number;
const province = (c: Ctx) => B.form(B.PROVINCES[provIdx(c)], kh(c));
const postalKh = (c: Ctx): string => {
  const p = provIdx(c);
  return (c.memo.postalKh ??= pad(p === 0 ? 12 : p, 2) + digits(c, 3)) as string;
};
const postalIntl = (c: Ctx) => (c.memo.postalIntl ??= digits(c, 5)) as string;
const street = (c: Ctx) =>
  kh(c)
    ? `${c.r.bool() ? "ផ្លូវ " + khDigits(c.r.int(1, 600)) : B.form(c.r.pick(B.KH_STREETS), true)}`
    : c.r.bool()
      ? `Street ${c.r.int(1, 600)}`
      : B.form(c.r.pick(B.KH_STREETS), false);
const intlStreet = (c: Ctx) => `${c.r.int(1, 9999)} ${c.r.pick(B.INTL_STREETS)}`;
const cambodiaAddress = (c: Ctx) =>
  kh(c)
    ? `ផ្ទះលេខ ${khDigits(c.r.int(1, 300))}, ${street(c)}, សង្កាត់${B.form(c.r.pick(B.COMMUNES), true)}, ខណ្ឌ${B.form(c.r.pick(B.DISTRICTS), true)}, ${province(c)} ${khDigits(postalKh(c))}`
    : `No. ${c.r.int(1, 300)}, ${street(c)}, Sangkat ${B.form(c.r.pick(B.COMMUNES), false)}, Khan ${B.form(c.r.pick(B.DISTRICTS), false)}, ${province(c)} ${postalKh(c)}`;
const intlAddress = (c: Ctx) => {
  const co = COUNTRY_MEMO(c);
  const loc = cityRegion(c);
  return `${intlStreet(c)}, ${loc.city}, ${loc.region} ${postalIntl(c)}, ${co.name}`;
};
/** Country of this row: walks a seeded shuffle of the country table (no repeats while rows <= pool), else random. */
/** Department of the row; job titles are drawn from this department so the two always fit. */
const deptOf = (c: Ctx): string => (c.memo.dept ??= c.r.pick(B.DEPARTMENTS)) as string;
const jobOf = (c: Ctx): string => {
  if (!c.memo.job) {
    const names = B.DEPT_TITLES[B.form(deptOf(c), false)] ?? [];
    const pool = B.JOB_TITLES.filter((t) => names.includes(B.form(t, false)));
    c.memo.job = c.r.pick(pool.length ? pool : B.JOB_TITLES);
  }
  return c.memo.job as string;
};
const occupationOf = (c: Ctx): string => (c.memo.occupation ??= c.r.pick(B.OCCUPATIONS)) as string;
const COUNTRY_MEMO = (c: Ctx): B.Country => {
  if (!c.memo.country) {
    const perm = c.memo.countryPerm as number[] | undefined;
    c.memo.country = perm ? B.COUNTRIES[perm[c.i % perm.length]] : c.r.pick(B.COUNTRIES);
  }
  return c.memo.country as B.Country;
};
/** City and region of the row's country; Cambodia keeps its own provinces and native names. */
function cityRegion(c: Ctx): { city: string; region: string } {
  if (c.memo.cityRegion) return c.memo.cityRegion as { city: string; region: string };
  const co = COUNTRY_MEMO(c);
  let v: { city: string; region: string };
  if (co.iso2 === "KH") {
    const p = province(c);
    v = { city: p, region: p };
  } else {
    const list = CITY_REGION[co.iso2];
    if (list) {
      const [city, region] = c.r.pick(list);
      v = { city, region };
    } else {
      const city = co.tz.split("/").pop()!.replaceAll("_", " ");
      v = { city, region: city };
    }
  }
  c.memo.cityRegion = v;
  return v;
}
const lat = (c: Ctx) => +c.r.float(arg(c, 0, -90), arg(c, 1, 90)).toFixed(6);
const lng = (c: Ctx) => +c.r.float(arg(c, 0, -180), arg(c, 1, 180)).toFixed(6);

// ---- text
const wordsOf = (c: Ctx) =>
  kh(c) ? B.KH_WORDS : c.loc === "zh" ? B.ZH_WORDS : c.loc === "ja" ? B.JA_WORDS : c.loc === "ko" ? B.KO_WORDS : B.WORDS;
const word = (c: Ctx) => c.r.pick(wordsOf(c));
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
function sentence(c: Ctx, n = c.r.int(6, 12)): string {
  if (kh(c)) {
    const parts: string[] = [];
    for (let i = 0; i < n; i++) parts.push(c.r.pick(B.KH_WORDS), ...(i % 3 === 2 ? [c.r.pick(B.KH_CONNECT)] : []));
    return parts.join("") + "។";
  }
  if (c.loc === "zh" || c.loc === "ja") return Array.from({ length: n }, () => c.r.pick(wordsOf(c))).join("") + "。";
  const ws = Array.from({ length: n }, () => c.r.pick(wordsOf(c)));
  if (c.loc === "ko") return ws.join(" ") + ".";
  return cap(`${c.r.pick(B.ADJ)} ${ws.join(" ")}.`.replace(/ \./, "."));
}
const paragraph = (c: Ctx, n = c.r.int(3, 6)) => Array.from({ length: n }, () => sentence(c)).join(kh(c) ? "" : " ");
const title = (c: Ctx) =>
  kh(c)
    ? sentence(c, 3).replace("។", "")
    : cap(`${c.r.pick(B.ADJ)} ${c.r.pick(B.WORDS)} ${c.r.pick(["guide", "story", "notes", "report", "plan"])}`);
const hashtag = (c: Ctx) => `#${c.r.pick(B.WORDS)}${c.r.bool(0.3) ? c.r.int(1, 99) : ""}`;
const slugOf = (c: Ctx) => Array.from({ length: c.r.int(2, 5) }, () => c.r.pick(B.WORDS)).join("-");
const domain = (c: Ctx) =>
  `${c.r
    .pick(B.COMPANY_A)
    .toLowerCase()
    .replace(/[^a-z]/g, "")}${c.r.pick(["", "-", ""])}${c.r.pick(B.WORDS)}.${c.r.pick(["example", "test", "invalid"])}`;
const url = (c: Ctx) => `https://${domain(c)}/${slugOf(c)}`;
const fileName = (c: Ctx) => `${c.r.pick(B.WORDS)}_${c.r.int(1, 999)}.${c.r.pick(B.FILE_EXT)}`;
const filePath = (c: Ctx) => `/${c.r.shuffle(B.FILE_DIRS).slice(0, c.r.int(1, 3)).join("/")}/${fileName(c)}`;

// ---- business and commerce
const company = (c: Ctx) =>
  (c.memo.company ??= `${c.r.pick(B.COMPANY_A)} ${c.r.pick(B.COMPANY_B)} ${c.r.pick(B.COMPANY_SUFFIX)}`) as string;
const money = (c: Ctx, lo: number, hi: number) => +c.r.float(lo, hi).toFixed(2);
const sku = (c: Ctx) => `${c.r.chars(3, "ABCDEFGHJKLMNPQRSTUVWXYZ")}-${digits(c, 5)}`;
function inventoryProduct(c: Ctx): (typeof B.INVENTORY_PRODUCTS)[number] {
  return (c.memo.inventoryProduct ??= c.r.pick(B.INVENTORY_PRODUCTS)) as (typeof B.INVENTORY_PRODUCTS)[number];
}

const productName = (c: Ctx) => {
  if (c.memo.pairInventoryFields) return B.form(inventoryProduct(c).name, kh(c));
  return kh(c) && c.r.bool(0.5) ? c.r.pick(B.PRODUCTS_KH) : c.r.pick(B.PRODUCTS);
};
const coupon = (c: Ctx) =>
  `${c.r.pick(["SAVE", "PROMO", "DEAL", "TEST"])}${c.r.pick([5, 10, 15, 20, 25])}-${c.r.chars(4, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789")}`;

// ---- finance (synthetic)
/** IBAN-shaped value with the user-assigned country code ZZ and valid mod-97 check digits; it can never match a real bank. */
function syntheticIban(c: Ctx): string {
  const bban = digits(c, 16);
  const rearranged = bban + "3535" + "00"; // Z=35
  let rem = 0;
  for (const ch of rearranged) rem = (rem * 10 + +ch) % 97;
  return `ZZ${pad(98 - rem)}${bban}`;
}
const swift = (c: Ctx) =>
  `TEST${c.r.pick(["KH", "TH", "VN", "SG"])}${c.r.chars(2, "ABCDEFGHJKLMNPQRSTUVWXYZ")}${c.r.bool() ? "XXX" : c.r.chars(3, "ABCDEFGHJKLMNPQRSTUVWXYZ")}`;
const accountNo = (c: Ctx) => `000${digits(c, 9)}`;
const card = (c: Ctx) => c.r.pick(B.TEST_CARDS)[1];
const cardBrand = (c: Ctx) => c.r.pick(B.TEST_CARDS)[0];
const cardExp = (c: Ctx) => `${pad(c.r.int(1, 12))}/${pad((new Date(c.anchor).getUTCFullYear() + c.r.int(1, 5)) % 100)}`;
const cif = (c: Ctx) => `CIF${digits(c, 9)}`;
const txRef = (c: Ctx) => `TXN${c.r.chars(10, "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ")}`;

// ---- network
const ipv4 = (c: Ctx) => `${c.r.int(1, 223)}.${c.r.int(0, 255)}.${c.r.int(0, 255)}.${c.r.int(1, 254)}`;
const privateIp = (c: Ctx) =>
  c.r.pick([
    () => `10.${c.r.int(0, 255)}.${c.r.int(0, 255)}.${c.r.int(1, 254)}`,
    () => `172.${c.r.int(16, 31)}.${c.r.int(0, 255)}.${c.r.int(1, 254)}`,
    () => `192.168.${c.r.int(0, 255)}.${c.r.int(1, 254)}`,
  ])();
const docIp = (c: Ctx) => `${c.r.pick(["192.0.2", "198.51.100", "203.0.113"])}.${c.r.int(1, 254)}`;
const ipv6 = (c: Ctx) => Array.from({ length: 8 }, () => hex(c, 4).replace(/^0+(?=.)/, "")).join(":");
const docIpv6 = (c: Ctx) => `2001:db8:${Array.from({ length: 6 }, () => hex(c, 4).replace(/^0+(?=.)/, "")).join(":")}`;
const mac = (c: Ctx) =>
  Array.from({ length: 6 }, (_, i) => (i === 0 ? (c.r.int(0, 255) & 0xfc) | 0x02 : c.r.int(0, 255)).toString(16).padStart(2, "0")).join(
    ":",
  );
const hostname = (c: Ctx) =>
  `${c.r.pick(["web", "api", "db", "cache", "worker", "app", "edge"])}-${pad(c.r.int(1, 99))}.${c.r.pick(["example.com", "example.net", "internal.test"])}`;

const FIELDS: Record<string, FieldFn> = {
  // basic
  seq: (c) => arg(c, 0, 1) + c.i * arg(c, 1, 1),
  id: (c) => c.i + 1,
  uuid: (c) => {
    const h = hex(c, 32).split("");
    h[12] = "4";
    h[16] = "89ab"[c.r.int(0, 3)];
    const s = h.join("");
    return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
  },
  int: (c) => c.r.int(arg(c, 0, 0), arg(c, 1, 100)),
  decimal: (c) => +c.r.float(arg(c, 0, 0), arg(c, 1, 100)).toFixed(arg(c, 2, 2)),
  float: (c) => c.r.float(arg(c, 0, 0), arg(c, 1, 1)),
  percent: (c) => +c.r.float(0, 100).toFixed(arg(c, 0, 1)),
  boolean: (c) => c.r.bool(arg(c, 0, 0.5)),
  hex: (c) => hex(c, arg(c, 0, 8)),
  binary: (c) => c.r.chars(arg(c, 0, 8), "01"),
  byte: (c) => c.r.int(0, 255),
  string: (c) => c.r.chars(arg(c, 0, 12), "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"),
  alpha: (c) => c.r.chars(arg(c, 0, 12), "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"),
  alnum: (c) => c.r.chars(arg(c, 0, 12), "abcdefghijklmnopqrstuvwxyz0123456789"),
  char: (c) => c.r.chars(1, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%&*"),
  pick: (c) => (c.args.length ? c.r.pick(c.args) : ""),
  constant: (c) => argS(c, 0, ""),
  null: () => null,
  // person
  firstName: first,
  lastName: last,
  middleName: middle,
  fullName,
  fullNameLatin: fullLatin,
  otherName: (c) => {
    const g = c.r.bool() ? "male" : "female";
    return join(c, B.form(c.r.pick(nameBank(c)[g]), native(c)), B.form(c.r.pick(nameBank(c).last), native(c)), true);
  },
  firstNameLatin: (c) => B.form(firstRaw(c), false),
  lastNameLatin: (c) => B.form(lastRaw(c), false),
  gender: (c) => gender(c),
  age,
  dob: (c) => isoDate(dobMs(c)),
  /** University-age student (18-30). */
  studentDob: (c) => isoDate(c.anchor - c.r.int(18 * 365, 30 * 365) * DAY),
  /** School-age student (12-19). */
  schoolDob: (c) => isoDate(c.anchor - c.r.int(12 * 365, 19 * 365) * DAY),
  nationality: (c) => pickForm(c, B.NATIONALITIES),
  occupation: (c) => B.form(occupationOf(c), kh(c)),
  jobTitle: (c) => B.form(jobOf(c), kh(c)),
  username,
  nickname,
  email,
  avatarUrl: (c) => `https://avatars.example.test/${hex(c, 12)}.png`,
  bio: (c) =>
    kh(c)
      ? `${fullName(c)} ជា${B.form(occupationOf(c), true)} នៅ${province(c)}។ ${sentence(c, 5)}`
      : `${fullName(c)} is a ${B.form(occupationOf(c), false).toLowerCase()} based in ${cityRegion(c).city}. ${sentence(c, 6)}`,
  relation: (c) => pickForm(c, B.RELATIONS),
  maritalStatus: (c) => c.r.pick(["single", "married", "divorced", "widowed"]),
  bloodType: (c) => c.r.pick(B.BLOOD),
  // contact
  phone,
  mobile: (c) => (kh(c) ? khMobile(c, false) : `+1 ${digits(c, 3)} ${digits(c, 3)} ${digits(c, 4)}`),
  landline: (c) => (kh(c) ? khLand(c, false) : `(${digits(c, 3)}) ${digits(c, 3)}-${digits(c, 4)}`),
  fax: (c) => (kh(c) ? khLand(c, true) : `+1 ${digits(c, 3)} ${digits(c, 3)} ${digits(c, 4)}`),
  intlPhone: intlPhone,
  intlPhoneOf: intlPhone,
  khPhone: (c) => khMobile(c, true),
  khMobile: (c) => khMobile(c, false),
  countryCode: (c) => `+${COUNTRY_MEMO(c).call}`,
  // address
  address: (c) => (khHome(c), kh(c) ? cambodiaAddress(c) : intlAddress(c)),
  cambodiaAddress,
  intlAddress,
  street,
  streetName: (c) => (kh(c) ? B.form(c.r.pick(B.KH_STREETS), true) : c.r.pick(B.INTL_STREETS)),
  streetAddress: (c) => (kh(c) ? `ផ្ទះលេខ ${khDigits(c.r.int(1, 300))}, ${street(c)}` : intlStreet(c)),
  houseNumber: (c) => num(c, c.r.int(1, 999)),
  apartment: (c) => (kh(c) ? `បន្ទប់ ${khDigits(c.r.int(1, 30) * 100 + c.r.int(1, 20))}` : `Apt ${c.r.int(1, 30)}${c.r.chars(1, "ABCD")}`),
  city: (c) => (khHome(c), cityRegion(c).city),
  province,
  /** Provincial capital city of the row's Cambodian province (same name as the province). */
  provinceCity: province,
  state: (c) => (kh(c) ? province(c) : cityRegion(c).region),
  district: (c) => pickForm(c, B.DISTRICTS),
  commune: (c) => pickForm(c, B.COMMUNES),
  village: (c) => pickForm(c, B.VILLAGES),
  postalCode: (c) => (kh(c) ? khDigits(postalKh(c)) : postalIntl(c)),
  zip: (c) => `${digits(c, 5)}${c.r.bool(0.3) ? "-" + digits(c, 4) : ""}`,
  country: (c) => (kh(c) ? COUNTRY_MEMO(c).kh : COUNTRY_MEMO(c).name),
  countryIso2: (c) => COUNTRY_MEMO(c).iso2,
  countryIso3: (c) => COUNTRY_MEMO(c).iso3,
  continent: (c) => (kh(c) ? (B.CONTINENTS_KH[B.CONTINENTS.indexOf(COUNTRY_MEMO(c).continent)] ?? "") : COUNTRY_MEMO(c).continent),
  region: (c) => COUNTRY_MEMO(c).region,
  currency: (c) => c.r.pick(B.CURRENCIES).split("|")[0],
  /** ISO 4217 currency of the row's country. */
  countryCurrency: (c) => COUNTRY_MEMO(c).currency,
  timezone: (c) => c.r.pick(B.TIME_ZONES),
  latitude: lat,
  longitude: lng,
  // text
  word,
  sentence: (c) => sentence(c, arg(c, 0, 0) > 0 ? arg(c, 0, 8) : undefined),
  paragraph: (c) => paragraph(c, arg(c, 0, 0) > 0 ? arg(c, 0, 4) : undefined),
  words: (c) => Array.from({ length: arg(c, 0, 3) }, () => word(c)).join(kh(c) ? "" : " "),
  text: (c) => Array.from({ length: arg(c, 0, 2) }, () => paragraph(c)).join("\n\n"),
  title,
  description: (c) => `${sentence(c)} ${sentence(c)}`,
  comment: (c) => sentence(c, c.r.int(5, 14)),
  review: (c) => `${"★".repeat(c.r.int(1, 5))} ${sentence(c)}`,
  quote: (c) => (kh(c) ? c.r.pick(B.KH_QUOTES) : c.r.pick(B.QUOTES)),
  slogan: (c) => c.r.pick(B.SLOGANS),
  hashtag,
  keyword: (c) => c.r.pick(B.WORDS),
  slug: slugOf,
  url,
  domain,
  subdomain: (c) => `${c.r.pick(["www", "api", "app", "mail", "cdn", "blog", "docs"])}.${domain(c)}`,
  fileName,
  filePath,
  userAgent: (c) => c.r.pick(B.USER_AGENTS),
  // dates and times
  date: (c) => isoDate(c.anchor + c.r.int(arg(c, 0, -365), arg(c, 1, 365)) * DAY),
  pastDate: (c) => isoDate(c.anchor - c.r.int(1, arg(c, 0, 365)) * DAY),
  futureDate: (c) => isoDate(c.anchor + c.r.int(1, arg(c, 0, 365)) * DAY),
  time: (c) => `${pad(c.r.int(0, 23))}:${pad(c.r.int(0, 59))}:${pad(c.r.int(0, 59))}`,
  datetime: (c) => isoDateTime(c.anchor + c.r.int(-365 * 86400, 365 * 86400) * 1000),
  timestamp: (c) => Math.floor((c.anchor + c.r.int(-365 * 86400, 365 * 86400) * 1000) / 1000),
  month: (c) => (kh(c) ? c.r.pick(B.MONTHS_KH) : c.r.pick(B.MONTHS)),
  year: (c) => c.r.int(arg(c, 0, 1990), arg(c, 1, 2030)),
  day: (c) => c.r.int(1, 28),
  weekday: (c) => (kh(c) ? c.r.pick(B.DAYS_KH) : c.r.pick(B.DAYS)),
  duration: (c) => `PT${c.r.int(0, 23)}H${c.r.int(0, 59)}M${c.r.int(0, 59)}S`,
  // business and commerce
  company,
  companyName: company,
  otherCompany: (c) => `${c.r.pick(B.COMPANY_A)} ${c.r.pick(B.COMPANY_B)} ${c.r.pick(B.COMPANY_SUFFIX)}`,
  supportEmail: (c) => `support@${slug(company(c))}.example.com`,
  companyEmail: (c) => `info@${slug(company(c))}.example.com`,
  industry: (c) => pickForm(c, B.INDUSTRIES),
  department: (c) => B.form(deptOf(c), kh(c)),
  employeeId: (c) => `EMP${pad(c.i + 1, 5)}`,
  salary: (c) => c.r.int(25, 400) * 10,
  hireDate: (c) => isoDate(c.anchor - c.r.int(30, 3650) * DAY),
  product: productName,
  brand: (c) =>
    c.memo.pairInventoryFields ? c.r.pick(B.INVENTORY_CATEGORY_FACTS[inventoryProduct(c).category].brands) : c.r.pick(B.BRANDS),
  category: (c) => (c.memo.pairInventoryFields ? B.form(inventoryProduct(c).category, kh(c)) : pickForm(c, B.PRODUCT_CATS)),
  sku,
  price: (c) => {
    const [lo, hi] = c.memo.pairInventoryFields ? B.INVENTORY_CATEGORY_FACTS[inventoryProduct(c).category].price : [1, 500];
    return money(c, arg(c, 0, lo), arg(c, 1, hi));
  },
  discount: (c) => c.r.pick([0, 5, 10, 15, 20, 25, 30, 50]),
  rating: (c) => +c.r.float(1, 5).toFixed(1),
  stock: (c) => c.r.int(0, 500),
  color: (c) => c.r.pick(B.COLORS),
  size: (c) => c.r.pick(B.SIZES),
  imageUrl: (c) => `https://images.example.test/${slugOf(c)}.jpg`,
  orderStatus: (c) => c.r.pick(B.ORDER_STATUS),
  paymentStatus: (c) => c.r.pick(B.PAY_STATUS),
  coupon,
  trackingNo: (c) => `TRK${digits(c, 12)}`,
  carrier: (c) => c.r.pick(B.CARRIERS),
  quantity: (c) => c.r.int(1, 10),
  // finance
  accountNo,
  iban: syntheticIban,
  swift,
  cardNumber: card,
  cardBrand,
  cardExpiry: cardExp,
  cardCvv: (c) => digits(c, 3),
  cif,
  amount: (c) => money(c, arg(c, 0, 1), arg(c, 1, 5000)),
  balance: (c) => money(c, 0, 100000),
  txRef,
  txType: (c) => c.r.pick(B.TX_TYPES),
  bankProduct: (c) => c.r.pick(B.BANK_PRODUCTS),
  branch: (c) => c.r.pick(B.BANK_BRANCHES),
  interestRate: (c) => +c.r.float(0.5, 18).toFixed(2),
  /** Deposit-product rate in percent: realistic 0.25-6 %. */
  depositRate: (c) => +c.r.float(0.25, 6).toFixed(2),
  exchangeRate: (c) => +c.r.float(0.0001, 5000).toFixed(4),
  // healthcare (synthetic)
  patientId: (c) => `PAT-${digits(c, 7)}`,
  diagnosis: (c) => c.r.pick(B.DIAGNOSES),
  specialty: (c) => c.r.pick(B.SPECIALTIES),
  hospital: (c) => c.r.pick(B.HOSPITALS),
  height: (c) => c.r.int(140, 195),
  weight: (c) => c.r.int(40, 120),
  // education
  school: (c) => `${c.r.pick(B.COMPANY_A)} ${c.r.pick(B.SCHOOL_KINDS)}`,
  university: (c) => c.r.pick(B.UNIVERSITIES),
  faculty: (c) => pickForm(c, B.FACULTIES),
  subject: (c) => pickForm(c, B.SUBJECTS),
  grade: (c) => c.r.pick(B.GRADES),
  gpa: (c) => +c.r.float(1.5, 4).toFixed(2),
  score: (c) => c.r.int(arg(c, 0, 0), arg(c, 1, 100)),
  studentId: (c) => `STU${pad(c.i + 1, 6)}`,
  classroom: (c) => `${c.r.chars(1, "ABC")}-${c.r.int(101, 420)}`,
  // entertainment
  movieTitle: (c) => `The ${c.r.pick(B.MOVIE_A)} ${c.r.pick(B.MOVIE_B)}`,
  genre: (c) => pickForm(c, B.GENRES),
  mpaa: (c) => c.r.pick(B.MPAA),
  runtime: (c) => c.r.int(75, 190),
  studio: (c) => c.r.pick(B.STUDIOS),
  // network
  ipv4,
  ipv6,
  privateIp,
  docIp,
  docIpv6,
  mac,
  port: (c) => c.r.int(1024, 65535),
  hostname,
  httpMethod: (c) => c.r.pick(B.HTTP_METHODS),
  httpStatus: (c) => c.r.pick(B.HTTP_STATUS)[0],
  httpPath: (c) => c.r.pick(B.API_PATHS),
};

export const FIELD_TYPES: readonly string[] = Object.keys(FIELDS);
export const hasField = (t: string): boolean => Object.hasOwn(FIELDS, t);
export const fieldFn = (t: string): FieldFn => FIELDS[t];

export interface FieldSpec {
  name: string;
  type: string;
  args: string[];
}

/** Parses "name:type(arg;arg)" tokens separated by commas (commas inside parentheses are kept). */
export function parseFieldSpec(raw: string): FieldSpec[] {
  const out: FieldSpec[] = [];
  let depth = 0;
  let cur = "";
  const flush = () => {
    const t = cur.trim();
    cur = "";
    if (!t) return;
    const colon = t.indexOf(":");
    const name = colon < 0 ? t.replace(/\(.*$/, "") : t.slice(0, colon).trim();
    const rest = colon < 0 ? t : t.slice(colon + 1).trim();
    const m = /^([A-Za-z0-9_]+)(?:\((.*)\))?$/.exec(rest);
    if (!m) throw new SpecError(t);
    out.push({ name, type: m[1], args: m[2] === undefined ? [] : m[2].split(";").map((x) => x.trim()) });
  };
  for (const ch of raw) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) flush();
    else cur += ch;
  }
  flush();
  return out;
}

export class SpecError extends Error {
  constructor(readonly token: string) {
    super(`Bad field: ${token}`);
  }
}
