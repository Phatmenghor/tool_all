/* Reference data: comparisons, OWASP API Security Top 10 2023 and API development best practices. */
import { sec, table, type RefSection } from "./core";

const O = "owasp:";

export const restVsGraphqlSections: RefSection[] = [
  sec(
    "criteria",
    "Criteria comparison",
    "ការប្រៀបធៀបតាមលក្ខណៈវិនិច្ឆ័យ",
    table(`
Data fetching|REST: fixed responses per endpoint, may over-fetch or need several calls. GraphQL: the client selects exactly the fields and nested relations in one request.|REST៖ ការឆ្លើយតបថេរក្នុងមួយ endpoint អាចទាញលើស ឬត្រូវការការហៅច្រើន។ GraphQL៖ client ជ្រើសវាល និងទំនាក់ទំនងស៊ីជម្រៅពិតប្រាកដក្នុងសំណើមួយ។||
Endpoints|REST: many resource URLs. GraphQL: one endpoint (POST /graphql) plus a typed schema.|REST៖ URL resource ច្រើន។ GraphQL៖ endpoint មួយ (POST /graphql) បូក schema មានប្រភេទ។||
HTTP caching|REST: native (GET, ETag, CDN). GraphQL: POST by default, so use persisted queries over GET or client-side normalised caches.|REST៖ ដើម (GET, ETag, CDN)។ GraphQL៖ POST តាមលំនាំដើម ដូច្នេះប្រើ persisted query តាម GET ឬ cache client ធ្វើឲ្យធម្មតា។||
Status and errors|REST: meaningful HTTP status codes and problem details. GraphQL: usually 200 with an errors array and partial data.|REST៖ កូដស្ថានភាព HTTP មានអត្ថន័យ និង problem details។ GraphQL៖ ជាធម្មតា 200 ជាមួយអារេ errors និងទិន្នន័យមួយផ្នែក។||
Typing and discovery|REST: optional (OpenAPI). GraphQL: mandatory strongly typed schema with introspection.|REST៖ ស្រេចចិត្ត (OpenAPI)។ GraphQL៖ schema មានប្រភេទរឹងមាំដែលតម្រូវ ជាមួយ introspection។||
Versioning|REST: URI or header versions. GraphQL: evolve the schema, deprecate fields, avoid versions.|REST៖ កំណែ URI ឬ header។ GraphQL៖ វិវត្ត schema បោះបង់វាល ជៀសវាងកំណែ។||
Performance risks|REST: chatty clients, N+1 across calls. GraphQL: N+1 in resolvers, expensive nested queries; needs depth/cost limits.|REST៖ client និយាយច្រើន N+1 ឆ្លងការហៅ។ GraphQL៖ N+1 ក្នុង resolver សំណួរស៊ីជម្រៅថ្លៃ ត្រូវការដែនកំណត់ជម្រៅ/ថ្លៃ។||
Security|REST: per-endpoint authorization and rate limits are simple. GraphQL: field-level authz, introspection control, query cost limits, batching abuse.|REST៖ authorization និងដែនកំណត់អត្រាក្នុងមួយ endpoint សាមញ្ញ។ GraphQL៖ authz កម្រិតវាល ការគ្រប់គ្រង introspection ដែនកំណត់ថ្លៃសំណួរ ការបំពាន batching។||
File upload and streaming|REST: multipart and range requests are natural. GraphQL: needs the multipart request spec; subscriptions for real time.|REST៖ multipart និងសំណើ range ធម្មជាតិ។ GraphQL៖ ត្រូវការ multipart request spec subscription សម្រាប់ពេលវេលាជាក់ស្តែង។||
Tooling|REST: OpenAPI, Postman, curl everywhere. GraphQL: GraphiQL, Apollo, codegen from schema.|REST៖ OpenAPI, Postman, curl គ្រប់ទីកន្លែង។ GraphQL៖ GraphiQL, Apollo, codegen ពី schema។||
`),
  ),
  sec(
    "recommend",
    "Recommendation per scenario",
    "អនុសាសន៍តាមស្ថានភាព",
    table(`
Public API for many unknown clients|Choose REST: simple, cacheable, easy to rate limit and document.|ជ្រើស REST៖ សាមញ្ញ cacheable ងាយកំណត់អត្រា និងចងក្រងឯកសារ។||
Mobile or UI with varied screens|Choose GraphQL (or a BFF): one round trip with exactly the fields each screen needs.|ជ្រើស GraphQL (ឬ BFF)៖ ដំណើរមួយជុំជាមួយវាលដែលអេក្រង់នីមួយៗត្រូវការពិតប្រាកដ។||
Aggregating many backends|Choose GraphQL federation or a gateway to hide service boundaries.|ជ្រើស GraphQL federation ឬ gateway ដើម្បីលាក់ព្រំដែនសេវាកម្ម។||
CRUD service with heavy caching or CDN|Choose REST with HTTP caching.|ជ្រើស REST ជាមួយ HTTP caching។||
Small team, simple domain|Choose REST: less infrastructure and learning curve.|ជ្រើស REST៖ ហេដ្ឋារចនាសម្ព័ន្ធតិចជាង និងខ្សែកោងរៀនតិចជាង។||
Both|Many teams expose REST for partners and GraphQL for their own front ends.|ក្រុមជាច្រើនបង្ហាញ REST សម្រាប់ដៃគូ និង GraphQL សម្រាប់ផ្នែកខាងមុខផ្ទាល់ខ្លួន។||
`),
  ),
];

