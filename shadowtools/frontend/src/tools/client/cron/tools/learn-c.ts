/* Reference pages, part 3: Windows Task Scheduler, logging, locking, retry, misfire, the "vs" comparisons and best practices. */
import { sec, type RefDef } from "../core/c-learn";

const LIM_GEN: [string, string] = [
  "General engineering guidance with commands that were written from the cited manuals; test on a non-production host first. Product behaviour changes between versions.",
  "ការណែនាំវិស្វកម្មទូទៅជាមួយពាក្យបញ្ជាដែលសរសេរពីសៀវភៅណែនាំដែលបានដកស្រង់៖ សាកល្បងលើ host មិនមែន production ជាមុន។ ឥរិយាបថផលិតផលផ្លាស់ប្តូរតាមកំណែ។",
];
const LIM_VS: [string, string] = [
  "A comparison of typical defaults, not a ranking. The right choice depends on the platform, the team and the failure behaviour you need. Check the cited manuals for your versions.",
  "ការប្រៀបធៀបលំនាំដើមទូទៅ មិនមែនការដាក់ចំណាត់ថ្នាក់ទេ។ ជម្រើសត្រឹមត្រូវពឹងលើវេទិកា ក្រុម និងឥរិយាបថបរាជ័យដែលអ្នកត្រូវការ។ ពិនិត្យសៀវភៅណែនាំដែលបានដកស្រង់សម្រាប់កំណែរបស់អ្នក។",
];
const VER_GEN: [string, string] = ["cited manuals as of December 2026", "សៀវភៅណែនាំដែលបានដកស្រង់ គិតត្រឹមខែធ្នូ ២០២៦"];

