import { notice } from "./notice";
/* Testing & Edge Case Data Generators: boundary values, invalid and malformed inputs, Unicode and Khmer samples, size limits and inert validation payloads. */
import { emit, fail, makeRows, startRun, sel, text, type DgOption, type Run } from "../core/spec";
import type { Row } from "../core/format";
import { records, type Body, type RecCfg } from "./build";

const n = (name: string, def: number, min = -1e15, max = 1e15): DgOption => ({ name, type: "number", default: def, min, max });
const rec = (c: RecCfg): Body => records(c);

/** A fixed catalogue of cases. `build` may depend on options; output is a table. */
function cases(c: {
  what: [string, string];
  related: string[];
  name: string;
  extra?: DgOption[];
  build: (run: Run) => Row[];
  sample?: Record<string, string | number | boolean>;
  sample2?: Record<string, string | number | boolean>;
  refs?: string[];
}): Body {
  return {
    options: [
      { name: "seed", type: "text", default: "" },
      n("limit", 0, 0, 5000),
      sel("format", ["json", "jsonl", "csv", "tsv", "markdown", "html", "yaml", "xml"], "json"),
      ...(c.extra ?? []),
    ],
    samples: [
      { seed: "demo", limit: 5, format: "json", ...c.sample },
      { seed: "second", limit: 6, format: "csv", ...(c.sample2 ?? c.sample) },
    ],
    related: c.related,
    refs: c.refs ?? ["unicode"],
    what: c.what,
    run: async (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      let rows = c.build(run);
      const lim = o.int("limit", 0, 0, 5000);
      if (lim > 0) rows = rows.slice(0, lim);
      return emit(rows, run, c.name);
    },
  };
}
const esc = (v: string) => v;
const withReason = (list: [string, string][], key = "value"): Row[] =>
  list.map(([v, why]) => ({ [key]: v, reason: why, expected: "reject" }));

