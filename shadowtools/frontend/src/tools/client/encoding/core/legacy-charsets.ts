/* Character set registry: decoding, validation and table-driven encoding of the legacy charsets (reverse tables are built lazily
 * from the browser's own TextDecoder, so decode and encode always agree with each other). */
import { ERR, fail } from "./errors";
import { checkBytes } from "./bytes";
import { decodeUtfStrict, encodeUtf, scanUtf, type UtfName, type UtfReason, REASON_TEXT } from "./utf";

export type CharsetKind = "unicode" | "ascii" | "latin1" | "single" | "double" | "gb18030";

export interface Charset {
  id: string;
  name: string;
  /** Label given to TextDecoder (WHATWG). */
  label: string;
  kind: CharsetKind;
  /** Bytes that the real standard leaves unassigned although WHATWG maps them to C1 controls. */
  undefinedBytes?: readonly number[];
}

const sb = (id: string, name: string, label: string, undefinedBytes?: readonly number[]): Charset => ({
  id,
  name,
  label,
  kind: "single",
  undefinedBytes,
});

export const CHARSETS: readonly Charset[] = [
  { id: "utf-8", name: "UTF-8", label: "utf-8", kind: "unicode" },
  { id: "utf-16le", name: "UTF-16LE", label: "utf-16le", kind: "unicode" },
  { id: "utf-16be", name: "UTF-16BE", label: "utf-16be", kind: "unicode" },
  { id: "utf-32le", name: "UTF-32LE", label: "utf-32le", kind: "unicode" },
  { id: "utf-32be", name: "UTF-32BE", label: "utf-32be", kind: "unicode" },
  { id: "ascii", name: "US-ASCII", label: "ascii", kind: "ascii" },
  { id: "iso-8859-1", name: "ISO-8859-1 (Latin-1)", label: "iso-8859-1", kind: "latin1" },
  sb("windows-1252", "Windows-1252", "windows-1252", [0x81, 0x8d, 0x8f, 0x90, 0x9d]),
  sb("windows-1251", "Windows-1251", "windows-1251", [0x98]),
  sb("windows-1250", "Windows-1250", "windows-1250", [0x81, 0x83, 0x88, 0x90, 0x98]),
  sb("iso-8859-2", "ISO-8859-2 (Latin-2)", "iso-8859-2"),
  sb("iso-8859-15", "ISO-8859-15 (Latin-9)", "iso-8859-15"),
  sb("koi8-r", "KOI8-R", "koi8-r"),
  sb("tis-620", "TIS-620", "windows-874", [
    ...Array.from({ length: 0x21 }, (_, i) => 0x80 + i),
    0xdb,
    0xdc,
    0xdd,
    0xde,
    0xfc,
    0xfd,
    0xfe,
    0xff,
  ]),
  { id: "shift_jis", name: "Shift_JIS", label: "shift_jis", kind: "double" },
  { id: "euc-jp", name: "EUC-JP", label: "euc-jp", kind: "double" },
  { id: "euc-kr", name: "EUC-KR (UHC)", label: "euc-kr", kind: "double" },
  { id: "gbk", name: "GBK", label: "gbk", kind: "double" },
  { id: "gb18030", name: "GB18030", label: "gb18030", kind: "gb18030" },
  { id: "big5", name: "Big5", label: "big5", kind: "double" },
];

export const CHARSET_IDS = CHARSETS.map((c) => c.id);

export function getCharset(id: string): Charset {
  const cs = CHARSETS.find((c) => c.id === id.toLowerCase());
  if (!cs) return fail("UNKNOWN_CHARSET", ERR.badInput, { detail: `unknown character set "${id}"` });
  return cs;
}

const isUnicode = (cs: Charset) => cs.kind === "unicode";
const decoderCache = new Map<string, TextDecoder>();
function dec(label: string, fatal = false): TextDecoder {
  const key = `${label}:${fatal}`;
  let d = decoderCache.get(key);
  if (!d) {
    d = new TextDecoder(label, { fatal, ignoreBOM: true });
    decoderCache.set(key, d);
  }
  return d;
}

