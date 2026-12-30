/* JSON Tools: converters between JSON and other formats (group B of the category). */
import JSON5 from "json5";
import { parse as tomlParse, stringify as tomlStringify } from "smol-toml";
import { Opts } from "../shared/opts";
import { ClientToolError, FileOut, TextOut } from "../shared/report";
import {
  E,
  J,
  JObj,
  MAX_JSON_CHARS,
  bytes,
  dump,
  file,
  indentOf,
  isObj,
  out,
  parseJson,
  plain,
  readJson,
  readText,
  sizeText,
  walk,
} from "./core";
import {
  b64bytes,
  b64encode,
  binaryInput,
  cellText,
  csvLine,
  fromBson,
  fromEnv,
  fromMsgpack,
  fromProperties,
  fromQuery,
  fromXml,
  guess,
  mdEsc,
  propEsc,
  readDelimited,
  readMdTable,
  rowsToObjects,
  setKey,
  shellQuote,
  toBson,
  toHex,
  toMsgpack,
  toQuery,
  toTable,
  toXml,
  unflattenPairs,
  xmlName,
} from "./formats";
import { flatten } from "./edit";

export type Fn = (o: Opts, files?: File[]) => TextOut | FileOut | Promise<TextOut | FileOut>;
const MAX_FILE = 25 * 1024 * 1024;

/** Text from the box, or from the first uploaded file when the box is empty. */
async function textOrFile(o: Opts, files: File[] | undefined, label: string): Promise<string> {
  const f = files?.[0];
  const t = o.str("input", "", false, null, MAX_JSON_CHARS) ?? "";
  if (t.trim()) return t;
  if (!f) throw E("MISSING_OPTION", `Enter ${label} or add a file first.`);
  if (f.size > MAX_FILE) throw E("TOO_LARGE", "This file is larger than 25 MB, which is more than the browser can handle comfortably.");
  return f.text();
}
async function bytesOrFile(o: Opts, files: File[] | undefined, label: string): Promise<Uint8Array> {
  const f = files?.[0];
  if (f) {
    if (f.size > MAX_FILE) throw E("TOO_LARGE", "This file is larger than 25 MB, which is more than the browser can handle comfortably.");
    return new Uint8Array(await f.arrayBuffer());
  }
  const t = o.str("input", "", false, null, MAX_JSON_CHARS) ?? "";
  if (!t.trim()) throw E("MISSING_OPTION", `Enter ${label} as Base64 or hex, or add a file first.`);
  return binaryInput(t);
}
const auto = (o: Opts) => o.bool("autoTypes", true);

// ----------------------------------------------------------------------------------------- XML
const jsonToXml: Fn = (o) => {
  const { value, warnings } = readJson(o);
  const ind = o.str("indent", "2") === "tab" ? "\t" : o.str("indent", "2") === "0" ? "" : " ".repeat(Number(o.str("indent", "2")) || 2);
  const root = (o.str("root", "root") ?? "root").trim();
  const xml = toXml(value, root === "" ? "root" : xmlName(root), ind, o.bool("declaration", true));
  return out(xml + "\n", "data.xml", { size: sizeText(bytes(xml)) }, undefined, [
    "Keys that start with @ become attributes and #text becomes the text of an element.",
    ...warnings,
  ]);
};
const xmlToJson: Fn = async (o, files) => {
  const src = await textOrFile(o, files, "XML");
  const v = fromXml(src, { attributes: o.bool("attributes", true), auto: auto(o) });
  return out(dump(v, indentOf(o)) + "\n", "data.json", {}, undefined, [
    "XML has no arrays or numbers, so one repeated element becomes an array only when it appears more than once.",
  ]);
};

