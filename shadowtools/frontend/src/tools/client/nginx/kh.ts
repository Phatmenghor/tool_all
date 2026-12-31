/* Khmer mode for the Nginx tools: the prose of every result (report titles, verdicts, findings with their explanations and fixes,
   table headings, chart labels, notes, tester and reference lines) is Khmer. Applied once for every tool in index.ts / scan.ts
   (khResult); the nginx configuration itself, directives, headers, commands, evidence, numbers and anything not in the dictionary
   stay as they are, and English output is returned untouched (same object). */
import { FileOut, TextOut, type EngineResult } from "../shared/report";
import { ISSUE_CATALOG } from "./validator";

export const khActive = (): boolean => typeof document !== "undefined" && /^(km|kh)/i.test(document.documentElement.lang);

const EXACT: Record<string, string> = {
  "Fix the application (queries, external calls) or scale the workers":
    "កែបញ្ហាក្នុងកម្មវិធី (សំណួរទៅមូលដ្ឋានទិន្នន័យ ការហៅទៅសេវាខាងក្រៅ) ឬបង្កើនចំនួន worker",
  "nginx 1.25+ with http_v3_module: listen 443 quic reuseport; add_header Alt-Svc 'h3=\":443\"; ma=86400'; and open UDP 443.":
    "nginx 1.25+ ជាមួយ http_v3_module: listen 443 quic reuseport; add_header Alt-Svc 'h3=\":443\"; ma=86400'; ហើយបើកច្រក UDP 443។",
  // report titles and verdicts
  "Access log analysis": "ការវិភាគ access log",
  "Content Security Policy": "Content Security Policy",
  "Cookie security": "សុវត្ថិភាព cookie",
  "Error log analysis": "ការវិភាគ error log",
  "HTTP status code analysis": "ការវិភាគកូដស្ថានភាព HTTP",
  "IP traffic analysis": "ការវិភាគចរាចរតាម IP",
  "Localhost / internal headers": "header localhost / ខាងក្នុង",
  "Nginx error troubleshooter": "ឧបករណ៍ដោះស្រាយកំហុស Nginx",
  "Nginx stub_status analysis": "ការវិភាគ stub_status របស់ Nginx",
  "Nginx version": "កំណែ Nginx",
  "Request traffic analysis": "ការវិភាគចរាចរសំណើ",
  "Response time analysis": "ការវិភាគពេលវេលាឆ្លើយតប",
  "Security headers": "header សុវត្ថិភាព",
  "Suspicious request analysis": "ការវិភាគសំណើគួរឱ្យសង្ស័យ",
  "Upstream response analysis": "ការវិភាគការឆ្លើយតបរបស់ upstream",
  "Cookie problems found": "រកឃើញបញ្ហា cookie",
  "Error status codes found": "រកឃើញកូដស្ថានភាពកំហុស",
  "Errors found in nginx error log": "រកឃើញកំហុសក្នុង error log របស់ nginx",
  "Errors found in the pasted text": "រកឃើញកំហុសក្នុងអត្ថបទដែលបានបិទភ្ជាប់",
  "Header problems found": "រកឃើញបញ្ហា header",
  "IP traffic analyzed": "បានវិភាគចរាចរតាម IP",
  "Issues found in access log": "រកឃើញបញ្ហាក្នុង access log",
  "Nginx status looks healthy": "ស្ថានភាព Nginx មើលទៅល្អ",
  "Policy has weaknesses": "គោលការណ៍មានចំណុចខ្សោយ",
  "Security header problems found": "រកឃើញបញ្ហា header សុវត្ថិភាព",
  "Slow requests or timeouts detected": "រកឃើញសំណើយឺត ឬអស់ពេល",
  "Suspicious requests detected in access log": "រកឃើញសំណើគួរឱ្យសង្ស័យក្នុង access log",
  "The nginx version needs attention": "កំណែ nginx ត្រូវការការយកចិត្តទុកដាក់",
  "Traffic profile computed": "បានគណនាទម្រង់ចរាចរ",
  "Upstream errors or retries detected": "រកឃើញកំហុស ឬការសាកល្បងម្តងទៀតរបស់ upstream",
  // notes
  "Automatic scanning of localhost and private networks is not provided: it would need a local agent or browser extension. Run the commands on your machine and paste the output.":
    "មិនមានការស្កេនស្វ័យប្រវត្តិនៃ localhost និងបណ្តាញឯកជនទេ ព្រោះត្រូវការ agent មូលដ្ឋាន ឬកម្មវិធីបន្ថែមកម្មវិធីរុករក។ សូមដំណើរការពាក្យបញ្ជានៅលើម៉ាស៊ីនរបស់អ្នក ហើយបិទភ្ជាប់លទ្ធផល។",
  "HSTS is skipped for localhost checks because it only applies to HTTPS.": "HSTS ត្រូវបានរំលងសម្រាប់ localhost ព្រោះវាអនុវត្តតែលើ HTTPS ប៉ុណ្ណោះ។",
  "Matching uses a bundled pattern database (no network, nothing uploaded). Fixes are the common ones; always check the quoted path, host and upstream in your own line.":
    "ការផ្គូផ្គងប្រើមូលដ្ឋានទិន្នន័យគំរូដែលភ្ជាប់មកជាមួយ (គ្មានបណ្តាញ គ្មានអ្វីត្រូវបានផ្ទុកឡើង)។ ដំណោះស្រាយជាធម្មតា ដូច្នេះសូមពិនិត្យផ្លូវ host និង upstream ក្នុងបន្ទាត់របស់អ្នកជានិច្ច។",
  "Parsed locally in your browser from pasted text; nothing was uploaded.":
    "បានអានក្នុងកម្មវិធីរុករករបស់អ្នកពីអត្ថបទដែលបានបិទភ្ជាប់ គ្មានអ្វីត្រូវបានផ្ទុកឡើងទេ។",
  "Parsed on this device from the pasted text. Nothing was sent anywhere.":
    "បានអានលើឧបករណ៍នេះពីអត្ថបទដែលបានបិទភ្ជាប់ គ្មានអ្វីត្រូវបានផ្ញើទៅកន្លែងណាទេ។",
  "Parsed stub_status metrics locally in your browser.": "បានអានមេត្រិក stub_status ក្នុងកម្មវិធីរុករករបស់អ្នក។",
  "To force flags on cookies from an upstream app: proxy_cookie_flags ~ secure httponly samesite=lax; (nginx 1.19.3+).":
    "ដើម្បីបង្ខំ flag លើ cookie ពីកម្មវិធី upstream៖ proxy_cookie_flags ~ secure httponly samesite=lax; (nginx 1.19.3+)។",
  // table / chart headings and labels
  Attempts: "ការសាកល្បង",
  Avg: "មធ្យម",
  Bandwidth: "កម្រិតបញ្ជូន",
  Category: "ប្រភេទ",
  "Client IP": "IP អតិថិជន",
  Count: "ចំនួន",
  Directive: "directive",
  Domain: "ដែន",
  "Errors (4xx/5xx)": "កំហុស (4xx/5xx)",
  "Failed before retry": "បរាជ័យមុនសាកល្បងម្តងទៀត",
  "HTTP status": "ស្ថានភាព HTTP",
  Header: "Header",
  Kind: "ប្រភេទ",
  "Lifetime (days)": "អាយុកាល (ថ្ងៃ)",
  Line: "បន្ទាត់",
  Lines: "បន្ទាត់",
  Max: "អតិបរមា",
  Meaning: "អត្ថន័យ",
  Method: "វិធីសាស្ត្រ",
  Metric: "រង្វាស់",
  Name: "ឈ្មោះ",
  Note: "កំណត់ចំណាំ",
  Path: "ផ្លូវ",
  Protocol: "ពិធីការ",
  Requests: "សំណើ",
  Severity: "កម្រិតធ្ងន់ធ្ងរ",
  Share: "ចំណែក",
  Sources: "ប្រភព",
  Status: "ស្ថានភាព",
  "Suspicious hits": "ចំនួនគួរឱ្យសង្ស័យ",
  Time: "ពេលវេលា",
  "Top path": "ផ្លូវកំពូល",
  Upstream: "Upstream",
  "Upstream support": "ការគាំទ្រ upstream",
  Value: "តម្លៃ",
  Cookies: "Cookie",
  "HTTP methods": "វិធីសាស្ត្រ HTTP",
  "HTTP protocols": "ពិធីការ HTTP",
  "Header values": "តម្លៃ header",
  Headers: "Header",
  "Lines by severity": "បន្ទាត់តាមកម្រិតធ្ងន់ធ្ងរ",
  "Matched error kinds": "ប្រភេទកំហុសដែលត្រូវគ្នា",
  "Parsed directives": "directive ដែលបានអាន",
  "Release lines": "ខ្សែកំណែចេញផ្សាយ",
  "Slowest endpoints (by max time)": "ចំណុចបញ្ចប់យឺតបំផុត (តាមពេលអតិបរមា)",
  "Slowest individual requests": "សំណើនីមួយៗដែលយឺតបំផុត",
  "Status code breakdown": "ការបែងចែកកូដស្ថានភាព",
  "Status codes": "កូដស្ថានភាព",
  "Top client IPs": "IP អតិថិជនកំពូល",
  "Top client IPs in errors": "IP អតិថិជនកំពូលក្នុងកំហុស",
  "Top paths": "ផ្លូវកំពូល",
  "Top paths by bandwidth": "ផ្លូវកំពូលតាមកម្រិតបញ្ជូន",
  "Top suspicious client IPs": "IP អតិថិជនគួរឱ្យសង្ស័យកំពូល",
  "Top upstreams in errors": "upstream កំពូលក្នុងកំហុស",
  "Top user agents": "user agent កំពូល",
  "Upstream servers": "ម៉ាស៊ីនមេ upstream",
  "stub_status counters": "ឧបករណ៍រាប់ stub_status",
  "Active connection states": "ស្ថានភាពការតភ្ជាប់សកម្ម",
  "Error log lines by severity": "បន្ទាត់ error log តាមកម្រិតធ្ងន់ធ្ងរ",
  "Errors by kind": "កំហុសតាមប្រភេទ",
  "Requests by status class": "សំណើតាមថ្នាក់ស្ថានភាព",
  "Requests over time (UTC)": "សំណើតាមពេលវេលា (UTC)",
  "Response time distribution": "ការចែកចាយពេលវេលាឆ្លើយតប",
  "Responses by status class": "ការឆ្លើយតបតាមថ្នាក់ស្ថានភាព",
  Reading: "កំពុងអាន",
  Waiting: "កំពុងរង់ចាំ",
  Writing: "កំពុងសរសេរ",
  "Active connections": "ការតភ្ជាប់សកម្ម",
  "Requests per connection": "សំណើក្នុងមួយការតភ្ជាប់",
  "(not set)": "(មិនបានកំណត់)",
  "Current mainline: new features, fixes land here first.": "mainline បច្ចុប្បន្ន៖ មុខងារថ្មី និងការជួសជុលចូលនៅទីនេះមុនគេ។",
  "Current stable: only critical fixes are backported.": "stable បច្ចុប្បន្ន៖ មានតែការជួសជុលសំខាន់ៗប៉ុណ្ណោះដែលត្រូវបាន backport។",
  "Previous stable: no more upstream fixes.": "stable មុន៖ គ្មានការជួសជុលពី upstream ទៀតទេ។",
  "End of life (Ubuntu 20.04 ships it; the distribution patches it).": "ផុតកំណត់ការគាំទ្រ (Ubuntu 20.04 ភ្ជាប់មកជាមួយ ហើយចែកចាយជួសជុលវា)។",
  // command groups
  "Headers only": "header តែប៉ុណ្ណោះ",
  "Headers only (PowerShell 7)": "header តែប៉ុណ្ណោះ (PowerShell 7)",
  "Headers only (Windows PowerShell)": "header តែប៉ុណ្ណោះ (Windows PowerShell)",
  "Verbose with redirects, TLS and timing": "លម្អិត រួមទាំងការបញ្ជូនបន្ត TLS និងពេលវេលា",
  "On the server": "នៅលើម៉ាស៊ីនមេ",
  Any: "ណាមួយ",
  // finding titles
  "Address already in use": "អាសយដ្ឋានកំពុងត្រូវបានប្រើរួចហើយ",
  "File not found": "រកមិនឃើញឯកសារ",
  "Request body too large": "body សំណើធំពេក",
  "SSL handshake failed": "SSL handshake បរាជ័យ",
  "Unknown directive": "directive មិនស្គាល់",
  "Upstream connection refused": "ការតភ្ជាប់ upstream ត្រូវបានបដិសេធ",
  "Upstream read timeout": "អស់ពេលអានពី upstream",
  "Upstream response buffered to disk": "ការឆ្លើយតបរបស់ upstream ត្រូវបានទុកក្នុងថាស",
  "Client IP distribution looks normal": "ការចែកចាយ IP អតិថិជនមើលទៅធម្មតា",
  "No sharp traffic spikes detected": "មិនរកឃើញការកើនឡើងចរាចរភ្លាមៗទេ",
  "Content-Security-Policy is missing": "បាត់ Content-Security-Policy",
  "Cross-Origin-Opener-Policy is missing": "បាត់ Cross-Origin-Opener-Policy",
  "Cross-Origin-Resource-Policy is missing": "បាត់ Cross-Origin-Resource-Policy",
  "Permissions-Policy is missing": "បាត់ Permissions-Policy",
  "Referrer-Policy is missing": "បាត់ Referrer-Policy",
  "X-Content-Type-Options is missing": "បាត់ X-Content-Type-Options",
  "X-Content-Type-Options: nosniff": "X-Content-Type-Options: nosniff",
  "HSTS does not cover subdomains": "HSTS មិនគ្របដណ្តប់ដែនរងទេ",
  "No clickjacking protection (X-Frame-Options / frame-ancestors)": "គ្មានការការពារ clickjacking (X-Frame-Options / frame-ancestors)",
  "No violation reporting": "គ្មានការរាយការណ៍ការរំលោភ",
  "Server header reveals the version": "header Server បង្ហាញកំណែ",
  "X-Powered-By reveals the technology": "X-Powered-By បង្ហាញបច្ចេកវិទ្យា",
  "base-uri is missing": "បាត់ base-uri",
  "form-action is missing": "បាត់ form-action",
  "img-src allows any host (*)": "img-src អនុញ្ញាតគ្រប់ host (*)",
  "script-src allows any host (*)": "script-src អនុញ្ញាតគ្រប់ host (*)",
  "script-src allows 'unsafe-inline'": "script-src អនុញ្ញាត 'unsafe-inline'",
  "style-src allows 'unsafe-inline'": "style-src អនុញ្ញាត 'unsafe-inline'",
  "object-src is not 'none'": "object-src មិនមែន 'none' ទេ",
  "upgrade-insecure-requests is not set": "មិនបានកំណត់ upgrade-insecure-requests",
  "stub_status counters look healthy": "ឧបករណ៍រាប់ stub_status មើលទៅល្អ",
  "CVE-2021-23017: Resolver off-by-one (DNS response) can crash or compromise a worker":
    "CVE-2021-23017: Resolver off-by-one (ការឆ្លើយតប DNS) អាចធ្វើឱ្យ worker គាំង ឬត្រូវបានគ្រប់គ្រង",
  "CVE-2022-41741: ngx_http_mp4_module memory corruption": "CVE-2022-41741: ngx_http_mp4_module ធ្វើឱ្យអង្គចងចាំខូច",
  "CVE-2024-7347: ngx_http_mp4_module worker over-read": "CVE-2024-7347: ngx_http_mp4_module worker អានលើសដែនកំណត់",
  "CVE-2025-23419: TLS session resumption can bypass client certificate checks across servers":
    "CVE-2025-23419: ការបន្ត TLS session អាចរំលងការត្រួតពិនិត្យវិញ្ញាបនបត្រអតិថិជនរវាងម៉ាស៊ីនមេ",
  "CVE-2025-53859: ngx_mail_smtp_module memory disclosure": "CVE-2025-53859: ngx_mail_smtp_module លេចធ្លាយអង្គចងចាំ",
  // finding details
  "A client failed the TLS handshake: unsupported protocol, no shared cipher, bad client cert or a plain HTTP request on a TLS port.":
    "អតិថិជនបរាជ័យក្នុង TLS handshake៖ ពិធីការមិនគាំទ្រ គ្មាន cipher រួម វិញ្ញាបនបត្រអតិថិជនមិនត្រឹមត្រូវ ឬសំណើ HTTP ធម្មតាទៅកាន់ច្រក TLS។",
  "A directive is misspelled, belongs to a module that is not compiled in, or is newer than your nginx.":
    "directive សរសេរខុស ជារបស់ module ដែលមិនបានចងក្រងចូល ឬថ្មីជាង nginx របស់អ្នក។",
  "A request body is bigger than client_max_body_size (default 1m): file uploads. Visitors usually see HTTP 413.":
    "body សំណើធំជាង client_max_body_size (លំនាំដើម 1m) ជាទូទៅពេលផ្ទុកឡើងឯកសារ។ អ្នកទស្សនាច្រើនតែឃើញ HTTP 413។",
  "A wildcard source lets content load from anywhere, including attacker-controlled hosts.":
    "ប្រភព wildcard អនុញ្ញាតឱ្យផ្ទុកមាតិកាពីគ្រប់ទីកន្លែង រួមទាំង host ដែលអ្នកវាយប្រហារគ្រប់គ្រង។",
  "An injected <base> tag can redirect every relative script URL to an attacker host.":
    "tag <base> ដែលត្រូវបានចាក់បញ្ចូលអាចបញ្ជូន URL script ទាក់ទងទាំងអស់ទៅ host របស់អ្នកវាយប្រហារ។",
  "Another process (often another nginx, Apache or a container) already listens on that port.":
    "ដំណើរការមួយទៀត (ច្រើនតែ nginx ផ្សេង Apache ឬ container) កំពុងស្តាប់ច្រកនោះរួចហើយ។",
  "Any injected inline script runs, which defeats the main purpose of CSP against XSS.":
    "script ក្នុងបន្ទាត់ណាដែលត្រូវបានចាក់បញ្ចូលនឹងដំណើរការ ដែលបំផ្លាញគោលបំណងចម្បងរបស់ CSP ប្រឆាំង XSS។",
  "Attackers use the version to pick known exploits.": "អ្នកវាយប្រហារប្រើកំណែដើម្បីជ្រើសរើសការកេងប្រវ័ញ្ចដែលស្គាល់។",
  "Backends returned 500/502/503/504 errors.": "backend ត្រឡប់កំហុស 500/502/503/504។",
  "Browsers default to Lax, but older ones send the cookie on cross-site requests (CSRF).":
    "កម្មវិធីរុករកលំនាំដើមជា Lax ប៉ុន្តែកម្មវិធីចាស់ៗផ្ញើ cookie លើសំណើឆ្លងគេហទំព័រ (CSRF)។",
  "Browsers may sniff a response as a script or style and run uploaded content as code.":
    "កម្មវិធីរុករកអាចស្មានការឆ្លើយតបជា script ឬ style ហើយដំណើរការមាតិកាដែលបានផ្ទុកឡើងជាកូដ។",
  "Browsers reject the cookie.": "កម្មវិធីរុករកបដិសេធ cookie។",
  "COOP isolates the page from cross-origin pop-ups (protection against XS-Leaks and Spectre-style attacks).":
    "COOP ញែកទំព័រចេញពី pop-up ឆ្លងប្រភព (ការពារ XS-Leaks និងការវាយប្រហារប្រភេទ Spectre)។",
  "CORP stops other sites from loading your resources (images, scripts) cross-origin.":
    "CORP ការពារគេហទំព័រផ្សេងមិនឱ្យផ្ទុកធនធានរបស់អ្នក (រូបភាព script) ឆ្លងប្រភព។",
  "CSP is the main defence that limits the damage of an XSS bug.": "CSP ជាការការពារចម្បងដែលកាត់បន្ថយការខូចខាតនៃកំហុស XSS។",
  "Client probed for secrets, dotfiles, VCS metadata or config backups (.env, .git, wp-config, etc.).":
    "អតិថិជនស៊ើបរកសម្ងាត់ dotfile ទិន្នន័យ VCS ឬឯកសារបម្រុងការកំណត់ (.env, .git, wp-config ។ល។)។",
  "Comma-separated upstream_addr / upstream_status values mean nginx failed on one peer and retried via proxy_next_upstream.":
    "តម្លៃ upstream_addr / upstream_status បំបែកដោយក្បៀស មានន័យថា nginx បរាជ័យលើ peer មួយ ហើយសាកល្បងម្តងទៀតតាម proxy_next_upstream។",
  "Embedded content may request camera, microphone, geolocation and other features.":
    "មាតិកាដែលបានបង្កប់អាចស្នើកាមេរ៉ា មីក្រូហ្វូន ទីតាំង និងមុខងារផ្សេងទៀត។",
  "Full URLs (with tokens or private paths) may be sent to other sites in the Referer header.":
    "URL ពេញ (ជាមួយ token ឬផ្លូវឯកជន) អាចត្រូវបានផ្ញើទៅគេហទំព័រផ្សេងក្នុង header Referer។",
  "Injected forms can post credentials to another host, and default-src does not cover form-action.":
    "ទម្រង់ដែលត្រូវបានចាក់បញ្ចូលអាចបញ្ជូនព័ត៌មានសម្ងាត់ទៅ host ផ្សេង ហើយ default-src មិនគ្របដណ្តប់ form-action ទេ។",
  "Injected styles can leak data or redress the page; it is a smaller risk than for scripts.":
    "style ដែលត្រូវបានចាក់បញ្ចូលអាចធ្វើឱ្យទិន្នន័យលេចធ្លាយ ឬកែរូបរាងទំព័រ ហានិភ័យតិចជាង script។",
  "It advertises the application stack and version.": "វាប្រកាសជង់កម្មវិធី និងកំណែ។",
  "JavaScript can read the cookie, so an XSS bug can steal it.": "JavaScript អាចអាន cookie ដូច្នេះកំហុស XSS អាចលួចវាបាន។",
  "MIME sniffing is disabled.": "ការស្មាន MIME ត្រូវបានបិទ។",
  "Malformed request: bad syntax, oversized header, invalid cookie.": "សំណើខុសទម្រង់៖ វាក្យសម្ព័ន្ធមិនត្រឹមត្រូវ header ធំពេក cookie មិនត្រឹមត្រូវ។",
  "No such resource: wrong path, root/alias mistake, missing try_files.": "គ្មានធនធាននេះ៖ ផ្លូវខុស root/alias ខុស ឬបាត់ try_files។",
  "Optional: it rewrites http:// sub-resource URLs to https://.": "ស្រេចចិត្ត៖ វាសរសេរ URL ធនធានរង http:// ទៅជា https:// ឡើងវិញ។",
  "Other sites can embed the page in an invisible frame and trick users into clicking.":
    "គេហទំព័រផ្សេងអាចបង្កប់ទំព័រក្នុងស៊ុមមើលមិនឃើញ ហើយបោកប្រាស់អ្នកប្រើឱ្យចុច។",
  "Plugins (Flash-style objects) can be used to bypass script restrictions.": "plugin (វត្ថុបែប Flash) អាចត្រូវបានប្រើដើម្បីរំលងការរឹតត្បិត script។",
  "Proxy and topology headers reveal internal addresses.": "header proxy និងរចនាសម្ព័ន្ធបណ្តាញបង្ហាញអាសយដ្ឋានខាងក្នុង។",
  "Request URI attempts to escape the document root using ../ sequences or sensitive OS paths.":
    "URI សំណើព្យាយាមចេញពីថតឫសដោយប្រើ ../ ឬផ្លូវប្រព័ន្ធប្រតិបត្តិការរសើប។",
  "Request URI contains SQL injection syntax (UNION SELECT, boolean tautology, SLEEP/BENCHMARK or stacked query).":
    "URI សំណើមានវាក្យសម្ព័ន្ធ SQL injection (UNION SELECT, boolean tautology, SLEEP/BENCHMARK ឬ stacked query)។",
  "Requests came from a known vulnerability scanner or automated exploit tool.":
    "សំណើមកពីឧបករណ៍ស្កេនភាពងាយរងគ្រោះ ឬឧបករណ៍កេងប្រវ័ញ្ចស្វ័យប្រវត្តិដែលស្គាល់។",
  "Requests clustering at 60 s usually mean nginx hit proxy_read_timeout / fastcgi_read_timeout waiting on an upstream.":
    "សំណើកកកុញនៅ 60 s ជាធម្មតាមានន័យថា nginx ជួប proxy_read_timeout / fastcgi_read_timeout ពេលរង់ចាំ upstream។",
  "Secure, HttpOnly and SameSite are set.": "Secure, HttpOnly និង SameSite ត្រូវបានកំណត់។",
  "Subdomains can still be reached over HTTP and used to plant cookies.": "ដែនរងនៅតែអាចចូលតាម HTTP ហើយប្រើដើម្បីដាក់ cookie។",
  "The application or nginx failed unexpectedly.": "កម្មវិធី ឬ nginx បរាជ័យដោយមិនរំពឹងទុក។",
  "The cookie is also sent over plain HTTP and can be read by anyone on the network.":
    "cookie ក៏ត្រូវបានផ្ញើតាម HTTP ធម្មតា ហើយអ្នកណាក៏អាចអានបានលើបណ្តាញ។",
  "The requested file does not exist at the path built from root/alias (often a wrong root or alias slash). Visitors usually see HTTP 404.":
    "ឯកសារដែលបានស្នើមិនមានក្នុងផ្លូវដែលបង្កើតពី root/alias (ច្រើនតែ root ខុស ឬ alias ខ្វះសញ្ញា /)។ អ្នកទស្សនាច្រើនតែឃើញ HTTP 404។",
  "The response is larger than the proxy buffers, so nginx spooled it to disk.": "ការឆ្លើយតបធំជាង proxy buffer ដូច្នេះ nginx ទុកវាក្នុងថាស។",
  "The upstream accepted the request but did not answer within proxy_read_timeout (default 60s): a slow query, a hung worker or an overloaded app. Visitors usually see HTTP 504.":
    "upstream ទទួលសំណើ ប៉ុន្តែមិនឆ្លើយក្នុង proxy_read_timeout (លំនាំដើម 60s)៖ សំណួរយឺត worker គាំង ឬកម្មវិធីផ្ទុកលើស។ អ្នកទស្សនាច្រើនតែឃើញ HTTP 504។",
  "The upstream refused, reset or sent an invalid response.": "upstream បដិសេធ កំណត់ឡើងវិញ ឬផ្ញើការឆ្លើយតបមិនត្រឹមត្រូវ។",
  "Under 6 months gives little protection; preload needs at least one year.":
    "តិចជាង 6 ខែផ្តល់ការការពារតិចតួច ហើយ preload ត្រូវការយ៉ាងហោចណាស់មួយឆ្នាំ។",
  "Version read from your text.": "កំណែបានអានពីអត្ថបទរបស់អ្នក។",
  "You will not hear about blocked resources or attacks.": "អ្នកនឹងមិនដឹងអំពីធនធានដែលត្រូវបានរារាំង ឬការវាយប្រហារទេ។",
  "nginx reached the host but nothing listens on that address and port: the application is down, crashed, or bound to a different port or interface. Visitors usually see HTTP 502.":
    "nginx ទៅដល់ host ប៉ុន្តែគ្មានអ្វីស្តាប់នៅអាសយដ្ឋាន និងច្រកនោះ៖ កម្មវិធីឈប់ គាំង ឬចងភ្ជាប់ច្រក ឬចំណុចប្រទាក់ផ្សេង។ អ្នកទស្សនាច្រើនតែឃើញ HTTP 502។",
  "Inspect the affected upstream server logs and health checks.": "ពិនិត្យកំណត់ហេតុ និងការត្រួតពិនិត្យសុខភាពរបស់ម៉ាស៊ីនមេ upstream ដែលរងផលប៉ះពាល់។",
  // fixes
  "Add Secure or use SameSite=Lax.": "បន្ថែម Secure ឬប្រើ SameSite=Lax។",
  "Add base-uri 'self' (or 'none').": "បន្ថែម base-uri 'self' (ឬ 'none')។",
  "Add form-action 'self'.": "បន្ថែម form-action 'self'។",
  "Add includeSubDomains if every subdomain supports HTTPS.": "បន្ថែម includeSubDomains ប្រសិនបើគ្រប់ដែនរងគាំទ្រ HTTPS។",
  "Add object-src 'none'.": "បន្ថែម object-src 'none'។",
  "Add report-to (with a Reporting-Endpoints header) or report-uri.": "បន្ថែម report-to (ជាមួយ header Reporting-Endpoints) ឬ report-uri។",
  "Add upgrade-insecure-requests if the site is HTTPS only.": "បន្ថែម upgrade-insecure-requests ប្រសិនបើគេហទំព័រប្រើតែ HTTPS។",
  "Check application logs and stack traces for unhandled exceptions.": "ពិនិត្យកំណត់ហេតុកម្មវិធី និង stack trace រកការលើកលែងដែលមិនបានគ្រប់គ្រង។",
  "Check malformed client requests, large headers/cookies or traversal probes.": "ពិនិត្យសំណើអតិថិជនខុសទម្រង់ header/cookie ធំ ឬការស៊ើបរក traversal។",
  "Check that the upstream service is running and reachable from nginx.": "ពិនិត្យថាសេវា upstream កំពុងដំណើរការ ហើយ nginx អាចចូលដល់។",
  "Check the failing peer's health, timeouts and max_fails / fail_timeout settings.":
    "ពិនិត្យសុខភាព រយៈពេលអស់ម៉ោង និងការកំណត់ max_fails / fail_timeout របស់ peer ដែលបរាជ័យ។",
  "Check top 404/400 paths with the HTTP Status Code Analyzer or Suspicious Request Analyzer.":
    "ពិនិត្យផ្លូវ 404/400 កំពូលដោយ HTTP Status Code Analyzer ឬ Suspicious Request Analyzer។",
  "Ensure nginx alias/root blocks do not expose parent directories and keep merge_slashes on.":
    "ធានាថា alias/root របស់ nginx មិនបង្ហាញថតមេ ហើយរក្សា merge_slashes ឱ្យបើក។",
  "Fix broken links, missing assets or filter out scanner probes.": "ជួសជុលតំណខូច ធនធានបាត់ ឬត្រងការស៊ើបរកដោយឧបករណ៍ស្កេន។",
  "Inspect error.log and upstream health for 500/502/503/504 responses.": "ពិនិត្យ error.log និងសុខភាព upstream សម្រាប់ការឆ្លើយតប 500/502/503/504។",
  "Investigate slow upstream handlers or database queries; raise proxy_read_timeout only on endpoints that legitimately need it.":
    "ស៊ើបអង្កេត handler upstream ឬសំណួរមូលដ្ឋានទិន្នន័យដែលយឺត ហើយបង្កើន proxy_read_timeout តែលើចំណុចបញ្ចប់ដែលត្រូវការពិតប្រាកដ។",
  "Profile slow backend endpoints and database queries.": "វិភាគចំណុចបញ្ចប់ backend និងសំណួរមូលដ្ឋានទិន្នន័យដែលយឺត។",
  "Profile the slowest paths below and compare $request_time against $upstream_response_time.":
    "វិភាគផ្លូវយឺតបំផុតខាងក្រោម ហើយប្រៀបធៀប $request_time ជាមួយ $upstream_response_time។",
  "Raise it to 31536000 (one year) once HTTPS works everywhere.": "បង្កើនវាទៅ 31536000 (មួយឆ្នាំ) នៅពេល HTTPS ដំណើរការគ្រប់ទីកន្លែង។",
  "Review whether this was an authorized security scan; otherwise block or rate-limit the source IP.":
    "ពិនិត្យថានេះជាការស្កេនសុវត្ថិភាពដែលមានការអនុញ្ញាតឬទេ បើមិនមែនទេ សូមរារាំង ឬកំណត់អត្រា IP ប្រភព។",
  "Run the policy through the Content Security Policy Validator for a fix per issue.":
    "សូមដំណើរការគោលការណ៍តាម Content Security Policy Validator ដើម្បីទទួលបានដំណោះស្រាយសម្រាប់បញ្ហានីមួយៗ។",
  "Set HttpOnly unless a script really needs the value (nginx: proxy_cookie_flags ~ httponly;).":
    "កំណត់ HttpOnly លើកលែងតែ script ត្រូវការតម្លៃពិតប្រាកដ (nginx: proxy_cookie_flags ~ httponly;)។",
  "Set SameSite=Lax (or Strict) explicitly (nginx: proxy_cookie_flags ~ samesite=lax;).":
    "កំណត់ SameSite=Lax (ឬ Strict) ឱ្យច្បាស់ (nginx: proxy_cookie_flags ~ samesite=lax;)។",
  "Set the Secure attribute (in the app, or in nginx: proxy_cookie_flags ~ secure; on 1.19.3+).":
    "កំណត់ attribute Secure (ក្នុងកម្មវិធី ឬក្នុង nginx: proxy_cookie_flags ~ secure; លើ 1.19.3+)។",
  "Upgrade to 1.28 (stable) from the official nginx.org repository, then nginx -t && systemctl reload nginx.":
    "ដំឡើងកំណែទៅ 1.28 (stable) ពី repository ផ្លូវការ nginx.org បន្ទាប់មក nginx -t && systemctl reload nginx។",
  "Use nonces or hashes (with 'strict-dynamic') and remove 'unsafe-inline'.":
    "ប្រើ nonce ឬ hash (ជាមួយ 'strict-dynamic') ហើយដក 'unsafe-inline' ចេញ។",
  "Use nonces or hashes for inline styles where possible.": "ប្រើ nonce ឬ hash សម្រាប់ style ក្នុងបន្ទាត់ ប្រសិនបើអាច។",
  "Use parameterized queries in the application; consider rate-limiting or WAF rules for abusive IPs.":
    "ប្រើសំណួរមានប៉ារ៉ាម៉ែត្រក្នុងកម្មវិធី ហើយពិចារណាកំណត់អត្រា ឬច្បាប់ WAF សម្រាប់ IP ដែលបំពាន។",
  "Check the printed path is where the file really is": "ពិនិត្យថាផ្លូវដែលបានបោះពុម្ពគឺជាកន្លែងដែលឯកសារស្ថិតនៅពិតប្រាកដ",
  "Check the app is running": "ពិនិត្យថាកម្មវិធីកំពុងដំណើរការ",
  "Find the slow endpoint with $upstream_response_time in the access log": "រកចំណុចបញ្ចប់យឺតដោយ $upstream_response_time ក្នុង access log",
  "Raise proxy_buffers / proxy_buffer_size for hot paths": "បង្កើន proxy_buffers / proxy_buffer_size សម្រាប់ផ្លូវដែលប្រើច្រើន",
  "'wrong version number' / 'http request': a client or health check speaks HTTP to the HTTPS port":
    "'wrong version number' / 'http request'៖ អតិថិជន ឬការត្រួតពិនិត្យសុខភាពនិយាយ HTTP ទៅកាន់ច្រក HTTPS",
  "to see compiled modules": "ដើម្បីមើល module ដែលបានចងក្រង",
  "to find the process": "ដើម្បីរកដំណើរការ",
  // config analyzer findings (text and meta)
  "Browsers are not told to always use HTTPS for this site.": "កម្មវិធីរុករកមិនត្រូវបានប្រាប់ឱ្យប្រើ HTTPS ជានិច្ចសម្រាប់គេហទំព័រនេះទេ។",
  "Browsers re-download static assets on each visit.": "កម្មវិធីរុករកទាញយកធនធានឋិតិវន្តម្តងទៀតគ្រប់ពេលចូលមើល។",
  "Clients check certificate revocation themselves, which is slow.": "អតិថិជនពិនិត្យការដកហូតវិញ្ញាបនបត្រដោយខ្លួនឯង ដែលយឺត។",
  "Every connection performs a full TLS handshake.": "ការតភ្ជាប់នីមួយៗធ្វើ TLS handshake ពេញលេញ។",
  "Files such as .git, .env or .htpasswd could be served if they are under the web root.":
    "ឯកសារដូចជា .git, .env ឬ .htpasswd អាចត្រូវបានផ្តល់ជូន ប្រសិនបើវាស្ថិតក្រោមថតឫសគេហទំព័រ។",
  "HTTPS without HTTP/2 loads pages slower.": "HTTPS ដោយគ្មាន HTTP/2 ផ្ទុកទំព័រយឺតជាង។",
  "Requests are logged to the compiled-in default only.": "សំណើត្រូវបានកត់ត្រាទៅកាន់លំនាំដើមដែលបានចងក្រងប៉ុណ្ណោះ។",
  "Static files are copied through user space.": "ឯកសារឋិតិវន្តត្រូវបានចម្លងឆ្លងកាត់ user space។",
  "Text responses (HTML, CSS, JS, JSON) are sent uncompressed.": "ការឆ្លើយតបជាអត្ថបទ (HTML, CSS, JS, JSON) ត្រូវបានផ្ញើដោយមិនបង្ហាប់។",
  "The default error log location is compiled in and may not be monitored.": "ទីតាំង error log លំនាំដើមត្រូវបានចងក្រងចូល ហើយអាចមិនត្រូវបានតាមដាន។",
  "The default is 1m; set it explicitly for uploads and to document the limit.": "លំនាំដើមគឺ 1m សូមកំណត់ឱ្យច្បាស់សម្រាប់ការផ្ទុកឡើង និងដើម្បីកត់ត្រាដែនកំណត់។",
  "The response does not set Content-Security-Policy.": "ការឆ្លើយតបមិនកំណត់ Content-Security-Policy ទេ។",
  "The response does not set Referrer-Policy.": "ការឆ្លើយតបមិនកំណត់ Referrer-Policy ទេ។",
  "The response does not set X-Content-Type-Options.": "ការឆ្លើយតបមិនកំណត់ X-Content-Type-Options ទេ។",
  "The response does not set X-Frame-Options.": "ការឆ្លើយតបមិនកំណត់ X-Frame-Options ទេ។",
  "The upstream has keepalive, but proxy_http_version 1.1 is not set so connections are closed after each request.":
    "upstream មាន keepalive ប៉ុន្តែមិនបានកំណត់ proxy_http_version 1.1 ដូច្នេះការតភ្ជាប់ត្រូវបានបិទបន្ទាប់ពីសំណើនីមួយៗ។",
  "There is no failover if the only backend fails.": "គ្មាន failover ទេ ប្រសិនបើ backend តែមួយបរាជ័យ។",
  "autoindex on shows the content of directories to everyone.": "autoindex on បង្ហាញមាតិកាថតដល់មនុស្សគ្រប់គ្នា។",
  "nginx defaults to one worker process, so extra CPU cores are unused.":
    "nginx លំនាំដើមប្រើ worker process តែមួយ ដូច្នេះ CPU core បន្ថែមមិនត្រូវបានប្រើទេ។",
  "server_tokens is on by default, so the Server header and error pages show the exact nginx version.":
    "server_tokens បើកតាមលំនាំដើម ដូច្នេះ header Server និងទំព័រកំហុសបង្ហាញកំណែ nginx ពិតប្រាកដ។",
  "Compression is off": "ការបង្ហាប់ត្រូវបានបិទ",
  "Content-Security-Policy header missing": "បាត់ header Content-Security-Policy",
  "Directory listing is on": "ការបង្ហាញបញ្ជីថតត្រូវបានបើក",
  "HSTS missing": "បាត់ HSTS",
  "HTTP/2 is not enabled": "មិនបានបើក HTTP/2",
  "Hidden files are not blocked": "ឯកសារលាក់មិនត្រូវបានរារាំងទេ",
  "No TLS session cache": "គ្មានឃ្លាំង TLS session",
  "No access_log configured": "មិនបានកំណត់ access_log",
  "OCSP stapling off": "OCSP stapling បិទ",
  "Obsolete TLS versions": "កំណែ TLS ហួសសម័យ",
  "Proxy timeouts not set": "មិនបានកំណត់ proxy timeout",
  "Referrer-Policy header missing": "បាត់ header Referrer-Policy",
  "Static files have no cache headers": "ឯកសារឋិតិវន្តគ្មាន header ឃ្លាំង",
  "Upstream app has one server": "upstream app មានម៉ាស៊ីនមេតែមួយ",
  "Upstream keepalive is not used": "មិនបានប្រើ upstream keepalive",
  "X-Content-Type-Options header missing": "បាត់ header X-Content-Type-Options",
  "X-Frame-Options header missing": "បាត់ header X-Frame-Options",
  "alias path traversal": "alias path traversal",
  "client_max_body_size not set": "មិនបានកំណត់ client_max_body_size",
  "error_log not set": "មិនបានកំណត់ error_log",
  "nginx version is visible": "កំណែ nginx អាចមើលឃើញ",
  "sendfile is off": "sendfile បិទ",
  "worker_processes not set": "មិនបានកំណត់ worker_processes",
  "Add a second server or a backup server.": "បន្ថែមម៉ាស៊ីនមេទីពីរ ឬម៉ាស៊ីនមេបម្រុងទុក។",
  "Add server_tokens off; to the http block.": "បន្ថែម server_tokens off; ទៅក្នុង http block។",
  "Enable gzip on; with gzip_types and gzip_comp_level 5.": "បើក gzip on; ជាមួយ gzip_types និង gzip_comp_level 5។",
  "Remove autoindex on; unless listing is intended.": "ដក autoindex on; ចេញ លើកលែងតែចង់បង្ហាញបញ្ជី។",
  "Make both end with a slash: location /files/ { alias /srv/files/; }": "ធ្វើឱ្យទាំងពីរបញ្ចប់ដោយសញ្ញា /៖ location /files/ { alias /srv/files/; }",
  "Set proxy_connect_timeout, proxy_read_timeout and proxy_send_timeout explicitly.":
    "កំណត់ proxy_connect_timeout, proxy_read_timeout និង proxy_send_timeout ឱ្យច្បាស់។",
  "Use ssl_protocols TLSv1.2 TLSv1.3;.": "ប្រើ ssl_protocols TLSv1.2 TLSv1.3;។",
  // tester and reference lines
  "No problems found.": "រកមិនឃើញបញ្ហាទេ។",
  "No exact (=) location equals the URI.": "គ្មាន location ពិតប្រាកដ (=) ស្មើនឹង URI ទេ។",
  "The longest prefix has ^~, so regular expressions are skipped.": "prefix វែងបំផុតមាន ^~ ដូច្នេះ regular expression ត្រូវបានរំលង។",
  "No regex matched: the longest prefix is used.": "គ្មាន regex ត្រូវគ្នា៖ ប្រើ prefix វែងបំផុត។",
  "exact match (=)": "ត្រូវគ្នាពិតប្រាកដ (=)",
  "longest prefix with ^~ (regexes skipped)": "prefix វែងបំផុតជាមួយ ^~ (រំលង regex)",
  "first matching regular expression": "regular expression ដំបូងដែលត្រូវគ្នា",
  "longest prefix (no regex matched)": "prefix វែងបំផុត (គ្មាន regex ត្រូវគ្នា)",
  "no location matches": "គ្មាន location ត្រូវគ្នា",
  "no match (404)": "មិនត្រូវគ្នា (404)",
  "In nginx:": "ក្នុង nginx៖",
  "Quote the pattern when it contains { } ; or spaces.": "ដាក់សញ្ញាសម្រង់ជុំវិញ pattern នៅពេលវាមាន { } ; ឬដកឃ្លា។",
  available: "អាចប្រើបាន",
  "NGINX Plus only": "សម្រាប់តែ NGINX Plus",
  yes: "បាទ/ចាស",
  no: "ទេ",
  none: "គ្មាន",
};

