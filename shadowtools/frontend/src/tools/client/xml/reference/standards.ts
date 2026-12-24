/* Offline schema, protocol and encoding reference entries. */
import type { Entry } from "./data";

export const xsd: Entry[] = [
  [
    "anyType anySimpleType anyAtomicType",
    "The roots of the schema type hierarchy. anyType can describe complex content; the other two constrain simple or atomic values.",
    "ឫសនៃឋានានុក្រមប្រភេទ schema។ anyType អាចពណ៌នាខ្លឹមសារស្មុគស្មាញ។ ប្រភេទពីរផ្សេងទៀតកំណត់តម្លៃសាមញ្ញ ឬអាតូម។",
  ],
  [
    "string normalizedString token language Name NCName NMTOKEN NMTOKENS",
    "String-derived types constrain whitespace and the lexical form of names or tokens.",
    "ប្រភេទដែលបន្តពី string កំណត់ចន្លោះ និងទម្រង់អក្សររបស់ឈ្មោះ ឬ token។",
  ],
  [
    "ID IDREF IDREFS ENTITY ENTITIES",
    "These types describe identifiers, identifier references and references to unparsed entities.",
    "ប្រភេទទាំងនេះពណ៌នាអត្តសញ្ញាណ សេចក្ដីយោងអត្តសញ្ញាណ និងសេចក្ដីយោង entity ដែលមិនត្រូវបានញែក។",
  ],
  [
    "decimal integer nonPositiveInteger negativeInteger long int short byte nonNegativeInteger unsignedLong unsignedInt unsignedShort unsignedByte positiveInteger",
    "Integer types derive from decimal and constrain range. Unsigned types exclude negative values.",
    "ប្រភេទចំនួនគត់បន្តពី decimal និងកំណត់ជួរតម្លៃ។ ប្រភេទ unsigned មិនមានតម្លៃអវិជ្ជមានទេ។",
  ],
  [
    "float double boolean",
    "Floating-point types include INF, -INF and NaN. The boolean lexical forms are true, false, 1 and 0.",
    "ប្រភេទលេខទសភាគអណ្ដែតរួមមាន INF, -INF និង NaN។ ទម្រង់អក្សររបស់ boolean គឺ true, false, 1 និង 0។",
  ],
  [
    "duration yearMonthDuration dayTimeDuration dateTime dateTimeStamp time date gYearMonth gYear gMonthDay gDay gMonth",
    "Temporal types represent durations, timestamps and calendar fragments. dateTimeStamp requires a timezone.",
    "ប្រភេទពេលវេលាតំណាងឱ្យរយៈពេល កាលបរិច្ឆេទនិងម៉ោង និងផ្នែកប្រតិទិន។ dateTimeStamp តម្រូវឱ្យមានតំបន់ម៉ោង។",
  ],
  [
    "hexBinary base64Binary anyURI QName NOTATION",
    "Binary encodings, URI references, expanded names and notation names use different lexical rules.",
    "កូដគោលពីរ សេចក្ដីយោង URI ឈ្មោះពេញ និងឈ្មោះ notation ប្រើច្បាប់សរសេរផ្សេងគ្នា។",
  ],
  [
    "length minLength maxLength pattern enumeration whiteSpace",
    "Length facets constrain size. pattern constrains lexical forms, enumeration constrains values, and whiteSpace controls normalization.",
    "លក្ខខណ្ឌប្រវែងកំណត់ទំហំ។ pattern កំណត់ទម្រង់អក្សរ enumeration កំណត់តម្លៃ ហើយ whiteSpace គ្រប់គ្រងការសម្រួលចន្លោះ។",
    '<xs:enumeration value="ready"/>',
  ],
  [
    "minInclusive minExclusive maxInclusive maxExclusive totalDigits fractionDigits",
    "Boundary facets constrain ordered values. Digit facets restrict decimal precision and fractional digits.",
    "លក្ខខណ្ឌព្រំដែនកំណត់តម្លៃដែលអាចតម្រៀបបាន។ លក្ខខណ្ឌខ្ទង់កំណត់ភាពជាក់លាក់ និងខ្ទង់ក្រោយក្បៀស។",
    '<xs:minInclusive value="0"/>',
  ],
  [
    "assertion explicitTimezone",
    "XSD 1.1 assertion facets test values with XPath. explicitTimezone requires, prohibits or permits a timezone.",
    "លក្ខខណ្ឌ assertion ក្នុង XSD 1.1 ពិនិត្យតម្លៃដោយ XPath។ explicitTimezone តម្រូវ ហាម ឬអនុញ្ញាតតំបន់ម៉ោង។",
  ],
  [
    "sequence choice all",
    "Use a sequence for ordered particles, a choice for alternatives, or all for permitted permutations.",
    "ប្រើ sequence សម្រាប់ធាតុមានលំដាប់ choice សម្រាប់ជម្រើស និង all សម្រាប់លំដាប់ដែលអាចប្ដូរបាន។",
  ],
];

