/* Reference data: API security, CORS, testing, performance, monitoring, contract testing. */
import { sec, table, type RefSection } from "./core";

export const apiSecuritySections: RefSection[] = [
  sec(
    "controls",
    "Security controls checklist",
    "បញ្ជីត្រួតពិនិត្យសុវត្ថិភាព",
    table(`
Transport|TLS 1.2+ (prefer 1.3), HSTS, modern ciphers, certificate monitoring; no mixed content.|TLS 1.2+ (ចូលចិត្ត 1.3) HSTS cipher ទំនើប ការតាមដានវិញ្ញាបនបត្រ គ្មាន mixed content។||rfc8446
Authentication|Standard flows (OAuth 2.0/OIDC), short-lived tokens, MFA for humans, no credentials in URLs, rate-limited login.|លំហូរស្តង់ដារ (OAuth 2.0/OIDC) token អាយុខ្លី MFA សម្រាប់មនុស្ស គ្មានព័ត៌មានសម្គាល់ក្នុង URL ការចូលមានកម្រិតអត្រា។||https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html
Authorization|Check object, function and property level access on the server for every request.|ពិនិត្យការចូលកម្រិត object, function និង property នៅម៉ាស៊ីនមេសម្រាប់រាល់សំណើ។||https://owasp.org/API-Security/editions/2023/en/0x11-t10/
Input validation|Validate type, length, range, format and size against a schema (OpenAPI/JSON Schema) and reject unknown fields; use parameterised queries.|ផ្ទៀងផ្ទាត់ប្រភេទ ប្រវែង ជួរ ទម្រង់ និងទំហំជាមួយ schema (OpenAPI/JSON Schema) ហើយបដិសេធវាលមិនស្គាល់ ប្រើសំណួរមានប៉ារ៉ាម៉ែត្រ។||https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html
Output encoding|Correct Content-Type, X-Content-Type-Options: nosniff, no reflected HTML, JSON-escape everything.|Content-Type ត្រឹមត្រូវ X-Content-Type-Options: nosniff គ្មាន HTML ឆ្លុះ JSON-escape អ្វីៗទាំងអស់។||
Resource limits|Maximum body size, page size, query depth/complexity, timeouts, upload size, concurrency and rate limits.|ទំហំ body អតិបរមា ទំហំទំព័រ ជម្រៅ/ភាពស្មុគស្មាញសំណួរ timeout ទំហំផ្ទុកឡើង concurrency និងដែនកំណត់អត្រា។||
SSRF|When the API fetches a user-supplied URL, allow-list hosts, resolve and block private/loopback/link-local/metadata ranges (127.0.0.0/8, 10/8, 169.254.169.254), re-check after redirects and DNS rebinding.|ពេល API ទាញ URL ដែលអ្នកប្រើផ្តល់ បញ្ជីអនុញ្ញាត host ដោះស្រាយ និងរារាំងជួរ private/loopback/link-local/metadata (127.0.0.0/8, 10/8, 169.254.169.254) ពិនិត្យម្តងទៀតបន្ទាប់ពីបញ្ជូនបន្ត និង DNS rebinding។||https://owasp.org/API-Security/editions/2023/en/0xa7-server-side-request-forgery/
Security headers|HSTS, X-Content-Type-Options, Cache-Control: no-store for sensitive data, CSP for any HTML, remove Server/X-Powered-By versions.|HSTS, X-Content-Type-Options, Cache-Control: no-store សម្រាប់ទិន្នន័យរសើប CSP សម្រាប់ HTML ណាមួយ លុបកំណែ Server/X-Powered-By។||https://owasp.org/www-project-secure-headers/
Secrets|Keep keys in a secrets manager, rotate, never commit; mask tokens in logs and error pages.|រក្សា key ក្នុង secrets manager បង្វិល កុំ commit លាក់ token ក្នុង log និងទំព័រកំហុស។||
Inventory|Track every host, version and environment; retire old versions and debug endpoints (OWASP API9).|តាមដានគ្រប់ host កំណែ និងបរិស្ថាន ដកចេញកំណែចាស់ និង endpoint debug (OWASP API9)។||https://owasp.org/API-Security/editions/2023/en/0xa9-improper-inventory-management/
Logging and monitoring|Log authentication failures, authorisation denials and rate-limit hits with request ids; alert on anomalies; never log tokens or full bodies with PII.|កត់ត្រាការផ្ទៀងផ្ទាត់បរាជ័យ ការបដិសេធការអនុញ្ញាត និង rate-limit hit ជាមួយ request id ជូនដំណឹងលើភាពមិនធម្មតា កុំកត់ត្រា token ឬ body ពេញជាមួយ PII។||
Dependencies|Pin and scan libraries (SCA), keep frameworks patched, verify the supply chain.|ជាក់ និងស្កេនបណ្ណាល័យ (SCA) រក្សា framework ឲ្យទាន់សម័យ ផ្ទៀងផ្ទាត់ supply chain។||https://owasp.org/www-project-dependency-check/
`),
  ),
  sec(
    "attacks",
    "Common attacks",
    "ការវាយប្រហារទូទៅ",
    table(`
Injection|SQL, NoSQL, command, LDAP, XXE: never build queries from strings; use parameters and safe parsers (disable external entities).|SQL, NoSQL, command, LDAP, XXE៖ កុំបង្កើតសំណួរពីខ្សែអក្សរ ប្រើប៉ារ៉ាម៉ែត្រ និង parser សុវត្ថិភាព (បិទ external entity)។||https://owasp.org/www-community/Injection_Flaws
Mass assignment|Binding request JSON straight to an entity lets a client set isAdmin. Use DTOs with allow-listed fields.|ការចងភ្ជាប់ JSON សំណើដោយផ្ទាល់ទៅ entity អនុញ្ញាតឲ្យ client កំណត់ isAdmin។ ប្រើ DTO ជាមួយវាលបញ្ជីអនុញ្ញាត។||https://owasp.org/API-Security/editions/2023/en/0xa3-broken-object-property-level-authorization/
Excessive data exposure|Return only needed fields; never rely on the client to hide sensitive ones.|ត្រឡប់តែវាលដែលត្រូវការ កុំពឹងលើ client ដើម្បីលាក់វាលរសើប។||
Credential stuffing|Leaked passwords tried at scale: rate limits, breach-password checks, MFA, bot detection.|ពាក្យសម្ងាត់ដែលលេចត្រូវបានសាកល្បងលើមាត្រដ្ឋាន៖ ដែនកំណត់អត្រា ការពិនិត្យពាក្យសម្ងាត់ដែលលេច MFA ការរកឃើញ bot។||https://owasp.org/API-Security/editions/2023/en/0xa2-broken-authentication/
CSRF|Only for cookie-authenticated APIs: SameSite cookies, CSRF tokens, Origin checks, custom headers.|សម្រាប់តែ API ផ្ទៀងផ្ទាត់ដោយ cookie៖ cookie SameSite token CSRF ការពិនិត្យ Origin header ផ្ទាល់ខ្លួន។||https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
Replay and tampering|Signed requests with timestamp and nonce windows, TLS, Idempotency-Key for state changes.|សំណើចុះហត្ថលេខាជាមួយបង្អួច timestamp និង nonce TLS Idempotency-Key សម្រាប់ការផ្លាស់ប្តូរស្ថានភាព។||
Denial of service|Unbounded pagination, expensive regex, deep GraphQL queries, huge uploads, slowloris: cap everything and set timeouts.|ការបែងចែកទំព័រគ្មានព្រំដែន regex ថ្លៃ សំណួរ GraphQL ជ្រៅ ការផ្ទុកឡើងធំ slowloris៖ កំណត់អ្វីៗទាំងអស់ និងកំណត់ timeout។||https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/
`),
  ),
];

