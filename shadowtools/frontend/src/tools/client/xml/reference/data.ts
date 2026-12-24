/* Offline XML and namespace reference entries. */
export type Entry = readonly [term: string, en: string, kh: string, example?: string];

export const syntax: Entry[] = [
  [
    "XML declaration",
    "Declares the XML version and optionally the encoding and standalone status.",
    "ប្រកាសកំណែ XML ហើយអាចបញ្ជាក់កូដអក្សរ និងស្ថានភាព standalone។",
    '<?xml version="1.0" encoding="UTF-8"?>',
  ],
  [
    "Element",
    "A document has exactly one root element. Each start tag has a matching end tag or uses the empty-element form.",
    "ឯកសារមានធាតុឫសតែមួយ។ ស្លាកបើកនីមួយៗត្រូវមានស្លាកបិទដែលត្រូវគ្នា ឬប្រើទម្រង់ធាតុទទេ។",
    "<root><item/></root>",
  ],
  [
    "Attribute",
    "Attribute values require single or double quotes. An element cannot repeat an expanded attribute name.",
    "តម្លៃគុណលក្ខណៈត្រូវដាក់ក្នុងសញ្ញាសម្រង់ទោល ឬទ្វេ។ ឈ្មោះពេញនៃគុណលក្ខណៈមិនអាចស្ទួនក្នុងធាតុតែមួយទេ។",
    '<item status="ready"/>',
  ],
  [
    "Entity references",
    "The five predefined entities stand for &, <, >, apostrophe and quotation mark.",
    "entity កំណត់ជាមុនទាំងប្រាំតំណាងឱ្យ &, <, >, សញ្ញាអព្ភន្តរសញ្ញា និងសញ្ញាសម្រង់។",
    "&amp; &lt; &gt; &apos; &quot;",
  ],
  [
    "Character reference",
    "Use a decimal or hexadecimal Unicode code point for an allowed XML character.",
    "ប្រើលេខកូដ Unicode គោលដប់ ឬគោលដប់ប្រាំមួយសម្រាប់តួអក្សរដែល XML អនុញ្ញាត។",
    "&#65; &#x41;",
  ],
  [
    "CDATA",
    "Treats markup-like text as character data. The sequence ]]> closes the section.",
    "ចាត់ទុកអត្ថបទដែលមើលទៅដូចស្លាកជាទិន្នន័យអត្ថបទ។ លំដាប់ ]]> បិទផ្នែកនេះ។",
    "<![CDATA[tea & rice]]>",
  ],
  [
    "Comment",
    "A comment may occur inside or outside the root. Its content cannot contain two consecutive hyphens.",
    "មតិយោបល់អាចនៅក្នុង ឬក្រៅធាតុឫស។ ខ្លឹមសារមិនអាចមានសញ្ញាដកជាប់គ្នាពីរបានទេ។",
    "<!-- review this order -->",
  ],
  [
    "Processing instruction",
    "Supplies target-specific information to an application. XML is a reserved target name.",
    "ផ្ដល់ព័ត៌មានជាក់លាក់តាមឈ្មោះគោលដៅទៅកម្មវិធី។ ឈ្មោះគោលដៅ XML ត្រូវបានរក្សាទុក។",
    "<?display mode=compact?>",
  ],
  [
    "White space",
    "XML normalizes line endings. Applications may interpret other whitespace according to their content model and xml:space.",
    "XML កែទម្រង់ចុងបន្ទាត់ឱ្យស្របគ្នា។ កម្មវិធីអាចបកស្រាយចន្លោះផ្សេងៗតាមគំរូខ្លឹមសារ និង xml:space។",
    '<p xml:space="preserve"> tea </p>',
  ],
  [
    "DOCTYPE",
    "Associates a document with an internal or external document type declaration. The XML workspace disables DTD processing.",
    "ភ្ជាប់ឯកសារជាមួយការប្រកាសប្រភេទឯកសារខាងក្នុង ឬខាងក្រៅ។ ផ្ទាំងការងារ XML បិទការដំណើរការ DTD។",
    "<!DOCTYPE order>",
  ],
];

export const namespaces: Entry[] = [
  [
    "xmlns",
    "Declares the default namespace for unprefixed element names in scope.",
    "ប្រកាស namespace លំនាំដើមសម្រាប់ឈ្មោះធាតុគ្មានបុព្វបទក្នុងវិសាលភាព។",
    '<order xmlns="urn:orders"/>',
  ],
  [
    "xmlns:prefix",
    "Binds a prefix to a namespace identifier for the declaring element and its descendants.",
    "ភ្ជាប់បុព្វបទទៅអត្តសញ្ញាណ namespace សម្រាប់ធាតុដែលប្រកាស និងធាតុកូនចៅរបស់វា។",
    '<o:order xmlns:o="urn:orders"/>',
  ],
  [
    "Expanded name",
    "Consists of a namespace identifier and a local name. Prefix spelling is independent of identity.",
    "រួមមានអត្តសញ្ញាណ namespace និងឈ្មោះមូលដ្ឋាន។ ការសរសេរបុព្វបទមិនកំណត់អត្តសញ្ញាណទេ។",
    "{urn:orders}order",
  ],
  [
    "Attribute namespace",
    "An unprefixed attribute does not inherit the default element namespace.",
    "គុណលក្ខណៈគ្មានបុព្វបទមិនទទួល namespace លំនាំដើមរបស់ធាតុទេ។",
    '<item xmlns="urn:orders" id="1"/>',
  ],
  [
    "Undeclaration",
    "An empty default namespace declaration restores unqualified element names in its scope.",
    "ការប្រកាស namespace លំនាំដើមទទេ ស្ដារឈ្មោះធាតុដែលគ្មាន namespace ក្នុងវិសាលភាពរបស់វា។",
    '<a xmlns="urn:a"><b xmlns=""/></a>',
  ],
  [
    "xml",
    "The xml prefix is fixed to the XML namespace. It is used by xml:lang, xml:space, xml:base and xml:id.",
    "បុព្វបទ xml ត្រូវបានកំណត់ជាប់នឹង namespace របស់ XML។ វាប្រើក្នុង xml:lang, xml:space, xml:base និង xml:id។",
    '<p xml:lang="km"/>',
  ],
  [
    "xmlns reserved prefix",
    "Namespace declarations use a reserved prefix and namespace identifier.",
    "ការប្រកាស namespace ប្រើបុព្វបទ និងអត្តសញ្ញាណ namespace ដែលបានរក្សាទុក។",
    "http://www.w3.org/2000/xmlns/",
  ],
];
