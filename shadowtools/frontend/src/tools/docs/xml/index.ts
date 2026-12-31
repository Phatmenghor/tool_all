/* Assembles the authored XML guides and the recorded results of their runnable fixtures. */
import type { DocExample, DocText, ToolDoc } from "../types";
import { xmlCopy as both, xmlFields } from "./copy";
import { advancedXmlSample, xmlSamples, type XmlSample } from "./samples";
import { XML_PROFILE_DOCS } from "./profiles";
import metadata from "./tools.json";
import expected from "./expected-outputs.json";
import en from "@/i18n/messages/parts/xml-tools.en.json";
import kh from "@/i18n/messages/parts/xml-tools.kh.json";
import { editing } from "./guides/edit";
import { analysis } from "./guides/analyze";
import { conversions } from "./guides/convert";
import { models as modelGuides } from "./guides/models";
import { queries } from "./guides/query";
import { generation } from "./guides/generate";
import { processing } from "./guides/process";
import { security } from "./guides/security";
import { integration } from "./guides/protocol";
import { reference } from "./guides/reference";
import type { Guide } from "./guide";

const xml = { label: both("XML 1.0", "ស្តង់ដារ XML 1.0"), url: "https://www.w3.org/TR/xml/" };
const namespaces = { label: both("Namespaces in XML", "namespace ក្នុង XML"), url: "https://www.w3.org/TR/xml-names/" };
const tabular = both(
  "The table uses repeated records with identical, ordered leaf columns. Attributes, comments, namespaces and surrounding text are omitted. CSV formula protection changes values that resemble spreadsheet formulas.",
  "តារាងប្រើបញ្ជីកំណត់ត្រាដែលមានជួរឈរសាមញ្ញដូចគ្នា និងមានលំដាប់ដូចគ្នា។ គុណលក្ខណៈ មតិយោបល់ namespace និងអត្ថបទជុំវិញត្រូវបានរំលង។ ការការពាររូបមន្ត CSV កែតម្លៃដែលមានទម្រង់ដូចរូបមន្តសៀវភៅបញ្ជី។",
);
const models = both(
  "Models infer fields from one XML sample. XML text stays string-valued. Repeated children become arrays. The generated model does not prescribe a serializer or preserve document order.",
  "គំរូរកប្រអប់ទិន្នន័យពី XML គំរូមួយ។ អត្ថបទ XML នៅតែជាខ្សែអក្សរ ហើយធាតុកូនស្ទួនក្លាយជា array។ គំរូមិនកំណត់កម្មវិធីសរសេរ XML និងមិនរក្សាលំដាប់ឯកសារទេ។",
);
const eventModel = both(
  "The interchange uses ordered events with kind, name and value fields. It preserves document content after XML parser normalization. Byte encoding, entity spelling and empty-element syntax may change.",
  "ទម្រង់ផ្លាស់ប្ដូរប្រើព្រឹត្តិការណ៍មានលំដាប់ជាមួយវាល kind, name និង value។ វារក្សាខ្លឹមសារក្រោយកម្មវិធីញែក XML ធ្វើឱ្យទម្រង់ស្របគ្នា។ កូដបៃ ការសរសេរ entity និងទម្រង់ធាតុទទេអាចផ្លាស់ប្ដូរ។",
);
const enc = both(
  "XML Encryption 1.1 with a raw AES-256 key and inline CipherValue. The value is base64 of a 12-byte IV followed by ciphertext and a 16-byte authentication tag. Key distribution must take place separately. Sample keys are public.",
  "XML Encryption 1.1 ប្រើសោ AES-256 ដើម និង CipherValue ក្នុងឯកសារ។ តម្លៃ base64 មាន IV ១២ បៃ ទិន្នន័យអ៊ិនគ្រីប និងស្លាកផ្ទៀងផ្ទាត់ ១៦ បៃ។ ត្រូវចែកចាយសោដោយឡែក។ សោគំរូជាសោសាធារណៈ។",
);
const limits: Record<string, DocText> = {
  "excel-to-xml": both(
    "Reads values from the first worksheet of a bounded .xlsx archive. The first row must contain unique XML element names. Formulas are rejected. Styling and additional sheets are omitted.",
    "អានតម្លៃពីសន្លឹកការងារដំបូងនៃឯកសារ .xlsx ដែលមានទំហំកំណត់។ ជួរដេកដំបូងត្រូវមានឈ្មោះធាតុ XML មិនស្ទួន។ រូបមន្តត្រូវបានបដិសេធ ហើយរំលងរចនាប័ទ្ម និងសន្លឹកបន្ថែម។",
  ),
  "xml-digital-signature-generator": both(
    "Signs the entire document with a single enveloped signature, inclusive C14N 1.0 and RSA-SHA256 or P-256 ECDSA-SHA256. Supply the public verification key separately.",
    "ចុះហត្ថលេខាលើឯកសារទាំងមូលដោយហត្ថលេខា enveloped តែមួយ C14N 1.0 និង RSA-SHA256 ឬ P-256 ECDSA-SHA256។ ផ្ដល់សោសាធារណៈសម្រាប់ផ្ទៀងផ្ទាត់ដោយឡែក។",
  ),
  "xml-digital-signature-validator": both(
    "Validates the whole-document enveloped profile. Use a public key obtained independently from the trusted signer. External references, arbitrary transforms and certificate chains are outside this profile.",
    "ផ្ទៀងផ្ទាត់ទម្រង់ enveloped សម្រាប់ឯកសារទាំងមូល។ ប្រើសោសាធារណៈដែលទទួលបានដោយឡែកពីអ្នកចុះហត្ថលេខាដែលគួរឱ្យទុកចិត្ត។ សេចក្ដីយោងខាងក្រៅ ការបម្លែងផ្សេងៗ និងខ្សែសង្វាក់វិញ្ញាបនបត្រស្ថិតក្រៅទម្រង់នេះ។",
  ),
  "html-to-xml": both(
    "Parses an HTML fragment using browser HTML rules and serializes the resulting tree as XML. The document wrapper, original spelling and byte layout may change.",
    "ញែកបំណែក HTML តាមច្បាប់កម្មវិធីរុករក ហើយសរសេរមែកធាងលទ្ធផលជា XML។ ស្រោមឯកសារ ការសរសេរ និងទម្រង់បៃដើមអាចផ្លាស់ប្ដូរ។",
  ),
  "xml-to-sql": both(
    "Writes PostgreSQL INSERT statements for an existing table with compatible columns. Input is a flat sequence of records with identical leaf columns.",
    "សរសេរពាក្យបញ្ជា INSERT របស់ PostgreSQL សម្រាប់តារាងដែលមានស្រាប់ និងមានជួរឈរត្រូវគ្នា។ ទិន្នន័យបញ្ចូលជាលំដាប់កំណត់ត្រាដែលមានជួរឈរធម្មតាដូចគ្នា។",
  ),
  "xml-sanitizer": both(
    "Removes processing instructions, selected active elements and common link or event attributes. Apply downstream validation for your XML vocabulary.",
    "ដកសេចក្ដីណែនាំដំណើរការ ធាតុសកម្មដែលបានជ្រើស និងគុណលក្ខណៈតំណ ឬព្រឹត្តិការណ៍ទូទៅ។ សូមផ្ទៀងផ្ទាត់បន្តតាមវាក្យសព្ទ XML របស់អ្នក។",
  ),
  "wsdl-validator": both(
    "Checks local WSDL components and names. Imports, schema validation and binding semantics require a WSDL processor.",
    "ពិនិត្យសមាសភាគមូលដ្ឋាន និងឈ្មោះ WSDL។ ការនាំចូល ការផ្ទៀងផ្ទាត់ schema និងអត្ថន័យ binding ត្រូវការកម្មវិធីដំណើរការ WSDL។",
  ),
  "wsdl-to-soap-request": both(
    "Creates a SOAP envelope skeleton from an operation input element. Populate the payload before sending it.",
    "បង្កើតគ្រោងស្រោម SOAP ពីធាតុបញ្ចូលនៃប្រតិបត្តិការ។ បំពេញទិន្នន័យ payload មុនពេលផ្ញើ។",
  ),

  "xml-to-json": both(
    "The compact mapping discards comments and processing instructions. It groups repeated child names and joins mixed text, so original ordering may be lost.",
    "ទម្រង់បង្រួមរំលងមតិយោបល់ និងសេចក្ដីណែនាំដំណើរការ។ វាដាក់ធាតុកូនដែលមានឈ្មោះដូចគ្នាជាក្រុម និងផ្សំអត្ថបទ ដូច្នេះលំដាប់ដើមអាចបាត់បង់។",
  ),
  "json-to-xml": both(
    "Keys beginning with @ become attributes and #text becomes element text. JSON types do not round-trip through ordinary XML elements.",
    "សោដែលចាប់ផ្ដើមដោយ @ ក្លាយជាគុណលក្ខណៈ ហើយ #text ក្លាយជាអត្ថបទនៃធាតុ។ ប្រភេទទិន្នន័យ JSON មិនអាចបម្លែងទៅមកតាមធាតុ XML ធម្មតាបានពេញលេញទេ។",
  ),
  "xml-to-plain-text": both(
    "This projection retains text and CDATA content in document order. It discards markup and attributes.",
    "ទម្រង់នេះរក្សាអត្ថបទ និងខ្លឹមសារ CDATA តាមលំដាប់ឯកសារ។ វារំលងស្លាក និងគុណលក្ខណៈ។",
  ),
  "xml-encoding-checker": both(
    "Pasted text has already been decoded. The report shows the declaration, a leading BOM character, and the size if encoded as UTF-8.",
    "អត្ថបទដែលបានបិទភ្ជាប់ត្រូវបានបកកូដរួច។ របាយការណ៍បង្ហាញការប្រកាស តួអក្សរ BOM ខាងដើម និងទំហំបើបម្លែងជា UTF-8។",
  ),
  "xml-namespace-editor": both(
    "Changing the default namespace can change the expanded names of unprefixed elements.",
    "ការកែ namespace លំនាំដើមអាចប្ដូរឈ្មោះពេញនៃធាតុដែលគ្មានបុព្វបទ។",
  ),
  "xml-node-sorter": both(
    "Sorts direct child elements of the root. Text and comment positions stay fixed.",
    "តម្រៀបធាតុកូនផ្ទាល់របស់ធាតុឫស។ ទីតាំងអត្ថបទ និងមតិយោបល់នៅដដែល។",
  ),
  "xml-semantic-comparison": both(
    "Compares expanded names and ordered content after combining adjacent text and CDATA. Comments, prefix spelling and prolog nodes are ignored.",
    "ប្រៀបធៀបឈ្មោះពេញ និងខ្លឹមសារតាមលំដាប់ក្រោយផ្សំអត្ថបទជាប់គ្នានិង CDATA។ រំលងមតិយោបល់ ការសរសេរបុព្វបទ និង node ខាងដើមឯកសារ។",
  ),
  "xml-canonicalization": both(
    "Inclusive C14N 1.0 of an entire DTD-free document. Subsets, exclusive canonicalization and DTD default attributes are outside this profile.",
    "ប្រើ C14N 1.0 សម្រាប់ឯកសារទាំងមូលដែលគ្មាន DTD។ ទម្រង់នេះមិនរួមបញ្ចូលការបម្លែងផ្នែកនៃឯកសារ exclusive canonicalization ឬគុណលក្ខណៈលំនាំដើមពី DTD ទេ។",
  ),
  "xml-to-yaml": eventModel,
  "yaml-to-xml": eventModel,
  "xml-to-toml": eventModel,
  "toml-to-xml": eventModel,
  "xml-to-csv": tabular,
  "xml-to-excel": tabular,
  "xml-to-html": tabular,
  "xml-encryption": enc,
  "xml-decryption": enc,
  "soap-api-tester": both(
    "Run the generated curl command in your terminal and paste its response. Browser calls to arbitrary SOAP endpoints are subject to CORS.",
    "ដំណើរការពាក្យបញ្ជា curl ក្នុងស្ថានីយរបស់អ្នក រួចបិទភ្ជាប់ចម្លើយ។ ការហៅ SOAP ពីកម្មវិធីរុករកស្ថិតក្រោមច្បាប់ CORS។",
  ),
  "rss-feed-validator": both(
    "Checks the core RSS channel and item structure. Extension modules and every optional field need separate checks.",
    "ពិនិត្យរចនាសម្ព័ន្ធ channel និង item សំខាន់ៗរបស់ RSS។ ម៉ូឌុលបន្ថែម និងវាលជម្រើសត្រូវពិនិត្យដោយឡែក។",
  ),
  "atom-feed-validator": both(
    "Checks core Atom metadata, authorship, entries and links. Full RFC 4287 validation requires additional rules.",
    "ពិនិត្យទិន្នន័យមេ អ្នកនិពន្ធ ធាតុ និងតំណរបស់ Atom។ ការផ្ទៀងផ្ទាត់ RFC 4287 ពេញលេញត្រូវការច្បាប់បន្ថែម។",
  ),
};

