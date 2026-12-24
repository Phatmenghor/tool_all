/* Binary, hexadecimal and number conversion tools: text <-> radix, integer radix pairs, Number Base Converter, Custom Radix Converter. */
import { fail, type Pair } from "../core/errors";
import {
  RADIX_LIMITS,
  bitLength,
  checkAlphabet,
  checkBits,
  formatCustom,
  formatSigned,
  parseCustom,
  parseFraction,
  parseSigned,
  rationalToRadix,
} from "../core/radix";
import { bool, num, sel, str, textTool, textOut, type EncTool } from "../core/spec";
import { BYTE_TOOLS } from "./numbers-bytes";
import { DUMP_TOOLS } from "./numbers-dump";
import { FLOAT_TOOLS } from "./numbers-float";
import { INT_TOOLS } from "./numbers-int";
import {
  charsetOpt,
  decodeBytes,
  encodeText,
  inputLines,
  onLine,
  parseByteTokens,
  sepOpt,
  SEPARATORS,
  type Charset,
  type SeparatorName,
} from "./numbers-shared";

type Kind = "binary" | "octal" | "decimal" | "hex";
const KIND_RADIX: Record<Kind, number> = { binary: 2, octal: 8, decimal: 10, hex: 16 };
const KIND_NAME: Record<Kind, { en: string; kh: string; slug: string }> = {
  binary: { en: "binary", kh: "គោលពីរ", slug: "binary" },
  octal: { en: "octal", kh: "គោលប្រាំបី", slug: "octal" },
  decimal: { en: "decimal ASCII", kh: "ទសភាគ ASCII", slug: "decimal-ascii" },
  hex: { en: "hexadecimal", kh: "គោលដប់ប្រាំមួយ", slug: "hexadecimal" },
};

const PREFIX_CHOICES: Record<Kind, readonly string[]> = {
  binary: ["none", "0b"],
  octal: ["none", "0o", "\\"],
  decimal: ["none"],
  hex: ["none", "0x", "\\x", "%", "#"],
};
const PAD: Record<Kind, number> = { binary: 8, octal: 3, decimal: 3, hex: 2 };

/* ---------------------------------------------------------------- text -> radix */

function textToRadix(kind: Kind, meta: Pick<EncTool, "nameKh" | "desc" | "use" | "samples" | "limits">): EncTool {
  const radix = KIND_RADIX[kind];
  const pad = kind === "decimal" ? "padTo3" : kind === "binary" ? "padTo8" : kind === "octal" ? "padTo3" : "";
  const padDefault = kind !== "decimal";
  return textTool(
    {
      ...meta,
      options: [
        charsetOpt(),
        sepOpt("space"),
        sel("prefix", PREFIX_CHOICES[kind], "none", [
          "Text written before every group (for example 0x, \\x or %).",
          "អត្ថបទដែលសរសេរពីមុខគ្រប់ក្រុម (ឧទាហរណ៍ 0x, \\x ឬ %)។",
        ]),
        ...(kind === "decimal"
          ? []
          : [
              num("groupBytes", 1, 1, 64, [
                "How many bytes are joined into one group (1 = one byte per group).",
                "ចំនួនបៃដែលភ្ជាប់គ្នាជាក្រុមមួយ (1 = មួយបៃក្នុងមួយក្រុម)។",
              ]),
            ]),
        ...(kind === "hex" ? [bool("uppercase", false, ["Use capital letters A-F.", "ប្រើអក្សរធំ A-F។"])] : []),
        ...(pad
          ? [bool(pad, true, [`Pad every byte to ${PAD[kind]} digits with leading zeros.`, `បំពេញគ្រប់បៃដល់ ${PAD[kind]} ខ្ទង់ដោយសូន្យនៅខាងមុខ។`])]
          : []),
      ],
    },
    (text, o) => {
      const charset = o.choice("charset", ["utf8", "ascii", "latin1", "utf16le", "utf16be"] as const, "utf8") as Charset;
      const sep = SEPARATORS[o.choice("separator", Object.keys(SEPARATORS) as SeparatorName[], "space")];
      const prefix = o.choice("prefix", PREFIX_CHOICES[kind] as readonly string[], "none");
      const group = kind === "decimal" ? 1 : o.int("groupBytes", 1, 1, 64);
      const upper = kind === "hex" && o.bool("uppercase", false);
      const doPad = pad ? o.bool(pad, padDefault) : kind === "hex";
      const bytes = encodeText(text, charset);
      const digits = Array.from(bytes, (b) => {
        let d = b.toString(radix);
        if (doPad) d = d.padStart(PAD[kind], "0");
        return upper ? d.toUpperCase() : d;
      });
      const pre = prefix === "none" ? "" : prefix;
      const parts: string[] = [];
      for (let i = 0; i < digits.length; i += group) parts.push(pre + digits.slice(i, i + group).join(""));
      const out = parts.join(sep);
      return textOut(out, `text-to-${KIND_NAME[kind].slug}.txt`, {
        inputChars: text.length,
        bytes: bytes.length,
        groups: parts.length,
        charset,
      });
    },
  );
}

/* ---------------------------------------------------------------- radix -> text */

