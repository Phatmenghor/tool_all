/* Documentation templates for Cron Tools (EN + KH): one shared base plus per-group overrides. `{name}` and `{opts}` are replaced per tool. */
import type { Pair } from "@/tools/client/cron/core/spec";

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

const DIALECTS: readonly [string, Pair] = [
  "Cron dialects",
  [
    "Each tool states the dialect it covers (Vixie 5-field, 6-field, Quartz, Spring, Kubernetes, GitHub Actions, EventBridge, NCRONTAB, systemd and others). Dialects differ, so check the one your scheduler uses.",
    "ឧបករណ៍នីមួយៗបញ្ជាក់ dialect ដែលវាគ្របដណ្តប់ (Vixie 5 វាល, 6 វាល, Quartz, Spring, Kubernetes, GitHub Actions, EventBridge, NCRONTAB, systemd និងផ្សេងទៀត)។ dialect ខុសគ្នា ដូច្នេះពិនិត្យមួយដែលកាលវិភាគរបស់អ្នកប្រើ។",
  ],
];

export const BASE: GroupTemplate = {
  run: [
    "Press Run: the schedule is computed in your browser by simulation. Nothing is executed, sent anywhere or installed.",
    "ចុច Run៖ កាលវិភាគត្រូវបានគណនាក្នុងកម្មវិធីរុករកដោយការក្លែងធ្វើ។ គ្មានអ្វីត្រូវបានប្រតិបត្តិ ផ្ញើទៅទីណា ឬដំឡើងទេ។",
  ],
  bestPractice: [
    "Always check the next few run times in the time zone your scheduler really uses, around month ends and daylight saving changes, before you deploy.",
    "ពិនិត្យពេលដំណើរការបន្ទាប់ពីរបីដងក្នុងល្វែងម៉ោងដែលកាលវិភាគរបស់អ្នកប្រើពិតប្រាកដ ជុំវិញចុងខែ និងការប្តូរម៉ោងថ្ងៃ មុនដាក់ពង្រាយ។",
  ],
  errorProblem: ["The run stops with an error message.", "ការដំណើរការឈប់ជាមួយសារកំហុស។"],
  errorCause: [
    "The expression has the wrong number of fields for the dialect, a value is out of range, the time zone name is unknown, or the input is larger than 100,000 lines or 5 million characters.",
    "កន្សោមមានចំនួនវាលមិនត្រូវតាម dialect តម្លៃមួយនៅក្រៅចន្លោះ ឈ្មោះល្វែងម៉ោងមិនស្គាល់ ឬធាតុចូលធំជាង ១០០,០០០ បន្ទាត់ ឬ ៥ លានតួអក្សរ។",
  ],
  errorFix: [
    "Read the field named in the message, pick the right dialect and an IANA zone such as Europe/London, or split the input and run again.",
    "អានវាលដែលបានរៀបរាប់ក្នុងសារ ជ្រើស dialect ត្រឹមត្រូវ និងល្វែងម៉ោង IANA ដូចជា Europe/London ឬបំបែកធាតុចូល រួចដំណើរការម្តងទៀត។",
  ],
  security: [
    "The tool only simulates and generates text: it never runs a command, contacts a scheduler or reads your crontab. Review generated crontabs, units, manifests and scripts before you install them.",
    "ឧបករណ៍គ្រាន់តែក្លែងធ្វើ និងបង្កើតអត្ថបទ៖ វាមិនដំណើរការពាក្យបញ្ជា មិនទាក់ទងកាលវិភាគ និងមិនអាន crontab របស់អ្នកទេ។ ពិនិត្យ crontab ឯកតា manifest និង script ដែលបានបង្កើតមុនដំឡើង។",
  ],
  compat: [WEB, DIALECTS],
  verifyLabel: [
    "Compare the next runs with systemd's own calendar calculator (Linux)",
    "ប្រៀបធៀបពេលដំណើរការបន្ទាប់ជាមួយម៉ាស៊ីនគណនាប្រតិទិនរបស់ systemd (Linux)",
  ],
  verifyCommand: "systemd-analyze calendar --iterations=5 '*-*-* 03:00:00'",
};

