/* Reference data: HTTP methods, status codes, content types. */
import { sec, table, type RefSection } from "./core";

export const methodsSections: RefSection[] = [
  sec(
    "methods",
    "Methods (RFC 9110 section 9)",
    "វិធីសាស្ត្រ (RFC 9110 ផ្នែក 9)",
    table(`
GET|Safe: yes. Idempotent: yes. Cacheable: yes. Request body: no defined semantics. Transfers a representation of the target resource; the workhorse of reads.|សុវត្ថិភាព៖ បាទ/ចាស។ Idempotent៖ បាទ/ចាស។ Cacheable៖ បាទ/ចាស។ ខ្លឹមសារសំណើ៖ គ្មានអត្ថន័យកំណត់។ ទាញយក representation នៃ resource គោលដៅ ជា method សម្រាប់អាន។|GET /users/42 HTTP/1.1|rfc9110#section-9.3.1
HEAD|Safe: yes. Idempotent: yes. Cacheable: yes. Same as GET but the server sends no body; use it to read headers, size (Content-Length) or existence.|សុវត្ថិភាព៖ បាទ/ចាស។ Idempotent៖ បាទ/ចាស។ Cacheable៖ បាទ/ចាស។ ដូច GET ប៉ុន្តែម៉ាស៊ីនមេមិនផ្ញើ body ប្រើដើម្បីអាន header ទំហំ ឬមើលថាមាន resource ដែរឬទេ។|HEAD /files/report.pdf HTTP/1.1|rfc9110#section-9.3.2
POST|Safe: no. Idempotent: no. Cacheable: only with explicit freshness and a Content-Location. Processes the body according to the resource's own semantics: create, submit, run an action.|សុវត្ថិភាព៖ ទេ។ Idempotent៖ ទេ។ Cacheable៖ តែពេលមានភាពស្រស់ច្បាស់លាស់ និង Content-Location។ ដំណើរការ body តាមអត្ថន័យរបស់ resource៖ បង្កើត ដាក់ស្នើ ឬរត់សកម្មភាព។|POST /orders {"sku":"A1"}|rfc9110#section-9.3.3
PUT|Safe: no. Idempotent: yes. Cacheable: no. Replaces the whole state of the target resource with the body (or creates it at that URI). Send the complete representation.|សុវត្ថិភាព៖ ទេ។ Idempotent៖ បាទ/ចាស។ Cacheable៖ ទេ។ ជំនួសស្ថានភាពទាំងមូលនៃ resource គោលដៅដោយ body (ឬបង្កើតនៅ URI នោះ)។ ត្រូវផ្ញើ representation ពេញលេញ។|PUT /users/42 {"name":"Sok","email":"s@x.io"}|rfc9110#section-9.3.4
DELETE|Safe: no. Idempotent: yes. Cacheable: no. Removes the association between the URI and its resource. A second DELETE may return 404 and is still idempotent (same server state).|សុវត្ថិភាព៖ ទេ។ Idempotent៖ បាទ/ចាស។ Cacheable៖ ទេ។ លុបទំនាក់ទំនងរវាង URI និង resource។ DELETE ទីពីរអាចត្រឡប់ 404 ហើយនៅតែ idempotent (ស្ថានភាពម៉ាស៊ីនមេដូចគ្នា)។|DELETE /users/42 HTTP/1.1|rfc9110#section-9.3.5
CONNECT|Safe: no. Idempotent: no. Cacheable: no. Opens a tunnel through a proxy to the authority in the request target (used for HTTPS through proxies).|សុវត្ថិភាព៖ ទេ។ Idempotent៖ ទេ។ Cacheable៖ ទេ។ បើកផ្លូវ tunnel តាម proxy ទៅ authority ក្នុង request target (ប្រើសម្រាប់ HTTPS តាម proxy)។|CONNECT example.com:443 HTTP/1.1|rfc9110#section-9.3.6
OPTIONS|Safe: yes. Idempotent: yes. Cacheable: no. Asks which methods and options the target supports (Allow header); browsers use it for CORS preflight.|សុវត្ថិភាព៖ បាទ/ចាស។ Idempotent៖ បាទ/ចាស។ Cacheable៖ ទេ។ សួរថា method និងជម្រើសអ្វីខ្លះដែលគោលដៅគាំទ្រ (header Allow) កម្មវិធីរុករកប្រើវាសម្រាប់ CORS preflight។|OPTIONS /users HTTP/1.1|rfc9110#section-9.3.7
TRACE|Safe: yes. Idempotent: yes. Cacheable: no. Echoes the received request for diagnostics. Disable it on production servers (cross-site tracing risk).|សុវត្ថិភាព៖ បាទ/ចាស។ Idempotent៖ បាទ/ចាស។ Cacheable៖ ទេ។ ឆ្លុះសំណើដែលទទួលសម្រាប់ការវិនិច្ឆ័យ។ ត្រូវបិទវានៅម៉ាស៊ីនមេផលិតកម្ម (ហានិភ័យ cross-site tracing)។|TRACE / HTTP/1.1|rfc9110#section-9.3.8
PATCH|Safe: no. Idempotent: not guaranteed (depends on the patch format). Cacheable: only with explicit freshness. Applies a partial modification; defined in RFC 5789. Formats: JSON Merge Patch (RFC 7396), JSON Patch (RFC 6902).|សុវត្ថិភាព៖ ទេ។ Idempotent៖ មិនធានា (អាស្រ័យលើទម្រង់ patch)។ Cacheable៖ តែពេលមានភាពស្រស់ច្បាស់លាស់។ អនុវត្តការកែប្រែមួយផ្នែក កំណត់ក្នុង RFC 5789។ ទម្រង់៖ JSON Merge Patch (RFC 7396) JSON Patch (RFC 6902)។|PATCH /users/42 {"email":"new@x.io"}|rfc5789
`),
  ),
  sec(
    "matrix",
    "Safe / idempotent / cacheable matrix",
    "តារាង safe / idempotent / cacheable",
    table(`
Safe methods|GET, HEAD, OPTIONS, TRACE. Safe means read-only semantics: the client does not request or expect a state change. Crawlers and prefetchers may call them freely.|GET, HEAD, OPTIONS, TRACE។ Safe មានន័យថាអត្ថន័យអានតែប៉ុណ្ណោះ៖ client មិនស្នើ ឬរំពឹងការផ្លាស់ប្តូរស្ថានភាព។ crawler អាចហៅវាដោយសេរី។||rfc9110#section-9.2.1
Idempotent methods|GET, HEAD, OPTIONS, TRACE, PUT, DELETE. Repeating the request has the same intended effect on the server as sending it once, so clients and proxies may retry automatically after a connection failure.|GET, HEAD, OPTIONS, TRACE, PUT, DELETE។ ការធ្វើសំណើម្តងទៀតមានឥទ្ធិពលដែលចង់បានលើម៉ាស៊ីនមេដូចផ្ញើម្តង ដូច្នេះ client និង proxy អាចសាកល្បងឡើងវិញដោយស្វ័យប្រវត្តិពេលការតភ្ជាប់បរាជ័យ។||rfc9110#section-9.2.2
Cacheable methods|GET, HEAD and (with explicit freshness information) POST. Only responses to these methods can be stored by shared and private caches (RFC 9111).|GET, HEAD និង (ពេលមានព័ត៌មានភាពស្រស់ច្បាស់លាស់) POST។ មានតែការឆ្លើយតបចំពោះ method ទាំងនេះទេដែល cache អាចរក្សាទុក (RFC 9111)។||rfc9111#section-3
Non-idempotent: POST and PATCH|Retrying POST can create duplicates. Add an Idempotency-Key (see the API Idempotency Reference) before retrying payments or orders.|ការសាកល្បង POST ឡើងវិញអាចបង្កើតស្ទួន។ បន្ថែម Idempotency-Key (មើលឯកសារយោង API Idempotency) មុនសាកល្បងការទូទាត់ ឬការបញ្ជាទិញឡើងវិញ។||
Method names are case-sensitive|Methods are tokens and must be upper-case in practice: "get" is not "GET". Unknown methods should get 501 Not Implemented, known-but-disallowed ones 405 with an Allow header.|ឈ្មោះ method ប្រកាន់អក្សរតូចធំ៖ "get" មិនមែន "GET" ទេ។ method មិនស្គាល់ត្រូវទទួល 501 method ដែលស្គាល់តែមិនអនុញ្ញាតត្រូវទទួល 405 ជាមួយ header Allow។||rfc9110#section-9.1
`),
  ),
  sec(
    "usage",
    "Choosing a method",
    "ការជ្រើសរើស method",
    table(`
Read a resource or list|Use GET. Never put side effects behind GET: prefetchers, link scanners and caches will trigger them.|ប្រើ GET។ កុំដាក់ផលរំខាននៅក្រោយ GET៖ prefetcher និង cache នឹងបង្កឲ្យវាដំណើរការ។|GET /orders?status=paid|
Create with a server-chosen id|Use POST to the collection; answer 201 Created with a Location header.|ប្រើ POST ទៅ collection ហើយឆ្លើយ 201 Created ជាមួយ header Location។|POST /orders|
Create or replace at a client-chosen URI|Use PUT; answer 201 when created, 200 or 204 when replaced.|ប្រើ PUT ឆ្លើយ 201 ពេលបង្កើត 200 ឬ 204 ពេលជំនួស។|PUT /files/report.txt|
Partial update|Use PATCH with a documented patch media type (application/merge-patch+json or application/json-patch+json).|ប្រើ PATCH ជាមួយ media type patch ដែលបានកំណត់ (application/merge-patch+json ឬ application/json-patch+json)។|PATCH /users/42|
Actions that are not CRUD|Model as a sub-resource with POST (POST /orders/42/cancel) or a state field; avoid tunnelling everything through one POST endpoint.|ធ្វើជា sub-resource ជាមួយ POST (POST /orders/42/cancel) ឬវាល state ជៀសវាងបញ្ជូនអ្វីៗទាំងអស់តាម POST endpoint តែមួយ។|POST /orders/42/cancel|
Method override headers|Some proxies block PUT/PATCH/DELETE; X-HTTP-Method-Override is a non-standard workaround. Prefer fixing the proxy.|proxy ខ្លះរារាំង PUT/PATCH/DELETE៖ X-HTTP-Method-Override ជាវិធីជៀសវាងមិនមែនស្តង់ដារ។ គួរកែ proxy ជាជាង។||
`),
  ),
];

