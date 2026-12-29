/* Khmer mode for the Nginx tools: the prose of every result (report titles, verdicts, findings with their explanations and fixes,
   table headings, chart labels, notes, tester and reference lines) is Khmer. Applied once for every tool in index.ts / scan.ts
   (khResult); the nginx configuration itself, directives, headers, commands, evidence, numbers and anything not in the dictionary
   stay as they are, and English output is returned untouched (same object). */
import { FileOut, TextOut, type EngineResult } from "../shared/report";

export const khActive = (): boolean => typeof document !== "undefined" && /^(km|kh)/i.test(document.documentElement.lang);

const EXACT: Record<string, string> = {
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
  "Parsed locally in your browser from pasted text; nothing was uploaded.": "បានអានក្នុងកម្មវិធីរុករករបស់អ្នកពីអត្ថបទដែលបានបិទភ្ជាប់ គ្មានអ្វីត្រូវបានផ្ទុកឡើងទេ។",
  "Parsed on this device from the pasted text. Nothing was sent anywhere.": "បានអានលើឧបករណ៍នេះពីអត្ថបទដែលបានបិទភ្ជាប់ គ្មានអ្វីត្រូវបានផ្ញើទៅកន្លែងណាទេ។",
  "Parsed stub_status metrics locally in your browser.": "បានអានមេត្រិក stub_status ក្នុងកម្មវិធីរុករករបស់អ្នក។",
  "To force flags on cookies from an upstream app: proxy_cookie_flags ~ secure httponly samesite=lax; (nginx 1.19.3+).":
    "ដើម្បីបង្ខំ flag លើ cookie ពីកម្មវិធី upstream៖ proxy_cookie_flags ~ secure httponly samesite=lax; (nginx 1.19.3+)។",
  // table / chart headings and labels
  "Attempts": "ការសាកល្បង",
  "Avg": "មធ្យម",
  "Bandwidth": "កម្រិតបញ្ជូន",
  "Category": "ប្រភេទ",
  "Client IP": "IP អតិថិជន",
  "Count": "ចំនួន",
  "Directive": "directive",
  "Domain": "ដែន",
  "Errors (4xx/5xx)": "កំហុស (4xx/5xx)",
  "Failed before retry": "បរាជ័យមុនសាកល្បងម្តងទៀត",
  "HTTP status": "ស្ថានភាព HTTP",
  "Header": "Header",
  "Kind": "ប្រភេទ",
  "Lifetime (days)": "អាយុកាល (ថ្ងៃ)",
  "Line": "បន្ទាត់",
  "Lines": "បន្ទាត់",
  "Max": "អតិបរមា",
  "Meaning": "អត្ថន័យ",
  "Method": "វិធីសាស្ត្រ",
  "Metric": "រង្វាស់",
  "Name": "ឈ្មោះ",
  "Note": "កំណត់ចំណាំ",
  "Path": "ផ្លូវ",
  "Protocol": "ពិធីការ",
  "Requests": "សំណើ",
  "Severity": "កម្រិតធ្ងន់ធ្ងរ",
  "Share": "ចំណែក",
  "Sources": "ប្រភព",
  "Status": "ស្ថានភាព",
  "Suspicious hits": "ចំនួនគួរឱ្យសង្ស័យ",
  "Time": "ពេលវេលា",
  "Top path": "ផ្លូវកំពូល",
  "Upstream": "Upstream",
  "Upstream support": "ការគាំទ្រ upstream",
  "Value": "តម្លៃ",
  "Cookies": "Cookie",
  "HTTP methods": "វិធីសាស្ត្រ HTTP",
  "HTTP protocols": "ពិធីការ HTTP",
  "Header values": "តម្លៃ header",
  "Headers": "Header",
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
  "CVE-2021-23017: Resolver off-by-one (DNS response) can crash or compromise a worker": "CVE-2021-23017: Resolver off-by-one (ការឆ្លើយតប DNS) អាចធ្វើឱ្យ worker គាំង ឬត្រូវបានគ្រប់គ្រង",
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
  "A wildcard source lets content load from anywhere, including attacker-controlled hosts.": "ប្រភព wildcard អនុញ្ញាតឱ្យផ្ទុកមាតិកាពីគ្រប់ទីកន្លែង រួមទាំង host ដែលអ្នកវាយប្រហារគ្រប់គ្រង។",
  "An injected <base> tag can redirect every relative script URL to an attacker host.": "tag <base> ដែលត្រូវបានចាក់បញ្ចូលអាចបញ្ជូន URL script ទាក់ទងទាំងអស់ទៅ host របស់អ្នកវាយប្រហារ។",
  "Another process (often another nginx, Apache or a container) already listens on that port.": "ដំណើរការមួយទៀត (ច្រើនតែ nginx ផ្សេង Apache ឬ container) កំពុងស្តាប់ច្រកនោះរួចហើយ។",
  "Any injected inline script runs, which defeats the main purpose of CSP against XSS.": "script ក្នុងបន្ទាត់ណាដែលត្រូវបានចាក់បញ្ចូលនឹងដំណើរការ ដែលបំផ្លាញគោលបំណងចម្បងរបស់ CSP ប្រឆាំង XSS។",
  "Attackers use the version to pick known exploits.": "អ្នកវាយប្រហារប្រើកំណែដើម្បីជ្រើសរើសការកេងប្រវ័ញ្ចដែលស្គាល់។",
  "Backends returned 500/502/503/504 errors.": "backend ត្រឡប់កំហុស 500/502/503/504។",
  "Browsers default to Lax, but older ones send the cookie on cross-site requests (CSRF).": "កម្មវិធីរុករកលំនាំដើមជា Lax ប៉ុន្តែកម្មវិធីចាស់ៗផ្ញើ cookie លើសំណើឆ្លងគេហទំព័រ (CSRF)។",
  "Browsers may sniff a response as a script or style and run uploaded content as code.": "កម្មវិធីរុករកអាចស្មានការឆ្លើយតបជា script ឬ style ហើយដំណើរការមាតិកាដែលបានផ្ទុកឡើងជាកូដ។",
  "Browsers reject the cookie.": "កម្មវិធីរុករកបដិសេធ cookie។",
  "COOP isolates the page from cross-origin pop-ups (protection against XS-Leaks and Spectre-style attacks).": "COOP ញែកទំព័រចេញពី pop-up ឆ្លងប្រភព (ការពារ XS-Leaks និងការវាយប្រហារប្រភេទ Spectre)។",
  "CORP stops other sites from loading your resources (images, scripts) cross-origin.": "CORP ការពារគេហទំព័រផ្សេងមិនឱ្យផ្ទុកធនធានរបស់អ្នក (រូបភាព script) ឆ្លងប្រភព។",
  "CSP is the main defence that limits the damage of an XSS bug.": "CSP ជាការការពារចម្បងដែលកាត់បន្ថយការខូចខាតនៃកំហុស XSS។",
  "Client probed for secrets, dotfiles, VCS metadata or config backups (.env, .git, wp-config, etc.).": "អតិថិជនស៊ើបរកសម្ងាត់ dotfile ទិន្នន័យ VCS ឬឯកសារបម្រុងការកំណត់ (.env, .git, wp-config ។ល។)។",
  "Comma-separated upstream_addr / upstream_status values mean nginx failed on one peer and retried via proxy_next_upstream.": "តម្លៃ upstream_addr / upstream_status បំបែកដោយក្បៀស មានន័យថា nginx បរាជ័យលើ peer មួយ ហើយសាកល្បងម្តងទៀតតាម proxy_next_upstream។",
  "Embedded content may request camera, microphone, geolocation and other features.": "មាតិកាដែលបានបង្កប់អាចស្នើកាមេរ៉ា មីក្រូហ្វូន ទីតាំង និងមុខងារផ្សេងទៀត។",
  "Full URLs (with tokens or private paths) may be sent to other sites in the Referer header.": "URL ពេញ (ជាមួយ token ឬផ្លូវឯកជន) អាចត្រូវបានផ្ញើទៅគេហទំព័រផ្សេងក្នុង header Referer។",
  "Injected forms can post credentials to another host, and default-src does not cover form-action.": "ទម្រង់ដែលត្រូវបានចាក់បញ្ចូលអាចបញ្ជូនព័ត៌មានសម្ងាត់ទៅ host ផ្សេង ហើយ default-src មិនគ្របដណ្តប់ form-action ទេ។",
  "Injected styles can leak data or redress the page; it is a smaller risk than for scripts.": "style ដែលត្រូវបានចាក់បញ្ចូលអាចធ្វើឱ្យទិន្នន័យលេចធ្លាយ ឬកែរូបរាងទំព័រ ហានិភ័យតិចជាង script។",
  "It advertises the application stack and version.": "វាប្រកាសជង់កម្មវិធី និងកំណែ។",
  "JavaScript can read the cookie, so an XSS bug can steal it.": "JavaScript អាចអាន cookie ដូច្នេះកំហុស XSS អាចលួចវាបាន។",
  "MIME sniffing is disabled.": "ការស្មាន MIME ត្រូវបានបិទ។",
  "Malformed request: bad syntax, oversized header, invalid cookie.": "សំណើខុសទម្រង់៖ វាក្យសម្ព័ន្ធមិនត្រឹមត្រូវ header ធំពេក cookie មិនត្រឹមត្រូវ។",
  "No such resource: wrong path, root/alias mistake, missing try_files.": "គ្មានធនធាននេះ៖ ផ្លូវខុស root/alias ខុស ឬបាត់ try_files។",
  "Optional: it rewrites http:// sub-resource URLs to https://.": "ស្រេចចិត្ត៖ វាសរសេរ URL ធនធានរង http:// ទៅជា https:// ឡើងវិញ។",
  "Other sites can embed the page in an invisible frame and trick users into clicking.": "គេហទំព័រផ្សេងអាចបង្កប់ទំព័រក្នុងស៊ុមមើលមិនឃើញ ហើយបោកប្រាស់អ្នកប្រើឱ្យចុច។",
  "Plugins (Flash-style objects) can be used to bypass script restrictions.": "plugin (វត្ថុបែប Flash) អាចត្រូវបានប្រើដើម្បីរំលងការរឹតត្បិត script។",
  "Proxy and topology headers reveal internal addresses.": "header proxy និងរចនាសម្ព័ន្ធបណ្តាញបង្ហាញអាសយដ្ឋានខាងក្នុង។",
  "Request URI attempts to escape the document root using ../ sequences or sensitive OS paths.": "URI សំណើព្យាយាមចេញពីថតឫសដោយប្រើ ../ ឬផ្លូវប្រព័ន្ធប្រតិបត្តិការរសើប។",
  "Request URI contains SQL injection syntax (UNION SELECT, boolean tautology, SLEEP/BENCHMARK or stacked query).": "URI សំណើមានវាក្យសម្ព័ន្ធ SQL injection (UNION SELECT, boolean tautology, SLEEP/BENCHMARK ឬ stacked query)។",
  "Requests came from a known vulnerability scanner or automated exploit tool.": "សំណើមកពីឧបករណ៍ស្កេនភាពងាយរងគ្រោះ ឬឧបករណ៍កេងប្រវ័ញ្ចស្វ័យប្រវត្តិដែលស្គាល់។",
  "Requests clustering at 60 s usually mean nginx hit proxy_read_timeout / fastcgi_read_timeout waiting on an upstream.": "សំណើកកកុញនៅ 60 s ជាធម្មតាមានន័យថា nginx ជួប proxy_read_timeout / fastcgi_read_timeout ពេលរង់ចាំ upstream។",
  "Secure, HttpOnly and SameSite are set.": "Secure, HttpOnly និង SameSite ត្រូវបានកំណត់។",
  "Subdomains can still be reached over HTTP and used to plant cookies.": "ដែនរងនៅតែអាចចូលតាម HTTP ហើយប្រើដើម្បីដាក់ cookie។",
  "The application or nginx failed unexpectedly.": "កម្មវិធី ឬ nginx បរាជ័យដោយមិនរំពឹងទុក។",
  "The cookie is also sent over plain HTTP and can be read by anyone on the network.": "cookie ក៏ត្រូវបានផ្ញើតាម HTTP ធម្មតា ហើយអ្នកណាក៏អាចអានបានលើបណ្តាញ។",
  "The requested file does not exist at the path built from root/alias (often a wrong root or alias slash). Visitors usually see HTTP 404.":
    "ឯកសារដែលបានស្នើមិនមានក្នុងផ្លូវដែលបង្កើតពី root/alias (ច្រើនតែ root ខុស ឬ alias ខ្វះសញ្ញា /)។ អ្នកទស្សនាច្រើនតែឃើញ HTTP 404។",
  "The response is larger than the proxy buffers, so nginx spooled it to disk.": "ការឆ្លើយតបធំជាង proxy buffer ដូច្នេះ nginx ទុកវាក្នុងថាស។",
  "The upstream accepted the request but did not answer within proxy_read_timeout (default 60s): a slow query, a hung worker or an overloaded app. Visitors usually see HTTP 504.":
    "upstream ទទួលសំណើ ប៉ុន្តែមិនឆ្លើយក្នុង proxy_read_timeout (លំនាំដើម 60s)៖ សំណួរយឺត worker គាំង ឬកម្មវិធីផ្ទុកលើស។ អ្នកទស្សនាច្រើនតែឃើញ HTTP 504។",
  "The upstream refused, reset or sent an invalid response.": "upstream បដិសេធ កំណត់ឡើងវិញ ឬផ្ញើការឆ្លើយតបមិនត្រឹមត្រូវ។",
  "Under 6 months gives little protection; preload needs at least one year.": "តិចជាង 6 ខែផ្តល់ការការពារតិចតួច ហើយ preload ត្រូវការយ៉ាងហោចណាស់មួយឆ្នាំ។",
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
  "Check the failing peer's health, timeouts and max_fails / fail_timeout settings.": "ពិនិត្យសុខភាព រយៈពេលអស់ម៉ោង និងការកំណត់ max_fails / fail_timeout របស់ peer ដែលបរាជ័យ។",
  "Check top 404/400 paths with the HTTP Status Code Analyzer or Suspicious Request Analyzer.": "ពិនិត្យផ្លូវ 404/400 កំពូលដោយ HTTP Status Code Analyzer ឬ Suspicious Request Analyzer។",
  "Ensure nginx alias/root blocks do not expose parent directories and keep merge_slashes on.": "ធានាថា alias/root របស់ nginx មិនបង្ហាញថតមេ ហើយរក្សា merge_slashes ឱ្យបើក។",
  "Fix broken links, missing assets or filter out scanner probes.": "ជួសជុលតំណខូច ធនធានបាត់ ឬត្រងការស៊ើបរកដោយឧបករណ៍ស្កេន។",
  "Inspect error.log and upstream health for 500/502/503/504 responses.": "ពិនិត្យ error.log និងសុខភាព upstream សម្រាប់ការឆ្លើយតប 500/502/503/504។",
  "Investigate slow upstream handlers or database queries; raise proxy_read_timeout only on endpoints that legitimately need it.": "ស៊ើបអង្កេត handler upstream ឬសំណួរមូលដ្ឋានទិន្នន័យដែលយឺត ហើយបង្កើន proxy_read_timeout តែលើចំណុចបញ្ចប់ដែលត្រូវការពិតប្រាកដ។",
  "Profile slow backend endpoints and database queries.": "វិភាគចំណុចបញ្ចប់ backend និងសំណួរមូលដ្ឋានទិន្នន័យដែលយឺត។",
  "Profile the slowest paths below and compare $request_time against $upstream_response_time.": "វិភាគផ្លូវយឺតបំផុតខាងក្រោម ហើយប្រៀបធៀប $request_time ជាមួយ $upstream_response_time។",
  "Raise it to 31536000 (one year) once HTTPS works everywhere.": "បង្កើនវាទៅ 31536000 (មួយឆ្នាំ) នៅពេល HTTPS ដំណើរការគ្រប់ទីកន្លែង។",
  "Review whether this was an authorized security scan; otherwise block or rate-limit the source IP.": "ពិនិត្យថានេះជាការស្កេនសុវត្ថិភាពដែលមានការអនុញ្ញាតឬទេ បើមិនមែនទេ សូមរារាំង ឬកំណត់អត្រា IP ប្រភព។",
  "Run the policy through the Content Security Policy Validator for a fix per issue.": "សូមដំណើរការគោលការណ៍តាម Content Security Policy Validator ដើម្បីទទួលបានដំណោះស្រាយសម្រាប់បញ្ហានីមួយៗ។",
  "Set HttpOnly unless a script really needs the value (nginx: proxy_cookie_flags ~ httponly;).": "កំណត់ HttpOnly លើកលែងតែ script ត្រូវការតម្លៃពិតប្រាកដ (nginx: proxy_cookie_flags ~ httponly;)។",
  "Set SameSite=Lax (or Strict) explicitly (nginx: proxy_cookie_flags ~ samesite=lax;).": "កំណត់ SameSite=Lax (ឬ Strict) ឱ្យច្បាស់ (nginx: proxy_cookie_flags ~ samesite=lax;)។",
  "Set the Secure attribute (in the app, or in nginx: proxy_cookie_flags ~ secure; on 1.19.3+).": "កំណត់ attribute Secure (ក្នុងកម្មវិធី ឬក្នុង nginx: proxy_cookie_flags ~ secure; លើ 1.19.3+)។",
  "Upgrade to 1.28 (stable) from the official nginx.org repository, then nginx -t && systemctl reload nginx.": "ដំឡើងកំណែទៅ 1.28 (stable) ពី repository ផ្លូវការ nginx.org បន្ទាប់មក nginx -t && systemctl reload nginx។",
  "Use nonces or hashes (with 'strict-dynamic') and remove 'unsafe-inline'.": "ប្រើ nonce ឬ hash (ជាមួយ 'strict-dynamic') ហើយដក 'unsafe-inline' ចេញ។",
  "Use nonces or hashes for inline styles where possible.": "ប្រើ nonce ឬ hash សម្រាប់ style ក្នុងបន្ទាត់ ប្រសិនបើអាច។",
  "Use parameterized queries in the application; consider rate-limiting or WAF rules for abusive IPs.": "ប្រើសំណួរមានប៉ារ៉ាម៉ែត្រក្នុងកម្មវិធី ហើយពិចារណាកំណត់អត្រា ឬច្បាប់ WAF សម្រាប់ IP ដែលបំពាន។",
  "Check the printed path is where the file really is": "ពិនិត្យថាផ្លូវដែលបានបោះពុម្ពគឺជាកន្លែងដែលឯកសារស្ថិតនៅពិតប្រាកដ",
  "Check the app is running": "ពិនិត្យថាកម្មវិធីកំពុងដំណើរការ",
  "Find the slow endpoint with $upstream_response_time in the access log": "រកចំណុចបញ្ចប់យឺតដោយ $upstream_response_time ក្នុង access log",
  "Raise proxy_buffers / proxy_buffer_size for hot paths": "បង្កើន proxy_buffers / proxy_buffer_size សម្រាប់ផ្លូវដែលប្រើច្រើន",
  "'wrong version number' / 'http request': a client or health check speaks HTTP to the HTTPS port": "'wrong version number' / 'http request'៖ អតិថិជន ឬការត្រួតពិនិត្យសុខភាពនិយាយ HTTP ទៅកាន់ច្រក HTTPS",
  "to see compiled modules": "ដើម្បីមើល module ដែលបានចងក្រង",
  "to find the process": "ដើម្បីរកដំណើរការ",
  // config analyzer findings (text and meta)
  "Browsers are not told to always use HTTPS for this site.": "កម្មវិធីរុករកមិនត្រូវបានប្រាប់ឱ្យប្រើ HTTPS ជានិច្ចសម្រាប់គេហទំព័រនេះទេ។",
  "Browsers re-download static assets on each visit.": "កម្មវិធីរុករកទាញយកធនធានឋិតិវន្តម្តងទៀតគ្រប់ពេលចូលមើល។",
  "Clients check certificate revocation themselves, which is slow.": "អតិថិជនពិនិត្យការដកហូតវិញ្ញាបនបត្រដោយខ្លួនឯង ដែលយឺត។",
  "Every connection performs a full TLS handshake.": "ការតភ្ជាប់នីមួយៗធ្វើ TLS handshake ពេញលេញ។",
  "Files such as .git, .env or .htpasswd could be served if they are under the web root.": "ឯកសារដូចជា .git, .env ឬ .htpasswd អាចត្រូវបានផ្តល់ជូន ប្រសិនបើវាស្ថិតក្រោមថតឫសគេហទំព័រ។",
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
  "The upstream has keepalive, but proxy_http_version 1.1 is not set so connections are closed after each request.": "upstream មាន keepalive ប៉ុន្តែមិនបានកំណត់ proxy_http_version 1.1 ដូច្នេះការតភ្ជាប់ត្រូវបានបិទបន្ទាប់ពីសំណើនីមួយៗ។",
  "There is no failover if the only backend fails.": "គ្មាន failover ទេ ប្រសិនបើ backend តែមួយបរាជ័យ។",
  "autoindex on shows the content of directories to everyone.": "autoindex on បង្ហាញមាតិកាថតដល់មនុស្សគ្រប់គ្នា។",
  "nginx defaults to one worker process, so extra CPU cores are unused.": "nginx លំនាំដើមប្រើ worker process តែមួយ ដូច្នេះ CPU core បន្ថែមមិនត្រូវបានប្រើទេ។",
  "server_tokens is on by default, so the Server header and error pages show the exact nginx version.": "server_tokens បើកតាមលំនាំដើម ដូច្នេះ header Server និងទំព័រកំហុសបង្ហាញកំណែ nginx ពិតប្រាកដ។",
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
  "Set proxy_connect_timeout, proxy_read_timeout and proxy_send_timeout explicitly.": "កំណត់ proxy_connect_timeout, proxy_read_timeout និង proxy_send_timeout ឱ្យច្បាស់។",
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
  "available": "អាចប្រើបាន",
  "NGINX Plus only": "សម្រាប់តែ NGINX Plus",
  "yes": "បាទ/ចាស",
  "no": "ទេ",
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
  "The scanner reads at most 1 MiB, so sizes of larger responses are capped.": "ឧបករណ៍ស្កេនអានបានយ៉ាងច្រើន 1 MiB ដូច្នេះទំហំការឆ្លើយតបធំជាងនេះត្រូវបានកំណត់ដែនកំណត់។",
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
  "Browsers ignore directives they do not know, so it protects nothing. Often a typo.": "កម្មវិធីរុករកមិនអើពើ directive ដែលមិនស្គាល់ ដូច្នេះវាមិនការពារអ្វីទេ ច្រើនតែជាកំហុសវាយ។",
  "Check the spelling against the CSP specification.": "ពិនិត្យអក្ខរាវិរុទ្ធតាមការបញ្ជាក់ CSP។",
  "Browsers use only the first occurrence and ignore the rest.": "កម្មវិធីរុករកប្រើតែលើកដំបូង ហើយមិនអើពើលើកផ្សេងទៀត។",
  "Use fullchain.pem as ssl_certificate.": "ប្រើ fullchain.pem ជា ssl_certificate។",
  "Serve the full chain.": "ផ្តល់ខ្សែសង្វាក់ពេញលេញ។",
  "Add a second name server on a different network.": "បន្ថែមម៉ាស៊ីនមេឈ្មោះទីពីរលើបណ្តាញផ្សេង។",
  "Browsers and clients do not trust it unless it is installed manually.": "កម្មវិធីរុករក និងអតិថិជនមិនទុកចិត្តវាទេ លុះត្រាតែតំឡើងដោយដៃ។",
  "Use a certificate from a public CA (Let's Encrypt is free) for public sites.": "ប្រើវិញ្ញាបនបត្រពី CA សាធារណៈ (Let's Encrypt ឥតគិតថ្លៃ) សម្រាប់គេហទំព័រសាធារណៈ។",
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
  "Paste the full openssl s_client output (it ends with Protocol and Cipher lines).": "សូមបិទភ្ជាប់លទ្ធផល openssl s_client ពេញលេញ (វាបញ្ចប់ដោយបន្ទាត់ Protocol និង Cipher)។",
  "Return one specific allowed origin and Vary: Origin.": "ត្រឡប់ប្រភពដែលអនុញ្ញាតជាក់លាក់មួយ និង Vary: Origin។",
};
Object.assign(EXACT, EXACT2);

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
const SEV: Record<string, string> = { CRITICAL: "ធ្ងន់ធ្ងរបំផុត", HIGH: "ខ្ពស់", MEDIUM: "មធ្យម", LOW: "ទាប", INFO: "ព័ត៌មាន", ERROR: "កំហុស", WARNING: "ការព្រមាន" };
const CAT: Record<string, string> = { security: "សុវត្ថិភាព", performance: "ដំណើរការ", reliability: "ភាពជឿជាក់" };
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
  [/^(\d+) dropped connections, (\d+) active \((\d+) reading, (\d+) writing, (\d+) waiting\)\.$/, (m) => `ការតភ្ជាប់ដែលបោះបង់ ${m[1]} សកម្ម ${m[2]} (កំពុងអាន ${m[3]} កំពុងសរសេរ ${m[4]} កំពុងរង់ចាំ ${m[5]})។`],
  [/^(\d+) requests \((.+)\) across (\d+) time bucket\(s\)\.$/, (m) => `សំណើ ${m[1]} (${m[2]}) ក្នុងចន្លោះពេល ${m[3]}។`],
  [/^(\d+) of (\d+) requests returned 5xx server errors\.$/, (m) => `សំណើ ${m[1]} ក្នុងចំណោម ${m[2]} ត្រឡប់កំហុសម៉ាស៊ីនមេ 5xx។`],
  [/^(\d+) of (\d+) requests returned 4xx errors \(.*\)\.$/, (m) => `សំណើ ${m[1]} ក្នុងចំណោម ${m[2]} ត្រឡប់កំហុស 4xx (ទំព័រមិនមាន សំណើមិនត្រឹមត្រូវ ឬការស៊ើបរកដោយឧបករណ៍ស្កេន)។`],
  [/^(\d+) unique client IPs across (\d+) requests\.$/, (m) => `IP អតិថិជនខុសគ្នា ${m[1]} ក្នុងសំណើ ${m[2]}។`],
  [/^Max upstream response time was (.+)\.$/, (m) => `ពេលវេលាឆ្លើយតប upstream អតិបរមាគឺ ${m[1]}។`],
  [/^p95 is (.+), p99 is (.+), max is (.+)\.$/, (m) => `p95 គឺ ${m[1]} p99 គឺ ${m[2]} អតិបរមាគឺ ${m[3]}។`],
  [/^Affects nginx (\S+) to (\S+)\. Fixed in (.+?)\. Some features \(mp4, mail, HTTP\/3, resolver\) must be enabled for the bug to be reachable\.$/, (m) => `ប៉ះពាល់ nginx ${m[1]} ដល់ ${m[2]}។ ជួសជុលនៅ ${m[3]}។ មុខងារមួយចំនួន (mp4, mail, HTTP/3, resolver) ត្រូវតែបើក ទើបកំហុសនេះអាចទៅដល់។`],
  [/^Upgrade to (\S+) or later, or backport-patched distro packages\.$/, (m) => `ដំឡើងកំណែទៅ ${m[1]} ឬថ្មីជាងនេះ ឬកញ្ចប់ distro ដែលបាន backport ការជួសជុល។`],
  [/^List the exact hosts that (\S+) needs\.$/, (m) => `រាយបញ្ជី host ពិតប្រាកដដែល ${m[1]} ត្រូវការ។`],
  [/^(\S+) allows https:, which permits any matching host\.$/, (m) => `${m[1]} អនុញ្ញាត https: ដែលអនុញ្ញាតគ្រប់ host ដែលត្រូវគ្នា។`],
  [/^(\S+) allows 'unsafe-inline', which weakens protection against XSS\. Prefer nonces or hashes\.$/, (m) => `${m[1]} អនុញ្ញាត 'unsafe-inline' ដែលធ្វើឱ្យការការពារ XSS ខ្សោយ។ ត្រូវប្រើ nonce ឬ hash ជំនួស។`],
  [/^ssl_protocols allows (.+), which are broken or deprecated\.$/, (m) => `ssl_protocols អនុញ្ញាត ${m[1]} ដែលខូច ឬហួសសម័យ។`],
  [/^proxy_pass uses the (\S+ s) defaults, which may be too long or too short for this backend\.$/, (m) => `proxy_pass ប្រើលំនាំដើម ${m[1]} ដែលអាចវែងពេក ឬខ្លីពេកសម្រាប់ backend នេះ។`],
  [/^location (\S+) with alias (\S+) lets (\S+) read files outside the alias directory\.$/, (m) => `location ${m[1]} ជាមួយ alias ${m[2]} អនុញ្ញាតឱ្យ ${m[3]} អានឯកសារក្រៅថត alias។`],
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
  [/^(VALID|INVALID): (\d+) error\(s\), (\d+) warning\(s\) - checked as (\S+(?: \S+)?) context for nginx (\S+) (.+)$/, (m) => `${m[1] === "VALID" ? "ត្រឹមត្រូវ" : "មិនត្រឹមត្រូវ"}៖ កំហុស ${m[2]} ការព្រមាន ${m[3]} - បានពិនិត្យជាបរិបទ ${m[4]} សម្រាប់ nginx ${m[5]} ${m[6]}`],
  [/^Score (\d+)\/100 \(grade (\S+)\) - (.+)$/, (m) => `ពិន្ទុ ${m[1]}/100 (កម្រិត ${m[2]}) - ${m[3].replace(/\b(security|performance|reliability)\b/g, (w) => CAT[w])}`],
  [/^\[(CRITICAL|HIGH|MEDIUM|LOW|INFO)\] (security|performance|reliability) line (\d+): (.+)$/, (m) => `[${SEV[m[1]]}] ${CAT[m[2]]} បន្ទាត់ ${m[3]}៖ ${khs(m[4])}`],
  [/^line (\d+): invalid regex (.+)$/, (m) => `បន្ទាត់ ${m[1]}៖ regex មិនត្រឹមត្រូវ ${m[2]}`],
  [/^line (\d+): rewrite (.+) - no match on (.+)$/, (m) => `បន្ទាត់ ${m[1]}៖ rewrite ${m[2]} - មិនត្រូវគ្នានៅលើ ${m[3]}`],
  [/^line (\d+): rewrite (.+) -> (.+)$/, (m) => `បន្ទាត់ ${m[1]}៖ rewrite ${m[2]} -> ${m[3]}`],
  [/^(2\. |3\. )Longest matching prefix: (.+)$/, (m) => `${m[1]}prefix ដែលត្រូវគ្នាវែងបំផុត៖ ${m[2]}`],
  [/^3\. First matching regex in file order: (.+)$/, (m) => `3. regex ដំបូងដែលត្រូវគ្នាតាមលំដាប់ឯកសារ៖ ${m[1]}`],
  [/^(\d)\. Regex (.+) does not match\.$/, (m) => `${m[1]}. Regex ${m[2]} មិនត្រូវគ្នា។`],
  [/^MATCH( +)(.+)$/, (m) => `ត្រូវគ្នា${m[1]}${m[2]}`],
  [/^NO MATCH( +)(.+)$/, (m) => `មិនត្រូវគ្នា${m[1]}${m[2]}`],
];

