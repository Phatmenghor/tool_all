/* Structured Data Generators: JSON, XML, YAML, TOML, CSV, Excel, tables, trees, graphs, matrices, custom schemas, templates and related tables. */
import { FORMAT_EXT, serialize, type Format, type Row } from "../core/format";
import { fromSchema, schemaFromXsd } from "../core/jsonschema";
import { renderTemplate } from "../core/template";
import { rowGenerator } from "../core/rows";
import { emit, fail, makeRows, parseFields, startRun, sel, text, type DgOption, type Run } from "../core/spec";
import { fieldFn, type Ctx } from "../core/fields";
import { emitValues, list, records, LIST_FORMATS, type Body } from "./build";

const n = (name: string, def: number, min = 1, max = 100000): DgOption => ({ name, type: "number", default: def, min, max });
const DEFAULT = "id,name:fullName,email,city,amount:decimal(1;500;2),active:boolean,created:date";

const oneFormat = (
  format: string,
  what: [string, string],
  related: string[],
  name: string,
  fields = DEFAULT,
  extra: DgOption[] = [],
): Body =>
  records({
    fields,
    formats: [format],
    format,
    what,
    related,
    name,
    extra,
    refs: format === "csv" || format === "tsv" ? ["csv"] : ["faker"],
  });

/** A nested object whose leaves come from seeded fields. */
function nested(r: ReturnType<Run["rng"]["fork"]>, depth: number, breadth: number, run: Run, level = 0): unknown {
  const c: Ctx = { r, loc: run.loc, i: 0, row: {}, memo: {}, anchor: run.anchor, args: [] };
  const leaf = () =>
    r.pick([
      () => fieldFn("word")(c),
      () => fieldFn("int")(c),
      () => fieldFn("boolean")(c),
      () => fieldFn("email")(c),
      () => fieldFn("date")(c),
    ])();
  if (level >= depth) return leaf();
  const out: Record<string, unknown> = {};
  for (let i = 0; i < breadth; i++)
    out[`${fieldFn("word")(c)}${i}`] =
      r.bool(0.35) && level < depth - 1
        ? [nested(r.fork(`a${i}`), depth, breadth, run, level + 1), nested(r.fork(`b${i}`), depth, breadth, run, level + 1)]
        : nested(r.fork(`n${i}`), depth, breadth, run, level + 1);
  return out;
}

const rawText = (v: unknown, name: string, run: Run, ext = "json"): ReturnType<typeof text> =>
  text(typeof v === "string" ? v : JSON.stringify(v, null, 2), `${name}.${ext}`, { seed: run.seed });
const treeOpts = [n("depth", 3, 1, 8), n("breadth", 3, 1, 8)];

function tree(run: Run, depth: number, breadth: number, prefix = "", level = 0, ids = { n: 0 }): Record<string, unknown> {
  const c: Ctx = { r: run.rng.fork(`t${level}${prefix}`), loc: run.loc, i: 0, row: {}, memo: {}, anchor: run.anchor, args: [] };
  const id = ++ids.n;
  const node: Record<string, unknown> = { id, name: String(fieldFn("word")(c)) + id };
  if (level < depth) node.children = Array.from({ length: breadth }, (_, i) => tree(run, depth, breadth, `${prefix}/${i}`, level + 1, ids));
  return node;
}
function asciiTree(node: Record<string, unknown>, prefix = "", last = true, root = true): string[] {
  const line = root ? String(node.name) : `${prefix}${last ? "└── " : "├── "}${String(node.name)}`;
  const kids = (node.children as Record<string, unknown>[] | undefined) ?? [];
  return [line, ...kids.flatMap((k, i) => asciiTree(k, root ? "" : prefix + (last ? "    " : "│   "), i === kids.length - 1, false))];
}

function parseSpecText(input: string): string {
  const t = input.trim();
  if (!t) fail("inputRequired");
  return t
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join(",");
}

