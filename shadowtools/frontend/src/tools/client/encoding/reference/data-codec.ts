/* Reference data: general encoding concepts, Base encodings, Base64, Base64URL and encoding vs encryption vs hashing. */
import { ALPHABETS, BASE_NAMES, encodeBase, type BaseName } from "../core/base-codecs";
import { e, hex2, sec, table, type Entry, type Section } from "./data";

const enc = new TextEncoder();
const b = (s: string): Uint8Array => enc.encode(s);
const FOOBAR = ["", "f", "fo", "foo", "foob", "fooba", "foobar"];

export const generalSections: Section[] = [
  sec(
    "glossary",
    "Glossary",
    "វចនានុក្រម",
    table(`
Character|An abstract unit of text such as a letter, digit, symbol or emoji.|ឯកតាអរូបីនៃអត្ថបទ ដូចជាអក្សរ ខ្ទង់ និមិត្តសញ្ញា ឬ emoji។|ក|
Character set (charset)|A set of characters with numbers assigned to them; in HTTP and MIME "charset" really means the encoding.|សំណុំតួអក្សរដែលមានលេខកំណត់ឲ្យ ក្នុង HTTP និង MIME "charset" ពិតជាមានន័យថាការអ៊ិនកូដ។|Unicode, ASCII|
Encoding|A reversible mapping of data into another representation so it can be stored or sent; it uses no secret and gives no security.|ការផ្គូផ្គងទិន្នន័យដែលអាចបញ្ច្រាសទៅតំណាងផ្សេងដើម្បីរក្សាទុក ឬផ្ញើ វាមិនប្រើអាថ៌កំបាំង និងមិនផ្ដល់សុវត្ថិភាពទេ។|Base64, UTF-8|
Decoding|The inverse of encoding: getting the original data back.|ការបញ្ច្រាសនៃការអ៊ិនកូដ៖ ទទួលទិន្នន័យដើមវិញ។||
Escaping|Writing special characters so they are not interpreted as syntax (\\n, &amp;, %20).|ការសរសេរតួអក្សរពិសេសដើម្បីកុំឲ្យត្រូវបានបកស្រាយជាវាក្យសម្ពន្ធ (\\n, &amp;, %20)។||Escape for the context you output into
Byte / octet|8 bits; the unit all binary-safe encodings work on.|8 ប៊ីត ជាឯកតាដែលការអ៊ិនកូដ binary-safe ទាំងអស់ធ្វើការលើ។||
Radix (base)|The number of distinct digits of a numeral system (2, 8, 10, 16, 64 ...).|ចំនួនខ្ទង់ផ្សេងគ្នានៃប្រព័ន្ធលេខ (2, 8, 10, 16, 64 ...)។||
Binary-to-text encoding|Writes arbitrary bytes using only printable characters (Base16/32/64/85/91, uuencode).|សរសេរបៃណាមួយដោយប្រើតែតួអក្សរបោះពុម្ពបាន (Base16/32/64/85/91, uuencode)។||
Percent-encoding|Writes a byte as % and two hex digits so it is safe inside a URL (RFC 3986).|សរសេរបៃជា % និងពីរខ្ទង់ hex ដើម្បីសុវត្ថិភាពក្នុង URL (RFC 3986)។|%20|
Entity|An HTML/XML named or numeric reference to a character: &amp; &#38; &#x26;.|ឯកសារយោងឈ្មោះ ឬលេខទៅតួអក្សរក្នុង HTML/XML៖ &amp; &#38; &#x26;។||
Code point|A number assigned to a Unicode character (U+0000-U+10FFFF).|លេខដែលកំណត់ឲ្យតួអក្សរ Unicode (U+0000-U+10FFFF)។||
Code unit|The unit of an encoding form (8-bit UTF-8, 16-bit UTF-16).|ឯកតានៃទម្រង់អ៊ិនកូដ (UTF-8 8 ប៊ីត UTF-16 16 ប៊ីត)។||
Normalization|Converting equivalent Unicode text into one canonical form (NFC, NFD, NFKC, NFKD).|ការបម្លែងអត្ថបទ Unicode សមមូលទៅទម្រង់ស្តង់ដារតែមួយ (NFC, NFD, NFKC, NFKD)។||
BOM|Byte order mark U+FEFF at the start of a stream.|Byte order mark U+FEFF នៅដើមស្ទ្រីម។||
Endianness|Order of the bytes of a multi-byte number.|លំដាប់បៃនៃលេខច្រើនបៃ។||
Mojibake|Garbled text caused by decoding bytes with the wrong charset (Ã© instead of é).|អត្ថបទរញ៉េរញ៉ៃដែលបណ្ដាលមកពីការឌីកូដបៃដោយ charset ខុស (Ã© ជំនួស é)។||
Lossless / lossy|Lossless: decode(encode(x)) == x. Converting to a charset that lacks a character is lossy.|Lossless៖ decode(encode(x)) == x។ ការបម្លែងទៅ charset ដែលខ្វះតួអក្សរមួយគឺ lossy។||
Padding|Extra = characters (Base32, Base64) that round the output to a full block.|តួអក្សរ = បន្ថែម (Base32, Base64) ដែលបង្គត់លទ្ធផលទៅប្លុកពេញ។||
Canonical form|The single preferred spelling of a value; non-canonical input (extra bits, overlong UTF-8) should be rejected.|ទម្រង់សរសេរតែមួយដែលចូលចិត្តនៃតម្លៃ ទិន្នន័យមិនស្តង់ដារ (ប៊ីតលើស UTF-8 overlong) គួរត្រូវបានបដិសេធ។||
Round trip|Encoding then decoding and getting the input back; a good test for any codec.|ការអ៊ិនកូដបន្ទាប់មកឌីកូដ ហើយទទួលបានទិន្នន័យចូលវិញ ជាតេស្តល្អសម្រាប់ codec ណាមួយ។||
Overhead|Extra size caused by an encoding: hex +100%, Base64 +33%, percent up to +200%.|ទំហំបន្ថែមដែលបណ្ដាលមកពីការអ៊ិនកូដ៖ hex +100% Base64 +33% percent រហូតដល់ +200%។||
Data URI|A URL that contains the data itself: data:text/plain;base64,SGk=.|URL ដែលមានទិន្នន័យខ្លួនឯង៖ data:text/plain;base64,SGk=។||
Compression|Making data smaller by removing redundancy (gzip, Brotli); not the same as encoding for transport.|ធ្វើឲ្យទិន្នន័យតូចជាងដោយលុបភាពលើស (gzip, Brotli) មិនដូចការអ៊ិនកូដសម្រាប់ដឹកជញ្ជូនទេ។||
Hash|A one-way fixed-size digest (SHA-256); cannot be decoded.|លទ្ធផលសង្ខេបទំហំថេរមួយទិសដៅ (SHA-256) មិនអាចឌីកូដបានទេ។||
Encryption|A reversible transformation that needs a secret key to undo.|ការបម្លែងដែលអាចបញ្ច្រាសបាន ដែលត្រូវការកូនសោសម្ងាត់ដើម្បីមិនធ្វើវិញ។||
`),
  ),
  sec(
    "choose",
    "Which encoding for which job",
    "ការអ៊ិនកូដណាសម្រាប់ការងារណា",
    table(`
Binary in JSON or email|Base64 (RFC 4648), 33% overhead, universally supported.|Base64 (RFC 4648) overhead 33% គាំទ្រជាសកល។|Base64|
Binary in a URL or file name|Base64URL without padding, or hex.|Base64URL គ្មាន padding ឬ hex។|Base64URL|
Human-copyable IDs|Base58 (no 0 O I l) or Crockford Base32.|Base58 (គ្មាន 0 O I l) ឬ Crockford Base32។|Base58|Wallets, short IDs
QR codes|Base45 (RFC 9285) fits the QR alphanumeric mode.|Base45 (RFC 9285) សមនឹងរបៀបអក្សរលេខរបស់ QR។|Base45|EU digital COVID certificate
Hashes and debug dumps|Hex (Base16): simple, 100% overhead.|Hex (Base16)៖ សាមញ្ញ overhead 100%។|Base16|
Densest printable text|Base85 / Ascii85 / Z85 (25% overhead) or Base91 (about 23%).|Base85 / Ascii85 / Z85 (overhead 25%) ឬ Base91 (ប្រហែល 23%)។|Base85|Need escaping in JSON, XML or shell
Text in URLs|Percent-encoding for each URL component (encodeURIComponent).|Percent-encoding សម្រាប់ផ្នែក URL នីមួយៗ (encodeURIComponent)។||
Text in HTML|Entity escaping of & < > " ' depending on the context.|Entity escape នៃ & < > " ' តាមបរិបទ។||
Text in files and networks|UTF-8.|UTF-8។||
Domain names with Unicode|Punycode / IDNA (xn--).|Punycode / IDNA (xn--)។|xn--|
Compact binary data|MessagePack, CBOR or Protocol Buffers instead of text encodings.|MessagePack, CBOR ឬ Protocol Buffers ជំនួសការអ៊ិនកូដអត្ថបទ។||
`),
  ),
  sec(
    "families",
    "Tool families in this category",
    "គ្រួសារឧបករណ៍ក្នុងប្រភេទនេះ",
    table(`
Base encodings|Base16, 32, 32hex, 36, 45, 58, 58Check, 62, 64, 64URL, 85, Ascii85, Z85, 91, plus detector, converter and validator.|Base16, 32, 32hex, 36, 45, 58, 58Check, 62, 64, 64URL, 85, Ascii85, Z85, 91 ព្រមទាំង detector, converter និង validator។||
URL and URI|URL, URI, URI component, percent, query string, path, form encoding, IDN and Punycode.|URL, URI, URI component, percent, query string, path, form encoding, IDN និង Punycode។||
HTML and XML|Entities, escaping, SVG to data URI.|Entity, escape, SVG ទៅ data URI។||
Unicode and character sets|Code points, normalisation, UTF-8/16/32, legacy charsets, BOM, mojibake.|Code point, normalisation, UTF-8/16/32, charset ចាស់, BOM, mojibake។||
Numbers|Binary, octal, decimal, hex, any base, endianness, IEEE 754.|Binary, octal, decimal, hex, មូលដ្ឋានណាមួយ, endianness, IEEE 754។||
Programming escapes|JSON, JavaScript, Java, Python, SQL, CSV, regex, shell and more.|JSON, JavaScript, Java, Python, SQL, CSV, regex, shell និងច្រើនទៀត។||
Files and compression|Base64 of files, data URIs, gzip, zlib, deflate, Brotli, Zstandard.|Base64 នៃឯកសារ data URI gzip zlib deflate Brotli Zstandard។||
Protocols|JWT, HTTP headers, MIME, Quoted-Printable, multipart, MessagePack, CBOR, ASN.1, PEM.|JWT, HTTP header, MIME, Quoted-Printable, multipart, MessagePack, CBOR, ASN.1, PEM។||
Detection and analysis|Automatic detector and decoder, validators, size and entropy calculators, round-trip tester.|ឧបករណ៍រក និងឌីកូដស្វ័យប្រវត្តិ validator ឧបករណ៍គណនាទំហំ និងអ៊ិនត្រូពី ឧបករណ៍សាកល្បង round-trip។||
`),
  ),
];

