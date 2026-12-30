/* Generator boundaries with inert names, values, and metacharacters. */
import { describe, expect, it } from "vitest";
import { XML_ENGINES } from "..";
import { parseXml } from "../core/parse";
import type { TextOut } from "../../shared/report";

const label = `Tea & rice < "double" 'single'`;
const invalidName = 'two words " &';
const encoded = "Tea &amp; rice &lt; \"double\" 'single'";

async function generated(slug: string, source: string, options: Record<string, unknown> = {}) {
  return ((await XML_ENGINES[slug]({ text: source, options })) as TextOut).text;
}

describe("XML and protocol generators", () => {
  it.each([
    ["xml-generator", { root: invalidName }],
    ["xml-generator", { element: invalidName }],
    ["xml-sample-data-generator", { root: invalidName }],
    ["xml-sample-data-generator", { element: invalidName }],
    ["wsdl-generator", { service: invalidName }],
    ["wsdl-generator", { operation: invalidName }],
    ["xml-rpc-request-generator", { method: invalidName }],
  ] as const)("%s rejects invalid names (%#)", async (slug, options) => {
    const source = slug === "wsdl-generator" ? "urn:orders" : slug === "xml-rpc-request-generator" ? '["Tea"]' : "name";
    await expect(generated(slug, source, options)).rejects.toThrow();
  });

  it.each([
    ["rss-feed-generator", "channel", "title"],
    ["atom-feed-generator", "feed", "title"],
  ])("%s retains literal labels", async (slug, _container, field) => {
    const result = await generated(slug, label, {
      title: label,
      link: "https://example.org/?a=1&b=2",
      author: label,
      updated: "2024-01-02T03:04:05Z",
    });
    const doc = parseXml(result);
    expect(doc.getElementsByTagName(field)).toHaveLength(1);
    expect(doc.getElementsByTagName(field)[0].textContent).toBe(label);
  });

  it("sitemap preserves query parameters inside a single loc", async () => {
    const url = "https://example.org/?a=1&b=2";
    const doc = parseXml(await generated("xml-sitemap-generator", url));
    expect(doc.getElementsByTagName("loc")).toHaveLength(1);
    expect(doc.getElementsByTagName("loc")[0].textContent).toBe(url);
  });

  it.each(["soap-request-generator", "soap-response-generator"])("%s wraps one well-formed payload", async (slug) => {
    const doc = parseXml(await generated(slug, `<item xmlns="urn:items">${encoded}</item>`));
    const body = doc.getElementsByTagNameNS("http://www.w3.org/2003/05/soap-envelope", "Body")[0];
    expect(body.childElementCount).toBe(1);
    expect(body.firstElementChild?.namespaceURI).toBe("urn:items");
    expect(body.firstElementChild?.textContent).toBe(label);
    await expect(generated(slug, "<item/><other/>")).rejects.toThrow();
  });

  it("WSDL keeps endpoint metacharacters inside the location attribute", async () => {
    const endpoint = "https://example.org/?a=1&b=2";
    const doc = parseXml(await generated("wsdl-generator", "urn:orders", { endpoint }));
    const addresses = doc.getElementsByTagNameNS("http://schemas.xmlsoap.org/wsdl/soap/", "address");
    expect(addresses).toHaveLength(1);
    expect(addresses[0].getAttribute("location")).toBe(endpoint);
  });

  it("XML-RPC preserves string metacharacters as argument text", async () => {
    const doc = parseXml(await generated("xml-rpc-request-generator", JSON.stringify([label]), { method: "sample.query" }));
    expect(doc.getElementsByTagName("string")).toHaveLength(1);
    expect(doc.getElementsByTagName("string")[0].textContent).toBe(label);
  });

  it("XSD and DTD inference only use parsed element and attribute names", async () => {
    const input = '<orders note="&lt;label&gt;"><order>&lt;value&gt;</order></orders>';
    const xsd = parseXml(await generated("xml-schema-xsd-generator", input));
    expect(
      Array.from(xsd.getElementsByTagNameNS("http://www.w3.org/2001/XMLSchema", "element"), (node) => node.getAttribute("name")),
    ).toEqual(["orders", "order"]);
    const dtd = await generated("xml-dtd-generator", input);
    expect(dtd).toContain("<!ELEMENT order");
    expect(dtd).not.toContain("value");
    expect(dtd).not.toContain("label");
    await expect(generated("xml-dtd-generator", "<orders/><other/>")).rejects.toThrow();
    await expect(generated("xml-schema-xsd-generator", "<orders/><other/>")).rejects.toThrow();
  });

  it("generated XPath targets the selected namespaced element", async () => {
    const source = '<r xmlns:n="urn:lines"><n:item id="first"/><n:item id="second"/></r>';
    const path = await generated("xpath-generator", source, { element: "n:item" });
    // jsdom does not implement namespace-uri() within this XPath predicate. Assert the exact portable selector.
    expect(path).toBe("/*[local-name()='r' and namespace-uri()=''][1]/*[local-name()='item' and namespace-uri()='urn:lines'][1]");
    await expect(generated("xpath-generator", source, { element: invalidName })).rejects.toThrow();
  });

  it("XSLT value-of creates text from the source value", async () => {
    const stylesheet =
      '<xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="1.0"><xsl:template match="/"><label><xsl:value-of select="/r"/></label></xsl:template></xsl:stylesheet>';
    const result = parseXml(await generated("xslt-transformer", `<r>${encoded}</r>`, { stylesheet }));
    expect(result.documentElement.textContent).toBe(label);
    expect(result.documentElement.childElementCount).toBe(0);
  });
});

describe("model generators", () => {
  it.each(["java", "typescript", "python", "c-sharp", "kotlin", "go", "php"])(
    "XML to %s rejects invalid requested model names and infers from values without embedding them",
    async (language) => {
      const tool = `xml-to-${language}`;
      await expect(generated(tool, "<root><value>Text</value></root>", { rootName: invalidName })).rejects.toThrow();
      const source = "<root><tea-id>ModelValueSentinel</tea-id></root>";
      const model = await generated(tool, source, { rootName: "OrderModel" });
      expect(model).toContain("OrderModel");
      expect(model).not.toContain("ModelValueSentinel");
    },
  );
});
