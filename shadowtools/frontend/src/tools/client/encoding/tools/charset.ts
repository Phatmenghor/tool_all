/* Character set tools: detector, converter, validator and the nine legacy charset converters. */
import { detectCharset } from "../core/charset-detect";
import { ERR, fail, pick, type Pair } from "../core/errors";
import { CHARSET_IDS, decodeBytes, decodeStrict, encodeText, getCharset, type Charset, type Unmappable } from "../core/legacy-charsets";
import { bool, sel, str, textOut, textTool, type EncOption, type EncTool } from "../core/spec";
import { MODE_OPT, bytesFormatOpt, cpsOf, hexCp, readBytes, separatorOpt, upperOpt, writeBytes } from "./unicode-common";

const BYTES_FMT = ["hex", "binary", "base64", "decimal", "octal"] as const;
const FMT_DESC: Pair = [
  "How the bytes are written or read: hex, binary, Base64, decimal or octal.",
  "របៀបសរសេរ ឬអានបៃ៖ hex, binary, Base64, decimal ឬ octal។",
];
const UNMAP_OPT = (): EncOption =>
  sel("onUnmappable", ["error", "replace", "skip", "numeric"], "error", [
    "Characters the target charset cannot represent: stop with an error, replace, skip them, or write an HTML numeric reference (&#N;).",
    "តួដែលសំណុំតួអក្សរគោលដៅមិនអាចតំណាងបាន៖ បញ្ឈប់ដោយមានកំហុស ជំនួស រំលង ឬសរសេរជាសេចក្តីយោងលេខ HTML (&#N;)។",
  ]);
const REPL_OPT = (): EncOption =>
  str("replacement", "?", [
    "Replacement text used when 'replace' is chosen (must be writable in the target charset).",
    "អត្ថបទជំនួសដែលប្រើពេលជ្រើស 'replace' (ត្រូវតែសរសេរបានក្នុងសំណុំតួអក្សរគោលដៅ)។",
  ]);

const hexPos = (n: number) => `0x${n.toString(16).toUpperCase()}`;

/* ---------- Character Encoding Detector ---------- */

const detector = textTool(
  {
    nameKh: "កម្មវិធីរកសំណុំតួអក្សរ",
    desc: [
      "Ranks the likely character encodings of raw bytes (BOM, UTF-8/16/32 validity, then Shift_JIS, EUC-JP, EUC-KR, GBK, Big5, Windows-1251/1252 and TIS-620 by trial decoding) with a confidence for each.",
      "ចាត់ថ្នាក់សំណុំតួអក្សរដែលអាចជាបៃដើម (BOM, សុពលភាព UTF-8/16/32 បន្ទាប់មក Shift_JIS, EUC-JP, EUC-KR, GBK, Big5, Windows-1251/1252 និង TIS-620 តាមការសាកល្បងឌីកូដ) ជាមួយកម្រិតទំនុកចិត្ត។",
    ],
    use: [
      "Use it when you have bytes of unknown encoding and want a ranked guess. To check one specific charset use Character Encoding Validator; to fix text that is already garbled use Mojibake Repair Tool.",
      "ប្រើនៅពេលមានបៃដែលមិនស្គាល់ការអ៊ិនកូដ ហើយចង់បានការទាយតាមលំដាប់។ ដើម្បីពិនិត្យសំណុំតួអក្សរមួយ សូមប្រើ Character Encoding Validator ហើយដើម្បីជួសជុលអត្ថបទខូចសូមប្រើ Mojibake Repair Tool។",
    ],
    options: [bytesFormatOpt("inputFormat", "hex", FMT_DESC)],
    samples: [
      {
        input:
          "bc f2 cc e5 d6 d0 ce c4 b2 e2 ca d4 ce c4 b1 be a1 a3 ce d2 c3 c7 d5 fd d4 da b2 e2 ca d4 d7 d6 b7 fb b1 e0 c2 eb bc ec b2 e2 a1 a3",
        options: {},
      },
      { input: "w6lsw6k=", options: { inputFormat: "base64" } },
    ],
    limits: [
      "Detection is heuristic, never certain: short samples, ASCII-heavy data and bytes valid in several charsets (for example Windows-1252 versus ISO-8859-1) cannot be told apart reliably. Only the charsets listed in the results are considered.",
      "ការរកឃើញជាការប៉ាន់ស្មាន មិនប្រាកដទេ៖ គំរូខ្លី ទិន្នន័យ ASCII ច្រើន និងបៃដែលត្រឹមត្រូវក្នុងសំណុំតួអក្សរច្រើន (ឧ. Windows-1252 និង ISO-8859-1) មិនអាចញែកចេញបានដោយជឿជាក់ទេ។ មានតែសំណុំតួអក្សរក្នុងលទ្ធផលទេដែលត្រូវបានពិចារណា។",
    ],
  },
  (text, o) => {
    const bytes = readBytes(text, o.choice("inputFormat", BYTES_FMT, "hex"));
    if (!bytes.length) fail("EMPTY_INPUT", ERR.empty);
    const d = detectCharset(bytes);
    const valid = d.candidates.filter((c) => c.status === "valid");
    return {
      best: valid[0]?.encoding ?? "unknown",
      confidence: valid[0]?.confidence ?? 0,
      bytes: d.bytes,
      nonAsciiBytes: d.nonAsciiBytes,
      asciiOnly: d.asciiOnly,
      byteOrderMark: d.bom ?? "none",
      note: pick([
        "Heuristic result: confidences compare candidates and are not probabilities. Confirm with the source or the file's declared charset.",
        "លទ្ធផលនេះជាការប៉ាន់ស្មាន។ ពិន្ទុទំនុកចិត្តប្រើសម្រាប់ប្រៀបធៀបសំណុំតួអក្សរដែលអាចត្រូវគ្នា មិនមែនជាប្រូបាប៊ីលីតេទេ។ សូមផ្ទៀងផ្ទាត់ជាមួយប្រភព ឬសំណុំតួអក្សរដែលបានបញ្ជាក់ក្នុងឯកសារ។",
      ]),
      candidates: d.candidates.map((c, i) => ({ rank: i + 1, ...c })),
    };
  },
);

