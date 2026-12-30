import { notice } from "./notice";
/* Custom Dataset & Bulk Generation: builders, conditional/formula/dependency/relationship datasets, bulk exporters and the dataset utilities (validate, analyze, compare, mask, split, merge ...). */
import * as B from "../core/banks";
import { DAY, isoDate } from "../core/fields";
import { evalFormula } from "../core/formula";
import { fromSchema } from "../core/jsonschema";
import { parseRows } from "../core/tabular";
import { hashSeed } from "../core/rng";
import { renderTemplate } from "../core/template";
import type { Row } from "../core/format";
import { zipBytes } from "../core/media";
import { FileOut } from "../../shared/report";
import { emit, fail, makeRows, startRun, sel, text, type DgOption, type Run } from "../core/spec";
import { emitValues, LIST_FORMATS, records, type Body, type RecCfg } from "./build";
import { databaseTools } from "./database";

const n = (name: string, def: number, min = -1e15, max = 1e15): DgOption => ({ name, type: "number", default: def, min, max });
const txt = (name: string, def = ""): DgOption => ({ name, type: "text", default: def });
const DEFAULT = "id:seq(1),name:fullName,email,city,amount:price,active:boolean,created:pastDate(365)";
const rec = (c: RecCfg): Body => records(c);
const OUT = sel("format", ["json", "jsonl", "csv", "tsv", "sql", "xml", "yaml", "toml", "markdown", "html", "xlsx"], "json");
const SAMPLE_CSV =
  "id,name,email,city,age\n1,Sokha Chan,sokha@example.com,Phnom Penh,31\n2,Dara Kim,dara@example.com,Siem Reap,27\n3,Mey Lim,mey@example.com,Battambang,45\n4,Dara Kim,dara@example.com,Siem Reap,27\n";
const SAMPLE_JSON =
  '[{"id":1,"name":"Sokha Chan","email":"sokha@example.com","phone":"012 345 678","city":"Phnom Penh","score":88},{"id":2,"name":"Dara Kim","email":"dara@example.com","phone":"096 111 222","city":"Siem Reap","score":72}]';

function bulk(fmt: string, what: [string, string], related: string[], name: string): Body {
  return rec({
    fields: DEFAULT,
    count: 1000,
    format: fmt,
    formats: [fmt],
    what,
    related,
    name: `bulk-${name}`,
    samples: [
      { count: 5, seed: "demo", fields: DEFAULT },
      { count: 5, seed: "khmer", locale: "kh", fields: "id:seq(1),name:fullName,province,phone" },
    ],
  });
}

/** Dataset utilities share one shape: a text box with CSV/TSV/JSON/JSONL and a few options. */
function dataTool(c: {
  what: [string, string];
  related: string[];
  name: string;
  extra?: DgOption[];
  sample: string;
  sample2?: string;
  so?: Record<string, string | number | boolean>;
  so2?: Record<string, string | number | boolean>;
  out?: boolean;
  run: (
    rows: Row[],
    o: Run["o"],
    run: Run,
    input: string,
  ) => Row[] | Promise<Row[]> | { text: string; name: string; meta?: Record<string, unknown> };
}): Body {
  return {
    options: [{ name: "input", type: "textarea" }, { name: "seed", type: "text", default: "" }, ...(c.extra ?? []), OUT],
    input: true,
    samples: [
      { input: c.sample, seed: "demo", ...c.so },
      { input: c.sample2 ?? c.sample, seed: "second", format: "csv", ...(c.so2 ?? c.so) },
    ],
    related: c.related,
    refs: ["csv"],
    what: c.what,
    run: async (o, input) => {
      const rows = parseRows(input);
      const run = startRun(o, { count: 1, format: "json" });
      const out = await c.run(rows, o, run, input);
      if (!Array.isArray(out)) return text(out.text, out.name, out.meta ?? {}, "text/plain");
      return emit(out, run, c.name);
    },
  };
}
const cols = (rows: Row[]) => [...new Set(rows.flatMap((r) => Object.keys(r)))];
const num = (v: unknown) =>
  typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : NaN;
const wanted = (o: Run["o"], key: string, all: string[]) => {
  const w = (o.str(key, "") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const c of w) if (!all.includes(c)) fail("unknownColumn", { column: c });
  return w;
};
const splitTwo = (input: string): [string, string] => {
  const m = input.split(/^\s*---+\s*$/m);
  if (m.length < 2 || !m[1].trim()) fail("inputRequired");
  return [m[0], m[1]];
};
const hash = (s: string) => (hashSeed(s)[0] >>> 0).toString(16).padStart(8, "0");

const PII: [RegExp, string][] = [
  [/e-?mail/i, "email"],
  [/(first|given).*name/i, "firstNameLatin"],
  [/(last|sur|family).*name/i, "lastNameLatin"],
  [/^(full)?name$|customer|username/i, "fullNameLatin"],
  [/phone|mobile|tel/i, "phone"],
  [/address|street/i, "streetAddress"],
  [/city/i, "city"],
  [/birth|dob/i, "dob"],
  [/company|employer/i, "companyName"],
];

