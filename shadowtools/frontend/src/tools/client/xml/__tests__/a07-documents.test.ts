import { Buffer } from "node:buffer";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "xml-tools";
const xml = (slug: string, source: string, options: Record<string, unknown> = {}) => run(category, slug, { source, ...options });
const ns = "urn:example:items";
const source = `<r xmlns:p="${ns}"><p:item id="2">é &amp; x</p:item></r>`;

for (const slug of ["xml-viewer", "xml-syntax-highlighter"]) {
  kat(category, slug, "Verbatim XML source fixture", async () => {
    expect((await xml(slug, source)).trim()).toBe(source);
  });
}

kat(category, "xml-tree-viewer", "Hand-mapped XML tree and XML character references", async () => {
  expect(await xml("xml-tree-viewer", source)).toEqual({
    name: "r",
    namespace: null,
    attributes: { "xmlns:p": ns },
    children: [{ name: "p:item", namespace: ns, attributes: { id: "2" }, children: [{ type: "#text", value: "é & x" }] }],
  });
});

kat(category, "xml-namespace-editor", "Hand-written namespace declaration", async () => {
  expect((await xml("xml-namespace-editor", "<r><item/></r>", { prefix: "p", namespace: ns })).trim()).toBe(
    `<r xmlns:p="${ns}"><item/></r>`,
  );
});

kat(category, "xml-namespace-validator", "XML namespace binding rules", async () => {
  expect(await xml("xml-namespace-validator", `<r xmlns="${ns}"><item/></r>`)).toEqual({
    valid: true,
    namespaces: [ns, "http://www.w3.org/2000/xmlns/"],
  });
  await expect(xml("xml-namespace-validator", "<p:item/>")).rejects.toThrow();
});

kat(category, "xml-structure-analyzer", "Hand-counted XML elements and attributes", async () => {
  expect(await xml("xml-structure-analyzer", source)).toEqual({
    root: "r",
    elements: [
      { name: "r", namespace: null, children: 1, attributes: 1 },
      { name: "p:item", namespace: ns, children: 0, attributes: 1 },
    ],
  });
});

kat(category, "xml-encoding-checker", "XML declaration and Node UTF-8 byte count", async () => {
  const document = '\uFEFF<?xml version="1.0" encoding="UTF-8"?><r>é🙂</r>';
  expect(await xml("xml-encoding-checker", document)).toEqual({
    declared: "UTF-8",
    leadingBom: true,
    utf8Bytes: Buffer.byteLength(document),
    originalBytesAvailable: false,
  });
});

kat(category, "xml-generator", "Hand-escaped XML character data", async () => {
  expect((await xml("xml-generator", "a & b\n<c>", { root: "rows", element: "row" })).trim()).toBe(
    "<rows>\n  <row>a &amp; b</row>\n  <row>&lt;c&gt;</row>\n</rows>",
  );
});

kat(category, "xml-sample-data-generator", "Hand-written two-record XML fixture", async () => {
  expect((await xml("xml-sample-data-generator", "id,city,id", { count: 2 })).trim()).toBe(
    "<records>\n  <item><id>id-1</id><city>city-1</city></item>\n  <item><id>id-2</id><city>city-2</city></item>\n</records>",
  );
});

kat(category, "xml-splitter", "Hand-split direct children with namespace preserved", async () => {
  expect(await xml("xml-splitter", `<r xmlns:p="${ns}"><p:a>1</p:a><b><c/></b></r>`)).toEqual({
    documents: [`<p:a xmlns:p="${ns}">1</p:a>`, "<b><c/></b>"],
  });
});

kat(category, "xml-flattener", "Hand-numbered element and text paths", async () => {
  expect(await xml("xml-flattener", '<r id="1">x<a>y</a><a><![CDATA[<z>]]></a>t</r>')).toEqual({
    rows: [
      { path: "/r[1]/@id", value: "1" },
      { path: "/r[1]/text()[1]", value: "x" },
      { path: "/r[1]/a[1]/text()[1]", value: "y" },
      { path: "/r[1]/a[2]/text()[1]", value: "<z>" },
      { path: "/r[1]/text()[2]", value: "t" },
    ],
  });
});

const soapNamespace = "http://www.w3.org/2003/05/soap-envelope";
for (const slug of ["soap-request-generator", "soap-response-generator"]) {
  kat(category, slug, "Hand-written SOAP 1.2 envelope", async () => {
    const body = '<m:record xmlns:m="urn:demo" id="2">a &amp; b</m:record>';
    expect((await xml(slug, body, { soapVersion: "1.2" })).trim()).toBe(
      `<s:Envelope xmlns:s="${soapNamespace}"><s:Body>${body}</s:Body></s:Envelope>`,
    );
  });
}

