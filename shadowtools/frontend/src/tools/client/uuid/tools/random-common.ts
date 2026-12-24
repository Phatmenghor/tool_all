/* Shared options and the list builder used by the random ID tools. */
import type { Opts } from "../../shared/opts";
import { randomInt, randomString } from "../core/bytes";
import { LIMITS, fail } from "../core/errors";
import { ALPHABETS, collisionChance, groupText, makeList, parseAlphabet, plain, round1, type AlphabetName } from "../core/random";
import { out, sel, type IdOption, type Pair } from "../core/spec";

/** Honest tail added to every random tool's limit text. */
export const RANDOM_TAIL: Pair = [
  "The result is random, not guaranteed unique: the chance of a repeat is tiny for long values but never zero, and these are generated values, not officially assigned identifiers.",
  "លទ្ធផលជាតម្លៃចៃដន្យ មិនធានាភាពមិនស្ទួនទេ៖ ឱកាសស្ទួនតូចណាស់សម្រាប់តម្លៃវែង ប៉ុន្តែមិនមែនសូន្យទេ ហើយនេះជាតម្លៃដែលបង្កើតឡើង មិនមែនលេខសម្គាល់ដែលត្រូវបានចេញផ្លូវការទេ។",
];
export const limit = (en: string, kh: string): Pair => [`${en} ${RANDOM_TAIL[0]}`, `${kh} ${RANDOM_TAIL[1]}`];

export const lengthOpt = (def: number, max: number = LIMITS.maxLine): IdOption => ({
  name: "length",
  type: "number",
  default: def,
  min: 1,
  max,
});
export const uniqueOpt: IdOption = {
  name: "unique",
  type: "boolean",
  default: false,
  desc: [
    "Redraw repeats so the list has no duplicates (refused when the ID space is smaller than twice the count).",
    "ចាប់ផ្តើមបង្កើតឡើងវិញពេលស្ទួន ដើម្បីកុំឱ្យបញ្ជីមានតម្លៃស្ទួន (បដិសេធពេលចន្លោះលេខសម្គាល់តូចជាងពីរដងនៃចំនួន)។",
  ],
};
export const groupOpt: IdOption = {
  name: "groupSize",
  type: "number",
  default: 0,
  min: 0,
  max: 256,
  desc: [
    "Insert the separator after every this many characters (0 keeps the value in one piece).",
    "ដាក់សញ្ញាខណ្ឌបន្ទាប់ពីតួអក្សរគ្រប់ចំនួននេះ (0 រក្សាតម្លៃជាបំណែកតែមួយ)។",
  ],
};
export const sepOpt = (def = "-"): IdOption => ({ name: "separator", type: "text", default: def });
export const prefixOpt = (def = ""): IdOption => ({ name: "prefix", type: "text", default: def });
export const suffixOpt = (def = ""): IdOption => ({ name: "suffix", type: "text", default: def });
export const charsetOpt = (values: readonly AlphabetName[], def: AlphabetName): IdOption => ({
  ...sel("charset", values, def),
  desc: ["Named character set the ID is drawn from.", "សំណុំតួអក្សរដែលមានឈ្មោះ ដែលលេខសម្គាល់ត្រូវបានជ្រើសចេញពី។"],
});
export const caseOpt = (values: readonly string[], def: string): IdOption => ({
  ...sel("case", values, def),
  desc: ["Letter case of the result (mixed uses both).", "ទម្រង់អក្សរធំតូចនៃលទ្ធផល (mixed ប្រើទាំងពីរ)។"],
});

export const charsetOf = (o: Opts, values: readonly AlphabetName[], def: AlphabetName): string =>
  ALPHABETS[o.choice("charset", values, def)];

export interface EmitConfig {
  alphabet: string;
  defLen: number;
  /** Default of the `unique` option when the user does not set it. */
  unique?: boolean;
  /** Defaults of the prefix, suffix and separator options (must match the option defaults). */
  prefix?: string;
  suffix?: string;
  sep?: string;
  /** Variable length: defaults for minLength and maxLength. */
  range?: [number, number];
  body?: (length: number) => string;
  bits?: (length: number) => number;
}

const csvCell = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** Builds the list, applies prefix/suffix/grouping and formats it as lines, CSV or JSON. */
export async function emit(o: Opts, c: EmitConfig) {
  const chars = parseAlphabet(c.alphabet);
  let lo: number;
  let hi: number;
  if (c.range) {
    lo = o.int("minLength", c.range[0], 1, LIMITS.maxLine);
    hi = o.int("maxLength", c.range[1], 1, LIMITS.maxLine);
    if (hi < lo) fail("invalidRange");
  } else lo = hi = o.int("length", c.defLen, 1, LIMITS.maxLine);
  const count = o.int("count", 1, 1, LIMITS.maxItems);
  const group = o.int("groupSize", 0, 0, 256);
  const sep = plain(o.str("separator", c.sep ?? "-"), 16);
  const prefix = plain(o.str("prefix", c.prefix ?? ""), 100);
  const suffix = plain(o.str("suffix", c.suffix ?? ""), 100);
  const body = c.body ?? ((n: number) => randomString(c.alphabet, n));
  const bitsOf = c.bits ?? ((n: number) => n * Math.log2(chars.length));
  const bits = bitsOf(lo);
  const list = await makeList(count, () => prefix + groupText(body(lo === hi ? lo : lo + randomInt(hi - lo + 1)), group, sep) + suffix, {
    unique: o.bool("unique", c.unique ?? false),
    bits,
    perItem: hi + (group ? Math.ceil(hi / group) * sep.length : 0) + prefix.length + suffix.length,
  });
  return result(o, list, {
    count,
    length: lo === hi ? lo : `${lo}-${hi}`,
    alphabetSize: chars.length,
    entropyBits: round1(bits),
    collisionChance: collisionChance(count, bits),
  });
}

/** Formats a finished list as lines, CSV or JSON according to the `format` option. */
export function result(o: Opts, list: string[], meta: Record<string, unknown>) {
  const format = o.choice("format", ["lines", "csv", "json"], "lines");
  if (format === "json") return out(JSON.stringify(list, null, 2), "ids.json", meta, "application/json");
  if (format === "csv") return out(["id", ...list.map(csvCell)].join("\n"), "ids.csv", meta, "text/csv");
  return out(list.join("\n"), "ids.txt", meta);
}