type Code = [code: number, reason: string, en: string, kh: string];

const codes = (list: Code[], rfc: string): ReturnType<typeof table> =>
  list.map(([code, reason, en, kh]) => ({
    term: `${code} ${reason}`,
    en,
    kh,
    example: `HTTP/1.1 ${code} ${reason}`,
    link: rfc.startsWith("http") ? rfc : `https://www.rfc-editor.org/rfc/${rfc}`,
  }));

export const statusSections: RefSection[] = [
  sec(
    "1xx",
    "1xx Informational",
    "1xx ព័ត៌មាន",
    codes(
      [
        [
          100,
          "Continue",
          "The initial part of the request was received; the client should continue (used with Expect: 100-continue before a large body).",
          "បានទទួលផ្នែកដំបូងនៃសំណើ ហើយ client គួរបន្ត (ប្រើជាមួយ Expect: 100-continue មុនផ្ញើ body ធំ)។",
        ],
        [
          101,
          "Switching Protocols",
          "The server agrees to switch protocols named in Upgrade, for example to WebSocket.",
          "ម៉ាស៊ីនមេយល់ព្រមប្តូរពិធីការដែលបានបញ្ជាក់ក្នុង Upgrade ឧទាហរណ៍ទៅ WebSocket។",
        ],
        [
          102,
          "Processing",
          "WebDAV (RFC 2518): the server is still working on the request; avoids client timeouts. Deprecated.",
          "WebDAV (RFC 2518)៖ ម៉ាស៊ីនមេនៅតែកំពុងដំណើរការសំណើ ជៀសវាង timeout របស់ client។ ត្រូវបានបោះបង់ចោល។",
        ],
        [
          103,
          "Early Hints",
          "Lets the server send Link headers (preload, preconnect) before the final response so the browser can start fetching sub-resources (RFC 8297).",
          "អនុញ្ញាតឲ្យម៉ាស៊ីនមេផ្ញើ header Link (preload, preconnect) មុនការឆ្លើយតបចុងក្រោយ ដើម្បីឲ្យកម្មវិធីរុករកចាប់ផ្តើមទាញ sub-resource (RFC 8297)។",
        ],
      ],
      "rfc9110#section-15.2",
    ),
  ),
  sec(
    "2xx",
    "2xx Successful",
    "2xx ជោគជ័យ",
    codes(
      [
        [
          200,
          "OK",
          "The request succeeded; the meaning depends on the method (GET: representation, POST: result of the action). The default success code.",
          "សំណើបានជោគជ័យ អត្ថន័យអាស្រ័យលើ method (GET៖ representation, POST៖ លទ្ធផលសកម្មភាព)។ កូដជោគជ័យលំនាំដើម។",
        ],
        [
          201,
          "Created",
          "A new resource was created; send its URI in Location. Typical answer to POST and to PUT that creates.",
          "បានបង្កើត resource ថ្មី ផ្ញើ URI របស់វាក្នុង Location។ ចម្លើយធម្មតាចំពោះ POST និង PUT ដែលបង្កើត។",
        ],
        [
          202,
          "Accepted",
          "Accepted for asynchronous processing, not completed. Return a status URL or job id the client can poll.",
          "ទទួលយកសម្រាប់ដំណើរការអសមកាល មិនទាន់ចប់ទេ។ ត្រឡប់ status URL ឬ job id ដែល client អាច poll។",
        ],
        [
          203,
          "Non-Authoritative Information",
          "The 2xx payload was modified by a transforming proxy and may differ from the origin.",
          "payload 2xx ត្រូវបាន proxy បម្លែងកែប្រែ ហើយអាចខុសពី origin។",
        ],
        [
          204,
          "No Content",
          "Success with no body: typical for DELETE and for PUT/PATCH when you do not return the entity. Never send a body.",
          "ជោគជ័យដោយគ្មាន body៖ ធម្មតាសម្រាប់ DELETE និង PUT/PATCH ពេលមិនត្រឡប់ entity។ កុំផ្ញើ body។",
        ],
        [
          205,
          "Reset Content",
          "Success; the client should reset the view that sent the request (clear a form). Rarely used.",
          "ជោគជ័យ client គួរកំណត់ទិដ្ឋភាពដែលផ្ញើសំណើឡើងវិញ (សម្អាតទម្រង់)។ កម្រប្រើ។",
        ],
        [
          206,
          "Partial Content",
          "Reply to a Range request: only the requested byte range(s) are returned with Content-Range.",
          "ចម្លើយចំពោះសំណើ Range៖ ត្រឡប់តែជួរបៃដែលបានស្នើជាមួយ Content-Range។",
        ],
        [
          207,
          "Multi-Status",
          "WebDAV (RFC 4918): an XML body carries separate status codes for several sub-operations.",
          "WebDAV (RFC 4918)៖ body XML មានកូដស្ថានភាពដាច់ដោយឡែកសម្រាប់ប្រតិបត្តិការរងច្រើន។",
        ],
        [
          208,
          "Already Reported",
          "WebDAV (RFC 5842): members of a binding were already listed earlier in the response.",
          "WebDAV (RFC 5842)៖ សមាជិកនៃ binding ត្រូវបានរាយរួចហើយក្នុងការឆ្លើយតប។",
        ],
        [
          226,
          "IM Used",
          "Delta encoding (RFC 3229): the response is the result of instance manipulations applied to the current instance.",
          "Delta encoding (RFC 3229)៖ ការឆ្លើយតបគឺជាលទ្ធផលនៃការកែប្រែ instance ដែលអនុវត្តលើ instance បច្ចុប្បន្ន។",
        ],
      ],
      "rfc9110#section-15.3",
    ),
  ),
  sec(
    "3xx",
    "3xx Redirection",
    "3xx ការបញ្ជូនបន្ត",
    codes(
      [
        [
          300,
          "Multiple Choices",
          "Several representations exist; the client or user must choose (list them in the body or Link).",
          "មាន representation ច្រើន client ឬអ្នកប្រើត្រូវជ្រើស (រាយក្នុង body ឬ Link)។",
        ],
        [
          301,
          "Moved Permanently",
          "The resource has a new permanent URI in Location; caches may keep it. Clients may change POST to GET; use 308 to keep the method.",
          "resource មាន URI អចិន្ត្រៃយ៍ថ្មីក្នុង Location cache អាចរក្សាទុក។ client អាចប្តូរ POST ទៅ GET ប្រើ 308 ដើម្បីរក្សា method។",
        ],
        [
          302,
          "Found",
          "Temporary redirect to Location. Historically clients change POST to GET; use 307 to keep the method.",
          "ការបញ្ជូនបន្តបណ្តោះអាសន្នទៅ Location។ ជាប្រវត្តិ client ប្តូរ POST ទៅ GET ប្រើ 307 ដើម្បីរក្សា method។",
        ],
        [
          303,
          "See Other",
          "Redirect to a different resource retrieved with GET; the standard answer after a POST (Post/Redirect/Get).",
          "បញ្ជូនបន្តទៅ resource ផ្សេងដែលទាញយកដោយ GET៖ ចម្លើយស្តង់ដារបន្ទាប់ពី POST (Post/Redirect/Get)។",
        ],
        [
          304,
          "Not Modified",
          "Reply to a conditional GET/HEAD (If-None-Match, If-Modified-Since): the cached copy is still valid; no body.",
          "ចម្លើយចំពោះ GET/HEAD មានលក្ខខណ្ឌ (If-None-Match, If-Modified-Since)៖ ច្បាប់ចម្លងក្នុង cache នៅមានសុពលភាព គ្មាន body។",
        ],
        [
          305,
          "Use Proxy",
          "Deprecated (RFC 7231): must be accessed through the proxy in Location. Do not use.",
          "ត្រូវបានបោះបង់ចោល (RFC 7231)៖ ត្រូវចូលតាម proxy ក្នុង Location។ កុំប្រើ។",
        ],
        [306, "(Unused)", "Reserved; was Switch Proxy in a draft. Never send it.", "រក្សាទុក ធ្លាប់ជា Switch Proxy ក្នុងសេចក្តីព្រាង។ កុំផ្ញើ។"],
        [
          307,
          "Temporary Redirect",
          "Temporary redirect that preserves the method and body (POST stays POST).",
          "ការបញ្ជូនបន្តបណ្តោះអាសន្នដែលរក្សា method និង body (POST នៅតែជា POST)។",
        ],
        [
          308,
          "Permanent Redirect",
          "Permanent redirect that preserves the method and body; the safe replacement for 301 on APIs.",
          "ការបញ្ជូនបន្តអចិន្ត្រៃយ៍ដែលរក្សា method និង body៖ ជំនួសសុវត្ថិភាពសម្រាប់ 301 លើ API។",
        ],
      ],
      "rfc9110#section-15.4",
    ),
  ),
  sec(
    "4xx",
    "4xx Client Error",
    "4xx កំហុស client",
    codes(
      [
        [
          400,
          "Bad Request",
          "Malformed syntax, invalid framing or failed validation that the server cannot process. Return a Problem Details body (RFC 9457) naming the faulty fields.",
          "វាក្យសម្ពន្ធខុស framing មិនត្រឹមត្រូវ ឬ validation បរាជ័យដែលម៉ាស៊ីនមេមិនអាចដំណើរការ។ ត្រឡប់ body Problem Details (RFC 9457) ដែលបញ្ជាក់វាលខុស។",
        ],
        [
          401,
          "Unauthorized",
          "Missing or invalid credentials; must include WWW-Authenticate. Means unauthenticated, despite the name.",
          "គ្មាន ឬព័ត៌មានសម្គាល់មិនត្រឹមត្រូវ ត្រូវមាន WWW-Authenticate។ មានន័យថា unauthenticated ទោះឈ្មោះបែបនេះ។",
        ],
        [
          402,
          "Payment Required",
          "Reserved for future use; some APIs use it for exhausted quota or billing problems.",
          "រក្សាទុកសម្រាប់ប្រើនាពេលអនាគត API ខ្លះប្រើសម្រាប់ quota អស់ ឬបញ្ហាវិក្កយបត្រ។",
        ],
        [
          403,
          "Forbidden",
          "Authenticated (or not) but not allowed to do this. Re-authenticating will not help. May be used instead of 404 to hide existence.",
          "បានផ្ទៀងផ្ទាត់ (ឬមិនបាន) តែមិនត្រូវបានអនុញ្ញាតឲ្យធ្វើបែបនេះ។ ការផ្ទៀងផ្ទាត់ឡើងវិញមិនជួយទេ។ អាចប្រើជំនួស 404 ដើម្បីលាក់អត្ថិភាព។",
        ],
        [
          404,
          "Not Found",
          "No current representation for the target URI; may be temporary or permanent (410 says permanent).",
          "គ្មាន representation បច្ចុប្បន្នសម្រាប់ URI គោលដៅ អាចបណ្តោះអាសន្ន ឬអចិន្ត្រៃយ៍ (410 ប្រាប់ថាអចិន្ត្រៃយ៍)។",
        ],
        [
          405,
          "Method Not Allowed",
          "The method is known but not supported for this resource; the Allow header must list the allowed methods.",
          "method ត្រូវបានស្គាល់ប៉ុន្តែមិនគាំទ្រសម្រាប់ resource នេះ header Allow ត្រូវរាយ method ដែលអនុញ្ញាត។",
        ],
        [
          406,
          "Not Acceptable",
          "No representation matches the Accept, Accept-Language or Accept-Encoding preferences (content negotiation failed).",
          "គ្មាន representation ត្រូវនឹងចំណូលចិត្ត Accept, Accept-Language ឬ Accept-Encoding (content negotiation បរាជ័យ)។",
        ],
        [
          407,
          "Proxy Authentication Required",
          "Like 401 but the client must authenticate with the proxy (Proxy-Authenticate).",
          "ដូច 401 ប៉ុន្តែ client ត្រូវផ្ទៀងផ្ទាត់ជាមួយ proxy (Proxy-Authenticate)។",
        ],
        [
          408,
          "Request Timeout",
          "The server gave up waiting for the complete request on an idle connection; the client may retry.",
          "ម៉ាស៊ីនមេឈប់រង់ចាំសំណើពេញលេញលើការតភ្ជាប់ទំនេរ client អាចសាកល្បងឡើងវិញ។",
        ],
        [
          409,
          "Conflict",
          "The request conflicts with the current state (duplicate unique value, edit conflict, wrong state transition). Explain how to resolve it.",
          "សំណើប៉ះទង្គិចនឹងស្ថានភាពបច្ចុប្បន្ន (តម្លៃ unique ស្ទួន ការកែប្រែប៉ះទង្គិច ការផ្លាស់ប្តូរស្ថានភាពខុស)។ ពន្យល់វិធីដោះស្រាយ។",
        ],
        [
          410,
          "Gone",
          "The resource was deliberately removed and will not come back; stronger than 404 (SEO and cache clean-up).",
          "resource ត្រូវបានលុបដោយចេតនា ហើយនឹងមិនត្រលប់មកវិញ៖ ខ្លាំងជាង 404 (សម្អាត SEO និង cache)។",
        ],
        [
          411,
          "Length Required",
          "The server requires a Content-Length header on this request.",
          "ម៉ាស៊ីនមេតម្រូវ header Content-Length លើសំណើនេះ។",
        ],
        [
          412,
          "Precondition Failed",
          "A conditional header (If-Match, If-Unmodified-Since) evaluated false; used for optimistic locking with ETag.",
          "header លក្ខខណ្ឌ (If-Match, If-Unmodified-Since) វាយតម្លៃមិនពិត៖ ប្រើសម្រាប់ optimistic locking ជាមួយ ETag។",
        ],
        [
          413,
          "Content Too Large",
          "The body exceeds what the server will process (formerly Payload Too Large). May send Retry-After.",
          "body លើសពីអ្វីដែលម៉ាស៊ីនមេនឹងដំណើរការ (មុនឈ្មោះ Payload Too Large)។ អាចផ្ញើ Retry-After។",
        ],
        [
          414,
          "URI Too Long",
          "The request target is longer than the server accepts; move the data into a POST body.",
          "request target វែងជាងអ្វីដែលម៉ាស៊ីនមេទទួល ផ្លាស់ទិន្នន័យទៅ body POST។",
        ],
        [
          415,
          "Unsupported Media Type",
          "The Content-Type or Content-Encoding of the body is not supported; list supported types in Accept-Post / Accept-Patch.",
          "Content-Type ឬ Content-Encoding នៃ body មិនត្រូវបានគាំទ្រ រាយប្រភេទដែលគាំទ្រក្នុង Accept-Post / Accept-Patch។",
        ],
        [
          416,
          "Range Not Satisfiable",
          "None of the requested ranges overlaps the resource; include Content-Range: bytes */length.",
          "គ្មានជួរដែលបានស្នើត្រួតនឹង resource ទេ រួមបញ្ចូល Content-Range: bytes */length។",
        ],
        [
          417,
          "Expectation Failed",
          "The Expect header (other than 100-continue) cannot be met.",
          "មិនអាចបំពេញ header Expect (ក្រៅពី 100-continue) បានទេ។",
        ],
        [
          418,
          "I'm a teapot",
          "Joke code from RFC 2324 (HTCPCP); RFC 9110 reserves it. Sometimes used by servers to mark blocked bots; do not use for real errors.",
          "កូដកំប្លែងពី RFC 2324 (HTCPCP) RFC 9110 រក្សាទុកវា។ ម៉ាស៊ីនមេខ្លះប្រើសម្គាល់ bot ដែលត្រូវបានរារាំង កុំប្រើសម្រាប់កំហុសពិត។",
        ],
        [
          421,
          "Misdirected Request",
          "The request was sent to a server that cannot produce a response for this authority (HTTP/2 connection reuse with the wrong host).",
          "សំណើត្រូវបានផ្ញើទៅម៉ាស៊ីនមេដែលមិនអាចផលិតការឆ្លើយតបសម្រាប់ authority នេះ (ប្រើការតភ្ជាប់ HTTP/2 ឡើងវិញជាមួយ host ខុស)។",
        ],
        [
          422,
          "Unprocessable Content",
          "Syntax is valid but the content is semantically wrong (validation errors). Popular alternative to 400 for field validation.",
          "វាក្យសម្ពន្ធត្រឹមត្រូវប៉ុន្តែខ្លឹមសារខុសតាមន័យ (កំហុស validation)។ ជម្រើសពេញនិយមជំនួស 400 សម្រាប់ validation វាល។",
        ],
        [423, "Locked", "WebDAV: the resource is locked.", "WebDAV៖ resource ត្រូវបានចាក់សោ។"],
        [
          424,
          "Failed Dependency",
          "WebDAV: the request failed because a previous request it depended on failed.",
          "WebDAV៖ សំណើបរាជ័យដោយសារសំណើមុនដែលវាពឹងផ្អែកបរាជ័យ។",
        ],
        [
          425,
          "Too Early",
          "The server will not risk processing a request that might be replayed (TLS 1.3 early data, RFC 8470).",
          "ម៉ាស៊ីនមេមិនប្រថុយដំណើរការសំណើដែលអាចត្រូវបាន replay (TLS 1.3 early data, RFC 8470)។",
        ],
        [
          426,
          "Upgrade Required",
          "The client must switch to another protocol listed in Upgrade (for example TLS or HTTP/2).",
          "client ត្រូវប្តូរទៅពិធីការផ្សេងដែលរាយក្នុង Upgrade (ឧទាហរណ៍ TLS ឬ HTTP/2)។",
        ],
        [
          428,
          "Precondition Required",
          "The server requires a conditional request (If-Match) to prevent lost updates (RFC 6585).",
          "ម៉ាស៊ីនមេតម្រូវសំណើមានលក្ខខណ្ឌ (If-Match) ដើម្បីការពារការបាត់បង់ការធ្វើបច្ចុប្បន្នភាព (RFC 6585)។",
        ],
        [
          429,
          "Too Many Requests",
          "Rate limit exceeded; send Retry-After (RFC 6585). Clients should back off.",
          "លើសកម្រិតកំណត់អត្រា ផ្ញើ Retry-After (RFC 6585)។ client គួរថយក្រោយ។",
        ],
        [
          431,
          "Request Header Fields Too Large",
          "A single header or all headers together are too large (RFC 6585).",
          "header មួយ ឬ header ទាំងអស់រួមគ្នាធំពេក (RFC 6585)។",
        ],
        [
          451,
          "Unavailable For Legal Reasons",
          "Access denied for legal reasons such as a court order or censorship (RFC 7725); reference 451 to Fahrenheit 451.",
          "ការចូលត្រូវបានបដិសេធដោយហេតុផលផ្លូវច្បាប់ដូចដីកាតុលាការ ឬការត្រួតពិនិត្យ (RFC 7725)។",
        ],
      ],
      "rfc9110#section-15.5",
    ),
  ),
  sec(
    "5xx",
    "5xx Server Error",
    "5xx កំហុសម៉ាស៊ីនមេ",
    codes(
      [
        [
          500,
          "Internal Server Error",
          "Unexpected condition: an unhandled exception or bug. Never leak stack traces to the client; log a correlation id.",
          "ស្ថានភាពមិនរំពឹងទុក៖ exception ដែលមិនបានដោះស្រាយ ឬ bug។ កុំលេច stack trace ទៅ client កត់ត្រា correlation id។",
        ],
        [
          501,
          "Not Implemented",
          "The server does not support the functionality (unknown method); cacheable by default.",
          "ម៉ាស៊ីនមេមិនគាំទ្រមុខងារ (method មិនស្គាល់)៖ cacheable តាមលំនាំដើម។",
        ],
        [
          502,
          "Bad Gateway",
          "A gateway or proxy received an invalid response from the upstream server.",
          "gateway ឬ proxy ទទួលបានការឆ្លើយតបមិនត្រឹមត្រូវពីម៉ាស៊ីនមេ upstream។",
        ],
        [
          503,
          "Service Unavailable",
          "Temporarily overloaded or down for maintenance; send Retry-After. Safe to retry with backoff.",
          "ផ្ទុកលើសបណ្តោះអាសន្ន ឬបិទសម្រាប់ថែទាំ ផ្ញើ Retry-After។ សុវត្ថិភាពក្នុងការសាកល្បងឡើងវិញជាមួយ backoff។",
        ],
        [
          504,
          "Gateway Timeout",
          "A gateway or proxy did not get a timely response from the upstream server.",
          "gateway ឬ proxy មិនទទួលបានការឆ្លើយតបទាន់ពេលពីម៉ាស៊ីនមេ upstream។",
        ],
        [
          505,
          "HTTP Version Not Supported",
          "The server refuses the HTTP protocol version used in the request.",
          "ម៉ាស៊ីនមេបដិសេធកំណែពិធីការ HTTP ដែលប្រើក្នុងសំណើ។",
        ],
        [
          506,
          "Variant Also Negotiates",
          "Transparent content negotiation configuration error (RFC 2295).",
          "កំហុសកំណត់រចនាសម្ព័ន្ធ transparent content negotiation (RFC 2295)។",
        ],
        [
          507,
          "Insufficient Storage",
          "WebDAV: the server cannot store the representation needed to complete the request.",
          "WebDAV៖ ម៉ាស៊ីនមេមិនអាចរក្សាទុក representation ដែលត្រូវការដើម្បីបញ្ចប់សំណើ។",
        ],
        [
          508,
          "Loop Detected",
          "WebDAV: an infinite loop was detected while processing the request.",
          "WebDAV៖ រកឃើញរង្វិលជុំគ្មានទីបញ្ចប់ពេលដំណើរការសំណើ។",
        ],
        [
          510,
          "Not Extended",
          "Obsolete (RFC 2774): further extensions to the request are required.",
          "ហួសសម័យ (RFC 2774)៖ ត្រូវការផ្នែកបន្ថែមទៀតចំពោះសំណើ។",
        ],
        [
          511,
          "Network Authentication Required",
          "The client must authenticate to gain network access, for example a captive portal (RFC 6585).",
          "client ត្រូវផ្ទៀងផ្ទាត់ដើម្បីចូលបណ្តាញ ឧទាហរណ៍ captive portal (RFC 6585)។",
        ],
      ],
      "rfc9110#section-15.6",
    ),
  ),
  sec(
    "unofficial",
    "Non-standard codes seen in the wild",
    "កូដមិនមែនស្តង់ដារដែលឃើញក្នុងការពិត",
    table(`
499 Client Closed Request|Nginx logs 499 when the client closed the connection before the server answered. It is never sent on the wire.|Nginx កត់ត្រា 499 ពេល client បិទការតភ្ជាប់មុនម៉ាស៊ីនមេឆ្លើយ។ វាមិនត្រូវបានផ្ញើលើខ្សែទេ។|499|https://nginx.org/en/docs/http/ngx_http_log_module.html
520 Web Server Returned an Unknown Error|Cloudflare: the origin returned an empty, unknown or unexpected response.|Cloudflare៖ origin ត្រឡប់ការឆ្លើយតបទទេ មិនស្គាល់ ឬមិនរំពឹងទុក។|520|https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/
522 Connection Timed Out|Cloudflare: the TCP connection to the origin timed out.|Cloudflare៖ ការតភ្ជាប់ TCP ទៅ origin អស់ពេល។|522|https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/
`),
  ),
];

