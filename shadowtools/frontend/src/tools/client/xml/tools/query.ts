/* XPath and name-based selection over an inert XML document. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError, TextOut } from "../../shared/report";
import { elements, parseXml } from "../core/parse";
import { printXml } from "../core/serialize";
import { fromText, xmlText, type XmlOption, type XmlTool } from "./spec";

const field = (name: string): XmlOption => ({ name, type: "text", required: true });
const expression = field("expression");
const elementName = field("element");
const serialize = (node: Node) => new XMLSerializer().serializeToString(node);

function xpath(source: string, query: string): XPathResult {
  const doc = parseXml(source);
  if (query.length > 256) throw new ClientToolError("XML_LIMIT", runtimeT("xmlTools.errors.queryLimit"));
  try {
    return doc.evaluate(query, doc, (prefix) => doc.documentElement.lookupNamespaceURI(prefix), XPathResult.ANY_TYPE, null);
  } catch {
    throw new ClientToolError("INVALID_XPATH", runtimeT("xmlTools.errors.xpath"));
  }
}

function matches(result: XPathResult): string[] {
  if (result.resultType !== XPathResult.UNORDERED_NODE_ITERATOR_TYPE && result.resultType !== XPathResult.ORDERED_NODE_ITERATOR_TYPE) {
    throw new ClientToolError("INVALID_XPATH", runtimeT("xmlTools.errors.nodeSet"));
  }
  const values: string[] = [];
  let chars = 0;
  for (let node = result.iterateNext(); node; node = result.iterateNext()) {
    const value = node.nodeType === 2 ? (node as Attr).value : serialize(node);
    chars += value.length;
    if (chars > 400_000 || values.length >= 2_000) throw new ClientToolError("XML_LIMIT", runtimeT("xmlTools.errors.limit"));
    values.push(value);
  }
  return values;
}

function xpathLiteral(value: string): string {
  if (!value.includes("'")) return `'${value}'`;
  if (!value.includes('"')) return `"${value}"`;
  return `concat(${value
    .split("'")
    .map((part) => `'${part}'`)
    .join(`,"'",`)})`;
}

export const queryTools = {
  "xpath-tester": fromText(
    (source, opts) => {
      const result = xpath(source, opts.str("expression", null, true)!);
      switch (result.resultType) {
        case XPathResult.NUMBER_TYPE:
          return { type: "number", value: String(result.numberValue) };
        case XPathResult.STRING_TYPE:
          return { type: "string", value: result.stringValue };
        case XPathResult.BOOLEAN_TYPE:
          return { type: "boolean", value: result.booleanValue };
        default:
          return { type: "nodes", matches: matches(result) };
      }
    },
    [expression],
  ),
  "xpath-extractor": fromText(
    (source, opts) => new TextOut(matches(xpath(source, opts.str("expression", null, true)!)).join("\n"), "matches.txt"),
    [expression],
  ),
  "xpath-generator": fromText(
    (source, opts) => {
      const name = opts.str("element", null, true);
      const doc = parseXml(source);
      const selected = elements(doc).find((element) => element.tagName === name);
      if (!selected) throw new ClientToolError("INVALID_OPTION", runtimeT("xmlTools.errors.noMatch"));
      const parts: string[] = [];
      for (let node: Element | null = selected; node; node = node.parentElement) {
        const matchesName = (other: Element) => other.localName === node!.localName && other.namespaceURI === node!.namespaceURI;
        const index = node.parentElement ? Array.from(node.parentElement.children).filter(matchesName).indexOf(node) + 1 : 1;
        parts.unshift(
          `*[local-name()=${xpathLiteral(node.localName)} and namespace-uri()=${xpathLiteral(node.namespaceURI ?? "")}][${index}]`,
        );
      }
      return new TextOut("/" + parts.join("/"), "selector.xpath");
    },
    [elementName],
  ),
  "xml-element-extractor": fromText(
    (source, opts) => {
      const name = opts.str("element", null, true);
      return {
        matches: elements(parseXml(source))
          .filter((node) => node.tagName === name)
          .map(serialize),
      };
    },
    [elementName],
  ),
  "xml-attribute-extractor": fromText(
    (source, opts) => {
      const name = opts.str("attribute", null, true)!;
      return {
        matches: elements(parseXml(source)).flatMap((node) => {
          const value = node.getAttribute(name);
          return value === null ? [] : [{ element: node.tagName, value }];
        }),
      };
    },
    [field("attribute")],
  ),
  "xml-search-and-replace": fromText(
    (source, opts) => {
      const doc = parseXml(source);
      const find = opts.str("search", null, true)!;
      const replacement = opts.str("value", "") ?? "";
      const walker = doc.createTreeWalker(doc, 4);
      let total = source.length;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const value = node.nodeValue ?? "";
        const count = value.split(find).length - 1;
        total += count * (replacement.length - find.length);
        if (total > 200_000) throw new ClientToolError("XML_LIMIT", runtimeT("xmlTools.errors.limit"));
        node.nodeValue = value.replaceAll(find, () => replacement);
      }
      const result = printXml(doc, { source });
      parseXml(result);
      return xmlText(result);
    },
    [field("search"), { name: "value", type: "text", default: "" }],
  ),
  "xml-node-filter": fromText(
    (source, opts) => {
      const doc = parseXml(source);
      const name = opts.str("element", null, true);
      for (const child of Array.from(doc.documentElement.children)) if (child.tagName !== name) child.remove();
      return xmlText(printXml(doc, { source }));
    },
    [elementName],
  ),
  "xml-node-sorter": fromText(
    (source, opts) => {
      const doc = parseXml(source);
      const root = doc.documentElement;
      const attribute = opts.str("attribute", "");
      const children = Array.from(root.children);
      const sorted = children
        .map((node) => ({ node: node.cloneNode(true), key: attribute ? (node.getAttribute(attribute) ?? "") : node.tagName }))
        .sort((a, b) => (a.key < b.key ? -1 : Number(a.key > b.key)));
      children.forEach((node, index) => node.replaceWith(sorted[index].node));
      return xmlText(printXml(doc, { source }));
    },
    [{ name: "attribute", type: "text", default: "" }],
  ),
  "xml-node-remover": fromText(
    (source, opts) => {
      const doc = parseXml(source);
      const name = opts.str("element", null, true);
      for (const node of elements(doc.documentElement)) if (node.tagName === name) node.remove();
      return xmlText(printXml(doc, { source }));
    },
    [elementName],
  ),
} satisfies Record<string, XmlTool>;