export const REFS_C: Record<string, RefDef> = {
  "windows-task-scheduler-reference": {
    en: "Windows Task Scheduler Reference",
    kh: "ឯកសារយោង Windows Task Scheduler",
    ov: [
      "Task Scheduler is the Windows equivalent of cron. Tasks have triggers, actions, conditions and settings, and are created in a GUI, with schtasks.exe or with PowerShell.",
      "Task Scheduler គឺជាសមមូលរបស់ cron លើ Windows។ Task មាន trigger, action, condition និងការកំណត់ ហើយត្រូវបានបង្កើតក្នុង GUI ដោយ schtasks.exe ឬដោយ PowerShell។",
    ],
    use: ["Read it before translating a cron schedule to Windows.", "អានមុនបកប្រែកាលវិភាគ cron ទៅ Windows។"],
    limit: [
      "Windows 10/11 and Windows Server 2019+. There is no cron syntax: only simple recurrences map directly, and cron lists, steps and day-of-month/day-of-week combinations need several triggers.",
      "Windows 10/11 និង Windows Server 2019+។ គ្មានវាក្យសម្ព័ន្ធ cron ទេ៖ មានតែការកើតឡើងម្តងទៀតសាមញ្ញប៉ុណ្ណោះដែលផ្គូផ្គងដោយផ្ទាល់ ហើយបញ្ជី ជំហាន និងការផ្សំថ្ងៃនៃខែ/ថ្ងៃនៃសប្តាហ៍ត្រូវការ trigger ច្រើន។",
    ],
    ver: ["Microsoft Learn: schtasks and ScheduledTasks module, December 2026", "Microsoft Learn៖ schtasks និងម៉ូឌុល ScheduledTasks ខែធ្នូ ២០២៦"],
    secs: [
      sec(
        "schtasks",
        "schtasks",
        'schtasks /Create /SC DAILY /ST 02:30 /TN "Backup" /TR "C:\\scripts\\backup.cmd" /RU SYSTEM. Schedule types: MINUTE (/MO n), HOURLY, DAILY, WEEKLY (/D MON,TUE), MONTHLY (/D 1 or /MO LASTDAY), ONCE, ONSTART, ONLOGON, ONIDLE.',
        'schtasks /Create /SC DAILY /ST 02:30 /TN "Backup" /TR "C:\\scripts\\backup.cmd" /RU SYSTEM។ ប្រភេទកាលវិភាគ៖ MINUTE (/MO n), HOURLY, DAILY, WEEKLY (/D MON,TUE), MONTHLY (/D 1 ឬ /MO LASTDAY), ONCE, ONSTART, ONLOGON, ONIDLE។',
      ),
      sec(
        "PowerShell",
        "PowerShell",
        "New-ScheduledTaskAction, New-ScheduledTaskTrigger (-Daily -At 02:30), New-ScheduledTaskSettingsSet and Register-ScheduledTask. Settings that matter: -StartWhenAvailable (run a missed start), -MultipleInstances (IgnoreNew, Parallel, Queue, StopExisting) and -ExecutionTimeLimit (the default is 3 days).",
        "New-ScheduledTaskAction, New-ScheduledTaskTrigger (-Daily -At 02:30), New-ScheduledTaskSettingsSet និង Register-ScheduledTask។ ការកំណត់សំខាន់៖ -StartWhenAvailable (ដំណើរការការចាប់ផ្តើមដែលខកខាន) -MultipleInstances (IgnoreNew, Parallel, Queue, StopExisting) និង -ExecutionTimeLimit (លំនាំដើម 3 ថ្ងៃ)។",
      ),
      sec(
        "Accounts and logs",
        "គណនី និងកំណត់ហេតុ",
        "Run as SYSTEM or a service account for unattended jobs; the option Run whether user is logged on or not needs a stored password. History is in Event Viewer under Microsoft-Windows-TaskScheduler/Operational once enabled; the Last Run Result column shows the exit code (0x0 is success).",
        "ដំណើរការជា SYSTEM ឬគណនីសេវាសម្រាប់ការងារគ្មានអ្នកមើល៖ ជម្រើស Run whether user is logged on or not ត្រូវការពាក្យសម្ងាត់ដែលបានរក្សា។ ប្រវត្តិនៅក្នុង Event Viewer ក្រោម Microsoft-Windows-TaskScheduler/Operational ពេលបានបើក៖ ជួរ Last Run Result បង្ហាញ exit code (0x0 គឺជោគជ័យ)។",
      ),
    ],
    ex: {
      code: "$a = New-ScheduledTaskAction -Execute 'pwsh.exe' -Argument '-File C:\\scripts\\backup.ps1'\n$t = New-ScheduledTaskTrigger -Daily -At 2:30am\n$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew\nRegister-ScheduledTask -TaskName Backup -Action $a -Trigger $t -Settings $s",
      note: [
        "Daily at 02:30, makes up a missed run and never starts a second copy.",
        "ប្រចាំថ្ងៃម៉ោង 02:30 បំពេញការដំណើរការដែលខកខាន ហើយមិនចាប់ផ្តើមច្បាប់ចម្លងទីពីរឡើយ។",
      ],
    },
    refs: ["windows-task-scheduler", "schtasks"],
    related: ["cron-vs-windows-task-scheduler", "windows-task-scheduler-configuration-generator", "cron-reference"],
    kw: "StartWhenAvailable",
    check: () => "02:30".split(":").length === 2,
  },
  "cron-job-logging-reference": {
    en: "Cron Job Logging Reference",
    kh: "ឯកសារយោងការកត់ត្រាការងារ Cron",
    ov: [
      "Cron logs only that a job started. What the job prints, and whether it worked, is your responsibility: redirect output, record the exit code and rotate the files.",
      "Cron កត់ត្រាតែថាការងារបានចាប់ផ្តើម។ អ្វីដែលការងារបោះពុម្ព និងថាវាដំណើរការឬអត់ជាទំនួលខុសត្រូវរបស់អ្នក៖ redirect លទ្ធផល កត់ត្រា exit code និង rotate ឯកសារ។",
    ],
    use: ["Read it to make cron jobs observable.", "អានដើម្បីធ្វើឲ្យការងារ cron អាចសង្កេតបាន។"],
    limit: LIM_GEN,
    ver: VER_GEN,
    secs: [
      sec(
        "What cron logs itself",
        "អ្វីដែល cron កត់ត្រាដោយខ្លួនឯង",
        "A line per start in syslog or the journal: CRON[1234]: (user) CMD (command). No output, no exit status, unless the daemon runs with extra logging. Output not redirected is mailed (MAILTO) or lost.",
        "មួយបន្ទាត់ក្នុងមួយការចាប់ផ្តើមក្នុង syslog ឬ journal៖ CRON[1234]: (user) CMD (command)។ គ្មានលទ្ធផល គ្មាន exit status លុះត្រាតែ daemon ដំណើរការជាមួយការកត់ត្រាបន្ថែម។ លទ្ធផលដែលមិនបាន redirect ត្រូវផ្ញើសំបុត្រ (MAILTO) ឬបាត់។",
      ),
      sec(
        "Redirecting",
        "ការ redirect",
        ">> file 2>&1 appends both streams to one file. For syslog use | logger -t jobname. Log a start line and an end line with the exit code so duration and failures can be calculated.",
        ">> file 2>&1 បន្ថែមទាំងពីរ stream ទៅឯកសារមួយ។ សម្រាប់ syslog ប្រើ | logger -t jobname។ កត់ត្រាបន្ទាត់ចាប់ផ្តើម និងបន្ទាត់បញ្ចប់ជាមួយ exit code ដើម្បីអាចគណនារយៈពេល និងបរាជ័យ។",
      ),
      sec(
        "Rotation and retention",
        "ការ rotate និងការរក្សា",
        "Use logrotate with daily or size rules, compress and a fixed rotate count; an unrotated job log eventually fills the disk, which then makes every other job fail.",
        "ប្រើ logrotate ជាមួយច្បាប់ប្រចាំថ្ងៃ ឬតាមទំហំ compress និងចំនួន rotate ថេរ៖ កំណត់ហេតុការងារដែលមិន rotate នៅទីបំផុតបំពេញថាស ដែលធ្វើឲ្យការងារផ្សេងទាំងអស់បរាជ័យ។",
      ),
    ],
    ex: {
      code: "*/10 * * * * /opt/app/sync.sh >> /var/log/sync.log 2>&1\n*/10 * * * * /opt/app/sync.sh 2>&1 | logger -t sync",
      note: [
        "The first keeps a file, the second sends the output to syslog with the tag sync.",
        "ទីមួយរក្សាឯកសារ ទីពីរផ្ញើលទ្ធផលទៅ syslog ជាមួយស្លាក sync។",
      ],
    },
    refs: ["man-crontab-5", "man-cron-8", "systemd-service"],
    related: ["cron-job-locking-reference", "cron-log-rotation-generator", "cron-log-redirection-generator"],
    kw: "logrotate",
    check: () => ">> /var/log/sync.log 2>&1".includes("2>&1"),
  },
  "cron-job-locking-reference": {
    en: "Cron Job Locking Reference",
    kh: "ឯកសារយោងការចាក់សោការងារ Cron",
    ov: [
      "A lock makes sure only one copy of a job runs at a time, so a slow run cannot be overlapped by the next one.",
      "សោធានាថាមានច្បាប់ចម្លងតែមួយរបស់ការងារដំណើរការក្នុងមួយពេល ដូច្នេះការដំណើរការយឺតមិនត្រូវបានជាន់ដោយការបន្ទាប់។",
    ],
    use: ["Read it before a job that can take longer than its interval.", "អានមុនការងារដែលអាចយូរជាងចន្លោះរបស់វា។"],
    limit: LIM_GEN,
    ver: VER_GEN,
    secs: [
      sec(
        "flock",
        "flock",
        "flock -n /run/lock/job.lock command takes an exclusive advisory lock and exits at once if another process holds it. The kernel releases the lock when the process dies, so a crash cannot leave a stale lock. Use a path that all copies share and that is on a local file system.",
        "flock -n /run/lock/job.lock command យកសោ advisory ផ្តាច់មុខ ហើយចេញភ្លាមបើដំណើរការផ្សេងកាន់វា។ kernel ដោះសោពេលដំណើរការស្លាប់ ដូច្នេះការគាំងមិនអាចទុកសោចាស់ទេ។ ប្រើផ្លូវដែលច្បាប់ចម្លងទាំងអស់ចែករំលែក ហើយនៅលើប្រព័ន្ធឯកសារមូលដ្ឋាន។",
      ),
      sec(
        "PID files and mkdir",
        "ឯកសារ PID និង mkdir",
        "A PID file or mkdir lock can be left behind after a crash, so check that the recorded PID is alive. They are simpler to port but easier to get wrong than flock.",
        "ឯកសារ PID ឬសោ mkdir អាចត្រូវបានទុកក្រោយការគាំង ដូច្នេះត្រូវពិនិត្យថា PID ដែលបានកត់ត្រានៅរស់។ ពួកវាងាយចល័តជាង ប៉ុន្តែងាយខុសជាង flock។",
      ),
      sec(
        "Several machines",
        "ម៉ាស៊ីនច្រើន",
        "flock does not work across hosts. Use a database advisory lock, a Redis SET NX PX with an expiry, ShedLock, etcd/Consul leases or a single scheduler (Kubernetes concurrencyPolicy: Forbid). Always give a distributed lock an expiry.",
        "flock មិនដំណើរការឆ្លងម៉ាស៊ីនទេ។ ប្រើសោ advisory របស់មូលដ្ឋានទិន្នន័យ Redis SET NX PX ដែលមានពេលផុតកំណត់ ShedLock lease របស់ etcd/Consul ឬ scheduler តែមួយ (Kubernetes concurrencyPolicy: Forbid)។ ផ្តល់សោចែកចាយនូវពេលផុតកំណត់ជានិច្ច។",
      ),
    ],
    ex: {
      code: "*/5 * * * * flock -n /run/lock/sync.lock /opt/app/sync.sh >> /var/log/sync.log 2>&1",
      note: [
        "If the previous run is still going, flock exits with status 1 and the new run is skipped.",
        "បើការដំណើរការមុនកំពុងដំណើរការ flock ចេញជាមួយ status 1 ហើយការដំណើរការថ្មីត្រូវបានរំលង។",
      ],
    },
    refs: ["flock", "k8s-cronjob"],
    related: ["cron-flock-command-generator", "cron-job-lock-generator", "cron-job-lock-error-analyzer"],
    kw: "flock",
    check: () => "flock -n".startsWith("flock"),
  },
  "cron-job-retry-reference": {
    en: "Cron Job Retry Reference",
    kh: "ឯកសារយោងការព្យាយាមឡើងវិញរបស់ការងារ Cron",
    ov: [
      "Cron never retries a failed job. Retrying is added in the script, in systemd, in the orchestrator or in the cloud scheduler.",
      "Cron មិនព្យាយាមការងារដែលបរាជ័យឡើងវិញទេ។ ការព្យាយាមឡើងវិញត្រូវបានបន្ថែមក្នុងស្គ្រីប ក្នុង systemd ក្នុង orchestrator ឬក្នុង cloud scheduler។",
    ],
    use: ["Read it to retry safely without hammering a failing service.", "អានដើម្បីព្យាយាមឡើងវិញដោយសុវត្ថិភាពដោយមិនវាយប្រហារសេវាដែលបរាជ័យ។"],
    limit: LIM_GEN,
    ver: VER_GEN,
    secs: [
      sec(
        "When to retry",
        "ពេលណាត្រូវព្យាយាមឡើងវិញ",
        "Retry transient failures (timeouts, 502/503/429, connection refused) and not permanent ones (bad credentials, a missing file, exit 2 for misuse). Retry only when the operation is idempotent.",
        "ព្យាយាមឡើងវិញចំពោះបរាជ័យបណ្តោះអាសន្ន (timeout, 502/503/429, connection refused) មិនមែនបរាជ័យអចិន្ត្រៃយ៍ទេ (ព័ត៌មានសម្គាល់ខុស ឯកសារបាត់ exit 2 សម្រាប់ការប្រើខុស)។ ព្យាយាមឡើងវិញតែពេលប្រតិបត្តិការ idempotent។",
      ),
      sec(
        "Backoff and jitter",
        "Backoff និង jitter",
        "Wait longer after each failure (1, 2, 4, 8 seconds) up to a maximum, and add random jitter so many clients do not retry together. Always cap the number of attempts and the total time, and keep the total shorter than the schedule interval.",
        "រង់ចាំយូរជាងក្រោយបរាជ័យនីមួយៗ (1, 2, 4, 8 វិនាទី) រហូតដល់អតិបរមា ហើយបន្ថែម jitter ចៃដន្យដើម្បីកុំឲ្យ client ច្រើនព្យាយាមឡើងវិញជាមួយគ្នា។ កំណត់ចំនួនព្យាយាម និងពេលសរុបជានិច្ច ហើយរក្សាពេលសរុបខ្លីជាងចន្លោះកាលវិភាគ។",
      ),
      sec(
        "Built-in retry elsewhere",
        "ការព្យាយាមឡើងវិញដែលភ្ជាប់មកជាមួយនៅកន្លែងផ្សេង",
        "systemd: Restart=on-failure with RestartSec (for services; a oneshot needs Restart=on-failure in newer versions). Kubernetes: backoffLimit on the Job. Cloud Scheduler: a retry configuration. GitHub Actions: no automatic retry.",
        "systemd៖ Restart=on-failure ជាមួយ RestartSec (សម្រាប់សេវា៖ oneshot ត្រូវការ Restart=on-failure ក្នុងកំណែថ្មីៗ)។ Kubernetes៖ backoffLimit លើ Job។ Cloud Scheduler៖ ការកំណត់ retry។ GitHub Actions៖ គ្មានការព្យាយាមឡើងវិញដោយស្វ័យប្រវត្តិ។",
      ),
    ],
    ex: {
      code: "for i in 1 2 3 4; do\n  curl -fsS --max-time 20 https://example.com/job && exit 0\n  sleep $(( (2 ** i) + RANDOM % 3 ))\ndone\nexit 1",
      note: [
        "Four attempts with waits of about 2, 4, 8 and 16 seconds plus up to 2 seconds of jitter.",
        "បួនដងព្យាយាមជាមួយការរង់ចាំប្រហែល 2, 4, 8 និង 16 វិនាទី បូក jitter រហូតដល់ 2 វិនាទី។",
      ],
    },
    refs: ["systemd-service", "k8s-cronjob", "cloud-scheduler"],
    related: ["cron-job-retry-generator", "cron-exponential-backoff-generator", "cron-retry-simulator"],
    kw: "jitter",
    check: () => [1, 2, 3, 4].map((i) => 2 ** i).join() === "2,4,8,16",
  },
  "cron-job-misfire-reference": {
    en: "Cron Job Misfire Reference",
    kh: "ឯកសារយោង Misfire របស់ការងារ Cron",
    ov: [
      "A misfire is a scheduled run that could not start at its time because the machine was off, the scheduler was down or no worker was free.",
      "misfire គឺជាការដំណើរការតាមកាលវិភាគដែលមិនអាចចាប់ផ្តើមតាមពេលរបស់វា ដោយសារម៉ាស៊ីនបិទ scheduler ឈប់ ឬគ្មានកម្មករទំនេរ។",
    ],
    use: ["Read it to decide what should happen to a missed run.", "អានដើម្បីសម្រេចអ្វីដែលគួរកើតឡើងចំពោះការដំណើរការដែលខកខាន។"],
    limit: LIM_GEN,
    ver: VER_GEN,
    secs: [
      sec(
        "Plain cron",
        "cron ធម្មតា",
        "Vixie cron does not catch up: a run missed while the daemon or the machine was down is simply lost (except the small clock-change rule). Use anacron, a systemd timer with Persistent=true, or record the last success and check it.",
        "Vixie cron មិនដេញតាមទេ៖ ការដំណើរការដែលខកខានពេល daemon ឬម៉ាស៊ីនធ្លាក់ត្រូវបាត់ (លើកលែងច្បាប់ផ្លាស់ប្តូរនាឡិកាតូច)។ ប្រើ anacron systemd timer ជាមួយ Persistent=true ឬកត់ត្រាភាពជោគជ័យចុងក្រោយ ហើយពិនិត្យវា។",
      ),
      sec(
        "Schedulers with a policy",
        "Scheduler ដែលមាននយោបាយ",
        "Quartz has misfire instructions (smart policy, fire once now, do nothing) and a misfireThreshold (60 s default). Kubernetes uses startingDeadlineSeconds and skips late runs. Spring has no catch-up: after downtime the next scheduled time is used. Azure timer triggers report IsPastDue.",
        "Quartz មាន misfire instruction (smart policy, fire once now, do nothing) និង misfireThreshold (លំនាំដើម 60 វិនាទី)។ Kubernetes ប្រើ startingDeadlineSeconds ហើយរំលងការដំណើរការយឺត។ Spring គ្មានការដេញតាមទេ៖ ក្រោយពេលឈប់ ពេលកាលវិភាគបន្ទាប់ត្រូវបានប្រើ។ timer trigger របស់ Azure រាយការណ៍ IsPastDue។",
      ),
      sec(
        "Choosing a policy",
        "ការជ្រើសរើសនយោបាយ",
        "Run once now for a job that updates a state (a report, a sync); skip for a job whose old time no longer matters (a cache warm-up); run every missed occurrence only when each one is a separate unit of work, and then count them first.",
        "ដំណើរការម្តងឥឡូវសម្រាប់ការងារដែលធ្វើបច្ចុប្បន្នភាពស្ថានភាព (របាយការណ៍ ការធ្វើសមកាលកម្ម)៖ រំលងសម្រាប់ការងារដែលពេលចាស់លែងសំខាន់ (ការកក់ក្តៅ cache)៖ ដំណើរការរាល់ការកើតឡើងដែលខកខានតែពេលនីមួយៗជាឯកតាការងារដាច់ដោយឡែក ហើយរាប់ពួកវាជាមុន។",
      ),
    ],
    ex: {
      code: '# Quartz\nCronScheduleBuilder.cronSchedule("0 0 2 * * ?").withMisfireHandlingInstructionFireAndProceed()\n# Kubernetes\nstartingDeadlineSeconds: 600',
      note: [
        "Fire once as soon as possible after a miss; or skip a run later than 10 minutes.",
        "បាញ់ម្តងឲ្យឆាប់បំផុតក្រោយខកខាន៖ ឬរំលងការដំណើរការយឺតជាង 10 នាទី។",
      ],
    },
    refs: ["quartz-crontrigger", "k8s-cronjob", "systemd-timer", "anacron"],
    related: ["cron-missed-job-recovery-planner", "cron-misfire-simulator", "anacron-reference"],
    kw: "catch",
    check: () => 60_000 / 1000 === 60,
  },
  "cron-vs-anacron": {
    en: "Cron vs Anacron",
    kh: "Cron ធៀប Anacron",
    ov: [
      "Cron runs jobs at exact times and assumes the machine is always on. Anacron runs jobs at most once per day, week or month and catches up after downtime.",
      "Cron ដំណើរការការងារនៅពេលពិតប្រាកដ ហើយសន្មតថាម៉ាស៊ីនបើកជានិច្ច។ Anacron ដំណើរការការងារយ៉ាងច្រើនម្តងក្នុងមួយថ្ងៃ សប្តាហ៍ ឬខែ ហើយដេញតាមក្រោយពេលឈប់។",
    ],
    use: ["Read it to choose for laptops, desktops and always-on servers.", "អានដើម្បីជ្រើសរើសសម្រាប់កុំព្យូទ័រយួរដៃ កុំព្យូទ័រតុ និងម៉ាស៊ីនបម្រើបើកជានិច្ច។"],
    limit: LIM_VS,
    ver: ["crontab(5), anacron(8), December 2026", "crontab(5), anacron(8) ខែធ្នូ ២០២៦"],
    secs: [
      sec(
        "Short answer",
        "ចម្លើយខ្លី",
        "Use cron when the exact time matters and the machine is on; use anacron when the job only has to happen every N days and the machine may be off. Both can be used together, which is how cron.daily is often wired.",
        "ប្រើ cron ពេលពេលវេលាពិតប្រាកដសំខាន់ ហើយម៉ាស៊ីនបើក៖ ប្រើ anacron ពេលការងារគ្រាន់តែត្រូវកើតឡើងរាល់ N ថ្ងៃ ហើយម៉ាស៊ីនអាចបិទ។ អាចប្រើទាំងពីរជាមួយគ្នា ដែលជារបៀបដែល cron.daily ត្រូវបានភ្ជាប់ជាញឹកញាប់។",
      ),
    ],
    ex: {
      code: "cron:    30 2 * * *        02:30 exactly, lost if the machine is off\nanacron: 1 15 backup cmd   once a day, 15 minutes after anacron starts",
      note: [
        "After a weekend off, anacron runs the backup on Monday morning; cron does not.",
        "ក្រោយបិទចុងសប្តាហ៍ anacron ដំណើរការការបម្រុងទុកព្រឹកថ្ងៃច័ន្ទ៖ cron មិនធ្វើទេ។",
      ],
    },
    table: {
      title: ["Cron compared with Anacron", "Cron ធៀបនឹង Anacron"],
      head: [["Feature", "លក្ខណៈ"], "Cron", "Anacron"],
      rows: [
        [
          ["Granularity", "ភាពល្អិត"],
          ["minute", "នាទី"],
          ["day", "ថ្ងៃ"],
        ],
        [
          ["Time of day", "ម៉ោងក្នុងថ្ងៃ"],
          ["exact", "ពិតប្រាកដ"],
          ["not controllable (delay, hours range)", "មិនអាចគ្រប់គ្រង (delay, ជួរម៉ោង)"],
        ],
        [
          ["Missed runs", "ការដំណើរការដែលខកខាន"],
          ["lost", "បាត់"],
          ["made up", "បំពេញ"],
        ],
        [
          ["Needs daemon", "ត្រូវការ daemon"],
          ["always running", "ដំណើរការជានិច្ច"],
          ["run at boot and daily", "ដំណើរការពេល boot និងប្រចាំថ្ងៃ"],
        ],
        [
          ["Users", "អ្នកប្រើ"],
          ["per user crontab", "crontab តាមអ្នកប្រើ"],
          ["system jobs (root)", "ការងារប្រព័ន្ធ (root)"],
        ],
      ],
    },
    refs: ["man-crontab-5", "anacron"],
    related: ["anacron-reference", "cron-vs-systemd-timer", "cron-job-misfire-reference"],
    kw: "anacron",
    check: () => true,
  },
  "cron-vs-systemd-timer": {
    en: "Cron vs Systemd Timer",
    kh: "Cron ធៀប Systemd Timer",
    ov: [
      "Both start a command on a schedule. Cron is one line in a text file; a systemd timer is two unit files that integrate with logging, dependencies and resource control.",
      "ទាំងពីរចាប់ផ្តើមពាក្យបញ្ជាតាមកាលវិភាគ។ Cron គឺជាមួយបន្ទាត់ក្នុងឯកសារអត្ថបទ៖ systemd timer គឺជាឯកសារ unit ពីរដែលភ្ជាប់ជាមួយការកត់ត្រា dependency និងការគ្រប់គ្រងធនធាន។",
    ],
    use: [
      "Read it when deciding where to put a new scheduled job on a systemd Linux.",
      "អានពេលសម្រេចថាត្រូវដាក់ការងារតាមកាលវិភាគថ្មីនៅឯណាលើ Linux ដែលប្រើ systemd។",
    ],
    limit: LIM_VS,
    ver: ["crontab(5), systemd.timer(5), systemd.time(7), December 2026", "crontab(5), systemd.timer(5), systemd.time(7) ខែធ្នូ ២០២៦"],
    secs: [
      sec(
        "Short answer",
        "ចម្លើយខ្លី",
        "Prefer a systemd timer when you need logs in the journal, catch-up after downtime (Persistent=true), dependencies, resource limits or sandboxing. Keep cron for simple jobs, for portability to BSD and macOS, and for per-user schedules that need no root.",
        "ចូលចិត្ត systemd timer ពេលអ្នកត្រូវការកំណត់ហេតុក្នុង journal ការដេញតាមក្រោយពេលឈប់ (Persistent=true) dependency ការកំណត់ធនធាន ឬ sandboxing។ រក្សា cron សម្រាប់ការងារសាមញ្ញ សម្រាប់ភាពចល័តទៅ BSD និង macOS និងសម្រាប់កាលវិភាគតាមអ្នកប្រើដែលមិនត្រូវការ root។",
      ),
    ],
    ex: {
      code: "cron:    30 2 * * 1-5 /opt/job.sh\nsystemd: OnCalendar=Mon..Fri 02:30   (+ job.service)",
      note: [
        'Same schedule in both; systemd-analyze calendar "Mon..Fri 02:30" prints the next run.',
        'កាលវិភាគដូចគ្នាក្នុងទាំងពីរ៖ systemd-analyze calendar "Mon..Fri 02:30" បោះពុម្ពការដំណើរការបន្ទាប់។',
      ],
    },
    table: {
      title: ["Cron compared with a systemd timer", "Cron ធៀបនឹង systemd timer"],
      head: [["Feature", "លក្ខណៈ"], "Cron", "systemd timer"],
      rows: [
        [
          ["Setup", "ការដំឡើង"],
          ["one line", "មួយបន្ទាត់"],
          ["two unit files, enable the timer", "ឯកសារ unit ពីរ បើក timer"],
        ],
        [
          ["Logs", "កំណត់ហេតុ"],
          ["syslog line per start, output only if redirected", "មួយបន្ទាត់ syslog ក្នុងមួយការចាប់ផ្តើម លទ្ធផលតែពេល redirect"],
          ["journal with output and exit status", "journal ជាមួយលទ្ធផល និង exit status"],
        ],
        [
          ["Missed runs", "ការដំណើរការដែលខកខាន"],
          ["lost", "បាត់"],
          ["Persistent=true", "Persistent=true"],
        ],
        [
          ["Overlap", "ការជាន់គ្នា"],
          ["possible, use flock", "អាចកើតឡើង ប្រើ flock"],
          ["a running oneshot is not started twice", "oneshot ដែលកំពុងដំណើរការមិនត្រូវបានចាប់ផ្តើមពីរដង"],
        ],
        [
          ["Random delay", "ការពន្យារចៃដន្យ"],
          ["cronie RANDOM_DELAY only", "តែ cronie RANDOM_DELAY"],
          ["RandomizedDelaySec", "RandomizedDelaySec"],
        ],
        [
          ["Resource control", "ការគ្រប់គ្រងធនធាន"],
          ["none", "គ្មាន"],
          ["cgroups, sandboxing options", "cgroups ជម្រើស sandboxing"],
        ],
        [
          ["Portability", "ភាពចល័ត"],
          ["every Unix", "Unix ទាំងអស់"],
          ["Linux with systemd", "Linux ជាមួយ systemd"],
        ],
      ],
    },
    refs: ["man-crontab-5", "systemd-timer", "systemd-time"],
    related: ["systemd-timer-reference", "cron-vs-anacron", "cron-reference"],
    kw: "journal",
    check: () => true,
  },
  "cron-vs-quartz-scheduler": {
    en: "Cron vs Quartz Scheduler",
    kh: "Cron ធៀប Quartz Scheduler",
    ov: [
      "Cron is an operating system daemon that starts processes. Quartz is a Java library that runs Java jobs inside your application, with persistence and clustering.",
      "Cron គឺជា daemon របស់ប្រព័ន្ធប្រតិបត្តិការដែលចាប់ផ្តើមដំណើរការ។ Quartz គឺជា library Java ដែលដំណើរការការងារ Java ក្នុងកម្មវិធីរបស់អ្នក ជាមួយការរក្សាទុក និង clustering។",
    ],
    use: [
      "Read it when deciding between an OS cron and an in-application scheduler.",
      "អានពេលសម្រេចរវាង cron របស់ OS និង scheduler ក្នុងកម្មវិធី។",
    ],
    limit: LIM_VS,
    ver: ["crontab(5), Quartz 2.3 documentation, December 2026", "crontab(5), ឯកសារ Quartz 2.3 ខែធ្នូ ២០២៦"],
    secs: [
      sec(
        "Short answer",
        "ចម្លើយខ្លី",
        "Use OS cron (or a Kubernetes CronJob) to start separate processes. Use Quartz when jobs are Java code that needs shared application state, dynamic creation at runtime, persistence in a database, clustering and misfire handling.",
        "ប្រើ cron របស់ OS (ឬ Kubernetes CronJob) ដើម្បីចាប់ផ្តើមដំណើរការដាច់ដោយឡែក។ ប្រើ Quartz ពេលការងារជាកូដ Java ដែលត្រូវការស្ថានភាពកម្មវិធីរួម ការបង្កើតថាមវន្តពេលដំណើរការ ការរក្សាទុកក្នុងមូលដ្ឋានទិន្នន័យ clustering និងការដោះស្រាយ misfire។",
      ),
    ],
    ex: {
      code: "cron:   0 2 * * *       (5 fields, a process)\nQuartz: 0 0 2 * * ?     (6 fields, a Job class)",
      note: [
        "The same time, but Quartz needs seconds and a ? in the day-of-week field.",
        "ពេលតែមួយ ប៉ុន្តែ Quartz ត្រូវការវិនាទី និង ? ក្នុងវាលថ្ងៃនៃសប្តាហ៍។",
      ],
    },
    table: {
      title: ["Cron compared with Quartz", "Cron ធៀបនឹង Quartz"],
      head: [["Feature", "លក្ខណៈ"], "Cron", "Quartz"],
      rows: [
        [
          ["Runs", "ដំណើរការ"],
          ["OS processes", "ដំណើរការ OS"],
          ["Java Job classes in your JVM", "class Java Job ក្នុង JVM របស់អ្នក"],
        ],
        [
          ["Fields", "វាល"],
          ["5", "5"],
          ["6 or 7 (seconds, optional year)", "6 ឬ 7 (វិនាទី ឆ្នាំស្រេចចិត្ត)"],
        ],
        [
          ["Persistence", "ការរក្សាទុក"],
          ["crontab files", "ឯកសារ crontab"],
          ["RAM or JDBC job store", "RAM ឬ JDBC job store"],
        ],
        [
          ["Cluster", "Cluster"],
          ["no", "ទេ"],
          ["yes, with JDBC job store", "បាទ/ចាស ជាមួយ JDBC job store"],
        ],
        [
          ["Misfire", "Misfire"],
          ["no policy", "គ្មាននយោបាយ"],
          ["misfire instructions", "misfire instruction"],
        ],
        [
          ["Day of week", "ថ្ងៃនៃសប្តាហ៍"],
          ["0-7, Sunday 0/7", "0-7 អាទិត្យ 0/7"],
          ["1-7, Sunday 1", "1-7 អាទិត្យ 1"],
        ],
      ],
    },
    refs: ["man-crontab-5", "quartz-crontrigger"],
    related: ["quartz-cron-reference", "cron-vs-fixed-rate-scheduler", "spring-scheduler-reference"],
    kw: "cluster",
    check: () => true,
  },
  "cron-vs-fixed-rate-scheduler": {
    en: "Cron vs Fixed Rate Scheduler",
    kh: "Cron ធៀប Fixed Rate Scheduler",
    ov: [
      "A cron expression runs at clock times. A fixed rate runs every N milliseconds counted from the start of the previous run, whatever the clock says.",
      "កន្សោម cron ដំណើរការនៅពេលនាឡិកា។ fixed rate ដំណើរការរាល់ N មីលីវិនាទីរាប់ពីការចាប់ផ្តើមនៃការដំណើរការមុន មិនថានាឡិកានិយាយអ្វីទេ។",
    ],
    use: [
      "Read it to pick between @Scheduled(cron) and @Scheduled(fixedRate).",
      "អានដើម្បីជ្រើសរវាង @Scheduled(cron) និង @Scheduled(fixedRate)។",
    ],
    limit: LIM_VS,
    ver: ["Spring Framework 6.1 scheduling reference, December 2026", "ឯកសារយោង Spring Framework 6.1 scheduling ខែធ្នូ ២០២៦"],
    secs: [
      sec(
        "Short answer",
        "ចម្លើយខ្លី",
        "Use cron when the time of day matters (a report at 08:00, month end). Use fixedRate for a steady heartbeat or polling that does not care about the clock. After a restart fixedRate starts counting again, while cron waits for the next calendar time.",
        "ប្រើ cron ពេលម៉ោងក្នុងថ្ងៃសំខាន់ (របាយការណ៍ម៉ោង 08:00 ចុងខែ)។ ប្រើ fixedRate សម្រាប់ heartbeat ថេរ ឬ polling ដែលមិនខ្វល់អំពីនាឡិកា។ ក្រោយ restart fixedRate ចាប់ផ្តើមរាប់ម្តងទៀត ខណៈ cron រង់ចាំពេលប្រតិទិនបន្ទាប់។",
      ),
      sec(
        "Overlap",
        "ការជាន់គ្នា",
        "On a single-thread scheduler a fixedRate task that takes longer than its period does not run in parallel: the next run starts late as soon as the thread is free, and runs can queue up. A cron task simply skips the times that passed while it was running... but only after the previous run finishes.",
        "លើ scheduler thread តែមួយ ការងារ fixedRate ដែលយូរជាង period មិនដំណើរការស្របគ្នាទេ៖ ការដំណើរការបន្ទាប់ចាប់ផ្តើមយឺតភ្លាមពេល thread ទំនេរ ហើយការដំណើរការអាចតម្រៀបជួរ។ ការងារ cron គ្រាន់តែរំលងពេលដែលកន្លងផុតពេលវាកំពុងដំណើរការ... ប៉ុន្តែតែក្រោយការដំណើរការមុនបញ្ចប់។",
      ),
    ],
    ex: {
      code: '@Scheduled(cron = "0 0 8 * * MON-FRI")  // 08:00 on weekdays\n@Scheduled(fixedRate = 30_000)           // every 30 s from the previous start',
      note: ["The first is tied to the calendar, the second to the previous start time.", "ទីមួយភ្ជាប់ជាមួយប្រតិទិន ទីពីរភ្ជាប់ជាមួយពេលចាប់ផ្តើមមុន។"],
    },
    table: {
      title: ["Cron compared with fixed rate", "Cron ធៀបនឹង fixed rate"],
      head: [["Feature", "លក្ខណៈ"], "cron", "fixedRate"],
      rows: [
        [
          ["Anchored to", "ភ្ជាប់ជាមួយ"],
          ["the calendar", "ប្រតិទិន"],
          ["start of previous run", "ការចាប់ផ្តើមនៃការដំណើរការមុន"],
        ],
        [
          ["Time zone", "ល្វែងម៉ោង"],
          ["matters (zone=)", "សំខាន់ (zone=)"],
          ["irrelevant", "មិនទាក់ទង"],
        ],
        [
          ["After restart", "ក្រោយ restart"],
          ["next calendar time", "ពេលប្រតិទិនបន្ទាប់"],
          ["counts again from start", "រាប់ម្តងទៀតពីដើម"],
        ],
        [
          ["Good for", "ល្អសម្រាប់"],
          ["reports, month end", "របាយការណ៍ ចុងខែ"],
          ["polling, heartbeats", "polling heartbeat"],
        ],
      ],
    },
    refs: ["spring-scheduling", "spring-cronexpression"],
    related: ["cron-vs-fixed-delay-scheduler", "spring-scheduler-reference", "cron-vs-quartz-scheduler"],
    kw: "overlap",
    check: () => true,
  },
  "cron-vs-fixed-delay-scheduler": {
    en: "Cron vs Fixed Delay Scheduler",
    kh: "Cron ធៀប Fixed Delay Scheduler",
    ov: [
      "A fixed delay waits N milliseconds after the previous run has finished before starting the next, so runs can never overlap. Cron starts at clock times regardless of how long the last run took.",
      "fixed delay រង់ចាំ N មីលីវិនាទីក្រោយការដំណើរការមុនបានបញ្ចប់មុនចាប់ផ្តើមបន្ទាប់ ដូច្នេះការដំណើរការមិនអាចជាន់គ្នាទេ។ Cron ចាប់ផ្តើមនៅពេលនាឡិកាដោយមិនគិតពីការដំណើរការចុងក្រោយយូរប៉ុនណា។",
    ],
    use: ["Read it for jobs that must not overlap and do not need a clock time.", "អានសម្រាប់ការងារដែលមិនត្រូវជាន់គ្នា ហើយមិនត្រូវការម៉ោងនាឡិកា។"],
    limit: LIM_VS,
    ver: [
      "Spring Framework 6.1 scheduling reference, systemd.timer(5), December 2026",
      "ឯកសារយោង Spring Framework 6.1 scheduling, systemd.timer(5) ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "Short answer",
        "ចម្លើយខ្លី",
        "Use fixedDelay (Spring) or OnUnitInactiveSec (systemd) for work that must finish before the next begins, such as queue draining or a sync whose duration varies. Use cron when the time is part of the requirement.",
        "ប្រើ fixedDelay (Spring) ឬ OnUnitInactiveSec (systemd) សម្រាប់ការងារដែលត្រូវបញ្ចប់មុនការបន្ទាប់ចាប់ផ្តើម ដូចជាការបញ្ចេញជួរ ឬការធ្វើសមកាលកម្មដែលរយៈពេលប្រែប្រួល។ ប្រើ cron ពេលម៉ោងជាផ្នែកនៃតម្រូវការ។",
      ),
      sec(
        "Timeline example",
        "ឧទាហរណ៍ពេលវេលា",
        "A 40-second job with a 60-second cadence: fixedRate starts at 0, 60, 120 s; fixedDelay of 60 s starts at 0, 100, 200 s because each wait begins when the run ends.",
        "ការងារ 40 វិនាទីដែលមានចង្វាក់ 60 វិនាទី៖ fixedRate ចាប់ផ្តើមនៅ 0, 60, 120 វិនាទី៖ fixedDelay 60 វិនាទីចាប់ផ្តើមនៅ 0, 100, 200 វិនាទី ព្រោះការរង់ចាំនីមួយៗចាប់ផ្តើមពេលការដំណើរការបញ្ចប់។",
      ),
    ],
    ex: {
      code: "run length 40 s\nfixedRate 60 s   starts: 0   60  120\nfixedDelay 60 s  starts: 0  100  200",
      note: ["With a fixed delay the period grows to run time + delay.", "ជាមួយ fixed delay រយៈពេលកើនទៅ run time + delay។"],
    },
    table: {
      title: ["Cron compared with fixed delay", "Cron ធៀបនឹង fixed delay"],
      head: [["Feature", "លក្ខណៈ"], "cron", "fixedDelay"],
      rows: [
        [
          ["Start rule", "ច្បាប់ចាប់ផ្តើម"],
          ["clock time", "ម៉ោងនាឡិកា"],
          ["N after previous end", "N ក្រោយការបញ្ចប់មុន"],
        ],
        [
          ["Overlap", "ការជាន់គ្នា"],
          ["possible with several threads", "អាចកើតមានជាមួយ thread ច្រើន"],
          ["never", "មិនដែល"],
        ],
        [
          ["Run count per day", "ចំនួនដំណើរការក្នុងមួយថ្ងៃ"],
          ["fixed", "ថេរ"],
          ["depends on duration", "ពឹងលើរយៈពេល"],
        ],
      ],
    },
    refs: ["spring-scheduling", "systemd-timer"],
    related: ["cron-vs-fixed-rate-scheduler", "spring-scheduler-reference", "cron-concurrent-execution-simulator"],
    kw: "timeline",
    check: () => 0 + 40 + 60 === 100 && 100 + 40 + 60 === 200,
  },
  "cron-vs-kubernetes-cronjob": {
    en: "Cron vs Kubernetes CronJob",
    kh: "Cron ធៀប Kubernetes CronJob",
    ov: [
      "A Kubernetes CronJob uses the cron schedule format but creates a Job and Pods in a cluster instead of starting a process on one host.",
      "Kubernetes CronJob ប្រើទម្រង់កាលវិភាគ cron ប៉ុន្តែបង្កើត Job និង Pod ក្នុង cluster ជំនួសឲ្យការចាប់ផ្តើមដំណើរការលើ host តែមួយ។",
    ],
    use: ["Read it when moving jobs from a VM crontab to a cluster.", "អានពេលផ្លាស់ការងារពី crontab របស់ VM ទៅ cluster។"],
    limit: LIM_VS,
    ver: ["crontab(5), Kubernetes v1.30 CronJob documentation, December 2026", "crontab(5), ឯកសារ Kubernetes v1.30 CronJob ខែធ្នូ ២០២៦"],
    secs: [
      sec(
        "Short answer",
        "ចម្លើយខ្លី",
        "Use a CronJob when the workload already runs in the cluster: you get isolation, resource limits, history, concurrency control and node failure tolerance. Use host cron for jobs that need the host itself.",
        "ប្រើ CronJob ពេលបន្ទុកការងារដំណើរការក្នុង cluster រួចហើយ៖ អ្នកទទួលបានភាពឯកោ ការកំណត់ធនធាន ប្រវត្តិ ការគ្រប់គ្រង concurrency និងការទប់ទល់នឹងការបរាជ័យនៃ node។ ប្រើ cron របស់ host សម្រាប់ការងារដែលត្រូវការ host ខ្លួនឯង។",
      ),
    ],
    ex: {
      code: 'crontab:  0 2 * * 1-5 /opt/report.sh\nCronJob:  schedule: "0 2 * * 1-5"  +  timeZone: "Asia/Phnom_Penh"',
      note: [
        "The schedule text is identical; the CronJob also needs a container image and a time zone field.",
        "អត្ថបទកាលវិភាគដូចគ្នា៖ CronJob ក៏ត្រូវការ container image និងវាលល្វែងម៉ោងដែរ។",
      ],
    },
    table: {
      title: ["Cron compared with a CronJob", "Cron ធៀបនឹង CronJob"],
      head: [["Feature", "លក្ខណៈ"], "Cron", "CronJob"],
      rows: [
        [
          ["Runs", "ដំណើរការ"],
          ["a process on one host", "ដំណើរការលើ host តែមួយ"],
          ["a Pod via a Job", "Pod តាម Job"],
        ],
        [
          ["Time zone", "ល្វែងម៉ោង"],
          ["host zone, CRON_TZ in cronie", "ល្វែងម៉ោង host CRON_TZ ក្នុង cronie"],
          ["spec.timeZone (1.27+)", "spec.timeZone (1.27+)"],
        ],
        [
          ["Overlap", "ការជាន់គ្នា"],
          ["use flock", "ប្រើ flock"],
          ["concurrencyPolicy", "concurrencyPolicy"],
        ],
        [
          ["Missed runs", "ការដំណើរការដែលខកខាន"],
          ["lost", "បាត់"],
          ["startingDeadlineSeconds, 100 missed limit", "startingDeadlineSeconds កម្រិត 100 ខកខាន"],
        ],
        [
          ["History", "ប្រវត្តិ"],
          ["none by default", "គ្មានតាមលំនាំដើម"],
          ["successful/failedJobsHistoryLimit", "successful/failedJobsHistoryLimit"],
        ],
        [
          ["Retries", "ការព្យាយាមឡើងវិញ"],
          ["none", "គ្មាន"],
          ["backoffLimit on the Job", "backoffLimit លើ Job"],
        ],
      ],
    },
    refs: ["man-crontab-5", "k8s-cronjob"],
    related: ["kubernetes-cronjob-reference", "docker-cron-reference", "cron-vs-quartz-scheduler"],
    kw: "history",
    check: () => true,
  },
  "cron-vs-windows-task-scheduler": {
    en: "Cron vs Windows Task Scheduler",
    kh: "Cron ធៀប Windows Task Scheduler",
    ov: [
      "Cron and Windows Task Scheduler both start programs on a schedule. Cron is a text crontab with one expression per line; Task Scheduler has triggers, conditions and settings per task.",
      "Cron និង Windows Task Scheduler ទាំងពីរចាប់ផ្តើមកម្មវិធីតាមកាលវិភាគ។ Cron គឺជា crontab អត្ថបទដែលមានកន្សោមមួយក្នុងមួយបន្ទាត់៖ Task Scheduler មាន trigger, condition និងការកំណត់ក្នុងមួយ task។",
    ],
    use: ["Read it when you port a schedule between Linux and Windows.", "អានពេលអ្នកផ្លាស់កាលវិភាគរវាង Linux និង Windows។"],
    limit: LIM_VS,
    ver: ["crontab(5), Microsoft Learn: Task Scheduler, December 2026", "crontab(5), Microsoft Learn៖ Task Scheduler ខែធ្នូ ២០២៦"],
    secs: [
      sec(
        "Short answer",
        "ចម្លើយខ្លី",
        "Windows has no cron syntax. Simple schedules (every N minutes, daily, weekly, monthly on a day, at start-up) translate directly; a cron list or step across fields usually needs several triggers or a script that decides.",
        "Windows មិនមានវាក្យសម្ព័ន្ធ cron ទេ។ កាលវិភាគសាមញ្ញ (រាល់ N នាទី ប្រចាំថ្ងៃ ប្រចាំសប្តាហ៍ ប្រចាំខែនៅថ្ងៃមួយ ពេលចាប់ផ្តើម) បកប្រែដោយផ្ទាល់៖ បញ្ជី ឬជំហាន cron ឆ្លងវាលជាធម្មតាត្រូវការ trigger ច្រើន ឬស្គ្រីបដែលសម្រេច។",
      ),
    ],
    ex: {
      code: "cron:      */15 * * * *\nschtasks:  /SC MINUTE /MO 15\n\ncron:      0 2 * * 1-5\nschtasks:  /SC WEEKLY /D MON,TUE,WED,THU,FRI /ST 02:00",
      note: [
        "Both examples map exactly. 0 0 1,15 * * would need two MONTHLY triggers.",
        "ឧទាហរណ៍ទាំងពីរផ្គូផ្គងពិតប្រាកដ។ 0 0 1,15 * * ត្រូវការ trigger MONTHLY ពីរ។",
      ],
    },
    table: {
      title: ["Cron compared with Task Scheduler", "Cron ធៀបនឹង Task Scheduler"],
      head: [["Feature", "លក្ខណៈ"], "Cron", "Task Scheduler"],
      rows: [
        [
          ["Definition", "និយមន័យ"],
          ["crontab text", "អត្ថបទ crontab"],
          ["XML task, GUI, schtasks, PowerShell", "XML task, GUI, schtasks, PowerShell"],
        ],
        [
          ["Shortest interval", "ចន្លោះខ្លីបំផុត"],
          ["1 minute", "1 នាទី"],
          ["1 minute", "1 នាទី"],
        ],
        [
          ["Missed runs", "ការដំណើរការដែលខកខាន"],
          ["lost", "បាត់"],
          ["optional: run as soon as possible", "ស្រេចចិត្ត៖ ដំណើរការឲ្យឆាប់បំផុត"],
        ],
        [
          ["Overlap", "ការជាន់គ្នា"],
          ["use flock", "ប្រើ flock"],
          ["MultipleInstances setting", "ការកំណត់ MultipleInstances"],
        ],
        [
          ["Run as", "ដំណើរការជា"],
          ["crontab owner", "ម្ចាស់ crontab"],
          ["any account, SYSTEM", "គណនីណាមួយ SYSTEM"],
        ],
        [
          ["Logs", "កំណត់ហេតុ"],
          ["syslog/journal", "syslog/journal"],
          ["Event Viewer history", "ប្រវត្តិ Event Viewer"],
        ],
      ],
    },
    refs: ["man-crontab-5", "windows-task-scheduler", "schtasks"],
    related: ["windows-task-scheduler-reference", "windows-task-scheduler-configuration-generator", "cron-reference"],
    kw: "triggers",
    check: () => true,
  },
  "cron-scheduling-best-practices": {
    en: "Cron Scheduling Best Practices",
    kh: "ការអនុវត្តល្អបំផុតក្នុងការកំណត់កាលវិភាគ Cron",
    ov: [
      "Habits that keep scheduled jobs predictable: explicit time zones, offset start times, idempotent work, locking, timeouts and monitoring.",
      "ទម្លាប់ដែលរក្សាការងារតាមកាលវិភាគឲ្យអាចទស្សន៍ទាយបាន៖ ល្វែងម៉ោងច្បាស់លាស់ ពេលចាប់ផ្តើមមានគម្លាត ការងារ idempotent ការចាក់សោ timeout និងការតាមដាន។",
    ],
    use: ["Read it as a review checklist before you deploy a schedule.", "អានជាបញ្ជីត្រួតពិនិត្យមុនអ្នក deploy កាលវិភាគ។"],
    limit: [
      "Practical guidance, not a standard. Apply with judgement: the right values depend on the job.",
      "ការណែនាំជាក់ស្តែង មិនមែនស្តង់ដារទេ។ អនុវត្តដោយការពិចារណា៖ តម្លៃត្រឹមត្រូវពឹងលើការងារ។",
    ],
    ver: VER_GEN,
    secs: [
      sec(
        "Time",
        "ពេលវេលា",
        "Write the time zone down (UTC by preference). Avoid 00:00 and the top of the hour where many jobs start; use an odd minute. Avoid 01:00-03:00 local time where clocks change. Do not schedule day 29-31 and expect month end: use L, a guard in the script or a monthly run on day 1.",
        "សរសេរល្វែងម៉ោងចុះ (ចូលចិត្ត UTC)។ ជៀសវាង 00:00 និងដើមម៉ោងដែលការងារច្រើនចាប់ផ្តើម៖ ប្រើនាទីសេស។ ជៀសវាងម៉ោងមូលដ្ឋាន 01:00-03:00 ដែលនាឡិកាប្តូរ។ កុំកំណត់ថ្ងៃទី 29-31 ហើយរំពឹងចុងខែ៖ ប្រើ L ការត្រួតពិនិត្យក្នុងស្គ្រីប ឬការដំណើរការប្រចាំខែនៅថ្ងៃទី 1។",
      ),
      sec(
        "The job",
        "ការងារ",
        "Make it idempotent so a repeat or a late run is harmless. Use absolute paths and set PATH. Add a timeout shorter than the interval and a lock so runs cannot overlap. Exit non-zero on failure and log start, end and exit code.",
        "ធ្វើឲ្យវា idempotent ដូច្នេះការធ្វើម្តងទៀត ឬការដំណើរការយឺតមិនបង្កគ្រោះថ្នាក់។ ប្រើផ្លូវដាច់ខាត ហើយកំណត់ PATH។ បន្ថែម timeout ខ្លីជាងចន្លោះ និងសោដើម្បីកុំឲ្យការដំណើរការជាន់គ្នា។ ចេញដោយមិនសូន្យពេលបរាជ័យ ហើយកត់ត្រាការចាប់ផ្តើម ការបញ្ចប់ និង exit code។",
      ),
      sec(
        "Operations",
        "ប្រតិបត្តិការ",
        "Monitor with a dead-man's switch (a heartbeat that must arrive) because a job that never started sends no error. Keep schedules in version control, rotate logs, and test the command by hand as the same user with env -i before installing it.",
        "តាមដានដោយ dead-man's switch (heartbeat ដែលត្រូវតែមកដល់) ព្រោះការងារដែលមិនដែលចាប់ផ្តើមមិនផ្ញើកំហុសទេ។ រក្សាកាលវិភាគក្នុង version control rotate កំណត់ហេតុ ហើយសាកល្បងពាក្យបញ្ជាដោយដៃជាអ្នកប្រើដូចគ្នាដោយ env -i មុនដំឡើង។",
      ),
    ],
    ex: {
      code: "17 3 * * * flock -n /run/lock/etl.lock timeout 45m /opt/etl/run.sh >> /var/log/etl.log 2>&1 && curl -fsS -m 10 https://hc.example.com/ping/UUID",
      note: [
        "Odd minute, lock, 45-minute timeout, log file and a success heartbeat that proves the job ran.",
        "នាទីសេស សោ timeout 45 នាទី ឯកសារកំណត់ហេតុ និង heartbeat ជោគជ័យដែលបញ្ជាក់ថាការងារបានដំណើរការ។",
      ],
    },
    refs: ["man-crontab-5", "flock", "systemd-timer"],
    related: ["cron-security-best-practices", "cron-production-deployment-best-practices", "cron-job-locking-reference"],
    kw: "dead-man",
    check: () => true,
  },
  "cron-security-best-practices": {
    en: "Cron Security Best Practices",
    kh: "ការអនុវត្តល្អបំផុតផ្នែកសុវត្ថិភាព Cron",
    ov: [
      "Cron runs unattended and often as root, so a weak job is an attractive way to escalate privileges. These practices reduce that risk.",
      "Cron ដំណើរការដោយគ្មានអ្នកមើល ហើយជាញឹកញាប់ជា root ដូច្នេះការងារខ្សោយគឺជាមធ្យោបាយទាក់ទាញដើម្បីបង្កើនសិទ្ធិ។ ការអនុវត្តទាំងនេះកាត់បន្ថយហានិភ័យនោះ។",
    ],
    use: ["Read it when you review crontabs and the scripts they call.", "អានពេលអ្នកពិនិត្យ crontab និងស្គ្រីបដែលពួកវាហៅ។"],
    limit: [
      "A baseline, not a complete audit. Combine it with your organisation's policy and a review of the actual hosts.",
      "មូលដ្ឋានមួយ មិនមែនការសវនកម្មពេញលេញទេ។ ផ្សំវាជាមួយគោលនយោបាយអង្គការរបស់អ្នក និងការពិនិត្យ host ពិតប្រាកដ។",
    ],
    ver: [
      "crontab(5), cron(8), systemd.exec(5), OWASP and CIS guidance as of December 2026",
      "crontab(5), cron(8), systemd.exec(5) និងការណែនាំ OWASP និង CIS គិតត្រឹមខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "Least privilege",
        "សិទ្ធិតិចបំផុត",
        "Run each job as its own unprivileged user, not root. Give that user only the files and commands it needs (a sudoers rule for one command, not ALL).",
        "ដំណើរការការងារនីមួយៗជាអ្នកប្រើដែលគ្មានសិទ្ធិខ្ពស់ផ្ទាល់ខ្លួន មិនមែន root។ ផ្តល់អ្នកប្រើនោះតែឯកសារ និងពាក្យបញ្ជាដែលវាត្រូវការ (ច្បាប់ sudoers សម្រាប់ពាក្យបញ្ជាមួយ មិនមែន ALL)។",
      ),
      sec(
        "Files and paths",
        "ឯកសារ និងផ្លូវ",
        "A root job must not run a script that a lower user can write, or one in a writable directory. Scripts and /etc/cron.d files: owner root, mode 0755 or 0644, no group or world write. Never put . or an empty element in PATH and use absolute paths.",
        "ការងាររបស់ root មិនត្រូវដំណើរការស្គ្រីបដែលអ្នកប្រើទាបជាងអាចសរសេរ ឬនៅក្នុងថតដែលអាចសរសេរបានទេ។ ស្គ្រីប និងឯកសារ /etc/cron.d៖ ម្ចាស់ root សិទ្ធិ 0755 ឬ 0644 គ្មានការសរសេរដោយក្រុម ឬសកល។ កុំដាក់ . ឬធាតុទទេក្នុង PATH ហើយប្រើផ្លូវដាច់ខាត។",
      ),
      sec(
        "Secrets and input",
        "អាថ៌កំបាំង និងទិន្នន័យបញ្ចូល",
        "Never put passwords or tokens in a crontab line: crontab -l shows them and they appear in process lists. Read them from a file with mode 0600 or a secret store. Quote variables, avoid eval and never pass untrusted file names or data to a shell unquoted. Restrict who may use crontab with cron.allow.",
        "កុំដាក់ពាក្យសម្ងាត់ ឬ token ក្នុងបន្ទាត់ crontab ជាដាច់ខាត៖ crontab -l បង្ហាញវា ហើយវាលេចក្នុងបញ្ជីដំណើរការ។ អានវាពីឯកសារសិទ្ធិ 0600 ឬកន្លែងរក្សាអាថ៌កំបាំង។ ដាក់អថេរក្នុងសញ្ញាសម្រង់ ជៀសវាង eval ហើយកុំបញ្ជូនឈ្មោះឯកសារ ឬទិន្នន័យមិនទុកចិត្តទៅ shell ដោយគ្មានសញ្ញាសម្រង់។ កំណត់អ្នកដែលអាចប្រើ crontab ដោយ cron.allow។",
      ),
      sec(
        "Destructive jobs",
        "ការងារបំផ្លាញ",
        'A job that deletes must first list what it would delete, refuse an empty or short path variable, and be tested with a dry run. rm -rf "$DIR/"* with an empty $DIR is a classic disaster.',
        'ការងារដែលលុបត្រូវរាយអ្វីដែលវានឹងលុបជាមុន បដិសេធអថេរផ្លូវទទេ ឬខ្លី ហើយត្រូវបានសាកល្បងដោយ dry run។ rm -rf "$DIR/"* ជាមួយ $DIR ទទេគឺជាគ្រោះមហន្តរាយបុរាណ។',
      ),
    ],
    ex: {
      code: '# /etc/cron.d/app-cleanup  (root:root 0644)\n17 4 * * * appuser /opt/app/bin/cleanup.sh\n\n# cleanup.sh\n: "${TARGET:?TARGET is required}"\nfind "$TARGET" -type f -mtime +30 -print   # list first, delete later',
      note: [
        "Unprivileged user, root-owned file, a guard that fails on an empty variable and a listing before any delete.",
        "អ្នកប្រើគ្មានសិទ្ធិ ឯកសារជារបស់ root ការការពារដែលបរាជ័យលើអថេរទទេ និងការរាយមុនការលុបណាមួយ។",
      ],
    },
    refs: ["man-crontab-5", "man-cron-8", "systemd-service"],
    related: ["cron-scheduling-best-practices", "cron-job-security-analyzer", "cron-security-checklist-generator"],
    kw: "sudoers",
    check: () => ': "${TARGET:?TARGET is required}"'.includes(":?"),
  },
  "cron-production-deployment-best-practices": {
    en: "Cron Production Deployment Best Practices",
    kh: "ការអនុវត្តល្អបំផុតក្នុងការដាក់ Cron លើ Production",
    ov: [
      "How to put scheduled jobs into production safely: review, staged rollout, observability, rollback and ownership.",
      "របៀបដាក់ការងារតាមកាលវិភាគលើ production ដោយសុវត្ថិភាព៖ ការត្រួតពិនិត្យ ការដាក់ចេញជាដំណាក់កាល ការសង្កេត ការត្រឡប់ក្រោយ និងភាពជាម្ចាស់។",
    ],
    use: ["Read it as a release checklist for any new or changed schedule.", "អានជាបញ្ជីត្រួតពិនិត្យការចេញផ្សាយសម្រាប់កាលវិភាគថ្មី ឬដែលបានផ្លាស់ប្តូរណាមួយ។"],
    limit: [
      "A practical checklist, not a standard. Adapt it to your platform (crontab, systemd, Kubernetes, cloud scheduler).",
      "បញ្ជីត្រួតពិនិត្យជាក់ស្តែង មិនមែនស្តង់ដារទេ។ សម្រួលវាទៅតាមវេទិការបស់អ្នក (crontab, systemd, Kubernetes, cloud scheduler)។",
    ],
    ver: VER_GEN,
    secs: [
      sec(
        "Before the deploy",
        "មុន deploy",
        "Keep the schedule and the script in version control and review them like code. Run the command by hand as the target user with a clean environment (env -i), then run it once with a dry-run flag. List the next five run times and check them against the intended time zone.",
        "រក្សាកាលវិភាគ និងស្គ្រីបក្នុង version control ហើយពិនិត្យពួកវាដូចកូដ។ ដំណើរការពាក្យបញ្ជាដោយដៃជាអ្នកប្រើគោលដៅជាមួយបរិស្ថានស្អាត (env -i) រួចដំណើរការម្តងជាមួយ flag dry-run។ រាយប្រាំពេលដំណើរការបន្ទាប់ ហើយពិនិត្យធៀបនឹងល្វែងម៉ោងដែលចង់បាន។",
      ),
      sec(
        "Rollout",
        "ការដាក់ចេញ",
        "Install through configuration management, not by hand, so every host has the same file. Roll out to one host first. Keep a suspended or commented copy of the old schedule, and a one-line way to disable the job (comment, suspend: true, systemctl disable --now).",
        "ដំឡើងតាមរយៈ configuration management មិនមែនដោយដៃទេ ដើម្បីឲ្យ host នីមួយៗមានឯកសារដូចគ្នា។ ដាក់ចេញលើ host មួយជាមុន។ រក្សាច្បាប់ចម្លងដែលផ្អាក ឬមតិយោបល់នៃកាលវិភាគចាស់ និងវិធីមួយបន្ទាត់ដើម្បីបិទការងារ (មតិយោបល់ suspend: true systemctl disable --now)។",
      ),
      sec(
        "Observe",
        "សង្កេត",
        "Alert on failure and on silence: a heartbeat that must arrive, last-success timestamp and a maximum run time. Record an owner and a runbook for every job; unowned jobs are the ones that fail unnoticed for months.",
        "ជូនដំណឹងពេលបរាជ័យ និងពេលស្ងាត់៖ heartbeat ដែលត្រូវតែមកដល់ timestamp ជោគជ័យចុងក្រោយ និងពេលដំណើរការអតិបរមា។ កត់ត្រាម្ចាស់ និង runbook សម្រាប់ការងារនីមួយៗ៖ ការងារគ្មានម្ចាស់គឺជាការងារដែលបរាជ័យដោយមិនមានអ្នកកត់សម្គាល់អស់ជាច្រើនខែ។",
      ),
    ],
    ex: {
      code: "# check list\n[ ] time zone written down      [ ] next 5 runs reviewed\n[ ] lock + timeout              [ ] logs rotated\n[ ] heartbeat/alert configured  [ ] owner + runbook recorded\n[ ] disable switch tested",
      note: ["Copy it into the pull request that adds the job.", "ចម្លងវាទៅក្នុង pull request ដែលបន្ថែមការងារ។"],
    },
    refs: ["man-crontab-5", "systemd-timer", "k8s-cronjob"],
    related: ["cron-scheduling-best-practices", "cron-security-best-practices", "cron-security-checklist-generator"],
    kw: "runbook",
    check: () => true,
  },
};
