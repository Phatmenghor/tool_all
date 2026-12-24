/* Reference data: API authentication, authorization, idempotency, rate limiting, gateway. */
import { sec, table, type RefSection } from "./core";

export const apiAuthnSections: RefSection[] = [
  sec(
    "methods",
    "Choosing an authentication method",
    "ការជ្រើសវិធីផ្ទៀងផ្ទាត់",
    table(`
API key|Static secret identifying an application. Simple; good for server-to-server and public data quotas; weak for user identity. Send in a header, store hashed, support rotation and scoping.|សម្ងាត់ឋិតិវន្តកំណត់អត្តសញ្ញាណកម្មវិធី។ សាមញ្ញ ល្អសម្រាប់ server-to-server និង quota ទិន្នន័យសាធារណៈ ខ្សោយសម្រាប់អត្តសញ្ញាណអ្នកប្រើ។ ផ្ញើក្នុង header រក្សាទុកជា hash គាំទ្រការបង្វិល និងវិសាលភាព។|X-API-Key: sk_live_...|
Basic over TLS|Username and password per request; acceptable for internal tools or with token-like passwords (personal access tokens).|ឈ្មោះអ្នកប្រើ និងពាក្យសម្ងាត់ក្នុងមួយសំណើ អាចទទួលយកសម្រាប់ឧបករណ៍ខាងក្នុង ឬជាមួយពាក្យសម្ងាត់ដូច token (personal access token)។|Authorization: Basic ...|rfc7617
Session cookie|Best for browser apps on the same site: HttpOnly, Secure, SameSite cookie plus CSRF defence.|ល្អបំផុតសម្រាប់កម្មវិធីកម្មវិធីរុករកលើគេហទំព័រដូចគ្នា៖ cookie HttpOnly, Secure, SameSite បូកការការពារ CSRF។||rfc6265
OAuth 2.0 / OIDC|Delegated access with short-lived access tokens and refresh tokens; use Authorization Code + PKCE for users and Client Credentials for services.|ការចូលតាមការផ្ទេរសិទ្ធិជាមួយ access token អាយុខ្លី និង refresh token ប្រើ Authorization Code + PKCE សម្រាប់អ្នកប្រើ និង Client Credentials សម្រាប់សេវាកម្ម។||rfc6749
JWT bearer|Self-contained signed claims validated without a lookup. Pin algorithms, validate iss/aud/exp, keep tokens short-lived, plan revocation (short expiry or deny-list).|claim ចុះហត្ថលេខាដោយខ្លួនឯង ផ្ទៀងផ្ទាត់ដោយមិនស្វែងរក។ ជាក់ក្បួនដោះស្រាយ ផ្ទៀងផ្ទាត់ iss/aud/exp រក្សា token អាយុខ្លី រៀបចំផែនការដកហូត (ផុតកំណត់ខ្លី ឬបញ្ជីបដិសេធ)។||rfc7519
mTLS|Client certificates authenticate services; pair with a service mesh or API gateway; rotate certificates automatically.|វិញ្ញាបនបត្រ client ផ្ទៀងផ្ទាត់សេវាកម្ម ផ្សំជាមួយ service mesh ឬ API gateway បង្វិលវិញ្ញាបនបត្រដោយស្វ័យប្រវត្តិ។||rfc8705
HMAC request signing|Sign method, path, timestamp and body hash with a shared secret (AWS SigV4, webhooks); prevents tampering and replay when a timestamp window is enforced.|ចុះហត្ថលេខា method path timestamp និង hash body ជាមួយសម្ងាត់ចែករំលែក (AWS SigV4, webhook) ការពារការកែប្រែ និង replay ពេលបង្ខំបង្អួច timestamp។||https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_sigv.html
Passkeys / WebAuthn|Phishing-resistant user login for the front end that then issues a session or token.|ការចូលអ្នកប្រើដែលទប់ទល់ phishing សម្រាប់ផ្នែកខាងមុខ ដែលបន្ទាប់មកចេញ session ឬ token។||https://www.w3.org/TR/webauthn-3/
`),
  ),
  sec(
    "rules",
    "Rules that always apply",
    "ច្បាប់ដែលអនុវត្តជានិច្ច",
    table(`
TLS everywhere|Redirecting HTTP to HTTPS leaks the first request; enable HSTS and refuse plain HTTP for APIs.|ការបញ្ជូនបន្ត HTTP ទៅ HTTPS លេចសំណើដំបូង បើក HSTS ហើយបដិសេធ HTTP ធម្មតាសម្រាប់ API។||rfc6797
Never in the URL|Tokens in query strings end up in logs, history and Referer headers. Use the Authorization header.|token ក្នុង query string ទៅដល់ log ប្រវត្តិ និង header Referer ប្រើ header Authorization។||rfc6750#section-5.3
Hash stored secrets|Store API keys and refresh tokens hashed (SHA-256 with a high-entropy key; Argon2id for passwords). Show a key once.|រក្សាទុក API key និង refresh token ជា hash (SHA-256 ជាមួយ key entropy ខ្ពស់ Argon2id សម្រាប់ពាក្យសម្ងាត់)។ បង្ហាញ key ម្តងគត់។||https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
Constant-time compare|Compare secrets and signatures with a constant-time function to avoid timing attacks.|ប្រៀបធៀបសម្ងាត់ និងហត្ថលេខាដោយអនុគមន៍ constant-time ដើម្បីជៀសវាងការវាយប្រហារពេលវេលា។||
Brute-force protection|Rate-limit login and token endpoints, add lockouts or progressive delays, return the same error for unknown user and wrong password.|កំណត់អត្រា endpoint ចូលគណនី និង token បន្ថែម lockout ឬការពន្យាបន្តិចម្តងៗ ត្រឡប់កំហុសដូចគ្នាសម្រាប់អ្នកប្រើមិនស្គាល់ និងពាក្យសម្ងាត់ខុស។||
401 responses|Send WWW-Authenticate with the scheme and a stable error body; do not reveal whether an account exists.|ផ្ញើ WWW-Authenticate ជាមួយ scheme និង body កំហុសស្ថិរភាព កុំបង្ហាញថាគណនីមានឬអត់។||rfc9110#section-11.6.1
`),
  ),
];

