/* Retained and discarded information across the XML interchange formats. */
import { File as NodeFile } from "node:buffer";
import { describe, expect, it } from "vitest";
import { XML_ENGINES } from "..";
import { JSON_ENGINES } from "../../json";
import { FileOut, TextOut } from "../../shared/report";
import { parseXml } from "../core/parse";

const source =
  '<?draft provisional?><records><!-- internal --><record count="2"><item><![CDATA[Tea & rice]]></item><sku>002</sku></record></records>';
const table = [
  ["item", "sku"],
  ["Tea & rice", "002"],
];

async function textResult(slug: string, text: string, options: Record<string, unknown> = {}): Promise<string> {
  const runner = XML_ENGINES[slug] ?? JSON_ENGINES[slug];
  const output = (await runner({ text, options: { input: text, ...options } })) as TextOut;
  return output.text;
}

function checkFlatResult(result: string) {
  const doc = parseXml(result);
  const row = doc.documentElement.firstElementChild!;
  expect(Array.from(row.children, (el) => [el.tagName, el.textContent])).toEqual([
    ["item", "Tea & rice"],
    ["sku", "002"],
  ]);
  expect(row.hasAttribute("count")).toBe(false);
  expect(doc.createTreeWalker(doc, NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_PROCESSING_INSTRUCTION).nextNode()).toBeNull();
}

describe("XML conversion losses", () => {
  it("JSON retains opted-in attributes, repeated values, and character data", async () => {
    const original = '<?draft provisional?><records><!-- note --><sku id="x">002</sku><sku><![CDATA[Tea & rice]]></sku></records>';
    const options = { attributes: true, autoTypes: false };
    const json = await textResult("xml-to-json", original, options);
    const parsed = JSON.parse(json);
    expect(parsed).toEqual({ records: { sku: [{ "@id": "x", "#text": "002" }, "Tea & rice"] } });
    const xml = await textResult("json-to-xml", JSON.stringify(parsed.records), { root: "records" });
    expect(JSON.parse(await textResult("xml-to-json", xml, options))).toEqual(parsed);
    const doc = parseXml(xml);
    expect(
      doc
        .createTreeWalker(doc, NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_CDATA_SECTION | NodeFilter.SHOW_PROCESSING_INSTRUCTION)
        .nextNode(),
    ).toBeNull();
  });

  it("CSV preserves leaf cell strings and drops source metadata", async () => {
    const csv = await textResult("xml-to-csv", source);
    expect(csv).toBe("item,sku\r\nTea & rice,002\r\n");
    checkFlatResult(await textResult("csv-to-xml", csv));
  });

  it("Excel preserves string cells through the actual generated workbook", async () => {
    const out = (await XML_ENGINES["xml-to-excel"]({ text: source, options: {} })) as FileOut;
    expect(out.summary?.rows).toEqual(table);
    const buffer =
      typeof out.blob.arrayBuffer === "function"
        ? await out.blob.arrayBuffer()
        : await new Promise<ArrayBuffer>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as ArrayBuffer);
            reader.onerror = () => reject(reader.error);
            reader.readAsArrayBuffer(out.blob);
          });
    const file = new NodeFile([new Uint8Array(buffer)], out.filename) as unknown as File;
    const restored = (await XML_ENGINES["excel-to-xml"]({ text: "", options: {}, files: [file] })) as TextOut;
    checkFlatResult(restored.text);
  });

  it("rejects a workbook with malformed UTF-8 XML before import", async () => {
    const JSZip = (await import("jszip")).default;
    const archive = new JSZip();
    archive.file("[Content_Types].xml", "<Types/>");
    archive.file("xl/workbook.xml", Uint8Array.of(0xc3));
    const buffer = await archive.generateAsync({ type: "arraybuffer", compression: "STORE" });
    const file = new NodeFile([new Uint8Array(buffer)], "encoding.xlsx") as unknown as File;
    await expect(XML_ENGINES["excel-to-xml"]({ text: "", options: {}, files: [file] })).rejects.toThrow(
      "Choose a simple .xlsx workbook with a header row, up to 2 MB, without formulas.",
    );
  });

  it("HTML import keeps table markup as XHTML rather than reconstructing the source records", async () => {
    const html = await textResult("xml-to-html", source);
    const xml = await textResult("html-to-xml", html);
    const doc = parseXml(xml);
    const rows = doc.getElementsByTagNameNS("http://www.w3.org/1999/xhtml", "tr");
    expect(Array.from(rows, (row) => Array.from(row.children, (cell) => cell.textContent))).toEqual(table);
    expect(doc.getElementsByTagName("record")).toHaveLength(0);
  });

  it("SQL outputs leaf values as strings and has no reverse converter", async () => {
    const sql = await textResult("xml-to-sql", source, { table: 'Order "records"' });
    expect(sql).toBe(`INSERT INTO "Order ""records""" ("item", "sku") VALUES\n  (E'Tea & rice', E'002');\n`);
    expect(XML_ENGINES["sql-to-xml"]).toBeUndefined();
  });
});
