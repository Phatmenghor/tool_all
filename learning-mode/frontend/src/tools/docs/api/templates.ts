/* Group-level documentation templates of the API Tools (EN + KH). Tool-specific text comes from each ApiTool; these supply what is
 * shared by the tools of one group: purpose, steps, best practice, a typical error, security note, verify command and official links. */
import type { DocLink, DocText } from "../types";

const p = (en: string, kh: string): DocText => ({ en, kh });
const link = (en: string, kh: string, url: string): DocLink => ({ label: p(en, kh), url });

export interface GroupTemplate {
  purpose: DocText;
  step: DocText;
  bestPractice: DocText;
  errorProblem: DocText;
  errorCause: DocText;
  errorFix: DocText;
  security: DocText;
  verifyLabel: DocText;
  verifyCommand: string;
  links: DocLink[];
  related: string;
}

const RFC9110 = link("RFC 9110: HTTP Semantics", "RFC 9110៖ ន័យវិទ្យា HTTP", "https://www.rfc-editor.org/rfc/rfc9110");
const MDN_HTTP = link("MDN: HTTP", "MDN៖ HTTP", "https://developer.mozilla.org/en-US/docs/Web/HTTP");
const OAS = link("OpenAPI Specification 3.1", "លក្ខណៈបច្ចេកទេស OpenAPI 3.1", "https://spec.openapis.org/oas/v3.1.0");
const CURL_DOC = link("curl documentation", "ឯកសារ curl", "https://curl.se/docs/manpage.html");
const OWASP = link(
  "OWASP API Security Top 10 (2023)",
  "OWASP API Security Top 10 (2023)",
  "https://owasp.org/API-Security/editions/2023/en/0x11-t10/",
);

