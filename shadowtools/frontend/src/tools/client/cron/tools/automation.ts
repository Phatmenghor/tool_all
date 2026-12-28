/* Scheduled task and automation generators, part 1: scripts, Windows Task Scheduler, API, health and file transfer tools. */
import type { CronTool } from "../core/spec";
import {
  fence,
  h2,
  httpUrl,
  invalid,
  lines,
  maskUrl,
  oneLine,
  out,
  pick,
  safeName,
  safePath,
  tool,
  txt,
  num,
  selD,
  bool,
  shq,
  psq,
  opt,
} from "../core/c-kit";
import { scriptTool, secretLines, winSchedule } from "../core/c-script";
import { automationMore } from "./automation-b";
import { automationOps } from "./automation-c";

const CLINE = (s: string, name: string): string => oneLine(s, name, 2000);

const shellScript = scriptTool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីប Shell តាមកាលវិភាគ",
  ov: [
    "Wraps one command in a safe POSIX sh script with a log line, a timeout and a non-overlap lock, plus the crontab line that runs it.",
    "ដាក់ពាក្យបញ្ជាមួយក្នុងស្គ្រីប POSIX sh សុវត្ថិភាព ជាមួយបន្ទាត់កំណត់ហេតុ timeout និងសោការពារការជាន់គ្នា បូកបន្ទាត់ crontab ដែលដំណើរការវា។",
  ],
  use: [
    "Use it when a one-line crontab entry is too fragile: you want a log, a timeout and a lock around a command.",
    "ប្រើពេលបន្ទាត់ crontab មួយបន្ទាត់ងាយខូចពេក៖ អ្នកចង់បានកំណត់ហេតុ timeout និងសោជុំវិញពាក្យបញ្ជា។",
  ],
  limit: [
    "Generates text only; nothing is executed. The script uses POSIX sh and flock/timeout from util-linux and coreutils (not present on macOS by default). Checked with bash -n.",
    "បង្កើតអត្ថបទប៉ុណ្ណោះ គ្មានអ្វីត្រូវបានដំណើរការទេ។ ស្គ្រីបប្រើ POSIX sh និង flock/timeout ពី util-linux និង coreutils (មិនមានលើ macOS តាមលំនាំដើម)។ ពិនិត្យដោយ bash -n។",
  ],
  defaultJob: "scheduled-command",
  sh: true,
  options: [
    txt("command", "/usr/local/bin/cleanup --quiet", [
      "The command to run, as one line. It is stored quoted and run with sh -c.",
      "ពាក្យបញ្ជាដែលត្រូវដំណើរការ ជាមួយបន្ទាត់។ វាត្រូវបានរក្សាទុកដោយដាក់សញ្ញាសម្រង់ ហើយដំណើរការដោយ sh -c។",
    ]),
    num("timeoutSec", 300, ["Seconds after which the command is stopped.", "វិនាទីដែលក្រោយមកពាក្យបញ្ជាត្រូវបានបញ្ឈប់។"], 1, 86400),
  ],
  samples: [{}, { jobName: "nightly-report", schedule: "30 2 * * 1-5", command: "df -h | tail -n +2", timeoutSec: 60 }],
  related: ["scheduled-bash-script-generator", "cron-flock-command-generator", "cron-job-timeout-generator"],
  refs: ["man-crontab-5", "flock"],
  bash: (o) => {
    const cmd = CLINE(o.str("command", "") ?? "", "command");
    if (!cmd) invalid("command is empty");
    return [`COMMAND=${shq(cmd)}`, `timeout ${o.int("timeoutSec", 300, 1, 86400)} sh -c "$COMMAND"`];
  },
});

const bashScript = scriptTool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីប Bash តាមកាលវិភាគ",
  ov: [
    "Builds a strict-mode bash script that runs several commands in order with logging, an error trap, an optional lock and a per-step timeout.",
    "បង្កើតស្គ្រីប bash ក្នុងរបៀបតឹងរ៉ឹងដែលដំណើរការពាក្យបញ្ជាច្រើនតាមលំដាប់ ជាមួយការកត់ត្រា error trap សោស្រេចចិត្ត និង timeout ក្នុងមួយជំហាន។",
  ],
  use: [
    "Use it for a small multi-step job such as dump, compress, upload, where a failure must stop the chain.",
    "ប្រើសម្រាប់ការងារច្រើនជំហានតូចៗដូចជា dump, compress, upload ដែលបរាជ័យត្រូវបញ្ឈប់ខ្សែសង្វាក់។",
  ],
  limit: [
    "Text only, nothing is run. Each line is one simple command; it is quoted, so shell features such as pipes need a wrapper script of their own. Checked with bash -n.",
    "អត្ថបទប៉ុណ្ណោះ គ្មានអ្វីត្រូវបានដំណើរការទេ។ បន្ទាត់នីមួយៗជាពាក្យបញ្ជាសាមញ្ញមួយ៖ វាត្រូវបានដាក់សញ្ញាសម្រង់ ដូច្នេះមុខងារ shell ដូចជា pipe ត្រូវការស្គ្រីបរុំដាច់ដោយឡែក។ ពិនិត្យដោយ bash -n។",
  ],
  defaultJob: "scheduled-steps",
  options: [
    opt(
      "commands",
      "textarea",
      [
        "One command per line, run in order. Lines starting with # are ignored.",
        "ពាក្យបញ្ជាមួយក្នុងមួយបន្ទាត់ ដំណើរការតាមលំដាប់។ បន្ទាត់ចាប់ផ្តើមដោយ # ត្រូវបានមិនអើពើ។",
      ],
      {
        default: "/usr/bin/pg_dump -Fc -f /var/backups/app/app.dump app\n/usr/bin/gzip -f /var/backups/app/app.dump",
      },
    ),
    num("stepTimeoutSec", 600, ["Timeout of every step in seconds.", "timeout នៃជំហាននីមួយៗជាវិនាទី។"], 1, 86400),
    bool("continueOnError", false, [
      "Keep going when a step fails (the final exit code is still non-zero).",
      "បន្តពេលជំហានបរាជ័យ (exit code ចុងក្រោយនៅតែមិនសូន្យ)។",
    ]),
  ],
  samples: [
    {},
    {
      jobName: "web-deploy-check",
      schedule: "5 4 * * *",
      commands: "/usr/bin/systemctl is-active nginx\n/usr/sbin/nginx -t",
      stepTimeoutSec: 30,
      continueOnError: true,
    },
  ],
  related: ["scheduled-shell-script-generator", "cron-job-retry-generator", "cron-failure-notification-generator"],
  refs: ["man-crontab-5", "flock"],
  bash: (o) => {
    const cmds = lines(o.str("commands", "") ?? "", 50)
      .map((l) => l.trim())
      .filter((l) => !l.startsWith("#"));
    if (cmds.length === 0) invalid("no command given");
    const t = o.int("stepTimeoutSec", 600, 1, 86400);
    const keep = o.bool("continueOnError", false);
    const body = [
      "failed=0",
      "step() {",
      '  log "step: $1"',
      `  if ! timeout ${t} bash -c "$1"; then`,
      '    log "step failed: $1"',
      "    failed=1",
      ...(keep ? [] : ["    exit 1"]),
      "  fi",
      "}",
    ];
    for (const c of cmds) {
      if (c.length > 1000) invalid("a command is longer than 1000 characters");
      body.push(`step ${shq(c)}`);
    }
    body.push('[ "$failed" -eq 0 ]');
    return body;
  },
});

