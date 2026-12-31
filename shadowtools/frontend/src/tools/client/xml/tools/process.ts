/* XML comparison and document processing. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError, TextOut } from "../../shared/report";
import { elements, parseXml } from "../core/parse";
import { canonicalXml } from "../core/canonical";
import { escapeXml, printXml } from "../core/serialize";
import { fromText, second, xmlText, type XmlTool } from "./spec";

const serializer = () => new XMLSerializer();

function semantic(node: Node): unknown {
  if (node.nodeType !== 1)
    return [node.nodeType === 4 ? 3 : node.nodeType, node.nodeName === "#cdata-section" ? "#text" : node.nodeName, node.nodeValue];
  const element = node as Element;
  const attrs = Array.from(element.attributes)
    .filter((attr) => attr.namespaceURI !== "http://www.w3.org/2000/xmlns/")
    .map((attr) => JSON.stringify([attr.namespaceURI, attr.localName, attr.value]))
    .sort();
  const children = Array.from(node.childNodes).filter((child) => child.nodeType !== 8);
  const values: unknown[][] = [];
  for (const child of children) {
    const last = values.at(-1);
    if ([3, 4].includes(child.nodeType) && last?.[0] === 3) last[2] = String(last[2]) + child.nodeValue;
    else values.push(semantic(child) as unknown[]);
  }
  return [1, element.namespaceURI, element.localName, attrs, values];
}

const other = (value: string | null) => value ?? "";

export const processTools = {
  "xml-canonicalization": fromText(
    (source, opts) => xmlText(canonicalXml(parseXml(source), opts.bool("comments"))),
    [{ name: "comments", type: "boolean", default: false }],
  ),
  "xml-diff-checker": fromText(
    (source, opts) => {
      const before = printXml(parseXml(source), { source, indent: 2 });
      const right = other(opts.str("other", null, true));
      const after = printXml(parseXml(right), { source: right, indent: 2 });
      const leftLines = before.split("\n");
      const rightLines = after.split("\n");
      const changes = Array.from({ length: Math.max(leftLines.length, rightLines.length) }, (_, line) =>
        leftLines[line] === rightLines[line] ? null : { line: line + 1, before: leftLines[line] ?? null, after: rightLines[line] ?? null },
      ).filter(Boolean);
      return new TextOut(after, "result.xml", "application/xml", { changes, before });
    },
    [second],
  ),
  "xml-semantic-comparison": fromText(
    (source, opts) => {
      const left = parseXml(source).documentElement;
      const right = parseXml(other(opts.str("other", null, true))).documentElement;
      return { equivalent: JSON.stringify(semantic(left)) === JSON.stringify(semantic(right)) };
    },
    [second],
  ),
  "xml-merge": fromText(
    (source, opts) => {
      const left = parseXml(source);
      const right = parseXml(other(opts.str("other", null, true)));
      const serialize = serializer();
      return xmlText(
        `<merged>${serialize.serializeToString(left.documentElement)}${serialize.serializeToString(right.documentElement)}</merged>`,
      );
    },
    [second],
  ),
  "xml-splitter": fromText((source) => {
    const serialize = serializer();
    return { documents: Array.from(parseXml(source).documentElement.children, (child) => serialize.serializeToString(child)) };
  }),
  "xml-flattener": fromText((source) => {
    const root = parseXml(source).documentElement;
    const rows: { path: string; value: string }[] = [];
    function visit(element: Element, path: string) {
      for (const attr of Array.from(element.attributes)) rows.push({ path: `${path}/@${attr.name}`, value: attr.value });
      const counts = new Map<string, number>();
      let textIndex = 0;
      for (const child of Array.from(element.childNodes)) {
        if (child.nodeType === 1) {
          const name = (child as Element).tagName;
          const index = (counts.get(name) ?? 0) + 1;
          counts.set(name, index);
          visit(child as Element, `${path}/${name}[${index}]`);
        } else if (child.nodeType === 3 || child.nodeType === 4) {
          rows.push({ path: `${path}/text()[${++textIndex}]`, value: child.nodeValue ?? "" });
        }
      }
    }
    visit(root, `/${root.tagName}[1]`);
    return { rows };
  }),
  "xml-duplicate-remover": fromText((source) => {
    const doc = parseXml(source);
    for (const parent of elements(doc).reverse()) {
      const found = new Set<string>();
      for (const child of Array.from(parent.children)) {
        const key = JSON.stringify(semantic(child));
        if (found.has(key)) child.remove();
        else found.add(key);
      }
    }
    return xmlText(printXml(doc, { source }));
  }),
  "xml-escape": fromText((source) => new TextOut(escapeXml(source), "escaped.txt")),
  "xml-unescape": fromText((source) => {
    if (source.includes("<")) throw new ClientToolError("INVALID_XML", runtimeT("xmlTools.errors.characterData"));
    const doc = parseXml(`<text>${source}</text>`);
    return new TextOut(doc.documentElement.textContent ?? "", "unescaped.txt");
  }),
  "xml-cdata-generator": fromText((source) => {
    const text = `<![CDATA[${source.replaceAll("]]>", "]]]]><![CDATA[>")}]]>`;
    if ((parseXml(`<text>${text}</text>`).documentElement.textContent ?? "") !== source) {
      throw new ClientToolError("INVALID_XML", runtimeT("xmlTools.errors.characterData"));
    }
    return xmlText(text);
  }),
  "xml-cdata-extractor": fromText((source) => {
    const doc = parseXml(source);
    const walker = doc.createTreeWalker(doc, 8);
    const sections: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) sections.push(node.nodeValue ?? "");
    return { sections };
  }),
} satisfies Record<string, XmlTool>;
