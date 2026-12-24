/* Compression analysis tools: format detector, ratio calculator and algorithm comparison. */
import { Opts } from "../../shared/opts";
import { checkBytes } from "../core/bytes";
import { ALGO_LABELS, compressWith, decompressWith, support, type AlgoId } from "../core/compress/codecs";
import { gzipOsName, parseGzip, parseZlib } from "../core/compress/gzip-stream";
import { Guard } from "../core/compress/guard";
import { looksLikeLzmaAlone } from "../core/compress/lzma";
import { inspectZstd } from "../core/compress/zstd-info";
import { fail, type Pair } from "../core/errors";
import { parseBytes, type ByteFormat } from "../core/io";
import { bool, num, sel, str, textTool, type EncOption, type EncTool } from "../core/spec";
import { formatOpts, readBlob } from "./files-common";
import { VEC } from "./compress-vectors";

const T = (en: string, kh: string): Pair => [en, kh];
const round = (n: number, d = 4): number => Math.round(n * 10 ** d) / 10 ** d;

/* ---------- format detector ---------- */

interface Found {
  format: string;
  algorithm: AlgoId | null;
  confidence: "high" | "medium" | "low";
  evidence: string;
}

function detectCompression(b: Uint8Array): Found[] {
  const f: Found[] = [];
  const at = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  const str4 = (i: number, n: number) => String.fromCharCode(...Array.from(b.subarray(i, i + n)));
  if (at(0, 0x1f, 0x8b, 0x08)) f.push({ format: "gzip", algorithm: "gzip", confidence: "high", evidence: "magic 1f 8b 08" });
  if (parseZlib(b))
    f.push({
      format: "zlib",
      algorithm: "zlib",
      confidence: "high",
      evidence: `CMF/FLG ${b[0].toString(16)} ${b[1].toString(16)} with a valid FCHECK`,
    });
  else if (b.length >= 2 && (b[0] & 15) === 8 && b[0] >>> 4 <= 7 && ((b[0] << 8) | b[1]) % 31 === 0)
    f.push({
      format: "zlib (very short)",
      algorithm: "zlib",
      confidence: "low",
      evidence: "valid zlib header, too short for a full stream",
    });
  if (at(0, 0x28, 0xb5, 0x2f, 0xfd)) f.push({ format: "Zstandard", algorithm: "zstd", confidence: "high", evidence: "magic 28 b5 2f fd" });
  if (at(0, 0x42, 0x5a, 0x68) && b[3] >= 0x31 && b[3] <= 0x39)
    f.push({
      format: "bzip2",
      algorithm: "bzip2",
      confidence: at(4, 0x31, 0x41, 0x59, 0x26, 0x53, 0x59) ? "high" : "medium",
      evidence: `"BZh${String.fromCharCode(b[3])}"${at(4, 0x31, 0x41, 0x59, 0x26, 0x53, 0x59) ? " + block magic 314159265359" : ""}`,
    });
  if (at(0, 0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00))
    f.push({ format: "xz", algorithm: null, confidence: "high", evidence: "magic fd 37 7a 58 5a 00 (xz container: not decodable here)" });
  if (looksLikeLzmaAlone(b))
    f.push({
      format: "LZMA (.lzma alone)",
      algorithm: "lzma",
      confidence: "medium",
      evidence: "plausible 13-byte header (properties, dictionary size, uncompressed size) and first range-coder byte 0",
    });
  if (at(0, 0x04, 0x22, 0x4d, 0x18)) f.push({ format: "LZ4 frame", algorithm: "lz4", confidence: "high", evidence: "magic 04 22 4d 18" });
  if (at(0, 0x02, 0x21, 0x4c, 0x18))
    f.push({
      format: "LZ4 legacy frame",
      algorithm: null,
      confidence: "high",
      evidence: "magic 02 21 4c 18 (legacy format: not decodable here)",
    });
  if (at(0, 0xff, 0x06, 0x00, 0x00) && str4(4, 6) === "sNaPpY")
    f.push({ format: "Snappy framing", algorithm: "snappy", confidence: "high", evidence: 'stream identifier "sNaPpY"' });
  if (at(0, 0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c))
    f.push({
      format: "7-Zip archive",
      algorithm: null,
      confidence: "high",
      evidence: "magic 37 7a bc af 27 1c (an archive: not decodable here)",
    });
  if (at(0, 0x50, 0x4b, 0x03, 0x04) || at(0, 0x50, 0x4b, 0x05, 0x06))
    f.push({
      format: "ZIP archive (deflate / stored entries)",
      algorithm: null,
      confidence: "high",
      evidence: "magic PK 03 04: use an archive tool for the entries",
    });
  if (at(0, 0x52, 0x61, 0x72, 0x21, 0x1a, 0x07))
    f.push({ format: "RAR archive", algorithm: null, confidence: "high", evidence: "magic Rar!" });
  if (at(0, 0x1f, 0x9d)) f.push({ format: "Unix compress (.Z)", algorithm: null, confidence: "medium", evidence: "magic 1f 9d" });
  if (at(0, 0x4c, 0x5a, 0x49, 0x50)) f.push({ format: "lzip", algorithm: null, confidence: "high", evidence: "magic LZIP" });
  return f;
}

