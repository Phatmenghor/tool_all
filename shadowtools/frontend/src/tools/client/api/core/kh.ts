/* Khmer mode for the API Tools' reports. The engines build English lines (headings, verdict tags, fix hints, dry-run notes, OWASP text);
 * when the page shows Khmer the finished output goes through localizeApi() once for every tool (see index.ts). Known lines, headings,
 * verdict tags and message templates are translated; commands, code, URLs, header names, field names, codes (CFG-DEBUG ...) and user
 * data are never changed. Unknown text stays as it is, so nothing is lost. English output is returned untouched. */
import { FileOut, TextOut, type EngineResult } from "../../shared/report";
import { isKhmer } from "./spec";

const TAG: Record<string, string> = {
  PASS: "ជាប់",
  FAIL: "បរាជ័យ",
  WARN: "ព្រមាន",
  WARNING: "ព្រមាន",
  ERROR: "កំហុស",
  INFO: "ព័ត៌មាន",
  HIGH: "ខ្ពស់",
  MEDIUM: "មធ្យម",
  LOW: "ទាប",
  BREAKING: "ប៉ះពាល់",
  VALID: "ត្រឹមត្រូវ",
  OK: "ល្អ",
};

/** Section headings written as `== X ==` or `=== X ===` (also `# X` / `## X` Markdown headings of the same text). */
const HEAD: Record<string, string> = {
  // titles and headings of generated documents
  "MQTT client": "ម៉ាស៊ីនភ្ញៀវ MQTT",
  "MQTT publish tester": "ឧបករណ៍សាកល្បងការផ្សាយ MQTT",
  "MQTT subscription tester": "ឧបករណ៍សាកល្បងការជាវ MQTT",
  "STOMP client": "ម៉ាស៊ីនភ្ញៀវ STOMP",
  "REST API client": "ម៉ាស៊ីនភ្ញៀវ REST API",
  "SOAP API Client": "ម៉ាស៊ីនភ្ញៀវ SOAP API",
  "SOAP Request Tester": "ឧបករណ៍សាកល្បងសំណើ SOAP",
  "JSON-RPC Request Tester": "ឧបករណ៍សាកល្បងសំណើ JSON-RPC",
  "XML-RPC Request Tester": "ឧបករណ៍សាកល្បងសំណើ XML-RPC",
  "Server-Sent Events client": "ម៉ាស៊ីនភ្ញៀវ Server-Sent Events",
  "Server-Sent Events tester": "ឧបករណ៍សាកល្បង Server-Sent Events",
  "WebSocket client": "ម៉ាស៊ីនភ្ញៀវ WebSocket",
  "WebSocket authentication tester": "ឧបករណ៍សាកល្បងការផ្ទៀងផ្ទាត់ WebSocket",
  "WebSocket connection monitor": "ឧបករណ៍តាមដានការតភ្ជាប់ WebSocket",
  "WebSocket connection test": "ការសាកល្បងការតភ្ជាប់ WebSocket",
  "WebSocket message sender": "ឧបករណ៍ផ្ញើសារ WebSocket",
  "WebSocket ping/pong tester": "ឧបករណ៍សាកល្បង ping/pong WebSocket",
  "WebSocket reconnection tester": "ឧបករណ៍សាកល្បងការតភ្ជាប់ឡើងវិញ WebSocket",
  "Webhook Replay": "ការចាក់ webhook ឡើងវិញ",
  "Webhook Sender": "ឧបករណ៍ផ្ញើ Webhook",
  "API request test": "ការសាកល្បងសំណើ API",
  "File download test": "ការសាកល្បងទាញយកឯកសារ",
  "File upload test": "ការសាកល្បងផ្ទុកឯកសារឡើង",
  "Form URL encoded test": "ការសាកល្បងទម្រង់ URL encoded",
  "HEAD request test": "ការសាកល្បងសំណើ HEAD",
  "OPTIONS request test": "ការសាកល្បងសំណើ OPTIONS",
  "Multipart form data test": "ការសាកល្បងទិន្នន័យទម្រង់ multipart",
  "Request schema validation": "ការផ្ទៀងផ្ទាត់ schema នៃសំណើ",
  "Response schema validation": "ការផ្ទៀងផ្ទាត់ schema នៃការឆ្លើយតប",
  "Webhook Listener (local feed)": "កម្មវិធីស្តាប់ Webhook (ព័ត៌មានក្នុងម៉ាស៊ីន)",
  "Webhook Receiver (local inspector)": "កម្មវិធីទទួល Webhook (ឧបករណ៍ពិនិត្យក្នុងម៉ាស៊ីន)",
  "Webhook Delivery History (local log view)": "ប្រវត្តិដឹកជញ្ជូន Webhook (ទិដ្ឋភាពកំណត់ហេតុក្នុងម៉ាស៊ីន)",
  "Starter receiver (express)": "កម្មវិធីទទួលចាប់ផ្តើម (express)",
  "Authorization URL": "URL ការអនុញ្ញាត",
  "Authorization header": "Header Authorization",
  "Canonical string (between the markers)": "ខ្សែអក្សរ canonical (រវាងសញ្ញាសម្គាល់)",
  "Credential scope": "វិសាលភាពព័ត៌មានសម្ងាត់",
  "Headers to send": "Header ដែលត្រូវផ្ញើ",
  "Keep for the callback": "រក្សាទុកសម្រាប់ callback",
  "Problem Details (RFC 9457)": "ព័ត៌មានលម្អិតបញ្ហា (RFC 9457)",
  "SIMULATION (no network, fake values)": "ការក្លែងធ្វើ (គ្មានបណ្តាញ តម្លៃក្លែងក្លាយ)",
  "Signature base string": "ខ្សែអក្សរមូលដ្ឋានហត្ថលេខា",
  "Signing key": "សោសម្រាប់ចុះហត្ថលេខា",
  "String to sign": "ខ្សែអក្សរសម្រាប់ចុះហត្ថលេខា",
  "Structural diff": "ភាពខុសគ្នាតាមរចនាសម្ព័ន្ធ",
  "Validate the id_token": "ផ្ទៀងផ្ទាត់ id_token",
  "Assertion lines (paste into the Assertion Testers)": "បន្ទាត់ការអះអាង (បិទភ្ជាប់ទៅក្នុងឧបករណ៍សាកល្បងការអះអាង)",
  "CRUD coverage (a resource without full CRUD is fine when intentional)": "ការគ្របដណ្តប់ CRUD (ធនធានដែលគ្មាន CRUD ពេញលេញអាចទទួលយកបាន ប្រសិនបើដោយចេតនា)",
  "Data outline": "គ្រោងទិន្នន័យ",
  "Error codes": "កូដកំហុស",
  "Message sequence (graphql-transport-ws)": "លំដាប់សារ (graphql-transport-ws)",
  "No -proto given: the server must have reflection enabled.": "មិនបានផ្តល់ -proto៖ ម៉ាស៊ីនបម្រើត្រូវតែបើក reflection។",
  "Raw HTTP request": "សំណើ HTTP ដើម",
  "HTTP request": "សំណើ HTTP",
  "HTTP file": "ឯកសារ HTTP",
  "Requested but missing from data": "បានស្នើ ប៉ុន្តែបាត់ពីទិន្នន័យ",
  "Rules applied": "ច្បាប់ដែលបានអនុវត្ត",
  "Simulated answer (in memory)": "ចម្លើយដែលបានក្លែងធ្វើ (ក្នុងអង្គចងចាំ)",
  "then send the messages above, one per line": "បន្ទាប់មកផ្ញើសារខាងលើ មួយបន្ទាត់ម្តង",
  "formatted schema": "schema ដែលបានរៀបចំ",
  "OWASP API Security Top 10 2023": "OWASP API Security Top 10 ២០២៣",
  "control packet (MQTT 3.1.1 / 5.0)": "កញ្ចប់បញ្ជា (MQTT 3.1.1 / 5.0)",

  "Analysis of the pasted log": "ការវិភាគកំណត់ហេតុដែលបានបិទភ្ជាប់",
  "Browser support": "ការគាំទ្រក្នុងកម្មវិធីរុករក",
  "Call shape": "រូបរាងនៃការហៅ",
  "Check it locally": "ពិនិត្យនៅលើម៉ាស៊ីនរបស់អ្នក",
  "Command line": "ពាក្យបញ្ជា",
  "Connection plan": "ផែនការតភ្ជាប់",
  "Equivalent cURL (gRPC-Web)": "cURL សមមូល (gRPC-Web)",
  "Equivalent command": "ពាក្យបញ្ជាសមមូល",
  "Equivalent grpcurl (native gRPC)": "grpcurl សមមូល (gRPC ដើម)",
  "Equivalent commands (run in a terminal; these CAN send custom headers)": "ពាក្យបញ្ជាសមមូល (ដំណើរការក្នុង terminal ហើយអាចផ្ញើ header ផ្ទាល់ខ្លួនបាន)",
  "Filter validation": "ការផ្ទៀងផ្ទាត់តម្រង",
  "Frame simulation (request direction, gRPC wire format)": "ការក្លែងធ្វើ frame (ទិសសំណើ ទ្រង់ទ្រាយ gRPC wire)",
  "Handshake sent by the browser": "Handshake ដែលកម្មវិធីរុករកផ្ញើ",
  "Measure each coding locally": "វាស់ការបង្ហាប់នីមួយៗនៅលើម៉ាស៊ីនរបស់អ្នក",
  "Normalised command": "ពាក្យបញ្ជាដែលបានធ្វើឱ្យមានលំនាំដូចគ្នា",
  "Only in A": "មានតែក្នុង A",
  "Only in B": "មានតែក្នុង B",
  "Preference order": "លំដាប់ចំណូលចិត្ត",
  "Reproduce locally": "ធ្វើឡើងវិញនៅលើម៉ាស៊ីនរបស់អ្នក",
  "Request headers": "Header នៃសំណើ",
  "Request line": "បន្ទាត់សំណើ",
  "See every hop (run locally)": "មើលគ្រប់ការបញ្ជូនបន្ត (ដំណើរការនៅលើម៉ាស៊ីនរបស់អ្នក)",
  "Server snippets": "កូដគំរូសម្រាប់ម៉ាស៊ីនបម្រើ",
  "Simulated backoff schedule": "កាលវិភាគ backoff ដែលបានក្លែងធ្វើ",
  "Simulated server": "ម៉ាស៊ីនបម្រើដែលបានក្លែងធ្វើ",
  "Start line": "បន្ទាត់ចាប់ផ្តើម",
  "Status line": "បន្ទាត់ស្ថានភាព",
  "Stream summary": "សេចក្តីសង្ខេបនៃ stream",
  "The three browser-compatible schemes": "គ្រោងការណ៍ទាំងបីដែលត្រូវគ្នាជាមួយកម្មវិធីរុករក",
  "Try it locally": "សាកល្បងនៅលើម៉ាស៊ីនរបស់អ្នក",
  "Validation: no problems found": "ការផ្ទៀងផ្ទាត់៖ រកមិនឃើញបញ្ហា",
  "Versions at a glance": "កំណែមើលមួយភ្លែត",
  "What it means": "អត្ថន័យ",
  "Wire text (^@ = NUL byte)": "អត្ថបទ wire (^@ = បៃ NUL)",
  "gRPC-Web / HTTP headers": "Header gRPC-Web / HTTP",
  "grpcurl command": "ពាក្យបញ្ជា grpcurl",
  "Check of the pasted response": "ការពិនិត្យការឆ្លើយតបដែលបានបិទភ្ជាប់",
  "Checks (not evaluated in a dry run)": "ការពិនិត្យ (មិនត្រូវបានវាយតម្លៃក្នុង dry run)",
  "Decoded pasted response": "ការឆ្លើយតបដែលបានបិទភ្ជាប់ បន្ទាប់ពីឌិកូដ",
  "What your endpoint should answer": "អ្វីដែល endpoint របស់អ្នកគួរឆ្លើយ",
  "How the signature is computed": "របៀបគណនាហត្ថលេខា",
  "Table of contents": "មាតិកា",
  "Intermediate values": "តម្លៃកម្រិតកណ្តាល",
  "Signature base": "មូលដ្ឋានហត្ថលេខា",
  "Canonical request": "សំណើ canonical",
  "Authentication request": "សំណើផ្ទៀងផ្ទាត់",
  "Discovery document": "ឯកសារ discovery",
  "Route definition": "និយមន័យ route",
  "Declared directives": "Directive ដែលបានប្រកាស",
  "Reflection list": "បញ្ជី reflection",
};