export const contentTypeSections: RefSection[] = [
  sec(
    "structured",
    "Structured data and APIs",
    "ទិន្នន័យមានរចនាសម្ព័ន្ធ និង API",
    table(`
application/json|JSON (RFC 8259). The default API media type; UTF-8 only, no charset parameter needed.|JSON (RFC 8259)។ media type API លំនាំដើម UTF-8 តែមួយ មិនចាំបាច់មានប៉ារ៉ាម៉ែត្រ charset។|Content-Type: application/json|rfc8259
application/problem+json|Problem Details for HTTP APIs (RFC 9457): type, title, status, detail, instance.|Problem Details សម្រាប់ HTTP API (RFC 9457)៖ type, title, status, detail, instance។|Content-Type: application/problem+json|rfc9457
application/problem+xml|XML flavour of Problem Details (RFC 9457).|ទម្រង់ XML នៃ Problem Details (RFC 9457)។|Content-Type: application/problem+xml|rfc9457
application/merge-patch+json|JSON Merge Patch (RFC 7396): send only changed members, null deletes.|JSON Merge Patch (RFC 7396)៖ ផ្ញើតែសមាជិកដែលបានផ្លាស់ប្តូរ null សម្រាប់លុប។|PATCH with {"nick":null}|rfc7396
application/json-patch+json|JSON Patch (RFC 6902): array of add/remove/replace/move/copy/test operations.|JSON Patch (RFC 6902)៖ អារេនៃប្រតិបត្តិការ add/remove/replace/move/copy/test។|[{"op":"replace","path":"/a","value":1}]|rfc6902
application/ld+json|JSON-LD linked data; schema.org structured data in web pages.|ទិន្នន័យ JSON-LD ភ្ជាប់គ្នា ទិន្នន័យមានរចនាសម្ព័ន្ធ schema.org ក្នុងទំព័រវេបសាយ។|application/ld+json; profile="..."|https://www.w3.org/TR/json-ld11/
application/hal+json|HAL hypermedia: _links and _embedded.|hypermedia HAL៖ _links និង _embedded។|{"_links":{"self":{"href":"/o/1"}}}|https://datatracker.ietf.org/doc/html/draft-kelly-json-hal
application/vnd.api+json|JSON:API (jsonapi.org) with required top-level data/errors/meta.|JSON:API (jsonapi.org) ដែលតម្រូវឲ្យមាន data/errors/meta កម្រិតកំពូល។|Content-Type: application/vnd.api+json|https://jsonapi.org/format/
application/x-ndjson|Newline-delimited JSON: one JSON value per line, ideal for streaming and logs. Also seen as application/jsonl.|JSON កំណត់ដោយបន្ទាត់ថ្មី៖ តម្លៃ JSON មួយក្នុងមួយបន្ទាត់ ល្អសម្រាប់ streaming និង log។ ក៏ឃើញជា application/jsonl។|{"a":1}\\n{"a":2}\\n|https://github.com/ndjson/ndjson-spec
application/xml|XML (RFC 7303). text/xml is allowed but charset handling differs, prefer application/xml.|XML (RFC 7303)។ text/xml ត្រូវបានអនុញ្ញាតតែការគ្រប់គ្រង charset ខុស ប្រើ application/xml ជាជាង។|Content-Type: application/xml; charset=utf-8|rfc7303
application/soap+xml|SOAP 1.2 envelope (action goes in the Content-Type parameter).|envelope SOAP 1.2 (action ស្ថិតក្នុងប៉ារ៉ាម៉ែត្រ Content-Type)។|application/soap+xml; action="urn:Get"|rfc3902
application/yaml|YAML media type (RFC 9512); older apps use application/x-yaml or text/yaml.|media type YAML (RFC 9512)៖ កម្មវិធីចាស់ប្រើ application/x-yaml ឬ text/yaml។|Content-Type: application/yaml|rfc9512
application/graphql-response+json|GraphQL over HTTP response type; request is application/json.|ប្រភេទការឆ្លើយតប GraphQL over HTTP សំណើគឺ application/json។|Content-Type: application/graphql-response+json|https://graphql.github.io/graphql-over-http/
application/grpc|gRPC over HTTP/2; also application/grpc+proto and application/grpc-web for browsers.|gRPC លើ HTTP/2 ក៏មាន application/grpc+proto និង application/grpc-web សម្រាប់កម្មវិធីរុករក។|Content-Type: application/grpc|https://github.com/grpc/grpc/blob/master/doc/PROTOCOL-HTTP2.md
application/protobuf|Protocol Buffers binary payload (application/x-protobuf is also common).|payload ប្រព័ន្ធគោលពីរ Protocol Buffers (application/x-protobuf ក៏ទូទៅ)។|Content-Type: application/x-protobuf|
application/cbor|Concise Binary Object Representation (RFC 8949).|Concise Binary Object Representation (RFC 8949)។|Content-Type: application/cbor|rfc8949
application/jwt|A JSON Web Token (RFC 7519).|JSON Web Token (RFC 7519)។|Content-Type: application/jwt|rfc7519
`),
  ),
  sec(
    "forms",
    "Forms and uploads",
    "ទម្រង់ និងការផ្ទុកឡើង",
    table(`
application/x-www-form-urlencoded|HTML form default: key=value pairs joined by &, percent-encoded, space as +. Cannot carry files.|លំនាំដើមនៃទម្រង់ HTML៖ គូ key=value ភ្ជាប់ដោយ & percent-encode ចន្លោះជា +។ មិនអាចដឹកឯកសារបាន។|a=1&b=x%20y|https://url.spec.whatwg.org/#application/x-www-form-urlencoded
multipart/form-data|Parts separated by a boundary, each with Content-Disposition: form-data; name="..."; filename="..."; used for file uploads (RFC 7578).|ផ្នែកដែលបំបែកដោយ boundary នីមួយៗមាន Content-Disposition: form-data; name="..."; filename="..."; ប្រើសម្រាប់ផ្ទុកឯកសារឡើង (RFC 7578)។|multipart/form-data; boundary=----X|rfc7578
multipart/mixed|Independent body parts of different types in one message (RFC 2046); used by batch endpoints.|ផ្នែក body ឯករាជ្យនៃប្រភេទផ្សេងៗក្នុងសារតែមួយ (RFC 2046) ប្រើដោយ batch endpoint។|multipart/mixed; boundary=b|rfc2046
multipart/byteranges|Response body of a 206 with several ranges (RFC 9110).|body ឆ្លើយតបនៃ 206 ដែលមានជួរច្រើន (RFC 9110)។|multipart/byteranges; boundary=THIS|rfc9110#section-14.6
application/octet-stream|Arbitrary binary data; browsers download rather than display. Default when the type is unknown.|ទិន្នន័យគោលពីរតាមអំពើចិត្ត កម្មវិធីរុករកទាញយកជាជាងបង្ហាញ។ លំនាំដើមពេលមិនស្គាល់ប្រភេទ។|Content-Type: application/octet-stream|
`),
  ),
  sec(
    "text",
    "Text and documents",
    "អត្ថបទ និងឯកសារ",
    table(`
text/plain|Plain text; add charset=utf-8 explicitly.|អត្ថបទធម្មតា បន្ថែម charset=utf-8 ឲ្យច្បាស់។|text/plain; charset=utf-8|rfc2046
text/html|HTML documents; pair with X-Content-Type-Options: nosniff.|ឯកសារ HTML ប្រើជាមួយ X-Content-Type-Options: nosniff។|text/html; charset=utf-8|mdn:Web/HTTP/Basics_of_HTTP/MIME_types
text/css|Style sheets; browsers refuse a CSS file served with the wrong type in strict mode.|ស្ទីល ក្នុងរបៀបតឹងរឹង កម្មវិធីរុករកបដិសេធឯកសារ CSS ដែលបម្រើជាមួយប្រភេទខុស។|text/css|
text/javascript|JavaScript (RFC 9239); application/javascript is obsolete.|JavaScript (RFC 9239)៖ application/javascript ហួសសម័យ។|text/javascript|rfc9239
text/csv|Comma-separated values (RFC 4180); the header=present or header=absent parameter is optional.|តម្លៃដែលបំបែកដោយក្បៀស (RFC 4180)។|text/csv; charset=utf-8|rfc4180
text/markdown|Markdown (RFC 7763).|Markdown (RFC 7763)។|text/markdown; charset=utf-8|rfc7763
text/event-stream|Server-Sent Events stream.|ស្ទ្រីម Server-Sent Events។|Content-Type: text/event-stream|https://html.spec.whatwg.org/multipage/server-sent-events.html
application/pdf|PDF documents (RFC 8118).|ឯកសារ PDF (RFC 8118)។|Content-Type: application/pdf|rfc8118
application/zip|ZIP archives; also application/gzip for gzip (RFC 6713).|ឯកសារបង្រួម ZIP ក៏មាន application/gzip សម្រាប់ gzip (RFC 6713)។|Content-Type: application/zip|rfc6713
`),
  ),
  sec(
    "media",
    "Images, audio and video",
    "រូបភាព សំឡេង និងវីដេអូ",
    table(`
image/png|PNG raster images, lossless.|រូបភាព raster PNG គ្មានការបាត់បង់។|image/png|
image/jpeg|JPEG photographs (not image/jpg, which is wrong).|រូបថត JPEG (មិនមែន image/jpg ដែលខុសទេ)។|image/jpeg|
image/webp|WebP, lossy and lossless.|WebP ទាំងមានការបាត់បង់ និងគ្មានការបាត់បង់។|image/webp|
image/svg+xml|SVG vector images; sanitise before serving user uploads (script execution).|រូបភាព vector SVG ត្រូវសម្អាតមុនបម្រើការផ្ទុកឡើងរបស់អ្នកប្រើ (ការប្រតិបត្តិ script)។|image/svg+xml|
audio/mpeg|MP3 audio.|សំឡេង MP3។|audio/mpeg|
video/mp4|MP4 video; supports Range requests for seeking.|វីដេអូ MP4 គាំទ្រសំណើ Range សម្រាប់ស្វែងរកទីតាំង។|video/mp4|
font/woff2|WOFF2 web fonts.|ពុម្ពអក្សរវេប WOFF2។|font/woff2|
`),
  ),
  sec(
    "rules",
    "Rules and negotiation",
    "ច្បាប់ និង negotiation",
    table(`
Syntax|type/subtype;param=value. Names are case-insensitive; parameters like charset or boundary follow semicolons. The suffix +json / +xml marks the structured syntax.|type/subtype;param=value។ ឈ្មោះមិនប្រកាន់អក្សរតូចធំ ប៉ារ៉ាម៉ែត្រដូច charset ឬ boundary តាមក្រោយ semicolon។ បច្ច័យ +json / +xml បង្ហាញវាក្យសម្ពន្ធមានរចនាសម្ព័ន្ធ។|application/vnd.acme.v2+json|rfc6838
Registration trees|Standards tree (no prefix), vnd. vendor tree, prs. personal tree and x- unregistered (deprecated by RFC 6648).|ដើមឈើស្តង់ដារ (គ្មានបុព្វបទ) vnd. ដើមឈើអ្នកលក់ prs. ដើមឈើផ្ទាល់ខ្លួន និង x- មិនបានចុះបញ្ជី (ហួសសម័យតាម RFC 6648)។||rfc6838
Content-Type vs Accept|Content-Type describes the body you send; Accept lists what you can receive, with q weights (Accept: application/json, text/html;q=0.5).|Content-Type ពិពណ៌នា body ដែលអ្នកផ្ញើ Accept រាយអ្វីដែលអ្នកអាចទទួលជាមួយទម្ងន់ q (Accept: application/json, text/html;q=0.5)។|Accept: application/json, */*;q=0.1|rfc9110#section-12.5.1
Versioning in the media type|Vendor types carry versions (application/vnd.acme.v2+json); pair with Vary: Accept so caches stay correct.|ប្រភេទអ្នកលក់មានកំណែ (application/vnd.acme.v2+json) ប្រើជាមួយ Vary: Accept ដើម្បីឲ្យ cache ត្រឹមត្រូវ។||
Sniffing|Browsers may guess a type when it is missing or wrong; send X-Content-Type-Options: nosniff and always a correct Content-Type.|កម្មវិធីរុករកអាចទាយប្រភេទពេលបាត់ ឬខុស ផ្ញើ X-Content-Type-Options: nosniff និង Content-Type ត្រឹមត្រូវជានិច្ច។||https://fetch.spec.whatwg.org/#x-content-type-options-header
`),
  ),
];
