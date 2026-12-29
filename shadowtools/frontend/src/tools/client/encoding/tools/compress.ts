/* Compression and decompression tools: gzip, zlib, deflate, Brotli, Zstandard, LZ4, LZMA, Bzip2, Snappy and their helpers. */
import { Opts } from "../../shared/opts";
import { checkBytes, formatSize, LIMITS } from "../core/bytes";
import { ALGO_LABELS, compressWith, decompressWith, support, type AlgoId, type CodecOptions } from "../core/compress/codecs";
import { inspectZstd } from "../core/compress/zstd-info";
import { fail, pick, type Pair } from "../core/errors";
import { b64Decode, baseName, b64Encode, capOutput, safeFileName } from "../core/filebytes";
import { formatBytes, parseBytes, type ByteFormat } from "../core/io";
import { bool, binaryOut, fileTool, num, sel, str, textOut, textTool, type EncOption, type EncTool } from "../core/spec";
import { deflateBytes, gzipCrcOk, inflateBytes, parseGzip, parseZlib, gzipOsName } from "../core/compress/gzip-stream";
import { typeInfo, bigTextTool, SAMPLE } from "./files-common";
import { COMPRESS_ANALYSIS_TOOLS } from "./compress-analysis";
import { VEC } from "./compress-vectors";

const T = (en: string, kh: string): Pair => [en, kh];
const IN_FMT = ["utf8", "hex", "base64"] as const;
const DATA_FMT = ["base64", "hex"] as const;
const OUT_FMT = ["utf8", "hex", "base64"] as const;

const O = {
  mode: (modes: readonly string[]): EncOption => sel("mode", modes, modes[0]),
  level: (): EncOption => num("level", 6, 1, 9, ["Compression level: 1 is fastest, 9 is smallest.", "កម្រិតបង្ហាប់៖ 1 លឿនបំផុត 9 តូចបំផុត។"]),
  inputFormat: (): EncOption =>
    sel("inputFormat", IN_FMT, "utf8", [
      "How the text to compress is read as bytes: utf8 (normal text), hex or base64 (binary data).",
      "របៀបអានអត្ថបទដែលត្រូវបង្ហាប់ជាបៃ៖ utf8 (អត្ថបទធម្មតា) hex ឬ base64 (ទិន្នន័យគោលពីរ)។",
    ]),
  dataFormat: (): EncOption =>
    sel("dataFormat", DATA_FMT, "base64", [
      "How compressed bytes are written (compress) or read (decompress): base64 or hex.",
      "របៀបសរសេរបៃដែលបានបង្ហាប់ (compress) ឬអាន (decompress)៖ base64 ឬ hex។",
    ]),
  outputFormat: (): EncOption =>
    sel("outputFormat", OUT_FMT, "utf8", [
      "How decompressed bytes are written: utf8 text, hex or base64. Use hex or base64 for binary data.",
      "របៀបសរសេរបៃដែលបានពន្លា៖ អត្ថបទ utf8 hex ឬ base64។ ប្រើ hex ឬ base64 សម្រាប់ទិន្នន័យគោលពីរ។",
    ]),
};

const round = (n: number, d = 4): number => Math.round(n * 10 ** d) / 10 ** d;
const ratioOf = (orig: number, comp: number): number => (comp > 0 ? round(orig / comp) : 0);

function readInput(text: string, o: Opts): Uint8Array {
  const bytes = parseBytes(text, o.choice("inputFormat", IN_FMT, "utf8") as ByteFormat);
  checkBytes(bytes.length);
  return bytes;
}
const readData = (text: string, o: Opts): Uint8Array => {
  const bytes = parseBytes(text, o.choice("dataFormat", DATA_FMT, "base64") as ByteFormat);
  checkBytes(bytes.length);
  return bytes;
};
const writeData = (bytes: Uint8Array, o: Opts): string =>
  formatBytes(bytes, o.choice("dataFormat", DATA_FMT, "base64") as ByteFormat, { sep: "none", width: 0 });

interface CodecToolMeta {
  id: AlgoId;
  nameKh: string;
  desc: Pair;
  use: Pair;
  limits: Pair;
  extra?: EncOption[];
  decodeOnly?: boolean;
  samples: EncTool["samples"];
  /** Reads extra codec options for this tool. */
  codec?: (o: Opts) => { id: AlgoId; options: CodecOptions };
  extraMeta?: Record<string, unknown>;
}