function radixToText(kind: Kind, meta: Pick<EncTool, "nameKh" | "desc" | "use" | "samples" | "limits">): EncTool {
  return textTool(
    {
      ...meta,
      options: [
        charsetOpt(),
        bool("lossy", false, [
          "Replace invalid byte sequences with U+FFFD instead of reporting an error.",
          "ជំនួសលំដាប់បៃមិនត្រឹមត្រូវដោយ U+FFFD ជំនួសឱ្យការរាយការណ៍កំហុស។",
        ]),
      ],
    },
    (text, o) => {
      const charset = o.choice("charset", ["utf8", "ascii", "latin1", "utf16le", "utf16be"] as const, "utf8") as Charset;
      const bytes = parseByteTokens(text, kind);
      const out = decodeBytes(bytes, charset, o.bool("lossy", false));
      return textOut(out, `${KIND_NAME[kind].slug}-to-text.txt`, { bytes: bytes.length, chars: out.length, charset });
    },
  );
}

const T = (en: string, kh: string): Pair => [en, kh];

/* ---------------------------------------------------------------- radix pairs */

const NUM_NAME: Record<Kind, { en: string; kh: string }> = {
  binary: { en: "Binary", kh: "គោលពីរ" },
  octal: { en: "Octal", kh: "គោលប្រាំបី" },
  decimal: { en: "Decimal", kh: "ទសភាគ" },
  hex: { en: "Hexadecimal", kh: "គោលដប់ប្រាំមួយ" },
};

const MAX_DOC = "1,000,000 bits (about 301,000 decimal digits)";

function numberPair(from: Kind, to: Kind, nameKh: string, samples: EncTool["samples"], uniqueUse: Pair): EncTool {
  const f = NUM_NAME[from];
  const t = NUM_NAME[to];
  const fr = KIND_RADIX[from];
  const tr = KIND_RADIX[to];
  return textTool(
    {
      nameKh,
      desc: T(
        `Converts whole ${f.en.toLowerCase()} numbers to ${t.en.toLowerCase()} with BigInt, so there is no 53-bit limit. Negative numbers (leading minus), one number per line and digit separators are supported.`,
        `បម្លែងចំនួនគត់${f.kh}ទៅ${t.kh}ដោយប្រើ BigInt ដូច្នេះគ្មានដែនកំណត់ 53 ប៊ីតទេ។ គាំទ្រលេខអវិជ្ជមាន (សញ្ញាដក) មួយលេខក្នុងមួយបន្ទាត់ និងសញ្ញាបំបែកខ្ទង់។`,
      ),
      use: uniqueUse,
      limits: T(
        `Whole numbers only (use Number Base Converter for fractions). Up to ${MAX_DOC} per number and 5,000 lines per run.`,
        `ចំនួនគត់ប៉ុណ្ណោះ (ប្រើ Number Base Converter សម្រាប់ប្រភាគ)។ រហូតដល់ 1,000,000 ប៊ីត (ប្រហែល 301,000 ខ្ទង់ទសភាគ) ក្នុងមួយលេខ និង 5,000 បន្ទាត់ក្នុងមួយដង។`,
      ),
      samples,
      options: [
        ...(to === "hex" ? [bool("uppercase", false, T("Use capital letters A-F.", "ប្រើអក្សរធំ A-F។"))] : []),
        ...(to === "decimal"
          ? []
          : [
              bool(
                "prefix",
                false,
                T(`Add the ${tr === 2 ? "0b" : tr === 8 ? "0o" : "0x"} prefix.`, `បន្ថែមបុព្វបទ ${tr === 2 ? "0b" : tr === 8 ? "0o" : "0x"}។`),
              ),
            ]),
        num("group", 0, 0, 64, T("Group digits from the right with a space (0 = no grouping).", "ដាក់ខ្ទង់ជាក្រុមពីស្តាំដោយចន្លោះ (0 = មិនដាក់ក្រុម)។")),
        num(
          "minDigits",
          0,
          0,
          1024,
          T("Pad the result with leading zeros to at least this many digits.", "បំពេញលទ្ធផលដោយសូន្យខាងមុខយ៉ាងហោចណាស់ចំនួនខ្ទង់នេះ។"),
        ),
      ],
    },
    (text, o) => {
      const lines = inputLines(text, RADIX_LIMITS.maxLines);
      let bits = 0;
      const out = lines.map((line, i) =>
        onLine(i + 1, lines.length, () => {
          const n = parseSigned(line, fr);
          const value = n.negative ? -n.value : n.value;
          bits = Math.max(bits, bitLength(value));
          return formatSigned(value, tr, {
            upper: to === "hex" && o.bool("uppercase", false),
            prefix: to !== "decimal" && o.bool("prefix", false),
            group: o.int("group", 0, 0, 64),
            minDigits: o.int("minDigits", 0, 0, 1024),
          });
        }),
      );
      return textOut(out.join("\n"), `${from}-to-${to}.txt`, { numbers: out.length, maxBits: bits, outputChars: out.join("\n").length });
    },
  );
}

/* ---------------------------------------------------------------- Number Base Converter */

const FRACTION_RE = /^([0-9a-zA-Z]*)\.([0-9a-zA-Z]*)$/;

