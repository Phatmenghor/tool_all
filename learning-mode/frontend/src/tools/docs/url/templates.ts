/* Documentation templates for URL Tools (EN + KH): one shared base plus per-group overrides. `{name}` and `{opts}` are replaced per tool. */
import type { Pair } from "@/tools/client/url/core/spec";

export interface GroupTemplate {
  run: Pair;
  bestPractice: Pair;
  errorProblem: Pair;
  errorCause: Pair;
  errorFix: Pair;
  security: Pair;
  compat: readonly (readonly [name: string, support: Pair])[];
  verifyLabel: Pair;
  verifyCommand: string;
}

const WEB: readonly [string, Pair] = [
  "Modern browsers",
  ["Runs fully in the browser, nothing is uploaded.", "ដំណើរការទាំងស្រុងក្នុងកម្មវិធីរុករក គ្មានអ្វីត្រូវបានផ្ទុកឡើងទេ។"],
];

const STANDARDS: readonly [string, Pair] = [
  "Standards",
  [
    "WHATWG URL for web URLs and RFC 3986 / RFC 3987 for generic URIs; the tool says where the two differ.",
    "WHATWG URL សម្រាប់ URL វ៉ិប និង RFC 3986 / RFC 3987 សម្រាប់ URI ទូទៅ ហើយឧបករណ៍ប្រាប់កន្លែងដែលពីរនេះខុសគ្នា។",
  ],
];

export const BASE: GroupTemplate = {
  run: [
    "Press Run: the URLs are processed in your browser and nothing is sent to a server.",
    "ចុច Run៖ URL ត្រូវបានដំណើរការក្នុងកម្មវិធីរុករក ហើយគ្មានអ្វីត្រូវបានផ្ញើទៅម៉ាស៊ីនមេទេ។",
  ],
  bestPractice: [
    "Test with a few representative URLs first (with query, fragment, non-ASCII characters and a port), then run the whole list.",
    "សាកល្បងជាមួយ URL តំណាងពីរបីជាមុន (មានសំណួរ ហ្វ្រាក់ម៉ង់ តួអក្សរមិនមែន ASCII និងច្រក) រួចដំណើរការទាំងបញ្ជី។",
  ],
  errorProblem: ["The run stops with an error message.", "ការដំណើរការឈប់ជាមួយសារកំហុស។"],
  errorCause: [
    "The input is empty, a URL cannot be parsed, an option is outside its range, or the input is larger than 100,000 lines or 5 million characters.",
    "ធាតុចូលទទេ URL មិនអាចញែកបាន ជម្រើសមួយនៅក្រៅចន្លោះ ឬធាតុចូលធំជាង ១០០,០០០ បន្ទាត់ ឬ ៥ លានតួអក្សរ។",
  ],
  errorFix: [
    "Fix or remove the URL named in the message, check the option ranges in the table above, or split the input and run again.",
    "កែ ឬលុប URL ដែលបានរៀបរាប់ក្នុងសារ ពិនិត្យចន្លោះជម្រើសក្នុងតារាងខាងលើ ឬបំបែកធាតុចូល រួចដំណើរការម្តងទៀត។",
  ],
  security: [
    "URLs often carry tokens and credentials. Everything stays in this tab; sensitive values are masked in outputs and never kept in history.",
    "URL ច្រើនតែមានថូខឹន និងព័ត៌មានសម្ងាត់។ អ្វីៗនៅក្នុងផ្ទាំងនេះ តម្លៃរសើបត្រូវបានបិទបាំងក្នុងលទ្ធផល ហើយមិនត្រូវបានរក្សាក្នុងប្រវត្តិទេ។",
  ],
  compat: [WEB, STANDARDS],
  verifyLabel: ["Parse the result independently with Python", "ញែកលទ្ធផលដោយឯករាជ្យជាមួយ Python"],
  verifyCommand: 'python3 -c "import sys; from urllib.parse import urlsplit; print(urlsplit(sys.argv[1]))" "https://example.com/a?b=1#c"',
};

const HEURISTIC: Pair = [
  "Heuristic analysis only: the tool shows which rules fired and a score. It never claims that a URL is safe or malicious and consults no reputation database.",
  "ការវិភាគតាមវិធីសាស្ត្រប៉ាន់ស្មានប៉ុណ្ណោះ៖ ឧបករណ៍បង្ហាញថាច្បាប់ណាបានដំណើរការ និងពិន្ទុ។ វាមិនអះអាងថា URL មានសុវត្ថិភាព ឬមានគ្រោះថ្នាក់ទេ ហើយមិនពិគ្រោះមូលដ្ឋានទិន្នន័យកេរ្តិ៍ឈ្មោះទេ។",
];

