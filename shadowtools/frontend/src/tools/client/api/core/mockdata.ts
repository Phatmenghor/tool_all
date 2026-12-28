/* Mock data engine shared by the Mock API tools and the test generators: seeded PRNG, locale-aware fake values, schema-driven
 * generation (JSON Schema / OpenAPI keywords) and a safe template engine. Nothing here uses eval or Function; everything is deterministic
 * for a given seed (except the `{{now}}` helper, which accepts a fixed clock). */
import { fail } from "./spec";

export type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
export const safeKey = (k: string): boolean => !BAD_KEYS.has(k);
/** Own-property read that never walks the prototype chain. */
export const own = (o: unknown, k: string): unknown =>
  isObj(o) && safeKey(k) && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;

// ------------------------------------------------------------------ PRNG

function hashSeed(seed: string | number): number {
  const s = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 0x9e3779b9;
}

/** Seeded mulberry32 generator. Same seed gives the same sequence on every machine. */
export class Rng {
  private a: number;
  constructor(seed: string | number = 1) {
    this.a = hashSeed(seed);
  }
  next(): number {
    this.a = (this.a + 0x6d2b79f5) >>> 0;
    let t = this.a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(lo: number, hi: number): number {
    if (hi < lo) [lo, hi] = [hi, lo];
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }
  float(lo: number, hi: number, digits = 2): number {
    const v = lo + this.next() * (hi - lo);
    return Number(v.toFixed(digits));
  }
  bool(p = 0.5): boolean {
    return this.next() < p;
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length) % arr.length];
  }
  hex(n: number): string {
    let s = "";
    for (let i = 0; i < n; i++) s += "0123456789abcdef"[Math.floor(this.next() * 16)];
    return s;
  }
}

// ------------------------------------------------------------------ fake values

export type Locale = "en" | "km";
const FIRST_EN = [
  "Alice",
  "Brian",
  "Chloe",
  "Daniel",
  "Emma",
  "Felix",
  "Grace",
  "Henry",
  "Isla",
  "Jack",
  "Kara",
  "Liam",
  "Maya",
  "Noah",
  "Olivia",
  "Peter",
];
const LAST_EN = ["Smith", "Johnson", "Brown", "Taylor", "Wilson", "Clark", "Lewis", "Walker", "Hall", "Young", "King", "Wright"];
const FIRST_KM = ["សុខា", "ដារា", "វិចិត្រ", "សុភ័ក្ត្រ", "ចន្ថា", "ស្រីមុំ", "បូរី", "រតនា", "សោភា", "ពិសី"];
const FIRST_KM_LAT = ["sokha", "dara", "vichet", "sophak", "chantha", "sreymom", "bory", "ratana", "sophea", "pisey"];
const LAST_KM = ["ស៊ុន", "ចាន់", "ម៉ម", "គឹម", "លី", "ហេង", "សៅ", "ជា"];
const LAST_KM_LAT = ["sun", "chan", "mom", "kim", "ly", "heng", "sao", "chea"];
const CITY_EN = ["London", "Berlin", "Toronto", "Sydney", "Singapore", "Austin", "Dublin", "Oslo"];
const CITY_KM = ["ភ្នំពេញ", "សៀមរាប", "បាត់ដំបង", "កំពត", "កំពង់ចាម", "ព្រះសីហនុ"];
const STREET_EN = ["Maple Street", "Oak Avenue", "Park Road", "High Street", "Lake View Drive", "Station Road"];
const STREET_KM = ["ផ្លូវ ១១៣", "ផ្លូវ ២៧១", "មហាវិថី ព្រះនរោត្តម", "ផ្លូវ ៦០", "ផ្លូវ ៣១០"];
const LOREM =
  "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim minim veniam quis nostrud exercitation ullamco laboris nisi aliquip commodo consequat".split(
    " ",
  );
