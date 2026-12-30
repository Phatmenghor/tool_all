/* Reference pages, part 1: cron syntax, fields, special characters, environment, time zones and the Linux service. */
import { sec, type RefDef } from "../core/c-learn";

const VER_MAN: [string, string] = [
  "man-pages crontab(5) and cron(8) (Vixie cron lineage: ISC cron 4.1, Debian cron 3.0pl1, cronie 1.7), December 2026",
  "ទំព័រ man crontab(5) និង cron(8) (ពូជ Vixie cron៖ ISC cron 4.1, Debian cron 3.0pl1, cronie 1.7) ខែធ្នូ ២០២៦",
];
const Y: [string, string] = ["yes", "បាទ/ចាស"];
const N: [string, string] = ["no", "ទេ"];
const LIM_MAN: [string, string] = [
  "Covers the Vixie-family cron found on Linux and BSD. Quartz, Spring, cloud and CI schedulers differ and have their own pages. Details vary slightly between cron, cronie and BSD cron: check man crontab on your system.",
  "គ្របដណ្តប់ cron ក្នុងគ្រួសារ Vixie នៅលើ Linux និង BSD។ Quartz, Spring, cloud និង CI scheduler ខុសគ្នា ហើយមានទំព័រផ្ទាល់ខ្លួន។ ព័ត៌មានលម្អិតខុសគ្នាបន្តិចរវាង cron, cronie និង BSD cron៖ សូមពិនិត្យ man crontab នៅលើប្រព័ន្ធរបស់អ្នក។",
];

