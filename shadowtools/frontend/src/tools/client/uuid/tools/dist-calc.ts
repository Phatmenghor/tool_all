/* Distributed ID Validation & Analysis, part 2 (5 tools): format detector, comparison, collision, capacity and epoch calculators. */
import type { Opts } from "../../shared/opts";
import { env } from "../core/env";
import { fail } from "../core/errors";
import { iso } from "../core/ids/common";
import { INSTAGRAM_EPOCH, LAYOUTS, TWITTER_EPOCH, DISCORD_EPOCH, SONYFLAKE_EPOCH, composeFlake } from "../core/ids/flake";
import { TSID_EPOCH } from "../core/ids/tsid";
import { ID_KINDS } from "../core/kinds";
import { defineTool, sel, inputOpt, type IdOption, type IdTool } from "../core/spec";
import { inputLines, timeFields } from "./dist-analysis-common";

const kindsOf = (v: string): string[] =>
  Object.values(ID_KINDS)
    .filter((k) => {
      try {
        return k.validate(v);
      } catch {
        return false;
      }
    })
    .map((k) => k.key);

const stampOf = (v: string, keys: string[]): number | null => {
  for (const key of keys) {
    try {
      const t = ID_KINDS[key].timestampMs?.(v);
      if (t !== null && t !== undefined) return t;
    } catch {
      /* try the next kind */
    }
  }
  return null;
};

const num = (name: string, def: number, min: number, max: number, desc: [string, string], extra: Partial<IdOption> = {}): IdOption => ({
  name,
  type: "number",
  default: def,
  min,
  max,
  desc,
  ...extra,
});
const sci = (x: number) => (x === 0 ? "0" : x < 1e-6 || x >= 1e15 ? x.toExponential(4) : String(Number(x.toPrecision(6))));

// ------------------------------------------------------------------------------------------------- collision math
/** Birthday approximation 1 - exp(-n(n-1)/2N) with N = 2^bits, computed with expm1 so tiny probabilities keep precision. */
export const collisionProbability = (n: number, bits: number): number => -Math.expm1((-n * (n - 1)) / 2 / 2 ** bits);
/** IDs needed for a given probability p: n ~ sqrt(2N ln(1/(1-p))). */
export const idsForProbability = (p: number, bits: number): number => Math.sqrt(2 * 2 ** bits * -Math.log1p(-p));

const KIND_KEYS = Object.keys(ID_KINDS);

// ------------------------------------------------------------------------------------------------- capacity math
interface Capacity {
  epoch: number;
  timeBits: number;
  unitMs: number;
  nodeBits: number;
  seqBits: number;
}
const CAPACITY: Record<string, Capacity> = {
  twitter: { epoch: TWITTER_EPOCH, timeBits: 41, unitMs: 1, nodeBits: 10, seqBits: 12 },
  discord: { epoch: DISCORD_EPOCH, timeBits: 42, unitMs: 1, nodeBits: 10, seqBits: 12 },
  instagram: { epoch: INSTAGRAM_EPOCH, timeBits: 41, unitMs: 1, nodeBits: 13, seqBits: 10 },
  sonyflake: { epoch: SONYFLAKE_EPOCH, timeBits: 39, unitMs: 10, nodeBits: 16, seqBits: 8 },
  tsid: { epoch: TSID_EPOCH, timeBits: 42, unitMs: 1, nodeBits: 10, seqBits: 12 },
};

const YEAR_MS = 365.2425 * 86_400_000;

function capacityOf(o: Opts): { key: string; c: Capacity } {
  const key = o.choice("layout", ["twitter", "discord", "instagram", "sonyflake", "tsid", "custom"] as const, "twitter");
  if (key !== "custom") return { key, c: CAPACITY[key] };
  return {
    key,
    c: {
      epoch: o.int("epoch", 0, 0),
      timeBits: o.int("timeBits", 41, 1, 63),
      unitMs: o.int("unitMs", 1, 1, 1_000_000),
      nodeBits: o.int("nodeBits", 10, 0, 32),
      seqBits: o.int("sequenceBits", 12, 0, 32),
    },
  };
}

/** Parses an ISO date or Unix milliseconds. */
function parseInstant(raw: string | null, fallback: number): number {
  if (!raw) return fallback;
  const s = raw.trim();
  const t = /^-?\d{1,16}$/.test(s) ? Number(s) : Date.parse(s);
  if (!Number.isFinite(t) || Math.abs(t) > 8.64e15) fail("invalidDate");
  return t;
}

