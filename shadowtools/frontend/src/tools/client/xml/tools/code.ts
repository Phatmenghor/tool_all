/* Generates starter models using the existing language renderers. */
import { runtimeT } from "@/i18n/runtime";
import { Opts } from "../../shared/opts";
import { ClientToolError, TextOut } from "../../shared/report";
import type { J } from "../../json/core";
import { parseXml } from "../core/parse";
import { fromText, type XmlTool } from "./spec";

function infer(element: Element): J {
  const properties = new Map<string, J>();
  for (const attr of Array.from(element.attributes)) {
    if (attr.namespaceURI !== "http://www.w3.org/2000/xmlns/") properties.set(`@${attr.name}`, attr.value);
  }
  const children = new Map<string, J[]>();
  for (const child of Array.from(element.children)) {
    const entries = children.get(child.tagName) ?? [];
    entries.push(infer(child));
    children.set(child.tagName, entries);
  }
  for (const [name, entries] of children) properties.set(name, entries.length === 1 ? entries[0] : entries);
  const text = Array.from(element.childNodes)
    .filter((node) => node.nodeType === 3 || node.nodeType === 4)
    .map((node) => node.nodeValue)
    .join("");
  if (!properties.size) return text;
  if (text.trim()) properties.set("#text", text);
  return Object.fromEntries(properties);
}

const render = (language: string): XmlTool =>
  fromText(
    async (source, opts) => {
      const sample = infer(parseXml(source).documentElement);
      const rootName = opts.str("rootName", "XmlModel", false, null, 64)!;
      if (!/^[A-Z][A-Za-z0-9]*$/.test(rootName)) throw new ClientToolError("INVALID_OPTION", runtimeT("xmlTools.errors.name"));
      const { CODE_TOOLS } = await import("../../json/codegen");
      const result = CODE_TOOLS[`json-to-${language}`](
        new Opts({
          input: JSON.stringify(typeof sample === "string" ? { value: sample } : sample),
          rootName,
          ...(language === "java" ? { jackson: false, singleFile: true } : {}),
          ...(language === "kotlin" ? { library: "none" } : {}),
        }),
      );
      return language === "java" ? new TextOut(result.text, `${rootName}.java`, result.mime, result.meta) : result;
    },
    [{ name: "rootName", type: "text", default: "XmlModel" }],
  );

export const codeTools = {
  "xml-to-java": render("java"),
  "xml-to-typescript": render("typescript"),
  "xml-to-python": render("python"),
  "xml-to-c-sharp": render("csharp"),
  "xml-to-kotlin": render("kotlin"),
  "xml-to-go": render("go"),
  "xml-to-php": render("php"),
} satisfies Record<string, XmlTool>;