/** Second batch: titles, verdicts, labels and notes of the checker tools (certificates, TLS, DNS, HTTP). */
const EXACT2: Record<string, string> = {
  "TLS protocols and ciphers": "ពិធីការ TLS និង cipher",
  "TLS configuration needs work": "ការកំណត់ TLS ត្រូវការកែលម្អ",
  "TLS configuration is strong": "ការកំណត់ TLS រឹងមាំ",
  "SSL certificate chain": "ខ្សែសង្វាក់វិញ្ញាបនបត្រ SSL",
  "The certificate chain has problems": "ខ្សែសង្វាក់វិញ្ញាបនបត្រមានបញ្ហា",
  "The certificate chain is correct": "ខ្សែសង្វាក់វិញ្ញាបនបត្រត្រឹមត្រូវ",
  "DNS records": "កំណត់ត្រា DNS",
  "DNS issues found": "រកឃើញបញ្ហា DNS",
  "SSL certificate": "វិញ្ញាបនបត្រ SSL",
  "Certificate problems found": "រកឃើញបញ្ហាវិញ្ញាបនបត្រ",
  "Certificate expiry": "ការផុតកំណត់វិញ្ញាបនបត្រ",
  "A certificate needs attention": "វិញ្ញាបនបត្រមួយត្រូវការការយកចិត្តទុកដាក់",
  "Days until expiry": "ថ្ងៃដែលនៅសល់មុនផុតកំណត់",
  "Website availability": "ភាពអាចប្រើបាននៃគេហទំព័រ",
  "The website has availability problems": "គេហទំព័រមានបញ្ហាភាពអាចប្រើបាន",
  "The website is available": "គេហទំព័រអាចប្រើបាន",
  "Cache headers": "header ឃ្លាំង",
  "HTTP headers": "header HTTP",
  "HTTP protocol support": "ការគាំទ្រពិធីការ HTTP",
  "HTTP response": "ការឆ្លើយតប HTTP",
  "MIME type": "ប្រភេទ MIME",
  "NGINX Plus API status analysis": "ការវិភាគស្ថានភាព NGINX Plus API",
  "CORS headers": "header CORS",
  "Caching headers": "header ឃ្លាំង",
  "HTTP server zones": "តំបន់ម៉ាស៊ីនមេ HTTP",
  "Redirect chain": "ខ្សែសង្វាក់ការបញ្ជូនបន្ត",
  "Response headers": "header ការឆ្លើយតប",
  "Upstream peers": "peer upstream",
  "From the pasted output": "ពីលទ្ធផលដែលបានបិទភ្ជាប់",
  "Chain from s_client text": "ខ្សែសង្វាក់ពីអត្ថបទ s_client",
  "Certificates in the chain": "វិញ្ញាបនបត្រក្នុងខ្សែសង្វាក់",
  "Records for example.com": "កំណត់ត្រាសម្រាប់ example.com",
  "Valid until": "មានសុពលភាពរហូតដល់",
  "Days left": "ថ្ងៃដែលនៅសល់",
  "Final URL": "URL ចុងក្រោយ",
  "Remote address": "អាសយដ្ឋានពីចម្ងាយ",
  "TLS protocol": "ពិធីការ TLS",
  "Body bytes read": "បៃ body ដែលបានអាន",
  "Time spent (ms)": "ពេលវេលាប្រើប្រាស់ (ms)",
  "Wire protocol of the response": "ពិធីការនៅលើខ្សែនៃការឆ្លើយតប",
  "(not shown in curl output)": "(មិនបង្ហាញក្នុងលទ្ធផល curl)",
  "Bad Gateway": "Gateway មិនត្រឹមត្រូវ",
  "Bad Request": "សំណើមិនត្រឹមត្រូវ",
  "Not Found": "រកមិនឃើញ",
  "Internal Server Error": "កំហុសម៉ាស៊ីនមេខាងក្នុង",
  "Service Unavailable": "សេវាមិនអាចប្រើបាន",
  "CORS problems found": "រកឃើញបញ្ហា CORS",
  "Caching can be improved": "ការប្រើឃ្លាំងអាចកែលម្អបាន",
  "Compression can be improved": "ការបង្ហាប់អាចកែលម្អបាន",
  "Compression is configured well": "ការបង្ហាប់ត្រូវបានកំណត់ល្អ",
  "Headers look fine": "header មើលទៅល្អ",
  "Headers look fine for a local service": "header មើលទៅល្អសម្រាប់សេវាមូលដ្ឋាន",
  "MIME type problems found": "រកឃើញបញ្ហាប្រភេទ MIME",
  "Modern protocols are enabled": "ពិធីការទំនើបត្រូវបានបើក",
  "NGINX Plus status issues detected": "រកឃើញបញ្ហាស្ថានភាព NGINX Plus",
  "Nginx status issues detected": "រកឃើញបញ្ហាស្ថានភាព Nginx",
  "No errors that need action": "គ្មានកំហុសដែលត្រូវសម្រេចសកម្មភាព",
  "No suspicious activity found": "រកមិនឃើញសកម្មភាពគួរឱ្យសង្ស័យ",
  "Redirect problems found": "រកឃើញបញ្ហាការបញ្ជូនបន្ត",
  "Redirects are clean": "ការបញ្ជូនបន្តស្អាតល្អ",
  "The nginx version is acceptable": "កំណែ nginx អាចទទួលយកបាន",
  "The response has problems": "ការឆ្លើយតបមានបញ្ហា",
  "The response is healthy": "ការឆ្លើយតបល្អ",
  "Good security header coverage": "header សុវត្ថិភាពគ្របដណ្តប់ល្អ",
  "Policy looks sound": "គោលការណ៍មើលទៅរឹងមាំ",
  "Cookie flags look good": "flag របស់ cookie មើលទៅល្អ",
  "Parsed on this device. The certificate never left your browser.": "បានអានលើឧបករណ៍នេះ។ វិញ្ញាបនបត្រមិនដែលចាកចេញពីកម្មវិធីរុករករបស់អ្នកទេ។",
  "Parsed on this device from the pasted text.": "បានអានលើឧបករណ៍នេះពីអត្ថបទដែលបានបិទភ្ជាប់។",
  "Parsed NGINX Plus API JSON locally in your browser.": "បានអាន JSON របស់ NGINX Plus API ក្នុងកម្មវិធីរុករករបស់អ្នក។",
  "The scanner reads at most 1 MiB, so sizes of larger responses are capped.":
    "ឧបករណ៍ស្កេនអានបានយ៉ាងច្រើន 1 MiB ដូច្នេះទំហំការឆ្លើយតបធំជាងនេះត្រូវបានកំណត់ដែនកំណត់។",
  "Certificate chain and handshake": "ខ្សែសង្វាក់វិញ្ញាបនបត្រ និង handshake",
  "Leaf certificate dates and names": "កាលបរិច្ឆេទ និងឈ្មោះនៃវិញ្ញាបនបត្របន្ទាប់បន្សំ",
  "Test one protocol (tls1_2, tls1_3)": "សាកល្បងពិធីការមួយ (tls1_2, tls1_3)",
  "TCP reachability": "ភាពអាចទៅដល់តាម TCP",
  "All common records": "កំណត់ត្រាទូទៅទាំងអស់",
  "One record type": "ប្រភេទកំណត់ត្រាមួយ",
  "Any record type": "ប្រភេទកំណត់ត្រាណាមួយ",
  "Ask for gzip and brotli": "ស្នើ gzip និង brotli",
  "Force HTTP/2 and show the result": "បង្ខំ HTTP/2 ហើយបង្ហាញលទ្ធផល",
  "Simple request with an Origin": "សំណើសាមញ្ញជាមួយ Origin",
  "Try HTTP/3 (curl built with HTTP/3)": "សាកល្បង HTTP/3 (curl ដែលបង្កើតជាមួយ HTTP/3)",
  "Only one certificate is sent": "មានវិញ្ញាបនបត្រតែមួយប៉ុណ្ណោះដែលត្រូវបានផ្ញើ",
  "Only one name server": "មានម៉ាស៊ីនមេឈ្មោះតែមួយ",
  "No CAA record": "គ្មានកំណត់ត្រា CAA",
  "No AAAA record": "គ្មានកំណត់ត្រា AAAA",
  "Self-signed certificate": "វិញ្ញាបនបត្រចុះហត្ថលេខាដោយខ្លួនឯង",
  "No status line found": "រកមិនឃើញបន្ទាត់ស្ថានភាព",
  "No Server header": "គ្មាន header Server",
  "Server header is present": "មាន header Server",
  "No cookies are set by this response": "ការឆ្លើយតបនេះមិនកំណត់ cookie ទេ",
  "No negotiated protocol in the pasted text": "គ្មានពិធីការដែលបានចរចាក្នុងអត្ថបទដែលបានបិទភ្ជាប់",
  "No default-src fallback": "គ្មាន default-src ជំនួស",
  "No serious weakness found": "រកមិនឃើញចំណុចខ្សោយធ្ងន់ធ្ងរទេ",
  "Software is not advertised.": "កម្មវិធីមិនត្រូវបានប្រកាសទេ។",
  "It names the software but no version.": "វាបញ្ជាក់ឈ្មោះកម្មវិធី ប៉ុន្តែគ្មានកំណែ។",
  "Modern protocol.": "ពិធីការទំនើប។",
  "Key strength is acceptable.": "កម្លាំងសោអាចទទួលយកបាន។",
  "Referrer leakage is limited.": "ការលេចធ្លាយ Referrer ត្រូវបានកំណត់។",
  "Powerful browser features are restricted.": "មុខងារកម្មវិធីរុករកដែលមានអំណាចត្រូវបានរឹតត្បិត។",
  "Window isolation is enabled.": "ការញែក window ត្រូវបានបើក។",
  "Cross-origin loading is restricted.": "ការផ្ទុកឆ្លងប្រភពត្រូវបានរឹតត្បិត។",
  "The policy has no high or medium findings.": "គោលការណ៍គ្មានការរកឃើញកម្រិតខ្ពស់ ឬមធ្យមទេ។",
  "No Set-Cookie header was found in the pasted text.": "រកមិនឃើញ header Set-Cookie ក្នុងអត្ថបទដែលបានបិទភ្ជាប់ទេ។",
  "Only headers were pasted, so the status cannot be judged.": "បានបិទភ្ជាប់តែ header ដូច្នេះមិនអាចវិនិច្ឆ័យស្ថានភាពបានទេ។",
  "Include the HTTP/ status line (curl -I does).": "បញ្ចូលបន្ទាត់ស្ថានភាព HTTP/ (curl -I បញ្ចូលវា)។",
  "Browsers ignore directives they do not know, so it protects nothing. Often a typo.":
    "កម្មវិធីរុករកមិនអើពើ directive ដែលមិនស្គាល់ ដូច្នេះវាមិនការពារអ្វីទេ ច្រើនតែជាកំហុសវាយ។",
  "Check the spelling against the CSP specification.": "ពិនិត្យអក្ខរាវិរុទ្ធតាមការបញ្ជាក់ CSP។",
  "Browsers use only the first occurrence and ignore the rest.": "កម្មវិធីរុករកប្រើតែលើកដំបូង ហើយមិនអើពើលើកផ្សេងទៀត។",
  "Use fullchain.pem as ssl_certificate.": "ប្រើ fullchain.pem ជា ssl_certificate។",
  "Serve the full chain.": "ផ្តល់ខ្សែសង្វាក់ពេញលេញ។",
  "Add a second name server on a different network.": "បន្ថែមម៉ាស៊ីនមេឈ្មោះទីពីរលើបណ្តាញផ្សេង។",
  "Browsers and clients do not trust it unless it is installed manually.": "កម្មវិធីរុករក និងអតិថិជនមិនទុកចិត្តវាទេ លុះត្រាតែតំឡើងដោយដៃ។",
  "Use a certificate from a public CA (Let's Encrypt is free) for public sites.":
    "ប្រើវិញ្ញាបនបត្រពី CA សាធារណៈ (Let's Encrypt ឥតគិតថ្លៃ) សម្រាប់គេហទំព័រសាធារណៈ។",
  "Clients cannot check revocation.": "អតិថិជនមិនអាចពិនិត្យការដកហូតបានទេ។",
  "Use a certificate from a public CA.": "ប្រើវិញ្ញាបនបត្រពី CA សាធារណៈ។",
  "Renew the certificate (for Let's Encrypt: `certbot renew`), then `nginx -t && nginx -s reload`. Automate renewal with a timer and monitor the expiry date.":
    "ត្រូវបន្តវិញ្ញាបនបត្រ (សម្រាប់ Let's Encrypt៖ `certbot renew`) បន្ទាប់មក `nginx -t && nginx -s reload`។ ធ្វើការបន្តដោយស្វ័យប្រវត្តិដោយ timer ហើយតាមដានកាលបរិច្ឆេទផុតកំណត់។",
  "Under two weeks left.": "នៅសល់តិចជាងពីរសប្តាហ៍។",
  "A leaf certificate should have CA:FALSE.": "វិញ្ញាបនបត្របន្ទាប់បន្សំគួរមាន CA:FALSE។",
  "Issue a normal end-entity certificate.": "ចេញវិញ្ញាបនបត្រអង្គភាពចុងធម្មតា។",
  "Check the intermediate certificates and the system CA bundle.": "ពិនិត្យវិញ្ញាបនបត្រកម្រិតកណ្តាល និងកញ្ចប់ CA របស់ប្រព័ន្ធ។",
  "openssl could not validate the certificate chain.": "openssl មិនអាចផ្ទៀងផ្ទាត់ខ្សែសង្វាក់វិញ្ញាបនបត្របានទេ។",
  "openssl could not validate the chain with the local CA store.": "openssl មិនអាចផ្ទៀងផ្ទាត់ខ្សែសង្វាក់ដោយឃ្លាំង CA មូលដ្ឋានបានទេ។",
  "openssl could not build a trusted path.": "openssl មិនអាចបង្កើតផ្លូវដែលអាចទុកចិត្តបានទេ។",
  "Check ssl_certificate (use fullchain.pem).": "ពិនិត្យ ssl_certificate (ប្រើ fullchain.pem)។",
  "No intermediate in the s_client chain section.": "គ្មានវិញ្ញាបនបត្រកម្រិតកណ្តាលក្នុងផ្នែកខ្សែសង្វាក់ s_client ទេ។",
  "Paste the full openssl s_client output (it ends with Protocol and Cipher lines).":
    "សូមបិទភ្ជាប់លទ្ធផល openssl s_client ពេញលេញ (វាបញ្ចប់ដោយបន្ទាត់ Protocol និង Cipher)។",
  "Return one specific allowed origin and Vary: Origin.": "ត្រឡប់ប្រភពដែលអនុញ្ញាតជាក់លាក់មួយ និង Vary: Origin។",
};
Object.assign(EXACT, EXACT2);

