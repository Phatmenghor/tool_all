/* Base encoding tools: one encoder/decoder per Base16 ... Base91 encoding plus detector, converter and validator. */
import type { Opts } from "../../shared/opts";
import {
  ALPHABETS,
  BASE_NAMES,
  BASE_TITLES,
  decodeBase,
  encodeBase,
  parseBase58Check,
  validateBase,
  type BaseName,
  type BaseOpts,
} from "../core/base-codecs";
import { toHex, wrapLines } from "../core/bytes";
import { ERR, fail, type Pair } from "../core/errors";
import { bool, num, sel, str, textOut, textTool, type EncOption, type EncSample, type EncTool } from "../core/spec";
import { inputFormatOpt, modeOpt, outputFormatOpt, readBytes, writeBytes } from "./enc-common";

/** Big-number radix encodings are quadratic, so decoding is capped well below the generic input limit. */
const BIG_NAMES: readonly BaseName[] = ["base36", "base58", "base58check", "base62"];
const BIG_DECODE_CHARS = 30_000;
const DETECT_CHARS = 20_000;

interface Cfg {
  name: BaseName;
  slug: string;
  nameKh: string;
  desc: Pair;
  use: Pair;
  padding?: boolean;
  upper?: boolean;
  alphabets?: readonly string[];
  version?: boolean;
  delimiters?: boolean;
  dataUri?: boolean;
  strictDefault?: boolean;
  limits?: Pair;
  samples: readonly [EncSample, EncSample];
}

const ALPHABET_KEYS: Record<string, Record<string, string>> = {
  base58: { bitcoin: "bitcoin", flickr: "flickr", ripple: "ripple" },
  base58check: { bitcoin: "bitcoin", flickr: "flickr", ripple: "ripple" },
  base62: { digitsfirst: "digitsFirst", lettersfirst: "lettersFirst" },
  base85: { rfc1924: "rfc1924", ascii: "ascii" },
};

/** Maps a user alphabet name to the core alphabet key ("" keeps the default). */
function alphabetKey(name: BaseName, value: string): string | undefined {
  const map = ALPHABET_KEYS[name];
  const v = value.trim().toLowerCase();
  if (!map || !v) return undefined;
  const key = map[v];
  if (!key)
    fail("BAD_ALPHABET", ['Unknown {name} alphabet "{value}". Use one of: {list}.', 'មិនស្គាល់អក្ខរក្រម {name} "{value}"។ សូមប្រើ៖ {list}។'], {
      name: BASE_TITLES[name][0],
      value,
      list: Object.keys(map).join(", "),
    });
  return key;
}

const D = {
  strict: [
    "Strict decoding: reject whitespace, wrong padding and non-canonical trailing bits instead of repairing them.",
    "ឌីកូដតឹងរ៉ឹង៖ បដិសេធចន្លោះ ការបំពេញខុស និងប៊ីតចុងមិនស្តង់ដារ ជាជាងកែតម្រូវ។",
  ],
  padding: ["Write (encode) or require (strict decode) the = padding characters.", "សរសេរ (អ៊ិនកូដ) ឬតម្រូវ (ឌីកូដតឹងរ៉ឹង) តួ = សម្រាប់ការបំពេញ។"],
  upper: ["Use upper-case letters in the encoded output.", "ប្រើអក្សរធំក្នុងលទ្ធផលដែលបានអ៊ិនកូដ។"],
  wrap: [
    "Insert a line break every N characters (64 for PEM, 76 for MIME); 0 keeps one line.",
    "បញ្ចូលការចុះបន្ទាត់រាល់ N តួអក្សរ (64 សម្រាប់ PEM, 76 សម្រាប់ MIME); 0 រក្សាជាបន្ទាត់តែមួយ។",
  ],
  alphabet: ["Alphabet variant to use when encoding and decoding.", "ប្រភេទអក្ខរក្រមដែលត្រូវប្រើពេលអ៊ិនកូដ និងឌីកូដ។"],
  version: [
    "Base58Check version byte (0 = Bitcoin P2PKH address, 5 = P2SH, 128 = WIF private key).",
    "បៃកំណែ Base58Check (0 = អាសយដ្ឋាន Bitcoin P2PKH, 5 = P2SH, 128 = WIF)។",
  ],
  delimiters: ["Wrap the Ascii85 output in the <~ and ~> delimiters (Adobe style).", "ដាក់លទ្ធផល Ascii85 ក្នុងសញ្ញា <~ និង ~> (បែប Adobe)។"],
  dataUri: [
    "Encode: prefix the result with a data: URI header using the MIME type below. Decode always strips such a header.",
    "អ៊ិនកូដ៖ ដាក់បឋមកថា data: URI ពីមុខលទ្ធផលដោយប្រើប្រភេទ MIME ខាងក្រោម។ ឌីកូដតែងតែដកបឋមកថានេះចេញ។",
  ],
  mime: ["MIME type used in the data: URI header.", "ប្រភេទ MIME ដែលប្រើក្នុងបឋមកថា data: URI។"],
} satisfies Record<string, Pair>;

function configOptions(c: Cfg): EncOption[] {
  const list: EncOption[] = [modeOpt, inputFormatOpt(), outputFormatOpt()];
  if (c.padding !== undefined) list.push(bool("padding", c.padding, D.padding));
  if (c.upper !== undefined) list.push(bool("upper", c.upper, D.upper));
  if (c.alphabets) list.push(sel("alphabet", c.alphabets, c.alphabets[0], D.alphabet));
  if (c.version) list.push(num("version", 0, 0, 255, D.version));
  if (c.delimiters !== undefined) list.push(bool("delimiters", c.delimiters, D.delimiters));
  if (c.dataUri) list.push(bool("dataUri", false, D.dataUri), str("mime", "application/octet-stream", D.mime));
  list.push(num("wrap", 0, 0, 1000, D.wrap), bool("strict", c.strictDefault ?? false, D.strict));
  return list;
}