const detector: EncTool = {
  nameKh: "ឧបករណ៍រកទម្រង់បង្ហាប់",
  desc: T(
    "Identifies the compression format of a file or pasted bytes from magic numbers (gzip, zlib, bzip2, xz, LZMA, LZ4, Snappy, Zstandard, 7z, ZIP ...) and test-decodes it.",
    "កំណត់ទម្រង់បង្ហាប់នៃឯកសារ ឬបៃដែលបានបិទភ្ជាប់ពី magic number (gzip zlib bzip2 xz LZMA LZ4 Snappy Zstandard 7z ZIP ...) ហើយសាកល្បងពន្លា។",
  ),
  use: T(
    "Use it when you have an unknown blob and need to choose a decompressor; it names the format and proves it by decoding.",
    "ប្រើពេលមាន blob មិនស្គាល់ ហើយត្រូវជ្រើស decompressor វាដាក់ឈ្មោះទម្រង់ ហើយបញ្ជាក់ដោយការពន្លា។",
  ),
  options: [
    { name: "input", type: "textarea" },
    formatOpts.inputFormat(),
    bool("tryDecode", true, [
      "Test-decode the detected format (limited to the safe output size) to confirm it.",
      "សាកល្បងពន្លាទម្រង់ដែលរកឃើញ (កំណត់តាមទំហំសុវត្ថិភាព) ដើម្បីបញ្ជាក់។",
    ]),
  ],
  files: { label: "File", accept: ["*"], min: 0, max: 1 },
  samples: [
    { input: VEC.gzip, options: { inputFormat: "base64" } },
    { input: VEC.lzmaAlone, options: { inputFormat: "base64", tryDecode: false } },
  ],
  limits: T(
    "Brotli, raw deflate, LZ4 blocks and raw Snappy have no magic number, so they cannot be detected reliably and are never reported from the header alone; the tool says so. LZMA (.lzma) detection is a header heuristic (medium confidence).",
    "Brotli, raw deflate, block LZ4 និង Snappy ដើម គ្មាន magic number ដូច្នេះមិនអាចរកឃើញដោយទុកចិត្តបាន ហើយមិនត្រូវបានរាយការណ៍ពី header តែម្នាក់ឯងទេ ឧបករណ៍និយាយបែបនេះ។ ការរក LZMA (.lzma) ជា heuristic header (ទំនុកចិត្តមធ្យម)។",
  ),
  run: async (input) => {
    const o = new Opts(input.options);
    const blob = await readBlob(input, o);
    const found = detectCompression(blob.bytes);
    const rows = [];
    for (const f of found) {
      let decoded: number | string | null = null;
      if (o.bool("tryDecode", true) && f.algorithm) {
        try {
          const r = await decompressWith(f.algorithm, blob.bytes, f.algorithm === "lzma" ? {} : {}, new Guard(blob.bytes.length));
          decoded = r.data.length;
        } catch (e) {
          decoded = `failed: ${(e as Error).message.slice(0, 120)}`;
        }
      }
      rows.push({
        format: f.format,
        confidence: f.confidence,
        evidence: f.evidence,
        decodedBytes: typeof decoded === "number" ? decoded : null,
        decodeResult: decoded === null ? "not tried" : typeof decoded === "number" ? "ok" : decoded,
      });
    }
    const gz = parseGzip(blob.bytes);
    const z = found.some((x) => x.algorithm === "zstd") ? safeZstd(blob.bytes) : null;
    return {
      detected: found.length ? found[0].format : "none of the recognisable headers",
      confidence: found.length ? found[0].confidence : "none",
      sizeBytes: blob.bytes.length,
      firstBytesHex: Array.from(blob.bytes.subarray(0, 12), (x) => x.toString(16).padStart(2, "0")).join(" "),
      ...(gz ? { gzipMtime: gz.mtime, gzipOs: gzipOsName(gz.os), gzipName: gz.name, gzipOriginalSize: gz.isize } : {}),
      ...(z ? { zstdContentSize: z.contentSize, zstdWindowSize: z.windowSize, zstdBlocks: z.blocks, zstdChecksum: z.contentChecksum } : {}),
      note: found.length
        ? "A header only identifies the container; Brotli, raw deflate, LZ4/Snappy blocks have no header and cannot be detected here."
        : "No known header. The data may be uncompressed, encrypted, or headerless (raw deflate, Brotli, LZ4/Snappy blocks), which cannot be detected reliably.",
      formats: rows,
    };
  },
};

