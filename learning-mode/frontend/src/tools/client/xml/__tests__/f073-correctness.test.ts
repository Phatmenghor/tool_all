import { Buffer, File as NodeFile } from "node:buffer";
import ExcelJS from "exceljs";
import { load } from "js-yaml";
import JSZip from "jszip";
import { expect } from "vitest";
import { kat, run, sh } from "../../dev/__tests__/w4-harness";

const category = "xml-tools";
const xml = (slug: string, source: string, options: Record<string, unknown> = {}) => run(category, slug, { source, ...options });
const check = (slug: string, oracle: string, test: () => unknown) => kat(category, slug, oracle, test);
const documentOf = (source: string) => new DOMParser().parseFromString(source, "application/xml");

const atom = "http://www.w3.org/2005/Atom";
const updated = "2024-02-29T10:20:30+07:00";
const header = `<id>urn:feed:1</id><title>Tea &amp; rice</title><updated>${updated}</updated><author><name>Sok</name></author>`;
check("atom-feed-generator", "Hand-written RFC 4287 feed", async () => {
  expect(await xml("atom-feed-generator", "A < B", { title: "Tea & rice", link: "urn:feed:1", updated, author: "Sok" })).toBe(
    `<feed xmlns="${atom}">${header}<link href="urn:feed:1"/><subtitle>A &lt; B</subtitle></feed>`,
  );
  await expect(
    xml("atom-feed-generator", "News", {
      title: "News",
      link: "urn:feed:1",
      author: "Sok",
      updated: "2023-02-29T10:20:30+07:00",
    }),
  ).rejects.toMatchObject({ code: "INVALID_FEED" });
});
check("atom-feed-validator", "RFC 4287 entries and RFC 3339 calendar dates", async () => {
  const entry = `<entry><id>urn:entry:1</id><title>Update</title><updated>${updated}</updated><link href="urn:entry:1"/></entry>`;
  const feed = `<feed xmlns="${atom}">${header}${entry}</feed>`;
  expect(await xml("atom-feed-validator", feed)).toEqual({ valid: true, title: "Tea & rice", entries: 1 });
  await expect(xml("atom-feed-validator", feed.replace(updated, "2023-02-29T10:20:30+07:00"))).rejects.toMatchObject({
    code: "INVALID_FEED",
  });
});

const rss = "<title>Tea &amp; rice</title><link>https://example.test/?a=1&amp;b=2</link><description>A &lt; B</description>";
check("rss-feed-generator", "Hand-written RSS 2.0 channel", async () => {
  expect(await xml("rss-feed-generator", "A < B", { title: "Tea & rice", link: "https://example.test/?a=1&b=2" })).toBe(
    `<rss version="2.0"><channel>${rss}</channel></rss>`,
  );
});
check("rss-feed-validator", "Hand-counted RSS items excluding extension elements", async () => {
  const source = `<rss version="2.0" xmlns:e="urn:extension"><channel>${rss}<e:item/><item><description>News</description></item></channel></rss>`;
  expect(await xml("rss-feed-validator", source)).toEqual({ valid: true, version: "2.0", title: "Tea & rice", items: 1 });
  await expect(xml("rss-feed-validator", source.replace("<item><description>News</description></item>", "<item/>"))).rejects.toMatchObject({
    code: "INVALID_FEED",
  });
});

const soap11 = "http://schemas.xmlsoap.org/soap/envelope/";
const soap12 = "http://www.w3.org/2003/05/soap-envelope";
const envelope = (body: string, ns = soap11) => `<s:Envelope xmlns:s="${ns}"><s:Body>${body}</s:Body></s:Envelope>`;
const payload = '<m:Item xmlns:m="urn:sample">ក &amp; rice</m:Item>';
const fault = envelope("<s:Fault><faultcode>s:Client</faultcode><faultstring>Bad &amp; missing</faultstring></s:Fault>");

