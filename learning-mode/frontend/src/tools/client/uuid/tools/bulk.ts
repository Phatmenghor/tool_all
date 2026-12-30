/* Bulk Generation & Processing (26 tools): generate, validate, convert, format, compare, dedupe, sort, shuffle, merge, split and
 * filter ID lists (this file), analyse them (bulk-analysis.ts) and export them (bulk-export.ts). */
import { khActive } from "../core/kh-words";
import type { Opts } from "../../shared/opts";
import { csvRow } from "../../shared/pytext";
import { protectCell } from "../../shared/tabular";
import { quoteLiteral } from "../../sql/core/dialects";
import { SQL_DIALECTS } from "../../sql/core/types";
import { fromBase64, fromHex, randomInt, toBase64, toHex, utf8, utf8Decode } from "../core/bytes";
import { generateChunked, mapChunked } from "../core/chunk";
import { LIMITS, fail } from "../core/errors";
import {
  cleanText,
  csOpt,
  detectKinds,
  getKind,
  keyOf,
  kindOpt,
  listOf,
  opt,
  safeRegex,
  selD,
  timestampOf,
  trimOpt,
  validates,
} from "../core/listops";
import { defineTool, countOpt, inputOpt, out, type IdTool } from "../core/spec";
import { formatUuid, parseUuid } from "../core/uuid";
import { bulkAnalysisTools } from "./bulk-analysis";
import { bulkExportTools } from "./bulk-export";

const DIALECTS = SQL_DIALECTS;
const DUP_NOTE = "Only the pasted list is examined: a value that exists elsewhere (another table, another run) cannot be seen.";
const sample =
  "5df41881-3aed-3515-88a7-2f4a814cf09e\n0192e4a0-7b6c-7d3e-8f10-23456789abcd\n5df41881-3aed-3515-88a7-2f4a814cf09e\n\n  2ed6657d-e927-568b-95e1-2665a8aea6a2  ";
const sampleB = "2ed6657d-e927-568b-95e1-2665a8aea6a2\n886313e1-3b8a-5372-9b90-0c9aee199e5d";

// ------------------------------------------------------------------------------------------------------- converter
const CONVERT_OPS = [
  "lowercase",
  "uppercase",
  "uuid-standard",
  "uuid-compact",
  "uuid-braced",
  "uuid-urn",
  "normalize",
  "to-hex",
  "from-hex",
  "to-base64",
  "from-base64",
  "to-base64url",
  "from-base64url",
] as const;
type ConvertOp = (typeof CONVERT_OPS)[number];

function convertOne(op: ConvertOp, s: string, kindKey: string): string {
  switch (op) {
    case "lowercase":
      return s.toLowerCase();
    case "uppercase":
      return s.toUpperCase();
    case "uuid-standard":
      return formatUuid(parseUuid(s).bytes);
    case "uuid-compact":
      return formatUuid(parseUuid(s).bytes, { hyphens: false });
    case "uuid-braced":
      return formatUuid(parseUuid(s).bytes, { braces: true });
    case "uuid-urn":
      return formatUuid(parseUuid(s).bytes, { urn: true });
    case "normalize": {
      const kind = kindKey === "auto" ? detectKinds(s).find((k) => k.normalize) : getKind(kindKey);
      if (!kind || !validates(kind, s)) fail("invalidFormat");
      return kind.normalize ? kind.normalize(s) : s;
    }
    case "to-hex":
      return toHex(utf8(s));
    case "from-hex":
      return utf8Decode(fromHex(s));
    case "to-base64":
      return toBase64(utf8(s));
    case "from-base64":
      return utf8Decode(fromBase64(s));
    case "to-base64url":
      return toBase64(utf8(s), true, false);
    case "from-base64url":
      return utf8Decode(fromBase64(s, true));
  }
}

