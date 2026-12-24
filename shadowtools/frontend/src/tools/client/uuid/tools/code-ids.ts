/* Distributed-ID code generators: Snowflake, ULID, Nano ID and the worker-id registry pattern, in JavaScript, TypeScript, Python, Java and Go. */
import type { Opts } from "../../shared/opts";
import { genHeader, ident, qualified } from "../core/codegen";
import { fail } from "../core/errors";
import { opt, selD } from "../core/listops";
import { defineTool, out, type IdTool } from "../core/spec";
import {
  ALGO_LANGS,
  FILE_EXT,
  TWITTER_EPOCH,
  URL_ALPHABET,
  nanoid,
  registry,
  snowflake,
  ulid,
  type AlgoLang,
  type AlgoOpts,
} from "./code-algos";

const langOpt = selD("language", ALGO_LANGS, "typescript", [
  "Programming language of the generated code.",
  "ភាសាសរសេរកម្មវិធីនៃកូដដែលបានបង្កើត។",
]);
const classOpt = (what: string, whatKh: string) =>
  opt(
    "className",
    "text",
    [
      `${what}: letters, digits and underscore only; empty uses the usual name of the language.`,
      `${whatKh}៖ អក្សរ ខ្ទង់ និង underscore តែប៉ុណ្ណោះ; ទទេប្រើឈ្មោះធម្មតារបស់ភាសា។`,
    ],
    { default: "" },
  );
const pkgOpt = opt(
  "packageName",
  "text",
  ["Java package or Go package name (ignored by the other languages).", "ឈ្មោះ package របស់ Java ឬ Go (ភាសាផ្សេងមិនប្រើ)។"],
  { default: "" },
);
const workerOpt = opt(
  "workerId",
  "number",
  ["Worker (machine) number written into the ID, 0 to 1023.", "លេខ worker (ម៉ាស៊ីន) ដែលសរសេរក្នុងលេខសម្គាល់ ០ ដល់ ១០២៣។"],
  { default: 1, min: 0, max: 1023 },
);
const epochOpt = opt(
  "epoch",
  "number",
  [
    "Custom epoch in Unix milliseconds that the timestamp counts from (default: Twitter's epoch).",
    "Epoch ផ្ទាល់ខ្លួនជាមីលីវិនាទី Unix ដែលពេលវេលាចាប់ផ្តើមរាប់ (លំនាំដើម៖ epoch របស់ Twitter)។",
  ],
  { default: TWITTER_EPOCH, min: 0, max: 2 ** 47 },
);

const DEFAULT_NAMES: Record<string, Record<AlgoLang, string>> = {
  snowflake: {
    javascript: "SnowflakeGenerator",
    typescript: "SnowflakeGenerator",
    python: "SnowflakeGenerator",
    java: "SnowflakeIdGenerator",
    go: "SnowflakeGenerator",
  },
  ulid: { javascript: "UlidGenerator", typescript: "UlidGenerator", python: "UlidGenerator", java: "UlidGenerator", go: "UlidGenerator" },
  nanoid: { javascript: "nanoid", typescript: "nanoid", python: "nanoid", java: "NanoId", go: "NanoID" },
};

function algoOpts(o: Opts, kind: keyof typeof DEFAULT_NAMES): AlgoOpts {
  const lang = o.choice("language", ALGO_LANGS, "typescript");
  const alphabet = o.str("alphabet", URL_ALPHABET, false, null, 500) ?? URL_ALPHABET;
  if (kind === "nanoid") {
    const chars = [...alphabet];
    if (chars.length < 2) fail("alphabetTooShort");
    for (const ch of chars) if (!/^[\x21-\x7e]$/.test(ch)) fail("invalidCharacter", { char: ch });
    chars.forEach((ch, i) => chars.indexOf(ch) !== i && fail("invalidCharacter", { char: ch }));
  }
  const pkgDefault = lang === "java" ? "com.example.ids" : lang === "go" ? "ids" : "";
  const codeLang = lang === "typescript" || lang === "javascript" ? lang : lang;
  return {
    lang,
    className: ident(codeLang, o.str("className", "", false, null, 100) || DEFAULT_NAMES[kind][lang], "className"),
    packageName:
      lang === "java" || lang === "go" ? qualified(lang, o.str("packageName", "", false, null, 200) || pkgDefault, "packageName") : "",
    workerId: o.int("workerId", 1, 0, 1023),
    epoch: o.int("epoch", TWITTER_EPOCH, 0, 2 ** 47),
    monotonic: o.bool("monotonic", true),
    size: o.int("size", 21, 1, 256),
    alphabet,
  };
}

