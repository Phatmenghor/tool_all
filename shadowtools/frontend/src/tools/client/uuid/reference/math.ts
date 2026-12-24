/* Reference data: collision probability and entropy tables are computed from formulas; check digit entries carry worked examples. */
import type { Ref } from "./types";

// ------------------------------------------------------------------------------------------------- collision probability
/** Birthday bound with exact log-space math: p = 1 - exp(-n(n-1) / (2 * 2^bits)). */
export function collisionProbability(n: number, bits: number): number {
  if (n < 2) return 0;
  const logX = Math.log(n) + Math.log(n - 1) - Math.LN2 - bits * Math.LN2;
  return -Math.expm1(-Math.exp(logX));
}

/** Number of values after which a collision has probability 50%: about sqrt(2 ln 2 * 2^bits). */
export function halfCollisionValues(bits: number): number {
  return Math.sqrt(2 * Math.LN2) * Math.pow(2, bits / 2);
}

const fmtProb = (p: number): string => (p === 0 ? "0" : p > 0.999999 ? "> 0.999999" : p < 1e-300 ? "< 1e-300" : p.toExponential(2));
const fmtN = (n: number): string => n.toExponential(0).replace("e+", "e");

export const COLLISION_COUNTS = [1e3, 1e6, 1e9, 1e12] as const;
export const COLLISION_BITS = [64, 96, 122, 128] as const;

export function collisionEntries(): Ref[] {
  const rows: Ref[] = [
    [
      "Birthday bound formula",
      "For n random values in a space of N = 2^b possibilities, the chance of at least one collision is p = 1 - exp(-n(n-1) / (2N)), about n^2 / (2N) when small. It is a probability estimate for uniformly random values, never a guarantee.",
      "សម្រាប់តម្លៃចៃដន្យ n ក្នុងលំហ N = 2^b លទ្ធភាព ឱកាសយ៉ាងហោចណាស់ការបុកគ្នាមួយគឺ p = 1 - exp(-n(n-1) / (2N)) ប្រហែល n^2 / (2N) ពេលតូច។ វាជាការប៉ាន់ស្មានប្រូបាប៊ីលីតេសម្រាប់តម្លៃចៃដន្យស្មើគ្នា មិនមែនការធានាទេ។",
      "p = 1 - exp(-n(n-1) / 2^(b+1))",
      "birthday problem",
    ],
    [
      "Rule of thumb",
      "A collision becomes about as likely as not (50%) after roughly 1.18 x 2^(b/2) values. For 122 bits that is about 2.7e18 values; for 64 bits about 5.1e9.",
      "ការបុកគ្នាក្លាយជាទំនងស្មើនឹងមិនទំនង (៥០%) បន្ទាប់ពីប្រហែល 1.18 x 2^(b/2) តម្លៃ។ សម្រាប់ ១២២ ប៊ីត នោះប្រហែល 2.7e18 តម្លៃ។ សម្រាប់ ៦៤ ប៊ីត ប្រហែល 5.1e9។",
      "",
      "birthday problem",
    ],
    [
      "Not a guarantee",
      "Even a very small probability is not zero. A weak random source, bugs or copied values can cause collisions far above these numbers. Keep a unique constraint.",
      "សូម្បីតែប្រូបាប៊ីលីតេតូចខ្លាំងក៏មិនមែនសូន្យដែរ។ ប្រភពចៃដន្យខ្សោយ កំហុស ឬតម្លៃចម្លងអាចបណ្តាលឱ្យមានការបុកគ្នាខ្ពស់ជាងលេខទាំងនេះឆ្ងាយ។ រក្សាលក្ខខណ្ឌតែមួយគត់។",
      "",
      "best practice",
    ],
    [
      "Which bits to use",
      "Random bits by scheme: UUIDv4 122, UUIDv7 74 (per millisecond), ULID 80 (per millisecond), default Nano ID 126, KSUID 128 (per second). Time-based schemes only compete inside the same time tick.",
      "ប៊ីតចៃដន្យតាមគ្រោងការណ៍៖ UUIDv4 ១២២, UUIDv7 ៧៤ (ក្នុងមួយមីលីវិនាទី), ULID ៨០ (ក្នុងមួយមីលីវិនាទី), Nano ID លំនាំដើម ១២៦, KSUID ១២៨ (ក្នុងមួយវិនាទី)។ គ្រោងការណ៍ផ្អែកលើពេលវេលាប្រកួតប្រជែងតែក្នុង tick ពេលវេលាដូចគ្នា។",
      "",
      "schemes",
    ],
  ];
  for (const bits of COLLISION_BITS) {
    for (const n of COLLISION_COUNTS) {
      const p = fmtProb(collisionProbability(n, bits));
      rows.push([
        `${fmtN(n)} values, ${bits} bits`,
        `Probability of at least one collision among ${fmtN(n)} random values in a ${bits}-bit space: about ${p} (calculated estimate, not a guarantee).`,
        `ប្រូបាប៊ីលីតេនៃការបុកគ្នាយ៉ាងហោចណាស់មួយក្នុងចំណោមតម្លៃចៃដន្យ ${fmtN(n)} ក្នុងលំហ ${bits} ប៊ីត៖ ប្រហែល ${p} (ការប៉ាន់ស្មានដែលបានគណនា មិនមែនការធានាទេ)។`,
        `n=${fmtN(n)}, b=${bits}`,
        "computed",
      ]);
    }
  }
  return rows;
}

