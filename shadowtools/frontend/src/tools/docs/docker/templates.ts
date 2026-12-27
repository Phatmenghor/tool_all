/* Documentation templates for Docker Tools (EN + KH): one shared base plus per-group overrides. `{name}` and `{opts}` are replaced per tool. */
import type { Pair } from "@/tools/client/docker/core/spec";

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

const PLATFORMS: readonly [string, Pair] = [
  "Linux, macOS, Windows",
  [
    "Generated commands and scripts name the OS they are for (bash, PowerShell or cmd); paths and line endings follow that OS.",
    "ពាក្យបញ្ជា និង script ដែលបានបង្កើតបញ្ជាក់ប្រព័ន្ធប្រតិបត្តិការ (bash, PowerShell ឬ cmd) ហើយ path និងចុងបន្ទាត់តាមប្រព័ន្ធនោះ។",
  ],
];

export const BASE: GroupTemplate = {
  run: [
    "Press Run: the text is analyzed or generated in your browser. Nothing is sent anywhere and no Docker daemon is contacted.",
    "ចុច Run៖ អត្ថបទត្រូវបានវិភាគ ឬបង្កើតក្នុងកម្មវិធីរុករក។ គ្មានអ្វីត្រូវបានផ្ញើទៅទីណាទេ ហើយមិនមានទំនាក់ទំនងជាមួយ Docker daemon ទេ។",
  ],
  bestPractice: [
    "Review generated commands and files before you run them on your own machine, and pin image versions instead of using latest.",
    "ពិនិត្យពាក្យបញ្ជា និងឯកសារដែលបានបង្កើត មុនដំណើរការលើម៉ាស៊ីនរបស់អ្នក ហើយចាក់សោកំណែរូបភាព ជំនួសឱ្យប្រើ latest។",
  ],
  errorProblem: ["The run stops with an error message.", "ការដំណើរការឈប់ជាមួយសារកំហុស។"],
  errorCause: [
    "The input is empty, cannot be parsed, an option is outside its range, or the input is larger than 100,000 lines or 5 million characters.",
    "ធាតុចូលទទេ មិនអាចញែកបាន ជម្រើសមួយនៅក្រៅចន្លោះ ឬធាតុចូលធំជាង ១០០,០០០ បន្ទាត់ ឬ ៥ លានតួអក្សរ។",
  ],
  errorFix: [
    "Fix the line named in the message, check the option ranges in the table above, or split the input and run again.",
    "កែបន្ទាត់ដែលបានរៀបរាប់ក្នុងសារ ពិនិត្យចន្លោះជម្រើសក្នុងតារាងខាងលើ ឬបំបែកធាតុចូល រួចដំណើរការម្តងទៀត។",
  ],
  security: [
    "Static analysis of text only, not runtime verification: nothing here proves a container, image or configuration is safe. Secrets pasted here stay in this tab and are masked in the output.",
    "ការវិភាគអត្ថបទឋិតិវន្តតែប៉ុណ្ណោះ មិនមែនការផ្ទៀងផ្ទាត់ពេលដំណើរការទេ៖ គ្មានអ្វីនៅទីនេះបញ្ជាក់ថា container រូបភាព ឬការកំណត់មានសុវត្ថិភាពទេ។ អាថ៌កំបាំងដែលបានបិទភ្ជាប់នៅក្នុងផ្ទាំងនេះ ហើយត្រូវបានបិទបាំងក្នុងលទ្ធផល។",
  ],
  compat: [WEB, PLATFORMS],
  verifyLabel: [
    "Check a generated Compose file with the local Docker CLI (parses only)",
    "ពិនិត្យឯកសារ Compose ដែលបានបង្កើតដោយ Docker CLI ក្នុងម៉ាស៊ីន (ញែកតែប៉ុណ្ណោះ)",
  ],
  verifyCommand: "docker compose -f compose.yaml config -q",
};

const DESTRUCTIVE: Pair = [
  "Destructive commands are never run by this tool. The output starts with a warning and a read-only preview command; run that first, and back up volumes before you remove anything.",
  "ឧបករណ៍នេះមិនដំណើរការពាក្យបញ្ជាបំផ្លាញទេ។ លទ្ធផលចាប់ផ្តើមដោយការព្រមាន និងពាក្យបញ្ជាមើលជាមុនដោយអានតែប៉ុណ្ណោះ៖ ដំណើរការវាជាមុន ហើយបម្រុងទុក volume មុនលុបអ្វីមួយ។",
];