export const authzSections: RefSection[] = [
  sec(
    "models",
    "Authorization models",
    "ម៉ូដែលការអនុញ្ញាត",
    table(`
RBAC|Role-based: users get roles (admin, editor), roles hold permissions. Simple and auditable; explodes with many fine-grained roles.|ផ្អែកលើតួនាទី៖ អ្នកប្រើទទួលតួនាទី (admin, editor) តួនាទីកាន់សិទ្ធិ។ សាមញ្ញ និងអាចសវនកម្ម ផ្ទុះពេលមានតួនាទីលម្អិតច្រើន។|@PreAuthorize("hasRole('ADMIN')")|https://csrc.nist.gov/projects/role-based-access-control
ABAC|Attribute-based: decisions use attributes of subject, resource, action and environment (department, owner, time, IP). Flexible; needs a policy engine (OPA, Cedar, XACML).|ផ្អែកលើ attribute៖ ការសម្រេចចិត្តប្រើ attribute នៃ subject, resource, action និងបរិស្ថាន (ផ្នែក ម្ចាស់ ពេលវេលា IP)។ បត់បែន ត្រូវការ policy engine (OPA, Cedar, XACML)។|resource.owner == user.id|https://csrc.nist.gov/pubs/sp/800/162/upd2/final
ReBAC|Relationship-based (Zanzibar, OpenFGA, SpiceDB): access follows relations such as owner, member, parent folder.|ផ្អែកលើទំនាក់ទំនង (Zanzibar, OpenFGA, SpiceDB)៖ ការចូលតាមទំនាក់ទំនងដូចជា ម្ចាស់ សមាជិក ថតមេ។||https://openfga.dev/
ACL|Per-resource list of principals and permissions; precise but hard to manage at scale.|បញ្ជីអ្នកប្រើ និងសិទ្ធិក្នុងមួយ resource ច្បាស់លាស់ ប៉ុន្តែពិបាកគ្រប់គ្រងលើមាត្រដ្ឋានធំ។||
Scopes|OAuth scopes limit what a token may do (orders:read, orders:write). They narrow the app's rights; the user's own permissions still apply.|OAuth scope កំណត់អ្វីដែល token អាចធ្វើ (orders:read, orders:write)។ វាកំណត់សិទ្ធិកម្មវិធី សិទ្ធិផ្ទាល់ខ្លួនរបស់អ្នកប្រើនៅតែអនុវត្ត។|scope=orders:read profile|rfc6749#section-3.3
Claims and roles in JWT|Roles and scopes may travel as claims (scope, roles, permissions). Authorise on the server for each request; do not trust client-side checks.|តួនាទី និង scope អាចធ្វើដំណើរជា claim (scope, roles, permissions)។ អនុញ្ញាតនៅម៉ាស៊ីនមេសម្រាប់រាល់សំណើ កុំជឿការត្រួតពិនិត្យខាង client។||rfc9068
`),
  ),
  sec(
    "practice",
    "Practice and pitfalls",
    "ការអនុវត្ត និងចំណុចខុស",
    table(`
Object-level checks|On every id in the URL or body verify the caller may access that object (BOLA/IDOR, OWASP API1). Filter queries by tenant/owner in the data layer.|លើគ្រប់ id ក្នុង URL ឬ body ផ្ទៀងផ្ទាត់ថាអ្នកហៅអាចចូល object នោះ (BOLA/IDOR, OWASP API1)។ ត្រងសំណួរតាម tenant/owner ក្នុងស្រទាប់ទិន្នន័យ។|WHERE id = :id AND owner_id = :user|https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/
Function-level checks|Gate admin and privileged endpoints separately; do not rely on hiding URLs (API5).|ទ្វារ endpoint admin និងមានសិទ្ធិដាច់ដោយឡែក កុំពឹងលើការលាក់ URL (API5)។||https://owasp.org/API-Security/editions/2023/en/0xa5-broken-function-level-authorization/
Property-level checks|Return and accept only fields the caller may see or set; prevents mass assignment and data exposure (API3).|ត្រឡប់ និងទទួលតែវាលដែលអ្នកហៅអាចមើល ឬកំណត់ ការពារ mass assignment និងការលេចទិន្នន័យ (API3)។||https://owasp.org/API-Security/editions/2023/en/0xa3-broken-object-property-level-authorization/
Deny by default|Start with no access, grant explicitly, and fail closed when the policy engine is unavailable.|ចាប់ផ្ដើមដោយគ្មានការចូល ផ្តល់ដោយច្បាស់លាស់ ហើយបរាជ័យបិទពេល policy engine មិនអាចប្រើបាន។||
Central policy|Enforce in one place (gateway filter, Spring Security, OPA sidecar) and test it with a permission matrix of role x endpoint x expected status.|អនុវត្តនៅកន្លែងតែមួយ (gateway filter, Spring Security, OPA sidecar) ហើយសាកល្បងជាមួយតារាងសិទ្ធិ តួនាទី x endpoint x ស្ថានភាពរំពឹង។||https://www.openpolicyagent.org/docs
Multi-tenancy|Carry the tenant id from the token, never from a client-supplied parameter; add tenant to every query and cache key.|ផ្ទុក tenant id ពី token មិនមែនពីប៉ារ៉ាម៉ែត្រ client ផ្តល់ទេ បន្ថែម tenant ទៅរាល់សំណួរ និង cache key។||
Audit|Log who did what to which object and the decision (allow/deny) without logging secrets.|កត់ត្រាអ្នកណាធ្វើអ្វីលើ object ណា និងការសម្រេចចិត្ត (allow/deny) ដោយមិនកត់ត្រាសម្ងាត់។||
Status codes|401 unauthenticated, 403 authenticated but denied, 404 to hide existence of other tenants' objects.|401 មិនបានផ្ទៀងផ្ទាត់ 403 បានផ្ទៀងផ្ទាត់តែត្រូវបានបដិសេធ 404 ដើម្បីលាក់អត្ថិភាព object របស់ tenant ផ្សេង។||rfc9110#section-15.5
`),
  ),
];