/** A compressor / decompressor over text, with Base64 / hex for the compressed side. */
function codecTool(m: CodecToolMeta): EncTool {
  const levelled = m.id === "gzip" || m.id === "zlib" || m.id === "deflate-raw" || m.id === "brotli";
  return textTool(
    {
      nameKh: m.nameKh,
      desc: m.desc,
      use: m.use,
      options: [
        O.mode(m.decodeOnly ? ["decompress"] : ["compress", "decompress"]),
        ...(levelled ? [O.level()] : []),
        ...(m.decodeOnly ? [] : [O.inputFormat()]),
        O.dataFormat(),
        O.outputFormat(),
        ...(m.extra ?? []),
      ],
      samples: m.samples,
      limits: m.limits,
    },
    async (text, o) => {
      const { id, options } = m.codec ? m.codec(o) : { id: m.id, options: {} as CodecOptions };
      const mode = o.choice("mode", ["compress", "decompress"] as const, m.decodeOnly ? "decompress" : "compress");
      if (mode === "compress") {
        const input = readInput(text, o);
        const out = await compressWith(id, input, { ...options, level: o.int("level", 6, 1, 9) });
        const encoded = writeData(out, o);
        return textOut(encoded, `compressed.${id}.txt`, {
          algorithm: ALGO_LABELS[id],
          inputBytes: input.length,
          compressedBytes: out.length,
          ratio: ratioOf(input.length, out.length),
          savingsPercent: input.length ? round((1 - out.length / input.length) * 100, 2) : 0,
          outputChars: encoded.length,
        });
      }
      const data = readData(text, o);
      if (!data.length) fail("EMPTY_INPUT", ["No compressed bytes found in the input.", "រកមិនឃើញបៃដែលបានបង្ហាប់ក្នុងទិន្នន័យបញ្ចូលទេ។"]);
      const res = await decompressWith(id, data, options);
      const outFmt = o.choice("outputFormat", OUT_FMT, "utf8") as ByteFormat;
      const outText = formatBytes(res.data, outFmt, { sep: "none", width: 0 });
      return textOut(outText, "decompressed.txt", {
        algorithm: ALGO_LABELS[id],
        compressedBytes: data.length,
        decompressedBytes: res.data.length,
        expansionRatio: ratioOf(res.data.length, data.length),
        ...res.info,
        ...(m.extraMeta ?? {}),
      });
    },
  );
}

const S = (input: string, options?: Record<string, unknown>) => ({ input, ...(options ? { options } : {}) });
const NOTE_BOMB = T(
  "Decompression is guarded: output is capped at 32 MiB and at a 1000x expansion ratio, and stops early with an error (a decompression-bomb protection). Input up to 2,000,000 characters (8 MiB of bytes).",
  "ការពន្លាមានការការពារ៖ លទ្ធផលកំណត់ត្រឹម 32 MiB និងអនុបាតពង្រីក 1000 ដង ហើយបញ្ឈប់ដំបូងដោយមានកំហុស (ការពារ decompression bomb)។ ទិន្នន័យបញ្ចូលដល់ 2,000,000 តួអក្សរ (8 MiB បៃ)។",
);
const lim = (en: string, kh: string): Pair => [`${en} ${NOTE_BOMB[0]}`, `${kh} ${NOTE_BOMB[1]}`];

const lzmaCodec = (o: Opts): { id: AlgoId; options: CodecOptions } => {
  if (o.choice("format", ["alone", "raw"] as const, "alone") === "alone") return { id: "lzma", options: {} };
  const props = o.int("props", 93, 0, 224);
  const size = o.num("uncompressedSize", 0, 0, LIMITS.outputBytes);
  return {
    id: "lzma-raw",
    options: {
      lzma: {
        lc: props % 9,
        lp: Math.floor(props / 9) % 5,
        pb: Math.floor(props / 45),
        dictSize: o.int("dictSize", 1 << 23, 4096, 2 ** 32 - 1),
        size: size > 0 ? size : null,
      },
    },
  };
};

const zstdTool: EncTool = textTool(
  {
    nameKh: "ឧបករណ៍បង្ហាប់ / ពន្លា Zstandard",
    desc: T(
      "Decompresses Zstandard (.zst) data in every browser with a bundled decoder, compresses where the browser has a native encoder, and always inspects a zstd frame: window size, content size, checksum flag and block types.",
      "ពន្លាទិន្នន័យ Zstandard (.zst) ក្នុងគ្រប់កម្មវិធីរុករកដោយ decoder ដែលភ្ជាប់មកជាមួយ បង្ហាប់នៅកន្លែងដែលកម្មវិធីរុករកមាន encoder ដើម ហើយតែងតែពិនិត្យ frame zstd៖ ទំហំ window ទំហំមាតិកា checksum និងប្រភេទ block។",
    ),
    use: T(
      'Use it to inspect or decompress a .zst payload anywhere, or to compress where the browser supports CompressionStream("zstd"). For other formats use the matching tool.',
      'ប្រើដើម្បីពិនិត្យ ឬពន្លា payload .zst គ្រប់ទីកន្លែង ឬបង្ហាប់នៅកន្លែងដែលកម្មវិធីរុករកគាំទ្រ CompressionStream("zstd")។ ចំពោះទម្រង់ផ្សេង ប្រើឧបករណ៍ដែលត្រូវគ្នា។',
    ),
    options: [O.mode(["inspect", "compress", "decompress"]), O.inputFormat(), O.dataFormat(), O.outputFormat()],
    samples: [S(VEC.zstd), S(VEC.zstdCheck, { dataFormat: "base64" })],
    limits: lim(
      'Decompression always works (bundled decoder). Compression needs the browser\'s CompressionStream("zstd"); there is no bundled Zstandard encoder, so without it you get an error saying so. Frame inspection (header and block walk) always works and does not decompress. Dictionaries are not supported.',
      'ការពន្លាតែងតែដំណើរការ (decoder ដែលភ្ជាប់មក)។ ការបង្ហាប់ត្រូវការ CompressionStream("zstd") របស់កម្មវិធីរុករក គ្មាន encoder Zstandard ភ្ជាប់មកទេ ដូច្នេះពេលខ្វះមានកំហុសប្រាប់ច្បាស់។ ការពិនិត្យ frame (header និងការដើរ block) តែងតែដំណើរការ ហើយមិនពន្លាទេ។ មិនគាំទ្រ dictionary។',
    ),
  },
  async (text, o) => {
    const mode = o.choice("mode", ["inspect", "compress", "decompress"] as const, "inspect");
    if (mode === "compress") {
      const input = readInput(text, o);
      const out = await compressWith("zstd", input);
      const s = writeData(out, o);
      return textOut(s, "compressed.zst.txt", {
        algorithm: "Zstandard",
        inputBytes: input.length,
        compressedBytes: out.length,
        ratio: ratioOf(input.length, out.length),
        outputChars: s.length,
      });
    }
    const data = readData(text, o);
    if (mode === "decompress") {
      const res = await decompressWith("zstd", data);
      const s = formatBytes(res.data, o.choice("outputFormat", OUT_FMT, "utf8") as ByteFormat, { sep: "none", width: 0 });
      return textOut(s, "decompressed.txt", {
        algorithm: "Zstandard",
        compressedBytes: data.length,
        decompressedBytes: res.data.length,
        expansionRatio: ratioOf(res.data.length, data.length),
      });
    }
    const z = inspectZstd(data);
    const sup = support("zstd");
    const na = pick(["unknown", "មិនស្គាល់"]);
    const summary = [
      `${pick(["Zstandard frame(s)", "ស៊ុម Zstandard"])}: ${z.frames}`,
      `${pick(["window size", "ទំហំបង្អួច"])}: ${z.windowSize === null ? na : formatSize(z.windowSize)}`,
      `${pick(["content size", "ទំហំមាតិកា"])}: ${z.contentSize === null ? pick(["not recorded", "មិនបានកត់ត្រា"]) : `${z.contentSize} ${pick(["bytes", "បៃ"])}`}`,
      `${pick(["blocks", "ប្លុក"])}: ${z.blocks} (${pick(["raw", "ឆៅ"])} ${z.rawBlocks}, RLE ${z.rleBlocks}, ${pick(["compressed", "បង្ហាប់"])} ${z.compressedBlocks})`,
      `${pick(["content checksum", "checksum មាតិកា"])}: ${z.contentChecksum ? pick(["yes", "មាន"]) : pick(["no", "គ្មាន"])}`,
      `${pick(["dictionary id", "លេខសម្គាល់វចនានុក្រម"])}: ${z.dictionaryId}`,
    ].join("\n");
    return textOut(summary, "zstd-frame.txt", {
      ...z,
      compressedBytes: data.length,
      browserCanCompress: sup.compress,
      browserCanDecompress: sup.decompress,
    });
  },
);