/** True when this runtime can decode the charset (browsers all can; very small ICU builds may not). */
export function charsetAvailable(cs: Charset): boolean {
  if (cs.kind === "unicode" || cs.kind === "ascii" || cs.kind === "latin1") return true;
  try {
    dec(cs.label);
    return true;
  } catch {
    return false;
  }
}

export interface Invalid {
  offset: number;
  length: number;
  reason: string;
  /** Machine reason for the UTF families. */
  code?: UtfReason | "unassigned" | "non-ascii" | "invalid-sequence";
}

export interface DecodeResult {
  text: string;
  invalid: Invalid[];
  invalidCount: number;
}

/** Offset where a fatal TextDecoder first rejects the data, or -1 when the data are valid. */
function firstRejected(label: string, b: Uint8Array): number {
  const full = dec(label, true);
  try {
    full.decode(b);
    return -1;
  } catch {
    /* find the position below */
  }
  const prefixFails = (n: number): boolean => {
    try {
      new TextDecoder(label, { fatal: true, ignoreBOM: true }).decode(b.subarray(0, n), { stream: true });
      return false;
    } catch {
      return true;
    }
  };
  const n = b.length;
  if (!prefixFails(n)) {
    for (let j = n - 1; j >= Math.max(0, n - 3); j--) {
      try {
        new TextDecoder(label, { fatal: true, ignoreBOM: true }).decode(b.subarray(0, j));
        return j;
      } catch {
        /* try a shorter prefix */
      }
    }
    return n - 1;
  }
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (prefixFails(mid)) hi = mid;
    else lo = mid + 1;
  }
  return Math.max(0, lo - 1);
}

const REASON_INVALID: [string, string] = ["byte sequence is not valid in this character set", "លំដាប់បៃមិនត្រឹមត្រូវក្នុងសំណុំតួអក្សរនេះ"];
const REASON_UNASSIGNED: [string, string] = ["byte value is unassigned in this character set", "តម្លៃបៃមិនត្រូវបានកំណត់ក្នុងសំណុំតួអក្សរនេះ"];
const REASON_NON_ASCII: [string, string] = ["byte above 0x7F is not ASCII", "បៃលើសពី 0x7F មិនមែនជា ASCII ទេ"];

const pickReason = (r: readonly [string, string], kh: boolean): string => (kh ? r[1] : r[0]);

/** Decodes bytes and reports invalid spans (lossy decode: invalid spans become U+FFFD). `kh` picks the report language. */
export function decodeBytes(cs: Charset, b: Uint8Array, kh = false): DecodeResult {
  checkBytes(b.length);
  if (isUnicode(cs)) {
    const r = scanUtf(cs.id as UtfName, b);
    return {
      text: r.text,
      invalid: r.issues.map((i) => ({ ...i, reason: pickReason(REASON_TEXT[i.reason], kh), code: i.reason })),
      invalidCount: r.issueCount,
    };
  }
  if (cs.kind === "ascii" || cs.kind === "latin1") {
    const limit = cs.kind === "ascii" ? 0x7f : 0xff;
    const invalid: Invalid[] = [];
    let count = 0;
    let text = "";
    for (let i = 0; i < b.length; i += 0x4000) {
      text += String.fromCharCode(...Array.from(b.subarray(i, i + 0x4000), (x) => (x > limit ? 0xfffd : x)));
    }
    for (let i = 0; i < b.length; i++) {
      if (b[i] > limit) {
        count++;
        if (invalid.length < 200) invalid.push({ offset: i, length: 1, reason: pickReason(REASON_NON_ASCII, kh), code: "non-ascii" });
      }
    }
    return { text, invalid, invalidCount: count };
  }
  const text = dec(cs.label).decode(b);
  const invalid: Invalid[] = [];
  let count = 0;
  const bad = cs.undefinedBytes ? new Set(cs.undefinedBytes) : null;
  if (bad) {
    for (let i = 0; i < b.length; i++) {
      if (bad.has(b[i])) {
        count++;
        if (invalid.length < 200) invalid.push({ offset: i, length: 1, reason: pickReason(REASON_UNASSIGNED, kh), code: "unassigned" });
      }
    }
  }
  if (cs.kind !== "single") {
    const off = firstRejected(cs.label, b);
    if (off >= 0) {
      count++;
      invalid.push({ offset: off, length: 1, reason: pickReason(REASON_INVALID, kh), code: "invalid-sequence" });
      // later errors are counted from the lossy output (U+FFFD in the data itself would be counted too)
      const fffd = (text.match(/\uFFFD/g) ?? []).length;
      count = Math.max(count, fffd);
    }
  }
  return { text, invalid, invalidCount: count };
}

