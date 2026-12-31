/* Khmer wording for the fixed sentences the JWT engines write into their JSON reports (notices, check results, findings and
 * advice). The engines build English text; in Khmer mode every JSON string value of the report goes through khReport() once
 * (wired in index.ts), so no tool needs its own patch. English output is never touched. JSON keys, claim names, algorithm
 * names, RFC numbers, times, tokens, keys and user data stay as they are. A sentence with no rule stays English. */
import { FileOut, TextOut } from "../../shared/report";
import { isKhmer } from "./errors";
import { khKnownLine } from "./kh-lines";

type Rule = readonly [RegExp, string];
const E = String.raw;
const D = "(\\d+)";
const T = "([\\dT:Z-]+)"; // ISO time
const DUR = "([\\dhmsd ]+?)"; // 1h 5m, 50m

/** Whole-sentence rules, tried in order; `$1`.. refer to captured groups. */
const RULES: Rule[] = [
  [
    /^Decoded only\. The signature was NOT verified and the claims were NOT validated: anyone can create a token with any content\. Never trust these values until the signature and claims are verified with the right key\.$/,
    "បានត្រឹមឌិកូដប៉ុណ្ណោះ។ ហត្ថលេខាមិនត្រូវបានផ្ទៀងផ្ទាត់ ហើយ claim មិនត្រូវបានត្រួតពិនិត្យទេ៖ អ្នកណាក៏អាចបង្កើត token ដែលមានមាតិកាអ្វីក៏បាន។ កុំជឿតម្លៃទាំងនេះរហូតទាល់តែហត្ថលេខា និង claim ត្រូវបានផ្ទៀងផ្ទាត់ជាមួយកូនសោត្រឹមត្រូវ។",
  ],
  [/^Decoded only: nothing was verified\.$/, "បានត្រឹមឌិកូដប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានផ្ទៀងផ្ទាត់ទេ។"],
  [
    /^Reading or decoding a token is not verifying it: verify the signature with the right key and validate the claims before trusting anything\.$/,
    "ការអាន ឬឌិកូដ token មិនមែនជាការផ្ទៀងផ្ទាត់ទេ៖ សូមផ្ទៀងផ្ទាត់ហត្ថលេខាជាមួយកូនសោត្រឹមត្រូវ និងត្រួតពិនិត្យ claim មុនជឿលើអ្វីទាំងអស់។",
  ],
  [
    /^Static analysis of what the token and settings contain\. The signature was NOT verified, so every value could be forged: use a verifier to establish trust\.$/,
    "ការវិភាគឋិតិវន្តនៃអ្វីដែល token និងការកំណត់មាន។ ហត្ថលេខាមិនត្រូវបានផ្ទៀងផ្ទាត់ទេ ដូច្នេះគ្រប់តម្លៃអាចក្លែងបាន៖ សូមប្រើអ្នកផ្ទៀងផ្ទាត់ដើម្បីបង្កើតទំនុកចិត្ត។",
  ],
  [
    /^The signature was NOT verified: the checks below read the token as-is\. Add the key to verify it too\.$/,
    "ហត្ថលេខាមិនត្រូវបានផ្ទៀងផ្ទាត់ទេ៖ ការត្រួតពិនិត្យខាងក្រោមអាន token តាមដែលមាន។ សូមបន្ថែមកូនសោដើម្បីផ្ទៀងផ្ទាត់ផងដែរ។",
  ],
  [
    /^Signed with the PUBLIC demo key from the documentation: anyone can forge tokens with it\. Use it only for tests and demos\.$/,
    "ចុះហត្ថលេខាដោយកូនសោសាធារណៈសម្រាប់បង្ហាញក្នុងឯកសារ៖ អ្នកណាក៏អាចក្លែង token ជាមួយវាបាន។ ប្រើសម្រាប់តែការសាកល្បង និងការបង្ហាញប៉ុណ្ណោះ។",
  ],
  [
    /^Successful decryption proves the message was not modified \(authenticated encryption\) and that the sender knew the public key or shared secret\. It is NOT a signature: it does not prove who sent it\.$/,
    "ការឌិគ្រីបជោគជ័យបញ្ជាក់ថាសារមិនត្រូវបានកែប្រែ (ការអ៊ិនគ្រីបដែលមានការផ្ទៀងផ្ទាត់) និងថាអ្នកផ្ញើស្គាល់កូនសោសាធារណៈ ឬសម្ងាត់ដែលចែករំលែក។ វាមិនមែនជាហត្ថលេខាទេ៖ វាមិនបញ្ជាក់ថាអ្នកណាជាអ្នកផ្ញើឡើយ។",
  ],
  [
    /^Nothing was decrypted: this tool only reads the public structure of the message\. Without the recipient key the content stays secret\.$/,
    "គ្មានអ្វីត្រូវបានឌិគ្រីបទេ៖ ឧបករណ៍នេះអានតែរចនាសម្ព័ន្ធសាធារណៈនៃសារប៉ុណ្ណោះ។ បើគ្មានកូនសោអ្នកទទួល មាតិកានៅតែជាសម្ងាត់។",
  ],
  [
    /^Simulation only: a fake in-memory authorization server with a fixed public demo key and a deterministic clock\. Nothing is sent over the network and no real credentials are involved\.$/,
    "ការក្លែងធ្វើប៉ុណ្ណោះ៖ ម៉ាស៊ីនបម្រើការអនុញ្ញាតក្លែងក្លាយក្នុងអង្គចងចាំ ជាមួយកូនសោសាធារណៈថេរ និងនាឡិកាកំណត់។ គ្មានអ្វីត្រូវបានផ្ញើតាមបណ្តាញ ហើយក៏គ្មានព័ត៌មានសម្គាល់ពិតប្រាកដដែរ។",
  ],
  [
    /^Everything below happened on an imaginary server inside this page\. No network request was made\.$/,
    "អ្វីៗខាងក្រោមកើតឡើងលើម៉ាស៊ីនបម្រើស្រមៃក្នុងទំព័រនេះ។ គ្មានសំណើបណ្តាញត្រូវបានធ្វើឡើងទេ។",
  ],
  [
    /^privateJwk is a SECRET\. Copy it to a secret store now: it is not saved anywhere\. Publish only publicJwk\.$/,
    "privateJwk គឺជាសម្ងាត់។ សូមចម្លងវាទៅកន្លែងរក្សាសម្ងាត់ឥឡូវនេះ៖ វាមិនត្រូវបានរក្សាទុកនៅកន្លែងណាទេ។ ផ្សព្វផ្សាយតែ publicJwk ប៉ុណ្ណោះ។",
  ],
  [
    /^Generated with the browser CSPRNG; shown once and never stored or logged\.$/,
    "បង្កើតដោយ CSPRNG របស់កម្មវិធីរុករក៖ បង្ហាញម្តង ហើយមិនត្រូវបានរក្សាទុក ឬកត់ត្រាទេ។",
  ],
  [
    /^Use a placeholder; the real secret is never written into the request text\.$/,
    "សូមប្រើអក្សរកាន់កន្លែង៖ សម្ងាត់ពិតប្រាកដមិនត្រូវបានសរសេរក្នុងអត្ថបទសំណើទេ។",
  ],
  [
    /^Send this from a server or a trusted device, never from code that a user can read when it contains a secret\.$/,
    "ផ្ញើវាពីម៉ាស៊ីនបម្រើ ឬឧបករណ៍ដែលទុកចិត្តបាន កុំផ្ញើពីកូដដែលអ្នកប្រើអាចអានបាននៅពេលវាមានសម្ងាត់។",
  ],
  [
    /^Client ID and secret are form-urlencoded and then Base64 encoded \(RFC (\d+) ([\d.]+)\); curl -u does the Base64 step\.$/,
    "Client ID និងសម្ងាត់ត្រូវបាន form-urlencode ហើយបន្ទាប់មកអ៊ិនកូដ Base64 (RFC $1 $2)៖ curl -u ធ្វើជំហាន Base64 ឱ្យ។",
  ],
  [/^Hello, JWS! This payload is signed, not encrypted\.$/, "សួស្តី JWS! payload នេះត្រូវបានចុះហត្ថលេខា មិនមែនអ៊ិនគ្រីបទេ។"],
  [/^Live long and prosper\.$/, "សូមឱ្យមានអាយុវែង និងសុខចម្រើន។"],

  // claim checks
  [new RegExp(E`^nbf ${T} has passed\.$`), "nbf $1 បានកន្លងផុតហើយ។"],
  [new RegExp(E`^Valid for another ${DUR} \(exp ${T}\)\.$`), "នៅមានសុពលភាពទៀត $1 (exp $2)។"],
  [new RegExp(E`^Expired ${DUR} ago \(exp ${T}\)\.$`), "ផុតកំណត់កាលពី $1 មុន (exp $2)។"],
  [new RegExp(E`^Issued ${DUR} ago \(${T}\)\.$`), "ចេញកាលពី $1 មុន ($2)។"],
  [/^(iss|sub|aud) is (.+) \(no expected value was given, so it was not checked\)\.$/, "$1 គឺ $2 (មិនបានផ្តល់តម្លៃរំពឹងទុកទេ ដូច្នេះមិនបានត្រួតពិនិត្យ)។"],
  [/^(iss|sub|aud) (.+) is expected\.$/, "$1 $2 ត្រូវបានរំពឹងទុក។"],
  [/^aud contains an expected audience \((.+)\)\.$/, "aud មានអ្នកទទួលដែលរំពឹងទុក ($1)។"],
  [/^aud \((.+)\) does not contain any expected audience \((.+)\)\.$/, "aud ($1) មិនមានអ្នកទទួលណាមួយដែលរំពឹងទុកទេ ($2)។"],
  [new RegExp(E`^The HS${D} signature is valid for the supplied key\.$`), "ហត្ថលេខា HS$1 ត្រឹមត្រូវសម្រាប់កូនសោដែលបានផ្តល់។"],
  [/^alg (\w+) is a supported algorithm\.$/, "alg $1 ជាក្បួនដោះស្រាយដែលគាំទ្រ។"],
  [/^typ is at\+jwt, the RFC (\d+) access token type\.$/, "typ គឺ at+jwt ជាប្រភេទ access token នៃ RFC $1។"],
  [
    /^kid is a non-empty string; use it only to look up a key you already trust\.$/,
    "kid ជាខ្សែអក្សរមិនទទេ៖ ប្រើវាដើម្បីរកកូនសោដែលអ្នកទុកចិត្តរួចហើយប៉ុណ្ណោះ។",
  ],
  [
    /^email_verified must be a JSON boolean \(some providers send the string "true"\)\.$/,
    'email_verified ត្រូវតែជាប៊ូលីន JSON (អ្នកផ្តល់សេវាខ្លះផ្ញើខ្សែអក្សរ "true")។',
  ],
  [
    /^The header alg (\w+) is not in the allowed list \((.+)\)\. The token header never chooses the algorithm\.$/,
    "alg ក្នុង header $1 មិនមានក្នុងបញ្ជីអនុញ្ញាត ($2)។ header របស់ token មិនដែលជ្រើសក្បួនដោះស្រាយទេ។",
  ],
  [
    /^The payload is shown as carried\. Its integrity is only guaranteed after the signature is verified with a trusted key\.$/,
    "payload ត្រូវបានបង្ហាញតាមដែលវាផ្ទុក។ ភាពសុចរិតរបស់វាត្រូវបានធានាតែបន្ទាប់ពីហត្ថលេខាត្រូវបានផ្ទៀងផ្ទាត់ជាមួយកូនសោដែលទុកចិត្តបាន។",
  ],
  [/^Converted only\. Neither the signature nor the claims were verified\.$/, "បានត្រឹមបម្លែងប៉ុណ្ណោះ។ ទាំងហត្ថលេខា ទាំង claim មិនត្រូវបានផ្ទៀងផ្ទាត់ទេ។"],
  [/^Detached payload: sent separately\.$/, "payload ដាច់ដោយឡែក៖ ផ្ញើដោយឡែក។"],
  [/^RFC (\d+) Appendix F detached content$/, "មាតិកាដាច់ដោយឡែក RFC $1 ឧបសម្ព័ន្ធ F"],
  [
    /^Not a JWT: an opaque reference value\. Its content is only known to the issuer; use the introspection endpoint \(RFC (\d+)\) to learn about it\.$/,
    "មិនមែន JWT ទេ៖ ជាតម្លៃយោងស្រអាប់។ មាតិកាស្គាល់តែអ្នកចេញប៉ុណ្ណោះ៖ ប្រើ introspection endpoint (RFC $1) ដើម្បីដឹងអំពីវា។",
  ],
  [/^Size is fine for headers and cookies\.$/, "ទំហំល្អសម្រាប់ header និង cookie។"],
  [
    /^Signature algorithm\. A verifier must choose it from its own allow-list, never trust it blindly\.$/,
    "ក្បួនដោះស្រាយហត្ថលេខា។ អ្នកផ្ទៀងផ្ទាត់ត្រូវជ្រើសវាពីបញ្ជីអនុញ្ញាតរបស់ខ្លួន កុំជឿដោយងងឹតងងុល។",
  ],
  [/^Media type hint such as JWT or application\/at\+jwt\.$/, "ព័ត៌មានណែនាំប្រភេទមេឌៀ ដូចជា JWT ឬ application/at+jwt។"],
  [/^Key identifier used to select the verification key\.$/, "អត្តសញ្ញាណកូនសោដែលប្រើជ្រើសកូនសោផ្ទៀងផ្ទាត់។"],
  [/^Subject \(stable user id\)$/, "ប្រធានបទ (លេខសម្គាល់អ្នកប្រើថេរ)"],
  [/^When the user authenticated$/, "ពេលដែលអ្នកប្រើបានផ្ទៀងផ្ទាត់ខ្លួន"],
  [/^Access token hash$/, "ហ្វាសរបស់ access token"],

  // algorithms and keys
  [new RegExp(E`^meets the ${D}-bit minimum of RFC (\d+) ([\d.]+)$`), "ឆ្លើយតបនឹងអប្បបរមា $1 ប៊ីតនៃ RFC $2 $3"],
  [/^deterministic: the same input and key give the same signature$/, "កំណត់ជាក់លាក់៖ ទិន្នន័យ និងកូនសោដូចគ្នាផ្តល់ហត្ថលេខាដូចគ្នា"],
  [/^randomized: every signature differs, both are valid$/, "ចៃដន្យ៖ ហត្ថលេខានីមួយៗខុសគ្នា ហើយទាំងពីរត្រឹមត្រូវ"],
  [new RegExp(E`^RSA ${D} bits or more$`), "RSA $1 ប៊ីត ឬច្រើនជាង"],
  [/^elliptic-curve key$/, "កូនសោខ្សែកោងអេលីប"],
  [/^Edwards\/Montgomery curve key$/, "កូនសោខ្សែកោង Edwards/Montgomery"],
  [new RegExp(E`^shared secret of at least ${D} random bytes$`), "សម្ងាត់ចែករំលែកយ៉ាងតិច $1 បៃចៃដន្យ"],
  [new RegExp(E`^${D} bytes \(equal to the hash length, RFC (\d+) ([\d.]+)\)$`), "$1 បៃ (ស្មើនឹងប្រវែងហ្វាស RFC $2 $3)"],
  [new RegExp(E`^RSA modulus ${D} bits\.$`), "មូឌុល RSA $1 ប៊ីត។"],
  [/^(\w+) needs a (\w+) key but the key is (\w+)$/, "$1 ត្រូវការកូនសោ $2 ប៉ុន្តែកូនសោគឺ $3"],
  [/^(\w+) needs curve (\S+) \(got (\S+)\)$/, "$1 ត្រូវការខ្សែកោង $2 (បានទទួល $3)"],
  [
    new RegExp(E`^RS${D} uses RSA PKCS#1 v1\.5, which is acceptable but PS${D} or ES${D} are preferred for new systems\.$`),
    "RS$1 ប្រើ RSA PKCS#1 v1.5 ដែលអាចទទួលយកបាន ប៉ុន្តែ PS$2 ឬ ES$3 ត្រូវបានគេពេញចិត្តសម្រាប់ប្រព័ន្ធថ្មី។",
  ],
  [new RegExp(E`^Prefer ES${D} or EdDSA for new designs\.$`), "សូមពេញចិត្ត ES$1 ឬ EdDSA សម្រាប់ការរចនាថ្មី។"],
  [
    new RegExp(E`^HS${D} is a shared-secret MAC: every verifier can also forge tokens\.$`),
    "HS$1 ជា MAC សម្ងាត់ចែករំលែក៖ អ្នកផ្ទៀងផ្ទាត់ទាំងអស់ក៏អាចក្លែង token បានដែរ។",
  ],
  [
    new RegExp(E`^Use RS/PS/ES/EdDSA when several services verify tokens; keep HS secrets ${D} bits or longer\.$`),
    "ប្រើ RS/PS/ES/EdDSA នៅពេលសេវាច្រើនផ្ទៀងផ្ទាត់ token៖ រក្សាសម្ងាត់ HS ឱ្យមាន $1 ប៊ីត ឬវែងជាង។",
  ],
  [/^public demo secret$/, "សម្ងាត់សាធារណៈសម្រាប់បង្ហាញ"],
  [/^public demo key$/, "កូនសោសាធារណៈសម្រាប់បង្ហាញ"],
  [/^the HMAC does not match$/, "HMAC មិនត្រូវគ្នា"],
  [/^algorithm not allowed$/, "ក្បួនដោះស្រាយមិនត្រូវបានអនុញ្ញាត"],
  [/^The key has no kid, so rotation and key selection are fragile\.$/, "កូនសោគ្មាន kid ដូច្នេះការបង្វិល និងការជ្រើសកូនសោងាយខូច។"],
  [/^Give every key a stable kid, ideally its RFC (\d+) thumbprint\.$/, "ផ្តល់ kid ថេរដល់គ្រប់កូនសោ ល្អបំផុតគឺ thumbprint RFC $1 របស់វា។"],

  // security findings
  [/^Without iss a verifier cannot tell which issuer created it\.$/, "បើគ្មាន iss អ្នកផ្ទៀងផ្ទាត់មិនអាចដឹងថាអ្នកចេញណាបានបង្កើតវាទេ។"],
  [/^Add iss when issuing the token and reject tokens without it\.$/, "បន្ថែម iss នៅពេលចេញ token ហើយបដិសេធ token ដែលគ្មានវា។"],
  [
    /^Without aud the token can be replayed against any other service that trusts the issuer\.$/,
    "បើគ្មាន aud token អាចត្រូវបានចាក់ឡើងវិញលើសេវាផ្សេងទៀតដែលទុកចិត្តអ្នកចេញ។",
  ],
  [/^Add aud when issuing the token and reject tokens without it\.$/, "បន្ថែម aud នៅពេលចេញ token ហើយបដិសេធ token ដែលគ្មានវា។"],
  [
    /^Claim (\w+): (.+)\. A JWT payload is only encoded, so every holder and log can read it\.$/,
    "Claim $1៖ $2។ payload របស់ JWT គ្រាន់តែអ៊ិនកូដ ដូច្នេះអ្នកកាន់ និងកំណត់ហេតុទាំងអស់អាចអានវាបាន។",
  ],
  [
    /^Remove it from the token, store it server-side, or encrypt the token as a JWE\.$/,
    "ដកវាចេញពី token រក្សាទុកនៅម៉ាស៊ីនបម្រើ ឬអ៊ិនគ្រីប token ជា JWE។",
  ],
  [
    /^The claim "(.+)" is personal data\. It is readable by every holder and logger of the token: include it only when needed\.$/,
    'claim "$1" ជាទិន្នន័យផ្ទាល់ខ្លួន។ អ្នកកាន់ និងអ្នកកត់ត្រានៃ token ទាំងអស់អាចអានវាបាន៖ ដាក់វាតែនៅពេលចាំបាច់ប៉ុណ្ណោះ។',
  ],
  [new RegExp(E`^Lifetime ${DUR} from iat to exp exceeds the allowed ${DUR}\.$`), "អាយុកាល $1 ពី iat ដល់ exp លើសពីដែនកំណត់ $2។"],
  [new RegExp(E`^Lifetime ${DUR} is longer than the allowed ${DUR}\.$`), "អាយុកាល $1 វែងជាងដែនកំណត់ $2។"],
  [
    /^Shorten access tokens to minutes and use refresh tokens with rotation for longer sessions\.$/,
    "កាត់បន្ថយ access token ឱ្យនៅត្រឹមប៉ុន្មាននាទី ហើយប្រើ refresh token ជាមួយការបង្វិលសម្រាប់សម័យវែងជាង។",
  ],
  [/^Shorten the lifetime or bind the token to the client \(DPoP, mTLS\)\.$/, "កាត់បន្ថយអាយុកាល ឬចងភ្ជាប់ token ទៅអតិថិជន (DPoP, mTLS)។"],
  [
    /^No cnf claim: the token is a bearer token, so whoever holds it can use it\.$/,
    "គ្មាន claim cnf៖ token ជា bearer token ដូច្នេះអ្នកណាកាន់វាក៏អាចប្រើវាបាន។",
  ],
  [
    /^Use sender-constrained tokens \(DPoP RFC (\d+) or mTLS RFC (\d+)\) for sensitive APIs\.$/,
    "ប្រើ token ដែលចងភ្ជាប់អ្នកផ្ញើ (DPoP RFC $1 ឬ mTLS RFC $2) សម្រាប់ API ងាយរងគ្រោះ។",
  ],
  [
    /^The header carries jku: a URL the verifier could fetch keys from\. An attacker controls this value\.$/,
    "header មាន jku៖ URL ដែលអ្នកផ្ទៀងផ្ទាត់អាចទាញកូនសោពីវា។ អ្នកវាយប្រហារគ្រប់គ្រងតម្លៃនេះ។",
  ],
  [
    /^Ignore jku\. Fetch keys only from a URL you configured, matched by kid\.$/,
    "មិនយកចិត្តទុកដាក់ jku។ ទាញកូនសោតែពី URL ដែលអ្នកបានកំណត់ រួចផ្គូផ្គងតាម kid។",
  ],
  [/^The kid contains characters used in SQL, shell or path injection\.$/, "kid មានតួអក្សរដែលប្រើក្នុងការចាក់បញ្ចូល SQL, shell ឬផ្លូវ។"],
  [
    /^Treat kid as an opaque key into a map\. Never put it in a query, file path or command\.$/,
    "ចាត់ទុក kid ជាកូនសោស្រអាប់ក្នុងតារាងផែនទី។ កុំដាក់វាក្នុងសំណួរ ផ្លូវឯកសារ ឬពាក្យបញ្ជាឡើយ។",
  ],
  [
    /^exp is more than a year away: a leaked token stays usable for that long\.$/,
    "exp នៅឆ្ងាយជាងមួយឆ្នាំ៖ token ដែលលេចធ្លាយនៅតែប្រើបានក្នុងរយៈពេលនោះ។",
  ],
  [/^Use short lifetimes plus revocation or rotation\.$/, "ប្រើអាយុកាលខ្លី បូកការដកហូត ឬការបង្វិល។"],
  [/^No jti: the server cannot recognise a token it has seen before\.$/, "គ្មាន jti៖ ម៉ាស៊ីនបម្រើមិនអាចស្គាល់ token ដែលវាបានឃើញរួចហើយទេ។"],
  [
    /^Add a unique jti and keep a short-lived seen-list for high-risk operations\.$/,
    "បន្ថែម jti តែមួយគត់ ហើយរក្សាបញ្ជី token ដែលបានឃើញរយៈពេលខ្លីសម្រាប់ប្រតិបត្តិការហានិភ័យខ្ពស់។",
  ],
  [/^Make the configured value identical to the token claim\.$/, "ធ្វើឱ្យតម្លៃដែលបានកំណត់ដូចគ្នានឹង claim របស់ token។"],
  [/^The replay window is (.+)\.$/, "រយៈពេលដែលអាចចាក់ឡើងវិញគឺ $1។"],

  // test cases
  [/^the signature was altered, so it does not match the header and payload$/, "ហត្ថលេខាត្រូវបានកែប្រែ ដូច្នេះមិនត្រូវនឹង header និង payload ទេ"],
  [
    /^the payload changed after signing \(sub became admin\) while the old signature was kept$/,
    "payload ប្តូរបន្ទាប់ពីចុះហត្ថលេខា (sub ក្លាយជា admin) ខណៈហត្ថលេខាចាស់នៅដដែល",
  ],
  [/^alg is none: an unsigned token must never be accepted$/, "alg គឺ none៖ មិនត្រូវទទួល token ដែលគ្មានហត្ថលេខាឡើយ"],
  [
    /^the header claims (\w+) but the verifier only allows (\w+): the header must never choose the algorithm$/,
    "header អះអាង $1 ប៉ុន្តែអ្នកផ្ទៀងផ្ទាត់អនុញ្ញាតតែ $2៖ header មិនត្រូវជ្រើសក្បួនដោះស្រាយឡើយ",
  ],
  [/^signed with a different secret than the verifier holds$/, "ចុះហត្ថលេខាដោយសម្ងាត់ផ្សេងពីអ្វីដែលអ្នកផ្ទៀងផ្ទាត់មាន"],
  [/^exp is one hour in the past$/, "exp ជាមួយម៉ោងមុន"],
  [/^nbf is one hour in the future$/, "nbf ជាមួយម៉ោងទៅមុខ"],
  [/^no exp claim: the token would never expire$/, "គ្មាន claim exp៖ token នឹងមិនផុតកំណត់ទេ"],
  [/^iss is not the expected issuer$/, "iss មិនមែនជាអ្នកចេញដែលរំពឹងទុកទេ"],
  [/^aud does not contain the expected audience$/, "aud មិនមានអ្នកទទួលដែលរំពឹងទុកទេ"],
  [/^typ says this is another kind of token \(cross-token confusion\)$/, "typ និយាយថានេះជា token ប្រភេទផ្សេង (ការច្រលំរវាង token)"],
  [/^the parts use Base64 padding and the \+ \/ alphabet, which JWT forbids$/, "ផ្នែកនីមួយៗប្រើ padding របស់ Base64 និងអក្សរ + / ដែល JWT ហាមឃាត់"],
  [/^only two parts: the signature is missing$/, "មានតែពីរផ្នែក៖ ហត្ថលេខាបាត់"],
  [/^four parts: not a compact JWS$/, "បួនផ្នែក៖ មិនមែនជា JWS ទម្រង់ចង្អៀតទេ"],
  [/^the signature part is empty while alg demands a signature$/, "ផ្នែកហត្ថលេខាទទេ ខណៈ alg តម្រូវឱ្យមានហត្ថលេខា"],
  [/^the (\w+) member appears twice: parsers disagree on which value wins$/, "សមាជិក $1 លេចឡើងពីរដង៖ ឧបករណ៍ញែកមិនឯកភាពគ្នាថាតម្លៃមួយណាឈ្នះ"],
  [/^exp is in milliseconds, which puts expiry thousands of years away$/, "exp ជាមីលីវិនាទី ដែលធ្វើឱ្យការផុតកំណត់នៅឆ្ងាយរាប់ពាន់ឆ្នាំ"],

  // algorithm catalogue and JWS notes
  [/^A JWS is signed, not encrypted: anyone can read the payload\.$/, "JWS ត្រូវបានចុះហត្ថលេខា មិនមែនអ៊ិនគ្រីបទេ៖ អ្នកណាក៏អាចអាន payload បាន។"],
  [
    /^Choose PS(\d+) over RS(\d+) when all verifiers support it; RS(\d+) is the interoperable default\.$/,
    "ជ្រើស PS$1 ជំនួស RS$2 នៅពេលអ្នកផ្ទៀងផ្ទាត់ទាំងអស់គាំទ្រ៖ RS$3 ជាលំនាំដើមដែលដំណើរការជាមួយគ្នាបានល្អ។",
  ],
  [/^EC P-(\d+) key \(not (\d+) bits\)$/, "កូនសោ EC P-$1 (មិនមែន $2 ប៊ីតទេ)"],
  [
    /^Each signer signs the same payload independently\. A verifier decides whether all, any or a threshold of the signatures is required\.$/,
    "អ្នកចុះហត្ថលេខានីមួយៗចុះហត្ថលេខា payload ដូចគ្នាដោយឯករាជ្យ។ អ្នកផ្ទៀងផ្ទាត់សម្រេចថាតម្រូវឱ្យមានហត្ថលេខាទាំងអស់ ណាមួយ ឬចំនួនអប្បបរមា។",
  ],
  [
    /^EdDSA support in verifiers is newer: check every consumer before choosing it\.$/,
    "ការគាំទ្រ EdDSA ក្នុងអ្នកផ្ទៀងផ្ទាត់ថ្មីជាង៖ ពិនិត្យអ្នកប្រើទាំងអស់មុនជ្រើសវា។",
  ],
  [
    /^Facts come from RFC (\d+), RFC (\d+) and RFC (\d+)\. Speed classes are qualitative; use the benchmark tool to measure this browser\.$/,
    "ការពិតមកពី RFC $1, RFC $2 និង RFC $3។ ថ្នាក់ល្បឿនជាគុណភាព៖ ប្រើឧបករណ៍វាស់ដើម្បីវាស់កម្មវិធីរុករកនេះ។",
  ],
  [
    /^Fast, deterministic and misuse-resistant; check that every verifier supports it\.$/,
    "លឿន កំណត់ជាក់លាក់ និងពិបាកប្រើខុស៖ ពិនិត្យថាអ្នកផ្ទៀងផ្ទាត់ទាំងអស់គាំទ្រវា។",
  ],
  [
    /^Fine when one party both issues and verifies; never share the secret with untrusted verifiers\.$/,
    "សមរម្យនៅពេលភាគីតែមួយទាំងចេញ និងផ្ទៀងផ្ទាត់៖ កុំចែករំលែកសម្ងាត់ជាមួយអ្នកផ្ទៀងផ្ទាត់ដែលមិនទុកចិត្ត។",
  ],
  [/^Higher security margin than ES(\d+) for larger tokens\.$/, "រឹមសុវត្ថិភាពខ្ពស់ជាង ES$1 សម្រាប់ token ធំជាង។"],
  [
    /^Keys are matched by kid when a key with that kid exists, otherwise every key that fits the algorithm is tried\.$/,
    "កូនសោត្រូវបានផ្គូផ្គងតាម kid នៅពេលមានកូនសោដែលមាន kid នោះ បើមិនដូច្នោះទេ គ្រប់កូនសោដែលសមនឹងក្បួនដោះស្រាយត្រូវបានសាកល្បង។",
  ],
  [
    /^Modern libraries; WebCrypto Ed(\d+) is recent; this tool uses @noble\/curves$/,
    "បណ្ណាល័យទំនើប៖ WebCrypto Ed$1 ថ្មី ឧបករណ៍នេះប្រើ @noble/curves",
  ],
  [
    /^Never accept alg none and always fix the allowed algorithm list on the verifier\.$/,
    "កុំទទួល alg none ហើយតែងតែកំណត់បញ្ជីក្បួនដោះស្រាយដែលអនុញ្ញាតនៅអ្នកផ្ទៀងផ្ទាត់។",
  ],
  [/^No WebCrypto; this tool uses @noble\/curves; libraries vary$/, "គ្មាន WebCrypto៖ ឧបករណ៍នេះប្រើ @noble/curves ហើយបណ្ណាល័យខុសៗគ្នា"],
  [/^Only for blockchain and DID ecosystems; otherwise prefer ES(\d+)\.$/, "សម្រាប់តែប្រព័ន្ធ blockchain និង DID ប៉ុណ្ណោះ បើមិនដូច្នោះទេ ពេញចិត្ត ES$1។"],
  [
    /^Only the signature over the given signing input was checked; no claims were validated\.$/,
    "បានត្រួតពិនិត្យតែហត្ថលេខាលើទិន្នន័យចុះហត្ថលេខាដែលបានផ្តល់ប៉ុណ្ណោះ៖ គ្មាន claim ណាត្រូវបានត្រួតពិនិត្យទេ។",
  ],
  [
    /^Only the signature was computed\. Anyone with the public key can check it; the payload is not encrypted\.$/,
    "បានគណនាតែហត្ថលេខាប៉ុណ្ណោះ។ អ្នកណាមានកូនសោសាធារណៈអាចពិនិត្យវាបាន៖ payload មិនត្រូវបានអ៊ិនគ្រីបទេ។",
  ],
  [
    /^Only the signature was checked\. The claims \(exp, aud, iss \.\.\.\) were NOT validated\.$/,
    "បានត្រួតពិនិត្យតែហត្ថលេខាប៉ុណ្ណោះ។ claim (exp, aud, iss ...) មិនត្រូវបានត្រួតពិនិត្យទេ។",
  ],
  [
    /^Preferred RSA scheme: PSS has a security proof; support is slightly less universal than RS(\d+)\.$/,
    "ក្បួន RSA ដែលពេញចិត្ត៖ PSS មានភស្តុតាងសុវត្ថិភាព ការគាំទ្របន្តិចតិចជាង RS$1។",
  ],
  [
    /^Prefer ES(\d+) or EdDSA for new public-key designs, PS(\d+) when RSA is required, and RS(\d+) for maximum interoperability\.$/,
    "ពេញចិត្ត ES$1 ឬ EdDSA សម្រាប់ការរចនាកូនសោសាធារណៈថ្មី PS$2 នៅពេលតម្រូវ RSA និង RS$3 សម្រាប់ការដំណើរការជាមួយគ្នាអតិបរមា។",
  ],
  [/^RFC (\d+) unencoded payload \(b(\d+) false, crit \[b(\d+)\]\)$/, "payload មិនអ៊ិនកូដ RFC $1 (b$2 false, crit [b$3])"],
  [/^RFC (\d+) unencoded payload$/, "payload មិនអ៊ិនកូដ RFC $1"],
  [/^RSA-PSS with SHA-(\d+); use when policy asks for it\.$/, "RSA-PSS ជាមួយ SHA-$1៖ ប្រើនៅពេលគោលការណ៍តម្រូវ។"],
  [/^Rarely needed; prefer RS(\d+) or PS(\d+) for RSA\.$/, "កម្រត្រូវការ៖ ពេញចិត្ត RS$1 ឬ PS$2 សម្រាប់ RSA។"],
  [
    /^Receivers that do not implement RFC (\d+) must reject this JWS because of crit\.$/,
    "អ្នកទទួលដែលមិនអនុវត្ត RFC $1 ត្រូវតែបដិសេធ JWS នេះដោយសារ crit។",
  ],
  [/^Same trust model as HS(\d+) with a longer key and tag\.$/, "គំរូទំនុកចិត្តដូច HS$1 ជាមួយកូនសោ និងស្លាកវែងជាង។"],
  [/^Same trust model as HS(\d+); use a (\d+)-byte random secret\.$/, "គំរូទំនុកចិត្តដូច HS$1៖ ប្រើសម្ងាត់ចៃដន្យ $2 បៃ។"],
  [/^Small tokens and fast signing; a good default for public-key JWTs\.$/, "token តូច និងចុះហត្ថលេខាលឿន៖ លំនាំដើមល្អសម្រាប់ JWT កូនសោសាធារណៈ។"],
  [
    /^The header asks for HS(\d+) \(an HMAC\) but the key is a (\w+) public key: this is the classic algorithm-confusion attack\. The token is rejected\.$/,
    "header ស្នើ HS$1 (HMAC) ប៉ុន្តែកូនសោជាកូនសោសាធារណៈ $2៖ នេះជាការវាយប្រហារច្រលំក្បួនដោះស្រាយបុរាណ។ token ត្រូវបានបដិសេធ។",
  ],
  [
    /^The most interoperable public-key choice; signing is slower than EC\.$/,
    "ជម្រើសកូនសោសាធារណៈដែលដំណើរការជាមួយគ្នាបានល្អបំផុត៖ ការចុះហត្ថលេខាយឺតជាង EC។",
  ],
  [
    /^The payload was removed: send it separately and keep it byte-identical\.$/,
    "payload ត្រូវបានដកចេញ៖ ផ្ញើវាដោយឡែក ហើយរក្សាវាឱ្យដូចគ្នាបៃទល់នឹងបៃ។",
  ],
  [
    /^The receiver needs the payload byte-for-byte: any change, even whitespace, breaks the signature\.$/,
    "អ្នកទទួលត្រូវការ payload បៃទល់នឹងបៃ៖ ការផ្លាស់ប្តូរណាមួយ សូម្បីតែចន្លោះ ធ្វើឱ្យហត្ថលេខាខូច។",
  ],
  [
    /^Use HS\* only when issuer and verifier are the same trust domain; never publish an HMAC secret\.$/,
    "ប្រើ HS* តែនៅពេលអ្នកចេញ និងអ្នកផ្ទៀងផ្ទាត់នៅដែនទំនុកចិត្តតែមួយ៖ កុំផ្សព្វផ្សាយសម្ងាត់ HMAC។",
  ],
  [
    /^Uses curve P-(\d+) with SHA-(\d+); the (\d+)-byte coordinates trip up some libraries\.$/,
    "ប្រើខ្សែកោង P-$1 ជាមួយ SHA-$2៖ កូអរដោនេ $3 បៃធ្វើឱ្យបណ្ណាល័យខ្លះមានបញ្ហា។",
  ],
  [/^WebCrypto, every JWT library$/, "WebCrypto និងបណ្ណាល័យ JWT ទាំងអស់"],
  [/^WebCrypto, most modern libraries$/, "WebCrypto និងបណ្ណាល័យទំនើបភាគច្រើន"],
  [/^WebCrypto, widely supported$/, "WebCrypto គាំទ្រយ៉ាងទូលំទូលាយ"],
  [
    /^alg is none: the token is unsigned and anyone can forge it\. Never accept it\.$/,
    "alg គឺ none៖ token គ្មានហត្ថលេខា ហើយអ្នកណាក៏អាចក្លែងបាន។ កុំទទួលវាឡើយ។",
  ],
  [/^alg is none: the token is unsigned and must be rejected by default\.$/, "alg គឺ none៖ token គ្មានហត្ថលេខា ហើយត្រូវបដិសេធតាមលំនាំដើម។"],
  [/^built into the curve \(SHA-(\d+) for Ed(\d+), SHAKE(\d+) for Ed(\d+)\)$/, "ភ្ជាប់ក្នុងខ្សែកោង (SHA-$1 សម្រាប់ Ed$2, SHAKE$3 សម្រាប់ Ed$4)"],
  [/^only the public key$/, "មានតែកូនសោសាធារណៈប៉ុណ្ណោះ"],
  [
    /^secp(\d+)k(\d+) is not in WebCrypto: only ES(\d+)K tools using @noble\/curves can use it\.$/,
    "secp$1k$2 មិនមានក្នុង WebCrypto៖ មានតែឧបករណ៍ ES$3K ដែលប្រើ @noble/curves ប៉ុណ្ណោះអាចប្រើវា។",
  ],
  [/^the same secret \(can also forge tokens\)$/, "សម្ងាត់ដូចគ្នា (ក៏អាចក្លែង token បានដែរ)"],
  [/^withheld: the JWS is not valid, so its content cannot be trusted$/, "បានទុកមិនបង្ហាញ៖ JWS មិនត្រឹមត្រូវ ដូច្នេះមិនអាចទុកចិត្តមាតិការបស់វាបានទេ"],

  // relative times, speed classes, catalogue words
  [new RegExp(E`^${DUR} ago$`), "$1 មុន"],
  [new RegExp(E`^in ${DUR}$`), "ក្នុង $1"],
  [/^very fast$/, "លឿនខ្លាំង"],
  [/^fast$/, "លឿន"],
  [/^medium$/, "មធ្យម"],
  [/^slow$/, "យឺត"],
  [/^(\d+) bits or more$/, "$1 ប៊ីត ឬច្រើនជាង"],
  [/^EC secp(\d+)k(\d+) key$/, "កូនសោ EC secp$1k$2"],
  [/^WebCrypto, common$/, "WebCrypto និងទូទៅ"],
  [/^WebCrypto, universal$/, "WebCrypto និងជាសកល"],
  [/^jti is present\.$/, "jti មាន។"],
  [/^Paste a JWT here in Postman\. It is not stored in this file\.$/, "បិទភ្ជាប់ JWT នៅទីនេះក្នុង Postman។ វាមិនត្រូវបានរក្សាទុកក្នុងឯកសារនេះទេ។"],
  [
    /^Issuer (\S+) \| JWKS (\S+) \| verify tokens with algorithm (\w+) and audience (.+)$/,
    "អ្នកចេញ $1 | JWKS $2 | ផ្ទៀងផ្ទាត់ token ជាមួយក្បួនដោះស្រាយ $3 និងអ្នកទទួល $4",
  ],

  [
    /^The payload has mock: true\. Never accept demo-key tokens in production\.$/,
    "payload មាន mock: true។ កុំទទួល token ដែលចុះហត្ថលេខាដោយកូនសោបង្ហាញក្នុងផលិតកម្មឡើយ។",
  ],
  [/^Encoding test only\. The signature was NOT verified\.$/, "ជាការសាកល្បងការអ៊ិនកូដប៉ុណ្ណោះ។ ហត្ថលេខាមិនត្រូវបានផ្ទៀងផ្ទាត់ទេ។"],
  [
    /^Header values were only decoded to search the set: the token was NOT verified\. Use a verification tool with the selected key\.$/,
    "តម្លៃ header ត្រូវបានឌិកូដតែដើម្បីស្វែងរកក្នុងសំណុំប៉ុណ្ណោះ៖ token មិនត្រូវបានផ្ទៀងផ្ទាត់ទេ។ សូមប្រើឧបករណ៍ផ្ទៀងផ្ទាត់ជាមួយកូនសោដែលបានជ្រើស។",
  ],
  [
    /^The certificate was only read\. Its signature, validity period, chain and revocation were NOT validated: do not treat the key as trusted because it was inside a certificate\.$/,
    "វិញ្ញាបនបត្រត្រូវបានអានតែប៉ុណ្ណោះ។ ហត្ថលេខា រយៈពេលសុពលភាព ខ្សែសង្វាក់ និងការដកហូតរបស់វាមិនត្រូវបានត្រួតពិនិត្យទេ៖ កុំចាត់ទុកកូនសោថាអាចទុកចិត្តបានដោយសារវាស្ថិតក្នុងវិញ្ញាបនបត្រ។",
  ],
  [
    /^The inner signature was NOT verified because no verification key was given\. The JWE only proves the content was not altered in transit; it does not prove who signed the inner token\.$/,
    "ហត្ថលេខាខាងក្នុងមិនត្រូវបានផ្ទៀងផ្ទាត់ទេ ព្រោះមិនបានផ្តល់កូនសោផ្ទៀងផ្ទាត់។ JWE បញ្ជាក់តែថាមាតិកាមិនត្រូវបានកែប្រែពេលបញ្ជូនប៉ុណ្ណោះ វាមិនបញ្ជាក់ថាអ្នកណាចុះហត្ថលេខា token ខាងក្នុងទេ។",
  ],
  [/^Key length equals the hash output size \(RFC (\d+) recommendation\)\.$/, "ប្រវែងកូនសោស្មើនឹងទំហំលទ្ធផលហ្វាស (ការណែនាំ RFC $1)។"],
  [new RegExp(E`^([\w-]+): Expired ${DUR} ago \(exp ${T}\)\.$`), "$1៖ ផុតកំណត់កាលពី $2 មុន (exp $3)។"],

  // OAuth simulation
  [
    new RegExp(E`^issued an access token \(expires in ${DUR}\) and a refresh token \(expires in ${DUR}\)$`),
    "បានចេញ access token (ផុតកំណត់ក្នុង $1) និង refresh token (ផុតកំណត់ក្នុង $2)",
  ],
  [/^access token accepted \((\d+) would be returned otherwise\)$/, "access token ត្រូវបានទទួលយក (បើមិនដូច្នោះនឹងត្រឡប់ $1)"],
  [
    /^new access token issued; the old refresh token is now spent and a new one was issued$/,
    "បានចេញ access token ថ្មី៖ refresh token ចាស់ត្រូវបានប្រើអស់ ហើយបានចេញថ្មីមួយ",
  ],
  [/^(\d+) Unauthorized: the session \(token family\) was revoked$/, "$1 Unauthorized៖ សម័យ (គ្រួសារ token) ត្រូវបានដកហូត"],
  [/^(\d+) Unauthorized: (.+)$/, "$1 Unauthorized៖ $2"],
  [/^(\d+) OK: signature, exp, aud and scope accepted$/, "$1 OK៖ ហត្ថលេខា exp aud និង scope ត្រូវបានទទួលយក"],
  [
    /^invalid_grant: refresh token reuse detected, the whole token family was revoked$/,
    "invalid_grant៖ រកឃើញការប្រើ refresh token ឡើងវិញ គ្រួសារ token ទាំងមូលត្រូវបានដកហូត",
  ],
  [/^invalid_grant: the token family was revoked$/, "invalid_grant៖ គ្រួសារ token ត្រូវបានដកហូត"],
  [/^the session and every token of its family were revoked$/, "សម័យ និង token ទាំងអស់នៃគ្រួសាររបស់វាត្រូវបានដកហូត"],
  [
    /^No PKCE: required for public clients and recommended for all \(RFC (\d+)\)\.$/,
    "គ្មាន PKCE៖ តម្រូវសម្រាប់អតិថិជនសាធារណៈ និងណែនាំសម្រាប់ទាំងអស់ (RFC $1)។",
  ],
  [
    /^Create state, nonce and a PKCE verifier; send only its SHA-256 challenge\.$/,
    "បង្កើត state, nonce និង PKCE verifier៖ ផ្ញើតែ SHA-256 challenge របស់វា។",
  ],
  [/^Redirect the user agent to the authorization endpoint\.$/, "ប្តូរទិសអ្នកប្រើទៅ authorization endpoint។"],
  [/^Log in and consent$/, "ចូល និងយល់ព្រម"],
  [/^The user authenticates at the server and approves the requested scopes\.$/, "អ្នកប្រើផ្ទៀងផ្ទាត់ខ្លួននៅម៉ាស៊ីនបម្រើ ហើយអនុម័ត scope ដែលបានស្នើ។"],
  [/^Redirect back with a single-use code that is valid for (\d+) seconds\.$/, "ប្តូរទិសត្រឡប់មកវិញជាមួយកូដប្រើម្តងដែលមានសុពលភាព $1 វិនាទី។"],
  [/^state matches the stored value\.$/, "state ត្រូវនឹងតម្លៃដែលបានរក្សាទុក។"],
  [/^Exchange the code at the token endpoint\.$/, "ដូរកូដនៅ token endpoint។"],
  [
    /^privateJwks holds SECRETS and is not saved anywhere: store it now\.$/,
    "privateJwks ផ្ទុកសម្ងាត់ ហើយមិនត្រូវបានរក្សាទុកទីណាទេ៖ សូមរក្សាទុកវាឥឡូវនេះ។",
  ],
  [/^Publish only publicJwks \(for example at (\S+?)\)\.$/, "ផ្សាយតែ publicJwks ប៉ុណ្ណោះ (ឧទាហរណ៍នៅ $1)។"],
  [
    /^Generated with the browser CSPRNG \(crypto\.getRandomValues\); shown once, never stored or logged\.$/,
    "បង្កើតដោយ CSPRNG របស់ browser (crypto.getRandomValues); បង្ហាញតែម្តង មិនរក្សាទុក ឬកត់ក្នុង log ឡើយ។",
  ],
  [/^OpenID Connect (Core|Discovery) section ([\d.]+)$/, "OpenID Connect $1 ផ្នែក $2"],
  [/^RFC (\d+)bis section ([\d.]+)$/, "RFC $1bis ផ្នែក $2"],
];

