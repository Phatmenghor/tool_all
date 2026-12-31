/* Helpers shared by the Unicode, UTF and character-set tool files. */
import type { Opts } from "../../shared/opts";
import { checkBytes } from "../core/bytes";
import { fail, type Pair } from "../core/errors";
import { formatBytes, parseBytes, type ByteFormat } from "../core/io";
import { sel, type EncOption } from "../core/spec";
import { categoryOf, invisibleInfo } from "../core/unicode-props";

export const MODE_OPT: EncOption = sel("mode", ["encode", "decode"], "encode");

export const BYTE_FORMATS_OUT = ["hex", "binary", "base64", "decimal", "octal"] as const;

export const bytesFormatOpt = (name: string, def: string, desc: Pair): EncOption => sel(name, BYTE_FORMATS_OUT, def, desc);

export const separatorOpt = (): EncOption =>
  sel("separator", ["space", "none", "comma", "colon"], "space", [
    "Separator between bytes or tokens in the output (ignored for Base64).",
    "សញ្ញាខណ្ឌរវាងបៃ ឬតូខឹនក្នុងលទ្ធផល (មិនប្រើសម្រាប់ Base64)។",
  ]);

const SEPS: Record<string, string> = { space: " ", none: "", comma: ",", colon: ":" };
export const sepOf = (opts: Opts): string => SEPS[opts.choice("separator", ["space", "none", "comma", "colon"] as const, "space")];

export const upperOpt = (def = true): EncOption => ({
  name: "uppercase",
  type: "boolean",
  default: def,
  desc: ["Write hexadecimal digits in uppercase.", "សរសេរខ្ទង់គោលដប់ប្រាំមួយជាអក្សរធំ។"],
});

/** Reads bytes from the user's text in the chosen format (hex, binary, Base64 ...). */
export function readBytes(text: string, format: string): Uint8Array {
  const bytes = parseBytes(text.trim(), format as ByteFormat);
  checkBytes(bytes.length);
  return bytes;
}

/** Formats bytes for display; Base64 ignores the separator. */
export function writeBytes(bytes: Uint8Array, format: string, opts: Opts): string {
  const sep = sepOf(opts);
  return formatBytes(bytes, format as ByteFormat, { sep: sep === "" ? "none" : sep, upper: opts.bool("uppercase", true) });
}

export const hexCp = (cp: number, min = 4): string => cp.toString(16).toUpperCase().padStart(min, "0");
export const uplus = (cp: number): string => `U+${hexCp(cp)}`;

/** A safe printable stand-in for a code point (control pictures for controls, a dotted circle before combining marks). */
export function displayChar(cp: number): string {
  if (cp < 0x20) return String.fromCodePoint(0x2400 + cp);
  if (cp === 0x7f) return "\u2421";
  if (cp === 0x20) return "\u2420";
  if (cp >= 0xd800 && cp <= 0xdfff) return "\uFFFD";
  if (invisibleInfo(cp, true)) return "\u00B7";
  const cat = categoryOf(cp);
  if (cat === "Mn" || cat === "Me" || cat === "Mc") return `\u25CC${String.fromCodePoint(cp)}`;
  if (cat === "Cn" || cat === "Co") return "\u00B7";
  return String.fromCodePoint(cp);
}

/** Splits a list of tokens separated by whitespace, commas or semicolons. */
export const tokens = (text: string): string[] => text.split(/[\s,;]+/).filter(Boolean);

export function badToken(token: string, why: string, index: number): never {
  return fail("BAD_TOKEN", ["Invalid value {token} (item {n}): {why}.", "តម្លៃមិនត្រឹមត្រូវ {token} (ធាតុទី {n})៖ {why}។"], {
    token: JSON.stringify(token),
    n: index + 1,
    why,
  });
}

export const MAX_ROWS = 2000;

/** Lone-surrogate-safe code point list. */
export const cpsOf = (s: string): number[] => Array.from(s, (c) => c.codePointAt(0)!);

export const countUtf8 = (cp: number): number => (cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4);