export const restVsSoapSections: RefSection[] = [
  sec(
    "criteria",
    "Criteria comparison",
    "ការប្រៀបធៀបតាមលក្ខណៈវិនិច្ឆ័យ",
    table(`
Nature|REST: architectural style over HTTP. SOAP: strict protocol (W3C) with an XML envelope.|REST៖ រចនាបថស្ថាបត្យកម្មលើ HTTP។ SOAP៖ ពិធីការតឹងរឹង (W3C) ជាមួយ envelope XML។||
Format|REST: JSON, XML, others. SOAP: XML only, with an Envelope/Header/Body.|REST៖ JSON, XML, ផ្សេងទៀត។ SOAP៖ XML តែប៉ុណ្ណោះ ជាមួយ Envelope/Header/Body។||
Contract|REST: OpenAPI (optional, often added later). SOAP: WSDL + XSD, contract-first and machine-enforced.|REST៖ OpenAPI (ស្រេចចិត្ត ច្រើនបន្ថែមក្រោយ)។ SOAP៖ WSDL + XSD ចាប់ផ្ដើមដោយកិច្ចសន្យា និងអនុវត្តដោយម៉ាស៊ីន។||
Transport|REST: HTTP only, uses methods and status codes. SOAP: HTTP, SMTP, JMS, TCP; usually POST to one endpoint.|REST៖ HTTP តែប៉ុណ្ណោះ ប្រើ method និងកូដស្ថានភាព។ SOAP៖ HTTP, SMTP, JMS, TCP ជាធម្មតា POST ទៅ endpoint មួយ។||
Security|REST: TLS, OAuth 2.0, JWT. SOAP: TLS plus WS-Security (message-level signing/encryption).|REST៖ TLS, OAuth 2.0, JWT។ SOAP៖ TLS បូក WS-Security (ការចុះហត្ថលេខា/អ៊ិនគ្រីបកម្រិតសារ)។||
Reliability and transactions|REST: client retries, idempotency keys. SOAP: WS-ReliableMessaging and WS-AtomicTransaction standards.|REST៖ client សាកល្បងឡើងវិញ idempotency key។ SOAP៖ ស្តង់ដារ WS-ReliableMessaging និង WS-AtomicTransaction។||
Caching|REST: HTTP caching for GET. SOAP: responses to POST are effectively not cacheable.|REST៖ HTTP caching សម្រាប់ GET។ SOAP៖ ការឆ្លើយតបចំពោះ POST ជាក់ស្តែងមិន cacheable។||
Payload size and speed|REST/JSON is smaller and faster to parse; SOAP envelopes and namespaces add overhead.|REST/JSON តូចជាង និងបកស្រាយលឿនជាង envelope និង namespace របស់ SOAP បន្ថែមការចំណាយ។||
Errors|REST: HTTP status plus problem details. SOAP: Fault element, usually HTTP 500.|REST៖ ស្ថានភាព HTTP បូក problem details។ SOAP៖ ធាតុ Fault ជាធម្មតា HTTP 500។||
Tooling|REST: curl, Postman, any language. SOAP: code generation from WSDL (CXF, JAX-WS, WCF), SoapUI.|REST៖ curl, Postman, ភាសាណាក៏បាន។ SOAP៖ ការបង្កើតកូដពី WSDL (CXF, JAX-WS, WCF) SoapUI។||
`),
  ),
  sec(
    "recommend",
    "Recommendation per scenario",
    "អនុសាសន៍តាមស្ថានភាព",
    table(`
New public or mobile API|Choose REST with JSON and OpenAPI.|ជ្រើស REST ជាមួយ JSON និង OpenAPI។||
Enterprise integration with strict contracts|Choose SOAP when partners mandate WSDL, WS-Security or WS-AtomicTransaction (banking, telecom, government).|ជ្រើស SOAP ពេលដៃគូតម្រូវ WSDL, WS-Security ឬ WS-AtomicTransaction (ធនាគារ ទូរគមនាគមន៍ រដ្ឋាភិបាល)។||
Existing SOAP system|Keep SOAP behind a REST facade or gateway for new consumers instead of rewriting.|រក្សា SOAP ក្រោយ facade REST ឬ gateway សម្រាប់ consumer ថ្មី ជំនួសការសរសេរឡើងវិញ។||
Message-level security across intermediaries|SOAP with WS-Security keeps signatures and encryption end to end.|SOAP ជាមួយ WS-Security រក្សាហត្ថលេខា និងការអ៊ិនគ្រីបពីចុងដល់ចុង។||
Browsers and light clients|REST: no XML tooling required.|REST៖ មិនត្រូវការឧបករណ៍ XML ទេ។||
`),
  ),
];