// ----------------------------------------------------------------------------------------- tables
const tableRows = (value: J, o: Opts) => {
  const t = toTable(value);
  const guard = o.bool("safe", true);
  return { ...t, text: (r: Record<string, J>, c: string) => cellText(r[c], guard) };
};
const jsonToDelimited =
  (delim: string, name: string, ext: string): Fn =>
  (o) => {
    const { value } = readJson(o);
    const t = tableRows(value, o);
    const lines = [
      ...(o.bool("header", true) ? [csvLine(t.columns, delim)] : []),
      ...t.rows.map((r) =>
        csvLine(
          t.columns.map((c) => t.text(r, c)),
          delim,
        ),
      ),
    ];
    return out(lines.join("\n") + "\n", `${name}.${ext}`, { rows: t.rows.length, columns: t.columns.length }, undefined, [
      "Cells that start with = + - or @ get a leading apostrophe so a spreadsheet will not run them as formulas.",
    ]);
  };
const delimitedToJson =
  (delim: string): Fn =>
  async (o, files) => {
    const src = await textOrFile(o, files, delim === "\t" ? "TSV" : "table");
    const rows = readDelimited(src, delim);
    const objs = rowsToObjects(rows, o.bool("header", true), auto(o), o.bool("nested", false));
    return out(dump(objs, indentOf(o)) + "\n", "data.json", { rows: objs.length });
  };

const jsonToMarkdown: Fn = (o) => {
  const { value } = readJson(o);
  const t = toTable(value);
  const head = `| ${t.columns.map(mdEsc).join(" | ")} |`;
  const sep = `| ${t.columns.map(() => "---").join(" | ")} |`;
  const body = t.rows.map((r) => `| ${t.columns.map((c) => mdEsc(cellText(r[c], false))).join(" | ")} |`);
  return out([head, sep, ...body].join("\n") + "\n", "table.md", { rows: t.rows.length });
};
const markdownToJson: Fn = (o) => {
  const rows = readMdTable(readText(o, "input", "a Markdown table"));
  return out(dump(rowsToObjects(rows, true, auto(o), false), indentOf(o)) + "\n", "data.json", { rows: rows.length - 1 });
};

const htmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const jsonToHtml: Fn = (o) => {
  const { value } = readJson(o);
  const t = toTable(value);
  const cls = (o.str("className", "") ?? "").replace(/[^\w -]/g, "");
  const lines = [
    `<table${cls ? ` class="${cls}"` : ""}>`,
    "  <thead>",
    `    <tr>${t.columns.map((c) => `<th>${htmlEsc(c)}</th>`).join("")}</tr>`,
    "  </thead>",
    "  <tbody>",
    ...t.rows.map((r) => `    <tr>${t.columns.map((c) => `<td>${htmlEsc(cellText(r[c], false))}</td>`).join("")}</tr>`),
    "  </tbody>",
    "</table>",
  ];
  return out(lines.join("\n") + "\n", "table.html", { rows: t.rows.length });
};
const htmlToJson: Fn = (o) => {
  const src = readText(o, "input", "an HTML table");
  const doc = new DOMParser().parseFromString(src, "text/html");
  const tables = [...doc.querySelectorAll("table")];
  if (!tables.length) throw E("NO_TABLE", "No <table> was found in this HTML.");
  const idx = Math.min(tables.length, Math.max(1, o.int("tableNumber", 1, 1, 100) ?? 1)) - 1;
  const trs = [...tables[idx].querySelectorAll("tr")];
  const rows = trs.map((tr) => [...tr.querySelectorAll("th,td")].map((c) => (c.textContent ?? "").replace(/\s+/g, " ").trim()));
  if (!rows.length) throw E("EMPTY", "This table has no rows.");
  return out(dump(rowsToObjects(rows, true, auto(o), false), indentOf(o)) + "\n", "data.json", {
    rows: rows.length - 1,
    tables: tables.length,
  });
};

