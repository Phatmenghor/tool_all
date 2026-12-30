/* Khmer rendering of the fixed English notes, warnings, explanations and verdict words that URL engines put into their results.
 * One post-processing step in toEngine (core/spec.ts) instead of a patch per tool: a string is translated only when it is in the
 * tables below (or matches one of the sentence patterns, which keep the quoted URL, host, number or name as written). Technical
 * identifiers, URLs, hosts, schemes, regex, code and user data are never touched. English output is never changed. */
import { FileOut, TextOut } from "../../shared/report";

/** Whole sentences and phrases. */
const DICT: Record<string, string> = {
  "IPv4 address without a scheme": "អាសយដ្ឋាន IPv4 គ្មានគ្រោងការណ៍ URL",
  "IPv6 literal without a scheme": "អាសយដ្ឋាន IPv6 ផ្ទាល់គ្មានគ្រោងការណ៍ URL",
  "Unique local fc00::/7": "អាសយដ្ឋានមូលដ្ឋានឯកតា fc00::/7",
  "This network 0.0.0.0/8 (unspecified)": "បណ្ដាញនេះ 0.0.0.0/8 (មិនបានបញ្ជាក់)",
  // url-inspector / url-analyzer / url-format-detector
  "RFC 3986 allows ASCII only": "RFC 3986 អនុញ្ញាតតែ ASCII ប៉ុណ្ណោះ",
  "internationalized or punycode host": "ម៉ាស៊ីនអន្តរជាតិ ឬ punycode",
  "hosts are case-insensitive; normalize to lower case": "ឈ្មោះម៉ាស៊ីនមិនប្រកាន់អក្សរធំតូច ត្រូវធ្វើឱ្យជាអក្សរតូច",
  "fully qualified form; may break TLS name matching": "ទម្រង់ពេញលេញ ប្រហែលជាធ្វើឱ្យការផ្គូផ្គងឈ្មោះ TLS ខុស",
  "credentials in a URL leak through logs, history and referrers": "ព័ត៌មានផ្ទៀងផ្ទាត់ក្នុង URL លេចធ្លាយតាមកំណត់ហេតុ ប្រវត្តិ និង referrer",
  "text before @ that looks like a domain can disguise the real host": "អត្ថបទមុន @ ដែលមើលទៅដូចដែន អាចបិទបាំងម៉ាស៊ីនពិតប្រាកដ",
  "the default port can be removed": "អាចលុបច្រកលំនាំដើមចេញបាន",
  "WHATWG silently removes tabs and newlines": "WHATWG លុបថេប និងបន្ទាត់ថ្មីដោយស្ងាត់ៗ",
  "leading or trailing whitespace": "ដកឃ្លានៅដើម ឬចុង",
  "%2F, %5C or %2E can bypass path checks when decoded later": "%2F, %5C ឬ %2E អាចរំលងការត្រួតពិនិត្យផ្លូវ នៅពេលឌិកូដនៅពេលក្រោយ",
  "an escape of a percent sign: the value may have been encoded twice": "សញ្ញាភាគរយដែលត្រូវបាន escape៖ តម្លៃប្រហែលជាត្រូវបានអ៊ិនកូដពីរដង",
  "WHATWG reads this as an IPv4 address in hex, octal or integer form (a classic filter bypass)":
    "WHATWG អានវាជាអាសយដ្ឋាន IPv4 ក្នុងទម្រង់ hex, octal ឬចំនួនគត់ (វិធីរំលងតម្រងបែបបុរាណ)",
  "Plain HTTP: content can be read or changed on the way. Prefer https.": "HTTP ធម្មតា៖ មាតិកាអាចត្រូវបានអាន ឬកែប្រែតាមផ្លូវ។ សូមប្រើ https។",
  "Credentials are part of the URL and leak to logs, history and referrers.":
    "ព័ត៌មានផ្ទៀងផ្ទាត់ជាផ្នែកនៃ URL ហើយលេចធ្លាយទៅកំណត់ហេតុ ប្រវត្តិ និង referrer។",
  "The host is an IP address, so TLS names and cookies behave differently.": "ម៉ាស៊ីនជាអាសយដ្ឋាន IP ដូច្នេះឈ្មោះ TLS និងខូគីដំណើរការខុសគ្នា។",
  "Paths are case-sensitive on most servers; mixed case invites duplicate pages.": "ផ្លូវប្រកាន់អក្សរធំតូចលើម៉ាស៊ីនបម្រើភាគច្រើន អក្សរចម្រុះបង្កើតទំព័រស្ទួន។",
  "Hyphens are the usual word separator in readable URLs.": "សញ្ញាគូសភ្ជាប់ (-) ជាអ្នកញែកពាក្យធម្មតានៅក្នុង URL ដែលអានបានងាយ។",
  "A session identifier is in the URL; it can be shared by mistake and creates duplicate pages.":
    "មានអត្តសញ្ញាណសម័យនៅក្នុង URL វាអាចត្រូវបានចែករំលែកដោយច្រឡំ ហើយបង្កើតទំព័រស្ទួន។",
  "Secret-looking parameters (sid, token) belong in headers or request bodies.":
    "ប៉ារ៉ាម៉ែត្រដែលមើលទៅដូចសម្ងាត់ (sid, token) គួរនៅក្នុង header ឬតួសំណើ។",
  "network-path reference: inherits the scheme of the page": "ឯកសារយោងផ្លូវបណ្ដាញ៖ ទទួលមរតក scheme របស់ទំព័រ",
  "absolute-path reference: keeps the host of the page": "ឯកសារយោងផ្លូវដាច់ខាត៖ រក្សាម៉ាស៊ីនរបស់ទំព័រ",
  "keeps the path and replaces the query": "រក្សាផ្លូវ ហើយជំនួស query",
  "Looks like an email address; mailto: would make it a URI": "មើលទៅដូចអាសយដ្ឋានអ៊ីមែល mailto: នឹងធ្វើឱ្យវាជា URI",
  "Custom schemes are not verified ownership; prefer Universal Links / App Links for production.":
    "scheme ផ្ទាល់ខ្លួនមិនបានផ្ទៀងផ្ទាត់ភាពជាម្ចាស់ទេ សូមប្រើ Universal Links / App Links សម្រាប់ផលិតកម្ម។",
  // validators
  "the browser parser cannot read it": "ឧបករណ៍ញែករបស់កម្មវិធីរុករកមិនអាចអានវាបានទេ",
  "user information is deprecated and masked in reports": "ព័ត៌មានអ្នកប្រើត្រូវបានបដិសេធ ហើយត្រូវបានបិទបាំងក្នុងរបាយការណ៍",
  "spaces or backslashes are repaired by browsers": "កម្មវិធីរុករកកែដកឃ្លា ឬ backslash ដោយស្វ័យប្រវត្តិ",
  "WebSocket URLs must not have a fragment": "URL របស់ WebSocket មិនត្រូវមាន fragment ទេ",
  "browsers read this as a number or an IP address": "កម្មវិធីរុករកអានវាជាលេខ ឬអាសយដ្ឋាន IP",
  "climbs out of the directory": "ឡើងចេញពីថត",
  "escapes do not form valid UTF-8": "លំដាប់ escape មិនបង្កើតជា UTF-8 ត្រឹមត្រូវទេ",
  "servers may treat it as a slash": "ម៉ាស៊ីនបម្រើអាចចាត់ទុកវាជាសញ្ញាខ្សែកាត់",
  "servers rarely split on ;": "ម៉ាស៊ីនបម្រើកម្រញែកតាម ;",
  "javascript runs or embeds content": "javascript ដំណើរការ ឬបង្កប់មាតិកា",
  "not an unsigned integer": "មិនមែនជាចំនួនគត់គ្មានសញ្ញាទេ",
  "not a real calendar date": "មិនមែនជាកាលបរិច្ឆេទពិតតាមប្រតិទិនទេ",
  "path traversal sequence": "លំដាប់ឆ្លងកាត់ផ្លូវ",
  // security
  "Plain HTTP is not encrypted or authenticated": "HTTP ធម្មតាមិនត្រូវបានអ៊ិនគ្រីប ឬផ្ទៀងផ្ទាត់ទេ",
  "Heuristic analysis only: it shows which rules fired and a score, never a verdict that a URL is safe or malicious, and no reputation database or live request is used.":
    "ជាការវិភាគតាមមធ្យោបាយសន្និដ្ឋានប៉ុណ្ណោះ៖ វាបង្ហាញថាច្បាប់ណាបានដំណើរការ និងពិន្ទុ មិនដែលសម្រេចថា URL មានសុវត្ថិភាព ឬគ្រោះថ្នាក់ឡើយ ហើយមិនប្រើមូលដ្ឋានទិន្នន័យកេរ្តិ៍ឈ្មោះ ឬសំណើផ្ទាល់ទេ។",
  "Credentials or a decoy name are placed before the @ sign (user:password@host or good.com@evil.com)":
    "ព័ត៌មានផ្ទៀងផ្ទាត់ ឬឈ្មោះបោកបញ្ឆោតត្រូវបានដាក់មុនសញ្ញា @ (user:password@host ឬ good.com@evil.com)",
  "The IP is written in the short form instead of dotted decimal": "IP ត្រូវបានសរសេរជាទម្រង់ខ្លី ជំនួសឱ្យទសភាគមានចុច",
  "Double percent-encoding (%25xx) is used to slip past filters": "ការអ៊ិនកូដភាគរយពីរដង (%25xx) ត្រូវបានប្រើដើម្បីរំលងតម្រង",
  "Script or event-handler markup inside the URL": "មាន script ឬ event-handler markup នៅក្នុង URL",
  "A trusted-sounding subdomain on an unrelated domain": "ដែនរងដែលស្តាប់ទៅគួរឱ្យទុកចិត្ត នៅលើដែនមិនពាក់ព័ន្ធ",
  "A domain-like name before @ can make a different host look trusted": "ឈ្មោះដូចដែនមុន @ អាចធ្វើឱ្យម៉ាស៊ីនផ្សេងមើលទៅគួរឱ្យទុកចិត្ត",
  "Bare domain with no path: nothing else to assess locally": "ដែនទទេគ្មានផ្លូវ៖ គ្មានអ្វីផ្សេងត្រូវវាយតម្លៃក្នុងមូលដ្ឋានទេ",
  "no homograph signal in the built-in tables": "គ្មានសញ្ញា homograph ក្នុងតារាងដែលភ្ជាប់មកជាមួយទេ",
  "Text before @ is not the real destination": "អត្ថបទមុន @ មិនមែនជាគោលដៅពិតប្រាកដទេ",
  "Move secrets to headers or a POST body and rotate any exposed value.": "ផ្លាស់ប្តូរសម្ងាត់ទៅ header ឬតួ POST ហើយបង្វិលតម្លៃណាដែលបានលេចចេញ។",
  "name suggests personal or financial identifier": "ឈ្មោះបង្ហាញថាជាអត្តសញ្ញាណផ្ទាល់ខ្លួន ឬហិរញ្ញវត្ថុ",
  "name suggests token": "ឈ្មោះបង្ហាញថាជា token",
  "value looks like a JSON Web Token": "តម្លៃមើលទៅដូច JSON Web Token",
  "password in the URL": "ពាក្យសម្ងាត់នៅក្នុង URL",
  "credentials in the URL are exposed in logs, history and referrers": "ព័ត៌មានផ្ទៀងផ្ទាត់ក្នុង URL ត្រូវបានលាតត្រដាងក្នុងកំណត់ហេតុ ប្រវត្តិ និង referrer",
  "runs script in the page origin (XSS)": "ដំណើរការ script ក្នុងប្រភពទំព័រ (XSS)",
  "can carry an HTML or script document": "អាចផ្ទុកឯកសារ HTML ឬ script",
  "unknown handler: depends on installed software": "កម្មវិធីដោះស្រាយមិនស្គាល់៖ អាស្រ័យលើកម្មវិធីដែលបានតម្លើង",
  "standard scheme": "scheme ស្តង់ដារ",
  "protocol-relative or backslash form": "ទម្រង់ protocol-relative ឬ backslash",
  "../ or ..\\ climbs out of the directory": "../ ឬ ..\\ ឡើងចេញពីថត",
  "well-known sensitive Unix path": "ផ្លូវ Unix រសើបដែលគេស្គាល់ច្រើន",
  "..;/ bypasses some Java servlet filters": "..;/ រំលងតម្រង Java servlet មួយចំនួន",
  "no traversal pattern found": "រកមិនឃើញលំនាំឆ្លងកាត់ផ្លូវទេ",
  "pattern present": "មានលំនាំ",
  "Directory traversal sequence": "លំដាប់ឆ្លងកាត់ថត",
  "SQL injection pattern": "លំនាំ SQL injection",

  "JNDI lookup": "ការស្វែងរក JNDI",
  "Patterns are signs to review; escaping and parameterized queries are the defence, not URL filtering.":
    "លំនាំគឺជាសញ្ញាត្រូវពិនិត្យ៖ ការ escape និង query មានប៉ារ៉ាម៉ែត្រជាការការពារ មិនមែនការច្រោះ URL ទេ។",
  "Decimal (2130706433), octal (0177.0.0.1), hex (0x7f.1), short (127.1) and IPv4-mapped IPv6 ([::ffff:7f00:1]) forms are resolved to the real address.":
    "ទម្រង់ទសភាគ (2130706433) octal (0177.0.0.1) hex (0x7f.1) ខ្លី (127.1) និង IPv6 ផ្គូផ្គងជា IPv4 ([::ffff:7f00:1]) ត្រូវបានបកស្រាយទៅជាអាសយដ្ឋានពិតប្រាកដ។",
  "Reserved for future use 240.0.0.0/4": "បម្រុងទុកសម្រាប់ការប្រើប្រាស់នាពេលអនាគត 240.0.0.0/4",
  "address written in short form": "អាសយដ្ឋានសរសេរជាទម្រង់ខ្លី",
  "cloud metadata service": "សេវាទិន្នន័យមេតាក្លោដ",
  "loopback target": "គោលដៅ loopback",
  "none found": "រកមិនឃើញទេ",
  "private network address": "អាសយដ្ឋានបណ្ដាញឯកជន",
  "no allow rule matched": "គ្មានច្បាប់អនុញ្ញាតត្រូវគ្នាទេ",
  "no block rule matched": "គ្មានច្បាប់ទប់ស្កាត់ត្រូវគ្នាទេ",
  "userinfo present: the host after @ is checked, not the text before it": "មាន userinfo៖ ត្រួតពិនិត្យម៉ាស៊ីនក្រោយ @ មិនមែនអត្ថបទមុននោះទេ",
  "Secret, algorithm, encoding or the signed text differ from the signer": "សម្ងាត់ ក្បួនដោះស្រាយ ការអ៊ិនកូដ ឬអត្ថបទដែលបានចុះហត្ថលេខាខុសពីអ្នកចុះហត្ថលេខា",
  // more notes and codes
  "WHATWG treats \\ as / for web schemes, RFC 3986 does not": "WHATWG ចាត់ទុក \\ ជា / សម្រាប់ scheme គេហទំព័រ ប៉ុន្តែ RFC 3986 មិនចាត់ទុកទេ",
  "empty path segments": "ផ្នែកផ្លូវទទេ",
  "name and jwt": "ឈ្មោះ និង jwt",
  "name and longHex": "ឈ្មោះ និង hex វែង",
  "Common safe limit (old browsers, proxies): 2000 characters": "ដែនកំណត់សុវត្ថិភាពទូទៅ (កម្មវិធីរុករកចាស់ proxy)៖ 2000 តួអក្សរ",
  "Apache LimitRequestLine default (whole request line): 8190 bytes": "លំនាំដើមរបស់ Apache LimitRequestLine (បន្ទាត់សំណើទាំងមូល)៖ 8190 បៃ",
  "Windows drive path; convert to a file: URL with the File URL Generator": "ផ្លូវដ្រាយ Windows៖ បម្លែងទៅ URL file: ដោយឧបករណ៍បង្កើត File URL",
  "; is not a separator for browsers": "; មិនមែនជាអ្នកញែកសម្រាប់កម្មវិធីរុករកទេ",
  "browsers read it as mailto:a@b.test": "កម្មវិធីរុករកអានវាជា mailto:a@b.test",
  "not a URL with a host or a bare host name": "មិនមែនជា URL ដែលមានម៉ាស៊ីន ឬឈ្មោះម៉ាស៊ីនទទេទេ",
  "repeated or trailing &": "& ស្ទួន ឬនៅចុង",
  "a pair starts with =": "គូមួយចាប់ផ្តើមដោយ =",
  "an unescaped # inside the fragment": "# ដែលមិនទាន់ escape នៅក្នុង fragment",
  "no # in this line": "គ្មាន # ក្នុងបន្ទាត់នេះ",
  "%25 followed by hex: encoded twice": "%25 តាមពីក្រោយដោយ hex៖ អ៊ិនកូដពីរដង",
  "value is an e-mail address": "តម្លៃជាអាសយដ្ឋានអ៊ីមែល",
  "multiple encoding: normalize once, validate after decoding": "អ៊ិនកូដច្រើនដង៖ ធ្វើឱ្យប្រក្រតីម្តង ផ្ទៀងផ្ទាត់ក្រោយឌិកូដ",
  "Underscores join words: use hyphens": "សញ្ញាគូសក្រោមភ្ជាប់ពាក្យ៖ សូមប្រើសញ្ញាគូសភ្ជាប់ (-)",
  "No technology extension (.php, .asp, ...) in the path": "គ្មានផ្នែកបន្ថែមបច្ចេកវិទ្យា (.php, .asp, ...) ក្នុងផ្លូវ",
  "keyword repeated: use it once": "ពាក្យគន្លឹះស្ទួន៖ សូមប្រើម្តង",
  "no matching rule: allowed by default": "គ្មានច្បាប់ត្រូវគ្នា៖ អនុញ្ញាតតាមលំនាំដើម",
  "letters (generic or other)": "អក្សរ (ទូទៅ ឬផ្សេង)",
  "pass it to DriverManager.getConnection(url, user, password) or the datasource, not in the URL":
    "ផ្តល់វាទៅ DriverManager.getConnection(url, user, password) ឬ datasource មិនមែនក្នុង URL ទេ",
  "The browser URL engine rejects this text.": "ម៉ាស៊ីនបកប្រែ URL របស់កម្មវិធីរុករកបដិសេធអត្ថបទនេះ។",
  "Internationalized host; check for look-alike characters.": "ម៉ាស៊ីនអន្តរជាតិ៖ សូមពិនិត្យតួអក្សរដែលមើលទៅស្រដៀងគ្នា។",
  "The fragment looks like a client-side route; servers and crawlers never see it.":
    "fragment មើលទៅដូចផ្លូវខាងអតិថិជន៖ ម៉ាស៊ីនបម្រើ និងកម្មវិធីវារមិនដែលឃើញវាទេ។",
  "Host starts with www.": "ម៉ាស៊ីនចាប់ផ្តើមដោយ www។",
  "No common problems found by these rules.": "មិនរកឃើញបញ្ហាទូទៅតាមច្បាប់ទាំងនេះទេ។",
  // checklist
  "Allow only https (and http only where required); reject javascript:, data:, file: and other schemes.":
    "អនុញ្ញាតតែ https (និង http តែកន្លែងចាំបាច់) បដិសេធ javascript:, data:, file: និង scheme ផ្សេងទៀត។",
  "Parse with one trusted parser and validate the parsed host, not the raw string.":
    "ញែកជាមួយឧបករណ៍ញែកដែលទុកចិត្តតែមួយ ហើយផ្ទៀងផ្ទាត់ម៉ាស៊ីនដែលបានញែក មិនមែនខ្សែអក្សរដើមទេ។",
  "Never put passwords, tokens or personal data in URLs; they leak into logs, history and referrers.":
    "កុំដាក់ពាក្យសម្ងាត់ token ឬទិន្នន័យផ្ទាល់ខ្លួនក្នុង URL ពីព្រោះវាលេចធ្លាយទៅកំណត់ហេតុ ប្រវត្តិ និង referrer។",
  "Reject or normalize hidden, bidirectional and look-alike Unicode characters in hosts.":
    "បដិសេធ ឬធ្វើឱ្យប្រក្រតីនូវតួអក្សរ Unicode ដែលលាក់ ពីរទិស និងស្រដៀងគ្នាក្នុងឈ្មោះម៉ាស៊ីន។",
  "Set a maximum URL length and cap the number of parameters.": "កំណត់ប្រវែង URL អតិបរមា និងកំណត់ចំនួនប៉ារ៉ាម៉ែត្រ។",
  "Decode once, then validate; reject values that still contain encoded sequences after decoding.":
    "ឌិកូដម្តង បន្ទាប់មកផ្ទៀងផ្ទាត់ បដិសេធតម្លៃដែលនៅតែមានលំដាប់អ៊ិនកូដក្រោយឌិកូដ។",
  "Escape output for its context (HTML, attribute, JavaScript, URL) and use parameterized queries.":
    "Escape លទ្ធផលតាមបរិបទ (HTML, attribute, JavaScript, URL) ហើយប្រើ query មានប៉ារ៉ាម៉ែត្រ។",
  "Reject path traversal (../, encoded variants) and resolve the canonical path before file access.":
    "បដិសេធការឆ្លងកាត់ផ្លូវ (../ និងទម្រង់អ៊ិនកូដ) ហើយដោះស្រាយផ្លូវ canonical មុនចូលប្រើឯកសារ។",
  "Redirect only to relative paths or to an allow-list of exact hosts.": "ប្តូរទិសតែទៅផ្លូវទាក់ទង ឬបញ្ជីអនុញ្ញាតនៃម៉ាស៊ីនពិតប្រាកដ។",
  "Compare the parsed host, not a prefix or contains check (good.com.evil.test, good.com@evil.test).":
    "ប្រៀបធៀបម៉ាស៊ីនដែលបានញែក មិនមែនការត្រួតពិនិត្យបុព្វបទ ឬមាន (contains) ទេ (good.com.evil.test, good.com@evil.test)។",
  "Reject //host, \\host and encoded forms in redirect parameters.": "បដិសេធ //host, \\host និងទម្រង់អ៊ិនកូដក្នុងប៉ារ៉ាម៉ែត្រប្តូរទិស។",
  "Resolve DNS yourself, then block loopback, private, link-local, metadata and reserved addresses on the resolved IP.":
    "ដោះស្រាយ DNS ដោយខ្លួនឯង បន្ទាប់មកទប់ស្កាត់អាសយដ្ឋាន loopback, ឯកជន, link-local, metadata និងបម្រុងទុកលើ IP ដែលបានដោះស្រាយ។",
  "Connect to the validated IP, do not follow redirects blindly, and re-validate every hop.":
    "ភ្ជាប់ទៅ IP ដែលបានផ្ទៀងផ្ទាត់ កុំតាមការប្តូរទិសដោយងងឹតងងុល ហើយផ្ទៀងផ្ទាត់ឡើងវិញគ្រប់ជំហាន។",
  "Restrict ports and schemes, set timeouts and a response size limit.": "កំណត់ច្រក និង scheme កំណត់ពេលអស់ពេល និងដែនកំណត់ទំហំចម្លើយ។",
  // seo
  "Mixed-case path can create duplicate URLs": "ផ្លូវអក្សរចម្រុះអាចបង្កើត URL ស្ទួន",
  "No spaces in the path": "គ្មានដកឃ្លាក្នុងផ្លូវ",
  "No session id in the URL": "គ្មានអត្តសញ្ញាណសម័យក្នុង URL",
  "No empty path segments": "គ្មានផ្នែកផ្លូវទទេ",
  "Each path segment is 60 characters or fewer": "ផ្នែកផ្លូវនីមួយៗមាន 60 តួអក្សរ ឬតិចជាងនេះ",
  "Path is not mostly numbers or ids": "ផ្លូវមិនមែនភាគច្រើនជាលេខ ឬ id ទេ",
  "Uses HTTPS": "ប្រើ HTTPS",
  "Use HTTPS": "សូមប្រើ HTTPS",
  "No encoded characters": "គ្មានតួអក្សរអ៊ិនកូដ",
  "No fragment": "គ្មាន fragment",
  "Path is lowercase": "ផ្លូវជាអក្សរតូច",
  "No underscores": "គ្មានសញ្ញាគូសក្រោម",
  "SEO output is guidance based on public recommendations (Google URL structure documentation); search engines can handle many URLs that fail these checks and no URL structure guarantees a ranking.":
    "លទ្ធផល SEO ជាការណែនាំផ្អែកលើអនុសាសន៍សាធារណៈ (ឯកសារបង្ហាញរចនាសម្ព័ន្ធ URL របស់ Google) ម៉ាស៊ីនស្វែងរកអាចដោះស្រាយ URL ច្រើនដែលមិនជាប់ការត្រួតពិនិត្យទាំងនេះ ហើយគ្មានរចនាសម្ព័ន្ធ URL ណាធានាចំណាត់ថ្នាក់បានទេ។",
  "keyword not in the path": "ពាក្យគន្លឹះមិនមាននៅក្នុងផ្លូវទេ",
  "keyword present": "មានពាក្យគន្លឹះ",
  "very long unbroken word": "ពាក្យវែងណាស់មិនមានការបំបែក",
  "easy to read": "ងាយអាន",
  acceptable: "អាចទទួលយកបាន",
  "Pick one convention for each item above and redirect the others to it.": "ជ្រើសរើសបែបបទមួយសម្រាប់ធាតុនីមួយៗខាងលើ ហើយប្តូរទិសបែបបទផ្សេងទៀតមកវា។",
  "The list follows one consistent structure.": "បញ្ជីអនុវត្តតាមរចនាសម្ព័ន្ធដូចគ្នាតែមួយ។",
  "relative canonical URL: an absolute URL is recommended": "URL canonical ទាក់ទង៖ ណែនាំឱ្យប្រើ URL ដាច់ខាត",
  "canonical differs from the page URL (fine for duplicates, check it is intended)": "canonical ខុសពី URL ទំព័រ (ល្អសម្រាប់ទំព័រស្ទួន សូមពិនិត្យថាចេតនា)",
  "several different canonical URLs: search engines may ignore all of them": "មាន URL canonical ខុសៗគ្នាច្រើន៖ ម៉ាស៊ីនស្វែងរកអាចមិនអើពើទាំងអស់",
  "canonical link in the body: only the head is valid": "តំណ canonical នៅក្នុងតួ៖ មានតែ head ទេដែលត្រឹមត្រូវ",
  "amp or print path": "ផ្លូវ amp ឬបោះពុម្ព",
  "no x-default (recommended as the fallback page)": "គ្មាន x-default (ណែនាំជាទំព័រជំនួស)",
  "Google Analytics campaign parameters (utm_source, utm_medium, ...)": "ប៉ារ៉ាម៉ែត្រយុទ្ធនាការ Google Analytics (utm_source, utm_medium, ...)",
  "Google Ads click id": "id ចុចរបស់ Google Ads",
  "Microsoft Advertising click id": "id ចុចរបស់ Microsoft Advertising",
  "Facebook click id": "id ចុចរបស់ Facebook",
  "Mailchimp campaign id": "id យុទ្ធនាការរបស់ Mailchimp",
  "same name apart from www": "ឈ្មោះដូចគ្នា លើកលែងតែ www",
  "different hosts of the same registrable domain": "ម៉ាស៊ីនផ្សេងគ្នានៃដែនចុះបញ្ជីដូចគ្នា",
  "every repetition is bounded or applies to a single character class": "ការធ្វើឡើងវិញនីមួយៗមានដែនកំណត់ ឬអនុវត្តលើថ្នាក់តួអក្សរតែមួយ",
  // routes
  "The earlier route accepts everything the later one accepts: declare the more specific route first or use a framework that ranks by specificity.":
    "ផ្លូវមុនទទួលយកអ្វីៗទាំងអស់ដែលផ្លូវក្រោយទទួលយក៖ ប្រកាសផ្លូវច្បាស់លាស់ជាងមុន ឬប្រើ framework ដែលតម្រៀបតាមភាពច្បាស់លាស់។",
  "Renaming a variable does not help: the two routes accept the same paths, change one path.":
    "ការប្តូរឈ្មោះអថេរមិនជួយទេ៖ ផ្លូវទាំងពីរទទួលយកផ្លូវដូចគ្នា សូមប្តូរផ្លូវមួយ។",
  "Both can match the example path: make the patterns disjoint or document the precedence.":
    "ទាំងពីរអាចត្រូវនឹងផ្លូវគំរូ៖ ធ្វើឱ្យលំនាំដាច់ពីគ្នា ឬកត់ត្រាអាទិភាព។",
  "upper-case letters in the static part: URLs are case-sensitive, prefer lower case": "អក្សរធំក្នុងផ្នែកថេរ៖ URL ប្រកាន់អក្សរធំតូច សូមប្រើអក្សរតូច",
  "trailing slash in the pattern: choose one style for the whole table": "មានសញ្ញាខ្សែកាត់នៅចុងលំនាំ៖ ជ្រើសរើសរចនាប័ទ្មតែមួយសម្រាប់ទាំងតារាង",
  overlap: "ត្រួតគ្នា",
  // builders
  "Credentials embedded in the URL are logged by many tools.": "ព័ត៌មានផ្ទៀងផ្ទាត់ដែលបង្កប់ក្នុង URL ត្រូវបានកត់ត្រាដោយឧបករណ៍ជាច្រើន។",
  "mongodb+srv enables TLS by default and reads the hosts from DNS.": "mongodb+srv បើក TLS តាមលំនាំដើម ហើយអានម៉ាស៊ីនពី DNS។",
  "An LDAP URL carries no credentials: bind separately.": "URL របស់ LDAP មិនផ្ទុកព័ត៌មានផ្ទៀងផ្ទាត់ទេ៖ សូម bind ដោយឡែក។",
  "The password is not part of the URL: read it from a secret store or an environment variable.":
    "ពាក្យសម្ងាត់មិនមែនជាផ្នែកនៃ URL ទេ៖ អានវាពីកន្លែងផ្ទុកសម្ងាត់ ឬអថេរបរិស្ថាន។",
  "No password is placed in an ssh URI: use a key or an agent.": "មិនដាក់ពាក្យសម្ងាត់ក្នុង ssh URI ទេ៖ ប្រើកូនសោ ឬ agent។",
  "A password inside a URL can leak into logs, shell history, process lists and referrers. Prefer a secrets manager, an environment variable or the driver's own credential setting.":
    "ពាក្យសម្ងាត់ក្នុង URL អាចលេចធ្លាយទៅកំណត់ហេតុ ប្រវត្តិ shell បញ្ជីដំណើរការ និង referrer។ សូមប្រើកម្មវិធីគ្រប់គ្រងសម្ងាត់ អថេរបរិស្ថាន ឬការកំណត់ព័ត៌មានផ្ទៀងផ្ទាត់របស់ driver។",
  "Plain FTP is not encrypted.": "FTP ធម្មតាមិនត្រូវបានអ៊ិនគ្រីបទេ។",
  "Azure DevOps uses its own path layout (_git for HTTPS, v3 for SSH) and no .git suffix.":
    "Azure DevOps ប្រើប្លង់ផ្លូវផ្ទាល់ខ្លួន (_git សម្រាប់ HTTPS, v3 សម្រាប់ SSH) ហើយគ្មានបច្ច័យ .git។",
  "The input is not an SSH remote.": "ធាតុបញ្ចូលមិនមែនជា SSH remote ទេ។",
  "A password was found in the URL and was removed from the output: never commit credentials in a remote.":
    "រកឃើញពាក្យសម្ងាត់ក្នុង URL ហើយបានដកចេញពីលទ្ធផល៖ កុំ commit ព័ត៌មានផ្ទៀងផ្ទាត់ក្នុង remote ។",
  "No tag: :latest is assumed. Pin a version or a digest for reproducible deployments.":
    "គ្មាន tag៖ សន្មត់ថា :latest។ សូមខ្ទាស់កំណែ ឬ digest សម្រាប់ការដាក់ពង្រាយដដែលៗ។",
  "SNAPSHOT files carry a timestamp: read the version metadata to find the real file name.":
    "ឯកសារ SNAPSHOT មានត្រាពេលវេលា៖ អានមេតាទិន្នន័យកំណែដើម្បីរកឈ្មោះឯកសារពិតប្រាកដ។",
  "The bucket name contains dots: HTTPS in virtual-hosted style fails certificate validation, use path-style or another name.":
    "ឈ្មោះ bucket មានចុច៖ HTTPS បែប virtual-hosted បរាជ័យក្នុងការផ្ទៀងផ្ទាត់វិញ្ញាបនបត្រ សូមប្រើបែប path-style ឬឈ្មោះផ្សេង។",
  "Anyone who has this URL can perform the signed request until it expires: treat it as a secret.":
    "អ្នកណាមាន URL នេះអាចធ្វើសំណើដែលបានចុះហត្ថលេខារហូតដល់វាផុតកំណត់៖ សូមចាត់ទុកវាជាសម្ងាត់។",
  "URL.revokeObjectURL(url) or when the document that created it is unloaded": "URL.revokeObjectURL(url) ឬពេលឯកសារដែលបង្កើតវាត្រូវបានផ្ទុកចេញ",
  "same origin only, only in the creating browser and only while the creating document lives":
    "ប្រភពដូចគ្នាប៉ុណ្ណោះ តែក្នុងកម្មវិធីរុករកដែលបង្កើត និងតែពេលឯកសារដែលបង្កើតនៅមាន",
  "reference to bytes held by the browser": "ឯកសារយោងទៅបៃដែលកម្មវិធីរុករកកាន់",
  "the bytes are inside the URL": "បៃស្ថិតនៅក្នុង URL",
  "limited by the browser": "កំណត់ដោយកម្មវិធីរុករក",
  "Only the browser that created the URL can resolve it.": "មានតែកម្មវិធីរុករកដែលបង្កើត URL ប៉ុណ្ណោះដែលអាចដោះស្រាយវាបាន។",
  "a server resource": "ធនធានម៉ាស៊ីនបម្រើ",
  "repository must be lower-case path components of [a-z0-9] separated by . _ __ or -":
    "repository ត្រូវជាផ្នែកផ្លូវអក្សរតូច [a-z0-9] ញែកដោយ . _ __ ឬ -",
  // broken link checker
  "not checked": "មិនបានពិនិត្យ",
  "A link is listed as broken when it has no response or a 4xx/5xx status. 403 and 429 can come from a site that blocks automated requests, so check those by hand.":
    "តំណត្រូវបានចុះបញ្ជីថាខូច នៅពេលគ្មានចម្លើយ ឬមានស្ថានភាព 4xx/5xx។ 403 និង 429 អាចមកពីគេហទំព័រដែលទប់ស្កាត់សំណើស្វ័យប្រវត្តិ ដូច្នេះសូមពិនិត្យដោយដៃ។",
  "The request is made from the Learning Mode server, not from your browser or your network: answers can differ by location, login or IP address.":
    "សំណើត្រូវបានធ្វើពីម៉ាស៊ីនបម្រើ Learning Mode មិនមែនពីកម្មវិធីរុករក ឬបណ្ដាញរបស់អ្នកទេ៖ ចម្លើយអាចខុសគ្នាតាមទីតាំង ការចូល ឬអាសយដ្ឋាន IP។",
  "Only the first 4096 bytes of the body are read; anything later in the page, and anything added by JavaScript, is not seen.":
    "អានតែ 4096 បៃដំបូងនៃតួប៉ុណ្ណោះ អ្វីដែលនៅពីក្រោយក្នុងទំព័រ និងអ្វីដែលបន្ថែមដោយ JavaScript មិនត្រូវបានមើលឃើញទេ។",
  "Only http and https on ports 80, 443, 8000, 8008, 8080, 8443 and 8888, to public addresses, and at most 5 redirects.":
    "តែ http និង https លើច្រក 80, 443, 8000, 8008, 8080, 8443 និង 8888 ទៅអាសយដ្ឋានសាធារណៈ និងការប្តូរទិសច្រើនបំផុត 5 ដង។",
  "At most 25 URLs per run, one request at a time. Stop the run to keep the rows finished so far.":
    "ច្រើនបំផុត 25 URL ក្នុងមួយដំណើរការ ម្តងមួយសំណើ។ បញ្ឈប់ដំណើរការដើម្បីរក្សាជួរដែលបានបញ្ចប់រហូតមកដល់ពេលនេះ។",
};

