/* Cron time zone tools (part 2): gap and fold detectors, and the generators that put a time zone into a schedule for crontab, Spring, Quartz, Kubernetes and Cloud Scheduler. */
import { T, mk, FROM } from "../core/a-kit";
import { TZ_LIMIT, TZ_REFS, dstReport, hasDst, namedZone, zoneOpt } from "../core/a-tz";
import { DIALECTS, DIALECT_NAMES, type DialectId } from "../core/cron-dialects";
import { convertCron } from "../core/cron-format";
import { toOnCalendar } from "../core/a-conv";
import { nextRuns } from "../core/cron-next";
import {
  dialectOpt,
  exprOpt,
  fromOpt,
  langOf,
  langOpt,
  loadCron,
  numOpt,
  readWhen,
  runList,
  say,
  seedOpt,
  stop,
  tzOpt,
} from "../core/cron-common";
import { out, type CronOption, type CronTool } from "../core/spec";
import { parseCron, type Cron } from "../core/cron-parse";
import { now } from "../core/clock";

const yearOpt = numOpt("year", 0, 0, 9000, "Year to check (0 = year of the reference time).", "ឆ្នាំដែលត្រូវពិនិត្យ (0 = ឆ្នាំនៃពេលយោង)។");
const X = (extra: Record<string, string | number | boolean>) => ({ from: FROM, ...extra });
const modelNote = T(
  " What really happens is decided by your scheduler: the tool shows the model of the chosen dialect.",
  " អ្វីដែលកើតឡើងពិតត្រូវសម្រេចដោយ scheduler របស់អ្នក ឧបករណ៍បង្ហាញគំរូនៃគ្រាមភាសាដែលបានជ្រើស។",
);

function fmtZoneName(z: string): string {
  return z;
}

/** Shared engine of the snippet generators: parse, convert to a target dialect and wrap in platform text. */
function snippet(
  o: Parameters<CronTool["run"]>[0],
  text: string,
  target: DialectId,
  file: string,
  wrap: (expr: string, zone: string, extra: { name: string; notes: string[] }) => string,
) {
  const l = loadCron(o, text);
  const given = (o.str("timezone", "") ?? "").trim();
  const zoneName = given || l.c.tz || "";
  if (!zoneName) stop(["Give a time zone, for example Asia/Phnom_Penh.", "សូមផ្តល់តំបន់ម៉ោង ឧទាហរណ៍ Asia/Phnom_Penh។"]);
  const z = namedZone(o, "timezone", zoneName);
  if (z.isFixed && target !== "eventbridge")
    stop([
      `${z.id} is a fixed offset. ${DIALECT_NAMES[target][0]} needs an IANA name such as Asia/Phnom_Penh.`,
      `${z.id} ជា offset ថេរ។ ${DIALECT_NAMES[target][0]} ត្រូវការឈ្មោះ IANA ដូចជា Asia/Phnom_Penh។`,
    ]);
  const r = convertCron(l.c, target);
  if (!r.ok) stop(r.error ?? ["Cannot convert this schedule.", "មិនអាចបម្លែងកាលវិភាគនេះបានទេ។"]);
  const lang = l.lang;
  const notes = r.notes.filter((n) => n.kind !== "info").map((n) => `- ${say(n.msg, lang)}`);
  const body = r.expressions
    .map((e) => wrap(e.replace(/^CRON_TZ=\S+\s+/, ""), z.id, { name: o.str("name", "my-job") ?? "my-job", notes }))
    .join("\n\n");
  const runs = nextRuns(l.c, l.from, 3, { zone: z });
  return out(
    [
      body,
      "",
      `${say(["Next runs in", "ការដំណើរការបន្ទាប់ក្នុង"], lang)} ${z.id}:`,
      runList(runs, lang),
      ...(notes.length ? ["", say(["Notes", "កំណត់ចំណាំ"], lang) + ":", ...notes] : []),
      ...(hasDst(z, l.from)
        ? [
            "",
            say(
              [
                `${z.id} uses daylight saving: check the listed runs around the changes (see the DST preview tool).`,
                `${z.id} ប្រើម៉ោងរដូវក្តៅ សូមពិនិត្យការដំណើរការជុំវិញការប្តូរ (មើលឧបករណ៍មើលម៉ោងរដូវក្តៅ)។`,
              ],
              lang,
            ),
          ]
        : []),
    ].join("\n"),
    file,
  );
}