const sitemapNamespace = "http://www.sitemaps.org/schemas/sitemap/0.9";
kat(category, "xml-sitemap-generator", "Hand-written Sitemap 0.9 XML", async () => {
  expect((await xml("xml-sitemap-generator", "https://example.test/items?q=a&n=2")).trim()).toBe(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${sitemapNamespace}">\n  <url><loc>https://example.test/items?q=a&amp;n=2</loc></url>\n</urlset>`,
  );
});
kat(category, "xml-sitemap-validator", "Sitemap 0.9 required loc element", async () => {
  expect(
    await xml("xml-sitemap-validator", `<urlset xmlns="${sitemapNamespace}"><url><loc>https://example.test/</loc></url></urlset>`),
  ).toEqual({
    valid: true,
    type: "urlset",
    entries: 1,
  });
  await expect(xml("xml-sitemap-validator", `<urlset xmlns="${sitemapNamespace}"><url/></urlset>`)).rejects.toThrow();
});
kat(category, "svg-xml-validator", "SVG viewBox width rule and hand-counted elements", async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 0 10 20"><g><rect/></g></svg>';
  expect(await xml("svg-xml-validator", svg)).toEqual({ valid: true, elements: 3, viewBox: "-2 0 10 20" });
  await expect(xml("svg-xml-validator", svg.replace("10 20", "-10 20"))).rejects.toThrow();
});

const xmlEvents = [
  { kind: "open", name: "r" },
  { kind: "attribute", name: "id", value: "a&b" },
  { kind: "text", value: "hello" },
  { kind: "cdata", value: "<raw>" },
  { kind: "comment", value: "note" },
  { kind: "close" },
];

kat(category, "xml-to-yaml", "Hand-mapped ordered XML events and js-yaml", async () => {
  const { load } = await import("js-yaml");
  const result = await xml("xml-to-yaml", '<r id="a&amp;b">hello<![CDATA[<raw>]]><!--note--></r>');
  expect(load(result)).toEqual({ events: xmlEvents });
});

kat(category, "yaml-to-xml", "Hand-escaped XML from a js-yaml event fixture", async () => {
  const { dump } = await import("js-yaml");
  const result = await xml("yaml-to-xml", dump({ events: xmlEvents }));
  expect(result.trim()).toBe('<r id="a&amp;b">hello<![CDATA[<raw>]]><!--note--></r>');
});

const rssChannel = "<channel><title>A &amp; B</title><link>https://example.test/feed</link><description>Notes &lt;3</description>";
kat(category, "rss-feed-generator", "Hand-written RSS 2.0 channel fixture", async () => {
  expect((await xml("rss-feed-generator", "Notes <3", { title: "A & B", link: "https://example.test/feed" })).trim()).toBe(
    `<rss version="2.0">${rssChannel}</channel></rss>`,
  );
});
kat(category, "rss-feed-validator", "RSS 2.0 item rules and hand-counted entries", async () => {
  const input = `<rss version="2.0">${rssChannel}<item><title>First</title></item><item><description>Second</description></item></channel></rss>`;
  expect(await xml("rss-feed-validator", input)).toEqual({ valid: true, version: "2.0", title: "A & B", items: 2 });
  await expect(xml("rss-feed-validator", input.replace("<title>First</title>", ""))).rejects.toThrow();
});

const atomStart =
  '<feed xmlns="http://www.w3.org/2005/Atom"><id>https://example.test/atom</id><title>A &amp; B</title><updated>2026-12-28T00:00:00Z</updated><author><name>Demo</name></author>';
kat(category, "atom-feed-generator", "Hand-written RFC 4287 feed fixture", async () => {
  expect(
    (
      await xml("atom-feed-generator", "Notes <3", {
        title: "A & B",
        link: "https://example.test/atom",
        author: "Demo",
        updated: "2026-12-28T00:00:00Z",
      })
    ).trim(),
  ).toBe(`${atomStart}<link href="https://example.test/atom"/><subtitle>Notes &lt;3</subtitle></feed>`);
});
kat(category, "atom-feed-validator", "RFC 4287 required ID and hand-counted entries", async () => {
  const input = `${atomStart}<entry><id>urn:entry:1</id><title>One</title><updated>2026-12-28T00:00:00Z</updated><content>Hello</content></entry></feed>`;
  expect(await xml("atom-feed-validator", input)).toEqual({ valid: true, title: "A & B", entries: 1 });
  await expect(xml("atom-feed-validator", input.replace("<id>urn:entry:1</id>", ""))).rejects.toThrow();
});

kat(category, "xml-schema-analyzer", "Hand-mapped XSD global declarations", async () => {
  const input =
    '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" targetNamespace="urn:demo"><xs:element name="n" type="xs:int"/><xs:simpleType name="Label"><xs:restriction base="xs:string"/></xs:simpleType></xs:schema>';
  expect(await xml("xml-schema-analyzer", input)).toEqual({
    targetNamespace: "urn:demo",
    declarations: [
      { kind: "element", name: "n", type: "xs:int", namespace: null, schemaLocation: null },
      { kind: "simpleType", name: "Label", type: null, namespace: null, schemaLocation: null },
    ],
  });
});

const fault = `<s:Envelope xmlns:s="${soapNamespace}"><s:Body><s:Fault><s:Code><s:Value>s:Sender</s:Value></s:Code><s:Reason><s:Text xml:lang="en">Bad input</s:Text></s:Reason></s:Fault></s:Body></s:Envelope>`;
for (const slug of ["soap-fault-analyzer", "soap-api-tester"]) {
  kat(category, slug, "Hand-mapped SOAP 1.2 fault response", async () => {
    const input = slug === "soap-api-tester" ? { response: fault } : {};
    expect(await xml(slug, fault, input)).toEqual({
      version: "1.2",
      fault: true,
      fields: [
        { name: "Code", value: "s:Sender" },
        { name: "Reason", value: "Bad input" },
      ],
    });
  });
}