function baseRows(): Entry[] {
  const info: Record<BaseName, [string, string, string, string]> = {
    base16: ["16 symbols 0-9A-F", "4 bits", "none", "RFC 4648 section 8"],
    base32: ["32 symbols A-Z2-7", "5 bits", "= to a multiple of 8", "RFC 4648 section 6"],
    base32hex: ["32 symbols 0-9A-V (keeps sort order)", "5 bits", "= to a multiple of 8", "RFC 4648 section 7"],
    base36: ["36 symbols 0-9a-z (big-number radix conversion)", "about 5.17 bits", "none", "no formal spec"],
    base45: ["45 symbols 0-9A-Z space $%*+-./:", "2 bytes -> 3 chars", "none", "RFC 9285"],
    base58: ["58 symbols without 0 O I l (Bitcoin alphabet)", "about 5.86 bits", "none", "draft-msporny-base58"],
    base58check: ["Base58 of version + payload + 4-byte double SHA-256 checksum", "about 5.86 bits", "none", "Bitcoin"],
    base62: ["62 symbols 0-9A-Za-z (big-number radix conversion)", "about 5.95 bits", "none", "no formal spec"],
    base64: ["64 symbols A-Za-z0-9+/", "6 bits", "= to a multiple of 4", "RFC 4648 section 4"],
    base64url: ["64 symbols A-Za-z0-9-_", "6 bits", "usually omitted", "RFC 4648 section 5"],
    base85: ["85 symbols (RFC 1924 alphabet)", "4 bytes -> 5 chars", "none", "RFC 1924"],
    ascii85: ["85 symbols ! to u, z for four zero bytes, <~ ~> delimiters", "4 bytes -> 5 chars", "none", "Adobe PostScript / PDF"],
    z85: ["85 symbols safe for source code, input must be a multiple of 4 bytes", "4 bytes -> 5 chars", "none", "ZeroMQ RFC 32"],
    base91: ["91 symbols, variable 13 or 14 bits per 2 chars", "about 6.5 bits", "none", "basE91 by Joachim Henke"],
  };
  return BASE_NAMES.map((n) => {
    const [alphabet, bits, pad, spec] = info[n];
    const sample = encodeBase(n, b(n === "z85" ? "Hell" : "Hello"), n === "ascii85" ? { delimiters: false } : {});
    return e(
      n,
      `${alphabet}; ${bits} per character; padding: ${pad}; ${spec}.`,
      `${alphabet}; ${bits} ក្នុងមួយតួអក្សរ; padding៖ ${pad}; ${spec}។`,
      `"${n === "z85" ? "Hell" : "Hello"}" -> ${sample}`,
      "",
    );
  });
}