const EXACT: Record<string, string> = {
  // notes and plan lines
  "Dry run: nothing was sent.": "Dry run៖ មិនបានផ្ញើអ្វីទេ។",
  "DRY RUN: nothing was sent.": "DRY RUN៖ មិនបានផ្ញើអ្វីទេ។",
  "Dry run: nothing was sent. Uncheck dry run to open the connection from this browser.":
    "Dry run៖ មិនបានផ្ញើអ្វីទេ។ ដកធីក dry run ដើម្បីបើកការតភ្ជាប់ពីកម្មវិធីរុករកនេះ។",
  "Dry run: no connection was opened.": "Dry run៖ មិនបានបើកការតភ្ជាប់ទេ។",
  "Dry run: nothing was opened.": "Dry run៖ មិនបានបើកអ្វីទេ។",
  "Dry run: no real attempts were made.": "Dry run៖ មិនមានការព្យាយាមពិតប្រាកដទេ។",
  "No problems found.": "រកមិនឃើញបញ្ហាទេ។",
  "No contract problems found.": "រកមិនឃើញបញ្ហាកិច្ចសន្យាទេ។",
  "Not evaluated in a dry run. After a real send these checks run:": "មិនត្រូវបានវាយតម្លៃក្នុង dry run ទេ។ បន្ទាប់ពីផ្ញើពិតប្រាកដ ការពិនិត្យទាំងនេះនឹងដំណើរការ៖",
  "Local validation: ok": "ការផ្ទៀងផ្ទាត់ក្នុងម៉ាស៊ីន៖ ល្អ",
  "Schema validation: OK": "ការផ្ទៀងផ្ទាត់ schema៖ ល្អ",
  "Signature VALID (HS256).": "ហត្ថលេខាត្រឹមត្រូវ (HS256)។",
  "VALID: the signature matches.": "ត្រឹមត្រូវ៖ ហត្ថលេខាត្រូវគ្នា។",
  "VALID: the variables match the operation.": "ត្រឹមត្រូវ៖ អថេរត្រូវគ្នានឹងប្រតិបត្តិការ។",
  "BREAKING: this change is not backward compatible": "ប៉ះពាល់៖ ការផ្លាស់ប្តូរនេះមិនត្រូវគ្នាជាមួយកំណែចាស់ទេ",
  "Decoded fields:": "វាលដែលបានឌិកូដ៖",
  "Equivalent cURL:": "cURL សមមូល៖",
  "Resolved text:": "អត្ថបទដែលបានដោះស្រាយ៖",
  "Top contributors:": "ធាតុដែលចូលរួមច្រើនបំផុត៖",
  "Wire breakdown:": "ការបំបែក wire៖",
  "Variables (nothing is stored):": "អថេរ (មិនរក្សាទុកអ្វីទេ)៖",
  "Python requests:": "Python requests៖",
  "Defined but unused: none": "បានកំណត់ប៉ុន្តែមិនប្រើ៖ គ្មាន",
  "Response headers on a rejected request:": "Header នៃការឆ្លើយតបលើសំណើដែលត្រូវបានបដិសេធ៖",
  "Largest top-level fields": "វាលកម្រិតលើធំបំផុត",
  "Key names repeated most (bytes spent on names)": "ឈ្មោះ key ដែលស្ទួនច្រើនបំផុត (បៃដែលអស់លើឈ្មោះ)",
  "Dependency budget (sequential)": "ថវិកាភាពអាស្រ័យ (តាមលំដាប់)",
  "First requests": "សំណើដំបូង",
  "Health check": "ការត្រួតពិនិត្យសុខភាព",
  "Note: Packets this run will send:": "ចំណាំ៖ Packet ដែលការដំណើរការនេះនឹងផ្ញើ៖",
  "Note: Packets this run will send (wire form):": "ចំណាំ៖ Packet ដែលការដំណើរការនេះនឹងផ្ញើ (ទម្រង់ wire)៖",
  "Note: Frames this run will send (^@ = NUL byte):": "ចំណាំ៖ Frame ដែលការដំណើរការនេះនឹងផ្ញើ (^@ = បៃ NUL)៖",
  "Note: Equivalent terminal commands (native TCP):": "ចំណាំ៖ ពាក្យបញ្ជា terminal សមមូល (TCP ដើម)៖",
  "Note: browsers can only read the answer when the server allows CORS for this site.":
    "ចំណាំ៖ កម្មវិធីរុករកអាចអានចម្លើយបានតែនៅពេលម៉ាស៊ីនបម្រើអនុញ្ញាត CORS សម្រាប់គេហទំព័រនេះ។",
  "Secrets in the cURL below are redacted.": "ទិន្នន័យសម្ងាត់ក្នុង cURL ខាងក្រោមត្រូវបានបិទបាំង។",
  "Browsers forbid setting the Cookie header in fetch/XHR: they send stored cookies themselves.":
    "កម្មវិធីរុករកហាមកំណត់ header Cookie ក្នុង fetch/XHR៖ ពួកវាផ្ញើ cookie ដែលបានរក្សាទុកដោយខ្លួនឯង។",
  "Browsers follow redirects internally: only the final URL and a redirected flag are visible, not the hops.":
    "កម្មវិធីរុករកដើរតាមការបញ្ជូនបន្តផ្ទៃក្នុង៖ មើលឃើញតែ URL ចុងក្រោយ និងទង់ redirected ប៉ុណ្ណោះ មិនឃើញគ្រប់ជំហានទេ។",
  "Authorization headers cannot be set from a browser WebSocket: use one of the schemes above or a terminal client.":
    "មិនអាចកំណត់ header Authorization ពី WebSocket របស់កម្មវិធីរុករកបានទេ៖ សូមប្រើគ្រោងការណ៍មួយខាងលើ ឬ client ក្នុង terminal។",
  "Subprotocols offered: (none)": "Subprotocol ដែលផ្តល់៖ (គ្មាន)",
  "Requests consume CPU, memory, bandwidth or paid services without limits, enabling denial of service and cost abuse.":
    "សំណើប្រើ CPU ការចងចាំ កម្រិតបញ្ជូន ឬសេវាបង់ប្រាក់ដោយគ្មានដែនកំណត់ ធ្វើឱ្យអាចបដិសេធសេវា និងបង្កការចំណាយលើស។",
  // OWASP API Security Top 10 (2023)
  "# OWASP API Security Top 10 (2023)": "# OWASP API Security Top 10 (២០២៣)",
  "# API security checklist": "# បញ្ជីត្រួតពិនិត្យសុវត្ថិភាព API",
  "Broken Object Level Authorization": "ការអនុញ្ញាតកម្រិតវត្ថុដែលខូច",
  "Broken Authentication": "ការផ្ទៀងផ្ទាត់ដែលខូច",
  "Broken Object Property Level Authorization": "ការអនុញ្ញាតកម្រិតលក្ខណៈវត្ថុដែលខូច",
  "Unrestricted Resource Consumption": "ការប្រើធនធានដោយគ្មានដែនកំណត់",
  "Broken Function Level Authorization": "ការអនុញ្ញាតកម្រិតមុខងារដែលខូច",
  "Unrestricted Access to Sensitive Business Flows": "ការចូលដំណើរការដោយគ្មានដែនកំណត់ទៅលំហូរអាជីវកម្មរសើប",
  "Server Side Request Forgery": "ការក្លែងសំណើនៅផ្នែកម៉ាស៊ីនបម្រើ (SSRF)",
  "Security Misconfiguration": "ការកំណត់សុវត្ថិភាពមិនត្រឹមត្រូវ",
  "Improper Inventory Management": "ការគ្រប់គ្រងបញ្ជីសារពើភ័ណ្ឌមិនសមរម្យ",
  "Unsafe Consumption of APIs": "ការប្រើ API ដោយមិនមានសុវត្ថិភាព",
  "APIs expose endpoints that take an object id; without a per-object check an attacker swaps ids to read or change other users' data.":
    "API បើក endpoint ដែលទទួលលេខសម្គាល់វត្ថុ ប្រសិនបើគ្មានការត្រួតពិនិត្យលើវត្ថុនីមួយៗ អ្នកវាយប្រហារអាចប្តូរលេខសម្គាល់ ដើម្បីអាន ឬកែទិន្នន័យអ្នកប្រើផ្សេង។",
  "Weak or wrongly implemented authentication (credential stuffing, weak tokens, missing expiry) lets attackers assume other identities.":
    "ការផ្ទៀងផ្ទាត់ខ្សោយ ឬអនុវត្តខុស (credential stuffing, token ខ្សោយ, គ្មានកាលកំណត់) អនុញ្ញាតឱ្យអ្នកវាយប្រហារក្លែងជាអត្តសញ្ញាណផ្សេង។",
  "Combines excessive data exposure and mass assignment: users read or write object properties they must not.":
    "បញ្ចូលគ្នានូវការបង្ហាញទិន្នន័យលើស និង mass assignment៖ អ្នកប្រើអាន ឬសរសេរលក្ខណៈវត្ថុដែលមិនគួរអាចធ្វើបាន។",
  "Complex access policies hide administrative functions behind guessable paths and methods that regular users can call.":
    "គោលការណ៍ចូលដំណើរការស្មុគស្មាញលាក់មុខងារអ្នកគ្រប់គ្រងក្រោយផ្លូវ និងវិធីដែលអាចទាយបាន ហើយអ្នកប្រើធម្មតាអាចហៅបាន។",
  "Legitimate flows (purchase, booking, comments) are abused at scale by automation, harming the business.":
    "លំហូរស្របច្បាប់ (ទិញ កក់ មតិយោបល់) ត្រូវបានរំលោភយ៉ាងធំដោយស្វ័យប្រវត្តិកម្ម ធ្វើឱ្យខូចអាជីវកម្ម។",
  "The API fetches a user-supplied URL without validation, letting attackers reach internal services and cloud metadata.":
    "API ទាញ URL ដែលអ្នកប្រើផ្តល់ដោយមិនផ្ទៀងផ្ទាត់ ធ្វើឱ្យអ្នកវាយប្រហារចូលដល់សេវាផ្ទៃក្នុង និង metadata ក្លៀវ។",
  "Missing hardening, permissive CORS, verbose errors, unpatched systems or default settings across the stack.":
    "ខ្វះការពង្រឹង, CORS ទូលាយពេក, កំហុសលម្អិតពេក, ប្រព័ន្ធមិនបានជួសជុល ឬការកំណត់លំនាំដើមនៅទូទាំង stack។",
  "Old API versions, forgotten hosts and undocumented endpoints stay exposed with weaker protection.":
    "កំណែ API ចាស់ ម៉ាស៊ីនដែលភ្លេច និង endpoint ដែលគ្មានឯកសារ នៅតែបើកចំហជាមួយការការពារខ្សោយជាង។",
  "Developers trust data from third-party APIs more than user input, so a compromised upstream attacks your service.":
    "អ្នកអភិវឌ្ឍទុកចិត្តទិន្នន័យពី API ភាគីទីបីជាងការបញ្ចូលរបស់អ្នកប្រើ ដូច្នេះ upstream ដែលត្រូវបានលួចចូលវាយប្រហារសេវារបស់អ្នក។",
  "Check that the caller owns or may access the object in every handler.": "ពិនិត្យថាអ្នកហៅជាម្ចាស់ ឬអាចចូលដំណើរការវត្ថុក្នុងគ្រប់ handler។",
  "Use unpredictable ids (UUIDv4) as defence in depth, not as the control.": "ប្រើលេខសម្គាល់ដែលទាយមិនបាន (UUIDv4) ជាការការពារបន្ថែម មិនមែនជាការគ្រប់គ្រងសំខាន់ទេ។",
  "Write tests that call each endpoint with another user's id.": "សរសេរតេស្តដែលហៅ endpoint នីមួយៗដោយប្រើលេខសម្គាល់របស់អ្នកប្រើផ្សេង។",
  "Rate-limit and monitor login, token and reset endpoints; support MFA.": "កំណត់អត្រា និងតាមដាន endpoint ចូលប្រើ token និងកំណត់ពាក្យសម្ងាត់ឡើងវិញ; គាំទ្រ MFA។",
  "Validate JWT signature, algorithm, iss, aud and exp; short-lived tokens.": "ផ្ទៀងផ្ទាត់ហត្ថលេខា JWT, algorithm, iss, aud និង exp; ប្រើ token អាយុខ្លី។",
  "Never accept credentials in URLs; protect password reset flows.": "កុំទទួលព័ត៌មានសម្ងាត់ក្នុង URL; ការពារលំហូរកំណត់ពាក្យសម្ងាត់ឡើងវិញ។",
  "Return explicit response DTOs, never whole entities.": "ត្រឡប់ DTO ការឆ្លើយតបច្បាស់លាស់ កុំត្រឡប់ entity ទាំងមូល។",
  "Allow-list writable fields; reject unknown properties.": "ដាក់បញ្ជីអនុញ្ញាតលើវាលដែលសរសេរបាន; បដិសេធលក្ខណៈមិនស្គាល់។",
  "Check property-level permissions (for example role, isAdmin, price).": "ពិនិត្យសិទ្ធិកម្រិតលក្ខណៈ (ឧទាហរណ៍ role, isAdmin, price)។",
  "Rate limits, quotas, timeouts, payload and page-size caps.": "កំណត់អត្រា កូតា timeout និងដែនកំណត់ទំហំ payload និងទំព័រ។",
  "Limit expensive operations (batching, GraphQL depth, file processing).": "កំណត់ប្រតិបត្តិការថ្លៃ (batching, ជម្រៅ GraphQL, ដំណើរការឯកសារ)។",
  "Budget alerts for third-party paid services (SMS, e-mail).": "ជូនដំណឹងថវិកាសម្រាប់សេវាបង់ប្រាក់ភាគីទីបី (SMS, អ៊ីមែល)។",
  "Deny by default; require explicit roles for admin functions.": "បដិសេធតាមលំនាំដើម; តម្រូវតួនាទីច្បាស់លាស់សម្រាប់មុខងារអ្នកគ្រប់គ្រង។",
  "Review every method on every path (PUT/DELETE on read endpoints).": "ពិនិត្យគ្រប់វិធីលើគ្រប់ផ្លូវ (PUT/DELETE លើ endpoint សម្រាប់អាន)។",
  "Separate admin APIs from public APIs.": "បំបែក API អ្នកគ្រប់គ្រងពី API សាធារណៈ។",
  "Identify flows with business value and cap their volume per user/device.": "កំណត់អត្តសញ្ញាណលំហូរដែលមានតម្លៃអាជីវកម្ម និងកំណត់បរិមាណក្នុងមួយអ្នកប្រើ/ឧបករណ៍។",
  "Add friction (CAPTCHA, step-up, delays) where abuse is likely.": "បន្ថែមឧបសគ្គ (CAPTCHA, step-up, ការពន្យារ) នៅកន្លែងដែលអាចមានការរំលោភ។",
  "Detect and block automated usage patterns.": "រកឃើញ និងរារាំងលំនាំប្រើប្រាស់ស្វ័យប្រវត្តិ។",
  "Allow-list schemes, hosts and ports; resolve DNS and block private ranges.": "ដាក់បញ្ជីអនុញ្ញាតលើ scheme ម៉ាស៊ីន និងច្រក; ដោះស្រាយ DNS និងរារាំងជួរឯកជន។",
  "Disable redirects or re-validate each hop.": "បិទការបញ្ជូនបន្ត ឬផ្ទៀងផ្ទាត់ឡើងវិញគ្រប់ជំហាន។",
  "Isolate fetchers in a network segment without internal access.": "ញែកផ្នែកទាញទិន្នន័យក្នុងចម្រៀកបណ្តាញដែលគ្មានការចូលដំណើរការផ្ទៃក្នុង។",
  "Repeatable hardening and patching; remove default accounts and debug features.": "ការពង្រឹង និងជួសជុលដែលអាចធ្វើឡើងវិញ; ដកគណនីលំនាំដើម និងមុខងារ debug។",
  "Strict CORS, security headers, TLS everywhere.": "CORS តឹងរ៉ឹង, header សុវត្ថិភាព, TLS គ្រប់ទីកន្លែង។",
  "Generic error messages; review configuration in CI.": "សារកំហុសទូទៅ; ពិនិត្យការកំណត់ក្នុង CI។",
  "Keep an inventory of hosts, versions, environments and data flows.": "រក្សាបញ្ជីសារពើភ័ណ្ឌនៃម៉ាស៊ីន កំណែ បរិស្ថាន និងលំហូរទិន្នន័យ។",
  "Retire deprecated versions; keep non-production data out of test hosts.": "ឈប់ប្រើកំណែលែងគាំទ្រ; កុំដាក់ទិន្នន័យមិនមែនផលិតកម្មលើម៉ាស៊ីនសាកល្បង។",
  "Generate and review OpenAPI documentation automatically.": "បង្កើត និងពិនិត្យឯកសារ OpenAPI ដោយស្វ័យប្រវត្តិ។",
  "Validate and sanitise upstream responses like any untrusted input.": "ផ្ទៀងផ្ទាត់ និងសម្អាតការឆ្លើយតបពី upstream ដូចទិន្នន័យមិនគួរទុកចិត្ត។",
  "Use TLS, timeouts and size limits; do not follow redirects blindly.": "ប្រើ TLS, timeout និងដែនកំណត់ទំហំ; កុំដើរតាមការបញ្ជូនបន្តដោយងងឹតងងល់។",
  "Limit what upstream data may influence (queries, files, URLs).": "កំណត់អ្វីដែលទិន្នន័យ upstream អាចជះឥទ្ធិពល (សំណួរ ឯកសារ URL)។",
  // fix hints
  "Accept Idempotency-Key on POST (and PATCH) that create or charge.": "ទទួល Idempotency-Key លើ POST (និង PATCH) ដែលបង្កើត ឬគិតប្រាក់។",
  "Declare 400/401/404/422 (or default) with a Problem schema.": "ប្រកាស 400/401/404/422 (ឬ default) ជាមួយ schema Problem។",
  "Add rate limiting at the gateway or in the app.": "បន្ថែមការកំណត់អត្រានៅ gateway ឬក្នុងកម្មវិធី។",
  "Confirm each is intentionally public.": "បញ្ជាក់ថាទាំងអស់នេះសាធារណៈដោយចេតនា។",
  "Disable it in production.": "បិទវាក្នុងផលិតកម្ម។",
  "Expose only health and info, and protect the rest.": "បើកតែ health និង info ហើយការពារផ្នែកផ្សេងទៀត។",
  "Keep only code, message and requestId in production errors.": "រក្សាតែ code, message និង requestId ក្នុងកំហុសផលិតកម្ម។",
  "Move it to a secret manager or environment variable and rotate it.": "ផ្លាស់ទៅកម្មវិធីគ្រប់គ្រងសម្ងាត់ ឬ environment variable ហើយផ្លាស់ប្តូរវា។",
  "Remove or genericise it.": "ដកចេញ ឬធ្វើឱ្យទូទៅ។",
  "Remove them or apply them.": "ដកចេញ ឬអនុវត្តវា។",
  "Require a write/delete scope.": "តម្រូវ scope សរសេរ/លុប។",
  "Require an admin scope or role (function-level authorization).": "តម្រូវ scope ឬតួនាទីអ្នកគ្រប់គ្រង (ការអនុញ្ញាតកម្រិតមុខងារ)។",
  "Return a generic message and a correlation id; log the details server-side only.": "ត្រឡប់សារទូទៅ និង correlation id; កត់ត្រាព័ត៌មានលម្អិតតែនៅម៉ាស៊ីនបម្រើ។",
  "Use a random 32+ byte secret from a secret manager.": "ប្រើសម្ងាត់ចៃដន្យ 32+ បៃ ពីកម្មវិធីគ្រប់គ្រងសម្ងាត់។",
  "Verify the caller may access THIS object in every handler and test it with two users.": "ផ្ទៀងផ្ទាត់ថាអ្នកហៅអាចចូលដំណើរការវត្ថុនេះក្នុងគ្រប់ handler ហើយសាកល្បងជាមួយអ្នកប្រើពីរនាក់។",
  'Add """description""" strings; they show up in tooling and docs.': 'បន្ថែមខ្សែអក្សរ """description"""; វាបង្ហាញក្នុងឧបករណ៍ និងឯកសារ។',
  "Clients must handle unknown union members; announce it.": "Client ត្រូវដោះស្រាយសមាជិក union មិនស្គាល់; ត្រូវប្រកាស។",
  "Clients with exhaustive switches may break; announce it and make clients handle unknown values.": "Client ដែលមាន switch គ្រប់ករណីអាចខូច; ប្រកាស ហើយឱ្យ client ដោះស្រាយតម្លៃមិនស្គាល់។",
  "Deprecate the enum value instead of removing it.": "សម្គាល់តម្លៃ enum ថាលែងប្រើ ជំនួសឱ្យការលុប។",
  "Deprecate the field with @deprecated(reason:) first and remove it later.": "សម្គាល់វាលថាលែងប្រើជាមួយ @deprecated(reason:) ជាមុន ហើយលុបនៅពេលក្រោយ។",
  "Keep accepting the argument (ignore it) and deprecate it.": "នៅតែទទួល argument (មិនអើពើ) ហើយសម្គាល់ថាលែងប្រើ។",
  "Keep the old type; add a new field with the new type and deprecate the old one.": "រក្សាប្រភេទចាស់; បន្ថែមវាលថ្មីជាមួយប្រភេទថ្មី ហើយសម្គាល់វាលចាស់ថាលែងប្រើ។",
  "Keep the type and mark it @deprecated, or add it back; remove it only in a major version.": "រក្សាប្រភេទ ហើយសម្គាល់ @deprecated ឬបន្ថែមវាមកវិញ; លុបតែក្នុងកំណែធំ។",
  "Make the new input field optional or give it a default.": "ធ្វើឱ្យវាលបញ្ចូលថ្មីជាជម្រើស ឬផ្តល់តម្លៃលំនាំដើម។",
  "Safe for old clients; document the new argument.": "សុវត្ថិភាពសម្រាប់ client ចាស់; ចងក្រងឯកសារ argument ថ្មី។",
  // REST best-practice checks
  "URL naming is lower-case kebab-case with no verbs, extensions or trailing slashes": "ឈ្មោះ URL ជា kebab-case អក្សរតូច គ្មានកិរិយាសព្ទ កន្ទុយឯកសារ ឬ slash ចុង",
  "Collections are plural nouns": "Collection ជានាមពហុវចនៈ",
  "The API is versioned": "API មានកំណែ",
  "Nesting is at most 2 resource levels": "ការដាក់ជាន់ក្នុងមានយ៉ាងច្រើន 2 កម្រិតធនធាន",
  "POST on a collection creates, PUT/PATCH/DELETE target one item": "POST លើ collection បង្កើត, PUT/PATCH/DELETE ផ្តោតលើធាតុតែមួយ",
  "Collection GETs are paginated": "GET នៃ collection មានការបែងចែកទំព័រ",
  "Operations declare 4xx error responses": "ប្រតិបត្តិការប្រកាសការឆ្លើយតបកំហុស 4xx",
  "Creating POSTs accept an Idempotency-Key": "POST ដែលបង្កើតទទួល Idempotency-Key",
  "Creating POST answers 201 Created": "POST ដែលបង្កើតឆ្លើយ 201 Created",
  "DELETE answers 204 (or 200/202)": "DELETE ឆ្លើយ 204 (ឬ 200/202)",
  "GET and DELETE have no request body": "GET និង DELETE គ្មាន body សំណើ",
  "Errors use application/problem+json (RFC 9457)": "កំហុសប្រើ application/problem+json (RFC 9457)",
  "Servers use https": "ម៉ាស៊ីនបម្រើប្រើ https",
  "Authentication is declared": "ការផ្ទៀងផ្ទាត់ត្រូវបានប្រកាស",
  "Operations are grouped with tags": "ប្រតិបត្តិការត្រូវបានដាក់ជាក្រុមដោយ tag",
  "Operations have an operationId and a summary": "ប្រតិបត្តិការមាន operationId និងសេចក្តីសង្ខេប",
  "429 Too Many Requests is documented": "429 Too Many Requests មានក្នុងឯកសារ",
  // security-config findings
  "All management/actuator endpoints are exposed.": "endpoint គ្រប់គ្រង/actuator ទាំងអស់ត្រូវបានបើកចំហ។",
  "A default or guessable secret is configured.": "សម្ងាត់លំនាំដើម ឬអាចទាយបានត្រូវបានកំណត់។",
  "Debug / development mode is enabled.": "របៀប debug / អភិវឌ្ឍត្រូវបានបើក។",
  "No rate-limit setting found in this snippet.": "រកមិនឃើញការកំណត់ rate limit ក្នុងអត្ថបទនេះទេ។",
  "Permissions-Policy is missing.": "ខ្វះ Permissions-Policy។",
  "The JSON error contains diagnostic field(s): trace.": "កំហុស JSON មានវាលវិនិច្ឆ័យ៖ trace។",
  "The secret is shorter than 32 characters: brute-forceable.": "សម្ងាត់ខ្លីជាង 32 តួអក្សរ៖ អាចវាយប្រហារដោយកម្លាំងបាន។",
  "No exp claim: the token never expires.": "គ្មាន claim exp៖ token មិនដែលផុតកំណត់ទេ។",
  "Self-signed: clients will not trust it unless it is pinned or added to a trust store.": "ចុះហត្ថលេខាដោយខ្លួនឯង៖ client នឹងមិនទុកចិត្តទេ លុះត្រាតែបានភ្ជាប់ ឬបន្ថែមក្នុង trust store។",
  "No PKCE: required for public clients and recommended for all (RFC 9700).": "គ្មាន PKCE៖ ចាំបាច់សម្រាប់ client សាធារណៈ និងណែនាំសម្រាប់ទាំងអស់ (RFC 9700)។",
  "No Secure attribute: the cookie also travels over plain HTTP.": "គ្មាន attribute Secure៖ cookie ក៏ធ្វើដំណើរលើ HTTP ធម្មតាដែរ។",
  "JSON is always UTF-8: omit charset (it is not defined for application/json).": "JSON តែងតែជា UTF-8៖ លុប charset (មិនត្រូវបានកំណត់សម្រាប់ application/json)។",
  "Expires is more than 400 days away; browsers cap it.": "Expires ឆ្ងាយជាង 400 ថ្ងៃ; កម្មវិធីរុករកកំណត់ដែនកំណត់។",
  // network client notes
  "Compress the response and keep payloads small.": "បង្ហាប់ការឆ្លើយតប និងរក្សា payload ឱ្យតូច។",
  "Compressible: enable gzip/brotli on the wire.": "អាចបង្ហាប់បាន៖ បើក gzip/brotli លើបណ្តាញ។",
  "Compressible on the wire: no": "អាចបង្ហាប់លើបណ្តាញ៖ ទេ",
  "Compare in UTC epoch seconds, never local time strings.": "ប្រៀបធៀបជាវិនាទី epoch UTC កុំប្រើខ្សែម៉ោងក្នុងតំបន់។",
  "Keep the window short (30 s - 5 min) and tell clients to sync with NTP.": "រក្សាបង្អួចឱ្យខ្លី (30 វិនាទី - 5 នាទី) ហើយប្រាប់ client ឱ្យធ្វើសមកាលកម្មជាមួយ NTP។",
  "Reject anything outside the window AND remember the nonce/signature until the window ends.": "បដិសេធអ្វីក៏ដោយក្រៅបង្អួច ហើយចងចាំ nonce/ហត្ថលេខារហូតដល់បង្អួចបញ្ចប់។",
  "Handle trailers: the status arrives only at the end, after all messages.": "ដោះស្រាយ trailer៖ ស្ថានភាពមកដល់តែនៅចុងបញ្ចប់ បន្ទាប់ពីសារទាំងអស់។",
  "Respect flow control: a slow reader makes the sender block.": "គោរពការគ្រប់គ្រងលំហូរ៖ អ្នកអានយឺតធ្វើឱ្យអ្នកផ្ញើត្រូវរង់ចាំ។",
  "Set a deadline (-max-time) so a stuck stream cannot hang forever.": "កំណត់ deadline (-max-time) ដើម្បីកុំឱ្យ stream ជាប់គាំងរហូត។",
  "It looks like a JWT: use the JWT Authentication Tester to inspect claims and expiry.": "វាមើលទៅដូច JWT៖ ប្រើ JWT Authentication Tester ដើម្បីពិនិត្យ claim និងកាលកំណត់។",
  "a request without id is a notification: the server must not answer it": "សំណើដែលគ្មាន id ជា notification៖ ម៉ាស៊ីនបម្រើមិនត្រូវឆ្លើយទេ",
  "the answer arrives within a few seconds (senders time out after 3 to 30 seconds)": "ចម្លើយមកដល់ក្នុងរយៈពេលប៉ុន្មានវិនាទី (អ្នកផ្ញើ timeout បន្ទាប់ពី 3 ដល់ 30 វិនាទី)",
  "the endpoint answers with a 2xx status (any 2xx)": "endpoint ឆ្លើយជាមួយស្ថានភាព 2xx (2xx ណាមួយ)",
  "the endpoint answers with a 2xx status (and echoes the challenge value)": "endpoint ឆ្លើយជាមួយស្ថានភាព 2xx (ហើយឆ្លុះតម្លៃ challenge)",
  "Rule of thumb: never reuse or renumber a field, reserve what you delete, add instead of change.": "ច្បាប់ទូទៅ៖ កុំប្រើឡើងវិញ ឬដាក់លេខវាលថ្មី, បម្រុងទុកអ្វីដែលលុប, បន្ថែមជំនួសឱ្យការផ្លាស់ប្តូរ។",
};

