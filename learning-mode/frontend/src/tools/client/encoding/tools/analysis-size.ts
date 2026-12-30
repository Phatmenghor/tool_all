/* Encoded text analyzer, size and overhead calculators and the all-encodings comparison. */
import pako from "pako";
import { ALPHABETS, BASE_NAMES, encodeBase, type BaseName } from "../core/base-codecs";
import { LIMITS, shannonEntropy, toHex, utf8, wrapLines } from "../core/bytes";
import { pick, type Pair } from "../core/errors";
import type { Opts } from "../../shared/opts";
import { bool, num, textTool, type EncTool } from "../core/spec";
import {
  detectEncodings,
  htmlEncode,
  inputFormatOpt,
  percentEncodeBytes,
  printableRatio,
  readBytes,
  round,
  unicodeEscape,
} from "./analysis-lib";

const D = (en: string, kh: string): Pair => [en, kh];
const log2 = Math.log2;
const ceilDiv = (a: number, b: number): number => Math.ceil(a / b);

interface SizeRow {
  encoding: string;
  length: number;
  exact: boolean;
  formula: string;
}

/** Encoded length of every base encoding for n bytes; real encoding when the bytes are known, formulas otherwise. */
export function baseSizes(n: number, bytes?: Uint8Array): SizeRow[] {
  const real = (name: BaseName, formula: string, opts = {}): SizeRow | null => {
    if (!bytes) return null;
    try {
      return { encoding: name, length: encodeBase(name, bytes, opts).length, exact: true, formula };
    } catch {
      return null;
    }
  };
  const est = (name: BaseName, radix: number): SizeRow => ({
    encoding: name,
    length: Math.ceil((n * 8) / log2(radix)),
    exact: false,
    formula: `ceil(n * 8 / log2(${radix}))`,
  });
  const rows: SizeRow[] = [
    { encoding: "base16", length: 2 * n, exact: true, formula: "2n" },
    { encoding: "base32", length: 8 * ceilDiv(n, 5), exact: true, formula: "8 * ceil(n / 5)" },
    { encoding: "base32hex", length: 8 * ceilDiv(n, 5), exact: true, formula: "8 * ceil(n / 5)" },
    real("base36", "ceil(n * 8 / log2(36)) (+ leading zero bytes)") ?? est("base36", 36),
    { encoding: "base45", length: 3 * Math.floor(n / 2) + 2 * (n % 2), exact: true, formula: "3 * floor(n / 2) + 2 * (n mod 2)" },
    real("base58", "ceil(n * 8 / log2(58)) (+ leading zero bytes)") ?? est("base58", 58),
    real("base58check", "Base58 of (1 version + n + 4 checksum) bytes") ?? {
      encoding: "base58check",
      length: Math.ceil(((n + 5) * 8) / log2(58)),
      exact: false,
      formula: "ceil((n + 5) * 8 / log2(58))",
    },
    real("base62", "ceil(n * 8 / log2(62)) (+ leading zero bytes)") ?? est("base62", 62),
    { encoding: "base64", length: 4 * ceilDiv(n, 3), exact: true, formula: "4 * ceil(n / 3)" },
    { encoding: "base64url (no padding)", length: Math.ceil((n * 4) / 3), exact: true, formula: "ceil(4n / 3)" },
    real("base85", "5 * floor(n / 4) + (n mod 4 ? n mod 4 + 1 : 0)") ?? {
      encoding: "base85",
      length: 5 * Math.floor(n / 4) + (n % 4 ? (n % 4) + 1 : 0),
      exact: false,
      formula: "5 * floor(n / 4) + (n mod 4 ? n mod 4 + 1 : 0)",
    },
    real("ascii85", "5 * floor(n / 4) + (n mod 4 ? n mod 4 + 1 : 0), 'z' saves 4 bytes per all-zero group") ?? {
      encoding: "ascii85",
      length: 5 * Math.floor(n / 4) + (n % 4 ? (n % 4) + 1 : 0),
      exact: false,
      formula: "5 * floor(n / 4) + (n mod 4 ? n mod 4 + 1 : 0) (upper bound)",
    },
    real("z85", "5 * ceil(n / 4) after zero padding to a multiple of 4") ?? {
      encoding: "z85",
      length: 5 * ceilDiv(n, 4),
      exact: n % 4 === 0,
      formula: "5 * ceil(n / 4) (needs n to be a multiple of 4)",
    },
    real("base91", "about n * 16 / 13 (1.2308 to 1.2308 per byte)") ?? {
      encoding: "base91",
      length: Math.ceil((n * 16) / 13),
      exact: false,
      formula: "about ceil(n * 16 / 13)",
    },
  ];
  return rows.filter((r): r is SizeRow => !!r);
}