export const baseSections: Section[] = [
  sec(
    "encodings",
    "The 14 Base encodings (computed by the same engine as the tools)",
    "ការអ៊ិនកូដ Base ទាំង 14 (គណនាដោយម៉ាស៊ីនតែមួយនឹងឧបករណ៍)",
    baseRows(),
  ),
  sec(
    "concepts",
    "How they work",
    "របៀបដំណើរការ",
    table(`
Bit grouping|Base16, Base32 and Base64 (powers of two) cut the byte stream into 4, 5 or 6 bit groups and map each group to a symbol; padding completes the last block.|Base16, Base32 និង Base64 (ស្វ័យគុណនៃពីរ) កាត់ស្ទ្រីមបៃជាក្រុម 4, 5 ឬ 6 ប៊ីត ហើយផ្គូផ្គងក្រុមនីមួយៗទៅនិមិត្តសញ្ញា ហើយ padding បំពេញប្លុកចុងក្រោយ។||
Big-number conversion|Base36, Base58 and Base62 treat the whole input as one big integer and convert its radix; leading zero bytes need special handling (Base58 writes each as the first symbol).|Base36, Base58 និង Base62 ចាត់ទិន្នន័យទាំងមូលជាចំនួនគត់ធំមួយ ហើយបម្លែង radix របស់វា បៃសូន្យខាងមុខត្រូវការការដោះស្រាយពិសេស (Base58 សរសេរម្នាក់ៗជាសញ្ញាដំបូង)។||Cost grows quadratically with length
Group encodings|Base85 variants map every 4 bytes to 5 symbols (85^5 > 2^32), so overhead is 25%.|Base85 ផ្គូផ្គងគ្រប់ 4 បៃទៅ 5 សញ្ញា (85^5 > 2^32) ដូច្នេះ overhead 25%។||
Overhead|Base16 +100%, Base32 +60%, Base36/58/62 about +37% to +34%, Base64 +33%, Base85 +25%, Base91 about +23%.|Base16 +100%, Base32 +60%, Base36/58/62 ប្រហែល +37% ដល់ +34%, Base64 +33%, Base85 +25%, Base91 ប្រហែល +23%។||
Strict vs lenient|Strict decoders reject whitespace, wrong padding, non-zero spare bits and the wrong case; lenient ones accept them. Use strict for security checks.|ឧបករណ៍ឌីកូដតឹងរឹងបដិសេធចន្លោះ padding ខុស ប៊ីតបម្រុងមិនមែនសូន្យ និងអក្សរធំតូចខុស ឧបករណ៍ទន់ភ្លន់ទទួលវា។ ប្រើតឹងរឹងសម្រាប់ការត្រួតពិនិត្យសុវត្ថិភាព។||
Not encryption|Every Base encoding is public and reversible by anyone.|ការអ៊ិនកូដ Base ទាំងអស់ជាសាធារណៈ និងអាចបញ្ច្រាសដោយអ្នកណាក៏បាន។||
Case sensitivity|Base16 and Base32 decoders may accept lower case; Base64, Base58 and Base62 are case-sensitive.|ឧបករណ៍ឌីកូដ Base16 និង Base32 អាចទទួលអក្សរតូច Base64, Base58 និង Base62 ប្រកាន់អក្សរធំតូច។||
`),
  ),
];

