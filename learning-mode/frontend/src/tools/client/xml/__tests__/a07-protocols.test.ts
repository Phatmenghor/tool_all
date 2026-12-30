import { File as NodeFile } from "node:buffer";
import ExcelJS from "exceljs";
import { expect } from "vitest";
import { kat, run, sh } from "../../dev/__tests__/w4-harness";

const category = "xml-tools";
const xml = (slug: string, source: string, options: Record<string, unknown> = {}) => run(category, slug, { source, ...options });
const documentOf = (source: string) => new DOMParser().parseFromString(source, "application/xml");
const w11 = "http://schemas.xmlsoap.org/wsdl/";
const w20 = "http://www.w3.org/ns/wsdl";
const soap11 = "http://schemas.xmlsoap.org/soap/envelope/";
const soap12 = "http://www.w3.org/2003/05/soap-envelope";
const xslt = "http://www.w3.org/1999/XSL/Transform";
const xsd = "http://www.w3.org/2001/XMLSchema";
const wsdl = `<w:definitions xmlns:w="${w11}" xmlns:m="urn:fixture" targetNamespace="urn:fixture">
  <w:message name="ReadRequest"><w:part name="payload" element="m:ReadInput"/></w:message>
  <w:portType name="Reader"><w:operation name="Read"><w:input message="m:ReadRequest"/></w:operation></w:portType>
</w:definitions>`;

kat(category, "excel-to-xml", "DOM readback of hand-mapped Excel cells", async () => {
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Fixture").addRows([
    ["sku", "label"],
    ["007", "Tea & rice"],
    ["012", "café"],
  ]);
  const file = new NodeFile([new Uint8Array(await book.xlsx.writeBuffer())], "fixture.xlsx") as unknown as File;
  const output = await run(category, "excel-to-xml", { root: "stock", row: "item" }, undefined, [file]);
  const root = documentOf(output).documentElement;
  expect(root.localName).toBe("stock");
  expect(
    Array.from(root.children, (item) => [item.localName, item.querySelector("sku")?.textContent, item.querySelector("label")?.textContent]),
  ).toEqual([
    ["item", "007", "Tea & rice"],
    ["item", "012", "café"],
  ]);
});

kat(category, "xquery-tester", "Hand-filtered and lexically ordered attribute values", async () => {
  const source = '<items><item kind="tea" sku="B"/><item kind="rice" sku="C"/><item kind="tea" sku="A"/></items>';
  const result = await xml("xquery-tester", source, {
    query: 'for $i in /items/item where $i/@kind = "tea" order by $i/@sku return $i/@sku',
  });
  expect(result).toEqual({ results: ["A", "B"], count: 2 });
});

kat(category, "xslt-validator", "System xsltproc executes the XSLT 1.0 fixture and rejects an invalid select", async () => {
  const good = `<xsl:stylesheet xmlns:xsl="${xslt}" version="1.0"><xsl:template match="/">
    <count><xsl:value-of select="count(/items/item)"/></count>
  </xsl:template></xsl:stylesheet>`;
  const bad = good.replace("count(/items/item)", "count(");
  const data = "<items><item/><item/></items>";
  expect(sh({ "sheet.xsl": good, "data.xml": data }, "xsltproc", ["--nonet", "sheet.xsl", "data.xml"])).toContain("<count>2</count>");
  expect(() => sh({ "sheet.xsl": bad, "data.xml": data }, "xsltproc", ["--nonet", "sheet.xsl", "data.xml"])).toThrow();
  expect(await xml("xslt-validator", good)).toEqual({ valid: true, version: "1.0", profile: "local-xml" });
  await expect(xml("xslt-validator", bad)).rejects.toThrow();
});

