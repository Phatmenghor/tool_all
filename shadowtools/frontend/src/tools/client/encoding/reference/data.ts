/* Reference data model: sections of typed entries (term, English, Khmer, example, extra) and small parsers. */
import type { Pair } from "../core/errors";

export interface Entry {
  term: string;
  en: string;
  kh: string;
  example: string;
  extra: string;
}

export interface Section {
  id: string;
  title: Pair;
  entries: Entry[];
}

/** Builds one entry. */
export const e = (term: string, en: string, kh: string, example = "", extra = ""): Entry => ({ term, en, kh, example, extra });

/** Parses lines of `term|English|Khmer|example|extra` (the last two are optional); blank lines are ignored. */
export function table(lines: string): Entry[] {
  return lines
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [term, en, kh = "", example = "", extra = ""] = l.split("|");
      return e(term.trim(), en.trim(), kh.trim(), example.trim(), extra.trim());
    });
}

export const sec = (id: string, en: string, kh: string, entries: Entry[]): Section => ({ id, title: [en, kh], entries });

export const hex2 = (n: number): string => n.toString(16).toUpperCase().padStart(2, "0");
export const cpHex = (c: number): string => `U+${c.toString(16).toUpperCase().padStart(4, "0")}`;
const utf8enc = new TextEncoder();
export const utf8Hex = (s: string): string => Array.from(utf8enc.encode(s), hex2).join(" ");