export const dtd: Entry[] = [
  [
    "DOCTYPE",
    "Identifies the root name and any internal subset or external identifier.",
    "បញ្ជាក់ឈ្មោះធាតុឫស និងសំណុំរងខាងក្នុង ឬអត្តសញ្ញាណខាងក្រៅ។",
    "<!DOCTYPE order [<!ELEMENT order EMPTY>]>",
  ],
  [
    "ELEMENT",
    "Declares an element content model using EMPTY, ANY, named particles, or mixed content with #PCDATA.",
    "ប្រកាសគំរូខ្លឹមសាររបស់ធាតុដោយប្រើ EMPTY, ANY, ធាតុមានឈ្មោះ ឬខ្លឹមសារចម្រុះជាមួយ #PCDATA។",
    "<!ELEMENT order (item+)>",
  ],
  [
    "ATTLIST",
    "Declares attribute names, types and defaulting rules such as #REQUIRED, #IMPLIED and #FIXED.",
    "ប្រកាសឈ្មោះ ប្រភេទ និងច្បាប់លំនាំដើមរបស់គុណលក្ខណៈ ដូចជា #REQUIRED, #IMPLIED និង #FIXED។",
    "<!ATTLIST item sku CDATA #REQUIRED>",
  ],
  [
    "ENTITY",
    "Declares a general or parameter entity. A safe processor may disable resolution entirely.",
    "ប្រកាស entity ទូទៅ ឬ entity ប៉ារ៉ាម៉ែត្រ។ កម្មវិធីដែលមានសុវត្ថិភាពអាចបិទការដោះស្រាយទាំងស្រុង។",
  ],
  ["NOTATION", "Declares the name and external identification of a notation.", "ប្រកាសឈ្មោះ និងអត្តសញ្ញាណខាងក្រៅរបស់ notation។"],
  [
    "Conditional sections",
    "INCLUDE and IGNORE apply to sections in external subsets and external parameter entities.",
    "INCLUDE និង IGNORE អនុវត្តលើផ្នែកនៃសំណុំរងខាងក្រៅ និង entity ប៉ារ៉ាម៉ែត្រខាងក្រៅ។",
  ],
];

export const soap: Entry[] = [
  [
    "Envelope",
    "The top-level element establishes the SOAP version through its namespace.",
    "ធាតុកំពូលកំណត់កំណែ SOAP តាម namespace របស់វា។",
    "http://www.w3.org/2003/05/soap-envelope",
  ],
  [
    "Header",
    "Optional processing metadata precedes Body. Header blocks can specify a role and mustUnderstand.",
    "ទិន្នន័យមេជាជម្រើសដាក់នៅមុខ Body។ ប្លុក Header អាចបញ្ជាក់ role និង mustUnderstand។",
  ],
  ["Body", "Carries application data or a SOAP fault.", "ផ្ទុកទិន្នន័យកម្មវិធី ឬកំហុស SOAP។", '<s:Body><m:GetOrder xmlns:m="urn:orders"/></s:Body>'],
  [
    "Fault",
    "SOAP 1.2 uses Code and Reason plus optional Node, Role and Detail. SOAP 1.1 uses faultcode, faultstring and optional faultactor and detail.",
    "SOAP 1.2 ប្រើ Code និង Reason រួមទាំង Node, Role និង Detail ជាជម្រើស។ SOAP 1.1 ប្រើ faultcode, faultstring និង faultactor និង detail ជាជម្រើស។",
  ],
  [
    "SOAP over HTTP",
    "SOAP 1.2 commonly uses application/soap+xml. SOAP 1.1 uses text/xml and the SOAPAction header for its HTTP binding.",
    "SOAP 1.2 ជាទូទៅប្រើ application/soap+xml។ SOAP 1.1 ប្រើ text/xml និងបឋមកថា SOAPAction សម្រាប់ការភ្ជាប់ HTTP។",
  ],
];