/** Check ids and issue codes shown as a value (the column is a label for a check, not user data). */
const IDS: Record<string, string> = {
  whatwgAccepts: "WHATWG ទទួលយក",
  asciiOnly: "មានតែ ASCII",
  hostKind: "ប្រភេទម៉ាស៊ីន",
  idnHost: "ម៉ាស៊ីនអន្តរជាតិ (IDN)",
  hostHasUpperCase: "ម៉ាស៊ីនមានអក្សរធំ",
  hostTrailingDot: "ម៉ាស៊ីនមានចុចនៅចុង",
  nonDecimalIpv4: "IPv4 មិនមែនទសភាគ",
  hasCredentials: "មានព័ត៌មានផ្ទៀងផ្ទាត់",
  userinfoLooksLikeHost: "userinfo ដូចម៉ាស៊ីន",
  explicitDefaultPort: "ច្រកលំនាំដើមបញ្ជាក់ច្បាស់",
  tabsNewlines: "ថេប និងបន្ទាត់ថ្មី",
  outerWhitespace: "ដកឃ្លាខាងក្រៅ",
  controlCharacters: "តួអក្សរបញ្ជា",
  dotSegments: "ផ្នែកចុច",
  doubleSlashInPath: "ខ្សែកាត់ពីរក្នុងផ្លូវ",
  percentEscapes: "លំដាប់ភាគរយ",
  lowercaseEscapes: "លំដាប់ escape អក្សរតូច",
  malformedEscapes: "លំដាប់ escape មិនត្រឹមត្រូវ",
  encodedSlashOrDot: "ខ្សែកាត់ ឬចុចអ៊ិនកូដ",
  doubleEncoding: "អ៊ិនកូដពីរដង",
  escapesAreValidUtf8: "escape ជា UTF-8 ត្រឹមត្រូវ",
  notHttps: "មិនមែន HTTPS",
  credentialsInUrl: "ព័ត៌មានផ្ទៀងផ្ទាត់ក្នុង URL",
  ipHost: "ម៉ាស៊ីនជា IP",
  customPort: "ច្រកផ្ទាល់ខ្លួន",
  upperCasePath: "ផ្លូវអក្សរធំ",
  deepPath: "ផ្លូវជ្រៅ",
  trackingParameters: "ប៉ារ៉ាម៉ែត្រតាមដាន",
  sessionId: "អត្តសញ្ញាណសម័យ",
  secretParameters: "ប៉ារ៉ាម៉ែត្រសម្ងាត់",
  noFindings: "គ្មានការរកឃើញ",
  userinfoPassword: "ពាក្យសម្ងាត់ក្នុង userinfo",
  queryParameter: "ប៉ារ៉ាម៉ែត្រ query",
  fragmentParameter: "ប៉ារ៉ាម៉ែត្រ fragment",
  webUrl: "URL គេហទំព័រ",
  schemeRelative: "scheme ទាក់ទង",
  absolutePath: "ផ្លូវដាច់ខាត",
  relativePath: "ផ្លូវទាក់ទង",
  queryOnly: "query តែប៉ុណ្ណោះ",
  fragmentOnly: "fragment តែប៉ុណ្ណោះ",
  hostAndPath: "ម៉ាស៊ីន និងផ្លូវ",
  windowsPath: "ផ្លូវ Windows",
  emailAddress: "អាសយដ្ឋានអ៊ីមែល",
  nonAscii: "មិនមែន ASCII",
  malformedEscape: "escape មិនត្រឹមត្រូវ",
  semicolonSeparator: "សញ្ញាចុចក្បៀសជាអ្នកញែក",
  rawSpace: "ដកឃ្លាដើម",
  missingRequired: "ខ្វះតម្លៃតម្រូវ",
  notAllowed: "មិនត្រូវបានអនុញ្ញាត",
  noScheme: "គ្មាន scheme",
  missingHost: "ខ្វះម៉ាស៊ីន",
  credentialsNotAllowed: "មិនអនុញ្ញាតព័ត៌មានផ្ទៀងផ្ទាត់",
  ipNotAllowed: "មិនអនុញ្ញាតអាសយដ្ឋាន IP",
  numericTld: "TLD ជាលេខ",
  nulByte: "បៃ NUL",
  mustStartWithLetter: "ត្រូវចាប់ផ្តើមដោយអក្សរ",
  noMatch: "មិនត្រូវគ្នា",
  unparsable: "មិនអាចញែកបាន",
  activeScheme: "scheme សកម្ម",
  punycodeHost: "ម៉ាស៊ីន punycode",
  tooLong: "វែងពេក",
  underscores: "សញ្ញាគូសក្រោម",
  manyParameters: "ប៉ារ៉ាម៉ែត្រច្រើន",
  duplicateParameters: "ប៉ារ៉ាម៉ែត្រស្ទួន",
  fragmentRoute: "ផ្លូវក្នុង fragment",
  www: "www",
};