// ----------------------------------------------------------------------------------------- spreadsheets / pdf
const jsonToExcel: Fn = async (o) => {
  const { value } = readJson(o);
  const t = toTable(value);
  if (t.rows.length > 200_000) throw E("TOO_LARGE", "More than 200,000 rows is too much for one browser-made workbook.");
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet((o.str("sheet", "Data") ?? "Data").replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Data");
  ws.columns = t.columns.map((c) => ({
    header: c,
    key: c,
    width: Math.min(60, Math.max(10, c.length + 2, ...t.rows.slice(0, 200).map((r) => cellText(r[c], false).length + 2))),
  }));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  for (const r of t.rows)
    ws.addRow(
      Object.fromEntries(
        t.columns.map((c) => {
          const v = r[c];
          return [c, v === undefined || v === null ? null : typeof v === "object" ? JSON.stringify(v) : v];
        }),
      ),
    );
  const buf = await wb.xlsx.writeBuffer();
  return file(new Uint8Array(buf as ArrayBuffer), "data.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", {
    rows: t.rows.length,
    columns: t.columns.length,
  });
};
const excelToJson: Fn = async (o, files) => {
  const f = files?.[0];
  if (!f) throw E("MISSING_FILE", "Add an Excel (.xlsx) file first.");
  if (f.size > MAX_FILE) throw E("TOO_LARGE", "This file is larger than 25 MB, which is more than the browser can handle comfortably.");
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(await f.arrayBuffer());
  } catch {
    throw E("INVALID_FILE", "This is not a readable .xlsx file. Older .xls files are not supported.");
  }
  const want = (o.str("sheet", "") ?? "").trim();
  if (!wb.worksheets.length) throw E("EMPTY", "This workbook has no sheets.");
  const ws = want ? wb.worksheets.find((s) => s.name.toLowerCase() === want.toLowerCase()) : wb.worksheets[0];
  if (!ws) {
    const avail = wb.worksheets
      .slice(0, 10)
      .map((s) => s.name)
      .join(", ");
    throw E("SHEET_NOT_FOUND", `No sheet called '${want.slice(0, 40)}'. This workbook has: ${avail}.`);
  }
  const plainCell = (v: unknown): J => {
    if (v === null || v === undefined) return null;
    if (v instanceof Date) return v.toISOString();
    if (typeof v === "object") {
      const x = v as {
        result?: unknown;
        formula?: string;
        sharedFormula?: string;
        text?: string;
        richText?: { text: string }[];
        hyperlink?: string;
        error?: string;
      };
      if ("result" in x && x.result !== undefined) return plainCell(x.result);
      if (typeof x.formula === "string" || typeof x.sharedFormula === "string") return `=${x.formula ?? x.sharedFormula}`;
      if (x.richText) return x.richText.map((r) => r.text).join("");
      if (x.text !== undefined) return x.text;
      if (x.error) return x.error;
      return JSON.stringify(v);
    }
    return v as J;
  };
  const rows: J[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const vals = (row.values as unknown[]).slice(1);
    rows.push(vals.map(plainCell));
  });
  if (!rows.length) throw E("EMPTY", "The sheet is empty.");
  const header = o.bool("header", true);
  const head = header
    ? rows[0].map((h, i) => (h === null || h === "" ? `column${i + 1}` : String(h)))
    : rows[0].map((_, i) => `column${i + 1}`);
  const data = (header ? rows.slice(1) : rows).map((r) => {
    const ob: JObj = {};
    head.forEach((h, i) => setKey(ob, h, r[i] ?? null));
    return ob;
  });
  return out(dump(data, indentOf(o)) + "\n", "data.json", { rows: data.length, sheet: ws.name, sheets: wb.worksheets.length });
};

const jsonToPdf: Fn = async (o) => {
  const { value } = readJson(o);
  const text = dump(value, 2);
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const size = o.int("fontSize", 9, 6, 16) ?? 9;
  pdf.setFont("courier", "normal");
  pdf.setFontSize(size);
  const w = pdf.internal.pageSize.getWidth() - 80,
    h = pdf.internal.pageSize.getHeight() - 70;
  const lh = size * 1.35;
  const lines: string[] = pdf.splitTextToSize(text, w);
  let y = 50;
  for (const l of lines) {
    if (y > h) {
      pdf.addPage();
      y = 50;
    }
    pdf.text(l, 40, y);
    y += lh;
  }
  const nonLatin = /[^\u0000-\u00ff]/.test(text);
  const buf = pdf.output("arraybuffer");
  return file(new Uint8Array(buf), "data.pdf", "application/pdf", {
    pages: pdf.getNumberOfPages(),
    ...(nonLatin
      ? {
          note: "This PDF font covers Latin letters only; other scripts such as Khmer will not show correctly. Use another format for those.",
        }
      : {}),
  });
};

