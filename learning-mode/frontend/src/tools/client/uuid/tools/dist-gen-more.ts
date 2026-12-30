/* Distributed ID Generators, part 2 (10 tools): Flake, ObjectId, Firebase, Instagram-style, time-sortable, distributed, short, Hashids, Sqids. */
import type { Opts } from "../../shared/opts";
import { lines, randomString } from "../core/bytes";
import { generateChunked } from "../core/chunk";
import { LIMITS, fail } from "../core/errors";
import { ALL_SCHEMES, NODE_SCHEMES, SECOND_SCHEMES, SORTABLE, makeScheme, nodeLimit } from "../core/ids/factories";
import { PushIdState } from "../core/ids/firebase";
import { Flake128State, FlakeState, INSTAGRAM_EPOCH, LAYOUTS, flake128Text } from "../core/ids/flake";
import { HASHIDS_MAX, Hashids, HASHIDS_ALPHABET } from "../core/ids/hashids";
import { ObjectIdState } from "../core/ids/objectid";
import { countO, hashAlphabetO, minLengthO, modeO, nodeO, numbersInputO, saltO, tsMs } from "../core/ids/options";
import { SQIDS_ALPHABET, Sqids } from "../core/ids/sqids";
import { defineTool, out, sel, type IdOption, type IdTool } from "../core/spec";
import { clockOf, lineRun } from "./dist-gen-common";

const TS = 1645557742000;
const isNodeScheme = (s: string) => (NODE_SCHEMES as readonly string[]).includes(s);

// ------------------------------------------------------------------------------------------------- Hashids / Sqids text handling
const parseNumbers = (line: string): bigint[] =>
  line
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((t) => {
      if (!/^\d{1,20}$/.test(t)) fail("invalidInteger");
      return BigInt(t);
    });

function codecRun(o: Opts, text: string, kind: string, codec: { encode(n: bigint[]): string; decode(s: string): bigint[] }) {
  const mode = o.choice("mode", ["encode", "decode"] as const, "encode");
  const rows = lines(text);
  if (rows.length === 0) fail("emptyInput");
  if (rows.length > LIMITS.maxItems) fail("countOutOfRange", { max: LIMITS.maxItems });
  const result = rows.map((row) => {
    if (row.length > LIMITS.maxLine) fail("inputTooLarge", { limit: LIMITS.maxLine });
    if (mode === "encode") return codec.encode(parseNumbers(row));
    const nums = codec.decode(row);
    if (nums.length === 0) fail("invalidIdFormat", { kind });
    return nums.join(",");
  });
  return out(result.join("\n"), "ids.txt", { mode, count: rows.length, maxNumber: HASHIDS_MAX.toString() });
}

const isSorted = (list: string[], numeric: boolean) =>
  list.every((v, i) => i === 0 || (numeric ? BigInt(list[i - 1]) <= BigInt(v) : list[i - 1] <= v));

const SHORT_ALPHABETS: Record<string, string> = {
  base62: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
  base58: "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz",
  base36: "0123456789abcdefghijklmnopqrstuvwxyz",
  base32: "0123456789ABCDEFGHJKMNPQRSTVWXYZ",
  hex: "0123456789abcdef",
  "url-safe": "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict",
};
const SHORT_KEYS = Object.keys(SHORT_ALPHABETS);

