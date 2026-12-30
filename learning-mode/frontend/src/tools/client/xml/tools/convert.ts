/* Ordered XML interchange and flat-table conversion. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError, FileOut, TextOut } from "../../shared/report";
import { parseCsv, protectCell, toCsvText } from "../../shared/tabular";
import { declaration, parseXml } from "../core/parse";
import { boundedWorkbook, invalidWorkbook } from "../core/xlsx";
import { xmlName } from "../core/names";
import { escapeAttribute, escapeXml } from "../core/serialize";
import { fromText, xmlText, type XmlTool } from "./spec";

type Entry = Record<string, string>;
const workbookMime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const rootOption = { name: "root", type: "text", default: "rows" } as const;
const rowOption = { name: "row", type: "text", default: "row" } as const;

function invalid(): never {
  throw new ClientToolError("INVALID_OPTION", runtimeT("xmlTools.errors.mapping"));
}

/** Encodes the DOM as ordered markup events, retaining attribute order and mixed content. */
function encode(source: string): { events: Entry[] } {
  const doc = parseXml(source);
  const events: Entry[] = [];
  const header = source.match(declaration)?.[1];
  if (header) events.push({ kind: "declaration", value: header });
  function visit(node: Node) {
    if (node.nodeType === 1) {
      const element = node as Element;
      events.push({ kind: "open", name: element.tagName });
      for (const attr of Array.from(element.attributes)) events.push({ kind: "attribute", name: attr.name, value: attr.value });
      for (const child of Array.from(element.childNodes)) visit(child);
      events.push({ kind: "close" });
      return;
    }
    const kind = ({ 3: "text", 4: "cdata", 7: "instruction", 8: "comment" } as Record<number, string>)[node.nodeType];
    if (kind) events.push({ kind, ...(node.nodeType === 7 ? { name: node.nodeName } : {}), value: node.nodeValue ?? "" });
  }
  for (const child of Array.from(doc.childNodes)) visit(child);
  return { events };
}

/** Checks the interchange shape while rebuilding syntax from escaped values. */
function decode(value: unknown) {
  if (typeof value !== "object" || value === null || !("events" in value) || !Array.isArray(value.events)) invalid();
  const stack: string[] = [];
  const parts: string[] = [];
  let open = false;
  let size = 0;
  for (const raw of value.events as unknown[]) {
    if (typeof raw !== "object" || raw === null || !Object.hasOwn(raw, "kind")) invalid();
    const event = raw as Entry;
    const data = Object.hasOwn(event, "value") && typeof event.value === "string" ? event.value : "";
    const name = Object.hasOwn(event, "name") && typeof event.name === "string" ? event.name : "";
    let part = "";
    if (event.kind !== "attribute" && open) {
      part = ">";
      open = false;
    }
    switch (event.kind) {
      case "declaration":
        if (parts.length || data.match(declaration)?.[1] !== data) invalid();
        part += data;
        break;
      case "open":
        stack.push(xmlName(name, true));
        part += `<${name}`;
        open = true;
        break;
      case "attribute":
        if (!open) invalid();
        part = ` ${xmlName(name, true)}="${escapeAttribute(data)}"`;
        break;
      case "close": {
        const closing = stack.pop();
        if (!closing) invalid();
        part += `</${closing}>`;
        break;
      }
      case "text":
        part += escapeXml(data);
        break;
      case "cdata":
        part += `<![CDATA[${data.replaceAll("]]>", "]]]]><![CDATA[>")}]]>`;
        break;
      case "comment":
        if (data.includes("--") || data.endsWith("-")) invalid();
        part += `<!--${data}-->`;
        break;
      case "instruction":
        if (data.includes("?>") || /^xml$/i.test(name)) invalid();
        part += `<?${xmlName(name, true)} ${data}?>`;
        break;
      default:
        invalid();
    }
    size += part.length;
    if (size > 200_000 || stack.length > 64) invalid();
    parts.push(part);
  }
  if (stack.length) invalid();
  const result = parts.join("");
  parseXml(result);
  return xmlText(result);
}

function table(source: string): string[][] {
  const root = parseXml(source).documentElement;
  const records = Array.from(root.children);
  const first = records[0];
  if (!first) invalid();
  const columns = Array.from(first.children, (node) => node.tagName);
  if (!columns.length || new Set(columns).size !== columns.length) invalid();
  return [
    columns,
    ...records.map((row) => {
      const cells = Array.from(row.children);
      if (cells.length !== columns.length || cells.some((cell, index) => cell.tagName !== columns[index] || cell.childElementCount))
        invalid();
      return cells.map((cell) => cell.textContent ?? "");
    }),
  ];
}

function fromTable(rows: string[][], root: string, row: string): TextOut {
  const [head, ...records] = rows;
  if (!head?.length || new Set(head).size !== head.length || records.some((record) => record.length !== head.length)) invalid();
  const names = head.map((name) => xmlName(name));
  const content = records.map(
    (record) => `  <${row}>${record.map((value, index) => `<${names[index]}>${escapeXml(value)}</${names[index]}>`).join("")}</${row}>`,
  );
  const result = [`<${root}>`, ...content, `</${root}>`].join("\n");
  parseXml(result);
  return xmlText(result);
}

