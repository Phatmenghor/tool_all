/* Bilingual engine errors: every message is an EN + KH pair next to the code that raises it. */
import { ClientToolError } from "../../shared/report";

export type Pair = readonly [en: string, kh: string];
type Vars = Record<string, string | number | bigint | boolean | null | undefined>;

/** True when the page shows Khmer (the root layout sets <html lang="km">). */
export function isKhmer(): boolean {
  return typeof document !== "undefined" && document.documentElement.lang === "km";
}

/** Picks the page language of a pair. */
export const pick = (pair: Pair): string => (isKhmer() ? pair[1] : pair[0]);

/** Fills `{name}` placeholders. */
export function fmt(template: string, vars?: Vars): string {
  return vars ? template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? "")) : template;
}

/** Throws a user-facing problem with the input, in the page language. */
export function fail(code: string, message: Pair, vars?: Vars): never {
  throw new ClientToolError(code, fmt(pick(message), vars));
}

/** Frequently used errors. */
export const ERR = {
  empty: ["Enter the input first.", "សូមបញ្ចូលទិន្នន័យជាមុនសិន។"],
  tooLarge: ["The input is larger than the safe limit of {limit}.", "ទិន្នន័យធំជាងដែនកំណត់សុវត្ថិភាព {limit}។"],
  notJwt: [
    "This is not a compact JWT or JWS: expected three Base64URL parts separated by dots (header.payload.signature).",
    "នេះមិនមែនជា JWT ឬ JWS ទម្រង់ចង្អៀតទេ៖ ត្រូវមាន Base64URL បីផ្នែកបំបែកដោយចុច (header.payload.signature)។",
  ],
  badB64: ["{what} is not valid Base64URL: {reason}.", "{what} មិនមែនជា Base64URL ត្រឹមត្រូវទេ៖ {reason}។"],
  badJson: ["{what} is not valid JSON: {reason}.", "{what} មិនមែនជា JSON ត្រឹមត្រូវទេ៖ {reason}។"],
  notObject: ["{what} must be a JSON object.", "{what} ត្រូវតែជា JSON object។"],
  badKey: ["The key could not be read: {reason}", "មិនអាចអានកូនសោបានទេ៖ {reason}"],
  noKey: ["Provide a key, secret or JWKS to continue.", "សូមផ្តល់កូនសោ សម្ងាត់ ឬ JWKS ដើម្បីបន្ត។"],
  badAlg: ["Unsupported or insecure algorithm {alg}.", "ក្បួនដោះស្រាយ {alg} មិនគាំទ្រ ឬមិនមានសុវត្ថិភាព។"],
  badOption: ["{name} is invalid: {reason}.", "{name} មិនត្រឹមត្រូវ៖ {reason}។"],
  badTime: [
    "{name} is not a valid time. Use Unix seconds or an ISO 8601 date such as 2030-01-01T00:00:00Z.",
    "{name} មិនមែនជាពេលវេលាត្រឹមត្រូវទេ។ ប្រើវិនាទី Unix ឬកាលបរិច្ឆេទ ISO 8601 ដូចជា 2030-01-01T00:00:00Z។",
  ],
  unsupported: ["{what} is not supported in this browser.", "កម្មវិធីរុករកនេះមិនគាំទ្រ {what} ទេ។"],
  cryptoFailed: ["The cryptographic operation failed: {reason}", "ប្រតិបត្តិការគ្រីបតូក្រាហ្វីបរាជ័យ៖ {reason}"],
} as const satisfies Record<string, Pair>;

export const failErr = (key: keyof typeof ERR, vars?: Vars, code = "INVALID_INPUT"): never => fail(code, ERR[key], vars);

/** A short, safe reason string from any thrown value (never includes input echo beyond the library message). */
export function reasonOf(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  return m.length > 200 ? m.slice(0, 200) + "..." : m;
}
