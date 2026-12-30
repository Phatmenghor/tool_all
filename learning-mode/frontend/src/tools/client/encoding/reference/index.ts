/* The 25 reference tools of "Learning & References": typed, searchable tables in English and Khmer. */
import { isKhmer, type Pair } from "../core/errors";
import { formTool, num, sel, str, type EncTool } from "../core/spec";
import { baseSections, base64Sections, base64UrlSections, generalSections, vsSections } from "./data-codec";
import { asciiSections, binarySections, bomSections, endianSections, hexSections, numberBaseSections, octalSections } from "./data-numbers";
import { charsetSections, unicodeSections, utf16Sections, utf32Sections, utf8Sections } from "./data-unicode";
import {
  compressionSections,
  dataUriSections,
  htmlSections,
  jwtSections,
  mimeSections,
  securitySections,
  urlSections,
  xmlSections,
} from "./data-web";
import type { Entry, Section } from "./data";
import { KH_NOTES, KH_TERMS } from "./kh-terms";

const BYTE_NOTE = /^UTF-8 byte (0x[0-9A-F]+)$/;

const D = (en: string, kh: string): Pair => [en, kh];

interface RefMeta {
  nameKh: string;
  desc: Pair;
  use: Pair;
  sections: Section[];
  /** Advanced sample: a search term (and optional section) shown in the docs. */
  sample: { search: string; section?: string };
  limits?: Pair;
}

const LIMITS_DEFAULT = D(
  "A reference built into the page: it works offline and sends nothing anywhere. It lists at most `limit` matches (200 by default); narrow the search to see the rest. Facts follow the cited standards, check the standard for legal or security-critical decisions.",
  "ឯកសារយោងដែលបង្កប់ក្នុងទំព័រ៖ ដំណើរការដោយគ្មានអ៊ីនធឺណិត ហើយមិនផ្ញើអ្វីទៅកន្លែងណាទេ។ វារាយការផ្គូផ្គងច្រើនបំផុត `limit` (លំនាំដើម 200) សូមបង្រួមការស្វែងរកដើម្បីមើលផ្សេងទៀត។ ការពិតតាមស្តង់ដារដែលបានដកស្រង់ សូមពិនិត្យស្តង់ដារសម្រាប់ការសម្រេចចិត្តផ្លូវច្បាប់ ឬសុវត្ថិភាព។",
);

export function referenceTool(m: RefMeta): EncTool {
  const total = m.sections.reduce((n, s) => n + s.entries.length, 0);
  const ids = m.sections.map((s) => s.id);
  return formTool(
    {
      nameKh: m.nameKh,
      desc: m.desc,
      use: m.use,
      limits: m.limits ?? LIMITS_DEFAULT,
      options: [
        {
          ...str("search", ""),
          desc: D(
            "Filter entries by any word, symbol or code (searches the term, both languages, the example and the notes).",
            "ត្រងធាតុតាមពាក្យ និមិត្តសញ្ញា ឬកូដណាមួយ (ស្វែងរកក្នុងពាក្យ ភាសាទាំងពីរ ឧទាហរណ៍ និងកំណត់ចំណាំ)។",
          ),
        },
        {
          ...sel("section", ["all", ...ids], "all"),
          desc: D(`Show one section only: ${ids.join(", ")}.`, `បង្ហាញតែផ្នែកមួយ៖ ${ids.join(", ")}។`),
        },
        {
          ...sel("locale", ["auto", "en", "kh"], "auto"),
          desc: D("Language of the descriptions: auto follows the page language.", "ភាសានៃការពិពណ៌នា៖ auto តាមភាសាទំព័រ។"),
        },
        { ...num("limit", 200, 1, 1000), desc: D("Maximum number of matches returned.", "ចំនួនលទ្ធផលផ្គូផ្គងអតិបរមាដែលត្រឡប់មកវិញ។") },
      ],
      samples: [{ options: {} }, { options: { search: m.sample.search, section: m.sample.section ?? "all", locale: "kh", limit: 20 } }],
      ui: { outputLanguage: "json" },
    },
    (o) => {
      const choice = o.choice("locale", ["auto", "en", "kh"], "auto");
      const kh = choice === "kh" || (choice === "auto" && isKhmer());
      // Headings and notes follow the page language only, so the documented locale=kh examples stay as published.
      const km = kh && isKhmer();
      const section = o.choice("section", ["all", ...ids], "all");
      const limit = o.int("limit", 200, 1, 1000);
      const q = (o.str("search", "") ?? "").trim().toLowerCase();
      const hit = (x: Entry) => !q || [x.term, x.en, x.kh, x.example, x.extra].some((f) => f.toLowerCase().includes(q));
      const all = m.sections
        .filter((s) => section === "all" || s.id === section)
        .flatMap((s) => s.entries.filter(hit).map((x) => ({ s, x })));
      return {
        locale: kh ? "kh" : "en",
        totalEntries: total,
        matchCount: all.length,
        shown: Math.min(all.length, limit),
        sections: m.sections.map((s) => ({ id: s.id, title: kh ? s.title[1] : s.title[0], entries: s.entries.length })),
        matches: all.slice(0, limit).map(({ s, x }) => ({
          section: s.id,
          term: km ? (KH_TERMS[x.term] ?? x.term) : x.term,
          description: kh ? x.kh || x.en : x.en,
          example: km ? (KH_NOTES[x.example] ?? x.example) : x.example,
          notes: km ? (KH_NOTES[x.extra] ?? x.extra.replace(BYTE_NOTE, "បៃ UTF-8 $1")) : x.extra,
        })),
      };
    },
  );
}

