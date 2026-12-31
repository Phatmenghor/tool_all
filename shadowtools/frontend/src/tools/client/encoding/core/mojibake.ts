/* Mojibake detection and repair: re-encode the text with the charset it was wrongly decoded with, decode with the real one. */
import { getCharset, encodeCodePoint, decodeBytes, type Charset } from "./legacy-charsets";
import { scanUtf8 } from "./utf";

/** Characters that windows-1252 produces for the bytes 0x80-0xBF (what UTF-8 continuation bytes look like when misread). */
const HI =
  "\\u0080-\\u00BF\\u0152\\u0153\\u0160\\u0161\\u0178\\u017D\\u017E\\u0192\\u02C6\\u02DC\\u2013\\u2014\\u2018-\\u201E\\u2020-\\u2022\\u2026\\u2030\\u2039\\u203A\\u20AC\\u2122";
const SEQ = `(?:[\\u00C2-\\u00DF][${HI}]|[\\u00E0-\\u00EF][${HI}]{2}|[\\u00F0-\\u00F4][${HI}]{3})`;
export const SEQ_RUN = new RegExp(`${SEQ}+`, "g");
const SEQ_ONE = new RegExp(SEQ, "g");

export interface MojibakeHit {
  pattern: string;
  count: number;
  examples: string[];
  meaning: string;
}

export interface Suspicion {
  /** 0-100: share of the non-ASCII characters that look like misread bytes. */
  score: number;
  hits: MojibakeHit[];
  nonAscii: number;
}

const examplesOf = (text: string, re: RegExp): string[] => {
  const out: string[] = [];
  for (const m of text.matchAll(re)) {
    if (!out.includes(m[0]) && out.length < 5) out.push(m[0]);
    if (out.length >= 5) break;
  }
  return out;
};

const countOf = (text: string, re: RegExp): number => {
  let n = 0;
  for (const _ of text.matchAll(re)) n++;
  return n;
};

export function suspicion(text: string): Suspicion {
  const sample = text.length > 200_000 ? text.slice(0, 200_000) : text;
  let nonAscii = 0;
  for (const ch of sample) if (ch.codePointAt(0)! > 0x7f) nonAscii++;
  const hits: MojibakeHit[] = [];
  let bad = 0;
  const seq = countOf(sample, SEQ_ONE);
  if (seq) {
    const lens = Array.from(sample.matchAll(SEQ_ONE), (m) => m[0].length);
    bad += lens.reduce((a, b) => a + b, 0);
    hits.push({
      pattern: "UTF-8 bytes shown as Latin-1 / Windows-1252 characters",
      count: seq,
      examples: examplesOf(sample, SEQ_ONE),
      meaning: "Each accented letter or symbol became 2-4 odd characters (for example é shown as Ã©, ' shown as â€™).",
    });
  }
  const cyr = countOf(
    sample,
    /[РС][\u0080-\u00BF\u0402-\u040F\u0452-\u045F\u201A-\u2122\u00A0-\u00BF\u0490\u0491\u0407\u0457\u0401\u0451]/g,
  );
  if (cyr >= 2 && /[\u0420\u0421][\u0080-\u00BF\u0402-\u045F\u2018-\u2122]/.test(sample) && !/[а-я]{3}/.test(sample)) {
    bad += cyr * 2;
    hits.push({
      pattern: "UTF-8 bytes shown as Windows-1251 characters",
      count: cyr,
      examples: examplesOf(sample, /[РС][\u0080-\u00BF\u0402-\u045F\u2018-\u2122]/g),
      meaning: "Cyrillic or other text decoded as Windows-1251 although it was UTF-8 (typical: РџСЂРёРІРµС‚).",
    });
  }
  const fffd = countOf(sample, /\uFFFD/g);
  if (fffd) {
    bad += fffd;
    hits.push({
      pattern: "Replacement characters (U+FFFD)",
      count: fffd,
      examples: ["\uFFFD"],
      meaning: "Bytes that were not valid in the assumed charset were replaced; the original bytes cannot be recovered from this text.",
    });
  }
  const latinRun = countOf(sample, /[\u00C0-\u00FF]{4,}/g);
  if (latinRun) {
    const asCyr = repairWith(sample, "windows-1252", "windows-1251");
    if (asCyr.ok) {
      bad += asCyr.text.length;
      hits.push({
        pattern: "Windows-1251 bytes shown as Latin-1 characters",
        count: latinRun,
        examples: examplesOf(sample, /[\u00C0-\u00FF]{4,}/g),
        meaning: "Long runs of accented Latin letters that turn into Cyrillic when read as Windows-1251 (typical: Ïðèâåò).",
      });
    }
  }
  const score = nonAscii ? Math.min(100, Math.round((100 * bad) / nonAscii)) : 0;
  return { score, hits, nonAscii };
}

export type RepairResult = { ok: true; text: string } | { ok: false; reason: string };

