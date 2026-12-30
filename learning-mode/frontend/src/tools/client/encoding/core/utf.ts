/* Strict UTF-8 / UTF-16 / UTF-32 codecs with exact error positions, plus byte order mark signatures. */
import { ERR, fail } from "./errors";
import { LIMITS, checkBytes } from "./bytes";

export type UtfName = "utf-8" | "utf-16le" | "utf-16be" | "utf-32le" | "utf-32be";
export type UtfReason =
  | "overlong"
  | "surrogate"
  | "too-large"
  | "stray-continuation"
  | "truncated"
  | "bad-continuation"
  | "invalid-lead"
  | "lone-high-surrogate"
  | "lone-low-surrogate"
  | "odd-length";

export interface UtfIssue {
  offset: number;
  length: number;
  reason: UtfReason;
}

export interface UtfScan {
  text: string;
  issues: UtfIssue[];
  /** Total number of issues (the list is capped). */
  issueCount: number;
}

const MAX_ISSUES = 200;

/** Human description of a decoding problem, used in friendly errors and reports. */
export const REASON_TEXT: Record<UtfReason, readonly [string, string]> = {
  overlong: ["overlong encoding (a shorter form exists)", "ការអ៊ិនកូដវែងហួសចាំបាច់ (មានទម្រង់ខ្លីជាង)"],
  surrogate: ["a surrogate code point (U+D800-U+DFFF) is not allowed here", "កូដ surrogate (U+D800-U+DFFF) មិនអនុញ្ញាតនៅទីនេះទេ"],
  "too-large": ["code point above U+10FFFF", "កូដខ្ពស់ជាង U+10FFFF"],
  "stray-continuation": ["continuation byte without a lead byte", "បៃបន្តដោយគ្មានបៃចាប់ផ្តើម"],
  truncated: ["sequence is cut off at the end of the data", "លំដាប់ត្រូវបានកាត់ត្រង់ចុងទិន្នន័យ"],
  "bad-continuation": ["a continuation byte (10xxxxxx) was expected", "រំពឹងថាមានបៃបន្ត (10xxxxxx)"],
  "invalid-lead": ["byte value that never occurs in UTF-8", "តម្លៃបៃដែលមិនដែលមានក្នុង UTF-8"],
  "lone-high-surrogate": ["high surrogate without a following low surrogate", "high surrogate ដែលគ្មាន low surrogate តាមក្រោយ"],
  "lone-low-surrogate": ["low surrogate without a preceding high surrogate", "low surrogate ដែលគ្មាន high surrogate នៅមុខ"],
  "odd-length": ["odd number of bytes (a 16-bit unit is incomplete)", "ចំនួនបៃសេស (ឯកតា 16 ប៊ីតមិនពេញលេញ)"],
};

const FFFD = "\uFFFD";

function push(issues: UtfIssue[], state: { n: number }, offset: number, length: number, reason: UtfReason): void {
  state.n++;
  if (issues.length < MAX_ISSUES) issues.push({ offset, length, reason });
}

/** Scans UTF-8 bytes following the "maximal subpart" rule: every ill-formed span becomes one U+FFFD. */
export function scanUtf8(b: Uint8Array): UtfScan {
  const issues: UtfIssue[] = [];
  const st = { n: 0 };
  const chunks: string[] = [];
  let run: number[] = [];
  const flush = () => {
    if (run.length) chunks.push(String.fromCodePoint(...run));
    run = [];
  };
  const n = b.length;
  let i = 0;
  while (i < n) {
    const c = b[i];
    if (c < 0x80) {
      run.push(c);
      i++;
    } else {
      let need = 0;
      let lo = 0x80;
      let hi = 0xbf;
      let cp = 0;
      let bad: UtfReason | null = null;
      if (c >= 0xc2 && c <= 0xdf) [need, cp] = [1, c & 0x1f];
      else if (c >= 0xe0 && c <= 0xef) {
        need = 2;
        cp = c & 0x0f;
        if (c === 0xe0) lo = 0xa0;
        if (c === 0xed) hi = 0x9f;
      } else if (c >= 0xf0 && c <= 0xf4) {
        need = 3;
        cp = c & 0x07;
        if (c === 0xf0) lo = 0x90;
        if (c === 0xf4) hi = 0x8f;
      } else bad = c < 0xc0 ? "stray-continuation" : c <= 0xc1 ? "overlong" : "invalid-lead";
      if (bad) {
        push(issues, st, i, 1, bad);
        run.push(0xfffd);
        i++;
      } else {
        let j = 1;
        let reason: UtfReason | null = null;
        for (; j <= need; j++) {
          if (i + j >= n) {
            reason = "truncated";
            break;
          }
          const x = b[i + j];
          const l = j === 1 ? lo : 0x80;
          const h = j === 1 ? hi : 0xbf;
          if (x < l || x > h) {
            if (x >= 0x80 && x <= 0xbf && j === 1) {
              reason = c === 0xed ? "surrogate" : c >= 0xf4 && x > 0x8f ? "too-large" : "overlong";
            } else reason = "bad-continuation";
            break;
          }
          cp = (cp << 6) | (x & 0x3f);
        }
        if (reason) {
          push(issues, st, i, j, reason);
          run.push(0xfffd);
          i += j;
        } else {
          run.push(cp);
          i += need + 1;
        }
      }
    }
    if (run.length >= 0x2000) flush();
  }
  flush();
  return { text: chunks.join(""), issues, issueCount: st.n };
}