/* T26: tail of the certificate / TLS / DNS / header / CORS / cache / compression / CSP finding prose and the validator catalogue. */
Object.assign(EXACT, {
  "One s_client run shows only the negotiated protocol. To test each version run: openssl s_client -connect host:443 -tls1_2 (then -tls1_3, -tls1_1).":
    "ការដំណើរការ s_client មួយដងបង្ហាញតែ protocol ដែលបានចរចា។ ដើម្បីសាកល្បងកំណែនីមួយៗ សូមដំណើរការ៖ openssl s_client -connect host:443 -tls1_2 (បន្ទាប់មក -tls1_3, -tls1_1)។",
  "Acceptable.": "អាចទទួលយកបាន។",
  "Signatures are not cryptographically verified in local mode; only names, order and dates are checked. Use `openssl verify -untrusted chain.pem cert.pem` for a full check.":
    "ហត្ថលេខាមិនត្រូវបានផ្ទៀងផ្ទាត់ខាងគ្រីបតូក្រាហ្វិកក្នុងរបៀបក្នុងម៉ាស៊ីនទេ ពិនិត្យតែឈ្មោះ លំដាប់ និងកាលបរិច្ឆេទ។ ប្រើ `openssl verify -untrusted chain.pem cert.pem` សម្រាប់ការពិនិត្យពេញលេញ។",
  "Only the server certificate is present": "មានតែវិញ្ញាបនបត្រម៉ាស៊ីនបម្រើប៉ុណ្ណោះ",
  "Append the intermediate certificate(s) to the file: cat cert.pem intermediate.pem > fullchain.pem":
    "បន្ថែមវិញ្ញាបនបត្រកម្រិតកណ្តាលទៅក្នុងឯកសារ៖ cat cert.pem intermediate.pem > fullchain.pem",
  "A single name server is a single point of failure (RFC 2182 asks for at least two).":
    "Name server តែមួយជាចំណុចបរាជ័យតែមួយ (RFC 2182 ស្នើយ៉ាងតិចពីរ)។",
  "Any CA may issue certificates for the domain. (Not in your pasted output: run the command for this type to be sure.)":
    "CA ណាក៏អាចចេញវិញ្ញាបនបត្រសម្រាប់ដែននេះបាន។ (មិនមានក្នុងលទ្ធផលដែលអ្នកបិទភ្ជាប់៖ ដំណើរការពាក្យបញ្ជាសម្រាប់ប្រភេទនេះដើម្បីប្រាកដ។)",
  "The site is IPv4-only. If you add AAAA, make sure nginx listens on [::]:443. (Not in your pasted output: run the command for this type to be sure.)":
    "គេហទំព័រមាន IPv4 តែប៉ុណ្ណោះ។ បើអ្នកបន្ថែម AAAA សូមប្រាកដថា nginx ស្តាប់នៅ [::]:443។ (មិនមានក្នុងលទ្ធផលដែលអ្នកបិទភ្ជាប់៖ ដំណើរការពាក្យបញ្ជាសម្រាប់ប្រភេទនេះដើម្បីប្រាកដ។)",
  Field: "វាល",
  Role: "តួនាទី",
  Subject: "ប្រធានបទ",
  Issuer: "អ្នកចេញ",
  Key: "សោ",
  Signature: "ហត្ថលេខា",
  Type: "ប្រភេទ",
  Data: "ទិន្នន័យ",
  Header: "Header",
  Cookie: "Cookie",
  Expiry: "ផុតកំណត់",
  Certificate: "វិញ្ញាបនបត្រ",
  State: "ស្ថានភាព",
  Response: "ការឆ្លើយតប",
  Location: "Location",
  Chain: "ខ្សែសង្វាក់",
  Protocols: "Protocol",
  Item: "ធាតុ",
  Responses: "ការឆ្លើយតប",
  Request: "សំណើ",
  Bytes: "បៃ",
  Zone: "តំបន់",
  Processing: "កំពុងដំណើរការ",
  Discarded: "បោះបង់",
  Peer: "Peer",
  Fails: "បរាជ័យ",
  Upstream: "Upstream",
  Directive: "Directive",
  "Resource types without their own directive are not restricted at all.": "ប្រភេទធនធានដែលគ្មាន directive ផ្ទាល់ខ្លួនមិនត្រូវបានដាក់កម្រិតទាល់តែសោះ។",
  "Add default-src 'self' (or 'none') and loosen only what you need.": "បន្ថែម default-src 'self' (ឬ 'none') ហើយបន្ធូរតែអ្វីដែលអ្នកត្រូវការ។",
  "frame-ancestors is missing": "បាត់ frame-ancestors",
  "Other sites can embed your pages in a frame (clickjacking). X-Frame-Options is the older equivalent and frame-ancestors cannot be set in a <meta> tag.":
    "គេហទំព័រផ្សេងអាចបង្កប់ទំព័ររបស់អ្នកក្នុង frame (clickjacking)។ X-Frame-Options ជាសមមូលចាស់ ហើយ frame-ancestors មិនអាចកំណត់ក្នុងស្លាក <meta> បានទេ។",
  "Add frame-ancestors 'self' (or 'none').": "បន្ថែម frame-ancestors 'self' (ឬ 'none')។",
  "eval() and new Function() can run attacker strings.": "eval() និង new Function() អាចដំណើរការខ្សែអក្សររបស់អ្នកវាយប្រហារ។",
  "Remove 'unsafe-eval'; use 'wasm-unsafe-eval' only if WebAssembly needs it.":
    "ដក 'unsafe-eval' ចេញ៖ ប្រើ 'wasm-unsafe-eval' តែពេល WebAssembly ត្រូវការ។",
  "Any script served over that scheme (or any data: URL) is allowed, so XSS payloads can use it.":
    "ស្គ្រីបណាដែលផ្តល់តាម scheme នោះ (ឬ data: URL ណាក៏ដោយ) ត្រូវបានអនុញ្ញាត ដូច្នេះ payload XSS អាចប្រើវាបាន។",
  "Remove scheme-only sources and use explicit hosts, nonces or hashes.": "ដកប្រភពដែលមានតែ scheme ចេញ ហើយប្រើ host ច្បាស់លាស់ nonce ឬ hash។",
  "Issue a certificate that includes this host name (certbot --nginx -d host) and point ssl_certificate at it.":
    "ចេញវិញ្ញាបនបត្រដែលមានឈ្មោះ host នេះ (certbot --nginx -d host) ហើយចង្អុល ssl_certificate ទៅវា។",
  "The server certificate is a CA certificate": "វិញ្ញាបនបត្រម៉ាស៊ីនបម្រើជាវិញ្ញាបនបត្រ CA",
  "No OCSP or CRL address in the certificate": "គ្មានអាសយដ្ឋាន OCSP ឬ CRL ក្នុងវិញ្ញាបនបត្រ",
  "No Subject Alternative Name": "គ្មាន Subject Alternative Name",
  "Modern browsers ignore the CN and require SAN entries.": "កម្មវិធីរុករកទំនើបមិនអើពើ CN ហើយតម្រូវឱ្យមានធាតុ SAN។",
  "Reissue the certificate with the host names in subjectAltName.": "ចេញវិញ្ញាបនបត្រឡើងវិញដោយមានឈ្មោះ host ក្នុង subjectAltName។",
  "No certificate is close to expiry": "គ្មានវិញ្ញាបនបត្រណាជិតផុតកំណត់ទេ",
  "Let's Encrypt certificates last 90 days; certbot renews them at 30 days left (systemctl list-timers | grep certbot).":
    "វិញ្ញាបនបត្រ Let's Encrypt មានសុពលភាព 90 ថ្ងៃ៖ certbot បន្តវានៅពេលនៅសល់ 30 ថ្ងៃ (systemctl list-timers | grep certbot)។",
  "Add -w 'code=%{http_code} dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} total=%{time_total}' to curl to include timings.":
    "បន្ថែម -w 'code=%{http_code} dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} total=%{time_total}' ទៅ curl ដើម្បីបញ្ចូលពេលវេលា។",
  "Success.": "ជោគជ័យ។",
  "No header problem found": "រកមិនឃើញបញ្ហា header ទេ",
  "No Date header": "គ្មាន header Date",
  "Caches use Date to compute age.": "ឃ្លាំងសម្ងាត់ប្រើ Date ដើម្បីគណនាអាយុ។",
  "No Content-Type header": "គ្មាន header Content-Type",
  "No Content-Type": "គ្មាន Content-Type",
  "Browsers will sniff the type, which is slower and less safe.": "កម្មវិធីរុករកនឹងស្មានប្រភេទ ដែលយឺតជាង និងមិនសូវមានសុវត្ថិភាព។",
  "Set default_type and include mime.types.": "កំណត់ default_type ហើយ include mime.types។",
  "Text response without charset": "ការឆ្លើយតបជាអត្ថបទដោយគ្មាន charset",
  "Browsers may guess the encoding wrongly.": "កម្មវិធីរុករកអាចស្មានការអ៊ិនកូដខុស។",
  "Clients must guess the type.": "Client ត្រូវស្មានប្រភេទ។",
  "No redirect": "គ្មានការបញ្ជូនបន្ត",
  "The URL answers directly.": "URL ឆ្លើយតបដោយផ្ទាល់។",
  "Every hop costs a round trip and crawlers stop after a few hops.": "រាល់ការលោតមួយចំណាយការទៅមកមួយ ហើយកម្មវិធីវារឈប់បន្ទាប់ពីការលោតប៉ុន្មានដង។",
  "The public scanner speaks HTTP/1.1 on the wire; HTTP/2 support comes from a separate TLS ALPN probe. HTTP/3 is judged from Alt-Svc only.":
    "ឧបករណ៍ស្កេនសាធារណៈនិយាយ HTTP/1.1 លើខ្សែ៖ ការគាំទ្រ HTTP/2 មកពីការស៊ើបអង្កេត TLS ALPN ដាច់ដោយឡែក។ HTTP/3 ត្រូវបានវិនិច្ឆ័យពី Alt-Svc ប៉ុណ្ណោះ។",
  "HTTP/3 is not advertised": "HTTP/3 មិនត្រូវបានផ្សព្វផ្សាយ",
  "No h3 token in Alt-Svc. HTTP/3 itself is not probed (it needs UDP/QUIC).":
    "គ្មាន token h3 ក្នុង Alt-Svc។ HTTP/3 ខ្លួនឯងមិនត្រូវបានស៊ើបអង្កេតទេ (ត្រូវការ UDP/QUIC)។",
  "HTTP/2 is supported": "គាំទ្រ HTTP/2",
  "Multiplexing and header compression are active.": "Multiplexing និងការបង្ហាប់ header កំពុងសកម្ម។",
  "A modern TLS version is in use.": "កំពុងប្រើកំណែ TLS ទំនើប។",
  "HTTP/2 could not be determined": "មិនអាចកំណត់ HTTP/2 បានទេ",
  "Use curl -v (shows the ALPN result) or the public mode.": "ប្រើ curl -v (បង្ហាញលទ្ធផល ALPN) ឬរបៀបសាធារណៈ។",
  "The version table and advisories are bundled with this tool (reviewed 2026-12). Always confirm at https://nginx.org/en/security_advisories.html. Distribution builds backport fixes without changing the version number.":
    "តារាងកំណែ និងសេចក្តីណែនាំសុវត្ថិភាពត្រូវបានភ្ជាប់មកជាមួយឧបករណ៍នេះ (បានពិនិត្យ 2026-12)។ សូមបញ្ជាក់ជានិច្ចនៅ https://nginx.org/en/security_advisories.html។ កំណែ distro backport ការជួសជុលដោយមិនប្តូរលេខកំណែ។",
  "No nginx version found": "រកមិនឃើញកំណែ nginx ទេ",
  "The text has no nginx version.": "អត្ថបទមិនមានកំណែ nginx ទេ។",
  "nginx is running and the version is hidden": "nginx កំពុងដំណើរការ ហើយកំណែត្រូវបានលាក់",
  "server_tokens off removes the version from the Server header. Use `nginx -v` on the server to check the real version.":
    "server_tokens off ដកកំណែចេញពី header Server។ ប្រើ `nginx -v` នៅលើម៉ាស៊ីនបម្រើដើម្បីពិនិត្យកំណែពិត។",
  "A .js request returns HTML": "សំណើ .js ត្រឡប់ HTML",
  "Usually the SPA fallback (try_files ... /index.html) answered a missing file, hiding a 404.":
    "ជាធម្មតា SPA fallback (try_files ... /index.html) ឆ្លើយតបឯកសារដែលបាត់ ដោយលាក់ 404។",
  "Serve static assets with try_files $uri =404; before the SPA fallback.": "ផ្តល់ធនធានឋិតិវន្តដោយ try_files $uri =404; មុន SPA fallback។",
  "Text type without charset": "ប្រភេទអត្ថបទដោយគ្មាន charset",
  "Browsers may guess a wrong encoding (mojibake).": "កម្មវិធីរុករកអាចស្មានការអ៊ិនកូដខុស (mojibake)។",
  "X-Content-Type-Options: nosniff is missing": "បាត់ X-Content-Type-Options: nosniff",
  "Without it a browser may override the declared type.": "បើគ្មានវា កម្មវិធីរុករកអាចបដិសេធប្រភេទដែលបានប្រកាស។",
  "Browsers have to sniff the type, which can run uploaded files as scripts.":
    "កម្មវិធីរុករកត្រូវស្មានប្រភេទ ដែលអាចដំណើរការឯកសារដែលបានផ្ទុកឡើងជាស្គ្រីប។",
  Compression: "ការបង្ហាប់",
  "Make sure the request sent Accept-Encoding: gzip, br (curl does not by default; use --compressed or -H).":
    "សូមប្រាកដថាសំណើបានផ្ញើ Accept-Encoding: gzip, br (curl មិនផ្ញើតាមលំនាំដើមទេ ប្រើ --compressed ឬ -H)។",
  "Vary: Accept-Encoding is missing": "បាត់ Vary: Accept-Encoding",
  "Shared caches need it.": "ឃ្លាំងសម្ងាត់រួមត្រូវការវា។",
  "Content-Encoding is present.": "មាន Content-Encoding។",
  "No caching headers": "គ្មាន header ឃ្លាំងសម្ងាត់",
  "Browsers use heuristics (10% of the age) and CDNs may not cache at all.":
    "កម្មវិធីរុករកប្រើ heuristic (10% នៃអាយុ) ហើយ CDN អាចមិនរក្សាទុកទាល់តែសោះ។",
  "No ETag or Last-Modified": "គ្មាន ETag ឬ Last-Modified",
  "After expiry the browser must re-download the whole file instead of a 304.": "បន្ទាប់ពីផុតកំណត់ កម្មវិធីរុករកត្រូវទាញយកឯកសារទាំងមូលឡើងវិញជំនួស 304។",
  CORS: "CORS",
  "No Access-Control-Allow-Origin header": "គ្មាន header Access-Control-Allow-Origin",
  "A browser at that origin cannot read the response.": "កម្មវិធីរុករកនៅប្រភពនោះមិនអាចអានការឆ្លើយតបបានទេ។",
  "Allow-Origin * with Allow-Credentials: true": "Allow-Origin * ជាមួយ Allow-Credentials: true",
  "Browsers reject this combination, so credentialed requests fail.": "កម្មវិធីរុករកបដិសេធការផ្សំនេះ ដូច្នេះសំណើដែលមានព័ត៌មានផ្ទៀងផ្ទាត់បរាជ័យ។",
  "CORS: * origin with credentials": "CORS៖ ប្រភព * ជាមួយព័ត៌មានផ្ទៀងផ្ទាត់",
  "Browsers refuse this combination, which usually means a broken CORS config; echoing any Origin instead would be worse.":
    "កម្មវិធីរុករកបដិសេធការផ្សំនេះ ដែលជាធម្មតាមានន័យថាការកំណត់ CORS ខូច៖ ការឆ្លុះ Origin ណាក៏ដោយជំនួសនឹងអាក្រក់ជាង។",
  "Return the exact allowed origin instead of * and add Vary: Origin.": "ត្រឡប់ប្រភពដែលអនុញ្ញាតពិតប្រាកដជំនួស * ហើយបន្ថែម Vary: Origin។",
  "HSTS is enabled": "HSTS ត្រូវបានបើក",
  "Content-Security-Policy is present and has no serious weakness": "មាន Content-Security-Policy ហើយគ្មានចំណុចខ្សោយធ្ងន់ធ្ងរ",
  "No high or medium issue found by the CSP validator.": "ឧបករណ៍ផ្ទៀងផ្ទាត់ CSP រកមិនឃើញបញ្ហាខ្ពស់ ឬមធ្យមទេ។",
  "Clickjacking protection (CSP frame-ancestors)": "ការការពារ clickjacking (CSP frame-ancestors)",
  "frame-ancestors controls who can embed the page.": "frame-ancestors គ្រប់គ្រងថាអ្នកណាអាចបង្កប់ទំព័រ។",
  "Permissions-Policy is set": "បានកំណត់ Permissions-Policy",
  "Cross-Origin-Opener-Policy is set": "បានកំណត់ Cross-Origin-Opener-Policy",
  "Cross-Origin-Resource-Policy is set": "បានកំណត់ Cross-Origin-Resource-Policy",
  "Strict-Transport-Security is missing": "បាត់ Strict-Transport-Security",
  "Without HSTS a browser can be tricked into using plain HTTP (SSL stripping) on the first or later visits.":
    "បើគ្មាន HSTS កម្មវិធីរុករកអាចត្រូវបានបោកឱ្យប្រើ HTTP ធម្មតា (SSL stripping) នៅការចូលលើកដំបូង ឬក្រោយៗ។",
  "No known error pattern found": "រកមិនឃើញគំរូកំហុសដែលស្គាល់ទេ",
  "Check that the text is from error.log (lines contain [error], [crit] ...).": "ពិនិត្យថាអត្ថបទមកពី error.log (បន្ទាត់មាន [error], [crit] ...)។",
  "Overloaded, in maintenance, or no live upstream (limit_req/limit_conn also use 503).":
    "ផ្ទុកលើស កំពុងថែទាំ ឬគ្មាន upstream ដែលនៅរស់ (limit_req/limit_conn ក៏ប្រើ 503 ដែរ)។",
  "Check upstream capacity, maintenance mode or rate-limiting (limit_req).": "ពិនិត្យសមត្ថភាព upstream របៀបថែទាំ ឬការកំណត់អត្រា (limit_req)។",
  "No suspicious request patterns detected": "រកមិនឃើញគំរូសំណើគួរឱ្យសង្ស័យទេ",
  "Most connection slots are held open in keep-alive state.": "រន្ធតភ្ជាប់ភាគច្រើនត្រូវបានរក្សាបើកក្នុងស្ថានភាព keep-alive។",
  "Increase worker_connections and worker_rlimit_nofile, and check OS ulimit -n / net.core.somaxconn.":
    "បង្កើន worker_connections និង worker_rlimit_nofile ហើយពិនិត្យ ulimit -n របស់ OS / net.core.somaxconn។",
  "If connection slots are tight, lower keepalive_timeout (e.g. 15s-30s) or raise worker_connections.":
    "បើរន្ធតភ្ជាប់តឹង សូមបន្ថយ keepalive_timeout (ឧ. 15s-30s) ឬបង្កើន worker_connections។",
  "NGINX Plus connections.dropped is non-zero, meaning worker_connections or file descriptor limits were reached.":
    "connections.dropped របស់ NGINX Plus មិនមែនសូន្យ មានន័យថាបានដល់ដែនកំណត់ worker_connections ឬ file descriptor។",
  "Raise worker_connections and worker_rlimit_nofile.": "បង្កើន worker_connections និង worker_rlimit_nofile។",
  "Check upstreams serving this server_zone and inspect error.log.": "ពិនិត្យ upstream ដែលបម្រើ server_zone នេះ ហើយពិនិត្យ error.log។",
  "Check backend health, network connectivity and active health_check configuration.":
    "ពិនិត្យសុខភាព backend ការតភ្ជាប់បណ្តាញ និងការកំណត់ health_check សកម្ម។",
  "Block dotfiles in nginx with `location ~ /\\.(?!well-known) { deny all; }` and never store backups in the web root.":
    "ទប់ស្កាត់ dotfile ក្នុង nginx ដោយ `location ~ /\\.(?!well-known) { deny all; }` ហើយកុំរក្សាទុកការបម្រុងទុកក្នុង web root។",
  "Stop the other service or change the listen port": "បញ្ឈប់សេវាផ្សេង ឬប្តូរ port ស្តាប់",
  "A stale nginx master: nginx -s stop; pkill nginx; then start": "nginx master ចាស់៖ nginx -s stop; pkill nginx; បន្ទាប់មកចាប់ផ្តើម",
  "Check proxy_pass host and port, and that the app listens on 127.0.0.1 or the container network, not only on a unix socket":
    "ពិនិត្យ host និង port របស់ proxy_pass និងថាកម្មវិធីស្តាប់នៅ 127.0.0.1 ឬបណ្តាញ container មិនមែនតែនៅ unix socket ទេ",
  "In Docker use the service name, not localhost": "ក្នុង Docker ប្រើឈ្មោះសេវា មិនមែន localhost",
  "If the app is slow to start, add proxy_next_upstream and a health check": "បើកម្មវិធីចាប់ផ្តើមយឺត បន្ថែម proxy_next_upstream និង health check",
  "alias paths need matching trailing slashes: location /img/ { alias /data/img/; }":
    "ផ្លូវ alias ត្រូវមានសញ្ញាឆូតចុងដូចគ្នា៖ location /img/ { alias /data/img/; }",
  "Use try_files $uri =404 to answer cleanly": "ប្រើ try_files $uri =404 ដើម្បីឆ្លើយតបឱ្យស្អាត",
  "With root, the location prefix is appended to the path": "ជាមួយ root បុព្វបទ location ត្រូវបានបន្ថែមទៅផ្លូវ",
  "Make sure the http block has: include /etc/nginx/mime.types; default_type application/octet-stream; and add the extension: types { text/javascript js; }":
    "ប្រាកដថា http block មាន៖ include /etc/nginx/mime.types; default_type application/octet-stream; ហើយបន្ថែមកន្ទុយ៖ types { text/javascript js; }",
  "Redirect straight to the final URL (one hop): return 301 https://www.example.com$request_uri;":
    "បញ្ជូនបន្តត្រង់ទៅ URL ចុងក្រោយ (មួយលោត)៖ return 301 https://www.example.com$request_uri;",
  "Merge all linux sources into one directive.": "បញ្ចូលប្រភព linux ទាំងអស់ជា directive មួយ។",
});

