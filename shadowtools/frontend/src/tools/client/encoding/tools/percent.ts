/* Percent-encoding core (RFC 3986): encoder with pluggable safe sets and charsets, and a decoder that reports every problem. */
import { fail, type Pair } from "../core/errors";
import { assertWellFormed, hex4 } from "./enc-common";

export const CHARSETS = ["utf-8", "iso-8859-1", "ascii", "utf-16le", "utf-16be"] as const;
export type Charset = (typeof CHARSETS)[number];

export const ALNUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
export const UNRESERVED = ALNUM + "-._~";
export const GEN_DELIMS = ":/?#[]@";
export const SUB_DELIMS = "!$&'()*+,;=";
/** encodeURI leaves these (besides alphanumerics) alone; encodeURIComponent leaves the last group only. */
export const ECMA_MARKS = "-_.!~*'()";
export const ECMA_URI_RESERVED = ";/?:@&=+$,#";

export const setOf = (chars: string): Set<number> => new Set(Array.from(chars, (c) => c.charCodeAt(0)));

const hexU = "0123456789ABCDEF";
const hexL = "0123456789abcdef";

/** Bytes of one code point in a charset (throws a friendly error when it cannot be represented). */
export function charBytes(cp: number, cs: Charset): number[] {
  switch (cs) {
    case "utf-8": {
      if (cp < 0x80) return [cp];
      if (cp < 0x800) return [0xc0 | (cp >> 6), 0x80 | (cp & 63)];
      if (cp < 0x10000) return [0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)];
      return [0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)];
    }
    case "iso-8859-1":
    case "ascii": {
      const max = cs === "ascii" ? 0x7f : 0xff;
      if (cp > max)
        return fail(
          "NOT_REPRESENTABLE",
          ["The character U+{code} cannot be written in {charset}.", "តួអក្សរ U+{code} មិនអាចសរសេរក្នុង {charset} បានទេ។"],
          { code: hex4(cp), charset: cs },
        );
      return [cp];
    }
    default: {
      const units = cp > 0xffff ? [0xd800 + ((cp - 0x10000) >> 10), 0xdc00 + ((cp - 0x10000) & 0x3ff)] : [cp];
      return units.flatMap((u) => (cs === "utf-16le" ? [u & 255, u >> 8] : [u >> 8, u & 255]));
    }
  }
}

export interface EncodeOpts {
  charset?: Charset;
  lower?: boolean;
  /** Write a space as "+" instead of %20. */
  plus?: boolean;
  /** Keep already valid %XX triplets as they are. */
  keepEscapes?: boolean;
}

const isHexCode = (c: number): boolean => (c >= 48 && c <= 57) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);

/** Percent-encodes text: ASCII characters in `keep` stay literal, everything else becomes %XX bytes of the charset. */
export function percentEncode(text: string, keep: ReadonlySet<number>, o: EncodeOpts = {}): { text: string; escapes: number } {
  assertWellFormed(text);
  const cs = o.charset ?? "utf-8";
  const digits = o.lower ? hexL : hexU;
  const out: string[] = [];
  let escapes = 0;
  for (let i = 0; i < text.length;) {
    const cp = text.codePointAt(i)!;
    const width = cp > 0xffff ? 2 : 1;
    if (cp < 128 && keep.has(cp)) out.push(text[i]);
    else if (cp === 32 && o.plus) out.push("+");
    else if (cp === 37 && o.keepEscapes && isHexCode(text.charCodeAt(i + 1)) && isHexCode(text.charCodeAt(i + 2))) out.push("%");
    else {
      for (const b of charBytes(cp, cs)) out.push("%" + digits[b >> 4] + digits[b & 15]);
      escapes++;
    }
    i += width;
  }
  return { text: out.join(""), escapes };
}

export interface Issue {
  pos: number;
  kind: "malformed" | "invalid-utf8" | "bad-bytes";
  escape: string;
}

export interface DecodeOpts {
  charset?: Charset;
  plus?: boolean;
  /** ASCII characters whose escapes stay encoded (decodeURI keeps ";/?:@&=+$,#"). */
  keep?: string;
}

const hv = (c: number): number => (c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1);
const escByte = (t: string, i: number): number => {
  if (t.charCodeAt(i) !== 37) return -1;
  const a = hv(t.charCodeAt(i + 1));
  const b = hv(t.charCodeAt(i + 2));
  return a < 0 || b < 0 ? -1 : a * 16 + b;
};
const strictUtf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const MAX_ISSUES = 200;

