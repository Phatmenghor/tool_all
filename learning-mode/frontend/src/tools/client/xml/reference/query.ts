/* Offline XPath, XQuery and XSLT language reference entries. */
import type { Entry } from "./data";

export const xpath: Entry[] = [
  [
    "child / descendant",
    "Select direct children or descendants at any depth.",
    "ជ្រើសធាតុកូនផ្ទាល់ ឬធាតុកូនចៅគ្រប់ស្រទាប់។",
    "child::item | descendant::item",
  ],
  [
    "parent / ancestor / ancestor-or-self",
    "Walk to the parent or up through ancestors, optionally including the current node.",
    "ឡើងទៅធាតុមេ ឬតាមធាតុបុព្វបុរស ហើយអាចរួមបញ្ចូល node បច្ចុប្បន្ន។",
    "ancestor::order",
  ],
  [
    "self / descendant-or-self",
    "Select the current node alone or its subtree, including itself.",
    "ជ្រើស node បច្ចុប្បន្នតែមួយ ឬមែកធាងរងរួមទាំងខ្លួនវា។",
    "self::item",
  ],
  [
    "following / following-sibling",
    "Select nodes after the context subtree or later siblings of the context node.",
    "ជ្រើស node ក្រោយមែកធាងរងបច្ចុប្បន្ន ឬ node បងប្អូនដែលនៅបន្ទាប់។",
    "following-sibling::item[1]",
  ],
  [
    "preceding / preceding-sibling",
    "Select earlier nodes excluding ancestors, or siblings before the context node.",
    "ជ្រើស node មុនដោយរំលងធាតុបុព្វបុរស ឬជ្រើស node បងប្អូនដែលនៅមុន។",
    "preceding-sibling::item[1]",
  ],
  [
    "attribute / namespace",
    "Select attribute nodes or namespace bindings of the context element in XPath 1.0.",
    "ជ្រើស node គុណលក្ខណៈ ឬការភ្ជាប់ namespace របស់ធាតុបច្ចុប្បន្នក្នុង XPath 1.0។",
    "attribute::id",
  ],
  [
    "last position count id local-name namespace-uri name",
    "XPath 1.0 node-set functions cover context position, counts, recognized IDs and node names.",
    "អនុគមន៍ node-set ក្នុង XPath 1.0 គ្របដណ្ដប់ទីតាំង ចំនួន ID ដែលបានសម្គាល់ និងឈ្មោះ node។",
    "count(/orders/order)",
  ],
  [
    "string concat starts-with contains substring-before substring-after substring string-length normalize-space translate",
    "XPath 1.0 string functions convert, join, search, slice and normalize text.",
    "អនុគមន៍អត្ថបទ XPath 1.0 បម្លែង ផ្សំ ស្វែងរក កាត់ និងសម្រួលអត្ថបទ។",
    "normalize-space(string(/order/title))",
  ],
  [
    "boolean not true false lang",
    "XPath 1.0 boolean functions convert values, negate conditions and test language inheritance.",
    "អនុគមន៍ boolean របស់ XPath 1.0 បម្លែងតម្លៃ បដិសេធលក្ខខណ្ឌ និងពិនិត្យភាសាដែលទទួលបន្ត។",
    "not(@cancelled)",
  ],
  [
    "number sum floor ceiling round",
    "XPath 1.0 number functions convert, sum and round numeric values.",
    "អនុគមន៍លេខ XPath 1.0 បម្លែង បូកសរុប និងបង្គត់តម្លៃលេខ។",
    "sum(/orders/order/total)",
  ],
  [
    "XPath 2.0 sequences",
    "XPath 2.0 operates on sequences of nodes and atomic values. Functions include empty, exists, distinct-values, subsequence, insert-before, remove and reverse.",
    "XPath 2.0 ដំណើរការលើលំដាប់ node និងតម្លៃអាតូម។ អនុគមន៍មាន empty, exists, distinct-values, subsequence, insert-before, remove និង reverse។",
    "distinct-values((1, 1, 2))",
  ],
  [
    "XPath 2.0 text functions",
    "matches, replace and tokenize use XML Schema regular expressions with XPath extensions. lower-case and upper-case change case.",
    "matches, replace និង tokenize ប្រើកន្សោមនិយ័ត XML Schema ជាមួយផ្នែកបន្ថែម XPath។ lower-case និង upper-case ប្ដូរទម្រង់អក្សរ។",
    'tokenize("a,b", ",")',
  ],
  [
    "XPath 2.0 numeric and aggregate functions",
    "abs and round-half-to-even operate on numbers. avg, max, min, sum and count summarize sequences.",
    "abs និង round-half-to-even ដំណើរការលើលេខ។ avg, max, min, sum និង count សង្ខេបលំដាប់។",
    "avg((2, 4, 6))",
  ],
  [
    "XPath 2.0 string and collation functions",
    "compare, codepoint-equal, ends-with, string-join, normalize-unicode and the codepoint conversion functions compare or transform strings.",
    "compare, codepoint-equal, ends-with, string-join, normalize-unicode និងអនុគមន៍បម្លែង code point ប្រៀបធៀប ឬបម្លែងខ្សែអក្សរ។",
    'string-join(("a", "b"), "-")',
  ],
  [
    "XPath 2.0 dates, durations and timezones",
    "current-date, current-time and current-dateTime read the dynamic context. Component and adjustment functions extract parts and apply timezones.",
    "current-date, current-time និង current-dateTime អានបរិបទពេលដំណើរការ។ អនុគមន៍ផ្នែក និងការកែតម្រូវអាចស្រង់ផ្នែក និងអនុវត្តតំបន់ម៉ោង។",
    'year-from-date(xs:date("2026-01-02"))',
  ],
  [
    "XPath 2.0 QName and URI functions",
    "QName, resolve-QName, local-name-from-QName and namespace-uri-from-QName construct or inspect qualified names. resolve-uri combines a base and relative URI.",
    "QName, resolve-QName, local-name-from-QName និង namespace-uri-from-QName បង្កើត ឬពិនិត្យឈ្មោះពេញ។ resolve-uri ផ្សំ URI មូលដ្ឋាន និង URI ធៀប។",
    'resolve-uri("items.xml", "https://example.org/data/")',
  ],
  [
    "XPath 2.0 node and sequence comparison",
    "data atomizes items. deep-equal compares sequences structurally. index-of finds atomic values and exactly-one enforces cardinality.",
    "data បម្លែងធាតុទៅជាតម្លៃអាតូម។ deep-equal ប្រៀបធៀបលំដាប់តាមរចនាសម្ព័ន្ធ។ index-of រកតម្លៃអាតូម ហើយ exactly-one កំណត់ចំនួនតែមួយ។",
    "deep-equal((1, 2), (1, 2))",
  ],
  [
    "XPath 2.0 typing",
    "Sequence types constrain item kinds and cardinality with ?, * and +. Use cast as, castable as, instance of and treat as for type checks and conversions.",
    "ប្រភេទលំដាប់កំណត់ប្រភេទធាតុ និងចំនួនដោយ ?, * និង +។ ប្រើ cast as, castable as, instance of និង treat as ដើម្បីពិនិត្យ និងបម្លែងប្រភេទ។",
    '"42" cast as xs:integer',
  ],
];