/* Validator catalogue (ISSUE_CATALOG): explanations and fixes are registered under their English text, so English output is untouched. */
const CATALOG_KH: Record<string, [string, string, string]> = {
  NGX001: [
    "បាត់សញ្ញា ;",
    "directive សាមញ្ញគ្រប់ប្រភេទត្រូវតែបញ្ចប់ដោយសញ្ញា ; ។ nginx អានបន្តរហូតដល់ឃើញមួយ ហើយបរាជ័យដោយសារដែលពិបាកយល់។",
    "បន្ថែម ; នៅចុង directive។",
  ],
  NGX002: ["សញ្ញា } បិទដែលមិនរំពឹង", "សញ្ញា } បិទ block ដែលមិនធ្លាប់បើក ជាធម្មតាដោយសារ } លើស ឬបាត់ { ។", "ដក } ដែលលើសចេញ ឬបន្ថែម block បើកដែលបាត់។"],
  NGX003: ["Block មិនបានបិទ", "Block ត្រូវបានបើកដោយ { ប៉ុន្តែឯកសារចប់មុនសញ្ញា } បិទរបស់វា។", "បន្ថែម } ដែលបាត់នៅចុង block។"],
  NGX004: [
    "ខ្សែអក្សរមិនបានបញ្ចប់",
    "តម្លៃដែលដាក់ក្នុងសញ្ញាសម្រង់ចាប់ផ្តើមដោយសញ្ញាសម្រង់ ប៉ុន្តែមិនបញ្ចប់ ដូច្នេះអ្វីៗក្រោយវាត្រូវបានលេប។",
    "បិទខ្សែអក្សរដោយតួអក្សរសញ្ញាសម្រង់ដូចគ្នា។",
  ],
  NGX005: ["សេចក្តីថ្លែងទទេ", "សញ្ញា ; ឬ { ដែលវង្វេងគ្មាន directive នៅពីមុខ។", "ដកតួអក្សរដែលវង្វេងចេញ ឬបន្ថែមឈ្មោះ directive។"],
  NGX101: [
    "Directive មិនស្គាល់",
    "Directive មិនមានក្នុងមូលដ្ឋានទិន្នន័យ directive របស់ nginx។ វាអាចជាកំហុសវាយ ឬមកពី module ភាគីទីបី។",
    "ពិនិត្យអក្ខរាវិរុទ្ធក្នុងឯកសារ nginx ឬប្រាកដថា module ដែលផ្តល់វាត្រូវបានដំឡើង។",
  ],
  NGX102: [
    "Directive មិនត្រូវបានអនុញ្ញាតនៅទីនេះ",
    "Directive នីមួយៗត្រឹមត្រូវតែក្នុងបរិបទជាក់លាក់ (main, http, server, location...)។ nginx -t បរាជ័យដោយ 'directive is not allowed here'។",
    "ផ្លាស់ទី directive ទៅបរិបទមួយដែលអនុញ្ញាត។",
  ],
  NGX103: [
    "ចំនួនអាគុយម៉ង់ខុស",
    "Directive ត្រូវបានផ្តល់អាគុយម៉ង់តិច ឬច្រើនជាងដែលវាទទួលយក។ nginx រាយការណ៍ 'invalid number of arguments'។",
    "ប្រើចំនួនអាគុយម៉ង់ដែលបង្ហាញក្នុងឯកសារយោង directive។",
  ],
  NGX104: ["អាគុយម៉ង់មិនត្រឹមត្រូវ", "អាគុយម៉ង់មិនមានទម្រង់ដែលរំពឹង (on/off, លេខ, ទំហំដូច 10m, ពេលវេលាដូច 30s ឬពាក្យគន្លឹះថេរ)។", "ប្រើតម្លៃនៃប្រភេទដែលរំពឹង។"],
  NGX105: [
    "Directive ស្ទួន",
    "Directive នេះអាចលេចឡើងតែម្តងក្នុងមួយ block៖ nginx បរាជ័យដោយ 'is duplicate'។",
    "រក្សាច្បាប់ចម្លងមួយនៃ directive ឬបញ្ចូលតម្លៃរួមគ្នា។",
  ],
  NGX106: [
    "ត្រូវការ nginx ថ្មីជាងនេះ",
    "Directive ត្រូវបានបន្ថែមក្នុងកំណែក្រោយជាងគោលដៅ ដូច្នេះ nginx គោលដៅរាយការណ៍ 'unknown directive'។",
    "ដំឡើងកំណែ nginx ជ្រើសសមមូលចាស់ ឬដក directive ចេញ។",
  ],
  NGX107: [
    "ហួសសម័យ ឬបានដកចេញ",
    "Directive ឬប៉ារ៉ាម៉ែត្រហួសសម័យ (នៅតែដំណើរការ ប៉ុន្តែព្រមាន) ឬបានដកចេញ (nginx បដិសេធចាប់ផ្តើម) ក្នុងកំណែគោលដៅ។",
    "ប្រើការជំនួសដែលបានណែនាំ។",
  ],
  NGX108: [
    "Module មិនអាចប្រើបាន",
    "Directive មកពី module ដែលមិនមែនជាផ្នែកនៃការ build nginx លំនាំដើម។",
    "ដំឡើង ឬ compile module (និង load_module ប្រសិនបើ dynamic) ឬដក directive ចេញ។",
  ],
  NGX109: ["សម្រាប់តែ NGINX Plus", "Directive មានតែក្នុងកំណែពាណិជ្ជកម្ម NGINX Plus ប៉ុណ្ណោះ។", "ប្រើ NGINX Plus ឬប្រើជម្រើស Open Source។"],
  NGX110: [
    "Block មិនត្រូវគ្នា",
    "Directive block ត្រូវបានសរសេរដូច directive សាមញ្ញ (គ្មាន { }) ឬ directive សាមញ្ញត្រូវបានផ្តល់ block។",
    "បន្ថែម block { } ឬបញ្ចប់ directive ដោយសញ្ញា ; ។",
  ],
  NGX111: ["លក្ខខណ្ឌ if មិនត្រឹមត្រូវ", "លក្ខខណ្ឌរបស់ if ត្រូវដាក់ក្នុងវង់ក្រចក ឧទាហរណ៍ if ($host = example.com) { ... }។", "សរសេរលក្ខខណ្ឌក្នុង ( )។"],
  NGX112: [
    "Regular expression មិនត្រឹមត្រូវ",
    "មិនអាច compile គំរូបានទេ។ nginx -t បរាជ័យដោយ 'pcre_compile() failed'។",
    "ជួសជុលគំរូ៖ ដាក់ក្នុងសញ្ញាសម្រង់ពេលវាមាន { } ឬ ; ។",
  ],
  NGX113: [
    "ប្រភេទកែប្រែ location មិនត្រឹមត្រូវ",
    "Location ដែលមានអាគុយម៉ង់ពីរត្រូវការ =, ~, ~*, ^~ (ឬ @name សម្រាប់ location មានឈ្មោះ) មួយជាមុន។",
    "ប្រើប្រភេទកែប្រែត្រឹមត្រូវ។",
  ],
  NGX201: [
    "Zone មិនស្គាល់",
    "Zone កំណត់ ឬឃ្លាំងសម្ងាត់ត្រូវបានប្រើ ប៉ុន្តែមិនធ្លាប់កំណត់ ដូច្នេះ nginx បរាជ័យដោយ 'zero size shared memory zone' ឬ 'unknown zone'។",
    "កំណត់ zone ដោយ limit_req_zone / limit_conn_zone / proxy_cache_path (keys_zone=) ក្នុង http block។",
  ],
  NGX202: [
    "proxy_pass មិនអនុញ្ញាត URI",
    "proxy_pass មិនអាចមានផ្នែក URI ក្នុង location regex, if block ឬ limit_except បានទេ។",
    "ដក URI ចេញពី proxy_pass ឬប្រើ prefix location ជាមួយ rewrite ... break។",
  ],
  NGX203: [
    "Upstream មិនស្គាល់",
    "proxy_pass ដាក់ឈ្មោះ host ដែលមិនមែនជា upstream ដែលបានកំណត់។ បើជាឈ្មោះ DNS វាត្រូវដោះស្រាយបានពេល nginx ចាប់ផ្តើម។",
    "កំណត់ upstream block ឬប្រើឈ្មោះ host ឬ IP ដែលដោះស្រាយបាន។",
  ],
  NGX204: ["default_server ស្ទួន", "ម៉ាស៊ីនបម្រើពីរអះអាង default_server សម្រាប់អាសយដ្ឋាន និង port ដូចគ្នា។", "រក្សា default_server លើម៉ាស៊ីនបម្រើតែមួយ។"],
  NGX205: [
    "បាត់វិញ្ញាបនបត្រ TLS",
    "ម៉ាស៊ីនបម្រើស្តាប់ជាមួយ ssl ប៉ុន្តែគ្មាន ssl_certificate / ssl_certificate_key អនុវត្តចំពោះវា។",
    "បន្ថែម ssl_certificate និង ssl_certificate_key (ឬ ssl_reject_handshake on)។",
  ],
  NGX206: [
    "ឈ្មោះម៉ាស៊ីនបម្រើប៉ះទង្គិច",
    "server_name ដូចគ្នាត្រូវបានប្រើដោយម៉ាស៊ីនបម្រើច្រើនជាងមួយលើអាសយដ្ឋាន listen ដូចគ្នា ដូច្នេះប្រើតែមួយដំបូង។",
    "ផ្តល់ឈ្មោះតែមួយគត់ដល់ម៉ាស៊ីនបម្រើនីមួយៗ។",
  ],
  NGX207: ["បាត់ keys_zone", "proxy_cache_path និង directive ស្រដៀងគ្នាត្រូវការប៉ារ៉ាម៉ែត្រ keys_zone=name:size។", "បន្ថែម keys_zone=name:10m។"],
  NGX208: [
    "មិនគាំទ្រ backup",
    "ip_hash និង hash មិនអាចប្រើម៉ាស៊ីនបម្រើ backup បានទេ៖ nginx បរាជ័យដោយ 'balancing method does not support parameter backup'។",
    "ដក backup ចេញ ឬប្រើ round robin / least_conn សម្រាប់ failover។",
  ],
  NGX209: [
    "អថេរមិនស្គាល់",
    "អថេរមិនមែនជាអថេរ nginx ដែលភ្ជាប់មកជាមួយ ហើយមិនត្រូវបានកំណត់ដោយ map, geo, set, split_clients ឬ auth_request_set ក្នុងឯកសារនេះទេ។ nginx -t បរាជ័យដោយ 'unknown variable' លើកលែងតែ module កំណត់វា។",
    "កំណត់វាដោយ map ឬ set ឬជួសជុលអក្ខរាវិរុទ្ធ។",
  ],
  NGX900: ["បំណែក", "អត្ថបទមិនមែនជា nginx.conf ពេញលេញទេ ដូច្នេះវាត្រូវបានពិនិត្យជាផ្នែកមួយនៃវា។", "មិនចាំបាច់ទេ។ បិទភ្ជាប់ឯកសារពេញលេញសម្រាប់ការពិនិត្យពេញលេញបំផុត។"],
};
for (const [code, [t, e, f]] of Object.entries(CATALOG_KH)) {
  const c = ISSUE_CATALOG[code];
  if (!c) continue;
  EXACT[c.title] ??= t;
  EXACT[c.explanation] = e;
  EXACT[c.fix] ??= f;
}

