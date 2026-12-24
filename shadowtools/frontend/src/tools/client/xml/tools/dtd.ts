/* Local DTD declaration parsing, validation and sample generation without entity expansion. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { unsupportedXml } from "../core/profile";
import { elements, parseXml } from "../core/parse";
import { xmlName } from "../core/names";
import { fromText, xmlText, type XmlTool } from "./spec";

interface Declaration {
  content: "empty" | "any" | "text" | "mixed" | "sequence";
  children: string[];
  attributes: Map<string, boolean>;
}

function invalid(): never {
  throw new ClientToolError("INVALID_DTD", runtimeT("xmlTools.errors.dtdProfile"));
}

function mismatch(name: string, rule: string): never {
  throw new ClientToolError("DTD_MISMATCH", runtimeT("xmlTools.errors.dtdMismatch", { name, rule }));
}

function readDtd(source: string): Map<string, Declaration> {
  if (source.length > 20_000) invalid();
  const nodes = new Map<string, Declaration>();
  const attributes: [string, string][] = [];
  const declaration = /\s*(?:<!--(?:(?!--)[\s\S])*-->|<!ELEMENT\s+([^\s>]+)\s+([^>]+)>|<!ATTLIST\s+([^\s>]+)\s+([^>]+)>)/y;
  const input = source.trim();
  let index = 0;
  while (index < input.length) {
    declaration.lastIndex = index;
    const match = declaration.exec(input);
    if (!match) {
      const token = input
        .slice(index)
        .trimStart()
        .match(/^(?:<![A-Z]+|<!\[|%[^;\s]+;)/)?.[0];
      unsupportedXml(token ?? "DTD declaration");
    }
    index = declaration.lastIndex;
    if (match[3]) {
      attributes.push([xmlName(match[3]), match[4]]);
      continue;
    }
    if (!match[1]) continue;
    const name = xmlName(match[1]);
    const model = match[2].trim();
    const quantifier = model.match(/[?+*]/)?.[0];
    if (nodes.has(name)) invalid();
    const mixed = /^\(#PCDATA\s*\|([^()]+)\)\*$/.exec(model);
    const sequence = /^\(([^()]+)\)$/.exec(model);
    let content: Declaration["content"];
    let children: string[] = [];
    if (model === "EMPTY") content = "empty";
    else if (model === "ANY") content = "any";
    else if (model === "(#PCDATA)") content = "text";
    else if (mixed) {
      content = "mixed";
      children = mixed[1].split("|").map((child) => xmlName(child.trim()));
      if (new Set(children).size !== children.length) invalid();
    } else if (sequence) {
      content = "sequence";
      if (quantifier || sequence[1].includes("|")) unsupportedXml(`<!ELEMENT ${name}> content model ${model}`);
      children = sequence[1].split(",").map((child) => xmlName(child.trim()));
    } else unsupportedXml(`<!ELEMENT ${name}> content model ${model}`);
    nodes.set(name, { content, children, attributes: new Map() });
  }
  for (const [name, model] of attributes) {
    const node = nodes.get(name);
    if (!node) invalid();
    const parts = model.trim().split(/\s+/);
    if (parts.length % 3) unsupportedXml(`<!ATTLIST ${name}> definition`);
    for (let i = 0; i < parts.length; i += 3) {
      const attr = xmlName(parts[i]);
      if (node.attributes.has(attr)) invalid();
      if (parts[i + 1] !== "CDATA") unsupportedXml(`<!ATTLIST ${name}> attribute type ${parts[i + 1]}`);
      if (!["#REQUIRED", "#IMPLIED"].includes(parts[i + 2])) unsupportedXml(`<!ATTLIST ${name}> attribute default ${parts[i + 2]}`);
      node.attributes.set(attr, parts[i + 2] === "#REQUIRED");
    }
  }
  if (!nodes.size || [...nodes.values()].some((node) => node.children.some((child) => !nodes.has(child)))) invalid();
  return nodes;
}

export const dtdTools = {
  "xml-dtd-validator": fromText(
    (source, opts) => {
      const doc = parseXml(source);
      const rules = readDtd(opts.str("dtd", null, true, null, 20_000)!);
      for (const node of elements(doc)) {
        const model = rules.get(node.tagName);
        if (node.namespaceURI) unsupportedXml(node.tagName);
        if (!model) mismatch(node.tagName, "ELEMENT");
        const children = Array.from(node.children, (child) => child.tagName);
        const text = Array.from(node.childNodes)
          .filter((child) => [3, 4].includes(child.nodeType))
          .map((child) => child.nodeValue)
          .join("");
        if (model.content === "empty" && (children.length || text)) mismatch(node.tagName, "EMPTY");
        if (model.content === "text" && children.length) mismatch(node.tagName, "(#PCDATA)");
        if (model.content === "mixed" && children.some((name) => !model.children.includes(name))) mismatch(node.tagName, "ELEMENT");
        if (
          model.content === "sequence" &&
          (text.trim() || children.length !== model.children.length || children.some((name, i) => name !== model.children[i]))
        )
          mismatch(node.tagName, `(${model.children.join(",")})`);
        for (const attr of Array.from(node.attributes)) {
          if (!model.attributes.has(attr.name)) mismatch(node.tagName, `ATTLIST ${attr.name}`);
        }
        for (const [name, required] of model.attributes) {
          if (required && !node.hasAttribute(name)) mismatch(node.tagName, `#REQUIRED ${name}`);
        }
      }
      return { valid: true, root: doc.documentElement.tagName, declarations: rules.size };
    },
    [{ name: "dtd", type: "textarea", required: true }],
  ),
  "xml-sample-generator-from-dtd": fromText(
    (source, opts) => {
      const rules = readDtd(source);
      const root = xmlName(opts.str("root", rules.keys().next().value ?? "")!);
      const parts: string[] = [];
      let size = 0;
      function append(value: string): void {
        size += value.length;
        if (size > 100_000) invalid();
        parts.push(value);
      }
      function visit(name: string, depth: number) {
        const model = rules.get(name);
        if (!model || depth > 20) invalid();
        const attrs = Array.from(model.attributes)
          .filter(([, required]) => required)
          .map(([attr]) => ` ${attr}="sample"`)
          .join("");
        append(`<${name}${attrs}`);
        if (model.content === "empty") {
          append("/>");
          return;
        }
        append(">");
        if (model.content === "sequence") for (const child of model.children) visit(child, depth + 1);
        if (model.content === "text" || model.content === "mixed") append("example");
        append(`</${name}>`);
      }
      visit(root, 0);
      const result = parts.join("");
      parseXml(result);
      return xmlText(result);
    },
    [{ name: "root", type: "text", default: "" }],
  ),
} satisfies Record<string, XmlTool>;