/** Every size row for a payload of n bytes (and the real bytes when known). */
export function allSizes(n: number, bytes: Uint8Array | undefined, lineWidth: number): SizeRow[] {
  const b64 = 4 * ceilDiv(n, 3);
  const lines = Math.max(1, ceilDiv(b64, lineWidth));
  const dataPrefix = "data:application/octet-stream;base64,".length;
  const rows = [
    ...baseSizes(n, bytes),
    {
      encoding: `base64 with line breaks (${lineWidth}, CRLF)`,
      length: b64 + (b64 ? (lines - 1) * 2 : 0),
      exact: true,
      formula: "base64 + 2 * (ceil(base64 / width) - 1)",
    },
    {
      encoding: "data URI (application/octet-stream;base64)",
      length: dataPrefix + b64,
      exact: true,
      formula: `${dataPrefix} + base64 length`,
    },
  ];
  if (bytes)
    rows.push({
      encoding: "percent-encoding",
      length: percentEncodeBytes(bytes).length,
      exact: true,
      formula: "n + 2 * (bytes outside A-Z a-z 0-9 - . _ ~)",
    });
  else rows.push({ encoding: "percent-encoding (worst case)", length: 3 * n, exact: true, formula: "3n (best case n)" });
  return rows;
}

const bytesOpt = { ...num("bytes", 0, 0, 1e12), desc: D("Raw size in bytes, used when the input is empty.", "ទំហំឆៅជាបៃ ប្រើពេលទិន្នន័យទទេ។") };
const widthOpt = {
  ...num("lineWidth", 76, 4, 1000),
  desc: D(
    "Line width for the wrapped Base64 row (76 for MIME, 64 for PEM).",
    "ទទឹងបន្ទាត់សម្រាប់ Base64 ដែលបំបែកបន្ទាត់ (76 សម្រាប់ MIME, 64 សម្រាប់ PEM)។",
  ),
};

function payload(text: string, o: Opts, fmt?: string): { n: number; bytes?: Uint8Array } {
  if (text !== "") {
    const b = fmt ? readBytes(text, fmt) : utf8(text);
    return { n: b.length, bytes: b };
  }
  return { n: Math.floor(o.num("bytes", 0, 0, 1e12)) };
}