/* ---------- Character Encoding Converter ---------- */

function bytesFromSource(text: string, source: string, fmt: string, strict: boolean): { text: string; sourceBytes: number } {
  if (source === "text") return { text, sourceBytes: 0 };
  const cs = getCharset(source);
  const bytes = readBytes(text, fmt);
  if (strict) return { text: decodeStrict(cs, bytes), sourceBytes: bytes.length };
  return { text: decodeBytes(cs, bytes).text, sourceBytes: bytes.length };
}

const SOURCES = ["text", ...CHARSET_IDS] as const;

const converter = textTool(
  {
    nameKh: "កម្មវិធីបម្លែងសំណុំតួអក្សរ",
    desc: [
      "Converts between any two supported character sets: decode bytes from a source charset, then encode to a target charset, with control over characters the target cannot hold.",
      "បម្លែងរវាងសំណុំតួអក្សរដែលគាំទ្រពីរណាមួយ៖ ឌីកូដបៃពីសំណុំប្រភព បន្ទាប់មកអ៊ិនកូដទៅសំណុំគោលដៅ ដោយគ្រប់គ្រងតួដែលគោលដៅមិនអាចផ្ទុក។",
    ],
    use: [
      "Use it to re-encode data (for example Shift_JIS bytes to UTF-8) or to see how text looks in another charset. For one specific legacy charset with simple text in/out use its dedicated converter such as GBK Converter.",
      "ប្រើដើម្បីអ៊ិនកូដទិន្នន័យឡើងវិញ (ឧ. បៃ Shift_JIS ទៅ UTF-8) ឬមើលអត្ថបទក្នុងសំណុំតួអក្សរផ្សេង។ សម្រាប់សំណុំតួអក្សរចាស់មួយជាក់លាក់ ដែលចូល/ចេញជាអត្ថបទសាមញ្ញ សូមប្រើកម្មវិធីបម្លែងខ្លួនឯង ដូចជា GBK Converter។",
    ],
    options: [
      sel("source", SOURCES, "text", [
        "Where the input comes from: 'text' (already Unicode text) or a charset (the input is bytes in that charset).",
        "ប្រភពទិន្នន័យ៖ 'text' (អត្ថបទ Unicode រួចហើយ) ឬសំណុំតួអក្សរ (ទិន្នន័យជាបៃក្នុងសំណុំនោះ)។",
      ]),
      sel("target", SOURCES, "shift_jis", [
        "What to produce: 'text' (decoded Unicode text) or a charset (bytes in that charset).",
        "អ្វីដែលត្រូវបង្កើត៖ 'text' (អត្ថបទ Unicode ដែលបានឌីកូដ) ឬសំណុំតួអក្សរ (បៃក្នុងសំណុំនោះ)។",
      ]),
      bytesFormatOpt("inputFormat", "hex", [
        "How input bytes are written when the source is a charset.",
        "របៀបសរសេរបៃបញ្ចូលពេលប្រភពជាសំណុំតួអក្សរ។",
      ]),
      bytesFormatOpt("outputFormat", "hex", [
        "How output bytes are written when the target is a charset.",
        "របៀបសរសេរបៃលទ្ធផលពេលគោលដៅជាសំណុំតួអក្សរ។",
      ]),
      separatorOpt(),
      upperOpt(),
      UNMAP_OPT(),
      REPL_OPT(),
      bool("strictDecode", true, [
        "Reject invalid source bytes instead of replacing them with U+FFFD.",
        "បដិសេធបៃប្រភពមិនត្រឹមត្រូវ ជំនួសឱ្យការជំនួសដោយ U+FFFD។",
      ]),
    ],
    samples: [
      { input: "日本語 テスト", options: {} },
      { input: "93 fa 96 7b 8c ea", options: { source: "shift_jis", target: "utf-8", inputFormat: "hex", outputFormat: "base64" } },
    ],
    limits: [
      "Encoding tables are built from the browser's own decoder, so results always agree with what browsers decode. Characters outside a charset follow the chosen policy. Big5 HKSCS extension characters, Shift_JIS NEC-selected IBM extensions and CP949-only syllables beyond the decoder tables cannot be produced; UTF-16/32 here are the explicit-endian forms without BOM.",
      "តារាងអ៊ិនកូដសាងសង់ពីឌីកូដឌឺរបស់កម្មវិធីរុករក ដូច្នេះលទ្ធផលស្របតាមអ្វីដែលកម្មវិធីរុករកឌីកូដ។ តួក្រៅសំណុំតួអក្សរធ្វើតាមគោលការណ៍ដែលបានជ្រើស។ តួបន្ថែម Big5 HKSCS និង NEC-selected IBM ក្នុង Shift_JIS មិនអាចបង្កើតបានទេ។ UTF-16/32 នៅទីនេះជាទម្រង់កំណត់លំដាប់បៃ ដោយគ្មាន BOM។",
    ],
  },
  (text, o) => {
    const source = o.choice("source", SOURCES, "text");
    const target = o.choice("target", SOURCES, "shift_jis");
    const src = bytesFromSource(text, source, o.choice("inputFormat", BYTES_FMT, "hex"), o.bool("strictDecode", true));
    if (target === "text") {
      return textOut(src.text, "converted.txt", { sourceBytes: src.sourceBytes, characters: cpsOf(src.text).length });
    }
    const cs = getCharset(target);
    const enc = encodeText(
      cs,
      src.text,
      o.choice("onUnmappable", ["error", "replace", "skip", "numeric"] as const, "error") as Unmappable,
      o.str("replacement", "?") ?? "?",
    );
    const out = writeBytes(enc.bytes, o.choice("outputFormat", BYTES_FMT, "hex"), o);
    return textOut(out, `${cs.id}.txt`, {
      sourceBytes: src.sourceBytes,
      characters: cpsOf(src.text).length,
      bytes: enc.bytes.length,
      target: cs.name,
      unmappableCharacters: enc.unmapped.length,
    });
  },
);

