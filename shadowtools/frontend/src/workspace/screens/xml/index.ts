/* XML output modes for the shared workspace. */
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import type { CodeLanguage } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import { XmlTreeOutput, XPathOutput } from "./results";
import { XmlTableOutput } from "./table";

const outputPanels: Partial<Record<string, typeof XmlTreeOutput>> = {
  "xml-tree-viewer": XmlTreeOutput,
  "xpath-tester": XPathOutput,
  "xml-to-csv": XmlTableOutput,
  "xml-to-excel": XmlTableOutput,
} as const;

const languages: Record<string, [CodeLanguage, CodeLanguage]> = {
  "xml-to-yaml": ["html", "yaml"],
  "yaml-to-xml": ["yaml", "html"],
  "xml-to-csv": ["html", "csv"],
  "csv-to-xml": ["csv", "html"],
  "xml-to-typescript": ["html", "typescript"],
  "xml-to-plain-text": ["html", "text"],
  "xml-cdata-generator": ["text", "html"],
  "xml-escape": ["text", "text"],
  "xml-unescape": ["text", "text"],
  "xml-generator": ["text", "html"],
  "xml-sitemap-generator": ["text", "html"],
};

for (const slug of CLIENT_CATEGORY_SLUGS["xml-tools"]) {
  const [inputLanguage, outputLanguage] = languages[slug] ?? ["html", "html"];
  const output = outputPanels[slug];
  registerToolScreen(slug, {
    layout: "editor-output",
    inputLanguage,
    outputLanguage,
    live: false,
    ...(output ? { panels: { output } } : {}),
  });
}
