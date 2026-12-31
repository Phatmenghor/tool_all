/* Database ID tools, part 5: MongoDB ObjectId, Redis, storage size, key comparison and the indexing analyzer. */
import type { Opts } from "../../shared/opts";
import { generateChunked } from "../core/chunk";
import { env } from "../core/env";
import { LIMITS, fail } from "../core/errors";
import { iso } from "../core/ids/common";
import { ObjectIdState, decodeObjectId } from "../core/ids/objectid";
import { defineTool, out, countOpt, type IdTool } from "../core/spec";
import { isUuid, parseUuid } from "../core/uuid";
import { lineList } from "./barcode-common";
import { choiceOpt, intOpt } from "./database-sql";

// ------------------------------------------------------------------------------------------------- storage size
interface KeyType {
  type: string;
  bytes: number;
}
const KEY_TYPES: readonly KeyType[] = [
  { type: "int (4 bytes)", bytes: 4 },
  { type: "bigint / snowflake (8 bytes)", bytes: 8 },
  { type: "uuid / binary(16) / ULID as bytes", bytes: 16 },
  { type: "ulid as char(26)", bytes: 26 },
  { type: "char(36) ascii uuid", bytes: 36 },
  { type: "text uuid (36 bytes + 1 byte header)", bytes: 37 },
];
const UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];
export function humanBytes(n: bigint): string {
  let u = 0;
  while (u < UNITS.length - 1 && n >= 1024n ** BigInt(u + 1)) u += 1;
  return `${Number((n * 10n) / 1024n ** BigInt(u)) / 10} ${UNITS[u]}`;
}

export function storageRows(rows: bigint, secondary: bigint, children: bigint, engine: "innodb" | "postgresql") {
  const base = KEY_TYPES.find((k) => k.bytes === 8) as KeyType;
  const calc = (k: KeyType) => {
    const b = BigInt(k.bytes);
    const column = rows * b;
    const pkIndex = engine === "innodb" ? 0n : rows * b;
    const secondaryIdx = engine === "innodb" ? rows * secondary * b : 0n;
    const fk = rows * children * b * 2n;
    return { column, pkIndex, secondaryIdx, fk, total: column + pkIndex + secondaryIdx + fk };
  };
  const ref = calc(base).total;
  return KEY_TYPES.map((k) => {
    const c = calc(k);
    return {
      type: k.type,
      bytesPerKey: k.bytes,
      keyColumnBytes: String(c.column),
      primaryKeyIndexBytes: String(c.pkIndex),
      secondaryIndexBytes: String(c.secondaryIdx),
      foreignKeyBytes: String(c.fk),
      totalBytes: String(c.total),
      total: humanBytes(c.total),
      versusBigint: ref === 0n ? 1 : Number((c.total * 100n) / ref) / 100,
    };
  });
}

// ------------------------------------------------------------------------------------------------- indexing analyzer
const ULID = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i;
const classify = (id: string): string =>
  isUuid(id) ? "uuid" : ULID.test(id) ? "ulid" : /^[0-9]{1,19}$/.test(id) ? "integer" : /^[0-9a-fA-F]{16,64}$/.test(id) ? "hex" : "other";
const sortKey = (id: string, kind: string): bigint | string =>
  kind === "integer" ? BigInt(id) : kind === "uuid" ? parseUuidKey(id) : id.toUpperCase();
const parseUuidKey = (id: string): string => Array.from(parseUuid(id).bytes, (b) => b.toString(16).padStart(2, "0")).join("");

function entropyBits(values: readonly string[]): number {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let h = 0;
  for (const c of counts.values()) h -= (c / values.length) * Math.log2(c / values.length);
  return h;
}

