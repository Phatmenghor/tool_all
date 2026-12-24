/* Parser diagnostics and DTD-free Canonical XML 1.0 vectors. */
import { describe, expect, it } from "vitest";
import { XML_ENGINES } from "..";
import { canonicalXml } from "../core/canonical";
import { MAX_XML_LENGTH, parseXml } from "../core/parse";

describe("XML parser diagnostics", () => {
  it.each([
    ["unclosed tag after CRLF", "<root>\r\n  <item", "Invalid XML at line 2, column 3."],
    ["unmatched closing tag", " \n </item>", "Invalid XML at line 2, column 2."],
    ["unclosed comment", "<root>\r\n  <!-- draft", "Invalid XML at line 2, column 3."],
    ["inert DTD declaration", '<?xml version="1.0"?>\n<!DOCTYPE root><root/>', "DTD declarations are disabled at line 2, column 1."],
    ["deep element", "<a>\n".repeat(65) + "</a>".repeat(65), "XML is nested too deeply at line 65, column 1."],
    ["oversized attribute", '<root label="' + "x".repeat(MAX_XML_LENGTH) + '"/>', "The XML input or result exceeds the processing limit."],
  ])("reports %s", (_reason, source, message) => {
    expect(() => parseXml(source)).toThrowError(message);
  });

  it("accepts the maximum document length with a single quoted attribute", () => {
    const value = "x".repeat(MAX_XML_LENGTH - '<r a=""/>'.length);
    expect(parseXml(`<r a="${value}"/>`).documentElement.getAttribute("a")?.length).toBe(value.length);
  });

  it("resolves character references once and keeps declarations inside inert content", () => {
    const doc = parseXml('<?note <!DOCTYPE r?>\n<r xmlns="urn:r"><!-- note --><![CDATA[<!DOCTYPE r>]]>&amp;lt;</r>');
    expect(doc.firstChild?.nodeType).toBe(7);
    expect(doc.documentElement.namespaceURI).toBe("urn:r");
    expect(Array.from(doc.documentElement.childNodes, (node) => node.nodeType)).toEqual([8, 4, 3]);
    expect(doc.documentElement.textContent).toBe("<!DOCTYPE r>&lt;");
  });

  it("reports a declared encoding and character BOM while identifying the input as decoded text", async () => {
    await expect(
      Promise.resolve(XML_ENGINES["xml-encoding-checker"]({ text: '\uFEFF<?xml version="1.0" encoding="UTF-16"?><r/>', options: {} })),
    ).resolves.toMatchObject({ declared: "UTF-16", leadingBom: true, originalBytesAvailable: false });
  });

  it("refuses non-UTF-8 declarations before encrypting text", async () => {
    await expect(
      XML_ENGINES["xml-encryption"]({
        text: '<?xml version="1.0" encoding="UTF-16"?><r/>',
        options: { encryptionKey: "01".repeat(32) },
      }),
    ).rejects.toThrow("Declare UTF-8 or remove the XML encoding declaration before encrypting pasted text.");
  });

  it("rejects a declaration with malformed encoding syntax", () => {
    expect(() => parseXml('<?xml version="1.0" encoding="1-UTF"?><r/>')).toThrow("Invalid XML");
  });
});

// Adapted DTD-free document vectors from https://www.w3.org/TR/2001/REC-xml-c14n-20010315#Examples.
describe("Canonical XML 1.0", () => {
  it.each([
    [
      "3.1 PIs and comments",
      '<?xml version="1.0"?>\n<?before  stage?>\n<doc><!--draft-->Tea</doc>\n<?after ?>\n<!--end-->',
      false,
      "<?before stage?>\n<doc>Tea</doc>\n<?after?>",
    ],
    [
      "3.1 comments enabled",
      "<!--first-->\n<doc><!--draft-->Tea</doc>\n<!--end-->",
      true,
      "<!--first-->\n<doc><!--draft-->Tea</doc>\n<!--end-->",
    ],
    ["3.2 whitespace retention", "<r>  A\r\n  <child />  B  </r>", false, "<r>  A\n  <child></child>  B  </r>"],
    [
      "3.3 lexical namespace declarations and attribute URI order",
      '<r><e a:attr="a" b:attr="b" plain="p" xmlns:b="urn:alpha" xmlns:a="urn:zeta" xmlns="urn:default"/></r>',
      false,
      '<r><e xmlns="urn:default" xmlns:a="urn:zeta" xmlns:b="urn:alpha" plain="p" b:attr="b" a:attr="a"></e></r>',
    ],
    [
      "3.3 redundant and reset default bindings",
      '<r xmlns="urn:r"><r xmlns="urn:r"><child xmlns=""/></r></r>',
      false,
      '<r xmlns="urn:r"><r><child xmlns=""></child></r></r>',
    ],
    [
      "3.4 character references and CDATA",
      `<r a='&#9;&#10;&#13;&quot;'>&#x32;<![CDATA[<a>&]]>&#xD;</r>`,
      false,
      '<r a="&#x9;&#xA;&#xD;&quot;">2&lt;a&gt;&amp;&#xD;</r>',
    ],
  ] as const)("matches %s", (_label, source, comments, expected) => {
    const result = canonicalXml(parseXml(source), comments);
    expect(result).toBe(expected);
    expect(canonicalXml(parseXml(result), comments)).toBe(expected);
  });
});
