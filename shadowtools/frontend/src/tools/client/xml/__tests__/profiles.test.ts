/* Unsupported constructs fail at the profile boundary with actionable diagnostics. */
import { expect, it } from "vitest";
import { XML_PROFILE_DOCS } from "@/tools/docs/xml/profiles";
import { XML_TOOLS } from "..";

const schema = (body: string) => `<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema">${body}</xs:schema>`;
const xsl = (body: string) => `<xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="1.0">${body}</xsl:stylesheet>`;

it.each([
  ["xml-schema-xsd-validator", "<order/>", { schema: schema('<xs:include schemaLocation="common.xsd"/>') }, "xs:include"],
  ["xml-schema-xsd-validator", "<order/>", { schema: schema('<xs:element name="order" type="xs:date"/>') }, "type xs:date"],
  [
    "xml-schema-xsd-validator",
    "<order/>",
    { schema: schema('<xs:element name="order"><xs:complexType><xs:all/></xs:complexType></xs:element>') },
    "xs:all",
  ],
  ["xml-schema-xsd-generator", '<n:order xmlns:n="urn:orders"/>', {}, "n:order"],
  ["xml-dtd-generator", '<order xmlns:x="urn:extra"/>', {}, "xmlns:x"],
  ["xml-dtd-validator", "<order/>", { dtd: '<!NOTATION raster SYSTEM "image.png">' }, "<!NOTATION"],
  ["xml-dtd-validator", "<order/>", { dtd: "<!ELEMENT order (left|right)>" }, "<!ELEMENT order> content model (left|right)"],
  [
    "xml-dtd-validator",
    "<order/>",
    { dtd: "<!ELEMENT order EMPTY><!ATTLIST order id ID #REQUIRED>" },
    "<!ATTLIST order> attribute type ID",
  ],
  ["xml-sample-generator-from-dtd", "<!DOCTYPE order>", {}, "<!DOCTYPE"],
  ["xml-sample-generator-from-xsd", schema('<xs:import namespace="urn:common"/>'), {}, "xs:import"],
  ["xml-sample-generator-from-xsd", schema('<xs:element name="order" type="xs:string"><xs:simpleType/></xs:element>'), {}, "xs:simpleType"],
  [
    "xml-sample-generator-from-xsd",
    schema(
      '<xs:element name="order"><xs:complexType><xs:choice><xs:element name="a" type="xs:string"/><xs:element ref="b"/></xs:choice></xs:complexType></xs:element>',
    ),
    {},
    "xs:element/@ref",
  ],
  ["xquery-tester", "<order/>", { query: "let $x := /order return $x" }, "let"],
  ["xquery-tester", "<order/>", { query: "sum(/order/@total)" }, "sum()"],
  ["xslt-validator", xsl('<xsl:include href="common.xsl"/>'), {}, "xsl:include"],
  ["xslt-validator", xsl('<xsl:template match="/"><xsl:apply-templates/></xsl:template>'), {}, "xsl:apply-templates"],
  ["xslt-validator", xsl('<xsl:template match="/"><all text="{/order}"/></xsl:template>'), {}, "all/@text"],
  [
    "xslt-transformer",
    "<order/>",
    { stylesheet: xsl('<xsl:output method="html"/><xsl:template match="/"><out/></xsl:template>') },
    "output method html",
  ],
] as const)("%s rejects the unsupported construct in example %#", (slug, source, options, construct) => {
  expect(XML_PROFILE_DOCS[slug]).toBeDefined();
  expect(() => XML_TOOLS[slug].run({ text: source, options })).toThrow(`Unsupported XML profile construct: ${construct}.`);
});

it("uses a separate text grammar for DTD validation and reports an actual mismatch", () => {
  const dtd = "<!ELEMENT order (item)><!ELEMENT item EMPTY><!ATTLIST item id CDATA #REQUIRED>";
  expect(XML_TOOLS["xml-dtd-validator"].run({ text: '<order><item id="1"/></order>', options: { dtd } })).toEqual({
    valid: true,
    root: "order",
    declarations: 2,
  });
  expect(() => XML_TOOLS["xml-dtd-validator"].run({ text: "<order><item/></order>", options: { dtd } })).toThrow(
    "Element item does not match DTD rule #REQUIRED id.",
  );
});
