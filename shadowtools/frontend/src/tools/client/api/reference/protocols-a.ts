/* Reference data: GraphQL, SOAP, WSDL, webhooks. */
import { sec, table, type RefSection } from "./core";

const GQL = "https://spec.graphql.org/October2021/";

export const graphqlSections: RefSection[] = [
  sec(
    "language",
    "Language and operations",
    "ភាសា និងប្រតិបត្តិការ",
    table(
      `
Query|Read operation; fields are resolved in parallel. query GetUser($id: ID!) { user(id: $id) { name email } }|ប្រតិបត្តិការអាន វាលត្រូវបានដោះស្រាយស្របគ្នា។|query GetUser($id: ID!) { user(id: $id) { name } }|${GQL}#sec-Language.Operations
Mutation|Write operation; top-level fields run serially in order. Return the changed object.|ប្រតិបត្តិការសរសេរ វាលកម្រិតកំពូលដំណើរការជាបន្តបន្ទាប់តាមលំដាប់។ ត្រឡប់ object ដែលបានផ្លាស់ប្តូរ។|mutation { addUser(name: "Sok") { id } }|${GQL}#sec-Language.Operations
Subscription|Long-lived operation delivering events, usually over WebSocket (graphql-transport-ws) or SSE.|ប្រតិបត្តិការរយៈពេលវែងដែលបញ្ជូន event ជាធម្មតាលើ WebSocket (graphql-transport-ws) ឬ SSE។|subscription { messageAdded { text } }|${GQL}#sec-Subscription
Variables and arguments|Typed variables ($id: ID!) keep queries static and cacheable; never interpolate user input into the query string.|អថេរមានប្រភេទ ($id: ID!) រក្សាសំណួរឋិតិវន្ត និង cacheable កុំបញ្ចូលការបញ្ចូលរបស់អ្នកប្រើទៅក្នុងខ្សែសំណួរ។|{"query":"query($id:ID!){user(id:$id){name}}","variables":{"id":"7"}}|${GQL}#sec-Language.Variables
Fragments|Reusable field sets (fragment F on User { id name }) and inline fragments (... on Admin { role }) for unions and interfaces.|សំណុំវាលប្រើឡើងវិញ (fragment F on User { id name }) និង inline fragment (... on Admin { role }) សម្រាប់ union និង interface។|... on Admin { role }|${GQL}#sec-Language.Fragments
Directives|@include(if: Boolean), @skip(if: Boolean), @deprecated(reason: String), @specifiedBy(url: String); servers may add custom ones.|@include(if: Boolean), @skip(if: Boolean), @deprecated(reason: String), @specifiedBy(url: String) ម៉ាស៊ីនមេអាចបន្ថែមផ្ទាល់ខ្លួន។|name @include(if: $withName)|${GQL}#sec-Type-System.Directives
Aliases|Rename result keys to fetch the same field twice with different arguments.|ប្តូរឈ្មោះ key លទ្ធផលដើម្បីទាញវាលដូចគ្នាពីរដងជាមួយអាគុយម៉ង់ខុសគ្នា។|{ small: avatar(size: 32) large: avatar(size: 256) }|${GQL}#sec-Field-Alias
`.replace(/\$\{GQL\}/g, GQL),
    ),
  ),
  sec(
    "types",
    "Type system",
    "ប្រព័ន្ធប្រភេទ",
    table(
      `
Scalars|Int (32-bit), Float, String, Boolean, ID; custom scalars (DateTime, Long) need a serialisation spec (@specifiedBy).|Int (32-bit), Float, String, Boolean, ID scalar ផ្ទាល់ខ្លួន (DateTime, Long) ត្រូវការ spec serialisation (@specifiedBy)។|scalar DateTime @specifiedBy(url: "https://scalars.graphql.org/andimarek/date-time")|${GQL}#sec-Scalars
Object, interface, union|type User implements Node { ... }, interface Node { id: ID! }, union SearchResult = User | Post.|type User implements Node { ... }, interface Node { id: ID! }, union SearchResult = User or Post។|union SearchResult = User or Post|${GQL}#sec-Unions
Enum and input|enum Role { ADMIN USER }; input types for arguments (no fields with arguments, no interfaces); @oneOf input objects accept exactly one field.|enum Role { ADMIN USER } input type សម្រាប់អាគុយម៉ង់ (គ្មានវាលមានអាគុយម៉ង់ គ្មាន interface) input object @oneOf ទទួលវាលតែមួយ។|input NewUser { name: String! }|${GQL}#sec-Input-Objects
Non-null and lists|String! never null; [String!]! non-null list of non-null items. Nullability is the main error-containment tool: a null in a non-null field bubbles to the nearest nullable parent.|String! មិនដែល null; [String!]! បញ្ជីមិន null នៃធាតុមិន null។ nullability គឺជាឧបករណ៍ទប់កំហុសសំខាន់ null ក្នុងវាលមិន null ឡើងទៅឪពុកដែល nullable ជិតបំផុត។|friends: [User!]!|${GQL}#sec-Non-Null
Introspection|__schema and __type queries expose the schema; disable or restrict in production if the API is not public.|សំណួរ __schema និង __type បង្ហាញ schema បិទ ឬកំណត់ក្នុងផលិតកម្មបើ API មិនសាធារណៈ។|{ __schema { types { name } } }|${GQL}#sec-Introspection
`.replace(/\$\{GQL\}/g, GQL),
    ),
  ),
  sec(
    "http",
    "Transport, errors and security",
    "ការដឹកជញ្ជូន កំហុស និងសុវត្ថិភាព",
    table(
      `
GraphQL over HTTP|POST /graphql with JSON {query, variables, operationName}; Content-Type: application/json; respond application/graphql-response+json. GET is allowed for queries only.|POST /graphql ជាមួយ JSON {query, variables, operationName}; Content-Type: application/json; ឆ្លើយ application/graphql-response+json។ GET អនុញ្ញាតសម្រាប់តែ query។|POST /graphql|https://graphql.github.io/graphql-over-http/
Response shape|{"data": ..., "errors": [{"message","locations","path","extensions"}]}. Partial data with errors is normal; HTTP status is often 200 even with errors.|{"data": ..., "errors": [{"message","locations","path","extensions"}]}។ ទិន្នន័យមួយផ្នែកជាមួយកំហុសគឺធម្មតា ស្ថានភាព HTTP ច្រើនតែ 200 ទោះមានកំហុស។||${GQL}#sec-Response-Format
Error codes|Put machine codes in extensions.code (UNAUTHENTICATED, FORBIDDEN, BAD_USER_INPUT); do not rely on message text.|ដាក់កូដម៉ាស៊ីនក្នុង extensions.code (UNAUTHENTICATED, FORBIDDEN, BAD_USER_INPUT) កុំពឹងលើអត្ថបទសារ។||https://spec.graphql.org/October2021/#sec-Errors
N+1 and DataLoader|Resolvers per field cause N+1 queries; batch and cache per request with DataLoader.|resolver ក្នុងមួយវាលបង្កើតសំណួរ N+1 ដាក់ជាក្រុម និង cache ក្នុងមួយសំណើជាមួយ DataLoader។||https://github.com/graphql/dataloader
Depth and cost limits|Limit query depth, complexity/cost, alias count and batch size; use persisted queries to allow only known operations.|កំណត់ជម្រៅសំណួរ ភាពស្មុគស្មាញ/ថ្លៃ ចំនួន alias និងទំហំ batch ប្រើ persisted query ដើម្បីអនុញ្ញាតតែប្រតិបត្តិការដែលស្គាល់។||https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/
Caching|POST bodies are not cached by default; use persisted queries over GET with Cache-Control, or client caches (Apollo, urql, Relay) keyed by id and __typename.|body POST មិនត្រូវបាន cache តាមលំនាំដើម ប្រើ persisted query តាម GET ជាមួយ Cache-Control ឬ cache client (Apollo, urql, Relay) ដែលមាន key តាម id និង __typename។||
Schema evolution|Add fields freely; deprecate with @deprecated and remove after usage drops; avoid versioning the endpoint.|បន្ថែមវាលដោយសេរី បោះបង់ជាមួយ @deprecated ហើយលុបបន្ទាប់ពីការប្រើថយចុះ ជៀសវាងការដាក់កំណែ endpoint។||https://graphql.org/learn/best-practices/
Pagination|Relay-style connections with first/after and pageInfo (see the API Pagination Reference).|connection បែប Relay ជាមួយ first/after និង pageInfo (មើលឯកសារយោង API Pagination)។||https://relay.dev/graphql/connections.htm
`.replace(/\$\{GQL\}/g, GQL),
    ),
  ),
];

