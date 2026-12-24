/* Zstandard frame structure inspector (RFC 8878): header fields and block walk, without decompressing. */
import { corrupt } from "./guard";

export interface ZstdFrameInfo {
  frames: number;
  skippableFrames: number;
  windowSize: number | null;
  contentSize: number | null;
  singleSegment: boolean;
  dictionaryId: number;
  contentChecksum: boolean;
  blocks: number;
  rawBlocks: number;
  rleBlocks: number;
  compressedBlocks: number;
  compressedPayloadBytes: number;
  consumedBytes: number;
}

const FCS_BYTES = [0, 2, 4, 8];

/** Walks the zstd frame(s) of `b` using block headers only. Throws a corrupt-data error on a malformed structure. */
export function inspectZstd(b: Uint8Array): ZstdFrameInfo {
  const info: ZstdFrameInfo = {
    frames: 0,
    skippableFrames: 0,
    windowSize: null,
    contentSize: null,
    singleSegment: false,
    dictionaryId: 0,
    contentChecksum: false,
    blocks: 0,
    rawBlocks: 0,
    rleBlocks: 0,
    compressedBlocks: 0,
    compressedPayloadBytes: 0,
    consumedBytes: 0,
  };
  let p = 0;
  const need = (n: number) => {
    if (p + n > b.length) corrupt("Zstandard", "frame is truncated");
  };
  const le = (at: number, n: number) => {
    let v = 0;
    for (let i = n - 1; i >= 0; i--) v = v * 256 + b[at + i];
    return v;
  };
  while (p < b.length) {
    need(4);
    const magic = le(p, 4);
    if (magic >= 0x184d2a50 && magic <= 0x184d2a5f) {
      need(8);
      p += 8 + le(p + 4, 4);
      need(0);
      info.skippableFrames++;
      continue;
    }
    if (magic !== 0xfd2fb528) corrupt("Zstandard", `bad magic number 0x${magic.toString(16)}`);
    p += 4;
    need(1);
    const fhd = b[p++];
    if (fhd & 0x08) corrupt("Zstandard", "reserved header bit is set");
    const fcsFlag = fhd >>> 6;
    const single = (fhd & 0x20) !== 0;
    const dictBytes = [0, 1, 2, 4][fhd & 3];
    const fcsBytes = fcsFlag === 0 ? (single ? 1 : 0) : FCS_BYTES[fcsFlag];
    need((single ? 0 : 1) + dictBytes + fcsBytes);
    let window: number | null = null;
    if (!single) {
      const wd = b[p++];
      const log = 10 + (wd >>> 3);
      window = 2 ** log + (2 ** log / 8) * (wd & 7);
    }
    info.dictionaryId = dictBytes ? le(p, dictBytes) : 0;
    p += dictBytes;
    let content: number | null = null;
    if (fcsBytes) {
      content = le(p, fcsBytes) + (fcsBytes === 2 ? 256 : 0);
      p += fcsBytes;
    }
    if (single) window = content;
    if (info.frames === 0) {
      info.windowSize = window;
      info.contentSize = content;
      info.singleSegment = single;
      info.contentChecksum = (fhd & 4) !== 0;
    }
    for (;;) {
      need(3);
      const h = le(p, 3);
      p += 3;
      const type = (h >>> 1) & 3;
      const size = h >>> 3;
      if (type === 3) corrupt("Zstandard", "reserved block type");
      const body = type === 1 ? 1 : size;
      need(body);
      p += body;
      info.blocks++;
      if (type === 0) info.rawBlocks++;
      else if (type === 1) info.rleBlocks++;
      else {
        info.compressedBlocks++;
        info.compressedPayloadBytes += size;
      }
      if (h & 1) break;
    }
    if (fhd & 4) {
      need(4);
      p += 4;
    }
    info.frames++;
  }
  info.consumedBytes = p;
  return info;
}
