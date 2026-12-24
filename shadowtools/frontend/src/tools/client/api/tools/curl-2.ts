/* API Tools, cURL group (part 2): the 22 "cURL to X" converters. One parser (parseCurl) and one code generator (core/codegen.ts) for every target. */
import { stringify } from "yaml";
import { Opts } from "../../shared/opts";
import { generateCode, CODE_LANGS, openApiDocument } from "../core/codegen";
import { parseCurl } from "../core/request";
import { defineTool, fromText, out, type ApiTool, type ApiToolMap, type Pair } from "../core/spec";

interface Target {
  slug: string;
  lang: string;
  nameKh: string;
  en: string;
  kh: string;
  useEn: string;
  useKh: string;
  verify?: string;
  verifyLabel?: Pair;
  related: string[];
  limits?: Pair;
}

const LIMIT_COMMON: Pair = [
  "Only the request is converted: cURL flags without an equivalent (proxies, client certificates, retries, -k) are reported in a comment and never silently applied; secrets become placeholders unless redact is off; files named with @path are read by the generated program, not by this tool.",
  "បំប្លែងតែសំណើប៉ុណ្ណោះ៖ ជម្រើស cURL ដែលគ្មានស្មើ (proxy វិញ្ញាបនបត្រ client retry -k) ត្រូវបានរាយការណ៍ក្នុងមតិយោបល់ មិនត្រូវបានអនុវត្តដោយស្ងាត់ៗទេ សម្ងាត់ក្លាយជា placeholder លុះត្រាតែបិទ redact ហើយឯកសារ @path ត្រូវបានអានដោយកម្មវិធីដែលបង្កើត មិនមែនឧបករណ៍នេះទេ។",
];