const pythonScript = scriptTool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីប Python តាមកាលវិភាគ",
  ov: [
    "Builds a Python 3 script that runs a command with a timeout, logs to a file, takes a lock with fcntl and exits non-zero on failure.",
    "បង្កើតស្គ្រីប Python 3 ដែលដំណើរការពាក្យបញ្ជាជាមួយ timeout កត់ត្រាទៅឯកសារ យកសោដោយ fcntl និងចេញដោយមិនសូន្យពេលបរាជ័យ។",
  ],
  use: ["Use it when the job logic is easier in Python than in shell.", "ប្រើពេលតក្កវិជ្ជាការងារងាយជាងក្នុង Python ជាង shell។"],
  limit: [
    "Standard library only, text only, not executed. The command is split with shlex and run without a shell, so pipes and globs are not interpreted. Python is not installed here: the syntax is checked by the tests when python3 is available.",
    "ប្រើតែ standard library អត្ថបទប៉ុណ្ណោះ មិនត្រូវបានដំណើរការ។ ពាក្យបញ្ជាត្រូវបានបំបែកដោយ shlex ហើយដំណើរការដោយគ្មាន shell ដូច្នេះ pipe និង glob មិនត្រូវបានបកស្រាយទេ។ ការត្រួតពិនិត្យវាក្យសម្ព័ន្ធធ្វើដោយការសាកល្បងពេលមាន python3។",
  ],
  defaultJob: "scheduled-python",
  noLock: true,
  bash: () => [],
  options: [
    txt("command", "/usr/bin/rsync -a /srv/data/ /mnt/backup/data/", [
      "The command, split like a shell would (no pipes).",
      "ពាក្យបញ្ជា បំបែកដូច shell (គ្មាន pipe)។",
    ]),
    num("timeoutSec", 600, ["Seconds before the command is killed.", "វិនាទីមុនពាក្យបញ្ជាត្រូវបានសម្លាប់។"], 1, 86400),
  ],
  samples: [
    {},
    {
      jobName: "report-builder",
      schedule: "0 6 * * MON",
      command: "/usr/bin/python3 /opt/reports/weekly.py --format pdf",
      timeoutSec: 1800,
    },
  ],
  related: ["scheduled-bash-script-generator", "cron-job-timeout-generator", "cron-job-lock-generator"],
  refs: ["man-crontab-5"],
  script: {
    ext: "py",
    lang: "python",
    runner: "/usr/bin/python3",
    build: (o, c) => {
      const cmd = CLINE(o.str("command", "") ?? "", "command");
      if (!cmd) invalid("command is empty");
      return [
        "#!/usr/bin/env python3",
        `"""${c.job}: scheduled command with timeout, lock and logging. Generated by Cron Tools: review before use."""`,
        "import fcntl",
        "import logging",
        "import shlex",
        "import subprocess",
        "import sys",
        "",
        `JOB = ${JSON.stringify(c.job)}`,
        `COMMAND = ${JSON.stringify(cmd)}`,
        `TIMEOUT = ${o.int("timeoutSec", 600, 1, 86400)}`,
        `LOCK_FILE = ${JSON.stringify(`/var/lock/${c.job}.lock`)}`,
        "",
        'logging.basicConfig(level=logging.INFO, format="%(asctime)sZ %(name)s %(message)s", datefmt="%Y-%m-%dT%H:%M:%S")',
        "log = logging.getLogger(JOB)",
        "",
        "",
        "def main() -> int:",
        '    with open(LOCK_FILE, "w") as lock:',
        "        try:",
        "            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)",
        "        except OSError:",
        '            log.info("previous run is still active, skipping")',
        "            return 0",
        '        log.info("start")',
        "        try:",
        "            done = subprocess.run(shlex.split(COMMAND), timeout=TIMEOUT, check=False)",
        "        except subprocess.TimeoutExpired:",
        '            log.error("timeout after %s seconds", TIMEOUT)',
        "            return 124",
        "        except OSError as exc:",
        '            log.error("cannot run the command: %s", exc)',
        "            return 127",
        '        log.info("done, exit code %s", done.returncode)',
        "        return done.returncode",
        "",
        "",
        'if __name__ == "__main__":',
        "    sys.exit(main())",
      ].join("\n");
    },
  },
});