export const corsSections: RefSection[] = [
  sec(
    "flow",
    "Preflight flow",
    "លំហូរ preflight",
    table(`
Same origin|Origin = scheme + host + port. https://app.example.com and https://api.example.com are different origins. Same-origin requests need no CORS.|Origin = scheme + host + port។ https://app.example.com និង https://api.example.com ជា origin ខុសគ្នា។ សំណើ same-origin មិនត្រូវការ CORS។||https://fetch.spec.whatwg.org/#http-cors-protocol
Simple request|GET, HEAD or POST with only CORS-safelisted headers (Accept, Accept-Language, Content-Language, Content-Type of form/plain) goes directly; the browser adds Origin and checks Access-Control-Allow-Origin on the response.|GET, HEAD ឬ POST ជាមួយតែ header CORS-safelisted (Accept, Accept-Language, Content-Language, Content-Type ជា form/plain) ទៅដោយផ្ទាល់ កម្មវិធីរុករកបន្ថែម Origin និងពិនិត្យ Access-Control-Allow-Origin លើការឆ្លើយតប។|Origin: https://app.example.com|mdn:Web/HTTP/CORS#simple_requests
Preflight trigger|PUT/PATCH/DELETE, Content-Type: application/json, Authorization or custom headers make the browser send OPTIONS first.|PUT/PATCH/DELETE, Content-Type: application/json, Authorization ឬ header ផ្ទាល់ខ្លួនធ្វើឲ្យកម្មវិធីរុករកផ្ញើ OPTIONS មុន។||mdn:Web/HTTP/CORS#preflighted_requests
Step 1: preflight request|OPTIONS /items with Origin, Access-Control-Request-Method and Access-Control-Request-Headers. No credentials are sent.|OPTIONS /items ជាមួយ Origin, Access-Control-Request-Method និង Access-Control-Request-Headers។ មិនផ្ញើព័ត៌មានសម្គាល់ទេ។|OPTIONS /items HTTP/1.1|https://fetch.spec.whatwg.org/#cors-preflight-fetch
Step 2: preflight response|2xx (usually 204) with Access-Control-Allow-Origin, -Allow-Methods, -Allow-Headers and optional -Max-Age. Missing or mismatching values make the browser block the real request.|2xx (ធម្មតា 204) ជាមួយ Access-Control-Allow-Origin, -Allow-Methods, -Allow-Headers និង -Max-Age ស្រេចចិត្ត។ តម្លៃបាត់ ឬមិនត្រូវគ្នាធ្វើឲ្យកម្មវិធីរុករករារាំងសំណើពិត។|HTTP/1.1 204 No Content|https://fetch.spec.whatwg.org/#cors-preflight-fetch
Step 3: actual request|The real request carries Origin; the response again needs Access-Control-Allow-Origin (and Allow-Credentials when credentialed), plus Access-Control-Expose-Headers to expose non-safelisted headers.|សំណើពិតមាន Origin ការឆ្លើយតបត្រូវការ Access-Control-Allow-Origin ម្តងទៀត (និង Allow-Credentials ពេលមាន credential) បូក Access-Control-Expose-Headers ដើម្បីបង្ហាញ header មិន safelisted។||
Credentials|With cookies or Authorization via credentials: "include", Allow-Origin must be one explicit origin (not *), Allow-Credentials: true, and Allow-Headers/Methods cannot be *.|ជាមួយ cookie ឬ Authorization តាម credentials: "include" Allow-Origin ត្រូវជា origin ច្បាស់លាស់មួយ (មិនមែន *) Allow-Credentials: true ហើយ Allow-Headers/Methods មិនអាចជា *។||mdn:Web/HTTP/CORS#requests_with_credentials
Vary: Origin|When the allowed origin is chosen dynamically, send Vary: Origin so caches do not serve one origin's headers to another.|ពេល origin ដែលអនុញ្ញាតត្រូវបានជ្រើសថាមវន្ត ផ្ញើ Vary: Origin ដើម្បីកុំឲ្យ cache បម្រើ header របស់ origin មួយទៅមួយទៀត។|Vary: Origin|
Max-Age|Caches the preflight result; browsers cap it (Chrome 2 hours, Firefox 24 hours). Default 5 seconds.|cache លទ្ធផល preflight កម្មវិធីរុករកកំណត់ពិដាន (Chrome 2 ម៉ោង Firefox 24 ម៉ោង)។ លំនាំដើម 5 វិនាទី។|Access-Control-Max-Age: 7200|https://fetch.spec.whatwg.org/#http-access-control-max-age
Private Network Access|Requests from public sites to private IPs add a preflight with Access-Control-Request-Private-Network: true; the server answers Access-Control-Allow-Private-Network: true.|សំណើពីគេហទំព័រសាធារណៈទៅ IP ឯកជនបន្ថែម preflight ជាមួយ Access-Control-Request-Private-Network: true ម៉ាស៊ីនមេឆ្លើយ Access-Control-Allow-Private-Network: true។||https://wicg.github.io/private-network-access/
`),
  ),
  sec(
    "mistakes",
    "Common mistakes",
    "កំហុសទូទៅ",
    table(`
Reflecting any Origin|Echoing the Origin header with Allow-Credentials: true lets any site read authenticated data. Use an exact allow-list.|ឆ្លុះ header Origin ជាមួយ Allow-Credentials: true អនុញ្ញាតឲ្យគេហទំព័រណាក៏អានទិន្នន័យផ្ទៀងផ្ទាត់បាន។ ប្រើបញ្ជីអនុញ្ញាតពិតប្រាកដ។||https://owasp.org/API-Security/editions/2023/en/0xa8-security-misconfiguration/
null origin|Never allow Origin: null (sandboxed iframes, file://).|កុំអនុញ្ញាត Origin: null (sandboxed iframe, file://)។||
Preflight blocked by auth|The OPTIONS request has no Authorization; do not require auth on it or you get 401 and a CORS error.|សំណើ OPTIONS គ្មាន Authorization កុំតម្រូវ auth លើវា បើមិនដូច្នោះទទួល 401 និងកំហុស CORS។||
Redirects|Preflight requests must not be redirected; fix the URL (trailing slash) instead.|សំណើ preflight មិនត្រូវត្រូវបានបញ្ជូនបន្ត ជំនួសកែ URL (សញ្ញា / ចុង)។||
CORS is not auth|CORS only tells browsers what JavaScript may read; curl, servers and attackers ignore it. Still authenticate and authorise.|CORS ប្រាប់តែកម្មវិធីរុករកថា JavaScript អាចអានអ្វី curl ម៉ាស៊ីនមេ និងអ្នកវាយប្រហារមិនអើពើវា។ នៅតែត្រូវផ្ទៀងផ្ទាត់ និងអនុញ្ញាត។||
Duplicate headers|Gateway and app both adding Access-Control-Allow-Origin gives "multiple values" and the browser rejects it. Configure CORS in one layer.|gateway និងកម្មវិធីទាំងពីរបន្ថែម Access-Control-Allow-Origin ផ្តល់ "multiple values" ហើយកម្មវិធីរុករកបដិសេធ។ កំណត់ CORS ក្នុងស្រទាប់តែមួយ។||
Spring|@CrossOrigin(origins="https://app.example.com") or a CorsConfigurationSource bean with Spring Security's http.cors().|@CrossOrigin(origins="https://app.example.com") ឬ bean CorsConfigurationSource ជាមួយ http.cors() របស់ Spring Security។||https://docs.spring.io/spring-framework/reference/web/webmvc-cors.html
Debug with curl|curl -i -X OPTIONS -H "Origin: https://app.example.com" -H "Access-Control-Request-Method: PUT" https://api.example.com/items shows exactly what the server answers.|curl -i -X OPTIONS -H "Origin: https://app.example.com" -H "Access-Control-Request-Method: PUT" https://api.example.com/items បង្ហាញអ្វីដែលម៉ាស៊ីនមេឆ្លើយ។||
`),
  ),
];

