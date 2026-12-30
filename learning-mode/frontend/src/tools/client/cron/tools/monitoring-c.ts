/* Cron monitoring and logging, part 3: heartbeat, redirection, notification, retention, monitoring script/config, Prometheus, health check and report generators. */
import type { CronTool } from "../core/spec";
import {
  bool,
  cronEsc,
  envName,
  fence,
  h2,
  httpUrl,
  invalid,
  isKh,
  maskUrl,
  num,
  oneLine,
  opt,
  out,
  safeName,
  safePath,
  selD,
  shq,
  tool,
  txt,
  EMAIL,
  SCHEDULE_OPT,
} from "../core/c-kit";
import { cleanupLines, scriptTool, secretLines } from "../core/c-script";
import { cronOf } from "../core/c-engine";
import { bilingual, fmtSeconds, isoZ, pairRuns, statsOf, table } from "../core/c-log";
import { LOG_INPUT, SAMPLE_LOG, YEAR_OPT, ZONE_OPT, isStart, readLog, runKey } from "../core/c-logkit";

const SH_LIMIT: [string, string] = [
  "Text only: nothing is run or sent. Shell output was checked with bash -n; shellcheck and PowerShell were not available when this tool was tested. Test the script by hand as the cron user before scheduling it.",
  "អត្ថបទប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានដំណើរការ ឬផ្ញើទេ។ លទ្ធផល shell ត្រូវបានពិនិត្យដោយ bash -n៖ shellcheck និង PowerShell មិនមាននៅពេលសាកល្បងឧបករណ៍នេះទេ។ សាកល្បងស្គ្រីបដោយដៃជាអ្នកប្រើ cron មុនកំណត់ពេល។",
];
const CMD = txt("command", "/usr/local/bin/nightly-backup.sh", [
  "The command the job runs (one line, run with bash -c).",
  "ពាក្យបញ្ជាដែលការងារដំណើរការ (មួយបន្ទាត់ ដំណើរការដោយ bash -c)។",
]);
const cmdOf = (v: string): string => oneLine(v, "command", 1000);
const RUN_CMD = ["CMD=", ""];
void RUN_CMD;

const PING_FN = [
  'ping() { printf \'url = "%s%s"\\n\' "$HEARTBEAT_URL" "$1" | curl --silent --show-error --fail --max-time 10 --retry 3 --config - > /dev/null || log "heartbeat ping failed"; }',
];

const heartbeat = scriptTool({
  kh: "ឧបករណ៍បង្កើតការកំណត់ Heartbeat របស់ការងារ Cron",
  ov: [
    "Generates a wrapper that runs your command and pings a dead-man's-switch URL (Healthchecks, Cronitor, Uptime Kuma push and similar): a start ping, a success ping or a /fail ping with the exit code.",
    "បង្កើតស្គ្រីបរុំដែលដំណើរការពាក្យបញ្ជារបស់អ្នក ហើយ ping URL dead-man's-switch (Healthchecks, Cronitor, Uptime Kuma push និងស្រដៀងគ្នា)៖ ping ចាប់ផ្តើម ping ជោគជ័យ ឬ ping /fail ជាមួយ exit code។",
  ],
  use: [
    "Use it to be told when a job does NOT run, which log files and cron mail cannot do.",
    "ប្រើដើម្បីឲ្យគេប្រាប់ពេលការងារមិនដំណើរការ ដែលឯកសារកំណត់ហេតុ និងសំបុត្រ cron មិនអាចធ្វើបាន។",
  ],
  limit: [
    `The ping URL is a secret and is read from the env file as HEARTBEAT_URL; a URL typed here is only checked and masked. The path suffixes /start and /fail follow Healthchecks.io; other services differ, so check theirs. ${SH_LIMIT[0]}`,
    `URL ping ជាអាថ៌កំបាំង ហើយត្រូវបានអានពីឯកសារ env ជា HEARTBEAT_URL៖ URL ដែលបានវាយនៅទីនេះត្រូវបានពិនិត្យ និងបិទបាំងប៉ុណ្ណោះ។ បច្ច័យផ្លូវ /start និង /fail តាម Healthchecks.io៖ សេវាផ្សេងខុសគ្នា ដូច្នេះពិនិត្យរបស់ពួកគេ។ ${SH_LIMIT[1]}`,
  ],
  defaultJob: "heartbeat-backup",
  sensitive: true,
  options: [
    CMD,
    opt(
      "pingUrl",
      "password",
      [
        "Heartbeat URL (optional, only checked and masked; not written to the output).",
        "URL heartbeat (ស្រេចចិត្ត ពិនិត្យ និងបិទបាំងប៉ុណ្ណោះ មិនសរសេរក្នុងលទ្ធផល)។",
      ],
      { default: "" },
    ),
    bool("signalStart", true, [
      "Ping /start before the command so the service can measure the duration.",
      "ping /start មុនពាក្យបញ្ជា ដើម្បីឲ្យសេវាវាស់រយៈពេលបាន។",
    ]),
  ],
  samples: [
    {},
    {
      jobName: "heartbeat-sync",
      schedule: "*/5 * * * *",
      command: "/opt/app/bin/sync --quiet",
      pingUrl: "https://hc-ping.com/00000000-0000-0000-0000-000000000000",
      signalStart: false,
    },
  ],
  related: ["cron-monitoring-script-generator", "cron-failure-notification-generator", "cron-health-check-configuration-generator"],
  refs: ["man-crontab-5"],
  bash: (o, c) => {
    const raw = (o.str("pingUrl", "") ?? "").trim();
    const masked = raw ? maskUrl(httpUrl(raw, "pingUrl", true, true)) : "";
    return [
      ...secretLines(c.job, ["HEARTBEAT_URL"]),
      ...(masked ? [`# heartbeat URL checked: ${masked}`] : []),
      ...PING_FN,
      `CMD=${shq(cmdOf(o.str("command", "") ?? ""))}`,
      ...(o.bool("signalStart", true) ? ['ping "/start"'] : []),
      'if bash -c "$CMD"; then rc=0; else rc=$?; fi',
      'if [ "$rc" -eq 0 ]; then ping ""; log "heartbeat sent"; else ping "/$rc"; log "command failed with exit $rc, failure ping sent"; exit "$rc"; fi',
    ];
  },
});

// -------------------------------------------------------------------------------------------- redirection
type RedirKind = "all" | "out" | "err";
const MODES: Record<RedirKind, readonly string[]> = {
  all: ["append", "overwrite", "separate", "timestamped", "syslog", "discard"],
  out: ["append", "overwrite", "dated", "syslog", "discard"],
  err: ["file", "merge-to-stdout", "syslog", "discard"],
};
const NOTE_MAIL: [string, string] = [
  "Cron mails whatever the job writes to stdout or stderr to MAILTO (or the owner). Redirecting both silences the mail: then the log is your only record.",
  "cron ផ្ញើសំបុត្រអ្វីដែលការងារសរសេរទៅ stdout ឬ stderr ទៅ MAILTO (ឬម្ចាស់)។ ការ redirect ទាំងពីរបិទសំបុត្រ៖ ពេលនោះកំណត់ហេតុជាកំណត់ត្រាតែមួយគត់។",
];