/** Decodes %XX escapes. Malformed escapes stay literal in the result and are reported in `issues`. */
export function percentDecode(text: string, o: DecodeOpts = {}): { text: string; issues: Issue[]; escapes: number } {
  const cs = o.charset ?? "utf-8";
  const keep = o.keep ?? "";
  const out: string[] = [];
  const issues: Issue[] = [];
  let escapes = 0;
  const flag = (kind: Issue["kind"], i: number, len: number): void => {
    if (issues.length < MAX_ISSUES) issues.push({ pos: i + 1, kind, escape: text.slice(i, i + len) });
  };
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch !== "%") {
      out.push(ch === "+" && o.plus ? " " : ch);
      i++;
      continue;
    }
    const b = escByte(text, i);
    if (b < 0) {
      flag("malformed", i, Math.min(3, text.length - i));
      out.push("%");
      i++;
      continue;
    }
    if (cs === "utf-8") {
      if (b < 0x80) {
        out.push(keep.includes(String.fromCharCode(b)) ? text.slice(i, i + 3) : String.fromCharCode(b));
        escapes++;
        i += 3;
        continue;
      }
      const n = b >= 0xc2 && b <= 0xdf ? 2 : b >= 0xe0 && b <= 0xef ? 3 : b >= 0xf0 && b <= 0xf4 ? 4 : 0;
      const bytes = [b];
      for (let k = 1; k < n; k++) {
        const c = escByte(text, i + 3 * k);
        if (c < 0 || (c & 0xc0) !== 0x80) break;
        bytes.push(c);
      }
      let decoded = "";
      if (n && bytes.length === n) {
        try {
          decoded = strictUtf8.decode(Uint8Array.from(bytes));
        } catch {
          decoded = "";
        }
      }
      if (!decoded) {
        flag("invalid-utf8", i, 3 * Math.max(1, bytes.length));
        out.push(text.slice(i, i + 3));
        i += 3;
      } else {
        out.push(decoded);
        escapes += n;
        i += 3 * n;
      }
      continue;
    }
    const run: number[] = [];
    const start = i;
    for (let c = escByte(text, i); c >= 0; c = escByte(text, i)) {
      run.push(c);
      i += 3;
    }
    escapes += run.length;
    if (cs === "iso-8859-1" || cs === "ascii") {
      for (const c of run) {
        if (cs === "ascii" && c > 127) flag("bad-bytes", start, 3);
        out.push(cs === "ascii" && c > 127 ? "%" + hexU[c >> 4] + hexU[c & 15] : String.fromCharCode(c));
      }
    } else {
      try {
        out.push(new TextDecoder(cs, { fatal: true, ignoreBOM: true }).decode(Uint8Array.from(run)));
      } catch {
        flag("bad-bytes", start, i - start);
        out.push(text.slice(start, i));
      }
    }
  }
  return { text: out.join(""), issues, escapes };
}

const ISSUE_MSG: Record<Issue["kind"], Pair> = {
  malformed: [
    'Malformed percent escape "{escape}" at position {pos} (expected % followed by two hex digits).',
    'escape ភាគរយមិនត្រឹមត្រូវ "{escape}" នៅទីតាំង {pos} (ត្រូវការ % តាមដោយខ្ទង់ hex ពីរ)។',
  ],
  "invalid-utf8": [
    'The escape sequence "{escape}" at position {pos} is not valid UTF-8.',
    'លំដាប់ escape "{escape}" នៅទីតាំង {pos} មិនមែនជា UTF-8 ត្រឹមត្រូវទេ។',
  ],
  "bad-bytes": [
    'The bytes "{escape}" at position {pos} cannot be decoded in the chosen charset.',
    'បៃ "{escape}" នៅទីតាំង {pos} មិនអាចឌីកូដតាមសំណុំតួអក្សរដែលបានជ្រើសបានទេ។',
  ],
};

export const issueMessage = (i: Issue): Pair => ISSUE_MSG[i.kind];

/** Like percentDecode but throws a friendly error for the first problem (the ECMAScript URIError case). */
export function percentDecodeStrict(text: string, o: DecodeOpts = {}): { text: string; escapes: number } {
  const r = percentDecode(text, o);
  if (r.issues.length) {
    const i = r.issues[0];
    fail(`BAD_PERCENT_${i.kind.toUpperCase().replace("-", "_")}`, ISSUE_MSG[i.kind], { escape: i.escape, pos: i.pos });
  }
  return r;
}

/** Strict or lenient decode in one call, always returning the problem count. */
export function decodeWith(text: string, strict: boolean, o: DecodeOpts = {}): { text: string; escapes: number; problems: number } {
  if (strict) return { ...percentDecodeStrict(text, o), problems: 0 };
  const r = percentDecode(text, o);
  return { text: r.text, escapes: r.escapes, problems: r.issues.length };
}