export const testingSections: RefSection[] = [
  sec(
    "levels",
    "Test levels",
    "កម្រិតសាកល្បង",
    table(`
Unit tests|Test controllers, validators and mappers in isolation (JUnit, Jest, pytest) with mocks; fast, run on every commit.|សាកល្បង controller, validator និង mapper ដាច់ដោយឡែក (JUnit, Jest, pytest) ជាមួយ mock លឿន ដំណើរការរាល់ commit។||
Slice and integration tests|Spring @WebMvcTest + MockMvc, @SpringBootTest + Testcontainers, supertest for Express: real HTTP stack, real database.|Spring @WebMvcTest + MockMvc, @SpringBootTest + Testcontainers, supertest សម្រាប់ Express៖ ជង់ HTTP ពិត មូលដ្ឋានទិន្នន័យពិត។||https://docs.spring.io/spring-framework/reference/testing/mockmvc.html
Contract tests|Verify consumer expectations against the provider (Pact) or the OpenAPI spec (Schemathesis, Dredd).|ផ្ទៀងផ្ទាត់ការរំពឹងទុករបស់ consumer ទល់នឹង provider (Pact) ឬ spec OpenAPI (Schemathesis, Dredd)។||https://docs.pact.io/
End-to-end|Whole flow through the deployed gateway (Postman/Newman, REST Assured, Playwright API testing, Cypress): few, stable, critical journeys.|លំហូរទាំងមូលតាម gateway ដែលដាក់ពង្រាយ (Postman/Newman, REST Assured, Playwright API testing, Cypress)៖ តិច ស្ថិរភាព ដំណើរសំខាន់។||https://playwright.dev/docs/api-testing
Smoke tests|A handful of read-only calls after each deploy: health, auth, one critical GET.|ការហៅអានតែមួយចំនួនបន្ទាប់ពីការដាក់ពង្រាយនីមួយៗ៖ health, auth, GET សំខាន់មួយ។||
Security tests|Authz matrix, fuzzing (Schemathesis, OWASP ZAP API scan), injection and rate-limit checks, in an isolated environment you own.|តារាង authz fuzzing (Schemathesis, OWASP ZAP API scan) ការពិនិត្យ injection និង rate-limit ក្នុងបរិស្ថានដាច់ដោយឡែកដែលអ្នកជាម្ចាស់។||https://www.zaproxy.org/docs/api/
Load tests|k6, JMeter, Gatling, Locust against a production-like environment with realistic data; see the API Performance Reference.|k6, JMeter, Gatling, Locust ទល់នឹងបរិស្ថានដូចផលិតកម្មជាមួយទិន្នន័យជាក់ស្តែង មើលឯកសារយោង API Performance។||https://k6.io/docs/
`),
  ),
  sec(
    "assertions",
    "What to assert",
    "អ្វីដែលត្រូវអះអាង",
    table(`
Status and headers|Exact status code, Content-Type, Location on 201, Cache-Control, security headers.|កូដស្ថានភាពច្បាស់លាស់ Content-Type, Location លើ 201, Cache-Control, header សុវត្ថិភាព។||
Body schema|Validate against the OpenAPI/JSON Schema, not only a few fields; check types, formats and required properties.|ផ្ទៀងផ្ទាត់ទល់នឹង OpenAPI/JSON Schema មិនមែនតែវាលពីរបីទេ ពិនិត្យប្រភេទ ទម្រង់ និង property តម្រូវ។||
Negative paths|401, 403, 404, 409, 422, 429 and malformed JSON must each have a test with the problem-details shape.|401, 403, 404, 409, 422, 429 និង JSON ខូចត្រូវមានតេស្តមួយ ជាមួយរូបរាង problem-details។||
Idempotency and concurrency|Same Idempotency-Key twice, parallel updates with stale ETag (412), duplicate unique values (409).|Idempotency-Key ដូចគ្នាពីរដង ការធ្វើបច្ចុប្បន្នភាពស្របគ្នាជាមួយ ETag ហួសសម័យ (412) តម្លៃ unique ស្ទួន (409)។||
Pagination|First, middle, last and empty pages; stable order; max page size rejected.|ទំព័រដំបូង កណ្តាល ចុងក្រោយ និងទទេ លំដាប់ស្ថិរភាព ទំហំទំព័រអតិបរមាត្រូវបានបដិសេធ។||
Test data|Create data per test, clean up, and use unique ids; never run destructive tests against production.|បង្កើតទិន្នន័យក្នុងមួយតេស្ត សម្អាត និងប្រើ id តែមួយ កុំដំណើរការតេស្តបំផ្លាញលើផលិតកម្ម។||
Flaky tests|Avoid sleeps; poll with timeouts, fix clocks, isolate shared state.|ជៀសវាង sleep poll ជាមួយ timeout ជួសជុលនាឡិកា ញែកស្ថានភាពរួម។||
Test pyramid|Many fast unit tests, fewer integration/contract tests, very few end-to-end tests.|តេស្តឯកតាលឿនច្រើន តេស្តរួមបញ្ចូល/កិច្ចសន្យាតិចជាង តេស្ត end-to-end តិចណាស់។||https://martinfowler.com/articles/practical-test-pyramid.html
`),
  ),
];

