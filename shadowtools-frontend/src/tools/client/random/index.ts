/* Random & Generator Tools (26), ported from random_tokens / random_identities / random_games / random_qa (+ random_common).
 * Unseeded randomness uses the browser CSPRNG; a seed reproduces CPython's random.Random(seed) exactly (shared/py-random.ts). */
import { ClientToolError, noFiles, optBool, type Options, type ReportData, type ReportEngine } from "../shared/report";
import { addDays, diffDays, isValidYmd, toOrdinal, weekday, type Ymd } from "../shared/dates";
import { Rng, makeRng } from "../shared/py-random";
import { commaNum, formatG, pyFixed, pyRound, splitLines } from "../shared/py";
import { compressedV6, explodedV6, formatV4, isGlobal, isMulticast } from "../shared/ip";
import RAW from "./random-data.json";

const DATA = RAW as unknown as Record<string, string[]> & { CO_SUFFIX: Record<string, string[]>; NAMED_COLORS: Record<string, [number, number, number]> };
const SYSTEM = "Cryptographically secure (secrets.SystemRandom)";
const SEEDED = "Seeded - repeatable (for testing only)";
const SEED_NOTE = "Seeded mode gives the same result every time. Use it only for reproducible tests, games and demos, never for passwords, keys or anything that must be unpredictable.";
const SYNTHETIC = "Synthetic test data: invented, not a real person, business or address. Safe for demos and testing.";
const MAX_ITEMS = 1000;
const MAX_LINES = 500;
const MAX_LINE = 200;
const MAX_OUT_CHARS = 200_000;
const SYS = () => makeRng(null);

const err = (code: string, msg: string) => new ClientToolError(code, msg);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pad2 = (n: number) => String(n).padStart(2, "0");
const empty = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

