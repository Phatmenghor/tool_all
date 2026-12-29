/* Local inspection and redaction. No input is executed or resolved. */
import { ClientToolError } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { elements, MAX_XML_LENGTH, parseXml } from "../core/parse";
import { printXml } from "../core/serialize";
import { fromText, xmlText, type XmlTool } from "./spec";

function inspectableMarkup(source: string): string {
  if (source.length > MAX_XML_LENGTH) throw new ClientToolError("XML_LIMIT", runtimeT("xmlTools.errors.limit"));
  return source.replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/g, " ");
}

function risks(markup: string) {
  const checks = {
    doctype: /<!DOCTYPE\b/,
    entityDeclarations: /<!ENTITY\b/,
    externalResources: /<!\s*(?:DOCTYPE|ENTITY)\b[^>]*\b(?:SYSTEM|PUBLIC)\b/,
    parameterEntities: /<!ENTITY\s+%|%[\w.-]+;/,
    nestedEntities: /<!ENTITY\s+[^>]*["'][^>]*&[A-Za-z_:][\w:.-]*;/,
    xinclude: /http:\/\/www\.w3\.org\/2001\/XInclude/,
    xsltDocumentFunction: /\bdocument\s*\(/,
    stylesheetInstruction: /<\?xml-stylesheet\b/,
  };
  return Object.fromEntries(Object.entries(checks).map(([name, pattern]) => [name, pattern.test(markup)]));
}

export const securityTools = {
  "xml-sanitizer": fromText((source) => {
    const doc = parseXml(source);
    const active = new Set([
      "script",
      "iframe",
      "object",
      "embed",
      "style",
      "foreignobject",
      "include",
      "import",
      "animate",
      "animatemotion",
      "animatetransform",
      "set",
      "feimage",
    ]);
    const url = new Set([
      "href",
      "src",
      "srcset",
      "action",
      "formaction",
      "data",
      "poster",
      "base",
      "schemalocation",
      "nonamespaceschemalocation",
    ]);
    if (active.has(doc.documentElement.localName.toLowerCase())) {
      throw new ClientToolError("INVALID_XML", runtimeT("xmlTools.errors.structure"));
    }
    for (const node of elements(doc)) {
      if (active.has(node.localName.toLowerCase())) {
        node.remove();
        continue;
      }
      for (const attr of Array.from(node.attributes)) {
        const name = attr.localName.toLowerCase();
        if (name.startsWith("on") || name === "style" || url.has(name)) node.removeAttributeNode(attr);
      }
    }
    const walker = doc.createTreeWalker(doc, 64);
    const instructions: Node[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) instructions.push(node);
    for (const node of instructions) node.parentNode?.removeChild(node);
    return xmlText(printXml(doc, { source }));
  }),
  "xml-xxe-risk-analyzer": fromText((source) => ({ indicators: risks(inspectableMarkup(source)) })),
  "xml-security-analyzer": fromText((source) => {
    const markup = inspectableMarkup(source);
    return {
      indicators: risks(markup),
      activeMarkup: /<\s*(?:[\w.-]+:)?(?:script|iframe|foreignObject)\b|\son[a-z]+\s*=/i.test(markup),
    };
  }),
  "xml-sensitive-data-masking": fromText(
    (source, opts) => {
      const doc = parseXml(source);
      const selected = new Set((opts.str("names", "password,token,secret") ?? "").split(",").map((name) => name.trim()));
      const replacement = opts.str("value", "[redacted]", false, null, 100) ?? "[redacted]";
      for (const element of elements(doc)) {
        if (selected.has(element.localName)) element.textContent = replacement;
        for (const attr of Array.from(element.attributes)) {
          if (attr.namespaceURI !== "http://www.w3.org/2000/xmlns/" && selected.has(attr.localName)) attr.value = replacement;
        }
      }
      const result = printXml(doc, { source });
      parseXml(result);
      return xmlText(result);
    },
    [
      { name: "names", type: "text", default: "password,token,secret" },
      { name: "value", type: "text", default: "[redacted]" },
    ],
  ),
} satisfies Record<string, XmlTool>;
