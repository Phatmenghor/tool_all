/* Unicode character properties via regex property escapes, the invisible-character table and a curated confusables subset. */
import { charName } from "./char-names";

export const CATEGORIES: Record<string, string> = {
  Lu: "Uppercase Letter",
  Ll: "Lowercase Letter",
  Lt: "Titlecase Letter",
  Lm: "Modifier Letter",
  Lo: "Other Letter",
  Mn: "Nonspacing Mark",
  Mc: "Spacing Mark",
  Me: "Enclosing Mark",
  Nd: "Decimal Number",
  Nl: "Letter Number",
  No: "Other Number",
  Pc: "Connector Punctuation",
  Pd: "Dash Punctuation",
  Ps: "Open Punctuation",
  Pe: "Close Punctuation",
  Pi: "Initial Punctuation",
  Pf: "Final Punctuation",
  Po: "Other Punctuation",
  Sm: "Math Symbol",
  Sc: "Currency Symbol",
  Sk: "Modifier Symbol",
  So: "Other Symbol",
  Zs: "Space Separator",
  Zl: "Line Separator",
  Zp: "Paragraph Separator",
  Cc: "Control",
  Cf: "Format",
  Cs: "Surrogate",
  Co: "Private Use",
  Cn: "Unassigned",
};

const catRegex = new Map<string, RegExp>();
export function categoryOf(cp: number): string {
  const ch = String.fromCodePoint(cp);
  for (const code of Object.keys(CATEGORIES)) {
    let re = catRegex.get(code);
    if (!re) {
      re = new RegExp(`^\\p{${code}}$`, "u");
      catRegex.set(code, re);
    }
    if (re.test(ch)) return code;
  }
  return "Cn";
}

/** Scripts tried in order (common ones first); everything else reports "Unknown". */
export const SCRIPTS = [
  "Latin",
  "Common",
  "Han",
  "Hiragana",
  "Katakana",
  "Hangul",
  "Cyrillic",
  "Arabic",
  "Greek",
  "Hebrew",
  "Thai",
  "Khmer",
  "Devanagari",
  "Inherited",
  "Armenian",
  "Georgian",
  "Bengali",
  "Tamil",
  "Telugu",
  "Kannada",
  "Malayalam",
  "Gujarati",
  "Gurmukhi",
  "Oriya",
  "Sinhala",
  "Lao",
  "Tibetan",
  "Myanmar",
  "Ethiopic",
  "Mongolian",
  "Bopomofo",
  "Yi",
  "Syriac",
  "Thaana",
  "Cherokee",
  "Canadian_Aboriginal",
  "Ogham",
  "Runic",
  "Coptic",
  "Tifinagh",
  "Javanese",
  "Balinese",
  "Sundanese",
  "Braille",
  "Adlam",
  "Lisu",
  "Vai",
  "NKo",
  "Cham",
  "Gothic",
  "Glagolitic",
];

const scriptRegex: [string, RegExp][] = [];
for (const s of SCRIPTS) {
  try {
    scriptRegex.push([s, new RegExp(`^\\p{Script=${s}}$`, "u")]);
  } catch {
    /* property value not supported by this engine */
  }
}

const scriptCache = new Map<number, string>();
export function scriptOf(cp: number): string {
  const hit = scriptCache.get(cp);
  if (hit) return hit;
  const ch = String.fromCodePoint(cp);
  let found = "Unknown";
  for (const [name, re] of scriptRegex) {
    if (re.test(ch)) {
      found = name;
      break;
    }
  }
  if (scriptCache.size < 200_000) scriptCache.set(cp, found);
  return found;
}

/** Approximate bidirectional class derived from category, script and well-known controls (the browser does not expose Bidi_Class). */
export function bidiHint(cp: number): string {
  if (cp === 0x200e) return "L (LRM)";
  if (cp === 0x200f) return "R (RLM)";
  if (cp === 0x061c) return "AL (ALM)";
  if (cp >= 0x202a && cp <= 0x202e) return ["LRE", "RLE", "PDF", "LRO", "RLO"][cp - 0x202a];
  if (cp >= 0x2066 && cp <= 0x2069) return ["LRI", "RLI", "FSI", "PDI"][cp - 0x2066];
  if (cp === 0x0a || cp === 0x0d || cp === 0x1c || cp === 0x1d || cp === 0x1e || cp === 0x85 || cp === 0x2029) return "B";
  if (cp === 0x09 || cp === 0x0b || cp === 0x1f) return "S";
  if (cp === 0x20 || cp === 0x0c || cp === 0x2028 || (cp >= 0x2000 && cp <= 0x200a) || cp === 0x3000 || cp === 0x1680) return "WS";
  const cat = categoryOf(cp);
  const sc = scriptOf(cp);
  if (cat === "Mn" || cat === "Me") return "NSM";
  if (cat === "Cc" || cat === "Cf") return "BN";
  if (cat === "Nd") return cp >= 0x660 && cp <= 0x669 ? "AN" : "EN";
  if (cp === 0x2b || cp === 0x2d) return "ES";
  if (cp === 0x2c || cp === 0x2e || cp === 0x2f || cp === 0x3a) return "CS";
  if (cat === "Sc" || cp === 0x23 || cp === 0x25 || cp === 0xb0) return "ET";
  if (sc === "Hebrew") return "R";
  if (sc === "Arabic" || sc === "Syriac" || sc === "Thaana" || sc === "NKo") return /^[LMN]/.test(cat) ? "AL" : "ON";
  if (/^L/.test(cat) || cat === "Mc" || cat === "Nl") return "L";
  return "ON";
}