kat(category, "wsdl-generator", "DOM traversal of WSDL binding, request QName and escaped endpoint", async () => {
  const endpoint = "https://example.invalid/soap?a=1&b=2";
  const output = await xml("wsdl-generator", "urn:fixture", { operation: "Read", service: "Reader", endpoint });
  const doc = documentOf(output);
  expect(doc.documentElement.namespaceURI).toBe(w11);
  expect(doc.documentElement.getAttribute("targetNamespace")).toBe("urn:fixture");
  expect(Array.from(doc.getElementsByTagNameNS(w11, "message"), (item) => item.getAttribute("name"))).toEqual([
    "ReadRequest",
    "ReadResponse",
  ]);
  expect(doc.getElementsByTagNameNS(w11, "part")[0].getAttribute("element")).toBe("tns:Read");
  expect(doc.getElementsByTagNameNS("http://schemas.xmlsoap.org/wsdl/soap/", "address")[0].getAttribute("location")).toBe(endpoint);
});

kat(category, "soap-xml-formatter", "DOM readback of SOAP 1.2 envelope and escaped payload", async () => {
  const source = `<s:Envelope xmlns:s="${soap12}"><s:Body><m:read xmlns:m="urn:fixture">Tea &amp; rice</m:read></s:Body></s:Envelope>`;
  const output = await xml("soap-xml-formatter", source);
  const envelope = documentOf(output).documentElement;
  expect(envelope.namespaceURI).toBe(soap12);
  expect(envelope.firstElementChild?.localName).toBe("Body");
  expect(envelope.firstElementChild?.firstElementChild).toMatchObject({
    namespaceURI: "urn:fixture",
    localName: "read",
    textContent: "Tea & rice",
  });
  expect(output).toMatch(/\n  <s:Body>/);
});

kat(category, "wsdl-viewer", "Hand-listed WSDL 1.1 components and operation", async () => {
  expect(await xml("wsdl-viewer", wsdl)).toEqual({
    version: "1.1",
    targetNamespace: "urn:fixture",
    components: [
      { kind: "message", name: "ReadRequest" },
      { kind: "part", name: "payload" },
      { kind: "portType", name: "Reader" },
      { kind: "operation", name: "Read" },
    ],
  });
});

kat(category, "wsdl-validator", "Hand-counted WSDL components and duplicate-name rejection", async () => {
  expect(await xml("wsdl-validator", wsdl)).toEqual({ valid: true, version: "1.1", targetNamespace: "urn:fixture", components: 2 });
  const duplicate = wsdl.replace("</w:definitions>", '<w:message name="ReadRequest"/></w:definitions>');
  await expect(xml("wsdl-validator", duplicate)).rejects.toMatchObject({ code: "INVALID_WSDL" });
});

kat(category, "wsdl-to-soap-request", "DOM readback of WSDL input QName and SOAP envelope version", async () => {
  const w20Source = `<description xmlns="${w20}" xmlns:m="urn:fixture" targetNamespace="urn:fixture">
    <interface name="Reader"><operation name="Read"><input element="m:ReadInput"/></operation></interface></description>`;
  for (const [source, envelopeNs] of [
    [wsdl, soap11],
    [w20Source, soap12],
  ]) {
    const output = await xml("wsdl-to-soap-request", source, { operation: "Read" });
    const root = documentOf(output).documentElement;
    expect(root.namespaceURI).toBe(envelopeNs);
    const body = root.getElementsByTagNameNS(envelopeNs, "Body")[0];
    expect(body.firstElementChild).toMatchObject({ namespaceURI: "urn:fixture", localName: "ReadInput" });
  }
});

type RefEntry = { term: string; example?: string; description: string };
const reference = async (slug: string, term: string): Promise<RefEntry> => {
  const output = await xml(slug, "", { search: term });
  const item = output.matches.find((row: RefEntry) => row.term === term);
  expect(item).toBeDefined();
  return item;
};

kat(category, "xml-syntax-reference", "XML 1.0 predefined entity output decoded by DOM", async () => {
  const item = await reference("xml-syntax-reference", "Entity references");
  expect(documentOf(`<r>${item.example}</r>`).documentElement.textContent).toBe("& < > ' \"");
});

