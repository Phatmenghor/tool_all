/* Unicode helpers for the homograph, confusable, hidden-character and IDN tools.
 * The confusable table is a curated subset of the Unicode confusables data (UTS #39), not the full table. */

export interface HiddenInfo {
  cp: number;
  name: string;
  kind: "zero-width" | "bidi" | "control" | "space" | "format" | "variation" | "tag" | "invisible-letter";
}

const HIDDEN_NAMES: Record<number, [string, HiddenInfo["kind"]]> = {
  0x00ad: ["SOFT HYPHEN", "format"],
  0x034f: ["COMBINING GRAPHEME JOINER", "invisible-letter"],
  0x061c: ["ARABIC LETTER MARK", "bidi"],
  0x115f: ["HANGUL CHOSEONG FILLER", "invisible-letter"],
  0x1160: ["HANGUL JUNGSEONG FILLER", "invisible-letter"],
  0x17b4: ["KHMER VOWEL INHERENT AQ", "invisible-letter"],
  0x17b5: ["KHMER VOWEL INHERENT AA", "invisible-letter"],
  0x180e: ["MONGOLIAN VOWEL SEPARATOR", "zero-width"],
  0x200b: ["ZERO WIDTH SPACE", "zero-width"],
  0x200c: ["ZERO WIDTH NON-JOINER", "zero-width"],
  0x200d: ["ZERO WIDTH JOINER", "zero-width"],
  0x200e: ["LEFT-TO-RIGHT MARK", "bidi"],
  0x200f: ["RIGHT-TO-LEFT MARK", "bidi"],
  0x202a: ["LEFT-TO-RIGHT EMBEDDING", "bidi"],
  0x202b: ["RIGHT-TO-LEFT EMBEDDING", "bidi"],
  0x202c: ["POP DIRECTIONAL FORMATTING", "bidi"],
  0x202d: ["LEFT-TO-RIGHT OVERRIDE", "bidi"],
  0x202e: ["RIGHT-TO-LEFT OVERRIDE", "bidi"],
  0x2060: ["WORD JOINER", "zero-width"],
  0x2061: ["FUNCTION APPLICATION", "invisible-letter"],
  0x2062: ["INVISIBLE TIMES", "invisible-letter"],
  0x2063: ["INVISIBLE SEPARATOR", "invisible-letter"],
  0x2064: ["INVISIBLE PLUS", "invisible-letter"],
  0x2066: ["LEFT-TO-RIGHT ISOLATE", "bidi"],
  0x2067: ["RIGHT-TO-LEFT ISOLATE", "bidi"],
  0x2068: ["FIRST STRONG ISOLATE", "bidi"],
  0x2069: ["POP DIRECTIONAL ISOLATE", "bidi"],
  0x3164: ["HANGUL FILLER", "invisible-letter"],
  0xfeff: ["ZERO WIDTH NO-BREAK SPACE (BOM)", "zero-width"],
  0xffa0: ["HALFWIDTH HANGUL FILLER", "invisible-letter"],
  0x00a0: ["NO-BREAK SPACE", "space"],
  0x202f: ["NARROW NO-BREAK SPACE", "space"],
  0x205f: ["MEDIUM MATHEMATICAL SPACE", "space"],
  0x3000: ["IDEOGRAPHIC SPACE", "space"],
  0x1680: ["OGHAM SPACE MARK", "space"],
};

export function hiddenInfo(cp: number): HiddenInfo | null {
  const n = HIDDEN_NAMES[cp];
  if (n) return { cp, name: n[0], kind: n[1] };
  if (cp >= 0x2000 && cp <= 0x200a) return { cp, name: "EN/EM/THIN SPACE VARIANT", kind: "space" };
  if (cp >= 0xfe00 && cp <= 0xfe0f) return { cp, name: `VARIATION SELECTOR-${cp - 0xfe00 + 1}`, kind: "variation" };
  if (cp >= 0xe0100 && cp <= 0xe01ef) return { cp, name: `VARIATION SELECTOR-${cp - 0xe0100 + 17}`, kind: "variation" };
  if (cp >= 0x180b && cp <= 0x180d) return { cp, name: "MONGOLIAN FREE VARIATION SELECTOR", kind: "variation" };
  if (cp === 0xe0001 || (cp >= 0xe0020 && cp <= 0xe007f)) return { cp, name: "TAG CHARACTER", kind: "tag" };
  if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f))
    return { cp, name: cp === 0x7f ? "DELETE" : cp === 0 ? "NUL" : "CONTROL CHARACTER", kind: "control" };
  return null;
}

export const hex4 = (cp: number): string => `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`;

export interface HiddenHit extends HiddenInfo {
  index: number;
}

/** Finds invisible and direction-changing characters (iterating code points, linear). */
export function findHidden(s: string, max = 2000): HiddenHit[] {
  const hits: HiddenHit[] = [];
  let i = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    const info = hiddenInfo(cp);
    if (info) {
      hits.push({ ...info, index: i });
      if (hits.length >= max) break;
    }
    i += ch.length;
  }
  return hits;
}