const NETWORK: Pair = [
  "Requests go through the backend scanner, which refuses loopback, private and link-local targets and is rate limited (at most 25 URLs per run). For a local address use the 'check from this browser' probe, which can only tell reachable from not reachable.",
  "សំណើឆ្លងកាត់ឧបករណ៍ស្កេនខាងក្រោយ ដែលបដិសេធគោលដៅ loopback ឯកជន និង link-local ហើយមានកម្រិតអត្រា (អតិបរមា ២៥ URL ក្នុងមួយដង)។ សម្រាប់អាសយដ្ឋានក្នុងម៉ាស៊ីនប្រើការពិនិត្យ 'ពីកម្មវិធីរុករកនេះ' ដែលអាចដឹងតែថាភ្ជាប់បាន ឬមិនបាន។",
];

export const OVERRIDES: Record<string, Partial<GroupTemplate>> = {
  "url-security-tools": {
    security: HEURISTIC,
    verifyLabel: ["Inspect the host and scheme independently", "ពិនិត្យម៉ាស៊ីន និងគ្រោងដោយឯករាជ្យ"],
    verifyCommand:
      'python3 -c "import sys; from urllib.parse import urlsplit; u=urlsplit(sys.argv[1]); print(u.scheme, u.hostname)" "https://example.com/"',
  },
  "url-shortening-expansion": {
    run: [
      "Press Run: short links are created or inspected through the short-link service of this site; only the URL you enter is sent, and no IP address or user agent is stored.",
      "ចុច Run៖ តំណខ្លីត្រូវបានបង្កើត ឬពិនិត្យតាមសេវាតំណខ្លីរបស់គេហទំព័រនេះ មានតែ URL ដែលអ្នកបញ្ចូលប៉ុណ្ណោះត្រូវបានផ្ញើ ហើយមិនរក្សាអាសយដ្ឋាន IP ឬ user agent ទេ។",
    ],
    security: NETWORK,
    compat: [STANDARDS],
    verifyLabel: ["Follow the short link and read its Location header", "តាមតំណខ្លី ហើយអានបឋមកថា Location"],
    verifyCommand: "curl -sI https://example.com/s/CODE | grep -i '^location'",
  },
  "url-redirect-http-checking": {
    run: [
      "Press Run: the URL is checked by the backend scanner and the result lists every hop, status and header.",
      "ចុច Run៖ URL ត្រូវបានពិនិត្យដោយឧបករណ៍ស្កេនខាងក្រោយ ហើយលទ្ធផលបង្ហាញគ្រប់ជំហាន ស្ថានភាព និងបឋមកថា។",
    ],
    security: NETWORK,
    compat: [STANDARDS],
    verifyLabel: ["Compare with curl", "ប្រៀបធៀបជាមួយ curl"],
    verifyCommand: "curl -sIL -o /dev/null -w '%{http_code} %{url_effective}\\n' https://example.com/",
  },
  "domain-hostname-tools": {
    compat: [WEB, STANDARDS],
    verifyLabel: ["Check the name with dig", "ពិនិត្យឈ្មោះដោយ dig"],
    verifyCommand: "dig +short example.com",
  },
  "programming-integration": {
    run: [
      "Press Run: the code is generated in your browser and is ready to paste into your project. Install any named library first.",
      "ចុច Run៖ កូដត្រូវបានបង្កើតក្នុងកម្មវិធីរុករក ហើយរួចរាល់សម្រាប់បិទភ្ជាប់ក្នុងគម្រោងរបស់អ្នក។ ដំឡើងបណ្ណាល័យណាមួយដែលបានដាក់ឈ្មោះជាមុន។",
    ],
    verifyLabel: ["Compile or run the generated file with your toolchain", "ចងក្រង ឬដំណើរការឯកសារដែលបានបង្កើតដោយ toolchain របស់អ្នក"],
    verifyCommand: "# build and run the generated file with your toolchain",
  },
  "learning-references": {
    run: [
      "Press Run to show the reference in English or Khmer, then copy it or download it.",
      "ចុច Run ដើម្បីបង្ហាញឯកសារយោងជាភាសាអង់គ្លេស ឬខ្មែរ រួចចម្លង ឬទាញយក។",
    ],
    verifyLabel: ["Open the original specification", "បើកលក្ខណៈបច្ចេកទេសដើម"],
    verifyCommand: "# read the linked specification under Links",
  },
};

export const templateFor = (group: string): GroupTemplate => ({ ...BASE, ...(OVERRIDES[group] ?? {}) });
