/* Khmer for the few English words and sentences that the security engines put into their reports and that the result
 * views do not translate themselves (the dedicated views already translate headings, the attack names and time spans through
 * engineText). One table applied once to every engine result; keys, algorithm names, keys, codes and user data are never
 * touched, and English output is returned as it is. */
import { FileOut, TextOut } from "../../shared/report";

const STRENGTH_KH: Record<string, string> = {
  "very weak": "ខ្សោយខ្លាំង",
  weak: "ខ្សោយ",
  fair: "មធ្យម",
  strong: "រឹងមាំ",
  "very strong": "រឹងមាំខ្លាំង",
};

const WORDS_KH: Record<string, string> = {
  yes: "បាទ/ចាស",
  no: "ទេ",
  encrypted: "បានអ៊ិនគ្រីប",
  decrypted: "បានឌិគ្រីប",
  ...STRENGTH_KH,
};

const khActive = (): boolean => typeof document !== "undefined" && document.documentElement.lang === "km";

/** Khmer for one report string, or the same string when it is not one of the fixed engine words or sentences. */
export function secKhText(s: string): string {
  const word = WORDS_KH[s];
  if (word !== undefined) return word;
  let m = /^Current code (\d+)$/.exec(s);
  if (m) return `កូដបច្ចុប្បន្ន ${m[1]}`;
  m = /^(-?[\d.,]+) bits of entropy \(([a-z ]+)\)$/.exec(s);
  if (m && STRENGTH_KH[m[2]]) return `Entropy ${m[1]} ប៊ីត (${STRENGTH_KH[m[2]]})`;
  return s;
}

const SKIP_KEYS = new Set(["encryptedText", "decryptedText", "publicKey", "privateKey", "secret", "otpauthUri", "currentCode", "nextCode"]);

function walk(v: unknown): unknown {
  if (typeof v === "string") return secKhText(v);
  if (Array.isArray(v)) return v.map(walk);
  if (v && Object.getPrototypeOf(v) === Object.prototype) {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, SKIP_KEYS.has(k) ? x : walk(x)]));
  }
  return v;
}

/** The result in Khmer when the page shows Khmer, otherwise the result as it is. */
export function secKh<V>(r: V): V {
  if (!khActive()) return r;
  if (r instanceof FileOut) return (r.summary ? new FileOut(r.blob, r.filename, walk(r.summary) as never, r.batchItems) : r) as V;
  if (r instanceof TextOut) return r;
  return walk(r) as V;
}
