/* Concise bilingual labels, help text, placeholders and select upgrades for all XML workspace options. */
import type { OptionField } from "@/features/categories";
import { xmlFields } from "@/tools/docs/xml/copy";
import type { ToolShape } from "../../lib/types";

type Bilingual = readonly [en: string, kh: string];

/** Concise EN + KH labels for every option name declared across the 104 XML engines. */
export const XML_FIELD_LABELS: Record<string, Bilingual> = {
  source: ["XML document", "ឯកសារ XML"],
  other: ["Second XML document", "ឯកសារ XML ទីពីរ"],
  indent: ["Indent spaces", "ចន្លោះចូលបន្ទាត់"],
  stripLayout: ["Strip whitespace", "ដកចន្លោះទទេ"],
  sortAttributes: ["Sort attributes", "តម្រៀបគុណលក្ខណៈ"],
  preserveCdata: ["Preserve CDATA", "រក្សា CDATA"],
  prefix: ["Namespace prefix", "បុព្វបទ namespace"],
  namespace: ["Namespace URI", "URI របស់ namespace"],
  element: ["Element name", "ឈ្មោះធាតុ"],
  attribute: ["Attribute name", "ឈ្មោះគុណលក្ខណៈ"],
  value: ["Value", "តម្លៃ"],
  expression: ["XPath expression", "កន្សោម XPath"],
  search: ["Find text", "ស្វែងរកអត្ថបទ"],
  names: ["Field names to mask", "ឈ្មោះវាលដែលត្រូវបិទបាំង"],
  comments: ["Include comments", "បញ្ចូលមតិយោបល់"],
  encryptionKey: ["AES-256 key (64 hex)", "សោ AES-256 (៦៤ តួគោល១៦)"],
  root: ["Root element", "ធាតុឫស"],
  row: ["Row element", "ធាតុជួរដេក"],
  rootName: ["Model name", "ឈ្មោះគំរូ"],
  protect: ["CSV formula protection", "ការពាររូបមន្ត CSV"],
  soapVersion: ["SOAP version", "កំណែ SOAP"],
  endpoint: ["Endpoint URL", "URL ចំណុចចូលប្រើ"],
  response: ["SOAP response (optional)", "ចម្លើយ SOAP (ជម្រើស)"],
  title: ["Feed title", "ចំណងជើងមតិព័ត៌មាន"],
  link: ["Site or feed URL", "URL វេបសាយ ឬមតិព័ត៌មាន"],
  author: ["Author name", "ឈ្មោះអ្នកនិពន្ធ"],
  updated: ["Updated timestamp", "ពេលវេលាកែប្រែ"],
  method: ["Method name", "ឈ្មោះ method"],
  table: ["Table name", "ឈ្មោះតារាង"],
  count: ["Record count", "ចំនួនកំណត់ត្រា"],
  service: ["Service name", "ឈ្មោះសេវាកម្ម"],
  operation: ["Operation name", "ឈ្មោះប្រតិបត្តិការ"],
  privateKey: ["Private key (PKCS#8 PEM)", "សោឯកជន (PKCS#8 PEM)"],
  publicKey: ["Public key (SPKI PEM)", "សោសាធារណៈ (SPKI PEM)"],
  signatureAlgorithm: ["Signature algorithm", "ក្បួនចុះហត្ថលេខា"],
  dtd: ["DTD declarations", "ការប្រកាស DTD"],
  schema: ["XSD schema", "គ្រោងការណ៍ XSD"],
  query: ["XQuery expression", "កន្សោម XQuery"],
  stylesheet: ["XSLT stylesheet", "សន្លឹករចនាប័ទ្ម XSLT"],
};