const DESTRUCTIVE: Pair = [
  "Jobs that delete or overwrite data are generated with a warning block, the destructive command commented out or behind an explicit option, and a dry-run or listing form first. Test with the listing before you schedule the real command.",
  "ការងារដែលលុប ឬសរសេរជាន់ទិន្នន័យ ត្រូវបានបង្កើតជាមួយប្លុកព្រមាន ពាក្យបញ្ជាបំផ្លាញជាមតិយោបល់ ឬនៅក្រោមជម្រើសច្បាស់លាស់ និងទម្រង់ dry-run ឬបញ្ជីជាមុន។ សាកល្បងជាមួយបញ្ជីមុនកំណត់កាលវិភាគពាក្យបញ្ជាពិត។",
];

const SECRETS: Pair = [
  "Credentials, webhook URLs and tokens pasted here stay in this tab and are masked. Generated scripts read secrets from the environment or a protected file, never inline in the crontab.",
  "ព័ត៌មានសម្ងាត់ URL webhook និងថូខឹនដែលបានបិទភ្ជាប់នៅក្នុងផ្ទាំងនេះ ហើយត្រូវបានបិទបាំង។ script ដែលបានបង្កើតអានអាថ៌កំបាំងពីបរិស្ថាន ឬឯកសារការពារ មិនមែននៅក្នុង crontab ទេ។",
];

