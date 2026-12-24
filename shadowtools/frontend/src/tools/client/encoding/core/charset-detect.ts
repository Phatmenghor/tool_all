/* Heuristic character set detection: BOM, UTF validity, then trial decoding and script plausibility scoring of the legacy charsets. */
import { decodeBytes, getCharset } from "./legacy-charsets";
import { findBom, scanUtf } from "./utf";

export interface Candidate {
  encoding: string;
  confidence: number;
  status: "valid" | "excluded";
  reason: string;
}

type Lang = "ja" | "ko" | "zh-s" | "zh-t" | "cyr" | "latin" | "th";

const LEGACY: { id: string; lang: Lang }[] = [
  { id: "shift_jis", lang: "ja" },
  { id: "euc-jp", lang: "ja" },
  { id: "euc-kr", lang: "ko" },
  { id: "gbk", lang: "zh-s" },
  { id: "gb18030", lang: "zh-s" },
  { id: "big5", lang: "zh-t" },
  { id: "windows-1251", lang: "cyr" },
  { id: "koi8-r", lang: "cyr" },
  { id: "windows-1252", lang: "latin" },
  { id: "iso-8859-1", lang: "latin" },
  { id: "tis-620", lang: "th" },
];

const COMMON_HAN = new Set(
  Array.from(
    "的一是不了人我在有他這这中大來来上國国個个到說说們们為为子和你地出道也時时年得就那要下以生會会自著着去之過过家學学對对可她裡里後后小麼么心多天而能好都然沒没日於于起還还發发成事只作當当想看文無无開开手十用主行方又如前所本見见經经頭头面公同三已老從从動动兩两長长知民樣样現现分將将外但身些與与高意進进把法此實实回二理美點点月明其種种聲声全工本語语者思間间今",
  ),
);
const COMMON_TH = new Set(Array.from("กรนมอยวดทหลคสบจตพงขาเแใไโะัิีึืุู่้็ำ"));
const COMMON_KO = new Set(Array.from("이다는의에을를가고하은로한도지서과나와있수대기사리인들것어아자정않으니여면해제된그"));
const SIMPLIFIED = new Set(Array.from("这们个为说国时会对开来学过后没关发经长门问间现动员车书电东马见万与业产"));
const TRADITIONAL = new Set(Array.from("這們個為說國時會對開來學過後沒關發經長門問間現動員車書電東馬見萬與業產"));

function weight(cp: number, lang: Lang): number {
  if (cp === 0xfffd || (cp >= 0xe000 && cp <= 0xf8ff) || (cp >= 0x80 && cp <= 0x9f)) return 0;
  const cjk = cp >= 0x4e00 && cp <= 0x9fff;
  const fullPunct = (cp >= 0x3000 && cp <= 0x303f) || (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0x2010 && cp <= 0x2026) || cp === 0x203b;
  switch (lang) {
    case "ja":
      if ((cp >= 0x3040 && cp <= 0x30ff) || cp === 0x30fc) return 1;
      if (cjk) return 0.75;
      if (fullPunct) return 0.7;
      if (cp >= 0xff61 && cp <= 0xff9f) return 0.2;
      if ((cp >= 0x391 && cp <= 0x3c9) || (cp >= 0x410 && cp <= 0x44f)) return 0.25;
      return 0.05;
    case "ko":
      if (cp >= 0xac00 && cp <= 0xd7a3) return 1;
      if (fullPunct) return 0.6;
      if (cjk) return 0.35;
      if (cp >= 0x3130 && cp <= 0x318f) return 0.4;
      return 0.05;
    case "zh-s":
    case "zh-t":
      if (cjk) return 0.9;
      if (fullPunct) return 0.7;
      if (cp >= 0x3040 && cp <= 0x30ff) return 0.15;
      return 0.05;
    case "cyr":
      if (cp >= 0x430 && cp <= 0x44f) return 1;
      if (cp >= 0x410 && cp <= 0x42f) return 0.5;
      if (cp === 0x451 || cp === 0x401) return 0.6;
      if (cp >= 0x400 && cp <= 0x4ff) return 0.3;
      if (cp >= 0x2013 && cp <= 0x2026) return 0.7;
      return 0.05;
    case "latin":
      if (cp >= 0xdf && cp <= 0xff && cp !== 0xf7) return 1;
      if (cp >= 0xc0 && cp <= 0xde && cp !== 0xd7) return 0.8;
      if ((cp >= 0x2018 && cp <= 0x201e) || cp === 0x2013 || cp === 0x2014 || cp === 0x2026 || cp === 0x20ac) return 0.7;
      if (
        (cp >= 0xa0 && cp <= 0xbf) ||
        cp === 0x152 ||
        cp === 0x153 ||
        cp === 0x160 ||
        cp === 0x161 ||
        cp === 0x17d ||
        cp === 0x17e ||
        cp === 0x178
      )
        return 0.3;
      return 0.05;
    default:
      if (cp >= 0xe01 && cp <= 0xe5b) return 1;
      if (cp === 0xa0) return 0.5;
      return 0.05;
  }
}

