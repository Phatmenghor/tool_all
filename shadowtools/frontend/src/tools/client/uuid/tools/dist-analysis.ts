/* Distributed ID Validation & Analysis, part 1 (20 tools): validators, decoders and timestamp extractors. */
import { fail } from "../core/errors";
import { LAYOUTS, SONYFLAKE_EPOCH, splitFlake } from "../core/ids/flake";
import { PUSH_RE, decodePushId } from "../core/ids/firebase";
import { parseUnsigned } from "../core/ids/common";
import { decodeCuid, isCuid2 } from "../core/ids/cuid";
import { decodeKsuid } from "../core/ids/ksuid";
import { NANO_DEFAULT_SIZE, NANO_URL_RE } from "../core/ids/nanoid";
import { OBJECTID_RE, decodeObjectId } from "../core/ids/objectid";
import { expectLengthO } from "../core/ids/options";
import { TSID_DEFAULT_NODE_BITS, TSID_EPOCH, tsidParts } from "../core/ids/tsid";
import { describeTypeId, parseTypeId } from "../core/ids/typeid";
import { decodeUlid } from "../core/ids/ulid";
import { decodeXid } from "../core/ids/xid";
import { defineTool, inputOpt, type IdTool } from "../core/spec";
import { decodeFlake, decodeReport, flakeOpts, flakeSetup, timeFields, validateReport, WELL_FORMED_NOTE } from "./dist-analysis-common";
import { distCalcTools } from "./dist-calc";

const inOpt = inputOpt();
const flakeSamples = [{ input: "1541815603606036480" }, { input: "175928847299117063", layout: "discord" }] as [
  Record<string, string>,
  Record<string, string>,
];