/** Verdict and status words, translated only when they are the value of one of these fields (never user data). */
const WORD_KEYS = new Set(["result", "decision", "level", "severity", "risk", "worst", "shareable", "whatwg", "status", "verdict"]);
const WORDS: Record<string, string> = {
  yes: "បាទ/ចាស",
  no: "ទេ",
  valid: "ត្រឹមត្រូវ",
  invalid: "មិនត្រឹមត្រូវ",
  pass: "ជាប់",
  fail: "មិនជាប់",
  high: "ខ្ពស់",
  medium: "មធ្យម",
  low: "ទាប",
  warning: "ការព្រមាន",
  info: "ព័ត៌មាន",
  risk: "ហានិភ័យ",
  error: "កំហុស",
  allowed: "បានអនុញ្ញាត",
  blocked: "បានទប់ស្កាត់",
  rejected: "បានបដិសេធ",
};

const join = (s: string): string => s.replace(/ or /g, " ឬ ").replace(/ and /g, " និង ");

/** Sentences with a quoted URL, host, number or name that stays as written. */
const RULES: [RegExp, (m: RegExpExecArray) => string][] = [
  [
    /^The (\S+): scheme runs or embeds code; never place it in a link you do not control\.$/,
    (m) => `scheme ${m[1]}: ដំណើរការ ឬបង្កប់កូដ៖ កុំដាក់វាក្នុងតំណដែលអ្នកមិនគ្រប់គ្រង។`,
  ],
  [/^Non-default port (\d+)\.$/, (m) => `ច្រកមិនមែនលំនាំដើម ${m[1]}។`],
  [/^(\d+) characters: some tools and servers cut URLs near 2,000\.$/, (m) => `${m[1]} តួអក្សរ៖ ឧបករណ៍ និងម៉ាស៊ីនបម្រើមួយចំនួនកាត់ URL ជិត 2,000។`],
  [/^(\d+) query parameters\.$/, (m) => `${m[1]} ប៉ារ៉ាម៉ែត្រ query។`],
  [/^Tracking parameters: (.+)\.$/, (m) => `ប៉ារ៉ាម៉ែត្រតាមដាន៖ ${m[1]}។`],
  [
    /^Secret-looking parameters \((.+)\) belong in headers or request bodies\.$/,
    (m) => `ប៉ារ៉ាម៉ែត្រដែលមើលទៅដូចសម្ងាត់ (${m[1]}) គួរនៅក្នុង header ឬតួសំណើ។`,
  ],
  [/^Repeated names: (.+)\.$/, (m) => `ឈ្មោះដែលស្ទួន៖ ${m[1]}។`],
  [/^Parameter "(.+)" carries a full URL \(possible open redirect\)$/, (m) => `ប៉ារ៉ាម៉ែត្រ "${m[1]}" ផ្ទុក URL ពេញលេញ (អាចជាការប្តូរទិសបើកចំហ)`],
  [
    /^The domain name "(.+)" looks randomly generated \(entropy ([\d.]+) bits per character\)$/,
    (m) => `ឈ្មោះដែន "${m[1]}" មើលទៅដូចបង្កើតដោយចៃដន្យ (entropy ${m[2]} ប៊ីតក្នុងមួយតួអក្សរ)`,
  ],
  [/^Host "(.+)" is read as (\S+)$/, (m) => `ម៉ាស៊ីន "${m[1]}" ត្រូវបានអានជា ${m[2]}`],
  [/^Link-local (\S+) \(cloud metadata address\)$/, (m) => `Link-local ${m[1]} (អាសយដ្ឋានមេតាទិន្នន័យក្លោដ)`],
  [/^Shared address space (\S+) \(carrier-grade NAT\)$/, (m) => `ចន្លោះអាសយដ្ឋានចែករំលែក ${m[1]} (carrier-grade NAT)`],
  [/^scheme (\S+): can reach non-HTTP services$/, (m) => `scheme ${m[1]}៖ អាចភ្ជាប់ទៅសេវាមិនមែន HTTP`],
  [/^host matches (.+)$/, (m) => `ម៉ាស៊ីនត្រូវនឹង ${m[1]}`],
  [/^(\d+) word\(s\) in the path$/, (m) => `${m[1]} ពាក្យក្នុងផ្លូវ`],
  [/^label (\d+) is empty \(two dots in a row or a leading dot\)$/, (m) => `ស្លាកទី ${m[1]} ទទេ (ចុចពីរជាប់គ្នា ឬចុចនៅដើម)`],
  [/^(\d+) path levels deep: consider flattening$/, (m) => `ជម្រៅផ្លូវ ${m[1]} កម្រិត៖ សូមពិចារណាធ្វើឱ្យរាបស្មើ`],
  [/^(\d+) path levels; flatter URLs are easier to read and share\.$/, (m) => `${m[1]} កម្រិតផ្លូវ៖ URL រាបស្មើងាយអាន និងចែករំលែកជាង។`],
  [
    /^(\d+) characters \(aim for 100 or fewer; 75 or fewer shows fully in many results\)$/,
    (m) => `${m[1]} តួអក្សរ (គោលដៅ 100 ឬតិចជាងនេះ ហើយ 75 ឬតិចជាងនេះបង្ហាញពេញក្នុងលទ្ធផលច្រើន)`,
  ],
  [/^(\d+) query parameter\(s\) \(fewer is easier to crawl\)$/, (m) => `${m[1]} ប៉ារ៉ាម៉ែត្រ query (កាន់តែតិចកាន់តែងាយវារ)`],
  [/^(\d+) labels in the host$/, (m) => `${m[1]} ស្លាកក្នុងម៉ាស៊ីន`],
  [/^(\d+) URL\(s\) have uppercase letters in the path$/, (m) => `${m[1]} URL មានអក្សរធំក្នុងផ្លូវ`],
  [/^The host is an IP address \((.+)\) written as short$/, (m) => `ម៉ាស៊ីនជាអាសយដ្ឋាន IP (${m[1]}) សរសេរជាទម្រង់ខ្លី`],
  [/^The host is an IP address \((.+)\)$/, (m) => `ម៉ាស៊ីនជាអាសយដ្ឋាន IP (${m[1]})`],
  [
    /^The brand name "(.+)" appears in the host but the registrable domain is "(.+)"$/,
    (m) => `ឈ្មោះម៉ាក "${m[1]}" លេចឡើងក្នុងម៉ាស៊ីន ប៉ុន្តែដែនចុះបញ្ជីគឺ "${m[2]}"`,
  ],
  [/^Account and login words in the host or path: (.+)$/, (m) => `ពាក្យគណនី និងចូលក្នុងម៉ាស៊ីន ឬផ្លូវ៖ ${m[1]}`],
  [
    /^The \.(\S+) top-level domain is frequently abused \(an indicator, not a judgement of this site\)$/,
    (m) => `ដែនកម្រិតកំពូល .${m[1]} ត្រូវបានប្រើបំពានញឹកញាប់ (ជាសូចនាករ មិនមែនការវិនិច្ឆ័យគេហទំព័រនេះទេ)`,
  ],
  [
    /^Parameter "(.+)" looks like a token; secrets in URLs leak through logs and referrers$/,
    (m) => `ប៉ារ៉ាម៉ែត្រ "${m[1]}" មើលទៅដូច token៖ សម្ងាត់ក្នុង URL លេចធ្លាយតាមកំណត់ហេតុ និង referrer`,
  ],
  [/^(.+) is a URL shortener: the final destination is hidden$/, (m) => `${m[1]} ជាឧបករណ៍កាត់ URL៖ គោលដៅចុងក្រោយត្រូវបានលាក់`],
  [/^Scheme "(.+)" can run code or expose local content$/, (m) => `Scheme "${m[1]}" អាចដំណើរការកូដ ឬលាតត្រដាងមាតិកាក្នុងម៉ាស៊ីន`],
  [/^The word "(.+)" appears in the host or path$/, (m) => `ពាក្យ "${m[1]}" លេចឡើងក្នុងម៉ាស៊ីន ឬផ្លូវ`],
  [/^The host mixes scripts: (.+)$/, (m) => `ម៉ាស៊ីនលាយអក្សរផ្សេងគ្នា៖ ${m[1]}`],
  [
    /^a label mixes scripts; non-Latin letters look like Latin ones; looks like the brand "(.+)"$/,
    (m) => `ស្លាកមួយលាយអក្សរផ្សេងគ្នា អក្សរមិនមែនឡាតាំងមើលទៅដូចឡាតាំង ហើយដូចម៉ាក "${m[1]}"`,
  ],
  [/^the name before @ looks like a domain: the real host is (.+)$/, (m) => `ឈ្មោះមុន @ មើលទៅដូចដែន៖ ម៉ាស៊ីនពិតប្រាកដគឺ ${m[1]}`],
  [/^scheme (\S+) not in the allowed scheme list$/, (m) => `scheme ${m[1]} មិនស្ថិតក្នុងបញ្ជី scheme ដែលបានអនុញ្ញាត`],
  [/^(\S+) \(expected (.+)\)$/, (m) => `${m[1]} (រំពឹងថា ${join(m[2])})`],
  [/^(\S+) \(this is an absolute URL\)$/, (m) => `${m[1]} (នេះជា URL ដាច់ខាត)`],
  [/^(.+) in the host \(possible homograph\)$/, (m) => `${m[1]} ក្នុងម៉ាស៊ីន (អាចជា homograph)`],
  [
    /^(\S+) has uppercase letters \((.+) and (.+) are separate rows in reports\)$/,
    (m) => `${m[1]} មានអក្សរធំ (${m[2]} និង ${m[3]} ជាជួរដាច់ពីគ្នាក្នុងរបាយការណ៍)`,
  ],
  [
    /^medium "(.+)" is not a GA4 default channel medium: define a custom channel group or it may show as Unassigned$/,
    (m) => `medium "${m[1]}" មិនមែនជា medium ឆានែលលំនាំដើមរបស់ GA4 ទេ៖ កំណត់ក្រុមឆានែលផ្ទាល់ខ្លួន បើមិនដូច្នេះវាអាចបង្ហាញជា Unassigned`,
  ],
  [
    /^"(.+)" is not an ISO 3166-1 region \(the code for the (.+) is (.+)\)$/,
    (m) => `"${m[1]}" មិនមែនជាតំបន់ ISO 3166-1 ទេ (កូដសម្រាប់ ${m[2] === "United Kingdom" ? "ចក្រភពអង់គ្លេស" : m[2]} គឺ ${m[3]})`,
  ],
  [
    /^label (\d+) \("(.*)"\) has characters other than letters, digits and hyphen$/,
    (m) => `ស្លាកទី ${m[1]} ("${m[2]}") មានតួអក្សរក្រៅពីអក្សរ ខ្ទង់ និងសញ្ញាគូសភ្ជាប់ (-)`,
  ],
  [/^label (\d+) starts or ends with a hyphen$/, (m) => `ស្លាកទី ${m[1]} ចាប់ផ្តើម ឬបញ្ចប់ដោយសញ្ញាគូសភ្ជាប់ (-)`],
  [
    /^"(.+)" is hidden by the earlier catch-all "(.+)" when declaration order decides$/,
    (m) => `"${m[1]}" ត្រូវបានលាក់ដោយ catch-all មុន "${m[2]}" នៅពេលលំដាប់ប្រកាសសម្រេច`,
  ],
  [/^"(.+)" differs from "(.+)" only by letter case or trailing slash$/, (m) => `"${m[1]}" ខុសពី "${m[2]}" តែដោយអក្សរធំតូច ឬខ្សែកាត់នៅចុង`],
  [
    /^The port (\d+) belongs to the ssh service and is not carried over to the other protocol\.$/,
    (m) => `ច្រក ${m[1]} ជារបស់សេវា ssh ហើយមិនត្រូវបានយកទៅប្រើជាមួយពិធីការផ្សេងទេ។`,
  ],
];

