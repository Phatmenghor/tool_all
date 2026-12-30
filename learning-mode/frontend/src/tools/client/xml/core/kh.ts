/* Khmer wording for the few XML messages that are built from English fragments instead of dictionary keys: the name of an
 * unsupported construct, a required field label and the TOML parser's own message. English text is returned untouched; tag
 * names, attributes, tokens and parser detail stay as written. */

const khActive = (): boolean => typeof document !== "undefined" && document.documentElement.lang === "km";

const WORDS: Record<string, string> = {
  "DTD declaration": "ការប្រកាស DTD",
  "fixed or default on complexType": "fixed ឬ default លើ complexType",
  "complexType without a compositor": "complexType ដែលគ្មាន compositor",
  "multiple global elements": "ធាតុសកលច្រើន",
  "content of xsl:value-of": "មាតិកានៃ xsl:value-of",
  "XML declaration in output": "ការប្រកាស XML ក្នុងលទ្ធផល",
  "absolute return path": "ផ្លូវដាច់ខាតក្នុងឃ្លា return",
  "choice branch occurrence": "ចំនួនលើកនៃសាខា choice",
};

const UNSPECIFIED = "(មិនបានបញ្ជាក់)";

const PATTERNS: [RegExp, string][] = [
  [/^(.+) without an inline type$/, "$1 ដែលគ្មានប្រភេទក្នុងខ្លួន"],
  [/^type (.+)$/, "ប្រភេទ $1"],
  [/^XSLT version (.+)$/, "កំណែ XSLT $1"],
  [/^output method (.+)$/, "វិធីសាស្ត្រលទ្ធផល $1"],
  [/^additional top-level (.+)$/, "$1 កម្រិតកំពូលបន្ថែម"],
  [/^(<!ELEMENT [^>]*>) content model (.+)$/, "$1 ម៉ូដែលមាតិកា $2"],
  [/^(<!ATTLIST [^>]*>) definition$/, "$1 និយមន័យ"],
  [/^(<!ATTLIST [^>]*>) attribute type (.+)$/, "$1 ប្រភេទគុណលក្ខណៈ $2"],
  [/^(<!ATTLIST [^>]*>) attribute default (.+)$/, "$1 តម្លៃលំនាំដើមគុណលក្ខណៈ $2"],
  [/^FLWOR query (.+)$/, "សំណួរ FLWOR $1"],
  [/^path (.+)$/, "ផ្លូវ $1"],
];

/** The name of an unsupported construct, in the page language. */
export function khConstruct(construct: string): string {
  if (!khActive()) return construct;
  const direct = WORDS[construct];
  if (direct) return direct;
  for (const [pattern, to] of PATTERNS) {
    if (pattern.test(construct)) return construct.replace(pattern, to).replace("(unspecified)", UNSPECIFIED);
  }
  return construct;
}

/** Field labels the shared "required" message could not translate. */
const LABELS: Record<string, string> = {
  "Encryption key": "សោអ៊ិនគ្រីប",
  Dtd: "DTD",
  Stylesheet: "សន្លឹករចនាបថ (stylesheet)",
};

/** Message of an error thrown by an XML engine, in the page language. */
export function khXmlMessage(message: string): string {
  if (!khActive()) return message;
  const label = /^ត្រូវការ '([^']+)'។$/.exec(message);
  if (label) return LABELS[label[1]] ? `ត្រូវការ '${LABELS[label[1]]}'។` : message;
  return message.replace(/^Invalid TOML document: (.*)$/s, "ឯកសារ TOML មិនត្រឹមត្រូវ៖ $1");
}
