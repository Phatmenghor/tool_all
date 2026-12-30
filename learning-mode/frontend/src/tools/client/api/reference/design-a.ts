/* Reference data: REST design (resources, CRUD, pagination, filtering, versioning, errors). */
import { sec, table, type RefSection } from "./core";

export const restSections: RefSection[] = [
  sec(
    "principles",
    "REST constraints and resource design",
    "ការកំណត់ REST និងការរចនា resource",
    table(`
Client-server and stateless|Each request carries everything needed; the server keeps no client session between requests, which makes horizontal scaling and retries simple.|សំណើនីមួយៗមានអ្វីៗគ្រប់យ៉ាងដែលត្រូវការ ម៉ាស៊ីនមេមិនរក្សា session client រវាងសំណើ ធ្វើឲ្យការពង្រីកផ្ដេក និងការសាកល្បងឡើងវិញងាយ។||https://www.ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm
Cacheable|Responses declare whether they can be cached (Cache-Control, ETag).|ការឆ្លើយតបប្រកាសថាអាច cache បានឬអត់ (Cache-Control, ETag)។|Cache-Control: max-age=60|rfc9111
Uniform interface|Identify resources by URI, manipulate them through representations, self-descriptive messages, and hypermedia (HATEOAS) as the engine of state.|កំណត់អត្តសញ្ញាណ resource ដោយ URI គ្រប់គ្រងតាម representation សារពិពណ៌នាខ្លួនឯង និង hypermedia (HATEOAS) ជាម៉ាស៊ីនស្ថានភាព។|Link: </orders/1/pay>; rel="payment"|
Layered system|Proxies, gateways and CDNs may sit between client and server transparently.|proxy gateway និង CDN អាចស្ថិតរវាង client និងម៉ាស៊ីនមេដោយតម្លាភាព។||
Nouns, not verbs|URIs name resources (/orders/42), HTTP methods are the verbs. Use plural collections and lower-case, hyphenated paths.|URI ដាក់ឈ្មោះ resource (/orders/42) method HTTP ជាកិរិយាស័ព្ទ។ ប្រើ collection ពហុវចនៈ និងផ្លូវអក្សរតូច មានសហសញ្ញា។|GET /order-items|
Nesting depth|Nest at most one or two levels (/customers/7/orders); beyond that expose the child at the top level with a filter.|ដាក់ជាន់ត្រឹមមួយ ឬពីរកម្រិត (/customers/7/orders) លើសពីនេះបង្ហាញកូននៅកម្រិតកំពូលជាមួយតម្រង។|GET /orders?customerId=7|
Representations|Return JSON with consistent field naming (camelCase or snake_case, not both), ISO 8601 UTC timestamps (2026-12-24T10:00:00Z), string ids for large numbers.|ត្រឡប់ JSON ជាមួយការដាក់ឈ្មោះវាលស្របគ្នា (camelCase ឬ snake_case មិនមែនទាំងពីរ) ត្រាពេលវេលា ISO 8601 UTC id ជា string សម្រាប់លេខធំ។|{"createdAt":"2026-12-24T10:00:00Z"}|rfc3339
Richardson maturity model|Level 0 one endpoint, 1 resources, 2 HTTP verbs and status codes, 3 hypermedia. Most good APIs stop at level 2.|កម្រិត 0 endpoint មួយ 1 resource 2 verb HTTP និងកូដស្ថានភាព 3 hypermedia។ API ល្អភាគច្រើនឈប់នៅកម្រិត 2។||https://martinfowler.com/articles/richardsonMaturityModel.html
Long-running operations|Return 202 Accepted with a Location to a status resource; the client polls it (or gets a webhook) until 200/303 to the result.|ត្រឡប់ 202 Accepted ជាមួយ Location ទៅ resource ស្ថានភាព client poll វា (ឬទទួល webhook) រហូតដល់ 200/303 ទៅលទ្ធផល។|202 Accepted, Location: /jobs/9|rfc9110#section-15.3.3
Bulk and batch|Prefer POST /orders:batch or a collection POST with an array, returning per-item results (207 style); document limits.|ចូលចិត្ត POST /orders:batch ឬ POST collection ជាមួយអារេ ត្រឡប់លទ្ធផលក្នុងមួយធាតុ (បែប 207) ចងក្រងឯកសារដែនកំណត់។||
Dates, money and units|Money as integer minor units or decimal strings plus currency code; never floats. Durations in ISO 8601 (PT15M).|ប្រាក់ជាឯកតារងចំនួនគត់ ឬ decimal string បូកកូដរូបិយប័ណ្ណ មិនមែន float ទេ។ រយៈពេលជា ISO 8601 (PT15M)។|{"amount":1999,"currency":"USD"}|
`),
  ),
  sec(
    "tools",
    "Related specifications",
    "specification ពាក់ព័ន្ធ",
    table(`
HTTP semantics|RFC 9110 defines methods, status codes and headers used by REST APIs.|RFC 9110 កំណត់ method កូដស្ថានភាព និង header ដែល REST API ប្រើ។||rfc9110
Web linking|RFC 8288 defines the Link header used for pagination and discovery.|RFC 8288 កំណត់ header Link ដែលប្រើសម្រាប់ការបែងចែកទំព័រ និងការរកឃើញ។||rfc8288
URI templates|RFC 6570 for hypermedia link templates ({id}, {?page,size}).|RFC 6570 សម្រាប់ template តំណ hypermedia ({id}, {?page,size})។||rfc6570
Problem Details|RFC 9457 standard error body.|RFC 9457 body កំហុសស្តង់ដារ។||rfc9457
OpenAPI|Describe the API as a machine-readable contract (see the OpenAPI Reference).|ពិពណ៌នា API ជាកិច្ចសន្យាអានដោយម៉ាស៊ីន (មើលឯកសារយោង OpenAPI)។||https://spec.openapis.org/oas/v3.1.0
`),
  ),
];