// ------------------------------------------------------------------------------------------------------- formatter
const QUOTES = ["none", "single", "double", "backtick"] as const;
const SEPARATORS: Record<string, string> = {
  newline: "\n",
  comma: ",",
  "comma-space": ", ",
  semicolon: ";",
  space: " ",
  tab: "\t",
  pipe: "|",
};
const quoteText = (v: string, q: (typeof QUOTES)[number]): string => {
  if (q === "none") return v;
  if (q === "double") return JSON.stringify(v);
  const c = q === "single" ? "'" : "`";
  return `${c}${v.replace(/[\\'`]/g, (m) => (m === c || m === "\\" ? `\\${m}` : m))}${c}`;
};

// ------------------------------------------------------------------------------------------------------- splitting
/** Splits `n` items into `parts` groups whose sizes differ by at most one (earlier groups are larger). */
function evenSizes(n: number, parts: number): number[] {
  const base = Math.floor(n / parts);
  const extra = n % parts;
  return Array.from({ length: parts }, (_, i) => base + (i < extra ? 1 : 0));
}

const naturalCollator = (cs: boolean) => new Intl.Collator("en", { numeric: true, sensitivity: cs ? "variant" : "base" });

function stripper(end: "prefix" | "suffix") {
  return (o: Opts, text: string) => {
    const affix = o.str(end, "", false, null, 1000) ?? "";
    if (affix === "") fail("valueRequired", { name: end });
    const cs = o.bool("caseSensitive", true);
    const drop = o.bool("dropUnmatched", false);
    const norm = (s: string) => (cs ? s : s.toLowerCase());
    const a = norm(affix);
    const res: string[] = [];
    let changed = 0;
    for (const line of listOf(o, text)) {
      const has = end === "prefix" ? norm(line).startsWith(a) : norm(line).endsWith(a);
      if (!has) {
        if (!drop) res.push(line);
        continue;
      }
      changed += 1;
      const rest = end === "prefix" ? line.slice(affix.length) : line.slice(0, line.length - affix.length);
      if (rest !== "") res.push(rest);
    }
    return out(res.join("\n"), "ids.txt", { removed: changed, lines: res.length });
  };
}

const FILTER_BY = ["length", "prefix", "suffix", "contains", "regex", "kind"] as const;

const listTools: Record<string, IdTool> = {
  "bulk-id-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតលេខសម្គាល់ជាបណ្តុំ",
    overview: [
      "Generates up to 100,000 identifiers of any registered kind (UUID, ULID, Nano ID, Snowflake, KSUID, CUID, XID, ObjectId and more) in one run.",
      "បង្កើតលេខសម្គាល់រហូតដល់ ១០០,០០០ នៃប្រភេទណាមួយដែលមាន (UUID, ULID, Nano ID, Snowflake, KSUID, CUID, XID, ObjectId និងផ្សេងទៀត) ក្នុងការដំណើរការមួយ។",
    ],
    use: [
      "you need seed data, fixtures or load-test identifiers of a chosen kind, one per line.",
      "អ្នកត្រូវការទិន្នន័យ seed fixture ឬលេខសម្គាល់សម្រាប់តេស្តបន្ទុកនៃប្រភេទដែលបានជ្រើស មួយក្នុងមួយបន្ទាត់។",
    ],
    limit: [
      "Random and time-based values are not guaranteed unique. The result reports duplicates inside this run only; it cannot see values created elsewhere. Hard cap of 100,000 per run.",
      "តម្លៃចៃដន្យ និងតាមពេលវេលាមិនធានាភាពមិនស្ទួនទេ។ លទ្ធផលរាយការណ៍តម្លៃស្ទួនក្នុងការដំណើរការនេះតែប៉ុណ្ណោះ ហើយមើលមិនឃើញតម្លៃដែលបង្កើតកន្លែងផ្សេង។ កម្រិតអតិបរមា ១០០,០០០ ក្នុងមួយដង។",
    ],
    options: [kindOpt("kind", "uuid-v4"), countOpt(10)],
    samples: [
      { kind: "uuid-v4", count: 3 },
      { kind: "uuid", count: 5 },
    ],
    related: ["bulk-uuid-generator", "id-duplicate-finder", "id-list-to-sql-insert"],
    refs: ["rfc9562", "webcrypto"],
    volatile: true,
    run: async (o) => {
      const kind = getKind(o.str("kind", "uuid-v4") ?? "uuid-v4");
      const n = o.int("count", 10, 1, LIMITS.maxItems);
      const list = await generateChunked(n, () => kind.generate());
      return out(list.join("\n"), "ids.txt", { kind: kind.key, count: n, duplicatesInRun: n - new Set(list).size });
    },
  }),
  "bulk-id-validator": defineTool({
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់លេខសម្គាល់ជាបណ្តុំ",
    overview: [
      "Checks every line against one identifier kind, or finds which kinds each line fits, and reports valid and invalid counts with the first invalid lines and the reason.",
      "ពិនិត្យបន្ទាត់នីមួយៗតាមប្រភេទលេខសម្គាល់មួយ ឬរកមើលថាបន្ទាត់ត្រូវនឹងប្រភេទណា ហើយរាយការណ៍ចំនួនត្រឹមត្រូវ និងមិនត្រឹមត្រូវ ជាមួយបន្ទាត់មិនត្រឹមត្រូវដំបូងៗ និងមូលហេតុ។",
    ],
    use: [
      "you import a list from a file, log or spreadsheet and want to find the broken lines before loading it.",
      "អ្នកនាំចូលបញ្ជីពីឯកសារ កំណត់ហេតុ ឬតារាងគណនា ហើយចង់រកបន្ទាត់ខូចមុនពេលផ្ទុក។",
    ],
    limit: [
      "Checks the syntax only. A well-formed value is not proof that it was ever issued, registered or is unused.",
      "ពិនិត្យតែវាក្យសម្ព័ន្ធប៉ុណ្ណោះ។ តម្លៃមានទម្រង់ត្រឹមត្រូវមិនមែនជាភស្តុតាងថាវាត្រូវបានចេញ ចុះបញ្ជី ឬមិនទាន់ប្រើទេ។",
    ],
    input: true,
    options: [
      inputOpt(),
      kindOpt("kind", "auto", ["auto"]),
      trimOpt,
      opt("showInvalid", "number", ["How many invalid lines to list.", "ចំនួនបន្ទាត់មិនត្រឹមត្រូវដែលត្រូវរាយ។"], { default: 20, min: 1, max: 1000 }),
    ],
    samples: [
      { input: `${sample}\nnot-an-id`, kind: "uuid" },
      { input: `${sample}\n01ARZ3NDEKTSV4RRFFQ69G5FAV\nbad value`, kind: "auto", showInvalid: 5 },
    ],
    related: ["id-format-detector", "uuid-validator", "id-duplicate-finder"],
    refs: ["rfc9562"],
    run: async (o, text) => {
      const kindKey = o.str("kind", "auto") ?? "auto";
      const kind = kindKey === "auto" ? null : getKind(kindKey);
      const max = o.int("showInvalid", 20, 1, 1000);
      const list = listOf(o, text);
      const found: Record<string, number> = {};
      const invalid: { line: number; value: string; reason: string }[] = [];
      let valid = 0;
      let bad = 0;
      await mapChunked(list, (s, i) => {
        const kinds = kind ? (validates(kind, s) ? [kind] : []) : detectKinds(s);
        if (kinds.length) {
          valid += 1;
          for (const k of kinds) found[k.key] = (found[k.key] ?? 0) + 1;
        } else {
          bad += 1;
          if (invalid.length < max)
            invalid.push({ line: i + 1, value: s, reason: kind ? `not a well-formed ${kind.label}` : "matches no known identifier kind" });
        }
      });
      return {
        kind: kindKey,
        total: list.length,
        valid,
        invalid: bad,
        validPercent: list.length ? Math.round((valid / list.length) * 10_000) / 100 : 0,
        matchedKinds: found,
        firstInvalid: invalid,
        note: "Syntax check only; a valid shape does not prove the value was ever issued.",
      };
    },
  }),
  "bulk-id-converter": defineTool({
    nameKh: "ឧបករណ៍បម្លែងលេខសម្គាល់ជាបណ្តុំ",
    overview: [
      "Converts every line at once: letter case, UUID text forms (standard, compact, braced, URN), kind-aware normalisation and hex or Base64 encoding of the text.",
      "បម្លែងបន្ទាត់ទាំងអស់ក្នុងពេលតែមួយ៖ អក្សរធំតូច ទម្រង់អត្ថបទ UUID (ស្តង់ដារ បង្ហាប់ ដាក់វង់ក្រចក URN) ការធ្វើឱ្យមានលក្ខណៈស្តង់ដារតាមប្រភេទ និងការអ៊ិនកូដ hex ឬ Base64 នៃអត្ថបទ។",
    ],
    use: [
      "a database, API or file expects one spelling of the identifiers and your list mixes several.",
      "មូលដ្ឋានទិន្នន័យ API ឬឯកសារត្រូវការការសរសេរលេខសម្គាល់តែមួយបែប ហើយបញ្ជីរបស់អ្នកលាយច្រើនបែប។",
    ],
    limit: [
      "Changing the case of case-sensitive kinds such as Nano ID or Base62 based values changes the value. Hex and Base64 encode the text of each line, not the binary form of the ID.",
      "ការប្តូរអក្សរធំតូចនៃប្រភេទដែលប្រកាន់អក្សរធំតូចដូចជា Nano ID ឬតម្លៃផ្អែកលើ Base62 ប្តូរតម្លៃ។ Hex និង Base64 អ៊ិនកូដអត្ថបទនៃបន្ទាត់នីមួយៗ មិនមែនទម្រង់ binary របស់លេខសម្គាល់ទេ។",
    ],
    input: true,
    options: [
      inputOpt(),
      selD("operation", CONVERT_OPS, "lowercase", ["Conversion to apply to every line.", "ការបម្លែងដែលអនុវត្តលើបន្ទាត់នីមួយៗ។"]),
      kindOpt("kind", "auto", ["auto"]),
      selD("onInvalid", ["keep", "skip", "error"], "keep", [
        "What to do with a line that cannot be converted: keep it unchanged, skip it or stop with an error.",
        "អ្វីដែលត្រូវធ្វើជាមួយបន្ទាត់ដែលមិនអាចបម្លែងបាន៖ រក្សាដដែល រំលង ឬឈប់ដោយមានកំហុស។",
      ]),
      trimOpt,
    ],
    samples: [
      { input: "5DF41881-3AED-3515-88A7-2F4A814CF09E\n{2ED6657D-E927-568B-95E1-2665A8AEA6A2}", operation: "uuid-compact" },
      { input: sample, operation: "uuid-urn", onInvalid: "skip" },
    ],
    related: ["bulk-id-formatter", "uuid-to-compact-format", "id-format-detector"],
    refs: ["rfc9562"],
    run: async (o, text) => {
      const op = o.choice("operation", CONVERT_OPS, "lowercase");
      const onInvalid = o.choice("onInvalid", ["keep", "skip", "error"] as const, "keep");
      const kindKey = o.str("kind", "auto") ?? "auto";
      const list = listOf(o, text);
      let failed = 0;
      let firstError = "";
      const res: string[] = [];
      await mapChunked(list, (s, i) => {
        try {
          res.push(convertOne(op, s, kindKey));
        } catch (e) {
          failed += 1;
          firstError ||= `line ${i + 1}: ${(e as Error).message}`;
          if (onInvalid === "error") throw e;
          if (onInvalid === "keep") res.push(s);
        }
      });
      return out(res.join("\n"), "ids.txt", {
        operation: op,
        input: list.length,
        output: res.length,
        failed,
        ...(firstError ? { firstError } : {}),
      });
    },
  }),
  "bulk-id-formatter": defineTool({
    nameKh: "ឧបករណ៍រៀបចំទម្រង់លេខសម្គាល់ជាបណ្តុំ",
    overview: [
      "Adds a prefix and suffix, quotes every value, joins with a separator or wraps the list as a JSON array, SQL IN list or CSV row.",
      "បន្ថែមបុព្វបទ និងបច្ច័យ ដាក់សញ្ញាសម្រង់លើតម្លៃនីមួយៗ ភ្ជាប់ដោយសញ្ញាខណ្ឌ ឬរុំបញ្ជីជា JSON array បញ្ជី SQL IN ឬជួរ CSV។",
    ],
    use: [
      "you paste a list straight into code, a query, a config file or a spreadsheet and need it in exactly that shape.",
      "អ្នកបិទភ្ជាប់បញ្ជីដោយផ្ទាល់ក្នុងកូដ សំណួរ ឯកសារកំណត់រចនាសម្ព័ន្ធ ឬតារាងគណនា ហើយត្រូវការវាក្នុងទម្រង់នោះ។",
    ],
    limit: [
      "Quotes are escaped with a backslash (JSON for double quotes, doubled quotes through the SQL dialect for SQL IN). For SQL prefer the ID List to SQL INSERT tool and bind parameters in real code.",
      "សញ្ញាសម្រង់ត្រូវបានគេចជាមួយ backslash (JSON សម្រាប់សញ្ញាសម្រង់ទ្វេ សញ្ញាសម្រង់ទ្វេដងតាម dialect SQL សម្រាប់ SQL IN)។ សម្រាប់ SQL សូមប្រើឧបករណ៍ ID List to SQL INSERT ហើយភ្ជាប់ប៉ារ៉ាម៉ែត្រក្នុងកូដពិត។",
    ],
    input: true,
    options: [
      inputOpt(),
      { name: "prefix", type: "text", default: "" },
      { name: "suffix", type: "text", default: "" },
      selD("quote", QUOTES, "none", ["Quote character around each value.", "តួអក្សរសម្រង់ជុំវិញតម្លៃនីមួយៗ។"]),
      selD("separator", Object.keys(SEPARATORS), "newline", [
        "How values are joined (used when wrap is none).",
        "របៀបភ្ជាប់តម្លៃ (ប្រើពេល wrap ជា none)។",
      ]),
      selD("wrap", ["none", "json-array", "sql-in", "csv-row"], "none", [
        "Wrap the whole list: none, JSON array, SQL IN list or CSV row.",
        "រុំបញ្ជីទាំងមូល៖ គ្មាន JSON array បញ្ជី SQL IN ឬជួរ CSV។",
      ]),
      selD("dialect", DIALECTS, "postgresql", [
        "SQL dialect used to quote values in the SQL IN list.",
        "ភាសា SQL ដែលប្រើដាក់សញ្ញាសម្រង់តម្លៃក្នុងបញ្ជី SQL IN។",
      ]),
      trimOpt,
    ],
    samples: [
      { input: sampleB, quote: "single", separator: "comma-space" },
      { input: sampleB, prefix: "id-", wrap: "sql-in", dialect: "postgresql" },
    ],
    related: ["id-list-to-text", "id-list-to-json", "id-list-to-sql-insert"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const prefix = o.str("prefix", "", false, null, 1000) ?? "";
      const suffix = o.str("suffix", "", false, null, 1000) ?? "";
      const q = o.choice("quote", QUOTES, "none");
      const wrap = o.choice("wrap", ["none", "json-array", "sql-in", "csv-row"] as const, "none");
      const values = listOf(o, text).map((s) => cleanText(`${prefix}${s}${suffix}`));
      if (wrap === "json-array") return out(JSON.stringify(values, null, 2), "ids.json", { count: values.length }, "application/json");
      if (wrap === "sql-in") {
        const d = o.choice("dialect", DIALECTS, "postgresql");
        return out(`(${values.map((v) => quoteLiteral(v, d)).join(", ")})`, "ids.sql", { count: values.length, dialect: d });
      }
      if (wrap === "csv-row") return out(csvRow(values.map(protectCell), ",", ""), "ids.csv", { count: values.length }, "text/csv");
      const sepName = o.choice("separator", Object.keys(SEPARATORS) as [string, ...string[]], "newline");
      return out(values.map((v) => quoteText(v, q)).join(SEPARATORS[sepName]), "ids.txt", { count: values.length });
    },
  }),
  "bulk-id-comparison": defineTool({
    nameKh: "ឧបករណ៍ប្រៀបធៀបលេខសម្គាល់ជាបណ្តុំ",
    overview: [
      "Compares two lists and shows what is only in A, only in B, common to both or in either, with counts.",
      "ប្រៀបធៀបបញ្ជីពីរ ហើយបង្ហាញអ្វីដែលមានតែក្នុង A មានតែក្នុង B ដូចគ្នាទាំងពីរ ឬក្នុងមួយណាមួយ ជាមួយចំនួន។",
    ],
    use: [
      "you reconcile an export with a database dump, or two environments, and need the missing and extra identifiers.",
      "អ្នកផ្ទៀងផ្ទាត់ការនាំចេញជាមួយ dump មូលដ្ឋានទិន្នន័យ ឬបរិស្ថានពីរ ហើយត្រូវការលេខសម្គាល់ដែលបាត់ និងលើស។",
    ],
    limit: [
      "Compares the pasted text exactly (case-sensitive unless you turn it off). Two spellings of the same UUID (with and without hyphens) count as different values; convert both lists first.",
      "ប្រៀបធៀបអត្ថបទដែលបិទភ្ជាប់ពិតប្រាកដ (ប្រកាន់អក្សរធំតូច លុះត្រាតែអ្នកបិទ)។ ការសរសេរពីរបែបនៃ UUID ដូចគ្នា (មាន និងគ្មានសញ្ញាដក) ចាត់ជាតម្លៃផ្សេងគ្នា ដូច្នេះបម្លែងបញ្ជីទាំងពីរមុន។",
    ],
    input: true,
    options: [
      inputOpt(),
      opt("listB", "textarea", ["List B: the second list, one value per line.", "បញ្ជី B៖ បញ្ជីទីពីរ មួយតម្លៃក្នុងមួយបន្ទាត់។"], { required: true }),
      selD("view", ["summary", "only-a", "only-b", "common", "union", "symmetric-difference"], "summary", [
        "Which part of the comparison to output.",
        "ផ្នែកណាមួយនៃការប្រៀបធៀបដែលត្រូវបង្ហាញ។",
      ]),
      csOpt,
      trimOpt,
    ],
    samples: [
      { input: sample, listB: sampleB, view: "summary" },
      { input: sample, listB: sampleB, view: "only-a" },
    ],
    related: ["id-duplicate-finder", "id-list-merger", "uuid-comparison"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const key = keyOf(o);
      const a = listOf(o, text);
      const b = listOf(o, o.str("listB", "", false, null, LIMITS.maxChars) ?? "");
      const uniq = (l: string[]) => [...new Map(l.map((s) => [key(s), s]))].map(([k, v]) => ({ k, v }));
      const ua = uniq(a);
      const ub = uniq(b);
      const ka = new Set(ua.map((x) => x.k));
      const kb = new Set(ub.map((x) => x.k));
      const onlyA = ua.filter((x) => !kb.has(x.k)).map((x) => x.v);
      const onlyB = ub.filter((x) => !ka.has(x.k)).map((x) => x.v);
      const common = ua.filter((x) => kb.has(x.k)).map((x) => x.v);
      const view = o.choice("view", ["summary", "only-a", "only-b", "common", "union", "symmetric-difference"] as const, "summary");
      if (view === "summary") {
        const show = (l: string[]) => l.slice(0, 100);
        return {
          linesA: a.length,
          linesB: b.length,
          uniqueA: ua.length,
          uniqueB: ub.length,
          onlyInA: onlyA.length,
          onlyInB: onlyB.length,
          common: common.length,
          union: ua.length + onlyB.length,
          identical: onlyA.length === 0 && onlyB.length === 0,
          previewOnlyInA: show(onlyA),
          previewOnlyInB: show(onlyB),
          previewCommon: show(common),
          note: "Only the two pasted lists are compared; the preview shows the first 100 of each part, pick a view for the full list.",
        };
      }
      const pick = {
        "only-a": onlyA,
        "only-b": onlyB,
        common,
        union: [...ua.map((x) => x.v), ...onlyB],
        "symmetric-difference": [...onlyA, ...onlyB],
      }[view];
      return out(pick.join("\n"), "ids.txt", { view, count: pick.length });
    },
  }),
  "id-duplicate-finder": defineTool({
    nameKh: "ឧបករណ៍រកលេខសម្គាល់ស្ទួន",
    overview: [
      "Finds values that appear more than once in a list, with how many times and on which lines.",
      "រកតម្លៃដែលលេចឡើងលើសពីមួយដងក្នុងបញ្ជី ជាមួយចំនួនដង និងបន្ទាត់ដែលវាលេចឡើង។",
    ],
    use: [
      "you suspect a repeated key in an import file, a log or a generated batch.",
      "អ្នកសង្ស័យថាមានគន្លឹះស្ទួនក្នុងឯកសារនាំចូល កំណត់ហេតុ ឬបណ្តុំដែលបានបង្កើត។",
    ],
    limit: [DUP_NOTE, "ពិនិត្យតែបញ្ជីដែលបានបិទភ្ជាប់ប៉ុណ្ណោះ៖ តម្លៃដែលមានកន្លែងផ្សេង (តារាងផ្សេង ការដំណើរការផ្សេង) មើលមិនឃើញទេ។"],
    input: true,
    options: [
      inputOpt(),
      csOpt,
      trimOpt,
      opt("minCount", "number", ["Smallest number of occurrences reported as a duplicate.", "ចំនួនលេចឡើងតូចបំផុតដែលរាយការណ៍ជាស្ទួន។"], {
        default: 2,
        min: 2,
        max: 100000,
      }),
    ],
    samples: [{ input: sample }, { input: `${sample}\n5DF41881-3AED-3515-88A7-2F4A814CF09E`, caseSensitive: false }],
    related: ["id-duplicate-remover", "id-collision-analyzer", "uuid-duplicate-finder"],
    refs: ["birthday"],
    run: (o, text) => {
      const key = keyOf(o);
      const min = o.int("minCount", 2, 2, 100_000);
      const list = listOf(o, text);
      const seen = new Map<string, { value: string; lines: number[] }>();
      list.forEach((s, i) => {
        const e = seen.get(key(s));
        if (e) e.lines.push(i + 1);
        else seen.set(key(s), { value: s, lines: [i + 1] });
      });
      const dups = [...seen.values()].filter((e) => e.lines.length >= min);
      return {
        total: list.length,
        unique: seen.size,
        duplicateValues: dups.length,
        extraOccurrences: dups.reduce((n, e) => n + e.lines.length - 1, 0),
        duplicates: dups.map((e) => ({ value: e.value, count: e.lines.length, lines: e.lines.slice(0, 10) })),
        note: DUP_NOTE,
      };
    },
  }),
  "id-duplicate-remover": defineTool({
    nameKh: "ឧបករណ៍លុបលេខសម្គាល់ស្ទួន",
    overview: [
      "Removes repeated values from a list, keeping the first occurrence of each and the original order.",
      "លុបតម្លៃដដែលៗចេញពីបញ្ជី ដោយរក្សាការលេចឡើងដំបូងនៃតម្លៃនីមួយៗ និងលំដាប់ដើម។",
    ],
    use: [
      "you must load a list into a table with a unique key, or merge exports that overlap.",
      "អ្នកត្រូវផ្ទុកបញ្ជីចូលតារាងដែលមានគន្លឹះមិនស្ទួន ឬបញ្ចូលការនាំចេញដែលត្រួតគ្នា។",
    ],
    limit: [DUP_NOTE, "ពិនិត្យតែបញ្ជីដែលបានបិទភ្ជាប់ប៉ុណ្ណោះ៖ តម្លៃដែលមានកន្លែងផ្សេងមើលមិនឃើញទេ។ ការដកស្ទួនមិនធានាថាតម្លៃមិនស្ទួនជាមួយប្រព័ន្ធផ្សេងទេ។"],
    input: true,
    options: [inputOpt(), csOpt, trimOpt],
    samples: [{ input: sample }, { input: `${sample}\n5DF41881-3AED-3515-88A7-2F4A814CF09E`, caseSensitive: false }],
    related: ["id-duplicate-finder", "id-list-sorter", "uuid-duplicate-remover"],
    refs: ["birthday"],
    run: (o, text) => {
      const key = keyOf(o);
      const list = listOf(o, text);
      const seen = new Set<string>();
      const res = list.filter((s) => {
        const k = key(s);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      return out(res.join("\n"), "ids.txt", { input: list.length, kept: res.length, removed: list.length - res.length });
    },
  }),
  "id-list-sorter": defineTool({
    nameKh: "ឧបករណ៍តម្រៀបបញ្ជីលេខសម្គាល់",
    overview: [
      "Sorts a list lexicographically, naturally (numbers by value), by length or by the creation time embedded in the ID, optionally reversed.",
      "តម្រៀបបញ្ជីតាមអក្សរ តាមធម្មជាតិ (លេខតាមតម្លៃ) តាមប្រវែង ឬតាមពេលបង្កើតដែលបង្កប់ក្នុងលេខសម្គាល់ ដោយអាចបញ្ច្រាស។",
    ],
    use: [
      "you want to check whether time-sortable IDs really sort by creation order, or to order a list for a diff.",
      "អ្នកចង់ពិនិត្យថាតើលេខសម្គាល់តម្រៀបតាមពេលវេលាតម្រៀបតាមលំដាប់បង្កើតពិតឬអត់ ឬរៀបបញ្ជីសម្រាប់ប្រៀបធៀប។",
    ],
    limit: [
      "Timestamp sorting works only for kinds that embed a time (UUID v1/v6/v7, ULID, KSUID, ObjectId, Snowflake ...); lines without one go last. An embedded time is a claim inside the value, not proof of when it was made.",
      "ការតម្រៀបតាមពេលវេលាដំណើរការសម្រាប់តែប្រភេទដែលបង្កប់ពេលវេលា (UUID v1/v6/v7, ULID, KSUID, ObjectId, Snowflake ...); បន្ទាត់ដែលគ្មានពេលវេលាទៅចុងក្រោយ។ ពេលវេលាបង្កប់គ្រាន់តែជាការអះអាងក្នុងតម្លៃ មិនមែនភស្តុតាងនៃពេលបង្កើតទេ។",
    ],
    input: true,
    options: [
      inputOpt(),
      selD("order", ["lexicographic", "natural", "length", "timestamp"], "lexicographic", [
        "How to compare two values.",
        "របៀបប្រៀបធៀបតម្លៃពីរ។",
      ]),
      kindOpt("kind", "auto", ["auto"]),
      opt("reverse", "boolean", ["Reverse the final order.", "បញ្ច្រាសលំដាប់ចុងក្រោយ។"], { default: false }),
      csOpt,
      trimOpt,
    ],
    samples: [
      { input: "id10\nid9\nid100\nid1", order: "natural" },
      {
        input: "0192e4a0-7b6c-7d3e-8f10-23456789abcd\n0192e49f-0000-7000-8000-000000000000\n0192e4a1-0000-7000-8000-000000000000",
        order: "timestamp",
        kind: "uuid-v7",
        reverse: true,
      },
    ],
    related: ["id-list-randomizer", "uuid-sorter", "id-duplicate-remover"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const order = o.choice("order", ["lexicographic", "natural", "length", "timestamp"] as const, "lexicographic");
      const cs = o.bool("caseSensitive", true);
      const list = listOf(o, text);
      const kindKey = o.str("kind", "auto") ?? "auto";
      let sorted: string[];
      let withoutTimestamp = 0;
      if (order === "timestamp") {
        const fixed = kindKey === "auto" ? null : getKind(kindKey);
        const rows = list.map((s) => ({
          s,
          t: fixed
            ? timestampOf(fixed, s)
            : (detectKinds(s)
                .map((k) => timestampOf(k, s))
                .find((t) => t !== null) ?? null),
        }));
        withoutTimestamp = rows.filter((r) => r.t === null).length;
        rows.sort((a, b) => (a.t === null ? 1 : b.t === null ? -1 : a.t - b.t));
        sorted = rows.map((r) => r.s);
        if (o.bool("reverse", false))
          sorted = [...rows.filter((r) => r.t !== null).reverse(), ...rows.filter((r) => r.t === null)].map((r) => r.s);
        return out(sorted.join("\n"), "ids.txt", { order, count: sorted.length, withoutTimestamp });
      }
      const norm = (s: string) => (cs ? s : s.toLowerCase());
      const collator = naturalCollator(cs);
      const cmp =
        order === "natural"
          ? (a: string, b: string) => collator.compare(a, b)
          : order === "length"
            ? (a: string, b: string) => a.length - b.length || (norm(a) < norm(b) ? -1 : norm(a) > norm(b) ? 1 : 0)
            : (a: string, b: string) => (norm(a) < norm(b) ? -1 : norm(a) > norm(b) ? 1 : 0);
      sorted = [...list].sort(cmp);
      if (o.bool("reverse", false)) sorted.reverse();
      return out(sorted.join("\n"), "ids.txt", { order, count: sorted.length });
    },
  }),
  "id-list-randomizer": defineTool({
    nameKh: "ឧបករណ៍លាយបញ្ជីលេខសម្គាល់",
    overview: [
      "Shuffles a list with an unbiased Fisher-Yates shuffle driven by secure random numbers, optionally keeping only the first N.",
      "លាយបញ្ជីដោយ Fisher-Yates ដែលមិនលម្អៀង ដោយប្រើលេខចៃដន្យសុវត្ថិភាព ហើយអាចរក្សាតែ N ដំបូង។",
    ],
    use: [
      "you need a random order or a random sample of a list for tests, audits or fair draws.",
      "អ្នកត្រូវការលំដាប់ចៃដន្យ ឬគំរូចៃដន្យនៃបញ្ជីសម្រាប់តេស្ត សវនកម្ម ឬការចាប់ឆ្នោតយុត្តិធម៌។",
    ],
    limit: [
      "Every permutation is equally likely, but the result is only as good as the browser random source and is not reproducible. Do not use it for gambling or security decisions.",
      "ការផ្លាស់ប្តូរទីតាំងទាំងអស់មានលទ្ធភាពស្មើគ្នា ប៉ុន្តែលទ្ធផលល្អត្រឹមប្រភពចៃដន្យរបស់កម្មវិធីរុករក ហើយមិនអាចបង្កើតឡើងវិញបានទេ។ កុំប្រើសម្រាប់ល្បែងស៊ីសង ឬការសម្រេចចិត្តសុវត្ថិភាព។",
    ],
    input: true,
    options: [
      inputOpt(),
      opt("take", "number", ["Keep only this many values after shuffling (0 keeps all).", "រក្សាតែចំនួនតម្លៃនេះបន្ទាប់ពីលាយ (០ រក្សាទាំងអស់)។"], {
        default: 0,
        min: 0,
        max: LIMITS.maxItems,
      }),
      trimOpt,
    ],
    samples: [{ input: sample }, { input: sample, take: 2 }],
    related: ["id-list-sorter", "id-list-splitter", "bulk-id-generator"],
    refs: ["webcrypto"],
    volatile: true,
    run: (o, text) => {
      const a = listOf(o, text);
      for (let i = a.length - 1; i > 0; i -= 1) {
        const j = randomInt(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
      }
      const take = o.int("take", 0, 0, LIMITS.maxItems);
      const res = take > 0 ? a.slice(0, take) : a;
      return out(res.join("\n"), "ids.txt", { input: a.length, output: res.length });
    },
  }),
  "id-list-merger": defineTool({
    nameKh: "ឧបករណ៍បញ្ចូលបញ្ជីលេខសម្គាល់",
    overview: [
      "Merges several lists pasted one after another and separated by a delimiter line: concatenate, union, intersection or the values only in the first list.",
      "បញ្ចូលបញ្ជីច្រើនដែលបិទភ្ជាប់បន្តគ្នា ហើយខណ្ឌដោយបន្ទាត់កំណត់៖ ភ្ជាប់ បង្រួបបង្រួម ចំនុចប្រសព្វ ឬតម្លៃដែលមានតែក្នុងបញ្ជីទីមួយ។",
    ],
    use: [
      "you collect identifiers from several sources and need one combined or common list.",
      "អ្នកប្រមូលលេខសម្គាល់ពីប្រភពច្រើន ហើយត្រូវការបញ្ជីរួមបញ្ចូល ឬបញ្ជីរួមគ្នាតែមួយ។",
    ],
    limit: [
      "The delimiter must be a whole line of its own, so it cannot also appear as an ID. Only pasted lists are combined; nothing is looked up elsewhere.",
      "ខណ្ឌត្រូវតែជាបន្ទាត់ទាំងមូលតែឯង ដូច្នេះវាមិនអាចជាលេខសម្គាល់ក្នុងពេលតែមួយទេ។ បញ្ចូលតែបញ្ជីដែលបិទភ្ជាប់ មិនរកមើលកន្លែងផ្សេងទេ។",
    ],
    input: true,
    options: [
      inputOpt(),
      opt("delimiter", "text", ["A line that separates the lists, for example ---.", "បន្ទាត់ដែលខណ្ឌបញ្ជី ឧទាហរណ៍ ---។"], { default: "---" }),
      selD("mode", ["concatenate", "union", "intersection", "only-first"], "union", ["How to combine the lists.", "របៀបបញ្ចូលបញ្ជី។"]),
      csOpt,
      trimOpt,
    ],
    samples: [
      { input: `${sampleB}\n---\n${sample}`, mode: "union" },
      { input: `${sampleB}\n---\n${sample}`, mode: "intersection" },
    ],
    related: ["bulk-id-comparison", "id-duplicate-remover", "id-list-splitter"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const delimiter = (o.str("delimiter", "---", false, null, 100) ?? "---").trim();
      if (delimiter === "") fail("valueRequired", { name: "delimiter" });
      const mode = o.choice("mode", ["concatenate", "union", "intersection", "only-first"] as const, "union");
      const key = keyOf(o);
      const lists: string[][] = [[]];
      for (const s of listOf(o, text)) {
        if (s.trim() === delimiter) lists.push([]);
        else lists[lists.length - 1].push(s);
      }
      const sets = lists.map((l) => new Set(l.map(key)));
      const seen = new Set<string>();
      const first = (s: string) => (seen.has(key(s)) ? false : (seen.add(key(s)), true));
      let res: string[];
      if (mode === "concatenate") res = lists.flat();
      else if (mode === "union") res = lists.flat().filter(first);
      else if (mode === "intersection") res = lists[0].filter((s) => sets.every((x) => x.has(key(s)))).filter(first);
      else res = lists[0].filter((s) => sets.slice(1).every((x) => !x.has(key(s)))).filter(first);
      return out(res.join("\n"), "ids.txt", { lists: lists.length, mode, count: res.length });
    },
  }),
  "id-list-splitter": defineTool({
    nameKh: "ឧបករណ៍បំបែកបញ្ជីលេខសម្គាល់",
    overview: [
      "Splits a list into chunks of a fixed size or into a number of nearly equal parts, with a label above every part.",
      "បំបែកបញ្ជីជាដុំទំហំថេរ ឬជាចំនួនផ្នែកស្ទើរស្មើគ្នា ដោយមានស្លាកលើផ្នែកនីមួយៗ។",
    ],
    use: [
      "an API or import tool accepts only a limited number of IDs per call, or you want to share work between people.",
      "API ឬឧបករណ៍នាំចូលទទួលលេខសម្គាល់មានកំណត់ក្នុងមួយដង ឬអ្នកចង់ចែករំលែកការងារ។",
    ],
    limit: [
      "Order inside each part follows the input. At most 10,000 parts are produced; the labels are comment-style lines starting with #, remove them with the labels option before importing.",
      "លំដាប់ក្នុងផ្នែកនីមួយៗតាមការបញ្ចូល។ បង្កើតផ្នែកអតិបរមា ១០,០០០ ស្លាកជាបន្ទាត់ចាប់ផ្តើមដោយ # សូមបិទស្លាកមុនពេលនាំចូល។",
    ],
    input: true,
    options: [
      inputOpt(),
      selD("by", ["size", "parts"], "size", ["Split by a fixed chunk size or into a number of parts.", "បំបែកតាមទំហំដុំថេរ ឬជាចំនួនផ្នែក។"]),
      opt("value", "number", ["Items per part (by size) or number of parts (by parts).", "ចំនួនធាតុក្នុងមួយផ្នែក (តាមទំហំ) ឬចំនួនផ្នែក (តាមផ្នែក)។"], {
        default: 100,
        min: 1,
        max: LIMITS.maxItems,
        required: true,
      }),
      opt("labels", "boolean", ["Write a # label line above every part.", "សរសេរបន្ទាត់ស្លាក # លើផ្នែកនីមួយៗ។"], { default: true }),
      trimOpt,
    ],
    samples: [
      { input: `${sample}\n${sampleB}`, by: "size", value: 2 },
      { input: `${sample}\n${sampleB}`, by: "parts", value: 2, labels: false },
    ],
    related: ["id-list-merger", "id-list-filter", "id-list-to-csv"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const list = listOf(o, text);
      const by = o.choice("by", ["size", "parts"] as const, "size");
      const value = o.int("value", 100, 1, LIMITS.maxItems);
      const parts = by === "size" ? Math.ceil(list.length / value) : Math.min(value, list.length);
      if (parts > 10_000) fail("invalidRange");
      const sizes =
        by === "size" ? Array.from({ length: parts }, (_, i) => Math.min(value, list.length - i * value)) : evenSizes(list.length, parts);
      const labels = o.bool("labels", true);
      let at = 0;
      const blocks = sizes.map((n, i) => {
        const chunk = list.slice(at, at + n);
        at += n;
        return `${labels ? (khActive() ? `# ផ្នែកទី ${i + 1} ក្នុងចំណោម ${parts} (${n} ធាតុ)\n` : `# Part ${i + 1} of ${parts} (${n} items)\n`) : ""}${chunk.join("\n")}`;
      });
      return out(blocks.join("\n\n"), "ids-parts.txt", { parts, total: list.length });
    },
  }),
  "id-list-filter": defineTool({
    nameKh: "ឧបករណ៍ត្រងបញ្ជីលេខសម្គាល់",
    overview: [
      "Keeps (or drops) the lines that match a rule: length range, prefix, suffix, substring, a safe regular expression or a registered ID kind.",
      "រក្សា (ឬលុប) បន្ទាត់ដែលត្រូវនឹងច្បាប់មួយ៖ ជួរប្រវែង បុព្វបទ បច្ច័យ ពាក្យក្នុង កន្សោមធម្មតាសុវត្ថិភាព ឬប្រភេទលេខសម្គាល់។",
    ],
    use: [
      "you need only the valid UUIDs, only one prefix such as user_, or to drop test rows from a mixed list.",
      "អ្នកត្រូវការតែ UUID ត្រឹមត្រូវ មួយបុព្វបទដូចជា user_ ឬលុបជួរតេស្តពីបញ្ជីលាយ។",
    ],
    limit: [
      "Regular expressions run without a time limit in a browser, so patterns longer than 200 characters, back-references and nested repetition such as (a+)+ or (a|aa)* are refused. This guard is a heuristic: use simple patterns.",
      "កន្សោមធម្មតាដំណើរការដោយគ្មានដែនកំណត់ពេលក្នុងកម្មវិធីរុករក ដូច្នេះគំរូវែងជាង ២០០ តួ back-reference និងការធ្វើម្តងទៀតជាន់គ្នាដូចជា (a+)+ ឬ (a|aa)* ត្រូវបានបដិសេធ។ ការការពារនេះជា heuristic សូមប្រើគំរូសាមញ្ញ។",
    ],
    input: true,
    options: [
      inputOpt(),
      selD("by", FILTER_BY, "length", ["The rule to filter by.", "ច្បាប់សម្រាប់ត្រង។"]),
      opt(
        "value",
        "text",
        ["The prefix, suffix, substring or pattern (not used by length and kind).", "បុព្វបទ បច្ច័យ ពាក្យក្នុង ឬគំរូ (មិនប្រើដោយ length និង kind)។"],
        { default: "" },
      ),
      opt("minLength", "number", ["Shortest accepted length (used by length).", "ប្រវែងខ្លីបំផុតដែលទទួលយក (ប្រើដោយ length)។"], {
        default: 0,
        min: 0,
        max: LIMITS.maxLine,
      }),
      opt("maxLength", "number", ["Longest accepted length (used by length).", "ប្រវែងវែងបំផុតដែលទទួលយក (ប្រើដោយ length)។"], {
        default: LIMITS.maxLine,
        min: 0,
        max: LIMITS.maxLine,
      }),
      kindOpt("kind", "uuid"),
      opt("invert", "boolean", ["Keep the lines that do not match instead.", "រក្សាបន្ទាត់ដែលមិនត្រូវគ្នាជំនួសវិញ។"], { default: false }),
      csOpt,
      trimOpt,
    ],
    samples: [
      { input: `${sample}\nuser_123\nUSER_9`, by: "prefix", value: "user_", caseSensitive: false },
      { input: `${sample}\nuser_123`, by: "kind", kind: "uuid", invert: true },
    ],
    related: ["id-prefix-remover", "id-pattern-extractor", "bulk-id-validator"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const by = o.choice("by", FILTER_BY, "length");
      const cs = o.bool("caseSensitive", true);
      const value = o.str("value", "", false, null, 1000) ?? "";
      const need = () => (value === "" ? fail("valueRequired", { name: "value" }) : cs ? value : value.toLowerCase());
      const norm = (s: string) => (cs ? s : s.toLowerCase());
      let test: (s: string) => boolean;
      if (by === "length") {
        const lo = o.int("minLength", 0, 0, LIMITS.maxLine);
        const hi = o.int("maxLength", LIMITS.maxLine, 0, LIMITS.maxLine);
        if (lo > hi) fail("invalidRange");
        test = (s) => s.length >= lo && s.length <= hi;
      } else if (by === "prefix") {
        const v = need();
        test = (s) => norm(s).startsWith(v);
      } else if (by === "suffix") {
        const v = need();
        test = (s) => norm(s).endsWith(v);
      } else if (by === "contains") {
        const v = need();
        test = (s) => norm(s).includes(v);
      } else if (by === "regex") {
        need();
        const re = safeRegex(value, !cs);
        test = (s) => re.test(s);
      } else {
        const kind = getKind(o.str("kind", "uuid") ?? "uuid");
        test = (s) => validates(kind, s);
      }
      const invert = o.bool("invert", false);
      const list = listOf(o, text);
      const res = list.filter((s) => test(s) !== invert);
      return out(res.join("\n"), "ids.txt", { input: list.length, kept: res.length, dropped: list.length - res.length });
    },
  }),
  "id-prefix-remover": defineTool({
    nameKh: "ឧបករណ៍លុបបុព្វបទលេខសម្គាល់",
    overview: ["Removes a prefix such as user_ or urn:uuid: from the start of every line.", "លុបបុព្វបទដូចជា user_ ឬ urn:uuid: ពីដើមបន្ទាត់នីមួយៗ។"],
    use: [
      "you strip type tags, namespaces or URN markers from identifiers before storing or comparing them.",
      "អ្នកដកស្លាកប្រភេទ namespace ឬសញ្ញា URN ចេញពីលេខសម្គាល់មុនរក្សាទុក ឬប្រៀបធៀប។",
    ],
    limit: [
      "Removes the prefix text literally, once per line. A line that is only the prefix becomes empty and is dropped. Check that the rest is still a valid ID with the validator.",
      "លុបអត្ថបទបុព្វបទតាមអក្សរ មួយដងក្នុងមួយបន្ទាត់។ បន្ទាត់ដែលមានតែបុព្វបទក្លាយជាទទេ ហើយត្រូវបានលុប។ ពិនិត្យថាផ្នែកដែលនៅសល់នៅតែជាលេខសម្គាល់ត្រឹមត្រូវដោយប្រើឧបករណ៍ផ្ទៀងផ្ទាត់។",
    ],
    input: true,
    options: [
      inputOpt(),
      opt("prefix", "text", ["The prefix to remove.", "បុព្វបទដែលត្រូវលុប។"], { required: true, default: "urn:uuid:" }),
      opt("dropUnmatched", "boolean", ["Drop the lines that do not start with the prefix.", "លុបបន្ទាត់ដែលមិនចាប់ផ្តើមដោយបុព្វបទ។"], {
        default: false,
      }),
      csOpt,
      trimOpt,
    ],
    samples: [
      {
        input: "urn:uuid:5df41881-3aed-3515-88a7-2f4a814cf09e\nURN:UUID:2ed6657d-e927-568b-95e1-2665a8aea6a2",
        prefix: "urn:uuid:",
        caseSensitive: false,
      },
      { input: "user_1\nuser_2\norder_3", prefix: "user_", dropUnmatched: true },
    ],
    related: ["id-suffix-remover", "uuid-to-urn", "id-list-filter"],
    refs: ["rfc9562"],
    run: stripper("prefix"),
  }),
  "id-suffix-remover": defineTool({
    nameKh: "ឧបករណ៍លុបបច្ច័យលេខសម្គាល់",
    overview: ["Removes a suffix such as -test or .json from the end of every line.", "លុបបច្ច័យដូចជា -test ឬ .json ពីចុងបន្ទាត់នីមួយៗ។"],
    use: [
      "you strip environment tags, file extensions or check characters appended to identifiers.",
      "អ្នកដកស្លាកបរិស្ថាន កន្ទុយឯកសារ ឬតួអក្សរត្រួតពិនិត្យដែលបានបន្ថែមលើលេខសម្គាល់។",
    ],
    limit: [
      "Removes the suffix text literally, once per line. A line that is only the suffix becomes empty and is dropped. Check that the rest is still a valid ID with the validator.",
      "លុបអត្ថបទបច្ច័យតាមអក្សរ មួយដងក្នុងមួយបន្ទាត់។ បន្ទាត់ដែលមានតែបច្ច័យក្លាយជាទទេ ហើយត្រូវបានលុប។ ពិនិត្យថាផ្នែកដែលនៅសល់នៅតែជាលេខសម្គាល់ត្រឹមត្រូវដោយប្រើឧបករណ៍ផ្ទៀងផ្ទាត់។",
    ],
    input: true,
    options: [
      inputOpt(),
      opt("suffix", "text", ["The suffix to remove.", "បច្ច័យដែលត្រូវលុប។"], { required: true, default: ".json" }),
      opt("dropUnmatched", "boolean", ["Drop the lines that do not end with the suffix.", "លុបបន្ទាត់ដែលមិនបញ្ចប់ដោយបច្ច័យ។"], { default: false }),
      csOpt,
      trimOpt,
    ],
    samples: [
      {
        input: "5df41881-3aed-3515-88a7-2f4a814cf09e.json\n2ed6657d-e927-568b-95e1-2665a8aea6a2.JSON",
        suffix: ".json",
        caseSensitive: false,
      },
      { input: "a-test\nb-test\nc", suffix: "-test", dropUnmatched: true },
    ],
    related: ["id-prefix-remover", "id-list-filter", "bulk-id-converter"],
    refs: ["rfc9562"],
    run: stripper("suffix"),
  }),
};

export const bulkTools: Record<string, IdTool> = { ...listTools, ...bulkAnalysisTools, ...bulkExportTools };