export function stripHidden(s: string): string {
  let out = "";
  for (const ch of s) {
    const info = hiddenInfo(ch.codePointAt(0)!);
    if (!info || info.kind === "space") out += info ? " " : ch;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------- scripts
const SCRIPTS = [
  "Latin",
  "Cyrillic",
  "Greek",
  "Armenian",
  "Hebrew",
  "Arabic",
  "Devanagari",
  "Thai",
  "Khmer",
  "Han",
  "Hiragana",
  "Katakana",
  "Hangul",
  "Georgian",
  "Cherokee",
] as const;
const SCRIPT_RE = SCRIPTS.map((s) => [s, new RegExp(`\\p{Script=${s}}`, "u")] as const);

export function scriptOf(ch: string): string {
  if (/^[\p{Nd}\p{P}\p{S}\p{Z}\p{M}]$/u.test(ch) && !/\p{Script=Khmer}/u.test(ch)) return "Common";
  for (const [name, re] of SCRIPT_RE) if (re.test(ch)) return name;
  return "Other";
}

/** Scripts used by the letters of a string (digits, hyphens and marks are Common and ignored). */
export function scriptsOf(s: string): string[] {
  const set = new Set<string>();
  for (const ch of s) {
    const sc = scriptOf(ch);
    if (sc !== "Common") set.add(sc);
  }
  return [...set];
}

// ------------------------------------------------------------------------------------------------- confusables
/** [lookalike characters, ASCII skeleton]. Characters are listed as one string per skeleton letter. */
const CONFUSABLE_SOURCES: readonly (readonly [string, string])[] = [
  ["a", "аɑαａᴀ𝐚𝑎𝒂"],
  ["b", "ƄЬｂ"],
  ["c", "сϲⅽсｃᴄ"],
  ["d", "ԁⅾԃｄ"],
  ["e", "еҽеｅℯ"],
  ["f", "ſfｆ"],
  ["g", "ɡցｇ"],
  ["h", "һհｈ"],
  ["i", "іıⅰɩιｉ"],
  ["j", "јϳｊ"],
  ["k", "кκｋ"],
  ["l", "ӏⅼǀ│ｌ"],
  ["m", "ⅿｍ"],
  ["n", "ոｎ"],
  ["o", "оοօ᧐ဝ๐ｏ"],
  ["p", "рρｐ"],
  ["q", "ԛգｑ"],
  ["r", "гｒ"],
  ["s", "ѕｓʂ"],
  ["t", "ｔτ"],
  ["u", "υսｕ"],
  ["v", "ѵⅴνｖ"],
  ["w", "ԝѡｗ"],
  ["x", "хⅹχｘ"],
  ["y", "уγｙ"],
  ["z", "ｚ"],
  ["A", "АΑＡ"],
  ["B", "ВΒＢ"],
  ["C", "СϹＣ"],
  ["E", "ЕΕＥ"],
  ["H", "НΗＨ"],
  ["I", "ІΙӀＩ"],
  ["J", "ЈＪ"],
  ["K", "КΚＫ"],
  ["M", "МΜＭ"],
  ["N", "ΝＮ"],
  ["O", "ОΟＯ"],
  ["P", "РΡＰ"],
  ["S", "ЅＳ"],
  ["T", "ТΤＴ"],
  ["X", "ХΧＸ"],
  ["Y", "ΥҮＹ"],
  ["Z", "ΖＺ"],
  ["0", "Ｏ０۰٠"],
  ["1", "１ӏ"],
  ["2", "２"],
  ["3", "Ʒ３"],
  ["5", "５"],
  ["6", "６"],
  ["8", "８"],
  [".", "․。｡．"],
  ["/", "∕⁄／"],
  ["-", "‐‑‒–−－﹣"],
  [":", "：꞉"],
  ["@", "＠"],
  ["_", "＿"],
];

const CONF = new Map<string, string>();
for (const [skel, chars] of CONFUSABLE_SOURCES) for (const c of chars) if (c !== skel) CONF.set(c, skel);

/** The ASCII lookalike of a character, or null when it is not in the table. */
export const confusableOf = (ch: string): string | null => CONF.get(ch) ?? null;

export function skeleton(s: string): string {
  let out = "";
  for (const ch of s.normalize("NFKC")) out += CONF.get(ch) ?? ch;
  return out.toLowerCase();
}

export interface ConfusableHit {
  index: number;
  char: string;
  codePoint: string;
  script: string;
  looksLike: string;
}

export function findConfusables(s: string, max = 2000): ConfusableHit[] {
  const hits: ConfusableHit[] = [];
  let i = 0;
  for (const ch of s) {
    const look = CONF.get(ch);
    if (look) {
      hits.push({ index: i, char: ch, codePoint: hex4(ch.codePointAt(0)!), script: scriptOf(ch), looksLike: look });
      if (hits.length >= max) break;
    }
    i += ch.length;
  }
  return hits;
}

/** Popular brand labels used by the look-alike checks (lowercase ASCII, no dots). */
export const BRANDS = [
  "google",
  "gmail",
  "youtube",
  "facebook",
  "instagram",
  "whatsapp",
  "messenger",
  "meta",
  "twitter",
  "linkedin",
  "tiktok",
  "snapchat",
  "pinterest",
  "reddit",
  "microsoft",
  "outlook",
  "office365",
  "onedrive",
  "sharepoint",
  "skype",
  "teams",
  "live",
  "bing",
  "xbox",
  "apple",
  "icloud",
  "itunes",
  "amazon",
  "paypal",
  "ebay",
  "netflix",
  "spotify",
  "adobe",
  "dropbox",
  "github",
  "gitlab",
  "docker",
  "cloudflare",
  "dhl",
  "fedex",
  "ups",
  "usps",
  "wellsfargo",
  "chase",
  "bankofamerica",
  "citibank",
  "hsbc",
  "barclays",
  "stripe",
  "coinbase",
  "binance",
  "metamask",
  "blockchain",
  "alibaba",
  "aliexpress",
  "tencent",
  "wechat",
  "telegram",
  "discord",
  "zoom",
  "slack",
  "salesforce",
  "oracle",
  "ibm",
  "intel",
  "samsung",
  "steam",
  "roblox",
  "uber",
  "airbnb",
  "booking",
  "wise",
  "revolut",
] as const;