export const xquery: Entry[] = [
  [
    "FLWOR",
    "Use for and let to bind values, where to filter, order by to sort and return to construct results.",
    "ប្រើ for និង let ដើម្បីភ្ជាប់តម្លៃ where ដើម្បីច្រោះ order by ដើម្បីតម្រៀប និង return ដើម្បីបង្កើតលទ្ធផល។",
    'for $i in /order/item where $i/@available = "yes" return $i',
  ],
  [
    "group by",
    "Groups tuples by the values of the grouping variables.",
    "ដាក់ tuple ជាក្រុមតាមតម្លៃរបស់អថេរដាក់ក្រុម។",
    "for $i in /order/item group by $kind := $i/@kind return $kind",
  ],
  [
    "Constructors",
    "Direct element constructors use XML syntax. Braces evaluate an expression and insert its result.",
    "ការបង្កើតធាតុផ្ទាល់ប្រើវាក្យសម្ពន្ធ XML។ ដង្កៀបអង្កាញ់វាយតម្លៃកន្សោម និងបញ្ចូលលទ្ធផល។",
    "<count>{count(/orders/order)}</count>",
  ],
  [
    "Prolog",
    "Declare namespace bindings, external variables, functions and the XQuery version before the query body.",
    "ប្រកាសការភ្ជាប់ namespace អថេរខាងក្រៅ អនុគមន៍ និងកំណែ XQuery មុនខ្លឹមសារ query។",
    'xquery version "3.1"; declare namespace o = "urn:orders";',
  ],
  [
    "Quantified expression",
    "some is true when at least one binding satisfies the condition. every is true when all bindings satisfy it.",
    "some ពិតនៅពេលយ៉ាងហោចណាស់ការភ្ជាប់មួយបំពេញលក្ខខណ្ឌ។ every ពិតនៅពេលការភ្ជាប់ទាំងអស់បំពេញលក្ខខណ្ឌ។",
    "every $n in (1, 2, 3) satisfies $n gt 0",
  ],
  [
    "Map and array",
    "XQuery 3.1 maps associate atomic keys with sequences. Arrays hold an ordered list of members.",
    "map ក្នុង XQuery 3.1 ភ្ជាប់សោអាតូមជាមួយលំដាប់។ array ផ្ទុកបញ្ជីសមាជិកមានលំដាប់។",
    'map { "items": [1, 2] }?items?1',
  ],
  ["try catch", "Handle dynamic errors in a query expression.", "ដោះស្រាយកំហុសពេលដំណើរការក្នុងកន្សោម query។", "try { 1 idiv 0 } catch * { () }"],
  [
    "doc / collection",
    "The host controls resource access. Local utilities can disable these functions or provide an explicit resolver.",
    "កម្មវិធីមេគ្រប់គ្រងការចូលប្រើធនធាន។ ឧបករណ៍មូលដ្ឋានអាចបិទអនុគមន៍ទាំងនេះ ឬផ្ដល់កម្មវិធីដោះស្រាយជាក់លាក់។",
  ],
];

