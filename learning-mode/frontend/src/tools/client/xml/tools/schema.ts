/* XSD inventory and sample-based schema generation. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError, TextOut } from "../../shared/report";
import { checkProfileAttributes, unsupportedXml } from "../core/profile";
import { elements, parseXml } from "../core/parse";
import { xmlName } from "../core/names";
import { escapeAttribute, escapeXml } from "../core/serialize";
import { fromText, xmlText, type XmlTool } from "./spec";

const XSD = "http://www.w3.org/2001/XMLSchema";

function invalid(): never {
  throw new ClientToolError("INVALID_SCHEMA", runtimeT("xmlTools.errors.structure"));
}

function schema(source: string): Element {
  const root = parseXml(source).documentElement;
  if (root.namespaceURI !== XSD || root.localName !== "schema") invalid();
  return root;
}

interface Shape {
  name: string;
  attributes: Set<string>;
  children: Map<string, Shape>;
  text: boolean;
}

function newShape(node: Element): Shape {
  return { name: node.localName, attributes: new Set(), children: new Map(), text: false };
}

function unnamespaced(node: Element): void {
  if (node.namespaceURI) unsupportedXml(node.tagName);
  const qualified = Array.from(node.attributes).find((attr) => attr.namespaceURI);
  if (qualified) unsupportedXml(qualified.name);
}

function observe(node: Element, shape: Shape): Shape {
  unnamespaced(node);
  shape.text ||= Array.from(node.childNodes).some((child) => [3, 4].includes(child.nodeType) && Boolean(child.nodeValue?.trim()));
  for (const attr of Array.from(node.attributes)) shape.attributes.add(attr.name);
  for (const child of Array.from(node.children)) {
    const entry = shape.children.get(child.localName) ?? newShape(child);
    shape.children.set(child.localName, observe(child, entry));
  }
  return shape;
}

function xsdElement(shape: Shape): string {
  const opening = `<xs:element name="${escapeAttribute(shape.name)}"`;
  const attrs = Array.from(shape.attributes, (name) => `<xs:attribute name="${escapeAttribute(name)}" type="xs:string"/>`).join("");
  if (!shape.children.size) {
    if (!attrs) return opening + ' type="xs:string"/>';
    return `${opening}><xs:complexType><xs:simpleContent><xs:extension base="xs:string">${attrs}</xs:extension></xs:simpleContent></xs:complexType></xs:element>`;
  }
  const mixed = shape.text ? ' mixed="true"' : "";
  const children = Array.from(shape.children.values(), xsdElement).join("");
  return `${opening}><xs:complexType${mixed}><xs:choice minOccurs="0" maxOccurs="unbounded">${children}</xs:choice>${attrs}</xs:complexType></xs:element>`;
}

function dtd(source: string): string {
  const doc = parseXml(source);
  const inventory = new Map<string, Shape>();
  for (const node of elements(doc)) {
    unnamespaced(node);
    const shape = inventory.get(node.localName) ?? newShape(node);
    inventory.set(node.localName, shape);
    for (const child of Array.from(node.children)) shape.children.set(child.localName, newShape(child));
    for (const attr of Array.from(node.attributes)) shape.attributes.add(attr.name);
  }
  return (
    [...inventory.values()]
      .map((shape) => {
        const children = [...shape.children.keys()];
        const content = children.length ? `(#PCDATA|${children.join("|")})*` : "(#PCDATA)";
        return [
          `<!ELEMENT ${shape.name} ${content}>`,
          ...(shape.attributes.size
            ? [`<!ATTLIST ${shape.name} ${[...shape.attributes].map((name) => `${name} CDATA #IMPLIED`).join(" ")}>`]
            : []),
        ].join("\n");
      })
      .join("\n") + "\n"
  );
}

function sampleElement(element: Element, depth: number): string {
  if (depth > 20) invalid();
  if (element.namespaceURI !== XSD || element.localName !== "element") unsupportedXml(element.tagName);
  checkProfileAttributes(element, ["name", "type", "fixed", "default", ...(depth ? ["minOccurs", "maxOccurs"] : [])]);
  const children = Array.from(element.children);
  const name = xmlName(element.getAttribute("name") ?? "");
  const type = element.getAttribute("type");
  const value = element.getAttribute("fixed") ?? element.getAttribute("default");
  if (type) {
    if (children[0]) unsupportedXml(children[0].tagName);
    const [prefix, local] = type.split(":");
    if (element.lookupNamespaceURI(local ? prefix : null) !== XSD) unsupportedXml(`type ${type}`);
    const candidates: Record<string, string> = {
      string: "example",
      int: "0",
      integer: "0",
      decimal: "0",
      boolean: "false",
      date: "2000-01-01",
    };
    const sample = candidates[local ?? prefix];
    if (sample === undefined) unsupportedXml(`type ${type}`);
    return `<${name}>${escapeXml(value ?? sample)}</${name}>`;
  }
  const complex = children[0];
  if (value !== null) unsupportedXml("fixed or default on complexType");
  if (!complex) unsupportedXml(`${element.tagName} without an inline type`);
  if (children.length !== 1 || complex.namespaceURI !== XSD || complex.localName !== "complexType") unsupportedXml(complex.tagName);
  checkProfileAttributes(complex, []);
  const parts = Array.from(complex.children);
  if (!parts[0]) unsupportedXml("complexType without a compositor");
  if (parts[0].namespaceURI !== XSD || !["sequence", "all", "choice"].includes(parts[0].localName)) unsupportedXml(parts[0].tagName);
  if (parts[1]) unsupportedXml(parts[1].tagName);
  const compositor = parts[0];
  checkProfileAttributes(compositor, []);
  const selected = Array.from(compositor.children);
  const samples = selected.map((child) => {
    const maximum = child.getAttribute("maxOccurs") ?? "1";
    const minimum = child.getAttribute("minOccurs") ?? "1";
    if (!/^[0-4]$/.test(minimum)) unsupportedXml(`minOccurs="${minimum}"`);
    if (maximum !== "unbounded" && (!/^\d+$/.test(maximum) || Number(maximum) < Number(minimum))) unsupportedXml(`maxOccurs="${maximum}"`);
    return { text: sampleElement(child, depth + 1), minimum: Number(minimum) };
  });
  let result = "";
  for (const { text, minimum } of compositor.localName === "choice" ? samples.slice(0, 1) : samples) {
    if (result.length + text.length * minimum > 100_000) invalid();
    result += text.repeat(minimum);
  }
  return `<${name}>${result}</${name}>`;
}

export const schemaTools = {
  "xml-schema-analyzer": fromText((source) => {
    const root = schema(source);
    const declarations = Array.from(root.children)
      .filter((element) => element.namespaceURI === XSD)
      .map((element) => ({
        kind: element.localName,
        name: element.getAttribute("name"),
        type: element.getAttribute("type"),
        namespace: element.getAttribute("namespace"),
        schemaLocation: element.getAttribute("schemaLocation"),
      }));
    return { targetNamespace: root.getAttribute("targetNamespace"), declarations };
  }),
  "xml-schema-xsd-generator": fromText((source) => {
    const root = parseXml(source).documentElement;
    return xmlText(`<xs:schema xmlns:xs="${XSD}">${xsdElement(observe(root, newShape(root)))}</xs:schema>`);
  }),
  "xml-dtd-generator": fromText((source) => new TextOut(dtd(source), "document.dtd", "application/xml-dtd")),
  "xml-sample-generator-from-xsd": fromText((source) => {
    const root = schema(source);
    checkProfileAttributes(root, []);
    const candidates = Array.from(root.children);
    for (const node of candidates) if (node.namespaceURI !== XSD || node.localName !== "element") unsupportedXml(node.tagName);
    if (!candidates.length) invalid();
    if (candidates.length > 1) unsupportedXml("multiple global elements");
    const result = sampleElement(candidates[0], 0);
    parseXml(result);
    return xmlText(result);
  }),
  "xml-sample-data-generator": fromText(
    (source, opts) => {
      const fields = [
        ...new Set(
          source
            .trim()
            .split(/[\s,]+/)
            .filter(Boolean)
            .map((field) => xmlName(field)),
        ),
      ];
      if (!fields.length || fields.length > 50) invalid();
      const count = opts.int("count", 3, 1, 100) ?? 3;
      const item = xmlName(opts.str("element", "item")!);
      const root = xmlName(opts.str("root", "records")!);
      const rows = Array.from({ length: count }, (_, index) => {
        const values = fields.map((field) => `<${field}>${field}-${index + 1}</${field}>`).join("");
        return `  <${item}>${values}</${item}>`;
      });
      const result = [`<${root}>`, ...rows, `</${root}>`].join("\n");
      parseXml(result);
      return xmlText(result);
    },
    [
      { name: "count", type: "number", default: 3, min: 1, max: 100 },
      { name: "element", type: "text", default: "item" },
      { name: "root", type: "text", default: "records" },
    ],
  ),
} satisfies Record<string, XmlTool>;
