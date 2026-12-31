/* Private legacy-charset helper of the analysis tools: single-character reverse lookup built lazily from TextDecoder. */
import type { Pair } from "../core/errors";

export interface Charset {
  id: string;
  label: string;
  title: Pair;
  /** Unicode transformation formats are computed, legacy charsets are looked up. */
  kind: "utf" | "single" | "double";
}

const t = (en: string, kh: string): Pair => [en, kh];
export const CHARSETS: readonly Charset[] = [
  { id: "ascii", label: "ascii", title: t("US-ASCII", "US-ASCII"), kind: "utf" },
  { id: "iso-8859-1", label: "iso-8859-1", title: t("ISO-8859-1 (Latin-1)", "ISO-8859-1 (Latin-1)"), kind: "utf" },
  { id: "windows-1252", label: "windows-1252", title: t("Windows-1252", "Windows-1252"), kind: "single" },
  { id: "windows-1251", label: "windows-1251", title: t("Windows-1251 (Cyrillic)", "Windows-1251 (ស៊ីរីលីក)"), kind: "single" },
  { id: "iso-8859-15", label: "iso-8859-15", title: t("ISO-8859-15 (Latin-9)", "ISO-8859-15 (Latin-9)"), kind: "single" },
  { id: "windows-874", label: "windows-874", title: t("Windows-874 / TIS-620 (Thai)", "Windows-874 / TIS-620 (ថៃ)"), kind: "single" },
  { id: "shift_jis", label: "shift_jis", title: t("Shift_JIS (Japanese)", "Shift_JIS (ជប៉ុន)"), kind: "double" },
  { id: "euc-jp", label: "euc-jp", title: t("EUC-JP (Japanese)", "EUC-JP (ជប៉ុន)"), kind: "double" },
  { id: "euc-kr", label: "euc-kr", title: t("EUC-KR (Korean)", "EUC-KR (កូរ៉េ)"), kind: "double" },
  { id: "gbk", label: "gbk", title: t("GBK (Simplified Chinese)", "GBK (ចិនសាមញ្ញ)"), kind: "double" },
  { id: "gb18030", label: "gb18030", title: t("GB18030 (Chinese)", "GB18030 (ចិន)"), kind: "double" },
  { id: "big5", label: "big5", title: t("Big5 (Traditional Chinese)", "Big5 (ចិនបុរាណ)"), kind: "double" },
  { id: "utf-8", label: "utf-8", title: t("UTF-8", "UTF-8"), kind: "utf" },
  { id: "utf-16le", label: "utf-16le", title: t("UTF-16LE", "UTF-16LE"), kind: "utf" },
  { id: "utf-16be", label: "utf-16be", title: t("UTF-16BE", "UTF-16BE"), kind: "utf" },
  { id: "utf-32", label: "utf-32", title: t("UTF-32", "UTF-32"), kind: "utf" },
];

const cache = new Map<string, Map<number, number[]>>();

function build(label: string, double: boolean): Map<number, number[]> {
  const map = new Map<number, number[]>();
  const dec = new TextDecoder(label);
  const put = (bytes: number[]) => {
    const s = dec.decode(Uint8Array.from(bytes));
    const cps = Array.from(s);
    if (cps.length !== 1) return;
    const cp = cps[0].codePointAt(0)!;
    if (cp === 0xfffd || map.has(cp)) return;
    map.set(cp, bytes);
  };
  for (let b = 0; b < 256; b++) put([b]);
  if (double) {
    for (let a = 0x81; a <= 0xfe; a++) for (let b = 0x40; b <= 0xfe; b++) put([a, b]);
  }
  return map;
}

function table(cs: Charset): Map<number, number[]> {
  let m = cache.get(cs.id);
  if (!m) {
    m = build(cs.label, cs.kind === "double");
    cache.set(cs.id, m);
  }
  return m;
}

/** Number of bytes of a code point in a charset, or null when it cannot be written. `bytes` is null for GB18030 four-byte forms. */
export function charBytes(cs: Charset, cp: number): { length: number; bytes: number[] | null } | null {
  const lone = cp >= 0xd800 && cp <= 0xdfff;
  switch (cs.id) {
    case "ascii":
      return cp < 128 ? { length: 1, bytes: [cp] } : null;
    case "iso-8859-1":
      return cp < 256 ? { length: 1, bytes: [cp] } : null;
    case "utf-8":
      return lone ? null : { length: cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4, bytes: null };
    case "utf-16le":
    case "utf-16be":
      return lone ? null : { length: cp > 0xffff ? 4 : 2, bytes: null };
    case "utf-32":
      return lone ? null : { length: 4, bytes: null };
    default: {
      if (lone) return null;
      const b = table(cs).get(cp);
      if (b) return { length: b.length, bytes: b };
      return cs.id === "gb18030" ? { length: 4, bytes: null } : null;
    }
  }
}

/** Encodes text to bytes with a legacy charset (null when a character cannot be written). */
export function encodeLegacy(cs: Charset, text: string): Uint8Array | null {
  const out: number[] = [];
  for (const ch of text) {
    const r = charBytes(cs, ch.codePointAt(0)!);
    if (!r?.bytes) return null;
    out.push(...r.bytes);
  }
  return Uint8Array.from(out);
}

export const findCharset = (id: string): Charset | undefined => CHARSETS.find((c) => c.id === id);
