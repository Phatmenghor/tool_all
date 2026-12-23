/* Bilingual guides for the XML engines currently shipped by the browser registry. */
import type { DocText, ToolDoc } from "../types";
import { xmlCopy as both, xmlFields } from "./copy";
import { xmlSamples } from "./samples";
import metadata from "./tools.json";

const xml = { label: both("XML 1.0", "ស្តង់ដារ XML 1.0"), url: "https://www.w3.org/TR/xml/" };
const namespaces = { label: both("Namespaces in XML", "namespace ក្នុង XML"), url: "https://www.w3.org/TR/xml-names/" };
const noDtd = both(
  "The XML parser disables DTD declarations and does not fetch external resources. Review any output before running it in another application.",
  "កម្មវិធីញែក XML បិទការប្រកាស DTD ហើយមិនទាញយកធនធានខាងក្រៅទេ។ ពិនិត្យលទ្ធផលមុនពេលដំណើរការវាក្នុងកម្មវិធីផ្សេង។",
);
const invalidXml = {
  problem: both("The tool reports invalid input.", "ឧបករណ៍បង្ហាញថាទិន្នន័យដែលបញ្ចូលមិនត្រឹមត្រូវ។"),
  cause: both(
    "The document is malformed, uses a DTD, or exceeds a processing limit.",
    "ឯកសារមានវាក្យសម្ពន្ធមិនត្រឹមត្រូវ ប្រើ DTD ឬលើសដែនកំណត់ដំណើរការ។",
  ),
  fix: both(
    "Try a smaller document with one root element and declared namespace prefixes.",
    "សាកល្បងឯកសារតូចជាងនេះ ដែលមានធាតុឫសតែមួយ និងប្រកាសបុព្វបទ namespace។",
  ),
};
const concepts: Record<string, DocText> = {
  "formatting-and-editing": both(
    "Review document layout or edit XML while keeping markup visible.",
    "ពិនិត្យទម្រង់ឯកសារ ឬកែសម្រួល XML ដោយបង្ហាញស្លាក XML។",
  ),
  "validation-and-analysis": both("Check a document before passing it to an XML consumer.", "ពិនិត្យឯកសារមុនបញ្ជូនវាទៅកម្មវិធីដែលប្រើ XML។"),
  conversion: both("Prepare data for a different format or generate a starter model.", "រៀបចំទិន្នន័យសម្រាប់ទម្រង់ផ្សេង ឬបង្កើតគំរូដំបូង។"),
  "query-and-transformation": both(
    "Locate or change selected data in a structured document.",
    "រកទីតាំង ឬកែទិន្នន័យដែលបានជ្រើសក្នុងឯកសារមានរចនាសម្ព័ន្ធ។",
  ),
  generation: both("Create an XML document for a new integration or fixture.", "បង្កើតឯកសារ XML សម្រាប់ការរួមបញ្ចូលប្រព័ន្ធថ្មី ឬទិន្នន័យសាកល្បង។"),
  "comparison-and-processing": both("Inspect or prepare XML documents for further processing.", "ពិនិត្យ ឬរៀបចំឯកសារ XML សម្រាប់កែច្នៃបន្ត។"),
  security: both("Inspect suspicious markup or protect selected XML data locally.", "ពិនិត្យស្លាកគួរឱ្យសង្ស័យ ឬការពារទិន្នន័យ XML នៅលើម៉ាស៊ីនរបស់អ្នក។"),
  "api-and-integration": both("Inspect XML exchanged by services and feed readers.", "ពិនិត្យ XML ដែលផ្លាស់ប្ដូររវាងសេវាកម្ម និងកម្មវិធីអានមតិព័ត៌មាន។"),
};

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

export const XML_DOCS: ToolDoc[] = Object.entries(metadata).map(([slug, data]) => {
  const example = xmlSamples[slug];
  const concept = concepts[data.group];
  const setting = example.options ? JSON.stringify(example.options, null, 2) : "";
  const limitation = limits[slug] ?? (/^xml-to-(java|typescript|python|c-sharp|kotlin|go|php)$/.test(slug) ? models : undefined);
  const relatedStandard = standard(slug);
  return {
    slug,
    overview: data.title,
    purpose: concept,
    whenToUse: concept,
    steps: [
      both("Open Tool and paste the sample input or your own data.", "បើកផ្ទាំងឧបករណ៍ រួចបិទភ្ជាប់ទិន្នន័យគំរូ ឬទិន្នន័យផ្ទាល់ខ្លួន។"),
      both("Set the input fields, run the tool, and inspect the result.", "កំណត់វាលបញ្ចូល ដំណើរការឧបករណ៍ ហើយពិនិត្យលទ្ធផល។"),
    ],
    fields: data.options.map((field) => ({
      name: field.name,
      description: xmlFields[field.name],
      ...("default" in field ? { default: String(field.default) } : {}),
    })),
    examples: {
      basic: [{ title: both("Sample input", "ទិន្នន័យបញ្ចូលគំរូ"), code: example.source, output: example.expected }],
      advanced: [
        setting
          ? { title: both("Sample settings", "ការកំណត់គំរូ"), code: setting, language: "json", output: example.expected }
          : {
              title: both("Check the sample with a local runner", "ពិនិត្យគំរូដោយកម្មវិធីនៅលើម៉ាស៊ីន"),
              code: "node --import tsx scripts/verify-xml-tools.mjs",
              language: "bash",
              output: example.expected,
            },
      ],
    },
    useCases: [concept],
    bestPractices: [
      both(
        "Keep a copy of the input and review the result before replacing the original.",
        "រក្សាច្បាប់ចម្លងទិន្នន័យដើម និងពិនិត្យលទ្ធផលមុនពេលជំនួសឯកសារដើម។",
      ),
    ],
    errors: [invalidXml],
    security: [noDtd],
    compatibility: [
      {
        name: relatedStandard.label.en,
        support: limitation ?? both("Uses browser XML 1.0 parsing and namespace rules.", "ប្រើច្បាប់ញែក XML 1.0 និង namespace របស់កម្មវិធីរុករក។"),
      },
    ],
    verify: [
      example.xmlOutput
        ? {
            label: both("Check a saved XML result", "ពិនិត្យលទ្ធផល XML ដែលបានរក្សាទុក"),
            command: "xmllint --nonet --noout result.xml",
            language: "bash",
          }
        : {
            label: both("Run the local engine examples", "ដំណើរការគំរូម៉ាស៊ីនកែច្នៃនៅលើម៉ាស៊ីន"),
            command: "node --import tsx scripts/verify-xml-tools.mjs",
            language: "bash",
          },
    ],
    links: [xml, relatedStandard],
    related: [slug === "xml-formatter" ? "xml-validator" : "xml-formatter"],
    ...(limitation ? { limitations: [limitation] } : {}),
  };
});
