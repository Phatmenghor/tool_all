/* API Tools: Learning & References. 46 offline, searchable, bilingual (EN + KH) reference documents. */
import type { ApiToolMap } from "../core/spec";
import { referenceTool, type RefMeta, type RefSection } from "./core";
import { crudSections, errorSections, filteringSections, paginationSections, restSections, versioningSections } from "./design-a";
import { apiAuthnSections, authzSections, gatewaySections, idempotencySections, rateLimitSections } from "./design-b";
import { contentTypeSections, methodsSections, statusSections } from "./http-core";
import { authenticationSections, cachingSections, cookiesSections, headersSections } from "./http-headers";
import { curlSections, http11Sections, http2Sections, http3Sections } from "./http-versions";
import { apiSecuritySections, contractSections, corsSections, monitoringSections, performanceSections, testingSections } from "./ops";
import { graphqlSections, soapSections, webhookSections, wsdlSections } from "./protocols-a";
import { grpcSections, mqttSections, protobufSections, sseSections, websocketSections } from "./protocols-b";
import {
  bestPracticesSections,
  owaspSections,
  restVsGraphqlSections,
  restVsGrpcSections,
  restVsSoapSections,
  wsVsSseSections,
} from "./compare";
import { jsonSchemaSections, openapiSections, swaggerSections } from "./specs";

type Def = Omit<RefMeta, "sections" | "link"> & { title: string; sections: RefSection[]; url?: string };

const L = (label: string, kh: string, url: string): RefMeta["link"] => ({ label: [label, kh], url });

