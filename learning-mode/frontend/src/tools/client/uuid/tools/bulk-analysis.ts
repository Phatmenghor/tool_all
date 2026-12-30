/* Bulk analysis tools: extract IDs from free text, detect formats, measure lengths, frequencies, collisions, entropy and uniqueness odds. */
import { LIMITS, fail } from "../core/errors";
import { ID_KINDS } from "../core/kinds";
import {
  alphabetBits,
  cleanText,
  collisionEstimate,
  csOpt,
  detectKinds,
  getKind,
  kindOpt,
  listOf,
  opt,
  percent,
  safeRegex,
  selD,
  shannon,
  spaceText,
  trimOpt,
  validates,
  valuesForProbability,
} from "../core/listops";
import { defineTool, inputOpt, out, type IdTool } from "../core/spec";

const sampleList =
  "5df41881-3aed-3515-88a7-2f4a814cf09e\n01ARZ3NDEKTSV4RRFFQ69G5FAV\n507f1f77bcf86cd799439011\nhello world\n5df41881-3aed-3515-88a7-2f4a814cf09e";
const sampleLog =
  "2026-01-01T00:00:00Z INFO req=5df41881-3aed-3515-88a7-2f4a814cf09e user=507f1f77bcf86cd799439011 took=12ms\n2026-01-01T00:00:01Z WARN trace=2ed6657d-e927-568b-95e1-2665a8aea6a2 retry\nERR id=5df41881-3aed-3515-88a7-2f4a814cf09e";
const UUID_RE =
  /(?<![0-9A-Za-z])(?:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|[0-9a-fA-F]{32})(?![0-9A-Za-z])/g;
const TOKEN_RE = /[A-Za-z0-9_-]{4,512}/g;
const PROB_NOTE =
  "A probability estimate for identifiers drawn uniformly at random, not a guarantee: a collision can happen at any time, and a low number does not make a duplicate impossible.";

const bitsFromOptions = (alphabet: number, length: number) => alphabetBits(alphabet, length);

const dist = (counts: Map<number, number>, total: number) =>
  [...counts]
    .sort((a, b) => a[0] - b[0])
    .map(([length, count]) => ({
      length,
      count,
      percent: percent(count, total),
      bar: "#".repeat(Math.max(1, Math.round((count / total) * 40))),
    }));

