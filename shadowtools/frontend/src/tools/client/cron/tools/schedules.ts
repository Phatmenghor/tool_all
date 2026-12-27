/* Common schedule generators (part 1): every N seconds/minutes/hours, daily, weekly, monthly, yearly, weekday and business-hour schedules. */
import type { Opts } from "../../shared/opts";
import { T, mk, FROM } from "../core/a-kit";
import { emitSchedule, dowText, parseDays, parseTimes, targetOpt, timeGroups, unixLine, commandOpt } from "../core/a-sched";
import { boolOpt, countOpt, fromOpt, langOpt, numOpt, stop, strOpt, tzOpt } from "../core/cron-common";
import { compress } from "../core/cron-format";
import type { CronTool } from "../core/spec";
import { scheduleMoreTools } from "./schedules-more";

export const L_SCHED = T(
  "Writes the schedule as Unix five-field cron (Vixie rules) and converts it to other dialects, flagging everything lost. Run times are a simulation in the chosen time zone; nothing is executed and your platform's daylight saving handling may differ.",
  "សរសេរកាលវិភាគជា Unix cron ប្រាំវាល (ច្បាប់ Vixie) ហើយបម្លែងទៅគ្រាមភាសាផ្សេងដោយបង្ហាញអ្វីដែលបាត់បង់។ ម៉ោងដំណើរការគឺជាការក្លែងធ្វើក្នុងតំបន់ម៉ោងដែលបានជ្រើស គ្មានអ្វីដំណើរការទេ ហើយការគ្រប់គ្រងម៉ោងរដូវក្តៅរបស់វេទិកាអ្នកអាចខុសគ្នា។",
);
export const REFS_S = ["man-crontab-5", "quartz-crontrigger", "iana-tz"];
const B = { from: FROM, count: 3 };
const std = (def: Parameters<typeof targetOpt>[0] = "unix") => [targetOpt(def), tzOpt(), fromOpt, countOpt(5, 100), commandOpt, langOpt];
const time = (def = "09:00") =>
  strOpt(
    "time",
    def,
    "Time of day in 24-hour format HH:MM (12-hour 9:30pm is also accepted).",
    "ម៉ោងក្នុងថ្ងៃទម្រង់ ២៤ ម៉ោង HH:MM (ក៏ទទួល 9:30pm ដែរ)។",
  );
const days = (def: string) =>
  strOpt(
    "days",
    def,
    "Weekdays: names (mon,wed), numbers 0-6 (0 = Sunday), ranges (mon-fri) or weekdays / weekend / *.",
    "ថ្ងៃក្នុងសប្តាហ៍៖ ឈ្មោះ (mon,wed) លេខ 0-6 (0 = អាទិត្យ) ជួរ (mon-fri) ឬ weekdays / weekend / *។",
  );
const minuteOpt = (def = 0) => numOpt("minute", def, 0, 59, "Minute of the hour (0-59).", "នាទីនៃម៉ោង (0-59)។");
const oneTime = (o: Opts) => parseTimes(o.str("time", "09:00") ?? "09:00")[0];

