/* Sample inputs and result assertions used by XML documentation and verification. */
import signed from "./signed-example.json";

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

const xslt =
  '<xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="1.0"><xsl:template match="/"><items><xsl:for-each select="order/item"><title><xsl:value-of select="text()"/></title></xsl:for-each></items></xsl:template></xsl:stylesheet>';
const xsd = '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:element name="order" type="xs:string"/></xs:schema>';
const wsdlRequest =
  '<description xmlns="http://www.w3.org/ns/wsdl" xmlns:o="urn:orders" targetNamespace="urn:orders"><interface name="Orders"><operation name="GetOrder" pattern="http://www.w3.org/ns/wsdl/in-out"><input element="o:GetOrder"/><output element="o:GetOrderResponse"/></operation></interface></description>';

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
  "xml-schema-xsd-validator": sample("<order>Tea</order>", '"valid": true', { schema: xsd }),
  "xml-schema-analyzer": sample(xsd, '"name": "order"'),
  "xml-schema-xsd-generator": doc(flat, '<xs:element name="orders">'),
  "xml-dtd-validator": sample("<order><item>Tea</item></order>", '"valid": true', {
    dtd: "<!ELEMENT order (item)>\n<!ELEMENT item (#PCDATA)>",
  }),
  "xml-sample-generator-from-dtd": doc("<!ELEMENT order (item)>\n<!ELEMENT item (#PCDATA)>", "<order><item>example</item></order>"),
  "xml-digital-signature-generator": doc("<order/>", "<ds:Signature"),
  "xml-digital-signature-validator": sample(signed.source, '"valid": true', { publicKey: signed.publicKey }),
  "xml-dtd-generator": sample(flat, "<!ELEMENT orders (#PCDATA|order)*>"),
  "xml-sample-generator-from-xsd": doc(xsd, "<order>example</order>"),
  "xml-sample-data-generator": doc("sku qty", "<sku>sku-2</sku>"),
  "html-to-xml": doc("<p>tea &amp; rice<br>2 boxes", "<br"),
  "xml-to-sql": sample(flat, "E'A01', E'2'"),
  "xml-sanitizer": doc('<root><script>example</script><item href="https://example.org">Tea</item></root>', "<root><item>Tea</item></root>"),
  "wsdl-generator": doc("urn:orders", '<message name="GetOrderRequest">'),
  "wsdl-validator": sample(wsdlRequest, '"valid": true'),
  "wsdl-to-soap-request": doc(wsdlRequest, '<m:GetOrder xmlns:m="urn:orders"/>', { operation: "GetOrder" }),
  "xml-syntax-reference": sample("CDATA", '"term": "CDATA"'),
  "xml-namespace-reference": sample("xmlns", "xmlns:prefix"),
  "xpath-reference": sample("substring", "substring-before"),
  "xquery-reference": sample("FLWOR", '"term": "FLWOR"'),
  "xslt-reference": sample("xsl:template", "xsl:apply-templates"),
  "xsd-reference": sample("enumeration", "maxLength"),
  "dtd-reference": sample("ATTLIST", "#REQUIRED"),
  "soap-reference": sample("envelope", "http://www.w3.org/2003/05/soap-envelope"),
  "wsdl-reference": sample("portType", "interface"),
  "xml-encoding-reference": sample("UTF-8", "EF BB BF"),
  "xml-to-json": sample("<root><item>Tea</item></root>", '"item"'),
  "json-to-xml": doc('{"item":"Tea"}', "<item>Tea</item>"),
  "xml-to-yaml": sample(data, "kind: attribute"),
  "yaml-to-xml": doc("events:\n  - kind: open\n    name: order\n  - kind: text\n    value: Tea\n  - kind: close", "<order>Tea</order>"),
  "xml-to-csv": sample(flat, "A01,2"),
  "csv-to-xml": doc("sku,qty\nA01,2", "<sku>A01</sku>"),
  "xml-to-excel": sample(flat, "records.xlsx"),
  "excel-to-xml": doc(flat, "<sku>A01</sku>"),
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
  "xquery-tester": sample(data, "Tea", { query: 'for $i in /order/item where $i/@sku = "A01" return $i/text()' }),
  "xslt-transformer": doc(data, "<title>Tea</title>", { stylesheet: xslt }),
  "xslt-validator": sample(xslt, '"valid": true'),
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

