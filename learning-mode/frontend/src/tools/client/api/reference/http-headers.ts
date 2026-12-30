/* Reference data: HTTP headers, authentication, caching, cookies. */
import { sec, table, type RefSection } from "./core";

export const headersSections: RefSection[] = [
  sec(
    "request",
    "Request headers",
    "header សំណើ",
    table(`
Host|Required in HTTP/1.1: authority (host:port) of the target; lets one IP serve many sites. HTTP/2 and 3 use :authority.|តម្រូវក្នុង HTTP/1.1៖ authority (host:port) នៃគោលដៅ អនុញ្ញាតឲ្យ IP មួយបម្រើគេហទំព័រច្រើន។ HTTP/2 និង 3 ប្រើ :authority។|Host: api.example.com|rfc9110#section-7.2
Accept|Media types the client can handle, with q weights.|media type ដែល client អាចដោះស្រាយ ជាមួយទម្ងន់ q។|Accept: application/json, text/*;q=0.5|rfc9110#section-12.5.1
Accept-Language|Preferred human languages.|ភាសាមនុស្សដែលចូលចិត្ត។|Accept-Language: km, en;q=0.8|rfc9110#section-12.5.4
Accept-Encoding|Content codings accepted (gzip, br, zstd, identity).|content coding ដែលទទួលយក (gzip, br, zstd, identity)។|Accept-Encoding: gzip, br|rfc9110#section-12.5.3
Authorization|Credentials for the origin server: scheme + token (Basic, Bearer, Digest). Never log it.|ព័ត៌មានសម្គាល់សម្រាប់ origin server៖ scheme + token (Basic, Bearer, Digest)។ កុំកត់ត្រាវា។|Authorization: Bearer eyJhbGci...|rfc9110#section-11.6.2
Content-Type|Media type of the request body.|media type នៃ body សំណើ។|Content-Type: application/json|rfc9110#section-8.3
Content-Length|Body size in bytes; must match the real body (request smuggling risk otherwise).|ទំហំ body គិតជាបៃ ត្រូវតែត្រូវនឹង body ពិត (បើមិនដូច្នោះមានហានិភ័យ request smuggling)។|Content-Length: 348|rfc9110#section-8.6
User-Agent|Client software identification. Do not use it for access control.|ការកំណត់អត្តសញ្ញាណកម្មវិធី client។ កុំប្រើវាសម្រាប់គ្រប់គ្រងការចូល។|User-Agent: curl/8.7.1|rfc9110#section-10.1.5
Origin|Scheme+host+port that initiated a cross-origin or POST request; central to CORS and CSRF checks.|scheme+host+port ដែលចាប់ផ្ដើមសំណើ cross-origin ឬ POST៖ សំខាន់សម្រាប់ CORS និង CSRF។|Origin: https://app.example.com|https://fetch.spec.whatwg.org/#origin-header
Referer|URL of the page that linked here (misspelled in the RFC). Controlled by Referrer-Policy.|URL នៃទំព័រដែលភ្ជាប់មកទីនេះ (ប្រកាន់អក្ខរាវិរុទ្ធខុសក្នុង RFC)។ គ្រប់គ្រងដោយ Referrer-Policy។|Referer: https://example.com/a|rfc9110#section-10.1.3
Cookie|Cookies stored for this host, name=value pairs separated by semicolons.|cookie ដែលបានរក្សាទុកសម្រាប់ host នេះ គូ name=value បំបែកដោយ semicolon។|Cookie: sid=abc; theme=dark|rfc6265
If-None-Match|Conditional GET with an ETag: server answers 304 when it still matches.|GET មានលក្ខខណ្ឌជាមួយ ETag៖ ម៉ាស៊ីនមេឆ្លើយ 304 ពេលនៅត្រូវគ្នា។|If-None-Match: "v7"|rfc9110#section-13.1.2
If-Match|Apply the change only if the ETag still matches (optimistic locking); else 412.|អនុវត្តការផ្លាស់ប្តូរតែពេល ETag នៅត្រូវគ្នា (optimistic locking) បើមិនដូច្នោះ 412។|If-Match: "v7"|rfc9110#section-13.1.1
If-Modified-Since|Conditional GET by date.|GET មានលក្ខខណ្ឌតាមកាលបរិច្ឆេទ។|If-Modified-Since: Tue, 15 Nov 1994 12:45:26 GMT|rfc9110#section-13.1.3
Range|Request part of a representation.|ស្នើផ្នែកមួយនៃ representation។|Range: bytes=0-1023|rfc9110#section-14.2
Expect|Ask for 100-continue before sending a large body.|សុំ 100-continue មុនផ្ញើ body ធំ។|Expect: 100-continue|rfc9110#section-10.1.1
TE|Transfer codings the client accepts; in HTTP/2 only trailers is allowed.|transfer coding ដែល client ទទួលយក ក្នុង HTTP/2 អនុញ្ញាតតែ trailers។|TE: trailers|rfc9110#section-10.1.4
Idempotency-Key|Client-generated key to make POST retry-safe (IETF draft).|key ដែល client បង្កើតដើម្បីឲ្យ POST សាកល្បងឡើងវិញដោយសុវត្ថិភាព (សេចក្តីព្រាង IETF)។|Idempotency-Key: 8e03978e-40d5-43e8|https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/
X-Forwarded-For|De facto proxy header listing client addresses; spoofable, trust only your own proxy. Standard form is Forwarded (RFC 7239).|header proxy de facto រាយអាសយដ្ឋាន client អាចក្លែងបាន ទុកចិត្តតែ proxy របស់អ្នក។ ទម្រង់ស្តង់ដារគឺ Forwarded (RFC 7239)។|X-Forwarded-For: 203.0.113.7, 10.0.0.2|rfc7239
`),
  ),
  sec(
    "response",
    "Response and entity headers",
    "header ឆ្លើយតប និង entity",
    table(`
Location|URI of a created resource (201) or redirect target (3xx).|URI នៃ resource ដែលបានបង្កើត (201) ឬគោលដៅបញ្ជូនបន្ត (3xx)។|Location: /orders/42|rfc9110#section-10.2.2
Allow|Methods supported by the resource; mandatory in 405.|method ដែល resource គាំទ្រ តម្រូវក្នុង 405។|Allow: GET, HEAD, PUT|rfc9110#section-10.2.1
Retry-After|Seconds or HTTP date to wait (503, 429, 3xx).|វិនាទី ឬកាលបរិច្ឆេទ HTTP ដែលត្រូវរង់ចាំ (503, 429, 3xx)។|Retry-After: 120|rfc9110#section-10.2.3
Content-Disposition|Display inline or download as attachment with a file name (RFC 6266 / 9110 form-data).|បង្ហាញ inline ឬទាញយកជា attachment ជាមួយឈ្មោះឯកសារ។|Content-Disposition: attachment; filename="r.csv"|rfc6266
Content-Encoding|Compression applied to the body (gzip, br, zstd).|ការបង្រួមដែលអនុវត្តលើ body (gzip, br, zstd)។|Content-Encoding: gzip|rfc9110#section-8.4
Content-Language|Language of the intended audience.|ភាសានៃអ្នកទទួលដែលបានគ្រោងទុក។|Content-Language: km|rfc9110#section-8.5
Content-Range|Which part of the whole a 206 body is, or the total for 416.|ផ្នែកណានៃទាំងមូលដែល body 206 ជា ឬចំនួនសរុបសម្រាប់ 416។|Content-Range: bytes 0-1023/4096|rfc9110#section-14.4
Accept-Ranges|Advertises range support (bytes or none).|ប្រកាសការគាំទ្រ range (bytes ឬ none)។|Accept-Ranges: bytes|rfc9110#section-14.3
ETag|Opaque validator of a representation; weak form W/"x" tolerates semantically equal bytes.|validator អាថ៌កំបាំងនៃ representation ទម្រង់ខ្សោយ W/"x" ទទួលយកបៃស្មើតាមន័យ។|ETag: "33a64df5"|rfc9110#section-8.8.3
Last-Modified|Date the representation last changed; weaker validator than ETag.|កាលបរិច្ឆេទដែល representation ផ្លាស់ប្តូរចុងក្រោយ validator ខ្សោយជាង ETag។|Last-Modified: Wed, 21 Oct 2015 07:28:00 GMT|rfc9110#section-8.8.2
Date|When the response was generated (HTTP-date, always GMT).|ពេលដែលការឆ្លើយតបត្រូវបានបង្កើត (HTTP-date តែងតែ GMT)។|Date: Tue, 15 Nov 1994 08:12:31 GMT|rfc9110#section-6.6.1
Server|Server software; consider omitting version numbers.|កម្មវិធីម៉ាស៊ីនមេ គួរលុបលេខកំណែ។|Server: nginx|rfc9110#section-10.2.4
Link|Typed links: pagination (rel="next"), preload, API discovery (RFC 8288).|តំណមានប្រភេទ៖ ការបែងចែកទំព័រ (rel="next") preload ការរកឃើញ API (RFC 8288)។|Link: </p?page=2>; rel="next"|rfc8288
Vary|Request headers that influenced the response; caches key on them.|header សំណើដែលមានឥទ្ធិពលលើការឆ្លើយតប cache ប្រើវាជា key។|Vary: Accept-Encoding, Accept|rfc9110#section-12.5.5
WWW-Authenticate|Challenge sent with 401 describing how to authenticate.|ការប្រកួតប្រជែងដែលផ្ញើជាមួយ 401 ពិពណ៌នាវិធីផ្ទៀងផ្ទាត់។|WWW-Authenticate: Bearer realm="api"|rfc9110#section-11.6.1
Set-Cookie|Stores a cookie in the client; one header per cookie.|រក្សាទុក cookie ក្នុង client មួយ header ក្នុងមួយ cookie។|Set-Cookie: sid=abc; Secure; HttpOnly|rfc6265
Trailer|Announces fields sent after the body (gRPC uses trailers for status).|ប្រកាសវាលដែលផ្ញើក្រោយ body (gRPC ប្រើ trailer សម្រាប់ស្ថានភាព)។|Trailer: Server-Timing|rfc9110#section-6.6.2
Server-Timing|Backend timing metrics visible in browser dev tools.|រង្វាស់ពេលវេលា backend ដែលមើលឃើញក្នុង dev tools របស់កម្មវិធីរុករក។|Server-Timing: db;dur=53.2, app;dur=47|https://www.w3.org/TR/server-timing/
`),
  ),
  sec(
    "caching",
    "Caching and rate-limit headers",
    "header cache និងកម្រិតកំណត់អត្រា",
    table(`
Cache-Control|Directives for caches; see the HTTP Caching Reference for each directive.|សេចក្តីណែនាំសម្រាប់ cache មើលឯកសារយោង HTTP Caching សម្រាប់ directive នីមួយៗ។|Cache-Control: public, max-age=3600|rfc9111#section-5.2
Age|Seconds the response has been in a shared cache.|វិនាទីដែលការឆ្លើយតបនៅក្នុង shared cache។|Age: 24|rfc9111#section-5.1
Expires|Absolute expiry date; ignored when Cache-Control max-age exists.|កាលបរិច្ឆេទផុតកំណត់ដាច់ខាត ត្រូវបានមិនអើពើពេលមាន max-age ក្នុង Cache-Control។|Expires: Thu, 01 Dec 2030 16:00:00 GMT|rfc9111#section-5.3
Pragma|HTTP/1.0 legacy (Pragma: no-cache); use Cache-Control instead.|ដំណែលចាស់ HTTP/1.0 ប្រើ Cache-Control ជំនួស។|Pragma: no-cache|rfc9111#section-5.4
RateLimit-Limit|Quota in the current window (IETF RateLimit header fields draft); older APIs use X-RateLimit-Limit.|quota ក្នុងបង្អួចបច្ចុប្បន្ន (សេចក្តីព្រាង header RateLimit របស់ IETF)។ API ចាស់ប្រើ X-RateLimit-Limit។|RateLimit-Limit: 100|https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/
RateLimit-Remaining|Requests left in the window.|សំណើដែលនៅសល់ក្នុងបង្អួច។|RateLimit-Remaining: 42|https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/
RateLimit-Reset|Seconds until the window resets.|វិនាទីរហូតដល់បង្អួចកំណត់ឡើងវិញ។|RateLimit-Reset: 30|https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/
`),
  ),
  sec(
    "security",
    "Security headers",
    "header សុវត្ថិភាព",
    table(`
Strict-Transport-Security|HSTS: browsers use HTTPS only for max-age seconds; add includeSubDomains and preload carefully.|HSTS៖ កម្មវិធីរុករកប្រើតែ HTTPS សម្រាប់ max-age វិនាទី បន្ថែម includeSubDomains និង preload ដោយប្រុងប្រយ័ត្ន។|Strict-Transport-Security: max-age=31536000; includeSubDomains|rfc6797
Content-Security-Policy|Whitelist of sources for scripts, styles, frames; the main XSS mitigation.|បញ្ជីសខ្លួនប្រភពសម្រាប់ script ស្ទីល frame៖ ការកាត់បន្ថយ XSS សំខាន់។|Content-Security-Policy: default-src 'self'|https://www.w3.org/TR/CSP3/
X-Content-Type-Options|nosniff stops MIME sniffing.|nosniff បញ្ឈប់ MIME sniffing។|X-Content-Type-Options: nosniff|https://fetch.spec.whatwg.org/#x-content-type-options-header
X-Frame-Options|Legacy clickjacking guard (DENY, SAMEORIGIN); frame-ancestors in CSP supersedes it.|ការការពារ clickjacking ចាស់ (DENY, SAMEORIGIN) frame-ancestors ក្នុង CSP ជំនួសវា។|X-Frame-Options: DENY|rfc7034
Referrer-Policy|How much referrer to send.|ចំនួន referrer ដែលត្រូវផ្ញើ។|Referrer-Policy: strict-origin-when-cross-origin|https://www.w3.org/TR/referrer-policy/
Permissions-Policy|Enables or disables browser features (camera, geolocation).|បើក ឬបិទមុខងារកម្មវិធីរុករក (camera, geolocation)។|Permissions-Policy: geolocation=()|https://www.w3.org/TR/permissions-policy/
Cross-Origin-Opener-Policy|Isolates the browsing context group (same-origin).|ញែកក្រុម browsing context (same-origin)។|Cross-Origin-Opener-Policy: same-origin|https://html.spec.whatwg.org/multipage/browsers.html#cross-origin-opener-policies
Cross-Origin-Resource-Policy|Who may embed this resource (same-site, cross-origin).|នរណាអាចបង្កប់ resource នេះ (same-site, cross-origin)។|Cross-Origin-Resource-Policy: same-site|https://fetch.spec.whatwg.org/#cross-origin-resource-policy-header
`),
  ),
  sec(
    "cors",
    "CORS headers",
    "header CORS",
    table(`
Access-Control-Allow-Origin|One origin or *; cannot be * with credentials. Add Vary: Origin when dynamic.|origin មួយ ឬ *៖ មិនអាចជា * ជាមួយ credentials។ បន្ថែម Vary: Origin ពេលថាមវន្ត។|Access-Control-Allow-Origin: https://app.example.com|https://fetch.spec.whatwg.org/#http-access-control-allow-origin
Access-Control-Allow-Methods|Methods allowed in the preflight answer.|method ដែលអនុញ្ញាតក្នុងចម្លើយ preflight។|Access-Control-Allow-Methods: GET, POST, PUT|https://fetch.spec.whatwg.org/#http-access-control-allow-methods
Access-Control-Allow-Headers|Request headers allowed in the preflight answer.|header សំណើដែលអនុញ្ញាតក្នុងចម្លើយ preflight។|Access-Control-Allow-Headers: Authorization, Content-Type|https://fetch.spec.whatwg.org/#http-access-control-allow-headers
Access-Control-Allow-Credentials|true lets the browser send cookies and expose the response.|true អនុញ្ញាតឲ្យកម្មវិធីរុករកផ្ញើ cookie និងបង្ហាញការឆ្លើយតប។|Access-Control-Allow-Credentials: true|https://fetch.spec.whatwg.org/#http-access-control-allow-credentials
Access-Control-Expose-Headers|Extra response headers readable by JavaScript.|header ឆ្លើយតបបន្ថែមដែល JavaScript អាចអាន។|Access-Control-Expose-Headers: ETag, Link|https://fetch.spec.whatwg.org/#http-access-control-expose-headers
Access-Control-Max-Age|Seconds the preflight result may be cached (browsers cap it, Chrome 7200).|វិនាទីដែលលទ្ធផល preflight អាច cache បាន (កម្មវិធីរុករកកំណត់ពិដាន Chrome 7200)។|Access-Control-Max-Age: 600|https://fetch.spec.whatwg.org/#http-access-control-max-age
Access-Control-Request-Method|Sent by the browser in a preflight: the intended method.|ផ្ញើដោយកម្មវិធីរុករកក្នុង preflight៖ method ដែលចង់ប្រើ។|Access-Control-Request-Method: PUT|https://fetch.spec.whatwg.org/#http-access-control-request-method
Access-Control-Request-Headers|Sent in a preflight: headers the real request will carry.|ផ្ញើក្នុង preflight៖ header ដែលសំណើពិតនឹងមាន។|Access-Control-Request-Headers: authorization|https://fetch.spec.whatwg.org/#http-access-control-request-headers
`),
  ),
];