export const idempotencySections: RefSection[] = [
  sec(
    "semantics",
    "Idempotency semantics",
    "ន័យ idempotency",
    table(`
Why it matters|Networks fail after the server acted; a client that retries a POST can charge twice. An idempotency key lets the server detect the retry and return the first result.|បណ្តាញបរាជ័យបន្ទាប់ពីម៉ាស៊ីនមេធ្វើសកម្មភាព client ដែលសាកល្បង POST ឡើងវិញអាចគិតប្រាក់ពីរដង។ idempotency key អនុញ្ញាតឲ្យម៉ាស៊ីនមេរកឃើញការសាកល្បងឡើងវិញ ហើយត្រឡប់លទ្ធផលដំបូង។||rfc9110#section-9.2.2
Method idempotency|GET, HEAD, OPTIONS, PUT and DELETE are idempotent by definition; POST and PATCH are not.|GET, HEAD, OPTIONS, PUT និង DELETE គឺ idempotent តាមនិយមន័យ POST និង PATCH មិនមែនទេ។||rfc9110#section-9.2.2
Idempotency-Key header|IETF draft (draft-ietf-httpapi-idempotency-key-header): the client sends a unique key (UUID v4) in a header; the field is an sf-string. Not yet an RFC, but the de facto pattern of Stripe and others.|សេចក្តីព្រាង IETF៖ client ផ្ញើ key តែមួយ (UUID v4) ក្នុង header វាលជា sf-string។ មិនទាន់ជា RFC ប៉ុន្តែជាលំនាំ de facto របស់ Stripe និងផ្សេងទៀត។|Idempotency-Key: "8e03978e-40d5-43e8-bc93-6894a57f9324"|https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/
Server behaviour|First request: store key + request fingerprint, process, save the response. Same key and same payload: replay the saved response. Same key with a different payload: 422 Unprocessable Content. Same key still in flight: 409 Conflict.|សំណើដំបូង៖ រក្សាទុក key + fingerprint សំណើ ដំណើរការ រក្សាទុកការឆ្លើយតប។ key ដូចគ្នា និង payload ដូចគ្នា៖ replay ការឆ្លើយតបដែលបានរក្សាទុក។ key ដូចគ្នាតែ payload ខុស៖ 422។ key ដូចគ្នានៅកំពុងដំណើរការ៖ 409។||https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/
Missing key|When a key is required, answer 400 with a problem detail explaining it.|ពេលតម្រូវ key ឆ្លើយ 400 ជាមួយ problem detail ដែលពន្យល់។||rfc9457
Key lifetime|Keep keys for 24 hours (Stripe) or longer; expired keys may be reused, so say so in the docs.|រក្សា key 24 ម៉ោង (Stripe) ឬយូរជាង key ផុតកំណត់អាចប្រើឡើងវិញ ដូច្នេះប្រាប់ក្នុងឯកសារ។||https://docs.stripe.com/api/idempotent_requests
Scope|Scope the key per authenticated principal (and endpoint), so two tenants cannot collide or probe each other.|កំណត់វិសាលភាព key ក្នុងមួយ principal ដែលបានផ្ទៀងផ្ទាត់ (និង endpoint) ដូច្នេះ tenant ពីរមិនអាចប៉ះទង្គិច ឬស៊ើបអង្កេតគ្នា។||
Atomic storage|Insert the key with a unique constraint in the same database transaction as the side effect, or use a lock; otherwise two concurrent requests both succeed.|បញ្ចូល key ជាមួយ unique constraint ក្នុងប្រតិបត្តិការមូលដ្ឋានទិន្នន័យដូចគ្នាជាមួយផលរំខាន ឬប្រើ lock បើមិនដូច្នោះសំណើស្របគ្នាពីរជោគជ័យទាំងពីរ។||
Natural idempotency|Prefer PUT with a client-chosen id, unique business keys (order number) or conditional requests (If-None-Match: *) when you can.|ចូលចិត្ត PUT ជាមួយ id ដែល client ជ្រើស business key តែមួយ (លេខបញ្ជាទិញ) ឬសំណើមានលក្ខខណ្ឌ (If-None-Match: *) ពេលអាច។|PUT /orders/ord-2026-001|rfc9110#section-13.1.2
Client retries|Retry on network errors, 408, 429, 5xx with exponential backoff and jitter, always reusing the same key; do not retry other 4xx.|សាកល្បងឡើងវិញលើកំហុសបណ្តាញ 408, 429, 5xx ជាមួយ exponential backoff និង jitter ប្រើ key ដដែលជានិច្ច កុំសាកល្បង 4xx ផ្សេងទៀត។||https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/
`),
  ),
];