kat(category, "xml-namespace-reference", "XML namespace declaration URI reported by the DOM", async () => {
  const item = await reference("xml-namespace-reference", "xmlns reserved prefix");
  const attr = documentOf('<e xmlns:x="urn:fixture"/>').documentElement.attributes[0];
  expect(item.example).toBe(attr.namespaceURI);
  expect(attr.namespaceURI).toBe("http://www.w3.org/2000/xmlns/");
});

kat(category, "xpath-reference", "Native DOM XPath evaluates the published count example", async () => {
  const item = await reference("xpath-reference", "last position count id local-name namespace-uri name");
  const doc = documentOf("<orders><order/><order/><order/></orders>");
  expect(doc.evaluate(item.example!, doc, null, XPathResult.NUMBER_TYPE, null).numberValue).toBe(3);
});

kat(category, "xquery-reference", "XQuery sequence semantics from a hand-checked quantified expression", async () => {
  const item = await reference("xquery-reference", "Quantified expression");
  expect(item.example).toMatch(/^every \$n in \(1, 2, 3\) satisfies \$n gt 0$/);
  expect(item.description).toMatch(/every.*all|all.*every/i);
});

kat(category, "xslt-reference", "DOM checks the XSLT 1.0 stylesheet namespace and version", async () => {
  const item = await reference("xslt-reference", "xsl:stylesheet / xsl:transform");
  expect(documentOf(item.example!).documentElement).toMatchObject({ localName: "stylesheet", namespaceURI: xslt });
  expect(documentOf(item.example!).documentElement.getAttribute("version")).toBe("1.0");
});

kat(category, "xsd-reference", "System xmllint checks the minimum inclusive boundary from the example", async () => {
  const item = await reference("xsd-reference", "minInclusive minExclusive maxInclusive maxExclusive totalDigits fractionDigits");
  const schema = `<xs:schema xmlns:xs="${xsd}"><xs:element name="x"><xs:simpleType><xs:restriction base="xs:integer">${item.example}</xs:restriction></xs:simpleType></xs:element></xs:schema>`;
  expect(
    sh({ "fixture.xsd": schema, "fixture.xml": "<x>0</x>" }, "xmllint", ["--nonet", "--noout", "--schema", "fixture.xsd", "fixture.xml"]),
  ).toBe("");
  expect(() =>
    sh({ "fixture.xsd": schema, "fixture.xml": "<x>-1</x>" }, "xmllint", ["--nonet", "--noout", "--schema", "fixture.xsd", "fixture.xml"]),
  ).toThrow(/minInclusive/);
});

kat(category, "dtd-reference", "System xmllint enforces the reference EMPTY declaration", async () => {
  const item = await reference("dtd-reference", "DOCTYPE");
  expect(sh({ "fixture.xml": `${item.example}<order/>` }, "xmllint", ["--nonet", "--valid", "--noout", "fixture.xml"])).toBe("");
  expect(() =>
    sh({ "fixture.xml": `${item.example}<order>content</order>` }, "xmllint", ["--nonet", "--valid", "--noout", "fixture.xml"]),
  ).toThrow(/was declared EMPTY/);
});

kat(category, "soap-reference", "W3C SOAP 1.2 envelope namespace", async () => {
  expect((await reference("soap-reference", "Envelope")).example).toBe(soap12);
});

kat(category, "wsdl-reference", "WSDL 1.1 portType and WSDL 2.0 interface terminology", async () => {
  const item = await reference("wsdl-reference", "portType / interface");
  expect(item.description).toMatch(/WSDL 2\.0 uses interface where WSDL 1\.1 uses portType/);
});

kat(category, "xml-encoding-reference", "UTF-8 byte order mark encoded by the native Buffer implementation", async () => {
  const bom = Buffer.from("\uFEFF").toString("hex").toUpperCase().match(/../g)!.join(" ");
  expect((await reference("xml-encoding-reference", "UTF-8")).example).toBe(bom);
});