const LABELS: Record<string, string> = {
  Contexts: "បរិបទ",
  Arguments: "អាគុយម៉ង់",
  Default: "លំនាំដើម",
  Since: "ចាប់តាំងពី",
  Module: "module",
  Repeatable: "អាចធ្វើម្តងទៀត",
  Fix: "ដំណោះស្រាយ",
  Why: "ហេតុផល",
  "Normalized URI": "URI ធម្មតា",
  Pattern: "pattern",
  reason: "ហេតុផល",
  Validation: "ការផ្ទៀងផ្ទាត់",
};
const SEV: Record<string, string> = {
  CRITICAL: "ធ្ងន់ធ្ងរបំផុត",
  HIGH: "ខ្ពស់",
  MEDIUM: "មធ្យម",
  LOW: "ទាប",
  INFO: "ព័ត៌មាន",
  ERROR: "កំហុស",
  WARNING: "ការព្រមាន",
};
const CAT: Record<string, string> = { security: "សុវត្ថិភាព", performance: "ប្រសិទ្ធភាព", reliability: "ភាពជឿជាក់" };
const STATUS_KH: Record<string, string> = {
  "Bad Request": "សំណើមិនត្រឹមត្រូវ",
  "Not Found": "រកមិនឃើញ",
  "Internal Server Error": "កំហុសម៉ាស៊ីនមេខាងក្នុង",
  "Bad Gateway": "Gateway មិនត្រឹមត្រូវ",
  "Service Unavailable": "សេវាមិនអាចប្រើបាន",
  "Gateway Timeout": "Gateway អស់ពេល",
  Forbidden: "ត្រូវបានហាមឃាត់",
  Unauthorized: "មិនមានការអនុញ្ញាត",
  "Request Entity Too Large": "body សំណើធំពេក",
};