function b64Alphabet(): Entry[] {
  const a = ALPHABETS.base64;
  return Array.from(a, (ch, i) =>
    e(
      String(i),
      `Index ${i} = ${ch} (6 bits ${i.toString(2).padStart(6, "0")})`,
      `លេខរៀង ${i} = ${ch} (6 ប៊ីត ${i.toString(2).padStart(6, "0")})`,
      ch,
      i < 26 ? "A-Z" : i < 52 ? "a-z" : i < 62 ? "0-9" : "special",
    ),
  );
}

const vec = (s: string, name: BaseName): Entry =>
  e(
    `"${s}"`,
    `RFC 4648 test vector: ${name} = ${encodeBase(name, b(s), name === "base32" || name === "base32hex" ? { padding: true } : {}) || "(empty)"}`,
    `RFC 4648 test vector៖ ${name} = ${encodeBase(name, b(s)) || "(ទទេ)"}`,
    hexOf(s),
    "",
  );
const hexOf = (s: string): string => Array.from(b(s), hex2).join(" ") || "(empty)";

export const base64Sections: Section[] = [
  sec(
    "rules",
    "Rules",
    "ច្បាប់",
    table(`
Alphabet|A-Z (0-25), a-z (26-51), 0-9 (52-61), + (62), / (63); = is padding only.|A-Z (0-25), a-z (26-51), 0-9 (52-61), + (62), / (63); = ជា padding តែប៉ុណ្ណោះ។|ABC...xyz012...789+/|
Grouping|3 bytes (24 bits) become 4 characters of 6 bits each.|3 បៃ (24 ប៊ីត) ក្លាយជា 4 តួអក្សរនីមួយៗ 6 ប៊ីត។|Man -> TWFu|
Padding|1 leftover byte -> 2 characters + ==; 2 leftover bytes -> 3 characters + =; so the length is a multiple of 4.|បៃសល់ 1 -> 2 តួអក្សរ + == បៃសល់ 2 -> 3 តួអក្សរ + = ដូច្នេះប្រវែងជាពហុគុណនៃ 4។|"f" -> Zg==|
Length|Encoded length = 4 * ceil(n / 3); a length of 4n+1 characters is never valid.|ប្រវែងអ៊ិនកូដ = 4 * ceil(n / 3) ប្រវែង 4n+1 តួអក្សរមិនដែលត្រឹមត្រូវទេ។||
Overhead|About 33% bigger (4 characters per 3 bytes), 37% with 76-column line breaks.|ធំជាងប្រហែល 33% (4 តួអក្សរក្នុង 3 បៃ) 37% ជាមួយការបំបែកបន្ទាត់ 76 ជួរ។||
Line length|MIME (RFC 2045) wraps at 76 characters with CRLF; PEM (RFC 7468) wraps at 64; plain RFC 4648 does not wrap.|MIME (RFC 2045) បំបែកនៅ 76 តួអក្សរជាមួយ CRLF PEM (RFC 7468) បំបែកនៅ 64 RFC 4648 ធម្មតាមិនបំបែកទេ។||
Canonical form|The unused bits of the last character must be zero; "Zh==" decodes like "Zg==" but is not canonical.|ប៊ីតដែលមិនប្រើនៃតួអក្សរចុងក្រោយត្រូវតែជាសូន្យ "Zh==" ឌីកូដដូច "Zg==" ប៉ុន្តែមិនមែនស្តង់ដារ។||
Whitespace|Strict RFC 4648 decoders reject whitespace; MIME and PEM decoders ignore it.|ឧបករណ៍ឌីកូដតឹងរឹង RFC 4648 បដិសេធចន្លោះ ឧបករណ៍ឌីកូដ MIME និង PEM មិនគិតវា។||
Text pitfalls|btoa() only accepts Latin-1; encode text to UTF-8 bytes first (TextEncoder) then Base64, and reverse that when decoding.|btoa() ទទួលតែ Latin-1 អ៊ិនកូដអត្ថបទជាបៃ UTF-8 មុន (TextEncoder) បន្ទាប់មក Base64 ហើយបញ្ច្រាសពេលឌីកូដ។|btoa("é") ok, btoa("ក") throws|
Not encryption|Base64 hides nothing: anyone can decode it. Never use it to protect secrets.|Base64 មិនលាក់អ្វីទេ អ្នកណាក៏ឌីកូដបាន។ កុំប្រើវាការពារអាថ៌កំបាំង។||
JavaScript|btoa/atob in browsers, Buffer.from(x).toString("base64") in Node, Uint8Array.prototype.toBase64 is arriving in newer engines.|btoa/atob ក្នុងកម្មវិធីរុករក Buffer.from(x).toString("base64") ក្នុង Node ហើយ Uint8Array.prototype.toBase64 កំពុងមកដល់ក្នុងម៉ាស៊ីនថ្មី។||
`),
  ),
  sec(
    "vectors",
    "RFC 4648 test vectors (Base64)",
    "វ៉ិចទ័រតេស្ត RFC 4648 (Base64)",
    FOOBAR.map((s) => vec(s, "base64")),
  ),
  sec("alphabet", "Alphabet table", "តារាងអក្សរ", b64Alphabet()),
];