// ----------------------------------------------------------------------------------------- binary and encodings
const jsonToBson: Fn = (o) => {
  const { value } = readJson(o);
  const b = toBson(value);
  return file(b, "data.bson", "application/bson", { bytes: b.length, hex: toHex(b).slice(0, 120) + (b.length > 60 ? "..." : "") });
};
const bsonToJson: Fn = async (o, files) => out(dump(fromBson(await bytesOrFile(o, files, "BSON")), indentOf(o)) + "\n", "data.json", {});
const jsonToMsgpack: Fn = (o) => {
  const { value } = readJson(o);
  const b = toMsgpack(value);
  return file(b, "data.msgpack", "application/msgpack", { bytes: b.length, hex: toHex(b).slice(0, 120) + (b.length > 60 ? "..." : "") });
};
const msgpackToJson: Fn = async (o, files) =>
  out(dump(fromMsgpack(await bytesOrFile(o, files, "MessagePack")), indentOf(o)) + "\n", "data.json", {});

const jsonToBase64: Fn = (o) => {
  const { value } = readJson(o);
  const s = dump(value, o.bool("minify", true) ? 0 : 2);
  const b = b64encode(s, o.bool("urlSafe", false));
  return out(o.bool("dataUri", false) ? `data:application/json;base64,${b}` : b, "data.txt", { bytes: bytes(s) });
};
const base64ToJson: Fn = (o) => {
  const t = readText(o, "input", "Base64 text");
  let s: string;
  try {
    s = new TextDecoder("utf-8", { fatal: true }).decode(b64bytes(t));
  } catch (e) {
    throw e instanceof ClientToolError ? e : E("INVALID_BASE64", "The Base64 text does not decode to valid UTF-8 text.");
  }
  const { value } = readJson(new Opts({ input: s }));
  return out(dump(value, indentOf(o)) + "\n", "data.json", {});
};

const jsonToJsonl: Fn = (o) => {
  const { value } = readJson(o);
  const items = Array.isArray(value) ? value : [value];
  return out(items.map((x) => dump(x, 0)).join("\n") + "\n", "data.jsonl", { lines: items.length });
};
const jsonlToJson: Fn = async (o, files) => {
  const src = await textOrFile(o, files, "JSON Lines");
  const items: J[] = [];
  const skip = o.bool("skipBad", false);
  let bad = 0;
  src
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .forEach((l, i) => {
      if (!l.trim()) return;
      try {
        items.push(plain(parseJson(l).value));
      } catch (e) {
        if (skip) {
          bad++;
          return;
        }
        throw E(
          "INVALID_JSONL",
          `Line ${i + 1} is not valid JSON: ${(e instanceof Error ? e.message : "").replace(/^Invalid JSON at line \d+, /, "")}`,
        );
      }
    });
  return out(dump(items, indentOf(o)) + "\n", "data.json", { items: items.length, skipped: bad });
};

const jsonToQuery: Fn = (o) => {
  const { value } = readJson(o);
  const q = toQuery(value, (o.str("style", "brackets") ?? "brackets") as "brackets");
  return out(o.bool("question", false) ? `?${q}` : q, "params.txt", { parameters: q ? q.split("&").length : 0 });
};
const queryToJson: Fn = (o) =>
  out(dump(fromQuery(readText(o, "input", "URL parameters or a link"), auto(o)), indentOf(o)) + "\n", "data.json", {});