type Rule = [RegExp, (m: RegExpExecArray) => string];
const RULES: Rule[] = [
  [/^(\d+) × HTTP (\d+) (.+) \((.+)%\)$/, (m) => `${m[1]} × HTTP ${m[2]} ${STATUS_KH[m[3]] ?? m[3]} (${m[4]}%)`],
  [/^(\d+) request\(s\) exceeded (.+) s \((.+)%\)$/, (m) => `សំណើ ${m[1]} លើសពី ${m[2]} s (${m[3]}%)`],
  [/^(\d+) request\(s\) hit the ~60 s default timeout$/, (m) => `សំណើ ${m[1]} ជួបរយៈពេលអស់ម៉ោងលំនាំដើមប្រហែល 60 s`],
  [/^(\d+) request\(s\) retried across multiple upstream attempts$/, (m) => `សំណើ ${m[1]} ត្រូវបានសាកល្បងម្តងទៀតឆ្លងកាត់ការព្យាយាម upstream ច្រើន`],
  [/^(\d+) upstream response\(s\) exceeded (.+) s$/, (m) => `ការឆ្លើយតប upstream ${m[1]} លើសពី ${m[2]} s`],
  [/^(\d+) upstream attempt\(s\) returned 5xx$/, (m) => `ការព្យាយាម upstream ${m[1]} ត្រឡប់ 5xx`],
  [/^Elevated 5xx server error rate \((.+)\)$/, (m) => `អត្រាកំហុសម៉ាស៊ីនមេ 5xx ខ្ពស់ (${m[1]})`],
  [/^High 4xx client error rate \((.+)\)$/, (m) => `អត្រាកំហុសអតិថិជន 4xx ខ្ពស់ (${m[1]})`],
  [/^Upstream connection refused \(x(\d+)\)$/, (m) => `ការតភ្ជាប់ upstream ត្រូវបានបដិសេធ (x${m[1]})`],
  [/^Content-Security-Policy has (\d+) weakness\(es\)$/, (m) => `Content-Security-Policy មានចំណុចខ្សោយ ${m[1]}`],
  [/^(.+): HttpOnly flag missing$/, (m) => `${m[1]}៖ បាត់ flag HttpOnly`],
  [/^(.+): SameSite not set$/, (m) => `${m[1]}៖ មិនបានកំណត់ SameSite`],
  [/^(.+): Secure flag missing$/, (m) => `${m[1]}៖ បាត់ flag Secure`],
  [/^(.+): SameSite=None without Secure$/, (m) => `${m[1]}៖ SameSite=None ដោយគ្មាន Secure`],
  [/^(.+): flags look good$/, (m) => `${m[1]}៖ flag មើលទៅល្អ`],
  [/^Path traversal attempt \((\d+) hits?\)$/, (m) => `ការព្យាយាម path traversal (ចំនួន ${m[1]})`],
  [/^SQL injection attempt \((\d+) hits?\)$/, (m) => `ការព្យាយាម SQL injection (ចំនួន ${m[1]})`],
  [/^Security scanner User-Agent \((\d+) hits?\)$/, (m) => `User-Agent របស់ឧបករណ៍ស្កេនសុវត្ថិភាព (ចំនួន ${m[1]})`],
  [/^Sensitive file or backup probe \((\d+) hits?\)$/, (m) => `ការស៊ើបរកឯកសាររសើប ឬឯកសារបម្រុង (ចំនួន ${m[1]})`],
  [/^nginx (\S+) is end of life$/, (m) => `nginx ${m[1]} ផុតកំណត់ការគាំទ្រ`],
  [/^Internal header (\S+) is exposed to clients$/, (m) => `header ខាងក្នុង ${m[1]} ត្រូវបានបង្ហាញដល់អតិថិជន`],
  [
    /^(\d+) dropped connections, (\d+) active \((\d+) reading, (\d+) writing, (\d+) waiting\)\.$/,
    (m) => `ការតភ្ជាប់ដែលបោះបង់ ${m[1]} សកម្ម ${m[2]} (កំពុងអាន ${m[3]} កំពុងសរសេរ ${m[4]} កំពុងរង់ចាំ ${m[5]})។`,
  ],
  [/^(\d+) requests \((.+)\) across (\d+) time bucket\(s\)\.$/, (m) => `សំណើ ${m[1]} (${m[2]}) ក្នុងចន្លោះពេល ${m[3]}។`],
  [/^(\d+) of (\d+) requests returned 5xx server errors\.$/, (m) => `សំណើ ${m[1]} ក្នុងចំណោម ${m[2]} ត្រឡប់កំហុសម៉ាស៊ីនមេ 5xx។`],
  [
    /^(\d+) of (\d+) requests returned 4xx errors \(.*\)\.$/,
    (m) => `សំណើ ${m[1]} ក្នុងចំណោម ${m[2]} ត្រឡប់កំហុស 4xx (ទំព័រមិនមាន សំណើមិនត្រឹមត្រូវ ឬការស៊ើបរកដោយឧបករណ៍ស្កេន)។`,
  ],
  [/^(\d+) unique client IPs across (\d+) requests\.$/, (m) => `IP អតិថិជនខុសគ្នា ${m[1]} ក្នុងសំណើ ${m[2]}។`],
  [/^Max upstream response time was (.+)\.$/, (m) => `ពេលវេលាឆ្លើយតប upstream អតិបរមាគឺ ${m[1]}។`],
  [/^p95 is (.+), p99 is (.+), max is (.+)\.$/, (m) => `p95 គឺ ${m[1]} p99 គឺ ${m[2]} អតិបរមាគឺ ${m[3]}។`],
  [
    /^Affects nginx (\S+) to (\S+)\. Fixed in (.+?)\. Some features \(mp4, mail, HTTP\/3, resolver\) must be enabled for the bug to be reachable\.$/,
    (m) => `ប៉ះពាល់ nginx ${m[1]} ដល់ ${m[2]}។ ជួសជុលនៅ ${m[3]}។ មុខងារមួយចំនួន (mp4, mail, HTTP/3, resolver) ត្រូវតែបើក ទើបកំហុសនេះអាចទៅដល់។`,
  ],
  [
    /^Upgrade to (\S+) or later, or backport-patched distro packages\.$/,
    (m) => `ដំឡើងកំណែទៅ ${m[1]} ឬថ្មីជាងនេះ ឬកញ្ចប់ distro ដែលបាន backport ការជួសជុល។`,
  ],
  [/^List the exact hosts that (\S+) needs\.$/, (m) => `រាយបញ្ជី host ពិតប្រាកដដែល ${m[1]} ត្រូវការ។`],
  [/^(\S+) allows https:, which permits any matching host\.$/, (m) => `${m[1]} អនុញ្ញាត https: ដែលអនុញ្ញាតគ្រប់ host ដែលត្រូវគ្នា។`],
  [
    /^(\S+) allows 'unsafe-inline', which weakens protection against XSS\. Prefer nonces or hashes\.$/,
    (m) => `${m[1]} អនុញ្ញាត 'unsafe-inline' ដែលធ្វើឱ្យការការពារ XSS ខ្សោយ។ ត្រូវប្រើ nonce ឬ hash ជំនួស។`,
  ],
  [/^ssl_protocols allows (.+), which are broken or deprecated\.$/, (m) => `ssl_protocols អនុញ្ញាត ${m[1]} ដែលខូច ឬហួសសម័យ។`],
  [
    /^proxy_pass uses the (\S+ s) defaults, which may be too long or too short for this backend\.$/,
    (m) => `proxy_pass ប្រើលំនាំដើម ${m[1]} ដែលអាចវែងពេក ឬខ្លីពេកសម្រាប់ backend នេះ។`,
  ],
  [
    /^location (\S+) with alias (\S+) lets (\S+) read files outside the alias directory\.$/,
    (m) => `location ${m[1]} ជាមួយ alias ${m[2]} អនុញ្ញាតឱ្យ ${m[3]} អានឯកសារក្រៅថត alias។`,
  ],
  [/^HSTS max-age is short \((\d+) s\)$/, (m) => `HSTS max-age ខ្លី (${m[1]} s)`],
  [/^Top paths returning (\d+)$/, (m) => `ផ្លូវកំពូលដែលត្រឡប់ ${m[1]}`],
  [/^# (\d+) directive\(s\)(?: \(first (\d+) shown\))?$/, (m) => `# directive ${m[1]}${m[2] ? ` (បង្ហាញ ${m[2]} ដំបូង)` : ""}`],
  [/^- Availability for nginx (\S+): (.+)$/, (m) => `- ភាពអាចប្រើបានសម្រាប់ nginx ${m[1]}៖ ${khs(m[2])}`],
  [/^needs nginx (\S+)\+$/, (m) => `ត្រូវការ nginx ${m[1]}+`],
  [/^needs module (\S+)$/, (m) => `ត្រូវការ module ${m[1]}`],
  [/^removed in (\S+)$/, (m) => `ត្រូវបានដកចេញនៅ ${m[1]}`],
  [/^(\d+)\+ arguments$/, (m) => `អាគុយម៉ង់ ${m[1]}+`],
  [/^(\d+) arguments?$/, (m) => `អាគុយម៉ង់ ${m[1]}`],
  [/^(\d+)-(\d+) arguments$/, (m) => `អាគុយម៉ង់ ${m[1]}-${m[2]}`],
  [
    /^(VALID|INVALID): (\d+) error\(s\), (\d+) warning\(s\) - checked as (\S+(?: \S+)?) context for nginx (\S+) (.+)$/,
    (m) => `${m[1] === "VALID" ? "ត្រឹមត្រូវ" : "មិនត្រឹមត្រូវ"}៖ កំហុស ${m[2]} ការព្រមាន ${m[3]} - បានពិនិត្យជាបរិបទ ${m[4]} សម្រាប់ nginx ${m[5]} ${m[6]}`,
  ],
  [
    /^Score (\d+)\/100 \(grade (\S+)\) - (.+)$/,
    (m) => `ពិន្ទុ ${m[1]}/100 (កម្រិត ${m[2]}) - ${m[3].replace(/\b(security|performance|reliability)\b/g, (w) => CAT[w])}`,
  ],
  [
    /^\[(CRITICAL|HIGH|MEDIUM|LOW|INFO)\] (security|performance|reliability) line (\d+): (.+)$/,
    (m) => `[${SEV[m[1]]}] ${CAT[m[2]]} បន្ទាត់ ${m[3]}៖ ${khs(m[4])}`,
  ],
  [/^line (\d+): invalid regex (.+)$/, (m) => `បន្ទាត់ ${m[1]}៖ regex មិនត្រឹមត្រូវ ${m[2]}`],
  [/^line (\d+): rewrite (.+) - no match on (.+)$/, (m) => `បន្ទាត់ ${m[1]}៖ rewrite ${m[2]} - មិនត្រូវគ្នានៅលើ ${m[3]}`],
  [/^line (\d+): rewrite (.+) -> (.+)$/, (m) => `បន្ទាត់ ${m[1]}៖ rewrite ${m[2]} -> ${m[3]}`],
  [/^(2\. |3\. )Longest matching prefix: (.+)$/, (m) => `${m[1]}prefix ដែលត្រូវគ្នាវែងបំផុត៖ ${m[2]}`],
  [/^3\. First matching regex in file order: (.+)$/, (m) => `3. regex ដំបូងដែលត្រូវគ្នាតាមលំដាប់ឯកសារ៖ ${m[1]}`],
  [/^(\d)\. Regex (.+) does not match\.$/, (m) => `${m[1]}. Regex ${m[2]} មិនត្រូវគ្នា។`],
  [/^MATCH( +)(.+)$/, (m) => `ត្រូវគ្នា${m[1]}${m[2]}`],
  [/^NO MATCH( +)(.+)$/, (m) => `មិនត្រូវគ្នា${m[1]}${m[2]}`],
];

const SEVKH: Record<string, string> = { ERROR: "កំហុស", WARNING: "ការព្រមាន", INFO: "ព័ត៌មាន" };
RULES.push(
  [/^(\d+:\d+)(\s+)(ERROR|WARNING|INFO)(\s+)(NGX\d+)(\s{2})(.+)$/, (m) => `${m[1]}${m[2]}${SEVKH[m[3]]}${m[4]}${m[5]}${m[6]}${khs(m[7])}`],
  [/^Missing ";" after "(.+)"\.$/, (m) => `បាត់ ";" បន្ទាប់ពី "${m[1]}"។`],
  [/^Missing ";" after "(.+)" at the end of the file\.$/, (m) => `បាត់ ";" បន្ទាប់ពី "${m[1]}" នៅចុងឯកសារ។`],
  [/^Unexpected "\}" without a matching "\{"\.$/, () => 'សញ្ញា "}" ដែលមិនរំពឹង ដោយគ្មាន "{" ត្រូវគ្នា។'],
  [/^Unexpected ";" \(empty statement\)\.$/, () => 'សញ្ញា ";" ដែលមិនរំពឹង (សេចក្តីថ្លែងទទេ)។'],
  [/^Unexpected "\{" without a directive name\.$/, () => 'សញ្ញា "{" ដែលមិនរំពឹង ដោយគ្មានឈ្មោះ directive។'],
  [/^Unclosed block: "(.+)" is missing its closing "\}"\.$/, (m) => `Block មិនបានបិទ៖ "${m[1]}" បាត់ "}" បិទរបស់វា។`],
  [/^Unterminated quoted string\.$/, () => "ខ្សែអក្សរក្នុងសញ្ញាសម្រង់មិនបានបញ្ចប់។"],
  [/^Unknown directive "(.+)"\.$/, (m) => `Directive មិនស្គាល់ "${m[1]}"។`],
  [/^"(.+)" takes (.+) argument\(s\) but got (\d+)\.$/, (m) => `"${m[1]}" ទទួលអាគុយម៉ង់ ${m[2]} ប៉ុន្តែទទួលបាន ${m[3]}។`],
  [/^"(.+)" needs nginx (\S+) or newer \(target (\S+)\)\.$/, (m) => `"${m[1]}" ត្រូវការ nginx ${m[2]} ឬថ្មីជាងនេះ (គោលដៅ ${m[3]})។`],
  [/^"(.+)" was removed in nginx (\S+) \(target (\S+)\)\.$/, (m) => `"${m[1]}" ត្រូវបានដកចេញនៅ nginx ${m[2]} (គោលដៅ ${m[3]})។`],
  [
    /^"(.+)" needs the (\S+) module, which is not selected for this target\.$/,
    (m) => `"${m[1]}" ត្រូវការ module ${m[2]} ដែលមិនត្រូវបានជ្រើសសម្រាប់គោលដៅនេះ។`,
  ],
  [/^"(.+)" is available only in NGINX Plus\.$/, (m) => `"${m[1]}" មានតែក្នុង NGINX Plus ប៉ុណ្ណោះ។`],
  [/^"(.+)" is duplicate in this block \(first at line (\d+)\)\.$/, (m) => `"${m[1]}" ស្ទួនក្នុង block នេះ (ដំបូងនៅបន្ទាត់ ${m[2]})។`],
  [/^The condition of if must be wrapped in parentheses\.$/, () => "លក្ខខណ្ឌរបស់ if ត្រូវដាក់ក្នុងវង់ក្រចក។"],
  [/^"(.+)" is not a location modifier \(use =, ~, ~\* or \^~\)\.$/, (m) => `"${m[1]}" មិនមែនជាប្រភេទកែប្រែ location ទេ (ប្រើ =, ~, ~* ឬ ^~)។`],
  [/^Unknown listen parameter "(.+)"\.$/, (m) => `ប៉ារ៉ាម៉ែត្រ listen មិនស្គាល់ "${m[1]}"។`],
  [/^Unknown server parameter "(.+)"\.$/, (m) => `ប៉ារ៉ាម៉ែត្រ server មិនស្គាល់ "${m[1]}"។`],
  [/^listen \.\.\. quic needs nginx 1\.25\.0 or newer\.$/, () => "listen ... quic ត្រូវការ nginx 1.25.0 ឬថ្មីជាងនេះ។"],
  [
    /^Add "reuseport" to the first quic listen so QUIC packets reach the right worker\.$/,
    () => 'បន្ថែម "reuseport" ទៅ quic listen ដំបូង ដើម្បីឱ្យកញ្ចប់ QUIC ទៅដល់ worker ត្រឹមត្រូវ។',
  ],
  [/^Another server is already default_server for (.+)\.$/, (m) => `ម៉ាស៊ីនបម្រើផ្សេងជា default_server រួចហើយសម្រាប់ ${m[1]}។`],
  [/^proxy_pass "(.+)" must not contain a URI here\.$/, (m) => `proxy_pass "${m[1]}" មិនត្រូវមាន URI នៅទីនេះទេ។`],
  [
    /^proxy_pass must start with http:\/\/ or https:\/\/ \(got "(.+)"\)\.$/,
    (m) => `proxy_pass ត្រូវចាប់ផ្តើមដោយ http:// ឬ https:// (ទទួលបាន "${m[1]}")។`,
  ],
  [/^(\S+) needs a zone=name:size parameter\.$/, (m) => `${m[1]} ត្រូវការប៉ារ៉ាម៉ែត្រ zone=name:size។`],
  [/^(\S+) needs keys_zone=name:size\.$/, (m) => `${m[1]} ត្រូវការ keys_zone=name:size។`],
  [/^"backup" cannot be combined with (\S+)\.$/, (m) => `"backup" មិនអាចផ្សំជាមួយ ${m[1]} បានទេ។`],
  [/^Add zone=name:10m\.$/, () => "បន្ថែម zone=name:10m។"],
  [
    /^server_name "(.+)" is already used by another server on (.+)\.$/,
    (m) => `server_name "${m[1]}" ត្រូវបានប្រើដោយម៉ាស៊ីនបម្រើផ្សេងរួចហើយនៅ ${m[2]}។`,
  ],
  [/^"(.+)" is not a valid HTTP status code\.$/, (m) => `"${m[1]}" មិនមែនជាកូដស្ថានភាព HTTP ត្រឹមត្រូវទេ។`],
  [/^The third argument of (\S+) must be "always"\.$/, (m) => `អាគុយម៉ង់ទីបីរបស់ ${m[1]} ត្រូវតែជា "always"។`],
  [/^"(.+)" is not a TLS protocol name\.$/, (m) => `"${m[1]}" មិនមែនជាឈ្មោះ protocol TLS ទេ។`],
  [
    /^The server listens with "ssl" but has no ssl_certificate and ssl_certificate_key\.$/,
    () => 'ម៉ាស៊ីនបម្រើស្តាប់ជាមួយ "ssl" ប៉ុន្តែគ្មាន ssl_certificate និង ssl_certificate_key។',
  ],
  [/^Checked as a fragment inside the (.+) context\.$/, (m) => `បានពិនិត្យជាបំណែកក្នុងបរិបទ ${m[1]}។`],
  [
    /^Variable \$(\S+) is not built in and is not defined in this config\.$/,
    (m) => `អថេរ $${m[1]} មិនមែនភ្ជាប់មកជាមួយ ហើយមិនត្រូវបានកំណត់ក្នុងការកំណត់នេះទេ។`,
  ],
  [
    /^"(.+)" is not a defined upstream; it must be a resolvable host name\.$/,
    (m) => `"${m[1]}" មិនមែនជា upstream ដែលបានកំណត់ទេ៖ វាត្រូវតែជាឈ្មោះ host ដែលដោះស្រាយបាន។`,
  ],
  [/^Argument "(.+)" of "(.+)" (.+)\.$/, (m) => `អាគុយម៉ង់ "${m[1]}" របស់ "${m[2]}" ${m[3]}។`],
  [/^The pattern "(.+)" in (\S+) may not compile: (.+)\.$/, (m) => `គំរូ "${m[1]}" ក្នុង ${m[2]} អាចមិន compile៖ ${m[3]}។`],
  // certificate / TLS / DNS / header / CORS / cache / CSP dynamic prose
  [/^Server certificate valid for (\d+) more days$/, (m) => `វិញ្ញាបនបត្រម៉ាស៊ីនបម្រើមានសុពលភាពបន្ថែម ${m[1]} ថ្ងៃ`],
  [/^Server certificate expires in (\d+) days?$/, (m) => `វិញ្ញាបនបត្រម៉ាស៊ីនបម្រើផុតកំណត់ក្នុង ${m[1]} ថ្ងៃ`],
  [/^Expires (\d{4}-\d{2}-\d{2})\.$/, (m) => `ផុតកំណត់ ${m[1]}។`],
  [/^Negotiated (\S+)$/, (m) => `បានចរចា ${m[1]}`],
  [/^Cipher (\S+)$/, (m) => `Cipher ${m[1]}`],
  [/^Verify: (.+)$/, (m) => `ការផ្ទៀងផ្ទាត់៖ ${m[1]}`],
  [/^openssl verification: (.+)$/, (m) => `ការផ្ទៀងផ្ទាត់ openssl៖ ${m[1]}`],
  [
    /^Its issuer is (".+")\. Without the intermediate certificate many clients cannot build a path to a trusted root\.$/,
    (m) => `អ្នកចេញរបស់វាគឺ ${m[1]}។ បើគ្មានវិញ្ញាបនបត្រកម្រិតកណ្តាល client ច្រើនមិនអាចបង្កើតផ្លូវទៅ root ដែលទុកចិត្តបានទេ។`,
  ],
  [/^Certificate does not cover (\S+)$/, (m) => `វិញ្ញាបនបត្រមិនគ្របដណ្តប់ ${m[1]}`],
  [
    /^Names in the certificate: (.+)\. Browsers show a name mismatch error\.$/,
    (m) => `ឈ្មោះក្នុងវិញ្ញាបនបត្រ៖ ${m[1]}។ កម្មវិធីរុករកបង្ហាញកំហុសឈ្មោះមិនត្រូវគ្នា។`,
  ],
  [/^Key (\S+) (\d+) bits$/, (m) => `សោ ${m[1]} ${m[2]} ប៊ីត`],
  [/^Unknown directive "(.+)"$/, (m) => `Directive មិនស្គាល់ "${m[1]}"`],
  [/^Directive (\S+) appears more than once$/, (m) => `Directive ${m[1]} លេចឡើងលើសពីមួយដង`],
  [/^(\S+) allows 'unsafe-eval'$/, (m) => `${m[1]} អនុញ្ញាត 'unsafe-eval'`],
  [/^(\S+) allows any host \(\*\)$/, (m) => `${m[1]} អនុញ្ញាតគ្រប់ host (*)`],
  [/^(\S+) allows a whole scheme \((.+)\)$/, (m) => `${m[1]} អនុញ្ញាត scheme ទាំងមូល (${m[2]})`],
  [/^(\S+) is served as (\S+)$/, (m) => `${m[1]} ត្រូវបានផ្តល់ជា ${m[2]}`],
  [/^Expected (.+)\. The wrong type can break rendering\.$/, (m) => `រំពឹង ${m[1]}។ ប្រភេទខុសអាចធ្វើឱ្យការបង្ហាញខូច។`],
  [/^Site is up \((\d+)\)$/, (m) => `គេហទំព័រដំណើរការ (${m[1]})`],
  [/^(\d+) headers? inspected\.$/, (m) => `បានពិនិត្យ header ${m[1]}។`],
  [/^(\d+) redirects in a row$/, (m) => `ការបញ្ជូនបន្ត ${m[1]} ជាប់គ្នា`],
  [/^max-age=(\d+) seconds\.$/, (m) => `max-age=${m[1]} វិនាទី។`],
  [/^(\S+\/\S+) came back uncompressed$/, (m) => `${m[1]} ត្រឡប់មកវិញដោយមិនបានបង្ហាប់`],
  [/^Response is compressed \((.+)\)$/, (m) => `ការឆ្លើយតបត្រូវបានបង្ហាប់ (${m[1]})`],
  [/^(\d+) connection\(s\) dropped \(accepts > handled\)$/, (m) => `ការតភ្ជាប់ ${m[1]} ត្រូវបានបោះបង់ (accepts > handled)`],
  [/^nginx accepted ([\d,]+) connections but only handled ([\d,]+)\.$/, (m) => `nginx បានទទួលការតភ្ជាប់ ${m[1]} ប៉ុន្តែបានដោះស្រាយតែ ${m[2]}។`],
  [/^([\d.]+)% of active connections are idle \((.+)\)$/, (m) => `${m[1]}% នៃការតភ្ជាប់សកម្មទំនេរ (${m[2]})`],
  [/^(\d+) dropped connection\(s\) reported$/, (m) => `រាយការណ៍ការតភ្ជាប់ដែលបោះបង់ ${m[1]}`],
  [/^Server zone "(.+)" has (\d+) 5xx responses$/, (m) => `តំបន់ម៉ាស៊ីនបម្រើ "${m[1]}" មានការឆ្លើយតប 5xx ${m[2]}`],
  [/^(\d+) of (\d+) requests in zone "(.+)" returned 5xx errors\.$/, (m) => `សំណើ ${m[1]} ក្នុងចំណោម ${m[2]} ក្នុងតំបន់ "${m[3]}" ត្រឡប់កំហុស 5xx។`],
  [/^Upstream peer (\S+) in "(.+)" is unhealthy$/, (m) => `Upstream peer ${m[1]} ក្នុង "${m[2]}" មិនល្អ`],
  [/^Peer reported state "(.+)" with (\d+) failure\(s\)\.$/, (m) => `Peer រាយការណ៍ស្ថានភាព "${m[1]}" ជាមួយការបរាជ័យ ${m[2]}។`],
  [/^Scanned (\d+) requests against (.+) rules\.$/, (m) => `បានស្កេនសំណើ ${m[1]} ប្រឆាំងនឹងច្បាប់ ${m[2]}។`],
  [
    /^End of life \((.+)\)\. Upstream publishes security fixes only for the newest stable \((\S+)\) and mainline \((\S+)\) lines\. Distribution packages may still be patched: check your distro's changelog\.$/,
    (m) =>
      `ផុតកំណត់ការគាំទ្រ (${m[1]})។ Upstream ផ្សព្វផ្សាយការជួសជុលសុវត្ថិភាពតែសម្រាប់ stable ថ្មីបំផុត (${m[2]}) និង mainline (${m[3]}) ប៉ុណ្ណោះ។ កញ្ចប់ distro អាចនៅតែត្រូវបាន patch៖ ពិនិត្យ changelog របស់ distro របស់អ្នក។`,
  ],
  [/^nginx (\d[\d.]*)$/, (m) => `nginx ${m[1]}`],
);

/** Translate one string: exact entry, then a template, otherwise unchanged. */
export function khs(s: string): string {
  if (!s) return s;
  const e = Object.hasOwn(EXACT, s) ? EXACT[s] : undefined;
  if (e !== undefined) return e;
  for (const [re, fn] of RULES) {
    const m = re.exec(s);
    if (m) {
      const out = fn(m);
      if (out) return out;
    }
  }
  return s;
}

/** A multi-line fix ("1. step\n2. step") or a "; "-joined detail: each line / part on its own. */
function khMulti(s: string): string {
  const whole = khs(s);
  if (whole !== s) return whole;
  if (s.includes("\n"))
    return s
      .split("\n")
      .map((l) => {
        const m = /^(\d+\. )(.*)$/.exec(l);
        return m ? m[1] + khStep(m[2]) : khs(l);
      })
      .join("\n");
  if (s.includes("; ")) {
    const parts = s.split("; ").map((p) => khs(p));
    return parts.join("; ");
  }
  return s;
}

/** A numbered fix step: whole step, or "text: command" / "command to do something". */
function khStep(s: string): string {
  const whole = khs(s);
  if (whole !== s) return whole;
  const c = /^(.*?)(:)( .+)$/.exec(s);
  if (c && khs(c[1]) !== c[1]) return khs(c[1]) + "៖" + c[3];
  const t = /^(.+?) (to see compiled modules|to find the process)$/.exec(s);
  if (t) return t[1] + " " + khs(t[2]);
  return s;
}

/** Translate one line of a text result: keeps indentation, never touches `#` comment lines or configuration. */
export function khLine(line: string): string {
  const m = /^(\s*)(.*)$/.exec(line)!;
  const body = m[2];
  if (!body) return line;
  if (body.startsWith("#") && !/^# \d+ directive\(s\)/.test(body)) return line;
  const lab = /^(- )?([A-Za-z][A-Za-z ]*?): ?(.*)$/.exec(body);
  if (lab && Object.hasOwn(LABELS, lab[2]) && !/^(Availability)/.test(lab[2])) {
    const rest = lab[3];
    const v = lab[2] === "Repeatable" || lab[2] === "Arguments" || lab[2] === "Default" ? khs(rest) : khStep(rest);
    return `${m[1]}${lab[1] ?? ""}${LABELS[lab[2]]}៖${rest || lab[2] === "Fix" ? " " : ""}${v}`;
  }
  const t = khs(body);
  if (t !== body) return m[1] + t;
  const n = /^(\d+\. )(.+)$/.exec(body);
  if (n && khs(n[2]) !== n[2]) return m[1] + n[1] + khs(n[2]);
  // "  -> location ... (line 8)" and "reason: ..." forms
  const r = /^reason: (.+)$/.exec(body);
  if (r) return `${m[1]}ហេតុផល៖ ${khs(r[1])}`;
  const arrow = /^-> no match \(404\)$/.exec(body);
  if (arrow) return `${m[1]}-> ${khs("no match (404)")}`;
  const desc = khDescription(body);
  return desc !== body ? m[1] + desc : line;
}
const khDescription = (s: string): string => s.replace(/\(line (\d+)\)$/, "(បន្ទាត់ $1)").replace(/\[permanent\]$/, "[ជាអចិន្ត្រៃយ៍]");

const translateValue = (v: unknown): unknown => (typeof v === "string" ? khMulti(v) : v);

/** Translate the prose fields of a ScanReport-shaped value in place on a copy. */
function khReport(r: Record<string, unknown>): Record<string, unknown> {
  const o: Record<string, unknown> = { ...r };
  for (const k of ["title"]) if (typeof o[k] === "string") o[k] = khs(o[k] as string);
  if (o.verdict && typeof o.verdict === "object")
    o.verdict = { ...(o.verdict as object), text: khs(String((o.verdict as { text?: string }).text ?? "")) };
  if (Array.isArray(o.notes)) o.notes = o.notes.map((n) => translateValue(n));
  if (Array.isArray(o.findings))
    o.findings = o.findings.map((f: Record<string, unknown>) => ({
      ...f,
      title: translateValue(f.title),
      detail: translateValue(f.detail),
      fix: translateValue(f.fix),
    }));
  if (Array.isArray(o.tables))
    o.tables = o.tables.map((t: { title: string; columns: string[]; rows: unknown[][] }) => ({
      ...t,
      title: khs(t.title),
      columns: t.columns.map((c) => khs(c)),
      rows: t.rows.map((row) => row.map((c) => (typeof c === "string" ? khs(c) : c))),
    }));
  if (Array.isArray(o.charts))
    o.charts = o.charts.map((c: { title: string; items: { label: string; value: number }[] }) => ({
      ...c,
      title: khs(c.title),
      items: c.items.map((i) => ({ ...i, label: khs(i.label) })),
    }));
  if (Array.isArray(o.commands))
    o.commands = o.commands.map((c: Record<string, unknown>) => ({ ...c, label: translateValue(c.label), os: translateValue(c.os) }));
  return o;
}

function khMeta(meta: Record<string, unknown>): Record<string, unknown> {
  const o: Record<string, unknown> = { ...meta };
  const tr = (list: unknown, keys: string[]) =>
    Array.isArray(list)
      ? list.map((x: Record<string, unknown>) => ({ ...x, ...Object.fromEntries(keys.map((k) => [k, translateValue(x[k])])) }))
      : list;
  if (o.findings) o.findings = tr(o.findings, ["title", "message", "fix", "explanation"]);
  if (o.notes) o.notes = tr(o.notes, ["message"]);
  if (Array.isArray(o.issues)) o.issues = tr(o.issues, ["message", "explanation", "fix"]);
  return o;
}

/** Khmer rendering of an engine result (one wrapper per engine table); English results are returned as is. */
export function khResult(r: EngineResult): EngineResult {
  if (!khActive() || r instanceof FileOut) return r;
  if (r instanceof TextOut) {
    const text = r.text.split("\n").map(khLine).join("\n");
    return new TextOut(text, r.filename, r.mime, khMeta(r.meta), r.batchItems);
  }
  if (r && typeof r === "object" && Array.isArray((r as { findings?: unknown }).findings)) return khReport(r as Record<string, unknown>);
  return r;
}

/** Wrap an engine so its result is Khmer in km mode (synchronous engines stay synchronous). */
export function khEngine<A extends unknown[]>(
  fn: (...a: A) => EngineResult | Promise<EngineResult>,
): (...a: A) => EngineResult | Promise<EngineResult> {
  return (...a: A) => {
    const r = fn(...a);
    return r instanceof Promise ? r.then(khResult) : khResult(r);
  };
}