const TARGETS: Target[] = [
  {
    slug: "curl-to-java",
    lang: "java",
    nameKh: "cURL ទៅ Java",
    en: "Generates a runnable java.net.http.HttpClient program (Java 11+) with escaped string literals, headers, timeouts and a body publisher; multipart bodies are assembled byte by byte.",
    kh: "បង្កើតកម្មវិធី Java ដែលអាចដំណើរការបានដោយប្រើ java.net.http.HttpClient (Java 11+) ជាមួយអក្សរ escape ត្រឹមត្រូវ ក្បាលសំណើ ពេលវេលាកំណត់ និង body publisher ហើយ multipart ត្រូវបានផ្គុំជាបៃ។",
    useEn: "Use it for dependency-free Java code that works in plain JDK projects, tests and scripts.",
    useKh: "ប្រើសម្រាប់កូដ Java ដែលមិនត្រូវការ dependency ដំណើរការក្នុងគម្រោង JDK ធម្មតា ការធ្វើតេស្ត និងស្គ្រីប។",
    verify: "javac Main.java && java Main",
    related: ["curl-to-kotlin", "curl-to-spring-restclient"],
  },
  {
    slug: "curl-to-spring-restclient",
    lang: "spring-restclient",
    nameKh: "cURL ទៅ Spring RestClient",
    en: "Builds a Spring Framework 6.1+ RestClient call with HttpMethod, URI.create (so { } in URLs is never treated as a template), headers, body and retrieve().body(String.class).",
    kh: "បង្កើតការហៅ RestClient របស់ Spring Framework 6.1+ ជាមួយ HttpMethod URI.create (ដូច្នេះ { } ក្នុង URL មិនត្រូវបានចាត់ជា template ទេ) ក្បាលសំណើ ខ្លឹមសារ និង retrieve().body(String.class)។",
    useEn: "Choose it for new blocking Spring Boot 3.2+ services that replace RestTemplate.",
    useKh: "ជ្រើសវាសម្រាប់សេវា Spring Boot 3.2+ ថ្មីបែប blocking ដែលជំនួស RestTemplate។",
    related: ["curl-to-spring-webclient", "curl-to-spring-resttemplate"],
  },
  {
    slug: "curl-to-spring-webclient",
    lang: "spring-webclient",
    nameKh: "cURL ទៅ Spring WebClient",
    en: "Builds a reactive Spring WebFlux WebClient chain (method, uri, header, bodyValue or MultipartBodyBuilder, retrieve, bodyToMono) ending in block() so it is easy to try.",
    kh: "បង្កើតខ្សែ WebClient បែប reactive របស់ Spring WebFlux (method uri header bodyValue ឬ MultipartBodyBuilder retrieve bodyToMono) បញ្ចប់ដោយ block() ដើម្បីសាកល្បងបានងាយ។",
    useEn: "Use it in reactive or WebFlux applications; remove block() when you compose the Mono.",
    useKh: "ប្រើក្នុងកម្មវិធី reactive ឬ WebFlux ហើយលុប block() ពេលអ្នកផ្សំ Mono។",
    related: ["curl-to-spring-restclient", "curl-to-spring-resttemplate"],
  },
  {
    slug: "curl-to-spring-resttemplate",
    lang: "spring-resttemplate",
    nameKh: "cURL ទៅ Spring RestTemplate",
    en: "Builds a classic RestTemplate.exchange call with HttpHeaders, HttpEntity (String, file resource or MultiValueMap) and a ResponseEntity<String>.",
    kh: "បង្កើតការហៅ RestTemplate.exchange បែបបុរាណ ជាមួយ HttpHeaders HttpEntity (String ធនធានឯកសារ ឬ MultiValueMap) និង ResponseEntity<String>។",
    useEn: "Use it when you maintain older Spring code that still depends on RestTemplate.",
    useKh: "ប្រើនៅពេលអ្នកថែទាំកូដ Spring ចាស់ដែលនៅតែពឹងលើ RestTemplate។",
    related: ["curl-to-spring-restclient", "curl-to-java"],
  },
  {
    slug: "curl-to-javascript-fetch",
    lang: "javascript-fetch",
    nameKh: "cURL ទៅ JavaScript Fetch",
    en: "Produces an ES module that calls fetch with the method, a header object, the exact body string and an AbortSignal timeout; multipart uses FormData and Blob.",
    kh: "បង្កើតម៉ូឌុល ES ដែលហៅ fetch ជាមួយវិធីសាស្ត្រ object ក្បាលសំណើ ខ្សែអក្សរខ្លឹមសារពិតប្រាកដ និង AbortSignal ពេលកំណត់ ហើយ multipart ប្រើ FormData និង Blob។",
    useEn: "Use it for browser code and Node 18+ scripts that need no library.",
    useKh: "ប្រើសម្រាប់កូដកម្មវិធីរុករក និងស្គ្រីប Node 18+ ដែលមិនត្រូវការបណ្ណាល័យ។",
    verify: "node request.mjs",
    related: ["curl-to-axios", "curl-to-typescript", "curl-to-nodejs"],
  },
  {
    slug: "curl-to-axios",
    lang: "axios",
    nameKh: "cURL ទៅ Axios",
    en: "Produces an axios.request call with method, url, merged headers, data and timeout; file bodies use createReadStream and multipart uses FormData.",
    kh: "បង្កើតការហៅ axios.request ជាមួយ method url ក្បាលសំណើដែលបានបូកបញ្ចូល data និងពេលកំណត់ ហើយខ្លឹមសារឯកសារប្រើ createReadStream និង multipart ប្រើ FormData។",
    useEn: "Use it in projects that already depend on axios and its interceptors.",
    useKh: "ប្រើក្នុងគម្រោងដែលពឹងលើ axios និង interceptor ស្រាប់។",
    verify: "npm install axios && node request.mjs",
    related: ["curl-to-javascript-fetch", "curl-to-nodejs"],
  },
  {
    slug: "curl-to-typescript",
    lang: "typescript",
    nameKh: "cURL ទៅ TypeScript",
    en: "Produces typed fetch code: a Payload type inferred from a JSON body, Record<string, string> headers, RequestInit and Response annotations.",
    kh: "បង្កើតកូដ fetch មានប្រភេទ៖ ប្រភេទ Payload ដែលទាញចេញពីខ្លឹមសារ JSON ក្បាលសំណើជា Record<string, string> និងសញ្ញាណ RequestInit និង Response។",
    useEn: "Use it when the request body shape should be checked by the compiler.",
    useKh: "ប្រើនៅពេលរូបរាងខ្លឹមសារសំណើត្រូវបានត្រួតពិនិត្យដោយ compiler។",
    verify: "npx tsx request.ts",
    related: ["curl-to-javascript-fetch", "curl-to-nodejs"],
  },
  {
    slug: "curl-to-nodejs",
    lang: "nodejs",
    nameKh: "cURL ទៅ Node.js",
    en: "Produces dependency-free Node.js code: node:https (or node:http) request with Content-Length and timeout handling, switching to built-in fetch for multipart and file bodies.",
    kh: "បង្កើតកូដ Node.js ដែលមិនត្រូវការ dependency៖ សំណើ node:https (ឬ node:http) ជាមួយ Content-Length និងការគ្រប់គ្រងពេលកំណត់ ហើយប្តូរទៅ fetch ក្នុងខ្លួនសម្រាប់ multipart និងឯកសារ។",
    useEn: "Use it for servers and CLI scripts that must not install any package.",
    useKh: "ប្រើសម្រាប់ម៉ាស៊ីនមេ និងស្គ្រីប CLI ដែលមិនត្រូវដំឡើងកញ្ចប់ណាមួយ។",
    verify: "node request.mjs",
    related: ["curl-to-javascript-fetch", "curl-to-axios"],
  },
  {
    slug: "curl-to-python-requests",
    lang: "python-requests",
    nameKh: "cURL ទៅ Python Requests",
    en: "Produces requests code with a headers dict, UTF-8 encoded body, files list for multipart and timeout; non-standard methods use requests.request.",
    kh: "បង្កើតកូដ requests ជាមួយ dict ក្បាលសំណើ ខ្លឹមសារ encode UTF-8 បញ្ជី files សម្រាប់ multipart និងពេលកំណត់ ហើយវិធីសាស្ត្រមិនស្តង់ដារប្រើ requests.request។",
    useEn: "Use it for quick scripts, notebooks and test fixtures in Python.",
    useKh: "ប្រើសម្រាប់ស្គ្រីបរហ័ស notebook និង fixture សាកល្បងក្នុង Python។",
    verify: "python3 request.py",
    related: ["curl-to-python-httpx", "curl-to-javascript-fetch"],
  },
  {
    slug: "curl-to-python-httpx",
    lang: "python-httpx",
    nameKh: "cURL ទៅ Python HTTPX",
    en: "Produces httpx code (content= body, files= multipart, follow_redirects= and timeout=), which also ports directly to httpx.AsyncClient.",
    kh: "បង្កើតកូដ httpx (ខ្លឹមសារ content= multipart files= follow_redirects= និង timeout=) ដែលអាចប្តូរទៅ httpx.AsyncClient ដោយផ្ទាល់។",
    useEn: "Use it when the project needs HTTP/2 or async support that requests lacks.",
    useKh: "ប្រើនៅពេលគម្រោងត្រូវការ HTTP/2 ឬ async ដែល requests មិនមាន។",
    verify: "python3 request.py",
    related: ["curl-to-python-requests", "curl-to-nodejs"],
  },
  {
    slug: "curl-to-php",
    lang: "php",
    nameKh: "cURL ទៅ PHP",
    en: "Produces PHP cURL extension code with curl_setopt_array, escaped double-quoted strings (no variable interpolation), CURLFile for uploads and error checking.",
    kh: "បង្កើតកូដ PHP ដោយប្រើផ្នែកបន្ថែម cURL ជាមួយ curl_setopt_array អក្សរក្នុងសញ្ញាកូដទ្វេដែល escape (គ្មានការជំនួសអថេរ) CURLFile សម្រាប់ផ្ទុកឡើង និងការពិនិត្យកំហុស។",
    useEn: "Use it for PHP sites and WordPress plugins that call an HTTP API.",
    useKh: "ប្រើសម្រាប់គេហទំព័រ PHP និង plugin WordPress ដែលហៅ API HTTP។",
    verify: "php -l request.php",
    related: ["curl-to-ruby", "curl-to-python-requests"],
  },
  {
    slug: "curl-to-csharp",
    lang: "csharp",
    nameKh: "cURL ទៅ C#",
    en: "Produces .NET HttpClient code with HttpRequestMessage, content headers placed on the content, StringContent or MultipartFormDataContent, and top-level statements.",
    kh: "បង្កើតកូដ .NET HttpClient ជាមួយ HttpRequestMessage ក្បាលខ្លឹមសារដាក់លើ content StringContent ឬ MultipartFormDataContent និង top-level statements។",
    useEn: "Use it for .NET 6+ services, console tools and Unity-style C# helpers.",
    useKh: "ប្រើសម្រាប់សេវា .NET 6+ ឧបករណ៍ console និងជំនួយ C#។",
    verify: "dotnet run",
    related: ["curl-to-powershell", "curl-to-java"],
  },
  {
    slug: "curl-to-go",
    lang: "go",
    nameKh: "cURL ទៅ Go",
    en: "Produces gofmt-style net/http code with only the imports it uses, strings.NewReader or mime/multipart bodies, req.Host for Host overrides and a timeout on the client.",
    kh: "បង្កើតកូដ net/http បែប gofmt ដោយ import តែអ្វីដែលប្រើ ខ្លឹមសារ strings.NewReader ឬ mime/multipart req.Host សម្រាប់ Host ផ្ទាល់ខ្លួន និងពេលកំណត់លើ client។",
    useEn: "Use it for Go services and CLIs; it needs only the standard library.",
    useKh: "ប្រើសម្រាប់សេវា Go និង CLI ដែលត្រូវការតែបណ្ណាល័យស្តង់ដារ។",
    verify: "go run request.go",
    related: ["curl-to-rust", "curl-to-java"],
  },
  {
    slug: "curl-to-kotlin",
    lang: "kotlin",
    nameKh: "cURL ទៅ Kotlin",
    en: "Produces OkHttp code (Request.Builder, toRequestBody with a MediaType, MultipartBody.Builder) with $ escaped so Kotlin never interpolates user text.",
    kh: "បង្កើតកូដ OkHttp (Request.Builder toRequestBody ជាមួយ MediaType MultipartBody.Builder) ដោយ escape $ ដើម្បីកុំឱ្យ Kotlin ជំនួសអត្ថបទអ្នកប្រើ។",
    useEn: "Use it for Android apps and Kotlin backends that use OkHttp.",
    useKh: "ប្រើសម្រាប់កម្មវិធី Android និង backend Kotlin ដែលប្រើ OkHttp។",
    related: ["curl-to-java", "curl-to-swift"],
  },
  {
    slug: "curl-to-ruby",
    lang: "ruby",
    nameKh: "cURL ទៅ Ruby",
    en: "Produces Net::HTTP code with the right request class, add_field headers, set_form for multipart and double-quoted strings with # escaped so no interpolation can happen.",
    kh: "បង្កើតកូដ Net::HTTP ជាមួយថ្នាក់សំណើត្រឹមត្រូវ ក្បាល add_field set_form សម្រាប់ multipart និងអក្សរក្នុងសញ្ញាកូដទ្វេដែល escape # ដើម្បីកុំឱ្យមានការជំនួស។",
    useEn: "Use it for Rails tasks, Rake scripts and gems that avoid extra dependencies.",
    useKh: "ប្រើសម្រាប់ការងារ Rails ស្គ្រីប Rake និង gem ដែលចៀសវាង dependency បន្ថែម។",
    verify: "ruby -c request.rb",
    related: ["curl-to-php", "curl-to-python-requests"],
  },
  {
    slug: "curl-to-rust",
    lang: "rust",
    nameKh: "cURL ទៅ Rust",
    en: "Produces blocking reqwest code with Method constants, a Cargo.toml feature hint, text and file parts for multipart and a main that returns Result.",
    kh: "បង្កើតកូដ reqwest បែប blocking ជាមួយថេរ Method ព័ត៌មាន feature សម្រាប់ Cargo.toml ផ្នែក text និង file សម្រាប់ multipart និង main ដែលត្រឡប់ Result។",
    useEn: "Use it as a starting point for Rust tools; switch to the async client for servers.",
    useKh: "ប្រើជាចំណុចចាប់ផ្តើមសម្រាប់ឧបករណ៍ Rust ហើយប្តូរទៅ client async សម្រាប់ម៉ាស៊ីនមេ។",
    verify: "cargo run",
    related: ["curl-to-go", "curl-to-swift"],
  },
  {
    slug: "curl-to-swift",
    lang: "swift",
    nameKh: "cURL ទៅ Swift",
    en: "Produces URLSession async code with URLRequest, addValue headers, a hand-built multipart body with a UUID boundary and FoundationNetworking support on Linux.",
    kh: "បង្កើតកូដ URLSession async ជាមួយ URLRequest ក្បាល addValue ខ្លឹមសារ multipart ផ្គុំដោយដៃជាមួយ boundary UUID និងការគាំទ្រ FoundationNetworking លើ Linux។",
    useEn: "Use it for iOS, macOS and server-side Swift networking snippets.",
    useKh: "ប្រើសម្រាប់កូដបណ្តាញ iOS macOS និង Swift ខាងម៉ាស៊ីនមេ។",
    verify: "swift request.swift",
    related: ["curl-to-kotlin", "curl-to-dart"],
  },
  {
    slug: "curl-to-dart",
    lang: "dart",
    nameKh: "cURL ទៅ Dart",
    en: "Produces Dart code for the http package (http.Request or MultipartRequest) with $ escaped in every string and Response.fromStream for the result.",
    kh: "បង្កើតកូដ Dart សម្រាប់កញ្ចប់ http (http.Request ឬ MultipartRequest) ដោយ escape $ ក្នុងគ្រប់អក្សរ និង Response.fromStream សម្រាប់លទ្ធផល។",
    useEn: "Use it for Flutter and Dart server code that calls an HTTP API.",
    useKh: "ប្រើសម្រាប់កូដ Flutter និង Dart ខាងម៉ាស៊ីនមេដែលហៅ API HTTP។",
    verify: "dart run request.dart",
    related: ["curl-to-swift", "curl-to-kotlin"],
  },
  {
    slug: "curl-to-powershell",
    lang: "powershell",
    nameKh: "cURL ទៅ PowerShell",
    en: "Produces Invoke-RestMethod code with a headers hashtable, single-quoted literals (no expansion), -ContentType, -Form for multipart and -InFile for file bodies.",
    kh: "បង្កើតកូដ Invoke-RestMethod ជាមួយ hashtable ក្បាលសំណើ អក្សរក្នុងសញ្ញាកូដឯកវចនៈ (គ្មានការពង្រីក) -ContentType -Form សម្រាប់ multipart និង -InFile សម្រាប់ឯកសារ។",
    useEn: "Use it for Windows automation, Azure runbooks and PowerShell 7 scripts.",
    useKh: "ប្រើសម្រាប់ស្វ័យប្រវត្តិកម្ម Windows runbook Azure និងស្គ្រីប PowerShell 7។",
    verify: "pwsh ./request.ps1",
    related: ["curl-to-csharp", "curl-to-wget"],
  },
  {
    slug: "curl-to-httpie",
    lang: "httpie",
    nameKh: "cURL ទៅ HTTPie",
    en: "Produces an http command with --raw for the body, Name:value header items, --multipart parts with escaped names and shell-quoted arguments.",
    kh: "បង្កើតពាក្យបញ្ជា http ជាមួយ --raw សម្រាប់ខ្លឹមសារ ធាតុក្បាល Name:value ផ្នែក --multipart ដែលឈ្មោះ escape និងអាគុយម៉ង់ដែលដាក់ក្នុងសញ្ញាកូដសែល។",
    useEn: "Use it to share readable terminal examples with teammates who prefer HTTPie.",
    useKh: "ប្រើដើម្បីចែករំលែកឧទាហរណ៍ terminal ដែលងាយអានជាមួយមិត្តរួមការងារដែលចូលចិត្ត HTTPie។",
    verify: "sh request.sh",
    related: ["curl-to-wget", "curl-to-powershell"],
  },
  {
    slug: "curl-to-wget",
    lang: "wget",
    nameKh: "cURL ទៅ Wget",
    en: "Produces a wget command with --method, --header, --body-data or --body-file and --output-document=-; it says plainly that wget cannot send multipart forms.",
    kh: "បង្កើតពាក្យបញ្ជា wget ជាមួយ --method --header --body-data ឬ --body-file និង --output-document=- ហើយប្រាប់ច្បាស់ថា wget មិនអាចផ្ញើទម្រង់ multipart បានទេ។",
    useEn: "Use it on minimal servers and containers where only wget is installed.",
    useKh: "ប្រើលើម៉ាស៊ីនមេតូចៗ និង container ដែលមានតែ wget។",
    verify: "sh request.sh",
    related: ["curl-to-httpie", "curl-to-powershell"],
  },
  {
    slug: "curl-to-postman",
    lang: "postman",
    nameKh: "cURL ទៅ Postman",
    en: "Builds a Postman Collection v2.1 JSON with the URL split into host, path and query, raw/urlencoded/formdata/file bodies and secrets as placeholders, ready to import.",
    kh: "បង្កើត Postman Collection v2.1 JSON ដែលបំបែក URL ជា host path និង query ខ្លឹមសារ raw/urlencoded/formdata/file និងសម្ងាត់ជា placeholder រួចរាល់សម្រាប់នាំចូល។",
    useEn: "Use it to turn a command from a bug report or docs into a Postman request.",
    useKh: "ប្រើដើម្បីប្តូរពាក្យបញ្ជាពីរបាយការណ៍កំហុស ឬឯកសារ ទៅជាសំណើ Postman។",
    verify: "newman run request.json",
    related: ["postman-request-to-curl", "curl-to-openapi"],
  },
  {
    slug: "curl-to-openapi",
    lang: "openapi",
    nameKh: "cURL ទៅ OpenAPI",
    en: "Infers a minimal OpenAPI 3.0.3 document from one request: server, path, query and header parameters, a JSON request-body schema, and security schemes for bearer, basic and API-key headers.",
    kh: "ទាញចេញឯកសារ OpenAPI 3.0.3 តូចមួយពីសំណើមួយ៖ server path ប៉ារ៉ាម៉ែត្រ query និងក្បាល schema ខ្លឹមសារ JSON និង security scheme សម្រាប់ bearer basic និងក្បាល API key។",
    useEn: "Use it to bootstrap API documentation or a contract from a working call; add path parameters and error responses by hand.",
    useKh: "ប្រើដើម្បីចាប់ផ្តើមឯកសារ API ឬកិច្ចសន្យាពីការហៅដែលដំណើរការ ហើយបន្ថែមប៉ារ៉ាម៉ែត្រ path និងចម្លើយកំហុសដោយដៃ។",
    verify: "npx @redocly/cli lint request.json",
    related: ["curl-to-postman", "curl-command-parser"],
  },
];