export const restVsGrpcSections: RefSection[] = [
  sec(
    "criteria",
    "Criteria comparison",
    "ការប្រៀបធៀបតាមលក្ខណៈវិនិច្ឆ័យ",
    table(`
Protocol|REST: HTTP/1.1, 2 or 3 with resource URLs. gRPC: HTTP/2 only with service/method RPCs.|REST៖ HTTP/1.1, 2 ឬ 3 ជាមួយ URL resource។ gRPC៖ HTTP/2 តែប៉ុណ្ណោះ ជាមួយ RPC service/method។||
Payload|REST: JSON text (human-readable). gRPC: Protocol Buffers binary, typically 3 to 10 times smaller and faster to parse.|REST៖ អត្ថបទ JSON (អានបានដោយមនុស្ស)។ gRPC៖ គោលពីរ Protocol Buffers ជាធម្មតាតូចជាង 3 ដល់ 10 ដង និងបកស្រាយលឿនជាង។||
Contract|REST: OpenAPI optional. gRPC: mandatory .proto with generated clients in many languages.|REST៖ OpenAPI ស្រេចចិត្ត។ gRPC៖ .proto តម្រូវ ជាមួយ client ដែលបង្កើតក្នុងភាសាច្រើន។||
Streaming|REST: SSE or WebSocket add-ons. gRPC: built-in unary, server, client and bidirectional streaming.|REST៖ បន្ថែម SSE ឬ WebSocket។ gRPC៖ unary, server, client និង bidirectional streaming ភ្ជាប់មកស្រាប់។||
Browser support|REST: native. gRPC: needs gRPC-Web or Connect and a proxy.|REST៖ ដើម។ gRPC៖ ត្រូវការ gRPC-Web ឬ Connect និង proxy។||
Caching and CDN|REST: HTTP caching works. gRPC: POST-only, not cacheable by standard caches.|REST៖ HTTP caching ដំណើរការ។ gRPC៖ POST តែប៉ុណ្ណោះ មិន cacheable ដោយ cache ស្តង់ដារ។||
Debugging|REST: curl and browser. gRPC: grpcurl, Postman, reflection; binary needs tools.|REST៖ curl និងកម្មវិធីរុករក។ gRPC៖ grpcurl, Postman, reflection; គោលពីរត្រូវការឧបករណ៍។||
Errors|REST: HTTP status plus problem details. gRPC: 17 status codes plus rich error details.|REST៖ ស្ថានភាព HTTP បូក problem details។ gRPC៖ កូដស្ថានភាព 17 បូក error details ដែលសម្បូរបែប។||
Deadlines and cancellation|REST: ad-hoc timeouts. gRPC: first-class deadlines propagated across calls.|REST៖ timeout ad-hoc។ gRPC៖ deadline ថ្នាក់ទីមួយដែលផ្សព្វផ្សាយឆ្លងការហៅ។||
Evolution|REST: add fields, version URLs. gRPC: add fields with new numbers; buf breaking checks in CI.|REST៖ បន្ថែមវាល កំណែ URL។ gRPC៖ បន្ថែមវាលជាមួយលេខថ្មី buf breaking ពិនិត្យក្នុង CI។||
`),
  ),
  sec(
    "recommend",
    "Recommendation per scenario",
    "អនុសាសន៍តាមស្ថានភាព",
    table(`
Public and partner APIs|Choose REST: universal clients, caching, easy onboarding.|ជ្រើស REST៖ client សកល cache ការចូលរួមងាយ។||
Internal microservices with high throughput|Choose gRPC: low latency, strong contracts, streaming, deadlines.|ជ្រើស gRPC៖ latency ទាប កិច្ចសន្យារឹងមាំ streaming deadline។||
Polyglot internal platform|Choose gRPC for generated clients in Java, Go, Python and more from one .proto.|ជ្រើស gRPC សម្រាប់ client ដែលបង្កើតក្នុង Java, Go, Python និងច្រើនទៀតពី .proto មួយ។||
Browser front end|Choose REST or GraphQL, or gRPC-Web/Connect behind a gateway.|ជ្រើស REST ឬ GraphQL ឬ gRPC-Web/Connect ក្រោយ gateway។||
Mobile on poor networks|gRPC saves bandwidth, but verify proxy and firewall support for HTTP/2.|gRPC សន្សំ bandwidth ប៉ុន្តែផ្ទៀងផ្ទាត់ការគាំទ្រ proxy និង firewall សម្រាប់ HTTP/2។||
Mixed|Expose gRPC internally and transcode to REST at the edge (grpc-gateway, Envoy, Spring Cloud Gateway).|បង្ហាញ gRPC ខាងក្នុង ហើយបំប្លែងទៅ REST នៅ edge (grpc-gateway, Envoy, Spring Cloud Gateway)។||https://github.com/grpc-ecosystem/grpc-gateway
`),
  ),
];