export const rateLimitSections: RefSection[] = [
  sec(
    "algorithms",
    "Algorithms",
    "ក្បួនដោះស្រាយ",
    table(`
Fixed window|Count requests per calendar window (100 per minute) and reset. Cheap, but a burst at a window edge can allow 2x the limit.|រាប់សំណើក្នុងមួយបង្អួចកាលវិភាគ (100 ក្នុងមួយនាទី) ហើយកំណត់ឡើងវិញ។ ថោក ប៉ុន្តែ burst នៅគែមបង្អួចអាចអនុញ្ញាត 2 ដងនៃដែនកំណត់។||
Sliding window log|Store timestamps of recent requests; exact but memory-heavy.|រក្សាទុកត្រាពេលវេលានៃសំណើថ្មីៗ ច្បាស់លាស់ប៉ុន្តែប្រើអង្គចងចាំច្រើន។||
Sliding window counter|Weighted blend of current and previous window counters; good accuracy with two counters per key.|ការលាយទម្ងន់នៃអ្នករាប់បង្អួចបច្ចុប្បន្ន និងមុន ភាពត្រឹមត្រូវល្អជាមួយអ្នករាប់ពីរក្នុងមួយ key។||
Token bucket|Bucket refills at a steady rate up to a capacity; each request takes a token. Allows controlled bursts; used by AWS, Stripe, nginx limit_req with burst.|ធុងបំពេញឡើងវិញក្នុងអត្រាថេរដល់សមត្ថភាព សំណើនីមួយៗយក token។ អនុញ្ញាត burst ដែលគ្រប់គ្រង ប្រើដោយ AWS, Stripe, nginx limit_req ជាមួយ burst។||https://en.wikipedia.org/wiki/Token_bucket
Leaky bucket|Requests enter a queue drained at a constant rate: smooths traffic, no bursts (nginx limit_req without nodelay).|សំណើចូលជួរដែលហូរចេញក្នុងអត្រាថេរ៖ ធ្វើឲ្យចរាចរណ៍រលោង គ្មាន burst (nginx limit_req គ្មាន nodelay)។||https://nginx.org/en/docs/http/ngx_http_limit_req_module.html
Concurrency limit|Cap in-flight requests per client or service (bulkhead) rather than a rate; protects slow endpoints.|កំណត់សំណើកំពុងដំណើរការក្នុងមួយ client ឬសេវាកម្ម (bulkhead) ជំនួសអត្រា ការពារ endpoint យឺត។||
Distributed counting|Use Redis (INCR + EXPIRE, or a Lua script) or the gateway's shared store; accept small over-admission to avoid a single point of latency.|ប្រើ Redis (INCR + EXPIRE ឬស្គ្រីប Lua) ឬកន្លែងផ្ទុករួមរបស់ gateway ទទួលយកការអនុញ្ញាតលើសបន្តិចបន្តួចដើម្បីជៀស latency ចំណុចតែមួយ។||https://redis.io/glossary/rate-limiting/
`),
  ),
  sec(
    "headers",
    "Headers and responses",
    "header និងការឆ្លើយតប",
    table(`
429 Too Many Requests|The standard rejection (RFC 6585); include Retry-After and a problem detail. Some APIs use 503 for global overload.|ការបដិសេធស្តង់ដារ (RFC 6585) រួមបញ្ចូល Retry-After និង problem detail។ API ខ្លះប្រើ 503 សម្រាប់ការផ្ទុកលើសសកល។|HTTP/1.1 429 Too Many Requests|rfc6585#section-4
Retry-After|Seconds (Retry-After: 30) or an HTTP date. Clients must honour it and add jitter.|វិនាទី (Retry-After: 30) ឬកាលបរិច្ឆេទ HTTP។ client ត្រូវគោរព ហើយបន្ថែម jitter។|Retry-After: 30|rfc9110#section-10.2.3
RateLimit fields|IETF draft: RateLimit-Policy: 100;w=60 and RateLimit: limit=100, remaining=42, reset=30. Older de facto: X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset (GitHub uses epoch seconds).|សេចក្តីព្រាង IETF៖ RateLimit-Policy: 100;w=60 និង RateLimit: limit=100, remaining=42, reset=30។ de facto ចាស់ជាង៖ X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset (GitHub ប្រើ epoch វិនាទី)។|RateLimit: limit=100, remaining=42, reset=30|https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/
Return headers on success too|Send quota headers on every response so clients can pace themselves before hitting 429.|ផ្ញើ header quota លើគ្រប់ការឆ្លើយតប ដើម្បីឲ្យ client កំណត់ល្បឿនមុនប៉ះ 429។||
Key choice|Limit by API key / user for authenticated calls, by IP (careful with NAT and X-Forwarded-For spoofing) for anonymous ones, and per endpoint cost for expensive operations.|កំណត់តាម API key / អ្នកប្រើសម្រាប់ការហៅផ្ទៀងផ្ទាត់ តាម IP (ប្រយ័ត្ន NAT និងការក្លែង X-Forwarded-For) សម្រាប់អនាមិក និងតាមតម្លៃ endpoint សម្រាប់ប្រតិបត្តិការថ្លៃ។||
Tiers|Different quotas per plan; document burst vs sustained limits and daily caps.|quota ខុសគ្នាតាមផែនការ ចងក្រងឯកសារដែនកំណត់ burst ធៀប sustained និងពិដានប្រចាំថ្ងៃ។||
Client backoff|Exponential backoff with full jitter: sleep = random(0, min(cap, base * 2^attempt)).|exponential backoff ជាមួយ full jitter៖ sleep = random(0, min(cap, base * 2^attempt))។||https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/
Where to enforce|Edge/gateway for coarse limits, service level for business quotas; always protect login, password reset and search endpoints.|edge/gateway សម្រាប់ដែនកំណត់រដុប កម្រិតសេវាកម្មសម្រាប់ quota ជំនួញ ការពារ endpoint ចូលគណនី កំណត់ពាក្យសម្ងាត់ឡើងវិញ និងស្វែងរកជានិច្ច។||https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/
`),
  ),
];