export const performanceSections: RefSection[] = [
  sec(
    "metrics",
    "Metrics and targets",
    "មេត្រិក និងគោលដៅ",
    table(`
Latency percentiles|Report p50, p95, p99 (and max), not the average; tail latency dominates user experience and fan-out calls.|រាយការណ៍ p50, p95, p99 (និង max) មិនមែនមធ្យមភាគ latency កន្ទុយគ្របដណ្តប់បទពិសោធន៍អ្នកប្រើ និងការហៅ fan-out។||https://research.google/pubs/the-tail-at-scale/
Throughput|Requests per second at an acceptable error rate and latency; find the knee of the curve in a load test.|សំណើក្នុងមួយវិនាទីនៅអត្រាកំហុស និង latency អាចទទួលយកបាន រកចំណុចកោងក្នុងតេស្តផ្ទុក។||
Little's law|Concurrency = throughput x latency (L = lambda x W); use it to size thread pools and connection pools.|Concurrency = throughput x latency (L = lambda x W)៖ ប្រើវាដើម្បីកំណត់ទំហំ thread pool និង connection pool។||https://en.wikipedia.org/wiki/Little%27s_law
Error rate and saturation|Track 5xx rate, timeouts and queue depth; saturation (CPU, pool exhaustion) precedes failure.|តាមដានអត្រា 5xx timeout និងជម្រៅជួរ saturation (CPU, pool អស់) មកមុនការបរាជ័យ។||
Time to first byte|TTFB separates server time from transfer time; use Server-Timing to expose backend phases.|TTFB បំបែកពេលម៉ាស៊ីនមេពីពេលផ្ទេរ ប្រើ Server-Timing ដើម្បីបង្ហាញដំណាក់កាល backend។|Server-Timing: db;dur=12|https://www.w3.org/TR/server-timing/
SLOs|Define targets such as 99.9 percent of requests under 300 ms over 30 days, and an error budget.|កំណត់គោលដៅដូចជា 99.9 ភាគរយនៃសំណើក្រោម 300 ms ក្នុង 30 ថ្ងៃ និងថវិកាកំហុស។||https://sre.google/sre-book/service-level-objectives/
`),
  ),
  sec(
    "tuning",
    "Techniques",
    "បច្ចេកទេស",
    table(`
HTTP caching|Cache-Control, ETag and a CDN remove whole requests; see the HTTP Caching Reference.|Cache-Control, ETag និង CDN លុបសំណើទាំងមូល មើលឯកសារយោង HTTP Caching។||rfc9111
Compression|gzip or br for text responses over about 1 KB; do not compress already compressed media; beware BREACH with secrets in compressed HTML.|gzip ឬ br សម្រាប់ការឆ្លើយតបអត្ថបទលើសពីប្រហែល 1 KB កុំបង្រួមមេឌៀដែលបានបង្រួមរួច ប្រយ័ត្ន BREACH ជាមួយសម្ងាត់ក្នុង HTML ដែលបានបង្រួម។||
Connection reuse|Keep-alive, HTTP/2 multiplexing, connection pools and TLS session resumption cut handshakes.|Keep-alive, HTTP/2 multiplexing, connection pool និង TLS session resumption កាត់បន្ថយការចាប់ដៃ។||
N+1 and over-fetching|Batch or join queries, use expand/fields parameters or GraphQL DataLoader to avoid one query per row.|ដាក់ជាក្រុម ឬ join សំណួរ ប្រើប៉ារ៉ាម៉ែត្រ expand/fields ឬ GraphQL DataLoader ដើម្បីជៀសវាងសំណួរមួយក្នុងមួយជួរ។||
Database|Indexes for filters and sort keys, keyset pagination, read replicas, connection pool sized by Little's law.|index សម្រាប់តម្រង និង sort key keyset pagination read replica connection pool ទំហំតាម Little's law។||
Payload size|Sparse fields, pagination, binary formats (protobuf, CBOR) where JSON is the bottleneck.|វាលតិច ការបែងចែកទំព័រ ទម្រង់គោលពីរ (protobuf, CBOR) ពេល JSON ជាចំណុចស្ទះ។||
Async work|Return 202 and process in a queue for slow jobs; stream large results (ndjson, SSE).|ត្រឡប់ 202 ហើយដំណើរការក្នុងជួរសម្រាប់ការងារយឺត ស្ទ្រីមលទ្ធផលធំ (ndjson, SSE)។||
Timeouts and budgets|Set client, gateway and server timeouts in decreasing order; propagate deadlines (gRPC) and limit retries.|កំណត់ timeout client, gateway និងម៉ាស៊ីនមេតាមលំដាប់ថយចុះ ផ្សព្វផ្សាយ deadline (gRPC) និងកំណត់ការសាកល្បងឡើងវិញ។||
Measure first|Profile and trace before optimising; load test with realistic data, warm-up and coordinated-omission-aware tools.|ធ្វើ profile និង trace មុនបង្កើនប្រសិទ្ធភាព សាកល្បងផ្ទុកជាមួយទិន្នន័យជាក់ស្តែង warm-up និងឧបករណ៍ដឹង coordinated omission។|
`),
  ),
];