export const crudSections: RefSection[] = [
  sec(
    "matrix",
    "CRUD to HTTP matrix",
    "តារាង CRUD ទៅ HTTP",
    table(`
Create (collection POST)|POST /users. Success 201 Created + Location + body; validation failure 400/422; duplicate 409. Not idempotent: add Idempotency-Key.|POST /users។ ជោគជ័យ 201 Created + Location + body validation បរាជ័យ 400/422 ស្ទួន 409។ មិន idempotent៖ បន្ថែម Idempotency-Key។|POST /users -> 201 Location: /users/42|rfc9110#section-9.3.3
Read one (GET item)|GET /users/42. 200 with body; 404 when missing; 304 with a matching If-None-Match; 410 if deleted for good.|GET /users/42។ 200 ជាមួយ body 404 ពេលបាត់ 304 ជាមួយ If-None-Match ត្រូវគ្នា 410 បើលុបជាអចិន្ត្រៃយ៍។|GET /users/42 -> 200|rfc9110#section-9.3.1
Read many (GET collection)|GET /users?limit=20. 200 with an array or envelope; empty result is 200 with [] (not 404); 400 for bad filters.|GET /users?limit=20។ 200 ជាមួយអារេ ឬ envelope លទ្ធផលទទេគឺ 200 ជាមួយ [] (មិនមែន 404) 400 សម្រាប់តម្រងខុស។|GET /users -> 200 []|
Replace (PUT)|PUT /users/42 with the full representation. 200 or 204 on replace, 201 if it created, 404 if creation is not allowed, 412/428 for conditional failures. Idempotent.|PUT /users/42 ជាមួយ representation ពេញលេញ។ 200 ឬ 204 ពេលជំនួស 201 បើបានបង្កើត 404 បើមិនអនុញ្ញាតការបង្កើត 412/428 សម្រាប់លក្ខខណ្ឌបរាជ័យ។ Idempotent។|PUT /users/42 -> 200|rfc9110#section-9.3.4
Update part (PATCH)|PATCH /users/42 with Merge Patch or JSON Patch. 200 with the new representation or 204; 409/422 when the patch cannot apply; send If-Match to avoid lost updates.|PATCH /users/42 ជាមួយ Merge Patch ឬ JSON Patch។ 200 ជាមួយ representation ថ្មី ឬ 204 409/422 ពេល patch មិនអាចអនុវត្ត ផ្ញើ If-Match ដើម្បីជៀសវាងការបាត់បង់ការធ្វើបច្ចុប្បន្នភាព។|PATCH /users/42 -> 200|rfc5789
Delete (DELETE)|DELETE /users/42. 204 No Content (or 200 with a body); 404 or 204 on repeat; 409 when still referenced. Soft delete may use PATCH state=deleted instead.|DELETE /users/42។ 204 No Content (ឬ 200 ជាមួយ body) 404 ឬ 204 ពេលធ្វើម្តងទៀត 409 ពេលនៅមានការយោង។ soft delete អាចប្រើ PATCH state=deleted ជំនួស។|DELETE /users/42 -> 204|rfc9110#section-9.3.5
Existence check (HEAD)|HEAD /users/42: 200 or 404 without body.|HEAD /users/42៖ 200 ឬ 404 ដោយគ្មាន body។|HEAD /users/42 -> 200|rfc9110#section-9.3.2
Options and CORS|OPTIONS /users: 204 with Allow and CORS headers.|OPTIONS /users៖ 204 ជាមួយ Allow និង header CORS។|OPTIONS /users -> 204|rfc9110#section-9.3.7
`),
  ),
  sec(
    "errors",
    "Standard failure responses",
    "ការឆ្លើយតបបរាជ័យស្តង់ដារ",
    table(`
401 and 403|401 for missing/invalid credentials (with WWW-Authenticate), 403 for authenticated but not permitted.|401 សម្រាប់ព័ត៌មានសម្គាល់បាត់/មិនត្រឹមត្រូវ (ជាមួយ WWW-Authenticate) 403 សម្រាប់បានផ្ទៀងផ្ទាត់តែមិនត្រូវបានអនុញ្ញាត។||rfc9110#section-15.5.2
404 vs 403 for hidden resources|Return 404 for resources the caller may not know exist (prevents enumeration) and 403 when existence is public.|ត្រឡប់ 404 សម្រាប់ resource ដែលអ្នកហៅមិនគួរដឹងថាមាន (ការពារការរាប់) និង 403 ពេលអត្ថិភាពជាសាធារណៈ។||
405 and 415|405 with Allow for a wrong method; 415 for an unsupported Content-Type.|405 ជាមួយ Allow សម្រាប់ method ខុស 415 សម្រាប់ Content-Type មិនគាំទ្រ។||rfc9110#section-15.5.6
412 and 428|Optimistic concurrency: 428 when If-Match is missing but required, 412 when the ETag no longer matches.|ការគ្រប់គ្រងស្របគ្នាសុទិដ្ឋិនិយម៖ 428 ពេល If-Match បាត់តែតម្រូវ 412 ពេល ETag លែងត្រូវគ្នា។||rfc6585
429 and 503|Overload: 429 per client with Retry-After, 503 for the whole service.|ផ្ទុកលើស៖ 429 ក្នុងមួយ client ជាមួយ Retry-After 503 សម្រាប់សេវាកម្មទាំងមូល។||rfc6585#section-4
`),
  ),
];