const jsonToProps: Fn = (o) => {
  const { value } = readJson(o);
  const flat = flatten(value, ".", true);
  const lines = Object.keys(flat).map((k) => `${propEsc(k, true)}=${propEsc(flat[k] === null ? "" : String(flat[k]), false)}`);
  return out(lines.join("\n") + "\n", "app.properties", { entries: lines.length }, undefined, [
    "Properties files have no nulls, arrays or numbers: null becomes an empty value and everything is text.",
  ]);
};
const propsToJson: Fn = (o) => {
  const pairs = fromProperties(readText(o, "input", "a .properties file")).map(
    // Spring Boot binds indexed keys such as app.tags[0]=a as list elements; treat [n] like the .n form used by json-to-properties.
    ([k, v]) => [k.replace(/\[(\d+)\]/g, ".$1"), guess(v, auto(o))] as [string, J],
  );
  return out(dump(unflattenPairs(pairs, ".", true), indentOf(o)) + "\n", "data.json", { entries: pairs.length });
};
const jsonToEnv: Fn = (o) => {
  const { value } = readJson(o);
  const sep = o.str("separator", "_") ?? "_";
  const flat = flatten(value, sep, true);
  const lines = Object.keys(flat).map(
    (k) =>
      `${o.bool("export", false) ? "export " : ""}${k.replace(/[^A-Za-z0-9_]/g, "_").toUpperCase()}=${shellQuote(flat[k] === null ? "" : String(flat[k]))}`,
  );
  return out(lines.join("\n") + "\n", ".env", { variables: lines.length }, undefined, [
    "Environment files have no types, so numbers and booleans become text.",
  ]);
};
const envToJson: Fn = (o) => {
  const pairs = fromEnv(readText(o, "input", "an .env file")).map(
    ([k, v]) => [o.bool("lowercase", false) ? k.toLowerCase() : k, guess(v, auto(o))] as [string, J],
  );
  return out(dump(unflattenPairs(pairs, o.str("separator", "") ?? "", false), indentOf(o)) + "\n", "data.json", {
    variables: pairs.length,
  });
};

const jsonToText: Fn = (o) => {
  const { value } = readJson(o);
  const lines: string[] = [];
  const go = (v: J, pad: string, label: string) => {
    if (Array.isArray(v)) {
      lines.push(`${pad}${label}:`);
      v.forEach((x, i) =>
        x !== null && typeof x === "object" ? go(x, pad + "  ", `- #${i + 1}`) : lines.push(`${pad}  - ${x === null ? "null" : String(x)}`),
      );
    } else if (isObj(v)) {
      if (label) lines.push(`${pad}${label}:`);
      for (const k of Object.keys(v)) go(v[k], label ? pad + "  " : pad, k);
    } else lines.push(`${pad}${label}: ${v === null ? "null" : String(v)}`);
  };
  go(value, "", "");
  return out(lines.join("\n") + "\n", "data.txt", { lines: lines.length });
};
const textToJson: Fn = (o) => {
  const t = readText(o, "input", "some text");
  const mode = o.str("mode", "lines") ?? "lines";
  let v: J;
  if (mode === "string") v = t;
  else if (mode === "pairs") {
    const r: JObj = {};
    t.replace(/\r\n?/g, "\n")
      .split("\n")
      .forEach((l, i) => {
        if (!l.trim()) return;
        const m = /^\s*([^:=]+?)\s*[:=]\s*(.*)$/.exec(l);
        if (!m) throw E("INVALID_LINE", `Line ${i + 1} is not in the form key: value.`);
        setKey(r, m[1], guess(m[2], auto(o)));
      });
    v = r;
  } else
    v = t
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .filter((l) => (o.bool("keepEmpty", false) ? true : l.trim() !== ""))
      .map((l) => guess(o.bool("trim", true) ? l.trim() : l, auto(o)));
  return out(dump(v, indentOf(o)) + "\n", "data.json", {});
};

