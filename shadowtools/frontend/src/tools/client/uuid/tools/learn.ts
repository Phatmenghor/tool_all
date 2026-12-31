/* UUID & ID tools: Learning & References family (29 offline, searchable, bilingual reference tools). */
import { Opts } from "../../shared/opts";
import type { ReportData } from "../../shared/report";
import { defineTool, type IdOption, type IdTool, type Pair } from "../core/spec";
import { COMPARE_REFS } from "../reference/compare";
import { CONCEPT_REFS } from "../reference/concepts";
import { IDS1_REFS } from "../reference/ids1";
import { IDS2_REFS } from "../reference/ids2";
import { CHECK_ENTRIES, collisionEntries, entropyEntries } from "../reference/math";
import { PRACTICE_REFS } from "../reference/practices";
import type { Ref } from "../reference/types";
import { UUID_REFS } from "../reference/uuid";
import { UUID2_REFS } from "../reference/uuid2";

const searchOpt: IdOption = {
  name: "search",
  type: "text",
  default: "",
  desc: [
    "Filter entries by a word in the term, text, example or note; empty shows everything.",
    "ត្រងធាតុតាមពាក្យក្នុងពាក្យគន្លឹះ អត្ថបទ ឧទាហរណ៍ ឬកំណត់សម្គាល់ ទទេបង្ហាញទាំងអស់។",
  ],
};
const localeOpt: IdOption = {
  name: "locale",
  type: "select",
  default: "auto",
  options: [{ value: "auto" }, { value: "en" }, { value: "kh" }],
  desc: ["Language of the entries: auto follows the page language.", "ភាសានៃធាតុ៖ auto តាមភាសាទំព័រ។"],
};

const LIMIT: Pair = [
  "This is a summary of public specifications and may lag behind them; the linked primary source is authoritative. Generated identifiers are never officially assigned ones, and probabilities are estimates, never guarantees.",
  "នេះជាសេចក្តីសង្ខេបនៃការបញ្ជាក់សាធារណៈ ហើយអាចយឺតជាងប្រភព។ ប្រភពចម្បងដែលភ្ជាប់គឺជាសិទ្ធិអំណាច។ លេខសម្គាល់ដែលបង្កើតមិនមែនជាលេខដែលត្រូវបានកំណត់ជាផ្លូវការទេ ហើយប្រូបាប៊ីលីតេគឺជាការប៉ាន់ស្មាន មិនមែនការធានាទេ។",
];