/** Khmer text of one body, or null when there is no translation. */
function translate(body: string): string | null {
  const direct = DICT[body];
  if (direct) return direct;
  for (const [re, f] of RULES) {
    const m = re.exec(body);
    if (m) return f(m);
  }
  return null;
}

const LEAD = /^(\s*(?:- \[ \] |- )?)(.*?)(\s*)$/s;
const CODE = /^([A-Za-z][A-Za-z0-9-]*: )(.+)$/s;

/** One result string: the whole text, a "code: text" pair, or a checklist item. */
export function khString(s: string): string {
  const m = LEAD.exec(s);
  if (!m) return s;
  const [, lead, body, tail] = m;
  const t = translate(body);
  if (t !== null) return lead + t + tail;
  const c = CODE.exec(body);
  if (c) {
    const r = translate(c[2]);
    if (r !== null) return lead + c[1] + r + tail;
  }
  // "https://example.com/: not checked" style rows keep the URL and translate the status
  const idx = body.lastIndexOf(": ");
  if (idx > 0) {
    const r2 = translate(body.slice(idx + 2));
    if (r2 !== null) return lead + body.slice(0, idx + 2) + r2 + tail;
  }
  return s;
}

/** Text results: every line on its own, so checklists and reports keep their layout. */
export function khText(text: string): string {
  return text
    .split("\n")
    .map((l) => khString(l))
    .join("\n");
}