export const authenticationSections: RefSection[] = [
  sec(
    "framework",
    "HTTP authentication framework",
    "ក្របខ័ណ្ឌ HTTP authentication",
    table(`
Challenge and response|Server answers 401 with WWW-Authenticate: <scheme> params; client retries with Authorization: <scheme> credentials. Proxies use 407 / Proxy-Authenticate / Proxy-Authorization.|ម៉ាស៊ីនមេឆ្លើយ 401 ជាមួយ WWW-Authenticate: <scheme> params ហើយ client សាកម្តងទៀតជាមួយ Authorization: <scheme> credentials។ proxy ប្រើ 407 / Proxy-Authenticate / Proxy-Authorization។|WWW-Authenticate: Basic realm="api", charset="UTF-8"|rfc9110#section-11
Realm|A protection space name; credentials are scoped to the realm and the URL path prefix.|ឈ្មោះលំហការពារ៖ ព័ត៌មានសម្គាល់ត្រូវបានកំណត់ក្នុង realm និងបុព្វបទផ្លូវ URL។|realm="admin"|rfc9110#section-11.5
Multiple challenges|A response may offer several schemes (Basic and Bearer); the client picks the strongest it supports.|ការឆ្លើយតបអាចផ្តល់ scheme ច្រើន (Basic និង Bearer) client ជ្រើសខ្លាំងបំផុតដែលគាំទ្រ។|WWW-Authenticate: Bearer, Basic realm="x"|rfc9110#section-11.6.1
401 vs 403|401 means no valid credentials (authenticate); 403 means valid identity but not permitted.|401 មានន័យថាគ្មានព័ត៌មានសម្គាល់ត្រឹមត្រូវ (ផ្ទៀងផ្ទាត់) 403 មានន័យថាអត្តសញ្ញាណត្រឹមត្រូវតែមិនត្រូវបានអនុញ្ញាត។||rfc9110#section-15.5.2
Always use TLS|Basic, Bearer and API keys are secrets on the wire; without TLS they are readable. Never put credentials in URLs (logged, cached, leaked via Referer).|Basic, Bearer និង API key ជាសម្ងាត់លើខ្សែ បើគ្មាន TLS វាអាចអានបាន។ កុំដាក់ព័ត៌មានសម្គាល់ក្នុង URL (ត្រូវបានកត់ត្រា cache លេចតាម Referer)។||
`),
  ),
  sec(
    "schemes",
    "Authentication schemes",
    "scheme ផ្ទៀងផ្ទាត់",
    table(`
Basic|Base64("user:password") in Authorization (RFC 7617). Trivially decodable: TLS is mandatory. Colon is not allowed in the user id.|Base64("user:password") ក្នុង Authorization (RFC 7617)។ ឌីកូដបានស្រួល៖ TLS ជាកាតព្វកិច្ច។ មិនអនុញ្ញាតសញ្ញា : ក្នុង user id។|Authorization: Basic dXNlcjpwYXNz|rfc7617
Bearer|Whoever bears the token gets access (RFC 6750). Token goes in the Authorization header, never in the query string; keep tokens short-lived.|អ្នកកាន់ token ទទួលបានការចូល (RFC 6750)។ token ស្ថិតក្នុង header Authorization មិនមែន query string ទេ រក្សា token ឲ្យមានអាយុខ្លី។|Authorization: Bearer mF_9.B5f-4.1JqM|rfc6750
Bearer errors|Error codes invalid_request, invalid_token and insufficient_scope in WWW-Authenticate: Bearer error="...", with optional scope and error_description.|កូដកំហុស invalid_request, invalid_token និង insufficient_scope ក្នុង WWW-Authenticate: Bearer error="..." ជាមួយ scope និង error_description ស្រេចចិត្ត។|WWW-Authenticate: Bearer error="invalid_token"|rfc6750#section-3
Digest|Challenge-response hashing with nonce, no password on the wire (RFC 7616; SHA-256 and SHA-512-256 algorithms). Rare today, weak against modern attacks without TLS.|hash challenge-response ជាមួយ nonce គ្មានពាក្យសម្ងាត់លើខ្សែ (RFC 7616; SHA-256 និង SHA-512-256)។ កម្រប្រើសព្វថ្ងៃ ខ្សោយចំពោះការវាយប្រហារទំនើបបើគ្មាន TLS។|Authorization: Digest username="u", realm="r", nonce="n", uri="/", response="..."|rfc7616
HOBA / Negotiate / NTLM|Negotiate (Kerberos or NTLM via SPNEGO, RFC 4559) is used for Windows integrated auth; HOBA (RFC 7486) is a public-key scheme.|Negotiate (Kerberos ឬ NTLM តាម SPNEGO, RFC 4559) ប្រើសម្រាប់ Windows integrated auth HOBA (RFC 7486) ជា scheme សោសាធារណៈ។|Authorization: Negotiate YII...|rfc4559
API keys|Not an HTTP scheme: a static secret in a header (X-API-Key), cookie or (discouraged) query. Identifies the application, rotate and scope keys.|មិនមែន scheme HTTP ទេ៖ សម្ងាត់ឋិតិវន្តក្នុង header (X-API-Key) cookie ឬ query (មិនលើកទឹកចិត្ត)។ កំណត់អត្តសញ្ញាណកម្មវិធី បង្វិល និងកំណត់វិសាលភាព key។|X-API-Key: sk_live_...|mdn:Web/HTTP/Authentication
Mutual TLS (mTLS)|Client presents an X.509 certificate during the TLS handshake (RFC 8705 binds OAuth tokens to it). Strong for service-to-service.|client បង្ហាញវិញ្ញាបនបត្រ X.509 ក្នុងការចាប់ដៃ TLS (RFC 8705 ចងភ្ជាប់ OAuth token ជាមួយវា)។ ខ្លាំងសម្រាប់ service-to-service។|curl --cert client.pem --key client.key https://api|rfc8705
HTTP Message Signatures|RFC 9421: sign selected components (method, path, headers, digest) into Signature and Signature-Input headers; protects integrity end to end, used by webhooks and federation.|RFC 9421៖ ចុះហត្ថលេខាលើធាតុជ្រើសរើស (method, path, header, digest) ទៅ header Signature និង Signature-Input ការពារភាពត្រឹមត្រូវពីចុងដល់ចុង ប្រើដោយ webhook និង federation។|Signature-Input: sig1=("@method" "@path" "content-digest");created=1618884473|rfc9421
`),
  ),
  sec(
    "oauth",
    "OAuth 2.0 and OpenID Connect",
    "OAuth 2.0 និង OpenID Connect",
    table(`
Authorization Code + PKCE|Browser and mobile apps: redirect, code, then exchange with code_verifier (RFC 7636). Required for public clients; recommended for all (OAuth 2.1).|កម្មវិធីកម្មវិធីរុករក និងទូរស័ព្ទ៖ បញ្ជូនបន្ត code ហើយប្តូរជាមួយ code_verifier (RFC 7636)។ តម្រូវសម្រាប់ public client ណែនាំសម្រាប់ទាំងអស់ (OAuth 2.1)។|code_challenge_method=S256|rfc7636
Client Credentials|Machine to machine: POST grant_type=client_credentials with client authentication, no user (RFC 6749 section 4.4).|ម៉ាស៊ីនទៅម៉ាស៊ីន៖ POST grant_type=client_credentials ជាមួយការផ្ទៀងផ្ទាត់ client គ្មានអ្នកប្រើ (RFC 6749 ផ្នែក 4.4)។|grant_type=client_credentials&scope=read|rfc6749#section-4.4
Refresh Token|Exchange a refresh token for a new access token; rotate and bind refresh tokens, treat reuse as theft.|ប្តូរ refresh token ទៅ access token ថ្មី បង្វិល និងចងភ្ជាប់ refresh token ចាត់ទុកការប្រើឡើងវិញជាការលួច។|grant_type=refresh_token&refresh_token=...|rfc6749#section-6
Device Authorization|For TVs and CLIs without a browser: show a user code to enter on another device (RFC 8628).|សម្រាប់ TV និង CLI គ្មានកម្មវិធីរុករក៖ បង្ហាញ user code ឲ្យបញ្ចូលលើឧបករណ៍ផ្សេង (RFC 8628)។|POST /device_authorization|rfc8628
Implicit and Password grants|Removed in OAuth 2.1 and discouraged by the Security BCP (RFC 9700): use Authorization Code + PKCE instead.|ត្រូវបានលុបក្នុង OAuth 2.1 និងមិនលើកទឹកចិត្តដោយ Security BCP (RFC 9700)៖ ប្រើ Authorization Code + PKCE ជំនួស។||rfc9700
Token introspection and revocation|Resource servers can ask the AS whether a token is active (RFC 7662) and clients can revoke tokens (RFC 7009).|resource server អាចសួរ AS ថា token សកម្មឬទេ (RFC 7662) ហើយ client អាចដកហូត token (RFC 7009)។|POST /introspect token=...|rfc7662
JWT access tokens|Self-contained signed tokens (RFC 9068 profile). Validate signature, iss, aud, exp, and algorithm allow-list; never accept alg=none.|token ចុះហត្ថលេខាដោយខ្លួនឯង (profile RFC 9068)។ ផ្ទៀងផ្ទាត់ហត្ថលេខា iss aud exp និងបញ្ជីអនុញ្ញាតក្បួនដោះស្រាយ កុំទទួលយក alg=none។|aud=https://api.example.com|rfc9068
OpenID Connect|Identity layer on OAuth 2.0: scope=openid, ID Token (JWT), UserInfo endpoint and discovery at /.well-known/openid-configuration.|ស្រទាប់អត្តសញ្ញាណលើ OAuth 2.0៖ scope=openid ID Token (JWT) UserInfo endpoint និង discovery នៅ /.well-known/openid-configuration។|scope=openid profile email|https://openid.net/specs/openid-connect-core-1_0.html
DPoP|Demonstrating Proof of Possession (RFC 9449): binds tokens to a client key so a stolen token is useless.|Demonstrating Proof of Possession (RFC 9449)៖ ចងភ្ជាប់ token ជាមួយសោ client ដូច្នេះ token ដែលលួចគ្មានប្រយោជន៍។|DPoP: eyJ0eXAiOiJkcG9wK2p3dCJ9...|rfc9449
`),
  ),
];