const powershellScript = scriptTool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីប PowerShell តាមកាលវិភាគ",
  ov: [
    "Builds a PowerShell script that runs a program with a timeout and a named mutex (no overlap), logs a line and returns an exit code, with the Windows schedule line.",
    "បង្កើតស្គ្រីប PowerShell ដែលដំណើរការកម្មវិធីជាមួយ timeout និង mutex មានឈ្មោះ (គ្មានការជាន់គ្នា) កត់ត្រាមួយបន្ទាត់ ហើយត្រឡប់ exit code ជាមួយបន្ទាត់កាលវិភាគ Windows។",
  ],
  use: [
    "Use it to schedule a program or script on Windows with Task Scheduler.",
    "ប្រើដើម្បីកំណត់កាលវិភាគកម្មវិធី ឬស្គ្រីបលើ Windows ជាមួយ Task Scheduler។",
  ],
  limit: [
    "Text only, nothing is executed. PowerShell is not installed in this environment, so the script was not parsed by PowerShell: it was written to the documented syntax and checked only for balanced quotes and braces. The crontab line is for pwsh on Linux; on Windows use the schtasks line.",
    "អត្ថបទប៉ុណ្ណោះ គ្មានអ្វីត្រូវបានដំណើរការទេ។ PowerShell មិនបានដំឡើងក្នុងបរិស្ថាននេះ ដូច្នេះស្គ្រីបមិនត្រូវបានវិភាគដោយ PowerShell ទេ៖ វាត្រូវបានសរសេរតាមវាក្យសម្ព័ន្ធឯកសារ ហើយពិនិត្យតែសញ្ញាសម្រង់ និងដង្កៀបដែលស្មើគ្នា។ បន្ទាត់ crontab សម្រាប់ pwsh លើ Linux៖ លើ Windows ប្រើបន្ទាត់ schtasks។",
  ],
  defaultJob: "scheduled-powershell",
  noLock: true,
  bash: () => [],
  options: [
    txt("program", "C:\\Tools\\export.exe", ["Full path of the program to start.", "ផ្លូវពេញនៃកម្មវិធីដែលត្រូវចាប់ផ្តើម។"]),
    txt("arguments", "--all --quiet", ["Arguments, as one line.", "អាគុយម៉ង់ ជាមួយបន្ទាត់។"]),
    num("timeoutSec", 600, ["Seconds before the process is stopped.", "វិនាទីមុនដំណើរការត្រូវបានបញ្ឈប់។"], 1, 86400),
  ],
  samples: [
    {},
    {
      jobName: "weekly-export",
      schedule: "0 6 * * 1",
      program: "C:\\Program Files\\App\\app.exe",
      arguments: "export --format csv",
      timeoutSec: 1200,
    },
  ],
  related: ["windows-task-scheduler-configuration-generator", "scheduled-bash-script-generator", "cron-job-timeout-generator"],
  refs: ["windows-task-scheduler", "schtasks"],
  script: {
    ext: "ps1",
    lang: "powershell",
    runner: "/usr/bin/pwsh -NoProfile -File",
    build: (o, c) => {
      const prog = CLINE(o.str("program", "") ?? "", "program");
      const args = CLINE(o.str("arguments", "") ?? "", "arguments");
      if (!prog) invalid("program is empty");
      const sched = winSchedule(c.schedule);
      return [
        `# ${c.job}: scheduled program with timeout and mutex. Generated by Cron Tools: review before use.`,
        "Set-StrictMode -Version Latest",
        "$ErrorActionPreference = 'Stop'",
        `$Job = ${psq(c.job)}`,
        `$Program = ${psq(prog)}`,
        `$Arguments = ${psq(args)}`,
        `$TimeoutSec = ${o.int("timeoutSec", 600, 1, 86400)}`,
        "function Write-Log([string]$Message) { '{0} {1} {2}' -f (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'), $Job, $Message }",
        "$created = $false",
        '$mutex = New-Object System.Threading.Mutex($true, "Global\\$Job", [ref]$created)',
        "if (-not $created) { Write-Log 'previous run is still active, skipping'; exit 0 }",
        "try {",
        "  Write-Log 'start'",
        "  $p = Start-Process -FilePath $Program -ArgumentList $Arguments -PassThru -NoNewWindow",
        "  if (-not $p.WaitForExit($TimeoutSec * 1000)) { $p.Kill(); Write-Log 'timeout'; exit 124 }",
        '  Write-Log ("done, exit code {0}" -f $p.ExitCode)',
        "  exit $p.ExitCode",
        "} finally {",
        "  $mutex.ReleaseMutex()",
        "}",
        "",
        sched
          ? `# Windows schedule: schtasks /Create /TN "${c.job}" ${sched} /RU SYSTEM /TR "powershell.exe -NoProfile -File C:\\scripts\\${c.job}.ps1"`
          : `# Windows schedule: ${c.schedule} has no exact single schtasks trigger; add several triggers.`,
      ].join("\n");
    },
  },
});