/** Strict decode with a friendly error that includes the offset and surrounding bytes. */
export function decodeStrict(cs: Charset, b: Uint8Array): string {
  if (cs.kind === "unicode") return decodeUtfStrict(cs.id as UtfName, b);
  const r = decodeBytes(cs, b, false);
  if (r.invalid.length) {
    const first = r.invalid.slice().sort((x, y) => x.offset - y.offset)[0];
    const ctx = Array.from(b.subarray(Math.max(0, first.offset - 2), first.offset + 3), (x) => x.toString(16).padStart(2, "0")).join(" ");
    fail(
      "INVALID_BYTES",
      [
        "Invalid {charset} at byte offset {offset}: {reason} (bytes around it: {ctx}).",
        "{charset} មិនត្រឹមត្រូវនៅបៃទីតាំង {offset}៖ {reason} (បៃជុំវិញ៖ {ctx})។",
      ],
      {
        charset: cs.name,
        offset: first.offset,
        reason: first.code === "unassigned" ? REASON_UNASSIGNED[0] : first.code === "non-ascii" ? REASON_NON_ASCII[0] : REASON_INVALID[0],
        ctx,
      },
    );
  }
  return r.text;
}

/* ---------- encoding ---------- */

type Table = { map: Map<number, number>; gb?: { cp: number; ptr: number; len: number }[]; gbSupplementary?: boolean };
const tables = new Map<string, Table>();

const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);

function hasValue(m: Map<number, number>, cp: number, packed: number): void {
  if (!m.has(cp)) m.set(cp, packed);
}

function buildSingle(cs: Charset): Table {
  const d = dec(cs.label);
  const map = new Map<number, number>();
  const bad = new Set(cs.undefinedBytes ?? []);
  const one = new Uint8Array(1);
  for (let x = 0; x < 256; x++) {
    if (bad.has(x)) continue;
    one[0] = x;
    const s = d.decode(one);
    if (s.length === 1 && s !== "\uFFFD") hasValue(map, s.charCodeAt(0), x);
  }
  return { map };
}

function leadsTrails(id: string): { leads: number[]; trails: number[] } {
  switch (id) {
    case "shift_jis":
      return { leads: [...range(0x81, 0x9f), ...range(0xe0, 0xfc)], trails: [...range(0x40, 0x7e), ...range(0x80, 0xfc)] };
    case "euc-kr":
      return { leads: range(0x81, 0xfe), trails: range(0x41, 0xfe) };
    case "big5":
      return { leads: range(0x81, 0xfe), trails: [...range(0x40, 0x7e), ...range(0xa1, 0xfe)] };
    case "euc-jp":
      return { leads: range(0xa1, 0xfe), trails: range(0xa1, 0xfe) };
    default: // gbk / gb18030
      return { leads: range(0x81, 0xfe), trails: [...range(0x40, 0x7e), ...range(0x80, 0xfe)] };
  }
}

const BIG5_LAST = new Set([0x2550, 0x255e, 0x2561, 0x256a, 0x5341, 0x5345]);

