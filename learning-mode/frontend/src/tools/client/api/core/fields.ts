/* Shared bilingual labels and descriptions of option names used by many API tools. A tool may override any of them with `desc` / `label`. */
import type { ApiOption, Pair } from "./spec";

export const FIELD_DESCRIPTIONS: Record<string, Pair> = {
  input: ["The text to process (also the editor box).", "អត្ថបទដែលត្រូវដំណើរការ (ក៏ជាប្រអប់កែសម្រួលដែរ)។"],
  other: ["The second text to compare against.", "អត្ថបទទីពីរសម្រាប់ប្រៀបធៀប។"],
  method: ["HTTP method of the request.", "វិធីសាស្ត្រ HTTP នៃសំណើ។"],
  url: ["Full request URL including the scheme (http:// or https://).", "URL ពេញលេញនៃសំណើ រួមទាំង http:// ឬ https://។"],
  headers: ["Request headers, one `Name: value` per line.", "ក្បាលសំណើ មួយបន្ទាត់ក្នុងមួយ `ឈ្មោះ: តម្លៃ`។"],
  body: ["The request body text.", "ខ្លឹមសារនៃសំណើ។"],
  query: ["Query parameters, one `name=value` per line.", "ប៉ារ៉ាម៉ែត្រ query មួយបន្ទាត់ក្នុងមួយ `ឈ្មោះ=តម្លៃ`។"],
  dryRun: [
    "Only build and show the request and its cURL equivalent; nothing is sent.",
    "គ្រាន់តែបង្កើត និងបង្ហាញសំណើ និង cURL ស្មើគ្នា គ្មានអ្វីត្រូវបានផ្ញើទេ។",
  ],
  timeoutMs: ["Maximum time to wait for the response, in milliseconds.", "រយៈពេលអតិបរមាសម្រាប់រង់ចាំការឆ្លើយតប គិតជាមិល្លីវិនាទី។"],
  followRedirects: ["Follow HTTP redirects automatically.", "តាមការបញ្ជូនបន្ត HTTP ដោយស្វ័យប្រវត្តិ។"],
  maxBodyKb: ["Maximum response body kept for display, in KiB.", "ទំហំអតិបរមានៃខ្លឹមសារឆ្លើយតបសម្រាប់បង្ហាញ គិតជា KiB។"],
  language: ["Target language or framework.", "ភាសា ឬ framework គោលដៅ។"],
  indent: ["Spaces per indentation level.", "ចំនួនចន្លោះក្នុងមួយកម្រិតចូលបន្ទាត់។"],
  baseUrl: ["Base URL used for relative paths.", "URL មូលដ្ឋានសម្រាប់ផ្លូវទាក់ទង។"],
  token: [
    "The token or secret value (kept only in this browser tab, never stored or sent to Learning Mode).",
    "តម្លៃ token ឬសម្ងាត់ (រក្សាតែក្នុងផ្ទាំងកម្មវិធីរុករកនេះ មិនរក្សាទុក ឬផ្ញើទៅ Learning Mode ទេ)។",
  ],
  username: ["User name.", "ឈ្មោះអ្នកប្រើ។"],
  password: ["Password (never stored; use a throw-away value when testing).", "ពាក្យសម្ងាត់ (មិនរក្សាទុកទេ ប្រើតម្លៃសាកល្បងពេលសាកល្បង)។"],
  secret: ["Secret key (never stored; use a test value).", "សោសម្ងាត់ (មិនរក្សាទុកទេ ប្រើតម្លៃសាកល្បង)។"],
  redact: [
    "Replace secrets (tokens, passwords, keys) in the output with placeholders.",
    "ជំនួសសម្ងាត់ (token ពាក្យសម្ងាត់ សោ) ក្នុងលទ្ធផលដោយ placeholder។",
  ],
  format: ["Output format.", "ទម្រង់លទ្ធផល។"],
  name: ["Name.", "ឈ្មោះ។"],
  version: ["Version.", "កំណែ។"],
  count: ["How many items to generate.", "ចំនួនធាតុដែលត្រូវបង្កើត។"],
  seed: [
    "Seed for reproducible pseudo-random output (same seed, same result).",
    "Seed សម្រាប់លទ្ធផលចៃដន្យដែលអាចបង្កើតឡើងវិញ (seed ដូចគ្នា លទ្ធផលដូចគ្នា)។",
  ],
  strict: ["Treat warnings as errors.", "ចាត់ទុកការព្រមានជាកំហុស។"],
  spec: ["The OpenAPI / Swagger document (JSON or YAML).", "ឯកសារ OpenAPI / Swagger (JSON ឬ YAML)។"],
  schema: ["The schema text (JSON Schema, GraphQL SDL, .proto ...).", "អត្ថបទ schema (JSON Schema, GraphQL SDL, .proto ...)។"],
  payload: ["The payload text (JSON, XML, form data ...).", "អត្ថបទ payload (JSON, XML, form data ...)។"],
  mode: ["Operating mode of the tool.", "របៀបដំណើរការនៃឧបករណ៍។"],
};

/** Words written as acronyms or product names. Only case changes, so the Khmer lookup key of a label stays the same. */
const CASED: Record<string, string> = Object.fromEntries(
  "API CA CIDRs CORS CPU CSV DB DNS ETag gRPC HMAC HTML HTTP HTTPS ID IP JSON JWKS JWT KB MB p95 PII PKCE QoS RPS SHA256 TLS TOC TTL URI URL VUs WS WSDL XML XPath"
    .split(" ")
    .map((w) => [w.toLowerCase(), w]),
);
const UNITS: Record<string, string> = { ms: "(ms)", sec: "(sec)", kb: "(KB)", mb: "(MB)" };

/** "maxBodyKb" -> "Max body (KB)", "tokenUrl" -> "Token URL". */
export const humanize = (name: string): string => {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(" ");
  const out = words.map((w, i) => (i > 0 && i === words.length - 1 && UNITS[w]) || CASED[w] || w).join(" ");
  return CASED[words[0]] ? out : out.replace(/^./, (c) => c.toUpperCase());
};

/** EN label of an option (derived from its name unless the tool provides one). */
export const optionLabel = (o: ApiOption): Pair => o.label ?? [humanize(o.name), humanize(o.name)];

/** EN + KH description of an option; undefined when neither the tool nor the dictionary has one. */
export const optionDescription = (o: ApiOption): Pair | undefined => o.desc ?? FIELD_DESCRIPTIONS[o.name];
