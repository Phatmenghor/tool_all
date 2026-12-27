/* Reference pages, part 3: applied topics and the standards themselves. */
import { sec, type RefDef } from "../core/c-learn";

export const REFS_C: Record<string, RefDef> = {
  "utm-parameter-reference": {
    en: "UTM Parameter Reference",
    kh: "ឯកសារយោង UTM Parameter",
    ov: [
      "UTM parameters are query parameters that tell analytics where a visit came from: utm_source, utm_medium, utm_campaign, utm_term and utm_content.",
      "UTM parameter គឺជាប៉ារ៉ាម៉ែត្រ query ដែលប្រាប់ analytics ថាការចូលមើលមកពីណា៖ utm_source utm_medium utm_campaign utm_term និង utm_content។",
    ],
    use: [
      "Use it to name campaign links consistently and to know what each parameter means.",
      "ប្រើដើម្បីដាក់ឈ្មោះតំណយុទ្ធនាការឲ្យស្របគ្នា និងដឹងអត្ថន័យនៃប៉ារ៉ាម៉ែត្រនីមួយៗ។",
    ],
    limit: [
      "Names are case-sensitive in Google Analytics reports. UTM parameters on internal links overwrite the real source, so use them on inbound links only.",
      "ឈ្មោះប្រកាន់អក្សរធំតូចក្នុងរបាយការណ៍ Google Analytics។ UTM parameter លើតំណខាងក្នុងសរសេរជាន់ប្រភពពិត ដូច្នេះប្រើលើតំណចូលតែប៉ុណ្ណោះ។",
    ],
    secs: [
      sec(
        "The five parameters",
        "ប៉ារ៉ាម៉ែត្រទាំងប្រាំ",
        "utm_source (newsletter, google), utm_medium (email, cpc), utm_campaign (spring_sale) are the core three. utm_term is the paid keyword and utm_content tells links or ads apart.",
        "utm_source (newsletter google) utm_medium (email cpc) utm_campaign (spring_sale) ជាបីស្នូល។ utm_term គឺពាក្យគន្លឹះបង់ប្រាក់ ហើយ utm_content ញែកតំណ ឬការផ្សាយពាណិជ្ជកម្ម។",
      ),
      sec(
        "Naming rules",
        "ច្បាប់ដាក់ឈ្មោះ",
        "Use lower case, underscores instead of spaces, and a fixed list of values; Email and email are different rows in a report.",
        "ប្រើអក្សរតូច underscore ជំនួសចន្លោះ និងបញ្ជីតម្លៃថេរ៖ Email និង email ជាជួរផ្សេងគ្នាក្នុងរបាយការណ៍។",
      ),
      sec(
        "Privacy and SEO",
        "ឯកជនភាព និង SEO",
        "Do not put names or email addresses in UTM values: URLs are logged and shared. Point rel=canonical to the URL without the parameters.",
        "កុំដាក់ឈ្មោះ ឬអាសយដ្ឋានអ៊ីមែលក្នុងតម្លៃ UTM៖ URL ត្រូវបានកត់ត្រា និងចែករំលែក។ ចង្អុល rel=canonical ទៅ URL ដែលគ្មានប៉ារ៉ាម៉ែត្រ។",
      ),
    ],
    ex: {
      code: "https://example.com/sale?utm_source=newsletter&utm_medium=email&utm_campaign=spring_sale",
      note: ["Source, medium and campaign form the usual three-level report.", "ប្រភព medium និងយុទ្ធនាការបង្កើតរបាយការណ៍បីកម្រិតធម្មតា។"],
    },
    refs: ["ga-utm", "rfc3986"],
    related: ["url-query-parameter-reference", "url-canonicalization-reference", "url-seo-best-practices"],
    kw: "privacy",
  },
  "url-shortening-reference": {
    en: "URL Shortening Reference",
    kh: "ឯកសារយោង URL Shortening",
    ov: [
      "A short URL is a small address that redirects to a longer one. The service stores a code, such as /s/aB3xY9, and answers with a redirect.",
      "URL ខ្លីគឺជាអាសយដ្ឋានតូចដែល redirect ទៅអាសយដ្ឋានវែងជាង។ សេវាផ្ទុកកូដ ដូចជា /s/aB3xY9 ហើយឆ្លើយដោយ redirect។",
    ],
    use: [
      "Use it to design or review a shortener: codes, redirect status, expiry, passwords and abuse controls.",
      "ប្រើដើម្បីរចនា ឬពិនិត្យ shortener៖ កូដ ស្ថានភាព redirect ការផុតកំណត់ ពាក្យសម្ងាត់ និងការគ្រប់គ្រងការរំលោភ។",
    ],
    limit: [
      "A short link hides its destination; expand unknown links before opening them. Services can disappear and break every link.",
      "តំណខ្លីលាក់គោលដៅ៖ ពង្រីកតំណមិនស្គាល់មុនបើក។ សេវាអាចបាត់ ហើយធ្វើឲ្យតំណទាំងអស់ខូច។",
    ],
    secs: [
      sec(
        "Codes",
        "កូដ",
        "A code of 6 characters from 62 symbols gives about 56 billion values. Random codes are not guessable; sequential ones leak how many links exist.",
        "កូដ ៦ តួពី ៦២ និមិត្តសញ្ញា ផ្តល់តម្លៃប្រហែល ៥៦ ពាន់លាន។ កូដចៃដន្យមិនអាចទាយបាន៖ កូដតាមលំដាប់បង្ហាញចំនួនតំណ។",
      ),
      sec(
        "Redirect status",
        "ស្ថានភាព redirect",
        "302 or 307 keeps every click going through the service so it can count and expire; 301 or 308 may be cached by browsers and skip the service.",
        "302 ឬ 307 ធ្វើឲ្យគ្រប់ការចុចឆ្លងកាត់សេវា ដើម្បីរាប់ និងផុតកំណត់បាន៖ 301 ឬ 308 អាចត្រូវបាន cache ដោយ browser ហើយរំលងសេវា។",
      ),
      sec(
        "Abuse and safety",
        "ការរំលោភ និងសុវត្ថិភាព",
        "Reject non-http schemes, credentials in the URL, private addresses (SSRF) and loops back to the service itself. Send Referrer-Policy: no-referrer so the short code is not leaked.",
        "បដិសេធ scheme មិនមែន http ព័ត៌មានចូលប្រើក្នុង URL អាសយដ្ឋានឯកជន (SSRF) និង loop ត្រឡប់មកសេវាខ្លួនឯង។ ផ្ញើ Referrer-Policy: no-referrer ដើម្បីកុំឲ្យកូដខ្លីលេចធ្លាយ។",
      ),
      sec(
        "Link previews",
        "ការមើលតំណជាមុន",
        "Chat apps and security scanners fetch short links in advance and can count as clicks.",
        "កម្មវិធីជជែក និងឧបករណ៍ស្កែនសុវត្ថិភាពទាញតំណខ្លីជាមុន ហើយអាចរាប់ជាការចុច។",
      ),
    ],
    ex: {
      code: "GET /s/aB3xY9 -> 302 Location: https://example.com/a/very/long/path?with=params\nCache-Control: no-store\nReferrer-Policy: no-referrer",
      note: ["no-store keeps every visit visible to the service.", "no-store ធ្វើឲ្យគ្រប់ការចូលមើលអាចមើលឃើញដោយសេវា។"],
    },
    refs: ["rfc9110", "owasp-ssrf", "owasp-redirects"],
    related: ["url-redirect-reference", "url-security-reference", "url-shortener"],
    kw: "codes",
  },
  "signed-url-reference": {
    en: "Signed URL Reference",
    kh: "ឯកសារយោង Signed URL",
    ov: [
      "A signed URL carries a signature, computed with a secret, that proves the link was issued by the owner and has not been changed, usually for a limited time.",
      "Signed URL មាន signature ដែលគណនាដោយអាថ៌កំបាំង ដែលបញ្ជាក់ថាតំណត្រូវបានចេញដោយម្ចាស់ និងមិនត្រូវបានផ្លាស់ប្តូរ ជាធម្មតាសម្រាប់រយៈពេលកំណត់។",
    ],
    use: [
      "Use it to share a private file or a time-limited action without a login: S3 and CloudFront links, download links, unsubscribe links.",
      "ប្រើដើម្បីចែករំលែក file ឯកជន ឬសកម្មភាពមានកំណត់ពេលដោយគ្មានការ login៖ តំណ S3 និង CloudFront តំណទាញយក តំណឈប់ជាវ។",
    ],
    limit: [
      "Anyone who has the URL can use it until it expires, and it can be copied. The signature protects integrity, not secrecy.",
      "អ្នកណាមាន URL អាចប្រើវារហូតដល់ផុតកំណត់ ហើយវាអាចត្រូវបានចម្លង។ signature ការពារភាពត្រឹមត្រូវ មិនមែនភាពសម្ងាត់ទេ។",
    ],
    secs: [
      sec(
        "What is signed",
        "អ្វីដែលត្រូវបានចុះហត្ថលេខា",
        "A canonical string of the method, host, path, sorted query and expiry is signed with HMAC (for example HMAC-SHA256). Anything not in that string can be changed without breaking the signature.",
        "ខ្សែ canonical នៃ method host path query ដែលតម្រៀប និងពេលផុតកំណត់ត្រូវបានចុះហត្ថលេខាដោយ HMAC (ឧទាហរណ៍ HMAC-SHA256)។ អ្វីៗមិនមាននៅក្នុងខ្សែនោះអាចផ្លាស់ប្តូរដោយមិនបំបែក signature។",
      ),
      sec(
        "AWS S3 example",
        "ឧទាហរណ៍ AWS S3",
        "SigV4 query parameters: X-Amz-Algorithm, X-Amz-Credential, X-Amz-Date, X-Amz-Expires (1 to 604800 seconds), X-Amz-SignedHeaders and X-Amz-Signature.",
        "ប៉ារ៉ាម៉ែត្រ query SigV4៖ X-Amz-Algorithm X-Amz-Credential X-Amz-Date X-Amz-Expires (១ ដល់ ៦០៤៨០០ វិនាទី) X-Amz-SignedHeaders និង X-Amz-Signature។",
      ),
      sec(
        "Good practice",
        "ការអនុវត្តល្អ",
        "Short expiry, compare signatures in constant time, never log the full URL, rotate the key, and bind the signature to the user or IP when you can.",
        "ផុតកំណត់ខ្លី ប្រៀបធៀប signature ក្នុងពេលថេរ កុំ log URL ពេញ ប្តូរ key ហើយចងភ្ជាប់ signature ទៅអ្នកប្រើ ឬ IP ពេលអាចធ្វើបាន។",
      ),
    ],
    ex: {
      code: "https://bucket.s3.amazonaws.com/file.pdf?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=300&X-Amz-Signature=...",
      note: [
        "Changing the expiry or the path without the key invalidates the signature.",
        "ការផ្លាស់ប្តូរពេលផុតកំណត់ ឬ path ដោយគ្មាន key ធ្វើឲ្យ signature មិនត្រឹមត្រូវ។",
      ],
    },
    refs: ["aws-sigv4", "aws-presigned", "rfc3986"],
    related: ["s3-presigned-url-generator", "url-security-reference", "deep-link-reference"],
    kw: "practice",
  },
  "deep-link-reference": {
    en: "Deep Link Reference",
    kh: "ឯកសារយោង Deep Link",
    ov: [
      "A deep link opens a specific screen of a mobile app (or a page of a site) instead of its start. Universal Links (iOS) and App Links (Android) use ordinary https URLs.",
      "Deep link បើកអេក្រង់ជាក់លាក់នៃកម្មវិធីទូរស័ព្ទ (ឬទំព័រនៃគេហទំព័រ) ជំនួសការចាប់ផ្តើម។ Universal Links (iOS) និង App Links (Android) ប្រើ URL https ធម្មតា។",
    ],
    use: [
      "Use it to choose between custom schemes, Universal Links and App Links and to set up the verification files.",
      "ប្រើដើម្បីជ្រើសរវាង custom scheme, Universal Links និង App Links និងរៀបចំ file ផ្ទៀងផ្ទាត់។",
    ],
    limit: [
      "Verification files must be served over https without redirects. Custom schemes (myapp://) can be claimed by any app and are not verified.",
      "file ផ្ទៀងផ្ទាត់ត្រូវផ្តល់តាម https ដោយគ្មាន redirect។ custom scheme (myapp://) អាចត្រូវបានទាមទារដោយកម្មវិធីណាក៏បាន ហើយមិនត្រូវបានផ្ទៀងផ្ទាត់។",
    ],
    secs: [
      sec(
        "iOS Universal Links",
        "iOS Universal Links",
        "Host /.well-known/apple-app-site-association (JSON, no extension, content type application/json) and add the Associated Domains entitlement applinks:example.com.",
        "ផ្តល់ /.well-known/apple-app-site-association (JSON គ្មានកន្ទុយ content type application/json) ហើយបន្ថែម entitlement Associated Domains applinks:example.com។",
      ),
      sec(
        "Android App Links",
        "Android App Links",
        'Host /.well-known/assetlinks.json with the package name and the SHA-256 certificate fingerprint, and mark the intent filter with android:autoVerify="true".',
        'ផ្តល់ /.well-known/assetlinks.json ជាមួយឈ្មោះ package និង fingerprint SHA-256 នៃ certificate ហើយសម្គាល់ intent filter ដោយ android:autoVerify="true"។',
      ),
      sec(
        "Fallback",
        "ជម្រើសបម្រុង",
        "If the app is not installed the https URL opens in the browser, so always have a web page for the same path.",
        "បើកម្មវិធីមិនបានដំឡើង URL https បើកក្នុង browser ដូច្នេះត្រូវមានទំព័រវ៉ិបសម្រាប់ path ដូចគ្នា។",
      ),
    ],
    ex: {
      code: 'https://example.com/.well-known/apple-app-site-association\n{ "applinks": { "details": [ { "appIDs": ["TEAMID.com.example.app"], "components": [ { "/": "/products/*" } ] } ] } }',
      note: ["Links to /products/* open the app when it is installed.", "តំណទៅ /products/* បើកកម្មវិធីពេលវាបានដំឡើង។"],
    },
    refs: ["apple-universal-links", "android-app-links"],
    related: ["url-scheme-reference", "signed-url-reference", "url-protocol-reference"],
    kw: "fallback",
  },
  "jdbc-connection-url-reference": {
    en: "JDBC Connection URL Reference",
    kh: "ឯកសារយោង JDBC Connection URL",
    ov: [
      "A JDBC URL names the driver and the database: jdbc:<subprotocol>:<driver-specific part>. Each driver has its own syntax.",
      "JDBC URL ដាក់ឈ្មោះ driver និងមូលដ្ឋានទិន្នន័យ៖ jdbc:<subprotocol>:<ផ្នែកជាក់លាក់នៃ driver>។ driver នីមួយៗមានវាក្យសម្ព័ន្ធផ្ទាល់ខ្លួន។",
    ],
    use: [
      "Use it to write the URL for PostgreSQL, MySQL, MariaDB, Oracle and SQL Server correctly.",
      "ប្រើដើម្បីសរសេរ URL ឲ្យត្រឹមត្រូវសម្រាប់ PostgreSQL MySQL MariaDB Oracle និង SQL Server។",
    ],
    limit: [
      "A JDBC URL is not an RFC 3986 URI: SQL Server uses semicolon properties and Oracle uses its own descriptor. Keep passwords out of the URL; pass them as properties.",
      "JDBC URL មិនមែនជា URI តាម RFC 3986 ទេ៖ SQL Server ប្រើ property ដែលបំបែកដោយ semicolon ហើយ Oracle ប្រើ descriptor ផ្ទាល់ខ្លួន។ កុំដាក់ពាក្យសម្ងាត់ក្នុង URL៖ បញ្ជូនវាជា property។",
    ],
    secs: [
      sec(
        "Common forms",
        "ទម្រង់ទូទៅ",
        "See the table. PostgreSQL, MySQL and MariaDB use //host:port/database?options. SQL Server uses ;key=value properties. Oracle uses @//host:port/service.",
        "មើលតារាង។ PostgreSQL MySQL និង MariaDB ប្រើ //host:port/database?options។ SQL Server ប្រើ property ;key=value។ Oracle ប្រើ @//host:port/service។",
      ),
      sec(
        "Credentials",
        "ព័ត៌មានចូលប្រើ",
        "Prefer setting user and password as separate connection properties. A password inside the URL must be percent-encoded for PostgreSQL and MySQL and ends up in logs and stack traces.",
        "ពេញចិត្តកំណត់ user និង password ជា property តភ្ជាប់ដាច់ដោយឡែក។ ពាក្យសម្ងាត់ក្នុង URL ត្រូវ percent-encode សម្រាប់ PostgreSQL និង MySQL ហើយទៅដល់ log និង stack trace។",
      ),
      sec(
        "TLS",
        "TLS",
        "Turn on certificate verification: sslmode=verify-full (PostgreSQL), sslMode=VERIFY_IDENTITY (MySQL), encrypt=true;trustServerCertificate=false (SQL Server).",
        "បើកការផ្ទៀងផ្ទាត់ certificate៖ sslmode=verify-full (PostgreSQL) sslMode=VERIFY_IDENTITY (MySQL) encrypt=true;trustServerCertificate=false (SQL Server)។",
      ),
    ],
    ex: {
      code: "jdbc:postgresql://db.example.com:5432/shop?sslmode=verify-full\njdbc:mysql://db.example.com:3306/shop?sslMode=VERIFY_IDENTITY\njdbc:sqlserver://db.example.com:1433;databaseName=shop;encrypt=true\njdbc:oracle:thin:@//db.example.com:1521/SHOPPDB",
      note: ["Four databases, four syntaxes.", "មូលដ្ឋានទិន្នន័យបួន វាក្យសម្ព័ន្ធបួន។"],
    },
    table: {
      title: ["Default ports", "port លំនាំដើម"],
      head: [
        ["Database", "មូលដ្ឋានទិន្នន័យ"],
        ["Prefix", "បុព្វបទ"],
        ["Port", "Port"],
      ],
      rows: [
        ["PostgreSQL", "jdbc:postgresql://", "5432"],
        ["MySQL", "jdbc:mysql://", "3306"],
        ["MariaDB", "jdbc:mariadb://", "3306"],
        ["SQL Server", "jdbc:sqlserver://", "1433"],
        ["Oracle", "jdbc:oracle:thin:@//", "1521"],
      ],
    },
    refs: ["rfc3986"],
    related: ["jdbc-url-builder", "postgresql-connection-url-builder", "url-security-reference"],
    kw: "tls",
  },
  "url-security-reference": {
    en: "URL Security Reference",
    kh: "ឯកសារយោងសុវត្ថិភាព URL",
    ov: [
      "The main risks that come from URLs: open redirects, SSRF, dangerous schemes, look-alike hosts, credentials in URLs and leaking data in queries.",
      "ហានិភ័យចម្បងដែលមកពី URL៖ open redirect, SSRF, scheme គ្រោះថ្នាក់, host ស្រដៀងគ្នា, ព័ត៌មានចូលប្រើក្នុង URL និងការលេចធ្លាយទិន្នន័យក្នុង query។",
    ],
    use: [
      "Use it as a checklist when you accept, store, fetch or redirect to a URL given by a user.",
      "ប្រើជាបញ្ជីត្រួតពិនិត្យពេលអ្នកទទួល រក្សាទុក ទាញ ឬ redirect ទៅ URL ដែលអ្នកប្រើផ្តល់។",
    ],
    limit: [
      "A checklist, not a guarantee. Always parse with a real URL parser and check the parsed fields, never the text.",
      "បញ្ជីត្រួតពិនិត្យ មិនមែនការធានាទេ។ ត្រូវវិភាគជាមួយ URL parser ពិតជានិច្ច ហើយពិនិត្យ field ដែលបានវិភាគ មិនមែនអត្ថបទទេ។",
    ],
    secs: [
      sec(
        "Open redirect",
        "Open redirect",
        "Redirect only to paths of your own site or to an allow-list of hosts. Reject //evil.test, /\\evil.test, and URLs with a scheme you did not expect.",
        "redirect ទៅតែ path នៃគេហទំព័រខ្លួន ឬបញ្ជីអនុញ្ញាត host ប៉ុណ្ណោះ។ បដិសេធ //evil.test, /\\evil.test និង URL ដែលមាន scheme មិនរំពឹងទុក។",
      ),
      sec(
        "SSRF",
        "SSRF",
        "When the server fetches a URL, resolve the name, check every address against private, loopback and link-local ranges (RFC 1918, 169.254.0.0/16, ::1), connect to the checked address and re-check after each redirect.",
        "ពេលម៉ាស៊ីនបម្រើទាញ URL ត្រូវ resolve ឈ្មោះ ពិនិត្យគ្រប់អាសយដ្ឋានធៀបនឹងជួរឯកជន loopback និង link-local (RFC 1918, 169.254.0.0/16, ::1) តភ្ជាប់ទៅអាសយដ្ឋានដែលបានពិនិត្យ ហើយពិនិត្យម្តងទៀតបន្ទាប់ពី redirect នីមួយៗ។",
      ),
      sec(
        "Schemes and parsing differences",
        "Scheme និងភាពខុសគ្នានៃការវិភាគ",
        "Allow-list http and https. Two parsers can read the same text differently (backslashes, @, encoded dots), which is how filters are bypassed.",
        "អនុញ្ញាតតែ http និង https។ parser ពីរអាចអានអត្ថបទតែមួយខុសគ្នា (backslash @ ចុចដែល encode) ដែលជារបៀបរំលងតម្រង។",
      ),
      sec(
        "Look-alikes and secrets",
        "ស្រដៀងគ្នា និងអាថ៌កំបាំង",
        "IDN homographs and https://example.com@evil.test/ imitate trusted hosts. Never put tokens in URLs and send Referrer-Policy to limit leaks.",
        "IDN homograph និង https://example.com@evil.test/ ធ្វើត្រាប់តាម host ដែលទុកចិត្ត។ កុំដាក់ token ក្នុង URL ហើយផ្ញើ Referrer-Policy ដើម្បីកម្រិតការលេចធ្លាយ។",
      ),
    ],
    ex: {
      code: "new URL('https://example.com@evil.test/').hostname -> 'evil.test'\nnew URL('http://2130706433/').hostname          -> '127.0.0.1'",
      note: [
        "An allow-list on the parsed hostname stops both; a substring check on the text stops neither.",
        "បញ្ជីអនុញ្ញាតលើ hostname ដែលបានវិភាគបញ្ឈប់ទាំងពីរ៖ ការពិនិត្យ substring លើអត្ថបទមិនបញ្ឈប់ទាំងពីរទេ។",
      ],
    },
    refs: ["owasp-ssrf", "owasp-redirects", "rfc1918", "rfc6890", "unicode-uts39"],
    related: ["url-scheme-reference", "url-hostname-reference", "url-shortening-reference"],
    kw: "ssrf",
    check: () =>
      new URL("https://example.com@evil.test/").hostname === "evil.test" && new URL("http://2130706433/").hostname === "127.0.0.1",
  },
  "url-seo-best-practices": {
    en: "URL SEO Best Practices",
    kh: "ការអនុវត្តល្អបំផុត URL SEO",
    ov: [
      "Practical rules for URLs that search engines and people understand: short, readable, stable, lower case and with one version per page.",
      "ច្បាប់ជាក់ស្តែងសម្រាប់ URL ដែលម៉ាស៊ីនស្វែងរក និងមនុស្សយល់៖ ខ្លី អាចអានបាន ស្ថិតស្ថេរ អក្សរតូច និងមានកំណែតែមួយក្នុងមួយទំព័រ។",
    ],
    use: ["Use it before you design a site structure or migrate URLs.", "ប្រើមុនរចនារចនាសម្ព័ន្ធគេហទំព័រ ឬផ្លាស់ប្តូរ URL។"],
    limit: [
      "Search engines do not publish a ranking weight for URL words; these are recommendations from their documentation and experience, not rules.",
      "ម៉ាស៊ីនស្វែងរកមិនបោះពុម្ពទម្ងន់ចំណាត់ថ្នាក់សម្រាប់ពាក្យក្នុង URL ទេ៖ ទាំងនេះជាអនុសាសន៍ពីឯកសារ និងបទពិសោធន៍របស់ពួកគេ មិនមែនច្បាប់ទេ។",
    ],
    secs: [
      sec(
        "Structure",
        "រចនាសម្ព័ន្ធ",
        "Use descriptive words separated by hyphens, not underscores. Keep the path shallow and avoid session ids and needless parameters. Use lower case only.",
        "ប្រើពាក្យពិពណ៌នាដែលបំបែកដោយ hyphen មិនមែន underscore ទេ។ រក្សា path ឲ្យរាក់ ហើយចៀសវាង session id និងប៉ារ៉ាម៉ែត្រមិនចាំបាច់។ ប្រើអក្សរតូចតែប៉ុណ្ណោះ។",
      ),
      sec(
        "Stability",
        "ស្ថិរភាព",
        "Change a URL only for a good reason. When you do, 301 redirect the old one to the new one and update internal links and the sitemap.",
        "ផ្លាស់ប្តូរ URL ដោយមានហេតុផលល្អតែប៉ុណ្ណោះ។ ពេលធ្វើ 301 redirect URL ចាស់ទៅថ្មី ហើយធ្វើបច្ចុប្បន្នភាពតំណខាងក្នុង និង sitemap។",
      ),
      sec(
        "Non-English words",
        "ពាក្យមិនមែនអង់គ្លេស",
        "Unicode characters work in URLs and are shown readable in browsers, but are copied as percent-encoded text. For Khmer pages many sites keep an ASCII slug and the Khmer title in the page.",
        "តួអក្សរ Unicode ដំណើរការក្នុង URL ហើយបង្ហាញអាចអានបានក្នុង browser ប៉ុន្តែត្រូវបានចម្លងជាអត្ថបទ percent-encode។ សម្រាប់ទំព័រខ្មែរ គេហទំព័រជាច្រើនរក្សា slug ASCII និងចំណងជើងខ្មែរក្នុងទំព័រ។",
      ),
      sec(
        "Languages and parameters",
        "ភាសា និងប៉ារ៉ាម៉ែត្រ",
        "Give each language its own URL (/km/…) and link them with hreflang. Do not rely on cookies or Accept-Language alone.",
        "ផ្តល់ URL ផ្ទាល់ខ្លួនដល់ភាសានីមួយៗ (/km/…) ហើយភ្ជាប់វាដោយ hreflang។ កុំពឹងលើ cookie ឬ Accept-Language តែឯង។",
      ),
    ],
    ex: {
      code: "good: https://example.com/guides/url-encoding\nweak: https://example.com/index.php?id=4821&cat=7&sessionid=A9F3",
      note: ["The first one can be read, remembered and typed.", "ទីមួយអាចអាន ចងចាំ និងវាយបាន។"],
    },
    refs: ["google-url-structure", "google-canonical", "google-hreflang", "google-sitemaps"],
    related: ["url-canonicalization-reference", "url-redirect-reference", "utm-parameter-reference"],
    kw: "stability",
  },
  "url-development-best-practices": {
    en: "URL Development Best Practices",
    kh: "ការអនុវត្តល្អបំផុតក្នុងការអភិវឌ្ឍ URL",
    ov: ["Rules for developers who build, parse and store URLs in code.", "ច្បាប់សម្រាប់អ្នកអភិវឌ្ឍន៍ដែលបង្កើត វិភាគ និងរក្សាទុក URL ក្នុងកូដ។"],
    use: ["Use it as a code review checklist.", "ប្រើជាបញ្ជីត្រួតពិនិត្យក្នុងការពិនិត្យកូដ។"],
    limit: ["General advice; details depend on the language and framework.", "ដំបូន្មានទូទៅ៖ ព័ត៌មានលម្អិតអាស្រ័យលើភាសា និង framework។"],
    secs: [
      sec(
        "Never concatenate",
        "កុំភ្ជាប់ខ្សែអក្សរ",
        "Build URLs with a URL class or builder and encode each value for its component. String concatenation is the main cause of broken and injectable links.",
        "បង្កើត URL ដោយ class ឬ builder របស់ URL ហើយ encode តម្លៃនីមួយៗសម្រាប់ component របស់វា។ ការភ្ជាប់ខ្សែអក្សរជាមូលហេតុចម្បងនៃតំណខូច និង injection។",
      ),
      sec(
        "Parse, do not regex",
        "វិភាគ កុំប្រើ regex",
        "Use the platform parser and read fields from it. A regular expression for a whole URL is either wrong or unreadable; use one only to pre-filter.",
        "ប្រើ parser របស់ platform ហើយអាន field ពីវា។ regular expression សម្រាប់ URL ទាំងមូលខុស ឬមិនអាចអានបាន៖ ប្រើវាតែសម្រាប់ចម្រោះជាមុន។",
      ),
      sec(
        "Store the pieces",
        "រក្សាទុកជាផ្នែក",
        "Store a canonical form and keep secrets out of it. Treat URLs as untrusted input and validate the scheme and host.",
        "រក្សាទុកទម្រង់ canonical ហើយទុកអាថ៌កំបាំងចេញពីវា។ ចាត់ទុក URL ជា input មិនទុកចិត្ត ហើយផ្ទៀងផ្ទាត់ scheme និង host។",
      ),
      sec(
        "Test the awkward cases",
        "សាកល្បងករណីពិបាក",
        "Spaces, plus signs, non-ASCII, empty values, repeated names, trailing slashes, ports, IPv6 hosts and very long URLs.",
        "ចន្លោះ សញ្ញាបូក មិនមែន ASCII តម្លៃទទេ ឈ្មោះដដែលៗ slash ចុង port host IPv6 និង URL វែងខ្លាំង។",
      ),
    ],
    ex: {
      code: "bad : \"https://api.test/search?q=\" + userInput\ngood: const u = new URL('https://api.test/search'); u.searchParams.set('q', userInput);",
      note: [
        "searchParams encodes the value; concatenation lets & or # change the URL.",
        "searchParams encode តម្លៃ៖ ការភ្ជាប់ខ្សែអក្សរអនុញ្ញាតឲ្យ & ឬ # ផ្លាស់ប្តូរ URL។",
      ],
    },
    refs: ["whatwg-url", "mdn-url", "mdn-urlsearchparams", "rfc3986"],
    related: ["url-security-reference", "percent-encoding-reference", "url-validation-code-generator"],
    kw: "regex",
    check: () => {
      const u = new URL("https://api.test/search");
      u.searchParams.set("q", "a&b#c");
      return u.href === "https://api.test/search?q=a%26b%23c";
    },
  },
  "rfc-3986-reference": {
    en: "RFC 3986 Reference",
    kh: "ឯកសារយោង RFC 3986",
    ov: [
      "RFC 3986 (2005) defines the generic URI syntax, the parts of a URI, the allowed characters, reference resolution and normalization.",
      "RFC 3986 (២០០៥) កំណត់វាក្យសម្ព័ន្ធ URI ទូទៅ ផ្នែកនៃ URI តួអក្សរដែលអនុញ្ញាត ការដោះស្រាយ reference និង normalization។",
    ],
    use: [
      "Use it as a map of the sections of the RFC and the ABNF rules you meet most.",
      "ប្រើជាផែនទីនៃផ្នែករបស់ RFC និងច្បាប់ ABNF ដែលអ្នកជួបញឹកញាប់បំផុត។",
    ],
    limit: [
      "A map, not the text. It replaces RFC 3986 STD 66 and obsoletes RFC 1738 and 2396; browsers follow the WHATWG URL Standard where it differs.",
      "ផែនទី មិនមែនអត្ថបទទេ។ វាជំនួស STD 66 RFC 3986 និងលុបចោល RFC 1738 និង 2396៖ browser តាមស្តង់ដារ WHATWG URL កន្លែងដែលខុស។",
    ],
    secs: [
      sec(
        "Sections",
        "ផ្នែក",
        "2 Characters (percent-encoding, reserved and unreserved), 3 Syntax components, 4 Usage (relative references), 5 Reference resolution, 6 Normalization and comparison, 7 Security considerations.",
        "2 តួអក្សរ (percent-encoding reserved និង unreserved), 3 component វាក្យសម្ព័ន្ធ, 4 ការប្រើ (relative reference), 5 ការដោះស្រាយ reference, 6 Normalization និងការប្រៀបធៀប, 7 ការពិចារណាសុវត្ថិភាព។",
      ),
      sec(
        "Key ABNF",
        "ABNF សំខាន់",
        'URI = scheme ":" hier-part [ "?" query ] [ "#" fragment ]; authority = [ userinfo "@" ] host [ ":" port ]; unreserved = ALPHA / DIGIT / "-" / "." / "_" / "~".',
        'URI = scheme ":" hier-part [ "?" query ] [ "#" fragment ]; authority = [ userinfo "@" ] host [ ":" port ]; unreserved = ALPHA / DIGIT / "-" / "." / "_" / "~"។',
      ),
      sec(
        "Official regular expression",
        "Regular expression ផ្លូវការ",
        "Appendix B gives ^(([^:/?#]+):)?(//([^/?#]*))?([^?#]*)(\\?([^#]*))?(#(.*))? to split a well-formed URI into five parts; it does not validate.",
        "ឧបសម្ព័ន្ធ B ផ្តល់ ^(([^:/?#]+):)?(//([^/?#]*))?([^?#]*)(\\?([^#]*))?(#(.*))? ដើម្បីបំបែក URI ត្រឹមត្រូវជាប្រាំផ្នែក៖ វាមិនផ្ទៀងផ្ទាត់ទេ។",
      ),
    ],
    ex: {
      code: "'https://a.test:8/p?q#f'.match(/^(([^:/?#]+):)?(\\/\\/([^/?#]*))?([^?#]*)(\\?([^#]*))?(#(.*))?/)\n -> scheme 'https', authority 'a.test:8', path '/p', query 'q', fragment 'f'",
      note: ["Groups 2, 4, 5, 7 and 9 hold the five parts.", "ក្រុម 2, 4, 5, 7 និង 9 ផ្ទុកប្រាំផ្នែក។"],
    },
    refs: ["rfc3986", "rfc3987", "whatwg-url"],
    related: ["rfc-3987-reference", "rfc-6570-reference", "whatwg-url-standard-reference"],
    kw: "abnf",
    check: () => {
      const m = /^(([^:/?#]+):)?(\/\/([^/?#]*))?([^?#]*)(\?([^#]*))?(#(.*))?/.exec("https://a.test:8/p?q#f");
      return !!m && m[2] === "https" && m[4] === "a.test:8" && m[5] === "/p" && m[7] === "q" && m[9] === "f";
    },
  },
  "rfc-3987-reference": {
    en: "RFC 3987 Reference",
    kh: "ឯកសារយោង RFC 3987",
    ov: [
      "RFC 3987 (2005) defines IRIs, Internationalized Resource Identifiers, which allow Unicode characters, and the way to map an IRI to a URI.",
      "RFC 3987 (២០០៥) កំណត់ IRI ឬ Internationalized Resource Identifier ដែលអនុញ្ញាតតួ Unicode និងវិធីបម្លែង IRI ទៅ URI។",
    ],
    use: [
      "Use it to understand how a URL with Khmer or accented characters is turned into the ASCII URL sent on the wire.",
      "ប្រើដើម្បីយល់ពីរបៀបដែល URL ដែលមានតួខ្មែរ ឬមានសញ្ញាបញ្ចេញសម្លេង ត្រូវបានបម្លែងជា URL ASCII ដែលផ្ញើលើខ្សែ។",
    ],
    limit: [
      "Browsers implement the WHATWG algorithm, which is close to but not identical with RFC 3987.",
      "Browser អនុវត្តក្បួនដោះស្រាយ WHATWG ដែលជិត ប៉ុន្តែមិនដូចគ្នាទាំងស្រុងជាមួយ RFC 3987។",
    ],
    secs: [
      sec(
        "IRI to URI",
        "IRI ទៅ URI",
        "Convert the host with IDNA (Punycode) and every other non-ASCII character to its UTF-8 bytes written as %XX (section 3.1).",
        "បម្លែង host ដោយ IDNA (Punycode) និងគ្រប់តួមិនមែន ASCII ផ្សេងទៀតទៅ byte UTF-8 របស់វាដែលសរសេរជា %XX (ផ្នែក 3.1)។",
      ),
      sec(
        "URI to IRI",
        "URI ទៅ IRI",
        "The reverse is only safe for percent-encoded UTF-8 of allowed characters; do not decode characters that are reserved, control or bidirectional controls.",
        "ដំណើរបញ្ច្រាសសុវត្ថិភាពតែសម្រាប់ UTF-8 ដែល percent-encode នៃតួអក្សរដែលអនុញ្ញាត៖ កុំបកតួ reserved តួត្រួតពិនិត្យ ឬតួត្រួតពិនិត្យទិសដៅ។",
      ),
      sec(
        "Bidirectional text",
        "អត្ថបទ bidirectional",
        "IRIs with right-to-left text have extra rules (section 4.2) so that the display order matches the logical order.",
        "IRI ដែលមានអត្ថបទពីស្តាំទៅឆ្វេងមានច្បាប់បន្ថែម (ផ្នែក 4.2) ដើម្បីឲ្យលំដាប់បង្ហាញត្រូវនឹងលំដាប់តក្កវិជ្ជា។",
      ),
    ],
    ex: {
      code: "https://ខ្មែរ.example/ផ្លូវ?q=ក\n -> https://xn--... .example/%E1%9E%95%E1%9F%92%E1%9E%9B%E1%9E%BC%E1%9E%9C?q=%E1%9E%80",
      note: [
        "The path and the query use UTF-8 percent-encoding, the host uses Punycode.",
        "path និង query ប្រើ UTF-8 percent-encoding ហើយ host ប្រើ Punycode។",
      ],
    },
    refs: ["rfc3987", "rfc3986", "rfc3492", "rfc5890"],
    related: ["internationalized-domain-name-reference", "punycode-reference", "rfc-3986-reference"],
    kw: "bidirectional",
    check: () =>
      new URL("https://example.com/ផ្លូវ?q=ក").href === "https://example.com/%E1%9E%95%E1%9F%92%E1%9E%9B%E1%9E%BC%E1%9E%9C?q=%E1%9E%80",
  },
  "rfc-6570-reference": {
    en: "RFC 6570 Reference",
    kh: "ឯកសារយោង RFC 6570",
    ov: [
      "RFC 6570 (2012) defines URI Templates: strings with {expressions} that expand into URIs by substituting variables.",
      "RFC 6570 (២០១២) កំណត់ URI Template៖ ខ្សែអក្សរដែលមាន {expression} ដែលពង្រីកទៅ URI ដោយជំនួសអថេរ។",
    ],
    use: [
      "Use it to see the expansion rules for each operator with values you can check by hand.",
      "ប្រើដើម្បីមើលច្បាប់ពង្រីកសម្រាប់ operator នីមួយៗជាមួយតម្លៃដែលអ្នកអាចពិនិត្យដោយដៃ។",
    ],
    limit: [
      "Describes expansion only. Matching a URL back to a template is not defined by the RFC and is ambiguous in general.",
      "ពិពណ៌នាតែការពង្រីក។ ការផ្គូផ្គង URL ត្រឡប់ទៅ template មិនត្រូវបានកំណត់ដោយ RFC ហើយមិនច្បាស់ជាទូទៅ។",
    ],
    secs: [
      sec(
        "Expression syntax",
        "វាក្យសម្ព័ន្ធ expression",
        "{ [operator] varspec , varspec … } where a varspec is a name with an optional :length or * modifier.",
        "{ [operator] varspec , varspec … } ដែល varspec គឺជាឈ្មោះដែលមាន modifier :length ឬ * ស្រេចចិត្ត។",
      ),
      sec(
        "Expansion of a list and a map",
        "ការពង្រីក list និង map",
        "With list = [red, green, blue]: {list} gives red,green,blue and {list*} gives red,green,blue; {?list*} gives ?list=red&list=green&list=blue.",
        "ជាមួយ list = [red, green, blue]៖ {list} ផ្តល់ red,green,blue និង {list*} ផ្តល់ red,green,blue៖ {?list*} ផ្តល់ ?list=red&list=green&list=blue។",
      ),
      sec(
        "Undefined and empty",
        "មិនកំណត់ និងទទេ",
        "An undefined variable is skipped; an empty string is still written, as in {?x} with x='' giving ?x=.",
        "អថេរដែលមិនបានកំណត់ត្រូវបានរំលង៖ ខ្សែអក្សរទទេនៅតែត្រូវបានសរសេរ ដូចក្នុង {?x} ជាមួយ x='' ផ្តល់ ?x=។",
      ),
    ],
    ex: {
      code: 'var="value"  hello="Hello World!"  path="/foo/bar"\n{var} -> value\n{hello} -> Hello%20World%21\n{+hello} -> Hello%20World!\n{+path}/here -> /foo/bar/here\n{?var,empty} -> ?var=value&empty=',
      note: ["These are examples from section 3.2 of the RFC.", "ទាំងនេះជាឧទាហរណ៍ពីផ្នែក 3.2 នៃ RFC។"],
    },
    refs: ["rfc6570"],
    related: ["url-template-reference", "url-template-variable-extractor", "url-template-comparison"],
    kw: "undefined",
  },
  "whatwg-url-standard-reference": {
    en: "WHATWG URL Standard Reference",
    kh: "ឯកសារយោងស្តង់ដារ WHATWG URL",
    ov: [
      "The WHATWG URL Standard is a living standard that defines how browsers parse, serialize and compare URLs, and the URL and URLSearchParams APIs.",
      "ស្តង់ដារ WHATWG URL ជាស្តង់ដារដែលកំពុងអភិវឌ្ឍដែលកំណត់របៀបដែល browser វិភាគ serialize និងប្រៀបធៀប URL និង API URL និង URLSearchParams។",
    ],
    use: [
      "Use it to know where browsers differ from RFC 3986 and which behaviour to expect in JavaScript.",
      "ប្រើដើម្បីដឹងកន្លែងដែល browser ខុសពី RFC 3986 និងឥរិយាបថដែលរំពឹងទុកក្នុង JavaScript។",
    ],
    limit: [
      "A living standard changes over time. The browsers and Node.js you target decide the real behaviour.",
      "ស្តង់ដារដែលកំពុងអភិវឌ្ឍផ្លាស់ប្តូរតាមពេលវេលា។ browser និង Node.js ដែលអ្នកគោលដៅកំណត់ឥរិយាបថពិត។",
    ],
    secs: [
      sec(
        "Differences from RFC 3986",
        "ភាពខុសគ្នាពី RFC 3986",
        "It defines an error-tolerant parser: backslash is treated as slash for special schemes, tabs and newlines are removed, spaces are encoded, and a host like 127.1 becomes 127.0.0.1. It also has no separate URI and IRI.",
        "វាកំណត់ parser ដែលអត់ឱនកំហុស៖ backslash ត្រូវបានចាត់ទុកជា slash សម្រាប់ scheme ពិសេស tab និងបន្ទាត់ថ្មីត្រូវបានលុប ចន្លោះត្រូវបាន encode ហើយ host ដូចជា 127.1 ក្លាយជា 127.0.0.1។ វាក៏គ្មាន URI និង IRI ដាច់ដោយឡែកដែរ។",
      ),
      sec(
        "Percent-encode sets",
        "សំណុំ percent-encode",
        "Each component has its own set: C0 control, fragment, query, special-query, path, userinfo and component sets decide which characters the parser encodes.",
        "component នីមួយៗមានសំណុំផ្ទាល់ខ្លួន៖ សំណុំ C0 control fragment query special-query path userinfo និង component សម្រេចថាតួណាដែល parser encode។",
      ),
      sec(
        "APIs",
        "API",
        "URL has href, origin, protocol, username, password, host, hostname, port, pathname, search, searchParams and hash; URL.canParse() checks without throwing.",
        "URL មាន href origin protocol username password host hostname port pathname search searchParams និង hash៖ URL.canParse() ពិនិត្យដោយមិនបោះកំហុស។",
      ),
      sec(
        "application/x-www-form-urlencoded",
        "application/x-www-form-urlencoded",
        "URLSearchParams uses this format: a space is +, and * - . _ are left, other characters are percent-encoded.",
        "URLSearchParams ប្រើទម្រង់នេះ៖ ចន្លោះគឺ + ហើយ * - . _ ត្រូវបានទុក តួផ្សេងត្រូវបាន percent-encode។",
      ),
    ],
    ex: {
      code: "new URL('https:\\\\a.test\\\\p').href -> 'https://a.test/p'\nURL.canParse('not a url') -> false",
      note: ["Backslashes become slashes only for special schemes.", "backslash ក្លាយជា slash សម្រាប់តែ scheme ពិសេស។"],
    },
    refs: ["whatwg-url", "mdn-url", "mdn-urlsearchparams", "rfc3986"],
    related: ["rfc-3986-reference", "url-reference", "url-structure-reference"],
    kw: "apis",
    check: () => new URL("https:\\\\a.test\\p").href === "https://a.test/p" && URL.canParse("not a url") === false,
  },
};