const POOL: string[] = [
  "curl https://api.example.com/v1/users?page=2 -H 'Accept: application/json'",
  'curl -X POST https://api.example.com/v1/orders -H \'Authorization: Bearer tok_example_4eC39HqLyjWDarjtT1zdp7dc\' -H \'Content-Type: application/json\' -d \'{"sku":"A-100","qty":2,"note":"say \\"hi\\""}\' --max-time 20',
  "curl -u demo:s3cret -d 'grant=read&scope=a b' https://api.example.com/v1/token",
  "curl -X PUT https://api.example.com/v1/items/7 -H 'X-API-Key: demo-key-123' -H 'Content-Type: application/json' -d '{\"price\":9.5}' -L",
  "curl -F 'title=Report Q3' -F 'file=@/tmp/report.pdf;type=application/pdf' https://api.example.com/v1/upload",
  "curl -X DELETE 'https://api.example.com/v1/items/7?force=true' -H 'Authorization: Bearer demo-token'",
];

const optsFor = (lang: string): ApiTool["options"] => [
  {
    name: "input",
    type: "textarea",
    required: true,
    desc: [
      "The cURL command to convert (single or multi-line with backslashes).",
      "ពាក្យបញ្ជា cURL ដែលត្រូវបំប្លែង (មួយបន្ទាត់ ឬច្រើនបន្ទាត់ជាមួយ backslash)។",
    ],
  },
  { name: "redact", type: "boolean", default: true },
  {
    name: "indent",
    type: "number",
    default: 0,
    min: 0,
    max: 8,
    desc: [
      "Spaces per indentation level; 0 keeps the language default (Go always uses tabs).",
      "ចំនួនចន្លោះក្នុងមួយកម្រិតចូលបន្ទាត់៖ 0 រក្សាលំនាំដើមនៃភាសា (Go ប្រើ tab ជានិច្ច)។",
    ],
  },
  {
    name: "variableName",
    type: "text",
    default: "response",
    desc: [
      "Name of the response variable in the generated code (letters, digits and underscore).",
      "ឈ្មោះអថេរចម្លើយក្នុងកូដដែលបង្កើត (អក្សរ លេខ និង underscore)។",
    ],
  },
  ...(lang === "openapi"
    ? [{ name: "format", type: "select" as const, default: "json", options: [{ value: "json" }, { value: "yaml" }] }]
    : []),
];

