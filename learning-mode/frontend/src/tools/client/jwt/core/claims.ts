/* Time handling and claim checks shared by validators, calculators, simulators and analyzers. */
import { failErr } from "./errors";
import { isObject, type JsonObject } from "./jwt";
import type { Pair } from "./errors";

export const REGISTERED_CLAIMS: Record<string, { type: string; desc: Pair }> = {
  iss: {
    type: "StringOrURI",
    desc: ["Issuer: who created and signed the token (RFC 7519 4.1.1).", "អ្នកចេញ៖ អ្នកដែលបង្កើត និងចុះហត្ថលេខាលើ token (RFC 7519 4.1.1)។"],
  },
  sub: {
    type: "StringOrURI",
    desc: [
      "Subject: who the token is about, unique in the issuer (RFC 7519 4.1.2).",
      "ប្រធានបទ៖ អ្នកដែល token និយាយអំពី មានតែមួយគត់ក្នុងអ្នកចេញ (RFC 7519 4.1.2)។",
    ],
  },
  aud: {
    type: "StringOrURI | array",
    desc: [
      "Audience: who the token is meant for; the recipient must find itself here (RFC 7519 4.1.3).",
      "អ្នកទទួល៖ អ្នកដែល token មានគោលបំណងសម្រាប់ ហើយអ្នកទទួលត្រូវតែឃើញខ្លួនឯងនៅទីនេះ (RFC 7519 4.1.3)។",
    ],
  },
  exp: {
    type: "NumericDate",
    desc: [
      "Expiration time: the token must be rejected at or after this moment (RFC 7519 4.1.4).",
      "ពេលផុតកំណត់៖ ត្រូវបដិសេធ token នៅ ឬក្រោយពេលនេះ (RFC 7519 4.1.4)។",
    ],
  },
  nbf: {
    type: "NumericDate",
    desc: [
      "Not before: the token must be rejected before this moment (RFC 7519 4.1.5).",
      "មិនមុនពេល៖ ត្រូវបដិសេធ token មុនពេលនេះ (RFC 7519 4.1.5)។",
    ],
  },
  iat: {
    type: "NumericDate",
    desc: ["Issued at: when the token was created (RFC 7519 4.1.6).", "ចេញនៅ៖ ពេលដែល token ត្រូវបានបង្កើត (RFC 7519 4.1.6)។"],
  },
  jti: {
    type: "String",
    desc: [
      "JWT ID: a unique identifier, useful for replay and revocation checks (RFC 7519 4.1.7).",
      "JWT ID៖ អត្តសញ្ញាណតែមួយគត់ មានប្រយោជន៍សម្រាប់ពិនិត្យការប្រើឡើងវិញ និងការដកហូត (RFC 7519 4.1.7)។",
    ],
  },
};

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
/** `2030-01-01T00:00:00Z` for a Unix-seconds value; null when out of the representable range. */
export function isoUtc(sec: number): string | null {
  if (!Number.isFinite(sec)) return null;
  const d = new Date(Math.floor(sec) * 1000);
  const y = d.getUTCFullYear();
  if (Number.isNaN(d.getTime()) || y < 1 || y > 9999) return null;
  return `${pad(y, 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}Z`;
}

/** Reads a time value: Unix seconds (number or numeric text) or an ISO 8601 date. Returns seconds, or null when invalid. */
export function readTime(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t) return null;
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  if (!/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?)?(Z|[+-]\d{2}:?\d{2})?$/i.test(t)) return null;
  const ms = Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(t) || !/[T ]/.test(t) ? t.replace(" ", "T") : t.replace(" ", "T") + "Z");
  return Number.isNaN(ms) ? null : ms / 1000;
}
export function needTime(v: unknown, name: string): number {
  const s = readTime(v);
  return s === null ? failErr("badTime", { name }) : s;
}

/** Current time in Unix seconds, or the `now` option when given (tests, docs examples and simulators use a fixed clock). */
export function nowSeconds(raw: unknown): number {
  if (raw === undefined || raw === null || raw === "") return Math.floor(Date.now() / 1000);
  return needTime(raw, "now");
}