const WIN_TYPES = ["MINUTE", "HOURLY", "DAILY", "WEEKLY", "MONTHLY", "ONCE", "ONSTART", "ONLOGON"] as const;
const windowsTask = tool({
  kh: "ឧបករណ៍បង្កើតការកំណត់ Windows Task Scheduler",
  ov: [
    "Builds a schtasks /Create command and the equivalent PowerShell ScheduledTasks commands from simple options such as every N minutes, daily at a time or monthly on a day.",
    "បង្កើតពាក្យបញ្ជា schtasks /Create និងពាក្យបញ្ជា PowerShell ScheduledTasks សមមូលពីជម្រើសសាមញ្ញដូចជារាល់ N នាទី ប្រចាំថ្ងៃតាមម៉ោង ឬប្រចាំខែតាមថ្ងៃ។",
  ],
  use: [
    "Use it to create a Windows task without remembering schtasks switches.",
    "ប្រើដើម្បីបង្កើត task លើ Windows ដោយមិនចាំ switch របស់ schtasks។",
  ],
  limit: [
    "Windows has no cron syntax: this tool takes simple recurrences, not a cron expression. Text only: nothing is registered. Not tested on Windows here; the switches follow the schtasks documentation. Values are validated and rejected if they contain a double quote.",
    "Windows គ្មានវាក្យសម្ព័ន្ធ cron ទេ៖ ឧបករណ៍នេះទទួលការកើតឡើងម្តងទៀតសាមញ្ញ មិនមែនកន្សោម cron ទេ។ អត្ថបទប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានចុះឈ្មោះទេ។ មិនត្រូវបានសាកល្បងលើ Windows ទេ៖ switch តាមឯកសារ schtasks។ តម្លៃត្រូវបានផ្ទៀងផ្ទាត់ ហើយបដិសេធបើមានសញ្ញាសម្រង់ពីរ។",
  ],
  options: [
    txt("taskName", "NightlyBackup", ["Task name (letters, digits, dash, underscore).", "ឈ្មោះ task (អក្សរ លេខ សហសញ្ញា សញ្ញាគូសក្រោម)។"]),
    txt("program", "C:\\scripts\\backup.cmd", ["Program or script to run.", "កម្មវិធី ឬស្គ្រីបដែលត្រូវដំណើរការ។"]),
    selD("scheduleType", WIN_TYPES, "DAILY", ["Recurrence type (schtasks /SC).", "ប្រភេទការកើតឡើងម្តងទៀត (schtasks /SC)។"]),
    num(
      "every",
      1,
      ["Interval (/MO): every N minutes, hours, days, weeks or months.", "ចន្លោះ (/MO)៖ រាល់ N នាទី ម៉ោង ថ្ងៃ សប្តាហ៍ ឬខែ។"],
      1,
      365,
    ),
    txt("startTime", "02:30", ["Start time HH:MM (24 hours).", "ម៉ោងចាប់ផ្តើម HH:MM (24 ម៉ោង)។"]),
    txt("days", "MON", [
      "Weekly: day names such as MON,WED. Monthly: a day number 1-31 or LASTDAY.",
      "ប្រចាំសប្តាហ៍៖ ឈ្មោះថ្ងៃដូច MON,WED។ ប្រចាំខែ៖ លេខថ្ងៃ 1-31 ឬ LASTDAY។",
    ]),
    txt("runAs", "SYSTEM", [
      "Account (SYSTEM, or DOMAIN\\user). A password is never asked: for a user account Windows prompts when you run the command.",
      "គណនី (SYSTEM ឬ DOMAIN\\user)។ មិនដែលសួរពាក្យសម្ងាត់ទេ៖ សម្រាប់គណនីអ្នកប្រើ Windows សួរពេលអ្នកដំណើរការពាក្យបញ្ជា។",
    ]),
    bool("startWhenAvailable", true, [
      "PowerShell only: run a missed start as soon as possible.",
      "តែ PowerShell៖ ដំណើរការការចាប់ផ្តើមដែលខកខានឲ្យឆាប់បំផុត។",
    ]),
  ],
  samples: [{}, { taskName: "Every15Minutes", program: "C:\\tools\\sync.exe", scheduleType: "MINUTE", every: 15, runAs: "SYSTEM" }],
  related: ["scheduled-powershell-script-generator", "windows-task-scheduler-reference", "cron-vs-windows-task-scheduler"],
  refs: ["windows-task-scheduler", "schtasks"],
  run: (o) => {
    const q = (s: string, n: string) => {
      const v = oneLine(s, n, 260);
      if (v.includes('"')) invalid(`${n} must not contain a double quote`);
      return v;
    };
    const name = safeName(o.str("taskName", "NightlyBackup") ?? "", "taskName");
    const prog = q(o.str("program", "") ?? "", "program");
    const type = o.choice("scheduleType", WIN_TYPES, "DAILY");
    const every = o.int("every", 1, 1, 365);
    const st = (o.str("startTime", "02:30") ?? "").trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(st)) invalid("startTime must be HH:MM from 00:00 to 23:59");
    const days = q(o.str("days", "MON") ?? "", "days").toUpperCase();
    const runAs = q(o.str("runAs", "SYSTEM") ?? "SYSTEM", "runAs");
    if (!prog) invalid("program is empty");
    const sw: string[] = [`/SC ${type}`];
    const lastDay = type === "MONTHLY" && days === "LASTDAY";
    const maxInterval: Record<string, number> = { MINUTE: 365, HOURLY: 23, DAILY: 365, WEEKLY: 52, MONTHLY: 12 };
    if (!lastDay && maxInterval[type] !== undefined) {
      if (every > maxInterval[type]) invalid(`Interval for ${type} must be at most ${maxInterval[type]}`);
      if (every > 1) sw.push(`/MO ${every}`);
    }
    if (lastDay && every !== 1) invalid("LASTDAY requires an interval of 1 month");
    if (type === "MONTHLY" || type === "WEEKLY") {
      if (type === "WEEKLY" && !/^(MON|TUE|WED|THU|FRI|SAT|SUN)(,(MON|TUE|WED|THU|FRI|SAT|SUN))*$/.test(days))
        invalid("days must be day names such as MON,WED");
      if (type === "MONTHLY" && !/^([1-9]|[12]\d|3[01]|LASTDAY)$/.test(days)) invalid("days must be 1-31 or LASTDAY for a monthly task");
      sw.push(lastDay ? "/MO LASTDAY /M *" : `/D ${days}`);
    }
    if (["MINUTE", "HOURLY", "DAILY", "WEEKLY", "MONTHLY", "ONCE"].includes(type)) sw.push(`/ST ${st}`);
    const cmd = `schtasks /Create /TN "${name}" ${sw.join(" ")} /TR "${prog}" /RU ${runAs.includes(" ") ? `"${runAs}"` : runAs} /F`;
    const trigger: Record<string, string> = {
      MINUTE: `New-ScheduledTaskTrigger -Once -At ${psq(st)} -RepetitionInterval (New-TimeSpan -Minutes ${every})`,
      HOURLY: `New-ScheduledTaskTrigger -Once -At ${psq(st)} -RepetitionInterval (New-TimeSpan -Hours ${every})`,
      DAILY: `New-ScheduledTaskTrigger -Daily -DaysInterval ${every} -At ${psq(st)}`,
      WEEKLY: `New-ScheduledTaskTrigger -Weekly -WeeksInterval ${every} -DaysOfWeek ${days
        .split(",")
        .map(
          (d) => ({ MON: "Monday", TUE: "Tuesday", WED: "Wednesday", THU: "Thursday", FRI: "Friday", SAT: "Saturday", SUN: "Sunday" })[d],
        )
        .join(",")} -At ${psq(st)}`,
      ONCE: `New-ScheduledTaskTrigger -Once -At ${psq(st)}`,
      ONSTART: "New-ScheduledTaskTrigger -AtStartup",
      ONLOGON: "New-ScheduledTaskTrigger -AtLogOn",
    };
    const ps = [
      `$action = New-ScheduledTaskAction -Execute ${psq(prog)}`,
      `$trigger = ${trigger[type]}`,
      `$settings = New-ScheduledTaskSettingsSet ${o.bool("startWhenAvailable", true) ? "-StartWhenAvailable " : ""}-MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 4)`,
      `$principal = New-ScheduledTaskPrincipal -UserId ${psq(runAs)} ${runAs.toUpperCase() === "SYSTEM" ? "-LogonType ServiceAccount " : ""}-RunLevel Highest`,
      `Register-ScheduledTask -TaskName ${psq(name)} -Action $action -Trigger $trigger -Settings $settings -Principal $principal`,
    ];
    return out(
      [
        `# ${name}`,
        "",
        h2("schtasks command", "ពាក្យបញ្ជា schtasks"),
        fence(cmd, "bat"),
        "",
        h2("PowerShell", "PowerShell"),
        type === "MONTHLY"
          ? pick([
              "For monthly schedules, use schtasks above or a Task Scheduler XML definition.",
              "សម្រាប់កាលវិភាគប្រចាំខែ ប្រើ schtasks ខាងលើ ឬឯកសារ XML របស់ Task Scheduler។",
            ])
          : fence(ps.join("\n"), "powershell"),
        "",
        h2("Check and remove", "ពិនិត្យ និងលុប"),
        fence(`schtasks /Query /TN "${name}" /V /FO LIST\nschtasks /Run /TN "${name}"\nschtasks /Delete /TN "${name}" /F`, "bat"),
        "",
        pick([
          "Run /Run once by hand to test. SYSTEM tasks run without a desktop; a task as a user needs the right Log on as a batch job policy. Nothing was registered by this tool.",
          "ដំណើរការ /Run ម្តងដោយដៃដើម្បីសាកល្បង។ task SYSTEM ដំណើរការដោយគ្មាន desktop៖ task ជាអ្នកប្រើត្រូវការគោលនយោបាយ Log on as a batch job ត្រឹមត្រូវ។ ឧបករណ៍នេះមិនបានចុះឈ្មោះអ្វីទេ។",
        ]),
      ].join("\n"),
      "task.md",
      { task: name },
      "text/markdown",
    );
  },
});