export const wsdl: Entry[] = [
  [
    "WSDL 1.1 definitions / WSDL 2.0 description",
    "The root declares the WSDL edition and the target namespace of named components.",
    "ធាតុឫសប្រកាសកំណែ WSDL និង namespace គោលដៅនៃសមាសភាគមានឈ្មោះ។",
  ],
  ["types", "Holds type definitions, commonly XML Schema declarations.", "ផ្ទុកនិយមន័យប្រភេទ ដែលជាញឹកញាប់ជាការប្រកាស XML Schema។"],
  [
    "message / part",
    "WSDL 1.1 names abstract messages and their parts. A part may reference a schema element or type.",
    "WSDL 1.1 ដាក់ឈ្មោះសារអរូបី និងផ្នែករបស់វា។ ផ្នែកអាចយោងធាតុ ឬប្រភេទ schema។",
  ],
  [
    "portType / interface",
    "Groups abstract operations. WSDL 2.0 uses interface where WSDL 1.1 uses portType.",
    "ដាក់ប្រតិបត្តិការអរូបីជាក្រុម។ WSDL 2.0 ប្រើ interface នៅកន្លែងដែល WSDL 1.1 ប្រើ portType។",
  ],
  ["binding", "Associates abstract operations with a protocol and message format.", "ភ្ជាប់ប្រតិបត្តិការអរូបីជាមួយពិធីការ និងទម្រង់សារ។"],
  [
    "service / port / endpoint",
    "A service groups concrete addresses. WSDL 1.1 calls them ports and WSDL 2.0 calls them endpoints.",
    "សេវាកម្មដាក់អាសយដ្ឋានជាក់ស្ដែងជាក្រុម។ WSDL 1.1 ហៅថា port ហើយ WSDL 2.0 ហៅថា endpoint។",
  ],
  [
    "import / include",
    "External references connect related descriptions. An offline inspector can list references without loading them.",
    "សេចក្ដីយោងខាងក្រៅភ្ជាប់សេចក្ដីពណ៌នាដែលពាក់ព័ន្ធ។ ឧបករណ៍ពិនិត្យក្រៅបណ្ដាញអាចរាយសេចក្ដីយោងដោយមិនផ្ទុកវា។",
  ],
];

export const encoding: Entry[] = [
  [
    "UTF-8",
    "Unicode encoding with one to four bytes per scalar value. XML processors must accept it.",
    "កូដ Unicode ដែលប្រើពីមួយដល់បួនបៃក្នុងមួយតម្លៃស្កាលែរ។ កម្មវិធី XML ត្រូវទទួលស្គាល់វា។",
    "EF BB BF",
  ],
  [
    "UTF-16 / UTF-16BE / UTF-16LE",
    "Uses 16-bit code units and surrogate pairs. A BOM distinguishes the byte order in UTF-16.",
    "ប្រើឯកតាកូដ ១៦ ប៊ីត និងគូ surrogate។ BOM បែងចែកលំដាប់បៃក្នុង UTF-16។",
    "FE FF / FF FE",
  ],
  [
    "Encoding declaration",
    "Matches the byte encoding of the external entity. Pasted text gives you characters and no evidence about the original bytes.",
    "ត្រូវតែស្របនឹងកូដបៃនៃ entity ខាងក្រៅ។ អត្ថបទដែលបានបិទភ្ជាប់ផ្ដល់តួអក្សរ ប៉ុន្តែមិនផ្ដល់ព័ត៌មានអំពីបៃដើមទេ។",
    '<?xml version="1.0" encoding="UTF-8"?>',
  ],
  [
    "US-ASCII",
    "Seven-bit repertoire. Use character references for XML characters unavailable in the byte repertoire.",
    "សំណុំតួអក្សរ ៧ ប៊ីត។ ប្រើសេចក្ដីយោងតួអក្សរសម្រាប់តួអក្សរ XML ដែលគ្មានក្នុងសំណុំបៃ។",
  ],
  [
    "ISO-8859-1 / Windows-1252",
    "Legacy encodings with different mappings in the 0x80–0x9F range. The encoding label and decoder determine the interpretation.",
    "កូដអក្សរចាស់ដែលមានការផ្គូផ្គងខុសគ្នាក្នុងជួរ 0x80–0x9F។ ស្លាកកូដ និងកម្មវិធីបកកូដកំណត់ការបកស្រាយ។",
  ],
  [
    "BOM",
    "A leading byte sequence used as an encoding signature. When available, inspect the original bytes before declaring an encoding.",
    "លំដាប់បៃនៅខាងដើមដែលប្រើជាសញ្ញាសម្គាល់កូដអក្សរ។ បើមានបៃដើម សូមពិនិត្យវាមុនពេលប្រកាសកូដអក្សរ។",
  ],
];