export const paginationSections: RefSection[] = [
  sec(
    "strategies",
    "Pagination strategies",
    "យុទ្ធសាស្ត្របែងចែកទំព័រ",
    table(`
Offset / limit|?offset=40&limit=20 (SQL OFFSET). Simple and jumpable, but slow on deep pages (the database scans skipped rows) and unstable when rows are inserted or deleted.|?offset=40&limit=20 (SQL OFFSET)។ សាមញ្ញ និងលោតបាន ប៉ុន្តែយឺតលើទំព័រជ្រៅ (មូលដ្ឋានទិន្នន័យស្កេនជួរដែលរំលង) និងមិនស្ថិរភាពពេលបញ្ចូល ឬលុបជួរ។|GET /items?offset=40&limit=20|
Page number / size|?page=3&size=20: offset in disguise (Spring Pageable uses zero-based page). Return totalElements and totalPages only when cheap.|?page=3&size=20៖ offset ក្លែងខ្លួន (Spring Pageable ប្រើ page ចាប់ពីសូន្យ)។ ត្រឡប់ totalElements និង totalPages តែពេលថោក។|GET /items?page=2&size=20|
Cursor (keyset / seek)|Pass an opaque cursor encoding the last sort key: WHERE (created_at, id) < (:t, :id) ORDER BY created_at DESC, id DESC LIMIT n. Stable and O(log n) with an index; no random page jumps.|ផ្ញើ cursor អាថ៌កំបាំងដែលអ៊ិនកូដ sort key ចុងក្រោយ៖ WHERE (created_at, id) < (:t, :id) ORDER BY created_at DESC, id DESC LIMIT n។ ស្ថិរភាព និង O(log n) ជាមួយ index គ្មានការលោតទំព័រចៃដន្យ។|GET /items?after=eyJpZCI6NDJ9&limit=20|
Opaque cursors|Base64URL-encode (and optionally sign) cursors so clients treat them as tokens and you can change the internals.|អ៊ិនកូដ cursor ជា Base64URL (ហើយអាចចុះហត្ថលេខា) ដូច្នេះ client ចាត់ទុកជា token ហើយអ្នកអាចផ្លាស់ប្តូរផ្នែកខាងក្នុង។||
Time-based|?since=2026-12-01T00:00:00Z or ?updated_after= for sync feeds; combine with a tiebreaker id.|?since=2026-12-01T00:00:00Z ឬ ?updated_after= សម្រាប់ feed ធ្វើសមកាលកម្ម ផ្សំជាមួយ id tiebreaker។||
Link header|Return RFC 8288 links: <...?page=3>; rel="next", rel="prev", rel="first", rel="last". GitHub uses this.|ត្រឡប់តំណ RFC 8288៖ rel="next", "prev", "first", "last"។ GitHub ប្រើវា។|Link: <https://api.example.com/items?page=3>; rel="next"|rfc8288
Envelope metadata|{"data":[...],"page":{"next":"cursor","hasMore":true,"limit":20}}. Include a self link; avoid expensive COUNT(*) unless asked.|{"data":[...],"page":{"next":"cursor","hasMore":true,"limit":20}}។ រួមបញ្ចូលតំណ self ជៀសវាង COUNT(*) ថ្លៃលើកលែងតែស្នើ។||
Limits and defaults|Always set a default and a maximum page size (for example 20 and 100) and reject larger with 400; unbounded lists are a denial-of-service risk.|កំណត់ទំហំទំព័រលំនាំដើម និងអតិបរមាជានិច្ច (ឧទាហរណ៍ 20 និង 100) ហើយបដិសេធធំជាងដោយ 400 បញ្ជីគ្មានព្រំដែនជាហានិភ័យ denial-of-service។||
Stable sort|Always add a unique tiebreaker (id) to ORDER BY, otherwise pages may repeat or skip rows.|បន្ថែម tiebreaker ពិសេស (id) ក្នុង ORDER BY ជានិច្ច បើមិនដូច្នោះទំព័រអាចធ្វើម្តងទៀត ឬរំលងជួរ។||
GraphQL connections|Relay cursor connections: edges { node cursor } and pageInfo { hasNextPage endCursor }, arguments first/after, last/before.|Relay cursor connections៖ edges { node cursor } និង pageInfo { hasNextPage endCursor } អាគុយម៉ង់ first/after, last/before។|items(first: 20, after: "c1")|https://relay.dev/graphql/connections.htm
`),
  ),
];

