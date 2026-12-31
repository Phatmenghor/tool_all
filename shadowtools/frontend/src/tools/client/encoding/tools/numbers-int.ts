/* Fixed-width integer tools: Endianness Converter, Signed/Unsigned converter, Two's Complement converter, BCD encoder/decoder. */
import { ERR, fail, type Pair } from "../core/errors";
import { RADIX_LIMITS, bitLength, parseSigned } from "../core/radix";
import { bool, num, sel, textOut, textTool, type EncTool } from "../core/spec";
import { inputLines, onLine, SEP_NAMES, SEPARATORS } from "./numbers-shared";

const T = (en: string, kh: string): Pair => [en, kh];
const hexOf = (n: bigint, digits: number): string => n.toString(16).padStart(digits, "0");
const pow2 = (bits: number): bigint => 1n << BigInt(bits);

/** Parses `[-]decimal`, `0x`, `0b` or `0o` into a BigInt (decimal when there is no prefix). */
export function parseAnyInt(raw: string): bigint {
  const s = raw.trim().replace(/[\s_,]/g, "");
  const m = /^([+-]?)0([xbo])/i.exec(s);
  const radix = m ? ({ x: 16, b: 2, o: 8 } as Record<string, number>)[m[2].toLowerCase()] : 10;
  const r = parseSigned(s, radix);
  return r.negative ? -r.value : r.value;
}

const groupBits = (bin: string): string => bin.replace(/(.{8})(?=.)/g, "$1 ");

/* ---------------------------------------------------------------- Endianness */

function swapWord(v: bigint, bytes: number): bigint {
  let out = 0n;
  for (let i = 0; i < bytes; i++) out = (out << 8n) | ((v >> BigInt(8 * i)) & 0xffn);
  return out;
}
const toSigned = (v: bigint, bits: number): bigint => (v >= pow2(bits - 1) ? v - pow2(bits) : v);
const spaced = (hex: string): string => hex.replace(/(..)(?=.)/g, "$1 ");