const khHeadings: Record<string, string> = {
  "Version 4 (random)": "កំណែ 4 (ចៃដន្យ)",
  "Nil and Max UUID": "UUID ប្រភេទ Nil និង Max",
  "Version 1 layout": "រចនាសម្ព័ន្ធកំណែ 1",
  "Version 6 layout": "រចនាសម្ព័ន្ធកំណែ 6",
  "Version 7 layout": "រចនាសម្ព័ន្ធកំណែ 7",
  "Version 4 layout": "រចនាសម្ព័ន្ធកំណែ 4",
  "Version 8 layout": "រចនាសម្ព័ន្ធកំណែ 8",
  "Timestamp epochs": "ពេលចាប់ផ្តើមរាប់ត្រាពេលវេលា",
  "Monotonicity methods (v7)": "វិធីរក្សាលំដាប់កើនឡើង (v7)",
  "DNS namespace": "លំហឈ្មោះ DNS",
  "Hash input": "ទិន្នន័យបញ្ចូលសម្រាប់ hash",
  "Same input, same output": "ទិន្នន័យបញ្ចូលដូចគ្នា ផ្តល់លទ្ធផលដូចគ្នា",
  "Minting your own namespace": "ការបង្កើតលំហឈ្មោះផ្ទាល់ខ្លួន",
  "Namespace is not a registry": "លំហឈ្មោះមិនមែនជាបញ្ជីចុះឈ្មោះទេ",
  "Newer hash choices": "ជម្រើសមុខងារ hash ថ្មីៗ",
  "GUID and UUID": "GUID និង UUID",
  "Record layout": "រចនាសម្ព័ន្ធកំណត់ត្រា",
  "ToByteArray example": "ឧទាហរណ៍ ToByteArray",
  "Variant bits of legacy GUIDs": "ប៊ីតសម្គាល់ប្រភេទរងនៃ GUID ជំនាន់ចាស់",
  "SQL Server docs": "ឯកសារ SQL Server",
  "Interop byte swapping": "ការប្តូរលំដាប់បៃរវាងប្រព័ន្ធ",
  "NEWID and NEWSEQUENTIALID": "NEWID និង NEWSEQUENTIALID",
  "Monotonic mode": "របៀបរក្សាលំដាប់កើនឡើង",
  "ULID spec": "លក្ខណៈបច្ចេកទេស ULID",
  "Monotonic side effect": "ផលប៉ះពាល់នៃការរក្សាលំដាប់កើនឡើង",
  "Default alphabet": "សំណុំតួអក្សរលំនាំដើម",
  "Custom alphabet": "សំណុំតួអក្សរផ្ទាល់ខ្លួន",
  "No modulo bias": "គ្មានភាពលម្អៀងពីការយកសំណល់",
  "Case sensitive": "ប្រកាន់អក្សរធំតូច",
  "Default length": "ប្រវែងលំនាំដើម",
  "Worker ID assignment": "ការផ្តល់លេខសម្គាល់ដល់ worker",
  "Twitter epoch": "ពេលចាប់ផ្តើមរាប់របស់ Twitter",
  "Time range": "ចន្លោះពេល",
  "What it is": "និយមន័យ",
  "Machine ID": "លេខសម្គាល់ម៉ាស៊ីន",
  "Compared with Snowflake": "ការប្រៀបធៀបជាមួយ Snowflake",
  "Timestamp epoch": "ពេលចាប់ផ្តើមរាប់ត្រាពេលវេលា",
  "Text form": "ទម្រង់អត្ថបទ",
  "CUID (v1) status": "ស្ថានភាព CUID (v1)",
  "CUID2 length": "ប្រវែង CUID2",
  "Prefix rules": "ច្បាប់សម្រាប់បុព្វបទ",
  "UUID inside": "UUID នៅខាងក្នុង",
  "Why a prefix": "ហេតុអ្វីត្រូវប្រើបុព្វបទ",
  "Database storage": "ការរក្សាទុកក្នុងមូលដ្ឋានទិន្នន័យ",
  "Suffix encoding": "ការអ៊ិនកូដបច្ច័យ",
  "Nil value": "តម្លៃ Nil",
  "Node bits": "ប៊ីតសម្គាល់ថ្នាំង",
  "Default epoch": "ពេលចាប់ផ្តើមរាប់លំនាំដើម",
  "Extracting the time": "ការស្រង់ពេលវេលា",
  "Leases and reuse": "ការផ្តល់សិទ្ធិប្រើបណ្តោះអាសន្ន និងការប្រើឡើងវិញ",
  "Clock skew": "ភាពខុសគ្នារវាងម៉ោងនាឡិកា",
  "Clock moving backwards": "នាឡិកាដើរថយក្រោយ",
  "Unique by construction": "មិនស្ទួនតាមរបៀបបង្កើត",
  "Gaps are normal": "ការរំលងលេខជារឿងធម្មតា",
  "Gapless numbering": "ការដាក់លេខដោយមិនរំលង",
  "Business sequences": "លំដាប់លេខសម្រាប់អាជីវកម្ម",
  "Business information leak": "ការលេចធ្លាយព័ត៌មានអាជីវកម្ម",
  "Entropy and length": "អង់ត្រូពី និងប្រវែង",
  "Case sensitivity": "ការប្រកាន់អក្សរធំតូច",
  "Random source": "ប្រភពតម្លៃចៃដន្យ",
  "InnoDB clustered key": "សោជាក្រុមរបស់ InnoDB",
  "SQL Server clustered index": "លិបិក្រមជាក្រុមរបស់ SQL Server",
  "Index locality": "ភាពនៅជិតគ្នានៃធាតុក្នុងលិបិក្រម",
  "A common compromise": "ដំណោះស្រាយសម្របសម្រួលដែលប្រើញឹកញាប់",
  "Merging databases": "ការបញ្ចូលមូលដ្ឋានទិន្នន័យចូលគ្នា",
  "Random bits": "ប៊ីតចៃដន្យ",
  "Database support": "ការគាំទ្រពីមូលដ្ឋានទិន្នន័យ",
  "When to pick which": "ពេលណាគួរជ្រើសរើសមួយណា",
  "URLs and readability": "URL និងភាពងាយស្រួលអាន",
  "Uniqueness model": "វិធីធានាភាពមិនស្ទួន",
  "Clock dependence": "ការពឹងផ្អែកលើនាឡិកា",
  "Operations cost": "ចំណាយប្រតិបត្តិការ",
  "Rule of thumb": "គោលការណ៍ណែនាំទូទៅ",
  "Birthday bound formula": "រូបមន្តកំណត់ព្រំប្រូបាប៊ីលីតេតាមបញ្ហាថ្ងៃកំណើត",
  "Base64 URL alphabet (Nano ID default)": "សំណុំតួអក្សរ Base64 URL (លំនាំដើមរបស់ Nano ID)",
  "Entropy formula": "រូបមន្តអង់ត្រូពី",
  "Only random characters count": "រាប់តែតួអក្សរចៃដន្យប៉ុណ្ណោះ",
  "Valid is not issued": "ត្រឹមត្រូវមិនមានន័យថាបានចេញជាផ្លូវការទេ",
  "Always keep a unique constraint": "រក្សាលក្ខខណ្ឌហាមស្ទួនជានិច្ច",
  "Decide what uniqueness you need": "កំណត់វិសាលភាពដែលត្រូវការភាពមិនស្ទួន",
  "Never claim guaranteed uniqueness": "កុំអះអាងថាធានាភាពមិនស្ទួនដាច់ខាត",
  "Use a secure random source": "ប្រើប្រភពតម្លៃចៃដន្យដែលមានសុវត្ថិភាព",
  "Size the random part": "កំណត់ទំហំផ្នែកចៃដន្យ",
  "Think about index order": "ពិចារណាលំដាប់ក្នុងលិបិក្រម",
  "Do not leak what you must not": "កុំបញ្ចេញព័ត៌មានដែលត្រូវរក្សាការសម្ងាត់",
  "Test with fake clocks and seeds": "សាកល្បងជាមួយនាឡិកាក្លែងធ្វើ និងតម្លៃចាប់ផ្តើម",
};