export const distGenMoreTools: Record<string, IdTool> = {
  "flake-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត Flake ID",
    overview: [
      "Creates 128-bit Flake IDs in the Boundary layout: 64-bit Unix milliseconds, 48-bit worker and 16-bit sequence, as 32 hex digits or base62.",
      "បង្កើត Flake ID ១២៨ ប៊ីតតាមទម្រង់ Boundary៖ មីលីវិនាទី Unix ៦៤ ប៊ីត worker ៤៨ ប៊ីត និងលំដាប់ ១៦ ប៊ីត ជាខ្ទង់ hex ៣២ ឬ base62។",
    ],
    use: [
      "you need very large time-ordered keys where a 64-bit Snowflake would run out of worker bits.",
      "អ្នកត្រូវការគន្លឹះតាមពេលធំណាស់ ដែល Snowflake ៦៤ ប៊ីតខ្វះប៊ីត worker។",
    ],
    limit: [
      "The worker number is yours to keep unique (real Flake uses a MAC address, which a browser cannot read). Not guaranteed unique across generators and not officially assigned.",
      "លេខ worker អ្នកត្រូវរក្សាឱ្យមិនស្ទួន (Flake ពិតប្រើអាសយដ្ឋាន MAC ដែលកម្មវិធីរុករកអានមិនបាន)។ មិនធានាភាពមិនស្ទួនរវាងម៉ាស៊ីនបង្កើត ហើយមិនត្រូវបានចេញដោយស្ថាប័នណាមួយ។",
    ],
    options: [countO, nodeO("workerId", 2 ** 48 - 1, 1), sel("format", ["hex", "base62"], "hex"), tsMs()],
    samples: [
      { count: 3, workerId: 1, timestamp: TS },
      { count: 2, workerId: 281474976710655, format: "base62", timestamp: TS },
    ],
    related: ["snowflake-id-generator", "distributed-unique-id-generator", "time-sortable-id-generator"],
    refs: ["snowflake"],
    volatile: true,
    run: (o) => {
      const format = o.choice("format", ["hex", "base62"] as const, "hex");
      const st = new Flake128State(BigInt(o.int("workerId", 1, 0, 2 ** 48 - 1)));
      return lineRun(o, (now) => flake128Text(st.next(now), format), { format });
    },
  }),
  "objectid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត ObjectId",
    overview: [
      "Creates MongoDB ObjectIds: 4 bytes of Unix seconds, 5 random bytes fixed per run and a 3-byte counter, as 24 hex digits.",
      "បង្កើត MongoDB ObjectId៖ ៤ បៃវិនាទី Unix ៥ បៃចៃដន្យថេរក្នុងការដំណើរការ និងកម្មវិធីរាប់ ៣ បៃ ជាខ្ទង់ hex ២៤។",
    ],
    use: ["you need sample _id values for MongoDB fixtures or documentation.", "អ្នកត្រូវការតម្លៃ _id គំរូសម្រាប់ fixture MongoDB ឬឯកសារ។"],
    limit: [
      "These are made in the browser, not by a MongoDB driver or server, so they are not coordinated with real ones; uniqueness is not guaranteed. The timestamp has one-second resolution.",
      "ត្រូវបានបង្កើតក្នុងកម្មវិធីរុករក មិនមែនដោយ driver ឬម៉ាស៊ីនមេ MongoDB ទេ ដូច្នេះមិនសម្របសម្រួលជាមួយតម្លៃពិត មិនធានាភាពមិនស្ទួន។ ពេលវេលាមានភាពច្បាស់ត្រឹមមួយវិនាទី។",
    ],
    options: [countO, tsMs()],
    samples: [{ count: 3, timestamp: TS }, { count: 2 }],
    related: ["objectid-validator", "objectid-timestamp-extractor", "time-sortable-id-generator"],
    refs: ["objectid"],
    volatile: true,
    run: (o) => {
      const st = new ObjectIdState();
      return lineRun(o, (now) => st.next(now), { scheme: "ObjectId" });
    },
  }),
  "firebase-push-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត Firebase Push ID",
    overview: [
      "Creates Firebase push IDs: 8 characters of 48-bit time and 12 random characters from a 64-character alphabet that sorts like ASCII.",
      "បង្កើត Firebase push ID៖ តួ ៨ នៃពេលវេលា ៤៨ ប៊ីត និងតួចៃដន្យ ១២ ពីអក្ខរក្រម ៦៤ តួដែលតម្រៀបដូច ASCII។",
    ],
    use: [
      "you want chronologically sortable keys in the style of Firebase Realtime Database lists.",
      "អ្នកចង់បានគន្លឹះតម្រៀបតាមពេលតាមរចនាបថបញ្ជី Firebase Realtime Database។",
    ],
    limit: [
      "Made locally, not by Firebase; two machines can still collide. Inside one millisecond the random part is incremented, so those values are predictable.",
      "បង្កើតក្នុងកុំព្យូទ័រ មិនមែនដោយ Firebase ទេ ម៉ាស៊ីនពីរនៅតែអាចបុកគ្នា។ ក្នុងមីលីវិនាទីតែមួយ ផ្នែកចៃដន្យត្រូវបន្ថែមមួយ ដូច្នេះតម្លៃអាចទាយបាន។",
    ],
    options: [countO, tsMs(2 ** 48 - 1)],
    samples: [{ count: 3, timestamp: TS }, { count: 2 }],
    related: ["firebase-push-id-decoder", "time-sortable-id-generator", "ulid-generator"],
    refs: ["firebase"],
    volatile: true,
    run: (o) => {
      const st = new PushIdState();
      return lineRun(o, (now) => st.next(now), { scheme: "Firebase push ID" });
    },
  }),
  "instagram-style-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់បែប Instagram",
    overview: [
      "Creates IDs in the layout described in Instagram's sharding post: 41 bits of milliseconds since a custom epoch, 13 bits of shard ID and 10 bits of sequence.",
      "បង្កើតលេខសម្គាល់តាមទម្រង់ក្នុងអត្ថបទ sharding របស់ Instagram៖ ៤១ ប៊ីតមីលីវិនាទីចាប់ពី epoch ផ្ទាល់ខ្លួន shard ID ១៣ ប៊ីត និងលំដាប់ ១០ ប៊ីត។",
    ],
    use: [
      "you shard a database and want IDs that sort by time and name their shard.",
      "អ្នកធ្វើ shard មូលដ្ឋានទិន្នន័យ ហើយចង់បានលេខសម្គាល់តម្រៀបតាមពេល និងបញ្ជាក់ shard។",
    ],
    limit: [
      "A reconstruction of a published design, not Instagram's code or IDs. At most 1,024 IDs per millisecond per shard (then the next millisecond is borrowed); shard IDs must be unique per generator.",
      "ជាការសាងសង់ឡើងវិញនៃការរចនាដែលបានផ្សព្វផ្សាយ មិនមែនកូដ ឬលេខរបស់ Instagram ទេ។ ច្រើនបំផុត ១,០២៤ ក្នុងមួយមីលីវិនាទីក្នុងមួយ shard (បន្ទាប់មកខ្ចីមីលីវិនាទីបន្ទាប់); shard ID ត្រូវតែមិនស្ទួនក្នុងមួយម៉ាស៊ីនបង្កើត។",
    ],
    options: [
      countO,
      {
        name: "shardId",
        type: "number",
        default: 1,
        min: 0,
        max: 8191,
        desc: ["Logical shard number from 0 to 8191.", "លេខ shard ឡូជីខលពី ០ ដល់ ៨១៩១។"],
      },
      { name: "epoch", type: "number", default: INSTAGRAM_EPOCH, min: 0 },
      tsMs(),
    ],
    samples: [
      { count: 3, shardId: 1341, timestamp: TS },
      { count: 3, shardId: 1, epoch: 1577836800000, timestamp: TS },
    ],
    related: ["snowflake-id-generator", "snowflake-id-decoder", "snowflake-epoch-calculator"],
    refs: ["snowflake"],
    volatile: true,
    run: (o) => {
      const layout = { ...LAYOUTS.instagram, epoch: o.int("epoch", INSTAGRAM_EPOCH, 0) };
      const st = new FlakeState(layout, o.int("shardId", 1, 0, 8191));
      return lineRun(o, (now) => st.next(now).toString(), { epoch: layout.epoch });
    },
  }),
  "time-sortable-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់តម្រៀបតាមពេល",
    overview: [
      "Generates IDs of one time-sortable scheme (ULID, UUIDv7, KSUID, XID, ObjectId, TSID, Snowflake, Firebase push ID) and checks that the run sorts in creation order.",
      "បង្កើតលេខសម្គាល់នៃគ្រោងតម្រៀបតាមពេលមួយ (ULID, UUIDv7, KSUID, XID, ObjectId, TSID, Snowflake, Firebase push ID) ហើយពិនិត្យថាវាតម្រៀបតាមលំដាប់បង្កើត។",
    ],
    use: [
      "you compare how the schemes order values created in the same moment.",
      "អ្នកប្រៀបធៀបរបៀបដែលគ្រោងនីមួយៗរៀបលំដាប់តម្លៃដែលបង្កើតក្នុងពេលតែមួយ។",
    ],
    limit: [
      "Seconds-resolution schemes (KSUID, XID, ObjectId) are only ordered across seconds, and random schemes are not coordinated across machines. The report shows whether this run happened to sort.",
      "គ្រោងដែលមានភាពច្បាស់ត្រឹមវិនាទី (KSUID, XID, ObjectId) តម្រៀបតែរវាងវិនាទី ហើយគ្រោងចៃដន្យមិនសម្របសម្រួលរវាងម៉ាស៊ីន។ របាយការណ៍បង្ហាញថាការដំណើរការនេះតម្រៀបឬអត់។",
    ],
    options: [
      { ...sel("scheme", SORTABLE, "ulid"), desc: ["The time-sortable scheme to generate.", "គ្រោងតម្រៀបតាមពេលដែលត្រូវបង្កើត។"] },
      countO,
      tsMs(),
    ],
    samples: [
      { scheme: "ulid", count: 4, timestamp: TS },
      { scheme: "xid", count: 4, timestamp: TS },
    ],
    related: ["ulid-generator", "monotonic-ulid-generator", "distributed-unique-id-generator"],
    refs: ["ulid", "rfc9562"],
    volatile: true,
    run: async (o) => {
      const scheme = o.choice("scheme", SORTABLE, "ulid");
      const make = makeScheme(scheme, 1);
      const clock = clockOf(o);
      const list = await generateChunked(o.int("count", 1, 1, LIMITS.maxItems), () => make(clock()));
      return out(list.join("\n"), "ids.txt", {
        scheme,
        count: list.length,
        resolution: SECOND_SCHEMES.includes(scheme) ? "1 second" : "1 millisecond",
        sortedInRun: isSorted(list, scheme === "snowflake"),
      });
    },
  }),
  "distributed-unique-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ចែកចាយមិនស្ទួន",
    overview: [
      "Simulates several generator nodes sharing one clock, round-robin, with the scheme you choose, and counts duplicates in the run.",
      "ក្លែងធ្វើ node បង្កើតច្រើនដែលចែករំលែកនាឡិកាតែមួយ តាមវេន ជាមួយគ្រោងដែលអ្នកជ្រើស ហើយរាប់តម្លៃស្ទួនក្នុងការដំណើរការ។",
    ],
    use: [
      "you want to see how IDs from several workers interleave and what each scheme needs for uniqueness.",
      "អ្នកចង់ឃើញរបៀបដែលលេខពី worker ច្រើនលាយគ្នា និងអ្វីដែលគ្រោងនីមួយៗត្រូវការដើម្បីមិនស្ទួន។",
    ],
    limit: [
      "Node-based schemes are unique only because each simulated node here has its own number; in production you must assign node numbers yourself. Random schemes (ULID, CUID2, ...) are never guaranteed unique. Zero duplicates in one run proves nothing about other runs or machines.",
      "គ្រោងផ្អែកលើ node មិនស្ទួនព្រោះ node ដែលក្លែងធ្វើនីមួយៗមានលេខផ្ទាល់ខ្លួនទីនេះ ក្នុងផលិតកម្មអ្នកត្រូវកំណត់លេខ node ខ្លួនឯង។ គ្រោងចៃដន្យ (ULID, CUID2, ...) មិនធានាភាពមិនស្ទួនឡើយ។ គ្មានតម្លៃស្ទួនក្នុងការដំណើរការមួយមិនបញ្ជាក់អ្វីអំពីការដំណើរការ ឬម៉ាស៊ីនផ្សេងទេ។",
    ],
    options: [
      { ...sel("scheme", ALL_SCHEMES, "snowflake"), desc: ["The ID scheme to generate.", "គ្រោងលេខសម្គាល់ដែលត្រូវបង្កើត។"] },
      countO,
      {
        name: "nodes",
        type: "number",
        default: 3,
        min: 1,
        max: 1024,
        desc: [
          "Number of simulated generator nodes (each gets its own node number).",
          "ចំនួន node បង្កើតដែលក្លែងធ្វើ (នីមួយៗមានលេខ node ផ្ទាល់ខ្លួន)។",
        ],
      },
      {
        name: "firstNode",
        type: "number",
        default: 1,
        min: 0,
        max: 65535,
        desc: ["Node number of the first node; the next ones follow in order.", "លេខ node នៃ node ទីមួយ; ទីបន្ទាប់តាមលំដាប់។"],
      },
      tsMs(),
    ],
    samples: [
      { scheme: "snowflake", count: 6, nodes: 3, firstNode: 1, timestamp: TS },
      { scheme: "tsid", count: 4, nodes: 2, firstNode: 10, timestamp: TS },
    ],
    related: ["snowflake-id-generator", "time-sortable-id-generator", "distributed-id-capacity-calculator"],
    refs: ["snowflake", "sonyflake"],
    volatile: true,
    run: async (o) => {
      const scheme = o.choice("scheme", ALL_SCHEMES, "snowflake");
      const nodes = o.int("nodes", 3, 1, 1024);
      const first = o.int("firstNode", 1, 0, 65535);
      if (isNodeScheme(scheme) && first + nodes > nodeLimit(scheme)) fail("invalidRange");
      const makers = Array.from({ length: nodes }, (_, i) => makeScheme(scheme, first + i));
      const clock = clockOf(o);
      const list = await generateChunked(o.int("count", 1, 1, LIMITS.maxItems), (i) => makers[i % nodes](clock()));
      return out(list.join("\n"), "ids.txt", {
        scheme,
        nodes,
        count: list.length,
        duplicatesInRun: list.length - new Set(list).size,
        needsNodeCoordination: isNodeScheme(scheme),
      });
    },
  }),
  "short-unique-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ខ្លីមិនស្ទួន",
    overview: [
      "Creates short random IDs (default 8 characters) in a chosen alphabet and reports the entropy and the chance of a clash for your count.",
      "បង្កើតលេខសម្គាល់ចៃដន្យខ្លី (លំនាំដើម ៨ តួ) ក្នុងអក្ខរក្រមដែលបានជ្រើស ហើយរាយការណ៍ entropy និងឱកាសបុកគ្នាសម្រាប់ចំនួនរបស់អ្នក។",
    ],
    use: [
      "you need human-sized codes for links or invites and want to know how many you can safely make.",
      "អ្នកត្រូវការកូដខ្នាតមនុស្សសម្រាប់តំណ ឬការអញ្ជើញ ហើយចង់ដឹងថាអាចបង្កើតបានប៉ុន្មានដោយសុវត្ថិភាព។",
    ],
    limit: [
      "Short random IDs are never guaranteed unique and clash far sooner than long ones (birthday effect). The probability is an approximation, not a guarantee: check each new value against your store before using it.",
      "លេខសម្គាល់ចៃដន្យខ្លីមិនធានាភាពមិនស្ទួនឡើយ ហើយបុកគ្នាលឿនជាងវែងឆ្ងាយ (birthday effect)។ ប្រូបាប៊ីលីតេជាការប៉ាន់ស្មាន មិនមែនការធានាទេ៖ ពិនិត្យតម្លៃថ្មីនីមួយៗជាមួយទិន្នន័យរបស់អ្នកមុនប្រើ។",
    ],
    options: [
      countO,
      { name: "length", type: "number", default: 8, min: 1, max: 256 },
      {
        ...sel("alphabet", SHORT_KEYS, "base62"),
        desc: ["Alphabet preset the characters are drawn from.", "អក្ខរក្រមដែលកំណត់ជាមុន ដែលតួអក្សរត្រូវបានជ្រើសពីវា។"],
      },
    ],
    samples: [
      { count: 5, length: 8, alphabet: "base62" },
      { count: 5, length: 6, alphabet: "base32" },
    ],
    related: ["custom-nano-id-generator", "distributed-id-collision-calculator", "id-entropy-calculator"],
    refs: ["birthday", "webcrypto"],
    volatile: true,
    run: async (o) => {
      const key = o.choice("alphabet", SHORT_KEYS as [string, ...string[]], "base62");
      const alphabet = SHORT_ALPHABETS[key];
      const size = o.int("length", 8, 1, 256);
      const n = o.int("count", 1, 1, LIMITS.maxItems);
      const list = await generateChunked(n, () => randomString(alphabet, size));
      const bits = size * Math.log2([...alphabet].length);
      const p = -Math.expm1((-n * (n - 1)) / 2 / 2 ** bits);
      return out(list.join("\n"), "ids.txt", {
        count: n,
        length: size,
        alphabet: key,
        entropyBits: Math.round(bits * 100) / 100,
        clashProbabilityEstimate: Number(p.toPrecision(4)),
        duplicatesInRun: n - new Set(list).size,
      });
    },
  }),
  "hashids-encoder-decoder": defineTool({
    nameKh: "ឧបករណ៍អ៊ិនកូដ / ឌិកូដ Hashids",
    overview: [
      "Encodes non-negative integers (one line per ID, several numbers per line allowed) into Hashids and decodes them back, with salt, minimum length and alphabet.",
      "អ៊ិនកូដចំនួនគត់មិនអវិជ្ជមាន (មួយបន្ទាត់ក្នុងមួយលេខសម្គាល់ អនុញ្ញាតលេខច្រើនក្នុងមួយបន្ទាត់) ជា Hashids ហើយឌិកូដត្រឡប់វិញ ជាមួយ salt ប្រវែងអប្បបរមា និងអក្ខរក្រម។",
    ],
    use: [
      "you want to hide sequential database numbers in URLs and need the exact reference output.",
      "អ្នកចង់លាក់លេខលំដាប់មូលដ្ឋានទិន្នន័យក្នុង URL ហើយត្រូវការលទ្ធផលយោងត្រឹមត្រូវ។",
    ],
    limit: [
      "Hashids is obfuscation, not encryption: the salt can be recovered from enough samples, so never use it to protect secrets. Numbers up to 9,007,199,254,740,991 are supported.",
      "Hashids ជាការបំបាំងរូប មិនមែនការអ៊ិនគ្រីបទេ៖ salt អាចរកឃើញវិញពីគំរូគ្រប់គ្រាន់ ដូច្នេះកុំប្រើវាការពារសម្ងាត់។ គាំទ្រលេខរហូតដល់ 9,007,199,254,740,991។",
    ],
    input: true,
    options: [numbersInputO, modeO(["encode", "decode"], "encode"), saltO, minLengthO, hashAlphabetO],
    samples: [
      { input: "12345", mode: "encode", salt: "this is my salt" },
      { input: "NkK9", mode: "decode", salt: "this is my salt" },
    ],
    related: ["sqids-encoder-decoder", "id-list-to-text", "distributed-id-format-detector"],
    refs: ["hashids"],
    sensitive: true,
    run: (o, text) =>
      codecRun(
        o,
        text,
        "Hashids",
        new Hashids(o.str("salt", "") ?? "", o.int("minLength", 0, 0, 255), o.str("alphabet", HASHIDS_ALPHABET) ?? HASHIDS_ALPHABET),
      ),
  }),
  "sqids-encoder-decoder": defineTool({
    nameKh: "ឧបករណ៍អ៊ិនកូដ / ឌិកូដ Sqids",
    overview: [
      "Encodes non-negative integers into Sqids and decodes them back, with minimum length and a custom alphabet.",
      "អ៊ិនកូដចំនួនគត់មិនអវិជ្ជមានជា Sqids ហើយឌិកូដត្រឡប់វិញ ជាមួយប្រវែងអប្បបរមា និងអក្ខរក្រមផ្ទាល់ខ្លួន។",
    ],
    use: [
      "you want short, URL-safe IDs from database numbers that avoid common bad words.",
      "អ្នកចង់បានលេខសម្គាល់ខ្លី សុវត្ថិភាព URL ពីលេខមូលដ្ឋានទិន្នន័យ ដែលជៀសវាងពាក្យមិនល្អទូទៅ។",
    ],
    limit: [
      "Sqids is obfuscation, not encryption. This tool uses a short documented blocklist (20 words), not the several hundred words of the reference library, so IDs can differ from it when a value contains a word only that list blocks.",
      "Sqids ជាការបំបាំងរូប មិនមែនការអ៊ិនគ្រីបទេ។ ឧបករណ៍នេះប្រើបញ្ជីហាមឃាត់ខ្លីមានឯកសារ (២០ ពាក្យ) មិនមែនពាក្យរាប់រយនៃបណ្ណាល័យយោងទេ ដូច្នេះលេខសម្គាល់អាចខុសពីវា នៅពេលតម្លៃមានពាក្យដែលបញ្ជីនោះហាមតែមួយ។",
    ],
    input: true,
    options: [
      numbersInputO,
      modeO(["encode", "decode"], "encode"),
      minLengthO,
      {
        ...hashAlphabetO,
        default: SQIDS_ALPHABET,
        desc: ["Alphabet of at least 3 unique ASCII characters.", "អក្ខរក្រមយ៉ាងតិច ៣ តួ ASCII មិនស្ទួន។"],
      } as IdOption,
    ],
    samples: [
      { input: "1,2,3", mode: "encode" },
      { input: "86Rf07", mode: "decode" },
    ],
    related: ["hashids-encoder-decoder", "id-list-to-text", "distributed-id-format-detector"],
    refs: ["sqids"],
    run: (o, text) =>
      codecRun(o, text, "Sqids", new Sqids(o.int("minLength", 0, 0, 255), o.str("alphabet", SQIDS_ALPHABET) ?? SQIDS_ALPHABET)),
  }),
};