export const bulkAnalysisTools: Record<string, IdTool> = {
  "id-pattern-extractor": defineTool({
    nameKh: "ឧបករណ៍ដកស្រង់លេខសម្គាល់តាមគំរូ",
    overview: [
      "Finds identifiers of a chosen kind (UUID, ULID, ObjectId, KSUID ...) or matches of a safe regular expression inside free text such as logs, and lists them.",
      "រកលេខសម្គាល់នៃប្រភេទដែលបានជ្រើស (UUID, ULID, ObjectId, KSUID ...) ឬការត្រូវគ្នានៃកន្សោមធម្មតាសុវត្ថិភាពក្នុងអត្ថបទសេរីដូចជាកំណត់ហេតុ ហើយរាយបញ្ជី។",
    ],
    use: [
      "you grep request ids, trace ids or record keys out of a log, an email or a stack trace.",
      "អ្នកទាញលេខសម្គាល់សំណើ trace id ឬគន្លឹះកំណត់ត្រាចេញពីកំណត់ហេតុ អ៊ីមែល ឬ stack trace។",
    ],
    limit: [
      "Kind matching checks the syntax of each word, so loose kinds such as Nano ID match many ordinary words: prefer specific kinds. In regex mode each line is scanned up to 4,096 characters, with the safe-pattern rules of the filter tool. At most 100,000 matches.",
      "ការផ្គូផ្គងប្រភេទពិនិត្យវាក្យសម្ព័ន្ធនៃពាក្យនីមួយៗ ដូច្នេះប្រភេទទូលំទូលាយដូចជា Nano ID ត្រូវនឹងពាក្យធម្មតាច្រើន ដូច្នេះគួរប្រើប្រភេទជាក់លាក់។ ក្នុងរបៀប regex បន្ទាត់នីមួយៗត្រូវបានស្កេនដល់ ៤,០៩៦ តួ តាមច្បាប់គំរូសុវត្ថិភាពនៃឧបករណ៍ត្រង។ អតិបរមា ១០០,០០០ ការត្រូវគ្នា។",
    ],
    input: true,
    options: [
      inputOpt(),
      selD("mode", ["kind", "regex"], "kind", [
        "Match by identifier kind or by regular expression.",
        "ផ្គូផ្គងតាមប្រភេទលេខសម្គាល់ ឬតាមកន្សោមធម្មតា។",
      ]),
      kindOpt("kind", "uuid"),
      opt(
        "pattern",
        "text",
        [
          "Regular expression (regex mode). A capture group 1, when present, is the extracted part.",
          "កន្សោមធម្មតា (របៀប regex)។ ក្រុមចាប់យកទី ១ ប្រសិនមាន គឺជាផ្នែកដែលដកស្រង់។",
        ],
        { default: "" },
      ),
      opt("unique", "boolean", ["Report every value once, in order of first appearance.", "រាយការណ៍តម្លៃនីមួយៗម្តង តាមលំដាប់លេចឡើងដំបូង។"], {
        default: true,
      }),
      csOpt,
    ],
    samples: [
      { input: sampleLog, mode: "kind", kind: "uuid" },
      { input: sampleLog, mode: "regex", pattern: "user=([0-9a-f]{24})" },
    ],
    related: ["id-format-detector", "id-list-filter", "bulk-id-validator"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const mode = o.choice("mode", ["kind", "regex"] as const, "kind");
      const unique = o.bool("unique", true);
      const cs = o.bool("caseSensitive", true);
      const src = cleanText(text);
      const found: string[] = [];
      const seen = new Set<string>();
      let truncated = false;
      const add = (v: string) => {
        if (found.length >= LIMITS.maxItems) {
          truncated = true;
          return false;
        }
        const k = cs ? v : v.toLowerCase();
        if (unique && seen.has(k)) return true;
        seen.add(k);
        found.push(v);
        return true;
      };
      let candidates = 0;
      if (mode === "kind") {
        const kind = getKind(o.str("kind", "uuid") ?? "uuid");
        const re = new RegExp(kind.key.startsWith("uuid") ? UUID_RE.source : TOKEN_RE.source, "g");
        for (const m of src.matchAll(re)) {
          candidates += 1;
          if (validates(kind, m[0]) && !add(m[0])) break;
        }
      } else {
        const pattern = o.str("pattern", "", true, null, 500) ?? "";
        const re = safeRegex(pattern, !cs, true);
        outer: for (const line of src.split(/\r\n|\r|\n/)) {
          for (const m of line.slice(0, LIMITS.maxLine).matchAll(re)) {
            candidates += 1;
            const v = m[1] ?? m[0];
            if (v !== "" && !add(v)) break outer;
          }
        }
      }
      return out(found.join("\n"), "ids.txt", {
        found: found.length,
        candidates,
        unique,
        ...(truncated ? { truncatedAt: LIMITS.maxItems } : {}),
      });
    },
  }),
  "id-format-detector": defineTool({
    nameKh: "ឧបករណ៍រកទម្រង់លេខសម្គាល់",
    overview: [
      "Tells which identifier kinds each line could be (UUID version, ULID, KSUID, ObjectId, Snowflake ...) and summarises the list in a table.",
      "ប្រាប់ថាបន្ទាត់នីមួយៗអាចជាប្រភេទលេខសម្គាល់ណាខ្លះ (កំណែ UUID, ULID, KSUID, ObjectId, Snowflake ...) ហើយសង្ខេបបញ្ជីក្នុងតារាង។",
    ],
    use: [
      "you received a column of unknown identifiers and need to know what generated them before choosing a parser.",
      "អ្នកទទួលបានជួរលេខសម្គាល់មិនស្គាល់ ហើយត្រូវដឹងថាអ្វីបង្កើតវាមុនជ្រើសរើសឧបករណ៍អាន។",
    ],
    limit: [
      "Shapes overlap: a 24-digit hex value fits ObjectId and some other kinds, a long digit string can be a Snowflake or a plain number. Every possible kind is listed; the tool cannot tell you which system really made the value.",
      "ទម្រង់ត្រួតគ្នា៖ តម្លៃ hex ២៤ ខ្ទង់ត្រូវនឹង ObjectId និងប្រភេទផ្សេង ខ្សែខ្ទង់វែងអាចជា Snowflake ឬលេខធម្មតា។ រាយគ្រប់ប្រភេទដែលអាចទៅរួច ប៉ុន្តែឧបករណ៍មិនអាចប្រាប់ថាប្រព័ន្ធណាបង្កើតតម្លៃនោះពិតទេ។",
    ],
    input: true,
    options: [
      inputOpt(),
      trimOpt,
      opt("maxRows", "number", ["How many lines to list in the detail table.", "ចំនួនបន្ទាត់ដែលត្រូវរាយក្នុងតារាងលម្អិត។"], {
        default: 100,
        min: 1,
        max: 5000,
      }),
    ],
    samples: [{ input: sampleList }, { input: "0192e4a0-7b6c-7d3e-8f10-23456789abcd\n2ed6657d-e927-568b-95e1-2665a8aea6a2", maxRows: 10 }],
    related: ["bulk-id-validator", "id-length-analyzer", "uuid-version-detector"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const list = listOf(o, text);
      const max = o.int("maxRows", 100, 1, 5000);
      const counts = new Map<string, number>();
      let unknown = 0;
      const rows: { line: number; value: string; kinds: string[] }[] = [];
      list.forEach((s, i) => {
        const kinds = detectKinds(s).map((k) => k.key);
        if (kinds.length === 0) unknown += 1;
        for (const k of kinds) counts.set(k, (counts.get(k) ?? 0) + 1);
        if (rows.length < max) rows.push({ line: i + 1, value: s, kinds });
      });
      return {
        total: list.length,
        recognised: list.length - unknown,
        unrecognised: unknown,
        summary: [...counts]
          .sort((a, b) => b[1] - a[1])
          .map(([kind, count]) => ({ kind, label: ID_KINDS[kind].label, count, percent: percent(count, list.length) })),
        lines: rows,
        note: "A line is counted once for every kind whose syntax it satisfies; shapes overlap, so this lists possibilities, not the producing system.",
      };
    },
  }),
  "id-length-analyzer": defineTool({
    nameKh: "ឧបករណ៍វិភាគប្រវែងលេខសម្គាល់",
    overview: [
      "Measures the length of every value and shows the minimum, maximum, mean, median and a histogram of lengths.",
      "វាស់ប្រវែងតម្លៃនីមួយៗ ហើយបង្ហាញអប្បបរមា អតិបរមា មធ្យម មីឌាន និង histogram នៃប្រវែង។",
    ],
    use: [
      "you need to size a database column or find the odd value whose length differs from the rest.",
      "អ្នកត្រូវកំណត់ទំហំជួរឈរមូលដ្ឋានទិន្នន័យ ឬរកតម្លៃចម្លែកដែលប្រវែងខុសពីអ្នកផ្សេង។",
    ],
    limit: [
      "Lengths count UTF-16 characters of the pasted text, so a value with emoji or combining marks counts more than its visible symbols. Database column limits count characters or bytes depending on the system.",
      "ប្រវែងរាប់តួ UTF-16 នៃអត្ថបទដែលបិទភ្ជាប់ ដូច្នេះតម្លៃមាន emoji ឬសញ្ញាផ្សំរាប់ច្រើនជាងនិមិត្តសញ្ញាដែលមើលឃើញ។ ដែនកំណត់ជួរឈរមូលដ្ឋានទិន្នន័យរាប់តួអក្សរ ឬបៃ អាស្រ័យលើប្រព័ន្ធ។",
    ],
    input: true,
    options: [inputOpt(), trimOpt],
    samples: [{ input: sampleList }, { input: "a\nbb\nbb\nccc\nccc\nccc" }],
    related: ["id-frequency-analyzer", "id-format-detector", "id-entropy-calculator"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const list = listOf(o, text);
      const counts = new Map<number, number>();
      let sum = 0;
      for (const s of list) {
        counts.set(s.length, (counts.get(s.length) ?? 0) + 1);
        sum += s.length;
      }
      const sorted = list.map((s) => s.length).sort((a, b) => a - b);
      const mid = sorted.length >> 1;
      const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      const mode = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
      return {
        count: list.length,
        min: sorted[0],
        max: sorted[sorted.length - 1],
        mean: Math.round((sum / list.length) * 1000) / 1000,
        median,
        mostCommonLength: mode,
        allSameLength: counts.size === 1,
        histogram: dist(counts, list.length),
      };
    },
  }),
  "id-frequency-analyzer": defineTool({
    nameKh: "ឧបករណ៍វិភាគប្រេកង់លេខសម្គាល់",
    overview: [
      "Counts how often each character occurs across the list and which whole values repeat most.",
      "រាប់ថាតួអក្សរនីមួយៗលេចឡើងញឹកញាប់ប៉ុនណាក្នុងបញ្ជី និងតម្លៃពេញណាខ្លះដែលស្ទួនច្រើនបំផុត។",
    ],
    use: [
      "you want a quick feel for the alphabet in use, to spot a biased generator, or to see which values repeat.",
      "អ្នកចង់ដឹងអក្ខរក្រមដែលប្រើ រកម៉ាស៊ីនបង្កើតលម្អៀង ឬមើលតម្លៃដែលស្ទួន។",
    ],
    limit: [
      "A flat character table does not prove randomness, and a skewed one is expected for formats with fixed characters (hyphens, version digits). Repeats are only those inside the pasted list.",
      "តារាងតួអក្សរស្មើគ្នាមិនបញ្ជាក់ភាពចៃដន្យទេ ហើយតារាងលម្អៀងត្រូវបានរំពឹងសម្រាប់ទម្រង់មានតួថេរ (សញ្ញាដក លេខកំណែ)។ ការស្ទួនគឺតែក្នុងបញ្ជីដែលបិទភ្ជាប់ប៉ុណ្ណោះ។",
    ],
    input: true,
    options: [
      inputOpt(),
      trimOpt,
      opt("top", "number", ["How many repeated values to list.", "ចំនួនតម្លៃស្ទួនដែលត្រូវរាយ។"], { default: 10, min: 1, max: 1000 }),
    ],
    samples: [{ input: sampleList }, { input: "a1\na1\nb2\nb2\nb2\nc3", top: 2 }],
    related: ["id-length-analyzer", "id-entropy-calculator", "id-duplicate-finder"],
    refs: ["birthday"],
    run: (o, text) => {
      const list = listOf(o, text);
      const top = o.int("top", 10, 1, 1000);
      const chars = new Map<string, number>();
      const values = new Map<string, number>();
      let total = 0;
      for (const s of list) {
        values.set(s, (values.get(s) ?? 0) + 1);
        for (const c of s) {
          chars.set(c, (chars.get(c) ?? 0) + 1);
          total += 1;
        }
      }
      const byCount = <T>(m: Map<T, number>) => [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
      return {
        values: list.length,
        characters: total,
        distinctCharacters: chars.size,
        distinctValues: values.size,
        characterFrequency: byCount(chars)
          .slice(0, 128)
          .map(([char, count]) => ({ char, count, percent: percent(count, total) })),
        topRepeatedValues: byCount(values)
          .filter(([, c]) => c > 1)
          .slice(0, top)
          .map(([value, count]) => ({ value, count })),
      };
    },
  }),
  "id-collision-analyzer": defineTool({
    nameKh: "ឧបករណ៍វិភាគការបុកគ្នានៃលេខសម្គាល់",
    overview: [
      "Finds the duplicates that already exist in your list and estimates, with the birthday bound, how likely a list of this size is to contain one when values are random.",
      "រកតម្លៃស្ទួនដែលមានរួចហើយក្នុងបញ្ជី និងប៉ាន់ស្មានដោយ birthday bound ថាបញ្ជីទំហំនេះទំនងមានមួយប៉ុណ្ណាពេលតម្លៃចៃដន្យ។",
    ],
    use: [
      "you want to know whether a duplicate in a batch is a bug or just bad luck, and how much headroom a format has.",
      "អ្នកចង់ដឹងថាតើតម្លៃស្ទួនក្នុងបណ្តុំជាបញ្ហា ឬគ្រាន់តែសំណាងអាក្រក់ និងទំហំលំហដែលទម្រង់មាន។",
    ],
    limit: [
      PROB_NOTE,
      "ការប៉ាន់ស្មានប្រូបាប៊ីលីតេសម្រាប់លេខសម្គាល់ចៃដន្យស្មើគ្នា មិនមែនការធានាទេ៖ ការបុកគ្នាអាចកើតឡើងគ្រប់ពេល ហើយចំនួនទាបមិនធ្វើឱ្យតម្លៃស្ទួនមិនអាចទៅរួចទេ។ សម្រាប់ប្រភេទតាមពេលវេលា ការប៉ាន់ស្មានសន្មតថាតម្លៃទាំងអស់ធ្លាក់ក្នុង tick ពេលវេលាតែមួយ (ករណីអាក្រក់បំផុត)។",
    ],
    input: true,
    options: [
      inputOpt(),
      kindOpt("kind", "auto", ["auto"]),
      opt("bits", "number", ["Random bits per value; 0 uses the kind's known value.", "ប៊ីតចៃដន្យក្នុងមួយតម្លៃ; ០ ប្រើតម្លៃដែលស្គាល់របស់ប្រភេទ។"], {
        default: 0,
        min: 0,
        max: 4096,
      }),
      csOpt,
      trimOpt,
    ],
    samples: [
      { input: sampleList, kind: "auto" },
      { input: "abc\nabd\nabc", bits: 20 },
    ],
    related: ["id-uniqueness-probability-calculator", "id-duplicate-finder", "uuid-collision-probability-calculator"],
    refs: ["birthday", "rfc9562"],
    run: (o, text) => {
      const list = listOf(o, text);
      const cs = o.bool("caseSensitive", true);
      const seen = new Map<string, number>();
      for (const s of list) seen.set(cs ? s : s.toLowerCase(), (seen.get(cs ? s : s.toLowerCase()) ?? 0) + 1);
      const dups = [...seen].filter(([, c]) => c > 1);
      const kindKey = o.str("kind", "auto") ?? "auto";
      let bits = o.num("bits", 0, 0, 4096);
      let basis = bits > 0 ? "bits option" : "";
      if (bits === 0) {
        const kind = kindKey === "auto" ? detectKinds(list[0]).find((k) => list.every((s) => validates(k, s))) : getKind(kindKey);
        if (kind) {
          bits = kind.entropyBits;
          basis = `${kind.label} (${kind.entropyBits} random bits)`;
        }
      }
      const est = bits > 0 ? collisionEstimate(list.length, bits) : null;
      return {
        total: list.length,
        unique: seen.size,
        duplicateValues: dups.length,
        extraOccurrences: list.length - seen.size,
        duplicates: dups.slice(0, 50).map(([value, count]) => ({ value, count })),
        randomBitsAssumed: bits > 0 ? bits : null,
        basis: basis || "unknown: pass the bits option",
        collisionProbability: est ? est.text : "not estimated (unknown random bits)",
        note: PROB_NOTE,
      };
    },
  }),
  "id-entropy-calculator": defineTool({
    nameKh: "ឧបករណ៍គណនា entropy នៃលេខសម្គាល់",
    overview: [
      "Computes the Shannon entropy per character of the pasted values and the theoretical entropy of a space of alphabet size ^ length.",
      "គណនា entropy ប្រភេទ Shannon ក្នុងមួយតួនៃតម្លៃដែលបិទភ្ជាប់ និង entropy ទ្រឹស្តីនៃលំហទំហំអក្ខរក្រម ^ ប្រវែង។",
    ],
    use: [
      "you compare formats or sanity-check a custom alphabet and length before choosing an ID design.",
      "អ្នកប្រៀបធៀបទម្រង់ ឬពិនិត្យអក្ខរក្រម និងប្រវែងផ្ទាល់ខ្លួនមុនជ្រើសរើសការរចនាលេខសម្គាល់។",
    ],
    limit: [
      "Shannon entropy of a sample describes the pasted characters, not how secure the generator is: a sequential counter can look high-entropy. Theoretical bits assume every character is uniformly random and independent.",
      "entropy Shannon នៃគំរូពណ៌នាតួអក្សរដែលបិទភ្ជាប់ មិនមែនសុវត្ថិភាពនៃម៉ាស៊ីនបង្កើតទេ៖ ម៉ាស៊ីនរាប់បន្តបន្ទាប់អាចមើលទៅមាន entropy ខ្ពស់។ ប៊ីតទ្រឹស្តីសន្មតថាតួអក្សរនីមួយៗចៃដន្យស្មើគ្នា និងឯករាជ្យ។",
    ],
    input: true,
    options: [
      inputOpt(false),
      opt(
        "alphabetSize",
        "number",
        [
          "Alphabet size for the theoretical figure (0 uses the distinct characters seen).",
          "ទំហំអក្ខរក្រមសម្រាប់តួលេខទ្រឹស្តី (០ ប្រើតួអក្សរផ្សេងគ្នាដែលបានឃើញ)។",
        ],
        { default: 0, min: 0, max: 1_114_112 },
      ),
      opt("length", "number", ["Length for the theoretical figure (0 uses the longest value).", "ប្រវែងសម្រាប់តួលេខទ្រឹស្តី (០ ប្រើតម្លៃវែងបំផុត)។"], {
        default: 0,
        min: 0,
        max: LIMITS.maxLine,
      }),
      trimOpt,
    ],
    samples: [{ input: sampleList }, { input: "", alphabetSize: 62, length: 21 }],
    related: ["id-uniqueness-probability-calculator", "id-frequency-analyzer", "id-collision-analyzer"],
    refs: ["birthday", "nistrandom"],
    run: (o, text) => {
      const list = listOf(o, text, false);
      const chars = new Map<string, number>();
      let total = 0;
      let longest = 0;
      for (const s of list) {
        longest = Math.max(longest, [...s].length);
        for (const c of s) {
          chars.set(c, (chars.get(c) ?? 0) + 1);
          total += 1;
        }
      }
      const alphabet = o.int("alphabetSize", 0, 0, 1_114_112) || chars.size;
      const length = o.int("length", 0, 0, LIMITS.maxLine) || longest;
      if (alphabet < 2 || length < 1) fail("emptyList");
      const bits = bitsFromOptions(alphabet, length);
      const perChar = total ? shannon(chars.values(), total) : 0;
      return {
        values: list.length,
        characters: total,
        distinctCharacters: chars.size,
        shannonBitsPerCharacter: Math.round(perChar * 10_000) / 10_000,
        maxBitsPerCharacter: chars.size > 1 ? Math.round(Math.log2(chars.size) * 10_000) / 10_000 : 0,
        theoreticalAlphabetSize: alphabet,
        theoreticalLength: length,
        theoreticalBits: Math.round(bits * 100) / 100,
        theoreticalSpace: spaceText(bits),
        note: "Shannon entropy describes the sample you pasted; the theoretical figure assumes uniformly random independent characters. Neither measures how securely the values were generated.",
      };
    },
  }),
  "id-uniqueness-probability-calculator": defineTool({
    nameKh: "ឧបករណ៍គណនាប្រូបាប៊ីលីតេមិនស្ទួនរបស់លេខសម្គាល់",
    overview: [
      "Estimates the chance that n random values collide in a space of 2^bits or alphabet ^ length possibilities, and how many values reach a 1 in a billion, 1% and 50% chance.",
      "ប៉ាន់ស្មានឱកាសដែលតម្លៃចៃដន្យ n បុកគ្នាក្នុងលំហ 2^bits ឬ អក្ខរក្រម ^ ប្រវែង និងចំនួនតម្លៃដែលឈានដល់ឱកាសមួយក្នុងមួយពាន់លាន ១% និង ៥០%។",
    ],
    use: [
      "you decide between UUID, Nano ID lengths or a custom alphabet for a given number of records.",
      "អ្នកសម្រេចរវាង UUID ប្រវែង Nano ID ឬអក្ខរក្រមផ្ទាល់ខ្លួនសម្រាប់ចំនួនកំណត់ត្រាដែលបានកំណត់។",
    ],
    limit: [
      PROB_NOTE,
      "ការប៉ាន់ស្មានតាមមូលដ្ឋាន birthday ដែលត្រឹមត្រូវពេលចំនួនតម្លៃតូចជាងលំហ។ លទ្ធផលជាការប៉ាន់ស្មាន មិនមែនការធានាភាពមិនស្ទួនទេ ហើយសន្មតថាតម្លៃចៃដន្យស្មើគ្នា និងឯករាជ្យ។",
    ],
    options: [
      selD("mode", ["bits", "alphabet"], "bits", [
        "Describe the space by random bits or by alphabet size and length.",
        "ពណ៌នាលំហដោយប៊ីតចៃដន្យ ឬដោយទំហំអក្ខរក្រម និងប្រវែង។",
      ]),
      opt(
        "bits",
        "number",
        [
          "Random bits per value (bits mode): UUID v4 has 122, UUID v7 74, ULID 80.",
          "ប៊ីតចៃដន្យក្នុងមួយតម្លៃ (របៀប bits)៖ UUID v4 មាន ១២២ UUID v7 ៧៤ ULID ៨០។",
        ],
        { default: 122, min: 1, max: 4096 },
      ),
      opt("alphabetSize", "number", ["Number of distinct characters (alphabet mode).", "ចំនួនតួអក្សរផ្សេងគ្នា (របៀប alphabet)។"], {
        default: 64,
        min: 2,
        max: 1_114_112,
      }),
      opt("length", "number", ["Characters per value (alphabet mode).", "តួអក្សរក្នុងមួយតម្លៃ (របៀប alphabet)។"], {
        default: 21,
        min: 1,
        max: 4096,
      }),
      opt("values", "number", ["How many values you will generate.", "ចំនួនតម្លៃដែលអ្នកនឹងបង្កើត។"], {
        default: 1_000_000_000,
        min: 1,
        max: 1e18,
      }),
    ],
    samples: [
      { mode: "bits", bits: 122, values: 1_000_000_000 },
      { mode: "alphabet", alphabetSize: 64, length: 10, values: 1_000_000 },
    ],
    related: ["id-collision-analyzer", "id-entropy-calculator", "uuid-collision-probability-calculator"],
    refs: ["birthday", "rfc9562"],
    run: (o) => {
      const mode = o.choice("mode", ["bits", "alphabet"] as const, "bits");
      const bits =
        mode === "bits"
          ? o.num("bits", 122, 1, 4096)
          : bitsFromOptions(o.int("alphabetSize", 64, 2, 1_114_112), o.int("length", 21, 1, 4096));
      const n = Math.floor(o.num("values", 1e9, 1, 1e18));
      const est = collisionEstimate(n, bits);
      return {
        spaceBits: Math.round(bits * 1000) / 1000,
        spaceSize: spaceText(bits),
        values: n,
        collisionProbability: est.text,
        probabilityPercent: est.probability > 0 ? `${(est.probability * 100).toPrecision(4)}%` : "below 1e-298%",
        valuesForOneInABillion: valuesForProbability(1e-9, bits).text,
        valuesFor1Percent: valuesForProbability(0.01, bits).text,
        valuesFor50Percent: valuesForProbability(0.5, bits).text,
        note: PROB_NOTE,
      };
    },
  }),
};
