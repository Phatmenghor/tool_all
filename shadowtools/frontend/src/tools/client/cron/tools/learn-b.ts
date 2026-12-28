/* Reference pages, part 2: anacron, systemd, Quartz, Spring, Kubernetes, Docker and the CI, cloud and database schedulers. */
import { sec, type RefDef } from "../core/c-learn";

const LIM_VENDOR: [string, string] = [
  "Summary of the cited documentation, not a replacement. Platforms change their limits and syntax; confirm in the linked documentation before you rely on a detail.",
  "សេចក្តីសង្ខេបនៃឯកសារដែលបានដកស្រង់ មិនមែនជាការជំនួសទេ។ វេទិកាផ្លាស់ប្តូរដែនកំណត់ និងវាក្យសម្ព័ន្ធ៖ សូមបញ្ជាក់ក្នុងឯកសារដែលបានភ្ជាប់មុនពឹងផ្អែកលើព័ត៌មានលម្អិត។",
];

export const REFS_B: Record<string, RefDef> = {
  "anacron-reference": {
    en: "Anacron Reference",
    kh: "ឯកសារយោង Anacron",
    ov: [
      "Anacron runs periodic jobs (daily, weekly, monthly) on machines that are not always on, by remembering when each job last ran.",
      "Anacron ដំណើរការការងារតាមកាលកំណត់ (ប្រចាំថ្ងៃ សប្តាហ៍ ខែ) លើម៉ាស៊ីនដែលមិនបើកជានិច្ច ដោយចងចាំពេលដែលការងារនីមួយៗដំណើរការចុងក្រោយ។",
    ],
    use: [
      "Read it for laptops, desktops and small servers that sleep or are switched off.",
      "អានសម្រាប់កុំព្យូទ័រយួរដៃ កុំព្យូទ័រតុ និងម៉ាស៊ីនបម្រើតូចដែលគេង ឬត្រូវបានបិទ។",
    ],
    limit: [
      "Granularity is one day. Anacron cannot run a job at a given hour of the day. Based on anacron(8) and anacrontab(5); defaults come from the distribution.",
      "ភាពល្អិតគឺមួយថ្ងៃ។ Anacron មិនអាចដំណើរការការងារនៅម៉ោងជាក់លាក់នៃថ្ងៃទេ។ ផ្អែកលើ anacron(8) និង anacrontab(5)៖ លំនាំដើមមកពីការចែកចាយ។",
    ],
    ver: [
      "anacron(8) and anacrontab(5), anacron 2.3 / cronie-anacron 1.7, December 2026",
      "anacron(8) និង anacrontab(5), anacron 2.3 / cronie-anacron 1.7 ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "The file",
        "ឯកសារ",
        "/etc/anacrontab has lines: period delay job-identifier command. Period is a number of days or @daily, @weekly, @monthly; delay is minutes to wait after anacron starts; the identifier names the timestamp file in /var/spool/anacron.",
        "/etc/anacrontab មានបន្ទាត់៖ period delay job-identifier command។ Period ជាចំនួនថ្ងៃ ឬ @daily, @weekly, @monthly៖ delay ជានាទីដែលត្រូវរង់ចាំក្រោយ anacron ចាប់ផ្តើម៖ identifier ដាក់ឈ្មោះឯកសារ timestamp ក្នុង /var/spool/anacron។",
      ),
      sec(
        "How it decides",
        "របៀបសម្រេច",
        "At start anacron compares today's date with the timestamp of each job. If the job has not run for at least its period, it runs it after the delay. START_HOURS_RANGE limits the hours in which jobs may start, and RANDOM_DELAY adds a random wait.",
        "ពេលចាប់ផ្តើម anacron ប្រៀបធៀបកាលបរិច្ឆេទថ្ងៃនេះជាមួយ timestamp នៃការងារនីមួយៗ។ បើការងារមិនបានដំណើរការយ៉ាងហោចណាស់មួយ period វាដំណើរការក្រោយ delay។ START_HOURS_RANGE កំណត់ម៉ោងដែលការងារអាចចាប់ផ្តើម ហើយ RANDOM_DELAY បន្ថែមការរង់ចាំចៃដន្យ។",
      ),
      sec(
        "Relation to cron",
        "ទំនាក់ទំនងជាមួយ cron",
        "On many distributions cron.daily, cron.weekly and cron.monthly are started by anacron when it is installed, otherwise by cron. Check /etc/crontab and /etc/cron.d/anacron to see which one owns them.",
        "លើការចែកចាយច្រើន cron.daily, cron.weekly និង cron.monthly ត្រូវបានចាប់ផ្តើមដោយ anacron ពេលវាត្រូវបានដំឡើង បើមិនដូច្នោះដោយ cron។ ពិនិត្យ /etc/crontab និង /etc/cron.d/anacron ដើម្បីដឹងថាអ្នកណាជាម្ចាស់។",
      ),
    ],
    ex: {
      code: "# period delay id          command\n1   5     cron.daily  run-parts /etc/cron.daily\n7   10    cron.weekly run-parts /etc/cron.weekly\n@monthly 15 cron.monthly run-parts /etc/cron.monthly",
      note: [
        "The Debian-style anacrontab: daily 5 minutes after start, weekly 10, monthly 15.",
        "anacrontab បែប Debian៖ ប្រចាំថ្ងៃ 5 នាទីក្រោយចាប់ផ្តើម ប្រចាំសប្តាហ៍ 10 ប្រចាំខែ 15។",
      ],
    },
    refs: ["anacron", "man-cron-8"],
    related: ["cron-vs-anacron", "systemd-timer-reference", "cron-job-misfire-reference"],
    kw: "timestamp",
    check: () => "1 5 cron.daily run-parts".split(" ").length === 4,
  },
  "systemd-timer-reference": {
    en: "Systemd Timer Reference",
    kh: "ឯកសារយោង Systemd Timer",
    ov: [
      "A systemd timer is a .timer unit that starts a .service unit at a calendar time (OnCalendar) or after a delay (OnBootSec, OnUnitActiveSec).",
      "systemd timer គឺជា unit .timer ដែលចាប់ផ្តើម unit .service នៅពេលលើប្រតិទិន (OnCalendar) ឬក្រោយការពន្យារ (OnBootSec, OnUnitActiveSec)។",
    ],
    use: [
      "Read it before moving a cron job to systemd or when you need Persistent, random delay or logs in the journal.",
      "អានមុនផ្លាស់ការងារ cron ទៅ systemd ឬពេលត្រូវការ Persistent ការពន្យារចៃដន្យ ឬកំណត់ហេតុក្នុង journal។",
    ],
    limit: LIM_VENDOR,
    ver: [
      "systemd.timer(5), systemd.time(7), systemd 255 to 257, December 2026",
      "systemd.timer(5), systemd.time(7), systemd 255 ដល់ 257 ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "Two files",
        "ឯកសារពីរ",
        "backup.service describes what to run (Type=oneshot, ExecStart=); backup.timer describes when (OnCalendar=). The timer starts the service of the same name. Enable the timer, not the service: systemctl enable --now backup.timer.",
        "backup.service ពិពណ៌នាអ្វីដែលត្រូវដំណើរការ (Type=oneshot, ExecStart=)៖ backup.timer ពិពណ៌នាពេលណា (OnCalendar=)។ timer ចាប់ផ្តើមសេវាដែលមានឈ្មោះដូចគ្នា។ បើក timer មិនមែនសេវា៖ systemctl enable --now backup.timer។",
      ),
      sec(
        "OnCalendar syntax",
        "វាក្យសម្ព័ន្ធ OnCalendar",
        "DayOfWeek Year-Month-Day Hour:Minute:Second. Examples: *-*-* 02:30:00 (daily), Mon..Fri *-*-* 09:00 (weekdays), *:0/15 (every 15 minutes), *-*-01 00:00 (monthly). Shorthands daily, weekly, monthly exist. Check with systemd-analyze calendar.",
        "DayOfWeek Year-Month-Day Hour:Minute:Second។ ឧទាហរណ៍៖ *-*-* 02:30:00 (ប្រចាំថ្ងៃ) Mon..Fri *-*-* 09:00 (ថ្ងៃធ្វើការ) *:0/15 (រាល់ 15 នាទី) *-*-01 00:00 (ប្រចាំខែ)។ មានអក្សរកាត់ daily, weekly, monthly។ ពិនិត្យដោយ systemd-analyze calendar។",
      ),
      sec(
        "Useful settings",
        "ការកំណត់មានប្រយោជន៍",
        "Persistent=true runs a missed OnCalendar run when the machine is next on. RandomizedDelaySec spreads start times. AccuracySec (default 1 minute) lets systemd coalesce wake-ups. OnBootSec and OnUnitActiveSec make monotonic timers that do not depend on the wall clock.",
        "Persistent=true ដំណើរការ OnCalendar ដែលខកខាន ពេលម៉ាស៊ីនបើកលើកក្រោយ។ RandomizedDelaySec បែងចែកពេលចាប់ផ្តើម។ AccuracySec (លំនាំដើម 1 នាទី) អនុញ្ញាតឲ្យ systemd បញ្ចូលការភ្ញាក់ជាមួយគ្នា។ OnBootSec និង OnUnitActiveSec បង្កើត timer monotonic ដែលមិនពឹងលើនាឡិកាជញ្ជាំង។",
      ),
      sec(
        "Inspecting",
        "ការត្រួតពិនិត្យ",
        "systemctl list-timers --all shows next and last run; journalctl -u backup.service shows output and exit status with no mail needed.",
        "systemctl list-timers --all បង្ហាញការដំណើរការបន្ទាប់ និងចុងក្រោយ៖ journalctl -u backup.service បង្ហាញលទ្ធផល និង exit status ដោយមិនត្រូវការសំបុត្រ។",
      ),
    ],
    ex: {
      code: "# /etc/systemd/system/backup.timer\n[Timer]\nOnCalendar=*-*-* 02:30:00\nPersistent=true\nRandomizedDelaySec=10min\n[Install]\nWantedBy=timers.target",
      note: [
        "Daily at 02:30 with up to ten minutes of random delay; a missed run is made up after boot.",
        "ប្រចាំថ្ងៃម៉ោង 02:30 ជាមួយការពន្យារចៃដន្យរហូតដល់ដប់នាទី៖ ការដំណើរការដែលខកខានត្រូវបានបំពេញក្រោយ boot។",
      ],
    },
    refs: ["systemd-timer", "systemd-time", "systemd-service"],
    related: ["cron-vs-systemd-timer", "anacron-reference", "cron-job-misfire-reference"],
    kw: "persistent",
    check: () => "*-*-* 02:30:00".split(" ").length === 2,
  },
  "quartz-cron-reference": {
    en: "Quartz Cron Reference",
    kh: "ឯកសារយោង Quartz Cron",
    ov: [
      "Quartz is the Java job scheduling library. Its CronTrigger uses a 6 or 7 field expression with seconds, optional year and the characters ? L W #.",
      "Quartz គឺជា library កំណត់កាលវិភាគការងាររបស់ Java។ CronTrigger របស់វាប្រើកន្សោម 6 ឬ 7 វាលដែលមានវិនាទី ឆ្នាំស្រេចចិត្ត និងតួអក្សរ ? L W #។",
    ],
    use: ["Read it before writing or converting a Quartz expression.", "អានមុនសរសេរ ឬបម្លែងកន្សោម Quartz។"],
    limit: [
      "Quartz 2.3 documentation. Day-of-week numbers are 1 = Sunday to 7 = Saturday, unlike crontab. A Quartz expression is not a valid crontab line.",
      "ឯកសារ Quartz 2.3។ លេខថ្ងៃនៃសប្តាហ៍ 1 = អាទិត្យ ដល់ 7 = សៅរ៍ ខុសពី crontab។ កន្សោម Quartz មិនមែនជាបន្ទាត់ crontab ត្រឹមត្រូវទេ។",
    ],
    ver: ["Quartz 2.3.0 CronTrigger tutorial, December 2026", "មេរៀន Quartz 2.3.0 CronTrigger ខែធ្នូ ២០២៦"],
    secs: [
      sec(
        "Fields",
        "វាល",
        "Seconds 0-59, Minutes 0-59, Hours 0-23, Day-of-month 1-31, Month 1-12 or JAN-DEC, Day-of-week 1-7 or SUN-SAT, Year (optional) 1970-2099. Only one of day-of-month and day-of-week may be restricted: the other must be ?.",
        "វិនាទី 0-59 នាទី 0-59 ម៉ោង 0-23 ថ្ងៃនៃខែ 1-31 ខែ 1-12 ឬ JAN-DEC ថ្ងៃនៃសប្តាហ៍ 1-7 ឬ SUN-SAT ឆ្នាំ (ស្រេចចិត្ត) 1970-2099។ មានតែមួយក្នុងចំណោមថ្ងៃនៃខែ និងថ្ងៃនៃសប្តាហ៍ដែលអាចកំណត់៖ មួយទៀតត្រូវជា ?។",
      ),
      sec(
        "L, W and #",
        "L, W និង #",
        "L in day-of-month is the last day; L-3 is three days before it; 15W is the weekday nearest the 15th (it never crosses the month); LW is the last weekday. In day-of-week 6L is the last Friday and 6#3 the third Friday.",
        "L ក្នុងថ្ងៃនៃខែគឺថ្ងៃចុងក្រោយ៖ L-3 គឺបីថ្ងៃមុនវា៖ 15W គឺថ្ងៃធ្វើការជិតថ្ងៃទី 15 បំផុត (មិនឆ្លងខែទេ)៖ LW គឺថ្ងៃធ្វើការចុងក្រោយ។ ក្នុងថ្ងៃនៃសប្តាហ៍ 6L គឺថ្ងៃសុក្រចុងក្រោយ ហើយ 6#3 គឺថ្ងៃសុក្រទីបី។",
      ),
      sec(
        "Misfire and time zone",
        "Misfire និងល្វែងម៉ោង",
        "A trigger that could not fire on time (all threads busy, scheduler down) is a misfire; the CronTrigger misfire instruction decides what happens (smart policy, fire once now, do nothing). The time zone is set on the trigger with inTimeZone and defaults to the JVM zone.",
        "trigger ដែលមិនអាចបាញ់ទាន់ពេល (thread រវល់ទាំងអស់ scheduler ឈប់) គឺជា misfire៖ misfire instruction របស់ CronTrigger សម្រេចអ្វីដែលកើតឡើង (smart policy, fire once now, do nothing)។ ល្វែងម៉ោងត្រូវបានកំណត់លើ trigger ដោយ inTimeZone ហើយលំនាំដើមជាល្វែងម៉ោងរបស់ JVM។",
      ),
    ],
    ex: {
      code: "0 0 12 * * ?        every day at 12:00:00\n0 15 10 ? * MON-FRI  10:15 on weekdays\n0 15 10 ? * 6L       10:15 on the last Friday of every month\n0 0/5 14,18 * * ?    every 5 minutes during hours 14 and 18",
      note: ["Examples from the Quartz tutorial style; ? is always in a day field.", "ឧទាហរណ៍តាមរបៀបមេរៀន Quartz៖ ? តែងតែនៅក្នុងវាលថ្ងៃ។"],
    },
    refs: ["quartz-crontrigger", "spring-cronexpression"],
    related: ["cron-special-characters-reference", "cron-vs-quartz-scheduler", "cron-job-misfire-reference"],
    kw: "misfire",
    check: () => "0 15 10 ? * 6L".split(" ").length === 6,
  },
  "spring-scheduler-reference": {
    en: "Spring Scheduler Reference",
    kh: "ឯកសារយោង Spring Scheduler",
    ov: [
      "Spring's @Scheduled annotation runs a method on a fixed rate, a fixed delay or a cron expression, once @EnableScheduling is switched on.",
      "annotation @Scheduled របស់ Spring ដំណើរការ method តាមអត្រាថេរ ការពន្យារថេរ ឬកន្សោម cron ពេល @EnableScheduling ត្រូវបានបើក។",
    ],
    use: ["Read it before choosing between fixedRate, fixedDelay and cron.", "អានមុនជ្រើសរើសរវាង fixedRate, fixedDelay និង cron។"],
    limit: [
      "Spring Framework 6.x. The default scheduler has a single thread, so slow tasks delay others. Spring cron has 6 fields (seconds first) and no year.",
      "Spring Framework 6.x។ scheduler លំនាំដើមមាន thread តែមួយ ដូច្នេះការងារយឺតពន្យារការងារផ្សេង។ Spring cron មាន 6 វាល (វិនាទីមុន) ហើយគ្មានឆ្នាំ។",
    ],
    ver: [
      "Spring Framework 6.1 reference, CronExpression Javadoc, December 2026",
      "ឯកសារយោង Spring Framework 6.1 CronExpression Javadoc ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "Three trigger kinds",
        "ប្រភេទ trigger បី",
        "fixedRate runs every N ms measured from the start of the previous run; fixedDelay waits N ms after the previous run finished; cron follows a calendar expression, optionally with zone. initialDelay postpones the first run.",
        "fixedRate ដំណើរការរាល់ N ms វាស់ពីការចាប់ផ្តើមនៃការដំណើរការមុន៖ fixedDelay រង់ចាំ N ms ក្រោយការដំណើរការមុនបានបញ្ចប់៖ cron តាមកន្សោមប្រតិទិន ជាមួយ zone ស្រេចចិត្ត។ initialDelay ពន្យារការដំណើរការដំបូង។",
      ),
      sec(
        "Cron syntax",
        "វាក្យសម្ព័ន្ធ cron",
        'second minute hour day-of-month month day-of-week; day-of-week 0-7 or SUN-SAT (0 and 7 are Sunday); macros @daily and friends; L, W, # (5.3+); the value - disables the task, useful with a property placeholder: cron = "${job.cron:-}".',
        'second minute hour day-of-month month day-of-week៖ ថ្ងៃនៃសប្តាហ៍ 0-7 ឬ SUN-SAT (0 និង 7 ជាថ្ងៃអាទិត្យ)៖ macro @daily និងបងប្អូន៖ L, W, # (5.3+)៖ តម្លៃ - បិទការងារ មានប្រយោជន៍ជាមួយ property placeholder៖ cron = "${job.cron:-}"។',
      ),
      sec(
        "Threads and clusters",
        "Thread និង cluster",
        "Without configuration there is one scheduler thread; set spring.task.scheduling.pool.size or a TaskScheduler bean for parallel tasks. Every application instance runs its own schedule: with three instances a task runs three times. Use ShedLock, Quartz clustering or an external scheduler to run it once.",
        "បើគ្មានការកំណត់ មាន scheduler thread តែមួយ៖ កំណត់ spring.task.scheduling.pool.size ឬ bean TaskScheduler សម្រាប់ការងារស្របគ្នា។ instance កម្មវិធីនីមួយៗដំណើរការកាលវិភាគផ្ទាល់ខ្លួន៖ ជាមួយបី instance ការងារដំណើរការបីដង។ ប្រើ ShedLock, Quartz clustering ឬ scheduler ខាងក្រៅដើម្បីដំណើរការម្តង។",
      ),
    ],
    ex: {
      code: '@Scheduled(cron = "0 0 2 * * MON-FRI", zone = "Asia/Phnom_Penh")\nvoid nightlyReport() { ... }\n\n@Scheduled(fixedDelay = 60_000, initialDelay = 10_000)\nvoid poll() { ... }',
      note: [
        "The first runs at 02:00 Phnom Penh time on weekdays; the second waits 60 seconds after each run ends.",
        "ទីមួយដំណើរការម៉ោង 02:00 ម៉ោងភ្នំពេញថ្ងៃធ្វើការ៖ ទីពីររង់ចាំ 60 វិនាទីក្រោយការដំណើរការនីមួយៗបញ្ចប់។",
      ],
    },
    refs: ["spring-scheduling", "spring-cronexpression"],
    related: ["cron-vs-fixed-rate-scheduler", "cron-vs-fixed-delay-scheduler", "quartz-cron-reference"],
    kw: "thread",
    check: () => "0 0 2 * * MON-FRI".split(" ").length === 6,
  },
  "kubernetes-cronjob-reference": {
    en: "Kubernetes CronJob Reference",
    kh: "ឯកសារយោង Kubernetes CronJob",
    ov: [
      "A CronJob creates a Job on a repeating schedule written in cron format. The Job then runs one or more Pods to completion.",
      "CronJob បង្កើត Job តាមកាលវិភាគដដែលៗសរសេរជាទម្រង់ cron។ បន្ទាប់មក Job ដំណើរការ Pod មួយ ឬច្រើនរហូតដល់បញ្ចប់។",
    ],
    use: ["Read it before you write the manifest or when jobs are skipped or doubled.", "អានមុនសរសេរ manifest ឬពេលការងារត្រូវបានរំលង ឬទ្វេដង។"],
    limit: LIM_VENDOR,
    ver: [
      "Kubernetes v1.30 CronJob documentation (timeZone stable since 1.27), December 2026",
      "ឯកសារ Kubernetes v1.30 CronJob (timeZone ស្ថិរភាពចាប់ពី 1.27) ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "Key fields",
        "វាលសំខាន់",
        "spec.schedule (5 fields), spec.timeZone (IANA name), spec.concurrencyPolicy (Allow, Forbid, Replace), spec.startingDeadlineSeconds, spec.suspend, spec.successfulJobsHistoryLimit (default 3), spec.failedJobsHistoryLimit (default 1). The CronJob name must be 52 characters or less.",
        "spec.schedule (5 វាល) spec.timeZone (ឈ្មោះ IANA) spec.concurrencyPolicy (Allow, Forbid, Replace) spec.startingDeadlineSeconds spec.suspend spec.successfulJobsHistoryLimit (លំនាំដើម 3) spec.failedJobsHistoryLimit (លំនាំដើម 1)។ ឈ្មោះ CronJob ត្រូវមានតួអក្សរ 52 ឬតិចជាង។",
      ),
      sec(
        "Missed schedules",
        "កាលវិភាគដែលខកខាន",
        "If a start time was missed and startingDeadlineSeconds has passed, that run is counted as failed and skipped. If more than 100 schedules were missed in a row, the controller stops and logs an error; setting a startingDeadlineSeconds limits the counting window.",
        "បើពេលចាប់ផ្តើមត្រូវបានខកខាន ហើយ startingDeadlineSeconds បានកន្លងផុត ការដំណើរការនោះត្រូវបានរាប់ថាបរាជ័យ និងរំលង។ បើកាលវិភាគលើស 100 ត្រូវបានខកខានជាប់ៗគ្នា controller ឈប់ ហើយកត់ត្រាកំហុស៖ ការកំណត់ startingDeadlineSeconds ដាក់កម្រិតបង្អួចរាប់។",
      ),
      sec(
        "At most once is not guaranteed",
        "មិនធានាថាមួយដងយ៉ាងច្រើន",
        "The documentation says a job can occasionally be created twice or not at all, so jobs must be idempotent. concurrencyPolicy: Forbid skips a run while the previous Job is still running; Replace cancels the old one.",
        "ឯកសារនិយាយថាការងារអាចត្រូវបានបង្កើតពីរដង ឬមិនបង្កើតទាល់តែសោះក្នុងឱកាសខ្លះ ដូច្នេះការងារត្រូវ idempotent។ concurrencyPolicy: Forbid រំលងការដំណើរការពេល Job មុនកំពុងដំណើរការ៖ Replace លុបចោលការមុន។",
      ),
      sec(
        "Time zone warning",
        "ការព្រមានអំពីល្វែងម៉ោង",
        "Without spec.timeZone the schedule uses the kube-controller-manager time zone (often UTC). Do not put CRON_TZ or TZ inside spec.schedule: it is not supported and newer API versions reject it.",
        "បើគ្មាន spec.timeZone កាលវិភាគប្រើល្វែងម៉ោងរបស់ kube-controller-manager (ជាញឹកញាប់ UTC)។ កុំដាក់ CRON_TZ ឬ TZ ក្នុង spec.schedule៖ មិនគាំទ្រទេ ហើយកំណែ API ថ្មីៗបដិសេធវា។",
      ),
    ],
    ex: {
      code: 'apiVersion: batch/v1\nkind: CronJob\nmetadata:\n  name: report\nspec:\n  schedule: "0 2 * * 1-5"\n  timeZone: "Asia/Phnom_Penh"\n  concurrencyPolicy: Forbid\n  startingDeadlineSeconds: 300',
      note: [
        "02:00 on weekdays in Phnom Penh; a run that cannot start within 5 minutes is skipped.",
        "02:00 ថ្ងៃធ្វើការនៅភ្នំពេញ៖ ការដំណើរការដែលមិនអាចចាប់ផ្តើមក្នុង 5 នាទីត្រូវបានរំលង។",
      ],
    },
    refs: ["k8s-cronjob", "k8s-cronjob-task"],
    related: ["cron-vs-kubernetes-cronjob", "cron-time-zone-reference", "cron-job-misfire-reference"],
    kw: "concurrencyPolicy",
    check: () => "report".length <= 52,
  },
  "docker-cron-reference": {
    en: "Docker Cron Reference",
    kh: "ឯកសារយោង Docker Cron",
    ov: [
      "Docker has no built-in scheduler. Scheduled work runs from the host cron, from cron inside a container, from a scheduler container or from an orchestrator.",
      "Docker មិនមាន scheduler ដែលភ្ជាប់មកជាមួយទេ។ ការងារតាមកាលវិភាគដំណើរការពី cron របស់ host cron ក្នុង container container scheduler ឬ orchestrator។",
    ],
    use: ["Read it before putting cron in a container image.", "អានមុនដាក់ cron ក្នុង container image។"],
    limit: [
      "General guidance, not tied to one image. Debian and Alpine differ (cron vs busybox crond). Check the base image and the Docker version in use.",
      "ការណែនាំទូទៅ មិនភ្ជាប់ជាមួយ image មួយទេ។ Debian និង Alpine ខុសគ្នា (cron និង busybox crond)។ ពិនិត្យ base image និងកំណែ Docker ដែលកំពុងប្រើ។",
    ],
    ver: ["Docker Engine 27 documentation and Docker Compose v2, December 2026", "ឯកសារ Docker Engine 27 និង Docker Compose v2 ខែធ្នូ ២០២៦"],
    secs: [
      sec(
        "Four patterns",
        "គំរូបួន",
        "1) Host cron runs docker run --rm or docker exec. 2) Cron inside the app container (violates one process per container). 3) A dedicated scheduler container with the cron daemon in the foreground (cron -f). 4) Kubernetes CronJob or a scheduler such as Ofelia.",
        "1) cron របស់ host ដំណើរការ docker run --rm ឬ docker exec។ 2) cron ក្នុង container កម្មវិធី (រំលោភ process មួយក្នុងមួយ container)។ 3) container scheduler ដាច់ដោយឡែកជាមួយ cron daemon នៅ foreground (cron -f)។ 4) Kubernetes CronJob ឬ scheduler ដូចជា Ofelia។",
      ),
      sec(
        "Typical problems",
        "បញ្ហាទូទៅ",
        "Cron does not pass the container's environment variables to jobs; write them to a file at start. Job output goes nowhere unless redirected to /proc/1/fd/1 so docker logs shows it. The crontab file must end with a newline, have LF line endings (not CRLF) and mode 0644. The container time zone is UTC unless tzdata and TZ are set.",
        "Cron មិនបញ្ជូនអថេរបរិស្ថានរបស់ container ទៅការងារទេ៖ សរសេរវាទៅឯកសារពេលចាប់ផ្តើម។ លទ្ធផលការងារមិនទៅណាទេ លុះត្រាតែ redirect ទៅ /proc/1/fd/1 ដើម្បីឲ្យ docker logs បង្ហាញ។ ឯកសារ crontab ត្រូវបញ្ចប់ដោយបន្ទាត់ថ្មី មានចុងបន្ទាត់ LF (មិនមែន CRLF) និងសិទ្ធិ 0644។ ល្វែងម៉ោង container ជា UTC លុះត្រាតែកំណត់ tzdata និង TZ។",
      ),
      sec(
        "Overlap and restart",
        "ការជាន់គ្នា និងការ restart",
        "docker run --rm for each run starts a fresh container, so a stuck run is not cleaned up automatically: add --stop-timeout, a timeout in the script, and flock on the host. A restart policy does not re-run a missed schedule.",
        "docker run --rm សម្រាប់ការដំណើរការនីមួយៗចាប់ផ្តើម container ថ្មី ដូច្នេះការដំណើរការដែលជាប់មិនត្រូវបានសម្អាតដោយស្វ័យប្រវត្តិទេ៖ បន្ថែម --stop-timeout, timeout ក្នុងស្គ្រីប និង flock លើ host។ restart policy មិនដំណើរការកាលវិភាគដែលខកខានម្តងទៀតទេ។",
      ),
    ],
    ex: {
      code: "# host crontab: run a one-off container every night, never two at once\n30 1 * * * flock -n /run/lock/backup.lock docker run --rm -v app-data:/data:ro backup:latest >> /var/log/backup.log 2>&1",
      note: ["The lock keeps a slow run from overlapping the next night's run.", "សោការពារការដំណើរការយឺតមិនឲ្យជាន់ការដំណើរការយប់បន្ទាប់។"],
    },
    refs: ["docker-cli", "flock", "man-crontab-5"],
    related: ["cron-job-locking-reference", "kubernetes-cronjob-reference", "cron-docker-execution-error-analyzer"],
    kw: "environment",
    check: () => "/proc/1/fd/1".startsWith("/proc/1"),
  },
  "github-actions-schedule-reference": {
    en: "GitHub Actions Schedule Reference",
    kh: "ឯកសារយោងកាលវិភាគ GitHub Actions",
    ov: [
      "The schedule event runs a workflow on a cron expression. It is evaluated in UTC by default and has important limits.",
      "ព្រឹត្តិការណ៍ schedule ដំណើរការ workflow តាមកន្សោម cron។ វាត្រូវបានវាយតម្លៃជា UTC តាមលំនាំដើម ហើយមានដែនកំណត់សំខាន់ៗ។",
    ],
    use: ["Read it before moving a cron job to a workflow.", "អានមុនផ្លាស់ការងារ cron ទៅ workflow។"],
    limit: LIM_VENDOR,
    ver: [
      "GitHub Docs: events that trigger workflows, schedule, December 2026",
      "GitHub Docs៖ ព្រឹត្តិការណ៍ដែលបង្កើត workflow, schedule ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "Syntax",
        "វាក្យសម្ព័ន្ធ",
        "on: schedule: - cron: '30 5 * * 1-5'. Five fields, POSIX style; day names (MON) and ranges, lists and steps work. The shortest interval is every 5 minutes. Macros such as @daily and the characters ? L W # are not supported.",
        "on: schedule: - cron: '30 5 * * 1-5'។ ប្រាំវាល បែប POSIX៖ ឈ្មោះថ្ងៃ (MON) ជួរ បញ្ជី និងជំហានដំណើរការ។ ចន្លោះខ្លីបំផុតគឺរាល់ 5 នាទី។ Macro ដូច @daily និងតួអក្សរ ? L W # មិនគាំទ្រទេ។",
      ),
      sec(
        "Time zone and delays",
        "ល្វែងម៉ោង និងការពន្យារ",
        "Times are UTC unless the schedule entry sets timezone: with an IANA name such as Asia/Phnom_Penh. During periods of high load, especially at the start of the hour, a run can be delayed and occasionally dropped. Pick an odd minute such as 17 instead of 0.",
        "ម៉ោងជា UTC លុះត្រាតែធាតុ schedule កំណត់ timezone: ជាឈ្មោះ IANA ដូចជា Asia/Phnom_Penh។ ក្នុងអំឡុងបន្ទុកខ្ពស់ ជាពិសេសនៅដើមម៉ោង ការដំណើរការអាចត្រូវបានពន្យារ ហើយពេលខ្លះត្រូវបានលុប។ ជ្រើសនាទីសេសដូចជា 17 ជំនួស 0។",
      ),
      sec(
        "Where it runs",
        "ដំណើរការនៅឯណា",
        "A scheduled workflow runs from the latest commit of the default branch, and the file must exist there. In public repositories, scheduled workflows are disabled automatically after 60 days without repository activity; re-enable them in the Actions tab.",
        "workflow តាមកាលវិភាគដំណើរការពី commit ចុងក្រោយនៃ branch លំនាំដើម ហើយឯកសារត្រូវមាននៅទីនោះ។ ក្នុង repository សាធារណៈ workflow តាមកាលវិភាគត្រូវបានបិទដោយស្វ័យប្រវត្តិក្រោយ 60 ថ្ងៃដោយគ្មានសកម្មភាព repository៖ បើកវាម្តងទៀតក្នុងផ្ទាំង Actions។",
      ),
    ],
    ex: {
      code: "on:\n  schedule:\n    - cron: '17 1 * * *'   # 01:17 UTC every day\n  workflow_dispatch:       # lets you also run it by hand",
      note: [
        "01:17 UTC is 08:17 in Phnom Penh. workflow_dispatch gives a manual test button.",
        "01:17 UTC គឺ 08:17 នៅភ្នំពេញ។ workflow_dispatch ផ្តល់ប៊ូតុងសាកល្បងដោយដៃ។",
      ],
    },
    refs: ["github-actions-schedule", "man-crontab-5"],
    related: ["gitlab-ci-schedule-reference", "cron-time-zone-reference", "cron-execution-frequency-reference"],
    kw: "delayed",
    check: () => (1 + 7) % 24 === 8,
  },
  "gitlab-ci-schedule-reference": {
    en: "GitLab CI Schedule Reference",
    kh: "ឯកសារយោងកាលវិភាគ GitLab CI",
    ov: [
      "GitLab pipeline schedules start a pipeline on a cron pattern that you set in the project settings, with a time zone.",
      "កាលវិភាគ pipeline របស់ GitLab ចាប់ផ្តើម pipeline តាមគំរូ cron ដែលអ្នកកំណត់ក្នុងការកំណត់គម្រោង ជាមួយល្វែងម៉ោង។",
    ],
    use: [
      "Read it to set up nightly pipelines and to understand why they start a little late.",
      "អានដើម្បីកំណត់ pipeline ពេលយប់ និងយល់ថាហេតុអ្វីវាចាប់ផ្តើមយឺតបន្តិច។",
    ],
    limit: LIM_VENDOR,
    ver: ["GitLab 17 documentation: pipeline schedules, December 2026", "ឯកសារ GitLab 17៖ កាលវិភាគ pipeline ខែធ្នូ ២០២៦"],
    secs: [
      sec(
        "Where the schedule lives",
        "កាលវិភាគស្ថិតនៅឯណា",
        "The schedule is not in .gitlab-ci.yml. Create it under Build > Pipeline schedules with a description, a cron pattern, a time zone, a target branch and optional variables. The pipeline is created as the schedule owner.",
        "កាលវិភាគមិនស្ថិតក្នុង .gitlab-ci.yml ទេ។ បង្កើតវាក្រោម Build > Pipeline schedules ជាមួយការពិពណ៌នា គំរូ cron ល្វែងម៉ោង branch គោលដៅ និងអថេរស្រេចចិត្ត។ pipeline ត្រូវបានបង្កើតជាម្ចាស់កាលវិភាគ។",
      ),
      sec(
        "Limits",
        "ដែនកំណត់",
        "A scheduler worker checks for due schedules on its own cron (by default every 10 minutes, at minute 3, 13, 23 and so on), so the real start can be later than the pattern; administrators also set the shortest allowed interval. If the owner leaves the project, the schedule needs a new owner.",
        "កម្មករកាលវិភាគត្រួតពិនិត្យកាលវិភាគដល់ពេលតាម cron ផ្ទាល់ខ្លួន (លំនាំដើមរាល់ 10 នាទី នៅនាទី 3, 13, 23 ។ល។) ដូច្នេះការចាប់ផ្តើមពិតអាចយឺតជាងគំរូ៖ អ្នកគ្រប់គ្រងក៏កំណត់ចន្លោះខ្លីបំផុតដែលអនុញ្ញាតដែរ។ បើម្ចាស់ចាកចេញពីគម្រោង កាលវិភាគត្រូវការម្ចាស់ថ្មី។",
      ),
      sec(
        "Detecting a scheduled run",
        "ការរកឃើញការដំណើរការតាមកាលវិភាគ",
        'Use rules: - if: $CI_PIPELINE_SOURCE == "schedule" to run a job only in scheduled pipelines, and the opposite condition to skip it.',
        'ប្រើ rules: - if: $CI_PIPELINE_SOURCE == "schedule" ដើម្បីដំណើរការការងារតែក្នុង pipeline តាមកាលវិភាគ និងលក្ខខណ្ឌផ្ទុយដើម្បីរំលង។',
      ),
    ],
    ex: {
      code: 'nightly-scan:\n  rules:\n    - if: $CI_PIPELINE_SOURCE == "schedule"\n  script:\n    - ./scan.sh',
      note: ["The job exists only in pipelines started by a schedule.", "ការងារមានតែក្នុង pipeline ដែលចាប់ផ្តើមដោយកាលវិភាគ។"],
    },
    refs: ["gitlab-pipeline-schedules"],
    related: ["github-actions-schedule-reference", "jenkins-cron-reference", "cron-time-zone-reference"],
    kw: "owner",
    check: () => "schedule" === "schedule",
  },
  "jenkins-cron-reference": {
    en: "Jenkins Cron Reference",
    kh: "ឯកសារយោង Jenkins Cron",
    ov: [
      "Jenkins build triggers use a cron-like syntax with five fields, the H hash character and an optional TZ line.",
      "ការជំរុញ build របស់ Jenkins ប្រើវាក្យសម្ព័ន្ធដូច cron ជាមួយប្រាំវាល តួអក្សរ hash H និងបន្ទាត់ TZ ស្រេចចិត្ត។",
    ],
    use: ["Read it to use H correctly and to write Pipeline triggers.", "អានដើម្បីប្រើ H ឲ្យត្រឹមត្រូវ និងសរសេរ trigger របស់ Pipeline។"],
    limit: LIM_VENDOR,
    ver: [
      "Jenkins 2.4xx LTS Pipeline syntax and trigger help, December 2026",
      "Jenkins 2.4xx LTS វាក្យសម្ព័ន្ធ Pipeline និងជំនួយ trigger ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "The H symbol",
        "និមិត្តសញ្ញា H",
        "H takes a hash of the job name and picks a stable value in the field's range, so many jobs written as H H * * * do not all start together. Ranges work: H(0-29)/10 or H H(9-16)/2 * * 1-5. Use H instead of 0 in every shared Jenkins.",
        "H យក hash នៃឈ្មោះការងារ ហើយជ្រើសតម្លៃស្ថិរភាពក្នុងជួរនៃវាល ដូច្នេះការងារច្រើនដែលសរសេរជា H H * * * មិនចាប់ផ្តើមជាមួយគ្នាទេ។ ជួរដំណើរការ៖ H(0-29)/10 ឬ H H(9-16)/2 * * 1-5។ ប្រើ H ជំនួស 0 ក្នុង Jenkins ដែលចែករំលែកគ្រប់ទី។",
      ),
      sec(
        "Pipeline syntax",
        "វាក្យសម្ព័ន្ធ Pipeline",
        "In a declarative Pipeline: triggers { cron('H 4 * * 1-5') }. pollSCM('H/5 * * * *') is a different trigger that checks the repository for changes. The schedule runs in the controller's time zone; add a first line TZ=Asia/Phnom_Penh to change it.",
        "ក្នុង Pipeline បែប declarative៖ triggers { cron('H 4 * * 1-5') }។ pollSCM('H/5 * * * *') គឺជា trigger ផ្សេងដែលពិនិត្យ repository សម្រាប់ការផ្លាស់ប្តូរ។ កាលវិភាគដំណើរការក្នុងល្វែងម៉ោងរបស់ controller៖ បន្ថែមបន្ទាត់ទីមួយ TZ=Asia/Phnom_Penh ដើម្បីប្តូរ។",
      ),
      sec(
        "Macros",
        "Macro",
        "@yearly, @annually, @monthly, @weekly, @daily, @midnight and @hourly are accepted and are turned into an H-based expression (so @daily does not mean exactly 00:00).",
        "@yearly, @annually, @monthly, @weekly, @daily, @midnight និង @hourly ត្រូវបានទទួល ហើយប្តូរទៅជាកន្សោមផ្អែកលើ H (ដូច្នេះ @daily មិនមានន័យ 00:00 ពិតប្រាកដទេ)។",
      ),
    ],
    ex: {
      code: "triggers {\n  cron('TZ=Asia/Phnom_Penh\\nH 2 * * 1-5')\n}",
      note: [
        "Once a night between 02:00 and 02:59 Phnom Penh time on weekdays; the exact minute is fixed per job.",
        "ម្តងក្នុងមួយយប់ចន្លោះ 02:00 ដល់ 02:59 ម៉ោងភ្នំពេញថ្ងៃធ្វើការ៖ នាទីពិតថេរតាមការងារនីមួយៗ។",
      ],
    },
    refs: ["jenkins-cron"],
    related: ["cron-special-characters-reference", "gitlab-ci-schedule-reference", "github-actions-schedule-reference"],
    kw: "hash",
    check: () => "H 2 * * 1-5".split(" ").length === 5,
  },
  "aws-eventbridge-scheduler-reference": {
    en: "AWS EventBridge Scheduler Reference",
    kh: "ឯកសារយោង AWS EventBridge Scheduler",
    ov: [
      "EventBridge rules and EventBridge Scheduler start targets on a cron expression, a rate expression or a one-time at expression.",
      "EventBridge rules និង EventBridge Scheduler ចាប់ផ្តើម target តាមកន្សោម cron កន្សោម rate ឬកន្សោម at ម្តងតែមួយ។",
    ],
    use: [
      "Read it before writing cron(...) for Lambda, ECS or Step Functions.",
      "អានមុនសរសេរ cron(...) សម្រាប់ Lambda, ECS ឬ Step Functions។",
    ],
    limit: LIM_VENDOR,
    ver: [
      "Amazon EventBridge and EventBridge Scheduler user guides, December 2026",
      "មគ្គុទ្ទេសក៍អ្នកប្រើ Amazon EventBridge និង EventBridge Scheduler ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "cron(...)",
        "cron(...)",
        "cron(Minutes Hours Day-of-month Month Day-of-week Year): six fields, all required. One of day-of-month or day-of-week must be ?. Day-of-week 1-7 is SUN-SAT. L, W and # are supported. Year 1970-2199. Example: cron(0 8 ? * MON-FRI *).",
        "cron(Minutes Hours Day-of-month Month Day-of-week Year)៖ ប្រាំមួយវាល ត្រូវការទាំងអស់។ មួយក្នុងចំណោមថ្ងៃនៃខែ ឬថ្ងៃនៃសប្តាហ៍ត្រូវជា ?។ ថ្ងៃនៃសប្តាហ៍ 1-7 គឺ SUN-SAT។ គាំទ្រ L, W និង #។ ឆ្នាំ 1970-2199។ ឧទាហរណ៍៖ cron(0 8 ? * MON-FRI *)។",
      ),
      sec(
        "rate(...) and at(...)",
        "rate(...) និង at(...)",
        "rate(5 minutes), rate(1 hour), rate(7 days): the value is a positive integer and the unit is singular for 1 and plural otherwise; the minimum is one minute. EventBridge Scheduler also has at(2026-12-31T23:00:00) for a single run.",
        "rate(5 minutes), rate(1 hour), rate(7 days)៖ តម្លៃជាចំនួនគត់វិជ្ជមាន ហើយឯកតាជាឯកវចនៈសម្រាប់ 1 និងពហុវចនៈក្រៅពីនោះ៖ អប្បបរមាមួយនាទី។ EventBridge Scheduler ក៏មាន at(2026-12-31T23:00:00) សម្រាប់ការដំណើរការតែមួយដង។",
      ),
      sec(
        "Rules versus Scheduler",
        "Rules និង Scheduler",
        "Classic EventBridge rules evaluate schedules in UTC and have no flexible window. EventBridge Scheduler lets you pick a time zone (with daylight saving handling), a flexible time window and retries, and is the recommended service for new schedules. Delivery is at least once.",
        "EventBridge rules បុរាណវាយតម្លៃកាលវិភាគជា UTC ហើយគ្មានបង្អួចបត់បែនទេ។ EventBridge Scheduler អនុញ្ញាតឲ្យជ្រើសល្វែងម៉ោង (ជាមួយការដោះស្រាយម៉ោងរដូវក្តៅ) បង្អួចពេលបត់បែន និងការព្យាយាមឡើងវិញ ហើយជាសេវាដែលបានណែនាំសម្រាប់កាលវិភាគថ្មី។ ការបញ្ជូនយ៉ាងហោចណាស់មួយដង។",
      ),
    ],
    ex: {
      code: "cron(0 12 ? * MON-FRI *)   12:00 UTC on weekdays\ncron(15 10 L * ? *)       10:15 UTC on the last day of every month\nrate(15 minutes)",
      note: ["In every cron(...) one day field is ? and the year is the last field.", "ក្នុង cron(...) នីមួយៗ វាលថ្ងៃមួយជា ? ហើយឆ្នាំជាវាលចុងក្រោយ។"],
    },
    refs: ["eventbridge-schedule", "eventbridge-cron"],
    related: ["quartz-cron-reference", "cron-special-characters-reference", "cron-job-retry-reference"],
    kw: "rate",
    check: () => "cron(0 12 ? * MON-FRI *)".slice(5, -1).split(" ").length === 6,
  },
  "azure-ncrontab-reference": {
    en: "Azure NCRONTAB Reference",
    kh: "ឯកសារយោង Azure NCRONTAB",
    ov: [
      "Azure Functions timer triggers use NCRONTAB: a six-field cron expression with seconds first.",
      "timer trigger របស់ Azure Functions ប្រើ NCRONTAB៖ កន្សោម cron ប្រាំមួយវាលដែលវិនាទីនៅមុន។",
    ],
    use: ["Read it before you write a TimerTrigger schedule.", "អានមុនសរសេរកាលវិភាគ TimerTrigger។"],
    limit: LIM_VENDOR,
    ver: [
      "Azure Functions timer trigger documentation (runtime v4), December 2026",
      "ឯកសារ timer trigger របស់ Azure Functions (runtime v4) ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "Format",
        "ទម្រង់",
        "{second} {minute} {hour} {day} {month} {day-of-week}. 0 */5 * * * * runs every five minutes on second 0. A common mistake is writing a five-field crontab expression, which is rejected or read wrongly.",
        "{second} {minute} {hour} {day} {month} {day-of-week}។ 0 */5 * * * * ដំណើរការរាល់ប្រាំនាទីនៅវិនាទី 0។ កំហុសទូទៅគឺសរសេរកន្សោម crontab ប្រាំវាល ដែលត្រូវបានបដិសេធ ឬអានខុស។",
      ),
      sec(
        "Time zone",
        "ល្វែងម៉ោង",
        "The default is UTC. On a Windows plan set the app setting WEBSITE_TIME_ZONE; on Linux set TZ (IANA names). Daylight saving time then applies to the schedule.",
        "លំនាំដើមគឺ UTC។ លើផែនការ Windows កំណត់ការកំណត់កម្មវិធី WEBSITE_TIME_ZONE៖ លើ Linux កំណត់ TZ (ឈ្មោះ IANA)។ បន្ទាប់មកម៉ោងរដូវក្តៅអនុវត្តលើកាលវិភាគ។",
      ),
      sec(
        "Scale-out and app settings",
        "Scale-out និងការកំណត់កម្មវិធី",
        "Only one instance runs a timer at a time, using a singleton lock in storage. Put the expression in an app setting and refer to it as %MY_SCHEDULE% to change it without a deployment. Avoid runOnStartup in production.",
        "មាន instance តែមួយដែលដំណើរការ timer ក្នុងមួយពេល ដោយប្រើ singleton lock ក្នុង storage។ ដាក់កន្សោមក្នុងការកំណត់កម្មវិធី ហើយយោងវាជា %MY_SCHEDULE% ដើម្បីប្តូរដោយគ្មាន deployment។ ជៀសវាង runOnStartup ក្នុង production។",
      ),
    ],
    ex: {
      code: '[Function("Nightly")]\npublic void Run([TimerTrigger("0 30 2 * * 1-5")] TimerInfo timer) { ... }',
      note: ["02:30:00 on weekdays in the function app's time zone.", "02:30:00 ថ្ងៃធ្វើការតាមល្វែងម៉ោងរបស់ function app។"],
    },
    refs: ["azure-ncrontab"],
    related: ["spring-scheduler-reference", "quartz-cron-reference", "cron-time-zone-reference"],
    kw: "singleton",
    check: () => "0 30 2 * * 1-5".split(" ").length === 6,
  },
  "google-cloud-scheduler-reference": {
    en: "Google Cloud Scheduler Reference",
    kh: "ឯកសារយោង Google Cloud Scheduler",
    ov: [
      "Cloud Scheduler is a managed cron service that sends an HTTP request, a Pub/Sub message or an App Engine request on a unix-cron schedule.",
      "Cloud Scheduler គឺជាសេវា cron គ្រប់គ្រងដោយ Google ដែលផ្ញើសំណើ HTTP សារ Pub/Sub ឬសំណើ App Engine តាមកាលវិភាគ unix-cron។",
    ],
    use: [
      "Read it when you schedule Cloud Run, Cloud Functions or any HTTP endpoint.",
      "អានពេលអ្នកកំណត់កាលវិភាគ Cloud Run, Cloud Functions ឬ HTTP endpoint ណាមួយ។",
    ],
    limit: LIM_VENDOR,
    ver: ["Cloud Scheduler documentation: cron job schedules, December 2026", "ឯកសារ Cloud Scheduler៖ កាលវិភាគការងារ cron ខែធ្នូ ២០២៦"],
    secs: [
      sec(
        "Schedule and zone",
        "កាលវិភាគ និងល្វែងម៉ោង",
        "Standard five-field unix-cron plus a time zone chosen from the tz database. The legacy App Engine syntax every 5 minutes is also accepted. Each job has one schedule.",
        "unix-cron ស្តង់ដារប្រាំវាល បូកល្វែងម៉ោងដែលជ្រើសពីមូលដ្ឋានទិន្នន័យ tz។ វាក្យសម្ព័ន្ធ App Engine ចាស់ every 5 minutes ក៏ត្រូវបានទទួលដែរ។ ការងារនីមួយៗមានកាលវិភាគមួយ។",
      ),
      sec(
        "Retries and delivery",
        "ការព្យាយាមឡើងវិញ និងការបញ្ជូន",
        "Delivery is at least once, so the target must be idempotent. The retry configuration has retryCount, maxRetryDuration, minBackoffDuration, maxBackoffDuration and maxDoublings. A job whose target keeps failing is retried, not disabled.",
        "ការបញ្ជូនយ៉ាងហោចណាស់មួយដង ដូច្នេះ target ត្រូវ idempotent។ ការកំណត់ retry មាន retryCount, maxRetryDuration, minBackoffDuration, maxBackoffDuration និង maxDoublings។ ការងារដែល target បរាជ័យជាប់ៗត្រូវបានព្យាយាមឡើងវិញ មិនត្រូវបានបិទទេ។",
      ),
      sec(
        "Authentication",
        "ការផ្ទៀងផ្ទាត់",
        "For Google APIs (*.googleapis.com) use an OAuth token with a service account; for other targets such as Cloud Run, Cloud Functions or your own endpoint use an OIDC token. Never put a secret in the URL.",
        "សម្រាប់ Google API (*.googleapis.com) ប្រើ OAuth token ជាមួយ service account៖ សម្រាប់ target ផ្សេងដូចជា Cloud Run, Cloud Functions ឬ endpoint ផ្ទាល់ខ្លួន ប្រើ OIDC token។ កុំដាក់អាថ៌កំបាំងក្នុង URL ជាដាច់ខាត។",
      ),
    ],
    ex: {
      code: 'gcloud scheduler jobs create http nightly \\\n  --schedule="0 2 * * *" --time-zone="Asia/Phnom_Penh" \\\n  --uri="https://example.com/run" --http-method=POST',
      note: ["A job that calls an endpoint at 02:00 Phnom Penh time every night.", "ការងារដែលហៅ endpoint នៅម៉ោង 02:00 ម៉ោងភ្នំពេញរៀងរាល់យប់។"],
    },
    refs: ["cloud-scheduler", "cloud-run-jobs-schedule"],
    related: ["aws-eventbridge-scheduler-reference", "cron-job-retry-reference", "cron-time-zone-reference"],
    kw: "idempotent",
    check: () => "0 2 * * *".split(" ").length === 5,
  },
  "postgresql-pg-cron-reference": {
    en: "PostgreSQL pg_cron Reference",
    kh: "ឯកសារយោង PostgreSQL pg_cron",
    ov: [
      "pg_cron is a PostgreSQL extension that runs SQL commands on a cron schedule from inside the database.",
      "pg_cron គឺជាផ្នែកបន្ថែមរបស់ PostgreSQL ដែលដំណើរការពាក្យបញ្ជា SQL តាមកាលវិភាគ cron ពីក្នុងមូលដ្ឋានទិន្នន័យ។",
    ],
    use: [
      "Read it for nightly VACUUM, partition maintenance and data retention jobs.",
      "អានសម្រាប់ VACUUM ពេលយប់ ការថែទាំ partition និងការងារកំណត់រយៈពេលរក្សាទិន្នន័យ។",
    ],
    limit: LIM_VENDOR,
    ver: ["pg_cron 1.6 README and PostgreSQL 16, December 2026", "pg_cron 1.6 README និង PostgreSQL 16 ខែធ្នូ ២០២៦"],
    secs: [
      sec(
        "Setup",
        "ការដំឡើង",
        "Add pg_cron to shared_preload_libraries, set cron.database_name, restart PostgreSQL, then run CREATE EXTENSION pg_cron in that database. Managed services (RDS, Cloud SQL, Azure) expose it through parameter groups or flags.",
        "បន្ថែម pg_cron ទៅ shared_preload_libraries កំណត់ cron.database_name restart PostgreSQL រួចដំណើរការ CREATE EXTENSION pg_cron ក្នុងមូលដ្ឋានទិន្នន័យនោះ។ សេវាគ្រប់គ្រង (RDS, Cloud SQL, Azure) បើកវាតាមរយៈ parameter group ឬ flag។",
      ),
      sec(
        "Scheduling",
        "ការកំណត់កាលវិភាគ",
        "SELECT cron.schedule('nightly-vacuum', '0 3 * * *', 'VACUUM ANALYZE');  The schedule is standard five-field cron (plus the $ for the last day of the month and a seconds form such as '30 seconds' in recent versions). Times are in GMT unless cron.timezone is set in versions that have it. cron.unschedule('nightly-vacuum') removes a job; cron.schedule_in_database targets another database.",
        "SELECT cron.schedule('nightly-vacuum', '0 3 * * *', 'VACUUM ANALYZE');  កាលវិភាគជា cron ស្តង់ដារប្រាំវាល (បូក $ សម្រាប់ថ្ងៃចុងខែ និងទម្រង់វិនាទីដូច '30 seconds' ក្នុងកំណែថ្មីៗ)។ ម៉ោងជា GMT លុះត្រាតែកំណត់ cron.timezone ក្នុងកំណែដែលមាន។ cron.unschedule('nightly-vacuum') លុបការងារ៖ cron.schedule_in_database កំណត់គោលដៅមូលដ្ឋានទិន្នន័យផ្សេង។",
      ),
      sec(
        "Observing",
        "ការតាមដាន",
        "cron.job lists jobs; cron.job_run_details records status, start and end, and return message for each run. Clean that table regularly because it grows without limit by default.",
        "cron.job រាយការងារ៖ cron.job_run_details កត់ត្រាស្ថានភាព ការចាប់ផ្តើម និងបញ្ចប់ និងសារត្រឡប់សម្រាប់ការដំណើរការនីមួយៗ។ សម្អាតតារាងនោះជាប្រចាំព្រោះវាធំឡើងគ្មានកំណត់តាមលំនាំដើម។",
      ),
    ],
    ex: {
      code: "SELECT cron.schedule('purge-old-sessions', '15 3 * * *',\n  $$DELETE FROM sessions WHERE expires_at < now() - interval '30 days'$$);",
      note: [
        "A destructive job: run the SELECT version first and keep a backup.",
        "ការងារបំផ្លាញទិន្នន័យ៖ ដំណើរការកំណែ SELECT ជាមុន ហើយរក្សាការបម្រុងទុក។",
      ],
    },
    refs: ["pg-cron"],
    related: ["mysql-event-scheduler-reference", "oracle-dbms-scheduler-reference", "cron-job-logging-reference"],
    kw: "cron.job_run_details",
    check: () => "15 3 * * *".split(" ").length === 5,
  },
  "mysql-event-scheduler-reference": {
    en: "MySQL Event Scheduler Reference",
    kh: "ឯកសារយោង MySQL Event Scheduler",
    ov: [
      "The MySQL Event Scheduler runs SQL statements on a schedule defined by CREATE EVENT. It does not use cron syntax.",
      "MySQL Event Scheduler ដំណើរការសេចក្តីថ្លែង SQL តាមកាលវិភាគដែលកំណត់ដោយ CREATE EVENT។ វាមិនប្រើវាក្យសម្ព័ន្ធ cron ទេ។",
    ],
    use: [
      "Read it when you maintain tables, archives or summaries inside MySQL or MariaDB.",
      "អានពេលអ្នកថែទាំតារាង បណ្ណសារ ឬសេចក្តីសង្ខេបក្នុង MySQL ឬ MariaDB។",
    ],
    limit: LIM_VENDOR,
    ver: [
      "MySQL 8.4 reference manual: Event Scheduler, MariaDB 11 events, December 2026",
      "សៀវភៅណែនាំ MySQL 8.4៖ Event Scheduler, MariaDB 11 events ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "Switch and privilege",
        "កុងតាក់ និងសិទ្ធិ",
        "The scheduler runs only when event_scheduler is ON (SET GLOBAL event_scheduler = ON, or in my.cnf). Creating events needs the EVENT privilege on the schema.",
        "scheduler ដំណើរការតែពេល event_scheduler ជា ON (SET GLOBAL event_scheduler = ON ឬក្នុង my.cnf)។ ការបង្កើត event ត្រូវការសិទ្ធិ EVENT លើ schema។",
      ),
      sec(
        "Syntax",
        "វាក្យសម្ព័ន្ធ",
        "CREATE EVENT name ON SCHEDULE EVERY 1 DAY STARTS '2026-01-16 03:00:00' DO statement; or AT timestamp for a single run. ON COMPLETION PRESERVE keeps a one-time event after it ran. There are no weekday or month-end expressions: compute them in the statement with a WHERE or IF.",
        "CREATE EVENT name ON SCHEDULE EVERY 1 DAY STARTS '2026-01-16 03:00:00' DO statement៖ ឬ AT timestamp សម្រាប់ការដំណើរការតែមួយដង។ ON COMPLETION PRESERVE រក្សា event ម្តងតែមួយក្រោយវាបានដំណើរការ។ មិនមានកន្សោមថ្ងៃធ្វើការ ឬចុងខែទេ៖ គណនាក្នុងសេចក្តីថ្លែងដោយ WHERE ឬ IF។",
      ),
      sec(
        "Time zone and replication",
        "ល្វែងម៉ោង និង replication",
        "Times use the session time zone in effect when the event is created or altered. Events are not run on a replica unless enabled there, and on a source/replica pair they are marked so they do not run twice.",
        "ម៉ោងប្រើល្វែងម៉ោង session ដែលមានពេលបង្កើត ឬកែ event។ event មិនដំណើរការលើ replica លុះត្រាតែបើកនៅទីនោះ ហើយលើគូ source/replica ពួកវាត្រូវបានសម្គាល់ដើម្បីកុំឲ្យដំណើរការពីរដង។",
      ),
    ],
    ex: {
      code: "CREATE EVENT purge_logs\n  ON SCHEDULE EVERY 1 DAY STARTS '2026-01-16 03:00:00'\n  DO DELETE FROM app_log WHERE created_at < NOW() - INTERVAL 90 DAY LIMIT 10000;",
      note: [
        "LIMIT keeps each run short; the DELETE is destructive and must be tested with a SELECT first.",
        "LIMIT រក្សាការដំណើរការនីមួយៗខ្លី៖ DELETE បំផ្លាញទិន្នន័យ ហើយត្រូវសាកល្បងដោយ SELECT ជាមុន។",
      ],
    },
    refs: ["mysql-events"],
    related: ["postgresql-pg-cron-reference", "oracle-dbms-scheduler-reference", "cron-vs-quartz-scheduler"],
    kw: "privilege",
    check: () => "EVERY 1 DAY".includes("EVERY"),
  },
  "oracle-dbms-scheduler-reference": {
    en: "Oracle DBMS_SCHEDULER Reference",
    kh: "ឯកសារយោង Oracle DBMS_SCHEDULER",
    ov: [
      "DBMS_SCHEDULER is Oracle Database's job scheduler. Schedules use a calendar syntax, not cron.",
      "DBMS_SCHEDULER គឺជា job scheduler របស់ Oracle Database។ កាលវិភាគប្រើវាក្យសម្ព័ន្ធប្រតិទិន មិនមែន cron ទេ។",
    ],
    use: ["Read it before translating a cron schedule to an Oracle job.", "អានមុនបកប្រែកាលវិភាគ cron ទៅជាការងារ Oracle។"],
    limit: LIM_VENDOR,
    ver: [
      "Oracle Database 19c/23ai Administrator's Guide: scheduling jobs, December 2026",
      "មគ្គុទ្ទេសក៍អ្នកគ្រប់គ្រង Oracle Database 19c/23ai៖ ការកំណត់កាលវិភាគការងារ ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "Calendar syntax",
        "វាក្យសម្ព័ន្ធប្រតិទិន",
        "repeat_interval is a calendaring string such as FREQ=DAILY; BYHOUR=2; BYMINUTE=0; BYSECOND=0 or FREQ=WEEKLY; BYDAY=MON,WED. It is close to iCalendar RRULE and more expressive than cron (last weekday, week numbers).",
        "repeat_interval គឺជាខ្សែប្រតិទិនដូចជា FREQ=DAILY; BYHOUR=2; BYMINUTE=0; BYSECOND=0 ឬ FREQ=WEEKLY; BYDAY=MON,WED។ វាស្រដៀង iCalendar RRULE ហើយបញ្ចេញមតិបានច្រើនជាង cron (ថ្ងៃធ្វើការចុងក្រោយ លេខសប្តាហ៍)។",
      ),
      sec(
        "Creating a job",
        "ការបង្កើតការងារ",
        "DBMS_SCHEDULER.CREATE_JOB with job_name, job_type (PLSQL_BLOCK, STORED_PROCEDURE, EXECUTABLE), job_action, start_date (its time zone becomes the job's), repeat_interval and enabled. Needs the CREATE JOB privilege.",
        "DBMS_SCHEDULER.CREATE_JOB ជាមួយ job_name, job_type (PLSQL_BLOCK, STORED_PROCEDURE, EXECUTABLE), job_action, start_date (ល្វែងម៉ោងរបស់វាក្លាយជារបស់ការងារ) repeat_interval និង enabled។ ត្រូវការសិទ្ធិ CREATE JOB។",
      ),
      sec(
        "Monitoring",
        "ការតាមដាន",
        "DBA_SCHEDULER_JOBS shows state and next run; DBA_SCHEDULER_JOB_RUN_DETAILS shows status, errors and run duration. DBMS_SCHEDULER.RUN_JOB tests a job at once.",
        "DBA_SCHEDULER_JOBS បង្ហាញស្ថានភាព និងការដំណើរការបន្ទាប់៖ DBA_SCHEDULER_JOB_RUN_DETAILS បង្ហាញស្ថានភាព កំហុស និងរយៈពេលដំណើរការ។ DBMS_SCHEDULER.RUN_JOB សាកល្បងការងារភ្លាមៗ។",
      ),
    ],
    ex: {
      code: "BEGIN\n  DBMS_SCHEDULER.CREATE_JOB(\n    job_name => 'NIGHTLY_STATS', job_type => 'PLSQL_BLOCK',\n    job_action => 'BEGIN DBMS_STATS.GATHER_SCHEMA_STATS(''APP''); END;',\n    start_date => SYSTIMESTAMP,\n    repeat_interval => 'FREQ=DAILY;BYHOUR=2;BYMINUTE=0;BYSECOND=0',\n    enabled => TRUE);\nEND;",
      note: ["Equivalent to the cron expression 0 2 * * * in the database time zone.", "សមមូលនឹងកន្សោម cron 0 2 * * * ក្នុងល្វែងម៉ោងមូលដ្ឋានទិន្នន័យ។"],
    },
    refs: ["oracle-scheduler"],
    related: ["postgresql-pg-cron-reference", "mysql-event-scheduler-reference", "windows-task-scheduler-reference"],
    kw: "calendar",
    check: () => "FREQ=DAILY;BYHOUR=2".includes("BYHOUR=2"),
  },
};