export const xslt: Entry[] = [
  [
    "xsl:stylesheet / xsl:transform",
    "Declare stylesheet version and the namespace http://www.w3.org/1999/XSL/Transform.",
    "ប្រកាសកំណែ stylesheet និង namespace http://www.w3.org/1999/XSL/Transform។",
    '<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform"/>',
  ],
  [
    "xsl:template / xsl:apply-templates / xsl:call-template",
    "Match nodes against templates or call a named template. Use mode to choose template sets.",
    "ផ្គូផ្គង node ជាមួយ template ឬហៅ template តាមឈ្មោះ។ ប្រើ mode ដើម្បីជ្រើសក្រុម template។",
    '<xsl:apply-templates select="order/item"/>',
  ],
  [
    "xsl:value-of / xsl:text / xsl:copy / xsl:copy-of",
    "Emit a value as text, add literal text, copy the current node, or copy the selected node sequence.",
    "បញ្ចេញតម្លៃជាអត្ថបទ បន្ថែមអត្ថបទដើម ចម្លង node បច្ចុប្បន្ន ឬចម្លងលំដាប់ node ដែលបានជ្រើស។",
    '<xsl:value-of select="@sku"/>',
  ],
  [
    "xsl:if / xsl:choose / xsl:when / xsl:otherwise",
    "Conditionally evaluate a sequence constructor or select the first matching branch.",
    "វាយតម្លៃការបង្កើតលំដាប់តាមលក្ខខណ្ឌ ឬជ្រើសសាខាដំបូងដែលត្រូវគ្នា។",
    '<xsl:if test="@available"><available/></xsl:if>',
  ],
  [
    "xsl:for-each / xsl:sort",
    "Iterate over selected nodes, optionally sorting by one or more keys.",
    "ធ្វើម្តងទៀតលើ node ដែលបានជ្រើស ហើយអាចតម្រៀបតាមសោមួយ ឬច្រើន។",
    '<xsl:for-each select="item"><xsl:sort select="@sku"/></xsl:for-each>',
  ],
  [
    "xsl:variable / xsl:param / xsl:with-param",
    "Bind values locally or at stylesheet scope. Supply parameters when invoking a template.",
    "ភ្ជាប់តម្លៃក្នុងវិសាលភាពមូលដ្ឋាន ឬកម្រិត stylesheet។ ផ្ដល់ប៉ារ៉ាម៉ែត្រពេលហៅ template។",
    '<xsl:param name="currency" select="\'USD\'"/>',
  ],
  [
    "xsl:element / xsl:attribute / xsl:attribute-set / xsl:comment / xsl:processing-instruction",
    "Construct nodes with names or values computed by the stylesheet.",
    "បង្កើត node ដែលមានឈ្មោះ ឬតម្លៃគណនាដោយ stylesheet។",
    '<xsl:attribute name="id"><xsl:value-of select="@sku"/></xsl:attribute>',
  ],
  [
    "xsl:key / xsl:number / xsl:output / xsl:decimal-format",
    "Declare indexes and control numbering, serialization output and decimal formatting.",
    "ប្រកាសលិបិក្រម និងគ្រប់គ្រងលេខរៀង ទម្រង់លទ្ធផល និងទម្រង់លេខទសភាគ។",
    '<xsl:key name="by-sku" match="item" use="@sku"/>',
  ],
  [
    "xsl:include / xsl:import / document()",
    "Stylesheets can refer to other documents. A local processor should require an explicit resource policy.",
    "stylesheet អាចយោងឯកសារផ្សេងទៀត។ កម្មវិធីមូលដ្ឋានគួរតម្រូវឱ្យមានគោលការណ៍ធនធានច្បាស់លាស់។",
  ],
  [
    "XSLT 2.0 grouping and regex",
    "xsl:for-each-group groups input. xsl:analyze-string separates matching from nonmatching text.",
    "xsl:for-each-group ដាក់ធាតុបញ្ចូលជាក្រុម។ xsl:analyze-string បំបែកអត្ថបទដែលត្រូវគ្នាពីអត្ថបទដែលមិនត្រូវគ្នា។",
    '<xsl:for-each-group select="item" group-by="@kind"/>',
  ],
  [
    "XSLT 2.0 functions and sequences",
    "xsl:function defines an XPath function. xsl:sequence returns items without creating a text node.",
    "xsl:function កំណត់អនុគមន៍ XPath។ xsl:sequence បញ្ជូនធាតុដោយមិនបង្កើត node អត្ថបទ។",
    '<xsl:sequence select="(1, 2, 3)"/>',
  ],
  [
    "XSLT 2.0 xsl:result-document",
    "Creates a secondary result document with its own serialization settings.",
    "បង្កើតឯកសារលទ្ធផលបន្ទាប់បន្សំដោយមានការកំណត់ទម្រង់ផ្ទាល់ខ្លួន។",
  ],
  [
    "xsl:apply-imports / xsl:next-match",
    "Invoke another rule for the current node. apply-imports chooses from lower import precedence. next-match continues through the ordered matching rules in XSLT 2.0.",
    "ហៅច្បាប់ផ្សេងសម្រាប់ node បច្ចុប្បន្ន។ apply-imports ជ្រើសច្បាប់ពីលំដាប់អាទិភាពនាំចូលទាបជាង។ next-match បន្តតាមច្បាប់ផ្គូផ្គងដែលបានតម្រៀបក្នុង XSLT 2.0។",
  ],
  [
    "xsl:strip-space / xsl:preserve-space",
    "Declare which source elements can have whitespace-only child text nodes stripped or retained.",
    "ប្រកាសធាតុប្រភពដែលអាចដក ឬរក្សា node អត្ថបទកូនដែលមានតែចន្លោះ។",
    '<xsl:strip-space elements="orders order"/>',
  ],
  [
    "xsl:namespace-alias / xsl:namespace",
    "namespace-alias maps a stylesheet prefix to a result namespace. XSLT 2.0 namespace constructs a namespace node.",
    "namespace-alias ផ្គូផ្គងបុព្វបទ stylesheet ទៅ namespace លទ្ធផល។ namespace ក្នុង XSLT 2.0 បង្កើត node namespace។",
  ],
  [
    "xsl:message / xsl:fallback",
    "message emits a diagnostic and can terminate processing. fallback provides behavior for an unavailable instruction.",
    "message បញ្ចេញសារវិនិច្ឆ័យ និងអាចបញ្ចប់ដំណើរការ។ fallback ផ្ដល់ឥរិយាបថសម្រាប់សេចក្ដីណែនាំដែលមិនអាចប្រើបាន។",
    '<xsl:message terminate="no">Processing order</xsl:message>',
  ],
  [
    "XSLT 2.0 xsl:perform-sort / xsl:matching-substring / xsl:non-matching-substring",
    "perform-sort returns a sorted sequence. The substring instructions supply the branches of analyze-string.",
    "perform-sort បញ្ជូនលំដាប់ដែលបានតម្រៀប។ សេចក្ដីណែនាំ substring ផ្ដល់សាខារបស់ analyze-string។",
  ],
  [
    "XSLT 2.0 xsl:import-schema / xsl:character-map / xsl:output-character / xsl:document",
    "Import schema components in a schema-aware processor, map output characters, or construct a document node.",
    "នាំចូលសមាសភាគ schema ក្នុងកម្មវិធីដែលគាំទ្រ schema ផ្គូផ្គងតួអក្សរលទ្ធផល ឬបង្កើត node ឯកសារ។",
  ],
];
