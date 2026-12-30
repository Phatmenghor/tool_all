/* Bulk export tools: ID list to JSON, CSV, Excel, SQL INSERT and plain text. Escaping comes from the shared CSV helpers and the SQL dialect core. */
import { FileOut } from "../../shared/report";
import { DELIMS, toCsvText } from "../../shared/tabular";
import { normalizeDialect, quoteIdent, quoteLiteral, quoteQualified } from "../../sql/core/dialects";
import { SQL_DIALECTS } from "../../sql/core/types";
import { listOf, opt, selD, trimOpt } from "../core/listops";
import { defineTool, inputOpt, out, type IdTool } from "../core/spec";

const sample = "5df41881-3aed-3515-88a7-2f4a814cf09e\n2ed6657d-e927-568b-95e1-2665a8aea6a2\n886313e1-3b8a-5372-9b90-0c9aee199e5d";
const TEXT_SEPARATORS: Record<string, string> = {
  newline: "\n",
  comma: ",",
  "comma-space": ", ",
  semicolon: ";",
  space: " ",
  tab: "\t",
  pipe: "|",
};
const XML_BAD = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

/** Excel sheet names: at most 31 characters and none of []:*?/\ . */
const sheetName = (raw: string): string =>
  raw
    .replace(/[[\]:*?/\\]/g, "_")
    .replace(/^'+|'+$/g, "")
    .slice(0, 31) || "ids";