const endiannessConverter: EncTool = textTool(
  {
    nameKh: "កម្មវិធីបម្លែង Endianness",
    desc: T(
      "Swaps the byte order of 16, 32 or 64-bit words given as hexadecimal or decimal and shows the big-endian and little-endian bytes and the value each order represents.",
      "ប្តូរលំដាប់បៃនៃពាក្យ 16, 32 ឬ 64 ប៊ីតដែលផ្តល់ជា hexadecimal ឬទសភាគ ហើយបង្ហាញបៃ big-endian និង little-endian និងតម្លៃដែលលំដាប់នីមួយៗតំណាង។",
    ),
    use: T(
      "Use it to fix byte order of one or many words (network order vs x86). To see how a raw byte stream reads in both orders use Binary Data Viewer.",
      "ប្រើដើម្បីកែលំដាប់បៃនៃពាក្យមួយឬច្រើន (លំដាប់បណ្តាញ ធៀបនឹង x86)។ ដើម្បីមើលស្ទ្រីមបៃឆៅក្នុងលំដាប់ទាំងពីរ ប្រើ Binary Data Viewer។",
    ),
    limits: T(
      "Words are 16, 32 or 64 bits; hex tokens shorter than the width are left-padded with zeros, longer ones must be a whole number of words. Up to 5,000 words.",
      "ពាក្យមាន 16, 32 ឬ 64 ប៊ីត token hex ខ្លីជាងទទឹងត្រូវបំពេញសូន្យខាងឆ្វេង វែងជាងត្រូវជាចំនួនពាក្យគត់។ រហូតដល់ 5,000 ពាក្យ។",
    ),
    samples: [{ input: "12345678" }, { input: "-2 65535 4294967295", options: { inputFormat: "decimal", width: "32" } }],
    options: [
      sel(
        "inputFormat",
        ["hex", "decimal"],
        "hex",
        T("Whether the words are written in hexadecimal or decimal.", "ពាក្យសរសេរជា hexadecimal ឬទសភាគ។"),
      ),
      sel(
        "width",
        ["auto", "16", "32", "64"],
        "auto",
        T(
          "Word size in bits; auto picks the smallest of 16, 32 or 64 that holds the longest value.",
          "ទំហំពាក្យជាប៊ីត auto ជ្រើស 16, 32 ឬ 64 តូចបំផុតដែលផ្ទុកតម្លៃវែងបំផុត។",
        ),
      ),
    ],
  },
  (text, o) => {
    const fmt = o.choice("inputFormat", ["hex", "decimal"] as const, "hex");
    const wopt = o.choice("width", ["auto", "16", "32", "64"] as const, "auto");
    const toks = text.split(/[\s,;]+/).filter(Boolean);
    if (toks.length > RADIX_LIMITS.maxLines) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "5,000 words" });
    const clean = (t: string): string => t.replace(/^0x/i, "").replace(/[:_]/g, "");
    let width: number;
    if (wopt !== "auto") width = Number(wopt);
    else if (fmt === "hex") {
      const longest = Math.max(...toks.map((t) => clean(t).length));
      width = longest <= 4 ? 16 : longest <= 8 ? 32 : 64;
    } else {
      const longest = toks.reduce((m, t) => {
        const v = parseAnyInt(t);
        return (v < 0n ? -v : v) > m ? (v < 0n ? -v : v) : m;
      }, 0n);
      width = longest < pow2(16) ? 16 : longest < pow2(32) ? 32 : 64;
    }
    const bytes = width / 8;
    const digits = width / 4;
    const words: { token: string; value: bigint }[] = [];
    toks.forEach((t, i) =>
      onLine(i + 1, toks.length, () => {
        if (fmt === "decimal") {
          const v = parseAnyInt(t);
          if (v < -pow2(width - 1) || v >= pow2(width)) {
            fail(
              "OUT_OF_RANGE",
              ["{v} does not fit in {w} bits (allowed {lo} to {hi}).", "{v} មិនគ្រប់គ្រាន់ក្នុង {w} ប៊ីតទេ (អនុញ្ញាត {lo} ដល់ {hi})។"],
              { v, w: width, lo: -pow2(width - 1), hi: pow2(width) - 1n },
            );
          }
          words.push({ token: t, value: v < 0n ? v + pow2(width) : v });
          return;
        }
        const h = clean(t);
        if (!/^[0-9a-fA-F]+$/.test(h)) fail("BAD_HEX", ERR.badInput, { detail: `"${t}" is not hexadecimal` });
        if (h.length > digits && h.length % digits !== 0) {
          fail(
            "BAD_WORD",
            [
              '"{t}" has {n} digits; a {w}-bit word has {d}, so the group must be a whole number of words.',
              '"{t}" មាន {n} ខ្ទង់ ពាក្យ {w} ប៊ីតមាន {d} ដូច្នេះក្រុមត្រូវជាចំនួនពាក្យគត់។',
            ],
            { t, n: h.length, w: width, d: digits },
          );
        }
        if (words.length + h.length / digits > RADIX_LIMITS.maxLines) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "5,000 words" });
        for (let p = 0; p < h.length; p += digits) words.push({ token: t, value: BigInt(`0x${h.slice(p, p + digits)}`) });
      }),
    );
    const rows = words.map(({ token, value }) => {
      const swapped = swapWord(value, bytes);
      return {
        input: token,
        bigEndianBytes: spaced(hexOf(value, digits)),
        littleEndianBytes: spaced(hexOf(swapped, digits)),
        swappedHex: `0x${hexOf(swapped, digits)}`,
        valueAsBigEndian: value.toString(),
        valueAsLittleEndian: swapped.toString(),
        signedAsBigEndian: toSigned(value, width).toString(),
        signedAsLittleEndian: toSigned(swapped, width).toString(),
      };
    });
    return {
      width,
      words: rows.length,
      swappedHex: rows.map((r) => r.swappedHex.slice(2)).join(" "),
      rows,
    };
  },
);

/* ---------------------------------------------------------------- Signed / unsigned */