/** Hoists the `import` lines or block of Java and Go sections to the top (once) so concatenated sections form one valid file. */
function assemble(a: AlgoOpts, sections: string[], notes: string[]): string {
  const head = genHeader(a.lang, notes, false);
  if (a.lang === "python" || a.lang === "javascript" || a.lang === "typescript") return `${head}\n${sections.join("\n\n\n")}\n`;
  const imports = new Set<string>();
  const body = sections.map((s) => {
    if (a.lang === "go") {
      return s.replace(/^import \(\n([\s\S]*?)\n\)\n+/m, (_, list: string) => {
        list.split("\n").forEach((l) => imports.add(l.trim()));
        return "";
      });
    }
    return s.replace(/^import .+;\n/gm, (l) => {
      imports.add(l.trim());
      return "";
    });
  });
  const sorted = [...imports].sort();
  const importText =
    a.lang === "go"
      ? sorted.length
        ? `import (\n${sorted.map((i) => `\t${i}`).join("\n")}\n)\n\n`
        : ""
      : sorted.length
        ? `${sorted.join("\n")}\n\n`
        : "";
  const pkg = a.lang === "go" ? `package ${a.packageName}\n\n` : `package ${a.packageName};\n\n`;
  return `${head}\n${pkg}${importText}${body.map((b) => b.replace(/^\n+/, "")).join("\n\n")}\n`;
}

const fileOf = (a: AlgoOpts, base: string) => (a.lang === "java" ? `${a.className}.java` : `${base}.${FILE_EXT[a.lang]}`);
const STRICT =
  "Generated identifiers are not officially assigned by anyone and are not guaranteed unique: IDs from separate workers are unique only if every worker id is used by one running process at a time and clocks never go backwards.";

const sampleLangs = (language: string) => ({ language });

