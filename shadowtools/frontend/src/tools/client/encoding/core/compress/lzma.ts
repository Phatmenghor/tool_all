/* LZMA1 decoder (the .lzma "alone" container and raw streams) with a proper range decoder, in pure TypeScript. */
import { Guard, corrupt } from "./guard";

export interface LzmaProps {
  lc: number;
  lp: number;
  pb: number;
}

const POS_STATES_MAX = 16;
const END_POS_MODEL = 14;
const FULL_DISTANCES = 128;

class RangeDecoder {
  range = 0xffffffff;
  code = 0;
  pos: number;
  constructor(
    readonly src: Uint8Array,
    start: number,
  ) {
    this.pos = start;
    if (this.src.length - start < 5 || this.src[start] !== 0) corrupt("LZMA", "invalid range coder header");
    for (let i = 1; i < 5; i++) this.code = ((this.code << 8) | this.src[start + i]) >>> 0;
    this.pos = start + 5;
    if (this.code === this.range) corrupt("LZMA", "invalid range coder header");
  }
  private norm(): void {
    if (this.range < 0x1000000) {
      if (this.pos >= this.src.length) corrupt("LZMA", "unexpected end of data");
      this.range = (this.range << 8) >>> 0;
      this.code = ((this.code << 8) | this.src[this.pos++]) >>> 0;
    }
  }
  bit(p: Uint16Array, i: number): number {
    const prob = p[i];
    const bound = (this.range >>> 11) * prob;
    let b: number;
    if (this.code < bound) {
      this.range = bound;
      p[i] = prob + ((2048 - prob) >>> 5);
      b = 0;
    } else {
      this.range -= bound;
      this.code -= bound;
      p[i] = prob - (prob >>> 5);
      b = 1;
    }
    this.norm();
    return b;
  }
  direct(n: number): number {
    let res = 0;
    for (let i = 0; i < n; i++) {
      this.range >>>= 1;
      let b = 0;
      if (this.code >= this.range) {
        this.code -= this.range;
        b = 1;
      }
      res = ((res << 1) | b) >>> 0;
      this.norm();
    }
    return res;
  }
  tree(p: Uint16Array, off: number, bits: number): number {
    let m = 1;
    for (let i = 0; i < bits; i++) m = (m << 1) | this.bit(p, off + m);
    return m - (1 << bits);
  }
  reverse(p: Uint16Array, off: number, bits: number): number {
    let m = 1;
    let sym = 0;
    for (let i = 0; i < bits; i++) {
      const b = this.bit(p, off + m);
      m = (m << 1) | b;
      sym |= b << i;
    }
    return sym;
  }
}

class LenDecoder {
  choice = new Uint16Array(2).fill(1024);
  low = new Uint16Array(POS_STATES_MAX << 3).fill(1024);
  mid = new Uint16Array(POS_STATES_MAX << 3).fill(1024);
  high = new Uint16Array(256).fill(1024);
  decode(rc: RangeDecoder, posState: number): number {
    if (!rc.bit(this.choice, 0)) return rc.tree(this.low, posState << 3, 3);
    if (!rc.bit(this.choice, 1)) return 8 + rc.tree(this.mid, posState << 3, 3);
    return 16 + rc.tree(this.high, 0, 8);
  }
}

export function lzmaParseProps(d: number): LzmaProps {
  if (d >= 9 * 5 * 5) corrupt("LZMA", "invalid properties byte");
  return { lc: d % 9, pb: Math.floor(d / 45), lp: Math.floor(d / 9) % 5 };
}

export interface LzmaResult {
  data: Uint8Array;
  endMarker: boolean;
  consumed: number;
}

