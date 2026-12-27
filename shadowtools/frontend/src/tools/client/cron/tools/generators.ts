/* Cron expression generators (part 1): generic builders and the Unix, Linux, Quartz, Spring and Kubernetes generators. Part 2 is generators-more.ts. */
import { T, mk, FROM } from "../core/a-kit";
import { FIELD_OPTS, f, platform, platformOpts, sourceLine } from "../core/a-gen";
import { emitSchedule, commandOpt, escapePercent, STD_OPTS, targetOpt } from "../core/a-sched";
import { DIALECT_IDS, DOW_NAMES } from "../core/cron-dialects";
import { parseCron } from "../core/cron-parse";
import { countOpt, fromOpt, langOpt, say, selOpt, stop, tzOpt } from "../core/cron-common";
import { out, type CronOption, type CronTool, type Sample } from "../core/spec";
import { generatorMoreTools } from "./generators-more";
import { GEN_LIMIT, GEN_REFS, quartzLine } from "./generators-util";

const B: Sample = { minute: "30", hour: "8", dom: "*", month: "*", days: "mon-fri", from: FROM };
const S2 = (extra: Sample): Sample => ({ ...B, ...extra });
const raw = (name: string, def: string, en: string, kh: string) => f(name, def, en, kh);

/** Quartz style fields, typed directly, used by the advanced builder and the 7-field generator. */
const QUARTZ_OPTS: CronOption[] = [
  raw("second", "0", "Seconds: 0-59, a list, a range or a step.", "វិនាទី៖ 0-59 បញ្ជី ជួរ ឬជំហាន។"),
  raw("minute", "30", "Minutes: 0-59, a list, a range or a step.", "នាទី៖ 0-59 បញ្ជី ជួរ ឬជំហាន។"),
  raw("hour", "8", "Hours: 0-23, a list, a range or a step.", "ម៉ោង៖ 0-23 បញ្ជី ជួរ ឬជំហាន។"),
  raw(
    "dom",
    "?",
    "Day of month: 1-31, L, L-3, LW, 15W, * or ? (Quartz needs ? in one of the two day fields).",
    "ថ្ងៃក្នុងខែ៖ 1-31 L L-3 LW 15W * ឬ ? (Quartz ត្រូវការ ? ក្នុងវាលថ្ងៃមួយក្នុងពីរ)។",
  ),
  raw("month", "*", "Month: 1-12 or JAN-DEC, a list or *.", "ខែ៖ 1-12 ឬ JAN-DEC បញ្ជី ឬ *។"),
  raw(
    "dow",
    "MON-FRI",
    "Day of week: 1-7 (1 is Sunday) or SUN-SAT, 6L, 6#3, * or ?.",
    "ថ្ងៃក្នុងសប្តាហ៍៖ 1-7 (1 គឺអាទិត្យ) ឬ SUN-SAT 6L 6#3 * ឬ ?។",
  ),
  raw("year", "*", "Year (optional, 1970-2099): *, a year, a list or a range.", "ឆ្នាំ (ស្រេចចិត្ត 1970-2099)៖ * ឆ្នាំ បញ្ជី ឬជួរ។"),
];
const QS: Sample = { second: "0", minute: "30", hour: "8", dom: "?", month: "*", dow: "MON-FRI", year: "*", from: FROM };