export const filteringSections: RefSection[] = [
  sec(
    "filter",
    "Filtering conventions",
    "អនុសញ្ញាតម្រង",
    table(`
Simple equality|One query parameter per field: ?status=paid&customerId=7. Repeat or comma-separate for OR: ?status=paid,shipped.|ប៉ារ៉ាម៉ែត្រ query មួយក្នុងមួយវាល៖ ?status=paid&customerId=7។ ធ្វើម្តងទៀត ឬបំបែកដោយក្បៀសសម្រាប់ OR៖ ?status=paid,shipped។|GET /orders?status=paid,shipped|
Operators in brackets|?price[gte]=10&price[lt]=50 (Stripe/Mongo style) keeps names clean; whitelist fields and operators.|?price[gte]=10&price[lt]=50 (បែប Stripe/Mongo) រក្សាឈ្មោះស្អាត បញ្ជីសខ្លួនវាល និងប្រមាណវិធី។|GET /products?price[gte]=10&price[lt]=50|
Operators as suffix|?price_gte=10 or ?price.gte=10 are the flat alternative; document one style only.|?price_gte=10 ឬ ?price.gte=10 ជាជម្រើសផ្ទះ ចងក្រងឯកសារបែបតែមួយ។||
Ranges and dates|?created_from=2026-01-01&created_to=2026-01-31 with ISO 8601; state whether the end is inclusive.|?created_from=2026-01-01&created_to=2026-01-31 ជាមួយ ISO 8601 ប្រាប់ថាចុងបញ្ចប់រួមបញ្ចូលឬអត់។||
Full-text search|?q=term is separate from structured filters; document tokenisation, case and language behaviour.|?q=term ដាច់ដោយឡែកពីតម្រងមានរចនាសម្ព័ន្ធ ចងក្រងឯកសារអាកប្បកិរិយា tokenisation អក្សរតូចធំ និងភាសា។|GET /articles?q=http+cache|
Standard filter languages|RSQL/FIQL (?filter=price=gt=10;status==paid), OData ($filter=price gt 10 and status eq 'paid'), JSON:API filter[status]=paid, SCIM filter (RFC 7644).|RSQL/FIQL (?filter=price=gt=10;status==paid) OData ($filter=price gt 10 and status eq 'paid') JSON:API filter[status]=paid SCIM filter (RFC 7644)។|GET /users?$filter=age gt 18|rfc7644#section-3.4.2.2
Injection safety|Never concatenate filter text into SQL/NoSQL; map whitelisted fields to bound parameters.|កុំភ្ជាប់អត្ថបទតម្រងទៅ SQL/NoSQL ដោយផ្ទាល់ គូសផែនទីវាលដែលបានអនុញ្ញាតទៅ bound parameter។||https://owasp.org/www-community/attacks/SQL_Injection
Unknown filters|Reject unknown parameters with 400 and a problem detail naming them instead of silently ignoring typos.|បដិសេធប៉ារ៉ាម៉ែត្រមិនស្គាល់ដោយ 400 និង problem detail ដែលដាក់ឈ្មោះ ជំនួសការមិនអើពើអក្ខរាវិរុទ្ធខុស។||
`),
  ),
  sec(
    "sort",
    "Sorting, fields and expansion",
    "ការតម្រៀប វាល និងការពង្រីក",
    table(`
Sort parameter|?sort=-createdAt,name: comma list, leading minus for descending (JSON:API style). Alternative: ?sort=createdAt:desc.|?sort=-createdAt,name៖ បញ្ជីដោយក្បៀស សញ្ញាដកខាងមុខសម្រាប់ចុះ (បែប JSON:API)។ ជម្រើស៖ ?sort=createdAt:desc។|GET /orders?sort=-createdAt,total|https://jsonapi.org/format/#fetching-sorting
Default order|Always define a deterministic default (for example id ascending) and add id as the last key.|កំណត់លំដាប់លំនាំដើមកំណត់ជានិច្ច (ឧទាហរណ៍ id ឡើង) ហើយបន្ថែម id ជា key ចុងក្រោយ។||
Sortable whitelist|Only allow indexed fields to sort; unindexed sorts on big tables are a DoS vector.|អនុញ្ញាតតែវាលដែលមាន index ក្នុងការតម្រៀប ការតម្រៀបគ្មាន index លើតារាងធំជាវ៉ិចទ័រ DoS។||
Sparse fieldsets|?fields=id,name (JSON:API fields[user]=name) returns only chosen properties; reduces payload and over-fetching.|?fields=id,name (JSON:API fields[user]=name) ត្រឡប់តែ property ដែលបានជ្រើស កាត់បន្ថយ payload និងការទាញលើស។|GET /users?fields=id,name|https://jsonapi.org/format/#fetching-sparse-fieldsets
Expansion / include|?expand=customer or ?include=author,comments embeds related resources to avoid N+1 requests; cap the depth.|?expand=customer ឬ ?include=author,comments បង្កប់ resource ពាក់ព័ន្ធដើម្បីជៀស N+1 សំណើ កំណត់ជម្រៅ។|GET /orders/1?expand=customer|https://jsonapi.org/format/#fetching-includes
Case and locale|Define whether text sort and filter are case-insensitive and which collation applies (Khmer needs a proper ICU collation).|កំណត់ថាការតម្រៀប និងតម្រងអត្ថបទមិនប្រកាន់អក្សរតូចធំឬអត់ និង collation ណាដែលអនុវត្ត (ខ្មែរត្រូវការ ICU collation ត្រឹមត្រូវ)។||
Spring Data|Pageable binds page, size and sort=prop,dir; use Specifications or QueryDSL for dynamic filters.|Pageable ចងភ្ជាប់ page, size និង sort=prop,dir ប្រើ Specification ឬ QueryDSL សម្រាប់តម្រងថាមវន្ត។|GET /users?page=0&size=20&sort=name,asc|https://docs.spring.io/spring-data/commons/reference/repositories/query-methods-details.html
`),
  ),
];