const layoutOpt = (values: readonly string[], def: string): IdOption => ({
  ...sel("layout", values, def),
  desc: ["Bit layout and epoch preset.", "ទម្រង់ប៊ីត និង epoch ដែលកំណត់ជាមុន។"],
});
const customOpts: IdOption[] = [
  { name: "epoch", type: "number", default: 0, min: 0 },
  num("timeBits", 41, 1, 63, ["Bits of the time field (custom layout).", "ប៊ីតនៃវាលពេលវេលា (ទម្រង់ custom)។"]),
  num("unitMs", 1, 1, 1_000_000, ["Milliseconds per time unit (custom layout).", "មីលីវិនាទីក្នុងមួយឯកតាពេលវេលា (ទម្រង់ custom)។"]),
  num("nodeBits", 10, 0, 32, ["Bits of the node field (custom layout).", "ប៊ីតនៃវាល node (ទម្រង់ custom)។"]),
  num("sequenceBits", 12, 0, 32, ["Bits of the sequence field (custom layout).", "ប៊ីតនៃវាលលំដាប់ (ទម្រង់ custom)។"]),
];

export const distCalcTools: Record<string, IdTool> = {
  "distributed-id-format-detector": defineTool({
    nameKh: "ឧបករណ៍ស្គាល់ទម្រង់លេខសម្គាល់ចែកចាយ",
    overview: [
      "Lists every known ID format each line matches (UUID, ULID, Nano ID, Snowflake, KSUID, CUID, CUID2, XID, ObjectId, TypeID, TSID, Firebase push ID, ...) and the embedded time when there is one.",
      "រាយទម្រង់លេខសម្គាល់ដែលស្គាល់ទាំងអស់ដែលបន្ទាត់នីមួយៗត្រូវគ្នា (UUID, ULID, Nano ID, Snowflake, KSUID, CUID, CUID2, XID, ObjectId, TypeID, TSID, Firebase push ID, ...) និងពេលវេលាបង្កប់ប្រសិនមាន។",
    ],
    use: [
      "you meet an unknown identifier in a log or a database and want to know what it could be.",
      "អ្នកជួបលេខសម្គាល់មិនស្គាល់ក្នុងកំណត់ហេតុ ឬមូលដ្ឋានទិន្នន័យ ហើយចង់ដឹងថាវាអាចជាអ្វី។",
    ],
    limit: [
      "Detection is by shape, so ambiguity is normal: 24 hex digits are an ObjectId and also look like other things, and a 19-digit number may be a Snowflake or a plain number. Treat the answer as candidates, not as proof.",
      "ការស្គាល់ផ្អែកលើរូបរាង ដូច្នេះភាពមិនច្បាស់ជារឿងធម្មតា៖ ខ្ទង់ hex ២៤ ជា ObjectId ហើយក៏ស្រដៀងរបស់ផ្សេង ហើយលេខ ១៩ ខ្ទង់អាចជា Snowflake ឬលេខធម្មតា។ ចាត់ទុកចម្លើយជាបេក្ខភាព មិនមែនភស្តុតាងទេ។",
    ],
    input: true,
    options: [inputOpt()],
    samples: [
      { input: "01ARYZ6S41TSV4RRFFQ69G5FAV\n507f1f77bcf86cd799439011\n1541815603606036480" },
      { input: "0ujtsYcgvSTl8PAuAdqWYSMnLOv\n9m4e2mr0ui3e8a215n4g\nuser_01h2e8kqvbfwea724h75qc655w" },
    ],
    related: ["id-format-detector", "distributed-id-comparison", "ulid-validator"],
    refs: ["ulid", "rfc9562"],
    run: (_o, text) => {
      const items = inputLines(text).map((value) => {
        const matches = kindsOf(value);
        const t = stampOf(value, matches);
        return { value, matches, ambiguous: matches.length > 1, ...(t === null ? {} : timeFields(t)) };
      });
      return {
        total: items.length,
        recognised: items.filter((i) => i.matches.length > 0).length,
        items,
        note: "Shape only: several formats can match one value.",
      };
    },
  }),
  "distributed-id-comparison": defineTool({
    nameKh: "ការប្រៀបធៀបលេខសម្គាល់ចែកចាយ",
    overview: [
      "Compares IDs: their formats, embedded times, order by time and order as plain text, and whether any value repeats.",
      "ប្រៀបធៀបលេខសម្គាល់៖ ទម្រង់ ពេលវេលាបង្កប់ លំដាប់តាមពេល និងលំដាប់ជាអត្ថបទធម្មតា និងថាតម្លៃណាមួយស្ទួនឬអត់។",
    ],
    use: [
      "you check whether two or more IDs were created in order, or whether they sort the way you expect in a database.",
      "អ្នកពិនិត្យថាលេខសម្គាល់ពីរ ឬច្រើនត្រូវបានបង្កើតតាមលំដាប់ឬអត់ ឬថាវាតម្រៀបតាមការរំពឹងក្នុងមូលដ្ឋានទិន្នន័យ។",
    ],
    limit: [
      "Times come from the generators' own clocks, and IDs of mixed formats are only comparable by their embedded time; formats without a time (Nano ID, CUID2) give no order.",
      "ពេលវេលាមកពីនាឡិការបស់ម៉ាស៊ីនបង្កើតផ្ទាល់ ហើយលេខសម្គាល់ទម្រង់ចម្រុះប្រៀបធៀបបានតាមពេលវេលាបង្កប់ប៉ុណ្ណោះ; ទម្រង់គ្មានពេលវេលា (Nano ID, CUID2) មិនមានលំដាប់ទេ។",
    ],
    input: true,
    options: [inputOpt()],
    samples: [
      { input: "01ARYZ6S41TSV4RRFFQ69G5FAV\n01BX5ZZKBKACTAV9WEVGEMMVRY" },
      { input: "507f1f77bcf86cd799439011\n65a1b2c3d4e5f60718293a4b\n507f1f77bcf86cd799439011" },
    ],
    related: ["distributed-id-format-detector", "id-duplicate-finder", "time-sortable-id-generator"],
    refs: ["ulid", "rfc9562"],
    run: (_o, text) => {
      const rows = inputLines(text);
      if (rows.length < 2) fail("emptyInput");
      const items = rows.map((value, index) => {
        const kinds = kindsOf(value);
        return { index, value, kinds, timestampMs: stampOf(value, kinds) };
      });
      const timed = items.filter((i) => i.timestampMs !== null);
      const byTime = [...timed].sort((a, b) => a.timestampMs! - b.timestampMs! || a.index - b.index).map((i) => i.index);
      const byText = [...items].sort((a, b) => (a.value < b.value ? -1 : a.value > b.value ? 1 : a.index - b.index)).map((i) => i.index);
      const seen = new Set<string>();
      const repeated = new Set<string>();
      for (const value of rows) {
        if (seen.has(value)) repeated.add(value);
        else seen.add(value);
      }
      const duplicates = [...repeated];
      const [a, b] = items;
      const delta = a.timestampMs !== null && b.timestampMs !== null ? b.timestampMs - a.timestampMs : null;
      return {
        total: items.length,
        items: items.map((i) => ({ ...i, iso: i.timestampMs === null ? null : iso(i.timestampMs) })),
        orderByTime: timed.length === items.length ? byTime : null,
        orderByText: byText,
        textOrderMatchesTime: timed.length === items.length ? byTime.every((v, i) => v === byText[i]) : null,
        duplicates,
        firstVsSecond: {
          identical: a.value === b.value,
          commonKinds: a.kinds.filter((k) => b.kinds.includes(k)),
          deltaMs: delta,
          earlier: delta === null ? null : delta > 0 ? "first" : delta < 0 ? "second" : "same time",
        },
        note: "Order by time needs an embedded timestamp; the clock of the generator may be wrong.",
      };
    },
  }),
  "distributed-id-collision-calculator": defineTool({
    nameKh: "ឧបករណ៍គណនាការបុកគ្នានៃលេខសម្គាល់ចែកចាយ",
    overview: [
      "Estimates the chance that at least two of n random IDs are equal (birthday approximation 1 - exp(-n(n-1)/2N)) for a scheme or your own number of random bits.",
      "ប៉ាន់ស្មានឱកាសដែលយ៉ាងតិចពីរក្នុងចំណោមលេខសម្គាល់ចៃដន្យ n ស្មើគ្នា (ការប៉ាន់ស្មាន birthday 1 - exp(-n(n-1)/2N)) សម្រាប់គ្រោង ឬចំនួនប៊ីតចៃដន្យផ្ទាល់ខ្លួន។",
    ],
    use: [
      "you size an ID: how many can be created before a clash becomes a real risk.",
      "អ្នកកំណត់ទំហំលេខសម្គាល់៖ អាចបង្កើតបានប៉ុន្មានមុនការបុកគ្នាក្លាយជាហានិភ័យពិត។",
    ],
    limit: [
      "The result is a probability under the assumption of perfect randomness, not a guarantee in either direction. For time-based schemes count only the IDs made inside the same time unit, because only they compete for the random bits.",
      "លទ្ធផលជាប្រូបាប៊ីលីតេក្រោមការសន្មតភាពចៃដន្យល្អឥតខ្ចោះ មិនមែនការធានាទាំងសងខាងទេ។ សម្រាប់គ្រោងតាមពេលវេលា រាប់តែលេខដែលបង្កើតក្នុងឯកតាពេលវេលាតែមួយ ព្រោះមានតែវាប្រកួតប្រជែងលើប៊ីតចៃដន្យ។",
    ],
    options: [
      {
        ...sel("scheme", ["custom", ...KIND_KEYS], "ulid"),
        desc: [
          "ID format whose random bits are used (custom uses the bits below).",
          "ទម្រង់លេខសម្គាល់ដែលប្រើប៊ីតចៃដន្យរបស់វា (custom ប្រើប៊ីតខាងក្រោម)។",
        ],
      },
      num("bits", 64, 1, 1000, ["Random bits for the custom scheme.", "ប៊ីតចៃដន្យសម្រាប់គ្រោង custom។"]),
      num("ids", 1_000_000, 2, 1e18, ["Number of IDs that compete for the same random space.", "ចំនួនលេខសម្គាល់ដែលប្រកួតប្រជែងលើលំហចៃដន្យតែមួយ។"]),
    ],
    samples: [
      { scheme: "ulid", ids: 1000000 },
      { scheme: "custom", bits: 32, ids: 77163 },
    ],
    related: ["id-collision-analyzer", "uuid-collision-probability-calculator", "distributed-id-capacity-calculator"],
    refs: ["birthday", "nistrandom"],
    run: (o) => {
      const scheme = o.choice("scheme", ["custom", ...KIND_KEYS] as [string, ...string[]], "ulid");
      const bits = scheme === "custom" ? o.int("bits", 64, 1, 1000) : ID_KINDS[scheme].entropyBits;
      const n = o.num("ids", 1_000_000, 2, 1e18);
      const p = collisionProbability(n, bits);
      return {
        scheme,
        randomBits: bits,
        ids: n,
        probabilityOfAtLeastOneCollision: sci(p),
        oneIn: p > 0 ? sci(1 / p) : "never in double precision",
        idsFor1PercentRisk: sci(idsForProbability(0.01, bits)),
        idsFor50PercentRisk: sci(idsForProbability(0.5, bits)),
        formula: "p = 1 - exp(-n(n-1) / (2 * 2^bits))",
        note: "Approximation for uniformly random values; a probability, not a guarantee. Counters, nodes and clocks are not modelled.",
      };
    },
  }),
  "distributed-id-capacity-calculator": defineTool({
    nameKh: "ឧបករណ៍គណនាសមត្ថភាពលេខសម្គាល់ចែកចាយ",
    overview: [
      "Computes how many IDs a time-node-sequence layout can create per time unit, per second and in total, and when its time field runs out.",
      "គណនាថាទម្រង់ time-node-sequence អាចបង្កើតលេខបានប៉ុន្មានក្នុងមួយឯកតាពេល ក្នុងមួយវិនាទី និងសរុប ហើយពេលណាវាលពេលវេលាអស់។",
    ],
    use: [
      "you choose bit widths for a Snowflake-like design or check the limits of an existing one.",
      "អ្នកជ្រើសទទឹងប៊ីតសម្រាប់ការរចនាប្រហាក់ប្រហែល Snowflake ឬពិនិត្យកម្រិតនៃរបស់មានស្រាប់។",
    ],
    limit: [
      "Theoretical limits assuming perfect clocks and unique node numbers; a real fleet is also limited by clock skew, coordination and the database.",
      "កម្រិតទ្រឹស្តី ដោយសន្មតនាឡិកាល្អឥតខ្ចោះ និងលេខ node មិនស្ទួន; កងម៉ាស៊ីនពិតក៏ត្រូវបានកំណត់ដោយភាពលម្អៀងនាឡិកា ការសម្របសម្រួល និងមូលដ្ឋានទិន្នន័យ។",
    ],
    options: [layoutOpt(["twitter", "discord", "instagram", "sonyflake", "tsid", "custom"], "twitter"), ...customOpts],
    samples: [{ layout: "twitter" }, { layout: "custom", epoch: 1577836800000, timeBits: 40, unitMs: 1, nodeBits: 8, sequenceBits: 14 }],
    related: ["snowflake-epoch-calculator", "snowflake-id-generator", "sonyflake-id-generator"],
    refs: ["snowflake", "sonyflake"],
    run: (o) => {
      const { key, c } = capacityOf(o);
      const perUnitNode = 2n ** BigInt(c.seqBits);
      const nodes = 2n ** BigInt(c.nodeBits);
      const unitsPerSecond = 1000 / c.unitMs;
      const units = 2n ** BigInt(c.timeBits);
      const lifeMs = Number(units) * c.unitMs;
      return {
        layout: key,
        epoch: c.epoch,
        epochIso: iso(c.epoch),
        bits: { time: c.timeBits, node: c.nodeBits, sequence: c.seqBits, total: c.timeBits + c.nodeBits + c.seqBits },
        nodes: nodes.toString(),
        idsPerNodePerUnit: perUnitNode.toString(),
        idsPerUnitAllNodes: (perUnitNode * nodes).toString(),
        idsPerSecondPerNode: sci(Number(perUnitNode) * unitsPerSecond),
        idsPerSecondAllNodes: sci(Number(perUnitNode * nodes) * unitsPerSecond),
        timeUnitsAvailable: units.toString(),
        lifetimeYears: Number((lifeMs / YEAR_MS).toFixed(2)),
        timeFieldExhaustedAt: iso(c.epoch + lifeMs),
        note: "Theoretical maximum with perfect clocks and unique node numbers.",
      };
    },
  }),
  "snowflake-epoch-calculator": defineTool({
    nameKh: "ឧបករណ៍គណនា Epoch របស់ Snowflake",
    overview: [
      "Converts a moment into Snowflake terms: the offset from the epoch and the smallest and largest ID of that millisecond, plus the epoch itself as a date.",
      "បំប្លែងពេលមួយជាពាក្យ Snowflake៖ ចម្លាស់ពី epoch និង ID តូចបំផុត និងធំបំផុតនៃមីលីវិនាទីនោះ ព្រមទាំង epoch ជាកាលបរិច្ឆេទ។",
    ],
    use: [
      "you page through IDs by date, for example to find the first message ID after a given time.",
      "អ្នករកមើលលេខសម្គាល់តាមកាលបរិច្ឆេទ ឧទាហរណ៍រកលេខសារដំបូងបន្ទាប់ពីពេលជាក់លាក់។",
    ],
    limit: [
      "The IDs shown are boundaries computed from the layout, not IDs that exist. A wrong epoch gives wrong boundaries; moments before the epoch are rejected.",
      "លេខសម្គាល់ដែលបង្ហាញជាព្រំដែនគណនាពីទម្រង់ មិនមែនលេខដែលមានពិតទេ។ epoch ខុសផ្តល់ព្រំដែនខុស; ពេលមុន epoch ត្រូវបានបដិសេធ។",
    ],
    options: [
      layoutOpt(["twitter", "discord", "instagram", "custom"], "twitter"),
      {
        name: "epoch",
        type: "number",
        min: 0,
        desc: ["Custom epoch in Unix milliseconds (used by the custom layout).", "Epoch ផ្ទាល់ខ្លួនជាមីលីវិនាទី Unix (ប្រើដោយទម្រង់ custom)។"],
      },
      {
        name: "at",
        type: "text",
        default: "2022-06-28T00:00:00Z",
        desc: [
          "Moment as an ISO 8601 date or Unix milliseconds (empty uses the current time).",
          "ពេលជាកាលបរិច្ឆេទ ISO 8601 ឬមីលីវិនាទី Unix (ទទេប្រើពេលបច្ចុប្បន្ន)។",
        ],
      },
    ],
    samples: [
      { layout: "twitter", at: "2022-06-28T00:00:00Z" },
      { layout: "discord", at: "1700000000000" },
    ],
    related: ["snowflake-id-decoder", "snowflake-timestamp-extractor", "distributed-id-capacity-calculator"],
    refs: ["snowflake"],
    run: (o) => {
      const key = o.choice("layout", ["twitter", "discord", "instagram", "custom"] as const, "twitter");
      const layout = key === "custom" ? { ...LAYOUTS.twitter, epoch: o.int("epoch", null, 0) ?? fail("invalidRange") } : LAYOUTS[key];
      const at = parseInstant(o.str("at", ""), env.now());
      const offset = at - layout.epoch;
      if (offset < 0) fail("invalidRange");
      const unit = BigInt(offset);
      const low = layout.nodeBits + layout.seqBits;
      return {
        layout: key,
        epoch: layout.epoch,
        epochIso: iso(layout.epoch),
        moment: at,
        momentIso: iso(at),
        offsetFromEpochMs: offset,
        firstIdOfThatMillisecond: composeFlake(layout, unit, 0, 0).toString(),
        lastIdOfThatMillisecond: composeFlake(layout, unit, 2 ** layout.nodeBits - 1, 2 ** layout.seqBits - 1).toString(),
        shiftBits: low,
        timeFieldExhaustedAt: iso(layout.epoch + 2 ** layout.timeBits),
        note: "Boundaries only: these IDs may never have been issued by any system.",
      };
    },
  }),
};
