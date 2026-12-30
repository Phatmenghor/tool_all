/* Executes a bounded, self-contained XSLT 1.0 profile over the XML core. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { checkProfileAttributes, unsupportedXml } from "../core/profile";
import { parseXml } from "../core/parse";
import { checkPath, selectPath } from "../core/paths";
import { fromText, xmlText, type XmlTool } from "./spec";

const XSLT = "http://www.w3.org/1999/XSL/Transform";

function invalid(): never {
  throw new ClientToolError("INVALID_XSLT", runtimeT("xmlTools.errors.xsltProfile"));
}

function checkBody(node: Element): void {
  for (const child of Array.from(node.children)) {
    if (child.namespaceURI === XSLT) {
      switch (child.localName) {
        case "value-of": {
          checkProfileAttributes(child, ["select"]);
          if (child.firstElementChild) unsupportedXml(child.firstElementChild.tagName);
          if (child.textContent?.trim()) unsupportedXml("content of xsl:value-of");
          const path = child.getAttribute("select") ?? "";
          const count = /^count\((.*)\)$/.exec(path);
          checkPath(count?.[1] ?? path);
          break;
        }
        case "text":
          checkProfileAttributes(child, []);
          if (child.firstElementChild) unsupportedXml(child.firstElementChild.tagName);
          break;
        case "if":
        case "for-each": {
          const key = child.localName === "if" ? "test" : "select";
          checkProfileAttributes(child, [key]);
          checkPath(child.getAttribute(key) ?? "");
          checkBody(child);
          break;
        }
        default:
          unsupportedXml(child.tagName);
      }
    } else {
      if (child.namespaceURI) unsupportedXml(child.tagName);
      for (const attr of Array.from(child.attributes)) {
        if (attr.namespaceURI || /[{}]/.test(attr.value)) unsupportedXml(`${child.tagName}/@${attr.name}`);
      }
      checkBody(child);
    }
  }
}

/** Validates the profile before any transformation work. */
export function stylesheet(text: string): Element {
  if (text.length > 20_000) invalid();
  const root = parseXml(text).documentElement;
  if (root.namespaceURI !== XSLT || !["stylesheet", "transform"].includes(root.localName)) unsupportedXml(root.tagName);
  if (root.getAttribute("version") !== "1.0") unsupportedXml(`XSLT version ${root.getAttribute("version") ?? "(unspecified)"}`);
  checkProfileAttributes(root, ["version"]);
  const body = Array.from(root.children);
  if (body[0]?.namespaceURI === XSLT && body[0].localName === "output") {
    const output = body.shift()!;
    checkProfileAttributes(output, ["method", "omit-xml-declaration"]);
    if ((output.getAttribute("method") ?? "xml") !== "xml") unsupportedXml(`output method ${output.getAttribute("method")}`);
    if ((output.getAttribute("omit-xml-declaration") ?? "yes") !== "yes") unsupportedXml("XML declaration in output");
    if (output.firstElementChild) unsupportedXml(output.firstElementChild.tagName);
  }
  const [template, additional] = body;
  if (!template) invalid();
  if (template.namespaceURI !== XSLT || template.localName !== "template") unsupportedXml(template.tagName);
  if (additional) unsupportedXml(`additional top-level ${additional.tagName}`);
  if (template.getAttribute("match") !== "/") unsupportedXml(`template match=${template.getAttribute("match") ?? "(unspecified)"}`);
  checkProfileAttributes(template, ["match"]);
  checkBody(template);
  return template;
}

function transform(doc: Document, template: Element): string {
  const result = doc.implementation.createDocument(null, "", null);
  const fragment = result.createDocumentFragment();
  let steps = 0;
  let chars = 0;
  function addText(parent: Node, value: string): void {
    chars += value.length;
    if (chars > 100_000) invalid();
    parent.appendChild(result.createTextNode(value));
  }
  function run(parent: Node, instruction: Node, context: Node): void {
    if (++steps > 5_000) invalid();
    if (instruction.nodeType === 3 || instruction.nodeType === 4) {
      const value = instruction.nodeValue ?? "";
      if (value.trim()) addText(parent, value);
      return;
    }
    if (instruction.nodeType !== 1) return;
    const element = instruction as Element;
    const children = Array.from(element.childNodes);
    if (element.namespaceURI !== XSLT) {
      const out = result.createElement(element.tagName);
      for (const attr of Array.from(element.attributes)) {
        chars += attr.name.length + attr.value.length;
        if (chars > 100_000) invalid();
        out.setAttribute(attr.name, attr.value);
      }
      parent.appendChild(out);
      children.forEach((child) => run(out, child, context));
      return;
    }
    switch (element.localName) {
      case "text":
        addText(parent, element.textContent ?? "");
        break;
      case "value-of":
        addText(parent, selectPath(doc, context, element.getAttribute("select")!, XPathResult.STRING_TYPE).stringValue);
        break;
      case "if":
        if (selectPath(doc, context, element.getAttribute("test")!, XPathResult.BOOLEAN_TYPE).booleanValue) {
          children.forEach((child) => run(parent, child, context));
        }
        break;
      case "for-each": {
        const selected = selectPath(doc, context, element.getAttribute("select")!, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE);
        if (selected.snapshotLength > 200) invalid();
        for (let index = 0; index < selected.snapshotLength; index++) {
          if (++steps > 5_000) invalid();
          const node = selected.snapshotItem(index)!;
          children.forEach((child) => run(parent, child, node));
        }
        break;
      }
    }
  }
  for (const child of Array.from(template.childNodes)) run(fragment, child, doc);
  const text = new XMLSerializer().serializeToString(fragment);
  parseXml(text);
  return text;
}

export const xsltTools = {
  "xslt-validator": fromText((source) => {
    stylesheet(source);
    return { valid: true, version: "1.0", profile: "local-xml" };
  }),
  "xslt-transformer": fromText(
    (source, opts) => {
      if (source.length > 40_000) invalid();
      const template = stylesheet(opts.str("stylesheet", null, true, null, 20_000)!);
      return xmlText(transform(parseXml(source), template));
    },
    [{ name: "stylesheet", type: "textarea", required: true }],
  ),
} satisfies Record<string, XmlTool>;
