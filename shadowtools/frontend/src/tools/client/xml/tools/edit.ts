/* Formatting, viewing and editing tools. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { declaration, elements, parseXml } from "../core/parse";
import { printXml } from "../core/serialize";
import { fromText, indent, preserveCdata, sortAttributes, stripLayout, xmlText, type XmlOption, type XmlTool } from "./spec";

const field = (name: string): XmlOption => ({ name, type: "text", required: true });
const pretty = (removeLayout: boolean) =>
  fromText(
    (source, options) =>
      xmlText(
        printXml(parseXml(source), {
          source,
          indent: options.int("indent", 2, 0, 8) ?? 2,
          sortAttributes: options.bool("sortAttributes"),
          preserveCdata: options.bool("preserveCdata", true),
          stripLayout: options.bool("stripLayout", removeLayout),
        }),
      ),
    [indent, sortAttributes, preserveCdata, { ...stripLayout, default: removeLayout }],
  );

function removeComments(doc: Document): void {
  const walker = doc.createTreeWalker(doc, 128);
  const comments: Node[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) comments.push(node);
  comments.forEach((node) => node.parentNode?.removeChild(node));
}

function tree(element: Element): Record<string, unknown> {
  return {
    name: element.tagName,
    namespace: element.namespaceURI,
    attributes: Object.fromEntries(Array.from(element.attributes, (attr) => [attr.name, attr.value])),
    children: Array.from(element.childNodes, (node) =>
      node.nodeType === 1 ? tree(node as Element) : { type: node.nodeName, value: node.nodeValue },
    ),
  };
}

const view = fromText((source) => {
  parseXml(source);
  return xmlText(source);
});

export const editTools = {
  "xml-formatter": pretty(false),
  "xml-beautifier": pretty(true),
  "xml-minifier": fromText(
    (source, opts) => xmlText(printXml(parseXml(source), { source, stripLayout: opts.bool("stripLayout", true) })),
    [{ ...stripLayout, default: true }],
  ),
  "xml-editor": pretty(false),
  "xml-viewer": view,
  "xml-tree-viewer": fromText((source) => tree(parseXml(source).documentElement)),
  "xml-syntax-highlighter": view,
  "xml-comment-remover": fromText((source) => {
    const doc = parseXml(source);
    removeComments(doc);
    return xmlText(printXml(doc, { source }));
  }),
  "xml-namespace-editor": fromText(
    (source, opts) => {
      const doc = parseXml(source);
      const prefix = opts.str("prefix", "", false, null, 100) ?? "";
      const uri = opts.str("namespace", null, true)!;
      if (prefix === "xml" || prefix === "xmlns" || (prefix && !/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(prefix))) {
        throw new ClientToolError("INVALID_OPTION", runtimeT("xmlTools.errors.name"));
      }
      doc.documentElement.setAttributeNS("http://www.w3.org/2000/xmlns/", prefix ? `xmlns:${prefix}` : "xmlns", uri);
      const result = printXml(doc, { source });
      parseXml(result);
      return xmlText(result);
    },
    [{ name: "prefix", type: "text", default: "" }, field("namespace")],
  ),
  "xml-attribute-editor": fromText(
    (source, opts) => {
      const doc = parseXml(source);
      const element = opts.str("element", null, true);
      const attribute = opts.str("attribute", null, true)!;
      const value = opts.str("value", "") ?? "";
      if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(attribute) || attribute === "xmlns") {
        throw new ClientToolError("INVALID_OPTION", runtimeT("xmlTools.errors.name"));
      }
      for (const node of elements(doc)) {
        if (node.tagName === element) node.setAttribute(attribute, value);
      }
      const result = printXml(doc, { source });
      parseXml(result);
      return xmlText(result);
    },
    [field("element"), field("attribute"), { name: "value", type: "text", default: "" }],
  ),
} satisfies Record<string, XmlTool>;

const validate = fromText((source) => {
  const doc = parseXml(source);
  return { valid: true, root: doc.documentElement.tagName, namespace: doc.documentElement.namespaceURI };
});

export const analysisTools = {
  "xml-validator": validate,
  "xml-syntax-checker": validate,
  "xml-namespace-validator": fromText((source) => {
    const doc = parseXml(source);
    return {
      valid: true,
      namespaces: [
        ...new Set(
          elements(doc).flatMap((element) =>
            [element.namespaceURI, ...Array.from(element.attributes, (attr) => attr.namespaceURI)].filter(Boolean),
          ),
        ),
      ],
    };
  }),
  "xml-structure-analyzer": fromText((source) => {
    const doc = parseXml(source);
    return {
      root: doc.documentElement.tagName,
      elements: elements(doc).map((element) => ({
        name: element.tagName,
        namespace: element.namespaceURI,
        children: element.childElementCount,
        attributes: element.attributes.length,
      })),
    };
  }),
  "xml-statistics-analyzer": fromText((source) => {
    const nodes = elements(parseXml(source));
    let maxDepth = 0;
    let attributes = 0;
    for (const node of nodes) {
      attributes += node.attributes.length;
      let depth = 1;
      for (let parent = node.parentElement; parent; parent = parent.parentElement) depth++;
      maxDepth = Math.max(maxDepth, depth);
    }
    return { elements: nodes.length, attributes, maxDepth, utf8Bytes: new TextEncoder().encode(source).byteLength };
  }),
  "xml-encoding-checker": fromText((source) => {
    parseXml(source);
    const declared = declaration.exec(source)?.[1].match(/\bencoding\s*=\s*(['"])([A-Za-z][\w.-]*)\1/)?.[2] ?? null;
    const bom = source.startsWith("\uFEFF");
    return { declared, leadingBom: bom, utf8Bytes: new TextEncoder().encode(source).byteLength, originalBytesAvailable: false };
  }),
  "xml-duplicate-element-finder": fromText((source) => {
    const counts = new Map<string, { name: string; namespace: string | null; count: number }>();
    for (const node of elements(parseXml(source))) {
      const key = JSON.stringify([node.namespaceURI, node.localName]);
      const entry = counts.get(key);
      if (entry) entry.count++;
      else counts.set(key, { name: node.localName, namespace: node.namespaceURI, count: 1 });
    }
    return { duplicates: [...counts.values()].filter(({ count }) => count > 1) };
  }),
} satisfies Record<string, XmlTool>;