const apiRequest = scriptTool({
  kh: "ឧបករណ៍បង្កើតសំណើ API តាមកាលវិភាគ",
  ov: [
    "Generates a script that calls an HTTP API on a schedule with a timeout, retries, an expected status check and the token read from a protected file.",
    "បង្កើតស្គ្រីបដែលហៅ HTTP API តាមកាលវិភាគ ជាមួយ timeout ការព្យាយាមឡើងវិញ ការត្រួតពិនិត្យ status ដែលរំពឹង និង token អានពីឯកសារដែលការពារ។",
  ],
  use: [
    "Use it to trigger a webhook endpoint, a report build or a cleanup API from cron.",
    "ប្រើដើម្បីបង្កើត endpoint webhook ការបង្កើតរបាយការណ៍ ឬ API សម្អាតពី cron។",
  ],
  limit: [
    "Text only: no request is sent. The token is never placed in the script or the process list (it is passed to curl through a config on standard input). A URL that carries a secret in its query string is not recommended and is masked in this preview. Checked with bash -n; PowerShell not parsed here.",
    "អត្ថបទប៉ុណ្ណោះ៖ គ្មានសំណើត្រូវបានផ្ញើទេ។ token មិនត្រូវបានដាក់ក្នុងស្គ្រីប ឬបញ្ជីដំណើរការទេ (វាត្រូវបានបញ្ជូនទៅ curl តាម config លើ standard input)។ URL ដែលមានអាថ៌កំបាំងក្នុង query string មិនត្រូវបានណែនាំ ហើយត្រូវបានបិទបាំងក្នុងការមើលជាមុននេះ។ ពិនិត្យដោយ bash -n៖ PowerShell មិនត្រូវបានវិភាគនៅទីនេះ។",
  ],
  defaultJob: "scheduled-api-call",
  sensitive: true,
  options: [
    txt("url", "https://api.example.com/v1/jobs/run", ["The https:// URL to call.", "URL https:// ដែលត្រូវហៅ។"]),
    selD("method", ["GET", "POST", "PUT", "PATCH", "DELETE"], "POST", ["HTTP method.", "វិធីសាស្ត្រ HTTP។"]),
    txt("body", "", [
      "JSON body for POST, PUT and PATCH, as one line (optional).",
      "ខ្លឹមសារ JSON សម្រាប់ POST, PUT និង PATCH ជាមួយបន្ទាត់ (ស្រេចចិត្ត)។",
    ]),
    txt("tokenVar", "API_TOKEN", [
      "Name of the variable that holds the bearer token (empty for none). The token itself is never typed here.",
      "ឈ្មោះអថេរដែលផ្ទុក bearer token (ទទេបើគ្មាន)។ token ខ្លួនឯងមិនត្រូវបានវាយនៅទីនេះទេ។",
    ]),
    num("expectStatus", 200, ["HTTP status that means success.", "HTTP status ដែលមានន័យថាជោគជ័យ។"], 100, 599),
    num("timeoutSec", 30, ["Request timeout in seconds.", "timeout សំណើជាវិនាទី។"], 1, 600),
    num("retries", 2, ["Extra attempts on a transient error.", "ការព្យាយាមបន្ថែមពេលមានកំហុសបណ្តោះអាសន្ន។"], 0, 10),
  ],
  samples: [
    {},
    {
      jobName: "trigger-report",
      schedule: "0 7 * * MON-FRI",
      url: "https://api.example.com/v1/reports?format=pdf",
      method: "GET",
      tokenVar: "",
      expectStatus: 202,
    },
  ],
  related: ["scheduled-webhook-generator", "scheduled-http-health-check-generator", "cron-job-retry-generator"],
  refs: ["man-crontab-5"],
  notes: [
    [
      "A URL query string can leak into logs and proxies: prefer a header token.",
      "query string របស់ URL អាចលេចចូលក្នុងកំណត់ហេតុ និង proxy៖ ចូលចិត្ត token ក្នុង header។",
    ],
  ],
  bash: (o, c) => {
    const u = httpUrl(o.str("url", "") ?? "", "url", true);
    const method = o.choice("method", ["GET", "POST", "PUT", "PATCH", "DELETE"] as const, "POST");
    const body = oneLine(o.str("body", "") ?? "", "body", 4000);
    const tv = (o.str("tokenVar", "") ?? "").trim();
    const l: string[] = [];
    if (tv) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(tv)) invalid("tokenVar must be a variable name such as API_TOKEN");
      l.push(...secretLines(c.job, [tv]));
    }
    l.push(`URL=${shq(u.href)}`, `# ${maskUrl(u)}`, 'out="$(mktemp)"', "trap 'rm -f \"$out\"' EXIT");
    const hdr = tv ? `printf 'header = "Authorization: Bearer %s"\\n' "$${tv}" | ` : "";
    const args = [
      `curl --silent --show-error --max-time ${o.int("timeoutSec", 30, 1, 600)} --retry ${o.int("retries", 2, 0, 10)} --retry-delay 5`,
      `--request ${method}`,
      '--output "$out" --write-out "%{http_code}"',
    ];
    if (tv) args.push("--config -");
    if (body && method !== "GET" && method !== "DELETE") {
      l.push(`BODY=${shq(body)}`);
      args.push("--header 'Content-Type: application/json' --data-binary \"$BODY\"");
    }
    args.push('"$URL"');
    l.push(
      `status="$(${hdr}${args.join(" ")})"`,
      `if [ "$status" != "${o.int("expectStatus", 200, 100, 599)}" ]; then`,
      '  log "unexpected HTTP status $status"',
      '  head -c 500 "$out" >&2 || true',
      "  exit 1",
      "fi",
      'log "HTTP $status ok"',
    );
    return l;
  },
  ps: (o) => {
    const u = httpUrl(o.str("url", "") ?? "", "url", true);
    const method = o.choice("method", ["GET", "POST", "PUT", "PATCH", "DELETE"] as const, "POST");
    const tv = (o.str("tokenVar", "") ?? "").trim();
    const body = oneLine(o.str("body", "") ?? "", "body", 4000);
    const l = [`$Uri = ${psq(u.href)}`, "$Headers = @{}"];
    if (tv) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(tv)) invalid("tokenVar must be a variable name such as API_TOKEN");
      l.push(
        `$Token = [Environment]::GetEnvironmentVariable('${tv}', 'Machine')`,
        `if (-not $Token) { throw '${tv} is not set as a machine environment variable' }`,
        "$Headers['Authorization'] = \"Bearer $Token\"",
      );
    }
    const params = [`-Uri $Uri -Method ${method} -Headers $Headers -TimeoutSec ${o.int("timeoutSec", 30, 1, 600)} -UseBasicParsing`];
    if (body && method !== "GET" && method !== "DELETE") params.push(`-ContentType 'application/json' -Body ${psq(body)}`);
    l.push(
      `$r = Invoke-WebRequest ${params.join(" ")}`,
      `if ($r.StatusCode -ne ${o.int("expectStatus", 200, 100, 599)}) { throw ("unexpected HTTP status {0}" -f $r.StatusCode) }`,
      'Write-Log ("HTTP {0} ok" -f $r.StatusCode)',
    );
    return l;
  },
});