function urlDiff(): Entry[] {
  const samples: [string, number[]][] = [
    ["?>", [0x3f, 0x3e]],
    ["\u00fb\u00ff", [0xfb, 0xff]],
    ["subjects?_d", [...b("subjects?_d")]],
    ["\u00ff\u00fe\u00fd", [0xff, 0xfe, 0xfd]],
  ];
  return samples.map(([label, bytes]) => {
    const u = Uint8Array.from(bytes);
    return e(
      Array.from(u, hex2).join(" "),
      `Base64: ${encodeBase("base64", u)}   Base64URL: ${encodeBase("base64url", u)}`,
      `Base64៖ ${encodeBase("base64", u)}   Base64URL៖ ${encodeBase("base64url", u)}`,
      label.length < 6 ? "" : label,
      "+ becomes -, / becomes _",
    );
  });
}

export const base64UrlSections: Section[] = [
  sec(
    "rules",
    "Rules",
    "ច្បាប់",
    table(`
Alphabet|Same as Base64 but - (62) replaces + and _ (63) replaces /: A-Za-z0-9-_.|ដូច Base64 ដែរ ប៉ុន្តែ - (62) ជំនួស + និង _ (63) ជំនួស /៖ A-Za-z0-9-_។|-_|RFC 4648 section 5
Why|+ / = have meaning in URLs, query strings and file names (+ is a space in forms, / separates paths, = splits key=value).|+ / = មានអត្ថន័យក្នុង URL query string និងឈ្មោះឯកសារ (+ ជាចន្លោះក្នុង form, / បំបែកផ្លូវ, = បំបែក key=value)។||
Padding|Usually omitted (JWT, WebAuthn, JOSE require no padding); decoders restore it by length mod 4: 2 -> ==, 3 -> =, 1 -> invalid.|ភាគច្រើនលុបចោល (JWT, WebAuthn, JOSE តម្រូវគ្មាន padding) ឧបករណ៍ឌីកូដស្ដារវាតាមប្រវែង mod 4៖ 2 -> ==, 3 -> =, 1 -> មិនត្រឹមត្រូវ។||
Convert|Base64 to Base64URL: replace + with -, / with _, strip =. Back: replace - with +, _ with /, pad to a multiple of 4.|Base64 ទៅ Base64URL៖ ជំនួស + ដោយ - / ដោយ _ លុប =។ ត្រឡប់វិញ៖ ជំនួស - ដោយ + _ ដោយ / បំពេញ padding ដល់ពហុគុណនៃ 4។||
Where used|JWT/JWS/JWE, WebAuthn, URL-safe tokens and IDs, filenames, DNS-safe labels (with care).|JWT/JWS/JWE, WebAuthn, token និង ID ដែលសុវត្ថិភាព URL ឈ្មោះឯកសារ។||
Mixing up|A standard decoder fails on - or _; a URL-safe decoder fails on + or /. Validators should say which one they see.|ឧបករណ៍ឌីកូដស្តង់ដារបរាជ័យលើ - ឬ _ ហើយឧបករណ៍ឌីកូដ URL-safe បរាជ័យលើ + ឬ /។ validator គួរប្រាប់ថាឃើញមួយណា។||
Padding in URLs|If = is kept it must be percent-encoded as %3D in query strings; omitting it avoids the problem.|បើរក្សា = វាត្រូវតែ percent-encode ជា %3D ក្នុង query string ការលុបវាចៀសវាងបញ្ហា។||
Same size|Base64URL has the same 33% overhead (slightly less without padding).|Base64URL មាន overhead 33% ដូចគ្នា (តិចជាងបន្តិចដោយគ្មាន padding)។||
Still not encryption|Base64URL tokens are readable by anyone: a JWT payload is not secret.|Token Base64URL អានបានដោយអ្នកណាក៏បាន៖ payload របស់ JWT មិនមែនសម្ងាត់ទេ។||
`),
  ),
  sec("differences", "Where the two alphabets differ (computed)", "កន្លែងដែលអក្សរទាំងពីរខុសគ្នា (គណនា)", urlDiff()),
  sec(
    "vectors",
    "RFC 4648 test vectors (Base64URL without padding)",
    "វ៉ិចទ័រតេស្ត RFC 4648 (Base64URL គ្មាន padding)",
    FOOBAR.map((s) => vec(s, "base64url")),
  ),
  sec("jwt", "JWT header example", "ឧទាហរណ៍ header របស់ JWT", [
    e(
      '{"alg":"HS256","typ":"JWT"}',
      `Base64URL: ${encodeBase("base64url", b('{"alg":"HS256","typ":"JWT"}'))}`,
      `Base64URL៖ ${encodeBase("base64url", b('{"alg":"HS256","typ":"JWT"}'))}`,
      "eyJ... always starts a JSON object",
      "",
    ),
  ]),
];