const json5Out: Fn = (o) => {
  const { value } = readJson(o);
  return out(JSON5.stringify(value, null, indentOf(o) as number) + "\n", "data.json5", {});
};
const json5In: Fn = (o) => {
  let v: unknown;
  try {
    v = JSON5.parse(readText(o, "input", "JSON5"));
  } catch (e) {
    const m = /at (\d+):(\d+)/.exec(e instanceof Error ? e.message : "");
    throw E("INVALID_JSON5", m ? `Invalid JSON5 at line ${m[1]}, column ${m[2]}.` : "This is not valid JSON5.");
  }
  return out(dump(plain(v as J), indentOf(o)) + "\n", "data.json", {});
};
const tomlOut: Fn = (o) => {
  const { value } = readJson(o);
  if (!isObj(value)) throw E("NEED_OBJECT", 'TOML needs an object at the top, such as {"title": "x"}.');
  let hasNull = false;
  walk(value, (x) => {
    if (x === null) hasNull = true;
  });
  if (hasNull)
    throw E(
      "NULL_NOT_ALLOWED",
      "TOML has no null value, so this data cannot be converted without losing information. Remove the null values first.",
    );
  return out(tomlStringify(value as Record<string, unknown>) + "\n", "data.toml", {});
};
const tomlIn: Fn = (o) => {
  let v: unknown;
  try {
    v = tomlParse(readText(o, "input", "TOML"));
  } catch (e) {
    throw E("INVALID_TOML", `This is not valid TOML: ${e instanceof Error ? e.message.split("\n")[0] : "unknown problem"}`);
  }
  return out(
    JSON.stringify(v, (_k, x) => (x instanceof Date ? x.toISOString() : typeof x === "bigint" ? Number(x) : x), indentOf(o)) + "\n",
    "data.json",
    {},
  );
};

const sqlToJson: Fn = (o) => {
  const lines = readText(o, "input", "query results")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((l) => l.trim());
  const content = lines.filter(
    (l) =>
      !/^\s*\+[-+=]+\+\s*$/.test(l) &&
      !/^\s*-+(\+-+)+\s*$/.test(l) &&
      !/^\(\d+ rows?\)$/.test(l.trim()) &&
      !/^\d+ rows? in set/.test(l.trim()),
  );
  if (content.length < 2)
    throw E("INVALID_RESULTS", "Paste query results with a header line and at least one row (psql, MySQL or tab-separated output).");
  const boxed = content[0].trim().startsWith("|");
  let rows: string[][];
  if (boxed)
    rows = content.map((l) =>
      l
        .trim()
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((c) => c.trim()),
    );
  else if (content[0].includes("|")) rows = content.map((l) => l.split("|").map((c) => c.trim()));
  else if (content[0].includes("\t")) rows = readDelimited(content.join("\n"), "\t");
  else rows = content.map((l) => l.trim().split(/\s{2,}/));
  const objs = rowsToObjects(
    rows.map((r) => r.map((c) => (c === "NULL" || c === "<null>" ? "null" : c))),
    true,
    true,
    false,
  );
  return out(dump(objs, indentOf(o)) + "\n", "data.json", { rows: objs.length }, undefined, [
    "Text results do not say whether a column is text or a number, so values that look like numbers or true/false are converted.",
  ]);
};

export const CONVERT_TOOLS: Record<string, Fn> = {
  "json-to-xml": jsonToXml,
  "xml-to-json": xmlToJson,
  "json-to-tsv": jsonToDelimited("\t", "data", "tsv"),
  "tsv-to-json": delimitedToJson("\t"),
  "json-to-markdown": jsonToMarkdown,
  "markdown-table-to-json": markdownToJson,
  "json-to-html-table": jsonToHtml,
  "html-table-to-json": htmlToJson,
  "json-to-excel": jsonToExcel,
  "excel-to-json": excelToJson,
  "json-to-pdf": jsonToPdf,
  "json-to-bson": jsonToBson,
  "bson-to-json": bsonToJson,
  "json-to-messagepack": jsonToMsgpack,
  "messagepack-to-json": msgpackToJson,
  "json-to-base64": jsonToBase64,
  "base64-to-json": base64ToJson,
  "json-to-jsonl": jsonToJsonl,
  "jsonl-to-json": jsonlToJson,
  "json-to-url-parameters": jsonToQuery,
  "url-parameters-to-json": queryToJson,
  "json-to-properties": jsonToProps,
  "properties-to-json": propsToJson,
  "json-to-env": jsonToEnv,
  "env-to-json": envToJson,
  "json-to-text": jsonToText,
  "text-to-json": textToJson,
  "json-to-json5": json5Out,
  "json5-to-json": json5In,
  "json-to-toml": tomlOut,
  "toml-to-json": tomlIn,
  "sql-results-to-json": sqlToJson,
};
export { jsonToDelimited };