const httpHealth = scriptTool({
  kh: "ឧបករណ៍បង្កើតការត្រួតពិនិត្យសុខភាព HTTP តាមកាលវិភាគ",
  ov: [
    "Generates a script that requests one URL, checks the status code, an optional text in the body and the response time, and exits non-zero when any check fails.",
    "បង្កើតស្គ្រីបដែលស្នើ URL មួយ ពិនិត្យ status code អត្ថបទស្រេចចិត្តក្នុងខ្លឹមសារ និងពេលឆ្លើយតប ហើយចេញដោយមិនសូន្យពេលការត្រួតពិនិត្យណាមួយបរាជ័យ។",
  ],
  use: [
    "Use it for a simple application health probe when you have no monitoring system.",
    "ប្រើសម្រាប់ការស៊ើបអង្កេតសុខភាពកម្មវិធីសាមញ្ញ ពេលអ្នកគ្មានប្រព័ន្ធតាមដាន។",
  ],
  limit: [
    "Text only. One check from the machine that runs cron does not prove the site is reachable for everyone. Use an external monitor for that. Checked with bash -n; PowerShell not parsed here.",
    "អត្ថបទប៉ុណ្ណោះ។ ការត្រួតពិនិត្យមួយពីម៉ាស៊ីនដែលដំណើរការ cron មិនបញ្ជាក់ថាគេហទំព័រអាចចូលដំណើរការបានសម្រាប់មនុស្សគ្រប់គ្នាទេ។ ប្រើ monitor ខាងក្រៅសម្រាប់នោះ។ ពិនិត្យដោយ bash -n៖ PowerShell មិនត្រូវបានវិភាគនៅទីនេះ។",
  ],
  defaultJob: "http-health",
  options: [
    txt("url", "https://example.com/health", ["URL to check (http or https).", "URL ដែលត្រូវត្រួតពិនិត្យ (http ឬ https)។"]),
    num("expectStatus", 200, ["Expected HTTP status.", "HTTP status ដែលរំពឹង។"], 100, 599),
    txt("contains", "", ["Text that must appear in the body (optional, plain text).", "អត្ថបទដែលត្រូវតែលេចក្នុងខ្លឹមសារ (ស្រេចចិត្ត អត្ថបទធម្មតា)។"]),
    num("maxSeconds", 5, ["Slowest acceptable response time in seconds.", "ពេលឆ្លើយតបយឺតបំផុតដែលអាចទទួលយកបានជាវិនាទី។"], 1, 300),
  ],
  samples: [
    {},
    {
      jobName: "api-health",
      schedule: "*/5 * * * *",
      url: "https://api.example.com/status",
      expectStatus: 200,
      contains: '"ok":true',
      maxSeconds: 2,
    },
  ],
  related: [
    "scheduled-website-availability-check-generator",
    "cron-health-check-configuration-generator",
    "scheduled-service-health-check-generator",
  ],
  refs: ["man-crontab-5"],
  bash: (o) => {
    const u = httpUrl(o.str("url", "") ?? "", "url");
    const need = oneLine(o.str("contains", "") ?? "", "contains", 200);
    const l = [
      `URL=${shq(u.href)}`,
      'out="$(mktemp)"',
      "trap 'rm -f \"$out\"' EXIT",
      `result="$(curl --silent --show-error --location --max-time ${o.int("maxSeconds", 5, 1, 300) + 5} --output "$out" --write-out '%{http_code} %{time_total}' "$URL")"`,
      'status="${result% *}"',
      'seconds="${result#* }"',
      `[ "$status" = "${o.int("expectStatus", 200, 100, 599)}" ] || { log "status $status, expected ${o.int("expectStatus", 200, 100, 599)}"; exit 1; }`,
    ];
    if (need) l.push(`grep -qF -- ${shq(need)} "$out" || { log "expected text not found"; exit 1; }`);
    l.push(
      `awk -v t="$seconds" -v m=${o.int("maxSeconds", 5, 1, 300)} 'BEGIN { exit (t > m) }' || { log "too slow: $seconds s"; exit 1; }`,
      'log "healthy: status $status in $seconds s"',
    );
    return l;
  },
  ps: (o) => {
    const u = httpUrl(o.str("url", "") ?? "", "url");
    const need = oneLine(o.str("contains", "") ?? "", "contains", 200);
    const l = [
      `$sw = [Diagnostics.Stopwatch]::StartNew()`,
      `$r = Invoke-WebRequest -Uri ${psq(u.href)} -UseBasicParsing -TimeoutSec ${o.int("maxSeconds", 5, 1, 300) + 5}`,
      "$sw.Stop()",
      `if ($r.StatusCode -ne ${o.int("expectStatus", 200, 100, 599)}) { throw ("status {0}" -f $r.StatusCode) }`,
    ];
    if (need) l.push(`if (-not $r.Content.Contains(${psq(need)})) { throw 'expected text not found' }`);
    l.push(
      `if ($sw.Elapsed.TotalSeconds -gt ${o.int("maxSeconds", 5, 1, 300)}) { throw ('too slow: {0:N2} s' -f $sw.Elapsed.TotalSeconds) }`,
      "Write-Log ('healthy in {0:N2} s' -f $sw.Elapsed.TotalSeconds)",
    );
    return l;
  },
});

