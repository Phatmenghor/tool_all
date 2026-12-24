/* Helpers shared by the number and byte conversion tools: strict charsets, separators and byte token parsing. */
import { LIMITS, checkBytes, utf8 } from "../core/bytes";
import { ERR, fail } from "../core/errors";
import { ClientToolError } from "../../shared/report";
import { sel, type EncOption } from "../core/spec";

export const CHARSETS = ["utf8", "ascii", "latin1", "utf16le", "utf16be"] as const;
export type Charset = (typeof CHARSETS)[number];

export const charsetOpt = (def: Charset = "utf8"): EncOption =>
  sel("charset", CHARSETS, def, [
    "Character set used to turn text into bytes and back. ascii and latin1 are strict: characters outside the set are an error.",
    "សំណុំតួអក្សរសម្រាប់បម្លែងអត្ថបទទៅបៃ និងត្រឡប់វិញ។ ascii និង latin1 តឹងរ៉ឹង៖ តួអក្សរក្រៅសំណុំនឹងមានកំហុស។",
  ]);

function hasLoneSurrogate(s: string): number {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) i++;
      else return i;
    } else if (c >= 0xdc00 && c <= 0xdfff) return i;
  }
  return -1;
}

/** Encodes text in a charset, refusing unrepresentable characters and lone surrogates (no silent replacement). */
export function encodeText(text: string, charset: Charset): Uint8Array {
  const lone = hasLoneSurrogate(text);
  if (lone >= 0) {
    fail(
      "LONE_SURROGATE",
      [
        "The text has an unpaired surrogate at position {pos}, which no character set can encode.",
        "អត្ថបទមាន surrogate មិនមានគូ នៅទីតាំង {pos} ដែលមិនអាចអ៊ិនកូដបាន។",
      ],
      { pos: lone + 1 },
    );
  }
  if (charset === "utf8") {
    checkBytes(text.length * 3, LIMITS.inputBytes * 3);
    return utf8(text);
  }
  if (charset === "ascii" || charset === "latin1") {
    const max = charset === "ascii" ? 0x7f : 0xff;
    const out = new Uint8Array(text.length);
    let n = 0;
    for (const ch of text) {
      const cp = ch.codePointAt(0)!;
      if (cp > max)
        fail("NOT_REPRESENTABLE", ERR.notRepresentable, {
          char: JSON.stringify(ch),
          charset: charset === "ascii" ? "ASCII" : "ISO-8859-1",
        });
      out[n++] = cp;
    }
    return out.slice(0, n);
  }
  const le = charset === "utf16le";
  const out = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    out[2 * i + (le ? 0 : 1)] = c & 255;
    out[2 * i + (le ? 1 : 0)] = c >> 8;
  }
  return out;
}

/** Decodes bytes strictly (invalid sequences are an error unless `lossy`). */
export function decodeBytes(bytes: Uint8Array, charset: Charset, lossy = false): string {
  if (charset === "ascii") {
    const bad = bytes.findIndex((b) => b > 0x7f);
    if (bad >= 0)
      fail(
        "NOT_ASCII",
        [
          "Byte {byte} at position {pos} is not ASCII (above 127). Choose another character set.",
          "បៃ {byte} នៅទីតាំង {pos} មិនមែន ASCII ទេ (លើស 127)។ សូមជ្រើសសំណុំតួអក្សរផ្សេង។",
        ],
        { byte: bytes[bad], pos: bad + 1 },
      );
  }
  if (charset === "latin1" || charset === "ascii") {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x4000) s += String.fromCharCode(...bytes.subarray(i, i + 0x4000));
    return s;
  }
  const label = charset === "utf8" ? "utf-8" : charset === "utf16le" ? "utf-16le" : "utf-16be";
  if (charset !== "utf8" && bytes.length % 2) {
    fail("BAD_UTF16", ["UTF-16 needs an even number of bytes (got {n}).", "UTF-16 ត្រូវការចំនួនបៃគូ (ទទួលបាន {n})។"], { n: bytes.length });
  }
  try {
    return new TextDecoder(label, { fatal: !lossy, ignoreBOM: true }).decode(bytes);
  } catch {
    return fail(
      "NOT_TEXT",
      [
        "The bytes are not valid {charset} text. Choose another character set or enable lossy decoding.",
        "បៃទាំងនេះមិនមែនជាអត្ថបទ {charset} ត្រឹមត្រូវទេ។ សូមជ្រើសសំណុំតួអក្សរផ្សេង។",
      ],
      { charset: label.toUpperCase() },
    );
  }
}

export const SEPARATORS = {
  space: " ",
  comma: ",",
  "comma-space": ", ",
  semicolon: ";",
  newline: "\n",
  tab: "\t",
  colon: ":",
  dash: "-",
  none: "",
} as const;
export type SeparatorName = keyof typeof SEPARATORS;
export const SEP_NAMES = Object.keys(SEPARATORS) as SeparatorName[];

