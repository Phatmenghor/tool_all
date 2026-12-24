/* A constrained, self-contained XSD validator for local unnamespaced schemas. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { checkProfileAttributes, unsupportedXml } from "../core/profile";
import { xmlName } from "../core/names";
import { parseXml } from "../core/parse";
import { fromText, type XmlTool } from "./spec";

const XSD = "http://www.w3.org/2001/XMLSchema";
const XMLNS = "http://www.w3.org/2000/xmlns/";

function invalid(): never {
  throw new ClientToolError("INVALID_XSD", runtimeT("xmlTools.errors.xsdProfile"));
}

function fields(node: Element, allowed: string[]) {
  if (node.namespaceURI !== XSD) unsupportedXml(node.tagName);
  checkProfileAttributes(node, allowed);
}

function valueCheck(scope: Element, type: string): (value: string) => boolean {
  const names = xmlName(type, true).split(":");
  const prefix = names.length === 2 ? names[0] : null;
  if (scope.lookupNamespaceURI(prefix) !== XSD) unsupportedXml(`type ${type}`);
  switch (names.at(-1)) {
    case "string":
      return () => true;
    case "boolean":
      return (value) => /^(true|false|0|1)$/.test(value.trim());
    case "decimal":
      return (value) => /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(value.trim());
    case "integer":
      return (value) => /^[+-]?\d+$/.test(value.trim());
    case "int":
      return (value) => /^[+-]?\d+$/.test(value.trim()) && Number(value) >= -2147483648 && Number(value) <= 2147483647;
    default:
      return unsupportedXml(`type ${type}`);
  }
}

interface Rule {
  name: string;
  min: number;
  max: number;
  validate(instance: Element): boolean;
}

function occurs(node: Element, name: string, fallback: number): number {
  const value = node.getAttribute(name);
  if (name === "maxOccurs" && value === "unbounded") return Infinity;
  if (value === null) return fallback;
  if (!/^\d{1,5}$/.test(value)) invalid();
  return Number(value);
}

function directText(node: Element): string {
  return Array.from(node.childNodes)
    .filter((child) => [3, 4].includes(child.nodeType))
    .map((child) => child.nodeValue)
    .join("");
}

function rule(node: Element, depth: number): Rule {
  if (depth > 32) invalid();
  if (node.localName !== "element") unsupportedXml(node.tagName);
  fields(node, depth === 0 ? ["name", "type"] : ["name", "type", "minOccurs", "maxOccurs"]);
  const name = xmlName(node.getAttribute("name") ?? "");
  const min = occurs(node, "minOccurs", 1);
  const max = occurs(node, "maxOccurs", 1);
  if (max < min) invalid();
  const type = node.getAttribute("type");
  const children = Array.from(node.children);
  let check: Rule["validate"];
  if (type && !children.length) {
    const tester = valueCheck(node, type);
    check = (element) =>
      Array.from(element.attributes).every((attr) => attr.namespaceURI === XMLNS) &&
      !element.childElementCount &&
      tester(element.textContent ?? "");
  } else if (!type && children.length === 1 && children[0].localName === "complexType") {
    check = complex(children[0], depth);
  } else {
    return unsupportedXml(children[0]?.tagName ?? node.tagName);
  }
  return { name, min, max, validate: (instance) => instance.namespaceURI === null && instance.localName === name && check(instance) };
}

function complex(node: Element, depth: number): Rule["validate"] {
  fields(node, ["mixed"]);
  const mixed = node.getAttribute("mixed") ?? "false";
  if (!["false", "true", "0", "1"].includes(mixed)) invalid();
  const shape = Array.from(node.children);
  const attributes = new Map<string, { required: boolean; test: (value: string) => boolean }>();
  const group = shape[0]?.localName === "sequence" || shape[0]?.localName === "choice" ? shape.shift() : undefined;
  for (const attr of shape) {
    if (attr.localName !== "attribute") unsupportedXml(attr.tagName);
    if (attr.firstElementChild) unsupportedXml(attr.firstElementChild.tagName);
    fields(attr, ["name", "type", "use"]);
    const name = xmlName(attr.getAttribute("name") ?? "");
    const use = attr.getAttribute("use") ?? "optional";
    if (attributes.has(name)) invalid();
    if (!["required", "optional"].includes(use)) unsupportedXml(`use="${use}"`);
    attributes.set(name, { required: use === "required", test: valueCheck(attr, attr.getAttribute("type") ?? "") });
  }

  let checkChildren: (nodes: Element[]) => boolean = (nodes) => nodes.length === 0;
  if (group) {
    fields(group, group.localName === "choice" ? ["minOccurs", "maxOccurs"] : []);
    const rules = Array.from(group.children, (child) => rule(child, depth + 1));
    if (!rules.length || new Set(rules.map((rule) => rule.name)).size !== rules.length) invalid();
    if (group.localName === "choice") {
      const min = occurs(group, "minOccurs", 1);
      const max = occurs(group, "maxOccurs", 1);
      if (min > max) invalid();
      if (rules.some((rule) => rule.min !== 1 || rule.max !== 1)) unsupportedXml("choice branch occurrence");
      const byName = new Map(rules.map((rule) => [rule.name, rule]));
      checkChildren = (nodes) =>
        nodes.length >= min && nodes.length <= max && nodes.every((child) => byName.get(child.localName)?.validate(child) === true);
    } else {
      checkChildren = (nodes) => {
        let index = 0;
        for (const entry of rules) {
          let count = 0;
          while (index < nodes.length && nodes[index].localName === entry.name && count < entry.max) {
            if (!entry.validate(nodes[index])) return false;
            count++;
            index++;
          }
          if (count < entry.min) return false;
        }
        return index === nodes.length;
      };
    }
  }
  return (instance) => {
    if ((mixed === "false" || mixed === "0") && directText(instance).trim()) return false;
    for (const attr of Array.from(instance.attributes)) {
      if (attr.namespaceURI === XMLNS) continue;
      if (attr.namespaceURI || !attributes.has(attr.name)) return false;
    }
    for (const [name, attr] of attributes) {
      const value = instance.getAttribute(name);
      if ((value === null && attr.required) || (value !== null && !attr.test(value))) return false;
    }
    return checkChildren(Array.from(instance.children));
  };
}

export const xsdValidatorTools = {
  "xml-schema-xsd-validator": fromText(
    (source, options) => {
      const schema = parseXml(options.str("schema", null, true, null, 50_000)!).documentElement;
      const instance = parseXml(source).documentElement;
      if (schema.localName !== "schema") invalid();
      fields(schema, []);
      const rules = Array.from(schema.children, (child) => rule(child, 0));
      if (!rules.length || new Set(rules.map((entry) => entry.name)).size !== rules.length) invalid();
      return { valid: rules.find((entry) => entry.name === instance.localName)?.validate(instance) === true, root: instance.tagName };
    },
    [{ name: "schema", type: "textarea", required: true }],
  ),
} satisfies Record<string, XmlTool>;