const DEFS: Record<string, Def> = {
  "rest-api-reference": {
    title: "REST API Reference",
    nameKh: "ឯកសារយោង REST API",
    desc: [
      "REST constraints, resource and URI design, representations, long-running operations and the specifications behind well-designed HTTP APIs.",
      "ការកំណត់ REST ការរចនា resource និង URI representation ប្រតិបត្តិការរយៈពេលវែង និង specification ដែលនៅពីក្រោយ HTTP API ដែលរចនាល្អ។",
    ],
    use: [
      "Start here to design or review a REST API; open the CRUD, pagination, versioning and error references for each topic in depth.",
      "ចាប់ផ្ដើមនៅទីនេះដើម្បីរចនា ឬពិនិត្យ REST API សូមបើកឯកសារយោង CRUD, pagination, versioning និង error សម្រាប់ប្រធានបទនីមួយៗលម្អិត។",
    ],
    sections: restSections,
    sample: { query: "idempotent" },
    related: ["rest-api-crud-reference", "http-methods-reference", "api-development-best-practices"],
  },
  "http-methods-reference": {
    title: "HTTP Methods Reference",
    nameKh: "ឯកសារយោង HTTP Methods",
    desc: [
      "All nine HTTP methods with a safe, idempotent and cacheable matrix per RFC 9110, plus guidance on choosing a method.",
      "method HTTP ទាំងប្រាំបួន ជាមួយតារាង safe, idempotent និង cacheable តាម RFC 9110 និងការណែនាំជ្រើស method។",
    ],
    use: [
      "Use it when deciding between PUT, PATCH and POST or when you need to know which methods a client may retry.",
      "ប្រើពេលសម្រេចចិត្តរវាង PUT, PATCH និង POST ឬពេលត្រូវដឹងថា method ណាដែល client អាចសាកល្បងឡើងវិញ។",
    ],
    sections: methodsSections,
    sample: { query: "idempotent", section: "methods" },
    related: ["http-status-codes-reference", "rest-api-crud-reference", "api-idempotency-reference"],
    url: "https://www.rfc-editor.org/rfc/rfc9110#section-9",
  },
  "http-status-codes-reference": {
    title: "HTTP Status Codes Reference",
    nameKh: "ឯកសារយោង HTTP Status Codes",
    desc: [
      "Every IANA-registered HTTP status code from 100 to 511 (RFC 9110 and extensions) with usage notes, plus common non-standard codes.",
      "កូដស្ថានភាព HTTP ទាំងអស់ដែលចុះបញ្ជី IANA ពី 100 ដល់ 511 (RFC 9110 និងផ្នែកបន្ថែម) ជាមួយកំណត់ចំណាំប្រើ និងកូដមិនមែនស្តង់ដារទូទៅ។",
    ],
    use: [
      "Look up a code, its reason phrase and when to return it; filter by class (1xx to 5xx) or search by word such as redirect or retry.",
      "រកមើលកូដ reason phrase និងពេលត្រូវត្រឡប់ត្រង់តាមថ្នាក់ (1xx ដល់ 5xx) ឬស្វែងរកតាមពាក្យដូច redirect ឬ retry។",
    ],
    sections: statusSections,
    sample: { query: "cache", section: "3xx" },
    related: ["http-methods-reference", "api-error-handling-reference", "rest-api-crud-reference"],
    url: "https://www.rfc-editor.org/rfc/rfc9110#section-15",
  },
  "http-headers-reference": {
    title: "HTTP Headers Reference",
    nameKh: "ឯកសារយោង HTTP Headers",
    desc: [
      "Request, response, entity, caching, rate-limit, security and CORS headers with syntax, an example and a standard link.",
      "header សំណើ ការឆ្លើយតប entity cache ដែនកំណត់អត្រា សុវត្ថិភាព និង CORS ជាមួយវាក្យសម្ពន្ធ ឧទាហរណ៍ និងតំណស្តង់ដារ។",
    ],
    use: [
      "Find the exact name and syntax of a header; for the full semantics of caching or cookies open their dedicated references.",
      "រកឈ្មោះ និងវាក្យសម្ពន្ធពិតប្រាកដនៃ header សម្រាប់អត្ថន័យពេញលេញនៃ cache ឬ cookie សូមបើកឯកសារយោងជាក់លាក់របស់វា។",
    ],
    sections: headersSections,
    sample: { query: "origin" },
    related: ["http-caching-reference", "http-cookies-reference", "api-cors-reference"],
    url: "https://www.rfc-editor.org/rfc/rfc9110#section-6.3",
  },
  "http-content-types-reference": {
    title: "HTTP Content Types Reference",
    nameKh: "ឯកសារយោង HTTP Content Types",
    desc: [
      "Common media types for APIs, forms, documents and media: json, ndjson, problem+json, multipart, form and more, with naming and negotiation rules.",
      "media type ទូទៅសម្រាប់ API ទម្រង់ ឯកសារ និងមេឌៀ៖ json, ndjson, problem+json, multipart, form និងច្រើនទៀត ជាមួយច្បាប់ដាក់ឈ្មោះ និង negotiation។",
    ],
    use: [
      "Pick the correct Content-Type or Accept value, or check how vendor types and +json suffixes work.",
      "ជ្រើស Content-Type ឬតម្លៃ Accept ត្រឹមត្រូវ ឬពិនិត្យថា vendor type និងបច្ច័យ +json ដំណើរការយ៉ាងដូចម្តេច។",
    ],
    sections: contentTypeSections,
    sample: { query: "json", section: "structured" },
    related: ["http-headers-reference", "rest-api-reference", "api-error-handling-reference"],
    url: "https://www.rfc-editor.org/rfc/rfc6838",
  },
  "http-authentication-reference": {
    title: "HTTP Authentication Reference",
    nameKh: "ឯកសារយោង HTTP Authentication",
    desc: [
      "The RFC 9110 authentication framework, Basic (RFC 7617), Bearer (RFC 6750), Digest (RFC 7616), API keys, mTLS, OAuth 2.0 grants and HTTP Message Signatures.",
      "ក្របខ័ណ្ឌ authentication RFC 9110 Basic (RFC 7617) Bearer (RFC 6750) Digest (RFC 7616) API key mTLS ប្រភេទ grant OAuth 2.0 និង HTTP Message Signatures។",
    ],
    use: [
      "Use it to see how each scheme looks on the wire and which one fits; for API design advice open the API Authentication Reference.",
      "ប្រើដើម្បីមើលថាតើ scheme នីមួយៗមើលទៅយ៉ាងណាលើខ្សែ និង scheme ណាសមស្រប សម្រាប់ដំបូន្មានរចនា API សូមបើកឯកសារយោង API Authentication។",
    ],
    sections: authenticationSections,
    sample: { query: "bearer", section: "schemes" },
    related: ["api-authentication-reference", "api-authorization-reference", "http-headers-reference"],
    url: "https://www.rfc-editor.org/rfc/rfc9110#section-11",
  },
  "http-caching-reference": {
    title: "HTTP Caching Reference",
    nameKh: "ឯកសារយោង HTTP Caching",
    desc: [
      "RFC 9111 Cache-Control directives, validators (ETag, Last-Modified), Vary, stale-while-revalidate and ready-made recipes.",
      "directive Cache-Control របស់ RFC 9111 validator (ETag, Last-Modified) Vary stale-while-revalidate និងរូបមន្តរួចរាល់។",
    ],
    use: [
      "Choose Cache-Control values for assets, HTML and APIs, and understand revalidation and invalidation.",
      "ជ្រើសតម្លៃ Cache-Control សម្រាប់ asset HTML និង API និងយល់ពីការបញ្ជាក់ និងអសុពលភាព។",
    ],
    sections: cachingSections,
    sample: { query: "stale" },
    related: ["http-headers-reference", "api-performance-reference", "http-status-codes-reference"],
    url: "https://www.rfc-editor.org/rfc/rfc9111",
  },
  "http-cookies-reference": {
    title: "HTTP Cookies Reference",
    nameKh: "ឯកសារយោង HTTP Cookies",
    desc: [
      "Set-Cookie attributes of RFC 6265bis (Secure, HttpOnly, SameSite, Partitioned, prefixes), the Cookie header and session cookie recipes.",
      "attribute Set-Cookie របស់ RFC 6265bis (Secure, HttpOnly, SameSite, Partitioned, prefix) header Cookie និងរូបមន្ត session cookie។",
    ],
    use: [
      "Look up what an attribute does, or build a secure session cookie and understand CSRF and third-party cookie changes.",
      "រកមើលអ្វីដែល attribute ធ្វើ ឬបង្កើត session cookie សុវត្ថិភាព និងយល់ពីការផ្លាស់ប្តូរ CSRF និង cookie ភាគីទីបី។",
    ],
    sections: cookiesSections,
    sample: { query: "samesite" },
    related: ["http-headers-reference", "api-security-reference", "api-cors-reference"],
    url: "https://www.rfc-editor.org/rfc/rfc6265",
  },
  "http-1-1-reference": {
    title: "HTTP/1.1 Reference",
    nameKh: "ឯកសារយោង HTTP/1.1",
    desc: [
      "HTTP/1.1 message format of RFC 9112: request and status lines, framing, chunked coding, persistent connections and smuggling risks.",
      "ទម្រង់សារ HTTP/1.1 នៃ RFC 9112៖ request និង status line framing chunked coding ការតភ្ជាប់អចិន្ត្រៃយ៍ និងហានិភ័យ smuggling។",
    ],
    use: [
      "Read raw HTTP, debug with netcat or curl -v, or compare it with HTTP/2 and HTTP/3.",
      "អាន HTTP ដើម debug ជាមួយ netcat ឬ curl -v ឬប្រៀបធៀបជាមួយ HTTP/2 និង HTTP/3។",
    ],
    sections: http11Sections,
    sample: { query: "chunked" },
    related: ["http-2-reference", "http-3-reference", "http-headers-reference"],
    url: "https://www.rfc-editor.org/rfc/rfc9112",
  },
  "http-2-reference": {
    title: "HTTP/2 Reference",
    nameKh: "ឯកសារយោង HTTP/2",
    desc: [
      "HTTP/2 (RFC 9113): all frame types, streams and multiplexing, pseudo-headers, HPACK, flow control, error codes and the removal of server push.",
      "HTTP/2 (RFC 9113)៖ ប្រភេទ frame ទាំងអស់ stream និង multiplexing pseudo-header HPACK flow control កូដកំហុស និងការលុប server push។",
    ],
    use: [
      "Understand frames when reading Wireshark or nghttp2 output, and know why Rapid Reset and CONTINUATION floods matter.",
      "យល់ពី frame ពេលអាន Wireshark ឬលទ្ធផល nghttp2 ហើយដឹងថាហេតុអ្វី Rapid Reset និង CONTINUATION flood សំខាន់។",
    ],
    sections: http2Sections,
    sample: { query: "frame", section: "frames" },
    related: ["http-1-1-reference", "http-3-reference", "grpc-reference"],
    url: "https://www.rfc-editor.org/rfc/rfc9113",
  },
  "http-3-reference": {
    title: "HTTP/3 Reference",
    nameKh: "ឯកសារយោង HTTP/3",
    desc: [
      "HTTP/3 (RFC 9114) over QUIC (RFC 9000): UDP transport, 0-RTT, connection migration, QPACK, Alt-Svc discovery and fallback.",
      "HTTP/3 (RFC 9114) លើ QUIC (RFC 9000)៖ ការដឹកជញ្ជូន UDP 0-RTT ការផ្លាស់ទីការតភ្ជាប់ QPACK ការរកឃើញ Alt-Svc និង fallback។",
    ],
    use: [
      "Decide whether to enable HTTP/3 and how to test it with curl --http3 and Alt-Svc.",
      "សម្រេចថាតើត្រូវបើក HTTP/3 ឬអត់ និងវិធីសាកល្បងវាជាមួយ curl --http3 និង Alt-Svc។",
    ],
    sections: http3Sections,
    sample: { query: "qpack" },
    related: ["http-2-reference", "http-1-1-reference", "http-headers-reference"],
    url: "https://www.rfc-editor.org/rfc/rfc9114",
  },
  "curl-command-reference": {
    title: "cURL Command Reference",
    nameKh: "ឯកសារយោងពាក្យបញ្ជា cURL",
    desc: [
      "Grouped cURL options (request, auth and TLS, output, redirects and limits) with a runnable example each, plus common exit codes.",
      "ជម្រើស cURL ដែលដាក់ជាក្រុម (សំណើ auth និង TLS លទ្ធផល ការបញ្ជូនបន្ត និងដែនកំណត់) ជាមួយឧទាហរណ៍ដែលដំណើរការបានម្នាក់ៗ និង exit code ទូទៅ។",
    ],
    use: [
      "Find the right flag (--json, -w, --retry, --resolve) or decode an exit code before turning a command into code with the cURL tools.",
      "រក flag ត្រឹមត្រូវ (--json, -w, --retry, --resolve) ឬបកកូដ exit មុនបម្លែងពាក្យបញ្ជាទៅជាកូដជាមួយឧបករណ៍ cURL។",
    ],
    sections: curlSections,
    sample: { query: "retry" },
    related: ["http-headers-reference", "api-testing-reference", "http-methods-reference"],
    url: "https://curl.se/docs/manpage.html",
  },
  "openapi-reference": {
    title: "OpenAPI Reference",
    nameKh: "ឯកសារយោង OpenAPI",
    desc: [
      "OpenAPI 3.0 and 3.1 object by object: root fields, paths and operations, parameters, bodies, responses, schemas, security schemes and migration.",
      "OpenAPI 3.0 និង 3.1 object ម្តងមួយៗ៖ វាលឫស paths និង operation parameter body ការឆ្លើយតប schema security scheme និងចំណាំស្រុក។",
    ],
    use: [
      "Check which object holds a field and what changed between 3.0 and 3.1 while writing or reviewing a spec.",
      "ពិនិត្យថា object ណាកាន់វាល និងអ្វីដែលផ្លាស់ប្តូររវាង 3.0 និង 3.1 ពេលសរសេរ ឬពិនិត្យ spec។",
    ],
    sections: openapiSections,
    sample: { query: "nullable" },
    related: ["swagger-reference", "json-schema-reference", "api-contract-testing-reference"],
    url: "https://spec.openapis.org/oas/v3.1.0",
  },
  "swagger-reference": {
    title: "Swagger Reference",
    nameKh: "ឯកសារយោង Swagger",
    desc: [
      "Swagger 2.0 fields, how they map to OpenAPI 3.x, and the Swagger tooling (UI, Editor, Codegen) and springdoc.",
      "វាល Swagger 2.0 របៀបដែលវាគូសផែនទីទៅ OpenAPI 3.x និងឧបករណ៍ Swagger (UI, Editor, Codegen) និង springdoc។",
    ],
    use: [
      "Read or migrate a legacy Swagger 2.0 document, or learn what Swagger means today.",
      "អាន ឬធ្វើចំណាកស្រុកឯកសារ Swagger 2.0 ចាស់ ឬរៀនថា Swagger មានន័យអ្វីសព្វថ្ងៃ។",
    ],
    sections: swaggerSections,
    sample: { query: "body", section: "differences" },
    related: ["openapi-reference", "json-schema-reference", "api-documentation-generator"],
    url: "https://swagger.io/specification/v2/",
  },
  "json-schema-reference": {
    title: "JSON Schema Reference",
    nameKh: "ឯកសារយោង JSON Schema",
    desc: [
      "JSON Schema keywords by group (types, strings, numbers, objects, arrays, composition, conditionals) with draft differences from draft-04 to 2020-12.",
      "ពាក្យគន្លឹះ JSON Schema តាមក្រុម (ប្រភេទ string លេខ object array ការផ្សំ លក្ខខណ្ឌ) ជាមួយភាពខុសគ្នា draft ពី draft-04 ដល់ 2020-12។",
    ],
    use: [
      "Pick the right keyword and check whether your validator and OpenAPI version support it.",
      "ជ្រើសពាក្យគន្លឹះត្រឹមត្រូវ ហើយពិនិត្យថា validator និងកំណែ OpenAPI របស់អ្នកគាំទ្រវា។",
    ],
    sections: jsonSchemaSections,
    sample: { query: "additionalProperties" },
    related: ["openapi-reference", "swagger-reference", "api-contract-testing-reference"],
    url: "https://json-schema.org/specification",
  },
  "rest-api-crud-reference": {
    title: "REST API CRUD Reference",
    nameKh: "ឯកសារយោង REST API CRUD",
    desc: [
      "The CRUD to HTTP matrix: method, URI, success and failure status codes and idempotency for create, read, replace, patch and delete.",
      "តារាង CRUD ទៅ HTTP៖ method URI កូដស្ថានភាពជោគជ័យ និងបរាជ័យ និង idempotency សម្រាប់ create, read, replace, patch និង delete។",
    ],
    use: [
      "Return the right status for each operation and compare PUT, PATCH and POST for updates.",
      "ត្រឡប់ស្ថានភាពត្រឹមត្រូវសម្រាប់ប្រតិបត្តិការនីមួយៗ និងប្រៀបធៀប PUT, PATCH និង POST សម្រាប់ការធ្វើបច្ចុប្បន្នភាព។",
    ],
    sections: crudSections,
    sample: { query: "patch" },
    related: ["http-methods-reference", "http-status-codes-reference", "api-error-handling-reference"],
  },
  "api-pagination-reference": {
    title: "API Pagination Reference",
    nameKh: "ឯកសារយោង API Pagination",
    desc: [
      "Offset, page, cursor (keyset), time-based and Link-header pagination with trade-offs, limits, stable sorting and GraphQL connections.",
      "ការបែងចែកទំព័រ offset, page, cursor (keyset) តាមពេលវេលា និង Link-header ជាមួយការដោះដូរ ដែនកំណត់ ការតម្រៀបស្ថិរភាព និង GraphQL connection។",
    ],
    use: [
      "Choose a pagination style for a growing dataset and avoid duplicate or skipped rows.",
      "ជ្រើសរចនាប័ទ្មបែងចែកទំព័រសម្រាប់សំណុំទិន្នន័យដែលកើនឡើង ហើយជៀសវាងជួរស្ទួន ឬរំលង។",
    ],
    sections: paginationSections,
    sample: { query: "cursor" },
    related: ["api-filtering-and-sorting-reference", "rest-api-reference", "graphql-reference"],
  },
  "api-filtering-and-sorting-reference": {
    title: "API Filtering and Sorting Reference",
    nameKh: "ឯកសារយោង API Filtering និង Sorting",
    desc: [
      "Query conventions for filters (equality, operators, ranges, RSQL, OData), sorting, sparse fieldsets and expansion, with injection and DoS cautions.",
      "អនុសញ្ញា query សម្រាប់តម្រង (ស្មើ ប្រមាណវិធី ជួរ RSQL, OData) ការតម្រៀប sparse fieldset និងការពង្រីក ជាមួយការប្រុងប្រយ័ត្ន injection និង DoS។",
    ],
    use: [
      "Design list endpoints that clients can filter and sort safely and predictably.",
      "រចនា endpoint បញ្ជីដែល client អាចត្រង និងតម្រៀបដោយសុវត្ថិភាព និងអាចទាយទុកបាន។",
    ],
    sections: filteringSections,
    sample: { query: "sort" },
    related: ["api-pagination-reference", "rest-api-reference", "api-security-reference"],
  },
  "api-versioning-reference": {
    title: "API Versioning Reference",
    nameKh: "ឯកសារយោង API Versioning",
    desc: [
      "URI, header, media-type and date-based versioning, what counts as a breaking change, and the Deprecation and Sunset headers.",
      "កំណែ URI header media-type និងតាមកាលបរិច្ឆេទ អ្វីដែលរាប់ជាការផ្លាស់ប្តូរបំបែក និង header Deprecation និង Sunset។",
    ],
    use: [
      "Pick a versioning strategy and plan deprecation without breaking existing clients.",
      "ជ្រើសយុទ្ធសាស្ត្រកំណែ និងរៀបចំផែនការបោះបង់ដោយមិនបំបែក client ដែលមានស្រាប់។",
    ],
    sections: versioningSections,
    sample: { query: "sunset" },
    related: ["rest-api-reference", "api-error-handling-reference", "api-contract-testing-reference"],
  },
  "api-error-handling-reference": {
    title: "API Error Handling Reference",
    nameKh: "ឯកសារយោង API Error Handling",
    desc: [
      "RFC 9457 Problem Details member by member, plus practice: status choice, machine codes, field validation, leaks and retry guidance.",
      "RFC 9457 Problem Details សមាជិកម្តងមួយៗ និងការអនុវត្ត៖ ជម្រើសស្ថានភាព កូដម៉ាស៊ីន validation វាល ការលេច និងការណែនាំសាកល្បងឡើងវិញ។",
    ],
    use: [
      "Shape consistent error bodies and decide which status code and extension members to return.",
      "រៀបចំ body កំហុសស្របគ្នា និងសម្រេចថាកូដស្ថានភាព និងសមាជិកផ្នែកបន្ថែមណាត្រូវត្រឡប់។",
    ],
    sections: errorSections,
    sample: { query: "instance", section: "problem" },
    related: ["http-status-codes-reference", "rest-api-crud-reference", "http-content-types-reference"],
    url: "https://www.rfc-editor.org/rfc/rfc9457",
  },
  "api-authentication-reference": {
    title: "API Authentication Reference",
    nameKh: "ឯកសារយោង API Authentication",
    desc: [
      "How to choose between API keys, Basic, session cookies, OAuth 2.0/OIDC, JWT, mTLS and request signing, with rules that always apply.",
      "របៀបជ្រើសរវាង API key, Basic, session cookie, OAuth 2.0/OIDC, JWT, mTLS និងការចុះហត្ថលេខាសំណើ ជាមួយច្បាប់ដែលអនុវត្តជានិច្ច។",
    ],
    use: [
      "Select and harden an authentication method for a new API; for header syntax open the HTTP Authentication Reference.",
      "ជ្រើស និងពង្រឹងវិធីផ្ទៀងផ្ទាត់សម្រាប់ API ថ្មី សម្រាប់វាក្យសម្ពន្ធ header សូមបើកឯកសារយោង HTTP Authentication។",
    ],
    sections: apiAuthnSections,
    sample: { query: "token" },
    related: ["http-authentication-reference", "api-authorization-reference", "api-security-reference"],
  },
  "api-authorization-reference": {
    title: "API Authorization Reference",
    nameKh: "ឯកសារយោង API Authorization",
    desc: [
      "RBAC, ABAC, ReBAC, ACL and OAuth scopes, with object, function and property level checks, multi-tenancy and auditing.",
      "RBAC, ABAC, ReBAC, ACL និង OAuth scope ជាមួយការត្រួតពិនិត្យកម្រិត object, function និង property multi-tenancy និងសវនកម្ម។",
    ],
    use: [
      "Pick an access-control model and avoid BOLA and privilege escalation bugs.",
      "ជ្រើសម៉ូដែលគ្រប់គ្រងការចូល និងជៀសវាង bug BOLA និងការកើនឡើងសិទ្ធិ។",
    ],
    sections: authzSections,
    sample: { query: "tenant", section: "practice" },
    related: ["api-authentication-reference", "owasp-api-security-reference", "api-security-reference"],
  },
  "api-idempotency-reference": {
    title: "API Idempotency Reference",
    nameKh: "ឯកសារយោង API Idempotency",
    desc: [
      "Idempotency semantics, the Idempotency-Key header draft, server behaviour for replays and conflicts, storage and safe client retries.",
      "ន័យ idempotency សេចក្តីព្រាង header Idempotency-Key អាកប្បកិរិយាម៉ាស៊ីនមេសម្រាប់ replay និងជម្លោះ ការរក្សាទុក និងការសាកល្បង client ដោយសុវត្ថិភាព។",
    ],
    use: [
      "Make POST payments and orders safe to retry and decide which status to return for a duplicate key.",
      "ធ្វើឲ្យការទូទាត់ POST និងការបញ្ជាទិញសុវត្ថិភាពក្នុងការសាកល្បងឡើងវិញ និងសម្រេចស្ថានភាពដែលត្រឡប់សម្រាប់ key ស្ទួន។",
    ],
    sections: idempotencySections,
    sample: { query: "422" },
    related: ["http-methods-reference", "api-rate-limiting-reference", "rest-api-crud-reference"],
  },
  "api-rate-limiting-reference": {
    title: "API Rate Limiting Reference",
    nameKh: "ឯកសារយោង API Rate Limiting",
    desc: [
      "Fixed window, sliding window, token and leaky bucket algorithms, 429 and Retry-After, RateLimit headers and client backoff.",
      "ក្បួនដោះស្រាយ fixed window, sliding window, token និង leaky bucket 429 និង Retry-After header RateLimit និង backoff របស់ client។",
    ],
    use: [
      "Choose a limiting algorithm and tell clients their quota through standard headers.",
      "ជ្រើសក្បួនដោះស្រាយកំណត់ និងប្រាប់ client អំពី quota តាម header ស្តង់ដារ។",
    ],
    sections: rateLimitSections,
    sample: { query: "bucket", section: "algorithms" },
    related: ["http-headers-reference", "api-gateway-reference", "api-idempotency-reference"],
  },
  "api-gateway-reference": {
    title: "API Gateway Reference",
    nameKh: "ឯកសារយោង API Gateway",
    desc: [
      "What an API gateway does (routing, auth offload, limits, TLS, resilience), BFF and service mesh patterns, and Kong, Spring Cloud Gateway, Envoy and managed products.",
      "អ្វីដែល API gateway ធ្វើ (routing, auth offload, ដែនកំណត់ TLS ភាពធន់) លំនាំ BFF និង service mesh និង Kong, Spring Cloud Gateway, Envoy និងផលិតផលគ្រប់គ្រង។",
    ],
    use: [
      "Decide what belongs in the gateway versus the services and what pitfalls to avoid.",
      "សម្រេចថាអ្វីជាកម្មសិទ្ធិរបស់ gateway ធៀបនឹងសេវាកម្ម និងចំណុចខុសដែលត្រូវជៀសវាង។",
    ],
    sections: gatewaySections,
    sample: { query: "kong" },
    related: ["api-rate-limiting-reference", "api-security-reference", "api-monitoring-reference"],
  },
  "api-security-reference": {
    title: "API Security Reference",
    nameKh: "ឯកសារយោង API Security",
    desc: [
      "A control checklist (transport, authN/Z, validation, limits, SSRF, headers, secrets, inventory, logging) and the common attacks with defences.",
      "បញ្ជីត្រួតពិនិត្យការគ្រប់គ្រង (ដឹកជញ្ជូន authN/Z validation ដែនកំណត់ SSRF header សម្ងាត់ បញ្ជី logging) និងការវាយប្រហារទូទៅជាមួយការការពារ។",
    ],
    use: [
      "Review an API before launch; for the ranked risk list open the OWASP API Security Reference.",
      "ពិនិត្យ API មុនបើកដំណើរការ សម្រាប់បញ្ជីហានិភ័យតាមលំដាប់ សូមបើកឯកសារយោង OWASP API Security។",
    ],
    sections: apiSecuritySections,
    sample: { query: "ssrf" },
    related: ["owasp-api-security-reference", "api-authentication-reference", "api-cors-reference"],
  },
  "api-cors-reference": {
    title: "API CORS Reference",
    nameKh: "ឯកសារយោង API CORS",
    desc: [
      "The CORS flow step by step (simple request, preflight, actual request), credentials, Vary, Max-Age, Private Network Access and common mistakes.",
      "លំហូរ CORS ជំហានម្តងមួយៗ (សំណើសាមញ្ញ preflight សំណើពិត) credentials Vary Max-Age Private Network Access និងកំហុសទូទៅ។",
    ],
    use: [
      "Debug a blocked cross-origin request or configure a safe allow-list; the CORS headers also appear in the HTTP Headers Reference.",
      "debug សំណើ cross-origin ដែលត្រូវបានរារាំង ឬកំណត់បញ្ជីអនុញ្ញាតសុវត្ថិភាព header CORS ក៏មានក្នុងឯកសារយោង HTTP Headers។",
    ],
    sections: corsSections,
    sample: { query: "credentials" },
    related: ["http-headers-reference", "api-security-reference", "http-cookies-reference"],
    url: "https://fetch.spec.whatwg.org/#http-cors-protocol",
  },
  "api-testing-reference": {
    title: "API Testing Reference",
    nameKh: "ឯកសារយោង API Testing",
    desc: [
      "Test levels (unit, integration, contract, end-to-end, smoke, security, load) and what to assert: status, schema, negative paths, idempotency and pagination.",
      "កម្រិតតេស្ត (unit, integration, contract, end-to-end, smoke, security, load) និងអ្វីដែលត្រូវអះអាង៖ ស្ថានភាព schema ផ្លូវអវិជ្ជមាន idempotency និង pagination។",
    ],
    use: ["Plan an API test strategy and choose tools for each level.", "រៀបចំយុទ្ធសាស្ត្រតេស្ត API និងជ្រើសឧបករណ៍សម្រាប់កម្រិតនីមួយៗ។"],
    sections: testingSections,
    sample: { query: "contract" },
    related: ["api-contract-testing-reference", "api-performance-reference", "curl-command-reference"],
  },
  "api-performance-reference": {
    title: "API Performance Reference",
    nameKh: "ឯកសារយោង API Performance",
    desc: [
      "Latency percentiles, throughput, Little's law and SLOs, plus tuning techniques: caching, compression, N+1, database, timeouts and async work.",
      "ភាគរយ latency throughput ច្បាប់ Little និង SLO និងបច្ចេកទេសកែសម្រួល៖ caching ការបង្រួម N+1 មូលដ្ឋានទិន្នន័យ timeout និងការងារអសមកាល។",
    ],
    use: [
      "Set performance targets and find which technique to apply before a load test.",
      "កំណត់គោលដៅដំណើរការ និងរកបច្ចេកទេសដែលត្រូវអនុវត្តមុនតេស្តផ្ទុក។",
    ],
    sections: performanceSections,
    sample: { query: "percentile", section: "metrics" },
    related: ["api-monitoring-reference", "http-caching-reference", "api-testing-reference"],
  },
  "api-monitoring-reference": {
    title: "API Monitoring Reference",
    nameKh: "ឯកសារយោង API Monitoring",
    desc: [
      "Golden signals, RED and USE methods, histograms and cardinality, structured logs, W3C trace context, health endpoints and SLO alerting.",
      "Golden signals វិធី RED និង USE histogram និង cardinality log មានរចនាសម្ព័ន្ធ W3C trace context endpoint health និងការជូនដំណឹង SLO។",
    ],
    use: [
      "Decide which metrics, traces and alerts to build for a new service.",
      "សម្រេចថា metric trace និងការជូនដំណឹងអ្វីត្រូវបង្កើតសម្រាប់សេវាកម្មថ្មី។",
    ],
    sections: monitoringSections,
    sample: { query: "red" },
    related: ["api-performance-reference", "api-gateway-reference", "api-security-reference"],
  },
  "api-contract-testing-reference": {
    title: "API Contract Testing Reference",
    nameKh: "ឯកសារយោង API Contract Testing",
    desc: [
      "Consumer-driven and provider-driven contracts, the Pact flow and can-i-deploy, matchers, provider states, schema diffing and mock servers.",
      "កិច្ចសន្យាដែលដឹកនាំដោយ consumer និង provider លំហូរ Pact និង can-i-deploy matcher provider state schema diff និង mock server។",
    ],
    use: ["Catch breaking changes between services before deployment.", "ចាប់ការផ្លាស់ប្តូរបំបែករវាងសេវាកម្មមុនដាក់ពង្រាយ។"],
    sections: contractSections,
    sample: { query: "pact" },
    related: ["api-testing-reference", "openapi-reference", "api-versioning-reference"],
  },
  "graphql-reference": {
    title: "GraphQL Reference",
    nameKh: "ឯកសារយោង GraphQL",
    desc: [
      "GraphQL operations, type system, introspection, GraphQL over HTTP, error shape, N+1, depth limits, caching and evolution.",
      "ប្រតិបត្តិការ GraphQL ប្រព័ន្ធប្រភេទ introspection GraphQL over HTTP រូបរាងកំហុស N+1 ដែនកំណត់ជម្រៅ caching និងការវិវត្ត។",
    ],
    use: [
      "Read and write GraphQL correctly and know the performance and security pitfalls.",
      "អាន និងសរសេរ GraphQL ឲ្យត្រឹមត្រូវ ហើយដឹងពីចំណុចខុសដំណើរការ និងសុវត្ថិភាព។",
    ],
    sections: graphqlSections,
    sample: { query: "directive" },
    related: ["rest-vs-graphql", "api-pagination-reference", "api-security-reference"],
    url: "https://spec.graphql.org/October2021/",
  },
  "soap-reference": {
    title: "SOAP Reference",
    nameKh: "ឯកសារយោង SOAP",
    desc: [
      "SOAP 1.1 and 1.2 envelope, header, body and Fault, HTTP binding, styles, WS-Security, MTOM and XML parsing risks.",
      "envelope header body និង Fault របស់ SOAP 1.1 និង 1.2 HTTP binding style WS-Security MTOM និងហានិភ័យបកស្រាយ XML។",
    ],
    use: [
      "Build or debug a SOAP call; for the contract language open the WSDL Reference.",
      "បង្កើត ឬ debug ការហៅ SOAP សម្រាប់ភាសាកិច្ចសន្យា សូមបើកឯកសារយោង WSDL។",
    ],
    sections: soapSections,
    sample: { query: "fault" },
    related: ["wsdl-reference", "rest-vs-soap", "http-content-types-reference"],
    url: "https://www.w3.org/TR/soap12-part1/",
  },
  "wsdl-reference": {
    title: "WSDL Reference",
    nameKh: "ឯកសារយោង WSDL",
    desc: [
      "WSDL 1.1 elements (types, message, portType, binding, service), WSDL 2.0, retrieving WSDLs, code generation and WS-I profile rules.",
      "ធាតុ WSDL 1.1 (types, message, portType, binding, service) WSDL 2.0 ការទាញ WSDL ការបង្កើតកូដ និងច្បាប់ profile WS-I។",
    ],
    use: [
      "Read a WSDL quickly and generate typed clients with wsimport or CXF.",
      "អាន WSDL ឲ្យលឿន ហើយបង្កើត client មានប្រភេទជាមួយ wsimport ឬ CXF។",
    ],
    sections: wsdlSections,
    sample: { query: "binding" },
    related: ["soap-reference", "rest-vs-soap", "openapi-reference"],
    url: "https://www.w3.org/TR/wsdl/",
  },
  "webhook-reference": {
    title: "Webhook Reference",
    nameKh: "ឯកសារយោង Webhook",
    desc: [
      "Webhook design: payloads, HMAC signatures, replay protection, retries, idempotent receivers, SSRF on the sender and local testing limits.",
      "ការរចនា webhook៖ payload ហត្ថលេខា HMAC ការការពារ replay ការសាកល្បងឡើងវិញ អ្នកទទួល idempotent SSRF នៅអ្នកផ្ញើ និងដែនកំណត់សាកល្បងក្នុងម៉ាស៊ីន។",
    ],
    use: [
      "Design or consume webhooks safely; remember a browser cannot receive them without a tunnel.",
      "រចនា ឬប្រើ webhook ដោយសុវត្ថិភាព ចងចាំថាកម្មវិធីរុករកមិនអាចទទួលវាបានដោយគ្មាន tunnel។",
    ],
    sections: webhookSections,
    sample: { query: "signature" },
    related: ["api-security-reference", "api-idempotency-reference", "websocket-vs-server-sent-events"],
  },
  "websocket-reference": {
    title: "WebSocket Reference",
    nameKh: "ឯកសារយោង WebSocket",
    desc: [
      "RFC 6455 handshake with the Sec-WebSocket-Accept computation, frame layout and opcodes, close codes 1000 to 1015 and practice for heartbeats and backpressure.",
      "ការចាប់ដៃ RFC 6455 ជាមួយការគណនា Sec-WebSocket-Accept ប្លង់ frame និង opcode កូដបិទ 1000 ដល់ 1015 និងការអនុវត្តសម្រាប់ heartbeat និង backpressure។",
    ],
    use: ["Debug handshakes and close codes or decide how to authenticate a socket.", "debug ការចាប់ដៃ និងកូដបិទ ឬសម្រេចវិធីផ្ទៀងផ្ទាត់ socket។"],
    sections: websocketSections,
    sample: { query: "1008", section: "close" },
    related: ["websocket-vs-server-sent-events", "server-sent-events-reference", "mqtt-reference"],
    url: "https://www.rfc-editor.org/rfc/rfc6455",
  },
  "server-sent-events-reference": {
    title: "Server-Sent Events Reference",
    nameKh: "ឯកសារយោង Server-Sent Events",
    desc: [
      "The text/event-stream format (data, event, id, retry, comments), EventSource behaviour, proxy buffering, CORS and resume with Last-Event-ID.",
      "ទម្រង់ text/event-stream (data, event, id, retry, comment) អាកប្បកិរិយា EventSource buffer របស់ proxy CORS និង resume ជាមួយ Last-Event-ID។",
    ],
    use: ["Stream one-way updates over plain HTTP and fix buffering problems.", "ស្ទ្រីមការធ្វើបច្ចុប្បន្នភាពម្ខាងលើ HTTP ធម្មតា និងជួសជុលបញ្ហា buffer។"],
    sections: sseSections,
    sample: { query: "retry" },
    related: ["websocket-vs-server-sent-events", "websocket-reference", "http-2-reference"],
    url: "https://html.spec.whatwg.org/multipage/server-sent-events.html",
  },
  "grpc-reference": {
    title: "gRPC Reference",
    nameKh: "ឯកសារយោង gRPC",
    desc: [
      "gRPC call types, HTTP/2 mapping, deadlines, metadata, health and reflection, gRPC-Web and all 17 status codes with their HTTP equivalents.",
      "ប្រភេទការហៅ gRPC ការគូសផែនទី HTTP/2 deadline metadata health និង reflection gRPC-Web និងកូដស្ថានភាពទាំង 17 ជាមួយសមមូល HTTP។",
    ],
    use: [
      "Pick the right status code and understand deadlines, streaming and browser limits.",
      "ជ្រើសកូដស្ថានភាពត្រឹមត្រូវ និងយល់ពី deadline streaming និងដែនកំណត់កម្មវិធីរុករក។",
    ],
    sections: grpcSections,
    sample: { query: "unavailable", section: "status" },
    related: ["protocol-buffers-reference", "rest-vs-grpc", "http-2-reference"],
    url: "https://grpc.io/docs/",
  },
  "protocol-buffers-reference": {
    title: "Protocol Buffers Reference",
    nameKh: "ឯកសារយោង Protocol Buffers",
    desc: [
      "Scalar types table, wire types, field number rules, reserved, oneof, map, proto3 versus proto2 and editions, well-known types and JSON mapping.",
      "តារាងប្រភេទ scalar wire type ច្បាប់លេខវាល reserved, oneof, map proto3 ធៀប proto2 និង editions ប្រភេទល្បីៗ និងការគូសផែនទី JSON។",
    ],
    use: ["Design a compatible .proto and understand how values are encoded.", "រចនា .proto ដែលឆបគ្នា និងយល់ពីរបៀបអ៊ិនកូដតម្លៃ។"],
    sections: protobufSections,
    sample: { query: "reserved" },
    related: ["grpc-reference", "rest-vs-grpc", "http-content-types-reference"],
    url: "https://protobuf.dev/programming-guides/proto3/",
  },
  "mqtt-reference": {
    title: "MQTT Reference",
    nameKh: "ឯកសារយោង MQTT",
    desc: [
      "MQTT 3.1.1 and 5.0 control packets, QoS 0/1/2, retained messages, last will, sessions, topic and wildcard rules, and transport security.",
      "control packet របស់ MQTT 3.1.1 និង 5.0 QoS 0/1/2 សារ retained last will session ច្បាប់ topic និង wildcard និងសុវត្ថិភាពដឹកជញ្ជូន។",
    ],
    use: [
      "Design topics and choose QoS; remember browsers can only use MQTT over WebSocket.",
      "រចនា topic និងជ្រើស QoS ចងចាំថាកម្មវិធីរុករកអាចប្រើតែ MQTT លើ WebSocket។",
    ],
    sections: mqttSections,
    sample: { query: "wildcard", section: "semantics" },
    related: ["websocket-reference", "webhook-reference", "websocket-vs-server-sent-events"],
    url: "https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html",
  },
  "rest-vs-graphql": {
    title: "REST vs GraphQL",
    nameKh: "REST ធៀប GraphQL",
    desc: [
      "Side-by-side comparison of REST and GraphQL on fetching, caching, errors, typing, versioning, performance and security, with a recommendation per scenario.",
      "ការប្រៀបធៀបគ្នា REST និង GraphQL លើការទាញ caching កំហុស ការវាយប្រភេទ កំណែ ដំណើរការ និងសុវត្ថិភាព ជាមួយអនុសាសន៍តាមស្ថានភាព។",
    ],
    use: ["Decide between the two for a new API or front end.", "សម្រេចរវាងទាំងពីរសម្រាប់ API ឬផ្នែកខាងមុខថ្មី។"],
    sections: restVsGraphqlSections,
    sample: { query: "cache", section: "criteria" },
    related: ["graphql-reference", "rest-api-reference", "rest-vs-grpc"],
  },
  "rest-vs-soap": {
    title: "REST vs SOAP",
    nameKh: "REST ធៀប SOAP",
    desc: [
      "REST versus SOAP on format, contract, transport, security (WS-Security), reliability, caching and tooling, with scenarios where each wins.",
      "REST ធៀប SOAP លើទម្រង់ កិច្ចសន្យា ការដឹកជញ្ជូន សុវត្ថិភាព (WS-Security) ភាពអាចទុកចិត្ត caching និងឧបករណ៍ ជាមួយស្ថានភាពដែលម្នាក់ៗឈ្នះ។",
    ],
    use: ["Justify keeping or replacing an enterprise SOAP integration.", "បញ្ជាក់ហេតុផលក្នុងការរក្សា ឬជំនួសការរួមបញ្ចូល SOAP សហគ្រាស។"],
    sections: restVsSoapSections,
    sample: { query: "security" },
    related: ["soap-reference", "wsdl-reference", "rest-api-reference"],
  },
  "rest-vs-grpc": {
    title: "REST vs gRPC",
    nameKh: "REST ធៀប gRPC",
    desc: [
      "REST versus gRPC on protocol, payload size, contracts, streaming, browser support, caching, deadlines and evolution, with a recommendation per scenario.",
      "REST ធៀប gRPC លើពិធីការ ទំហំ payload កិច្ចសន្យា streaming ការគាំទ្រកម្មវិធីរុករក caching deadline និងការវិវត្ត ជាមួយអនុសាសន៍តាមស្ថានភាព។",
    ],
    use: ["Choose the style for internal microservices versus public APIs.", "ជ្រើសរចនាប័ទ្មសម្រាប់ microservice ខាងក្នុងធៀបនឹង API សាធារណៈ។"],
    sections: restVsGrpcSections,
    sample: { query: "streaming" },
    related: ["grpc-reference", "protocol-buffers-reference", "rest-vs-graphql"],
  },
  "websocket-vs-server-sent-events": {
    title: "WebSocket vs Server-Sent Events",
    nameKh: "WebSocket ធៀប Server-Sent Events",
    desc: [
      "WebSocket versus SSE on direction, protocol, data types, reconnection, infrastructure, authentication and limits, with a recommendation per scenario.",
      "WebSocket ធៀប SSE លើទិសដៅ ពិធីការ ប្រភេទទិន្នន័យ ការតភ្ជាប់ឡើងវិញ ហេដ្ឋារចនាសម្ព័ន្ធ ការផ្ទៀងផ្ទាត់ និងដែនកំណត់ ជាមួយអនុសាសន៍តាមស្ថានភាព។",
    ],
    use: [
      "Pick the real-time transport for dashboards, chat or LLM streaming.",
      "ជ្រើសការដឹកជញ្ជូនពេលវេលាជាក់ស្តែងសម្រាប់ dashboard chat ឬ LLM streaming។",
    ],
    sections: wsVsSseSections,
    sample: { query: "reconnection" },
    related: ["websocket-reference", "server-sent-events-reference", "mqtt-reference"],
  },
  "owasp-api-security-reference": {
    title: "OWASP API Security Reference",
    nameKh: "ឯកសារយោង OWASP API Security",
    desc: [
      "The OWASP API Security Top 10 2023, API1 Broken Object Level Authorization to API10 Unsafe Consumption of APIs, each with description, example attack and prevention.",
      "OWASP API Security Top 10 2023 API1 Broken Object Level Authorization ដល់ API10 Unsafe Consumption of APIs ម្នាក់ៗមានការពិពណ៌នា ឧទាហរណ៍ការវាយប្រហារ និងការការពារ។",
    ],
    use: [
      "Threat-model an API against the ten ranked risks and link each to a control.",
      "បង្កើតគំរូការគំរាមកំហែង API ទល់នឹងហានិភ័យតាមលំដាប់ទាំងដប់ ហើយភ្ជាប់នីមួយៗទៅការគ្រប់គ្រង។",
    ],
    sections: owaspSections,
    sample: { query: "ssrf" },
    related: ["api-security-reference", "api-authorization-reference", "api-authentication-reference"],
    url: "https://owasp.org/API-Security/editions/2023/en/0x11-t10/",
  },
  "api-development-best-practices": {
    title: "API Development Best Practices",
    nameKh: "ការអនុវត្តល្អបំផុតក្នុងការអភិវឌ្ឍ API",
    desc: [
      "A practical checklist across design, security, reliability, observability, testing, performance, data protection and lifecycle, linking to the detailed references.",
      "បញ្ជីត្រួតពិនិត្យជាក់ស្តែងឆ្លងការរចនា សុវត្ថិភាព ភាពអាចទុកចិត្ត observability តេស្ត ដំណើរការ ការការពារទិន្នន័យ និងវដ្តជីវិត ភ្ជាប់ទៅឯកសារយោងលម្អិត។",
    ],
    use: ["Run through it before a release or design review.", "ឆ្លងកាត់វាមុនការចេញផ្សាយ ឬការពិនិត្យរចនា។"],
    sections: bestPracticesSections,
    sample: { query: "idempotency" },
    related: ["rest-api-reference", "api-security-reference", "api-testing-reference"],
  },
};

export const REFERENCE_SLUGS = Object.keys(DEFS);

export const REFERENCE_TOOLS: ApiToolMap = Object.fromEntries(
  Object.entries(DEFS).map(([slug, d]) => {
    const { title, url, ...meta } = d;
    return [slug, referenceTool(title, { ...meta, link: url ? L(`${title} (official)`, `${title} (ផ្លូវការ)`, url) : undefined })];
  }),
);
