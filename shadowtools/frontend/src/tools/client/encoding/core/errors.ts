/* Bilingual engine errors: every message is authored as an EN + KH pair next to the code that raises it. */
import { ClientToolError } from "../../shared/report";

export type Pair = readonly [en: string, kh: string];

/** True when the page shows Khmer (the root layout sets <html lang="km">). */
export function isKhmer(): boolean {
  return typeof document !== "undefined" && document.documentElement.lang === "km";
}

/** Picks the page language of a pair. */
export const pick = (pair: Pair): string => (isKhmer() ? pair[1] : pair[0]);

/** Fills `{name}` placeholders. */
export function fmt(template: string, vars?: Record<string, string | number | bigint | boolean | null | undefined>): string {
  return vars ? template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? "")) : template;
}

/** A user-facing problem with the input, in the page language: `fail("INVALID_INPUT", ["Bad {x}", "..."], { x })`. */
export function fail(code: string, message: Pair, vars?: Record<string, string | number | bigint | boolean | null | undefined>): never {
  throw new ClientToolError(code, fmt(pick(message), vars));
}

/** Frequently used errors. */
export const ERR = {
  empty: ["Enter some input first.", "សូមបញ្ចូលទិន្នន័យជាមុនសិន។"],
  tooLarge: ["The input is larger than the safe limit of {limit}.", "ទិន្នន័យធំជាងដែនកំណត់សុវត្ថិភាព {limit}។"],
  badChar: ["Invalid character {char} at position {pos}.", "តួអក្សរមិនត្រឹមត្រូវ {char} នៅទីតាំង {pos}។"],
  badLength: ["Invalid length: {detail}.", "ប្រវែងមិនត្រឹមត្រូវ៖ {detail}។"],
  badPadding: ["Invalid padding.", "ការបំពេញ (padding) មិនត្រឹមត្រូវ។"],
  badInput: ["Invalid input: {detail}.", "ទិន្នន័យមិនត្រឹមត្រូវ៖ {detail}។"],
  notUtf8: [
    "The bytes are not valid UTF-8 text. Choose another output format or character set.",
    "បៃទាំងនេះមិនមែនជាអត្ថបទ UTF-8 ត្រឹមត្រូវទេ។ សូមជ្រើសទម្រង់លទ្ធផល ឬសំណុំតួអក្សរផ្សេង។",
  ],
  unsupported: ["{what} is not supported in this browser.", "កម្មវិធីរុករកនេះមិនគាំទ្រ {what} ទេ។"],
  notRepresentable: ["The character {char} cannot be written in {charset}.", "តួអក្សរ {char} មិនអាចសរសេរក្នុង {charset} បានទេ។"],
  fileMissing: ["Choose a file first.", "សូមជ្រើសឯកសារជាមុនសិន។"],
} as const satisfies Record<string, Pair>;