function buildDouble(cs: Charset): Table {
  const d = dec(cs.label);
  const map = new Map<number, number>();
  const one = new Uint8Array(1);
  const two = new Uint8Array(2);
  for (let x = 0; x < 0x100; x++) {
    if (cs.kind === "gb18030" && x >= 0x80) continue;
    if (cs.id === "euc-jp" && x >= 0x80) continue;
    one[0] = x;
    const s = d.decode(one);
    if (s.length === 1 && s !== "\uFFFD") hasValue(map, s.charCodeAt(0), x);
  }
  const { leads, trails } = leadsTrails(cs.id);
  for (const l of leads) {
    // Shift_JIS leads 0xED/0xEE (NEC-selected IBM extensions) and Big5 HKSCS leads below 0xA1 are decode-only, like the WHATWG encoders.
    if (cs.id === "shift_jis" && (l === 0xed || l === 0xee)) continue;
    two[0] = l;
    for (const t of trails) {
      two[1] = t;
      const s = d.decode(two);
      if (s.length !== 1 && !(s.length === 2 && s.codePointAt(0)! > 0xffff)) continue;
      const cp = s.codePointAt(0)!;
      if (cp === 0xfffd || cp === 0xe5e5) continue;
      const packed = (l << 8) | t;
      if (cs.id === "big5") {
        if (l < 0xa1) continue;
        if (BIG5_LAST.has(cp)) map.set(cp, packed);
        else hasValue(map, cp, packed);
      } else hasValue(map, cp, packed);
    }
  }
  if (cs.id === "euc-jp") {
    const three = new Uint8Array(2);
    three[0] = 0x8e;
    for (let t = 0xa1; t <= 0xdf; t++) {
      three[1] = t;
      const s = d.decode(three);
      if (s.length === 1 && s !== "\uFFFD") hasValue(map, s.charCodeAt(0), (0x8e << 8) | t);
    }
    const tri = new Uint8Array(3);
    tri[0] = 0x8f;
    for (const l of leads) {
      tri[1] = l;
      for (const t of trails) {
        tri[2] = t;
        const s = d.decode(tri);
        if (s.length === 1 && s !== "\uFFFD") hasValue(map, s.charCodeAt(0), (0x8f << 16) | (l << 8) | t);
      }
    }
  }
  if (cs.id === "shift_jis" || cs.id === "euc-jp") {
    // WHATWG compatibility: YEN SIGN and OVERLINE use the ASCII slots, MINUS SIGN maps to the fullwidth hyphen-minus.
    map.set(0xa5, 0x5c);
    map.set(0x203e, 0x7e);
    const fw = map.get(0xff0d);
    if (fw !== undefined) map.set(0x2212, fw);
  }
  const table: Table = { map };
  if (cs.kind === "gb18030") buildGbRanges(table);
  return table;
}

function gbBytes(ptr: number): [number, number, number, number] {
  const b4 = ptr % 10;
  let r = Math.floor(ptr / 10);
  const b3 = r % 126;
  r = Math.floor(r / 126);
  const b2 = r % 10;
  const b1 = Math.floor(r / 10);
  return [b1 + 0x81, b2 + 0x30, b3 + 0x81, b4 + 0x30];
}

function buildGbRanges(t: Table): void {
  const d = dec("gb18030");
  const four = new Uint8Array(4);
  const runs: { cp: number; ptr: number; len: number }[] = [];
  let cur: { cp: number; ptr: number; len: number } | null = null;
  for (let ptr = 0; ptr < 39420; ptr++) {
    four.set(gbBytes(ptr));
    const s = d.decode(four);
    const cp = s.length === 1 ? s.charCodeAt(0) : -1;
    if (cp < 0 || cp === 0xfffd) {
      cur = null;
      continue;
    }
    if (cur && cur.cp + cur.len === cp && cur.ptr + cur.len === ptr) cur.len++;
    else {
      cur = { cp, ptr, len: 1 };
      runs.push(cur);
    }
  }
  runs.sort((a, b) => a.cp - b.cp);
  t.gb = runs;
  const probe = (cp: number) => d.decode(new Uint8Array(gbBytes(189000 + cp - 0x10000)));
  t.gbSupplementary = probe(0x10000) === "\u{10000}" && probe(0x10ffff) === "\u{10FFFF}";
}