export const GROUP_TEMPLATES: Record<string, GroupTemplate> = {
  "api-request-and-testing": {
    purpose: p(
      "Build, send, validate and compare HTTP API requests and responses directly from your browser.",
      "បង្កើត ផ្ញើ ផ្ទៀងផ្ទាត់ និងប្រៀបធៀបសំណើ និងការឆ្លើយតប HTTP API ដោយផ្ទាល់ពីកម្មវិធីរុករករបស់អ្នក។",
    ),
    step: p(
      "Fill in the method, URL, headers and body (or paste a cURL command), tick Dry run to preview first, then run the tool.",
      "បំពេញវិធីសាស្ត្រ URL ក្បាល និងខ្លឹមសារ (ឬបិទភ្ជាប់ពាក្យបញ្ជា cURL) ធីក Dry run ដើម្បីមើលជាមុន បន្ទាប់មកដំណើរការឧបករណ៍។",
    ),
    bestPractice: p(
      "Start with Dry run, test against a staging server with a throw-away token, and keep real secrets out of saved samples.",
      "ចាប់ផ្ដើមដោយ Dry run សាកល្បងលើម៉ាស៊ីនមេ staging ជាមួយ token បណ្ដោះអាសន្ន ហើយកុំទុកសម្ងាត់ពិតក្នុងគំរូដែលរក្សាទុក។",
    ),
    errorProblem: p(
      "The request fails with a network or CORS error although the server is up.",
      "សំណើបរាជ័យដោយមានកំហុសបណ្ដាញ ឬ CORS ទោះម៉ាស៊ីនមេដំណើរការ។",
    ),
    errorCause: p(
      "Browsers only let a page read a cross-origin answer when the server sends Access-Control-Allow-Origin; https pages also cannot call plain http servers.",
      "កម្មវិធីរុករកអនុញ្ញាតឱ្យអានចម្លើយឆ្លងដែនតែនៅពេលម៉ាស៊ីនមេផ្ញើ Access-Control-Allow-Origin ហើយទំព័រ https មិនអាចហៅម៉ាស៊ីន http ធម្មតាបានទេ។",
    ),
    errorFix: p(
      "Run the equivalent cURL command shown in the result from a terminal, or enable CORS for your origin on the server.",
      "ដំណើរការពាក្យបញ្ជា cURL ស្មើគ្នាដែលបង្ហាញក្នុងលទ្ធផលពី terminal ឬបើក CORS សម្រាប់ origin របស់អ្នកលើម៉ាស៊ីនមេ។",
    ),
    security: p(
      "Requests leave your browser straight to the target; Learning Mode servers never see them. Tokens and bodies are not stored, not logged and not put in share links.",
      "សំណើចេញពីកម្មវិធីរុករករបស់អ្នកទៅគោលដៅដោយផ្ទាល់ ម៉ាស៊ីនមេ Learning Mode មិនឃើញវាទេ។ Token និងខ្លឹមសារមិនត្រូវបានរក្សាទុក កត់ត្រា ឬដាក់ក្នុងតំណចែករំលែកទេ។",
    ),
    verifyLabel: p("Reproduce the request from a terminal", "ផលិតសំណើឡើងវិញពី terminal"),
    verifyCommand: "curl -i https://httpbin.org/get",
    links: [RFC9110, MDN_HTTP, CURL_DOC],
    related: "rest-api-client",
  },
  "http-tools": {
    purpose: p(
      "Parse, build and check HTTP headers, cookies, status codes, caching, ranges and negotiation according to the RFCs.",
      "ញែក បង្កើត និងពិនិត្យក្បាល HTTP ខូគី កូដស្ថានភាព ការ cache ជួរ និងការចរចា តាម RFC។",
    ),
    step: p(
      "Paste the headers or fill the form, choose the options and run the tool; the result lists each header with its meaning and any problem.",
      "បិទភ្ជាប់ក្បាល ឬបំពេញទម្រង់ ជ្រើសជម្រើស ហើយដំណើរការឧបករណ៍ លទ្ធផលបង្ហាញក្បាលនីមួយៗជាមួយអត្ថន័យ និងបញ្ហា។",
    ),
    bestPractice: p(
      "Compare the output with the response of your real server (`curl -I`) and keep one canonical casing for header names.",
      "ប្រៀបធៀបលទ្ធផលជាមួយការឆ្លើយតបនៃម៉ាស៊ីនមេពិត (`curl -I`) ហើយប្រើអក្សរធំតូចតែមួយសម្រាប់ឈ្មោះក្បាល។",
    ),
    errorProblem: p("A header is reported as invalid.", "ក្បាលមួយត្រូវបានរាយការណ៍ថាមិនត្រឹមត្រូវ។"),
    errorCause: p(
      "Header names must be RFC 9110 tokens and values must not contain control characters or bare line breaks.",
      "ឈ្មោះក្បាលត្រូវតែជា token តាម RFC 9110 ហើយតម្លៃមិនត្រូវមានតួអក្សរបញ្ជា ឬការបំបែកបន្ទាត់ទទេរទេ។",
    ),
    errorFix: p("Remove spaces from the name and strip control characters from the value.", "លុបចន្លោះចេញពីឈ្មោះ និងលុបតួអក្សរបញ្ជាចេញពីតម្លៃ។"),
    security: p(
      "Header and cookie values may hold session secrets: everything is processed locally and never stored or logged.",
      "តម្លៃក្បាល និងខូគីអាចមានសម្ងាត់សម័យ៖ អ្វីៗត្រូវបានដំណើរការក្នុងម៉ាស៊ីន ហើយមិនត្រូវបានរក្សាទុក ឬកត់ត្រាទេ។",
    ),
    verifyLabel: p("Inspect the real headers", "ពិនិត្យក្បាលពិត"),
    verifyCommand: "curl -sI https://example.com",
    links: [RFC9110, link("RFC 9111: HTTP Caching", "RFC 9111៖ HTTP Caching", "https://www.rfc-editor.org/rfc/rfc9111"), MDN_HTTP],
    related: "http-headers-reference",
  },
  "curl-tools": {
    purpose: p(
      "Parse cURL commands once and turn them into code for many languages, or build cURL from other request formats.",
      "ញែកពាក្យបញ្ជា cURL ម្ដង ហើយបម្លែងវាជាកូដសម្រាប់ភាសាច្រើន ឬបង្កើត cURL ពីទម្រង់សំណើផ្សេងទៀត។",
    ),
    step: p(
      "Paste a cURL command (or the source request), pick the target language and options, and copy the generated code.",
      "បិទភ្ជាប់ពាក្យបញ្ជា cURL (ឬសំណើប្រភព) ជ្រើសភាសាគោលដៅ និងជម្រើស ហើយចម្លងកូដដែលបានបង្កើត។",
    ),
    bestPractice: p(
      "Keep secrets as placeholders or environment variables in the generated code and review it before committing.",
      "រក្សាសម្ងាត់ជា placeholder ឬអថេរបរិស្ថានក្នុងកូដដែលបានបង្កើត ហើយពិនិត្យមុនពេល commit។",
    ),
    errorProblem: p("The command is rejected or a flag is ignored.", "ពាក្យបញ្ជាត្រូវបានបដិសេធ ឬជម្រើសមួយត្រូវបានមិនអើពើ។"),
    errorCause: p(
      "The parser reads one curl command only: shell operators, substitutions and flags with no request meaning are reported as warnings.",
      "ឧបករណ៍ញែកអានតែពាក្យបញ្ជា curl មួយ៖ ប្រតិបត្តិករ shell ការជំនួស និងជម្រើសដែលគ្មានអត្ថន័យសំណើត្រូវបានរាយការណ៍ជាការព្រមាន។",
    ),
    errorFix: p("Paste a single curl command and read the warnings list.", "បិទភ្ជាប់ពាក្យបញ្ជា curl តែមួយ ហើយអានបញ្ជីការព្រមាន។"),
    security: p(
      "Commands are parsed as text only and never executed; Authorization values and passwords are replaced by placeholders by default.",
      "ពាក្យបញ្ជាត្រូវបានញែកជាអត្ថបទប៉ុណ្ណោះ ហើយមិនដែលត្រូវបានប្រតិបត្តិទេ តម្លៃ Authorization និងពាក្យសម្ងាត់ត្រូវបានជំនួសដោយ placeholder តាមលំនាំដើម។",
    ),
    verifyLabel: p("Check your curl version and the command", "ពិនិត្យកំណែ curl និងពាក្យបញ្ជា"),
    verifyCommand: "curl --version",
    links: [CURL_DOC, link("Everything curl", "Everything curl", "https://everything.curl.dev/")],
    related: "curl-command-reference",
  },
  "api-authentication-and-authorization": {
    purpose: p(
      "Create and check authentication material: Basic and Bearer headers, API keys, OAuth 1.0a/2.0 requests, signatures and token lifetimes.",
      "បង្កើត និងពិនិត្យសម្ភារៈផ្ទៀងផ្ទាត់៖ ក្បាល Basic និង Bearer សោ API សំណើ OAuth 1.0a/2.0 ហត្ថលេខា និងអាយុ token។",
    ),
    step: p(
      "Enter test credentials (never production secrets), choose the scheme and run the tool; copy the header or request it builds.",
      "បញ្ចូលព័ត៌មានសាកល្បង (កុំប្រើសម្ងាត់ផលិតកម្ម) ជ្រើសគ្រោងការណ៍ ហើយដំណើរការឧបករណ៍ ចម្លងក្បាល ឬសំណើដែលវាបង្កើត។",
    ),
    bestPractice: p(
      "Use short-lived test tokens, rotate anything you pasted into a web page, and send secrets only over HTTPS.",
      "ប្រើ token សាកល្បងអាយុខ្លី ប្តូរអ្វីដែលអ្នកបានបិទភ្ជាប់ក្នុងទំព័របណ្ដាញ ហើយផ្ញើសម្ងាត់តាម HTTPS ប៉ុណ្ណោះ។",
    ),
    errorProblem: p("The server answers 401 or 403 with the generated header.", "ម៉ាស៊ីនមេឆ្លើយ 401 ឬ 403 ជាមួយក្បាលដែលបានបង្កើត។"),
    errorCause: p(
      "Wrong scheme, wrong scope, expired token, clock skew in a signature, or credentials sent to a different realm.",
      "គ្រោងការណ៍ខុស វិសាលភាពខុស token ផុតកំណត់ ម៉ោងមិនត្រូវគ្នាក្នុងហត្ថលេខា ឬព័ត៌មានផ្ញើទៅ realm ផ្សេង។",
    ),
    errorFix: p(
      "Compare the header with the provider documentation, check exp/scope and the signature base string shown in the result.",
      "ប្រៀបធៀបក្បាលជាមួយឯកសារអ្នកផ្ដល់សេវា ពិនិត្យ exp/scope និងខ្សែមូលដ្ឋានហត្ថលេខាដែលបង្ហាញក្នុងលទ្ធផល។",
    ),
    security: p(
      "These tools handle secrets: they run only in your browser, store nothing, are excluded from history and share links, and are never logged.",
      "ឧបករណ៍ទាំងនេះដោះស្រាយសម្ងាត់៖ ដំណើរការតែក្នុងកម្មវិធីរុករក មិនរក្សាទុកអ្វី ត្រូវបានដកចេញពីប្រវត្តិ និងតំណចែករំលែក ហើយមិនត្រូវបានកត់ត្រាទេ។",
    ),
    verifyLabel: p("Try the header against a test endpoint", "សាកល្បងក្បាលលើចំណុចសាកល្បង"),
    verifyCommand: "curl -i -H 'Authorization: Bearer <TOKEN>' https://httpbin.org/bearer",
    links: [
      link("RFC 6750: Bearer Token Usage", "RFC 6750៖ ការប្រើ Bearer Token", "https://www.rfc-editor.org/rfc/rfc6750"),
      link("RFC 6749: OAuth 2.0", "RFC 6749៖ OAuth 2.0", "https://www.rfc-editor.org/rfc/rfc6749"),
      RFC9110,
    ],
    related: "http-authentication-reference",
  },
  "openapi-and-swagger-tools": {
    purpose: p(
      "Edit, validate, lint, compare, convert and document OpenAPI 3.x and Swagger 2.0 specifications locally.",
      "កែសម្រួល ផ្ទៀងផ្ទាត់ lint ប្រៀបធៀប បម្លែង និងចងក្រងឯកសារលក្ខណៈបច្ចេកទេស OpenAPI 3.x និង Swagger 2.0 ក្នុងម៉ាស៊ីន។",
    ),
    step: p(
      "Paste an OpenAPI or Swagger document (JSON or YAML), choose the options and run; the result shows findings with JSON-pointer locations.",
      "បិទភ្ជាប់ឯកសារ OpenAPI ឬ Swagger (JSON ឬ YAML) ជ្រើសជម្រើស ហើយដំណើរការ លទ្ធផលបង្ហាញលទ្ធផលជាមួយទីតាំង JSON-pointer។",
    ),
    bestPractice: p(
      "Keep the specification in version control and run the validator and breaking-change check in CI before every release.",
      "រក្សាលក្ខណៈបច្ចេកទេសក្នុង version control ហើយដំណើរការ validator និងការពិនិត្យការផ្លាស់ប្ដូរបំបែកក្នុង CI មុនការចេញផ្សាយនីមួយៗ។",
    ),
    errorProblem: p("The document cannot be read or a $ref is unresolved.", "មិនអាចអានឯកសារ ឬ $ref មិនត្រូវបានដោះស្រាយ។"),
    errorCause: p(
      "Invalid JSON/YAML, a typo in a $ref path, or an external reference: external files and URLs are never fetched.",
      "JSON/YAML មិនត្រឹមត្រូវ កំហុសក្នុងផ្លូវ $ref ឬឯកសារយោងខាងក្រៅ៖ ឯកសារ និង URL ខាងក្រៅមិនត្រូវបានទាញយកទេ។",
    ),
    errorFix: p(
      "Fix the syntax and inline external definitions into the pasted document.",
      "កែវាក្យសម្ពន្ធ ហើយបញ្ចូលនិយមន័យខាងក្រៅទៅក្នុងឯកសារដែលបានបិទភ្ជាប់។",
    ),
    security: p(
      "The specification is processed locally; `$ref` targets are never fetched, so a hostile document cannot make the tool call an internal address.",
      "លក្ខណៈបច្ចេកទេសត្រូវបានដំណើរការក្នុងម៉ាស៊ីន គោលដៅ `$ref` មិនត្រូវបានទាញយកទេ ដូច្នេះឯកសារអាក្រក់មិនអាចធ្វើឱ្យឧបករណ៍ហៅអាសយដ្ឋានខាងក្នុងបានទេ។",
    ),
    verifyLabel: p("Validate with the reference tooling", "ផ្ទៀងផ្ទាត់ជាមួយឧបករណ៍យោង"),
    verifyCommand: "npx @redocly/cli lint openapi.yaml",
    links: [OAS, link("OpenAPI Specification 2.0", "OpenAPI Specification 2.0", "https://swagger.io/specification/v2/")],
    related: "openapi-reference",
  },
  "api-collection-and-workspace-tools": {
    purpose: p(
      "View, convert, merge and validate Postman, Insomnia, Bruno, Thunder Client, HTTP-file and HAR collections.",
      "មើល បម្លែង បញ្ចូលគ្នា និងផ្ទៀងផ្ទាត់បណ្ដុំ Postman, Insomnia, Bruno, Thunder Client, ឯកសារ HTTP និង HAR។",
    ),
    step: p(
      "Paste the exported collection or environment file, choose the target format or action, and run the tool.",
      "បិទភ្ជាប់ឯកសារបណ្ដុំ ឬបរិស្ថានដែលបាននាំចេញ ជ្រើសទម្រង់គោលដៅ ឬសកម្មភាព ហើយដំណើរការឧបករណ៍។",
    ),
    bestPractice: p(
      "Export without secrets, keep environment secrets out of the collection file, and review the conversion warnings.",
      "នាំចេញដោយគ្មានសម្ងាត់ កុំទុកសម្ងាត់បរិស្ថានក្នុងឯកសារបណ្ដុំ ហើយពិនិត្យការព្រមានអំពីការបម្លែង។",
    ),
    errorProblem: p("Some request parts are missing after conversion.", "ផ្នែកសំណើមួយចំនួនបាត់បន្ទាប់ពីការបម្លែង។"),
    errorCause: p(
      "Formats differ: scripts, vendor extensions and some auth types have no equivalent in the target format.",
      "ទម្រង់ខុសគ្នា៖ ស្គ្រីប ផ្នែកបន្ថែមអ្នកលក់ និងប្រភេទ auth មួយចំនួនគ្មានសមមូលក្នុងទម្រង់គោលដៅទេ។",
    ),
    errorFix: p(
      "Read the warnings list; recreate unsupported parts by hand in the target tool.",
      "អានបញ្ជីការព្រមាន បង្កើតផ្នែកដែលមិនគាំទ្រឡើងវិញដោយដៃក្នុងឧបករណ៍គោលដៅ។",
    ),
    security: p(
      "Collections often contain tokens: secret values are masked by default, nothing is stored, and scripts inside collections are shown but never executed.",
      "បណ្ដុំច្រើនមាន token៖ តម្លៃសម្ងាត់ត្រូវបានបិទបាំងតាមលំនាំដើម មិនរក្សាទុកអ្វី ហើយស្គ្រីបក្នុងបណ្ដុំត្រូវបានបង្ហាញ តែមិនត្រូវបានប្រតិបត្តិទេ។",
    ),
    verifyLabel: p("Run the collection with Newman", "ដំណើរការបណ្ដុំជាមួយ Newman"),
    verifyCommand: "npx newman run collection.json",
    links: [
      link(
        "Postman Collection Format v2.1",
        "ទម្រង់ Postman Collection v2.1",
        "https://schema.postman.com/json/collection/v2.1.0/docs/index.html",
      ),
    ],
    related: "postman-collection-viewer",
  },
  "rest-api-design-tools": {
    purpose: p(
      "Design REST resources, routes, bodies, errors, pagination and idempotency following common conventions and RFCs.",
      "រចនា resource ផ្លូវ ខ្លឹមសារ កំហុស ការបែងទំព័រ និង idempotency របស់ REST តាមអនុសញ្ញាទូទៅ និង RFC។",
    ),
    step: p(
      "Describe the resource or paste your endpoint list, choose the options, and run; copy the generated design or findings.",
      "រៀបរាប់ resource ឬបិទភ្ជាប់បញ្ជី endpoint ជ្រើសជម្រើស ហើយដំណើរការ ចម្លងការរចនា ឬលទ្ធផលដែលបានបង្កើត។",
    ),
    bestPractice: p(
      "Use plural nouns, stable identifiers, consistent errors (RFC 9457) and document every status code you return.",
      "ប្រើនាមពហុវចនៈ អត្តសញ្ញាណស្ថិរភាព កំហុសស៊ីសង្វាក់ (RFC 9457) ហើយចងក្រងកូដស្ថានភាពទាំងអស់ដែលអ្នកត្រឡប់។",
    ),
    errorProblem: p("The checker flags a rule your API breaks on purpose.", "ឧបករណ៍ពិនិត្យសម្គាល់ច្បាប់ដែល API របស់អ្នកបំពានដោយចេតនា។"),
    errorCause: p("The rules are conventions, not laws; legacy APIs often differ.", "ច្បាប់ទាំងនេះជាអនុសញ្ញា មិនមែនច្បាប់ទេ API ចាស់ជារឿយៗខុស។"),
    errorFix: p(
      "Keep the deviation, document it, and apply the rule to new endpoints.",
      "រក្សាភាពខុសគ្នា ចងក្រងវា ហើយអនុវត្តច្បាប់លើ endpoint ថ្មី។",
    ),
    security: p("All design work happens locally; nothing is sent anywhere.", "ការរចនាទាំងអស់ធ្វើក្នុងម៉ាស៊ីន គ្មានអ្វីត្រូវបានផ្ញើទៅទីណាទេ។"),
    verifyLabel: p("Lint the contract", "Lint កិច្ចសន្យា"),
    verifyCommand: "npx @stoplight/spectral-cli lint openapi.yaml",
    links: [link("RFC 9457: Problem Details", "RFC 9457៖ Problem Details", "https://www.rfc-editor.org/rfc/rfc9457"), RFC9110],
    related: "rest-api-reference",
  },
  "graphql-tools": {
    purpose: p(
      "Parse, format, validate, compare and mock GraphQL queries and schemas with the official graphql-js library.",
      "ញែក រៀបចំទម្រង់ ផ្ទៀងផ្ទាត់ ប្រៀបធៀប និង mock សំណួរ និង schema GraphQL ដោយប្រើបណ្ណាល័យផ្លូវការ graphql-js។",
    ),
    step: p(
      "Paste the query or SDL schema, set the options and run; errors show line and column.",
      "បិទភ្ជាប់សំណួរ ឬ schema SDL កំណត់ជម្រើស ហើយដំណើរការ កំហុសបង្ហាញបន្ទាត់ និងជួរឈរ។",
    ),
    bestPractice: p(
      "Validate queries against the schema in CI, limit depth and complexity on the server, and disable introspection in production if you do not need it.",
      "ផ្ទៀងផ្ទាត់សំណួរតាម schema ក្នុង CI កំណត់ជម្រៅ និងភាពស្មុគស្មាញលើម៉ាស៊ីនមេ ហើយបិទ introspection ក្នុងផលិតកម្មប្រសិនបើមិនត្រូវការ។",
    ),
    errorProblem: p("Validation fails with 'Cannot query field'.", "ការផ្ទៀងផ្ទាត់បរាជ័យជាមួយ 'Cannot query field'។"),
    errorCause: p(
      "The field is not in the pasted schema or the type name is misspelled.",
      "វាលមិនមាននៅក្នុង schema ដែលបានបិទភ្ជាប់ ឬឈ្មោះប្រភេទសរសេរខុស។",
    ),
    errorFix: p("Add the field to the schema or fix the spelling.", "បន្ថែមវាលទៅ schema ឬកែការសរសេរ។"),
    security: p(
      "Queries and schemas stay in your browser; requests are only sent by tools marked as sending.",
      "សំណួរ និង schema នៅក្នុងកម្មវិធីរុករករបស់អ្នក សំណើត្រូវបានផ្ញើដោយឧបករណ៍ដែលសម្គាល់ថាផ្ញើប៉ុណ្ណោះ។",
    ),
    verifyLabel: p("Send the query with curl", "ផ្ញើសំណួរជាមួយ curl"),
    verifyCommand:
      "curl -s -X POST -H 'Content-Type: application/json' -d '{\"query\":\"{ __typename }\"}' https://countries.trevorblades.com/",
    links: [
      link("GraphQL Specification", "លក្ខណៈបច្ចេកទេស GraphQL", "https://spec.graphql.org/"),
      link("graphql.org Learn", "graphql.org Learn", "https://graphql.org/learn/"),
    ],
    related: "graphql-reference",
  },
  "soap-and-xml-api-tools": {
    purpose: p(
      "Build and check SOAP 1.1/1.2 envelopes, WSDL documents, XML-RPC and JSON-RPC requests.",
      "បង្កើត និងពិនិត្យ envelope SOAP 1.1/1.2 ឯកសារ WSDL សំណើ XML-RPC និង JSON-RPC។",
    ),
    step: p(
      "Paste the XML or fill the form, choose the SOAP version and run the tool.",
      "បិទភ្ជាប់ XML ឬបំពេញទម្រង់ ជ្រើសកំណែ SOAP ហើយដំណើរការឧបករណ៍។",
    ),
    bestPractice: p(
      "Validate the envelope against the WSDL, send the right SOAPAction, and never accept DTDs from untrusted XML.",
      "ផ្ទៀងផ្ទាត់ envelope តាម WSDL ផ្ញើ SOAPAction ត្រឹមត្រូវ ហើយកុំទទួល DTD ពី XML ដែលមិនទុកចិត្ត។",
    ),
    errorProblem: p("The server answers with a SOAP Fault.", "ម៉ាស៊ីនមេឆ្លើយតបដោយ SOAP Fault។"),
    errorCause: p(
      "Wrong namespace, missing SOAPAction, or a body that does not match the operation.",
      "namespace ខុស ខ្វះ SOAPAction ឬខ្លឹមសារមិនត្រូវនឹងប្រតិបត្តិការ។",
    ),
    errorFix: p(
      "Compare with the WSDL operation and read the Fault code and reason.",
      "ប្រៀបធៀបជាមួយប្រតិបត្តិការ WSDL ហើយអានកូដ និងមូលហេតុនៃ Fault។",
    ),
    security: p(
      "DOCTYPE and external entities are rejected, so pasted XML cannot read local files or call internal addresses.",
      "DOCTYPE និង external entity ត្រូវបានបដិសេធ ដូច្នេះ XML ដែលបានបិទភ្ជាប់មិនអាចអានឯកសារក្នុងម៉ាស៊ីន ឬហៅអាសយដ្ឋានខាងក្នុងបានទេ។",
    ),
    verifyLabel: p("Send the envelope with curl", "ផ្ញើ envelope ជាមួយ curl"),
    verifyCommand: "curl -s -H 'Content-Type: text/xml; charset=utf-8' -H 'SOAPAction: \"\"' -d @request.xml https://example.com/service",
    links: [
      link("SOAP 1.2 Part 1", "SOAP 1.2 Part 1", "https://www.w3.org/TR/soap12-part1/"),
      link("WSDL 1.1", "WSDL 1.1", "https://www.w3.org/TR/wsdl"),
    ],
    related: "soap-reference",
  },
  "webhook-tools": {
    purpose: p(
      "Build, sign, verify and simulate webhook deliveries. Local inspectors only: a browser cannot receive inbound requests.",
      "បង្កើត ចុះហត្ថលេខា ផ្ទៀងផ្ទាត់ និងក្លែងធ្វើការដឹកជញ្ជូន webhook។ ជាអ្នកត្រួតពិនិត្យក្នុងម៉ាស៊ីនតែប៉ុណ្ណោះ៖ កម្មវិធីរុករកមិនអាចទទួលសំណើចូលបានទេ។",
    ),
    step: p(
      "Paste a captured request or fill the form, set the secret (test value) and run; the result shows the signature check or the request to send.",
      "បិទភ្ជាប់សំណើដែលបានចាប់ ឬបំពេញទម្រង់ កំណត់សម្ងាត់ (តម្លៃសាកល្បង) ហើយដំណើរការ លទ្ធផលបង្ហាញការពិនិត្យហត្ថលេខា ឬសំណើដែលត្រូវផ្ញើ។",
    ),
    bestPractice: p(
      "Verify signatures over the raw body with a constant-time comparison, check the timestamp, answer 2xx quickly and process asynchronously.",
      "ផ្ទៀងផ្ទាត់ហត្ថលេខាលើ raw body ដោយប្រៀបធៀបពេលវេលាថេរ ពិនិត្យ timestamp ឆ្លើយ 2xx ឱ្យលឿន ហើយដំណើរការអសមកាល។",
    ),
    errorProblem: p("The signature never matches.", "ហត្ថលេខាមិនដែលត្រូវគ្នា។"),
    errorCause: p(
      "The body was re-serialised before hashing, the wrong secret was used, or the header prefix differs.",
      "ខ្លឹមសារត្រូវបាន serialise ឡើងវិញមុន hash ប្រើសម្ងាត់ខុស ឬបុព្វបទក្បាលខុស។",
    ),
    errorFix: p(
      "Hash the exact raw bytes received and compare with the provider's documented format.",
      "Hash បៃដើមដែលបានទទួល ហើយប្រៀបធៀបជាមួយទម្រង់ដែលអ្នកផ្ដល់សេវាចងក្រង។",
    ),
    security: p(
      "Webhook secrets and payloads are processed locally, never stored or logged, and excluded from history and share links.",
      "សម្ងាត់ និង payload របស់ webhook ត្រូវបានដំណើរការក្នុងម៉ាស៊ីន មិនរក្សាទុក ឬកត់ត្រា ហើយត្រូវបានដកចេញពីប្រវត្តិ និងតំណចែករំលែក។",
    ),
    verifyLabel: p("Post a test payload with curl", "ផ្ញើ payload សាកល្បងជាមួយ curl"),
    verifyCommand: "curl -i -X POST -H 'Content-Type: application/json' -d '{\"event\":\"test\"}' https://example.com/webhook",
    links: [
      link(
        "GitHub: Validating webhook deliveries",
        "GitHub៖ ការផ្ទៀងផ្ទាត់ webhook",
        "https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries",
      ),
      link("Stripe webhook signatures", "ហត្ថលេខា webhook របស់ Stripe", "https://docs.stripe.com/webhooks#verify-events"),
    ],
    related: "webhook-reference",
  },
  "websocket-and-real-time-api-tools": {
    purpose: p(
      "Connect to WebSocket and SSE endpoints and encode/decode Socket.IO, STOMP and MQTT-over-WebSocket messages.",
      "ភ្ជាប់ទៅ endpoint WebSocket និង SSE ហើយអ៊ិនកូដ/ឌីកូដសារ Socket.IO, STOMP និង MQTT លើ WebSocket។",
    ),
    step: p(
      "Enter the ws:// or wss:// URL and messages (or paste captured traffic), use Dry run to see the plan, then connect.",
      "បញ្ចូល URL ws:// ឬ wss:// និងសារ (ឬបិទភ្ជាប់ចរាចរណ៍ដែលបានចាប់) ប្រើ Dry run ដើម្បីមើលផែនការ បន្ទាប់មកភ្ជាប់។",
    ),
    bestPractice: p(
      "Use wss://, authenticate with a short-lived token and implement reconnection with exponential backoff and jitter.",
      "ប្រើ wss:// ផ្ទៀងផ្ទាត់ដោយ token អាយុខ្លី ហើយអនុវត្តការភ្ជាប់ឡើងវិញដោយ backoff អិចស្ប៉ូណង់ស្យែល និង jitter។",
    ),
    errorProblem: p("The connection closes immediately (code 1006).", "ការតភ្ជាប់បិទភ្លាម (កូដ 1006)។"),
    errorCause: p(
      "The server rejected the handshake (origin, auth, subprotocol) or the page is https and the URL is ws://.",
      "ម៉ាស៊ីនមេបដិសេធ handshake (origin, auth, subprotocol) ឬទំព័រជា https ហើយ URL ជា ws://។",
    ),
    errorFix: p(
      "Use wss://, check the server's allowed origins and the requested subprotocol.",
      "ប្រើ wss:// ពិនិត្យ origin ដែលអនុញ្ញាត និង subprotocol ដែលបានស្នើ។",
    ),
    security: p(
      "Messages and tokens stay in the browser; browsers cannot set custom WebSocket headers, so never put long-lived secrets in the URL.",
      "សារ និង token នៅក្នុងកម្មវិធីរុករក កម្មវិធីរុករកមិនអាចកំណត់ក្បាល WebSocket ផ្ទាល់ខ្លួនបានទេ ដូច្នេះកុំដាក់សម្ងាត់រយៈពេលវែងក្នុង URL។",
    ),
    verifyLabel: p("Connect from a terminal", "ភ្ជាប់ពី terminal"),
    verifyCommand: "websocat wss://echo.websocket.org",
    links: [
      link("RFC 6455: The WebSocket Protocol", "RFC 6455៖ ពិធីសារ WebSocket", "https://www.rfc-editor.org/rfc/rfc6455"),
      link("MDN: WebSocket API", "MDN៖ WebSocket API", "https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API"),
    ],
    related: "websocket-reference",
  },
  "grpc-and-protocol-buffers": {
    purpose: p(
      "Work with .proto schemas, the protobuf wire format, gRPC metadata and grpcurl commands. Native gRPC is not possible from a browser; only gRPC-Web.",
      "ធ្វើការជាមួយ schema .proto ទម្រង់ wire របស់ protobuf metadata gRPC និងពាក្យបញ្ជា grpcurl។ gRPC ដើមមិនអាចធ្វើពីកម្មវិធីរុករកបានទេ មានតែ gRPC-Web។",
    ),
    step: p(
      "Paste the .proto text or the message, set the options and run; copy the grpcurl command when you need a real call.",
      "បិទភ្ជាប់អត្ថបទ .proto ឬសារ កំណត់ជម្រើស ហើយដំណើរការ ចម្លងពាក្យបញ្ជា grpcurl នៅពេលអ្នកត្រូវការហៅពិត។",
    ),
    bestPractice: p(
      "Never reuse or renumber field numbers; reserve removed fields and names.",
      "កុំប្រើឡើងវិញ ឬប្តូរលេខវាល ត្រូវ reserve វាល និងឈ្មោះដែលបានលុប។",
    ),
    errorProblem: p("The schema fails to parse.", "schema មិនអាចញែកបាន។"),
    errorCause: p(
      "Missing semicolon, duplicate field number or a reserved range (19000-19999).",
      "ខ្វះសញ្ញា ; លេខវាលស្ទួន ឬជួរ reserved (19000-19999)។",
    ),
    errorFix: p("Follow the line and column in the message.", "តាមបន្ទាត់ និងជួរឈរក្នុងសារ។"),
    security: p(
      "Schemas and messages are processed locally; gRPC-Web calls go from your browser directly to the server.",
      "schema និងសារត្រូវបានដំណើរការក្នុងម៉ាស៊ីន ការហៅ gRPC-Web ចេញពីកម្មវិធីរុករកទៅម៉ាស៊ីនមេដោយផ្ទាល់។",
    ),
    verifyLabel: p("List services with grpcurl", "រាយសេវាជាមួយ grpcurl"),
    verifyCommand: "grpcurl -plaintext localhost:50051 list",
    links: [
      link(
        "Protocol Buffers Language Guide (proto3)",
        "មគ្គុទ្ទេសក៍ភាសា Protocol Buffers (proto3)",
        "https://protobuf.dev/programming-guides/proto3/",
      ),
      link("gRPC documentation", "ឯកសារ gRPC", "https://grpc.io/docs/"),
    ],
    related: "protocol-buffers-reference",
  },
  "mock-api-and-test-data-tools": {
    purpose: p(
      "Generate mock API definitions, responses and test data and simulate delay, timeout, rate limit and status behaviour in memory. No public mock server is hosted.",
      "បង្កើតនិយមន័យ mock API ការឆ្លើយតប និងទិន្នន័យសាកល្បង ហើយក្លែងធ្វើការពន្យារ ផុតពេល ដែនកំណត់អត្រា និងស្ថានភាពក្នុងអង្គចងចាំ។ មិនមានម៉ាស៊ីនមេ mock សាធារណៈទេ។",
    ),
    step: p(
      "Describe the endpoint or paste a schema, set the seed and options, and run; copy the mock definition or server code.",
      "រៀបរាប់ endpoint ឬបិទភ្ជាប់ schema កំណត់ seed និងជម្រើស ហើយដំណើរការ ចម្លងនិយមន័យ mock ឬកូដម៉ាស៊ីនមេ។",
    ),
    bestPractice: p(
      "Use a fixed seed for reproducible tests and keep mocks in sync with the OpenAPI contract.",
      "ប្រើ seed ថេរសម្រាប់ការសាកល្បងដែលអាចផលិតឡើងវិញ ហើយរក្សា mock ឱ្យស៊ីគ្នាជាមួយកិច្ចសន្យា OpenAPI។",
    ),
    errorProblem: p("Generated data does not satisfy my schema.", "ទិន្នន័យដែលបានបង្កើតមិនបំពេញ schema របស់ខ្ញុំ។"),
    errorCause: p(
      "Some keywords (patternProperties, complex if/then) are only partly supported.",
      "ពាក្យគន្លឹះមួយចំនួន (patternProperties, if/then ស្មុគស្មាញ) ត្រូវបានគាំទ្រមួយផ្នែក។",
    ),
    errorFix: p("Simplify the schema or add an explicit example value.", "សម្រួល schema ឬបន្ថែមតម្លៃឧទាហរណ៍ច្បាស់លាស់។"),
    security: p(
      "Mock data is synthetic; authentication mocks issue fake, non-secure tokens and must never be deployed.",
      "ទិន្នន័យ mock ជាទិន្នន័យសំយោគ mock authentication ចេញ token ក្លែងក្លាយដែលមិនមានសុវត្ថិភាព ហើយមិនត្រូវដាក់ពង្រាយទេ។",
    ),
    verifyLabel: p("Run a mock server locally", "ដំណើរការ mock server ក្នុងម៉ាស៊ីន"),
    verifyCommand: "npx @stoplight/prism-cli mock openapi.yaml",
    links: [
      link("WireMock documentation", "ឯកសារ WireMock", "https://wiremock.org/docs/"),
      link("Prism mock server", "Prism mock server", "https://docs.stoplight.io/docs/prism"),
    ],
    related: "mock-rest-api-generator",
  },
  "api-schema-and-data-validation": {
    purpose: p(
      "Validate and compare payloads and contracts with JSON Schema, extract data with JSONPath/XPath and detect sensitive fields.",
      "ផ្ទៀងផ្ទាត់ និងប្រៀបធៀប payload និងកិច្ចសន្យាដោយ JSON Schema ស្រង់ទិន្នន័យដោយ JSONPath/XPath និងរកវាលរសើប។",
    ),
    step: p(
      "Paste the schema and the payload, choose the draft or options and run; each violation shows its JSON pointer.",
      "បិទភ្ជាប់ schema និង payload ជ្រើស draft ឬជម្រើស ហើយដំណើរការ ការបំពាននីមួយៗបង្ហាញ JSON pointer។",
    ),
    bestPractice: p(
      "Validate on both client and server, set additionalProperties deliberately and version your schemas.",
      "ផ្ទៀងផ្ទាត់ទាំងម៉ាស៊ីនភ្ញៀវ និងម៉ាស៊ីនមេ កំណត់ additionalProperties ដោយចេតនា និងដាក់កំណែ schema។",
    ),
    errorProblem: p("Valid-looking data is rejected.", "ទិន្នន័យដែលមើលទៅត្រឹមត្រូវត្រូវបានបដិសេធ។"),
    errorCause: p(
      "Wrong JSON Schema draft, a format keyword, or a required property missing at a nested level.",
      "draft JSON Schema ខុស ពាក្យគន្លឹះ format ឬ property ដែលត្រូវការបាត់នៅកម្រិតជ្រៅ។",
    ),
    errorFix: p("Read the instance path in the error and pick the right draft.", "អានផ្លូវ instance ក្នុងកំហុស ហើយជ្រើស draft ត្រឹមត្រូវ។"),
    security: p(
      "Payloads may hold personal data: they are processed locally and never stored.",
      "Payload អាចមានទិន្នន័យផ្ទាល់ខ្លួន៖ ត្រូវបានដំណើរការក្នុងម៉ាស៊ីន ហើយមិនត្រូវបានរក្សាទុកទេ។",
    ),
    verifyLabel: p("Validate with ajv-cli", "ផ្ទៀងផ្ទាត់ជាមួយ ajv-cli"),
    verifyCommand: "npx ajv-cli validate -s schema.json -d data.json",
    links: [
      link("JSON Schema", "JSON Schema", "https://json-schema.org/understanding-json-schema/"),
      link("RFC 9535: JSONPath", "RFC 9535៖ JSONPath", "https://www.rfc-editor.org/rfc/rfc9535"),
    ],
    related: "json-schema-reference",
  },
  "api-security-tools": {
    purpose: p(
      "Check API security headers, CORS, rate limits, signatures, TLS certificates and information disclosure, and generate secure configurations.",
      "ពិនិត្យក្បាលសុវត្ថិភាព API, CORS ដែនកំណត់អត្រា ហត្ថលេខា វិញ្ញាបនបត្រ TLS និងការលេចធ្លាយព័ត៌មាន ហើយបង្កើតការកំណត់សុវត្ថិភាព។",
    ),
    step: p(
      "Paste the headers, response or configuration to inspect, or fill the generator form, and run the tool.",
      "បិទភ្ជាប់ក្បាល ការឆ្លើយតប ឬការកំណត់ដែលត្រូវត្រួតពិនិត្យ ឬបំពេញទម្រង់ ហើយដំណើរការឧបករណ៍។",
    ),
    bestPractice: p(
      "Treat findings as a checklist, test only systems you own or may test, and re-check after each deployment.",
      "ចាត់ទុកលទ្ធផលជាបញ្ជីត្រួតពិនិត្យ សាកល្បងតែប្រព័ន្ធដែលអ្នកជាម្ចាស់ ឬមានសិទ្ធិសាកល្បង ហើយពិនិត្យឡើងវិញបន្ទាប់ពីការដាក់ពង្រាយនីមួយៗ។",
    ),
    errorProblem: p("A header is reported missing but the site sets it.", "ក្បាលមួយត្រូវបានរាយការណ៍ថាបាត់ ប៉ុន្តែគេហទំព័រកំណត់វា។"),
    errorCause: p(
      "The pasted headers came from a different URL, a CDN-cached response or a redirect hop.",
      "ក្បាលដែលបានបិទភ្ជាប់មកពី URL ផ្សេង ការឆ្លើយតបដែល CDN cache ឬ hop បញ្ជូនបន្ត។",
    ),
    errorFix: p(
      "Capture headers of the final response with curl -sIL and paste that.",
      "ចាប់ក្បាលនៃការឆ្លើយតបចុងក្រោយដោយ curl -sIL ហើយបិទភ្ជាប់វា។",
    ),
    security: p(
      "These tools handle secrets and security data: local only, never stored or logged, excluded from history and share links. No tool here scans third-party systems.",
      "ឧបករណ៍ទាំងនេះដោះស្រាយសម្ងាត់ និងទិន្នន័យសុវត្ថិភាព៖ ក្នុងម៉ាស៊ីនតែប៉ុណ្ណោះ មិនរក្សាទុក ឬកត់ត្រា ហើយត្រូវបានដកចេញពីប្រវត្តិ និងតំណចែករំលែក។ គ្មានឧបករណ៍ណាស្កេនប្រព័ន្ធភាគីទីបីទេ។",
    ),
    verifyLabel: p("Fetch the real headers", "ទាញយកក្បាលពិត"),
    verifyCommand: "curl -sIL https://example.com",
    links: [OWASP, link("OWASP Secure Headers Project", "OWASP Secure Headers Project", "https://owasp.org/www-project-secure-headers/")],
    related: "api-security-reference",
  },
  "api-performance-and-monitoring": {
    purpose: p(
      "Calculate latency, throughput, availability and capacity with documented formulas, and generate retry, probe and load-test configurations.",
      "គណនាភាពយឺត throughput ភាពអាចប្រើបាន និងសមត្ថភាព ដោយរូបមន្តដែលបានចងក្រង ហើយបង្កើតការកំណត់ retry probe និង load test។",
    ),
    step: p(
      "Enter your measurements or targets, check the assumptions, and run; the formula is shown with the result.",
      "បញ្ចូលការវាស់វែង ឬគោលដៅ ពិនិត្យការសន្មត់ ហើយដំណើរការ រូបមន្តត្រូវបានបង្ហាញជាមួយលទ្ធផល។",
    ),
    bestPractice: p(
      "Use percentiles (p95, p99), not averages, and measure from the place your users are.",
      "ប្រើ percentile (p95, p99) មិនមែនមធ្យមភាគ ហើយវាស់ពីកន្លែងដែលអ្នកប្រើនៅ។",
    ),
    errorProblem: p("The result looks too optimistic.", "លទ្ធផលមើលទៅល្អពេក។"),
    errorCause: p(
      "Inputs are averages or lab numbers; the formulas assume steady load and independent requests.",
      "ធាតុបញ្ចូលជាមធ្យមភាគ ឬលេខមន្ទីរពិសោធន៍ រូបមន្តសន្មត់បន្ទុកថេរ និងសំណើឯករាជ្យ។",
    ),
    errorFix: p("Add a safety margin and confirm with a real load test.", "បន្ថែមរឹមសុវត្ថិភាព ហើយបញ្ជាក់ដោយ load test ពិត។"),
    security: p(
      "Only numbers and configurations; load-test scripts must be run against systems you own.",
      "គ្រាន់តែជាលេខ និងការកំណត់ ស្គ្រីប load test ត្រូវដំណើរការលើប្រព័ន្ធដែលអ្នកជាម្ចាស់។",
    ),
    verifyLabel: p("Validate the generated configuration", "ផ្ទៀងផ្ទាត់ការកំណត់ដែលបានបង្កើត"),
    verifyCommand: "k6 run script.js",
    links: [
      link("Google SRE Book: Monitoring", "សៀវភៅ Google SRE៖ Monitoring", "https://sre.google/sre-book/monitoring-distributed-systems/"),
      link("k6 documentation", "ឯកសារ k6", "https://grafana.com/docs/k6/latest/"),
    ],
    related: "api-performance-reference",
  },
  "api-gateway-and-integration": {
    purpose: p(
      "Generate routing, rate-limit, authentication, CORS, retry and health-check configuration for Nginx, Kong, Spring Cloud Gateway, APISIX, Traefik and Envoy.",
      "បង្កើតការកំណត់ routing, rate-limit, authentication, CORS, retry និង health-check សម្រាប់ Nginx, Kong, Spring Cloud Gateway, APISIX, Traefik និង Envoy។",
    ),
    step: p(
      "Enter the routes, upstreams and policies, choose the gateway and run; copy the configuration into your gateway.",
      "បញ្ចូលផ្លូវ upstream និងគោលការណ៍ ជ្រើស gateway ហើយដំណើរការ ចម្លងការកំណត់ទៅ gateway របស់អ្នក។",
    ),
    bestPractice: p(
      "Test configuration with the gateway's own validator before reload and roll out gradually.",
      "សាកល្បងការកំណត់ដោយ validator របស់ gateway មុន reload ហើយដាក់ពង្រាយបន្តិចម្ដងៗ។",
    ),
    errorProblem: p("The gateway refuses the generated file.", "gateway បដិសេធឯកសារដែលបានបង្កើត។"),
    errorCause: p("A plugin or key is not available in your gateway version.", "plugin ឬ key មិនមាននៅក្នុងកំណែ gateway របស់អ្នក។"),
    errorFix: p("Pick the version in the options and read the compatibility table.", "ជ្រើសកំណែក្នុងជម្រើស ហើយអានតារាងភាពឆបគ្នា។"),
    security: p(
      "Generated files use placeholders for keys and secrets; replace them via your secret store, never commit them.",
      "ឯកសារដែលបានបង្កើតប្រើ placeholder សម្រាប់សោ និងសម្ងាត់ ជំនួសតាមឃ្លាំងសម្ងាត់របស់អ្នក កុំ commit។",
    ),
    verifyLabel: p("Validate the configuration", "ផ្ទៀងផ្ទាត់ការកំណត់"),
    verifyCommand: "nginx -t",
    links: [
      link(
        "Kong declarative config",
        "Kong declarative config",
        "https://docs.konghq.com/gateway/latest/production/deployment-topologies/db-less-and-declarative-config/",
      ),
      link("Spring Cloud Gateway", "Spring Cloud Gateway", "https://docs.spring.io/spring-cloud-gateway/reference/"),
    ],
    related: "api-gateway-reference",
  },
  "api-code-generators": {
    purpose: p(
      "Generate API client and server code in many languages and frameworks from an OpenAPI document or an endpoint list.",
      "បង្កើតកូដ API client និង server ក្នុងភាសា និង framework ច្រើន ពីឯកសារ OpenAPI ឬបញ្ជី endpoint។",
    ),
    step: p(
      "Paste the OpenAPI document or endpoint list, set base URL, package and auth style, and copy the generated files.",
      "បិទភ្ជាប់ឯកសារ OpenAPI ឬបញ្ជី endpoint កំណត់ base URL package និងរចនាប័ទ្ម auth ហើយចម្លងឯកសារដែលបានបង្កើត។",
    ),
    bestPractice: p(
      "Treat the output as a starting point: add timeouts, retries and error handling that fit your project.",
      "ចាត់ទុកលទ្ធផលជាចំណុចចាប់ផ្ដើម៖ បន្ថែម timeout, retry និងការដោះស្រាយកំហុសដែលសមនឹងគម្រោងរបស់អ្នក។",
    ),
    errorProblem: p("The generated code does not compile in my project.", "កូដដែលបានបង្កើតមិនចងក្រងក្នុងគម្រោងរបស់ខ្ញុំ។"),
    errorCause: p(
      "Dependency versions or package names differ from the assumptions in the template.",
      "កំណែ dependency ឬឈ្មោះ package ខុសពីការសន្មត់ក្នុងគំរូ។",
    ),
    errorFix: p("Adjust the package option and add the listed dependencies.", "កែជម្រើស package ហើយបន្ថែម dependency ដែលបានរាយ។"),
    security: p(
      "Identifiers and strings are escaped for the target language, and credentials are placeholders or environment variables.",
      "អត្តសញ្ញាណ និងខ្សែអក្សរត្រូវបាន escape សម្រាប់ភាសាគោលដៅ ហើយព័ត៌មានសម្ងាត់ជា placeholder ឬអថេរបរិស្ថាន។",
    ),
    verifyLabel: p("Compile or lint the generated code", "ចងក្រង ឬ lint កូដដែលបានបង្កើត"),
    verifyCommand: "node --check client.js",
    links: [OAS, link("OpenAPI Generator", "OpenAPI Generator", "https://openapi-generator.tech/docs/generators")],
    related: "curl-command-generator",
  },
  "api-testing-and-automation": {
    purpose: p(
      "Generate API test cases and runnable tests for JUnit, REST Assured, MockMvc, Playwright, Cypress, Jest, Pytest, Supertest, Pact, WireMock and more.",
      "បង្កើតករណីសាកល្បង API និងតេស្តដែលអាចដំណើរការសម្រាប់ JUnit, REST Assured, MockMvc, Playwright, Cypress, Jest, Pytest, Supertest, Pact, WireMock និងផ្សេងទៀត។",
    ),
    step: p(
      "Paste the OpenAPI document or endpoint list, choose the framework and scenarios, and copy the test file.",
      "បិទភ្ជាប់ឯកសារ OpenAPI ឬបញ្ជី endpoint ជ្រើស framework និងសេណារីយ៉ូ ហើយចម្លងឯកសារតេស្ត។",
    ),
    bestPractice: p(
      "Assert status, headers and schema, keep tests independent and run them against a disposable environment.",
      "អះអាងស្ថានភាព ក្បាល និង schema រក្សាតេស្តឱ្យឯករាជ្យ ហើយដំណើរការលើបរិស្ថានបណ្ដោះអាសន្ន។",
    ),
    errorProblem: p("Generated tests fail on the first run.", "តេស្តដែលបានបង្កើតបរាជ័យនៅលើការដំណើរការដំបូង។"),
    errorCause: p(
      "The base URL, auth token or test data do not match your environment.",
      "base URL, auth token ឬទិន្នន័យសាកល្បងមិនត្រូវនឹងបរិស្ថានរបស់អ្នក។",
    ),
    errorFix: p(
      "Set the base URL and token through environment variables and seed the data.",
      "កំណត់ base URL និង token តាមអថេរបរិស្ថាន ហើយបញ្ចូលទិន្នន័យ។",
    ),
    security: p(
      "Tokens are placeholders; never run negative or load tests against systems you do not own.",
      "Token ជា placeholder កុំដំណើរការតេស្តអវិជ្ជមាន ឬ load test លើប្រព័ន្ធដែលអ្នកមិនមែនជាម្ចាស់។",
    ),
    verifyLabel: p("Run the generated tests", "ដំណើរការតេស្តដែលបានបង្កើត"),
    verifyCommand: "npx jest",
    links: [
      link(
        "Postman Learning Center: tests",
        "Postman Learning Center៖ tests",
        "https://learning.postman.com/docs/tests-and-scripts/write-scripts/test-scripts/",
      ),
      link("Pact documentation", "ឯកសារ Pact", "https://docs.pact.io/"),
    ],
    related: "api-testing-reference",
  },
  "api-documentation-tools": {
    purpose: p(
      "Generate API documentation, guides, tables and changelogs and export them as Markdown, HTML or PDF.",
      "បង្កើតឯកសារ API មគ្គុទ្ទេសក៍ តារាង និង changelog ហើយនាំចេញជា Markdown, HTML ឬ PDF។",
    ),
    step: p(
      "Paste the OpenAPI document or endpoint list, choose language and sections, and export.",
      "បិទភ្ជាប់ឯកសារ OpenAPI ឬបញ្ជី endpoint ជ្រើសភាសា និងផ្នែក ហើយនាំចេញ។",
    ),
    bestPractice: p(
      "Generate docs from the contract in CI, add a real example to every operation and note deprecations.",
      "បង្កើតឯកសារពីកិច្ចសន្យាក្នុង CI បន្ថែមឧទាហរណ៍ពិតទៅប្រតិបត្តិការនីមួយៗ ហើយកត់សម្គាល់ការបញ្ឈប់ប្រើ។",
    ),
    errorProblem: p("Text is missing in the PDF.", "អត្ថបទបាត់ក្នុង PDF។"),
    errorCause: p(
      "The built-in PDF writer uses a Latin font; Khmer and other scripts need an embedded font.",
      "កម្មវិធីសរសេរ PDF ដែលភ្ជាប់មកប្រើពុម្ពអក្សរឡាតាំង ខ្មែរ និងអក្សរផ្សេងត្រូវការពុម្ពអក្សរបង្កប់។",
    ),
    errorFix: p("Export HTML or Markdown and print to PDF from the browser.", "នាំចេញជា HTML ឬ Markdown ហើយបោះពុម្ពជា PDF ពីកម្មវិធីរុករក។"),
    security: p(
      "Every value is escaped in HTML and Markdown output; documents are built locally and not stored.",
      "គ្រប់តម្លៃត្រូវបាន escape ក្នុងលទ្ធផល HTML និង Markdown ឯកសារត្រូវបានបង្កើតក្នុងម៉ាស៊ីន ហើយមិនរក្សាទុកទេ។",
    ),
    verifyLabel: p("Lint the Markdown", "Lint Markdown"),
    verifyCommand: "npx markdownlint-cli2 api.md",
    links: [OAS, link("Keep a Changelog", "Keep a Changelog", "https://keepachangelog.com/en/1.1.0/")],
    related: "openapi-documentation-generator",
  },
  "learning-and-references": {
    purpose: p(
      "Searchable offline references with explanations, tables and examples in English and Khmer.",
      "ឯកសារយោងដែលអាចស្វែងរកបានដោយគ្មានអ៊ីនធឺណិត មានការពន្យល់ តារាង និងឧទាហរណ៍ជាភាសាអង់គ្លេស និងខ្មែរ។",
    ),
    step: p(
      "Type a keyword in the search box or pick a section; the matching entries are listed with examples.",
      "វាយពាក្យគន្លឹះក្នុងប្រអប់ស្វែងរក ឬជ្រើសផ្នែក ធាតុដែលត្រូវគ្នាត្រូវបានរាយជាមួយឧទាហរណ៍។",
    ),
    bestPractice: p(
      "Use the reference for the concept, then confirm details in the linked specification.",
      "ប្រើឯកសារយោងសម្រាប់គំនិត បន្ទាប់មកបញ្ជាក់ព័ត៌មានលម្អិតក្នុងលក្ខណៈបច្ចេកទេសដែលបានតភ្ជាប់។",
    ),
    errorProblem: p("My search returns nothing.", "ការស្វែងរករបស់ខ្ញុំមិនបានអ្វីទេ។"),
    errorCause: p(
      "The filter matches whole words of the entry title and text; a typo or a different spelling gives no hits.",
      "តម្រងត្រូវនឹងពាក្យនៃចំណងជើង និងអត្ថបទ កំហុសអក្ខរាវិរុទ្ធ ឬការសរសេរផ្សេងមិនមានលទ្ធផលទេ។",
    ),
    errorFix: p("Clear the search or try a shorter keyword.", "សម្អាតការស្វែងរក ឬសាកល្បងពាក្យគន្លឹះខ្លី។"),
    security: p(
      "Static content that runs in your browser; nothing is sent or stored.",
      "មាតិកាឋិតិវន្តដែលដំណើរការក្នុងកម្មវិធីរុករក គ្មានអ្វីត្រូវបានផ្ញើ ឬរក្សាទុកទេ។",
    ),
    verifyLabel: p("Read the primary specification", "អានលក្ខណៈបច្ចេកទេសចម្បង"),
    verifyCommand: "curl -sL https://www.rfc-editor.org/rfc/rfc9110.txt | head -40",
    links: [RFC9110, MDN_HTTP],
    related: "rest-api-reference",
  },
};