check("soap-request-generator", "Hand-written SOAP 1.1 envelope", async () => {
  expect(await xml("soap-request-generator", payload, { soapVersion: "1.1" })).toBe(envelope(payload));
});
check("soap-response-generator", "Hand-written SOAP 1.2 envelope", async () => {
  expect(await xml("soap-response-generator", payload, { soapVersion: "1.2" })).toBe(envelope(payload, soap12));
});
check("soap-fault-analyzer", "Hand-mapped SOAP 1.1 fault with decoded entity", async () => {
  expect(await xml("soap-fault-analyzer", fault)).toEqual({
    version: "1.1",
    fault: true,
    fields: [
      { name: "faultcode", value: "s:Client" },
      { name: "faultstring", value: "Bad & missing" },
    ],
  });
});
check("soap-api-tester", "Hand-written curl command and SOAP 1.1 media type", async () => {
  const source = envelope("<item>Tea</item>");
  const endpoint = "https://example.test/soap?name=tea&size=2";
  expect(await xml("soap-api-tester", source, { endpoint })).toMatchObject({
    version: "1.1",
    fault: false,
    command: `curl --request POST --header 'Content-Type: text/xml; charset=utf-8' --data-binary '${source}' -- '${endpoint}'`,
  });
});
check("soap-xml-formatter", "Hand-indented SOAP 1.1 XML", async () => {
  expect(await xml("soap-xml-formatter", envelope(payload))).toBe(
    `<s:Envelope xmlns:s="${soap11}">\n  <s:Body>\n    ${payload}\n  </s:Body>\n</s:Envelope>`,
  );
});

const w11 = "http://schemas.xmlsoap.org/wsdl/";
const w20 = "http://www.w3.org/ns/wsdl";
const wsdl = `<description xmlns="${w20}" xmlns:m="urn:demo" targetNamespace="urn:demo"><interface name="Catalog"><operation name="List"><input element="m:ListItems"/></operation></interface></description>`;
check("wsdl-viewer", "Hand-listed named WSDL 2.0 components", async () => {
  expect(await xml("wsdl-viewer", wsdl)).toEqual({
    version: "2.0",
    targetNamespace: "urn:demo",
    components: [
      { kind: "interface", name: "Catalog" },
      { kind: "operation", name: "List" },
    ],
  });
});
check("wsdl-validator", "Hand-counted WSDL 2.0 top-level components", async () => {
  expect(await xml("wsdl-validator", wsdl)).toEqual({ valid: true, version: "2.0", targetNamespace: "urn:demo", components: 1 });
});
check("wsdl-to-soap-request", "WSDL 2.0 input QName in a SOAP 1.2 body", async () => {
  const doc = documentOf(await xml("wsdl-to-soap-request", wsdl, { operation: "List" }));
  expect(doc.documentElement.namespaceURI).toBe(soap12);
  const body = doc.getElementsByTagNameNS(soap12, "Body")[0];
  expect(Array.from(body.children, (el) => [el.namespaceURI, el.localName])).toEqual([["urn:demo", "ListItems"]]);
});
check("wsdl-generator", "Hand-mapped WSDL 1.1 message names and SOAP address", async () => {
  const endpoint = "https://example.test/catalog?a=1&b=2";
  const doc = documentOf(await xml("wsdl-generator", "urn:catalog", { service: "Catalog", operation: "List", endpoint }));
  expect([doc.documentElement.namespaceURI, doc.documentElement.getAttribute("targetNamespace")]).toEqual([w11, "urn:catalog"]);
  expect(
    Array.from(doc.getElementsByTagNameNS(w11, "message"), (el) => [
      el.getAttribute("name"),
      el.firstElementChild?.getAttribute("element"),
    ]),
  ).toEqual([
    ["ListRequest", "tns:List"],
    ["ListResponse", "tns:ListResponse"],
  ]);
  expect(doc.getElementsByTagNameNS(w11 + "soap/", "address")[0].getAttribute("location")).toBe(endpoint);
});

async function reference(slug: string, term: string): Promise<{ term: string; description: string; example?: string }> {
  const { matches } = await xml(slug, "", { search: term, locale: "en" });
  const entry = matches.find((row: { term: string }) => row.term === term);
  expect(entry).toBeDefined();
  return entry;
}

