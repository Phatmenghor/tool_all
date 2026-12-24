/* Bilingual implementation profiles shared by the XML workspace and guides. */
import type { DocText } from "../types";

interface XmlProfileDoc {
  supported: DocText;
  unsupported: DocText;
}

const xslt: XmlProfileDoc = {
  supported: {
    en: "XSLT 1.0 with one template matching /, unnamespaced literal result elements and static attributes. The interpreter supports xsl:value-of, xsl:text, xsl:if and xsl:for-each. XPath paths allow at most eight child or descendant steps, name tests, *, ., @attributes, text() and positive numeric predicates. value-of also accepts count(path). Optional xsl:output supports XML with the declaration omitted. The result must have one XML root.",
    kh: "គាំទ្រ XSLT 1.0 ដែលមាន template មួយត្រូវនឹង / ធាតុលទ្ធផលថេរគ្មាន namespace និងគុណលក្ខណៈថេរ។ អាចប្រើ xsl:value-of, xsl:text, xsl:if និង xsl:for-each។ ផ្លូវ XPath អាចមានរហូតដល់ប្រាំបីជំហានកូន ឬកូនចៅ ដោយប្រើឈ្មោះ *, ., @attributes, text() និងលក្ខខណ្ឌលេខវិជ្ជមាន។ value-of អាចប្រើ count(path)។ xsl:output ជាជម្រើស សម្រាប់ XML ដែលរំលងការប្រកាស XML។ លទ្ធផលត្រូវមានធាតុឫសតែមួយ។",
  },
  unsupported: {
    en: "Imports, includes, document(), extension functions, xsl:apply-templates, named templates, variables, parameters, sorting, computed attributes, namespace-qualified result markup and HTML or text output are outside this profile. General XPath expressions and XSLT 2.0 or 3.0 require a full processor.",
    kh: "ទម្រង់នេះមិនទទួលការនាំចូល ការរួមបញ្ចូល document() អនុគមន៍បន្ថែម xsl:apply-templates, template មានឈ្មោះ អថេរ ប៉ារ៉ាម៉ែត្រ ការតម្រៀប គុណលក្ខណៈគណនា ស្លាកលទ្ធផលមាន namespace ឬលទ្ធផល HTML និងអត្ថបទទេ។ កន្សោម XPath ទូទៅ និង XSLT 2.0 ឬ 3.0 ត្រូវការកម្មវិធីដំណើរការពេញលេញ។",
  },
};

const dtdGrammar: DocText = {
  en: "Separate DTD declaration text with comments, ELEMENT declarations using EMPTY, ANY, (#PCDATA), flat mixed content or an exact comma-separated child sequence, plus ATTLIST declarations for CDATA attributes with #REQUIRED or #IMPLIED.",
  kh: "ប្រើអត្ថបទប្រកាស DTD ដាច់ដោយឡែក ដែលអាចមានមតិយោបល់ ការប្រកាស ELEMENT ជា EMPTY, ANY, (#PCDATA) ខ្លឹមសារចម្រុះសាមញ្ញ ឬលំដាប់កូនថេរបំបែកដោយក្បៀស និងការប្រកាស ATTLIST សម្រាប់គុណលក្ខណៈ CDATA ដែលមាន #REQUIRED ឬ #IMPLIED។",
};
const dtdExcluded: DocText = {
  en: "DOCTYPE wrappers, external identifiers, ENTITY and NOTATION declarations, parameter entities, conditional sections, nested or quantified element sequences, choice groups, attribute enumerations and default values are outside this profile.",
  kh: "ទម្រង់នេះមិនទទួលស្រោម DOCTYPE អត្តសញ្ញាណខាងក្រៅ ការប្រកាស ENTITY និង NOTATION, parameter entity, ផ្នែកមានលក្ខខណ្ឌ លំដាប់ធាតុជាន់គ្នា ឬមានកំណត់ចំនួន ក្រុមជម្រើស បញ្ជីតម្លៃគុណលក្ខណៈ និងតម្លៃលំនាំដើមទេ។",
};
const inferenceExcluded: DocText = {
  en: "Namespace declarations, namespace-qualified elements and attributes are rejected. The inference does not recover intended ordering, required attributes, exact cardinalities, data types, or constraints from one sample.",
  kh: "ឧបករណ៍បដិសេធការប្រកាស namespace និងធាតុឬគុណលក្ខណៈដែលមាន namespace។ គំរូតែមួយមិនអាចកំណត់លំដាប់ដែលអ្នកចង់បាន គុណលក្ខណៈចាំបាច់ ចំនួនជាក់លាក់ ប្រភេទទិន្នន័យ ឬលក្ខខណ្ឌផ្ទៀងផ្ទាត់បានទេ។",
};