const COMPANY = ["Northwind", "Contoso", "Acme", "Globex", "Initech", "Umbrella", "Hooli", "Stark"];
const DOMAINS = ["example.com", "example.org", "example.net", "test.example"];
const WORDS = ["alpha", "bravo", "delta", "echo", "lima", "sierra", "tango", "zulu", "river", "stone", "cloud", "pixel", "ember", "orbit"];

export const FAKER_KINDS = [
  "name",
  "firstName",
  "lastName",
  "email",
  "username",
  "uuid",
  "phone",
  "address",
  "city",
  "street",
  "company",
  "url",
  "ip",
  "date",
  "datetime",
  "timestamp",
  "int",
  "float",
  "bool",
  "word",
  "sentence",
  "lorem",
  "color",
  "id",
] as const;
export type FakerKind = (typeof FAKER_KINDS)[number];

/** Fixed point of reference so generated dates do not depend on the clock. */
export const BASE_EPOCH = Date.UTC(2024, 0, 1);

export class Faker {
  readonly r: Rng;
  constructor(
    seed: string | number = 1,
    readonly locale: Locale = "en",
  ) {
    this.r = new Rng(seed);
  }
  private person() {
    const i = this.r.int(0, FIRST_KM.length - 1);
    const j = this.r.int(0, LAST_KM.length - 1);
    return this.locale === "km"
      ? { first: FIRST_KM[i], last: LAST_KM[j], fl: FIRST_KM_LAT[i], ll: LAST_KM_LAT[j] }
      : (() => {
          const f = this.r.pick(FIRST_EN);
          const l = this.r.pick(LAST_EN);
          return { first: f, last: l, fl: f.toLowerCase(), ll: l.toLowerCase() };
        })();
  }
  value(kind: string, a?: number, b?: number): string | number | boolean {
    const r = this.r;
    switch (kind) {
      case "name": {
        const p = this.person();
        return this.locale === "km" ? `${p.last} ${p.first}` : `${p.first} ${p.last}`;
      }
      case "firstName":
        return this.person().first;
      case "lastName":
        return this.person().last;
      case "email": {
        const p = this.person();
        return `${p.fl}.${p.ll}${r.int(1, 99)}@${r.pick(DOMAINS)}`;
      }
      case "username": {
        const p = this.person();
        return `${p.fl}_${p.ll}${r.int(1, 999)}`;
      }
      case "uuid":
        return `${r.hex(8)}-${r.hex(4)}-4${r.hex(3)}-${"89ab"[r.int(0, 3)]}${r.hex(3)}-${r.hex(12)}`;
      case "phone":
        return this.locale === "km"
          ? `+855 ${r.pick(["12", "17", "77", "85", "96"])} ${r.int(100, 999)} ${r.int(100, 999)}`
          : `+1 555 ${r.int(100, 999)} ${r.int(1000, 9999)}`;
      case "street":
        return this.locale === "km" ? r.pick(STREET_KM) : `${r.int(1, 999)} ${r.pick(STREET_EN)}`;
      case "city":
        return r.pick(this.locale === "km" ? CITY_KM : CITY_EN);
      case "address":
        return `${this.value("street")}, ${this.value("city")}`;
      case "company":
        return `${r.pick(COMPANY)} ${r.pick(["Ltd", "Inc", "Co", "Group"])}`;
      case "url":
        return `https://${r.pick(DOMAINS)}/${r.pick(WORDS)}/${r.int(1, 9999)}`;
      case "ip":
        return `192.0.2.${r.int(1, 254)}`;
      case "date":
        return new Date(BASE_EPOCH + r.int(0, 730) * 86400000).toISOString().slice(0, 10);
      case "datetime":
        return new Date(BASE_EPOCH + r.int(0, 730 * 86400) * 1000).toISOString().replace(".000Z", "Z");
      case "timestamp":
        return Math.floor(BASE_EPOCH / 1000) + r.int(0, 730 * 86400);
      case "int":
      case "id":
        return r.int(a ?? (kind === "id" ? 1 : 0), b ?? (kind === "id" ? 100000 : 1000));
      case "float":
        return r.float(a ?? 0, b ?? 1000, 2);
      case "bool":
        return r.bool();
      case "word":
        return r.pick(LOREM);
      case "sentence": {
        const n = r.int(5, 10);
        const s = Array.from({ length: n }, () => r.pick(LOREM)).join(" ");
        return s[0].toUpperCase() + s.slice(1) + ".";
      }
      case "lorem": {
        const n = a ?? 3;
        return Array.from({ length: Math.min(Math.max(n, 1), 20) }, () => this.value("sentence")).join(" ");
      }
      case "color":
        return `#${r.hex(6)}`;
      default:
        return fail(
          "UNKNOWN_FAKER",
          ['Unknown faker kind "{kind}". Available: ' + FAKER_KINDS.join(", ") + ".", 'មិនស្គាល់ប្រភេទទិន្នន័យ faker "{kind}"។'],
          { kind },
        );
    }
  }
}