const cyrillicShare = (s: string): number => {
  let letters = 0;
  let cyr = 0;
  for (const ch of s) {
    if (/\p{L}/u.test(ch)) {
      letters++;
      if (/\p{Script=Cyrillic}/u.test(ch)) cyr++;
    }
  }
  return letters ? cyr / letters : 0;
};

/** Encodes like the browser would have decoded: bytes the standard leaves unassigned map to their C1 control (U+0081 ...). */
function encodeLoose(cs: Charset, text: string): Uint8Array | null {
  const out: number[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const e = encodeCodePoint(cs, cp) ?? (cs.undefinedBytes?.includes(cp) ? [cp] : null);
    if (!e) return null;
    out.push(...e);
  }
  return Uint8Array.from(out);
}

/** Re-encode `text` as `assumed` (the charset it was wrongly decoded with) and decode the bytes as `actual`. */
export function repairWith(text: string, assumed: string, actual: string): RepairResult {
  let nonAscii = 0;
  for (const ch of text) if (ch.codePointAt(0)! > 0x7f) nonAscii++;
  if (!nonAscii) return { ok: false, reason: "The text is plain ASCII, so there is nothing to repair." };
  const a = getCharset(assumed);
  const bytes = encodeLoose(a, text);
  if (!bytes) return { ok: false, reason: `Some characters cannot come from ${a.name}, so the text was not damaged that way.` };
  const b = getCharset(actual);
  if (b.id === "utf-8") {
    const s = scanUtf8(bytes);
    if (s.issueCount)
      return { ok: false, reason: `The bytes are not valid UTF-8 (${s.issueCount} problem(s)), so this repair would be unsafe.` };
    if (s.text.includes("\uFFFD") && !text.includes("\uFFFD"))
      return { ok: false, reason: "The result would contain replacement characters." };
    return { ok: true, text: s.text };
  }
  const d = decodeBytes(b, bytes);
  if (d.invalidCount) return { ok: false, reason: `The bytes are not valid ${b.name}, so this repair would be unsafe.` };
  if (nonAscii < 2) return { ok: false, reason: "Too few non-ASCII characters to tell mojibake from real text." };
  if (b.id === "windows-1251" || b.id === "koi8-r") {
    if (cyrillicShare(d.text) < 0.9)
      return { ok: false, reason: "The result would not look like Cyrillic text, so this repair would be unsafe." };
  }
  return { ok: true, text: d.text };
}

export interface RepairStep {
  pass: number;
  assumed: string;
  actual: string;
  partial: boolean;
  before: string;
  after: string;
}

const MAX_TEXT = 500_000;

function improves(before: string, after: string): boolean {
  if (before === after) return false;
  return suspicion(after).score < suspicion(before).score || suspicion(before).score > 0;
}

/** One repair pass: tries the assumed charsets in order and returns the first safe, improving result. */
export function repairPass(
  text: string,
  assumedList: string[],
  actual: string,
  partial: boolean,
): { step: Omit<RepairStep, "pass">; text: string } | { reason: string } {
  let last = "Nothing to repair.";
  for (const assumed of assumedList) {
    const full = repairWith(text, assumed, actual);
    if (full.ok && improves(text, full.text))
      return { text: full.text, step: { assumed, actual, partial: false, before: text, after: full.text } };
    if (!full.ok) last = full.reason;
    if (partial && actual === "utf-8" && (assumed === "windows-1252" || assumed === "iso-8859-1")) {
      let changed = false;
      const out = text.replace(SEQ_RUN, (run) => {
        const r = repairWith(run, assumed, "utf-8");
        if (r.ok) {
          changed = true;
          return r.text;
        }
        return run;
      });
      if (changed && out !== text) return { text: out, step: { assumed, actual, partial: true, before: text, after: out } };
    }
  }
  return { reason: last };
}

export function repairMulti(
  text: string,
  assumed: string,
  actual: string,
  maxPasses: number,
  partial: boolean,
): { text: string; steps: RepairStep[]; stopReason: string } {
  if (text.length > MAX_TEXT)
    return { text, steps: [], stopReason: `Text is longer than ${MAX_TEXT.toLocaleString("en-US")} characters; repair was not attempted.` };
  const assumedList =
    assumed === "auto" ? (actual === "utf-8" ? ["windows-1252", "iso-8859-1", "windows-1251"] : ["windows-1252", "iso-8859-1"]) : [assumed];
  const steps: RepairStep[] = [];
  let cur = text;
  let stop = "Maximum number of passes reached.";
  for (let pass = 1; pass <= maxPasses; pass++) {
    const r = repairPass(cur, assumedList, actual, partial);
    if ("reason" in r) {
      stop = steps.length ? "Stopped: another pass would not improve the text." : r.reason;
      break;
    }
    steps.push({ pass, ...r.step });
    cur = r.text;
    if (pass > 0 && actual !== "utf-8") {
      stop = "Done.";
      break;
    }
  }
  return { text: cur, steps, stopReason: stop };
}
