/* Template engine for business IDs: {YYYY}{MM}{DD}{SEQ:6}{RAND:4:code} tokens, sequence plans with period resets, dates in a fixed UTC offset.
 * Dates always come from env.now() (or an explicit `date` option) so runs are reproducible; randomness from env.random(). */
import { randomString } from "./bytes";
import { generateChunked } from "./chunk";
import { env } from "./env";
import { LIMITS, fail } from "./errors";
import { ALPHABETS, plain, type AlphabetName } from "./random";

export const TEMPLATE_MAX = 300;
const MAX_TOKENS = 60;
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const DATE_TOKENS = ["YYYY", "YY", "MM", "MMM", "DD", "HH", "mm", "ss", "SSS", "Q", "WW", "DOY", "TS", "TSMS"] as const;
type DateToken = (typeof DATE_TOKENS)[number];
const RAND_KINDS = [
  "digits",
  "lower",
  "upper",
  "letters",
  "alnum",
  "lalnum",
  "ualnum",
  "hex",
  "uhex",
  "code",
] as const satisfies readonly AlphabetName[];

export type Token =
  | { t: "lit"; s: string }
  | { t: "date"; name: DateToken }
  | { t: "seq"; width: number | null }
  | { t: "rand"; n: number; alphabet: string };

/** True when the tokens depend on the clock or on randomness. */
export const isVolatile = (tokens: readonly Token[]) => tokens.some((t) => t.t === "rand" || t.t === "date");

/** Parses a template. `{{` and `}}` are literal braces; an unknown token is an error, never passed through. */
export function parseTemplate(template: string): Token[] {
  plain(template, TEMPLATE_MAX);
  if (template === "") fail("invalidTemplate", { token: "" });
  const tokens: Token[] = [];
  let lit = "";
  const flush = () => {
    if (lit) tokens.push({ t: "lit", s: lit });
    lit = "";
  };
  for (let i = 0; i < template.length; i += 1) {
    const c = template[i];
    if (c === "{" && template[i + 1] === "{") {
      lit += "{";
      i += 1;
    } else if (c === "}" && template[i + 1] === "}") {
      lit += "}";
      i += 1;
    } else if (c === "}") fail("invalidTemplate", { token: "}" });
    else if (c === "{") {
      const end = template.indexOf("}", i);
      if (end < 0 || end - i > 24) fail("invalidTemplate", { token: template.slice(i, i + 24) });
      flush();
      tokens.push(parseToken(template.slice(i + 1, end)));
      i = end;
    } else lit += c;
  }
  flush();
  if (tokens.length > MAX_TOKENS) fail("invalidTemplate", { token: "..." });
  return tokens;
}

function parseToken(body: string): Token {
  const [name, a, b, extra] = body.split(":");
  const bad = () => fail("invalidTemplate", { token: `{${body}}` });
  if (extra !== undefined) bad();
  if ((DATE_TOKENS as readonly string[]).includes(name) && a === undefined) return { t: "date", name: name as DateToken };
  if (name === "SEQ" && b === undefined) {
    if (a === undefined) return { t: "seq", width: null };
    if (!/^\d{1,2}$/.test(a) || Number(a) < 1 || Number(a) > 20) bad();
    return { t: "seq", width: Number(a) };
  }
  if (name === "RAND" && a !== undefined) {
    if (!/^\d{1,2}$/.test(a) || Number(a) < 1 || Number(a) > 64) bad();
    const kind = b ?? "digits";
    if (!(RAND_KINDS as readonly string[]).includes(kind)) bad();
    return { t: "rand", n: Number(a), alphabet: ALPHABETS[kind as AlphabetName] };
  }
  return bad();
}

// ------------------------------------------------------------------------------------------------- dates
const pad = (n: number, w: number) => String(n).padStart(w, "0");
const DAY = 86_400_000;

/** Parses `YYYY-MM-DD` or an ISO date-time. A value without a zone is read as local time in `offsetMin`. Returns the instant in Unix ms. */
export function parseDate(raw: string, offsetMin: number): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?(Z|[+-]\d{2}:?\d{2})?$/i.exec(raw.trim());
  if (!m || raw.length > 40) return fail("invalidDate");
  const [y, mo, d, h, mi, s, ms] = [m[1], m[2], m[3], m[4] ?? "0", m[5] ?? "0", m[6] ?? "0", (m[7] ?? "0").padEnd(3, "0")].map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi, s, ms);
  const t = new Date(wall);
  if (y < 1970 || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d || h > 23 || mi > 59 || s > 59) fail("invalidDate");
  let off = offsetMin;
  if (m[8]) {
    const z = m[8].toUpperCase();
    off = z === "Z" ? 0 : (z[0] === "-" ? -1 : 1) * (Number(z.slice(1, 3)) * 60 + Number(z.slice(-2)));
  }
  return wall - off * 60_000;
}