export const monitoringSections: RefSection[] = [
  sec(
    "signals",
    "Golden signals, RED and USE",
    "Golden signals, RED និង USE",
    table(`
Four golden signals|Latency, traffic, errors, saturation (Google SRE book). Measure successful and failed request latency separately.|Latency, traffic, errors, saturation (សៀវភៅ Google SRE)។ វាស់ latency នៃសំណើជោគជ័យ និងបរាជ័យដាច់ដោយឡែក។||https://sre.google/sre-book/monitoring-distributed-systems/
RED method|For services: Rate (requests/s), Errors (failed/s), Duration (latency distribution).|សម្រាប់សេវាកម្ម៖ Rate (សំណើ/វិ) Errors (បរាជ័យ/វិ) Duration (ការបែងចែក latency)។||https://grafana.com/blog/2018/08/02/the-red-method-how-to-instrument-your-services/
USE method|For resources: Utilization, Saturation, Errors (CPU, memory, disk, pools).|សម្រាប់ធនធាន៖ Utilization, Saturation, Errors (CPU, អង្គចងចាំ disk pool)។||https://www.brendangregg.com/usemethod.html
Histograms|Use histogram buckets (Prometheus http_server_requests_seconds_bucket) to compute percentiles; averages hide tails.|ប្រើ bucket histogram (Prometheus http_server_requests_seconds_bucket) ដើម្បីគណនា percentile មធ្យមភាគលាក់កន្ទុយ។||https://prometheus.io/docs/practices/histograms/
Cardinality|Label by route template (/users/{id}), method and status class, never by raw URL or user id.|ដាក់ label តាម template route (/users/{id}) method និងថ្នាក់ស្ថានភាព មិនមែនតាម URL ឬ user id ដើមទេ។||https://prometheus.io/docs/practices/naming/
`),
  ),
  sec(
    "practice",
    "Logs, traces and alerting",
    "log trace និងការជូនដំណឹង",
    table(`
Structured logs|JSON logs with timestamp, level, service, traceId, method, route, status, duration; redact tokens and PII.|log JSON ជាមួយ timestamp, level, service, traceId, method, route, status, duration លាក់ token និង PII។||
Distributed tracing|Propagate W3C traceparent; OpenTelemetry SDKs export spans to Jaeger, Tempo or a vendor. Sample, but always keep errors.|ផ្សព្វផ្សាយ W3C traceparent SDK OpenTelemetry នាំចេញ span ទៅ Jaeger, Tempo ឬអ្នកលក់ យកគំរូ ប៉ុន្តែរក្សាកំហុសជានិច្ច។|traceparent: 00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01|https://www.w3.org/TR/trace-context/
Health endpoints|Separate liveness (process is up) from readiness (dependencies ready), e.g. /actuator/health/liveness and /readiness in Spring Boot.|ញែក liveness (process ដំណើរការ) ពី readiness (dependency រួចរាល់) ឧទាហរណ៍ /actuator/health/liveness និង /readiness ក្នុង Spring Boot។||https://docs.spring.io/spring-boot/reference/actuator/endpoints.html
Alerting|Alert on symptoms (SLO burn rate, error ratio, p99) not causes; page only for user-visible impact; every alert has a runbook.|ជូនដំណឹងលើរោគសញ្ញា (SLO burn rate, error ratio, p99) មិនមែនមូលហេតុទេ ហៅតែពេលមានផលប៉ះពាល់ដែលអ្នកប្រើមើលឃើញ គ្រប់ការជូនដំណឹងមាន runbook។||https://sre.google/workbook/alerting-on-slos/
Synthetic checks|Probe critical endpoints from outside on a schedule (uptime, TLS expiry, DNS).|ស៊ើបអង្កេត endpoint សំខាន់ពីខាងក្រៅតាមកាលវិភាគ (uptime, ផុតកំណត់ TLS, DNS)។||
Audit and security events|Log auth failures, 401/403/429 spikes and admin actions to a tamper-resistant store.|កត់ត្រាការផ្ទៀងផ្ទាត់បរាជ័យ ការកើនឡើង 401/403/429 និងសកម្មភាព admin ទៅកន្លែងផ្ទុកទប់ទល់ការកែប្រែ។||https://owasp.org/API-Security/editions/2023/en/0xa9-improper-inventory-management/
Dashboards|One overview per service (RED), one per dependency, deploy markers and SLO status.|ទិដ្ឋភាពទូទៅមួយក្នុងមួយសេវាកម្ម (RED) មួយក្នុងមួយ dependency សញ្ញា deploy និងស្ថានភាព SLO។||
`),
  ),
];