function scanUtf16(b: Uint8Array, le: boolean): UtfScan {
  const issues: UtfIssue[] = [];
  const st = { n: 0 };
  const units = b.length >> 1;
  const out: number[] = [];
  const chunks: string[] = [];
  const unit = (k: number) => (le ? b[2 * k] | (b[2 * k + 1] << 8) : (b[2 * k] << 8) | b[2 * k + 1]);
  for (let k = 0; k < units; k++) {
    const u = unit(k);
    if (u >= 0xd800 && u <= 0xdbff) {
      const v = k + 1 < units ? unit(k + 1) : -1;
      if (v >= 0xdc00 && v <= 0xdfff) {
        out.push(u, v);
        k++;
      } else {
        push(issues, st, 2 * k, 2, "lone-high-surrogate");
        out.push(0xfffd);
      }
    } else if (u >= 0xdc00 && u <= 0xdfff) {
      push(issues, st, 2 * k, 2, "lone-low-surrogate");
      out.push(0xfffd);
    } else out.push(u);
    if (out.length >= 0x2000) {
      chunks.push(String.fromCharCode(...out));
      out.length = 0;
    }
  }
  if (b.length & 1) {
    push(issues, st, b.length - 1, 1, "odd-length");
    out.push(0xfffd);
  }
  chunks.push(String.fromCharCode(...out));
  return { text: chunks.join(""), issues, issueCount: st.n };
}

function scanUtf32(b: Uint8Array, le: boolean): UtfScan {
  const issues: UtfIssue[] = [];
  const st = { n: 0 };
  const chunks: string[] = [];
  let run: number[] = [];
  const count = b.length >> 2;
  for (let k = 0; k < count; k++) {
    const o = 4 * k;
    const v = le
      ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0
      : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
    if (v > 0x10ffff) {
      push(issues, st, o, 4, "too-large");
      run.push(0xfffd);
    } else if (v >= 0xd800 && v <= 0xdfff) {
      push(issues, st, o, 4, "surrogate");
      run.push(0xfffd);
    } else run.push(v);
    if (run.length >= 0x2000) {
      chunks.push(String.fromCodePoint(...run));
      run = [];
    }
  }
  if (b.length & 3) {
    push(issues, st, count * 4, b.length & 3, "truncated");
    run.push(0xfffd);
  }
  chunks.push(String.fromCodePoint(...run));
  return { text: chunks.join(""), issues, issueCount: st.n };
}

/** Decodes bytes (lossy: invalid spans become U+FFFD) and reports every problem. */
export function scanUtf(name: UtfName, b: Uint8Array): UtfScan {
  checkBytes(b.length);
  switch (name) {
    case "utf-8": {
      try {
        return { text: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b), issues: [], issueCount: 0 };
      } catch {
        return scanUtf8(b);
      }
    }
    case "utf-16le":
      return scanUtf16(b, true);
    case "utf-16be":
      return scanUtf16(b, false);
    case "utf-32le":
      return scanUtf32(b, true);
    default:
      return scanUtf32(b, false);
  }
}

const unitSize = (name: UtfName) => (name === "utf-8" ? 1 : name.startsWith("utf-16") ? 2 : 4);
export const utfUnitSize = unitSize;

/** Strict decode: a friendly bilingual error with the byte offset of the first problem. */
export function decodeUtfStrict(name: UtfName, b: Uint8Array): string {
  const r = scanUtf(name, b);
  if (r.issues.length) {
    const first = r.issues[0];
    fail("INVALID_BYTES", ["Invalid {charset} at byte offset {offset}: {reason}.", "{charset} មិនត្រឹមត្រូវនៅបៃទីតាំង {offset}៖ {reason}។"], {
      charset: name.toUpperCase(),
      offset: first.offset,
      reason: REASON_TEXT[first.reason][0],
    });
  }
  return r.text;
}

/** Index (UTF-16 unit) of the first lone surrogate, or -1. */
export function findLoneSurrogate(s: string): number {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) i++;
      else return i;
    } else if (c >= 0xdc00 && c <= 0xdfff) return i;
  }
  return -1;
}

export type LoneMode = "error" | "replace";

/** Replaces every lone surrogate with U+FFFD. */
export const replaceLoneSurrogates = (s: string): string =>
  s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, FFFD);