const nameOpt: CronOption = {
  name: "name",
  type: "text",
  default: "my-job",
  desc: ["Name of the job, resource or method used in the snippet.", "ឈ្មោះការងារ ធនធាន ឬ method ដែលប្រើក្នុង snippet។"],
};
const sOpts = (def: string): CronOption[] => [
  exprOpt(),
  zoneOpt("timezone", def, "IANA time zone the schedule is written in.", "តំបន់ម៉ោង IANA ដែលកាលវិភាគត្រូវបានសរសេរ។"),
  dialectOpt(),
  nameOpt,
  fromOpt,
  seedOpt,
  langOpt,
];

function genTool(
  kh: string,
  ov: [string, string],
  use: [string, string],
  lim: [string, string],
  target: DialectId,
  file: string,
  rel: string[],
  refs: string[],
  samples: [string, string],
  wrap: Parameters<typeof snippet>[4],
): CronTool {
  return mk({
    kh,
    ov: T(...ov),
    use: T(...use),
    lim: T(`${TZ_LIMIT[0]} ${lim[0]}`, `${TZ_LIMIT[1]} ${lim[1]}`),
    opts: sOpts("Asia/Phnom_Penh"),
    s: [X({ input: samples[0], timezone: "Asia/Phnom_Penh" }), X({ input: samples[1], timezone: "Europe/London", name: "report" })],
    rel,
    refs,
    input: true,
    run: (o, text) => snippet(o, text, target, file, wrap),
  });
}
const camel = (s: string) =>
  s.replace(/[^A-Za-z0-9]+(.)?/g, (_, c: string | undefined) => (c ? c.toUpperCase() : "")).replace(/^[A-Z]/, (c) => c.toLowerCase()) ||
  "job";