/** Translates one report sentence; returns the input unchanged when no rule applies. */
export function khSentence(s: string): string {
  if (!isKhmer() || !/[A-Za-z]/.test(s)) return s;
  for (const [re, kh] of RULES) if (re.test(s)) return s.replace(re, kh);
  // several sentences in one value: translate each one that has a rule
  const parts = s.split(/(?<=[.។]) (?=[A-Za-z])/);
  if (parts.length > 1) {
    const done = parts.map((p) =>
      RULES.find(([re]) => re.test(p)) ? p.replace(RULES.find(([re]) => re.test(p))![0], RULES.find(([re]) => re.test(p))![1]) : p,
    );
    if (done.some((p, i) => p !== parts[i])) return done.join(" ");
  }
  return s;
}

/** A sentence rule first; otherwise the known headings and lines of the family, line by line. */
const khText = (s: string): string => {
  const ruled = khSentence(s);
  return ruled !== s
    ? ruled
    : s
        .split("\n")
        .map((l) => khKnownLine(l) ?? l)
        .join("\n");
};

const walk = (v: unknown): unknown => {
  if (typeof v === "string") return khText(v);
  if (Array.isArray(v)) return v.map(walk);
  if (v && typeof v === "object") {
    // a reference entry shown in English keeps its English term and text
    const english = "en" in v;
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [
        k,
        english && (k === "en" || k === "term") ? (typeof x === "string" ? khSentence(x) : x) : walk(x),
      ]),
    );
  }
  return v;
};

/** Khmer mode only: translates the fixed sentences of a JSON report. Anything that is not a JSON report is returned as is. */
export function khReport<T>(out: T): T {
  if (!isKhmer() || !out || typeof out !== "object") return out;
  if (!(out instanceof TextOut)) return out instanceof FileOut || out instanceof Blob ? out : (walk(out) as T);
  if (out.mime !== "application/json") return out;
  try {
    const json = JSON.parse(out.text);
    const next = JSON.stringify(walk(json), null, 2) + "\n";
    if (next === JSON.stringify(json, null, 2) + "\n") return out;
    return new TextOut(next, out.filename, out.mime, out.meta, out.batchItems) as unknown as T;
  } catch {
    return out;
  }
}
