/* XML workspace screens: layouts, syntax modes, inline primary controls and specialized result views. */
import type { ReactNode } from "react";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import type { CodeLanguage, LayoutProps } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import { XmlEditorLayout, XmlFileLayout, XmlFormLayout, XmlResultPane } from "./panels";
import {
  SoapTesterOutput,
  XmlDiffOutput,
  XmlReferenceOutput,
  XmlSecurityOutput,
  XmlSplitterOutput,
  XmlTreeOutput,
  XPathOutput,
} from "./results";
import { XmlTableOutput } from "./table";

const OUTPUT_PANELS: Partial<Record<string, (props: LayoutProps) => ReactNode>> = {
  "xml-tree-viewer": XmlTreeOutput,
  "xpath-tester": XPathOutput,
  "xquery-tester": XPathOutput,
  "xml-element-extractor": XPathOutput,
  "xml-to-csv": XmlTableOutput,
  "xml-to-excel": XmlTableOutput,
  "xml-diff-checker": XmlDiffOutput,
  "xml-splitter": XmlSplitterOutput,
  "soap-api-tester": SoapTesterOutput,
  "xml-security-analyzer": XmlSecurityOutput,
  "xml-xxe-risk-analyzer": XmlSecurityOutput,
};

const JSON_OUTPUT_SLUGS = new Set([
  "xml-tree-viewer",
  "xml-validator",
  "xml-syntax-checker",
  "xml-schema-xsd-validator",
  "xml-dtd-validator",
  "xml-namespace-validator",
  "xml-structure-analyzer",
  "xml-statistics-analyzer",
  "xml-encoding-checker",
  "xml-duplicate-element-finder",
  "xml-schema-analyzer",
  "xml-to-excel",
  "xpath-tester",
  "xquery-tester",
  "xslt-validator",
  "xml-element-extractor",
  "xml-attribute-extractor",
  "xml-semantic-comparison",
  "xml-splitter",
  "xml-flattener",
  "xml-cdata-extractor",
  "xml-security-analyzer",
  "xml-xxe-risk-analyzer",
  "xml-digital-signature-validator",
  "soap-api-tester",
  "soap-fault-analyzer",
  "wsdl-viewer",
  "wsdl-validator",
  "xml-rpc-response-parser",
  "rss-feed-validator",
  "atom-feed-validator",
  "xml-sitemap-validator",
  "svg-xml-validator",
]);

const LANGUAGES: Record<string, [CodeLanguage, CodeLanguage]> = {
  "xml-to-yaml": ["html", "yaml"],
  "yaml-to-xml": ["yaml", "html"],
  "xml-to-csv": ["html", "csv"],
  "csv-to-xml": ["csv", "html"],
  "excel-to-xml": ["text", "html"],
  "html-to-xml": ["html", "html"],
  "xml-to-toml": ["html", "code"],
  "toml-to-xml": ["code", "html"],
  "xml-to-sql": ["html", "sql"],
  "xml-to-java": ["html", "code"],
  "xml-to-typescript": ["html", "typescript"],
  "xml-to-python": ["html", "code"],
  "xml-to-c-sharp": ["html", "code"],
  "xml-to-kotlin": ["html", "code"],
  "xml-to-go": ["html", "code"],
  "xml-to-php": ["html", "code"],
  "xml-to-plain-text": ["html", "text"],
  "xpath-generator": ["html", "text"],
  "xml-dtd-generator": ["html", "code"],
  "xml-sample-generator-from-dtd": ["code", "html"],
  "xml-sample-data-generator": ["text", "html"],
  "xml-rpc-request-generator": ["json", "html"],
  "rss-feed-generator": ["text", "html"],
  "atom-feed-generator": ["text", "html"],
  "wsdl-generator": ["text", "html"],
  "xml-cdata-generator": ["text", "html"],
  "xml-escape": ["text", "text"],
  "xml-unescape": ["text", "text"],
  "xml-generator": ["text", "html"],
  "xml-sitemap-generator": ["text", "html"],
};

const FIELD_LANGUAGES: Record<string, Record<string, CodeLanguage>> = {
  "xml-dtd-validator": { dtd: "code" },
  "xquery-tester": { query: "code" },
  "xml-digital-signature-validator": { publicKey: "text" },
};

const INLINE_OPTIONS: Record<string, string[]> = {
  "xml-namespace-editor": ["prefix"],
  "xml-attribute-editor": ["value"],
  "xml-to-csv": ["protect"],
  "csv-to-xml": ["root", "row"],
  "excel-to-xml": ["root", "row"],
  "html-to-xml": ["root"],
  "xml-to-sql": ["table"],
  "xml-to-java": ["rootName"],
  "xml-to-typescript": ["rootName"],
  "xml-to-python": ["rootName"],
  "xml-to-c-sharp": ["rootName"],
  "xml-to-kotlin": ["rootName"],
  "xml-to-go": ["rootName"],
  "xml-to-php": ["rootName"],
  "xml-search-and-replace": ["value"],
  "xml-node-sorter": ["attribute"],
  "xml-generator": ["root", "element"],
  "xml-sample-data-generator": ["count", "root", "element"],
  "xml-sample-generator-from-dtd": ["root"],
  "soap-request-generator": ["soapVersion"],
  "soap-response-generator": ["soapVersion"],
  "wsdl-generator": ["operation", "service", "endpoint"],
  "xml-canonicalization": ["comments"],
  "xml-digital-signature-generator": ["signatureAlgorithm"],
  "xml-sensitive-data-masking": ["names", "value"],
  "soap-api-tester": ["endpoint"],
};

for (const slug of CLIENT_CATEGORY_SLUGS["xml-tools"]) {
  const isReference = slug.endsWith("-reference");
  const isFile = slug === "excel-to-xml";
  const layout = isFile ? "file-batch" : isReference ? "form-result" : "editor-output";
  const [inputLanguage, outputLanguage] = isReference
    ? (["text", "json"] as const)
    : (LANGUAGES[slug] ?? (["html", JSON_OUTPUT_SLUGS.has(slug) ? "json" : "html"] as const));
  const output = isReference ? XmlReferenceOutput : (OUTPUT_PANELS[slug] ?? XmlResultPane);

  registerToolScreen(slug, {
    layout,
    Layout: isFile ? XmlFileLayout : isReference ? XmlFormLayout : XmlEditorLayout,
    inputLanguage,
    outputLanguage,
    ...(FIELD_LANGUAGES[slug] ? { fieldLanguages: FIELD_LANGUAGES[slug] } : {}),
    ...(INLINE_OPTIONS[slug] ? { inlineOptions: INLINE_OPTIONS[slug] } : {}),
    live: false,
    regenerate: false,
    panels: { output },
  });
}