export const distAnalysisTools: Record<string, IdTool> = {
  "ulid-validator": defineTool({
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ ULID",
    overview: [
      "Checks each line against the ULID format: 26 Crockford base32 characters whose first character is 0 to 7, in either case.",
      "ពិនិត្យបន្ទាត់នីមួយៗតាមទម្រង់ ULID៖ តួ Crockford base32 ចំនួន ២៦ ដែលតួដំបូងជា 0 ដល់ 7 ទាំងអក្សរធំ ឬតូច។",
    ],
    use: [
      "you receive ULIDs from an API or file and want to know which ones are malformed.",
      "អ្នកទទួល ULID ពី API ឬឯកសារ ហើយចង់ដឹងថាមួយណាខុសទម្រង់។",
    ],
    limit: [
      "Format check only: a valid ULID may never have been issued by anything, and the timestamp is not proof of when it was created.",
      "ពិនិត្យតែទម្រង់៖ ULID ត្រឹមត្រូវអាចមិនធ្លាប់ត្រូវបានចេញដោយអ្វីទាំងអស់ ហើយពេលវេលាមិនបញ្ជាក់ពេលបង្កើតពិតទេ។",
    ],
    input: true,
    options: [inOpt],
    samples: [{ input: "01ARYZ6S41TSV4RRFFQ69G5FAV\nnot-a-ulid" }, { input: "7ZZZZZZZZZZZZZZZZZZZZZZZZZ\n8ZZZZZZZZZZZZZZZZZZZZZZZZZ" }],
    related: ["ulid-timestamp-extractor", "ulid-generator", "distributed-id-format-detector"],
    refs: ["ulid"],
    run: (_o, text) =>
      validateReport(text, "ULID", (v) => ({ canonical: decodeUlid(v).canonical, ...timeFields(decodeUlid(v).timestampMs) })),
  }),
  "ulid-timestamp-extractor": defineTool({
    nameKh: "ឧបករណ៍ស្រង់ពេលវេលា ULID",
    overview: [
      "Reads the 48-bit millisecond timestamp out of a ULID and shows it as Unix milliseconds, seconds and ISO 8601 (UTC).",
      "អានពេលវេលាមីលីវិនាទី ៤៨ ប៊ីតចេញពី ULID ហើយបង្ហាញជាមីលីវិនាទី វិនាទី Unix និង ISO 8601 (UTC)។",
    ],
    use: ["you debug logs or records and need the time encoded in a ULID.", "អ្នកដោះស្រាយកំហុសកំណត់ហេតុ ឬកំណត់ត្រា ហើយត្រូវការពេលវេលាដែលអ៊ិនកូដក្នុង ULID។"],
    limit: [
      "The time is whatever the generator's clock said; it can be wrong or forged and is not a trusted creation record.",
      "ពេលវេលាជាអ្វីដែលនាឡិការបស់ម៉ាស៊ីនបង្កើតបាននិយាយ វាអាចខុស ឬក្លែងបន្លំ ហើយមិនមែនជាកំណត់ត្រាបង្កើតដែលអាចទុកចិត្តបានទេ។",
    ],
    input: true,
    options: [inOpt],
    samples: [{ input: "01ARYZ6S41TSV4RRFFQ69G5FAV" }, { input: "01ARYZ6S41TSV4RRFFQ69G5FAV\n7ZZZZZZZZZZZZZZZZZZZZZZZZZ" }],
    related: ["ulid-validator", "ksuid-timestamp-extractor", "objectid-timestamp-extractor"],
    refs: ["ulid"],
    run: (_o, text) => decodeReport(text, (v) => ({ ...timeFields(decodeUlid(v).timestampMs), randomHex: decodeUlid(v).randomHex })),
  }),
  "nano-id-validator": defineTool({
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ Nano ID",
    overview: [
      "Checks that each line uses only the URL-safe alphabet (A-Z a-z 0-9 _ -) and has the expected length (21 by default).",
      "ពិនិត្យថាបន្ទាត់នីមួយៗប្រើតែអក្ខរក្រមសុវត្ថិភាព URL (A-Z a-z 0-9 _ -) និងមានប្រវែងរំពឹងទុក (លំនាំដើម ២១)។",
    ],
    use: [
      "you want to reject malformed IDs at an API boundary before they reach a database.",
      "អ្នកចង់បដិសេធលេខសម្គាល់ខុសទម្រង់នៅព្រំដែន API មុនដល់មូលដ្ឋានទិន្នន័យ។",
    ],
    limit: [
      "A Nano ID has no checksum or structure, so any string of the right length and alphabet passes; custom alphabets are not recognised.",
      "Nano ID គ្មាន checksum ឬរចនាសម្ព័ន្ធទេ ដូច្នេះខ្សែអក្សរណាដែលមានប្រវែង និងអក្ខរក្រមត្រឹមត្រូវក៏ឆ្លងកាត់ អក្ខរក្រមផ្ទាល់ខ្លួនមិនត្រូវបានស្គាល់ទេ។",
    ],
    input: true,
    options: [inOpt, expectLengthO],
    samples: [{ input: "V1StGXR8_Z5jdHi6B-myT\nshort" }, { input: "abc_DEF-123", expectedLength: 11 }],
    related: ["nano-id-generator", "custom-nano-id-generator", "distributed-id-format-detector"],
    refs: ["nanoid"],
    run: (o, text) => {
      const want = o.int("expectedLength", NANO_DEFAULT_SIZE, 1, 1024);
      return validateReport(text, "Nano ID", (v) => {
        if (!NANO_URL_RE.test(v)) fail("invalidIdFormat", { kind: "Nano ID" });
        if (v.length !== want) fail("invalidIdLength", { expected: want, actual: v.length });
        return { length: v.length };
      });
    },
  }),
  "snowflake-id-decoder": defineTool({
    nameKh: "ឧបករណ៍ឌិកូដ Snowflake ID",
    overview: [
      "Splits a decimal Snowflake ID into timestamp, datacenter, worker and sequence for the Twitter, Discord, Instagram or a custom layout.",
      "បំបែក Snowflake ID ទសភាគជាពេលវេលា datacenter worker និងលំដាប់ សម្រាប់ទម្រង់ Twitter, Discord, Instagram ឬទម្រង់ផ្ទាល់ខ្លួន។",
    ],
    use: [
      "you inspect a tweet, message or database ID and want its creation time and origin.",
      "អ្នកពិនិត្យលេខ tweet សារ ឬមូលដ្ឋានទិន្នន័យ ហើយចង់បានពេលបង្កើត និងប្រភព។",
    ],
    limit: [
      "Decoding works for any number, even one that is not a Snowflake: the result is only meaningful if you picked the right layout and epoch. Fields are read, not verified.",
      "ការឌិកូដដំណើរការសម្រាប់លេខណាក៏បាន សូម្បីតែលេខដែលមិនមែន Snowflake៖ លទ្ធផលមានន័យតែពេលអ្នកជ្រើសទម្រង់ និង epoch ត្រឹមត្រូវ។ វាលត្រូវបានអាន មិនត្រូវបានផ្ទៀងផ្ទាត់ទេ។",
    ],
    input: true,
    options: [inOpt, ...flakeOpts],
    samples: flakeSamples,
    related: ["snowflake-timestamp-extractor", "snowflake-worker-id-extractor", "snowflake-epoch-calculator"],
    refs: ["snowflake"],
    run: (o, text) => {
      const s = flakeSetup(o);
      return decodeReport(text, (v) => decodeFlake(v, s));
    },
  }),
  "snowflake-timestamp-extractor": defineTool({
    nameKh: "ឧបករណ៍ស្រង់ពេលវេលា Snowflake",
    overview: [
      "Extracts only the creation time from Snowflake IDs: Unix milliseconds, seconds and ISO 8601 (UTC).",
      "ស្រង់តែពេលបង្កើតពី Snowflake ID៖ មីលីវិនាទី វិនាទី Unix និង ISO 8601 (UTC)។",
    ],
    use: [
      "you need the time of many IDs at once, for example to sort or date a list of messages.",
      "អ្នកត្រូវការពេលវេលានៃលេខច្រើនក្នុងពេលតែមួយ ឧទាហរណ៍ដើម្បីតម្រៀប ឬកំណត់កាលបរិច្ឆេទបញ្ជីសារ។",
    ],
    limit: [
      "Only as correct as the epoch you select; a wrong layout gives a plausible but wrong date.",
      "ត្រឹមត្រូវតែតាម epoch ដែលអ្នកជ្រើស ទម្រង់ខុសផ្តល់កាលបរិច្ឆេទដែលមើលទៅសមហេតុផលប៉ុន្តែខុស។",
    ],
    input: true,
    options: [inOpt, ...flakeOpts],
    samples: flakeSamples,
    related: ["snowflake-id-decoder", "snowflake-epoch-calculator", "ulid-timestamp-extractor"],
    refs: ["snowflake"],
    run: (o, text) => {
      const s = flakeSetup(o);
      return decodeReport(text, (v) => timeFields(splitFlake(s.layout, parseUnsigned(v, s.idBits)).timestampMs));
    },
  }),
  "snowflake-worker-id-extractor": defineTool({
    nameKh: "ឧបករណ៍ស្រង់ Worker ID នៃ Snowflake",
    overview: [
      "Extracts the datacenter and worker numbers (or the Instagram shard) from Snowflake IDs.",
      "ស្រង់លេខ datacenter និង worker (ឬ shard របស់ Instagram) ពី Snowflake ID។",
    ],
    use: [
      "you trace which generator produced a value or check that workers are numbered as planned.",
      "អ្នកតាមដានថាម៉ាស៊ីនបង្កើតណាបានបង្កើតតម្លៃ ឬពិនិត្យថា worker ត្រូវបានដាក់លេខតាមផែនការ។",
    ],
    limit: [
      "The node field only says what the generator wrote; it does not prove which machine really made the ID.",
      "វាល node ប្រាប់តែអ្វីដែលម៉ាស៊ីនបង្កើតបានសរសេរ វាមិនបញ្ជាក់ថាម៉ាស៊ីនណាបានបង្កើតលេខពិតទេ។",
    ],
    input: true,
    options: [inOpt, ...flakeOpts],
    samples: flakeSamples,
    related: ["snowflake-id-decoder", "snowflake-sequence-extractor", "distributed-id-capacity-calculator"],
    refs: ["snowflake"],
    run: (o, text) => {
      const s = flakeSetup(o);
      return decodeReport(text, (v) => {
        const d = decodeFlake(v, s);
        return "shardId" in d ? { shardId: d.shardId, node: d.node } : { datacenterId: d.datacenterId, workerId: d.workerId, node: d.node };
      });
    },
  }),
  "snowflake-sequence-extractor": defineTool({
    nameKh: "ឧបករណ៍ស្រង់លំដាប់នៃ Snowflake",
    overview: ["Extracts the per-millisecond sequence number from Snowflake IDs.", "ស្រង់លេខលំដាប់ក្នុងមួយមីលីវិនាទីពី Snowflake ID។"],
    use: ["you want to see how busy a generator was inside one millisecond.", "អ្នកចង់ឃើញថាម៉ាស៊ីនបង្កើតរវល់ប៉ុណ្ណាក្នុងមួយមីលីវិនាទី។"],
    limit: [
      "A high sequence shows a busy millisecond, but a borrowed millisecond (sequence wrapped) can look like a later time than the real clock.",
      "លំដាប់ខ្ពស់បង្ហាញមីលីវិនាទីរវល់ ប៉ុន្តែមីលីវិនាទីខ្ចី (លំដាប់វិល) អាចមើលទៅក្រោយនាឡិកាពិត។",
    ],
    input: true,
    options: [inOpt, ...flakeOpts],
    samples: flakeSamples,
    related: ["snowflake-id-decoder", "snowflake-worker-id-extractor", "snowflake-timestamp-extractor"],
    refs: ["snowflake"],
    run: (o, text) => {
      const s = flakeSetup(o);
      return decodeReport(text, (v) => ({ sequence: decodeFlake(v, s).sequence, maxSequence: 2 ** s.layout.seqBits - 1 }));
    },
  }),
  "sonyflake-id-decoder": defineTool({
    nameKh: "ឧបករណ៍ឌិកូដ Sonyflake ID",
    overview: [
      "Splits a Sonyflake ID into its 39-bit time (10 ms units since the start time), 8-bit sequence and 16-bit machine ID.",
      "បំបែក Sonyflake ID ជាពេលវេលា ៣៩ ប៊ីត (ឯកតា ១០ ms ចាប់ពីពេលចាប់ផ្តើម) លំដាប់ ៨ ប៊ីត និង machine ID ១៦ ប៊ីត។",
    ],
    use: ["you analyse IDs of a Go service that uses sony/sonyflake.", "អ្នកវិភាគលេខសម្គាល់នៃសេវា Go ដែលប្រើ sony/sonyflake។"],
    limit: [
      "Assumes the default start time (2014-09-01T00:00:00Z) unless you change it; time has 10 ms resolution, so the milliseconds shown are always a multiple of 10 from the start time.",
      "សន្មតថាពេលចាប់ផ្តើមលំនាំដើម (2014-09-01T00:00:00Z) លុះត្រាតែអ្នកផ្លាស់ប្តូរ; ពេលវេលាមានភាពច្បាស់ ១០ ms ដូច្នេះមីលីវិនាទីដែលបង្ហាញជាពហុគុណនៃ ១០ ពីពេលចាប់ផ្តើមជានិច្ច។",
    ],
    input: true,
    options: [inOpt, { name: "epoch", type: "number", default: SONYFLAKE_EPOCH, min: 0 }],
    samples: [{ input: "421085412429438977" }, { input: "421085412429438977", epoch: 1577836800000 }],
    related: ["sonyflake-id-generator", "snowflake-id-decoder", "distributed-id-capacity-calculator"],
    refs: ["sonyflake"],
    run: (o, text) => {
      const layout = { ...LAYOUTS.sonyflake, epoch: o.int("epoch", SONYFLAKE_EPOCH, 0) };
      return decodeReport(text, (v) => {
        const id = parseUnsigned(v, 63);
        const p = splitFlake(layout, id);
        return {
          id: id.toString(),
          binary: id.toString(2).padStart(64, "0"),
          timeUnits10ms: p.timeUnits.toString(),
          ...timeFields(p.timestampMs),
          sequence: p.sequence,
          machineId: p.node,
          machineIdHex: p.node.toString(16).padStart(4, "0"),
          note: WELL_FORMED_NOTE,
        };
      });
    },
  }),
  "ksuid-validator": defineTool({
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ KSUID",
    overview: [
      "Checks that each line is a KSUID: exactly 27 base62 characters that decode to at most 160 bits.",
      "ពិនិត្យថាបន្ទាត់នីមួយៗជា KSUID៖ តួ base62 ចំនួន ២៧ ដែលឌិកូដទៅមិនលើស ១៦០ ប៊ីត។",
    ],
    use: [
      "you validate request or event IDs produced by Segment-style tooling.",
      "អ្នកផ្ទៀងផ្ទាត់លេខសំណើ ឬព្រឹត្តិការណ៍ដែលបង្កើតដោយឧបករណ៍រចនាបថ Segment។",
    ],
    limit: [
      "Format check only; the random part has no checksum, so a corrupted value that stays in range still passes.",
      "ពិនិត្យតែទម្រង់៖ ផ្នែកចៃដន្យគ្មាន checksum ដូច្នេះតម្លៃខូចដែលនៅក្នុងជួរនៅតែឆ្លងកាត់។",
    ],
    input: true,
    options: [inOpt],
    samples: [{ input: "0ujtsYcgvSTl8PAuAdqWYSMnLOv\nnope" }, { input: "aWgEPTl1tmebfsQzFP4bxwgy80V\nzzzzzzzzzzzzzzzzzzzzzzzzzzz" }],
    related: ["ksuid-timestamp-extractor", "ksuid-generator", "distributed-id-format-detector"],
    refs: ["ksuid"],
    run: (_o, text) => validateReport(text, "KSUID", (v) => ({ ...timeFields(decodeKsuid(v).timestampMs) })),
  }),
  "ksuid-timestamp-extractor": defineTool({
    nameKh: "ឧបករណ៍ស្រង់ពេលវេលា KSUID",
    overview: [
      "Reads the 32-bit timestamp (seconds since 1400000000) from a KSUID and shows the Unix time, the ISO date and the 16-byte payload.",
      "អានពេលវេលា ៣២ ប៊ីត (វិនាទីចាប់ពី 1400000000) ពី KSUID ហើយបង្ហាញពេល Unix កាលបរិច្ឆេទ ISO និង payload ១៦ បៃ។",
    ],
    use: ["you want the creation second of KSUIDs found in logs.", "អ្នកចង់បានវិនាទីបង្កើតនៃ KSUID ដែលរកឃើញក្នុងកំណត់ហេតុ។"],
    limit: [
      "One-second resolution, taken from the generator's clock; it can be wrong and does not prove when the record was made.",
      "ភាពច្បាស់មួយវិនាទី យកពីនាឡិការបស់ម៉ាស៊ីនបង្កើត វាអាចខុស ហើយមិនបញ្ជាក់ពេលបង្កើតកំណត់ត្រាទេ។",
    ],
    input: true,
    options: [inOpt],
    samples: [{ input: "0ujtsYcgvSTl8PAuAdqWYSMnLOv" }, { input: "000000000000000000000000000" }],
    related: ["ksuid-validator", "ulid-timestamp-extractor", "objectid-timestamp-extractor"],
    refs: ["ksuid"],
    run: (_o, text) =>
      decodeReport(text, (v) => {
        const d = decodeKsuid(v);
        return { ...timeFields(d.timestampMs), ksuidSeconds: d.unixSeconds - 1_400_000_000, payloadHex: d.payloadHex };
      }),
  }),
  "cuid-validator": defineTool({
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ CUID",
    overview: [
      "Checks CUID v1 values (c plus 24 lower case base36 characters) and decodes their timestamp, counter and fingerprint.",
      "ពិនិត្យតម្លៃ CUID v1 (c បូកតួ base36 អក្សរតូច ២៤) ហើយឌិកូដពេលវេលា កម្មវិធីរាប់ និង fingerprint។",
    ],
    use: ["you migrate or audit data that still contains old CUIDs.", "អ្នកផ្លាស់ប្តូរ ឬសវនកម្មទិន្នន័យដែលនៅមាន CUID ចាស់។"],
    limit: [
      "CUID v1 is deprecated by its authors. The time is decoded for information only, and a CUID2 does not pass this check.",
      "CUID v1 ត្រូវបានអ្នកនិពន្ធបោះបង់។ ពេលវេលាត្រូវបានឌិកូដសម្រាប់ព័ត៌មានប៉ុណ្ណោះ ហើយ CUID2 មិនឆ្លងកាត់ការពិនិត្យនេះទេ។",
    ],
    input: true,
    options: [inOpt],
    samples: [{ input: "cjld2cjxh0000qzrmn831i7rn\ntz4a98xxat96iws9zmbrgj3a" }, { input: "ck5h2r4k00000ab1c2d3e4f5g" }],
    related: ["cuid2-validator", "cuid-generator", "distributed-id-format-detector"],
    refs: ["cuid"],
    run: (_o, text) =>
      validateReport(text, "CUID v1", (v) => {
        const d = decodeCuid(v);
        if (!d) fail("invalidIdFormat", { kind: "CUID" });
        return { ...timeFields(d!.timestampMs), counter: d!.counter, fingerprint: d!.fingerprint, deprecated: true };
      }),
  }),
  "cuid2-validator": defineTool({
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ CUID2",
    overview: [
      "Applies the reference CUID2 check: lower case letters and digits, starting with a letter, between 2 and 98 characters (24 by default).",
      "អនុវត្តការពិនិត្យ CUID2 យោង៖ អក្សរតូច និងលេខ ចាប់ផ្តើមដោយអក្សរ ពី ២ ដល់ ៩៨ តួ (លំនាំដើម ២៤)។",
    ],
    use: ["you validate CUID2 input at an API boundary.", "អ្នកផ្ទៀងផ្ទាត់ទិន្នន័យ CUID2 នៅព្រំដែន API។"],
    limit: [
      "CUID2 is a hash with no internal structure, so this only tests the shape; many random lower case strings pass. Set a required length to be stricter.",
      "CUID2 ជា hash គ្មានរចនាសម្ព័ន្ធខាងក្នុង ដូច្នេះពិនិត្យតែរូបរាង៖ ខ្សែអក្សរតូចចៃដន្យជាច្រើនឆ្លងកាត់។ កំណត់ប្រវែងតម្រូវដើម្បីតឹងរ៉ឹងជាង។",
    ],
    input: true,
    options: [inOpt, expectLengthO],
    samples: [{ input: "tz4a98xxat96iws9zmbrgj3a\nTZ4A98" }, { input: "pfh0haxfpzowht3oi213cqos", expectedLength: 24 }],
    related: ["cuid-validator", "cuid2-generator", "distributed-id-format-detector"],
    refs: ["cuid2"],
    run: (o, text) => {
      const want = o.int("expectedLength", null, 1, 98);
      return validateReport(text, "CUID2", (v) => {
        if (!isCuid2(v)) fail("invalidIdFormat", { kind: "CUID2" });
        if (want !== null && v.length !== want) fail("invalidIdLength", { expected: want, actual: v.length });
        return { length: v.length };
      });
    },
  }),
  "xid-validator": defineTool({
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ XID",
    overview: [
      "Checks that each line is an XID: 20 characters 0-9 a-v whose last character carries only the single spare bit.",
      "ពិនិត្យថាបន្ទាត់នីមួយៗជា XID៖ តួ 0-9 a-v ចំនួន ២០ ដែលតួចុងក្រោយមានតែប៊ីតបម្រុងមួយ។",
    ],
    use: ["you validate IDs from services that use rs/xid.", "អ្នកផ្ទៀងផ្ទាត់លេខសម្គាល់ពីសេវាដែលប្រើ rs/xid។"],
    limit: [
      "Format check only (upper case is rejected, as in the reference decoder); it does not prove the value was issued.",
      "ពិនិត្យតែទម្រង់ (អក្សរធំត្រូវបានបដិសេធដូចឌិកូដឯកសារយោង); វាមិនបញ្ជាក់ថាតម្លៃត្រូវបានចេញទេ។",
    ],
    input: true,
    options: [inOpt],
    samples: [{ input: "9m4e2mr0ui3e8a215n4g\n9M4E2MR0UI3E8A215N4G" }, { input: "00000000000000000000\nvvvvvvvvvvvvvvvvvvvv" }],
    related: ["xid-decoder", "xid-generator", "distributed-id-format-detector"],
    refs: ["xid"],
    run: (_o, text) => validateReport(text, "XID", (v) => ({ ...timeFields(decodeXid(v).timestampMs) })),
  }),
  "xid-decoder": defineTool({
    nameKh: "ឧបករណ៍ឌិកូដ XID",
    overview: [
      "Splits an XID into its 4-byte time, 3-byte machine, 2-byte process ID and 3-byte counter.",
      "បំបែក XID ជាពេលវេលា ៤ បៃ ម៉ាស៊ីន ៣ បៃ លេខដំណើរការ ២ បៃ និងកម្មវិធីរាប់ ៣ បៃ។",
    ],
    use: ["you trace where and when an XID was made.", "អ្នកតាមដានកន្លែង និងពេលដែល XID ត្រូវបានបង្កើត។"],
    limit: [
      "The machine and process fields are whatever the generator wrote (a hash of the host name in the Go library, random in a browser) and are not proof of origin.",
      "វាលម៉ាស៊ីន និងដំណើរការជាអ្វីដែលម៉ាស៊ីនបង្កើតបានសរសេរ (hash នៃឈ្មោះម៉ាស៊ីនក្នុងបណ្ណាល័យ Go ចៃដន្យក្នុងកម្មវិធីរុករក) ហើយមិនបញ្ជាក់ប្រភពទេ។",
    ],
    input: true,
    options: [inOpt],
    samples: [{ input: "9m4e2mr0ui3e8a215n4g" }, { input: "9m4e2mr0ui3e8a215n4g\nbva9qeo0jn1kq0r2c5ng" }],
    related: ["xid-validator", "xid-generator", "objectid-timestamp-extractor"],
    refs: ["xid"],
    run: (_o, text) =>
      decodeReport(text, (v) => {
        const d = decodeXid(v);
        return { ...timeFields(d.timestampMs), machineHex: d.machineHex, processId: d.processId, counter: d.counter };
      }),
  }),
  "typeid-validator": defineTool({
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ TypeID",
    overview: [
      "Checks TypeIDs against the specification: a lower case prefix (optional, up to 63 characters), an underscore and a 26-character suffix that starts with 0-7.",
      "ពិនិត្យ TypeID តាមការបញ្ជាក់៖ បុព្វបទអក្សរតូច (ជាជម្រើស រហូតដល់ ៦៣ តួ) សញ្ញា _ និង suffix ២៦ តួដែលចាប់ផ្តើមដោយ 0-7។",
    ],
    use: [
      "you validate typed IDs from an API, optionally requiring a specific prefix.",
      "អ្នកផ្ទៀងផ្ទាត់លេខសម្គាល់មានប្រភេទពី API ដោយអាចតម្រូវបុព្វបទជាក់លាក់។",
    ],
    limit: [
      "Checks the syntax of version 0.3 only; it does not require the UUID inside to be a v7 and does not prove the ID was issued.",
      "ពិនិត្យតែវាក្យសម្ព័ន្ធកំណែ 0.3៖ វាមិនតម្រូវឱ្យ UUID ខាងក្នុងជា v7 ទេ ហើយមិនបញ្ជាក់ថាលេខត្រូវបានចេញទេ។",
    ],
    input: true,
    options: [
      inOpt,
      {
        name: "prefix",
        type: "text",
        default: "",
        desc: ["Required prefix (empty accepts any valid prefix).", "បុព្វបទតម្រូវ (ទទេទទួលយកបុព្វបទត្រឹមត្រូវណាមួយ)។"],
      },
    ],
    samples: [
      { input: "user_01h2e8kqvbfwea724h75qc655w\nUser_01h2e8kqvbfwea724h75qc655w" },
      { input: "order_00000000000000000000000000\nuser_00000000000000000000000000", prefix: "user" },
    ],
    related: ["typeid-decoder", "typeid-generator", "distributed-id-format-detector"],
    refs: ["typeid"],
    run: (o, text) => {
      const want = o.str("prefix", "") ?? "";
      return validateReport(text, "TypeID", (v) => {
        const t = parseTypeId(v);
        if (want && t.prefix !== want) fail("invalidIdFormat", { kind: `TypeID (${want})` });
        return { prefix: t.prefix };
      });
    },
  }),
  "typeid-decoder": defineTool({
    nameKh: "ឧបករណ៍ឌិកូដ TypeID",
    overview: [
      "Splits a TypeID into prefix and suffix and decodes the suffix to its UUID, with the UUID version and, for v7, the timestamp.",
      "បំបែក TypeID ជាបុព្វបទ និង suffix ហើយឌិកូដ suffix ទៅជា UUID ជាមួយកំណែ UUID និងសម្រាប់ v7 ពេលវេលា។",
    ],
    use: ["you need the UUID to store or compare a TypeID in a UUID column.", "អ្នកត្រូវការ UUID ដើម្បីរក្សាទុក ឬប្រៀបធៀប TypeID ក្នុងជួរ UUID។"],
    limit: [
      "The prefix is a label chosen by the application, not part of the UUID. A timestamp is shown only when the UUID is version 7.",
      "បុព្វបទជាស្លាកដែលកម្មវិធីជ្រើស មិនមែនជាផ្នែកនៃ UUID ទេ។ ពេលវេលាបង្ហាញតែនៅពេល UUID ជាកំណែ 7។",
    ],
    input: true,
    options: [inOpt],
    samples: [{ input: "user_01h2e8kqvbfwea724h75qc655w" }, { input: "00000000000000000000000000" }],
    related: ["typeid-validator", "typeid-generator", "uuid-inspector"],
    refs: ["typeid", "rfc9562"],
    run: (_o, text) =>
      decodeReport(text, (v) => {
        const d = describeTypeId(v);
        return { ...d, ...(d.timestampMs === null ? {} : timeFields(d.timestampMs)) };
      }),
  }),
  "tsid-decoder": defineTool({
    nameKh: "ឧបករណ៍ឌិកូដ TSID",
    overview: [
      "Decodes a 13-character TSID into its time (ms since 2020-01-01), node, counter and the 64-bit number.",
      "ឌិកូដ TSID ១៣ តួជាពេលវេលា (ms ចាប់ពី 2020-01-01) node កម្មវិធីរាប់ និងលេខ ៦៤ ប៊ីត។",
    ],
    use: [
      "you inspect time-sortable keys made by tsid-creator or compatible libraries.",
      "អ្នកពិនិត្យគន្លឹះតម្រៀបតាមពេលដែលបង្កើតដោយ tsid-creator ឬបណ្ណាល័យឆបគ្នា។",
    ],
    limit: [
      "The split between node and counter is not stored in the TSID: set the node bits used by the generator (10 by default) or the node and counter fields will be wrong.",
      "ការបែងចែករវាង node និងកម្មវិធីរាប់មិនត្រូវបានរក្សាទុកក្នុង TSID ទេ៖ កំណត់ប៊ីត node ដែលម៉ាស៊ីនបង្កើតប្រើ (លំនាំដើម ១០) បើមិនដូច្នោះវាល node និងកម្មវិធីរាប់នឹងខុស។",
    ],
    input: true,
    options: [
      inOpt,
      {
        name: "nodeBits",
        type: "number",
        default: TSID_DEFAULT_NODE_BITS,
        min: 0,
        max: 20,
        desc: ["Bits of the 22 low bits used for the node.", "ប៊ីតក្នុង ២២ ប៊ីតទាបដែលប្រើសម្រាប់ node។"],
      },
    ],
    samples: [{ input: "0AXRTR4QD0M8F" }, { input: "0AXRTR4QD0M8F", nodeBits: 8 }],
    related: ["tsid-generator", "snowflake-id-decoder", "distributed-id-format-detector"],
    refs: ["tsid"],
    run: (o, text) => {
      const bits = o.int("nodeBits", TSID_DEFAULT_NODE_BITS, 0, 20);
      return decodeReport(text, (v) => {
        const p = tsidParts(v, bits);
        return {
          number: p.id.toString(),
          epoch: TSID_EPOCH,
          ...timeFields(p.timestampMs),
          node: p.node,
          counter: p.counter,
          note: WELL_FORMED_NOTE,
        };
      });
    },
  }),
  "objectid-validator": defineTool({
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ ObjectId",
    overview: [
      "Checks that each line is a MongoDB ObjectId: exactly 24 hexadecimal digits.",
      "ពិនិត្យថាបន្ទាត់នីមួយៗជា MongoDB ObjectId៖ ខ្ទង់ hexadecimal ចំនួន ២៤ ពិតប្រាកដ។",
    ],
    use: ["you sanitise ids before querying MongoDB.", "អ្នកសម្អាតលេខសម្គាល់មុនសួរ MongoDB។"],
    limit: [
      "Any 24 hex digits pass, so this cannot tell a real ObjectId from random hex; it does not check that a document exists.",
      "ខ្ទង់ hex ២៤ ណាក៏ឆ្លងកាត់ ដូច្នេះមិនអាចបែងចែក ObjectId ពិតពី hex ចៃដន្យទេ; វាមិនពិនិត្យថាឯកសារមានពិតទេ។",
    ],
    input: true,
    options: [inOpt],
    samples: [
      { input: "507f1f77bcf86cd799439011\n507f1f77bcf86cd79943901" },
      { input: "507F1F77BCF86CD799439011\nzzzzzzzzzzzzzzzzzzzzzzzz" },
    ],
    related: ["objectid-timestamp-extractor", "objectid-generator", "distributed-id-format-detector"],
    refs: ["objectid"],
    run: (_o, text) =>
      validateReport(text, "ObjectId", (v) => {
        if (!OBJECTID_RE.test(v)) fail("invalidIdFormat", { kind: "ObjectId" });
        return { canonical: v.toLowerCase(), ...timeFields(decodeObjectId(v).timestampMs) };
      }),
  }),
  "objectid-timestamp-extractor": defineTool({
    nameKh: "ឧបករណ៍ស្រង់ពេលវេលា ObjectId",
    overview: [
      "Reads the 4-byte creation time out of ObjectIds and shows the random value and counter next to it.",
      "អានពេលបង្កើត ៤ បៃចេញពី ObjectId ហើយបង្ហាញតម្លៃចៃដន្យ និងកម្មវិធីរាប់នៅក្បែរ។",
    ],
    use: [
      "you want to know when documents were created without a separate date field.",
      "អ្នកចង់ដឹងថាឯកសារត្រូវបានបង្កើតពេលណាដោយគ្មានវាលកាលបរិច្ឆេទដាច់ដោយឡែក។",
    ],
    limit: [
      "One-second resolution from the creating client's clock; documents inserted with an explicit _id may carry any time.",
      "ភាពច្បាស់មួយវិនាទីពីនាឡិការបស់ client បង្កើត; ឯកសារដែលបញ្ចូលជាមួយ _id ច្បាស់លាស់អាចមានពេលវេលាណាក៏បាន។",
    ],
    input: true,
    options: [inOpt],
    samples: [{ input: "507f1f77bcf86cd799439011" }, { input: "507f1f77bcf86cd799439011\n65a1b2c3d4e5f60718293a4b" }],
    related: ["objectid-validator", "ulid-timestamp-extractor", "ksuid-timestamp-extractor"],
    refs: ["objectid"],
    run: (_o, text) =>
      decodeReport(text, (v) => {
        if (!OBJECTID_RE.test(v)) fail("invalidIdFormat", { kind: "ObjectId" });
        const d = decodeObjectId(v);
        return { ...timeFields(d.timestampMs), randomHex: d.randomHex, counter: d.counter };
      }),
  }),
  "firebase-push-id-decoder": defineTool({
    nameKh: "ឧបករណ៍ឌិកូដ Firebase Push ID",
    overview: [
      "Decodes the first 8 characters of a Firebase push ID into a millisecond timestamp and shows the 12 random characters.",
      "ឌិកូដតួ ៨ ដំបូងនៃ Firebase push ID ជាពេលវេលាមីលីវិនាទី ហើយបង្ហាញតួចៃដន្យ ១២។",
    ],
    use: [
      "you date entries of a Firebase Realtime Database list from their keys.",
      "អ្នកកំណត់កាលបរិច្ឆេទធាតុនៃបញ្ជី Firebase Realtime Database ពីគន្លឹះរបស់វា។",
    ],
    limit: [
      "The time is the client clock at push time (not server time); keys not made by push() may look valid but decode to meaningless dates.",
      "ពេលវេលាជានាឡិកា client ពេល push (មិនមែនពេលម៉ាស៊ីនមេ); គន្លឹះដែលមិនបង្កើតដោយ push() អាចមើលទៅត្រឹមត្រូវ ប៉ុន្តែឌិកូដជាកាលបរិច្ឆេទគ្មានន័យ។",
    ],
    input: true,
    options: [inOpt],
    samples: [{ input: "-NQ2kFexampleAbCdEfG" }, { input: "-MxYz1234567890abcde" }],
    related: ["firebase-push-id-generator", "ulid-timestamp-extractor", "distributed-id-format-detector"],
    refs: ["firebase"],
    run: (_o, text) =>
      decodeReport(text, (v) => {
        if (!PUSH_RE.test(v)) fail("invalidIdFormat", { kind: "Firebase push ID" });
        const d = decodePushId(v);
        return { ...timeFields(d.timestampMs), randomChars: d.randomChars };
      }),
  }),
  ...distCalcTools,
};
