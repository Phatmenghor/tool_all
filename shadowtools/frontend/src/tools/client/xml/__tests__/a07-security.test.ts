import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "xml-tools";
const xml = (slug: string, source: string) => run(category, slug, { source });

kat(category, "xml-security-analyzer", "Hand-identified internal declaration and inert markup indicators", async () => {
  const output = await xml("xml-security-analyzer", '<!DOCTYPE page [<!ENTITY title "test">]><page><script /></page>');
  expect(output).toEqual({
    activeMarkup: true,
    indicators: {
      doctype: true,
      entityDeclarations: true,
      externalResources: false,
      parameterEntities: false,
      nestedEntities: false,
      xinclude: false,
      xsltDocumentFunction: false,
      stylesheetInstruction: false,
    },
  });
});

kat(category, "xml-sanitizer", "DOM parsing of hand-sanitized namespaced XML", async () => {
  const output = await xml(
    "xml-sanitizer",
    '<?xml-stylesheet type="text/xsl" href="example.xsl"?><doc xmlns:x="urn:example"><x:script /><x:item href="example.invalid" onclick="" id="7">café</x:item></doc>',
  );
  const parsed = new DOMParser().parseFromString(output, "application/xml");
  expect(parsed.documentElement.localName).toBe("doc");
  expect(
    Array.from(parsed.documentElement.children, (child) => ({
      name: child.localName,
      namespace: child.namespaceURI,
      text: child.textContent,
      attributes: Array.from(child.attributes, (attr) => [attr.name, attr.value]),
    })),
  ).toEqual([{ name: "item", namespace: "urn:example", text: "café", attributes: [["id", "7"]] }]);
  expect(Array.from(parsed.childNodes, (node) => node.nodeType)).toEqual([1]);
});