export type Period = "none" | "year" | "month" | "day";

/** Instant (ms) at which period number `k` starts; k = 0 keeps `ms` unchanged. */
export function shiftPeriod(ms: number, period: Period, k: number, offsetMin: number): number {
  if (k === 0 || period === "none") return ms;
  const d = new Date(ms + offsetMin * 60_000);
  const y = d.getUTCFullYear();
  const mo = d.getUTCMonth();
  const wall =
    period === "year" ? Date.UTC(y + k, 0, 1) : period === "month" ? Date.UTC(y, mo + k, 1) : Date.UTC(y, mo, d.getUTCDate() + k);
  if (new Date(wall).getUTCFullYear() > 9999) fail("invalidDate");
  return wall - offsetMin * 60_000;
}

function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / DAY + 1) / 7);
}

function dateToken(name: DateToken, ms: number, offsetMin: number): string {
  if (name === "TS") return String(Math.floor(ms / 1000));
  if (name === "TSMS") return String(ms);
  const d = new Date(ms + offsetMin * 60_000);
  const y = d.getUTCFullYear();
  switch (name) {
    case "YYYY":
      return pad(y, 4);
    case "YY":
      return pad(y % 100, 2);
    case "MM":
      return pad(d.getUTCMonth() + 1, 2);
    case "MMM":
      return MONTHS[d.getUTCMonth()];
    case "DD":
      return pad(d.getUTCDate(), 2);
    case "HH":
      return pad(d.getUTCHours(), 2);
    case "mm":
      return pad(d.getUTCMinutes(), 2);
    case "ss":
      return pad(d.getUTCSeconds(), 2);
    case "SSS":
      return pad(d.getUTCMilliseconds(), 3);
    case "Q":
      return String(Math.floor(d.getUTCMonth() / 3) + 1);
    case "WW":
      return pad(isoWeek(d), 2);
    default:
      return pad((Date.UTC(y, d.getUTCMonth(), d.getUTCDate()) - Date.UTC(y, 0, 1)) / DAY + 1, 3);
  }
}

// ------------------------------------------------------------------------------------------------- sequences
export interface SeqPlan {
  template: string;
  /** Items per period. */
  count: number;
  startAt: number;
  step: number;
  /** Zero padding for `{SEQ}` without a width. */
  padding: number;
  /** Instant the first period starts at (Unix ms). */
  startMs: number;
  offsetMin: number;
  period: Period;
  periods: number;
  prefix?: string;
  suffix?: string;
  /** Redraw an item when it repeats an earlier one (needs a random token to be satisfiable). */
  unique?: boolean;
}

/** Renders `count` items per period; the sequence restarts at `startAt` in every period. */
export async function renderSequence(plan: SeqPlan): Promise<string[]> {
  const tokens = parseTemplate(plan.template);
  const prefix = plain(plan.prefix);
  const suffix = plain(plan.suffix);
  const total = plan.count * plan.periods;
  if (total > LIMITS.maxItems) fail("countOutOfRange", { max: LIMITS.maxItems });
  const stamps = Array.from({ length: plan.periods }, (_, k) => shiftPeriod(plan.startMs, plan.period, k, plan.offsetMin));
  const seen = new Set<string>();
  let chars = 0;
  const render = (index: number): string => {
    const ms = stamps[Math.floor(index / plan.count)];
    const seq = plan.startAt + (index % plan.count) * plan.step;
    let out = prefix;
    for (const t of tokens) {
      if (t.t === "lit") out += t.s;
      else if (t.t === "date") out += dateToken(t.name, ms, plan.offsetMin);
      else if (t.t === "seq") out += String(seq).padStart(t.width ?? plan.padding, "0");
      else out += randomString(t.alphabet, t.n);
    }
    return out + suffix;
  };
  return generateChunked(total, (index) => {
    let v = render(index);
    if (plan.unique) {
      for (let tries = 0; seen.has(v); tries += 1) {
        if (tries >= 64) fail("notEnoughUnique", { count: total });
        v = render(index);
      }
      seen.add(v);
    }
    chars += v.length + 1;
    if (chars > LIMITS.maxChars) fail("outputTooLarge", { limit: LIMITS.maxChars });
    return v;
  });
}

/** The start instant for a run: the explicit `date` option, or the current clock. */
export const startInstant = (date: string | null, offsetMin: number): number => (date ? parseDate(date, offsetMin) : env.now());
