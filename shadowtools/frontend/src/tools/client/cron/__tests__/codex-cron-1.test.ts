import { expect, it } from "vitest";
import { CRON_TOOLS } from "..";
import { runText } from "./c-helpers";
import type { Sample } from "../core/spec";

// The first documentation sample supplies inputs. Expected values are independent fixtures.
const cases: [string, RegExp, Sample?][] = [
  ["cron-to-github-actions-schedule-converter", /^  17 4 \* \* \*\s*$/im, { input: "17 4 * * *" }],
  ["cron-to-gitlab-ci-schedule-converter", /^  17 4 \* \* \*\s*$/im, { input: "17 4 * * *" }],
  ["cron-to-aws-eventbridge-schedule-converter", /^  cron\(17 4 \* \* \? \*\)\s*$/im, { input: "17 4 * * *" }],
  ["cron-to-azure-functions-schedule-converter", /^  0 17 4 \* \* \*\s*$/im, { input: "17 4 * * *" }],
  ["cron-to-google-cloud-scheduler-converter", /^  17 4 \* \* \*\s*$/im, { dialect: "auto", input: "17 4 * * *" }],
  ["rrule-to-cron-converter", /17 4 \* \* \*/im, { input: "FREQ=DAILY;BYHOUR=4;BYMINUTE=17" }],
  ["cron-to-icalendar-converter", /^DTSTART[^\n]*T041700Z?\s*$/im, { input: "17 4 * * *" }],
  ["cron-to-json-converter", /"canonical":\s*"17 4 \* \* \*"/im, { input: "17 4 * * *" }],
  ["cron-to-yaml-converter", /canonical:\s*["']17 4 \* \* \*["']/im, { input: "17 4 * * *" }],
  ["crontab-generator", /17 4 \* \* \* \/bin\/date/im, { schedule: "17 4 * * *", command: "/bin/date", logFile: "" }],
  ["crontab-editor", /^#\s*17 4 \* \* \* \/bin\/date/im, { input: "17 4 * * * /bin/date", action: "disable", match: "/bin/date" }],
  ["crontab-parser", /"command":\s*"\/bin\/date"/im, { input: "17 4 * * * /bin/date" }],
  ["crontab-formatter", /^17 4 \* \* \* \/bin\/date$/im, { input: "17  4  * * *   /bin/date" }],
  ["crontab-validator", /"valid":\s*false/im, { input: "61 27 * * * /bin/date" }],
  ["crontab-linter", /"errors":\s*[1-9]\d*/im, { input: "61 27 * * * /bin/date" }],
  ["crontab-analyzer", /"runsPerMatchingDay":\s*4\b/im, { input: "*/15 4 * * * /bin/date" }],
  ["crontab-comparison", /"commonJobs":\s*1\b/im, { input: "17 4 * * * /bin/date", other: "17 4 * * * /bin/date" }],
  ["crontab-merger", /^0 6 \* \* \* \/bin\/true$/im, { input: "17 4 * * * /bin/date", other: "0 6 * * * /bin/true" }],
  [
    "crontab-duplicate-remover",
    /^17 4 \* \* \* \/bin\/date\r?\n\s*# Removed 1 duplicate/im,
    { input: "17 4 * * * /bin/date\n17 4 * * * /bin/date" },
  ],
  ["crontab-environment-variable-generator", /^MODE=["']?night/im, { variables: "MODE=night" }],
  ["crontab-mailto-configuration-generator", /^MAILTO=["']?ops@example.org/im, { mailto: "ops@example.org" }],
  ["crontab-path-configuration-generator", /^PATH=["']?\/opt\/foo:\/bin/im, { dirs: "/opt/foo\n/bin", sbin: false }],
  ["crontab-shell-configuration-generator", /^SHELL=\/bin\/sh/im, { shell: "sh" }],
  ["crontab-comment-generator", /^# [^\n]*OPS-719\s*$/im, { ticket: "OPS-719" }],
  ["crontab-backup-script-generator", /crontab -l/im],
  ["crontab-restore-script-generator", /crontab\s+[^\n]*\$/im],
  ["crontab-installation-script-generator", /crontab\s+[^\n]*\$/im],
  ["crontab-migration-script-generator", /crontab -l/im],
  ["crontab-permission-checker", /"ok":\s*false/im, { input: "666 root:root /etc/crontab" }],
  [
    "crontab-file-configuration-analyzer",
    /"runsAsRoot":\s*2\b/im,
    { input: "0 2 * * * root /bin/date\n15 3 * * * root /bin/true\n0 4 * * * deploy /bin/date" },
  ],
  [
    "crontab-job-enable-disable-generator",
    /^# job:audit\r?\n17 4 \* \* \* \/bin\/date$/im,
    { schedule: "17 4 * * *", command: "/bin/date", name: "audit" },
  ],
  ["crontab-list-command-generator", /crontab -l/im],
  ["crontab-edit-command-generator", /crontab -e/im],
  ["crontab-install-command-generator", /crontab\s+[^-\s]/im],
  ["crontab-remove-command-generator", /crontab\s+-[ir]/im],
  ["crontab-user-command-generator", /crontab -u/im],
];

it.each(cases)("%s produces the expected output", async (slug, expected, overrides) => {
  const tool = CRON_TOOLS[slug];
  const result = await runText(tool, { ...tool.samples[0], ...overrides });
  expect(result).toMatch(expected);
});
