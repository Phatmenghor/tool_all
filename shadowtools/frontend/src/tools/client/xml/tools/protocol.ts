/* Local structural checks and generators for XML integration formats. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { elements, parseXml } from "../core/parse";
import { xmlName } from "../core/names";
import { escapeXml, printXml } from "../core/serialize";
import { fromText, xmlText, type XmlTool } from "./spec";

const SOAP_11 = "http://schemas.xmlsoap.org/soap/envelope/";
const SOAP_12 = "http://www.w3.org/2003/05/soap-envelope";
const SITEMAP = "http://www.sitemaps.org/schemas/sitemap/0.9";
const SVG = "http://www.w3.org/2000/svg";

function invalid(): never {
  throw new ClientToolError("INVALID_XML_STRUCTURE", runtimeT("xmlTools.errors.structure"));
}

function soapBody(doc: Document): Element {
  const root = doc.documentElement;
  const namespace = root.namespaceURI;
  if (root.localName !== "Envelope" || (namespace !== SOAP_11 && namespace !== SOAP_12)) invalid();
  const children = Array.from(root.children);
  const body = children.at(-1);
  if (!body || body.localName !== "Body" || body.namespaceURI !== namespace || children.length > 2) invalid();
  if (children.length === 2 && (children[0].localName !== "Header" || children[0].namespaceURI !== namespace)) invalid();
  const faults = Array.from(body.children).filter((child) => child.localName === "Fault" && child.namespaceURI === namespace);
  if (faults.length && body.childElementCount !== 1) invalid();
  return body;
}

function faultReport(source: string) {
  const doc = parseXml(source);
  const body = soapBody(doc);
  const version = body.namespaceURI === SOAP_12 ? "1.2" : "1.1";
  const fault = body.firstElementChild;
  if (fault?.localName !== "Fault" || fault.namespaceURI !== body.namespaceURI) return { version, fault: false };
  const fields = Array.from(fault.children, (child) => ({ name: child.localName, value: child.textContent }));
  return { version, fault: true, fields };
}

function httpUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    invalid();
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.hash) invalid();
  return url;
}

function sitemapUrls(urls: string[]): URL[] {
  if (!urls.length || urls.length > 50_000 || urls.some((url) => url.length >= 2048)) invalid();
  const locations = urls.map(httpUrl);
  if (locations.some((url) => url.origin !== locations[0].origin)) invalid();
  return locations;
}

const soapEnvelope = fromText(
  (source, opts) => {
    const doc = parseXml(source);
    const version = opts.choice("soapVersion", ["1.1", "1.2"], "1.2");
    const payload = new XMLSerializer().serializeToString(doc.documentElement);
    return xmlText(`<s:Envelope xmlns:s="${version === "1.1" ? SOAP_11 : SOAP_12}"><s:Body>${payload}</s:Body></s:Envelope>`);
  },
  [{ name: "soapVersion", type: "text", default: "1.2" }],
);

const shellArg = (value: string) => "'" + value.replaceAll("'", `'"'"'`) + "'";

export const generationTools = {
  "xml-generator": fromText(
    (source, opts) => {
      const root = xmlName(opts.str("root", "root")!);
      const child = xmlName(opts.str("element", "item")!);
      const text = source
        .split(/\r?\n/)
        .map((line) => `  <${child}>${escapeXml(line)}</${child}>`)
        .join("\n");
      const result = `<${root}>\n${text}\n</${root}>`;
      parseXml(result);
      return xmlText(result);
    },
    [
      { name: "root", type: "text", default: "root" },
      { name: "element", type: "text", default: "item" },
    ],
  ),
  "xml-sitemap-generator": fromText((source) => {
    const urls = sitemapUrls(
      source
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    );
    return xmlText(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${SITEMAP}">\n${urls.map((url) => `  <url><loc>${escapeXml(url.href)}</loc></url>`).join("\n")}\n</urlset>`,
    );
  }),
  "soap-request-generator": soapEnvelope,
  "soap-response-generator": soapEnvelope,
} satisfies Record<string, XmlTool>;

export const integrationTools = {
  "soap-api-tester": fromText(
    (source, opts) => {
      const pasted = opts.str("response", "");
      if (pasted) return faultReport(pasted);
      const report = faultReport(source);
      const endpoint = httpUrl(opts.str("endpoint", null, true)!).href;
      const contentType = report.version === "1.2" ? "application/soap+xml; charset=utf-8" : "text/xml; charset=utf-8";
      const command = `curl --request POST --header ${shellArg(`Content-Type: ${contentType}`)} --data-binary ${shellArg(source)} -- ${shellArg(endpoint)}`;
      return { ...report, command, note: runtimeT("xmlTools.soapCors") };
    },
    [
      { name: "endpoint", type: "text", default: "https://example.com/soap" },
      { name: "response", type: "textarea" },
    ],
  ),
  "soap-xml-formatter": fromText((source) => {
    const doc = parseXml(source);
    soapBody(doc);
    return xmlText(printXml(doc, { source, indent: 2 }));
  }),
  "soap-fault-analyzer": fromText(faultReport),
  "wsdl-viewer": fromText((source) => {
    const doc = parseXml(source);
    const root = doc.documentElement;
    const ns = root.namespaceURI;
    const version =
      ns === "http://schemas.xmlsoap.org/wsdl/" && root.localName === "definitions"
        ? "1.1"
        : ns === "http://www.w3.org/ns/wsdl" && root.localName === "description"
          ? "2.0"
          : null;
    if (!version) invalid();
    const components = elements(doc)
      .filter((element) => element.namespaceURI === ns && element.hasAttribute("name"))
      .map((element) => ({ kind: element.localName, name: element.getAttribute("name") }));
    return { version, targetNamespace: root.getAttribute("targetNamespace"), components };
  }),
  "xml-sitemap-validator": fromText((source) => {
    const root = parseXml(source).documentElement;
    const entryName = root.localName === "sitemapindex" ? "sitemap" : "url";
    if (root.namespaceURI !== SITEMAP || !["sitemapindex", "urlset"].includes(root.localName)) invalid();
    const locations = Array.from(root.children).map((child) => {
      if (child.namespaceURI !== SITEMAP || child.localName !== entryName) invalid();
      const fields = Array.from(child.children).filter((field) => field.namespaceURI === SITEMAP);
      const loc = fields.filter((field) => field.localName === "loc");
      if (loc.length !== 1 || loc[0].childElementCount) invalid();
      const seen = new Set<string>();
      for (const field of fields) {
        if (seen.has(field.localName) || field.childElementCount) invalid();
        seen.add(field.localName);
        const value = field.textContent ?? "";
        switch (field.localName) {
          case "loc":
            break;
          case "lastmod": {
            const date = value.slice(0, 10);
            if (
              !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d))?$/.test(value) ||
              !Number.isFinite(Date.parse(value)) ||
              new Date(date).toISOString().slice(0, 10) !== date
            )
              invalid();
            break;
          }
          case "changefreq":
            if (entryName !== "url" || !["always", "hourly", "daily", "weekly", "monthly", "yearly", "never"].includes(value)) invalid();
            break;
          case "priority":
            if (entryName !== "url" || !/^\d+(?:\.\d+)?$/.test(value) || Number(value) > 1) invalid();
            break;
          default:
            invalid();
        }
      }
      return loc[0].textContent ?? "";
    });
    return { valid: true, type: root.localName, entries: sitemapUrls(locations).length };
  }),
  "svg-xml-validator": fromText((source) => {
    const root = parseXml(source).documentElement;
    if (root.namespaceURI !== SVG || root.localName !== "svg") invalid();
    const viewBox = root.getAttribute("viewBox");
    if (viewBox !== null) {
      const values = viewBox.trim().split(/[\t\r\n ]*,[\t\r\n ]*|[\t\r\n ]+/);
      if (
        values.length !== 4 ||
        values.some((value) => !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value))) ||
        values.slice(2).some((value) => Number(value) < 0)
      )
        invalid();
    }
    return { valid: true, elements: root.getElementsByTagName("*").length + 1, viewBox };
  }),
} satisfies Record<string, XmlTool>;