/** Profile descriptions indexed by the actual workspace slug. */
export const XML_PROFILE_DOCS: Readonly<Partial<Record<string, XmlProfileDoc>>> = {
  "xml-schema-xsd-validator": {
    supported: {
      en: "No-target-namespace schemas with named elements, inline complex types, flat sequence or choice groups, mixed content, element occurrences, and optional or required attributes. Built-in simple types are string, boolean, decimal, integer and int. Choice branches occur once per choice selection.",
      kh: "គាំទ្រ XSD គ្មាន target namespace ដែលមានធាតុមានឈ្មោះ ប្រភេទស្មុគស្មាញប្រកាសនៅនឹងកន្លែង ក្រុម sequence ឬ choice មួយជាន់ ខ្លឹមសារចម្រុះ កំណត់ចំនួនធាតុ និងគុណលក្ខណៈជាជម្រើស ឬចាំបាច់។ ប្រភេទសាមញ្ញមាន string, boolean, decimal, integer និង int។ សាខា choice កើតឡើងម្តងក្នុងការជ្រើសនីមួយៗ។",
    },
    unsupported: {
      en: "Imports, includes, targetNamespace, element references, custom types, simpleContent, type derivation, facets, xs:all, nested groups, wildcards, identity constraints and XSD 1.1 assertions are rejected.",
      kh: "ឧបករណ៍បដិសេធការនាំចូល ការរួមបញ្ចូល targetNamespace សេចក្តីយោងធាតុ ប្រភេទផ្ទាល់ខ្លួន simpleContent ការបង្កើតប្រភេទពីប្រភេទមេ លក្ខខណ្ឌកំណត់តម្លៃ xs:all ក្រុមជាន់គ្នា wildcard លក្ខខណ្ឌអត្តសញ្ញាណ និង assertion របស់ XSD 1.1។",
    },
  },
  "xml-schema-xsd-generator": {
    supported: {
      en: "Infers an XSD from an unnamespaced XML sample. It groups child names into optional repeating choices, marks observed mixed text, and emits optional string attributes. String leaves with attributes use simpleContent.",
      kh: "ប៉ាន់ស្មាន XSD ពីគំរូ XML គ្មាន namespace។ វាដាក់ឈ្មោះកូនក្នុងក្រុម choice ដែលអាចរំលង និងកើតម្តងទៀត សម្គាល់អត្ថបទចម្រុះដែលបានឃើញ និងបង្កើតគុណលក្ខណៈ string ជាជម្រើស។ ធាតុស្លឹក string ដែលមានគុណលក្ខណៈប្រើ simpleContent។",
    },
    unsupported: inferenceExcluded,
  },
  "xml-dtd-generator": {
    supported: {
      en: "Infers element declarations by name from an unnamespaced XML sample. Leaves use (#PCDATA), parents use flat mixed content, and observed attributes become CDATA #IMPLIED.",
      kh: "ប៉ាន់ស្មានការប្រកាសធាតុតាមឈ្មោះពីគំរូ XML គ្មាន namespace។ ធាតុស្លឹកប្រើ (#PCDATA) ធាតុមេប្រើខ្លឹមសារចម្រុះសាមញ្ញ ហើយគុណលក្ខណៈដែលបានឃើញក្លាយជា CDATA #IMPLIED។",
    },
    unsupported: inferenceExcluded,
  },
  "xml-dtd-validator": { supported: dtdGrammar, unsupported: dtdExcluded },
  "xml-sample-generator-from-dtd": {
    supported: {
      en: dtdGrammar.en + " Supply a root or use the first declared element.",
      kh: dtdGrammar.kh + " អាចកំណត់ឫស ឬប្រើធាតុដែលប្រកាសមុនគេ។",
    },
    unsupported: {
      en: dtdExcluded.en + " Required recursive child sequences cannot produce a finite sample.",
      kh: dtdExcluded.kh + " លំដាប់កូនចាំបាច់ដែលយោងត្រឡប់មកខ្លួនឯងមិនអាចបង្កើតគំរូមានទីបញ្ចប់បានទេ។",
    },
  },
  "xml-sample-generator-from-xsd": {
    supported: {
      en: "Uses one global element of a no-target-namespace schema. Supports inline sequence, all and choice groups with a default single occurrence and child minimums from zero through four, and the built-ins string, boolean, decimal, integer, int and date. A supported typed leaf can supply a fixed or default value.",
      kh: "ប្រើធាតុសកលតែមួយក្នុង XSD គ្មាន target namespace។ គាំទ្រក្រុម sequence, all និង choice ដែលប្រកាសនៅនឹងកន្លែង និងកើតម្តងតាមលំនាំដើម ដោយកូនមានចំនួនអប្បបរមាពីសូន្យដល់បួន ព្រមទាំងប្រភេទ string, boolean, decimal, integer, int និង date។ ធាតុស្លឹកដែលមានប្រភេទគាំទ្រអាចកំណត់តម្លៃថេរ ឬលំនាំដើម។",
    },
    unsupported: {
      en: "Imports, includes, references, multiple global elements, named or derived types, facets, attributes, complex-content extensions, nested compositors and group repetition constraints are outside this profile.",
      kh: "ទម្រង់នេះមិនទទួលការនាំចូល ការរួមបញ្ចូល សេចក្តីយោង ធាតុសកលច្រើន ប្រភេទមានឈ្មោះ ឬបន្តពីប្រភេទមេ លក្ខខណ្ឌកំណត់តម្លៃ គុណលក្ខណៈ ការពង្រីក complexContent ក្រុមជាន់គ្នា និងការកំណត់ចំនួនដងកើតឡើងរបស់ក្រុមទេ។",
    },
  },
  "xquery-tester": {
    supported: {
      en: "Evaluates a bounded local path, count(path), or one for variable bound to a path. The for clause permits an optional attribute comparison to a quoted literal, an optional ascending attribute sort, and return of the variable or one relative path from it. Paths allow up to eight child or descendant steps with name tests, *, ., @attributes, text() and positive numeric predicates.",
      kh: "វាយតម្លៃផ្លូវមូលដ្ឋានមានដែនកំណត់ count(path) ឬអថេរ for មួយដែលភ្ជាប់នឹងផ្លូវ។ ក្នុង for អាចប្រៀបធៀបគុណលក្ខណៈនឹងតម្លៃក្នុងសញ្ញាសម្រង់ តម្រៀបគុណលក្ខណៈឡើង និង return អថេរ ឬផ្លូវធៀបមួយពីអថេរ។ ផ្លូវអាចមានរហូតដល់ប្រាំបីជំហានកូន ឬកូនចៅ ដោយប្រើឈ្មោះ *, ., @attributes, text() និងលក្ខខណ្ឌលេខវិជ្ជមាន។",
    },
    unsupported: {
      en: "Prologs, imports, declarations, external document access, functions other than count() and the text() node test, constructors, joins, let, group by, maps, arrays, arithmetic and general predicates are outside this profile.",
      kh: "ទម្រង់នេះមិនទទួលផ្នែក prolog ការនាំចូល ការប្រកាស ការចូលប្រើឯកសារខាងក្រៅ អនុគមន៍ក្រៅពី count() និងតេស្ត node text(), constructors, joins, let, group by, map, array លេខនព្វន្ត និងលក្ខខណ្ឌទូទៅទេ។",
    },
  },
  "xslt-validator": xslt,
  "xslt-transformer": xslt,
};
