/* XML-RPC request serialization and local response decoding. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { parseXml } from "../core/parse";
import { escapeXml } from "../core/serialize";
import { fromText, xmlText, type XmlTool } from "./spec";

function invalid(): never {
  throw new ClientToolError("INVALID_XML_RPC", runtimeT("xmlTools.errors.structure"));
}

function toValue(value: unknown, depth: number): string {
  if (depth >= 28 || value === null) invalid();
  if (typeof value === "string") return `<string>${escapeXml(value)}</string>`;
  if (typeof value === "boolean") return `<boolean>${Number(value)}</boolean>`;
  if (typeof value === "number" && Number.isFinite(value)) {
    if (Number.isInteger(value) && value >= -2147483648 && value <= 2147483647) return `<int>${value}</int>`;
    const expanded = value.toLocaleString("en-US", { useGrouping: false, maximumSignificantDigits: 17 });
    return `<double>${expanded}</double>`;
  }
  if (Array.isArray(value))
    return `<array><data>${value.map((item) => `<value>${toValue(item, depth + 1)}</value>`).join("")}</data></array>`;
  if (typeof value !== "object") invalid();
  return `<struct>${Object.entries(value)
    .map(([name, member]) => `<member><name>${escapeXml(name)}</name><value>${toValue(member, depth + 1)}</value></member>`)
    .join("")}</struct>`;
}

function only(parent: Element, name: string): Element {
  const node = parent.firstElementChild;
  if (!node || parent.childElementCount !== 1 || node.namespaceURI || node.localName !== name) invalid();
  return node;
}

function readValue(node: Element): unknown {
  if (node.namespaceURI || node.localName !== "value" || node.childElementCount > 1) invalid();
  const typed = node.firstElementChild;
  if (!typed) return node.textContent ?? "";
  if (typed.namespaceURI) invalid();
  const text = typed.textContent ?? "";
  switch (typed.localName) {
    case "array":
      return Array.from(only(typed, "data").children, readValue);
    case "struct": {
      const entries = new Map<string, unknown>();
      for (const member of Array.from(typed.children)) {
        const [name, value] = Array.from(member.children);
        if (
          member.namespaceURI ||
          member.localName !== "member" ||
          member.childElementCount !== 2 ||
          name.namespaceURI ||
          name.localName !== "name" ||
          name.childElementCount ||
          entries.has(name.textContent ?? "")
        )
          invalid();
        entries.set(name.textContent ?? "", readValue(value));
      }
      return Object.fromEntries(entries);
    }
  }
  if (typed.childElementCount) invalid();
  switch (typed.localName) {
    case "string":
      return text;
    case "boolean":
      if (!["0", "1"].includes(text)) invalid();
      return text === "1";
    case "int":
    case "i4": {
      const n = Number(text);
      if (!/^[+-]?\d+$/.test(text) || n < -2147483648 || n > 2147483647) invalid();
      return n;
    }
    case "double":
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) || !Number.isFinite(Number(text))) invalid();
      return Number(text);
    case "dateTime.iso8601":
      if (!/^\d{8}T\d\d:\d\d:\d\d$/.test(text)) invalid();
      return { dateTime: text };
    case "base64": {
      const base64 = text.replace(/[\r\n\t ]/g, "");
      try {
        atob(base64);
      } catch {
        invalid();
      }
      return { base64 };
    }
    default:
      return invalid();
  }
}

export const rpcTools = {
  "xml-rpc-request-generator": fromText(
    (source, opts) => {
      const method = opts.str("method", null, true)!;
      if (!/^[A-Za-z0-9_.:/]+$/.test(method)) invalid();
      let args: unknown;
      try {
        args = JSON.parse(source);
      } catch {
        invalid();
      }
      if (!Array.isArray(args)) invalid();
      const result = `<?xml version="1.0"?><methodCall><methodName>${method}</methodName><params>${args
        .map((value) => `<param><value>${toValue(value, 0)}</value></param>`)
        .join("")}</params></methodCall>`;
      parseXml(result);
      return xmlText(result);
    },
    [{ name: "method", type: "text", required: true }],
  ),
  "xml-rpc-response-parser": fromText((source) => {
    const root = parseXml(source).documentElement;
    if (root.namespaceURI || root.localName !== "methodResponse") invalid();
    const fault = root.firstElementChild?.localName === "fault";
    const container = only(root, fault ? "fault" : "params");
    const node = only(fault ? container : only(container, "param"), "value");
    const value = readValue(node);
    if (
      fault &&
      (!value ||
        typeof value !== "object" ||
        !("faultCode" in value) ||
        typeof value.faultCode !== "number" ||
        !("faultString" in value) ||
        typeof value.faultString !== "string")
    )
      invalid();
    return { fault, value };
  }),
} satisfies Record<string, XmlTool>;