const website = scriptTool({
  kh: "ឧបករណ៍បង្កើតការត្រួតពិនិត្យភាពអាចចូលបាននៃគេហទំព័រតាមកាលវិភាគ",
  ov: [
    "Generates a script that checks a list of websites (status below 400 and a response-time limit) and prints a summary with the failing sites.",
    "បង្កើតស្គ្រីបដែលត្រួតពិនិត្យបញ្ជីគេហទំព័រ (status ក្រោម 400 និងដែនកំណត់ពេលឆ្លើយតប) ហើយបោះពុម្ពសេចក្តីសង្ខេបជាមួយគេហទំព័រដែលបរាជ័យ។",
  ],
  use: ["Use it to watch several sites from one cron job.", "ប្រើដើម្បីតាមដានគេហទំព័រច្រើនពីការងារ cron មួយ។"],
  limit: [
    "Text only. At most 50 sites. It checks from one machine; a single failed request can be a network glitch, so alert only after repeated failures. Checked with bash -n; PowerShell not parsed here.",
    "អត្ថបទប៉ុណ្ណោះ។ យ៉ាងច្រើន 50 គេហទំព័រ។ វាត្រួតពិនិត្យពីម៉ាស៊ីនតែមួយ៖ សំណើបរាជ័យមួយអាចជាបញ្ហាបណ្តាញ ដូច្នេះជូនដំណឹងតែក្រោយបរាជ័យម្តងហើយម្តងទៀត។ ពិនិត្យដោយ bash -n៖ PowerShell មិនត្រូវបានវិភាគនៅទីនេះ។",
  ],
  defaultJob: "website-availability",
  options: [
    opt("sites", "textarea", ["One URL per line (http or https).", "URL មួយក្នុងមួយបន្ទាត់ (http ឬ https)។"], {
      default: "https://example.com\nhttps://www.example.org/login",
    }),
    num("maxSeconds", 10, ["Slowest acceptable response time in seconds.", "ពេលឆ្លើយតបយឺតបំផុតដែលអាចទទួលយកបានជាវិនាទី។"], 1, 300),
  ],
  samples: [
    {},
    {
      jobName: "shop-sites",
      schedule: "*/10 * * * *",
      sites: "https://shop.example.com\nhttps://shop.example.com/cart\nhttp://status.example.com",
      maxSeconds: 4,
    },
  ],
  related: [
    "scheduled-http-health-check-generator",
    "cron-health-check-configuration-generator",
    "scheduled-ssl-certificate-expiry-check-generator",
  ],
  refs: ["man-crontab-5"],
  bash: (o) => {
    const urls = lines(o.str("sites", "") ?? "", 50).map((s) => httpUrl(s.trim(), "site").href);
    const m = o.int("maxSeconds", 10, 1, 300);
    return [
      "SITES=(",
      ...urls.map((u) => `  ${shq(u)}`),
      ")",
      "failed=0",
      'for site in "${SITES[@]}"; do',
      `  result="$(curl --silent --output /dev/null --location --max-time ${m + 5} --write-out '%{http_code} %{time_total}' "$site" || true)"`,
      '  status="${result% *}"; seconds="${result#* }"',
      `  if [ -z "$status" ] || [ "$status" -ge 400 ] || [ "$status" -eq 0 ] || ! awk -v t="$seconds" 'BEGIN { exit (t > ${m}) }'; then`,
      '    log "DOWN or slow: $site (status ${status:-none}, ${seconds:-?} s)"',
      "    failed=$((failed + 1))",
      "  else",
      '    log "ok: $site ($status, $seconds s)"',
      "  fi",
      "done",
      'log "$failed of ${#SITES[@]} sites failed"',
      '[ "$failed" -eq 0 ]',
    ];
  },
  ps: (o) => {
    const urls = lines(o.str("sites", "") ?? "", 50).map((s) => httpUrl(s.trim(), "site").href);
    const m = o.int("maxSeconds", 10, 1, 300);
    return [
      `$Sites = @(${urls.map(psq).join(", ")})`,
      "$failed = 0",
      "foreach ($site in $Sites) {",
      "  try {",
      "    $sw = [Diagnostics.Stopwatch]::StartNew()",
      `    $r = Invoke-WebRequest -Uri $site -UseBasicParsing -TimeoutSec ${m + 5}`,
      "    $sw.Stop()",
      `    if ($r.StatusCode -ge 400 -or $sw.Elapsed.TotalSeconds -gt ${m}) { throw 'slow or error status' }`,
      '    Write-Log ("ok: {0}" -f $site)',
      '  } catch { Write-Log ("DOWN or slow: {0}" -f $site); $failed++ }',
      "}",
      'if ($failed -gt 0) { throw ("{0} sites failed" -f $failed) }',
    ];
  },
});