const BIT_CHOICES = ["8", "16", "32", "64", "128"] as const;

const signedUnsigned: EncTool = textTool(
  {
    nameKh: "កម្មវិធីបម្លែងចំនួនគត់មានសញ្ញា និងគ្មានសញ្ញា",
    desc: T(
      "Converts integers between signed (two's complement) and unsigned interpretations at 8, 16, 32, 64 or 128 bits, with range checks and the binary and hexadecimal bit pattern.",
      "បម្លែងចំនួនគត់រវាងការបកស្រាយមានសញ្ញា (two's complement) និងគ្មានសញ្ញាត្រង់ 8, 16, 32, 64 ឬ 128 ប៊ីត ជាមួយការត្រួតពិនិត្យជួរ និងលំនាំប៊ីតគោលពីរ និងដប់ប្រាំមួយ។",
    ),
    use: T(
      "Use it to reinterpret the same bits as signed or unsigned (for example -1 as 255). For a step-by-step encoding of one negative number use Two's Complement Converter.",
      "ប្រើដើម្បីបកស្រាយប៊ីតដូចគ្នាជាមានសញ្ញា ឬគ្មានសញ្ញា (ឧទាហរណ៍ -1 ជា 255)។ សម្រាប់ការអ៊ិនកូដមួយជំហានម្តងៗនៃលេខអវិជ្ជមានមួយ ប្រើ Two's Complement Converter។",
    ),
    limits: T(
      "Integers only, one per line (decimal, 0x, 0b or 0o). Out-of-range values are an error, never wrapped silently.",
      "ចំនួនគត់ប៉ុណ្ណោះ មួយក្នុងមួយបន្ទាត់ (ទសភាគ 0x, 0b ឬ 0o)។ តម្លៃក្រៅជួរជាកំហុស មិនត្រូវបានរុំដោយស្ងាត់ៗទេ។",
    ),
    samples: [
      { input: "-1", options: { bits: "8" } },
      { input: "0xFFFFFFFF\n2147483648\n-2147483648", options: { bits: "32", inputType: "auto" } },
    ],
    options: [
      sel("bits", BIT_CHOICES, "32", T("Integer width in bits.", "ទទឹងចំនួនគត់ជាប៊ីត។")),
      sel(
        "inputType",
        ["auto", "signed", "unsigned"],
        "auto",
        T(
          "How the input is read: auto accepts either range, signed or unsigned enforce one.",
          "របៀបអានទិន្នន័យបញ្ចូល៖ auto ទទួលយកជួរណាមួយ signed ឬ unsigned បង្ខំជួរមួយ។",
        ),
      ),
    ],
  },
  (text, o) => {
    const bits = Number(o.choice("bits", BIT_CHOICES, "32"));
    const kind = o.choice("inputType", ["auto", "signed", "unsigned"] as const, "auto");
    const sMin = -pow2(bits - 1);
    const sMax = pow2(bits - 1) - 1n;
    const uMax = pow2(bits) - 1n;
    const lines = inputLines(text);
    const rows = lines.map((line, i) =>
      onLine(i + 1, lines.length, () => {
        const v = parseAnyInt(line);
        const lo = kind === "unsigned" ? 0n : sMin;
        const hi = kind === "signed" ? sMax : uMax;
        if (v < lo || v > hi) {
          fail("OUT_OF_RANGE", ["{v} is outside the {kind} {bits}-bit range {lo} to {hi}.", "{v} នៅក្រៅជួរ {kind} {bits} ប៊ីត {lo} ដល់ {hi}។"], {
            v,
            kind,
            bits,
            lo,
            hi,
          });
        }
        const unsigned = v < 0n ? v + pow2(bits) : v;
        const signed = unsigned > sMax ? unsigned - pow2(bits) : unsigned;
        return {
          input: line.trim(),
          signed: signed.toString(),
          unsigned: unsigned.toString(),
          hex: `0x${hexOf(unsigned, bits / 4).toUpperCase()}`,
          binary: groupBits(unsigned.toString(2).padStart(bits, "0")),
          signBit: unsigned > sMax ? 1 : 0,
        };
      }),
    );
    return { bits, signedMin: sMin.toString(), signedMax: sMax.toString(), unsignedMax: uMax.toString(), rows };
  },
);