export const testingTools: Record<string, Body> = {
  "unit-test-data-generator": rec({
    fields: "id:seq(1),name:fullName,email,age:int(18;65),active:boolean",
    count: 5,
    what: ["small unit-test fixtures", "ទិន្នន័យតេស្តឯកតាតូចៗ"],
    related: ["integration-test-data-generator", "positive-test-data-generator", "junit-test-data-generator"],
    name: "unit-test",
  }),
  "integration-test-data-generator": {
    options: [
      n("customers", 5, 1, 2000),
      n("ordersPerCustomer", 2, 0, 50),
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
    ],
    samples: [
      { customers: 3, ordersPerCustomer: 2, seed: "demo" },
      { customers: 2, ordersPerCustomer: 3, seed: "khmer", locale: "kh" },
    ],
    related: ["unit-test-data-generator", "multi-table-dataset-generator", "relationship-based-data-generator"],
    refs: ["faker"],
    what: ["linked records for integration tests", "កំណត់ត្រាភ្ជាប់គ្នាសម្រាប់តេស្តរួមបញ្ចូល"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const customers = makeRows({ ...run, count: o.int("customers", 5, 1, 2000) }, "id:seq(1),name:fullName,email");
      const orders: Row[] = [];
      for (const c of customers)
        makeRows(
          { ...run, count: o.int("ordersPerCustomer", 2, 0, 50), rng: run.rng.fork(`o${c.id}`) },
          "product,total:price,date:pastDate(120)",
        ).forEach((r) => orders.push({ id: orders.length + 1, customerId: c.id, ...r }));
      return text(
        JSON.stringify({ customers, orders }, null, 2),
        "integration.json",
        { seed: run.seed, customers: customers.length, orders: orders.length },
        "application/json",
      );
    },
  },
  "regression-test-data-generator": rec({
    fields: "id:seq(1),name:fullName,email,amount:price,created:pastDate(365)",
    count: 10,
    what: ["frozen regression fixtures (pin the seed)", "ទិន្នន័យតេស្តតំរែតំរង់ដែលចាក់សោ (ចាក់សោគ្រាប់ពូជ)"],
    related: ["reproducible-dataset-generator", "unit-test-data-generator", "positive-test-data-generator"],
    name: "regression",
    refs: ["random"],
    samples: [
      { count: 5, seed: "regression-v1", fields: "id:seq(1),name:fullName,email,amount:price,created:pastDate(365)" },
      { count: 5, seed: "regression-v2", locale: "kh", fields: "id:seq(1),name:fullName,city" },
    ],
  }),
  "boundary-value-generator": {
    options: [
      sel("kind", ["integer", "decimal", "string-length", "date"], "integer"),
      n("min", 1),
      n("max", 100),
      n("step", 1, 0.0000001),
      sel("format", ["json", "csv", "markdown", "lines"], "json"),
    ],
    samples: [
      { kind: "integer", min: 1, max: 100, step: 1, format: "json" },
      { kind: "string-length", min: 3, max: 20, step: 1, format: "csv" },
    ],
    related: ["maximum-length-string-generator", "minimum-length-string-generator", "numeric-overflow-test-data-generator"],
    refs: ["unicode"],
    what: ["boundary-value analysis cases", "ករណីវិភាគតម្លៃព្រំដែន"],
    run: async (o) => {
      const [lo, hi, st] = [o.num("min", 1), o.num("max", 100), o.num("step", 1, 0.0000001)];
      if (lo > hi) fail("rangeOrder", { min: lo, max: hi });
      const run = startRun(o, { count: 1, format: "json" });
      const kind = o.str("kind", "integer");
      const mid = Math.round((lo + hi) / 2 / st) * st;
      const pts: [string, number, boolean][] = [
        ["below min", lo - st, false],
        ["min", lo, true],
        ["min + 1 step", lo + st, true],
        ["nominal", mid, true],
        ["max - 1 step", hi - st, true],
        ["max", hi, true],
        ["above max", hi + st, false],
      ];
      const rows: Row[] = pts.map(([label, v, valid]) => {
        const val =
          kind === "decimal"
            ? +v.toFixed(6)
            : kind === "string-length"
              ? "a".repeat(Math.max(0, Math.round(v)))
              : kind === "date"
                ? new Date(Date.UTC(2026, 0, 1) + v * 86400000).toISOString().slice(0, 10)
                : Math.round(v);
        return {
          case: label,
          value: val,
          ...(kind === "string-length" ? { length: Math.max(0, Math.round(v)) } : {}),
          expected: valid ? "accept" : "reject",
        };
      });
      if (run.format === "lines") return text(rows.map((r) => String(r.value)).join("\n"), "boundary.txt", { cases: rows.length });
      return emit(rows, run, "boundary");
    },
  },
  "positive-test-data-generator": rec({
    fields: "id:seq(1),name:fullName,email,phone,age:int(18;65),country",
    count: 10,
    what: ["valid records that must be accepted", "កំណត់ត្រាត្រឹមត្រូវដែលត្រូវតែទទួលយក"],
    related: ["negative-test-data-generator", "unit-test-data-generator", "input-validation-test-dataset-generator"],
    name: "positive",
    post: (rows) => rows.map((r) => ({ ...r, expected: "accept" })),
  }),
  "negative-test-data-generator": rec({
    fields: "id:seq(1),name:fullName,email,phone,age:int(18;65)",
    count: 12,
    what: ["records with one deliberate defect and its reason", "កំណត់ត្រាមានកំហុសចេតនាមួយ និងមូលហេតុ"],
    related: ["positive-test-data-generator", "invalid-data-generator", "missing-field-generator"],
    name: "negative",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = run.rng.fork(`ng${i}`);
        const defects: [string, () => Row][] = [
          ["empty name", () => ({ ...r, name: "" })],
          ["email without @", () => ({ ...r, email: String(r.email).replace("@", "") })],
          ["negative age", () => ({ ...r, age: -Math.abs(Number(r.age)) })],
          ["age is text", () => ({ ...r, age: "abc" })],
          ["phone has letters", () => ({ ...r, phone: "12ab34cd" })],
          ["name too long", () => ({ ...r, name: "x".repeat(300) })],
          [
            "missing email",
            () => {
              const { email: _e, ...rest } = r;
              void _e;
              return rest;
            },
          ],
        ];
        const [why, f] = x.pick(defects);
        return { ...f(), defect: why, expected: "reject" };
      }),
  }),
  "invalid-data-generator": cases({
    what: ["invalid values grouped by type", "តម្លៃមិនត្រឹមត្រូវដាក់ជាក្រុមតាមប្រភេទ"],
    related: ["negative-test-data-generator", "data-type-mismatch-generator", "input-validation-test-dataset-generator"],
    name: "invalid",
    build: () =>
      withReason(
        [
          ["", "empty string"],
          ["   ", "only spaces"],
          ["null", "literal null text"],
          ["undefined", "literal undefined text"],
          ["NaN", "not a number"],
          ["-1", "negative where positive expected"],
          ["1e999", "numeric overflow"],
          ["2026-13-45", "impossible date"],
          ["not-an-email", "bad email"],
          ["+++", "bad phone"],
          ["{", "unterminated JSON"],
          ["<a", "unterminated XML"],
          ["\u0000", "NUL character"],
          ["a".repeat(70000), "70000 characters long"],
        ].map(([v, w]) => [esc(v as string), w] as [string, string]),
      ),
  }),
  "empty-value-generator": cases({
    what: ["empty and blank values", "តម្លៃទទេ និងទទេស្អាត"],
    related: ["null-value-generator", "missing-field-generator", "whitespace-test-data-generator"],
    name: "empty",
    build: () =>
      [
        { label: "empty string", value: "" },
        { label: "single space", value: " " },
        { label: "tab", value: "\t" },
        { label: "newline", value: "\n" },
        { label: "non-breaking space", value: "\u00a0" },
        { label: "zero-width space", value: "\u200b" },
        { label: "zero", value: 0 },
        { label: "empty array", value: "[]" },
        { label: "empty object", value: "{}" },
        { label: "text null", value: "null" },
        { label: "text undefined", value: "undefined" },
        { label: "text empty", value: "empty" },
      ],
  }),
  "null-value-generator": rec({
    fields: "id:seq(1),name:fullName,email,phone,city",
    extra: [n("nullPercent", 30, 0, 100)],
    what: ["records with random null values", "កំណត់ត្រាមានតម្លៃ null ចៃដន្យ"],
    related: ["missing-field-generator", "empty-value-generator", "database-null-value-generator"],
    name: "nulls",
    post: (rows, run) =>
      rows.map((r, i) =>
        Object.fromEntries(
          Object.entries(r).map(([k, v]) => [
            k,
            k !== "id" && run.rng.fork(`${k}${i}`).bool(run.o.num("nullPercent", 30, 0, 100) / 100) ? null : v,
          ]),
        ),
      ),
  }),
  "duplicate-data-generator": rec({
    fields: "id:seq(1),name:fullName,email,city",
    extra: [n("duplicatePercent", 20, 0, 100)],
    what: ["records with duplicates (exact and near)", "កំណត់ត្រាមានស្ទួន (ដូចគ្នា និងស្រដៀង)"],
    related: ["dataset-duplicate-checker", "unique-value-generator", "database-unique-value-generator"],
    name: "duplicates",
    post: (rows, run) => {
      const out: Row[] = [];
      rows.forEach((r, i) => {
        const x = run.rng.fork(`d${i}`);
        out.push(r);
        if (i > 0 && x.bool(run.o.num("duplicatePercent", 20, 0, 100) / 100)) {
          const src = out[x.int(0, out.length - 2)];
          const near = x.bool();
          out[out.length - 1] = {
            ...src,
            id: r.id,
            ...(near ? { name: String(src.name).toUpperCase(), email: ` ${String(src.email)}` } : {}),
            duplicateOf: src.id,
            kind: near ? "near" : "exact",
          };
        }
      });
      return out;
    },
  }),
  "missing-field-generator": rec({
    fields: "id:seq(1),name:fullName,email,phone,city",
    extra: [n("missingPercent", 25, 0, 100)],
    what: ["records with whole fields missing", "កំណត់ត្រាដែលបាត់វាលទាំងមូល"],
    related: ["null-value-generator", "negative-test-data-generator", "dataset-validator"],
    name: "missing",
    post: (rows, run) =>
      rows.map((r, i) =>
        Object.fromEntries(
          Object.entries(r).filter(([k]) => k === "id" || !run.rng.fork(`${k}${i}`).bool(run.o.num("missingPercent", 25, 0, 100) / 100)),
        ),
      ),
  }),
  "invalid-date-generator": cases({
    what: ["invalid and tricky dates", "កាលបរិច្ឆេទមិនត្រឹមត្រូវ និងពិបាក"],
    related: ["card-expiration-test-data-generator", "invalid-data-generator", "random-date-generator"],
    name: "invalid-dates",
    refs: ["iso8601"],
    build: () =>
      withReason(
        [
          ["2026-02-30", "February 30 does not exist"],
          ["2026-13-01", "month 13"],
          ["2026-00-10", "month 0"],
          ["2026-04-31", "April has 30 days"],
          ["2025-02-29", "2025 is not a leap year"],
          ["0000-00-00", "zero date (old MySQL)"],
          ["31/12/26", "ambiguous two-digit year"],
          ["12/31/2026", "month first, may be read as day first"],
          ["2026-1-5", "missing zero padding"],
          ["2026-01-01T25:00:00Z", "hour 25"],
          ["2026-01-01T10:60:00Z", "minute 60"],
          ["yesterday", "relative text"],
          ["១២/០១/២០២៦", "Khmer digits"],
          ["99999-01-01", "year too long"],
        ],
        "date",
      ),
  }),
  "invalid-email-generator": cases({
    what: ["invalid email addresses", "អាសយដ្ឋានអ៊ីមែលមិនត្រឹមត្រូវ"],
    related: ["invalid-data-generator", "fake-email-generator", "input-validation-test-dataset-generator"],
    name: "invalid-emails",
    refs: ["rfc2606"],
    build: () =>
      withReason(
        [
          ["plainaddress", "no @"],
          ["@example.com", "no local part"],
          ["user@", "no domain"],
          ["user@@example.com", "two @"],
          ["user name@example.com", "space in local part"],
          ["user@exa mple.com", "space in domain"],
          [".user@example.com", "leading dot"],
          ["user.@example.com", "trailing dot in local part"],
          ["user..name@example.com", "double dot"],
          ["user@-example.com", "domain starts with hyphen"],
          ["user@example..com", "double dot in domain"],
          ["user@example", "no top-level domain"],
          [`${"a".repeat(65)}@example.com`, "local part over 64 characters"],
          ["user@.example.com", "domain starts with dot"],
          ["ឈ្មោះ@example.com", "non-ASCII local part (valid only with SMTPUTF8)"],
        ],
        "email",
      ),
  }),
  "invalid-phone-number-generator": cases({
    what: ["invalid phone numbers", "លេខទូរស័ព្ទមិនត្រឹមត្រូវ"],
    related: ["invalid-data-generator", "phone-number-generator", "cambodia-phone-number-generator"],
    name: "invalid-phones",
    build: () =>
      withReason(
        [
          ["", "empty"],
          ["12345", "too short"],
          ["0123456789012345678", "too long"],
          ["abc-def-ghij", "letters"],
          ["+855 12 345", "too few digits for Cambodia"],
          ["+999 12 345 678", "unknown country code"],
          ["++855123456", "two plus signs"],
          ["855-12-345-678-", "trailing hyphen"],
          ["(012) 345", "unbalanced parenthesis"],
          ["012 345 678 9", "extra digit"],
          ["០១២៣៤៥៦៧៨", "Khmer digits only"],
          ["+855 12 345 678 ext", "dangling extension"],
        ],
        "phone",
      ),
  }),
  "invalid-json-generator": cases({
    what: ["malformed JSON documents with the defect named", "ឯកសារ JSON ខូច ដោយបញ្ជាក់កំហុស"],
    related: ["invalid-xml-generator", "invalid-csv-generator", "invalid-data-generator"],
    name: "invalid-json",
    refs: ["jsonschema"],
    build: () =>
      withReason(
        [
          ['{"a":1,}', "trailing comma"],
          ["{'a':1}", "single quotes"],
          ["{a:1}", "unquoted key"],
          ['{"a":1', "missing closing brace"],
          ['{"a":1}}', "extra closing brace"],
          ['{"a":01}', "leading zero number"],
          ['{"a":NaN}', "NaN is not JSON"],
          ['{"a":"line\nbreak"}', "raw newline in string"],
          ['{"a":"\\x41"}', "invalid escape"],
          ["", "empty document"],
          ["[1,2,,3]", "double comma"],
          ['{"a":1}{"b":2}', "two documents"],
          ['// comment\n{"a":1}', "comment"],
          ['{"a":undefined}', "undefined"],
        ],
        "json",
      ),
  }),
  "invalid-xml-generator": cases({
    what: ["malformed XML documents with the defect named", "ឯកសារ XML ខូច ដោយបញ្ជាក់កំហុស"],
    related: ["invalid-json-generator", "invalid-csv-generator", "xml-data-generator"],
    name: "invalid-xml",
    build: () =>
      withReason(
        [
          ["<a><b></a></b>", "tags overlap"],
          ["<a>", "unclosed tag"],
          ["<a></b>", "mismatched closing tag"],
          ["<a b=1/>", "unquoted attribute"],
          ["<a b='1' b='2'/>", "duplicate attribute"],
          ["<a>&</a>", "unescaped ampersand"],
          ["<a>&unknown;</a>", "unknown entity"],
          ["<1a/>", "name starts with digit"],
          ["<a/><b/>", "two root elements"],
          ["", "empty document"],
          ["<?xml version='1.0'?><?xml version='1.0'?><a/>", "two declarations"],
          ["<a><![CDATA[ x </a>", "unterminated CDATA"],
        ],
        "xml",
      ),
  }),
  "invalid-csv-generator": {
    options: [
      { name: "seed", type: "text", default: "" },
      sel("defect", ["all", "unclosed-quote", "ragged-rows", "bad-delimiter", "embedded-newline", "bom"], "all"),
    ],
    samples: [
      { seed: "demo", defect: "all" },
      { seed: "quote", defect: "unclosed-quote" },
    ],
    related: ["invalid-json-generator", "invalid-xml-generator", "bulk-csv-generator"],
    refs: ["csv"],
    what: ["malformed CSV files", "ឯកសារ CSV ខូច"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "csv" });
      const defect = o.str("defect", "all") ?? "all";
      const parts: Record<string, string> = {
        "unclosed-quote": 'id,name\n1,"Alice\n2,Bob\n',
        "ragged-rows": "id,name,city\n1,Alice\n2,Bob,Phnom Penh,extra\n",
        "bad-delimiter": "id;name,city\n1;Alice,Siem Reap\n",
        "embedded-newline": 'id,note\n1,"line one\nline two"\n2,plain\n',
        bom: "\ufeffid,name\n1,Alice\n",
      };
      const body =
        defect === "all"
          ? Object.entries(parts)
              .map(([k, v]) => `# defect: ${k}\n${v}`)
              .join("\n")
          : parts[defect];
      return text(body, "invalid.csv", { seed: run.seed, defect }, "text/csv");
    },
  },
  "special-character-test-data-generator": cases({
    what: ["strings with special characters", "ខ្សែអក្សរមានតួអក្សរពិសេស"],
    related: ["unicode-test-data-generator", "whitespace-test-data-generator", "synthetic-security-test-dataset-generator"],
    name: "special-characters",
    build: () =>
      [
        ["single quote", "O'Brien"],
        ["double quote", 'say "hi"'],
        ["backslash", "C:\\Users\\test"],
        ["ampersand", "AT&T"],
        ["angle brackets", "<tag attr='x'>"],
        ["percent", "100%"],
        ["semicolon", "a;b;c"],
        ["comma", "a,b,c"],
        ["pipe", "a|b"],
        ["newline", "line1\nline2"],
        ["tab", "col1\tcol2"],
        ["carriage return", "a\rb"],
        ["null byte", "a\u0000b"],
        ["slash", "a/b\\c"],
        ["dollar and braces", "${value} $(cmd)"],
        ["hash", "#hashtag"],
        ["backtick", "`code`"],
        ["emoji", "ok \u{1F44D}"],
        ["currency", "€ £ ¥ ៛"],
      ].map(([label, value]) => ({ label, value: JSON.stringify(value) })),
  }),
  "unicode-test-data-generator": cases({
    what: ["Unicode samples (scripts, emoji, combining marks)", "គំរូ Unicode (អក្សរ សញ្ញាអារម្មណ៍ សញ្ញាផ្សំ)"],
    related: ["khmer-character-test-data-generator", "multilingual-test-data-generator", "encoding-compatibility-test-data-generator"],
    name: "unicode",
    build: () =>
      [
        ["Latin accents", "Crème brûlée, naïve, Ångström"],
        ["Greek", "Ελληνικά"],
        ["Cyrillic", "Привет, мир"],
        ["Arabic (RTL)", "مرحبا بالعالم"],
        ["Hebrew (RTL)", "שלום עולם"],
        ["Hindi", "नमस्ते दुनिया"],
        ["Thai", "สวัสดีชาวโลก"],
        ["Khmer", "សួស្តីពិភពលោក"],
        ["Chinese", "你好，世界"],
        ["Japanese", "こんにちは世界"],
        ["Korean", "안녕하세요 세계"],
        ["Emoji", "\u{1F600}\u{1F680}\u{1F30D}"],
        ["ZWJ emoji", "\u{1F468}\u200d\u{1F469}\u200d\u{1F467}"],
        ["Combining marks", "e\u0301 (e + acute)"],
        ["Precomposed vs combining", "\u00e9 vs e\u0301"],
        ["Zero-width space", "a\u200bb"],
        ["Right-to-left mark", "abc\u200fdef"],
        ["Astral plane", "\u{1D11E}\u{1F9EA}"],
        ["Full-width", "ＡＢＣ１２３"],
        ["Mathematical", "𝐀𝐁𝐂 ∑ ∞"],
      ].map(([label, value]) => ({
        label,
        value,
        codePoints: [...value].length,
        utf8Bytes: new TextEncoder().encode(value).length,
        utf16Units: value.length,
      })),
  }),
  "khmer-character-test-data-generator": cases({
    what: ["Khmer script test strings (clusters, coeng, numerals)", "ខ្សែអក្សរសាកល្បងខ្មែរ (ក្រុមអក្សរ ជើង លេខ)"],
    related: ["unicode-test-data-generator", "khmer-placeholder-text-generator", "multilingual-test-data-generator"],
    name: "khmer-characters",
    build: () =>
      [
        ["consonants", "កខគឃងចឆជឈញដឋឌឍណតថទធនបផពភមយរលវសហឡអ"],
        ["independent vowels", "ឥឦឧឩឪឫឬឭឮឯឰឱឲឳ"],
        ["dependent vowels", "កាកិកីកឹកឺកុកូកួកើកឿកៀកេកែកៃកោកៅ"],
        ["coeng subscripts", "ក្ខ ក្គ ស្ត ស្ថ ន្ទ ប្រ ក្រ ក្ល"],
        ["numerals", "០១២៣៥៤៦៧៨៩"],
        ["signs", "ំ ះ ៈ ៉ ៊ ់ ៌ ៍ ៎ ៏ ័ ៑ ្"],
        ["punctuation", "។ ៕ ៖ ៗ ៘ ៙ ៚"],
        ["long word", "ប្រតិបត្តិការប្រព័ន្ធគ្រប់គ្រងទិន្នន័យ"],
        ["no spaces sentence", "ខ្ញុំស្រលាញ់ប្រទេសកម្ពុជាណាស់"],
        ["zero-width space break", "សាលា\u200bរៀន\u200bភាសា\u200bខ្មែរ"],
        ["mixed Khmer Latin", "ទូរស័ព្ទ iPhone 15 តម្លៃ $999"],
        ["currency", "៛១០០,០០០"],
        ["date", "ថ្ងៃទី១២ ខែមករា ឆ្នាំ២០២៦"],
        ["name", "សុខ ចាន់ណារ៉ា"],
      ].map(([label, value]) => ({ label, value, codePoints: [...value].length, utf8Bytes: new TextEncoder().encode(value).length })),
  }),
  "multilingual-test-data-generator": cases({
    what: ["greetings and sentences in many languages", "ការស្វាគមន៍ និងប្រយោគក្នុងភាសាច្រើន"],
    related: ["unicode-test-data-generator", "multi-language-dataset-generator", "khmer-character-test-data-generator"],
    name: "multilingual",
    build: () =>
      [
        ["en", "English", "Hello, how are you?"],
        ["km", "Khmer", "សួស្តី តើអ្នកសុខសប្បាយទេ?"],
        ["zh", "Chinese", "你好，你好吗？"],
        ["ja", "Japanese", "こんにちは、お元気ですか？"],
        ["ko", "Korean", "안녕하세요, 잘 지내세요?"],
        ["th", "Thai", "สวัสดี สบายดีไหม"],
        ["vi", "Vietnamese", "Xin chào, bạn khỏe không?"],
        ["fr", "French", "Bonjour, comment allez-vous ?"],
        ["de", "German", "Hallo, wie geht es Ihnen?"],
        ["es", "Spanish", "Hola, ¿cómo estás?"],
        ["ru", "Russian", "Привет, как дела?"],
        ["ar", "Arabic", "مرحبا، كيف حالك؟"],
        ["hi", "Hindi", "नमस्ते, आप कैसे हैं?"],
      ].map(([code, language, sentence]) => ({ code, language, sentence })),
  }),
  "maximum-length-string-generator": lengthTool(
    "maximum",
    ["minimum-length-string-generator", "boundary-value-generator", "custom-size-test-file-generator"],
    ["maximum-length strings", "ខ្សែអក្សរប្រវែងអតិបរមា"],
  ),
  "minimum-length-string-generator": lengthTool(
    "minimum",
    ["maximum-length-string-generator", "boundary-value-generator", "empty-value-generator"],
    ["minimum-length strings", "ខ្សែអក្សរប្រវែងអប្បបរមា"],
  ),
  "large-dataset-generator": rec({
    fields: "id:seq(1),name:fullName,email,city,amount:price,created:pastDate(900),active:boolean",
    count: 5000,
    formats: ["json", "jsonl", "csv", "tsv", "sql", "xlsx"],
    what: ["large datasets (up to 50,000 rows) for load tests", "សំណុំទិន្នន័យធំ (រហូតដល់ ៥០,០០០ ជួរ) សម្រាប់តេស្តបន្ទុក"],
    related: ["bulk-record-generator", "bulk-csv-generator", "bulk-json-generator"],
    name: "large",
    format: "csv",
    samples: [
      {
        count: 20,
        seed: "demo",
        format: "csv",
        fields: "id:seq(1),name:fullName,email,city,amount:price,created:pastDate(900),active:boolean",
      },
      { count: 20, seed: "lines", format: "jsonl", fields: "id:seq(1),name:fullName,email" },
    ],
  }),
  "data-type-mismatch-generator": rec({
    fields: "id:seq(1),name:fullName,age:int(18;65),active:boolean,balance:price,created:pastDate(300)",
    count: 8,
    what: ["records where each value has the wrong type", "កំណត់ត្រាដែលតម្លៃនីមួយៗមានប្រភេទខុស"],
    related: ["invalid-data-generator", "negative-test-data-generator", "input-validation-test-dataset-generator"],
    name: "type-mismatch",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = run.rng.fork(`tm${i}`);
        const keys = Object.keys(r).filter((k) => k !== "id");
        const k = x.pick(keys);
        const wrong: unknown =
          typeof r[k] === "number"
            ? x.pick(["twelve", true, [], {}, null])
            : typeof r[k] === "boolean"
              ? x.pick(["yes", 1, "true ", null])
              : x.pick([123, false, [], {}, null]);
        return { ...r, [k]: wrong, mismatchedField: k, expectedType: typeof r[k] };
      }),
  }),
  "numeric-overflow-test-data-generator": cases({
    what: ["integer and float limits and overflow values", "តម្លៃកំណត់ និងលើសកំណត់នៃចំនួនគត់ និងចំនួនទសភាគ"],
    related: ["floating-point-precision-test-data-generator", "boundary-value-generator", "invalid-data-generator"],
    name: "numeric-limits",
    build: () =>
      [
        ["int8 max", "127"],
        ["int8 max + 1", "128"],
        ["uint8 max", "255"],
        ["int16 max", "32767"],
        ["int16 max + 1", "32768"],
        ["uint16 max", "65535"],
        ["int32 min", "-2147483648"],
        ["int32 min - 1", "-2147483649"],
        ["int32 max", "2147483647"],
        ["int32 max + 1", "2147483648"],
        ["uint32 max", "4294967295"],
        ["int64 max", "9223372036854775807"],
        ["int64 max + 1", "9223372036854775808"],
        ["int64 min", "-9223372036854775808"],
        ["uint64 max", "18446744073709551615"],
        ["JS max safe integer", "9007199254740991"],
        ["JS max safe integer + 2", "9007199254740993"],
        ["float32 max", "3.4028235e38"],
        ["float64 max", "1.7976931348623157e308"],
        ["float64 overflow", "1e309"],
        ["float64 min subnormal", "5e-324"],
      ].map(([label, value]) => ({ label, value, asJsNumber: String(Number(value)), safeInJs: Number.isSafeInteger(Number(value)) })),
  }),
  "floating-point-precision-test-data-generator": cases({
    what: ["floating-point precision pitfalls", "បញ្ហាភាពជាក់លាក់នៃចំនួនទសភាគអណ្តែត"],
    related: ["numeric-overflow-test-data-generator", "boundary-value-generator", "random-decimal-generator"],
    name: "float-precision",
    build: () =>
      [
        [0.1, 0.2, "+"],
        [0.1, 0.7, "+"],
        [1.005, 100, "*"],
        [4.35, 100, "*"],
        [0.3, 0.1, "-"],
        [1.1, 1.1, "*"],
        [9.95, 0.05, "+"],
        [2.675, 100, "*"],
        [1e16, 1, "+"],
        [0.1, 3, "*"],
      ].map(([a, b, op]) => {
        const r = op === "+" ? (a as number) + (b as number) : op === "-" ? (a as number) - (b as number) : (a as number) * (b as number);
        return {
          expression: `${a} ${op} ${b}`,
          jsResult: String(r),
          shown17: r.toPrecision(17),
          expectedDecimal: String(
            op === "+"
              ? Math.round(((a as number) + (b as number)) * 1e6) / 1e6
              : op === "-"
                ? Math.round(((a as number) - (b as number)) * 1e6) / 1e6
                : Math.round((a as number) * (b as number) * 1e6) / 1e6,
          ),
          exact:
            r ===
            (op === "+"
              ? Math.round(((a as number) + (b as number)) * 1e6) / 1e6
              : op === "-"
                ? Math.round(((a as number) - (b as number)) * 1e6) / 1e6
                : Math.round((a as number) * (b as number) * 1e6) / 1e6),
        };
      }),
  }),
  "whitespace-test-data-generator": cases({
    what: ["strings with unusual whitespace", "ខ្សែអក្សរមានចន្លោះពិសេស"],
    related: ["empty-value-generator", "special-character-test-data-generator", "unicode-test-data-generator"],
    name: "whitespace",
    build: () =>
      [
        ["leading spaces", "   text"],
        ["trailing spaces", "text   "],
        ["both sides", "  text  "],
        ["tab inside", "a\tb"],
        ["newline inside", "a\nb"],
        ["CRLF inside", "a\r\nb"],
        ["multiple spaces", "a    b"],
        ["non-breaking space", "a\u00a0b"],
        ["em space", "a\u2003b"],
        ["zero-width space", "a\u200bb"],
        ["zero-width joiner", "a\u200db"],
        ["ideographic space", "a\u3000b"],
        ["BOM at start", "\ufefftext"],
        ["only whitespace", " \t\n "],
      ].map(([label, value]) => ({ label, value: JSON.stringify(value), length: value.length, trimmedLength: value.trim().length })),
  }),
  "encoding-compatibility-test-data-generator": cases({
    what: ["encoding round-trip cases with UTF-8 bytes", "ករណីសាកល្បងអ៊ិនកូដ ជាមួយបៃ UTF-8"],
    related: ["test-text-file-generator", "unicode-test-data-generator", "khmer-character-test-data-generator"],
    name: "encoding",
    build: () =>
      ["Hello", "Café", "សួស្តី", "你好", "こんにちは", "\u{1F600}", "\ufeff"].map((s) => {
        const b = new TextEncoder().encode(s);
        const latin1 = new TextDecoder("latin1").decode(b);
        return {
          text: s,
          utf8Hex: [...b].map((v) => v.toString(16).padStart(2, "0")).join(" "),
          utf8Bytes: b.length,
          utf16Units: s.length,
          mojibakeIfLatin1: latin1 === s ? "same" : latin1,
          asciiSafe: /^[\x00-\x7f]*$/.test(s),
        };
      }),
  }),
  "file-upload-validation-test-data-generator": cases({
    what: ["upload validation cases (names, types, sizes)", "ករណីផ្ទៀងផ្ទាត់ការផ្ទុកឡើង (ឈ្មោះ ប្រភេទ ទំហំ)"],
    related: ["file-upload-test-dataset-generator", "custom-size-test-file-generator", "synthetic-security-test-dataset-generator"],
    name: "upload-validation",
    refs: ["owasp"],
    build: () =>
      [
        ["photo.jpg", "image/jpeg", 204800, "accept"],
        ["photo.JPG", "image/jpeg", 204800, "accept (case-insensitive extension)"],
        ["photo.jpg.exe", "application/x-msdownload", 1024, "reject (double extension)"],
        ["photo.php", "image/jpeg", 1024, "reject (extension and type disagree)"],
        ["document.pdf", "application/pdf", 5242880, "accept at 5 MB limit"],
        ["document.pdf", "application/pdf", 5242881, "reject (1 byte over 5 MB)"],
        ["empty.txt", "text/plain", 0, "reject or warn (empty file)"],
        ["no-extension", "application/octet-stream", 100, "depends on rules"],
        [".htaccess", "text/plain", 50, "reject (hidden config file)"],
        ["a".repeat(260) + ".png", "image/png", 1024, "reject (name too long)"],
        ["../../etc/passwd", "text/plain", 10, "reject (path traversal)"],
        ["résumé ឯកសារ.pdf", "application/pdf", 2048, "accept (Unicode name)"],
        ["CON.txt", "text/plain", 10, "reject on Windows (reserved name)"],
        ["script.svg", "image/svg+xml", 512, "review (SVG can carry scripts)"],
      ].map(([filename, mime, size, expected]) => ({ filename, mime, sizeBytes: size, expected })),
  }),
  "input-validation-test-dataset-generator": cases({
    what: ["form-field validation cases with expected results", "ករណីផ្ទៀងផ្ទាត់វាលទម្រង់ជាមួយលទ្ធផលរំពឹង"],
    related: ["positive-test-data-generator", "negative-test-data-generator", "boundary-value-generator"],
    name: "input-validation",
    build: () =>
      [
        ["email", "user@example.com", "valid"],
        ["email", "user@", "invalid"],
        ["phone", "+855 12 345 678", "valid"],
        ["phone", "12", "invalid"],
        ["age", "18", "valid (minimum)"],
        ["age", "17", "invalid (below minimum)"],
        ["age", "abc", "invalid"],
        ["password", "Str0ng!Passw0rd", "valid"],
        ["password", "123", "invalid (too short)"],
        ["date", "2026-01-31", "valid"],
        ["date", "2026-02-30", "invalid"],
        ["url", "https://example.com/a?b=1", "valid"],
        ["url", "htp:/example", "invalid"],
        ["postal", "12000", "valid (Cambodia)"],
        ["postal", "1200", "invalid (4 digits)"],
        ["username", "sokha_c", "valid"],
        ["username", "a b", "invalid (space)"],
        ["name", "", "invalid (empty)"],
      ].map(([field, value, expected]) => ({ field, value, expected })),
  }),
  "synthetic-security-test-dataset-generator": cases({
    what: ["inert security-test strings for validating your own app", "ខ្សែអក្សរសាកល្បងសុវត្ថិភាពដែលមិនបង្កគ្រោះថ្នាក់ សម្រាប់ផ្ទៀងផ្ទាត់កម្មវិធីរបស់អ្នក"],
    related: ["special-character-test-data-generator", "file-upload-validation-test-data-generator", "invalid-data-generator"],
    name: "security-strings",
    refs: ["owasp"],
    build: () =>
      [
        ["xss", "<script>alert(1)</script>"],
        ["xss", '"><img src=x onerror=alert(1)>'],
        ["xss", "javascript:alert(1)"],
        ["sql injection", "' OR '1'='1"],
        ["sql injection", "1; DROP TABLE users;--"],
        ["sql injection", "admin'--"],
        ["path traversal", "../../etc/passwd"],
        ["path traversal", "..\\..\\windows\\win.ini"],
        ["command injection", "; ls -la"],
        ["command injection", "$(whoami)"],
        ["header injection", "value\r\nX-Injected: yes"],
        ["template injection", "{{7*7}}"],
        ["template injection", "${7*7}"],
        ["xml entity", '<!DOCTYPE a [<!ENTITY x "test">]><a>&x;</a>'],
        ["ldap", "*)(uid=*))(|(uid=*"],
        ["open redirect", "//example.test/login"],
        ["long input", "A".repeat(2000)],
      ].map(([category, payload]) => ({
        category,
        payload: JSON.stringify(payload),
        expected: "must be rejected or safely escaped",
        note: notice("inert test string, run only against your own systems", "ខ្សែអក្សរសាកល្បងគ្មានសកម្មភាព។ ប្រើតែលើប្រព័ន្ធរបស់អ្នកប៉ុណ្ណោះ"),
      })),
  }),
};