export const CODEC_TOOLS: Record<string, EncTool> = {
  "gzip-compressor-decompressor": codecTool({
    id: "gzip",
    nameKh: "ឧបករណ៍បង្ហាប់ / ពន្លា Gzip",
    desc: T(
      "Compresses text or bytes to gzip (RFC 1952) and decompresses gzip data, with Base64 or hex for the compressed side.",
      "បង្ហាប់អត្ថបទ ឬបៃជា gzip (RFC 1952) ហើយពន្លាទិន្នន័យ gzip ដោយប្រើ Base64 ឬ hex សម្រាប់ផ្នែកដែលបានបង្ហាប់។",
    ),
    use: T(
      "Pick this for .gz payloads and HTTP Content-Encoding: gzip; zlib and raw deflate use different wrappers, and the gzip-to-Base64 tools work on whole files.",
      "ជ្រើសនេះសម្រាប់ payload .gz និង HTTP Content-Encoding: gzip ឯ zlib និង raw deflate ប្រើ wrapper ផ្សេង ហើយឧបករណ៍ gzip-to-Base64 ធ្វើការលើឯកសារទាំងមូល។",
    ),
    limits: lim(
      "Gzip members are concatenated when more than one is present. The gzip header file name and modification time are read but not required (pako writes mtime 0 so output is deterministic).",
      "ប្រសិនបើមានសមាជិក gzip ច្រើន វាត្រូវបានបន្តគ្នា។ ឈ្មោះឯកសារ និងពេលកែប្រែក្នុង header ត្រូវបានអាន ប៉ុន្តែមិនចាំបាច់ (pako សរសេរ mtime 0 ដូច្នេះលទ្ធផលជាកំណត់)។",
    ),
    samples: [S(VEC.text, { level: 9 }), S(VEC.gzip, { mode: "decompress" })],
  }),
  "zlib-compressor-decompressor": codecTool({
    id: "zlib",
    nameKh: "ឧបករណ៍បង្ហាប់ / ពន្លា Zlib",
    desc: T(
      "Compresses and decompresses zlib streams (RFC 1950: 2-byte header, deflate data, Adler-32 checksum).",
      "បង្ហាប់ និងពន្លា stream zlib (RFC 1950៖ header 2 បៃ ទិន្នន័យ deflate checksum Adler-32)។",
    ),
    use: T(
      'Pick this for the "deflate" Content-Encoding of HTTP, PNG IDAT data and many APIs; choose gzip for .gz files and raw deflate when there is no header.',
      'ជ្រើសនេះសម្រាប់ Content-Encoding "deflate" របស់ HTTP ទិន្នន័យ PNG IDAT និង API ជាច្រើន ជ្រើស gzip សម្រាប់ឯកសារ .gz និង raw deflate ពេលគ្មាន header។',
    ),
    limits: lim(
      "Preset dictionaries (FDICT) are not supported. The 2-byte header and Adler-32 checksum are verified on decompression.",
      "មិនគាំទ្រ preset dictionary (FDICT)។ header 2 បៃ និង checksum Adler-32 ត្រូវបានផ្ទៀងផ្ទាត់ពេលពន្លា។",
    ),
    samples: [S(VEC.text, { level: 9 }), S(VEC.zlib, { mode: "decompress", dataFormat: "base64", outputFormat: "hex" })],
  }),
  "deflate-compressor-decompressor": codecTool({
    id: "deflate-raw",
    nameKh: "ឧបករណ៍បង្ហាប់ / ពន្លា Deflate",
    desc: T(
      "Compresses and decompresses raw deflate (RFC 1951) streams without any gzip or zlib wrapper.",
      "បង្ហាប់ និងពន្លា stream raw deflate (RFC 1951) ដោយគ្មាន wrapper gzip ឬ zlib។",
    ),
    use: T(
      "Use it for headerless deflate found inside ZIP, PDF, PNG internals and WebSocket permessage-deflate; if the data starts with 78 9c use the zlib tool.",
      "ប្រើសម្រាប់ deflate គ្មាន header ក្នុង ZIP PDF PNG និង WebSocket permessage-deflate បើទិន្នន័យចាប់ផ្តើមដោយ 78 9c ប្រើឧបករណ៍ zlib។",
    ),
    limits: lim(
      "Raw deflate has no header or checksum, so truncated or garbled data is only detected when the deflate structure itself breaks.",
      "raw deflate គ្មាន header ឬ checksum ដូច្នេះទិន្នន័យកាត់ ឬខូចត្រូវបានរកឃើញតែពេលរចនាសម្ព័ន្ធ deflate ខូច។",
    ),
    samples: [S(VEC.text, { level: 1 }), S(VEC.deflate, { mode: "decompress" })],
  }),
  "brotli-compressor-decompressor": codecTool({
    id: "brotli",
    nameKh: "ឧបករណ៍បង្ហាប់ / ពន្លា Brotli",
    desc: T(
      "Compresses and decompresses Brotli (RFC 7932) in every browser with a bundled codec; the browser's native stream is used for decoding when it exists.",
      "បង្ហាប់ និងពន្លា Brotli (RFC 7932) ក្នុងគ្រប់កម្មវិធីរុករកដោយ codec ដែលភ្ជាប់មកជាមួយ ហើយប្រើ stream ដើមរបស់កម្មវិធីរុករកសម្រាប់ការពន្លាពេលមាន។",
    ),
    use: T(
      "Pick this for Content-Encoding: br and .br files; Brotli usually beats gzip on text. Works offline in any browser.",
      "ជ្រើសនេះសម្រាប់ Content-Encoding: br និងឯកសារ .br Brotli ជាទូទៅឈ្នះ gzip លើអត្ថបទ ដំណើរការក្រៅបណ្តាញក្នុងគ្រប់កម្មវិធីរុករក។",
    ),
    limits: lim(
      "The bundled codec (loaded on first use) compresses and decompresses without browser support. Levels 1-9 map to Brotli quality 1-6, 8, 9 and 11; the output is identical in every browser. Custom dictionaries are not supported.",
      "codec ដែលភ្ជាប់មកជាមួយ (ផ្ទុកពេលប្រើលើកដំបូង) បង្ហាប់ និងពន្លាដោយមិនពឹងលើកម្មវិធីរុករក។ កម្រិត 1-9 ត្រូវនឹងគុណភាព Brotli 1-6, 8, 9 និង 11 ហើយលទ្ធផលដូចគ្នាក្នុងគ្រប់កម្មវិធីរុករក។ មិនគាំទ្រ dictionary ផ្ទាល់ខ្លួន។",
    ),
    samples: [S(VEC.text), S(VEC.brotli, { mode: "decompress", outputFormat: "base64" })],
  }),
  "zstandard-compressor-decompressor": zstdTool,
  "lz4-compressor-decompressor": codecTool({
    id: "lz4",
    nameKh: "ឧបករណ៍បង្ហាប់ / ពន្លា LZ4",
    desc: T(
      "Compresses and decompresses LZ4 frames (and raw LZ4 blocks), implemented in this page, with xxHash32 checksums verified.",
      "បង្ហាប់ និងពន្លា frame LZ4 (និង block LZ4 ដើម) ដែលបានអនុវត្តក្នុងទំព័រនេះ ហើយផ្ទៀងផ្ទាត់ checksum xxHash32។",
    ),
    use: T(
      "Pick this for very fast, lighter compression (databases, game assets, .lz4 files); choose the block format only for payloads with no frame header.",
      "ជ្រើសនេះសម្រាប់ការបង្ហាប់លឿនខ្លាំងស្រាល (មូលដ្ឋានទិន្នន័យ ធនធានហ្គេម ឯកសារ .lz4) ជ្រើសទម្រង់ block តែសម្រាប់ payload គ្មាន frame header។",
    ),
    extra: [
      sel("format", ["frame", "block"], "frame", [
        "frame = the .lz4 file format; block = a bare LZ4 block (needs no size, but no checksum either).",
        "frame = ទម្រង់ឯកសារ .lz4៖ block = LZ4 block ទទេ (មិនត្រូវការទំហំ ប៉ុន្តែគ្មាន checksum)។",
      ]),
      sel("blockSize", ["64k", "256k", "1m", "4m"], "4m", ["Frame block size when compressing.", "ទំហំ block របស់ frame ពេលបង្ហាប់។"]),
      bool("contentChecksum", true, [
        "Add an xxHash32 content checksum to the frame when compressing.",
        "បន្ថែម checksum មាតិកា xxHash32 ទៅ frame ពេលបង្ហាប់។",
      ]),
    ],
    codec: (o) => ({
      id: o.choice("format", ["frame", "block"] as const, "frame") === "frame" ? "lz4" : "lz4-block",
      options: {
        lz4: {
          blockSize: o.choice("blockSize", ["64k", "256k", "1m", "4m"] as const, "4m"),
          contentChecksum: o.bool("contentChecksum", true),
          contentSize: true,
        },
      },
    }),
    limits: lim(
      "Full encoder and decoder (greedy hash-chain-free matcher: a little larger than the reference lz4 -1). Frames with dictionaries, legacy frames and block-dependent compression are decoded where possible but never produced.",
      "encoder និង decoder ពេញលេញ (matcher លោភៈ ធំជាង lz4 -1 បន្តិច)។ frame មាន dictionary និង frame ចាស់ត្រូវបានពន្លាតាមដែលអាចធ្វើបាន ប៉ុន្តែមិនបង្កើតទេ។",
    ),
    samples: [S(VEC.text, { blockSize: "64k", contentChecksum: false }), S(VEC.lz4, { mode: "decompress" })],
  }),
  "lzma-compressor-decompressor": codecTool({
    id: "lzma",
    decodeOnly: true,
    nameKh: "ឧបករណ៍ពន្លា LZMA",
    desc: T(
      'Decompresses LZMA1 data: .lzma ("LZMA alone") files and raw LZMA1 streams, with a full range decoder written for this page.',
      'ពន្លាទិន្នន័យ LZMA1៖ ឯកសារ .lzma ("LZMA alone") និង stream LZMA1 ដើម ដោយប្រើ range decoder ពេញលេញដែលសរសេរសម្រាប់ទំព័រនេះ។',
    ),
    use: T(
      "Use it to read .lzma files made by xz --format=lzma or lzma; for .xz containers or 7z archives you need other tools (not supported here).",
      "ប្រើដើម្បីអានឯកសារ .lzma ដែលបង្កើតដោយ xz --format=lzma ឬ lzma ចំពោះ .xz ឬ 7z ត្រូវការឧបករណ៍ផ្សេង (មិនគាំទ្រនៅទីនេះ)។",
    ),
    extra: [
      sel("format", ["alone", "raw"], "alone", [
        "alone = .lzma file with a 13-byte header; raw = bare LZMA1 data (set the parameters below).",
        "alone = ឯកសារ .lzma មាន header 13 បៃ៖ raw = ទិន្នន័យ LZMA1 ទទេ (កំណត់ប៉ារ៉ាម៉ែត្រខាងក្រោម)។",
      ]),
      num("props", 93, 0, 224, [
        "Raw only: properties byte (lc + lp*9 + pb*45); 93 is the lc=3, lp=0, pb=2 default.",
        "raw តែប៉ុណ្ណោះ៖ បៃ properties (lc + lp*9 + pb*45)៖ 93 គឺ lc=3 lp=0 pb=2 លំនាំដើម។",
      ]),
      num("dictSize", 8388608, 4096, 4294967295, ["Raw only: dictionary size in bytes.", "raw តែប៉ុណ្ណោះ៖ ទំហំ dictionary ជាបៃ។"]),
      num("uncompressedSize", 0, 0, LIMITS.outputBytes, [
        "Raw only: exact output size, or 0 when the stream ends with an end marker.",
        "raw តែប៉ុណ្ណោះ៖ ទំហំលទ្ធផលពិតប្រាកដ ឬ 0 ពេល stream ចប់ដោយ end marker។",
      ]),
    ],
    codec: lzmaCodec,
    limits: lim(
      "Decode only: there is no LZMA encoder in this tool. LZMA2 / .xz containers are not read. Declared sizes above 32 MiB are refused.",
      "ពន្លាតែប៉ុណ្ណោះ៖ គ្មាន LZMA encoder ក្នុងឧបករណ៍នេះ។ មិនអាន LZMA2 / .xz ទេ។ ទំហំដែលប្រកាសលើស 32 MiB ត្រូវបានបដិសេធ។",
    ),
    samples: [S(VEC.lzmaAlone), S(VEC.lzmaRaw, { format: "raw", props: 93, dictSize: 8388608, uncompressedSize: 0, outputFormat: "hex" })],
  }),
  "bzip2-compressor-decompressor": codecTool({
    id: "bzip2",
    decodeOnly: true,
    nameKh: "ឧបករណ៍ពន្លា Bzip2",
    desc: T(
      "Decompresses bzip2 (.bz2) data with a full decoder: Huffman, MTF, run-length, inverse BWT, multiple blocks and streams, CRC checks.",
      "ពន្លាទិន្នន័យ bzip2 (.bz2) ដោយ decoder ពេញលេញ៖ Huffman MTF run-length inverse BWT block និង stream ច្រើន និងការត្រួតពិនិត្យ CRC។",
    ),
    use: T(
      "Use it to unpack .bz2 payloads and bzip2 tarballs' first layer; to produce bzip2 use the command line (not available here).",
      "ប្រើដើម្បីពន្លា payload .bz2 និងស្រទាប់ដំបូងនៃ tarball bzip2 ចំពោះការបង្កើត bzip2 ប្រើបន្ទាត់ពាក្យបញ្ជា (មិនមានទីនេះ)។",
    ),
    limits: lim(
      "Decode only: no bzip2 encoder. Randomised blocks (obsolete since bzip2 0.9.5) are rejected. Every block CRC and the stream CRC are verified.",
      "ពន្លាតែប៉ុណ្ណោះ៖ គ្មាន bzip2 encoder។ block randomised (ហួសសម័យតាំងពី bzip2 0.9.5) ត្រូវបានបដិសេធ។ CRC របស់ block និង stream ត្រូវបានផ្ទៀងផ្ទាត់។",
    ),
    samples: [
      S(VEC.bzip2),
      S(
        "425a6839314159265359968bb161000008d580001060010800262fdc002000415feaa4c8f51a0da429a646262626d6a4bd425148d33476bb2ca1874baadd64d1f2584b4ab843672fc5dc914e142425a2ec5840",
        { dataFormat: "hex", outputFormat: "hex" },
      ),
    ],
  }),
  "snappy-compressor-decompressor": codecTool({
    id: "snappy",
    nameKh: "ឧបករណ៍បង្ហាប់ / ពន្លា Snappy",
    desc: T(
      "Compresses and decompresses Snappy: the framing format (.sz, with CRC-32C) and raw blocks, implemented in this page.",
      "បង្ហាប់ និងពន្លា Snappy៖ ទម្រង់ framing (.sz មាន CRC-32C) និង block ដើម ដែលបានអនុវត្តក្នុងទំព័រនេះ។",
    ),
    use: T(
      "Pick this for Hadoop / Kafka / LevelDB style payloads; choose raw blocks for bare Snappy data without the sNaPpY stream header.",
      "ជ្រើសនេះសម្រាប់ payload ក្នុងរចនាប័ទ្ម Hadoop / Kafka / LevelDB ជ្រើស block ដើមសម្រាប់ទិន្នន័យ Snappy ទទេគ្មាន header sNaPpY។",
    ),
    extra: [
      sel("format", ["framed", "raw"], "framed", [
        "framed = the Snappy framing format with checksums; raw = one bare Snappy block.",
        "framed = ទម្រង់ framing Snappy មាន checksum៖ raw = block Snappy ទទេមួយ។",
      ]),
    ],
    codec: (o) => ({ id: o.choice("format", ["framed", "raw"] as const, "framed") === "framed" ? "snappy" : "snappy-raw", options: {} }),
    limits: lim(
      "Full encoder and decoder. Raw blocks are limited to the size of the input; the framing encoder splits into 64 KiB chunks. Compressed offsets stay within 64 KiB, so ratios are lower than google/snappy on repetitive data.",
      "encoder និង decoder ពេញលេញ។ block ដើមកំណត់ត្រឹមទំហំទិន្នន័យបញ្ចូល ហើយ framing ចែកជាចំណែក 64 KiB។ offset នៅក្នុង 64 KiB ដូច្នេះអនុបាតទាបជាង google/snappy លើទិន្នន័យដដែលៗ។",
    ),
    samples: [S(VEC.text), S(VEC.snappyRawHello, { mode: "decompress", format: "raw" })],
  }),
};