/** Property-name hints so that `email`, `createdAt`, `phone` ... get realistic values even without a `format`. */
export function kindForName(name: string): FakerKind | undefined {
  const n = name.toLowerCase().replace(/[_-]/g, "");
  if (/^(e?mail|emailaddress)$/.test(n)) return "email";
  if (/(^|[a-z])uuid$|^guid$/.test(n)) return "uuid";
  if (/^(fullname|name|displayname|customername|ownername)$/.test(n)) return "name";
  if (/^(firstname|givenname)$/.test(n)) return "firstName";
  if (/^(lastname|surname|familyname)$/.test(n)) return "lastName";
  if (/^(username|login|handle)$/.test(n)) return "username";
  if (/^(phone|phonenumber|mobile|tel)$/.test(n)) return "phone";
  if (/^(address|streetaddress)$/.test(n)) return "address";
  if (n === "city") return "city";
  if (/^(company|organization|organisation)$/.test(n)) return "company";
  if (/(url|uri|website|link)$/.test(n)) return "url";
  if (/(createdat|updatedat|timestamp|datetime|time)$/.test(n)) return "datetime";
  if (/(date|birthday|dob)$/.test(n)) return "date";
  if (/^(description|summary|bio|comment|body|text|content|message)$/.test(n)) return "sentence";
  if (/^(title)$/.test(n)) return "word";
  if (/^(color|colour)$/.test(n)) return "color";
  return undefined;
}

// ------------------------------------------------------------------ tiny regex expander for `pattern`