export const codeIdTools: Record<string, IdTool> = {
  "snowflake-id-generator-code": defineTool({
    nameKh: "ឧបករណ៍បង្កើតកូដលេខសម្គាល់ Snowflake",
    overview: [
      "Writes a thread-safe Snowflake ID generator (41-bit time, 10-bit worker, 12-bit sequence) with a decoder in JavaScript, TypeScript, Python, Java or Go.",
      "សរសេរម៉ាស៊ីនបង្កើតលេខសម្គាល់ Snowflake ដែលសុវត្ថិភាព thread (ពេលវេលា ៤១ ប៊ីត worker ១០ ប៊ីត លំដាប់ ១២ ប៊ីត) ជាមួយ decoder ក្នុង JavaScript TypeScript Python Java ឬ Go។",
    ],
    use: [
      "you need sortable 64-bit ids that many servers create without asking a database, and you control the worker ids.",
      "អ្នកត្រូវការលេខសម្គាល់ ៦៤ ប៊ីតដែលតម្រៀបបាន ដែលម៉ាស៊ីនមេច្រើនបង្កើតដោយមិនសួរមូលដ្ឋានទិន្នន័យ ហើយអ្នកគ្រប់គ្រងលេខ worker។",
    ],
    limit: [
      `${STRICT} The generator refuses to run when the clock moves backwards and waits when 4096 ids are used in one millisecond. JavaScript returns bigint: do not convert it to a Number.`,
      `លេខសម្គាល់ដែលបានបង្កើតមិនត្រូវបានកំណត់ជាផ្លូវការដោយនរណាទេ ហើយមិនធានាភាពមិនស្ទួនទេ៖ លេខសម្គាល់ពី worker ផ្សេងគ្នាមិនស្ទួនលុះត្រាតែលេខ worker នីមួយៗត្រូវបានប្រើដោយដំណើរការតែមួយក្នុងពេលតែមួយ ហើយនាឡិកាមិនថយក្រោយ។ ម៉ាស៊ីនបង្កើតបដិសេធពេលនាឡិកាថយក្រោយ ហើយរង់ចាំពេលប្រើ ៤០៩៦ ក្នុងមួយមីលីវិនាទី។ JavaScript ត្រឡប់ bigint៖ កុំបម្លែងទៅ Number។`,
    ],
    options: [langOpt, classOpt("Class name", "ឈ្មោះថ្នាក់"), pkgOpt, workerOpt, epochOpt],
    samples: [sampleLangs("typescript"), { language: "python", className: "IdMaker", workerId: 7, epoch: 1_767_225_600_000 }],
    related: ["snowflake-id-generator", "distributed-id-generator-code", "snowflake-id-decoder"],
    refs: ["snowflake", "birthday"],
    run: (o) => {
      const a = algoOpts(o, "snowflake");
      return out(
        assemble(
          a,
          [snowflake(a)],
          ["Twitter Snowflake layout: 1 unused bit, 41 bits of milliseconds, 10 bits of worker id, 12 bits of sequence.", STRICT],
        ),
        fileOf(a, "snowflake"),
        { language: a.lang },
      );
    },
  }),
  "ulid-generator-code": defineTool({
    nameKh: "ឧបករណ៍បង្កើតកូដ ULID",
    overview: [
      "Writes a ULID generator that follows the ULID specification (48-bit time, 80 random bits, Crockford base32), with optional monotonic mode and a time decoder.",
      "សរសេរម៉ាស៊ីនបង្កើត ULID ដែលតាមការបញ្ជាក់ ULID (ពេលវេលា ៤៨ ប៊ីត ប៊ីតចៃដន្យ ៨០ Crockford base32) ជាមួយរបៀប monotonic ជាជម្រើស និង decoder ពេលវេលា។",
    ],
    use: [
      "you want sortable, URL-safe 26-character ids and no dependency.",
      "អ្នកចង់បានលេខសម្គាល់ ២៦ តួដែលតម្រៀបបាន សុវត្ថិភាព URL ហើយគ្មាន dependency។",
    ],
    limit: [
      "Random part comes from the platform secure random source. A ULID shows its creation time in the clear. Monotonic mode orders ids made by one generator object only; other processes are not coordinated, and uniqueness stays probabilistic.",
      "ផ្នែកចៃដន្យមកពីប្រភពចៃដន្យសុវត្ថិភាពរបស់វេទិកា។ ULID បង្ហាញពេលបង្កើតជាអត្ថបទច្បាស់។ របៀប monotonic តម្រៀបតែលេខសម្គាល់ដែលបង្កើតដោយ object ម៉ាស៊ីនបង្កើតតែមួយ; ដំណើរការផ្សេងមិនត្រូវបានសម្របសម្រួលទេ ហើយភាពមិនស្ទួនជាប្រូបាប៊ីលីតេ។",
    ],
    options: [
      langOpt,
      classOpt("Class name", "ឈ្មោះថ្នាក់"),
      pkgOpt,
      opt(
        "monotonic",
        "boolean",
        ["Increment the random part when two ids share a millisecond.", "បន្ថែមផ្នែកចៃដន្យពេលលេខសម្គាល់ពីរចែករំលែកមីលីវិនាទីតែមួយ។"],
        { default: true },
      ),
    ],
    samples: [sampleLangs("typescript"), { language: "java", className: "UlidFactory", monotonic: false, packageName: "shop.ids" }],
    related: ["ulid-generator", "monotonic-ulid-generator", "ulid-validator"],
    refs: ["ulid", "birthday"],
    run: (o) => {
      const a = algoOpts(o, "ulid");
      return out(
        assemble(
          a,
          [ulid(a)],
          [
            "ULID specification: 48-bit millisecond timestamp, 80 random bits, Crockford base32, 26 characters.",
            "ULIDs are not guaranteed unique and show their creation time.",
          ],
        ),
        fileOf(a, "ulid"),
        { language: a.lang, monotonic: a.monotonic },
      );
    },
  }),
  "nano-id-generator-code": defineTool({
    nameKh: "ឧបករណ៍បង្កើតកូដ Nano ID",
    overview: [
      "Writes a Nano ID style generator with your size and alphabet, using the same unbiased mask-and-reject algorithm as the official library, in JavaScript, TypeScript, Python, Java or Go.",
      "សរសេរម៉ាស៊ីនបង្កើតបែប Nano ID ដែលមានទំហំ និងអក្ខរក្រមរបស់អ្នក ដោយប្រើក្បួន mask-and-reject ដែលមិនលម្អៀងដូចបណ្ណាល័យផ្លូវការ ក្នុង JavaScript TypeScript Python Java ឬ Go។",
    ],
    use: [
      "you want short random ids without adding the npm package, or in a language that has no Nano ID library.",
      "អ្នកចង់បានលេខសម្គាល់ចៃដន្យខ្លីៗដោយមិនបន្ថែមកញ្ចប់ npm ឬក្នុងភាសាដែលគ្មានបណ្ណាល័យ Nano ID។",
    ],
    limit: [
      "Random, not guaranteed unique: size and alphabet set the collision odds (see the uniqueness calculator). The alphabet is limited to printable ASCII without spaces and must not repeat a character. This is a re-implementation of the algorithm, not the official package.",
      "ចៃដន្យ មិនធានាភាពមិនស្ទួនទេ៖ ទំហំ និងអក្ខរក្រមកំណត់ឱកាសបុកគ្នា (មើលឧបករណ៍គណនាភាពមិនស្ទួន)។ អក្ខរក្រមកំណត់ត្រឹម ASCII ដែលបោះពុម្ពបាន ដោយគ្មានចន្លោះ ហើយមិនត្រូវមានតួស្ទួន។ នេះជាការអនុវត្តក្បួនឡើងវិញ មិនមែនកញ្ចប់ផ្លូវការទេ។",
    ],
    options: [
      langOpt,
      classOpt("Function or class name", "ឈ្មោះអនុគមន៍ ឬថ្នាក់"),
      pkgOpt,
      opt("size", "number", ["Default number of characters per id.", "ចំនួនតួអក្សរលំនាំដើមក្នុងលេខសម្គាល់មួយ។"], { default: 21, min: 1, max: 256 }),
      opt(
        "alphabet",
        "text",
        [
          "Characters an id may use: printable ASCII, no spaces, each at most once.",
          "តួអក្សរដែលលេខសម្គាល់អាចប្រើ៖ ASCII ដែលបោះពុម្ពបាន គ្មានចន្លោះ តួនីមួយៗមិនលើសមួយដង។",
        ],
        { default: URL_ALPHABET },
      ),
    ],
    samples: [
      sampleLangs("typescript"),
      { language: "go", className: "Short", size: 12, alphabet: "0123456789abcdefghijklmnopqrstuvwxyz", packageName: "short" },
    ],
    related: ["nano-id-generator", "custom-nano-id-generator", "nano-id-validator"],
    refs: ["nanoid", "birthday"],
    run: (o) => {
      const a = algoOpts(o, "nanoid");
      return out(
        assemble(
          a,
          [nanoid(a)],
          [
            "Nano ID style generator: random bytes masked to the alphabet size, out-of-range values rejected (no modulo bias).",
            "Random IDs are not guaranteed unique; see the collision probability tools for size and alphabet.",
          ],
        ),
        fileOf(a, "nanoid"),
        { language: a.lang, size: a.size },
      );
    },
  }),
  "distributed-id-generator-code": defineTool({
    nameKh: "ឧបករណ៍បង្កើតកូដលេខសម្គាល់ចែកចាយ",
    overview: [
      "Writes a Snowflake-style generator plus the worker-id registry pattern around it: an interface, an environment-variable implementation and the SQL lease table for automatic assignment.",
      "សរសេរម៉ាស៊ីនបង្កើតបែប Snowflake រួមជាមួយលំនាំ registry លេខ worker៖ interface ការអនុវត្តតាមអថេរបរិស្ថាន និងតារាង lease SQL សម្រាប់ការកំណត់ដោយស្វ័យប្រវត្តិ។",
    ],
    use: [
      "you run several instances that must create ids without a central sequence and need a safe way to give each one its own worker id.",
      "អ្នកដំណើរការ instance ច្រើនដែលត្រូវបង្កើតលេខសម្គាល់ដោយគ្មានលំដាប់កណ្តាល ហើយត្រូវការវិធីសុវត្ថិភាពក្នុងការផ្តល់លេខ worker ដល់នីមួយៗ។",
    ],
    limit: [
      `${STRICT} The environment registry trusts your deployment: two instances started with the same WORKER_ID can create the same IDs. The lease table is a pattern in comments, not code that has been run against your database.`,
      `លេខសម្គាល់ដែលបានបង្កើតមិនត្រូវបានកំណត់ជាផ្លូវការដោយនរណាទេ ហើយមិនធានាភាពមិនស្ទួនទេ៖ លេខសម្គាល់ពី worker ផ្សេងគ្នាមិនស្ទួនលុះត្រាតែលេខ worker នីមួយៗត្រូវបានប្រើដោយដំណើរការតែមួយក្នុងពេលតែមួយ ហើយនាឡិកាមិនថយក្រោយ។ registry បរិស្ថានជឿលើការដាក់ពង្រាយរបស់អ្នក៖ instance ពីរដែលចាប់ផ្តើមដោយ WORKER_ID ដូចគ្នាអាចបង្កើតលេខសម្គាល់ដូចគ្នា។ តារាង lease ជាលំនាំក្នុងមតិយោបល់ មិនមែនកូដដែលបានដំណើរការលើមូលដ្ឋានទិន្នន័យរបស់អ្នកទេ។`,
    ],
    options: [langOpt, classOpt("Class name", "ឈ្មោះថ្នាក់"), pkgOpt, workerOpt, epochOpt],
    samples: [sampleLangs("java"), { language: "go", className: "IdFactory", packageName: "idgen", workerId: 3 }],
    related: ["snowflake-id-generator-code", "distributed-unique-id-generator", "snowflake-epoch-calculator"],
    refs: ["snowflake", "sonyflake"],
    run: (o) => {
      const a = algoOpts(o, "snowflake");
      const reg = registry(a).replace(/^public (interface|final class)/gm, "$1");
      const usage: Record<AlgoLang, string> = {
        javascript: `// Usage: const gen = new ${a.className}(new EnvWorkerIdRegistry().acquire()); const id = gen.nextId();`,
        typescript: `// Usage: const gen = new ${a.className}(new EnvWorkerIdRegistry().acquire()); const id = gen.nextId();`,
        python: `# Usage: gen = ${a.className}(EnvWorkerIdRegistry().acquire()); gen.next_id()`,
        java: `// Usage: ${a.className} gen = new ${a.className}(new EnvWorkerIdRegistry("WORKER_ID").acquire(), ${a.epoch}L, System::currentTimeMillis); gen.nextId();`,
        go: `// Usage: id, _ := (EnvWorkerIDRegistry{Name: "WORKER_ID"}).Acquire(); gen, _ := New${a.className}(id, ${a.epoch}, nil); gen.NextID()`,
      };
      const text = assemble(
        a,
        [snowflake(a), reg, usage[a.lang]],
        ["Distributed ID pattern: Snowflake layout (41-bit time, 10-bit worker, 12-bit sequence) plus a worker-id registry.", STRICT],
      );
      return out(text, fileOf(a, "distributed-id"), { language: a.lang });
    },
  }),
};