export const soapSections: RefSection[] = [
  sec(
    "envelope",
    "SOAP message structure",
    "រចនាសម្ព័ន្ធសារ SOAP",
    table(`
Envelope|Root element in the SOAP 1.2 namespace http://www.w3.org/2003/05/soap-envelope (1.1: http://schemas.xmlsoap.org/soap/envelope/).|ធាតុឫសក្នុង namespace SOAP 1.2 http://www.w3.org/2003/05/soap-envelope (1.1៖ http://schemas.xmlsoap.org/soap/envelope/)។|<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope">|https://www.w3.org/TR/soap12-part1/
Header|Optional extension blocks (WS-Security, routing, transactions); attributes mustUnderstand and role/actor say who must process a block.|ប្លុកពង្រីកស្រេចចិត្ត (WS-Security, routing, transaction) attribute mustUnderstand និង role/actor ប្រាប់អ្នកណាត្រូវដំណើរការប្លុក។|<soap:Header><wsse:Security>...</wsse:Security></soap:Header>|https://www.w3.org/TR/soap12-part1/#soapheader
Body|Required: the payload (request, response) or a Fault.|តម្រូវ៖ payload (សំណើ ការឆ្លើយតប) ឬ Fault។|<soap:Body><GetPrice xmlns="urn:shop"><Item>A1</Item></GetPrice></soap:Body>|https://www.w3.org/TR/soap12-part1/#soapbody
Fault|Code (VersionMismatch, MustUnderstand, DataEncodingUnknown, Sender, Receiver), Reason, Node, Role, Detail. SOAP 1.1 uses faultcode and faultstring.|Code (VersionMismatch, MustUnderstand, DataEncodingUnknown, Sender, Receiver) Reason, Node, Role, Detail។ SOAP 1.1 ប្រើ faultcode និង faultstring។|<soap:Fault><soap:Code><soap:Value>soap:Sender</soap:Value></soap:Code>...|https://www.w3.org/TR/soap12-part1/#soapfault
HTTP binding|POST with Content-Type: text/xml (1.1, plus SOAPAction header) or application/soap+xml; action="..." (1.2). Faults use status 500 (Sender faults may use 400).|POST ជាមួយ Content-Type: text/xml (1.1 បូក header SOAPAction) ឬ application/soap+xml; action="..." (1.2)។ Fault ប្រើស្ថានភាព 500 (Sender fault អាចប្រើ 400)។|SOAPAction: "urn:shop/GetPrice"|https://www.w3.org/TR/soap12-part2/
Styles|document/literal (modern, WS-I Basic Profile) vs rpc/literal; avoid encoded use.|document/literal (ទំនើប WS-I Basic Profile) ធៀប rpc/literal ជៀសវាង encoded use។||https://www.ws-i.org/Profiles/BasicProfile-1.1.html
`),
  ),
  sec(
    "ws",
    "WS-* and tooling",
    "WS-* និងឧបករណ៍",
    table(`
WS-Security|XML Signature, XML Encryption, UsernameToken and timestamps in the SOAP header; message-level security that survives intermediaries.|XML Signature, XML Encryption, UsernameToken និង timestamp ក្នុង header SOAP សុវត្ថិភាពកម្រិតសារដែលរួចផុតពី intermediary។||https://docs.oasis-open.org/wss-m/wss/v1.1.1/wss-SOAPMessageSecurity-v1.1.1.html
MTOM / attachments|Optimised binary attachments with XOP, or SOAP with Attachments.|ឯកសារភ្ជាប់គោលពីរដែលបង្កើនប្រសិទ្ធភាពជាមួយ XOP ឬ SOAP with Attachments។||https://www.w3.org/TR/soap12-mtom/
Security risks|XXE and entity expansion in XML parsers, XML signature wrapping, oversized bodies: disable DTDs and external entities, cap sizes.|XXE និង entity expansion ក្នុង XML parser XML signature wrapping body ធំពេក៖ បិទ DTD និង external entity កំណត់ទំហំ។||https://cheatsheetseries.owasp.org/cheatsheets/XML_External_Entity_Prevention_Cheat_Sheet.html
Java tooling|Spring Web Services, Apache CXF, JAX-WS (jakarta.xml.ws), wsimport / wsdl2java generate clients from a WSDL.|Spring Web Services, Apache CXF, JAX-WS (jakarta.xml.ws), wsimport / wsdl2java បង្កើត client ពី WSDL។||https://docs.spring.io/spring-ws/docs/current/reference/html/
Testing|SoapUI, curl --data @request.xml with the correct Content-Type, or the XML tools in this site to validate envelopes.|SoapUI, curl --data @request.xml ជាមួយ Content-Type ត្រឹមត្រូវ ឬឧបករណ៍ XML ក្នុងគេហទំព័រនេះដើម្បីផ្ទៀងផ្ទាត់ envelope។|curl -H "Content-Type: text/xml" --data @request.xml https://x/ws|
`),
  ),
];