check("dtd-reference", "libxml2 validates the reference document type", async () => {
  const { example } = await reference("dtd-reference", "DOCTYPE");
  const flags = ["--nonet", "--valid", "--noout", "test.xml"];
  expect(sh({ "test.xml": `${example}<order/>` }, "xmllint", flags)).toBe("");
  expect(() => sh({ "test.xml": `${example}<order>text</order>` }, "xmllint", flags)).toThrow(/declared EMPTY/);
});
check("soap-reference", "SOAP 1.2 envelope namespace URI", async () => {
  expect((await reference("soap-reference", "Envelope")).example).toBe(soap12);
});
check("wsdl-reference", "WSDL 1.1 and 2.0 service endpoint component names", async () => {
  const row = await reference("wsdl-reference", "service / port / endpoint");
  expect(row.description.match(/WSDL (\d\.\d) calls them (\w+)/g)?.map((part) => part.split(" calls them "))).toEqual([
    ["WSDL 1.1", "ports"],
    ["WSDL 2.0", "endpoints"],
  ]);
});
check("xml-encoding-reference", "Node Buffer UTF-16LE BOM and its byte reversal", async () => {
  const le = Buffer.from("\uFEFF", "utf16le");
  const hex = (bytes: Buffer) => Array.from(bytes, (byte) => byte.toString(16).toUpperCase()).join(" ");
  expect((await reference("xml-encoding-reference", "UTF-16 / UTF-16BE / UTF-16LE")).example).toBe(
    `${hex(Buffer.from(le).swap16())} / ${hex(le)}`,
  );
});
check("xml-namespace-reference", "XMLNS expanded attribute namespace", async () => {
  expect((await reference("xml-namespace-reference", "xmlns reserved prefix")).example).toBe(
    documentOf('<item xmlns:p="urn:test"/>').documentElement.getAttributeNode("xmlns:p")?.namespaceURI,
  );
});
check("xml-syntax-reference", "DOM decodes all five XML predefined entities", async () => {
  const row = await reference("xml-syntax-reference", "Entity references");
  expect(documentOf(`<item>${row.example}</item>`).documentElement.textContent).toBe("& < > ' \"");
});