export const generatorTools: Record<string, CronTool> = {
  "cron-expression-generator": mk({
    kh: "កម្មវិធីបង្កើតកន្សោម cron",
    ov: T(
      "Builds a cron expression from five simple fields and writes it in the dialect you choose (Unix, Quartz, Spring, Kubernetes, GitHub, EventBridge and more), with the meaning, next runs and the other dialects.",
      "បង្កើតកន្សោម cron ពីវាលសាមញ្ញប្រាំ ហើយសរសេរវាក្នុងគ្រាមភាសាដែលអ្នកជ្រើស (Unix, Quartz, Spring, Kubernetes, GitHub, EventBridge និងច្រើនទៀត) ជាមួយអត្ថន័យ ការដំណើរការបន្ទាប់ និងគ្រាមភាសាផ្សេង។",
    ),
    use: T(
      "Use it when you know when a job should run and need the exact text for a specific scheduler.",
      "ប្រើពេលអ្នកដឹងថាការងារគួរដំណើរការពេលណា ហើយត្រូវការអត្ថបទពិតប្រាកដសម្រាប់ scheduler ជាក់លាក់។",
    ),
    lim: GEN_LIMIT,
    opts: [...FIELD_OPTS(), ...STD_OPTS],
    s: [B, S2({ dialect: "quartz", timezone: "Asia/Phnom_Penh" })],
    rel: [
      "advanced-cron-expression-builder",
      "standard-5-field-cron-generator",
      "natural-language-to-cron-generator",
      "cron-expression-explainer",
    ],
    refs: GEN_REFS,
    run: (o) => emitSchedule(o, { srcs: [sourceLine(o)] }),
  }),
  "advanced-cron-expression-builder": mk({
    kh: "កម្មវិធីបង្កើតកន្សោម cron កម្រិតខ្ពស់",
    ov: T(
      "Builds a Quartz-style expression field by field with the special characters L, W, # and years (last day of the month, nearest weekday, third Friday), and converts it to other dialects where that is possible.",
      "បង្កើតកន្សោមបែប Quartz វាលម្តងមួយៗ ជាមួយតួអក្សរពិសេស L W # និងឆ្នាំ (ថ្ងៃចុងក្រោយនៃខែ ថ្ងៃធ្វើការជិតបំផុត ថ្ងៃសុក្រទី 3) ហើយបម្លែងទៅគ្រាមភាសាផ្សេងបើអាច។",
    ),
    use: T(
      "Use it for rules plain cron cannot write, such as 'last Friday of the month' or 'the weekday nearest the 15th'.",
      "ប្រើសម្រាប់ច្បាប់ដែល cron ធម្មតាមិនអាចសរសេរ ដូចជា 'ថ្ងៃសុក្រចុងក្រោយនៃខែ' ឬ 'ថ្ងៃធ្វើការជិតថ្ងៃទី 15'។",
    ),
    lim: T(
      `${GEN_LIMIT[0]} Where the target dialect cannot express L, W, # or years, the tool says so and does not guess.`,
      `${GEN_LIMIT[1]} ពេលគ្រាមភាសាគោលដៅមិនអាចបង្ហាញ L W # ឬឆ្នាំ ឧបករណ៍ប្រាប់ ហើយមិនស្មានទេ។`,
    ),
    opts: [...QUARTZ_OPTS, targetOpt("quartz"), tzOpt(), fromOpt, countOpt(5, 100), langOpt],
    s: [QS, { ...QS, second: "0", minute: "0", hour: "18", dom: "?", dow: "6L", dialect: "quartz" }],
    rel: ["7-field-cron-generator", "quartz-cron-generator", "last-weekday-of-month-schedule-generator", "quartz-cron-validator"],
    refs: GEN_REFS,
    run: (o) => emitSchedule(o, { srcs: [quartzLine(o, true)], src: "quartz" }),
  }),
  "standard-5-field-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron 5 វាលស្តង់ដារ",
    ov: T(
      "Builds a classic 5-field cron expression (minute, hour, day of month, month, day of week) and a ready crontab line, with the next run times.",
      "បង្កើតកន្សោម cron 5 វាលបុរាណ (នាទី ម៉ោង ថ្ងៃក្នុងខែ ខែ ថ្ងៃក្នុងសប្តាហ៍) និងបន្ទាត់ crontab ស្រេច ជាមួយម៉ោងដំណើរការបន្ទាប់។",
    ),
    use: T(
      "Use it for Linux crontab, cron.d files and any tool that takes standard five fields.",
      "ប្រើសម្រាប់ crontab របស់ Linux ឯកសារ cron.d និងឧបករណ៍ណាដែលទទួលវាលស្តង់ដារប្រាំ។",
    ),
    lim: T(
      `${GEN_LIMIT[0]} If both day fields are restricted, standard cron runs when EITHER matches.`,
      `${GEN_LIMIT[1]} បើវាលថ្ងៃទាំងពីរមានកំណត់ cron ស្តង់ដារដំណើរការពេលណាមួយត្រូវ។`,
    ),
    opts: [...FIELD_OPTS(), tzOpt(), fromOpt, countOpt(5, 100), commandOpt, langOpt],
    s: [B, S2({ minute: "*/15", hour: "9-17", command: "/usr/local/bin/sync.sh" })],
    rel: ["6-field-cron-generator", "unix-cron-generator", "linux-cron-generator", "cron-expression-validator"],
    refs: GEN_REFS,
    run: (o) => emitSchedule(o, { srcs: [sourceLine(o)], target: "unix" }),
  }),
  "6-field-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron 6 វាល",
    ov: T(
      "Builds a 6-field expression with a leading seconds field (Spring, Azure NCRONTAB and most Java and .NET schedulers) from simple fields.",
      "បង្កើតកន្សោម 6 វាលដែលមានវាលវិនាទីនៅខាងមុខ (Spring, Azure NCRONTAB និង scheduler Java និង .NET ភាគច្រើន) ពីវាលសាមញ្ញ។",
    ),
    use: T(
      "Use it when a job must run more often than once a minute or your framework expects a seconds field.",
      "ប្រើពេលការងារត្រូវដំណើរការញឹកជាងមួយដងក្នុងមួយនាទី ឬ framework របស់អ្នករំពឹងវាលវិនាទី។",
    ),
    lim: T(
      `${GEN_LIMIT[0]} Check that your tool really expects seconds first: Quartz and Spring do, a few libraries put seconds last.`,
      `${GEN_LIMIT[1]} ពិនិត្យថាឧបករណ៍របស់អ្នករំពឹងវិនាទីមុនពិតមែន៖ Quartz និង Spring ធ្វើបែបនេះ បណ្ណាល័យមួយចំនួនដាក់វិនាទីចុងក្រោយ។`,
    ),
    opts: [
      raw("second", "0", "Seconds: 0-59, a list, a range or a step (*/10).", "វិនាទី៖ 0-59 បញ្ជី ជួរ ឬជំហាន (*/10)។"),
      ...FIELD_OPTS(),
      selOpt(
        "dialect",
        ["cron6", "spring", "azure", "quartz"],
        "spring",
        "Which 6-field dialect to write.",
        "គ្រាមភាសា 6 វាលណាដែលត្រូវសរសេរ។",
      ),
      tzOpt(),
      fromOpt,
      countOpt(5, 100),
      langOpt,
    ],
    s: [
      { ...B, second: "0" },
      { ...B, second: "*/10", minute: "*", hour: "*", days: "*", dialect: "azure" },
    ],
    rel: ["standard-5-field-cron-generator", "7-field-cron-generator", "spring-boot-cron-generator", "every-second-cron-generator"],
    refs: GEN_REFS,
    run: (o) => {
      const sec = (o.str("second", "0") ?? "0").trim() || "0";
      const line = `${sec} ${sourceLine(o)}`;
      const r = parseCron(line, "cron6");
      if (!r.ok) return stop(r.issues.find((i) => i.severity === "error")?.msg ?? ["Invalid expression.", "កន្សោមមិនត្រឹមត្រូវ។"]);
      return emitSchedule(o, {
        srcs: [line],
        src: "cron6",
        target: o.choice("dialect", ["cron6", "spring", "azure", "quartz"] as const, "spring"),
      });
    },
  }),
  "7-field-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron 7 វាល",
    ov: T(
      "Builds a 7-field Quartz expression (seconds, minute, hour, day of month, month, day of week, year) with the ? rule checked, and shows the next runs.",
      "បង្កើតកន្សោម Quartz 7 វាល (វិនាទី នាទី ម៉ោង ថ្ងៃក្នុងខែ ខែ ថ្ងៃក្នុងសប្តាហ៍ ឆ្នាំ) ដោយពិនិត្យច្បាប់ ? និងបង្ហាញការដំណើរការបន្ទាប់។",
    ),
    use: T(
      "Use it to limit a schedule to certain years, for example a campaign that only runs in 2026-2027.",
      "ប្រើដើម្បីកំណត់កាលវិភាគត្រឹមឆ្នាំមួយចំនួន ឧទាហរណ៍យុទ្ធនាការដែលដំណើរការតែក្នុងឆ្នាំ 2026-2027។",
    ),
    lim: T(
      `${GEN_LIMIT[0]} The year field exists in Quartz and AWS EventBridge only; Spring and Unix cron have no year.`,
      `${GEN_LIMIT[1]} វាលឆ្នាំមានតែក្នុង Quartz និង AWS EventBridge ប៉ុណ្ណោះ Spring និង cron Unix គ្មានឆ្នាំទេ។`,
    ),
    opts: [...QUARTZ_OPTS, tzOpt(), fromOpt, countOpt(5, 100), langOpt],
    s: [
      { ...QS, year: "2026-2027" },
      { ...QS, second: "0", minute: "0", hour: "12", dom: "1", dow: "?", month: "1,7", year: "2026" },
    ],
    rel: ["advanced-cron-expression-builder", "cron-year-field-parser", "quartz-cron-generator", "6-field-cron-generator"],
    refs: GEN_REFS,
    run: (o) => emitSchedule(o, { srcs: [quartzLine(o, true)], src: "quartz", target: "quartz" }),
  }),
  "unix-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron Unix",
    ov: T(
      "Builds a Unix/Vixie cron expression and shows the equivalent @macro (@daily, @weekly ...) when there is one.",
      "បង្កើតកន្សោម cron Unix/Vixie ហើយបង្ហាញ @macro ស្មើគ្នា (@daily, @weekly ...) ពេលមាន។",
    ),
    use: T("Use it for BSD, macOS and classic Unix crontabs.", "ប្រើសម្រាប់ crontab របស់ BSD macOS និង Unix បុរាណ។"),
    lim: T(
      `${GEN_LIMIT[0]} Macros are a Vixie/cronie extension; very old crons do not know them.`,
      `${GEN_LIMIT[1]} macro ជាផ្នែកបន្ថែមរបស់ Vixie/cronie cron ចាស់ណាស់មិនស្គាល់ទេ។`,
    ),
    opts: [...FIELD_OPTS(), tzOpt(), fromOpt, countOpt(5, 100), commandOpt, langOpt],
    s: [S2({ minute: "0", hour: "0", days: "*" }), S2({ minute: "5", hour: "4", days: "sun", command: "/usr/bin/backup" })],
    rel: ["standard-5-field-cron-generator", "linux-cron-generator", "cron-macro-inspector", "cron-expression-to-macro-converter"],
    refs: GEN_REFS,
    run: (o) => emitSchedule(o, { srcs: [sourceLine(o)], target: "unix" }),
  }),
  "linux-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron Linux",
    ov: T(
      "Writes a complete Linux crontab: SHELL, PATH and MAILTO lines, a comment, the schedule and the command with output redirected to a log, in user-crontab form and in /etc/cron.d form with a user column.",
      "សរសេរ crontab Linux ពេញលេញ៖ បន្ទាត់ SHELL PATH និង MAILTO មតិយោបល់ កាលវិភាគ និងពាក្យបញ្ជាដែលបញ្ជូនលទ្ធផលទៅ log ក្នុងទម្រង់ crontab អ្នកប្រើ និងទម្រង់ /etc/cron.d ដែលមានជួរអ្នកប្រើ។",
    ),
    use: T(
      "Use it to prepare a crontab you can review and install yourself with crontab -e or by copying a file to /etc/cron.d.",
      "ប្រើដើម្បីរៀបចំ crontab ដែលអ្នកអាចពិនិត្យ ហើយដំឡើងដោយខ្លួនឯងជាមួយ crontab -e ឬចម្លងឯកសារទៅ /etc/cron.d។",
    ),
    lim: T(
      `${GEN_LIMIT[0]} Nothing is installed or run. Cron runs jobs with a minimal environment, so use absolute paths; % in a command must be escaped as \\% (done here).`,
      `${GEN_LIMIT[1]} គ្មានអ្វីត្រូវបានដំឡើង ឬដំណើរការទេ។ cron ដំណើរការការងារដោយបរិយាកាសតិចតួច ដូច្នេះប្រើផ្លូវពេញ ហើយ % ក្នុងពាក្យបញ្ជាត្រូវ escape ជា \\% (ធ្វើនៅទីនេះ)។`,
    ),
    opts: [
      ...FIELD_OPTS(),
      f(
        "command",
        "/usr/local/bin/backup.sh",
        "Command to run (text only, never executed).",
        "ពាក្យបញ្ជាដែលត្រូវដំណើរការ (គ្រាន់តែជាអត្ថបទ មិនដំណើរការទេ)។",
      ),
      f("user", "root", "User column for /etc/cron.d and /etc/crontab files.", "ជួរអ្នកប្រើសម្រាប់ឯកសារ /etc/cron.d និង /etc/crontab។"),
      f("mailto", "", 'Value of MAILTO (empty: no MAILTO line; "" would silence mail).', "តម្លៃ MAILTO (ទទេ៖ គ្មានបន្ទាត់ MAILTO)។"),
      f("logfile", "/var/log/backup.log", "Log file for output (empty: no redirect).", "ឯកសារ log សម្រាប់លទ្ធផល (ទទេ៖ មិនបញ្ជូនបន្ត)។"),
      tzOpt(),
      fromOpt,
      countOpt(5, 100),
      langOpt,
    ],
    s: [
      { ...B, command: "/usr/local/bin/backup.sh", user: "root", logfile: "/var/log/backup.log" },
      {
        ...B,
        minute: "0",
        hour: "2",
        days: "sun",
        command: "tar czf /backup/$(date +%F).tgz /data",
        mailto: "ops@example.com",
        logfile: "",
      },
    ],
    rel: ["standard-5-field-cron-generator", "unix-cron-generator", "docker-cron-expression-generator", "cron-expression-validator"],
    refs: [...GEN_REFS, "man-crontab-5"],
    run: (o) => {
      const cmd = escapePercent((o.str("command", "") ?? "").trim() || "/path/to/command");
      const user = (o.str("user", "root") ?? "root").trim() || "root";
      const mailto = (o.str("mailto", "") ?? "").trim();
      const log = (o.str("logfile", "") ?? "").trim();
      const full = `${cmd}${log ? ` >> ${log} 2>&1` : ""}`;
      const expr = sourceLine(o);
      const head = [
        "SHELL=/bin/bash",
        "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
        ...(mailto ? [`MAILTO=${mailto}`] : []),
      ];
      const text = [
        `# user crontab (crontab -e)`,
        ...head,
        `# ${say(["scheduled job", "ការងារតាមកាលវិភាគ"], "en")}`,
        `${expr} ${full}`,
        "",
        "# /etc/cron.d/<name> (no dots in the file name; needs a user column)",
        ...head,
        `${expr} ${user} ${full}`,
        "",
        "# install: crontab -e   |   sudo cp file /etc/cron.d/myjob && sudo chmod 644 /etc/cron.d/myjob",
      ].join("\n");
      return emitSchedule(o, { srcs: [expr], target: "unix", extra: [{ title: ["Crontab file", "ឯកសារ crontab"], text }] });
    },
  }),
  "quartz-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron Quartz",
    ov: T(
      "Builds a Quartz expression from simple fields, converting the Unix day-of-week and day-of-month rules to Quartz's ? rule, and writes the Java CronScheduleBuilder code.",
      "បង្កើតកន្សោម Quartz ពីវាលសាមញ្ញ ដោយបម្លែងច្បាប់ថ្ងៃ Unix ទៅច្បាប់ ? របស់ Quartz ហើយសរសេរកូដ Java CronScheduleBuilder។",
    ),
    use: T(
      "Use it for Quartz and Quartz-based Java and .NET job schedulers.",
      "ប្រើសម្រាប់ Quartz និង scheduler ការងារ Java និង .NET ដែលផ្អែកលើ Quartz។",
    ),
    lim: T(
      `${GEN_LIMIT[0]} Quartz numbers Sunday as 1; names avoid mix-ups. Where Unix's OR rule applies, the tool lists two expressions.`,
      `${GEN_LIMIT[1]} Quartz រាប់អាទិត្យជា 1 ឈ្មោះជួយជៀសវាងការច្រលំ។ ពេលច្បាប់ OR របស់ Unix អនុវត្ត ឧបករណ៍រាយកន្សោមពីរ។`,
    ),
    opts: platformOpts(),
    s: [B, S2({ minute: "0", hour: "12", dom: "1", days: "*", timezone: "Europe/London" })],
    rel: ["advanced-cron-expression-builder", "quartz-scheduler-time-zone-generator", "unix-cron-to-quartz-cron", "quartz-cron-validator"],
    refs: GEN_REFS,
    run: (o) =>
      platform(o, "quartz", (e, c) => ({
        title: ["Java (Quartz)", "Java (Quartz)"],
        text: e
          .map(
            (x, i) =>
              `Trigger trigger${e.length > 1 ? i + 1 : ""} = TriggerBuilder.newTrigger()\n    .withIdentity("${c.name}${e.length > 1 ? i + 1 : ""}")\n    .withSchedule(CronScheduleBuilder.cronSchedule("${x}")${c.zone !== "UTC" ? `\n        .inTimeZone(TimeZone.getTimeZone("${c.zone}"))` : ""})\n    .build();`,
          )
          .join("\n\n"),
      })),
  }),
  "spring-boot-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron Spring Boot",
    ov: T(
      "Writes the Spring Boot @Scheduled(cron = ...) method with the 6-field Spring expression and the zone attribute, plus the @EnableScheduling class and a property-based variant.",
      "សរសេរ method @Scheduled(cron = ...) របស់ Spring Boot ជាមួយកន្សោម Spring 6 វាល និង attribute zone បូកនឹងថ្នាក់ @EnableScheduling និងទម្រង់ផ្អែកលើ property។",
    ),
    use: T(
      "Use it to put a schedule into a Spring Boot application and keep the cron text in application.properties.",
      "ប្រើដើម្បីដាក់កាលវិភាគក្នុងកម្មវិធី Spring Boot ហើយរក្សាអត្ថបទ cron ក្នុង application.properties។",
    ),
    lim: T(
      `${GEN_LIMIT[0]} Spring cron has six fields (seconds first), accepts names and counts 0 or 7 as Sunday; it has no year field.`,
      `${GEN_LIMIT[1]} cron របស់ Spring មានប្រាំមួយវាល (វិនាទីមុន) ទទួលឈ្មោះ និងរាប់ 0 ឬ 7 ជាអាទិត្យ គ្មានវាលឆ្នាំទេ។`,
    ),
    opts: platformOpts(f("name", "runReport", "Name of the Java method.", "ឈ្មោះ method Java។")),
    s: [B, S2({ minute: "0", hour: "2", days: "*", timezone: "Asia/Phnom_Penh", name: "nightlyCleanup" })],
    rel: ["spring-scheduler-cron-generator", "spring-scheduler-time-zone-generator", "spring-cron-validator", "unix-cron-to-spring-cron"],
    refs: ["spring-scheduling", "spring-cronexpression", "iana-tz"],
    run: (o) =>
      platform(o, "spring", (e, c) => ({
        title: ["Spring Boot", "Spring Boot"],
        text: `@SpringBootApplication\n@EnableScheduling\npublic class App { }\n\n@Component\npublic class Jobs {\n    @Scheduled(cron = "${e[0]}"${c.zone !== "UTC" ? `, zone = "${c.zone}"` : ""})\n    public void ${(c.name || "run").replace(/[^A-Za-z0-9_]/g, "") || "run"}() {\n        // job body\n    }\n\n    // or keep the text in application.properties: app.cron=${e[0]}\n    @Scheduled(cron = "\${app.cron}"${c.zone !== "UTC" ? `, zone = "${c.zone}"` : ""})\n    public void configurable() { }\n}`,
      })),
  }),
  "spring-scheduler-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron Spring Scheduler",
    ov: T(
      "Writes the programmatic Spring code: a CronTrigger with a TaskScheduler and CronExpression.parse(...).next(...) to check the next run, using the 6-field expression.",
      "សរសេរកូដ Spring ដោយកម្មវិធី៖ CronTrigger ជាមួយ TaskScheduler និង CronExpression.parse(...).next(...) ដើម្បីពិនិត្យការដំណើរការបន្ទាប់ ដោយប្រើកន្សោម 6 វាល។",
    ),
    use: T(
      "Use it when jobs are created at runtime instead of with an annotation.",
      "ប្រើពេលការងារត្រូវបានបង្កើតពេលដំណើរការ ជំនួសដោយ annotation។",
    ),
    lim: T(
      `${GEN_LIMIT[0]} CronExpression needs Spring Framework 5.3 or later.`,
      `${GEN_LIMIT[1]} CronExpression ត្រូវការ Spring Framework 5.3 ឬថ្មីជាង។`,
    ),
    opts: platformOpts(),
    s: [B, S2({ minute: "0", hour: "9", days: "*", timezone: "Europe/London" })],
    rel: ["spring-boot-cron-generator", "spring-scheduler-time-zone-generator", "spring-cron-validator", "cron-next-execution-calculator"],
    refs: ["spring-scheduling", "spring-cronexpression", "iana-tz"],
    run: (o) =>
      platform(o, "spring", (e, c) => ({
        title: ["Spring (programmatic)", "Spring (ដោយកម្មវិធី)"],
        text: `ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();\nscheduler.initialize();\nscheduler.schedule(task, new CronTrigger("${e[0]}", TimeZone.getTimeZone("${c.zone}")));\n\n// check the next run\nCronExpression expr = CronExpression.parse("${e[0]}");\nZonedDateTime next = expr.next(ZonedDateTime.now(ZoneId.of("${c.zone}")));`,
      })),
  }),
  "kubernetes-cronjob-expression-generator": mk({
    kh: "កម្មវិធីបង្កើតកន្សោម cron Kubernetes CronJob",
    ov: T(
      "Builds the schedule of a Kubernetes CronJob and a ready manifest with concurrencyPolicy, startingDeadlineSeconds, history limits and spec.timeZone.",
      "បង្កើតកាលវិភាគរបស់ Kubernetes CronJob និង manifest ស្រេចជាមួយ concurrencyPolicy startingDeadlineSeconds ដែនកំណត់ប្រវត្តិ និង spec.timeZone។",
    ),
    use: T(
      "Use it to write a CronJob that does not pile up when a run takes long (Forbid) and does not stop after missed runs (startingDeadlineSeconds).",
      "ប្រើដើម្បីសរសេរ CronJob ដែលមិនកកស្ទះពេលការដំណើរការយូរ (Forbid) ហើយមិនឈប់បន្ទាប់ពីខកខាន (startingDeadlineSeconds)។",
    ),
    lim: T(
      `${GEN_LIMIT[0]} Kubernetes cron has five fields, no names for months beyond JAN-DEC and no L, W, #. The manifest is text only and is not applied. spec.timeZone needs Kubernetes 1.27 or later.`,
      `${GEN_LIMIT[1]} cron របស់ Kubernetes មានប្រាំវាល គ្មាន L W # ទេ។ manifest គ្រាន់តែជាអត្ថបទ ហើយមិនត្រូវបានអនុវត្តទេ។ spec.timeZone ត្រូវការ Kubernetes 1.27 ឬថ្មីជាង។`,
    ),
    opts: platformOpts(
      f("name", "my-job", "Name of the CronJob (lower case letters, digits and -).", "ឈ្មោះ CronJob (អក្សរតូច លេខ និង -)។"),
      selOpt(
        "concurrency",
        ["Allow", "Forbid", "Replace"],
        "Forbid",
        "concurrencyPolicy: what to do if the previous job is still running.",
        "concurrencyPolicy៖ អ្វីដែលត្រូវធ្វើបើការងារមុនកំពុងដំណើរការ។",
      ),
      f("deadline", "300", "startingDeadlineSeconds (empty to omit).", "startingDeadlineSeconds (ទទេដើម្បីលុបចោល)។"),
      f("image", "busybox:1.36", "Container image.", "image របស់ container។"),
    ),
    s: [B, S2({ minute: "0", hour: "1", days: "*", timezone: "Asia/Phnom_Penh", concurrency: "Replace", name: "nightly-report" })],
    rel: [
      "kubernetes-cronjob-time-zone-generator",
      "kubernetes-cron-validator",
      "cron-to-kubernetes-cronjob-converter",
      "cron-missed-schedule-calculator",
    ],
    refs: ["k8s-cronjob", "k8s-cronjob-task", "iana-tz"],
    run: (o) =>
      platform(o, "k8s", (e, c) => ({
        title: ["Kubernetes CronJob manifest", "manifest របស់ Kubernetes CronJob"],
        text: `apiVersion: batch/v1\nkind: CronJob\nmetadata:\n  name: ${c.name.toLowerCase().replace(/[^a-z0-9-]/g, "-")}\nspec:\n  schedule: "${e[0]}"\n${c.zone !== "UTC" ? `  timeZone: "${c.zone}"\n` : ""}  concurrencyPolicy: ${o.choice("concurrency", ["Allow", "Forbid", "Replace"] as const, "Forbid")}\n${(o.str("deadline", "300") ?? "").trim() ? `  startingDeadlineSeconds: ${Math.max(0, Math.floor(Number(o.str("deadline", "300")) || 0))}\n` : ""}  successfulJobsHistoryLimit: 3\n  failedJobsHistoryLimit: 1\n  jobTemplate:\n    spec:\n      template:\n        spec:\n          restartPolicy: OnFailure\n          containers:\n            - name: job\n              image: ${(o.str("image", "busybox:1.36") ?? "busybox").trim()}\n              command: ["echo", "replace me"]`,
      })),
  }),
  ...generatorMoreTools,
};
void DIALECT_IDS;
void DOW_NAMES;
void out;