/* ---------------------------------------------------------------- Two's complement */

const twosComplement: EncTool = textTool(
  {
    nameKh: "កម្មវិធីបម្លែង Two's Complement",
    desc: T(
      "Converts a decimal integer to its two's complement binary and hexadecimal form at a chosen width, or decodes a two's complement bit pattern back to decimal, with explanatory steps and overflow errors.",
      "បម្លែងចំនួនគត់ទសភាគទៅជាទម្រង់ two's complement គោលពីរ និងដប់ប្រាំមួយតាមទទឹងដែលបានជ្រើស ឬឌីកូដលំនាំប៊ីត two's complement ត្រឡប់ទៅទសភាគ ជាមួយជំហានពន្យល់ និងកំហុសលើស។",
    ),
    use: T(
      "Use it to learn or check how a negative number is stored at any bit width (2 to 4096). To reinterpret existing bits as signed or unsigned across common widths use Signed and Unsigned Integer Converter.",
      "ប្រើដើម្បីរៀន ឬពិនិត្យថាលេខអវិជ្ជមានត្រូវបានរក្សាទុកយ៉ាងដូចម្តេចនៅទទឹងប៊ីតណាមួយ (2 ដល់ 4096)។ ដើម្បីបកស្រាយប៊ីតដែលមានជាមានសញ្ញា ឬគ្មានសញ្ញាតាមទទឹងទូទៅ ប្រើ Signed and Unsigned Integer Converter។",
    ),
    limits: T(
      "Width 2 to 4096 bits; a value outside the signed range for the width is an error with the bits it would need.",
      "ទទឹង 2 ដល់ 4096 ប៊ីត តម្លៃក្រៅជួរមានសញ្ញាសម្រាប់ទទឹងជាកំហុសជាមួយចំនួនប៊ីតដែលត្រូវការ។",
    ),
    samples: [
      { input: "-5", options: { bits: 8 } },
      { input: "0xFB", options: { mode: "decode", bits: 8, inputFormat: "hex" } },
    ],
    options: [
      sel(
        "mode",
        ["encode", "decode"],
        "encode",
        T("encode: decimal to two's complement; decode: bit pattern to decimal.", "encode៖ ទសភាគទៅ two's complement decode៖ លំនាំប៊ីតទៅទសភាគ។"),
      ),
      num("bits", 8, 2, 4096, T("Width in bits.", "ទទឹងជាប៊ីត។")),
      sel(
        "inputFormat",
        ["binary", "hex"],
        "binary",
        T("Decode only: whether the pattern is binary or hexadecimal.", "តែ decode៖ លំនាំជាគោលពីរ ឬ hexadecimal។"),
      ),
      sel(
        "shortInput",
        ["zero", "sign"],
        "zero",
        T(
          "Decode only: extend a pattern shorter than the width with zeros or by repeating its top bit.",
          "តែ decode៖ ពង្រីកលំនាំខ្លីជាងទទឹងដោយសូន្យ ឬដោយចម្លងប៊ីតខាងលើ។",
        ),
      ),
    ],
  },
  (text, o) => {
    const mode = o.choice("mode", ["encode", "decode"] as const, "encode");
    const bits = o.int("bits", 8, 2, 4096);
    const min = -pow2(bits - 1);
    const max = pow2(bits - 1) - 1n;
    const steps: string[] = [];
    let value: bigint;
    let pattern: bigint;
    if (mode === "encode") {
      value = parseAnyInt(text);
      if (value < min || value > max) {
        const need = value < 0n ? bitLength(-value - 1n) + 1 : bitLength(value) + 1;
        fail(
          "OVERFLOW",
          [
            "{v} does not fit in {bits} bits (range {lo} to {hi}); it needs at least {need} bits.",
            "{v} មិនគ្រប់គ្រាន់ក្នុង {bits} ប៊ីតទេ (ជួរ {lo} ដល់ {hi})។ វាត្រូវការយ៉ាងហោចណាស់ {need} ប៊ីត។",
          ],
          { v: value, bits, lo: min, hi: max, need },
        );
      }
      pattern = value < 0n ? value + pow2(bits) : value;
      const mag = value < 0n ? -value : value;
      steps.push(`Width: ${bits} bits, range ${min} to ${max}.`);
      if (value >= 0n)
        steps.push(`${value} is not negative, so write it in binary padded to ${bits} bits: ${pattern.toString(2).padStart(bits, "0")}.`);
      else {
        const magBin = mag.toString(2).padStart(bits, "0");
        const inverted = (pow2(bits) - 1n - mag).toString(2).padStart(bits, "0");
        steps.push(`Absolute value ${mag} in binary: ${magBin}.`);
        steps.push(`Invert every bit (one's complement): ${inverted}.`);
        steps.push(`Add 1: ${pattern.toString(2).padStart(bits, "0")}.`);
      }
    } else {
      const fmt = o.choice("inputFormat", ["binary", "hex"] as const, "binary");
      const raw = text
        .trim()
        .replace(/[\s_:,]/g, "")
        .replace(fmt === "hex" ? /^0x/i : /^0b/i, "");
      if (!(fmt === "hex" ? /^[0-9a-fA-F]+$/ : /^[01]+$/).test(raw))
        fail("BAD_PATTERN", ERR.badInput, { detail: `the pattern is not valid ${fmt}` });
      let b =
        fmt === "hex"
          ? BigInt(`0x${raw}`)
              .toString(2)
              .padStart(raw.length * 4, "0")
          : raw;
      if (b.length > bits) {
        if (/^0+$/.test(b.slice(0, b.length - bits))) b = b.slice(b.length - bits);
        else
          fail("OVERFLOW", ["The pattern has {n} significant bits but the width is {bits}.", "លំនាំមាន {n} ប៊ីតសំខាន់ ប៉ុន្តែទទឹងគឺ {bits}។"], {
            n: b.replace(/^0+/, "").length,
            bits,
          });
      } else if (b.length < bits) b = b.padStart(bits, o.choice("shortInput", ["zero", "sign"] as const, "zero") === "sign" ? b[0] : "0");
      pattern = BigInt(`0b${b}`);
      value = pattern > max ? pattern - pow2(bits) : pattern;
      steps.push(`Pattern (${bits} bits): ${b}.`);
      if (pattern <= max) steps.push(`The top bit is 0, so the number is positive: ${value}.`);
      else {
        const inv = (pow2(bits) - 1n - pattern).toString(2).padStart(bits, "0");
        steps.push(`The top bit is 1, so the number is negative.`);
        steps.push(`Invert every bit: ${inv}.`);
        steps.push(`Add 1 to get the magnitude: ${-value}, so the value is ${value}.`);
      }
    }
    return {
      mode,
      bits,
      decimal: value.toString(),
      binary: groupBits(pattern.toString(2).padStart(bits, "0")),
      hex: `0x${hexOf(pattern, Math.ceil(bits / 4)).toUpperCase()}`,
      unsigned: pattern.toString(),
      negative: value < 0n,
      rangeMin: min.toString(),
      rangeMax: max.toString(),
      steps,
    };
  },
);