function redirLine(kind: RedirKind, mode: string, cmd: string, job: string, out_: string, err: string): { line: string; notes: string[] } {
  const c = cronEsc(cmd);
  const notes: string[] = [];
  let line = "";
  if (kind === "all") {
    if (mode === "append") line = `${c} >> ${shq(out_)} 2>&1`;
    else if (mode === "overwrite") line = `${c} > ${shq(out_)} 2>&1`;
    else if (mode === "separate") line = `${c} >> ${shq(out_)} 2>> ${shq(err)}`;
    else if (mode === "timestamped")
      line = cronEsc(
        `${cmd} 2>&1 | while IFS= read -r l; do printf '%s %s\\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$l"; done >> ${shq(out_)}`,
      );
    else if (mode === "syslog") line = `${c} 2>&1 | /usr/bin/logger -t ${shq(job)} -p cron.info`;
    else {
      line = `${c} > /dev/null 2>&1`;
      notes.push(
        isKh()
          ? "ការព្រមាន៖ កំហុសទាំងអស់ត្រូវបានបោះបង់ចោល។ ប្រើតែពេលអ្នកមានការត្រួតពិនិត្យផ្សេង (heartbeat)។"
          : "WARNING: every error is discarded. Use it only when something else watches the job (a heartbeat).",
      );
    }
  } else if (kind === "out") {
    if (mode === "append") line = `${c} >> ${shq(out_)}`;
    else if (mode === "overwrite") line = `${c} > ${shq(out_)}`;
    else if (mode === "dated") line = `${c} >> ${shq(out_.replace(/\.log$/, ""))}-$(date +\\%F).log`;
    else if (mode === "syslog") line = `${c} | /usr/bin/logger -t ${shq(job)} -p cron.info`;
    else line = `${c} > /dev/null`;
    notes.push(isKh() ? "stderr មិនត្រូវបានប៉ះពាល់៖ cron នៅតែផ្ញើវាតាមសំបុត្រ។" : "stderr is left alone: cron still mails it.");
  } else {
    if (mode === "file") line = `${c} 2>> ${shq(err)}`;
    else if (mode === "merge-to-stdout") line = `${c} 2>&1`;
    else if (mode === "syslog") line = `${c} 2> >(/usr/bin/logger -t ${shq(job)} -p cron.err)`;
    else {
      line = `${c} 2> /dev/null`;
      notes.push(isKh() ? "ការព្រមាន៖ សារកំហុសត្រូវបានបោះបង់ចោល។" : "WARNING: error messages are discarded.");
    }
    if (mode === "syslog")
      notes.push(
        isKh()
          ? "process substitution ត្រូវការ bash៖ ដាក់ SHELL=/bin/bash នៅខាងលើ crontab។"
          : "Process substitution needs bash: put SHELL=/bin/bash at the top of the crontab.",
      );
  }
  return { line, notes };
}