function lengthTool(kind: "maximum" | "minimum", related: string[], what: [string, string]): Body {
  return {
    options: [
      n("length", kind === "maximum" ? 255 : 1, 0, 1_000_000),
      sel("charset", ["letters", "digits", "alnum", "khmer", "emoji", "mixed"], "letters"),
      { name: "seed", type: "text", default: "" },
      sel("format", ["lines", "json"], "lines"),
    ],
    samples: [
      { length: kind === "maximum" ? 40 : 1, charset: "letters", seed: "demo", format: "lines" },
      { length: kind === "maximum" ? 30 : 2, charset: "khmer", seed: "kh", format: "json" },
    ],
    related,
    refs: ["unicode"],
    what,
    run: (o) => {
      const run = startRun(o, { count: 1, format: "lines" });
      const len = o.int("length", kind === "maximum" ? 255 : 1, 0, 1_000_000);
      const sets: Record<string, string[]> = {
        letters: [..."abcdefghijklmnopqrstuvwxyz"],
        digits: [..."0123456789"],
        alnum: [..."abcdefghijklmnopqrstuvwxyz0123456789"],
        khmer: [..."កខគឃងចឆជឈញដឋឌឍណតថទធនបផពភមយរលវសហឡអ"],
        emoji: ["\u{1F600}", "\u{1F680}", "\u{1F30D}", "\u{1F4A1}"],
        mixed: [..."aZ9", "ក", "é", "你"],
      };
      const set = sets[o.str("charset", "letters") ?? "letters"] ?? sets.letters;
      const cases = [len - 1, len, len + 1].filter((v) => v >= 0);
      const make = (k: number) => Array.from({ length: k }, (_, i) => set[run.rng.fork(`c${i}`).int(0, set.length - 1)]).join("");
      const rows = cases.map((k) => ({
        length: k,
        expected: k === len ? "accept" : (kind === "maximum" ? k > len : k < len) ? "reject" : "accept",
        value: make(k),
      }));
      if (run.format === "json") return text(JSON.stringify(rows, null, 2), `${kind}-length.json`, { seed: run.seed }, "application/json");
      return text(rows.map((r) => r.value).join("\n"), `${kind}-length.txt`, { seed: run.seed, lengths: cases.join(",") });
    },
  };
}