/** Decodes a raw LZMA1 stream. `size` is the exact output size, or null when the stream ends with an end marker. */
export function lzmaDecodeRaw(
  src: Uint8Array,
  start: number,
  props: LzmaProps,
  _dictSize: number,
  size: number | null,
  guard: Guard,
): LzmaResult {
  const { lc, lp, pb } = props;
  if (size !== null) guard.limit(size);
  let out = new Uint8Array(size ?? 1 << 16);
  let pos = 0;
  const rc = new RangeDecoder(src, start);
  const isMatch = new Uint16Array(12 << 4).fill(1024);
  const isRep = new Uint16Array(12).fill(1024);
  const isRepG0 = new Uint16Array(12).fill(1024);
  const isRepG1 = new Uint16Array(12).fill(1024);
  const isRepG2 = new Uint16Array(12).fill(1024);
  const isRep0Long = new Uint16Array(12 << 4).fill(1024);
  const posSlot = new Uint16Array(4 << 6).fill(1024);
  const posDec = new Uint16Array(1 + FULL_DISTANCES - END_POS_MODEL).fill(1024);
  const align = new Uint16Array(16).fill(1024);
  const lenDec = new LenDecoder();
  const repLenDec = new LenDecoder();
  const lit = new Uint16Array(0x300 << (lc + lp)).fill(1024);
  let state = 0;
  let rep0 = 0;
  let rep1 = 0;
  let rep2 = 0;
  let rep3 = 0;
  let endMarker = false;
  const ensure = (extra: number) => {
    if (size !== null) return;
    if (pos + extra > out.length) {
      guard.limit(pos + extra);
      const next = new Uint8Array(Math.min(Math.max(out.length * 2, pos + extra), guard.max));
      next.set(out.subarray(0, pos));
      out = next;
    }
  };
  while (size === null || pos < size) {
    const posState = pos & ((1 << pb) - 1);
    if (!rc.bit(isMatch, (state << 4) + posState)) {
      ensure(1);
      const prev = pos > 0 ? out[pos - 1] : 0;
      const base = 0x300 * (((pos & ((1 << lp) - 1)) << lc) + (prev >>> (8 - lc)));
      let sym = 1;
      if (state >= 7) {
        let mb = out[pos - rep0 - 1];
        do {
          const matchBit = (mb >>> 7) & 1;
          mb <<= 1;
          const b = rc.bit(lit, base + ((1 + matchBit) << 8) + sym);
          sym = (sym << 1) | b;
          if (matchBit !== b) break;
        } while (sym < 0x100);
      }
      while (sym < 0x100) sym = (sym << 1) | rc.bit(lit, base + sym);
      out[pos++] = sym & 255;
      state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6;
      continue;
    }
    let len: number;
    if (rc.bit(isRep, state)) {
      if (pos === 0) corrupt("LZMA", "repeat match at the start of the stream");
      if (!rc.bit(isRepG0, state)) {
        if (!rc.bit(isRep0Long, (state << 4) + posState)) {
          if (rep0 >= pos) corrupt("LZMA", "distance exceeds the data decoded so far");
          ensure(1);
          out[pos] = out[pos - rep0 - 1];
          pos++;
          state = state < 7 ? 9 : 11;
          continue;
        }
      } else {
        let dist: number;
        if (!rc.bit(isRepG1, state)) dist = rep1;
        else {
          if (!rc.bit(isRepG2, state)) dist = rep2;
          else {
            dist = rep3;
            rep3 = rep2;
          }
          rep2 = rep1;
        }
        rep1 = rep0;
        rep0 = dist;
      }
      len = repLenDec.decode(rc, posState);
      state = state < 7 ? 8 : 11;
    } else {
      rep3 = rep2;
      rep2 = rep1;
      rep1 = rep0;
      len = lenDec.decode(rc, posState);
      state = state < 7 ? 7 : 10;
      const slot = rc.tree(posSlot, Math.min(len, 3) << 6, 6);
      if (slot < 4) rep0 = slot;
      else {
        const nd = (slot >>> 1) - 1;
        let dist = ((2 | (slot & 1)) << nd) >>> 0;
        if (slot < END_POS_MODEL) dist += rc.reverse(posDec, dist - slot, nd);
        else {
          dist = (dist + (rc.direct(nd - 4) << 4)) >>> 0;
          dist = (dist + rc.reverse(align, 0, 4)) >>> 0;
        }
        rep0 = dist;
        if (rep0 === 0xffffffff) {
          endMarker = true;
          break;
        }
      }
    }
    len += 2;
    if (rep0 >= pos) corrupt("LZMA", "distance exceeds the data decoded so far");
    if (size !== null && pos + len > size) corrupt("LZMA", "match runs past the declared size");
    ensure(len);
    let from = pos - rep0 - 1;
    for (let k = 0; k < len; k++) out[pos++] = out[from++];
  }
  if (size === null && !endMarker) corrupt("LZMA", "missing end marker");
  return { data: size === null ? out.slice(0, pos) : out, endMarker, consumed: rc.pos - start };
}

export interface LzmaAloneInfo {
  lc: number;
  lp: number;
  pb: number;
  dictSize: number;
  declaredSize: number | null;
  endMarker: boolean;
}

/** Heuristic check that the first bytes look like a .lzma header (properties, power-of-two or 4 KiB-multiple dictionary, sane size). */
export function looksLikeLzmaAlone(b: Uint8Array): boolean {
  if (b.length < 14 || b[0] >= 225 || b[13] !== 0) return false;
  const dict = (b[1] | (b[2] << 8) | (b[3] << 16) | (b[4] << 24)) >>> 0;
  const dictOk = dict >= 4096 && ((dict & (dict - 1)) === 0 || dict % 4096 === 0);
  const unknown = b.subarray(5, 13).every((x) => x === 255);
  const known = b[9] === 0 && b[10] === 0 && b[11] === 0 && b[12] === 0;
  return dictOk && (unknown || known);
}

/** Decodes a .lzma ("LZMA alone") file: 13-byte header + range coded data. */
export function lzmaDecompressAlone(src: Uint8Array, guard: Guard = new Guard(src.length)): { data: Uint8Array; info: LzmaAloneInfo } {
  if (src.length < 13) corrupt("LZMA", "the .lzma header is truncated");
  const props = lzmaParseProps(src[0]);
  const dictSize = (src[1] | (src[2] << 8) | (src[3] << 16) | (src[4] << 24)) >>> 0;
  const lo = (src[5] | (src[6] << 8) | (src[7] << 16) | (src[8] << 24)) >>> 0;
  const hi = (src[9] | (src[10] << 8) | (src[11] << 16) | (src[12] << 24)) >>> 0;
  const unknown = lo === 0xffffffff && hi === 0xffffffff;
  if (!unknown && hi > 0x1fffff) corrupt("LZMA", "declared size is unreasonably large");
  const declared = unknown ? null : hi * 2 ** 32 + lo;
  const res = lzmaDecodeRaw(src, 13, props, dictSize, declared, guard);
  return { data: res.data, info: { ...props, dictSize, declaredSize: declared, endMarker: res.endMarker } };
}
