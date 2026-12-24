/* Random ID tools with their own engines: pattern, safe regex subset, case rules, readable words, ambiguity-free, URL-safe, entropy-targeted and bulk. */
import type { Opts } from "../../shared/opts";
import { randomInt, randomString } from "../core/bytes";
import { LIMITS, fail } from "../core/errors";
import {
  ALPHABETS,
  collisionChance,
  compilePattern,
  makeList,
  parseAlphabet,
  plain,
  round1,
  PATTERN_MAX,
  type AlphabetName,
} from "../core/random";
import { compileRegex } from "../core/regex-gen";
import { countOpt, defineTool, sel, type IdOption, type IdTool } from "../core/spec";
import { ADJECTIVES, NOUNS } from "../core/words";
import { caseOpt, charsetOf, charsetOpt, emit, groupOpt, lengthOpt, limit, result, sepOpt, uniqueOpt } from "./random-common";

const MAIN: AlphabetName[] = [
  "alnum",
  "letters",
  "digits",
  "lower",
  "upper",
  "hex",
  "base32",
  "base36",
  "base58",
  "base62",
  "urlsafe",
  "code",
];
const count = (def = 1): IdOption => countOpt(def);
const formatOpt: IdOption = {
  ...sel("format", ["lines", "csv", "json"], "lines"),
  desc: ["Output layout: one per line, a CSV column or a JSON array.", "ទម្រង់លទ្ធផល៖ មួយក្នុងមួយបន្ទាត់ ជួរឈរ CSV ឬអារេ JSON។"],
};
const generated = (o: Opts, list: string[], bits: number, extra: Record<string, unknown> = {}) =>
  result(o, list, { count: list.length, entropyBits: round1(bits), collisionChance: collisionChance(list.length, bits), ...extra });