/** "1h30m", "90m", "2d", "45s" or bare seconds to seconds. */
export function parseDuration(v: unknown, name = "duration"): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const t = String(v ?? "")
    .trim()
    .toLowerCase();
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const re = /(\d+(?:\.\d+)?)\s*(w|d|h|m|s)/g;
  let total = 0;
  let used = 0;
  const unit: Record<string, number> = { w: 604800, d: 86400, h: 3600, m: 60, s: 1 };
  for (const m of t.matchAll(re)) {
    total += Number(m[1]) * unit[m[2]];
    used += m[0].length;
  }
  if (!used || used !== t.replace(/\s+/g, "").length)
    return failErr("badOption", { name, reason: "use seconds or units such as 15m, 1h30m, 7d" });
  return total;
}
export function humanDuration(sec: number): string {
  const neg = sec < 0;
  let s = Math.abs(Math.round(sec));
  const parts: string[] = [];
  for (const [n, u] of [
    [86400, "d"],
    [3600, "h"],
    [60, "m"],
    [1, "s"],
  ] as const) {
    const q = Math.floor(s / n);
    if (q) parts.push(`${q}${u}`);
    s -= q * n;
  }
  return (neg ? "-" : "") + (parts.join(" ") || "0s");
}

export type Status = "pass" | "fail" | "warn" | "info";
export interface Check {
  id: string;
  status: Status;
  message: string;
}
export const ck = (id: string, status: Status, message: string): Check => ({ id, status, message });
export function verdictOf(checks: Check[]): { verdict: "pass" | "fail" | "warn"; fail: number; warn: number; pass: number } {
  const c = { fail: 0, warn: 0, pass: 0 };
  for (const k of checks) if (k.status === "fail") c.fail++;
  for (const k of checks) if (k.status === "warn") c.warn++;
  for (const k of checks) if (k.status === "pass") c.pass++;
  return { verdict: c.fail ? "fail" : c.warn ? "warn" : "pass", ...c };
}

export interface ClaimRules {
  now: number;
  /** leeway in seconds applied to exp, nbf and iat */
  skew?: number;
  issuer?: string[];
  audience?: string[];
  subject?: string[];
  requireExp?: boolean;
  requireIat?: boolean;
  requireNbf?: boolean;
  requireJti?: boolean;
  requireSub?: boolean;
  requireIss?: boolean;
  requireAud?: boolean;
  /** maximum allowed exp - iat in seconds */
  maxLifetime?: number;
  /** maximum allowed now - iat in seconds */
  maxAge?: number;
}