/* ---------- Character Encoding Validator ---------- */

const validator = textTool(
  {
    nameKh: "កម្មវិធីផ្ទៀងផ្ទាត់សំណុំតួអក្សរ",
    desc: [
      "Checks whether bytes are valid in a chosen character set and reports the offset, the surrounding bytes and the reason of the first invalid sequence.",
      "ពិនិត្យថាបៃត្រឹមត្រូវក្នុងសំណុំតួអក្សរដែលបានជ្រើសឬទេ ហើយរាយការណ៍ទីតាំង បៃជុំវិញ និងមូលហេតុនៃលំដាប់មិនត្រឹមត្រូវដំបូង។",
    ],
    use: [
      "Use it to confirm that a file really is UTF-8, Shift_JIS, GBK ... before importing it. If you do not know the charset use Character Encoding Detector.",
      "ប្រើដើម្បីបញ្ជាក់ថាឯកសារពិតជា UTF-8, Shift_JIS, GBK ... មុននាំចូល។ ប្រសិនបើមិនស្គាល់សំណុំតួអក្សរ សូមប្រើ Character Encoding Detector។",
    ],
    options: [
      sel("charset", CHARSET_IDS, "utf-8", ["The character set to check the bytes against.", "សំណុំតួអក្សរដែលត្រូវពិនិត្យបៃ។"]),
      bytesFormatOpt("inputFormat", "hex", FMT_DESC),
      bool("preview", true, ["Include the first characters of the lossy decode.", "រួមបញ្ចូលតួដំបូងនៃការឌីកូដបាត់បង់។"]),
    ],
    samples: [
      { input: "63 61 66 c3 a9", options: {} },
      { input: "63 61 66 e9 20 ff", options: { charset: "windows-1252", preview: false } },
    ],
    limits: [
      "For double-byte charsets the reported offset is the byte at which the decoder rejects the data; the damaged sequence may begin up to three bytes earlier. Bytes that real Windows-1252/1251/1250 and TIS-620 leave unassigned are reported as invalid even though browsers map them to control characters. Only the first problem has an exact offset for those charsets; the total is counted from replacement characters.",
      "សម្រាប់សំណុំតួអក្សរពីរបៃ ទីតាំងដែលរាយការណ៍គឺបៃដែលឌីកូដឌឺបដិសេធ លំដាប់ខូចអាចចាប់ផ្តើមមុនរហូតដល់បីបៃ។ បៃដែល Windows-1252/1251/1250 និង TIS-620 ពិតប្រាកដមិនកំណត់ ត្រូវបានរាយការណ៍ថាមិនត្រឹមត្រូវ ទោះបីកម្មវិធីរុករកផ្គូផ្គងវាទៅតួបញ្ជាក៏ដោយ។",
    ],
  },
  (text, o) => {
    const cs = getCharset(o.choice("charset", CHARSET_IDS, "utf-8"));
    const bytes = readBytes(text, o.choice("inputFormat", BYTES_FMT, "hex"));
    const d = decodeBytes(cs, bytes);
    const first = d.invalid.slice().sort((a, b) => a.offset - b.offset)[0];
    const report: Record<string, unknown> = {
      charset: cs.name,
      valid: d.invalidCount === 0,
      bytes: bytes.length,
      invalidCount: d.invalidCount,
    };
    if (first) {
      report.firstInvalidOffset = first.offset;
      report.firstInvalidOffsetHex = hexPos(first.offset);
      report.reason = first.reason;
      report.bytesAroundIt = Array.from(bytes.subarray(Math.max(0, first.offset - 3), first.offset + 4), (b) => hexCp(b, 2)).join(" ");
      report.problems = d.invalid.slice(0, 50).map((i) => ({ offset: i.offset, length: i.length, reason: i.reason }));
    }
    if (o.bool("preview", true)) report.preview = d.text.slice(0, 200);
    return report;
  },
);

