/* XML serialization with optional indentation and attribute ordering. */
import { declaration } from "./parse";

const XML = "http://www.w3.org/XML/1998/namespace";

export interface PrintOptions {
  indent?: number;
  sortAttributes?: boolean;
  preserveCdata?: boolean;
  stripLayout?: boolean;
  source?: string;
}

/** Escapes text for an XML character-data context. */
export function escapeXml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\r", "&#13;");
}

/** Escapes text for a double-quoted XML attribute. */
export function escapeAttribute(value: string): string {
  return escapeXml(value).replaceAll('"', "&quot;").replaceAll("\t", "&#9;").replaceAll("\n", "&#10;");
}

/** Formats elements without altering mixed content or xml:space preserve subtrees. */
export function printXml(document: Document, options: PrintOptions = {}): string {
  const serializer = new XMLSerializer();
  const unit = " ".repeat(options.indent ?? 0);
  function render(node: Node, depth: number, preserveSpace: boolean): string {
    if (node.nodeType === 3 || (node.nodeType === 4 && options.preserveCdata === false)) return escapeXml(node.nodeValue ?? "");
    if (node.nodeType !== 1) return serializer.serializeToString(node);
    const element = node as Element;
    const space = element.getAttributeNS(XML, "space");
    const preserve = space === "preserve" || (preserveSpace && space !== "default");
    const attrs = Array.from(element.attributes);
    if (options.sortAttributes) attrs.sort((a, b) => (a.name < b.name ? -1 : Number(a.name > b.name)));
    const start = `<${element.tagName}${attrs.map((attr) => ` ${attr.name}="${escapeAttribute(attr.value)}"`).join("")}`;
    const children = Array.from(node.childNodes);
    const structural =
      !preserve &&
      children.some((child) => child.nodeType === 1) &&
      children.every((child) => child.nodeType !== 4 && (child.nodeType !== 3 || /^[\t\n\r ]*$/.test(child.nodeValue ?? "")));
    const retained = structural && options.stripLayout ? children.filter((child) => child.nodeType !== 3) : children;
    if (!retained.length) return `${start}/>`;
    const inner = retained.map((child) => render(child, depth + 1, preserve));
    const layout = structural && unit && retained.every((child) => child.nodeType !== 3);
    const body = layout ? `\n${inner.map((part) => unit.repeat(depth + 1) + part).join("\n")}\n${unit.repeat(depth)}` : inner.join("");
    return `${start}>${body}</${element.tagName}>`;
  }
  const header = options.source?.match(declaration)?.[1];
  const parts = Array.from(document.childNodes, (node) => render(node, 0, false));
  if (header) parts.unshift(header);
  return parts.join(unit ? "\n" : "");
}