export const REFERENCE_TOOLS: Record<string, EncTool> = {
  "encoding-and-decoding-reference": referenceTool({
    nameKh: "ឯកសារយោងការអ៊ិនកូដ និងការឌីកូដ",
    desc: D(
      "Glossary of encoding terms, a guide to which encoding fits which job, and a map of the tool families in this category.",
      "វចនានុក្រមពាក្យអ៊ិនកូដ ការណែនាំថាការអ៊ិនកូដណាសមនឹងការងារណា និងផែនទីគ្រួសារឧបករណ៍ក្នុងប្រភេទនេះ។",
    ),
    use: D(
      "Start here when a term or format is new to you. For a specific topic open its own reference (Base64, UTF-8, URL ...).",
      "ចាប់ផ្ដើមនៅទីនេះពេលពាក្យ ឬទម្រង់មួយថ្មីសម្រាប់អ្នក។ សម្រាប់ប្រធានបទជាក់លាក់ សូមបើកឯកសារយោងផ្ទាល់របស់វា (Base64, UTF-8, URL ...)។",
    ),
    sections: generalSections,
    sample: { search: "padding" },
  }),
  "base-encoding-reference": referenceTool({
    nameKh: "ឯកសារយោងការអ៊ិនកូដ Base",
    desc: D(
      "All 14 Base encodings (16 to 91, Base58Check, Ascii85, Z85) with alphabet, bits per character, padding, specification and a computed example.",
      "ការអ៊ិនកូដ Base ទាំង 14 (16 ដល់ 91, Base58Check, Ascii85, Z85) ជាមួយអក្សរ ប៊ីតក្នុងមួយតួអក្សរ padding ស្តង់ដារ និងឧទាហរណ៍ដែលគណនា។",
    ),
    use: D(
      "Use it to compare the Base family. For the details and test vectors of the two most common ones open the Base64 and Base64URL references.",
      "ប្រើដើម្បីប្រៀបធៀបគ្រួសារ Base។ សម្រាប់ព័ត៌មានលម្អិត និងវ៉ិចទ័រតេស្តនៃពីរដែលទូទៅបំផុត សូមបើកឯកសារយោង Base64 និង Base64URL។",
    ),
    sections: baseSections,
    sample: { search: "RFC", section: "encodings" },
  }),
  "base64-reference": referenceTool({
    nameKh: "ឯកសារយោង Base64",
    desc: D(
      "Base64 rules (alphabet, grouping, padding, line length, canonical form), the RFC 4648 test vectors and the full 64-symbol index table.",
      "ច្បាប់ Base64 (អក្សរ ការដាក់ជាក្រុម padding ប្រវែងបន្ទាត់ ទម្រង់ស្តង់ដារ) វ៉ិចទ័រតេស្ត RFC 4648 និងតារាងលេខរៀងនិមិត្តសញ្ញាទាំង 64។",
    ),
    use: D(
      "Use it when you need the exact Base64 rule or a test vector. For the URL-safe variant open the Base64URL Reference.",
      "ប្រើពេលអ្នកត្រូវការច្បាប់ Base64 ពិតប្រាកដ ឬវ៉ិចទ័រតេស្ត។ សម្រាប់ទម្រង់សុវត្ថិភាព URL សូមបើកឯកសារយោង Base64URL។",
    ),
    sections: base64Sections,
    sample: { search: "Zg", section: "vectors" },
  }),
  "base64url-reference": referenceTool({
    nameKh: "ឯកសារយោង Base64URL",
    desc: D(
      "Base64URL (RFC 4648 section 5): the - and _ alphabet, padding rules, conversion from Base64, JWT use and computed differences.",
      "Base64URL (RFC 4648 ផ្នែក 5)៖ អក្សរ - និង _ ច្បាប់ padding ការបម្លែងពី Base64 ការប្រើក្នុង JWT និងភាពខុសគ្នាដែលគណនា។",
    ),
    use: D(
      "Use it for tokens, IDs and file names. For plain Base64 open the Base64 Reference.",
      "ប្រើសម្រាប់ token ID និងឈ្មោះឯកសារ។ សម្រាប់ Base64 ធម្មតា សូមបើកឯកសារយោង Base64។",
    ),
    sections: base64UrlSections,
    sample: { search: "padding" },
  }),
  "ascii-reference": referenceTool({
    nameKh: "ឯកសារយោង ASCII",
    desc: D(
      "The full ASCII table: 33 control characters with names, 95 printable characters with decimal, hex, octal and binary, and handy patterns.",
      "តារាង ASCII ពេញលេញ៖ តួអក្សរគ្រប់គ្រង 33 ជាមួយឈ្មោះ តួអក្សរបោះពុម្ពបាន 95 ជាមួយទសភាគ hex octal និង binary និងលំនាំងាយប្រើ។",
    ),
    use: D(
      "Use it to look up a character code. For code points beyond 127 use the Unicode Reference.",
      "ប្រើដើម្បីរកកូដតួអក្សរ។ សម្រាប់ code point លើស 127 សូមប្រើឯកសារយោង Unicode។",
    ),
    sections: asciiSections,
    sample: { search: "line", section: "control" },
  }),
  "unicode-reference": referenceTool({
    nameKh: "ឯកសារយោង Unicode",
    desc: D(
      "Unicode concepts, Khmer in Unicode, the 17 planes, the 30 general categories and over 100 important blocks with their code point ranges.",
      "គោលគំនិត Unicode ភាសាខ្មែរក្នុង Unicode plane ទាំង 17 ប្រភេទទូទៅទាំង 30 និងប្លុកសំខាន់ៗជាង 100 ជាមួយជួរ code point របស់វា។",
    ),
    use: D(
      "Use it to find which block a character is in or what a concept means. For the byte forms open the UTF-8, UTF-16 and UTF-32 references.",
      "ប្រើដើម្បីរកថាតួអក្សរនៅក្នុងប្លុកណា ឬគោលគំនិតមួយមានន័យអ្វី។ សម្រាប់ទម្រង់បៃ សូមបើកឯកសារយោង UTF-8, UTF-16 និង UTF-32។",
    ),
    sections: unicodeSections,
    sample: { search: "Khmer", section: "blocks" },
  }),
  "utf-8-reference": referenceTool({
    nameKh: "ឯកសារយោង UTF-8",
    desc: D(
      "UTF-8 encoding rules with bit patterns, 13 worked examples computed from code points, and the invalid sequences decoders must reject.",
      "ច្បាប់អ៊ិនកូដ UTF-8 ជាមួយលំនាំប៊ីត ឧទាហរណ៍លម្អិត 13 ដែលគណនាពី code point និងលំដាប់មិនត្រឹមត្រូវដែល decoder ត្រូវបដិសេធ។",
    ),
    use: D(
      "Use it to read or hand-check UTF-8 bytes. To validate real bytes use the UTF-8 Validator.",
      "ប្រើដើម្បីអាន ឬពិនិត្យបៃ UTF-8 ដោយដៃ។ ដើម្បីផ្ទៀងផ្ទាត់បៃពិត សូមប្រើឧបករណ៍ផ្ទៀងផ្ទាត់ UTF-8។",
    ),
    sections: utf8Sections,
    sample: { search: "E1 9E", section: "examples" },
  }),
  "utf-16-reference": referenceTool({
    nameKh: "ឯកសារយោង UTF-16",
    desc: D(
      "UTF-16 rules: BMP units, surrogate pair formulas, byte order and worked examples with UTF-16BE and UTF-16LE bytes.",
      "ច្បាប់ UTF-16៖ ឯកតា BMP រូបមន្តគូ surrogate លំដាប់បៃ និងឧទាហរណ៍លម្អិតជាមួយបៃ UTF-16BE និង UTF-16LE។",
    ),
    use: D(
      "Use it for surrogate math and JavaScript string length questions. For other forms see the UTF-8 and UTF-32 references.",
      "ប្រើសម្រាប់គណិតវិទ្យា surrogate និងសំណួរប្រវែងខ្សែ JavaScript។ សម្រាប់ទម្រង់ផ្សេង សូមមើលឯកសារយោង UTF-8 និង UTF-32។",
    ),
    sections: utf16Sections,
    sample: { search: "surrogate" },
  }),
  "utf-32-reference": referenceTool({
    nameKh: "ឯកសារយោង UTF-32",
    desc: D(
      "UTF-32: fixed 4-byte code units, valid ranges, byte order marks, size cost and BE/LE examples.",
      "UTF-32៖ ឯកតាកូដថេរ 4 បៃ ជួរត្រឹមត្រូវ byte order mark តម្លៃទំហំ និងឧទាហរណ៍ BE/LE។",
    ),
    use: D(
      "Use it when you meet 4-byte text (wchar_t, Python internals). For the common web forms see UTF-8 and UTF-16.",
      "ប្រើពេលជួបអត្ថបទ 4 បៃ (wchar_t, Python ខាងក្នុង)។ សម្រាប់ទម្រង់វ៉ិបទូទៅ សូមមើល UTF-8 និង UTF-16។",
    ),
    sections: utf32Sections,
    sample: { search: "BOM" },
  }),
  "binary-number-reference": referenceTool({
    nameKh: "ឯកសារយោងលេខ Binary",
    desc: D(
      "Binary numbers: bits and bytes, positional value, conversions, two's complement ranges, powers of two and a 0-255 table.",
      "លេខ binary៖ ប៊ីត និងបៃ តម្លៃតាមទីតាំង ការបម្លែង ជួរ two's complement ស្វ័យគុណនៃ 2 និងតារាង 0-255។",
    ),
    use: D(
      "Use it to learn or check binary arithmetic. For converting actual values use the Binary to Decimal and Number Base Converter tools.",
      "ប្រើដើម្បីរៀន ឬពិនិត្យនព្វន្ធ binary។ សម្រាប់បម្លែងតម្លៃពិត សូមប្រើឧបករណ៍ Binary to Decimal និង Number Base Converter។",
    ),
    sections: binarySections,
    sample: { search: "complement" },
  }),
  "hexadecimal-reference": referenceTool({
    nameKh: "ឯកសារយោង Hexadecimal",
    desc: D(
      "Hexadecimal digits, prefixes, conversion rules, colours, hash lengths and a 0-255 table with binary, octal and ASCII.",
      "ខ្ទង់ hexadecimal prefix ច្បាប់បម្លែង ពណ៌ ប្រវែង hash និងតារាង 0-255 ជាមួយ binary octal និង ASCII។",
    ),
    use: D(
      "Use it to read hex dumps, colours and byte values. For conversion tools see Hexadecimal to Decimal and Text to Hexadecimal.",
      "ប្រើដើម្បីអាន hex dump ពណ៌ និងតម្លៃបៃ។ សម្រាប់ឧបករណ៍បម្លែង សូមមើល Hexadecimal to Decimal និង Text to Hexadecimal។",
    ),
    sections: hexSections,
    sample: { search: "hash" },
  }),
  "octal-number-reference": referenceTool({
    nameKh: "ឯកសារយោងលេខ Octal",
    desc: D(
      "Octal numbers: digits and prefixes, Unix permission modes, escape sequences, conversion steps and a 0-255 table.",
      "លេខ octal៖ ខ្ទង់ និង prefix របៀបសិទ្ធិ Unix លំដាប់ escape ជំហានបម្លែង និងតារាង 0-255។",
    ),
    use: D(
      "Use it for chmod modes and legacy octal escapes. For arbitrary bases open the Number Base Conversion Reference.",
      "ប្រើសម្រាប់របៀប chmod និង escape octal ចាស់។ សម្រាប់មូលដ្ឋានណាមួយ សូមបើកឯកសារយោងការបម្លែងមូលដ្ឋានលេខ។",
    ),
    sections: octalSections,
    sample: { search: "chmod" },
  }),
  "number-base-conversion-reference": referenceTool({
    nameKh: "ឯកសារយោងការបម្លែងមូលដ្ឋានលេខ",
    desc: D(
      "Algorithms for converting between bases (division, Horner, bit grouping, fractions, negatives, BigInt), digit alphabets and a table of common values.",
      "ក្បួនដោះស្រាយសម្រាប់បម្លែងរវាងមូលដ្ឋាន (ចែក Horner ការដាក់ប៊ីតជាក្រុម ប្រភាគ អវិជ្ជមាន BigInt) អក្សរខ្ទង់ និងតារាងតម្លៃទូទៅ។",
    ),
    use: D(
      "Use it to understand or verify a conversion by hand. The converters themselves are the Number Base Converter and Custom Radix tools.",
      "ប្រើដើម្បីយល់ ឬផ្ទៀងផ្ទាត់ការបម្លែងដោយដៃ។ ឧបករណ៍បម្លែងខ្លួនឯងគឺ Number Base Converter និង Custom Radix។",
    ),
    sections: numberBaseSections,
    sample: { search: "Horner" },
  }),
  "url-encoding-reference": referenceTool({
    nameKh: "ឯកសារយោងការអ៊ិនកូដ URL",
    desc: D(
      "RFC 3986 reserved and unreserved characters, encodeURI vs encodeURIComponent vs form encoding (computed per character) and non-ASCII examples.",
      "តួអក្សរ reserved និង unreserved តាម RFC 3986 encodeURI ធៀប encodeURIComponent ធៀប form encoding (គណនាតាមតួអក្សរ) និងឧទាហរណ៍មិនមែន ASCII។",
    ),
    use: D(
      "Use it to decide which character needs %XX in which URL part. To encode real text use the URL Encoder / Decoder.",
      "ប្រើដើម្បីសម្រេចថាតួអក្សរណាត្រូវការ %XX ក្នុងផ្នែក URL ណា។ ដើម្បីអ៊ិនកូដអត្ថបទពិត សូមប្រើ URL Encoder / Decoder។",
    ),
    sections: urlSections,
    sample: { search: "space", section: "behaviour" },
  }),
  "html-entity-reference": referenceTool({
    nameKh: "ឯកសារយោង HTML Entity",
    desc: D(
      "HTML entities: syntax rules, the five predefined ones, all 252 HTML 4 named entities with code point and description, and common HTML5 additions.",
      "HTML entity៖ ច្បាប់វាក្យសម្ពន្ធ ប្រាំដែលបានកំណត់ជាមុន entity មានឈ្មោះ HTML 4 ទាំង 252 ជាមួយ code point និងការពិពណ៌នា និងរបស់បន្ថែម HTML5 ទូទៅ។",
    ),
    use: D(
      "Use it to look up an entity name, code point or description. To convert text use the HTML Entity Encoder / Decoder.",
      "ប្រើដើម្បីរកឈ្មោះ entity code point ឬការពិពណ៌នា។ ដើម្បីបម្លែងអត្ថបទ សូមប្រើ HTML Entity Encoder / Decoder។",
    ),
    sections: htmlSections,
    sample: { search: "arrow", section: "html4" },
  }),
  "xml-entity-reference": referenceTool({
    nameKh: "ឯកសារយោង XML Entity",
    desc: D(
      "XML entities: the five predefined ones, numeric references, legal characters in XML 1.0 and 1.1, escaping per context, CDATA and DTD entity risks.",
      "XML entity៖ ប្រាំដែលបានកំណត់ជាមុន ការយោងលេខ តួអក្សរត្រឹមត្រូវក្នុង XML 1.0 និង 1.1 ការ escape តាមបរិបទ CDATA និងហានិភ័យ entity DTD។",
    ),
    use: D(
      "Use it when an XML document fails to parse or when writing XML by hand. HTML-specific names are in the HTML Entity Reference.",
      "ប្រើពេលឯកសារ XML មិនអាច parse ឬពេលសរសេរ XML ដោយដៃ។ ឈ្មោះដែលជាក់លាក់ HTML នៅក្នុងឯកសារយោង HTML Entity។",
    ),
    sections: xmlSections,
    sample: { search: "CDATA", section: "rules" },
  }),
  "character-encoding-reference": referenceTool({
    nameKh: "ឯកសារយោងការអ៊ិនកូដតួអក្សរ",
    desc: D(
      "Legacy and Unicode character encodings (ISO-8859, Windows-125x, KOI8, Shift_JIS, EUC, GBK, GB18030, Big5, TIS-620) with bytes per character and WHATWG label notes.",
      "ការអ៊ិនកូដតួអក្សរចាស់ និង Unicode (ISO-8859, Windows-125x, KOI8, Shift_JIS, EUC, GBK, GB18030, Big5, TIS-620) ជាមួយបៃក្នុងមួយតួអក្សរ និងកំណត់ចំណាំស្លាក WHATWG។",
    ),
    use: D(
      "Use it to pick or identify a charset for old files. To convert between them use the Character Encoding Converter.",
      "ប្រើដើម្បីជ្រើស ឬកំណត់អត្តសញ្ញាណ charset សម្រាប់ឯកសារចាស់។ ដើម្បីបម្លែងរវាងពួកវា សូមប្រើ Character Encoding Converter។",
    ),
    sections: charsetSections,
    sample: { search: "Shift_JIS" },
  }),
  "mime-encoding-reference": referenceTool({
    nameKh: "ឯកសារយោងការអ៊ិនកូដ MIME",
    desc: D(
      "MIME transfer encodings (7bit, 8bit, binary, Quoted-Printable, Base64), RFC 2047 encoded words, RFC 5987 parameters and multipart structure with computed examples.",
      "ការអ៊ិនកូដផ្ទេរ MIME (7bit, 8bit, binary, Quoted-Printable, Base64) encoded word តាម RFC 2047 ប៉ារ៉ាម៉ែត្រ RFC 5987 និងរចនាសម្ព័ន្ធ multipart ជាមួយឧទាហរណ៍ដែលគណនា។",
    ),
    use: D(
      "Use it to read email and HTTP headers or attachments. To encode or decode use the MIME, Quoted-Printable and RFC 2047 tools.",
      "ប្រើដើម្បីអាន header អ៊ីមែល និង HTTP ឬឯកសារភ្ជាប់។ ដើម្បីអ៊ិនកូដ ឬឌីកូដ សូមប្រើឧបករណ៍ MIME, Quoted-Printable និង RFC 2047។",
    ),
    sections: mimeSections,
    sample: { search: "encoded-word", section: "headers" },
  }),
  "data-uri-reference": referenceTool({
    nameKh: "ឯកសារយោង Data URI",
    desc: D(
      "The RFC 2397 data: URI syntax with computed text, Khmer, SVG and GIF examples, plus size, CSP and security notes.",
      "វាក្យសម្ពន្ធ data: URI តាម RFC 2397 ជាមួយឧទាហរណ៍អត្ថបទ ខ្មែរ SVG និង GIF ដែលគណនា ព្រមទាំងកំណត់ចំណាំអំពីទំហំ CSP និងសុវត្ថិភាព។",
    ),
    use: D(
      "Use it to write or debug a data URI. To build one from a file or SVG use the File to Data URI and SVG to Data URI tools.",
      "ប្រើដើម្បីសរសេរ ឬដោះស្រាយ data URI។ ដើម្បីបង្កើតពីឯកសារ ឬ SVG សូមប្រើឧបករណ៍ File to Data URI និង SVG to Data URI។",
    ),
    sections: dataUriSections,
    sample: { search: "svg" },
  }),
  "jwt-encoding-reference": referenceTool({
    nameKh: "ឯកសារយោងការអ៊ិនកូដ JWT",
    desc: D(
      "JWT structure (JWS and JWE), Base64URL parts with a computed example, RFC 7519 registered claims, RFC 7518 algorithms and common pitfalls.",
      "រចនាសម្ព័ន្ធ JWT (JWS និង JWE) ផ្នែក Base64URL ជាមួយឧទាហរណ៍ដែលគណនា claim ដែលបានចុះបញ្ជីតាម RFC 7519 ក្បួនដោះស្រាយ RFC 7518 និងកំហុសទូទៅ។",
    ),
    use: D(
      "Use it to understand what a token contains and how to validate it. To inspect a token use the JWT Decoder; decoding never verifies.",
      "ប្រើដើម្បីយល់ថា token មានអ្វី និងរបៀបផ្ទៀងផ្ទាត់។ ដើម្បីពិនិត្យ token សូមប្រើ JWT Decoder ការឌីកូដមិនដែលផ្ទៀងផ្ទាត់ទេ។",
    ),
    sections: jwtSections,
    sample: { search: "exp", section: "claims" },
  }),
  "compression-reference": referenceTool({
    nameKh: "ឯកសារយោងការបង្ហាប់",
    desc: D(
      "Compression formats (deflate, zlib, gzip, Brotli, Zstandard, LZ4, LZMA, bzip2, Snappy): magic bytes, trade-offs, browser support and bomb and side-channel risks.",
      "ទម្រង់បង្ហាប់ (deflate, zlib, gzip, Brotli, Zstandard, LZ4, LZMA, bzip2, Snappy)៖ magic byte ការដោះដូរ ការគាំទ្រកម្មវិធីរុករក និងហានិភ័យ bomb និង side-channel។",
    ),
    use: D(
      "Use it to identify a format by its first bytes or to choose one. To compress or inspect data use the compression tools in this category.",
      "ប្រើដើម្បីកំណត់អត្តសញ្ញាណទម្រង់ដោយបៃដំបូង ឬជ្រើសវា។ ដើម្បីបង្ហាប់ ឬពិនិត្យទិន្នន័យ សូមប្រើឧបករណ៍បង្ហាប់ក្នុងប្រភេទនេះ។",
    ),
    sections: compressionSections,
    sample: { search: "magic" },
  }),
  "endianness-reference": referenceTool({
    nameKh: "ឯកសារយោង Endianness",
    desc: D(
      "Big-endian vs little-endian, network byte order, byte order of common file and protocol formats and computed examples for 16, 32 bit and float values.",
      "Big-endian ធៀប little-endian លំដាប់បៃបណ្ដាញ លំដាប់បៃនៃទម្រង់ឯកសារ និងពិធីការទូទៅ និងឧទាហរណ៍ដែលគណនាសម្រាប់តម្លៃ 16, 32 ប៊ីត និង float។",
    ),
    use: D(
      "Use it when bytes look reversed. For BOM-specific questions open the Byte Order Mark Reference.",
      "ប្រើពេលបៃមើលទៅបញ្ច្រាស។ សម្រាប់សំណួរជាក់លាក់ BOM សូមបើកឯកសារយោង Byte Order Mark។",
    ),
    sections: endianSections,
    sample: { search: "network" },
  }),
  "byte-order-mark-reference": referenceTool({
    nameKh: "ឯកសារយោង Byte Order Mark",
    desc: D(
      "Table of every byte order mark (UTF-8, UTF-16, UTF-32, UTF-7, GB18030 ...) with its bytes, and practical advice for JSON, CSV, shells and detection.",
      "តារាង byte order mark ទាំងអស់ (UTF-8, UTF-16, UTF-32, UTF-7, GB18030 ...) ជាមួយបៃរបស់វា និងដំបូន្មានជាក់ស្ដែងសម្រាប់ JSON, CSV, សែល និងការរកឃើញ។",
    ),
    use: D(
      "Use it to identify or remove a BOM. For the tools themselves see the Byte Order Mark Detector and Remover.",
      "ប្រើដើម្បីកំណត់អត្តសញ្ញាណ ឬលុប BOM។ សម្រាប់ឧបករណ៍ខ្លួនឯង សូមមើល Byte Order Mark Detector និង Remover។",
    ),
    sections: bomSections,
    sample: { search: "FF FE" },
  }),
  "encoding-vs-encryption-vs-hashing": referenceTool({
    nameKh: "ការអ៊ិនកូដ ធៀបការអ៊ិនគ្រីប ធៀបការ Hash",
    desc: D(
      "Side-by-side comparison of encoding, encryption and hashing, what to use for passwords, integrity, secrecy and transport, and the common myths.",
      "ការប្រៀបធៀបជាប់គ្នារវាងការអ៊ិនកូដ ការអ៊ិនគ្រីប និងការ hash អ្វីដែលគួរប្រើសម្រាប់ពាក្យសម្ងាត់ ភាពត្រឹមត្រូវ ការសម្ងាត់ និងការដឹកជញ្ជូន និងទំនើងទូទៅ។",
    ),
    use: D(
      "Use it to decide which kind of transformation a task needs. For the practical safety rules open the Encoding Security Best Practices.",
      "ប្រើដើម្បីសម្រេចថាការងារត្រូវការប្រភេទការបម្លែងអ្វី។ សម្រាប់ច្បាប់សុវត្ថិភាពជាក់ស្ដែង សូមបើក Encoding Security Best Practices។",
    ),
    sections: vsSections,
    sample: { search: "password" },
  }),
  "encoding-security-best-practices": referenceTool({
    nameKh: "ការអនុវត្តល្អបំផុតផ្នែកសុវត្ថិភាពការអ៊ិនកូដ",
    desc: D(
      "Security rules for encoding: output encoding per context, decode once, canonicalisation, path traversal, null bytes, Unicode spoofing, bidi attacks and resource limits.",
      "ច្បាប់សុវត្ថិភាពសម្រាប់ការអ៊ិនកូដ៖ ការអ៊ិនកូដលទ្ធផលតាមបរិបទ ឌីកូដតែម្ដង canonicalisation path traversal null byte ការក្លែង Unicode ការវាយប្រហារ bidi និងដែនកំណត់ធនធាន។",
    ),
    use: D(
      "Use it as a review checklist when code encodes, decodes or escapes untrusted data. For the theory of encoding vs encryption see the comparison reference.",
      "ប្រើជាបញ្ជីត្រួតពិនិត្យនៅពេលកូដអ៊ិនកូដ ឌីកូដ ឬ escape ទិន្នន័យមិនទុកចិត្ត។ សម្រាប់ទ្រឹស្តីអ៊ិនកូដធៀបអ៊ិនគ្រីប សូមមើលឯកសារយោងប្រៀបធៀប។",
    ),
    sections: securitySections,
    sample: { search: "homoglyph", section: "unicode" },
  }),
};
