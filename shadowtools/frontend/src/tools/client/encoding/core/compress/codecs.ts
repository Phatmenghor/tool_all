/* One registry over every compression algorithm: compress / decompress by id with shared guards. */
import { fail, type Pair } from "../errors";
import { bzip2Decompress } from "./bzip2";
import { deflateBytes, inflateBytes, nativeSupported, nativeTransform, parseGzip, parseZlib } from "./gzip-stream";
import { brotliCompressBundled, brotliDecompressBundled, zstdDecompressBundled } from "./bundled";
import { Guard, Sink } from "./guard";
import { lz4CompressFrame, lz4DecodeBlock, lz4CompressBlock, lz4DecompressFrame, type Lz4Options } from "./lz4";
import { lzmaDecodeRaw, lzmaDecompressAlone, lzmaParseProps } from "./lzma";
import { snappyCompressBlock, snappyCompressFramed, snappyDecompressBlock, snappyDecompressFramed } from "./snappy";

export const ALGOS = [
  "gzip",
  "zlib",
  "deflate-raw",
  "brotli",
  "zstd",
  "lz4",
  "lz4-block",
  "snappy",
  "snappy-raw",
  "lzma",
  "lzma-raw",
  "bzip2",
] as const;
export type AlgoId = (typeof ALGOS)[number];

export interface CodecOptions {
  level?: number;
  lz4?: Lz4Options;
  /** Raw LZMA1 parameters. */
  lzma?: { lc: number; lp: number; pb: number; dictSize: number; size: number | null };
}

export const ALGO_LABELS: Record<AlgoId, string> = {
  gzip: "gzip",
  zlib: "zlib",
  "deflate-raw": "raw deflate",
  brotli: "Brotli",
  zstd: "Zstandard",
  lz4: "LZ4 frame",
  "lz4-block": "LZ4 block",
  snappy: "Snappy framed",
  "snappy-raw": "Snappy raw block",
  lzma: "LZMA (.lzma)",
  "lzma-raw": "LZMA1 raw",
  bzip2: "Bzip2",
};

const NO_ENCODER: Pair = [
  "{algo} compression is not available here: this tool only decodes it (a compact, correct encoder is not bundled).",
  "ការបង្ហាប់ {algo} មិនមានទេ៖ ឧបករណ៍នេះអាចឌីកូដបានតែប៉ុណ្ណោះ (មិនមានអ៊ិនកូដឌ័រមកជាមួយទេ)។",
];

const NO_ZSTD_ENCODER: Pair = [
  'Zstandard compression is not supported in this browser: this tool bundles only a Zstandard decoder and the browser has no CompressionStream("zstd").',
  'ការបង្ហាប់ Zstandard មិនត្រូវបានគាំទ្រក្នុងកម្មវិធីរុករកនេះទេ៖ ឧបករណ៍នេះមានតែ decoder Zstandard ហើយកម្មវិធីរុករកគ្មាន CompressionStream("zstd")។',
];

/** Which directions work in the current runtime. Brotli and Zstandard decoding are bundled; Zstandard encoding needs the browser's native stream. */
export function support(id: AlgoId): { compress: boolean; decompress: boolean } {
  if (id === "brotli") return { compress: true, decompress: true };
  if (id === "zstd") return { compress: nativeSupported("zstd", "compress"), decompress: true };
  const decodeOnly = id === "bzip2" || id === "lzma" || id === "lzma-raw";
  return { compress: !decodeOnly, decompress: true };
}

export async function compressWith(id: AlgoId, data: Uint8Array, o: CodecOptions = {}): Promise<Uint8Array> {
  const level = o.level ?? 6;
  switch (id) {
    case "gzip":
      return deflateBytes(data, "gzip", level);
    case "zlib":
      return deflateBytes(data, "zlib", level);
    case "deflate-raw":
      return deflateBytes(data, "raw", level);
    case "brotli":
      // An explicit level needs the bundled encoder (native streams cannot set it, and output must match in every browser).
      if (o.level === undefined && nativeSupported("brotli", "compress"))
        return nativeTransform("brotli", "compress", data, new Guard(data.length));
      return brotliCompressBundled(data, level);
    case "zstd":
      if (!nativeSupported("zstd", "compress")) return fail("UNSUPPORTED", NO_ZSTD_ENCODER);
      return nativeTransform("zstd", "compress", data, new Guard(data.length));
    case "lz4":
      return lz4CompressFrame(data, o.lz4);
    case "lz4-block":
      return lz4CompressBlock(data);
    case "snappy":
      return snappyCompressFramed(data);
    case "snappy-raw":
      return snappyCompressBlock(data);
    default:
      return fail("NO_ENCODER", NO_ENCODER, { algo: ALGO_LABELS[id] });
  }
}

export interface Decoded {
  data: Uint8Array;
  info: Record<string, string | number | boolean | null>;
}

export async function decompressWith(
  id: AlgoId,
  data: Uint8Array,
  o: CodecOptions = {},
  guard: Guard = new Guard(data.length),
): Promise<Decoded> {
  switch (id) {
    case "gzip": {
      const g = parseGzip(data);
      const out = inflateBytes(data, "gzip", guard);
      return { data: out, info: g ? { gzipName: g.name, gzipMtime: g.mtime, gzipOs: g.os } : {} };
    }
    case "zlib": {
      const z = parseZlib(data);
      return { data: inflateBytes(data, "zlib", guard), info: z ? { windowBits: z.windowBits, headerLevel: z.level } : {} };
    }
    case "deflate-raw":
      return { data: inflateBytes(data, "raw", guard), info: {} };
    case "brotli":
      return {
        data: nativeSupported("brotli", "decompress")
          ? await nativeTransform("brotli", "decompress", data, guard)
          : await brotliDecompressBundled(data, guard),
        info: {},
      };
    case "zstd":
      return {
        data: nativeSupported("zstd", "decompress")
          ? await nativeTransform("zstd", "decompress", data, guard)
          : await zstdDecompressBundled(data, guard),
        info: {},
      };
    case "lz4": {
      const r = lz4DecompressFrame(data, guard);
      return {
        data: r.data,
        info: {
          frames: r.info.frames,
          blockIndependent: r.info.blockIndependent,
          contentChecksum: r.info.contentChecksum,
          checksumVerified: r.info.checksumVerified,
        },
      };
    }
    case "lz4-block": {
      const sink = new Sink(guard);
      lz4DecodeBlock(data, sink);
      return { data: sink.result(), info: {} };
    }
    case "snappy": {
      const r = snappyDecompressFramed(data, guard);
      return { data: r.data, info: { chunks: r.chunks } };
    }
    case "snappy-raw":
      return { data: snappyDecompressBlock(data, guard), info: {} };
    case "lzma": {
      const r = lzmaDecompressAlone(data, guard);
      return {
        data: r.data,
        info: { lc: r.info.lc, lp: r.info.lp, pb: r.info.pb, dictSize: r.info.dictSize, endMarker: r.info.endMarker },
      };
    }
    case "lzma-raw": {
      const p = o.lzma ?? { lc: 3, lp: 0, pb: 2, dictSize: 1 << 24, size: null };
      const r = lzmaDecodeRaw(data, 0, { lc: p.lc, lp: p.lp, pb: p.pb }, p.dictSize, p.size, guard);
      return { data: r.data, info: { endMarker: r.endMarker } };
    }
    default: {
      const r = bzip2Decompress(data, guard);
      return { data: r.data, info: { blocks: r.blocks, blockSizeLevel: r.level, streams: r.streams } };
    }
  }
}

export { lzmaParseProps };
