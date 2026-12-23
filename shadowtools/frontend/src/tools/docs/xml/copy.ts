/* Bilingual XML parameter descriptions shared by the workspace seed and documentation. */
import type { DocText } from "../types";

export const xmlCopy = (en: string, kh: string): DocText => ({ en, kh });

export const xmlFields: Record<string, DocText> = {
  source: xmlCopy("Paste the input document or text.", "បិទភ្ជាប់ឯកសារ ឬអត្ថបទដែលត្រូវដំណើរការ។"),
  other: xmlCopy("Paste the second XML document.", "បិទភ្ជាប់ឯកសារ XML ទីពីរ។"),
  indent: xmlCopy("Number of spaces to add per nesting level.", "ចំនួនចន្លោះសម្រាប់ការចូលបន្ទាត់ក្នុងមួយស្រទាប់។"),
  stripLayout: xmlCopy("Remove whitespace between elements in element-only content.", "ដកចន្លោះរវាងធាតុក្នុងផ្នែកដែលមានតែធាតុ។"),
  sortAttributes: xmlCopy("Sort attributes by qualified name.", "តម្រៀបគុណលក្ខណៈតាមឈ្មោះពេញ។"),
  preserveCdata: xmlCopy(
    "Keep CDATA sections instead of writing their contents as escaped text.",
    "រក្សាផ្នែក CDATA ជំនួសការសរសេរខ្លឹមសារជាអត្ថបទដែលបានបម្លែងតួអក្សរពិសេស។",
  ),
  prefix: xmlCopy("Namespace prefix. Leave blank for the default namespace.", "បុព្វបទ namespace។ ទុកឱ្យទទេសម្រាប់ namespace លំនាំដើម។"),
  namespace: xmlCopy("Namespace identifier to declare on the root.", "អត្តសញ្ញាណ namespace ដែលត្រូវប្រកាសលើធាតុឫស។"),
  element: xmlCopy("Qualified element name, including its prefix when present.", "ឈ្មោះពេញរបស់ធាតុ រួមទាំងបុព្វបទបើមាន។"),
  attribute: xmlCopy("Attribute name to read or edit.", "ឈ្មោះគុណលក្ខណៈដែលត្រូវអាន ឬកែសម្រួល។"),
  value: xmlCopy("Text to write into the result.", "អត្ថបទដែលត្រូវសរសេរចូលក្នុងលទ្ធផល។"),
  expression: xmlCopy("XPath 1.0 expression to evaluate.", "កន្សោម XPath 1.0 ដែលត្រូវវាយតម្លៃ។"),
  search: xmlCopy("Literal text to find in character data.", "អត្ថបទដើមដែលត្រូវស្វែងរកក្នុងខ្លឹមសារអត្ថបទ។"),
  names: xmlCopy(
    "Comma-separated local names of elements and attributes to mask.",
    "ឈ្មោះមូលដ្ឋានរបស់ធាតុ និងគុណលក្ខណៈដែលត្រូវបិទបាំង ដោយបំបែកនឹងសញ្ញាក្បៀស។",
  ),
  comments: xmlCopy("Include comments in canonical output.", "បញ្ចូលមតិយោបល់ក្នុងលទ្ធផល Canonical XML។"),
  encryptionKey: xmlCopy("A raw AES-256 key as 64 hexadecimal characters.", "សោ AES-256 ដើមជាតួអក្សរគោលដប់ប្រាំមួយចំនួន ៦៤ តួ។"),
  root: xmlCopy("Name for the root element of the output.", "ឈ្មោះសម្រាប់ធាតុឫសនៃលទ្ធផល។"),
  row: xmlCopy("Name for each row element.", "ឈ្មោះសម្រាប់ធាតុជួរដេកនីមួយៗ។"),
  rootName: xmlCopy("Model name beginning with an uppercase ASCII letter.", "ឈ្មោះគំរូដែលចាប់ផ្ដើមដោយអក្សរធំ ASCII។"),
  protect: xmlCopy("Prefix formula-like CSV values with an apostrophe.", "បន្ថែមសញ្ញាអព្ភន្តរសញ្ញានៅពីមុខតម្លៃ CSV ដែលមានទម្រង់ដូចរូបមន្ត។"),
  soapVersion: xmlCopy("SOAP envelope version, 1.1 or 1.2.", "កំណែស្រោម SOAP គឺ 1.1 ឬ 1.2។"),
  endpoint: xmlCopy("HTTP or HTTPS endpoint used in the generated curl command.", "ចំណុចចូលប្រើ HTTP ឬ HTTPS សម្រាប់ពាក្យបញ្ជា curl ដែលបានបង្កើត។"),
  response: xmlCopy("Paste the SOAP response to inspect it locally.", "បិទភ្ជាប់ចម្លើយ SOAP ដើម្បីពិនិត្យនៅលើម៉ាស៊ីនរបស់អ្នក។"),
  title: xmlCopy("Feed title.", "ចំណងជើងមតិព័ត៌មាន។"),
  link: xmlCopy("Absolute URI of the site or feed.", "URI ពេញលេញរបស់វេបសាយ ឬមតិព័ត៌មាន។"),
  author: xmlCopy("Name of the feed author.", "ឈ្មោះអ្នកនិពន្ធមតិព័ត៌មាន។"),
  updated: xmlCopy("Update time as an RFC 3339 timestamp.", "ពេលកែប្រែជាទម្រង់កាលបរិច្ឆេទ និងម៉ោង RFC 3339។"),
  method: xmlCopy("XML-RPC method name.", "ឈ្មោះ method របស់ XML-RPC។"),
  table: xmlCopy("PostgreSQL table name.", "ឈ្មោះតារាង PostgreSQL។"),
  count: xmlCopy("Number of sample records.", "ចំនួនកំណត់ត្រាគំរូ។"),
  attributes: xmlCopy("Include XML attributes as JSON keys beginning with @.", "បញ្ចូលគុណលក្ខណៈ XML ជាសោ JSON ដែលចាប់ផ្ដើមដោយ @។"),
  autoTypes: xmlCopy("Infer numbers and booleans from XML text.", "សម្គាល់លេខ និងតម្លៃពិតឬមិនពិតពីអត្ថបទ XML។"),
  declaration: xmlCopy("Include the XML declaration.", "បញ្ចូលការប្រកាស XML។"),
};
