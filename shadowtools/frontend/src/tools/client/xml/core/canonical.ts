/* Inclusive Canonical XML 1.0 serialization of a complete DTD-free document. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
const escapedText = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\r", "&#xD;");
const escapedAttribute = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;")
    .replaceAll("\t", "&#x9;")
    .replaceAll("\n", "&#xA;")
    .replaceAll("\r", "&#xD;");

const XMLNS = "http://www.w3.org/2000/xmlns/";
const ordered = (left: string, right: string): number => {
  const a = Array.from(left, (char) => char.codePointAt(0)!);
  const b = Array.from(right, (char) => char.codePointAt(0)!);
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
};

/** Canonicalizes a whole document, optionally preserving comments. */
export function canonicalXml(doc: Document, comments: boolean): string {
  function render(node: Node, scope: ReadonlyMap<string, string>): string {
    if (node.nodeType === 3 || node.nodeType === 4) return escapedText(node.nodeValue ?? "");
    if (node.nodeType === 8) return comments ? `<!--${node.nodeValue}-->` : "";
    if (node.nodeType === 7) return `<?${node.nodeName}${node.nodeValue ? ` ${node.nodeValue}` : ""}?>`;
    const element = node as Element;
    const next = new Map(scope);
    const namespaces: [string, string][] = [];
    const attributes: Attr[] = [];
    for (const attr of Array.from(element.attributes)) {
      if (attr.namespaceURI !== XMLNS) {
        attributes.push(attr);
        continue;
      }
      const prefix = attr.name === "xmlns" ? "" : attr.localName;
      if (prefix === "xml" || next.get(prefix) === attr.value) continue;
      if (attr.value && !/^[A-Za-z][A-Za-z0-9+.-]*:/.test(attr.value)) {
        throw new ClientToolError("INVALID_NAMESPACE", runtimeT("xmlTools.errors.relativeNamespace"));
      }
      next.set(prefix, attr.value);
      namespaces.push([prefix, attr.value]);
    }
    const bindings = namespaces
      .sort(([a], [b]) => ordered(a, b))
      .map(([prefix, uri]) => ` xmlns${prefix ? `:${prefix}` : ""}="${escapedAttribute(uri)}"`);
    const attrs = attributes
      .sort((a, b) => ordered(a.namespaceURI ?? "", b.namespaceURI ?? "") || ordered(a.localName, b.localName))
      .map((attr) => ` ${attr.name}="${escapedAttribute(attr.value)}"`);
    const children = Array.from(element.childNodes, (child) => render(child, next));
    return `<${element.tagName}${bindings.join("")}${attrs.join("")}>${children.join("")}</${element.tagName}>`;
  }
  const scope = new Map([["", ""]]);
  let passedRoot = false;
  return Array.from(doc.childNodes, (node) => {
    const result = render(node, scope);
    if (!result) return "";
    if (node.nodeType === 1) {
      passedRoot = true;
      return result;
    }
    return passedRoot ? "\n" + result : result + "\n";
  }).join("");
}
