/* Bounded XML parsing with a lexical gate before the browser parser. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";

export const MAX_XML_LENGTH = 200_000;
export const MAX_XML_DEPTH = 64;
const MAX_MARKUP = 12_000;

export const declaration = /^\uFEFF?(<\?xml[\t\n\r ][^?]*\?>)/;
const tag = /<\/?(?:[^<>"']|"[^"]*"|'[^']*')*>/y;

function problem(source: string, offset: number, key: string): never {
  const lines = source.slice(0, offset).split(/\r\n?|\n/);
  throw new ClientToolError("INVALID_XML", runtimeT(key, { line: lines.length, column: lines.at(-1)!.length + 1 }));
}

/** Rejects DTDs and measures markup without interpreting comments, CDATA or attributes. */
export function checkXmlBudget(source: string): void {
  if (source.length > MAX_XML_LENGTH) throw new ClientToolError("XML_LIMIT", runtimeT("xmlTools.errors.limit"));
  let depth = 0;
  let count = 0;
  let index = source.indexOf("<");
  while (index !== -1) {
    if (++count > MAX_MARKUP) problem(source, index, "xmlTools.errors.markup");
    const endMarker = source.startsWith("<!--", index)
      ? "-->"
      : source.startsWith("<![CDATA[", index)
        ? "]]>"
        : source.startsWith("<?", index)
          ? "?>"
          : null;
    let end: number;
    if (endMarker) {
      end = source.indexOf(endMarker, index + (endMarker === "-->" ? 4 : endMarker === "]]>" ? 9 : 2));
      if (end === -1) problem(source, index, "xmlTools.errors.syntax");
      end += endMarker.length;
    } else {
      if (source.startsWith("<!", index)) problem(source, index, "xmlTools.errors.declarations");
      tag.lastIndex = index;
      const token = tag.exec(source)?.[0];
      if (!token) problem(source, index, "xmlTools.errors.syntax");
      if (token.startsWith("</")) depth--;
      else if (!token.endsWith("/>")) depth++;
      if (depth > MAX_XML_DEPTH) problem(source, index, "xmlTools.errors.depth");
      if (depth < 0) problem(source, index, "xmlTools.errors.syntax");
      end = tag.lastIndex;
    }
    index = source.indexOf("<", end);
  }
}

/** Builds an inert, namespace-aware XML DOM. */
export function parseXml(source: string): Document {
  checkXmlBudget(source);
  const doc = new DOMParser().parseFromString(source.replace(/^\uFEFF/, ""), "application/xml");
  const root = doc.documentElement;
  const parserNamespace = "http://www.mozilla.org/newlayout/xml/parsererror.xml";
  const error =
    root?.namespaceURI === parserNamespace
      ? root
      : root?.localName === "html" && root.namespaceURI === "http://www.w3.org/1999/xhtml"
        ? doc.getElementsByTagNameNS(parserNamespace, "parsererror")[0]
        : null;
  if (!root || error) {
    const message = error?.textContent ?? "";
    const location = message.match(/line\s+(\d+)[,\s]+(?:at\s+)?column\s+(\d+)/i) ?? message.match(/^(\d+):(\d+):/);
    throw new ClientToolError(
      "INVALID_XML",
      location ? runtimeT("xmlTools.errors.syntax", { line: location[1], column: location[2] }) : runtimeT("xmlTools.errors.invalid"),
    );
  }
  return doc;
}

/** Returns element children in document order. */
export const elements = (doc: Document | Element): Element[] => Array.from(doc.getElementsByTagName("*"));
