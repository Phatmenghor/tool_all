/* Distributed ID Generators, part 1 (11 tools): ULID, Nano ID, Snowflake, Sonyflake, KSUID, CUID, CUID2, XID, TypeID, TSID. */
import type { Opts } from "../../shared/opts";
import { alphabetChars } from "../core/ids/common";
import { Cuid2State, CuidState, CUID2_DEFAULT, CUID2_MAX } from "../core/ids/cuid";
import { FlakeState, LAYOUTS, SONYFLAKE_EPOCH, type FlakeLayout } from "../core/ids/flake";
import { newKsuid } from "../core/ids/ksuid";
import { NANO_ALPHABET, NANO_DEFAULT_SIZE, NANO_MAX_SIZE, nanoBits, nanoid } from "../core/ids/nanoid";
import { countO, flakeCustomOpts, layoutO, lowercaseO, nodeO, tsMs } from "../core/ids/options";
import { TsidState, tsidText } from "../core/ids/tsid";
import { typeidText } from "../core/ids/typeid";
import { UlidState } from "../core/ids/ulid";
import { XidState } from "../core/ids/xid";
import { fail } from "../core/errors";
import { defineTool, sel, type IdOption, type IdTool } from "../core/spec";
import { V7State } from "../core/uuid";
import { lineRun } from "./dist-gen-common";
import { distGenMoreTools } from "./dist-gen-more";

const TS = 1645557742000;
const lengthO = (def: number, max: number): IdOption => ({ name: "length", type: "number", default: def, min: 1, max });
const flakeLayoutOf = (o: Opts): FlakeLayout => {
  const key = o.choice("layout", ["twitter", "discord", "custom"] as const, "twitter");
  if (key !== "custom") return LAYOUTS[key];
  const epoch = o.int("epoch", null, 0);
  if (epoch === null) fail("invalidRange");
  const nodeBits = o.int("datacenterBits", 5, 0, 20) + o.int("workerBits", 5, 0, 20);
  const seqBits = o.int("sequenceBits", 12, 0, 24);
  return { epoch, timeBits: 63 - nodeBits - seqBits, nodeBits, seqBits, unitMs: 1 };
};
const upperOr = (o: Opts, s: string) => (o.bool("lowercase", false) ? s.toLowerCase() : s);