/* ---------- text compression (any algorithm) ---------- */

const TEXT_ALGOS = ["gzip", "zlib", "deflate-raw", "brotli", "lz4", "lz4-block", "snappy", "snappy-raw", "bzip2", "lzma"] as const;

const textCompression: EncTool = textTool(
  {
    nameKh: "ការបង្ហាប់ / ពន្លាអត្ថបទ",
    desc: T(
      "Compresses UTF-8 text to Base64 (or hex) with the algorithm of your choice and decompresses it back, with size statistics.",
      "បង្ហាប់អត្ថបទ UTF-8 ទៅ Base64 (ឬ hex) ដោយ algorithm តាមជម្រើស ហើយពន្លាត្រឡប់ ជាមួយស្ថិតិទំហំ។",
    ),
    use: T(
      "Use it to shrink a string for a URL, cookie or JSON field in one step; the per-algorithm tools expose more options and binary input.",
      "ប្រើដើម្បីបង្រួមអក្សរសម្រាប់ URL cookie ឬវាល JSON ក្នុងជំហានតែមួយ ឧបករណ៍តាម algorithm មានជម្រើសច្រើនជាង និងទទួលទិន្នន័យគោលពីរ។",
    ),
    options: [
      O.mode(["compress", "decompress"]),
      sel("algorithm", TEXT_ALGOS, "gzip", [
        "Compression algorithm (bzip2 and lzma decompress only).",
        "algorithm បង្ហាប់ (bzip2 និង lzma ពន្លាបានតែប៉ុណ្ណោះ)។",
      ]),
      O.level(),
      O.dataFormat(),
    ],
    samples: [
      S("Compress this text, then decompress it again. ".repeat(4), { algorithm: "gzip" }),
      S(VEC.zlib, { mode: "decompress", algorithm: "zlib" }),
    ],
    limits: lim(
      "Text only (UTF-8 in and out): use the per-algorithm tools for binary data. Lone surrogates become U+FFFD before compression.",
      "អត្ថបទតែប៉ុណ្ណោះ (UTF-8 ចូលចេញ)៖ ប្រើឧបករណ៍តាម algorithm សម្រាប់ទិន្នន័យគោលពីរ។ surrogate តែឯងក្លាយជា U+FFFD មុនបង្ហាប់។",
    ),
  },
  async (text, o) => {
    const id = o.choice("algorithm", TEXT_ALGOS, "gzip") as AlgoId;
    const mode = o.choice("mode", ["compress", "decompress"] as const, "compress");
    if (mode === "compress") {
      const input = parseBytes(text, "utf8");
      checkBytes(input.length);
      const out = await compressWith(id, input, { level: o.int("level", 6, 1, 9) });
      const s = writeData(out, o);
      return textOut(s, "compressed.txt", {
        algorithm: ALGO_LABELS[id],
        inputBytes: input.length,
        compressedBytes: out.length,
        ratio: ratioOf(input.length, out.length),
        outputChars: s.length,
      });
    }
    const data = readData(text, o);
    const res = await decompressWith(id, data);
    return textOut(formatBytes(res.data, "utf8"), "decompressed.txt", {
      algorithm: ALGO_LABELS[id],
      compressedBytes: data.length,
      decompressedBytes: res.data.length,
      ...res.info,
    });
  },
);

