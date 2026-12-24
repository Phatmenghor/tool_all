/* Shared pieces of the string-escape engines: mixed text/byte builder, hex readers and the common error. */
import { bytesToLatin1 } from "./bytes";
import { fail } from "./errors";

export const hx = (n: number, w = 2): string => n.toString(16).toUpperCase().padStart(w, "0");
export const oct3 = (n: number): string => n.toString(8).padStart(3, "0");
export const cpOf = (ch: string): number => ch.codePointAt(0)!;
export const isLone = (cp: number): boolean => cp >= 0xd800 && cp <= 0xdfff;
export const chars = (s: string): string[] => Array.from(s);

/** UTF-16 code units of a code point. */
export const units = (cp: number): number[] => (cp > 0xffff ? [0xd800 + ((cp - 0x10000) >> 10), 0xdc00 + ((cp - 0x10000) & 0x3ff)] : [cp]);
export const uUnits = (cp: number): string =>
  units(cp)
    .map((u) => `\\u${hx(u, 4)}`)
    .join("");

/** Builds a string out of text pieces and raw bytes (UTF-8 sequences written as byte escapes are merged and decoded). */
export class Out {
  private parts: (string | number)[] = [];
  invalidUtf8 = false;
  text(s: string): void {
    this.parts.push(s);
  }
  byte(b: number): void {
    this.parts.push(b);
  }
  cp(c: number): void {
    this.parts.push(String.fromCodePoint(c));
  }
  done(): string {
    let out = "";
    let run: number[] = [];
    const flush = () => {
      if (!run.length) return;
      const b = Uint8Array.from(run);
      try {
        out += new TextDecoder("utf-8", { fatal: true }).decode(b);
      } catch {
        this.invalidUtf8 = true;
        out += bytesToLatin1(b);
      }
      run = [];
    };
    for (const p of this.parts) {
      if (typeof p === "number") run.push(p);
      else {
        flush();
        out += p;
      }
    }
    flush();
    return out;
  }
}

export const badEscape = (lang: string, seq: string, pos: number, why = ""): never =>
  fail("BAD_ESCAPE", ["Invalid {lang} escape {seq} at position {pos}{why}.", "escape {lang} មិនត្រឹមត្រូវ {seq} នៅទីតាំង {pos}{why}។"], {
    lang,
    seq,
    pos: pos + 1,
    why: why ? `: ${why}` : "",
  });

/** Reads between `min` and `max` hex digits at s[i]; returns [value, length] or null. */
export function readHex(s: string, i: number, min: number, max: number): [number, number] | null {
  let j = i;
  while (j < s.length && j - i < max && /[0-9a-fA-F]/.test(s[j])) j++;
  return j - i >= min ? [parseInt(s.slice(i, j), 16), j - i] : null;
}

export type Handler = (s: string, i: number, out: Out) => number;

/** Walks a string, copying text and delegating each backslash escape (index after the backslash) to the handler. */
export function unescapeBackslash(s: string, handler: Handler, lang: string): Out {
  const out = new Out();
  let i = 0;
  let from = 0;
  while (i < s.length) {
    if (s[i] !== "\\") {
      i++;
      continue;
    }
    if (i > from) out.text(s.slice(from, i));
    if (i + 1 >= s.length) badEscape(lang, "\\", i, "the string ends with a backslash");
    i = handler(s, i + 1, out);
    from = i;
  }
  if (from < s.length) out.text(s.slice(from));
  return out;
}

/** Strips one pair of surrounding quotes when the inside has no unescaped quote. */
export function stripQuotes(s: string, q: string): string {
  if (s.length < 2 || s[0] !== q || s[s.length - 1] !== q) return s;
  const inner = s.slice(1, -1);
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] === "\\") i++;
    else if (inner[i] === q) return s;
  }
  return inner;
}

/** Removes the first matching pair of surrounding quotes (after trimming); otherwise returns the input untouched. */
export function unquote(s: string, quotes: readonly string[]): string {
  const t = s.trim();
  for (const qc of quotes) {
    const r = stripQuotes(t, qc);
    if (r !== t) return r;
  }
  return s;
}

export function checkUnicode(lang: string, cp: number, at: number, seq: string): void {
  if (cp > 0x10ffff) badEscape(lang, seq, at, "code point above U+10FFFF");
}