function coreOpts(c: Cfg, o: Opts): BaseOpts {
  const bo: BaseOpts = { strict: o.bool("strict", c.strictDefault ?? false) };
  if (c.padding !== undefined) bo.padding = o.bool("padding", c.padding);
  if (c.upper !== undefined) bo.upper = o.bool("upper", c.upper);
  if (c.alphabets) bo.alphabet = alphabetKey(c.name, o.str("alphabet", "") ?? "");
  if (c.version) bo.version = o.int("version", 0, 0, 255);
  if (c.delimiters !== undefined) bo.delimiters = o.bool("delimiters", c.delimiters);
  return bo;
}

const DATA_URI = /^\s*data:([^,]{0,200}),/i;

function checkDecodeSize(name: BaseName, text: string): void {
  if (BIG_NAMES.includes(name) && text.length > BIG_DECODE_CHARS) {
    fail("INPUT_TOO_LARGE", ERR.tooLarge, {
      limit: `${BIG_DECODE_CHARS.toLocaleString("en-US")} characters for ${BASE_TITLES[name][0]} decoding`,
    });
  }
}

function runEncode(c: Cfg, text: string, o: Opts) {
  const bytes = readBytes(text, o);
  let out = encodeBase(c.name, bytes, coreOpts(c, o));
  const wrap = o.int("wrap", 0, 0, 1000);
  if (wrap) out = wrapLines(out, wrap);
  const meta: Record<string, unknown> = { inputBytes: bytes.length, outputChars: out.length };
  if (c.dataUri && o.bool("dataUri", false)) {
    const mime = (o.str("mime", "application/octet-stream") ?? "").trim();
    if (!/^[\w.+-]+\/[\w.+-]+$/.test(mime)) fail("BAD_MIME", ERR.badInput, { detail: "MIME type must look like type/subtype" });
    out = `data:${mime};base64,${out.replace(/\s+/g, "")}`;
    meta.dataUri = true;
  }
  if (c.name === "base58check") meta.version = o.int("version", 0, 0, 255);
  return textOut(out, `${c.name}.txt`, meta);
}

function runDecode(c: Cfg, text: string, o: Opts) {
  checkDecodeSize(c.name, text);
  let body = text;
  const meta: Record<string, unknown> = {};
  const m = c.dataUri ? DATA_URI.exec(text) : null;
  if (m) {
    body = text.slice(m[0].length);
    meta.dataUriMime = m[1].split(";")[0] || "text/plain";
  }
  const bo = coreOpts(c, o);
  let bytes: Uint8Array;
  if (c.name === "base58check") {
    const r = parseBase58Check(body, bo);
    if (!r.checksumValid && bo.strict) {
      fail(
        "BAD_CHECKSUM",
        [
          "Base58Check checksum is invalid (stored {stored}). Turn off strict to read the payload anyway.",
          "checksum របស់ Base58Check មិនត្រឹមត្រូវ (ដែលបានរក្សា {stored})។ បិទ strict ដើម្បីអានទិន្នន័យទោះយ៉ាងណា។",
        ],
        { stored: toHex(r.checksum) },
      );
    }
    Object.assign(meta, {
      version: r.version,
      versionHex: r.version.toString(16).padStart(2, "0"),
      payloadBytes: r.payload.length,
      checksum: toHex(r.checksum),
      checksumValid: r.checksumValid,
    });
    bytes = r.payload;
  } else bytes = decodeBase(c.name, body, bo);
  const out = writeBytes(bytes, o);
  return textOut(out, "decoded.txt", { inputChars: text.length, outputBytes: bytes.length, ...meta });
}

function baseTool(c: Cfg): EncTool {
  return textTool(
    { nameKh: c.nameKh, desc: c.desc, use: c.use, options: configOptions(c), samples: c.samples, limits: c.limits },
    (text, o) => (o.choice("mode", ["encode", "decode"], "encode") === "encode" ? runEncode(c, text, o) : runDecode(c, text, o)),
  );
}

const bigLimit: Pair = [
  "Big-number radix encoding: input is capped at 64 KiB when encoding and 30,000 characters when decoding so the tab stays responsive.",
  "ការអ៊ិនកូដតាមលេខធំ៖ កំណត់ទិន្នន័យអតិបរមា 64 KiB ពេលអ៊ិនកូដ និង 30,000 តួអក្សរពេលឌីកូដ ដើម្បីកុំឲ្យផ្ទាំងគាំង។",
];