/* ---------- the nine legacy converters ---------- */

interface LegacyMeta {
  nameKh: string;
  desc: Pair;
  use: Pair;
  sample: string;
  sampleHex: string;
  limits: Pair;
}

function legacyConverter(id: string, m: LegacyMeta): EncTool {
  const cs: Charset = getCharset(id);
  return textTool(
    {
      nameKh: m.nameKh,
      desc: m.desc,
      use: m.use,
      options: [
        MODE_OPT,
        bytesFormatOpt("format", "hex", FMT_DESC),
        separatorOpt(),
        upperOpt(),
        UNMAP_OPT(),
        REPL_OPT(),
        bool("strict", true, [
          "Decode only: reject invalid or unassigned bytes instead of replacing them with U+FFFD.",
          "សម្រាប់ decode តែប៉ុណ្ណោះ៖ បដិសេធបៃមិនត្រឹមត្រូវ ឬមិនបានកំណត់ ជំនួសឱ្យការជំនួសដោយ U+FFFD។",
        ]),
      ],
      samples: [
        { input: m.sample, options: {} },
        { input: m.sampleHex, options: { mode: "decode", format: "hex", strict: true } },
      ],
      limits: m.limits,
    },
    (text, o) => {
      const fmt = o.choice("format", BYTES_FMT, "hex");
      if (o.choice("mode", ["encode", "decode"] as const, "encode") === "encode") {
        const r = encodeText(
          cs,
          text,
          o.choice("onUnmappable", ["error", "replace", "skip", "numeric"] as const, "error") as Unmappable,
          o.str("replacement", "?") ?? "?",
        );
        return textOut(writeBytes(r.bytes, fmt, o), `${cs.id}.txt`, {
          characters: cpsOf(text).length,
          bytes: r.bytes.length,
          unmappableCharacters: r.unmapped.length,
          charset: cs.name,
        });
      }
      const bytes = readBytes(text, fmt);
      const s = o.bool("strict", true);
      const out = s ? decodeStrict(cs, bytes) : decodeBytes(cs, bytes).text;
      return textOut(out, "decoded.txt", { bytes: bytes.length, characters: cpsOf(out).length, charset: cs.name });
    },
  );
}