/* ---------- invisible characters ---------- */

export type InvisibleKind =
  "zero-width" | "bidi-control" | "space-like" | "format" | "variation-selector" | "tag" | "filler" | "control" | "line-separator";
export interface InvisibleInfo {
  kind: InvisibleKind;
  risk: "low" | "medium" | "high";
  note: string;
}

const inv = (kind: InvisibleKind, risk: InvisibleInfo["risk"], note: string): InvisibleInfo => ({ kind, risk, note });
const INVISIBLE_SINGLE = new Map<number, InvisibleInfo>([
  [0x00ad, inv("format", "low", "soft hyphen: invisible unless the line breaks")],
  [0x00a0, inv("space-like", "low", "no-break space looks like a normal space but is a different character")],
  [0x034f, inv("format", "medium", "combining grapheme joiner: invisible, affects sorting and normalisation")],
  [0x061c, inv("bidi-control", "high", "Arabic letter mark: changes text direction")],
  [0x115f, inv("filler", "medium", "Hangul choseong filler: renders as blank")],
  [0x1160, inv("filler", "medium", "Hangul jungseong filler: renders as blank")],
  [0x1680, inv("space-like", "low", "Ogham space mark")],
  [0x17b4, inv("format", "medium", "Khmer inherent vowel Aq: invisible, can be dropped in normal Khmer text")],
  [0x17b5, inv("format", "medium", "Khmer inherent vowel Aa: invisible, can be dropped in normal Khmer text")],
  [0x180e, inv("zero-width", "medium", "Mongolian vowel separator")],
  [0x200b, inv("zero-width", "medium", "zero width space (also used legitimately as a word break in Khmer, Thai and Lao)")],
  [0x200c, inv("zero-width", "low", "zero width non-joiner (legitimate in Persian, Indic scripts and Khmer)")],
  [0x200d, inv("zero-width", "low", "zero width joiner (legitimate in emoji sequences and Indic scripts)")],
  [0x200e, inv("bidi-control", "high", "left-to-right mark")],
  [0x200f, inv("bidi-control", "high", "right-to-left mark")],
  [0x2028, inv("line-separator", "medium", "line separator: breaks JavaScript strings in old engines")],
  [0x2029, inv("line-separator", "medium", "paragraph separator")],
  [0x202f, inv("space-like", "low", "narrow no-break space")],
  [0x205f, inv("space-like", "low", "medium mathematical space")],
  [0x2060, inv("zero-width", "medium", "word joiner")],
  [0x2061, inv("format", "medium", "function application (invisible math operator)")],
  [0x2062, inv("format", "medium", "invisible times")],
  [0x2063, inv("format", "medium", "invisible separator")],
  [0x2064, inv("format", "medium", "invisible plus")],
  [0x3000, inv("space-like", "low", "ideographic space")],
  [0x3164, inv("filler", "medium", "Hangul filler: renders as blank, often used to fake empty names")],
  [0xfeff, inv("zero-width", "medium", "zero width no-break space / byte order mark")],
  [0xffa0, inv("filler", "medium", "halfwidth Hangul filler")],
  [0x2800, inv("filler", "low", "Braille pattern blank: looks like a space")],
]);