/** Message templates with data: [pattern, replacement] (replacement uses $1.. for the captured identifiers and numbers). */
const PATTERNS: [RegExp, string][] = [
  [/^Dry ?run: (\d+) request\(s\) prepared, nothing was sent\.$/i, "DRY RUN៖ បានរៀបចំសំណើ $1 ប៉ុន្តែមិនបានផ្ញើអ្វីទេ។"],
  [/^Assertions planned: (\d+) \(evaluated when the run is not a dry run\)\.$/, "ការអះអាងដែលបានគ្រោង៖ $1 (វាយតម្លៃនៅពេលមិនមែន dry run)។"],
  [/^Request chain: (\d+) step\(s\) \(dry run\)$/, "ខ្សែសង្វាក់សំណើ៖ $1 ជំហាន (dry run)"],
  [/^Batch API test: (\d+) request\(s\)$/, "សាកល្បង API ជាបាច់៖ $1 សំណើ"],
  [/^Breaking changes: (\d+)$/, "ការផ្លាស់ប្តូរដែលប៉ះពាល់៖ $1"],
  [/^Design score: (.+)$/, "ពិន្ទុរចនា៖ $1"],
  [/^Verdict: PASS \((.+)\)$/, "សេចក្តីសន្និដ្ឋាន៖ ជាប់ ($1)"],
  [/^Verdict: FAIL(\s+)\((.+)\)$/, "សេចក្តីសន្និដ្ឋាន៖ បរាជ័យ$1($2)"],
  [/^Verdict: FAIL\s+Suggested version bump: (\w+)$/, "សេចក្តីសន្និដ្ឋាន៖ បរាជ័យ   កំណែដែលណែនាំឱ្យឡើង៖ $1"],
  [/^Verdict: BREAKING CHANGES FOUND\s+\((\d+) breaking, (\d+) non-breaking, (\d+) deprecated\)$/, "សេចក្តីសន្និដ្ឋាន៖ រកឃើញការផ្លាស់ប្តូរដែលប៉ះពាល់  ($1 ប៉ះពាល់, $2 មិនប៉ះពាល់, $3 លែងប្រើ)"],
  [/^Suggested semver bump: (\w+)$/, "ការឡើងកំណែ semver ដែលណែនាំ៖ $1"],
  [/^Result: ALL PASSED \((\d+) of (\d+) assertions passed\)$/, "លទ្ធផល៖ ជាប់ទាំងអស់ (ជាប់ការអះអាង $1 ក្នុងចំណោម $2)"],
  [/^Result: (\d+) passed, (\d+) failed, (\d+) not assessable of (\d+) checks$/, "លទ្ធផល៖ ជាប់ $1, បរាជ័យ $2, មិនអាចវាយតម្លៃ $3 ក្នុងចំណោមការពិនិត្យ $4"],
  [/^Header assertions: (\d+)\/(\d+) passed \(ALL PASS\)$/, "ការអះអាង header៖ ជាប់ $1/$2 (ជាប់ទាំងអស់)"],
  [/^Response assertions: (\d+)\/(\d+) passed \(ALL PASS\)$/, "ការអះអាងការឆ្លើយតប៖ ជាប់ $1/$2 (ជាប់ទាំងអស់)"],
  [/^Collection "(.+)": (\d+) error\(s\), (\d+) warning\(s\), (\d+) note\(s\)\. VALID$/, 'Collection "$1"៖ កំហុស $2, ការព្រមាន $3, ចំណាំ $4។ ត្រឹមត្រូវ'],
  [/^Environment file \((\w+)\): (\d+) error\(s\), (\d+) warning\(s\), (\d+) note\(s\)\. VALID$/, "ឯកសារ environment ($1)៖ កំហុស $2, ការព្រមាន $3, ចំណាំ $4។ ត្រឹមត្រូវ"],
  [/^Final status: (.+)$/, "ស្ថានភាពចុងក្រោយ៖ $1"],
  [/^Error rate \(4xx\/5xx\): (.+)$/, "អត្រាកំហុស (4xx/5xx)៖ $1"],
  [/^Total response time: (.+)$/, "ពេលវេលាឆ្លើយតបសរុប៖ $1"],
  [/^Total wait this run: (.+)$/, "ពេលរង់ចាំសរុបក្នុងការដំណើរការនេះ៖ $1"],
  [/^Total wait if every attempt fails: (.+)$/, "ពេលរង់ចាំសរុបប្រសិនបើគ្រប់ការព្យាយាមបរាជ័យ៖ $1"],
  [/^Worst-case total \(no jitter ceiling\): (.+)$/, "សរុបករណីអាក្រក់បំផុត (គ្មានដែនកំណត់ jitter)៖ $1"],
  [/^Timeout for (p\d+): (.+)$/, "Timeout សម្រាប់ $1៖ $2"],
  [/^Body size: (.+)$/, "ទំហំ body៖ $1"],
  [/^Size: (\d+) bytes of the (\d+) allowed$/, "ទំហំ៖ $1 បៃ ក្នុងចំណោម $2 ដែលអនុញ្ញាត"],
  [/^Bytes returned: (.+)$/, "បៃដែលត្រឡប់៖ $1"],
  [/^Headers in the response: (.+)$/, "Header ក្នុងការឆ្លើយតប៖ $1"],
  [/^Security headers missing: (.+)$/, "Header សុវត្ថិភាពដែលខ្វះ៖ $1"],
  [/^Listening for: (.+)$/, "កំពុងស្តាប់៖ $1"],
  [/^Subprotocols offered: (.+)$/, "Subprotocol ដែលផ្តល់៖ $1"],
  [/^Likely protocol: (.+)$/, "ពិធីការដែលទំនងជា៖ $1"],
  [/^Schema source: (.+)$/, "ប្រភព schema៖ $1"],
  [/^Events: (\d+), comments: (\d+), last event id: (.+)$/, "ព្រឹត្តិការណ៍៖ $1, មតិយោបល់៖ $2, id ព្រឹត្តិការណ៍ចុងក្រោយ៖ $3"],
  [/^Event types: (.+)$/, "ប្រភេទព្រឹត្តិការណ៍៖ $1"],
  [/^Fields counted: (\d+)\s+Aliased fields: (\d+)$/, "វាលដែលរាប់៖ $1   វាលដែលមាន alias៖ $2"],
  [/^Deepest nesting: (\d+) \(limit (\d+)\)$/, "ជម្រៅជាន់ក្នុងជ្រៅបំផុត៖ $1 (ដែនកំណត់ $2)"],
  [/^Entries: (\d+) of (\d+) after filters\. This tool keeps no history: the list exists only in this run\.$/, "ធាតុ៖ $1 ក្នុងចំណោម $2 បន្ទាប់ពីត្រង។ ឧបករណ៍នេះមិនរក្សាប្រវត្តិទេ៖ បញ្ជីមានតែក្នុងការដំណើរការនេះ។"],
  [/^Body: (\d+) chars of GraphQL(?:, (\d+) variables)?$/, "Body៖ GraphQL $1 តួអក្សរ"],
  [/^Security schemes \((\d+)\):$/, "គ្រោងការណ៍សុវត្ថិភាព ($1)៖"],
  [/^Multipart parts \((\d+), (.+) of data\):$/, "ផ្នែក multipart ($1, ទិន្នន័យ $2)៖"],
  [/^Line endings: (.+)$/, "ចុងបន្ទាត់៖ $1"],
  [/^Environment: (.+?)\s+\((\d+) variable\(s\), (\d+) marked secret\)$/, "Environment៖ $1  (អថេរ $2, សម្គាល់ជាសម្ងាត់ $3)"],
  [/^Reflection list \((\d+) name\(s\)\)$/, "បញ្ជី reflection (ឈ្មោះ $1)"],
  [/^Schema summary: (\d+) object types, (\d+) interfaces, (\d+) unions, (\d+) enums, (\d+) input types, (\d+) scalars, (\d+) directives$/, "សេចក្តីសង្ខេប schema៖ object $1, interface $2, union $3, enum $4, input type $5, scalar $6, directive $7"],
  [/^Response time test \((\d+) samples\)$/, "សាកល្បងពេលវេលាឆ្លើយតប (គំរូ $1)"],
  [/^Replay \((\d+)x\), expecting status (\d+)$/, "ចាក់ឡើងវិញ ($1 ដង) រំពឹងស្ថានភាព $2"],
  [/^Action: call (.+)$/, "សកម្មភាព៖ ហៅ $1"],
  [/^Request: (.+)$/, "សំណើ៖ $1"],
  [/^Collection: (.+?)(\s+\[.+\])$/, "Collection៖ $1$2"],
  [/^Defined in:(\s+)(.+)$/, "កំណត់ក្នុង៖$1$2"],
  [/^Status: (\d+ .+)$/, "ស្ថានភាព៖ $1"],
  [/^Typical use: (.+)$/, "ការប្រើទូទៅ៖ $1"],
  [/^Retry: do not retry unchanged$/, "ព្យាយាមម្តងទៀត៖ កុំព្យាយាមម្តងទៀតដោយមិនកែ"],
  [/^Retry:(\s+)depends on the method$/, "ព្យាយាមម្តងទៀត៖$1អាស្រ័យលើវិធី"],
  [/^Response body: allowed$/, "Body ការឆ្លើយតប៖ អនុញ្ញាត"],
  [/^Response body: (\w+)$/, "Body ការឆ្លើយតប៖ $1"],
  [/^Required \/ expected headers: (.+)$/, "Header ដែលតម្រូវ / រំពឹង៖ $1"],
  [/^Headers:(\s+)none required$/, "Header៖$1គ្មានតម្រូវ"],
  [/^Cache-Control: Fresh for (.+) in browsers\.$/, "Cache-Control៖ ស្រស់ក្នុងរយៈពេល $1 ក្នុងកម្មវិធីរុករក។"],
  [/^Fresh for (.+) in browsers\.$/, "ស្រស់ក្នុងរយៈពេល $1 ក្នុងកម្មវិធីរុករក។"],
  [/^Budget for (.+) at (.+): (.+)$/, "ថវិកាសម្រាប់ $1 ត្រង់ $2៖ $3"],
  [/^Target (.+): (MET|MISSED) \((.+)\)$/, "គោលដៅ $1៖ $2 ($3)"],
  [/^Limit: (\d+)\s+Verdict: REJECT \(over the limit\)$/, "ដែនកំណត់៖ $1   សេចក្តីសន្និដ្ឋាន៖ បដិសេធ (លើសដែនកំណត់)"],
  [/^Welch t \(mean\): (.+) \(within noise\)$/, "Welch t (មធ្យម)៖ $1 (ក្នុងដែនរំខាន)"],
  [/^Signature: (.+)$/, "ហត្ថលេខា៖ $1"],
  [/^Note: (.+)$/, "ចំណាំ៖ $1"],
  [/^Meaning:(\s+)(.+)$/, "អត្ថន័យ៖$1$2"],
  [/^Typical extensions: (.+)$/, "កន្ទុយឯកសារទូទៅ៖ $1"],
  [/^Recommended Content-Type: (.+)$/, "Content-Type ដែលណែនាំ៖ $1"],
  [/^Half-close after message (\d+): the client sends END_STREAM \(empty DATA frame with the END_STREAM flag\)\.$/, "បិទពាក់កណ្តាលក្រោយសារ $1៖ client ផ្ញើ END_STREAM (DATA frame ទទេជាមួយទង់ END_STREAM)។"],
  [/^Link: (.+)$/, "តំណ៖ $1"],
  [/^Variables? : (.+)$/, "អថេរ៖ $1"],
  [/^OK: (.+) matches (.+)$/, "ល្អ៖ $1 ត្រូវនឹង $2"],
  [/^Cache-Control: (.+)$/, "Cache-Control៖ $1"],
];

