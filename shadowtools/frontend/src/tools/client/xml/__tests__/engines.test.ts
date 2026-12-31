/* Checks XML fixtures, round trips and hostile input using the real engines. */
import { describe, expect, it } from "vitest";
import { xmlSamples } from "@/tools/docs/xml/samples";
import { keys, sampleInput } from "./sample-input";
import { XML_ENGINES } from "..";
import { CLIENT_CATEGORY_SLUGS } from "../../slugs";
import { FileOut, TextOut } from "../../shared/report";
import { parseXml } from "../core/parse";
import { canonicalXml } from "../core/canonical";

describe("XML engine examples", () => {
  it("registers each engine and its example exactly once", () => {
    expect(Object.keys(XML_ENGINES).sort()).toEqual([...CLIENT_CATEGORY_SLUGS["xml-tools"]].sort());
    expect(Object.keys(XML_ENGINES).filter((slug) => !xmlSamples[slug])).toEqual([]);
  });

  it.each(Object.entries(XML_ENGINES))("%s produces the documented result", async (slug, run) => {
    const fixture = xmlSamples[slug];
    const input = await sampleInput(slug, fixture);
    const result = await run({ ...input, text: slug === "xml-digital-signature-validator" ? input.text : "" });
    const actual = result instanceof TextOut ? result.text : result instanceof FileOut ? result.filename : JSON.stringify(result, null, 2);
    expect(actual).toContain(fixture.expected);
    if (fixture.xmlOutput) expect(parseXml(actual).documentElement).toBeTruthy();
  });
});

describe("XML boundaries", () => {
  it.each([
    "<a><b></a>",
    "<p:a/>",
    "<a>&missing;</a>",
    "<a b='1' b='2'/>",
    "<!DOCTYPE a><a/>",
    "<a>" + "x".repeat(200_001) + "</a>",
    "<n>".repeat(65) + "</n>".repeat(65),
    "<root>" + "<a/>".repeat(12_001) + "</root>",
  ])("rejects malformed or oversized input %#", (source) => {
    expect(() => parseXml(source)).toThrow();
  });

  it("keeps declaration-like text inert in comments, CDATA and PI data", () => {
    const source = "<?note <!DOCTYPE sample?>\n<r><!-- <!DOCTYPE x> --><![CDATA[<!DOCTYPE x>]]></r>";
    expect(parseXml(source).documentElement.textContent).toBe("<!DOCTYPE x>");
  });

  it("keeps namespace bindings, xml:space, and mixed text during formatting", async () => {
    const source = '<p:r xmlns:p="urn:test"><a xml:space="preserve"> a <![CDATA[<x>]]> <b/> c </a><d/></p:r>';
    const result = (await XML_ENGINES["xml-beautifier"]({ text: source, options: {} })) as TextOut;
    const doc = parseXml(result.text);
    expect(doc.documentElement.namespaceURI).toBe("urn:test");
    expect(doc.documentElement.firstElementChild?.textContent).toBe(" a <x>  c ");
  });

  it.each(["yaml", "toml"])("round-trips ordered namespaced XML through %s", async (format) => {
    const source =
      '<?xml version="1.0"?><!-- document --><p:r xmlns:p="urn:test" z="2" a="&#13;">tea<![CDATA[ & rice]]><?note data?><p:x/>tail</p:r>';
    const encoded = (await XML_ENGINES[`xml-to-${format}`]({ text: source, options: {} })) as TextOut;
    const decoded = (await XML_ENGINES[`${format}-to-xml`]({ text: encoded.text, options: {} })) as TextOut;
    expect(canonicalXml(parseXml(decoded.text), true)).toBe(canonicalXml(parseXml(source), true));
  });

  it("round-trips a flat CSV with quoted text and preserves leading zeros", async () => {
    const source = 'sku,qty\r\n"A,1","002"\r\n';
    const decoded = (await XML_ENGINES["csv-to-xml"]({ text: source, options: {} })) as TextOut;
    const encoded = (await XML_ENGINES["xml-to-csv"]({ text: decoded.text, options: {} })) as TextOut;
    expect(encoded.text).toBe('sku,qty\r\n"A,1",002\r\n');
  });

  it("escapes replacement data and prevents an attribute name from becoming markup", async () => {
    const result = (await XML_ENGINES["xml-search-and-replace"]({
      text: "<root>sample</root>",
      options: { search: "sample", value: "</root><foreign/>$&" },
    })) as TextOut;
    expect(parseXml(result.text).documentElement.textContent).toBe("</root><foreign/>$&");
    expect(() =>
      XML_ENGINES["xml-attribute-editor"]({
        text: "<root/>",
        options: { element: "root", attribute: 'name="x" other', value: "value" },
      }),
    ).toThrow();
  });

  it("authenticates encrypted XML and rejects a different key", async () => {
    const source = "<root>Tea &amp; rice</root>";
    const encryptionKey = "01".repeat(32);
    const encrypted = (await XML_ENGINES["xml-encryption"]({ text: source, options: { encryptionKey } })) as TextOut;
    const result = (await XML_ENGINES["xml-decryption"]({ text: encrypted.text, options: { encryptionKey } })) as TextOut;
    expect(result.text).toBe(source);
    await expect(
      XML_ENGINES["xml-decryption"]({
        text: encrypted.text,
        options: { encryptionKey: "02".repeat(32) },
      }),
    ).rejects.toThrow();
  });
  it.each(["rsa", "ecdsa"] as const)("validates a %s signature and detects modified signed content", async (algorithm) => {
    const options = await keys(algorithm);
    const signed = (await XML_ENGINES["xml-digital-signature-generator"]({
      text: '<p:order xmlns:p="urn:orders" xmlns="urn:items"><item>Tea</item></p:order>',
      options,
    })) as TextOut;
    const check = (text: string) => XML_ENGINES["xml-digital-signature-validator"]({ text, options });
    await expect(check(signed.text)).resolves.toMatchObject({ valid: true });
    await expect(check(signed.text.replace(">Tea<", ">Coffee<"))).resolves.toMatchObject({ valid: false, digestValid: false });
    await expect(check(signed.text.replace('URI=""', 'URI="https://example.org/"'))).rejects.toThrow();
  });

  it("rejects XSLT resource loading and accepts a well-formed but schema-invalid document as invalid", async () => {
    expect(() =>
      XML_ENGINES["xslt-validator"]({
        text: '<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform"><xsl:include href="example.xsl"/></xsl:stylesheet>',
        options: {},
      }),
    ).toThrow();
    const fixture = xmlSamples["xml-schema-xsd-validator"];
    expect(await XML_ENGINES["xml-schema-xsd-validator"]({ text: "<wrong/>", options: fixture.options! })).toMatchObject({ valid: false });
  });
});
