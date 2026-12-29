/* Khmer for the fixed words of UUID & ID reports. Engines build English notes and labels; when the page shows Khmer the finished
 * report goes through localizeIdResult(), which translates only the values of known descriptive fields. Identifiers, codes,
 * algorithm names, numbers and everything the visitor typed are never touched, and English output is returned unchanged. */
import { FileOut, TextOut, type EngineResult } from "../../shared/report";

/** True when the page shows Khmer (same test as runtimeT). */
export const khActive = (): boolean => typeof document !== "undefined" && document.documentElement.lang === "km";

/** Fields whose string values are descriptive words or sentences written by the engines. */
const FIELDS = new Set([
  "meaning", "note", "advice", "formulas", "strategy", "textLength", "ordering", "indexLocality", "coordination", "guessable",
  "reveals", "capacity", "use", "reason", "basis", "collisionProbability", "label", "kind", "status", "case", "earlier",
  "byteOrder", "sqlServerOrder", "pageSplitRisk", "example",
]);

const DICT: Record<string, string> = {
  // version / variant meanings
  "time-based (Gregorian)": "ផ្អែកលើពេលវេលា (ប្រតិទិនហ្គ្រេហ្គោរៀន)",
  "DCE security": "សុវត្ថិភាព DCE",
  "name-based MD5": "ផ្អែកលើឈ្មោះ MD5",
  random: "ចៃដន្យ",
  "name-based SHA-1": "ផ្អែកលើឈ្មោះ SHA-1",
  "reordered time-based": "ផ្អែកលើពេលវេលាដែលតម្រៀបឡើងវិញ",
  "Unix time-ordered": "តម្រៀបតាមពេលវេលា Unix",
  custom: "ផ្ទាល់ខ្លួន",
  "special value": "តម្លៃពិសេស",
  "NCS backward compatibility (0xxx)": "ត្រូវគ្នាជាមួយ NCS ចាស់ (0xxx)",
  "Microsoft GUID backward compatibility (110x)": "ត្រូវគ្នាជាមួយ GUID របស់ Microsoft ចាស់ (110x)",
  "Reserved for future definition (111x)": "បម្រុងទុកសម្រាប់និយមន័យអនាគត (111x)",
  // notes
  "this version carries no timestamp": "កំណែនេះមិនមានត្រាពេលវេលាទេ",
  "Birthday approximation 1 - exp(-n(n-1)/2N) for ideal uniform random bits: an estimate, not a guarantee of uniqueness.":
    "ការប៉ាន់ស្មានតាមបញ្ហាថ្ងៃកំណើត 1 - exp(-n(n-1)/2N) សម្រាប់ប៊ីតចៃដន្យស្មើគ្នាឥតខ្ចោះ៖ ជាការប៉ាន់ស្មាន មិនមែនការធានាភាពតែមួយគត់ទេ។",
  "Timings disabled.": "ការវាស់ពេលត្រូវបានបិទ។",
  "Timings measured with performance.now on this device.": "ពេលវេលាត្រូវបានវាស់ដោយ performance.now លើឧបករណ៍នេះ។",
  "Well-formed only: the check cannot tell whether the value was ever issued, and a generated value is not officially assigned.":
    "ពិនិត្យតែទម្រង់ប៉ុណ្ណោះ៖ ការពិនិត្យមិនអាចដឹងថាតម្លៃនេះធ្លាប់ត្រូវបានចេញឬអត់ទេ ហើយតម្លៃដែលបង្កើតមិនមែនជាតម្លៃដែលកំណត់ជាផ្លូវការទេ។",
  "Shape only: several formats can match one value.": "ពិនិត្យតែរូបរាងប៉ុណ្ណោះ៖ ទម្រង់ច្រើនអាចត្រូវនឹងតម្លៃតែមួយ។",
  "Theoretical maximum with perfect clocks and unique node numbers.": "អតិបរមាតាមទ្រឹស្តី ដោយមាននាឡិកាត្រឹមត្រូវ និងលេខ node ខុសៗគ្នា។",
  "Boundaries only: these IDs may never have been issued by any system.": "ព្រំដែនប៉ុណ្ណោះ៖ លេខសម្គាល់ទាំងនេះប្រហែលជាមិនធ្លាប់ត្រូវបានចេញដោយប្រព័ន្ធណាមួយទេ។",
  "Key bytes only: page fill factor, headers, alignment, compression and TOAST are not included.":
    "បៃគន្លឹះប៉ុណ្ណោះ៖ មិនរួមបញ្ចូលកត្តាបំពេញទំព័រ ផ្នែកក្បាល ការតម្រឹម ការបង្ហាប់ និង TOAST ទេ។",
  "General comparison, not a benchmark.": "ការប្រៀបធៀបទូទៅ មិនមែនជាការវាស់ស្ទង់ប្រសិទ្ធភាពទេ។",
  "Only the pasted list is examined: a value that exists elsewhere (another table, another run) cannot be seen.":
    "ពិនិត្យតែបញ្ជីដែលបានបិទភ្ជាប់ប៉ុណ្ណោះ៖ តម្លៃដែលមាននៅកន្លែងផ្សេង (តារាងផ្សេង ឬការដំណើរការផ្សេង) មិនអាចមើលឃើញទេ។",
  "A probability estimate for identifiers drawn uniformly at random, not a guarantee: a collision can happen at any time, and a low number does not make a duplicate impossible.":
    "ការប៉ាន់ស្មានប្រូបាប៊ីលីតេសម្រាប់លេខសម្គាល់ដែលជ្រើសចៃដន្យស្មើគ្នា មិនមែនការធានាទេ៖ ការប៉ះគ្នាអាចកើតឡើងគ្រប់ពេល ហើយលេខទាបមិនធ្វើឲ្យការស្ទួនមិនអាចកើតឡើងបានទេ។",
  "A line is counted once for every kind whose syntax it satisfies; shapes overlap, so this lists possibilities, not the producing system.":
    "បន្ទាត់មួយត្រូវបានរាប់ម្តងសម្រាប់គ្រប់ប្រភេទដែលវាត្រូវតាមវាក្យសម្ព័ន្ធ៖ រូបរាងត្រួតគ្នា ដូច្នេះនេះគ្រាន់តែជាលទ្ធភាព មិនមែនប្រព័ន្ធដែលបង្កើតវាទេ។",
  "Shannon entropy describes the sample you pasted; the theoretical figure assumes uniformly random independent characters. Neither measures how securely the values were generated.":
    "អង់ត្រូពី Shannon ពិពណ៌នាគំរូដែលអ្នកបិទភ្ជាប់ ចំណែកតួលេខទ្រឹស្តីសន្មតថាតួអក្សរចៃដន្យឯករាជ្យស្មើគ្នា។ ទាំងពីរមិនវាស់ថាតម្លៃត្រូវបានបង្កើតដោយសុវត្ថិភាពប៉ុនណាទេ។",
  "Syntax check only; a valid shape does not prove the value was ever issued.": "ពិនិត្យតែវាក្យសម្ព័ន្ធប៉ុណ្ណោះ៖ រូបរាងត្រឹមត្រូវមិនបញ្ជាក់ថាតម្លៃនេះធ្លាប់ត្រូវបានចេញទេ។",
  "Only the two pasted lists are compared; the preview shows the first 100 of each part, pick a view for the full list.":
    "ប្រៀបធៀបតែបញ្ជីទាំងពីរដែលបានបិទភ្ជាប់ប៉ុណ្ណោះ៖ ការមើលជាមុនបង្ហាញ 100 ដំបូងនៃផ្នែកនីមួយៗ សូមជ្រើសរើសទិដ្ឋភាពដើម្បីមើលបញ្ជីពេញ។",
  "Order by time needs an embedded timestamp; the clock of the generator may be wrong.":
    "ការតម្រៀបតាមពេលវេលាត្រូវការត្រាពេលវេលាដែលបង្កប់ក្នុងលេខសម្គាល់ ហើយនាឡិការបស់ឧបករណ៍បង្កើតអាចខុស។",
  "Approximation for uniformly random values; a probability, not a guarantee. Counters, nodes and clocks are not modelled.":
    "ការប៉ាន់ស្មានសម្រាប់តម្លៃចៃដន្យស្មើគ្នា៖ ជាប្រូបាប៊ីលីតេ មិនមែនការធានាទេ។ ឧបករណ៍រាប់ node និងនាឡិកាមិនត្រូវបានយកមកគណនាទេ។",
  // advice (DDL analyzer, id indexing analyzer)
  "Random key defaults scatter inserts over the whole index; a time-ordered key (UUIDv7, ULID, identity) keeps inserts near the end.":
    "តម្លៃលំនាំដើមចៃដន្យនៃគន្លឹះធ្វើឲ្យការបញ្ចូលរាយពាសពេញ index ទាំងមូល ចំណែកគន្លឹះតម្រៀបតាមពេលវេលា (UUIDv7, ULID, identity) រក្សាការបញ្ចូលនៅជិតចុង។",
  "UUID_TO_BIN(UUID()) without the swap flag puts the fast-changing time bits first: use UUID_TO_BIN(UUID(), 1).":
    "UUID_TO_BIN(UUID()) ដែលគ្មាន swap flag ដាក់ប៊ីតពេលវេលាដែលប្តូរលឿនមុនគេ៖ សូមប្រើ UUID_TO_BIN(UUID(), 1)។",
  "A 36 character text key is more than twice the size of a 16 byte UUID in the table and in every index that copies it.":
    "គន្លឹះអត្ថបទ 36 តួអក្សរមានទំហំលើសពីពីរដងនៃ UUID 16 បៃ ទាំងក្នុងតារាង និងក្នុងគ្រប់ index ដែលចម្លងវា។",
  "Sequential or time-ordered defaults insert at the end of the index.": "តម្លៃលំនាំដើមតាមលំដាប់ ឬតាមពេលវេលាបញ្ចូលនៅចុង index។",
  "A 32 bit key ends at about 2.1 billion (4.3 billion unsigned): check the growth rate.":
    "គន្លឹះ 32 ប៊ីតអស់នៅប្រហែល 2.1 ពាន់លាន (4.3 ពាន់លានគ្មានសញ្ញា)៖ សូមពិនិត្យអត្រាកំណើន។",
  "A clustered primary key on a GUID reorders the table on every insert unless the GUID is sequential.":
    "Primary key ប្រភេទ clustered លើ GUID តម្រៀបតារាងឡើងវិញរាល់ការបញ្ចូល លុះត្រាតែ GUID នោះតាមលំដាប់។",
  "Inserts land on random leaf pages: expect page splits, a lower fill factor (a textbook figure for random B-tree inserts is about 69%) and a hot working set the size of the whole index.":
    "ការបញ្ចូលធ្លាក់លើទំព័រស្លឹកចៃដន្យ៖ រំពឹងថានឹងមានការបំបែកទំព័រ កត្តាបំពេញទាបជាង (តួលេខក្នុងសៀវភៅសម្រាប់ការបញ្ចូល B-tree ចៃដន្យគឺប្រហែល 69%) និងសំណុំទិន្នន័យក្តៅធំស្មើ index ទាំងមូល។",
  "This is a static analysis of the pasted list: nothing is measured on a real index, and the order in the list is taken as the insert order.":
    "នេះជាការវិភាគឋិតិវន្តនៃបញ្ជីដែលបានបិទភ្ជាប់៖ គ្មានអ្វីត្រូវបានវាស់លើ index ពិតទេ ហើយលំដាប់ក្នុងបញ្ជីត្រូវបានចាត់ទុកជាលំដាប់បញ្ចូល។",
  "SQL Server compares uniqueidentifier by its last bytes first, so a list that ascends as text does not ascend there.":
    "SQL Server ប្រៀបធៀប uniqueidentifier ដោយចាប់ផ្តើមពីបៃចុងក្រោយ ដូច្នេះបញ្ជីដែលឡើងជាអត្ថបទមិនឡើងនៅទីនោះទេ។",
  "This is a static pattern check of the pasted text, not a parse of your schema and not a measurement of a real index.":
    "នេះជាការពិនិត្យលំនាំឋិតិវន្តនៃអត្ថបទដែលបានបិទភ្ជាប់ មិនមែនការវិភាគ schema របស់អ្នក ឬការវាស់ index ពិតទេ។",
  // formulas
  "key column = rows x bytes per key": "ជួរឈរគន្លឹះ = ជួរដេក x បៃក្នុងមួយគន្លឹះ",
  "primary key index = 0 (the clustered index is the table)": "index primary key = 0 (clustered index គឺជាតារាងខ្លួនឯង)",
  "primary key index = rows x bytes per key": "index primary key = ជួរដេក x បៃក្នុងមួយគន្លឹះ",
  "secondary indexes = rows x indexes x bytes per key (each entry carries the primary key)":
    "index បន្ទាប់បន្សំ = ជួរដេក x ចំនួន index x បៃក្នុងមួយគន្លឹះ (ធាតុនីមួយៗផ្ទុក primary key)",
  "secondary indexes = 0 (entries hold a row pointer, not the key)": "index បន្ទាប់បន្សំ = 0 (ធាតុផ្ទុកតម្រុយទៅជួរដេក មិនមែនគន្លឹះទេ)",
  "foreign keys = rows x child tables x child rows per parent x bytes per key x 2 (column and its index)":
    "foreign key = ជួរដេក x តារាងកូន x ជួរដេកកូនក្នុងមួយមេ x បៃក្នុងមួយគន្លឹះ x 2 (ជួរឈរ និង index របស់វា)",
  // comparison table
  "int identity": "identity ចំនួនគត់",
  "bigint identity": "identity ចំនួនគត់ធំ",
  "up to 10 digits": "រហូតដល់ 10 ខ្ទង់",
  "up to 19 digits": "រហូតដល់ 19 ខ្ទង់",
  "creation order": "តាមលំដាប់បង្កើត",
  "none (random)": "គ្មាន (ចៃដន្យ)",
  "creation time (millisecond)": "ពេលវេលាបង្កើត (មិល្លីវិនាទី)",
  "creation time (about millisecond)": "ពេលវេលាបង្កើត (ប្រហែលមិល្លីវិនាទី)",
  "excellent (append only)": "ល្អបំផុត (បន្ថែមនៅចុងប៉ុណ្ណោះ)",
  "poor (random page splits)": "ខ្សោយ (បំបែកទំព័រចៃដន្យ)",
  "good (mostly append)": "ល្អ (ភាគច្រើនបន្ថែមនៅចុង)",
  "central counter": "ឧបករណ៍រាប់កណ្តាល",
  none: "គ្មាន",
  "unique worker id per generator": "លេខសម្គាល់ worker តែមួយគត់ក្នុងមួយឧបករណ៍បង្កើត",
  "yes (sequential)": "បាន (តាមលំដាប់)",
  yes: "បាន",
  no: "មិនបាន",
  "partly (time, worker, sequence)": "មួយផ្នែក (ពេលវេលា worker លំដាប់)",
  "row count and growth rate": "ចំនួនជួរដេក និងអត្រាកំណើន",
  "nothing, 122 random bits": "គ្មានអ្វីទេ ប៊ីតចៃដន្យ 122",
  "creation time in clear text": "ពេលវេលាបង្កើតជាអត្ថបទច្បាស់",
  "creation time, worker and rate": "ពេលវេលាបង្កើត worker និងអត្រា",
  "about 2.1 billion signed": "ប្រហែល 2.1 ពាន់លាន (មានសញ្ញា)",
  "about 9.2 quintillion signed": "ប្រហែល 9.2 ពាន់ពាន់លានលាន (មានសញ្ញា)",
  "2^122 values, collisions improbable but possible": "តម្លៃ 2^122 ការប៉ះគ្នាស្ទើរតែមិនអាចកើតមាន ប៉ុន្តែអាចកើតមាន",
  "74 random bits per millisecond": "ប៊ីតចៃដន្យ 74 ក្នុងមួយមិល្លីវិនាទី",
  "80 random bits per millisecond": "ប៊ីតចៃដន្យ 80 ក្នុងមួយមិល្លីវិនាទី",
  "4096 ids per worker per millisecond (Twitter layout)": "លេខសម្គាល់ 4096 ក្នុងមួយ worker ក្នុងមួយមិល្លីវិនាទី (ប្លង់ Twitter)",
  // misc
  "regular items": "ទំនិញធម្មតា",
  "weighted modulus": "ម៉ូឌុលមានទម្ងន់",
  "matches no known identifier kind": "មិនត្រូវនឹងប្រភេទលេខសម្គាល់ណាមួយដែលស្គាល់ទេ",
  "unknown: pass the bits option": "មិនស្គាល់៖ សូមផ្តល់ជម្រើស bits",
  "bits option": "ជម្រើស bits",
  "not estimated (unknown random bits)": "មិនបានប៉ាន់ស្មាន (មិនស្គាល់ប៊ីតចៃដន្យ)",
  "1 (more values than possible distinct values)": "1 (តម្លៃច្រើនជាងចំនួនតម្លៃខុសគ្នាដែលអាចមាន)",
  "candidates, not issued": "ជាបេក្ខភាព មិនទាន់ត្រូវបានចេញ",
  "candidates, must be issued by a server": "ជាបេក្ខភាព ត្រូវតែចេញដោយម៉ាស៊ីនមេ",
  "generated, not sent": "បានបង្កើត មិនទាន់បានផ្ញើ",
  "not convertible": "មិនអាចបម្លែងបាន",
  lower: "អក្សរតូច",
  upper: "អក្សរធំ",
  mixed: "លាយ",
  equal: "ស្មើគ្នា",
  first: "ទីមួយ",
  second: "ទីពីរ",
  high: "ខ្ពស់",
  medium: "មធ្យម",
  low: "ទាប",
  deprecated: "ឈប់ប្រើ",
};