export const randomSpecialTools: Record<string, IdTool> = {
  "pattern-based-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់តាមលំនាំ",
    overview: [
      "Fills a template such as ORD-####-AAAA: # is a random digit, A an upper-case letter, a a lower-case letter, X a letter or digit, h or H a hex digit. Backslash writes the next character literally.",
      "បំពេញគំរូដូចជា ORD-####-AAAA៖ # ជាខ្ទង់ចៃដន្យ A ជាអក្សរធំ a ជាអក្សរតូច X ជាអក្សរ ឬខ្ទង់ h ឬ H ជាខ្ទង់ hex។ សញ្ញា backslash សរសេរតួបន្ទាប់តាមព្យញ្ជនៈ។",
    ],
    use: [
      "an existing numbering scheme has a fixed visual shape that generated values must follow.",
      "ប្រព័ន្ធលេខរៀងដែលមានស្រាប់មានរូបរាងថេរ ដែលតម្លៃបង្កើតត្រូវតាម។",
    ],
    limit: limit(
      "Only the placeholder positions are random; literal text adds nothing. The pattern is read by this tool, never executed. Escape # A a X h H with a backslash when you want them as plain text.",
      "មានតែទីតាំង placeholder ទេដែលចៃដន្យ អក្សរព្យញ្ជនៈមិនបន្ថែមអ្វីទេ។ គំរូត្រូវបានអានដោយឧបករណ៍នេះ មិនដែលត្រូវបានប្រតិបត្តិទេ។ ប្រើ backslash ពេលចង់បាន # A a X h H ជាអត្ថបទធម្មតា។",
    ),
    options: [
      count(5),
      {
        name: "pattern",
        type: "text",
        required: true,
        default: "ORD-####-AAAA",
        desc: [
          "Template: # digit, A upper, a lower, X alphanumeric, h/H hex, \\ escape.",
          "គំរូ៖ # ខ្ទង់ A អក្សរធំ a អក្សរតូច X អក្សរនិងខ្ទង់ h/H ខ្ទង់ hex \\ គេចចេញ។",
        ],
      },
      uniqueOpt,
    ],
    samples: [{ count: 3 }, { count: 3, pattern: "\\#hhhh-XXXXXX-aa", unique: true }],
    related: ["regex-based-id-generator", "prefix-id-generator", "order-id-generator"],
    refs: ["webcrypto"],
    volatile: true,
    run: async (o) => {
      const p = compilePattern(o.str("pattern", "ORD-####-AAAA", false, null, PATTERN_MAX * 4) ?? "");
      const list = await makeList(o.int("count", 1, 1, LIMITS.maxItems), p.generate, {
        unique: o.bool("unique", false),
        bits: p.bits,
        perItem: p.length,
      });
      return generated(o, list, p.bits, { length: p.length });
    },
  }),
  "regex-based-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់តាម Regex",
    overview: [
      "Generates strings that match a safe subset of regular expressions: literals, classes like [a-z0-9] and [^x], \\d and \\w, groups, alternation and the quantifiers ? * + {n} {n,m}.",
      "បង្កើតខ្សែដែលត្រូវនឹងសំណុំរងសុវត្ថិភាពនៃ regular expression៖ អក្សរព្យញ្ជនៈ class ដូចជា [a-z0-9] និង [^x] \\d និង \\w ក្រុម ជម្រើស | និង quantifier ? * + {n} {n,m}។",
    ],
    use: [
      "an ID format is already described by a regex and you want sample values that follow it.",
      "ទម្រង់លេខសម្គាល់ត្រូវបានពណ៌នាដោយ regex រួចហើយ ហើយអ្នកចង់បានតម្លៃគំរូតាមវា។",
    ],
    limit: limit(
      "Your pattern is parsed by this tool and never run through the browser RegExp, so it cannot backtrack. Lookaheads, back-references, lazy quantifiers and anchors inside the pattern are refused; * and + stop at the cap; patterns that could produce more than 4,096 characters are rejected. Overlapping alternatives are not drawn evenly, so the reported entropy is an upper bound.",
      "គំរូរបស់អ្នកត្រូវបានបកស្រាយដោយឧបករណ៍នេះ ហើយមិនដែលត្រូវបានដំណើរការតាម RegExp របស់កម្មវិធីរុករកទេ ដូច្នេះវាមិនអាច backtrack។ Lookahead, back-reference, lazy quantifier និង anchor ក្នុងគំរូត្រូវបានបដិសេធ; * និង + ឈប់នៅកម្រិតកំណត់; គំរូដែលអាចបង្កើតលើស 4,096 តួអក្សរត្រូវបានបដិសេធ។ ជម្រើសដែលត្រួតគ្នាមិនត្រូវបានជ្រើសស្មើគ្នាទេ ដូច្នេះ entropy ដែលរាយការណ៍ជាព្រំដែនលើ។",
    ),
    options: [
      count(5),
      {
        name: "pattern",
        type: "text",
        required: true,
        default: "[A-Z]{3}-[0-9]{4}",
        desc: ["Regex subset the values must match.", "សំណុំរង regex ដែលតម្លៃត្រូវត្រូវនឹង។"],
      },
      {
        name: "cap",
        type: "number",
        default: 8,
        min: 1,
        max: 64,
        desc: ["Largest repeat used for * and + (and the open end of {n,}).", "ការធ្វើឡើងវិញធំបំផុតដែលប្រើសម្រាប់ * និង + (និងចុងបើកនៃ {n,})។"],
      },
      uniqueOpt,
    ],
    samples: [{ count: 3 }, { count: 3, pattern: "(cat|dog)-[a-f0-9]{4,6}\\.[a-z]+", cap: 5 }],
    related: ["pattern-based-id-generator", "id-pattern-extractor", "custom-alphabet-id-generator"],
    refs: ["webcrypto"],
    volatile: true,
    run: async (o) => {
      const rx = compileRegex(o.str("pattern", "[A-Z]{3}-[0-9]{4}", false, null, 5000) ?? "", o.int("cap", 8, 1, 64));
      const n = o.int("count", 1, 1, LIMITS.maxItems);
      if (n * rx.visits > 30_000_000) fail("outputTooLarge", { limit: LIMITS.maxChars });
      const list = await makeList(n, rx.generate, { unique: o.bool("unique", false), bits: rx.bits, perItem: rx.maxLength });
      return generated(o, list, rx.bits, { maxLength: rx.maxLength });
    },
  }),
  "case-sensitive-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ប្រកាន់អក្សរធំតូច",
    overview: [
      "Creates IDs that use upper and lower case letters as different symbols, which packs more entropy into each character.",
      "បង្កើតលេខសម្គាល់ដែលប្រើអក្សរធំ និងតូចជានិមិត្តសញ្ញាខុសគ្នា ដែលដាក់ entropy បានច្រើនក្នុងមួយតួអក្សរ។",
    ],
    use: [
      "your storage and comparison are exact (binary collation, JSON keys, URL paths) and you want the shortest ID for a target strength.",
      "ការរក្សាទុក និងការប្រៀបធៀបរបស់អ្នកត្រឹមត្រូវពិតប្រាកដ (binary collation, គន្លឹះ JSON, ផ្លូវ URL) ហើយអ្នកចង់បានលេខសម្គាល់ខ្លីបំផុតសម្រាប់កម្លាំងគោលដៅ។",
    ],
    limit: limit(
      "Anything that folds case (Windows file names, MySQL default collations, email local parts, voice reading) can merge two different IDs into one. Use the case-insensitive generator there.",
      "អ្វីដែលបត់អក្សរធំតូច (ឈ្មោះឯកសារ Windows, collation លំនាំដើមរបស់ MySQL, ផ្នែកមុខអ៊ីមែល, ការអានដោយសំឡេង) អាចបញ្ចូលលេខសម្គាល់ពីរខុសគ្នាជាមួយ។ សូមប្រើឧបករណ៍មិនប្រកាន់អក្សរធំតូចនៅទីនោះ។",
    ),
    options: [count(3), lengthOpt(22), charsetOpt(["base62", "base58", "urlsafe", "letters"], "base62"), uniqueOpt],
    samples: [{ count: 3 }, { count: 2, length: 16, charset: "letters" }],
    related: ["case-insensitive-id-generator", "base62-id-generator", "url-safe-id-generator"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) => emit(o, { alphabet: charsetOf(o, ["base62", "base58", "urlsafe", "letters"], "base62"), defLen: 22 }),
  }),
  "case-insensitive-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់មិនប្រកាន់អក្សរធំតូច",
    overview: [
      "Creates IDs from single-case alphabets only, so looking them up in any case-folding system finds exactly one value.",
      "បង្កើតលេខសម្គាល់ពីអក្ខរក្រមករណីតែមួយប៉ុណ្ណោះ ដូច្នេះការស្វែងរកក្នុងប្រព័ន្ធបត់អក្សរធំតូចណាក៏រកឃើញតម្លៃតែមួយ។",
    ],
    use: [
      "IDs are typed by people, stored in case-insensitive columns or used as file names on Windows and macOS.",
      "មនុស្សវាយលេខសម្គាល់ រក្សាទុកក្នុងជួរឈរមិនប្រកាន់អក្សរធំតូច ឬប្រើជាឈ្មោះឯកសារលើ Windows និង macOS។",
    ],
    limit: limit(
      "Fewer symbols per character (5 to 5.17 bits) means you need more characters than a mixed-case ID for the same strength.",
      "និមិត្តសញ្ញាតិចជាងក្នុងមួយតួអក្សរ (5 ដល់ 5.17 ប៊ីត) មានន័យថាអ្នកត្រូវការតួអក្សរច្រើនជាងលេខសម្គាល់ករណីចម្រុះសម្រាប់កម្លាំងដូចគ្នា។",
    ),
    options: [count(3), lengthOpt(16), charsetOpt(["base36", "base32", "code"], "base36"), caseOpt(["lower", "upper"], "lower"), uniqueOpt],
    samples: [{ count: 3 }, { count: 2, length: 10, charset: "code", case: "upper" }],
    related: ["case-sensitive-id-generator", "base36-id-generator", "ambiguous-character-free-id-generator"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) => {
      const base = charsetOf(o, ["base36", "base32", "code"], "base36");
      return emit(o, {
        alphabet: o.choice("case", ["lower", "upper"], "lower") === "lower" ? base.toLowerCase() : base.toUpperCase(),
        defLen: 16,
      });
    },
  }),
  "human-readable-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ងាយអានសម្រាប់មនុស្ស",
    overview: [
      "Builds names such as swift-otter-482 from small built-in word lists plus an optional random number.",
      "បង្កើតឈ្មោះដូចជា swift-otter-482 ពីបញ្ជីពាក្យភ្ជាប់មកជាមួយតូច ហើយមានលេខចៃដន្យជាជម្រើស។",
    ],
    use: [
      "people have to say, remember or compare an identifier, for example a preview deployment, a temporary room or a test run label.",
      "មនុស្សត្រូវនិយាយ ចងចាំ ឬប្រៀបធៀបលេខសម្គាល់ ឧទាហរណ៍ preview deployment បន្ទប់បណ្ដោះអាសន្ន ឬស្លាកការសាកល្បង។",
    ],
    limit: limit(
      "The lists are small (about 64 words each), so the entropy is low: one adjective, one noun and 3 digits is only about 22 bits. Use these as labels only, never as secrets or as the only guard against guessing.",
      "បញ្ជីតូច (ប្រហែល 64 ពាក្យម្នាក់) ដូច្នេះ entropy ទាប៖ គុណនាម១ នាម១ និង 3 ខ្ទង់មានតែប្រហែល 22 ប៊ីត។ ប្រើជាស្លាកតែប៉ុណ្ណោះ មិនមែនជាអាថ៌កំបាំង ឬជាអ្នកការពារតែមួយប្រឆាំងនឹងការទាយទេ។",
    ),
    options: [
      count(5),
      {
        name: "adjectives",
        type: "number",
        default: 1,
        min: 1,
        max: 3,
        desc: ["How many adjectives come before the noun.", "ចំនួនគុណនាមមុននាម។"],
      },
      {
        name: "digits",
        type: "number",
        default: 3,
        min: 0,
        max: 8,
        desc: ["Random digits added at the end (0 for none).", "ខ្ទង់ចៃដន្យបន្ថែមនៅចុង (0 សម្រាប់មិនមាន)។"],
      },
      { name: "separator", type: "text", default: "-" },
      { name: "capitalize", type: "boolean", default: false, desc: ["Capitalize each word.", "ដាក់អក្សរធំនៅដើមពាក្យនីមួយៗ។"] },
      uniqueOpt,
    ],
    samples: [{ count: 4 }, { count: 3, adjectives: 2, digits: 2, separator: "_", capitalize: true }],
    related: ["ambiguous-character-free-id-generator", "short-unique-id-generator", "id-entropy-reference"],
    refs: ["nistrandom"],
    volatile: true,
    run: async (o) => {
      const adj = o.int("adjectives", 1, 1, 3);
      const digits = o.int("digits", 3, 0, 8);
      const raw = o.raw.separator;
      const sep = plain(typeof raw === "string" ? raw : "-", 8);
      const cap = o.bool("capitalize", false);
      const pick = (list: readonly string[]) =>
        cap ? list[randomInt(list.length)].replace(/^./, (c) => c.toUpperCase()) : list[randomInt(list.length)];
      const bits = adj * Math.log2(ADJECTIVES.length) + Math.log2(NOUNS.length) + digits * Math.log2(10);
      const make = () => {
        const parts = Array.from({ length: adj }, () => pick(ADJECTIVES));
        parts.push(pick(NOUNS));
        if (digits) parts.push(randomString(ALPHABETS.digits, digits));
        return parts.join(sep);
      };
      const list = await makeList(o.int("count", 1, 1, LIMITS.maxItems), make, {
        unique: o.bool("unique", false),
        bits,
        perItem: 40 + adj * 12,
      });
      return generated(o, list, bits, { wordPool: `${ADJECTIVES.length} adjectives, ${NOUNS.length} nouns` });
    },
  }),
  "ambiguous-character-free-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់គ្មានតួអក្សរងាយច្រឡំ",
    overview: [
      "Creates IDs from letters and digits after removing look-alike characters (0 O o 1 l I | by default), and lets you remove more.",
      "បង្កើតលេខសម្គាល់ពីអក្សរ និងខ្ទង់ បន្ទាប់ពីដកតួអក្សរដែលមើលទៅដូចគ្នាចេញ (លំនាំដើម 0 O o 1 l I |) ហើយអនុញ្ញាតឱ្យដកបន្ថែម។",
    ],
    use: [
      "codes are read from paper, a screen or a phone call and must not be mistyped, such as vouchers, device pairing or recovery sheets.",
      "កូដត្រូវបានអានពីក្រដាស អេក្រង់ ឬការហៅទូរស័ព្ទ ហើយមិនត្រូវវាយខុស ដូចជាប័ណ្ណ ការផ្គូផ្គងឧបករណ៍ ឬសន្លឹកស្តារឡើងវិញ។",
    ],
    limit: limit(
      "Removing characters lowers entropy per character (upper case without look-alikes has 32 symbols, 5 bits each); lengthen the code to compensate. The report shows the alphabet size.",
      "ការដកតួអក្សរបន្ថយ entropy ក្នុងមួយតួអក្សរ (អក្សរធំគ្មានតួអក្សរដូចគ្នាមាន 32 និមិត្តសញ្ញា 5 ប៊ីតម្នាក់) ដូច្នេះសូមបន្ថែមប្រវែងកូដ។ របាយការណ៍បង្ហាញទំហំអក្ខរក្រម។",
    ),
    options: [
      count(5),
      lengthOpt(10),
      caseOpt(["upper", "lower", "mixed"], "upper"),
      {
        name: "exclude",
        type: "text",
        default: "0Oo1lI|",
        desc: ["Characters to remove from the alphabet; add more to extend the list.", "តួអក្សរដែលត្រូវដកពីអក្ខរក្រម; បន្ថែមទៀតដើម្បីពង្រីកបញ្ជី។"],
      },
      groupOpt,
      sepOpt(),
      uniqueOpt,
    ],
    samples: [{ count: 3 }, { count: 2, length: 12, case: "mixed", exclude: "0Oo1lI|S5Z2", groupSize: 4 }],
    related: ["base58-id-generator", "case-insensitive-id-generator", "human-readable-id-generator"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) => {
      const c = o.choice("case", ["upper", "lower", "mixed"], "upper");
      const drop = new Set([...plain(o.str("exclude", "0Oo1lI|", false, null, 400), 400)]);
      const base = c === "upper" ? ALPHABETS.ualnum : c === "lower" ? ALPHABETS.lalnum : ALPHABETS.alnum;
      const alphabet = [...base].filter((ch) => !drop.has(ch)).join("");
      parseAlphabet(alphabet);
      return emit(o, { alphabet, defLen: 10 });
    },
  }),
  "url-safe-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់សុវត្ថិភាពក្នុង URL",
    overview: [
      "Creates IDs from the RFC 3986 unreserved characters A-Z a-z 0-9 - _, so they need no percent-encoding in a path or query.",
      "បង្កើតលេខសម្គាល់ពីតួអក្សរ unreserved របស់ RFC 3986 គឺ A-Z a-z 0-9 - _ ដូច្នេះមិនត្រូវការ percent-encoding ក្នុងផ្លូវ ឬ query។",
    ],
    use: [
      "an ID goes into a link, a file name or a cookie and must survive copy, paste and routing unchanged.",
      "លេខសម្គាល់ចូលក្នុងតំណ ឈ្មោះឯកសារ ឬ cookie ហើយត្រូវរស់រានមានជីវិតពីការចម្លង បិទភ្ជាប់ និងការ routing ដោយមិនប្រែប្រួល។",
    ],
    limit: limit(
      "A dash at the start of an ID can be read as a command-line option and a trailing dash or underscore can be dropped by chat apps, so edges are alphanumeric by default. The default 21 characters give about 126 bits.",
      "សញ្ញាដកនៅដើមលេខសម្គាល់អាចត្រូវបានអានជាជម្រើស command-line ហើយសញ្ញាដក ឬ underscore នៅចុងអាចត្រូវបានកម្មវិធីជជែកដកចេញ ដូច្នេះចុងទាំងពីរជាអក្សរ ឬខ្ទង់តាមលំនាំដើម។ ប្រវែងលំនាំដើម 21 តួអក្សរផ្តល់ប្រហែល 126 ប៊ីត។",
    ),
    options: [
      count(3),
      lengthOpt(21),
      {
        name: "safeEdges",
        type: "boolean",
        default: true,
        desc: ["Keep the first and last character alphanumeric (no - or _).", "រក្សាតួអក្សរដំបូង និងចុងជាអក្សរ ឬខ្ទង់ (គ្មាន - ឬ _)។"],
      },
      uniqueOpt,
    ],
    samples: [{ count: 3 }, { count: 2, length: 12, safeEdges: false }],
    related: ["nano-id-generator", "base62-id-generator", "uuid-to-base64url"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) => {
      const edges = o.bool("safeEdges", true);
      const flat = Math.log2(64);
      return emit(o, {
        alphabet: ALPHABETS.urlsafe,
        defLen: 21,
        body: (n) =>
          edges && n > 2
            ? randomString(ALPHABETS.base62, 1) + randomString(ALPHABETS.urlsafe, n - 2) + randomString(ALPHABETS.base62, 1)
            : edges
              ? randomString(ALPHABETS.base62, n)
              : randomString(ALPHABETS.urlsafe, n),
        bits: (n) => (edges ? Math.min(n, 2) * Math.log2(62) + Math.max(n - 2, 0) * flat : n * flat),
      });
    },
  }),
  "cryptographically-secure-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់សុវត្ថិភាពគ្រីបតូ",
    overview: [
      "You choose the entropy in bits; the tool picks the shortest length for the chosen encoding and draws it from crypto.getRandomValues.",
      "អ្នកជ្រើស entropy ជាប៊ីត; ឧបករណ៍ជ្រើសប្រវែងខ្លីបំផុតសម្រាប់ការអ៊ិនកូដដែលបានជ្រើស ហើយដកពី crypto.getRandomValues។",
    ],
    use: [
      "you need unguessable tokens for testing, seeds or temporary secrets and want to state the strength in bits instead of characters.",
      "អ្នកត្រូវការតូខឹនដែលមិនអាចទាយបានសម្រាប់ការសាកល្បង seed ឬអាថ៌កំបាំងបណ្ដោះអាសន្ន ហើយចង់បញ្ជាក់កម្លាំងជាប៊ីតជំនួសតួអក្សរ។",
    ],
    limit: limit(
      "The bits are real only if the operating system random source is healthy. A secret generated in a web page is visible to that page and its extensions: for production keys, generate and store them on your own server or key manager.",
      "ប៊ីតមានតម្លៃពិតលុះត្រាតែប្រភពចៃដន្យនៃប្រព័ន្ធប្រតិបត្តិការមានសុខភាពល្អ។ អាថ៌កំបាំងដែលបង្កើតក្នុងទំព័របណ្ដាញអាចមើលឃើញដោយទំព័រនោះ និងផ្នែកបន្ថែមរបស់វា៖ សម្រាប់គន្លឹះផលិតកម្ម សូមបង្កើត និងរក្សាទុកនៅលើម៉ាស៊ីនមេ ឬកម្មវិធីគ្រប់គ្រងគន្លឹះផ្ទាល់ខ្លួន។",
    ),
    options: [
      count(1),
      {
        name: "entropyBits",
        type: "number",
        default: 128,
        min: 32,
        max: 4096,
        desc: ["Minimum entropy in bits the value must carry.", "Entropy អប្បបរមាជាប៊ីតដែលតម្លៃត្រូវមាន។"],
      },
      {
        ...sel("encoding", ["base64url", "hex", "base62", "base58", "base32"], "base64url"),
        desc: ["How the random bits are written.", "របៀបសរសេរប៊ីតចៃដន្យ។"],
      },
    ],
    samples: [{ count: 2 }, { count: 2, entropyBits: 256, encoding: "hex" }],
    related: ["session-id-generator", "id-entropy-calculator", "unique-id-generation-best-practices"],
    refs: ["webcrypto", "nistrandom"],
    volatile: true,
    sensitive: true,
    run: (o) => {
      const alphabet = {
        base64url: ALPHABETS.urlsafe,
        hex: ALPHABETS.hex,
        base62: ALPHABETS.base62,
        base58: ALPHABETS.base58,
        base32: ALPHABETS.base32,
      }[o.choice("encoding", ["base64url", "hex", "base62", "base58", "base32"], "base64url")];
      const length = Math.ceil(o.int("entropyBits", 128, 32, 4096) / Math.log2(alphabet.length));
      return emit(o, { alphabet, defLen: length });
    },
  }),
  "bulk-random-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ចៃដន្យជាបណ្តុំ",
    overview: [
      "Generates up to 100,000 random IDs in one run, unique by default, as lines, a CSV column or a JSON array.",
      "បង្កើតលេខសម្គាល់ចៃដន្យរហូតដល់ 100,000 ក្នុងមួយដង មិនស្ទួនតាមលំនាំដើម ជាបន្ទាត់ ជួរឈរ CSV ឬអារេ JSON។",
    ],
    use: [
      "you need a large batch of test IDs, seed data or import keys in a file-ready format.",
      "អ្នកត្រូវការបណ្តុំលេខសម្គាល់សាកល្បងធំ ទិន្នន័យ seed ឬគន្លឹះនាំចូលក្នុងទម្រង់ត្រៀមជាឯកសារ។",
    ],
    limit: limit(
      "The list is unique only within this run and is not checked against IDs you already use elsewhere. Runs stop at 100,000 values or about 5 million characters in total.",
      "បញ្ជីមិនស្ទួនតែក្នុងការដំណើរការនេះប៉ុណ្ណោះ ហើយមិនត្រូវបានពិនិត្យជាមួយលេខសម្គាល់ដែលអ្នកប្រើនៅកន្លែងផ្សេងទេ។ ការដំណើរការឈប់នៅ 100,000 តម្លៃ ឬប្រហែល 5 លានតួអក្សរសរុប។",
    ),
    options: [countOpt(1000), lengthOpt(12), charsetOpt(MAIN, "alnum"), formatOpt, { ...uniqueOpt, default: true }],
    samples: [{ count: 5 }, { count: 4, length: 8, charset: "hex", format: "json" }],
    related: ["bulk-id-generator", "random-id-generator", "id-list-to-csv"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o) => emit(o, { alphabet: charsetOf(o, MAIN, "alnum"), defLen: 12, unique: true }),
  }),
};