// ------------------------------------------------------------------------------------------------- option helpers (random_common)
const DEC_RE = /^[+-]?(?:(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|inf(?:inity)?|s?nan\d*)$/i;

function ival(o: Options, name: string, label: string, def: number, lo: number, hi: number): number {
  const raw = o[name];
  if (empty(raw)) return def;
  if (typeof raw === "boolean") throw err("INVALID_NUMBER", `${cap(label)} must be a whole number.`);
  const s = String(raw).trim().replace(/[,_]/g, "");
  if (!DEC_RE.test(s)) throw err("INVALID_NUMBER", `${cap(label)} must be a whole number, not '${String(raw).slice(0, 20)}'.`);
  const n = Number(s);
  if (!Number.isFinite(n) || !Number.isInteger(n)) throw err("INVALID_NUMBER", `${cap(label)} must be a whole number.`);
  if (n < lo || n > hi) throw err("INVALID_RANGE", `${cap(label)} must be between ${commaNum(lo)} and ${commaNum(hi)}.`);
  return n;
}

function fval(o: Options, name: string, label: string, def: number, lo: number, hi: number, code = "INVALID_RANGE"): number {
  const raw = o[name];
  if (empty(raw)) return def;
  if (typeof raw === "boolean") throw err("INVALID_NUMBER", `${cap(label)} must be a number.`);
  const s = String(raw).trim().replace(/_/g, "");
  const v = /^[+-]?(?:(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|inf(?:inity)?|nan)$/i.test(s) ? Number(s.replace(/^([+-]?)inf(inity)?$/i, "$1Infinity")) : NaN;
  if (Number.isNaN(v) && !/nan/i.test(s)) throw err("INVALID_NUMBER", `${cap(label)} must be a number, not '${String(raw).slice(0, 20)}'.`);
  if (!Number.isFinite(v)) throw err("INVALID_NUMBER", `${cap(label)} must be a finite number.`);
  if (v < lo || v > hi) throw err(code, `${cap(label)} must be between ${formatG(lo)} and ${formatG(hi)}.`);
  return v;
}

function choice<T extends string>(o: Options, name: string, choices: readonly T[], def: T): T {
  const v = o[name];
  if (empty(v)) return def;
  const s = String(v).trim();
  if (!(choices as readonly string[]).includes(s)) throw err("INVALID_OPTION", `Unknown ${name.replace(/_/g, " ")} '${s.slice(0, 30)}'. Choose one of: ${choices.join(", ")}.`);
  return s as T;
}

const flag = (o: Options, name: string, def: boolean) => optBool(o, name, def);

function text(o: Options, name: string, def = "", maxLen = 200): string {
  const v = o[name];
  if (v === undefined || v === null) return def;
  const s = String(v);
  if (s.length > maxLen) throw err("INVALID_RANGE", `${cap(name.replace(/_/g, " "))} is too long (at most ${commaNum(maxLen)} characters).`);
  return maxLen <= 200 ? s.trim() : s;
}

function linesIn(o: Options, name: string, label: string, minN = 1, maxN = MAX_LINES, dedupe = false): string[] {
  const raw = String(o[name] || "");
  if (raw.length > 100_000) throw err("INVALID_RANGE", `The ${label} list is too long.`);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const ln of splitLines(raw)) {
    const s = ln.trim();
    if (!s) continue;
    if (s.length > MAX_LINE) throw err("INVALID_RANGE", `Each line can have at most ${MAX_LINE} characters.`);
    if (dedupe) {
      const k = s.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
    }
    out.push(s);
  }
  if (out.length < minN) throw err("EMPTY_LIST", minN > 1 ? `Please enter at least ${minN} ${label}, one per line.` : `Please enter at least one ${label}, one per line.`);
  if (out.length > maxN) throw err("INVALID_RANGE", `Please enter at most ${commaNum(maxN)} ${label}s.`);
  return out;
}

function rngOf(o: Options, allowSeed = true): [Rng, ReportData] {
  const seed = allowSeed ? o.seed : null;
  if (!empty(seed)) {
    const s = String(seed).trim();
    if (s.length > 100) throw err("INVALID_RANGE", "The seed can have at most 100 characters.");
    return [makeRng(s), { randomness: SEEDED, seedNote: SEED_NOTE }];
  }
  return [SYS(), { randomness: SYSTEM }];
}

const secureInfo = () => ({ randomness: SYSTEM });
const checkOutput = (n: number) => {
  if (n > MAX_OUT_CHARS) throw err("INVALID_RANGE", "That would make too much output. Lower the count or the length.");
};
const pct = (n: number, d: number) => (d ? pyFixed((n / d) * 100, 2) : "0.00");
const entropyBits = (n: number, length: number) => (n > 1 ? pyRound(length * Math.log2(n), 1) : 0.0);

function uniqueFill<T>(make: () => T, count: number, unique: boolean, label = "values"): T[] {
  const out: T[] = [];
  const seen = new Set<T>();
  let tries = 0;
  while (out.length < count) {
    tries += 1;
    if (tries > count * 60 + 200) throw err("INVALID_RANGE", `Cannot make ${commaNum(count)} different ${label} with these settings. Lower the count or widen the options.`);
    const v = make();
    if (unique) {
      if (seen.has(v)) continue;
      seen.add(v);
    }
    out.push(v);
  }
  return out;
}

const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);
const toBytes = (n: bigint, len: number) => Uint8Array.from({ length: len }, (_, i) => Number((n >> BigInt(8 * (len - 1 - i))) & 0xffn));
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
function b64(b: Uint8Array, url = false): string {
  let s = btoa(String.fromCharCode(...b));
  if (url) s = s.replace(/\+/g, "-").replace(/\//g, "_");
  return s;
}

// ------------------------------------------------------------------------------------------------- tokens (always secure)
const ALPHABETS: Record<string, string> = {
  url: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-",
  alphanumeric: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
  lowercase: "abcdefghijklmnopqrstuvwxyz",
  uppercase: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  numbers: "0123456789",
  hex: "0123456789abcdef",
  nolookalike: "23456789ABCDEFGHJKLMNPQRSTUVWXYZ",
};
const WORDS = [...new Set([...DATA.ADJ, ...DATA.NOUN, ...DATA.VERB, ...DATA.PASS_EXTRA].filter((w) => w.length >= 4 && w.length <= 9).map((w) => w.toLowerCase()))].sort();

function uuidText(n: bigint): string {
  const h = n.toString(16).padStart(32, "0");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function guidGenerator(o: Options): ReportData {
  const n = ival(o, "count", "count", 5, 1, MAX_ITEMS);
  const ver = choice(o, "version", ["v4", "v7", "nil"] as const, "v4");
  const fmt = choice(o, "format", ["standard", "uppercase", "no-hyphens", "braces", "urn"] as const, "standard");
  const r = SYS();
  const out = Array.from({ length: n }, () => {
    let v: bigint;
    if (ver === "nil") v = 0n;
    else if (ver === "v7") {
      const ms = BigInt(Date.now()) & ((1n << 48n) - 1n);
      v = (ms << 80n) | (0x7n << 76n) | (r.getrandbits(12) << 64n) | (0b10n << 62n) | r.getrandbits(62);
    } else {
      v = r.getrandbits(128);
      v &= ~(0xc000n << 48n);
      v |= 0x8000n << 48n;
      v &= ~(0xf000n << 64n);
      v |= 4n << 76n;
    }
    const s = uuidText(v);
    return { standard: s, uppercase: s.toUpperCase(), "no-hyphens": s.replace(/-/g, ""), braces: `{${s}}`, urn: `urn:uuid:${s}` }[fmt];
  });
  return {
    answer: out[0], count: n, version: ver, format: fmt, ...secureInfo(), bits: ver === "nil" ? 0 : ver === "v4" ? 122 : 74, allValues: out.join("\n"),
    guids: out.map((g, i) => ({ no: i + 1, guid: g })),
  };
}

function nanoidGenerator(o: Options): ReportData {
  const size = ival(o, "size", "size", 21, 2, 256);
  const n = ival(o, "count", "count", 5, 1, MAX_ITEMS);
  const kind = choice(o, "alphabet", [...Object.keys(ALPHABETS), "custom"], "url");
  let alpha: string;
  if (kind === "custom") {
    alpha = [...new Set([...text(o, "custom_alphabet", "", 300)])].join("");
    if ([...alpha].length < 2 || [...alpha].length > 256 || [...alpha].some((c) => c.codePointAt(0)! < 33)) {
      throw err("INVALID_OPTION", "A custom alphabet needs 2 to 256 different visible characters (no spaces).");
    }
  } else alpha = ALPHABETS[kind];
  checkOutput(size * n);
  const chars = [...alpha];
  const r = SYS();
  const ids = uniqueFill(() => Array.from({ length: size }, () => r.choice(chars)).join(""), n, true, "IDs");
  return {
    answer: ids[0], count: n, size, alphabetSize: chars.length, bits: entropyBits(chars.length, size), ...secureInfo(), allValues: ids.join("\n"),
    ids: ids.map((g, i) => ({ no: i + 1, id: g })),
  };
}

function apiKeySecretGenerator(o: Options): ReportData {
  const nbytes = ival(o, "bytes", "key size in bytes", 32, 8, 128);
  const n = ival(o, "count", "count", 3, 1, 50);
  const fmt = choice(o, "format", ["hex", "base64url", "base62"] as const, "hex");
  const prefix = text(o, "prefix", "", 40);
  if (prefix && !/^[A-Za-z0-9_.-]{1,40}$/.test(prefix)) throw err("INVALID_OPTION", "The prefix can only use letters, numbers, underscore, dash and dot.");
  const r = SYS();
  const one = () => {
    let body: string;
    if (fmt === "hex") body = hex(toBytes(r.getrandbits(nbytes * 8), nbytes));
    else if (fmt === "base64url") body = b64(toBytes(r.getrandbits(nbytes * 8), nbytes), true).replace(/=+$/, "");
    else {
      const a = [...ALPHABETS.alphanumeric];
      body = Array.from({ length: Math.ceil((nbytes * 8) / Math.log2(62)) }, () => r.choice(a)).join("");
    }
    return prefix + body;
  };
  const keys = Array.from({ length: n }, one);
  return {
    answer: keys[0], count: n, format: fmt, bits: nbytes * 8, length: keys[0].length, ...secureInfo(),
    advice: "Store keys in a secret manager. Show a key only once and keep only a hash on the server.", allValues: keys.join("\n"),
    keys: keys.map((k, i) => ({ no: i + 1, key: k })),
  };
}

const pyCapitalize = (w: string) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w);

function passphraseGenerator(o: Options): ReportData {
  const words = ival(o, "words", "number of words", 7, 3, 12);
  const n = ival(o, "count", "count", 5, 1, 50);
  const sep = { dash: "-", space: " ", dot: ".", underscore: "_", none: "" }[choice(o, "separator", ["dash", "space", "dot", "underscore", "none"] as const, "dash")];
  const capz = flag(o, "capitalize", false);
  const num = flag(o, "add_number", false);
  const r = SYS();
  const out = Array.from({ length: n }, () => {
    let ws = Array.from({ length: words }, () => r.choice(WORDS));
    if (capz) ws = ws.map(pyCapitalize);
    let p = ws.join(sep);
    if (num) p += sep + String(r.randrange(10, 100));
    return p;
  });
  const bits = words * Math.log2(WORDS.length) + (num ? Math.log2(90) : 0);
  return {
    answer: out[0], count: n, words, wordListSize: WORDS.length, bits: pyRound(bits, 1), strength: bits >= 80 ? "Very strong" : bits >= 60 ? "Strong" : bits >= 40 ? "Fair" : "Weak",
    ...secureInfo(), allValues: out.join("\n"), passphrases: out.map((p, i) => ({ no: i + 1, passphrase: p })),
  };
}

function weakPin(p: string): boolean {
  const d = [...p].map(Number);
  return d.slice(0, -2).some((_, i) => d[i + 1] - d[i] === d[i + 2] - d[i + 1] && [-1, 0, 1].includes(d[i + 1] - d[i]));
}

function pinCodeGenerator(o: Options): ReportData {
  const length = ival(o, "length", "PIN length", 6, 3, 12);
  const n = ival(o, "count", "count", 5, 1, 100);
  const avoid = flag(o, "avoid_patterns", true);
  const r = SYS();
  const digits = [..."0123456789"];
  const one = () => {
    for (let i = 0; i < 1000; i++) {
      const p = Array.from({ length }, () => r.choice(digits)).join("");
      if (!(avoid && weakPin(p))) return p;
    }
    throw err("INVALID_RANGE", "Could not make a PIN with these settings.");
  };
  const pins = uniqueFill(one, n, true, "PINs");
  return {
    answer: pins[0], count: n, length, avoidPatterns: avoid, bits: entropyBits(10, length), ...secureInfo(),
    advice: "A PIN is weak by nature. Always combine it with an attempt limit.", allValues: pins.join("\n"), pins: pins.map((p, i) => ({ no: i + 1, pin: p })),
  };
}

function macAddressGenerator(o: Options): ReportData {
  const n = ival(o, "count", "count", 5, 1, MAX_ITEMS);
  const fmt = choice(o, "format", ["colon", "hyphen", "cisco", "plain"] as const, "colon");
  const upper = flag(o, "uppercase", true);
  const admin = choice(o, "administration", ["local", "universal"] as const, "local");
  const cast = choice(o, "cast", ["unicast", "multicast"] as const, "unicast");
  const r = SYS();
  const one = () => {
    const b = toBytes(r.getrandbits(48), 6);
    b[0] = admin === "local" ? b[0] | 0x02 : b[0] & ~0x02;
    b[0] = cast === "multicast" ? b[0] | 0x01 : b[0] & ~0x01;
    const h = hex(b);
    const pairs = (w: number, s: string) => Array.from({ length: 12 / w }, (_, i) => h.slice(i * w, i * w + w)).join(s);
    const s = { colon: pairs(2, ":"), hyphen: pairs(2, "-"), cisco: pairs(4, "."), plain: h }[fmt];
    return upper ? s.toUpperCase() : s;
  };
  const macs = uniqueFill(one, n, true, "MAC addresses");
  return {
    answer: macs[0], count: n, administration: admin, cast, format: fmt, ...secureInfo(),
    note: admin === "universal"
      ? "Locally administered unicast addresses never clash with real manufacturer addresses. Universal ones may clash with real devices."
      : "Locally administered unicast addresses are safe for labs and virtual machines.",
    allValues: macs.join("\n"), addresses: macs.map((m, i) => ({ no: i + 1, mac: m })),
  };
}

// ------------------------------------------------------------------------------------------------- identities (seedable)
const DOMAINS = ["example.com", "example.org", "example.net", "mail.example.com", "test.invalid"] as const;
const GENDERS = ["any", "male", "female", "neutral"] as const;
const ORIGINS = ["international", "khmer"] as const;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const meta = (info: ReportData, extra: ReportData = {}) => ({ ...info, dataType: SYNTHETIC, ...extra });

function person(r: Rng, gender: string, origin: string) {
  const g = gender !== "any" ? gender : r.choice(["male", "female", "neutral"]);
  if (origin === "khmer") {
    const first = r.choice(DATA.KH_FIRST);
    const last = r.choice(DATA.KH_LAST);
    return { first, last, middle: r.choice(DATA.KH_MIDDLE), gender: g };
  }
  const pool = g === "male" ? DATA.FIRST_M : g === "female" ? DATA.FIRST_F : DATA.FIRST_N;
  const first = r.choice(pool);
  const last = r.choice(DATA.LAST);
  return { first, last, middle: r.choice(DATA.FIRST_N), gender: g };
}

/** Python `str.title()` for ASCII word text. */
const title = (s: string) => s.toLowerCase().replace(/(^|[^a-z])([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());

function usernameGenerator(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const n = ival(o, "count", "count", 10, 1, MAX_ITEMS);
  const style = choice(o, "style", ["adjective_noun", "noun_verb", "adjective_noun_number", "single_word"] as const, "adjective_noun");
  const sep = { none: "", dot: ".", dash: "-", underscore: "_" }[choice(o, "separator", ["none", "dot", "dash", "underscore"] as const, "underscore")];
  const maxlen = ival(o, "max_length", "max length", 20, 6, 32);
  const lower = flag(o, "lowercase", true);
  const one = () => {
    for (let i = 0; i < 100; i++) {
      const a = r.choice(DATA.ADJ);
      const b = r.choice(DATA.NOUN);
      let u: string;
      if (style === "noun_verb") u = b + sep + r.choice(DATA.VERB);
      else if (style === "single_word") u = b + String(r.randrange(10, 1000));
      else if (style === "adjective_noun_number") u = a + sep + b + sep + String(r.randrange(10, 1000));
      else u = a + sep + b;
      u = lower ? u.toLowerCase() : title(u).replace(/ /g, "");
      if (u.length <= maxlen) return u;
    }
    throw err("INVALID_RANGE", "Could not make a username that short. Raise the max length.");
  };
  const names = uniqueFill(one, n, true, "usernames");
  return { answer: names[0], count: n, style, ...meta(info), allValues: names.join("\n"), usernames: names.map((u, i) => ({ no: i + 1, username: u, length: u.length })) };
}

function randomNameGenerator(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const n = ival(o, "count", "count", 10, 1, MAX_ITEMS);
  const gender = choice(o, "gender", GENDERS, "any");
  const origin = choice(o, "origin", ORIGINS, "international");
  const fmt = choice(o, "format", ["full", "first", "last", "first_middle_last", "last_first"] as const, "full");
  const names: string[] = [];
  const rows: ReportData[] = [];
  for (let i = 0; i < n; i++) {
    const p = person(r, gender, origin);
    const s = { full: `${p.first} ${p.last}`, first: p.first, last: p.last, first_middle_last: `${p.first} ${p.middle} ${p.last}`, last_first: `${p.last} ${p.first}` }[fmt];
    names.push(s);
    rows.push({ no: i + 1, name: s, first: p.first, last: p.last, gender: p.gender });
  }
  return { answer: names[0], count: n, gender, origin, ...meta(info), allValues: names.join("\n"), names: rows };
}

const iso = (d: Ymd) => `${String(d.y).padStart(4, "0")}-${pad2(d.m)}-${pad2(d.d)}`;

function profile(r: Rng, gender: string, origin: string, domain: string, today: Ymd) {
  const p = person(r, gender, origin);
  const handle = `${slug(p.first)}.${slug(p.last)}${r.randrange(10, 100)}`;
  const age = r.randrange(18, 80);
  const born = addDays(today, -(age * 365 + r.randrange(0, 365)));
  const phone = `+1 555-01${pad2(r.randrange(0, 100))}`;
  const job = r.choice(DATA.JOBS);
  const house = r.randrange(1, 9999);
  const street = r.choice(DATA.STREET);
  const type = r.choice(DATA.STREET_TYPE);
  const city = r.choice(DATA.CITY);
  const cid = String(r.randrange(0, 10 ** 8)).padStart(8, "0");
  return {
    name: `${p.first} ${p.last}`, gender: p.gender, username: handle, email: `${handle}@${domain}`, phone, birthDate: iso(born), age: Math.floor(diffDays(today, born) / 365),
    job, address: `${house} ${street} ${type}, ${city}`, customerId: `TEST-${cid}`,
  };
}

/** Python `json.dumps(obj, indent=2, ensure_ascii=False)`. */
const pyJson = (v: unknown) => JSON.stringify(v, null, 2);

function fakeProfileGenerator(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const n = ival(o, "count", "count", 5, 1, 100);
  const gender = choice(o, "gender", GENDERS, "any");
  const origin = choice(o, "origin", ORIGINS, "international");
  const domain = choice(o, "domain", DOMAINS, "example.com");
  const now = new Date();
  const today: Ymd = info.seedNote ? { y: 2026, m: 1, d: 1 } : { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
  const profs = Array.from({ length: n }, () => profile(r, gender, origin, domain, today));
  const js = pyJson(profs);
  checkOutput(js.length);
  return {
    answer: `${profs[0].name} <${profs[0].email}>`, count: n, ...meta(info), phoneNote: "Phone numbers use the reserved 555-01xx fictional range.",
    profilesJson: js, profiles: profs.map((p, i) => ({ no: i + 1, ...p })),
  };
}

function randomEmailAddressGenerator(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const n = ival(o, "count", "count", 10, 1, MAX_ITEMS);
  const domain = choice(o, "domain", DOMAINS, "example.com");
  const style = choice(o, "style", ["name", "username", "random_id", "plus_tag"] as const, "name");
  const idChars = [..."abcdefghjkmnpqrstuvwxyz23456789"];
  const one = () => {
    const p = person(r, "any", "international");
    let local: string;
    if (style === "username") {
      const a = r.choice(DATA.ADJ);
      const b = r.choice(DATA.NOUN);
      local = `${a}${b}${r.randrange(10, 100)}`;
    } else if (style === "random_id") local = "user" + Array.from({ length: 8 }, () => r.choice(idChars)).join("");
    else if (style === "plus_tag") local = `${slug(p.first)}.${slug(p.last)}+${r.choice(DATA.NOUN)}`;
    else local = `${slug(p.first)}.${slug(p.last)}${r.randrange(1, 100)}`;
    return `${local}@${domain}`;
  };
  const mails = uniqueFill(one, n, true, "e-mail addresses");
  return {
    answer: mails[0], count: n, domain, ...meta(info), domainNote: "These domains are reserved for documentation and tests, so no mail can reach a real person.",
    allValues: mails.join("\n"), emails: mails.map((m, i) => ({ no: i + 1, email: m })),
  };
}

function randomCompanyBrandNameGenerator(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const n = ival(o, "count", "count", 10, 1, MAX_ITEMS);
  const industry = choice(o, "industry", Object.keys(DATA.CO_SUFFIX), "any");
  const style = choice(o, "style", ["compound", "word_suffix", "invented", "mixed"] as const, "mixed");
  const sfx = DATA.CO_SUFFIX[industry];
  const one = () => {
    const s = style !== "mixed" ? style : r.choice(["compound", "word_suffix", "invented"]);
    if (s === "compound") {
      const a = r.choice(DATA.CO_WORD);
      return a + r.choice(DATA.CO_WORD).toLowerCase();
    }
    if (s === "invented") {
      const a = r.choice(DATA.CO_PRE);
      return a + r.choice(DATA.CO_PRE).toLowerCase();
    }
    const w = r.choice(DATA.CO_WORD);
    return `${w} ${r.choice(sfx)}`;
  };
  const names = uniqueFill(one, n, true, "names");
  return {
    answer: names[0], count: n, industry, ...meta(info), trademarkNote: "Names are random ideas. Check trademarks and domain names before you use one.",
    allValues: names.join("\n"), names: names.map((s, i) => ({ no: i + 1, name: s })),
  };
}

function randomAddressGenerator(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const n = ival(o, "count", "count", 10, 1, MAX_ITEMS);
  const country = choice(o, "country", ["generic", "cambodia"] as const, "generic");
  const rows: ReportData[] = [];
  const lines: string[] = [];
  for (let i = 0; i < n; i++) {
    let a: Record<string, string>;
    if (country === "cambodia") {
      const street = `St. ${r.randrange(1, 600)}`;
      const no = r.randrange(1, 300);
      const khan = r.randrange(1, 9);
      const pc = String(r.randrange(0, 1000)).padStart(3, "0");
      a = { street: `No. ${no}, ${street}`, district: `Example Khan ${khan}`, city: "Sample City", postalCode: `12${pc}`, country: "Cambodia (fictional)" };
    } else {
      const house = r.randrange(1, 9999);
      const st = r.choice(DATA.STREET);
      const ty = r.choice(DATA.STREET_TYPE);
      const unit = r.randrange(1, 60);
      const city = r.choice(DATA.CITY);
      const pc = r.randrange(10000, 99999);
      a = { street: `${house} ${st} ${ty}`, district: `Unit ${unit}`, city, postalCode: String(pc), country: "Exampleland (fictional)" };
    }
    const full = `${a.street}, ${a.district}, ${a.city} ${a.postalCode}, ${a.country}`;
    rows.push({ no: i + 1, ...a, fullAddress: full });
    lines.push(full);
  }
  return {
    answer: lines[0], count: n, country, ...meta(info),
    addressNote: "Streets, cities and postal codes are invented and may not exist. Do not use them to ship or register anything.", allValues: lines.join("\n"), addresses: rows,
  };
}

// ------------------------------------------------------------------------------------------------- games
const MAX_DICE = 100;
const MAX_SIDES = 1000;
const TERM = String.raw`(?:\d*d\d+(?:k[hl]\d+)?|\d+)`;
const FULL = new RegExp(`^[+-]?${TERM}(?:[+-]${TERM})*$`);
const TOK = new RegExp(`([+-]?)(${TERM})`, "g");
const DIE = /^(\d*)d(\d+)(?:k([hl])(\d+))?$/;
type Term = ["const", number, number] | ["dice", number, number, number, string | undefined, number];

export function parseDice(notation: string): Term[] {
  const s = (notation ?? "").toLowerCase().replace(/ /g, "");
  if (!s) throw err("INVALID_DICE", "Please enter dice notation, for example 2d6 or 2d20kh1+5.");
  if (s.length > 120 || !FULL.test(s)) throw err("INVALID_DICE", `'${notation.slice(0, 40)}' is not valid dice notation. Use forms like d20, 3d6+2, 4d6kl1 or 2d20kh1+5.`);
  const terms: Term[] = [];
  let totalDice = 0;
  for (const [, signS, body] of s.matchAll(TOK)) {
    const sign = signS === "-" ? -1 : 1;
    const m = DIE.exec(body);
    if (!m) {
      const val = Number(body);
      if (val > 100_000) throw err("INVALID_DICE", "Modifiers can be at most 100,000.");
      terms.push(["const", sign, val]);
      continue;
    }
    const n = Number(m[1] || 1);
    const sides = Number(m[2]);
    if (n < 1 || n > MAX_DICE) throw err("INVALID_DICE", `You can roll 1 to ${MAX_DICE} dice at once.`);
    if (sides < 2 || sides > MAX_SIDES) throw err("INVALID_DICE", `A die needs 2 to ${commaNum(MAX_SIDES)} sides.`);
    const kind = m[3];
    const keep = m[4] ? Number(m[4]) : 0;
    if (kind && (keep < 1 || keep > n)) throw err("INVALID_DICE", `Cannot keep ${keep} of ${n} dice.`);
    totalDice += n;
    terms.push(["dice", sign, n, sides, kind, keep]);
  }
  if (totalDice > MAX_DICE) throw err("INVALID_DICE", `At most ${MAX_DICE} dice in one roll.`);
  if (totalDice === 0) throw err("INVALID_DICE", "Add at least one die, for example 1d6.");
  return terms;
}

function rollOnce(terms: Term[], r: Rng): [number, string, number] {
  const parts: string[] = [];
  let total = 0;
  let mod = 0;
  for (const t of terms) {
    if (t[0] === "const") {
      mod += t[1] * t[2];
      continue;
    }
    const [, sign, n, sides, kind, keep] = t;
    const rolls = Array.from({ length: n }, () => r.randrange(1, sides + 1));
    let kept: Set<number>;
    if (kind) {
      const order = range(0, n).sort((a, b) => (kind === "h" ? rolls[b] - rolls[a] : rolls[a] - rolls[b]));
      kept = new Set(order.slice(0, keep));
    } else kept = new Set(range(0, n));
    total += sign * [...kept].reduce((s, i) => s + rolls[i], 0);
    const shown = rolls.map((v, i) => (kept.has(i) ? String(v) : `(${v})`)).join(" ");
    parts.push((sign < 0 ? "-" : "") + `${n}d${sides}${kind ? `k${kind}${keep}` : ""}: ${shown}`);
  }
  return [total + mod, parts.join(" | "), mod];
}

function diceRange(terms: Term[]): [number, number] {
  let lo = 0;
  let hi = 0;
  for (const t of terms) {
    if (t[0] === "const") {
      lo += t[1] * t[2];
      hi += t[1] * t[2];
    } else {
      const [, sign, n, sides, kind, keep] = t;
      const cnt = kind ? keep : n;
      if (sign > 0) [lo, hi] = [lo + cnt, hi + cnt * sides];
      else [lo, hi] = [lo - cnt * sides, hi - cnt];
    }
  }
  return [lo, hi];
}

function diceRoller(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const notation = text(o, "notation", "2d6", 120);
  const times = ival(o, "rolls", "number of rolls", 1, 1, MAX_DICE);
  const terms = parseDice(notation);
  const rows: ReportData[] = [];
  const totals: number[] = [];
  for (let i = 0; i < times; i++) {
    const [total, detail, mod] = rollOnce(terms, r);
    totals.push(total);
    rows.push({ roll: i + 1, dice: detail, modifier: mod, total });
  }
  const [lo, hi] = diceRange(terms);
  const data: ReportData = {
    answer: times === 1 ? totals[0] : totals.slice(0, 20).join(", ") + (times > 20 ? " ..." : ""), notation: notation.replace(/ /g, ""), rolls: times,
    possibleMin: lo, possibleMax: hi, ...info, rollsTable: rows,
  };
  if (times > 1) {
    const sum = totals.reduce((a, b) => a + b, 0);
    Object.assign(data, { lowest: Math.min(...totals), highest: Math.max(...totals), average: pyRound(sum / times, 2), sum });
  }
  return data;
}

function coinFlipSimulator(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const flips = ival(o, "flips", "number of flips", 1, 1, 1000);
  const pheads = fval(o, "heads_chance", "heads chance (%)", 50.0, 0, 100);
  const hl = text(o, "heads_label", "Heads", 30) || "Heads";
  const tl = text(o, "tails_label", "Tails", 30) || "Tails";
  const seq = Array.from({ length: flips }, () => r.random() * 100 < pheads);
  const h = seq.filter(Boolean).length;
  const t = flips - h;
  let best = 0;
  let cur = 0;
  let prev: boolean | null = null;
  for (const s of seq) {
    cur = s === prev ? cur + 1 : 1;
    prev = s;
    best = Math.max(best, cur);
  }
  const data: ReportData = {
    answer: flips === 1 ? (seq[0] ? hl : tl) : `${hl} ${h} : ${tl} ${t}`, flips, headsCount: h, tailsCount: t, headsPercent: Number(pct(h, flips)),
    tailsPercent: Number(pct(t, flips)), longestStreak: best, headsChance: pheads, ...info, sequence: seq.map((s) => (s ? "H" : "T")).join(" "),
  };
  if (flips === 1) delete data.longestStreak;
  return data;
}

function comb(n: number, k: number): bigint {
  if (k > n) return 0n;
  const kk = Math.min(k, n - k);
  let r = 1n;
  for (let i = 1; i <= kk; i++) r = (r * BigInt(n - kk + i)) / BigInt(i);
  return r;
}

function lotteryNumberGenerator(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const pick = ival(o, "pick", "numbers to pick", 6, 1, 50);
  const pool = ival(o, "pool", "highest number", 49, 2, 1000);
  const tickets = ival(o, "tickets", "number of tickets", 5, 1, 100);
  const bpick = ival(o, "bonus_pick", "bonus numbers", 0, 0, 10);
  const bpool = ival(o, "bonus_pool", "highest bonus number", 10, 1, 1000);
  if (pick > pool) throw err("INVALID_RANGE", `You cannot pick ${pick} different numbers from 1 to ${pool}. Lower 'numbers to pick' or raise the highest number.`);
  if (bpick > bpool) throw err("INVALID_RANGE", `You cannot pick ${bpick} different bonus numbers from 1 to ${bpool}.`);
  const fmt = (xs: number[], p: number) => xs.map((x) => (p < 100 ? pad2(x) : String(x))).join(" - ");
  const rows: ReportData[] = [];
  for (let i = 0; i < tickets; i++) {
    const nums = r.sample(range(1, pool + 1), pick).sort((a, b) => a - b);
    const row: ReportData = { ticket: i + 1, numbers: fmt(nums, pool) };
    if (bpick) row.bonus = fmt(r.sample(range(1, bpool + 1), bpick).sort((a, b) => a - b), bpool);
    rows.push(row);
  }
  return {
    answer: String(rows[0].numbers) + (bpick ? `  +  ${rows[0].bonus}` : ""), tickets, pick, pool, oddsOneIn: comb(pool, pick).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","),
    ...info, note: "Every combination is equally likely. Random numbers do not improve your odds, and nothing here predicts a draw.", ticketsTable: rows,
  };
}

const SUITS: [string, string, string][] = [["S", "♠", "Spades"], ["H", "♥", "Hearts"], ["D", "♦", "Diamonds"], ["C", "♣", "Clubs"]];
const RANKS: [string, string][] = [["A", "Ace"], ...range(2, 11).map((i) => [String(i), String(i)] as [string, string]), ["J", "Jack"], ["Q", "Queen"], ["K", "King"]];

function playingCardShufflerDrawer(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const decks = ival(o, "decks", "number of decks", 1, 1, 8);
  const jokers = flag(o, "jokers", false);
  const draw = ival(o, "draw", "cards per hand", 5, 1, 432);
  const hands = ival(o, "hands", "number of hands", 1, 1, 10);
  const deck: [string, string][] = [];
  for (let d = 0; d < decks; d++) {
    for (const [, sym, sname] of SUITS) for (const [rk, rname] of RANKS) deck.push([`${rk}${sym}`, `${rname} of ${sname}`]);
    if (jokers) deck.push(["Joker", "Joker"], ["Joker", "Joker"]);
  }
  if (draw * hands > deck.length) throw err("INVALID_RANGE", `You asked for ${draw * hands} cards but the deck has only ${deck.length}.`);
  r.shuffle(deck);
  const rows: ReportData[] = [];
  for (let h = 0; h < hands; h++) {
    const hand = deck.slice(h * draw, h * draw + draw);
    rows.push({ hand: h + 1, cards: hand.map((c) => c[0]).join("  "), names: hand.map((c) => c[1]).join(", ") });
  }
  return { answer: rows[0].cards, deckSize: deck.length, cardsDrawn: draw * hands, cardsLeft: deck.length - draw * hands, hands, ...info, handsTable: rows };
}

function randomTeamGenerator(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const names = linesIn(o, "names", "name", 2, MAX_LINES, true);
  const nteams = ival(o, "teams", "number of teams", 2, 2, 100);
  const prefix = text(o, "team_prefix", "Team", 30) || "Team";
  if (nteams > names.length) throw err("INVALID_RANGE", `You asked for ${nteams} teams but only entered ${names.length} different names.`);
  r.shuffle(names);
  const teams: string[][] = Array.from({ length: nteams }, () => []);
  names.forEach((nm, i) => teams[i % nteams].push(nm));
  const sizes = teams.map((t) => t.length);
  const [mn, mx] = [Math.min(...sizes), Math.max(...sizes)];
  return {
    answer: `${nteams} teams of ${mn}` + (mx !== mn ? `-${mx}` : ""), people: names.length, teams: nteams, smallestTeam: mn, largestTeam: mx, ...info,
    teamsTable: teams.map((t, i) => ({ team: `${prefix} ${i + 1}`, size: t.length, members: t.join(", ") })),
  };
}

function spinWheelDecisionMaker(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const opts = linesIn(o, "options", "option", 2, MAX_LINES, true);
  const spins = ival(o, "spins", "number of spins", 1, 1, 100);
  const eliminate = flag(o, "eliminate", false);
  if (eliminate && spins > opts.length) throw err("INVALID_RANGE", `With 'remove winners' you can spin at most ${opts.length} times (one per option).`);
  const pool = [...opts];
  const rows: ReportData[] = [];
  for (let i = 0; i < spins; i++) {
    const w = r.choice(pool);
    rows.push({ spin: i + 1, winner: w });
    if (eliminate) pool.splice(pool.indexOf(w), 1);
  }
  return { answer: rows[0].winner, options: opts.length, spins, removeWinners: eliminate, ...info, spinsTable: rows };
}

function bingoCardGenerator(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const cards = ival(o, "cards", "number of cards", 4, 1, 20);
  const free = flag(o, "free_space", true);
  const call = flag(o, "call_sequence", false);
  const seen = new Set<string>();
  const rows: ReportData[] = [];
  for (let c = 0; c < cards; c++) {
    let cols: number[][] = [];
    for (let t = 0; t < 200; t++) {
      cols = range(0, 5).map((i) => r.sample(range(i * 15 + 1, i * 15 + 16), 5).sort((a, b) => a - b));
      const key = JSON.stringify(cols);
      if (!seen.has(key)) {
        seen.add(key);
        break;
      }
    }
    for (let rr = 0; rr < 5; rr++) {
      const row: ReportData = { card: c + 1, row: rr + 1 };
      [..."BINGO"].forEach((L, i) => (row[L] = free && i === 2 && rr === 2 ? "FREE" : cols[i][rr]));
      rows.push(row);
    }
  }
  const data: ReportData = { answer: `${cards} bingo card${cards !== 1 ? "s" : ""} (5x5, numbers 1-75)`, cards, freeSpace: free, ...info };
  if (call) {
    const balls = range(1, 76);
    r.shuffle(balls);
    data.callSequence = balls.map((b) => "BINGO"[Math.floor((b - 1) / 15)] + String(b)).join(" ");
  }
  data.cardsTable = rows;
  return data;
}

// ------------------------------------------------------------------------------------------------- colours, IPs, dates, strings, words, bytes, weights
function hlsToRgb(h: number, l: number, s: number): [number, number, number] {
  if (s === 0) return [l, l, l];
  const m2 = l <= 0.5 ? l * (1.0 + s) : l + s - l * s;
  const m1 = 2.0 * l - m2;
  const v = (hue: number) => {
    hue = ((hue % 1.0) + 1.0) % 1.0;
    if (hue < 1.0 / 6.0) return m1 + (m2 - m1) * hue * 6.0;
    if (hue < 0.5) return m2;
    if (hue < 2.0 / 3.0) return m1 + (m2 - m1) * (2.0 / 3.0 - hue) * 6.0;
    return m1;
  };
  return [v(h + 1.0 / 3.0), v(h), v(h - 1.0 / 3.0)];
}

function nearest(rgb: number[]): string {
  let best = "";
  let bestD = Infinity;
  for (const [k, c] of Object.entries(DATA.NAMED_COLORS)) {
    const d = c.reduce((s, x, i) => s + (x - rgb[i]) ** 2, 0);
    if (d < bestD) [best, bestD] = [k, d];
  }
  return best;
}

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, "0");

function randomColorGenerator(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const n = ival(o, "count", "count", 10, 1, 200);
  const scheme = choice(o, "scheme", ["any", "pastel", "vivid", "dark", "light", "grayscale"] as const, "any");
  const rows: ReportData[] = [];
  for (let i = 0; i < n; i++) {
    const h = r.random();
    // Python builds the whole dict (every scheme's uniform() calls) before picking one
    const all: Record<string, [number, number]> = {} as Record<string, [number, number]>;
    all.any = [r.uniform(0.2, 1), r.uniform(0.15, 0.85)];
    all.pastel = [r.uniform(0.4, 0.9), r.uniform(0.78, 0.9)];
    all.vivid = [r.uniform(0.85, 1), r.uniform(0.45, 0.6)];
    all.dark = [r.uniform(0.3, 0.9), r.uniform(0.1, 0.28)];
    all.light = [r.uniform(0.3, 0.9), r.uniform(0.85, 0.95)];
    all.grayscale = [0.0, r.uniform(0.05, 0.95)];
    const [s, l] = all[scheme];
    const [rr, gg, bb] = hlsToRgb(h, l, s).map((x) => pyRound(x * 255));
    const lum = (0.299 * rr + 0.587 * gg + 0.114 * bb) / 255;
    rows.push({
      no: i + 1, hex: `#${hex2(rr)}${hex2(gg)}${hex2(bb)}`, rgb: `rgb(${rr}, ${gg}, ${bb})`, hsl: `hsl(${pyRound(h * 360)}, ${pyRound(s * 100)}%, ${pyRound(l * 100)}%)`,
      nearestName: nearest([rr, gg, bb]), textColor: lum > 0.55 ? "black" : "white",
    });
  }
  return { answer: rows[0].hex, count: n, scheme, ...info, allValues: rows.map((x) => x.hex).join("\n"), colors: rows };
}

function ip4(r: Rng, kind: string): string {
  if (kind === "documentation") {
    const p = r.choice(["192.0.2.", "198.51.100.", "203.0.113."]);
    return p + String(r.randrange(1, 255));
  }
  if (kind === "private") {
    const which = r.randrange(3);
    if (which === 0) {
      const [a, b, c] = [r.randrange(256), r.randrange(256), r.randrange(1, 255)];
      return `10.${a}.${b}.${c}`;
    }
    if (which === 1) {
      const [a, b, c] = [r.randrange(16, 32), r.randrange(256), r.randrange(1, 255)];
      return `172.${a}.${b}.${c}`;
    }
    const [b, c] = [r.randrange(256), r.randrange(1, 255)];
    return `192.168.${b}.${c}`;
  }
  for (let i = 0; i < 1000; i++) {
    const a = r.getrandbits(32);
    const s = formatV4(a);
    if (isGlobal(4, a) && !isMulticast(4, a) && !s.endsWith(".0") && !s.endsWith(".255")) return s;
  }
  throw err("INVALID_RANGE", "Could not make a public address.");
}

function ip6(r: Rng, kind: string, compressed: boolean): string {
  let a: bigint;
  if (kind === "documentation") a = (0x20010db8n << 96n) | r.getrandbits(96);
  else if (kind === "private") a = (0xfdn << 120n) | r.getrandbits(120);
  else {
    let found = false;
    a = 0n;
    for (let i = 0; i < 1000; i++) {
      a = (0b001n << 125n) | r.getrandbits(125);
      if (isGlobal(6, a)) {
        found = true;
        break;
      }
    }
    if (!found) throw err("INVALID_RANGE", "Could not make a public address.");
  }
  return compressed ? compressedV6(a) : explodedV6(a);
}

function randomIpAddressGenerator(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const n = ival(o, "count", "count", 10, 1, MAX_ITEMS);
  const ver = choice(o, "version", ["4", "6"] as const, "4");
  const kind = choice(o, "range", ["documentation", "private", "public"] as const, "documentation");
  const comp = flag(o, "compressed", true);
  const ips = uniqueFill(() => (ver === "4" ? ip4(r, kind) : ip6(r, kind, comp)), n, true, "IP addresses");
  const notes = {
    documentation: "Reserved example ranges (RFC 5737 / RFC 3849). They are never routed, so they are safe in docs and tests.",
    private: "Private ranges are not reachable from the internet.",
    public: "Random public-range addresses may belong to real servers. Do not scan, connect to or block them.",
  };
  return { answer: ips[0], count: n, version: `IPv${ver}`, range: kind, ...info, note: notes[kind], allValues: ips.join("\n"), addresses: ips.map((s, i) => ({ no: i + 1, ip: s, scope: kind })) };
}

function dateOpt(o: Options, name: string, def: string): Ymd {
  const raw = String(o[name] || def).trim();
  const m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(raw);
  if (!m || !isValidYmd(+m[1], +m[2], +m[3])) throw err("INVALID_DATE", `'${raw.slice(0, 20)}' is not a date. Use the format YYYY-MM-DD, for example 2026-12-31.`);
  return { y: +m[1], m: +m[2], d: +m[3] };
}

const MONTHS3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYNAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function randomDateTimeGenerator(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const n = ival(o, "count", "count", 10, 1, MAX_ITEMS);
  const start = dateOpt(o, "start_date", "2020-01-01");
  const end = dateOpt(o, "end_date", "2030-12-31");
  if (diffDays(end, start) < 0) throw err("INVALID_RANGE", "The end date must be on or after the start date.");
  const span = diffDays(end, start) + 1;
  if (span > 73_050) throw err("INVALID_RANGE", "The date range can be at most 200 years.");
  const fmt = choice(o, "format", ["iso", "us", "eu", "long", "unix"] as const, "iso");
  const withTime = flag(o, "include_time", true);
  const weekdays = flag(o, "weekdays_only", false);
  if (weekdays && span < 3 && range(0, span).every((i) => weekday(addDays(start, i)) >= 5)) {
    throw err("INVALID_RANGE", "That range has only weekend days. Turn off 'weekdays only' or widen the range.");
  }
  const one = (): [Ymd, number, number, number] => {
    let d: Ymd | null = null;
    for (let i = 0; i < 1000; i++) {
      const c = addDays(start, r.randrange(span));
      if (!weekdays || weekday(c) < 5) {
        d = c;
        break;
      }
    }
    if (!d) throw err("INVALID_RANGE", "Could not find a weekday in that range.");
    if (!withTime) return [d, 0, 0, 0];
    const h = r.randrange(24);
    const mi = r.randrange(60);
    const s = r.randrange(60);
    return [d, h, mi, s];
  };
  const vals = Array.from({ length: n }, one);
  const show = ([d, h, mi, s]: [Ymd, number, number, number]) => {
    if (fmt === "unix") return String((toOrdinal(d) - toOrdinal({ y: 1970, m: 1, d: 1 })) * 86400 + h * 3600 + mi * 60 + s);
    const tpart = withTime ? ` ${pad2(h)}:${pad2(mi)}:${pad2(s)}` : "";
    const y4 = String(d.y).padStart(4, "0");
    const base = { iso: `${y4}-${pad2(d.m)}-${pad2(d.d)}`, us: `${pad2(d.m)}/${pad2(d.d)}/${y4}`, eu: `${pad2(d.d)}/${pad2(d.m)}/${y4}`, long: `${pad2(d.d)} ${MONTHS3[d.m - 1]} ${y4}` }[fmt];
    return base + tpart;
  };
  const rows = vals.map((v, i) => ({ no: i + 1, value: show(v), weekday: DAYNAMES[weekday(v[0])] }));
  return {
    answer: rows[0].value, count: n, from: iso(start), to: iso(end), daysInRange: span, timeZone: "No time zone (treat as UTC)", ...info,
    allValues: rows.map((x) => x.value).join("\n"), dates: rows,
  };
}

const AMBIG = new Set("O0oIl1|");
const SYMS = "!@#$%^&*()-_=+[]{};:,.?/~";

function randomStringGenerator(o: Options): ReportData {
  const length = ival(o, "length", "length", 16, 1, 4096);
  const n = ival(o, "count", "count", 5, 1, MAX_LINES);
  let sets: string[] = [];
  if (flag(o, "lowercase", true)) sets.push("abcdefghijklmnopqrstuvwxyz");
  if (flag(o, "uppercase", true)) sets.push("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
  if (flag(o, "digits", true)) sets.push("0123456789");
  if (flag(o, "symbols", false)) sets.push(SYMS);
  const extra = [...new Set([...text(o, "extra_characters", "", 100)].filter((c) => !/\s/.test(c) && !/\p{C}/u.test(c)))].join("");
  if (extra) sets.push(extra);
  if (flag(o, "exclude_ambiguous", false)) sets = sets.map((s) => [...s].filter((c) => !AMBIG.has(c)).join(""));
  sets = sets.filter(Boolean);
  if (!sets.length) throw err("INVALID_OPTION", "Choose at least one set of characters.");
  const pool = [...new Set([...sets.join("")])];
  checkOutput(length * n);
  const ensure = flag(o, "ensure_each_set", true) && length >= sets.length;
  const r = SYS();
  const one = () => {
    const chars = Array.from({ length }, () => r.choice(pool));
    if (ensure) {
      const slots = r.sample(range(0, length), sets.length);
      slots.forEach((slot, i) => (chars[slot] = r.choice([...sets[i]])));
    }
    return chars.join("");
  };
  const out = Array.from({ length: n }, one);
  return {
    answer: length <= 200 ? out[0] : out[0].slice(0, 200) + "...", count: n, length, poolSize: pool.length, bits: entropyBits(pool.length, length), ...secureInfo(),
    allValues: out.join("\n"), strings: out.map((s, i) => ({ no: i + 1, string: s })),
  };
}

function randomWordGenerator(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const n = ival(o, "count", "count", 10, 1, 200);
  const kind = choice(o, "type", ["any", "adjective", "noun", "verb"] as const, "any");
  const starts = text(o, "starts_with", "", 5).toLowerCase();
  if (starts && !/^\p{L}+$/u.test(starts)) throw err("INVALID_OPTION", "'Starts with' can only use letters (up to 5).");
  const minlen = ival(o, "min_length", "minimum length", 3, 1, 20);
  const capz = flag(o, "capitalize", false);
  const unique = flag(o, "unique", true);
  const base = { any: [...DATA.ADJ, ...DATA.NOUN, ...DATA.VERB], adjective: DATA.ADJ, noun: DATA.NOUN, verb: DATA.VERB }[kind];
  const pool = [...new Set(base.filter((w) => w.length >= minlen && w.toLowerCase().startsWith(starts)).map((w) => w.toLowerCase()))].sort();
  if (!pool.length) throw err("INVALID_OPTION", "No words match those settings. Try a shorter prefix or a lower minimum length.");
  if (unique && n > pool.length) throw err("INVALID_RANGE", `Only ${pool.length} different words match. Lower the count or turn off 'unique'.`);
  let words = unique ? r.sample(pool, n) : Array.from({ length: n }, () => r.choice(pool));
  if (capz) words = words.map(pyCapitalize);
  return { answer: words[0], count: n, matchingWords: pool.length, type: kind, ...info, allValues: words.join("\n"), words: words.map((w, i) => ({ no: i + 1, word: w, length: w.length })) };
}

function randomHexBytesGenerator(o: Options): ReportData {
  const nb = ival(o, "bytes", "number of bytes", 16, 1, 4096);
  const n = ival(o, "count", "count", 3, 1, 100);
  const fmt = choice(o, "format", ["hex", "HEX", "spaced", "c_array", "base64"] as const, "hex");
  const r = SYS();
  const out = Array.from({ length: n }, () => {
    const b = toBytes(r.getrandbits(nb * 8), nb);
    return {
      hex: hex(b), HEX: hex(b).toUpperCase(), spaced: Array.from(b, (x) => hex2(x)).join(" "), c_array: Array.from(b, (x) => `0x${hex2(x)}`).join(", "), base64: b64(b),
    }[fmt];
  });
  checkOutput(out.reduce((s, x) => s + x.length, 0));
  return {
    answer: out[0].length <= 200 ? out[0] : out[0].slice(0, 200) + "...", count: n, bytes: nb, bits: nb * 8, format: fmt, ...secureInfo(),
    allValues: out.join("\n"), values: out.map((s, i) => ({ no: i + 1, value: s })),
  };
}

function parseWeighted(lines: string[]): [string, number][] {
  return lines.map((ln) => {
    const m = /^(.*?)\s*[,;:\t]\s*([^,;:\t]*)$/.exec(ln);
    let name: string;
    let w: number;
    if (m && m[1].trim()) {
      name = m[1].trim();
      const wRaw = m[2].trim();
      const ok = /^[+-]?(?:(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?|inf(?:inity)?|nan)$/i.test(wRaw);
      if (!ok) throw err("INVALID_WEIGHT", `The weight '${wRaw.slice(0, 20)}' on the line '${ln.slice(0, 40)}' is not a number. Write each line as name, weight.`);
      w = /nan/i.test(wRaw) ? NaN : /inf/i.test(wRaw) ? (wRaw.startsWith("-") ? -Infinity : Infinity) : Number(wRaw.replace(/_/g, ""));
    } else [name, w] = [ln.trim(), 1.0];
    if (!Number.isFinite(w) || w <= 0) throw err("INVALID_WEIGHT", `The weight for '${name.slice(0, 40)}' must be a number greater than 0.`);
    if (w > 1e12) throw err("INVALID_WEIGHT", "Weights can be at most 1,000,000,000,000.");
    return [name, w];
  });
}

function weightedRandomSelector(o: Options): ReportData {
  const [r, info] = rngOf(o);
  const items = parseWeighted(linesIn(o, "items", "item", 1, MAX_LINES));
  const draws = ival(o, "draws", "number of draws", 1, 1, 10_000);
  const repl = flag(o, "with_replacement", true);
  if (!repl && draws > items.length) throw err("INVALID_RANGE", `Without replacement you can draw at most ${items.length} items.`);
  const names = items.map((i) => i[0]);
  const weights = items.map((i) => i[1]);
  let picks: number[];
  if (repl) picks = r.choices(range(0, items.length), weights, draws);
  else {
    const left = range(0, items.length);
    picks = [];
    for (let d = 0; d < draws; d++) {
      const idx = r.choices(left, left.map((j) => weights[j]), 1)[0];
      picks.push(idx);
      left.splice(left.indexOf(idx), 1);
    }
  }
  const totalW = weights.reduce((a, b) => a + b, 0);
  const counts = weights.map(() => 0);
  for (const p of picks) counts[p] += 1;
  const shown = picks.slice(0, 50).map((p) => names[p]);
  return {
    answer: names[picks[0]], items: items.length, draws, withReplacement: repl, ...info, picks: shown.join(", ") + (draws > 50 ? " ..." : ""),
    distribution: items.map((_, i) => ({
      item: names[i], weight: weights[i], expectedPercent: pyRound((weights[i] / totalW) * 100, 2), drawn: counts[i], observedPercent: pyRound((counts[i] / draws) * 100, 2),
    })),
  };
}

const tool = (fn: (o: Options) => ReportData): ReportEngine => ({ options, files }) => {
  noFiles(files);
  return fn(options);
};

export const RANDOM_ENGINES: Record<string, ReportEngine> = {
  "guid-generator": tool(guidGenerator),
  "nanoid-generator": tool(nanoidGenerator),
  "api-key-secret-generator": tool(apiKeySecretGenerator),
  "passphrase-generator": tool(passphraseGenerator),
  "pin-code-generator": tool(pinCodeGenerator),
  "mac-address-generator": tool(macAddressGenerator),
  "username-generator": tool(usernameGenerator),
  "random-name-generator": tool(randomNameGenerator),
  "fake-profile-generator": tool(fakeProfileGenerator),
  "random-email-address-generator": tool(randomEmailAddressGenerator),
  "random-company-brand-name-generator": tool(randomCompanyBrandNameGenerator),
  "random-address-generator": tool(randomAddressGenerator),
  "dice-roller": tool(diceRoller),
  "coin-flip-simulator": tool(coinFlipSimulator),
  "lottery-number-generator": tool(lotteryNumberGenerator),
  "playing-card-shuffler-drawer": tool(playingCardShufflerDrawer),
  "random-team-generator": tool(randomTeamGenerator),
  "spin-wheel-decision-maker": tool(spinWheelDecisionMaker),
  "bingo-card-generator": tool(bingoCardGenerator),
  "random-color-generator": tool(randomColorGenerator),
  "random-ip-address-generator": tool(randomIpAddressGenerator),
  "random-date-time-generator": tool(randomDateTimeGenerator),
  "random-string-generator": tool(randomStringGenerator),
  "random-word-generator": tool(randomWordGenerator),
  "random-hex-bytes-generator": tool(randomHexBytesGenerator),
  "weighted-random-selector": tool(weightedRandomSelector),
};