/* ---------- gzip / zlib <-> Base64 ---------- */

const B64_OPTS = (): EncOption[] => [
  bool("urlSafe", false, ["Use the URL-safe Base64 alphabet.", "ប្រើអក្ខរក្រម Base64 URL-safe។"]),
  bool("padding", true, ["Keep = padding.", "រក្សា = padding។"]),
  num("lineWidth", 0, 0, 1000, ["Wrap every N characters (0 = single line).", "ចុះបន្ទាត់រាល់ N តួអក្សរ (0 = មួយបន្ទាត់)។"]),
];

const wrapLine = (s: string, w: number): string => (w > 0 ? (s.match(new RegExp(`.{1,${w}}`, "g")) ?? [s]).join("\n") : s);

function toBase64Wrapper(kind: "gzip" | "zlib"): EncTool {
  const gz = kind === "gzip";
  return fileTool(
    {
      nameKh: gz ? "Gzip ទៅ Base64" : "Zlib ទៅ Base64",
      desc: gz
        ? T(
            "Encodes a .gz file as Base64 after checking its gzip header and CRC, or gzips a raw file first.",
            "អ៊ិនកូដឯកសារ .gz ជា Base64 បន្ទាប់ពីពិនិត្យ header gzip និង CRC ឬ gzip ឯកសារដើមជាមុន។",
          )
        : T(
            "Encodes a zlib stream file as Base64 after checking its header and Adler-32, or zlib-compresses a raw file first.",
            "អ៊ិនកូដឯកសារ stream zlib ជា Base64 បន្ទាប់ពីពិនិត្យ header និង Adler-32 ឬបង្ហាប់ zlib ឯកសារដើមជាមុន។",
          ),
      use: gz
        ? T(
            "Use it to move a gzip file through JSON or an API; the gzip compressor works on pasted text instead of files.",
            "ប្រើដើម្បីផ្ទេរឯកសារ gzip តាម JSON ឬ API ឧបករណ៍ gzip compressor ធ្វើការលើអត្ថបទបិទភ្ជាប់ជំនួសឯកសារ។",
          )
        : T(
            "Use it to carry a zlib / deflate blob as text; for .gz files use gzip-to-base64.",
            "ប្រើដើម្បីដឹកជញ្ជូន blob zlib / deflate ជាអត្ថបទ ចំពោះឯកសារ .gz ប្រើ gzip-to-base64។",
          ),
      files: {
        label: gz ? "Gzip file" : "Zlib file",
        accept: gz ? [".gz", ".gzip", "application/gzip", "*"] : [".zz", ".zlib", "*"],
        min: 1,
        max: 1,
      },
      options: [
        sel("source", ["compressed", "raw"], "compressed", [
          `compressed = the file is already ${kind} data (verified); raw = compress the file first at the chosen level.`,
          `compressed = ឯកសារជាទិន្នន័យ ${kind} រួចហើយ (ត្រូវបានផ្ទៀងផ្ទាត់)៖ raw = បង្ហាប់ឯកសារជាមុនតាមកម្រិតដែលបានជ្រើស។`,
        ]),
        O.level(),
        ...B64_OPTS(),
      ],
      samples: [
        { file: { name: gz ? "hello.gz" : "hello.zz", type: "application/octet-stream", base64: gz ? SAMPLE.gz : VEC.zlib } },
        {
          file: { name: "hello.txt", type: "text/plain", base64: SAMPLE.txt },
          options: { source: "raw", level: 9, urlSafe: true, padding: false, lineWidth: 16 },
        },
      ],
      limits: lim(
        `Files up to 16 MiB. In compressed mode the whole stream is inflated once to verify it (checksum included).`,
        `ឯកសារដល់ 16 MiB។ ក្នុងរបៀប compressed stream ទាំងមូលត្រូវបានពន្លាម្តងដើម្បីផ្ទៀងផ្ទាត់ (រួមទាំង checksum)។`,
      ),
    },
    (bytes, file, o) => {
      const raw = o.choice("source", ["compressed", "raw"] as const, "compressed") === "raw";
      const meta: Record<string, string | number | boolean | null> = { fileName: file.name, inputBytes: bytes.length };
      let out = bytes;
      if (raw) out = deflateFor(kind, bytes, o.int("level", 6, 1, 9));
      else {
        const info = gz ? parseGzip(bytes) : parseZlib(bytes);
        if (!info)
          fail(
            "NOT_COMPRESSED",
            [
              `The file is not a valid ${kind} stream (bad header). Choose "raw" to compress it first.`,
              `ឯកសារមិនមែន stream ${kind} ត្រឹមត្រូវទេ (header ខុស)។ ជ្រើស "raw" ដើម្បីបង្ហាប់ជាមុន។`,
            ],
            {},
          );
        const plain = inflateBytes(bytes, kind);
        meta.decompressedBytes = plain.length;
        if (gz) {
          const g = parseGzip(bytes)!;
          meta.crcOk = gzipCrcOk(plain, g);
          meta.gzipName = g.name;
          meta.os = gzipOsName(g.os);
        }
      }
      capOutput(out.length * 1.4, T("The Base64 text", "អត្ថបទ Base64"));
      const text = wrapLine(
        b64Encode(out, { urlSafe: o.bool("urlSafe"), padding: o.bool("padding", true) }),
        o.int("lineWidth", 0, 0, 1000),
      );
      return textOut(text, `${safeFileName(baseName(file.name), "data")}.${kind}.base64.txt`, {
        ...meta,
        compressedBytes: out.length,
        outputChars: text.length,
      });
    },
  );
}

