/* Sample inputs and result assertions used by XML documentation and verification. */
export interface XmlSample {
  source: string;
  options?: Record<string, string | number | boolean>;
  expected: string;
  xmlOutput?: boolean;
}

const data = '<order><item sku="A01">Tea</item><item sku="B02">Rice</item></order>';
const flat = "<orders><order><sku>A01</sku><qty>2</qty></order><order><sku>B02</sku><qty>3</qty></order></orders>";
const soap =
  '<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"><s:Body><m:GetOrder xmlns:m="urn:orders"><m:Id>42</m:Id></m:GetOrder></s:Body></s:Envelope>';
const sitemap = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.org/orders</loc></url></urlset>';
const rss =
  '<rss version="2.0"><channel><title>Updates</title><link>https://example.org/</link><description>Order news</description><item><title>New orders</title></item></channel></rss>';
const atom =
  '<feed xmlns="http://www.w3.org/2005/Atom"><id>https://example.org/feed</id><title>Updates</title><updated>2026-01-02T03:04:05Z</updated><author><name>Shop Team</name></author></feed>';
const wsdl =
  '<description xmlns="http://www.w3.org/ns/wsdl" targetNamespace="urn:orders"><interface name="Orders"><operation name="GetOrder" pattern="http://www.w3.org/ns/wsdl/in-out"/></interface></description>';

const doc = (source: string, expected: string, options?: XmlSample["options"]): XmlSample => ({
  source,
  expected,
  options,
  xmlOutput: true,
});
const sample = (source: string, expected: string, options?: XmlSample["options"]): XmlSample => ({ source, expected, options });
const model = (expected: string) => sample(flat, expected, { rootName: "XmlModel" });