export const wsVsSseSections: RefSection[] = [
  sec(
    "criteria",
    "Criteria comparison",
    "ការប្រៀបធៀបតាមលក្ខណៈវិនិច្ឆ័យ",
    table(`
Direction|WebSocket: full-duplex, both sides send at any time. SSE: server to client only; the client uses normal HTTP requests to send.|WebSocket៖ full-duplex ភាគីទាំងពីរផ្ញើបានគ្រប់ពេល។ SSE៖ ម៉ាស៊ីនមេទៅ client តែប៉ុណ្ណោះ client ប្រើសំណើ HTTP ធម្មតាដើម្បីផ្ញើ។||
Protocol|WebSocket: its own framed protocol after an HTTP Upgrade (ws/wss). SSE: plain HTTP response with text/event-stream.|WebSocket៖ ពិធីការ frame ផ្ទាល់ខ្លួនបន្ទាប់ពី HTTP Upgrade (ws/wss)។ SSE៖ ការឆ្លើយតប HTTP ធម្មតាជាមួយ text/event-stream។||
Data types|WebSocket: text and binary. SSE: UTF-8 text only (encode binary as Base64).|WebSocket៖ អត្ថបទ និងគោលពីរ។ SSE៖ អត្ថបទ UTF-8 តែប៉ុណ្ណោះ (អ៊ិនកូដគោលពីរជា Base64)។||
Reconnection|WebSocket: you implement it (backoff, resume). SSE: automatic with Last-Event-ID resume built in.|WebSocket៖ អ្នកអនុវត្តវា (backoff, resume)។ SSE៖ ស្វ័យប្រវត្តិ ជាមួយ Last-Event-ID resume ភ្ជាប់មកស្រាប់។||
Infrastructure|WebSocket: needs proxy support for Upgrade, sticky or stateful scaling. SSE: works through standard HTTP infrastructure, HTTP/2 multiplexing, simple auth with cookies.|WebSocket៖ ត្រូវការ proxy គាំទ្រ Upgrade ការពង្រីកស្ថានភាព។ SSE៖ ដំណើរការតាមហេដ្ឋារចនាសម្ព័ន្ធ HTTP ស្តង់ដារ HTTP/2 multiplexing auth សាមញ្ញជាមួយ cookie។||
Authentication|WebSocket: browsers cannot set headers, so cookies or tickets. SSE (EventSource): cookies only; use fetch streams for Authorization headers.|WebSocket៖ កម្មវិធីរុករកមិនអាចកំណត់ header ដូច្នេះ cookie ឬ ticket។ SSE (EventSource)៖ cookie តែប៉ុណ្ណោះ ប្រើស្ទ្រីម fetch សម្រាប់ header Authorization។||
Connection limits|WebSocket: not subject to the 6-per-host HTTP/1.1 limit. SSE: counts against it on HTTP/1.1 (fine on HTTP/2).|WebSocket៖ មិនស្ថិតក្រោមដែនកំណត់ 6 ក្នុងមួយ host របស់ HTTP/1.1។ SSE៖ រាប់ទល់នឹងវាលើ HTTP/1.1 (ល្អលើ HTTP/2)។||
Latency and overhead|WebSocket: tiny frame headers after the handshake. SSE: small text framing; both are low latency.|WebSocket៖ header frame តូចបន្ទាប់ពីការចាប់ដៃ។ SSE៖ framing អត្ថបទតូច ទាំងពីរ latency ទាប។||
Backpressure|WebSocket: manual (bufferedAmount). SSE: relies on TCP flow control; slow clients block or get dropped.|WebSocket៖ ដោយដៃ (bufferedAmount)។ SSE៖ ពឹងលើ TCP flow control client យឺតត្រូវបានរារាំង ឬទម្លាក់។||
Security|WebSocket: validate Origin yourself (no CORS), use wss. SSE: regular CORS rules apply.|WebSocket៖ ផ្ទៀងផ្ទាត់ Origin ដោយខ្លួនឯង (គ្មាន CORS) ប្រើ wss។ SSE៖ ច្បាប់ CORS ធម្មតាអនុវត្ត។||
`),
  ),
  sec(
    "recommend",
    "Recommendation per scenario",
    "អនុសាសន៍តាមស្ថានភាព",
    table(`
Live dashboards, notifications, price tickers|Choose SSE: one-way push, auto-reconnect, works with HTTP infrastructure.|ជ្រើស SSE៖ រុញម្ខាង តភ្ជាប់ឡើងវិញដោយស្វ័យប្រវត្តិ ដំណើរការជាមួយហេដ្ឋារចនាសម្ព័ន្ធ HTTP។||
Chat, collaborative editing, multiplayer games|Choose WebSocket: frequent two-way messages with low latency.|ជ្រើស WebSocket៖ សារពីរទិសញឹកញាប់ជាមួយ latency ទាប។||
Streaming LLM tokens|Choose SSE (or fetch streaming): server-to-client text over POST with fetch.|ជ្រើស SSE (ឬ fetch streaming)៖ អត្ថបទម៉ាស៊ីនមេទៅ client តាម POST ជាមួយ fetch។||
Binary data (audio, video, protobuf)|Choose WebSocket (or WebTransport).|ជ្រើស WebSocket (ឬ WebTransport)។||
Restrictive corporate proxies|Choose SSE: plain HTTP is least likely to be blocked.|ជ្រើស SSE៖ HTTP ធម្មតាមានលទ្ធភាពតិចបំផុតក្នុងការត្រូវបានរារាំង។||
Mobile apps with battery constraints|Either; keep heartbeats infrequent and use push notifications when in background.|ទាំងពីរ រក្សា heartbeat មិនញឹកញាប់ ហើយប្រើការជូនដំណឹងរុញពេលនៅផ្ទៃខាងក្រោយ។||
Need both|Use SSE for the downstream feed and normal POST requests for commands.|ប្រើ SSE សម្រាប់ feed ចុះក្រោម និងសំណើ POST ធម្មតាសម្រាប់ពាក្យបញ្ជា។||
`),
  ),
];