/** Message bodies with identifiers: [pattern, replacement]. Used behind verdict tags and `CODE:` prefixes. */
const MSG: [RegExp, string][] = [
  [/^Mutation was removed\.$/, "Mutation ត្រូវបានលុប។"],
  [/^Field (\S+) was removed\.$/, "វាល $1 ត្រូវបានលុប។"],
  [/^Argument (\S+) was removed\.$/, "Argument $1 ត្រូវបានលុប។"],
  [/^An optional argument (\S+) was added\.$/, "Argument ជាជម្រើស $1 ត្រូវបានបន្ថែម។"],
  [/^A required field (\S+) was added\.$/, "វាលតម្រូវ $1 ត្រូវបានបន្ថែម។"],
  [/^Enum value (\S+) was added\.$/, "តម្លៃ enum $1 ត្រូវបានបន្ថែម។"],
  [/^Enum value (\S+) was removed\.$/, "តម្លៃ enum $1 ត្រូវបានលុប។"],
  [/^(\S+) was added to union type (\S+)\.$/, "$1 ត្រូវបានបន្ថែមទៅប្រភេទ union $2។"],
  [/^(\S+) was removed\.$/, "$1 ត្រូវបានលុប។"],
  [/^Field (\S+) changed type from (\S+) to (\S+)\.$/, "វាល $1 បានប្តូរប្រភេទពី $2 ទៅ $3។"],
  [/^(\d+) read operation\(s\) without authentication: (.+)$/, "ប្រតិបត្តិការអាន $1 ដោយគ្មានការផ្ទៀងផ្ទាត់៖ $2"],
  [/^(\d+) operation\(s\) address an object by id: each needs an ownership check \(BOLA\): (.+)$/, "ប្រតិបត្តិការ $1 ចូលដំណើរការវត្ថុតាម id៖ នីមួយៗត្រូវពិនិត្យភាពជាម្ចាស់ (BOLA)៖ $2"],
  [/^(\d+) operation\(s\) checked, no significant authentication problem found\.$/, "បានពិនិត្យប្រតិបត្តិការ $1 រកមិនឃើញបញ្ហាផ្ទៀងផ្ទាត់សំខាន់ទេ។"],
  [/^Admin-looking paths without any scope or role: (.+)$/, "ផ្លូវដែលមើលទៅដូចអ្នកគ្រប់គ្រង ដោយគ្មាន scope ឬតួនាទី៖ $1"],
  [/^Declared scopes no operation requires: (.+)$/, "Scope ដែលបានប្រកាសតែគ្មានប្រតិបត្តិការតម្រូវ៖ $1"],
  [/^Secret-looking key\/value hard-coded at line (\d+): (.+)$/, "key/តម្លៃដែលមើលទៅដូចសម្ងាត់ ដាក់ផ្ទាល់ក្នុងកូដនៅបន្ទាត់ $1៖ $2"],
  [/^Java stack trace: (\d+) occurrence\(s\), first at line (\d+): (.+)$/, "Java stack trace៖ $1 ដង ដំបូងនៅបន្ទាត់ $2៖ $3"],
  [/^Server file path: (\d+) occurrence\(s\), first at line (\d+): (.+)$/, "ផ្លូវឯកសារម៉ាស៊ីនបម្រើ៖ $1 ដង ដំបូងនៅបន្ទាត់ $2៖ $3"],
  [/^Software version banner: (\d+) occurrence\(s\), first at line (\d+): (.+)$/, "ស្លាកកំណែកម្មវិធី៖ $1 ដង ដំបូងនៅបន្ទាត់ $2៖ $3"],
  [/^Server header reveals (.+)\.$/, "Header Server បង្ហាញ $1។"],
  [/^X-Powered-By header reveals (.+)\.$/, "Header X-Powered-By បង្ហាញ $1។"],
  [/^HSTS max-age (.+)\.$/, "HSTS max-age $1។"],
  [/^(\S+): HSTS is preload-ready\.$/, "$1 HSTS រួចរាល់សម្រាប់ preload។"],
  [/^(\d+) (?:Unauthorized)?:? ?must carry WWW-Authenticate\.$/, "$1 ត្រូវតែមាន WWW-Authenticate។"],
  [/^401 Unauthorized: must carry WWW-Authenticate\.$/, "401 Unauthorized៖ ត្រូវតែមាន WWW-Authenticate។"],
  [/^401 must include WWW-Authenticate \((.+)\)\.$/, "401 ត្រូវតែមាន WWW-Authenticate ($1)។"],
  [/^Content-Length is (\d+) but the pasted body is (\d+) bytes \(pasting often loses the final newline\)\.$/, "Content-Length គឺ $1 ប៉ុន្តែ body ដែលបានបិទភ្ជាប់មាន $2 បៃ (ការបិទភ្ជាប់តែងបាត់ចុងបន្ទាត់)។"],
  [/^no-store forbids storing the response, so max-age \/ public \/ immutable \/ stale-\* have no effect\.$/, "no-store ហាមរក្សាទុកការឆ្លើយតប ដូច្នេះ max-age / public / immutable / stale-* គ្មានប្រសិទ្ធភាព។"],
  [/^Variable "(.+)" looks secret and has a literal value\.$/, 'អថេរ "$1" មើលទៅដូចសម្ងាត់ ហើយមានតម្លៃដោយផ្ទាល់។'],
  [/^status (\d+ .+) matches expected (\d+)$/, "ស្ថានភាព $1 ត្រូវនឹងដែលរំពឹង $2"],
  [/^No Accept header: the server picks the representation\.$/, "គ្មាន header Accept៖ ម៉ាស៊ីនបម្រើជ្រើសទម្រង់តំណាង។"],
  [/^The response is a valid JSON-RPC 2\.0 response for this request\.$/, "ការឆ្លើយតបនេះជាការឆ្លើយតប JSON-RPC 2.0 ត្រឹមត្រូវសម្រាប់សំណើនេះ។"],
  [/^the body is valid against (.+)$/, "body ត្រឹមត្រូវតាម $1"],
];