/** Translate one string: exact entry, then a template, otherwise unchanged. */
export function khs(s: string): string {
  if (!s) return s;
  const e = EXACT[s];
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
function khLine(line: string): string {
  const m = /^(\s*)(.*)$/.exec(line)!;
  const body = m[2];
  if (!body) return line;
  if (body.startsWith("#") && !/^# \d+ directive\(s\)/.test(body)) return line;
  const lab = /^(- )?([A-Za-z][A-Za-z ]*?): ?(.*)$/.exec(body);
  if (lab && LABELS[lab[2]] !== undefined && !/^(Availability)/.test(lab[2])) {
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
  if (o.verdict && typeof o.verdict === "object") o.verdict = { ...(o.verdict as object), text: khs(String((o.verdict as { text?: string }).text ?? "")) };
  if (Array.isArray(o.notes)) o.notes = o.notes.map((n) => translateValue(n));
  if (Array.isArray(o.findings))
    o.findings = o.findings.map((f: Record<string, unknown>) => ({ ...f, title: translateValue(f.title), detail: translateValue(f.detail), fix: translateValue(f.fix) }));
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
  if (Array.isArray(o.commands)) o.commands = o.commands.map((c: Record<string, unknown>) => ({ ...c, label: translateValue(c.label), os: translateValue(c.os) }));
  return o;
}

function khMeta(meta: Record<string, unknown>): Record<string, unknown> {
  const o: Record<string, unknown> = { ...meta };
  const tr = (list: unknown, keys: string[]) =>
    Array.isArray(list)
      ? list.map((x: Record<string, unknown>) => ({ ...x, ...Object.fromEntries(keys.map((k) => [k, translateValue(x[k])])) }))
      : list;
  if (o.findings) o.findings = tr(o.findings, ["title", "message", "fix"]);
  if (o.notes) o.notes = tr(o.notes, ["message"]);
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
export function khEngine<A extends unknown[]>(fn: (...a: A) => EngineResult | Promise<EngineResult>): (...a: A) => EngineResult | Promise<EngineResult> {
  return (...a: A) => {
    const r = fn(...a);
    return r instanceof Promise ? r.then(khResult) : khResult(r);
  };
}