const redirTool = (kind: RedirKind) => {
  const names = {
    all: ["cron-log-redirection-generator", "ឧបករណ៍បង្កើតការ Redirect កំណត់ហេតុរបស់ Cron"],
    out: ["cron-standard-output-configuration-generator", "ឧបករណ៍បង្កើតការកំណត់ Standard Output របស់ Cron"],
    err: ["cron-standard-error-configuration-generator", "ឧបករណ៍បង្កើតការកំណត់ Standard Error របស់ Cron"],
  }[kind];
  const ovEn = {
    all: "Builds the crontab line that sends stdout and stderr to a file, separate files, a timestamped log or syslog, with the shell caveats of each form.",
    out: "Builds the crontab line that decides where standard output goes: append, overwrite, a dated file, syslog or nowhere.",
    err: "Builds the crontab line that decides where standard error goes: its own file, merged with stdout, syslog or nowhere.",
  }[kind];
  const ovKh = {
    all: "បង្កើតបន្ទាត់ crontab ដែលបញ្ជូន stdout និង stderr ទៅឯកសារ ឯកសារដាច់ដោយឡែក កំណត់ហេតុមាន timestamp ឬ syslog ជាមួយចំណាំ shell នៃទម្រង់នីមួយៗ។",
    out: "បង្កើតបន្ទាត់ crontab ដែលសម្រេចថា standard output ទៅណា៖ បន្ថែម សរសេរជាន់ ឯកសារមានកាលបរិច្ឆេទ syslog ឬគ្មានទីណា។",
    err: "បង្កើតបន្ទាត់ crontab ដែលសម្រេចថា standard error ទៅណា៖ ឯកសារផ្ទាល់ខ្លួន បញ្ចូលគ្នាជាមួយ stdout syslog ឬគ្មានទីណា។",
  }[kind];
  return tool({
    kh: names[1],
    ov: [ovEn, ovKh],
    use: [
      "Use it before adding a job, so output is never lost or mailed by surprise.",
      "ប្រើមុនបន្ថែមការងារ ដើម្បីកុំឲ្យលទ្ធផលបាត់ ឬត្រូវបានផ្ញើតាមសំបុត្រដោយភ្ញាក់ផ្អើល។",
    ],
    limit: [
      `Text only. The generated line uses POSIX redirection; % characters are escaped for crontab. Logging to a file needs a writable path and rotation (see the log rotation generator). ${kind === "all" ? "The timestamped form pipes the output, so a failing command no longer shows in cron's exit handling unless the shell is bash with pipefail." : ""}`.trim(),
      `អត្ថបទប៉ុណ្ណោះ។ បន្ទាត់ដែលបានបង្កើតប្រើ redirection POSIX៖ តួ % ត្រូវបាន escape សម្រាប់ crontab។ ការកត់ត្រាទៅឯកសារត្រូវការផ្លូវដែលសរសេរបាន និងការបង្វិល (មើលឧបករណ៍បង្វិលកំណត់ហេតុ)។ ${kind === "all" ? "ទម្រង់ timestamp ប្រើ pipe ដូច្នេះពាក្យបញ្ជាបរាជ័យលែងបង្ហាញក្នុងការគ្រប់គ្រង exit របស់ cron លុះត្រាតែ shell ជា bash ជាមួយ pipefail។" : ""}`.trim(),
    ],
    options: [
      SCHEDULE_OPT,
      txt("jobName", "nightly-job", ["Short name used for syslog tags.", "ឈ្មោះខ្លីប្រើសម្រាប់ស្លាក syslog។"]),
      CMD,
      selD("mode", MODES[kind], MODES[kind][0], ["How the output is handled.", "របៀបដោះស្រាយលទ្ធផល។"]),
      txt("outFile", "/var/log/nightly-job.log", ["Log file for stdout.", "ឯកសារកំណត់ហេតុសម្រាប់ stdout។"]),
      txt("errFile", "/var/log/nightly-job.err", ["Log file for stderr.", "ឯកសារកំណត់ហេតុសម្រាប់ stderr។"]),
    ],
    samples: [
      {},
      {
        schedule: "5 4 * * *",
        jobName: "report",
        command: "/opt/app/report --daily",
        mode: MODES[kind][1],
        outFile: "/var/log/app/report.log",
        errFile: "/var/log/app/report.err",
      },
    ],
    related:
      kind === "all"
        ? ["cron-standard-output-configuration-generator", "cron-standard-error-configuration-generator", "cron-log-rotation-generator"]
        : [
            "cron-log-redirection-generator",
            kind === "out" ? "cron-standard-error-configuration-generator" : "cron-standard-output-configuration-generator",
            "cron-log-rotation-generator",
          ],
    refs: ["man-crontab-5", "man-cron-8"],
    run: (o) => {
      const schedule = (o.str("schedule", "") ?? "").trim();
      cronOf(schedule, "unix");
      const job = safeName(o.str("jobName", "job") ?? "job", "jobName");
      const mode = o.choice("mode", MODES[kind] as readonly string[], MODES[kind][0]);
      const cmd = cmdOf(o.str("command", "") ?? "");
      const outF = safePath(o.str("outFile", "") ?? "", "outFile");
      const errF = safePath(o.str("errFile", "") ?? "", "errFile");
      const r = redirLine(kind, mode, cmd, job, outF, errF);
      const needsBash = /<\(|>\(|pipefail/.test(r.line) || mode === "syslog";
      const text = [
        `# ${bilingual({ all: "Cron log redirection generator", out: "Cron standard output configuration generator", err: "Cron standard error configuration generator" }[kind], names[1])}`,
        "",
        fence([...(needsBash ? ["SHELL=/bin/bash"] : []), `${schedule} ${r.line}`].join("\n"), "crontab"),
        "",
        h2("Notes", "ចំណាំ"),
        `- ${bilingual(NOTE_MAIL[0], NOTE_MAIL[1])}`,
        ...r.notes.map((n) => `- ${n}`),
        `- ${bilingual("Order matters: `> file 2>&1` sends both to the file, `2>&1 > file` does not.", "លំដាប់សំខាន់៖ `> file 2>&1` បញ្ជូនទាំងពីរទៅឯកសារ ប៉ុន្តែ `2>&1 > file` មិនធ្វើបែបនោះទេ។")}`,
        `- ${bilingual("The log directory must exist and be writable by the cron user before the first run.", "ថតកំណត់ហេតុត្រូវតែមាន និងសរសេរបានដោយអ្នកប្រើ cron មុនការដំណើរការដំបូង។")}`,
      ].join("\n");
      return out(text, "crontab-redirect.md", { mode }, "text/markdown");
    },
  });
};

// -------------------------------------------------------------------------------------------- log rotation and retention
const logRot = tool({
  kh: "ឧបករណ៍បង្កើតការបង្វិលកំណត់ហេតុ Cron",
  ov: [
    "Generates a logrotate file for the log of one cron job, with the right choice between create and copytruncate, plus the test commands.",
    "បង្កើតឯកសារ logrotate សម្រាប់កំណត់ហេតុនៃការងារ cron មួយ ជាមួយជម្រើសត្រឹមត្រូវរវាង create និង copytruncate និងពាក្យបញ្ជាសាកល្បង។",
  ],
  use: [
    "Use it for a job that appends to its own log with >> and would otherwise fill the disk.",
    "ប្រើសម្រាប់ការងារដែលបន្ថែមកំណត់ហេតុរបស់ខ្លួនដោយ >> ហើយបើមិនដូច្នេះនឹងបំពេញថាស។",
  ],
  limit: [
    "Text only. A log opened fresh by each cron run (>> in the crontab) can be renamed safely, so no copytruncate is needed; a daemon that keeps its log open needs a postrotate signal or copytruncate (which can lose lines). Old rotations are deleted past the count. Test with logrotate -d.",
    "អត្ថបទប៉ុណ្ណោះ។ កំណត់ហេតុដែលបើកថ្មីដោយការដំណើរការ cron នីមួយៗ (>> ក្នុង crontab) អាចប្តូរឈ្មោះបានដោយសុវត្ថិភាព ដូច្នេះមិនចាំបាច់ copytruncate ទេ៖ daemon ដែលបើកកំណត់ហេតុជានិច្ចត្រូវការសញ្ញា postrotate ឬ copytruncate (អាចបាត់បន្ទាត់)។ ការបង្វិលចាស់ត្រូវបានលុបហួសចំនួន។ សាកល្បងដោយ logrotate -d។",
  ],
  options: [
    txt("logPath", "/var/log/nightly-job.log", ["Absolute log path or glob.", "ផ្លូវកំណត់ហេតុដាច់ខាត ឬ glob។"]),
    selD("frequency", ["daily", "weekly", "monthly"], "weekly", ["Rotation frequency.", "ប្រេកង់ការបង្វិល។"]),
    num("rotate", 8, ["Rotations to keep.", "ចំនួនការបង្វិលដែលត្រូវរក្សា។"], 1, 3650),
    txt("maxSize", "", ["Rotate early above this size, e.g. 50M (optional).", "បង្វិលមុនពេលលើសទំហំនេះ ឧទាហរណ៍ 50M (ស្រេចចិត្ត)។"]),
    bool("daemon", false, [
      "The program keeps the file open between runs (use copytruncate).",
      "កម្មវិធីរក្សាឯកសារបើករវាងការដំណើរការ (ប្រើ copytruncate)។",
    ]),
    txt("owner", "root adm", ["Owner and group of the new file, e.g. www-data adm.", "ម្ចាស់ និងក្រុមនៃឯកសារថ្មី ឧទាហរណ៍ www-data adm។"]),
  ],
  samples: [{}, { logPath: "/var/log/app/*.log", frequency: "daily", rotate: 14, maxSize: "100M", daemon: true, owner: "app app" }],
  related: ["scheduled-log-rotation-generator", "cron-log-retention-generator", "cron-log-redirection-generator"],
  refs: ["man-crontab-5"],
  run: (o) => {
    const path = oneLine(o.str("logPath", "") ?? "", "logPath", 300);
    if (!path.startsWith("/") || /[\s{}"';]/.test(path) || path.split("/").includes(".."))
      invalid("logPath must be an absolute path or glob without spaces");
    const size = (o.str("maxSize", "") ?? "").trim();
    if (size && !/^\d+[kMG]?$/.test(size)) invalid("maxSize must look like 50M");
    const own = oneLine(o.str("owner", "root adm") ?? "", "owner", 60);
    if (!/^[a-z_][a-z0-9_-]*\s+[a-z_][a-z0-9_-]*$/i.test(own)) invalid("owner must be 'user group'");
    const daemon = o.bool("daemon", false);
    const conf = [
      `${path} {`,
      `    ${o.choice("frequency", ["daily", "weekly", "monthly"] as const, "weekly")}`,
      `    rotate ${o.int("rotate", 8, 1, 3650)}`,
      ...(size ? [`    maxsize ${size}`] : []),
      "    missingok",
      "    notifempty",
      "    compress",
      "    delaycompress",
      daemon ? "    copytruncate" : `    create 0640 ${own}`,
      "}",
    ].join("\n");
    return out(
      [
        `# ${bilingual("Cron job log rotation", "ការបង្វិលកំណត់ហេតុការងារ cron")}`,
        "",
        `${bilingual("File", "ឯកសារ")}: \`/etc/logrotate.d/cron-job\``,
        fence(conf, "conf"),
        "",
        h2("Test", "សាកល្បង"),
        fence(
          "logrotate -d /etc/logrotate.d/cron-job   # debug: shows what would happen, changes nothing\nlogrotate -f /etc/logrotate.d/cron-job   # force one rotation (changes files)",
          "bash",
        ),
        "",
        `- ${daemon ? bilingual("copytruncate copies then truncates: lines written in between can be lost.", "copytruncate ចម្លងរួចកាត់៖ បន្ទាត់ដែលសរសេររវាងពេលនោះអាចបាត់។") : bilingual("The file is renamed and a new one created: fine for logs opened by >> on each run.", "ឯកសារត្រូវបានប្តូរឈ្មោះ ហើយឯកសារថ្មីត្រូវបានបង្កើត៖ ល្អសម្រាប់កំណត់ហេតុដែលបើកដោយ >> ក្នុងការដំណើរការនីមួយៗ។")}`,
      ].join("\n"),
      "logrotate-cron-job.md",
      {},
      "text/markdown",
    );
  },
});

const retention = scriptTool({
  kh: "ឧបករណ៍បង្កើតការរក្សាកំណត់ហេតុ Cron",
  ov: [
    "Generates a guarded script that lists, and after confirmation deletes, log files older than a number of days in a dedicated directory, and shows the journald vacuum command for the system journal.",
    "បង្កើតស្គ្រីបមានការការពារដែលរាយ ហើយបន្ទាប់ពីបញ្ជាក់ លុបឯកសារកំណត់ហេតុចាស់ជាងចំនួនថ្ងៃក្នុងថតដាច់ដោយឡែក និងបង្ហាញពាក្យបញ្ជា vacuum របស់ journald សម្រាប់ journal ប្រព័ន្ធ។",
  ],
  use: ["Use it to enforce a retention period such as 30 or 90 days.", "ប្រើដើម្បីអនុវត្តរយៈពេលរក្សាដូចជា 30 ឬ 90 ថ្ងៃ។"],
  limit: [
    `Deleting is irreversible; check legal and audit retention rules first. Only a dedicated directory is accepted (system directories are refused). The journald line is printed commented out. ${SH_LIMIT[0]}`,
    `ការលុបមិនអាចត្រឡប់វិញបានទេ៖ ពិនិត្យច្បាប់រក្សាផ្នែកច្បាប់ និងសវនកម្មជាមុន។ ទទួលតែថតដាច់ដោយឡែក (ថតប្រព័ន្ធត្រូវបានបដិសេធ)។ បន្ទាត់ journald ត្រូវបានបោះពុម្ពជាមតិយោបល់។ ${SH_LIMIT[1]}`,
  ],
  defaultJob: "log-retention",
  destructive: true,
  options: [
    txt("logDir", "/var/log/myapp", ["Dedicated absolute log directory.", "ថតកំណត់ហេតុដាច់ខាតដាច់ដោយឡែក។"]),
    num("keepDays", 30, ["Keep logs newer than this many days.", "រក្សាកំណត់ហេតុថ្មីជាងចំនួនថ្ងៃនេះ។"], 1, 3650),
    txt("namePattern", "*.log*", ["File name pattern.", "លំនាំឈ្មោះឯកសារ។"]),
  ],
  samples: [
    {},
    { jobName: "audit-retention", schedule: "30 3 * * 0", logDir: "/srv/audit/logs", keepDays: 90, namePattern: "*.gz", confirm: true },
  ],
  related: ["scheduled-data-retention-generator", "cron-log-rotation-generator", "scheduled-log-archiving-generator"],
  refs: ["man-crontab-5"],
  bash: (o, c) => {
    const dir = safePath(o.str("logDir", "") ?? "", "logDir");
    const pat = oneLine(o.str("namePattern", "*") ?? "*", "namePattern", 100);
    if (/[/\s'"`$\\]/.test(pat)) invalid("namePattern must not contain a slash, space or quote");
    return [
      `LOG_DIR=${shq(dir)}`,
      `DAYS=${o.int("keepDays", 30, 1, 3650)}`,
      ...cleanupLines("the old logs", "LOG_DIR", `-name ${shq(pat)}`, c),
      "# system journal (uncomment after reading man journalctl):",
      `# journalctl --vacuum-time=\${DAYS}d`,
    ];
  },
});

// -------------------------------------------------------------------------------------------- notifications
const NOTIFY = ["mail", "webhook", "logger"] as const;
const notifyTool = (fail: boolean) =>
  scriptTool({
    kh: fail ? "ឧបករណ៍បង្កើតការជូនដំណឹងពេលការងារ Cron បរាជ័យ" : "ឧបករណ៍បង្កើតការជូនដំណឹងពេលការងារ Cron ជោគជ័យ",
    ov: fail
      ? [
          "Generates a wrapper that runs your command and, only when it fails, sends the exit code and the last lines of its output by mail, webhook or syslog.",
          "បង្កើតស្គ្រីបរុំដែលដំណើរការពាក្យបញ្ជារបស់អ្នក ហើយតែពេលវាបរាជ័យ ផ្ញើ exit code និងបន្ទាត់ចុងក្រោយនៃលទ្ធផលតាមសំបុត្រ webhook ឬ syslog។",
        ]
      : [
          "Generates a wrapper that runs your command and, when it succeeds, sends a short message with its duration by mail, webhook or syslog.",
          "បង្កើតស្គ្រីបរុំដែលដំណើរការពាក្យបញ្ជារបស់អ្នក ហើយពេលវាជោគជ័យ ផ្ញើសារខ្លីជាមួយរយៈពេលតាមសំបុត្រ webhook ឬ syslog។",
        ],
    use: fail
      ? ["Use it for jobs nobody watches, where a failure should reach a person.", "ប្រើសម្រាប់ការងារដែលគ្មានអ្នកមើល ដែលការបរាជ័យគួរទៅដល់មនុស្ស។"]
      : [
          "Use it for the few jobs whose completion matters (a monthly close, a restore test).",
          "ប្រើសម្រាប់ការងារតិចតួចដែលការបញ្ចប់សំខាន់ (ការបិទប្រចាំខែ ការសាកល្បងស្តារ)។",
        ],
    limit: [
      `Nothing is sent by this tool. The webhook URL is read from WEBHOOK_URL in the env file; a URL typed here is only masked. ${fail ? "If the host or network is down the notification cannot be sent either: add a heartbeat for that case." : "A success message cannot tell you that a job did not run: use a heartbeat for that."} ${SH_LIMIT[0]}`,
      `ឧបករណ៍នេះមិនផ្ញើអ្វីទេ។ URL webhook ត្រូវបានអានពី WEBHOOK_URL ក្នុងឯកសារ env៖ URL ដែលបានវាយនៅទីនេះត្រូវបានបិទបាំងប៉ុណ្ណោះ។ ${fail ? "បើម៉ាស៊ីន ឬបណ្តាញដាច់ ការជូនដំណឹងក៏ផ្ញើមិនបាន៖ បន្ថែម heartbeat សម្រាប់ករណីនោះ។" : "សារជោគជ័យមិនអាចប្រាប់ថាការងារមិនបានដំណើរការទេ៖ ប្រើ heartbeat សម្រាប់រឿងនោះ។"} ${SH_LIMIT[1]}`,
    ],
    defaultJob: fail ? "notify-on-failure" : "notify-on-success",
    sensitive: true,
    options: [
      CMD,
      selD("method", NOTIFY, "mail", ["How to notify.", "របៀបជូនដំណឹង។"]),
      txt("to", "ops@example.com", ["Recipient for mail.", "អ្នកទទួលសម្រាប់សំបុត្រ។"]),
      opt("webhookUrl", "password", ["Webhook URL (optional, only checked and masked).", "URL webhook (ស្រេចចិត្ត ពិនិត្យ និងបិទបាំងប៉ុណ្ណោះ)។"], {
        default: "",
      }),
      num("tailLines", 20, ["Last output lines to include.", "បន្ទាត់លទ្ធផលចុងក្រោយដែលត្រូវបញ្ចូល។"], 0, 200),
    ],
    samples: [
      {},
      {
        jobName: fail ? "chat-on-failure" : "chat-on-success",
        schedule: "0 5 * * *",
        command: "/opt/app/bin/etl --full",
        method: "webhook",
        webhookUrl: "https://hooks.slack.com/services/T000/B000/XXXXXXXX",
        tailLines: 5,
      },
    ],
    related: fail
      ? ["cron-success-notification-generator", "scheduled-email-notification-generator", "cron-job-heartbeat-configuration-generator"]
      : ["cron-failure-notification-generator", "scheduled-webhook-generator", "cron-job-heartbeat-configuration-generator"],
    refs: ["man-crontab-5"],
    bash: (o, c) => {
      const method = o.choice("method", NOTIFY, "mail");
      const to = oneLine(o.str("to", "") ?? "", "to", 200);
      if (method === "mail" && !EMAIL.test(to)) invalid("to must be a valid e-mail address");
      const raw = (o.str("webhookUrl", "") ?? "").trim();
      const masked = raw ? maskUrl(httpUrl(raw, "webhookUrl", true, true)) : "";
      const tail = o.int("tailLines", 20, 0, 200);
      const send =
        method === "mail"
          ? [`TO=${shq(to)}`, 'send() { printf \'%s\\n\' "$2" | mail -s "$1" "$TO"; }']
          : method === "webhook"
            ? [
                ...secretLines(c.job, ["WEBHOOK_URL"]),
                ...(masked ? [`# webhook checked: ${masked}`] : []),
                "json_escape() { printf '%s' \"$1\" | sed -e 's/\\\\/\\\\\\\\/g' -e 's/\"/\\\\\"/g' | tr '\\n' ' ' | tr -d '\\000-\\037'; }",
                'send() { payload="$(printf \'{"text":"%s"}\' "$(json_escape "$1: $2")")"; printf \'url = "%s"\\n\' "$WEBHOOK_URL" | curl --silent --show-error --fail --max-time 20 --header \'Content-Type: application/json\' --data-binary "$payload" --config -; }',
              ]
            : ['send() { logger -t "$JOB" -p cron.notice "$1: $2"; }'];
      return [
        ...send,
        `CMD=${shq(cmdOf(o.str("command", "") ?? ""))}`,
        'OUT="$(mktemp)"; trap \'rm -f "$OUT"\' EXIT',
        "start=$(date +%s)",
        'if bash -c "$CMD" > "$OUT" 2>&1; then rc=0; else rc=$?; fi',
        "secs=$(( $(date +%s) - start ))",
        ...(fail
          ? [
              'if [ "$rc" -ne 0 ]; then',
              `  send "$JOB failed on $(hostname) (exit $rc, \${secs}s)" "$(tail -n ${tail} "$OUT")"`,
              '  log "failure notification sent"; exit "$rc"',
              "fi",
            ]
          : [
              'if [ "$rc" -eq 0 ]; then',
              '  send "$JOB succeeded on $(hostname) (${secs}s)" "ok"',
              '  log "success notification sent"',
              "else",
              '  log "command failed with exit $rc (no success message sent)"; tail -n 20 "$OUT" >&2; exit "$rc"',
              "fi",
            ]),
      ];
    },
  });

// -------------------------------------------------------------------------------------------- monitoring script and Prometheus
const monScript = scriptTool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីបត្រួតពិនិត្យការងារ Cron",
  ov: [
    "Generates a watcher script that checks a job's success stamp file (age), its log (recent errors) and optionally a process, and exits non-zero with a clear message when something is wrong.",
    "បង្កើតស្គ្រីបអ្នកមើលដែលពិនិត្យឯកសារត្រាជោគជ័យរបស់ការងារ (អាយុ) កំណត់ហេតុរបស់វា (កំហុសថ្មីៗ) និងដំណើរការជាជម្រើស ហើយចេញដោយមិនសូន្យជាមួយសារច្បាស់លាស់ពេលមានអ្វីខុស។",
  ],
  use: ["Use it as a second cron entry that watches the first one.", "ប្រើជាធាតុ cron ទីពីរដែលមើលធាតុទីមួយ។"],
  limit: [
    `The job being watched must touch the stamp file on success (the script prints the line to add). The check runs on the same machine, so it cannot see a dead host: use an external heartbeat for that. ${SH_LIMIT[0]}`,
    `ការងារដែលត្រូវមើលត្រូវតែ touch ឯកសារត្រាពេលជោគជ័យ (ស្គ្រីបបោះពុម្ពបន្ទាត់ដែលត្រូវបន្ថែម)។ ការត្រួតពិនិត្យដំណើរការលើម៉ាស៊ីនដូចគ្នា ដូច្នេះវាមើលមិនឃើញម៉ាស៊ីនដែលស្លាប់៖ ប្រើ heartbeat ខាងក្រៅសម្រាប់រឿងនោះ។ ${SH_LIMIT[1]}`,
  ],
  defaultJob: "watch-backup",
  options: [
    txt("stampFile", "/var/lib/backup/last_success", [
      "Stamp file the watched job touches on success.",
      "ឯកសារត្រាដែលការងារដែលមើល touch ពេលជោគជ័យ។",
    ]),
    num("maxAgeMinutes", 1560, ["Alarm when the stamp is older than this many minutes.", "ជូនដំណឹងពេលត្រាចាស់ជាងចំនួននាទីនេះ។"], 1, 525600),
    txt("watchedLog", "/var/log/backup.log", ["Log file to scan for error words (optional).", "ឯកសារកំណត់ហេតុដែលស្កេនរកពាក្យកំហុស (ស្រេចចិត្ត)។"]),
    txt("process", "", [
      "Process name that must be running (optional, exact name for pgrep -x).",
      "ឈ្មោះដំណើរការដែលត្រូវតែកំពុងដំណើរការ (ស្រេចចិត្ត ឈ្មោះពិតប្រាកដសម្រាប់ pgrep -x)។",
    ]),
    opt(
      "alertCommand",
      "text",
      [
        "Command run on failure, e.g. logger -p cron.err -t watch 'backup stale'.",
        "ពាក្យបញ្ជាដែលដំណើរការពេលបរាជ័យ ឧទាហរណ៍ logger -p cron.err -t watch 'backup stale'។",
      ],
      { default: "" },
    ),
  ],
  samples: [
    {},
    {
      jobName: "watch-sync",
      schedule: "*/10 * * * *",
      stampFile: "/var/lib/sync/ok",
      maxAgeMinutes: 30,
      watchedLog: "",
      process: "rsync",
      alertCommand: "logger -p cron.err -t watch 'sync stale'",
    },
  ],
  related: [
    "cron-job-heartbeat-configuration-generator",
    "cron-health-check-configuration-generator",
    "cron-prometheus-metrics-configuration-generator",
  ],
  refs: ["man-crontab-5"],
  bash: (o) => {
    const stamp = safePath(o.str("stampFile", "") ?? "", "stampFile");
    const wl = (o.str("watchedLog", "") ?? "").trim();
    const proc = (o.str("process", "") ?? "").trim();
    if (proc && !/^[A-Za-z0-9._+-]{1,60}$/.test(proc)) invalid("process must be a plain process name");
    const alert = oneLine(o.str("alertCommand", "") ?? "", "alertCommand", 500);
    return [
      `STAMP=${shq(stamp)}`,
      `MAX_AGE_MIN=${o.int("maxAgeMinutes", 1560, 1, 525600)}`,
      "problems=0",
      'problem() { log "PROBLEM: $*"; problems=$((problems + 1)); }',
      `# the watched job must run this on success:  touch ${shq(stamp)}`,
      'if [ ! -e "$STAMP" ]; then problem "stamp file $STAMP does not exist"; elif [ -n "$(find "$STAMP" -mmin +"$MAX_AGE_MIN" -print)" ]; then problem "stamp file is older than $MAX_AGE_MIN minutes"; fi',
      ...(wl
        ? [
            `WATCHED_LOG=${shq(safePath(wl, "watchedLog"))}`,
            'if [ -r "$WATCHED_LOG" ] && tail -n 200 "$WATCHED_LOG" | grep -Eiq \'error|fail|fatal|traceback\'; then problem "error words in the last 200 lines of $WATCHED_LOG"; fi',
          ]
        : []),
      ...(proc ? [`pgrep -x ${shq(proc)} > /dev/null || problem ${shq(`process ${proc} is not running`)}`] : []),
      'if [ "$problems" -gt 0 ]; then',
      ...(alert ? [`  ALERT_CMD=${shq(alert)}`, '  bash -c "$ALERT_CMD" || true'] : []),
      "  exit 2",
      "fi",
      'log "all checks passed"',
    ];
  },
});

const prom = scriptTool({
  kh: "ឧបករណ៍បង្កើតការកំណត់ Prometheus Metrics សម្រាប់ Cron",
  ov: [
    "Generates a wrapper that runs your command and writes Prometheus metrics (last run time, success, duration, exit code) to the node_exporter textfile collector, plus alert rules for failure and staleness.",
    "បង្កើតស្គ្រីបរុំដែលដំណើរការពាក្យបញ្ជារបស់អ្នក ហើយសរសេរ Prometheus metrics (ពេលដំណើរការចុងក្រោយ ជោគជ័យ រយៈពេល exit code) ទៅ textfile collector របស់ node_exporter ជាមួយច្បាប់ alert សម្រាប់ការបរាជ័យ និងភាពហួសសម័យ។",
  ],
  use: [
    "Use it to graph and alert on cron jobs in an existing Prometheus setup.",
    "ប្រើដើម្បីគូសក្រាហ្វ និងជូនដំណឹងអំពីការងារ cron ក្នុងការដំឡើង Prometheus ដែលមានស្រាប់។",
  ],
  limit: [
    `Needs node_exporter started with --collector.textfile.directory pointing at the directory you choose. The file is written atomically (temp file and rename). Metric names follow the usual naming style but are your choice; the alert thresholds are examples. ${SH_LIMIT[0]}`,
    `ត្រូវការ node_exporter ដែលចាប់ផ្តើមជាមួយ --collector.textfile.directory ចង្អុលទៅថតដែលអ្នកជ្រើស។ ឯកសារត្រូវបានសរសេរដោយអាតូមិច (ឯកសារបណ្តោះអាសន្ន និងប្តូរឈ្មោះ)។ ឈ្មោះ metric តាមរចនាប័ទ្មទូទៅ ប៉ុន្តែជាជម្រើសរបស់អ្នក៖ កម្រិត alert គ្រាន់តែជាឧទាហរណ៍។ ${SH_LIMIT[1]}`,
  ],
  defaultJob: "backup",
  noLock: false,
  options: [
    CMD,
    txt("textfileDir", "/var/lib/node_exporter/textfile_collector", [
      "node_exporter textfile collector directory.",
      "ថត textfile collector របស់ node_exporter។",
    ]),
    num(
      "maxAgeMinutes",
      1560,
      ["Staleness alert after this many minutes without a success.", "alert ភាពហួសសម័យក្រោយចំនួននាទីនេះដោយគ្មានជោគជ័យ។"],
      1,
      525600,
    ),
  ],
  samples: [
    {},
    {
      jobName: "etl-nightly",
      schedule: "0 1 * * *",
      command: "/opt/etl/run.sh",
      textfileDir: "/var/lib/node_exporter/textfile",
      maxAgeMinutes: 1500,
    },
  ],
  related: ["cron-monitoring-configuration-generator", "cron-monitoring-script-generator", "cron-job-heartbeat-configuration-generator"],
  refs: ["man-crontab-5"],
  bash: (o, c) => {
    const dir = safePath(o.str("textfileDir", "") ?? "", "textfileDir");
    const metric = c.job.replace(/[^A-Za-z0-9_]/g, "_");
    return [
      `PROM_DIR=${shq(dir)}`,
      `CMD=${shq(cmdOf(o.str("command", "") ?? ""))}`,
      `LABEL=${shq(c.job)}`,
      "start=$(date +%s)",
      'if bash -c "$CMD"; then rc=0; else rc=$?; fi',
      "end=$(date +%s)",
      'tmp="$(mktemp "$PROM_DIR/.cron_job.XXXXXX")"',
      "{",
      `  echo '# HELP cron_job_last_run_timestamp_seconds Unix time of the last run.'`,
      `  echo '# TYPE cron_job_last_run_timestamp_seconds gauge'`,
      '  echo "cron_job_last_run_timestamp_seconds{job=\\"$LABEL\\"} $end"',
      `  echo '# HELP cron_job_last_success_timestamp_seconds Unix time of the last successful run.'`,
      `  echo '# TYPE cron_job_last_success_timestamp_seconds gauge'`,
      '  if [ "$rc" -eq 0 ]; then echo "cron_job_last_success_timestamp_seconds{job=\\"$LABEL\\"} $end"; elif [ -r "$PROM_DIR/cron_job_$LABEL.prom" ]; then grep "^cron_job_last_success_timestamp_seconds" "$PROM_DIR/cron_job_$LABEL.prom" || true; fi',
      `  echo '# HELP cron_job_duration_seconds Duration of the last run.'`,
      `  echo '# TYPE cron_job_duration_seconds gauge'`,
      '  echo "cron_job_duration_seconds{job=\\"$LABEL\\"} $((end - start))"',
      `  echo '# HELP cron_job_exit_code Exit code of the last run.'`,
      `  echo '# TYPE cron_job_exit_code gauge'`,
      '  echo "cron_job_exit_code{job=\\"$LABEL\\"} $rc"',
      '} > "$tmp"',
      'chmod 0644 "$tmp"',
      'mv "$tmp" "$PROM_DIR/cron_job_$LABEL.prom"',
      'log "metrics written (exit $rc)"',
      'exit "$rc"',
      `# metric file: cron_job_${metric}.prom`,
    ];
  },
  notes: [
    [
      'Alert rules (Prometheus rules file):\n\n```yaml\ngroups:\n  - name: cron-jobs\n    rules:\n      - alert: CronJobFailed\n        expr: cron_job_exit_code != 0\n        for: 5m\n        labels: {severity: warning}\n        annotations: {summary: "cron job {{ $labels.job }} failed on {{ $labels.instance }}"}\n      - alert: CronJobStale\n        expr: time() - cron_job_last_success_timestamp_seconds > MAX_AGE_SECONDS\n        labels: {severity: critical}\n        annotations: {summary: "cron job {{ $labels.job }} has not succeeded recently"}\n```\nReplace MAX_AGE_SECONDS with the age in seconds (minutes x 60) before loading the rules.',
      "ច្បាប់ alert (ឯកសារច្បាប់ Prometheus)៖ មើលប្លុក yaml ខាងលើជាភាសាអង់គ្លេស។ ជំនួស MAX_AGE_SECONDS ដោយអាយុជាវិនាទី (នាទី x 60) មុនផ្ទុកច្បាប់។",
    ],
  ],
});

// -------------------------------------------------------------------------------------------- configuration and health check
const CONFIG_KINDS = ["prometheus-rules", "nagios-check", "zabbix-userparameter", "monit"] as const;
const monConfig = tool({
  kh: "ឧបករណ៍បង្កើតការកំណត់ត្រួតពិនិត្យការងារ Cron",
  ov: [
    "Generates the configuration for a monitoring system to watch a cron job through its success stamp file: Prometheus rules, a Nagios or Icinga check command, a Zabbix UserParameter or a Monit check.",
    "បង្កើតការកំណត់សម្រាប់ប្រព័ន្ធត្រួតពិនិត្យដើម្បីមើលការងារ cron តាមឯកសារត្រាជោគជ័យរបស់វា៖ ច្បាប់ Prometheus ពាក្យបញ្ជាត្រួតពិនិត្យ Nagios ឬ Icinga Zabbix UserParameter ឬការត្រួតពិនិត្យ Monit។",
  ],
  use: [
    "Use it when you already run one of these systems and want the cron job in it.",
    "ប្រើពេលអ្នកដំណើរការប្រព័ន្ធមួយក្នុងចំណោមនេះរួចហើយ ហើយចង់បានការងារ cron ក្នុងវា។",
  ],
  limit: [
    "Text only. Syntax follows the documented basic form of each system and may need adapting to your version and naming rules. The stamp file must be touched by the job on success. Nothing is installed or tested here.",
    "អត្ថបទប៉ុណ្ណោះ។ វាក្យសម្ព័ន្ធតាមទម្រង់មូលដ្ឋានដែលបានចងក្រងនៃប្រព័ន្ធនីមួយៗ ហើយអាចត្រូវកែសម្រួលតាមកំណែ និងច្បាប់ដាក់ឈ្មោះរបស់អ្នក។ ការងារត្រូវ touch ឯកសារត្រាពេលជោគជ័យ។ គ្មានអ្វីត្រូវបានដំឡើង ឬសាកល្បងនៅទីនេះទេ។",
  ],
  options: [
    selD("kind", CONFIG_KINDS, "prometheus-rules", ["Monitoring system.", "ប្រព័ន្ធត្រួតពិនិត្យ។"]),
    txt("jobName", "backup", ["Job name (letters, digits, dot, dash, underscore).", "ឈ្មោះការងារ (អក្សរ លេខ ចំណុច សហសញ្ញា សញ្ញាគូសក្រោម)។"]),
    txt("stampFile", "/var/lib/backup/last_success", ["Stamp file touched on success.", "ឯកសារត្រាដែល touch ពេលជោគជ័យ។"]),
    num("maxAgeMinutes", 1560, ["Alarm after this many minutes without a success.", "ជូនដំណឹងក្រោយចំនួននាទីនេះដោយគ្មានជោគជ័យ។"], 1, 525600),
  ],
  samples: [{}, { kind: "nagios-check", jobName: "etl", stampFile: "/var/lib/etl/ok", maxAgeMinutes: 90 }],
  related: [
    "cron-prometheus-metrics-configuration-generator",
    "cron-monitoring-script-generator",
    "cron-health-check-configuration-generator",
  ],
  refs: ["man-crontab-5"],
  run: (o) => {
    const kind = o.choice("kind", CONFIG_KINDS, "prometheus-rules");
    const job = safeName(o.str("jobName", "") ?? "", "jobName");
    const stamp = safePath(o.str("stampFile", "") ?? "", "stampFile");
    const mins = o.int("maxAgeMinutes", 1560, 1, 525600);
    const id = job.replace(/[^A-Za-z0-9_]/g, "_");
    let body: string;
    let lang: string;
    if (kind === "prometheus-rules") {
      lang = "yaml";
      body = [
        `groups:`,
        `  - name: cron-${id}`,
        `    rules:`,
        `      - alert: CronJob${id.replace(/(^|_)(\w)/g, (_m, _a, ch: string) => ch.toUpperCase())}Stale`,
        `        expr: time() - cron_job_last_success_timestamp_seconds{job="${job}"} > ${mins * 60}`,
        `        labels: {severity: critical}`,
        `        annotations:`,
        `          summary: "cron job ${job} has not succeeded for more than ${mins} minutes"`,
      ].join("\n");
    } else if (kind === "nagios-check") {
      lang = "cfg";
      body = [
        `define command {`,
        `    command_name    check_cron_${id}`,
        `    command_line    /usr/lib/nagios/plugins/check_file_age -w ${mins * 60} -c ${mins * 60 * 2} -f ${shq(stamp)}`,
        `}`,
        ``,
        `define service {`,
        `    use                     generic-service`,
        `    host_name               HOSTNAME`,
        `    service_description     cron ${job}`,
        `    check_command           check_cron_${id}`,
        `}`,
      ].join("\n");
    } else if (kind === "zabbix-userparameter") {
      lang = "conf";
      body = [
        `# /etc/zabbix/zabbix_agentd.d/cron_${id}.conf`,
        `UserParameter=cron.${id}.age,echo $(( $(date +%s) - $(stat -c %Y ${shq(stamp)}) ))`,
        ``,
        `# trigger expression (Zabbix 6+): last(/HOSTNAME/cron.${id}.age) > ${mins * 60}`,
      ].join("\n");
    } else {
      lang = "conf";
      body = [
        `check file cron_${id} with path ${stamp}`,
        `    if timestamp > ${mins} minutes then alert`,
        `    if does not exist then alert`,
      ].join("\n");
    }
    return out(
      [
        `# ${bilingual("Monitoring configuration", "ការកំណត់ការត្រួតពិនិត្យ")}: ${kind}`,
        "",
        fence(body, lang),
        "",
        `- ${bilingual("Replace HOSTNAME with the host name used by your monitoring system.", "ជំនួស HOSTNAME ដោយឈ្មោះម៉ាស៊ីនដែលប្រើដោយប្រព័ន្ធត្រួតពិនិត្យរបស់អ្នក។")}`,
        `- ${bilingual(`The job must run: touch ${stamp}`, `ការងារត្រូវតែដំណើរការ៖ touch ${stamp}`)}`,
      ].join("\n"),
      `monitoring-${kind}.md`,
      { kind },
      "text/markdown",
    );
  },
});

const HC_KINDS = ["docker-healthcheck", "kubernetes-probe", "systemd-service"] as const;
const healthCfg = tool({
  kh: "ឧបករណ៍បង្កើតការកំណត់ Health Check របស់ Cron",
  ov: [
    "Generates a health check that reads a job's success stamp: a Docker HEALTHCHECK, a Kubernetes exec liveness probe or a systemd service with OnFailure for a cron-run container or host job.",
    "បង្កើត health check ដែលអានត្រាជោគជ័យរបស់ការងារ៖ Docker HEALTHCHECK, Kubernetes exec liveness probe ឬ systemd service ជាមួយ OnFailure សម្រាប់ container ឬការងារម៉ាស៊ីនដែលដំណើរការដោយ cron។",
  ],
  use: [
    "Use it when cron runs inside a container and the orchestrator should know whether the job still works.",
    "ប្រើពេល cron ដំណើរការក្នុង container ហើយអ្នកត្រួតត្រាគួរដឹងថាការងារនៅដំណើរការឬអត់។",
  ],
  limit: [
    "Text only. A health check restarts or flags a container: pick the interval and age so a normal long run does not trigger it. The file path must be the one the job touches. Syntax follows the documented fields of Docker, Kubernetes and systemd; test in a non-production environment.",
    "អត្ថបទប៉ុណ្ណោះ។ health check ចាប់ផ្តើមឡើងវិញ ឬដាក់ទង់ container៖ ជ្រើសចន្លោះ និងអាយុដើម្បីកុំឲ្យការដំណើរការវែងធម្មតាបង្កឱ្យមាន។ ផ្លូវឯកសារត្រូវតែជាអ្វីដែលការងារ touch។ វាក្យសម្ព័ន្ធតាមវាលដែលបានចងក្រងរបស់ Docker, Kubernetes និង systemd៖ សាកល្បងក្នុងបរិស្ថានមិនមែនផលិតកម្ម។",
  ],
  options: [
    selD("kind", HC_KINDS, "docker-healthcheck", ["Target platform.", "វេទិកាគោលដៅ។"]),
    txt("stampFile", "/var/run/cron-job/last_success", ["Stamp file touched on success.", "ឯកសារត្រាដែល touch ពេលជោគជ័យ។"]),
    num("maxAgeMinutes", 120, ["Healthy while the stamp is younger than this.", "សុខភាពល្អពេលត្រាក្មេងជាងនេះ។"], 1, 525600),
    num("intervalSeconds", 60, ["Check interval in seconds.", "ចន្លោះត្រួតពិនិត្យជាវិនាទី។"], 5, 86400),
  ],
  samples: [{}, { kind: "kubernetes-probe", stampFile: "/data/ok", maxAgeMinutes: 30, intervalSeconds: 120 }],
  related: [
    "cron-monitoring-configuration-generator",
    "cron-job-heartbeat-configuration-generator",
    "cron-docker-execution-error-analyzer",
  ],
  refs: ["man-crontab-5", "docker-cli", "k8s-cronjob"],
  run: (o) => {
    const kind = o.choice("kind", HC_KINDS, "docker-healthcheck");
    const stamp = safePath(o.str("stampFile", "") ?? "", "stampFile");
    const mins = o.int("maxAgeMinutes", 120, 1, 525600);
    const iv = o.int("intervalSeconds", 60, 5, 86400);
    const test = `test -e ${shq(stamp)} && test -z "$(find ${shq(stamp)} -mmin +${mins})"`;
    let body: string;
    let lang: string;
    if (kind === "docker-healthcheck") {
      lang = "dockerfile";
      body = `HEALTHCHECK --interval=${iv}s --timeout=10s --start-period=${Math.min(mins * 60, 3600)}s --retries=3 \\\n  CMD ["sh", "-c", ${JSON.stringify(test)}]`;
    } else if (kind === "kubernetes-probe") {
      lang = "yaml";
      body = `livenessProbe:\n  exec:\n    command: ["sh", "-c", ${JSON.stringify(test)}]\n  initialDelaySeconds: ${Math.min(mins * 60, 3600)}\n  periodSeconds: ${iv}\n  failureThreshold: 3`;
    } else {
      lang = "ini";
      body = `# /etc/systemd/system/cron-job-health.service\n[Unit]\nDescription=Check the cron job success stamp\nOnFailure=cron-job-alert.service\n\n[Service]\nType=oneshot\nExecStart=/bin/sh -c ${shq(test)}\n\n# /etc/systemd/system/cron-job-health.timer\n[Timer]\nOnBootSec=${iv}s\nOnUnitActiveSec=${iv}s\n\n[Install]\nWantedBy=timers.target`;
    }
    return out(
      [
        `# ${bilingual("Health check", "Health check")}: ${kind}`,
        "",
        fence(body, lang),
        "",
        `- ${bilingual(`Healthy means: ${stamp} exists and is newer than ${mins} minutes.`, `សុខភាពល្អមានន័យថា៖ ${stamp} មាន និងថ្មីជាង ${mins} នាទី។`)}`,
        `- ${bilingual(`The job must run: touch ${stamp}`, `ការងារត្រូវតែដំណើរការ៖ touch ${stamp}`)}`,
        ...(kind === "systemd-service"
          ? [
              `- ${bilingual("Create cron-job-alert.service yourself: it is what runs on failure.", "បង្កើត cron-job-alert.service ដោយខ្លួនឯង៖ វាជាអ្វីដែលដំណើរការពេលបរាជ័យ។")}`,
            ]
          : []),
      ].join("\n"),
      `health-${kind}.md`,
      { kind },
      "text/markdown",
    );
  },
});

// -------------------------------------------------------------------------------------------- report
const report = tool({
  kh: "ឧបករណ៍បង្កើតរបាយការណ៍ត្រួតពិនិត្យ Cron",
  ov: [
    "Turns a pasted cron log into a management-style report: period, runs and failures per job, duration statistics, jobs with no end line and a short list of things to check.",
    "បម្លែងកំណត់ហេតុ cron ដែលបិទភ្ជាប់ទៅជារបាយការណ៍បែបគ្រប់គ្រង៖ រយៈពេល ការដំណើរការ និងបរាជ័យក្នុងមួយការងារ ស្ថិតិរយៈពេល ការងារគ្មានបន្ទាត់បញ្ចប់ និងបញ្ជីខ្លីនៃអ្វីដែលត្រូវពិនិត្យ។",
  ],
  use: ["Use it for a weekly or monthly review of scheduled jobs.", "ប្រើសម្រាប់ការត្រួតពិនិត្យប្រចាំសប្តាហ៍ ឬប្រចាំខែនៃការងារតាមកាលវិភាគ។"],
  limit: [
    "Reads only the pasted text and reports what the log shows: plain cron does not log exit status or duration, so those columns are empty without CMDEND or wrapper lines. The suggestions are things to check, not diagnoses. Up to 100,000 lines.",
    "អានតែអត្ថបទដែលបិទភ្ជាប់ ហើយរាយការណ៍អ្វីដែលកំណត់ហេតុបង្ហាញ៖ cron ធម្មតាមិនកត់ត្រា exit status ឬរយៈពេលទេ ដូច្នេះជួរទាំងនោះទទេបើគ្មាន CMDEND ឬបន្ទាត់ស្គ្រីបរុំ។ ការណែនាំជាអ្វីដែលត្រូវពិនិត្យ មិនមែនការធ្វើរោគវិនិច្ឆ័យទេ។ រហូតដល់ 100,000 បន្ទាត់។",
  ],
  input: true,
  options: [LOG_INPUT, YEAR_OPT, ZONE_OPT, txt("title", "Cron jobs report", ["Report title.", "ចំណងជើងរបាយការណ៍។"])],
  samples: [
    { input: SAMPLE_LOG, year: 2026 },
    {
      input:
        "2026-01-15T01:00:00Z backup start\n2026-01-15T01:05:00Z backup done, exit code 0\n2026-01-16T01:00:00Z backup start\n2026-01-16T01:00:30Z backup FAILED at line 7 (exit 1)\n2026-01-17T01:00:00Z backup start\n2026-01-17T01:06:00Z backup done, exit code 0",
      title: "Backup report",
    },
  ],
  related: ["cron-log-analyzer", "cron-job-failure-analyzer", "cron-job-success-rate-calculator"],
  refs: ["man-cron-8", "man-crontab-5"],
  run: (o, text) => {
    const { entries, unparsed } = readLog(o, text);
    const rawTitle = oneLine(o.str("title", "Cron jobs report") ?? "", "title", 120).replace(/[#`]/g, "");
    // the two documented default titles follow the language; a title typed by the user is kept as typed
    const title = isKh()
      ? ({ "Cron jobs report": "របាយការណ៍ការងារ Cron", "Backup report": "របាយការណ៍ការបម្រុងទុក" }[rawTitle] ?? rawTitle)
      : rawTitle;
    const starts = entries.filter(isStart);
    const pairs = pairRuns(entries);
    const times = entries.map((e) => e.t).filter((t): t is number => t !== null);
    const by = new Map<string, { runs: number; fail: number; open: number; secs: number[] }>();
    for (const p of pairs) {
      const k = p.key.replace("\t", " ").slice(0, 80);
      const g = by.get(k) ?? { runs: 0, fail: 0, open: 0, secs: [] };
      g.runs += 1;
      if (p.failed) g.fail += 1;
      if (!p.end) g.open += 1;
      if (p.seconds !== null) g.secs.push(p.seconds);
      by.set(k, g);
    }
    const rows = [...by]
      .sort((a, b) => b[1].runs - a[1].runs)
      .map(([k, g]) => {
        const st = statsOf(g.secs);
        return [k, g.runs, g.fail, g.open, g.secs.length ? fmtSeconds(st.mean) : "-", g.secs.length ? fmtSeconds(st.max) : "-"];
      });
    const todo: string[] = [];
    if (rows.some((r) => Number(r[2]) > 0))
      todo.push(
        bilingual(
          "Jobs with failed runs: read their output and exit codes.",
          "ការងារដែលមានការដំណើរការបរាជ័យ៖ អានលទ្ធផល និង exit code របស់ពួកគេ។",
        ),
      );
    if (entries.some((e) => e.kind === "error"))
      todo.push(
        bilingual(
          "The log contains error lines from cron itself (mode, user, syntax).",
          "កំណត់ហេតុមានបន្ទាត់កំហុសពី cron ខ្លួនឯង (mode អ្នកប្រើ វាក្យសម្ព័ន្ធ)។",
        ),
      );
    if (rows.length && rows.every((r) => Number(r[3]) === Number(r[1])))
      todo.push(
        bilingual(
          "No job logs its end: add wrapper lines or CMDEND logging to see failures and duration.",
          "គ្មានការងារកត់ត្រាការបញ្ចប់ទេ៖ បន្ថែមបន្ទាត់ស្គ្រីបរុំ ឬការកត់ត្រា CMDEND ដើម្បីមើលបរាជ័យ និងរយៈពេល។",
        ),
      );
    if (unparsed > 0) todo.push(bilingual(`${unparsed} line(s) could not be read.`, `បន្ទាត់ ${unparsed} មិនអាចអានបាន។`));
    if (todo.length === 0) todo.push(bilingual("Nothing stands out in this log.", "គ្មានអ្វីលេចធ្លោក្នុងកំណត់ហេតុនេះទេ។"));
    return out(
      [
        `# ${title}`,
        "",
        `- ${bilingual("Period (UTC)", "រយៈពេល (UTC)")}: ${isoZ(times.length ? Math.min(...times) : null)} .. ${isoZ(times.length ? Math.max(...times) : null)}`,
        `- ${bilingual("Job starts", "ការចាប់ផ្តើមការងារ")}: ${starts.length}; ${bilingual("distinct jobs", "ការងារខុសគ្នា")}: ${new Set(starts.map(runKey)).size}`,
        "",
        h2("Per job", "ក្នុងមួយការងារ"),
        table(["job", "runs", "failed", "no end", "mean time", "longest"], rows),
        "",
        h2("To check", "ត្រូវពិនិត្យ"),
        todo.map((t) => `- ${t}`).join("\n"),
      ].join("\n"),
      "cron-report.md",
      { jobs: rows.length },
      "text/markdown",
    );
  },
});

export const monitoringGen: Record<string, CronTool> = {
  "cron-job-heartbeat-configuration-generator": heartbeat,
  "cron-log-redirection-generator": redirTool("all"),
  "cron-standard-output-configuration-generator": redirTool("out"),
  "cron-standard-error-configuration-generator": redirTool("err"),
  "cron-log-rotation-generator": logRot,
  "cron-log-retention-generator": retention,
  "cron-failure-notification-generator": notifyTool(true),
  "cron-success-notification-generator": notifyTool(false),
  "cron-monitoring-script-generator": monScript,
  "cron-monitoring-configuration-generator": monConfig,
  "cron-prometheus-metrics-configuration-generator": prom,
  "cron-health-check-configuration-generator": healthCfg,
  "cron-monitoring-report-generator": report,
};
void envName;