const trMsg = (s: string): string => {
  if (EXACT[s]) return EXACT[s];
  for (const [re, to] of MSG) if (re.test(s)) return s.replace(re, to);
  return s;
};

const TAG_RE = /^\[(PASS|FAIL|WARN|ERROR|INFO|HIGH|MEDIUM|LOW)\](\s+)(.*)$/;
const CODE_RE = /^([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+|[A-Z]+): (.*?)((?: \(line \d+\))?)$/;
const FIX_RE = /^(\s*)(?:fix|Fix): (.*)$/;
const SEV_RE = /^(INFO|WARNING|ERROR|HIGH|MEDIUM|LOW|BREAKING|WARN)(\s+)(.*)$/;

function khBody(b: string): string {
  if (EXACT[b]) return EXACT[b];
  if (HEAD[b]) return HEAD[b];
  const ow = /^(API\d+:2023) (.+)$/.exec(b);
  if (ow && EXACT[ow[2]]) return `${ow[1]} ${EXACT[ow[2]]}`;
  const ds = /^(#{1,3}) Structural diff \((\d+)\)$/.exec(b);
  if (ds) return `${ds[1]} ភាពខុសគ្នាតាមរចនាសម្ព័ន្ធ (${ds[2]})`;
  const head = /^(={2,3}) (.+?) \1$/.exec(b);
  if (head) {
    const inner = head[2];
    const direct = HEAD[inner];
    if (direct) return `${head[1]} ${direct} ${head[1]}`;
    let m: RegExpExecArray | null;
    if ((m = /^Headers \((\d+), looks like a response\)$/.exec(inner))) return `${head[1]} Header (${m[1]}, មើលទៅដូចការឆ្លើយតប) ${head[1]}`;
    if ((m = /^Server answer for a (\d+)-byte resource$/.exec(inner))) return `${head[1]} ចម្លើយរបស់ម៉ាស៊ីនបម្រើសម្រាប់ធនធាន ${m[1]} បៃ ${head[1]}`;
    if ((m = /^Content coding \(Accept-Encoding\): (.+)$/.exec(inner))) return `${head[1]} ការបង្ហាប់មាតិកា (Accept-Encoding)៖ ${m[1]} ${head[1]}`;
    if ((m = /^Media type \(Accept\): (.+)$/.exec(inner))) return `${head[1]} ប្រភេទ media (Accept)៖ ${m[1]} ${head[1]}`;
    if ((m = /^Reflection list \((\d+) name\(s\)\)$/.exec(inner))) return `${head[1]} បញ្ជី reflection (ឈ្មោះ ${m[1]}) ${head[1]}`;
    return b;
  }
  const hm = /^(#{1,3}) (.+)$/.exec(b);
  if (hm && HEAD[hm[2]]) return `${hm[1]} ${HEAD[hm[2]]}`;
  const fix = FIX_RE.exec(b);
  if (fix) return `${fix[1]}ដំណោះស្រាយ៖ ${trMsg(fix[2])}`;
  const tag = TAG_RE.exec(b);
  if (tag) {
    const rest = tag[3];
    const code = CODE_RE.exec(rest);
    const body = code ? `${code[1]}: ${trMsg(code[2])}${khLineNum(code[3])}` : trMsg(rest);
    return `[${TAG[tag[1]]}]${tag[2]}${body}`;
  }
  const gen = /^\[([\w-]+)\](\s+)(.*)$/.exec(b);
  if (gen && !TAG[gen[1]]) return `[${gen[1]}]${gen[2]}${trMsg(gen[3])}`;
  for (const [re, to] of PATTERNS) if (re.test(b)) return b.replace(re, to);
  const sev = SEV_RE.exec(b);
  if (sev && TAG[sev[1]]) {
    const r = sev[3];
    const t = trMsg(r);
    if (t !== r) return `${TAG[sev[1]]}${sev[2]}${t}`;
  }
  const pass = /^(PASS|FAIL)(\s+)(.+)$/.exec(b);
  if (pass) return `${TAG[pass[1]]}${pass[2]}${trMsg(pass[3])}`;
  return trMsg(b);
}
const khLineNum = (s: string): string => s.replace(/ \(line (\d+)\)/, " (បន្ទាត់ $1)");

/** Translates one line, keeping indentation and list / checkbox prefixes. */
export function khApiLine(line: string): string {
  if (!line.trim()) return line;
  const m = /^(\s*(?:- \[ \] |\[ \] |- |## |# )?)(.*)$/.exec(line);
  if (!m) return line;
  // try the whole line first (headings, tagged lines), then the part after the list prefix
  const whole = khBody(line);
  if (whole !== line) return whole;
  const rest = khBody(m[2]);
  return rest !== m[2] ? m[1] + rest : line;
}

export function khApiText(text: string): string {
  return text.split("\n").map(khApiLine).join("\n");
}

function walk(v: unknown): unknown {
  if (typeof v === "string") return v.includes("\n") ? khApiText(v) : khApiLine(v);
  if (Array.isArray(v)) return v.map(walk);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
  return v;
}

/** Khmer pages only: translates the known prose of a finished result. English (and any other language) is returned untouched. */
export function localizeApi(r: EngineResult): EngineResult {
  if (!isKhmer() || r === null || typeof r !== "object" || r instanceof FileOut) return r;
  if (r instanceof TextOut) {
    const mime = r.mime;
    let text = r.text;
    if (/json/.test(mime)) {
      try {
        text = JSON.stringify(walk(JSON.parse(r.text)), null, 2) + (r.text.endsWith("\n") ? "\n" : "");
      } catch {
        return r;
      }
    } else if (/^text\/(plain|markdown)/.test(mime)) {
      text = khApiText(r.text);
    } else return r;
    return text === r.text ? r : new TextOut(text, r.filename, r.mime, r.meta, r.batchItems);
  }
  return walk(r) as EngineResult;
}