export const owaspSections: RefSection[] = [
  sec(
    "top10",
    "OWASP API Security Top 10 2023",
    "OWASP API Security Top 10 2023",
    table(
      `
API1:2023 Broken Object Level Authorization|Description: endpoints take an object id and do not verify that the caller may access that object. Attack: change /orders/1001 to /orders/1002 and read another user's order. Prevention: enforce an ownership/policy check for every object access, use unpredictable ids as defence in depth, and write tests that try other users' ids.|ការពិពណ៌នា៖ endpoint ទទួល id object ហើយមិនផ្ទៀងផ្ទាត់ថាអ្នកហៅអាចចូល object នោះ។ ការវាយប្រហារ៖ ប្តូរ /orders/1001 ទៅ /orders/1002 ហើយអានការបញ្ជាទិញរបស់អ្នកប្រើផ្សេង។ ការការពារ៖ អនុវត្តការត្រួតពិនិត្យម្ចាស់/គោលនយោបាយសម្រាប់រាល់ការចូល object ប្រើ id មិនអាចទាយបានជាការការពារជាស្រទាប់ និងសរសេរតេស្តដែលសាកល្បង id របស់អ្នកប្រើផ្សេង។|GET /api/orders/1002|${O}0xa1-broken-object-level-authorization
API2:2023 Broken Authentication|Description: weak or missing authentication mechanisms. Attack: credential stuffing, brute force on login, unsigned or alg=none JWTs, tokens in URLs. Prevention: use standard flows, rate limit and lock out, MFA, validate JWT signature/iss/aud/exp, short-lived tokens, protect password reset and API keys.|ការពិពណ៌នា៖ យន្តការផ្ទៀងផ្ទាត់ខ្សោយ ឬបាត់។ ការវាយប្រហារ៖ credential stuffing, brute force លើការចូល JWT គ្មានហត្ថលេខា ឬ alg=none token ក្នុង URL។ ការការពារ៖ ប្រើលំហូរស្តង់ដារ កំណត់អត្រា និង lockout MFA ផ្ទៀងផ្ទាត់ហត្ថលេខា/iss/aud/exp របស់ JWT token អាយុខ្លី ការពារការកំណត់ពាក្យសម្ងាត់ឡើងវិញ និង API key។|POST /login (10000 passwords)|${O}0xa2-broken-authentication
API3:2023 Broken Object Property Level Authorization|Description: the API exposes or accepts properties the caller should not see or change (merges excessive data exposure and mass assignment). Attack: PATCH {"role":"admin"}, or reading internal fields like isAdmin or ssn. Prevention: return explicit DTOs, allow-list writable fields, avoid generic to_json and bind-all helpers.|ការពិពណ៌នា៖ API បង្ហាញ ឬទទួល property ដែលអ្នកហៅមិនគួរឃើញ ឬផ្លាស់ប្តូរ (រួមបញ្ចូលការលេចទិន្នន័យលើស និង mass assignment)។ ការវាយប្រហារ៖ PATCH {"role":"admin"} ឬអានវាលខាងក្នុងដូច isAdmin ឬ ssn។ ការការពារ៖ ត្រឡប់ DTO ច្បាស់លាស់ បញ្ជីអនុញ្ញាតវាលដែលសរសេរបាន ជៀសវាង to_json ទូទៅ និង helper bind-all។|PATCH /users/7 {"role":"admin"}|${O}0xa3-broken-object-property-level-authorization
API4:2023 Unrestricted Resource Consumption|Description: no limits on requests, payload size, page size, query cost or third-party spend. Attack: limit=1000000, huge uploads, expensive GraphQL queries, SMS/OTP flooding. Prevention: rate limits, max sizes and page size, timeouts, query cost limits, per-operation spending caps and alerts.|ការពិពណ៌នា៖ គ្មានដែនកំណត់លើសំណើ ទំហំ payload ទំហំទំព័រ ថ្លៃសំណួរ ឬការចំណាយភាគីទីបី។ ការវាយប្រហារ៖ limit=1000000 ការផ្ទុកឡើងធំ សំណួរ GraphQL ថ្លៃ ទឹកជំនន់ SMS/OTP។ ការការពារ៖ ដែនកំណត់អត្រា ទំហំ និងទំហំទំព័រអតិបរមា timeout ដែនកំណត់ថ្លៃសំណួរ ពិដានចំណាយក្នុងមួយប្រតិបត្តិការ និងការជូនដំណឹង។|GET /items?limit=1000000|${O}0xa4-unrestricted-resource-consumption
API5:2023 Broken Function Level Authorization|Description: administrative or privileged functions are reachable by normal users. Attack: a user calls DELETE /api/admin/users/9 or switches GET to PUT/DELETE on a resource. Prevention: deny by default, central role checks per function and method, separate admin APIs, and test the role matrix.|ការពិពណ៌នា៖ មុខងារ administrative ឬមានសិទ្ធិអាចចូលបានដោយអ្នកប្រើធម្មតា។ ការវាយប្រហារ៖ អ្នកប្រើហៅ DELETE /api/admin/users/9 ឬប្តូរ GET ទៅ PUT/DELETE លើ resource។ ការការពារ៖ បដិសេធតាមលំនាំដើម ការត្រួតពិនិត្យតួនាទីកណ្តាលក្នុងមួយមុខងារ និង method API admin ដាច់ដោយឡែក និងសាកល្បងតារាងតួនាទី។|DELETE /api/admin/users/9|${O}0xa5-broken-function-level-authorization
API6:2023 Unrestricted Access to Sensitive Business Flows|Description: a legitimate flow can be abused at scale. Attack: bots buying all tickets, mass account creation, review or referral abuse. Prevention: identify sensitive flows, add rate limits per flow and device, bot detection, CAPTCHA or step-up verification, and business-logic monitoring.|ការពិពណ៌នា៖ លំហូរស្របច្បាប់អាចត្រូវបានបំពានលើមាត្រដ្ឋាន។ ការវាយប្រហារ៖ bot ទិញសំបុត្រទាំងអស់ ការបង្កើតគណនីដ៏ច្រើន ការបំពានការវាយតម្លៃ ឬការណែនាំ។ ការការពារ៖ កំណត់លំហូររសើប ដែនកំណត់អត្រាក្នុងមួយលំហូរ និងឧបករណ៍ ការរកឃើញ bot CAPTCHA ឬការផ្ទៀងផ្ទាត់កម្រិតខ្ពស់ និងការតាមដានតក្កវិជ្ជាជំនួញ។|POST /tickets/buy (bot)|${O}0xa6-unrestricted-access-to-sensitive-business-flows
API7:2023 Server Side Request Forgery|Description: the API fetches a remote resource from a user-supplied URL without validation. Attack: url=http://169.254.169.254/latest/meta-data/ reads cloud credentials or probes internal hosts. Prevention: allow-list schemes and hosts, resolve and block private/loopback/link-local ranges, disable redirects or re-validate, isolate the fetcher network, never return raw responses.|ការពិពណ៌នា៖ API ទាញ resource ពីចម្ងាយពី URL ដែលអ្នកប្រើផ្តល់ដោយគ្មានការផ្ទៀងផ្ទាត់។ ការវាយប្រហារ៖ url=http://169.254.169.254/latest/meta-data/ អានព័ត៌មានសម្គាល់ cloud ឬស៊ើបអង្កេត host ខាងក្នុង។ ការការពារ៖ បញ្ជីអនុញ្ញាត scheme និង host ដោះស្រាយ និងរារាំងជួរ private/loopback/link-local បិទការបញ្ជូនបន្ត ឬផ្ទៀងផ្ទាត់ម្តងទៀត ញែកបណ្តាញ fetcher កុំត្រឡប់ការឆ្លើយតបដើម។|POST /fetch {"url":"http://169.254.169.254/"}|${O}0xa7-server-side-request-forgery
API8:2023 Security Misconfiguration|Description: insecure defaults, missing hardening or inconsistent configuration across the stack. Attack: verbose stack traces, permissive CORS with credentials, missing TLS, unnecessary HTTP methods, default credentials. Prevention: repeatable hardening, remove unused features, review CORS, TLS everywhere, security headers, patching, automated configuration scans.|ការពិពណ៌នា៖ លំនាំដើមមិនសុវត្ថិភាព ការពង្រឹងបាត់ ឬការកំណត់រចនាសម្ព័ន្ធមិនស៊ីសង្វាក់ក្នុងជង់។ ការវាយប្រហារ៖ stack trace វែង CORS អនុញ្ញាតជាមួយ credentials គ្មាន TLS method HTTP មិនចាំបាច់ ព័ត៌មានសម្គាល់លំនាំដើម។ ការការពារ៖ ការពង្រឹងដែលអាចធ្វើម្តងទៀត លុបមុខងារមិនប្រើ ពិនិត្យ CORS TLS គ្រប់ទីកន្លែង header សុវត្ថិភាព ការជួសជុល និងការស្កេនការកំណត់រចនាសម្ព័ន្ធស្វ័យប្រវត្តិ។|Access-Control-Allow-Origin: reflected|${O}0xa8-security-misconfiguration
API9:2023 Improper Inventory Management|Description: unknown, outdated or undocumented API versions and hosts stay exposed. Attack: using forgotten /v1 or beta/debug hosts that lack current controls, or exposed non-production data. Prevention: inventory all hosts and versions, document with OpenAPI, retire old versions with Sunset, never expose production data in test environments.|ការពិពណ៌នា៖ កំណែ និង host API ដែលមិនស្គាល់ ហួសសម័យ ឬមិនមានឯកសារនៅតែត្រូវបានបង្ហាញ។ ការវាយប្រហារ៖ ប្រើ /v1 ដែលត្រូវបានភ្លេច ឬ host beta/debug ដែលខ្វះការគ្រប់គ្រងបច្ចុប្បន្ន ឬទិន្នន័យមិនមែនផលិតកម្មដែលត្រូវបានបង្ហាញ។ ការការពារ៖ បញ្ជីគ្រប់ host និងកំណែ ចងក្រងឯកសារជាមួយ OpenAPI ដកចេញកំណែចាស់ជាមួយ Sunset កុំបង្ហាញទិន្នន័យផលិតកម្មក្នុងបរិស្ថានសាកល្បង។|GET https://beta.api.example.com/v1/|${O}0xa9-improper-inventory-management
API10:2023 Unsafe Consumption of APIs|Description: your service trusts data from third-party APIs more than user input. Attack: a compromised or malicious upstream returns payloads that cause injection, redirects to attacker URLs or oversized data. Prevention: validate and sanitise upstream data like user input, enforce TLS and timeouts, limit redirects and sizes, vet providers.|ការពិពណ៌នា៖ សេវាកម្មរបស់អ្នកជឿទិន្នន័យពី API ភាគីទីបីជាងការបញ្ចូលរបស់អ្នកប្រើ។ ការវាយប្រហារ៖ upstream ដែលត្រូវបានសម្របសម្រួល ឬអាក្រក់ត្រឡប់ payload ដែលបង្ក injection ការបញ្ជូនបន្តទៅ URL របស់អ្នកវាយប្រហារ ឬទិន្នន័យធំពេក។ ការការពារ៖ ផ្ទៀងផ្ទាត់ និងសម្អាតទិន្នន័យ upstream ដូចការបញ្ចូលអ្នកប្រើ បង្ខំ TLS និង timeout កំណត់ការបញ្ជូនបន្ត និងទំហំ ពិនិត្យអ្នកផ្តល់សេវា។|{"callback":"http://evil.example"}|${O}0xaa-unsafe-consumption-of-apis
`.replace(/\$\{O\}/g, O),
    ),
  ),
  sec(
    "tools",
    "Using the Top 10",
    "ការប្រើ Top 10",
    table(`
Edition|The 2023 edition replaced 2019: BOLA stays first, excessive data exposure and mass assignment merged into API3, SSRF, business-flow abuse and unsafe consumption are new, and logging/injection moved out.|ការបោះពុម្ព 2023 ជំនួស 2019៖ BOLA នៅទីមួយ ការលេចទិន្នន័យលើស និង mass assignment បញ្ចូលគ្នាក្នុង API3 SSRF ការបំពានលំហូរជំនួញ និងការប្រើមិនសុវត្ថិភាពជាថ្មី ហើយ logging/injection ផ្លាស់ចេញ។||https://owasp.org/API-Security/editions/2023/en/0x11-t10/
Threat modelling|Map each endpoint to the ten risks and note the control that mitigates it.|គូសផែនទី endpoint នីមួយៗទៅហានិភ័យទាំងដប់ ហើយកត់ចំណាំការគ្រប់គ្រងដែលកាត់បន្ថយវា។||https://owasp.org/API-Security/editions/2023/en/0x00-header/
Testing|Use OWASP ZAP, Burp, Schemathesis and manual authorization matrix tests against an environment you own and are authorised to test.|ប្រើ OWASP ZAP, Burp, Schemathesis និងតេស្តតារាង authorization ដោយដៃលើបរិស្ថានដែលអ្នកជាម្ចាស់ និងមានការអនុញ្ញាតសាកល្បង។||https://owasp.org/www-project-api-security/
Related cheat sheets|REST Security, Authorization, Input Validation and SSRF Prevention cheat sheets give implementation detail.|REST Security, Authorization, Input Validation និង SSRF Prevention cheat sheet ផ្តល់ព័ត៌មានអនុវត្តលម្អិត។||https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html
`),
  ),
];