/** Substring rewrites for labels that wrap an identifier name: "CUID v1 (deprecated)", "UUID (any version)", "(21 characters)". */
const PARTS: [RegExp, string | ((...m: string[]) => string)][] = [
  [/^not a well-formed (.+)$/, (_m, k) => `មិនមែនជា ${localizeText(k)} ដែលមានទម្រង់ត្រឹមត្រូវទេ`],
  [/ \(any version\)/, " (កំណែណាមួយ)"],
  [/ \(deprecated\)/, " (ឈប់ប្រើ)"],
  [/ \((\d+) characters\)/, (_m, n) => ` (${n} តួអក្សរ)`],
  [/^(\d+) x (\d+) = ([\d,]+) per second per worker$/, (_m, a, b, c) => `${a} x ${b} = ${c} ក្នុងមួយវិនាទីក្នុងមួយ worker`],
  [/^(\d+) x (\d+) = ([\d,]+) per second$/, (_m, a, b, c) => `${a} x ${b} = ${c} ក្នុងមួយវិនាទី`],
  [/^(\d+) -> check digit (\d+) \((\d+)\)$/, (_m, a, d, f) => `${a} -> ខ្ទង់ត្រួតពិនិត្យ ${d} (${f})`],
];

function localizeText(s: string): string {
  const hit = DICT[s];
  if (hit !== undefined) return hit;
  let out = s;
  for (const [re, to] of PARTS) out = out.replace(re, to as never);
  return out;
}

function walk(v: unknown, translate: boolean): unknown {
  if (typeof v === "string") return translate ? localizeText(v) : v;
  if (Array.isArray(v)) return v.map((x) => walk(x, translate));
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = walk(x, FIELDS.has(k) || (translate && typeof x !== "object"));
    return out;
  }
  return v;
}

/** Khmer report when the page is Khmer; the very same object (English, byte-identical) otherwise. */
export function localizeIdResult(r: EngineResult): EngineResult {
  if (!khActive() || r instanceof FileOut) return r;
  if (r instanceof TextOut) {
    const meta = walk(r.meta ?? {}, false) as Record<string, unknown>;
    return new TextOut(r.text, r.filename, r.mime, meta);
  }
  return walk(r, false) as EngineResult;
}