const tips: Pair[] = [
  [
    "Review the placeholders (<TOKEN>, <API_KEY>) and read real secrets from environment variables or a secret manager, never from source code.",
    "ពិនិត្យ placeholder (<TOKEN>, <API_KEY>) ហើយអានសម្ងាត់ពិតពីអថេរបរិស្ថាន ឬកន្លែងរក្សាសម្ងាត់ មិនមែនពីកូដប្រភពទេ។",
  ],
  ["Generated code keeps TLS verification on even when the command used -k.", "កូដដែលបង្កើតរក្សាការផ្ទៀងផ្ទាត់ TLS ទោះពាក្យបញ្ជាប្រើ -k ក៏ដោយ។"],
];

function build(t: Target, idx: number): ApiTool {
  const info = CODE_LANGS.find((l) => l.id === t.lang)!;
  const mime = t.lang === "postman" || t.lang === "openapi" ? "application/json" : "text/plain";
  return defineTool({
    nameKh: t.nameKh,
    desc: [`Converts a cURL command into ${info.label}. ${t.en}`, `បំប្លែងពាក្យបញ្ជា cURL ទៅជា ${info.label}។ ${t.kh}`],
    use: [t.useEn, t.useKh],
    kind: "generator",
    sensitive: true,
    options: optsFor(t.lang),
    samples: [{ input: POOL[idx % 3] }, { input: POOL[3 + (idx % 3)] }],
    limits: t.limits ?? LIMIT_COMMON,
    related: t.related,
    tips,
    ui: { inputLanguage: "bash", outputLanguage: info.highlight },
    ...(t.verify
      ? { verify: { label: ["Run or check the generated file", "ដំណើរការ ឬពិនិត្យឯកសារដែលបានបង្កើត"] as Pair, command: t.verify } }
      : {}),
    run: fromText((text, opts: Opts) => {
      const spec = parseCurl(text);
      const indent = opts.int("indent", 0, 0, 8);
      const o = {
        redact: opts.bool("redact", true),
        variableName: opts.str("variableName", "response", false, null, 40) ?? "response",
        ...(indent ? { indent } : {}),
      };
      let code: string;
      if (t.lang === "openapi" && opts.str("format", "json") === "yaml")
        code = stringify(openApiDocument(spec, o), { indent: indent || 2, lineWidth: 0 });
      else code = generateCode(spec, t.lang, o);
      const yaml = t.lang === "openapi" && opts.str("format", "json") === "yaml";
      return out(code, `request.${yaml ? "yaml" : info.ext}`, yaml ? "application/yaml" : mime, {
        language: info.label,
        lines: code.split("\n").length - 1,
        method: spec.method,
      });
    }),
  });
}

export const CONVERT_TOOLS: ApiToolMap = Object.fromEntries(TARGETS.map((t, i) => [t.slug, build(t, i)]));
