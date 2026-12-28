/* Local WSDL 1.1 and 2.0 structural inspection and SOAP request skeletons. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { parseXml } from "../core/parse";
import { xmlName } from "../core/names";
import { escapeAttribute } from "../core/serialize";
import { fromText, xmlText, type XmlTool } from "./spec";

const W11 = "http://schemas.xmlsoap.org/wsdl/";
const W20 = "http://www.w3.org/ns/wsdl";
const SOAP = "http://schemas.xmlsoap.org/wsdl/soap/";
const XSD = "http://www.w3.org/2001/XMLSchema";

function invalid(): never {
  throw new ClientToolError("INVALID_WSDL", runtimeT("xmlTools.errors.structure"));
}

function named(parent: Element, names: string[]): Element[] {
  return Array.from(parent.children).filter((element) => element.namespaceURI === parent.namespaceURI && names.includes(element.localName));
}

function wsdl(source: string) {
  const root = parseXml(source).documentElement;
  const version =
    root.namespaceURI === W11 && root.localName === "definitions"
      ? "1.1"
      : root.namespaceURI === W20 && root.localName === "description"
        ? "2.0"
        : null;
  if (!version) invalid();
  const allowed =
    version === "1.1"
      ? ["documentation", "import", "types", "message", "portType", "binding", "service"]
      : ["documentation", "import", "include", "types", "interface", "binding", "service"];
  const target = root.getAttribute("targetNamespace");
  if (version === "2.0" && (!target || !/^[A-Za-z][A-Za-z0-9+.-]*:/.test(target))) invalid();
  for (const component of Array.from(root.children)) {
    if (component.namespaceURI !== root.namespaceURI) continue;
    if (!allowed.includes(component.localName)) invalid();
    if (["message", "portType", "interface", "binding", "service"].includes(component.localName)) {
      xmlName(component.getAttribute("name") ?? "");
    }
  }
  return { root, version, target };
}

function resolve(element: Element, value: string) {
  const name = xmlName(value, true);
  const parts = name.split(":");
  const namespace = element.lookupNamespaceURI(parts.length === 2 ? parts[0] : null);
  if (parts.length === 2 && !namespace) invalid();
  return { namespace, localName: parts.at(-1)! };
}

export const wsdlTools = {
  "wsdl-generator": fromText(
    (source, opts) => {
      const target = source.trim();
      if (!/^[A-Za-z][A-Za-z0-9+.-]*:[^\s]+$/.test(target)) invalid();
      const operation = xmlName(opts.str("operation", "GetOrder")!);
      const name = xmlName(opts.str("service", "Orders")!);
      let url: URL;
      try {
        url = new URL(opts.str("endpoint", "https://example.com/soap")!);
      } catch {
        invalid();
      }
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.hash) invalid();
      const ns = escapeAttribute(target);
      const result = [
        `<definitions xmlns="${W11}" xmlns:tns="${ns}" xmlns:soap="${SOAP}" xmlns:xs="${XSD}" targetNamespace="${ns}" name="${name}">`,
        `  <types><xs:schema targetNamespace="${ns}"><xs:element name="${operation}" type="xs:string"/><xs:element name="${operation}Response" type="xs:string"/></xs:schema></types>`,
        `  <message name="${operation}Request"><part name="parameters" element="tns:${operation}"/></message>`,
        `  <message name="${operation}Response"><part name="parameters" element="tns:${operation}Response"/></message>`,
        `  <portType name="${name}PortType"><operation name="${operation}"><input message="tns:${operation}Request"/><output message="tns:${operation}Response"/></operation></portType>`,
        `  <binding name="${name}Binding" type="tns:${name}PortType"><soap:binding style="document" transport="http://schemas.xmlsoap.org/soap/http"/><operation name="${operation}"><soap:operation soapAction="${ns}#${operation}"/><input><soap:body use="literal"/></input><output><soap:body use="literal"/></output></operation></binding>`,
        `  <service name="${name}"><port name="${name}Port" binding="tns:${name}Binding"><soap:address location="${escapeAttribute(url.href)}"/></port></service>`,
        "</definitions>",
      ].join("\n");
      wsdl(result);
      return xmlText(result);
    },
    [
      { name: "operation", type: "text", default: "GetOrder" },
      { name: "service", type: "text", default: "Orders" },
      { name: "endpoint", type: "text", default: "https://example.com/soap" },
    ],
  ),
  "wsdl-validator": fromText((source) => {
    const { root, version, target } = wsdl(source);
    const components = named(root, ["message", "portType", "interface", "binding", "service"]);
    const seen = new Set<string>();
    for (const component of components) {
      const code = `${component.localName}:${component.getAttribute("name")}`;
      if (seen.has(code)) invalid();
      seen.add(code);
      for (const operation of named(component, ["operation"])) {
        const operationName = operation.getAttribute("name") ?? operation.getAttribute("ref") ?? "";
        xmlName(operationName, operation.hasAttribute("ref"));
      }
    }
    return { valid: true, version, targetNamespace: target, components: components.length };
  }),
  "wsdl-to-soap-request": fromText(
    (source, opts) => {
      const { root, version, target } = wsdl(source);
      const operationName = opts.str("operation", null, true);
      const operation = named(root, [version === "1.1" ? "portType" : "interface"])
        .flatMap((component) => named(component, ["operation"]))
        .find((component) => component.getAttribute("name") === operationName);
      const input = operation && named(operation, ["input"])[0];
      if (!input) invalid();
      let payload;
      if (version === "1.1") {
        const messageName = resolve(input, input.getAttribute("message") ?? "");
        const message = named(root, ["message"]).find((item) => item.getAttribute("name") === messageName.localName);
        const parts = message ? named(message, ["part"]) : [];
        if (messageName.namespace !== target || parts.length !== 1 || !parts[0].hasAttribute("element")) invalid();
        payload = resolve(parts[0], parts[0].getAttribute("element")!);
      } else {
        payload = resolve(input, input.getAttribute("element") ?? "");
      }
      const envelope = version === "1.1" ? "http://schemas.xmlsoap.org/soap/envelope/" : "http://www.w3.org/2003/05/soap-envelope";
      const element = payload.namespace
        ? `<m:${payload.localName} xmlns:m="${escapeAttribute(payload.namespace)}"/>`
        : `<${payload.localName}/>`;
      return xmlText(`<s:Envelope xmlns:s="${envelope}"><s:Body>${element}</s:Body></s:Envelope>`);
    },
    [{ name: "operation", type: "text", required: true }],
  ),
} satisfies Record<string, XmlTool>;