/* ---------------------------------------------------------------- BCD */

const CODES = {
  "8421": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  excess3: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  aiken: [0, 1, 2, 3, 4, 11, 12, 13, 14, 15],
} as const;
type Code = keyof typeof CODES;
const SIGN_POS = new Set([0xa, 0xc, 0xe, 0xf]);
const SIGN_NEG = new Set([0xb, 0xd]);
const MAX_BCD_DIGITS = 100_000;

function nibblesToText(nibbles: number[], output: "hex" | "binary", sep: string): string {
  if (output === "hex") {
    const hex = nibbles.map((n) => n.toString(16).toUpperCase());
    const pairs: string[] = [];
    for (let i = 0; i < hex.length; i += 2) pairs.push(hex.slice(i, i + 2).join(""));
    return pairs.join(sep);
  }
  const bin = nibbles.map((n) => n.toString(2).padStart(4, "0"));
  const bytes: string[] = [];
  for (let i = 0; i < bin.length; i += 2) bytes.push(bin.slice(i, i + 2).join(""));
  return bytes.join(sep);
}

function readNibbles(text: string, fmt: "hex" | "binary"): number[] {
  const raw = text.replace(/0x/gi, "").replace(/[\s_:,;-]/g, "");
  if (raw === "") fail("EMPTY_INPUT", ERR.empty);
  if (fmt === "hex") {
    const bad = raw.search(/[^0-9a-fA-F]/);
    if (bad >= 0) fail("BAD_HEX", ERR.badChar, { char: JSON.stringify(raw[bad]), pos: bad + 1 });
    return Array.from(raw, (c) => parseInt(c, 16));
  }
  const bad = raw.search(/[^01]/);
  if (bad >= 0) fail("BAD_BINARY", ERR.badChar, { char: JSON.stringify(raw[bad]), pos: bad + 1 });
  if (raw.length % 4) fail("BAD_BINARY", ERR.badLength, { detail: `binary BCD needs a multiple of 4 bits, got ${raw.length}` });
  const out: number[] = [];
  for (let i = 0; i < raw.length; i += 4) out.push(parseInt(raw.slice(i, i + 4), 2));
  return out;
}