export const xmlSamples: Record<string, XmlSample> = {
  "xml-formatter": doc(data, "\n  <item sku="),
  "xml-beautifier": doc("<root>\n       <item/>\n</root>", "\n  <item/>"),
  "xml-minifier": doc("<root>\n  <item/>\n</root>", "<root><item/></root>"),
  "xml-editor": doc(data, "<order>"),
  "xml-viewer": doc(data, data),
  "xml-tree-viewer": sample(data, '"name": "order"'),
  "xml-syntax-highlighter": doc(data, data),
  "xml-comment-remover": doc("<!-- draft --><order><!-- note --><item/></order>", "<order><item/></order>"),
  "xml-namespace-editor": doc("<root><item/></root>", 'xmlns:p="urn:orders"', { prefix: "p", namespace: "urn:orders" }),
  "xml-attribute-editor": doc(data, 'sku="C03"', { element: "item", attribute: "sku", value: "C03" }),
  "xml-validator": sample(data, '"valid": true'),
  "xml-syntax-checker": sample(data, '"valid": true'),
  "xml-namespace-validator": sample('<o:order xmlns:o="urn:orders"/>', "urn:orders"),
  "xml-structure-analyzer": sample(data, '"attributes": 1'),
  "xml-statistics-analyzer": sample(data, '"elements": 3'),
  "xml-encoding-checker": sample('<?xml version="1.0" encoding="UTF-8"?><order/>', '"declared": "UTF-8"'),
  "xml-duplicate-element-finder": sample(data, '"count": 2'),
  "xml-to-json": sample("<root><item>Tea</item></root>", '"item"'),
  "json-to-xml": doc('{"item":"Tea"}', "<item>Tea</item>"),
  "xml-to-yaml": sample(data, "kind: attribute"),
  "yaml-to-xml": doc("events:\n  - kind: open\n    name: order\n  - kind: text\n    value: Tea\n  - kind: close", "<order>Tea</order>"),
  "xml-to-csv": sample(flat, "A01,2"),
  "csv-to-xml": doc("sku,qty\nA01,2", "<sku>A01</sku>"),
  "xml-to-excel": sample(flat, "records.xlsx"),
  "xml-to-html": sample(flat, "<td>A01</td>"),
  "xml-to-toml": sample(data, "[[events]]"),
  "toml-to-xml": doc('[[events]]\nkind = "open"\nname = "order"\n[[events]]\nkind = "close"', "<order></order>"),
  "xml-to-plain-text": sample(data, "TeaRice"),
  "xml-to-java": model("XmlModel"),
  "xml-to-typescript": model("XmlModel"),
  "xml-to-python": model("XmlModel"),
  "xml-to-c-sharp": model("XmlModel"),
  "xml-to-kotlin": model("XmlModel"),
  "xml-to-go": model("XmlModel"),
  "xml-to-php": model("XmlModel"),
  "xpath-tester": sample(data, '"value": "2"', { expression: "count(/order/item)" }),
  "xpath-generator": sample(data, "local-name()='item'", { element: "item" }),
  "xpath-extractor": sample(data, '<item sku="A01">Tea</item>', { expression: "/order/item[1]" }),
  "xml-element-extractor": sample(data, "Tea", { element: "item" }),
  "xml-attribute-extractor": sample(data, '"value": "A01"', { attribute: "sku" }),
  "xml-search-and-replace": doc(data, ">Coffee<", { search: "Tea", value: "Coffee" }),
  "xml-node-filter": doc("<root><item/><note/></root>", "<root><item/></root>", { element: "item" }),
  "xml-node-sorter": doc('<root><item n="2"/><item n="1"/></root>', '<item n="1"/><item n="2"/>', { attribute: "n" }),
  "xml-node-remover": doc("<root><item/><note/></root>", "<root><item/></root>", { element: "note" }),
  "xml-generator": doc("Tea\nRice", "<item>Rice</item>"),
  "xml-sitemap-generator": doc("https://example.org/orders", "<loc>https://example.org/orders</loc>"),
  "soap-request-generator": doc('<m:GetOrder xmlns:m="urn:orders"/>', "<s:Body>"),
  "soap-response-generator": doc('<m:GetOrderResponse xmlns:m="urn:orders"/>', "<s:Body>"),
  "rss-feed-generator": doc("Order news", "<description>Order news</description>", { title: "Updates", link: "https://example.org/" }),
  "atom-feed-generator": doc("Order news", "<subtitle>Order news</subtitle>", {
    title: "Updates",
    link: "https://example.org/feed",
    author: "Shop Team",
    updated: "2026-01-02T03:04:05Z",
  }),
  "xml-diff-checker": doc("<order><qty>2</qty></order>", "<qty>3</qty>", { other: "<order><qty>3</qty></order>" }),
  "xml-semantic-comparison": sample('<o:order xmlns:o="urn:orders"/>', '"equivalent": true', { other: '<order xmlns="urn:orders"/>' }),
  "xml-merge": doc("<order/>", "<merged><order/><order/></merged>", { other: "<order/>" }),
  "xml-splitter": sample(data, '"documents"'),
  "xml-flattener": sample(data, "/order[1]/item[2]/@sku"),
  "xml-duplicate-remover": doc("<root><item>Tea</item><item>Tea</item></root>", "<root><item>Tea</item></root>"),
  "xml-canonicalization": doc('<doc b="2" a="1"/>', '<doc a="1" b="2"></doc>'),
  "xml-escape": sample("Tea & rice < 5", "Tea &amp; rice &lt; 5"),
  "xml-unescape": sample("Tea &amp; Rice", "Tea & Rice"),
  "xml-cdata-generator": sample("a]]>b", "<![CDATA[a]]]]><![CDATA[>b]]>"),
  "xml-cdata-extractor": sample("<root><![CDATA[a & b]]></root>", "a & b"),
  "xml-security-analyzer": sample('<?xml-stylesheet href="sample.xsl"?><root/>', '"stylesheetInstruction": true'),
  "xml-xxe-risk-analyzer": sample("<!DOCTYPE order><order/>", '"doctype": true'),
  "xml-encryption": doc("<order/>", "<EncryptedData", { encryptionKey: "00".repeat(32) }),
  "xml-decryption": doc(
    '<EncryptedData xmlns="http://www.w3.org/2001/04/xmlenc#"><EncryptionMethod Algorithm="http://www.w3.org/2009/xmlenc11#aes256-gcm"/><CipherData><CipherValue>AAECAwQFBgcICQoLtKRBNmWPoMcBhsJcgENJuhe1783i7UgC</CipherValue></CipherData></EncryptedData>',
    "<order/>",
    { encryptionKey: "00".repeat(32) },
  ),
  "xml-sensitive-data-masking": doc("<root><token>abc</token><name>Tea</name></root>", "<token>[redacted]</token>"),
  "soap-api-tester": sample(soap, "curl --request POST", { endpoint: "https://example.org/soap" }),
  "soap-xml-formatter": doc(soap, "\n  <s:Body>"),
  "soap-fault-analyzer": sample(
    '<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"><s:Body><s:Fault><s:Code><s:Value>s:Sender</s:Value></s:Code><s:Reason><s:Text xml:lang="en">Missing order</s:Text></s:Reason></s:Fault></s:Body></s:Envelope>',
    "Missing order",
  ),
  "wsdl-viewer": sample(wsdl, "GetOrder"),
  "xml-rpc-request-generator": doc('[42, "Tea"]', "<int>42</int>", { method: "orders.get" }),
  "xml-rpc-response-parser": sample(
    "<methodResponse><params><param><value><string>Tea</string></value></param></params></methodResponse>",
    '"value": "Tea"',
  ),
  "rss-feed-validator": sample(rss, '"valid": true'),
  "atom-feed-validator": sample(atom, '"valid": true'),
  "xml-sitemap-validator": sample(sitemap, '"entries": 1'),
  "svg-xml-validator": sample(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><circle cx="10" cy="10" r="5"/></svg>',
    '"valid": true',
  ),
};