export const OVERRIDES: Record<string, Partial<GroupTemplate>> = {
  "dockerfile-tools": {
    verifyLabel: ["Check the Dockerfile with BuildKit (needs a recent Docker)", "ពិនិត្យ Dockerfile ដោយ BuildKit (ត្រូវការ Docker ថ្មី)"],
    verifyCommand: "docker build --check .",
  },
  "docker-application-dockerfile-generators": {
    verifyLabel: ["Check the Dockerfile with BuildKit (needs a recent Docker)", "ពិនិត្យ Dockerfile ដោយ BuildKit (ត្រូវការ Docker ថ្មី)"],
    verifyCommand: "docker build --check .",
  },
  "docker-cleanup-and-maintenance": {
    security: DESTRUCTIVE,
    verifyLabel: ["Preview what exists first (read only)", "មើលអ្វីដែលមានជាមុន (អានតែប៉ុណ្ណោះ)"],
    verifyCommand: "docker system df && docker ps -a --filter status=exited",
  },
  "docker-volume-and-storage-tools": {
    security: DESTRUCTIVE,
    verifyLabel: ["List volumes (read only)", "បញ្ជី volume (អានតែប៉ុណ្ណោះ)"],
    verifyCommand: "docker volume ls",
  },
  "docker-security-tools": {
    security: [
      "Static checks of text only: they flag known bad patterns and read pasted scanner reports. They never state that an image is safe and do not count vulnerabilities themselves.",
      "ការត្រួតពិនិត្យអត្ថបទឋិតិវន្តតែប៉ុណ្ណោះ៖ វាចង្អុលលំនាំអាក្រក់ដែលស្គាល់ និងអានរបាយការណ៍ស្កេនដែលបានបិទភ្ជាប់។ វាមិនអះអាងថារូបភាពមានសុវត្ថិភាព ហើយមិនរាប់ភាពងាយរងគ្រោះដោយខ្លួនឯងទេ។",
    ],
    verifyLabel: ["Scan the image with your own scanner", "ស្កេនរូបភាពដោយឧបករណ៍ស្កេនរបស់អ្នក"],
    verifyCommand: "docker scout quickview IMAGE",
  },
  "docker-environment-and-configuration-tools": {
    verifyLabel: [
      "Print the resolved Compose configuration (may show values: do not share it)",
      "បោះពុម្ពការកំណត់ Compose ដែលបានដោះស្រាយ (អាចបង្ហាញតម្លៃ៖ កុំចែករំលែក)",
    ],
    verifyCommand: "docker compose config",
  },
  "docker-registry-tools": {
    security: [
      "Credentials never go into a command line: generated logins use --password-stdin. Tokens pasted here stay in this tab and are masked.",
      "ព័ត៌មានសម្ងាត់មិនចូលក្នុងបន្ទាត់ពាក្យបញ្ជាទេ៖ login ដែលបានបង្កើតប្រើ --password-stdin។ ថូខឹនដែលបានបិទភ្ជាប់នៅក្នុងផ្ទាំងនេះ ហើយត្រូវបានបិទបាំង។",
    ],
    verifyLabel: ["Check the image reference with the CLI", "ពិនិត្យឯកសារយោងរូបភាពដោយ CLI"],
    verifyCommand: "docker manifest inspect IMAGE",
  },
  "docker-learning-and-references": {
    run: [
      "Press Run to show the reference in English or Khmer, then copy it or download it.",
      "ចុច Run ដើម្បីបង្ហាញឯកសារយោងជាភាសាអង់គ្លេស ឬខ្មែរ រួចចម្លង ឬទាញយក។",
    ],
    verifyLabel: ["Open the official documentation", "បើកឯកសារផ្លូវការ"],
    verifyCommand: "# read the linked documentation under Links",
  },
};

export const templateFor = (group: string): GroupTemplate => ({ ...BASE, ...(OVERRIDES[group] ?? {}) });