function safeZstd(b: Uint8Array) {
  try {
    return inspectZstd(b);
  } catch {
    return null;
  }
}

/* ---------- ratio calculator ---------- */

const ALGO_LIST = ["gzip", "zlib", "deflate-raw", "brotli", "lz4", "snappy", "lz4-block", "snappy-raw"] as const;
const parseAlgos = (s: string, allowAll = true): AlgoId[] => {
  const ids = s
    .split(/[\s,;]+/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  const list = allowAll && ids.includes("all") ? [...ALGO_LIST] : ids;
  const out: AlgoId[] = [];
  for (const id of list) {
    const norm = id === "deflate" ? "deflate-raw" : id;
    if (!(ALGO_LIST as readonly string[]).includes(norm))
      fail("BAD_ALGORITHM", ['Unknown algorithm "{a}". Use: {list}, or all.', 'មិនស្គាល់ algorithm "{a}"។ ប្រើ៖ {list} ឬ all។'], {
        a: id,
        list: ALGO_LIST.join(", "),
      });
    if (!out.includes(norm as AlgoId)) out.push(norm as AlgoId);
  }
  if (!out.length) fail("NO_ALGORITHM", ["Choose at least one algorithm.", "សូមជ្រើស algorithm យ៉ាងតិចមួយ។"]);
  return out;
};

const row = (algorithm: string, orig: number, comp: number) => ({
  algorithm,
  originalBytes: orig,
  compressedBytes: comp,
  ratio: comp > 0 ? round(orig / comp) : 0,
  savingsPercent: round((1 - comp / orig) * 100, 2),
  bitsPerByte: round((comp * 8) / orig),
});

const ALGO_OPT = (def: string): EncOption =>
  str("algorithms", def, [
    "Comma-separated algorithms: gzip, zlib, deflate, brotli, lz4, snappy, lz4-block, snappy-raw, or all.",
    "algorithm ញែកដោយក្បៀស៖ gzip, zlib, deflate, brotli, lz4, snappy, lz4-block, snappy-raw ឬ all។",
  ]);

const ratioCalc = textTool(
  {
    nameKh: "ឧបករណ៍គណនាអនុបាតបង្ហាប់",
    desc: T(
      "Computes compression ratio, space savings and bits per byte from two sizes, or by compressing your text with chosen algorithms.",
      "គណនាអនុបាតបង្ហាប់ ការសន្សំទំហំ និងប៊ីតក្នុងមួយបៃ ពីទំហំពីរ ឬដោយបង្ហាប់អត្ថបទរបស់អ្នកជាមួយ algorithm ដែលបានជ្រើស។",
    ),
    use: T(
      "Use it to evaluate one result or a few algorithms; the comparison tool ranks all of them and can add timings.",
      "ប្រើដើម្បីវាយតម្លៃលទ្ធផលមួយ ឬ algorithm ពីរបី ឧបករណ៍ប្រៀបធៀបចាត់ថ្នាក់ទាំងអស់ ហើយអាចបន្ថែមពេលវេលា។",
    ),
    optional: true,
    options: [
      num("originalBytes", 1000000, 0, 1e15, ["Sizes mode (empty input): original size in bytes.", "របៀបទំហំ (ទិន្នន័យបញ្ចូលទទេ)៖ ទំហំដើមជាបៃ។"]),
      num("compressedBytes", 250000, 0, 1e15, [
        "Sizes mode (empty input): compressed size in bytes.",
        "របៀបទំហំ (ទិន្នន័យបញ្ចូលទទេ)៖ ទំហំបង្ហាប់ជាបៃ។",
      ]),
      sel("inputFormat", ["utf8", "hex", "base64"], "utf8", [
        "Text mode: how the input is read as bytes.",
        "របៀបអត្ថបទ៖ របៀបអានទិន្នន័យបញ្ចូលជាបៃ។",
      ]),
      ALGO_OPT("gzip,zlib,lz4,snappy"),
      num("level", 6, 1, 9, ["Text mode: gzip / zlib / deflate level.", "របៀបអត្ថបទ៖ កម្រិត gzip / zlib / deflate។"]),
    ],
    samples: [
      { input: "", options: { originalBytes: 1048576, compressedBytes: 262144 } },
      { input: "ratio test ratio test ratio test ratio test ratio test ratio test", options: { algorithms: "gzip,lz4", level: 9 } },
    ],
    limits: T(
      "Ratio is original / compressed (higher is better); savings can be negative when data expands. Text mode compresses up to 8 MiB in the page. Brotli needs browser support.",
      "អនុបាត = ដើម / បង្ហាប់ (កាន់តែខ្ពស់កាន់តែល្អ)៖ ការសន្សំអាចអវិជ្ជមានពេលទិន្នន័យពង្រីក។ របៀបអត្ថបទបង្ហាប់ដល់ 8 MiB ក្នុងទំព័រ។ Brotli ត្រូវការការគាំទ្រពីកម្មវិធីរុករក។",
    ),
  },
  async (text, o) => {
    if (text.trim() === "") {
      const orig = o.num("originalBytes", 0, 0, 1e15);
      const comp = o.num("compressedBytes", 0, 0, 1e15);
      if (orig <= 0) fail("BAD_SIZE", ["The original size must be greater than zero.", "ទំហំដើមត្រូវធំជាងសូន្យ។"]);
      if (comp <= 0) fail("BAD_SIZE", ["The compressed size must be greater than zero.", "ទំហំបង្ហាប់ត្រូវធំជាងសូន្យ។"]);
      return {
        mode: "sizes",
        ...row("given sizes", orig, comp),
        spaceSavedBytes: orig - comp,
        verdict: comp < orig ? "smaller" : comp === orig ? "same size" : "larger (expanded)",
      };
    }
    const input = parseBytes(text, o.choice("inputFormat", ["utf8", "hex", "base64"] as const, "utf8") as ByteFormat);
    checkBytes(input.length);
    if (!input.length) fail("EMPTY_INPUT", ["The input decodes to zero bytes.", "ទិន្នន័យបញ្ចូលឌីកូដបានសូន្យបៃ។"]);
    const rows = [];
    const unavailable: string[] = [];
    for (const id of parseAlgos(o.str("algorithms", "gzip,zlib,lz4,snappy") ?? "")) {
      if (!support(id).compress) {
        unavailable.push(`${ALGO_LABELS[id]}: not supported by this browser`);
        continue;
      }
      rows.push(row(ALGO_LABELS[id], input.length, (await compressWith(id, input, { level: o.int("level", 6, 1, 9) })).length));
    }
    if (!rows.length)
      fail("NO_ALGORITHM", [
        "None of the chosen algorithms is available in this browser.",
        "គ្មាន algorithm ណាមួយដែលបានជ្រើសមាននៅក្នុងកម្មវិធីរុករកនេះទេ។",
      ]);
    const best = rows.reduce((a, c) => (c.compressedBytes < a.compressedBytes ? c : a));
    return {
      mode: "text",
      originalBytes: input.length,
      best: best.algorithm,
      bestRatio: best.ratio,
      ...(unavailable.length ? { unavailable } : {}),
      results: rows,
    };
  },
);

/* ---------- comparison ---------- */

const comparison = textTool(
  {
    nameKh: "ឧបករណ៍ប្រៀបធៀបការបង្ហាប់",
    desc: T(
      "Runs the same input through several compression algorithms and ranks them by compressed size, ratio and bits per byte.",
      "បញ្ចូលទិន្នន័យដូចគ្នាតាម algorithm បង្ហាប់ច្រើន ហើយចាត់ថ្នាក់តាមទំហំបង្ហាប់ អនុបាត និងប៊ីតក្នុងមួយបៃ។",
    ),
    use: T(
      "Use it to choose an algorithm for your own data; the ratio calculator is better when you already have two sizes.",
      "ប្រើដើម្បីជ្រើស algorithm សម្រាប់ទិន្នន័យរបស់អ្នក ឧបករណ៍គណនាអនុបាតល្អជាងពេលមានទំហំពីររួចហើយ។",
    ),
    options: [
      sel("inputFormat", ["utf8", "hex", "base64"], "utf8", ["How the input is read as bytes.", "របៀបអានទិន្នន័យបញ្ចូលជាបៃ។"]),
      ALGO_OPT("gzip,zlib,deflate,lz4,snappy"),
      num("level", 6, 1, 9, ["gzip / zlib / deflate level.", "កម្រិត gzip / zlib / deflate។"]),
      bool("timing", false, [
        "Also measure compression time in milliseconds (varies from run to run).",
        "វាស់ពេលបង្ហាប់ជា មីលីវិនាទី (ប្រែប្រួលរាល់ពេលដំណើរការ)។",
      ]),
    ],
    samples: [
      { input: "The same text, the same text, the same text, the same text, the same text, the same text.", options: {} },
      {
        input: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
        options: { algorithms: "gzip,lz4-block,snappy-raw,brotli", level: 9 },
      },
    ],
    limits: T(
      "Sizes only by default (timings are not repeatable). Output is deterministic per browser build; Brotli and Zstandard exist only where the browser provides them and are reported as unavailable otherwise (Zstandard cannot be compared: no encoder here). Up to 8 MiB.",
      "លំនាំដើមមានតែទំហំ (ពេលវេលាមិនអាចធ្វើឡើងវិញ)។ លទ្ធផលជាកំណត់ក្នុងកំណែកម្មវិធីរុករកនីមួយៗ៖ Brotli មាននៅកន្លែងដែលកម្មវិធីរុករកផ្តល់ បើមិនដូច្នោះរាយការណ៍ថាមិនមាន។ ដល់ 8 MiB។",
    ),
  },
  async (text, o) => {
    const input = parseBytes(text, o.choice("inputFormat", ["utf8", "hex", "base64"] as const, "utf8") as ByteFormat);
    checkBytes(input.length);
    if (!input.length) fail("EMPTY_INPUT", ["The input decodes to zero bytes.", "ទិន្នន័យបញ្ចូលឌីកូដបានសូន្យបៃ។"]);
    const timing = o.bool("timing");
    const rows: ReturnType<typeof row>[] = [];
    const times = new Map<string, number>();
    const unavailable: { algorithm: string; reason: string }[] = [];
    for (const id of parseAlgos(o.str("algorithms", "gzip,zlib,deflate,lz4,snappy") ?? "")) {
      if (!support(id).compress) {
        unavailable.push({ algorithm: ALGO_LABELS[id], reason: "the browser has no native stream for it" });
        continue;
      }
      const t0 = performance.now();
      const size = (await compressWith(id, input, { level: o.int("level", 6, 1, 9) })).length;
      times.set(ALGO_LABELS[id], performance.now() - t0);
      rows.push(row(ALGO_LABELS[id], input.length, size));
    }
    if (!rows.length)
      fail("NO_ALGORITHM", [
        "None of the chosen algorithms is available in this browser.",
        "គ្មាន algorithm ណាមួយដែលបានជ្រើសមាននៅក្នុងកម្មវិធីរុករកនេះទេ។",
      ]);
    rows.sort((a, b) => a.compressedBytes - b.compressedBytes || a.algorithm.localeCompare(b.algorithm));
    return {
      originalBytes: input.length,
      smallest: rows[0].algorithm,
      smallestBytes: rows[0].compressedBytes,
      largest: rows[rows.length - 1].algorithm,
      algorithmsCompared: rows.length,
      ...(unavailable.length ? { unavailable } : {}),
      results: rows.map((r, i) => ({ rank: i + 1, ...r, ...(timing ? { milliseconds: round(times.get(r.algorithm) ?? 0, 2) } : {}) })),
    };
  },
);

export const COMPRESS_ANALYSIS_TOOLS: Record<string, EncTool> = {
  "compression-format-detector": detector,
  "compression-ratio-calculator": ratioCalc,
  "compression-comparison-tool": comparison,
};