export const versioningSections: RefSection[] = [
  sec(
    "strategies",
    "Versioning strategies",
    "យុទ្ធសាស្ត្រកំណែ",
    table(`
URI path|/v1/users. Visible, cacheable, easy to route and test; the most common choice. Version the whole API, not single endpoints.|/v1/users។ មើលឃើញ cacheable ងាយ route និងសាកល្បង ជម្រើសទូទៅបំផុត។ កំណែ API ទាំងមូល មិនមែនតែ endpoint មួយទេ។|GET /v1/users|
Query parameter|/users?version=2. Easy to add but easily dropped by caches and clients; keep a default.|/users?version=2។ ងាយបន្ថែម ប៉ុន្តែ cache និង client ងាយជាប់ទៅ រក្សាលំនាំដើម។|GET /users?api-version=2024-06-01|
Custom header|Api-Version: 2 or Stripe-Version: 2024-06-20 keeps URLs stable; add Vary: Api-Version for caches.|Api-Version: 2 ឬ Stripe-Version: 2024-06-20 រក្សា URL ស្ថិរភាព បន្ថែម Vary: Api-Version សម្រាប់ cache។|Api-Version: 2|
Media type|Accept: application/vnd.acme.v2+json (content negotiation, REST-purist). Harder to test in a browser; add Vary: Accept.|Accept: application/vnd.acme.v2+json (content negotiation បែប REST សុទ្ធ)។ លំបាកសាកល្បងក្នុងកម្មវិធីរុករក បន្ថែម Vary: Accept។|Accept: application/vnd.acme.v2+json|rfc9110#section-12.5.1
Date-based versions|Pin each account to the date of its first call (2024-06-20) and apply a chain of dated transformers; used by Stripe.|ភ្ជាប់គណនីនីមួយៗទៅកាលបរិច្ឆេទនៃការហៅដំបូង (2024-06-20) ហើយអនុវត្តខ្សែ transformer តាមកាលបរិច្ឆេទ ប្រើដោយ Stripe។||https://docs.stripe.com/api/versioning
No version (evolution)|Only additive changes; clients ignore unknown fields (tolerant reader). Works until you must break something.|ការផ្លាស់ប្តូរបន្ថែមតែប៉ុណ្ណោះ client មិនអើពើវាលមិនស្គាល់ (tolerant reader)។ ដំណើរការរហូតដល់អ្នកត្រូវតែបំបែកអ្វីមួយ។||
`),
  ),
  sec(
    "compat",
    "Breaking vs non-breaking and deprecation",
    "ការបំបែក និងមិនបំបែក និងការបោះបង់",
    table(`
Non-breaking changes|Adding optional request fields, new response fields, new endpoints, new enum values only if clients tolerate them, new optional headers.|ការបន្ថែមវាលសំណើស្រេចចិត្ត វាលឆ្លើយតបថ្មី endpoint ថ្មី តម្លៃ enum ថ្មីតែពេល client អត់ធ្មត់ header ស្រេចចិត្តថ្មី។||
Breaking changes|Removing or renaming fields, changing types or meaning, making an optional field required, tightening validation, changing status codes or error shapes, changing auth.|ការលុប ឬប្តូរឈ្មោះវាល ការប្តូរប្រភេទ ឬអត្ថន័យ ធ្វើឲ្យវាលស្រេចចិត្តទៅតម្រូវ ការតឹង validation ប្តូរកូដស្ថានភាព ឬរូបរាងកំហុស ប្តូរ auth។||
Deprecation header|Deprecation: @1688169599 (RFC 9745 timestamp) announces deprecation; add a Link rel="deprecation" to docs.|Deprecation: @1688169599 (ត្រាពេលវេលា RFC 9745) ប្រកាសការបោះបង់ បន្ថែម Link rel="deprecation" ទៅឯកសារ។|Deprecation: @1688169599|rfc9745
Sunset header|Sunset: Sat, 31 Dec 2026 23:59:59 GMT states when the endpoint stops working (RFC 8594).|Sunset: Sat, 31 Dec 2026 23:59:59 GMT ប្រកាសពេលដែល endpoint ឈប់ដំណើរការ (RFC 8594)។|Sunset: Sat, 31 Dec 2026 23:59:59 GMT|rfc8594
Migration policy|Publish a support window (for example 12 months after deprecation), a changelog and a migration guide; monitor usage per version before removal.|ផ្សព្វផ្សាយរយៈពេលគាំទ្រ (ឧទាហរណ៍ 12 ខែបន្ទាប់ពីការបោះបង់) changelog និងមគ្គុទ្ទេសក៍ចំណាកស្រុក តាមដានការប្រើក្នុងមួយកំណែមុនលុប។||
Semantic versioning|Use MAJOR.MINOR.PATCH for the contract (info.version in OpenAPI) and expose only MAJOR in URLs.|ប្រើ MAJOR.MINOR.PATCH សម្រាប់កិច្ចសន្យា (info.version ក្នុង OpenAPI) ហើយបង្ហាញតែ MAJOR ក្នុង URL។||https://semver.org/
Response after removal|Return 410 Gone (or 404) with a problem detail pointing to the replacement.|ត្រឡប់ 410 Gone (ឬ 404) ជាមួយ problem detail ចង្អុលទៅការជំនួស។||rfc9110#section-15.5.11
`),
  ),
];