function standard(slug: string) {
  if (slug.includes("-yaml") || slug.startsWith("yaml-"))
    return { label: both("YAML 1.2", "ស្តង់ដារ YAML 1.2"), url: "https://yaml.org/spec/1.2.2/" };
  if (slug.includes("-toml") || slug.startsWith("toml-"))
    return { label: both("TOML 1.0", "ស្តង់ដារ TOML 1.0"), url: "https://toml.io/en/v1.0.0" };
  if (["xml-to-json", "json-to-xml"].includes(slug))
    return { label: both("JSON RFC 8259", "ស្តង់ដារ JSON RFC 8259"), url: "https://www.rfc-editor.org/rfc/rfc8259" };
  if (slug.includes("excel"))
    return {
      label: both("Office Open XML ECMA-376", "ស្តង់ដារ Office Open XML ECMA-376"),
      url: "https://ecma-international.org/publications-and-standards/standards/ecma-376/",
    };
  if (slug === "xml-to-sql")
    return {
      label: both("PostgreSQL INSERT", "ពាក្យបញ្ជា INSERT របស់ PostgreSQL"),
      url: "https://www.postgresql.org/docs/current/sql-insert.html",
    };
  if (slug.includes("svg")) return { label: both("SVG 2", "ស្តង់ដារ SVG 2"), url: "https://www.w3.org/TR/SVG2/" };

  if (slug.includes("digital-signature"))
    return { label: both("XML Signature 1.1", "ស្តង់ដារ XML Signature 1.1"), url: "https://www.w3.org/TR/xmldsig-core1/" };
  if (slug.startsWith("xslt-") && slug !== "xslt-reference")
    return { label: both("XSLT 1.0", "ស្តង់ដារ XSLT 1.0"), url: "https://www.w3.org/TR/1999/REC-xslt-19991116" };

  if (slug.startsWith("xquery-")) return { label: both("XQuery 3.1", "ស្តង់ដារ XQuery 3.1"), url: "https://www.w3.org/TR/xquery-31/" };
  if (slug === "xslt-reference") return { label: both("XSLT 3.0", "ស្តង់ដារ XSLT 3.0"), url: "https://www.w3.org/TR/xslt-30/" };
  if (slug.includes("xsd") || slug === "xml-schema-analyzer")
    return { label: both("XSD 1.1 datatypes", "ប្រភេទទិន្នន័យ XSD 1.1"), url: "https://www.w3.org/TR/xmlschema11-2/" };
  if (slug === "xml-encoding-reference")
    return {
      label: both("IANA Character Sets", "សំណុំតួអក្សរ IANA"),
      url: "https://www.iana.org/assignments/character-sets/character-sets.xhtml",
    };
  if (slug.startsWith("xpath-"))
    return { label: both("XPath 1.0", "ស្តង់ដារ XPath 1.0"), url: "https://www.w3.org/TR/1999/REC-xpath-19991116/" };
  if (slug.startsWith("soap-")) return { label: both("SOAP 1.2", "ស្តង់ដារ SOAP 1.2"), url: "https://www.w3.org/TR/soap12-part1/" };
  if (slug.startsWith("rss-")) return { label: both("RSS 2.0", "ស្តង់ដារ RSS 2.0"), url: "https://www.rssboard.org/rss-specification" };
  if (slug.startsWith("atom-")) return { label: both("Atom Format", "ទម្រង់ Atom"), url: "https://www.rfc-editor.org/rfc/rfc4287" };
  if (slug.includes("sitemap"))
    return { label: both("Sitemaps protocol", "ពិធីការប្លង់វេបសាយ"), url: "https://www.sitemaps.org/protocol.html" };
  if (slug.includes("xml-rpc")) return { label: both("XML-RPC protocol", "ពិធីការ XML-RPC"), url: "https://xmlrpc.com/spec.md" };
  if (slug.startsWith("wsdl")) return { label: both("WSDL 2.0", "ស្តង់ដារ WSDL 2.0"), url: "https://www.w3.org/TR/wsdl20/" };
  if (["xml-encryption", "xml-decryption"].includes(slug))
    return { label: both("XML Encryption 1.1", "ស្តង់ដារ XML Encryption 1.1"), url: "https://www.w3.org/TR/xmlenc-core1/" };
  if (slug === "xml-canonicalization")
    return { label: both("Canonical XML 1.0", "ទម្រង់ Canonical XML 1.0"), url: "https://www.w3.org/TR/2001/REC-xml-c14n-20010315" };
  return namespaces;
}