const bcd: EncTool = textTool(
  {
    nameKh: "កម្មវិធីអ៊ិនកូដ / ឌីកូដ Binary Coded Decimal",
    desc: T(
      "Encodes decimal numbers to BCD (packed, unpacked or zoned; 8421, Excess-3 or Aiken 2421) with an optional IBM sign nibble, and decodes BCD back to decimal while flagging invalid nibbles.",
      "អ៊ិនកូដលេខទសភាគទៅជា BCD (packed, unpacked ឬ zoned; 8421, Excess-3 ឬ Aiken 2421) ជាមួយ sign nibble របស់ IBM ជាជម្រើស ហើយឌីកូដ BCD ត្រឡប់ទៅទសភាគ ដោយចង្អុល nibble មិនត្រឹមត្រូវ។",
    ),
    use: T(
      "Use it for decimal-exact formats such as COBOL packed decimal, financial mainframe data and 7-segment drivers. For plain binary of a number use Decimal to Binary.",
      "ប្រើសម្រាប់ទម្រង់ទសភាគច្បាស់លាស់ដូចជា COBOL packed decimal ទិន្នន័យ mainframe ហិរញ្ញវត្ថុ និង 7-segment driver។ សម្រាប់គោលពីរធម្មតានៃលេខ ប្រើ Decimal to Binary។",
    ),
    limits: T(
      "Up to 100,000 digits. The IBM sign nibble (C, D, F) only applies to the 8421 code. Decoding strips leading zeros, so padding nibbles are not preserved.",
      "រហូតដល់ 100,000 ខ្ទង់។ sign nibble របស់ IBM (C, D, F) ប្រើបានតែជាមួយកូដ 8421។ ការឌីកូដដកសូន្យខាងមុខ ដូច្នេះ nibble បំពេញមិនត្រូវបានរក្សាទុកទេ។",
    ),
    samples: [{ input: "1234" }, { input: "-4096", options: { format: "packed", sign: "ibm", output: "binary" } }],
    options: [
      sel(
        "mode",
        ["encode", "decode"],
        "encode",
        T("encode: decimal to BCD; decode: BCD to decimal.", "encode៖ ទសភាគទៅ BCD decode៖ BCD ទៅទសភាគ។"),
      ),
      sel(
        "format",
        ["packed", "unpacked", "zoned"],
        "packed",
        T(
          "packed: two digits per byte; unpacked: one digit per byte (0x0N); zoned: one digit per byte with an F zone (EBCDIC style).",
          "packed៖ ពីរខ្ទង់ក្នុងមួយបៃ unpacked៖ មួយខ្ទង់ក្នុងមួយបៃ (0x0N) zoned៖ មួយខ្ទង់ក្នុងមួយបៃជាមួយ zone F (បែប EBCDIC)។",
        ),
      ),
      sel(
        "code",
        ["8421", "excess3", "aiken"],
        "8421",
        T("Digit code: 8421 (natural), Excess-3 (digit + 3) or Aiken 2421.", "កូដខ្ទង់៖ 8421 (ធម្មជាតិ) Excess-3 (ខ្ទង់ + 3) ឬ Aiken 2421។"),
      ),
      sel(
        "sign",
        ["none", "ibm"],
        "none",
        T(
          "ibm: use a sign nibble C (positive), D (negative) or F (unsigned) as in IBM packed decimal.",
          "ibm៖ ប្រើ sign nibble C (វិជ្ជមាន) D (អវិជ្ជមាន) ឬ F (គ្មានសញ្ញា) ដូច IBM packed decimal។",
        ),
      ),
      sel(
        "output",
        ["hex", "binary"],
        "hex",
        T("Encode output notation, and decode input notation.", "ទម្រង់លទ្ធផលពេល encode និងទម្រង់ទិន្នន័យបញ្ចូលពេល decode។"),
      ),
      bool(
        "padToByte",
        true,
        T(
          "Encode packed: add a leading zero digit so the result is a whole number of bytes.",
          "encode packed៖ បន្ថែមខ្ទង់សូន្យខាងមុខដើម្បីឱ្យលទ្ធផលជាចំនួនបៃគត់។",
        ),
      ),
      sel("separator", SEP_NAMES, "space", T("Text placed between output bytes.", "អត្ថបទដាក់រវាងបៃលទ្ធផល។")),
    ],
  },
  (text, o) => {
    const mode = o.choice("mode", ["encode", "decode"] as const, "encode");
    const format = o.choice("format", ["packed", "unpacked", "zoned"] as const, "packed");
    const code = o.choice("code", ["8421", "excess3", "aiken"] as const, "8421") as Code;
    const sign = o.choice("sign", ["none", "ibm"] as const, "none");
    const notation = o.choice("output", ["hex", "binary"] as const, "hex");
    if (sign === "ibm" && code !== "8421")
      fail("BAD_OPTION", ["The IBM sign nibble only works with the 8421 code.", "sign nibble របស់ IBM ប្រើបានតែជាមួយកូដ 8421។"]);
    const table = CODES[code];
    if (mode === "encode") {
      let s = text.trim().replace(/[\s_,]/g, "");
      let neg = false;
      if (s.startsWith("-") || s.startsWith("+")) {
        neg = s[0] === "-";
        s = s.slice(1);
      }
      if (!/^[0-9]+$/.test(s)) fail("BAD_DECIMAL", ERR.badInput, { detail: "BCD encodes decimal digits 0-9 only (optional leading sign)" });
      if (s.length > MAX_BCD_DIGITS) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "100,000 digits" });
      if (neg && sign === "none")
        fail("NEGATIVE", [
          "A negative number needs the IBM sign nibble. Set sign to ibm.",
          "លេខអវិជ្ជមានត្រូវការ IBM sign nibble។ កំណត់ sign ជា ibm។",
        ]);
      const digits = Array.from(s, (c) => table[Number(c)]);
      const signNibble = neg ? 0xd : 0xc;
      let nibbles: number[];
      if (format === "packed") {
        nibbles = sign === "ibm" ? [...digits, signNibble] : digits;
        if ((o.bool("padToByte", true) || sign === "ibm") && nibbles.length % 2) nibbles = [table[0], ...nibbles];
      } else if (format === "unpacked") nibbles = digits.flatMap((d) => [0, d]);
      else {
        nibbles = digits.flatMap((d, i) => [i === digits.length - 1 && sign === "ibm" ? signNibble : 0xf, d]);
      }
      const out = nibblesToText(nibbles, notation, SEPARATORS[o.choice("separator", SEP_NAMES, "space")]);
      return textOut(out, "bcd.txt", { digits: s.length, nibbles: nibbles.length, bytes: Math.ceil(nibbles.length / 2), format, code });
    }
    // decode
    const nibbles = readNibbles(text, notation);
    let digitNibbles: number[];
    let negative = false;
    let signChar = "none";
    if (format === "packed") {
      digitNibbles = nibbles;
      if (sign === "ibm") {
        const last = nibbles[nibbles.length - 1];
        if (!SIGN_POS.has(last) && !SIGN_NEG.has(last))
          fail("BAD_SIGN", ["The last nibble {n} is not an IBM sign (A-F).", "nibble ចុងក្រោយ {n} មិនមែនជាសញ្ញា IBM (A-F) ទេ។"], {
            n: last.toString(16).toUpperCase(),
          });
        negative = SIGN_NEG.has(last);
        signChar = last.toString(16).toUpperCase();
        digitNibbles = nibbles.slice(0, -1);
      }
    } else {
      if (nibbles.length % 2) fail("BAD_LENGTH", ERR.badLength, { detail: "unpacked and zoned BCD use two nibbles per digit" });
      digitNibbles = [];
      for (let i = 0; i < nibbles.length; i += 2) {
        const zone = nibbles[i];
        const last = i === nibbles.length - 2;
        const expectZone = format === "unpacked" ? 0 : 0xf;
        if (sign === "ibm" && last && format === "zoned") {
          if (!SIGN_POS.has(zone) && !SIGN_NEG.has(zone))
            fail(
              "BAD_SIGN",
              ["The zone nibble {n} of the last byte is not an IBM sign.", "zone nibble {n} នៃបៃចុងក្រោយមិនមែនជាសញ្ញា IBM ទេ។"],
              { n: zone.toString(16).toUpperCase() },
            );
          negative = SIGN_NEG.has(zone);
          signChar = zone.toString(16).toUpperCase();
        } else if (zone !== expectZone) {
          fail(
            "BAD_ZONE",
            ["Byte {i} has zone nibble {z} but {e} was expected for {f} BCD.", "បៃទី {i} មាន zone nibble {z} ប៉ុន្តែរំពឹង {e} សម្រាប់ BCD {f}។"],
            { i: i / 2 + 1, z: zone.toString(16).toUpperCase(), e: expectZone.toString(16).toUpperCase(), f: format },
          );
        }
        digitNibbles.push(nibbles[i + 1]);
      }
    }
    if (digitNibbles.length > MAX_BCD_DIGITS) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "100,000 digits" });
    const reverse = new Map<number, number>(table.map((v, d) => [v, d]));
    const digits = digitNibbles.map((n, i) => {
      const d = reverse.get(n);
      if (d === undefined) {
        return fail(
          "INVALID_NIBBLE",
          [
            "Nibble {n} (value {v}) at digit {i} is not a valid {code} BCD digit.",
            "Nibble {n} (តម្លៃ {v}) នៅខ្ទង់ទី {i} មិនមែនជាខ្ទង់ BCD {code} ត្រឹមត្រូវទេ។",
          ],
          { n: n.toString(2).padStart(4, "0"), v: n, i: i + 1, code },
        );
      }
      return d;
    });
    if (digits.length === 0) fail("EMPTY_INPUT", ERR.empty);
    const stripped = digits.join("").replace(/^0+(?=.)/, "");
    const value = negative && stripped !== "0" ? `-${stripped}` : stripped;
    return textOut(value, "bcd-decoded.txt", { digits: stripped.length, negative, sign: signChar, format, code });
  },
);

export const INT_TOOLS: Record<string, EncTool> = {
  "endianness-converter": endiannessConverter,
  "signed-and-unsigned-integer-converter": signedUnsigned,
  "twos-complement-converter": twosComplement,
  "binary-coded-decimal-encoder-decoder": bcd,
};