export const wsdlSections: RefSection[] = [
  sec(
    "elements",
    "WSDL 1.1 elements",
    "ធាតុ WSDL 1.1",
    table(`
definitions|Root element: name, targetNamespace and namespace declarations for wsdl, soap, xsd and tns.|ធាតុឫស៖ name, targetNamespace និងការប្រកាស namespace សម្រាប់ wsdl, soap, xsd និង tns។|<wsdl:definitions targetNamespace="urn:shop">|https://www.w3.org/TR/wsdl/
types|Embedded XML Schema describing request, response and fault elements.|XML Schema បង្កប់ពិពណ៌នាធាតុសំណើ ការឆ្លើយតប និង fault។|<wsdl:types><xsd:schema>...</xsd:schema></wsdl:types>|https://www.w3.org/TR/wsdl/#_types
message|Named abstract message made of parts (element= for document style, type= for rpc).|សារអរូបីដែលមានឈ្មោះ ដែលផ្សំពី part (element= សម្រាប់ style document type= សម្រាប់ rpc)។|<wsdl:message name="GetPriceIn"><wsdl:part name="p" element="tns:GetPrice"/></wsdl:message>|https://www.w3.org/TR/wsdl/#_messages
portType|Abstract interface: operations with input, output and fault messages (one-way, request-response, solicit-response, notification).|ចំណុចប្រទាក់អរូបី៖ operation ជាមួយសារ input, output និង fault (one-way, request-response, solicit-response, notification)។|<wsdl:portType name="Shop"><wsdl:operation name="GetPrice">...</wsdl:operation></wsdl:portType>|https://www.w3.org/TR/wsdl/#_porttypes
binding|Concrete protocol and encoding for a portType: soap:binding style="document" transport="http://schemas.xmlsoap.org/soap/http", soap:operation soapAction, soap:body use="literal".|ពិធីការ និងការអ៊ិនកូដជាក់ស្តែងសម្រាប់ portType៖ soap:binding style="document" transport="http://schemas.xmlsoap.org/soap/http", soap:operation soapAction, soap:body use="literal"។|<soap:binding style="document" transport="http://schemas.xmlsoap.org/soap/http"/>|https://www.w3.org/TR/wsdl/#_bindings
service / port|service groups ports; each port ties a binding to a concrete address (soap:address location).|service ដាក់ក្រុម port port នីមួយៗភ្ជាប់ binding ទៅអាសយដ្ឋានជាក់ស្តែង (soap:address location)។|<soap:address location="https://api.example.com/ws"/>|https://www.w3.org/TR/wsdl/#_services
import|Splits large contracts: wsdl:import and xsd:import/include; keep schema files separate for reuse.|បំបែកកិច្ចសន្យាធំ៖ wsdl:import និង xsd:import/include រក្សាឯកសារ schema ដាច់ដោយឡែកសម្រាប់ប្រើឡើងវិញ។|<wsdl:import namespace="urn:x" location="x.wsdl"/>|https://www.w3.org/TR/wsdl/#_import
`),
  ),
  sec(
    "practice",
    "WSDL 2.0 and practice",
    "WSDL 2.0 និងការអនុវត្ត",
    table(`
WSDL 2.0|W3C Recommendation 2007: interface replaces portType, endpoint replaces port, no message element, supports all HTTP methods (RESTful bindings). Little tooling adoption; 1.1 dominates.|W3C Recommendation 2007៖ interface ជំនួស portType endpoint ជំនួស port គ្មានធាតុ message គាំទ្រ method HTTP ទាំងអស់ (binding RESTful)។ ការទទួលយកឧបករណ៍តិច 1.1 លេចធ្លោ។||https://www.w3.org/TR/wsdl20/
Retrieving a WSDL|Append ?wsdl to a SOAP endpoint (JAX-WS, WCF use ?wsdl or ?singleWsdl); beware that exposing WSDLs publicly reveals the whole surface.|បន្ថែម ?wsdl ទៅ SOAP endpoint (JAX-WS, WCF ប្រើ ?wsdl ឬ ?singleWsdl) ប្រយ័ត្នថាការបង្ហាញ WSDL ជាសាធារណៈលេចផ្ទៃទាំងមូល។|curl "https://api.example.com/ws?wsdl"|
Code generation|wsimport (JAX-WS), wsdl2java (CXF), svcutil (WCF), zeep (Python) read the WSDL and create typed clients.|wsimport (JAX-WS), wsdl2java (CXF), svcutil (WCF), zeep (Python) អាន WSDL ហើយបង្កើត client មានប្រភេទ។||https://cxf.apache.org/docs/wsdl-to-java.html
WS-I Basic Profile|Use document/literal, one top-level element per message, and avoid rpc/encoded for interoperability.|ប្រើ document/literal ធាតុកម្រិតកំពូលមួយក្នុងមួយសារ និងជៀសវាង rpc/encoded សម្រាប់ interoperability។||https://www.ws-i.org/Profiles/BasicProfile-1.1.html
Validation|Check that every message part references a declared element, bindings cover every operation and the soapAction values are unique.|ពិនិត្យថាគ្រប់ part សារយោងធាតុដែលបានប្រកាស binding គ្របដណ្តប់គ្រប់ operation និងតម្លៃ soapAction មិនស្ទួន។||
Contract-first|Design the XSD and WSDL first, then generate stubs; it keeps the contract stable across languages.|រចនា XSD និង WSDL មុន បន្ទាប់មកបង្កើត stub វារក្សាកិច្ចសន្យាស្ថិរភាពឆ្លងភាសា។||
`),
  ),
];