function everyMinutes(n: number): CronTool {
  const kh = n === 1 ? "កម្មវិធីបង្កើត cron រាល់នាទី" : `កម្មវិធីបង្កើត cron រាល់ ${n} នាទី`;
  return mk({
    kh,
    ov: T(
      `Builds a cron schedule that runs every ${n === 1 ? "minute" : `${n} minutes`}, optionally limited to some hours and weekdays, and shows the next run times.`,
      `បង្កើតកាលវិភាគ cron ដែលដំណើរការរាល់ ${n === 1 ? "នាទី" : `${n} នាទី`} ដែលអាចកំណត់ត្រឹមម៉ោង និងថ្ងៃមួយចំនួន ហើយបង្ហាញម៉ោងដំណើរការបន្ទាប់។`,
    ),
    use: T(
      "Use it for polling, health checks and queue workers that must run often, and to see the exact minutes the schedule hits.",
      "ប្រើសម្រាប់ polling ការពិនិត្យសុខភាព និង worker ដែលត្រូវដំណើរការញឹកញាប់ ហើយមើលនាទីពិតប្រាកដដែលកាលវិភាគប៉ះ។",
    ),
    lim: T(
      `${L_SCHED[0]} Minute steps restart every hour, so only divisors of 60 give perfectly even gaps.`,
      `${L_SCHED[1]} ជំហាននាទីចាប់ផ្តើមឡើងវិញរាល់ម៉ោង ដូច្នេះមានតែតួចែករបស់ 60 ប៉ុណ្ណោះដែលផ្តល់ចន្លោះស្មើគ្នាល្អឥតខ្ចោះ។`,
    ),
    opts: [
      numOpt(
        "offset",
        0,
        0,
        59,
        `Minute where the pattern starts (0 to ${Math.max(0, n - 1)}); 0 runs at :00, :${String(n).padStart(2, "0")}, ...`,
        "នាទីដែលលំនាំចាប់ផ្តើម។ ០ ដំណើរការនៅនាទីទី ០ ដំបូង។",
      ),
      strOpt(
        "hours",
        "*",
        "Hours to limit the schedule to, such as 9-17 or 8,12,18. Use * for all hours.",
        "ម៉ោងដែលត្រូវកំណត់កាលវិភាគ ដូចជា 9-17 ឬ 8,12,18។ ប្រើ * សម្រាប់គ្រប់ម៉ោង។",
      ),
      days("*"),
      ...std(),
    ],
    s: [B, { ...B, offset: 2, hours: "9-17", days: "mon-fri", count: 5 }],
    rel: [
      "every-minute-cron-generator",
      "every-15-minutes-cron-generator",
      "business-hours-cron-generator",
      "cron-next-n-executions-calculator",
    ],
    refs: REFS_S,
    run: (o) => {
      const off = o.int("offset", 0, 0, 59);
      const vals: number[] = [];
      for (let m = off % n; m < 60; m += n) vals.push(m);
      const min = n === 1 ? "*" : off % n === 0 ? `*/${n}` : compress(vals, 0, 59);
      const hours = (o.str("hours", "*") ?? "*").trim() || "*";
      return emitSchedule(o, {
        srcs: [unixLine(min, hours, "*", "*", dowText(parseDays(o.str("days", "*") ?? "*")))],
        notes:
          n > 1 && 60 % n !== 0
            ? [
                T(
                  `${n} does not divide 60, so the gap before the top of each hour is shorter than ${n} minutes.`,
                  `${n} មិនចែក 60 ដាច់ ដូច្នេះចន្លោះមុនដើមម៉ោងនីមួយៗខ្លីជាង ${n} នាទី។`,
                ),
              ]
            : [],
      });
    },
  });
}

const baseTimes = (o: Opts) => {
  const t = oneTime(o);
  return { t, min: String(t.m), hour: String(t.h) };
};