function activeLocale(): "en" | "kh" {
  if (typeof document !== "undefined") {
    const lang = document.documentElement.lang.toLowerCase();
    if (lang.startsWith("km") || lang.startsWith("kh")) return "kh";
  }
  return "en";
}

/** Filters entries by the search text and renders the report; the same function drives every tool in the family. */
export function runReference(entries: readonly Ref[], o: Opts): ReportData {
  const query = (o.str("search", "") ?? "").trim().toLowerCase();
  const pick = o.choice("locale", ["auto", "en", "kh"] as const, "auto");
  const locale = pick === "auto" ? activeLocale() : pick;
  // English pages keep canonical terms even when the example requests a Khmer description.
  const khLabels = locale === "kh" && activeLocale() === "kh";
  const matches = entries
    .filter(([term, en, kh, example, notes]) => {
      const fields = [term, en, kh, example, notes];
      if (khLabels) fields.push(khHeadings[term] ?? "", khHeadings[notes] ?? "");
      return !query || fields.some((s) => s.toLowerCase().includes(query));
    })
    .map(([term, en, kh, example, notes]) => ({
      term: khLabels ? (khHeadings[term] ?? term) : term,
      description: locale === "kh" ? kh : en,
      ...(example ? { example } : {}),
      ...(notes ? { notes: khLabels ? (khHeadings[notes] ?? notes) : notes } : {}),
    }));
  return { locale, totalEntries: entries.length, matchCount: matches.length, matches };
}

interface Cfg {
  nameKh: string;
  overview: Pair;
  use: Pair;
  /** Searches for the two documentation samples. */
  search: readonly [string, string];
  related: readonly string[];
  refs: readonly string[];
  entries: () => readonly Ref[];
  limit?: Pair;
}

const make = (c: Cfg): IdTool =>
  defineTool({
    nameKh: c.nameKh,
    overview: c.overview,
    use: c.use,
    limit: c.limit ?? LIMIT,
    options: [searchOpt, localeOpt],
    samples: [{ search: c.search[0] }, { search: c.search[1], locale: "kh" }],
    related: c.related,
    refs: c.refs,
    run: (o) => runReference(c.entries(), o),
  });

const ALL: Record<string, readonly Ref[]> = {
  ...UUID_REFS,
  ...UUID2_REFS,
  ...IDS1_REFS,
  ...IDS2_REFS,
  ...CONCEPT_REFS,
  ...COMPARE_REFS,
  ...PRACTICE_REFS,
};
let collision: readonly Ref[] | undefined;
let entropy: readonly Ref[] | undefined;

/** All reference entries by slug, including the computed tables (used by tests and docs). */
export const referenceEntries = (slug: string): readonly Ref[] =>
  slug === "id-collision-probability-reference"
    ? (collision ??= collisionEntries())
    : slug === "id-entropy-reference"
      ? (entropy ??= entropyEntries())
      : slug === "check-digit-algorithms-reference"
        ? CHECK_ENTRIES
        : ALL[slug];