export const sepOpt = (def: SeparatorName = "space"): EncOption =>
  sel("separator", SEP_NAMES, def, ["Text placed between the output groups.", "អត្ថបទដែលដាក់រវាងក្រុមលទ្ធផល។"]);

export interface ByteToken {
  text: string;
  index: number;
}

/** Splits text into tokens separated by whitespace, commas, semicolons or colons. */
export function tokens(text: string): ByteToken[] {
  const out: ByteToken[] = [];
  for (const t of text.split(/[\s,;:]+/)) if (t) out.push({ text: t, index: out.length + 1 });
  return out;
}

const badGroup = (tok: ByteToken, why: string): never =>
  fail("BAD_GROUP", ['Group {n} "{tok}" is not valid: {why}.', 'ក្រុមទី {n} "{tok}" មិនត្រឹមត្រូវ៖ {why}។'], {
    n: tok.index,
    tok: tok.text.slice(0, 40),
    why,
  });

export interface RadixSpec {
  radix: 2 | 8 | 10 | 16;
  /** Digits that make up exactly one byte when a token is longer than one byte (0 = decimal, must be separated). */
  width: number;
  prefix: RegExp;
  name: string;
}

export const SPECS: Record<"binary" | "octal" | "decimal" | "hex", RadixSpec> = {
  binary: { radix: 2, width: 8, prefix: /^0b/i, name: "binary" },
  octal: { radix: 8, width: 3, prefix: /^0o|^\\/i, name: "octal" },
  decimal: { radix: 10, width: 0, prefix: /^$/, name: "decimal" },
  hex: { radix: 16, width: 2, prefix: /^0x|^\\x|^#/i, name: "hexadecimal" },
};

const DIGIT_RE: Record<number, RegExp> = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^[0-9]+$/, 16: /^[0-9a-fA-F]+$/ };

/** Parses byte tokens in one radix. A token longer than one byte must be a whole number of bytes (e.g. 01001000 01101001). */
export function parseByteTokens(text: string, kind: keyof typeof SPECS): Uint8Array {
  const spec = SPECS[kind];
  const source = kind === "hex" ? text.replace(/\\x/gi, " ") : kind === "octal" ? text.replace(/\\/g, " ") : text;
  const toks = tokens(source);
  if (toks.length === 0) fail("EMPTY_INPUT", ERR.empty);
  const out: number[] = [];
  const cap = LIMITS.inputBytes;
  for (const tok of toks) {
    let d = tok.text.replace(spec.prefix, "");
    if (kind === "binary" || kind === "hex") d = d.replace(/_/g, "");
    if (d === "") badGroup(tok, "no digits");
    const bad = d.search(/[^0-9a-zA-Z]/);
    if (bad >= 0) badGroup(tok, `character ${JSON.stringify(d[bad])} is not a ${spec.name} digit`);
    if (!DIGIT_RE[spec.radix].test(d)) {
      const at = Array.from(d).findIndex((c) => !DIGIT_RE[spec.radix].test(c));
      badGroup(tok, `character ${JSON.stringify(d[at])} is not a ${spec.name} digit`);
    }
    if (spec.width === 0) {
      if (d.length > 3) badGroup(tok, "a decimal byte has at most 3 digits, separate the numbers with spaces or commas");
      const v = parseInt(d, 10);
      if (v > 255) badGroup(tok, `${v} is greater than 255`);
      out.push(v);
    } else if (d.length <= spec.width && (kind !== "hex" || d.length === 2)) {
      const v = parseInt(d, spec.radix);
      if (v > 255) badGroup(tok, `${v} is greater than 255 (0xFF)`);
      out.push(v);
    } else if (kind === "hex" && d.length % 2) badGroup(tok, "hexadecimal bytes need two digits each, so the digit count must be even");
    else if (d.length % spec.width)
      badGroup(tok, `a group must be a whole number of bytes (${spec.width} digits each), it has ${d.length} digits`);
    else {
      for (let i = 0; i < d.length; i += spec.width) {
        const v = parseInt(d.slice(i, i + spec.width), spec.radix);
        if (v > 255) badGroup(tok, `${v} is greater than 255`);
        out.push(v);
      }
    }
    if (out.length > cap) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "8 MiB" });
  }
  return Uint8Array.from(out);
}

/** Runs `fn` for a numbered line and prefixes any friendly error with the line number. */
export function onLine<T>(n: number, total: number, fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (total > 1 && e instanceof ClientToolError) throw new ClientToolError(e.code, `Line ${n}: ${e.message}`);
    throw e;
  }
}

/** Non-empty lines of a multi-line input (capped). */
export function inputLines(text: string, max = 5000): string[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length === 0) fail("EMPTY_INPUT", ERR.empty);
  if (lines.length > max) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: `${max} lines` });
  return lines;
}