export const errorSections: RefSection[] = [
  sec(
    "problem",
    "Problem Details (RFC 9457)",
    "Problem Details (RFC 9457)",
    table(`
Media type|application/problem+json (or +xml). RFC 9457 obsoletes RFC 7807.|application/problem+json (ឬ +xml)។ RFC 9457 ជំនួស RFC 7807។|Content-Type: application/problem+json|rfc9457
type|URI that identifies the problem type; dereferenceable documentation is ideal; "about:blank" means no extra semantics (title = status text).|URI កំណត់អត្តសញ្ញាណប្រភេទបញ្ហា ឯកសារដែលអាចចូលបានគឺល្អបំផុត "about:blank" មានន័យថាគ្មានអត្ថន័យបន្ថែម (title = អត្ថបទស្ថានភាព)។|"type": "https://example.com/probs/out-of-credit"|rfc9457#section-3.1.1
title|Short, human-readable summary; the same for every occurrence of the type; not localised per occurrence.|សេចក្តីសង្ខេបខ្លី អានបាន ដូចគ្នាសម្រាប់រាល់ការកើតឡើងនៃប្រភេទ។|"title": "You do not have enough credit."|rfc9457#section-3.1.3
status|The HTTP status code, repeated for convenience; must match the response.|កូដស្ថានភាព HTTP ធ្វើម្តងទៀតសម្រាប់ភាពងាយស្រួល ត្រូវតែត្រូវនឹងការឆ្លើយតប។|"status": 403|rfc9457#section-3.1.2
detail|Explanation specific to this occurrence, for the developer; never leak internals or secrets.|ការពន្យល់ជាក់លាក់ចំពោះការកើតឡើងនេះ សម្រាប់អ្នកអភិវឌ្ឍន៍ កុំលេចផ្នែកខាងក្នុង ឬសម្ងាត់។|"detail": "Balance 30, cost 50."|rfc9457#section-3.1.4
instance|URI identifying this occurrence (a log or trace id URL).|URI កំណត់ការកើតឡើងនេះ (URL log ឬ trace id)។|"instance": "/errors/8f2c"|rfc9457#section-3.1.5
Extension members|Add typed extras such as errors[] for field validation, traceId, retryAfter; clients ignore unknown members.|បន្ថែមវាលបន្ថែមមានប្រភេទដូច errors[] សម្រាប់ validation វាល traceId, retryAfter client មិនអើពើសមាជិកមិនស្គាល់។|"errors":[{"pointer":"/email","detail":"invalid"}]|rfc9457#section-3.2
Complete example|{"type":"https://example.com/probs/validation","title":"Validation failed","status":422,"detail":"2 fields invalid","errors":[...]}|{"type":"https://example.com/probs/validation","title":"Validation failed","status":422,"detail":"2 fields invalid","errors":[...]}||rfc9457#section-3
Spring support|Spring 6 / Boot 3: ProblemDetail, ErrorResponse and spring.mvc.problemdetails.enabled=true; extend ResponseEntityExceptionHandler.|Spring 6 / Boot 3៖ ProblemDetail, ErrorResponse និង spring.mvc.problemdetails.enabled=true ពង្រីក ResponseEntityExceptionHandler។||https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html
`),
  ),
  sec(
    "practice",
    "Error handling practice",
    "ការអនុវត្តការគ្រប់គ្រងកំហុស",
    table(`
Pick the status first|4xx means the client can fix it, 5xx means the server failed. Do not return 200 with an error body.|4xx មានន័យថា client អាចកែបាន 5xx មានន័យថាម៉ាស៊ីនមេបរាជ័យ។ កុំត្រឡប់ 200 ជាមួយ body កំហុស។||rfc9110#section-15
Stable machine codes|Provide a stable code (ORDER_ALREADY_PAID) besides the human text so clients can branch and translate.|ផ្តល់កូដម៉ាស៊ីនស្ថិរភាព (ORDER_ALREADY_PAID) ក្រៅពីអត្ថបទមនុស្ស ដើម្បីឲ្យ client អាចសាខា និងបកប្រែ។||
Field-level validation|List every invalid field with a JSON Pointer and a reason in one response, not one error at a time.|រាយគ្រប់វាលមិនត្រឹមត្រូវជាមួយ JSON Pointer និងហេតុផលក្នុងការឆ្លើយតបមួយ មិនមែនកំហុសមួយម្តងទេ។|{"pointer":"/items/0/qty","detail":"must be >= 1"}|rfc6901
Do not leak|No stack traces, SQL, hostnames or secrets in responses; log them with a correlation id and return only the id.|គ្មាន stack trace SQL hostname ឬសម្ងាត់ក្នុងការឆ្លើយតប កត់ត្រាវាជាមួយ correlation id ហើយត្រឡប់តែ id។||https://owasp.org/www-project-api-security/
Correlation id|Accept or generate X-Request-Id / traceparent and echo it in every error so support can find the logs.|ទទួល ឬបង្កើត X-Request-Id / traceparent ហើយឆ្លុះវាក្នុងរាល់កំហុស ដើម្បីឲ្យជំនួយរកឃើញ log។|traceparent: 00-4bf92f35...-01|https://www.w3.org/TR/trace-context/
Retry guidance|Mark retriable errors: Retry-After on 429/503, and document that 400/401/403/404/422 must not be retried blindly.|សម្គាល់កំហុសដែលសាកល្បងឡើងវិញបាន៖ Retry-After លើ 429/503 និងចងក្រងថា 400/401/403/404/422 មិនត្រូវសាកល្បងដោយងងឹតទេ។||rfc9110#section-10.2.3
Localisation|Keep type/code language-neutral; localise title/detail from Accept-Language (km, en) when you do.|រក្សា type/code អព្យាក្រឹតភាសា បកប្រែ title/detail ពី Accept-Language (km, en) ពេលអ្នកធ្វើ។||
Errors in other styles|GraphQL returns 200 with an errors array (with extensions.code); gRPC uses status codes and details; SOAP uses Fault. Map them consistently.|GraphQL ត្រឡប់ 200 ជាមួយអារេ errors (ជាមួយ extensions.code) gRPC ប្រើកូដស្ថានភាព និង details SOAP ប្រើ Fault។ គូសផែនទីឲ្យស្របគ្នា។||https://spec.graphql.org/October2021/#sec-Errors
`),
  ),
];