const defs: Record<string, Omit<Cfg, "entries">> = {
  "uuid-reference": {
    nameKh: "ឯកសារយោង UUID",
    overview: [
      "Searchable offline reference for what a UUID is: format, versions, variants, text and binary forms, storage and security notes.",
      "ឯកសារយោងអាចស្វែងរកបានក្រៅបណ្តាញអំពីអ្វីដែល UUID ជា៖ ទម្រង់ កំណែ variant ទម្រង់អត្ថបទ និងគោលពីរ ការទុក និងកំណត់សម្គាល់សុវត្ថិភាព។",
    ],
    use: ["Look up a UUID term quickly while designing a schema or reading a log.", "រកមើលពាក្យ UUID យ៉ាងលឿននៅពេលរចនា schema ឬអានកំណត់ហេតុ។"],
    search: ["variant", "nil"],
    related: ["uuid-rfc-9562-reference", "uuid-versions-comparison", "uuid-inspector"],
    refs: ["rfc9562", "rfc4122"],
  },
  "uuid-rfc-9562-reference": {
    nameKh: "ឯកសារយោង UUID RFC 9562",
    overview: [
      "Field layouts, bit tables, epochs, monotonicity methods and the changes from RFC 4122 in RFC 9562.",
      "រចនាសម្ព័ន្ធវាល តារាងប៊ីត epoch វិធីសាស្ត្រ monotonicity និងការផ្លាស់ប្តូរពី RFC 4122 ក្នុង RFC 9562។",
    ],
    use: [
      "Check a version layout or a bit position before writing or reviewing a UUID implementation.",
      "ពិនិត្យរចនាសម្ព័ន្ធកំណែ ឬទីតាំងប៊ីត មុនសរសេរ ឬពិនិត្យការអនុវត្ត UUID។",
    ],
    search: ["layout", "version 7"],
    related: ["uuid-reference", "uuid-versions-comparison", "uuid-inspector"],
    refs: ["rfc9562", "rfc4122"],
  },
  "uuid-versions-comparison": {
    nameKh: "ប្រៀបធៀបកំណែ UUID",
    overview: [
      "A row-by-row comparison of UUID versions 1 to 8: input, ordering, privacy, determinism, coordination and typical use.",
      "ការប្រៀបធៀបជាជួរៗនៃ UUID កំណែ ១ ដល់ ៨៖ ធាតុចូល លំដាប់ ភាពឯកជន ភាពកំណត់ ការសម្របសម្រួល និងការប្រើធម្មតា។",
    ],
    use: ["Pick a UUID version for a new system, with the trade-offs side by side.", "ជ្រើសកំណែ UUID សម្រាប់ប្រព័ន្ធថ្មី ដោយមានការដោះដូរដាក់ជាប់គ្នា។"],
    search: ["ordering", "privacy"],
    related: ["uuid-v4-vs-uuid-v7", "uuid-rfc-9562-reference", "uuid-reference"],
    refs: ["rfc9562", "rfc4122"],
  },
  "uuid-namespace-reference": {
    nameKh: "ឯកសារយោង Namespace UUID",
    overview: [
      "The four predefined namespace UUIDs (DNS, URL, OID, X.500), how version 3 and 5 hash them and how to mint your own namespace.",
      "namespace UUID ដែលកំណត់ជាមុនទាំងបួន (DNS, URL, OID, X.500) របៀបដែលកំណែ 3 និង 5 ហាសវា និងរបៀបបង្កើត namespace ផ្ទាល់ខ្លួន។",
    ],
    use: ["Copy a namespace UUID or check how a name-based UUID is built.", "ចម្លង namespace UUID ឬពិនិត្យរបៀបបង្កើត UUID ផ្អែកលើឈ្មោះ។"],
    search: ["DNS", "custom"],
    related: ["uuid-v5-generator", "namespace-uuid-generator", "uuid-namespace-inspector"],
    refs: ["rfc9562"],
  },
  "guid-reference": {
    nameKh: "ឯកសារយោង GUID",
    overview: [
      "Microsoft GUID details: mixed-endian layout, text formats D N B P X, Guid.NewGuid, CreateVersion7 and SQL Server ordering.",
      "ព័ត៌មាន GUID របស់ Microsoft៖ រចនាសម្ព័ន្ធ mixed-endian ទម្រង់អត្ថបទ D N B P X, Guid.NewGuid, CreateVersion7 និងលំដាប់ SQL Server។",
    ],
    use: [
      "Understand why a GUID looks different between .NET, SQL Server and other systems.",
      "យល់ពីមូលហេតុដែល GUID មើលទៅខុសគ្នារវាង .NET, SQL Server និងប្រព័ន្ធផ្សេង។",
    ],
    search: ["byte", "SQL Server"],
    related: ["guid-generator", "uuid-to-guid", "guid-to-uuid"],
    refs: ["guid", "sqlserver", "rfc9562"],
  },
  "ulid-reference": {
    nameKh: "ឯកសារយោង ULID",
    overview: [
      "ULID structure, Crockford base32 text form, sorting, monotonic mode, time range and limits.",
      "រចនាសម្ព័ន្ធ ULID ទម្រង់អត្ថបទ Crockford base32 ការតម្រៀប ម៉ូដ monotonic ជួរពេលវេលា និងដែនកំណត់។",
    ],
    use: ["Check how a ULID is built before storing, sorting or validating it.", "ពិនិត្យរបៀបបង្កើត ULID មុនពេលទុក តម្រៀប ឬផ្ទៀងផ្ទាត់។"],
    search: ["monotonic", "alphabet"],
    related: ["ulid-generator", "ulid-validator", "uuid-vs-ulid"],
    refs: ["ulid"],
  },
  "nano-id-reference": {
    nameKh: "ឯកសារយោង Nano ID",
    overview: [
      "Nano ID defaults, alphabet and length choices, secure randomness, collisions and environments.",
      "ការកំណត់លំនាំដើមរបស់ Nano ID ជម្រើស alphabet និងប្រវែង ភាពចៃដន្យសុវត្ថិភាព ការបុកគ្នា និងបរិស្ថាន។",
    ],
    use: [
      "Choose a length and alphabet for short random IDs and avoid common mistakes.",
      "ជ្រើសប្រវែង និង alphabet សម្រាប់ ID ចៃដន្យខ្លី ហើយជៀសវាងកំហុសទូទៅ។",
    ],
    search: ["alphabet", "length"],
    related: ["nano-id-generator", "nano-id-validator", "uuid-vs-nano-id"],
    refs: ["nanoid", "webcrypto"],
  },
  "snowflake-id-reference": {
    nameKh: "ឯកសារយោង Snowflake ID",
    overview: [
      "Snowflake 64-bit layout, epoch, worker IDs, clock rollback, throughput and JavaScript precision.",
      "រចនាសម្ព័ន្ធ ៦៤ ប៊ីតរបស់ Snowflake epoch worker ID ការថយក្រោយនាឡិកា កម្រិតដំណើរការ និងភាពជាក់លាក់ JavaScript។",
    ],
    use: ["Design or debug a Snowflake-style generator and decode its fields.", "រចនា ឬបំបាត់កំហុស generator ស្ទីល Snowflake និងឌិកូដវាលរបស់វា។"],
    search: ["worker", "epoch"],
    related: ["snowflake-id-generator", "snowflake-id-decoder", "uuid-vs-snowflake"],
    refs: ["snowflake"],
  },
  "sonyflake-id-reference": {
    nameKh: "ឯកសារយោង Sonyflake ID",
    overview: [
      "Sonyflake 39/8/16-bit layout, 10 ms time unit, lifetime, machine ID and differences from Snowflake.",
      "រចនាសម្ព័ន្ធ 39/8/16 ប៊ីតរបស់ Sonyflake ឯកតាពេលវេលា ១០ ms អាយុកាល លេខម៉ាស៊ីន និងភាពខុសគ្នាពី Snowflake។",
    ],
    use: ["Compare Sonyflake with Snowflake and size its capacity.", "ប្រៀបធៀប Sonyflake ជាមួយ Snowflake ហើយប៉ាន់ស្មានសមត្ថភាព។"],
    search: ["machine", "lifetime"],
    related: ["sonyflake-id-generator", "sonyflake-id-decoder", "snowflake-id-reference"],
    refs: ["sonyflake"],
  },
  "ksuid-reference": {
    nameKh: "ឯកសារយោង KSUID",
    overview: [
      "KSUID layout, custom epoch, base62 text form, second precision and size.",
      "រចនាសម្ព័ន្ធ KSUID epoch ផ្ទាល់ខ្លួន ទម្រង់អត្ថបទ base62 ភាពជាក់លាក់វិនាទី និងទំហំ។",
    ],
    use: ["Check how to store, sort and decode a KSUID.", "ពិនិត្យរបៀបទុក តម្រៀប និងឌិកូដ KSUID។"],
    search: ["epoch", "base62"],
    related: ["ksuid-generator", "ksuid-validator", "ksuid-timestamp-extractor"],
    refs: ["ksuid"],
  },
  "cuid-and-cuid2-reference": {
    nameKh: "ឯកសារយោង CUID និង CUID2",
    overview: [
      "CUID v1 (deprecated by its authors for security reasons) and CUID2 construction, length and use.",
      "CUID v1 (ត្រូវបានអ្នកនិពន្ធប្រកាសថាលែងណែនាំសម្រាប់ហេតុផលសុវត្ថិភាព) និងការសាងសង់ ប្រវែង និងការប្រើ CUID2។",
    ],
    use: ["Decide whether to keep old CUIDs or move to CUID2.", "សម្រេចថាតើត្រូវរក្សា CUID ចាស់ ឬប្តូរទៅ CUID2។"],
    search: ["deprecated", "length"],
    related: ["cuid-generator", "cuid2-generator", "cuid2-validator"],
    refs: ["cuid", "cuid2"],
  },
  "xid-reference": {
    nameKh: "ឯកសារយោង XID",
    overview: [
      "XID 12-byte layout, base32hex text form, sorting, capacity and privacy.",
      "រចនាសម្ព័ន្ធ ១២ បៃរបស់ XID ទម្រង់អត្ថបទ base32hex ការតម្រៀប សមត្ថភាព និងភាពឯកជន។",
    ],
    use: ["Decode and reason about an XID value.", "ឌិកូដ និងវិភាគតម្លៃ XID។"],
    search: ["layout", "sorting"],
    related: ["xid-generator", "xid-validator", "xid-decoder"],
    refs: ["xid"],
  },
  "typeid-reference": {
    nameKh: "ឯកសារយោង TypeID",
    overview: [
      "TypeID format, prefix rules, Crockford base32 suffix of a UUID and database storage.",
      "ទម្រង់ TypeID ច្បាប់បុព្វបទ បច្ច័យ Crockford base32 នៃ UUID និងការទុកក្នុងមូលដ្ឋានទិន្នន័យ។",
    ],
    use: [
      "Validate a TypeID by hand or design a prefix scheme for your entities.",
      "ផ្ទៀងផ្ទាត់ TypeID ដោយដៃ ឬរចនាគ្រោងការណ៍បុព្វបទសម្រាប់អង្គភាពរបស់អ្នក។",
    ],
    search: ["prefix", "suffix"],
    related: ["typeid-generator", "typeid-validator", "typeid-decoder"],
    refs: ["typeid"],
  },
  "tsid-reference": {
    nameKh: "ឯកសារយោង TSID",
    overview: [
      "TSID 42+22-bit layout, default epoch, Crockford text form, node bits and throughput.",
      "រចនាសម្ព័ន្ធ 42+22 ប៊ីតរបស់ TSID epoch លំនាំដើម ទម្រង់អត្ថបទ Crockford ប៊ីត node និងកម្រិតដំណើរការ។",
    ],
    use: ["Understand and size a TSID setup.", "យល់ និងប៉ាន់ស្មានទំហំការដំឡើង TSID។"],
    search: ["node", "epoch"],
    related: ["tsid-generator", "tsid-decoder", "snowflake-id-reference"],
    refs: ["tsid"],
  },
  "mongodb-objectid-reference": {
    nameKh: "ឯកសារយោង MongoDB ObjectId",
    overview: [
      "ObjectId 12-byte layout, timestamp, per-process random value, counter and ordering limits.",
      "រចនាសម្ព័ន្ធ ១២ បៃរបស់ ObjectId timestamp តម្លៃចៃដន្យក្នុងមួយដំណើរការ ឧបករណ៍រាប់ និងដែនកំណត់លំដាប់។",
    ],
    use: ["Decode an ObjectId or choose between it and a UUID.", "ឌិកូដ ObjectId ឬជ្រើសរវាងវា និង UUID។"],
    search: ["timestamp", "counter"],
    related: ["objectid-generator", "objectid-validator", "objectid-timestamp-extractor"],
    refs: ["objectid"],
  },
  "distributed-id-reference": {
    nameKh: "ឯកសារយោង ID ចែកចាយ",
    overview: [
      "Coordination, worker ID assignment, leases, clock skew, sequence exhaustion and safety nets for distributed IDs.",
      "ការសម្របសម្រួល ការចាត់តាំង worker ID lease ការរសាត់នាឡិកា ការអស់លំដាប់ និងសំណាញ់សុវត្ថិភាពសម្រាប់ ID ចែកចាយ។",
    ],
    use: ["Review a design for generating IDs on many machines.", "ពិនិត្យការរចនាសម្រាប់បង្កើត ID លើម៉ាស៊ីនច្រើន។"],
    search: ["clock", "worker"],
    related: ["snowflake-id-reference", "distributed-id-collision-calculator", "distributed-id-capacity-calculator"],
    refs: ["snowflake", "rfc9562"],
  },
  "sequential-id-reference": {
    nameKh: "ឯកសារយោង ID តាមលំដាប់",
    overview: [
      "Auto-increment and sequences: gaps, enumeration risk, integer ranges, business numbering and why browser-made sequences are not coordinated.",
      "Auto-increment និង sequence៖ ចន្លោះ ហានិភ័យការរាប់ ជួរចំនួនគត់ ការដាក់លេខអាជីវកម្ម និងមូលហេតុដែល sequence ពី browser មិនត្រូវបានសម្របសម្រួល។",
    ],
    use: ["Decide when a plain counter is enough and what its limits are.", "សម្រេចថាពេលណាឧបករណ៍រាប់ធម្មតាគ្រប់គ្រាន់ និងដែនកំណត់របស់វា។"],
    search: ["gap", "business"],
    related: ["uuid-vs-auto-increment", "database-primary-key-reference", "random-id-reference"],
    refs: ["pgseq", "mysql"],
  },
  "random-id-reference": {
    nameKh: "ឯកសារយោង ID ចៃដន្យ",
    overview: [
      "Secure randomness, entropy, collisions, modulo bias, alphabets and the difference between an ID and a token.",
      "ភាពចៃដន្យសុវត្ថិភាព entropy ការបុកគ្នា modulo bias alphabet និងភាពខុសគ្នារវាងលេខសម្គាល់ និង token។",
    ],
    use: ["Check a random ID design before shipping it.", "ពិនិត្យការរចនា ID ចៃដន្យមុនបញ្ចេញ។"],
    search: ["entropy", "secure"],
    related: ["id-entropy-reference", "id-collision-probability-reference", "nano-id-reference"],
    refs: ["webcrypto", "nistrandom", "nodecrypto"],
  },
  "time-sortable-id-reference": {
    nameKh: "ឯកសារយោង ID តម្រៀបតាមពេល",
    overview: [
      "How UUIDv6/v7, ULID, KSUID, XID, ObjectId, Snowflake and TSID sort by time, with precision, clock skew and range limits.",
      "របៀបដែល UUIDv6/v7, ULID, KSUID, XID, ObjectId, Snowflake និង TSID តម្រៀបតាមពេល រួមទាំងភាពជាក់លាក់ ការរសាត់នាឡិកា និងដែនកំណត់ជួរ។",
    ],
    use: ["Compare time-ordered schemes and their ordering guarantees.", "ប្រៀបធៀបគ្រោងការណ៍តម្រៀបតាមពេល និងការធានាលំដាប់របស់ពួកវា។"],
    search: ["k-sortable", "clock"],
    related: ["uuid-v4-vs-uuid-v7", "uuid-vs-ulid", "distributed-id-reference"],
    refs: ["rfc9562", "ulid", "ksuid"],
  },
  "database-primary-key-reference": {
    nameKh: "ឯកសារយោងគន្លឹះចម្បងមូលដ្ឋានទិន្នន័យ",
    overview: [
      "Choosing primary keys: surrogate versus natural, identity versus UUID, column types per database, clustered index effects and public versus internal IDs.",
      "ការជ្រើសគន្លឹះចម្បង៖ surrogate ធៀបនឹង natural identity ធៀបនឹង UUID ប្រភេទជួរឈរតាមមូលដ្ឋានទិន្នន័យ ឥទ្ធិពល clustered index និង ID សាធារណៈធៀបនឹងខាងក្នុង។",
    ],
    use: [
      "Pick a primary key type for PostgreSQL, MySQL, SQL Server, SQLite or Oracle.",
      "ជ្រើសប្រភេទគន្លឹះចម្បងសម្រាប់ PostgreSQL, MySQL, SQL Server, SQLite ឬ Oracle។",
    ],
    search: ["clustered", "UUID_TO_BIN"],
    related: ["uuid-vs-auto-increment", "uuid-v4-vs-uuid-v7", "unique-id-generation-best-practices"],
    refs: ["pguuid", "mysql", "sqlserver", "sqlite", "oracle"],
  },
  "uuid-vs-auto-increment": {
    nameKh: "UUID ធៀបនឹង Auto Increment",
    overview: [
      "Balanced comparison of UUID and auto-increment keys: size, coordination, locality, privacy, merging and ordering.",
      "ការប្រៀបធៀបមានតុល្យភាពរវាងគន្លឹះ UUID និង auto-increment៖ ទំហំ ការសម្របសម្រួល locality ភាពឯកជន ការបញ្ចូលគ្នា និងលំដាប់។",
    ],
    use: ["Weigh both options for a new table and see a common compromise.", "ថ្លឹងជម្រើសទាំងពីរសម្រាប់តារាងថ្មី ហើយមើលការសម្របសម្រួលទូទៅ។"],
    search: ["index", "merging"],
    related: ["database-primary-key-reference", "sequential-id-reference", "uuid-v4-vs-uuid-v7"],
    refs: ["pguuid", "pgseq", "mysql"],
  },
  "uuid-vs-ulid": {
    nameKh: "UUID ធៀបនឹង ULID",
    overview: [
      "Side-by-side comparison of UUID and ULID: standardization, text form, ordering, random bits and database support.",
      "ការប្រៀបធៀបដាក់ជាប់គ្នារវាង UUID និង ULID៖ ស្តង់ដារ ទម្រង់អត្ថបទ លំដាប់ ប៊ីតចៃដន្យ និងការគាំទ្រមូលដ្ឋានទិន្នន័យ។",
    ],
    use: ["Choose between UUIDv7 and ULID for time-ordered keys.", "ជ្រើសរវាង UUIDv7 និង ULID សម្រាប់គន្លឹះតម្រៀបតាមពេល។"],
    search: ["random bits", "database"],
    related: ["ulid-reference", "uuid-v4-vs-uuid-v7", "time-sortable-id-reference"],
    refs: ["rfc9562", "ulid"],
  },
  "uuid-vs-nano-id": {
    nameKh: "UUID ធៀបនឹង Nano ID",
    overview: [
      "Side-by-side comparison of UUID and Nano ID: length, alphabet, randomness, storage, validation and ecosystem.",
      "ការប្រៀបធៀបដាក់ជាប់គ្នារវាង UUID និង Nano ID៖ ប្រវែង alphabet ភាពចៃដន្យ ការទុក ការផ្ទៀងផ្ទាត់ និងប្រព័ន្ធអេកូឡូស៊ី។",
    ],
    use: ["Decide between a standard UUID and a short random string.", "សម្រេចរវាង UUID ស្តង់ដារ និងខ្សែអក្សរចៃដន្យខ្លី។"],
    search: ["length", "alphabet"],
    related: ["nano-id-reference", "uuid-v4-vs-uuid-v7", "random-id-reference"],
    refs: ["nanoid", "rfc9562"],
  },
  "uuid-vs-snowflake": {
    nameKh: "UUID ធៀបនឹង Snowflake",
    overview: [
      "Side-by-side comparison of UUID and Snowflake IDs: size, uniqueness model, coordination, clock dependence and operations.",
      "ការប្រៀបធៀបដាក់ជាប់គ្នារវាង UUID និង Snowflake ID៖ ទំហំ ម៉ូដែលភាពតែមួយគត់ ការសម្របសម្រួល ការពឹងលើនាឡិកា និងប្រតិបត្តិការ។",
    ],
    use: ["Choose between 128-bit UUIDs and 64-bit Snowflake IDs.", "ជ្រើសរវាង UUID ១២៨ ប៊ីត និង Snowflake ID ៦៤ ប៊ីត។"],
    search: ["coordination", "clock"],
    related: ["snowflake-id-reference", "uuid-v4-vs-uuid-v7", "distributed-id-reference"],
    refs: ["snowflake", "rfc9562"],
  },
  "uuid-v4-vs-uuid-v7": {
    nameKh: "UUID v4 ធៀបនឹង UUID v7",
    overview: [
      "Side-by-side comparison of random UUIDv4 and time-ordered UUIDv7: ordering, locality, privacy, guessability and support.",
      "ការប្រៀបធៀបដាក់ជាប់គ្នារវាង UUIDv4 ចៃដន្យ និង UUIDv7 តម្រៀបតាមពេល៖ លំដាប់ locality ភាពឯកជន ភាពអាចទាយបាន និងការគាំទ្រ។",
    ],
    use: ["Decide which version to use for new database keys.", "សម្រេចថាត្រូវប្រើកំណែណាសម្រាប់គន្លឹះមូលដ្ឋានទិន្នន័យថ្មី។"],
    search: ["locality", "privacy"],
    related: ["uuid-versions-comparison", "uuid-v4-generator", "uuid-v7-generator"],
    refs: ["rfc9562"],
  },
  "id-collision-probability-reference": {
    nameKh: "ឯកសារយោងប្រូបាប៊ីលីតេការបុកគ្នា ID",
    overview: [
      "Birthday bound formula and a table of collision probabilities for 1e3 to 1e12 values over 64, 96, 122 and 128 bits, calculated in code.",
      "រូបមន្ត birthday bound និងតារាងប្រូបាប៊ីលីតេការបុកគ្នាសម្រាប់តម្លៃ 1e3 ដល់ 1e12 លើ ៦៤ ៩៦ ១២២ និង ១២៨ ប៊ីត ដែលគណនាក្នុងកូដ។",
    ],
    use: ["See how likely a collision is for your volume and ID size.", "មើលថាការបុកគ្នាទំនងប៉ុនណាសម្រាប់បរិមាណ និងទំហំ ID របស់អ្នក។"],
    search: ["122 bits", "formula"],
    related: ["uuid-collision-probability-calculator", "id-entropy-reference", "distributed-id-collision-calculator"],
    refs: ["birthday", "rfc9562"],
    limit: [
      "Values are probability estimates for uniformly random IDs, never a guarantee of uniqueness. A weak random source or copied values change the result. The linked primary source is authoritative.",
      "តម្លៃគឺជាការប៉ាន់ស្មានប្រូបាប៊ីលីតេសម្រាប់ ID ចៃដន្យស្មើគ្នា មិនមែនការធានាភាពតែមួយគត់ទេ។ ប្រភពចៃដន្យខ្សោយ ឬតម្លៃចម្លងប្តូរលទ្ធផល។ ប្រភពចម្បងដែលភ្ជាប់គឺជាសិទ្ធិអំណាច។",
    ],
  },
  "id-entropy-reference": {
    nameKh: "ឯកសារយោង Entropy ID",
    overview: [
      "Bits per character for common alphabets and the length needed to reach 64, 96, 122 or 128 bits, calculated in code.",
      "ប៊ីតក្នុងមួយតួអក្សរសម្រាប់ alphabet ទូទៅ និងប្រវែងដែលត្រូវការដើម្បីឈានដល់ ៦៤ ៩៦ ១២២ ឬ ១២៨ ប៊ីត ដែលគណនាក្នុងកូដ។",
    ],
    use: ["Pick a length and alphabet for a random ID of a target strength.", "ជ្រើសប្រវែង និង alphabet សម្រាប់ ID ចៃដន្យនៃកម្លាំងគោលដៅ។"],
    search: ["base64", "formula"],
    related: ["id-entropy-calculator", "random-id-reference", "id-collision-probability-reference"],
    refs: ["nistrandom", "webcrypto"],
  },
  "check-digit-algorithms-reference": {
    nameKh: "ឯកសារយោងក្បួនដោះស្រាយខ្ទង់ត្រួតពិនិត្យ",
    overview: [
      "Luhn, Verhoeff, Damm, GS1 mod 10, ISBN-10, ISBN-13 and ISSN mod 11 with small worked examples.",
      "Luhn, Verhoeff, Damm, GS1 mod 10, ISBN-10, ISBN-13 និង ISSN mod 11 ជាមួយឧទាហរណ៍តូចៗ។",
    ],
    use: ["Check how a check digit is computed and what it can and cannot detect.", "ពិនិត្យរបៀបគណនាខ្ទង់ត្រួតពិនិត្យ និងអ្វីដែលវាអាច និងមិនអាចរកឃើញ។"],
    search: ["Luhn", "ISBN"],
    related: ["luhn-check-digit-calculator", "gs1-check-digit-calculator", "isbn-13-generator-validator"],
    refs: ["luhn", "verhoeff", "damm", "gs1", "isbn", "issn"],
  },
  "unique-id-generation-best-practices": {
    nameKh: "ការអនុវត្តល្អបំផុតក្នុងការបង្កើត ID តែមួយគត់",
    overview: [
      "A checklist for generating unique IDs: constraints, secure randomness, sizing, storage, ordering, privacy, clocks and testing.",
      "បញ្ជីត្រួតពិនិត្យសម្រាប់បង្កើត ID តែមួយគត់៖ លក្ខខណ្ឌ ភាពចៃដន្យសុវត្ថិភាព ទំហំ ការទុក លំដាប់ ភាពឯកជន នាឡិកា និងការសាកល្បង។",
    ],
    use: ["Review an ID design against a short, practical list before release.", "ពិនិត្យការរចនា ID ប្រឆាំងនឹងបញ្ជីខ្លីជាក់ស្តែងមុនបញ្ចេញ។"],
    search: ["constraint", "random"],
    related: ["database-primary-key-reference", "random-id-reference", "distributed-id-reference"],
    refs: ["rfc9562", "nistrandom", "webcrypto"],
  },
};

export const learnTools: Record<string, IdTool> = Object.fromEntries(
  Object.entries(defs).map(([slug, d]) => [slug, make({ ...d, entries: () => referenceEntries(slug) })]),
);