const numericDate = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Runs every claim check; each check is independent so one report shows all findings. */
export function checkClaims(payload: unknown, r: ClaimRules): Check[] {
  const out: Check[] = [];
  if (!isObject(payload)) return [ck("payload-object", "fail", "The payload is not a JSON object, so it has no claims to check.")];
  const p: JsonObject = payload;
  const skew = r.skew ?? 0;
  const t = (name: string) => {
    if (!(name in p)) return null;
    const v = numericDate(p[name]);
    if (v === null)
      out.push(
        ck(
          `${name}-type`,
          "fail",
          `${name} must be a number of seconds since 1970 (NumericDate) but is ${JSON.stringify(p[name])?.slice(0, 40)}.`,
        ),
      );
    else if (v > 1e11)
      out.push(
        ck(`${name}-millis`, "warn", `${name} looks like milliseconds (${v}); JWT uses seconds, so this date is thousands of years away.`),
      );
    return v;
  };
  const exp = t("exp");
  const nbf = t("nbf");
  const iat = t("iat");
  if (exp === null) {
    if (!("exp" in p))
      out.push(
        ck(
          "exp-present",
          r.requireExp === false ? "info" : "fail",
          r.requireExp === false ? "No exp claim: the token never expires." : "The token has no exp claim, so it never expires.",
        ),
      );
  } else if (r.now >= exp + skew) out.push(ck("exp", "fail", `Expired ${humanDuration(r.now - exp)} ago (exp ${isoUtc(exp) ?? exp}).`));
  else out.push(ck("exp", "pass", `Valid for another ${humanDuration(exp - r.now)} (exp ${isoUtc(exp) ?? exp}).`));
  if (nbf !== null) {
    if (r.now < nbf - skew)
      out.push(ck("nbf", "fail", `Not valid yet: nbf is ${humanDuration(nbf - r.now)} in the future (${isoUtc(nbf) ?? nbf}).`));
    else out.push(ck("nbf", "pass", `nbf ${isoUtc(nbf) ?? nbf} has passed.`));
  } else if (r.requireNbf) out.push(ck("nbf-present", "fail", "The token has no nbf claim."));
  if (iat !== null) {
    if (iat > r.now + skew)
      out.push(ck("iat", "fail", `iat is ${humanDuration(iat - r.now)} in the future: the issuer clock is ahead or the token was forged.`));
    else out.push(ck("iat", "pass", `Issued ${humanDuration(r.now - iat)} ago (${isoUtc(iat) ?? iat}).`));
    if (r.maxAge !== undefined && r.now - iat > r.maxAge)
      out.push(
        ck("max-age", "fail", `The token is older than the allowed ${humanDuration(r.maxAge)} (age ${humanDuration(r.now - iat)}).`),
      );
  } else if (r.requireIat) out.push(ck("iat-present", "fail", "The token has no iat claim."));
  if (exp !== null && iat !== null) {
    const life = exp - iat;
    if (life <= 0) out.push(ck("lifetime", "fail", "exp is not after iat: the token expires before it was issued."));
    else if (r.maxLifetime !== undefined && life > r.maxLifetime)
      out.push(ck("lifetime", "fail", `Lifetime ${humanDuration(life)} is longer than the allowed ${humanDuration(r.maxLifetime)}.`));
    else out.push(ck("lifetime", "info", `Lifetime ${humanDuration(life)}.`));
  }
  if (exp !== null && nbf !== null && nbf >= exp) out.push(ck("nbf-exp", "fail", "nbf is not before exp: the token can never be valid."));
  const strOrUri = (name: string, expected: string[] | undefined, required: boolean | undefined) => {
    if (!(name in p)) {
      if (required || expected?.length) out.push(ck(`${name}-present`, "fail", `The token has no ${name} claim.`));
      return;
    }
    const v = p[name];
    if (typeof v !== "string" || v === "") {
      out.push(ck(name, "fail", `${name} must be a non-empty string.`));
      return;
    }
    if (expected?.length)
      out.push(
        expected.includes(v)
          ? ck(name, "pass", `${name} "${v}" is expected.`)
          : ck(
              name,
              "fail",
              `${name} "${v.slice(0, 80)}" is not one of the expected values (${expected.join(", ")}). Compare as exact strings.`,
            ),
      );
    else out.push(ck(name, "info", `${name} is "${v.slice(0, 80)}" (no expected value was given, so it was not checked).`));
  };
  strOrUri("iss", r.issuer, r.requireIss);
  strOrUri("sub", r.subject, r.requireSub);
  if ("aud" in p || r.audience?.length || r.requireAud) {
    const a = p.aud;
    const list = typeof a === "string" ? [a] : Array.isArray(a) && a.every((x) => typeof x === "string") ? (a as string[]) : null;
    if (a === undefined) out.push(ck("aud-present", "fail", "The token has no aud claim."));
    else if (!list || list.length === 0) out.push(ck("aud", "fail", "aud must be a string or a non-empty array of strings."));
    else if (r.audience?.length)
      out.push(
        list.some((x) => r.audience!.includes(x))
          ? ck("aud", "pass", `aud contains an expected audience (${list.join(", ")}).`)
          : ck("aud", "fail", `aud (${list.join(", ").slice(0, 120)}) does not contain any expected audience (${r.audience.join(", ")}).`),
      );
    else out.push(ck("aud", "info", `aud is ${list.join(", ").slice(0, 120)} (no expected value was given, so it was not checked).`));
  }
  if ("jti" in p)
    out.push(
      typeof p.jti === "string" && p.jti ? ck("jti", "pass", "jti is present.") : ck("jti", "fail", "jti must be a non-empty string."),
    );
  else if (r.requireJti) out.push(ck("jti-present", "fail", "The token has no jti claim."));
  return out;
}