export const structuredTools: Record<string, Body> = {
  "json-array-generator": oneFormat(
    "json",
    ["JSON arrays of records", "អារេ JSON នៃកំណត់ត្រា"],
    ["json-object-generator", "json-lines-generator", "random-array-generator"],
    "array",
  ),
  "json-object-generator": records({
    fields: "id:uuid,name:fullName,email,address:city,active:boolean",
    count: 1,
    formats: ["json"],
    format: "json",
    what: ["JSON objects", "វត្ថុ JSON"],
    related: ["json-array-generator", "json-nested-object-generator", "random-object-generator"],
    refs: ["jsonschema"],
    name: "object",
    post: (rows) => (rows.length === 1 ? rows : rows),
  }),
  "json-nested-object-generator": {
    options: [n("count", 1, 1, 200), { name: "seed", type: "text", default: "" }, localeOptNoDefault(), ...treeOpts],
    samples: [
      { count: 1, seed: "demo", depth: 2, breadth: 2 },
      { count: 2, seed: "deep", depth: 3, breadth: 3, locale: "kh" },
    ],
    related: ["nested-data-generator", "json-object-generator", "hierarchical-data-generator"],
    refs: ["jsonschema"],
    what: ["nested JSON objects", "វត្ថុ JSON ជាន់គ្នា"],
    run: (o) => {
      const run = startRun(o, { count: 1 });
      const out = Array.from({ length: run.count }, (_, i) =>
        nested(run.rng.fork(`o${i}`), o.int("depth", 3, 1, 8), o.int("breadth", 3, 1, 8), run),
      );
      return rawText(run.count === 1 ? out[0] : out, "nested", run);
    },
  },
  "json-schema-data-generator": {
    options: [n("count", 3, 1, 5000), { name: "seed", type: "text", default: "" }, { name: "input", type: "textarea" }],
    input: true,
    samples: [
      {
        input:
          '{"type":"object","required":["id","email"],"properties":{"id":{"type":"integer","minimum":1,"maximum":999},"email":{"type":"string","format":"email"},"tags":{"type":"array","items":{"type":"string"},"minItems":1,"maxItems":3}}}',
        count: 3,
        seed: "demo",
      },
      {
        input:
          '{"type":"object","properties":{"code":{"type":"string","pattern":"[A-Z]{2}-\\\\d{3}"},"status":{"enum":["new","paid","shipped"]}}}',
        count: 4,
        seed: "codes",
      },
    ],
    related: ["json-schema-generator", "json-array-generator", "openapi-schema-data-generator"],
    refs: ["jsonschema"],
    what: ["JSON documents that match a JSON Schema", "ឯកសារ JSON ដែលត្រូវនឹង JSON Schema"],
    run: (o, input) => {
      if (!input.trim()) fail("inputRequired");
      let schema: unknown;
      try {
        schema = JSON.parse(input);
      } catch {
        fail("invalidJson");
      }
      const run = startRun(o, { count: 3 });
      return rawText(
        Array.from({ length: run.count }, (_, i) => fromSchema(schema, run.rng.fork(`s${i}`))),
        "schema-data",
        run,
      );
    },
  },
  "json-lines-generator": oneFormat(
    "jsonl",
    ["JSON Lines records", "កំណត់ត្រា JSON Lines"],
    ["json-array-generator", "bulk-json-generator", "structured-log-generator"],
    "lines",
  ),
  "xml-data-generator": oneFormat(
    "xml",
    ["XML records", "កំណត់ត្រា XML"],
    ["xml-schema-data-generator", "soap-mock-data-generator", "bulk-xml-generator"],
    "xml-data",
  ),
  "xml-schema-data-generator": {
    options: [n("count", 3, 1, 5000), { name: "seed", type: "text", default: "" }, { name: "input", type: "textarea" }],
    input: true,
    samples: [
      {
        input:
          '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:element name="person"><xs:complexType><xs:sequence><xs:element name="name" type="xs:string"/><xs:element name="age" type="xs:integer"/><xs:element name="born" type="xs:date"/></xs:sequence></xs:complexType></xs:element></xs:schema>',
        count: 2,
        seed: "demo",
      },
      {
        input:
          '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:element name="item"><xs:complexType><xs:sequence><xs:element name="sku" type="xs:string"/><xs:element name="price" type="xs:decimal"/><xs:element name="active" type="xs:boolean"/></xs:sequence></xs:complexType></xs:element></xs:schema>',
        count: 3,
        seed: "items",
      },
    ],
    related: ["xml-data-generator", "json-schema-data-generator", "soap-mock-data-generator"],
    refs: ["jsonschema"],
    what: ["XML documents from an XSD", "ឯកសារ XML ពី XSD"],
    run: (o, input) => {
      if (!input.trim()) fail("inputRequired");
      const schema = schemaFromXsd(input);
      const run = startRun(o, { count: 3 });
      const root = String(schema["x-root"]);
      const rows: Row[] = Array.from(
        { length: run.count },
        (_, i) => fromSchema({ ...schema, "x-root": undefined }, run.rng.fork(`x${i}`)) as Row,
      );
      const xml = serialize(rows, "xml", { root: `${root}s` })
        .replaceAll("<record>", `<${root}>`)
        .replaceAll("</record>", `</${root}>`);
      return text(xml, "schema-data.xml", { seed: run.seed }, "application/xml");
    },
  },
  "yaml-data-generator": oneFormat(
    "yaml",
    ["YAML records", "កំណត់ត្រា YAML"],
    ["toml-data-generator", "bulk-yaml-generator", "application-configuration-generator"],
    "yaml-data",
  ),
  "toml-data-generator": oneFormat(
    "toml",
    ["TOML records", "កំណត់ត្រា TOML"],
    ["yaml-data-generator", "application-configuration-generator", "json-array-generator"],
    "toml-data",
    "id,name:fullName,email,active:boolean,created:date",
  ),
  "csv-data-generator": oneFormat(
    "csv",
    ["CSV rows", "ជួរ CSV"],
    ["tsv-data-generator", "bulk-csv-generator", "invalid-csv-generator"],
    "csv-data",
    DEFAULT,
    [{ name: "header", type: "boolean", default: true }],
  ),
  "tsv-data-generator": oneFormat(
    "tsv",
    ["TSV rows", "ជួរ TSV"],
    ["csv-data-generator", "excel-data-generator", "bulk-csv-generator"],
    "tsv-data",
    DEFAULT,
    [{ name: "header", type: "boolean", default: true }],
  ),
  "excel-data-generator": oneFormat(
    "xlsx",
    ["Excel workbook rows", "ជួរសៀវភៅ Excel"],
    ["bulk-excel-generator", "test-excel-file-generator", "csv-data-generator"],
    "excel-data",
  ),
  "html-table-data-generator": oneFormat(
    "html",
    ["HTML table markup", "តារាង HTML"],
    ["markdown-table-data-generator", "random-html-generator", "csv-data-generator"],
    "html-table",
  ),
  "markdown-table-data-generator": oneFormat(
    "markdown",
    ["Markdown tables", "តារាង Markdown"],
    ["html-table-data-generator", "random-markdown-generator", "csv-data-generator"],
    "markdown-table",
  ),
  "key-value-data-generator": list({
    extra: [sel("style", ["env", "properties", "json", "yaml", "ini"], "env"), { name: "prefix", type: "text", default: "APP_" }],
    what: ["key-value pairs", "គូសោ-តម្លៃ"],
    format: "lines",
    gen: () => "",
    finish: (_v, run) => {
      const style = run.o.str("style", "env");
      const prefix = run.o.str("prefix", "APP_") ?? "";
      const pairs = makeRows(run, "k:word,v:string(10)").map((r, i) => [`${prefix}${String(r.k).toUpperCase()}_${i + 1}`, String(r.v)]);
      if (style === "json") return [JSON.stringify(Object.fromEntries(pairs), null, 2)];
      if (style === "yaml") return pairs.map(([k, v]) => `${k.toLowerCase()}: ${v}`);
      if (style === "properties") return pairs.map(([k, v]) => `${k.toLowerCase().replaceAll("_", ".")}=${v}`);
      if (style === "ini") return ["[settings]", ...pairs.map(([k, v]) => `${k.toLowerCase()} = ${v}`)];
      return pairs.map(([k, v]) => `${k}=${v}`);
    },
    related: ["application-configuration-generator", "redis-key-value-data-generator", "json-object-generator"],
    samples: [
      { count: 4, seed: "demo", style: "env", prefix: "APP_" },
      { count: 3, seed: "props", style: "properties", prefix: "DB_" },
    ],
    name: "key-values",
  }),
  "nested-data-generator": {
    options: [
      n("count", 2, 1, 200),
      { name: "seed", type: "text", default: "" },
      localeOptNoDefault(),
      ...treeOpts,
      sel("format", ["json", "yaml", "xml"], "json"),
    ],
    samples: [
      { count: 2, seed: "demo", depth: 2, breadth: 2, format: "json" },
      { count: 1, seed: "yaml", depth: 3, breadth: 2, format: "yaml", locale: "kh" },
    ],
    related: ["json-nested-object-generator", "hierarchical-data-generator", "tree-structure-generator"],
    refs: ["jsonschema"],
    what: ["nested data", "ទិន្នន័យជាន់គ្នា"],
    run: (o) => {
      const run = startRun(o, { count: 2 });
      const rows = Array.from(
        { length: run.count },
        (_, i) => nested(run.rng.fork(`o${i}`), o.int("depth", 3, 1, 8), o.int("breadth", 3, 1, 8), run) as Row,
      );
      const f = run.format as Format;
      if (!["json", "yaml", "xml"].includes(f)) fail("badFormat", { format: f });
      return text(
        f === "json" ? JSON.stringify(rows, null, 2) : serialize(rows, f),
        `nested.${FORMAT_EXT[f][0]}`,
        { seed: run.seed },
        FORMAT_EXT[f][1],
      );
    },
  },
  "hierarchical-data-generator": records({
    fields: "id,name:jobTitle",
    what: ["hierarchical rows (id and parentId)", "ជួរឋានានុក្រម (id និង parentId)"],
    related: ["tree-structure-generator", "organization-structure-generator", "nested-data-generator"],
    name: "hierarchy",
    post: (rows, run) =>
      rows
        .map((r, i) => {
          const parent = i === 0 ? null : run.rng.fork(`h${i}`).int(1, i);
          return { id: i + 1, parentId: parent, level: 0, name: r.name };
        })
        .map((r, _i, all) => {
          let level = 0;
          let p = r.parentId;
          while (p !== null) {
            level++;
            p = all[p - 1].parentId;
          }
          return { ...r, level };
        }),
  }),
  "tree-structure-generator": {
    options: [{ name: "seed", type: "text", default: "" }, ...treeOpts, sel("format", ["ascii", "json"], "ascii")],
    samples: [
      { seed: "demo", depth: 2, breadth: 2, format: "ascii" },
      { seed: "json", depth: 2, breadth: 3, format: "json" },
    ],
    related: ["hierarchical-data-generator", "nested-data-generator", "graph-data-generator"],
    refs: ["jsonschema"],
    what: ["tree structures", "រចនាសម្ព័ន្ធដើមឈើ"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "ascii" });
      const t = tree(run, o.int("depth", 3, 1, 8), o.int("breadth", 3, 1, 8));
      return run.format === "json" ? rawText(t, "tree", run) : text(asciiTree(t).join("\n"), "tree.txt", { seed: run.seed });
    },
  },
  "graph-data-generator": {
    options: [
      n("nodes", 8, 2, 2000),
      n("edges", 12, 1, 10000),
      { name: "seed", type: "text", default: "" },
      { name: "directed", type: "boolean", default: false },
      sel("format", ["json", "dot", "edge-list", "adjacency"], "json"),
    ],
    samples: [
      { nodes: 5, edges: 6, seed: "demo", format: "json" },
      { nodes: 6, edges: 8, seed: "dot", directed: true, format: "dot" },
    ],
    related: ["tree-structure-generator", "matrix-data-generator", "relationship-based-data-generator"],
    refs: ["jsonschema"],
    what: ["graph data", "ទិន្នន័យក្រាហ្វ"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const [nn, ne] = [o.int("nodes", 8, 2, 2000), o.int("edges", 12, 1, 10000)];
      const directed = o.bool("directed", false);
      const maxEdges = directed ? nn * (nn - 1) : (nn * (nn - 1)) / 2;
      if (ne > maxEdges) fail("notEnoughUnique", { what: "edges" });
      const seen = new Set<string>();
      const edges: [number, number][] = [];
      while (edges.length < ne) {
        const a = run.rng.int(1, nn);
        const b = run.rng.int(1, nn);
        const key = directed ? `${a}>${b}` : `${Math.min(a, b)}-${Math.max(a, b)}`;
        if (a === b || seen.has(key)) continue;
        seen.add(key);
        edges.push([a, b]);
      }
      const names = Array.from({ length: nn }, (_, i) => `n${i + 1}`);
      if (run.format === "dot")
        return text(
          `${directed ? "digraph" : "graph"} G {\n${edges.map(([a, b]) => `  ${names[a - 1]} ${directed ? "->" : "--"} ${names[b - 1]};`).join("\n")}\n}`,
          "graph.dot",
          { seed: run.seed },
        );
      if (run.format === "edge-list") return text(edges.map(([a, b]) => `${a} ${b}`).join("\n"), "graph.txt", { seed: run.seed });
      if (run.format === "adjacency") {
        const adj = names.map((nm) => [nm] as string[]);
        for (const [a, b] of edges) {
          adj[a - 1].push(names[b - 1]);
          if (!directed) adj[b - 1].push(names[a - 1]);
        }
        return text(adj.map((l) => `${l[0]}: ${l.slice(1).join(", ")}`).join("\n"), "graph.txt", { seed: run.seed });
      }
      return rawText(
        {
          directed,
          nodes: names.map((id) => ({ id })),
          edges: edges.map(([a, b]) => ({ source: names[a - 1], target: names[b - 1], weight: run.rng.int(1, 9) })),
        },
        "graph",
        run,
      );
    },
  },
  "matrix-data-generator": {
    options: [
      n("rows", 4, 1, 1000),
      n("cols", 4, 1, 1000),
      { name: "seed", type: "text", default: "" },
      n("min", 0, -1e9, 1e9),
      n("max", 9, -1e9, 1e9),
      n("decimals", 0, 0, 8),
      sel("format", ["json", "csv", "tsv", "markdown", "lines"], "json"),
    ],
    samples: [
      { rows: 3, cols: 3, seed: "demo", min: 0, max: 9, format: "json" },
      { rows: 4, cols: 5, seed: "dec", min: -1, max: 1, decimals: 3, format: "csv" },
    ],
    related: ["graph-data-generator", "correlated-data-generator", "csv-data-generator"],
    refs: ["csv"],
    what: ["number matrices", "ម៉ាទ្រីសលេខ"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const [rows, cols, lo, hi, dp] = [
        o.int("rows", 4, 1, 1000),
        o.int("cols", 4, 1, 1000),
        o.num("min", 0),
        o.num("max", 9),
        o.int("decimals", 0, 0, 8),
      ];
      if (rows * cols > 250000) fail("tooLarge", { limit: 250000 });
      if (lo > hi) fail("rangeOrder", { min: lo, max: hi });
      const m = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => (dp === 0 ? run.rng.int(Math.ceil(lo), Math.floor(hi)) : +run.rng.float(lo, hi).toFixed(dp))),
      );
      if (run.format === "json") return rawText(m, "matrix", run);
      const sep = run.format === "tsv" ? "\t" : run.format === "lines" ? " " : ",";
      if (run.format === "markdown")
        return text(
          [
            `| ${m[0].map((_, i) => `c${i + 1}`).join(" | ")} |`,
            `| ${m[0].map(() => "---").join(" | ")} |`,
            ...m.map((r) => `| ${r.join(" | ")} |`),
          ].join("\n"),
          "matrix.md",
          { seed: run.seed },
        );
      return text(m.map((r) => r.join(sep)).join("\n"), "matrix.txt", { seed: run.seed });
    },
  },
  "custom-schema-data-generator": customSchema(
    "custom-schema-data",
    ["custom schema data", "ទិន្នន័យតាមគ្រោងការណ៍ផ្ទាល់ខ្លួន"],
    ["custom-dataset-builder", "custom-data-schema-builder", "json-schema-data-generator"],
  ),
  "custom-field-data-generator": {
    options: [
      n("count", 10, 1, 50000),
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      { name: "input", type: "textarea" },
      sel("format", LIST_FORMATS, "lines"),
    ],
    input: true,
    samples: [
      { input: "int(1;100)", count: 5, seed: "demo" },
      { input: "fullName", count: 4, seed: "khmer", locale: "kh", format: "json" },
    ],
    related: ["custom-field-generator", "custom-schema-data-generator", "random-data-generator"],
    refs: ["faker"],
    what: ["values of one custom field", "តម្លៃនៃវាលផ្ទាល់ខ្លួនមួយ"],
    run: (o, input) => {
      const raw = input.trim();
      if (!raw) fail("inputRequired");
      const run = startRun(o, { count: 10, format: "lines" });
      const rows = makeRows(run, raw.includes(":") ? raw : `value:${raw}`);
      return emitValues(
        rows.map((r) => Object.values(r)[0]),
        run,
        "custom-field",
      );
    },
  },
  "template-based-data-generator": {
    options: [
      n("count", 5, 1, 50000),
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      { name: "input", type: "textarea" },
      sel("format", LIST_FORMATS, "lines"),
    ],
    input: true,
    samples: [
      { input: "{n}. {fullName} <{email}> from {city}", count: 3, seed: "demo" },
      { input: '{"id":{n},"name":"{fullName}","age":{int(18;60)}}', count: 3, seed: "json" },
    ],
    related: ["text-pattern-generator", "custom-data-template-generator", "custom-schema-data-generator"],
    refs: ["faker"],
    what: ["records from a text template", "កំណត់ត្រាពីពុម្ពអត្ថបទ"],
    run: (o, input) => {
      if (!input.trim()) fail("inputRequired");
      const run = startRun(o, { count: 5, format: "lines" });
      return emitValues(renderTemplate(input, run), run, "template-data");
    },
  },
  "relational-data-generator": {
    options: [
      n("parents", 5, 1, 5000),
      n("childrenPerParent", 3, 0, 50),
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      sel("format", ["json", "sql"], "json"),
    ],
    samples: [
      { parents: 3, childrenPerParent: 2, seed: "demo", format: "json" },
      { parents: 2, childrenPerParent: 2, seed: "sql", locale: "kh", format: "sql" },
    ],
    related: ["database-relationship-data-generator", "multi-table-dataset-generator", "database-foreign-key-data-generator"],
    refs: ["sqlInsert"],
    what: ["related parent and child tables", "តារាងមេ និងកូនដែលទាក់ទងគ្នា"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const parents = Array.from(
        { length: o.int("parents", 5, 1, 5000) },
        (_, i) => makeRows({ ...run, count: 1, rng: run.rng.fork(`p${i}`) }, "name:fullName,email,city")[0],
      ).map((r, i) => ({ id: i + 1, ...r }));
      const kids: Row[] = [];
      parents.forEach((p, pi) => {
        const per = o.int("childrenPerParent", 3, 0, 50);
        makeRows(
          { ...run, count: per, rng: run.rng.fork(`c${pi}`) },
          "item:product,quantity,price:decimal(1;200;2),placed:pastDate(365)",
        ).forEach((c) => kids.push({ id: kids.length + 1, customer_id: p.id, ...c }));
      });
      if (run.format === "sql")
        return text(
          `${serialize(parents, "sql", { table: "customers" })}\n${serialize(kids, "sql", { table: "orders" })}`,
          "relational.sql",
          { seed: run.seed },
          "application/sql",
        );
      return rawText({ customers: parents, orders: kids }, "relational", run);
    },
  },
};

function localeOptNoDefault(): DgOption {
  return sel("locale", ["en", "kh", "zh", "ja", "ko"], "en");
}

function customSchema(name: string, what: [string, string], related: string[]): Body {
  return {
    options: [
      n("count", 5, 1, 50000),
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
      sel("format", ["json", "jsonl", "csv", "tsv", "sql", "xml", "yaml", "toml", "markdown", "html", "xlsx"], "json"),
      { name: "table", type: "text", default: "data" },
      { name: "input", type: "textarea" },
    ],
    input: true,
    samples: [
      { input: "id:seq(1)\nname:fullName\nemail\nage:int(18;60)", count: 3, seed: "demo" },
      { input: "code:string(6),city,paid:boolean", count: 4, seed: "khmer", locale: "kh", format: "csv" },
    ],
    related,
    refs: ["faker"],
    what,
    run: async (o, input) => {
      const run = startRun(o, { count: 5 });
      const specText = parseSpecText(input);
      parseFields(specText);
      const gen = rowGenerator(parseFields(specText), run.rng, run.loc, run.anchor);
      return emit(
        Array.from({ length: run.count }, (_, i) => gen(i)),
        run,
        name,
      );
    },
  };
}
