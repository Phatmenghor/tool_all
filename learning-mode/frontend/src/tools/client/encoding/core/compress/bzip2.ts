/* Bzip2 decoder in pure TypeScript: Huffman, MTF, RLE, inverse BWT, multi-block, multi-stream and CRC verification. */
import { Guard, Sink, corrupt } from "./guard";

const BLOCK_MAGIC_HI = 0x314159;
const BLOCK_MAGIC_LO = 0x265359;
const END_MAGIC_HI = 0x177245;
const END_MAGIC_LO = 0x385090;

let crcTab: Uint32Array | undefined;
function bzCrc(data: Uint8Array, start: number, end: number): number {
  if (!crcTab) {
    crcTab = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i << 24;
      for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1;
      crcTab[i] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = ((c << 8) ^ crcTab[((c >>> 24) ^ data[i]) & 255]) >>> 0;
  return ~c >>> 0;
}

class Bits {
  pos = 0;
  private acc = 0;
  private n = 0;
  constructor(readonly buf: Uint8Array) {}
  /** Reads up to 24 bits, MSB first. */
  read(count: number): number {
    while (this.n < count) {
      if (this.pos >= this.buf.length) corrupt("Bzip2", "unexpected end of data");
      this.acc = (this.acc << 8) | this.buf[this.pos++];
      this.n += 8;
    }
    this.n -= count;
    const v = this.acc >>> this.n;
    this.acc &= (1 << this.n) - 1;
    return v;
  }
  bit(): number {
    return this.read(1);
  }
  alignByte(): void {
    this.n -= this.n % 8;
    this.acc &= (1 << this.n) - 1;
  }
  bytesLeft(): number {
    return this.buf.length - this.pos + this.n / 8;
  }
  peekByteAligned(): number {
    return this.n >= 8 ? (this.acc >>> (this.n - 8)) & 255 : this.buf[this.pos];
  }
}

interface Table {
  min: number;
  max: number;
  limit: Int32Array;
  base: Int32Array;
  perm: Int32Array;
}

function makeTable(lengths: Uint8Array, alpha: number): Table {
  let min = 32;
  let max = 0;
  for (let i = 0; i < alpha; i++) {
    if (lengths[i] > max) max = lengths[i];
    if (lengths[i] < min) min = lengths[i];
  }
  const perm = new Int32Array(alpha);
  let pp = 0;
  for (let l = min; l <= max; l++) for (let i = 0; i < alpha; i++) if (lengths[i] === l) perm[pp++] = i;
  const base = new Int32Array(23);
  const limit = new Int32Array(23);
  for (let i = 0; i < alpha; i++) base[lengths[i] + 1]++;
  for (let i = 1; i < 23; i++) base[i] += base[i - 1];
  let vec = 0;
  for (let i = min; i <= max; i++) {
    vec += base[i + 1] - base[i];
    limit[i] = vec - 1;
    vec <<= 1;
  }
  for (let i = min + 1; i <= max; i++) base[i] = ((limit[i - 1] + 1) << 1) - base[i];
  return { min, max, limit, base, perm };
}

function readBlock(br: Bits, level: number): { tt: Uint32Array; length: number; origPtr: number; crc: number } {
  const crc = br.read(16) * 65536 + br.read(16);
  if (br.bit()) corrupt("Bzip2", "randomised blocks are not supported (obsolete since bzip2 0.9.5)");
  const origPtr = br.read(24);
  const used = br.read(16);
  const seq: number[] = [];
  for (let i = 0; i < 16; i++) {
    if (used & (0x8000 >>> i)) {
      const bits = br.read(16);
      for (let j = 0; j < 16; j++) if (bits & (0x8000 >>> j)) seq.push(i * 16 + j);
    }
  }
  if (seq.length === 0) corrupt("Bzip2", "block uses no symbols");
  const alpha = seq.length + 2;
  const nGroups = br.read(3);
  if (nGroups < 2 || nGroups > 6) corrupt("Bzip2", "invalid number of Huffman tables");
  const nSel = br.read(15);
  if (nSel < 1) corrupt("Bzip2", "no selectors");
  const mtfSel = Array.from({ length: nGroups }, (_, i) => i);
  const selectors = new Uint8Array(nSel);
  for (let i = 0; i < nSel; i++) {
    let j = 0;
    while (br.bit()) if (++j >= nGroups) corrupt("Bzip2", "invalid selector");
    const v = mtfSel[j];
    mtfSel.splice(j, 1);
    mtfSel.unshift(v);
    selectors[i] = v;
  }
  const tables: Table[] = [];
  for (let t = 0; t < nGroups; t++) {
    const lens = new Uint8Array(alpha);
    let cur = br.read(5);
    for (let i = 0; i < alpha; i++) {
      for (;;) {
        if (cur < 1 || cur > 20) corrupt("Bzip2", "invalid Huffman code length");
        if (!br.bit()) break;
        cur += br.bit() ? -1 : 1;
      }
      lens[i] = cur;
    }
    tables.push(makeTable(lens, alpha));
  }
  const maxBlock = level * 100000;
  const tt = new Uint32Array(maxBlock);
  const counts = new Int32Array(256);
  const eob = alpha - 1;
  const mtf = Uint8Array.from({ length: seq.length }, (_, i) => i);
  let n = 0;
  let sel = 0;
  let left = 0;
  let table = tables[0];
  let runLen = 0;
  let runBit = 1;
  const flushRun = () => {
    if (!runLen) return;
    if (n + runLen > maxBlock) corrupt("Bzip2", "block overflow");
    const b = seq[mtf[0]];
    counts[b] += runLen;
    tt.fill(b, n, n + runLen);
    n += runLen;
    runLen = 0;
    runBit = 1;
  };
  for (;;) {
    if (left === 0) {
      if (sel >= nSel) corrupt("Bzip2", "ran out of selectors");
      table = tables[selectors[sel++]];
      left = 50;
    }
    left--;
    let len = table.min;
    let code = br.read(len);
    while (code > table.limit[len]) {
      if (++len > table.max) corrupt("Bzip2", "invalid Huffman code");
      code = (code << 1) | br.bit();
    }
    const idx = code - table.base[len];
    if (idx < 0 || idx >= alpha) corrupt("Bzip2", "invalid Huffman code");
    const sym = table.perm[idx];
    if (sym <= 1) {
      runLen += runBit << sym;
      runBit <<= 1;
      if (runLen > maxBlock) corrupt("Bzip2", "run exceeds the block size");
      continue;
    }
    flushRun();
    if (sym === eob) break;
    const k = sym - 1;
    const v = mtf[k];
    mtf.copyWithin(1, 0, k);
    mtf[0] = v;
    if (n >= maxBlock) corrupt("Bzip2", "block overflow");
    const b = seq[v];
    counts[b]++;
    tt[n++] = b;
  }
  if (origPtr >= n) corrupt("Bzip2", "invalid BWT origin pointer");
  const cftab = new Int32Array(256);
  let sum = 0;
  for (let i = 0; i < 256; i++) {
    cftab[i] = sum;
    sum += counts[i];
  }
  for (let i = 0; i < n; i++) {
    const b = tt[i] & 255;
    tt[cftab[b]++] |= i << 8;
  }
  return { tt, length: n, origPtr, crc };
}

function emitBlock(sink: Sink, tt: Uint32Array, n: number, origPtr: number): void {
  let pos = tt[origPtr] >>> 8;
  let prev = -1;
  let run = 0;
  for (let i = 0; i < n; i++) {
    const e = tt[pos];
    const b = e & 255;
    pos = e >>> 8;
    if (run === 4) {
      sink.reserve(b);
      for (let k = 0; k < b; k++) sink.buf[sink.len++] = prev;
      run = 0;
      prev = -1;
      continue;
    }
    if (b === prev) run++;
    else {
      run = 1;
      prev = b;
    }
    sink.push(b);
  }
}

/** Decodes one or more concatenated bzip2 streams. */
export function bzip2Decompress(
  src: Uint8Array,
  guard: Guard = new Guard(src.length),
): { data: Uint8Array; blocks: number; level: number; streams: number } {
  const sink = new Sink(guard);
  const br = new Bits(src);
  let blocks = 0;
  let streams = 0;
  let level = 0;
  while (br.bytesLeft() > 0) {
    if (streams > 0 && br.peekByteAligned() !== 0x42) break;
    if (br.read(8) !== 0x42 || br.read(8) !== 0x5a || br.read(8) !== 0x68) corrupt("Bzip2", 'missing "BZh" header');
    level = br.read(8) - 0x30;
    if (level < 1 || level > 9) corrupt("Bzip2", "invalid block size (expected BZh1 to BZh9)");
    let combined = 0;
    for (;;) {
      const hi = br.read(24);
      const lo = br.read(24);
      if (hi === END_MAGIC_HI && lo === END_MAGIC_LO) {
        const stored = br.read(16) * 65536 + br.read(16);
        if (stored !== combined) corrupt("Bzip2", "stream CRC mismatch");
        br.alignByte();
        break;
      }
      if (hi !== BLOCK_MAGIC_HI || lo !== BLOCK_MAGIC_LO) corrupt("Bzip2", "bad block signature");
      const blk = readBlock(br, level);
      const start = sink.len;
      emitBlock(sink, blk.tt, blk.length, blk.origPtr);
      if (bzCrc(sink.buf, start, sink.len) !== blk.crc) corrupt("Bzip2", "block CRC mismatch");
      combined = (((combined << 1) | (combined >>> 31)) ^ blk.crc) >>> 0;
      blocks++;
    }
    streams++;
  }
  if (streams === 0) corrupt("Bzip2", 'missing "BZh" header');
  return { data: sink.result(), blocks, level, streams };
}