/* A second sample for each entry, with alternate content or options. */
const variants: Record<string, XmlSample> = {
  "xml-editor": doc("<invoice><status>paid</status></invoice>", "<status>paid</status>", { indent: 4 }),
  "xml-viewer": doc('<?view zoom="100"?><note>Ready</note>', '<?view zoom="100"?>'),
  "xml-syntax-highlighter": doc('<label text="tea &amp; rice"><![CDATA[<sample>]]></label>', "<![CDATA[<sample>]]>"),
  "xml-comment-remover": doc("<?view compact?><r><!--omit--><![CDATA[kept]]></r>", "<?view compact?><r><![CDATA[kept]]></r>"),
  "xml-validator": sample('<r xmlns="urn:orders"><item/></r>', '"namespace": "urn:orders"'),
  "xml-syntax-checker": sample("<r>&#60; &amp; <![CDATA[<raw>]]></r>", '"valid": true'),
  "xml-namespace-validator": sample('<r xmlns:p="urn:one" xmlns:q="urn:two" p:id="1"><q:item/></r>', "urn:two"),
  "xml-structure-analyzer": sample('<batch><shipment id="A" status="ready"><line/><line/></shipment></batch>', '"attributes": 2'),
  "xml-statistics-analyzer": sample("<a><b><c><d/></c></b></a>", '"maxDepth": 4'),
  "xml-encoding-checker": sample('\uFEFF<?xml version="1.0" encoding="UTF-16"?><r/>', '"leadingBom": true'),
  "xml-schema-analyzer": sample(
    '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" targetNamespace="urn:demo"><xs:complexType name="Record"/></xs:schema>',
    "Record",
  ),
  "xml-to-json": sample('<entry code="0042"><part>01</part><part>02</part></entry>', '"02"', { autoTypes: false, attributes: true }),
  "json-to-xml": doc('{"part":{"@sku":"B02","#text":"Rice & tea"}}', 'sku="B02"', { root: "inventory", declaration: false }),
  "yaml-to-xml": doc(
    'events:\n  - kind: open\n    name: memo\n  - kind: cdata\n    value: "tea & rice"\n  - kind: close',
    "<![CDATA[tea & rice]]>",
  ),
  "xml-to-csv": sample('<list><entry><label>="Tea"</label><qty>02</qty></entry></list>', "02", { protect: true }),
  "csv-to-xml": doc('name,qty\n"Rice, red",004', "<qty>004</qty>", { root: "inventory", row: "product" }),
  "xml-to-html": sample("<rows><row><label>&lt;local&gt;</label></row></rows>", "&lt;local&gt;"),
  "html-to-xml": doc("<ul><li>one<li>two</ul>", "<li>two</li>", { root: "markup" }),
  "xml-to-toml": sample("<?note inspect?><r><!--kept--><item>42</item></r>", "comment"),
  "toml-to-xml": doc(
    '[[events]]\nkind = "open"\nname = "note"\n[[events]]\nkind = "text"\nvalue = "A & B"\n[[events]]\nkind = "close"',
    "A &amp; B",
  ),
  "xml-to-plain-text": sample("<r><![CDATA[Tea & rice]]><mark> available</mark></r>", "Tea & rice available"),
  "xml-to-java": sample("<shipment><box><size>L</size></box><box><size>M</size></box></shipment>", "ShipmentModel", {
    rootName: "ShipmentModel",
  }),
  "xml-to-typescript": sample("<invoice><line-item><amount>050</amount></line-item></invoice>", "InvoiceModel", {
    rootName: "InvoiceModel",
  }),
  "xml-to-python": sample('<products><product code="A"><label>Tea</label></product></products>', "ProductModel", {
    rootName: "ProductModel",
  }),
  "xml-to-c-sharp": sample("<warehouse><bin><capacity>25</capacity></bin></warehouse>", "WarehouseModel", { rootName: "WarehouseModel" }),
  "xml-to-kotlin": sample("<receipt><customer><name>Shop</name></customer></receipt>", "ReceiptModel", { rootName: "ReceiptModel" }),
  "xml-to-go": sample("<inventory><item><location>North</location></item></inventory>", "InventoryModel", { rootName: "InventoryModel" }),
  "xml-to-php": sample("<prices><product><amount>1.25</amount></product></prices>", "PriceModel", { rootName: "PriceModel" }),
  "xpath-generator": sample('<p:order xmlns:p="urn:inventory"><p:line/></p:order>', "urn:inventory", { element: "p:line" }),
  "xpath-extractor": sample('<batch><line code="01"/><line code="02"/></batch>', "02", { expression: "/batch/line/@code" }),
  "xslt-validator": sample(
    '<xsl:transform version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform"><xsl:template match="/"><title><xsl:text>Ready</xsl:text></title></xsl:template></xsl:transform>',
    '"valid": true',
  ),
  "xml-element-extractor": sample('<q:batch xmlns:q="urn:x"><q:item>West</q:item><item>East</item></q:batch>', "West", {
    element: "q:item",
  }),
  "xml-attribute-extractor": sample('<list><item id="003"/><label id="A"/></list>', '"value": "003"', { attribute: "id" }),
  "xml-search-and-replace": doc("<label>Tea &amp; rice</label>", "Tea &lt; soup", { search: "& rice", value: "< soup" }),
  "xml-node-filter": doc("<order><line/><meta/><line/></order>", "<order><line/><line/></order>", { element: "line" }),
  "xml-node-sorter": doc("<root><z/><a/><m/></root>", "<root><a/><m/><z/></root>"),
  "xml-node-remover": doc("<r><group><draft/></group><draft/><kept/></r>", "<r><group/><kept/></r>", { element: "draft" }),
  "xml-generator": doc("small & blue\nlarge", "<choice>small &amp; blue</choice>", { root: "sizes", element: "choice" }),
  "xml-schema-xsd-generator": doc('<memo type="draft">Tea</memo>', "xs:simpleContent"),
  "xml-dtd-generator": sample('<entry code="42"><label>Tea</label></entry>', "<!ATTLIST entry code CDATA #IMPLIED>"),
  "xml-sample-generator-from-xsd": doc(
    '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:element name="quantity" type="xs:integer"/></xs:schema>',
    "<quantity>0</quantity>",
  ),
  "xml-sample-generator-from-dtd": doc("<!ELEMENT item EMPTY>\n<!ATTLIST item code CDATA #REQUIRED>", 'code="sample"', { root: "item" }),
  "soap-request-generator": doc('<o:Find xmlns:o="urn:orders"><o:Id>42</o:Id></o:Find>', "http://schemas.xmlsoap.org/soap/envelope/", {
    soapVersion: "1.1",
  }),
  "soap-response-generator": doc(
    '<o:Found xmlns:o="urn:orders"><o:Status>ready</o:Status></o:Found>',
    "http://schemas.xmlsoap.org/soap/envelope/",
    { soapVersion: "1.1" },
  ),
  "wsdl-generator": doc("urn:inventory", "LookupStock", {
    operation: "LookupStock",
    service: "Warehouse",
    endpoint: "https://example.org/warehouse",
  }),
  "xml-diff-checker": doc("<r><old/></r>", "<new/>", { other: "<r><new/></r>" }),
  "xml-semantic-comparison": sample('<r a="1"><child/></r>', '"equivalent": false', { other: '<r a="2"><child/></r>' }),
  "xml-merge": doc('<first xmlns="urn:one"/>', "urn:two", { other: '<second xmlns="urn:two"/>' }),
  "xml-splitter": sample('<b xmlns:p="urn:p"><p:item/><note/></b>', "urn:p"),
  "xml-flattener": sample('<batch><order id="X"><qty>002</qty></order></batch>', "/batch[1]/order[1]/qty[1]/text()[1]"),
  "xml-duplicate-remover": doc('<r><item n="1"/><item n="2"/><item n="1"/></r>', '<r><item n="1"/><item n="2"/></r>'),
  "xml-cdata-extractor": sample("<r><![CDATA[first]]><b/><![CDATA[second]]></r>", "second"),
  "xml-security-analyzer": sample("<root><item/></root>", '"activeMarkup": false'),
  "xml-xxe-risk-analyzer": sample("<order><item/></order>", '"doctype": false'),
  "xml-digital-signature-generator": doc('<order id="42"><qty>2</qty></order>', "<ds:Signature"),
  "xml-digital-signature-validator": sample(signed.source.replace(">Tea<", ">Coffee<"), '"valid": false', { publicKey: signed.publicKey }),
  "xml-encryption": doc('<order id="B02">Rice</order>', "<EncryptedData", { encryptionKey: "11".repeat(32) }),
  "xml-decryption": doc(xmlSamples["xml-decryption"].source.replace("<CipherData>", "\n  <CipherData>"), "<order/>", {
    encryptionKey: "00".repeat(32),
  }),
  "xml-sensitive-data-masking": doc('<entry privateId="42"><amount>25</amount></entry>', 'privateId="hidden"', {
    names: "privateId",
    value: "hidden",
  }),
  "soap-xml-formatter": doc(
    '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Header/><s:Body><Reply/></s:Body></s:Envelope>',
    "\n  <s:Header/>",
  ),
  "soap-fault-analyzer": sample(soap, '"fault": false'),
  "wsdl-viewer": sample('<definitions xmlns="http://schemas.xmlsoap.org/wsdl/"><service name="Inventory"/></definitions>', "Inventory"),
  "wsdl-validator": sample(
    '<definitions xmlns="http://schemas.xmlsoap.org/wsdl/" targetNamespace="urn:test"><message name="FindRequest"/></definitions>',
    '"version": "1.1"',
  ),
  "wsdl-to-soap-request": doc(wsdlRequest.replaceAll("GetOrder", "FindOrder"), "<m:FindOrder", { operation: "FindOrder" }),
  "xml-rpc-request-generator": doc('[true, {"status":"ready"}]', "<boolean>1</boolean>", { method: "check.status" }),
  "xml-rpc-response-parser": sample(
    "<methodResponse><params><param><value><array><data><value><int>3</int></value><value><boolean>1</boolean></value></data></array></value></param></params></methodResponse>",
    "true",
  ),
  "rss-feed-validator": sample(
    rss.replace(
      "<item><title>New orders</title></item>",
      "<item><description>New delivery</description></item><item><title>Inventory</title></item>",
    ),
    '"items": 2',
  ),
  "atom-feed-validator": sample(
    atom.replace(
      "</feed>",
      "<entry><id>urn:item:1</id><title>Update</title><updated>2026-01-02T03:04:05Z</updated><content>Ready</content></entry></feed>",
    ),
    '"entries": 1',
  ),
  "xml-sitemap-validator": sample(
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://example.org/news.xml</loc></sitemap></sitemapindex>',
    "sitemapindex",
  ),
  "svg-xml-validator": sample(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 20 20"><g><rect width="4" height="5"/></g></svg>',
    '"elements": 3',
  ),
  "xml-formatter": doc("<root><item/></root>", "\n    <item/>", { indent: 4 }),
  "xml-beautifier": doc('<root xml:space="preserve">  <item/>  </root>', ">  <item/>  </root>"),
  "xml-minifier": doc("<root> a <item/> b </root>", "<root> a <item/> b </root>"),
  "xml-tree-viewer": sample('<o:order xmlns:o="urn:orders"><o:item/></o:order>', '"namespace": "urn:orders"'),
  "xml-namespace-editor": doc("<order><item/></order>", 'xmlns="urn:orders"', { namespace: "urn:orders" }),
  "xml-attribute-editor": doc("<order><item/></order>", 'sku="x&amp;y&quot;z"', { element: "item", attribute: "sku", value: 'x&y"z' }),
  "xml-duplicate-element-finder": sample('<r xmlns:a="urn:x" xmlns:b="urn:x"><a:item/><b:item/></r>', '"count": 2'),
  "xml-to-yaml": sample('<o:r xmlns:o="urn:orders"><![CDATA[a & b]]></o:r>', "kind: cdata"),
  "xml-to-excel": sample("<orders><order><sku>C03</sku><qty>5</qty></order></orders>", "records.xlsx"),
  "excel-to-xml": doc(flat, "<order-records>", { root: "order-records", row: "order" }),
  "xml-to-sql": sample("<rows><row><name>O'Reilly</name></row></rows>", "E'O''Reilly'", { table: "book titles" }),
  "xml-dtd-validator": sample('<order id="42"><item/></order>', '"valid": true', {
    dtd: "<!ELEMENT order (item)>\n<!ATTLIST order id CDATA #REQUIRED>\n<!ELEMENT item EMPTY>",
  }),
  "xml-schema-xsd-validator": sample("<notOrder/>", '"valid": false', { schema: xsd }),
  "xpath-tester": sample(data, '"value": "Tea"', { expression: "string(/order/item[@sku='A01'])" }),
  "xquery-tester": sample(data, '"count": 2', { query: "count(/order/item)" }),
  "xslt-transformer": doc("<order><item>Tea &amp; rice</item></order>", "<title>Tea &amp; rice</title>", { stylesheet: xslt }),
  "xml-sample-data-generator": doc("sku,qty,unit", "<unit>unit-4</unit>", { count: 4 }),
  "xml-canonicalization": doc('<!-- audit --><doc z="&gt;" a="&#13;"/>', '<!-- audit -->\n<doc a="&#xD;" z=">"></doc>', { comments: true }),
  "xml-escape": sample('Quote "Tea" & rice > 5', 'Quote "Tea" &amp; rice &gt; 5'),
  "xml-unescape": sample("&#x54;ea &amp; Rice", "Tea & Rice"),
  "xml-cdata-generator": sample("a]]>b]]>c", "b]]]]><![CDATA[>c"),
  "xml-sanitizer": doc('<?display mode="print"?><root><item onclick="example">Tea</item></root>', "<root><item>Tea</item></root>"),
  "soap-api-tester": sample(soap, '"fault": true', { response: xmlSamples["soap-fault-analyzer"].source }),
  "rss-feed-generator": doc("New products", "<description>New products</description>", {
    title: "Shop news",
    link: "https://example.org/shop",
  }),
  "atom-feed-generator": doc("New products", "<subtitle>New products</subtitle>", {
    title: "Shop news",
    link: "https://example.org/shop/feed",
    author: "Shop Team",
    updated: "2026-02-03T04:05:06Z",
  }),
  "xml-sitemap-generator": doc("https://example.org/orders\nhttps://example.org/items?tax=1&unit=2", "tax=1&amp;unit=2"),
  "xml-syntax-reference": sample("Processing instruction", "display mode"),
  "xml-namespace-reference": sample("undeclaration", "xmlns="),
  "xpath-reference": sample("preceding-sibling", "earlier nodes"),
  "xquery-reference": sample("group by", "group by \$kind"),
  "xslt-reference": sample("result-document", "secondary result"),
  "xsd-reference": sample("dateTimeStamp", "requires a timezone"),
  "dtd-reference": sample("ELEMENT", "#PCDATA"),
  "soap-reference": sample("HTTP", "SOAPAction"),
  "wsdl-reference": sample("binding", "message format"),
  "xml-encoding-reference": sample("UTF-16", "FE FF"),
};

export function advancedXmlSample(slug: string, _original?: XmlSample): XmlSample {
  const example = variants[slug];
  if (!example) throw new Error(`No advanced example for ${slug}`);
  return example;
}