export function analyzeIds(ids: readonly string[]) {
  const kinds = new Map<string, number>();
  for (const id of ids) kinds.set(classify(id), (kinds.get(classify(id)) ?? 0) + 1);
  const [kind, kindCount] = [...kinds.entries()].sort((a, b) => b[1] - a[1])[0];
  const comparable = ids.filter((id) => classify(id) === kind);
  const keys = comparable.map((id) => sortKey(id, kind));
  let up = 0;
  for (let i = 1; i < keys.length; i += 1) if (keys[i] >= keys[i - 1]) up += 1;
  const ratio = keys.length > 1 ? up / (keys.length - 1) : 1;
  const distinct = new Set(ids.map((i) => i.toLowerCase())).size;
  const heads = comparable.map((id) => (kind === "uuid" ? parseUuidKey(id) : id.toLowerCase()).slice(0, 4));
  const h4 = comparable.length > 1 ? entropyBits(heads) : 0;
  const maxBits = comparable.length > 1 ? Math.log2(comparable.length) : 1;
  const randomness = Math.min(1, h4 / maxBits);
  const risk = ratio >= 0.95 ? "low" : ratio >= 0.7 ? "medium" : "high";
  const versions: Record<string, number> = {};
  if (kind === "uuid")
    for (const id of comparable) versions[`v${parseUuid(id).bytes[6] >> 4}`] = (versions[`v${parseUuid(id).bytes[6] >> 4}`] ?? 0) + 1;
  return {
    mode: "ids",
    static: true,
    kind,
    mixed: kindCount < ids.length,
    count: ids.length,
    distinct,
    duplicates: ids.length - distinct,
    ascendingRatio: Math.round(ratio * 1000) / 1000,
    sortedAscending: ratio === 1,
    prefixEntropyBits: Math.round(h4 * 100) / 100,
    prefixRandomness: Math.round(randomness * 100) / 100,
    pageSplitRisk: risk,
    ...(kind === "uuid" ? { uuidVersions: versions } : {}),
    advice: [
      risk === "high"
        ? "Inserts land on random leaf pages: expect page splits, a lower fill factor (a textbook figure for random B-tree inserts is about 69%) and a hot working set the size of the whole index."
        : risk === "medium"
          ? "The order is only partly ascending: inserts are spread over several recent pages."
          : "Mostly ascending: inserts append near the right edge of the index, with few page splits.",
      "This is a static analysis of the pasted list: nothing is measured on a real index, and the order in the list is taken as the insert order.",
      ...(kind === "uuid"
        ? ["SQL Server compares uniqueidentifier by its last bytes first, so a list that ascends as text does not ascend there."]
        : []),
    ],
  };
}