const injectionKinds: Record<string, string> = {
  "SQL injection": "ការបញ្ចូលកូដ SQL",
  "LDAP / XPath injection": "ការបញ្ចូលកូដ LDAP / XPath",
  "Cross-site scripting": "ការបញ្ចូលស្គ្រីបឆ្លងគេហទំព័រ",
  "CRLF / header injection": "ការបញ្ចូល CRLF ឬបឋមកថា",
  "Template injection": "ការបញ្ចូលកូដក្នុងពុម្ព",
  "Command injection": "ការបញ្ចូលពាក្យបញ្ជា",
};

function deep(v: unknown, key: string): unknown {
  if (typeof v === "string") {
    if ((key === "kind" || key === "kinds") && Object.hasOwn(injectionKinds, v)) return injectionKinds[v];
    const id = IDS[v];
    if (
      id &&
      (key === "check" || key === "code" || key === "issue" || key === "reason" || key === "id" || key === "type" || key === "kind")
    )
      return id;
    if (WORD_KEYS.has(key) && WORDS[v]) return WORDS[v];
    return khString(v);
  }
  if (Array.isArray(v)) return v.map((x) => deep(x, key));
  if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype)
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, deep(x, k)]));
  return v;
}

/** Khmer page: translates the known texts of a structured result; keys, numbers, user data and unknown strings are kept. */
export function localizeUrlResult<T>(r: T): T {
  if (r instanceof TextOut) return new TextOut(khText(r.text), r.filename, r.mime, r.meta, r.batchItems) as unknown as T;
  if (r instanceof FileOut) return r;
  return deep(r, "") as T;
}

export const expectedLabel = () =>
  typeof document !== "undefined" && document.documentElement.lang === "km" ? "លទ្ធផលរំពឹងទុក៖" : "Expected output:";
