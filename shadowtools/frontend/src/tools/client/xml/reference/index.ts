/* Searches offline XML reference material in English and Khmer. */
import type { XmlTool } from "../tools/spec";
import { namespaces, syntax, type Entry } from "./data";
import { xpath, xquery, xslt } from "./query";
import { dtd, encoding, soap, wsdl, xsd } from "./standards";

function reference(entries: Entry[]): XmlTool {
  return {
    options: [{ name: "search", type: "text", default: "" }],
    run({ text, options }) {
      const query = String(options.search ?? text)
        .toLowerCase()
        .trim();
      const kh = typeof document !== "undefined" && document.documentElement.lang === "km";
      const terms = new Map([
        ["Attribute namespace", "លំហឈ្មោះគុណលក្ខណៈ"],
        ["Encoding declaration", "សេចក្ដីប្រកាសអំពីការអ៊ិនកូដ"],
      ]);
      const matches = entries
        .filter((entry) => (kh && terms.get(entry[0])?.includes(query)) || entry.some((field) => field?.toLowerCase().includes(query)))
        .map(([term, en, translation, example]) => ({
          term: kh ? (terms.get(term) ?? term) : term,
          description: kh ? translation : en,
          ...(example ? { example } : {}),
        }));
      return { matches };
    },
  };
}

export const referenceTools = {
  "xml-syntax-reference": reference(syntax),
  "xml-namespace-reference": reference(namespaces),
  "xpath-reference": reference(xpath),
  "xquery-reference": reference(xquery),
  "xslt-reference": reference(xslt),
  "xsd-reference": reference(xsd),
  "dtd-reference": reference(dtd),
  "soap-reference": reference(soap),
  "wsdl-reference": reference(wsdl),
  "xml-encoding-reference": reference(encoding),
} satisfies Record<string, XmlTool>;