export const gatewaySections: RefSection[] = [
  sec(
    "role",
    "What a gateway does",
    "អ្វីដែល gateway ធ្វើ",
    table(`
Routing|Maps public paths and hosts to upstream services; path rewrite, canary and weighted routing, blue/green.|គូសផែនទីផ្លូវសាធារណៈ និង host ទៅសេវាកម្ម upstream សរសេរផ្លូវឡើងវិញ canary និង weighted routing blue/green។||
Authentication offload|Validates JWTs, API keys, mTLS or OAuth introspection once at the edge and forwards identity headers; never trust those headers from outside.|ផ្ទៀងផ្ទាត់ JWT, API key, mTLS ឬ OAuth introspection ម្តងនៅ edge ហើយបញ្ជូន header អត្តសញ្ញាណ មិនត្រូវទុកចិត្ត header ទាំងនោះពីខាងក្រៅ។||
Rate limiting and quotas|Per consumer, per route limits and usage plans.|ដែនកំណត់ក្នុងមួយអ្នកប្រើ ក្នុងមួយ route និងផែនការប្រើ។||
TLS termination|Terminates TLS (and optionally re-encrypts or uses mTLS to upstreams), manages certificates.|បញ្ចប់ TLS (ហើយអាចអ៊ិនគ្រីបឡើងវិញ ឬប្រើ mTLS ទៅ upstream) គ្រប់គ្រងវិញ្ញាបនបត្រ។||
Request/response transformation|Header injection, body mapping, protocol translation (REST to gRPC, WebSocket upgrade), response caching.|ការបញ្ចូល header ការគូសផែនទី body ការបកប្រែពិធីការ (REST ទៅ gRPC, WebSocket upgrade) ការ cache ការឆ្លើយតប។||
Resilience|Timeouts, retries with budgets, circuit breakers, outlier detection, load balancing, health checks.|timeout, retry ជាមួយថវិកា circuit breaker, outlier detection, load balancing, health check។||https://martinfowler.com/bliki/CircuitBreaker.html
Observability|Central access logs, metrics (RED), traces (W3C traceparent) and request ids.|log ចូលកណ្តាល metric (RED) trace (W3C traceparent) និង request id។||https://www.w3.org/TR/trace-context/
Developer portal|Publishes OpenAPI docs, key self-service and changelogs.|ផ្សព្វផ្សាយឯកសារ OpenAPI ការបង្កើត key ដោយខ្លួនឯង និង changelog។||
`),
  ),
  sec(
    "patterns",
    "Patterns and products",
    "លំនាំ និងផលិតផល",
    table(`
Edge gateway|One entry point for all external traffic (north-south). Keep it thin: policy, not business logic.|ចំណុចចូលតែមួយសម្រាប់ចរាចរណ៍ខាងក្រៅទាំងអស់ (north-south)។ រក្សាវាស្តើង៖ គោលនយោបាយ មិនមែនតក្កវិជ្ជាជំនួញ។||
Backend for Frontend (BFF)|One gateway or aggregation service per client type (web, mobile) to shape payloads.|gateway ឬសេវាកម្មប្រមូលផ្តុំមួយក្នុងមួយប្រភេទ client (web, mobile) ដើម្បីរៀបចំ payload។||https://samnewman.io/patterns/architectural/bff/
Service mesh|East-west traffic between services handled by sidecars (Istio, Linkerd): mTLS, retries, telemetry. Complements, not replaces, an edge gateway.|ចរាចរណ៍ east-west រវាងសេវាកម្មដោះស្រាយដោយ sidecar (Istio, Linkerd)៖ mTLS, retry, telemetry។ បំពេញ មិនជំនួស edge gateway។||
Kong|Nginx/OpenResty based, plugins (auth, rate limiting), declarative config (decK) or Kubernetes Ingress.|ផ្អែកលើ Nginx/OpenResty plugin (auth, rate limiting) config ប្រកាស (decK) ឬ Kubernetes Ingress។||https://docs.konghq.com/
Spring Cloud Gateway|JVM, reactive; routes defined by predicates and filters in YAML or Java DSL.|JVM, reactive; route កំណត់ដោយ predicate និង filter ក្នុង YAML ឬ Java DSL។|spring.cloud.gateway.routes[0].uri=lb://orders|https://docs.spring.io/spring-cloud-gateway/reference/
Envoy / Istio gateway|L7 proxy configured via xDS; HTTP/2, gRPC, WebSocket, rich filters.|L7 proxy កំណត់តាម xDS; HTTP/2, gRPC, WebSocket, filter សម្បូរបែប។||https://www.envoyproxy.io/docs/envoy/latest/
NGINX / Traefik / APISIX|Reverse proxies with routing and limits; Traefik and APISIX add dynamic config and plugins.|reverse proxy ជាមួយ routing និងដែនកំណត់ Traefik និង APISIX បន្ថែម config ថាមវន្ត និង plugin។||https://nginx.org/en/docs/
Managed gateways|AWS API Gateway, Azure API Management, Google Apigee: usage plans, portals, WAF integration, per-call pricing.|AWS API Gateway, Azure API Management, Google Apigee៖ ផែនការប្រើ portal ការរួមបញ្ចូល WAF តម្លៃក្នុងមួយការហៅ។||
Pitfalls|A single point of failure (run several replicas), business logic creep, the gateway trusting inbound identity headers, and large request buffering without size limits.|ចំណុចបរាជ័យតែមួយ (ដំណើរការ replica ច្រើន) តក្កវិជ្ជាជំនួញរីក gateway ទុកចិត្ត header អត្តសញ្ញាណចូល និង buffer សំណើធំដោយគ្មានដែនកំណត់ទំហំ។||
`),
  ),
];