export const customTools: Record<string, Body> = {
  "custom-dataset-builder": rec({
    fields: DEFAULT,
    count: 20,
    what: ["datasets from a field list you write", "សំណុំទិន្នន័យពីបញ្ជីវាលដែលអ្នកសរសេរ"],
    related: ["custom-data-schema-builder", "custom-field-generator", "bulk-record-generator"],
    name: "dataset",
    samples: [
      { count: 5, seed: "demo", fields: DEFAULT },
      { count: 5, seed: "khmer", locale: "kh", fields: "id:seq(1),name:fullName,province,phone:khMobile,dob" },
    ],
  }),
  "custom-data-schema-builder": {
    options: [
      { name: "input", type: "textarea" },
      n("count", 5, 1, 50000),
      txt("seed"),
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      OUT,
    ],
    input: true,
    samples: [
      {
        input:
          '{"type":"object","properties":{"id":{"type":"integer","minimum":1,"maximum":999},"name":{"type":"string"},"email":{"type":"string","format":"email"},"active":{"type":"boolean"}}}',
        count: 3,
        seed: "demo",
      },
      { input: "id:seq(1),name:fullName,city", count: 3, seed: "fields", locale: "kh" },
    ],
    related: ["custom-dataset-builder", "json-schema-data-generator", "custom-field-generator"],
    refs: ["jsonschema", "faker"],
    what: ["rows from a JSON Schema or a field list", "ជួរពី JSON Schema ឬបញ្ជីវាល"],
    run: async (o, input) => {
      if (!input.trim()) fail("inputRequired");
      const run = startRun(o, { count: 5, format: "json" });
      if (input.trim().startsWith("{")) {
        let schema: unknown;
        try {
          schema = JSON.parse(input);
        } catch {
          fail("invalidJson");
        }
        return emit(
          Array.from({ length: run.count }, (_, i) => fromSchema(schema, run.rng.fork(`s${i}`)) as Row),
          run,
          "schema-data",
        );
      }
      return emit(makeRows(run, input.trim().replace(/\n/g, ",")), run, "schema-data");
    },
  },
  "custom-field-generator": {
    options: [
      n("count", 10, 1, 50000),
      txt("seed"),
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      txt("field", "int(1;100)"),
      sel("format", LIST_FORMATS, "lines"),
    ],
    samples: [
      { count: 5, seed: "demo", field: "int(1;100)" },
      { count: 5, seed: "khmer", locale: "kh", field: "fullName", format: "json" },
    ],
    related: ["custom-data-type-generator", "custom-dataset-builder", "random-data-generator"],
    refs: ["faker"],
    what: ["one custom field repeated", "វាលផ្ទាល់ខ្លួនមួយដែលធ្វើម្តងទៀត"],
    run: (o) => {
      const run = startRun(o, { count: 10, format: "lines" });
      const f = (o.str("field", "int(1;100)") ?? "").trim();
      const vals = makeRows(run, `value:${f}`).map((r) => r.value);
      return emitValues(vals, run, "field");
    },
  },
  "custom-data-type-generator": {
    options: [
      n("count", 10, 1, 50000),
      txt("seed"),
      sel("kind", ["pattern", "regex", "choices"], "pattern"),
      txt("definition", "AA-9999"),
      sel("format", LIST_FORMATS, "lines"),
    ],
    samples: [
      { count: 5, seed: "demo", kind: "pattern", definition: "AA-9999" },
      { count: 5, seed: "pick", kind: "choices", definition: "small|medium|large", format: "json" },
    ],
    related: ["pattern-based-data-generator", "regex-based-data-generator", "custom-field-generator"],
    refs: ["regex"],
    what: ["values of a custom type (pattern, regex or choices)", "តម្លៃនៃប្រភេទផ្ទាល់ខ្លួន (លំនាំ regex ឬជម្រើស)"],
    run: async (o) => {
      const run = startRun(o, { count: 10, format: "lines" });
      const def = o.str("definition", "AA-9999") ?? "";
      const kind = o.str("kind", "pattern");
      if (!def) fail("inputRequired");
      if (kind === "choices") {
        const ch = def
          .split("|")
          .map((s) => s.trim())
          .filter(Boolean);
        return emitValues(
          Array.from({ length: run.count }, (_, i) => run.rng.fork(`c${i}`).pick(ch)),
          run,
          "custom-type",
        );
      }
      const { regexGenerator, patternGenerator } = await import("../core/regexgen");
      const g = kind === "regex" ? regexGenerator(def) : patternGenerator(def);
      return emitValues(
        Array.from({ length: run.count }, (_, i) => g(run.rng.fork(`g${i}`))),
        run,
        "custom-type",
      );
    },
  },
  "custom-data-template-generator": {
    options: [
      { name: "input", type: "textarea" },
      n("count", 5, 1, 50000),
      txt("seed"),
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
    ],
    input: true,
    samples: [
      { input: "Order {n}: {fullName} from {city} bought {product} for {price}", count: 3, seed: "demo" },
      { input: "{fullName} <{email}> - {khMobile}", count: 3, seed: "khmer", locale: "kh" },
    ],
    related: ["template-based-data-generator", "custom-dataset-builder", "formula-based-data-generator"],
    refs: ["faker"],
    what: ["lines from a template with {field} placeholders", "បន្ទាត់ពីគំរូដែលមានកន្លែង {field}"],
    run: (o, input) => {
      if (!input.trim()) fail("inputRequired");
      const run = startRun(o, { count: 5, format: "lines" });
      return text(renderTemplate(input.trim(), run).join("\n"), "template.txt", { seed: run.seed, lines: run.count });
    },
  },
  "conditional-data-generator": {
    options: [
      { name: "input", type: "textarea" },
      n("count", 10, 1, 50000),
      txt("seed"),
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      txt("fields", "id:seq(1),name:fullName,tier:pick(basic;premium;vip),amount:price"),
      OUT,
    ],
    input: true,
    samples: [
      {
        input: "when tier = premium set discount = 10\nwhen tier = vip set discount = 20\nwhen amount > 300 set flag = review",
        count: 6,
        seed: "demo",
        fields: "id:seq(1),name:fullName,tier:pick(basic;premium;vip),amount:price",
      },
      {
        input: "when tier = vip set perk = lounge",
        count: 4,
        seed: "khmer",
        locale: "kh",
        fields: "id:seq(1),name:fullName,tier:pick(basic;vip)",
      },
    ],
    related: ["dependency-based-data-generator", "formula-based-data-generator", "custom-dataset-builder"],
    refs: ["faker"],
    what: ["records with if-then rules", "កំណត់ត្រាមានច្បាប់ ប្រសិនបើ-នោះ"],
    run: async (o, input) => {
      const run = startRun(o, { count: 10, format: "json" });
      const rules = input
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const m = /^when\s+(\w+)\s*(=|!=|>=|<=|>|<)\s*(.+?)\s+set\s+(\w+)\s*=\s*(.+)$/i.exec(l);
          if (!m) fail("badField", { field: l });
          return { f: m[1], op: m[2], v: m[3], tf: m[4], tv: m[5] };
        });
      const rows = makeRows(run, o.str("fields", "") || DEFAULT).map((r) => {
        const out: Row = { ...r };
        for (const rule of rules) {
          if (!(rule.f in r)) fail("unknownColumn", { column: rule.f });
          const a = r[rule.f];
          const [x, y] = [num(a), num(rule.v)];
          const ok =
            rule.op === "="
              ? String(a) === rule.v
              : rule.op === "!="
                ? String(a) !== rule.v
                : rule.op === ">"
                  ? x > y
                  : rule.op === "<"
                    ? x < y
                    : rule.op === ">="
                      ? x >= y
                      : x <= y;
          if (ok) out[rule.tf] = Number.isFinite(Number(rule.tv)) ? Number(rule.tv) : rule.tv;
        }
        return out;
      });
      return emit(rows, run, "conditional");
    },
  },
  "formula-based-data-generator": {
    options: [
      { name: "input", type: "textarea" },
      n("count", 10, 1, 50000),
      txt("seed"),
      txt("fields", "id:seq(1),qty:int(1;10),price:decimal(1;100;2)"),
      OUT,
    ],
    input: true,
    samples: [
      {
        input: "subtotal = qty * price\ntax = round(subtotal * 0.1, 2)\ntotal = subtotal + tax",
        count: 5,
        seed: "demo",
        fields: "id:seq(1),qty:int(1;10),price:decimal(1;100;2)",
      },
      {
        input: "area = width * height\nperimeter = 2 * (width + height)",
        count: 4,
        seed: "rect",
        fields: "id:seq(1),width:int(1;20),height:int(1;20)",
      },
    ],
    related: ["conditional-data-generator", "dependency-based-data-generator", "custom-dataset-builder"],
    refs: ["distributions"],
    what: ["records with computed columns", "កំណត់ត្រាមានជួរឈរគណនា"],
    run: async (o, input) => {
      const run = startRun(o, { count: 10, format: "json" });
      const defs = input
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const k = l.indexOf("=");
          if (k < 1) fail("badField", { field: l });
          return [l.slice(0, k).trim(), l.slice(k + 1).trim()] as [string, string];
        });
      if (!defs.length) fail("inputRequired");
      return emit(
        makeRows(run, o.str("fields", "") || "id:seq(1),qty:int(1;10),price:decimal(1;100;2)").map((r) => {
          const out: Row = { ...r };
          for (const [k, f] of defs) out[k] = +evalFormula(f, out).toFixed(6);
          return out;
        }),
        run,
        "formula",
      );
    },
  },
  "dependency-based-data-generator": rec({
    fields: "id:seq(1),name:fullName",
    fixed: true,
    what: [
      "records whose fields depend on each other (country, city, phone code, dates in order)",
      "កំណត់ត្រាដែលវាលពឹងផ្អែកគ្នា (ប្រទេស ទីក្រុង កូដទូរស័ព្ទ កាលបរិច្ឆេទតាមលំដាប់)",
    ],
    related: ["conditional-data-generator", "relationship-based-data-generator", "country-specific-dataset-generator"],
    name: "dependent",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = run.rng.fork(`dep${i}`);
        const c = x.pick(B.COUNTRIES);
        const start = run.anchor - x.int(30, 400) * DAY;
        const end = start + x.int(1, 60) * DAY;
        return {
          ...r,
          country: run.loc === "kh" ? c.kh : c.name,
          countryCode: c.iso2,
          currency: c.currency,
          timezone: c.tz,
          phone: `+${c.call} ${x.int(10, 99)} ${x.int(100, 999)} ${x.int(100, 999)}`,
          startDate: isoDate(start),
          endDate: isoDate(end),
          durationDays: Math.round((end - start) / DAY),
        };
      }),
  }),
  "relationship-based-data-generator": {
    options: [
      n("parents", 5, 1, 5000),
      n("childrenPerParent", 3, 0, 100),
      txt("seed"),
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      sel("format", ["json", "sql", "csv"], "json"),
    ],
    samples: [
      { parents: 3, childrenPerParent: 2, seed: "demo", format: "json" },
      { parents: 2, childrenPerParent: 3, seed: "sql", locale: "kh", format: "sql" },
    ],
    related: ["multi-table-dataset-generator", "integration-test-data-generator", "database-foreign-key-data-generator"],
    refs: ["sqlInsert"],
    what: ["parent and child tables joined by a foreign key", "តារាងមេ និងកូនភ្ជាប់ដោយកូនសោបរទេស"],
    run: async (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const parents = makeRows({ ...run, count: o.int("parents", 5, 1, 5000) }, "id:seq(1),name:fullName,email");
      const kids: Row[] = [];
      for (const p of parents)
        makeRows(
          { ...run, count: o.int("childrenPerParent", 3, 0, 100), rng: run.rng.fork(`k${p.id}`) },
          "title:sentence(3),amount:price,created:pastDate(200)",
        ).forEach((k) => kids.push({ id: kids.length + 1, parent_id: p.id, ...k }));
      if (run.format === "sql") {
        const { insertSql } = await import("../core/sqlgen");
        return text(
          insertSql("postgresql", "parents", parents, 50) + "\n" + insertSql("postgresql", "children", kids, 50),
          "relationship.sql",
          { seed: run.seed },
          "application/sql",
        );
      }
      if (run.format === "csv") {
        const { serialize } = await import("../core/format");
        return text(
          `# parents\n${serialize(parents, "csv")}\n\n# children\n${serialize(kids, "csv")}`,
          "relationship.csv",
          { seed: run.seed },
          "text/csv",
        );
      }
      return text(
        JSON.stringify({ parents, children: kids }, null, 2),
        "relationship.json",
        { seed: run.seed, parents: parents.length, children: kids.length },
        "application/json",
      );
    },
  },
  "weighted-data-generator": {
    options: [
      { name: "input", type: "textarea" },
      n("count", 20, 1, 50000),
      txt("seed"),
      txt("column", "tier"),
      sel("format", ["json", "csv", "markdown", "jsonl"], "json"),
    ],
    input: true,
    samples: [
      { input: "basic:70\npremium:25\nvip:5", count: 40, seed: "demo", column: "tier" },
      { input: "KH:6\nTH:2\nVN:2", count: 20, seed: "geo", column: "country", format: "csv" },
    ],
    related: ["random-weighted-value-generator", "weighted-sample-generator", "custom-dataset-builder"],
    refs: ["distributions"],
    what: ["records with a weighted column plus an observed distribution", "កំណត់ត្រាមានជួរឈរទម្ងន់ និងការចែកចាយដែលបានសង្កេត"],
    run: async (o, input) => {
      const items = input
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const k = l.lastIndexOf(":");
          return k < 0 ? ([l, 1] as [string, number]) : ([l.slice(0, k), Number(l.slice(k + 1))] as [string, number]);
        });
      if (!items.length || items.some(([, w]) => !(w >= 0)) || items.every(([, w]) => w === 0)) fail("inputRequired");
      const run = startRun(o, { count: 20, format: "json" });
      const col = o.str("column", "tier") || "tier";
      const base = makeRows(run, "id:seq(1),name:fullNameLatin");
      const rows = base.map((r, i) => ({ ...r, [col]: items[run.rng.fork(`w${i}`).weighted(items.map((x) => x[1]))][0] }));
      return emit(rows, run, "weighted", Object.fromEntries(items.map(([k]) => [k, rows.filter((r) => r[col] === k).length])));
    },
  },
  "sequential-data-generator": {
    options: [
      n("count", 10, 1, 50000),
      n("start", 1),
      n("step", 1),
      txt("prefix", "INV-"),
      n("pad", 5, 0, 20),
      txt("suffix", ""),
      sel("format", LIST_FORMATS, "lines"),
    ],
    samples: [
      { count: 5, start: 1, step: 1, prefix: "INV-", pad: 5 },
      { count: 5, start: 100, step: 10, prefix: "", pad: 0, format: "json" },
    ],
    related: ["random-sequence-generator", "unique-value-generator", "database-primary-key-generator"],
    refs: ["random"],
    what: ["sequential codes with prefix, padding and step", "កូដតាមលំដាប់ដែលមានបុព្វបទ ការបំពេញ និងជំហាន"],
    run: (o) => {
      const run = startRun(o, { count: 10, format: "lines" });
      const [s, st, pad] = [o.num("start", 1), o.num("step", 1), o.int("pad", 5, 0, 20)];
      return emitValues(
        Array.from(
          { length: run.count },
          (_, i) => `${o.str("prefix", "INV-")}${String(s + i * st).padStart(pad, "0")}${o.str("suffix", "")}`,
        ),
        run,
        "sequence",
      );
    },
  },
  "unique-value-generator": {
    options: [
      n("count", 10, 1, 50000),
      txt("seed"),
      txt("field", "username"),
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      sel("format", LIST_FORMATS, "lines"),
    ],
    samples: [
      { count: 8, seed: "demo", field: "username" },
      { count: 6, seed: "khmer", locale: "kh", field: "firstName", format: "json" },
    ],
    related: ["random-unique-value-generator", "database-unique-value-generator", "duplicate-data-generator"],
    refs: ["faker"],
    what: ["guaranteed-unique values of any field type", "តម្លៃមិនស្ទួនដោយធានា នៃប្រភេទវាលណាមួយ"],
    run: (o) => {
      const run = startRun(o, { count: 10, format: "lines" });
      const f = (o.str("field", "username") ?? "username").trim();
      const seen = new Set<string>();
      const out: unknown[] = [];
      for (let attempt = 0; out.length < run.count; attempt++) {
        if (attempt > run.count * 20 + 200) fail("notEnoughUnique", { what: `${run.count} unique values (found ${seen.size})` });
        const v = makeRows({ ...run, count: 1, rng: run.rng.fork(`u${attempt}`) }, `v:${f}`)[0].v;
        const k = JSON.stringify(v);
        if (!seen.has(k)) {
          seen.add(k);
          out.push(v);
        }
      }
      return emitValues(out, run, "unique");
    },
  },
  "reproducible-dataset-generator": {
    ...rec({
      fields: DEFAULT,
      count: 10,
      what: ["datasets that repeat exactly, with a checksum to prove it", "សំណុំទិន្នន័យដែលធ្វើម្តងទៀតដូចគ្នា ជាមួយ checksum បញ្ជាក់"],
      related: ["seed-based-random-generator", "regression-test-data-generator", "custom-dataset-builder"],
      refs: ["random"],
      name: "reproducible",
    }),
    samples: [
      { count: 5, seed: "release-1", fields: DEFAULT },
      { count: 5, seed: "release-1", locale: "kh", fields: DEFAULT },
    ],
  },
  "multi-language-dataset-generator": {
    options: [
      n("count", 5, 1, 5000),
      txt("seed"),
      txt("languages", "en,kh,zh,ja,ko"),
      txt("fields", "id:seq(1),name:fullName,city,greeting:sentence(4)"),
      OUT,
    ],
    samples: [
      { count: 3, seed: "demo", languages: "en,kh", fields: "id:seq(1),name:fullName,city" },
      { count: 2, seed: "all", languages: "en,kh,zh,ja,ko", fields: "id:seq(1),name:fullName,city" },
    ],
    related: ["country-specific-dataset-generator", "multilingual-test-data-generator", "custom-dataset-builder"],
    refs: ["unicode"],
    what: ["the same records in several languages", "កំណត់ត្រាដូចគ្នាក្នុងភាសាច្រើន"],
    run: async (o) => {
      const run = startRun(o, { count: 5, format: "json" });
      const langs = (o.str("languages", "en,kh") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const l of langs) if (!["en", "kh", "zh", "ja", "ko"].includes(l)) fail("badFormat", { format: l });
      if (!langs.length) fail("inputRequired");
      const fields = o.str("fields", "") || "id:seq(1),name:fullName,city";
      return emit(
        langs.flatMap((l) => makeRows({ ...run, rng: run.rng.fork(`l${l}`) }, fields, l as "en").map((r) => ({ language: l, ...r }))),
        run,
        "multilingual",
      );
    },
  },
  "country-specific-dataset-generator": {
    options: [
      n("count", 10, 1, 50000),
      txt("seed"),
      sel(
        "country",
        B.COUNTRIES.map((c) => c.iso2),
        "KH",
      ),
      OUT,
    ],
    samples: [
      { count: 5, seed: "demo", country: "KH" },
      { count: 5, seed: "thai", country: "TH", format: "csv" },
    ],
    related: ["multi-language-dataset-generator", "cambodia-address-generator", "international-address-generator"],
    refs: ["iso3166"],
    what: ["records following one country's conventions", "កំណត់ត្រាតាមអនុសញ្ញារបស់ប្រទេសមួយ"],
    run: async (o) => {
      const run = startRun(o, { count: 10, format: "json" });
      const c = B.COUNTRIES.find((x) => x.iso2 === o.str("country", "KH")) ?? B.COUNTRIES[0];
      const loc = c.iso2 === "KH" ? "kh" : c.iso2 === "CN" ? "zh" : c.iso2 === "JP" ? "ja" : c.iso2 === "KR" ? "ko" : "en";
      const rows = makeRows({ ...run, loc }, "id:seq(1),name:fullName,email,dob", loc).map((r, i) => {
        const x = run.rng.fork(`cs${i}`);
        const kh = c.iso2 === "KH";
        return {
          ...r,
          country: c.name,
          countryCode: c.iso2,
          // Cambodia uses real operator prefixes (the "kh" phone field); other countries keep a generic shape.
          phone: kh
            ? String(makeRows({ ...run, count: 1, rng: x.fork("phone") }, "p:khPhone", "kh")[0].p)
            : `+${c.call} ${x.int(10, 99)} ${x.int(100, 999)} ${x.int(100, 999)}`,
          city: kh ? x.pick(B.PROVINCES).split("|")[0] : x.pick(B.CITIES).split("|")[0],
          currency: c.currency,
          timezone: c.tz,
          ...(kh ? { province: x.pick(B.PROVINCES).split("|")[0] } : {}),
        };
      });
      return emit(rows, run, `country-${c.iso2.toLowerCase()}`);
    },
  },
  "multi-table-dataset-generator": {
    ...databaseTools["database-schema-test-data-generator"],
    related: ["relationship-based-data-generator", "database-schema-test-data-generator", "relational-data-generator"],
  },
  "bulk-record-generator": rec({
    fields: DEFAULT,
    count: 1000,
    what: ["bulk records (up to 50,000) in any format", "កំណត់ត្រាច្រើន (រហូតដល់ ៥០,០០០) ក្នុងទម្រង់ណាមួយ"],
    related: ["large-dataset-generator", "custom-dataset-builder", "bulk-json-generator"],
    name: "bulk",
  }),
  "bulk-json-generator": bulk(
    "json",
    ["bulk JSON arrays", "អារេ JSON ច្រើន"],
    ["bulk-csv-generator", "json-array-generator", "bulk-record-generator"],
    "json",
  ),
  "bulk-csv-generator": bulk(
    "csv",
    ["bulk CSV files", "ឯកសារ CSV ច្រើន"],
    ["bulk-json-generator", "csv-data-generator", "bulk-excel-generator"],
    "csv",
  ),
  "bulk-excel-generator": bulk(
    "xlsx",
    ["bulk Excel workbooks", "សៀវភៅ Excel ច្រើន"],
    ["bulk-csv-generator", "excel-data-generator", "test-excel-file-generator"],
    "excel",
  ),
  "bulk-sql-generator": bulk(
    "sql",
    ["bulk SQL INSERT statements", "ពាក្យបញ្ជា SQL INSERT ច្រើន"],
    ["sql-bulk-insert-generator", "bulk-json-generator", "database-seeder-generator"],
    "sql",
  ),
  "bulk-xml-generator": bulk(
    "xml",
    ["bulk XML documents", "ឯកសារ XML ច្រើន"],
    ["bulk-json-generator", "xml-data-generator", "bulk-yaml-generator"],
    "xml",
  ),
  "bulk-yaml-generator": bulk(
    "yaml",
    ["bulk YAML documents", "ឯកសារ YAML ច្រើន"],
    ["bulk-json-generator", "yaml-data-generator", "bulk-xml-generator"],
    "yaml",
  ),

  "dataset-preview-tool": dataTool({
    what: ["a preview with column types", "ការមើលជាមុនជាមួយប្រភេទជួរឈរ"],
    related: ["dataset-statistics-analyzer", "dataset-validator", "dataset-importer"],
    name: "preview",
    extra: [n("rows", 10, 1, 1000)],
    sample: SAMPLE_CSV,
    so: { rows: 3 },
    run: (rows, o) => rows.slice(0, o.int("rows", 10, 1, 1000)),
  }),
  "dataset-validator": dataTool({
    what: ["checks of a dataset against column rules", "ការត្រួតពិនិត្យសំណុំទិន្នន័យតាមច្បាប់ជួរឈរ"],
    related: ["dataset-statistics-analyzer", "dataset-duplicate-checker", "invalid-data-generator"],
    name: "validation",
    extra: [{ name: "rules", type: "textarea", default: "id required unique\nemail pattern=^[^@\\s]+@[^@\\s]+$\nage min=18 max=65" }],
    sample: SAMPLE_CSV,
    so: { rules: "id required unique\nemail pattern=^[^@\\s]+@[^@\\s]+$\nage min=18 max=65" },
    so2: { rules: "name required\ncity required" },
    run: (rows, o) => {
      const rules = (o.str("rules", "") ?? "")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const all = cols(rows);
      const out: Row[] = [];
      for (const rule of rules) {
        const [col, ...opts] = rule.split(/\s+/);
        if (!all.includes(col)) fail("unknownColumn", { column: col });
        const vals = rows.map((r) => r[col]);
        const issues: string[] = [];
        for (const op of opts) {
          const [k, v] = op.split(/=(.*)/s);
          if (k === "required") vals.forEach((x, i) => (x === null || x === undefined || x === "") && issues.push(`row ${i + 1}: empty`));
          else if (k === "unique") {
            const seen = new Set<string>();
            vals.forEach((x, i) => {
              const s = String(x);
              if (seen.has(s)) issues.push(`row ${i + 1}: duplicate "${s}"`);
              seen.add(s);
            });
          } else if (k === "type")
            vals.forEach((x, i) => {
              const ok =
                v === "number"
                  ? !Number.isNaN(num(x))
                  : v === "integer"
                    ? Number.isInteger(num(x))
                    : v === "boolean"
                      ? ["true", "false", "0", "1"].includes(String(x))
                      : true;
              if (!ok) issues.push(`row ${i + 1}: not ${v}`);
            });
          else if (k === "min") vals.forEach((x, i) => !(num(x) >= Number(v)) && issues.push(`row ${i + 1}: ${String(x)} < ${v}`));
          else if (k === "max") vals.forEach((x, i) => !(num(x) <= Number(v)) && issues.push(`row ${i + 1}: ${String(x)} > ${v}`));
          else if (k === "pattern") {
            let re: RegExp;
            try {
              re = new RegExp(v);
            } catch {
              fail("invalidPattern", { detail: v });
            }
            vals.forEach((x, i) => !re.test(String(x ?? "")) && issues.push(`row ${i + 1}: "${String(x)}" does not match`));
          } else fail("badField", { field: op });
        }
        out.push({
          column: col,
          rule: opts.join(" "),
          status: issues.length ? "fail" : "pass",
          issues: issues.length,
          details: issues.slice(0, 5).join("; "),
        });
      }
      return out.length ? out : [{ column: "-", rule: "(none)", status: "no rules", issues: 0, details: "" }];
    },
  }),
  "dataset-statistics-analyzer": dataTool({
    what: ["per-column statistics", "ស្ថិតិតាមជួរឈរ"],
    related: ["dataset-validator", "dataset-preview-tool", "statistical-dataset-generator"],
    name: "statistics",
    sample: SAMPLE_JSON,
    sample2: SAMPLE_CSV,
    run: (rows) =>
      cols(rows).map((c) => {
        const v = rows.map((r) => r[c]);
        const nn = v.filter((x) => x !== null && x !== undefined && x !== "");
        const ns = nn.map(num).filter((x) => !Number.isNaN(x));
        const freq = new Map<string, number>();
        nn.forEach((x) => freq.set(String(x), (freq.get(String(x)) ?? 0) + 1));
        const top = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];
        const mean = ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : null;
        return {
          column: c,
          count: v.length,
          empty: v.length - nn.length,
          distinct: freq.size,
          numeric: ns.length === nn.length && nn.length > 0,
          min: ns.length ? Math.min(...ns) : null,
          max: ns.length ? Math.max(...ns) : null,
          mean: mean === null ? null : +mean.toFixed(4),
          mostCommon: top ? `${top[0]} (${top[1]})` : null,
        };
      }),
  }),
  "dataset-duplicate-checker": dataTool({
    what: ["duplicate rows by key columns", "ជួរស្ទួនតាមជួរឈរគន្លឹះ"],
    related: ["duplicate-data-generator", "dataset-validator", "unique-value-generator"],
    name: "duplicates",
    extra: [txt("keys", "")],
    sample: SAMPLE_CSV,
    so: { keys: "name,email" },
    so2: { keys: "" },
    run: (rows, o) => {
      const all = cols(rows);
      const keys = wanted(o, "keys", all);
      const k = keys.length ? keys : all;
      const groups = new Map<string, number[]>();
      rows.forEach((r, i) => {
        const key = JSON.stringify(k.map((c) => r[c]));
        groups.set(key, [...(groups.get(key) ?? []), i + 1]);
      });
      const dups = [...groups.entries()].filter(([, v]) => v.length > 1);
      return dups.length
        ? dups.map(([key, v]) => ({ key: key, rows: v.join(","), count: v.length }))
        : [{ key: "-", rows: "", count: 0, note: notice("no duplicates found", "រកមិនឃើញទិន្នន័យស្ទួនទេ") }];
    },
  }),
  "dataset-comparison-tool": {
    options: [{ name: "input", type: "textarea" }, txt("key", "id"), sel("format", ["json", "csv", "markdown", "yaml"], "json")],
    input: true,
    samples: [
      {
        input:
          "id,name,city\n1,Sokha,Phnom Penh\n2,Dara,Siem Reap\n3,Mey,Kampot\n---\nid,name,city\n1,Sokha,Phnom Penh\n2,Dara,Battambang\n4,Vanna,Kep",
        key: "id",
      },
      { input: '[{"id":1,"v":"a"},{"id":2,"v":"b"}]\n---\n[{"id":2,"v":"B"},{"id":3,"v":"c"}]', key: "id", format: "markdown" },
    ],
    related: ["dataset-merger", "dataset-duplicate-checker", "dataset-validator"],
    refs: ["csv"],
    what: ["a diff of two datasets by key", "ភាពខុសគ្នារវាងសំណុំទិន្នន័យពីរតាមគន្លឹះ"],
    run: async (o, input) => {
      const [a, b] = splitTwo(input).map(parseRows);
      const key = o.str("key", "id") ?? "id";
      if (!cols(a).includes(key) || !cols(b).includes(key)) fail("unknownColumn", { column: key });
      const ma = new Map(a.map((r) => [String(r[key]), r])),
        mb = new Map(b.map((r) => [String(r[key]), r]));
      const out: Row[] = [];
      for (const [k, r] of ma) {
        const q = mb.get(k);
        if (!q) out.push({ key: k, status: "removed", detail: "" });
        else {
          const ch = cols([r, q]).filter((c) => String(r[c]) !== String(q[c]));
          if (ch.length)
            out.push({ key: k, status: "changed", detail: ch.map((c) => `${c}: ${String(r[c])} -> ${String(q[c])}`).join("; ") });
        }
      }
      for (const k of mb.keys()) if (!ma.has(k)) out.push({ key: k, status: "added", detail: "" });
      const run = startRun(o, { count: 1, format: "json" });
      return emit(out.length ? out : [{ key: "-", status: "identical", detail: "" }], run, "comparison");
    },
  },
  "dataset-anonymizer": dataTool({
    what: ["anonymized datasets (personal columns replaced by synthetic values)", "សំណុំទិន្នន័យអនាមិក (ជួរឈរផ្ទាល់ខ្លួនជំនួសដោយតម្លៃសំយោគ)"],
    related: ["dataset-masking-tool", "dataset-pseudonymization-tool", "database-anonymized-data-generator"],
    name: "anonymized",
    extra: [txt("columns", "")],
    sample: SAMPLE_JSON,
    so: { columns: "" },
    so2: { columns: "name,email" },
    run: (rows, o, run) => {
      const all = cols(rows);
      const pick = wanted(o, "columns", all);
      const map = new Map<string, string>();
      for (const c of pick.length ? pick : all) {
        const m = PII.find(([re]) => re.test(c));
        if (m) map.set(c, m[1]);
      }
      if (!map.size) fail("unknownColumn", { column: "(no personal-looking column found, name the columns)" });
      const fakes = new Map(
        [...map].map(([c, t]) => [c, makeRows({ ...run, count: rows.length, rng: run.rng.fork(`an${c}`) }, `v:${t}`).map((r) => r.v)]),
      );
      return rows.map((r, i) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, fakes.has(k) ? fakes.get(k)![i] : v])));
    },
  }),
  "dataset-masking-tool": dataTool({
    what: ["masked columns (keep a few characters)", "ជួរឈរបិទបាំង (រក្សាតួអក្សរខ្លះ)"],
    related: ["dataset-anonymizer", "dataset-pseudonymization-tool", "data-masking-reference"],
    name: "masked",
    extra: [txt("columns", "email,phone"), n("keepStart", 1, 0, 20), n("keepEnd", 2, 0, 20), txt("maskChar", "*")],
    sample: SAMPLE_JSON,
    so: { columns: "email,phone", keepStart: 1, keepEnd: 2, maskChar: "*" },
    so2: { columns: "name", keepStart: 1, keepEnd: 0, maskChar: "#" },
    run: (rows, o) => {
      const pick = wanted(o, "columns", cols(rows));
      if (!pick.length) fail("unknownColumn", { column: "(columns)" });
      const [ks, ke] = [o.int("keepStart", 1, 0, 20), o.int("keepEnd", 2, 0, 20)];
      const mc = (o.str("maskChar", "*") || "*")[0];
      return rows.map((r) =>
        Object.fromEntries(
          Object.entries(r).map(([k, v]) => {
            if (!pick.includes(k) || v === null || v === undefined) return [k, v];
            const ch = [...String(v)];
            return [
              k,
              ch.length <= ks + ke
                ? mc.repeat(ch.length)
                : ch.slice(0, ks).join("") + mc.repeat(ch.length - ks - ke) + ch.slice(ch.length - ke).join(""),
            ];
          }),
        ),
      );
    },
  }),
  "dataset-pseudonymization-tool": dataTool({
    what: ["stable pseudonyms (same input, same token)", "ឈ្មោះក្លែងដែលស្ថិរភាព (ធាតុចូលដូចគ្នា ថូខឹនដូចគ្នា)"],
    related: ["dataset-anonymizer", "dataset-masking-tool", "data-pseudonymization-reference"],
    name: "pseudonymized",
    extra: [txt("columns", "name,email"), txt("salt", "demo-salt")],
    sample: SAMPLE_JSON,
    so: { columns: "name,email", salt: "demo-salt" },
    so2: { columns: "email", salt: "other" },
    run: (rows, o) => {
      const pick = wanted(o, "columns", cols(rows));
      if (!pick.length) fail("unknownColumn", { column: "(columns)" });
      const salt = o.str("salt", "demo-salt") ?? "";
      return rows.map((r) =>
        Object.fromEntries(
          Object.entries(r).map(([k, v]) => [
            k,
            pick.includes(k) && v !== null && v !== undefined ? `${k.slice(0, 4).toLowerCase()}_${hash(`${salt}|${k}|${String(v)}`)}` : v,
          ]),
        ),
      );
    },
  }),
  "dataset-shuffler": dataTool({
    what: ["shuffled rows (seeded)", "ជួរដែលលាយ (មានគ្រាប់ពូជ)"],
    related: ["dataset-splitter", "random-sample-generator", "dataset-merger"],
    name: "shuffled",
    sample: SAMPLE_CSV,
    run: (rows, _o, run) => run.rng.shuffle(rows),
  }),
  "dataset-splitter": {
    options: [
      { name: "input", type: "textarea" },
      txt("seed"),
      n("trainPercent", 70, 0, 100),
      n("testPercent", 20, 0, 100),
      sel("output", ["column", "zip"], "column"),
      sel("format", ["json", "csv", "jsonl", "tsv"], "csv"),
    ],
    input: true,
    samples: [
      { input: SAMPLE_CSV, seed: "demo", trainPercent: 50, testPercent: 25, output: "column", format: "csv" },
      { input: SAMPLE_CSV, seed: "zip", trainPercent: 50, testPercent: 25, output: "zip", format: "csv" },
    ],
    related: ["dataset-shuffler", "dataset-merger", "classification-dataset-generator"],
    refs: ["csv", "zip"],
    what: ["train, test and validation splits", "ការបំបែក train, test និង validation"],
    run: async (o, input) => {
      const rows = parseRows(input);
      const run = startRun(o, { count: 1, format: "csv" });
      const [tr, te] = [o.num("trainPercent", 70, 0, 100), o.num("testPercent", 20, 0, 100)];
      if (tr + te > 100) fail("rangeOrder", { min: tr, max: 100 - te });
      const sh = run.rng.shuffle(rows);
      const a = Math.round((sh.length * tr) / 100),
        b = a + Math.round((sh.length * te) / 100);
      const parts: Record<string, Row[]> = { train: sh.slice(0, a), test: sh.slice(a, b), validation: sh.slice(b) };
      if (o.str("output", "column") === "column")
        return emit(
          Object.entries(parts).flatMap(([k, v]) => v.map((r) => ({ ...r, split: k }))),
          run,
          "split",
        );
      const { serialize } = await import("../core/format");
      const ext = run.format === "json" ? "json" : run.format === "jsonl" ? "jsonl" : run.format;
      const files = Object.fromEntries(
        Object.entries(parts).map(([k, v]) => [`${k}.${ext}`, serialize(v, run.format as "csv", {}) + "\n"]),
      );
      return new FileOut(new Blob([(await zipBytes(files)) as BlobPart], { type: "application/zip" }), "split.zip", {
        train: parts.train.length,
        test: parts.test.length,
        validation: parts.validation.length,
      });
    },
  },
  "dataset-merger": {
    options: [
      { name: "input", type: "textarea" },
      txt("key", ""),
      sel("mode", ["append", "join"], "append"),
      sel("format", ["json", "csv", "jsonl", "markdown", "xlsx"], "json"),
    ],
    input: true,
    samples: [
      { input: "id,name\n1,Sokha\n2,Dara\n---\nid,name\n3,Mey\n4,Vanna", key: "", mode: "append" },
      { input: "id,name\n1,Sokha\n2,Dara\n---\nid,city\n1,Phnom Penh\n2,Siem Reap", key: "id", mode: "join", format: "csv" },
    ],
    related: ["dataset-comparison-tool", "dataset-splitter", "dataset-importer"],
    refs: ["csv"],
    what: ["merged datasets (append or join by key)", "សំណុំទិន្នន័យបញ្ចូលគ្នា (បន្ថែម ឬភ្ជាប់តាមគន្លឹះ)"],
    run: async (o, input) => {
      const [a, b] = splitTwo(input).map(parseRows);
      const run = startRun(o, { count: 1, format: "json" });
      if (o.str("mode", "append") === "append") return emit([...a, ...b], run, "merged");
      const key = o.str("key", "") ?? "";
      if (!cols(a).includes(key) || !cols(b).includes(key)) fail("unknownColumn", { column: key || "(key)" });
      const mb = new Map(b.map((r) => [String(r[key]), r]));
      return emit(
        a.map((r) => ({ ...r, ...(mb.get(String(r[key])) ?? {}) })),
        run,
        "merged",
      );
    },
  },
  "dataset-importer": dataTool({
    what: ["imported CSV, TSV, JSON or JSON Lines as typed rows", "នាំចូល CSV TSV JSON ឬ JSON Lines ជាជួរមានប្រភេទ"],
    related: ["dataset-exporter", "dataset-preview-tool", "dataset-validator"],
    name: "imported",
    extra: [{ name: "detectTypes", type: "boolean", default: true }],
    sample: SAMPLE_CSV,
    sample2: SAMPLE_JSON,
    run: (rows, o) =>
      o.bool("detectTypes", true)
        ? rows.map((r) =>
            Object.fromEntries(
              Object.entries(r).map(([k, v]) => [
                k,
                typeof v === "string"
                  ? v === "true"
                    ? true
                    : v === "false"
                      ? false
                      : v === ""
                        ? null
                        : v.trim() !== "" && Number.isFinite(Number(v)) && !/^0\d/.test(v)
                          ? Number(v)
                          : v
                  : v,
              ]),
            ),
          )
        : rows,
  }),
  "dataset-exporter": dataTool({
    what: ["datasets exported to any format", "សំណុំទិន្នន័យនាំចេញជាទម្រង់ណាមួយ"],
    related: ["dataset-importer", "bulk-record-generator", "excel-data-generator"],
    name: "exported",
    extra: [txt("table", "data")],
    sample: SAMPLE_CSV,
    so: { format: "sql", table: "people" },
    so2: { format: "xlsx", table: "people" },
    run: (rows) => rows,
  }),
};