export const xmlGuides: Record<string, Guide> = {
  ...editing,
  ...analysis,
  ...conversions,
  ...modelGuides,
  ...queries,
  ...generation,
  ...processing,
  ...security,
  ...integration,
  ...reference,
};
const recorded: Record<string, string[]> = expected;

const noResults = both("The search returned an empty matches list.", "ការស្វែងរកផ្ដល់បញ្ជី matches ទទេ។");
const errors: Record<string, DocText> = {
  ...Object.fromEntries(
    Object.entries(en.xmlTools.errors).map(([key, value]) => [
      key,
      both(value, kh.xmlTools.errors[key as keyof typeof kh.xmlTools.errors]),
    ]),
  ),
  sourceTooLong: both("'source' is too long.", "'source' វែងពេក។"),
  legacyXml: both("Invalid XML near line {{line}}: {{message}}", "XML មិនត្រឹមត្រូវនៅជិតបន្ទាត់ {{line}}៖ {{message}}"),
  legacyJson: both("Invalid JSON at line {{line}}, column {{col}}: {{message}}", "JSON មិនត្រឹមត្រូវនៅបន្ទាត់ {{line}} ជួរឈរ {{col}}៖ {{message}}"),
  noResults,
};

const allowed: Record<string, string[]> = {
  soapVersion: ["1.1", "1.2"],
  signatureAlgorithm: ["rsa", "ecdsa"],
  encryptionKey: ["64 hexadecimal characters"],
  rootName: ["1–64 ASCII alphanumeric characters, starting with A–Z"],
};