export const convertTools = {
  "xml-to-yaml": fromText(async (source) => {
    const { writeYaml } = await import("../../yaml/tools/convert/shared");
    const output = writeYaml(encode(source), ["xmlMapping"]);
    return new TextOut(output.text, "document.yaml", output.mime, output.meta);
  }),
  "yaml-to-xml": fromText(async (source, opts) => {
    const { readYaml, message } = await import("../../yaml/tools/convert/shared");
    const { values, changes } = readYaml(source, opts);
    if (values.length !== 1) invalid();
    const result = decode(values[0]);
    return changes.size ? new TextOut(result.text, result.filename, result.mime, { notes: [...changes].map(message) }) : result;
  }),
  "xml-to-toml": fromText(async (source) => {
    const { stringify } = await import("smol-toml");
    return new TextOut(stringify(encode(source)), "document.toml", "application/toml");
  }),
  "toml-to-xml": fromText(async (source) => {
    const { parse } = await import("smol-toml");
    return decode(parse(source));
  }),
  "xml-to-csv": fromText(
    (source, opts) => {
      const rows = table(source);
      const output = opts.bool("protect", true)
        ? rows.map((row) => row.map((value) => (/^\s+[=+@-]/.test(value) ? "'" + value : protectCell(value))))
        : rows;
      return new TextOut(toCsvText(output, ",", false, true), "records.csv", "text/csv", { rows: output });
    },
    [{ name: "protect", type: "boolean", default: true }],
  ),
  "csv-to-xml": fromText(
    (source, opts) => fromTable(parseCsv(source, "comma")[0], xmlName(opts.str("root", "rows")!), xmlName(opts.str("row", "row")!)),
    [rootOption, rowOption],
  ),
  "xml-to-excel": fromText(async (source) => {
    const rows = table(source);
    const ExcelJS = (await import("exceljs")).default;
    const book = new ExcelJS.Workbook();
    book.addWorksheet("XML").addRows(rows);
    const bytes = new Uint8Array(await book.xlsx.writeBuffer());
    return new FileOut(new Blob([bytes], { type: workbookMime }), "records.xlsx", { rows });
  }),
  "excel-to-xml": {
    files: { label: "Excel workbook (.xlsx)", accept: [".xlsx"], min: 1, max: 1 },
    options: [rootOption, rowOption],
    async run({ files, options }) {
      if (files?.length !== 1) invalidWorkbook();
      let worksheet;
      try {
        const bytes = await boundedWorkbook(files[0]);
        const ExcelJS = (await import("exceljs")).default;
        const book = new ExcelJS.Workbook();
        await book.xlsx.load(bytes.buffer);
        worksheet = book.worksheets[0];
      } catch {
        invalidWorkbook();
      }
      if (!worksheet || worksheet.rowCount > 5_000 || worksheet.columnCount > 128) invalidWorkbook();
      const rows = Array.from({ length: worksheet.rowCount }, (_, index) => {
        const row = worksheet.getRow(index + 1);
        return Array.from({ length: worksheet.columnCount }, (_, column) => {
          const cell = row.getCell(column + 1);
          if (cell.formula) invalidWorkbook();
          return cell.text;
        });
      });
      return fromTable(rows, xmlName(String(options.root ?? "rows")), xmlName(String(options.row ?? "row")));
    },
  },
  "xml-to-html": fromText((source) => {
    const [head, ...records] = table(source);
    const html = `<!doctype html>\n<html lang="en"><meta charset="utf-8"><title>XML</title><table><thead><tr>${head.map((name) => `<th>${escapeXml(name)}</th>`).join("")}</tr></thead><tbody>${records
      .map((record) => `<tr>${record.map((value) => `<td>${escapeXml(value)}</td>`).join("")}</tr>`)
      .join("\n")}</tbody></table></html>`;
    return new TextOut(html, "records.html", "text/html");
  }),
  "html-to-xml": fromText(
    (source, opts) => {
      // Template content is inert, including image, script and iframe elements.
      const template = document.createElement("template");
      template.innerHTML = source;
      const root = xmlName(opts.str("root", "fragment")!);
      const body = new XMLSerializer().serializeToString(template.content);
      const result = `<${root}>${body}</${root}>`;
      parseXml(result);
      return xmlText(result);
    },
    [{ name: "root", type: "text", default: "fragment" }],
  ),
  "xml-to-sql": fromText(
    (source, opts) => {
      const [columns, ...rows] = table(source);
      const identifier = (value: string) => '"' + value.replaceAll('"', '""') + '"';
      const literal = (value: string) => "E'" + value.replaceAll("\\", "\\\\").replaceAll("'", "''") + "'";
      const name = identifier(opts.str("table", "records")!);
      const head = `INSERT INTO ${name} (${columns.map(identifier).join(", ")}) VALUES`;
      const lines = rows.map((row) => `  (${row.map(literal).join(", ")})`);
      return new TextOut(`${head}\n${lines.join(",\n")};\n`, "records.sql", "application/sql");
    },
    [{ name: "table", type: "text", default: "records" }],
  ),
  "xml-to-plain-text": fromText((source) => new TextOut(parseXml(source).documentElement.textContent ?? "", "document.txt")),
} satisfies Record<string, XmlTool>;