const SOURCE_LABELS: Record<string, Bilingual> = {
  "xml-schema-analyzer": ["XSD schema", "គ្រោងការណ៍ XSD"],
  "xml-sample-generator-from-xsd": ["XSD schema", "គ្រោងការណ៍ XSD"],
  "xml-sample-generator-from-dtd": ["DTD declarations", "ការប្រកាស DTD"],
  "xslt-validator": ["XSLT stylesheet", "សន្លឹករចនាប័ទ្ម XSLT"],
  "yaml-to-xml": ["YAML events", "ព្រឹត្តិការណ៍ YAML"],
  "toml-to-xml": ["TOML events", "ព្រឹត្តិការណ៍ TOML"],
  "csv-to-xml": ["CSV input", "ទិន្នន័យ CSV"],
  "html-to-xml": ["HTML fragment", "បំណែក HTML"],
  "xml-generator": ["Line items", "ធាតុតាមបន្ទាត់"],
  "xml-sample-data-generator": ["Field names", "ឈ្មោះវាល"],
  "xml-sitemap-generator": ["URLs (one per line)", "URL (មួយក្នុងមួយបន្ទាត់)"],
  "rss-feed-generator": ["Channel description", "ការពណ៌នាឆានែល"],
  "atom-feed-generator": ["Feed subtitle", "ចំណងជើងរងមតិព័ត៌មាន"],
  "soap-request-generator": ["SOAP body XML", "XML តួសារ SOAP"],
  "soap-response-generator": ["SOAP body XML", "XML តួសារ SOAP"],
  "wsdl-generator": ["Target namespace URI", "URI របស់ namespace គោលដៅ"],
  "xml-escape": ["Plain text", "អត្ថបទធម្មតា"],
  "xml-unescape": ["Escaped XML text", "អត្ថបទ XML ដែលបានបម្លែង"],
  "xml-cdata-generator": ["Plain text", "អត្ថបទធម្មតា"],
  "xml-digital-signature-validator": ["Signed XML document", "ឯកសារ XML ដែលបានចុះហត្ថលេខា"],
  "xml-decryption": ["Encrypted XML", "XML ដែលបានអ៊ិនគ្រីប"],
  "soap-api-tester": ["SOAP request XML", "XML សំណើ SOAP"],
  "soap-xml-formatter": ["SOAP XML", "SOAP XML"],
  "soap-fault-analyzer": ["SOAP XML", "SOAP XML"],
  "wsdl-viewer": ["WSDL document", "ឯកសារ WSDL"],
  "wsdl-validator": ["WSDL document", "ឯកសារ WSDL"],
  "wsdl-to-soap-request": ["WSDL document", "ឯកសារ WSDL"],
  "xml-rpc-request-generator": ["JSON arguments array", "បញ្ជីប៉ារ៉ាម៉ែត្រ JSON"],
  "xml-rpc-response-parser": ["XML-RPC response", "ចម្លើយ XML-RPC"],
  "rss-feed-validator": ["RSS 2.0 XML", "XML មតិព័ត៌មាន RSS 2.0"],
  "atom-feed-validator": ["Atom feed XML", "XML មតិព័ត៌មាន Atom"],
  "xml-sitemap-validator": ["Sitemap XML", "XML ប្លង់វេបសាយ"],
  "svg-xml-validator": ["SVG XML", "XML ក្រាហ្វិក SVG"],
};

const FIELD_PLACEHOLDERS: Record<string, Bilingual> = {
  prefix: ["e.g. ord (blank for default)", "ឧ. ord (ទុកទទេសម្រាប់លំនាំដើម)"],
  namespace: ["e.g. urn:orders", "ឧ. urn:orders"],
  element: ["e.g. item", "ឧ. item"],
  attribute: ["e.g. sku", "ឧ. sku"],
  expression: ["e.g. /order/item[@sku='A01']", "ឧ. /order/item[@sku='A01']"],
  encryptionKey: ["64 hexadecimal characters", "តួអក្សរគោលដប់ប្រាំមួយ ៦៤ តួ"],
  privateKey: ["-----BEGIN PRIVATE KEY-----...", "-----BEGIN PRIVATE KEY-----..."],
  publicKey: ["-----BEGIN PUBLIC KEY-----...", "-----BEGIN PUBLIC KEY-----..."],
  endpoint: ["https://example.org/soap", "https://example.org/soap"],
  link: ["https://example.org/", "https://example.org/"],
  updated: ["2026-01-02T03:04:05Z", "2026-01-02T03:04:05Z"],
  method: ["e.g. orders.get", "ឧ. orders.get"],
  operation: ["e.g. GetOrder", "ឧ. GetOrder"],
  service: ["e.g. Orders", "ឧ. Orders"],
  table: ["e.g. records", "ឧ. records"],
  rootName: ["e.g. XmlModel", "ឧ. XmlModel"],
  names: ["password,token,secret", "password,token,secret"],
};

const SOAP_VERSION_OPTIONS = [
  { value: "1.2", label: "SOAP 1.2", labelKh: "SOAP 1.2" },
  { value: "1.1", label: "SOAP 1.1", labelKh: "SOAP 1.1" },
];

const SIGNATURE_ALGO_OPTIONS = [
  { value: "rsa", label: "RSA-SHA256", labelKh: "RSA-SHA256" },
  { value: "ecdsa", label: "ECDSA P-256 (SHA-256)", labelKh: "ECDSA P-256 (SHA-256)" },
];