function examples(slug: string, fixture: XmlSample, index: number): DocExample[] {
  const description =
    slug === "xml-encryption" || slug === "xml-digital-signature-generator" || slug === "xml-to-excel"
      ? both(
          "The output shows verified contents. Ciphertext, signatures and workbook container bytes can vary.",
          "លទ្ធផលបង្ហាញខ្លឹមសារដែលបានផ្ទៀងផ្ទាត់។ បៃនៃទិន្នន័យអ៊ិនគ្រីប ហត្ថលេខា និងសៀវភៅបញ្ជីអាចខុសគ្នា។",
        )
      : undefined;
  const code = slug === "excel-to-xml" ? "sku,qty\nA01,2" : fixture.source;
  const instructions =
    slug === "excel-to-xml"
      ? both(
          "Enter these values in the first sheet of a new XLSX workbook and upload it.",
          "បញ្ចូលតម្លៃទាំងនេះក្នុងសន្លឹកដំបូងនៃ XLSX ថ្មី រួចផ្ទុកឯកសារ។",
        )
      : slug === "xml-digital-signature-generator"
        ? both(
            "Use a fresh P-256 PKCS#8 test key and set Signature Algorithm to ecdsa. The runner creates the key in memory.",
            "ប្រើសោតេស្ត P-256 PKCS#8 ថ្មី ហើយកំណត់ Signature Algorithm ជា ecdsa។ កម្មវិធីសាកល្បងបង្កើតសោក្នុងអង្គចងចាំ។",
          )
        : undefined;
  return [
    {
      title: index ? both("Advanced input", "ទិន្នន័យបញ្ចូលកម្រិតខ្ពស់") : both("Basic input", "ទិន្នន័យបញ្ចូលមូលដ្ឋាន"),
      code,
      description: instructions ?? description,
      output: recorded[slug][index],
    },
    ...(fixture.options
      ? [
          {
            title: both("Example field values", "តម្លៃវាលក្នុងឧទាហរណ៍"),
            code: JSON.stringify(fixture.options, null, 2),
            language: "json" as const,
          },
        ]
      : []),
  ];
}

