/* Heuristic text-file encoding detection: BOM, UTF-8 validity, UTF-16 patterns and script-plausibility scoring of legacy charsets. */
import { CHARSETS, charsetAvailable } from "./legacy-charsets";
import { findBom } from "./utf";

export interface Candidate {
  encoding: string;
  score: number;
  confidence: "certain" | "high" | "medium" | "low";
  reason: string;
}

export interface EncodingReport {
  bom: string | null;
  bomBytes: number;
  allAscii: boolean;
  nulBytes: number;
  utf8Valid: boolean;
  candidates: Candidate[];
  lineEndings: { crlf: number; lf: number; cr: number };
}

const MAX_SCAN = 1 << 20;
const RANGES = {
  kana: /[\u3040-\u30ff]/g,
  halfKana: /[\uff61-\uff9f]/g,
  cjk: /[\u4e00-\u9fff]/g,
  hangul: /[\uac00-\ud7af\u1100-\u11ff]/g,
  cyrillic: /[\u0400-\u04ff]/g,
  thai: /[\u0e00-\u0e7f]/g,
  latinExt: /[\u00c0-\u00ff\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u20ac]/g,
  c1: /[\u0080-\u009f]/g,
  pua: /[\ue000-\uf8ff]/g,
  fffd: /\ufffd/g,
};
const count = (s: string, re: RegExp): number => (s.match(re) ?? []).length;

function scoreText(label: string, text: string, nonAscii: number): [number, string] | null {
  const n = Math.max(1, nonAscii);
  const bad = count(text, RANGES.c1) + count(text, RANGES.pua) + count(text, RANGES.fffd);
  if (bad / n > 0.05) return null;
  const kana = count(text, RANGES.kana);
  const half = count(text, RANGES.halfKana);
  const cjk = count(text, RANGES.cjk);
  const han = count(text, RANGES.hangul);
  switch (label) {
    case "shift_jis":
    case "euc-jp": {
      const s = (kana * 1.0 + cjk * 0.55 - half * 1.5) / n;
      return [Math.min(1, Math.max(0, s) + (kana > 0 ? 0.2 : 0)), kana ? "contains kana" : "kanji only"];
    }
    case "euc-kr":
      return [Math.min(1, (han + cjk * 0.3) / n) * (han ? 1 : 0.4), han ? "contains Hangul syllables" : "no Hangul"];
    case "gbk":
    case "gb18030":
      return [(cjk / n) * 0.8 * (kana || han ? 0.3 : 1), "mostly CJK ideographs"];
    case "big5":
      return [(cjk / n) * 0.75 * (kana || han ? 0.3 : 1), "mostly CJK ideographs"];
    case "windows-1251":
      return [(count(text, RANGES.cyrillic) / n) * 0.9, "Cyrillic letters"];
    case "windows-874":
      return [(count(text, RANGES.thai) / n) * 0.9, "Thai letters"];
    case "windows-1252":
      return [Math.min(0.6, (count(text, RANGES.latinExt) / n) * 0.6), "Latin letters with accents"];
    case "iso-8859-1":
      return [Math.min(0.55, (count(text, RANGES.latinExt) / n) * 0.55), "Latin letters with accents"];
    default:
      return null;
  }
}

function tier(score: number): Candidate["confidence"] {
  return score >= 0.85 ? "high" : score >= 0.5 ? "medium" : "low";
}

/** Detects the likely encoding of text bytes. Candidates are heuristic guesses (only BOM and valid UTF-8 are strong evidence). */
export function detectTextEncoding(bytes: Uint8Array): EncodingReport {
  const b = bytes.length > MAX_SCAN ? bytes.subarray(0, MAX_SCAN) : bytes;
  const bom = findBom(b);
  let nul = 0;
  let high = 0;
  let crlf = 0;
  let lf = 0;
  let cr = 0;
  for (let i = 0; i < b.length; i++) {
    const c = b[i];
    if (c === 0) nul++;
    else if (c >= 0x80) high++;
    else if (c === 13) {
      if (b[i + 1] === 10) {
        crlf++;
        i++;
      } else cr++;
    } else if (c === 10) lf++;
  }
  const report: EncodingReport = {
    bom: bom ? bom.name.toLowerCase() : null,
    bomBytes: bom ? bom.bytes.length : 0,
    allAscii: high === 0 && nul === 0,
    nulBytes: nul,
    utf8Valid: false,
    candidates: [],
    lineEndings: { crlf, lf, cr },
  };
  const cands: Candidate[] = [];
  if (bom) {
    cands.push({ encoding: bom.name.toLowerCase(), score: 1, confidence: "certain", reason: "byte order mark" });
  }
  let fatalUtf8 = true;
  try {
    // a truncated multi-byte tail at the scan limit is not an error
    new TextDecoder("utf-8", { fatal: true }).decode(b, { stream: bytes.length > b.length });
  } catch {
    fatalUtf8 = false;
  }
  report.utf8Valid = fatalUtf8;
  if (!bom && nul > 0) {
    const even = b.filter((x, i) => i % 2 === 0 && x === 0).length;
    const odd = b.filter((x, i) => i % 2 === 1 && x === 0).length;
    const half = b.length / 2;
    if (odd > half * 0.3 && even < half * 0.02)
      cands.push({ encoding: "utf-16le", score: 0.8, confidence: "medium", reason: "NUL bytes in odd positions (ASCII-range UTF-16LE)" });
    else if (even > half * 0.3 && odd < half * 0.02)
      cands.push({ encoding: "utf-16be", score: 0.8, confidence: "medium", reason: "NUL bytes in even positions (ASCII-range UTF-16BE)" });
    else cands.push({ encoding: "binary", score: 0.7, confidence: "medium", reason: "NUL bytes: probably not a text file" });
  } else if (!bom && report.allAscii) {
    cands.push({
      encoding: "us-ascii",
      score: 0.95,
      confidence: "high",
      reason: "all bytes below 0x80 (also valid UTF-8 and most legacy charsets)",
    });
  } else if (!bom && fatalUtf8) {
    cands.push({
      encoding: "utf-8",
      score: 0.98,
      confidence: "high",
      reason: "valid UTF-8 with multi-byte sequences (a legacy charset almost never validates)",
    });
  } else if (!bom) {
    const sample = b.subarray(0, Math.min(b.length, 200_000));
    for (const cs of CHARSETS) {
      if (cs.kind === "unicode" || cs.kind === "ascii" || !charsetAvailable(cs)) continue;
      let text: string;
      try {
        text = new TextDecoder(cs.label, { fatal: true }).decode(sample, { stream: sample.length < b.length });
      } catch {
        continue;
      }
      const nonAscii = text.replace(/[\u0000-\u007f]/g, "").length;
      const s = scoreText(cs.label, text, nonAscii);
      if (s && s[0] > 0.05) cands.push({ encoding: cs.id, score: Math.round(s[0] * 100) / 100, confidence: tier(s[0]), reason: s[1] });
    }
    cands.sort((a, c) => c.score - a.score);
    if (cands.length === 0)
      cands.push({
        encoding: "windows-1252",
        score: 0.2,
        confidence: "low",
        reason: "invalid UTF-8; windows-1252 decodes every byte, so it is only a fallback guess",
      });
  }
  report.candidates = cands.slice(0, 6);
  return report;
}