const deflateFor = (kind: "gzip" | "zlib", b: Uint8Array, level: number): Uint8Array => deflateBytes(b, kind, level);

function fromBase64Wrapper(kind: "gzip" | "zlib"): EncTool {
  const gz = kind === "gzip";
  return bigTextTool(
    {
      nameKh: gz ? "Base64 ទៅ Gzip" : "Base64 ទៅ Zlib",
      desc: gz
        ? T(
            "Decodes Base64 into a .gz file (header checked) or straight into the decompressed file.",
            "ឌីកូដ Base64 ជាឯកសារ .gz (បានពិនិត្យ header) ឬជាឯកសារដែលបានពន្លាផ្ទាល់។",
          )
        : T(
            "Decodes Base64 into a zlib stream file (header checked) or straight into the decompressed file.",
            "ឌីកូដ Base64 ជាឯកសារ stream zlib (បានពិនិត្យ header) ឬជាឯកសារដែលបានពន្លាផ្ទាល់។",
          ),
      use: gz
        ? T(
            "Use it for a Base64 gzip blob from an API or a log; choose the decompressed output to get the original file in one step.",
            "ប្រើសម្រាប់ blob gzip Base64 ពី API ឬ log ជ្រើសលទ្ធផលពន្លាដើម្បីបានឯកសារដើមក្នុងជំហានតែមួយ។",
          )
        : T(
            "Use it for a Base64 zlib / deflate blob; for gzip use base64-to-gzip.",
            "ប្រើសម្រាប់ blob zlib / deflate Base64 ចំពោះ gzip ប្រើ base64-to-gzip។",
          ),
      options: [
        sel("output", ["compressed-file", "decompressed"], "compressed-file", [
          `compressed-file = the ${kind} bytes; decompressed = inflate them and return the original file.`,
          `compressed-file = បៃ ${kind}៖ decompressed = ពន្លា ហើយប្រគល់ឯកសារដើម។`,
        ]),
        bool("verify", true, [
          "Inflate once to verify the checksum before returning a compressed file.",
          "ពន្លាម្តងដើម្បីផ្ទៀងផ្ទាត់ checksum មុនប្រគល់ឯកសារដែលបានបង្ហាប់។",
        ]),
        str("filename", "", ["Name of the downloaded file (empty = automatic).", "ឈ្មោះឯកសារទាញយក (ទទេ = ស្វ័យប្រវត្តិ)។"]),
      ],
      samples: [
        { input: gz ? SAMPLE.gz : VEC.zlib },
        { input: gz ? SAMPLE.gz : VEC.zlib, options: { output: "decompressed", filename: "plain" } },
      ],
      limits: lim("Decoded size is capped at 16 MiB.", "ទំហំបន្ទាប់ពីឌីកូដកំណត់ត្រឹម 16 MiB។"),
    },
    (text, o) => {
      const bytes = b64Decode(text);
      const info = gz ? parseGzip(bytes) : parseZlib(bytes);
      if (!info)
        return fail("NOT_COMPRESSED", [
          `The decoded bytes are not a valid ${kind} stream (bad header).`,
          `បៃដែលបានឌីកូដមិនមែន stream ${kind} ត្រឹមត្រូវទេ (header ខុស)។`,
        ]);
      const given = o.str("filename", "") ?? "";
      if (o.choice("output", ["compressed-file", "decompressed"] as const, "compressed-file") === "compressed-file") {
        if (o.bool("verify", true)) inflateBytes(bytes, kind);
        const name = safeFileName(given, `data.${gz ? "gz" : "zz"}`);
        return binaryOut(bytes, name, gz ? "application/gzip" : "application/zlib", {
          fileName: name,
          outputBytes: bytes.length,
          verified: o.bool("verify", true),
        });
      }
      const plain = inflateBytes(bytes, kind);
      const t = typeInfo(plain, "file");
      const inner = gz ? parseGzip(bytes)?.name : null;
      const name = safeFileName(given || inner || "", `decompressed.${t.ext}`);
      return binaryOut(plain, name.includes(".") ? name : `${name}.${t.ext}`, t.mime, {
        fileName: name,
        compressedBytes: bytes.length,
        outputBytes: plain.length,
        detectedType: t.typeName || "unknown",
      });
    },
  );
}

export const COMPRESS_TOOLS: Record<string, EncTool> = {
  ...CODEC_TOOLS,
  "text-compression-decompression": textCompression,
  ...COMPRESS_ANALYSIS_TOOLS,
  "gzip-to-base64": toBase64Wrapper("gzip"),
  "base64-to-gzip": fromBase64Wrapper("gzip"),
  "zlib-to-base64": toBase64Wrapper("zlib"),
  "base64-to-zlib": fromBase64Wrapper("zlib"),
};