const download = scriptTool({
  kh: "ឧបករណ៍បង្កើតការទាញយកឯកសារតាមកាលវិភាគ",
  ov: [
    "Generates a script that downloads a file with curl, limits its size, verifies a SHA-256 checksum when given and moves it into place only if everything succeeded.",
    "បង្កើតស្គ្រីបដែលទាញយកឯកសារដោយ curl កំណត់ទំហំ ផ្ទៀងផ្ទាត់ checksum SHA-256 ពេលផ្តល់ឲ្យ ហើយផ្លាស់ទីវាចូលកន្លែងលុះត្រាតែអ្វីៗទាំងអស់ជោគជ័យ។",
  ],
  use: ["Use it to fetch a feed, a database file or a list on a schedule.", "ប្រើដើម្បីទាញយក feed ឯកសារមូលដ្ឋានទិន្នន័យ ឬបញ្ជីតាមកាលវិភាគ។"],
  limit: [
    "Text only: nothing is downloaded. The new file replaces the old one atomically (mv within one file system). Without a checksum a compromised server can serve anything: pin a checksum for important files. Checked with bash -n; PowerShell not parsed here.",
    "អត្ថបទប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានទាញយកទេ។ ឯកសារថ្មីជំនួសចាស់ដោយអាតូមិក (mv ក្នុងប្រព័ន្ធឯកសារតែមួយ)។ បើគ្មាន checksum ម៉ាស៊ីនបម្រើដែលត្រូវបានលួចចូលអាចផ្តល់អ្វីក៏បាន៖ ជួសជុល checksum សម្រាប់ឯកសារសំខាន់។ ពិនិត្យដោយ bash -n៖ PowerShell មិនត្រូវបានវិភាគនៅទីនេះ។",
  ],
  defaultJob: "scheduled-download",
  options: [
    txt("url", "https://example.com/data/latest.csv", ["https:// URL of the file.", "URL https:// នៃឯកសារ។"]),
    txt("destination", "/var/data/latest.csv", ["Absolute path of the final file.", "ផ្លូវដាច់ខាតនៃឯកសារចុងក្រោយ។"]),
    txt("sha256", "", ["Expected SHA-256 (64 hex characters, optional).", "SHA-256 ដែលរំពឹង (64 តួ hex ស្រេចចិត្ត)។"]),
    num("maxMegabytes", 200, ["Largest accepted download in MB.", "ការទាញយកធំបំផុតដែលទទួលយកជា MB។"], 1, 10240),
  ],
  samples: [
    {},
    {
      jobName: "geoip-update",
      schedule: "17 4 * * 3",
      url: "https://downloads.example.com/geoip.mmdb",
      destination: "/var/lib/geoip/geoip.mmdb",
      sha256: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      maxMegabytes: 100,
    },
  ],
  related: ["scheduled-file-upload-generator", "scheduled-file-synchronization-generator", "cron-job-retry-generator"],
  refs: ["man-crontab-5"],
  bash: (o) => {
    const u = httpUrl(o.str("url", "") ?? "", "url", true);
    const dest = safePath(o.str("destination", "") ?? "", "destination");
    const sum = (o.str("sha256", "") ?? "").trim().toLowerCase();
    if (sum && !/^[0-9a-f]{64}$/.test(sum)) invalid("sha256 must be 64 hexadecimal characters");
    const l = [
      `URL=${shq(u.href)}`,
      `DEST=${shq(dest)}`,
      'TMP="$DEST.partial.$$"',
      "trap 'rm -f \"$TMP\"' EXIT",
      `curl --fail --silent --show-error --location --max-time 600 --max-filesize ${o.int("maxMegabytes", 200, 1, 10240) * 1024 * 1024} --output "$TMP" "$URL"`,
      '[ -s "$TMP" ] || { log "downloaded file is empty"; exit 1; }',
    ];
    if (sum) l.push(`echo ${shq(`${sum}  `)}"$TMP" | sha256sum --check --status || { log "checksum mismatch"; exit 1; }`);
    l.push('mv -f -- "$TMP" "$DEST"', 'log "updated $DEST"');
    return l;
  },
  ps: (o) => {
    const u = httpUrl(o.str("url", "") ?? "", "url", true);
    const dest = oneLine(o.str("destination", "") ?? "", "destination", 260);
    const sum = (o.str("sha256", "") ?? "").trim().toLowerCase();
    if (sum && !/^[0-9a-f]{64}$/.test(sum)) invalid("sha256 must be 64 hexadecimal characters");
    const l = [`$Tmp = ${psq(`${dest}.partial`)}`, `Invoke-WebRequest -Uri ${psq(u.href)} -OutFile $Tmp -UseBasicParsing -TimeoutSec 600`];
    if (sum)
      l.push(`if ((Get-FileHash -Algorithm SHA256 $Tmp).Hash.ToLower() -ne '${sum}') { Remove-Item $Tmp; throw 'checksum mismatch' }`);
    l.push(`Move-Item -Force $Tmp ${psq(dest)}`);
    return l;
  },
});

export const automationTools: Record<string, CronTool> = {
  "scheduled-shell-script-generator": shellScript,
  "scheduled-bash-script-generator": bashScript,
  "scheduled-python-script-generator": pythonScript,
  "scheduled-powershell-script-generator": powershellScript,
  "windows-task-scheduler-configuration-generator": windowsTask,
  "scheduled-api-request-generator": apiRequest,
  "scheduled-http-health-check-generator": httpHealth,
  "scheduled-website-availability-check-generator": website,
  "scheduled-file-download-generator": download,
  ...automationMore,
  ...automationOps,
};