function detectBase(body: string): { base: number; rest: string } | null {
  const m = /^(0x|0b|0o|#|&h)/i.exec(body);
  if (!m) return null;
  const p = m[1].toLowerCase();
  return { base: p === "0b" ? 2 : p === "0o" ? 8 : 16, rest: body.slice(p.length) };
}

const numberBaseConverter: EncTool = textTool(
  {
    nameKh: "កម្មវិធីបម្លែងគោលលេខ",
    desc: T(
      "Converts a number between any two bases from 2 to 36, detects 0x, 0b and 0o prefixes and shows binary, octal, decimal, hexadecimal, base 32 and base 36 at once. It is the only number tool that handles fractional digits.",
      "បម្លែងលេខរវាងគោលណាមួយពី 2 ដល់ 36 រកឃើញបុព្វបទ 0x, 0b និង 0o ហើយបង្ហាញគោលពីរ ប្រាំបី ដប់ ដប់ប្រាំមួយ 32 និង 36 ក្នុងពេលតែមួយ។ វាជាឧបករណ៍លេខតែមួយដែលគាំទ្រខ្ទង់ប្រភាគ។",
    ),
    use: T(
      "Use it for any base from 2 to 36, for numbers with a fractional part, or when you want every common base side by side. For a single fixed pair such as binary to decimal, the dedicated converters are simpler.",
      "ប្រើវាសម្រាប់គោលណាមួយពី 2 ដល់ 36 លេខដែលមានផ្នែកប្រភាគ ឬនៅពេលចង់ឃើញគោលទូទៅទាំងអស់ព្រមគ្នា។ សម្រាប់គូថេរដូចជាគោលពីរទៅទសភាគ ឧបករណ៍ឯកទេសងាយស្រួលជាង។",
    ),
    limits: T(
      "Integer part up to 1,000,000 bits; up to 5,000 fractional input digits; output precision up to 1,000 digits. Fractions that do not terminate in the target base are rounded half up at the chosen precision and flagged as inexact; conversions between power-of-two bases are always exact.",
      "ផ្នែកគត់រហូតដល់ 1,000,000 ប៊ីត ខ្ទង់ប្រភាគបញ្ចូលរហូតដល់ 5,000 និងភាពជាក់លាក់លទ្ធផលរហូតដល់ 1,000 ខ្ទង់។ ប្រភាគដែលមិនបញ្ចប់ក្នុងគោលគោលដៅត្រូវបានបង្គត់ឡើងនៅភាពជាក់លាក់ដែលបានជ្រើស ហើយសម្គាល់ថាមិនជាក់លាក់។",
    ),
    samples: [
      { input: "255", options: { fromBase: "10", toBase: 16 } },
      { input: "-0b1011.101", options: { fromBase: "auto", toBase: 10, precision: 6 } },
    ],
    options: [
      sel(
        "fromBase",
        ["auto", ...Array.from({ length: 35 }, (_, i) => String(i + 2))],
        "auto",
        T(
          "Input base; auto reads the 0x, 0b, 0o or # prefix and otherwise assumes decimal.",
          "គោលបញ្ចូល៖ auto អានបុព្វបទ 0x, 0b, 0o ឬ # បើគ្មានសន្មតថាជាទសភាគ។",
        ),
      ),
      num("toBase", 16, 2, 36, T("Base of the main result (2 to 36).", "គោលនៃលទ្ធផលសំខាន់ (2 ដល់ 36)។")),
      num(
        "precision",
        20,
        0,
        RADIX_LIMITS.maxPrecision,
        T("Maximum number of fractional digits in the output.", "ចំនួនខ្ទង់ប្រភាគអតិបរមាក្នុងលទ្ធផល។"),
      ),
      bool("uppercase", false, T("Use capital letters for digits above 9.", "ប្រើអក្សរធំសម្រាប់ខ្ទង់លើសពី 9។")),
    ],
  },
  (text, o) => {
    let s = text.trim().replace(/[\s_,]/g, "");
    let neg = false;
    if (s.startsWith("-")) {
      neg = true;
      s = s.slice(1);
    } else if (s.startsWith("+")) s = s.slice(1);
    const from = o.choice("fromBase", ["auto", ...Array.from({ length: 35 }, (_, i) => String(i + 2))], "auto");
    const to = o.int("toBase", 16, 2, 36);
    const precision = o.int("precision", 20, 0, RADIX_LIMITS.maxPrecision);
    const upper = o.bool("uppercase", false);
    let base: number;
    const pre = detectBase(s);
    if (from === "auto") {
      if (pre) {
        base = pre.base;
        s = pre.rest;
      } else {
        base = 10;
        if (/[a-zA-Z]/.test(s)) {
          fail("AMBIGUOUS_BASE", [
            "The number contains letters but no 0x, 0b or 0o prefix. Choose the input base explicitly.",
            "លេខមានអក្សរប៉ុន្តែគ្មានបុព្វបទ 0x, 0b ឬ 0o ទេ។ សូមជ្រើសគោលបញ្ចូលដោយខ្លួនឯង។",
          ]);
        }
      }
    } else {
      base = Number(from);
      if (pre && pre.base === base) s = pre.rest;
    }
    let intPart = s;
    let fracPart = "";
    const fm = FRACTION_RE.exec(s);
    if (fm) {
      intPart = fm[1];
      fracPart = fm[2];
    }
    if (intPart === "" && fracPart === "") fail("EMPTY_NUMBER", ["Enter a number to convert.", "សូមបញ្ចូលលេខដើម្បីបម្លែង។"]);
    const rat = parseFraction(intPart, fracPart, base);
    const conv = (radix: number, p: number): string => {
      const r = rationalToRadix(rat, radix, p);
      return (neg && rat.num !== 0n ? "-" : "") + (upper ? r.text.toUpperCase() : r.text);
    };
    const main = rationalToRadix(rat, to, precision);
    const hasFraction = rat.den !== 1n;
    const exactAll = hasFraction ? rationalToRadix(rat, 2, Math.min(precision, 1000)).exact : true;
    const whole = rat.num / rat.den;
    checkBits(whole);
    const out: Record<string, unknown> = {
      input: text.trim(),
      inputBase: base,
      toBase: to,
      result: (neg && rat.num !== 0n ? "-" : "") + (upper ? main.text.toUpperCase() : main.text),
      exact: main.exact,
      negative: neg && rat.num !== 0n,
      hasFraction,
      bitLength: bitLength(whole),
      binary: conv(2, precision),
      octal: conv(8, precision),
      decimal: conv(10, precision),
      hexadecimal: conv(16, precision),
      base32: conv(32, precision),
      base36: conv(36, precision),
    };
    if (hasFraction && !exactAll)
      out.note = "The fraction does not terminate in binary; digits are rounded half up at the chosen precision.";
    return out;
  },
);

/* ---------------------------------------------------------------- Custom Radix Converter */

const customRadixConverter: EncTool = textTool(
  {
    nameKh: "កម្មវិធីបម្លែងរ៉ាឌីកខ្លួនឯង",
    desc: T(
      "Converts whole numbers between two alphabets you define (2 to 94 unique characters each), positional or bijective. Use it for custom digit sets such as base 94, a dice alphabet or a Base58-style integer alphabet.",
      "បម្លែងចំនួនគត់រវាងអក្ខរក្រមពីរដែលអ្នកកំណត់ (តួអក្សរមិនស្ទួន 2 ដល់ 94 ក្នុងមួយ) បែបទីតាំង ឬ bijective។ ប្រើសម្រាប់សំណុំខ្ទង់ផ្ទាល់ខ្លួនដូចជា base 94 អក្ខរក្រមគ្រាប់ឡុកឡាក់ ឬអក្ខរក្រមចំនួនគត់បែប Base58។",
    ),
    use: T(
      "Use it when the digits are not 0-9 and a-z. For standard bases 2 to 36 use Number Base Converter; for byte-oriented encodings such as Base58 text use the Base encoding tools.",
      "ប្រើនៅពេលខ្ទង់មិនមែន 0-9 និង a-z។ សម្រាប់គោលស្តង់ដារ 2 ដល់ 36 ប្រើ Number Base Converter ហើយសម្រាប់ការអ៊ិនកូដបៃដូចជា Base58 ប្រើឧបករណ៍ Base encoding។",
    ),
    limits: T(
      "Whole numbers only; alphabets use 2-94 unique Basic Multilingual Plane characters without whitespace. A leading minus is a sign unless the alphabet contains the minus character. Up to 1,000,000 bits per number.",
      "ចំនួនគត់ប៉ុណ្ណោះ អក្ខរក្រមប្រើតួអក្សរ Basic Multilingual Plane មិនស្ទួន 2-94 ដែលគ្មានចន្លោះ។ សញ្ញាដកនៅខាងមុខជាសញ្ញា លើកលែងតែអក្ខរក្រមមានតួអក្សរដក។ រហូតដល់ 1,000,000 ប៊ីតក្នុងមួយលេខ។",
    ),
    samples: [
      { input: "255", options: { fromAlphabet: "0123456789", toAlphabet: "01234567" } },
      {
        input: "ZZ",
        options: { fromAlphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", fromSystem: "bijective", toAlphabet: "0123456789", toSystem: "positional" },
      },
    ],
    options: [
      str(
        "fromAlphabet",
        "0123456789",
        T("Alphabet of the input, first character = lowest digit.", "អក្ខរក្រមនៃទិន្នន័យបញ្ចូល តួអក្សរទីមួយ = ខ្ទង់ទាបបំផុត។"),
      ),
      str("toAlphabet", "01", T("Alphabet of the result, first character = lowest digit.", "អក្ខរក្រមនៃលទ្ធផល តួអក្សរទីមួយ = ខ្ទង់ទាបបំផុត។")),
      sel(
        "fromSystem",
        ["positional", "bijective"],
        "positional",
        T(
          "Numeral system of the input: positional (first character is 0) or bijective (first character is 1, no zero digit).",
          "ប្រព័ន្ធលេខនៃទិន្នន័យបញ្ចូល៖ positional (តួទីមួយជា 0) ឬ bijective (តួទីមួយជា 1 គ្មានខ្ទង់សូន្យ)។",
        ),
      ),
      sel("toSystem", ["positional", "bijective"], "positional", T("Numeral system of the result.", "ប្រព័ន្ធលេខនៃលទ្ធផល។")),
    ],
  },
  (text, o) => {
    const fromChars = checkAlphabet(o.str("fromAlphabet", "0123456789") ?? "0123456789", "input");
    const toChars = checkAlphabet(o.str("toAlphabet", "01") ?? "01", "output");
    const fromBij = o.choice("fromSystem", ["positional", "bijective"] as const, "positional") === "bijective";
    const toBij = o.choice("toSystem", ["positional", "bijective"] as const, "positional") === "bijective";
    const lines = inputLines(text, RADIX_LIMITS.maxLines);
    let maxBits = 0;
    const out = lines.map((raw, i) =>
      onLine(i + 1, lines.length, () => {
        let line = raw.replace(/\r$/, "");
        let neg = false;
        if (line.startsWith("-") && !fromChars.includes("-")) {
          neg = true;
          line = line.slice(1);
        }
        if (line === "" && !fromBij) fail("EMPTY_NUMBER", ["Enter a number to convert.", "សូមបញ្ចូលលេខដើម្បីបម្លែង។"]);
        const n = parseCustom(line, fromChars, fromBij);
        maxBits = Math.max(maxBits, bitLength(n));
        const body = formatCustom(n, toChars, toBij);
        if (neg && n !== 0n) {
          if (toChars.includes("-"))
            fail("SIGN_CONFLICT", [
              'The output alphabet contains "-", so a negative number cannot be written unambiguously.',
              'អក្ខរក្រមលទ្ធផលមាន "-" ដូច្នេះមិនអាចសរសេរលេខអវិជ្ជមានបានច្បាស់លាស់ទេ។',
            ]);
          return `-${body}`;
        }
        return body === "" ? "(empty = 0)" : body;
      }),
    );
    const base = fromChars.length;
    return textOut(out.join("\n"), "custom-radix.txt", { numbers: out.length, fromBase: base, toBase: toChars.length, maxBits });
  },
);

/* ---------------------------------------------------------------- registry */

const N = (
  nameKh: string,
  from: Kind,
  to: Kind,
  basic: string,
  advanced: { input: string; options: Record<string, unknown> },
  use: Pair,
): EncTool => numberPair(from, to, nameKh, [{ input: basic }, advanced], use);

export const NUMBER_TOOLS: Record<string, EncTool> = {
  "text-to-binary": textToRadix("binary", {
    nameKh: "អត្ថបទទៅគោលពីរ",
    desc: T(
      "Writes text as binary bytes (01001000 01101001) in UTF-8 or another character set, with separators, 0b prefixes and byte grouping.",
      "សរសេរអត្ថបទជាបៃគោលពីរ (01001000 01101001) ជា UTF-8 ឬសំណុំតួអក្សរផ្សេង ជាមួយសញ្ញាបំបែក បុព្វបទ 0b និងការដាក់បៃជាក្រុម។",
    ),
    use: T(
      "Use it to see the exact bits of a string. For a plain number use Decimal to Binary; to go back use Binary to Text.",
      "ប្រើដើម្បីមើលប៊ីតពិតប្រាកដនៃអក្សរ។ សម្រាប់លេខធម្មតាប្រើ Decimal to Binary ហើយដើម្បីត្រឡប់ប្រើ Binary to Text។",
    ),
    samples: [{ input: "Hi!" }, { input: "Héllo", options: { charset: "latin1", separator: "comma-space", prefix: "0b", groupBytes: 2 } }],
    limits: T(
      "Input is capped at 2,000,000 characters; ascii and latin1 refuse characters they cannot represent.",
      "ទិន្នន័យបញ្ចូលកំណត់ត្រឹម 2,000,000 តួអក្សរ ascii និង latin1 បដិសេធតួអក្សរដែលពួកវាមិនអាចតំណាងបាន។",
    ),
  }),
  "binary-to-text": radixToText("binary", {
    nameKh: "គោលពីរទៅអត្ថបទ",
    desc: T(
      "Reads binary bytes (8-bit groups, with or without 0b prefixes and separators) and decodes them into text in the chosen character set.",
      "អានបៃគោលពីរ (ក្រុម 8 ប៊ីត មានឬគ្មានបុព្វបទ 0b និងសញ្ញាបំបែក) ហើយឌីកូដទៅជាអត្ថបទក្នុងសំណុំតួអក្សរដែលបានជ្រើស។",
    ),
    use: T(
      "Use it for 0/1 strings that represent text. For a number value use Binary to Decimal.",
      "ប្រើសម្រាប់ខ្សែ 0/1 ដែលតំណាងអត្ថបទ។ សម្រាប់តម្លៃលេខប្រើ Binary to Decimal។",
    ),
    samples: [
      { input: "01001000 01101001 00100001" },
      { input: "0b01001000,0b01100101,0b01101100 0b01101100 0b01101111", options: { charset: "ascii" } },
    ],
    limits: T(
      "Strict: every group must be 1 to 8 bits, or a whole number of bytes; invalid UTF-8 is an error unless lossy decoding is enabled.",
      "តឹងរ៉ឹង៖ គ្រប់ក្រុមត្រូវមាន 1 ដល់ 8 ប៊ីត ឬចំនួនបៃគត់ UTF-8 មិនត្រឹមត្រូវជាកំហុស លើកលែងតែបើកការឌីកូដបែបបាត់បង់។",
    ),
  }),
  "text-to-hexadecimal": textToRadix("hex", {
    nameKh: "អត្ថបទទៅគោលដប់ប្រាំមួយ",
    desc: T(
      "Writes text as hexadecimal bytes in UTF-8 or another character set, with separators, 0x, \\x or % prefixes, byte grouping and upper or lower case.",
      "សរសេរអត្ថបទជាបៃគោលដប់ប្រាំមួយក្នុង UTF-8 ឬសំណុំតួអក្សរផ្សេង ជាមួយសញ្ញាបំបែក បុព្វបទ 0x, \\x ឬ % ការដាក់បៃជាក្រុម និងអក្សរធំឬតូច។",
    ),
    use: T(
      "Use it for hex strings of text, such as \\x escapes or percent-style bytes. For raw byte data pick Hexadecimal to Byte Array or Hex Dump Generator.",
      "ប្រើសម្រាប់ខ្សែ hex នៃអត្ថបទ ដូចជា \\x escapes ឬបៃបែប percent។ សម្រាប់ទិន្នន័យបៃឆៅជ្រើស Hexadecimal to Byte Array ឬ Hex Dump Generator។",
    ),
    samples: [{ input: "Hello" }, { input: "Hi é", options: { prefix: "\\x", separator: "none", uppercase: true } }],
    limits: T(
      "Input is capped at 2,000,000 characters; ascii and latin1 refuse characters they cannot represent.",
      "ទិន្នន័យបញ្ចូលកំណត់ត្រឹម 2,000,000 តួអក្សរ ascii និង latin1 បដិសេធតួអក្សរដែលពួកវាមិនអាចតំណាងបាន។",
    ),
  }),
  "hexadecimal-to-text": radixToText("hex", {
    nameKh: "គោលដប់ប្រាំមួយទៅអត្ថបទ",
    desc: T(
      "Decodes hexadecimal bytes (48 65 6c 6c 6f, 0x48,0x65, \\x48\\x65) into text in the chosen character set.",
      "ឌីកូដបៃគោលដប់ប្រាំមួយ (48 65 6c 6c 6f, 0x48,0x65, \\x48\\x65) ទៅជាអត្ថបទក្នុងសំណុំតួអក្សរដែលបានជ្រើស។",
    ),
    use: T(
      "Use it when a hex string is really text. For a hex number value use Hexadecimal to Decimal; for hex dumps use Hex Dump Decoder.",
      "ប្រើនៅពេលខ្សែ hex ពិតជាអត្ថបទ។ សម្រាប់តម្លៃលេខ hex ប្រើ Hexadecimal to Decimal ហើយសម្រាប់ hex dump ប្រើ Hex Dump Decoder។",
    ),
    samples: [{ input: "48 65 6c 6c 6f" }, { input: "\\xe1\\x9e\\x9f\\xe1\\x9e\\x9c", options: { charset: "utf8" } }],
    limits: T(
      "Strict: each byte needs two hex digits; invalid UTF-8 is an error unless lossy decoding is enabled.",
      "តឹងរ៉ឹង៖ បៃនីមួយៗត្រូវការខ្ទង់ hex ពីរ UTF-8 មិនត្រឹមត្រូវជាកំហុស លើកលែងតែបើកការឌីកូដបែបបាត់បង់។",
    ),
  }),
  "text-to-octal": textToRadix("octal", {
    nameKh: "អត្ថបទទៅគោលប្រាំបី",
    desc: T(
      "Writes text as octal bytes (110 145 154) in UTF-8 or another character set, with separators, 0o or backslash prefixes and byte grouping.",
      "សរសេរអត្ថបទជាបៃគោលប្រាំបី (110 145 154) ក្នុង UTF-8 ឬសំណុំតួអក្សរផ្សេង ជាមួយសញ្ញាបំបែក បុព្វបទ 0o ឬ backslash និងការដាក់បៃជាក្រុម។",
    ),
    use: T(
      "Use it for octal escapes such as \\110\\145 or Unix-style octal bytes. For a number value use Decimal to Octal.",
      "ប្រើសម្រាប់ octal escapes ដូចជា \\110\\145 ឬបៃ octal បែប Unix។ សម្រាប់តម្លៃលេខប្រើ Decimal to Octal។",
    ),
    samples: [{ input: "Hello" }, { input: "A\tB", options: { prefix: "\\", separator: "none" } }],
    limits: T(
      "Input is capped at 2,000,000 characters; ascii and latin1 refuse characters they cannot represent.",
      "ទិន្នន័យបញ្ចូលកំណត់ត្រឹម 2,000,000 តួអក្សរ ascii និង latin1 បដិសេធតួអក្សរដែលពួកវាមិនអាចតំណាងបាន។",
    ),
  }),
  "octal-to-text": radixToText("octal", {
    nameKh: "គោលប្រាំបីទៅអត្ថបទ",
    desc: T(
      "Decodes octal bytes (110 145 154 or \\110\\145\\154) into text in the chosen character set; each byte is at most 3 octal digits and cannot exceed 377.",
      "ឌីកូដបៃគោលប្រាំបី (110 145 154 ឬ \\110\\145\\154) ទៅជាអត្ថបទ បៃនីមួយៗមានយ៉ាងច្រើន 3 ខ្ទង់ octal ហើយមិនលើស 377។",
    ),
    use: T(
      "Use it for octal-escaped strings. For an octal number value use Octal to Decimal.",
      "ប្រើសម្រាប់ខ្សែ octal-escaped។ សម្រាប់តម្លៃលេខ octal ប្រើ Octal to Decimal។",
    ),
    samples: [{ input: "110 145 154 154 157" }, { input: "\\101\\102\\103", options: { charset: "ascii" } }],
    limits: T(
      "Strict: a byte above 377 octal (255) is an error; groups longer than 3 digits must be a multiple of 3.",
      "តឹងរ៉ឹង៖ បៃលើស 377 octal (255) ជាកំហុស ក្រុមវែងជាង 3 ខ្ទង់ត្រូវជាពហុគុណនៃ 3។",
    ),
  }),
  "text-to-decimal-ascii": textToRadix("decimal", {
    nameKh: "អត្ថបទទៅទសភាគ ASCII",
    desc: T(
      "Writes text as decimal byte values (72 101 108 108 111) with separators and optional 3-digit padding; non-ASCII characters become several UTF-8 byte values.",
      "សរសេរអត្ថបទជាតម្លៃបៃទសភាគ (72 101 108 108 111) ជាមួយសញ្ញាបំបែក និងការបំពេញ 3 ខ្ទង់ជាជម្រើស តួអក្សរមិនមែន ASCII ក្លាយជាតម្លៃបៃ UTF-8 ច្រើន។",
    ),
    use: T(
      "Use it for character code lists. For code points of non-ASCII text use Unicode Code Point Converter.",
      "ប្រើសម្រាប់បញ្ជីកូដតួអក្សរ។ សម្រាប់ code point នៃអត្ថបទមិនមែន ASCII ប្រើ Unicode Code Point Converter។",
    ),
    samples: [{ input: "Hello" }, { input: "Hi!", options: { separator: "comma-space", padTo3: true, charset: "ascii" } }],
    limits: T(
      "Values are byte values 0-255 in the chosen character set, not Unicode code points.",
      "តម្លៃគឺជាតម្លៃបៃ 0-255 ក្នុងសំណុំតួអក្សរដែលបានជ្រើស មិនមែន Unicode code point ទេ។",
    ),
  }),
  "decimal-ascii-to-text": radixToText("decimal", {
    nameKh: "ទសភាគ ASCII ទៅអត្ថបទ",
    desc: T(
      "Decodes a list of decimal byte values (72 101 108 108 111) into text; every value must be 0 to 255 and the numbers must be separated.",
      "ឌីកូដបញ្ជីតម្លៃបៃទសភាគ (72 101 108 108 111) ទៅជាអត្ថបទ តម្លៃនីមួយៗត្រូវនៅចន្លោះ 0 ដល់ 255 ហើយលេខត្រូវបំបែកគ្នា។",
    ),
    use: T(
      "Use it for character code lists such as 72,101,108. For code points above 255 use Unicode Code Point Converter.",
      "ប្រើសម្រាប់បញ្ជីកូដតួអក្សរដូចជា 72,101,108។ សម្រាប់ code point លើស 255 ប្រើ Unicode Code Point Converter។",
    ),
    samples: [{ input: "72 101 108 108 111" }, { input: "72,105,33", options: { charset: "ascii" } }],
    limits: T("Strict: a value above 255 or a missing separator is an error.", "តឹងរ៉ឹង៖ តម្លៃលើស 255 ឬបាត់សញ្ញាបំបែកជាកំហុស។"),
  }),
  "binary-to-decimal": N(
    "គោលពីរទៅទសភាគ",
    "binary",
    "decimal",
    "1010",
    { input: "-0b1111_0000\n1" + "0".repeat(70), options: { group: 8 } },
    T(
      "Use it for a binary number value of any size. For binary text use Binary to Text.",
      "ប្រើសម្រាប់តម្លៃលេខគោលពីរគ្រប់ទំហំ។ សម្រាប់អត្ថបទគោលពីរប្រើ Binary to Text។",
    ),
  ),
  "decimal-to-binary": N(
    "ទសភាគទៅគោលពីរ",
    "decimal",
    "binary",
    "10",
    { input: "255\n-5", options: { prefix: true, group: 4, minDigits: 8 } },
    T(
      "Use it to see the binary form of a whole number. For a negative number in fixed width use Two's Complement Converter.",
      "ប្រើដើម្បីមើលទម្រង់គោលពីរនៃចំនួនគត់។ សម្រាប់លេខអវិជ្ជមានទំហំថេរប្រើ Two's Complement Converter។",
    ),
  ),
  "binary-to-hexadecimal": N(
    "គោលពីរទៅគោលដប់ប្រាំមួយ",
    "binary",
    "hex",
    "11111111",
    { input: "0b1010_1011_1100", options: { prefix: true, uppercase: true } },
    T(
      "Use it to compress a bit pattern into hex. For hex of bytes with a byte layout use Byte Array Converter.",
      "ប្រើដើម្បីបង្រួមលំនាំប៊ីតទៅជា hex។ សម្រាប់ hex នៃបៃដែលមានប្លង់បៃប្រើ Byte Array Converter។",
    ),
  ),
  "hexadecimal-to-binary": N(
    "គោលដប់ប្រាំមួយទៅគោលពីរ",
    "hex",
    "binary",
    "ff",
    { input: "0xDEADBEEF", options: { group: 8, minDigits: 32 } },
    T("Use it to expand a hex value into its bits, for example to read flags.", "ប្រើដើម្បីពង្រីកតម្លៃ hex ទៅជាប៊ីតរបស់វា ឧទាហរណ៍ដើម្បីអានទង់។"),
  ),
  "binary-to-octal": N(
    "គោលពីរទៅគោលប្រាំបី",
    "binary",
    "octal",
    "1000001",
    { input: "111101101", options: { prefix: true } },
    T("Use it for Unix permission bit patterns and other octal-friendly values.", "ប្រើសម្រាប់លំនាំប៊ីតសិទ្ធិ Unix និងតម្លៃផ្សេងទៀតដែលសមស្របនឹង octal។"),
  ),
  "octal-to-binary": N(
    "គោលប្រាំបីទៅគោលពីរ",
    "octal",
    "binary",
    "101",
    { input: "0o755", options: { minDigits: 9, group: 3 } },
    T("Use it to expand octal permissions such as 755 into rwx bits.", "ប្រើដើម្បីពង្រីកសិទ្ធិ octal ដូចជា 755 ទៅជាប៊ីត rwx។"),
  ),
  "decimal-to-hexadecimal": N(
    "ទសភាគទៅគោលដប់ប្រាំមួយ",
    "decimal",
    "hex",
    "255",
    { input: "-255\n1099511627776", options: { prefix: true, uppercase: true } },
    T(
      "Use it for colors, memory addresses and IDs written in decimal. For fixed-width negative values use Two's Complement Converter.",
      "ប្រើសម្រាប់ពណ៌ អាសយដ្ឋានអង្គចងចាំ និង ID ដែលសរសេរជាទសភាគ។ សម្រាប់តម្លៃអវិជ្ជមានទំហំថេរប្រើ Two's Complement Converter។",
    ),
  ),
  "hexadecimal-to-decimal": N(
    "គោលដប់ប្រាំមួយទៅទសភាគ",
    "hex",
    "decimal",
    "ff",
    { input: "0xFFFFFFFFFFFFFFFFFFFF\n-0x10", options: { group: 3 } },
    T(
      "Use it to read a hex value as a number of any size. For hex text use Hexadecimal to Text.",
      "ប្រើដើម្បីអានតម្លៃ hex ជាលេខគ្រប់ទំហំ។ សម្រាប់អត្ថបទ hex ប្រើ Hexadecimal to Text។",
    ),
  ),
  "decimal-to-octal": N(
    "ទសភាគទៅគោលប្រាំបី",
    "decimal",
    "octal",
    "493",
    { input: "511\n8", options: { prefix: true, minDigits: 4 } },
    T("Use it to turn a decimal mode such as 493 into octal 755.", "ប្រើដើម្បីប្តូរ mode ទសភាគដូចជា 493 ទៅជា octal 755។"),
  ),
  "octal-to-decimal": N(
    "គោលប្រាំបីទៅទសភាគ",
    "octal",
    "decimal",
    "755",
    { input: "0o17777777777777777777777", options: { group: 3 } },
    T(
      "Use it to read an octal mode or value as a decimal number. For octal text use Octal to Text.",
      "ប្រើដើម្បីអាន mode ឬតម្លៃ octal ជាលេខទសភាគ។ សម្រាប់អត្ថបទ octal ប្រើ Octal to Text។",
    ),
  ),
  "hexadecimal-to-octal": N(
    "គោលដប់ប្រាំមួយទៅគោលប្រាំបី",
    "hex",
    "octal",
    "1ff",
    { input: "0xCAFE\nFF", options: { prefix: true } },
    T(
      "Use it to move directly between hex and octal without going through decimal.",
      "ប្រើដើម្បីប្តូរដោយផ្ទាល់រវាង hex និង octal ដោយមិនឆ្លងកាត់ទសភាគ។",
    ),
  ),
  "octal-to-hexadecimal": N(
    "គោលប្រាំបីទៅគោលដប់ប្រាំមួយ",
    "octal",
    "hex",
    "777",
    { input: "0o1234567\n-17", options: { prefix: true, uppercase: true } },
    T(
      "Use it to move directly between octal and hex, for example in legacy documentation.",
      "ប្រើដើម្បីប្តូរដោយផ្ទាល់រវាង octal និង hex ឧទាហរណ៍ក្នុងឯកសារចាស់។",
    ),
  ),
  "number-base-converter": numberBaseConverter,
  "custom-radix-converter": customRadixConverter,
  ...INT_TOOLS,
  ...FLOAT_TOOLS,
  ...BYTE_TOOLS,
  ...DUMP_TOOLS,
};