export const cachingSections: RefSection[] = [
  sec(
    "directives",
    "Cache-Control directives (RFC 9111)",
    "directive របស់ Cache-Control (RFC 9111)",
    table(`
max-age=N|Response is fresh for N seconds (relative to the response Date, minus Age).|ការឆ្លើយតបស្រស់ N វិនាទី (ធៀបនឹង Date ការឆ្លើយតប ដក Age)។|Cache-Control: max-age=3600|rfc9111#section-5.2.2.1
s-maxage=N|Like max-age but only for shared caches (CDNs, proxies); overrides max-age there.|ដូច max-age ប៉ុន្តែសម្រាប់ shared cache (CDN, proxy) តែប៉ុណ្ណោះ បដិសេធ max-age នៅទីនោះ។|Cache-Control: s-maxage=600|rfc9111#section-5.2.2.10
public|Any cache may store it, even if normally not cacheable (for example with Authorization).|cache ណាក៏អាចរក្សាទុកវា ទោះជាធម្មតាមិន cacheable (ឧទាហរណ៍ជាមួយ Authorization)។|Cache-Control: public|rfc9111#section-5.2.2.9
private|Only the user's browser cache may store it; shared caches must not (personalised data).|មានតែ cache កម្មវិធីរុករករបស់អ្នកប្រើទេដែលអាចរក្សាទុក shared cache មិនត្រូវ (ទិន្នន័យផ្ទាល់ខ្លួន)។|Cache-Control: private, max-age=60|rfc9111#section-5.2.2.7
no-cache|May be stored but must be revalidated with the origin before every reuse. The name is misleading.|អាចរក្សាទុកបានតែត្រូវតែបញ្ជាក់ម្តងទៀតជាមួយ origin មុនប្រើឡើងវិញរាល់ដង។ ឈ្មោះបំភាន់។|Cache-Control: no-cache|rfc9111#section-5.2.2.4
no-store|Must not be stored anywhere: use for sensitive data (tokens, banking).|មិនត្រូវរក្សាទុកនៅកន្លែងណាទេ៖ ប្រើសម្រាប់ទិន្នន័យរសើប (token ធនាគារ)។|Cache-Control: no-store|rfc9111#section-5.2.2.5
must-revalidate|Once stale, a cache must not serve it without successful revalidation (return 504 if origin is unreachable).|ពេលហួសភាពស្រស់ cache មិនត្រូវបម្រើវាដោយគ្មានការបញ្ជាក់ជោគជ័យ (ត្រឡប់ 504 បើ origin ទៅមិនដល់)។|Cache-Control: max-age=0, must-revalidate|rfc9111#section-5.2.2.2
proxy-revalidate|must-revalidate for shared caches only.|must-revalidate សម្រាប់តែ shared cache។|Cache-Control: proxy-revalidate|rfc9111#section-5.2.2.8
no-transform|Intermediaries must not change the body (no image recompression).|ស្ថាប័នកណ្តាលមិនត្រូវកែ body (មិនបង្រួមរូបភាពឡើងវិញ)។|Cache-Control: no-transform|rfc9111#section-5.2.2.6
immutable|The body will never change while fresh, so browsers skip revalidation on reload (RFC 8246). Use with fingerprinted file names.|body នឹងមិនប្តូរពេលនៅស្រស់ ដូច្នេះកម្មវិធីរុករករំលងការបញ្ជាក់ពេល reload (RFC 8246)។ ប្រើជាមួយឈ្មោះឯកសារមាន fingerprint។|Cache-Control: public, max-age=31536000, immutable|rfc8246
stale-while-revalidate=N|Serve a stale response for up to N seconds while revalidating in the background (RFC 5861).|បម្រើការឆ្លើយតបហួសភាពស្រស់រហូតដល់ N វិនាទី ពេលបញ្ជាក់ឡើងវិញនៅផ្ទៃក្រោយ (RFC 5861)។|Cache-Control: max-age=60, stale-while-revalidate=300|rfc5861
stale-if-error=N|Serve stale for N seconds when the origin returns 5xx or is unreachable (RFC 5861).|បម្រើការហួសភាពស្រស់ N វិនាទីពេល origin ត្រឡប់ 5xx ឬទៅមិនដល់ (RFC 5861)។|Cache-Control: stale-if-error=86400|rfc5861
only-if-cached|Request directive: answer only from cache, else 504.|directive សំណើ៖ ឆ្លើយពី cache តែប៉ុណ្ណោះ បើមិនដូច្នោះ 504។|Cache-Control: only-if-cached|rfc9111#section-5.2.1.7
max-stale / min-fresh|Request directives: accept a response stale by up to N seconds, or require freshness for at least N more seconds.|directive សំណើ៖ ទទួលយកការឆ្លើយតបហួសភាពស្រស់រហូតដល់ N វិនាទី ឬតម្រូវភាពស្រស់ឲ្យយ៉ាងតិច N វិនាទីទៀត។|Cache-Control: max-stale=30|rfc9111#section-5.2.1
`),
  ),
  sec(
    "validators",
    "Validation and freshness",
    "ការផ្ទៀងផ្ទាត់ និងភាពស្រស់",
    table(`
Freshness lifetime|Computed from s-maxage, max-age, Expires, else a heuristic of 10 percent of (Date - Last-Modified). Always set explicit lifetimes.|គណនាពី s-maxage, max-age, Expires បើមិនដូច្នោះជាការប៉ាន់ស្មាន 10 ភាគរយនៃ (Date - Last-Modified)។ ត្រូវកំណត់អាយុកាលច្បាស់លាស់ជានិច្ច។||rfc9111#section-4.2
ETag + If-None-Match|Strong validator: the client sends the stored ETag; the server answers 304 with no body when unchanged.|validator រឹងមាំ៖ client ផ្ញើ ETag ដែលបានរក្សាទុក ម៉ាស៊ីនមេឆ្លើយ 304 ដោយគ្មាន body ពេលមិនប្តូរ។|If-None-Match: "abc"|rfc9110#section-13.1.2
Last-Modified + If-Modified-Since|Date-based validator with one-second resolution.|validator តាមកាលបរិច្ឆេទជាមួយភាពច្បាស់ម្តងវិនាទី។|If-Modified-Since: Tue, 15 Nov 1994 12:45:26 GMT|rfc9110#section-13.1.3
Vary|Caches store one variant per distinct value of the listed request headers. Vary: * makes a response uncacheable. Keep the list small to keep hit rate high.|cache រក្សាទុក variant មួយក្នុងមួយតម្លៃខុសគ្នានៃ header សំណើដែលបានរាយ។ Vary: * ធ្វើឲ្យការឆ្លើយតបមិន cacheable ។ រក្សាបញ្ជីតូចដើម្បីរក្សាអត្រា hit ខ្ពស់។|Vary: Accept-Encoding|rfc9110#section-12.5.5
Cache invalidation|An unsafe request (POST, PUT, DELETE) with a non-error response invalidates cached entries for that URI (and Location / Content-Location).|សំណើមិនសុវត្ថិភាព (POST, PUT, DELETE) ដែលមានការឆ្លើយតបមិនមែនកំហុសធ្វើឲ្យធាតុ cache របស់ URI នោះ (និង Location / Content-Location) អសុពលភាព។||rfc9111#section-4.4
Age and Date|A cache adds Age; current age = Age + time in cache. Clocks need not match because Age is relative.|cache បន្ថែម Age៖ អាយុបច្ចុប្បន្ន = Age + ពេលក្នុង cache។ នាឡិកាមិនចាំបាច់ត្រូវគ្នាព្រោះ Age ជាទាក់ទង។||rfc9111#section-4.2.3
CDN-Cache-Control|Targeted cache control for CDNs (RFC 9213) so you can cache longer at the edge than in browsers.|ការគ្រប់គ្រង cache ដោយកំណត់គោលដៅសម្រាប់ CDN (RFC 9213) ដូច្នេះអាច cache យូរជាងនៅ edge ជាងកម្មវិធីរុករក។|CDN-Cache-Control: max-age=86400|rfc9213
`),
  ),
  sec(
    "recipes",
    "Recipes",
    "រូបមន្ត",
    table(`
Fingerprinted static assets|public, max-age=31536000, immutable and a hash in the file name (app.3f9a.js).|public, max-age=31536000, immutable និង hash ក្នុងឈ្មោះឯកសារ (app.3f9a.js)។|Cache-Control: public, max-age=31536000, immutable|
HTML pages|no-cache with an ETag, so users always get fresh HTML with cheap 304 revalidation.|no-cache ជាមួយ ETag ដូច្នេះអ្នកប្រើទទួលបាន HTML ថ្មីជានិច្ចជាមួយការបញ្ជាក់ 304 ថោក។|Cache-Control: no-cache|
Public API list|public, max-age=60, stale-while-revalidate=30 for read-heavy endpoints.|public, max-age=60, stale-while-revalidate=30 សម្រាប់ endpoint ដែលអានច្រើន។|Cache-Control: public, max-age=60, stale-while-revalidate=30|
Per-user data|private, no-cache, or no-store for secrets; always set Vary: Authorization or avoid shared caching.|private, no-cache ឬ no-store សម្រាប់សម្ងាត់ កំណត់ Vary: Authorization ជានិច្ច ឬជៀសវាង shared cache។|Cache-Control: private, no-store|
`),
  ),
];