const CFGS: Cfg[] = [
  {
    name: "base16",
    slug: "base16-encoder-decoder",
    nameKh: "Base16 អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes bytes as hexadecimal digits (RFC 4648 Base16) and decodes them back, in upper or lower case.",
      "អ៊ិនកូដបៃជាខ្ទង់ប្រាំមួយទសភាគ (Base16 តាម RFC 4648) ហើយឌីកូដត្រឡប់មកវិញ ជាអក្សរធំ ឬតូច។",
    ],
    use: [
      "Use it for a plain hex view of text or bytes that follows the RFC 4648 Base16 rules. For hex dumps with offsets use the byte-conversion tools.",
      "ប្រើសម្រាប់មើលអត្ថបទ ឬបៃជា hex សុទ្ធតាមច្បាប់ Base16 របស់ RFC 4648។",
    ],
    upper: true,
    samples: [
      { input: "Hello" },
      { input: "48 65 6c 6c 6f 20 57 6f 72 6c 64", options: { mode: "decode", strict: false, outputFormat: "utf8" } },
    ],
  },
  {
    name: "base32",
    slug: "base32-encoder-decoder",
    nameKh: "Base32 អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes bytes with the RFC 4648 Base32 alphabet (A-Z, 2-7) with optional = padding, and decodes it again.",
      "អ៊ិនកូដបៃដោយអក្ខរក្រម Base32 តាម RFC 4648 (A-Z, 2-7) ជាមួយ = ជាជម្រើស ហើយឌីកូដត្រឡប់វិញ។",
    ],
    use: [
      "Use it for case-insensitive, human-typeable data such as TOTP secrets. For the sortable hex-style alphabet use Base32hex.",
      "ប្រើសម្រាប់ទិន្នន័យមិនប្រកាន់អក្សរធំតូច និងងាយវាយ ដូចជាសម្ងាត់ TOTP។ បើចង់បានអក្ខរក្រមតម្រៀបបាន សូមប្រើ Base32hex។",
    ],
    padding: true,
    upper: true,
    samples: [{ input: "Hello" }, { input: "Hello, World!", options: { padding: false, upper: false, wrap: 8 } }],
  },
  {
    name: "base32hex",
    slug: "base32hex-encoder-decoder",
    nameKh: "Base32hex អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes bytes with the RFC 4648 Extended Hex Base32 alphabet (0-9, A-V), which keeps the sort order of the data.",
      "អ៊ិនកូដបៃដោយអក្ខរក្រម Base32 Extended Hex (0-9, A-V) ដែលរក្សាលំដាប់តម្រៀបនៃទិន្នន័យ។",
    ],
    use: [
      "Use it when encoded values must sort like the raw bytes (DNSSEC NSEC3 style). For the standard A-Z2-7 alphabet use Base32.",
      "ប្រើពេលតម្លៃដែលបានអ៊ិនកូដត្រូវតម្រៀបដូចបៃដើម (បែប DNSSEC NSEC3)។ សម្រាប់អក្ខរក្រមស្តង់ដារ A-Z2-7 សូមប្រើ Base32។",
    ],
    padding: true,
    upper: true,
    samples: [{ input: "Hello" }, { input: "91IMOR3F", options: { mode: "decode", padding: false, strict: true, outputFormat: "utf8" } }],
  },
  {
    name: "base36",
    slug: "base36-encoder-decoder",
    nameKh: "Base36 អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Writes bytes as one big number in radix 36 (0-9, a-z) and reads such numbers back; leading zero bytes become leading zeros.",
      "សរសេរបៃជាលេខធំមួយក្នុងគោល 36 (0-9, a-z) ហើយអានលេខបែបនេះត្រឡប់វិញ ដោយបៃសូន្យនៅខាងមុខក្លាយជាសូន្យនៅខាងមុខ។",
    ],
    use: [
      "Use it for short case-insensitive IDs and URL slugs derived from bytes or numbers. For mixed case use Base62.",
      "ប្រើសម្រាប់លេខសម្គាល់ខ្លីមិនប្រកាន់អក្សរធំតូច និង slug URL ដែលបានមកពីបៃ។ បើចង់បានអក្សរធំតូចលាយគ្នា សូមប្រើ Base62។",
    ],
    upper: false,
    limits: bigLimit,
    samples: [{ input: "Hello" }, { input: "Hello, World!", options: { upper: true } }],
  },
  {
    name: "base45",
    slug: "base45-encoder-decoder",
    nameKh: "Base45 អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes bytes with RFC 9285 Base45, the alphanumeric alphabet designed for QR codes, and decodes it with range checks.",
      "អ៊ិនកូដបៃដោយ Base45 តាម RFC 9285 ដែលជាអក្ខរក្រមអក្សរលេខសម្រាប់ QR code ហើយឌីកូដដោយពិនិត្យជួរតម្លៃ។",
    ],
    use: [
      "Use it for QR-code payloads such as EU digital COVID certificates. For general text use Base64.",
      "ប្រើសម្រាប់ទិន្នន័យ QR code ដូចជាវិញ្ញាបនបត្រ COVID ឌីជីថលរបស់ EU។ សម្រាប់អត្ថបទទូទៅ សូមប្រើ Base64។",
    ],
    samples: [{ input: "Hello!!" }, { input: "QED8WEX0", options: { mode: "decode", strict: true } }],
  },
  {
    name: "base58",
    slug: "base58-encoder-decoder",
    nameKh: "Base58 អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes bytes in Base58 without the look-alike characters 0, O, I and l, with Bitcoin, Flickr and Ripple alphabets.",
      "អ៊ិនកូដបៃជា Base58 ដោយគ្មានតួដែលមើលស្រដៀងគ្នា 0, O, I និង l ជាមួយអក្ខរក្រម Bitcoin, Flickr និង Ripple។",
    ],
    use: [
      "Use it for IDs and keys that people copy by hand. It has no checksum; for addresses with a checksum use Base58Check.",
      "ប្រើសម្រាប់លេខសម្គាល់ និងកូនសោដែលមនុស្សចម្លងដោយដៃ។ វាគ្មាន checksum ទេ; សម្រាប់អាសយដ្ឋានមាន checksum សូមប្រើ Base58Check។",
    ],
    alphabets: ["bitcoin", "flickr", "ripple"],
    limits: bigLimit,
    samples: [{ input: "Hello World!" }, { input: "Hello World!", options: { alphabet: "ripple" } }],
  },
  {
    name: "base58check",
    slug: "base58check-encoder-decoder",
    nameKh: "Base58Check អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes a version byte plus payload with a double-SHA-256 checksum, and on decode reports version, payload and whether the checksum is valid.",
      "អ៊ិនកូដបៃកំណែ និងទិន្នន័យជាមួយ checksum SHA-256 ពីរដង ហើយពេលឌីកូដរាយការណ៍កំណែ ទិន្នន័យ និងភាពត្រឹមត្រូវនៃ checksum។",
    ],
    use: [
      "Use it to build or inspect Bitcoin-style addresses and WIF keys, where a typo must be caught. Plain Base58 has no checksum.",
      "ប្រើដើម្បីបង្កើត ឬពិនិត្យអាសយដ្ឋានបែប Bitcoin និងកូនសោ WIF ដែលកំហុសវាយត្រូវតែចាប់បាន។ Base58 ធម្មតាគ្មាន checksum ទេ។",
    ],
    alphabets: ["bitcoin", "flickr", "ripple"],
    version: true,
    strictDefault: true,
    limits: bigLimit,
    samples: [
      { input: "00112233445566778899aabbccddeeff00112233", options: { inputFormat: "hex" } },
      { input: "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2", options: { mode: "decode", outputFormat: "hex" } },
    ],
  },
  {
    name: "base62",
    slug: "base62-encoder-decoder",
    nameKh: "Base62 អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Writes bytes as one big number in radix 62 (0-9, A-Z, a-z), with digits-first or letters-first alphabet order.",
      "សរសេរបៃជាលេខធំមួយក្នុងគោល 62 (0-9, A-Z, a-z) ដោយលំដាប់អក្ខរក្រមលេខមុន ឬអក្សរមុន។",
    ],
    use: [
      "Use it for compact URL-safe IDs and short links. Base36 is case-insensitive, Base58 avoids look-alikes.",
      "ប្រើសម្រាប់លេខសម្គាល់ខ្លីដែលសុវត្ថិភាព URL និងតំណខ្លី។ Base36 មិនប្រកាន់អក្សរធំតូច, Base58 ជៀសវាងតួស្រដៀងគ្នា។",
    ],
    alphabets: ["digitsfirst", "lettersfirst"],
    limits: bigLimit,
    samples: [{ input: "Hello World!" }, { input: "Hello World!", options: { alphabet: "lettersfirst" } }],
  },
  {
    name: "base64",
    slug: "base64-encoder-decoder",
    nameKh: "Base64 អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes text or bytes to RFC 4648 Base64 and decodes it back, with = padding, 64/76-column line wrapping and data: URI support.",
      "អ៊ិនកូដអត្ថបទ ឬបៃជា Base64 តាម RFC 4648 ហើយឌីកូដត្រឡប់វិញ ជាមួយការបំពេញ = ការចុះបន្ទាត់ 64/76 ជួរ និង data: URI។",
    ],
    use: [
      "Use it for everyday Base64 (e-mail, PEM bodies, data URIs). For URL and filename safe output use Base64URL.",
      "ប្រើសម្រាប់ Base64 ប្រចាំថ្ងៃ (អ៊ីមែល ខ្លឹមសារ PEM data URI)។ សម្រាប់លទ្ធផលសុវត្ថិភាព URL សូមប្រើ Base64URL។",
    ],
    padding: true,
    dataUri: true,
    samples: [
      { input: "Hello, World!" },
      { input: "Hello, World! Hello, World! Hello, World!", options: { wrap: 20, dataUri: true, mime: "text/plain" } },
    ],
  },
  {
    name: "base64url",
    slug: "base64url-encoder-decoder",
    nameKh: "Base64URL អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes bytes with the URL and filename safe Base64 alphabet (- and _), unpadded by default, as used by JWT.",
      "អ៊ិនកូដបៃដោយអក្ខរក្រម Base64 សុវត្ថិភាព URL និងឈ្មោះឯកសារ (- និង _) ដោយលំនាំដើមគ្មានការបំពេញ ដូចដែលប្រើក្នុង JWT។",
    ],
    use: [
      "Use it for JWT segments, URL parameters and file names. For the classic + and / alphabet use Base64.",
      "ប្រើសម្រាប់ផ្នែក JWT ប៉ារ៉ាម៉ែត្រ URL និងឈ្មោះឯកសារ។ សម្រាប់អក្ខរក្រមបុរាណ + និង / សូមប្រើ Base64។",
    ],
    padding: false,
    samples: [{ input: "subjects?_d>>" }, { input: "eyJhbGciOiJIUzI1NiJ9", options: { mode: "decode", strict: true } }],
  },
  {
    name: "base85",
    slug: "base85-encoder-decoder",
    nameKh: "Base85 អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes bytes in Base85 with the RFC 1924 alphabet or the plain ASCII range ! to u, 5 characters per 4 bytes.",
      "អ៊ិនកូដបៃជា Base85 ដោយអក្ខរក្រម RFC 1924 ឬជួរ ASCII ធម្មតា ! ដល់ u ដោយ 5 តួអក្សរក្នុង 4 បៃ។",
    ],
    use: [
      "Use it when you need a denser encoding than Base64 with a chosen alphabet. For Adobe/PDF style with z and <~ ~> use Ascii85.",
      "ប្រើពេលត្រូវការការអ៊ិនកូដក្រាស់ជាង Base64 ជាមួយអក្ខរក្រមជ្រើសរើស។ សម្រាប់បែប Adobe/PDF ដែលមាន z និង <~ ~> សូមប្រើ Ascii85។",
    ],
    alphabets: ["rfc1924", "ascii"],
    samples: [{ input: "Hello World!" }, { input: "Hello World!", options: { alphabet: "ascii" } }],
  },
  {
    name: "ascii85",
    slug: "ascii85-encoder-decoder",
    nameKh: "Ascii85 អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes bytes as Adobe-style Ascii85 with the z shortcut for four zero bytes and optional <~ ~> delimiters.",
      "អ៊ិនកូដបៃជា Ascii85 បែប Adobe ដោយមាន z ជាអក្សរកាត់សម្រាប់បៃសូន្យបួន និងសញ្ញា <~ ~> ជាជម្រើស។",
    ],
    use: [
      "Use it for PostScript and PDF streams or Ascii85 blobs. For the fixed RFC 1924 alphabet use Base85, for ZeroMQ use Z85.",
      "ប្រើសម្រាប់ស្ទ្រីម PostScript និង PDF ឬទិន្នន័យ Ascii85។ សម្រាប់អក្ខរក្រម RFC 1924 ថេរ សូមប្រើ Base85 សម្រាប់ ZeroMQ សូមប្រើ Z85។",
    ],
    delimiters: false,
    samples: [{ input: "Man is distinguished" }, { input: "Man is distinguished", options: { delimiters: true } }],
  },
  {
    name: "z85",
    slug: "z85-encoder-decoder",
    nameKh: "Z85 អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes bytes with ZeroMQ Z85, a Base85 alphabet that is safe inside source code and strings; input must be a multiple of 4 bytes.",
      "អ៊ិនកូដបៃដោយ Z85 របស់ ZeroMQ ជាអក្ខរក្រម Base85 ដែលសុវត្ថិភាពក្នុងកូដ និងខ្សែអក្សរ; ទិន្នន័យត្រូវមានពហុគុណនៃ 4 បៃ។",
    ],
    use: [
      "Use it for ZeroMQ CURVE keys and for Base85 text that must not contain quotes or backslashes. Other lengths need Base85.",
      "ប្រើសម្រាប់កូនសោ CURVE របស់ ZeroMQ និងអត្ថបទ Base85 ដែលមិនត្រូវមានសញ្ញាអញ្ញប្រកាស ឬ backslash។ ប្រវែងផ្សេងត្រូវប្រើ Base85។",
    ],
    samples: [
      { input: "86 4F D2 6F B5 59 F7 5B", options: { inputFormat: "hex" } },
      { input: "HelloWorld", options: { mode: "decode", outputFormat: "hex", strict: true } },
    ],
    limits: [
      "Encoding needs a multiple of 4 bytes; decoding needs a multiple of 5 characters (ZeroMQ rule 32/Z85).",
      "ការអ៊ិនកូដត្រូវការពហុគុណនៃ 4 បៃ; ការឌីកូដត្រូវការពហុគុណនៃ 5 តួអក្សរ (ច្បាប់ ZeroMQ 32/Z85)។",
    ],
  },
  {
    name: "base91",
    slug: "base91-encoder-decoder",
    nameKh: "Base91 អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Encodes bytes with basE91 by Joachim Henke, about 23 percent overhead instead of Base64's 33 percent.",
      "អ៊ិនកូដបៃដោយ basE91 របស់ Joachim Henke ដែលមានចំណុះលើសប្រហែល 23 ភាគរយ ជំនួស 33 ភាគរយរបស់ Base64។",
    ],
    use: [
      "Use it to squeeze binary data into text with the least size growth. Output contains quotes and brackets, so it is not URL-safe.",
      "ប្រើដើម្បីដាក់ទិន្នន័យគោលពីរជាអត្ថបទដោយបន្ថែមទំហំតិចបំផុត។ លទ្ធផលមានសញ្ញាអញ្ញប្រកាស និងតង្កៀប ដូច្នេះមិនសុវត្ថិភាព URL ទេ។",
    ],
    samples: [{ input: "Hello, World!" }, { input: "test", options: { wrap: 3 } }],
  },
];