export const webhookSections: RefSection[] = [
  sec(
    "design",
    "Designing webhooks",
    "ការរចនា webhook",
    table(`
What a webhook is|The provider sends an HTTP POST to a URL you register when an event happens (push instead of polling). The receiver must be publicly reachable over HTTPS.|provider ផ្ញើ HTTP POST ទៅ URL ដែលអ្នកចុះឈ្មោះពេលមានព្រឹត្តិការណ៍ (រុញជំនួស poll)។ អ្នកទទួលត្រូវតែចូលបានជាសាធារណៈតាម HTTPS។||
Payload|Small JSON event: id, type (order.paid), created, api version and data. Consider "thin" events with an id so receivers fetch the latest state.|event JSON តូច៖ id, type (order.paid), created, កំណែ api និង data។ ពិចារណា event "ស្តើង" ជាមួយ id ដើម្បីឲ្យអ្នកទទួលទាញស្ថានភាពចុងក្រោយ។|{"id":"evt_1","type":"order.paid","data":{"id":"o_9"}}|
Signatures|Sign the raw body with HMAC-SHA256 and a per-endpoint secret; send timestamp and signature in headers (X-Signature: t=...,v1=...). Receivers verify with constant-time compare before parsing.|ចុះហត្ថលេខា body ដើមដោយ HMAC-SHA256 និងសម្ងាត់ក្នុងមួយ endpoint ផ្ញើ timestamp និងហត្ថលេខាក្នុង header (X-Signature: t=...,v1=...)។ អ្នកទទួលផ្ទៀងផ្ទាត់ដោយ constant-time compare មុនបកស្រាយ។|X-Signature: t=1700000000,v1=5257a869...|https://docs.stripe.com/webhooks#verify-manually
Replay protection|Reject events whose timestamp is older than about 5 minutes and remember processed event ids.|បដិសេធ event ដែល timestamp ចាស់ជាងប្រហែល 5 នាទី និងចងចាំ id event ដែលបានដំណើរការ។||
Standard Webhooks|The Standard Webhooks spec defines webhook-id, webhook-timestamp and webhook-signature headers with HMAC or ed25519.|ស្តង់ដារ Standard Webhooks កំណត់ header webhook-id, webhook-timestamp និង webhook-signature ជាមួយ HMAC ឬ ed25519។||https://www.standardwebhooks.com/
HTTP Message Signatures|Alternative: RFC 9421 signatures over selected components.|ជម្រើស៖ ហត្ថលេខា RFC 9421 លើធាតុជ្រើសរើស។||rfc9421
Acknowledge fast|Return 2xx within seconds (before heavy work), then process asynchronously from a queue; 4xx/5xx or timeout triggers retries.|ត្រឡប់ 2xx ក្នុងរយៈពេលប៉ុន្មានវិនាទី (មុនការងារធ្ងន់) បន្ទាប់មកដំណើរការអសមកាលពីជួរ 4xx/5xx ឬ timeout បង្កការសាកល្បងឡើងវិញ។||
Retries|Provider retries with exponential backoff (for example 1 min up to 3 days) and eventually disables the endpoint; offer a dashboard to redeliver.|provider សាកល្បងឡើងវិញជាមួយ exponential backoff (ឧទាហរណ៍ 1 នាទីដល់ 3 ថ្ងៃ) ហើយបិទ endpoint ទីបំផុត ផ្តល់ dashboard ដើម្បីបញ្ជូនឡើងវិញ។||
Idempotent receivers|Delivery is at-least-once and unordered: deduplicate by event id and tolerate out-of-order events (compare timestamps or versions).|ការបញ្ជូនយ៉ាងហោចណាស់ម្តង និងគ្មានលំដាប់៖ កាត់ស្ទួនតាម id event និងអត់ធ្មត់ event ក្រៅលំដាប់ (ប្រៀបធៀប timestamp ឬកំណែ)។||
`),
  ),
  sec(
    "security",
    "Security and testing",
    "សុវត្ថិភាព និងការសាកល្បង",
    table(`
SSRF on the sender|When customers register URLs, validate scheme https, block private/loopback/metadata addresses, re-check after redirects and DNS rebinding, and set short timeouts.|ពេលអតិថិជនចុះឈ្មោះ URL ផ្ទៀងផ្ទាត់ scheme https រារាំងអាសយដ្ឋាន private/loopback/metadata ពិនិត្យម្តងទៀតបន្ទាប់ពីបញ្ជូនបន្ត និង DNS rebinding និងកំណត់ timeout ខ្លី។||https://owasp.org/API-Security/editions/2023/en/0xa7-server-side-request-forgery/
Secret rotation|Support two active secrets during rotation; show a secret once.|គាំទ្រសម្ងាត់សកម្មពីរកំឡុងពេលបង្វិល បង្ហាញសម្ងាត់ម្តងគត់។||
IP allow-lists|Publish source IP ranges as an extra layer, never as the only check.|ផ្សព្វផ្សាយជួរ IP ប្រភពជាស្រទាប់បន្ថែម មិនមែនការពិនិត្យតែមួយទេ។||
Local testing|A browser cannot receive webhooks. Use a tunnel (ngrok, cloudflared) or the provider's CLI (stripe listen) to forward events to localhost, and paste a captured request into an inspector.|កម្មវិធីរុករកមិនអាចទទួល webhook ទេ។ ប្រើ tunnel (ngrok, cloudflared) ឬ CLI របស់ provider (stripe listen) ដើម្បីបញ្ជូន event ទៅ localhost ហើយបិទភ្ជាប់សំណើដែលបានចាប់ទៅ inspector។|stripe listen --forward-to localhost:8080/hook|https://docs.stripe.com/webhooks
Webhook vs polling vs streaming|Webhooks for server-to-server events, SSE/WebSocket for browser clients, polling when you cannot expose an endpoint.|Webhook សម្រាប់ event server-to-server SSE/WebSocket សម្រាប់ client កម្មវិធីរុករក polling ពេលអ្នកមិនអាចបង្ហាញ endpoint។||
Observability|Log delivery id, attempt number, status and latency per endpoint, and alert on repeated failures.|កត់ត្រា id ការបញ្ជូន លេខព្យាយាម ស្ថានភាព និង latency ក្នុងមួយ endpoint និងជូនដំណឹងលើការបរាជ័យម្តងហើយម្តងទៀត។||
`),
  ),
];