export const bulkExportTools: Record<string, IdTool> = {
  "id-list-to-json": defineTool({
    nameKh: "ឧបករណ៍បម្លែងបញ្ជីលេខសម្គាល់ទៅ JSON",
    overview: [
      "Turns a list of IDs into a JSON array of strings, an array of objects with a key of your choice, or newline-delimited JSON.",
      "បម្លែងបញ្ជីលេខសម្គាល់ទៅជា JSON array នៃខ្សែអក្សរ array នៃ object ដែលមានគន្លឹះតាមជម្រើស ឬ JSON ខណ្ឌដោយបន្ទាត់ថ្មី។",
    ],
    use: ["you feed identifiers to an API request body, a fixture file or a script.", "អ្នកផ្តល់លេខសម្គាល់ទៅតួសំណើ API ឯកសារ fixture ឬស្គ្រីប។"],
    limit: [
      "IDs stay strings. Long numeric IDs such as Snowflake values must not be written as JSON numbers because JavaScript loses precision above 2^53.",
      "លេខសម្គាល់នៅជាខ្សែអក្សរ។ លេខសម្គាល់ជាលេខវែងដូចជា Snowflake មិនត្រូវសរសេរជាលេខ JSON ទេ ព្រោះ JavaScript បាត់ភាពជាក់លាក់លើសពី 2^53។",
    ],
    input: true,
    options: [
      inputOpt(),
      selD("style", ["array", "objects", "ndjson"], "array", ["Shape of the JSON output.", "រូបរាងនៃលទ្ធផល JSON។"]),
      opt("key", "text", ["Property name used by the objects and ndjson styles.", "ឈ្មោះ property ដែលប្រើដោយរចនាបថ objects និង ndjson។"], {
        default: "id",
      }),
      opt("indent", "number", ["Spaces of indentation (0 gives one compact line).", "ចន្លោះចូលបន្ទាត់ (០ ផ្តល់បន្ទាត់តូចតែមួយ)។"], {
        default: 2,
        min: 0,
        max: 8,
      }),
      trimOpt,
    ],
    samples: [
      { input: sample, style: "array" },
      { input: sample, style: "objects", key: "uuid", indent: 0 },
    ],
    related: ["id-list-to-csv", "id-list-to-text", "bulk-id-formatter"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const style = o.choice("style", ["array", "objects", "ndjson"] as const, "array");
      const key = (o.str("key", "id", false, null, 100) ?? "id").trim() || "id";
      const indent = o.int("indent", 2, 0, 8);
      const list = listOf(o, text);
      if (style === "ndjson")
        return out(list.map((s) => JSON.stringify({ [key]: s })).join("\n"), "ids.ndjson", { count: list.length }, "application/x-ndjson");
      const data = style === "objects" ? list.map((s) => ({ [key]: s })) : list;
      return out(JSON.stringify(data, null, indent || undefined), "ids.json", { count: list.length }, "application/json");
    },
  }),
  "id-list-to-csv": defineTool({
    nameKh: "ឧបករណ៍បម្លែងបញ្ជីលេខសម្គាល់ទៅ CSV",
    overview: [
      "Writes the list as a one-column CSV with an optional header, RFC 4180 quoting and protection against spreadsheet formula injection.",
      "សរសេរបញ្ជីជា CSV មួយជួរដែលមានក្បាលជម្រើស ការដាក់សញ្ញាសម្រង់តាម RFC 4180 និងការការពារការចាក់ formula ក្នុងតារាងគណនា។",
    ],
    use: ["you hand identifiers to a spreadsheet, an import wizard or a data team.", "អ្នកប្រគល់លេខសម្គាល់ទៅតារាងគណនា អ្នកជំនួយការនាំចូល ឬក្រុមទិន្នន័យ។"],
    limit: [
      "With spreadsheet protection on, a value starting with = + - @ gets a leading apostrophe so Excel and Sheets read it as text; that changes the stored text, so turn it off only for trusted data.",
      "ពេលបើកការការពារតារាងគណនា តម្លៃចាប់ផ្តើមដោយ = + - @ ទទួលបាន apostrophe នៅមុខ ដើម្បីឱ្យ Excel និង Sheets អានជាអត្ថបទ ដែលប្តូរអត្ថបទដែលរក្សាទុក ដូច្នេះបិទតែសម្រាប់ទិន្នន័យទុកចិត្ត។",
    ],
    input: true,
    options: [
      inputOpt(),
      opt("includeHeader", "boolean", ["Write a header row above the values.", "សរសេរជួរក្បាលលើតម្លៃ។"], { default: true }),
      opt("header", "text", ["Header cell text (used when the header row is on).", "អត្ថបទក្បាលក្រឡា (ប្រើពេលបើកជួរក្បាល)។"], { default: "id" }),
      selD("delimiter", Object.keys(DELIMS), "comma", ["Field delimiter.", "សញ្ញាខណ្ឌវាល។"]),
      opt(
        "safeForSpreadsheet",
        "boolean",
        [
          "Neutralise cells that start with = + - @ so spreadsheets do not run them as formulas.",
          "បន្សាបក្រឡាដែលចាប់ផ្តើមដោយ = + - @ ដើម្បីកុំឱ្យតារាងគណនាដំណើរការជា formula។",
        ],
        { default: true },
      ),
      opt("crlf", "boolean", ["Use Windows line endings (CRLF, as RFC 4180 writes them).", "ប្រើចុងបន្ទាត់ Windows (CRLF ដូច RFC 4180)។"], {
        default: false,
      }),
      trimOpt,
    ],
    samples: [
      { input: sample, header: "uuid" },
      { input: `${sample}\n=cmd|' /C calc'!A0`, delimiter: "semicolon", safeForSpreadsheet: true },
    ],
    related: ["id-list-to-excel", "id-list-to-json", "id-list-to-sql-insert"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const header = o.bool("includeHeader", true) ? (o.str("header", "id", false, null, 200) ?? "").trim() : "";
      const delim = DELIMS[o.choice("delimiter", Object.keys(DELIMS) as [string, ...string[]], "comma")];
      const list = listOf(o, text);
      const rows = [...(header ? [[header]] : []), ...list.map((s) => [s])];
      return out(
        toCsvText(rows, delim, o.bool("safeForSpreadsheet", true), o.bool("crlf", false)),
        "ids.csv",
        { rows: list.length },
        "text/csv",
      );
    },
  }),
  "id-list-to-excel": defineTool({
    nameKh: "ឧបករណ៍បម្លែងបញ្ជីលេខសម្គាល់ទៅ Excel",
    overview: [
      "Builds an .xlsx workbook with one sheet and one column; every value is stored as text, never as a formula or a number.",
      "បង្កើតសៀវភៅការងារ .xlsx មួយសន្លឹក មួយជួរឈរ; តម្លៃនីមួយៗរក្សាទុកជាអត្ថបទ មិនមែន formula ឬលេខទេ។",
    ],
    use: [
      "you send a list to someone who works in Excel, or you want a file that keeps long numeric IDs intact.",
      "អ្នកផ្ញើបញ្ជីទៅអ្នកដែលធ្វើការក្នុង Excel ឬចង់បានឯកសារដែលរក្សាលេខសម្គាល់ជាលេខវែងឱ្យនៅដដែល។",
    ],
    limit: [
      "Values are text cells, so a leading = is shown literally and never evaluated. Excel rows are capped at 1,048,576 and control characters that XML forbids are removed from values.",
      "តម្លៃជាក្រឡាអត្ថបទ ដូច្នេះ = នៅដើមបង្ហាញតាមអក្សរ ហើយមិនត្រូវបានគណនាទេ។ ជួរ Excel មានកម្រិត ១,០៤៨,៥៧៦ ហើយតួអក្សរបញ្ជាដែល XML ហាមឃាត់ត្រូវបានដកចេញពីតម្លៃ។",
    ],
    input: true,
    options: [
      inputOpt(),
      opt("sheetName", "text", ["Worksheet name (31 characters, no []:*?/\\).", "ឈ្មោះសន្លឹកការងារ (៣១ តួ មិនមាន []:*?/\\)។"], {
        default: "ids",
      }),
      opt("includeHeader", "boolean", ["Write a header row above the values.", "សរសេរជួរក្បាលលើតម្លៃ។"], { default: true }),
      opt("header", "text", ["Header cell text (used when the header row is on).", "អត្ថបទក្បាលក្រឡា (ប្រើពេលបើកជួរក្បាល)។"], { default: "id" }),
      trimOpt,
    ],
    samples: [
      { input: sample, sheetName: "uuids" },
      { input: `${sample}\n=1+1`, includeHeader: false },
    ],
    related: ["id-list-to-csv", "id-list-to-json", "id-list-to-sql-insert"],
    refs: ["rfc9562"],
    run: async (o, text) => {
      const list = listOf(o, text);
      const clean = (s: string) => s.replace(XML_BAD, "");
      const header = o.bool("includeHeader", true) ? clean((o.str("header", "id", false, null, 200) ?? "").trim()) : "";
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      const name = sheetName(clean(o.str("sheetName", "ids", false, null, 100) ?? "ids"));
      const ws = wb.addWorksheet(name);
      ws.getColumn(1).numFmt = "@";
      ws.getColumn(1).width = Math.min(80, Math.max(12, ...list.slice(0, 1000).map((s) => s.length + 2)));
      if (header) ws.addRow([header]);
      for (const s of list) ws.addRow([clean(s)]);
      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      return new FileOut(blob, "ids.xlsx", { sheet: name, rows: list.length, header: header || null, previewRows: list.slice(0, 20) });
    },
  }),
  "id-list-to-sql-insert": defineTool({
    nameKh: "ឧបករណ៍បម្លែងបញ្ជីលេខសម្គាល់ទៅ SQL INSERT",
    overview: [
      "Writes INSERT statements for one column, in batches, with table and column names quoted and values escaped for the chosen SQL dialect.",
      "សរសេរសេចក្តីថ្លែង INSERT សម្រាប់ជួរឈរមួយ ជាបណ្តុំ ដោយដាក់សញ្ញាសម្រង់ឈ្មោះតារាង និងជួរឈរ ហើយគេចតម្លៃតាម dialect SQL ដែលបានជ្រើស។",
    ],
    use: [
      "you seed a table or a lookup list with generated or collected identifiers.",
      "អ្នកបញ្ចូលទិន្នន័យ seed ទៅតារាង ឬបញ្ជីរកមើលដោយលេខសម្គាល់ដែលបានបង្កើត ឬប្រមូល។",
    ],
    limit: [
      "Names go through the SQL tools identifier quoting and values through its literal escaping, but a generated script is still text to review before running on a real database. UUID columns may need a cast or a native type in your schema; Oracle uses INSERT ALL because older versions have no multi-row VALUES.",
      "ឈ្មោះឆ្លងកាត់ការដាក់សញ្ញាសម្រង់អត្តសញ្ញាណរបស់ឧបករណ៍ SQL ហើយតម្លៃឆ្លងកាត់ការគេចអក្សរ ប៉ុន្តែស្គ្រីបដែលបានបង្កើតនៅតែជាអត្ថបទដែលត្រូវពិនិត្យមុនដំណើរការលើមូលដ្ឋានទិន្នន័យពិត។ ជួរឈរ UUID អាចត្រូវការ cast ឬប្រភេទដើមក្នុង schema របស់អ្នក; Oracle ប្រើ INSERT ALL ព្រោះកំណែចាស់គ្មាន VALUES ច្រើនជួរ។",
    ],
    input: true,
    options: [
      inputOpt(),
      selD("dialect", SQL_DIALECTS, "postgresql", ["SQL dialect the generated statements target.", "ភាសា SQL ដែលសេចក្តីថ្លែងត្រូវបង្កើតសម្រាប់។"]),
      opt(
        "tableName",
        "text",
        ["Table name, optionally schema.table (quoted for the dialect).", "ឈ្មោះតារាង ដែលអាចជា schema.table (ដាក់សញ្ញាសម្រង់តាម dialect)។"],
        { default: "ids" },
      ),
      opt("columnName", "text", ["Column name (quoted for the dialect).", "ឈ្មោះជួរឈរ (ដាក់សញ្ញាសម្រង់តាម dialect)។"], { default: "id" }),
      opt("batchSize", "number", ["Rows per INSERT statement (1 to 1000).", "ចំនួនជួរក្នុងមួយសេចក្តីថ្លែង INSERT (១ ដល់ ១០០០)។"], {
        default: 100,
        min: 1,
        max: 1000,
      }),
      trimOpt,
    ],
    samples: [
      { input: sample, dialect: "postgresql", tableName: "users", columnName: "id", batchSize: 2 },
      { input: sample, dialect: "oracle", tableName: "app.ids" },
    ],
    related: ["id-list-to-csv", "bulk-id-formatter", "id-list-to-json"],
    refs: ["pguuid", "mysql", "sqlserver"],
    run: (o, text) => {
      const dialect = normalizeDialect(o.str("dialect", "postgresql"));
      const table = o.str("tableName", "ids", false, null, 300) ?? "ids";
      const column = o.str("columnName", "id", false, null, 300) ?? "id";
      const batch = Math.min(o.int("batchSize", 100, 1, 1000), dialect === "oracle" ? 999 : 1000);
      const list = listOf(o, text);
      const t = quoteQualified(table, dialect);
      const c = quoteIdent(column, dialect);
      const statements: string[] = [];
      for (let i = 0; i < list.length; i += batch) {
        const lits = list.slice(i, i + batch).map((s) => quoteLiteral(s, dialect));
        statements.push(
          dialect === "oracle"
            ? `INSERT ALL\n${lits.map((v) => `  INTO ${t} (${c}) VALUES (${v})`).join("\n")}\nSELECT 1 FROM DUAL;`
            : `INSERT INTO ${t} (${c}) VALUES\n${lits.map((v) => `  (${v})`).join(",\n")};`,
        );
      }
      return out(statements.join("\n"), "ids-insert.sql", { dialect, rows: list.length, statements: statements.length });
    },
  }),
  "id-list-to-text": defineTool({
    nameKh: "ឧបករណ៍បម្លែងបញ្ជីលេខសម្គាល់ទៅអត្ថបទ",
    overview: [
      "Joins the list into plain text with the separator you choose, with optional line numbers.",
      "ភ្ជាប់បញ្ជីជាអត្ថបទធម្មតាដោយសញ្ញាខណ្ឌដែលអ្នកជ្រើស ជាមួយលេខបន្ទាត់ជម្រើស។",
    ],
    use: [
      "you need a comma-separated line for an environment variable, a tab-separated column or a numbered checklist.",
      "អ្នកត្រូវការបន្ទាត់ខណ្ឌដោយក្បៀសសម្រាប់អថេរបរិស្ថាន ជួរខណ្ឌដោយ tab ឬបញ្ជីត្រួតពិនិត្យមានលេខ។",
    ],
    limit: [
      "Nothing is quoted or escaped: if a value contains your separator the result is ambiguous. Use the CSV or JSON tools for data that needs escaping.",
      "គ្មានអ្វីត្រូវបានដាក់សញ្ញាសម្រង់ ឬគេចទេ៖ ប្រសិនបើតម្លៃមានសញ្ញាខណ្ឌរបស់អ្នក លទ្ធផលមិនច្បាស់លាស់។ ប្រើឧបករណ៍ CSV ឬ JSON សម្រាប់ទិន្នន័យដែលត្រូវការគេចអក្សរ។",
    ],
    input: true,
    options: [
      inputOpt(),
      selD("separator", Object.keys(TEXT_SEPARATORS), "newline", ["Text placed between values.", "អត្ថបទដែលដាក់រវាងតម្លៃ។"]),
      opt("numbered", "boolean", ["Put a line number before every value.", "ដាក់លេខបន្ទាត់មុនតម្លៃនីមួយៗ។"], { default: false }),
      trimOpt,
    ],
    samples: [
      { input: sample, separator: "comma-space" },
      { input: sample, separator: "newline", numbered: true },
    ],
    related: ["bulk-id-formatter", "id-list-to-json", "id-list-to-csv"],
    refs: ["rfc9562"],
    run: (o, text) => {
      const list = listOf(o, text);
      const sep = TEXT_SEPARATORS[o.choice("separator", Object.keys(TEXT_SEPARATORS) as [string, ...string[]], "newline")];
      const body = list.map((s, i) => (o.bool("numbered", false) ? `${i + 1}. ${s}` : s)).join(sep);
      return out(body, "ids.txt", { count: list.length });
    },
  }),
};