function guardLone(text: string, lone: LoneMode): string {
  const at = findLoneSurrogate(text);
  if (at < 0) return text;
  if (lone === "replace") return replaceLoneSurrogates(text);
  return fail(
    "LONE_SURROGATE",
    [
      "The text contains a lone surrogate U+{code} at position {pos}, which no UTF can encode.",
      "អត្ថបទមាន surrogate តែឯង U+{code} នៅទីតាំង {pos} ដែល UTF មិនអាចអ៊ិនកូដបាន។",
    ],
    {
      code: text.charCodeAt(at).toString(16).toUpperCase(),
      pos: at,
    },
  );
}

export const BOM_BYTES: Record<UtfName, number[]> = {
  "utf-8": [0xef, 0xbb, 0xbf],
  "utf-16le": [0xff, 0xfe],
  "utf-16be": [0xfe, 0xff],
  "utf-32le": [0xff, 0xfe, 0, 0],
  "utf-32be": [0, 0, 0xfe, 0xff],
};

/** Encodes text; the BOM is written when requested. */
export function encodeUtf(name: UtfName, text: string, opts: { bom?: boolean; lone?: LoneMode } = {}): Uint8Array {
  const t = guardLone(text, opts.lone ?? "error");
  const bom = opts.bom ? BOM_BYTES[name] : [];
  let body: Uint8Array;
  if (name === "utf-8") body = new TextEncoder().encode(t);
  else if (name.startsWith("utf-16")) {
    const le = name === "utf-16le";
    body = new Uint8Array(t.length * 2);
    for (let i = 0; i < t.length; i++) {
      const u = t.charCodeAt(i);
      body[2 * i] = le ? u & 255 : u >> 8;
      body[2 * i + 1] = le ? u >> 8 : u & 255;
    }
  } else {
    const le = name === "utf-32le";
    const cps = Array.from(t, (c) => c.codePointAt(0)!);
    body = new Uint8Array(cps.length * 4);
    cps.forEach((cp, i) => {
      const o = 4 * i;
      const bytes = [cp >>> 24, (cp >> 16) & 255, (cp >> 8) & 255, cp & 255];
      if (le) bytes.reverse();
      body.set(bytes, o);
    });
  }
  if (body.length + bom.length > LIMITS.outputBytes) fail("OUTPUT_TOO_LARGE", ERR.tooLarge, { limit: "32 MiB" });
  const out = new Uint8Array(bom.length + body.length);
  out.set(bom, 0);
  out.set(body, bom.length);
  return out;
}

export interface BomSignature {
  name: string;
  bytes: number[];
  /** Short note for the report. */
  note: string;
  /** True for the BOMs that are in common use today. */
  common: boolean;
}

/** Known signatures ordered so that longer ones win (UTF-32LE before UTF-16LE). */
export const BOM_SIGNATURES: BomSignature[] = [
  { name: "UTF-8", bytes: [0xef, 0xbb, 0xbf], note: "U+FEFF encoded as UTF-8", common: true },
  {
    name: "UTF-32LE",
    bytes: [0xff, 0xfe, 0x00, 0x00],
    note: "U+FEFF as little-endian 32-bit (can also be UTF-16LE followed by U+0000)",
    common: true,
  },
  { name: "UTF-32BE", bytes: [0x00, 0x00, 0xfe, 0xff], note: "U+FEFF as big-endian 32-bit", common: true },
  { name: "UTF-16LE", bytes: [0xff, 0xfe], note: "U+FEFF as little-endian 16-bit", common: true },
  { name: "UTF-16BE", bytes: [0xfe, 0xff], note: "U+FEFF as big-endian 16-bit", common: true },
  { name: "UTF-EBCDIC", bytes: [0xdd, 0x73, 0x66, 0x73], note: "UTF-EBCDIC signature", common: false },
  { name: "GB18030", bytes: [0x84, 0x31, 0x95, 0x33], note: "U+FEFF as a GB18030 four-byte sequence", common: false },
  { name: "UTF-1", bytes: [0xf7, 0x64, 0x4c], note: "obsolete UTF-1 signature", common: false },
  { name: "BOCU-1", bytes: [0xfb, 0xee, 0x28], note: "BOCU-1 signature (an optional 0xFF may follow)", common: false },
  { name: "SCSU", bytes: [0x0e, 0xfe, 0xff], note: "SCSU signature", common: false },
  { name: "UTF-7", bytes: [0x2b, 0x2f, 0x76, 0x38], note: "UTF-7 signature (+/v8)", common: false },
  { name: "UTF-7", bytes: [0x2b, 0x2f, 0x76, 0x39], note: "UTF-7 signature (+/v9)", common: false },
  { name: "UTF-7", bytes: [0x2b, 0x2f, 0x76, 0x2b], note: "UTF-7 signature (+/v+)", common: false },
  { name: "UTF-7", bytes: [0x2b, 0x2f, 0x76, 0x2f], note: "UTF-7 signature (+/v/)", common: false },
];

/** The BOM signature at the start of the bytes, or null. */
export function findBom(b: Uint8Array): BomSignature | null {
  for (const sig of BOM_SIGNATURES) {
    if (b.length >= sig.bytes.length && sig.bytes.every((x, i) => b[i] === x)) return sig;
  }
  return null;
}