export const vsSections: Section[] = [
  sec(
    "comparison",
    "Comparison",
    "ការប្រៀបធៀប",
    table(`
Purpose|Encoding: represent data in another format. Encryption: keep data confidential. Hashing: fingerprint data or verify integrity.|ការអ៊ិនកូដ៖ តំណាងទិន្នន័យក្នុងទម្រង់ផ្សេង។ ការអ៊ិនគ្រីប៖ រក្សាទិន្នន័យជាការសម្ងាត់។ ការ hash៖ ស្នាមម្រាមដៃទិន្នន័យ ឬផ្ទៀងផ្ទាត់ភាពត្រឹមត្រូវ។||
Reversible|Encoding: yes, by anyone. Encryption: yes, only with the key. Hashing: no (one-way).|ការអ៊ិនកូដ៖ បាន ដោយអ្នកណាក៏បាន។ ការអ៊ិនគ្រីប៖ បាន តែជាមួយកូនសោ។ ការ hash៖ មិនបាន (មួយទិសដៅ)។||
Key or secret|Encoding: none. Encryption: required. Hashing: none (HMAC adds a key).|ការអ៊ិនកូដ៖ គ្មាន។ ការអ៊ិនគ្រីប៖ ចាំបាច់។ ការ hash៖ គ្មាន (HMAC បន្ថែមកូនសោ)។||
Output size|Encoding: grows by a known factor. Encryption: about the input plus IV/tag. Hashing: fixed (SHA-256 = 32 bytes).|ការអ៊ិនកូដ៖ ធំឡើងតាមកត្តាស្គាល់។ ការអ៊ិនគ្រីប៖ ប្រហែលទិន្នន័យចូលបូក IV/tag។ ការ hash៖ ថេរ (SHA-256 = 32 បៃ)។||
Examples|Encoding: Base64, hex, UTF-8, URL encoding, gzip. Encryption: AES-GCM, ChaCha20-Poly1305, RSA-OAEP. Hashing: SHA-256, SHA-3, BLAKE2/3, bcrypt, Argon2.|ការអ៊ិនកូដ៖ Base64, hex, UTF-8, URL encoding, gzip។ ការអ៊ិនគ្រីប៖ AES-GCM, ChaCha20-Poly1305, RSA-OAEP។ ការ hash៖ SHA-256, SHA-3, BLAKE2/3, bcrypt, Argon2។||
Security goal|Encoding: none. Encryption: confidentiality (plus integrity when authenticated). Hashing: integrity and fingerprinting.|ការអ៊ិនកូដ៖ គ្មាន។ ការអ៊ិនគ្រីប៖ ការសម្ងាត់ (បូកភាពត្រឹមត្រូវពេលមានការផ្ទៀងផ្ទាត់)។ ការ hash៖ ភាពត្រឹមត្រូវ និងស្នាមម្រាមដៃ។||
Typical misuse|Base64 "to protect" a password; encrypting without authentication; fast hashes (SHA-256) for passwords.|Base64 "ដើម្បីការពារ" ពាក្យសម្ងាត់ អ៊ិនគ្រីបដោយគ្មានការផ្ទៀងផ្ទាត់ ប្រើ hash លឿន (SHA-256) សម្រាប់ពាក្យសម្ងាត់។||
`),
  ),
  sec(
    "guidance",
    "What to use",
    "អ្វីដែលគួរប្រើ",
    table(`
Store passwords|A slow salted password hash: Argon2id, scrypt, bcrypt or PBKDF2 with a high iteration count. Never Base64, never plain SHA-256.|hash ពាក្យសម្ងាត់យឺត និងមាន salt៖ Argon2id, scrypt, bcrypt ឬ PBKDF2 ជាមួយចំនួនដងច្រើន។ មិនមែន Base64 មិនមែន SHA-256 ធម្មតាទេ។||
Check a download|A cryptographic hash (SHA-256) published over a trusted channel, or a signature.|hash គ្រីបតូក្រាហ្វិច (SHA-256) ដែលបោះពុម្ពតាមបណ្ដាញដែលទុកចិត្តបាន ឬហត្ថលេខា។||
Prove a message is authentic|HMAC (shared key) or a digital signature (public key).|HMAC (កូនសោចែករំលែក) ឬហត្ថលេខាឌីជីថល (កូនសោសាធារណៈ)។||
Keep data secret|Authenticated encryption: AES-256-GCM or ChaCha20-Poly1305, with unique nonces and managed keys; TLS in transit.|ការអ៊ិនគ្រីបមានការផ្ទៀងផ្ទាត់៖ AES-256-GCM ឬ ChaCha20-Poly1305 ជាមួយ nonce តែមួយគត់ និងកូនសោដែលគ្រប់គ្រង TLS ពេលដឹកជញ្ជូន។||
Put binary in text|Encoding (Base64, hex). It is for format compatibility only.|ការអ៊ិនកូដ (Base64, hex)។ សម្រាប់តែភាពឆបគ្នាទម្រង់ប៉ុណ្ណោះ។||
Send data safely in a URL|Percent-encoding; it keeps the URL valid, it does not protect the data.|Percent-encoding វារក្សា URL ឲ្យត្រឹមត្រូវ វាមិនការពារទិន្នន័យទេ។||
Shrink data|Compression (gzip, Brotli, Zstandard), and compress before encrypting, but be aware of compression side channels such as CRIME and BREACH.|ការបង្ហាប់ (gzip, Brotli, Zstandard) ហើយបង្ហាប់មុនអ៊ិនគ្រីប ប៉ុន្តែដឹងអំពី side channel នៃការបង្ហាប់ដូច CRIME និង BREACH។||
Obfuscation|Hiding code or data by making it hard to read is neither encryption nor security.|ការលាក់កូដ ឬទិន្នន័យដោយធ្វើឲ្យពិបាកអានមិនមែនជាការអ៊ិនគ្រីប ឬសុវត្ថិភាពទេ។||
`),
  ),
  sec(
    "myths",
    "Common myths",
    "ទំនើងទូទៅ",
    table(`
Base64 is encryption|False. Anyone can decode it with no key; "base64 -d <<< SGVsbG8=".|មិនពិត។ អ្នកណាក៏ឌីកូដបានដោយគ្មានកូនសោ៖ "base64 -d <<< SGVsbG8="។||
Hashing is encryption|False. A hash cannot be reversed, but weak or short inputs can still be guessed with a dictionary.|មិនពិត។ hash មិនអាចបញ្ច្រាសបាន ប៉ុន្តែទិន្នន័យខ្សោយ ឬខ្លីអាចទាយបានដោយវចនានុក្រម។||
MD5 and SHA-1 are fine for security|False. Collisions are practical; use SHA-256 or newer (still not for password storage).|មិនពិត។ ការប៉ះទង្គិចអាចធ្វើបាន ប្រើ SHA-256 ឬថ្មីជាងនេះ (នៅតែមិនសម្រាប់រក្សាទុកពាក្យសម្ងាត់ទេ)។||
A JWT is encrypted|False. A signed JWT (JWS) is only Base64URL; anyone can read the payload. Use JWE for confidentiality.|មិនពិត។ JWT ដែលបានចុះហត្ថលេខា (JWS) គ្រាន់តែជា Base64URL អ្នកណាក៏អាន payload បាន។ ប្រើ JWE សម្រាប់ការសម្ងាត់។||
Encryption alone is enough|False. Unauthenticated encryption can be modified undetectably; use AEAD modes.|មិនពិត។ ការអ៊ិនគ្រីបដែលគ្មានការផ្ទៀងផ្ទាត់អាចត្រូវបានកែដោយមិនអាចរកឃើញ ប្រើរបៀប AEAD។||
URL encoding sanitises input|False. It keeps a URL valid; it does not stop injection in other contexts.|មិនពិត។ វារក្សា URL ឲ្យត្រឹមត្រូវ មិនបញ្ឈប់ injection ក្នុងបរិបទផ្សេងទេ។||
`),
  ),
];