export const scheduleTools: Record<string, CronTool> = {
  "every-second-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron រាល់វិនាទី",
    ov: T(
      "Builds a six-field cron expression with seconds that runs every second or every N seconds.",
      "បង្កើតកន្សោម cron ប្រាំមួយវាលមានវិនាទី ដែលដំណើរការរាល់វិនាទី ឬរាល់ N វិនាទី។",
    ),
    use: T(
      "Use it for schedulers that support seconds (Quartz, Spring, Azure Functions, node-cron) when you need sub-minute work.",
      "ប្រើសម្រាប់ scheduler ដែលគាំទ្រវិនាទី (Quartz, Spring, Azure Functions, node-cron) ពេលត្រូវការការងារក្រោមមួយនាទី។",
    ),
    lim: T(
      `${L_SCHED[0]} Classic Unix cron, Kubernetes, GitHub Actions and GitLab have no seconds field, so the Unix line says "cannot convert" instead of guessing.`,
      `${L_SCHED[1]} Unix cron បុរាណ Kubernetes GitHub Actions និង GitLab គ្មានវាលវិនាទី ដូច្នេះបន្ទាត់ Unix និយាយថា "មិនអាចបម្លែង" ជំនួសការស្មាន។`,
    ),
    opts: [numOpt("interval", 1, 1, 59, "Run every this many seconds (1-59).", "ដំណើរការរាល់ប៉ុន្មានវិនាទី (1-59)។"), ...std("quartz")],
    s: [B, { ...B, interval: 15, dialect: "spring" }],
    rel: ["every-minute-cron-generator", "6-field-cron-generator", "quartz-cron-generator", "cron-seconds-field-parser"],
    refs: ["quartz-crontrigger", "spring-cronexpression"],
    run: (o) => {
      const n = o.int("interval", 1, 1, 59);
      return emitSchedule(o, {
        src: "cron6",
        srcs: [`${n === 1 ? "*" : `*/${n}`} * * * * *`],
        notes:
          n > 1 && 60 % n !== 0
            ? [
                T(
                  `${n} does not divide 60, so the gap before each full minute is shorter.`,
                  `${n} មិនចែក 60 ដាច់ ដូច្នេះចន្លោះមុនគ្រប់នាទីពេញខ្លីជាងនេះ។`,
                ),
              ]
            : [
                T(
                  "Schedulers differ in what they do when a run takes longer than the interval; check fixed-rate versus fixed-delay behaviour.",
                  "scheduler ខុសគ្នាពេលការដំណើរការយូរជាងចន្លោះ សូមពិនិត្យឥរិយាបថ fixed-rate និង fixed-delay។",
                ),
              ],
      });
    },
  }),
  "every-minute-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron រាល់នាទី",
    ov: T(
      "Builds the every-minute cron schedule, with optional hour and weekday limits, and the run times it produces.",
      "បង្កើតកាលវិភាគ cron រាល់នាទី ជាមួយការកំណត់ម៉ោង និងថ្ងៃស្រេចចិត្ត និងម៉ោងដំណើរការដែលវាបង្កើត។",
    ),
    use: T(
      "Use it for the shortest interval standard cron supports, such as queue polling and short checks.",
      "ប្រើសម្រាប់ចន្លោះខ្លីបំផុតដែល cron ស្តង់ដារគាំទ្រ ដូចជា polling queue និងការពិនិត្យខ្លី។",
    ),
    lim: L_SCHED,
    opts: [
      strOpt(
        "hours",
        "*",
        "Hours to limit the schedule to, such as 8-18. Use * for all hours.",
        "ម៉ោងដែលត្រូវកំណត់ ដូចជា 8-18។ ប្រើ * សម្រាប់គ្រប់ម៉ោង។",
      ),
      days("*"),
      ...std(),
    ],
    s: [B, { ...B, hours: "8-18", days: "mon-fri", dialect: "quartz" }],
    rel: [
      "every-5-minutes-cron-generator",
      "every-second-cron-generator",
      "cron-excessive-frequency-detector",
      "cron-expression-explainer",
    ],
    refs: REFS_S,
    run: (o) =>
      emitSchedule(o, {
        srcs: [unixLine("*", (o.str("hours", "*") ?? "*").trim() || "*", "*", "*", dowText(parseDays(o.str("days", "*") ?? "*")))],
      }),
  }),
  "every-5-minutes-cron-generator": everyMinutes(5),
  "every-10-minutes-cron-generator": everyMinutes(10),
  "every-15-minutes-cron-generator": everyMinutes(15),
  "every-30-minutes-cron-generator": everyMinutes(30),
  "hourly-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron រាល់ម៉ោង",
    ov: T(
      "Builds a cron schedule that runs once every hour at a chosen minute, optionally within some hours and weekdays.",
      "បង្កើតកាលវិភាគ cron ដែលដំណើរការម្តងរាល់ម៉ោងនៅនាទីដែលបានជ្រើស ហើយអាចកំណត់ក្នុងម៉ោង និងថ្ងៃមួយចំនួន។",
    ),
    use: T(
      "Use it for hourly reports, syncs and cleanups. Pick a minute other than 0 to avoid the traffic spike at the top of the hour.",
      "ប្រើសម្រាប់របាយការណ៍ ការធ្វើសមកាលកម្ម និងការសម្អាតរាល់ម៉ោង។ ជ្រើសនាទីក្រៅពី ០ ដើម្បីជៀសវាងការកកស្ទះនៅដើមម៉ោង។",
    ),
    lim: L_SCHED,
    opts: [
      minuteOpt(),
      strOpt(
        "hours",
        "*",
        "Hours to limit the schedule to, such as 9-17. Use * for all hours.",
        "ម៉ោងដែលត្រូវកំណត់ ដូចជា 9-17។ ប្រើ * សម្រាប់គ្រប់ម៉ោង។",
      ),
      days("*"),
      ...std(),
    ],
    s: [
      { ...B, minute: 0 },
      { ...B, minute: 17, hours: "9-17", days: "mon-fri", dialect: "eventbridge" },
    ],
    rel: ["every-n-hours-cron-generator", "daily-cron-generator", "cron-macro-inspector", "cron-next-execution-calculator"],
    refs: REFS_S,
    run: (o) =>
      emitSchedule(o, {
        srcs: [
          unixLine(
            String(o.int("minute", 0, 0, 59)),
            (o.str("hours", "*") ?? "*").trim() || "*",
            "*",
            "*",
            dowText(parseDays(o.str("days", "*") ?? "*")),
          ),
        ],
      }),
  }),
  "every-n-hours-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron រាល់ N ម៉ោង",
    ov: T(
      "Builds a cron schedule for every N hours at a chosen minute and tells you when the pattern restarts at midnight.",
      "បង្កើតកាលវិភាគ cron សម្រាប់រាល់ N ម៉ោងនៅនាទីដែលបានជ្រើស ហើយប្រាប់ពេលលំនាំចាប់ផ្តើមឡើងវិញនៅពាក់កណ្តាលអធ្រាត្រ។",
    ),
    use: T(
      "Use it for periodic jobs such as every 2, 3, 4, 6 or 12 hours. Check the listed runs: hours that do not divide 24 leave a short gap at midnight.",
      "ប្រើសម្រាប់ការងារតាមកាលកំណត់ ដូចជារាល់ 2 3 4 6 ឬ 12 ម៉ោង។ ពិនិត្យការដំណើរការដែលបានរាយ៖ ម៉ោងដែលមិនចែក 24 ដាច់ទុកចន្លោះខ្លីនៅពាក់កណ្តាលអធ្រាត្រ។",
    ),
    lim: T(
      `${L_SCHED[0]} Cron has no "every 5 hours since the last run": it restarts at hour 0 each day.`,
      `${L_SCHED[1]} cron គ្មាន "រាល់ 5 ម៉ោងចាប់ពីការដំណើរការចុងក្រោយ" ទេ វាចាប់ផ្តើមឡើងវិញនៅម៉ោង 0 រាល់ថ្ងៃ។`,
    ),
    opts: [
      numOpt("hours", 6, 1, 23, "Run every this many hours (1-23).", "ដំណើរការរាល់ប៉ុន្មានម៉ោង (1-23)។"),
      minuteOpt(),
      numOpt("start", 0, 0, 23, "First hour of the day the pattern starts at.", "ម៉ោងដំបូងក្នុងថ្ងៃដែលលំនាំចាប់ផ្តើម។"),
      ...std(),
    ],
    s: [
      { ...B, hours: 6 },
      { ...B, hours: 5, minute: 30, count: 6 },
    ],
    rel: [
      "hourly-cron-generator",
      "custom-interval-schedule-generator",
      "cron-schedule-gap-analyzer",
      "cron-execution-interval-calculator",
    ],
    refs: REFS_S,
    run: (o) => {
      const n = o.int("hours", 6, 1, 23);
      const st = o.int("start", 0, 0, 23);
      const hs: number[] = [];
      for (let h = st % n; h < 24; h += n) if (h >= st) hs.push(h);
      return emitSchedule(o, {
        srcs: [unixLine(String(o.int("minute", 0, 0, 59)), compress(hs.length ? hs : [st], 0, 23), "*", "*", "*")],
        notes:
          24 % n !== 0
            ? [
                T(
                  `${n} does not divide 24: the last run of the day and the first run of the next day are closer than ${n} hours.`,
                  `${n} មិនចែក 24 ដាច់៖ ការដំណើរការចុងក្រោយនៃថ្ងៃ និងលើកដំបូងនៃថ្ងៃបន្ទាប់ជិតគ្នាជាង ${n} ម៉ោង។`,
                ),
              ]
            : [],
      });
    },
  }),
  "daily-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ប្រចាំថ្ងៃ",
    ov: T(
      "Builds a cron schedule that runs once a day at a chosen time, with the macro form shown when one exists.",
      "បង្កើតកាលវិភាគ cron ដែលដំណើរការម្តងក្នុងមួយថ្ងៃនៅម៉ោងដែលបានជ្រើស ហើយបង្ហាញទម្រង់ macro នៅពេលមាន។",
    ),
    use: T(
      "Use it for nightly backups, daily reports and cleanups. Choose the time zone so you know when it really runs.",
      "ប្រើសម្រាប់ការបម្រុងទុកពេលយប់ របាយការណ៍ប្រចាំថ្ងៃ និងការសម្អាត។ ជ្រើសតំបន់ម៉ោងដើម្បីដឹងថាវាដំណើរការពេលណាពិត។",
    ),
    lim: L_SCHED,
    opts: [time(), ...std()],
    s: [B, { ...B, time: "02:30", timezone: "Asia/Phnom_Penh", dialect: "quartz" }],
    rel: ["midnight-cron-generator", "twice-daily-cron-generator", "cron-time-zone-converter", "cron-macro-to-expression-converter"],
    refs: REFS_S,
    run: (o) => {
      const { min, hour } = baseTimes(o);
      return emitSchedule(o, {
        srcs: [unixLine(min, hour)],
        notes:
          min === "0" && hour === "0"
            ? [T("This is the same as the macro @daily (@midnight).", "នេះដូចគ្នានឹង macro @daily (@midnight)។")]
            : [],
      });
    },
  }),
  "twice-daily-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ពីរដងក្នុងមួយថ្ងៃ",
    ov: T(
      "Builds a cron schedule that runs twice a day at two chosen times, using one expression when the minutes match and two when they differ.",
      "បង្កើតកាលវិភាគ cron ដែលដំណើរការពីរដងក្នុងមួយថ្ងៃនៅម៉ោងពីរដែលបានជ្រើស ដោយប្រើកន្សោមមួយពេលនាទីដូចគ្នា និងពីរពេលខុសគ្នា។",
    ),
    use: T(
      "Use it for morning and evening syncs or reports, for example 08:00 and 20:00.",
      "ប្រើសម្រាប់ការធ្វើសមកាលកម្ម ឬរបាយការណ៍ពេលព្រឹក និងល្ងាច ឧទាហរណ៍ 08:00 និង 20:00។",
    ),
    lim: L_SCHED,
    opts: [
      strOpt("times", "08:00,20:00", "Exactly two times of day, separated by a comma.", "ម៉ោងពីរក្នុងថ្ងៃ ចែកដោយសញ្ញាក្បៀស។"),
      days("*"),
      ...std(),
    ],
    s: [B, { ...B, times: "06:15,18:45", days: "mon-fri" }],
    rel: [
      "multiple-daily-times-cron-generator",
      "daily-cron-generator",
      "specific-time-cron-generator",
      "cron-execution-interval-calculator",
    ],
    refs: REFS_S,
    run: (o) => {
      const t = parseTimes(o.str("times", "08:00,20:00") ?? "", "time");
      if (t.length !== 2) stop(["Give exactly two times, for example 08:00,20:00.", "សូមផ្តល់ម៉ោងពីរ ឧទាហរណ៍ 08:00,20:00។"]);
      return emitSchedule(o, {
        srcs: timeGroups(t).map((g) =>
          unixLine(compress(g.minutes, 0, 59), compress(g.hours, 0, 23), "*", "*", dowText(parseDays(o.str("days", "*") ?? "*"))),
        ),
      });
    },
  }),
  "weekly-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ប្រចាំសប្តាហ៍",
    ov: T(
      "Builds a cron schedule that runs once a week on one or more weekdays at a chosen time.",
      "បង្កើតកាលវិភាគ cron ដែលដំណើរការម្តងក្នុងមួយសប្តាហ៍នៅថ្ងៃមួយ ឬច្រើន ម៉ោងដែលបានជ្រើស។",
    ),
    use: T(
      "Use it for weekly reports, weekend maintenance and Monday-morning jobs.",
      "ប្រើសម្រាប់របាយការណ៍ប្រចាំសប្តាហ៍ ការថែទាំចុងសប្តាហ៍ និងការងារព្រឹកថ្ងៃច័ន្ទ។",
    ),
    lim: T(
      `${L_SCHED[0]} Day numbers differ between dialects (Quartz counts Sunday as 1); the converter handles that.`,
      `${L_SCHED[1]} លេខថ្ងៃខុសគ្នារវាងគ្រាមភាសា (Quartz រាប់អាទិត្យជា 1) ហើយឧបករណ៍បម្លែងដោះស្រាយវា។`,
    ),
    opts: [days("mon"), time("09:00"), ...std()],
    s: [B, { ...B, days: "mon,thu", time: "17:30", dialect: "quartz" }],
    rel: ["biweekly-schedule-generator", "specific-day-of-week-cron-generator", "weekday-cron-generator", "cron-day-of-week-parser"],
    refs: REFS_S,
    run: (o) => {
      const { min, hour } = baseTimes(o);
      return emitSchedule(o, { srcs: [unixLine(min, hour, "*", "*", dowText(parseDays(o.str("days", "mon") ?? "mon")))] });
    },
  }),
  "monthly-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ប្រចាំខែ",
    ov: T(
      "Builds a cron schedule that runs once a month on one or more days of the month, and warns about days that do not exist in every month.",
      "បង្កើតកាលវិភាគ cron ដែលដំណើរការម្តងក្នុងមួយខែនៅថ្ងៃមួយ ឬច្រើនក្នុងខែ ហើយព្រមានអំពីថ្ងៃដែលមិនមានគ្រប់ខែ។",
    ),
    use: T(
      "Use it for month-start billing, monthly reports and archives. For the last day of the month use the last-day generator.",
      "ប្រើសម្រាប់ការចេញវិក្កយបត្រដើមខែ របាយការណ៍ប្រចាំខែ និងការរក្សាទុក។ សម្រាប់ថ្ងៃចុងខែ សូមប្រើឧបករណ៍ថ្ងៃចុងខែ។",
    ),
    lim: L_SCHED,
    opts: [
      strOpt("dom", "1", "Days of the month, for example 1 or 1,15 or 10-12 (1-31).", "ថ្ងៃក្នុងខែ ឧទាហរណ៍ 1 ឬ 1,15 ឬ 10-12 (1-31)។"),
      time("03:00"),
      ...std(),
    ],
    s: [B, { ...B, dom: "1,15", time: "06:30", dialect: "spring" }],
    rel: [
      "first-day-of-month-cron-generator",
      "last-day-of-month-schedule-generator",
      "specific-day-of-month-cron-generator",
      "cron-invalid-date-detector",
    ],
    refs: REFS_S,
    run: (o) => {
      const { min, hour } = baseTimes(o);
      const d = (o.str("dom", "1") ?? "1").trim();
      const nums = d.split(/[,\s]+/).flatMap((p) => {
        const m = /^(\d+)(?:-(\d+))?$/.exec(p);
        if (!m) return [];
        const a = Number(m[1]);
        const b = m[2] ? Number(m[2]) : a;
        return Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
      });
      const late = nums.filter((v) => v > 28);
      return emitSchedule(o, {
        srcs: [unixLine(min, hour, d.replace(/\s+/g, ","), "*", "*")],
        notes: late.length
          ? [
              T(
                `Day(s) ${[...new Set(late)].join(", ")} do not exist in every month; cron skips those months (it does not move to the last day).`,
                `ថ្ងៃទី ${[...new Set(late)].join(", ")} មិនមានគ្រប់ខែទេ cron រំលងខែទាំងនោះ (វាមិនផ្លាស់ទៅថ្ងៃចុងក្រោយទេ)។`,
              ),
            ]
          : [],
      });
    },
  }),
  "yearly-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ប្រចាំឆ្នាំ",
    ov: T(
      "Builds a cron schedule that runs once a year on a chosen date and time.",
      "បង្កើតកាលវិភាគ cron ដែលដំណើរការម្តងក្នុងមួយឆ្នាំនៅកាលបរិច្ឆេទ និងម៉ោងដែលបានជ្រើស។",
    ),
    use: T(
      "Use it for annual renewals, yearly archives and certificate reviews. 29 February only runs in leap years.",
      "ប្រើសម្រាប់ការបន្តប្រចាំឆ្នាំ ការរក្សាទុកប្រចាំឆ្នាំ និងការត្រួតពិនិត្យវិញ្ញាបនបត្រ។ ថ្ងៃទី 29 កុម្ភៈ ដំណើរការតែក្នុងឆ្នាំបង្គ្រប់។",
    ),
    lim: L_SCHED,
    opts: [
      numOpt("month", 1, 1, 12, "Month of the year (1-12).", "ខែក្នុងឆ្នាំ (1-12)។"),
      numOpt("day", 1, 1, 31, "Day of the month (1-31).", "ថ្ងៃក្នុងខែ (1-31)។"),
      time("00:00"),
      ...std(),
    ],
    s: [B, { ...B, month: 2, day: 29, time: "12:00", count: 3 }],
    rel: ["monthly-cron-generator", "quarterly-cron-generator", "cron-leap-year-schedule-tester", "cron-impossible-schedule-detector"],
    refs: REFS_S,
    run: (o) => {
      const { min, hour } = baseTimes(o);
      const mo = o.int("month", 1, 1, 12);
      const d = o.int("day", 1, 1, 31);
      const dim = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
      const notes = [];
      if (d > dim) stop([`Month ${mo} has at most ${dim} days.`, `ខែ ${mo} មានយ៉ាងច្រើន ${dim} ថ្ងៃ។`]);
      if (mo === 2 && d === 29)
        notes.push(
          T(
            "29 February exists only in leap years, so this runs once every 4 years (with the 100/400 year exceptions).",
            "ថ្ងៃទី 29 កុម្ភៈ មានតែក្នុងឆ្នាំបង្គ្រប់ ដូច្នេះដំណើរការម្តងរាល់ 4 ឆ្នាំ (មានករណីលើកលែង 100/400 ឆ្នាំ)។",
          ),
        );
      return emitSchedule(o, { srcs: [unixLine(min, hour, String(d), String(mo), "*")], notes });
    },
  }),
  "weekday-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ថ្ងៃធ្វើការ ច័ន្ទ-សុក្រ",
    ov: T(
      "Builds a cron schedule that runs Monday to Friday at one or more times, or every N minutes inside a time window.",
      "បង្កើតកាលវិភាគ cron ដែលដំណើរការពីថ្ងៃច័ន្ទដល់សុក្រនៅម៉ោងមួយ ឬច្រើន ឬរាល់ N នាទីក្នុងចន្លោះម៉ោង។",
    ),
    use: T(
      "Use it for office-day jobs. It does not know public holidays; use the holiday-aware generator for those.",
      "ប្រើសម្រាប់ការងារថ្ងៃការិយាល័យ។ វាមិនដឹងអំពីថ្ងៃឈប់សម្រាកសាធារណៈទេ សូមប្រើឧបករណ៍ដឹងថ្ងៃឈប់សម្រាកសម្រាប់ករណីនោះ។",
    ),
    lim: L_SCHED,
    opts: [strOpt("times", "09:00", "Time(s) of day, comma separated (HH:MM).", "ម៉ោងក្នុងថ្ងៃ ចែកដោយសញ្ញាក្បៀស (HH:MM)។"), ...std()],
    s: [B, { ...B, times: "08:30,12:30,17:30", dialect: "eventbridge" }],
    rel: ["weekend-cron-generator", "working-days-cron-generator", "business-hours-cron-generator", "holiday-aware-schedule-generator"],
    refs: REFS_S,
    run: (o) =>
      emitSchedule(o, {
        srcs: timeGroups(parseTimes(o.str("times", "09:00") ?? "")).map((g) =>
          unixLine(compress(g.minutes, 0, 59), compress(g.hours, 0, 23), "*", "*", "1-5"),
        ),
      }),
  }),
  "weekend-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ចុងសប្តាហ៍",
    ov: T(
      "Builds a cron schedule for weekend days (Saturday and Sunday by default, or the days you choose) at one or more times.",
      "បង្កើតកាលវិភាគ cron សម្រាប់ថ្ងៃចុងសប្តាហ៍ (លំនាំដើមសៅរ៍ និងអាទិត្យ ឬថ្ងៃដែលអ្នកជ្រើស) នៅម៉ោងមួយ ឬច្រើន។",
    ),
    use: T(
      "Use it for weekend maintenance windows and batch jobs. In some countries the weekend is Friday and Saturday: change the days.",
      "ប្រើសម្រាប់ពេលថែទាំចុងសប្តាហ៍ និងការងារ batch។ ក្នុងប្រទេសខ្លះចុងសប្តាហ៍គឺសុក្រ និងសៅរ៍ សូមប្តូរថ្ងៃ។",
    ),
    lim: L_SCHED,
    opts: [
      days("sat,sun"),
      strOpt("times", "03:00", "Time(s) of day, comma separated (HH:MM).", "ម៉ោងក្នុងថ្ងៃ ចែកដោយសញ្ញាក្បៀស (HH:MM)។"),
      ...std(),
    ],
    s: [B, { ...B, days: "fri,sat", times: "01:00,13:00" }],
    rel: ["weekday-cron-generator", "weekly-cron-generator", "specific-day-of-week-cron-generator", "cron-weekly-schedule-visualizer"],
    refs: REFS_S,
    run: (o) =>
      emitSchedule(o, {
        srcs: timeGroups(parseTimes(o.str("times", "03:00") ?? "")).map((g) =>
          unixLine(
            compress(g.minutes, 0, 59),
            compress(g.hours, 0, 23),
            "*",
            "*",
            dowText(parseDays(o.str("days", "sat,sun") ?? "sat,sun")),
          ),
        ),
      }),
  }),
  "business-hours-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ម៉ោងធ្វើការ",
    ov: T(
      "Builds a cron schedule that runs every N minutes during business hours on working days, including or excluding the closing hour exactly.",
      "បង្កើតកាលវិភាគ cron ដែលដំណើរការរាល់ N នាទីក្នុងម៉ោងធ្វើការនៃថ្ងៃធ្វើការ ដោយរួមបញ្ចូល ឬមិនរួមម៉ោងបិទទ្វារយ៉ាងត្រឹមត្រូវ។",
    ),
    use: T(
      "Use it for monitoring and syncs that should only run while the office is open, for example 09:00-17:00 every 15 minutes.",
      "ប្រើសម្រាប់ការត្រួតពិនិត្យ និងការធ្វើសមកាលកម្មដែលគួរដំណើរការតែពេលការិយាល័យបើក ឧទាហរណ៍ 09:00-17:00 រាល់ 15 នាទី។",
    ),
    lim: T(`${L_SCHED[0]} Public holidays are not known to cron.`, `${L_SCHED[1]} cron មិនដឹងអំពីថ្ងៃឈប់សម្រាកសាធារណៈទេ។`),
    opts: [
      numOpt("start", 9, 0, 23, "First hour (inclusive).", "ម៉ោងដំបូង (រួមបញ្ចូល)។"),
      numOpt(
        "end",
        17,
        0,
        23,
        "Closing hour. With 'Include closing hour' on, one last run happens exactly at HH:00.",
        "ម៉ោងបិទ។ ពេលបើក 'រួមម៉ោងបិទ' មានការដំណើរការចុងក្រោយនៅ HH:00 ពិតប្រាកដ។",
      ),
      numOpt("every", 15, 1, 59, "Run every this many minutes.", "ដំណើរការរាល់ប៉ុន្មាននាទី។"),
      boolOpt("includeEnd", false, "Include a run exactly at the closing hour (HH:00).", "រួមការដំណើរការនៅម៉ោងបិទ (HH:00) ពិតប្រាកដ។"),
      days("mon-fri"),
      ...std(),
    ],
    s: [B, { ...B, start: 9, end: 17, every: 30, includeEnd: true, count: 6 }],
    rel: ["working-days-cron-generator", "custom-time-range-cron-generator", "weekday-cron-generator", "cron-schedule-coverage-analyzer"],
    refs: REFS_S,
    run: (o) => {
      const a = o.int("start", 9, 0, 23);
      const b = o.int("end", 17, 0, 23);
      const n = o.int("every", 15, 1, 59);
      if (b < a) stop(["The closing hour is before the first hour.", "ម៉ោងបិទមុនម៉ោងដំបូង។"]);
      const dow = dowText(parseDays(o.str("days", "mon-fri") ?? "mon-fri"));
      const mins: number[] = [];
      for (let m = 0; m < 60; m += n) mins.push(m);
      const m = n === 1 ? "*" : 60 % n === 0 ? `*/${n}` : compress(mins, 0, 59);
      const incl = o.bool("includeEnd", false);
      const srcs: string[] = [];
      if (b > a) srcs.push(unixLine(m, b - 1 === a ? String(a) : `${a}-${b - 1}`, "*", "*", dow));
      if (incl || b === a) srcs.push(unixLine("0", String(b), "*", "*", dow));
      return emitSchedule(o, {
        srcs,
        notes: [
          T(
            "Without the closing-hour option the last run is in the hour before the closing hour; with it, one extra run happens exactly at HH:00.",
            "ពេលមិនជ្រើសម៉ោងបិទ ការដំណើរការចុងក្រោយនៅក្នុងម៉ោងមុនម៉ោងបិទ ហើយពេលជ្រើសមានការដំណើរការបន្ថែមមួយនៅ HH:00 ពិតប្រាកដ។",
          ),
        ],
      });
    },
  }),
  "working-days-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ថ្ងៃធ្វើការតាមប្រទេស",
    ov: T(
      "Builds a cron schedule for your own working days (Monday-Friday, Sunday-Thursday, Monday-Saturday or any list) at one or more times.",
      "បង្កើតកាលវិភាគ cron សម្រាប់ថ្ងៃធ្វើការរបស់អ្នក (ច័ន្ទ-សុក្រ អាទិត្យ-ព្រហស្បតិ៍ ច័ន្ទ-សៅរ៍ ឬបញ្ជីណាមួយ) នៅម៉ោងមួយ ឬច្រើន។",
    ),
    use: T(
      "Use it where the working week is not Monday to Friday, such as Sunday-Thursday in parts of the Middle East or Monday-Saturday shops.",
      "ប្រើនៅកន្លែងដែលសប្តាហ៍ធ្វើការមិនមែនច័ន្ទដល់សុក្រ ដូចជាអាទិត្យ-ព្រហស្បតិ៍ក្នុងមជ្ឈឹមបូព៌ាខ្លះ ឬហាងច័ន្ទ-សៅរ៍។",
    ),
    lim: L_SCHED,
    opts: [
      days("mon-sat"),
      strOpt("times", "08:00", "Time(s) of day, comma separated (HH:MM).", "ម៉ោងក្នុងថ្ងៃ ចែកដោយសញ្ញាក្បៀស (HH:MM)។"),
      ...std(),
    ],
    s: [B, { ...B, days: "mon-sat", times: "07:30" }],
    rel: [
      "weekday-cron-generator",
      "business-hours-cron-generator",
      "holiday-aware-schedule-generator",
      "cron-business-day-schedule-tester",
    ],
    refs: REFS_S,
    run: (o) =>
      emitSchedule(o, {
        srcs: timeGroups(parseTimes(o.str("times", "08:00") ?? "")).map((g) =>
          unixLine(
            compress(g.minutes, 0, 59),
            compress(g.hours, 0, 23),
            "*",
            "*",
            dowText(parseDays(o.str("days", "mon-sat") ?? "mon-sat")),
          ),
        ),
      }),
  }),
  ...scheduleMoreTools,
};