export const timezoneMoreTools: Record<string, CronTool> = {
  "cron-ambiguous-local-time-detector": mk({
    kh: "កម្មវិធីរកម៉ោងក្នុងតំបន់មិនច្បាស់ cron",
    ov: T(
      "Finds the local times that happen twice when clocks go back (the fall-back overlap) and tells whether a schedule has runs in that overlap.",
      "រកម៉ោងក្នុងតំបន់ដែលកើតឡើងពីរដងពេលនាឡិកាថយក្រោយ (ការត្រួតគ្នាពេលថយ) ហើយប្រាប់ថាកាលវិភាគមានការដំណើរការក្នុងការត្រួតគ្នានោះឬអត់។",
    ),
    use: T(
      "Use it for jobs at 01:00-02:59 in zones that change the clock: they may run twice or once depending on the scheduler.",
      "ប្រើសម្រាប់ការងារម៉ោង 01:00-02:59 ក្នុងតំបន់ដែលប្តូរនាឡិកា៖ វាអាចដំណើរការពីរដង ឬម្តងអាស្រ័យលើ scheduler។",
    ),
    lim: T(`${TZ_LIMIT[0]}${modelNote[0]}`, `${TZ_LIMIT[1]}${modelNote[1]}`),
    opts: [
      exprOpt("Optional cron expression (empty lists only the overlaps).", "កន្សោម cron ស្រេចចិត្ត (ទទេ រាយតែការត្រួតគ្នា)។"),
      tzOpt(),
      dialectOpt(),
      fromOpt,
      yearOpt,
      seedOpt,
      langOpt,
    ],
    s: [X({ input: "30 1 * * *", timezone: "America/New_York", year: 2026 }), X({ input: "", timezone: "Europe/London", year: 2026 })],
    rel: [
      "cron-missing-local-time-detector",
      "cron-daylight-saving-time-analyzer",
      "cron-dst-transition-preview",
      "cron-time-zone-schedule-generator",
    ],
    refs: TZ_REFS,
    input: true,
    run: (o, text) => dstReport(o, text, "fold"),
  }),
  "cron-missing-local-time-detector": mk({
    kh: "កម្មវិធីរកម៉ោងក្នុងតំបន់ដែលបាត់ cron",
    ov: T(
      "Finds the local times that do not exist when clocks jump forward (the spring-forward gap) and tells whether a schedule has runs inside the gap.",
      "រកម៉ោងក្នុងតំបន់ដែលមិនមានពេលនាឡិកាលោតទៅមុខ (ចន្លោះពេលលោត) ហើយប្រាប់ថាកាលវិភាគមានការដំណើរការក្នុងចន្លោះនោះឬអត់។",
    ),
    use: T(
      "Use it for jobs at 02:00-02:59 in New York or Europe: on one night a year that time does not exist and the run may be skipped or shifted.",
      "ប្រើសម្រាប់ការងារម៉ោង 02:00-02:59 ក្នុងញូវយ៉ក ឬអឺរ៉ុប៖ មួយយប់ក្នុងមួយឆ្នាំម៉ោងនោះមិនមាន ហើយការដំណើរការអាចត្រូវរំលង ឬរុញ។",
    ),
    lim: T(`${TZ_LIMIT[0]}${modelNote[0]}`, `${TZ_LIMIT[1]}${modelNote[1]}`),
    opts: [
      exprOpt("Optional cron expression (empty lists only the gaps).", "កន្សោម cron ស្រេចចិត្ត (ទទេ រាយតែចន្លោះ)។"),
      tzOpt(),
      dialectOpt(),
      fromOpt,
      yearOpt,
      seedOpt,
      langOpt,
    ],
    s: [
      X({ input: "30 2 * * *", timezone: "America/New_York", year: 2026 }),
      X({ input: "0 1 * * *", timezone: "Europe/London", year: 2026 }),
    ],
    rel: [
      "cron-ambiguous-local-time-detector",
      "cron-daylight-saving-time-analyzer",
      "cron-dst-transition-preview",
      "cron-time-zone-schedule-generator",
    ],
    refs: TZ_REFS,
    input: true,
    run: (o, text) => dstReport(o, text, "gap"),
  }),
  "cron-time-zone-schedule-generator": mk({
    kh: "កម្មវិធីបង្កើតកាលវិភាគ cron តាមតំបន់ម៉ោង",
    ov: T(
      "Builds a daily or weekly schedule at a local time in a chosen zone and writes it for crontab (CRON_TZ), Spring, Kubernetes, Quartz and a UTC-only form, with the UTC time of the first runs.",
      "បង្កើតកាលវិភាគប្រចាំថ្ងៃ ឬសប្តាហ៍នៅម៉ោងក្នុងតំបន់ក្នុងតំបន់ដែលបានជ្រើស ហើយសរសេរសម្រាប់ crontab (CRON_TZ) Spring Kubernetes Quartz និងទម្រង់ UTC ប៉ុណ្ណោះ ជាមួយម៉ោង UTC នៃការដំណើរការដំបូង។",
    ),
    use: T(
      "Use it when the job must run at a fixed wall-clock time, such as 08:30 Phnom Penh time on weekdays.",
      "ប្រើពេលការងារត្រូវដំណើរការនៅម៉ោងនាឡិកាថេរ ដូចជា 08:30 ម៉ោងភ្នំពេញថ្ងៃធ្វើការ។",
    ),
    lim: TZ_LIMIT,
    opts: [
      { name: "time", type: "text", default: "08:30", desc: ["Local time of day, HH:MM (24-hour).", "ម៉ោងក្នុងថ្ងៃក្នុងតំបន់ HH:MM (24 ម៉ោង)។"] },
      {
        name: "days",
        type: "text",
        default: "mon-fri",
        desc: ["Days: * for every day, or names such as mon-fri or sat,sun.", "ថ្ងៃ៖ * សម្រាប់រាល់ថ្ងៃ ឬឈ្មោះដូចជា mon-fri ឬ sat,sun។"],
      },
      zoneOpt("timezone", "Asia/Phnom_Penh", "IANA time zone of the local time.", "តំបន់ម៉ោង IANA នៃម៉ោងក្នុងតំបន់។"),
      fromOpt,
      langOpt,
    ],
    s: [X({ time: "08:30", days: "mon-fri", timezone: "Asia/Phnom_Penh" }), X({ time: "09:00", days: "*", timezone: "America/New_York" })],
    rel: [
      "cron-tz-configuration-generator",
      "cron-local-time-to-utc-converter",
      "cron-dst-transition-preview",
      "kubernetes-cronjob-time-zone-generator",
    ],
    refs: TZ_REFS,
    run: (o) => {
      const t = /^(\d{1,2}):(\d{2})$/.exec((o.str("time", "08:30") ?? "").trim());
      if (!t || +t[1] > 23 || +t[2] > 59) stop(["Time must look like 08:30.", "ម៉ោងត្រូវមើលទៅដូច 08:30។"]);
      const days = (o.str("days", "mon-fri") ?? "*").trim().toLowerCase() || "*";
      const expr = `${+(t as RegExpExecArray)[2]} ${+(t as RegExpExecArray)[1]} * * ${days}`;
      const text = expr;
      const z = namedZone(o, "timezone", "Asia/Phnom_Penh");
      const pr = parseCron(text, "unix");
      if (!pr.ok || !pr.cron)
        stop(
          pr.issues.find((i) => i.severity === "error")?.msg ?? [
            "Invalid days. Use * or names such as mon-fri.",
            "ថ្ងៃមិនត្រឹមត្រូវ។ ប្រើ * ឬឈ្មោះដូចជា mon-fri។",
          ],
        );
      const l = { c: pr.cron as Cron, from: readWhen(o, "from", z, now()), lang: langOf(o) };
      const lang = l.lang;
      const lines = [
        `${say(["Local schedule", "កាលវិភាគក្នុងតំបន់"], lang)}: ${expr}  (${z.id})`,
        "",
        "crontab (cronie/Vixie with CRON_TZ):",
        `  CRON_TZ=${z.id}`,
        `  ${expr} /path/to/job`,
        "",
        "Spring:",
        `  @Scheduled(cron = "0 ${expr}", zone = "${z.id}")`,
        "",
        "Kubernetes CronJob:",
        `  spec.schedule: "${expr}"`,
        `  spec.timeZone: "${z.id}"`,
        "",
        "Quartz:",
        `  CronScheduleBuilder.cronSchedule("0 ${+(t as RegExpExecArray)[2]} ${+(t as RegExpExecArray)[1]} ? * ${days === "*" ? "*" : days.toUpperCase()}").inTimeZone(TimeZone.getTimeZone("${z.id}"))`,
        "",
        `${say(["Next runs", "ការដំណើរការបន្ទាប់"], lang)}:`,
        runList(nextRuns(l.c, l.from, 4, { zone: z }), lang),
      ];
      if (hasDst(z, l.from))
        lines.push(
          "",
          say(
            [
              "A UTC-only form would drift by one hour twice a year in this zone: keep the time zone setting instead.",
              "ទម្រង់ UTC ប៉ុណ្ណោះនឹងរសាត់មួយម៉ោងពីរដងក្នុងមួយឆ្នាំក្នុងតំបន់នេះ សូមរក្សាការកំណត់តំបន់ម៉ោងជំនួស។",
            ],
            lang,
          ),
        );
      return out(lines.join("\n"), "time-zone-schedule.txt");
    },
  }),
  "cron-tz-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ CRON_TZ",
    ov: T(
      "Writes the lines that set a time zone for a crontab: CRON_TZ=, TZ= and the cronie/Vixie notes, plus the equivalent systemd OnCalendar and the Kubernetes field.",
      "សរសេរបន្ទាត់ដែលកំណត់តំបន់ម៉ោងសម្រាប់ crontab៖ CRON_TZ= TZ= និងកំណត់ចំណាំ cronie/Vixie បូកនឹង systemd OnCalendar ដែលស្មើ និងវាល Kubernetes។",
    ),
    use: T(
      "Use it to put a schedule into a crontab with its zone, or to see which scheduler honours CRON_TZ.",
      "ប្រើដើម្បីដាក់កាលវិភាគក្នុង crontab ជាមួយតំបន់របស់វា ឬមើលថា scheduler ណាគោរព CRON_TZ។",
    ),
    lim: T(
      `${TZ_LIMIT[0]} CRON_TZ is supported by cronie, Debian/Ubuntu cron 3.0pl1-137+ and Kubernetes; the original Vixie cron, BusyBox and macOS cron ignore it and run in the system time zone. Check man 5 crontab on your host.`,
      `${TZ_LIMIT[1]} CRON_TZ ត្រូវបានគាំទ្រដោយ cronie, cron របស់ Debian/Ubuntu 3.0pl1-137+ និង Kubernetes cron Vixie ដើម BusyBox និង cron របស់ macOS មិនអើពើវា ហើយដំណើរការតាមតំបន់ម៉ោងប្រព័ន្ធ។ ពិនិត្យ man 5 crontab លើម៉ាស៊ីនរបស់អ្នក។`,
    ),
    opts: sOpts("Asia/Phnom_Penh"),
    s: [X({ input: "30 8 * * 1-5", timezone: "Asia/Phnom_Penh" }), X({ input: "0 2 * * *", timezone: "America/New_York", name: "backup" })],
    rel: [
      "cron-time-zone-schedule-generator",
      "kubernetes-cronjob-time-zone-generator",
      "cron-time-zone-validator",
      "cron-dst-transition-preview",
    ],
    refs: [...TZ_REFS, "man-crontab-5"],
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text, "unix");
      const z = namedZone(o, "timezone", l.c.tz ?? "Asia/Phnom_Penh");
      const u = convertCron(l.c, "unix");
      if (!u.ok) stop(u.error ?? ["Cannot write this as a Vixie crontab line.", "មិនអាចសរសេរជាបន្ទាត់ crontab Vixie បានទេ។"]);
      const sd = toOnCalendar(l.c, z.id);
      const lang = l.lang;
      return out(
        [
          `# ${say(["Option 1: CRON_TZ for the lines below it (cronie, Debian/Ubuntu cron, Kubernetes)", "ជម្រើស 1៖ CRON_TZ សម្រាប់បន្ទាត់ខាងក្រោម (cronie, cron របស់ Debian/Ubuntu, Kubernetes)"], lang)}`,
          `CRON_TZ=${z.id}`,
          `${u.expressions[0].replace(/^CRON_TZ=\S+\s+/, "")} /path/to/${o.str("name", "my-job")}`,
          "",
          `# ${say(["Option 2: TZ in the job environment (affects the command, not the schedule on most crons)", "ជម្រើស 2៖ TZ ក្នុងបរិយាកាសការងារ (ប៉ះពាល់ពាក្យបញ្ជា មិនមែនកាលវិភាគលើ cron ភាគច្រើន)"], lang)}`,
          `TZ=${z.id}`,
          "",
          `# ${say(["Option 3: systemd timer (OnCalendar accepts a zone name as the last word)", "ជម្រើស 3៖ systemd timer (OnCalendar ទទួលឈ្មោះតំបន់ជាពាក្យចុងក្រោយ)"], lang)}`,
          ...(sd.ok
            ? sd.lines.map((x) => `OnCalendar=${x}`)
            : [`# ${say(sd.reason, lang)}`]),
          "",
          `# ${say(["Next runs", "ការដំណើរការបន្ទាប់"], lang)} (${z.id})`,
          ...runList(nextRuns(l.c, l.from, 3, { zone: z }), lang)
            .split("\n")
            .map((x) => `# ${x}`),
        ].join("\n"),
        "cron-tz.txt",
      );
    },
  }),
  "spring-scheduler-time-zone-generator": genTool(
    "កម្មវិធីបង្កើតតំបន់ម៉ោង Spring Scheduler",
    [
      "Writes the Spring @Scheduled annotation (and the TaskScheduler/CronTrigger form) with the cron expression and zone, converting a standard 5-field expression to Spring's 6 fields.",
      "សរសេរ annotation @Scheduled របស់ Spring (និងទម្រង់ TaskScheduler/CronTrigger) ជាមួយកន្សោម cron និងតំបន់ ដោយបម្លែងកន្សោម 5 វាលទៅ 6 វាលរបស់ Spring។",
    ],
    [
      "Use it so a Spring job runs at local business time instead of the server's default zone.",
      "ប្រើដើម្បីឱ្យការងារ Spring ដំណើរការតាមម៉ោងធ្វើការក្នុងតំបន់ ជំនួសតំបន់លំនាំដើមរបស់ម៉ាស៊ីន។",
    ],
    [
      "Spring uses its own 6-field format (seconds first, day 0/7 = Sunday, names allowed).",
      "Spring ប្រើទ្រង់ទ្រាយ 6 វាលផ្ទាល់ខ្លួន (វិនាទីមុន ថ្ងៃ 0/7 = អាទិត្យ អនុញ្ញាតឈ្មោះ)។",
    ],
    "spring",
    "spring-time-zone.txt",
    ["spring-boot-cron-generator", "spring-scheduler-cron-generator", "quartz-scheduler-time-zone-generator", "spring-cron-validator"],
    ["spring-scheduling", "spring-cronexpression", "iana-tz"],
    ["30 8 * * 1-5", "0 0 * * *"],
    (e, z, x) =>
      `@Scheduled(cron = "${e}", zone = "${z}")\npublic void ${camel(x.name)}() {\n    // job body\n}\n\n// ${"programmatic form"}\nscheduler.schedule(task, new CronTrigger("${e}", TimeZone.getTimeZone("${z}")));`,
  ),
  "quartz-scheduler-time-zone-generator": genTool(
    "កម្មវិធីបង្កើតតំបន់ម៉ោង Quartz Scheduler",
    [
      "Writes the Quartz CronScheduleBuilder code with inTimeZone and the Quartz expression (seconds first, ? in one day field).",
      "សរសេរកូដ CronScheduleBuilder របស់ Quartz ជាមួយ inTimeZone និងកន្សោម Quartz (វិនាទីមុន ? ក្នុងវាលថ្ងៃមួយ)។",
    ],
    [
      "Use it to pin a Quartz trigger to a zone so it follows daylight saving correctly.",
      "ប្រើដើម្បីភ្ជាប់ trigger របស់ Quartz នឹងតំបន់ ដើម្បីឱ្យវាតាមម៉ោងរដូវក្តៅបានត្រឹមត្រូវ។",
    ],
    ["Quartz requires exactly one ? in the day fields and numbers Sunday as 1.", "Quartz ត្រូវការ ? មួយយ៉ាងពិតប្រាកដក្នុងវាលថ្ងៃ និងរាប់អាទិត្យជា 1។"],
    "quartz",
    "quartz-time-zone.txt",
    ["quartz-cron-validator", "unix-cron-to-quartz-cron", "spring-scheduler-time-zone-generator", "cron-dst-transition-preview"],
    ["quartz-crontrigger", "iana-tz"],
    ["30 8 * * 1-5", "0 0 1 * *"],
    (e, z, x) =>
      `Trigger trigger = TriggerBuilder.newTrigger()\n    .withIdentity("${x.name}")\n    .withSchedule(CronScheduleBuilder.cronSchedule("${e}")\n        .inTimeZone(TimeZone.getTimeZone("${z}")))\n    .build();`,
  ),
  "kubernetes-cronjob-time-zone-generator": genTool(
    "កម្មវិធីបង្កើតតំបន់ម៉ោង Kubernetes CronJob",
    [
      "Writes a CronJob manifest with spec.schedule and spec.timeZone (stable since Kubernetes 1.27) and warns about the old CRON_TZ= prefix, which Kubernetes rejects in schedule.",
      "សរសេរ manifest របស់ CronJob ជាមួយ spec.schedule និង spec.timeZone (ស្ថិរភាពតាំងពី Kubernetes 1.27) ហើយព្រមានអំពីបុព្វបទ CRON_TZ= ចាស់ដែល Kubernetes បដិសេធក្នុង schedule។",
    ],
    [
      "Use it to run a CronJob at local time instead of the kube-controller-manager's time zone.",
      "ប្រើដើម្បីដំណើរការ CronJob តាមម៉ោងក្នុងតំបន់ ជំនួសតំបន់ម៉ោងរបស់ kube-controller-manager។",
    ],
    [
      "spec.timeZone needs Kubernetes 1.27 or later (beta from 1.25) and a valid IANA name; the manifest is text only and is not applied.",
      "spec.timeZone ត្រូវការ Kubernetes 1.27 ឬថ្មីជាង (beta ពី 1.25) និងឈ្មោះ IANA ត្រឹមត្រូវ manifest គ្រាន់តែជាអត្ថបទ ហើយមិនត្រូវបានអនុវត្តទេ។",
    ],
    "k8s",
    "cronjob-time-zone.yaml",
    [
      "kubernetes-cron-validator",
      "cron-to-kubernetes-cronjob-converter",
      "kubernetes-cronjob-expression-generator",
      "cron-tz-configuration-generator",
    ],
    ["k8s-cronjob", "k8s-cronjob-task", "iana-tz"],
    ["30 8 * * 1-5", "0 0 * * 0"],
    (e, z, x) =>
      `apiVersion: batch/v1\nkind: CronJob\nmetadata:\n  name: ${x.name.toLowerCase().replace(/[^a-z0-9-]/g, "-")}\nspec:\n  schedule: "${e}"\n  timeZone: "${z}"\n  jobTemplate:\n    spec:\n      template:\n        spec:\n          restartPolicy: OnFailure\n          containers:\n            - name: job\n              image: busybox\n              command: ["echo", "replace me"]`,
  ),
  "cloud-scheduler-time-zone-generator": genTool(
    "កម្មវិធីបង្កើតតំបន់ម៉ោង Cloud Scheduler",
    [
      "Writes the gcloud command for a Google Cloud Scheduler job with --schedule and --time-zone, using unix-cron format.",
      "សរសេរពាក្យបញ្ជា gcloud សម្រាប់ការងារ Google Cloud Scheduler ជាមួយ --schedule និង --time-zone ដោយប្រើទ្រង់ទ្រាយ unix-cron។",
    ],
    [
      "Use it to make a Cloud Scheduler job run at local time and follow daylight saving.",
      "ប្រើដើម្បីឱ្យការងារ Cloud Scheduler ដំណើរការតាមម៉ោងក្នុងតំបន់ និងតាមម៉ោងរដូវក្តៅ។",
    ],
    [
      "Cloud Scheduler uses unix-cron with an IANA zone; the command is text only and is never run.",
      "Cloud Scheduler ប្រើ unix-cron ជាមួយតំបន់ IANA ពាក្យបញ្ជាគ្រាន់តែជាអត្ថបទ ហើយមិនដំណើរការទេ។",
    ],
    "gcp",
    "cloud-scheduler-time-zone.txt",
    [
      "google-cloud-scheduler-cron-generator",
      "cron-to-google-cloud-scheduler-converter",
      "google-cloud-run-job-schedule-generator",
      "cron-time-zone-validator",
    ],
    ["cloud-scheduler", "iana-tz"],
    ["30 8 * * 1-5", "0 0 1 * *"],
    (e, z, x) =>
      `gcloud scheduler jobs create http ${x.name} \\\n  --schedule="${e}" \\\n  --time-zone="${z}" \\\n  --uri="https://example.com/run" \\\n  --http-method=POST`,
  ),
};
void fmtZoneName;
void DIALECTS;
void langOf;