export const OVERRIDES: Record<string, Partial<GroupTemplate>> = {
  "cron-conversion-tools": {
    security: [
      "Conversions between dialects are not always equivalent: the output lists what is lost or changes meaning (seconds, years, ?, L/W/#, day-of-month versus day-of-week, time zones, minimum interval) or says plainly that the conversion cannot be done.",
      "ការបម្លែងរវាង dialect មិនតែងតែស្មើគ្នាទេ៖ លទ្ធផលរាយអ្វីដែលបាត់ ឬប្តូរអត្ថន័យ (វិនាទី ឆ្នាំ ? L/W/# ថ្ងៃក្នុងខែ ធៀបថ្ងៃក្នុងសប្តាហ៍ ល្វែងម៉ោង ចន្លោះអប្បបរមា) ឬប្រាប់ច្បាស់ថាមិនអាចបម្លែងបាន។",
    ],
  },
  "cron-time-zone-tools": {
    security: [
      "Daylight saving time is simulated per dialect: a local time skipped by the spring-forward gap and a time repeated by the fall-back fold behave differently in Vixie cron, Quartz and Kubernetes. The result is a simulation, not a promise about your platform.",
      "ម៉ោងបង្កើនពន្លឺថ្ងៃត្រូវបានក្លែងធ្វើតាម dialect៖ ម៉ោងក្នុងតំបន់ដែលរំលងដោយគម្លាត និងម៉ោងដែលធ្វើម្តងទៀតដោយការត្រួតគ្នា ដំណើរការខុសគ្នាក្នុង Vixie cron, Quartz និង Kubernetes។ លទ្ធផលជាការក្លែងធ្វើ មិនមែនការសន្យាអំពី platform របស់អ្នកទេ។",
    ],
  },
  "crontab-management-tools": {
    verifyLabel: ["Install nothing yet: list your current crontab and compare", "កុំទាន់ដំឡើង៖ បង្ហាញ crontab បច្ចុប្បន្ន ហើយប្រៀបធៀប"],
    verifyCommand: "crontab -l",
  },
  "cron-linux-cron-command-generators": {
    security: DESTRUCTIVE,
    verifyLabel: ["Check the generated shell script syntax", "ពិនិត្យវាក្យសម្ព័ន្ធ shell script ដែលបានបង្កើត"],
    verifyCommand: "bash -n job.sh && shellcheck job.sh",
  },
  "cron-systemd-timer-tools": {
    verifyLabel: ["Validate the unit files and the calendar expression", "ផ្ទៀងផ្ទាត់ឯកតា និងកន្សោមប្រតិទិន"],
    verifyCommand: "systemd-analyze verify job.service job.timer && systemd-analyze calendar 'Mon..Fri 09:00'",
  },
  "cron-docker-cron-tools": {
    security: DESTRUCTIVE,
    verifyLabel: ["Check the shell script syntax", "ពិនិត្យវាក្យសម្ព័ន្ធ shell script"],
    verifyCommand: "bash -n job.sh",
  },
  "cron-kubernetes-cronjob-tools": {
    verifyLabel: ["Validate the manifest without creating it", "ផ្ទៀងផ្ទាត់ manifest ដោយមិនបង្កើតវា"],
    verifyCommand: "kubectl apply --dry-run=client -f cronjob.yaml",
  },
  "cron-database-scheduled-job-tools": {
    security: [DESTRUCTIVE[0] + " " + SECRETS[0], DESTRUCTIVE[1] + " " + SECRETS[1]],
    verifyLabel: ["Run the SELECT form of the statement first (read only)", "ដំណើរការទម្រង់ SELECT នៃសេចក្តីថ្លែងការណ៍ជាមុន (អានតែប៉ុណ្ណោះ)"],
    verifyCommand: "-- run the SELECT with the same WHERE clause before scheduling the DELETE",
  },
  "cron-scheduled-task-and-automation-generators": {
    security: [DESTRUCTIVE[0] + " " + SECRETS[0], DESTRUCTIVE[1] + " " + SECRETS[1]],
    verifyLabel: ["Check the generated shell script syntax", "ពិនិត្យវាក្យសម្ព័ន្ធ shell script ដែលបានបង្កើត"],
    verifyCommand: "bash -n job.sh",
  },
  "cron-monitoring-and-logging": {
    security: SECRETS,
    verifyLabel: ["Check the generated shell script syntax", "ពិនិត្យវាក្យសម្ព័ន្ធ shell script ដែលបានបង្កើត"],
    verifyCommand: "bash -n wrapper.sh && shellcheck wrapper.sh",
  },
  "cron-reliability-and-security": {
    security: SECRETS,
    verifyLabel: ["Check the generated shell script syntax", "ពិនិត្យវាក្យសម្ព័ន្ធ shell script ដែលបានបង្កើត"],
    verifyCommand: "bash -n wrapper.sh && shellcheck wrapper.sh",
  },
  "cron-troubleshooting-tools": {
    security: [
      "The analysis lists the evidence that matched known causes (PATH, % in crontab, missing final newline, permissions, cron.allow, SELinux, time zone, DOM/DOW rule). It never claims certainty about why your job did not run.",
      "ការវិភាគរាយភស្តុតាងដែលត្រូវនឹងមូលហេតុដែលស្គាល់ (PATH, % ក្នុង crontab, ខ្វះបន្ទាត់ថ្មីចុងក្រោយ, សិទ្ធិ, cron.allow, SELinux, ល្វែងម៉ោង, ច្បាប់ DOM/DOW)។ វាមិនអះអាងភាពប្រាកដអំពីមូលហេតុដែលការងាររបស់អ្នកមិនដំណើរការទេ។",
    ],
    verifyLabel: ["Look at the cron log yourself", "មើលកំណត់ហេតុ cron ដោយខ្លួនឯង"],
    verifyCommand: "journalctl -u cron --since '1 hour ago' || grep CRON /var/log/syslog | tail -n 50",
  },
  "cron-learning-and-references": {
    run: [
      "Press Run to show the reference in English or Khmer, then copy it or download it.",
      "ចុច Run ដើម្បីបង្ហាញឯកសារយោងជាភាសាអង់គ្លេស ឬខ្មែរ រួចចម្លង ឬទាញយក។",
    ],
    verifyLabel: ["Open the official documentation", "បើកឯកសារផ្លូវការ"],
    verifyCommand: "# read the linked documentation under Links",
  },
};

export const templateFor = (group: string): GroupTemplate => ({ ...BASE, ...(OVERRIDES[group] ?? {}) });