check("svg-xml-validator", "SVG viewBox number and comma-wsp grammar", async () => {
  const svg = (viewBox: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"><g><circle/></g></svg>`;
  expect(await xml("svg-xml-validator", svg("-1, 0  2e1, .5"))).toEqual({
    valid: true,
    elements: 3,
    viewBox: "-1, 0  2e1, .5",
  });
  for (const invalid of ["", "0,,0,20,30", "0 0 -20 30"]) {
    await expect(xml("svg-xml-validator", svg(invalid))).rejects.toMatchObject({ code: "INVALID_XML_STRUCTURE" });
  }
});

check("xml-encoding-checker", "Node UTF-8 byte count with supplementary Unicode", async () => {
  const source = '<?xml version="1.0" encoding="UTF-8"?><r>ខ្ញុំ🙂</r>';
  expect(await xml("xml-encoding-checker", source)).toEqual({
    declared: "UTF-8",
    leadingBom: false,
    utf8Bytes: Buffer.byteLength(source),
    originalBytesAvailable: false,
  });
});
check("xml-flattener", "Hand-numbered repeated siblings and text nodes", async () => {
  expect(await xml("xml-flattener", '<r><a code="007"/><b/><a>one&amp;two<![CDATA[<x>]]></a></r>')).toEqual({
    rows: [
      { path: "/r[1]/a[1]/@code", value: "007" },
      { path: "/r[1]/a[2]/text()[1]", value: "one&two" },
      { path: "/r[1]/a[2]/text()[2]", value: "<x>" },
    ],
  });
});
check("xml-generator", "Hand-escaped records from CRLF-delimited input", async () => {
  expect(await xml("xml-generator", "ក & b\r\n<x>", { root: "rows", element: "item" })).toBe(
    "<rows>\n  <item>ក &amp; b</item>\n  <item>&lt;x&gt;</item>\n</rows>",
  );
});
check("xml-namespace-editor", "Default namespace and unprefixed attribute expanded names", async () => {
  const root = documentOf(await xml("xml-namespace-editor", '<r><item id="1"/></r>', { namespace: "urn:new" })).documentElement;
  expect([root.namespaceURI, root.firstElementChild?.namespaceURI, root.firstElementChild?.getAttributeNode("id")?.namespaceURI]).toEqual([
    "urn:new",
    "urn:new",
    null,
  ]);
});
check("xml-namespace-validator", "Hand-resolved element and attribute namespaces", async () => {
  expect(await xml("xml-namespace-validator", '<r xmlns:p="urn:p" xml:lang="km"><p:n/></r>')).toEqual({
    valid: true,
    namespaces: ["http://www.w3.org/2000/xmlns/", "http://www.w3.org/XML/1998/namespace", "urn:p"],
  });
});
check("xml-sample-data-generator", "Hand-written records with custom tags", async () => {
  expect(await xml("xml-sample-data-generator", "city,city,id", { root: "rows", element: "row", count: 2 })).toBe(
    "<rows>\n  <row><city>city-1</city><id>id-1</id></row>\n  <row><city>city-2</city><id>id-2</id></row>\n</rows>",
  );
});
check("xml-sanitizer", "Hand-sanitized XML retains data and removes active attributes", async () => {
  expect(await xml("xml-sanitizer", '<r><iframe/><item href="https://example.test" onclick="" id="7">ក &amp; ខ</item></r>')).toBe(
    '<r><item id="7">ក &amp; ខ</item></r>',
  );
});
check("xml-schema-analyzer", "Hand-listed direct XSD declarations and import", async () => {
  const source =
    '<schema xmlns="http://www.w3.org/2001/XMLSchema" targetNamespace="urn:demo"><import namespace="urn:types" schemaLocation="types.xsd"/><complexType name="Item"><sequence><element name="label" type="string"/></sequence></complexType></schema>';
  expect(await xml("xml-schema-analyzer", source)).toEqual({
    targetNamespace: "urn:demo",
    declarations: [
      { kind: "import", name: null, type: null, namespace: "urn:types", schemaLocation: "types.xsd" },
      { kind: "complexType", name: "Item", type: null, namespace: null, schemaLocation: null },
    ],
  });
});
check("xml-security-analyzer", "Hand-classified inert comment and CDATA contents", async () => {
  const result = await xml("xml-security-analyzer", "<r><!-- <script/> --><![CDATA[<!DOCTYPE r>]]></r>");
  expect(result).toEqual({
    activeMarkup: false,
    indicators: {
      doctype: false,
      entityDeclarations: false,
      externalResources: false,
      parameterEntities: false,
      nestedEntities: false,
      xinclude: false,
      xsltDocumentFunction: false,
      stylesheetInstruction: false,
    },
  });
});
const sitemap = "http://www.sitemaps.org/schemas/sitemap/0.9";
check("xml-sitemap-generator", "Hand-written Sitemap 0.9 URLs and escaping", async () => {
  expect(await xml("xml-sitemap-generator", "https://example.test/a?q=1&n=2\nhttps://example.test/b")).toBe(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${sitemap}">\n  <url><loc>https://example.test/a?q=1&amp;n=2</loc></url>\n  <url><loc>https://example.test/b</loc></url>\n</urlset>`,
  );
});
check("xml-sitemap-validator", "Hand-counted Sitemap 0.9 index entries", async () => {
  const source = `<sitemapindex xmlns="${sitemap}"><sitemap><loc>https://example.test/a.xml</loc><lastmod>2024-02-29</lastmod></sitemap><sitemap><loc>https://example.test/b.xml</loc></sitemap></sitemapindex>`;
  expect(await xml("xml-sitemap-validator", source)).toEqual({ valid: true, type: "sitemapindex", entries: 2 });
  await expect(xml("xml-sitemap-validator", source.replace("2024-02-29", "2023-02-29"))).rejects.toMatchObject({
    code: "INVALID_XML_STRUCTURE",
  });
});
check("xml-splitter", "Hand-separated children with inherited namespace", async () => {
  expect(await xml("xml-splitter", '<r xmlns="urn:r"><a>1</a><!--skip--><b/></r>')).toEqual({
    documents: ['<a xmlns="urn:r">1</a>', '<b xmlns="urn:r"/>'],
  });
});
check("xml-structure-analyzer", "Hand-counted direct children, attributes and namespaces", async () => {
  expect(await xml("xml-structure-analyzer", '<r xmlns="urn:r"><a/><b xmlns=""><c code="7"/></b></r>')).toEqual({
    root: "r",
    elements: [
      { name: "r", namespace: "urn:r", children: 2, attributes: 1 },
      { name: "a", namespace: "urn:r", children: 0, attributes: 0 },
      { name: "b", namespace: null, children: 1, attributes: 1 },
      { name: "c", namespace: null, children: 0, attributes: 1 },
    ],
  });
});
check("xml-syntax-highlighter", "Verbatim source for the syntax renderer", async () => {
  const source = "<?xml version='1.0'?>\n<!-- Khmer -->\n<r id='007'>ក &amp; ខ</r>";
  expect(await xml("xml-syntax-highlighter", source)).toBe(source);
});
check("xml-tree-viewer", "Hand-written XML tree including comment and CDATA nodes", async () => {
  expect(await xml("xml-tree-viewer", "<r><!--note--><n><![CDATA[<x>]]></n></r>")).toEqual({
    name: "r",
    namespace: null,
    attributes: {},
    children: [
      { type: "#comment", value: "note" },
      { name: "n", namespace: null, attributes: {}, children: [{ type: "#cdata-section", value: "<x>" }] },
    ],
  });
});
check("xml-to-yaml", "js-yaml decoding and hand-listed ordered XML events", async () => {
  expect(load(await xml("xml-to-yaml", '<r><n id="007"/>ក&amp;ខ</r>'))).toEqual({
    events: [
      { kind: "open", name: "r" },
      { kind: "open", name: "n" },
      { kind: "attribute", name: "id", value: "007" },
      { kind: "close" },
      { kind: "text", value: "ក&ខ" },
      { kind: "close" },
    ],
  });
});

check("excel-to-xml", "Hand-mapped cells from an ExcelJS fixture", async () => {
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Stock").addRows([
    ["sku", "name"],
    ["007", "ក & ខ"],
    ["008", "Café"],
  ]);
  const file = new NodeFile([new Uint8Array(await book.xlsx.writeBuffer())], "stock.xlsx") as unknown as File;
  const source = await run(category, "excel-to-xml", { root: "stock", row: "item" }, "", [file]);
  const root = documentOf(source).documentElement;
  expect(root.localName).toBe("stock");
  expect(
    Array.from(root.children, (item) => [item.tagName, ...Array.from(item.children, (cell) => [cell.tagName, cell.textContent])]),
  ).toEqual([
    ["item", ["sku", "007"], ["name", "ក & ខ"]],
    ["item", ["sku", "008"], ["name", "Café"]],
  ]);
});
check("xml-to-excel", "OOXML shared-string cells decoded with JSZip and DOM", async () => {
  const result = await xml(
    "xml-to-excel",
    "<items><item><sku>001</sku><qty>02</qty></item><item><sku>002</sku><qty>10</qty></item></items>",
  );
  const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(result.blob);
  });
  const zip = await JSZip.loadAsync(bytes);
  const sheet = documentOf(await zip.file("xl/worksheets/sheet1.xml")!.async("text"));
  const strings = documentOf(await zip.file("xl/sharedStrings.xml")!.async("text")).getElementsByTagName("si");
  expect(
    Array.from(sheet.getElementsByTagName("row"), (row) =>
      Array.from(row.getElementsByTagName("c"), (cell) => {
        expect(cell.getAttribute("t")).toBe("s");
        return strings[Number(cell.getElementsByTagName("v")[0].textContent)].textContent;
      }),
    ),
  ).toEqual([
    ["sku", "qty"],
    ["001", "02"],
    ["002", "10"],
  ]);
});

const modelSource = "<record><sku>007</sku><tag>true</tag><tag>false</tag></record>";
const models = {
  "xml-to-typescript": `export interface RecordModel {
sku: string;
tag: string[];
}`,
  "xml-to-c-sharp": `using System.Text.Json.Serialization;
using System.Collections.Generic;

public class RecordModel
{
[JsonPropertyName("sku")] public string Sku { get; set; }
[JsonPropertyName("tag")] public List<string> Tag { get; set; }
}`,
  "xml-to-go": `package main

type RecordModel struct {
Sku string \`json:"sku"\`
Tag []string \`json:"tag"\`
}`,
  "xml-to-kotlin": `data class RecordModel(
val sku: String,
val tag: List<String>
)`,
  "xml-to-php": `<?php

declare(strict_types=1);

class RecordModel
{
public string $sku;
/** @var string[] */
public array $tag;
}`,
};
const modelLines = (source: string) =>
  source
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
for (const [slug, expected] of Object.entries(models)) {
  check(slug, "Complete hand-written model for XML text and repeated elements", async () => {
    expect(modelLines(await xml(slug, modelSource, { rootName: "RecordModel" }))).toEqual(modelLines(expected));
  });
}