// ------------------------------------------------------------------------------------------------- entropy
export const ENTROPY_ALPHABETS: readonly { name: string; size: number; example: string }[] = [
  { name: "Decimal digits", size: 10, example: "0-9" },
  { name: "Hexadecimal", size: 16, example: "0-9 a-f" },
  { name: "Lowercase letters", size: 26, example: "a-z" },
  { name: "Crockford base32 (ULID, TSID, TypeID)", size: 32, example: "0-9 A-Z without I L O U" },
  { name: "Lowercase letters and digits (base36, CUID2)", size: 36, example: "0-9 a-z" },
  { name: "Base58 (Bitcoin alphabet)", size: 58, example: "0-9 A-Z a-z without 0 O I l" },
  { name: "Base62", size: 62, example: "0-9 A-Z a-z" },
  { name: "Base64 URL alphabet (Nano ID default)", size: 64, example: "A-Z a-z 0-9 _ -" },
  { name: "Printable ASCII", size: 95, example: "space to ~" },
];

export const ENTROPY_TARGETS = [64, 96, 122, 128] as const;

export const bitsPerChar = (size: number): number => Math.log2(size);
export const charsForBits = (size: number, bits: number): number => Math.ceil(bits / Math.log2(size) - 1e-9);

export function entropyEntries(): Ref[] {
  const rows: Ref[] = [
    [
      "Entropy formula",
      "A uniformly random value from an alphabet of size A carries log2(A) bits per character, so L characters carry L x log2(A) bits. The number of possible values is A^L.",
      "តម្លៃចៃដន្យស្មើគ្នាពី alphabet ទំហំ A ផ្ទុក log2(A) ប៊ីតក្នុងមួយតួអក្សរ ដូច្នេះ L តួអក្សរផ្ទុក L x log2(A) ប៊ីត។ ចំនួនតម្លៃអាចមានគឺ A^L។",
      "bits = L x log2(A)",
      "Shannon",
    ],
    [
      "Only random characters count",
      "The formula applies to characters chosen uniformly and independently by a secure random source. Fixed prefixes, check digits and time fields add length but not entropy.",
      "រូបមន្តអនុវត្តចំពោះតួអក្សរដែលជ្រើសស្មើគ្នា និងឯករាជ្យដោយប្រភពចៃដន្យសុវត្ថិភាព។ បុព្វបទថេរ ខ្ទង់ត្រួតពិនិត្យ និងវាលពេលវេលាបន្ថែមប្រវែង ប៉ុន្តែមិនបន្ថែម entropy ទេ។",
      "",
      "scope",
    ],
    [
      "Case folding loses bits",
      "If a system ignores case, a mixed-case alphabet of 62 symbols behaves like 36, so the entropy per character falls from about 5.95 to 5.17 bits.",
      "ប្រសិនបើប្រព័ន្ធមិនប្រកាន់អក្សរធំតូច alphabet លាយ ៦២ និមិត្តសញ្ញាដើរដូច ៣៦ ដូច្នេះ entropy ក្នុងមួយតួអក្សរធ្លាក់ពីប្រហែល 5.95 ទៅ 5.17 ប៊ីត។",
      "",
      "storage",
    ],
    [
      "Reference sizes",
      "UUIDv4 carries 122 random bits, a default Nano ID 126 bits (21 x 6), a UUID or 16 random bytes 128 bits. 64 bits is far too small to be unguessable at scale.",
      "UUIDv4 ផ្ទុកប៊ីតចៃដន្យ ១២២ Nano ID លំនាំដើម ១២៦ ប៊ីត (21 x 6) UUID ឬបៃចៃដន្យ ១៦ មាន ១២៨ ប៊ីត។ ៦៤ ប៊ីតតូចពេកដើម្បីមិនអាចទាយបានក្នុងទំហំធំ។",
      "",
      "schemes",
    ],
    [
      "Entropy is not unguessability alone",
      "More bits reduce guessing and collisions, but only if the generator is secure. A predictable random source can make a long ID easy to guess.",
      "ប៊ីតច្រើនជាងកាត់បន្ថយការទាយ និងការបុកគ្នា ប៉ុន្តែតែប្រសិនបើ generator សុវត្ថិភាព។ ប្រភពចៃដន្យដែលអាចទាយបានអាចធ្វើឱ្យ ID វែងងាយទាយ។",
      "",
      "security",
    ],
  ];
  for (const a of ENTROPY_ALPHABETS) {
    const counts = ENTROPY_TARGETS.map((b) => `${b} bits: ${charsForBits(a.size, b)}`).join(", ");
    rows.push([
      a.name,
      `${a.size} symbols (${a.example}), ${bitsPerChar(a.size).toFixed(3)} bits per character. Characters needed for ${counts}.`,
      `${a.size} និមិត្តសញ្ញា (${a.example}) ${bitsPerChar(a.size).toFixed(3)} ប៊ីតក្នុងមួយតួអក្សរ។ តួអក្សរដែលត្រូវការសម្រាប់ ${ENTROPY_TARGETS.map((b) => `${b} ប៊ីត៖ ${charsForBits(a.size, b)}`).join(", ")}។`,
      `${a.size} symbols`,
      "computed",
    ]);
  }
  return rows;
}