export const XML_DOCS: ToolDoc[] = Object.entries(metadata).map(([slug, data]) => {
  const [overview, purpose, when, step, useCase, practice, securityNote, related, error, cause, fix] = xmlGuides[slug];
  const profile = XML_PROFILE_DOCS[slug];
  const fixture = xmlSamples[slug];
  const limitation = limits[slug] ?? (/^xml-to-(java|typescript|python|c-sharp|kotlin|go|php)$/.test(slug) ? models : undefined);
  const standardLink = standard(slug);
  const supported =
    profile?.supported ??
    limitation ??
    (standardLink === namespaces
      ? both(
          "Uses the browser's XML 1.0 parser with namespace-aware names and predefined character references.",
          "ប្រើកម្មវិធីញែក XML 1.0 របស់កម្មវិធីរុករក ដែលស្គាល់ឈ្មោះ namespace និងសេចក្ដីយោងតួអក្សរកំណត់ជាមុន។",
        )
      : both(...purpose));
  const options: {
    name: string;
    type?: string;
    default?: string | boolean | number;
    min?: number;
    max?: number;
    options?: { value: string }[];
  }[] = data.options;
  return {
    slug,
    overview: both(...overview),
    purpose: both(...purpose),
    whenToUse: both(...when),
    steps: [both(...step)],
    fields: options.map((field) => ({
      name: field.name,
      description:
        field.name === "source" || field.name === "input" || (field.name === "search" && slug.endsWith("-reference"))
          ? both(...step)
          : xmlFields[field.name],
      ...(field.default !== undefined ? { default: field.default === "" ? '""' : String(field.default) } : {}),
      ...(field.options
        ? { allowed: field.options.map((choice) => choice.value) }
        : field.type === "boolean"
          ? { allowed: ["true", "false"] }
          : field.min !== undefined
            ? { allowed: [`${field.min}–${field.max}`] }
            : allowed[field.name]
              ? { allowed: allowed[field.name] }
              : {}),
    })),
    examples: { basic: examples(slug, fixture, 0), advanced: examples(slug, advancedXmlSample(slug, fixture), 1) },
    useCases: [both(...useCase)],
    bestPractices: [both(...practice)],
    errors: [{ problem: errors[error], cause: both(...cause), fix: both(...fix) }],
    security: [both(...securityNote)],
    compatibility: [{ name: standardLink.label.en, support: supported, ...(profile ? { note: profile.unsupported } : {}) }],
    verify: [
      {
        label: both("Replay both examples from the frontend directory", "សាកឧទាហរណ៍ទាំងពីរពីថត frontend"),
        command: `node --import tsx scripts/verify-xml-tools.mjs --tool ${slug}`,
        language: "bash",
      },
      ...(fixture.xmlOutput
        ? [
            {
              label: both("Check the XML result saved as result.xml", "ពិនិត្យលទ្ធផល XML ដែលរក្សាទុកជា result.xml"),
              command: "xmllint --nonet --noout result.xml",
              language: "bash" as const,
            },
          ]
        : []),
    ],
    links: [xml, standardLink],
    related: [related],
    ...(profile || limitation ? { limitations: [profile?.unsupported ?? limitation!] } : {}),
  };
});