export const sizeTools: Record<string, EncTool> = {
  "encoded-text-analyzer": textTool(
    {
      nameKh: "ឧបករណ៍វិភាគអត្ថបទអ៊ិនកូដ",
      desc: D(
        "Describes an encoded string: length, character classes, alphabet coverage for every base encoding, padding, entropy, printable ratio and the likely encodings.",
        "ពិពណ៌នាខ្សែអ៊ិនកូដ៖ ប្រវែង ថ្នាក់តួអក្សរ ការគ្របដណ្ដប់អក្សរសម្រាប់គ្រប់ Base encoding padding អ៊ិនត្រូពី សមាមាត្របោះពុម្ពបាន និងការអ៊ិនកូដដែលទំនង។",
      ),
      use: D(
        "Use it for a fingerprint of an unknown string. The Automatic Encoding Detector focuses on the ranked guess; this one shows the measurements behind it.",
        "ប្រើដើម្បីទទួលស្នាមម្រាមដៃនៃខ្សែមិនស្គាល់។ ឧបករណ៍រកឃើញការអ៊ិនកូដផ្ដោតលើការទស្សន៍ទាយតាមលំដាប់ ឯឧបករណ៍នេះបង្ហាញការវាស់វែងនៅពីក្រោយ។",
      ),
      samples: [{ input: "SGVsbG8sIFdvcmxkIQ==" }, { input: "JBSWY3DPEBLW64TMMQ======\n" }],
      limits: D(
        "Statistics of a short string are noisy; entropy below about 100 characters is only indicative.",
        "ស្ថិតិនៃខ្សែខ្លីមានភាពរំខាន អ៊ិនត្រូពីក្រោម ១០០ តួអក្សរគ្រាន់តែជាការបង្ហាញ។",
      ),
      ui: { outputLanguage: "json" },
    },
    (text) => {
      const s = text.trim();
      const chars = Array.from(s);
      const distinct = new Set(chars);
      const count = (re: RegExp) => (s.match(re) ?? []).length;
      const pad = /=*$/.exec(s)![0].length;
      const entropy = shannonEntropy(chars);
      const coverage = BASE_NAMES.map((name) => {
        const set = new Set(
          name === "base58" || name === "base58check"
            ? ALPHABETS.base58.bitcoin
            : name === "base62"
              ? ALPHABETS.base62.digitsFirst
              : name === "ascii85"
                ? Array.from({ length: 85 }, (_, i) => String.fromCharCode(33 + i)).join("")
                : name === "base16"
                  ? "0123456789ABCDEFabcdef"
                  : name === "base36"
                    ? ALPHABETS.base36 + ALPHABETS.base36.toUpperCase()
                    : (ALPHABETS as unknown as Record<string, string>)[name],
        );
        const body = chars.filter((c) => c !== "=");
        const inside = body.filter((c) => set.has(c));
        return {
          encoding: name,
          allCharactersFit: body.length > 0 && inside.length === body.length,
          fitPercent: round(body.length ? (inside.length / body.length) * 100 : 0, 1),
          alphabetSize: set.size,
        };
      });
      const det = detectEncodings(s).slice(0, 5);
      return {
        length: s.length,
        utf8Bytes: utf8(s).length,
        distinctCharacters: distinct.size,
        upperCase: count(/[A-Z]/g),
        lowerCase: count(/[a-z]/g),
        digits: count(/[0-9]/g),
        whitespace: count(/\s/g),
        symbols: count(/[^A-Za-z0-9\s]/g),
        nonAscii: count(/[^\x00-\x7f]/g),
        paddingCharacters: pad,
        lengthMod4: s.length % 4,
        lengthMod8: s.length % 8,
        entropyBitsPerChar: round(entropy),
        maxEntropyBitsPerChar: round(distinct.size > 1 ? log2(distinct.size) : 0),
        printableRatio: round(printableRatio(s)),
        charactersUsed: Array.from(distinct).sort().join("").slice(0, 120),
        likelyEncodings: det.map((c) => ({ encoding: c.id, confidence: c.confidence, reason: pick(c.reason) })),
        alphabetCoverage: coverage,
      };
    },
  ),

  "encoded-data-size-calculator": textTool(
    {
      nameKh: "ឧបករណ៍គណនាទំហំទិន្នន័យអ៊ិនកូដ",
      desc: D(
        "Gives the encoded length of a payload (from its text or a raw byte count) in every Base encoding, hex, percent-encoding, wrapped Base64 and a data URI, with the formula shown.",
        "ផ្ដល់ប្រវែងអ៊ិនកូដនៃ payload (ពីអត្ថបទ ឬចំនួនបៃឆៅ) ក្នុងគ្រប់ Base encoding hex percent-encoding Base64 បំបែកបន្ទាត់ និង data URI ជាមួយរូបមន្តបង្ហាញ។",
      ),
      use: D(
        "Use it to plan storage or limits (cookies, URLs, JSON fields) for a known size. For percentages and ratios use the Encoding Overhead Calculator; to see the actual outputs use the Encoding Comparison Tool.",
        "ប្រើដើម្បីគ្រោងទំហំផ្ទុក ឬដែនកំណត់ (cookie, URL, វាល JSON) សម្រាប់ទំហំដែលស្គាល់។ សម្រាប់ភាគរយ និងសមាមាត្រ សូមប្រើឧបករណ៍គណនា overhead ហើយចង់ឃើញលទ្ធផលពិតសូមប្រើឧបករណ៍ប្រៀបធៀប។",
      ),
      optional: true,
      options: [bytesOpt, widthOpt],
      samples: [{ input: "Hello, World!" }, { input: "", options: { bytes: 1000000, lineWidth: 64 } }],
      limits: D(
        "With only a byte count, variable-length encodings (Base36/58/62/91, Ascii85) are estimates and marked exact: false; paste real text to get exact lengths. gzip is not estimated.",
        "ពេលមានតែចំនួនបៃ ការអ៊ិនកូដប្រវែងអថេរ (Base36/58/62/91, Ascii85) ជាការប៉ាន់ស្មាន ហើយសម្គាល់ exact: false។ បិទភ្ជាប់អត្ថបទពិតដើម្បីបានប្រវែងច្បាស់លាស់។ gzip មិនត្រូវបានប៉ាន់ស្មានទេ។",
      ),
      ui: { outputLanguage: "json" },
    },
    (text, o) => {
      const p = payload(text, o);
      const rows = allSizes(p.n, p.bytes, o.int("lineWidth", 76, 4, 1000));
      return { rawBytes: p.n, source: p.bytes ? "text (UTF-8)" : "byte count", sizes: rows.map((r) => ({ ...r, formula: r.formula })) };
    },
  ),

  "encoding-overhead-calculator": textTool(
    {
      nameKh: "ឧបករណ៍គណនា Overhead នៃការអ៊ិនកូដ",
      desc: D(
        "Shows how much larger each encoding makes data (extra bytes, percent and ratio), plus UTF-8/16/32 and percent-encoding best, average and worst cases for a sample text.",
        "បង្ហាញថាការអ៊ិនកូដនីមួយៗធ្វើឲ្យទិន្នន័យធំជាងប៉ុនណា (បៃបន្ថែម ភាគរយ និងសមាមាត្រ) ព្រមទាំង UTF-8/16/32 និងករណីល្អបំផុត មធ្យម អាក្រក់បំផុតនៃ percent-encoding សម្រាប់អត្ថបទគំរូ។",
      ),
      use: D(
        "Use it to compare the cost of encodings in percent. For exact lengths and formulas use the Encoded Data Size Calculator.",
        "ប្រើដើម្បីប្រៀបធៀបថ្លៃនៃការអ៊ិនកូដជាភាគរយ។ សម្រាប់ប្រវែងច្បាស់លាស់ និងរូបមន្ត សូមប្រើឧបករណ៍គណនាទំហំទិន្នន័យអ៊ិនកូដ។",
      ),
      optional: true,
      options: [
        bytesOpt,
        widthOpt,
        { ...bool("includeUtf", true), desc: D("Add UTF-8/16/32 sizes when the input is text.", "បន្ថែមទំហំ UTF-8/16/32 ពេលទិន្នន័យជាអត្ថបទ។") },
      ],
      samples: [{ input: "Hello, World! \u1781\u17d2\u1798\u17c2\u179a" }, { input: "", options: { bytes: 4096, includeUtf: false } }],
      limits: D(
        "Overhead is measured against the UTF-8 bytes of the text (or the byte count). Variable-length rows are estimates unless text was given.",
        "Overhead វាស់ធៀបនឹងបៃ UTF-8 នៃអត្ថបទ (ឬចំនួនបៃ)។ ជួរប្រវែងអថេរជាការប៉ាន់ស្មានលុះត្រាតែមានអត្ថបទ។",
      ),
      ui: { outputLanguage: "json" },
    },
    (text, o) => {
      const p = payload(text, o);
      const n = Math.max(1, p.n);
      const rows = allSizes(p.n, p.bytes, o.int("lineWidth", 76, 4, 1000)).map((r) => ({
        encoding: r.encoding,
        encodedLength: r.length,
        extraBytes: r.length - p.n,
        overheadPercent: round(((r.length - p.n) / n) * 100, 2),
        ratio: round(r.length / n, 4),
        exact: r.exact,
      }));
      const out: Record<string, unknown> = { rawBytes: p.n, source: p.bytes ? "text (UTF-8)" : "byte count", encodings: rows };
      if (p.bytes && text !== "") {
        const units = text.length;
        const cps = Array.from(text).length;
        if (o.bool("includeUtf", true)) {
          out.unicodeFormats = [
            { format: "UTF-8", bytes: p.n, bytesPerCodePoint: round(p.n / Math.max(1, cps), 3) },
            { format: "UTF-16", bytes: units * 2, bytesPerCodePoint: round((units * 2) / Math.max(1, cps), 3) },
            { format: "UTF-32", bytes: cps * 4, bytesPerCodePoint: 4 },
          ];
        }
        const pct = percentEncodeBytes(p.bytes).length;
        out.percentEncoding = {
          bestCase: `${p.n} bytes (all unreserved)`,
          worstCase: `${3 * p.n} bytes (every byte escaped)`,
          thisSample: pct,
          thisSampleRatio: round(pct / n, 3),
        };
      }
      return out;
    },
  ),

  "encoding-comparison-tool": textTool(
    {
      nameKh: "ឧបករណ៍ប្រៀបធៀបការអ៊ិនកូដ",
      desc: D(
        "Encodes the same input in every Base encoding, hex, binary, percent, HTML entities, \\u escapes and gzip+Base64 and lists the outputs and sizes side by side.",
        "អ៊ិនកូដទិន្នន័យតែមួយក្នុងគ្រប់ Base encoding hex binary percent HTML entity \\u escape និង gzip+Base64 ហើយរាយលទ្ធផល និងទំហំជាប់គ្នា។",
      ),
      use: D(
        "Use it to pick an encoding by looking at the real outputs. For formulas without data use the Encoded Data Size Calculator.",
        "ប្រើដើម្បីជ្រើសការអ៊ិនកូដដោយមើលលទ្ធផលពិត។ សម្រាប់រូបមន្តដោយគ្មានទិន្នន័យ សូមប្រើឧបករណ៍គណនាទំហំ។",
      ),
      options: [
        inputFormatOpt("text"),
        {
          ...num("maxOutputChars", 300, 20, 5000),
          desc: D(
            "Longest output text shown per encoding (the length is always exact).",
            "អត្ថបទលទ្ធផលវែងបំផុតដែលបង្ហាញក្នុងមួយការអ៊ិនកូដ (ប្រវែងត្រឹមត្រូវជានិច្ច)។",
          ),
        },
      ],
      samples: [{ input: "Hello, World!" }, { input: "48 65 6c 6c 6f", options: { inputFormat: "hex", maxOutputChars: 60 } }],
      limits: D(
        "Base36/58/62 handle at most 64 KiB; larger payloads show an error for that row only.",
        "Base36/58/62 គាំទ្រអតិបរមា 64 KiB បន្ទុកធំជាងបង្ហាញកំហុសតែជួរនោះប៉ុណ្ណោះ។",
      ),
      ui: { outputLanguage: "json" },
    },
    (text, o) => {
      const fmtName = o.choice("inputFormat", ["text", "hex", "base64", "binary", "decimal"], "text");
      const b = readBytes(text, fmtName);
      const maxOut = o.int("maxOutputChars", 300, 20, 5000);
      const asText = (() => {
        try {
          return new TextDecoder("utf-8", { fatal: true }).decode(b);
        } catch {
          return null;
        }
      })();
      const needText = (): string => {
        if (asText === null) throw new Error("input is not valid UTF-8 text");
        return asText;
      };
      const entries: [string, () => string][] = [
        ...BASE_NAMES.map((n): [string, () => string] => [n, () => encodeBase(n, b)]),
        ["hex", () => toHex(b)],
        ["binary", () => Array.from(b, (x) => x.toString(2).padStart(8, "0")).join(" ")],
        ["decimal bytes", () => Array.from(b).join(" ")],
        ["percent", () => percentEncodeBytes(b)],
        ["html entities", () => htmlEncode(needText())],
        ["unicode escape", () => unicodeEscape(needText())],
        ["gzip + base64", () => encodeBase("base64", pako.gzip(b))],
        ["base64 (76-column)", () => wrapLines(encodeBase("base64", b), 76, "\n")],
      ];
      if (b.length > LIMITS.inputBytes) return { error: "too large" };
      const rows = entries.map(([name, f]) => {
        try {
          const out = f();
          return {
            encoding: name,
            length: out.length,
            overheadPercent: round(((out.length - b.length) / Math.max(1, b.length)) * 100, 1),
            output: out.length > maxOut ? `${out.slice(0, maxOut)}…` : out,
          };
        } catch (e) {
          return { encoding: name, length: null, overheadPercent: null, output: null, note: e instanceof Error ? e.message : String(e) };
        }
      });
      const ok = rows.filter((r) => r.length !== null).sort((a, c) => (a.length as number) - (c.length as number));
      return { inputBytes: b.length, shortest: ok[0]?.encoding ?? null, longest: ok[ok.length - 1]?.encoding ?? null, encodings: rows };
    },
  ),
};