const NOTE_COMMON: Pair = [
  "Encoding uses a table built from the browser's own decoder, so unmappable characters follow the chosen policy.",
  "ការអ៊ិនកូដប្រើតារាងដែលសាងសង់ពីឌីកូដឌឺរបស់កម្មវិធីរុករក ដូច្នេះតួដែលមិនអាចផ្គូផ្គងធ្វើតាមគោលការណ៍ដែលបានជ្រើស។",
];
const lim = (en: string, kh: string): Pair => [`${en} ${NOTE_COMMON[0]}`, `${kh} ${NOTE_COMMON[1]}`];

export const legacyTools: Record<string, EncTool> = {
  "iso-8859-1-converter": legacyConverter("iso-8859-1", {
    nameKh: "កម្មវិធីបម្លែង ISO-8859-1",
    desc: [
      "Converts text to and from true ISO-8859-1 (Latin-1), where every byte 0x00-0xFF is the Unicode code point with the same number.",
      "បម្លែងអត្ថបទទៅ និងពី ISO-8859-1 (Latin-1) ពិតប្រាកដ ដែលបៃ 0x00-0xFF នីមួយៗជាកូដប៉ូយ Unicode ដែលមានលេខដូចគ្នា។",
    ],
    use: [
      "Use it for genuine Latin-1 data. Browsers treat the label iso-8859-1 as Windows-1252, which differs in 0x80-0x9F; this tool does not. For those bytes use Windows-1252 Converter.",
      "ប្រើសម្រាប់ទិន្នន័យ Latin-1 ពិតប្រាកដ។ កម្មវិធីរុករកចាត់ទុក label iso-8859-1 ជា Windows-1252 ដែលខុសត្រង់ 0x80-0x9F ប៉ុន្តែឧបករណ៍នេះមិនធ្វើដូច្នោះទេ។ សម្រាប់បៃទាំងនោះសូមប្រើ Windows-1252 Converter។",
    ],
    sample: "café ñ ü",
    sampleHex: "63 61 66 e9 20 f1 20 fc",
    limits: lim(
      "Only U+0000-U+00FF can be encoded; the Euro sign, curly quotes and everything else are unmappable.",
      "មានតែ U+0000-U+00FF ទេដែលអាចអ៊ិនកូដបាន សញ្ញាអឺរ៉ូ សញ្ញាសម្រង់កោង និងផ្សេងទៀតមិនអាចផ្គូផ្គងបាន។",
    ),
  }),
  "windows-1252-converter": legacyConverter("windows-1252", {
    nameKh: "កម្មវិធីបម្លែង Windows-1252",
    desc: [
      "Converts text to and from Windows-1252, the Western European Windows charset with the Euro sign and curly quotes in 0x80-0x9F.",
      "បម្លែងអត្ថបទទៅ និងពី Windows-1252 ជាសំណុំតួអក្សរ Windows អឺរ៉ុបខាងលិច ដែលមានសញ្ញាអឺរ៉ូ និងសញ្ញាសម្រង់កោងក្នុង 0x80-0x9F។",
    ],
    use: [
      "Use it for legacy Windows documents, CSV exports and HTML served as ISO-8859-1. For strict Latin-1 where 0x80-0x9F are control characters use ISO-8859-1 Converter.",
      "ប្រើសម្រាប់ឯកសារ Windows ចាស់ ការនាំចេញ CSV និង HTML ដែលផ្តល់ជា ISO-8859-1។ សម្រាប់ Latin-1 តឹងរឹង ដែល 0x80-0x9F ជាតួបញ្ជា សូមប្រើ ISO-8859-1 Converter។",
    ],
    sample: "€ “quote” café",
    sampleHex: "80 20 93 71 75 6f 74 65 94 20 63 61 66 e9",
    limits: lim(
      "The five bytes 0x81, 0x8D, 0x8F, 0x90 and 0x9D are unassigned: strict decoding rejects them, even though browsers map them to C1 controls.",
      "បៃទាំងប្រាំ 0x81, 0x8D, 0x8F, 0x90 និង 0x9D មិនត្រូវបានកំណត់ ការឌីកូដតឹងរឹងបដិសេធវា ទោះបីកម្មវិធីរុករកផ្គូផ្គងវាទៅតួបញ្ជា C1។",
    ),
  }),
  "windows-1251-converter": legacyConverter("windows-1251", {
    nameKh: "កម្មវិធីបម្លែង Windows-1251",
    desc: [
      "Converts text to and from Windows-1251, the Windows charset for Russian, Ukrainian, Bulgarian and other Cyrillic languages.",
      "បម្លែងអត្ថបទទៅ និងពី Windows-1251 ជាសំណុំតួអក្សរ Windows សម្រាប់ភាសារុស្ស៊ី អ៊ុយក្រែន ប៊ុលហ្គារី និងភាសា Cyrillic ផ្សេងទៀត។",
    ],
    use: [
      "Use it for old Cyrillic files and databases. For the KOI8-R family or for UTF-8 text misread as Windows-1251 use Character Encoding Converter or Mojibake Repair Tool.",
      "ប្រើសម្រាប់ឯកសារ និងមូលដ្ឋានទិន្នន័យ Cyrillic ចាស់។ សម្រាប់ក្រុម KOI8-R ឬអត្ថបទ UTF-8 ដែលអានខុសជា Windows-1251 សូមប្រើ Character Encoding Converter ឬ Mojibake Repair Tool។",
    ],
    sample: "Привет, мир",
    sampleHex: "cf f0 e8 e2 e5 f2 2c 20 ec e8 f0",
    limits: lim(
      "Byte 0x98 is unassigned and rejected by strict decoding. Latin letters with accents and Khmer, Thai or CJK text cannot be encoded.",
      "បៃ 0x98 មិនត្រូវបានកំណត់ ហើយត្រូវបដិសេធដោយការឌីកូដតឹងរឹង។ អក្សរ Latin ដែលមានសញ្ញា និងអត្ថបទខ្មែរ ថៃ ឬ CJK មិនអាចអ៊ិនកូដបានទេ។",
    ),
  }),
  "shift-jis-converter": legacyConverter("shift_jis", {
    nameKh: "កម្មវិធីបម្លែង Shift JIS",
    desc: [
      "Converts text to and from Shift_JIS, the double-byte Japanese charset used by Windows (Windows-31J) and many legacy systems.",
      "បម្លែងអត្ថបទទៅ និងពី Shift_JIS ជាសំណុំតួអក្សរជប៉ុនពីរបៃ ដែលប្រើដោយ Windows (Windows-31J) និងប្រព័ន្ធចាស់ៗជាច្រើន។",
    ],
    use: [
      "Use it for Japanese files from older software or CSV exports. For the Unix-style Japanese charset use EUC-JP Converter.",
      "ប្រើសម្រាប់ឯកសារជប៉ុនពីកម្មវិធីចាស់ ឬការនាំចេញ CSV។ សម្រាប់សំណុំតួអក្សរជប៉ុនបែប Unix សូមប្រើ EUC-JP Converter។",
    ],
    sample: "日本語 カナ",
    sampleHex: "93 fa 96 7b 8c ea 20 83 4a 83 69",
    limits: lim(
      "This is the browser's (WHATWG, Windows-31J compatible) Shift_JIS. Backslash and tilde keep their ASCII meaning; the yen sign and overline encode to 0x5C and 0x7E for compatibility.",
      "នេះជា Shift_JIS របស់កម្មវិធីរុករក (WHATWG ត្រូវនឹង Windows-31J)។ backslash និង tilde រក្សាអត្ថន័យ ASCII ហើយសញ្ញា yen និង overline អ៊ិនកូដទៅ 0x5C និង 0x7E ដើម្បីភាពត្រូវគ្នា។",
    ),
  }),
  "euc-jp-converter": legacyConverter("euc-jp", {
    nameKh: "កម្មវិធីបម្លែង EUC-JP",
    desc: [
      "Converts text to and from EUC-JP, the Japanese charset used on Unix systems, with JIS X 0208 two-byte and JIS X 0212 three-byte characters.",
      "បម្លែងអត្ថបទទៅ និងពី EUC-JP ជាសំណុំតួអក្សរជប៉ុនដែលប្រើលើប្រព័ន្ធ Unix ជាមួយតួ JIS X 0208 ពីរបៃ និង JIS X 0212 បីបៃ។",
    ],
    use: [
      "Use it for Japanese email, mailing lists and Unix files. For Windows-style Japanese files use Shift JIS Converter.",
      "ប្រើសម្រាប់អ៊ីមែល បញ្ជីអ៊ីមែល និងឯកសារ Unix ជប៉ុន។ សម្រាប់ឯកសារជប៉ុនបែប Windows សូមប្រើ Shift JIS Converter។",
    ],
    sample: "日本語",
    sampleHex: "c6 fc cb dc b8 ec",
    limits: lim(
      "Encodes JIS X 0208 and half-width katakana (8E xx) and the JIS X 0212 three-byte set that the decoder provides.",
      "អ៊ិនកូដ JIS X 0208 កាតាកាណាទទឹងពាក់កណ្តាល (8E xx) និងសំណុំ JIS X 0212 បីបៃដែលឌីកូដឌឺផ្តល់។",
    ),
  }),
  "euc-kr-converter": legacyConverter("euc-kr", {
    nameKh: "កម្មវិធីបម្លែង EUC-KR",
    desc: [
      "Converts text to and from EUC-KR (Unified Hangul Code / CP949 as implemented by browsers) for Korean text.",
      "បម្លែងអត្ថបទទៅ និងពី EUC-KR (Unified Hangul Code / CP949 តាមការអនុវត្តរបស់កម្មវិធីរុករក) សម្រាប់អត្ថបទកូរ៉េ។",
    ],
    use: [
      "Use it for older Korean web pages, databases and text files. For Chinese or Japanese double-byte data use GBK, Big5, Shift JIS or EUC-JP converters.",
      "ប្រើសម្រាប់ទំព័របណ្តាញ មូលដ្ឋានទិន្នន័យ និងឯកសារអត្ថបទកូរ៉េចាស់។ សម្រាប់ទិន្នន័យពីរបៃចិន ឬជប៉ុនសូមប្រើកម្មវិធីបម្លែង GBK, Big5, Shift JIS ឬ EUC-JP។",
    ],
    sample: "한국어",
    sampleHex: "c7 d1 b1 b9 be ee",
    limits: lim(
      "The browser decoder is the extended CP949 (all 11,172 Hangul syllables), a superset of strict KS X 1001 EUC-KR.",
      "ឌីកូដឌឺរបស់កម្មវិធីរុករកគឺ CP949 ពង្រីក (ព្យាង្គ Hangul ទាំង 11,172) ដែលជាសំណុំធំជាង EUC-KR KS X 1001 តឹងរឹង។",
    ),
  }),
  "gbk-converter": legacyConverter("gbk", {
    nameKh: "កម្មវិធីបម្លែង GBK",
    desc: [
      "Converts text to and from GBK, the two-byte Simplified Chinese charset (a subset of GB18030), including the Euro sign at 0x80.",
      "បម្លែងអត្ថបទទៅ និងពី GBK ជាសំណុំតួអក្សរចិនសាមញ្ញពីរបៃ (សំណុំរងនៃ GB18030) រួមទាំងសញ្ញាអឺរ៉ូត្រង់ 0x80។",
    ],
    use: [
      "Use it for Simplified Chinese files and databases that are two-byte only. For text with emoji or rare characters that need four bytes use GB18030 Converter.",
      "ប្រើសម្រាប់ឯកសារ និងមូលដ្ឋានទិន្នន័យចិនសាមញ្ញដែលមានតែពីរបៃ។ សម្រាប់អត្ថបទដែលមាន emoji ឬតួកម្រដែលត្រូវការបួនបៃសូមប្រើ GB18030 Converter។",
    ],
    sample: "中文 测试",
    sampleHex: "d6 d0 ce c4 20 b2 e2 ca d4",
    limits: lim(
      "GBK cannot encode characters that need GB18030 four-byte forms (such as emoji); they are reported as unmappable.",
      "GBK មិនអាចអ៊ិនកូដតួដែលត្រូវការទម្រង់បួនបៃរបស់ GB18030 (ដូច emoji) ទេ ពួកវាត្រូវបានរាយការណ៍ថាមិនអាចផ្គូផ្គងបាន។",
    ),
  }),
  "gb18030-converter": legacyConverter("gb18030", {
    nameKh: "កម្មវិធីបម្លែង GB18030",
    desc: [
      "Converts text to and from GB18030, the Chinese national standard that encodes every Unicode code point with one, two or four bytes.",
      "បម្លែងអត្ថបទទៅ និងពី GB18030 ជាស្តង់ដារជាតិចិនដែលអ៊ិនកូដគ្រប់កូដប៉ូយ Unicode ដោយមួយ ពីរ ឬបួនបៃ។",
    ],
    use: [
      "Use it when Chinese software requires full Unicode coverage (emoji, Khmer, rare ideographs). For plain two-byte Simplified Chinese GBK Converter is enough.",
      "ប្រើនៅពេលកម្មវិធីចិនត្រូវការគ្របដណ្តប់ Unicode ពេញលេញ (emoji ខ្មែរ អក្សរចិនកម្រ)។ សម្រាប់ចិនសាមញ្ញពីរបៃធម្មតា GBK Converter គ្រប់គ្រាន់។",
    ],
    sample: "中文😀 é",
    sampleHex: "d6 d0 ce c4 94 39 fc 36",
    limits: lim(
      "Every Unicode scalar value is encodable. The mapping follows the version of GB18030 that the browser implements, which can differ from GB18030-2022 in a few private-use code points.",
      "គ្រប់តម្លៃ Unicode scalar អាចអ៊ិនកូដបាន។ ការផ្គូផ្គងធ្វើតាមកំណែ GB18030 ដែលកម្មវិធីរុករកអនុវត្ត ដែលអាចខុសពី GB18030-2022 ក្នុងកូដប៉ូយ private-use ខ្លះ។",
    ),
  }),
  "big5-converter": legacyConverter("big5", {
    nameKh: "កម្មវិធីបម្លែង Big5",
    desc: [
      "Converts text to and from Big5, the double-byte Traditional Chinese charset used in Taiwan and Hong Kong, including the HKSCS extension when decoding.",
      "បម្លែងអត្ថបទទៅ និងពី Big5 ជាសំណុំតួអក្សរចិនប្រពៃណីពីរបៃ ដែលប្រើនៅតៃវ៉ាន់ និងហុងកុង រួមទាំងផ្នែកបន្ថែម HKSCS ពេលឌីកូដ។",
    ],
    use: [
      "Use it for Traditional Chinese files. For Simplified Chinese use GBK Converter; for Japanese or Korean use their own converters.",
      "ប្រើសម្រាប់ឯកសារចិនប្រពៃណី។ សម្រាប់ចិនសាមញ្ញសូមប្រើ GBK Converter ហើយសម្រាប់ជប៉ុន ឬកូរ៉េសូមប្រើកម្មវិធីបម្លែងរបស់វា។",
    ],
    sample: "中文 測試",
    sampleHex: "a4 a4 a4 e5 20 b4 fa b8 d5",
    limits: lim(
      "HKSCS characters decode, but only the standard Big5 area (lead bytes 0xA1-0xF9) is used for encoding, as in browsers.",
      "តួ HKSCS ឌីកូដបាន ប៉ុន្តែមានតែតំបន់ Big5 ស្តង់ដារ (បៃចាប់ផ្តើម 0xA1-0xF9) ប៉ុណ្ណោះដែលប្រើសម្រាប់អ៊ិនកូដ ដូចកម្មវិធីរុករក។",
    ),
  }),
  "tis-620-converter": legacyConverter("tis-620", {
    nameKh: "កម្មវិធីបម្លែង TIS-620",
    desc: [
      "Converts text to and from TIS-620, the Thai single-byte charset; bytes 0x80-0xA0 are not assigned (unlike Windows-874).",
      "បម្លែងអត្ថបទទៅ និងពី TIS-620 ជាសំណុំតួអក្សរថៃមួយបៃ ដែលបៃ 0x80-0xA0 មិនត្រូវបានកំណត់ (ខុសពី Windows-874)។",
    ],
    use: [
      "Use it for old Thai web pages, databases and text files. Browsers call this charset windows-874; if the data uses the Euro sign or curly quotes in 0x80-0x9F it is really Windows-874.",
      "ប្រើសម្រាប់ទំព័របណ្តាញ មូលដ្ឋានទិន្នន័យ និងឯកសារអត្ថបទថៃចាស់។ កម្មវិធីរុករកហៅសំណុំនេះថា windows-874 បើទិន្នន័យប្រើសញ្ញាអឺរ៉ូ ឬសញ្ញាសម្រង់កោងក្នុង 0x80-0x9F នោះវាពិតជា Windows-874។",
    ],
    sample: "สวัสดี",
    sampleHex: "ca c7 d1 ca b4 d5",
    limits: lim(
      "Decoding uses the browser's windows-874 table but strict mode rejects 0x80-0xA0 and the unassigned bytes 0xDB-0xDE and 0xFC-0xFF, which real TIS-620 does not define. Turn strict off to read Windows-874 data.",
      "ការឌីកូដប្រើតារាង windows-874 របស់កម្មវិធីរុករក ប៉ុន្តែរបៀបតឹងរឹងបដិសេធ 0x80-0xA0 និងបៃ 0xDB-0xDE និង 0xFC-0xFF ដែល TIS-620 ពិតមិនកំណត់។ បិទ strict ដើម្បីអានទិន្នន័យ Windows-874។",
    ),
  }),
};

export const charsetCoreTools: Record<string, EncTool> = {
  "character-encoding-detector": detector,
  "character-encoding-converter": converter,
  "character-encoding-validator": validator,
  ...legacyTools,
};