export const BASE_TOOLS: Record<string, EncTool> = Object.fromEntries(CFGS.map((c) => [c.slug, baseTool(c)]));

// ---- Detector ---------------------------------------------------------------------------------------------------------
interface Candidate {
  encoding: string;
  score: number;
  strictValid: boolean;
  lenientValid: boolean;
  decodedBytes: number | null;
  looksLikeText: boolean;
  reasons: string;
}

const SIZE: Record<BaseName, number> = {
  base16: 16,
  base32: 32,
  base32hex: 32,
  base36: 36,
  base45: 45,
  base58: 58,
  base58check: 58,
  base62: 62,
  base64: 64,
  base64url: 64,
  base85: 85,
  ascii85: 85,
  z85: 85,
  base91: 91,
};

function isTextBytes(b: Uint8Array): boolean {
  if (!b.length) return false;
  try {
    const s = new TextDecoder("utf-8", { fatal: true }).decode(b);
    let bad = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c < 32 && c !== 9 && c !== 10 && c !== 13) bad++;
    }
    return bad / s.length < 0.02;
  } catch {
    return false;
  }
}

/** Evidence for each encoding from the shape of the text (padding, special characters, length). */
function signals(name: BaseName, t: string): { bonus: number; notes: string[] } {
  const notes: string[] = [];
  let bonus = 0;
  const add = (n: number, why: string) => {
    bonus += n;
    notes.push(why);
  };
  const plusSlash = /[+/]/.test(t);
  const urlChars = /[-_]/.test(t);
  switch (name) {
    case "base16":
      if (t.length % 2 === 0) add(10, "even length, hex digits only");
      if (/^[0-9]+$/.test(t)) bonus -= 8;
      break;
    case "base32":
    case "base32hex":
      if (t.endsWith("=")) add(name === "base32" ? 12 : 6, "ends with = padding in groups of 8");
      if (t.length % 8 === 0) add(5, "length is a multiple of 8");
      if (name === "base32" && /^[A-Z2-7=]+$/.test(t)) add(6, "upper-case A-Z and 2-7 only");
      if (name === "base32hex" && /[01]|[89]/.test(t) && /^[0-9A-V=]+$/.test(t)) add(8, "uses digits 0, 1, 8 or 9 that Base32 never emits");
      break;
    case "base45":
      if (/[ $%*+\-./:]/.test(t) && /^[0-9A-Z $%*+\-./:]+$/.test(t)) add(18, "upper-case with space or $%*+-./: characters");
      break;
    case "base58check":
      add(40, "the 4-byte double-SHA-256 checksum matches");
      break;
    case "base64":
      if (plusSlash) add(15, "uses + or /");
      if (t.endsWith("=")) add(10, "ends with = padding");
      if (t.length % 4 === 0) add(6, "length is a multiple of 4");
      break;
    case "base64url":
      if (urlChars && !plusSlash) add(15, "uses - or _ and no + or /");
      if (!t.includes("=") && t.length % 4 !== 0) add(8, "unpadded length");
      break;
    case "ascii85":
      if (t.startsWith("<~")) add(40, "starts with <~");
      if (t.endsWith("~>")) add(10, "ends with ~>");
      if (/z/.test(t) && /[!-u]/.test(t)) add(2, "contains the z shortcut");
      break;
    case "z85":
      if (t.length % 5 === 0) add(5, "length is a multiple of 5");
      if (/[.:^!*?&<>()[\]{}@%$#]/.test(t)) add(5, "uses Z85 punctuation");
      break;
    case "base85":
      if (/[!#$%&()*+;<=>?@^_`{|}~-]/.test(t)) add(4, "uses RFC 1924 punctuation");
      break;
    case "base91":
      if (/[!#$%&()*+,./:;<=>?@[\]^_`{|}~"]/.test(t)) add(4, "uses Base91 punctuation");
      break;
    default:
      break;
  }
  return { bonus, notes };
}

function rank(name: BaseName, text: string): Candidate {
  const strict = validateBase(name, text, { strict: true });
  const lenient = strict.ok ? strict : validateBase(name, text, { strict: false });
  const title = BASE_TITLES[name][0];
  if (!lenient.ok) {
    return {
      encoding: title,
      score: 0,
      strictValid: false,
      lenientValid: false,
      decodedBytes: null,
      looksLikeText: false,
      reasons: lenient.reason ?? "invalid",
    };
  }
  const notes: string[] = [];
  let score = 25;
  if (strict.ok) {
    score += 35;
    notes.push("valid in strict mode");
  } else notes.push("valid only in lenient mode (whitespace, alternate alphabet or relaxed padding)");
  const sig = signals(name, text);
  score += sig.bonus;
  notes.push(...sig.notes);
  score += Math.round(8 * (1 - Math.log(SIZE[name]) / Math.log(91)));
  let textLike = false;
  let bytes: number | null = lenient.bytes ?? null;
  try {
    const b = decodeBase(name, text, { strict: !!strict.ok });
    bytes = b.length;
    textLike = isTextBytes(b);
    if (textLike) {
      score += 10;
      notes.push("decodes to readable UTF-8 text");
    }
  } catch {
    /* keep the validate result */
  }
  if (text.length < 8) {
    score -= 12;
    notes.push("very short input, many encodings fit");
  }
  return {
    encoding: title,
    score: Math.max(1, Math.min(100, score)),
    strictValid: !!strict.ok,
    lenientValid: true,
    decodedBytes: bytes,
    looksLikeText: textLike,
    reasons: notes.join("; "),
  };
}

const detector = textTool(
  {
    nameKh: "ឧបករណ៍រកឃើញ Base Encoding",
    desc: [
      "Ranks which of the 14 Base encodings the text could be, with a score, strict and lenient validity, decoded size and reasons for each.",
      "ចាត់លំដាប់ថាអត្ថបទអាចជាមួយណាក្នុងចំណោម Base encoding ទាំង 14 ដោយមានពិន្ទុ ភាពត្រឹមត្រូវតឹងរ៉ឹង និងបន្ធូរ ទំហំបន្ទាប់ពីឌីកូដ និងមូលហេតុ។",
    ],
    use: [
      "Use it when you have an unknown encoded string and want the likeliest Base encoding. To check one specific encoding use the validator; to switch encodings use the converter.",
      "ប្រើពេលមានខ្សែអក្សរអ៊ិនកូដមិនស្គាល់ ហើយចង់ដឹង Base ដែលអាចជាបំផុត។ ដើម្បីពិនិត្យ encoding ជាក់លាក់មួយ សូមប្រើ validator; ដើម្បីប្តូរ សូមប្រើ converter។",
    ],
    options: [
      bool("showRejected", true, ["Also list the encodings that were ruled out and why.", "រាយ encoding ដែលត្រូវបានច្រានចោល និងមូលហេតុផងដែរ។"]),
    ],
    samples: [{ input: "SGVsbG8sIFdvcmxkIQ==" }, { input: "JBSWY3DPEBLW64TMMQ======", options: { showRejected: false } }],
    limits: [
      "Detection is heuristic: short or purely alphanumeric strings fit several encodings. Input is capped at 20,000 characters.",
      "ការរកឃើញជាទូទៅជាការប៉ាន់ស្មាន៖ ខ្សែខ្លី ឬអក្សរលេខសុទ្ធអាចត្រូវនឹង encoding ច្រើន។ ទិន្នន័យកំណត់ត្រឹម 20,000 តួអក្សរ។",
    ],
  },
  (raw, o) => {
    const text = raw.trim();
    if (text.length > DETECT_CHARS) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: "20,000 characters" });
    const all = BASE_NAMES.map((n) => rank(n, text));
    const ok = all.filter((c) => c.score > 0).sort((a, b) => b.score - a.score || a.encoding.localeCompare(b.encoding));
    const bad = all.filter((c) => c.score === 0);
    const best = ok[0];
    const gap = ok.length > 1 ? best.score - ok[1].score : (best?.score ?? 0);
    const confidence = !best ? "none" : best.score >= 75 && gap >= 10 ? "high" : best.score >= 50 ? "medium" : "low";
    const out: Record<string, unknown> = {
      best: best?.encoding ?? "none",
      confidence,
      inputChars: text.length,
      matches: ok.length,
      candidates: ok.map((c, i) => ({ rank: i + 1, ...c })),
    };
    if (o.bool("showRejected", true)) out.rejected = bad.map((c) => ({ encoding: c.encoding, reason: c.reasons }));
    return out;
  },
);

// ---- Converter ----------------------------------------------------------------------------------------------------------
function altOpts(name: BaseName, o: Opts, prefix: string): BaseOpts {
  return { alphabet: alphabetKey(name, o.str(`${prefix}Alphabet`, "") ?? "") };
}

const converter = textTool(
  {
    nameKh: "កម្មវិធីបម្លែង Base Encoding",
    desc: [
      "Converts text from one Base encoding to another through the raw bytes, for example Base64 to Base32 or hex to Base58.",
      "បម្លែងអត្ថបទពី Base encoding មួយទៅមួយទៀតតាមរយៈបៃដើម ឧទាហរណ៍ Base64 ទៅ Base32 ឬ hex ទៅ Base58។",
    ],
    use: [
      "Use it to re-encode an already encoded value without decoding it by hand. For plain text input use the single-encoding tools.",
      "ប្រើដើម្បីអ៊ិនកូដតម្លៃដែលបានអ៊ិនកូដរួចឡើងវិញ ដោយមិនចាំបាច់ឌីកូដដោយដៃ។ សម្រាប់អត្ថបទធម្មតា សូមប្រើឧបករណ៍ encoding តែមួយ។",
    ],
    options: [
      sel("from", BASE_NAMES, "base64", ["Encoding of the input text.", "encoding នៃអត្ថបទបញ្ចូល។"]),
      sel("to", BASE_NAMES, "base32", ["Encoding to produce.", "encoding ដែលត្រូវបង្កើត។"]),
      bool("strict", false, D.strict),
      str("fromAlphabet", "", [
        "Alphabet variant of the input (Base58: bitcoin, flickr, ripple; Base62: digitsfirst, lettersfirst; Base85: rfc1924, ascii). Empty = default.",
        "ប្រភេទអក្ខរក្រមនៃទិន្នន័យបញ្ចូល (Base58៖ bitcoin, flickr, ripple; Base62៖ digitsfirst, lettersfirst; Base85៖ rfc1924, ascii)។ ទទេ = លំនាំដើម។",
      ]),
      str("toAlphabet", "", [
        "Alphabet variant of the output, same names as above. Empty = default.",
        "ប្រភេទអក្ខរក្រមនៃលទ្ធផល ឈ្មោះដូចខាងលើ។ ទទេ = លំនាំដើម។",
      ]),
      bool("padding", true, D.padding),
      bool("upper", false, D.upper),
      num("version", 0, 0, 255, D.version),
      bool("delimiters", false, D.delimiters),
      num("wrap", 0, 0, 1000, D.wrap),
    ],
    samples: [
      { input: "SGVsbG8sIFdvcmxkIQ==" },
      { input: "48656c6c6f", options: { from: "base16", to: "base58", toAlphabet: "ripple", strict: true } },
    ],
    limits: [
      "Base58Check input is converted by its payload (the version byte is dropped); set the version option when writing Base58Check.",
      "ទិន្នន័យ Base58Check ត្រូវបានបម្លែងតាមទិន្នន័យរបស់វា (បៃកំណែត្រូវបានលុប); កំណត់ជម្រើសកំណែពេលសរសេរ Base58Check។",
    ],
  },
  (text, o) => {
    const from = o.choice("from", BASE_NAMES, "base64");
    const to = o.choice("to", BASE_NAMES, "base32");
    checkDecodeSize(from, text);
    const bytes = decodeBase(from, text, { strict: o.bool("strict", false), ...altOpts(from, o, "from") });
    const out0 = encodeBase(to, bytes, {
      padding: o.bool("padding", true),
      upper: o.bool("upper", to === "base16" || to === "base32" || to === "base32hex" ? true : false),
      version: o.int("version", 0, 0, 255),
      delimiters: o.bool("delimiters", false),
      ...altOpts(to, o, "to"),
    });
    const wrap = o.int("wrap", 0, 0, 1000);
    const out = wrap ? wrapLines(out0, wrap) : out0;
    return textOut(out, `${to}.txt`, {
      from: BASE_TITLES[from][0],
      to: BASE_TITLES[to][0],
      bytes: bytes.length,
      inputChars: text.length,
      outputChars: out0.length,
    });
  },
);

// ---- Validator ----------------------------------------------------------------------------------------------------------
/** Characters that may legally appear for an encoding (for precise error positions). */
function allowedChars(name: BaseName, alphabet: string | undefined, strict: boolean): string {
  const both = (a: string): string => a + a.toLowerCase() + a.toUpperCase();
  switch (name) {
    case "base16":
      return both("0123456789ABCDEF");
    case "base32":
    case "base32hex":
      return both(ALPHABETS[name]) + "=";
    case "base36":
      return both(ALPHABETS.base36);
    case "base45":
      return ALPHABETS.base45;
    case "base58":
    case "base58check":
      return (ALPHABETS.base58 as Record<string, string>)[alphabet ?? "bitcoin"] ?? ALPHABETS.base58.bitcoin;
    case "base62":
      return alphabet === "lettersFirst" ? ALPHABETS.base62.lettersFirst : ALPHABETS.base62.digitsFirst;
    case "base64":
      return ALPHABETS.base64 + "=" + (strict ? "" : "-_");
    case "base64url":
      return ALPHABETS.base64url + "=" + (strict ? "" : "+/");
    case "base85":
      return alphabet === "ascii" ? Array.from({ length: 85 }, (_, i) => String.fromCharCode(33 + i)).join("") : ALPHABETS.base85;
    case "ascii85":
      return Array.from({ length: 85 }, (_, i) => String.fromCharCode(33 + i)).join("") + "z";
    case "z85":
      return ALPHABETS.z85;
    case "base91":
      return ALPHABETS.base91;
  }
}

function firstBadChar(name: BaseName, text: string, alphabet: string | undefined, strict: boolean): { pos: number; ch: string } | null {
  let start = 0;
  let end = text.length;
  if (name === "ascii85") {
    const t = text.trim();
    start = text.indexOf(t);
    if (t.startsWith("<~")) start += 2;
    end = start + t.length - (t.startsWith("<~") ? 2 : 0);
    if (t.endsWith("~>")) end -= 2;
  }
  const allowed = new Set(allowedChars(name, alphabet, strict));
  for (let i = start; i < end; i++) {
    const ch = text[i];
    if (allowed.has(ch)) continue;
    if (!strict && /\s/.test(ch)) continue;
    return { pos: i + 1, ch };
  }
  return null;
}

const validator = textTool(
  {
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ Base Encoding",
    desc: [
      "Checks text against one chosen Base encoding and reports validity, the first bad character with its position, the reason and the decoded size.",
      "ពិនិត្យអត្ថបទតាម Base encoding មួយដែលបានជ្រើស ហើយរាយការណ៍ភាពត្រឹមត្រូវ តួអក្សរខុសដំបូងជាមួយទីតាំង មូលហេតុ និងទំហំបន្ទាប់ពីឌីកូដ។",
    ],
    use: [
      "Use it to confirm a value really is Base64, Base32, Base58Check and so on and to find where it breaks. To guess an unknown encoding use the detector.",
      "ប្រើដើម្បីបញ្ជាក់ថាតម្លៃពិតជា Base64, Base32, Base58Check ជាដើម និងរកកន្លែងដែលខូច។ ដើម្បីទាយ encoding មិនស្គាល់ សូមប្រើ detector។",
    ],
    options: [
      sel("encoding", BASE_NAMES, "base64", ["Encoding to validate against.", "encoding ដែលត្រូវផ្ទៀងផ្ទាត់។"]),
      bool("strict", true, D.strict),
      str("alphabet", "", [
        "Alphabet variant to validate against (Base58: bitcoin, flickr, ripple; Base62: digitsfirst, lettersfirst; Base85: rfc1924, ascii). Empty = default.",
        "ប្រភេទអក្ខរក្រមដែលត្រូវផ្ទៀងផ្ទាត់ (Base58៖ bitcoin, flickr, ripple; Base62៖ digitsfirst, lettersfirst; Base85៖ rfc1924, ascii)។ ទទេ = លំនាំដើម។",
      ]),
      bool("padding", true, D.padding),
    ],
    samples: [
      { input: "SGVsbG8sIFdvcmxkIQ==" },
      { input: "SGVsbG8sIFdvcmxkIQ=", options: { encoding: "base64", strict: true, padding: true } },
    ],
  },
  (text, o) => {
    const name = o.choice("encoding", BASE_NAMES, "base64");
    checkDecodeSize(name, text);
    const strict = o.bool("strict", true);
    const alphabet = alphabetKey(name, o.str("alphabet", "") ?? "");
    const bo: BaseOpts = { alphabet, padding: o.bool("padding", true) };
    const res = validateBase(name, text, { ...bo, strict });
    const lenient = res.ok || !strict ? res : validateBase(name, text, { ...bo, strict: false });
    const bad = res.ok ? null : firstBadChar(name, text, alphabet, strict);
    const out: Record<string, unknown> = {
      valid: res.ok,
      encoding: BASE_TITLES[name][0],
      mode: strict ? "strict" : "lenient",
      inputChars: text.length,
      decodedBytes: res.ok ? (res.bytes ?? 0) : null,
      errorPosition: bad ? bad.pos : null,
      errorCharacter: bad ? bad.ch : null,
      errorReason: res.ok ? null : (res.reason ?? "invalid"),
      validWhenLenient: res.ok ? null : !!lenient.ok,
    };
    if (name === "base58check" && !res.ok) {
      try {
        const r = parseBase58Check(text, { alphabet });
        out.version = r.version;
        out.checksumValid = r.checksumValid;
      } catch {
        /* the reason above already explains */
      }
    }
    return out;
  },
);

BASE_TOOLS["base-encoding-detector"] = detector;
BASE_TOOLS["base-encoding-converter"] = converter;
BASE_TOOLS["base-encoding-validator"] = validator;