/** Generates a string that matches a simple regex (literals, classes, \\d \\w \\s ., groups, |, quantifiers). Returns undefined when too complex. */
export function expandPattern(pattern: string, r: Rng): string | undefined {
  if (pattern.length > 200) return undefined;
  const WORD = [..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_"];
  const escSet = (e: string): string[] => (e === "d" ? [..."0123456789"] : e === "w" ? WORD : e === "s" ? [" "] : [e]);
  const classChars = (body: string): string[] => {
    const neg = body.startsWith("^");
    const b = neg ? body.slice(1) : body;
    const set: string[] = [];
    for (let k = 0; k < b.length; k++) {
      const c = b[k];
      if (c === "\\" && k + 1 < b.length) {
        set.push(...escSet(b[++k]));
      } else if (b[k + 1] === "-" && k + 2 < b.length) {
        const to = b.charCodeAt(k + 2);
        for (let cc = c.charCodeAt(0); cc <= to && set.length < 400; cc++) set.push(String.fromCharCode(cc));
        k += 2;
      } else set.push(c);
    }
    if (!neg) return set;
    return Array.from({ length: 94 }, (_, n) => String.fromCharCode(33 + n)).filter((c) => !set.includes(c));
  };
  let budget = 2000;
  const parseAlt = (s: string, depth: number): string => {
    if (depth > 6) throw new Error("deep");
    // split on top-level |
    const alts: string[] = [];
    let lvl = 0;
    let cur = "";
    for (let k = 0; k < s.length; k++) {
      const ch = s[k];
      if (ch === "\\") {
        cur += ch + (s[++k] ?? "");
        continue;
      }
      if (ch === "[") {
        const e = s.indexOf("]", k + 1);
        if (e < 0) throw new Error("class");
        cur += s.slice(k, e + 1);
        k = e;
        continue;
      }
      if (ch === "(") lvl++;
      if (ch === ")") lvl--;
      if (ch === "|" && lvl === 0) {
        alts.push(cur);
        cur = "";
        continue;
      }
      cur += ch;
    }
    alts.push(cur);
    const seq = alts[r.int(0, alts.length - 1)];
    let out = "";
    let i = 0;
    while (i < seq.length) {
      if (--budget < 0) throw new Error("budget");
      const c = seq[i++];
      let pool: string[] | null = null;
      let group: string | null = null;
      if (c === "(") {
        let d = 1;
        const st = i;
        while (i < seq.length && d) {
          if (seq[i] === "\\") i++;
          else if (seq[i] === "[") i = seq.indexOf("]", i);
          else if (seq[i] === "(") d++;
          else if (seq[i] === ")") d--;
          i++;
        }
        group = seq.slice(st, i - 1).replace(/^\?:/, "");
      } else if (c === "[") {
        const e = seq.indexOf("]", i + 1);
        pool = classChars(seq.slice(i, e));
        i = e + 1;
      } else if (c === "\\") pool = escSet(seq[i++]);
      else if (c === ".") pool = [..."abcdefghijklmnopqrstuvwxyz"];
      else pool = [c];
      let min = 1;
      let max = 1;
      const q = seq[i];
      if (q === "*") {
        min = 0;
        max = 3;
        i++;
      } else if (q === "+") {
        min = 1;
        max = 3;
        i++;
      } else if (q === "?") {
        min = 0;
        max = 1;
        i++;
      } else if (q === "{") {
        const e = seq.indexOf("}", i);
        const m = /^\{(\d+)(?:,(\d*))?\}$/.exec(seq.slice(i, e + 1));
        if (!m) throw new Error("quant");
        min = Number(m[1]);
        max = m[2] === undefined ? min : m[2] === "" ? min + 3 : Number(m[2]);
        i = e + 1;
      }
      if (max > 50) throw new Error("big");
      const n = r.int(min, max);
      for (let t = 0; t < n; t++) out += group !== null ? parseAlt(group, depth + 1) : r.pick(pool as string[]);
    }
    return out;
  };
  try {
    const result = parseAlt(pattern.replace(/^\^/, "").replace(/\$$/, ""), 0);
    return new RegExp(pattern).test(result) ? result : undefined;
  } catch {
    return undefined;
  }
}

// ------------------------------------------------------------------ schema-driven generation

export interface GenOptions {
  faker: Faker;
  /** Root document for local `$ref` resolution. */
  root: unknown;
  maxDepth?: number;
  /** Array length used when the schema has no minItems / maxItems. */
  arrayLen?: number;
  /** Include optional properties (default true). */
  optional?: boolean;
}

/** Resolves a local JSON pointer `$ref` (`#/components/schemas/X`); external refs are not followed. */
export function resolveRef(root: unknown, ref: string): unknown {
  if (!ref.startsWith("#/")) return undefined;
  let cur: unknown = root;
  for (const raw of ref.slice(2).split("/")) {
    const k = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    cur = own(cur, k) ?? (Array.isArray(cur) ? cur[Number(k)] : undefined);
    if (cur === undefined) return undefined;
  }
  return cur;
}

function deref(schema: unknown, root: unknown, seen = 0): unknown {
  let s = schema;
  let n = seen;
  while (isObj(s) && typeof s.$ref === "string" && n < 20) {
    const t = resolveRef(root, s.$ref);
    if (t === undefined) return {};
    s = t;
    n++;
  }
  return s;
}

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** Merges allOf members into one schema (shallow property merge, enough for mock data). */
function mergeAllOf(schema: Obj, root: unknown, depth: number): Obj {
  const parts = Array.isArray(schema.allOf) ? schema.allOf : [];
  const merged: Obj = { ...schema };
  delete merged.allOf;
  for (const p of parts) {
    const part = deref(p, root);
    if (!isObj(part)) continue;
    const flat = Array.isArray(part.allOf) && depth < 6 ? mergeAllOf(part, root, depth + 1) : part;
    for (const [k, v] of Object.entries(flat)) {
      if (!safeKey(k)) continue;
      if (k === "properties" && isObj(v)) merged.properties = { ...(isObj(merged.properties) ? merged.properties : {}), ...v };
      else if (k === "required" && Array.isArray(v))
        merged.required = [...new Set([...(Array.isArray(merged.required) ? merged.required : []), ...v])];
      else if (merged[k] === undefined) merged[k] = v;
    }
  }
  return merged;
}

/** Generates one value valid against `schema` (best effort for the supported keywords; the tools validate with ajv and report the result). */
export function genFromSchema(schema: unknown, o: GenOptions, name = "", depth = 0): unknown {
  const maxDepth = o.maxDepth ?? 7;
  const f = o.faker;
  const r = f.r;
  let s = deref(schema, o.root);
  if (s === true || s === undefined || s === null) return depth === 0 ? {} : f.value("word");
  if (!isObj(s)) return null;
  if (depth > maxDepth) return s.type === "array" ? [] : s.type === "object" ? {} : null;
  if (s.allOf) s = mergeAllOf(s, o.root, 0);
  const sch = s as Obj;
  if ("const" in sch) return sch.const;
  if (sch.example !== undefined && depth > 0 && sch.type !== "object") return sch.example;
  if (Array.isArray(sch.enum) && sch.enum.length) return r.pick(sch.enum);
  const alt = Array.isArray(sch.oneOf) ? sch.oneOf : Array.isArray(sch.anyOf) ? sch.anyOf : undefined;
  if (alt && alt.length) return genFromSchema(alt[0], o, name, depth + 1);
  let type = sch.type;
  if (Array.isArray(type)) type = type.find((t) => t !== "null") ?? type[0];
  if (!type) type = sch.properties ? "object" : sch.items ? "array" : "string";
  switch (type) {
    case "object": {
      const out: Obj = {};
      const props = isObj(sch.properties) ? sch.properties : {};
      const required = new Set(Array.isArray(sch.required) ? (sch.required as string[]) : []);
      for (const [k, v] of Object.entries(props)) {
        if (!safeKey(k)) continue;
        if (!required.has(k) && o.optional === false) continue;
        out[k] = genFromSchema(v, o, k, depth + 1);
      }
      return out;
    }
    case "array": {
      const min = num(sch.minItems) ?? 0;
      const max = num(sch.maxItems) ?? Math.max(min, o.arrayLen ?? 3);
      const n = Math.min(Math.max(min, Math.min(o.arrayLen ?? 3, max)), 50);
      const out: unknown[] = [];
      for (let k = 0; k < n; k++) out.push(genFromSchema(sch.items ?? {}, o, name, depth + 1));
      if (sch.uniqueItems) {
        const seen = new Set<string>();
        return out.filter((x) => {
          const key = JSON.stringify(x);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      }
      return out;
    }
    case "integer":
    case "number": {
      let lo =
        num(sch.minimum) ??
        (num(sch.exclusiveMinimum) !== undefined ? (num(sch.exclusiveMinimum) as number) + (type === "integer" ? 1 : 0.01) : undefined);
      let hi =
        num(sch.maximum) ??
        (num(sch.exclusiveMaximum) !== undefined ? (num(sch.exclusiveMaximum) as number) - (type === "integer" ? 1 : 0.01) : undefined);
      if (lo === undefined && hi === undefined) [lo, hi] = [0, 1000];
      else if (lo === undefined) lo = (hi as number) - 1000;
      else if (hi === undefined) hi = lo + 1000;
      const mult = num(sch.multipleOf);
      if (mult && mult > 0) {
        const a = Math.ceil((lo as number) / mult);
        const b = Math.floor((hi as number) / mult);
        const k = a <= b ? r.int(a, b) : a;
        return Number((k * mult).toFixed(8));
      }
      if (type === "integer") return r.int(Math.ceil(lo as number), Math.floor(hi as number));
      return r.float(lo as number, hi as number, 2);
    }
    case "boolean":
      return r.bool();
    case "null":
      return null;
    default: {
      const fmt = typeof sch.format === "string" ? sch.format : "";
      let v: string | undefined;
      if (typeof sch.pattern === "string") v = expandPattern(sch.pattern, r);
      if (v === undefined) {
        const byFormat: Record<string, string> = {
          email: "email",
          uuid: "uuid",
          date: "date",
          "date-time": "datetime",
          uri: "url",
          url: "url",
          hostname: "word",
          ipv4: "ip",
        };
        const kind = byFormat[fmt] ?? kindForName(name);
        if (fmt === "hostname") v = `${f.value("word")}.example.com`;
        else if (fmt === "ipv6") v = "2001:db8::" + r.hex(1);
        else if (fmt === "byte") v = typeof btoa === "function" ? btoa(String(f.value("word"))) : "bG9yZW0=";
        else if (fmt === "password") v = "P@ss" + r.hex(8);
        else if (kind) v = String(f.value(kind));
        else v = String(f.value("word"));
      }
      const min = num(sch.minLength) ?? 0;
      const max = num(sch.maxLength);
      if (typeof sch.pattern !== "string" || v === undefined) {
        while (v.length < min && v.length < 10000) v += f.value("word");
        if (max !== undefined && v.length > max) v = Array.from(v).slice(0, max).join("");
      }
      return v;
    }
  }
}

// ------------------------------------------------------------------ safe template engine

export interface TemplateContext {
  request?: {
    method?: string;
    path?: string;
    query?: Record<string, string>;
    headers?: Record<string, string>;
    body?: unknown;
    params?: Record<string, string>;
  };
  vars?: Record<string, unknown>;
  seed?: string | number;
  locale?: Locale;
  /** Fixed clock (ms since epoch) so that output is reproducible; defaults to the real clock. */
  now?: number;
}

const MAX_TEMPLATE = 200_000;
const MAX_EXPR = 300;

function lookup(ctx: TemplateContext, path: string): unknown {
  const parts = path.split(".").filter(Boolean);
  let cur: unknown = ctx;
  for (const p of parts) {
    if (!safeKey(p)) return undefined;
    if (Array.isArray(cur)) cur = /^\d+$/.test(p) ? cur[Number(p)] : p === "length" ? cur.length : undefined;
    else if (isObj(cur)) {
      const key = Object.keys(cur).find((k) => k === p) ?? Object.keys(cur).find((k) => k.toLowerCase() === p.toLowerCase());
      cur = key === undefined ? undefined : cur[key];
    } else return undefined;
  }
  return cur;
}

function tokenize(expr: string): string[] {
  const out: string[] = [];
  // \"x\" is a quoted literal too: templates that are JSON strings write their quotes escaped.
  const re = /\\"((?:(?!\\")[\s\S])*)\\"|"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(expr)))
    out.push(
      m[4] ?? "\u0001" + (m[1] ?? m[2] ?? m[3]).replace(/\\(.)/g, "$1"),
    );
  return out;
}