const hasFourByteGb = (b: Uint8Array): boolean => {
  for (let i = 0; i + 3 < b.length; i++) {
    if (
      b[i] >= 0x81 &&
      b[i] <= 0xfe &&
      b[i + 1] >= 0x30 &&
      b[i + 1] <= 0x39 &&
      b[i + 2] >= 0x81 &&
      b[i + 2] <= 0xfe &&
      b[i + 3] >= 0x30 &&
      b[i + 3] <= 0x39
    )
      return true;
  }
  return false;
};

/** Share of letters that belong to the single dominant script (UTF-16 plausibility). */
function dominantScriptShare(text: string): number {
  const counts = new Map<string, number>();
  let letters = 0;
  let other = 0;
  for (const ch of text) {
    if (/\p{L}/u.test(ch)) {
      letters++;
      const s = /\p{Script=Han}/u.test(ch)
        ? "Han"
        : /\p{Script=Thai}/u.test(ch)
          ? "Thai"
          : /\p{Script=Hangul}/u.test(ch)
            ? "Hangul"
            : /\p{Script=Cyrillic}/u.test(ch)
              ? "Cyr"
              : /\p{Script=Latin}/u.test(ch)
                ? "Latin"
                : /\p{Script=Khmer}/u.test(ch)
                  ? "Khmer"
                  : /\p{Script=Arabic}/u.test(ch)
                    ? "Arabic"
                    : /\p{Script=Greek}/u.test(ch)
                      ? "Greek"
                      : /\p{Script=Hiragana}|\p{Script=Katakana}/u.test(ch)
                        ? "Kana"
                        : "Other";
      counts.set(s, (counts.get(s) ?? 0) + 1);
    } else if (/[\p{Cc}\p{Co}\p{Cn}\p{Cs}]/u.test(ch) && !/[\t\n\r]/.test(ch)) other++;
  }
  if (!letters || other > text.length * 0.05) return 0;
  const max = Math.max(...counts.values());
  const kana = (counts.get("Kana") ?? 0) + (counts.get("Han") ?? 0);
  return Math.max(max, kana) / letters;
}

/** Han text needs a share of very common characters, Thai text a share of common letters, otherwise it is just noise in range. */
function plausibleUtf16(text: string): boolean {
  let han = 0;
  let common = 0;
  let th = 0;
  let thCommon = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp >= 0x4e00 && cp <= 0x9fff) {
      han++;
      if (COMMON_HAN.has(ch)) common++;
    } else if (cp >= 0xe01 && cp <= 0xe5b) {
      th++;
      if (COMMON_TH.has(ch)) thCommon++;
    }
  }
  if (han > text.length * 0.5) return common / han >= 0.12;
  if (th > text.length * 0.5) return thCommon / th >= 0.5;
  return true;
}

export interface Detection {
  bytes: number;
  nonAsciiBytes: number;
  asciiOnly: boolean;
  bom: string | null;
  candidates: Candidate[];
}

const clamp = (n: number) => Math.round(Math.max(0, Math.min(0.99, n)) * 100) / 100;