export const distGenCoreTools: Record<string, IdTool> = {
  "ulid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត ULID",
    overview: [
      "Creates ULIDs: a 48-bit Unix millisecond timestamp and 80 random bits written as 26 Crockford base32 characters.",
      "បង្កើត ULID៖ ពេលវេលា Unix មីលីវិនាទី ៤៨ ប៊ីត និងប៊ីតចៃដន្យ ៨០ សរសេរជាតួ Crockford base32 ចំនួន ២៦។",
    ],
    use: [
      "you want sortable, URL-safe identifiers without a central counter.",
      "អ្នកចង់បានលេខសម្គាល់ដែលតម្រៀបបាន សុវត្ថិភាព URL ដោយគ្មានកម្មវិធីរាប់កណ្តាល។",
    ],
    limit: [
      "Values made inside the same millisecond are not ordered here (use the monotonic tool). Random, not guaranteed unique, not officially assigned, and the creation time is visible.",
      "តម្លៃដែលបង្កើតក្នុងមីលីវិនាទីតែមួយមិនមានលំដាប់ទេ (ប្រើឧបករណ៍ monotonic)។ ចៃដន្យ មិនធានាភាពមិនស្ទួន មិនត្រូវបានចេញដោយស្ថាប័នណាមួយ ហើយពេលបង្កើតអាចមើលឃើញ។",
    ],
    options: [countO, tsMs(2 ** 48 - 1), lowercaseO],
    samples: [{ count: 3 }, { count: 2, timestamp: 1469918176385, lowercase: true }],
    related: ["monotonic-ulid-generator", "ulid-validator", "ulid-timestamp-extractor"],
    refs: ["ulid", "webcrypto"],
    volatile: true,
    verify: "npx --yes ulid  # or compare with the ulid specification",
    run: (o) => {
      const st = new UlidState();
      return lineRun(o, (now) => upperOr(o, st.next(now, false)), { scheme: "ULID" });
    },
  }),
  "monotonic-ulid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត ULID monotonic",
    overview: [
      "Creates ULIDs in strictly increasing order: inside one millisecond the 80-bit random part is incremented by one.",
      "បង្កើត ULID តាមលំដាប់កើនឡើងយ៉ាងតឹងរ៉ឹង៖ ក្នុងមីលីវិនាទីតែមួយ ផ្នែកចៃដន្យ ៨០ ប៊ីតត្រូវបន្ថែមមួយ។",
    ],
    use: [
      "you generate many ULIDs per millisecond and need them to sort in creation order.",
      "អ្នកបង្កើត ULID ច្រើនក្នុងមួយមីលីវិនាទី ហើយត្រូវការឱ្យតម្រៀបតាមលំដាប់បង្កើត។",
    ],
    limit: [
      "Order is guaranteed inside this run only; other machines and later runs are not coordinated, and an incremented value is more predictable than a random one. Overflow of the random part is reported as an error.",
      "លំដាប់ត្រូវបានធានាក្នុងការដំណើរការនេះប៉ុណ្ណោះ ម៉ាស៊ីនផ្សេង និងការដំណើរការក្រោយមិនត្រូវបានសម្របសម្រួលទេ ហើយតម្លៃដែលបន្ថែមមួយងាយទាយជាងតម្លៃចៃដន្យ។ ការហៀរនៃផ្នែកចៃដន្យត្រូវបានរាយការណ៍ជាកំហុស។",
    ],
    options: [countO, tsMs(2 ** 48 - 1), lowercaseO],
    samples: [
      { count: 4, timestamp: 1469918176385 },
      { count: 3, lowercase: true },
    ],
    related: ["ulid-generator", "time-sortable-id-generator", "ulid-validator"],
    refs: ["ulid"],
    volatile: true,
    run: (o) => {
      const st = new UlidState();
      return lineRun(o, (now) => upperOr(o, st.next(now, true)), { scheme: "ULID", monotonic: true });
    },
  }),
  "nano-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត Nano ID",
    overview: [
      "Creates Nano IDs: 21 characters (adjustable) from the 64-character URL-safe alphabet, drawn without modulo bias.",
      "បង្កើត Nano ID៖ ២១ តួ (អាចកែ) ពីអក្ខរក្រមសុវត្ថិភាព URL ចំនួន ៦៤ ដោយគ្មាន modulo bias។",
    ],
    use: [
      "you want short random identifiers for URLs, tokens in test data or file names.",
      "អ្នកចង់បានលេខសម្គាល់ចៃដន្យខ្លីសម្រាប់ URL ទិន្នន័យតេស្ត ឬឈ្មោះឯកសារ។",
    ],
    limit: [
      "Random, not guaranteed unique, not officially assigned. Shortening the length reduces the collision margin; use the collision calculator.",
      "ចៃដន្យ មិនធានាភាពមិនស្ទួន មិនត្រូវបានចេញដោយស្ថាប័នណាមួយ។ ការបន្ថយប្រវែងកាត់បន្ថយរឹមបុកគ្នា ប្រើឧបករណ៍គណនាការបុកគ្នា។",
    ],
    options: [countO, lengthO(NANO_DEFAULT_SIZE, NANO_MAX_SIZE)],
    samples: [{ count: 3 }, { count: 2, length: 12 }],
    related: ["custom-nano-id-generator", "nano-id-validator", "distributed-id-collision-calculator"],
    refs: ["nanoid", "webcrypto"],
    volatile: true,
    run: (o) => {
      const size = o.int("length", NANO_DEFAULT_SIZE, 1, NANO_MAX_SIZE);
      return lineRun(o, () => nanoid(size), { length: size, entropyBits: nanoBits(size, 64) });
    },
  }),
  "custom-nano-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត Nano ID ផ្ទាល់ខ្លួន",
    overview: [
      "Creates Nano ID style values from your own alphabet and length, and reports the entropy of one value.",
      "បង្កើតតម្លៃរចនាបថ Nano ID ពីអក្ខរក្រម និងប្រវែងផ្ទាល់ខ្លួន ហើយរាយការណ៍ entropy នៃតម្លៃមួយ។",
    ],
    use: [
      "you need codes with a restricted character set, such as digits only or no look-alike letters.",
      "អ្នកត្រូវការកូដដែលមានសំណុំតួអក្សរកំណត់ ដូចជាលេខតែប៉ុណ្ណោះ ឬគ្មានអក្សរស្រដៀងគ្នា។",
    ],
    limit: [
      "A small alphabet or short length makes clashes likely: the reported entropy is the true strength. Not officially assigned and not guaranteed unique.",
      "អក្ខរក្រមតូច ឬប្រវែងខ្លីធ្វើឱ្យការបុកគ្នាងាយកើតឡើង៖ entropy ដែលរាយការណ៍ជាកម្លាំងពិត។ មិនត្រូវបានចេញដោយស្ថាប័នណាមួយ ហើយមិនធានាភាពមិនស្ទួន។",
    ],
    options: [
      countO,
      lengthO(NANO_DEFAULT_SIZE, NANO_MAX_SIZE),
      { name: "alphabet", type: "text", default: "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ", required: true },
    ],
    samples: [
      { count: 3, length: 10, alphabet: "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ" },
      { count: 3, length: 6, alphabet: "0123456789" },
    ],
    related: ["nano-id-generator", "short-unique-id-generator", "id-entropy-calculator"],
    refs: ["nanoid", "webcrypto"],
    volatile: true,
    run: (o) => {
      const size = o.int("length", NANO_DEFAULT_SIZE, 1, NANO_MAX_SIZE);
      const alphabet = o.str("alphabet", NANO_ALPHABET, true) ?? NANO_ALPHABET;
      const chars = alphabetChars(alphabet);
      return lineRun(o, () => nanoid(size, alphabet), {
        length: size,
        alphabetSize: chars.length,
        entropyBits: Math.round(nanoBits(size, chars.length) * 100) / 100,
      });
    },
  }),
  "snowflake-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត Snowflake ID",
    overview: [
      "Creates 64-bit Snowflake IDs: 41 bits of milliseconds since an epoch, 10 bits of datacenter and worker, 12 bits of sequence, written in decimal.",
      "បង្កើត Snowflake ID ៦៤ ប៊ីត៖ ៤១ ប៊ីតមីលីវិនាទីចាប់ពី epoch ១០ ប៊ីត datacenter និង worker ១២ ប៊ីតលំដាប់ សរសេរជាទសភាគ។",
    ],
    use: [
      "you design distributed numeric keys or want sample IDs in the Twitter or Discord layout.",
      "អ្នករចនាលេខគន្លឹះចែកចាយ ឬចង់បានលេខគំរូតាមទម្រង់ Twitter ឬ Discord។",
    ],
    limit: [
      "Uniqueness depends on you giving every generator its own datacenter and worker number: nothing here coordinates them. A full sequence borrows the next millisecond. IDs are generated locally, not issued by Twitter or Discord.",
      "ភាពមិនស្ទួនអាស្រ័យលើអ្នកផ្តល់លេខ datacenter និង worker ផ្សេងគ្នាដល់ម៉ាស៊ីននីមួយៗ៖ គ្មានអ្វីសម្របសម្រួលទីនេះទេ។ លំដាប់ពេញខ្ចីមីលីវិនាទីបន្ទាប់។ លេខសម្គាល់ត្រូវបានបង្កើតក្នុងកុំព្យូទ័រ មិនមែនចេញដោយ Twitter ឬ Discord ទេ។",
    ],
    options: [
      countO,
      layoutO(["twitter", "discord", "custom"], "twitter"),
      nodeO("datacenterId", 1048575),
      nodeO("workerId", 1048575),
      tsMs(),
      ...flakeCustomOpts,
    ],
    samples: [
      { count: 3, layout: "twitter", datacenterId: 1, workerId: 7, timestamp: TS },
      { count: 3, layout: "discord", datacenterId: 0, workerId: 1, timestamp: TS },
    ],
    related: ["snowflake-id-decoder", "instagram-style-id-generator", "distributed-id-capacity-calculator"],
    refs: ["snowflake"],
    volatile: true,
    run: (o) => {
      const layout = flakeLayoutOf(o);
      const workerBits = layout.nodeBits === 10 ? 5 : o.int("workerBits", 5, 0, 20);
      const dc = o.int("datacenterId", 0, 0);
      const worker = o.int("workerId", 0, 0);
      if (worker >= 2 ** workerBits || dc >= 2 ** (layout.nodeBits - workerBits)) fail("invalidRange");
      const st = new FlakeState(layout, (dc << workerBits) | worker);
      return lineRun(o, (now) => st.next(now).toString(), { layout: o.str("layout", "twitter"), epoch: layout.epoch });
    },
  }),
  "sonyflake-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត Sonyflake ID",
    overview: [
      "Creates Sonyflake IDs: 39 bits of 10 ms units since a start time, an 8-bit sequence and a 16-bit machine ID.",
      "បង្កើត Sonyflake ID៖ ៣៩ ប៊ីតនៃឯកតា ១០ ms ចាប់ពីពេលចាប់ផ្តើម លំដាប់ ៨ ប៊ីត និង machine ID ១៦ ប៊ីត។",
    ],
    use: [
      "you want fewer IDs per millisecond but a longer lifetime and more machines than Snowflake.",
      "អ្នកចង់បានលេខសម្គាល់តិចក្នុងមួយមីលីវិនាទី ប៉ុន្តែអាយុកាលវែងជាង និងម៉ាស៊ីនច្រើនជាង Snowflake។",
    ],
    limit: [
      "Machine IDs must be unique across your fleet; the default start time is 2014-09-01T00:00:00Z. At most 256 IDs per 10 ms per machine, then the next unit is borrowed. Not issued by Sony.",
      "Machine ID ត្រូវតែមិនស្ទួនក្នុងកងម៉ាស៊ីនរបស់អ្នក ពេលចាប់ផ្តើមលំនាំដើមគឺ 2014-09-01T00:00:00Z។ ច្រើនបំផុត ២៥៦ ក្នុង ១០ ms ក្នុងមួយម៉ាស៊ីន បន្ទាប់មកខ្ចីឯកតាបន្ទាប់។ មិនចេញដោយ Sony ទេ។",
    ],
    options: [
      countO,
      {
        name: "machineId",
        type: "number",
        default: 1,
        min: 0,
        max: 65535,
        desc: ["Machine number from 0 to 65535.", "លេខម៉ាស៊ីនពី ០ ដល់ ៦៥៥៣៥។"],
      },
      { name: "epoch", type: "number", default: SONYFLAKE_EPOCH, min: 0 },
      tsMs(),
    ],
    samples: [
      { count: 3, machineId: 1, timestamp: TS },
      { count: 3, machineId: 65535, timestamp: TS, epoch: 1577836800000 },
    ],
    related: ["sonyflake-id-decoder", "snowflake-id-generator", "distributed-id-capacity-calculator"],
    refs: ["sonyflake"],
    volatile: true,
    run: (o) => {
      const layout = { ...LAYOUTS.sonyflake, epoch: o.int("epoch", SONYFLAKE_EPOCH, 0) };
      const st = new FlakeState(layout, o.int("machineId", 1, 0, 65535));
      return lineRun(o, (now) => st.next(now).toString(), { epoch: layout.epoch });
    },
  }),
  "ksuid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត KSUID",
    overview: [
      "Creates KSUIDs: a 32-bit timestamp in seconds since 2014-05-13 (epoch 1400000000) and 128 random bits, as 27 base62 characters.",
      "បង្កើត KSUID៖ ពេលវេលា ៣២ ប៊ីតជាវិនាទីចាប់ពី epoch 1400000000 និងប៊ីតចៃដន្យ ១២៨ ជាតួ base62 ចំនួន ២៧។",
    ],
    use: [
      "you want sortable identifiers with a large random part, for example for event or request logs.",
      "អ្នកចង់បានលេខសម្គាល់ដែលតម្រៀបបាន និងមានផ្នែកចៃដន្យធំ ឧទាហរណ៍សម្រាប់កំណត់ត្រាព្រឹត្តិការណ៍ ឬសំណើ។",
    ],
    limit: [
      "Sorted by second only; values inside one second are in random order. Not guaranteed unique, not officially assigned, and the timestamp is readable. The 32-bit second counter overflows in 2150.",
      "តម្រៀបតាមវិនាទីប៉ុណ្ណោះ តម្លៃក្នុងវិនាទីតែមួយមានលំដាប់ចៃដន្យ។ មិនធានាភាពមិនស្ទួន មិនត្រូវបានចេញដោយស្ថាប័នណាមួយ ហើយពេលវេលាអាចអានបាន។ ប៊ីតវិនាទី ៣២ ហៀរក្នុងឆ្នាំ ២១៥០។",
    ],
    options: [countO, tsMs()],
    samples: [{ count: 3 }, { count: 2, timestamp: TS }],
    related: ["ksuid-validator", "ksuid-timestamp-extractor", "time-sortable-id-generator"],
    refs: ["ksuid"],
    volatile: true,
    run: (o) => lineRun(o, (now) => newKsuid(now), { scheme: "KSUID" }),
  }),
  "cuid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត CUID",
    overview: [
      "Creates CUID v1 values: c, a base36 timestamp, a counter, a fingerprint and random blocks (25 characters).",
      "បង្កើតតម្លៃ CUID v1៖ c ពេលវេលា base36 កម្មវិធីរាប់ fingerprint និងប្លុកចៃដន្យ (២៥ តួ)។",
    ],
    use: ["you must produce CUIDs for a legacy system that still expects the v1 shape.", "អ្នកត្រូវបង្កើត CUID សម្រាប់ប្រព័ន្ធចាស់ដែលនៅរំពឹងរូបរាង v1។"],
    limit: [
      "The authors of CUID deprecate v1 because it leaks the time and a host fingerprint and is guessable; use CUID2 for new work. The fingerprint here is random, no host data is read. Not guaranteed unique.",
      "អ្នកនិពន្ធ CUID បោះបង់ v1 ព្រោះបង្ហាញពេលវេលា និង fingerprint ម៉ាស៊ីន ហើយអាចទាយបាន សម្រាប់ការងារថ្មីសូមប្រើ CUID2។ fingerprint ទីនេះចៃដន្យ មិនអានទិន្នន័យម៉ាស៊ីនទេ។ មិនធានាភាពមិនស្ទួន។",
    ],
    options: [countO, tsMs()],
    samples: [{ count: 3, timestamp: TS }, { count: 2 }],
    related: ["cuid2-generator", "cuid-validator", "cuid2-validator"],
    refs: ["cuid"],
    volatile: true,
    run: (o) => {
      const st = new CuidState();
      return lineRun(o, (now) => st.next(now), { scheme: "CUID v1", deprecated: true });
    },
  }),
  "cuid2-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត CUID2",
    overview: [
      "Creates CUID2 values: a random first letter followed by a SHA3-512 hash of time, random salt, counter and fingerprint in base36 (24 characters by default).",
      "បង្កើតតម្លៃ CUID2៖ អក្សរដំបូងចៃដន្យ តាមដោយ hash SHA3-512 នៃពេលវេលា អំបិលចៃដន្យ កម្មវិធីរាប់ និង fingerprint ជា base36 (លំនាំដើម ២៤ តួ)។",
    ],
    use: ["you want opaque identifiers that do not reveal the creation time.", "អ្នកចង់បានលេខសម្គាល់ស្រអាប់ដែលមិនបង្ហាញពេលបង្កើត។"],
    limit: [
      "Not sortable. Collision odds depend on the length (use the collision calculator), the values are not guaranteed unique and are not officially assigned. The reference fingerprint of the host is replaced by random data here.",
      "មិនអាចតម្រៀបបាន។ ឱកាសបុកគ្នាអាស្រ័យលើប្រវែង (ប្រើឧបករណ៍គណនា) តម្លៃមិនធានាភាពមិនស្ទួន ហើយមិនត្រូវបានចេញដោយស្ថាប័នណាមួយ។ fingerprint ម៉ាស៊ីនក្នុងឯកសារយោងត្រូវបានជំនួសដោយទិន្នន័យចៃដន្យទីនេះ។",
    ],
    options: [countO, lengthO(CUID2_DEFAULT, CUID2_MAX)],
    samples: [{ count: 3 }, { count: 2, length: 12 }],
    related: ["cuid-generator", "cuid2-validator", "distributed-id-collision-calculator"],
    refs: ["cuid2"],
    volatile: true,
    run: (o) => {
      const size = o.int("length", CUID2_DEFAULT, 1, CUID2_MAX);
      const st = new Cuid2State();
      return lineRun(o, (now) => st.next(size, now), { length: size });
    },
  }),
  "xid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត XID",
    overview: [
      "Creates XIDs: 4 bytes of seconds, 3 bytes machine, 2 bytes process and a 3-byte counter, as 20 lower case base32hex characters.",
      "បង្កើត XID៖ ៤ បៃវិនាទី ៣ បៃម៉ាស៊ីន ២ បៃដំណើរការ និងកម្មវិធីរាប់ ៣ បៃ ជាតួ base32hex អក្សរតូច ២០។",
    ],
    use: [
      "you want compact, sortable identifiers like the ones of the Go library rs/xid.",
      "អ្នកចង់បានលេខសម្គាល់ខ្លី តម្រៀបបាន ដូចបណ្ណាល័យ Go rs/xid។",
    ],
    limit: [
      "The machine and process fields are random here (a browser has neither), so values from separate runs may share them by chance only. Not guaranteed unique and not officially assigned.",
      "វាលម៉ាស៊ីន និងដំណើរការចៃដន្យទីនេះ (កម្មវិធីរុករកមិនមាន) ដូច្នេះការដំណើរការផ្សេងអាចដូចគ្នាដោយចៃដន្យប៉ុណ្ណោះ។ មិនធានាភាពមិនស្ទួន ហើយមិនត្រូវបានចេញដោយស្ថាប័នណាមួយ។",
    ],
    options: [countO, tsMs()],
    samples: [{ count: 3 }, { count: 2, timestamp: TS }],
    related: ["xid-validator", "xid-decoder", "time-sortable-id-generator"],
    refs: ["xid"],
    volatile: true,
    run: (o) => {
      const st = new XidState();
      return lineRun(o, (now) => st.next(now), { scheme: "XID" });
    },
  }),
  "typeid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត TypeID",
    overview: [
      "Creates TypeIDs: a lower case type prefix, an underscore and a UUIDv7 as 26 Crockford base32 characters.",
      "បង្កើត TypeID៖ បុព្វបទប្រភេទអក្សរតូច សញ្ញា _ និង UUIDv7 ជាតួ Crockford base32 ចំនួន ២៦។",
    ],
    use: [
      "you want IDs that say what they identify (user_..., order_...) and still sort by time.",
      "អ្នកចង់បានលេខសម្គាល់ដែលប្រាប់ថាវាកំណត់អ្វី (user_..., order_...) ហើយនៅតែតម្រៀបតាមពេល។",
    ],
    limit: [
      "The prefix is only a label chosen by you. The UUIDv7 part reveals the creation time and is not guaranteed unique. Specification version 0.3.",
      "បុព្វបទគ្រាន់តែជាស្លាកដែលអ្នកជ្រើស។ ផ្នែក UUIDv7 បង្ហាញពេលបង្កើត ហើយមិនធានាភាពមិនស្ទួន។ ការបញ្ជាក់កំណែ 0.3។",
    ],
    options: [
      countO,
      {
        name: "prefix",
        type: "text",
        default: "user",
        desc: [
          "Type prefix: 1 to 63 characters a-z and underscore, starting and ending with a letter (empty for none).",
          "បុព្វបទប្រភេទ៖ ១ ដល់ ៦៣ តួ a-z និង _ ចាប់ផ្តើម និងបញ្ចប់ដោយអក្សរ (ទទេគឺគ្មាន)។",
        ],
      },
      tsMs(2 ** 48 - 1),
    ],
    samples: [
      { count: 3, prefix: "user" },
      { count: 2, prefix: "order_item", timestamp: TS },
    ],
    related: ["typeid-validator", "typeid-decoder", "uuid-v7-generator"],
    refs: ["typeid", "rfc9562"],
    volatile: true,
    run: (o) => {
      const prefix = o.str("prefix", "") ?? "";
      const st = new V7State();
      return lineRun(o, (now) => typeidText(prefix, st.next(now)), { prefix });
    },
  }),
  "tsid-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើត TSID",
    overview: [
      "Creates TSIDs: 42 bits of milliseconds since 2020-01-01, then a node and a counter sharing 22 bits, as 13 Crockford characters or a number.",
      "បង្កើត TSID៖ ៤២ ប៊ីតមីលីវិនាទីចាប់ពី 2020-01-01 បន្ទាប់មក node និងកម្មវិធីរាប់ចែករំលែក ២២ ប៊ីត ជាតួ Crockford ១៣ ឬលេខ។",
    ],
    use: [
      "you want 64-bit time-sortable keys that fit a BIGINT column and still print short.",
      "អ្នកចង់បានគន្លឹះ ៦៤ ប៊ីតតម្រៀបតាមពេលដែលសមនឹងជួរ BIGINT ហើយនៅតែខ្លីពេលបោះពុម្ព។",
    ],
    limit: [
      "Nodes must be unique per generator or collisions are possible; the counter starts at a random value and borrows the next millisecond when full. Not officially assigned.",
      "Node ត្រូវតែមិនស្ទួនក្នុងមួយម៉ាស៊ីនបង្កើត បើមិនដូច្នោះអាចបុកគ្នា; កម្មវិធីរាប់ចាប់ផ្តើមពីតម្លៃចៃដន្យ ហើយខ្ចីមីលីវិនាទីបន្ទាប់ពេលពេញ។ មិនត្រូវបានចេញដោយស្ថាប័នណាមួយ។",
    ],
    options: [
      countO,
      nodeO("node", 1048575),
      {
        name: "nodeBits",
        type: "number",
        default: 10,
        min: 0,
        max: 20,
        desc: ["Bits used for the node (the counter gets the remaining 22 minus this).", "ប៊ីតសម្រាប់ node (កម្មវិធីរាប់ទទួលបាន ២២ ដកចំនួននេះ)។"],
      },
      sel("format", ["base32", "number"], "base32"),
      tsMs(),
    ],
    samples: [
      { count: 3, node: 5, timestamp: TS },
      { count: 3, node: 1, format: "number", timestamp: TS },
    ],
    related: ["tsid-decoder", "snowflake-id-generator", "time-sortable-id-generator"],
    refs: ["tsid"],
    volatile: true,
    run: (o) => {
      const st = new TsidState(o.int("node", 0, 0), o.int("nodeBits", 10, 0, 20));
      const asNumber = o.choice("format", ["base32", "number"] as const, "base32") === "number";
      return lineRun(o, (now) => {
        const id = st.next(now);
        return asNumber ? id.toString() : tsidText(id);
      });
    },
  }),
};

export const distGenTools: Record<string, IdTool> = { ...distGenCoreTools, ...distGenMoreTools };