/** Invisible or whitespace-lookalike classification of a code point, or null for ordinary characters. */
export function invisibleInfo(cp: number, includeControls = true): InvisibleInfo | null {
  const single = INVISIBLE_SINGLE.get(cp);
  if (single) return single;
  if (cp >= 0x2000 && cp <= 0x200a) return inv("space-like", "low", "typographic space of a fixed width");
  if (cp >= 0x202a && cp <= 0x202e)
    return inv("bidi-control", "high", "bidirectional embedding/override: can reorder displayed text (Trojan Source)");
  if (cp >= 0x2066 && cp <= 0x2069) return inv("bidi-control", "high", "bidirectional isolate: can reorder displayed text (Trojan Source)");
  if (cp >= 0x206a && cp <= 0x206f) return inv("format", "medium", "deprecated format control");
  if (cp >= 0x180b && cp <= 0x180d) return inv("variation-selector", "low", "Mongolian free variation selector");
  if (cp >= 0xfe00 && cp <= 0xfe0f) return inv("variation-selector", "low", "variation selector (FE0F selects emoji style)");
  if (cp >= 0xe0100 && cp <= 0xe01ef) return inv("variation-selector", "medium", "variation selector supplement (can hide data)");
  if (cp >= 0xe0000 && cp <= 0xe007f) return inv("tag", "high", "tag character: invisible, can smuggle hidden text");
  if (cp >= 0xfff9 && cp <= 0xfffb) return inv("format", "medium", "interlinear annotation control");
  if (includeControls && ((cp < 0x20 && cp !== 0x0a && cp !== 0x0d && cp !== 0x09) || cp === 0x7f || (cp >= 0x80 && cp <= 0x9f))) {
    return inv("control", "medium", "control character");
  }
  return null;
}

/* ---------- confusables (curated subset of Unicode TR39) ---------- */

const PAIRS: [string, string][] = [
  // Cyrillic lowercase
  ["аеорсухіјѕһԁԛԝӏѵү", "aeopcyxijshdqwlvy"],
  // Cyrillic uppercase
  ["АВЕКМНОРСТХУІЈЅԚԜҮӀѴ", "ABEKMHOPCTXYIJSQWYlV"],
  // Cyrillic digits lookalikes
  ["Зчб", "346"],
  // Greek lowercase / uppercase
  ["ανορυικϲϳ", "avopuikcj"],
  ["ΑΒΕΖΗΙΚΜΝΟΡΤΥΧϹϿ", "ABEZHIKMNOPTYXCJ"],
  // Armenian
  ["օսոցհզՕ", "ounghqO"],
  // Latin small capitals, IPA and letterlike forms
  ["ɑɡɩıǀℓⅼⅰⅴⅹⅽⅾⅿⅠⅤⅩⅬⅭⅮⅯ", "agiilllivxcdmIVXLCDM"],
  ["ꜱᴀᴄᴅᴇᴍᴏᴘᴛᴜᴠᴡᴢʙɢʜɪᴊᴋʟɴʀʏⲟſ", "sacdemoptuvwzbghijklnryof"],
  // Dashes, quotes, dots and slashes
  ["‐‑‒–−﹣⁃", "-------"],
  ["ʼʹ′´‘’", "''''''"],
  ["“”″ˮ", '""""'],
  ["․ꓸ", ".."],
  ["∕⁄╱", "///"],
  ["∖", "\\"],
  ["ǃ", "!"],
];

export const CONFUSABLES = new Map<number, string>();
for (const [src, tgt] of PAIRS) {
  const a = Array.from(src);
  const b = Array.from(tgt);
  a.forEach((ch, i) => CONFUSABLES.set(ch.codePointAt(0)!, b[i]));
}
for (let cp = 0xff01; cp <= 0xff5e; cp++) CONFUSABLES.set(cp, String.fromCharCode(cp - 0xfee0));

/** ASCII characters that TR39 itself treats as confusable with each other. */
export const ASCII_INTERNAL: Record<string, string> = { I: "l", "1": "l", "|": "l", "0": "O", m: "rn" };

export interface Confusable {
  target: string;
  via: "table" | "compatibility";
}

/** What an ASCII lookalike this character resembles, or null. */
export function confusableOf(cp: number): Confusable | null {
  const t = CONFUSABLES.get(cp);
  if (t) return { target: t, via: "table" };
  if (cp > 0x7f) {
    const k = String.fromCodePoint(cp).normalize("NFKC");
    if (k !== String.fromCodePoint(cp) && /^[\x21-\x7e]+$/.test(k) && k.length <= 3) return { target: k, via: "compatibility" };
  }
  return null;
}

/** Simplified TR39 skeleton: NFD, map confusable characters to their prototype, NFD again. */
export function skeleton(text: string, asciiInternal = true): string {
  let out = "";
  for (const ch of text.normalize("NFD")) {
    const cp = ch.codePointAt(0)!;
    const c = confusableOf(cp);
    let r = c ? c.target : ch;
    if (asciiInternal) r = Array.from(r, (x) => ASCII_INTERNAL[x] ?? x).join("");
    out += r;
  }
  return out.normalize("NFD");
}

export const charLabel = (cp: number): string => charName(cp)?.name ?? "(name not in the bundled table)";