export function detectCharset(b: Uint8Array): Detection {
  const n = b.length;
  let non = 0;
  let zeros = 0;
  let esc = false;
  const zeroByMod = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    if (b[i] > 0x7f) non++;
    if (b[i] === 0) {
      zeros++;
      zeroByMod[i % 4]++;
    }
    if (b[i] === 0x1b) esc = true;
  }
  const bom = findBom(b);
  const out: Candidate[] = [];
  const add = (encoding: string, confidence: number, reason: string, status: Candidate["status"] = "valid") =>
    out.push({ encoding, confidence: clamp(confidence), reason, status });
  if (bom) add(bom.name, bom.common ? 0.99 : 0.85, `starts with the ${bom.name} byte order mark (${bom.note})`);
  // UTF-16 / UTF-32 without BOM: zero byte patterns
  if (n >= 4 && zeros > n * 0.15) {
    const q = n / 4;
    const u32le = (zeroByMod[1] + zeroByMod[2] + zeroByMod[3]) / (3 * q);
    const u32be = (zeroByMod[0] + zeroByMod[1] + zeroByMod[2]) / (3 * q);
    if (u32le > 0.85) add("UTF-32LE", 0.85, "three of every four bytes are zero in the little-endian pattern");
    else if (u32be > 0.85) add("UTF-32BE", 0.85, "three of every four bytes are zero in the big-endian pattern");
    else {
      const even = (zeroByMod[0] + zeroByMod[2]) / (n / 2);
      const odd = (zeroByMod[1] + zeroByMod[3]) / (n / 2);
      if (odd > 0.3 && even < 0.05) add("UTF-16LE", 0.5 + odd * 0.4, "zero bytes at odd positions: ASCII text in little-endian UTF-16");
      else if (even > 0.3 && odd < 0.05) add("UTF-16BE", 0.5 + even * 0.4, "zero bytes at even positions: ASCII text in big-endian UTF-16");
    }
  }
  if (non === 0 && !esc) {
    if (!out.length) {
      add("US-ASCII", 0.99, "every byte is below 0x80");
      add("UTF-8", 0.98, "pure ASCII is also valid UTF-8, and valid in every ASCII-compatible charset");
    }
    return { bytes: n, nonAsciiBytes: 0, asciiOnly: true, bom: bom?.name ?? null, candidates: out };
  }
  if (esc && non === 0 && /\x1b[$(][@BJ]/.test(Array.from(b, (x) => String.fromCharCode(x)).join(""))) {
    add("ISO-2022-JP", 0.85, "contains ESC $ B / ESC ( B designation sequences (7-bit Japanese)");
  }
  // UTF-16 without NULs (CJK, Thai ...): try both byte orders
  if (n >= 6 && n % 2 === 0 && zeros < n * 0.15 && !bom) {
    for (const name of ["utf-16le", "utf-16be"] as const) {
      const sc = scanUtf(name, b);
      if (!sc.issueCount) {
        const share = dominantScriptShare(sc.text);
        if (share > 0.95 && sc.text.length >= 3 && plausibleUtf16(sc.text))
          add(
            name.toUpperCase(),
            0.25 + 0.1 * Math.min(1, sc.text.length / 20),
            `decodes without errors as one script (${Math.round(share * 100)}% of the letters)`,
          );
      }
    }
  }
  const u8 = scanUtf("utf-8", b);
  if (!u8.issueCount && non > 0) {
    let seqs = 0;
    for (let i = 0; i < n; i++) if (b[i] >= 0xc2) seqs++;
    add(
      "UTF-8",
      seqs >= 3 ? 0.99 : seqs === 2 ? 0.96 : 0.88,
      `valid UTF-8 with ${seqs} multi-byte sequence(s); legacy 8-bit text is rarely valid UTF-8 by chance`,
    );
  } else if (u8.issueCount) {
    add("UTF-8", 0, `${u8.issueCount} invalid UTF-8 sequence(s), first at byte ${u8.issues[0]?.offset}`, "excluded");
  }
  // legacy charsets by trial decoding
  const scored: { id: string; base: number; reason: string }[] = [];
  const four = hasFourByteGb(b);
  for (const { id, lang } of LEGACY) {
    const cs = getCharset(id);
    const d = decodeBytes(cs, b);
    if (d.invalidCount) {
      add(cs.name, 0, `not valid ${cs.name}: ${d.invalid[0]?.reason ?? "invalid bytes"} at byte ${d.invalid[0]?.offset ?? 0}`, "excluded");
      continue;
    }
    let sum = 0;
    let k = 0;
    let simp = 0;
    let trad = 0;
    let han = 0;
    let common = 0;
    let shortRun = 0;
    let mixed = 0;
    let controls = 0;
    let marksBad = 0;
    let thCommon = 0;
    let thTotal = 0;
    let koCommon = 0;
    let koTotal = 0;
    let kana = 0;
    const freq = new Map<string, number>();
    let marks = 0;
    const chars = Array.from(d.text);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const cp = ch.codePointAt(0)!;
      if (cp < 0x20 && cp !== 9 && cp !== 10 && cp !== 13) controls++;
      if (cp < 0x80) continue;
      k++;
      sum += weight(cp, lang);
      freq.set(ch, (freq.get(ch) ?? 0) + 1);
      if (cp >= 0x3040 && cp <= 0x30ff) kana++;
      if (cp >= 0xe01 && cp <= 0xe5b) {
        thTotal++;
        if (COMMON_TH.has(ch)) thCommon++;
      }
      if (cp >= 0xac00 && cp <= 0xd7a3) {
        koTotal++;
        if (COMMON_KO.has(ch)) koCommon++;
      }
      if (SIMPLIFIED.has(ch)) simp++;
      if (TRADITIONAL.has(ch)) trad++;
      if (cp >= 0x4e00 && cp <= 0x9fff) {
        han++;
        if (COMMON_HAN.has(ch)) common++;
      }
      const prev = i ? chars[i - 1].codePointAt(0)! : 0;
      const next = i + 1 < chars.length ? chars[i + 1].codePointAt(0)! : 0;
      const isLetter = (c: number) => (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a);
      if (isLetter(prev) || isLetter(next)) mixed++;
      if (prev >= 0x80 && next >= 0x80 && (i < 2 || chars[i - 2].codePointAt(0)! >= 0x80)) {
        /* inside a longer run */
      } else shortRun++;
      if (lang === "th" && ((cp >= 0xe31 && cp <= 0xe3a && cp !== 0xe32 && cp !== 0xe33) || (cp >= 0xe47 && cp <= 0xe4e))) {
        marks++;
        const okPrev = (prev >= 0xe01 && prev <= 0xe2e) || (prev >= 0xe31 && prev <= 0xe3a) || (prev >= 0xe47 && prev <= 0xe4e);
        if (!okPrev) marksBad++;
      }
    }
    if (!k || controls > d.text.length * 0.02) {
      if (k) add(cs.name, 0, "decodes to many control characters, which real text does not contain", "excluded");
      continue;
    }
    let s = sum / k;
    if (lang === "latin") s *= shortRun / k;
    else s *= 1 - 0.9 * (mixed / k);
    if (lang === "th" && marks) s *= 1 - marksBad / marks;
    if (lang === "th" && thTotal) s *= Math.min(1, thCommon / thTotal / 0.7);
    if (lang === "th" && Math.max(...freq.values()) > k * 0.25) s *= 0.3;
    if (lang === "ko" && koTotal) s *= 0.5 + 0.5 * Math.min(1, (koCommon / koTotal) * 4);
    if ((lang === "zh-s" || lang === "zh-t" || (lang === "ja" && kana < k * 0.3)) && han) s *= 0.6 + 0.4 * Math.min(1, (common / han) * 4);
    if (lang === "zh-s") s = Math.min(1, s + 0.2 * (simp / k) - 0.15 * (trad / k));
    if (lang === "zh-t") s = Math.min(1, s + 0.2 * (trad / k) - 0.15 * (simp / k));
    if (id === "iso-8859-1") s *= 0.9;
    if (id === "gb18030") s *= four ? 1 : 0.97;
    if (id === "gbk") s *= four ? 0.6 : 1;
    if (lang === "latin" && /[\u00C2-\u00DF][\u0080-\u00BF\u2018-\u201E\u2020-\u2022\u2026\u2030\u2039\u203A\u20AC\u2122]/.test(d.text))
      s *= 0.3;
    s *= Math.min(1, 0.4 + k / 12);
    scored.push({
      id,
      base: s,
      reason: `${k} non-ASCII character(s) decoded; ${Math.round((sum / k) * 100)}% look like typical ${lang === "latin" ? "Western European" : lang} text`,
    });
  }
  const total = scored.reduce((a, c) => a + c.base * c.base, 0);
  for (const s of scored) {
    const share = total ? (s.base * s.base) / total : 0;
    add(getCharset(s.id).name, s.base * (0.4 + 0.6 * share), s.reason);
  }
  out.sort((a, c) => (a.status === c.status ? c.confidence - a.confidence : a.status === "valid" ? -1 : 1));
  return { bytes: n, nonAsciiBytes: non, asciiOnly: false, bom: bom?.name ?? null, candidates: out };
}