export const bestPracticesSections: RefSection[] = [
  sec(
    "design",
    "Design",
    "ការរចនា",
    table(`
Design first|Write the OpenAPI contract and review it with consumers before coding; lint it (Spectral) in CI.|សរសេរកិច្ចសន្យា OpenAPI ហើយពិនិត្យជាមួយ consumer មុនសរសេរកូដ lint វា (Spectral) ក្នុង CI។||https://stoplight.io/open-source/spectral
Consistent naming|Plural nouns, one casing style, one date format, one error format, same pagination everywhere.|នាមពហុវចនៈ រចនាបថអក្សរមួយ ទម្រង់កាលបរិច្ឆេទមួយ ទម្រង់កំហុសមួយ ការបែងចែកទំព័រដូចគ្នាគ្រប់ទីកន្លែង។||
Correct HTTP semantics|Right methods, status codes, idempotency, caching and content negotiation (see the reference tools).|method កូដស្ថានភាព idempotency caching និង content negotiation ត្រឹមត្រូវ (មើលឧបករណ៍យោង)។||rfc9110
Backward compatibility|Only additive changes within a version; tolerate unknown fields; deprecate with Deprecation and Sunset headers.|ការផ្លាស់ប្តូរបន្ថែមតែប៉ុណ្ណោះក្នុងកំណែមួយ អត់ធ្មត់វាលមិនស្គាល់ បោះបង់ជាមួយ header Deprecation និង Sunset។||rfc8594
Small, focused resources|Avoid god endpoints; model workflows as resources or sub-resources with explicit state.|ជៀសវាង endpoint ធំពេក ធ្វើគំរូលំហូរការងារជា resource ឬ sub-resource ជាមួយស្ថានភាពច្បាស់លាស់។||
Documentation|Reference docs from OpenAPI plus guides, runnable examples, a changelog, an error catalogue and a status page.|ឯកសារយោងពី OpenAPI បូកមគ្គុទ្ទេសក៍ ឧទាហរណ៍ដែលដំណើរការបាន changelog កាតាឡុកកំហុស និងទំព័រស្ថានភាព។||
`),
  ),
  sec(
    "build",
    "Security, reliability and operations",
    "សុវត្ថិភាព ភាពអាចទុកចិត្ត និងប្រតិបត្តិការ",
    table(`
Security by default|TLS, strong authN/authZ at object level, validation against schema, rate limits, size limits; see the OWASP API Security reference.|TLS, authN/authZ រឹងមាំកម្រិត object ការផ្ទៀងផ្ទាត់ទល់នឹង schema ដែនកំណត់អត្រា ដែនកំណត់ទំហំ មើលឯកសារយោង OWASP API Security។||https://owasp.org/API-Security/editions/2023/en/0x11-t10/
Idempotency and retries|Idempotency-Key for unsafe operations, Retry-After on 429/503, clients retry with backoff and jitter.|Idempotency-Key សម្រាប់ប្រតិបត្តិការមិនសុវត្ថិភាព Retry-After លើ 429/503 client សាកល្បងឡើងវិញជាមួយ backoff និង jitter។||
Timeouts everywhere|Every outbound call has a timeout, a retry budget and a circuit breaker; avoid cascading failures.|រាល់ការហៅចេញមាន timeout ថវិកាសាកល្បងឡើងវិញ និង circuit breaker ជៀសវាងការបរាជ័យជាខ្សែសង្វាក់។||
Observability|Structured logs, RED metrics, traces with traceparent, health endpoints and SLO alerts.|log មានរចនាសម្ព័ន្ធ metric RED trace ជាមួយ traceparent endpoint health និងការជូនដំណឹង SLO។||https://opentelemetry.io/docs/
Testing|Unit, integration, contract and a few end-to-end tests; negative paths and authorization matrix; run in CI on every change.|ឯកតា រួមបញ្ចូល កិច្ចសន្យា និងតេស្ត end-to-end តិចតួច ផ្លូវអវិជ្ជមាន និងតារាង authorization ដំណើរការក្នុង CI រាល់ការផ្លាស់ប្តូរ។||
Performance|Pagination limits, compression, HTTP caching, indexes, no N+1, load test before launch.|ដែនកំណត់ការបែងចែកទំព័រ ការបង្រួម HTTP caching index គ្មាន N+1 សាកល្បងផ្ទុកមុនបើកដំណើរការ។||
Data protection|Minimise personal data, mask it in logs, encrypt at rest, define retention, honour deletion requests.|កាត់បន្ថយទិន្នន័យផ្ទាល់ខ្លួន លាក់ក្នុង log អ៊ិនគ្រីបពេលផ្ទុក កំណត់ការរក្សាទុក គោរពសំណើលុប។||
Lifecycle|Version policy, deprecation schedule, inventory of hosts and versions, automated dependency updates.|គោលនយោបាយកំណែ កាលវិភាគបោះបង់ បញ្ជីរាយ host និងកំណែ ការធ្វើបច្ចុប្បន្នភាព dependency ស្វ័យប្រវត្តិ។||
Developer experience|Consistent errors with actionable detail, sandbox environment, SDKs generated from the spec, clear rate-limit headers.|កំហុសស្របគ្នាជាមួយព័ត៌មានលម្អិតដែលអាចធ្វើតាម បរិស្ថាន sandbox SDK បង្កើតពី spec header ដែនកំណត់អត្រាច្បាស់លាស់។||
Checklist before launch|Contract reviewed, auth tested, limits set, errors standard, docs published, monitoring and alerts live, rollback plan ready.|កិច្ចសន្យាត្រូវបានពិនិត្យ auth បានសាកល្បង ដែនកំណត់បានកំណត់ កំហុសស្តង់ដារ ឯកសារបានផ្សព្វផ្សាយ ការតាមដាន និងការជូនដំណឹងផ្ទាល់ ផែនការ rollback ត្រៀមរួច។||
`),
  ),
];