export const contractSections: RefSection[] = [
  sec(
    "concepts",
    "Contract testing concepts",
    "គំនិតតេស្តកិច្ចសន្យា",
    table(`
Consumer-driven contracts|Consumers record the requests they make and the responses they need; the provider verifies it can satisfy them. Catches breaking changes before deploy.|consumer កត់ត្រាសំណើដែលពួកគេធ្វើ និងការឆ្លើយតបដែលត្រូវការ provider ផ្ទៀងផ្ទាត់ថាអាចបំពេញ។ ចាប់ការផ្លាស់ប្តូរបំបែកមុនដាក់ពង្រាយ។||https://docs.pact.io/
Provider-driven contracts|The provider publishes an OpenAPI spec and tests that responses match it (Schemathesis, Dredd, Spring Cloud Contract with provider stubs).|provider ផ្សព្វផ្សាយ spec OpenAPI និងសាកល្បងថាការឆ្លើយតបត្រូវគ្នា (Schemathesis, Dredd, Spring Cloud Contract ជាមួយ provider stub)។||https://spring.io/projects/spring-cloud-contract
Pact flow|Consumer test generates a pact JSON, publishes it to a Pact Broker, provider verification pulls it, results gate deployment (can-i-deploy).|តេស្ត consumer បង្កើត pact JSON ផ្សព្វផ្សាយទៅ Pact Broker ការផ្ទៀងផ្ទាត់ provider ទាញវា លទ្ធផលគ្រប់គ្រងការដាក់ពង្រាយ (can-i-deploy)។||https://docs.pact.io/pact_broker/can_i_deploy
Matchers|Match on type and shape (like, regex, eachLike), not exact values, so tests do not break on irrelevant data.|ផ្គូផ្គងតាមប្រភេទ និងរូបរាង (like, regex, eachLike) មិនមែនតម្លៃពិតប្រាកដ ដូច្នេះតេស្តមិនបំបែកលើទិន្នន័យមិនពាក់ព័ន្ធ។||
Provider states|Declare preconditions ("user 42 exists") so the provider can set up data for each interaction.|ប្រកាសលក្ខខណ្ឌមុន ("user 42 exists") ដើម្បីឲ្យ provider រៀបចំទិន្នន័យសម្រាប់អន្តរកម្មនីមួយៗ។||
Schema compatibility|Use openapi-diff, oasdiff or buf breaking (protobuf) in CI to detect removed fields and changed types.|ប្រើ openapi-diff, oasdiff ឬ buf breaking (protobuf) ក្នុង CI ដើម្បីរកវាលដែលបានលុប និងប្រភេទដែលផ្លាស់ប្តូរ។||https://github.com/oasdiff/oasdiff
Messaging contracts|Pact supports asynchronous messages; for events use schema registries (Avro, JSON Schema, AsyncAPI) with compatibility rules.|Pact គាំទ្រសារអសមកាល សម្រាប់ event ប្រើ schema registry (Avro, JSON Schema, AsyncAPI) ជាមួយច្បាប់ភាពឆបគ្នា។||https://www.asyncapi.com/docs
What it is not|It does not replace end-to-end tests or performance tests; it verifies message shape and basic behaviour between two parties.|វាមិនជំនួសតេស្ត end-to-end ឬតេស្តដំណើរការទេ វាផ្ទៀងផ្ទាត់រូបរាងសារ និងអាកប្បកិរិយាមូលដ្ឋានរវាងភាគីពីរ។||
Mock servers|WireMock, MockServer, Prism and Mockoon serve stubs generated from the contract so consumers can develop offline.|WireMock, MockServer, Prism និង Mockoon បម្រើ stub ដែលបង្កើតពីកិច្ចសន្យា ដើម្បីឲ្យ consumer អភិវឌ្ឍក្រៅបណ្តាញ។||https://wiremock.org/docs/
`),
  ),
];