// ------------------------------------------------------------------------------------------------- check digits (examples are verified by tests)
export const CHECK_EXAMPLES = {
  luhn: { payload: "7992739871", check: "3" },
  verhoeff: { payload: "236", check: "3" },
  damm: { payload: "572", check: "4" },
  gs1: { payload: "400638133393", check: "1" },
  isbn13: { payload: "978030640615", check: "7" },
  isbn10: { payload: "030640615", check: "2" },
  issn: { payload: "0378595", check: "5" },
} as const;

export const CHECK_ENTRIES: readonly Ref[] = [
  [
    "Why check digits exist",
    "A check digit is a redundant final digit that lets a system catch typing and scanning errors. It detects mistakes, it does not prove a number was issued or belongs to anyone.",
    "ខ្ទង់ត្រួតពិនិត្យគឺជាខ្ទង់ចុងក្រោយបន្ថែមដែលអនុញ្ញាតឱ្យប្រព័ន្ធចាប់កំហុសវាយ និងស្កេន។ វារកឃើញកំហុស វាមិនបញ្ជាក់ថាលេខត្រូវបានចេញ ឬជារបស់អ្នកណាទេ។",
    "",
    "overview",
  ],
  [
    "Luhn (mod 10)",
    "From the right, double every second digit (subtracting 9 when the result is over 9), add all digits, and the check digit makes the total a multiple of 10. Used by payment cards and IMEI. It catches all single-digit errors and most adjacent swaps, but not 09 and 90.",
    "ពីខាងស្តាំ ទ្វេដងខ្ទង់រៀងរាល់ពីរ (ដក ៩ នៅពេលលទ្ធផលលើស ៩) បូកខ្ទង់ទាំងអស់ ហើយខ្ទង់ត្រួតពិនិត្យធ្វើឱ្យផលបូកជាពហុគុណនៃ ១០។ ប្រើដោយកាតទូទាត់ និង IMEI។ វាចាប់កំហុសខ្ទង់តែមួយទាំងអស់ និងការប្តូរជាប់គ្នាភាគច្រើន ប៉ុន្តែមិនមែន 09 និង 90 ទេ។",
    "7992739871 -> check digit 3 (79927398713)",
    "Luhn",
  ],
  [
    "Verhoeff",
    "Uses the dihedral group D5 with permutation and multiplication tables. It detects all single-digit errors and all adjacent transpositions. Used in the Indian Aadhaar number.",
    "ប្រើក្រុម dihedral D5 ជាមួយតារាងវិលប្តូរ និងតារាងគុណ។ វារកឃើញកំហុសខ្ទង់តែមួយទាំងអស់ និងការប្តូរជាប់គ្នាទាំងអស់។ ប្រើក្នុងលេខ Aadhaar របស់ឥណ្ឌា។",
    "236 -> check digit 3 (2363)",
    "Verhoeff",
  ],
  [
    "Damm",
    "Uses a quasigroup table of order 10 and a running interim digit that starts at 0. A number is valid when the final interim digit is 0. It catches all single-digit errors and adjacent transpositions with a single table.",
    "ប្រើតារាង quasigroup លំដាប់ ១០ និងខ្ទង់ជាបន្តបន្ទាប់ដែលចាប់ផ្តើមពី 0។ លេខត្រឹមត្រូវនៅពេលខ្ទង់ចុងក្រោយគឺ 0។ វាចាប់កំហុសខ្ទង់តែមួយ និងការប្តូរជាប់គ្នាទាំងអស់ដោយតារាងតែមួយ។",
    "572 -> check digit 4 (5724)",
    "Damm",
  ],
  [
    "GS1 modulo 10",
    "For EAN-13, UPC-A and GTIN, multiply digits from the right of the payload alternately by 3 and 1 starting with 3, add them, and the check digit brings the sum to a multiple of 10.",
    "សម្រាប់ EAN-13, UPC-A និង GTIN គុណខ្ទង់ពីខាងស្តាំនៃ payload ឆ្លាស់ដោយ 3 និង 1 ចាប់ផ្តើមពី 3 បូកវា ហើយខ្ទង់ត្រួតពិនិត្យនាំផលបូកទៅជាពហុគុណនៃ ១០។",
    "400638133393 -> check digit 1 (4006381333931)",
    "GS1",
  ],
  [
    "ISBN-13",
    "The first 12 digits are weighted 1 and 3 alternately from the left; the check digit completes a multiple of 10. This is the same rule as EAN-13, and ISBN-13 starts with 978 or 979.",
    "១២ ខ្ទង់ដំបូងមានទម្ងន់ 1 និង 3 ឆ្លាស់ពីខាងឆ្វេង។ ខ្ទង់ត្រួតពិនិត្យបំពេញពហុគុណនៃ ១០។ នេះជាច្បាប់ដូច EAN-13 ហើយ ISBN-13 ចាប់ផ្តើមដោយ 978 ឬ 979។",
    "978030640615 -> check digit 7 (9780306406157)",
    "ISBN",
  ],
  [
    "ISBN-10",
    "Weight the first 9 digits 10 down to 2, add them, and choose the check digit so the total is a multiple of 11. A result of 10 is written as X.",
    "ដាក់ទម្ងន់ ៩ ខ្ទង់ដំបូង ១០ ចុះដល់ ២ បូកវា ហើយជ្រើសខ្ទង់ត្រួតពិនិត្យដើម្បីឱ្យផលបូកជាពហុគុណនៃ ១១។ លទ្ធផល ១០ សរសេរជា X។",
    "030640615 -> check digit 2 (0306406152)",
    "ISBN",
  ],
  [
    "ISBN-10 to ISBN-13",
    "Prefix 978, drop the old check digit and compute the ISBN-13 check digit with the GS1 rule.",
    "បន្ថែមបុព្វបទ 978 ដកខ្ទង់ត្រួតពិនិត្យចាស់ ហើយគណនាខ្ទង់ត្រួតពិនិត្យ ISBN-13 តាមច្បាប់ GS1។",
    "0306406152 -> 9780306406157",
    "ISBN",
  ],
  [
    "ISSN",
    "Eight characters: weight the first 7 digits 8 down to 2, add them, and the check character makes the total a multiple of 11. A result of 10 is written as X.",
    "តួអក្សរ ៨៖ ដាក់ទម្ងន់ ៧ ខ្ទង់ដំបូង ៨ ចុះដល់ ២ បូកវា ហើយតួអក្សរត្រួតពិនិត្យធ្វើឱ្យផលបូកជាពហុគុណនៃ ១១។ លទ្ធផល ១០ សរសេរជា X។",
    "0378595 -> check digit 5 (0378-5955)",
    "ISSN",
  ],
  [
    "Modulo 10 and modulo 11 in general",
    "Weighted mod-10 and mod-11 schemes differ only in the weights and the modulus. Mod 11 detects more transpositions but needs a symbol such as X for the value 10.",
    "គ្រោងការណ៍ mod-10 និង mod-11 មានទម្ងន់ផ្សេងគ្នា ហើយមានម៉ូឌុលខុសគ្នាតែប៉ុណ្ណោះ។ Mod 11 រកឃើញការប្តូរច្រើនជាង ប៉ុន្តែត្រូវការនិមិត្តសញ្ញាដូចជា X សម្រាប់តម្លៃ ១០។",
    "",
    "weighted sums",
  ],
  [
    "Detection is limited",
    "Every check digit misses some errors. Mod 10 weights miss some swaps and double errors. Pick the algorithm the standard requires, do not invent one for a public identifier.",
    "ខ្ទង់ត្រួតពិនិត្យនីមួយៗខកខានកំហុសខ្លះ។ ទម្ងន់ Mod 10 ខកខានការប្តូរ និងកំហុសទ្វេខ្លះ។ ជ្រើសក្បួនដោះស្រាយដែលស្តង់ដារតម្រូវ កុំបង្កើតថ្មីសម្រាប់លេខសម្គាល់សាធារណៈ។",
    "",
    "limits",
  ],
  [
    "Valid is not issued",
    "A number with a correct check digit can still be unassigned. A generated EAN, ISBN or ISSN is a syntactically valid test number, not a registered one. Real numbers come from GS1, the ISBN agency or the ISSN centre.",
    "លេខដែលមានខ្ទង់ត្រួតពិនិត្យត្រឹមត្រូវអាចនៅតែមិនត្រូវបានកំណត់។ EAN, ISBN ឬ ISSN ដែលបង្កើតគឺជាលេខសាកល្បងត្រឹមត្រូវតាមវាក្យសម្ព័ន្ធ មិនមែនលេខចុះបញ្ជីទេ។ លេខពិតមកពី GS1 ទីភ្នាក់ងារ ISBN ឬមជ្ឈមណ្ឌល ISSN។",
    "",
    "generated, not assigned",
  ],
  [
    "Not a security feature",
    "Check digits are public algorithms. They do not authenticate a number or protect it from forgery.",
    "ខ្ទង់ត្រួតពិនិត្យជាក្បួនដោះស្រាយសាធារណៈ។ វាមិនផ្ទៀងផ្ទាត់លេខ ឬការពារវាពីការក្លែងបន្លំទេ។",
    "",
    "security",
  ],
];