function tableFor(cs: Charset): Table {
  let t = tables.get(cs.id);
  if (!t) {
    t = cs.kind === "single" ? buildSingle(cs) : buildDouble(cs);
    tables.set(cs.id, t);
  }
  return t;
}

function gbFourByte(t: Table, cp: number): number[] | null {
  if (cp >= 0x10000) {
    if (!t.gbSupplementary) return null;
    return gbBytes(189000 + cp - 0x10000);
  }
  const runs = t.gb ?? [];
  let lo = 0;
  let hi = runs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = runs[mid];
    if (cp < r.cp) hi = mid - 1;
    else if (cp >= r.cp + r.len) lo = mid + 1;
    else return gbBytes(r.ptr + (cp - r.cp));
  }
  return null;
}

/** Bytes for one code point, or null when the charset cannot represent it. */
export function encodeCodePoint(cs: Charset, cp: number): number[] | null {
  if (cs.kind === "ascii") return cp < 0x80 ? [cp] : null;
  if (cs.kind === "latin1") return cp < 0x100 ? [cp] : null;
  const t = tableFor(cs);
  const v = t.map.get(cp);
  if (v !== undefined) return v < 0x100 ? [v] : v < 0x10000 ? [v >> 8, v & 255] : [v >> 16, (v >> 8) & 255, v & 255];
  if (cs.kind === "gb18030") return gbFourByte(t, cp);
  return null;
}

export type Unmappable = "error" | "replace" | "skip" | "numeric";

export interface Unmapped {
  /** Index in code points. */
  index: number;
  cp: number;
}

export interface EncodeResult {
  bytes: Uint8Array;
  unmapped: Unmapped[];
}

const hex4 = (cp: number) => `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`;
const ASCII_REPLACEMENT = 0x3f;

/** Encodes text into the charset; unmappable characters are handled per `mode`. */
export function encodeText(cs: Charset, text: string, mode: Unmappable = "error", replacement = "?"): EncodeResult {
  if (cs.kind === "unicode") {
    return { bytes: encodeUtf(cs.id as UtfName, text, { lone: mode === "error" ? "error" : "replace" }), unmapped: [] };
  }
  const out: number[] = [];
  const unmapped: Unmapped[] = [];
  const repBytes = (): number[] => {
    const r: number[] = [];
    for (const ch of replacement || "?") {
      const e = encodeCodePoint(cs, ch.codePointAt(0)!);
      if (e) r.push(...e);
      else return [ASCII_REPLACEMENT];
    }
    return r;
  };
  const rep = mode === "replace" ? repBytes() : [];
  let index = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const e = encodeCodePoint(cs, cp);
    if (e) for (const x of e) out.push(x);
    else {
      unmapped.push({ index, cp });
      if (mode === "error") {
        fail("UNMAPPABLE", ERR.notRepresentable, { char: `${hex4(cp)} ${JSON.stringify(ch)} (position ${index + 1})`, charset: cs.name });
      } else if (mode === "replace") for (const x of rep) out.push(x);
      else if (mode === "numeric") for (const x of `&#${cp};`) out.push(x.charCodeAt(0));
    }
    index++;
    if (out.length > 64 * 1024 * 1024) fail("OUTPUT_TOO_LARGE", ERR.tooLarge, { limit: "32 MiB" });
  }
  return { bytes: Uint8Array.from(out), unmapped };
}

/** Characters (by code point) the charset can encode among the first 0x3000 ... used by the detector to sanity check tables. */
export const tableSize = (cs: Charset): number =>
  cs.kind === "unicode" || cs.kind === "ascii" || cs.kind === "latin1" ? 0 : tableFor(cs).map.size;