const DDL_RULES: readonly { code: string; re: RegExp; severity: "warning" | "info" | "ok"; advice: string }[] = [
  {
    code: "random-uuid-default",
    re: /gen_random_uuid\s*\(|uuid_generate_v4\s*\(|\bNEWID\s*\(|\bSYS_GUID\s*\(|\bUUID_v4\s*\(/gi,
    severity: "warning",
    advice:
      "Random key defaults scatter inserts over the whole index; a time-ordered key (UUIDv7, ULID, identity) keeps inserts near the end.",
  },
  {
    code: "mysql-uuid-unswapped",
    re: /UUID_TO_BIN\s*\(\s*UUID\s*\(\s*\)\s*\)/gi,
    severity: "warning",
    advice: "UUID_TO_BIN(UUID()) without the swap flag puts the fast-changing time bits first: use UUID_TO_BIN(UUID(), 1).",
  },
  {
    code: "uuid-as-text",
    re: /\b(?:n?var)?char\s*\(\s*36\s*\)/gi,
    severity: "warning",
    advice: "A 36 character text key is more than twice the size of a 16 byte UUID in the table and in every index that copies it.",
  },
  {
    code: "sequential-default",
    re: /GENERATED\s+(?:ALWAYS|BY\s+DEFAULT)\s+AS\s+IDENTITY|\bAUTO_INCREMENT\b|\bIDENTITY\s*\(|\bAUTOINCREMENT\b|\bSERIAL\b|\bNEWSEQUENTIALID\s*\(|\buuidv7\s*\(/gi,
    severity: "ok",
    advice: "Sequential or time-ordered defaults insert at the end of the index.",
  },
  {
    code: "int-primary-key",
    re: /\b(?:int|integer|serial)\b(?![^,]*\bbig)/gi,
    severity: "info",
    advice: "A 32 bit key ends at about 2.1 billion (4.3 billion unsigned): check the growth rate.",
  },
  {
    code: "clustered-guid",
    re: /UNIQUEIDENTIFIER[^,;]*PRIMARY\s+KEY\s+CLUSTERED|PRIMARY\s+KEY\s+CLUSTERED[^;]*UNIQUEIDENTIFIER/gi,
    severity: "warning",
    advice: "A clustered primary key on a GUID reorders the table on every insert unless the GUID is sequential.",
  },
];

export function analyzeDdl(text: string) {
  const findings = DDL_RULES.map((r) => ({
    code: r.code,
    severity: r.severity,
    matches: (text.match(r.re) ?? []).length,
    advice: r.advice,
  })).filter((f) => f.matches > 0);
  return {
    mode: "ddl",
    static: true,
    findings,
    warnings: findings.filter((f) => f.severity === "warning").length,
    advice: ["This is a static pattern check of the pasted text, not a parse of your schema and not a measurement of a real index."],
  };
}

const sampleV4 = [
  "3b241101-e2bb-4255-8caf-4136c566a962",
  "9f6bdece-d846-4a1c-b3c8-5b0f2d41e7aa",
  "0b7d2c4e-6a1f-4e3b-9d52-8c1a7f3e6b04",
  "e7a1c5d9-3f42-4b68-a0d7-12c94e8b5f36",
  "5c8e0a37-91d4-4f2a-87b6-d3e09a1c4f58",
].join("\n");

export const miscTools: Record<string, IdTool> = {
  "mongodb-objectid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត ObjectId របស់ MongoDB",
    overview: [
      "Creates MongoDB ObjectIds: a 4 byte Unix time in seconds, 5 random bytes and a 3 byte counter, as 24 hex digits, with shell, Extended JSON or array output.",
      "បង្កើត ObjectId របស់ MongoDB៖ ពេលវេលា Unix ៤ បៃជាវិនាទី បៃចៃដន្យ ៥ និងកម្មវិធីរាប់ ៣ បៃ ជាខ្ទង់ hex ២៤ ជាមួយលទ្ធផលជា shell, Extended JSON ឬអារេ។",
    ],
    use: [
      "you seed a MongoDB collection, write tests or build documents outside the driver.",
      "អ្នកបញ្ចូលទិន្នន័យដំបូងក្នុង collection របស់ MongoDB សរសេរតេស្ត ឬបង្កើតឯកសារក្រៅ driver។",
    ],
    limit: [
      "The five random bytes are chosen once per run, so ObjectIds from different runs or machines are unique only by probability. The ObjectId reveals its creation second. Real drivers pick the random value once per process.",
      "បៃចៃដន្យទាំងប្រាំត្រូវបានជ្រើសម្តងក្នុងមួយការដំណើរការ ដូច្នេះ ObjectId ពីការដំណើរការ ឬម៉ាស៊ីនផ្សេងគ្នាមិនស្ទួនដោយប្រូបាប៊ីលីតេប៉ុណ្ណោះ។ ObjectId បង្ហាញវិនាទីបង្កើតរបស់វា។ driver ពិតជ្រើសតម្លៃចៃដន្យម្តងក្នុងមួយដំណើរការ។",
    ],
    options: [
      countOpt(3),
      { name: "timestamp", type: "number", min: 0, max: 4294967295000 },
      choiceOpt("style", ["plain", "shell", "ejson", "array"], "plain", [
        'Output style: plain hex, ObjectId("..."), {"$oid": ...} or a JSON array.',
        'ស្ទីលលទ្ធផល៖ hex ធម្មតា ObjectId("...") {"$oid": ...} ឬអារេ JSON។',
      ]),
      { name: "uppercase", type: "boolean", default: false },
    ],
    samples: [
      { count: 3, style: "plain" },
      { count: 2, style: "ejson", timestamp: 1645557742000 },
    ],
    related: ["objectid-validator", "objectid-timestamp-extractor", "database-primary-key-generator"],
    refs: ["objectid"],
    volatile: true,
    run: async (o) => {
      const now = o.int("timestamp", null, 0, 4294967295000) ?? env.now();
      const st = new ObjectIdState();
      const list = await generateChunked(o.int("count", 1, 1, LIMITS.maxItems), () => st.next(now));
      const shown = o.bool("uppercase", false) ? list.map((s) => s.toUpperCase()) : list;
      const style = o.choice("style", ["plain", "shell", "ejson", "array"] as const, "plain");
      const text = {
        plain: shown.join("\n"),
        shell: shown.map((s) => `ObjectId("${s}")`).join("\n"),
        ejson: shown.map((s) => `{"$oid": "${s}"}`).join("\n"),
        array: JSON.stringify(shown, null, 2),
      }[style];
      return out(text, "objectids.txt", { count: list.length, style, createdAt: iso(decodeObjectId(list[0]).timestampMs) });
    },
  }),
  "uuid-storage-size-calculator": defineTool({
    nameKh: "ឧបករណ៍គណនាទំហំផ្ទុក UUID",
    overview: [
      "Estimates the bytes a key type costs for a number of rows: the key column, the primary key index, secondary indexes and referencing foreign keys, for int, bigint, binary UUID, char(26) ULID, char(36) and text UUIDs.",
      "ប៉ាន់ស្មានបៃដែលប្រភេទគន្លឹះចំណាយសម្រាប់ចំនួនជួរដេក៖ ជួរឈរគន្លឹះ index primary key index បន្ទាប់បន្សំ និង foreign key ដែលយោង សម្រាប់ int, bigint, UUID ប្រព័ន្ធគោលពីរ ULID char(26) char(36) និង UUID អត្ថបទ។",
    ],
    use: [
      "you compare key types before a design is fixed and want to see what a 36 character text key costs at scale.",
      "អ្នកប្រៀបធៀបប្រភេទគន្លឹះមុនពេលការរចនាត្រូវបានកំណត់ ហើយចង់ឃើញថាតើគន្លឹះអត្ថបទ ៣៦ តួអក្សរចំណាយប៉ុន្មាននៅទំហំធំ។",
    ],
    limit: [
      "Only the bytes of the key value are counted: page fill factor, row and index headers, alignment, compression and TOAST are ignored, so treat the figures as a ballpark for comparing types.",
      "រាប់តែបៃនៃតម្លៃគន្លឹះប៉ុណ្ណោះ៖ fill factor នៃទំព័រ header នៃជួរដេក និង index ការតម្រឹម ការបង្ហាប់ និង TOAST ត្រូវបានមិនអើពើ ដូច្នេះចាត់ទុកតួលេខជាការប៉ាន់ស្មានសម្រាប់ប្រៀបធៀបប្រភេទ។",
    ],
    options: [
      intOpt(
        "rows",
        10_000_000,
        ["Number of rows in the table (1 to 1,000,000,000,000).", "ចំនួនជួរដេកក្នុងតារាង (១ ដល់ ១,០០០,០០០,០០០,០០០)។"],
        1,
        1_000_000_000_000,
      ),
      intOpt("secondaryIndexes", 2, ["Secondary indexes on the table (0 to 50).", "ចំនួន index បន្ទាប់បន្សំលើតារាង (០ ដល់ ៥០)។"], 0, 50),
      intOpt("childTables", 1, ["Tables that reference the key (0 to 100).", "តារាងដែលយោងគន្លឹះ (០ ដល់ ១០០)។"], 0, 100),
      intOpt(
        "childRows",
        5,
        ["Average child rows per parent row in each child table (0 to 10,000).", "ជួរដេកកូនជាមធ្យមក្នុងមួយជួរដេកមេក្នុងតារាងកូននីមួយៗ (០ ដល់ ១០,០០០)។"],
        0,
        10_000,
      ),
      choiceOpt("engine", ["innodb", "postgresql"], "innodb", [
        "innodb: every secondary index entry copies the primary key; postgresql: entries point to the row instead.",
        "innodb៖ ធាតុ index បន្ទាប់បន្សំនីមួយៗចម្លង primary key postgresql៖ ធាតុចង្អុលទៅជួរដេកវិញ។",
      ]),
    ],
    samples: [
      { rows: 10000000, secondaryIndexes: 2, childTables: 1, childRows: 5, engine: "innodb" },
      { rows: 1000000000, secondaryIndexes: 4, childTables: 3, childRows: 20, engine: "postgresql" },
    ],
    related: ["database-primary-key-comparison", "database-primary-key-generator", "uuid-to-sql-binary"],
    refs: ["pguuid", "mysql"],
    run: (o) => {
      const rows = BigInt(o.int("rows", 10_000_000, 1, 1_000_000_000_000));
      const sec = BigInt(o.int("secondaryIndexes", 2, 0, 50));
      const kids = BigInt(o.int("childTables", 1, 0, 100)) * BigInt(o.int("childRows", 5, 0, 10_000));
      const engine = o.choice("engine", ["innodb", "postgresql"] as const, "innodb");
      return {
        rows: String(rows),
        engine,
        formulas: [
          "key column = rows x bytes per key",
          engine === "innodb" ? "primary key index = 0 (the clustered index is the table)" : "primary key index = rows x bytes per key",
          engine === "innodb"
            ? "secondary indexes = rows x indexes x bytes per key (each entry carries the primary key)"
            : "secondary indexes = 0 (entries hold a row pointer, not the key)",
          "foreign keys = rows x child tables x child rows per parent x bytes per key x 2 (column and its index)",
        ],
        note: "Key bytes only: page fill factor, headers, alignment, compression and TOAST are not included.",
        results: storageRows(rows, sec, kids, engine),
      };
    },
  }),
  "database-primary-key-comparison": defineTool({
    nameKh: "ការប្រៀបធៀប Primary Key មូលដ្ឋានទិន្នន័យ",
    overview: [
      "Compares integer identity, UUIDv4, UUIDv7, ULID and Snowflake primary keys: size, text length, ordering, index locality, coordination, guessability and what each reveals.",
      "ប្រៀបធៀប primary key ប្រភេទ identity ចំនួនគត់ UUIDv4 UUIDv7 ULID និង Snowflake៖ ទំហំ ប្រវែងអត្ថបទ លំដាប់ index locality ការសម្របសម្រួល ភាពអាចទាយបាន និងអ្វីដែលនីមួយៗបង្ហាញ។",
    ],
    use: [
      "you choose the key type of a new table or defend a choice in a design review.",
      "អ្នកជ្រើសរើសប្រភេទគន្លឹះនៃតារាងថ្មី ឬការពារជម្រើសក្នុងការពិនិត្យការរចនា។",
    ],
    limit: [
      "This is a general comparison, not a benchmark: real insert speed depends on the engine, page size, caching and workload. The sizes are those of the key value alone.",
      "នេះជាការប្រៀបធៀបទូទៅ មិនមែន benchmark ទេ៖ ល្បឿនបញ្ចូលពិតអាស្រ័យលើម៉ាស៊ីន ទំហំទំព័រ ការ cache និងបន្ទុកការងារ។ ទំហំគឺនៃតម្លៃគន្លឹះតែមួយ។",
    ],
    options: [
      intOpt("rows", 100_000_000, ["Rows used for the key column size column.", "ជួរដេកដែលប្រើសម្រាប់ជួរទំហំជួរឈរគន្លឹះ។"], 1, 1_000_000_000_000),
    ],
    samples: [{ rows: 1000000 }, { rows: 5000000000 }],
    related: ["uuid-storage-size-calculator", "database-primary-key-generator", "uuid-v4-vs-uuid-v7"],
    refs: ["rfc9562", "ulid"],
    run: (o) => {
      const rows = BigInt(o.int("rows", 100_000_000, 1, 1_000_000_000_000));
      const entry = (
        strategy: string,
        bytes: number,
        text: string,
        order: string,
        locality: string,
        coordination: string,
        guessable: string,
        reveals: string,
        capacity: string,
      ) => ({
        strategy,
        storageBytes: bytes,
        textLength: text,
        ordering: order,
        indexLocality: locality,
        coordination,
        guessable,
        reveals,
        capacity,
        keyColumnAtRows: humanBytes(rows * BigInt(bytes)),
      });
      return {
        rows: String(rows),
        note: "General comparison, not a benchmark.",
        results: [
          entry(
            "int identity",
            4,
            "up to 10 digits",
            "creation order",
            "excellent (append only)",
            "central counter",
            "yes (sequential)",
            "row count and growth rate",
            "about 2.1 billion signed",
          ),
          entry(
            "bigint identity",
            8,
            "up to 19 digits",
            "creation order",
            "excellent (append only)",
            "central counter",
            "yes (sequential)",
            "row count and growth rate",
            "about 9.2 quintillion signed",
          ),
          entry(
            "UUIDv4",
            16,
            "36",
            "none (random)",
            "poor (random page splits)",
            "none",
            "no",
            "nothing, 122 random bits",
            "2^122 values, collisions improbable but possible",
          ),
          entry(
            "UUIDv7",
            16,
            "36",
            "creation time (millisecond)",
            "good (mostly append)",
            "none",
            "no",
            "creation time in clear text",
            "74 random bits per millisecond",
          ),
          entry(
            "ULID",
            16,
            "26",
            "creation time (millisecond)",
            "good (mostly append)",
            "none",
            "no",
            "creation time in clear text",
            "80 random bits per millisecond",
          ),
          entry(
            "Snowflake",
            8,
            "up to 19 digits",
            "creation time (about millisecond)",
            "good (mostly append)",
            "unique worker id per generator",
            "partly (time, worker, sequence)",
            "creation time, worker and rate",
            "4096 ids per worker per millisecond (Twitter layout)",
          ),
        ],
      };
    },
  }),
  "database-id-indexing-analyzer": defineTool({
    nameKh: "ឧបករណ៍វិភាគ Index លេខសម្គាល់មូលដ្ឋានទិន្នន័យ",
    overview: [
      "Analyzes a pasted list of ids (order, duplicates, ascending ratio, prefix randomness, page split risk) or CREATE TABLE lines (random defaults, text UUID keys, clustered GUIDs).",
      "វិភាគបញ្ជីលេខសម្គាល់ដែលបានបិទភ្ជាប់ (លំដាប់ ស្ទួន សមាមាត្រឡើង ភាពចៃដន្យនៃបុព្វបទ ហានិភ័យបំបែកទំព័រ) ឬបន្ទាត់ CREATE TABLE (លំនាំដើមចៃដន្យ គន្លឹះ UUID អត្ថបទ GUID clustered)។",
    ],
    use: [
      "you suspect a key choice causes slow inserts or bloated indexes and want a first look before measuring.",
      "អ្នកសង្ស័យថាជម្រើសគន្លឹះបណ្តាលឱ្យការបញ្ចូលយឺត ឬ index ឡើងប៉ោង ហើយចង់មើលដំបូងមុនវាស់។",
    ],
    limit: [
      "Static analysis of pasted text: nothing is measured on a real index, and the list order is assumed to be the insert order. The page split risk is a heuristic from the ascending ratio.",
      "ការវិភាគឋិតិវន្តនៃអត្ថបទដែលបានបិទភ្ជាប់៖ គ្មានអ្វីត្រូវបានវាស់លើ index ពិតទេ ហើយលំដាប់បញ្ជីត្រូវបានសន្មតថាជាលំដាប់បញ្ចូល។ ហានិភ័យបំបែកទំព័រគឺជា heuristic ពីសមាមាត្រឡើង។",
    ],
    input: true,
    options: [
      { name: "input", type: "textarea", required: true },
      choiceOpt("mode", ["auto", "ids", "ddl"], "auto", [
        "Treat the input as ids, as DDL lines or detect it.",
        "ចាត់ទុកការបញ្ចូលជាលេខសម្គាល់ ជាបន្ទាត់ DDL ឬរកឃើញដោយស្វ័យប្រវត្តិ។",
      ]),
    ],
    samples: [
      { input: sampleV4, mode: "ids" },
      { input: "CREATE TABLE orders (\n  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,\n  ref CHAR(36)\n);", mode: "ddl" },
    ],
    related: ["database-primary-key-comparison", "uuid-storage-size-calculator", "id-collision-analyzer"],
    refs: ["rfc9562", "pguuid"],
    run: (o: Opts, text) => {
      const mode = o.choice("mode", ["auto", "ids", "ddl"] as const, "auto");
      const ddl = mode === "ddl" || (mode === "auto" && /\b(create\s+table|primary\s+key|alter\s+table)\b/i.test(text));
      if (ddl) return analyzeDdl(text);
      let ids = lineList(text);
      if (ids.length === 1) ids = ids[0].split(/[\s,;]+/).filter(Boolean);
      if (ids.some((i) => i.length > LIMITS.maxLine)) fail("inputTooLarge", { limit: LIMITS.maxLine });
      return analyzeIds(ids);
    },
  }),
};