export const REFS_A: Record<string, RefDef> = {
  "cron-reference": {
    en: "Cron Reference",
    kh: "ឯកសារយោង Cron",
    ov: [
      "Cron is the classic Unix scheduler: a daemon that wakes every minute and starts the commands whose schedule matches the current time.",
      "Cron គឺជា scheduler បុរាណរបស់ Unix៖ daemon ដែលភ្ញាក់រៀងរាល់នាទី ហើយចាប់ផ្តើមពាក្យបញ្ជាដែលកាលវិភាគត្រូវនឹងពេលវេលាបច្ចុប្បន្ន។",
    ],
    use: [
      "Read it for the big picture before you write a crontab: how jobs are found, run and reported.",
      "អានដើម្បីយល់ទូទៅមុនសរសេរ crontab៖ របៀបរកឃើញ ដំណើរការ និងរាយការណ៍ការងារ។",
    ],
    limit: LIM_MAN,
    ver: VER_MAN,
    secs: [
      sec(
        "How cron works",
        "របៀបដែល cron ដំណើរការ",
        "The daemon reads the system crontab (/etc/crontab), the drop-in directory /etc/cron.d and one crontab per user, then checks once a minute whether any entry matches. A match starts the command with /bin/sh. The finest granularity is one minute.",
        "daemon អាន crontab ប្រព័ន្ធ (/etc/crontab) ថតបន្ថែម /etc/cron.d និង crontab មួយក្នុងមួយអ្នកប្រើ ហើយពិនិត្យម្តងក្នុងមួយនាទីថាមានធាតុណាត្រូវគ្នា។ ពេលត្រូវគ្នា វាចាប់ផ្តើមពាក្យបញ្ជាដោយ /bin/sh។ ភាពល្អិតបំផុតគឺមួយនាទី។",
      ),
      sec(
        "Where the files live",
        "ឯកសារស្ថិតនៅឯណា",
        "User crontabs are in /var/spool/cron/crontabs (Debian, Ubuntu) or /var/spool/cron (RHEL, Fedora) and are edited only with crontab -e. /etc/crontab and /etc/cron.d/* have an extra user column. /etc/cron.hourly, daily, weekly and monthly hold scripts run by run-parts.",
        "crontab របស់អ្នកប្រើនៅ /var/spool/cron/crontabs (Debian, Ubuntu) ឬ /var/spool/cron (RHEL, Fedora) ហើយកែតែដោយ crontab -e។ /etc/crontab និង /etc/cron.d/* មានជួរអ្នកប្រើបន្ថែម។ /etc/cron.hourly, daily, weekly និង monthly ផ្ទុកស្គ្រីបដែលដំណើរការដោយ run-parts។",
      ),
      sec(
        "Output and mail",
        "លទ្ធផល និងសំបុត្រ",
        "Anything a job writes to standard output or standard error is mailed to the owner (or to MAILTO). With no mail system the output is lost, so redirect it to a log file: command >> /var/log/job.log 2>&1.",
        "អ្វីដែលការងារសរសេរទៅ standard output ឬ standard error ត្រូវផ្ញើសំបុត្រទៅម្ចាស់ (ឬ MAILTO)។ បើគ្មានប្រព័ន្ធសំបុត្រ លទ្ធផលបាត់ ដូច្នេះត្រូវ redirect ទៅឯកសារកំណត់ហេតុ៖ command >> /var/log/job.log 2>&1។",
      ),
      sec(
        "What cron does not do",
        "អ្វីដែល cron មិនធ្វើ",
        "Cron does not run missed jobs when the machine was off (use anacron or a systemd timer with Persistent=true), does not prevent overlapping runs (use flock) and does not retry failures.",
        "Cron មិនដំណើរការការងារដែលខកខានពេលម៉ាស៊ីនបិទទេ (ប្រើ anacron ឬ systemd timer ជាមួយ Persistent=true) មិនការពារការដំណើរការជាន់គ្នាទេ (ប្រើ flock) ហើយមិនព្យាយាមម្តងទៀតពេលបរាជ័យទេ។",
      ),
    ],
    ex: {
      code: "# m  h  dom mon dow  command\n30 2  *   *   *    /usr/local/bin/backup.sh >> /var/log/backup.log 2>&1",
      note: [
        "Runs the backup every day at 02:30 server time and keeps the output in a log file.",
        "ដំណើរការបម្រុងទុកជារៀងរាល់ថ្ងៃនៅម៉ោង 02:30 តាមម៉ោងម៉ាស៊ីន ហើយរក្សាលទ្ធផលក្នុងឯកសារកំណត់ហេតុ។",
      ],
    },
    refs: ["man-crontab-5", "man-cron-8", "man-crontab-1"],
    related: ["crontab-reference", "cron-field-reference", "anacron-reference"],
    kw: "anacron",
    check: () => "30 2 * * *".split(" ").length === 5,
  },
  "crontab-reference": {
    en: "Crontab Reference",
    kh: "ឯកសារយោង Crontab",
    ov: [
      "A crontab is the file that lists cron jobs: schedule lines, optional NAME=value environment lines and comments.",
      "crontab គឺជាឯកសារដែលរាយការងារ cron៖ បន្ទាត់កាលវិភាគ បន្ទាត់បរិស្ថាន NAME=value ស្រេចចិត្ត និងមតិយោបល់។",
    ],
    use: [
      "Read it to write a valid crontab file and to know the differences between the user, system and cron.d formats.",
      "អានដើម្បីសរសេរឯកសារ crontab ត្រឹមត្រូវ និងដឹងភាពខុសគ្នារវាងទម្រង់អ្នកប្រើ ប្រព័ន្ធ និង cron.d។",
    ],
    limit: LIM_MAN,
    ver: VER_MAN,
    secs: [
      sec(
        "Line formats",
        "ទម្រង់បន្ទាត់",
        "A user crontab line is: minute hour day-of-month month day-of-week command. The system crontab (/etc/crontab) and files in /etc/cron.d add a user name before the command. Blank lines and lines starting with # are ignored; a comment cannot follow a job on the same line.",
        "បន្ទាត់ crontab របស់អ្នកប្រើគឺ៖ នាទី ម៉ោង ថ្ងៃនៃខែ ខែ ថ្ងៃនៃសប្តាហ៍ ពាក្យបញ្ជា។ crontab ប្រព័ន្ធ (/etc/crontab) និងឯកសារក្នុង /etc/cron.d បន្ថែមឈ្មោះអ្នកប្រើមុនពាក្យបញ្ជា។ បន្ទាត់ទទេ និងបន្ទាត់ចាប់ផ្តើមដោយ # ត្រូវបានមិនអើពើ ហើយមតិយោបល់មិនអាចនៅបន្ទាប់ការងារក្នុងបន្ទាត់ដូចគ្នាទេ។",
      ),
      sec(
        "The percent sign",
        "សញ្ញាភាគរយ",
        "In the command part an unescaped % is turned into a newline and everything after the first % is sent to the command as standard input. Write \\% for a literal percent, which matters for date +%F and similar.",
        "ក្នុងផ្នែកពាក្យបញ្ជា % ដែលមិនមាន escape ត្រូវបានប្តូរទៅជាបន្ទាត់ថ្មី ហើយអ្វីៗក្រោម % ដំបូងត្រូវបានផ្ញើទៅពាក្យបញ្ជាជា standard input។ សរសេរ \\% សម្រាប់ភាគរយពិត ដែលសំខាន់សម្រាប់ date +%F និងស្រដៀងគ្នា។",
      ),
      sec(
        "Trailing newline and permissions",
        "បន្ទាត់ថ្មីចុងក្រោយ និងសិទ្ធិ",
        "The last line must end with a newline: crontab refuses a file that is cut off (new crontab file is missing newline before EOF), and a file placed directly in /etc/cron.d without it may be ignored. Files in /etc/cron.d must be owned by root and not writable by group or others.",
        "បន្ទាត់ចុងក្រោយត្រូវបញ្ចប់ដោយបន្ទាត់ថ្មី៖ crontab បដិសេធឯកសារដែលកាត់ខ្លី (new crontab file is missing newline before EOF) ហើយឯកសារដែលដាក់ក្នុង /etc/cron.d ដោយគ្មានវាអាចត្រូវបានមិនអើពើ។ ឯកសារក្នុង /etc/cron.d ត្រូវជារបស់ root និងមិនអាចសរសេរដោយក្រុម ឬអ្នកដទៃ។",
      ),
      sec(
        "Editing safely",
        "កែសម្រួលដោយសុវត្ថិភាព",
        "Use crontab -e (it validates before installing), crontab -l to list and crontab file to install from a file. crontab -r removes the whole crontab with no confirmation; crontab -ri asks first on most systems.",
        "ប្រើ crontab -e (វាផ្ទៀងផ្ទាត់មុនដំឡើង) crontab -l ដើម្បីបង្ហាញ និង crontab file ដើម្បីដំឡើងពីឯកសារ។ crontab -r លុប crontab ទាំងមូលដោយគ្មានការបញ្ជាក់ ហើយ crontab -ri សួរមុននៅលើប្រព័ន្ធភាគច្រើន។",
      ),
    ],
    ex: {
      code: "SHELL=/bin/bash\nPATH=/usr/local/bin:/usr/bin:/bin\nMAILTO=ops@example.com\n\n# daily dump with a date in the file name (note the escaped percent signs)\n15 3 * * * /usr/bin/pg_dump app > /var/backups/app-$(date +\\%F).sql\n",
      note: [
        "Environment lines come first; the percent signs in date are escaped so cron does not cut the command.",
        "បន្ទាត់បរិស្ថានមកមុន ហើយសញ្ញាភាគរយក្នុង date ត្រូវបាន escape ដើម្បីកុំឲ្យ cron កាត់ពាក្យបញ្ជា។",
      ],
    },
    refs: ["man-crontab-5", "man-crontab-1"],
    related: ["cron-reference", "cron-environment-variable-reference", "linux-cron-command-reference"],
    kw: "percent",
    check: () => "date +\\%F".includes("\\%"),
  },
  "cron-expression-syntax-reference": {
    en: "Cron Expression Syntax Reference",
    kh: "ឯកសារយោងវាក្យសម្ព័ន្ធកន្សោម Cron",
    ov: [
      "A cron expression is a short string of fields separated by spaces that describes when a job runs. The standard form has five fields.",
      "កន្សោម cron គឺជាខ្សែអក្សរខ្លីនៃវាលដែលបំបែកដោយចន្លោះ ដែលពិពណ៌នាពេលដែលការងារដំណើរការ។ ទម្រង់ស្តង់ដារមានប្រាំវាល។",
    ],
    use: [
      "Read it to decode or write an expression and to learn how the dialects differ in field count.",
      "អានដើម្បីបកស្រាយ ឬសរសេរកន្សោម និងដឹងពីរបៀបដែល dialect ខុសគ្នាក្នុងចំនួនវាល។",
    ],
    limit: [
      "The five-field part follows crontab(5). The dialect table summarises other systems; each system's own documentation is the authority.",
      "ផ្នែកប្រាំវាលតាម crontab(5)។ តារាង dialect សង្ខេបប្រព័ន្ធផ្សេងទៀត ហើយឯកសាររបស់ប្រព័ន្ធនីមួយៗជាអាជ្ញាធរ។",
    ],
    ver: [
      "crontab(5), Quartz 2.3 CronTrigger tutorial, Spring Framework 6.x CronExpression, EventBridge and Azure documentation, December 2026",
      "crontab(5), មេរៀន Quartz 2.3 CronTrigger, Spring Framework 6.x CronExpression, ឯកសារ EventBridge និង Azure ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "The five standard fields",
        "វាលស្តង់ដារទាំងប្រាំ",
        "minute (0-59), hour (0-23), day of month (1-31), month (1-12 or JAN-DEC), day of week (0-7 or SUN-SAT, where 0 and 7 are Sunday). Each field accepts a number, *, a list a,b, a range a-b and a step */n or a-b/n.",
        "នាទី (0-59) ម៉ោង (0-23) ថ្ងៃនៃខែ (1-31) ខែ (1-12 ឬ JAN-DEC) ថ្ងៃនៃសប្តាហ៍ (0-7 ឬ SUN-SAT ដែល 0 និង 7 ជាថ្ងៃអាទិត្យ)។ វាលនីមួយៗទទួលលេខ * បញ្ជី a,b ជួរ a-b និងជំហាន */n ឬ a-b/n។",
      ),
      sec(
        "Day of month and day of week together",
        "ថ្ងៃនៃខែ និងថ្ងៃនៃសប្តាហ៍ជាមួយគ្នា",
        "In Vixie cron, when both day fields are restricted (neither starts with *), the job runs when either one matches. 0 0 13 * 5 runs on every 13th and on every Friday, not only on Friday the 13th. Quartz does not combine them and requires ? in one of the two. Spring requires both to match, so 0 0 0 13 * FRI (seconds first) is only Friday the 13th.",
        "ក្នុង Vixie cron ពេលវាលថ្ងៃទាំងពីរត្រូវបានកំណត់ (មិនមានវាលណាចាប់ផ្តើមដោយ *) ការងារដំណើរការពេលវាលមួយក្នុងចំណោមពីរត្រូវគ្នា។ 0 0 13 * 5 ដំណើរការរៀងរាល់ថ្ងៃទី 13 និងរៀងរាល់ថ្ងៃសុក្រ មិនមែនតែថ្ងៃសុក្រទី 13 ទេ។ Quartz មិនបញ្ចូលវាលទាំងពីរទេ ហើយតម្រូវឲ្យមាន ? ក្នុងវាលមួយ។ Spring តម្រូវឲ្យវាលទាំងពីរត្រូវគ្នា ដូច្នេះ 0 0 0 13 * FRI (វិនាទីមុនគេ) គឺតែថ្ងៃសុក្រទី 13។",
      ),
      sec(
        "Dialects by field count",
        "Dialect តាមចំនួនវាល",
        "5 fields: Vixie cron, Kubernetes, GitHub Actions, GitLab, Jenkins, Google Cloud Scheduler. 6 fields with seconds first: Spring, Azure NCRONTAB, Quartz without year. 6 fields with year last: AWS EventBridge. 7 fields: Quartz with year.",
        "5 វាល៖ Vixie cron, Kubernetes, GitHub Actions, GitLab, Jenkins, Google Cloud Scheduler។ 6 វាលដែលវិនាទីមុន៖ Spring, Azure NCRONTAB, Quartz គ្មានឆ្នាំ។ 6 វាលដែលឆ្នាំចុងក្រោយ៖ AWS EventBridge។ 7 វាល៖ Quartz មានឆ្នាំ។",
      ),
    ],
    ex: {
      code: "*/15 9-17 * * MON-FRI\n= every 15 minutes, between 09:00 and 17:45, Monday to Friday",
      note: ["The hour range 9-17 includes hour 17, so the last run is 17:45.", "ជួរម៉ោង 9-17 រួមទាំងម៉ោង 17 ដូច្នេះការដំណើរការចុងក្រោយគឺ 17:45។"],
    },
    table: {
      title: ["Dialects at a glance", "Dialect ក្នុងមួយភ្លែត"],
      head: [
        ["System", "ប្រព័ន្ធ"],
        ["Fields", "វាល"],
        ["Order", "លំដាប់វាល"],
        ["Notes", "កំណត់ចំណាំ"],
      ],
      rows: [
        ["Vixie cron", "5", "m h dom mon dow", ["OR rule for the two day fields", "ច្បាប់ OR សម្រាប់វាលថ្ងៃទាំងពីរ"]],
        ["Quartz", "6-7", "s m h dom mon dow [year]", ["? L W # supported, dow 1-7 = SUN-SAT", "គាំទ្រ ? L W # dow 1-7 = SUN-SAT"]],
        ["Spring @Scheduled", "6", "s m h dom mon dow", ["zone attribute, no year", "មាន attribute zone គ្មានឆ្នាំ"]],
        ["AWS EventBridge", "6", "m h dom mon dow year", ["one of dom/dow must be ?", "dom/dow មួយត្រូវជា ?"]],
        ["Azure NCRONTAB", "6", "s m h dom mon dow", ["seconds first", "វិនាទីមុន"]],
      ],
    },
    refs: ["man-crontab-5", "quartz-crontrigger", "spring-cronexpression", "eventbridge-cron", "azure-ncrontab"],
    related: ["cron-field-reference", "cron-special-characters-reference", "quartz-cron-reference"],
    kw: "dialect",
    check: () => "*/15 9-17 * * MON-FRI".split(" ").length === 5 && 17 * 60 + 45 > 17 * 60,
  },
  "cron-field-reference": {
    en: "Cron Field Reference",
    kh: "ឯកសារយោងវាល Cron",
    ov: [
      "A reference of every cron field: allowed values, names and what each position means in the standard five-field form and in the extended forms.",
      "ឯកសារយោងនៃវាល cron នីមួយៗ៖ តម្លៃដែលអនុញ្ញាត ឈ្មោះ និងអត្ថន័យនៃទីតាំងនីមួយៗក្នុងទម្រង់ប្រាំវាលស្តង់ដារ និងទម្រង់បន្ថែម។",
    ],
    use: ["Read it when a value is rejected as out of range.", "អានពេលតម្លៃត្រូវបានបដិសេធថាក្រៅជួរ។"],
    limit: LIM_MAN,
    ver: VER_MAN,
    secs: [
      sec(
        "Allowed values",
        "តម្លៃដែលអនុញ្ញាត",
        "Minute 0-59; hour 0-23; day of month 1-31; month 1-12 or JAN-DEC; day of week 0-7 or SUN-SAT (0 and 7 are both Sunday). Names are case-insensitive. Seconds (extended forms) 0-59 and year (Quartz 1970-2099, EventBridge 1970-2199).",
        "នាទី 0-59 ម៉ោង 0-23 ថ្ងៃនៃខែ 1-31 ខែ 1-12 ឬ JAN-DEC ថ្ងៃនៃសប្តាហ៍ 0-7 ឬ SUN-SAT (0 និង 7 ទាំងពីរជាថ្ងៃអាទិត្យ)។ ឈ្មោះមិនប្រកាន់អក្សរធំតូច។ វិនាទី (ទម្រង់បន្ថែម) 0-59 និងឆ្នាំ (Quartz 1970-2099, EventBridge 1970-2199)។",
      ),
      sec(
        "Day of week numbering differs",
        "ការដាក់លេខថ្ងៃនៃសប្តាហ៍ខុសគ្នា",
        "Vixie cron, Spring and Kubernetes count Sunday as 0 (or 7). Quartz and AWS EventBridge count 1 = Sunday to 7 = Saturday. Use names (MON-FRI) to avoid mistakes when you move an expression between systems.",
        "Vixie cron, Spring និង Kubernetes រាប់ថ្ងៃអាទិត្យជា 0 (ឬ 7)។ Quartz និង AWS EventBridge រាប់ 1 = អាទិត្យ ដល់ 7 = សៅរ៍។ ប្រើឈ្មោះ (MON-FRI) ដើម្បីជៀសវាងកំហុសពេលផ្លាស់ប្តូរកន្សោមរវាងប្រព័ន្ធ។",
      ),
      sec(
        "Months and days that do not exist",
        "ខែ និងថ្ងៃដែលមិនមាន",
        "A day-of-month of 31 simply does not fire in months with fewer days, and 29 February fires only in leap years. Cron does not move such runs to the last day of the month; use L (Quartz, Spring) or a guard in the script.",
        "ថ្ងៃទី 31 មិនដំណើរការក្នុងខែដែលមានថ្ងៃតិចជាងនេះ ហើយ 29 កុម្ភៈដំណើរការតែក្នុងឆ្នាំបង្គ្រប់។ Cron មិនផ្លាស់ទីការដំណើរការទាំងនេះទៅថ្ងៃចុងខែទេ ប្រើ L (Quartz, Spring) ឬការត្រួតពិនិត្យក្នុងស្គ្រីប។",
      ),
    ],
    ex: {
      code: "0 0 31 * *   # only Jan, Mar, May, Jul, Aug, Oct, Dec\n0 0 29 2 *   # only in leap years (2028, 2032 ...)",
      note: ["Both are valid; they simply skip the months or years that lack the day.", "ទាំងពីរត្រឹមត្រូវ ប៉ុន្តែរំលងខែ ឬឆ្នាំដែលគ្មានថ្ងៃនោះ។"],
    },
    table: {
      title: ["Field ranges", "ជួរនៃវាល"],
      head: [
        ["Field", "វាល"],
        ["Range", "ជួរ"],
        ["Names", "ឈ្មោះ"],
      ],
      rows: [
        [["minute", "នាទី"], "0-59", "-"],
        [["hour", "ម៉ោង"], "0-23", "-"],
        [["day of month", "ថ្ងៃនៃខែ"], "1-31", "-"],
        [["month", "ខែ"], "1-12", "JAN-DEC"],
        [["day of week", "ថ្ងៃនៃសប្តាហ៍"], "0-7", "SUN-SAT"],
      ],
    },
    refs: ["man-crontab-5", "quartz-crontrigger", "eventbridge-cron"],
    related: ["cron-expression-syntax-reference", "cron-special-characters-reference", "cron-range-reference"],
    kw: "leap",
    check: () => new Date(Date.UTC(2028, 1, 29)).getUTCDate() === 29 && new Date(Date.UTC(2027, 1, 29)).getUTCMonth() === 2,
  },
  "cron-special-characters-reference": {
    en: "Cron Special Characters Reference",
    kh: "ឯកសារយោងតួអក្សរពិសេស Cron",
    ov: [
      "The characters * , - / are in every cron. Quartz, Spring and EventBridge add ? L W and #, and Jenkins adds H.",
      "តួអក្សរ * , - / មានក្នុង cron ទាំងអស់។ Quartz, Spring និង EventBridge បន្ថែម ? L W និង # ហើយ Jenkins បន្ថែម H។",
    ],
    use: ["Read it to see which characters your scheduler accepts.", "អានដើម្បីដឹងថាតួអក្សរណាដែល scheduler របស់អ្នកទទួល។"],
    limit: [
      "Support differs per system and version. A character that works in Quartz is usually an error in Vixie cron.",
      "ការគាំទ្រខុសគ្នាតាមប្រព័ន្ធ និងកំណែ។ តួអក្សរដែលដំណើរការក្នុង Quartz ជាធម្មតាជាកំហុសក្នុង Vixie cron។",
    ],
    ver: [
      "crontab(5), Quartz 2.3 tutorial, Spring 6 CronExpression, EventBridge, Jenkins help text, December 2026",
      "crontab(5), មេរៀន Quartz 2.3, Spring 6 CronExpression, EventBridge, អត្ថបទជំនួយ Jenkins ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "Universal characters",
        "តួអក្សរសកល",
        "* every value; , a list (1,15); - a range (9-17); / a step (*/10 or 0-30/10). These four work in every dialect covered here.",
        "* គ្រប់តម្លៃ , បញ្ជី (1,15) - ជួរ (9-17) / ជំហាន (*/10 ឬ 0-30/10)។ ទាំងបួននេះដំណើរការក្នុង dialect ទាំងអស់ដែលគ្របដណ្តប់នៅទីនេះ។",
      ),
      sec(
        "Quartz, Spring and EventBridge",
        "Quartz, Spring និង EventBridge",
        "? means no specific value and is used in day-of-month or day-of-week; L is last (last day of month, or 6L = last Friday in Quartz numbering); W is the nearest weekday (15W); LW is the last weekday of the month; # is the nth weekday (6#3 = third Friday in Quartz). Spring 5.3+ supports L, W and # too.",
        "? មានន័យថាគ្មានតម្លៃជាក់លាក់ ហើយប្រើក្នុងថ្ងៃនៃខែ ឬថ្ងៃនៃសប្តាហ៍ L គឺចុងក្រោយ (ថ្ងៃចុងខែ ឬ 6L = ថ្ងៃសុក្រចុងក្រោយតាមលេខ Quartz) W គឺថ្ងៃធ្វើការជិតបំផុត (15W) LW គឺថ្ងៃធ្វើការចុងក្រោយនៃខែ # គឺថ្ងៃធ្វើការទី n (6#3 = ថ្ងៃសុក្រទីបីក្នុង Quartz)។ Spring 5.3+ ក៏គាំទ្រ L, W និង # ដែរ។",
      ),
      sec(
        "Jenkins H",
        "H របស់ Jenkins",
        "H means a hash of the job name, so jobs spread their start across the range instead of all starting at minute 0: H H * * * runs once a day at a stable but arbitrary time, H(0-29)/10 steps inside the first half hour.",
        "H មានន័យថា hash នៃឈ្មោះការងារ ដូច្នេះការងារបែងចែកការចាប់ផ្តើមក្នុងជួរ ជាជាងចាប់ផ្តើមទាំងអស់នៅនាទី 0៖ H H * * * ដំណើរការម្តងក្នុងមួយថ្ងៃនៅពេលស្ថិរភាពប៉ុន្តែតាមអំពើចិត្ត H(0-29)/10 ជំហានក្នុងកន្លះម៉ោងដំបូង។",
      ),
      sec(
        "Not portable",
        "មិនអាចចល័តបាន",
        "Vixie cron has no ?, L, W, # or H. Do not paste a Quartz expression into a crontab; convert it first and check the result for lost meaning.",
        "Vixie cron មិនមាន ? L W # ឬ H ទេ។ កុំបិទភ្ជាប់កន្សោម Quartz ទៅក្នុង crontab៖ បម្លែងវាជាមុន ហើយពិនិត្យលទ្ធផលសម្រាប់អត្ថន័យដែលបាត់។",
      ),
    ],
    ex: {
      code: "0 0 12 ? * 6L     Quartz: noon on the last Friday of every month\n0 0 12 L * ?      Quartz: noon on the last day of every month\nH 4 * * 1-5       Jenkins: once between 04:00 and 04:59 on weekdays",
      note: ["Each line uses a character that plain cron rejects.", "បន្ទាត់នីមួយៗប្រើតួអក្សរដែល cron ធម្មតាបដិសេធ។"],
    },
    table: {
      title: ["Support matrix", "តារាងការគាំទ្រ"],
      head: [["Char", "តួអក្សរ"], "Vixie cron", "Quartz", "Spring", "EventBridge", "Jenkins"],
      rows: [
        ["* , - /", Y, Y, Y, Y, Y],
        ["?", N, Y, Y, Y, N],
        ["L W #", N, Y, ["yes (5.3+)", "បាទ/ចាស (5.3+)"], Y, N],
        ["H", N, N, N, N, Y],
      ],
    },
    refs: ["man-crontab-5", "quartz-crontrigger", "spring-cronexpression", "eventbridge-cron", "jenkins-cron"],
    related: ["quartz-cron-reference", "cron-wildcard-reference", "jenkins-cron-reference"],
    kw: "hash",
    check: () => ["*", ",", "-", "/"].every((c) => "*/15 9-17 1,2 * *".includes(c)),
  },
  "cron-wildcard-reference": {
    en: "Cron Wildcard Reference",
    kh: "ឯកសារយោង Wildcard របស់ Cron",
    ov: [
      "The wildcard * matches every allowed value of its field. ? is its Quartz and EventBridge cousin for the two day fields.",
      "Wildcard * ត្រូវនឹងគ្រប់តម្លៃដែលអនុញ្ញាតនៃវាលរបស់វា។ ? គឺជាសាច់ញាតិរបស់វាក្នុង Quartz និង EventBridge សម្រាប់វាលថ្ងៃទាំងពីរ។",
    ],
    use: ["Read it to understand what * * * * * and * 5 * * * really do.", "អានដើម្បីយល់ថា * * * * * និង * 5 * * * ពិតជាធ្វើអ្វី។"],
    limit: LIM_MAN,
    ver: VER_MAN,
    secs: [
      sec(
        "Meaning of *",
        "អត្ថន័យនៃ *",
        "* means first-last: every minute, every hour, every day and so on. * * * * * runs every minute. A * in a lower field with a fixed higher field is a common trap: * 5 * * * runs every minute of the hour 05:00 to 05:59, 60 times, not once.",
        "* មានន័យថាទីមួយ-ចុងក្រោយ៖ រាល់នាទី រាល់ម៉ោង រាល់ថ្ងៃ ហើយបន្តទៀត។ * * * * * ដំណើរការរាល់នាទី។ * ក្នុងវាលទាបជាមួយវាលខ្ពស់ថេរជាអន្ទាក់ទូទៅ៖ * 5 * * * ដំណើរការរាល់នាទីនៃម៉ោង 05:00 ដល់ 05:59 ចំនួន 60 ដង មិនមែនម្តងទេ។",
      ),
      sec(
        "Wildcard and the day rule",
        "Wildcard និងច្បាប់ថ្ងៃ",
        "In Vixie cron a day field that starts with * counts as unrestricted. 0 0 * * 1 runs only on Mondays; 0 0 1 * * only on the 1st; 0 0 1 * 1 on the 1st and on Mondays (OR).",
        "ក្នុង Vixie cron វាលថ្ងៃដែលចាប់ផ្តើមដោយ * រាប់ថាមិនកំណត់។ 0 0 * * 1 ដំណើរការតែថ្ងៃច័ន្ទ 0 0 1 * * តែថ្ងៃទី 1 0 0 1 * 1 ថ្ងៃទី 1 និងថ្ងៃច័ន្ទ (OR)។",
      ),
      sec(
        "Question mark",
        "សញ្ញាសួរ",
        "In Quartz and EventBridge you may not restrict both day fields: put ? in the one you do not use (0 0 12 * * ? or 0 0 12 ? * MON). Spring accepts ? as an alias of * in those two fields.",
        "ក្នុង Quartz និង EventBridge អ្នកមិនអាចកំណត់វាលថ្ងៃទាំងពីរទេ៖ ដាក់ ? ក្នុងវាលដែលមិនប្រើ (0 0 12 * * ? ឬ 0 0 12 ? * MON)។ Spring ទទួល ? ជាឈ្មោះជំនួសនៃ * ក្នុងវាលទាំងពីរនោះ។",
      ),
    ],
    ex: {
      code: "* * * * *      60 runs per hour, 1,440 per day\n* 5 * * *      60 runs, all between 05:00 and 05:59\n0 5 * * *      1 run at 05:00",
      note: ["The difference between the second and third line is the most frequent mistake.", "ភាពខុសគ្នារវាងបន្ទាត់ទីពីរ និងទីបីគឺជាកំហុសញឹកញាប់បំផុត។"],
    },
    refs: ["man-crontab-5", "quartz-crontrigger"],
    related: ["cron-special-characters-reference", "cron-step-value-reference", "cron-execution-frequency-reference"],
    kw: "trap",
    check: () => 60 * 1 === 60 && 24 * 60 === 1440,
  },
  "cron-range-reference": {
    en: "Cron Range Reference",
    kh: "ឯកសារយោងជួររបស់ Cron",
    ov: [
      "A range a-b matches every value from a to b, both included. It can be combined with a step (a-b/n) and with lists.",
      "ជួរ a-b ត្រូវនឹងគ្រប់តម្លៃពី a ដល់ b រួមទាំងពីរ។ វាអាចផ្សំជាមួយជំហាន (a-b/n) និងបញ្ជី។",
    ],
    use: ["Read it for work hours, weekdays and other windows.", "អានសម្រាប់ម៉ោងធ្វើការ ថ្ងៃធ្វើការ និងបង្អួចផ្សេងទៀត។"],
    limit: LIM_MAN,
    ver: VER_MAN,
    secs: [
      sec(
        "Inclusive ends",
        "ចុងបញ្ចូលរួម",
        "9-17 in the hour field means 09:00 up to and including 17:59. For a window that ends at 17:00 write minutes carefully: 0-59 */15 9-16 plus a separate 0 17 entry, or accept the last run at 17:45.",
        "9-17 ក្នុងវាលម៉ោងមានន័យថា 09:00 រហូតដល់ និងរួមទាំង 17:59។ សម្រាប់បង្អួចដែលបញ្ចប់ម៉ោង 17:00 សូមសរសេរនាទីដោយប្រុងប្រយ័ត្ន៖ */15 9-16 បូកធាតុ 0 17 ដាច់ដោយឡែក ឬទទួលយកការដំណើរការចុងក្រោយ 17:45។",
      ),
      sec(
        "Wrap-around ranges",
        "ជួរបង្វិលជុំ",
        "Vixie cron does not accept a range that goes backwards such as 22-2 (the crontab is rejected). Write two ranges instead: 22-23,0-2. Some other schedulers accept wrap-around; do not assume it.",
        "Vixie cron មិនទទួលជួរដែលថយក្រោយដូចជា 22-2 ទេ (crontab ត្រូវបានបដិសេធ)។ សរសេរពីរជួរជំនួស៖ 22-23,0-2។ scheduler ផ្សេងខ្លះទទួលការបង្វិលជុំ កុំសន្មតថាដូច្នេះ។",
      ),
      sec(
        "Weekday ranges",
        "ជួរថ្ងៃធ្វើការ",
        "1-5 or MON-FRI means Monday to Friday in Vixie cron and Spring. In Quartz and EventBridge numbers are shifted (2-6 = Monday to Friday), so prefer MON-FRI.",
        "1-5 ឬ MON-FRI មានន័យថាច័ន្ទដល់សុក្រក្នុង Vixie cron និង Spring។ ក្នុង Quartz និង EventBridge លេខត្រូវបានប្តូរ (2-6 = ច័ន្ទដល់សុក្រ) ដូច្នេះគួរប្រើ MON-FRI។",
      ),
    ],
    ex: {
      code: "0 9-17 * * 1-5     on the hour from 09:00 to 17:00, Monday to Friday\n0 22-23,0-2 * * *  every hour from 22:00 to 02:59",
      note: ["The second line is the safe way to write a night window.", "បន្ទាត់ទីពីរជាវិធីសុវត្ថិភាពក្នុងការសរសេរបង្អួចពេលយប់។"],
    },
    refs: ["man-crontab-5", "quartz-crontrigger"],
    related: ["cron-wildcard-reference", "cron-step-value-reference", "cron-field-reference"],
    kw: "wrap",
    check: () => Array.from({ length: 9 }, (_, i) => 9 + i).length === 9,
  },
  "cron-step-value-reference": {
    en: "Cron Step Value Reference",
    kh: "ឯកសារយោងតម្លៃជំហានរបស់ Cron",
    ov: [
      "A step /n takes every n-th value of a range or of the whole field: */15 is 0,15,30,45 in the minute field.",
      "ជំហាន /n យករាល់តម្លៃទី n នៃជួរ ឬនៃវាលទាំងមូល៖ */15 គឺ 0,15,30,45 ក្នុងវាលនាទី។",
    ],
    use: ["Read it before using */n with a number that does not divide the field evenly.", "អានមុនប្រើ */n ជាមួយលេខដែលមិនចែកវាលស្មើ។"],
    limit: [
      "Vixie cron semantics. Quartz starts a step at the given start value (5/20 = 5,25,45) and some systems differ for steps such as 3/10; test on your scheduler.",
      "និយមន័យ Vixie cron។ Quartz ចាប់ផ្តើមជំហានពីតម្លៃចាប់ផ្តើមដែលបានផ្តល់ (5/20 = 5,25,45) ហើយប្រព័ន្ធខ្លះខុសគ្នាសម្រាប់ជំហានដូច 3/10៖ សូមសាកល្បងលើ scheduler របស់អ្នក។",
    ],
    ver: VER_MAN,
    secs: [
      sec(
        "Steps restart every cycle",
        "ជំហានចាប់ផ្តើមឡើងវិញរាល់វដ្ត",
        "Steps count from the start of the field, not from the last run. */25 in minutes gives 0 and 25 and 50, then restarts at the next hour: the gap between 50 and 00 is only 10 minutes. */7 gives 0,7,...,56 and then 0 again after 4 minutes.",
        "ជំហានរាប់ពីដើមវាល មិនមែនពីការដំណើរការចុងក្រោយទេ។ */25 ក្នុងនាទីផ្តល់ 0 និង 25 និង 50 រួចចាប់ផ្តើមឡើងវិញម៉ោងបន្ទាប់៖ គម្លាតរវាង 50 និង 00 មានតែ 10 នាទី។ */7 ផ្តល់ 0,7,...,56 រួចត្រលប់ទៅ 0 វិញក្រោយ 4 នាទី។",
      ),
      sec(
        "Steps of a range",
        "ជំហាននៃជួរ",
        "a-b/n starts at a: 10-40/10 is 10,20,30,40. A step after a single number (5/15) is accepted by Quartz and Spring but not by every crontab implementation.",
        "a-b/n ចាប់ផ្តើមនៅ a៖ 10-40/10 គឺ 10,20,30,40។ ជំហានបន្ទាប់ពីលេខតែមួយ (5/15) ត្រូវបានទទួលដោយ Quartz និង Spring ប៉ុន្តែមិនមែនគ្រប់ crontab implementation ទេ។",
      ),
      sec(
        "Every N days and every N hours",
        "រាល់ N ថ្ងៃ និងរាល់ N ម៉ោង",
        "*/2 in day of month means the 1st,3rd,5th... and resets each month, so it is not an exact every-other-day schedule: 31 January and 1 February are both selected. For a true interval use a script that checks a timestamp or a systemd timer with OnUnitActiveSec.",
        "*/2 ក្នុងថ្ងៃនៃខែមានន័យថាថ្ងៃទី 1,3,5... ហើយកំណត់ឡើងវិញរៀងរាល់ខែ ដូច្នេះវាមិនមែនកាលវិភាគរាល់ពីរថ្ងៃយ៉ាងត្រឹមត្រូវទេ៖ 31 មករា និង 1 កុម្ភៈត្រូវបានជ្រើសទាំងពីរ។ សម្រាប់ចន្លោះពេលពិតប្រាកដ ប្រើស្គ្រីបដែលពិនិត្យ timestamp ឬ systemd timer ជាមួយ OnUnitActiveSec។",
      ),
    ],
    ex: {
      code: "*/25 * * * *   minutes 0, 25, 50 of every hour (gaps 25, 25, 10)\n0 */6 * * *    00:00, 06:00, 12:00, 18:00",
      note: [
        "The uneven gap in the first line is the reason to avoid steps that do not divide 60.",
        "គម្លាតមិនស្មើក្នុងបន្ទាត់ទីមួយជាហេតុផលដែលត្រូវជៀសវាងជំហានដែលមិនចែក 60។",
      ],
    },
    refs: ["man-crontab-5", "quartz-crontrigger", "systemd-timer"],
    related: ["cron-range-reference", "cron-wildcard-reference", "cron-execution-frequency-reference"],
    kw: "restart",
    check: () => {
      const m = Array.from({ length: 60 }, (_, i) => i).filter((i) => i % 25 === 0);
      return m.join() === "0,25,50";
    },
  },
  "cron-macro-reference": {
    en: "Cron Macro Reference",
    kh: "ឯកសារយោង Macro របស់ Cron",
    ov: [
      "Macros are readable shortcuts that replace the five fields: @hourly, @daily, @weekly, @monthly, @yearly and @reboot.",
      "Macro គឺជាផ្លូវកាត់ដែលអានបានងាយ ជំនួសវាលទាំងប្រាំ៖ @hourly, @daily, @weekly, @monthly, @yearly និង @reboot។",
    ],
    use: ["Read it to know the exact expression behind each macro.", "អានដើម្បីដឹងកន្សោមពិតនៅពីក្រោយ macro នីមួយៗ។"],
    limit: [
      "Macros come from Vixie cron and are accepted by cron, cronie, Kubernetes, Spring and Jenkins; GitHub Actions and Quartz do not accept them. @reboot depends on the daemon and does not exist in every implementation.",
      "Macro មកពី Vixie cron ហើយត្រូវបានទទួលដោយ cron, cronie, Kubernetes, Spring និង Jenkins៖ GitHub Actions និង Quartz មិនទទួលទេ។ @reboot ពឹងលើ daemon ហើយមិនមានក្នុង implementation ទាំងអស់ទេ។",
    ],
    ver: VER_MAN,
    secs: [
      sec(
        "The table",
        "តារាង",
        "@yearly or @annually = 0 0 1 1 *; @monthly = 0 0 1 * *; @weekly = 0 0 * * 0; @daily or @midnight = 0 0 * * *; @hourly = 0 * * * *. Times are in the daemon's time zone.",
        "@yearly ឬ @annually = 0 0 1 1 * @monthly = 0 0 1 * * @weekly = 0 0 * * 0 @daily ឬ @midnight = 0 0 * * * @hourly = 0 * * * *។ ពេលវេលាជាតាមល្វែងម៉ោងរបស់ daemon។",
      ),
      sec(
        "@reboot",
        "@reboot",
        "@reboot runs once when the cron daemon starts, usually at boot, not when a user logs in. It runs again if the daemon is restarted. It is not guaranteed that the network or mounts are ready; a systemd service with After= is more reliable.",
        "@reboot ដំណើរការម្តងពេល cron daemon ចាប់ផ្តើម ជាធម្មតាពេល boot មិនមែនពេលអ្នកប្រើចូលទេ។ វាដំណើរការម្តងទៀតបើ daemon ត្រូវបាន restart។ មិនធានាថាបណ្តាញ ឬ mount រួចរាល់ទេ៖ សេវា systemd ជាមួយ After= គួរឲ្យទុកចិត្តជាង។",
      ),
      sec(
        "Everything starts at the same moment",
        "អ្វីៗទាំងអស់ចាប់ផ្តើមក្នុងពេលតែមួយ",
        "Because @daily is always 00:00, every machine and every job that uses it starts together. Prefer an explicit minute such as 17 3 * * * (or Jenkins H) so the load is spread.",
        "ព្រោះ @daily ជានិច្ចម៉ោង 00:00 ម៉ាស៊ីន និងការងារទាំងអស់ដែលប្រើវាចាប់ផ្តើមជាមួយគ្នា។ ប្រើនាទីច្បាស់លាស់ដូច 17 3 * * * (ឬ H របស់ Jenkins) ដើម្បីបែងចែកបន្ទុក។",
      ),
    ],
    ex: {
      code: "@daily /usr/local/bin/rotate.sh\n# same as\n0 0 * * * /usr/local/bin/rotate.sh",
      note: ["Both lines run at midnight server time.", "ទាំងពីរបន្ទាត់ដំណើរការនៅពាក់កណ្តាលអធ្រាត្រតាមម៉ោងម៉ាស៊ីន។"],
    },
    table: {
      title: ["Macro table", "តារាង macro"],
      head: [
        ["Macro", "Macro"],
        ["Equivalent", "សមមូល"],
      ],
      rows: [
        ["@yearly / @annually", "0 0 1 1 *"],
        ["@monthly", "0 0 1 * *"],
        ["@weekly", "0 0 * * 0"],
        ["@daily / @midnight", "0 0 * * *"],
        ["@hourly", "0 * * * *"],
        ["@reboot", ["at daemon start", "ពេល daemon ចាប់ផ្តើម"]],
      ],
    },
    refs: ["man-crontab-5", "k8s-cronjob", "jenkins-cron"],
    related: ["cron-expression-syntax-reference", "crontab-reference", "cron-reference"],
    kw: "reboot",
    check: () => "0 0 * * 0".split(" ")[4] === "0",
  },
  "cron-environment-variable-reference": {
    en: "Cron Environment Variable Reference",
    kh: "ឯកសារយោងអថេរបរិស្ថានរបស់ Cron",
    ov: [
      "Cron starts every job with a very small environment. Knowing it explains most works-in-terminal-fails-in-cron problems.",
      "Cron ចាប់ផ្តើមការងារនីមួយៗដោយបរិស្ថានតូចណាស់។ ការដឹងវាពន្យល់បញ្ហាភាគច្រើនដែលដំណើរការក្នុង terminal ប៉ុន្តែបរាជ័យក្នុង cron។",
    ],
    use: ["Read it when a job cannot find a command or a variable.", "អានពេលការងារមិនអាចរកពាក្យបញ្ជា ឬអថេរ។"],
    limit: LIM_MAN,
    ver: VER_MAN,
    secs: [
      sec(
        "Variables cron sets",
        "អថេរដែល cron កំណត់",
        "SHELL=/bin/sh, LOGNAME and USER (the owner), HOME (the owner's home directory) and a short PATH, typically /usr/bin:/bin. Your login profile (.profile, .bashrc) is not read.",
        "SHELL=/bin/sh, LOGNAME និង USER (ម្ចាស់) HOME (ថតផ្ទះរបស់ម្ចាស់) និង PATH ខ្លី ជាធម្មតា /usr/bin:/bin។ profile ចូលរបស់អ្នក (.profile, .bashrc) មិនត្រូវបានអានទេ។",
      ),
      sec(
        "Variables you may set in a crontab",
        "អថេរដែលអ្នកអាចកំណត់ក្នុង crontab",
        "SHELL, PATH, HOME and MAILTO (empty string disables mail). cronie also reads MAILFROM, CRON_TZ and RANDOM_DELAY. Lines are plain NAME=value: there is no expansion, so PATH=$PATH:/opt/bin does not work; write the full list.",
        "SHELL, PATH, HOME និង MAILTO (ខ្សែអក្សរទទេបិទសំបុត្រ)។ cronie ក៏អាន MAILFROM, CRON_TZ និង RANDOM_DELAY ដែរ។ បន្ទាត់ជា NAME=value ធម្មតា៖ គ្មានការពង្រីកទេ ដូច្នេះ PATH=$PATH:/opt/bin មិនដំណើរការ សូមសរសេរបញ្ជីពេញ។",
      ),
      sec(
        "Typical fixes",
        "ការជួសជុលទូទៅ",
        "Use absolute paths for commands, set PATH at the top of the crontab, set SHELL=/bin/bash when the command uses bash features, and source a protected env file inside the script instead of writing secrets into the crontab.",
        "ប្រើផ្លូវដាច់ខាតសម្រាប់ពាក្យបញ្ជា កំណត់ PATH នៅខាងលើ crontab កំណត់ SHELL=/bin/bash ពេលពាក្យបញ្ជាប្រើមុខងារ bash និង source ឯកសារ env ដែលការពារក្នុងស្គ្រីប ជំនួសឲ្យការសរសេរអាថ៌កំបាំងក្នុង crontab។",
      ),
    ],
    ex: {
      code: 'SHELL=/bin/bash\nPATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\nMAILTO=""\n0 * * * * /opt/app/hourly.sh',
      note: ["MAILTO is empty so no mail is sent; PATH is spelled out in full.", "MAILTO ទទេ ដូច្នេះមិនផ្ញើសំបុត្រ ហើយ PATH ត្រូវបានសរសេរពេញ។"],
    },
    refs: ["man-crontab-5", "man-cron-8"],
    related: ["crontab-reference", "cron-job-logging-reference", "cron-security-best-practices"],
    kw: "path",
    check: () => "PATH=$PATH:/opt/bin".includes("$PATH"),
  },
  "cron-time-zone-reference": {
    en: "Cron Time Zone Reference",
    kh: "ឯកសារយោងល្វែងម៉ោងរបស់ Cron",
    ov: [
      "A cron schedule is interpreted in one time zone. Which zone depends on the system: the daemon's, a setting in the crontab, or a field of the object.",
      "កាលវិភាគ cron ត្រូវបានបកស្រាយក្នុងល្វែងម៉ោងមួយ។ ល្វែងម៉ោងអ្វីពឹងលើប្រព័ន្ធ៖ របស់ daemon ការកំណត់ក្នុង crontab ឬវាលនៃវត្ថុ។",
    ],
    use: ["Read it before you schedule a job for a business-hour in another country.", "អានមុនកំណត់កាលវិភាគការងារសម្រាប់ម៉ោងធ្វើការក្នុងប្រទេសផ្សេង។"],
    limit: [
      "Summary per system; check the documentation of the exact version in production. IANA zone names such as Asia/Phnom_Penh are used; Cambodia has no daylight saving time (UTC+7).",
      "សង្ខេបតាមប្រព័ន្ធ៖ សូមពិនិត្យឯកសារនៃកំណែពិតប្រាកដនៅ production។ ប្រើឈ្មោះល្វែងម៉ោង IANA ដូចជា Asia/Phnom_Penh៖ កម្ពុជាមិនមានម៉ោងរដូវក្តៅទេ (UTC+7)។",
    ],
    ver: [
      "crontab(5)/cron(8), Kubernetes 1.27+ CronJob docs, GitHub Actions docs, Spring 6, EventBridge Scheduler, IANA tz database 2026, December 2026",
      "crontab(5)/cron(8), ឯកសារ Kubernetes 1.27+ CronJob, ឯកសារ GitHub Actions, Spring 6, EventBridge Scheduler, មូលដ្ឋានទិន្នន័យ IANA tz 2026 ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "Which zone applies",
        "ល្វែងម៉ោងណាដែលអនុវត្ត",
        "Vixie cron uses the daemon's local time (TZ or /etc/localtime); cronie also honours CRON_TZ in the crontab. Kubernetes CronJob has spec.timeZone (stable since 1.27) and otherwise uses the kube-controller-manager's zone. GitHub Actions schedule uses UTC unless the entry sets timezone. Spring @Scheduled has zone=. Quartz CronTrigger has inTimeZone. EventBridge rules use UTC; EventBridge Scheduler has a time zone setting.",
        "Vixie cron ប្រើម៉ោងមូលដ្ឋានរបស់ daemon (TZ ឬ /etc/localtime) ហើយ cronie គោរព CRON_TZ ក្នុង crontab ដែរ។ Kubernetes CronJob មាន spec.timeZone (ស្ថិរភាពចាប់ពី 1.27) បើមិនដូច្នោះប្រើល្វែងម៉ោងរបស់ kube-controller-manager។ កាលវិភាគ GitHub Actions ប្រើ UTC លុះត្រាតែធាតុនោះកំណត់ timezone។ Spring @Scheduled មាន zone= ។ Quartz CronTrigger មាន inTimeZone។ EventBridge rules ប្រើ UTC ហើយ EventBridge Scheduler មានការកំណត់ល្វែងម៉ោង។",
      ),
      sec(
        "Server zone is the usual surprise",
        "ល្វែងម៉ោងម៉ាស៊ីនជាការភ្ញាក់ផ្អើលទូទៅ",
        "Containers and cloud images default to UTC. A job written as 0 9 * * * means 09:00 UTC (16:00 in Phnom Penh) unless a zone is set. Print the zone with date +%Z and timedatectl on the host.",
        "container និង cloud image ប្រើ UTC ជាលំនាំដើម។ ការងារដែលសរសេរ 0 9 * * * មានន័យថា 09:00 UTC (16:00 នៅភ្នំពេញ) លុះត្រាតែកំណត់ល្វែងម៉ោង។ បង្ហាញល្វែងម៉ោងដោយ date +%Z និង timedatectl លើម៉ាស៊ីន។",
      ),
      sec(
        "Use IANA names, not abbreviations",
        "ប្រើឈ្មោះ IANA មិនមែនអក្សរកាត់",
        "Asia/Phnom_Penh and Europe/London are stable identifiers; EST, CST or ICT are ambiguous. Zones with daylight saving time need the daylight saving time reference.",
        "Asia/Phnom_Penh និង Europe/London ជាអត្តសញ្ញាណស្ថិរភាព៖ EST, CST ឬ ICT មិនច្បាស់លាស់។ ល្វែងម៉ោងដែលមានម៉ោងរដូវក្តៅត្រូវការឯកសារយោងម៉ោងរដូវក្តៅ។",
      ),
    ],
    ex: {
      code: "CRON_TZ=Asia/Phnom_Penh\n0 8 * * 1-5 /opt/app/morning.sh\n# 08:00 in Phnom Penh = 01:00 UTC",
      note: ["Phnom Penh is UTC+7 all year, so the UTC time never changes.", "ភ្នំពេញជា UTC+7 ពេញមួយឆ្នាំ ដូច្នេះម៉ោង UTC មិនប្តូរទេ។"],
    },
    refs: ["man-crontab-5", "k8s-cronjob", "github-actions-schedule", "eventbridge-schedule", "iana-tz"],
    related: ["cron-daylight-saving-time-reference", "kubernetes-cronjob-reference", "github-actions-schedule-reference"],
    kw: "utc",
    check: () => (8 - 7 + 24) % 24 === 1,
  },
  "cron-daylight-saving-time-reference": {
    en: "Cron Daylight Saving Time Reference",
    kh: "ឯកសារយោងម៉ោងរដូវក្តៅរបស់ Cron",
    ov: [
      "When clocks change, local times are skipped or repeated. Cron systems handle this differently, and some do not handle it at all.",
      "ពេលនាឡិកាប្តូរ ម៉ោងមូលដ្ឋានត្រូវបានរំលង ឬធ្វើម្តងទៀត។ ប្រព័ន្ធ cron ដោះស្រាយខុសៗគ្នា ហើយខ្លះមិនដោះស្រាយទាំងស្រុង។",
    ],
    use: [
      "Read it before scheduling anything between 01:00 and 03:00 local time in a zone with daylight saving time.",
      "អានមុនកំណត់កាលវិភាគអ្វីក្នុងចន្លោះម៉ោង 01:00 ដល់ 03:00 ម៉ោងមូលដ្ឋានក្នុងល្វែងម៉ោងដែលមានម៉ោងរដូវក្តៅ។",
    ],
    limit: [
      "Behaviour of cron(8) in the Vixie family. Other schedulers are summarised; the safest practice is UTC for the schedule. Cambodia does not observe daylight saving time.",
      "ឥរិយាបថរបស់ cron(8) ក្នុងគ្រួសារ Vixie។ scheduler ផ្សេងត្រូវបានសង្ខេប៖ ការអនុវត្តសុវត្ថិភាពបំផុតគឺ UTC សម្រាប់កាលវិភាគ។ កម្ពុជាមិនប្រើម៉ោងរដូវក្តៅទេ។",
    ],
    ver: [
      "cron(8) (Debian cron 3.0pl1, cronie 1.7), Quartz 2.3, Kubernetes 1.27+, IANA tz database 2026, December 2026",
      "cron(8) (Debian cron 3.0pl1, cronie 1.7), Quartz 2.3, Kubernetes 1.27+, មូលដ្ឋានទិន្នន័យ IANA tz 2026 ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "Two kinds of change",
        "ការផ្លាស់ប្តូរពីរប្រភេទ",
        "Spring forward: a local hour does not exist (for example 02:00-02:59 on the day clocks jump from 02:00 to 03:00). Fall back: a local hour happens twice (01:00-01:59 repeated).",
        "ទៅមុខ៖ ម៉ោងមូលដ្ឋានមួយមិនមាន (ឧទាហរណ៍ 02:00-02:59 ក្នុងថ្ងៃដែលនាឡិកាលោតពី 02:00 ទៅ 03:00)។ ថយក្រោយ៖ ម៉ោងមូលដ្ឋានមួយកើតឡើងពីរដង (01:00-01:59 ម្តងទៀត)។",
      ),
      sec(
        "Vixie cron (cron(8))",
        "Vixie cron (cron(8))",
        "Changes of less than three hours are handled specially for jobs with a fixed time: if the clock moved forward, the skipped jobs run immediately; if it moved back, jobs are not run twice. Jobs that run more often than hourly (wildcard minutes or hours) are scheduled normally and therefore run during the repeated hour.",
        "ការផ្លាស់ប្តូរតិចជាងបីម៉ោងត្រូវបានដោះស្រាយពិសេសសម្រាប់ការងារដែលមានម៉ោងថេរ៖ បើនាឡិកាទៅមុខ ការងារដែលរំលងដំណើរការភ្លាម បើថយក្រោយ ការងារមិនត្រូវដំណើរការពីរដងទេ។ ការងារដែលដំណើរការញឹកជាងរាល់ម៉ោង (នាទី ឬម៉ោង wildcard) ត្រូវបានកំណត់កាលវិភាគធម្មតា ដូច្នេះដំណើរការក្នុងម៉ោងដែលធ្វើម្តងទៀត។",
      ),
      sec(
        "Other schedulers",
        "Scheduler ផ្សេងទៀត",
        "Kubernetes CronJob with timeZone and Quartz CronTrigger follow their own rules for gaps and folds (Quartz typically fires a gap time at the next valid instant); GitHub Actions is unaffected while it uses the default UTC. Behaviour differs by version: read the documentation before relying on it.",
        "Kubernetes CronJob ជាមួយ timeZone និង Quartz CronTrigger តាមច្បាប់ផ្ទាល់ខ្លួនសម្រាប់គម្លាត និងការធ្វើម្តងទៀត (Quartz ជាធម្មតាបាញ់ម៉ោងក្នុងគម្លាតនៅពេលត្រឹមត្រូវបន្ទាប់) GitHub Actions មិនរងផលប៉ះពាល់ទេ ពេលវាប្រើ UTC លំនាំដើម។ ឥរិយាបថខុសតាមកំណែ៖ សូមអានឯកសារមុនពឹងផ្អែក។",
      ),
      sec(
        "Practical rule",
        "ច្បាប់ជាក់ស្តែង",
        "Keep servers and schedules in UTC, or avoid 01:00-03:00 local time, and make jobs idempotent so a double or a late run is harmless.",
        "រក្សាម៉ាស៊ីន និងកាលវិភាគជា UTC ឬជៀសវាងម៉ោង 01:00-03:00 ម៉ោងមូលដ្ឋាន ហើយធ្វើឲ្យការងារ idempotent ដើម្បីឲ្យការដំណើរការពីរដង ឬយឺតមិនបង្កគ្រោះថ្នាក់។",
      ),
    ],
    ex: {
      code: "Europe/London, 2026-03-29: clocks go 01:00 -> 02:00\n30 1 * * *   local 01:30 does not exist that day\nEurope/London, 2026-10-25: clocks go 02:00 -> 01:00\n30 1 * * *   local 01:30 happens twice",
      note: [
        "These are the 2026 transition dates for the United Kingdom (last Sunday of March and of October).",
        "ទាំងនេះជាកាលបរិច្ឆេទផ្លាស់ប្តូរឆ្នាំ 2026 សម្រាប់ចក្រភពអង់គ្លេស (ថ្ងៃអាទិត្យចុងក្រោយនៃខែមីនា និងតុលា)។",
      ],
    },
    refs: ["man-cron-8", "iana-tz", "k8s-cronjob", "quartz-crontrigger"],
    related: ["cron-time-zone-reference", "cron-time-zone-error-analyzer", "cron-daylight-saving-time-simulator"],
    kw: "idempotent",
    check: () => {
      const last = (y: number, m: number) => {
        const d = new Date(Date.UTC(y, m + 1, 0));
        return d.getUTCDate() - d.getUTCDay();
      };
      return last(2026, 2) === 29 && last(2026, 9) === 25;
    },
  },
  "cron-execution-frequency-reference": {
    en: "Cron Execution Frequency Reference",
    kh: "ឯកសារយោងប្រេកង់ដំណើរការរបស់ Cron",
    ov: [
      "How many times a day, a week and a month the common expressions run, and the smallest interval each system allows.",
      "ចំនួនដងក្នុងមួយថ្ងៃ មួយសប្តាហ៍ និងមួយខែដែលកន្សោមទូទៅដំណើរការ និងចន្លោះតូចបំផុតដែលប្រព័ន្ធនីមួយៗអនុញ្ញាត។",
    ],
    use: ["Read it to size a schedule: log volume, load and cost.", "អានដើម្បីវាស់ទំហំកាលវិភាគ៖ បរិមាណកំណត់ហេតុ បន្ទុក និងតម្លៃ។"],
    limit: [
      "Counts for a 24-hour day without daylight saving changes and months of 30 days. Minimum intervals are those documented at the time of writing and can change.",
      "ចំនួនសម្រាប់ថ្ងៃ 24 ម៉ោងដោយគ្មានការផ្លាស់ប្តូរម៉ោងរដូវក្តៅ និងខែ 30 ថ្ងៃ។ ចន្លោះអប្បបរមាគឺតាមឯកសារនៅពេលសរសេរ ហើយអាចផ្លាស់ប្តូរ។",
    ],
    ver: [
      "crontab(5), GitHub Actions docs, EventBridge docs, Azure Functions docs, December 2026",
      "crontab(5), ឯកសារ GitHub Actions, ឯកសារ EventBridge, ឯកសារ Azure Functions ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "Minimum intervals",
        "ចន្លោះអប្បបរមា",
        "Vixie cron: 1 minute. systemd timers and Quartz/Spring/Azure with a seconds field: 1 second (systemd defaults to 1 minute accuracy, AccuracySec). GitHub Actions: 5 minutes (and runs may be delayed). EventBridge rules: 1 minute. Kubernetes CronJob: 1 minute. Windows Task Scheduler: 1 minute.",
        "Vixie cron៖ 1 នាទី។ systemd timer និង Quartz/Spring/Azure ដែលមានវាលវិនាទី៖ 1 វិនាទី (systemd លំនាំដើមភាពត្រឹមត្រូវ 1 នាទី AccuracySec)។ GitHub Actions៖ 5 នាទី (ហើយអាចត្រូវបានពន្យារ)។ EventBridge rules៖ 1 នាទី។ Kubernetes CronJob៖ 1 នាទី។ Windows Task Scheduler៖ 1 នាទី។",
      ),
      sec(
        "Choosing a frequency",
        "ការជ្រើសរើសប្រេកង់",
        "Run as rarely as the business allows: every extra run costs CPU, log lines and sometimes money (cloud invocations). If a run can take longer than the interval, add locking so runs never overlap.",
        "ដំណើរការឲ្យតិចតាមដែលអាជីវកម្មអនុញ្ញាត៖ ការដំណើរការបន្ថែមនីមួយៗចំណាយ CPU បន្ទាត់កំណត់ហេតុ និងពេលខ្លះប្រាក់ (ការហៅ cloud)។ បើការដំណើរការអាចយូរជាងចន្លោះ សូមបន្ថែមការចាក់សោដើម្បីកុំឲ្យដំណើរការជាន់គ្នា។",
      ),
    ],
    ex: {
      code: "*/5 * * * *   288 per day, 2,016 per week\n0 * * * *     24 per day\n0 0 * * 1    52 or 53 per year",
      note: ["288 = 24 hours x 12 runs per hour.", "288 = 24 ម៉ោង x 12 ដងក្នុងមួយម៉ោង។"],
    },
    table: {
      title: ["Runs per period", "ចំនួនដំណើរការក្នុងមួយរយៈ"],
      head: [
        ["Expression", "កន្សោម"],
        ["Per day", "ក្នុងមួយថ្ងៃ"],
        ["Per week", "ក្នុងមួយសប្តាហ៍"],
        ["Per 30-day month", "ក្នុងមួយខែ 30 ថ្ងៃ"],
      ],
      rows: [
        ["* * * * *", "1,440", "10,080", "43,200"],
        ["*/5 * * * *", "288", "2,016", "8,640"],
        ["*/15 * * * *", "96", "672", "2,880"],
        ["0 * * * *", "24", "168", "720"],
        ["0 0 * * *", "1", "7", "30"],
        ["0 0 * * 1", "-", "1", ["4 or 5", "4 ឬ 5"]],
      ],
    },
    refs: ["man-crontab-5", "github-actions-schedule", "eventbridge-schedule", "systemd-timer"],
    related: ["cron-step-value-reference", "cron-wildcard-reference", "cron-scheduling-best-practices"],
    kw: "minimum",
    check: () => 24 * (60 / 5) === 288 && 288 * 7 === 2016 && 1440 * 30 === 43200,
  },
  "linux-cron-command-reference": {
    en: "Linux Cron Command Reference",
    kh: "ឯកសារយោងពាក្យបញ្ជា Cron លើ Linux",
    ov: [
      "The commands you use to manage cron on Linux: crontab, the service commands, the log commands and the run-parts directories.",
      "ពាក្យបញ្ជាដែលអ្នកប្រើដើម្បីគ្រប់គ្រង cron លើ Linux៖ crontab ពាក្យបញ្ជាសេវា ពាក្យបញ្ជាកំណត់ហេតុ និងថត run-parts។",
    ],
    use: ["Read it as a cheat sheet when you administer cron on a server.", "អានជាក្រដាសជំនួយពេលអ្នកគ្រប់គ្រង cron លើម៉ាស៊ីនបម្រើ។"],
    limit: [
      "Commands for Debian/Ubuntu (service cron) and RHEL/Fedora (service crond). Paths and service names differ per distribution; Alpine uses busybox crond and different directories.",
      "ពាក្យបញ្ជាសម្រាប់ Debian/Ubuntu (សេវា cron) និង RHEL/Fedora (សេវា crond)។ ផ្លូវ និងឈ្មោះសេវាខុសតាមការចែកចាយ៖ Alpine ប្រើ busybox crond និងថតផ្សេង។",
    ],
    ver: [
      "crontab(1), crontab(5), cron(8), Debian 12 and RHEL 9 packages, December 2026",
      "crontab(1), crontab(5), cron(8), កញ្ចប់ Debian 12 និង RHEL 9 ខែធ្នូ ២០២៦",
    ],
    secs: [
      sec(
        "crontab",
        "crontab",
        "crontab -l lists, crontab -e edits, crontab -r removes everything (no prompt), crontab -i asks before removing, crontab -u USER acts for another user (root only), crontab FILE installs a file and crontab - reads standard input.",
        "crontab -l បង្ហាញ crontab -e កែ crontab -r លុបទាំងអស់ (គ្មានការសួរ) crontab -i សួរមុនលុប crontab -u USER ធ្វើសម្រាប់អ្នកប្រើផ្សេង (root តែប៉ុណ្ណោះ) crontab FILE ដំឡើងឯកសារ ហើយ crontab - អាន standard input។",
      ),
      sec(
        "Service and logs",
        "សេវា និងកំណត់ហេតុ",
        "systemctl status cron (Debian) or crond (RHEL); systemctl enable --now cron. Logs: journalctl -u cron, grep CRON /var/log/syslog (Debian) or /var/log/cron (RHEL). A successful start is logged as CMD and by default only the command line, not its output or exit code.",
        "systemctl status cron (Debian) ឬ crond (RHEL) systemctl enable --now cron។ កំណត់ហេតុ៖ journalctl -u cron, grep CRON /var/log/syslog (Debian) ឬ /var/log/cron (RHEL)។ ការចាប់ផ្តើមជោគជ័យត្រូវបានកត់ជា CMD ហើយតាមលំនាំដើមមានតែបន្ទាត់ពាក្យបញ្ជា មិនមែនលទ្ធផល ឬ exit code ទេ។",
      ),
      sec(
        "Access control and run-parts",
        "ការគ្រប់គ្រងការចូលប្រើ និង run-parts",
        "/etc/cron.allow lists users who may use crontab; if it exists only they may. Otherwise /etc/cron.deny lists users who may not. run-parts executes the files of /etc/cron.hourly, daily, weekly and monthly; on Debian, file names with a dot are skipped.",
        "/etc/cron.allow រាយអ្នកប្រើដែលអាចប្រើ crontab៖ បើវាមាន មានតែពួកគេទេដែលអាច។ បើមិនដូច្នោះ /etc/cron.deny រាយអ្នកប្រើដែលមិនអាច។ run-parts ប្រតិបត្តិឯកសារនៃ /etc/cron.hourly, daily, weekly និង monthly៖ លើ Debian ឈ្មោះឯកសារដែលមានចំណុចត្រូវបានរំលង។",
      ),
    ],
    ex: {
      code: "crontab -l | grep -v '^#' | wc -l     # count active jobs\nsudo systemctl status cron\njournalctl -u cron --since '1 hour ago'",
      note: ["Read-only commands that are safe to run on a production host.", "ពាក្យបញ្ជាអានតែប៉ុណ្ណោះដែលសុវត្ថិភាពក្នុងការរត់លើម៉ាស៊ីន production។"],
    },
    refs: ["man-crontab-1", "man-crontab-5", "man-cron-8"],
    related: ["linux-crond-service-reference", "crontab-reference", "cron-job-logging-reference"],
    kw: "run-parts",
    check: () => /^crontab -l/.test("crontab -l | grep -v '^#' | wc -l"),
  },
  "linux-crond-service-reference": {
    en: "Linux Crond Service Reference",
    kh: "ឯកសារយោងសេវា Crond លើ Linux",
    ov: [
      "The cron daemon is a service (cron or crond) that must be running for any job to start. This page covers how it starts, reloads, logs and is restricted.",
      "cron daemon គឺជាសេវា (cron ឬ crond) ដែលត្រូវតែដំណើរការដើម្បីឲ្យការងារចាប់ផ្តើម។ ទំព័រនេះគ្របដណ្តប់របៀបវាចាប់ផ្តើម reload កត់ត្រា និងត្រូវបានដាក់កម្រិត។",
    ],
    use: ["Read it when jobs do not start at all.", "អានពេលការងារមិនចាប់ផ្តើមទាល់តែសោះ។"],
    limit: LIM_MAN,
    ver: VER_MAN,
    secs: [
      sec(
        "Names and packages",
        "ឈ្មោះ និងកញ្ចប់",
        "Debian and Ubuntu: package cron, service cron. RHEL, Fedora, Rocky and Alma: package cronie, service crond. cronie adds CRON_TZ, RANDOM_DELAY and drop-in support. The daemon runs as root and changes to each job's user before it starts the command.",
        "Debian និង Ubuntu៖ កញ្ចប់ cron សេវា cron។ RHEL, Fedora, Rocky និង Alma៖ កញ្ចប់ cronie សេវា crond។ cronie បន្ថែម CRON_TZ, RANDOM_DELAY និងការគាំទ្រ drop-in។ daemon ដំណើរការជា root ហើយប្តូរទៅអ្នកប្រើរបស់ការងារនីមួយៗមុនចាប់ផ្តើមពាក្យបញ្ជា។",
      ),
      sec(
        "Reloading",
        "ការ reload",
        "The daemon checks the modification time of the crontab files every minute, so after crontab -e or a change in /etc/cron.d you normally do not need a restart. Restart it when you change its options or environment (systemctl restart cron).",
        "daemon ពិនិត្យពេលវេលាកែប្រែនៃឯកសារ crontab រាល់នាទី ដូច្នេះក្រោយ crontab -e ឬការផ្លាស់ប្តូរក្នុង /etc/cron.d ជាធម្មតាអ្នកមិនចាំបាច់ restart ទេ។ restart វាពេលអ្នកប្តូរជម្រើស ឬបរិស្ថានរបស់វា (systemctl restart cron)។",
      ),
      sec(
        "Logging level and PAM",
        "កម្រិតកំណត់ហេតុ និង PAM",
        "On Debian, add -L 15 in EXTRA_OPTS of /etc/default/cron to log job start and end plus exit status. cron uses PAM (/etc/pam.d/cron) so account restrictions, such as pam_nologin or locked accounts, can stop a job.",
        "លើ Debian បន្ថែម -L 15 ក្នុង EXTRA_OPTS នៃ /etc/default/cron ដើម្បីកត់ត្រាការចាប់ផ្តើម និងបញ្ចប់ការងារ ព្រមទាំង exit status។ cron ប្រើ PAM (/etc/pam.d/cron) ដូច្នេះការដាក់កម្រិតគណនី ដូចជា pam_nologin ឬគណនីជាប់សោ អាចបញ្ឈប់ការងារ។",
      ),
      sec(
        "SELinux",
        "SELinux",
        "On RHEL systems the job runs in a confined domain (crond_t) and a script in a non-standard location can be denied even when the Unix permissions are right. ausearch -m avc -ts recent shows denials.",
        "លើប្រព័ន្ធ RHEL ការងារដំណើរការក្នុង domain ដែលមានដែនកំណត់ (crond_t) ហើយស្គ្រីបក្នុងទីតាំងមិនស្តង់ដារអាចត្រូវបានបដិសេធ ទោះបីសិទ្ធិ Unix ត្រឹមត្រូវ។ ausearch -m avc -ts recent បង្ហាញការបដិសេធ។",
      ),
    ],
    ex: {
      code: "systemctl is-active cron || systemctl is-active crond\nsudo systemctl enable --now cron",
      note: [
        "The first line works on both families because only one of the two unit names exists.",
        "បន្ទាត់ទីមួយដំណើរការលើគ្រួសារទាំងពីរ ព្រោះមានតែឈ្មោះ unit មួយក្នុងចំណោមពីរប៉ុណ្ណោះ។",
      ],
    },
    refs: ["man-cron-8", "man-crontab-5"],
    related: ["linux-cron-command-reference", "cron-service-not-running-analyzer", "cron-selinux-permission-error-analyzer"],
    kw: "selinux",
    check: () => "-L 15".startsWith("-L"),
  },
};