const literalOf = (t: string): string | undefined => (t.startsWith("\u0001") ? t.slice(1) : undefined);

const toText = (v: unknown): string =>
  v === undefined || v === null
    ? ""
    : typeof v === "string"
      ? v
      : typeof v === "number" || typeof v === "boolean"
        ? String(v)
        : JSON.stringify(v);

/** Renders `{{...}}` expressions: `request.query.x`, `faker.name`, `faker.int 1 10`, `now`, `uuid`, `seq`, filters `| default "x" | upper | lower | json | urlencode`. */
export function renderTemplate(template: string, ctx: TemplateContext = {}): { text: string; used: string[]; unresolved: string[] } {
  if (template.length > MAX_TEMPLATE)
    return fail("TOO_LARGE", ["The template is larger than the safe limit of {limit} characters.", "ពុម្ពធំជាងដែនកំណត់សុវត្ថិភាព {limit} តួអក្សរ។"], {
      limit: MAX_TEMPLATE,
    });
  const faker = new Faker(ctx.seed ?? 1, ctx.locale ?? "en");
  const used: string[] = [];
  const unresolved: string[] = [];
  let seq = 0;
  const nowMs = ctx.now ?? Date.now();
  const evalCore = (tokens: string[]): unknown => {
    const head = tokens[0] ?? "";
    const lit = literalOf(head);
    if (lit !== undefined) return lit;
    if (/^-?\d+(\.\d+)?$/.test(head)) return Number(head);
    if (head === "now") {
      const d = new Date(nowMs);
      const fmt = tokens[1] ? (literalOf(tokens[1]) ?? tokens[1]) : "iso";
      if (fmt === "epoch") return Math.floor(nowMs / 1000);
      if (fmt === "epochMs") return nowMs;
      if (fmt === "date") return d.toISOString().slice(0, 10);
      return d.toISOString();
    }
    if (head === "uuid") return faker.value("uuid");
    if (head === "seq") return ++seq;
    if (head === "random") return faker.r.int(Number(tokens[1] ?? 0), Number(tokens[2] ?? 100));
    if (head.startsWith("faker.")) {
      const kind = head.slice(6);
      const a = tokens[1] !== undefined ? Number(tokens[1]) : undefined;
      const b = tokens[2] !== undefined ? Number(tokens[2]) : undefined;
      return faker.value(kind, Number.isFinite(a) ? a : undefined, Number.isFinite(b) ? b : undefined);
    }
    const v = lookup(ctx, head);
    if (v === undefined) unresolved.push(head);
    else used.push(head);
    return v;
  };
  const text = template.replace(/\{\{\s*([\s\S]*?)\s*\}\}/g, (_m, exprRaw: string) => {
    if (exprRaw.length > MAX_EXPR) return "";
    const segs = exprRaw.split(/\s\|\s/);
    let value = evalCore(tokenize(segs[0]));
    for (const seg of segs.slice(1)) {
      const t = tokenize(seg);
      const fn = t[0];
      if (fn === "default") {
        if (value === undefined || value === null || value === "") value = literalOf(t[1] ?? "") ?? t[1] ?? "";
      } else if (fn === "upper") value = toText(value).toUpperCase();
      else if (fn === "lower") value = toText(value).toLowerCase();
      else if (fn === "json") value = JSON.stringify(value ?? null);
      else if (fn === "urlencode") value = encodeURIComponent(toText(value));
      else if (fn === "truncate") value = toText(value).slice(0, Number(t[1] ?? 20));
    }
    return toText(value);
  });
  return { text, used: [...new Set(used)], unresolved: [...new Set(unresolved)] };
}

/** Parses `a=1&b=2` into a plain record (own keys only). */
export function parseQueryString(qs: string): Record<string, string> {
  const out: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const part of qs.replace(/^\?/, "").split("&")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    const dec = (s: string) => {
      try {
        return decodeURIComponent(s.replace(/\+/g, " "));
      } catch {
        return s;
      }
    };
    const k = dec(eq < 0 ? part : part.slice(0, eq));
    if (safeKey(k)) out[k] = eq < 0 ? "" : dec(part.slice(eq + 1));
  }
  return { ...out };
}

export const isoOf = (ms: number): string => new Date(ms).toISOString().replace(".000Z", "Z");