function contextOverride(
  slug: string,
  name: string,
): { label?: Bilingual; help?: Bilingual; placeholder?: Bilingual } | null {
  if (name === "source" && SOURCE_LABELS[slug]) {
    return { label: SOURCE_LABELS[slug] };
  }
  if (name === "search" && slug.endsWith("-reference")) {
    return {
      label: ["Search terms", "ស្វែងរកពាក្យ"],
      help: [
        "Filter entries by term, description, or example. Leave blank to show all.",
        "ត្រងធាតុតាមពាក្យ ការពណ៌នា ឬឧទាហរណ៍។ ទុកទទេដើម្បីបង្ហាញទាំងអស់។",
      ],
      placeholder: ["e.g. CDATA", "ឧ. CDATA"],
    };
  }
  if (name === "value") {
    if (slug === "xml-attribute-editor") return { label: ["Attribute value", "តម្លៃគុណលក្ខណៈ"] };
    if (slug === "xml-search-and-replace") return { label: ["Replace with", "ជំនួសដោយ"] };
    if (slug === "xml-sensitive-data-masking") return { label: ["Mask value", "តម្លៃបិទបាំង"] };
  }
  if (name === "element" && (slug === "xml-generator" || slug === "xml-sample-data-generator")) {
    return {
      label: ["Item element", "ធាតុទំនិញ"],
      help: ["Element name for each generated item.", "ឈ្មោះធាតុសម្រាប់ធាតុដែលបានបង្កើតនីមួយៗ។"],
    };
  }
  if (name === "attribute" && slug === "xml-node-sorter") {
    return {
      label: ["Sort by attribute", "តម្រៀបតាមគុណលក្ខណៈ"],
      help: [
        "Optional attribute name to sort by; leave blank to sort by element name.",
        "ឈ្មោះគុណលក្ខណៈសម្រាប់តម្រៀប (ជម្រើស)។ ទុកទទេដើម្បីតម្រៀបតាមឈ្មោះធាតុ។",
      ],
    };
  }
  if (name === "root" && slug === "xml-sample-generator-from-dtd") {
    return {
      label: ["Root element", "ធាតុឫស"],
      help: [
        "Optional root element name; defaults to the first declared element.",
        "ឈ្មោះធាតុឫស (ជម្រើស)។ លំនាំដើមប្រើធាតុដែលប្រកាសមុនគេ។",
      ],
    };
  }
  return null;
}

/** Replaces verbose seeded sentence-labels with concise bilingual labels, moves descriptions to help, and upgrades fixed-choice fields to selects. */
export function enrichXmlField(field: OptionField, slug: string): OptionField {
  const override = contextOverride(slug, field.name);
  const labelPair = override?.label ?? XML_FIELD_LABELS[field.name];
  const fallbackHelp = xmlFields[field.name];
  const helpPair = override?.help ?? (fallbackHelp ? ([fallbackHelp.en, fallbackHelp.kh] as const) : undefined);
  const placeholderPair = override?.placeholder ?? FIELD_PLACEHOLDERS[field.name];

  const base: OptionField = {
    ...field,
    label: labelPair ? labelPair[0] : field.label,
    labelKh: labelPair ? labelPair[1] : field.labelKh,
    help: field.help ?? helpPair?.[0],
    helpKh: field.helpKh ?? helpPair?.[1],
    placeholder: field.placeholder ?? placeholderPair?.[0],
    placeholderKh: field.placeholderKh ?? placeholderPair?.[1],
  };

  if (field.name === "soapVersion") {
    return { ...base, type: "select", options: SOAP_VERSION_OPTIONS };
  }
  if (field.name === "signatureAlgorithm") {
    return { ...base, type: "select", options: SIGNATURE_ALGO_OPTIONS };
  }
  return base;
}

/** Enriches every input, inline, option and form field of an XML tool shape for clean bilingual presentation. */
export function enrichXmlShape(shape: ToolShape, slug: string): ToolShape {
  return {
    ...shape,
    inputs: shape.inputs.map((input) => (input.kind === "field" ? { ...input, field: enrichXmlField(input.field, slug) } : input)),
    inlineFields: shape.inlineFields.map((field) => enrichXmlField(field, slug)),
    optionFields: shape.optionFields.map((field) => enrichXmlField(field, slug)),
    formFields: shape.formFields.map((field) => enrichXmlField(field, slug)),
  };
}