export const cookiesSections: RefSection[] = [
  sec(
    "attributes",
    "Set-Cookie attributes (RFC 6265bis)",
    "attribute របស់ Set-Cookie (RFC 6265bis)",
    table(`
name=value|The cookie pair. The name may carry the __Secure- or __Host- prefix to enforce attributes. Keep it under 4096 bytes.|គូ cookie។ ឈ្មោះអាចមាន prefix __Secure- ឬ __Host- ដើម្បីបង្ខំ attribute។ រក្សាក្រោម 4096 បៃ។|Set-Cookie: sid=31d4d96e|rfc6265
Expires|Absolute expiry date. Without Expires and Max-Age it is a session cookie.|កាលបរិច្ឆេទផុតកំណត់ដាច់ខាត។ បើគ្មាន Expires និង Max-Age វាជា session cookie។|Expires=Wed, 21 Oct 2026 07:28:00 GMT|rfc6265#section-5.2.1
Max-Age|Lifetime in seconds; wins over Expires; 0 or negative deletes the cookie. Modern browsers cap lifetimes to 400 days.|អាយុកាលជាវិនាទី មានអាទិភាពលើ Expires 0 ឬអវិជ្ជមានលុប cookie។ កម្មវិធីរុករកទំនើបកំណត់ពិដាន 400 ថ្ងៃ។|Max-Age=3600|rfc6265#section-5.2.2
Domain|Host and subdomains that receive the cookie. Omit it for a host-only cookie (safer).|host និង subdomain ដែលទទួល cookie។ លុបវាសម្រាប់ cookie តែ host (សុវត្ថិភាពជាង)។|Domain=example.com|rfc6265#section-5.2.3
Path|URL path prefix that must match for the cookie to be sent. Not a security boundary.|បុព្វបទផ្លូវ URL ដែលត្រូវតែត្រូវគ្នាដើម្បីផ្ញើ cookie។ មិនមែនព្រំដែនសុវត្ថិភាព។|Path=/api|rfc6265#section-5.2.4
Secure|Send only over HTTPS. Required for SameSite=None and for __Secure-/__Host- prefixes.|ផ្ញើតែលើ HTTPS។ តម្រូវសម្រាប់ SameSite=None និង prefix __Secure-/__Host-។|Secure|rfc6265#section-5.2.5
HttpOnly|Hidden from document.cookie, so XSS cannot steal it. Use for session ids.|លាក់ពី document.cookie ដូច្នេះ XSS មិនអាចលួច។ ប្រើសម្រាប់ session id។|HttpOnly|rfc6265#section-5.2.6
SameSite=Strict|Sent only in same-site requests: strongest CSRF protection, but a link from another site arrives without the cookie.|ផ្ញើតែក្នុងសំណើ same-site៖ ការការពារ CSRF ខ្លាំងបំផុត ប៉ុន្តែតំណពីគេហទំព័រផ្សេងមកដល់ដោយគ្មាន cookie។|SameSite=Strict|https://datatracker.ietf.org/doc/draft-ietf-httpbis-rfc6265bis/
SameSite=Lax|Sent on same-site requests and top-level GET navigations; the default in modern browsers when SameSite is absent.|ផ្ញើលើសំណើ same-site និងការរុករក GET កម្រិតកំពូល៖ លំនាំដើមក្នុងកម្មវិធីរុករកទំនើបពេលគ្មាន SameSite។|SameSite=Lax|https://datatracker.ietf.org/doc/draft-ietf-httpbis-rfc6265bis/
SameSite=None|Sent in cross-site contexts; requires Secure. Needed for embedded widgets and cross-site APIs.|ផ្ញើក្នុងបរិបទ cross-site តម្រូវ Secure។ ត្រូវការសម្រាប់ widget បង្កប់ និង API cross-site។|SameSite=None; Secure|https://datatracker.ietf.org/doc/draft-ietf-httpbis-rfc6265bis/
Partitioned (CHIPS)|Stores the cookie per top-level site, so third-party cookies cannot track across sites.|រក្សាទុក cookie ក្នុងមួយគេហទំព័រកម្រិតកំពូល ដូច្នេះ cookie ភាគីទីបីមិនអាចតាមដានឆ្លងគេហទំព័រ។|Set-Cookie: id=a; Secure; SameSite=None; Partitioned|mdn:Web/Privacy/Privacy_sandbox/Partitioned_cookies
__Host- prefix|Requires Secure, Path=/ and no Domain: the cookie is locked to one host and cannot be overwritten by subdomains.|តម្រូវ Secure, Path=/ និងគ្មាន Domain៖ cookie ត្រូវបានចាក់សោទៅ host មួយ ហើយ subdomain មិនអាចសរសេរជាន់។|Set-Cookie: __Host-sid=1; Secure; Path=/|https://datatracker.ietf.org/doc/draft-ietf-httpbis-rfc6265bis/
__Secure- prefix|Requires the Secure attribute and a secure origin.|តម្រូវ attribute Secure និង origin សុវត្ថិភាព។|Set-Cookie: __Secure-id=1; Secure|https://datatracker.ietf.org/doc/draft-ietf-httpbis-rfc6265bis/
`),
  ),
  sec(
    "headers",
    "Cookie request header and rules",
    "header Cookie សំណើ និងច្បាប់",
    table(`
Cookie header|name=value pairs separated by "; ". Order: longer Path first, then earlier creation. The server cannot see attributes, only pairs.|គូ name=value បំបែកដោយ "; "។ លំដាប់៖ Path វែងជាងមុន បន្ទាប់មកបង្កើតមុន។ ម៉ាស៊ីនមេមិនអាចឃើញ attribute មានតែគូ។|Cookie: a=1; b=2|rfc6265#section-5.4
One Set-Cookie per header|Never combine Set-Cookie lines with commas (dates contain commas). Send several Set-Cookie headers.|កុំរួមបញ្ចូលបន្ទាត់ Set-Cookie ដោយក្បៀស (កាលបរិច្ឆេទមានក្បៀស)។ ផ្ញើ header Set-Cookie ច្រើន។||rfc6265#section-3
Delete a cookie|Send the same name, Domain and Path with Max-Age=0 or an Expires date in the past.|ផ្ញើឈ្មោះ Domain និង Path ដូចគ្នាជាមួយ Max-Age=0 ឬ Expires ក្នុងអតីតកាល។|Set-Cookie: sid=; Max-Age=0; Path=/|rfc6265#section-3.1
Session cookie recipe|Set-Cookie: __Host-sid=<random 128-bit>; Secure; HttpOnly; SameSite=Lax; Path=/ - and rotate the id after login.|Set-Cookie: __Host-sid=<random 128-bit>; Secure; HttpOnly; SameSite=Lax; Path=/ ហើយបង្វិល id បន្ទាប់ពីចូលគណនី។||
Limits|Browsers keep about 180 cookies per domain and 4096 bytes per cookie; large cookies slow every request.|កម្មវិធីរុករករក្សាប្រហែល 180 cookie ក្នុងមួយដែន និង 4096 បៃក្នុងមួយ cookie cookie ធំបន្ថយល្បឿនរាល់សំណើ។||
CSRF|Cookies are sent automatically; defend with SameSite, anti-CSRF tokens or Origin checks on unsafe methods.|cookie ត្រូវបានផ្ញើដោយស្វ័យប្រវត្តិ ការពារដោយ SameSite, token anti-CSRF ឬការត្រួតពិនិត្យ Origin លើ method មិនសុវត្ថិភាព។||https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
Third-party cookies|Being phased out or blocked by default in Safari and Firefox; plan for partitioned storage or first-party flows.|កំពុងត្រូវបានលុបបំបាត់ ឬរារាំងតាមលំនាំដើមក្នុង Safari និង Firefox សូមរៀបចំផែនការសម្រាប់ការផ្ទុកបែងចែក ឬលំហូរភាគីទីមួយ។||mdn:Web/HTTP/Cookies
`),
  ),
];
