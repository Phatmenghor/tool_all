/* Random ID Generators (24 tools): alphabets, lengths, prefixes, patterns, safe regex subset, readable and secure IDs. */
import { randomString } from "../core/bytes";
import { ALPHABETS, type AlphabetName } from "../core/random";
import { countOpt, defineTool, type IdOption, type IdTool } from "../core/spec";
import { caseOpt, charsetOf, charsetOpt, emit, groupOpt, lengthOpt, limit, prefixOpt, sepOpt, suffixOpt, uniqueOpt } from "./random-common";
import { randomSpecialTools } from "./random-special";

const count = (def = 1): IdOption => countOpt(def);
const MAIN: AlphabetName[] = [
  "alnum",
  "letters",
  "digits",
  "lower",
  "upper",
  "hex",
  "base32",
  "base36",
  "base58",
  "base62",
  "urlsafe",
  "code",
];
const WITH_L: AlphabetName[] = [...MAIN, "lalnum"];
const CASED = ["mixed", "lower", "upper"];
const letters = (c: string, lower: string, upper: string, mixed: string) => (c === "lower" ? lower : c === "upper" ? upper : mixed);

export const randomTools: Record<string, IdTool> = {
  "random-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ចៃដន្យ",
    overview: [
      "Draws random IDs from a named character set with crypto.getRandomValues and an unbiased selection, and reports the entropy in bits.",
      "ជ្រើសរើសលេខសម្គាល់ចៃដន្យពីសំណុំតួអក្សរដែលមានឈ្មោះ ដោយ crypto.getRandomValues និងការជ្រើសរើសមិនលំអៀង ព្រមទាំងរាយការណ៍ entropy ជាប៊ីត។",
    ],
    use: [
      "you need a quick general-purpose random identifier and want to pick the alphabet, length and grouping yourself.",
      "អ្នកត្រូវការលេខសម្គាល់ចៃដន្យទូទៅយ៉ាងរហ័ស ហើយចង់ជ្រើសអក្ខរក្រម ប្រវែង និងការដាក់ជាក្រុមដោយខ្លួនឯង។",
    ],
    limit: limit(
      "Length controls strength: entropy is length times log2 of the alphabet size, so short values are guessable.",
      "ប្រវែងកំណត់កម្លាំង៖ entropy គឺប្រវែងគុណនឹង log2 នៃទំហំអក្ខរក្រម ដូច្នេះតម្លៃខ្លីអាចទាយបាន។",
    ),
    options: [count(3), lengthOpt(16), charsetOpt(MAIN, "alnum"), groupOpt, sepOpt(), prefixOpt(), suffixOpt(), uniqueOpt],
    samples: [{ count: 3 }, { count: 2, length: 12, charset: "code", groupSize: 4, separator: "-" }],
    related: ["numeric-id-generator", "custom-alphabet-id-generator", "id-entropy-calculator"],
    refs: ["webcrypto", "nistrandom"],
    volatile: true,
    run: (o) => emit(o, { alphabet: charsetOf(o, MAIN, "alnum"), defLen: 16 }),
  }),
  "numeric-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ជាលេខ",
    overview: [
      "Creates random digit strings of any length, optionally without a leading zero so they survive being stored as numbers.",
      "បង្កើតខ្សែខ្ទង់ចៃដន្យប្រវែងណាក៏បាន ហើយអាចមិនមានសូន្យនៅខាងមុខ ដើម្បីរក្សាបានពេលរក្សាទុកជាលេខ។",
    ],
    use: [
      "you need numeric codes such as order tokens, one-time style references or test account numbers.",
      "អ្នកត្រូវការកូដជាលេខ ដូចជាតូខឹនបញ្ជាទិញ លេខយោង ឬលេខគណនីសាកល្បង។",
    ],
    limit: limit(
      "Digits give only 3.32 bits per character, so a 6-digit code has about 20 bits and is easy to guess. Use it for labels, not secrets. Long digit strings lose precision if a spreadsheet or JSON number reads them.",
      "ខ្ទង់មួយផ្តល់តែ 3.32 ប៊ីតក្នុងមួយតួអក្សរ ដូច្នេះកូដ 6 ខ្ទង់មានប្រហែល 20 ប៊ីត ងាយទាយ។ ប្រើជាស្លាក មិនមែនជាអាថ៌កំបាំងទេ។ ខ្សែខ្ទង់វែងបាត់ភាពជាក់លាក់ ប្រសិនបើសៀវភៅបញ្ជី ឬលេខ JSON អានវា។",
    ),
    options: [
      count(3),
      lengthOpt(10),
      { name: "noLeadingZero", type: "boolean", default: false, desc: ["Make the first digit 1 to 9.", "ធ្វើឱ្យខ្ទង់ដំបូងជា 1 ដល់ 9។"] },
      groupOpt,
      sepOpt(),
      uniqueOpt,
    ],
    samples: [{ count: 3 }, { count: 2, length: 12, noLeadingZero: true, groupSize: 4, separator: " " }],
    related: ["random-id-generator", "sequential-number-generator", "luhn-check-digit-calculator"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) => {
      const noZero = o.bool("noLeadingZero", false);
      return emit(o, {
        alphabet: ALPHABETS.digits,
        defLen: 10,
        body: (n) =>
          noZero ? randomString("123456789", 1) + (n > 1 ? randomString(ALPHABETS.digits, n - 1) : "") : randomString(ALPHABETS.digits, n),
        bits: (n) => (noZero ? Math.log2(9) + (n - 1) * Math.log2(10) : n * Math.log2(10)),
      });
    },
  }),
  "alphabetic-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ជាអក្សរ",
    overview: [
      "Creates random strings made only of the letters A to Z, in upper, lower or mixed case.",
      "បង្កើតខ្សែចៃដន្យដែលមានតែអក្សរ A ដល់ Z ជាអក្សរធំ អក្សរតូច ឬចម្រុះ។",
    ],
    use: [
      "you need codes without digits, for example voucher letters or labels that must not be mistaken for numbers.",
      "អ្នកត្រូវការកូដគ្មានខ្ទង់ ឧទាហរណ៍អក្សរប័ណ្ណ ឬស្លាកដែលមិនត្រូវច្រឡំជាលេខ។",
    ],
    limit: limit(
      "Single-case letters give 4.7 bits per character and can spell unintended words; check the output before using it publicly.",
      "អក្សរករណីតែមួយផ្តល់ 4.7 ប៊ីតក្នុងមួយតួអក្សរ ហើយអាចបង្កើតពាក្យដែលមិនបានចង់ បានសូមពិនិត្យលទ្ធផលមុនប្រើជាសាធារណៈ។",
    ),
    options: [count(3), lengthOpt(12), caseOpt(CASED, "upper"), uniqueOpt],
    samples: [{ count: 3 }, { count: 2, length: 8, case: "mixed" }],
    related: ["alphanumeric-id-generator", "random-id-generator", "human-readable-id-generator"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) =>
      emit(o, { alphabet: letters(o.choice("case", CASED, "upper"), ALPHABETS.lower, ALPHABETS.upper, ALPHABETS.letters), defLen: 12 }),
  }),
  "alphanumeric-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់អក្សរនិងលេខ",
    overview: [
      "Creates random strings of letters and digits (62 symbols mixed, or 36 in a single case).",
      "បង្កើតខ្សែចៃដន្យនៃអក្សរ និងខ្ទង់ (62 និមិត្តសញ្ញាចម្រុះ ឬ 36 ក្នុងករណីតែមួយ)។",
    ],
    use: [
      "you need compact general identifiers for tokens, file names or reference codes.",
      "អ្នកត្រូវការលេខសម្គាល់ខ្លីទូទៅសម្រាប់តូខឹន ឈ្មោះឯកសារ ឬកូដយោង។",
    ],
    limit: limit(
      "Mixed case makes values case-sensitive: file systems and some databases treat A and a as the same, which raises collision risk. Choose lower or upper for those.",
      "ករណីចម្រុះធ្វើឱ្យតម្លៃប្រកាន់អក្សរធំតូច៖ ប្រព័ន្ធឯកសារ និងមូលដ្ឋានទិន្នន័យខ្លះចាត់ A និង a ថាដូចគ្នា ដែលបង្កើនហានិភ័យស្ទួន។ សូមជ្រើស lower ឬ upper សម្រាប់ករណីទាំងនោះ។",
    ),
    options: [count(3), lengthOpt(16), caseOpt(CASED, "mixed"), uniqueOpt],
    samples: [{ count: 3 }, { count: 2, length: 10, case: "lower" }],
    related: ["base62-id-generator", "case-insensitive-id-generator", "url-safe-id-generator"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) =>
      emit(o, { alphabet: letters(o.choice("case", CASED, "mixed"), ALPHABETS.lalnum, ALPHABETS.ualnum, ALPHABETS.alnum), defLen: 16 }),
  }),
  "hexadecimal-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ Hexadecimal",
    overview: [
      "Creates random hexadecimal strings (0-9, a-f) of any length with optional prefix such as 0x and grouping.",
      "បង្កើតខ្សែ hexadecimal ចៃដន្យ (0-9, a-f) ប្រវែងណាក៏បាន ជាមួយបុព្វបទដូចជា 0x និងការដាក់ជាក្រុមជាជម្រើស។",
    ],
    use: [
      "you need hex tokens, trace-like values, color-free hashes or identifiers that map cleanly to bytes.",
      "អ្នកត្រូវការតូខឹន hex តម្លៃស្រដៀង trace ឬលេខសម្គាល់ដែលបំលែងទៅបៃបានស្អាត។",
    ],
    limit: limit(
      "Each hex digit is 4 bits, so 32 digits carry 128 bits. An odd length cannot be decoded into whole bytes.",
      "ខ្ទង់ hex មួយមាន 4 ប៊ីត ដូច្នេះ 32 ខ្ទង់មាន 128 ប៊ីត។ ប្រវែងសេសមិនអាចបំលែងទៅជាបៃពេញបានទេ។",
    ),
    options: [count(3), lengthOpt(32), { name: "uppercase", type: "boolean", default: false }, prefixOpt(), groupOpt, sepOpt(), uniqueOpt],
    samples: [{ count: 3 }, { count: 2, length: 16, uppercase: true, prefix: "0x", groupSize: 4, separator: "_" }],
    related: ["random-id-generator", "span-id-generator", "binary-id-generator"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) => emit(o, { alphabet: o.bool("uppercase", false) ? ALPHABETS.uhex : ALPHABETS.hex, defLen: 32 }),
  }),
  "binary-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ Binary",
    overview: [
      "Creates random strings of 0 and 1 where every character is one fair random bit, optionally grouped into bytes.",
      "បង្កើតខ្សែចៃដន្យនៃ 0 និង 1 ដែលតួអក្សរនីមួយៗជាប៊ីតចៃដន្យយុត្តិធម៌មួយ ហើយអាចដាក់ជាក្រុមតាមបៃ។",
    ],
    use: [
      "you need bit patterns for tests, bitmask examples or teaching material.",
      "អ្នកត្រូវការលំនាំប៊ីតសម្រាប់ការសាកល្បង ឧទាហរណ៍ bitmask ឬសម្ភារៈបង្រៀន។",
    ],
    limit: limit(
      "One character is one bit, so a string needs 128 characters to reach 128 bits of entropy.",
      "តួអក្សរមួយគឺប៊ីតមួយ ដូច្នេះខ្សែត្រូវមាន 128 តួអក្សរដើម្បីឈានដល់ entropy 128 ប៊ីត។",
    ),
    options: [count(3), lengthOpt(32), groupOpt, sepOpt(" "), uniqueOpt],
    samples: [
      { count: 3, length: 16 },
      { count: 2, length: 32, groupSize: 8, separator: " " },
    ],
    related: ["hexadecimal-id-generator", "uuid-to-binary", "id-entropy-calculator"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) => emit(o, { alphabet: ALPHABETS.binary, defLen: 32, sep: " " }),
  }),
  "base32-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ Base32",
    overview: [
      "Creates random strings over the RFC 4648 Base32 alphabet (A-Z and 2-7), 5 bits per character.",
      "បង្កើតខ្សែចៃដន្យតាមអក្ខរក្រម Base32 របស់ RFC 4648 (A-Z និង 2-7) ដែលមួយតួអក្សរមាន 5 ប៊ីត។",
    ],
    use: [
      "you need case-insensitive codes that avoid 0, 1, 8 and 9 and are easy to read aloud.",
      "អ្នកត្រូវការកូដមិនប្រកាន់អក្សរធំតូច ដែលចៀសវាង 0, 1, 8 និង 9 ហើយងាយអានឡើង។",
    ],
    limit: limit(
      "These are random symbols from the Base32 alphabet, not the Base32 encoding of any data, so there is no padding and nothing to decode.",
      "ទាំងនេះជានិមិត្តសញ្ញាចៃដន្យពីអក្ខរក្រម Base32 មិនមែនការអ៊ិនកូដ Base32 នៃទិន្នន័យណាមួយទេ ដូច្នេះគ្មាន padding និងគ្មានអ្វីត្រូវឌិកូដ។",
    ),
    options: [count(3), lengthOpt(16), groupOpt, sepOpt(), uniqueOpt],
    samples: [{ count: 3 }, { count: 2, length: 20, groupSize: 5, separator: "-" }],
    related: ["case-insensitive-id-generator", "ambiguous-character-free-id-generator", "base36-id-generator"],
    refs: ["rfc4648", "webcrypto"],
    volatile: true,
    run: (o) => emit(o, { alphabet: ALPHABETS.base32, defLen: 16 }),
  }),
  "base36-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ Base36",
    overview: [
      "Creates random strings over the 36 symbols 0-9 and a-z (or A-Z), about 5.17 bits per character.",
      "បង្កើតខ្សែចៃដន្យតាមនិមិត្តសញ្ញា 36 គឺ 0-9 និង a-z (ឬ A-Z) ប្រហែល 5.17 ប៊ីតក្នុងមួយតួអក្សរ។",
    ],
    use: [
      "you need short, single-case identifiers for URLs, file names or case-insensitive lookups.",
      "អ្នកត្រូវការលេខសម្គាល់ខ្លីករណីតែមួយសម្រាប់ URL ឈ្មោះឯកសារ ឬការស្វែងរកមិនប្រកាន់អក្សរធំតូច។",
    ],
    limit: limit(
      "Values are random Base36 symbols, not the Base36 form of a number you supplied.",
      "តម្លៃគឺនិមិត្តសញ្ញា Base36 ចៃដន្យ មិនមែនទម្រង់ Base36 នៃលេខដែលអ្នកផ្តល់ទេ។",
    ),
    options: [count(3), lengthOpt(12), { name: "uppercase", type: "boolean", default: false }, uniqueOpt],
    samples: [{ count: 3 }, { count: 2, length: 8, uppercase: true }],
    related: ["base62-id-generator", "case-insensitive-id-generator", "alphanumeric-id-generator"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) => emit(o, { alphabet: o.bool("uppercase", false) ? ALPHABETS.ualnum : ALPHABETS.base36, defLen: 12 }),
  }),
  "base58-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ Base58",
    overview: [
      "Creates random strings over the Bitcoin Base58 alphabet, which leaves out 0, O, I and l, about 5.86 bits per character.",
      "បង្កើតខ្សែចៃដន្យតាមអក្ខរក្រម Base58 របស់ Bitcoin ដែលមិនមាន 0, O, I និង l ប្រហែល 5.86 ប៊ីតក្នុងមួយតួអក្សរ។",
    ],
    use: [
      "you need compact IDs that are safe to copy by eye or double-click select.",
      "អ្នកត្រូវការលេខសម្គាល់ខ្លីដែលសុវត្ថិភាពក្នុងការចម្លងដោយភ្នែក ឬជ្រើសដោយចុចពីរដង។",
    ],
    limit: limit(
      "Random Base58 symbols are not a Base58Check string: there is no version byte or checksum, so it is not a valid wallet address.",
      "និមិត្តសញ្ញា Base58 ចៃដន្យមិនមែនជាខ្សែ Base58Check ទេ៖ គ្មានបៃកំណែ ឬ checksum ដូច្នេះមិនមែនអាសយដ្ឋានកាបូបត្រឹមត្រូវទេ។",
    ),
    options: [count(3), lengthOpt(22), uniqueOpt],
    samples: [{ count: 3 }, { count: 2, length: 11, unique: true }],
    related: ["base62-id-generator", "ambiguous-character-free-id-generator", "uuid-to-base58"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) => emit(o, { alphabet: ALPHABETS.base58, defLen: 22 }),
  }),
  "base62-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ Base62",
    overview: [
      "Creates random strings over 0-9, A-Z and a-z, about 5.95 bits per character, so 22 characters reach roughly 131 bits.",
      "បង្កើតខ្សែចៃដន្យតាម 0-9, A-Z និង a-z ប្រហែល 5.95 ប៊ីតក្នុងមួយតួអក្សរ ដូច្នេះ 22 តួអក្សរឈានដល់ប្រហែល 131 ប៊ីត។",
    ],
    use: [
      "you need URL-safe identifiers with no punctuation and good density, for example short links or API keys for testing.",
      "អ្នកត្រូវការលេខសម្គាល់ដែលមានសុវត្ថិភាពក្នុង URL គ្មានវណ្ណយុត្តិ និងដង់ស៊ីតេល្អ ឧទាហរណ៍តំណខ្លី ឬ API key សម្រាប់សាកល្បង។",
    ],
    limit: limit(
      "Case matters (A is not a), so do not use these as keys in a case-insensitive store. A key you actually deploy must be issued and stored by your own server.",
      "អក្សរធំតូចមានន័យ (A មិនដូច a) ដូច្នេះកុំប្រើជាគន្លឹះក្នុងកន្លែងរក្សាទុកមិនប្រកាន់អក្សរធំតូច។ គន្លឹះដែលអ្នកដាក់ឱ្យប្រើជាក់ស្តែងត្រូវចេញ និងរក្សាទុកដោយម៉ាស៊ីនមេរបស់អ្នក។",
    ),
    options: [count(3), lengthOpt(22), uniqueOpt],
    samples: [{ count: 3 }, { count: 2, length: 32 }],
    related: ["base58-id-generator", "url-safe-id-generator", "uuid-to-base62"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) => emit(o, { alphabet: ALPHABETS.base62, defLen: 22 }),
  }),
  "custom-alphabet-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់តាមអក្ខរក្រមផ្ទាល់ខ្លួន",
    overview: [
      "Creates random IDs from an alphabet you type: 2 to 256 distinct characters, selected without modulo bias.",
      "បង្កើតលេខសម្គាល់ចៃដន្យពីអក្ខរក្រមដែលអ្នកវាយ៖ តួអក្សរខុសគ្នា 2 ដល់ 256 ជ្រើសរើសដោយគ្មានភាពលំអៀង modulo។",
    ],
    use: [
      "an existing format needs a specific character set, such as digits plus a few letters or a non-Latin script.",
      "ទម្រង់ដែលមានស្រាប់ត្រូវការសំណុំតួអក្សរជាក់លាក់ ដូចជាខ្ទង់បូកអក្សរមួយចំនួន ឬអក្សរមិនមែនឡាតាំង។",
    ],
    limit: limit(
      "Duplicate, whitespace and control characters are refused. Entropy depends on how many distinct characters you give and on the length.",
      "តួអក្សរស្ទួន ចន្លោះ និងតួអក្សរបញ្ជាត្រូវបានបដិសេធ។ Entropy ពឹងលើចំនួនតួអក្សរខុសគ្នា និងប្រវែង។",
    ),
    options: [
      count(3),
      lengthOpt(12),
      { name: "alphabet", type: "text", required: true, default: "ACDEFGHJKLMNPQRSTUVWXYZ23456789" },
      prefixOpt(),
      suffixOpt(),
      uniqueOpt,
    ],
    samples: [{ count: 3 }, { count: 2, length: 8, alphabet: "01234567", prefix: "OCT-" }],
    related: ["random-id-generator", "custom-nano-id-generator", "id-entropy-calculator"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) => emit(o, { alphabet: o.str("alphabet", "ACDEFGHJKLMNPQRSTUVWXYZ23456789", false, null, 5000) ?? "", defLen: 12 }),
  }),
  "fixed-length-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ប្រវែងថេរ",
    overview: [
      "Creates IDs that all have exactly the same length and reports the birthday-bound repeat chance for the batch.",
      "បង្កើតលេខសម្គាល់ដែលមានប្រវែងដូចគ្នាទាំងអស់ និងរាយការណ៍ឱកាសស្ទួនតាមព្រំដែន birthday សម្រាប់ជំនាន់នោះ។",
    ],
    use: [
      "a column, barcode or form field needs a fixed width and you want to see how safe that width is for your volume.",
      "ជួរឈរ បារកូដ ឬវាលទម្រង់ត្រូវការទទឹងថេរ ហើយអ្នកចង់ដឹងថាទទឹងនោះមានសុវត្ថិភាពប៉ុនណាសម្រាប់បរិមាណរបស់អ្នក។",
    ],
    limit: limit(
      "The reported repeat chance is an approximation from the birthday bound and assumes ideal randomness; it is not a guarantee.",
      "ឱកាសស្ទួនដែលរាយការណ៍គឺជាការប៉ាន់ស្មានពីព្រំដែន birthday ហើយសន្មតភាពចៃដន្យឥតខ្ចោះ មិនមែនជាការធានាទេ។",
    ),
    options: [count(10), lengthOpt(8), charsetOpt(MAIN, "code"), uniqueOpt],
    samples: [{ count: 5 }, { count: 4, length: 6, charset: "digits", unique: true }],
    related: ["variable-length-id-generator", "id-uniqueness-probability-calculator", "id-collision-probability-reference"],
    refs: ["birthday", "webcrypto"],
    volatile: true,
    run: (o) => emit(o, { alphabet: charsetOf(o, MAIN, "code"), defLen: 8 }),
  }),
  "variable-length-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ប្រវែងប្រែប្រួល",
    overview: [
      "Creates IDs whose length is itself random between a minimum and a maximum, each length equally likely.",
      "បង្កើតលេខសម្គាល់ដែលប្រវែងចៃដន្យរវាងអប្បបរមា និងអតិបរមា ដោយប្រវែងនីមួយៗមានឱកាសស្មើគ្នា។",
    ],
    use: [
      "you test parsers, columns or UI fields against values of different widths.",
      "អ្នកសាកល្បងកម្មវិធីបកស្រាយ ជួរឈរ ឬវាល UI ជាមួយតម្លៃទទឹងផ្សេងគ្នា។",
    ],
    limit: limit(
      "The reported entropy counts the shortest length only. Variable length can leak information and does not make a value harder to guess than its shortest form.",
      "Entropy ដែលរាយការណ៍រាប់តែប្រវែងខ្លីបំផុត។ ប្រវែងប្រែប្រួលអាចលេចធ្លាយព័ត៌មាន ហើយមិនធ្វើឱ្យតម្លៃពិបាកទាយជាងទម្រង់ខ្លីបំផុតរបស់វាទេ។",
    ),
    options: [
      count(5),
      { name: "minLength", type: "number", default: 6, min: 1, max: 4096, desc: ["Shortest length.", "ប្រវែងខ្លីបំផុត។"] },
      { name: "maxLength", type: "number", default: 12, min: 1, max: 4096, desc: ["Longest length.", "ប្រវែងវែងបំផុត។"] },
      charsetOpt(MAIN, "alnum"),
      uniqueOpt,
    ],
    samples: [{ count: 5 }, { count: 4, minLength: 3, maxLength: 5, charset: "digits" }],
    related: ["fixed-length-id-generator", "random-id-generator", "id-length-analyzer"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) => emit(o, { alphabet: charsetOf(o, MAIN, "alnum"), defLen: 8, range: [6, 12] }),
  }),
  "prefix-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់មានបុព្វបទ",
    overview: [
      "Creates random IDs that start with a fixed prefix such as usr_ or ord_, so the kind of object is visible at a glance.",
      "បង្កើតលេខសម្គាល់ចៃដន្យដែលចាប់ផ្តើមដោយបុព្វបទថេរដូចជា usr_ ឬ ord_ ដើម្បីមើលឃើញប្រភេទវត្ថុភ្លាមៗ។",
    ],
    use: [
      "you want self-describing identifiers in logs and APIs, in the style of usr_ or inv_ keys.",
      "អ្នកចង់បានលេខសម្គាល់ដែលពណ៌នាខ្លួនឯងក្នុង log និង API តាមរចនាបថគន្លឹះ usr_ ឬ inv_។",
    ],
    limit: limit(
      "The prefix adds no randomness and is not secret. Entropy comes only from the random part.",
      "បុព្វបទមិនបន្ថែមភាពចៃដន្យ ហើយមិនសម្ងាត់ទេ។ Entropy មកពីផ្នែកចៃដន្យតែប៉ុណ្ណោះ។",
    ),
    options: [count(3), lengthOpt(16), prefixOpt("usr_"), charsetOpt(WITH_L, "lalnum"), uniqueOpt],
    samples: [{ count: 3 }, { count: 2, prefix: "inv_", length: 10, charset: "base58" }],
    related: ["suffix-id-generator", "typeid-generator", "pattern-based-id-generator"],
    refs: ["webcrypto", "typeid"],
    volatile: true,
    run: (o) => emit(o, { alphabet: charsetOf(o, WITH_L, "lalnum"), defLen: 16, prefix: "usr_" }),
  }),
  "suffix-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់មានបច្ច័យ",
    overview: [
      "Creates random IDs that end with a fixed suffix such as an environment tag or a file extension.",
      "បង្កើតលេខសម្គាល់ចៃដន្យដែលបញ្ចប់ដោយបច្ច័យថេរ ដូចជាស្លាកបរិស្ថាន ឬកន្ទុយឯកសារ។",
    ],
    use: [
      "you need names such as upload files or environment-tagged keys where the ending carries meaning.",
      "អ្នកត្រូវការឈ្មោះដូចជាឯកសារផ្ទុកឡើង ឬគន្លឹះមានស្លាកបរិស្ថាន ដែលចុងមានន័យ។",
    ],
    limit: limit(
      "The suffix adds no randomness. Control characters and line breaks are refused so every ID stays on one line.",
      "បច្ច័យមិនបន្ថែមភាពចៃដន្យទេ។ តួអក្សរបញ្ជា និងការចុះបន្ទាត់ត្រូវបានបដិសេធ ដើម្បីឱ្យលេខសម្គាល់នីមួយៗនៅលើបន្ទាត់តែមួយ។",
    ),
    options: [count(3), lengthOpt(16), suffixOpt("-dev"), charsetOpt(WITH_L, "lalnum"), uniqueOpt],
    samples: [{ count: 3 }, { count: 2, suffix: ".png", length: 12, charset: "hex" }],
    related: ["prefix-id-generator", "file-id-generator", "random-id-generator"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) => emit(o, { alphabet: charsetOf(o, WITH_L, "lalnum"), defLen: 16, suffix: "-dev" }),
  }),
  ...randomSpecialTools,
};
